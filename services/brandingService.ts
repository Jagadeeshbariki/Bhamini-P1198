import Papa from 'papaparse';
import { BENEFICIARY_DATA_URL } from '../config.ts';

export const BRANDING_STATUSES = ['Covered', 'Pending'] as const;
export type BrandingStatus = (typeof BRANDING_STATUSES)[number];

export const BRANDING_TYPES = ['Board', 'Wall Painting', 'Sticker', 'Banner'] as const;
export type BrandingType = (typeof BRANDING_TYPES)[number];

export interface MasterBeneficiaryRow {
  beneficiaryId: string;
  hhId: string;
  name: string;
  cluster: string;
  gp: string;
  village: string;
  activity: string;
  activityLabel: string;
  registrationDate: string;
  frpName: string;
}

export interface BrandingSavedRecord {
  beneficiaryId: string;
  hhId: string;
  brandingStatus: BrandingStatus;
  brandingType: BrandingType | '';
  updatedBy: string;
  updatedAt: string;
}

export interface BrandingBeneficiaryRecord extends MasterBeneficiaryRow {
  brandingStatus: BrandingStatus;
  brandingType: BrandingType | '';
  updatedBy: string;
  updatedAt: string;
}

export interface BrandingUpdateInput {
  beneficiaryId: string;
  hhId?: string;
  name?: string;
  activity?: string;
  cluster?: string;
  gp?: string;
  village?: string;
  brandingStatus: BrandingStatus;
  brandingType: BrandingType | '';
}

export interface BrandingConfigStatus {
  scriptConfigured: boolean;
  storageMode: 'apps-script' | 'unconfigured';
}

export interface BrandingDatasetResponse {
  records: BrandingBeneficiaryRecord[];
  config: BrandingConfigStatus;
  fetchedAt: string;
  syncWarning?: string;
}

const MASTER_CACHE_TTL_MS = 3 * 60 * 1000;
const BRANDING_CACHE_TTL_MS = 60 * 1000;
const FETCH_TIMEOUT_MS = 18_000;

let masterCache: { data: MasterBeneficiaryRow[]; expiresAt: number } | null = null;
let brandingCache: { byBeneficiaryId: Map<string, BrandingSavedRecord>; expiresAt: number } | null = null;

export function clearBrandingCache(): void {
  brandingCache = null;
}

export function getBrandingConfigStatus(): BrandingConfigStatus {
  const scriptUrl = getBrandingScriptUrl();
  if (scriptUrl) {
    return { scriptConfigured: true, storageMode: 'apps-script' };
  }
  return { scriptConfigured: false, storageMode: 'unconfigured' };
}

function getBrandingScriptUrl(): string {
  return (process.env.BRANDING_APPS_SCRIPT_URL || '').trim();
}

function getBrandingScriptSecret(): string {
  return (process.env.BRANDING_APPS_SCRIPT_SECRET || '').trim();
}

function normalizeKey(value: unknown): string {
  return String(value ?? '').trim().toLowerCase();
}

function cleanText(value: unknown, maxLen = 200): string {
  return String(value ?? '').trim().slice(0, maxLen);
}

