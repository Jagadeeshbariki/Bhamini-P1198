import express from "express";
import path from "path";
import fs from "fs";
import { build } from "vite";
import {
  getWaterCollectiveSnapshot,
  filterSnapshotAndComputeDashboard,
  buildMisIrrigationFarmerList,
  getWriteConfigStatus,
  verifyAuthorizedRoleFromSheet,
  canViewSensitiveFields,
  forwardSpreadsheetWrite,
  type WaterCollectiveFilters,
} from "./services/waterCollectiveService.ts";
import {
  authenticateUser,
  listSanitizedUsers,
  signSessionToken,
  verifySessionToken,
  parseCookieHeader,
  checkLoginRateLimit,
  recordLoginFailure,
  clearLoginFailures,
  hashPasswordScrypt,
  AUTH_COOKIE_NAME,
  SESSION_MAX_AGE_SECONDS,
} from "./services/authService.ts";
import {
  getBrandingDataset,
  validateBrandingUpdateInput,
  upsertBrandingRecord,
  bulkUpsertBrandingRecords,
  type BrandingUpdateInput,
} from "./services/brandingService.ts";


export async function createApp() {
  const app = express();
  app.set('trust proxy', 1);

  // Set global JSON limit for large uploads - 20MB is safe for most Vercel functions
  app.use(express.json({ limit: '20mb' }));
  app.use(express.urlencoded({ limit: '20mb', extended: true }));

  // API routes FIRST
  app.get("/api/health", (req, res) => {
    res.json({ status: "ok" });
  });

  // --- Server-Side Authentication Helpers & Routes (Credentials Never Exposed to Browser) ---
  const buildAuthCookie = (req: express.Request, value: string, maxAgeSeconds: number) => {
    const isHttps =
      req.secure ||
      String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim() === 'https';
    const attrs = [
      `${AUTH_COOKIE_NAME}=${encodeURIComponent(value)}`,
      'Path=/',
      'HttpOnly',
      `Max-Age=${maxAgeSeconds}`,
    ];
    if (isHttps) {
      attrs.push('Secure', 'SameSite=None', 'Partitioned');
    } else {
      attrs.push('SameSite=Lax');
    }
    return attrs.join('; ');
  };

  const extractSession = (req: express.Request) => {
    const authHeader = String(req.headers.authorization || '').trim();
    if (authHeader.toLowerCase().startsWith('bearer ')) {
      const bearerToken = authHeader.slice(7).trim();
      const user = verifySessionToken(bearerToken);
      if (user) return { user, token: bearerToken, viaCookie: false };
    }
    const cookieToken = parseCookieHeader(req.headers.cookie, AUTH_COOKIE_NAME);
    if (cookieToken) {
      const user = verifySessionToken(cookieToken);
      if (user) return { user, token: cookieToken, viaCookie: true };
    }
    return { user: null, token: null, viaCookie: false };
  };

  const verifyCsrfForCookieMutation = (req: express.Request): boolean => {
    if (req.headers['x-requested-with']) return true;
    const origin = String(req.headers.origin || '').trim();
    const expectedHost = String(req.headers['x-forwarded-host'] || req.headers.host || '').trim();
    if (!origin || !expectedHost) return false;
    try {
      return new URL(origin).host === expectedHost;
    } catch {
      return false;
    }
  };

  app.post("/api/auth/login", async (req, res) => {
    try {
      const username = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
      const password = typeof req.body?.password === 'string' ? req.body.password.trim() : '';

      if (!username || !password) {
        return res.status(400).json({ success: false, error: 'Username and password are required.' });
      }

      const clientIp = req.ip || 'unknown';
      const rateKey = `${clientIp}::${username.toLowerCase()}`;
      const rate = checkLoginRateLimit(rateKey);
      if (!rate.allowed) {
        return res.status(429).json({
          success: false,
          error: `Too many failed login attempts. Try again in ${Math.ceil((rate.retryAfterSec || 60) / 60)} minute(s).`,
        });
      }

      const user = await authenticateUser(username, password);
      if (!user) {
        recordLoginFailure(rateKey);
        return res.status(401).json({ success: false, error: 'Invalid credentials.' });
      }

      clearLoginFailures(rateKey);
      const { token } = signSessionToken(user);
      res.setHeader('Set-Cookie', buildAuthCookie(req, token, SESSION_MAX_AGE_SECONDS));
      res.setHeader('Cache-Control', 'no-store');
      return res.json({ success: true, token, user });
    } catch (err: any) {
      console.error('[AUTH] Login error:', err?.message || err);
      return res.status(503).json({ success: false, error: 'Authentication service temporarily unavailable.' });
    }
  });

  app.get("/api/auth/session", (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const { user, token } = extractSession(req);
    if (!user || !token) {
      return res.json({ authenticated: false, user: null });
    }
    return res.json({ authenticated: true, token, user });
  });

  app.post("/api/auth/logout", (req, res) => {
    if (!verifyCsrfForCookieMutation(req)) {
      return res.status(403).json({ success: false, error: 'Invalid request origin.' });
    }
    res.setHeader('Set-Cookie', buildAuthCookie(req, '', 0));
    res.setHeader('Cache-Control', 'no-store');
    return res.json({ success: true });
  });

  app.get("/api/auth/users", async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const { user } = extractSession(req);
    if (!user) {
      return res.status(401).json({ success: false, error: 'Authentication required.' });
    }
    try {
      const users = await listSanitizedUsers();
      return res.json({ success: true, users });
    } catch (err: any) {
      console.error('[AUTH] Failed to list users:', err?.message || err);
      return res.status(502).json({ success: false, error: 'Failed to load user registry.' });
    }
  });

  app.post("/api/auth/hash-password", (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const { user, viaCookie } = extractSession(req);
    if (!user) {
      return res.status(401).json({ success: false, error: 'Authentication required.' });
    }
    if (viaCookie && !verifyCsrfForCookieMutation(req)) {
      return res.status(403).json({ success: false, error: 'Invalid request origin.' });
    }
    if (user.role !== 'admin') {
      return res.status(403).json({ success: false, error: 'Admin access required.' });
    }
    const plain = typeof req.body?.password === 'string' ? req.body.password.trim() : '';
    if (plain.length < 4) {
      return res.status(400).json({ success: false, error: 'Password must be at least 4 characters.' });
    }
    return res.json({ success: true, hash: hashPasswordScrypt(plain) });
  });

  // --- Branding Coverage Tracking Routes (Read: Any Authenticated User, Write: Admin Only) ---
  app.get("/api/branding/summary", async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const { user } = extractSession(req);
    if (!user) {
      return res.status(401).json({ success: false, error: 'Authentication required.' });
    }
    try {
      const forceRefresh = String(req.query?.refresh || '') === '1' || String(req.query?.refresh || '').toLowerCase() === 'true';
      const dataset = await getBrandingDataset(forceRefresh);
      return res.json({ success: true, ...dataset });
    } catch (err: any) {
      console.error('[BRANDING] Failed to load summary:', err?.message || err);
      return res.status(502).json({
        success: false,
        error: err?.message || 'Failed to load Branding coverage dataset.',
      });
    }
  });

  app.post("/api/branding/update", async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const { user, viaCookie } = extractSession(req);
    if (!user) {
      return res.status(401).json({ success: false, error: 'Authentication required.' });
    }
    if (viaCookie && !verifyCsrfForCookieMutation(req)) {
      return res.status(403).json({ success: false, error: 'Invalid request origin.' });
    }
    if (user.role !== 'admin') {
      return res.status(403).json({ success: false, error: 'Admin access required to update branding status.' });
    }

    const validation = validateBrandingUpdateInput(req.body);
    if (!validation.valid) {
      return res.status(400).json({ success: false, error: validation.error });
    }

    try {
      const record = await upsertBrandingRecord(validation.data, user.username);
      return res.json({ success: true, record });
    } catch (err: any) {
      console.error('[BRANDING] Single update failed:', err?.message || err);
      const statusCode = String(err?.message || '').includes('not configured') ? 503 : 502;
      return res.status(statusCode).json({
        success: false,
        error: err?.message || 'Failed to save branding status to Google Sheet.',
      });
    }
  });

  app.post("/api/branding/bulk-update", async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const { user, viaCookie } = extractSession(req);
    if (!user) {
      return res.status(401).json({ success: false, error: 'Authentication required.' });
    }
    if (viaCookie && !verifyCsrfForCookieMutation(req)) {
      return res.status(403).json({ success: false, error: 'Invalid request origin.' });
    }
    if (user.role !== 'admin') {
      return res.status(403).json({ success: false, error: 'Admin access required to update branding status.' });
    }

    const rawRecords = req.body?.records;
    if (!Array.isArray(rawRecords) || rawRecords.length === 0) {
      return res.status(400).json({ success: false, error: 'Select at least one beneficiary to update.' });
    }
    if (rawRecords.length > 200) {
      return res.status(400).json({ success: false, error: 'Bulk updates are limited to 200 beneficiaries per batch.' });
    }

    const validatedItems: BrandingUpdateInput[] = [];
    for (let i = 0; i < rawRecords.length; i++) {
      const check = validateBrandingUpdateInput(rawRecords[i]);
      if (!check.valid) {
        return res.status(400).json({ success: false, error: `Row ${i + 1}: ${check.error}` });
      }
      validatedItems.push(check.data);
    }

    try {
      const result = await bulkUpsertBrandingRecords(validatedItems, user.username);
      return res.json({ success: true, ...result });
    } catch (err: any) {
      console.error('[BRANDING] Bulk update failed:', err?.message || err);
      const statusCode = String(err?.message || '').includes('not configured') ? 503 : 502;
      return res.status(statusCode).json({
        success: false,
        error: err?.message || 'Failed to save bulk branding update to Google Sheet.',
      });
    }
  });

  // Check credentials early
  const odkEmail = (process.env.ODK_EMAIL || '').trim();
  const odkPassword = (process.env.ODK_PASSWORD || '').trim();
  
  // Determine if we are in production
  const isProduction = process.env.NODE_ENV === "production" || !!process.env.K_SERVICE || !!process.env.VERCEL;
  
  console.log(`[SERVER] Mode: ${isProduction ? 'production' : 'development'}`);
  console.log(`[SERVER] ODK Config: Email=${odkEmail ? 'SET' : 'MISSING'}, Pass=${odkPassword ? 'SET' : 'MISSING'}`);
  
  if (!odkEmail || !odkPassword) {
    console.warn('[SERVER] CRITICAL: ODK_EMAIL or ODK_PASSWORD environment variables are missing! Proxy will fail.');
  }

  // ODK Image Proxy
  let odkSessionToken: string | null = null;
  let tokenExpiresAt: number = 0;

  // Helper for resilient fetch to handle ODK Central socket closed / terminated errors
  async function fetchWithRetry(url: string, options: RequestInit = {}, retries = 2, delayMs = 300): Promise<Response> {
    let attempt = 0;
    let lastError: any = null;

    while (attempt <= retries) {
      try {
        const headers = new Headers(options.headers || {});
        if (!headers.has('Connection')) {
          headers.set('Connection', 'close');
        }

        const fetchOpts: RequestInit = {
          ...options,
          headers
        };

        const response = await fetch(url, fetchOpts);
        
        if ([502, 503, 504].includes(response.status) && attempt < retries) {
          attempt++;
          await new Promise(r => setTimeout(r, delayMs * attempt));
          continue;
        }

        return response;
      } catch (err: any) {
        lastError = err;
        attempt++;

        const errMessage = String(err.message || '').toLowerCase();
        const errCauseMsg = String(err.cause?.message || err.cause || '').toLowerCase();
        const errCauseCode = String(err.cause?.code || '').toLowerCase();
        
        const isSocketOrTerminatedError =
          err.name === 'TypeError' ||
          err.name === 'FetchError' ||
          err.name === 'SocketError' ||
          errMessage.includes('terminated') ||
          errMessage.includes('socket') ||
          errMessage.includes('fetch failed') ||
          errMessage.includes('other side closed') ||
          errCauseMsg.includes('closed') ||
          errCauseMsg.includes('socket') ||
          errCauseCode.includes('econnreset') ||
          err['Symbol(undici.error.UND_ERR)'] === true ||
          err['Symbol(undici.error.UND_ERR_SOCKET)'] === true;

        if (err.name === 'AbortError' && !isSocketOrTerminatedError) {
          throw err;
        }

        if (attempt <= retries) {
          console.warn(`[FETCH RETRY] Attempt ${attempt}/${retries} for ${url} failed (${err.message || err}). Retrying in ${delayMs * attempt}ms...`);
          await new Promise(r => setTimeout(r, delayMs * attempt));
          continue;
        }

        throw err;
      }
    }

    throw lastError;
  }

  async function getOdkToken() {
    const email = (process.env.ODK_EMAIL || '').trim();
    const password = (process.env.ODK_PASSWORD || '').trim();

    if (!email || !password) {
      throw new Error('ODK credentials not configured (ODK_EMAIL/ODK_PASSWORD missing)');
    }

    if (odkSessionToken && Date.now() < tokenExpiresAt - 300000) {
      return odkSessionToken;
    }

    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 8000); // 8s timeout for auth
      
      const res = await fetchWithRetry('https://central.wassan.org/v1/sessions', {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'User-Agent': 'Wassan-App/1.0',
          'Connection': 'close'
        },
        body: JSON.stringify({ email, password }),
        signal: controller.signal
      }, 2, 300);

      clearTimeout(timeoutId);

      if (!res.ok) {
        const errorText = await res.text();
        const status = res.status;
        
        let message = `ODK Auth Failed (${status})`;
        if (status === 401) {
          message = "Invalid ODK Central credentials. Please check your ODK_EMAIL and ODK_PASSWORD.";
        } else if (status === 403) {
          message = "Access forbidden. Your ODK user might not have sufficient permissions.";
        }
        
        const err = new Error(message) as any;
        err.status = status;
        err.details = errorText;
        odkSessionToken = null;
        throw err;
      }

      const data: any = await res.json();
      odkSessionToken = data.token;
      tokenExpiresAt = new Date(data.expiresAt).getTime();
      return odkSessionToken;
    } catch (e: any) {
      odkSessionToken = null;
      console.error('[ODK AUTH] Error:', e.message);
      throw e;
    }
  }

  async function getProjectId() {
    return (process.env.ODK_PROJECT_ID || '3').trim();
  }

  app.get("/api/odk/entities", async (req, res) => {
    const { projectId: queryProjectId, datasetId } = req.query;
    
    if (!datasetId || typeof datasetId !== 'string') {
      return res.status(400).json({ error: 'Missing datasetId parameter' });
    }

    try {
      const token = await getOdkToken();
      const projectId = queryProjectId || await getProjectId();
      const odataUrl = `https://central.wassan.org/v1/projects/${projectId}/datasets/${encodeURIComponent(datasetId)}.svc/Entities`;
      const restUrl = `https://central.wassan.org/v1/projects/${projectId}/datasets/${encodeURIComponent(datasetId)}/entities`;
      
      console.log(`[ODK ENTITIES] Attempting OData: ${odataUrl}`);
      
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 12000);

      try {
        let response = await fetchWithRetry(odataUrl, {
          headers: { 
            'Authorization': `Bearer ${token}`,
            'Accept': 'application/json',
            'User-Agent': 'Wassan-App/1.0'
          },
          signal: controller.signal
        }, 2, 300);

        // Smart Fallback: If OData fails (404/405/501), try REST API
        if (!response.ok && [404, 405, 501].includes(response.status)) {
          console.log(`[ODK ENTITIES] OData not supported. Falling back to REST: ${restUrl}`);
          response = await fetchWithRetry(restUrl, {
            headers: { 
              'Authorization': `Bearer ${token}`,
              'Accept': 'application/json',
              'User-Agent': 'Wassan-App/1.0'
            },
            signal: controller.signal
          }, 2, 300);
        }

        clearTimeout(timeoutId);
        const text = await response.text();
        
        if (!response.ok) {
          return res.status(response.status).json({ 
            error: "ODK Entities request failed",
            odkStatus: response.status,
            odkResponse: text.substring(0, 1000)
          });
        }

        res.json(JSON.parse(text));
      } catch (fetchErr: any) {
        clearTimeout(timeoutId);
        throw fetchErr;
      }
    } catch (error: any) {
      if (error.name === 'AbortError') {
        return res.status(504).json({ error: "ODK Entities request timed out (12s)" });
      }
      res.status(500).json({ error: error.message });
    }
  });

  app.get("/api/odk/image", async (req, res) => {
    const { submissionId, filename, form } = req.query;
    
    if (!submissionId || !filename || typeof submissionId !== 'string' || typeof filename !== 'string') {
      return res.status(400).send('Missing or invalid params');
    }

    const fullSubmissionId = submissionId.startsWith('uuid:') ? submissionId : `uuid:${submissionId}`;
    const formId = form && typeof form === 'string' ? form : 'Material_distribution';

    try {
      const token = await getOdkToken();
      const projectId = await getProjectId();
      const url = `https://central.wassan.org/v1/projects/${projectId}/forms/${encodeURIComponent(formId)}/submissions/${encodeURIComponent(fullSubmissionId)}/attachments/${encodeURIComponent(filename)}`;

      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 12000);

      try {
        const response = await fetchWithRetry(url, {
          headers: { 
            'Authorization': `Bearer ${token}`,
            'User-Agent': 'Wassan-App/1.0'
          },
          signal: controller.signal
        }, 2, 300);

        clearTimeout(timeoutId);

        if (!response.ok) {
          if (response.status === 401) odkSessionToken = null;
          console.error(`ODK Fetch Failed: ${response.status} for ${url}`);
          return res.status(response.status).json({ error: 'Failed to fetch image from ODK', status: response.status });
        }

        const contentType = response.headers.get('content-type');
        if (contentType) res.setHeader('Content-Type', contentType);
        res.setHeader('Cache-Control', 's-maxage=86400, stale-while-revalidate');

        const arrayBuffer = await response.arrayBuffer();
        const buffer = Buffer.from(arrayBuffer);
        res.send(buffer);
      } catch (fetchErr: any) {
        clearTimeout(timeoutId);
        throw fetchErr;
      }
    } catch (error: any) {
      if (error.name === 'AbortError') {
        return res.status(504).send('ODK Image request timed out (12s)');
      }
      if (error.message === '401' || error.status === 401) {
         odkSessionToken = null;
         return res.status(401).send('ODK Authentication Failed');
      }
      console.error('ODK Proxy Error:', error);
      res.status(500).send(error.message || 'Internal Server Error');
    }
  });

  app.get("/api/odk/submissions", async (req, res) => {
    const { formId } = req.query;
    if (!formId || typeof formId !== 'string') {
      return res.status(400).json({ error: 'Missing formId parameter' });
    }

    try {
      const token = await getOdkToken();
      const projectId = await getProjectId();
      const url = `https://central.wassan.org/v1/projects/${projectId}/forms/${encodeURIComponent(formId as string)}/submissions`;
      
      console.log(`[ODK PROXY] Fetching Standard Submissions: ${url}`);

      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 12000);

      try {
        const response = await fetchWithRetry(url, {
          headers: { 
            'Authorization': `Bearer ${token}`,
            'User-Agent': 'Wassan-App/1.0',
            'Accept': 'application/json'
          },
          signal: controller.signal
        }, 2, 300);

        clearTimeout(timeoutId);

        if (!response.ok) {
          if (response.status === 401) odkSessionToken = null;
          const text = await response.text();
          return res.status(response.status).json({ error: 'ODK Submissions API Failed', details: text });
        }

        const data = await response.json();
        res.json(data);
      } catch (fetchErr: any) {
        clearTimeout(timeoutId);
        throw fetchErr;
      }
    } catch (error: any) {
      if (error.name === 'AbortError') {
        return res.status(504).json({ error: 'ODK Submissions request timed out (12s)' });
      }
      const status = error.status || 500;
      res.status(status).json({ 
        error: error.message || 'Internal Proxy Error', 
        details: error.details || error.message,
        source: 'ODK_SUBMISSIONS'
      });
    }
  });

  // Group Formation Data Cache
  let groupCache: any = null;
  let groupCacheTime: number = 0;

  app.get("/api/odk/group-formation", async (req, res) => {
    // 5-minute cache
    if (groupCache && Date.now() - groupCacheTime < 300000) {
      console.log("[GROUP FORMATION] Serving from cache");
      return res.json(groupCache);
    }

    try {
      const projectId = await getProjectId();
      const formId = 'Group Formation';
      const token = await getOdkToken();
      const baseUrl = `https://central.wassan.org/v1/projects/${projectId}/forms/${encodeURIComponent(formId)}.svc`;

      console.log(`[GROUP FORMATION] Starting data refresh for form: ${formId}`);

      const fetchAllOdataSequential = async (url: string, label: string) => {
        let allData: any[] = [];
        let nextLink = url;
        let pages = 0;

        while (nextLink) {
          pages++;
          const controller = new AbortController();
          const timeoutId = setTimeout(() => controller.abort(), 12000);
          
          try {
            console.log(`[ODK FETCH] ${label} - Page ${pages}: ${nextLink}`);
            const resp = await fetchWithRetry(nextLink, {
              headers: { 
                'Authorization': `Bearer ${token}`, 
                'Accept': 'application/json',
                'User-Agent': 'Bhamini-P1198/1.0'
              },
              signal: controller.signal
            }, 2, 300);
            clearTimeout(timeoutId);
            
            if (!resp.ok) {
              const errText = await resp.text();
              throw new Error(`ODK ${label} fetch failed (${resp.status}): ${errText.substring(0, 200)}`);
            }
            
            const data = await resp.json();
            allData = [...allData, ...(data.value || [])];
            nextLink = data['@odata.nextLink'] || null;
            if (allData.length > 5000 || pages > 20) break; 
          } catch (err) {
            clearTimeout(timeoutId);
            throw err;
          }
        }
        return allData;
      };

      // Fetch Parent and Repeat data sequentially to avoid heavy load
      const parents = await fetchAllOdataSequential(`${baseUrl}/Submissions`, 'Parents');
      const members = await fetchAllOdataSequential(`${baseUrl}/Submissions.grp_members_info`, 'Members');

      console.log(`[GROUP FORMATION] Processing ${parents.length} groups and ${members.length} members`);

      // Group members by their parent ID
      const membersByParent: Record<string, any[]> = {};
      members.forEach(member => {
        const parentId = member['__Submissions-id'];
        if (!membersByParent[parentId]) membersByParent[parentId] = [];
        membersByParent[parentId].push({
          id: member['__id'],
          name: member.grp_members_all?.member_name || 'Unknown',
          age: parseInt(member.grp_members_all?.member_age) || null,
          gender: member.grp_members_all?.member_gender || 'Unknown',
          phone: member.grp_members_all?.member_phone || 'N/A',
          beneficiaryId: member.grp_members_all?.member_ben_id || 'N/A',
          hhId: member.grp_members_all?.member_HH_id || 'N/A'
        });
      });

      // Merge parent info with members
      const result = parents.map(p => ({
        submissionId: p.__id,
        cluster: p.location_info?.cluster || 'Unknown',
        gp: p.location_info?.gp || 'Unknown',
        village: p.location_info?.village || 'Unknown',
        groupName: p.group_info?.group_name || 'Unnamed Group',
        activity: p['bene_info-activity'] || p.bene_info?.activity || p.group_info?.activity || p.activity_info?.activity || 'General',
        formationDate: p.group_info?.group_formation_date || p.__system?.submissionDate,
        members: membersByParent[p.__id] || []
      }));

      groupCache = result;
      groupCacheTime = Date.now();
      res.json(result);
    } catch (err: any) {
      console.error("[GROUP FORMATION ERROR]", err.message);
      res.status(500).json({ error: "Failed to fetch group formation data", message: err.message });
    }
  });

  let dashboardCache: any = null;
  let dashboardCacheTime = 0;

  app.get("/api/odk/dashboard", async (req, res) => {
    if (dashboardCache && Date.now() - dashboardCacheTime < 300000) {
       return res.json(dashboardCache);
    }

    try {
       const token = await getOdkToken();
       const projectId = await getProjectId();
       
       const controller = new AbortController();
       const timeoutId = setTimeout(() => controller.abort(), 12000);

       try {
         const formRes = await fetchWithRetry(`https://central.wassan.org/v1/projects/${projectId}/forms`, {
           headers: { 
             'Authorization': `Bearer ${token}`,
             'User-Agent': 'Wassan-App/1.0',
             'Accept': 'application/json'
           },
           signal: controller.signal
         }, 2, 300);
         const forms = await formRes.json();

         const appUsersRes = await fetchWithRetry(`https://central.wassan.org/v1/projects/${projectId}/app-users`, {
           headers: { 
             'Authorization': `Bearer ${token}`,
             'User-Agent': 'Wassan-App/1.0',
             'Accept': 'application/json'
           },
           signal: controller.signal
         }, 2, 300);
         const appUsers = await appUsersRes.json();
         const usersMap: Record<string, string> = {};
         if (Array.isArray(appUsers)) {
           appUsers.forEach((u: any) => usersMap[u.id] = u.displayName);
         }

         const submissionsData = await Promise.all((Array.isArray(forms) ? forms : []).map(async (form: any) => {
             const subRes = await fetchWithRetry(`https://central.wassan.org/v1/projects/${projectId}/forms/${encodeURIComponent(form.xmlFormId)}/submissions`, {
               headers: { 
                 'Authorization': `Bearer ${token}`,
                 'User-Agent': 'Wassan-App/1.0',
                 'Accept': 'application/json'
               },
               signal: controller.signal
             }, 2, 300);
             const subs = await subRes.json();
             return { formId: form.xmlFormId, formName: form.name, submissions: subs };
         }));

         const rawSubmissions: any[] = [];
         const formsList: any[] = [];

         submissionsData.forEach(formItem => {
             const formSubs = Array.isArray(formItem.submissions) ? formItem.submissions : [];
             formsList.push({ id: formItem.formId, name: formItem.formName });
             
             formSubs.forEach((sub: any) => {
                 rawSubmissions.push({
                     formId: formItem.formId,
                     userId: sub.submitterId,
                     date: sub.createdAt
                 });
             });
         });

         const usersList = Object.keys(usersMap).map(id => ({ id: Number(id), name: usersMap[id] }));

         dashboardCache = {
             rawSubmissions,
             forms: formsList,
             users: usersList
         };
         dashboardCacheTime = Date.now();

         res.json(dashboardCache);
         clearTimeout(timeoutId);
       } catch (innerErr: any) {
         clearTimeout(timeoutId);
         throw innerErr;
       }
    } catch(e: any) {
       console.error("Error fetching ODK dashboard:", e);
       const status = e.status || 500;
       res.status(status).json({ 
         error: e.message || "Error fetching ODK dashboard data", 
         details: e.details || e.message,
         source: 'ODK_DASHBOARD'
       });
    }
  });

  app.get("/api/sheet-proxy", async (req, res) => {
    const { url } = req.query;
    if (!url || typeof url !== 'string') {
      return res.status(400).send('Missing url');
    }

    try {
      console.log(`[SHEET PROXY] Fetching: ${url}`);
      const response = await fetch(url, {
        redirect: 'follow',
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
          'Accept': 'text/csv,text/plain,application/vnd.ms-excel,*/*'
        }
      });
      
      if (!response.ok) {
        const errorText = await response.text();
        console.error(`[SHEET PROXY] Upstream Error (${response.status}):`, errorText.substring(0, 500));
        return res.status(response.status).send(`Upstream returned ${response.status}: ${errorText}`);
      }
      
      const contentType = response.headers.get('content-type');
      if (contentType) res.setHeader('Content-Type', contentType);
      
      // Prevent any caching of the proxy response itself
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
      
      const text = await response.text();
      res.send(text);
    } catch (error: any) {
      console.error(`[SHEET PROXY] Fatal Error:`, error.message);
      res.status(500).send(`Proxy Error: ${error.message}`);
    }
  });

  // NEW: Robust POST proxy for Google Apps Script
  app.post("/api/gas-proxy", async (req, res) => {
    const { url, payload } = req.body || {};
    if (!url) {
      console.error("[GAS PROXY] ERROR: Missing 'url' in request body");
      return res.status(400).json({ error: "Missing url parameter" });
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => {
      console.warn(`[GAS PROXY] TIMEOUT reached for: ${payload?.action}`);
      controller.abort();
    }, 25000); // 25 second timeout - safer for Vercel Hobby (max 10s usually, but some deployments allow more)

    try {
      const bodyString = JSON.stringify(payload);
      console.log(`[GAS PROXY] Upstream POST to: ${url}`);
      console.log(`[GAS PROXY] Action: ${payload?.action}, Size: ${(bodyString.length / 1024).toFixed(2)} KB`);
      
      const response = await fetch(url, {
        method: 'POST',
        redirect: 'follow',
        headers: { 
          'Content-Type': 'application/json',
          'Accept': 'application/json',
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
        },
        body: bodyString,
        signal: controller.signal
      });

      const text = await response.text();
      clearTimeout(timeout);
      
      console.log(`[GAS PROXY] Upstream Status: ${response.status}`);
      
      if (!response.ok) {
        console.error(`[GAS PROXY] Upstream error details: ${text.substring(0, 200)}`);
        return res.status(response.status).json({ 
          error: "Google Script Error", 
          details: text.substring(0, 500) 
        });
      }

      try {
        const json = JSON.parse(text);
        res.json(json);
      } catch {
        console.warn(`[GAS PROXY] Response was not JSON. Returning raw text.`);
        if (text.includes('<!DOCTYPE html>')) {
          res.status(502).json({ error: "Google returned HTML (likely an error page). Check Script Quotas." });
        } else {
          res.json({ status: 'success', raw: text });
        }
      }
    } catch (error: any) {
      clearTimeout(timeout);
      const isTimeout = error.name === 'AbortError';
      console.error(`[GAS PROXY] FATAL ERROR:`, isTimeout ? 'Timed out' : error.message);
      res.status(500).json({ 
        error: isTimeout ? "Request to Google timed out." : "Internal Proxy Error",
        message: error.message 
      });
    }
  });

  // NEW: Robust GET proxy for Google Apps Script
  app.get("/api/gas-proxy", async (req, res) => {
    const { url, ...params } = req.query;
    if (!url || typeof url !== 'string') return res.status(400).json({ error: "Missing url" });

    try {
      const targetUrl = new URL(url);
      Object.entries(params).forEach(([key, val]) => {
        if (typeof val === 'string') targetUrl.searchParams.append(key, val);
      });

      console.log(`[GAS GET PROXY] Fetching: ${targetUrl.toString()}`);
      const response = await fetch(targetUrl.toString(), {
        redirect: 'follow',
        headers: { 
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
        }
      });

      const text = await response.text();
      try {
        const json = JSON.parse(text);
        res.json(json);
      } catch {
        res.send(text);
      }
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  app.get("/api/odk/data", async (req, res) => {
    try {
      // 1. Read and Validate projectId/formId
      const projectId = (req.query.projectId as string) || await getProjectId() || '3';
      const formId = req.query.formId as string;
      const limit = req.query.limit as string;
      
      if (!formId) {
        return res.status(400).json({ error: 'Missing formId parameter' });
      }
      // 7. Log safe diagnostics (No secrets)
      console.log(`[ODK PROXY] Data Request - Project: ${projectId}, Form: ${formId}`);

      // 13. Check environment variables
      const email = (process.env.ODK_EMAIL || '').trim();
      if (!email || !(process.env.ODK_PASSWORD || '').trim()) {
        return res.status(500).json({ 
          error: "ODK data API failed", 
          message: "ODK credentials are not configured in environment variables." 
        });
      }

      // 4. Authenticate
      let token;
      try {
        token = await getOdkToken();
      } catch (authErr: any) {
        return res.status(401).json({ 
          error: "ODK data API failed", 
          message: `Authentication failed: ${authErr.message}` 
        });
      }

      // 3. Construct URL
      const baseUrl = `https://central.wassan.org/v1/projects/${projectId}/forms/${encodeURIComponent(formId)}.svc`;
      let url = `${baseUrl}/Submissions`;
      
      const queryParams = [];
      if (limit) queryParams.push(`$top=${limit}`);
      queryParams.push('$count=true');
      if (queryParams.length > 0) url += `?${queryParams.join('&')}`;
      
      // 5. Call ODK Central with timeout
      const controller = new AbortController();
      const timeoutMs = 12000; // Aligned with technical guide (12s limit)
      const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

      try {
        const response = await fetchWithRetry(url, {
          headers: { 
            'Authorization': `Bearer ${token}`,
            'Accept': 'application/json',
            'User-Agent': 'Wassan-App/1.0'
          },
          cache: 'no-store',
          signal: controller.signal
        }, 2, 300);

        clearTimeout(timeoutId);

        // 6. Read ODK response using response.text() FIRST
        const contentType = response.headers.get("content-type") || "";
        const text = await response.text();

        // 7. Log safe diagnostics
        console.log(`[ODK PROXY] Response Status: ${response.status}, Content-Type: ${contentType}`);

        // 8. Handle non-2xx
        if (!response.ok) {
          if (response.status === 401) odkSessionToken = null;
          return res.status(response.status).json({
            error: "ODK request failed",
            odkStatus: response.status,
            odkStatusText: response.statusText,
            details: text.substring(0, 1000)
          });
        }

        // 9. Parse JSON safely
        try {
          const data = JSON.parse(text);
          if (Array.isArray(data)) {
            return res.json({ value: data });
          }
          res.json(data);
        } catch (parseError: any) {
          return res.status(500).json({
            error: "ODK request failed",
            odkStatus: response.status,
            odkStatusText: "Invalid JSON response",
            details: text.substring(0, 1000)
          });
        }

      } catch (fetchErr: any) {
        clearTimeout(timeoutId);
        if (fetchErr.name === 'AbortError') {
          return res.status(504).json({ 
            error: "ODK data API failed", 
            message: `Request to ODK Central timed out after ${timeoutMs/1000}s` 
          });
        }
        throw fetchErr;
      }
    } catch (error: any) {
      // 11/12. Catch everything and return useful JSON
      console.error("[ODK PROXY] FATAL EXCEPTION:", error);
      res.status(500).json({
        error: "ODK data API failed",
        message: error.message || "Network error communicating with ODK Central"
      });
    }
  });

  app.get("/api/odk/odata", async (req, res) => {
    const { formId, query } = req.query;
    
    if (!formId || typeof formId !== 'string') {
      return res.status(400).json({ error: 'Missing formId parameter' });
    }

    try {
      const token = await getOdkToken();
      // Use query param if provided, otherwise resolve
      const projectId = (req.query.projectId as string) || await getProjectId();
      
      // ODK Central OData normally exposes root submissions through {formId}.svc/Submissions
      const baseUrl = `https://central.wassan.org/v1/projects/${projectId}/forms/${encodeURIComponent(formId as string)}.svc`;
      const url = `${baseUrl}/Submissions${query ? `?${query}` : ''}`;
      
      console.log(`[ODK ODATA] Resolved Project: ${projectId}, Form: ${formId}`);
      console.log(`[ODK ODATA] URL: ${url}`);

      const response = await fetchWithRetry(url, {
        headers: { 
          'Authorization': `Bearer ${token}`,
          'Accept': 'application/json',
          'User-Agent': 'Wassan-App/1.0'
        },
        cache: 'no-store'
      }, 2, 300);

      const contentType = response.headers.get('content-type') || '';
      const status = response.status;
      const text = await response.text();

      console.log(`[ODK PROXY] Status: ${status}`);
      console.log(`[ODK PROXY] Content-Type: ${contentType}`);
      
      if (!response.ok) {
        if (status === 401) odkSessionToken = null;
        console.error(`[ODK PROXY] Fetch failed with status ${status}`);
        console.error(`[ODK PROXY] Error Body: ${text.substring(0, 1000)}`);
        
        // If 404, maybe "Submissions" is not the right EntitySet?
        if (status === 404) {
          return res.status(404).json({
            error: `OData endpoint not found (404).`,
            details: `The URL '${url}' returned a 404. This might mean the Form ID '${formId}' is incorrect or the OData service does not have a 'Submissions' entity set.`,
            odkResponse: text.substring(0, 500),
            suggestedUrl: baseUrl
          });
        }

        return res.status(status).json({ 
          error: `ODK Central Error (${status})`, 
          details: text.substring(0, 1000),
          url: url
        });
      }

      if (!contentType || !contentType.includes('application/json')) {
        console.error(`[ODK PROXY] Response is not JSON. Content-Type: ${contentType}`);
        
        if (text.trim().startsWith('<!DOCTYPE') || text.trim().startsWith('<html')) {
          return res.status(500).json({
            error: 'ODK Central returned an HTML page instead of JSON data.',
            details: 'This usually happens if there is a redirection, a login requirement, or a server-side error that returned an HTML page.',
            htmlSnippet: text.substring(0, 500)
          });
        }

        return res.status(500).json({
          error: `ODK response is not JSON. Content-Type: ${contentType}`,
          details: text.substring(0, 500)
        });
      }

      try {
        const data = JSON.parse(text);
        res.json(data);
      } catch (parseError: any) {
        console.error(`[ODK PROXY] JSON Parse Error: ${parseError.message}`);
        res.status(500).json({ 
          error: 'Failed to parse ODK response as JSON', 
          details: text.substring(0, 1000),
          parseErrorMessage: parseError.message
        });
      }
    } catch (error: any) {
      const status = error.status || 500;
      res.status(status).json({ 
        error: error.message || 'Internal Proxy Error', 
        details: error.details || error.message,
        source: 'ODK_ODATA'
      });
    }
  });

  app.get("/api/odk-status", async (req, res) => {
    const email = (process.env.ODK_EMAIL || '').trim();
    const password = (process.env.ODK_PASSWORD || '').trim();
    const projectId = await getProjectId();
    
    res.json({
      status: "online",
      email_configured: !!email,
      password_configured: !!password,
      odk_configured: !!(email && password),
      project_id: projectId,
      env_project_id: process.env.ODK_PROJECT_ID || "Not Set",
      google_configured: false, 
      env: process.env.NODE_ENV || "development",
      is_vercel: !!process.env.VERCEL,
      timestamp: new Date().toISOString()
    });
  });

  app.get("/api/odk/debug", async (req, res) => {
    try {
      const email = (process.env.ODK_EMAIL || '').trim();
      const hasEmail = !!email;
      const hasPass = !!(process.env.ODK_PASSWORD || '').trim();
      const projectId = await getProjectId();
      
      if (!hasEmail || !hasPass) {
        return res.json({ 
          status: 'error', 
          message: 'Missing ODK credentials in environment',
          env: { hasEmail, hasPass, projectId: process.env.ODK_PROJECT_ID } 
        });
      }

      const token = await getOdkToken();
      
      const projectsRes = await fetchWithRetry(`https://central.wassan.org/v1/projects`, {
        headers: { 'Authorization': `Bearer ${token}` }
      }, 2, 300);
      
      const projects = await projectsRes.json();
      
      res.json({
        status: 'ok',
        message: 'Successfully connected to ODK Central',
        projectId,
        availableProjects: Array.isArray(projects) ? projects.map((p: any) => ({ id: p.id, name: p.name })) : 'failed to list',
        auth: 'verified'
      });
    } catch (error: any) {
      res.status(500).json({ 
        status: 'error', 
        message: error.message,
        details: 'Failed to verify ODK connectivity'
      });
    }
  });

  app.get("/api/odk/status", async (req, res) => {
    try {
      const email = (process.env.ODK_EMAIL || '').trim();
      if (!email) return res.status(200).json({ status: 'error', message: 'ODK_EMAIL not configured' });
      
      const token = await getOdkToken();
      const projectId = await getProjectId();
      
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 5000);

      try {
        const projectRes = await fetchWithRetry(`https://central.wassan.org/v1/projects/${projectId}`, {
          headers: { 
            'Authorization': `Bearer ${token}`,
            'User-Agent': 'Wassan-App/1.0'
          },
          signal: controller.signal
        }, 2, 300);
        
        clearTimeout(timeoutId);
        
        if (!projectRes.ok) {
          if (projectRes.status === 401) odkSessionToken = null;
          return res.status(200).json({ 
            status: 'error', 
            message: `ODK Central connection failed: ${projectRes.status}`,
            projectId 
          });
        }
        
        const projectData = await projectRes.json();
        res.json({ 
          status: 'ok', 
          project: projectData.name, 
          projectId: projectData.id,
          email: email.split('@')[0] + '@...' 
        });
      } catch (innerErr: any) {
        clearTimeout(timeoutId);
        throw innerErr;
      }
    } catch (e: any) {
      console.error("[STATUS API ERROR]", e);
      res.status(200).json({ 
        status: 'error', 
        message: e.name === 'AbortError' ? 'ODK status check timed out' : e.message 
      });
    }
  });

  // ============================================================================
  // ODK CENTRAL LIVE MATERIAL DISTRIBUTION API (GET /api/material-distributions)
  // ============================================================================
  interface OdkMaterialDistributionRecord {
    unique_id: string;
    submission_id: string;
    repeat_id: string;
    beneficiary_id: string;
    farmer_id: string;
    beneficiary_name: string;
    phone: string;
    gender: string;
    age: string;
    cluster: string;
    gp: string;
    village: string;
    activity: string;
    material_id: string;
    material_code: string;
    material_name: string;
    quantity: number;
    unit: string;
    distribution_date: string;
    distributor_name: string;
    photo: string;
    submission_date: string;
    submitter: string;
  }

  let materialDistCache: {
    data: OdkMaterialDistributionRecord[];
    submissionsCount: number;
    lastSynced: string;
    fetchedAt: number;
  } | null = null;
  let materialDistInFlight: Promise<{
    data: OdkMaterialDistributionRecord[];
    submissionsCount: number;
    lastSynced: string;
    fetchedAt: number;
  }> | null = null;
  const MATERIAL_DIST_CACHE_TTL_MS = 5 * 60 * 1000;

  async function fetchOdkOdataAllPages(
    initialUrl: string,
    serviceBaseUrl: string,
    token: string,
    label: string
  ): Promise<any[]> {
    const allItems: any[] = [];
    let nextUrl: string | null = initialUrl;
    let page = 0;
    const MAX_PAGES = 50;

    while (nextUrl && page < MAX_PAGES) {
      page++;
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 25000);

      try {
        console.log(`[ODK MATERIAL DIST] Fetching ${label} page ${page}`);
        const response = await fetchWithRetry(
          nextUrl,
          {
            headers: {
              'Authorization': `Bearer ${token}`,
              'Accept': 'application/json',
              'User-Agent': 'Wassan-App/1.0'
            },
            cache: 'no-store',
            signal: controller.signal
          },
          2,
          400
        );
        clearTimeout(timeoutId);

        const text = await response.text();
        if (!response.ok) {
          if (response.status === 401) odkSessionToken = null;
          const err: any = new Error(`ODK Central returned ${response.status} while fetching ${label}`);
          err.status = response.status;
          err.details = text.substring(0, 600);
          throw err;
        }

        let json: any;
        try {
          json = JSON.parse(text);
        } catch {
          const err: any = new Error(`Invalid JSON received from ODK Central for ${label} (page ${page})`);
          err.status = 502;
          err.details = text.substring(0, 400);
          throw err;
        }

        const pageRows = Array.isArray(json) ? json : (Array.isArray(json.value) ? json.value : []);
        allItems.push(...pageRows);

        const rawNext = json && typeof json['@odata.nextLink'] === 'string' ? json['@odata.nextLink'] : null;
        if (rawNext) {
          nextUrl = rawNext.startsWith('http')
            ? rawNext
            : `${serviceBaseUrl.replace(/\/$/, '')}/${rawNext.replace(/^\//, '')}`;
        } else {
          nextUrl = null;
        }
      } catch (err: any) {
        clearTimeout(timeoutId);
        if (err.name === 'AbortError') {
          const timeoutErr: any = new Error(`ODK Central request timed out on ${label} page ${page}`);
          timeoutErr.status = 504;
          throw timeoutErr;
        }
        throw err;
      }
    }

    return allItems;
  }

  async function fetchLiveOdkMaterialDistributions(projectId: string) {
    const email = (process.env.ODK_EMAIL || '').trim();
    const password = (process.env.ODK_PASSWORD || '').trim();
    if (!email || !password) {
      const err: any = new Error('ODK credentials are not configured in server environment variables (ODK_EMAIL / ODK_PASSWORD).');
      err.status = 500;
      throw err;
    }

    const token = await getOdkToken();
    const formId = 'Material_distribution';
    const serviceBaseUrl = `https://central.wassan.org/v1/projects/${encodeURIComponent(projectId)}/forms/${encodeURIComponent(formId)}.svc`;
    const submissionsUrl = `${serviceBaseUrl}/Submissions?%24expand=*`;

    const submissions = await fetchOdkOdataAllPages(submissionsUrl, serviceBaseUrl, token, 'Submissions');

    // Filter out deleted or rejected submissions
    const activeSubmissions = submissions.filter(
      (s: any) => !s?.__system?.deletedAt && s?.__system?.reviewState !== 'rejected'
    );

    // Check if $expand=* returned nested repeat arrays (distribution_details or materials_details)
    let hasInlineRepeats = activeSubmissions.some(
      (s: any) =>
        (Array.isArray(s?.distribution_details) && s.distribution_details.length > 0) ||
        (Array.isArray(s?.materials_details) && s.materials_details.length > 0)
    );

    // Fallback: if $expand=* did not inline repeat records, inspect service document and fetch repeat entity separately
    const fallbackRepeatsByParent = new Map<string, any[]>();
    if (!hasInlineRepeats && activeSubmissions.length > 0) {
      console.warn('[ODK MATERIAL DIST] $expand=* returned no inline repeats; inspecting OData service document...');
      const svcResp = await fetchWithRetry(serviceBaseUrl, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Accept': 'application/json',
          'User-Agent': 'Wassan-App/1.0'
        }
      }, 2, 300);
      if (svcResp.ok) {
        const svcText = await svcResp.text();
        try {
          const svcJson = JSON.parse(svcText);
          const repeatEntity = (svcJson?.value || []).find(
            (e: any) => typeof e?.url === 'string' && e.url !== 'Submissions' && (e.url.includes('distribution_details') || e.url.includes('materials_details'))
          );
          if (repeatEntity?.url) {
            const repeatRows = await fetchOdkOdataAllPages(
              `${serviceBaseUrl}/${repeatEntity.url}`,
              serviceBaseUrl,
              token,
              repeatEntity.url
            );
            repeatRows.forEach((rep: any) => {
              const pId = rep['__Submissions-id'] || rep.PARENT_KEY;
              if (!pId) return;
              if (!fallbackRepeatsByParent.has(pId)) fallbackRepeatsByParent.set(pId, []);
              fallbackRepeatsByParent.get(pId)!.push(rep);
            });
            hasInlineRepeats = fallbackRepeatsByParent.size > 0;
          }
        } catch {
          console.warn('[ODK MATERIAL DIST] Could not parse service document JSON');
        }
      }
    }

    const dedupedRecords = new Map<string, OdkMaterialDistributionRecord>();

    activeSubmissions.forEach((sub: any) => {
      const submissionId = String(sub.__id || sub.meta?.instanceID || '').trim();
      if (!submissionId) return;

      const benDetails = sub.beneficiary_details || {};
      const basicInfo = sub.basic_info || {};
      const systemInfo = sub.__system || {};

      const beneficiaryId = String(
        benDetails.beneficiary_adhaar || benDetails.adhaar1 || benDetails.adhaar2 || ''
      ).trim();
      const farmerId = String(sub.farmer_id || '').trim();
      const beneficiaryName = String(
        benDetails.beneficiary_name || benDetails.name1 || benDetails.name2 || ''
      ).trim();
      const phone = String(
        benDetails.beneficiary_phone || benDetails.mobile1 || benDetails.mobile2 || ''
      ).trim();
      const gender = String(
        benDetails.beneficiary_gender || benDetails.gender1 || benDetails.gender2 || ''
      ).trim();
      const age = String(
        benDetails.beneficiary_age || benDetails.age1 || benDetails.age2 || ''
      ).trim();
      const cluster = String(basicInfo.cluster || '').trim();
      const gp = String(basicInfo.gp || '').trim();
      const village = String(basicInfo.village || '').trim();
      const activity = String(basicInfo.activity || '').trim();
      const photo = String(sub.image || '').trim();
      const submissionDate = String(systemInfo.submissionDate || '').trim();
      const submitter = String(systemInfo.submitterName || '').trim();

      const repeatItems: any[] = Array.isArray(sub.distribution_details)
        ? sub.distribution_details
        : Array.isArray(sub.materials_details)
          ? sub.materials_details
          : (fallbackRepeatsByParent.get(submissionId) || []);

      repeatItems.forEach((rep: any, idx: number) => {
        if (!rep || typeof rep !== 'object') return;
        const matDetails = rep.materials_details || rep;
        const repeatId = String(rep.__id || `${idx}`).trim();
        const uniqueId = `${submissionId}::${repeatId}`;

        const materialCode = String(rep.this_material_code || matDetails.this_material_code || '').trim();
        const materialName = String(
          rep.this_material_label || matDetails.this_material_label || materialCode || ''
        ).trim();
        const materialId = String(matDetails.material_id || rep.material_id || '').trim();
        const rawQty = matDetails.material_count ?? rep.material_count ?? 0;
        const quantity = Number(rawQty) || 0;
        const unit = String(matDetails.material_unit || rep.material_unit || '').trim();
        const rawDistDate = String(
          matDetails.distributed_date || rep.distributed_date || (submissionDate ? submissionDate.split('T')[0] : '')
        ).trim();
        const distributionDate = rawDistDate.includes('T') ? rawDistDate.split('T')[0] : rawDistDate;
        const distributorName = String(
          matDetails.destributor_name || matDetails.distributor_name || rep.destributor_name || ''
        ).trim();

        if (!materialName && !materialCode) return;

        dedupedRecords.set(uniqueId, {
          unique_id: uniqueId,
          submission_id: submissionId,
          repeat_id: repeatId,
          beneficiary_id: beneficiaryId,
          farmer_id: farmerId,
          beneficiary_name: beneficiaryName,
          phone,
          gender,
          age,
          cluster,
          gp,
          village,
          activity,
          material_id: materialId,
          material_code: materialCode,
          material_name: materialName,
          quantity,
          unit,
          distribution_date: distributionDate,
          distributor_name: distributorName,
          photo,
          submission_date: submissionDate,
          submitter
        });
      });
    });

    const now = Date.now();
    return {
      data: Array.from(dedupedRecords.values()),
      submissionsCount: activeSubmissions.length,
      lastSynced: new Date(now).toISOString(),
      fetchedAt: now
    };
  }

  app.get("/api/material-distributions", async (req, res) => {
    const forceRefresh = req.query.refresh === 'true' || req.query.refresh === '1';
    const projectId = String(req.query.projectId || (await getProjectId()) || '3').trim();

    try {
      if (
        !forceRefresh &&
        materialDistCache &&
        Date.now() - materialDistCache.fetchedAt < MATERIAL_DIST_CACHE_TTL_MS
      ) {
        return res.json({
          success: true,
          total: materialDistCache.data.length,
          submissions_count: materialDistCache.submissionsCount,
          last_synced: materialDistCache.lastSynced,
          cached: true,
          source: 'ODK Central (Material_distribution)',
          data: materialDistCache.data
        });
      }

      if (!materialDistInFlight || forceRefresh) {
        materialDistInFlight = fetchLiveOdkMaterialDistributions(projectId)
          .then((result) => {
            materialDistCache = result;
            materialDistInFlight = null;
            return result;
          })
          .catch((err) => {
            materialDistInFlight = null;
            throw err;
          });
      }

      const result = await materialDistInFlight;
      return res.json({
        success: true,
        total: result.data.length,
        submissions_count: result.submissionsCount,
        last_synced: result.lastSynced,
        cached: false,
        source: 'ODK Central (Material_distribution)',
        data: result.data
      });
    } catch (error: any) {
      const status = error.status || 500;
      console.error('[ODK MATERIAL DIST ERROR]', error.message);
      return res.status(status).json({
        success: false,
        error: error.message || 'Failed to fetch Material Distribution data from ODK Central',
        details: error.details || undefined,
        last_synced: materialDistCache?.lastSynced || null
      });
    }
  });

  // ============================================================================
  // SERVER-SIDE MATERIAL DISTRIBUTION INDEXER & API
  // ============================================================================
  const ASSET_DISTRIBUTION_URL = "https://docs.google.com/spreadsheets/d/e/2PACX-1vRnf96Py7icFx4_-yDw0a6xp9_pDOIfDJNHk5nUpBFDeJohuIq5RpbhShAlZlG7k4M8xTHarmZqmPX-/pub?gid=1409614466&single=true&output=csv";
  
  let cachedMaterialsMap = new Map<string, any[]>();
  let lastMaterialsFetch = 0;

  function parseCSVLine(line: string): string[] {
    const vals: string[] = [];
    let cur = "";
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const char = line[i];
      if (char === '"') inQuotes = !inQuotes;
      else if (char === "," && !inQuotes) {
        vals.push(cur.trim().replace(/^"|"$/g, ""));
        cur = "";
      } else {
        cur += char;
      }
    }
    vals.push(cur.trim().replace(/^"|"$/g, ""));
    return vals;
  }

  async function refreshMaterialsCache() {
    if (Date.now() - lastMaterialsFetch < 5 * 60 * 1000 && cachedMaterialsMap.size > 0) return;
    try {
      console.log("[MATERIALS] Refreshing material distribution cache...");
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 3000);
      const res = await fetch(ASSET_DISTRIBUTION_URL, {
        redirect: 'follow',
        headers: {
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
          "Accept": "text/csv,text/plain,*/*"
        },
        signal: controller.signal
      });
      clearTimeout(timeoutId);
      if (!res.ok) {
        console.error("[MATERIALS] Failed to fetch distribution sheet:", res.status);
        return;
      }
      const text = await res.text();
      const lines = text.trim().split(/\r?\n/).filter(Boolean);
      if (lines.length < 2) return;

      const headers = parseCSVLine(lines[0]).map(h => h.toLowerCase().trim());
      const map = new Map<string, any[]>();

      lines.slice(1).forEach(l => {
        const row = parseCSVLine(l);
        const getCol = (keys: string[]) => {
          for (const k of keys) {
            const idx = headers.findIndex(h => h === k || h.includes(k));
            if (idx !== -1 && row[idx]) return row[idx].trim();
          }
          return "";
        };

        const bId = getCol(["ben_id", "beneficiary id", "adhaar"]).toLowerCase();
        const fId = getCol(["farmer id", "farmer_id", "hh id"]).toLowerCase();
        const bName = getCol(["beneficiary name", "name"]).toLowerCase();
        const vName = getCol(["village"]).toLowerCase();
        const label = getCol(["this_material_label", "material", "asset"]);
        const count = parseFloat(getCol(["materials_details-material_count"])) || 1;
        const unit = getCol(["materials_details-material_unit"]) || "Unit";
        const date = getCol(["materials_details-distributed_date"]);
        const materialId = getCol(["material_id"]);

        if (label) {
          const item = { label, count, unit, date, materialId };
          if (bId) {
            if (!map.has(bId)) map.set(bId, []);
            map.get(bId)!.push(item);
          }
          if (fId && fId !== bId) {
            if (!map.has(fId)) map.set(fId, []);
            map.get(fId)!.push(item);
          }
          if (bName && vName) {
            const combo = `${bName}_${vName}`;
            if (!map.has(combo)) map.set(combo, []);
            map.get(combo)!.push(item);
          }
          const cleanName = bName.replace(/[^a-z0-9]/g, "");
          const cleanVillage = vName.replace(/[^a-z0-9]/g, "");
          if (cleanName) {
            if (!map.has(cleanName)) map.set(cleanName, []);
            map.get(cleanName)!.push(item);
            if (cleanVillage) {
              const comboClean = `${cleanName}_${cleanVillage}`;
              if (!map.has(comboClean)) map.set(comboClean, []);
              map.get(comboClean)!.push(item);
            }
          }
        }
      });

      cachedMaterialsMap = map;
      lastMaterialsFetch = Date.now();
      console.log(`[MATERIALS] Cached ${map.size} unique keys from ${lines.length - 1} distribution rows.`);
    } catch (e: any) {
      if (e.name !== 'AbortError') {
        console.error("[MATERIALS] Cache refresh error:", e.message);
      }
    }
  }

  app.get("/api/materials/all", (req, res) => {
    try {
      if (cachedMaterialsMap.size === 0) {
        refreshMaterialsCache().catch(() => {});
      }
      const obj: Record<string, any[]> = {};
      let count = 0;
      cachedMaterialsMap.forEach((val, key) => {
        if (count < 3000) {
          obj[key] = val;
          count++;
        }
      });
      res.json({ success: true, count: cachedMaterialsMap.size, map: obj });
    } catch {
      res.json({ success: true, count: 0, map: {} });
    }
  });

  app.get("/api/materials/query", async (req, res) => {
    try {
      if (cachedMaterialsMap.size === 0) {
        await refreshMaterialsCache().catch(() => {});
      }

      const candidates: string[] = [
        String(req.query.id || ""),
        String(req.query.beneficiaryId || ""),
        String(req.query.farmerId || ""),
        String(req.query.hhId || ""),
        String(req.query.adhaar || "")
      ].filter(Boolean).map(s => s.toLowerCase().trim());

      let matched: any[] = [];
      for (const cid of candidates) {
        if (cachedMaterialsMap.has(cid)) {
          matched = cachedMaterialsMap.get(cid)!;
          break;
        }
      }

      if (matched.length === 0) {
        const rawName = String(req.query.name || "").toLowerCase().replace(/[^a-z0-9]/g, "");
        const rawVillage = String(req.query.village || "").toLowerCase().replace(/[^a-z0-9]/g, "");
        if (rawName && rawVillage && cachedMaterialsMap.has(`${rawName}_${rawVillage}`)) {
          matched = cachedMaterialsMap.get(`${rawName}_${rawVillage}`)!;
        } else if (rawName && cachedMaterialsMap.has(rawName)) {
          matched = cachedMaterialsMap.get(rawName)!;
        }
      }

      res.json({ success: true, count: matched.length, materials: matched });
    } catch {
      res.json({ success: true, count: 0, materials: [] });
    }
  });

  // ============================================================================
  // BENEFICIARY ACKNOWLEDGEMENT & TRACKING API ROUTES (With Persistent Scanned Copy Storage)
  // ============================================================================
  const resolveScannedCopiesDir = () => {
    const primaryDir = path.join(process.cwd(), 'uploads', 'scanned-acknowledgements');
    try {
      fs.mkdirSync(primaryDir, { recursive: true });
      return primaryDir;
    } catch {
      const fallbackDir = path.join('/tmp', 'scanned-acknowledgements');
      try {
        fs.mkdirSync(fallbackDir, { recursive: true });
      } catch {
        // ignore if completely read-only
      }
      return fallbackDir;
    }
  };

  const SCANNED_COPIES_DIR = resolveScannedCopiesDir();
  const SCANNED_DOCS_INDEX_PATH = path.join(SCANNED_COPIES_DIR, 'index.json');
  const ACK_STATE_PATH = path.join(SCANNED_COPIES_DIR, 'acknowledgements-state.json');

  const loadJsonArraySafe = (filePath: string): any[] => {
    try {
      if (fs.existsSync(filePath)) {
        const raw = fs.readFileSync(filePath, 'utf8');
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch (err) {
      console.warn(`Could not read persisted state from ${filePath}:`, err);
    }
    return [];
  };

  const saveJsonArraySafe = (filePath: string, data: any[]) => {
    try {
      fs.mkdirSync(path.dirname(filePath), { recursive: true });
      fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf8');
    } catch (err) {
      console.warn(`Could not persist state to ${filePath}:`, err);
    }
  };

  const memoryBeneficiaryDocuments: any[] = loadJsonArraySafe(SCANNED_DOCS_INDEX_PATH);
  const memoryAcknowledgements: any[] = loadJsonArraySafe(ACK_STATE_PATH);
  const memoryAckMappings: any[] = [];
  const DEFAULT_ACK_MAPPING_URL = 'https://script.google.com/macros/s/AKfycbzRuivTRI8pD5VM6Jm1TrPS_HF_v7npP8t9Vpdiw-lv-gwYTpFrWAnMtbg1yZERPzwhpA/exec';

  const normalizeToken = (val: any) => String(val || '').trim().toLowerCase().replace(/^uuid:/i, '');

  // Always compute the next unused sequential ID (P1198-BHM-2026-001001+) without colliding with any existing ID
  const getNextSequentialAckNumber = () => {
    const existingSet = new Set<string>();
    let maxSeq = 1000;
    const inspectId = (rawId: any) => {
      const clean = String(rawId || '').trim();
      if (!clean) return;
      existingSet.add(clean.toLowerCase());
      const m = clean.match(/p1198-bhm-2026-(\d{6})$/i);
      if (m) {
        const n = parseInt(m[1], 10);
        // Only treat < 100000 as sequential so legacy 6-digit hash IDs don't jump the sequence
        if (!isNaN(n) && n < 100000 && n > maxSeq) {
          maxSeq = n;
        }
      }
    };
    memoryAcknowledgements.forEach(a => inspectId(a.acknowledgement_number));
    memoryAckMappings.forEach(m => inspectId(m.acknowledgementId));
    let nextNum = maxSeq + 1;
    let candidate = `P1198-BHM-2026-${String(nextNum).padStart(6, '0')}`;
    while (existingSet.has(candidate.toLowerCase())) {
      nextNum++;
      candidate = `P1198-BHM-2026-${String(nextNum).padStart(6, '0')}`;
    }
    return candidate;
  };

  // Find an existing locked acknowledgement record by normalized UUID, Beneficiary ID + Activity, or Ack ID
  const findExistingAckRecord = (payload: any) => {
    const idToken = String(payload.id || '').trim();
    const ackNumToken = normalizeToken(payload.acknowledgement_number || payload.acknowledgementId || payload.ackId);
    const uuidToken = normalizeToken(payload.activity_status_UUID || payload.activityStatusUuid || payload.submissionId || payload.uuid);
    const benIdToken = normalizeToken(payload.beneficiary_id || payload.beneficiaryId || payload.farmerId || payload.farmer_id || payload.hhId);
    const actToken = normalizeToken(payload.activity_name || payload.activityName || payload.activity);

    return memoryAcknowledgements.find(a => {
      if (idToken && (a.id === idToken || normalizeToken(a.acknowledgement_number) === normalizeToken(idToken))) return true;
      if (uuidToken && normalizeToken(a.activity_status_UUID) === uuidToken) return true;
      if (benIdToken && benIdToken !== '-' && actToken) {
        const aIds = [a.beneficiary_id, a.farmerId, a.farmer_id].map(normalizeToken).filter(Boolean);
        if (aIds.includes(benIdToken) && normalizeToken(a.activity_name) === actToken) return true;
      }
      if (ackNumToken && normalizeToken(a.acknowledgement_number) === ackNumToken) return true;
      return false;
    }) || null;
  };

  const findLockedAckIdFromMappings = (payload: any): string => {
    const existingAck = findExistingAckRecord(payload);
    if (existingAck?.acknowledgement_number) return existingAck.acknowledgement_number;

    const uuidToken = normalizeToken(payload.activity_status_UUID || payload.activityStatusUuid || payload.submissionId || payload.uuid);
    const benIdToken = normalizeToken(payload.beneficiary_id || payload.beneficiaryId || payload.farmerId || payload.hhId);
    const actToken = normalizeToken(payload.activity_name || payload.activityName || payload.activity);

    const existingMap = memoryAckMappings.find(m =>
      (uuidToken && normalizeToken(m.uuid) === uuidToken) ||
      (benIdToken && benIdToken !== '-' && actToken && normalizeToken(m.beneficiaryId) === benIdToken && normalizeToken(m.activityName || m.activity) === actToken)
    );
    return existingMap?.acknowledgementId ? String(existingMap.acknowledgementId).trim() : '';
  };

  const findMatchingScannedDocForAck = (ack: any) => {
    if (!ack || memoryBeneficiaryDocuments.length === 0) return null;
    const ackNum = normalizeToken(ack.acknowledgement_number || ack.acknowledgementId);
    const ackUuid = normalizeToken(ack.activity_status_UUID || ack.uuid || ack.submissionId);
    const ackBenId = normalizeToken(ack.beneficiary_id || ack.beneficiaryId || ack.farmer_id || ack.farmerId);
    const ackActivity = normalizeToken(ack.activity_name || ack.activityName || ack.activity);
    const ackName = normalizeToken(ack.beneficiary_name || ack.beneficiaryName || ack.name);

    // 1. Exact acknowledgement number match
    if (ackNum) {
      const byAck = memoryBeneficiaryDocuments.find(d => normalizeToken(d.acknowledgementId || d.acknowledgement_number) === ackNum);
      if (byAck) return byAck;
    }
    // 2. Exact Activity Status UUID match
    if (ackUuid) {
      const byUuid = memoryBeneficiaryDocuments.find(d => normalizeToken(d.submissionId || d.activityStatusUuid || d.uuid) === ackUuid);
      if (byUuid) return byUuid;
    }
    // 3. Beneficiary ID + Activity match
    if (ackBenId && ackBenId !== '-' && ackActivity) {
      const byIdAct = memoryBeneficiaryDocuments.find(d => {
        const dIds = [d.beneficiaryId, d.farmerId, d.hhId].map(normalizeToken).filter(Boolean);
        return dIds.includes(ackBenId) && normalizeToken(d.activity) === ackActivity;
      });
      if (byIdAct) return byIdAct;
    }
    // 4. Beneficiary ID match
    if (ackBenId && ackBenId !== '-') {
      const byId = memoryBeneficiaryDocuments.find(d => {
        const dIds = [d.beneficiaryId, d.farmerId, d.hhId].map(normalizeToken).filter(Boolean);
        return dIds.includes(ackBenId);
      });
      if (byId) return byId;
    }
    // 5. Beneficiary Name + Activity match
    if (ackName && ackActivity) {
      const byNameAct = memoryBeneficiaryDocuments.find(d => {
        const dName = normalizeToken(d.beneficiaryName);
        return dName && (dName === ackName || dName.startsWith(ackName + ' -') || ackName.startsWith(dName + ' -')) && normalizeToken(d.activity) === ackActivity;
      });
      if (byNameAct) return byNameAct;
    }
    return null;
  };

  const hydrateAckWithScannedDoc = (ack: any) => {
    const matchedDoc = findMatchingScannedDocForAck(ack);
    if (!matchedDoc) return ack;
    return {
      ...ack,
      hard_copy_status: ack.hard_copy_status === 'VERIFIED' ? 'VERIFIED' : 'RECEIVED',
      received_date: ack.received_date || matchedDoc.timestamp || new Date().toISOString(),
      received_by: ack.received_by || matchedDoc.receivedBy || 'Office Staff',
      scanned_copy_url: matchedDoc.fileUrl || ack.scanned_copy_url || ack.google_drive_url || '',
      scanned_copy_name: matchedDoc.fileName || ack.scanned_copy_name || 'Signed_Letter.pdf',
      scanned_copy_mime: matchedDoc.mimeType || ack.scanned_copy_mime || 'application/pdf',
      google_drive_url: matchedDoc.googleDriveUrl || ack.google_drive_url || '',
      scanned_uploaded_at: matchedDoc.timestamp || ack.scanned_uploaded_at || '',
      scanned_uploaded_by: matchedDoc.receivedBy || ack.scanned_uploaded_by || ''
    };
  };

  // Serve persistently stored scanned copies safely (PDF / JPG / PNG / WebP)
  app.get('/api/scanned-copies/:filename', (req, res) => {
    const rawFilename = String(req.params.filename || '');
    const safeName = path.basename(rawFilename);
    if (!safeName || !/^[a-zA-Z0-9._-]+$/.test(safeName)) {
      return res.status(400).json({ error: 'Invalid filename' });
    }
    const resolvedDir = path.resolve(SCANNED_COPIES_DIR);
    const fullPath = path.resolve(SCANNED_COPIES_DIR, safeName);
    if (!fullPath.startsWith(resolvedDir + path.sep) || !fs.existsSync(fullPath)) {
      return res.status(404).json({ error: 'Scanned copy not found' });
    }
    const ext = path.extname(safeName).toLowerCase();
    const mimeByExt: Record<string, string> = {
      '.pdf': 'application/pdf',
      '.jpg': 'image/jpeg',
      '.jpeg': 'image/jpeg',
      '.png': 'image/png',
      '.webp': 'image/webp'
    };
    const contentType = mimeByExt[ext] || 'application/octet-stream';
    res.setHeader('Content-Type', contentType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Disposition', `inline; filename="${safeName}"`);
    fs.createReadStream(fullPath).pipe(res);
  });

  const syncMappingToGoogleSheet = async (records: any[], timeoutMs = 8000): Promise<any | null> => {
    const gasUrl = process.env.ACKNOWLEDGEMENT_MAPPING_SCRIPT_URL || process.env.UPLOAD_LETTERS_SCRIPT_URL || DEFAULT_ACK_MAPPING_URL;
    if (gasUrl && gasUrl.startsWith('http') && records && records.length > 0) {
      try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
        const resp = await fetch(gasUrl, {
          method: 'POST',
          redirect: 'follow',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ items: records }),
          signal: controller.signal
        });
        clearTimeout(timeoutId);
        const text = await resp.text();
        try {
          return JSON.parse(text);
        } catch {
          return null;
        }
      } catch (err: any) {
        if (err.name !== 'AbortError') {
          console.warn('Sync to GAS mapping notice:', err.message);
        }
      }
    }
    return null;
  };

  let lastSheetSyncAt = 0;

  const upsertFromSheetRecord = (rec: {
    timestamp: string;
    uuid: string;
    ackId: string;
    benId: string;
    benName: string;
    activity: string;
    cluster: string;
    gp: string;
    village: string;
    generatedBy: string;
    remarks: string;
    fileUrl?: string;
    fileName?: string;
    fileId?: string;
    hardCopyStatus?: string;
    photographyConsent?: string;
    receivedBy?: string;
    receivedDate?: string;
  }) => {
    const {
      timestamp, uuid, ackId, benId, benName, activity, cluster, gp, village,
      generatedBy, remarks, fileUrl = '', fileName = '', fileId = '',
      hardCopyStatus = '', photographyConsent = '', receivedBy = '', receivedDate = ''
    } = rec;

    if (!uuid && !ackId && !benId) return;

    const uNorm = normalizeToken(uuid);
    const aNorm = normalizeToken(ackId);
    const bNorm = normalizeToken(benId);
    const actNorm = normalizeToken(activity);

    const existingMap = memoryAckMappings.find(m =>
      (uNorm && normalizeToken(m.uuid) === uNorm) ||
      (aNorm && normalizeToken(m.acknowledgementId) === aNorm) ||
      (bNorm && bNorm !== '-' && actNorm && normalizeToken(m.beneficiaryId) === bNorm && normalizeToken(m.activityName) === actNorm)
    );
    if (!existingMap) {
      memoryAckMappings.push({
        timestamp: timestamp || new Date().toISOString(),
        uuid,
        acknowledgementId: ackId,
        beneficiaryId: benId,
        beneficiaryName: benName,
        activityName: activity,
        cluster,
        gp,
        village,
        generatedBy,
        remarks,
        fileUrl,
        fileName,
        fileId,
        hardCopyStatus,
        photographyConsent,
        receivedBy,
        receivedDate
      });
    } else {
      // Preserve locked acknowledgementId, update Drive file & status info if present in sheet
      if (!existingMap.acknowledgementId && ackId) existingMap.acknowledgementId = ackId;
      if (fileUrl && fileUrl.startsWith('http')) {
        existingMap.fileUrl = fileUrl;
        if (fileName) existingMap.fileName = fileName;
        if (fileId) existingMap.fileId = fileId;
      }
      if (hardCopyStatus) existingMap.hardCopyStatus = hardCopyStatus;
      if (photographyConsent) existingMap.photographyConsent = photographyConsent;
      if (receivedBy) existingMap.receivedBy = receivedBy;
      if (receivedDate) existingMap.receivedDate = receivedDate;
    }

    const hasDriveFile = Boolean(fileUrl && fileUrl.startsWith('http'));
    const normalizedStatus = (hardCopyStatus || '').toUpperCase();
    const resolvedStatus =
      normalizedStatus === 'VERIFIED' || normalizedStatus === 'RECEIVED' || normalizedStatus === 'PENDING'
        ? (hasDriveFile && normalizedStatus === 'PENDING' ? 'RECEIVED' : normalizedStatus)
        : (hasDriveFile ? 'RECEIVED' : 'PENDING');

    const normalizedConsent = (photographyConsent || '').toUpperCase();
    const resolvedConsent =
      normalizedConsent === 'YES' || normalizedConsent === 'NO' || normalizedConsent === 'NOT_RECORDED'
        ? normalizedConsent
        : 'NOT_RECORDED';

    const existingAck = findExistingAckRecord({
      acknowledgement_number: ackId,
      activity_status_UUID: uuid,
      beneficiary_id: benId,
      activity_name: activity
    });

    if (!existingAck) {
      const lockedAck = ackId || getNextSequentialAckNumber();
      memoryAcknowledgements.unshift({
        id: 'ack_' + Math.random().toString(36).substring(2, 11),
        acknowledgement_number: lockedAck,
        activity_status_UUID: uuid || benId,
        beneficiary_id: benId || '-',
        activity_name: activity || 'NS',
        beneficiary_name: benName || 'Beneficiary',
        cluster: cluster || '-',
        gp: gp || '-',
        village: village || '-',
        generation_status: 'GENERATED',
        pdf_storage_path: `/acknowledgements/${lockedAck}.pdf`,
        scanned_copy_url: hasDriveFile ? fileUrl : undefined,
        scanned_copy_name: fileName || (hasDriveFile ? 'Signed_Letter.pdf' : undefined),
        google_drive_url: hasDriveFile ? fileUrl : undefined,
        pdf_version: 1,
        hard_copy_status: resolvedStatus,
        received_date: resolvedStatus !== 'PENDING' ? (receivedDate || timestamp || new Date().toISOString()) : null,
        received_by: resolvedStatus !== 'PENDING' ? (receivedBy || generatedBy || 'Office Staff') : null,
        photography_consent: resolvedConsent,
        remarks,
        created_at: timestamp || new Date().toISOString(),
        updated_at: timestamp || new Date().toISOString()
      });
    } else {
      // Sheet is authoritative for Drive URL / locked ID if local record lacks them
      if (hasDriveFile) {
        if (!existingAck.google_drive_url) existingAck.google_drive_url = fileUrl;
        if (!existingAck.scanned_copy_url) existingAck.scanned_copy_url = fileUrl;
        if (fileName && !existingAck.scanned_copy_name) existingAck.scanned_copy_name = fileName;
        if (existingAck.hard_copy_status === 'PENDING') {
          existingAck.hard_copy_status = 'RECEIVED';
          existingAck.received_date = existingAck.received_date || receivedDate || timestamp || new Date().toISOString();
          existingAck.received_by = existingAck.received_by || receivedBy || generatedBy || 'Office Staff';
        }
      }
      if (resolvedStatus !== 'PENDING' && existingAck.hard_copy_status === 'PENDING') {
        existingAck.hard_copy_status = resolvedStatus;
        existingAck.received_date = existingAck.received_date || receivedDate || timestamp || new Date().toISOString();
        existingAck.received_by = existingAck.received_by || receivedBy || generatedBy || 'Office Staff';
      }
      if (resolvedConsent !== 'NOT_RECORDED' && (!existingAck.photography_consent || existingAck.photography_consent === 'NOT_RECORDED')) {
        existingAck.photography_consent = resolvedConsent;
      }
    }
  };

  async function ensureSheetSynced(force = false) {
    const now = Date.now();
    if (!force && now - lastSheetSyncAt < 8000 && memoryAckMappings.length > 0) {
      return;
    }
    lastSheetSyncAt = now;
    try {
      const ACK_UUID_MAPPING_CSV_URL = 'https://docs.google.com/spreadsheets/d/e/2PACX-1vSAtMtNt7dCKE--k55gA9HTpH_S9d72-iKDGG6nr0UK335mejAJQt8oy1g_1-QmUI5b6lwFDT4XCfj_/pub?gid=842780796&single=true&output=csv';
      try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 3500);
        const csvRes = await fetch(ACK_UUID_MAPPING_CSV_URL, { redirect: 'follow', signal: controller.signal });
        clearTimeout(timeoutId);
        if (csvRes.ok) {
          const csvText = await csvRes.text();
          const lines = csvText.trim().split(/\r?\n/).filter(Boolean);
          if (lines.length > 1) {
            const headers = parseCSVLine(lines[0]).map(h => h.toLowerCase().trim());
            lines.slice(1).forEach(l => {
              const row = parseCSVLine(l);
              const getCol = (keys: string[]) => {
                for (const k of keys) {
                  const idx = headers.findIndex(h => h === k || h.includes(k));
                  if (idx !== -1 && row[idx]) return row[idx].trim();
                }
                return '';
              };
              upsertFromSheetRecord({
                timestamp: getCol(['timestamp']),
                uuid: getCol(['uuid', 'instanceid', 'submission']),
                ackId: getCol(['acknowledgement id', 'acknowledgement', 'ack_id', 'ack']),
                benId: getCol(['beneficiary id', 'farmer_id', 'ben_id', 'farmerid']),
                benName: getCol(['beneficiary name', 'name', 'farmer_name']),
                activity: getCol(['activity', 'activity_name']) || 'NS',
                cluster: getCol(['cluster']) || 'Cluster 1',
                gp: getCol(['gp', 'gram_panchayat']) || 'GP',
                village: getCol(['village']) || 'Village',
                generatedBy: getCol(['generated by', 'user']) || 'Admin',
                remarks: getCol(['remarks']) || 'Synced from Published CSV',
                fileUrl: getCol(['scanned file url', 'file url', 'drive url', 'fileurl']),
                fileName: getCol(['scanned file name', 'file name', 'filename']),
                fileId: getCol(['drive file id', 'file id', 'fileid']),
                hardCopyStatus: getCol(['hard copy status', 'hard_copy_status']),
                photographyConsent: getCol(['photography consent', 'consent']),
                receivedBy: getCol(['received by', 'uploaded by']),
                receivedDate: getCol(['received date'])
              });
            });
          }
        }
      } catch {
        // ignore fallback CSV error
      }

      const gasUrl = process.env.ACKNOWLEDGEMENT_MAPPING_SCRIPT_URL || process.env.UPLOAD_LETTERS_SCRIPT_URL || DEFAULT_ACK_MAPPING_URL;
      if (gasUrl && gasUrl.startsWith('http')) {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 4000);
        const gasRes = await fetch(gasUrl, { redirect: 'follow', signal: controller.signal });
        clearTimeout(timeoutId);
        if (gasRes.ok) {
          const gasText = await gasRes.text();
          try {
            const gasData = JSON.parse(gasText);
            if (gasData.success && Array.isArray(gasData.records)) {
              for (const rec of gasData.records) {
                const rawGenBy = String(rec.generatedBy || rec.uploadedBy || '').trim();
                upsertFromSheetRecord({
                  timestamp: rec.timestamp || new Date().toISOString(),
                  uuid: String(rec.uuid || rec.submissionId || '').trim(),
                  ackId: String(rec.acknowledgementId || rec.acknowledgement_number || '').trim(),
                  benId: String(rec.beneficiaryId || '').trim(),
                  benName: String(rec.beneficiaryName || rec.beneficiary || 'Beneficiary').trim(),
                  activity: String(rec.activity || rec.activityName || 'NS').trim(),
                  cluster: String(rec.cluster || 'Cluster 1').trim(),
                  gp: String(rec.gp || 'GP').trim(),
                  village: String(rec.village || 'Village').trim(),
                  generatedBy: rawGenBy && rawGenBy !== 'System' && rawGenBy !== 'user' ? rawGenBy : 'Admin',
                  remarks: String(rec.remarks || 'Synced from Sheet').trim(),
                  fileUrl: String(rec.fileUrl || rec.scannedFileUrl || '').trim(),
                  fileName: String(rec.fileName || rec.scannedFileName || '').trim(),
                  fileId: String(rec.fileId || rec.driveFileId || '').trim(),
                  hardCopyStatus: String(rec.hardCopyStatus || rec.hard_copy_status || '').trim(),
                  photographyConsent: String(rec.photographyConsent || rec.photography_consent || '').trim(),
                  receivedBy: String(rec.receivedBy || rec.uploadedBy || '').trim(),
                  receivedDate: String(rec.receivedDate || rec.received_date || '').trim()
                });
              }
            }
          } catch {
            // ignore invalid json
          }
        }
      }
      saveJsonArraySafe(ACK_STATE_PATH, memoryAcknowledgements);
    } catch (e: any) {
      if (e.name !== 'AbortError') {
        console.warn('Background sheet sync notice:', e.message || e);
      }
    }
  }

  // Pre-load locked Acknowledgement IDs from Google Sheet on server boot
  ensureSheetSynced(true).catch(() => {});

  app.get('/api/acknowledgements/list', async (req, res) => {
      await ensureSheetSynced().catch(e => console.warn('Sync notice:', e ? e.message : e));
      const hydrated = memoryAcknowledgements.map(hydrateAckWithScannedDoc);
      res.json({ success: true, acknowledgements: hydrated });
  });

  app.post('/api/acknowledgements/generate', async (req, res) => {
      const { activityStatusUuid, beneficiaryId, activityName, beneficiaryName, cluster, gp, village, remarks, generatedBy } = req.body;
      if (!activityStatusUuid || !beneficiaryId) {
          return res.status(400).json({ error: 'Missing activityStatusUuid or beneficiaryId' });
      }

      // Sync from Google Sheet first so we NEVER issue a duplicate/changed ID for a beneficiary who already has one!
      await ensureSheetSynced().catch(() => {});

      const existing = findExistingAckRecord({
          activity_status_UUID: activityStatusUuid,
          beneficiary_id: beneficiaryId,
          activity_name: activityName
      });
      if (existing) {
          return res.json({ success: true, acknowledgement: hydrateAckWithScannedDoc(existing), message: 'Existing locked Acknowledgement ID reused' });
      }

      const rawGenBy = String(generatedBy || req.body.username || req.body.user || 'Admin').trim();
      const finalGeneratedBy = rawGenBy && rawGenBy !== 'System' && rawGenBy !== 'user' ? rawGenBy : 'Admin';

      const lockedFromMap = findLockedAckIdFromMappings({
          activity_status_UUID: activityStatusUuid,
          beneficiary_id: beneficiaryId,
          activity_name: activityName
      });
      const ackNum = lockedFromMap || getNextSequentialAckNumber();
      const farmerId = req.body.farmerId || req.body.farmer_id || req.body.householdId || null;
      const benAdhaar = req.body.beneficiaryAdhaar || req.body['beneficiary_details-beneficiary_adhaar'] || null;

      const newRecord = {
          id: 'ack_' + Math.random().toString(36).substring(2, 11),
          acknowledgement_number: ackNum,
          activity_status_UUID: activityStatusUuid,
          beneficiary_id: beneficiaryId,
          farmerId: farmerId,
          farmer_id: farmerId,
          beneficiaryAdhaar: benAdhaar,
          'beneficiary_details-beneficiary_adhaar': benAdhaar,
          activity_name: activityName || 'NS',
          beneficiary_name: beneficiaryName || 'Beneficiary',
          cluster: cluster || 'Cluster 1',
          gp: gp || 'GP',
          village: village || 'Village',
          generation_status: 'GENERATED',
          pdf_storage_path: `/acknowledgements/${ackNum}.pdf`,
          pdf_version: 1,
          hard_copy_status: 'PENDING',
          received_date: null,
          received_by: null,
          photography_consent: 'NOT_RECORDED',
          remarks: remarks || 'Generated successfully',
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString()
      };

      memoryAcknowledgements.unshift(newRecord);
      saveJsonArraySafe(ACK_STATE_PATH, memoryAcknowledgements);

      // Auto-record and sync locked Acknowledgement ID <-> UUID mapping
      const mappingItem = {
          timestamp: new Date().toISOString(),
          uuid: activityStatusUuid,
          acknowledgementId: ackNum,
          beneficiaryId: beneficiaryId,
          beneficiaryName: beneficiaryName || 'Beneficiary',
          activityName: activityName || 'NS',
          cluster: cluster || 'Cluster 1',
          gp: gp || 'GP',
          village: village || 'Village',
          generatedBy: finalGeneratedBy,
          remarks: 'Generated Letter',
          hardCopyStatus: 'PENDING',
          photographyConsent: 'NOT_RECORDED'
      };
      const existingMapIdx = memoryAckMappings.findIndex(m =>
          normalizeToken(m.uuid) === normalizeToken(activityStatusUuid) ||
          normalizeToken(m.acknowledgementId) === normalizeToken(ackNum)
      );
      if (existingMapIdx >= 0) {
          memoryAckMappings[existingMapIdx] = {
              ...memoryAckMappings[existingMapIdx],
              ...mappingItem,
              acknowledgementId: memoryAckMappings[existingMapIdx].acknowledgementId || ackNum
          };
      } else {
          memoryAckMappings.unshift(mappingItem);
      }
      syncMappingToGoogleSheet([mappingItem]).catch(() => {});

      res.json({ success: true, acknowledgement: hydrateAckWithScannedDoc(newRecord) });
  });

  const findOrCreateAckRecord = (payload: any) => {
      let record = findExistingAckRecord(payload);

      const idToken = String(payload.id || '').trim();
      const ackNumToken = String(payload.acknowledgement_number || payload.acknowledgementId || '').trim();
      const uuidToken = String(payload.activity_status_UUID || payload.activityStatusUuid || payload.submissionId || payload.uuid || '').trim();
      const benIdToken = String(payload.beneficiary_id || payload.beneficiaryId || payload.farmerId || '').trim();

      if (!record && (ackNumToken || uuidToken || benIdToken)) {
          const lockedId = findLockedAckIdFromMappings(payload) || ackNumToken || getNextSequentialAckNumber();
          record = {
              id: idToken || ('ack_' + Math.random().toString(36).substring(2, 11)),
              acknowledgement_number: lockedId,
              activity_status_UUID: uuidToken || benIdToken || idToken,
              beneficiary_id: benIdToken || '-',
              activity_name: payload.activity_name || payload.activityName || payload.activity || 'NS',
              beneficiary_name: payload.beneficiary_name || payload.beneficiaryName || 'Beneficiary',
              cluster: payload.cluster || '-',
              gp: payload.gp || '-',
              village: payload.village || '-',
              generation_status: 'GENERATED',
              pdf_storage_path: `/acknowledgements/${lockedId}.pdf`,
              pdf_version: 1,
              hard_copy_status: 'PENDING',
              received_date: null,
              received_by: null,
              photography_consent: 'NOT_RECORDED',
              remarks: payload.remarks || 'Tracked in Portal',
              created_at: new Date().toISOString(),
              updated_at: new Date().toISOString()
          };
          memoryAcknowledgements.unshift(record);
      }
      return record;
  };

  app.post('/api/acknowledgements/hardcopy', (req, res) => {
      const { status, receivedBy, remarks } = req.body;
      const record = findOrCreateAckRecord(req.body);
      if (!record) {
          return res.status(404).json({ error: 'Acknowledgement record not found' });
      }
      record.hard_copy_status = status || 'RECEIVED';
      record.received_date = new Date().toISOString();
      record.received_by = receivedBy || 'Office Staff';
      if (remarks) record.remarks = remarks;
      record.updated_at = new Date().toISOString();
      saveJsonArraySafe(ACK_STATE_PATH, memoryAcknowledgements);

      // Sync Hard Copy Status to Ack_UUID_Mapping Google Sheet (preserving locked Ack ID)
      syncMappingToGoogleSheet([{
          uuid: record.activity_status_UUID,
          acknowledgementId: record.acknowledgement_number,
          beneficiaryId: record.beneficiary_id,
          beneficiaryName: record.beneficiary_name,
          activityName: record.activity_name,
          cluster: record.cluster,
          gp: record.gp,
          village: record.village,
          hardCopyStatus: record.hard_copy_status,
          photographyConsent: record.photography_consent,
          receivedBy: record.received_by,
          receivedDate: record.received_date,
          remarks: record.remarks
      }]).catch(() => {});

      res.json({ success: true, acknowledgement: hydrateAckWithScannedDoc(record) });
  });

  app.get('/api/beneficiary-documents/list', (req, res) => {
      res.json({ success: true, documents: memoryBeneficiaryDocuments, storageLocation: 'uploads/scanned-acknowledgements' });
  });

  app.post('/api/beneficiary-documents/upload', async (req, res) => {
      const {
          acknowledgementId,
          acknowledgement_number,
          activityStatusUuid,
          submissionId,
          beneficiaryId,
          farmerId,
          hhId,
          beneficiaryName,
          block,
          cluster,
          gp,
          village,
          activity,
          fileBase64,
          mimeType,
          fileName,
          fileSize,
          receivedBy,
          remarks,
          googleDriveUrl
      } = req.body;

      if ((!beneficiaryId && !acknowledgementId && !acknowledgement_number && !submissionId && !activityStatusUuid) || !fileBase64) {
          return res.status(400).json({ error: 'Missing beneficiary/acknowledgement identifier or fileData' });
      }

      // Extract raw base64 and mime type from data URL or plain base64
      let detectedMime = String(mimeType || '').trim().toLowerCase();
      let rawBase64 = String(fileBase64 || '').trim();
      const dataUrlMatch = rawBase64.match(/^data:([^;]+);base64,(.+)$/s);
      if (dataUrlMatch) {
          if (!detectedMime) detectedMime = dataUrlMatch[1].trim().toLowerCase();
          rawBase64 = dataUrlMatch[2];
      }

      const extFromName = path.extname(String(fileName || '')).toLowerCase();
      if (!detectedMime) {
          if (extFromName === '.pdf') detectedMime = 'application/pdf';
          else if (extFromName === '.png') detectedMime = 'image/png';
          else if (extFromName === '.webp') detectedMime = 'image/webp';
          else detectedMime = 'image/jpeg';
      }

      const allowedMimes: Record<string, string> = {
          'application/pdf': '.pdf',
          'image/jpeg': '.jpg',
          'image/jpg': '.jpg',
          'image/png': '.png',
          'image/webp': '.webp'
      };
      const targetExt = allowedMimes[detectedMime];
      if (!targetExt) {
          return res.status(400).json({ error: 'Unsupported file type. Allowed formats: PDF, JPG, PNG, WebP.' });
      }

      const fileBuffer = Buffer.from(rawBase64, 'base64');
      if (fileBuffer.byteLength === 0) {
          return res.status(400).json({ error: 'Uploaded file is empty or invalid base64.' });
      }
      if (fileBuffer.byteLength > 8 * 1024 * 1024) {
          return res.status(400).json({ error: 'File size exceeds 8MB limit.' });
      }

      // Ensure we respect any existing locked Acknowledgement ID in the Google Sheet first
      await ensureSheetSynced().catch(() => {});

      const subUuid = String(activityStatusUuid || submissionId || '').trim();
      const resolvedBenId = String(beneficiaryId || farmerId || hhId || '').trim();
      const incomingAckNum = String(acknowledgementId || acknowledgement_number || '').trim();

      const linkedAck = findOrCreateAckRecord({
          acknowledgement_number: incomingAckNum,
          activity_status_UUID: subUuid,
          beneficiary_id: resolvedBenId,
          beneficiary_name: beneficiaryName || 'Beneficiary',
          activity_name: activity || 'NS',
          cluster: cluster || 'Cluster 1',
          gp: gp || 'GP',
          village: village || 'Village',
          remarks: remarks || 'Signed scanned copy uploaded'
      });

      // LOCKED Acknowledgement ID (never changes once assigned!)
      let finalAckNum = linkedAck?.acknowledgement_number || incomingAckNum || getNextSequentialAckNumber();

      const docId = 'doc_' + Date.now().toString(36) + '_' + Math.random().toString(36).substring(2, 7);
      const cleanOriginalName = path.basename(String(fileName || `Signed_Ack${targetExt}`)).replace(/[^a-zA-Z0-9._-]/g, '_');
      const finalFileName = cleanOriginalName.toLowerCase().endsWith(targetExt) ? cleanOriginalName : `${cleanOriginalName}${targetExt}`;
      const storedFileName = `${docId}_${finalFileName}`;

      let publicFileUrl = '';
      try {
          fs.mkdirSync(SCANNED_COPIES_DIR, { recursive: true });
          const fullDiskPath = path.join(SCANNED_COPIES_DIR, storedFileName);
          fs.writeFileSync(fullDiskPath, fileBuffer);
          publicFileUrl = `/api/scanned-copies/${encodeURIComponent(storedFileName)}`;
      } catch (diskErr) {
          console.warn('Disk storage fallback to inline data URL:', diskErr);
          publicFileUrl = `data:${detectedMime};base64,${rawBase64}`;
      }

      // Forward scanned file to Unified Google Apps Script -> saves in Google Drive & writes link into Col L of Ack_UUID_Mapping
      let resolvedDriveUrl = googleDriveUrl && String(googleDriveUrl).startsWith('http') ? String(googleDriveUrl).trim() : '';
      let driveFileId = '';
      if (!resolvedDriveUrl) {
          const gasUploadResp = await syncMappingToGoogleSheet([{
              uuid: linkedAck?.activity_status_UUID || subUuid || resolvedBenId,
              acknowledgementId: finalAckNum,
              beneficiaryId: linkedAck?.beneficiary_id || resolvedBenId,
              beneficiaryName: linkedAck?.beneficiary_name || beneficiaryName || 'Beneficiary',
              activityName: linkedAck?.activity_name || activity || 'NS',
              cluster: linkedAck?.cluster || cluster || 'Cluster 1',
              gp: linkedAck?.gp || gp || 'GP',
              village: linkedAck?.village || village || 'Village',
              generatedBy: receivedBy || 'Office Staff',
              receivedBy: receivedBy || 'Office Staff',
              receivedDate: new Date().toISOString(),
              hardCopyStatus: 'RECEIVED',
              remarks: remarks || 'Signed Letter Uploaded',
              fileName: finalFileName,
              mimeType: detectedMime,
              fileData: rawBase64
          }], 20000);

          if (gasUploadResp) {
              if (typeof gasUploadResp.fileUrl === 'string' && gasUploadResp.fileUrl.startsWith('http')) {
                  resolvedDriveUrl = gasUploadResp.fileUrl.trim();
              }
              if (typeof gasUploadResp.fileId === 'string' && gasUploadResp.fileId.trim()) {
                  driveFileId = gasUploadResp.fileId.trim();
              }
              if (typeof gasUploadResp.acknowledgementId === 'string' && gasUploadResp.acknowledgementId.trim()) {
                  // Sheet's locked Acknowledgement ID is always authoritative
                  finalAckNum = gasUploadResp.acknowledgementId.trim();
                  if (linkedAck) linkedAck.acknowledgement_number = finalAckNum;
              }
          }
      }

      const record = {
          id: docId,
          acknowledgementId: finalAckNum,
          submissionId: linkedAck?.activity_status_UUID || subUuid,
          beneficiaryId: linkedAck?.beneficiary_id || resolvedBenId,
          farmerId: String(farmerId || '').trim(),
          hhId: String(hhId || '').trim(),
          beneficiaryName: linkedAck?.beneficiary_name || beneficiaryName || 'Beneficiary',
          block: block || 'Bhamini',
          cluster: linkedAck?.cluster || cluster || 'Cluster 1',
          gp: linkedAck?.gp || gp || 'GP',
          village: linkedAck?.village || village || 'Village',
          activity: linkedAck?.activity_name || activity || 'NS',
          fileName: finalFileName,
          storedFileName,
          mimeType: detectedMime,
          fileSize: fileSize || fileBuffer.byteLength,
          fileUrl: publicFileUrl,
          googleDriveUrl: resolvedDriveUrl,
          driveFileId,
          storagePath: `uploads/scanned-acknowledgements/${storedFileName}`,
          receivedBy: receivedBy || 'Office Staff',
          remarks: remarks || 'Signed scanned copy uploaded',
          timestamp: new Date().toISOString()
      };

      // Replace previous scan for same ack/uuid if re-uploading, otherwise prepend
      const existingDocIdx = memoryBeneficiaryDocuments.findIndex(d =>
          (finalAckNum && normalizeToken(d.acknowledgementId) === normalizeToken(finalAckNum)) ||
          (subUuid && normalizeToken(d.submissionId) === normalizeToken(subUuid))
      );
      if (existingDocIdx >= 0) {
          memoryBeneficiaryDocuments[existingDocIdx] = record;
      } else {
          memoryBeneficiaryDocuments.unshift(record);
      }
      saveJsonArraySafe(SCANNED_DOCS_INDEX_PATH, memoryBeneficiaryDocuments);

      if (linkedAck) {
          linkedAck.hard_copy_status = linkedAck.hard_copy_status === 'VERIFIED' ? 'VERIFIED' : 'RECEIVED';
          linkedAck.received_date = record.timestamp;
          linkedAck.received_by = record.receivedBy;
          linkedAck.scanned_copy_url = record.fileUrl;
          linkedAck.scanned_copy_name = record.fileName;
          linkedAck.scanned_copy_mime = record.mimeType;
          if (resolvedDriveUrl) linkedAck.google_drive_url = resolvedDriveUrl;
          linkedAck.scanned_uploaded_at = record.timestamp;
          linkedAck.scanned_uploaded_by = record.receivedBy;
          linkedAck.remarks = remarks || linkedAck.remarks;
          linkedAck.updated_at = record.timestamp;
          saveJsonArraySafe(ACK_STATE_PATH, memoryAcknowledgements);
      }

      res.json({
          success: true,
          record,
          googleDriveUrl: resolvedDriveUrl,
          acknowledgementId: finalAckNum,
          acknowledgement: linkedAck ? hydrateAckWithScannedDoc(linkedAck) : null
      });
  });

  app.post('/api/acknowledgements/consent', (req, res) => {
      const { consent } = req.body;
      const record = findOrCreateAckRecord(req.body);
      if (!record) {
          return res.status(404).json({ error: 'Acknowledgement record not found' });
      }
      record.photography_consent = consent || 'YES';
      record.updated_at = new Date().toISOString();
      saveJsonArraySafe(ACK_STATE_PATH, memoryAcknowledgements);

      // Sync Photography Consent to Ack_UUID_Mapping Google Sheet (preserving locked Ack ID)
      syncMappingToGoogleSheet([{
          uuid: record.activity_status_UUID,
          acknowledgementId: record.acknowledgement_number,
          beneficiaryId: record.beneficiary_id,
          beneficiaryName: record.beneficiary_name,
          activityName: record.activity_name,
          cluster: record.cluster,
          gp: record.gp,
          village: record.village,
          hardCopyStatus: record.hard_copy_status,
          photographyConsent: record.photography_consent,
          remarks: record.remarks
      }]).catch(() => {});

      res.json({ success: true, acknowledgement: hydrateAckWithScannedDoc(record) });
  });

  app.post('/api/acknowledgements/bulk', async (req, res) => {
      const { items, generatedBy } = req.body;
      if (!Array.isArray(items) || items.length === 0) {
          return res.status(400).json({ error: 'Invalid items array for bulk generation' });
      }
      await ensureSheetSynced().catch(() => {});

      const rawGenBy = String(generatedBy || req.body.username || req.body.user || 'Admin').trim();
      const finalGeneratedBy = rawGenBy && rawGenBy !== 'System' && rawGenBy !== 'user' ? rawGenBy : 'Admin';

      const generated = [];
      for (const item of items) {
          let existing = findExistingAckRecord({
              activity_status_UUID: item.activityStatusUuid,
              beneficiary_id: item.beneficiaryId,
              activity_name: item.activityName
          });
          if (!existing) {
              const lockedFromMap = findLockedAckIdFromMappings({
                  activity_status_UUID: item.activityStatusUuid,
                  beneficiary_id: item.beneficiaryId,
                  activity_name: item.activityName
              });
              const ackNum = lockedFromMap || getNextSequentialAckNumber();
              const farmerId = item.farmerId || item.farmer_id || item.householdId || null;
              const benAdhaar = item.beneficiaryAdhaar || item['beneficiary_details-beneficiary_adhaar'] || null;

              existing = {
                  id: 'ack_' + Math.random().toString(36).substring(2, 11),
                  acknowledgement_number: ackNum,
                  activity_status_UUID: item.activityStatusUuid,
                  beneficiary_id: item.beneficiaryId,
                  farmerId: farmerId,
                  farmer_id: farmerId,
                  beneficiaryAdhaar: benAdhaar,
                  'beneficiary_details-beneficiary_adhaar': benAdhaar,
                  activity_name: item.activityName || 'NS',
                  beneficiary_name: item.beneficiaryName || 'Beneficiary',
                  cluster: item.cluster || 'Cluster 1',
                  gp: item.gp || 'GP',
                  village: item.village || 'Village',
                  generation_status: 'GENERATED',
                  pdf_storage_path: `/acknowledgements/${ackNum}.pdf`,
                  pdf_version: 1,
                  hard_copy_status: 'PENDING',
                  received_date: null,
                  received_by: null,
                  photography_consent: 'NOT_RECORDED',
                  remarks: 'Bulk generated successfully',
                  created_at: new Date().toISOString(),
                  updated_at: new Date().toISOString()
              };
              memoryAcknowledgements.unshift(existing);

              // Auto-record mapping
              const mappingItem = {
                  timestamp: new Date().toISOString(),
                  uuid: item.activityStatusUuid,
                  acknowledgementId: ackNum,
                  beneficiaryId: item.beneficiaryId,
                  beneficiaryName: item.beneficiaryName || 'Beneficiary',
                  activityName: item.activityName || 'NS',
                  cluster: item.cluster || 'Cluster 1',
                  gp: item.gp || 'GP',
                  village: item.village || 'Village',
                  generatedBy: finalGeneratedBy,
                  remarks: 'Bulk Generated Letter'
              };
              memoryAckMappings.unshift(mappingItem);
          }
          generated.push(hydrateAckWithScannedDoc(existing));
      }

      saveJsonArraySafe(ACK_STATE_PATH, memoryAcknowledgements);

      if (generated.length > 0) {
          syncMappingToGoogleSheet(generated.map(g => ({
              timestamp: g.created_at,
              uuid: g.activity_status_UUID,
              acknowledgementId: g.acknowledgement_number,
              beneficiaryId: g.beneficiary_id,
              beneficiaryName: g.beneficiary_name,
              activityName: g.activity_name,
              cluster: g.cluster,
              gp: g.gp,
              village: g.village,
              generatedBy: finalGeneratedBy,
              remarks: 'Bulk Generated Letter'
          }))).catch(() => {});
      }

      res.json({ success: true, count: generated.length, acknowledgements: generated });
  });

  // ============================================================================
  // ACKNOWLEDGEMENT ID & UUID MAPPING SERVICE (Google Spreadsheet Tab: Ack_UUID_Mapping)
  // ============================================================================
  app.post('/api/acknowledgement-mapping', async (req, res) => {
    try {
      await ensureSheetSynced().catch(() => {});
      const items = Array.isArray(req.body.items) ? req.body.items : [req.body];
      const saved = [];

      for (const item of items) {
        const uuid = String(item.uuid || item.activityStatusUuid || item.submissionId || item.id || '').trim();
        const incomingAckId = String(item.acknowledgementId || item.acknowledgement_number || item.ackId || '').trim();
        const benId = String(item.beneficiaryId || item.beneficiary_id || item.farmerId || item.hhId || '-').trim();
        const activityName = String(item.activityName || item.activity_name || item.activity || '-').trim();

        if (!uuid && !incomingAckId && (!benId || benId === '-')) continue;

        const uNorm = normalizeToken(uuid);
        const aNorm = normalizeToken(incomingAckId);
        const bNorm = normalizeToken(benId);
        const actNorm = normalizeToken(activityName);

        const existingIdx = memoryAckMappings.findIndex(m =>
          (uNorm && normalizeToken(m.uuid) === uNorm) ||
          (bNorm && bNorm !== '-' && actNorm && normalizeToken(m.beneficiaryId) === bNorm && normalizeToken(m.activityName || m.activity) === actNorm) ||
          (aNorm && normalizeToken(m.acknowledgementId) === aNorm)
        );

        // IMMUTABLE ACKNOWLEDGEMENT ID LOCK: keep existing ID if one already exists!
        const lockedAckId =
          (existingIdx >= 0 && memoryAckMappings[existingIdx].acknowledgementId) ||
          findLockedAckIdFromMappings({ uuid, beneficiaryId: benId, activityName }) ||
          incomingAckId ||
          getNextSequentialAckNumber();

        const record = {
          timestamp: existingIdx >= 0 && memoryAckMappings[existingIdx].timestamp ? memoryAckMappings[existingIdx].timestamp : new Date().toISOString(),
          uuid: (existingIdx >= 0 && memoryAckMappings[existingIdx].uuid) || uuid,
          acknowledgementId: lockedAckId,
          beneficiaryId: benId,
          beneficiaryName: item.beneficiaryName || item.beneficiary_name || item.name || 'Beneficiary',
          activityName,
          cluster: item.cluster || '-',
          gp: item.gp || '-',
          village: item.village || '-',
          generatedBy: (existingIdx >= 0 && memoryAckMappings[existingIdx].generatedBy) || item.generatedBy || item.uploadedBy || 'System',
          remarks: item.remarks || 'Generated'
        };

        if (existingIdx >= 0) {
          memoryAckMappings[existingIdx] = { ...memoryAckMappings[existingIdx], ...record, acknowledgementId: lockedAckId };
          saved.push(memoryAckMappings[existingIdx]);
        } else {
          memoryAckMappings.unshift(record);
          saved.push(record);
        }
      }

      // Forward to Google Apps Script (which also enforces the strict ID lock)
      syncMappingToGoogleSheet(saved).catch(() => {});

      res.json({
        success: true,
        count: saved.length,
        message: 'UUID and Acknowledgement ID mapping saved (ID locked)',
        mappings: saved
      });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  app.get('/api/acknowledgement-mapping/list', (req, res) => {
    (async () => {
      try {
        await ensureSheetSynced(true);
      } catch (e) {
        console.warn("Error in acknowledgement-mapping/list sync:", e);
      }
    })().catch(e => console.warn("Background mapping sync error:", e));

    res.json({ success: true, count: memoryAckMappings.length, records: memoryAckMappings });
  });

  app.get('/api/acknowledgement-mapping/search', (req, res) => {
    const q = String(req.query.q || req.query.query || '').toLowerCase().trim();
    if (!q) {
      return res.json({ success: true, count: memoryAckMappings.length, records: memoryAckMappings });
    }
    const filtered = memoryAckMappings.filter(m => 
      (m.acknowledgementId && m.acknowledgementId.toLowerCase().includes(q)) ||
      (m.uuid && m.uuid.toLowerCase().includes(q)) ||
      (m.beneficiaryId && m.beneficiaryId.toLowerCase().includes(q)) ||
      (m.beneficiaryName && m.beneficiaryName.toLowerCase().includes(q)) ||
      (m.village && m.village.toLowerCase().includes(q)) ||
      (m.activityName && m.activityName.toLowerCase().includes(q))
    );
    res.json({ success: true, count: filtered.length, records: filtered });
  });

  // ============================================================================
  // BHAMINI WATER COLLECTIVE (IRRIGATION) MONITORING API (No Separate Database)
  // Reuses existing ODK Central authentication (getOdkToken) & fetchOdkOdataAllPages
  // ============================================================================
  const wcOdkDeps = {
    getOdkToken,
    getProjectId,
    fetchOdkOdataAllPages,
  };

  const extractWcFilters = (query: any): WaterCollectiveFilters => ({
    fy: typeof query.fy === 'string' ? query.fy : undefined,
    season: typeof query.season === 'string' ? query.season : undefined,
    cluster: typeof query.cluster === 'string' ? query.cluster : undefined,
    gp: typeof query.gp === 'string' ? query.gp : undefined,
    village: typeof query.village === 'string' ? query.village : undefined,
    siteCode: typeof query.siteCode === 'string' ? query.siteCode : undefined,
    crop: typeof query.crop === 'string' ? query.crop : undefined,
    status: typeof query.status === 'string' ? query.status : undefined,
    search: typeof query.search === 'string' ? query.search : undefined,
  });

  const getRequestRole = (req: express.Request): string =>
    String(req.header('x-bhamini-role') || '').trim().toLowerCase();

  const getRequestUser = (req: express.Request): string =>
    String(req.header('x-bhamini-user') || '').trim();

  app.get('/api/water-collective/dashboard', async (req, res) => {
    try {
      const forceRefresh = req.query.refresh === 'true' || req.query.refresh === '1';
      const snap = await getWaterCollectiveSnapshot(wcOdkDeps, forceRefresh);
      const filters = extractWcFilters(req.query);
      const includeSensitive = canViewSensitiveFields(getRequestRole(req));
      const payload = filterSnapshotAndComputeDashboard(snap, filters, includeSensitive);
      res.json({ success: true, ...payload });
    } catch (error: any) {
      const status = error?.status || 500;
      console.error('[WC DASHBOARD ERROR]', error?.message);
      res.status(status).json({
        success: false,
        error: error?.message || 'Failed to load Water Collective dashboard data',
      });
    }
  });

  app.get('/api/water-collective/farmers', async (req, res) => {
    try {
      const snap = await getWaterCollectiveSnapshot(wcOdkDeps, req.query.refresh === 'true');
      const filters = extractWcFilters(req.query);
      const includeSensitive = canViewSensitiveFields(getRequestRole(req));
      const q = (filters.search || '').trim().toLowerCase();

      let list = snap.farmers.filter((f) => {
        if (filters.cluster && filters.cluster !== 'ALL' && f.cluster.toLowerCase() !== filters.cluster.toLowerCase()) return false;
        if (filters.gp && filters.gp !== 'ALL' && f.gp.toLowerCase() !== filters.gp.toLowerCase()) return false;
        if (filters.village && filters.village !== 'ALL' && f.village.toLowerCase() !== filters.village.toLowerCase()) return false;
        if (filters.siteCode && filters.siteCode !== 'ALL' && f.irrigationSiteCode.toLowerCase() !== filters.siteCode.toLowerCase()) return false;
        if (filters.fy && filters.fy !== 'ALL' && !f.financialYears.includes(filters.fy)) return false;
        if (q) {
          const hay = `${f.householdId} ${f.farmerName} ${f.village} ${f.gp} ${f.irrigationSiteName}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });

      if (!includeSensitive) {
        list = list.map((item) => {
          const clone = { ...item };
          delete clone.phoneNumber;
          return clone;
        });
      }

      res.json({
        success: true,
        metadata: snap.metadata,
        total: list.length,
        data: list,
      });
    } catch (error: any) {
      res.status(error?.status || 500).json({ success: false, error: error?.message || 'Failed to load farmers' });
    }
  });

  app.get('/api/water-collective/registrations', async (req, res) => {
    try {
      const snap = await getWaterCollectiveSnapshot(wcOdkDeps, req.query.refresh === 'true');
      const filters = extractWcFilters(req.query);
      const list = buildMisIrrigationFarmerList(snap, filters);

      res.json({
        success: true,
        metadata: snap.metadata,
        total: list.length,
        data: list,
      });
    } catch (error: any) {
      res.status(error?.status || 500).json({ success: false, error: error?.message || 'Failed to load seasonal registrations' });
    }
  });

  app.get('/api/water-collective/activities', async (req, res) => {
    try {
      const snap = await getWaterCollectiveSnapshot(wcOdkDeps, req.query.refresh === 'true');
      const filters = extractWcFilters(req.query);
      const q = (filters.search || '').trim().toLowerCase();

      const list = snap.activities.filter((a) => {
        if (filters.fy && filters.fy !== 'ALL' && a.financialYear !== filters.fy) return false;
        if (filters.season && filters.season !== 'ALL' && a.season.toLowerCase() !== filters.season.toLowerCase()) return false;
        if (filters.cluster && filters.cluster !== 'ALL' && a.cluster.toLowerCase() !== filters.cluster.toLowerCase()) return false;
        if (filters.gp && filters.gp !== 'ALL' && a.gp.toLowerCase() !== filters.gp.toLowerCase()) return false;
        if (filters.village && filters.village !== 'ALL' && a.village.toLowerCase() !== filters.village.toLowerCase()) return false;
        if (filters.siteCode && filters.siteCode !== 'ALL' && a.irrigationSiteCode.toLowerCase() !== filters.siteCode.toLowerCase()) return false;
        if (filters.crop && filters.crop !== 'ALL' && a.mainCrop.toLowerCase() !== filters.crop.toLowerCase()) return false;
        if (filters.status && filters.status !== 'ALL' && a.dataQualityStatus !== filters.status && a.matchingStatus !== filters.status && a.cropActivity !== filters.status) return false;
        if (q) {
          const hay = `${a.householdId} ${a.farmerName} ${a.village} ${a.gp} ${a.mainCrop} ${a.cropActivity} ${a.submissionId}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });

      res.json({
        success: true,
        metadata: snap.metadata,
        total: list.length,
        data: list,
      });
    } catch (error: any) {
      res.status(error?.status || 500).json({ success: false, error: error?.message || 'Failed to load NF activities' });
    }
  });

  app.get('/api/water-collective/sites', async (req, res) => {
    try {
      const snap = await getWaterCollectiveSnapshot(wcOdkDeps, req.query.refresh === 'true');
      const writeStatus = getWriteConfigStatus();
      res.json({
        success: true,
        metadata: snap.metadata,
        writeEnabled: writeStatus.writeEnabled,
        writeModeReason: writeStatus.writeModeReason,
        total: snap.sites.length,
        data: snap.sites,
      });
    } catch (error: any) {
      res.status(error?.status || 500).json({ success: false, error: error?.message || 'Failed to load irrigation sites' });
    }
  });

  app.get('/api/water-collective/matching-review', async (req, res) => {
    try {
      const snap = await getWaterCollectiveSnapshot(wcOdkDeps, req.query.refresh === 'true');
      const writeStatus = getWriteConfigStatus();
      res.json({
        success: true,
        metadata: snap.metadata,
        writeEnabled: writeStatus.writeEnabled,
        writeModeReason: writeStatus.writeModeReason,
        total: snap.matchingReview.length,
        data: snap.matchingReview,
      });
    } catch (error: any) {
      res.status(error?.status || 500).json({ success: false, error: error?.message || 'Failed to load matching review queue' });
    }
  });

  app.get('/api/water-collective/data-quality', async (req, res) => {
    try {
      const snap = await getWaterCollectiveSnapshot(wcOdkDeps, req.query.refresh === 'true');
      const regMissingHhId = snap.registrations.filter((r) => r.dataQualityFlags.includes('MISSING_VALID_HH_ID'));
      const regDuplicates = snap.registrations.filter((r) => r.isDuplicate);
      const regDerivedYear = snap.registrations.filter((r) => r.yearDerived);
      const regInvalidGps = snap.registrations.filter((r) => r.dataQualityFlags.includes('INVALID_GPS'));
      const actMissingYear = snap.activities.filter((a) => a.yearDerived);
      const actScientificHhId = snap.activities.filter((a) => a.dataQualityFlags.includes('SCIENTIFIC_NOTATION_HH_ID'));
      const actPlainTextName = snap.activities.filter((a) => a.dataQualityFlags.includes('PLAIN_TEXT_NAME_NO_HH_ID'));
      const actUnmatched = snap.activities.filter((a) => a.matchingStatus === 'Unmatched');
      const provisionalSites = snap.sites.filter((s) => s.verificationStatus === 'Provisional');
      const sitesWithoutGps = snap.sites.filter((s) => s.latitude === null || s.longitude === null);

      res.json({
        success: true,
        metadata: snap.metadata,
        summary: {
          regMissingHhId: regMissingHhId.length,
          regDuplicates: regDuplicates.length,
          regDerivedYear: regDerivedYear.length,
          regInvalidGps: regInvalidGps.length,
          actMissingYear: actMissingYear.length,
          actScientificHhId: actScientificHhId.length,
          actPlainTextName: actPlainTextName.length,
          actUnmatched: actUnmatched.length,
          provisionalSites: provisionalSites.length,
          sitesWithoutGps: sitesWithoutGps.length,
        },
        issues: {
          regMissingHhId: regMissingHhId.slice(0, 200),
          regDuplicates: regDuplicates.slice(0, 100),
          actMissingYear: actMissingYear.slice(0, 200),
          actInvalidHhId: [...actScientificHhId, ...actPlainTextName],
          actUnmatched: actUnmatched.slice(0, 200),
          provisionalSites,
        },
      });
    } catch (error: any) {
      res.status(error?.status || 500).json({ success: false, error: error?.message || 'Failed to load data quality summary' });
    }
  });

  app.get('/api/water-collective/sync-status', async (req, res) => {
    try {
      const snap = await getWaterCollectiveSnapshot(wcOdkDeps, false);
      const writeStatus = getWriteConfigStatus();
      res.json({
        success: true,
        metadata: snap.metadata,
        writeEnabled: writeStatus.writeEnabled,
        writeModeReason: writeStatus.writeModeReason,
      });
    } catch (error: any) {
      res.status(error?.status || 500).json({ success: false, error: error?.message || 'Failed to read sync status' });
    }
  });

  app.post('/api/water-collective/refresh', async (req, res) => {
    try {
      const authCheck = await verifyAuthorizedRoleFromSheet(
        getRequestUser(req),
        getRequestRole(req),
        ['admin', 'da', 'project', 'tl']
      );
      if (!authCheck.authorized) {
        return res.status(403).json({ success: false, error: authCheck.reason || 'Unauthorized refresh request' });
      }
      const snap = await getWaterCollectiveSnapshot(wcOdkDeps, true);
      res.json({
        success: true,
        message: 'Refreshed live ODK Central and Google Spreadsheet data.',
        metadata: snap.metadata,
      });
    } catch (error: any) {
      res.status(error?.status || 500).json({ success: false, error: error?.message || 'Refresh failed' });
    }
  });

  app.post('/api/water-collective/sites', async (req, res) => {
    try {
      const authCheck = await verifyAuthorizedRoleFromSheet(
        getRequestUser(req),
        getRequestRole(req),
        ['admin', 'da', 'project']
      );
      if (!authCheck.authorized) {
        return res.status(403).json({ success: false, error: authCheck.reason || 'Only Admin/MIS roles can add irrigation sites.' });
      }

      const {
        siteCode,
        siteName,
        cluster,
        gp,
        village,
        physicalIrrigatedAreaAcres,
        latitude,
        longitude,
        completionDate,
        completionStatus,
        verificationStatus,
        householdIds,
        remarks,
      } = req.body || {};

      const cleanCode = String(siteCode || '').trim().toUpperCase();
      const cleanName = String(siteName || '').trim();
      const cleanVillage = String(village || '').trim();
      if (!cleanCode || !/^[A-Z0-9_-]{3,32}$/.test(cleanCode)) {
        return res.status(400).json({ success: false, error: 'Valid site_code is required (3-32 alphanumeric, hyphen, or underscore characters).' });
      }
      if (!cleanName || !cleanVillage) {
        return res.status(400).json({ success: false, error: 'site_name and village are required.' });
      }

      // Enforce site_code uniqueness against current live spreadsheet
      const snap = await getWaterCollectiveSnapshot(wcOdkDeps, false);
      if (snap.sites.some((s) => s.siteCode.toUpperCase() === cleanCode)) {
        return res.status(409).json({ success: false, error: `Site code "${cleanCode}" already exists in the Irrigation Master Sheet.` });
      }

      const writeRes = await forwardSpreadsheetWrite({
        action: 'createSite',
        updatedBy: authCheck.username,
        site: {
          site_code: cleanCode,
          site_name: cleanName,
          cluster: String(cluster || '').trim(),
          gp: String(gp || '').trim(),
          village: cleanVillage,
          physical_irrigated_area_acres: Number(physicalIrrigatedAreaAcres) || 0,
          latitude: latitude !== '' && latitude != null ? Number(latitude) : '',
          longitude: longitude !== '' && longitude != null ? Number(longitude) : '',
          completion_date: String(completionDate || '').trim(),
          completion_status: ['Planned', 'Ongoing', 'Completed'].includes(completionStatus) ? completionStatus : 'Ongoing',
          verification_status: verificationStatus === 'Verified' ? 'Verified' : 'Provisional',
          household_ids: Array.isArray(householdIds) ? householdIds.filter((id: any) => /^\d{10,16}$/.test(String(id).trim())) : [],
          remarks: String(remarks || '').trim(),
          updated_at: new Date().toISOString(),
        },
      });

      if (!writeRes.ok) {
        return res.status(writeRes.status).json({ success: false, error: writeRes.error });
      }

      res.json({ success: true, message: `Site ${cleanCode} saved to Irrigation Master Sheet.`, result: writeRes.data });
    } catch (error: any) {
      res.status(500).json({ success: false, error: error?.message || 'Failed to save irrigation site' });
    }
  });

  app.put('/api/water-collective/sites/:siteCode', async (req, res) => {
    try {
      const authCheck = await verifyAuthorizedRoleFromSheet(
        getRequestUser(req),
        getRequestRole(req),
        ['admin', 'da', 'project']
      );
      if (!authCheck.authorized) {
        return res.status(403).json({ success: false, error: authCheck.reason || 'Only Admin/MIS roles can edit irrigation sites.' });
      }

      const targetCode = String(req.params.siteCode || '').trim().toUpperCase();
      if (!targetCode || !/^[A-Z0-9_-]{3,32}$/.test(targetCode)) {
        return res.status(400).json({ success: false, error: 'Invalid siteCode parameter.' });
      }

      const body = req.body || {};
      const newSiteCode = String(body.siteCode || targetCode).trim().toUpperCase();
      if (!/^[A-Z0-9_-]{3,32}$/.test(newSiteCode)) {
        return res.status(400).json({ success: false, error: 'Invalid replacement site_code format.' });
      }

      const writeRes = await forwardSpreadsheetWrite({
        action: 'updateSite',
        targetSiteCode: targetCode,
        updatedBy: authCheck.username,
        site: {
          site_code: newSiteCode,
          site_name: String(body.siteName || '').trim(),
          cluster: String(body.cluster || '').trim(),
          gp: String(body.gp || '').trim(),
          village: String(body.village || '').trim(),
          physical_irrigated_area_acres: Number(body.physicalIrrigatedAreaAcres) || 0,
          latitude: body.latitude !== '' && body.latitude != null ? Number(body.latitude) : '',
          longitude: body.longitude !== '' && body.longitude != null ? Number(body.longitude) : '',
          completion_date: String(body.completionDate || '').trim(),
          completion_status: ['Planned', 'Ongoing', 'Completed'].includes(body.completionStatus) ? body.completionStatus : 'Ongoing',
          verification_status: body.verificationStatus === 'Verified' ? 'Verified' : 'Provisional',
          household_ids: Array.isArray(body.householdIds) ? body.householdIds.filter((id: any) => /^\d{10,16}$/.test(String(id).trim())) : [],
          remarks: String(body.remarks || '').trim(),
          updated_at: new Date().toISOString(),
        },
      });

      if (!writeRes.ok) {
        return res.status(writeRes.status).json({ success: false, error: writeRes.error });
      }

      res.json({ success: true, message: `Site ${newSiteCode} updated in Irrigation Master Sheet.`, result: writeRes.data });
    } catch (error: any) {
      res.status(500).json({ success: false, error: error?.message || 'Failed to update irrigation site' });
    }
  });

  app.put('/api/water-collective/matching-review/:submissionId', async (req, res) => {
    try {
      const authCheck = await verifyAuthorizedRoleFromSheet(
        getRequestUser(req),
        getRequestRole(req),
        ['admin', 'da', 'project']
      );
      if (!authCheck.authorized) {
        return res.status(403).json({ success: false, error: authCheck.reason || 'Only Admin/MIS roles can approve matching corrections.' });
      }

      const submissionId = String(req.params.submissionId || '').trim();
      const verifiedHouseholdId = String(req.body?.verifiedHouseholdId || '').trim();
      const reviewRemarks = String(req.body?.reviewRemarks || '').trim();
      const sourceForm = String(req.body?.sourceForm || '').trim();

      if (!submissionId) {
        return res.status(400).json({ success: false, error: 'Missing submissionId.' });
      }
      if (!/^\d{10,16}$/.test(verifiedHouseholdId)) {
        return res.status(400).json({ success: false, error: 'A valid 10–16 digit verified household_id is required.' });
      }

      const writeRes = await forwardSpreadsheetWrite({
        action: 'approveMatchingReview',
        submission_id: submissionId,
        source_form: sourceForm,
        verified_household_id: verifiedHouseholdId,
        review_remarks: reviewRemarks,
        reviewed_by: authCheck.username,
        reviewed_at: new Date().toISOString(),
      });

      if (!writeRes.ok) {
        return res.status(writeRes.status).json({ success: false, error: writeRes.error });
      }

      res.json({ success: true, message: 'Matching correction saved to spreadsheet.', result: writeRes.data });
    } catch (error: any) {
      res.status(500).json({ success: false, error: error?.message || 'Failed to save matching correction' });
    }
  });

  // API 404 Handler (prevent falling through to HTML)
  app.all(/^\/api\/.*/, (req, res) => {
    res.status(404).json({ 
      error: "API route not found", 
      path: req.path, 
      method: req.method 
    });
  });

  // Serve static files and SPA fallback
  const distPath = path.join(process.cwd(), 'dist');
  const indexPath = path.join(distPath, 'index.html');
  const rootIndexPath = path.join(process.cwd(), 'index.html');

  if (!fs.existsSync(indexPath)) {
    console.log('[SERVER] index.html not found in dist/. Triggering automatic build...');
    try {
      await build();
      console.log('[SERVER] Automatic build completed successfully.');
    } catch (buildErr: any) {
      console.error('[SERVER] Automatic build failed:', buildErr);
    }
  }
  
  if (!isProduction) {
    console.log("[SERVER] Initializing Vite for development...");
    try {
      const { createServer: createViteServer } = await import("vite");
      const vite = await createViteServer({
        server: { middlewareMode: true },
        appType: "spa",
      });
      app.use(vite.middlewares);
      console.log("[SERVER] Vite initialized");
    } catch (e: any) {
      console.warn("[SERVER] Vite import failed, falling back to static serving:", e.message);
      app.use(express.static(distPath));
      app.get(/^((?!\/api\/).)*$/, (req, res) => {
        const fileToSend = fs.existsSync(indexPath) ? indexPath : rootIndexPath;
        res.sendFile(fileToSend, (err) => {
          if (err && !res.headersSent) {
            if (fs.existsSync(rootIndexPath)) {
              res.sendFile(rootIndexPath);
            } else {
              res.status(503).send("Server starting up or compiling assets. Please refresh.");
            }
          }
        });
      });
    }
  } else {
    console.log(`[SERVER] Production mode: Serving static files from ${distPath}`);
    
    // Log if dist exists
    import('fs').then(fs => {
      if (fs.existsSync(distPath)) {
        console.log(`[SERVER] SUCCESS: 'dist' directory found at ${distPath}`);
        if (fs.existsSync(indexPath)) {
          console.log(`[SERVER] SUCCESS: 'index.html' found at ${indexPath}`);
        } else {
          console.error(`[SERVER] ERROR: 'index.html' NOT found at ${indexPath}`);
        }
      } else {
        console.error(`[SERVER] ERROR: 'dist' directory NOT found at ${distPath}`);
      }
    }).catch(() => {});

    app.use(express.static(distPath));
    app.get(/^((?!\/api\/).)*$/, (req, res) => {
      const fileToSend = fs.existsSync(indexPath) ? indexPath : rootIndexPath;
      res.sendFile(fileToSend, (err) => {
        if (err && !res.headersSent) {
          if (fs.existsSync(rootIndexPath)) {
            res.sendFile(rootIndexPath);
          } else {
            res.status(503).send("Server compiling assets. Please refresh.");
          }
        }
      });
    });
  }


  

  return app;
}


// Start server
const PORT = process.env.PORT || 3000;
createApp().then(app => {
  app.listen(Number(PORT), "0.0.0.0", () => {
    console.log(`[SERVER] Listening on port ${PORT}`);
  });
}).catch(err => {
  console.error("[SERVER] Fatal Error during startup:", err);
  process.exit(1);
});
