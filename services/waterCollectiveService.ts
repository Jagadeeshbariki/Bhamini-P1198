import {
  IRRIGATION_DATA_URL,
  VILLAGES_DATA_URL,
  BENEFICIARY_DATA_URL,
} from '../config.ts';
import { getServerUsersRoleMap } from './authService.ts';

export type MatchingStatus =
  | 'Verified'
  | 'Matched'
  | 'Unmatched'
  | 'Needs Review'
  | 'Duplicate';

export type ActivitySubmissionStatus =
  | 'Activity Submitted'
  | 'Activity Pending'
  | 'No Cultivation'
  | 'Needs Review'
  | 'Duplicate';

export type VerificationStatus = 'Provisional' | 'Verified';
export type CompletionStatus = 'Planned' | 'Ongoing' | 'Completed';

export interface OdkFetcherDeps {
  getOdkToken: () => Promise<string>;
  getProjectId: () => Promise<string>;
  fetchOdkOdataAllPages: (
    initialUrl: string,
    serviceBaseUrl: string,
    token: string,
    label: string
  ) => Promise<any[]>;
}

export interface VillageRef {
  district: string;
  block: string;
  cluster: string;
  gp: string;
  village: string;
  lat: number | null;
  lng: number | null;
}

export interface IrrigationSiteRecord {
  siteCode: string;
  siteName: string;
  cluster: string;
  gp: string;
  village: string;
  villagesServed: string[];
  gpsServed: string[];
  activity: string;
  farmerCount: number;
  beneficiaryCount: number;
  beneficiaryIds: string[];
  householdIds: string[];
  physicalIrrigatedAreaAcres: number;
  latitude: number | null;
  longitude: number | null;
  gpsSource: 'verified_sheet_gps' | 'none_not_in_sheet';
  villageRefLat: number | null;
  villageRefLng: number | null;
  completionDate: string;
  completionStatus: CompletionStatus;
  verificationStatus: VerificationStatus;
  remarks: string;
  updatedAt: string;
  isProvisionalGrouping: boolean;
}

export interface IrrigationMasterBeneficiary {
  rowIndex: number;
  householdId: string;
  beneficiaryId: string;
  farmerName: string;
  age: string;
  gender: string;
  phoneNumber?: string;
  cluster: string;
  gp: string;
  village: string;
  activity: string;
  registrationDate: string;
  physicalIrrigatedAreaAcres: number;
  siteCode: string;
  siteName: string;
  verificationStatus: VerificationStatus;
  latitude: number | null;
  longitude: number | null;
  completionDate: string;
  completionStatus: CompletionStatus;
  remarks: string;
  updatedAt: string;
}

export interface NormalizedRegistration {
  submissionId: string;
  odkInstanceId: string;
  registrationDate: string;
  submissionDate: string;
  submitterName: string;
  formVersion: string;
  block: string;
  cluster: string;
  gp: string;
  village: string;
  householdId: string;
  rawFarmerId: string;
  rawFarmerName: string;
  householdIdSource: 'farmer_Id' | 'legacy_farmer_name' | 'missing';
  farmerName: string;
  fatherOrSpouseName: string;
  rawYear: string;
  calendarYear: string;
  financialYear: string;
  yearDerived: boolean;
  season: string;
  cropCycle: string;
  registeredAreaAcres: number;
  cropType: string;
  mainCrop: string;
  interCrops: string[];
  sowingDate: string;
  irrigationSource: string;
  latitude: number | null;
  longitude: number | null;
  altitude: number | null;
  gpsAccuracy: number | null;
  irrigationSiteCode: string;
  irrigationSiteName: string;
  siteVerificationStatus: VerificationStatus | 'Not Assigned';
  isWaterCollectiveFarmer: boolean;
  matchingStatus: MatchingStatus;
  activitySubmissionStatus: ActivitySubmissionStatus;
  linkedActivityCount: number;
  isDuplicate: boolean;
  duplicateOfSubmissionId: string | null;
  dataQualityFlags: string[];
  reviewRemarks: string;
}

export interface HarvestRepeatItem {
  repeatId: string;
  cropType: string;
  cropHarvested: string;
  dateHarvest: string;
  yieldQntl: number;
}

export interface BioInputRepeatItem {
  repeatId: string;
  inputsApplied: string;
  applicationDate: string;
  quantity: number | null;
  source: string;
}

export interface NormalizedActivity {
  submissionId: string;
  odkInstanceId: string;
  odkEntityId: string;
  activityDate: string;
  submissionDate: string;
  submitterName: string;
  formVersion: string;
  block: string;
  cluster: string;
  gp: string;
  village: string;
  householdId: string;
  rawFarmerNameField: string;
  farmerName: string;
  fatherOrSpouseName: string;
  rawYear: string;
  calendarYear: string;
  financialYear: string;
  yearDerived: boolean;
  season: string;
  mainCrop: string;
  interCrops: string[];
  cropType: string;
  cropModel: string;
  cultivatedAreaAcres: number;
  cropActivity: string;
  cropStage: string;
  sowingDate: string;
  isNoCultivation: boolean;
  noCultivationReason: string;
  harvestRecords: HarvestRepeatItem[];
  totalHarvestYieldQntl: number;
  bioInputRecords: BioInputRepeatItem[];
  pestsDiseasesObserved: string;
  pestManagementInputs: string;
  cceDate: string;
  cceYieldKgs: number | null;
  latitude: number | null;
  longitude: number | null;
  gpsAccuracy: number | null;
  irrigationSiteCode: string;
  irrigationSiteName: string;
  isWaterCollectiveFarmer: boolean;
  matchedRegistrationId: string | null;
  matchingStatus: MatchingStatus;
  matchingMethod: string;
  dataQualityFlags: string[];
  dataQualityStatus: 'Valid' | 'Warning' | 'Needs Review';
  reviewRemarks: string;
}

export interface PermanentFarmerRecord {
  householdId: string;
  beneficiaryId: string;
  farmerName: string;
  fatherOrSpouseName: string;
  phoneNumber?: string;
  cluster: string;
  gp: string;
  village: string;
  irrigationSiteCode: string;
  irrigationSiteName: string;
  siteVerificationStatus: VerificationStatus | 'Not Assigned';
  isWaterCollectiveFarmer: boolean;
  physicalIrrigatedAreaAcres: number;
  seasonsRegistered: string[];
  financialYears: string[];
  registrationCount: number;
  activitySubmissionCount: number;
  latestCrop: string;
  latestActivityStatus: ActivitySubmissionStatus;
  matchingStatus: MatchingStatus;
  latitude: number | null;
  longitude: number | null;
}

export interface MatchingReviewRecord {
  submissionId: string;
  sourceForm: 'NF- Register' | 'NF- Activities';
  householdId: string;
  farmerName: string;
  fatherOrSpouseName: string;
  cluster: string;
  gp: string;
  village: string;
  financialYear: string;
  season: string;
  matchingStatus: MatchingStatus;
  issueType: string;
  reviewRemarks: string;
  suggestedMatches: Array<{
    householdId: string;
    farmerName: string;
    village: string;
    reason: string;
  }>;
}

export interface WaterCollectiveSnapshot {
  metadata: {
    blockScope: 'Bhamini';
    farmerScope: 'Water Collective Beneficiaries Only';
    odkBaseUrl: string;
    odkProjectId: string;
    nfRegisterFormId: string;
    nfActivitiesFormId: string;
    spreadsheetUrl: string;
    villagesUrl: string;
    lastOdkRefreshAt: string;
    lastSheetRefreshAt: string;
    fetchedAtMs: number;
    writeEnabled: boolean;
    writeModeReason: string;
    totalNfRegisterRaw: number;
    totalNfRegisterBhamini: number;
    excludedNfRegisterNonBhamini: number;
    excludedNfRegisterNonWaterCollective: number;
    totalNfActivitiesRaw: number;
    totalNfActivitiesBhamini: number;
    excludedNfActivitiesNonBhamini: number;
    excludedNfActivitiesNonWaterCollective: number;
    irrigationSheetRows: number;
    irrigationUniqueBeneficiaries: number;
    irrigationUniqueHouseholds: number;
    villagesMasterCount: number;
    errors: string[];
  };
  sites: IrrigationSiteRecord[];
  irrigationMasterRows: IrrigationMasterBeneficiary[];
  farmers: PermanentFarmerRecord[];
  registrations: NormalizedRegistration[];
  activities: NormalizedActivity[];
  matchingReview: MatchingReviewRecord[];
  villages: VillageRef[];
}

export interface WaterCollectiveFilters {
  fy?: string;
  season?: string;
  cluster?: string;
  gp?: string;
  village?: string;
  siteCode?: string;
  crop?: string;
  status?: string;
  search?: string;
}

const CACHE_TTL_MS = 5 * 60 * 1000;
const NF_REGISTER_FORM_ID = 'NF- Register';
const NF_ACTIVITIES_FORM_ID = 'NF- Activities';

let cachedSnapshot: WaterCollectiveSnapshot | null = null;
let inFlightLoad: Promise<WaterCollectiveSnapshot> | null = null;
let cachedUsersMap: Map<string, { username: string; role: string }> | null = null;
let cachedUsersFetchedAt = 0;

function parseCsvLine(line: string): string[] {
  const vals: string[] = [];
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
      vals.push(cur.trim().replace(/^"|"$/g, ''));
      cur = '';
    } else {
      cur += ch;
    }
  }
  vals.push(cur.trim().replace(/^"|"$/g, ''));
  return vals;
}

function parseCsvRows(csvText: string): Record<string, string>[] {
  if (!csvText || !csvText.trim()) return [];
  const lines = csvText.trim().split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) return [];
  const headers = parseCsvLine(lines[0]).map((h) => h.trim());
  return lines.slice(1).map((line) => {
    const vals = parseCsvLine(line);
    const row: Record<string, string> = {};
    headers.forEach((h, i) => {
      if (h) row[h] = (vals[i] ?? '').trim();
    });
    return row;
  });
}

function getRowField(row: Record<string, string>, candidates: string[]): string {
  const keys = Object.keys(row);
  const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
  for (const cand of candidates) {
    const target = norm(cand);
    const exact = keys.find((k) => norm(k) === target);
    if (exact && row[exact] !== undefined && row[exact] !== '') {
      return row[exact].trim();
    }
  }
  return '';
}

function normText(s: unknown): string {
  return String(s ?? '').trim();
}