export function formatActivityLabel(code: string): string {
  const trimmed = cleanText(code, 80);
  if (!trimmed) return 'Unassigned';
  const exactMap: Record<string, string> = {
    ns: 'NS',
    asc: 'ASC',
    brc: 'BRC',
    bfe: 'BFE',
    crops: 'Crops',
    goatery: 'Goatery',
    fixed_irrigation: 'Fixed Irrigation',
    mobile_irrigation: 'Mobile Irrigation',
    'eco-farmpond': 'Eco-Farmpond',
    processing_hubs: 'Processing Hubs',
    rain_fed_fisheries: 'Rain-Fed Fisheries',
  };
  const lookup = exactMap[trimmed.toLowerCase()];
  if (lookup) return lookup;
  return trimmed
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

export function formatClusterLabel(cluster: string): string {
  const trimmed = cleanText(cluster, 60);
  if (!trimmed) return 'Unassigned';
  const match = trimmed.match(/^cluster[_\s-]*(\d+)$/i);
  if (match) return `Cluster ${match[1]}`;
  return trimmed.replace(/[_-]+/g, ' ').replace(/\b\w/g, (ch) => ch.toUpperCase());
}

function normalizeStatus(raw: unknown): BrandingStatus {
  const value = String(raw ?? '').trim().toLowerCase();
  if (value === 'covered' || value === 'completed' || value === 'done' || value === 'yes') {
    return 'Covered';
  }
  return 'Pending';
}

function normalizeBrandingType(raw: unknown): BrandingType | '' {
  const value = String(raw ?? '').trim().toLowerCase();
  if (!value) return '';
  if (value === 'board') return 'Board';
  if (value === 'wall painting' || value === 'wall_painting' || value === 'wallpainting') return 'Wall Painting';
  if (value === 'sticker') return 'Sticker';
  if (value === 'banner') return 'Banner';
  return '';
}

function getColumnValue(row: Record<string, unknown>, candidates: string[]): string {
  for (const key of candidates) {
    if (row[key] !== undefined && row[key] !== null) {
      const val = String(row[key]).trim();
      if (val !== '') return val;
    }
  }
  const normalizedMap = new Map<string, string>();
  for (const [k, v] of Object.entries(row)) {
    normalizedMap.set(k.trim().toLowerCase().replace(/[^a-z0-9]/g, ''), String(v ?? '').trim());
  }
  for (const key of candidates) {
    const found = normalizedMap.get(key.toLowerCase().replace(/[^a-z0-9]/g, ''));
    if (found) return found;
  }
  return '';
}

async function fetchWithTimeout(url: string, init: RequestInit = {}): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchUniqueBeneficiaries(forceRefresh = false): Promise<MasterBeneficiaryRow[]> {
  if (!forceRefresh && masterCache && Date.now() < masterCache.expiresAt) {
    return masterCache.data;
  }

  const targetUrl = (process.env.BENEFICIARY_DATA_URL || BENEFICIARY_DATA_URL).trim();
  const response = await fetchWithTimeout(targetUrl, {
    method: 'GET',
    headers: { Accept: 'text/csv,text/plain,*/*' },
  });

  if (!response.ok) {
    throw new Error(`Failed to fetch Master Beneficiary list (HTTP ${response.status}).`);
  }

  const csvText = await response.text();
  const parsed = Papa.parse<Record<string, unknown>>(csvText, {
    header: true,
    skipEmptyLines: true,
  });

  const seenIds = new Set<string>();
  const uniqueRows: MasterBeneficiaryRow[] = [];

  for (const row of parsed.data) {
    const isDuplicate = getColumnValue(row, ['Is duplicate', 'is_duplicate', 'duplicate']).toLowerCase();
    if (isDuplicate === 'true' || isDuplicate === 'yes' || isDuplicate === '1') {
      continue;
    }

    const beneficiaryId = getColumnValue(row, ['Beneficiary ID', 'beneficiary_id', 'BeneficiaryID']);
    const hhId = getColumnValue(row, ['HH ID', 'hh_id', 'HHID']);
    const primaryKey = normalizeKey(beneficiaryId || hhId);
    if (!primaryKey || seenIds.has(primaryKey)) {
      continue;
    }
    seenIds.add(primaryKey);

    const activity = getColumnValue(row, ['activity', 'Activity']);
    const cluster = getColumnValue(row, ['cluster', 'Cluster']);

    uniqueRows.push({
      beneficiaryId: beneficiaryId || hhId,
      hhId,
      name: getColumnValue(row, ['Name', 'Beneficiary Name', 'name']) || 'Unnamed Beneficiary',
      cluster: formatClusterLabel(cluster),
      gp: getColumnValue(row, ['GP', 'gp', 'Gram Panchayat']) || 'Unassigned',
      village: getColumnValue(row, ['Village', 'village']) || 'Unassigned',
      activity: activity || 'Unassigned',
      activityLabel: formatActivityLabel(activity),
      registrationDate: getColumnValue(row, ['Date of registration', 'registration_date', 'Date']),
      frpName: getColumnValue(row, ['FrP name', 'FRP Name', 'frp_name']),
    });
  }

  masterCache = {
    data: uniqueRows,
    expiresAt: Date.now() + MASTER_CACHE_TTL_MS,
  };

  return uniqueRows;
}

function indexBrandingRows(rows: Record<string, unknown>[]): {
  byBeneficiaryId: Map<string, BrandingSavedRecord>;
} {
  const byBeneficiaryId = new Map<string, BrandingSavedRecord>();

  for (const row of rows) {
    const beneficiaryId = getColumnValue(row, ['Beneficiary_Id', 'Beneficiary ID', 'beneficiaryId', 'beneficiary_id']);
    if (!beneficiaryId) continue;

    const hhId = getColumnValue(row, ['HH ID', 'HH_ID', 'hhId', 'hh_id']);
    const status = normalizeStatus(getColumnValue(row, ['Branding Status', 'Branding_Status', 'brandingStatus', 'status']));
    const rawType = getColumnValue(row, ['Branding Type', 'Branding_Type', 'brandingType', 'type']);
    const brandingType = status === 'Covered' ? normalizeBrandingType(rawType) : '';

    const record: BrandingSavedRecord = {
      beneficiaryId,
      hhId,
      brandingStatus: status,
      brandingType,
      updatedBy: getColumnValue(row, ['Updated By', 'Updated_By', 'updatedBy', 'updated_by']),
      updatedAt: getColumnValue(row, ['Updated At', 'Updated_At', 'updatedAt', 'updated_at']),
    };

    byBeneficiaryId.set(normalizeKey(beneficiaryId), record);
  }

  return { byBeneficiaryId };
}

async function fetchBrandingRecords(forceRefresh = false): Promise<{
  byBeneficiaryId: Map<string, BrandingSavedRecord>;
  syncWarning?: string;
}> {
  if (!forceRefresh && brandingCache && Date.now() < brandingCache.expiresAt) {
    return {
      byBeneficiaryId: brandingCache.byBeneficiaryId,
    };
  }

  const scriptUrl = getBrandingScriptUrl();
  const secret = getBrandingScriptSecret();

  if (scriptUrl) {
    try {
      const response = await fetchWithTimeout(scriptUrl, {
        method: 'POST',
        redirect: 'follow',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'listBranding',
          secret,
        }),
      });

      const rawText = await response.text();
      let json: any = null;
      try {
        json = JSON.parse(rawText);
      } catch {
        throw new Error('Branding Apps Script returned a non-JSON response. Check Web App deployment settings.');
      }

      if (!response.ok || json?.success === false) {
        throw new Error(json?.error || `Branding Apps Script read failed (HTTP ${response.status}).`);
      }

      const rows = Array.isArray(json?.rows) ? json.rows : Array.isArray(json?.data) ? json.data : [];
      const indexed = indexBrandingRows(rows);
      brandingCache = { ...indexed, expiresAt: Date.now() + BRANDING_CACHE_TTL_MS };
      return indexed;
    } catch (err: any) {
      return {
        byBeneficiaryId: new Map(),
        syncWarning: err?.message || 'Could not reach the private Branding Google Apps Script.',
      };
    }
  }

  return {
    byBeneficiaryId: new Map(),
  };
}

