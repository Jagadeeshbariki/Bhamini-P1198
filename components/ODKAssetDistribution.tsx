import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { ASSETS_DATA_URL, getProxyUrl } from '../config';
import {
    BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip, ResponsiveContainer,
    AreaChart, Area, Cell
} from 'recharts';
import {
    Clock, Box,
    Filter, Download, Search, AlertTriangle, ArrowUpDown,
    Menu, X, ArrowLeft, RefreshCw, Users, UserCheck, UserX, Package,
    Eye, FileSpreadsheet, Image as ImageIcon, ChevronDown, ChevronUp
} from 'lucide-react';
import {
    fetchBeneficiaryMasterList,
    fetchOdkMaterialDistributions,
    formatClusterLabel,
    normalizeActivityName,
    normalizeBeneficiaryId,
    parseCsvRows,
    type MasterBeneficiaryRecord,
    type OdkMaterialDistributionRecord
} from '../utils/materialDistribution';

const customStyles = `
  .pbi-scrollbar::-webkit-scrollbar {
    width: 6px;
    height: 6px;
  }
  .pbi-scrollbar::-webkit-scrollbar-track {
    background: transparent;
  }
  .pbi-scrollbar::-webkit-scrollbar-thumb {
    background: #cbd5e1;
    border-radius: 4px;
  }
  .pbi-scrollbar::-webkit-scrollbar-thumb:hover {
    background: #94a3b8;
  }
`;

const CHART_COLORS = ['#4f46e5', '#10b981', '#0ea5e9', '#f59e0b', '#ec4899', '#8b5cf6', '#14b8a6', '#f43f5e'];

interface EnrichedDistributionRow {
    unique_id: string;
    submission_id: string;
    repeat_id: string;
    cluster: string;
    gp: string;
    village: string;
    beneficiary_id: string;
    beneficiary_name: string;
    hh_id: string;
    activity: string;
    material_name: string;
    material_code: string;
    material_id: string;
    quantity: number;
    unit: string;
    distribution_date: string;
    distributor_name: string;
    photo: string;
    submission_date: string;
    submitter: string;
    financial_year: string;
    matched: boolean;
    masterBeneficiary?: MasterBeneficiaryRecord;
}

interface BeneficiaryProfileData {
    beneficiaryId: string;
    beneficiaryName: string;
    hhId: string;
    hhHeadName: string;
    cluster: string;
    gp: string;
    village: string;
    phoneNumber: string;
    gender: string;
    age: number;
    activities: string[];
    matchedInMaster: boolean;
    records: EnrichedDistributionRow[];
}

type SortKey =
    | 'cluster'
    | 'gp'
    | 'village'
    | 'beneficiary_id'
    | 'beneficiary_name'
    | 'material_name'
    | 'quantity'
    | 'unit'
    | 'distribution_date';

function computeFinancialYear(dateStr: string): string {
    if (!dateStr) return '';
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return '';
    const month = d.getMonth();
    const year = d.getFullYear();
    return month >= 3 ? `${year}-${String(year + 1).slice(2)}` : `${year - 1}-${String(year).slice(2)}`;
}

function formatQty(val: number): string {
    if (!Number.isFinite(val)) return '0';
    return Number.isInteger(val) ? val.toLocaleString() : val.toLocaleString(undefined, { maximumFractionDigits: 2 });
}

