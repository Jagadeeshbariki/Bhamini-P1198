import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import {
  RefreshCw,
  Download,
  Search,
  RotateCcw,
  Info,
  AlertTriangle,
  CheckCircle2,
  MapPin,
  Plus,
  Edit3,
  Lock,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  ArrowUpDown,
  FileSpreadsheet,
  X,
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import WaterCollectiveMap, { MapPlotPoint, MapSitePoint } from './WaterCollectiveMap';

type MainTab = 'management' | 'mis' | 'sites' | 'data-quality' | 'map';
type MisSubTab = 'registrations' | 'activities' | 'matching';

interface SyncMetadata {
  blockScope: string;
  farmerScope?: string;
  odkBaseUrl: string;
  odkProjectId: string;
  nfRegisterFormId: string;
  nfActivitiesFormId: string;
  spreadsheetUrl: string;
  lastOdkRefreshAt: string;
  lastSheetRefreshAt: string;
  writeEnabled: boolean;
  writeModeReason: string;
  totalNfRegisterRaw: number;
  totalNfRegisterBhamini: number;
  excludedNfRegisterNonBhamini: number;
  excludedNfRegisterNonWaterCollective?: number;
  totalNfActivitiesRaw: number;
  totalNfActivitiesBhamini: number;
  excludedNfActivitiesNonBhamini: number;
  excludedNfActivitiesNonWaterCollective?: number;
  irrigationSheetRows: number;
  irrigationUniqueBeneficiaries?: number;
  irrigationUniqueHouseholds: number;
  villagesMasterCount: number;
  errors: string[];
}

interface DashboardResponse {
  success: boolean;
  metadata: SyncMetadata;
  filterOptions: {
    financialYears: string[];
    seasons: string[];
    clusters: string[];
    gps: string[];
    villages: string[];
    sites: Array<{ siteCode: string; siteName: string; village: string; verificationStatus: string }>;
    crops: string[];
  };
  kpis: {
    totalIrrigationFarmers?: number;
    totalSeasonalRegisteredFarmers?: number;
    totalVerifiedUniqueFarmers: number;
    totalSeasonalRegistrations: number;
    totalRawNfRegisterSubmissions: number;
    totalIrrigationSites: number;
    verifiedIrrigationSites: number;
    provisionalIrrigationSites: number;
    totalPhysicalIrrigatedExtentAcres: number;
    registeredSeasonalAreaAcres: number;
    seasonalCultivatedAreaAcres: number;
    waterCollectiveIrrigatedAreaAcres: number;
    otherSourcesIrrigatedAreaAcres: number;
    farmersWithActivitySubmissions: number;
    activitySubmissionCompletionPct: number;
    mis: {
      totalIrrigationFarmers?: number;
      totalNfRegisterSubmissions: number;
      totalNfActivitySubmissions: number;
      totalMatchedFarmers: number;
      nfRegisterPending?: number;
      totalUnmatchedRecords: number;
      activitySubmitted: number;
      activityPending: number;
      noCultivation: number;
      needsReviewRegistrations: number;
      duplicateSubmissions: number;
      missingYearRecords: number;
      invalidHouseholdIdRecords: number;
    };
  };
  charts: {
    clusterCoverage: Array<{
      cluster: string;
      uniqueFarmers: number;
      waterCollectiveFarmers: number;
      registrations: number;
      registeredAreaAcres: number;
    }>;
    villageCoverage: Array<{
      village: string;
      cluster: string;
      gp: string;
      uniqueFarmers: number;
      registeredAreaAcres: number;
      physicalExtentAcres: number;
    }>;
    seasonArea: Array<{
      season: string;
      registeredAreaAcres: number;
      cultivatedAreaAcres: number;
      registrations: number;
    }>;
    cropArea: Array<{
      crop: string;
      areaAcres: number;
      uniqueFarmers: number;
      registrations: number;
    }>;
    yearParticipation: Array<{
      financialYear: string;
      uniqueFarmers: number;
      registrations: number;
      activitySubmitted: number;
      registeredAreaAcres: number;
    }>;
    irrigationSources: Array<{
      source: string;
      areaAcres: number;
      registrations: number;
      uniqueFarmers: number;
    }>;
    siteExtent: Array<{
      siteCode: string;
      siteName: string;
      village: string;
      cluster: string;
      physicalExtentAcres: number;
      farmerCount: number;
      verificationStatus: string;
    }>;
  };
  map: {
    sites: MapSitePoint[];
    plotMarkers: MapPlotPoint[];
  };
}

interface SiteRecord {
  siteCode: string;
  siteName: string;
  cluster: string;
  gp: string;
  village: string;
  activity: string;
  farmerCount: number;
  householdIds: string[];
  physicalIrrigatedAreaAcres: number;
  latitude: number | null;
  longitude: number | null;
  gpsSource: 'verified_sheet_gps' | 'none_not_in_sheet';
  villageRefLat: number | null;
  villageRefLng: number | null;
  completionDate: string;
  completionStatus: 'Planned' | 'Ongoing' | 'Completed';
  verificationStatus: 'Provisional' | 'Verified';
  remarks: string;
  updatedAt: string;
  isProvisionalGrouping: boolean;
}

interface RegistrationRow {
  submissionId: string;
  beneficiaryId?: string;
  householdId: string;
  farmerName: string;
  cluster: string;
  gp: string;
  village: string;
  irrigationSiteCode: string;
  irrigationSiteName: string;
  physicalIrrigatedAreaAcres?: number;
  financialYear: string;
  season: string;
  registeredAreaAcres: number;
  mainCrop: string;
  registrationDate: string;
  nfRegisterStatus?: 'Registered' | 'NF Register Pending';
  activitySubmissionStatus: string;
  matchingStatus: string;
  yearDerived: boolean;
  isDuplicate: boolean;
  dataQualityFlags: string[];
}

interface ActivityRow {
  submissionId: string;
  householdId: string;
  rawFarmerNameField?: string;
  farmerName: string;
  cluster: string;
  gp: string;
  village: string;
  financialYear: string;
  season: string;
  mainCrop: string;
  cropActivity: string;
  cropStage: string;
  cultivatedAreaAcres: number;
  totalHarvestYieldQntl: number;
  harvestRecords: Array<{
    repeatId: string;
    cropType: string;
    cropHarvested: string;
    dateHarvest: string;
    yieldQntl: number;
  }>;
  bioInputRecords: Array<{
    repeatId: string;
    inputsApplied: string;
    applicationDate: string;
    quantity: number | null;
    source: string;
  }>;
  activityDate: string;
  latitude: number | null;
  longitude: number | null;
  dataQualityStatus: string;
  dataQualityFlags: string[];
  matchingStatus: string;
  yearDerived: boolean;
}

interface MatchingRow {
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
  matchingStatus: string;
  issueType: string;
  reviewRemarks: string;
  suggestedMatches: Array<{
    householdId: string;
    farmerName: string;
    village: string;
    reason: string;
  }>;
}

interface DataQualityResponse {
  summary: {
    regMissingHhId: number;
    regDuplicates: number;
    regDerivedYear: number;
    regInvalidGps: number;
    actMissingYear: number;
    actScientificHhId: number;
    actPlainTextName: number;
    actUnmatched: number;
    provisionalSites: number;
    sitesWithoutGps: number;
  };
  issues: {
    regMissingHhId: RegistrationRow[];
    regDuplicates: RegistrationRow[];
    actMissingYear: ActivityRow[];
    actInvalidHhId: ActivityRow[];
    actUnmatched: ActivityRow[];
    provisionalSites: SiteRecord[];
  };
}

interface WaterCollectiveModuleProps {
  onBack?: () => void;
  embedded?: boolean;
}

function getDefaultCurrentSeasonAndFy(): { fy: string; season: 'Kharif' | 'Rabi' | 'Summer' } {
  const now = new Date();
  const month = now.getMonth() + 1;
  const year = now.getFullYear();
  const fy =
    month >= 4
      ? `FY ${year}-${String((year + 1) % 100).padStart(2, '0')}`
      : `FY ${year - 1}-${String(year % 100).padStart(2, '0')}`;
  const season: 'Kharif' | 'Rabi' | 'Summer' =
    month >= 6 && month <= 10 ? 'Kharif' : month >= 3 && month <= 5 ? 'Summer' : 'Rabi';
  return { fy, season };
}

const RECOMMENDED_SHEET_COLUMNS = [
  'site_code',
  'site_name',
  'cluster',
  'gp',
  'village',
  'household_id',
  'farmer_name',
  'physical_irrigated_area_acres',
  'latitude',
  'longitude',
  'completion_date',
  'completion_status',
  'verification_status',
  'remarks',
  'updated_at',
];

function formatTimestamp(iso?: string): string {
  if (!iso) return 'Not yet loaded';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function escapeCsvCell(val: unknown): string {
  const s = String(val ?? '');
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function downloadCsvFile(filename: string, headers: string[], rows: Array<Array<unknown>>) {
  const lines = [headers.map(escapeCsvCell).join(','), ...rows.map((r) => r.map(escapeCsvCell).join(','))];
  const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function escapeHtml(val: unknown): string {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function downloadExcelFile(filename: string, sheetName: string, headers: string[], rows: Array<Array<unknown>>) {
  const headHtml = `<tr>${headers.map((h) => `<th>${escapeHtml(h)}</th>`).join('')}</tr>`;
  const bodyHtml = rows
    .map((r) => `<tr>${r.map((c) => `<td>${escapeHtml(c)}</td>`).join('')}</tr>`)
    .join('');
  const xml = `<!DOCTYPE html><html><head><meta charset="utf-8" /><title>${escapeHtml(sheetName)}</title></head><body><table border="1"><thead>${headHtml}</thead><tbody>${bodyHtml}</tbody></table></body></html>`;
  const blob = new Blob(['\uFEFF' + xml], { type: 'application/vnd.ms-excel;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

const StatusText: React.FC<{ value: string }> = ({ value }) => {
  const lower = value.toLowerCase();
  let cls = 'text-slate-700 dark:text-slate-300';
  if (lower === 'registered' || lower.includes('submitted') || lower === 'verified' || lower === 'valid' || lower === 'completed' || lower === 'matched') {
    cls = 'text-emerald-700 dark:text-emerald-400 font-medium';
  } else if (lower.includes('nf register pending')) {
    cls = 'text-rose-700 dark:text-rose-400 font-semibold';
  } else if (lower.includes('pending') || lower === 'provisional' || lower === 'warning' || lower === 'ongoing') {
    cls = 'text-amber-700 dark:text-amber-400 font-medium';
  } else if (lower.includes('review') || lower.includes('unmatched') || lower.includes('duplicate')) {
    cls = 'text-rose-700 dark:text-rose-400 font-medium';
  }
  return <span className={`text-xs whitespace-nowrap ${cls}`}>{value}</span>;
};

const KpiCard: React.FC<{
  label: string;
  value: string | number;
  subtext?: string;
  tooltip: string;
  tone?: 'default' | 'teal' | 'amber' | 'rose' | 'emerald';
}> = ({ label, value, subtext, tooltip, tone = 'default' }) => {
  const valueTone =
    tone === 'teal'
      ? 'text-teal-700 dark:text-teal-400'
      : tone === 'emerald'
        ? 'text-emerald-700 dark:text-emerald-400'
        : tone === 'amber'
          ? 'text-amber-700 dark:text-amber-400'
          : tone === 'rose'
            ? 'text-rose-700 dark:text-rose-400'
            : 'text-slate-900 dark:text-white';

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-col justify-between gap-2">
      <div className="flex items-start justify-between gap-2">
        <span className="text-xs font-medium text-slate-500 dark:text-slate-400 leading-snug">
          {label}
        </span>
        <span
          title={tooltip}
          className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-help shrink-0"
          aria-label={tooltip}
        >
          <Info className="w-3.5 h-3.5" />
        </span>
      </div>
      <div className={`text-2xl font-bold tracking-tight tabular-nums ${valueTone}`}>{value}</div>
      {subtext && (
        <div className="text-xs text-slate-500 dark:text-slate-400 truncate" title={subtext}>
          {subtext}
        </div>
      )}
    </div>
  );
};

const WaterCollectiveModule: React.FC<WaterCollectiveModuleProps> = ({ onBack, embedded = false }) => {
  const { user } = useAuth();
  const role = (user?.role || '').toLowerCase().trim();
  const canEditSites = role === 'admin' || role === 'da' || role === 'project';
  const canRefresh = role === 'admin' || role === 'da' || role === 'project' || role === 'tl';

  const [activeTab, setActiveTab] = useState<MainTab>('management');
  const [misSubTab, setMisSubTab] = useState<MisSubTab>('registrations');

  // Synchronized global filters — defaults to the current agricultural season & FY based on date/month
  const defaultPeriod = useMemo(() => getDefaultCurrentSeasonAndFy(), []);
  const [fy, setFy] = useState(defaultPeriod.fy);
  const [season, setSeason] = useState<string>(defaultPeriod.season);
  const [cluster, setCluster] = useState('ALL');
  const [gp, setGp] = useState('ALL');
  const [village, setVillage] = useState('ALL');
  const [siteCode, setSiteCode] = useState('ALL');
  const [crop, setCrop] = useState('ALL');

  // Data state
  const [dashboard, setDashboard] = useState<DashboardResponse | null>(null);
  const [registrations, setRegistrations] = useState<RegistrationRow[]>([]);
  const [activities, setActivities] = useState<ActivityRow[]>([]);
  const [matchingRows, setMatchingRows] = useState<MatchingRow[]>([]);
  const [sites, setSites] = useState<SiteRecord[]>([]);
  const [dataQuality, setDataQuality] = useState<DataQualityResponse | null>(null);
  const [writeEnabled, setWriteEnabled] = useState(false);
  const [writeModeReason, setWriteModeReason] = useState('');

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [actionBanner, setActionBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Table search, filter, sort & pagination state
  const [tableSearch, setTableSearch] = useState('');
  const [tableStatusFilter, setTableStatusFilter] = useState('ALL');
  const [sortField, setSortField] = useState<string>('registrationDate');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(1);
  const pageSize = 20;
  const [expandedActivityId, setExpandedActivityId] = useState<string | null>(null);

  // Sites tab controls & modal
  const [siteSearch, setSiteSearch] = useState('');
  const [siteVerFilter, setSiteVerFilter] = useState<'ALL' | 'Verified' | 'Provisional'>('ALL');
  const [siteModalMode, setSiteModalMode] = useState<'create' | 'edit' | null>(null);
  const [editingSiteCode, setEditingSiteCode] = useState<string>('');
  const [siteForm, setSiteForm] = useState({
    siteCode: '',
    siteName: '',
    cluster: '',
    gp: '',
    village: '',
    physicalIrrigatedAreaAcres: '',
    latitude: '',
    longitude: '',
    completionDate: '',
    completionStatus: 'Ongoing' as 'Planned' | 'Ongoing' | 'Completed',
    verificationStatus: 'Provisional' as 'Provisional' | 'Verified',
    householdIdsText: '',
    remarks: '',
  });
  const [submittingSite, setSubmittingSite] = useState(false);

  // Matching approval modal
  const [reviewTarget, setReviewTarget] = useState<MatchingRow | null>(null);
  const [reviewHhInput, setReviewHhInput] = useState('');
  const [reviewRemarksInput, setReviewRemarksInput] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);

  const authHeaders = useMemo(
    () => ({
      'Content-Type': 'application/json',
      'x-bhamini-user': user?.username || '',
      'x-bhamini-role': role,
    }),
    [user?.username, role]
  );

  const buildFilterQuery = useCallback(() => {
    const params = new URLSearchParams();
    if (fy !== 'ALL') params.set('fy', fy);
    if (season !== 'ALL') params.set('season', season);
    if (cluster !== 'ALL') params.set('cluster', cluster);
    if (gp !== 'ALL') params.set('gp', gp);
    if (village !== 'ALL') params.set('village', village);
    if (siteCode !== 'ALL') params.set('siteCode', siteCode);
    if (crop !== 'ALL') params.set('crop', crop);
    return params.toString();
  }, [fy, season, cluster, gp, village, siteCode, crop]);

  const fetchAllViews = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = buildFilterQuery();
      const suffix = qs ? `?${qs}` : '';
      const [dashRes, regRes, actRes, siteRes, matchRes, dqRes] = await Promise.all([
        fetch(`/api/water-collective/dashboard${suffix}`, { headers: authHeaders }),
        fetch(`/api/water-collective/registrations${suffix}`, { headers: authHeaders }),
        fetch(`/api/water-collective/activities${suffix}`, { headers: authHeaders }),
        fetch('/api/water-collective/sites', { headers: authHeaders }),
        fetch('/api/water-collective/matching-review', { headers: authHeaders }),
        fetch('/api/water-collective/data-quality', { headers: authHeaders }),
      ]);

      const dashJson = await dashRes.json();
      if (!dashRes.ok || !dashJson.success) {
        throw new Error(dashJson?.error || `Dashboard API failed (HTTP ${dashRes.status})`);
      }

      const [regJson, actJson, siteJson, matchJson, dqJson] = await Promise.all([
        regRes.json(),
        actRes.json(),
        siteRes.json(),
        matchRes.json(),
        dqRes.json(),
      ]);

      setDashboard(dashJson);
      setRegistrations(Array.isArray(regJson.data) ? regJson.data : []);
      setActivities(Array.isArray(actJson.data) ? actJson.data : []);
      setSites(Array.isArray(siteJson.data) ? siteJson.data : []);
      setMatchingRows(Array.isArray(matchJson.data) ? matchJson.data : []);
      setDataQuality(dqJson?.success ? dqJson : null);
      setWriteEnabled(Boolean(siteJson.writeEnabled));
      setWriteModeReason(String(siteJson.writeModeReason || dashJson.metadata?.writeModeReason || ''));
    } catch (err: any) {
      setError(err?.message || 'Unable to load Water Collective monitoring data.');
    } finally {
      setLoading(false);
    }
  }, [buildFilterQuery, authHeaders]);

  useEffect(() => {
    fetchAllViews();
  }, [fetchAllViews]);

  useEffect(() => {
    setPage(1);
  }, [misSubTab, tableSearch, tableStatusFilter, fy, season, cluster, gp, village, siteCode, crop]);

  const handleForceRefresh = async () => {
    setRefreshing(true);
    setActionBanner(null);
    try {
      if (canRefresh) {
        const res = await fetch('/api/water-collective/refresh', {
          method: 'POST',
          headers: authHeaders,
        });
        const j = await res.json();
        if (!res.ok || !j.success) {
          throw new Error(j?.error || 'Refresh rejected by server.');
        }
      }
      await fetchAllViews();
      setActionBanner({
        type: 'success',
        text: 'Live ODK Central (NF- Register & NF- Activities) and Google Spreadsheet data refreshed.',
      });
    } catch (err: any) {
      setActionBanner({
        type: 'error',
        text: err?.message || 'Failed to refresh live data.',
      });
    } finally {
      setRefreshing(false);
    }
  };

  const resetFilters = () => {
    setFy('ALL');
    setSeason('ALL');
    setCluster('ALL');
    setGp('ALL');
    setVillage('ALL');
    setSiteCode('ALL');
    setCrop('ALL');
  };

  const hasActiveFilters =
    fy !== 'ALL' ||
    season !== 'ALL' ||
    cluster !== 'ALL' ||
    gp !== 'ALL' ||
    village !== 'ALL' ||
    siteCode !== 'ALL' ||
    crop !== 'ALL';

  const toggleSort = (field: string) => {
    if (sortField === field) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDir('asc');
    }
  };

  // Filtered & sorted MIS tables
  const filteredRegistrations = useMemo(() => {
    const q = tableSearch.trim().toLowerCase();
    const list = registrations.filter((r) => {
      if (
        tableStatusFilter !== 'ALL' &&
        r.nfRegisterStatus !== tableStatusFilter &&
        r.activitySubmissionStatus !== tableStatusFilter &&
        r.matchingStatus !== tableStatusFilter
      ) {
        return false;
      }
      if (q) {
        const hay = `${r.beneficiaryId || ''} ${r.householdId} ${r.farmerName} ${r.cluster} ${r.gp} ${r.village} ${r.irrigationSiteName} ${r.mainCrop} ${r.nfRegisterStatus || ''} ${r.submissionId}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    return [...list].sort((a: any, b: any) => {
      const av = a[sortField] ?? '';
      const bv = b[sortField] ?? '';
      if (typeof av === 'number' && typeof bv === 'number') {
        return sortDir === 'asc' ? av - bv : bv - av;
      }
      return sortDir === 'asc'
        ? String(av).localeCompare(String(bv))
        : String(bv).localeCompare(String(av));
    });
  }, [registrations, tableSearch, tableStatusFilter, sortField, sortDir]);

  const filteredActivities = useMemo(() => {
    const q = tableSearch.trim().toLowerCase();
    const list = activities.filter((a) => {
      if (
        tableStatusFilter !== 'ALL' &&
        a.dataQualityStatus !== tableStatusFilter &&
        a.cropActivity !== tableStatusFilter &&
        a.matchingStatus !== tableStatusFilter
      ) {
        return false;
      }
      if (q) {
        const hay = `${a.householdId} ${a.farmerName} ${a.village} ${a.mainCrop} ${a.cropActivity} ${a.submissionId}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    return [...list].sort((a: any, b: any) => {
      const av = a[sortField] ?? '';
      const bv = b[sortField] ?? '';
      if (typeof av === 'number' && typeof bv === 'number') {
        return sortDir === 'asc' ? av - bv : bv - av;
      }
      return sortDir === 'asc'
        ? String(av).localeCompare(String(bv))
        : String(bv).localeCompare(String(av));
    });
  }, [activities, tableSearch, tableStatusFilter, sortField, sortDir]);

  const filteredMatching = useMemo(() => {
    const q = tableSearch.trim().toLowerCase();
    return matchingRows.filter((m) => {
      if (cluster !== 'ALL' && m.cluster.toLowerCase() !== cluster.toLowerCase()) return false;
      if (gp !== 'ALL' && m.gp.toLowerCase() !== gp.toLowerCase()) return false;
      if (village !== 'ALL' && m.village.toLowerCase() !== village.toLowerCase()) return false;
      if (tableStatusFilter !== 'ALL' && m.matchingStatus !== tableStatusFilter && m.sourceForm !== tableStatusFilter) {
        return false;
      }
      if (q) {
        const hay = `${m.submissionId} ${m.householdId} ${m.farmerName} ${m.village} ${m.sourceForm} ${m.issueType} ${m.reviewRemarks}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [matchingRows, cluster, gp, village, tableSearch, tableStatusFilter]);

  const filteredSitesList = useMemo(() => {
    const q = siteSearch.trim().toLowerCase();
    return sites.filter((s) => {
      if (siteVerFilter !== 'ALL' && s.verificationStatus !== siteVerFilter) return false;
      if (q) {
        const hay = `${s.siteCode} ${s.siteName} ${s.cluster} ${s.gp} ${s.village} ${s.completionStatus}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [sites, siteSearch, siteVerFilter]);

  // Pagination helpers for active MIS sub-table
  const activeMisRows =
    misSubTab === 'registrations'
      ? filteredRegistrations
      : misSubTab === 'activities'
        ? filteredActivities
        : filteredMatching;
  const totalPages = Math.max(1, Math.ceil(activeMisRows.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pagedStart = (safePage - 1) * pageSize;

  // Exports
  const exportCurrentMisTable = (format: 'csv' | 'excel') => {
    const stamp = new Date().toISOString().slice(0, 10);
    if (misSubTab === 'registrations') {
      const headers = [
        'Beneficiary ID',
        'Household ID',
        'Farmer Name',
        'Cluster',
        'GP',
        'Village',
        'Irrigation Site',
        'Physical Extent (Ac)',
        'Financial Year',
        'Season',
        'Cultivated Area (Ac)',
        'Main Crop',
        'Registration Date',
        'NF Register Status',
        'Activity Status',
      ];
      const rows = filteredRegistrations.map((r) => [
        r.beneficiaryId || '—',
        r.householdId || 'Missing',
        r.farmerName,
        r.cluster,
        r.gp,
        r.village,
        r.irrigationSiteName || 'Not Assigned',
        r.physicalIrrigatedAreaAcres ?? '',
        r.financialYear,
        r.season,
        r.registeredAreaAcres,
        r.mainCrop,
        r.registrationDate || '—',
        r.nfRegisterStatus || 'Registered',
        r.activitySubmissionStatus,
      ]);
      if (format === 'csv') {
        downloadCsvFile(`bhamini_wc_irrigation_farmers_${stamp}.csv`, headers, rows);
      } else {
        downloadExcelFile(`bhamini_wc_irrigation_farmers_${stamp}.xls`, 'Irrigation Farmers MIS', headers, rows);
      }
    } else if (misSubTab === 'activities') {
      const headers = [
        'ODK Submission ID',
        'Household ID',
        'Farmer Name',
        'Financial Year',
        'Season',
        'Crop',
        'Crop Activity',
        'Crop Stage',
        'Area (Acres)',
        'Harvest Quantity (Qntl)',
        'Activity Submission Date',
        'GPS',
        'Data Quality Status',
        'Data Quality Flags',
      ];
      const rows = filteredActivities.map((a) => [
        a.submissionId,
        a.householdId || a.rawFarmerNameField || 'Missing',
        a.farmerName,
        a.financialYear,
        a.season,
        a.mainCrop,
        a.cropActivity,
        a.cropStage || '—',
        a.cultivatedAreaAcres,
        a.totalHarvestYieldQntl,
        a.activityDate,
        a.latitude != null && a.longitude != null ? `${a.latitude}, ${a.longitude}` : 'No GPS',
        a.dataQualityStatus,
        a.dataQualityFlags.join('; '),
      ]);
      if (format === 'csv') {
        downloadCsvFile(`bhamini_wc_crop_activities_${stamp}.csv`, headers, rows);
      } else {
        downloadExcelFile(`bhamini_wc_crop_activities_${stamp}.xls`, 'Crop Activities', headers, rows);
      }
    } else {
      const headers = [
        'ODK Submission ID',
        'Household ID',
        'Farmer Name',
        'Village',
        'Source Form',
        'Matching Status',
        'Issue Type',
        'Review Remarks',
      ];
      const rows = filteredMatching.map((m) => [
        m.submissionId,
        m.householdId,
        m.farmerName,
        m.village,
        m.sourceForm,
        m.matchingStatus,
        m.issueType,
        m.reviewRemarks,
      ]);
      if (format === 'csv') {
        downloadCsvFile(`bhamini_wc_matching_review_${stamp}.csv`, headers, rows);
      } else {
        downloadExcelFile(`bhamini_wc_matching_review_${stamp}.xls`, 'Matching Review', headers, rows);
      }
    }
  };

  const openCreateSiteModal = () => {
    const nextNum = sites.length + 1;
    setEditingSiteCode('');
    setSiteForm({
      siteCode: `WC-BHM-${String(nextNum).padStart(3, '0')}`,
      siteName: '',
      cluster: dashboard?.filterOptions.clusters[0] || '',
      gp: '',
      village: '',
      physicalIrrigatedAreaAcres: '',
      latitude: '',
      longitude: '',
      completionDate: '',
      completionStatus: 'Ongoing',
      verificationStatus: 'Provisional',
      householdIdsText: '',
      remarks: '',
    });
    setSiteModalMode('create');
  };

  const openEditSiteModal = (site: SiteRecord) => {
    setEditingSiteCode(site.siteCode);
    setSiteForm({
      siteCode: site.siteCode,
      siteName: site.siteName,
      cluster: site.cluster,
      gp: site.gp,
      village: site.village,
      physicalIrrigatedAreaAcres: String(site.physicalIrrigatedAreaAcres || ''),
      latitude: site.latitude != null ? String(site.latitude) : '',
      longitude: site.longitude != null ? String(site.longitude) : '',
      completionDate: site.completionDate || '',
      completionStatus: site.completionStatus,
      verificationStatus: site.verificationStatus,
      householdIdsText: site.householdIds.join(', '),
      remarks: site.remarks || '',
    });
    setSiteModalMode('edit');
  };

  const handleSaveSite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!writeEnabled || !canEditSites) return;
    setSubmittingSite(true);
    setActionBanner(null);
    try {
      const hhList = siteForm.householdIdsText
        .split(/[\s,;]+/)
        .map((s) => s.trim())
        .filter(Boolean);

      const url =
        siteModalMode === 'create'
          ? '/api/water-collective/sites'
          : `/api/water-collective/sites/${encodeURIComponent(editingSiteCode)}`;
      const method = siteModalMode === 'create' ? 'POST' : 'PUT';

      const res = await fetch(url, {
        method,
        headers: authHeaders,
        body: JSON.stringify({
          siteCode: siteForm.siteCode,
          siteName: siteForm.siteName,
          cluster: siteForm.cluster,
          gp: siteForm.gp,
          village: siteForm.village,
          physicalIrrigatedAreaAcres: parseFloat(siteForm.physicalIrrigatedAreaAcres) || 0,
          latitude: siteForm.latitude.trim() ? parseFloat(siteForm.latitude) : null,
          longitude: siteForm.longitude.trim() ? parseFloat(siteForm.longitude) : null,
          completionDate: siteForm.completionDate,
          completionStatus: siteForm.completionStatus,
          verificationStatus: siteForm.verificationStatus,
          householdIds: hhList,
          remarks: siteForm.remarks,
        }),
      });
      const j = await res.json();
      if (!res.ok || !j.success) {
        throw new Error(j?.error || 'Server did not confirm spreadsheet update.');
      }

      setSiteModalMode(null);
      setActionBanner({ type: 'success', text: j.message || 'Site saved to Irrigation Master Sheet.' });
      await fetchAllViews();
    } catch (err: any) {
      setActionBanner({
        type: 'error',
        text: err?.message || 'Failed to save irrigation site to spreadsheet.',
      });
    } finally {
      setSubmittingSite(false);
    }
  };

  const handleApproveMatching = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewTarget || !writeEnabled || !canEditSites) return;
    setSubmittingReview(true);
    setActionBanner(null);
    try {
      const res = await fetch(
        `/api/water-collective/matching-review/${encodeURIComponent(reviewTarget.submissionId)}`,
        {
          method: 'PUT',
          headers: authHeaders,
          body: JSON.stringify({
            sourceForm: reviewTarget.sourceForm,
            verifiedHouseholdId: reviewHhInput.trim(),
            reviewRemarks: reviewRemarksInput.trim(),
          }),
        }
      );
      const j = await res.json();
      if (!res.ok || !j.success) {
        throw new Error(j?.error || 'Server did not confirm matching correction.');
      }
      setReviewTarget(null);
      setActionBanner({ type: 'success', text: j.message || 'Matching correction saved.' });
      await fetchAllViews();
    } catch (err: any) {
      setActionBanner({
        type: 'error',
        text: err?.message || 'Failed to save matching correction.',
      });
    } finally {
      setSubmittingReview(false);
    }
  };

  // Loading skeleton
  if (loading && !dashboard) {
    return (
      <div className="p-6 space-y-6">
        <div className="h-8 w-80 bg-slate-200 dark:bg-slate-800 rounded animate-pulse" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="h-28 bg-slate-100 dark:bg-slate-800/70 rounded-xl animate-pulse" />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="h-72 bg-slate-100 dark:bg-slate-800/70 rounded-xl animate-pulse" />
          <div className="h-72 bg-slate-100 dark:bg-slate-800/70 rounded-xl animate-pulse" />
        </div>
      </div>
    );
  }

  if (error && !dashboard) {
    return (
      <div className="p-6">
        <div className="bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-900/60 rounded-xl p-6 max-w-2xl">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
            <div className="space-y-3">
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                Unable to load Water Collective monitoring data
              </h3>
              <p className="text-sm text-slate-600 dark:text-slate-300">{error}</p>
              <button
                type="button"
                onClick={fetchAllViews}
                className="px-4 py-2 text-xs font-medium text-white bg-slate-900 dark:bg-teal-600 rounded-lg hover:bg-slate-800 transition-colors"
              >
                Retry Connection
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const meta = dashboard?.metadata;
  const kpis = dashboard?.kpis;
  const charts = dashboard?.charts;
  const opts = dashboard?.filterOptions;

  return (
    <div className={`${embedded ? 'p-4 sm:p-6' : 'max-w-[1440px] mx-auto px-4 sm:px-6 pb-16'} space-y-6`}>
      {/* Header & Data Freshness Strip */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div>
          {onBack && !embedded && (
            <button
              type="button"
              onClick={onBack}
              className="text-xs font-medium text-slate-500 hover:text-slate-900 dark:hover:text-white mb-2 inline-flex items-center gap-1"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              Back to Dashboards
            </button>
          )}
          <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Water Collective (Irrigation) Monitoring
          </h2>
          <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            <span className="font-medium text-teal-700 dark:text-teal-400">
              Scope: {meta?.blockScope || 'Bhamini'} · Water Collective Only ({meta?.irrigationUniqueBeneficiaries ?? meta?.irrigationUniqueHouseholds ?? 0} Beneficiaries)
            </span>
            <span aria-hidden="true">·</span>
            <span>ODK Central (Project {meta?.odkProjectId || '3'}): {formatTimestamp(meta?.lastOdkRefreshAt)}</span>
            <span aria-hidden="true">·</span>
            <span>Master Sheet: {formatTimestamp(meta?.lastSheetRefreshAt)}</span>
            {meta && ((meta.excludedNfRegisterNonWaterCollective ?? 0) > 0 || (meta.excludedNfActivitiesNonWaterCollective ?? 0) > 0) && (
              <>
                <span aria-hidden="true">·</span>
                <span>
                  Non-WC Bhamini excluded: {meta.excludedNfRegisterNonWaterCollective ?? 0} reg / {meta.excludedNfActivitiesNonWaterCollective ?? 0} act
                </span>
              </>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleForceRefresh}
            disabled={refreshing}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            {refreshing ? 'Refreshing...' : 'Refresh Live Data'}
          </button>
        </div>
      </div>

      {/* Action feedback banner */}
      {actionBanner && (
        <div
          className={`px-4 py-3 rounded-xl border text-xs flex items-center justify-between gap-3 ${
            actionBanner.type === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-900 text-emerald-800 dark:text-emerald-300'
              : 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-900 text-rose-800 dark:text-rose-300'
          }`}
        >
          <div className="flex items-center gap-2">
            {actionBanner.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 shrink-0" />
            )}
            <span>{actionBanner.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setActionBanner(null)}
            className="p-1 hover:opacity-75"
            aria-label="Dismiss notification"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Primary Section Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800/80 rounded-lg border border-slate-200 dark:border-slate-700">
          {(
            [
              { id: 'management', label: 'Management Impact' },
              { id: 'mis', label: 'MIS Monitoring' },
              { id: 'sites', label: `Irrigation Sites (${sites.length})` },
              { id: 'data-quality', label: 'Data Quality' },
              { id: 'map', label: 'GIS Map' },
            ] as Array<{ id: MainTab; label: string }>
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                activeTab === t.id
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="text-xs text-slate-500 dark:text-slate-400">
          Spreadsheet Mode:{' '}
          <span className={writeEnabled ? 'text-emerald-700 dark:text-emerald-400 font-medium' : 'text-amber-700 dark:text-amber-400 font-medium'}>
            {writeEnabled ? 'Write Enabled (Authorized Apps Script)' : 'Read-Only (Published CSV)'}
          </span>
        </div>
      </div>

      {/* Synchronized Global Filter Bar (shown on Management, MIS, and Map tabs) */}
      {(activeTab === 'management' || activeTab === 'mis' || activeTab === 'map') && opts && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                Financial Year
              </label>
              <select
                value={fy}
                onChange={(e) => setFy(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
              >
                <option value="ALL">All Financial Years</option>
                {opts.financialYears.map((v) => (
                  <option key={v} value={v}>{v}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                Season
              </label>
              <select
                value={season}
                onChange={(e) => setSeason(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
              >
                <option value="ALL">All Seasons</option>
                {opts.seasons.map((v) => (
                  <option key={v} value={v}>{v}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                Cluster
              </label>
              <select
                value={cluster}
                onChange={(e) => {
                  setCluster(e.target.value);
                  setGp('ALL');
                  setVillage('ALL');
                }}
                className="w-full px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
              >
                <option value="ALL">All Clusters</option>
                {opts.clusters.map((v) => (
                  <option key={v} value={v}>{v}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                Gram Panchayat
              </label>
              <select
                value={gp}
                onChange={(e) => {
                  setGp(e.target.value);
                  setVillage('ALL');
                }}
                className="w-full px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
              >
                <option value="ALL">All GPs</option>
                {opts.gps.map((v) => (
                  <option key={v} value={v}>{v}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                Village
              </label>
              <select
                value={village}
                onChange={(e) => setVillage(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
              >
                <option value="ALL">All Villages</option>
                {opts.villages.map((v) => (
                  <option key={v} value={v}>{v}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                Irrigation Site
              </label>
              <select
                value={siteCode}
                onChange={(e) => setSiteCode(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
              >
                <option value="ALL">All Sites</option>
                {opts.sites.map((s) => (
                  <option key={s.siteCode} value={s.siteCode}>
                    {s.siteCode} · {s.village} ({s.verificationStatus})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                Main Crop
              </label>
              <select
                value={crop}
                onChange={(e) => setCrop(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
              >
                <option value="ALL">All Crops</option>
                {opts.crops.map((v) => (
                  <option key={v} value={v}>{v}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-slate-500 dark:text-slate-400">
              Default period: <span className="font-medium text-slate-700 dark:text-slate-200">{defaultPeriod.fy} · {defaultPeriod.season}</span>
            </span>
            <div className="flex items-center gap-3">
              {(fy !== defaultPeriod.fy || season !== defaultPeriod.season) && (
                <button
                  type="button"
                  onClick={() => {
                    setFy(defaultPeriod.fy);
                    setSeason(defaultPeriod.season);
                  }}
                  className="text-slate-600 dark:text-slate-300 font-medium hover:text-teal-700 dark:hover:text-teal-400 hover:underline whitespace-nowrap"
                >
                  Current Season ({defaultPeriod.season})
                </button>
              )}
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="inline-flex items-center gap-1 text-teal-700 dark:text-teal-400 font-medium hover:underline whitespace-nowrap"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Show All Seasons &amp; Reset
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 1: MANAGEMENT IMPACT DASHBOARD                                    */}
      {/* ===================================================================== */}
      {activeTab === 'management' && kpis && charts && (() => {
        const seasonsWithData = charts.seasonArea.filter((s) => s.registrations > 0 || s.registeredAreaAcres > 0);
        const isCurrentSeasonEmpty = season !== 'ALL' && kpis.totalSeasonalRegistrations === 0 && seasonsWithData.length > 0;
        const chartTooltipStyle = {
          backgroundColor: '#0f172a',
          border: '1px solid #334155',
          borderRadius: '8px',
          color: '#f8fafc',
          fontSize: '12px',
        };
        return (
        <div className="space-y-6">
          {isCurrentSeasonEmpty && (
            <div className="flex flex-wrap items-center justify-between gap-3 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/70 rounded-xl px-4 py-3 text-xs text-amber-900 dark:text-amber-200">
              <span>
                No NF- Register submissions recorded yet for <strong>{season}</strong> ({fy === 'ALL' ? 'All FYs' : fy}).
                Active cultivation data is available in{' '}
                <strong>
                  {seasonsWithData
                    .map((s) => `${s.season} (${s.registrations} farmers · ${s.registeredAreaAcres.toFixed(2)} Ac)`)
                    .join(', ')}
                </strong>
                .
              </span>
              <div className="flex items-center gap-2 shrink-0">
                {seasonsWithData.map((s) => (
                  <button
                    key={s.season}
                    type="button"
                    onClick={() => setSeason(s.season)}
                    className="px-2.5 py-1 rounded-lg bg-teal-600 hover:bg-teal-700 text-white font-medium transition-colors"
                  >
                    View {s.season}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setSeason('ALL')}
                  className="px-2.5 py-1 rounded-lg border border-amber-300 dark:border-amber-700 hover:bg-amber-100 dark:hover:bg-amber-900/40 font-medium transition-colors"
                >
                  All Seasons
                </button>
              </div>
            </div>
          )}

          {/* Executive KPI Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
            <KpiCard
              label="Total Irrigation Farmers"
              value={(kpis.totalIrrigationFarmers ?? kpis.totalVerifiedUniqueFarmers).toLocaleString()}
              tooltip="Total unique Water Collective irrigation farmers counted by Beneficiary ID from the Irrigation Master Sheet."
              tone="teal"
            />
            <KpiCard
              label="Seasonal Registered Farmers"
              value={(kpis.totalSeasonalRegisteredFarmers ?? kpis.totalSeasonalRegistrations).toLocaleString()}
              tooltip="Unique Water Collective farmers registered in NF- Register (cultivating crops) for the selected filters."
              tone="emerald"
            />
            <KpiCard
              label="Irrigation Sites"
              value={kpis.totalIrrigationSites.toLocaleString()}
              tooltip="Total Water Collective irrigation sites from IRRIGATION_DATA_URL."
            />
            <KpiCard
              label="Physical Irrigated Extent"
              value={`${kpis.totalPhysicalIrrigatedExtentAcres.toFixed(2)} Ac`}
              tooltip="Total physical irrigated area from the Irrigation Master Sheet."
              tone="teal"
            />
            <KpiCard
              label="Cultivated Area (NF-Register)"
              value={`${kpis.registeredSeasonalAreaAcres.toFixed(2)} Ac`}
              tooltip="Total area cultivated under Water Collective (NF- Register records represent cultivated crop area)."
              tone="emerald"
            />
            <KpiCard
              label="Activity Completion Rate"
              value={`${kpis.activitySubmissionCompletionPct}%`}
              tooltip="Share of seasonal registered Water Collective farmers with NF- Activities submissions."
              tone={kpis.activitySubmissionCompletionPct >= 70 ? 'emerald' : 'amber'}
            />
          </div>

          {/* Focused 2x2 Executive Charts Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Chart 1: Crop-wise cultivated area */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
              <div className="mb-4">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Crop-Wise Cultivated Area (Acres)
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Click any crop bar to filter the dashboard
                </p>
              </div>
              <div className="h-64">
                {charts.cropArea.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={charts.cropArea}
                      layout="vertical"
                      margin={{ left: 16, right: 16 }}
                      onClick={(state: any) => {
                        const clicked = state?.activeLabel;
                        if (clicked) setCrop(String(clicked));
                      }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="currentColor" strokeOpacity={0.14} horizontal={false} />
                      <XAxis type="number" tick={{ fontSize: 11, fill: '#94a3b8' }} stroke="#475569" />
                      <YAxis type="category" dataKey="crop" width={96} tick={{ fontSize: 11, fill: '#94a3b8' }} stroke="#475569" />
                      <Tooltip
                        contentStyle={chartTooltipStyle}
                        itemStyle={{ color: '#e2e8f0' }}
                        formatter={(val: any, name: any) =>
                          name === 'Cultivated Area (Ac)' ? [`${Number(val).toFixed(2)} Ac`, name] : [val, name]
                        }
                      />
                      <Legend wrapperStyle={{ fontSize: '12px' }} />
                      <Bar dataKey="areaAcres" name="Cultivated Area (Ac)" fill="#0f766e" radius={[0, 4, 4, 0]} cursor="pointer" />
                      <Bar dataKey="uniqueFarmers" name="Farmers" fill="#2563eb" radius={[0, 4, 4, 0]} cursor="pointer" />
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="h-full flex flex-col items-center justify-center text-center px-4 rounded-lg border border-dashed border-slate-200 dark:border-slate-700/80 bg-slate-50/50 dark:bg-slate-800/30">
                    <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
                      No crop registrations yet for {season === 'ALL' ? 'the selected filters' : `${season} (${fy === 'ALL' ? 'All FYs' : fy})`}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                      Crop-wise area appears once farmers submit NF- Register for the selected season.
                    </p>
                    {seasonsWithData.length > 0 && season !== 'ALL' && (
                      <div className="flex flex-wrap items-center justify-center gap-2 mt-3">
                        {seasonsWithData.map((s) => (
                          <button
                            key={s.season}
                            type="button"
                            onClick={() => setSeason(s.season)}
                            className="px-3 py-1.5 rounded-lg text-xs font-medium bg-teal-600 hover:bg-teal-700 text-white transition-colors"
                          >
                            View {s.season} ({s.registrations} farmers)
                          </button>
                        ))}
                        <button
                          type="button"
                          onClick={() => setSeason('ALL')}
                          className="px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                        >
                          Show All Seasons
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Chart 2: Cultivated Area vs Physical Irrigated Extent */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
              <div className="mb-4">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Cultivated Area vs. Physical Irrigated Extent
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  NF-Register cultivated area compared against total physical extent ({kpis.totalPhysicalIrrigatedExtentAcres.toFixed(2)} Ac)
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 items-center gap-4 h-64">
                <div className="h-56">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={charts.irrigationSources}
                        dataKey="areaAcres"
                        nameKey="source"
                        cx="50%"
                        cy="50%"
                        innerRadius={52}
                        outerRadius={82}
                        paddingAngle={2}
                      >
                        {charts.irrigationSources.map((_, idx) => (
                          <Cell key={idx} fill={idx === 0 ? '#0f766e' : '#cbd5e1'} />
                        ))}
                      </Pie>
                      <Tooltip
                        contentStyle={chartTooltipStyle}
                        itemStyle={{ color: '#e2e8f0' }}
                        formatter={(v: any) => `${Number(v).toFixed(2)} Ac`}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <div className="space-y-3 text-xs">
                  {charts.irrigationSources.map((item, idx) => (
                    <div key={item.source} className="pb-2.5 border-b border-slate-100 dark:border-slate-800 last:border-0">
                      <div className="flex items-center gap-2 font-medium text-slate-900 dark:text-slate-100">
                        <span
                          className="w-2.5 h-2.5 rounded-sm shrink-0"
                          style={{ backgroundColor: idx === 0 ? '#0f766e' : '#cbd5e1' }}
                        />
                        {item.source}
                      </div>
                      <div className="mt-1 text-slate-600 dark:text-slate-300 font-semibold tabular-nums">
                        {item.areaAcres.toFixed(2)} Ac · {item.uniqueFarmers} farmers
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Chart 3: Season-wise cultivated area & farmers */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
              <div className="mb-4">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Season-Wise Cultivated Area &amp; Farmers
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Comparison across Kharif, Rabi &amp; Summer ({fy === 'ALL' ? 'All FYs' : fy}) — click a season bar to filter
                </p>
              </div>
              <div className="h-64">
                {charts.seasonArea.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={charts.seasonArea}
                      onClick={(state: any) => {
                        const clicked = state?.activeLabel;
                        if (clicked) setSeason(String(clicked));
                      }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="currentColor" strokeOpacity={0.14} vertical={false} />
                      <XAxis dataKey="season" tick={{ fontSize: 11, fill: '#94a3b8' }} stroke="#475569" />
                      <YAxis tick={{ fontSize: 11, fill: '#94a3b8' }} stroke="#475569" />
                      <Tooltip contentStyle={chartTooltipStyle} itemStyle={{ color: '#e2e8f0' }} />
                      <Legend wrapperStyle={{ fontSize: '12px' }} />
                      <Bar dataKey="registeredAreaAcres" name="Cultivated Area (Ac)" fill="#0891b2" radius={[4, 4, 0, 0]} maxBarSize={64} cursor="pointer" />
                      <Bar dataKey="registrations" name="Registered Farmers" fill="#0f766e" radius={[4, 4, 0, 0]} maxBarSize={64} cursor="pointer" />
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="h-full flex items-center justify-center text-xs text-slate-500 dark:text-slate-400 rounded-lg border border-dashed border-slate-200 dark:border-slate-700/80">
                    No seasonal registration data available for the selected filters.
                  </div>
                )}
              </div>
            </div>

            {/* Chart 4: Financial Year-wise farmer participation */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
              <div className="mb-4">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Financial Year-Wise Farmer Participation
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Annual seasonal registered farmers vs. NF- Activities completed by Financial Year (all seasons)
                </p>
              </div>
              <div className="h-64">
                {charts.yearParticipation.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={charts.yearParticipation}
                      onClick={(state: any) => {
                        const clicked = state?.activeLabel;
                        if (clicked) setFy(String(clicked));
                      }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="currentColor" strokeOpacity={0.14} vertical={false} />
                      <XAxis dataKey="financialYear" tick={{ fontSize: 11, fill: '#94a3b8' }} stroke="#475569" />
                      <YAxis tick={{ fontSize: 11, fill: '#94a3b8' }} stroke="#475569" />
                      <Tooltip contentStyle={chartTooltipStyle} itemStyle={{ color: '#e2e8f0' }} />
                      <Legend wrapperStyle={{ fontSize: '12px' }} />
                      <Bar dataKey="uniqueFarmers" name="Seasonal Registered Farmers" fill="#2563eb" radius={[4, 4, 0, 0]} maxBarSize={64} cursor="pointer" />
                      <Bar dataKey="activitySubmitted" name="Activity Submitted" fill="#16a34a" radius={[4, 4, 0, 0]} maxBarSize={64} cursor="pointer" />
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="h-full flex items-center justify-center text-xs text-slate-500 dark:text-slate-400 rounded-lg border border-dashed border-slate-200 dark:border-slate-700/80">
                    No Financial Year participation data available for the selected filters.
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Embedded Leaflet Map */}
          <WaterCollectiveMap
            sites={dashboard.map.sites}
            plotMarkers={dashboard.map.plotMarkers}
            onSelectSite={(code) => setSiteCode(code)}
          />
        </div>
        );
      })()}

      {/* ===================================================================== */}
      {/* TAB 2: MIS MONITORING DASHBOARD                                       */}
      {/* ===================================================================== */}
      {activeTab === 'mis' && kpis && meta && (
        <div className="space-y-6">
          {/* Operational KPIs */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            <KpiCard
              label="Total Irrigation Farmers"
              value={kpis.mis.totalIrrigationFarmers ?? kpis.totalIrrigationFarmers ?? kpis.totalVerifiedUniqueFarmers}
              tooltip="Total unique Water Collective irrigation farmers by Beneficiary ID."
              tone="teal"
            />
            <KpiCard
              label="NF Register Completed"
              value={kpis.mis.totalMatchedFarmers}
              tooltip="Irrigation farmers with NF- Register submitted for the selected period."
              tone="emerald"
            />
            <KpiCard
              label="NF Register Pending"
              value={kpis.mis.nfRegisterPending ?? 0}
              tooltip="Irrigation farmers from Master Sheet who do not yet have an NF- Register submission for the selected period."
              tone={(kpis.mis.nfRegisterPending ?? 0) > 0 ? 'rose' : 'emerald'}
            />
            <KpiCard
              label="Activity Submitted"
              value={kpis.mis.activitySubmitted}
              tooltip="Registered Water Collective farmers with matching NF- Activities."
              tone="emerald"
            />
            <KpiCard
              label="Activity Pending"
              value={kpis.mis.activityPending}
              tooltip="Registered Water Collective farmers awaiting NF- Activities."
              tone={kpis.mis.activityPending > 0 ? 'amber' : 'emerald'}
            />
            <KpiCard
              label="Total NF Register Submissions"
              value={kpis.mis.totalNfRegisterSubmissions}
              tooltip="Total Water Collective NF- Register submissions matching the active filters."
            />
            <KpiCard
              label="Duplicate Submissions"
              value={kpis.mis.duplicateSubmissions}
              tooltip="Same HH ID + Financial Year + Season submitted more than once in NF- Register."
              tone={kpis.mis.duplicateSubmissions > 0 ? 'amber' : 'default'}
            />
            <KpiCard
              label="Unmatched / Needs Review"
              value={kpis.mis.totalUnmatchedRecords}
              tooltip="Submissions lacking a verified household ID or matching registration."
              tone={kpis.mis.totalUnmatchedRecords > 0 ? 'rose' : 'emerald'}
            />
            <KpiCard
              label="Last ODK Refresh"
              value={formatTimestamp(meta.lastOdkRefreshAt).split(',')[1]?.trim() || 'Live'}
              tooltip="Timestamp of the last successful paginated OData fetch from ODK Central."
            />
            <KpiCard
              label="Last Sheet Refresh"
              value={formatTimestamp(meta.lastSheetRefreshAt).split(',')[1]?.trim() || 'Live'}
              tooltip="Timestamp of the last successful fetch from IRRIGATION_DATA_URL and VILLAGES_DATA_URL."
            />
          </div>

          {/* Operational Tables Panel */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            {/* Sub-tab bar + Search + Exports */}
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
              <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700">
                <button
                  type="button"
                  onClick={() => {
                    setMisSubTab('registrations');
                    setTableStatusFilter('ALL');
                    setSortField('farmerName');
                  }}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    misSubTab === 'registrations'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                  }`}
                >
                  A. Irrigation Farmers &amp; NF Register ({filteredRegistrations.length})
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMisSubTab('activities');
                    setTableStatusFilter('ALL');
                    setSortField('activityDate');
                  }}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    misSubTab === 'activities'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                  }`}
                >
                  B. Crop &amp; Activity Details ({filteredActivities.length})
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMisSubTab('matching');
                    setTableStatusFilter('ALL');
                  }}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    misSubTab === 'matching'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                  }`}
                >
                  C. Farmer Matching Review ({filteredMatching.length})
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={tableSearch}
                    onChange={(e) => setTableSearch(e.target.value)}
                    placeholder="Search Beneficiary ID, HH ID, farmer..."
                    className="pl-8 pr-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 w-56"
                  />
                </div>

                <select
                  value={tableStatusFilter}
                  onChange={(e) => setTableStatusFilter(e.target.value)}
                  className="px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                >
                  <option value="ALL">All Statuses</option>
                  {misSubTab === 'registrations' && (
                    <>
                      <option value="NF Register Pending">NF Register Pending</option>
                      <option value="Registered">NF Register Completed</option>
                      <option value="Activity Submitted">Activity Submitted</option>
                      <option value="Activity Pending">Activity Pending</option>
                      <option value="Duplicate">Duplicate</option>
                    </>
                  )}
                  {misSubTab === 'activities' && (
                    <>
                      <option value="Valid">DQ: Valid</option>
                      <option value="Warning">DQ: Warning</option>
                      <option value="Needs Review">DQ: Needs Review</option>
                      <option value="harvesting">Activity: Harvesting</option>
                      <option value="bio_inputs_application">Activity: Bio-Inputs</option>
                      <option value="weeding">Activity: Weeding</option>
                      <option value="cce">Activity: CCE</option>
                      <option value="pests_diseases_observed">Activity: Pests &amp; Diseases</option>
                    </>
                  )}
                  {misSubTab === 'matching' && (
                    <>
                      <option value="Needs Review">Needs Review</option>
                      <option value="Unmatched">Unmatched</option>
                      <option value="Duplicate">Duplicate</option>
                      <option value="NF- Register">Form: NF- Register</option>
                      <option value="NF- Activities">Form: NF- Activities</option>
                    </>
                  )}
                </select>

                <button
                  type="button"
                  onClick={() => exportCurrentMisTable('csv')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  Export CSV
                </button>
                <button
                  type="button"
                  onClick={() => exportCurrentMisTable('excel')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  Export Excel
                </button>
              </div>
            </div>

            {/* Table A: Full Irrigation Farmers List & NF Register Status */}
            {misSubTab === 'registrations' && (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300">
                      {[
                        { key: 'beneficiaryId', label: 'Beneficiary ID' },
                        { key: 'householdId', label: 'Household ID' },
                        { key: 'farmerName', label: 'Farmer Name' },
                        { key: 'village', label: 'Village' },
                        { key: 'physicalIrrigatedAreaAcres', label: 'Extent (Ac)' },
                        { key: 'financialYear', label: 'FY' },
                        { key: 'season', label: 'Season' },
                        { key: 'nfRegisterStatus', label: 'NF Register Status' },
                        { key: 'registeredAreaAcres', label: 'Cultivated (Ac)' },
                        { key: 'mainCrop', label: 'Main Crop' },
                        { key: 'registrationDate', label: 'Reg. Date' },
                        { key: 'activitySubmissionStatus', label: 'Activity Status' },
                      ].map((col) => (
                        <th key={col.key} className="px-3 py-2.5 font-semibold whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => toggleSort(col.key)}
                            className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white"
                          >
                            {col.label}
                            <ArrowUpDown className="w-3 h-3 opacity-50" />
                          </button>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {filteredRegistrations.slice(pagedStart, pagedStart + pageSize).map((r) => {
                      const isPendingNf = r.nfRegisterStatus === 'NF Register Pending';
                      return (
                        <tr
                          key={r.submissionId}
                          className={`hover:bg-slate-50 dark:hover:bg-slate-800/40 ${
                            isPendingNf ? 'bg-rose-50/30 dark:bg-rose-950/10' : ''
                          }`}
                        >
                          <td className="px-3 py-2.5 font-mono text-[11px] text-slate-700 dark:text-slate-300 whitespace-nowrap">
                            {r.beneficiaryId || '—'}
                          </td>
                          <td className="px-3 py-2.5 font-mono text-[11px] text-slate-600 dark:text-slate-400 whitespace-nowrap">
                            {r.householdId || 'Missing'}
                          </td>
                          <td className="px-3 py-2.5 font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                            {r.farmerName}
                          </td>
                          <td className="px-3 py-2.5 text-slate-600 dark:text-slate-300 whitespace-nowrap">{r.village}</td>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums whitespace-nowrap">
                            {r.physicalIrrigatedAreaAcres != null ? r.physicalIrrigatedAreaAcres.toFixed(2) : '—'}
                          </td>
                          <td className="px-3 py-2.5 whitespace-nowrap tabular-nums">
                            {r.financialYear}
                            {r.yearDerived && (
                              <span className="ml-1 text-amber-600 text-[10px]" title="Year derived from date">
                                (derived)
                              </span>
                            )}
                          </td>
                          <td className="px-3 py-2.5 whitespace-nowrap">{r.season}</td>
                          <td className="px-3 py-2.5 whitespace-nowrap">
                            <StatusText value={r.nfRegisterStatus || 'Registered'} />
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums whitespace-nowrap">
                            {isPendingNf ? '—' : r.registeredAreaAcres.toFixed(2)}
                          </td>
                          <td className="px-3 py-2.5 whitespace-nowrap">{r.mainCrop}</td>
                          <td className="px-3 py-2.5 font-mono text-[11px] whitespace-nowrap">{r.registrationDate || '—'}</td>
                          <td className="px-3 py-2.5 whitespace-nowrap">
                            <StatusText value={r.activitySubmissionStatus} />
                          </td>
                        </tr>
                      );
                    })}
                    {filteredRegistrations.length === 0 && (
                      <tr>
                        <td colSpan={12} className="px-4 py-10 text-center text-slate-500">
                          No Irrigation farmers match the current filters.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            )}

            {/* Table B: Crop & Activity Details (with expandable repeat-group rows) */}
            {misSubTab === 'activities' && (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300">
                      <th className="px-2 py-2.5 w-7" />
                      {[
                        { key: 'householdId', label: 'Household ID' },
                        { key: 'farmerName', label: 'Farmer Name' },
                        { key: 'financialYear', label: 'FY' },
                        { key: 'season', label: 'Season' },
                        { key: 'mainCrop', label: 'Crop' },
                        { key: 'cropActivity', label: 'Crop Activity' },
                        { key: 'cropStage', label: 'Crop Stage' },
                        { key: 'cultivatedAreaAcres', label: 'Area (Ac)' },
                        { key: 'totalHarvestYieldQntl', label: 'Harvest Qty (Qntl)' },
                        { key: 'activityDate', label: 'Submission Date' },
                        { key: 'latitude', label: 'GPS' },
                        { key: 'dataQualityStatus', label: 'Data Quality' },
                      ].map((col) => (
                        <th key={col.key} className="px-3 py-2.5 font-semibold whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => toggleSort(col.key)}
                            className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white"
                          >
                            {col.label}
                            <ArrowUpDown className="w-3 h-3 opacity-50" />
                          </button>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {filteredActivities.slice(pagedStart, pagedStart + pageSize).map((a) => {
                      const hasRepeats = a.harvestRecords.length > 0 || a.bioInputRecords.length > 0;
                      const isExpanded = expandedActivityId === a.submissionId;
                      return (
                        <React.Fragment key={a.submissionId}>
                          <tr className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                            <td className="px-2 py-2.5 text-center">
                              {hasRepeats && (
                                <button
                                  type="button"
                                  onClick={() => setExpandedActivityId(isExpanded ? null : a.submissionId)}
                                  className="p-0.5 text-slate-500 hover:text-slate-900"
                                  title="Inspect repeat-group harvest / bio-input rows"
                                >
                                  {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                                </button>
                              )}
                            </td>
                            <td className="px-3 py-2.5 font-mono text-[11px] whitespace-nowrap">
                              {a.householdId || a.rawFarmerNameField || 'Missing'}
                            </td>
                            <td className="px-3 py-2.5 font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                              {a.farmerName}
                            </td>
                            <td className="px-3 py-2.5 whitespace-nowrap tabular-nums">
                              {a.financialYear}
                              {a.yearDerived && (
                                <span className="ml-1 text-amber-600 text-[10px]" title="Missing year in ODK; derived from date">
                                  (derived)
                                </span>
                              )}
                            </td>
                            <td className="px-3 py-2.5 whitespace-nowrap">{a.season}</td>
                            <td className="px-3 py-2.5 whitespace-nowrap">{a.mainCrop}</td>
                            <td className="px-3 py-2.5 whitespace-nowrap">{a.cropActivity}</td>
                            <td className="px-3 py-2.5 whitespace-nowrap">{a.cropStage || '—'}</td>
                            <td className="px-3 py-2.5 text-right font-mono tabular-nums whitespace-nowrap">
                              {a.cultivatedAreaAcres.toFixed(2)}
                            </td>
                            <td className="px-3 py-2.5 text-right font-mono tabular-nums whitespace-nowrap">
                              {a.totalHarvestYieldQntl > 0 ? a.totalHarvestYieldQntl.toFixed(2) : '—'}
                            </td>
                            <td className="px-3 py-2.5 font-mono text-[11px] whitespace-nowrap">{a.activityDate || '—'}</td>
                            <td className="px-3 py-2.5 font-mono text-[11px] text-slate-500 whitespace-nowrap">
                              {a.latitude != null && a.longitude != null
                                ? `${a.latitude.toFixed(4)}, ${a.longitude.toFixed(4)}`
                                : 'No GPS'}
                            </td>
                            <td className="px-3 py-2.5 whitespace-nowrap" title={a.dataQualityFlags.join(', ')}>
                              <StatusText value={a.dataQualityStatus} />
                            </td>
                          </tr>
                          {isExpanded && hasRepeats && (
                            <tr className="bg-slate-50/70 dark:bg-slate-800/30">
                              <td colSpan={13} className="px-6 py-3 space-y-2">
                                <div className="text-[11px] font-mono text-slate-500">
                                  Submission ID: {a.submissionId}
                                </div>
                                {a.harvestRecords.length > 0 && (
                                  <div>
                                    <div className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                                      Harvesting Repeat Group ({a.harvestRecords.length} entries)
                                    </div>
                                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                                      {a.harvestRecords.map((h) => (
                                        <div
                                          key={h.repeatId}
                                          className="p-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded text-[11px] tabular-nums"
                                        >
                                          <div className="font-medium text-slate-900 dark:text-slate-100">
                                            {h.cropHarvested || 'Crop'} ({h.cropType || 'main'})
                                          </div>
                                          <div className="text-slate-500">
                                            Yield: {h.yieldQntl} Qntl · Date: {h.dateHarvest || '—'}
                                          </div>
                                        </div>
                                      ))}
                                    </div>
                                  </div>
                                )}
                                {a.bioInputRecords.length > 0 && (
                                  <div>
                                    <div className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                                      Bio-Input Application Repeat Group ({a.bioInputRecords.length} entries)
                                    </div>
                                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                                      {a.bioInputRecords.map((b) => (
                                        <div
                                          key={b.repeatId}
                                          className="p-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded text-[11px] tabular-nums"
                                        >
                                          <div className="font-medium text-slate-900 dark:text-slate-100">
                                            {b.inputsApplied || 'Bio-input'}
                                          </div>
                                          <div className="text-slate-500">
                                            Qty: {b.quantity ?? '—'} · Source: {b.source || '—'} · Date: {b.applicationDate || '—'}
                                          </div>
                                        </div>
                                      ))}
                                    </div>
                                  </div>
                                )}
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      );
                    })}
                    {filteredActivities.length === 0 && (
                      <tr>
                        <td colSpan={13} className="px-4 py-10 text-center text-slate-500">
                          No Bhamini NF- Activities records match the current filters.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            )}

            {/* Table C: Farmer Matching Review */}
            {misSubTab === 'matching' && (
              <div>
                {!writeEnabled && (
                  <div className="px-4 py-2.5 bg-amber-50 dark:bg-amber-950/30 border-b border-amber-200 dark:border-amber-900/50 text-xs text-amber-800 dark:text-amber-300 flex items-center gap-2">
                    <Lock className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      Read-only review mode: You can inspect and export all records needing manual matching. Permanent approval requires configuring WATER_COLLECTIVE_SCRIPT_URL on the server.
                    </span>
                  </div>
                )}
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300">
                        <th className="px-3 py-2.5 font-semibold whitespace-nowrap">ODK Submission ID</th>
                        <th className="px-3 py-2.5 font-semibold whitespace-nowrap">Household ID</th>
                        <th className="px-3 py-2.5 font-semibold whitespace-nowrap">Farmer Name</th>
                        <th className="px-3 py-2.5 font-semibold whitespace-nowrap">Village</th>
                        <th className="px-3 py-2.5 font-semibold whitespace-nowrap">Source Form</th>
                        <th className="px-3 py-2.5 font-semibold whitespace-nowrap">Matching Status</th>
                        <th className="px-3 py-2.5 font-semibold">Review Remarks & Suggested Matches</th>
                        {canEditSites && <th className="px-3 py-2.5 font-semibold whitespace-nowrap">Action</th>}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {filteredMatching.slice(pagedStart, pagedStart + pageSize).map((m) => (
                        <tr key={`${m.sourceForm}-${m.submissionId}`} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                          <td className="px-3 py-2.5 font-mono text-[11px] text-slate-600 dark:text-slate-400 max-w-[160px] truncate" title={m.submissionId}>
                            {m.submissionId}
                          </td>
                          <td className="px-3 py-2.5 font-mono text-[11px] whitespace-nowrap">{m.householdId}</td>
                          <td className="px-3 py-2.5 font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                            {m.farmerName}
                          </td>
                          <td className="px-3 py-2.5 whitespace-nowrap">{m.village}</td>
                          <td className="px-3 py-2.5 whitespace-nowrap">{m.sourceForm}</td>
                          <td className="px-3 py-2.5 whitespace-nowrap">
                            <StatusText value={m.matchingStatus} />
                          </td>
                          <td className="px-3 py-2.5 text-slate-600 dark:text-slate-300 max-w-md">
                            <div className="font-medium text-slate-800 dark:text-slate-200">{m.issueType}</div>
                            <div className="text-[11px] text-slate-500 mt-0.5">{m.reviewRemarks}</div>
                            {m.suggestedMatches.length > 0 && (
                              <div className="mt-1 text-[11px] text-teal-700 dark:text-teal-400">
                                Candidates:{' '}
                                {m.suggestedMatches
                                  .map((s) => `${s.farmerName} (${s.householdId})`)
                                  .join(' · ')}
                              </div>
                            )}
                          </td>
                          {canEditSites && (
                            <td className="px-3 py-2.5 whitespace-nowrap">
                              <button
                                type="button"
                                disabled={!writeEnabled}
                                onClick={() => {
                                  setReviewTarget(m);
                                  setReviewHhInput(m.suggestedMatches[0]?.householdId || '');
                                  setReviewRemarksInput('');
                                }}
                                title={writeEnabled ? 'Approve verified Household ID' : 'Configure spreadsheet write permissions to save approvals'}
                                className="px-2.5 py-1 text-xs font-medium text-teal-700 dark:text-teal-400 border border-teal-200 dark:border-teal-800 rounded hover:bg-teal-50 dark:hover:bg-teal-950/40 disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap"
                              >
                                {writeEnabled ? 'Review & Link' : 'Read-Only'}
                              </button>
                            </td>
                          )}
                        </tr>
                      ))}
                      {filteredMatching.length === 0 && (
                        <tr>
                          <td colSpan={canEditSites ? 8 : 7} className="px-4 py-10 text-center text-slate-500">
                            No records currently pending manual matching review.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* Pagination Footer */}
            <div className="px-4 py-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
              <div className="tabular-nums">
                Showing {activeMisRows.length === 0 ? 0 : pagedStart + 1}–{Math.min(pagedStart + pageSize, activeMisRows.length)} of{' '}
                {activeMisRows.length.toLocaleString()} records
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="p-1.5 border border-slate-200 dark:border-slate-700 rounded hover:bg-slate-50 disabled:opacity-40"
                  aria-label="Previous page"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <span className="tabular-nums">
                  Page {safePage} of {totalPages}
                </span>
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="p-1.5 border border-slate-200 dark:border-slate-700 rounded hover:bg-slate-50 disabled:opacity-40"
                  aria-label="Next page"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 3: IRRIGATION SITES MANAGEMENT                                    */}
      {/* ===================================================================== */}
      {activeTab === 'sites' && (
        <div className="space-y-4">
          {/* Transparent Write-Capability Notice */}
          {!writeEnabled && (
            <div className="bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/60 rounded-xl p-4 space-y-2">
              <div className="flex items-start gap-2.5">
                <Lock className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" />
                <div className="space-y-1.5 text-xs text-amber-900 dark:text-amber-200">
                  <div className="font-semibold">
                    Irrigation Sites Management is currently in Read-Only Mode
                  </div>
                  <p className="text-amber-800 dark:text-amber-300 leading-relaxed">
                    {writeModeReason} No edits are simulated or saved in memory. To enable permanent site creation, verification, and farmer-to-site mapping directly on your Google Spreadsheet, deploy a Google Apps Script web app on the Irrigation Master Sheet and set <code className="font-mono font-semibold">WATER_COLLECTIVE_SCRIPT_URL</code> in server environment variables.
                  </p>
                  <div className="pt-1 text-[11px] text-amber-800 dark:text-amber-300">
                    Recommended spreadsheet columns:{' '}
                    <span className="font-mono">{RECOMMENDED_SHEET_COLUMNS.join(', ')}</span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Controls */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={siteSearch}
                    onChange={(e) => setSiteSearch(e.target.value)}
                    placeholder="Search site code, village, GP..."
                    className="pl-8 pr-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 w-56"
                  />
                </div>
                <select
                  value={siteVerFilter}
                  onChange={(e) => setSiteVerFilter(e.target.value as any)}
                  className="px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                >
                  <option value="ALL">All Verification Statuses</option>
                  <option value="Verified">Verified Only</option>
                  <option value="Provisional">Provisional Only</option>
                </select>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const headers = [
                      'Site Code',
                      'Site Name',
                      'Cluster',
                      'GP',
                      'Village',
                      'Farmer Count',
                      'Physical Extent (Acres)',
                      'Latitude',
                      'Longitude',
                      'Completion Date',
                      'Completion Status',
                      'Verification Status',
                    ];
                    const rows = filteredSitesList.map((s) => [
                      s.siteCode,
                      s.siteName,
                      s.cluster,
                      s.gp,
                      s.village,
                      s.farmerCount,
                      s.physicalIrrigatedAreaAcres,
                      s.latitude ?? '',
                      s.longitude ?? '',
                      s.completionDate,
                      s.completionStatus,
                      s.verificationStatus,
                    ]);
                    downloadCsvFile(`bhamini_wc_irrigation_sites_${new Date().toISOString().slice(0, 10)}.csv`, headers, rows);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  Export Sites CSV
                </button>

                {canEditSites && (
                  <button
                    type="button"
                    disabled={!writeEnabled}
                    onClick={openCreateSiteModal}
                    title={writeEnabled ? 'Add new irrigation site to Google Spreadsheet' : 'Configure WATER_COLLECTIVE_SCRIPT_URL to enable adding sites'}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add Irrigation Site
                  </button>
                )}
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300">
                    <th className="px-3 py-2.5 font-semibold whitespace-nowrap">Site Code</th>
                    <th className="px-3 py-2.5 font-semibold whitespace-nowrap">Site Name</th>
                    <th className="px-3 py-2.5 font-semibold whitespace-nowrap">Cluster</th>
                    <th className="px-3 py-2.5 font-semibold whitespace-nowrap">GP</th>
                    <th className="px-3 py-2.5 font-semibold whitespace-nowrap">Village</th>
                    <th className="px-3 py-2.5 font-semibold text-right whitespace-nowrap">Farmers</th>
                    <th className="px-3 py-2.5 font-semibold text-right whitespace-nowrap">Physical Extent (Ac)</th>
                    <th className="px-3 py-2.5 font-semibold whitespace-nowrap">Site GPS</th>
                    <th className="px-3 py-2.5 font-semibold whitespace-nowrap">Completion Date</th>
                    <th className="px-3 py-2.5 font-semibold whitespace-nowrap">Completion</th>
                    <th className="px-3 py-2.5 font-semibold whitespace-nowrap">Verification</th>
                    {canEditSites && <th className="px-3 py-2.5 font-semibold whitespace-nowrap">Action</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredSitesList.map((s) => (
                    <tr key={s.siteCode} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="px-3 py-2.5 font-mono text-[11px] font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                        {s.siteCode}
                      </td>
                      <td className="px-3 py-2.5 font-medium text-slate-900 dark:text-slate-100">
                        <div>{s.siteName}</div>
                        {s.remarks && <div className="text-[11px] text-slate-500 mt-0.5">{s.remarks}</div>}
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap">{s.cluster}</td>
                      <td className="px-3 py-2.5 whitespace-nowrap">{s.gp}</td>
                      <td className="px-3 py-2.5 whitespace-nowrap">{s.village}</td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums whitespace-nowrap">{s.farmerCount}</td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums font-medium text-teal-700 dark:text-teal-400 whitespace-nowrap">
                        {s.physicalIrrigatedAreaAcres.toFixed(2)}
                      </td>
                      <td className="px-3 py-2.5 font-mono text-[11px] text-slate-500 whitespace-nowrap">
                        {s.latitude != null && s.longitude != null
                          ? `${s.latitude.toFixed(5)}, ${s.longitude.toFixed(5)}`
                          : 'Not in sheet'}
                      </td>
                      <td className="px-3 py-2.5 font-mono text-[11px] whitespace-nowrap">{s.completionDate || '—'}</td>
                      <td className="px-3 py-2.5 whitespace-nowrap">
                        <StatusText value={s.completionStatus} />
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap">
                        <StatusText value={s.verificationStatus} />
                      </td>
                      {canEditSites && (
                        <td className="px-3 py-2.5 whitespace-nowrap">
                          <button
                            type="button"
                            disabled={!writeEnabled}
                            onClick={() => openEditSiteModal(s)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap"
                          >
                            <Edit3 className="w-3 h-3" />
                            {writeEnabled ? 'Edit / Verify' : 'Read-Only'}
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                  {filteredSitesList.length === 0 && (
                    <tr>
                      <td colSpan={canEditSites ? 12 : 11} className="px-4 py-10 text-center text-slate-500">
                        No irrigation sites match your search.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 4: DATA QUALITY & VALIDATION                                      */}
      {/* ===================================================================== */}
      {activeTab === 'data-quality' && dataQuality && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            <KpiCard
              label="NF-Register Missing HH ID"
              value={dataQuality.summary.regMissingHhId}
              tooltip="NF- Register submissions lacking a valid 13-digit HH ID."
              tone={dataQuality.summary.regMissingHhId > 0 ? 'rose' : 'emerald'}
            />
            <KpiCard
              label="NF-Activities Missing Year"
              value={dataQuality.summary.actMissingYear}
              tooltip="NF- Activities submissions with blank year."
              tone={dataQuality.summary.actMissingYear > 0 ? 'amber' : 'emerald'}
            />
            <KpiCard
              label="Scientific Notation HH IDs"
              value={dataQuality.summary.actScientificHhId}
              tooltip="NF- Activities submissions where scientific notation truncated the HH ID."
              tone={dataQuality.summary.actScientificHhId > 0 ? 'rose' : 'emerald'}
            />
            <KpiCard
              label="Plain-Text Name Activities"
              value={dataQuality.summary.actPlainTextName}
              tooltip="NF- Activities submissions containing plain-text farmer names instead of numeric HH IDs."
              tone={dataQuality.summary.actPlainTextName > 0 ? 'rose' : 'emerald'}
            />
            <KpiCard
              label="Duplicate Registrations"
              value={dataQuality.summary.regDuplicates}
              tooltip="Repeated NF- Register submissions for the same farmer, Financial Year, and Season."
              tone={dataQuality.summary.regDuplicates > 0 ? 'amber' : 'emerald'}
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Invalid HH IDs in NF- Activities */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Invalid HH IDs in NF- Activities ({dataQuality.issues.actInvalidHhId.length})
                  </h3>
                  <p className="text-xs text-slate-500">Scientific-notation IDs and plain-text names blocked from auto-matching</p>
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800">
                      <th className="px-3 py-2 font-semibold">Raw Value</th>
                      <th className="px-3 py-2 font-semibold">Village</th>
                      <th className="px-3 py-2 font-semibold">Season</th>
                      <th className="px-3 py-2 font-semibold">Flags</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {dataQuality.issues.actInvalidHhId.map((a) => (
                      <tr key={a.submissionId}>
                        <td className="px-3 py-2 font-mono text-rose-700 dark:text-rose-400">{a.rawFarmerNameField || 'Blank'}</td>
                        <td className="px-3 py-2">{a.village}</td>
                        <td className="px-3 py-2">{a.financialYear} · {a.season}</td>
                        <td className="px-3 py-2 text-[11px] text-slate-500">{a.dataQualityFlags.join(', ')}</td>
                      </tr>
                    ))}
                    {dataQuality.issues.actInvalidHhId.length === 0 && (
                      <tr>
                        <td colSpan={4} className="px-3 py-6 text-center text-slate-500">No invalid HH ID records found.</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Duplicate Seasonal Registrations */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Duplicate Seasonal Registrations ({dataQuality.issues.regDuplicates.length})
                  </h3>
                  <p className="text-xs text-slate-500">Excluded from unique farmer & seasonal area counts</p>
                </div>
              </div>
              <div className="overflow-x-auto max-h-80">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800">
                      <th className="px-3 py-2 font-semibold">Household ID</th>
                      <th className="px-3 py-2 font-semibold">Farmer</th>
                      <th className="px-3 py-2 font-semibold">FY / Season</th>
                      <th className="px-3 py-2 font-semibold">Crop / Area</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {dataQuality.issues.regDuplicates.map((r) => (
                      <tr key={r.submissionId}>
                        <td className="px-3 py-2 font-mono">{r.householdId}</td>
                        <td className="px-3 py-2">{r.farmerName}</td>
                        <td className="px-3 py-2">{r.financialYear} · {r.season}</td>
                        <td className="px-3 py-2 tabular-nums">{r.mainCrop} ({r.registeredAreaAcres} Ac)</td>
                      </tr>
                    ))}
                    {dataQuality.issues.regDuplicates.length === 0 && (
                      <tr>
                        <td colSpan={4} className="px-3 py-6 text-center text-slate-500">No duplicate seasonal registrations detected.</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 5: FULL GIS MAP VIEW                                              */}
      {/* ===================================================================== */}
      {activeTab === 'map' && dashboard && (
        <div className="space-y-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600 dark:text-slate-300">
            <div className="flex items-center gap-2">
              <MapPin className="w-4 h-4 text-teal-600 shrink-0" />
              <span>
                Only verified GPS points from ODK submissions and explicit Master Sheet site coordinates are mapped. Provisional sites without sheet GPS are shown separately as dashed village reference anchors from <code className="font-mono">VILLAGES_DATA_URL</code>.
              </span>
            </div>
          </div>
          <WaterCollectiveMap
            sites={dashboard.map.sites}
            plotMarkers={dashboard.map.plotMarkers}
            heightClass="h-[620px]"
            onSelectSite={(code) => setSiteCode(code)}
          />
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL: ADD / EDIT IRRIGATION SITE (Enabled only when writeEnabled)    */}
      {/* ===================================================================== */}
      {siteModalMode && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                {siteModalMode === 'create' ? 'Add Irrigation Site' : `Edit Site: ${editingSiteCode}`}
              </h3>
              <button type="button" onClick={() => setSiteModalMode(null)} className="p-1 text-slate-400 hover:text-slate-700">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveSite} className="space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">Site Code *</label>
                  <input
                    required
                    value={siteForm.siteCode}
                    onChange={(e) => setSiteForm({ ...siteForm, siteCode: e.target.value.toUpperCase() })}
                    className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 rounded-lg bg-slate-50 dark:bg-slate-800 font-mono"
                    placeholder="WC-BHM-001"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">Official Site Name *</label>
                  <input
                    required
                    value={siteForm.siteName}
                    onChange={(e) => setSiteForm({ ...siteForm, siteName: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 rounded-lg bg-slate-50 dark:bg-slate-800"
                    placeholder="Manumakonda Solar Lift Site 1"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">Cluster</label>
                  <input
                    value={siteForm.cluster}
                    onChange={(e) => setSiteForm({ ...siteForm, cluster: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 rounded-lg bg-slate-50 dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">Gram Panchayat</label>
                  <input
                    value={siteForm.gp}
                    onChange={(e) => setSiteForm({ ...siteForm, gp: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 rounded-lg bg-slate-50 dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">Village *</label>
                  <input
                    required
                    value={siteForm.village}
                    onChange={(e) => setSiteForm({ ...siteForm, village: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 rounded-lg bg-slate-50 dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">Physical Irrigated Extent (Acres)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={siteForm.physicalIrrigatedAreaAcres}
                    onChange={(e) => setSiteForm({ ...siteForm, physicalIrrigatedAreaAcres: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 rounded-lg bg-slate-50 dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">Latitude (Verified GPS only)</label>
                  <input
                    type="number"
                    step="any"
                    value={siteForm.latitude}
                    onChange={(e) => setSiteForm({ ...siteForm, latitude: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 rounded-lg bg-slate-50 dark:bg-slate-800 font-mono"
                    placeholder="Leave blank if unverified"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">Longitude (Verified GPS only)</label>
                  <input
                    type="number"
                    step="any"
                    value={siteForm.longitude}
                    onChange={(e) => setSiteForm({ ...siteForm, longitude: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 rounded-lg bg-slate-50 dark:bg-slate-800 font-mono"
                    placeholder="Leave blank if unverified"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">Completion Date</label>
                  <input
                    type="date"
                    value={siteForm.completionDate}
                    onChange={(e) => setSiteForm({ ...siteForm, completionDate: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 rounded-lg bg-slate-50 dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">Completion Status</label>
                  <select
                    value={siteForm.completionStatus}
                    onChange={(e) => setSiteForm({ ...siteForm, completionStatus: e.target.value as any })}
                    className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 rounded-lg bg-slate-50 dark:bg-slate-800"
                  >
                    <option value="Planned">Planned</option>
                    <option value="Ongoing">Ongoing</option>
                    <option value="Completed">Completed</option>
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">Verification Status</label>
                  <select
                    value={siteForm.verificationStatus}
                    onChange={(e) => setSiteForm({ ...siteForm, verificationStatus: e.target.value as any })}
                    className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 rounded-lg bg-slate-50 dark:bg-slate-800"
                  >
                    <option value="Provisional">Provisional</option>
                    <option value="Verified">Verified</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Assigned Verified Household IDs (comma-separated 13-digit IDs)
                </label>
                <textarea
                  rows={2}
                  value={siteForm.householdIdsText}
                  onChange={(e) => setSiteForm({ ...siteForm, householdIdsText: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 rounded-lg bg-slate-50 dark:bg-slate-800 font-mono"
                />
              </div>

              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">Remarks</label>
                <input
                  value={siteForm.remarks}
                  onChange={(e) => setSiteForm({ ...siteForm, remarks: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 rounded-lg bg-slate-50 dark:bg-slate-800"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setSiteModalMode(null)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingSite}
                  className="px-4 py-2 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg disabled:opacity-50"
                >
                  {submittingSite ? 'Saving to Spreadsheet...' : 'Save to Master Sheet'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL: APPROVE MATCHING REVIEW CORRECTION                             */}
      {/* ===================================================================== */}
      {reviewTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl max-w-lg w-full p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                Verify Household ID Link
              </h3>
              <button type="button" onClick={() => setReviewTarget(null)} className="p-1 text-slate-400 hover:text-slate-700">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="text-xs space-y-1 text-slate-600 dark:text-slate-300">
              <div>Form: <span className="font-medium text-slate-900 dark:text-white">{reviewTarget.sourceForm}</span></div>
              <div>Submission ID: <span className="font-mono">{reviewTarget.submissionId}</span></div>
              <div>Recorded Farmer: {reviewTarget.farmerName} ({reviewTarget.village})</div>
              <div>Issue: {reviewTarget.issueType}</div>
            </div>
            <form onSubmit={handleApproveMatching} className="space-y-3 text-xs">
              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Verified 13-Digit Household ID *
                </label>
                <input
                  required
                  pattern="\d{10,16}"
                  value={reviewHhInput}
                  onChange={(e) => setReviewHhInput(e.target.value)}
                  placeholder="e.g. 1170217021015"
                  className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 rounded-lg bg-slate-50 dark:bg-slate-800 font-mono"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Verification Remarks
                </label>
                <input
                  value={reviewRemarksInput}
                  onChange={(e) => setReviewRemarksInput(e.target.value)}
                  placeholder="Verified against village baseline register"
                  className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 rounded-lg bg-slate-50 dark:bg-slate-800"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setReviewTarget(null)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingReview}
                  className="px-4 py-2 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg disabled:opacity-50"
                >
                  {submittingReview ? 'Saving...' : 'Confirm & Save to Sheet'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default WaterCollectiveModule;