function normKey(s: unknown): string {
  return String(s ?? '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

function isValidHouseholdId(raw: unknown): boolean {
  const s = String(raw ?? '').trim();
  return /^\d{10,16}$/.test(s);
}

function isScientificNotationId(raw: unknown): boolean {
  const s = String(raw ?? '').trim();
  return /^\d+(\.\d+)?e[+-]?\d+$/i.test(s);
}

function isBhaminiBlock(rawBlock: unknown): boolean {
  const b = String(rawBlock ?? '').trim().toLowerCase();
  return b === 'bhamini';
}

function normalizeSeason(raw: unknown): string {
  const s = String(raw ?? '').trim().toLowerCase();
  if (!s) return 'Unknown';
  if (s.includes('kharif')) return 'Kharif';
  if (s.includes('rabi')) return 'Rabi';
  if (s.includes('summer') || s.includes('zaid')) return 'Summer';
  if (s.includes('perennial')) return 'Perennial';
  return String(raw).trim();
}

function normalizeCropName(raw: unknown, othersRaw?: unknown): string {
  const main = normText(raw);
  const oth = normText(othersRaw);
  if (main && main.toLowerCase() !== 'others' && main.toLowerCase() !== 'other') {
    return main;
  }
  if (oth) return oth;
  return main || 'Unspecified';
}

function parseInterCrops(raw: unknown): string[] {
  const s = normText(raw);
  if (!s) return [];
  return s
    .split(/[\s,;]+/)
    .map((x) => x.trim())
    .filter((x) => x.length > 0 && x.toLowerCase() !== 'none');
}

function extractYearNumber(raw: unknown): number | null {
  const s = normText(raw);
  if (!s) return null;
  const isoMatch = s.match(/\b(20\d{2})\b/);
  if (isoMatch) {
    const yr = parseInt(isoMatch[1], 10);
    if (yr >= 2020 && yr <= 2035) return yr;
  }
  const d = new Date(s);
  if (!Number.isNaN(d.getTime())) {
    const yr = d.getUTCFullYear();
    if (yr >= 2020 && yr <= 2035) return yr;
  }
  return null;
}

/**
 * Financial Year derivation per specification:
 * - 2025 Kharif or Rabi -> FY 2025-26
 * - 2026 Kharif or Rabi -> FY 2026-27
 * - General rule for year YYYY -> FY YYYY-(YY+1)
 */
function deriveFinancialYear(
  rawYear: unknown,
  fallbackDate1: unknown,
  fallbackDate2: unknown
): {
  rawYear: string;
  calendarYear: string;
  financialYear: string;
  yearDerived: boolean;
} {
  const rawStr = normText(rawYear);
  const directYr = extractYearNumber(rawStr);
  if (directYr !== null) {
    const nextTwo = String((directYr + 1) % 100).padStart(2, '0');
    return {
      rawYear: rawStr,
      calendarYear: String(directYr),
      financialYear: `FY ${directYr}-${nextTwo}`,
      yearDerived: false,
    };
  }

  const fb1 = extractYearNumber(fallbackDate1);
  const fb2 = extractYearNumber(fallbackDate2);
  const derivedYr = fb1 ?? fb2;
  if (derivedYr !== null) {
    const nextTwo = String((derivedYr + 1) % 100).padStart(2, '0');
    return {
      rawYear: rawStr,
      calendarYear: String(derivedYr),
      financialYear: `FY ${derivedYr}-${nextTwo}`,
      yearDerived: true,
    };
  }

  return {
    rawYear: rawStr,
    calendarYear: 'Unknown',
    financialYear: 'Unknown FY',
    yearDerived: true,
  };
}

/**
 * ODK GeoJSON Point coordinates are strictly ordered [longitude, latitude, altitude].
 */
function parseOdkGeoJsonCoords(geo: any): {
  lat: number | null;
  lng: number | null;
  alt: number | null;
  accuracy: number | null;
  invalidGps: boolean;
} {
  if (!geo || !Array.isArray(geo.coordinates) || geo.coordinates.length < 2) {
    return { lat: null, lng: null, alt: null, accuracy: null, invalidGps: false };
  }
  const lng = Number(geo.coordinates[0]);
  const lat = Number(geo.coordinates[1]);
  const alt = geo.coordinates.length >= 3 && geo.coordinates[2] != null ? Number(geo.coordinates[2]) : null;
  const acc = geo.properties?.accuracy != null ? Number(geo.properties.accuracy) : null;

  if (!Number.isFinite(lat) || !Number.isFinite(lng) || (lat === 0 && lng === 0)) {
    return { lat: null, lng: null, alt: null, accuracy: acc, invalidGps: true };
  }
  // Sanity bounds for India / Andhra Pradesh (Parvathipuram Manyam / Bhamini ~18.7-19.2 N, 83.5-84.1 E)
  if (lat < 8 || lat > 37 || lng < 68 || lng > 97) {
    return { lat: null, lng: null, alt: null, accuracy: acc, invalidGps: true };
  }
  return {
    lat: Number(lat.toFixed(6)),
    lng: Number(lng.toFixed(6)),
    alt: alt != null && Number.isFinite(alt) ? Number(alt.toFixed(2)) : null,
    accuracy: acc != null && Number.isFinite(acc) ? Number(acc.toFixed(2)) : null,
    invalidGps: false,
  };
}

function parseSafeNumber(val: unknown): number {
  if (typeof val === 'number') return Number.isFinite(val) ? val : 0;
  const s = String(val ?? '').replace(/[^0-9.-]/g, '');
  const n = parseFloat(s);
  return Number.isFinite(n) ? n : 0;
}

function parseOptionalCoord(val: unknown, isLat: boolean): number | null {
  const s = normText(val);
  if (!s) return null;
  const n = parseFloat(s);
  if (!Number.isFinite(n) || n === 0) return null;
  if (isLat && (n < 8 || n > 37)) return null;
  if (!isLat && (n < 68 || n > 97)) return null;
  return Number(n.toFixed(6));
}

function formatDateYmd(raw: unknown): string {
  const s = normText(raw);
  if (!s) return '';
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  const d = new Date(s);
  if (!Number.isNaN(d.getTime())) {
    return d.toISOString().slice(0, 10);
  }
  return s;
}

function formatClusterLabel(raw: string): string {
  const s = normText(raw);
  if (!s) return 'Unassigned';
  const m = s.match(/^cluster[_\s-]*(\d+)$/i);
  if (m) return `Cluster ${m[1]}`;
  return s;
}

function slugifySiteCode(village: string, index: number): string {
  const clean = village
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 8) || 'SITE';
  return `PROV-${clean}-${String(index).padStart(2, '0')}`;
}

async function fetchCsvWithTimeout(url: string, label: string, timeoutMs = 15000): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      redirect: 'follow',
      headers: {
        'User-Agent': 'Bhamini-WaterCollective/1.0',
        Accept: 'text/csv,text/plain,*/*',
      },
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`Failed to fetch ${label} CSV (HTTP ${res.status})`);
    }
    return await res.text();
  } finally {
    clearTimeout(timer);
  }
}

export function getWriteConfigStatus(): { writeEnabled: boolean; writeModeReason: string; scriptUrl: string } {
  const scriptUrl = normText(process.env.WATER_COLLECTIVE_SCRIPT_URL);
  if (scriptUrl && scriptUrl.startsWith('https://')) {
    return {
      writeEnabled: true,
      writeModeReason: 'Authorized server-side Google Apps Script write integration configured.',
      scriptUrl,
    };
  }
  return {
    writeEnabled: false,
    writeModeReason:
      'Read-only mode: WATER_COLLECTIVE_SCRIPT_URL is not configured on the server. Published Google Sheets CSV URLs are read-only; configure an authorized server-side Google Apps Script endpoint to enable permanent spreadsheet updates.',
    scriptUrl: '',
  };
}

export async function verifyAuthorizedRoleFromSheet(
  usernameHeader: string,
  roleHeader: string,
  allowedRoles: string[]
): Promise<{ authorized: boolean; role: string; username: string; reason?: string }> {
  const reqUser = normText(usernameHeader);
  const reqRole = normText(roleHeader).toLowerCase();
  if (!reqUser) {
    return { authorized: false, role: '', username: '', reason: 'Missing authenticated user header.' };
  }

  try {
    if (!cachedUsersMap || Date.now() - cachedUsersFetchedAt > 10 * 60 * 1000) {
      const map = await getServerUsersRoleMap();
      if (map.size > 0) {
        cachedUsersMap = map;
        cachedUsersFetchedAt = Date.now();
      }
    }
  } catch {
    // Keep existing cache if sheet temporarily unreachable
  }

  const verifiedUser = cachedUsersMap?.get(reqUser.toLowerCase());
  const effectiveRole = verifiedUser ? verifiedUser.role : reqRole;

  if (!verifiedUser && cachedUsersMap && cachedUsersMap.size > 0) {
    return {
      authorized: false,
      role: effectiveRole,
      username: reqUser,
      reason: 'User account could not be verified in the project user registry.',
    };
  }

  if (!allowedRoles.includes(effectiveRole)) {
    return {
      authorized: false,
      role: effectiveRole,
      username: reqUser,
      reason: `Role "${effectiveRole || 'unknown'}" is not permitted. Requires: ${allowedRoles.join(', ')}.`,
    };
  }

  return { authorized: true, role: effectiveRole, username: verifiedUser?.username || reqUser };
}

export function canViewSensitiveFields(role: string): boolean {
  const r = normText(role).toLowerCase();
  return r === 'admin' || r === 'da' || r === 'project';
}

