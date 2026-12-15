import crypto from 'crypto';

export type UserRole = 'field' | 'project' | 'admin' | 'da' | 'tl';

export interface AuthUserPayload {
  username: string;
  role: UserRole;
  isAdmin: boolean;
  project: string;
}

interface SheetUserRecord {
  username: string;
  password: string;
  role: UserRole;
  project: string;
}

interface SignedSessionPayload {
  u: string;
  r: UserRole;
  p: string;
  exp: number;
}

const VALID_ROLES = new Set<UserRole>(['admin', 'project', 'field', 'da', 'tl']);
const SESSION_DURATION_MS = 12 * 60 * 60 * 1000; // 12 hours
const USERS_CACHE_TTL_MS = 60 * 1000; // 60 seconds (picks up sheet edits quickly)

// Server-only fallback URL (never exposed to browser bundle). Override via AUTH_USERS_SHEET_URL or AUTH_APPS_SCRIPT_URL in env.
const DEFAULT_SERVER_USERS_SHEET_URL =
  'https://docs.google.com/spreadsheets/d/e/2PACX-1vQ2T6skNnpDlaFl8n93i0eO7zlF0bK-sdndW1-AIRRpWf-YJkYzXjiC8B1e5hFdZ2KqMsNTKN9NCmPG/pub?gid=1468151139&single=true&output=csv';

// Stable server-side fallback key when AUTH_SESSION_SECRET is not explicitly configured in env.
// Deterministic across server restarts & serverless instances so active sessions don't break on restart.
function buildStableFallbackSecret(): string {
  const seedMaterial = [
    process.env.AUTH_SCRIPT_SECRET || '',
    process.env.BRANDING_APPS_SCRIPT_SECRET || '',
    process.env.ODK_PASSWORD || '',
    process.env.ODK_EMAIL || '',
    process.env.AUTH_USERS_SHEET_URL || DEFAULT_SERVER_USERS_SHEET_URL,
    process.env.K_SERVICE || process.env.VERCEL_PROJECT_ID || 'bhamini-p1198-server',
  ].join('|');
  return crypto
    .createHmac('sha256', 'bhamini-p1198-session-kdf-v1')
    .update(seedMaterial, 'utf8')
    .digest('hex');
}

function getSessionSecret(): string {
  return (process.env.AUTH_SESSION_SECRET || '').trim() || buildStableFallbackSecret();
}

// --- Rate Limiting (per IP + username) ---
interface RateEntry {
  failures: number;
  resetAt: number;
}
const loginAttempts = new Map<string, RateEntry>();
const RATE_WINDOW_MS = 15 * 60 * 1000; // 15 min
const MAX_LOGIN_FAILURES = 10;

export function checkLoginRateLimit(key: string): { allowed: boolean; retryAfterSec?: number } {
  const now = Date.now();
  const entry = loginAttempts.get(key);
  if (!entry || now > entry.resetAt) {
    return { allowed: true };
  }
  if (entry.failures >= MAX_LOGIN_FAILURES) {
    return { allowed: false, retryAfterSec: Math.ceil((entry.resetAt - now) / 1000) };
  }
  return { allowed: true };
}

export function recordLoginFailure(key: string): void {
  const now = Date.now();
  const entry = loginAttempts.get(key);
  if (!entry || now > entry.resetAt) {
    loginAttempts.set(key, { failures: 1, resetAt: now + RATE_WINDOW_MS });
  } else {
    entry.failures += 1;
  }
  if (loginAttempts.size > 2000) {
    for (const [k, v] of loginAttempts.entries()) {
      if (now > v.resetAt) loginAttempts.delete(k);
    }
  }
}

export function clearLoginFailures(key: string): void {
  loginAttempts.delete(key);
}

// --- Password Hashing & Timing-Safe Verification ---
export function hashPasswordScrypt(plainPassword: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(plainPassword, salt, 32).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

function timingSafeHexOrStringEqual(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a, 'utf8').digest();
  const hashB = crypto.createHash('sha256').update(b, 'utf8').digest();
  return crypto.timingSafeEqual(hashA, hashB) && a.length === b.length;
}

