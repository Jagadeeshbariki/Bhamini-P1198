import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  ArrowLeft,
  RefreshCw,
  Download,
  Search,
  CheckCircle2,
  Clock,
  Users,
  Percent,
  SlidersHorizontal,
  X,
  Edit3,
  CheckSquare,
  AlertTriangle,
  ShieldCheck,
  Eye,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  Tag,
  Layers,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { useAuth } from '../hooks/useAuth';

export type BrandingStatus = 'Covered' | 'Pending';
export type BrandingType = 'Board' | 'Wall Painting' | 'Sticker' | 'Banner';

const BRANDING_TYPES: BrandingType[] = ['Board', 'Wall Painting', 'Sticker', 'Banner'];

const BRANDING_TYPE_COLORS: Record<BrandingType, { bar: string; dot: string; text: string }> = {
  Board: { bar: 'bg-indigo-600', dot: 'bg-indigo-600', text: 'text-indigo-700 dark:text-indigo-300' },
  'Wall Painting': { bar: 'bg-teal-600', dot: 'bg-teal-600', text: 'text-teal-700 dark:text-teal-300' },
  Sticker: { bar: 'bg-sky-600', dot: 'bg-sky-600', text: 'text-sky-700 dark:text-sky-300' },
  Banner: { bar: 'bg-violet-600', dot: 'bg-violet-600', text: 'text-violet-700 dark:text-violet-300' },
};

interface BrandingRecord {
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
  brandingStatus: BrandingStatus;
  brandingType: BrandingType | '';
  updatedBy: string;
  updatedAt: string;
}

interface BrandingConfigStatus {
  scriptConfigured: boolean;
  storageMode: 'apps-script' | 'unconfigured';
}

interface BrandingDashboardProps {
  onBack: () => void;
}