async function buildWaterCollectiveSnapshot(deps: OdkFetcherDeps): Promise<WaterCollectiveSnapshot> {
  const errors: string[] = [];
  const projectId = await deps.getProjectId();
  const odkBaseUrl = 'https://central.wassan.org';

  // Fetch spreadsheets + ODK in parallel
  const sheetPromise = (async () => {
    const [irriCsv, villagesCsv, benCsv] = await Promise.all([
      fetchCsvWithTimeout(IRRIGATION_DATA_URL, 'Irrigation Master Sheet'),
      fetchCsvWithTimeout(VILLAGES_DATA_URL, 'Villages Master Sheet').catch((e) => {
        errors.push(`Villages sheet warning: ${e.message}`);
        return '';
      }),
      fetchCsvWithTimeout(BENEFICIARY_DATA_URL, 'Beneficiary Master Sheet').catch((e) => {
        errors.push(`Beneficiary lookup warning: ${e.message}`);
        return '';
      }),
    ]);
    return {
      irriRows: parseCsvRows(irriCsv),
      villageRows: parseCsvRows(villagesCsv),
      benRows: parseCsvRows(benCsv),
      refreshedAt: new Date().toISOString(),
    };
  })();

  const odkPromise = (async () => {
    const token = await deps.getOdkToken();
    const regServiceBase = `${odkBaseUrl}/v1/projects/${encodeURIComponent(projectId)}/forms/${encodeURIComponent(NF_REGISTER_FORM_ID)}.svc`;
    const actServiceBase = `${odkBaseUrl}/v1/projects/${encodeURIComponent(projectId)}/forms/${encodeURIComponent(NF_ACTIVITIES_FORM_ID)}.svc`;

    const [nfRegRaw, nfActRaw] = await Promise.all([
      deps.fetchOdkOdataAllPages(
        `${regServiceBase}/Submissions?%24expand=*`,
        regServiceBase,
        token,
        'NF- Register'
      ),
      deps.fetchOdkOdataAllPages(
        `${actServiceBase}/Submissions?%24expand=*`,
        actServiceBase,
        token,
        'NF- Activities'
      ),
    ]);

    return {
      nfRegRaw: nfRegRaw.filter((s) => !s?.__system?.deletedAt && s?.__system?.reviewState !== 'rejected'),
      nfActRaw: nfActRaw.filter((s) => !s?.__system?.deletedAt && s?.__system?.reviewState !== 'rejected'),
      refreshedAt: new Date().toISOString(),
    };
  })();

  const [sheets, odk] = await Promise.all([sheetPromise, odkPromise]);

  // 1. Build Village Master Lookup (cluster, GP, village, village reference centroid)
  const villages: VillageRef[] = [];
  const villageByNorm = new Map<string, VillageRef>();
  const gpClusterMap = new Map<string, string>();

  sheets.villageRows.forEach((r) => {
    const villageName = getRowField(r, ['Name of Village', 'Village']);
    const gp = getRowField(r, ['GP', 'Gram Panchayat']);
    const cluster = formatClusterLabel(getRowField(r, ['Cluster']));
    const block = getRowField(r, ['Block']) || 'Bhamini';
    const district = getRowField(r, ['District']) || 'Manyam';
    const lat = parseOptionalCoord(getRowField(r, ['Lat', 'Latitude']), true);
    const lng = parseOptionalCoord(getRowField(r, ['Long', 'Longitude', 'Lng']), false);
    if (!villageName) return;
    const vRef: VillageRef = { district, block, cluster, gp, village: villageName, lat, lng };
    villages.push(vRef);
    villageByNorm.set(normKey(villageName), vRef);
    if (gp && cluster !== 'Unassigned') gpClusterMap.set(normKey(gp), cluster);
  });

  const resolveClusterForLocation = (village: string, gp: string, explicitCluster?: string): string => {
    if (explicitCluster && formatClusterLabel(explicitCluster) !== 'Unassigned') {
      return formatClusterLabel(explicitCluster);
    }
    const vMatch = villageByNorm.get(normKey(village));
    if (vMatch?.cluster && vMatch.cluster !== 'Unassigned') return vMatch.cluster;
    const gMatch = gpClusterMap.get(normKey(gp));
    if (gMatch) return gMatch;
    return 'Unassigned';
  };

  // 2. Build Beneficiary Master name lookup (strictly keyed by verified 13-digit HH ID — never name-only!)
  const benMasterByHhId = new Map<
    string,
    { name: string; beneficiaryId: string; cluster: string; gp: string; village: string; phone?: string }
  >();
  sheets.benRows.forEach((r) => {
    const hhId = getRowField(r, ['HH ID', 'HH_ID', 'HH_Id', 'Household ID', 'household_id']);
    if (!isValidHouseholdId(hhId)) return;
    const isDup = getRowField(r, ['Is duplicate', 'is_duplicate']).toLowerCase();
    if (isDup === 'true' || isDup === 'yes') return;
    if (!benMasterByHhId.has(hhId)) {
      benMasterByHhId.set(hhId, {
        name: getRowField(r, ['Name', 'Beneficiary Name', 'Farmer Name']),
        beneficiaryId: getRowField(r, ['Beneficiary ID', 'Ben_id']),
        cluster: formatClusterLabel(getRowField(r, ['Cluster'])),
        gp: getRowField(r, ['GP', 'Gram Panchayat']),
        village: getRowField(r, ['Village']),
        phone: getRowField(r, ['phone number', 'Phone', 'Mobile']),
      });
    }
  });

  // 3. Parse Irrigation Master Sheet (IRRIGATION_DATA_URL) & build Provisional / Verified Sites
  // Note: Do NOT assume each village is a separate physical irrigation site!
  // If sheet has explicit site_code column, group by site_code; otherwise group rows sharing the same
  // irrigation activity (e.g. fixed_irrigation) into a single Water Collective site anchored to its primary village.
  const provisionalCodeByActivityKey = new Map<string, string>();
  let provCounter = 0;

  // Determine the dominant (primary) village per activity so the single site gets the right primary village/GP/code
  const primaryLocationByActivity = new Map<
    string,
    { village: string; gp: string; cluster: string; counts: Map<string, { count: number; village: string; gp: string; cluster: string }> }
  >();
  sheets.irriRows.forEach((r) => {
    const explicitSiteCode = getRowField(r, ['site_code', 'Site Code']);
    if (explicitSiteCode) return;
    const village = getRowField(r, ['village', 'Village']) || 'Unknown Village';
    const gp = getRowField(r, ['gp', 'GP', 'Gram Panchayat']) || '';
    const cluster = resolveClusterForLocation(village, gp, getRowField(r, ['cluster', 'Cluster']));
    const actKey = normKey(getRowField(r, ['activity', 'Activity']) || 'fixed_irrigation');
    if (!primaryLocationByActivity.has(actKey)) {
      primaryLocationByActivity.set(actKey, { village, gp, cluster, counts: new Map() });
    }
    const bucket = primaryLocationByActivity.get(actKey)!;
    const vk = normKey(village);
    const cur = bucket.counts.get(vk) || { count: 0, village, gp, cluster };
    cur.count += 1;
    bucket.counts.set(vk, cur);
  });
  primaryLocationByActivity.forEach((bucket) => {
    let best: { count: number; village: string; gp: string; cluster: string } | null = null;
    bucket.counts.forEach((entry) => {
      if (!best || entry.count > best.count) best = entry;
    });
    if (best) {
      bucket.village = (best as any).village;
      bucket.gp = (best as any).gp;
      bucket.cluster = (best as any).cluster;
    }
  });

  const irrigationMasterRows: IrrigationMasterBeneficiary[] = [];
  const siteAccumulator = new Map<
    string,
    {
      siteCode: string;
      siteName: string;
      cluster: string;
      gp: string;
      village: string;
      villagesServed: Set<string>;
      gpsServed: Set<string>;
      activity: string;
      beneficiaryIds: Set<string>;
      householdIds: Set<string>;
      physicalIrrigatedAreaAcres: number;
      latitude: number | null;
      longitude: number | null;
      completionDate: string;
      completionStatus: CompletionStatus;
      verificationStatus: VerificationStatus;
      remarks: string;
      updatedAt: string;
      isProvisionalGrouping: boolean;
    }
  >();

  sheets.irriRows.forEach((r, idx) => {
    const hhId = getRowField(r, ['household_id', 'HH ID', 'HH_ID', 'HH_Id', 'Household ID']);
    const village = getRowField(r, ['village', 'Village']) || 'Unknown Village';
    const gp = getRowField(r, ['gp', 'GP', 'Gram Panchayat']) || '';
    const cluster = resolveClusterForLocation(village, gp, getRowField(r, ['cluster', 'Cluster']));
    const activity = getRowField(r, ['activity', 'Activity']) || 'fixed_irrigation';
    const extent = parseSafeNumber(
      getRowField(r, ['physical_irrigated_area_acres', 'Extent', 'physical_extent'])
    );
    const farmerName = getRowField(r, ['farmer_name', 'Name', 'Beneficiary Name']) || 'Unknown Farmer';
    const beneficiaryId = getRowField(r, ['Beneficiary ID', 'beneficiary_id']);
    const phone = getRowField(r, ['phone number', 'phone_number', 'Phone']);
    const age = getRowField(r, ['age', 'Age']);
    const gender = getRowField(r, ['gender', 'Gender']);
    const regDate = getRowField(r, ['Date of registration', 'registration_date']);

    const explicitSiteCode = getRowField(r, ['site_code', 'Site Code']);
    const explicitSiteName = getRowField(r, ['site_name', 'Site Name']);
    const explicitVerStatus = getRowField(r, ['verification_status', 'Verification Status']).toLowerCase();
    const verificationStatus: VerificationStatus =
      explicitSiteCode && explicitVerStatus === 'verified' ? 'Verified' : 'Provisional';

    const rawCompStatus = getRowField(r, ['completion_status', 'Completion Status']).toLowerCase();
    const completionStatus: CompletionStatus =
      rawCompStatus === 'completed'
        ? 'Completed'
        : rawCompStatus === 'planned'
          ? 'Planned'
          : 'Ongoing';
    const completionDate = formatDateYmd(getRowField(r, ['completion_date', 'Completion Date']));
    const remarks = getRowField(r, ['remarks', 'Remarks']);
    const updatedAt = getRowField(r, ['updated_at', 'Updated At']);

    // NEVER fabricate site GPS! Only read explicit latitude/longitude columns from the Irrigation sheet.
    const lat = parseOptionalCoord(getRowField(r, ['latitude', 'Latitude', 'lat']), true);
    const lng = parseOptionalCoord(getRowField(r, ['longitude', 'Longitude', 'long', 'lng']), false);

    let siteCode = explicitSiteCode;
    let isProvisionalGrouping = false;
    const primaryLoc = primaryLocationByActivity.get(normKey(activity));
    const sitePrimaryVillage = explicitSiteCode ? village : primaryLoc?.village || village;
    const sitePrimaryGp = explicitSiteCode ? gp : primaryLoc?.gp || gp;
    const sitePrimaryCluster = explicitSiteCode ? cluster : primaryLoc?.cluster || cluster;

    if (!siteCode) {
      isProvisionalGrouping = true;
      const actKey = normKey(activity);
      if (!provisionalCodeByActivityKey.has(actKey)) {
        provCounter++;
        provisionalCodeByActivityKey.set(actKey, slugifySiteCode(sitePrimaryVillage, provCounter));
      }
      siteCode = provisionalCodeByActivityKey.get(actKey)!;
    }

    const siteName =
      explicitSiteName || `${sitePrimaryVillage} Water Collective (${activity.replace(/_/g, ' ')})`;

    irrigationMasterRows.push({
      rowIndex: idx + 2,
      householdId: hhId,
      beneficiaryId,
      farmerName,
      age,
      gender,
      phoneNumber: phone || undefined,
      cluster,
      gp,
      village,
      activity,
      registrationDate: regDate,
      physicalIrrigatedAreaAcres: extent,
      siteCode,
      siteName,
      verificationStatus,
      latitude: lat,
      longitude: lng,
      completionDate,
      completionStatus,
      remarks,
      updatedAt,
    });

    if (!siteAccumulator.has(siteCode)) {
      siteAccumulator.set(siteCode, {
        siteCode,
        siteName,
        cluster: sitePrimaryCluster,
        gp: sitePrimaryGp,
        village: sitePrimaryVillage,
        villagesServed: new Set<string>(),
        gpsServed: new Set<string>(),
        activity,
        beneficiaryIds: new Set<string>(),
        householdIds: new Set<string>(),
        physicalIrrigatedAreaAcres: 0,
        latitude: lat,
        longitude: lng,
        completionDate,
        completionStatus,
        verificationStatus,
        remarks,
        updatedAt,
        isProvisionalGrouping,
      });
    }
    const siteEntry = siteAccumulator.get(siteCode)!;
    if (village) siteEntry.villagesServed.add(village);
    if (gp) siteEntry.gpsServed.add(gp);
    if (beneficiaryId) siteEntry.beneficiaryIds.add(beneficiaryId);
    if (isValidHouseholdId(hhId)) siteEntry.householdIds.add(hhId);
    siteEntry.physicalIrrigatedAreaAcres = Number(
      (siteEntry.physicalIrrigatedAreaAcres + extent).toFixed(4)
    );
    if (siteEntry.latitude === null && lat !== null) siteEntry.latitude = lat;
    if (siteEntry.longitude === null && lng !== null) siteEntry.longitude = lng;
    if (!siteEntry.completionDate && completionDate) siteEntry.completionDate = completionDate;
    if (verificationStatus === 'Verified') siteEntry.verificationStatus = 'Verified';
  });

  const sites: IrrigationSiteRecord[] = Array.from(siteAccumulator.values()).map((s) => {
    const vRef = villageByNorm.get(normKey(s.village));
    const villagesServed = Array.from(s.villagesServed).sort();
    const gpsServed = Array.from(s.gpsServed).sort();
    const beneficiaryCount = s.beneficiaryIds.size || s.householdIds.size;
    return {
      siteCode: s.siteCode,
      siteName: s.siteName,
      cluster: s.cluster,
      gp: s.gp,
      village: s.village,
      villagesServed,
      gpsServed,
      activity: s.activity,
      farmerCount: beneficiaryCount,
      beneficiaryCount,
      beneficiaryIds: Array.from(s.beneficiaryIds),
      householdIds: Array.from(s.householdIds),
      physicalIrrigatedAreaAcres: Number(s.physicalIrrigatedAreaAcres.toFixed(2)),
      latitude: s.latitude,
      longitude: s.longitude,
      gpsSource: s.latitude !== null && s.longitude !== null ? 'verified_sheet_gps' : 'none_not_in_sheet',
      villageRefLat: vRef?.lat ?? null,
      villageRefLng: vRef?.lng ?? null,
      completionDate: s.completionDate,
      completionStatus: s.completionStatus,
      verificationStatus: s.verificationStatus,
      remarks:
        s.remarks ||
        (villagesServed.length > 1
          ? `Covers beneficiaries across ${villagesServed.join(', ')} (from Irrigation Master Sheet).`
          : ''),
      updatedAt: s.updatedAt,
      isProvisionalGrouping: s.isProvisionalGrouping,
    };
  });

  // Lookup Irrigation Master Beneficiary by verified HH ID (aggregating physical extent if HH appears on >1 plot row in master sheet)
  const irriByHhId = new Map<
    string,
    {
      farmerName: string;
      beneficiaryId: string;
      phoneNumber?: string;
      cluster: string;
      gp: string;
      village: string;
      siteCode: string;
      siteName: string;
      verificationStatus: VerificationStatus;
      physicalIrrigatedAreaAcres: number;
    }
  >();

  irrigationMasterRows.forEach((row) => {
    if (!isValidHouseholdId(row.householdId)) return;
    const existing = irriByHhId.get(row.householdId);
    if (!existing) {
      irriByHhId.set(row.householdId, {
        farmerName: row.farmerName,
        beneficiaryId: row.beneficiaryId,
        phoneNumber: row.phoneNumber,
        cluster: row.cluster,
        gp: row.gp,
        village: row.village,
        siteCode: row.siteCode,
        siteName: row.siteName,
        verificationStatus: row.verificationStatus,
        physicalIrrigatedAreaAcres: row.physicalIrrigatedAreaAcres,
      });
    } else {
      existing.physicalIrrigatedAreaAcres = Number(
        (existing.physicalIrrigatedAreaAcres + row.physicalIrrigatedAreaAcres).toFixed(2)
      );
    }
  });

  // 4. Filter & Normalize NF- Register (STRICTLY BHAMINI + WATER COLLECTIVE BENEFICIARIES ONLY!)
  const wcVillageKeys = new Set(
    sites.flatMap((s) => [s.village, ...s.villagesServed]).map((v) => normKey(v)).filter(Boolean)
  );
  const bhaminiRegRaw = odk.nfRegRaw.filter((s) => isBhaminiBlock(s?.plot_reg?.block));
  const excludedNfRegisterNonBhamini = odk.nfRegRaw.length - bhaminiRegRaw.length;

  const regSeenDedupKeys = new Map<string, string>(); // key -> first submissionId
  const regNameByHhId = new Map<string, { name: string; spouse: string }>();

  const allBhaminiRegistrations: NormalizedRegistration[] = bhaminiRegRaw.map((sub) => {
    const p = sub.plot_reg || {};
    const sys = sub.__system || {};
    const submissionId = normText(sub.__id || sub.meta?.instanceID);
    const rawFarmerId = normText(p.farmer_Id);
    const rawFarmerName = normText(p.farmer_name);
    const spouse = normText(p.father_or_spouse_name);
    const gp = normText(p.gp);
    const village = normText(p.village);
    const cluster = resolveClusterForLocation(village, gp);

    // Schema evolution: farmer_Id (new) OR 13-digit numeric value inside farmer_name (older submissions)
    let householdId = '';
    let householdIdSource: 'farmer_Id' | 'legacy_farmer_name' | 'missing' = 'missing';
    const dqFlags: string[] = [];

    if (isValidHouseholdId(rawFarmerId)) {
      householdId = rawFarmerId;
      householdIdSource = 'farmer_Id';
    } else if (isValidHouseholdId(rawFarmerName)) {
      householdId = rawFarmerName;
      householdIdSource = 'legacy_farmer_name';
    } else {
      dqFlags.push('MISSING_VALID_HH_ID');
    }

    const irriInfo = householdId ? irriByHhId.get(householdId) : undefined;
    const benInfo = householdId ? benMasterByHhId.get(householdId) : undefined;

    // Resolve human-readable farmer name without ever using name for matching
    let farmerName = '';
    if (rawFarmerName && !isValidHouseholdId(rawFarmerName)) {
      farmerName = rawFarmerName;
    } else if (irriInfo?.farmerName) {
      farmerName = irriInfo.farmerName;
    } else if (benInfo?.name) {
      farmerName = benInfo.name;
    } else {
      const entityLabel = normText(sub.meta?.entity?.label);
      const firstPart = entityLabel.split('-')[0]?.trim() || '';
      farmerName = firstPart && !isValidHouseholdId(firstPart) ? firstPart : householdId ? `Farmer (${householdId})` : 'Unnamed Farmer';
    }

    if (householdId && farmerName && !farmerName.startsWith('Farmer (')) {
      regNameByHhId.set(householdId, { name: farmerName, spouse });
    }

    const fyInfo = deriveFinancialYear(
      p.year_only || p.year,
      p.date || p.sowing_date,
      sys.submissionDate
    );
    if (fyInfo.yearDerived) dqFlags.push('YEAR_DERIVED');

    const season = normalizeSeason(p.season);
    if (season === 'Unknown') dqFlags.push('MISSING_SEASON');

    const area = parseSafeNumber(p.area_);
    if (area <= 0) dqFlags.push('ZERO_OR_MISSING_AREA');

    const mainCrop = normalizeCropName(p.main_crop, p.main_crop_others);
    const interCrops = parseInterCrops(p.inter_crops);
    const gps = parseOdkGeoJsonCoords(p.plot_gps);
    if (gps.invalidGps) dqFlags.push('INVALID_GPS');

    // Duplicate detection on verified HH ID + Financial Year + Season
    let isDuplicate = false;
    let duplicateOfSubmissionId: string | null = null;
    if (householdId) {
      const dedupKey = `${householdId}::${fyInfo.financialYear}::${season}`;
      if (regSeenDedupKeys.has(dedupKey)) {
        isDuplicate = true;
        duplicateOfSubmissionId = regSeenDedupKeys.get(dedupKey)!;
        dqFlags.push('DUPLICATE_SEASONAL_REGISTRATION');
      } else {
        regSeenDedupKeys.set(dedupKey, submissionId);
      }
    }

    let matchingStatus: MatchingStatus;
    let reviewRemarks = '';
    if (!householdId) {
      matchingStatus = 'Needs Review';
      reviewRemarks =
        'No valid 13-digit household ID in plot_reg.farmer_Id or plot_reg.farmer_name. Name-only auto-matching is disabled.';
    } else if (isDuplicate) {
      matchingStatus = 'Duplicate';
      reviewRemarks = `Duplicate seasonal NF-Register entry for ${householdId} in ${fyInfo.financialYear} ${season} (first: ${duplicateOfSubmissionId}).`;
    } else if (irriInfo && irriInfo.verificationStatus === 'Verified') {
      matchingStatus = 'Verified';
    } else if (irriInfo || benInfo) {
      matchingStatus = 'Matched';
    } else {
      matchingStatus = 'Matched'; // Valid 13-digit HH ID in Bhamini NF-Register (non-WC or new farmer)
    }

    return {
      submissionId,
      odkInstanceId: normText(sub.meta?.instanceID || submissionId),
      registrationDate: formatDateYmd(p.date || sys.submissionDate),
      submissionDate: normText(sys.submissionDate),
      submitterName: normText(sys.submitterName),
      formVersion: normText(sys.formVersion),
      block: 'Bhamini',
      cluster,
      gp,
      village,
      householdId,
      rawFarmerId,
      rawFarmerName,
      householdIdSource,
      farmerName,
      fatherOrSpouseName: spouse,
      rawYear: fyInfo.rawYear,
      calendarYear: fyInfo.calendarYear,
      financialYear: fyInfo.financialYear,
      yearDerived: fyInfo.yearDerived,
      season,
      cropCycle: normText(p.crop_cycle) || (householdId ? `${householdId}-${fyInfo.calendarYear}-${season}` : ''),
      registeredAreaAcres: Number(area.toFixed(2)),
      cropType: normText(p.crop_type) || 'Unspecified',
      mainCrop,
      interCrops,
      sowingDate: formatDateYmd(p.sowing_date),
      irrigationSource: irriInfo ? 'Water Collective' : 'Other / Rainfed',
      latitude: gps.lat,
      longitude: gps.lng,
      altitude: gps.alt,
      gpsAccuracy: gps.accuracy,
      irrigationSiteCode: irriInfo?.siteCode || '',
      irrigationSiteName: irriInfo?.siteName || '',
      siteVerificationStatus: irriInfo ? irriInfo.verificationStatus : 'Not Assigned',
      isWaterCollectiveFarmer: Boolean(irriInfo),
      matchingStatus,
      activitySubmissionStatus: !householdId ? 'Needs Review' : isDuplicate ? 'Duplicate' : 'Activity Pending',
      linkedActivityCount: 0,
      isDuplicate,
      duplicateOfSubmissionId,
      dataQualityFlags: dqFlags,
      reviewRemarks,
    };
  });

  // Keep ONLY Water Collective beneficiary crop registrations (from IRRIGATION_DATA_URL)
  const registrations: NormalizedRegistration[] = allBhaminiRegistrations.filter(
    (r) => r.isWaterCollectiveFarmer
  );
  const excludedNfRegisterNonWaterCollective =
    allBhaminiRegistrations.length - registrations.length;
  // Potential missing-HH-ID submissions inside Water Collective villages (routed ONLY to Matching Review, never KPIs)
  const wcVillageMissingHhRegs: NormalizedRegistration[] = allBhaminiRegistrations.filter(
    (r) => !r.householdId && wcVillageKeys.has(normKey(r.village))
  );

  // Index verified Water Collective registrations by (householdId + FY + season) for activity matching
  const regByHhFySeason = new Map<string, NormalizedRegistration>();
  const regByHhIds = new Set<string>();
  registrations.forEach((reg) => {
    if (reg.householdId && !reg.isDuplicate) {
      regByHhIds.add(reg.householdId);
      const k = `${reg.householdId}::${reg.financialYear}::${reg.season}`;
      if (!regByHhFySeason.has(k)) regByHhFySeason.set(k, reg);
    }
  });

  // Build unambiguous ODK Entity ID -> Household ID map ONLY from verified 13-digit HH ID rows in NF- Activities
  const entityToHhCandidates = new Map<string, Set<string>>();
  const bhaminiActRaw = odk.nfActRaw.filter((s) => isBhaminiBlock(s?.Primary_details?.block));
  const excludedNfActivitiesNonBhamini = odk.nfActRaw.length - bhaminiActRaw.length;

  bhaminiActRaw.forEach((sub) => {
    const pd = sub.Primary_details || {};
    const ent = normText(pd.farmer_select);
    const fn = normText(pd.farmer_name);
    if (ent && isValidHouseholdId(fn)) {
      if (!entityToHhCandidates.has(ent)) entityToHhCandidates.set(ent, new Set());
      entityToHhCandidates.get(ent)!.add(fn);
    }
  });

  const verifiedEntityToHh = new Map<string, string>();
  entityToHhCandidates.forEach((hhSet, entId) => {
    if (hhSet.size === 1) {
      verifiedEntityToHh.set(entId, Array.from(hhSet)[0]);
    }
  });

  // 5. Normalize NF- Activities (STRICTLY BHAMINI + WATER COLLECTIVE BENEFICIARIES ONLY! Preserve repeat groups!)
  const allBhaminiActivities: NormalizedActivity[] = bhaminiActRaw.map((sub) => {
    const pd = sub.Primary_details || {};
    const sys = sub.__system || {};
    const submissionId = normText(sub.__id || sub.meta?.instanceID);
    const rawFarmerNameField = normText(pd.farmer_name);
    const odkEntityId = normText(pd.farmer_select);
    const gp = normText(pd.gp);
    const village = normText(pd.village);
    const cluster = resolveClusterForLocation(village, gp);

    const dqFlags: string[] = [];
    let householdId = '';
    let matchingMethod = 'Unmatched';
    let reviewRemarks = '';

    // Priority 1: Exact verified 13-digit HH ID
    if (isValidHouseholdId(rawFarmerNameField)) {
      householdId = rawFarmerNameField;
      matchingMethod = 'Exact 13-digit Household ID';
    } else if (isScientificNotationId(rawFarmerNameField)) {
      // Scientific notation corruption (e.g. 1.17021E+12) — NEVER guess, route to Needs Review!
      dqFlags.push('SCIENTIFIC_NOTATION_HH_ID');
      reviewRemarks = `Corrupted scientific-notation household ID ("${rawFarmerNameField}"). Must be verified manually against the master spreadsheet.`;
    } else if (odkEntityId && verifiedEntityToHh.has(odkEntityId)) {
      // Priority 2: Previously verified unambiguous ODK Entity ID relationship
      householdId = verifiedEntityToHh.get(odkEntityId)!;
      matchingMethod = 'Verified ODK Entity ID';
      dqFlags.push('RESOLVED_VIA_ENTITY_ID');
    } else if (rawFarmerNameField) {
      // Plain text name — NEVER match by name alone!
      dqFlags.push('PLAIN_TEXT_NAME_NO_HH_ID');
      reviewRemarks = `Plain-text farmer name ("${rawFarmerNameField}") without a verified 13-digit household ID. Name-only matching is prohibited.`;
    } else {
      dqFlags.push('MISSING_VALID_HH_ID');
      reviewRemarks = 'Missing household ID in NF- Activities submission.';
    }

    const fyInfo = deriveFinancialYear(
      pd.year || pd.text_year,
      pd.date,
      sys.submissionDate
    );
    if (fyInfo.yearDerived) {
      dqFlags.push('MISSING_YEAR_DERIVED');
    }

    const season = normalizeSeason(pd.season || pd.data_season);
    if (season === 'Unknown') dqFlags.push('MISSING_SEASON');

    const area = parseSafeNumber(pd.area);
    const cropActivity = normText(sub.crop_activity || pd.crop_activity) || 'unspecified';
    const cropStage = normText(sub.crop_stage || pd.crop_stage);
    const isNoCultivation =
      cropActivity.toLowerCase().includes('no_cultivation') ||
      cropActivity.toLowerCase().includes('no cultivation') ||
      cropStage.toLowerCase().includes('no_cultivation') ||
      cropStage.toLowerCase().includes('no cultivation');
    const noCultivationReason = isNoCultivation
      ? normText(sub.no_cultivation_reason || pd.no_cultivation_reason || cropStage || 'Recorded in ODK')
      : '';

    // Preserve harvesting[] repeat group independently
    const rawHarvesting = Array.isArray(sub.harvesting) ? sub.harvesting : [];
    const harvestRecords: HarvestRepeatItem[] = rawHarvesting.map((h: any, idx: number) => ({
      repeatId: normText(h?.__id || `h_${idx}`),
      cropType: normText(h?.crop_type),
      cropHarvested: normText(h?.crop_harvested),
      dateHarvest: formatDateYmd(h?.date_harvest),
      yieldQntl: parseSafeNumber(h?.yield_Qntl),
    }));
    const totalHarvestYieldQntl = Number(
      harvestRecords.reduce((sum, h) => sum + h.yieldQntl, 0).toFixed(2)
    );

    // Preserve application_bio_input[] repeat group independently
    const rawBio = Array.isArray(sub.application_bio_input) ? sub.application_bio_input : [];
    const bioInputRecords: BioInputRepeatItem[] = rawBio.map((b: any, idx: number) => {
      const qtyKey = Object.keys(b || {}).find((k) => k.toLowerCase().includes('quantity'));
      return {
        repeatId: normText(b?.__id || `b_${idx}`),
        inputsApplied: normText(b?.inputs_applied),
        applicationDate: formatDateYmd(b?.application_date_bio_input),
        quantity: qtyKey ? parseSafeNumber(b[qtyKey]) : null,
        source: normText(b?.bioinputs_source),
      };
    });

    const gps = parseOdkGeoJsonCoords(sub.gps?.location);
    if (gps.invalidGps) dqFlags.push('INVALID_GPS');

    const irriInfo = householdId ? irriByHhId.get(householdId) : undefined;
    const regNameInfo = householdId ? regNameByHhId.get(householdId) : undefined;
    const benInfo = householdId ? benMasterByHhId.get(householdId) : undefined;

    const farmerName =
      irriInfo?.farmerName ||
      regNameInfo?.name ||
      benInfo?.name ||
      (!isValidHouseholdId(rawFarmerNameField) && !isScientificNotationId(rawFarmerNameField) && rawFarmerNameField
        ? rawFarmerNameField
        : householdId
          ? `Farmer (${householdId})`
          : 'Unidentified Farmer');

    const mainCrop = normalizeCropName(
      pd.main_crop || harvestRecords[0]?.cropHarvested,
      pd.other_cropmodel
    );
    const interCrops = parseInterCrops(pd.inter_crops);

    // Match to NF- Register using verified household ID + Financial Year + Season
    let matchedReg: NormalizedRegistration | undefined;
    if (householdId) {
      const exactKey = `${householdId}::${fyInfo.financialYear}::${season}`;
      matchedReg = regByHhFySeason.get(exactKey);
    }

    let matchingStatus: MatchingStatus;
    if (!householdId) {
      matchingStatus = 'Needs Review';
    } else if (matchedReg) {
      matchingStatus = irriInfo?.verificationStatus === 'Verified' ? 'Verified' : 'Matched';
    } else if (regByHhIds.has(householdId) || irriInfo) {
      matchingStatus = 'Matched';
      if (fyInfo.yearDerived) {
        reviewRemarks =
          reviewRemarks ||
          'Household ID exists in NF-Register, but Year was missing in NF-Activities and derived from date; seasonal link needs verification.';
      }
    } else {
      matchingStatus = 'Unmatched';
      dqFlags.push('NO_MATCHING_NF_REGISTER');
      reviewRemarks =
        reviewRemarks ||
        `Verified HH ID ${householdId} has no matching Bhamini NF-Register submission.`;
    }

    const dataQualityStatus: 'Valid' | 'Warning' | 'Needs Review' =
      matchingStatus === 'Needs Review' ||
      dqFlags.includes('SCIENTIFIC_NOTATION_HH_ID') ||
      dqFlags.includes('PLAIN_TEXT_NAME_NO_HH_ID') ||
      dqFlags.includes('MISSING_VALID_HH_ID')
        ? 'Needs Review'
        : dqFlags.length > 0
          ? 'Warning'
          : 'Valid';

    return {
      submissionId,
      odkInstanceId: normText(sub.meta?.instanceID || submissionId),
      odkEntityId,
      activityDate: formatDateYmd(pd.date || sys.submissionDate),
      submissionDate: normText(sys.submissionDate),
      submitterName: normText(sys.submitterName),
      formVersion: normText(sys.formVersion),
      block: 'Bhamini',
      cluster,
      gp,
      village,
      householdId,
      rawFarmerNameField,
      farmerName,
      fatherOrSpouseName: normText(pd.father_or_spouse_name),
      rawYear: fyInfo.rawYear,
      calendarYear: fyInfo.calendarYear,
      financialYear: fyInfo.financialYear,
      yearDerived: fyInfo.yearDerived,
      season,
      mainCrop,
      interCrops,
      cropType: normText(pd.crop_type),
      cropModel: normText(pd.crop_model),
      cultivatedAreaAcres: Number(area.toFixed(2)),
      cropActivity,
      cropStage,
      sowingDate: formatDateYmd(pd.sowing_date),
      isNoCultivation,
      noCultivationReason,
      harvestRecords,
      totalHarvestYieldQntl,
      bioInputRecords,
      pestsDiseasesObserved: normText(sub.diseases_pests?.pests_diseases_observed),
      pestManagementInputs: normText(sub.diseases_pests?.inputs_applied_disease_management),
      cceDate: formatDateYmd(sub.cce?.date_cce),
      cceYieldKgs: sub.cce?.sqmtr_5_5_kgs != null ? parseSafeNumber(sub.cce.sqmtr_5_5_kgs) : null,
      latitude: gps.lat,
      longitude: gps.lng,
      gpsAccuracy: gps.accuracy,
      irrigationSiteCode: irriInfo?.siteCode || '',
      irrigationSiteName: irriInfo?.siteName || '',
      isWaterCollectiveFarmer: Boolean(irriInfo),
      matchedRegistrationId: matchedReg?.submissionId ?? null,
      matchingStatus,
      matchingMethod,
      dataQualityFlags: dqFlags,
      dataQualityStatus,
      reviewRemarks,
    };
  });

  // Keep ONLY Water Collective beneficiary crop activity submissions
  const activities: NormalizedActivity[] = allBhaminiActivities.filter(
    (a) => a.isWaterCollectiveFarmer
  );
  const excludedNfActivitiesNonWaterCollective =
    allBhaminiActivities.length - activities.length;
  // Potential missing/corrupt-HH-ID activity rows inside Water Collective villages (routed ONLY to Matching Review)
  const wcVillageMissingHhActs: NormalizedActivity[] = allBhaminiActivities.filter(
    (a) => !a.householdId && wcVillageKeys.has(normKey(a.village))
  );

  // 6. Link Water Collective Activities back to Seasonal Registrations to compute exact ActivitySubmissionStatus
  const activitiesByHhFySeason = new Map<string, NormalizedActivity[]>();
  activities.forEach((act) => {
    if (!act.householdId) return;
    const key = `${act.householdId}::${act.financialYear}::${act.season}`;
    if (!activitiesByHhFySeason.has(key)) activitiesByHhFySeason.set(key, []);
    activitiesByHhFySeason.get(key)!.push(act);
  });

  registrations.forEach((reg) => {
    if (!reg.householdId) {
      reg.activitySubmissionStatus = 'Needs Review';
      return;
    }
    if (reg.isDuplicate) {
      reg.activitySubmissionStatus = 'Duplicate';
      return;
    }
    const key = `${reg.householdId}::${reg.financialYear}::${reg.season}`;
    const linked = activitiesByHhFySeason.get(key) || [];
    reg.linkedActivityCount = linked.length;

    if (linked.length > 0) {
      const hasUncertainYear = reg.yearDerived || linked.every((a) => a.yearDerived);
      const onlyNoCultivation = linked.every((a) => a.isNoCultivation);
      if (onlyNoCultivation) {
        reg.activitySubmissionStatus = 'No Cultivation';
      } else if (hasUncertainYear && reg.yearDerived) {
        reg.activitySubmissionStatus = 'Needs Review';
      } else {
        reg.activitySubmissionStatus = 'Activity Submitted';
      }
    } else if (reg.yearDerived) {
      reg.activitySubmissionStatus = 'Needs Review';
    } else {
      reg.activitySubmissionStatus = 'Activity Pending';
    }
  });

  // 7. Build Permanent Farmer Directory (Distinct Verified Household IDs across Bhamini!)
  const farmerAcc = new Map<
    string,
    {
      householdId: string;
      beneficiaryId: string;
      farmerName: string;
      fatherOrSpouseName: string;
      phoneNumber?: string;
      cluster: string;
      gp: string;
      village: string;
      irrigationSiteCode: string;
      irrigationSiteName: string;
      siteVerificationStatus: VerificationStatus | 'Not Assigned';
      isWaterCollectiveFarmer: boolean;
      physicalIrrigatedAreaAcres: number;
      seasonsRegistered: Set<string>;
      financialYears: Set<string>;
      registrationCount: number;
      activitySubmissionCount: number;
      latestCrop: string;
      latestRegDate: string;
      latestActivityStatus: ActivitySubmissionStatus;
      matchingStatus: MatchingStatus;
      latitude: number | null;
      longitude: number | null;
    }
  >();

  // Seed with Irrigation Master Sheet verified HH IDs
  irriByHhId.forEach((info, hhId) => {
    farmerAcc.set(hhId, {
      householdId: hhId,
      beneficiaryId: info.beneficiaryId,
      farmerName: info.farmerName,
      fatherOrSpouseName: '',
      phoneNumber: info.phoneNumber,
      cluster: info.cluster,
      gp: info.gp,
      village: info.village,
      irrigationSiteCode: info.siteCode,
      irrigationSiteName: info.siteName,
      siteVerificationStatus: info.verificationStatus,
      isWaterCollectiveFarmer: true,
      physicalIrrigatedAreaAcres: info.physicalIrrigatedAreaAcres,
      seasonsRegistered: new Set<string>(),
      financialYears: new Set<string>(),
      registrationCount: 0,
      activitySubmissionCount: 0,
      latestCrop: '',
      latestRegDate: '',
      latestActivityStatus: 'Needs Review', // Not registered in NF Register yet -> NEVER classify as Activity Pending!
      matchingStatus: info.verificationStatus === 'Verified' ? 'Verified' : 'Matched',
      latitude: null,
      longitude: null,
    });
  });

  // Enrich ONLY Water Collective farmers with their non-duplicate NF- Register crop details
  registrations.forEach((reg) => {
    if (!reg.householdId || reg.isDuplicate) return;
    const f = farmerAcc.get(reg.householdId);
    if (!f) return;
    f.registrationCount++;
    f.seasonsRegistered.add(`${reg.financialYear} ${reg.season}`);
    f.financialYears.add(reg.financialYear);
    if (!f.fatherOrSpouseName && reg.fatherOrSpouseName) f.fatherOrSpouseName = reg.fatherOrSpouseName;
    if (f.latitude === null && reg.latitude !== null) {
      f.latitude = reg.latitude;
      f.longitude = reg.longitude;
    }
    if (!f.latestRegDate || reg.registrationDate >= f.latestRegDate) {
      f.latestRegDate = reg.registrationDate;
      f.latestCrop = reg.mainCrop;
      f.latestActivityStatus = reg.activitySubmissionStatus;
    }
  });

  // Count activity submissions per verified HH ID
  activities.forEach((act) => {
    if (!act.householdId) return;
    const f = farmerAcc.get(act.householdId);
    if (f) {
      f.activitySubmissionCount++;
      if (f.latitude === null && act.latitude !== null) {
        f.latitude = act.latitude;
        f.longitude = act.longitude;
      }
    }
  });

  const farmers: PermanentFarmerRecord[] = Array.from(farmerAcc.values())
    .map((f) => ({
      householdId: f.householdId,
      beneficiaryId: f.beneficiaryId,
      farmerName: f.farmerName,
      fatherOrSpouseName: f.fatherOrSpouseName,
      phoneNumber: f.phoneNumber,
      cluster: f.cluster,
      gp: f.gp,
      village: f.village,
      irrigationSiteCode: f.irrigationSiteCode,
      irrigationSiteName: f.irrigationSiteName,
      siteVerificationStatus: f.siteVerificationStatus,
      isWaterCollectiveFarmer: f.isWaterCollectiveFarmer,
      physicalIrrigatedAreaAcres: Number(f.physicalIrrigatedAreaAcres.toFixed(2)),
      seasonsRegistered: Array.from(f.seasonsRegistered).sort(),
      financialYears: Array.from(f.financialYears).sort(),
      registrationCount: f.registrationCount,
      activitySubmissionCount: f.activitySubmissionCount,
      latestCrop: f.latestCrop || '—',
      latestActivityStatus: f.registrationCount > 0 ? f.latestActivityStatus : 'No Cultivation',
      matchingStatus: f.matchingStatus,
      latitude: f.latitude,
      longitude: f.longitude,
    }))
    .sort((a, b) => a.farmerName.localeCompare(b.farmerName));

  // 8. Build Farmer Matching Review Queue (Never auto-assigned by name!)
  const farmersByVillageNorm = new Map<string, PermanentFarmerRecord[]>();
  farmers.forEach((f) => {
    const k = normKey(f.village);
    if (!farmersByVillageNorm.has(k)) farmersByVillageNorm.set(k, []);
    farmersByVillageNorm.get(k)!.push(f);
  });

  const findSuggestions = (village: string, rawName: string, rawHh: string) => {
    const villagePool = farmersByVillageNorm.get(normKey(village)) || [];
    const nameTokens = normText(rawName)
      .toLowerCase()
      .split(/\s+/)
      .filter((t) => t.length >= 3);
    const prefix = isScientificNotationId(rawHh)
      ? rawHh.replace(/\./g, '').slice(0, 6)
      : '';

    const scored: Array<{ householdId: string; farmerName: string; village: string; reason: string; score: number }> = [];
    villagePool.forEach((cand) => {
      if (prefix && cand.householdId.startsWith(prefix)) {
        scored.push({
          householdId: cand.householdId,
          farmerName: cand.farmerName,
          village: cand.village,
          reason: `Same village + matching HH ID prefix (${prefix}...)`,
          score: 3,
        });
        return;
      }
      if (nameTokens.length > 0) {
        const lowerCand = cand.farmerName.toLowerCase();
        const hit = nameTokens.some((tok) => lowerCand.includes(tok));
        if (hit) {
          scored.push({
            householdId: cand.householdId,
            farmerName: cand.farmerName,
            village: cand.village,
            reason: 'Same village + similar name (manual verification required)',
            score: 1,
          });
        }
      }
    });
    return scored
      .sort((a, b) => b.score - a.score)
      .slice(0, 3)
      .map(({ householdId, farmerName, village: v, reason }) => ({
        householdId,
        farmerName,
        village: v,
        reason,
      }));
  };

  const matchingReview: MatchingReviewRecord[] = [];
  const reviewRegPool = [...registrations, ...wcVillageMissingHhRegs];
  reviewRegPool.forEach((reg) => {
    if (reg.matchingStatus === 'Needs Review' || reg.matchingStatus === 'Duplicate') {
      matchingReview.push({
        submissionId: reg.submissionId,
        sourceForm: 'NF- Register',
        householdId: reg.householdId || reg.rawFarmerId || '—',
        farmerName: reg.farmerName,
        fatherOrSpouseName: reg.fatherOrSpouseName,
        cluster: reg.cluster,
        gp: reg.gp,
        village: reg.village,
        financialYear: reg.financialYear,
        season: reg.season,
        matchingStatus: reg.matchingStatus,
        issueType: reg.isDuplicate ? 'Duplicate Registration' : 'Missing Valid 13-Digit HH ID (WC Village)',
        reviewRemarks: reg.reviewRemarks,
        suggestedMatches: reg.isDuplicate
          ? []
          : findSuggestions(reg.village, reg.farmerName, reg.rawFarmerId),
      });
    }
  });

  const reviewActPool = [...activities, ...wcVillageMissingHhActs];
  reviewActPool.forEach((act) => {
    if (act.matchingStatus === 'Needs Review' || act.matchingStatus === 'Unmatched') {
      const issueType = act.dataQualityFlags.includes('SCIENTIFIC_NOTATION_HH_ID')
        ? 'Scientific Notation HH ID (WC Village)'
        : act.dataQualityFlags.includes('PLAIN_TEXT_NAME_NO_HH_ID')
          ? 'Plain-Text Name (No HH ID · WC Village)'
          : act.matchingStatus === 'Unmatched'
            ? 'No Matching NF-Register Record'
            : 'Missing Valid HH ID (WC Village)';
      matchingReview.push({
        submissionId: act.submissionId,
        sourceForm: 'NF- Activities',
        householdId: act.householdId || act.rawFarmerNameField || '—',
        farmerName: act.farmerName,
        fatherOrSpouseName: act.fatherOrSpouseName,
        cluster: act.cluster,
        gp: act.gp,
        village: act.village,
        financialYear: act.financialYear,
        season: act.season,
        matchingStatus: act.matchingStatus,
        issueType,
        reviewRemarks: act.reviewRemarks,
        suggestedMatches: findSuggestions(act.village, act.farmerName, act.rawFarmerNameField),
      });
    }
  });

  const writeStatus = getWriteConfigStatus();
  const uniqueIrriHh = new Set(
    irrigationMasterRows.map((r) => r.householdId).filter((id) => isValidHouseholdId(id))
  );
  const uniqueIrriBenIds = new Set(
    irrigationMasterRows.map((r) => r.beneficiaryId).filter(Boolean)
  );

  return {
    metadata: {
      blockScope: 'Bhamini',
      farmerScope: 'Water Collective Beneficiaries Only',
      odkBaseUrl,
      odkProjectId: projectId,
      nfRegisterFormId: NF_REGISTER_FORM_ID,
      nfActivitiesFormId: NF_ACTIVITIES_FORM_ID,
      spreadsheetUrl: IRRIGATION_DATA_URL,
      villagesUrl: VILLAGES_DATA_URL,
      lastOdkRefreshAt: odk.refreshedAt,
      lastSheetRefreshAt: sheets.refreshedAt,
      fetchedAtMs: Date.now(),
      writeEnabled: writeStatus.writeEnabled,
      writeModeReason: writeStatus.writeModeReason,
      totalNfRegisterRaw: odk.nfRegRaw.length,
      totalNfRegisterBhamini: registrations.length,
      excludedNfRegisterNonBhamini,
      excludedNfRegisterNonWaterCollective,
      totalNfActivitiesRaw: odk.nfActRaw.length,
      totalNfActivitiesBhamini: activities.length,
      excludedNfActivitiesNonBhamini,
      excludedNfActivitiesNonWaterCollective,
      irrigationSheetRows: irrigationMasterRows.length,
      irrigationUniqueBeneficiaries: uniqueIrriBenIds.size || uniqueIrriHh.size,
      irrigationUniqueHouseholds: uniqueIrriHh.size,
      villagesMasterCount: villages.length,
      errors,
    },
    sites,
    irrigationMasterRows,
    farmers,
    registrations,
    activities,
    matchingReview,
    villages,
  };
}