export function verifyPassword(submittedPassword: string, storedValue: string): boolean {
  if (!submittedPassword || !storedValue) return false;

  // Format 1: scrypt$<saltHex>$<hashHex>
  if (storedValue.startsWith('scrypt$')) {
    const parts = storedValue.split('$');
    if (parts.length !== 3) return false;
    const [, salt, expectedHex] = parts;
    if (!salt || !expectedHex) return false;
    try {
      const expectedBuf = Buffer.from(expectedHex, 'hex');
      const actualBuf = crypto.scryptSync(submittedPassword, salt, expectedBuf.length);
      return expectedBuf.length === actualBuf.length && crypto.timingSafeEqual(expectedBuf, actualBuf);
    } catch {
      return false;
    }
  }

  // Format 2: pbkdf2$<iterations>$<saltHex>$<hashHex> (compatible with Google Apps Script PBKDF2-HMAC-SHA256)
  if (storedValue.startsWith('pbkdf2$')) {
    const parts = storedValue.split('$');
    if (parts.length !== 4) return false;
    const [, iterStr, saltHex, expectedHex] = parts;
    const iterations = parseInt(iterStr, 10);
    if (!Number.isFinite(iterations) || iterations < 1000 || iterations > 500000 || !saltHex || !expectedHex) {
      return false;
    }
    try {
      const saltBuf = Buffer.from(saltHex, 'hex');
      const expectedBuf = Buffer.from(expectedHex, 'hex');
      const actualBuf = crypto.pbkdf2Sync(submittedPassword, saltBuf, iterations, expectedBuf.length, 'sha256');
      return expectedBuf.length === actualBuf.length && crypto.timingSafeEqual(expectedBuf, actualBuf);
    } catch {
      return false;
    }
  }

  // Format 3: Existing plain-text sheet entries (backwards-compatible until hashed in sheet)
  return timingSafeHexOrStringEqual(submittedPassword, storedValue);
}

// --- CSV Parser for Server-Only User Sheet ---
function parseUsersCsv(csv: string): SheetUserRecord[] {
  if (!csv || !csv.trim()) return [];
  const lines = csv.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) return [];

  const parseLine = (line: string): string[] => {
    const out: string[] = [];
    let cur = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          cur += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === ',' && !inQuotes) {
        out.push(cur.trim());
        cur = '';
      } else {
        cur += ch;
      }
    }
    out.push(cur.trim());
    return out.map((v) => v.replace(/^"|"$/g, '').trim());
  };

  const headers = parseLine(lines[0]).map((h) => h.toUpperCase().replace(/\s+/g, ''));
  const userIdx = headers.findIndex((h) => h === 'USERNAME' || h === 'USER');
  const passIdx = headers.findIndex((h) => h === 'PASSWORD' || h === 'PASSWORDHASH' || h === 'PASSWORD_HASH');
  const roleIdx = headers.findIndex((h) => h === 'ROLE');
  const projectIdx = headers.findIndex((h) => h === 'PROJECT');

  if (userIdx === -1 || passIdx === -1) return [];

  const records: SheetUserRecord[] = [];
  for (let i = 1; i < lines.length; i++) {
    const vals = parseLine(lines[i]);
    const username = (vals[userIdx] || '').trim();
    const password = (vals[passIdx] || '').trim();
    if (!username) continue;
    const rawRole = ((roleIdx >= 0 ? vals[roleIdx] : '') || 'field').toLowerCase().trim() as UserRole;
    const role: UserRole = VALID_ROLES.has(rawRole) ? rawRole : 'field';
    const project = (projectIdx >= 0 ? vals[projectIdx] : '') || '';
    records.push({ username, password, role, project });
  }
  return records;
}

let cachedUsers: SheetUserRecord[] | null = null;
let cachedUsersAt = 0;

async function fetchUsersFromServerSource(forceRefresh = false): Promise<SheetUserRecord[]> {
  if (!forceRefresh && cachedUsers && Date.now() - cachedUsersAt < USERS_CACHE_TTL_MS) {
    return cachedUsers;
  }

  const appsScriptUrl = (process.env.AUTH_APPS_SCRIPT_URL || '').trim();
  const appsScriptSecret = (process.env.AUTH_SCRIPT_SECRET || '').trim();

  // Option A: Private Google Apps Script endpoint (when configured in server env)
  if (appsScriptUrl && appsScriptSecret) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    try {
      const res = await fetch(appsScriptUrl, {
        method: 'POST',
        redirect: 'follow',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'listUsers', secret: appsScriptSecret }),
        signal: controller.signal,
      });
      if (!res.ok) throw new Error(`Auth Apps Script HTTP ${res.status}`);
      const json = await res.json();
      if (json?.success && Array.isArray(json.users)) {
        const mapped: SheetUserRecord[] = json.users
          .filter((u: any) => u && typeof u.username === 'string' && u.username.trim())
          .map((u: any) => {
            const rawRole = String(u.role || 'field').toLowerCase().trim() as UserRole;
            return {
              username: String(u.username).trim(),
              password: String(u.password || '').trim(),
              role: VALID_ROLES.has(rawRole) ? rawRole : 'field',
              project: String(u.project || '').trim(),
            };
          });
        cachedUsers = mapped;
        cachedUsersAt = Date.now();
        return mapped;
      }
    } finally {
      clearTimeout(timer);
    }
  }

  // Option B: Server-side CSV fetch (URL never sent to browser)
  const sheetUrl = (process.env.AUTH_USERS_SHEET_URL || '').trim() || DEFAULT_SERVER_USERS_SHEET_URL;
  const sep = sheetUrl.includes('?') ? '&' : '?';
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  try {
    const res = await fetch(`${sheetUrl}${sep}t=${Date.now()}`, {
      method: 'GET',
      cache: 'no-store',
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`Users sheet HTTP ${res.status}`);
    const csv = await res.text();
    const parsed = parseUsersCsv(csv);
    if (parsed.length > 0) {
      cachedUsers = parsed;
      cachedUsersAt = Date.now();
    }
    return parsed;
  } finally {
    clearTimeout(timer);
  }
}