export async function getBrandingDataset(forceRefresh = false): Promise<BrandingDatasetResponse> {
  const [beneficiaries, brandingResult] = await Promise.all([
    fetchUniqueBeneficiaries(forceRefresh),
    fetchBrandingRecords(forceRefresh),
  ]);

  const records: BrandingBeneficiaryRecord[] = beneficiaries.map((beneficiary) => {
    // Strictly match by Beneficiary_Id so shared HH IDs across multiple beneficiaries are never double-counted
    const saved = brandingResult.byBeneficiaryId.get(normalizeKey(beneficiary.beneficiaryId));

    return {
      ...beneficiary,
      brandingStatus: saved ? saved.brandingStatus : 'Pending',
      brandingType: saved && saved.brandingStatus === 'Covered' ? saved.brandingType : '',
      updatedBy: saved?.updatedBy || '',
      updatedAt: saved?.updatedAt || '',
    };
  });

  return {
    records,
    config: getBrandingConfigStatus(),
    fetchedAt: new Date().toISOString(),
    ...(brandingResult.syncWarning ? { syncWarning: brandingResult.syncWarning } : {}),
  };
}

export function validateBrandingUpdateInput(raw: unknown): {
  valid: true;
  data: BrandingUpdateInput;
} | {
  valid: false;
  error: string;
} {
  if (!raw || typeof raw !== 'object') {
    return { valid: false, error: 'Invalid branding update payload.' };
  }
  const obj = raw as Record<string, unknown>;
  const beneficiaryId = cleanText(obj.beneficiaryId, 100);
  if (!beneficiaryId) {
    return { valid: false, error: 'Beneficiary ID is required.' };
  }

  const rawStatus = cleanText(obj.brandingStatus, 40);
  if (!BRANDING_STATUSES.includes(rawStatus as BrandingStatus)) {
    return { valid: false, error: 'Branding Status must be either "Covered" or "Pending".' };
  }
  const brandingStatus = rawStatus as BrandingStatus;

  let brandingType: BrandingType | '' = '';
  if (brandingStatus === 'Covered') {
    const rawType = cleanText(obj.brandingType, 60);
    if (!BRANDING_TYPES.includes(rawType as BrandingType)) {
      return {
        valid: false,
        error: 'Branding Type must be one of: Board, Wall Painting, Sticker, or Banner.',
      };
    }
    brandingType = rawType as BrandingType;
  }

  return {
    valid: true,
    data: {
      beneficiaryId,
      hhId: cleanText(obj.hhId, 100),
      name: cleanText(obj.name, 160),
      activity: cleanText(obj.activity, 80),
      cluster: cleanText(obj.cluster, 60),
      gp: cleanText(obj.gp, 120),
      village: cleanText(obj.village, 120),
      brandingStatus,
      brandingType,
    },
  };
}