export async function getWaterCollectiveSnapshot(
  deps: OdkFetcherDeps,
  forceRefresh = false
): Promise<WaterCollectiveSnapshot> {
  if (
    !forceRefresh &&
    cachedSnapshot &&
    Date.now() - cachedSnapshot.metadata.fetchedAtMs < CACHE_TTL_MS
  ) {
    return cachedSnapshot;
  }

  if (!inFlightLoad || forceRefresh) {
    inFlightLoad = buildWaterCollectiveSnapshot(deps)
      .then((snap) => {
        cachedSnapshot = snap;
        inFlightLoad = null;
        return snap;
      })
      .catch((err) => {
        inFlightLoad = null;
        throw err;
      });
  }

  return inFlightLoad;
}

export function invalidateWaterCollectiveCache() {
  cachedSnapshot = null;
}

function matchesFilter(value: string, filterVal?: string): boolean {
  if (!filterVal || filterVal === 'ALL' || filterVal === 'All') return true;
  return normKey(value) === normKey(filterVal);
}

export function filterSnapshotAndComputeDashboard(
  snap: WaterCollectiveSnapshot,
  filters: WaterCollectiveFilters,
  includeSensitive: boolean
) {
  const filteredSites = snap.sites.filter(
    (s) =>
      matchesFilter(s.cluster, filters.cluster) &&
      (!filters.gp ||
        filters.gp === 'ALL' ||
        matchesFilter(s.gp, filters.gp) ||
        s.gpsServed.some((g) => matchesFilter(g, filters.gp))) &&
      (!filters.village ||
        filters.village === 'ALL' ||
        matchesFilter(s.village, filters.village) ||
        s.villagesServed.some((v) => matchesFilter(v, filters.village))) &&
      matchesFilter(s.siteCode, filters.siteCode)
  );

  const filteredRegs = snap.registrations.filter((r) => {
    if (!matchesFilter(r.financialYear, filters.fy)) return false;
    if (!matchesFilter(r.season, filters.season)) return false;
    if (!matchesFilter(r.cluster, filters.cluster)) return false;
    if (!matchesFilter(r.gp, filters.gp)) return false;
    if (!matchesFilter(r.village, filters.village)) return false;
    if (filters.siteCode && filters.siteCode !== 'ALL' && !matchesFilter(r.irrigationSiteCode, filters.siteCode)) {
      return false;
    }
    if (filters.crop && filters.crop !== 'ALL' && !matchesFilter(r.mainCrop, filters.crop)) {
      return false;
    }
    return true;
  });

  const filteredActs = snap.activities.filter((a) => {
    if (!matchesFilter(a.financialYear, filters.fy)) return false;
    if (!matchesFilter(a.season, filters.season)) return false;
    if (!matchesFilter(a.cluster, filters.cluster)) return false;
    if (!matchesFilter(a.gp, filters.gp)) return false;
    if (!matchesFilter(a.village, filters.village)) return false;
    if (filters.siteCode && filters.siteCode !== 'ALL' && !matchesFilter(a.irrigationSiteCode, filters.siteCode)) {
      return false;
    }
    if (filters.crop && filters.crop !== 'ALL' && !matchesFilter(a.mainCrop, filters.crop)) {
      return false;
    }
    return true;
  });

  // Filter Irrigation Master Sheet rows by location/site to count Total Irrigation Farmers strictly by unique Beneficiary ID
  const filteredMasterRows = snap.irrigationMasterRows.filter(
    (m) =>
      matchesFilter(m.cluster, filters.cluster) &&
      matchesFilter(m.gp, filters.gp) &&
      matchesFilter(m.village, filters.village) &&
      matchesFilter(m.siteCode, filters.siteCode)
  );
  const totalIrrigationBeneficiaryIds = new Set(
    filteredMasterRows.map((m) => m.beneficiaryId || m.householdId).filter(Boolean)
  );

  // Distinct seasonal registered farmers (NF- Register = Cultivated)
  const seasonalRegisteredFarmerIds = new Set<string>();
  const farmersWithActivityIds = new Set<string>();
  const nonDupRegs = filteredRegs.filter((r) => !r.isDuplicate);

  nonDupRegs.forEach((r) => {
    if (r.householdId) seasonalRegisteredFarmerIds.add(r.householdId);
  });
  filteredActs.forEach((a) => {
    if (a.householdId) farmersWithActivityIds.add(a.householdId);
  });

  // Cultivated Area = NF-Register non-duplicate area (NF Registered means cultivated)
  const registeredAreaAcres = Number(
    nonDupRegs.reduce((sum, r) => sum + r.registeredAreaAcres, 0).toFixed(2)
  );

  // 3 & 4. Water Collective vs Other Sources irrigated seasonal area (based on NF Register seasonal registrations)
  let waterCollectiveIrrigatedAreaAcres = 0;
  let otherSourcesIrrigatedAreaAcres = 0;
  nonDupRegs.forEach((r) => {
    if (r.isWaterCollectiveFarmer) {
      waterCollectiveIrrigatedAreaAcres += r.registeredAreaAcres;
    } else {
      otherSourcesIrrigatedAreaAcres += r.registeredAreaAcres;
    }
  });
  waterCollectiveIrrigatedAreaAcres = Number(waterCollectiveIrrigatedAreaAcres.toFixed(2));
  otherSourcesIrrigatedAreaAcres = Number(otherSourcesIrrigatedAreaAcres.toFixed(2));

  // 5. Physical irrigated extent strictly from Irrigation Master Sheet (filtered sites)
  const physicalIrrigatedExtentAcres = Number(
    filteredSites.reduce((sum, s) => sum + s.physicalIrrigatedAreaAcres, 0).toFixed(2)
  );

  // Activity submission completion KPIs (based strictly on eligible non-duplicate NF Register seasonal registrations with verified HH ID)
  const eligibleRegs = nonDupRegs.filter((r) => Boolean(r.householdId));
  const activitySubmittedCount = eligibleRegs.filter((r) => r.activitySubmissionStatus === 'Activity Submitted').length;
  const activityPendingCount = eligibleRegs.filter((r) => r.activitySubmissionStatus === 'Activity Pending').length;
  const noCultivationCount = eligibleRegs.filter((r) => r.activitySubmissionStatus === 'No Cultivation').length;
  const regNeedsReviewCount = filteredRegs.filter((r) => r.matchingStatus === 'Needs Review').length;
  const regDuplicateCount = filteredRegs.filter((r) => r.isDuplicate).length;
  const activityCompletionPct =
    eligibleRegs.length > 0 ? Number(((activitySubmittedCount / eligibleRegs.length) * 100).toFixed(1)) : 0;

  // MIS Operational Counts
  const unmatchedCount =
    filteredRegs.filter((r) => r.matchingStatus === 'Unmatched' || r.matchingStatus === 'Needs Review').length +
    filteredActs.filter((a) => a.matchingStatus === 'Unmatched' || a.matchingStatus === 'Needs Review').length;
  const missingYearCount =
    filteredRegs.filter((r) => r.yearDerived).length + filteredActs.filter((a) => a.yearDerived).length;
  const invalidHhIdCount =
    filteredRegs.filter((r) => r.dataQualityFlags.includes('MISSING_VALID_HH_ID')).length +
    filteredActs.filter(
      (a) =>
        a.dataQualityFlags.includes('SCIENTIFIC_NOTATION_HH_ID') ||
        a.dataQualityFlags.includes('PLAIN_TEXT_NAME_NO_HH_ID') ||
        a.dataQualityFlags.includes('MISSING_VALID_HH_ID')
    ).length;

  // --- 7 Charts for Management Impact Dashboard ---

  // Chart 1: Cluster-wise farmer coverage (distinct verified HH IDs + WC farmers)
  const clusterMap = new Map<string, { cluster: string; farmers: Set<string>; wcFarmers: Set<string>; registrations: number; area: number }>();
  nonDupRegs.forEach((r) => {
    const c = r.cluster || 'Unassigned';
    if (!clusterMap.has(c)) {
      clusterMap.set(c, { cluster: c, farmers: new Set(), wcFarmers: new Set(), registrations: 0, area: 0 });
    }
    const entry = clusterMap.get(c)!;
    if (r.householdId) {
      entry.farmers.add(r.householdId);
      if (r.isWaterCollectiveFarmer) entry.wcFarmers.add(r.householdId);
    }
    entry.registrations++;
    entry.area += r.registeredAreaAcres;
  });
  filteredSites.forEach((s) => {
    const c = s.cluster || 'Unassigned';
    if (!clusterMap.has(c)) {
      clusterMap.set(c, { cluster: c, farmers: new Set(), wcFarmers: new Set(), registrations: 0, area: 0 });
    }
    const entry = clusterMap.get(c)!;
    s.householdIds.forEach((id) => {
      entry.wcFarmers.add(id);
      if ((!filters.fy || filters.fy === 'ALL') && (!filters.season || filters.season === 'ALL')) {
        entry.farmers.add(id);
      }
    });
  });
  const clusterCoverageChart = Array.from(clusterMap.values())
    .map((c) => ({
      cluster: c.cluster,
      uniqueFarmers: c.farmers.size,
      waterCollectiveFarmers: c.wcFarmers.size,
      registrations: c.registrations,
      registeredAreaAcres: Number(c.area.toFixed(2)),
    }))
    .sort((a, b) => b.uniqueFarmers - a.uniqueFarmers);

  // Chart 2: Village-wise irrigation coverage (Top 12 villages)
  const villageMap = new Map<
    string,
    { village: string; cluster: string; gp: string; farmers: Set<string>; registeredArea: number; physicalExtent: number }
  >();
  nonDupRegs.forEach((r) => {
    const v = r.village || 'Unknown';
    if (!villageMap.has(v)) {
      villageMap.set(v, { village: v, cluster: r.cluster, gp: r.gp, farmers: new Set(), registeredArea: 0, physicalExtent: 0 });
    }
    const entry = villageMap.get(v)!;
    if (r.householdId) entry.farmers.add(r.householdId);
    entry.registeredArea += r.registeredAreaAcres;
  });
  filteredSites.forEach((s) => {
    const v = s.village || 'Unknown';
    if (!villageMap.has(v)) {
      villageMap.set(v, { village: v, cluster: s.cluster, gp: s.gp, farmers: new Set(), registeredArea: 0, physicalExtent: 0 });
    }
    const entry = villageMap.get(v)!;
    entry.physicalExtent += s.physicalIrrigatedAreaAcres;
  });
  const villageCoverageChart = Array.from(villageMap.values())
    .map((v) => ({
      village: v.village,
      cluster: v.cluster,
      gp: v.gp,
      uniqueFarmers: v.farmers.size,
      registeredAreaAcres: Number(v.registeredArea.toFixed(2)),
      physicalExtentAcres: Number(v.physicalExtent.toFixed(2)),
    }))
    .sort((a, b) => b.registeredAreaAcres + b.physicalExtentAcres - (a.registeredAreaAcres + a.physicalExtentAcres))
    .slice(0, 12);

  // Chart 3: Season-wise cultivated area & farmers (compares all seasons for the selected FY/location/crop — never blank when current season has 0 rows yet)
  const seasonOrder = ['Kharif', 'Rabi', 'Summer', 'Perennial', 'Unknown'];
  const seasonMap = new Map<
    string,
    { season: string; registeredArea: number; cultivatedArea: number; registrations: number; farmers: Set<string> }
  >();
  ['Kharif', 'Rabi', 'Summer'].forEach((s) => {
    seasonMap.set(s, { season: s, registeredArea: 0, cultivatedArea: 0, registrations: 0, farmers: new Set() });
  });
  const seasonComparisonRegs = snap.registrations.filter((r) => {
    if (r.isDuplicate) return false;
    if (!matchesFilter(r.financialYear, filters.fy)) return false;
    if (!matchesFilter(r.cluster, filters.cluster)) return false;
    if (!matchesFilter(r.gp, filters.gp)) return false;
    if (!matchesFilter(r.village, filters.village)) return false;
    if (filters.siteCode && filters.siteCode !== 'ALL' && !matchesFilter(r.irrigationSiteCode, filters.siteCode)) return false;
    if (filters.crop && filters.crop !== 'ALL' && !matchesFilter(r.mainCrop, filters.crop)) return false;
    return true;
  });
  seasonComparisonRegs.forEach((r) => {
    if (!seasonMap.has(r.season)) {
      seasonMap.set(r.season, { season: r.season, registeredArea: 0, cultivatedArea: 0, registrations: 0, farmers: new Set() });
    }
    const e = seasonMap.get(r.season)!;
    e.registeredArea += r.registeredAreaAcres;
    e.registrations++;
    if (r.householdId) e.farmers.add(r.householdId);
  });
  const seasonComparisonActs = snap.activities.filter((a) => {
    if (!matchesFilter(a.financialYear, filters.fy)) return false;
    if (!matchesFilter(a.cluster, filters.cluster)) return false;
    if (!matchesFilter(a.gp, filters.gp)) return false;
    if (!matchesFilter(a.village, filters.village)) return false;
    if (filters.siteCode && filters.siteCode !== 'ALL' && !matchesFilter(a.irrigationSiteCode, filters.siteCode)) return false;
    if (filters.crop && filters.crop !== 'ALL' && !matchesFilter(a.mainCrop, filters.crop)) return false;
    return true;
  });
  const actSeasonPlotDedup = new Map<string, { season: string; area: number }>();
  seasonComparisonActs.forEach((a) => {
    const pk = a.householdId
      ? `${a.householdId}::${a.financialYear}::${a.season}::${normKey(a.mainCrop)}`
      : a.submissionId;
    const prev = actSeasonPlotDedup.get(pk);
    if (!prev || a.cultivatedAreaAcres > prev.area) {
      actSeasonPlotDedup.set(pk, { season: a.season, area: a.cultivatedAreaAcres });
    }
  });
  actSeasonPlotDedup.forEach((v) => {
    if (!seasonMap.has(v.season)) {
      seasonMap.set(v.season, { season: v.season, registeredArea: 0, cultivatedArea: 0, registrations: 0, farmers: new Set() });
    }
    seasonMap.get(v.season)!.cultivatedArea += v.area;
  });
  const seasonAreaChart = Array.from(seasonMap.values())
    .map((s) => ({
      season: s.season,
      registeredAreaAcres: Number(s.registeredArea.toFixed(2)),
      cultivatedAreaAcres: Number(s.cultivatedArea.toFixed(2)),
      registrations: s.registrations,
      uniqueFarmers: s.farmers.size,
    }))
    .sort((a, b) => seasonOrder.indexOf(a.season) - seasonOrder.indexOf(b.season));

  // Chart 4: Crop-wise area distribution (Top 10 main crops from NF Register for active filters)
  const cropMap = new Map<string, { crop: string; area: number; farmers: Set<string>; registrations: number }>();
  nonDupRegs.forEach((r) => {
    const c = r.mainCrop || 'Unspecified';
    if (!cropMap.has(c)) cropMap.set(c, { crop: c, area: 0, farmers: new Set(), registrations: 0 });
    const e = cropMap.get(c)!;
    e.area += r.registeredAreaAcres;
    e.registrations++;
    if (r.householdId) e.farmers.add(r.householdId);
  });
  const cropAreaChart = Array.from(cropMap.values())
    .map((c) => ({
      crop: c.crop,
      areaAcres: Number(c.area.toFixed(2)),
      uniqueFarmers: c.farmers.size,
      registrations: c.registrations,
    }))
    .sort((a, b) => b.areaAcres - a.areaAcres)
    .slice(0, 10);

  // Chart 5: Year-wise farmer participation (compares across Financial Years for selected location/site/crop across all seasons)
  const fyMap = new Map<string, { financialYear: string; farmers: Set<string>; registrations: number; activitySubmitted: number; area: number }>();
  const fyComparisonRegs = snap.registrations.filter((r) => {
    if (r.isDuplicate) return false;
    if (!matchesFilter(r.cluster, filters.cluster)) return false;
    if (!matchesFilter(r.gp, filters.gp)) return false;
    if (!matchesFilter(r.village, filters.village)) return false;
    if (filters.siteCode && filters.siteCode !== 'ALL' && !matchesFilter(r.irrigationSiteCode, filters.siteCode)) return false;
    if (filters.crop && filters.crop !== 'ALL' && !matchesFilter(r.mainCrop, filters.crop)) return false;
    return true;
  });
  fyComparisonRegs.forEach((r) => {
    const fy = r.financialYear;
    if (!fyMap.has(fy)) {
      fyMap.set(fy, { financialYear: fy, farmers: new Set(), registrations: 0, activitySubmitted: 0, area: 0 });
    }
    const e = fyMap.get(fy)!;
    if (r.householdId) e.farmers.add(r.householdId);
    e.registrations++;
    if (r.activitySubmissionStatus === 'Activity Submitted') e.activitySubmitted++;
    e.area += r.registeredAreaAcres;
  });
  const yearParticipationChart = Array.from(fyMap.values())
    .map((y) => ({
      financialYear: y.financialYear,
      uniqueFarmers: y.farmers.size,
      registrations: y.registrations,
      activitySubmitted: y.activitySubmitted,
      registeredAreaAcres: Number(y.area.toFixed(2)),
    }))
    .sort((a, b) => a.financialYear.localeCompare(b.financialYear));

  // Chart 6: Cultivated Area (NF-Register) vs Remaining Physical Extent
  const registeredWcHhSet = new Set(
    filteredRegs.filter((r) => r.isWaterCollectiveFarmer && r.householdId).map((r) => r.householdId)
  );
  const registeredIrrigationBeneficiaryIds = new Set(
    filteredMasterRows
      .filter((m) => m.householdId && registeredWcHhSet.has(m.householdId))
      .map((m) => m.beneficiaryId || m.householdId)
      .filter(Boolean)
  );
  const totalBeneficiariesInScope = totalIrrigationBeneficiaryIds.size;
  const nfRegisterPendingBeneficiaryCount = Math.max(
    0,
    totalBeneficiariesInScope - registeredIrrigationBeneficiaryIds.size
  );
  const remainingBeneficiaries = nfRegisterPendingBeneficiaryCount;
  const remainingPhysicalExtent = Number(
    Math.max(0, physicalIrrigatedExtentAcres - waterCollectiveIrrigatedAreaAcres).toFixed(2)
  );

  const irrigationSourceChart = [
    {
      source: 'Cultivated Area (NF-Register)',
      areaAcres: waterCollectiveIrrigatedAreaAcres,
      registrations: nonDupRegs.filter((r) => r.isWaterCollectiveFarmer).length,
      uniqueFarmers: registeredIrrigationBeneficiaryIds.size,
    },
    {
      source: 'Remaining Physical Extent',
      areaAcres: remainingPhysicalExtent,
      registrations: 0,
      uniqueFarmers: remainingBeneficiaries,
    },
  ];

  // Chart 7: Site-wise physical irrigated extent
  const siteExtentChart = filteredSites
    .map((s) => ({
      siteCode: s.siteCode,
      siteName: s.siteName,
      village: s.village,
      cluster: s.cluster,
      physicalExtentAcres: s.physicalIrrigatedAreaAcres,
      farmerCount: s.farmerCount,
      verificationStatus: s.verificationStatus,
    }))
    .sort((a, b) => b.physicalExtentAcres - a.physicalExtentAcres);

  // Filter options derived from full Bhamini snapshot (always include current FY & standard Indian agricultural seasons)
  const currentPeriod = getCurrentIndianSeasonAndFy();
  const filterOptions = {
    financialYears: Array.from(
      new Set([currentPeriod.financialYear, ...snap.registrations.map((r) => r.financialYear)].filter(Boolean))
    ).sort(),
    seasons: Array.from(
      new Set(['Kharif', 'Rabi', 'Summer', ...snap.registrations.map((r) => r.season)].filter(Boolean))
    ).sort((a, b) => seasonOrder.indexOf(a) - seasonOrder.indexOf(b)),
    clusters: Array.from(
      new Set([
        ...snap.sites.map((s) => s.cluster),
        ...snap.registrations.map((r) => r.cluster),
      ].filter(Boolean))
    ).sort(),
    gps: Array.from(
      new Set([
        ...snap.sites.flatMap((s) => [s.gp, ...s.gpsServed]),
        ...snap.registrations.map((r) => r.gp),
      ].filter(Boolean))
    ).sort(),
    villages: Array.from(
      new Set([
        ...snap.sites.flatMap((s) => [s.village, ...s.villagesServed]),
        ...snap.registrations.map((r) => r.village),
      ].filter(Boolean))
    ).sort(),
    sites: snap.sites.map((s) => ({
      siteCode: s.siteCode,
      siteName: s.siteName,
      village: s.village,
      verificationStatus: s.verificationStatus,
    })),
    crops: Array.from(new Set(snap.registrations.map((r) => r.mainCrop).filter(Boolean))).sort(),
  };

  // Map data (actual verified GPS only — zero synthetic polygons or fabricated coordinates!)
  const mapSites = filteredSites.map((s) => ({
    siteCode: s.siteCode,
    siteName: s.siteName,
    cluster: s.cluster,
    gp: s.gp,
    village: s.village,
    farmerCount: s.farmerCount,
    physicalIrrigatedAreaAcres: s.physicalIrrigatedAreaAcres,
    verificationStatus: s.verificationStatus,
    completionStatus: s.completionStatus,
    latitude: s.latitude,
    longitude: s.longitude,
    gpsSource: s.gpsSource,
    villageRefLat: s.villageRefLat,
    villageRefLng: s.villageRefLng,
  }));

  const mapPlotMarkers = nonDupRegs
    .filter((r) => r.latitude !== null && r.longitude !== null)
    .map((r) => ({
      submissionId: r.submissionId,
      householdId: r.householdId || 'Unverified',
      farmerName: r.farmerName,
      village: r.village,
      gp: r.gp,
      cluster: r.cluster,
      financialYear: r.financialYear,
      season: r.season,
      mainCrop: r.mainCrop,
      registeredAreaAcres: r.registeredAreaAcres,
      isWaterCollectiveFarmer: r.isWaterCollectiveFarmer,
      siteName: r.irrigationSiteName,
      activitySubmissionStatus: r.activitySubmissionStatus,
      matchingStatus: r.matchingStatus,
      latitude: r.latitude!,
      longitude: r.longitude!,
    }));

  // Redact phone numbers if unauthorized role
  const sanitizeFarmers = (list: PermanentFarmerRecord[]) =>
    includeSensitive
      ? list
      : list.map((item) => {
          const clone = { ...item };
          delete clone.phoneNumber;
          return clone;
        });

  return {
    metadata: snap.metadata,
    filterOptions,
    kpis: {
      totalIrrigationFarmers: totalIrrigationBeneficiaryIds.size,
      totalSeasonalRegisteredFarmers: seasonalRegisteredFarmerIds.size,
      totalVerifiedUniqueFarmers: totalIrrigationBeneficiaryIds.size,
      totalSeasonalRegistrations: nonDupRegs.length,
      totalRawNfRegisterSubmissions: filteredRegs.length,
      totalIrrigationSites: filteredSites.length,
      verifiedIrrigationSites: filteredSites.filter((s) => s.verificationStatus === 'Verified').length,
      provisionalIrrigationSites: filteredSites.filter((s) => s.verificationStatus === 'Provisional').length,
      totalPhysicalIrrigatedExtentAcres: physicalIrrigatedExtentAcres,
      registeredSeasonalAreaAcres: registeredAreaAcres,
      seasonalCultivatedAreaAcres: registeredAreaAcres,
      waterCollectiveIrrigatedAreaAcres,
      otherSourcesIrrigatedAreaAcres,
      farmersWithActivitySubmissions: farmersWithActivityIds.size,
      activitySubmissionCompletionPct: activityCompletionPct,
      mis: {
        totalIrrigationFarmers: totalIrrigationBeneficiaryIds.size,
        totalNfRegisterSubmissions: filteredRegs.length,
        totalNfActivitySubmissions: filteredActs.length,
        totalMatchedFarmers: registeredIrrigationBeneficiaryIds.size,
        nfRegisterPending: nfRegisterPendingBeneficiaryCount,
        totalUnmatchedRecords: unmatchedCount,
        activitySubmitted: activitySubmittedCount,
        activityPending: activityPendingCount,
        noCultivation: noCultivationCount,
        needsReviewRegistrations: regNeedsReviewCount,
        duplicateSubmissions: regDuplicateCount,
        missingYearRecords: missingYearCount,
        invalidHouseholdIdRecords: invalidHhIdCount,
      },
    },
    charts: {
      clusterCoverage: clusterCoverageChart,
      villageCoverage: villageCoverageChart,
      seasonArea: seasonAreaChart,
      cropArea: cropAreaChart,
      yearParticipation: yearParticipationChart,
      irrigationSources: irrigationSourceChart,
      siteExtent: siteExtentChart,
    },
    map: {
      sites: mapSites,
      plotMarkers: mapPlotMarkers,
    },
    counts: {
      farmers: sanitizeFarmers(snap.farmers).length,
      registrations: filteredRegs.length,
      activities: filteredActs.length,
      sites: filteredSites.length,
    },
  };
}