function formatUpdatedDate(iso: string): string {
  if (!iso) return '—';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso.slice(0, 16);
  return parsed.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function escapeCsvCell(value: unknown): string {
  const str = String(value ?? '');
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

const BrandingDashboard: React.FC<BrandingDashboardProps> = ({ onBack }) => {
  const { user, logout, getAuthToken } = useAuth();
  const isAdmin = user?.role?.toLowerCase()?.trim() === 'admin';

  // Dataset state
  const [records, setRecords] = useState<BrandingRecord[]>([]);
  const [config, setConfig] = useState<BrandingConfigStatus>({
    scriptConfigured: false,
    storageMode: 'unconfigured',
  });
  const [fetchedAt, setFetchedAt] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [authExpired, setAuthExpired] = useState<boolean>(false);
  const [syncWarning, setSyncWarning] = useState<string | null>(null);
  const [showSetupGuide, setShowSetupGuide] = useState<boolean>(false);

  // Filters
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedCluster, setSelectedCluster] = useState<string>('ALL');
  const [selectedGP, setSelectedGP] = useState<string>('ALL');
  const [selectedVillage, setSelectedVillage] = useState<string>('ALL');
  const [selectedActivity, setSelectedActivity] = useState<string>('ALL');
  const [selectedStatus, setSelectedStatus] = useState<'ALL' | BrandingStatus>('ALL');
  const [selectedType, setSelectedType] = useState<'ALL' | BrandingType>('ALL');

  // Pagination
  const [page, setPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(25);

  // Admin selection & bulk state
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulkStatus, setBulkStatus] = useState<BrandingStatus>('Covered');
  const [bulkType, setBulkType] = useState<BrandingType>('Board');
  const [bulkSaving, setBulkSaving] = useState<boolean>(false);

  // Admin single edit modal state
  const [editingRecord, setEditingRecord] = useState<BrandingRecord | null>(null);
  const [editStatus, setEditStatus] = useState<BrandingStatus>('Covered');
  const [editType, setEditType] = useState<BrandingType | ''>('Board');
  const [singleSaving, setSingleSaving] = useState<boolean>(false);
  const [modalError, setModalError] = useState<string | null>(null);

  // Toast feedback
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const showToast = useCallback((type: 'success' | 'error', message: string) => {
    setToast({ type, message });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(timer);
  }, [toast]);

  const buildAuthHeaders = useCallback(
    (includeJson = false): Record<string, string> => {
      const headers: Record<string, string> = {
        'X-Requested-With': 'XMLHttpRequest',
      };
      if (includeJson) {
        headers['Content-Type'] = 'application/json';
      }
      const token = getAuthToken();
      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
      }
      return headers;
    },
    [getAuthToken]
  );

  const loadDataset = useCallback(
    async (forceRefresh = false) => {
      if (forceRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setLoadError(null);
      setAuthExpired(false);
      try {
        const url = forceRefresh ? '/api/branding/summary?refresh=1' : '/api/branding/summary';
        const res = await fetch(url, {
          method: 'GET',
          credentials: 'include',
          cache: 'no-store',
          headers: buildAuthHeaders(false),
        });
        const data = await res.json();
        if (res.status === 401) {
          setAuthExpired(true);
          throw new Error('Your login session expired after a server update. Please sign in again to load branding data.');
        }
        if (!res.ok || !data?.success) {
          throw new Error(data?.error || `Failed to load branding dataset (HTTP ${res.status}).`);
        }
        setRecords(Array.isArray(data.records) ? data.records : []);
        if (data.config) {
          setConfig(data.config);
        }
        setFetchedAt(data.fetchedAt || new Date().toISOString());
        setSyncWarning(data.syncWarning || null);
      } catch (err: any) {
        setLoadError(err?.message || 'Unable to load branding coverage data.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [buildAuthHeaders]
  );

  useEffect(() => {
    loadDataset(false);
  }, [loadDataset]);

  // Cascading dropdown options
  const clusterOptions = useMemo(() => {
    const set = new Set(records.map((r) => r.cluster).filter(Boolean));
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [records]);

  const gpOptions = useMemo(() => {
    const subset = selectedCluster === 'ALL' ? records : records.filter((r) => r.cluster === selectedCluster);
    const set = new Set(subset.map((r) => r.gp).filter(Boolean));
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [records, selectedCluster]);

  const villageOptions = useMemo(() => {
    const subset = records.filter((r) => {
      if (selectedCluster !== 'ALL' && r.cluster !== selectedCluster) return false;
      if (selectedGP !== 'ALL' && r.gp !== selectedGP) return false;
      return true;
    });
    const set = new Set(subset.map((r) => r.village).filter(Boolean));
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [records, selectedCluster, selectedGP]);

  const activityOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const r of records) {
      if (r.activity && !map.has(r.activity)) {
        map.set(r.activity, r.activityLabel || r.activity);
      }
    }
    return Array.from(map.entries()).sort((a, b) => a[1].localeCompare(b[1]));
  }, [records]);

  // Reset child geographic filters if parent changes
  useEffect(() => {
    if (selectedGP !== 'ALL' && !gpOptions.includes(selectedGP)) {
      setSelectedGP('ALL');
    }
  }, [gpOptions, selectedGP]);

  useEffect(() => {
    if (selectedVillage !== 'ALL' && !villageOptions.includes(selectedVillage)) {
      setSelectedVillage('ALL');
    }
  }, [villageOptions, selectedVillage]);

  // Filtered records (excluding status toggle so segmented status buttons can show live counts under current scope)
  const scopeFilteredRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return records.filter((r) => {
      if (selectedCluster !== 'ALL' && r.cluster !== selectedCluster) return false;
      if (selectedGP !== 'ALL' && r.gp !== selectedGP) return false;
      if (selectedVillage !== 'ALL' && r.village !== selectedVillage) return false;
      if (selectedActivity !== 'ALL' && r.activity !== selectedActivity) return false;
      if (selectedType !== 'ALL' && r.brandingType !== selectedType) return false;
      if (q) {
        const haystack = `${r.name} ${r.beneficiaryId} ${r.hhId} ${r.village} ${r.gp} ${r.activityLabel}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [records, searchQuery, selectedCluster, selectedGP, selectedVillage, selectedActivity, selectedType]);

  const filteredRecords = useMemo(() => {
    if (selectedStatus === 'ALL') return scopeFilteredRecords;
    return scopeFilteredRecords.filter((r) => r.brandingStatus === selectedStatus);
  }, [scopeFilteredRecords, selectedStatus]);

  // Reset pagination whenever filters change
  useEffect(() => {
    setPage(1);
  }, [searchQuery, selectedCluster, selectedGP, selectedVillage, selectedActivity, selectedStatus, selectedType, pageSize]);

  const hasActiveFilters =
    searchQuery.trim() !== '' ||
    selectedCluster !== 'ALL' ||
    selectedGP !== 'ALL' ||
    selectedVillage !== 'ALL' ||
    selectedActivity !== 'ALL' ||
    selectedStatus !== 'ALL' ||
    selectedType !== 'ALL';

  const resetFilters = () => {
    setSearchQuery('');
    setSelectedCluster('ALL');
    setSelectedGP('ALL');
    setSelectedVillage('ALL');
    setSelectedActivity('ALL');
    setSelectedStatus('ALL');
    setSelectedType('ALL');
  };

  // KPI metrics (computed on current filtered records)
  const kpis = useMemo(() => {
    const total = filteredRecords.length;
    const covered = filteredRecords.filter((r) => r.brandingStatus === 'Covered').length;
    const pending = total - covered;
    const rate = total > 0 ? (covered / total) * 100 : 0;

    const scopeTotal = scopeFilteredRecords.length;
    const scopeCovered = scopeFilteredRecords.filter((r) => r.brandingStatus === 'Covered').length;
    const scopePending = scopeTotal - scopeCovered;

    return { total, covered, pending, rate, scopeTotal, scopeCovered, scopePending };
  }, [filteredRecords, scopeFilteredRecords]);

  // Activity-wise chart data
  const activityChartData = useMemo(() => {
    const map = new Map<string, { activity: string; label: string; covered: number; pending: number; total: number }>();
    for (const r of filteredRecords) {
      const existing = map.get(r.activity) || {
        activity: r.activity,
        label: r.activityLabel || r.activity,
        covered: 0,
        pending: 0,
        total: 0,
      };
      if (r.brandingStatus === 'Covered') {
        existing.covered += 1;
      } else {
        existing.pending += 1;
      }
      existing.total += 1;
      map.set(r.activity, existing);
    }
    return Array.from(map.values()).sort((a, b) => b.total - a.total);
  }, [filteredRecords]);

  // Branding type breakdown
  const brandingTypeStats = useMemo(() => {
    const counts: Record<BrandingType, number> = {
      Board: 0,
      'Wall Painting': 0,
      Sticker: 0,
      Banner: 0,
    };
    let coveredTotal = 0;
    for (const r of filteredRecords) {
      if (r.brandingStatus === 'Covered') {
        coveredTotal += 1;
        if (r.brandingType && r.brandingType in counts) {
          counts[r.brandingType as BrandingType] += 1;
        }
      }
    }
    return BRANDING_TYPES.map((type) => ({
      type,
      count: counts[type],
      share: coveredTotal > 0 ? (counts[type] / coveredTotal) * 100 : 0,
    }));
  }, [filteredRecords]);

  // Cluster breakdown
  const clusterStats = useMemo(() => {
    const map = new Map<string, { cluster: string; covered: number; total: number }>();
    for (const r of filteredRecords) {
      const entry = map.get(r.cluster) || { cluster: r.cluster, covered: 0, total: 0 };
      entry.total += 1;
      if (r.brandingStatus === 'Covered') entry.covered += 1;
      map.set(r.cluster, entry);
    }
    return Array.from(map.values())
      .map((entry) => ({
        ...entry,
        rate: entry.total > 0 ? (entry.covered / entry.total) * 100 : 0,
      }))
      .sort((a, b) => a.cluster.localeCompare(b.cluster));
  }, [filteredRecords]);

  // Pagination slice
  const totalPages = Math.max(1, Math.ceil(filteredRecords.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pageStartIndex = (safePage - 1) * pageSize;
  const paginatedRecords = useMemo(
    () => filteredRecords.slice(pageStartIndex, pageStartIndex + pageSize),
    [filteredRecords, pageStartIndex, pageSize]
  );

  // Admin selection helpers
  const allOnPageSelected =
    isAdmin &&
    paginatedRecords.length > 0 &&
    paginatedRecords.every((r) => selectedIds.has(r.beneficiaryId));

  const toggleSelectRow = (benId: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(benId)) {
        next.delete(benId);
      } else {
        next.add(benId);
      }
      return next;
    });
  };

  const toggleSelectPage = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allOnPageSelected) {
        for (const r of paginatedRecords) next.delete(r.beneficiaryId);
      } else {
        for (const r of paginatedRecords) next.add(r.beneficiaryId);
      }
      return next;
    });
  };

  const selectAllFiltered = () => {
    const batch = filteredRecords.slice(0, 200);
    setSelectedIds(new Set(batch.map((r) => r.beneficiaryId)));
    if (filteredRecords.length > 200) {
      showToast('success', 'Selected the first 200 filtered beneficiaries (maximum batch size).');
    }
  };

  // Single edit modal open/save
  const openEditModal = (rec: BrandingRecord) => {
    setEditingRecord(rec);
    setEditStatus(rec.brandingStatus);
    setEditType(rec.brandingStatus === 'Covered' ? rec.brandingType || 'Board' : '');
    setModalError(null);
  };

  const handleSaveSingle = async () => {
    if (!editingRecord || !isAdmin) return;
    if (editStatus === 'Covered' && !editType) {
      setModalError('Please choose a Branding Type before saving.');
      return;
    }

    setSingleSaving(true);
    setModalError(null);
    try {
      const payload = {
        beneficiaryId: editingRecord.beneficiaryId,
        hhId: editingRecord.hhId,
        name: editingRecord.name,
        activity: editingRecord.activity,
        cluster: editingRecord.cluster,
        gp: editingRecord.gp,
        village: editingRecord.village,
        brandingStatus: editStatus,
        brandingType: editStatus === 'Covered' ? editType : '',
      };

      const res = await fetch('/api/branding/update', {
        method: 'POST',
        credentials: 'include',
        headers: buildAuthHeaders(true),
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok || !data?.success) {
        throw new Error(data?.error || 'Failed to update branding status.');
      }

      const saved = data.record;
      setRecords((prev) =>
        prev.map((item) =>
          item.beneficiaryId === editingRecord.beneficiaryId
            ? {
                ...item,
                brandingStatus: saved.brandingStatus,
                brandingType: saved.brandingType || '',
                updatedBy: saved.updatedBy || user?.username || '',
                updatedAt: saved.updatedAt || new Date().toISOString(),
              }
            : item
        )
      );

      setEditingRecord(null);
      showToast(
        'success',
        `Updated ${editingRecord.name} (${editingRecord.beneficiaryId}) to ${editStatus}${
          editStatus === 'Covered' ? ` — ${editType}` : ''
        }.`
      );
    } catch (err: any) {
      setModalError(err?.message || 'Unable to save update.');
    } finally {
      setSingleSaving(false);
    }
  };

  // Bulk update handler
  const handleBulkApply = async () => {
    if (!isAdmin || selectedIds.size === 0) return;
    const selectedRows = records.filter((r) => selectedIds.has(r.beneficiaryId));
    if (selectedRows.length === 0) return;

    if (selectedRows.length > 200) {
      showToast('error', 'Please select 200 or fewer beneficiaries per batch.');
      return;
    }

    setBulkSaving(true);
    try {
      const batchPayload = selectedRows.map((row) => ({
        beneficiaryId: row.beneficiaryId,
        hhId: row.hhId,
        name: row.name,
        activity: row.activity,
        cluster: row.cluster,
        gp: row.gp,
        village: row.village,
        brandingStatus: bulkStatus,
        brandingType: bulkStatus === 'Covered' ? bulkType : '',
      }));

      const res = await fetch('/api/branding/bulk-update', {
        method: 'POST',
        credentials: 'include',
        headers: buildAuthHeaders(true),
        body: JSON.stringify({ records: batchPayload }),
      });
      const data = await res.json();
      if (!res.ok || !data?.success) {
        throw new Error(data?.error || 'Bulk update failed.');
      }

      const updatedAt = data.updatedAt || new Date().toISOString();
      const updatedBy = user?.username || '';
      const updatedSet = new Set(selectedRows.map((r) => r.beneficiaryId));

      setRecords((prev) =>
        prev.map((item) =>
          updatedSet.has(item.beneficiaryId)
            ? {
                ...item,
                brandingStatus: bulkStatus,
                brandingType: bulkStatus === 'Covered' ? bulkType : '',
                updatedBy,
                updatedAt,
              }
            : item
        )
      );

      setSelectedIds(new Set());
      showToast(
        'success',
        `Updated ${selectedRows.length} beneficiaries to ${bulkStatus}${
          bulkStatus === 'Covered' ? ` (${bulkType})` : ''
        }.`
      );
    } catch (err: any) {
      showToast('error', err?.message || 'Bulk branding update failed.');
    } finally {
      setBulkSaving(false);
    }
  };

  // CSV Export
  const handleExportCsv = () => {
    const headers = [
      'Beneficiary ID',
      'HH ID',
      'Beneficiary Name',
      'Cluster',
      'GP',
      'Village',
      'Activity',
      'Branding Status',
      'Branding Type',
      'Updated By',
      'Updated At',
    ];
    const lines = [
      headers.map(escapeCsvCell).join(','),
      ...filteredRecords.map((r) =>
        [
          r.beneficiaryId,
          r.hhId,
          r.name,
          r.cluster,
          r.gp,
          r.village,
          r.activityLabel,
          r.brandingStatus,
          r.brandingType,
          r.updatedBy,
          r.updatedAt,
        ]
          .map(escapeCsvCell)
          .join(',')
      ),
    ];

    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const dateStamp = new Date().toISOString().slice(0, 10);
    link.href = url;
    link.download = `bhamini-branding-coverage-${dateStamp}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="max-w-7xl mx-auto space-y-6 pb-16">
      {/* Top Bar: Breadcrumb + Title + Actions */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
        <div className="space-y-2">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
            <button
              onClick={onBack}
              className="inline-flex items-center gap-1.5 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Dashboards
            </button>
            <span className="text-slate-300 dark:text-slate-700">/</span>
            <span className="text-slate-800 dark:text-slate-200 font-semibold">Branding Coverage</span>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
              Branding Coverage
            </h1>
            <span
              className={`inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-md border ${
                isAdmin
                  ? 'bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
              }`}
            >
              {isAdmin ? <ShieldCheck className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              {isAdmin ? 'Admin Edit Access' : 'View Only'}
            </span>
          </div>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Tracking branding rollout across all unique project beneficiaries by activity, cluster, and branding material.
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            onClick={() => loadDataset(true)}
            disabled={refreshing || loading}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            {refreshing ? 'Syncing...' : 'Refresh'}
          </button>
          <button
            onClick={handleExportCsv}
            disabled={loading || filteredRecords.length === 0}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>
        </div>
      </div>

      {/* Toast Feedback */}
      {toast && (
        <div
          className={`flex items-center justify-between gap-3 px-4 py-3 rounded-lg border text-sm font-medium ${
            toast.type === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
              : 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-800 text-red-800 dark:text-red-200'
          }`}
        >
          <div className="flex items-center gap-2">
            {toast.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 shrink-0" />
            )}
            <span>{toast.message}</span>
          </div>
          <button
            onClick={() => setToast(null)}
            className="p-1 rounded hover:bg-black/5 dark:hover:bg-white/10"
            aria-label="Dismiss notification"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Non-Blocking Admin Setup Notice when Branding Apps Script is not yet wired */}
      {!loading && isAdmin && !config.scriptConfigured && (
        <div className="rounded-lg border border-amber-200 dark:border-amber-800/70 bg-amber-50/70 dark:bg-amber-950/30 p-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 text-sm text-amber-900 dark:text-amber-200">
              <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0 text-amber-600 dark:text-amber-400" />
              <div>
                <span className="font-semibold">Google Sheet Branding Tab Not Connected Yet.</span>{' '}
                All <span className="font-mono tabular-nums font-semibold">{records.length}</span> unique beneficiaries are
                loaded live from the Master list (defaulting to Pending). Connect your Apps Script URL to save Admin updates.
              </div>
            </div>
            <button
              onClick={() => setShowSetupGuide((prev) => !prev)}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-900 dark:text-amber-200 bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-700 px-3 py-1.5 rounded-md hover:bg-amber-100/60 dark:hover:bg-amber-900/30 whitespace-nowrap shrink-0 self-start sm:self-center"
            >
              {showSetupGuide ? 'Hide Setup Steps' : 'Setup Steps'}
              {showSetupGuide ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>
          </div>
          {showSetupGuide && (
            <ol className="mt-3 pt-3 border-t border-amber-200 dark:border-amber-800/60 text-xs text-amber-900 dark:text-amber-200 space-y-1.5 list-decimal list-inside">
              <li>
                Create a new private Google Sheet (keep sharing <strong>Restricted</strong>—do not publish to web), rename the
                first tab to <code className="font-mono bg-amber-100 dark:bg-amber-900/60 px-1.5 py-0.5 rounded">Branding</code>,
                and paste <code className="font-mono">BRANDING_TRACKING_APPS_SCRIPT.js</code> into{' '}
                <strong>Extensions → Apps Script → Code.gs</strong>.
              </li>
              <li>
                In Apps Script <strong>Project Settings → Script Properties</strong>, add{' '}
                <code className="font-mono bg-amber-100 dark:bg-amber-900/60 px-1.5 py-0.5 rounded">BRANDING_SCRIPT_SECRET</code>{' '}
                with a strong random value, then deploy as a <strong>Web app</strong> (Execute as: Me, Access: Anyone).
              </li>
              <li>
                Set <code className="font-mono bg-amber-100 dark:bg-amber-900/60 px-1.5 py-0.5 rounded">BRANDING_APPS_SCRIPT_URL</code>{' '}
                and <code className="font-mono bg-amber-100 dark:bg-amber-900/60 px-1.5 py-0.5 rounded">BRANDING_APPS_SCRIPT_SECRET</code>{' '}
                in your server environment variables—all reads and writes stay private via authenticated POST requests.
              </li>
            </ol>
          )}
        </div>
      )}

      {/* Sync Warning */}
      {!loading && syncWarning && (
        <div className="flex items-center gap-2.5 px-4 py-3 rounded-lg border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 text-sm text-amber-900 dark:text-amber-200">
          <AlertTriangle className="w-4 h-4 shrink-0 text-amber-600" />
          <span>Branding tab sync warning: {syncWarning}</span>
        </div>
      )}

      {/* Fatal Load Error */}
      {loadError && (
        <div className="rounded-lg border border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-950/30 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-sm font-bold text-red-900 dark:text-red-200">
              {authExpired ? 'Session expired' : 'Could not load branding data'}
            </h2>
            <p className="text-xs text-red-700 dark:text-red-300">{loadError}</p>
          </div>
          <div className="flex items-center gap-2 self-start sm:self-center">
            {authExpired ? (
              <button
                onClick={logout}
                className="px-4 py-2 text-xs font-semibold rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 whitespace-nowrap"
              >
                Sign In Again
              </button>
            ) : (
              <button
                onClick={() => loadDataset(true)}
                className="px-4 py-2 text-xs font-semibold rounded-lg bg-red-600 text-white hover:bg-red-700 whitespace-nowrap"
              >
                Try Again
              </button>
            )}
          </div>
        </div>
      )}

      {/* Loading Skeleton */}
      {loading ? (
        <div className="space-y-6 animate-pulse">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[0, 1, 2, 3].map((idx) => (
              <div
                key={idx}
                className="h-28 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5"
              >
                <div className="h-3 w-28 bg-slate-200 dark:bg-slate-800 rounded mb-4" />
                <div className="h-8 w-20 bg-slate-200 dark:bg-slate-800 rounded" />
              </div>
            ))}
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-7 h-80 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900" />
            <div className="lg:col-span-5 h-80 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900" />
          </div>
          <div className="h-96 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900" />
        </div>
      ) : (
        <>
          {/* 4-KPI Summary Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {/* Total Beneficiaries */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Total Beneficiaries
                </span>
                <Users className="w-4 h-4 text-slate-400" />
              </div>
              <div className="mt-3">
                <div className="text-3xl font-bold text-slate-900 dark:text-white tabular-nums font-mono">
                  {kpis.total.toLocaleString('en-IN')}
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
                  {hasActiveFilters
                    ? `Filtered from ${records.length.toLocaleString('en-IN')} unique`
                    : 'Unique across all 11 activities'}
                </p>
              </div>
            </div>

            {/* Branding Covered */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Branding Covered
                </span>
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              </div>
              <div className="mt-3">
                <div className="text-3xl font-bold text-emerald-600 dark:text-emerald-400 tabular-nums font-mono">
                  {kpis.covered.toLocaleString('en-IN')}
                </div>
                <div className="mt-2 h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-emerald-600 rounded-full transition-all duration-300"
                    style={{ width: `${Math.min(100, kpis.rate)}%` }}
                  />
                </div>
              </div>
            </div>

            {/* Branding Pending */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Branding Pending
                </span>
                <Clock className="w-4 h-4 text-amber-600" />
              </div>
              <div className="mt-3">
                <div className="text-3xl font-bold text-amber-600 dark:text-amber-400 tabular-nums font-mono">
                  {kpis.pending.toLocaleString('en-IN')}
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Remaining for field installation
                </p>
              </div>
            </div>

            {/* Coverage Percentage */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Coverage Rate
                </span>
                <Percent className="w-4 h-4 text-indigo-600" />
              </div>
              <div className="mt-3">
                <div className="text-3xl font-bold text-slate-900 dark:text-white tabular-nums font-mono">
                  {kpis.rate.toFixed(1)}%
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
                  {kpis.covered.toLocaleString('en-IN')} / {kpis.total.toLocaleString('en-IN')} covered
                </p>
              </div>
            </div>
          </div>

          {/* Analytics Row: Activity Coverage Chart + Branding Type & Cluster Breakdown */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Activity-Wise Stacked Bar Chart */}
            <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                <div>
                  <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                    Activity-Wise Branding Coverage
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Covered vs. Pending across activities — click any bar to filter
                  </p>
                </div>
                <div className="flex items-center gap-4 text-xs font-medium text-slate-600 dark:text-slate-400">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-sm bg-emerald-600" />
                    Covered
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-sm bg-amber-400" />
                    Pending
                  </span>
                </div>
              </div>

              {activityChartData.length === 0 ? (
                <div className="flex-1 min-h-[280px] flex items-center justify-center text-xs text-slate-400">
                  No activity data under current filters.
                </div>
              ) : (
                <div className="w-full h-[320px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={activityChartData}
                      layout="vertical"
                      margin={{ top: 4, right: 20, left: 8, bottom: 4 }}
                      onClick={(state: any) => {
                        const clicked = state?.activePayload?.[0]?.payload?.activity;
                        if (clicked) {
                          setSelectedActivity((prev) => (prev === clicked ? 'ALL' : clicked));
                        }
                      }}
                    >
                      <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#E2E8F0" opacity={0.5} />
                      <XAxis
                        type="number"
                        tick={{ fontSize: 11, fill: '#64748B' }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <YAxis
                        type="category"
                        dataKey="label"
                        width={120}
                        tick={{ fontSize: 11, fill: '#475569' }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip
                        cursor={{ fill: 'rgba(99, 102, 241, 0.06)' }}
                        content={({ active, payload }) => {
                          if (!active || !payload || !payload.length) return null;
                          const item = payload[0].payload;
                          const pct = item.total > 0 ? ((item.covered / item.total) * 100).toFixed(1) : '0.0';
                          return (
                            <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 shadow-lg text-xs space-y-1">
                              <div className="font-bold text-slate-900 dark:text-white">{item.label}</div>
                              <div className="flex justify-between gap-4 text-emerald-600 font-mono tabular-nums">
                                <span>Covered:</span>
                                <span className="font-semibold">{item.covered}</span>
                              </div>
                              <div className="flex justify-between gap-4 text-amber-600 font-mono tabular-nums">
                                <span>Pending:</span>
                                <span className="font-semibold">{item.pending}</span>
                              </div>
                              <div className="flex justify-between gap-4 pt-1 border-t border-slate-100 dark:border-slate-800 text-slate-700 dark:text-slate-300 font-mono tabular-nums">
                                <span>Total ({pct}%):</span>
                                <span className="font-bold">{item.total}</span>
                              </div>
                            </div>
                          );
                        }}
                      />
                      <Bar dataKey="covered" stackId="a" fill="#16A34A" radius={[0, 0, 0, 0]} className="cursor-pointer" />
                      <Bar dataKey="pending" stackId="a" fill="#FBBF24" radius={[0, 4, 4, 0]} className="cursor-pointer" />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>

            {/* Right Column: Branding Type + Cluster Progress */}
            <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col justify-between gap-6">
              {/* Branding Type Distribution */}
              <div>
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <Tag className="w-4 h-4 text-indigo-600" />
                    <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                      Branding Type Breakdown
                    </h2>
                  </div>
                  <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    {kpis.covered} covered
                  </span>
                </div>

                <div className="space-y-2.5">
                  {brandingTypeStats.map((item) => {
                    const colors = BRANDING_TYPE_COLORS[item.type];
                    const isActive = selectedType === item.type;
                    return (
                      <button
                        key={item.type}
                        onClick={() => setSelectedType((prev) => (prev === item.type ? 'ALL' : item.type))}
                        className={`w-full text-left p-2 rounded-lg border transition-colors ${
                          isActive
                            ? 'border-indigo-500 bg-indigo-50/50 dark:bg-indigo-950/30'
                            : 'border-transparent hover:bg-slate-50 dark:hover:bg-slate-800/60'
                        }`}
                      >
                        <div className="flex items-center justify-between text-xs mb-1.5">
                          <span className="inline-flex items-center gap-2 font-semibold text-slate-700 dark:text-slate-200">
                            <span className={`w-2.5 h-2.5 rounded-sm ${colors.dot}`} />
                            {item.type}
                          </span>
                          <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300">
                            <strong className="text-slate-900 dark:text-white">{item.count}</strong>
                            <span className="text-slate-400 ml-1.5">({item.share.toFixed(0)}%)</span>
                          </span>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all duration-300 ${colors.bar}`}
                            style={{ width: `${Math.min(100, item.share)}%` }}
                          />
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Cluster-Wise Progress */}
              <div className="pt-4 border-t border-slate-100 dark:border-slate-800">
                <div className="flex items-center gap-2 mb-3">
                  <Layers className="w-4 h-4 text-slate-500" />
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                    Cluster Coverage
                  </h3>
                </div>
                <div className="space-y-2.5">
                  {clusterStats.map((c) => {
                    const isActive = selectedCluster === c.cluster;
                    return (
                      <button
                        key={c.cluster}
                        onClick={() => setSelectedCluster((prev) => (prev === c.cluster ? 'ALL' : c.cluster))}
                        className={`w-full text-left px-2 py-1.5 rounded-md transition-colors ${
                          isActive
                            ? 'bg-indigo-50 dark:bg-indigo-950/40'
                            : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                        }`}
                      >
                        <div className="flex items-center justify-between text-xs mb-1">
                          <span className="font-semibold text-slate-700 dark:text-slate-200">{c.cluster}</span>
                          <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                            <span className="font-semibold text-slate-900 dark:text-white">{c.covered}</span>/{c.total} ({c.rate.toFixed(1)}%)
                          </span>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                          <div
                            className="h-full bg-emerald-600 rounded-full transition-all duration-300"
                            style={{ width: `${Math.min(100, c.rate)}%` }}
                          />
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>

          {/* Unified Filter Bar */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3.5">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              {/* Search */}
              <div className="relative flex-1 max-w-md">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search beneficiary name, ID, HH ID, village..."
                  className="w-full pl-9 pr-8 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500"
                />
                {searchQuery && (
                  <button
                    onClick={() => setSearchQuery('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                    aria-label="Clear search"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {/* Status Segmented Control */}
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-0.5 text-xs font-semibold">
                  {(
                    [
                      { id: 'ALL', label: 'All', count: kpis.scopeTotal },
                      { id: 'Covered', label: 'Covered', count: kpis.scopeCovered },
                      { id: 'Pending', label: 'Pending', count: kpis.scopePending },
                    ] as const
                  ).map((tab) => {
                    const active = selectedStatus === tab.id;
                    return (
                      <button
                        key={tab.id}
                        onClick={() => setSelectedStatus(tab.id)}
                        className={`px-3 py-1.5 rounded-md transition-colors tabular-nums ${
                          active
                            ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                            : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                        }`}
                      >
                        {tab.label} <span className="font-mono opacity-75 ml-0.5">{tab.count}</span>
                      </button>
                    );
                  })}
                </div>

                {hasActiveFilters && (
                  <button
                    onClick={resetFilters}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 rounded-lg transition-colors"
                  >
                    <X className="w-3.5 h-3.5" />
                    Reset Filters
                  </button>
                )}
              </div>
            </div>

            {/* Dropdown Filters */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 pt-1">
              <select
                value={selectedCluster}
                onChange={(e) => setSelectedCluster(e.target.value)}
                aria-label="Filter by Cluster"
                className="px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-200 focus:outline-none focus:border-indigo-500"
              >
                <option value="ALL">All Clusters</option>
                {clusterOptions.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>

              <select
                value={selectedGP}
                onChange={(e) => setSelectedGP(e.target.value)}
                aria-label="Filter by GP"
                className="px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-200 focus:outline-none focus:border-indigo-500"
              >
                <option value="ALL">All GPs</option>
                {gpOptions.map((gp) => (
                  <option key={gp} value={gp}>
                    {gp}
                  </option>
                ))}
              </select>

              <select
                value={selectedVillage}
                onChange={(e) => setSelectedVillage(e.target.value)}
                aria-label="Filter by Village"
                className="px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-200 focus:outline-none focus:border-indigo-500"
              >
                <option value="ALL">All Villages</option>
                {villageOptions.map((v) => (
                  <option key={v} value={v}>
                    {v}
                  </option>
                ))}
              </select>

              <select
                value={selectedActivity}
                onChange={(e) => setSelectedActivity(e.target.value)}
                aria-label="Filter by Activity"
                className="px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-200 focus:outline-none focus:border-indigo-500"
              >
                <option value="ALL">All Activities ({activityOptions.length})</option>
                {activityOptions.map(([code, label]) => (
                  <option key={code} value={code}>
                    {label}
                  </option>
                ))}
              </select>

              <select
                value={selectedType}
                onChange={(e) => setSelectedType(e.target.value as 'ALL' | BrandingType)}
                aria-label="Filter by Branding Type"
                className="px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-200 focus:outline-none focus:border-indigo-500 col-span-2 sm:col-span-1"
              >
                <option value="ALL">All Branding Types</option>
                {BRANDING_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Admin Bulk Action Bar */}
          {isAdmin && selectedIds.size > 0 && (
            <div className="sticky top-20 z-30 rounded-xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50/95 dark:bg-slate-900/95 backdrop-blur px-4 py-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3 shadow-sm">
              <div className="flex flex-wrap items-center gap-3 text-xs">
                <span className="inline-flex items-center gap-1.5 font-bold text-indigo-900 dark:text-indigo-200 tabular-nums">
                  <CheckSquare className="w-4 h-4 text-indigo-600" />
                  {selectedIds.size} selected
                </span>
                {filteredRecords.length > paginatedRecords.length && selectedIds.size < Math.min(filteredRecords.length, 200) && (
                  <button
                    onClick={selectAllFiltered}
                    className="font-semibold text-indigo-700 dark:text-indigo-300 underline underline-offset-2 hover:text-indigo-900"
                  >
                    Select all {Math.min(filteredRecords.length, 200)} filtered
                  </button>
                )}
                <button
                  onClick={() => setSelectedIds(new Set())}
                  className="text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 font-medium"
                >
                  Clear
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={bulkStatus}
                  onChange={(e) => setBulkStatus(e.target.value as BrandingStatus)}
                  aria-label="Bulk Branding Status"
                  className="px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-800 dark:text-slate-200"
                >
                  <option value="Covered">Mark as Covered</option>
                  <option value="Pending">Reset to Pending</option>
                </select>

                {bulkStatus === 'Covered' && (
                  <select
                    value={bulkType}
                    onChange={(e) => setBulkType(e.target.value as BrandingType)}
                    aria-label="Bulk Branding Type"
                    className="px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-800 dark:text-slate-200"
                  >
                    {BRANDING_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                )}

                <button
                  onClick={handleBulkApply}
                  disabled={bulkSaving}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-50 transition-colors whitespace-nowrap"
                >
                  {bulkSaving ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      Saving...
                    </>
                  ) : (
                    `Apply to ${selectedIds.size}`
                  )}
                </button>
              </div>
            </div>
          )}

          {/* Beneficiary Tracking Data Grid */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <SlidersHorizontal className="w-4 h-4 text-slate-400" />
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  Beneficiary Branding Register
                </h2>
                <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  ({filteredRecords.length.toLocaleString('en-IN')})
                </span>
              </div>
              {fetchedAt && (
                <span className="text-[11px] font-mono tabular-nums text-slate-400">
                  Synced {new Date(fetchedAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
                </span>
              )}
            </div>

            {filteredRecords.length === 0 ? (
              <div className="py-16 px-6 text-center space-y-3">
                <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                  No beneficiaries match your current filters
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                  Try clearing one or more filters or broadening your search term to view beneficiaries across all activities.
                </p>
                {hasActiveFilters && (
                  <button
                    onClick={resetFilters}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-indigo-600 text-white hover:bg-indigo-700"
                  >
                    Clear All Filters
                  </button>
                )}
              </div>
            ) : (
              <>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        {isAdmin && (
                          <th className="py-2.5 pl-4 pr-2 w-10">
                            <input
                              type="checkbox"
                              checked={allOnPageSelected}
                              onChange={toggleSelectPage}
                              aria-label="Select all rows on page"
                              className="rounded border-slate-300 dark:border-slate-600 text-indigo-600 focus:ring-indigo-500"
                            />
                          </th>
                        )}
                        <th className="py-2.5 px-3">Beneficiary ID</th>
                        <th className="py-2.5 px-3">Beneficiary Name</th>
                        <th className="py-2.5 px-3">Cluster / GP / Village</th>
                        <th className="py-2.5 px-3">Activity</th>
                        <th className="py-2.5 px-3">Branding Status</th>
                        <th className="py-2.5 px-3">Branding Type</th>
                        <th className="py-2.5 px-3">Updated</th>
                        {isAdmin && <th className="py-2.5 pl-3 pr-4 text-right">Action</th>}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-xs">
                      {paginatedRecords.map((row) => {
                        const isChecked = selectedIds.has(row.beneficiaryId);
                        const isCovered = row.brandingStatus === 'Covered';
                        return (
                          <tr
                            key={row.beneficiaryId}
                            className={`transition-colors ${
                              isChecked
                                ? 'bg-indigo-50/50 dark:bg-indigo-950/20'
                                : 'hover:bg-slate-50/80 dark:hover:bg-slate-800/40'
                            }`}
                          >
                            {isAdmin && (
                              <td className="py-2.5 pl-4 pr-2">
                                <input
                                  type="checkbox"
                                  checked={isChecked}
                                  onChange={() => toggleSelectRow(row.beneficiaryId)}
                                  aria-label={`Select ${row.name}`}
                                  className="rounded border-slate-300 dark:border-slate-600 text-indigo-600 focus:ring-indigo-500"
                                />
                              </td>
                            )}
                            <td className="py-2.5 px-3 whitespace-nowrap">
                              <div className="font-mono tabular-nums font-semibold text-slate-800 dark:text-slate-200">
                                {row.beneficiaryId}
                              </div>
                              {row.hhId && row.hhId !== row.beneficiaryId && (
                                <div className="font-mono tabular-nums text-[11px] text-slate-400">
                                  HH: {row.hhId}
                                </div>
                              )}
                            </td>
                            <td className="py-2.5 px-3 font-semibold text-slate-900 dark:text-white min-w-[160px]">
                              {row.name}
                            </td>
                            <td className="py-2.5 px-3 text-slate-600 dark:text-slate-300 min-w-[190px]">
                              <div className="font-medium text-slate-800 dark:text-slate-200">{row.village}</div>
                              <div className="text-[11px] text-slate-400">
                                {row.cluster} · {row.gp}
                              </div>
                            </td>
                            <td className="py-2.5 px-3 text-slate-700 dark:text-slate-300 whitespace-nowrap font-medium">
                              {row.activityLabel}
                            </td>
                            <td className="py-2.5 px-3 whitespace-nowrap">
                              <span
                                className={`inline-flex items-center gap-1.5 font-semibold text-xs px-2 py-0.5 rounded-md ${
                                  isCovered
                                    ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300'
                                    : 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300'
                                }`}
                              >
                                {isCovered ? (
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                ) : (
                                  <Clock className="w-3.5 h-3.5" />
                                )}
                                {row.brandingStatus}
                              </span>
                            </td>
                            <td className="py-2.5 px-3 whitespace-nowrap">
                              {isCovered && row.brandingType ? (
                                <span
                                  className={`font-semibold ${
                                    BRANDING_TYPE_COLORS[row.brandingType as BrandingType]?.text ||
                                    'text-slate-700 dark:text-slate-200'
                                  }`}
                                >
                                  {row.brandingType}
                                </span>
                              ) : (
                                <span className="text-slate-400">—</span>
                              )}
                            </td>
                            <td className="py-2.5 px-3 whitespace-nowrap">
                              {row.updatedAt || row.updatedBy ? (
                                <div>
                                  <div className="font-mono tabular-nums text-[11px] text-slate-700 dark:text-slate-300">
                                    {formatUpdatedDate(row.updatedAt)}
                                  </div>
                                  {row.updatedBy && (
                                    <div className="text-[11px] text-slate-400">{row.updatedBy}</div>
                                  )}
                                </div>
                              ) : (
                                <span className="text-slate-400">—</span>
                              )}
                            </td>
                            {isAdmin && (
                              <td className="py-2.5 pl-3 pr-4 text-right whitespace-nowrap">
                                <button
                                  onClick={() => openEditModal(row)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-indigo-500 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors"
                                >
                                  <Edit3 className="w-3 h-3" />
                                  Update
                                </button>
                              </td>
                            )}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Pagination Bar */}
                <div className="px-5 py-3 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400">
                  <div className="flex items-center gap-3">
                    <span className="tabular-nums">
                      Showing{' '}
                      <strong className="text-slate-800 dark:text-slate-200">
                        {pageStartIndex + 1}–{Math.min(pageStartIndex + pageSize, filteredRecords.length)}
                      </strong>{' '}
                      of{' '}
                      <strong className="text-slate-800 dark:text-slate-200">
                        {filteredRecords.length.toLocaleString('en-IN')}
                      </strong>
                    </span>
                    <select
                      value={pageSize}
                      onChange={(e) => setPageSize(Number(e.target.value))}
                      aria-label="Rows per page"
                      className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-200 text-xs font-mono tabular-nums"
                    >
                      <option value={25}>25 / page</option>
                      <option value={50}>50 / page</option>
                      <option value={100}>100 / page</option>
                    </select>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                      disabled={safePage <= 1}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-200 hover:bg-slate-50 disabled:opacity-40"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                      Prev
                    </button>
                    <span className="font-mono tabular-nums px-2 text-slate-700 dark:text-slate-300">
                      Page {safePage} of {totalPages}
                    </span>
                    <button
                      onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                      disabled={safePage >= totalPages}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-200 hover:bg-slate-50 disabled:opacity-40"
                    >
                      Next
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        </>
      )}

      {/* Admin Single Update Modal */}
      {isAdmin && editingRecord && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="branding-edit-modal-title"
        >
          <div className="w-full max-w-md rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div>
                <h3 id="branding-edit-modal-title" className="text-base font-bold text-slate-900 dark:text-white">
                  Update Branding Status
                </h3>
                <p className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400 mt-0.5">
                  {editingRecord.beneficiaryId}
                  {editingRecord.hhId && editingRecord.hhId !== editingRecord.beneficiaryId
                    ? ` · HH ${editingRecord.hhId}`
                    : ''}
                </p>
              </div>
              <button
                onClick={() => !singleSaving && setEditingRecord(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-700"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-5">
              {/* Beneficiary Details Summary */}
              <div className="rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3.5 text-xs space-y-1">
                <div className="text-sm font-bold text-slate-900 dark:text-white">{editingRecord.name}</div>
                <div className="text-slate-600 dark:text-slate-400">
                  {editingRecord.activityLabel} · {editingRecord.cluster} · {editingRecord.gp} · {editingRecord.village}
                </div>
              </div>

              {/* Status Toggle */}
              <div className="space-y-2">
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                  Branding Status
                </label>
                <div className="grid grid-cols-2 gap-2.5">
                  {(['Covered', 'Pending'] as const).map((statusOption) => {
                    const selected = editStatus === statusOption;
                    return (
                      <button
                        key={statusOption}
                        type="button"
                        onClick={() => {
                          setEditStatus(statusOption);
                          if (statusOption === 'Covered' && !editType) {
                            setEditType('Board');
                          }
                          if (statusOption === 'Pending') {
                            setEditType('');
                          }
                        }}
                        className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg border text-sm font-semibold transition-colors ${
                          selected
                            ? statusOption === 'Covered'
                              ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300'
                              : 'border-amber-600 bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300'
                            : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                        }`}
                      >
                        {statusOption === 'Covered' ? (
                          <CheckCircle2 className="w-4 h-4" />
                        ) : (
                          <Clock className="w-4 h-4" />
                        )}
                        {statusOption}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Branding Type Selector (Required when Covered) */}
              {editStatus === 'Covered' ? (
                <div className="space-y-2">
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                    Branding Type
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    {BRANDING_TYPES.map((typeOption) => {
                      const active = editType === typeOption;
                      return (
                        <button
                          key={typeOption}
                          type="button"
                          onClick={() => setEditType(typeOption)}
                          className={`py-2.5 px-3 rounded-lg border text-xs font-semibold text-left flex items-center gap-2 transition-colors ${
                            active
                              ? 'border-indigo-600 bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300'
                              : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                          }`}
                        >
                          <span className={`w-2.5 h-2.5 rounded-sm ${BRANDING_TYPE_COLORS[typeOption].dot}`} />
                          {typeOption}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Setting status to <strong>Pending</strong> clears any assigned branding type for this beneficiary.
                </p>
              )}

              {modalError && (
                <div className="rounded-lg border border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-950/40 px-3 py-2 text-xs text-red-700 dark:text-red-300">
                  {modalError}
                </div>
              )}
            </div>

            <div className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setEditingRecord(null)}
                disabled={singleSaving}
                className="px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveSingle}
                disabled={singleSaving || (editStatus === 'Covered' && !editType)}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-50 transition-colors"
              >
                {singleSaving ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    Saving...
                  </>
                ) : (
                  'Save Update'
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default BrandingDashboard;