export async function authenticateUser(
  usernameInput: string,
  passwordInput: string
): Promise<AuthUserPayload | null> {
  const targetUser = usernameInput.trim();
  const targetPass = passwordInput.trim();
  if (!targetUser || !targetPass) return null;

  let users = await fetchUsersFromServerSource(false);
  let found = users.find((u) => u.username === targetUser);

  // If not found in short cache, refresh once from source in case a new user or password was just updated in sheet
  if (!found || !verifyPassword(targetPass, found.password)) {
    users = await fetchUsersFromServerSource(true);
    found = users.find((u) => u.username === targetUser);
    if (!found || !verifyPassword(targetPass, found.password)) {
      return null;
    }
  }

  return {
    username: found.username,
    role: found.role,
    isAdmin: found.role === 'admin',
    project: found.project,
  };
}

export async function listSanitizedUsers(): Promise<Array<{ username: string; role: UserRole; project: string }>> {
  const users = await fetchUsersFromServerSource(false);
  // Strictly omit passwords/hashes
  return users.map((u) => ({
    username: u.username,
    role: u.role,
    project: u.project,
  }));
}

export async function getServerUsersRoleMap(): Promise<Map<string, { username: string; role: string }>> {
  const users = await fetchUsersFromServerSource(false);
  const map = new Map<string, { username: string; role: string }>();
  users.forEach((u) => {
    map.set(u.username.toLowerCase(), { username: u.username, role: u.role });
  });
  return map;
}

// --- Signed Stateless Session Tokens (HMAC-SHA256) ---
function base64UrlEncode(input: string | Buffer): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

function base64UrlDecode(input: string): string {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((input.length + 3) % 4);
  return Buffer.from(padded, 'base64').toString('utf8');
}

export function signSessionToken(user: AuthUserPayload): { token: string; expiresAt: number } {
  const expiresAt = Date.now() + SESSION_DURATION_MS;
  const payload: SignedSessionPayload = {
    u: user.username,
    r: user.role,
    p: user.project || '',
    exp: expiresAt,
  };
  const encodedPayload = base64UrlEncode(JSON.stringify(payload));
  const signature = base64UrlEncode(
    crypto.createHmac('sha256', getSessionSecret()).update(encodedPayload).digest()
  );
  return { token: `${encodedPayload}.${signature}`, expiresAt };
}

export function verifySessionToken(token: string | undefined | null): AuthUserPayload | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encodedPayload, providedSig] = parts;
  if (!encodedPayload || !providedSig) return null;

  const expectedSig = base64UrlEncode(
    crypto.createHmac('sha256', getSessionSecret()).update(encodedPayload).digest()
  );

  const a = Buffer.from(providedSig, 'utf8');
  const b = Buffer.from(expectedSig, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return null;
  }

  try {
    const parsed: SignedSessionPayload = JSON.parse(base64UrlDecode(encodedPayload));
    if (!parsed || typeof parsed.u !== 'string' || typeof parsed.exp !== 'number') return null;
    if (Date.now() > parsed.exp) return null;
    const role: UserRole = VALID_ROLES.has(parsed.r) ? parsed.r : 'field';
    return {
      username: parsed.u,
      role,
      isAdmin: role === 'admin',
      project: typeof parsed.p === 'string' ? parsed.p : '',
    };
  } catch {
    return null;
  }
}

export function parseCookieHeader(cookieHeader: string | undefined, cookieName: string): string | null {
  if (!cookieHeader) return null;
  const pairs = cookieHeader.split(';');
  for (const pair of pairs) {
    const idx = pair.indexOf('=');
    if (idx === -1) continue;
    const k = pair.slice(0, idx).trim();
    if (k === cookieName) {
      return decodeURIComponent(pair.slice(idx + 1).trim());
    }
  }
  return null;
}

export const AUTH_COOKIE_NAME = 'bhamini_auth_token';
export const SESSION_MAX_AGE_SECONDS = Math.floor(SESSION_DURATION_MS / 1000);