function escapeHtml(value: string): string {
    return String(value ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

interface Props {
    onBack?: () => void;
}

const ODKAssetDistribution: React.FC<Props> = ({ onBack }) => {
    const [activeTab, setActiveTab] = useState<'distribution' | 'targets'>('distribution');

    // Data state
    const [masterBeneficiaries, setMasterBeneficiaries] = useState<MasterBeneficiaryRecord[]>([]);
    const [odkRecords, setOdkRecords] = useState<OdkMaterialDistributionRecord[]>([]);
    const [targets, setTargets] = useState<any[]>([]);
    const [codeToTargetInfo, setCodeToTargetInfo] = useState<Record<string, { name: string; activity: string }>>({});

    // Sync & error state
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [lastSynced, setLastSynced] = useState<string | null>(null);
    const [submissionsCount, setSubmissionsCount] = useState<number>(0);
    const [odkError, setOdkError] = useState<string | null>(null);
    const [sheetsError, setSheetsError] = useState<string | null>(null);
    const [exportMessage, setExportMessage] = useState<string | null>(null);

    // Main Dashboard Filters (all 6 required + working together)
    const [filterCluster, setFilterCluster] = useState('All');
    const [filterGP, setFilterGP] = useState('All');
    const [filterVillage, setFilterVillage] = useState('All');
    const [filterBeneficiaryId, setFilterBeneficiaryId] = useState('');
    const [filterMaterialName, setFilterMaterialName] = useState('All');
    const [filterDistributionDate, setFilterDistributionDate] = useState('');

    // Target tab filters
    const [targetFilterFY, setTargetFilterFY] = useState('All');
    const [targetFilterCluster, setTargetFilterCluster] = useState('Globally');
    const [targetFilterActivity, setTargetFilterActivity] = useState('All');
    const [targetSearchTable, setTargetSearchTable] = useState('');
    const [targetPage, setTargetPage] = useState(1);

    // Table controls (Detailed Material Distribution table)
    const [tableSearch, setTableSearch] = useState('');
    const [sortConfig, setSortConfig] = useState<{ key: SortKey; direction: 'asc' | 'desc' }>({
        key: 'distribution_date',
        direction: 'desc'
    });
    const [page, setPage] = useState(1);
    const [rowsPerPage, setRowsPerPage] = useState(15);
    const [showUnmatchedPanel, setShowUnmatchedPanel] = useState(false);
    const [showNotReceivedPanel, setShowNotReceivedPanel] = useState(false);

    // Modals & UI state
    const [sidebarOpen, setSidebarOpen] = useState(false);
    const [selectedProfile, setSelectedProfile] = useState<BeneficiaryProfileData | null>(null);
    const [previewImage, setPreviewImage] = useState<string | null>(null);

    const fetchAndApplyData = useCallback(async (forceRefreshOdk = false) => {
        const masterPromise = fetchBeneficiaryMasterList()
            .then(data => ({ ok: true as const, data }))
            .catch((err: any) => ({ ok: false as const, error: err?.message || 'Failed to load Beneficiary Master Data from Google Sheets.' }));

        const odkPromise = fetchOdkMaterialDistributions(forceRefreshOdk)
            .then(res => ({ ok: true as const, res }))
            .catch((err: any) => ({ ok: false as const, error: err?.message || 'ODK Central Material Distribution API is unavailable.' }));

        const targetPromise = fetch(getProxyUrl(`${ASSETS_DATA_URL}&t=${Date.now()}`))
            .then(async res => (res.ok ? res.text() : ''))
            .catch(() => '');

        const [masterRes, odkRes, targetText] = await Promise.all([masterPromise, odkPromise, targetPromise]);

        if (masterRes.ok) {
            setMasterBeneficiaries(masterRes.data);
            setSheetsError(null);
        } else {
            setSheetsError(masterRes.error);
        }

        if (odkRes.ok) {
            // Client-side safety deduplication by unique_id
            const dedupeMap = new Map<string, OdkMaterialDistributionRecord>();
            odkRes.res.data.forEach(item => {
                const key = item.unique_id || `${item.submission_id}::${item.repeat_id}`;
                if (!dedupeMap.has(key)) {
                    dedupeMap.set(key, item);
                }
            });
            setOdkRecords(Array.from(dedupeMap.values()));
            setLastSynced(odkRes.res.last_synced || new Date().toISOString());
            setSubmissionsCount(odkRes.res.submissions_count || 0);
            setOdkError(null);
        } else {
            setOdkError(odkRes.error);
        }

        if (targetText) {
            const rows = parseCsvRows(targetText);
            if (rows.length >= 2) {
                const headers = rows[0].map(h => h.trim().toUpperCase());
                const parsedTargets: any[] = [];
                const codeMap: Record<string, { name: string; activity: string }> = {};

                rows.slice(1).forEach(vals => {
                    const row: Record<string, string> = {};
                    headers.forEach((h, idx) => {
                        if (h && !Object.prototype.hasOwnProperty.call(row, h)) {
                            row[h] = (vals[idx] || '').trim();
                        }
                    });
                    const aName = row['ASSET_NAME'] || row['ASSET NAME'] || '';
                    const aCode = row['ASSET_CODE'] || '';
                    const act = row['ACTIVITY'] || row['BUDGET HEAD'] || '';
                    const fy = row['FY'] || '';
                    const units = row['TARGET_UNITS'] || row['UNITS'] || '';
                    const targetQty = parseFloat(row['TARGET_QTY']) || parseFloat(row['NUMBER OF ASSET PURCHASED']) || 0;
                    const cluster = formatClusterLabel(row['CLUSTER'] || 'Globally');

                    if (aCode) {
                        codeMap[aCode] = { name: aName, activity: act };
                    }
                    if (targetQty > 0) {
                        parsedTargets.push({
                            Transaction_ID: row['TRANSACTION_ID'] || '',
                            Asset_Name: aName,
                            Asset_Code: aCode,
                            Activity: act,
                            Activity_Code: row['ACTIVITY_CODE'] || '',
                            Financial_Year: fy,
                            Target_Units: units,
                            Target_Qty: targetQty,
                            Cluster: cluster === 'Unknown' ? 'Globally' : cluster
                        });
                    }
                });
                setTargets(parsedTargets);
                setCodeToTargetInfo(codeMap);
            }
        }

        setLoading(false);
        setRefreshing(false);
    }, []);

    const loadAllData = useCallback(async (forceRefreshOdk = false) => {
        if (forceRefreshOdk) {
            setRefreshing(true);
        } else {
            setLoading(true);
        }
        await fetchAndApplyData(forceRefreshOdk);
    }, [fetchAndApplyData]);

    useEffect(() => {
        let active = true;
        void (async () => {
            if (!active) return;
            await fetchAndApplyData(false);
        })();
        return () => { active = false; };
    }, [fetchAndApplyData]);

    useEffect(() => {
        const handleKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                if (previewImage) setPreviewImage(null);
                else if (selectedProfile) setSelectedProfile(null);
            }
        };
        window.addEventListener('keydown', handleKey);
        return () => window.removeEventListener('keydown', handleKey);
    }, [previewImage, selectedProfile]);

    // Build Beneficiary Master Lookups (preserving all Google Sheets beneficiary records)
    const { uniqueMasterBeneficiaries, masterByBenId, masterByBenActivity } = useMemo(() => {
        const byId = new Map<string, MasterBeneficiaryRecord[]>();
        const byIdAct = new Map<string, MasterBeneficiaryRecord>();
        const uniqueById = new Map<string, MasterBeneficiaryRecord & { activities: string[] }>();

        masterBeneficiaries.forEach(b => {
            const normId = normalizeBeneficiaryId(b.beneficiaryId);
            if (!normId) return;

            const normalizedCluster = formatClusterLabel(b.cluster);
            const normalizedRecord: MasterBeneficiaryRecord = {
                ...b,
                beneficiaryId: normId,
                cluster: normalizedCluster
            };

            const existingList = byId.get(normId) || [];
            existingList.push(normalizedRecord);
            byId.set(normId, existingList);

            const actKey = `${normId}::${normalizeActivityName(b.activity).toLowerCase()}`;
            if (!byIdAct.has(actKey)) {
                byIdAct.set(actKey, normalizedRecord);
            }

            if (!uniqueById.has(normId)) {
                uniqueById.set(normId, {
                    ...normalizedRecord,
                    activities: b.activity ? [b.activity] : []
                });
            } else {
                const entry = uniqueById.get(normId)!;
                if (b.activity && !entry.activities.includes(b.activity)) {
                    entry.activities.push(b.activity);
                }
            }
        });

        return {
            uniqueMasterBeneficiaries: Array.from(uniqueById.values()),
            masterByBenId: byId,
            masterByBenActivity: byIdAct
        };
    }, [masterBeneficiaries]);

    // Integrate ODK Material Distribution Repeat Records with Google Sheets Beneficiary Master Data
    const { matchedRows, unmatchedRows } = useMemo(() => {
        const matched: EnrichedDistributionRow[] = [];
        const unmatched: EnrichedDistributionRow[] = [];

        odkRecords.forEach(rec => {
            const normId = normalizeBeneficiaryId(rec.beneficiary_id);
            const normAct = normalizeActivityName(rec.activity || '');
            const actKey = `${normId}::${normAct.toLowerCase()}`;

            const masterExact = masterByBenActivity.get(actKey);
            const masterFallback = masterByBenId.get(normId)?.[0];
            const master = masterExact || masterFallback;

            const distDate = rec.distribution_date || (rec.submission_date ? rec.submission_date.split('T')[0] : '');

            const enriched: EnrichedDistributionRow = {
                unique_id: rec.unique_id,
                submission_id: rec.submission_id,
                repeat_id: rec.repeat_id,
                cluster: master?.cluster || formatClusterLabel(rec.cluster),
                gp: (master?.gp || rec.gp || 'Unknown').trim(),
                village: (master?.village || rec.village || 'Unknown').trim(),
                beneficiary_id: normId || rec.beneficiary_id || '',
                beneficiary_name: (master?.beneficiaryName || rec.beneficiary_name || 'Unknown').trim(),
                hh_id: master?.hhId || rec.farmer_id || '',
                activity: master?.activity || normAct || rec.activity || 'General',
                material_name: (rec.material_name || rec.material_code || 'Unknown Material').trim(),
                material_code: rec.material_code || '',
                material_id: rec.material_id || '',
                quantity: Number(rec.quantity) || 0,
                unit: (rec.unit || 'Units').trim(),
                distribution_date: distDate,
                distributor_name: rec.distributor_name || rec.submitter || '',
                photo: rec.photo || '',
                submission_date: rec.submission_date || '',
                submitter: rec.submitter || '',
                financial_year: computeFinancialYear(distDate),
                matched: Boolean(master),
                masterBeneficiary: master
            };

            if (master) {
                matched.push(enriched);
            } else {
                unmatched.push(enriched);
            }
        });

        return { matchedRows: matched, unmatchedRows: unmatched };
    }, [odkRecords, masterByBenActivity, masterByBenId]);

    // Combined Cascading Filter Options
    const clusterOptions = useMemo(() => {
        const set = new Set<string>();
        uniqueMasterBeneficiaries.forEach(b => { if (b.cluster && b.cluster !== 'Unknown') set.add(b.cluster); });
        matchedRows.forEach(r => { if (r.cluster && r.cluster !== 'Unknown') set.add(r.cluster); });
        return ['All', ...Array.from(set).sort()];
    }, [uniqueMasterBeneficiaries, matchedRows]);

    const gpOptions = useMemo(() => {
        const set = new Set<string>();
        uniqueMasterBeneficiaries.forEach(b => {
            if ((filterCluster === 'All' || b.cluster === filterCluster) && b.gp) set.add(b.gp.trim());
        });
        matchedRows.forEach(r => {
            if ((filterCluster === 'All' || r.cluster === filterCluster) && r.gp && r.gp !== 'Unknown') set.add(r.gp);
        });
        return ['All', ...Array.from(set).sort()];
    }, [uniqueMasterBeneficiaries, matchedRows, filterCluster]);

    const villageOptions = useMemo(() => {
        const set = new Set<string>();
        uniqueMasterBeneficiaries.forEach(b => {
            if (
                (filterCluster === 'All' || b.cluster === filterCluster) &&
                (filterGP === 'All' || b.gp.trim() === filterGP) &&
                b.village
            ) {
                set.add(b.village.trim());
            }
        });
        matchedRows.forEach(r => {
            if (
                (filterCluster === 'All' || r.cluster === filterCluster) &&
                (filterGP === 'All' || r.gp === filterGP) &&
                r.village && r.village !== 'Unknown'
            ) {
                set.add(r.village);
            }
        });
        return ['All', ...Array.from(set).sort()];
    }, [uniqueMasterBeneficiaries, matchedRows, filterCluster, filterGP]);

    const materialOptions = useMemo(() => {
        const set = new Set<string>();
        matchedRows.forEach(r => {
            if (r.material_name) set.add(r.material_name);
        });
        return ['All', ...Array.from(set).sort()];
    }, [matchedRows]);

    const dateOptions = useMemo(() => {
        const set = new Set<string>();
        matchedRows.forEach(r => {
            if (r.distribution_date) set.add(r.distribution_date);
        });
        return Array.from(set).sort((a, b) => b.localeCompare(a));
    }, [matchedRows]);

    // Apply ALL 6 filters together to Beneficiaries & Material Distribution rows
    const filteredBeneficiaries = useMemo(() => {
        const benIdQuery = filterBeneficiaryId.trim().toLowerCase();
        return uniqueMasterBeneficiaries.filter(b => {
            if (filterCluster !== 'All' && b.cluster !== filterCluster) return false;
            if (filterGP !== 'All' && b.gp.trim() !== filterGP) return false;
            if (filterVillage !== 'All' && b.village.trim() !== filterVillage) return false;
            if (benIdQuery && !b.beneficiaryId.toLowerCase().includes(benIdQuery) && !b.beneficiaryName.toLowerCase().includes(benIdQuery)) {
                return false;
            }
            return true;
        });
    }, [uniqueMasterBeneficiaries, filterCluster, filterGP, filterVillage, filterBeneficiaryId]);

    const filteredDistributionRows = useMemo(() => {
        const benIdQuery = filterBeneficiaryId.trim().toLowerCase();
        return matchedRows.filter(r => {
            if (filterCluster !== 'All' && r.cluster !== filterCluster) return false;
            if (filterGP !== 'All' && r.gp !== filterGP) return false;
            if (filterVillage !== 'All' && r.village !== filterVillage) return false;
            if (benIdQuery && !r.beneficiary_id.toLowerCase().includes(benIdQuery) && !r.beneficiary_name.toLowerCase().includes(benIdQuery)) {
                return false;
            }
            if (filterMaterialName !== 'All' && r.material_name !== filterMaterialName) return false;
            if (filterDistributionDate && r.distribution_date !== filterDistributionDate) return false;
            return true;
        });
    }, [matchedRows, filterCluster, filterGP, filterVillage, filterBeneficiaryId, filterMaterialName, filterDistributionDate]);

    // 5 Required Summary Cards & Unit-Separated Quantities
    const summaryMetrics = useMemo(() => {
        const receivedBenIds = new Set<string>(filteredDistributionRows.map(r => r.beneficiary_id));
        const totalBeneficiaries = filteredBeneficiaries.length;
        const receivedBeneficiaries = filteredBeneficiaries.filter(b => receivedBenIds.has(b.beneficiaryId));
        const notReceivedBeneficiaries = filteredBeneficiaries.filter(b => !receivedBenIds.has(b.beneficiaryId));

        // Total Quantity Distributed calculated separately by Material + Unit AND by Unit (never mixing units!)
        const byUnit = new Map<string, number>();
        const byMaterialUnit = new Map<string, {
            material_name: string;
            unit: string;
            total_quantity: number;
            record_count: number;
            beneficiaries: Set<string>;
        }>();

        filteredDistributionRows.forEach(r => {
            const unit = r.unit || 'Units';
            byUnit.set(unit, (byUnit.get(unit) || 0) + r.quantity);

            const muKey = `${r.material_name}|||${unit}`;
            if (!byMaterialUnit.has(muKey)) {
                byMaterialUnit.set(muKey, {
                    material_name: r.material_name,
                    unit,
                    total_quantity: 0,
                    record_count: 0,
                    beneficiaries: new Set()
                });
            }
            const entry = byMaterialUnit.get(muKey)!;
            entry.total_quantity += r.quantity;
            entry.record_count += 1;
            entry.beneficiaries.add(r.beneficiary_id);
        });

        const unitTotals = Array.from(byUnit.entries())
            .map(([unit, total]) => ({ unit, total }))
            .sort((a, b) => b.total - a.total);

        const materialUnitSummary = Array.from(byMaterialUnit.values())
            .map(item => ({
                material_name: item.material_name,
                unit: item.unit,
                label: `${item.material_name} (${item.unit})`,
                total_quantity: item.total_quantity,
                record_count: item.record_count,
                beneficiary_count: item.beneficiaries.size
            }))
            .sort((a, b) => b.record_count - a.record_count);

        return {
            totalBeneficiaries,
            beneficiariesReceived: receivedBeneficiaries.length,
            beneficiariesNotReceived: notReceivedBeneficiaries.length,
            notReceivedBeneficiaries,
            totalRecords: filteredDistributionRows.length,
            unitTotals,
            materialUnitSummary
        };
    }, [filteredBeneficiaries, filteredDistributionRows]);

    // 5 Interactive Visualizations Data
    const materialChartData = useMemo(() => {
        return summaryMetrics.materialUnitSummary.slice(0, 14);
    }, [summaryMetrics.materialUnitSummary]);

    const clusterChartData = useMemo(() => {
        const map = new Map<string, { name: string; records: number; beneficiaries: Set<string> }>();
        filteredDistributionRows.forEach(r => {
            const k = r.cluster || 'Unknown';
            if (!map.has(k)) map.set(k, { name: k, records: 0, beneficiaries: new Set() });
            const entry = map.get(k)!;
            entry.records += 1;
            entry.beneficiaries.add(r.beneficiary_id);
        });
        return Array.from(map.values())
            .map(x => ({ name: x.name, records: x.records, beneficiaries: x.beneficiaries.size }))
            .sort((a, b) => b.records - a.records);
    }, [filteredDistributionRows]);

    const gpChartData = useMemo(() => {
        const map = new Map<string, { name: string; records: number; beneficiaries: Set<string> }>();
        filteredDistributionRows.forEach(r => {
            const k = r.gp || 'Unknown';
            if (!map.has(k)) map.set(k, { name: k, records: 0, beneficiaries: new Set() });
            const entry = map.get(k)!;
            entry.records += 1;
            entry.beneficiaries.add(r.beneficiary_id);
        });
        return Array.from(map.values())
            .map(x => ({ name: x.name, records: x.records, beneficiaries: x.beneficiaries.size }))
            .sort((a, b) => b.records - a.records)
            .slice(0, 12);
    }, [filteredDistributionRows]);

    const villageChartData = useMemo(() => {
        const map = new Map<string, { name: string; records: number; beneficiaries: Set<string> }>();
        filteredDistributionRows.forEach(r => {
            const k = r.village || 'Unknown';
            if (!map.has(k)) map.set(k, { name: k, records: 0, beneficiaries: new Set() });
            const entry = map.get(k)!;
            entry.records += 1;
            entry.beneficiaries.add(r.beneficiary_id);
        });
        return Array.from(map.values())
            .map(x => ({ name: x.name, records: x.records, beneficiaries: x.beneficiaries.size }))
            .sort((a, b) => b.records - a.records)
            .slice(0, 12);
    }, [filteredDistributionRows]);

    const beneficiaryChartData = useMemo(() => {
        const map = new Map<string, {
            beneficiary_id: string;
            beneficiary_name: string;
            label: string;
            records: number;
            materials: Set<string>;
        }>();
        filteredDistributionRows.forEach(r => {
            const k = r.beneficiary_id;
            if (!map.has(k)) {
                map.set(k, {
                    beneficiary_id: k,
                    beneficiary_name: r.beneficiary_name,
                    label: `${r.beneficiary_name} (${k.slice(-4)})`,
                    records: 0,
                    materials: new Set()
                });
            }
            const entry = map.get(k)!;
            entry.records += 1;
            entry.materials.add(r.material_name);
        });
        return Array.from(map.values())
            .map(x => ({
                beneficiary_id: x.beneficiary_id,
                beneficiary_name: x.beneficiary_name,
                label: x.label,
                records: x.records,
                unique_materials: x.materials.size
            }))
            .sort((a, b) => b.records - a.records)
            .slice(0, 12);
    }, [filteredDistributionRows]);

    // Open Beneficiary Profile Modal from Table, Chart, or Not-Received List
    const openBeneficiaryProfile = useCallback((beneficiaryId: string) => {
        const normId = normalizeBeneficiaryId(beneficiaryId);
        const masterEntries = masterByBenId.get(normId) || [];
        const primary = masterEntries[0];
        const allRecords = matchedRows
            .filter(r => r.beneficiary_id === normId)
            .sort((a, b) => (b.distribution_date || '').localeCompare(a.distribution_date || ''));

        if (primary) {
            setSelectedProfile({
                beneficiaryId: normId,
                beneficiaryName: primary.beneficiaryName,
                hhId: primary.hhId,
                hhHeadName: primary.hhHeadName,
                cluster: primary.cluster,
                gp: primary.gp,
                village: primary.village,
                phoneNumber: primary.phoneNumber,
                gender: primary.gender,
                age: primary.age,
                activities: Array.from(new Set(masterEntries.map(m => m.activity).filter(Boolean))),
                matchedInMaster: true,
                records: allRecords
            });
            return;
        }

        const unmatchedBenRows = unmatchedRows.filter(r => r.beneficiary_id === normId);
        const firstUnmatched = unmatchedBenRows[0];
        if (firstUnmatched) {
            setSelectedProfile({
                beneficiaryId: normId,
                beneficiaryName: firstUnmatched.beneficiary_name,
                hhId: firstUnmatched.hh_id,
                hhHeadName: '-',
                cluster: firstUnmatched.cluster,
                gp: firstUnmatched.gp,
                village: firstUnmatched.village,
                phoneNumber: '-',
                gender: '-',
                age: 0,
                activities: Array.from(new Set(unmatchedBenRows.map(r => r.activity).filter(Boolean))),
                matchedInMaster: false,
                records: unmatchedBenRows
            });
        }
    }, [masterByBenId, matchedRows, unmatchedRows]);

    // Detailed Table Search + Sorting + Pagination
    const tableSearchedAndSorted = useMemo(() => {
        const q = tableSearch.trim().toLowerCase();
        const searched = q
            ? filteredDistributionRows.filter(r =>
                r.cluster.toLowerCase().includes(q) ||
                r.gp.toLowerCase().includes(q) ||
                r.village.toLowerCase().includes(q) ||
                r.beneficiary_id.toLowerCase().includes(q) ||
                r.beneficiary_name.toLowerCase().includes(q) ||
                r.material_name.toLowerCase().includes(q) ||
                r.material_id.toLowerCase().includes(q) ||
                r.unit.toLowerCase().includes(q) ||
                r.distribution_date.toLowerCase().includes(q)
            )
            : filteredDistributionRows;

        return [...searched].sort((a, b) => {
            const dir = sortConfig.direction === 'asc' ? 1 : -1;
            const av = a[sortConfig.key];
            const bv = b[sortConfig.key];
            if (typeof av === 'number' && typeof bv === 'number') {
                return (av - bv) * dir;
            }
            return String(av || '').localeCompare(String(bv || '')) * dir;
        });
    }, [filteredDistributionRows, tableSearch, sortConfig]);

    const totalPages = Math.max(1, Math.ceil(tableSearchedAndSorted.length / rowsPerPage));
    const currentPage = Math.min(page, totalPages);
    const paginatedRows = useMemo(() => {
        const start = (currentPage - 1) * rowsPerPage;
        return tableSearchedAndSorted.slice(start, start + rowsPerPage);
    }, [tableSearchedAndSorted, currentPage, rowsPerPage]);

    const toggleSort = (key: SortKey) => {
        setSortConfig(prev =>
            prev.key === key
                ? { key, direction: prev.direction === 'asc' ? 'desc' : 'asc' }
                : { key, direction: 'asc' }
        );
        setPage(1);
    };

    const resetAllFilters = () => {
        setFilterCluster('All');
        setFilterGP('All');
        setFilterVillage('All');
        setFilterBeneficiaryId('');
        setFilterMaterialName('All');
        setFilterDistributionDate('');
        setTableSearch('');
        setPage(1);
    };

    // Export CSV & Excel (.xls) without window.alert
    const triggerDownload = (blob: Blob, filename: string) => {
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.setAttribute('download', filename);
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
    };

    const exportToCSV = () => {
        if (tableSearchedAndSorted.length === 0) {
            setExportMessage('No records available to export for the current filters.');
            setTimeout(() => setExportMessage(null), 3500);
            return;
        }
        const headers = [
            'S.No', 'Cluster', 'GP', 'Village', 'Beneficiary ID',
            'Beneficiary Name', 'Material Name', 'Quantity', 'Unit', 'Distribution Date'
        ];
        const rows = tableSearchedAndSorted.map((r, idx) => [
            idx + 1,
            r.cluster,
            r.gp,
            r.village,
            r.beneficiary_id,
            r.beneficiary_name,
            r.material_name,
            r.quantity,
            r.unit,
            r.distribution_date
        ].map(v => `"${String(v ?? '').replace(/"/g, '""')}"`).join(','));

        const csvContent = '\uFEFF' + [headers.map(h => `"${h}"`).join(','), ...rows].join('\n');
        const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
        triggerDownload(blob, `Material_Distribution_ODK_${new Date().toISOString().split('T')[0]}.csv`);
    };

    const exportToExcel = () => {
        if (tableSearchedAndSorted.length === 0) {
            setExportMessage('No records available to export for the current filters.');
            setTimeout(() => setExportMessage(null), 3500);
            return;
        }
        const headers = [
            'S.No', 'Cluster', 'GP', 'Village', 'Beneficiary ID',
            'Beneficiary Name', 'Material Name', 'Quantity', 'Unit', 'Distribution Date'
        ];
        const headerHtml = headers.map(h => `<th style="background:#eef2ff;font-weight:bold;border:1px solid #cbd5e1;padding:6px;">${escapeHtml(h)}</th>`).join('');
        const bodyHtml = tableSearchedAndSorted.map((r, idx) => `
            <tr>
                <td style="border:1px solid #e2e8f0;padding:4px;">${idx + 1}</td>
                <td style="border:1px solid #e2e8f0;padding:4px;">${escapeHtml(r.cluster)}</td>
                <td style="border:1px solid #e2e8f0;padding:4px;">${escapeHtml(r.gp)}</td>
                <td style="border:1px solid #e2e8f0;padding:4px;">${escapeHtml(r.village)}</td>
                <td style="border:1px solid #e2e8f0;padding:4px;mso-number-format:'\\@';">${escapeHtml(r.beneficiary_id)}</td>
                <td style="border:1px solid #e2e8f0;padding:4px;">${escapeHtml(r.beneficiary_name)}</td>
                <td style="border:1px solid #e2e8f0;padding:4px;">${escapeHtml(r.material_name)}</td>
                <td style="border:1px solid #e2e8f0;padding:4px;">${r.quantity}</td>
                <td style="border:1px solid #e2e8f0;padding:4px;">${escapeHtml(r.unit)}</td>
                <td style="border:1px solid #e2e8f0;padding:4px;">${escapeHtml(r.distribution_date)}</td>
            </tr>
        `).join('');

        const html = `
            <html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40">
            <head><meta charset="UTF-8" /></head>
            <body>
                <table><thead><tr>${headerHtml}</tr></thead><tbody>${bodyHtml}</tbody></table>
            </body>
            </html>
        `;
        const blob = new Blob([html], { type: 'application/vnd.ms-excel;charset=utf-8;' });
        triggerDownload(blob, `Material_Distribution_ODK_${new Date().toISOString().split('T')[0]}.xls`);
    };

    // ---- Preserved Target vs Achievement Tab Computations (now powered by live ODK records) ----
    const liveDistributionsForTargets = useMemo(() => {
        return odkRecords
            .filter(r => r.quantity > 0)
            .map(r => {
                const aCode = r.material_id || r.material_code || '';
                const mapped = codeToTargetInfo[aCode];
                const distDate = r.distribution_date || (r.submission_date ? r.submission_date.split('T')[0] : '');
                return {
                    Asset_Code: aCode,
                    Asset_Name: mapped?.name || r.material_name || '',
                    Activity: mapped?.activity || normalizeActivityName(r.activity) || r.activity || '',
                    Cluster: formatClusterLabel(r.cluster),
                    Distributed_Qty: r.quantity,
                    Unit: r.unit,
                    Date: distDate,
                    Financial_Year: computeFinancialYear(distDate)
                };
            });
    }, [odkRecords, codeToTargetInfo]);

    const targetFyOptions = useMemo(() => [
        'All',
        ...Array.from(new Set([...targets.map(t => t.Financial_Year), ...liveDistributionsForTargets.map(d => d.Financial_Year)].filter(Boolean))).sort()
    ], [targets, liveDistributionsForTargets]);

    const targetClusterOptions = useMemo(() => [
        'Globally',
        ...Array.from(new Set([...targets.map(t => t.Cluster), ...liveDistributionsForTargets.map(d => d.Cluster)].filter(c => c && c !== 'Globally' && c !== 'Unknown'))).sort()
    ], [targets, liveDistributionsForTargets]);

    const targetActOptions = useMemo(() => [
        'All',
        ...Array.from(new Set([...targets.map(t => t.Activity), ...liveDistributionsForTargets.map(d => d.Activity)].filter(Boolean))).sort()
    ], [targets, liveDistributionsForTargets]);

    const fTargets = useMemo(() => {
        return targets.filter(t => {
            if (targetFilterFY !== 'All' && t.Financial_Year !== targetFilterFY) return false;
            if (targetFilterCluster !== 'Globally' && t.Cluster !== targetFilterCluster && t.Cluster !== 'Globally') return false;
            if (targetFilterActivity !== 'All' && t.Activity !== targetFilterActivity) return false;
            return true;
        }).map(t => targetFilterCluster !== 'Globally' && t.Cluster === 'Globally' ? { ...t, Cluster: targetFilterCluster } : t);
    }, [targets, targetFilterFY, targetFilterCluster, targetFilterActivity]);

    const fTargetDist = useMemo(() => {
        return liveDistributionsForTargets.filter(d => {
            if (targetFilterFY !== 'All' && d.Financial_Year !== targetFilterFY) return false;
            if (targetFilterCluster !== 'Globally' && d.Cluster !== targetFilterCluster) return false;
            if (targetFilterActivity !== 'All' && d.Activity !== targetFilterActivity) return false;
            return true;
        });
    }, [liveDistributionsForTargets, targetFilterFY, targetFilterCluster, targetFilterActivity]);

    const targetClusterStats = useMemo(() => {
        const map: Record<string, any> = {};
        fTargets.forEach(t => {
            if (!map[t.Cluster]) map[t.Cluster] = { name: t.Cluster, target: 0, dist: 0 };
            map[t.Cluster].target += t.Target_Qty;
        });
        fTargetDist.forEach(d => {
            if (!map[d.Cluster]) map[d.Cluster] = { name: d.Cluster, target: 0, dist: 0 };
            map[d.Cluster].dist += d.Distributed_Qty;
        });
        return Object.values(map).map((c: any) => ({
            ...c,
            achv: c.target > 0 ? (c.dist / c.target) * 100 : 0
        })).sort((a, b) => b.achv - a.achv);
    }, [fTargets, fTargetDist]);

    const targetActStats = useMemo(() => {
        const map: Record<string, any> = {};
        fTargets.forEach(t => {
            const k = t.Activity || 'Unknown';
            if (!map[k]) map[k] = { name: k, target: 0, dist: 0 };
            map[k].target += t.Target_Qty;
        });
        fTargetDist.forEach(d => {
            const k = d.Activity || 'Unknown';
            if (!map[k]) map[k] = { name: k, target: 0, dist: 0 };
            map[k].dist += d.Distributed_Qty;
        });
        return Object.values(map).map((a: any) => ({
            ...a,
            achv: a.target > 0 ? (a.dist / a.target) * 100 : 0
        })).sort((a, b) => b.target - a.target);
    }, [fTargets, fTargetDist]);

    const targetTrendData = useMemo(() => {
        const map: Record<string, number> = {};
        fTargetDist.forEach(d => {
            if (!d.Date) return;
            map[d.Date] = (map[d.Date] || 0) + 1;
        });
        return Object.keys(map).sort().map(date => ({ date, records: map[date] }));
    }, [fTargetDist]);

    const targetMaterialTable = useMemo(() => {
        const map: Record<string, any> = {};
        fTargets.forEach(t => {
            const k = `${t.Asset_Code}::${t.Target_Units || ''}`;
            if (!map[k]) {
                map[k] = {
                    cluster: targetFilterCluster,
                    activity: t.Activity,
                    material: t.Asset_Name,
                    code: t.Asset_Code,
                    unit: t.Target_Units || '',
                    target: 0,
                    dist: 0
                };
            }
            map[k].target += t.Target_Qty;
        });
        fTargetDist.forEach(d => {
            const matchingKey = Object.keys(map).find(k => k.startsWith(`${d.Asset_Code}::`)) || `${d.Asset_Code}::${d.Unit || ''}`;
            if (!map[matchingKey]) {
                map[matchingKey] = {
                    cluster: targetFilterCluster,
                    activity: d.Activity,
                    material: d.Asset_Name,
                    code: d.Asset_Code,
                    unit: d.Unit || '',
                    target: 0,
                    dist: 0
                };
            }
            map[matchingKey].dist += d.Distributed_Qty;
            if (!map[matchingKey].unit && d.Unit) map[matchingKey].unit = d.Unit;
        });
        return Object.values(map).map((r: any) => ({
            ...r,
            pending: Math.max(0, r.target - r.dist),
            achv: r.target > 0 ? (r.dist / r.target) * 100 : 0
        })).filter(r => {
            if (!targetSearchTable) return true;
            const s = targetSearchTable.toLowerCase();
            return (r.material || '').toLowerCase().includes(s) || (r.activity || '').toLowerCase().includes(s) || (r.code || '').toLowerCase().includes(s);
        }).sort((a, b) => b.achv - a.achv);
    }, [fTargets, fTargetDist, targetFilterCluster, targetSearchTable]);

    const targetRowsPerPage = 12;
    const targetTotalPages = Math.max(1, Math.ceil(targetMaterialTable.length / targetRowsPerPage));
    const targetPaginated = targetMaterialTable.slice((targetPage - 1) * targetRowsPerPage, targetPage * targetRowsPerPage);

    const getAchvColor = (pct: number) => {
        if (pct >= 90) return 'bg-emerald-500';
        if (pct >= 60) return 'bg-amber-400';
        return 'bg-rose-500';
    };

    const hasActiveFilters =
        filterCluster !== 'All' ||
        filterGP !== 'All' ||
        filterVillage !== 'All' ||
        filterBeneficiaryId.trim() !== '' ||
        filterMaterialName !== 'All' ||
        filterDistributionDate !== '';

    if (loading) {
        return (
            <div className="flex flex-col items-center justify-center h-screen bg-gray-50">
                <div className="w-16 h-16 border-4 border-indigo-200 border-t-indigo-600 rounded-full animate-spin" />
                <p className="mt-4 text-gray-600 font-semibold text-sm">
                    Syncing Google Sheets Beneficiaries &amp; Live ODK Material Distributions...
                </p>
            </div>
        );
    }

    return (
        <div className="flex h-screen bg-[#f3f4f6] font-sans overflow-hidden">
            <style dangerouslySetInnerHTML={{ __html: customStyles }} />

            {/* Sidebar Filters (Desktop) & Overlay (Mobile) */}
            <div className={`fixed inset-0 z-40 lg:static lg:block ${sidebarOpen ? 'block' : 'hidden'}`}>
                <div className="absolute inset-0 bg-gray-900/50 lg:hidden" onClick={() => setSidebarOpen(false)} />
                <div className="relative flex flex-col w-72 h-full bg-white border-r border-gray-200 shadow-xl lg:shadow-none">
                    <div className="flex items-center justify-between p-4 border-b border-gray-100">
                        <div className="flex items-center gap-2 text-indigo-600">
                            <Filter className="w-5 h-5" />
                            <span className="font-bold text-sm tracking-wide uppercase">
                                {activeTab === 'distribution' ? 'Distribution Filters' : 'Target Filters'}
                            </span>
                        </div>
                        <button className="lg:hidden p-1 text-gray-400 hover:text-gray-600" onClick={() => setSidebarOpen(false)}>
                            <X className="w-5 h-5" />
                        </button>
                    </div>

                    {activeTab === 'distribution' ? (
                        <div className="flex-1 overflow-y-auto pbi-scrollbar p-4 space-y-4">
                            <div>
                                <label className="block text-[10px] font-bold text-gray-500 uppercase tracking-wider mb-1.5">Cluster</label>
                                <select
                                    className="w-full bg-gray-50 border border-gray-200 text-gray-700 rounded-lg p-2 text-xs font-semibold focus:ring-1 focus:ring-indigo-500 outline-none"
                                    value={filterCluster}
                                    onChange={e => { setFilterCluster(e.target.value); setFilterGP('All'); setFilterVillage('All'); setPage(1); }}
                                >
                                    {clusterOptions.map(o => <option key={o} value={o}>{o}</option>)}
                                </select>
                            </div>

                            <div>
                                <label className="block text-[10px] font-bold text-gray-500 uppercase tracking-wider mb-1.5">Gram Panchayat (GP)</label>
                                <select
                                    className="w-full bg-gray-50 border border-gray-200 text-gray-700 rounded-lg p-2 text-xs font-semibold focus:ring-1 focus:ring-indigo-500 outline-none"
                                    value={filterGP}
                                    onChange={e => { setFilterGP(e.target.value); setFilterVillage('All'); setPage(1); }}
                                >
                                    {gpOptions.map(o => <option key={o} value={o}>{o}</option>)}
                                </select>
                            </div>

                            <div>
                                <label className="block text-[10px] font-bold text-gray-500 uppercase tracking-wider mb-1.5">Village</label>
                                <select
                                    className="w-full bg-gray-50 border border-gray-200 text-gray-700 rounded-lg p-2 text-xs font-semibold focus:ring-1 focus:ring-indigo-500 outline-none"
                                    value={filterVillage}
                                    onChange={e => { setFilterVillage(e.target.value); setPage(1); }}
                                >
                                    {villageOptions.map(o => <option key={o} value={o}>{o}</option>)}
                                </select>
                            </div>

                            <div>
                                <label className="block text-[10px] font-bold text-gray-500 uppercase tracking-wider mb-1.5">Beneficiary ID / Name</label>
                                <div className="relative">
                                    <Search className="w-3.5 h-3.5 text-gray-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                                    <input
                                        type="text"
                                        placeholder="Enter Beneficiary ID..."
                                        value={filterBeneficiaryId}
                                        onChange={e => { setFilterBeneficiaryId(e.target.value); setPage(1); }}
                                        className="w-full bg-gray-50 border border-gray-200 text-gray-700 rounded-lg pl-8 pr-3 py-2 text-xs font-semibold focus:ring-1 focus:ring-indigo-500 outline-none"
                                    />
                                </div>
                            </div>

                            <div>
                                <label className="block text-[10px] font-bold text-gray-500 uppercase tracking-wider mb-1.5">Material Name</label>
                                <select
                                    className="w-full bg-gray-50 border border-gray-200 text-gray-700 rounded-lg p-2 text-xs font-semibold focus:ring-1 focus:ring-indigo-500 outline-none"
                                    value={filterMaterialName}
                                    onChange={e => { setFilterMaterialName(e.target.value); setPage(1); }}
                                >
                                    {materialOptions.map(o => <option key={o} value={o}>{o}</option>)}
                                </select>
                            </div>

                            <div>
                                <label className="block text-[10px] font-bold text-gray-500 uppercase tracking-wider mb-1.5">Distribution Date</label>
                                <select
                                    className="w-full bg-gray-50 border border-gray-200 text-gray-700 rounded-lg p-2 text-xs font-semibold focus:ring-1 focus:ring-indigo-500 outline-none"
                                    value={filterDistributionDate}
                                    onChange={e => { setFilterDistributionDate(e.target.value); setPage(1); }}
                                >
                                    <option value="">All Dates ({dateOptions.length})</option>
                                    {dateOptions.map(d => <option key={d} value={d}>{d}</option>)}
                                </select>
                            </div>

                            <div className="pt-3 border-t border-gray-100">
                                <button
                                    onClick={resetAllFilters}
                                    disabled={!hasActiveFilters && !tableSearch}
                                    className="w-full py-2 bg-gray-100 hover:bg-gray-200 disabled:opacity-50 text-gray-700 rounded-lg text-xs font-bold transition-colors"
                                >
                                    Reset All Filters
                                </button>
                            </div>

                            <div className="p-3 bg-indigo-50/70 border border-indigo-100 rounded-xl space-y-1.5 text-[11px] text-indigo-900">
                                <p className="font-black uppercase text-[10px] tracking-wider text-indigo-600">Live Data Sources</p>
                                <p><span className="font-bold">Beneficiaries:</span> Google Sheets Master ({uniqueMasterBeneficiaries.length.toLocaleString()})</p>
                                <p><span className="font-bold">ODK Submissions:</span> {submissionsCount.toLocaleString()}</p>
                                <p><span className="font-bold">Repeat Records:</span> {odkRecords.length.toLocaleString()}</p>
                                <p><span className="font-bold">Unmatched IDs:</span> {new Set(unmatchedRows.map(r => r.beneficiary_id)).size}</p>
                            </div>
                        </div>
                    ) : (
                        <div className="flex-1 overflow-y-auto pbi-scrollbar p-4 space-y-4">
                            <div>
                                <label className="block text-[10px] font-bold text-gray-500 uppercase tracking-wider mb-1.5">Financial Year</label>
                                <select className="w-full bg-gray-50 border border-gray-200 text-gray-700 rounded-lg p-2 text-xs font-semibold outline-none" value={targetFilterFY} onChange={e => setTargetFilterFY(e.target.value)}>
                                    {targetFyOptions.map(o => <option key={o} value={o}>{o}</option>)}
                                </select>
                            </div>
                            <div>
                                <label className="block text-[10px] font-bold text-gray-500 uppercase tracking-wider mb-1.5">Cluster</label>
                                <select className="w-full bg-gray-50 border border-gray-200 text-gray-700 rounded-lg p-2 text-xs font-semibold outline-none" value={targetFilterCluster} onChange={e => setTargetFilterCluster(e.target.value)}>
                                    {targetClusterOptions.map(o => <option key={o} value={o}>{o}</option>)}
                                </select>
                            </div>
                            <div>
                                <label className="block text-[10px] font-bold text-gray-500 uppercase tracking-wider mb-1.5">Activity</label>
                                <select className="w-full bg-gray-50 border border-gray-200 text-gray-700 rounded-lg p-2 text-xs font-semibold outline-none" value={targetFilterActivity} onChange={e => setTargetFilterActivity(e.target.value)}>
                                    {targetActOptions.map(o => <option key={o} value={o}>{o}</option>)}
                                </select>
                            </div>
                            <button
                                onClick={() => { setTargetFilterFY('All'); setTargetFilterCluster('Globally'); setTargetFilterActivity('All'); }}
                                className="w-full py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg text-xs font-bold transition-colors"
                            >
                                Reset Target Filters
                            </button>
                        </div>
                    )}
                </div>
            </div>

            {/* Main Content Area */}
            <div className="flex-1 flex flex-col h-full overflow-hidden">
                {/* Header */}
                <header className="bg-white border-b border-gray-200 px-4 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-3 shrink-0 shadow-sm z-10">
                    <div className="flex items-center gap-3">
                        {onBack && (
                            <button onClick={onBack} className="p-2 -ml-2 rounded-lg text-gray-400 hover:text-gray-900 hover:bg-gray-100 transition-colors">
                                <ArrowLeft className="w-5 h-5" />
                            </button>
                        )}
                        <button className="lg:hidden p-2 -ml-2 text-gray-500 hover:text-gray-900" onClick={() => setSidebarOpen(true)}>
                            <Menu className="w-6 h-6" />
                        </button>
                        <div>
                            <h1 className="text-lg sm:text-xl font-black text-gray-900 tracking-tight flex items-center gap-2">
                                <Box className="w-5 h-5 text-indigo-600" />
                                MATERIAL DISTRIBUTION
                            </h1>
                            <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mt-0.5">
                                ODK Central Live Sync &amp; Beneficiary Master Integration
                            </p>
                        </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5">
                        {/* View Tabs */}
                        <div className="flex items-center bg-gray-100 p-1 rounded-lg">
                            <button
                                onClick={() => setActiveTab('distribution')}
                                className={`px-3 py-1.5 rounded-md text-xs font-bold transition-colors ${activeTab === 'distribution' ? 'bg-white text-indigo-700 shadow-sm' : 'text-gray-600 hover:text-gray-900'}`}
                            >
                                Beneficiary &amp; Materials
                            </button>
                            <button
                                onClick={() => setActiveTab('targets')}
                                className={`px-3 py-1.5 rounded-md text-xs font-bold transition-colors ${activeTab === 'targets' ? 'bg-white text-indigo-700 shadow-sm' : 'text-gray-600 hover:text-gray-900'}`}
                            >
                                Target vs Achievement
                            </button>
                        </div>

                        {lastSynced && (
                            <div className="hidden xl:flex items-center gap-1.5 px-3 py-1.5 bg-gray-50 border border-gray-200 rounded-lg text-[11px] font-semibold text-gray-600">
                                <Clock className="w-3.5 h-3.5 text-indigo-500" />
                                Last Synced: {new Date(lastSynced).toLocaleString()}
                            </div>
                        )}

                        <button
                            onClick={() => loadAllData(true)}
                            disabled={refreshing}
                            className="flex items-center gap-1.5 px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white rounded-lg text-xs font-bold shadow-sm transition-colors"
                        >
                            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
                            {refreshing ? 'Refreshing...' : 'Refresh Material Data'}
                        </button>
                    </div>
                </header>

                {/* Dashboard Canvas */}
                <div className="flex-1 overflow-y-auto pbi-scrollbar p-4 sm:p-6">
                    <div className="max-w-[1600px] mx-auto space-y-6">

                        {/* Error & Status Banners */}
                        {odkError && (
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 bg-rose-50 border border-rose-200 rounded-xl text-rose-900">
                                <div className="flex items-start gap-2.5">
                                    <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
                                    <div>
                                        <p className="text-xs font-black uppercase tracking-wider">ODK Central API Error</p>
                                        <p className="text-xs font-medium mt-0.5">{odkError}</p>
                                    </div>
                                </div>
                                <button
                                    onClick={() => loadAllData(true)}
                                    className="px-3.5 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-xs font-bold shrink-0"
                                >
                                    Retry Connection
                                </button>
                            </div>
                        )}

                        {sheetsError && (
                            <div className="flex items-start gap-2.5 p-4 bg-amber-50 border border-amber-200 rounded-xl text-amber-900">
                                <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                                <div>
                                    <p className="text-xs font-black uppercase tracking-wider">Google Sheets Master Data Warning</p>
                                    <p className="text-xs font-medium mt-0.5">{sheetsError}</p>
                                </div>
                            </div>
                        )}

                        {exportMessage && (
                            <div className="p-3 bg-indigo-50 border border-indigo-200 rounded-xl text-xs font-semibold text-indigo-800">
                                {exportMessage}
                            </div>
                        )}

                        {/* Mobile Last Synced strip */}
                        {lastSynced && (
                            <div className="xl:hidden flex items-center justify-between px-3 py-2 bg-white border border-gray-200 rounded-lg text-xs text-gray-600">
                                <span className="flex items-center gap-1.5 font-semibold">
                                    <Clock className="w-3.5 h-3.5 text-indigo-500" />
                                    Last Synced: {new Date(lastSynced).toLocaleString()}
                                </span>
                                <span className="font-bold text-indigo-600">{odkRecords.length.toLocaleString()} ODK records</span>
                            </div>
                        )}

                        {activeTab === 'distribution' ? (
                            <>
                                {/* 5 REQUIRED SUMMARY CARDS */}
                                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
                                    <div className="bg-white p-5 rounded-xl shadow-sm border border-gray-200 flex flex-col justify-between">
                                        <div className="flex items-center justify-between mb-3">
                                            <span className="text-[11px] font-bold text-gray-500 uppercase tracking-wider">Total Beneficiaries</span>
                                            <div className="p-2 bg-indigo-50 rounded-lg text-indigo-600"><Users className="w-4 h-4" /></div>
                                        </div>
                                        <div>
                                            <span className="text-2xl font-black text-gray-900">{summaryMetrics.totalBeneficiaries.toLocaleString()}</span>
                                            <p className="text-[11px] text-gray-400 font-medium mt-1">From Google Sheets Master</p>
                                        </div>
                                    </div>

                                    <div className="bg-white p-5 rounded-xl shadow-sm border border-gray-200 flex flex-col justify-between">
                                        <div className="flex items-center justify-between mb-3">
                                            <span className="text-[11px] font-bold text-gray-500 uppercase tracking-wider">Beneficiaries Received Materials</span>
                                            <div className="p-2 bg-emerald-50 rounded-lg text-emerald-600"><UserCheck className="w-4 h-4" /></div>
                                        </div>
                                        <div>
                                            <span className="text-2xl font-black text-emerald-700">{summaryMetrics.beneficiariesReceived.toLocaleString()}</span>
                                            <p className="text-[11px] text-emerald-600 font-semibold mt-1">
                                                {summaryMetrics.totalBeneficiaries > 0
                                                    ? `${((summaryMetrics.beneficiariesReceived / summaryMetrics.totalBeneficiaries) * 100).toFixed(1)}% coverage`
                                                    : '0% coverage'}
                                            </p>
                                        </div>
                                    </div>

                                    <div
                                        onClick={() => setShowNotReceivedPanel(v => !v)}
                                        className="bg-white p-5 rounded-xl shadow-sm border border-gray-200 hover:border-amber-300 cursor-pointer transition-colors flex flex-col justify-between"
                                    >
                                        <div className="flex items-center justify-between mb-3">
                                            <span className="text-[11px] font-bold text-gray-500 uppercase tracking-wider">Beneficiaries Not Received</span>
                                            <div className="p-2 bg-amber-50 rounded-lg text-amber-600"><UserX className="w-4 h-4" /></div>
                                        </div>
                                        <div>
                                            <span className="text-2xl font-black text-amber-700">{summaryMetrics.beneficiariesNotReceived.toLocaleString()}</span>
                                            <p className="text-[11px] text-amber-600 font-semibold mt-1 flex items-center gap-1">
                                                Click to {showNotReceivedPanel ? 'hide' : 'view'} list
                                            </p>
                                        </div>
                                    </div>

                                    <div className="bg-white p-5 rounded-xl shadow-sm border border-gray-200 flex flex-col justify-between">
                                        <div className="flex items-center justify-between mb-3">
                                            <span className="text-[11px] font-bold text-gray-500 uppercase tracking-wider">Total Distribution Records</span>
                                            <div className="p-2 bg-sky-50 rounded-lg text-sky-600"><Package className="w-4 h-4" /></div>
                                        </div>
                                        <div>
                                            <span className="text-2xl font-black text-gray-900">{summaryMetrics.totalRecords.toLocaleString()}</span>
                                            <p className="text-[11px] text-gray-400 font-medium mt-1">ODK material repeat rows</p>
                                        </div>
                                    </div>

                                    <div className="bg-white p-5 rounded-xl shadow-sm border border-indigo-200 flex flex-col justify-between">
                                        <div className="flex items-center justify-between mb-2">
                                            <span className="text-[11px] font-bold text-indigo-600 uppercase tracking-wider">Total Qty (By Unit)</span>
                                            <div className="p-1.5 bg-indigo-50 rounded-lg text-indigo-600"><Box className="w-4 h-4" /></div>
                                        </div>
                                        <div className="space-y-1 max-h-24 overflow-y-auto pbi-scrollbar pr-1">
                                            {summaryMetrics.unitTotals.length > 0 ? summaryMetrics.unitTotals.map(u => (
                                                <div key={u.unit} className="flex items-center justify-between text-xs">
                                                    <span className="font-semibold text-gray-500">{u.unit}</span>
                                                    <span className="font-black text-gray-900">{formatQty(u.total)}</span>
                                                </div>
                                            )) : (
                                                <span className="text-xs text-gray-400 font-medium">No quantities</span>
                                            )}
                                        </div>
                                    </div>
                                </div>

                                {/* Optional Expandable: Beneficiaries Not Received Materials */}
                                {showNotReceivedPanel && (
                                    <div className="bg-white rounded-xl border border-amber-200 shadow-sm overflow-hidden">
                                        <div className="px-5 py-3.5 bg-amber-50/70 border-b border-amber-100 flex items-center justify-between">
                                            <div>
                                                <h3 className="text-xs font-black uppercase text-amber-900 tracking-wider">
                                                    Beneficiaries Not Yet Received Materials ({summaryMetrics.beneficiariesNotReceived.toLocaleString()})
                                                </h3>
                                                <p className="text-[11px] text-amber-700 font-medium">Click any row to open their Beneficiary Profile</p>
                                            </div>
                                            <button onClick={() => setShowNotReceivedPanel(false)} className="p-1 text-amber-700 hover:bg-amber-100 rounded">
                                                <X className="w-4 h-4" />
                                            </button>
                                        </div>
                                        <div className="max-h-64 overflow-auto pbi-scrollbar">
                                            <table className="w-full text-left border-collapse text-xs">
                                                <thead className="sticky top-0 bg-gray-50 border-b border-gray-200 text-[10px] font-bold uppercase text-gray-500">
                                                    <tr>
                                                        <th className="px-4 py-2">Cluster</th>
                                                        <th className="px-4 py-2">GP</th>
                                                        <th className="px-4 py-2">Village</th>
                                                        <th className="px-4 py-2">Beneficiary ID</th>
                                                        <th className="px-4 py-2">Beneficiary Name</th>
                                                        <th className="px-4 py-2">Activity</th>
                                                        <th className="px-4 py-2 text-center">Profile</th>
                                                    </tr>
                                                </thead>
                                                <tbody className="divide-y divide-gray-100">
                                                    {summaryMetrics.notReceivedBeneficiaries.slice(0, 100).map(b => (
                                                        <tr key={b.beneficiaryId} className="hover:bg-gray-50">
                                                            <td className="px-4 py-2 font-semibold text-gray-700">{b.cluster}</td>
                                                            <td className="px-4 py-2 text-gray-600">{b.gp}</td>
                                                            <td className="px-4 py-2 text-gray-600">{b.village}</td>
                                                            <td className="px-4 py-2 font-mono font-bold text-gray-800">{b.beneficiaryId}</td>
                                                            <td className="px-4 py-2 font-semibold text-gray-900">{b.beneficiaryName}</td>
                                                            <td className="px-4 py-2 text-indigo-600 font-semibold">{b.activities.join(', ')}</td>
                                                            <td className="px-4 py-2 text-center">
                                                                <button
                                                                    onClick={() => openBeneficiaryProfile(b.beneficiaryId)}
                                                                    className="px-2.5 py-1 bg-indigo-50 text-indigo-600 hover:bg-indigo-100 rounded text-[11px] font-bold"
                                                                >
                                                                    View
                                                                </button>
                                                            </td>
                                                        </tr>
                                                    ))}
                                                </tbody>
                                            </table>
                                        </div>
                                    </div>
                                )}

                                {/* Unmatched Beneficiary IDs Separate Report Panel */}
                                {unmatchedRows.length > 0 && (
                                    <div className="bg-amber-50/80 border border-amber-200 rounded-xl overflow-hidden">
                                        <button
                                            type="button"
                                            onClick={() => setShowUnmatchedPanel(v => !v)}
                                            className="w-full px-5 py-3 flex items-center justify-between text-left"
                                        >
                                            <div className="flex items-center gap-2.5">
                                                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                                                <span className="text-xs font-bold text-amber-900">
                                                    Unmatched ODK Beneficiary IDs: {new Set(unmatchedRows.map(r => r.beneficiary_id)).size} Beneficiary IDs ({unmatchedRows.length} material distribution records) exist in ODK Central but not in Google Sheets Master Data.
                                                </span>
                                            </div>
                                            <span className="text-[11px] font-black uppercase text-amber-700 flex items-center gap-1 shrink-0">
                                                {showUnmatchedPanel ? 'Hide' : 'Inspect'}
                                                {showUnmatchedPanel ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                                            </span>
                                        </button>
                                        {showUnmatchedPanel && (
                                            <div className="border-t border-amber-200 bg-white max-h-64 overflow-auto pbi-scrollbar">
                                                <table className="w-full text-left border-collapse text-xs">
                                                    <thead className="sticky top-0 bg-amber-50 text-[10px] font-bold uppercase text-amber-900 border-b border-amber-200">
                                                        <tr>
                                                            <th className="px-4 py-2">Beneficiary ID (ODK)</th>
                                                            <th className="px-4 py-2">Beneficiary Name (ODK)</th>
                                                            <th className="px-4 py-2">Cluster / GP / Village</th>
                                                            <th className="px-4 py-2">Material Name</th>
                                                            <th className="px-4 py-2 text-right">Quantity</th>
                                                            <th className="px-4 py-2">Unit</th>
                                                            <th className="px-4 py-2">Distribution Date</th>
                                                        </tr>
                                                    </thead>
                                                    <tbody className="divide-y divide-amber-100">
                                                        {unmatchedRows.map(r => (
                                                            <tr key={r.unique_id} className="hover:bg-amber-50/40">
                                                                <td className="px-4 py-2 font-mono font-bold text-gray-800">{r.beneficiary_id || 'Missing'}</td>
                                                                <td className="px-4 py-2 font-semibold text-gray-800">{r.beneficiary_name}</td>
                                                                <td className="px-4 py-2 text-gray-600">{r.cluster} / {r.gp} / {r.village}</td>
                                                                <td className="px-4 py-2 font-semibold text-gray-900">{r.material_name}</td>
                                                                <td className="px-4 py-2 text-right font-bold">{formatQty(r.quantity)}</td>
                                                                <td className="px-4 py-2 text-gray-600">{r.unit}</td>
                                                                <td className="px-4 py-2 text-gray-600">{r.distribution_date || '-'}</td>
                                                            </tr>
                                                        ))}
                                                    </tbody>
                                                </table>
                                            </div>
                                        )}
                                    </div>
                                )}

                                {/* VISUALIZATION ROW 1: Material-wise Distribution Summary (Chart + Unit-Separated Table) */}
                                <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
                                    <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-200">
                                        <div className="flex items-center justify-between mb-4">
                                            <div>
                                                <h3 className="text-xs font-black text-gray-900 uppercase tracking-wider">Material-wise Distribution Summary</h3>
                                                <p className="text-[11px] text-gray-400 font-medium mt-0.5">Distribution records per material (click bar to filter)</p>
                                            </div>
                                        </div>
                                        <div className="h-[320px] w-full">
                                            <ResponsiveContainer width="100%" height="100%">
                                                <BarChart data={materialChartData} layout="vertical" margin={{ top: 5, right: 20, left: 20, bottom: 5 }}>
                                                    <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#f1f5f9" />
                                                    <XAxis type="number" tick={{ fontSize: 10, fill: '#64748b' }} axisLine={false} tickLine={false} />
                                                    <YAxis dataKey="material_name" type="category" width={140} tick={{ fontSize: 10, fill: '#334155', fontWeight: 600 }} axisLine={false} tickLine={false} />
                                                    <RechartsTooltip
                                                        cursor={{ fill: '#f8fafc' }}
                                                        content={({ active, payload }) => {
                                                            if (active && payload && payload.length) {
                                                                const d = payload[0].payload;
                                                                return (
                                                                    <div className="bg-white p-3 border border-gray-200 shadow-lg rounded-lg text-xs space-y-1">
                                                                        <p className="font-bold text-gray-900">{d.material_name}</p>
                                                                        <p className="text-gray-600">Total Qty: <strong className="text-emerald-700">{formatQty(d.total_quantity)} {d.unit}</strong></p>
                                                                        <p className="text-gray-600">Records: <strong className="text-indigo-600">{d.record_count.toLocaleString()}</strong></p>
                                                                        <p className="text-gray-600">Beneficiaries: <strong>{d.beneficiary_count.toLocaleString()}</strong></p>
                                                                    </div>
                                                                );
                                                            }
                                                            return null;
                                                        }}
                                                    />
                                                    <Bar
                                                        dataKey="record_count"
                                                        name="Records"
                                                        radius={[0, 4, 4, 0]}
                                                        barSize={18}
                                                        className="cursor-pointer"
                                                        onClick={(data: any) => {
                                                            if (data?.material_name) {
                                                                setFilterMaterialName(prev => prev === data.material_name ? 'All' : data.material_name);
                                                                setPage(1);
                                                            }
                                                        }}
                                                    >
                                                        {materialChartData.map((_, idx) => (
                                                            <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                                                        ))}
                                                    </Bar>
                                                </BarChart>
                                            </ResponsiveContainer>
                                        </div>
                                    </div>

                                    {/* Exact Unit-Separated Material Totals Table */}
                                    <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-200 flex flex-col">
                                        <div className="mb-4">
                                            <h3 className="text-xs font-black text-gray-900 uppercase tracking-wider">Quantity Distributed by Material &amp; Unit</h3>
                                            <p className="text-[11px] text-gray-400 font-medium mt-0.5">Strict unit separation — quantities are never combined across different units</p>
                                        </div>
                                        <div className="overflow-auto max-h-[320px] pbi-scrollbar border border-gray-100 rounded-lg">
                                            <table className="w-full text-left border-collapse text-xs">
                                                <thead className="sticky top-0 bg-gray-50 border-b border-gray-200 text-[10px] font-bold uppercase text-gray-500">
                                                    <tr>
                                                        <th className="px-3 py-2.5">Material Name</th>
                                                        <th className="px-3 py-2.5">Unit</th>
                                                        <th className="px-3 py-2.5 text-right">Total Quantity</th>
                                                        <th className="px-3 py-2.5 text-right">Records</th>
                                                        <th className="px-3 py-2.5 text-right">Beneficiaries</th>
                                                    </tr>
                                                </thead>
                                                <tbody className="divide-y divide-gray-100">
                                                    {summaryMetrics.materialUnitSummary.length === 0 ? (
                                                        <tr><td colSpan={5} className="px-4 py-8 text-center text-gray-400">No material records match the selected filters.</td></tr>
                                                    ) : (
                                                        summaryMetrics.materialUnitSummary.map(row => (
                                                            <tr
                                                                key={`${row.material_name}-${row.unit}`}
                                                                onClick={() => { setFilterMaterialName(prev => prev === row.material_name ? 'All' : row.material_name); setPage(1); }}
                                                                className={`hover:bg-indigo-50/40 cursor-pointer transition-colors ${filterMaterialName === row.material_name ? 'bg-indigo-50' : ''}`}
                                                            >
                                                                <td className="px-3 py-2 font-bold text-gray-900">{row.material_name}</td>
                                                                <td className="px-3 py-2">
                                                                    <span className="px-2 py-0.5 bg-gray-100 text-gray-700 rounded text-[10px] font-bold">{row.unit}</span>
                                                                </td>
                                                                <td className="px-3 py-2 text-right font-black text-emerald-700">{formatQty(row.total_quantity)}</td>
                                                                <td className="px-3 py-2 text-right font-semibold text-gray-600">{row.record_count.toLocaleString()}</td>
                                                                <td className="px-3 py-2 text-right font-semibold text-indigo-600">{row.beneficiary_count.toLocaleString()}</td>
                                                            </tr>
                                                        ))
                                                    )}
                                                </tbody>
                                            </table>
                                        </div>
                                    </div>
                                </div>

                                {/* VISUALIZATION ROW 2: Cluster-wise & GP-wise Material Distribution */}
                                <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
                                    <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-200">
                                        <h3 className="text-xs font-black text-gray-900 uppercase tracking-wider mb-1">Cluster-wise Material Distribution</h3>
                                        <p className="text-[11px] text-gray-400 font-medium mb-4">Records &amp; beneficiaries by cluster (click bar to filter)</p>
                                        <div className="h-[280px] w-full">
                                            <ResponsiveContainer width="100%" height="100%">
                                                <BarChart data={clusterChartData} margin={{ top: 10, right: 15, left: -10, bottom: 10 }}>
                                                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                                                    <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#334155', fontWeight: 600 }} axisLine={false} tickLine={false} />
                                                    <YAxis tick={{ fontSize: 10, fill: '#64748b' }} axisLine={false} tickLine={false} />
                                                    <RechartsTooltip
                                                        cursor={{ fill: '#f8fafc' }}
                                                        content={({ active, payload, label }) => {
                                                            if (active && payload && payload.length) {
                                                                const d = payload[0].payload;
                                                                return (
                                                                    <div className="bg-white p-3 border border-gray-200 shadow-lg rounded-lg text-xs">
                                                                        <p className="font-bold text-gray-900 mb-1">{label}</p>
                                                                        <p className="text-gray-600">Material Records: <strong className="text-indigo-600">{d.records.toLocaleString()}</strong></p>
                                                                        <p className="text-gray-600">Beneficiaries: <strong className="text-emerald-600">{d.beneficiaries.toLocaleString()}</strong></p>
                                                                    </div>
                                                                );
                                                            }
                                                            return null;
                                                        }}
                                                    />
                                                    <Bar
                                                        dataKey="records"
                                                        name="Material Records"
                                                        fill="#4f46e5"
                                                        radius={[6, 6, 0, 0]}
                                                        barSize={38}
                                                        className="cursor-pointer"
                                                        onClick={(data: any) => {
                                                            if (data?.name) {
                                                                setFilterCluster(prev => prev === data.name ? 'All' : data.name);
                                                                setFilterGP('All');
                                                                setFilterVillage('All');
                                                                setPage(1);
                                                            }
                                                        }}
                                                    />
                                                    <Bar dataKey="beneficiaries" name="Beneficiaries" fill="#10b981" radius={[6, 6, 0, 0]} barSize={38} />
                                                </BarChart>
                                            </ResponsiveContainer>
                                        </div>
                                    </div>

                                    <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-200">
                                        <h3 className="text-xs font-black text-gray-900 uppercase tracking-wider mb-1">GP-wise Material Distribution</h3>
                                        <p className="text-[11px] text-gray-400 font-medium mb-4">Top Gram Panchayats by distribution records (click bar to filter)</p>
                                        <div className="h-[280px] w-full">
                                            <ResponsiveContainer width="100%" height="100%">
                                                <BarChart data={gpChartData} margin={{ top: 10, right: 15, left: -10, bottom: 45 }}>
                                                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                                                    <XAxis dataKey="name" angle={-35} textAnchor="end" interval={0} tick={{ fontSize: 10, fill: '#334155', fontWeight: 600 }} axisLine={false} tickLine={false} />
                                                    <YAxis tick={{ fontSize: 10, fill: '#64748b' }} axisLine={false} tickLine={false} />
                                                    <RechartsTooltip
                                                        cursor={{ fill: '#f8fafc' }}
                                                        content={({ active, payload, label }) => {
                                                            if (active && payload && payload.length) {
                                                                const d = payload[0].payload;
                                                                return (
                                                                    <div className="bg-white p-3 border border-gray-200 shadow-lg rounded-lg text-xs">
                                                                        <p className="font-bold text-gray-900 mb-1">GP: {label}</p>
                                                                        <p className="text-gray-600">Material Records: <strong className="text-sky-600">{d.records.toLocaleString()}</strong></p>
                                                                        <p className="text-gray-600">Beneficiaries: <strong className="text-emerald-600">{d.beneficiaries.toLocaleString()}</strong></p>
                                                                    </div>
                                                                );
                                                            }
                                                            return null;
                                                        }}
                                                    />
                                                    <Bar
                                                        dataKey="records"
                                                        name="Material Records"
                                                        fill="#0ea5e9"
                                                        radius={[5, 5, 0, 0]}
                                                        barSize={24}
                                                        className="cursor-pointer"
                                                        onClick={(data: any) => {
                                                            if (data?.name) {
                                                                setFilterGP(prev => prev === data.name ? 'All' : data.name);
                                                                setFilterVillage('All');
                                                                setPage(1);
                                                            }
                                                        }}
                                                    />
                                                </BarChart>
                                            </ResponsiveContainer>
                                        </div>
                                    </div>
                                </div>

                                {/* VISUALIZATION ROW 3: Village-wise & Beneficiary-wise Material Distribution */}
                                <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
                                    <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-200">
                                        <h3 className="text-xs font-black text-gray-900 uppercase tracking-wider mb-1">Village-wise Material Distribution</h3>
                                        <p className="text-[11px] text-gray-400 font-medium mb-4">Top Villages by distribution records (click bar to filter)</p>
                                        <div className="h-[280px] w-full">
                                            <ResponsiveContainer width="100%" height="100%">
                                                <BarChart data={villageChartData} margin={{ top: 10, right: 15, left: -10, bottom: 45 }}>
                                                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                                                    <XAxis dataKey="name" angle={-35} textAnchor="end" interval={0} tick={{ fontSize: 10, fill: '#334155', fontWeight: 600 }} axisLine={false} tickLine={false} />
                                                    <YAxis tick={{ fontSize: 10, fill: '#64748b' }} axisLine={false} tickLine={false} />
                                                    <RechartsTooltip
                                                        cursor={{ fill: '#f8fafc' }}
                                                        content={({ active, payload, label }) => {
                                                            if (active && payload && payload.length) {
                                                                const d = payload[0].payload;
                                                                return (
                                                                    <div className="bg-white p-3 border border-gray-200 shadow-lg rounded-lg text-xs">
                                                                        <p className="font-bold text-gray-900 mb-1">Village: {label}</p>
                                                                        <p className="text-gray-600">Material Records: <strong className="text-teal-600">{d.records.toLocaleString()}</strong></p>
                                                                        <p className="text-gray-600">Beneficiaries: <strong className="text-indigo-600">{d.beneficiaries.toLocaleString()}</strong></p>
                                                                    </div>
                                                                );
                                                            }
                                                            return null;
                                                        }}
                                                    />
                                                    <Bar
                                                        dataKey="records"
                                                        name="Material Records"
                                                        fill="#14b8a6"
                                                        radius={[5, 5, 0, 0]}
                                                        barSize={24}
                                                        className="cursor-pointer"
                                                        onClick={(data: any) => {
                                                            if (data?.name) {
                                                                setFilterVillage(prev => prev === data.name ? 'All' : data.name);
                                                                setPage(1);
                                                            }
                                                        }}
                                                    />
                                                </BarChart>
                                            </ResponsiveContainer>
                                        </div>
                                    </div>

                                    <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-200">
                                        <h3 className="text-xs font-black text-gray-900 uppercase tracking-wider mb-1">Beneficiary-wise Material Distribution</h3>
                                        <p className="text-[11px] text-gray-400 font-medium mb-4">Top Beneficiaries by material records (click bar to open Beneficiary Profile)</p>
                                        <div className="h-[280px] w-full">
                                            <ResponsiveContainer width="100%" height="100%">
                                                <BarChart data={beneficiaryChartData} layout="vertical" margin={{ top: 5, right: 20, left: 20, bottom: 5 }}>
                                                    <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#f1f5f9" />
                                                    <XAxis type="number" tick={{ fontSize: 10, fill: '#64748b' }} axisLine={false} tickLine={false} />
                                                    <YAxis dataKey="label" type="category" width={140} tick={{ fontSize: 10, fill: '#334155', fontWeight: 600 }} axisLine={false} tickLine={false} />
                                                    <RechartsTooltip
                                                        cursor={{ fill: '#f8fafc' }}
                                                        content={({ active, payload }) => {
                                                            if (active && payload && payload.length) {
                                                                const d = payload[0].payload;
                                                                return (
                                                                    <div className="bg-white p-3 border border-gray-200 shadow-lg rounded-lg text-xs space-y-1">
                                                                        <p className="font-bold text-gray-900">{d.beneficiary_name}</p>
                                                                        <p className="font-mono text-[11px] text-gray-500">ID: {d.beneficiary_id}</p>
                                                                        <p className="text-gray-600">Material Records: <strong className="text-violet-600">{d.records}</strong></p>
                                                                        <p className="text-gray-600">Distinct Materials: <strong>{d.unique_materials}</strong></p>
                                                                    </div>
                                                                );
                                                            }
                                                            return null;
                                                        }}
                                                    />
                                                    <Bar
                                                        dataKey="records"
                                                        name="Material Records"
                                                        fill="#8b5cf6"
                                                        radius={[0, 4, 4, 0]}
                                                        barSize={16}
                                                        className="cursor-pointer"
                                                        onClick={(data: any) => {
                                                            if (data?.beneficiary_id) {
                                                                openBeneficiaryProfile(data.beneficiary_id);
                                                            }
                                                        }}
                                                    />
                                                </BarChart>
                                            </ResponsiveContainer>
                                        </div>
                                    </div>
                                </div>

                                {/* DETAILED MATERIAL DISTRIBUTION TABLE (1 Row = 1 Repeat Record) */}
                                <div className="bg-white rounded-xl shadow-sm border border-gray-200 flex flex-col">
                                    <div className="p-5 border-b border-gray-100 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                                        <div>
                                            <h3 className="text-xs font-black text-gray-900 uppercase tracking-wider">Detailed Material Distribution Table</h3>
                                            <p className="text-[11px] text-gray-500 font-medium mt-0.5">
                                                Showing {tableSearchedAndSorted.length.toLocaleString()} material repeat records • Click any beneficiary to view profile
                                            </p>
                                        </div>
                                        <div className="flex flex-wrap items-center gap-2.5">
                                            <div className="relative flex-1 sm:flex-none">
                                                <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                                                <input
                                                    type="text"
                                                    placeholder="Search village, ID, name, material..."
                                                    className="pl-9 pr-4 py-2 border border-gray-200 rounded-lg text-xs font-medium focus:ring-1 focus:ring-indigo-500 outline-none w-full sm:w-64"
                                                    value={tableSearch}
                                                    onChange={e => { setTableSearch(e.target.value); setPage(1); }}
                                                />
                                            </div>
                                            <select
                                                value={rowsPerPage}
                                                onChange={e => { setRowsPerPage(Number(e.target.value)); setPage(1); }}
                                                className="px-2.5 py-2 bg-gray-50 border border-gray-200 rounded-lg text-xs font-semibold text-gray-600 outline-none"
                                            >
                                                <option value={15}>15 / page</option>
                                                <option value={25}>25 / page</option>
                                                <option value={50}>50 / page</option>
                                                <option value={100}>100 / page</option>
                                            </select>
                                            <button
                                                onClick={exportToCSV}
                                                className="flex items-center gap-1.5 px-3.5 py-2 bg-gray-50 border border-gray-200 rounded-lg text-xs font-bold text-gray-700 hover:bg-gray-100 transition-colors"
                                            >
                                                <Download className="w-3.5 h-3.5" /> CSV
                                            </button>
                                            <button
                                                onClick={exportToExcel}
                                                className="flex items-center gap-1.5 px-3.5 py-2 bg-emerald-50 border border-emerald-200 rounded-lg text-xs font-bold text-emerald-700 hover:bg-emerald-100 transition-colors"
                                            >
                                                <FileSpreadsheet className="w-3.5 h-3.5" /> Excel
                                            </button>
                                        </div>
                                    </div>

                                    <div className="overflow-x-auto">
                                        <table className="w-full text-left border-collapse">
                                            <thead>
                                                <tr className="bg-gray-50/80 border-b border-gray-200 text-[10px] font-bold text-gray-500 uppercase tracking-wider">
                                                    <th className="px-4 py-3">S.No</th>
                                                    {(
                                                        [
                                                            ['cluster', 'Cluster'],
                                                            ['gp', 'GP'],
                                                            ['village', 'Village'],
                                                            ['beneficiary_id', 'Beneficiary ID'],
                                                            ['beneficiary_name', 'Beneficiary Name'],
                                                            ['material_name', 'Material Name'],
                                                            ['quantity', 'Quantity'],
                                                            ['unit', 'Unit'],
                                                            ['distribution_date', 'Distribution Date']
                                                        ] as [SortKey, string][]
                                                    ).map(([key, label]) => (
                                                        <th
                                                            key={key}
                                                            onClick={() => toggleSort(key)}
                                                            className={`px-4 py-3 cursor-pointer hover:text-indigo-600 select-none whitespace-nowrap ${key === 'quantity' ? 'text-right' : ''}`}
                                                        >
                                                            <div className={`inline-flex items-center gap-1 ${key === 'quantity' ? 'justify-end' : ''}`}>
                                                                {label}
                                                                <ArrowUpDown className={`w-3 h-3 ${sortConfig.key === key ? 'text-indigo-600' : 'text-gray-300'}`} />
                                                            </div>
                                                        </th>
                                                    ))}
                                                    <th className="px-4 py-3 text-center whitespace-nowrap">Profile</th>
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y divide-gray-100 text-xs">
                                                {paginatedRows.length === 0 ? (
                                                    <tr>
                                                        <td colSpan={11} className="px-6 py-12 text-center text-gray-400 font-medium">
                                                            No material distribution records found matching the active filters.
                                                        </td>
                                                    </tr>
                                                ) : (
                                                    paginatedRows.map((row, idx) => (
                                                        <tr key={row.unique_id} className="hover:bg-indigo-50/30 transition-colors">
                                                            <td className="px-4 py-3 text-gray-400 font-semibold">
                                                                {(currentPage - 1) * rowsPerPage + idx + 1}
                                                            </td>
                                                            <td className="px-4 py-3 font-semibold text-gray-700 whitespace-nowrap">{row.cluster}</td>
                                                            <td className="px-4 py-3 text-gray-600 whitespace-nowrap">{row.gp}</td>
                                                            <td className="px-4 py-3 text-gray-600 whitespace-nowrap">{row.village}</td>
                                                            <td className="px-4 py-3 font-mono font-bold text-indigo-700 whitespace-nowrap">
                                                                <button
                                                                    type="button"
                                                                    onClick={() => openBeneficiaryProfile(row.beneficiary_id)}
                                                                    className="hover:underline text-left"
                                                                >
                                                                    {row.beneficiary_id}
                                                                </button>
                                                            </td>
                                                            <td className="px-4 py-3 font-bold text-gray-900 whitespace-nowrap">
                                                                <button
                                                                    type="button"
                                                                    onClick={() => openBeneficiaryProfile(row.beneficiary_id)}
                                                                    className="hover:text-indigo-600 text-left"
                                                                >
                                                                    {row.beneficiary_name}
                                                                </button>
                                                            </td>
                                                            <td className="px-4 py-3">
                                                                <div className="font-bold text-gray-900">{row.material_name}</div>
                                                                {row.material_id && (
                                                                    <div className="text-[10px] font-mono text-gray-400">{row.material_id}</div>
                                                                )}
                                                            </td>
                                                            <td className="px-4 py-3 text-right font-black text-emerald-700 whitespace-nowrap">
                                                                {formatQty(row.quantity)}
                                                            </td>
                                                            <td className="px-4 py-3 whitespace-nowrap">
                                                                <span className="px-2 py-0.5 bg-gray-100 text-gray-700 rounded text-[10px] font-bold">
                                                                    {row.unit}
                                                                </span>
                                                            </td>
                                                            <td className="px-4 py-3 text-gray-600 whitespace-nowrap">
                                                                {row.distribution_date || '-'}
                                                            </td>
                                                            <td className="px-4 py-3 text-center whitespace-nowrap">
                                                                <button
                                                                    type="button"
                                                                    onClick={() => openBeneficiaryProfile(row.beneficiary_id)}
                                                                    className="inline-flex items-center gap-1 px-2.5 py-1 bg-indigo-50 text-indigo-600 hover:bg-indigo-600 hover:text-white rounded-md text-[11px] font-bold transition-colors"
                                                                >
                                                                    <Eye className="w-3 h-3" /> View
                                                                </button>
                                                            </td>
                                                        </tr>
                                                    ))
                                                )}
                                            </tbody>
                                        </table>
                                    </div>

                                    {/* Pagination Controls */}
                                    <div className="p-4 border-t border-gray-100 flex flex-col sm:flex-row items-center justify-between gap-3">
                                        <span className="text-xs font-medium text-gray-500">
                                            Showing {tableSearchedAndSorted.length === 0 ? 0 : (currentPage - 1) * rowsPerPage + 1} to {Math.min(currentPage * rowsPerPage, tableSearchedAndSorted.length)} of {tableSearchedAndSorted.length.toLocaleString()} records
                                        </span>
                                        <div className="flex items-center gap-1.5">
                                            <button
                                                disabled={currentPage === 1}
                                                onClick={() => setPage(1)}
                                                className="px-2.5 py-1 rounded border border-gray-200 text-xs font-bold text-gray-600 disabled:opacity-40 hover:bg-gray-50"
                                            >
                                                First
                                            </button>
                                            <button
                                                disabled={currentPage === 1}
                                                onClick={() => setPage(p => Math.max(1, p - 1))}
                                                className="px-3 py-1 rounded border border-gray-200 text-xs font-bold text-gray-600 disabled:opacity-40 hover:bg-gray-50"
                                            >
                                                Prev
                                            </button>
                                            <span className="px-3 py-1 text-xs font-bold text-gray-900">
                                                Page {currentPage} / {totalPages}
                                            </span>
                                            <button
                                                disabled={currentPage === totalPages}
                                                onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                                                className="px-3 py-1 rounded border border-gray-200 text-xs font-bold text-gray-600 disabled:opacity-40 hover:bg-gray-50"
                                            >
                                                Next
                                            </button>
                                            <button
                                                disabled={currentPage === totalPages}
                                                onClick={() => setPage(totalPages)}
                                                className="px-2.5 py-1 rounded border border-gray-200 text-xs font-bold text-gray-600 disabled:opacity-40 hover:bg-gray-50"
                                            >
                                                Last
                                            </button>
                                        </div>
                                    </div>
                                </div>
                            </>
                        ) : (
                            /* PRESERVED TARGET VS ACHIEVEMENT TAB (Powered by live ODK data) */
                            <>
                                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                                    <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-200">
                                        <h3 className="text-xs font-black text-gray-900 uppercase tracking-wider mb-5">Cluster Performance (Target vs ODK Live)</h3>
                                        <div className="space-y-4 max-h-[300px] overflow-y-auto pbi-scrollbar pr-2">
                                            {targetClusterStats.map((c: any) => (
                                                <div key={c.name}>
                                                    <div className="flex justify-between text-xs font-semibold mb-1">
                                                        <span className="text-gray-700">{c.name}</span>
                                                        <span className="text-gray-500">{formatQty(c.dist)} / {formatQty(c.target)} ({c.achv.toFixed(1)}%)</span>
                                                    </div>
                                                    <div className="w-full bg-gray-100 rounded-full h-2">
                                                        <div className={`h-2 rounded-full ${getAchvColor(c.achv)}`} style={{ width: `${Math.min(100, c.achv)}%` }} />
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    </div>

                                    <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-200">
                                        <h3 className="text-xs font-black text-gray-900 uppercase tracking-wider mb-5">Daily Distribution Trend (Records)</h3>
                                        <div className="h-[300px] w-full">
                                            <ResponsiveContainer width="100%" height="100%">
                                                <AreaChart data={targetTrendData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                                                    <defs>
                                                        <linearGradient id="colorRecs" x1="0" y1="0" x2="0" y2="1">
                                                            <stop offset="5%" stopColor="#4f46e5" stopOpacity={0.3} />
                                                            <stop offset="95%" stopColor="#4f46e5" stopOpacity={0} />
                                                        </linearGradient>
                                                    </defs>
                                                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                                                    <XAxis dataKey="date" tick={{ fontSize: 10, fill: '#64748b' }} axisLine={false} tickLine={false} minTickGap={30} />
                                                    <YAxis tick={{ fontSize: 10, fill: '#64748b' }} axisLine={false} tickLine={false} />
                                                    <RechartsTooltip contentStyle={{ borderRadius: '8px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)', fontSize: '12px', fontWeight: 600 }} />
                                                    <Area type="monotone" dataKey="records" name="Records" stroke="#4f46e5" strokeWidth={2} fillOpacity={1} fill="url(#colorRecs)" />
                                                </AreaChart>
                                            </ResponsiveContainer>
                                        </div>
                                    </div>
                                </div>

                                <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-200">
                                    <h3 className="text-xs font-black text-gray-900 uppercase tracking-wider mb-5">Activity Performance (Achievement %)</h3>
                                    <div className="h-[320px] w-full">
                                        <ResponsiveContainer width="100%" height="100%">
                                            <BarChart data={targetActStats} margin={{ top: 10, right: 10, left: -10, bottom: 55 }}>
                                                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                                                <XAxis dataKey="name" angle={-35} textAnchor="end" interval={0} tick={{ fontSize: 10, fill: '#64748b', fontWeight: 600 }} axisLine={false} tickLine={false} />
                                                <YAxis tick={{ fontSize: 10, fill: '#64748b' }} axisLine={false} tickLine={false} tickFormatter={v => `${v}%`} />
                                                <RechartsTooltip />
                                                <Bar dataKey="achv" name="Achievement %" radius={[4, 4, 0, 0]} barSize={30}>
                                                    {targetActStats.map((entry: any, idx: number) => (
                                                        <Cell key={idx} fill={entry.achv >= 90 ? '#10b981' : entry.achv >= 60 ? '#fbbf24' : '#6366f1'} />
                                                    ))}
                                                </Bar>
                                            </BarChart>
                                        </ResponsiveContainer>
                                    </div>
                                </div>

                                <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
                                    <div className="p-5 border-b border-gray-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                        <div>
                                            <h3 className="text-xs font-black text-gray-900 uppercase tracking-wider">Material Target vs Distributed Summary</h3>
                                            <p className="text-[11px] text-gray-400 font-medium mt-0.5">Compared per material code and unit</p>
                                        </div>
                                        <input
                                            type="text"
                                            placeholder="Search material or activity..."
                                            value={targetSearchTable}
                                            onChange={e => { setTargetSearchTable(e.target.value); setTargetPage(1); }}
                                            className="px-3 py-2 border border-gray-200 rounded-lg text-xs font-medium outline-none w-full sm:w-64"
                                        />
                                    </div>
                                    <div className="overflow-x-auto">
                                        <table className="w-full text-left border-collapse text-xs">
                                            <thead>
                                                <tr className="bg-gray-50 border-b border-gray-200 text-[10px] font-bold uppercase text-gray-500">
                                                    <th className="px-5 py-3">Activity</th>
                                                    <th className="px-5 py-3">Material Name</th>
                                                    <th className="px-5 py-3">Unit</th>
                                                    <th className="px-5 py-3 text-right">Target</th>
                                                    <th className="px-5 py-3 text-right">Distributed</th>
                                                    <th className="px-5 py-3 text-right">Pending</th>
                                                    <th className="px-5 py-3 text-center">Achv %</th>
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y divide-gray-100">
                                                {targetPaginated.map((row: any, idx: number) => (
                                                    <tr key={`${row.code}-${idx}`} className="hover:bg-gray-50">
                                                        <td className="px-5 py-3 text-gray-600">{row.activity}</td>
                                                        <td className="px-5 py-3 font-bold text-gray-900">
                                                            {row.material}
                                                            <div className="text-[10px] font-mono text-gray-400 font-normal">{row.code}</div>
                                                        </td>
                                                        <td className="px-5 py-3 text-gray-600">{row.unit || '-'}</td>
                                                        <td className="px-5 py-3 text-right text-gray-600">{formatQty(row.target)}</td>
                                                        <td className="px-5 py-3 text-right font-bold text-gray-900">{formatQty(row.dist)}</td>
                                                        <td className="px-5 py-3 text-right text-rose-600 font-semibold">{formatQty(row.pending)}</td>
                                                        <td className="px-5 py-3 text-center">
                                                            <span className={`inline-flex px-2 py-0.5 rounded text-[10px] font-bold text-white ${getAchvColor(row.achv)}`}>
                                                                {row.achv.toFixed(0)}%
                                                            </span>
                                                        </td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                    {targetTotalPages > 1 && (
                                        <div className="p-4 border-t border-gray-100 flex items-center justify-between text-xs">
                                            <span className="text-gray-500">Page {targetPage} of {targetTotalPages}</span>
                                            <div className="flex gap-2">
                                                <button disabled={targetPage === 1} onClick={() => setTargetPage(p => p - 1)} className="px-3 py-1 border rounded disabled:opacity-40">Prev</button>
                                                <button disabled={targetPage === targetTotalPages} onClick={() => setTargetPage(p => p + 1)} className="px-3 py-1 border rounded disabled:opacity-40">Next</button>
                                            </div>
                                        </div>
                                    )}
                                </div>
                            </>
                        )}
                    </div>
                </div>
            </div>

            {/* BENEFICIARY PROFILE MODAL */}
            {selectedProfile && typeof document !== 'undefined' && createPortal(
                <div className="fixed inset-0 z-[9999] bg-gray-900/60 backdrop-blur-xs flex items-center justify-center p-4" onClick={() => setSelectedProfile(null)}>
                    <div
                        className="bg-white rounded-2xl shadow-2xl border border-gray-200 w-full max-w-5xl max-h-[90vh] flex flex-col overflow-hidden"
                        onClick={e => e.stopPropagation()}
                    >
                        {/* Modal Header */}
                        <div className="px-6 py-4 bg-gradient-to-r from-indigo-50 to-sky-50 border-b border-indigo-100 flex items-start justify-between gap-4">
                            <div>
                                <div className="flex flex-wrap items-center gap-2">
                                    <span className="px-2.5 py-0.5 bg-indigo-600 text-white rounded text-[10px] font-black uppercase tracking-wider">
                                        Beneficiary ID: {selectedProfile.beneficiaryId}
                                    </span>
                                    {selectedProfile.hhId && (
                                        <span className="px-2.5 py-0.5 bg-white border border-indigo-200 text-indigo-700 rounded text-[10px] font-bold">
                                            HH ID: {selectedProfile.hhId}
                                        </span>
                                    )}
                                    {!selectedProfile.matchedInMaster && (
                                        <span className="px-2.5 py-0.5 bg-amber-100 text-amber-800 rounded text-[10px] font-bold">
                                            Unmatched in Google Sheets Master
                                        </span>
                                    )}
                                </div>
                                <h2 className="text-xl font-black text-gray-900 mt-1.5">{selectedProfile.beneficiaryName}</h2>
                                <p className="text-xs font-semibold text-gray-600 mt-0.5">
                                    {selectedProfile.village}, {selectedProfile.gp} • {selectedProfile.cluster}
                                </p>
                            </div>
                            <button
                                onClick={() => setSelectedProfile(null)}
                                className="p-2 text-gray-400 hover:text-gray-700 hover:bg-white/80 rounded-lg transition-colors"
                            >
                                <X className="w-5 h-5" />
                            </button>
                        </div>

                        {/* Modal Body */}
                        <div className="flex-1 overflow-y-auto pbi-scrollbar p-6 space-y-5">
                            {/* Master Beneficiary Details */}
                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 p-4 bg-gray-50 rounded-xl border border-gray-200 text-xs">
                                <div>
                                    <p className="text-[10px] font-bold uppercase text-gray-400">HH Head Name</p>
                                    <p className="font-bold text-gray-900 mt-0.5">{selectedProfile.hhHeadName || 'N/A'}</p>
                                </div>
                                <div>
                                    <p className="text-[10px] font-bold uppercase text-gray-400">Age / Gender</p>
                                    <p className="font-bold text-gray-900 mt-0.5">{selectedProfile.age || '-'} Yrs / {selectedProfile.gender || '-'}</p>
                                </div>
                                <div>
                                    <p className="text-[10px] font-bold uppercase text-gray-400">Phone</p>
                                    <p className="font-mono font-bold text-indigo-600 mt-0.5">{selectedProfile.phoneNumber || 'N/A'}</p>
                                </div>
                                <div>
                                    <p className="text-[10px] font-bold uppercase text-gray-400">Activities</p>
                                    <p className="font-bold text-gray-900 mt-0.5">{selectedProfile.activities.join(', ') || 'N/A'}</p>
                                </div>
                            </div>

                            {/* Material Distribution Section */}
                            <div className="border border-gray-200 rounded-xl overflow-hidden">
                                <div className="px-4 py-3 bg-gray-50 border-b border-gray-200 flex flex-wrap items-center justify-between gap-2">
                                    <h3 className="text-xs font-black uppercase text-indigo-600 tracking-wider flex items-center gap-1.5">
                                        <Package className="w-4 h-4" /> Material Distribution
                                    </h3>
                                    <div className="flex flex-wrap items-center gap-1.5">
                                        <span className="px-2 py-0.5 bg-indigo-100 text-indigo-700 rounded text-[10px] font-bold">
                                            {selectedProfile.records.length} {selectedProfile.records.length === 1 ? 'Record' : 'Records'}
                                        </span>
                                        {Array.from(
                                            selectedProfile.records.reduce((acc, r) => {
                                                acc.set(r.unit, (acc.get(r.unit) || 0) + r.quantity);
                                                return acc;
                                            }, new Map<string, number>()).entries()
                                        ).map(([unit, qty]) => (
                                            <span key={unit} className="px-2 py-0.5 bg-emerald-100 text-emerald-800 rounded text-[10px] font-bold">
                                                {formatQty(qty)} {unit}
                                            </span>
                                        ))}
                                    </div>
                                </div>

                                {selectedProfile.records.length > 0 ? (
                                    <div className="overflow-x-auto">
                                        <table className="w-full text-left border-collapse text-xs">
                                            <thead>
                                                <tr className="bg-gray-50/70 border-b border-gray-200 text-[10px] font-bold uppercase text-gray-500">
                                                    <th className="px-4 py-2.5">S.No</th>
                                                    <th className="px-4 py-2.5">Beneficiary ID</th>
                                                    <th className="px-4 py-2.5">Beneficiary Name</th>
                                                    <th className="px-4 py-2.5">Activity</th>
                                                    <th className="px-4 py-2.5">Material Name</th>
                                                    <th className="px-4 py-2.5 text-right">Quantity</th>
                                                    <th className="px-4 py-2.5">Unit</th>
                                                    <th className="px-4 py-2.5">Distribution Date</th>
                                                    <th className="px-4 py-2.5">Distributor</th>
                                                    <th className="px-4 py-2.5 text-center">Photo</th>
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y divide-gray-100">
                                                {selectedProfile.records.map((rec, i) => (
                                                    <tr key={rec.unique_id} className="hover:bg-gray-50">
                                                        <td className="px-4 py-2.5 font-semibold text-gray-400">{i + 1}</td>
                                                        <td className="px-4 py-2.5 font-mono font-bold text-gray-700 whitespace-nowrap">{selectedProfile.beneficiaryId}</td>
                                                        <td className="px-4 py-2.5 font-semibold text-gray-900 whitespace-nowrap">{selectedProfile.beneficiaryName}</td>
                                                        <td className="px-4 py-2.5 text-indigo-600 font-semibold whitespace-nowrap">{rec.activity}</td>
                                                        <td className="px-4 py-2.5">
                                                            <div className="font-bold text-gray-900">{rec.material_name}</div>
                                                            {rec.material_id && <div className="text-[10px] font-mono text-gray-400">{rec.material_id}</div>}
                                                        </td>
                                                        <td className="px-4 py-2.5 text-right font-black text-emerald-700 whitespace-nowrap">{formatQty(rec.quantity)}</td>
                                                        <td className="px-4 py-2.5 whitespace-nowrap">
                                                            <span className="px-2 py-0.5 bg-gray-100 text-gray-700 rounded text-[10px] font-bold">{rec.unit}</span>
                                                        </td>
                                                        <td className="px-4 py-2.5 text-gray-600 whitespace-nowrap">{rec.distribution_date || '-'}</td>
                                                        <td className="px-4 py-2.5 text-indigo-600 font-medium whitespace-nowrap">{rec.distributor_name || '-'}</td>
                                                        <td className="px-4 py-2.5 text-center">
                                                            {rec.photo ? (
                                                                <button
                                                                    type="button"
                                                                    onClick={() => setPreviewImage(`/api/odk/image?submissionId=${encodeURIComponent(rec.submission_id)}&filename=${encodeURIComponent(rec.photo)}&cb=${Date.now()}`)}
                                                                    className="inline-flex items-center gap-1 px-2 py-1 bg-indigo-50 text-indigo-600 hover:bg-indigo-100 rounded text-[10px] font-bold"
                                                                >
                                                                    <ImageIcon className="w-3 h-3" /> View
                                                                </button>
                                                            ) : (
                                                                <span className="text-gray-400">-</span>
                                                            )}
                                                        </td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                ) : (
                                    <div className="p-8 text-center bg-gray-50/50">
                                        <p className="text-sm font-semibold text-gray-500">
                                            No material distribution records found for this beneficiary.
                                        </p>
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>
                </div>,
                document.body
            )}

            {/* IMAGE LIGHTBOX MODAL */}
            {previewImage && typeof document !== 'undefined' && createPortal(
                <div className="fixed inset-0 z-[10000] bg-black/90 flex items-center justify-center p-6" onClick={() => setPreviewImage(null)}>
                    <button
                        onClick={() => setPreviewImage(null)}
                        className="fixed top-5 right-5 p-2.5 bg-gray-800 text-white rounded-full hover:bg-gray-700"
                    >
                        <X className="w-6 h-6" />
                    </button>
                    <img
                        src={previewImage}
                        alt="Material Distribution Proof"
                        className="max-w-full max-h-[88vh] rounded-xl shadow-2xl"
                        onClick={e => e.stopPropagation()}
                    />
                </div>,
                document.body
            )}
        </div>
    );
};

export default ODKAssetDistribution;