async function enrichWithMasterDetails(item: BrandingUpdateInput): Promise<Required<BrandingUpdateInput>> {
  let masterRow: MasterBeneficiaryRow | undefined;
  try {
    const all = await fetchUniqueBeneficiaries(false);
    const key = normalizeKey(item.beneficiaryId);
    masterRow = all.find((b) => normalizeKey(b.beneficiaryId) === key);
  } catch {
    // Proceed with client-supplied snapshot values if Master sheet fetch temporarily fails
  }

  return {
    beneficiaryId: masterRow?.beneficiaryId || item.beneficiaryId,
    hhId: masterRow?.hhId || item.hhId || '',
    name: masterRow?.name || item.name || '',
    activity: masterRow?.activity || item.activity || '',
    cluster: masterRow?.cluster || item.cluster || '',
    gp: masterRow?.gp || item.gp || '',
    village: masterRow?.village || item.village || '',
    brandingStatus: item.brandingStatus,
    brandingType: item.brandingStatus === 'Covered' ? item.brandingType : '',
  };
}

export async function upsertBrandingRecord(
  input: BrandingUpdateInput,
  adminUsername: string
): Promise<BrandingSavedRecord> {
  const scriptUrl = getBrandingScriptUrl();
  if (!scriptUrl) {
    throw new Error('BRANDING_APPS_SCRIPT_URL is not configured on the server yet.');
  }

  const enriched = await enrichWithMasterDetails(input);
  const updatedAt = new Date().toISOString();
  const secret = getBrandingScriptSecret();

  const response = await fetchWithTimeout(scriptUrl, {
    method: 'POST',
    redirect: 'follow',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      action: 'upsertBranding',
      secret,
      record: {
        ...enriched,
        updatedBy: adminUsername,
        updatedAt,
      },
    }),
  });

  const rawText = await response.text();
  let json: any = null;
  try {
    json = JSON.parse(rawText);
  } catch {
    throw new Error('Branding Apps Script returned an invalid response. Confirm the script is deployed as a Web App.');
  }

  if (!response.ok || json?.success === false) {
    throw new Error(json?.error || `Failed to save branding update (HTTP ${response.status}).`);
  }

  clearBrandingCache();

  return {
    beneficiaryId: enriched.beneficiaryId,
    hhId: enriched.hhId,
    brandingStatus: enriched.brandingStatus,
    brandingType: enriched.brandingType,
    updatedBy: adminUsername,
    updatedAt,
  };
}

export async function bulkUpsertBrandingRecords(
  inputs: BrandingUpdateInput[],
  adminUsername: string
): Promise<{ updatedCount: number; updatedAt: string }> {
  const scriptUrl = getBrandingScriptUrl();
  if (!scriptUrl) {
    throw new Error('BRANDING_APPS_SCRIPT_URL is not configured on the server yet.');
  }

  const updatedAt = new Date().toISOString();
  const secret = getBrandingScriptSecret();

  let masterById = new Map<string, MasterBeneficiaryRow>();
  try {
    const all = await fetchUniqueBeneficiaries(false);
    masterById = new Map(all.map((b) => [normalizeKey(b.beneficiaryId), b]));
  } catch {
    // Fallback to payload fields
  }

  const records = inputs.map((item) => {
    const masterRow = masterById.get(normalizeKey(item.beneficiaryId));
    return {
      beneficiaryId: masterRow?.beneficiaryId || item.beneficiaryId,
      hhId: masterRow?.hhId || item.hhId || '',
      name: masterRow?.name || item.name || '',
      activity: masterRow?.activity || item.activity || '',
      cluster: masterRow?.cluster || item.cluster || '',
      gp: masterRow?.gp || item.gp || '',
      village: masterRow?.village || item.village || '',
      brandingStatus: item.brandingStatus,
      brandingType: item.brandingStatus === 'Covered' ? item.brandingType : '',
      updatedBy: adminUsername,
      updatedAt,
    };
  });

  const response = await fetchWithTimeout(scriptUrl, {
    method: 'POST',
    redirect: 'follow',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      action: 'bulkUpsertBranding',
      secret,
      records,
    }),
  });

  const rawText = await response.text();
  let json: any = null;
  try {
    json = JSON.parse(rawText);
  } catch {
    throw new Error('Branding Apps Script returned an invalid response during bulk save.');
  }

  if (!response.ok || json?.success === false) {
    throw new Error(json?.error || `Failed to save bulk branding update (HTTP ${response.status}).`);
  }

  clearBrandingCache();

  return {
    updatedCount: typeof json?.updatedCount === 'number' ? json.updatedCount : records.length,
    updatedAt,
  };
}