export async function forwardSpreadsheetWrite(payload: Record<string, any>): Promise<{
  ok: boolean;
  status: number;
  data?: any;
  error?: string;
}> {
  const { writeEnabled, writeModeReason, scriptUrl } = getWriteConfigStatus();
  if (!writeEnabled || !scriptUrl) {
    return { ok: false, status: 503, error: writeModeReason };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const res = await fetch(scriptUrl, {
      method: 'POST',
      redirect: 'follow',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    const text = await res.text();
    let json: any = null;
    try {
      json = JSON.parse(text);
    } catch {
      return {
        ok: false,
        status: 502,
        error: 'Spreadsheet write endpoint returned non-JSON response. Changes were NOT confirmed.',
      };
    }

    if (!res.ok || json?.success !== true) {
      return {
        ok: false,
        status: res.ok ? 400 : res.status,
        error: json?.error || json?.message || 'Spreadsheet write endpoint rejected the update.',
        data: json,
      };
    }

    invalidateWaterCollectiveCache();
    return { ok: true, status: 200, data: json };
  } catch (err: any) {
    return {
      ok: false,
      status: err?.name === 'AbortError' ? 504 : 502,
      error:
        err?.name === 'AbortError'
          ? 'Spreadsheet write request timed out before confirmation.'
          : err?.message || 'Failed to communicate with Google Apps Script write endpoint.',
    };
  } finally {
    clearTimeout(timer);
  }
}

export function getCurrentIndianSeasonAndFy(now = new Date()): {
  financialYear: string;
  season: 'Kharif' | 'Rabi' | 'Summer';
} {
  const month = now.getMonth() + 1; // 1-12
  const year = now.getFullYear();
  const financialYear =
    month >= 4
      ? `FY ${year}-${String((year + 1) % 100).padStart(2, '0')}`
      : `FY ${year - 1}-${String(year % 100).padStart(2, '0')}`;

  // Indian agricultural calendar: Kharif (Jun-Oct), Rabi (Nov-Feb), Summer (Mar-May)
  const season: 'Kharif' | 'Rabi' | 'Summer' =
    month >= 6 && month <= 10 ? 'Kharif' : month >= 3 && month <= 5 ? 'Summer' : 'Rabi';

  return { financialYear, season };
}

export interface MisIrrigationFarmerRow {
  submissionId: string;
  beneficiaryId: string;
  householdId: string;
  farmerName: string;
  cluster: string;
  gp: string;
  village: string;
  irrigationSiteCode: string;
  irrigationSiteName: string;
  physicalIrrigatedAreaAcres: number;
  financialYear: string;
  season: string;
  registeredAreaAcres: number;
  mainCrop: string;
  registrationDate: string;
  nfRegisterStatus: 'Registered' | 'NF Register Pending';
  activitySubmissionStatus: string;
  matchingStatus: string;
  yearDerived: boolean;
  isDuplicate: boolean;
  dataQualityFlags: string[];
}

/**
 * Returns the FULL Water Collective Irrigation Farmers list (by Beneficiary ID from IRRIGATION_DATA_URL),
 * joined with matching NF- Register seasonal submissions for the active FY/Season filters.
 * Any Irrigation farmer without an NF- Register submission in the selected period is explicitly marked "NF Register Pending".
 */
export function buildMisIrrigationFarmerList(
  snap: WaterCollectiveSnapshot,
  filters: WaterCollectiveFilters
): MisIrrigationFarmerRow[] {
  const q = (filters.search || '').trim().toLowerCase();

  // Deduplicate Irrigation Master Sheet rows by Beneficiary ID (fallback HH ID) while applying location/site filters
  const masterByKey = new Map<string, IrrigationMasterBeneficiary>();
  snap.irrigationMasterRows.forEach((m) => {
    if (!matchesFilter(m.cluster, filters.cluster)) return;
    if (!matchesFilter(m.gp, filters.gp)) return;
    if (!matchesFilter(m.village, filters.village)) return;
    if (filters.siteCode && filters.siteCode !== 'ALL' && !matchesFilter(m.siteCode, filters.siteCode)) return;

    const key = m.beneficiaryId || m.householdId || `row_${m.rowIndex}`;
    const prev = masterByKey.get(key);
    if (!prev) {
      masterByKey.set(key, { ...m });
    } else {
      prev.physicalIrrigatedAreaAcres = Number(
        (prev.physicalIrrigatedAreaAcres + m.physicalIrrigatedAreaAcres).toFixed(2)
      );
    }
  });

  // Index matching NF- Register rows by householdId for the active FY/Season/Crop filters
  const regsByHh = new Map<string, NormalizedRegistration[]>();
  snap.registrations.forEach((r) => {
    if (!matchesFilter(r.financialYear, filters.fy)) return;
    if (!matchesFilter(r.season, filters.season)) return;
    if (!matchesFilter(r.cluster, filters.cluster)) return;
    if (!matchesFilter(r.gp, filters.gp)) return;
    if (!matchesFilter(r.village, filters.village)) return;
    if (filters.siteCode && filters.siteCode !== 'ALL' && !matchesFilter(r.irrigationSiteCode, filters.siteCode)) return;
    if (filters.crop && filters.crop !== 'ALL' && !matchesFilter(r.mainCrop, filters.crop)) return;

    if (!r.householdId) return;
    if (!regsByHh.has(r.householdId)) regsByHh.set(r.householdId, []);
    regsByHh.get(r.householdId)!.push(r);
  });

  const rows: MisIrrigationFarmerRow[] = [];
  const hasCropFilter = Boolean(filters.crop && filters.crop !== 'ALL');

  masterByKey.forEach((m) => {
    const matchedRegs = m.householdId ? regsByHh.get(m.householdId) || [] : [];

    if (matchedRegs.length > 0) {
      matchedRegs.forEach((r) => {
        rows.push({
          submissionId: `${r.submissionId}::${m.beneficiaryId || m.householdId}`,
          beneficiaryId: m.beneficiaryId || '—',
          householdId: m.householdId || r.householdId,
          farmerName: m.farmerName || r.farmerName,
          cluster: m.cluster || r.cluster,
          gp: m.gp || r.gp,
          village: m.village || r.village,
          irrigationSiteCode: m.siteCode || r.irrigationSiteCode,
          irrigationSiteName: m.siteName || r.irrigationSiteName,
          physicalIrrigatedAreaAcres: Number(m.physicalIrrigatedAreaAcres.toFixed(2)),
          financialYear: r.financialYear,
          season: r.season,
          registeredAreaAcres: r.registeredAreaAcres,
          mainCrop: r.mainCrop,
          registrationDate: r.registrationDate,
          nfRegisterStatus: 'Registered',
          activitySubmissionStatus: r.activitySubmissionStatus,
          matchingStatus: r.matchingStatus,
          yearDerived: r.yearDerived,
          isDuplicate: r.isDuplicate,
          dataQualityFlags: r.dataQualityFlags,
        });
      });
    } else if (!hasCropFilter) {
      rows.push({
        submissionId: `PENDING-${m.beneficiaryId || m.householdId || m.rowIndex}`,
        beneficiaryId: m.beneficiaryId || '—',
        householdId: m.householdId || '—',
        farmerName: m.farmerName,
        cluster: m.cluster,
        gp: m.gp,
        village: m.village,
        irrigationSiteCode: m.siteCode,
        irrigationSiteName: m.siteName,
        physicalIrrigatedAreaAcres: Number(m.physicalIrrigatedAreaAcres.toFixed(2)),
        financialYear: filters.fy && filters.fy !== 'ALL' ? filters.fy : 'All',
        season: filters.season && filters.season !== 'ALL' ? filters.season : 'All',
        registeredAreaAcres: 0,
        mainCrop: '—',
        registrationDate: '',
        nfRegisterStatus: 'NF Register Pending',
        activitySubmissionStatus: 'NF Register Pending',
        matchingStatus: 'NF Register Pending',
        yearDerived: false,
        isDuplicate: false,
        dataQualityFlags: [],
      });
    }
  });

  return rows.filter((r) => {
    if (
      filters.status &&
      filters.status !== 'ALL' &&
      r.nfRegisterStatus !== filters.status &&
      r.activitySubmissionStatus !== filters.status &&
      r.matchingStatus !== filters.status
    ) {
      return false;
    }
    if (q) {
      const hay = `${r.beneficiaryId} ${r.householdId} ${r.farmerName} ${r.village} ${r.gp} ${r.mainCrop} ${r.nfRegisterStatus} ${r.irrigationSiteName}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

