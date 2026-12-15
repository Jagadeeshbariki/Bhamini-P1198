import { 
    printA4Letter, 
    downloadA4LetterPdf, 
    downloadCombinedA4LettersPdf, 
    downloadZipA4LettersPdf, 
    printMultipleA4Letters 
} from "../utils/printLetter";
import AcknowledgementLetterSheet, { enrichWithOdkAdhaar } from "./AcknowledgementLetterSheet";
import React, { useState, useEffect, useMemo } from 'react';
import { 
    Activity, Calendar, Users, CheckCircle2, AlertCircle, 
    Search, RefreshCw, ArrowLeft, X, Filter, Printer, FileText,
    Download, Eye, Archive, FileSpreadsheet, RotateCcw
} from 'lucide-react';
import { 
    ResponsiveContainer, BarChart, Bar, XAxis, YAxis, 
    CartesianGrid, Tooltip, Legend 
} from 'recharts';
import { useAuth } from '../hooks/useAuth';
import { BENEFICIARY_DATA_URL, ASSET_DISTRIBUTION_URL, UPLOAD_LETTERS_SCRIPT_URL, MIS_TARGETS_URL, getProxyUrl } from '../config';

interface MisTargetRow {
    activityId: string;
    activityName: string;
    financialYear: string;
    quarter: string;
    month: string;
    target: number;
    unit: string;
}

interface StatusRecord {
    id: string;
    uuid?: string;
    beneficiaryId?: string;
    date: string;
    benefitDate: string;
    activity: string;
    cluster: string;
    gp: string;
    village: string;
    status: string;
    submitter: string;
    photo: string;
    farmerId: string;
    hhId: string;
    beneficiaryAdhaar: string;
    beneficiaryName: string;
    hhHeadName: string;
    age: string;
    gender: string;
    phoneNumber: string;
    financialYear: string;
    reason: string;
    raw: any;
}

const Skeleton = ({ className }: { className?: string }) => (
    <div className={`animate-pulse bg-gray-200 dark:bg-gray-700/50 rounded-2xl ${className}`} />
);

interface ActivityStatusDashboardProps {
    onBack?: () => void;
}






const ACTIVITY_ASSET_CATALOG: Record<string, { label: string; labelTe: string; unit: string; count: number }[]> = {
    "ns": [
        { label: "Cement Bags", labelTe: "సిమెంట్ బస్తాలు (Cement Bags)", unit: "Number", count: 2 },
        { label: "J Bolts (12_Inc)", labelTe: "జే బోల్ట్‌లు (J Bolts 12 Inch)", unit: "Number", count: 12 },
        { label: "Mesh Roll 4ft", labelTe: "మెష్ రోల్ 4 అడుగులు (Mesh Roll 4ft)", unit: "Number", count: 1 },
        { label: "Asbestos Cement Sheets 2M", labelTe: "ఆస్బెస్టాస్ సిమెంట్ షీట్లు (Asbestos Sheets 2M)", unit: "Number", count: 6 },
        { label: "Ridge sheet Blue Sheet", labelTe: "రిడ్జ్ బ్లూ షీట్ (Ridge Sheet)", unit: "sqft", count: 10 },
        { label: "Green Shaded net", labelTe: "గ్రీన్ షేడ్ నెట్ (Green Shaded Net)", unit: "Meters", count: 40 }
    ],
    "elevated goat shed": [
        { label: "Elevated Goat Shed Infrastructure & Wooden Slats", labelTe: "ఎలివేటెడ్ మేకల షెడ్ చెక్క పలకల నిర్మాణం", unit: "Shed Unit", count: 1 },
        { label: "Fodder Feeder & Water Trough Setup", labelTe: "మేత & నీటి తొట్టెల అమరిక", unit: "Set", count: 1 }
    ],
    "goat": [
        { label: "Elevated Goat Shed Infrastructure & Wooden Slats", labelTe: "ఎలివేటెడ్ మేకల షెడ్ చెక్క పలకల నిర్మాణం", unit: "Shed Unit", count: 1 },
        { label: "Fodder Feeder & Water Trough Setup", labelTe: "మేత & నీటి తొట్టెల అమరిక", unit: "Set", count: 1 }
    ],
    "eco farmpond": [
        { label: "Eco Farmpond Excavation & Inflow Silt Trap", labelTe: "సిల్ట్ ట్రాప్‌తో కూడిన రైతు కుంట నిర్మాణం", unit: "Farmpond", count: 1 },
        { label: "Outlet Spillway Stone Pitching", labelTe: "రాతి రక్షణ కట్ట మరియు అవుట్‌లెట్", unit: "Structure", count: 1 }
    ],
    "farmpond": [
        { label: "Eco Farmpond Excavation & Inflow Silt Trap", labelTe: "సిల్ట్ ట్రాప్‌తో కూడిన రైతు కుంట నిర్మాణం", unit: "Farmpond", count: 1 }
    ],
    "processing_hubs": [
        { label: "Hammer Grinder / Pulverizer Processing Machinery", labelTe: "హామర్ గ్రైండర్ ప్రాసెసింగ్ యంత్రం", unit: "Machinery Unit", count: 1 }
    ],
    "crops": [
        { label: "NPM Bio-Formulations (Bramhastram, Agniastram, Panchagavya)", labelTe: "ప్రకృతి వ్యవసాయ జీవ ద్రావణాలు (బ్రహ్మాస్త్రం, అగ్నిఅస్త్రం)", unit: "Liters", count: 10 },
        { label: "Quality Foundation Seeds Package", labelTe: "నాణ్యమైన విత్తనాల ప్యాకేజీ", unit: "Kgs", count: 5 }
    ],
    "kitchen garden": [
        { label: "Kitchen Garden Seasonal Vegetable Seeds Kit", labelTe: "కూరగాయల విత్తనాల కిట్", unit: "Kit", count: 1 },
        { label: "Bio-Nutrient Spray", labelTe: "జీవ పోషక ద్రావణం", unit: "Bottle", count: 1 }
    ],
    "biomass plantation": [
        { label: "Agro-Forestry & Biomass Saplings", labelTe: "బయోమాస్ మొక్కలు & నర్సరీ సామాగ్రి", unit: "Saplings", count: 50 }
    ],
    "vermi compost": [
        { label: "HDPE Vermi Bed Structure & Earthworm Culture", labelTe: "వర్మీ కంపోస్ట్ బెడ్ & వానపాముల యూనిట్", unit: "Unit", count: 1 }
    ],
    "livestock health": [
        { label: "Veterinary First Aid Kit & Deworming Supplements", labelTe: "పశువైద్య ప్రథమ చికిత్స కిట్ & మందులు", unit: "Kit", count: 1 }
    ]
};




const parseCSVLine = (line: string): string[] => {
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
};

const safeJson = async (res: Response) => {
    const text = await res.text();
    try {
        return JSON.parse(text);
    } catch {
        throw new Error(text || `Server error (${res.status})`);
    }
};

const ActivityStatusDashboard: React.FC<ActivityStatusDashboardProps> = ({ onBack }) => {
    const { user } = useAuth();
    const role = user?.role?.toLowerCase()?.trim() || '';
    const isAdminOrProject = role === 'admin' || role === 'project' || role === 'da';
    const isAdmin = role === 'admin';

    const [data, setData] = useState<StatusRecord[]>([]);
    const [submissions, setSubmissions] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [ackSuccessMessage, setAckSuccessMessage] = useState<string | null>(null);
    const [searchQuery, setSearchQuery] = useState('');
    const [selectedCluster, setSelectedCluster] = useState('ALL');
    const [selectedActivity, setSelectedActivity] = useState('ALL');
    const [selectedStatus, setSelectedStatus] = useState('ALL');
    const [selectedProfile, setSelectedProfile] = useState<any | null>(null);
    const [ackLetterData, setAckLetterData] = useState<any | null>(null);
    const [modalMaterials, setModalMaterials] = useState<any[]>([]);
    const [bulkSelected, setBulkSelected] = useState<Set<string>>(new Set());
    const [selectedLettersIds, setSelectedLettersIds] = useState<Set<string>>(new Set());
    const [batchStagingItems, setBatchStagingItems] = useState<any[]>([]);
    const [batchProgress, setBatchProgress] = useState<{ current: number; total: number; statusText: string } | null>(null);
    const [activeTab, setActiveTab] = useState<"overview" | "eligible" | "letters" | "tracking">("overview");
    const [selectedFY, setSelectedFY] = useState('ALL');
    const [debugMode, setDebugMode] = useState(false);
    const [rawSample, setRawSample] = useState<any>(null);
    const [previewImage, setPreviewImage] = useState<string | null>(null);
    const [beneficiaries, setBeneficiaries] = useState<any[]>([]);
    const [materialsMap, setMaterialsMap] = useState<Map<string, any[]>>(new Map());
    const [uploadedLettersMap, setUploadedLettersMap] = useState<Map<string, any>>(new Map());
    const [previewDocUrl, setPreviewDocUrl] = useState<string | null>(null);
    const [isDownloadingPdf, setIsDownloadingPdf] = useState(false);
    const [autoDownloadAck, setAutoDownloadAck] = useState(false);
    const [misTargets, setMisTargets] = useState<MisTargetRow[]>([]);
    const [lockedAckRecords, setLockedAckRecords] = useState<any[]>([]);
    const [activitySummarySearch, setActivitySummarySearch] = useState('');
    const [selectedActivityDrilldown, setSelectedActivityDrilldown] = useState<string | null>(null);
    const [drilldownStatusFilter, setDrilldownStatusFilter] = useState<'ALL' | 'COMPLETED' | 'PENDING'>('ALL');
    const [drilldownSearch, setDrilldownSearch] = useState('');

    const formatActivityLabel = (code: string): string => {
        const labels: Record<string, string> = {
            ns: 'Night Shelter (NS)',
            crops: 'Crops',
            asc: 'Agri Service Centre (ASC)',
            fixed_irrigation: 'Fixed Irrigation',
            'eco-farmpond': 'Eco-Farmpond',
            goatery: 'Goatery / Elevated Goat Shed',
            processing_hubs: 'Processing Hubs',
            rain_fed_fisheries: 'Rain-fed Fisheries',
            brc: 'Bio Resource Centre (BRC)',
            bfe: 'Backyard Poultry / BFE',
            mobile_irrigation: 'Mobile Irrigation'
        };
        const key = String(code || '').trim().toLowerCase();
        return labels[key] || code;
    };

    useEffect(() => {
        fetch('/api/acknowledgements/list')
            .then(r => r.json())
            .then(data => {
                if (data?.success && Array.isArray(data.acknowledgements)) {
                    setLockedAckRecords(data.acknowledgements);
                }
            })
            .catch(() => {});
    }, []);

    const resolveLockedAckNumber = (item: any): string => {
        if (!item) return 'P1198-BHM-2026-000000';
        const norm = (v: any) => String(v || '').trim().toLowerCase().replace(/^uuid:/i, '');
        const itemUuid = norm(item.activity_status_UUID || item.submissionId || item.uuid || item.id);
        const itemBenId = norm(item.beneficiary_id || item.beneficiaryId || item.farmerId || item.hhId);
        const itemAct = norm(item.activity_name || item.activityName || item.activity);

        const matched = lockedAckRecords.find(a =>
            (itemUuid && norm(a.activity_status_UUID) === itemUuid) ||
            (itemBenId && itemBenId !== '-' && itemAct && norm(a.beneficiary_id) === itemBenId && norm(a.activity_name) === itemAct)
        );
        if (matched?.acknowledgement_number) return matched.acknowledgement_number;
        if (item.acknowledgement_number) return item.acknowledgement_number;
        return `P1198-BHM-2026-${Math.abs(String(item.farmerId || item.hhId || item.beneficiaryId || item.beneficiary_id || '0').split('').reduce((a, c) => ((a << 5) - a) + c.charCodeAt(0), 0)).toString().substring(0, 6)}`;
    };

    // Escape key listener for photo preview modal
    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                setPreviewImage(null);
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, []);

    const parseCSV = (csv: string): any[] => {
        const lines = csv.trim().split(/\r?\n/).filter(l => l.trim());
        if (lines.length < 1) return [];
        
        const parseLine = (line: string) => {
            const vals: string[] = [];
            let cur = '';
            let inQuotes = false;
            for (let i = 0; i < line.length; i++) {
                const char = line[i];
                if (char === '"') inQuotes = !inQuotes;
                else if (char === ',' && !inQuotes) {
                    vals.push(cur.trim().replace(/^"|"$/g, ''));
                    cur = '';
                } else {
                    cur += char;
                }
            }
            vals.push(cur.trim().replace(/^"|"$/g, ''));
            return vals;
        };

        const headers = parseLine(lines[0]).map(h => h.toLowerCase().trim());
        const getExactThenPartial = (vals: string[], exactKeys: string[], fallbackIncludes: string[] = []) => {
            for (const kw of exactKeys) {
                const idx = headers.findIndex(h => h === kw);
                if (idx !== -1 && vals[idx] && vals[idx].trim() !== '') return vals[idx].trim();
            }
            for (const kw of fallbackIncludes) {
                const idx = headers.findIndex(h => h.includes(kw));
                if (idx !== -1 && vals[idx] && vals[idx].trim() !== '') return vals[idx].trim();
            }
            return '';
        };

        return lines.slice(1).map(line => {
            const vals = parseLine(line);
            const isDuplicateRaw = getExactThenPartial(vals, ['is duplicate', 'is_duplicate']).toLowerCase();
            if (isDuplicateRaw === 'true' || isDuplicateRaw === 'yes' || isDuplicateRaw === '1') {
                return null;
            }
            const adhaarVal = getExactThenPartial(
                vals,
                ['beneficiary id', 'bnf_section_-adhaar_number_', 'bnf_section-adhaar_number', 'beneficiary_adhaar', 'beneficiary_aadhaar', 'aadhaar_number'],
                ['adhaar', 'aadhaar']
            );
            const hhIdVal = getExactThenPartial(
                vals,
                ['hh id', 'location-farmer_id', 'location-show_farmer_id', 'hh_id', 'hhid', 'farmer_id'],
                ['farmer_id', 'household_id']
            );
            const actVal = (() => {
                const direct = getExactThenPartial(vals, ['activity', 'activity_registration-activity', 'activity_name']);
                if (direct && !/^\d{1,2}[-/][A-Za-z0-9]{2,3}[-/]\d{2,4}$/.test(direct) && !/^\d{4}/.test(direct)) {
                    return direct;
                }
                for (let i = 0; i < headers.length; i++) {
                    if (headers[i].includes('activity') && !headers[i].includes('date') && !headers[i].includes('time') && !headers[i].includes('remarks') && !headers[i].includes('status')) {
                        const val = vals[i];
                        if (val && !/^\d{1,2}[-/][A-Za-z0-9]{2,3}[-/]\d{2,4}$/.test(val) && !/^\d{4}/.test(val)) return val.trim();
                    }
                }
                return '';
            })();

            return {
                beneficiaryId: adhaarVal || hhIdVal,
                beneficiaryAdhaar: adhaarVal,
                hhId: hhIdVal,
                name: getExactThenPartial(vals, ['name', 'bnf_section_-bnf_name_', 'bnf_section-bnf_name', 'location-farmer_name', 'beneficiary_name'], ['farmer_name']),
                hhHeadName: getExactThenPartial(vals, ['location-father_or_spouse_name', 'hh_head', 'household_head', 'head_name'], ['spouse']),
                age: getExactThenPartial(vals, ['age', 'bnf_section_-age_', 'bnf_section-age']),
                gender: getExactThenPartial(vals, ['gender', 'bnf_section_-gender_', 'bnf_section-gender']),
                phoneNumber: getExactThenPartial(vals, ['phone number', 'bnf_section_-phone_number_', 'bnf_section-phone_number', 'phone', 'mobile']),
                benefitDate: getExactThenPartial(vals, ['date of registration', 'activity_registration-date_reg', 'submissiondate', 'benefitted_date', 'registration_date']),
                cluster: getExactThenPartial(vals, ['cluster', 'location_info/cluster']),
                gp: getExactThenPartial(vals, ['gp', 'location-gp', 'gram_panchayat']),
                village: getExactThenPartial(vals, ['village', 'location-village', 'habitation']),
                activity: actVal
            };
        }).filter((b): b is NonNullable<typeof b> => Boolean(b && (b.beneficiaryId || b.beneficiaryAdhaar || b.hhId || b.name)));
    };

    const getFinancialYear = (dateStr: string): string => {
        if (!dateStr) return 'FY - 2025-26';
        const d = new Date(dateStr);
        if (isNaN(d.getTime())) return 'FY - 2025-26';
        const m = d.getMonth() + 1; // 1-12
        const y = d.getFullYear();
        const fyYear = m <= 3 ? y - 1 : y;
        return `FY - ${fyYear}-${String(fyYear + 1).slice(2)}`;
    };

    const normFY = (fyStr: string): string => {
        if (!fyStr) return '';
        return fyStr.replace(/^FY\s*-\s*/i, '').trim();
    };

    const matchActivityName = (targetName: string, submissionName: string): boolean => {
        if (!targetName || !submissionName) return false;
        const t = targetName.toLowerCase().trim();
        const s = submissionName.toLowerCase().trim();
        if (t === s) return true;
        if (t.includes('goat') && (s.includes('goat') || s.includes('shed'))) return true;
        if ((t.includes('farm pond') || t.includes('farmpond') || t.includes('eco-farm')) && 
            (s.includes('farmpond') || s.includes('farm pond') || s.includes('eco') || s.includes('rk') || s.includes('కుంట'))) return true;
        if (t.includes('processing') && s.includes('processing')) return true;
        if (t.includes('poultry') && s.includes('poultry')) return true;
        if (t.includes('crop') && (s.includes('crop') || s.includes('bfe') || s.includes('seed'))) return true;
        if ((t.includes('chc') || t.includes('custom hiring')) && (s.includes('chc') || s.includes('custom hiring'))) return true;
        if ((t.includes('brc') || t.includes('bio resource')) && (s.includes('brc') || s.includes('bio resource'))) return true;
        if (t.includes('irrigation') && s.includes('irrigation')) return true;
        if (t.includes('frp') && s.includes('frp')) return true;
        if (t.includes('capacity') && (s.includes('capacity') || s.includes('training'))) return true;
        if (t.includes('video') && s.includes('video')) return true;
        if (t.includes('fisheries') && s.includes('fish')) return true;
        return false;
    };

    const fetchData = async () => {
        setLoading(true);
        setError(null);
        setRawSample(null);

        try {
            const targetFormId = 'Status';
            const [odkRes, benRes, misRes] = await Promise.all([
                fetch(`/api/odk/data?formId=${encodeURIComponent(targetFormId)}&projectId=3`),
                fetch(getProxyUrl(BENEFICIARY_DATA_URL)).catch(() => ({ ok: false, text: async () => '' } as any)),
                fetch(getProxyUrl(MIS_TARGETS_URL)).catch(() => ({ ok: false, text: async () => '' } as any))
            ]);

            const odataText = await odkRes.text();
            let json;
            try {
                json = JSON.parse(odataText);
            } catch {
                if (odataText.includes('<!DOCTYPE') || odataText.includes('<html')) {
                    throw new Error(`The server returned a webpage instead of data. Status: ${odkRes.status}`);
                }
                throw new Error(`Failed to parse ODK data for "${targetFormId}". Response: ${odataText.substring(0, 100)}`);
            }

            if (!odkRes.ok) {
                const details = json.details || json.message || 'No details provided';
                const errorMsg = json.error || `ODK Central returned an error (${odkRes.status})`;
                throw new Error(`${errorMsg}: ${details}`);
            }

            const rawSubmissions = json.value || (Array.isArray(json) ? json : []);
            setSubmissions(rawSubmissions);
            if (rawSubmissions.length > 0) {
                setRawSample(rawSubmissions[0]);
            }

            // Parse MIS Targets data
            if (misRes && misRes.ok) {
                try {
                    const misText = await misRes.text();
                    if (misText) {
                        const lines = misText.trim().split(/\r?\n/).filter(l => l.trim());
                        if (lines.length > 1) {
                            const parseCsvLine = (line: string) => {
                                const vals: string[] = [];
                                let cur = '';
                                let inQuotes = false;
                                for (let i = 0; i < line.length; i++) {
                                    const char = line[i];
                                    if (char === '"') inQuotes = !inQuotes;
                                    else if (char === ',' && !inQuotes) {
                                        vals.push(cur.trim().replace(/^"|"$/g, ''));
                                        cur = '';
                                    } else {
                                        cur += char;
                                    }
                                }
                                vals.push(cur.trim().replace(/^"|"$/g, ''));
                                return vals;
                            };
                            const rows: MisTargetRow[] = lines.slice(1).map(line => {
                                const parts = parseCsvLine(line);
                                return {
                                    activityId: parts[0] || '',
                                    activityName: parts[1] || '',
                                    financialYear: parts[2] || '',
                                    quarter: parts[3] || '',
                                    month: parts[4] || '',
                                    target: parseFloat(parts[5] || '0') || 0,
                                    unit: parts[6] || ''
                                };
                            }).filter(r => r.activityName);
                            setMisTargets(rows);
                        }
                    }
                } catch (misErr) {
                    console.warn("Failed to parse MIS targets CSV:", misErr);
                }
            }

            // Parse beneficiary data from the single Beneficiary table
            let parsedBens: any[] = [];
            if (benRes.ok) {
                const benText = await benRes.text();
                parsedBens = parseCSV(benText).map(b => ({
                    ...b,
                    activity: b.activity && !/\d{4}/.test(b.activity) ? b.activity : 'NS'
                }));
                setBeneficiaries(parsedBens);
            }

            const beneficiaryMapByBenId = new Map<string, any>();
            const beneficiaryMapByAdhaar = new Map<string, any>();
            parsedBens.forEach(b => {
                if (b.beneficiaryId) beneficiaryMapByBenId.set(b.beneficiaryId.toLowerCase().trim(), b);
                if (b.beneficiaryAdhaar) beneficiaryMapByAdhaar.set(b.beneficiaryAdhaar.toLowerCase().trim(), b);
            });

            const records: StatusRecord[] = rawSubmissions.map((sub: any) => {
                const flatData: Record<string, any> = {};
                const flatten = (obj: any, prefix = '') => {
                    if (obj && typeof obj === 'object' && !Array.isArray(obj)) {
                        Object.keys(obj).forEach(k => {
                            const newKey = prefix ? `${prefix}/${k}` : k;
                            flatData[newKey] = obj[k];
                            flatData[newKey.replace(/\//g, '.')] = obj[k];
                            flatData[newKey.replace(/\//g, '_')] = obj[k];
                            flatten(obj[k], newKey);
                        });
                    }
                };
                flatten(sub);

                const findInFlat = (keywords: string[]) => {
                    for (const kw of keywords) {
                        if (flatData[kw] !== undefined && flatData[kw] !== null && flatData[kw] !== '') return flatData[kw];
                    }
                    const allKeys = Object.keys(flatData);
                    for (const kw of keywords) {
                        const match = allKeys.find(k => k.toLowerCase().endsWith(kw.toLowerCase()));
                        if (match && flatData[match] !== undefined && flatData[match] !== null && flatData[match] !== '') return flatData[match];
                    }
                    for (const kw of keywords) {
                        const match = allKeys.find(k => k.toLowerCase().includes(kw.toLowerCase()));
                        if (match && flatData[match] !== undefined && flatData[match] !== null && flatData[match] !== '') return flatData[match];
                    }
                    return null;
                };

                const activityKeywords = ['basic_info-activity', 'basic_info/activity', 'basic_info.activity', 'activity', 'activity_name', 'work', 'task', 'project', 'topic', 'Name'];
                const clusterKeywords = ['cluster', 'location_info/cluster', 'zone'];
                const gpKeywords = ['gp', 'gram_panchayat', 'panchayat'];
                const villageKeywords = ['village', 'habitation'];
                const statusKeywords = ['activity_works-work_status', 'activity_works/work_status', 'work_status', 'status', 'completion_status', 'completed', 'state', 'progress'];
                const submitterKeywords = ['submittername', 'submitter', 'staff', 'user', 'name_of_reporter', 'created_by', 'Data_sub_by'];
                const photoKeywords = ['photo', 'image', 'picture', 'pic', 'attachment', 'media', 'file', 'upload'];
                
                const benAdhaarKeywords = ['beneficiary_details-beneficiary_adhaar', 'beneficiary_details/beneficiary_adhaar', 'beneficiary_details_beneficiary_adhaar', 'beneficiary_adhaar', 'beneficiary_aadhaar', 'adhaar', 'aadhaar_number'];
                const benIdKeywords = ['beneficiary_details-beneficiary_adhaar', 'beneficiary_details/beneficiary_adhaar', 'beneficiary_details_beneficiary_adhaar', 'beneficiary_adhaar', 'beneficiary_aadhaar', 'beneficiary_id', 'beneficiaryId', 'ben_id'];
                const hhIdKeywords = ['farmer_id', 'farmerId', 'hh_id', 'hhid', 'household_id', 'hh_id_number'];
                const beneficiaryKeywords = ['beneficiary_details-beneficiary_name', 'beneficiary_name', 'beneficiaryName', 'beneficiary', 'farmer_name'];
                const reasonKeywords = ['reason', 'incomplete_reason', 'not_completed_reason', 'remarks', 'comment', 'note', 'details', 'why'];

                const activity = String(findInFlat(activityKeywords) || 'General Activity');
                const cluster = String(findInFlat(clusterKeywords) || 'Cluster 1');
                const gp = String(findInFlat(gpKeywords) || 'GP N/A');
                const village = String(findInFlat(villageKeywords) || 'Village N/A');
                
                const rawBenId = String(findInFlat(benIdKeywords) || '');
                const rawBenAdhaar = String(findInFlat(benAdhaarKeywords) || '');
                const rawHHId = String(findInFlat(hhIdKeywords) || '');
                const beneficiaryName = String(findInFlat(beneficiaryKeywords) || '-');
                const reason = String(findInFlat(reasonKeywords) || '');

                const normBenId = rawBenId.toLowerCase().trim();
                const normBenAdhaar = rawBenAdhaar.toLowerCase().trim();

                const matchedBen = beneficiaryMapByBenId.get(normBenId) || beneficiaryMapByAdhaar.get(normBenAdhaar);

                const resolvedBeneficiaryName = matchedBen?.name || beneficiaryName;
                const resolvedHHId = matchedBen?.hhId || rawHHId || '-';
                const resolvedFarmerId = matchedBen?.beneficiaryId || rawBenId || '-';
                const resolvedAdhaar = matchedBen?.beneficiaryAdhaar || rawBenAdhaar || '-';
                const resolvedHhHead = matchedBen?.hhHeadName || '-';
                const resolvedAge = matchedBen?.age || '-';
                const resolvedGender = matchedBen?.gender || '-';
                const resolvedPhone = matchedBen?.phoneNumber || '-';
                const resolvedBenefitDate = matchedBen?.benefitDate || findInFlat(['date', 'today', 'timestamp']) || sub.__system?.submissionDate || '';
                
                const rawStatus = findInFlat(statusKeywords);
                let status = 'In Progress';
                if (rawStatus !== null && rawStatus !== undefined && String(rawStatus).trim() !== '') {
                    const strStatus = String(rawStatus).toLowerCase().trim();
                    if (
                        strStatus.includes('not') || 
                        strStatus.includes('incomplete') || 
                        strStatus.includes('in_complete') ||
                        strStatus.includes('pending') || 
                        strStatus.includes('progress') ||
                        strStatus === 'no' || 
                        strStatus === '0' ||
                        strStatus === 'false' ||
                        strStatus === 'not_completed'
                    ) {
                        status = 'In Progress';
                    } else if (
                        strStatus === 'completed' || 
                        strStatus === 'complete' || 
                        strStatus === 'yes' || 
                        strStatus === '1' || 
                        strStatus === 'done' ||
                        (strStatus.includes('complete') && !strStatus.includes('not') && !strStatus.includes('in'))
                    ) {
                        status = 'Completed';
                    } else {
                        status = String(rawStatus);
                    }
                } else {
                    status = 'In Progress';
                }

                const submitter = String(sub.__system?.submitterName || findInFlat(submitterKeywords) || sub.__system?.submitterId || 'Field Staff');
                const date = findInFlat(['date', 'today', 'timestamp']) || sub.__system?.submissionDate || '';
                const financialYear = getFinancialYear(resolvedBenefitDate || date);

                let foundPhotoValue = '';
                for (const k of Object.keys(flatData)) {
                    const val = flatData[k];
                    if (typeof val === 'string' && val.length > 4) {
                        const lower = val.toLowerCase();
                        if (lower.endsWith('.jpg') || lower.endsWith('.jpeg') || lower.endsWith('.png') || lower.endsWith('.webp') || lower.endsWith('.gif')) {
                            foundPhotoValue = val;
                            break;
                        }
                    }
                }

                if (!foundPhotoValue) {
                    for (const k of Object.keys(flatData)) {
                        if (photoKeywords.some(pk => k.toLowerCase().includes(pk))) {
                            const val = flatData[k];
                            if (typeof val === 'string' && val.length > 2) {
                                foundPhotoValue = val;
                                break;
                            }
                        }
                    }
                }

                let photo = '';
                if (foundPhotoValue) {
                    const filename = foundPhotoValue.includes('/') ? foundPhotoValue.split('/').pop() : foundPhotoValue;
                    if (filename) {
                        photo = `/api/odk/image?submissionId=${encodeURIComponent(sub.__id)}&filename=${encodeURIComponent(filename)}&form=Status`;
                    }
                }

                return {
                    id: sub.__id,
                    date,
                    benefitDate: resolvedBenefitDate,
                    activity,
                    cluster,
                    gp,
                    village,
                    status,
                    submitter,
                    photo,
                    farmerId: resolvedFarmerId,
                    hhId: resolvedHHId,
                    beneficiaryAdhaar: resolvedAdhaar,
                    beneficiaryName: resolvedBeneficiaryName,
                    hhHeadName: resolvedHhHead,
                    age: resolvedAge,
                    gender: resolvedGender,
                    phoneNumber: resolvedPhone,
                    financialYear,
                    reason,
                    raw: sub
                };
            });

            
            const sortedRecords = records.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
            setData(sortedRecords);

            // Load secondary acknowledgement metadata in the background so Overview renders immediately
            fetch("/api/materials/all")
                .then(safeJson)
                .then(matAllRes => {
                    if (matAllRes?.success && matAllRes.map) {
                        const loadedMap = new Map<string, any[]>();
                        for (const [k, v] of Object.entries(matAllRes.map)) {
                            loadedMap.set(k.toLowerCase().trim(), v as any[]);
                        }
                        setMaterialsMap(loadedMap);
                    }
                })
                .catch(matLoadErr => console.warn("Failed to preload materials map:", matLoadErr));

            fetch(`/api/gas-proxy?url=${encodeURIComponent(UPLOAD_LETTERS_SCRIPT_URL)}`)
                .then(safeJson)
                .then(ulRes => {
                    if (ulRes?.success && Array.isArray(ulRes.records)) {
                        const ulMap = new Map<string, any>();
                        ulRes.records.forEach((rec: any) => {
                            if (rec.submissionId) {
                                ulMap.set(String(rec.submissionId).toLowerCase().trim(), rec);
                            }
                        });
                        setUploadedLettersMap(ulMap);
                    }
                })
                .catch(ulErr => console.warn("Failed to fetch uploaded letters:", ulErr));

        } catch (err: any) {
            setError(err.message);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchData();
    }, []);

    const clustersList = useMemo(() => {
        const set = new Set<string>();
        beneficiaries.forEach(b => { if (b.cluster) set.add(b.cluster); });
        data.forEach(d => { if (d.cluster) set.add(d.cluster); });
        return ['ALL', ...Array.from(set).sort()];
    }, [beneficiaries, data]);

    const activitiesList = useMemo(() => {
        const set = new Set<string>();
        beneficiaries.forEach(b => { if (b.activity) set.add(b.activity); });
        data.forEach(d => { if (d.activity) set.add(d.activity); });
        return ['ALL', ...Array.from(set).sort()];
    }, [beneficiaries, data]);

    const statusesList = useMemo(() => {
        return ['ALL', 'Completed', 'Pending', 'In Progress', 'Not Submitted'];
    }, []);

    const financialYearsList = useMemo(() => {
        const set = new Set(['ALL', '2025-26', '2026-27', '2027-28', '2028-Part']);
        data.forEach(d => {
            if (d.financialYear) {
                const clean = normFY(d.financialYear);
                if (clean) set.add(clean);
            }
        });
        misTargets.forEach(t => {
            if (t.financialYear) set.add(t.financialYear.trim());
        });
        return Array.from(set);
    }, [data, misTargets]);

    const targetByActivityName = useMemo(() => {
        const map: Record<string, { target: number; unit: string }> = {};
        misTargets.forEach(row => {
            const rowFY = normFY(row.financialYear);
            if (selectedFY === 'ALL' || rowFY === selectedFY || row.financialYear === selectedFY) {
                const act = row.activityName.trim();
                if (!map[act]) {
                    map[act] = { target: 0, unit: row.unit || '' };
                }
                map[act].target += row.target;
                if (row.unit && !map[act].unit) {
                    map[act].unit = row.unit;
                }
            }
        });
        return map;
    }, [misTargets, selectedFY]);

    const eligibleBeneficiaries = useMemo(() => {
        return data.filter(d => {
            const st = (d.status || '').toLowerCase();
            const isCompleted = d.status === 'Completed' || (st.includes('complete') && !st.includes('in') && !st.includes('not'));
            if (!isCompleted) return false;

            const q = searchQuery.toLowerCase().trim();
            const computedAckNum = `P1198-BHM-2026-${Math.abs(String(d.farmerId || d.hhId || '0').split('').reduce((a, c) => ((a << 5) - a) + c.charCodeAt(0), 0)).toString().substring(0, 6)}`;
            const matchesSearch = !q ||
                d.activity.toLowerCase().includes(q) ||
                d.village.toLowerCase().includes(q) ||
                d.submitter.toLowerCase().includes(q) ||
                d.beneficiaryName.toLowerCase().includes(q) ||
                d.beneficiaryAdhaar.toLowerCase().includes(q) ||
                d.hhId.toLowerCase().includes(q) ||
                d.farmerId.toLowerCase().includes(q) ||
                (d.uuid && d.uuid.toLowerCase().includes(q)) ||
                (d.id && d.id.toLowerCase().includes(q)) ||
                computedAckNum.toLowerCase().includes(q);

            const matchesCluster = selectedCluster === 'ALL' || d.cluster === selectedCluster;
            const matchesActivity = selectedActivity === 'ALL' || d.activity === selectedActivity || matchActivityName(selectedActivity, d.activity);
            const matchesFY = selectedFY === 'ALL' || d.financialYear === selectedFY || d.financialYear.includes(selectedFY) || normFY(d.financialYear) === selectedFY;

            return matchesSearch && matchesCluster && matchesActivity && matchesFY;
        });
    }, [data, searchQuery, selectedCluster, selectedActivity, selectedFY]);

    const getIssuedMaterials = (item: any) => {
        if (!item) return [];
        const candidates = [
            item.farmerId,
            item.beneficiaryId,
            item.beneficiary_id,
            item.hhId,
            item.beneficiaryAdhaar,
            item.adhaar,
            item.id
        ].filter(Boolean).map(s => String(s).toLowerCase().trim());

        for (const cid of candidates) {
            if (materialsMap.has(cid)) {
                return materialsMap.get(cid)!;
            }
        }

        const rawName = (item.beneficiaryName || item.beneficiary_name || item.name || "").toLowerCase().replace(/[^a-z0-9]/g, "");
        const rawVillage = (item.village || "").toLowerCase().replace(/[^a-z0-9]/g, "");
        if (rawName && rawVillage && materialsMap.has(`${rawName}_${rawVillage}`)) {
            return materialsMap.get(`${rawName}_${rawVillage}`)!;
        }
        if (rawName && materialsMap.has(rawName)) {
            return materialsMap.get(rawName)!;
        }

        const rawAct = String(item.activity || item.activity_name || item.activityName || "NS").toLowerCase().trim();
        let matchedKey = "";
        if (rawAct === "ns" || rawAct.includes("nursery") || rawAct.includes("net shed") || (rawAct.includes("ns") && !rawAct.includes("nutri") && !rawAct.includes("van"))) {
            matchedKey = "ns";
        } else if (rawAct.includes("goat") || rawAct.includes("shed")) {
            matchedKey = "elevated goat shed";
        } else if (rawAct.includes("farmpond") || rawAct.includes("rk") || rawAct.includes("కుంట")) {
            matchedKey = "eco farmpond";
        } else if (rawAct.includes("processing") || rawAct.includes("hub") || rawAct.includes("hammer")) {
            matchedKey = "processing_hubs";
        } else if (rawAct.includes("crop") || rawAct.includes("seed") || rawAct.includes("npm")) {
            matchedKey = "crops";
        } else if (rawAct.includes("kitchen") || rawAct.includes("nutri") || rawAct.includes("vegetable")) {
            matchedKey = "kitchen garden";
        } else if (rawAct.includes("biomass") || rawAct.includes("plantation") || rawAct.includes("sapling")) {
            matchedKey = "biomass plantation";
        } else if (rawAct.includes("vermi") || rawAct.includes("compost")) {
            matchedKey = "vermi compost";
        } else if (rawAct.includes("livestock") || rawAct.includes("veterinary") || rawAct.includes("health")) {
            matchedKey = "livestock health";
        } else {
            for (const catKey of Object.keys(ACTIVITY_ASSET_CATALOG)) {
                if (rawAct === catKey) {
                    matchedKey = catKey;
                    break;
                }
            }
        }
        if (matchedKey && ACTIVITY_ASSET_CATALOG[matchedKey]) {
            return ACTIVITY_ASSET_CATALOG[matchedKey];
        }

        const actDisplay = item.activity || item.activity_name || item.activityName || "NS";
        return [
            {
                label: `${actDisplay} Activity Work & Material Inputs Package`,
                labelTe: `${actDisplay} కార్యాచరణ పనిముట్లు & వస్తువుల ప్యాకేజీ`,
                count: 1,
                unit: "Set / Unit",
                code: "HDFC-P1198-01"
            }
        ];
    };

    const openAckLetter = async (item: any, autoDownload = false) => {
        if (!item) return;
        const enriched = {
            ...enrichWithOdkAdhaar(item, submissions, beneficiaries),
            acknowledgement_number: resolveLockedAckNumber(item)
        };
        setAckLetterData(enriched);
        if (autoDownload) {
            setAutoDownloadAck(true);
        }
        const instantMats = getIssuedMaterials(enriched);
        if (instantMats && instantMats.length > 0) {
            setModalMaterials(instantMats);
        } else {
            setModalMaterials([]);
        }

        try {
            const benId = item.beneficiary_id || item.beneficiaryId || item.beneficiaryAdhaar || "";
            const farmerId = item.farmerId || item.hhId || "";
            const bName = item.beneficiary_name || item.beneficiaryName || item.name || "";
            const vName = item.village || "";
            const params = new URLSearchParams({
                beneficiaryId: benId,
                farmerId: farmerId,
                hhId: item.hhId || "",
                name: bName,
                village: vName
            });
            const res = await fetch(`/api/materials/query?${params.toString()}`);
            const matData = await safeJson(res);
            if (matData.success && Array.isArray(matData.materials) && matData.materials.length > 0) {
                setModalMaterials(matData.materials);
            }
        } catch (e) {
            console.warn("Failed to query materials:", e);
        }
    };

    const downloadAckLetterDirect = (item: any) => {
        openAckLetter(item, true);
    };

    const handleDownloadCurrentModalPdf = async () => {
        if (!ackLetterData) return;
        setIsDownloadingPdf(true);
        const ackNum = ackLetterData.acknowledgement_number || `P1198-BHM-2026-${Math.abs(String(ackLetterData.beneficiaryId || ackLetterData.farmerId || ackLetterData.hhId || '0').split('').reduce((a, b) => ((a << 5) - a) + b.charCodeAt(0), 0)).toString().substring(0, 6)}`;
        const bName = (ackLetterData.beneficiary_name || ackLetterData.beneficiaryName || ackLetterData.name || 'beneficiary').replace(/[^a-zA-Z0-9]/g, '_');
        await downloadA4LetterPdf("activity-status-ack-sheet", `Acknowledgement_${ackNum}_${bName}.pdf`);
        setIsDownloadingPdf(false);
    };

    useEffect(() => {
        if (ackLetterData && autoDownloadAck) {
            const timer = setTimeout(async () => {
                setIsDownloadingPdf(true);
                const ackNum = ackLetterData.acknowledgement_number || `P1198-BHM-2026-${Math.abs(String(ackLetterData.beneficiaryId || ackLetterData.farmerId || ackLetterData.hhId || '0').split('').reduce((a, b) => ((a << 5) - a) + b.charCodeAt(0), 0)).toString().substring(0, 6)}`;
                const bName = (ackLetterData.beneficiary_name || ackLetterData.beneficiaryName || ackLetterData.name || 'beneficiary').replace(/[^a-zA-Z0-9]/g, '_');
                await downloadA4LetterPdf("activity-status-ack-sheet", `Acknowledgement_${ackNum}_${bName}.pdf`);
                setIsDownloadingPdf(false);
                setAutoDownloadAck(false);
            }, 350);
            return () => clearTimeout(timer);
        }
    }, [ackLetterData, autoDownloadAck]);

    const handleBatchDownload = async (items: any[], type: 'combined' | 'zip' | 'print') => {
        if (!items || items.length === 0) return;
        setBatchProgress({ current: 0, total: items.length, statusText: 'Resolving materials & asset catalogs...' });

        const resolvedItems = await Promise.all(items.map(async (item) => {
            const enriched = {
                ...enrichWithOdkAdhaar(item, submissions, beneficiaries),
                acknowledgement_number: resolveLockedAckNumber(item)
            };
            let mats = getIssuedMaterials(enriched);
            if (!mats || mats.length === 0) {
                try {
                    const benId = item.beneficiary_id || item.beneficiaryId || item.beneficiaryAdhaar || "";
                    const farmerId = item.farmerId || item.hhId || "";
                    const bName = item.beneficiary_name || item.beneficiaryName || item.name || "";
                    const vName = item.village || "";
                    const params = new URLSearchParams({ beneficiaryId: benId, farmerId, hhId: item.hhId || "", name: bName, village: vName });
                    const res = await fetch(`/api/materials/query?${params.toString()}`);
                    const matData = await safeJson(res);
                    if (matData.success && Array.isArray(matData.materials) && matData.materials.length > 0) {
                        mats = matData.materials;
                    }
                } catch {
                    // ignore
                }
            }
            if (!mats || mats.length === 0) {
                mats = getIssuedMaterials(item);
            }
            return {
                ...enriched,
                materials: mats
            };
        }));

        setBatchStagingItems(resolvedItems);
        setBatchProgress({ current: 0, total: items.length, statusText: 'Preparing letterhead templates...' });

        await new Promise(resolve => setTimeout(resolve, 400));

        const elementIds = items.map((_, idx) => `activity-batch-sheet-${idx}`);

        if (type === 'print') {
            setBatchProgress(null);
            setBatchStagingItems([]);
            printMultipleA4Letters(elementIds);
            return;
        }

        const timestamp = new Date().toISOString().slice(0, 10);
        if (type === 'combined') {
            const filename = `Combined_Acknowledgement_Letters_${items.length}_Beneficiaries_${timestamp}.pdf`;
            await downloadCombinedA4LettersPdf(elementIds, filename, (current, total) => {
                setBatchProgress({ current, total, statusText: `Generating letter ${current} of ${total}...` });
            });
        } else if (type === 'zip') {
            const zipItems = resolvedItems.map((item, idx) => {
                const bName = (item.beneficiary_name || item.beneficiaryName || item.name || 'beneficiary').replace(/[^a-zA-Z0-9]/g, '_');
                const ackNum = item.acknowledgement_number || `P1198-BHM-2026-${Math.abs(String(item.beneficiary_id || item.beneficiaryId || item.farmerId || item.hhId || '0').split('').reduce((a, b) => ((a << 5) - a) + b.charCodeAt(0), 0)).toString().substring(0, 6)}`;
                return {
                    id: `activity-batch-sheet-${idx}`,
                    filename: `Acknowledgement_${ackNum}_${bName}.pdf`
                };
            });
            await downloadZipA4LettersPdf(zipItems, `Acknowledgement_Letters_${items.length}_Files_${timestamp}.zip`, (current, total) => {
                setBatchProgress({ current, total, statusText: `Compressing letter ${current} of ${total}...` });
            });
        }

        setBatchProgress(null);
        setBatchStagingItems([]);
        setAckSuccessMessage(`Successfully processed ${items.length} acknowledgement letters.`);
        setTimeout(() => setAckSuccessMessage(null), 5000);
    };

    const handleBulkGenerateSelected = async () => {
        if (!isAdminOrProject) return;
        const selectedItems = eligibleBeneficiaries.filter(b => bulkSelected.has(b.id || b.farmerId));
        if (selectedItems.length === 0) return;

        try {
            const currentUserName = user?.username || 'Admin';
            const res = await fetch("/api/acknowledgements/bulk", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    items: selectedItems.map(item => ({
                        activityStatusUuid: item.id,
                        beneficiaryId: item.beneficiaryAdhaar && item.beneficiaryAdhaar !== '-' ? item.beneficiaryAdhaar : (item.farmerId || item.hhId),
                        farmerId: item.farmerId,
                        beneficiaryAdhaar: item.beneficiaryAdhaar,
                        'beneficiary_details-beneficiary_adhaar': item.beneficiaryAdhaar,
                        activityName: item.activity,
                        beneficiaryName: item.beneficiaryName,
                        cluster: item.cluster,
                        gp: item.gp,
                        village: item.village
                    })),
                    generatedBy: currentUserName
                })
            });
            const resp = await safeJson(res);
            if (resp.success) {
                if (Array.isArray(resp.acknowledgements)) {
                    fetch("/api/acknowledgement-mapping", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({
                            items: resp.acknowledgements.map((ack: any) => ({
                                uuid: ack.activity_status_UUID || ack.beneficiary_id,
                                acknowledgementId: ack.acknowledgement_number,
                                beneficiaryId: ack.beneficiary_id,
                                beneficiaryName: ack.beneficiary_name,
                                activityName: ack.activity_name,
                                cluster: ack.cluster,
                                gp: ack.gp,
                                village: ack.village,
                                generatedBy: currentUserName
                            }))
                        })
                    }).catch(e => console.warn("Bulk mapping sync notice:", e.message));
                }
                setBulkSelected(new Set());
                setAckSuccessMessage(`Successfully generated ${resp.count || selectedItems.length} acknowledgement records.`);
                setTimeout(() => setAckSuccessMessage(null), 5000);
                setActiveTab("letters");
            }
        } catch (err: any) {
            setError("Bulk generation error: " + err.message);
        }
    };

    const stats = useMemo(() => {
        const normKey = (v: any) => String(v || '').trim().toLowerCase();
        const isCompletedStatus = (st: string) => {
            const s = normKey(st);
            return s === 'completed' || s === 'complete' || s === 'yes' || (s.includes('complete') && !s.includes('not') && !s.includes('in'));
        };

        // Index ODK Activity Status submissions strictly scoped by (Activity + Aadhaar/BenID) and (Activity + HH/FarmerID)
        // Prefer Completed over In Progress if a beneficiary has multiple ODK submissions for the same activity
        const subByActAndId = new Map<string, StatusRecord>();
        const putSub = (key: string, rec: StatusRecord) => {
            const prev = subByActAndId.get(key);
            if (!prev || (!isCompletedStatus(prev.status) && isCompletedStatus(rec.status))) {
                subByActAndId.set(key, rec);
            }
        };

        const filteredOdkSubmissions = data.filter(d => {
            const fy = normFY(d.financialYear || getFinancialYear(d.benefitDate || d.date));
            const matchesFY = selectedFY === 'ALL' || fy === selectedFY || (d.financialYear || '').includes(selectedFY);
            const matchesCluster = selectedCluster === 'ALL' || normKey(d.cluster) === normKey(selectedCluster);
            const matchesActivity = selectedActivity === 'ALL' || normKey(d.activity) === normKey(selectedActivity) || matchActivityName(selectedActivity, d.activity);
            return matchesFY && matchesCluster && matchesActivity;
        });

        data.forEach(d => {
            const actNorm = normKey(d.activity);
            if (!actNorm) return;
            const adh = normKey(d.beneficiaryAdhaar);
            const fId = normKey(d.farmerId);
            const hId = normKey(d.hhId);
            if (adh && adh !== '-') putSub(`adh:${adh}|${actNorm}`, d);
            if (fId && fId !== '-') putSub(`id:${fId}|${actNorm}`, d);
            if (hId && hId !== '-') putSub(`hh:${hId}|${actNorm}`, d);
        });

        const findMatchedStatusForBeneficiary = (b: any, actName: string): StatusRecord | undefined => {
            const actNorm = normKey(actName);
            if (!actNorm) return undefined;
            const adh = normKey(b.beneficiaryAdhaar || b.beneficiaryId);
            const hh = normKey(b.hhId);
            const benId = normKey(b.beneficiaryId);

            // 1. Exact activity + Aadhaar / HH ID match
            if (adh && adh !== '-') {
                const hit = subByActAndId.get(`adh:${adh}|${actNorm}`) || subByActAndId.get(`id:${adh}|${actNorm}`);
                if (hit) return hit;
            }
            if (hh && hh !== '-') {
                const hit = subByActAndId.get(`hh:${hh}|${actNorm}`) || subByActAndId.get(`id:${hh}|${actNorm}`);
                if (hit) return hit;
            }
            if (benId && benId !== '-') {
                const hit = subByActAndId.get(`adh:${benId}|${actNorm}`) || subByActAndId.get(`id:${benId}|${actNorm}`) || subByActAndId.get(`hh:${benId}|${actNorm}`);
                if (hit) return hit;
            }

            // 2. Fallback alias match (e.g. eco-farmpond vs farmpond) still scoped to the same beneficiary ID
            const idTokens = [adh, hh, benId].filter(v => v && v !== '-');
            if (idTokens.length === 0) return undefined;
            let best: StatusRecord | undefined;
            for (const d of data) {
                if (!matchActivityName(actName, d.activity)) continue;
                const dIds = [d.beneficiaryAdhaar, d.farmerId, d.hhId].map(normKey).filter(v => v && v !== '-');
                if (idTokens.some(t => dIds.includes(t))) {
                    if (!best || (!isCompletedStatus(best.status) && isCompletedStatus(d.status))) {
                        best = d;
                    }
                }
            }
            return best;
        };

        const targetBeneficiaries = beneficiaries.length > 0 ? beneficiaries : data.map(d => ({
            beneficiaryId: d.beneficiaryAdhaar !== '-' ? d.beneficiaryAdhaar : d.farmerId,
            beneficiaryAdhaar: d.beneficiaryAdhaar,
            hhId: d.hhId,
            name: d.beneficiaryName,
            activity: d.activity,
            cluster: d.cluster,
            gp: d.gp,
            village: d.village,
            benefitDate: d.benefitDate || d.date
        }));

        const q = searchQuery.trim().toLowerCase();
        const filteredBeneficiaries = targetBeneficiaries.filter(b => {
            const fy = normFY(getFinancialYear(b.benefitDate));
            const matchesFY = selectedFY === 'ALL' || fy === selectedFY || (b.benefitDate || '').includes(selectedFY);
            const matchesCluster = selectedCluster === 'ALL' || normKey(b.cluster) === normKey(selectedCluster);
            const bActivity = b.activity || 'Unassigned';
            const matchesActivity = selectedActivity === 'ALL' || normKey(bActivity) === normKey(selectedActivity) || matchActivityName(selectedActivity, bActivity);
            const matchesSearch = !q ||
                bActivity.toLowerCase().includes(q) ||
                formatActivityLabel(bActivity).toLowerCase().includes(q) ||
                String(b.name || '').toLowerCase().includes(q) ||
                String(b.beneficiaryId || '').toLowerCase().includes(q) ||
                String(b.beneficiaryAdhaar || '').toLowerCase().includes(q) ||
                String(b.hhId || '').toLowerCase().includes(q) ||
                String(b.village || '').toLowerCase().includes(q) ||
                String(b.gp || '').toLowerCase().includes(q) ||
                String(b.cluster || '').toLowerCase().includes(q);
            return matchesFY && matchesCluster && matchesActivity && matchesSearch;
        });

        type DrilldownEntry = {
            name: string;
            beneficiaryId: string;
            hhId: string;
            cluster: string;
            gp: string;
            village: string;
            activity: string;
            displayName: string;
            matchedStatus: 'Completed' | 'In Progress' | 'Not Submitted';
            odkRecord?: StatusRecord;
        };

        type ActivitySummaryRow = {
            activity: string;
            displayName: string;
            total: number;
            completed: number;
            pending: number;
            inProgress: number;
            notSubmitted: number;
            completionPct: number;
            target: number;
            unit: string;
            statusCounts: Record<string, number>;
            records: DrilldownEntry[];
        };

        const fullActivityMap: Record<string, ActivitySummaryRow> = {};
        const clusterMap: Record<string, {
            cluster: string;
            completed: number;
            pending: number;
            inProgress: number;
            notSubmitted: number;
            total: number;
            completionPct: number;
        }> = {};
        const allMatchedRecords: DrilldownEntry[] = [];

        const matchesSelectedStatus = (st: 'Completed' | 'In Progress' | 'Not Submitted'): boolean => {
            if (selectedStatus === 'ALL') return true;
            if (selectedStatus === 'Completed') return st === 'Completed';
            if (selectedStatus === 'Pending') return st !== 'Completed';
            if (selectedStatus === 'In Progress') return st === 'In Progress';
            if (selectedStatus === 'Not Submitted') return st === 'Not Submitted';
            return true;
        };

        filteredBeneficiaries.forEach(b => {
            const actCode = String(b.activity || 'Unassigned').trim();
            const mapKey = Object.keys(fullActivityMap).find(k => normKey(k) === normKey(actCode)) || actCode;

            const matchedSub = findMatchedStatusForBeneficiary(b, mapKey);
            let matchedStatus: 'Completed' | 'In Progress' | 'Not Submitted' = 'Not Submitted';
            if (matchedSub) {
                matchedStatus = isCompletedStatus(matchedSub.status) ? 'Completed' : 'In Progress';
            }

            if (!matchesSelectedStatus(matchedStatus)) return;

            if (!fullActivityMap[mapKey]) {
                const matchedTargetKey = Object.keys(targetByActivityName).find(tName => matchActivityName(tName, mapKey));
                const tInfo = matchedTargetKey ? targetByActivityName[matchedTargetKey] : undefined;
                fullActivityMap[mapKey] = {
                    activity: mapKey,
                    displayName: formatActivityLabel(mapKey),
                    total: 0,
                    completed: 0,
                    pending: 0,
                    inProgress: 0,
                    notSubmitted: 0,
                    completionPct: 0,
                    target: tInfo?.target || 0,
                    unit: tInfo?.unit || '',
                    statusCounts: {},
                    records: []
                };
            }

            const row = fullActivityMap[mapKey];
            row.total += 1;
            if (matchedStatus === 'Completed') {
                row.completed += 1;
            } else if (matchedStatus === 'In Progress') {
                row.inProgress += 1;
                row.pending += 1;
            } else {
                row.notSubmitted += 1;
                row.pending += 1;
            }

            row.statusCounts[matchedStatus] = (row.statusCounts[matchedStatus] || 0) + 1;
            const entry: DrilldownEntry = {
                name: b.name || matchedSub?.beneficiaryName || 'Beneficiary',
                beneficiaryId: b.beneficiaryAdhaar || b.beneficiaryId || '-',
                hhId: b.hhId || matchedSub?.hhId || '-',
                cluster: b.cluster || matchedSub?.cluster || '-',
                gp: b.gp || matchedSub?.gp || '-',
                village: b.village || matchedSub?.village || '-',
                activity: mapKey,
                displayName: row.displayName,
                matchedStatus,
                odkRecord: matchedSub
            };
            row.records.push(entry);
            allMatchedRecords.push(entry);

            const cluster = b.cluster || 'Unknown';
            if (!clusterMap[cluster]) {
                clusterMap[cluster] = { cluster, completed: 0, pending: 0, inProgress: 0, notSubmitted: 0, total: 0, completionPct: 0 };
            }
            clusterMap[cluster].total += 1;
            if (matchedStatus === 'Completed') {
                clusterMap[cluster].completed += 1;
            } else if (matchedStatus === 'In Progress') {
                clusterMap[cluster].inProgress += 1;
                clusterMap[cluster].pending += 1;
            } else {
                clusterMap[cluster].notSubmitted += 1;
                clusterMap[cluster].pending += 1;
            }
        });

        const activitySummary = Object.values(fullActivityMap)
            .map(item => ({
                ...item,
                completionPct: item.total > 0 ? Math.round((item.completed / item.total) * 100) : 0
            }))
            .sort((a, b) => b.total - a.total);

        const activityChartData = activitySummary.map(item => ({
            activityCode: item.activity,
            activity: item.displayName.length > 26 ? item.displayName.substring(0, 23) + '...' : item.displayName,
            fullName: item.displayName,
            completed: item.completed,
            pending: item.pending,
            inProgress: item.inProgress,
            notSubmitted: item.notSubmitted,
            completionPct: item.completionPct,
            target: item.target,
            unit: item.unit,
            total: item.total
        }));

        const totalBeneficiaries = allMatchedRecords.length;
        const totalCompleted = activitySummary.reduce((acc, cur) => acc + cur.completed, 0);
        const totalInProgress = activitySummary.reduce((acc, cur) => acc + cur.inProgress, 0);
        const totalNotSubmitted = activitySummary.reduce((acc, cur) => acc + cur.notSubmitted, 0);
        const totalPending = Math.max(0, totalBeneficiaries - totalCompleted);
        const totalTargetSum = Object.values(targetByActivityName).reduce((a, b) => a + b.target, 0);
        const overallProgressPct = totalBeneficiaries > 0 ? Math.round((totalCompleted / totalBeneficiaries) * 100) : 0;

        const clusterChartData = Object.values(clusterMap)
            .map(c => ({
                ...c,
                completionPct: c.total > 0 ? Math.round((c.completed / c.total) * 100) : 0
            }))
            .sort((a, b) => a.cluster.localeCompare(b.cluster));

        return {
            total: totalBeneficiaries,
            completed: totalCompleted,
            pending: totalPending,
            inProgress: totalInProgress,
            notSubmitted: totalNotSubmitted,
            odkSubmissionCount: filteredOdkSubmissions.length,
            totalTargetSum,
            overallProgressPct,
            clusterChartData,
            activityChartData,
            activitySummary,
            allMatchedRecords
        };
    }, [beneficiaries, data, selectedFY, selectedCluster, selectedActivity, selectedStatus, searchQuery, targetByActivityName]);

    const downloadCsvFile = (filename: string, headers: string[], rows: (string | number | null | undefined)[][]) => {
        const escapeCell = (val: string | number | null | undefined) => {
            const s = val === null || val === undefined ? '' : String(val);
            if (s.includes(',') || s.includes('"') || s.includes('\n') || s.includes('\r')) {
                return `"${s.replace(/"/g, '""')}"`;
            }
            return s;
        };
        const csvLines = [
            headers.map(escapeCell).join(','),
            ...rows.map(r => r.map(escapeCell).join(','))
        ];
        const blob = new Blob(['\uFEFF' + csvLines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
    };

    const handleExportActivitySummaryCsv = () => {
        const dateStamp = new Date().toISOString().slice(0, 10);
        const headers = [
            'Activity Code',
            'Activity Name',
            'Total Beneficiaries',
            'Completed',
            'Pending',
            'In Progress',
            'Not Submitted',
            'Completion %'
        ];
        const visibleRows = stats.activitySummary.filter(item => {
            const q = activitySummarySearch.trim().toLowerCase();
            if (!q) return true;
            return item.activity.toLowerCase().includes(q) || item.displayName.toLowerCase().includes(q);
        });
        const rows: (string | number)[][] = visibleRows.map(item => [
            item.activity,
            item.displayName,
            item.total,
            item.completed,
            item.pending,
            item.inProgress,
            item.notSubmitted,
            `${item.completionPct}%`
        ]);
        const sumTotal = visibleRows.reduce((s, r) => s + r.total, 0);
        const sumComp = visibleRows.reduce((s, r) => s + r.completed, 0);
        const sumPend = visibleRows.reduce((s, r) => s + r.pending, 0);
        const sumProg = visibleRows.reduce((s, r) => s + r.inProgress, 0);
        const sumNotSub = visibleRows.reduce((s, r) => s + r.notSubmitted, 0);
        rows.push([
            'TOTAL',
            `All Activities (${visibleRows.length})`,
            sumTotal,
            sumComp,
            sumPend,
            sumProg,
            sumNotSub,
            `${sumTotal > 0 ? Math.round((sumComp / sumTotal) * 100) : 0}%`
        ]);
        downloadCsvFile(`Activity_Status_Summary_${dateStamp}.csv`, headers, rows);
    };

    const handleExportDetailedBeneficiariesCsv = () => {
        const dateStamp = new Date().toISOString().slice(0, 10);
        const headers = [
            'Activity Code',
            'Activity Name',
            'Beneficiary Name',
            'Beneficiary ID / Aadhaar',
            'HH ID',
            'Cluster',
            'GP',
            'Village',
            'Activity Status',
            'ODK Submitter',
            'Benefitted Date',
            'Reason (Not Completed)'
        ];
        const rows = stats.allMatchedRecords.map(r => [
            r.activity,
            r.displayName,
            r.name,
            r.beneficiaryId,
            r.hhId,
            r.cluster,
            r.gp,
            r.village,
            r.matchedStatus,
            r.odkRecord?.submitter || '',
            r.odkRecord?.benefitDate || r.odkRecord?.date || '',
            r.odkRecord?.reason || ''
        ]);
        downloadCsvFile(`Activity_Status_Beneficiaries_${dateStamp}.csv`, headers, rows);
    };

    const hasActiveOverviewFilters =
        selectedFY !== 'ALL' ||
        selectedCluster !== 'ALL' ||
        selectedActivity !== 'ALL' ||
        selectedStatus !== 'ALL' ||
        searchQuery.trim() !== '' ||
        activitySummarySearch.trim() !== '';

    const resetOverviewFilters = () => {
        setSelectedFY('ALL');
        setSelectedCluster('ALL');
        setSelectedActivity('ALL');
        setSelectedStatus('ALL');
        setSearchQuery('');
        setActivitySummarySearch('');
    };

    const renderStatusChartTooltip = ({ active, payload, label }: any) => {
        if (!active || !payload || !payload.length) return null;
        const d = payload[0]?.payload;
        if (!d) return null;
        return (
            <div className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl p-3.5 shadow-lg text-xs space-y-2 min-w-[210px]">
                <div className="font-bold text-gray-900 dark:text-white border-b border-gray-100 dark:border-gray-800 pb-1.5">
                    {d.fullName || d.cluster || label}
                </div>
                <div className="space-y-1 font-mono tabular-nums">
                    <div className="flex items-center justify-between gap-4">
                        <span className="text-gray-500 dark:text-gray-400 font-sans">Total Beneficiaries</span>
                        <span className="font-bold text-gray-900 dark:text-white">{d.total}</span>
                    </div>
                    <div className="flex items-center justify-between gap-4">
                        <span className="text-emerald-600 dark:text-emerald-400 font-sans font-medium">Completed</span>
                        <span className="font-bold text-emerald-600 dark:text-emerald-400">
                            {d.completed} ({d.completionPct}%)
                        </span>
                    </div>
                    <div className="flex items-center justify-between gap-4">
                        <span className="text-amber-600 dark:text-amber-400 font-sans font-medium">Pending</span>
                        <span className="font-bold text-amber-600 dark:text-amber-400">{d.pending}</span>
                    </div>
                    <div className="pt-1 border-t border-gray-100 dark:border-gray-800 text-[11px] text-gray-500 dark:text-gray-400 flex items-center justify-between gap-4">
                        <span>{d.inProgress ?? 0} In Progress</span>
                        <span>{d.notSubmitted ?? 0} Not Submitted</span>
                    </div>
                </div>
            </div>
        );
    };

    if (loading) {
        return (
            <div className="space-y-8 pb-10">
                <div className="flex justify-between items-center">
                    <Skeleton className="h-10 w-64" />
                    <Skeleton className="h-10 w-24" />
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                    {[1, 2, 3].map(i => <Skeleton key={i} className="h-32 rounded-3xl" />)}
                </div>
                <Skeleton className="h-96 rounded-3xl" />
            </div>
        );
    }

    if (!isAdminOrProject) {
        return (
            <div className="max-w-4xl mx-auto py-20 text-center space-y-6">
                <div className="w-20 h-20 bg-rose-100 text-rose-600 rounded-full flex items-center justify-center mx-auto">
                    <AlertCircle className="w-10 h-10" />
                </div>
                <h1 className="text-3xl font-black text-gray-900 dark:text-white uppercase tracking-tight">Access Restricted</h1>
                <p className="text-gray-500 font-medium">The Activity Status section is restricted to 'Admin', 'Project', and 'DA' roles only.</p>
                {onBack && (
                    <button
                        onClick={onBack}
                        className="px-6 py-3 bg-indigo-600 text-white font-bold rounded-2xl hover:bg-indigo-700 transition-all shadow-lg"
                    >
                        Back to Dashboards
                    </button>
                )}
            </div>
        );
    }

    return (
        <div className="space-y-8 pb-16">
            {onBack && (
                <button 
                    onClick={onBack}
                    className="flex items-center gap-2 text-xs font-black text-gray-400 uppercase tracking-widest hover:text-indigo-600 transition-colors group mb-4"
                >
                    <ArrowLeft className="w-4 h-4 group-hover:-translate-x-1 transition-transform" />
                    Back to Dashboards
                </button>
            )}

            {/* Header */}
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
                <div className="space-y-2">
                    <div className="flex items-center gap-2">
                        <div className="w-8 h-1 bg-indigo-600 rounded-full" />
                        <span className="text-[10px] font-black uppercase text-indigo-600 tracking-[0.2em]">Live ODK & House Hold Id / Beneficiary Id Linked Monitoring</span>
                    </div>
                    <h1 className="text-4xl font-black text-gray-900 dark:text-white uppercase tracking-tight">Activity-Wise Beneficiary & Status Dashboard</h1>
                    <p className="text-gray-500 dark:text-gray-400 text-sm font-medium max-w-xl">
                        Real-time activity-wise tracking linked via Beneficiary ID & Aadhaar, categorized into total registered beneficiaries, status progress, cluster distribution, and photo evidence.
                    </p>
                </div>

                <div className="flex items-center gap-3">
                    <button 
                        onClick={fetchData}
                        className="p-3 rounded-2xl bg-white dark:bg-gray-800 text-gray-400 hover:text-indigo-600 shadow-sm border border-gray-100 dark:border-gray-700 transition-all flex items-center gap-2 text-xs font-bold uppercase tracking-wider px-5"
                    >
                        <RefreshCw size={16} />
                        Refresh Data
                    </button>
                    <button 
                        onClick={() => setDebugMode(!debugMode)}
                        className={`p-3 rounded-2xl transition-all shadow-sm border ${debugMode ? 'bg-indigo-600 text-white border-indigo-500' : 'bg-white dark:bg-gray-800 text-gray-400 border-gray-100 dark:border-gray-700'}`}
                        title="Diagnostic Console"
                    >
                        <AlertCircle size={18} />
                    </button>
                </div>
            </div>

            {/* Diagnostic Console */}
            {debugMode && (
                <div className="bg-indigo-900/10 dark:bg-indigo-950/30 p-6 rounded-3xl border border-indigo-200 dark:border-indigo-800 space-y-4">
                    <div className="flex items-center justify-between">
                        <h3 className="text-xs font-black text-indigo-600 uppercase tracking-widest flex items-center gap-2">
                            <AlertCircle size={14} />
                            Status Form & Beneficiary ID/Aadhaar Linked Diagnostic Console ({data.length} Submissions Loaded)
                        </h3>
                        <button onClick={() => setDebugMode(false)} className="text-[9px] font-black uppercase text-rose-500 hover:underline">Close Console</button>
                    </div>
                    {rawSample && (
                        <pre className="p-4 bg-gray-950 rounded-2xl text-[9px] text-emerald-500 overflow-x-auto font-mono max-h-48">
                            {JSON.stringify(rawSample, null, 2)}
                        </pre>
                    )}
                </div>
            )}

            {ackSuccessMessage && (
                <div className="bg-emerald-50 dark:bg-emerald-900/20 border border-emerald-200 dark:border-emerald-800 p-4 rounded-2xl flex items-center justify-between gap-4 text-emerald-700 dark:text-emerald-300">
                    <div className="flex items-center gap-3">
                        <CheckCircle2 size={20} />
                        <p className="text-xs font-bold">{ackSuccessMessage}</p>
                    </div>
                    <button onClick={() => setAckSuccessMessage(null)} className="text-emerald-600 hover:text-emerald-800"><X size={16} /></button>
                </div>
            )}

            {error && (
                <div className="bg-rose-50 dark:bg-rose-900/20 border border-rose-100 dark:border-rose-800 p-8 rounded-3xl flex items-center gap-4 text-rose-600">
                    <AlertCircle size={24} />
                    <div className="flex-1">
                        <p className="text-xs font-black uppercase tracking-widest">Error Loading Status Data</p>
                        <p className="text-sm font-bold">{error}</p>
                    </div>
                    <button onClick={fetchData} className="px-6 py-3 bg-rose-600 text-white rounded-xl text-[10px] font-black uppercase tracking-widest">Retry</button>
                </div>
            )}

            
            {/* Primary Tab Navigation */}
            <div className="flex items-center gap-3 border-b border-gray-200 dark:border-gray-800 pb-4 overflow-x-auto">
                <button
                    onClick={() => setActiveTab("overview")}
                    className={`px-6 py-3 rounded-2xl text-xs font-black uppercase tracking-wider transition-all whitespace-nowrap ${activeTab === "overview" ? "bg-indigo-600 text-white shadow-md shadow-indigo-500/20" : "bg-white dark:bg-gray-800 text-gray-600 dark:text-gray-400 hover:bg-gray-50"}`}
                >
                    Activity Overview & Summary
                </button>
                <button
                    onClick={() => setActiveTab("eligible")}
                    className={`px-6 py-3 rounded-2xl text-xs font-black uppercase tracking-wider transition-all whitespace-nowrap flex items-center gap-2 ${activeTab === "eligible" ? "bg-indigo-600 text-white shadow-md shadow-indigo-500/20" : "bg-white dark:bg-gray-800 text-gray-600 dark:text-gray-400 hover:bg-gray-50"}`}
                >
                    <span>Eligible Beneficiaries</span>
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] bg-emerald-100 dark:bg-emerald-900/60 text-emerald-800 dark:text-emerald-300 font-bold">
                        {eligibleBeneficiaries.length}
                    </span>
                </button>
                <button
                    onClick={() => setActiveTab("letters")}
                    className={`px-6 py-3 rounded-2xl text-xs font-black uppercase tracking-wider transition-all whitespace-nowrap ${activeTab === "letters" ? "bg-indigo-600 text-white shadow-md shadow-indigo-500/20" : "bg-white dark:bg-gray-800 text-gray-600 dark:text-gray-400 hover:bg-gray-50"}`}
                >
                    Generated Acknowledgements
                </button>
            </div>

            {/* TAB 2: ELIGIBLE BENEFICIARIES VIEW */}
            {activeTab === "eligible" && (
                <div className="bg-white dark:bg-gray-800 p-8 rounded-3xl shadow-sm border border-gray-100 dark:border-gray-700 space-y-6">
                    <div className="flex flex-col lg:flex-row items-center justify-between gap-4">
                        <div>
                            <h3 className="text-lg font-black text-gray-900 dark:text-white uppercase tracking-tight">
                                Eligible Beneficiaries for Acknowledgement
                            </h3>
                            <p className="text-xs text-gray-500 font-medium">
                                Verified completed activities from ODK Central and Beneficiary Registration
                            </p>
                        </div>
                        <div className="flex items-center gap-3 flex-wrap w-full lg:w-auto">
                            <div className="relative w-64">
                                <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                                <input
                                    type="text"
                                    placeholder="Search name, Ben ID, village..."
                                    value={searchQuery}
                                    onChange={(e) => setSearchQuery(e.target.value)}
                                    className="w-full pl-12 pr-4 py-2 bg-gray-50 dark:bg-gray-900/50 border-none rounded-xl text-xs font-bold focus:ring-2 focus:ring-indigo-500 outline-none"
                                />
                            </div>
                            <select
                                value={selectedActivity}
                                onChange={(e) => setSelectedActivity(e.target.value)}
                                className="bg-gray-50 dark:bg-gray-900 px-3 py-2 rounded-xl text-xs font-bold border-none"
                            >
                                {activitiesList.map(a => <option key={a} value={a}>{a}</option>)}
                            </select>
                            {bulkSelected.size > 0 && (
                                <div className="flex items-center gap-2 flex-wrap">
                                    <button
                                        onClick={handleBulkGenerateSelected}
                                        className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold uppercase transition-all shadow-md flex items-center gap-1.5"
                                        title="Generate acknowledgement records"
                                    >
                                        <FileText size={13} /> Generate Selected ({bulkSelected.size})
                                    </button>
                                    <button
                                        onClick={() => {
                                            const selectedItems = eligibleBeneficiaries
                                                .filter(b => bulkSelected.has(b.id || b.farmerId))
                                                .map(b => ({
                                                    acknowledgement_number: `P1198-BHM-2026-${Math.abs(String(b.farmerId || b.hhId || '0').split('').reduce((a,c)=>((a<<5)-a)+c.charCodeAt(0),0)).toString().substring(0,6)}`,
                                                    beneficiary_name: b.beneficiaryName,
                                                    beneficiary_id: b.farmerId || b.hhId,
                                                    farmerId: b.farmerId,
                                                    hhId: b.hhId,
                                                    village: b.village,
                                                    gp: b.gp,
                                                    cluster: b.cluster,
                                                    activity_name: b.activity,
                                                    created_at: b.benefitDate || new Date().toISOString()
                                                }));
                                            handleBatchDownload(selectedItems, 'combined');
                                        }}
                                        className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold uppercase transition-all shadow-md flex items-center gap-1.5"
                                        title="Download all selected letters in one multi-page PDF"
                                    >
                                        <Download size={13} /> Combined PDF ({bulkSelected.size})
                                    </button>
                                    <button
                                        onClick={() => {
                                            const selectedItems = eligibleBeneficiaries
                                                .filter(b => bulkSelected.has(b.id || b.farmerId))
                                                .map(b => ({
                                                    acknowledgement_number: `P1198-BHM-2026-${Math.abs(String(b.farmerId || b.hhId || '0').split('').reduce((a,c)=>((a<<5)-a)+c.charCodeAt(0),0)).toString().substring(0,6)}`,
                                                    beneficiary_name: b.beneficiaryName,
                                                    beneficiary_id: b.farmerId || b.hhId,
                                                    farmerId: b.farmerId,
                                                    hhId: b.hhId,
                                                    village: b.village,
                                                    gp: b.gp,
                                                    cluster: b.cluster,
                                                    activity_name: b.activity,
                                                    created_at: b.benefitDate || new Date().toISOString()
                                                }));
                                            handleBatchDownload(selectedItems, 'zip');
                                        }}
                                        className="px-3.5 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-xl text-xs font-bold uppercase transition-all shadow-md flex items-center gap-1.5"
                                        title="Download all selected letters as individual PDFs in a ZIP archive"
                                    >
                                        <Archive size={13} /> ZIP ({bulkSelected.size})
                                    </button>
                                    <button
                                        onClick={() => {
                                            const selectedItems = eligibleBeneficiaries
                                                .filter(b => bulkSelected.has(b.id || b.farmerId))
                                                .map(b => ({
                                                    acknowledgement_number: `P1198-BHM-2026-${Math.abs(String(b.farmerId || b.hhId || '0').split('').reduce((a,c)=>((a<<5)-a)+c.charCodeAt(0),0)).toString().substring(0,6)}`,
                                                    beneficiary_name: b.beneficiaryName,
                                                    beneficiary_id: b.farmerId || b.hhId,
                                                    farmerId: b.farmerId,
                                                    hhId: b.hhId,
                                                    village: b.village,
                                                    gp: b.gp,
                                                    cluster: b.cluster,
                                                    activity_name: b.activity,
                                                    created_at: b.benefitDate || new Date().toISOString()
                                                }));
                                            handleBatchDownload(selectedItems, 'print');
                                        }}
                                        className="px-3.5 py-2 bg-gray-100 hover:bg-gray-200 dark:bg-gray-700 text-gray-800 dark:text-white rounded-xl text-xs font-bold uppercase transition-all flex items-center gap-1.5"
                                        title="Print all selected letters"
                                    >
                                        <Printer size={13} /> Print ({bulkSelected.size})
                                    </button>
                                    <button
                                        onClick={() => setBulkSelected(new Set())}
                                        className="px-3 py-2 text-xs font-bold text-gray-400 hover:text-red-500 uppercase transition-colors"
                                    >
                                        Clear
                                    </button>
                                </div>
                            )}
                        </div>
                    </div>

                    <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse">
                            <thead>
                                <tr className="border-b border-gray-100 dark:border-gray-700 text-[10px] font-black uppercase text-gray-400 tracking-wider">
                                    <th className="py-4 px-4 w-10">
                                        <input
                                            type="checkbox"
                                            onChange={(e) => {
                                                if (e.target.checked) {
                                                    setBulkSelected(new Set(eligibleBeneficiaries.map(b => b.id || b.farmerId)));
                                                } else {
                                                    setBulkSelected(new Set());
                                                }
                                            }}
                                            checked={bulkSelected.size === eligibleBeneficiaries.length && eligibleBeneficiaries.length > 0}
                                            className="rounded border-gray-300"
                                        />
                                    </th>
                                    <th className="py-4 px-6">Beneficiary Name</th>
                                    <th className="py-4 px-6">Beneficiary ID</th>
                                    <th className="py-4 px-6">Activity</th>
                                    <th className="py-4 px-6">Village / GP</th>
                                    <th className="py-4 px-6">Completion Status</th>
                                    <th className="py-4 px-6 text-right">Actions</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-50 dark:divide-gray-800 text-xs font-medium">
                                {eligibleBeneficiaries.length === 0 ? (
                                    <tr>
                                        <td colSpan={7} className="py-8 text-center text-gray-400 font-bold">
                                            No completed eligible beneficiaries match the selected filters.
                                        </td>
                                    </tr>
                                ) : (
                                    eligibleBeneficiaries.map(item => {
                                        const key = item.id || item.farmerId;
                                        const isChecked = bulkSelected.has(key);
                                        return (
                                            <tr key={key} className="hover:bg-gray-50/50 dark:hover:bg-gray-900/30 transition-colors">
                                                <td className="py-4 px-4">
                                                    <input
                                                        type="checkbox"
                                                        checked={isChecked}
                                                        onChange={() => {
                                                            const next = new Set(bulkSelected);
                                                            if (next.has(key)) next.delete(key);
                                                            else next.add(key);
                                                            setBulkSelected(next);
                                                        }}
                                                        className="rounded border-gray-300"
                                                    />
                                                </td>
                                                <td className="py-4 px-6 font-bold text-gray-900 dark:text-white">{item.beneficiaryName || "Beneficiary"}</td>
                                                <td className="py-4 px-6 font-mono text-gray-500">{item.farmerId || item.hhId}</td>
                                                <td className="py-4 px-6">
                                                    <span className="px-2.5 py-1 bg-indigo-50 dark:bg-indigo-900/40 text-indigo-600 rounded-lg text-[10px] font-black uppercase">
                                                        {item.activity}
                                                    </span>
                                                </td>
                                                <td className="py-4 px-6 text-gray-500">{item.village} ({item.gp})</td>
                                                <td className="py-4 px-6">
                                                    <span className="text-emerald-600 font-bold flex items-center gap-1.5">
                                                        <CheckCircle2 size={14} /> Completed
                                                    </span>
                                                </td>
                                                <td className="py-4 px-6 text-right">
                                                    <div className="flex items-center justify-end gap-2">
                                                        <button
                                                            onClick={() => openAckLetter(item)}
                                                            className="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold uppercase transition-colors flex items-center gap-1.5 shadow-sm"
                                                        >
                                                            <Printer size={13} /> Generate Letter
                                                        </button>
                                                        <button
                                                            onClick={() => downloadAckLetterDirect(item)}
                                                            className="px-3 py-2 bg-indigo-50 hover:bg-indigo-600 hover:text-white text-indigo-600 rounded-xl text-xs font-bold uppercase transition-colors flex items-center gap-1.5 shadow-sm"
                                                            title="Direct Download Official PDF"
                                                        >
                                                            <Download size={13} /> Download PDF
                                                        </button>
                                                    </div>
                                                </td>
                                            </tr>
                                        );
                                    })
                                )}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}

            {/* OVERVIEW CONTENT */}
            {activeTab === "overview" && (
                <>
                    {/* Top Filter & Export Bar */}
                    <div className="bg-white dark:bg-gray-800 p-4 rounded-2xl border border-gray-200 dark:border-gray-700 space-y-3">
                        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
                            <div className="flex flex-wrap items-center gap-2.5 flex-1">
                                <div className="relative w-full sm:w-64">
                                    <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                                    <input
                                        type="text"
                                        placeholder="Search activity, name, ID, village..."
                                        value={searchQuery}
                                        onChange={(e) => setSearchQuery(e.target.value)}
                                        className="w-full pl-10 pr-3 py-2 bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl text-xs font-medium text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                                    />
                                </div>

                                <div className="flex items-center gap-1.5">
                                    <label className="text-xs font-medium text-gray-500 dark:text-gray-400 whitespace-nowrap">FY</label>
                                    <select
                                        value={selectedFY}
                                        onChange={(e) => setSelectedFY(e.target.value)}
                                        className="bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 px-3 py-2 rounded-xl text-xs font-semibold text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                                    >
                                        {financialYearsList.map(fy => <option key={fy} value={fy}>{fy === 'ALL' ? 'All Years' : fy}</option>)}
                                    </select>
                                </div>

                                <div className="flex items-center gap-1.5">
                                    <label className="text-xs font-medium text-gray-500 dark:text-gray-400 whitespace-nowrap">Cluster</label>
                                    <select
                                        value={selectedCluster}
                                        onChange={(e) => setSelectedCluster(e.target.value)}
                                        className="bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 px-3 py-2 rounded-xl text-xs font-semibold text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                                    >
                                        {clustersList.map(c => <option key={c} value={c}>{c === 'ALL' ? 'All Clusters' : c}</option>)}
                                    </select>
                                </div>

                                <div className="flex items-center gap-1.5">
                                    <label className="text-xs font-medium text-gray-500 dark:text-gray-400 whitespace-nowrap">Activity</label>
                                    <select
                                        value={selectedActivity}
                                        onChange={(e) => setSelectedActivity(e.target.value)}
                                        className="bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 px-3 py-2 rounded-xl text-xs font-semibold text-gray-900 dark:text-white max-w-[180px] truncate focus:outline-none focus:ring-2 focus:ring-indigo-500"
                                    >
                                        {activitiesList.map(a => (
                                            <option key={a} value={a}>
                                                {a === 'ALL' ? 'All Activities' : formatActivityLabel(a)}
                                            </option>
                                        ))}
                                    </select>
                                </div>

                                <div className="flex items-center gap-1.5">
                                    <label className="text-xs font-medium text-gray-500 dark:text-gray-400 whitespace-nowrap">Status</label>
                                    <select
                                        value={selectedStatus}
                                        onChange={(e) => setSelectedStatus(e.target.value)}
                                        className="bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 px-3 py-2 rounded-xl text-xs font-semibold text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                                    >
                                        {statusesList.map(s => <option key={s} value={s}>{s === 'ALL' ? 'All Statuses' : s}</option>)}
                                    </select>
                                </div>

                                {hasActiveOverviewFilters && (
                                    <button
                                        type="button"
                                        onClick={resetOverviewFilters}
                                        className="px-3 py-2 rounded-xl text-xs font-semibold text-gray-600 dark:text-gray-300 hover:text-gray-900 dark:hover:text-white bg-gray-100 dark:bg-gray-700/70 hover:bg-gray-200 dark:hover:bg-gray-700 transition-colors flex items-center gap-1.5 whitespace-nowrap"
                                    >
                                        <RotateCcw className="w-3.5 h-3.5" />
                                        Reset
                                    </button>
                                )}
                            </div>

                            <div className="flex items-center gap-2 shrink-0 pt-2 xl:pt-0 border-t xl:border-t-0 border-gray-100 dark:border-gray-700">
                                <button
                                    type="button"
                                    onClick={handleExportActivitySummaryCsv}
                                    disabled={stats.activitySummary.length === 0}
                                    className="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white rounded-xl text-xs font-semibold transition-colors flex items-center gap-1.5 whitespace-nowrap"
                                    title="Download Activity-Wise Summary counts as CSV"
                                >
                                    <FileSpreadsheet className="w-3.5 h-3.5" />
                                    Export Summary CSV
                                </button>
                                <button
                                    type="button"
                                    onClick={handleExportDetailedBeneficiariesCsv}
                                    disabled={stats.allMatchedRecords.length === 0}
                                    className="px-3.5 py-2 bg-white dark:bg-gray-900 hover:bg-gray-50 dark:hover:bg-gray-700/60 disabled:opacity-50 text-gray-700 dark:text-gray-200 border border-gray-200 dark:border-gray-700 rounded-xl text-xs font-semibold transition-colors flex items-center gap-1.5 whitespace-nowrap"
                                    title="Download full beneficiary-level Activity Status list as CSV"
                                >
                                    <Download className="w-3.5 h-3.5" />
                                    Export Detailed CSV
                                </button>
                            </div>
                        </div>

                        <div className="flex items-center gap-2 text-xs text-gray-500 dark:text-gray-400">
                            <Filter className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 shrink-0" />
                            <span>
                                Active filters: {selectedFY === 'ALL' ? 'All Years' : selectedFY} · {selectedCluster === 'ALL' ? 'All Clusters' : selectedCluster} · {selectedActivity === 'ALL' ? 'All Activities' : formatActivityLabel(selectedActivity)} · {selectedStatus === 'ALL' ? 'All Statuses' : selectedStatus}
                            </span>
                        </div>
                    </div>

                    {/* KPI Cards */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                        <div className="bg-white dark:bg-gray-800 p-6 rounded-2xl border border-gray-200 dark:border-gray-700 flex items-center gap-5">
                            <div className="p-3.5 bg-indigo-50 dark:bg-indigo-900/30 rounded-xl text-indigo-600 dark:text-indigo-400">
                                <Users className="w-6 h-6" />
                            </div>
                            <div className="min-w-0">
                                <p className="text-xs font-semibold text-gray-500 dark:text-gray-400">Total Beneficiaries</p>
                                <h3 className="text-3xl font-bold text-gray-900 dark:text-white font-mono tabular-nums mt-0.5">{stats.total}</h3>
                                <p className="text-[11px] text-gray-500 dark:text-gray-400 mt-0.5 truncate">Across {stats.activitySummary.length} activities</p>
                            </div>
                        </div>

                        <div className="bg-white dark:bg-gray-800 p-6 rounded-2xl border border-gray-200 dark:border-gray-700 flex items-center gap-5">
                            <div className="p-3.5 bg-emerald-50 dark:bg-emerald-900/30 rounded-xl text-emerald-600 dark:text-emerald-400">
                                <CheckCircle2 className="w-6 h-6" />
                            </div>
                            <div className="min-w-0">
                                <p className="text-xs font-semibold text-gray-500 dark:text-gray-400">Completed</p>
                                <div className="flex items-baseline gap-2 mt-0.5">
                                    <h3 className="text-3xl font-bold text-emerald-600 dark:text-emerald-400 font-mono tabular-nums">{stats.completed}</h3>
                                    <span className="text-xs font-mono tabular-nums font-semibold text-emerald-700 dark:text-emerald-300">
                                        {stats.overallProgressPct}%
                                    </span>
                                </div>
                                <p className="text-[11px] text-gray-500 dark:text-gray-400 mt-0.5 truncate">Matched from Activity Status</p>
                            </div>
                        </div>

                        <div className="bg-white dark:bg-gray-800 p-6 rounded-2xl border border-gray-200 dark:border-gray-700 flex items-center gap-5">
                            <div className="p-3.5 bg-amber-50 dark:bg-amber-900/30 rounded-xl text-amber-600 dark:text-amber-400">
                                <Calendar className="w-6 h-6" />
                            </div>
                            <div className="min-w-0">
                                <p className="text-xs font-semibold text-gray-500 dark:text-gray-400">Pending</p>
                                <h3 className="text-3xl font-bold text-amber-600 dark:text-amber-400 font-mono tabular-nums mt-0.5">{stats.pending}</h3>
                                <p className="text-[11px] text-gray-500 dark:text-gray-400 mt-0.5 font-mono tabular-nums truncate">
                                    {stats.inProgress} In Progress · {stats.notSubmitted} Not Submitted
                                </p>
                            </div>
                        </div>

                        <div className="bg-white dark:bg-gray-800 p-6 rounded-2xl border border-gray-200 dark:border-gray-700 flex items-center gap-5">
                            <div className="p-3.5 bg-slate-100 dark:bg-slate-800 rounded-xl text-slate-700 dark:text-slate-300">
                                <Activity className="w-6 h-6" />
                            </div>
                            <div className="min-w-0">
                                <p className="text-xs font-semibold text-gray-500 dark:text-gray-400">ODK Status Submissions</p>
                                <h3 className="text-3xl font-bold text-gray-900 dark:text-white font-mono tabular-nums mt-0.5">{stats.odkSubmissionCount}</h3>
                                <p className="text-[11px] text-gray-500 dark:text-gray-400 mt-0.5 truncate">Live submissions loaded</p>
                            </div>
                        </div>
                    </div>

                    {/* Bar Charts: Activity-Wise & Cluster-Wise Beneficiary Status */}
                    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
                        <div className="xl:col-span-7 bg-white dark:bg-gray-800 p-6 rounded-2xl border border-gray-200 dark:border-gray-700 space-y-4">
                            <div>
                                <h3 className="text-lg font-bold text-gray-900 dark:text-white tracking-tight">
                                    Activity-Wise Completed vs Pending Beneficiaries
                                </h3>
                                <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                                    Stacked total equals registered beneficiaries from Beneficiary Data · Click any bar to view its beneficiary list
                                </p>
                            </div>
                            {stats.activityChartData.length === 0 ? (
                                <div className="h-72 flex items-center justify-center text-sm text-gray-500 dark:text-gray-400">
                                    No activity records match the active filters.
                                </div>
                            ) : (
                                <div
                                    className="w-full"
                                    style={{ height: `${Math.max(360, stats.activityChartData.length * 40)}px` }}
                                >
                                    <ResponsiveContainer width="100%" height="100%">
                                        <BarChart
                                            data={stats.activityChartData}
                                            layout="vertical"
                                            margin={{ top: 8, right: 24, left: 8, bottom: 8 }}
                                        >
                                            <CartesianGrid strokeDasharray="3 3" opacity={0.18} horizontal={false} />
                                            <XAxis type="number" tick={{ fontSize: 11 }} allowDecimals={false} />
                                            <YAxis
                                                dataKey="activity"
                                                type="category"
                                                width={165}
                                                tick={{ fontSize: 11 }}
                                            />
                                            <Tooltip content={renderStatusChartTooltip} cursor={{ fill: 'rgba(99, 102, 241, 0.08)' }} />
                                            <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }} />
                                            <Bar
                                                dataKey="completed"
                                                name="Completed"
                                                stackId="status"
                                                fill="#10B981"
                                                barSize={22}
                                                className="cursor-pointer"
                                                onClick={(barData: any) => {
                                                    if (barData?.activityCode) {
                                                        setSelectedActivityDrilldown(barData.activityCode);
                                                        setDrilldownStatusFilter('COMPLETED');
                                                        setDrilldownSearch('');
                                                    }
                                                }}
                                            />
                                            <Bar
                                                dataKey="pending"
                                                name="Pending"
                                                stackId="status"
                                                fill="#F59E0B"
                                                radius={[0, 6, 6, 0]}
                                                barSize={22}
                                                className="cursor-pointer"
                                                onClick={(barData: any) => {
                                                    if (barData?.activityCode) {
                                                        setSelectedActivityDrilldown(barData.activityCode);
                                                        setDrilldownStatusFilter('PENDING');
                                                        setDrilldownSearch('');
                                                    }
                                                }}
                                            />
                                        </BarChart>
                                    </ResponsiveContainer>
                                </div>
                            )}
                        </div>

                        <div className="xl:col-span-5 bg-white dark:bg-gray-800 p-6 rounded-2xl border border-gray-200 dark:border-gray-700 space-y-4 flex flex-col">
                            <div>
                                <h3 className="text-lg font-bold text-gray-900 dark:text-white tracking-tight">
                                    Cluster-Wise Status Distribution
                                </h3>
                                <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                                    Completed vs Pending beneficiaries by Cluster (Total = Completed + Pending)
                                </p>
                            </div>
                            {stats.clusterChartData.length === 0 ? (
                                <div className="flex-1 min-h-[320px] flex items-center justify-center text-sm text-gray-500 dark:text-gray-400">
                                    No cluster records match the active filters.
                                </div>
                            ) : (
                                <div className="flex-1 min-h-[360px] w-full">
                                    <ResponsiveContainer width="100%" height="100%">
                                        <BarChart
                                            data={stats.clusterChartData}
                                            margin={{ top: 8, right: 16, left: 0, bottom: 8 }}
                                        >
                                            <CartesianGrid strokeDasharray="3 3" opacity={0.18} vertical={false} />
                                            <XAxis dataKey="cluster" tick={{ fontSize: 11 }} />
                                            <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />
                                            <Tooltip content={renderStatusChartTooltip} cursor={{ fill: 'rgba(99, 102, 241, 0.08)' }} />
                                            <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }} />
                                            <Bar
                                                dataKey="completed"
                                                name="Completed"
                                                stackId="clusterStatus"
                                                fill="#10B981"
                                                barSize={36}
                                            />
                                            <Bar
                                                dataKey="pending"
                                                name="Pending"
                                                stackId="clusterStatus"
                                                fill="#F59E0B"
                                                radius={[6, 6, 0, 0]}
                                                barSize={36}
                                            />
                                        </BarChart>
                                    </ResponsiveContainer>
                                </div>
                            )}
                        </div>
                    </div>

                    {/* Activity-Wise Beneficiary Data vs Activity Status Summary Table */}
                    <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700 overflow-hidden">
                        <div className="p-6 border-b border-gray-200 dark:border-gray-700 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                            <div>
                                <h3 className="text-lg font-bold text-gray-900 dark:text-white tracking-tight">
                                    Activity-Wise Beneficiary &amp; Status Summary
                                </h3>
                                <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                                    Registered beneficiaries from Beneficiary Data matched against ODK Activity Status by Beneficiary ID / HH ID &amp; Activity ({selectedFY === 'ALL' ? 'All Years' : selectedFY})
                                </p>
                            </div>
                            <div className="flex items-center gap-2.5 w-full sm:w-auto">
                                <div className="relative flex-1 sm:w-56">
                                    <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                                    <input
                                        type="text"
                                        value={activitySummarySearch}
                                        onChange={(e) => setActivitySummarySearch(e.target.value)}
                                        placeholder="Filter table activity..."
                                        className="w-full pl-10 pr-3 py-2 bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl text-xs text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                                    />
                                </div>
                                <button
                                    type="button"
                                    onClick={handleExportActivitySummaryCsv}
                                    disabled={stats.activitySummary.length === 0}
                                    className="px-3.5 py-2 bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-gray-600 disabled:opacity-50 text-gray-800 dark:text-white rounded-xl text-xs font-semibold transition-colors flex items-center gap-1.5 whitespace-nowrap"
                                >
                                    <Download className="w-3.5 h-3.5" />
                                    Export CSV
                                </button>
                            </div>
                        </div>

                        <div className="overflow-x-auto">
                            <table className="w-full text-left border-collapse">
                                <thead>
                                    <tr className="border-b border-gray-200 dark:border-gray-700 bg-gray-50/70 dark:bg-gray-900/50 text-xs font-semibold text-gray-600 dark:text-gray-300">
                                        <th className="py-3.5 px-6">Activity</th>
                                        <th className="py-3.5 px-4 text-right">Total Beneficiaries</th>
                                        <th className="py-3.5 px-4 text-right">Completed</th>
                                        <th className="py-3.5 px-4 text-right">Pending</th>
                                        <th className="py-3.5 px-4 text-right hidden md:table-cell">Pending Breakdown</th>
                                        <th className="py-3.5 px-5 w-44">Completion</th>
                                        <th className="py-3.5 px-6 text-right">Details</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-gray-100 dark:divide-gray-700/70 text-sm">
                                    {stats.activitySummary
                                        .filter(item => {
                                            const q = activitySummarySearch.trim().toLowerCase();
                                            if (!q) return true;
                                            return item.activity.toLowerCase().includes(q) || item.displayName.toLowerCase().includes(q);
                                        })
                                        .map((item) => (
                                            <tr
                                                key={item.activity}
                                                className="hover:bg-gray-50/80 dark:hover:bg-gray-900/40 transition-colors"
                                            >
                                                <td className="py-3.5 px-6">
                                                    <div className="font-semibold text-gray-900 dark:text-white">{item.displayName}</div>
                                                    {item.displayName !== item.activity && (
                                                        <div className="text-xs text-gray-500 dark:text-gray-400 font-mono">{item.activity}</div>
                                                    )}
                                                </td>
                                                <td className="py-3.5 px-4 text-right font-mono tabular-nums font-bold text-gray-900 dark:text-white">
                                                    {item.total}
                                                </td>
                                                <td className="py-3.5 px-4 text-right">
                                                    <button
                                                        type="button"
                                                        onClick={() => {
                                                            setSelectedActivityDrilldown(item.activity);
                                                            setDrilldownStatusFilter('COMPLETED');
                                                            setDrilldownSearch('');
                                                        }}
                                                        className="font-mono tabular-nums font-bold text-emerald-600 dark:text-emerald-400 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 rounded px-1"
                                                        title={`View ${item.completed} completed beneficiaries`}
                                                    >
                                                        {item.completed}
                                                    </button>
                                                </td>
                                                <td className="py-3.5 px-4 text-right">
                                                    <button
                                                        type="button"
                                                        onClick={() => {
                                                            setSelectedActivityDrilldown(item.activity);
                                                            setDrilldownStatusFilter('PENDING');
                                                            setDrilldownSearch('');
                                                        }}
                                                        className="font-mono tabular-nums font-bold text-amber-600 dark:text-amber-400 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 rounded px-1"
                                                        title={`View ${item.pending} pending beneficiaries`}
                                                    >
                                                        {item.pending}
                                                    </button>
                                                </td>
                                                <td className="py-3.5 px-4 text-right text-xs text-gray-500 dark:text-gray-400 font-mono tabular-nums hidden md:table-cell whitespace-nowrap">
                                                    {item.inProgress} In Progress · {item.notSubmitted} Not Submitted
                                                </td>
                                                <td className="py-3.5 px-5">
                                                    <div className="flex items-center gap-3">
                                                        <div className="flex-1 bg-gray-200 dark:bg-gray-700 h-2 rounded-full overflow-hidden">
                                                            <div
                                                                className={`h-full rounded-full ${item.completionPct >= 100 ? 'bg-emerald-600' : item.completionPct > 0 ? 'bg-indigo-600' : 'bg-gray-300 dark:bg-gray-600'}`}
                                                                style={{ width: `${Math.min(100, item.completionPct)}%` }}
                                                            />
                                                        </div>
                                                        <span className="text-xs font-mono tabular-nums font-semibold text-gray-700 dark:text-gray-300 w-9 text-right">
                                                            {item.completionPct}%
                                                        </span>
                                                    </div>
                                                </td>
                                                <td className="py-3.5 px-6 text-right">
                                                    <button
                                                        type="button"
                                                        onClick={() => {
                                                            setSelectedActivityDrilldown(item.activity);
                                                            setDrilldownStatusFilter('ALL');
                                                            setDrilldownSearch('');
                                                        }}
                                                        className="px-3 py-1.5 text-xs font-semibold text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/60 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 rounded-lg transition-colors whitespace-nowrap"
                                                    >
                                                        View List
                                                    </button>
                                                </td>
                                            </tr>
                                        ))}
                                    {stats.activitySummary.length === 0 && (
                                        <tr>
                                            <td colSpan={7} className="py-10 text-center text-sm text-gray-500 dark:text-gray-400">
                                                No beneficiary activity records match the active filters.
                                            </td>
                                        </tr>
                                    )}
                                </tbody>
                                {stats.activitySummary.length > 0 && (
                                    <tfoot>
                                        <tr className="border-t-2 border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900/60 text-sm font-bold">
                                            <td className="py-3.5 px-6 text-gray-900 dark:text-white">
                                                Total ({stats.activitySummary.length} Activities)
                                            </td>
                                            <td className="py-3.5 px-4 text-right font-mono tabular-nums text-gray-900 dark:text-white">
                                                {stats.total}
                                            </td>
                                            <td className="py-3.5 px-4 text-right font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
                                                {stats.completed}
                                            </td>
                                            <td className="py-3.5 px-4 text-right font-mono tabular-nums text-amber-600 dark:text-amber-400">
                                                {stats.pending}
                                            </td>
                                            <td className="py-3.5 px-4 text-right text-xs font-mono tabular-nums text-gray-600 dark:text-gray-300 hidden md:table-cell whitespace-nowrap">
                                                {stats.inProgress} In Progress · {stats.notSubmitted} Not Submitted
                                            </td>
                                            <td className="py-3.5 px-5">
                                                <div className="flex items-center gap-3">
                                                    <div className="flex-1 bg-gray-200 dark:bg-gray-700 h-2 rounded-full overflow-hidden">
                                                        <div
                                                            className="h-full rounded-full bg-emerald-600"
                                                            style={{ width: `${Math.min(100, stats.overallProgressPct)}%` }}
                                                        />
                                                    </div>
                                                    <span className="text-xs font-mono tabular-nums text-gray-900 dark:text-white w-9 text-right">
                                                        {stats.overallProgressPct}%
                                                    </span>
                                                </div>
                                            </td>
                                            <td className="py-3.5 px-6" />
                                        </tr>
                                    </tfoot>
                                )}
                            </table>
                        </div>
                    </div>
                </>
            )}

            
            {/* TAB 3: GENERATED ACKNOWLEDGEMENTS VIEW */}
            {activeTab === "letters" && (
                <div className="bg-white dark:bg-gray-800 p-8 rounded-3xl shadow-sm border border-gray-100 dark:border-gray-700 space-y-6">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div>
                            <h3 className="text-lg font-black text-gray-900 dark:text-white uppercase tracking-tight">
                                Generated Acknowledgement Records
                            </h3>
                            <p className="text-xs text-gray-500 font-medium">
                                Official Telugu letters generated with Google Docs letterhead
                            </p>
                        </div>
                        <div className="flex items-center gap-2 flex-wrap">
                            {selectedLettersIds.size > 0 ? (
                                <>
                                    <button
                                        onClick={() => {
                                            const selectedItems = eligibleBeneficiaries
                                                .filter(b => selectedLettersIds.has(b.id || b.farmerId))
                                                .map(b => ({
                                                    acknowledgement_number: `P1198-BHM-2026-${Math.abs(String(b.farmerId || b.hhId || '0').split('').reduce((a,c)=>((a<<5)-a)+c.charCodeAt(0),0)).toString().substring(0,6)}`,
                                                    beneficiary_name: b.beneficiaryName,
                                                    beneficiary_id: b.farmerId || b.hhId,
                                                    farmerId: b.farmerId,
                                                    hhId: b.hhId,
                                                    village: b.village,
                                                    gp: b.gp,
                                                    cluster: b.cluster,
                                                    activity_name: b.activity,
                                                    created_at: b.benefitDate || new Date().toISOString()
                                                }));
                                            handleBatchDownload(selectedItems, 'combined');
                                        }}
                                        className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold uppercase transition-all shadow-md flex items-center gap-1.5"
                                        title="Download all selected letters in one multi-page PDF"
                                    >
                                        <Download size={13} /> Combined PDF ({selectedLettersIds.size})
                                    </button>
                                    <button
                                        onClick={() => {
                                            const selectedItems = eligibleBeneficiaries
                                                .filter(b => selectedLettersIds.has(b.id || b.farmerId))
                                                .map(b => ({
                                                    acknowledgement_number: `P1198-BHM-2026-${Math.abs(String(b.farmerId || b.hhId || '0').split('').reduce((a,c)=>((a<<5)-a)+c.charCodeAt(0),0)).toString().substring(0,6)}`,
                                                    beneficiary_name: b.beneficiaryName,
                                                    beneficiary_id: b.farmerId || b.hhId,
                                                    farmerId: b.farmerId,
                                                    hhId: b.hhId,
                                                    village: b.village,
                                                    gp: b.gp,
                                                    cluster: b.cluster,
                                                    activity_name: b.activity,
                                                    created_at: b.benefitDate || new Date().toISOString()
                                                }));
                                            handleBatchDownload(selectedItems, 'zip');
                                        }}
                                        className="px-3.5 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-xl text-xs font-bold uppercase transition-all shadow-md flex items-center gap-1.5"
                                        title="Download all selected letters as individual PDFs in a ZIP archive"
                                    >
                                        <Archive size={13} /> ZIP ({selectedLettersIds.size})
                                    </button>
                                    <button
                                        onClick={() => {
                                            const selectedItems = eligibleBeneficiaries
                                                .filter(b => selectedLettersIds.has(b.id || b.farmerId))
                                                .map(b => ({
                                                    acknowledgement_number: `P1198-BHM-2026-${Math.abs(String(b.farmerId || b.hhId || '0').split('').reduce((a,c)=>((a<<5)-a)+c.charCodeAt(0),0)).toString().substring(0,6)}`,
                                                    beneficiary_name: b.beneficiaryName,
                                                    beneficiary_id: b.farmerId || b.hhId,
                                                    farmerId: b.farmerId,
                                                    hhId: b.hhId,
                                                    village: b.village,
                                                    gp: b.gp,
                                                    cluster: b.cluster,
                                                    activity_name: b.activity,
                                                    created_at: b.benefitDate || new Date().toISOString()
                                                }));
                                            handleBatchDownload(selectedItems, 'print');
                                        }}
                                        className="px-3.5 py-2 bg-gray-100 hover:bg-gray-200 dark:bg-gray-700 text-gray-800 dark:text-white rounded-xl text-xs font-bold uppercase transition-all flex items-center gap-1.5"
                                        title="Print all selected letters"
                                    >
                                        <Printer size={13} /> Print ({selectedLettersIds.size})
                                    </button>
                                    <button
                                        onClick={() => setSelectedLettersIds(new Set())}
                                        className="px-3 py-2 text-xs font-bold text-gray-400 hover:text-red-500 uppercase transition-colors"
                                    >
                                        Clear
                                    </button>
                                </>
                            ) : eligibleBeneficiaries.length > 0 ? (
                                <>
                                    <button
                                        onClick={() => {
                                            const allItems = eligibleBeneficiaries.map(b => ({
                                                acknowledgement_number: `P1198-BHM-2026-${Math.abs(String(b.farmerId || b.hhId || '0').split('').reduce((a,c)=>((a<<5)-a)+c.charCodeAt(0),0)).toString().substring(0,6)}`,
                                                beneficiary_name: b.beneficiaryName,
                                                beneficiary_id: b.farmerId || b.hhId,
                                                farmerId: b.farmerId,
                                                hhId: b.hhId,
                                                village: b.village,
                                                gp: b.gp,
                                                cluster: b.cluster,
                                                activity_name: b.activity,
                                                created_at: b.benefitDate || new Date().toISOString()
                                            }));
                                            handleBatchDownload(allItems, 'combined');
                                        }}
                                        className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold uppercase transition-all shadow-md flex items-center gap-1.5"
                                        title="Download all letters in one multi-page PDF"
                                    >
                                        <Download size={13} /> Download All ({eligibleBeneficiaries.length}) Combined PDF
                                    </button>
                                    <button
                                        onClick={() => {
                                            const allItems = eligibleBeneficiaries.map(b => ({
                                                acknowledgement_number: `P1198-BHM-2026-${Math.abs(String(b.farmerId || b.hhId || '0').split('').reduce((a,c)=>((a<<5)-a)+c.charCodeAt(0),0)).toString().substring(0,6)}`,
                                                beneficiary_name: b.beneficiaryName,
                                                beneficiary_id: b.farmerId || b.hhId,
                                                farmerId: b.farmerId,
                                                hhId: b.hhId,
                                                village: b.village,
                                                gp: b.gp,
                                                cluster: b.cluster,
                                                activity_name: b.activity,
                                                created_at: b.benefitDate || new Date().toISOString()
                                            }));
                                            handleBatchDownload(allItems, 'zip');
                                        }}
                                        className="px-3.5 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-xl text-xs font-bold uppercase transition-all shadow-md flex items-center gap-1.5"
                                        title="Download all letters as a ZIP archive"
                                    >
                                        <Archive size={13} /> Download All ZIP
                                    </button>
                                    <span className="px-3 py-2 bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 rounded-xl text-xs font-black uppercase tracking-wider">
                                        Total: {eligibleBeneficiaries.length}
                                    </span>
                                </>
                            ) : null}
                        </div>
                    </div>

                    <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse">
                            <thead>
                                <tr className="border-b border-gray-100 dark:border-gray-700 text-[10px] font-black uppercase text-gray-400 tracking-wider">
                                    <th className="py-4 px-4 w-10">
                                        <input 
                                            type="checkbox"
                                            onChange={(e) => {
                                                if (e.target.checked) {
                                                    setSelectedLettersIds(new Set(eligibleBeneficiaries.map(b => b.id || b.farmerId)));
                                                } else {
                                                    setSelectedLettersIds(new Set());
                                                }
                                            }}
                                            checked={selectedLettersIds.size === eligibleBeneficiaries.length && eligibleBeneficiaries.length > 0}
                                            className="rounded border-gray-300"
                                        />
                                    </th>
                                    <th className="py-4 px-6">Beneficiary Name</th>
                                    <th className="py-4 px-6">Beneficiary ID</th>
                                    <th className="py-4 px-6">Linked UUID</th>
                                    <th className="py-4 px-6">Activity</th>
                                    <th className="py-4 px-6">Village / GP</th>
                                    <th className="py-4 px-6">Generated Letter</th>
                                    <th className="py-4 px-6 text-right">Actions</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-50 dark:divide-gray-800 text-xs font-medium">
                                {eligibleBeneficiaries.map(item => {
                                    const key = item.id || item.farmerId;
                                    const isSelected = selectedLettersIds.has(key);
                                    return (
                                        <tr key={key} className="hover:bg-gray-50/50 dark:hover:bg-gray-900/30 transition-colors">
                                            <td className="py-4 px-4">
                                                <input 
                                                    type="checkbox"
                                                    checked={isSelected}
                                                    onChange={() => {
                                                        const next = new Set(selectedLettersIds);
                                                        if (next.has(key)) next.delete(key);
                                                        else next.add(key);
                                                        setSelectedLettersIds(next);
                                                    }}
                                                    className="rounded border-gray-300"
                                                />
                                            </td>
                                            <td className="py-4 px-6 font-bold text-gray-900 dark:text-white">{item.beneficiaryName || "Beneficiary"}</td>
                                            <td className="py-4 px-6 font-mono text-gray-500">{item.farmerId || item.hhId}</td>
                                            <td className="py-4 px-6 font-mono text-[11px] text-gray-400 max-w-[140px] truncate" title={item.id}>{item.id || item.farmerId}</td>
                                            <td className="py-4 px-6">
                                                <span className="px-2.5 py-1 bg-indigo-50 dark:bg-indigo-900/40 text-indigo-600 rounded-lg text-[10px] font-black uppercase">
                                                    {item.activity}
                                                </span>
                                            </td>
                                            <td className="py-4 px-6 text-gray-500">{item.village} ({item.gp})</td>
                                            <td className="py-4 px-6 font-mono font-bold text-indigo-600">
                                                {resolveLockedAckNumber(item)}
                                            </td>
                                            <td className="py-4 px-6 text-right">
                                                <div className="flex items-center justify-end gap-2">
                                                    <button
                                                        onClick={() => openAckLetter(item)}
                                                        className="px-3.5 py-2 bg-indigo-50 hover:bg-indigo-600 hover:text-white text-indigo-600 rounded-xl text-xs font-bold uppercase transition-colors flex items-center gap-1.5"
                                                        title="View Telugu Letter Preview"
                                                    >
                                                        <Eye size={13} /> View Letter
                                                    </button>
                                                    <button
                                                        onClick={() => downloadAckLetterDirect(item)}
                                                        className="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold uppercase transition-colors flex items-center gap-1.5 shadow-sm"
                                                        title="Direct Download Official PDF"
                                                    >
                                                        <Download size={13} /> Download PDF
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}

            {/* Beneficiary Profile Modal */}
            {selectedProfile && (
                <div className="fixed inset-0 z-[9999] bg-black/80 backdrop-blur-md flex items-center justify-center p-4 animate-fade-in" onClick={() => setSelectedProfile(null)}>
                    <div className="bg-white dark:bg-gray-900 rounded-3xl p-8 max-w-2xl w-full max-h-[90vh] overflow-y-auto space-y-6 shadow-2xl relative" onClick={e => e.stopPropagation()}>
                        <button onClick={() => setSelectedProfile(null)} className="absolute top-6 right-6 p-2 bg-gray-100 dark:bg-gray-800 rounded-full text-gray-500 hover:text-gray-900"><X size={18} /></button>
                        <div className="flex items-center gap-4">
                            <div className="w-14 h-14 bg-indigo-50 dark:bg-indigo-900/40 rounded-2xl flex items-center justify-center text-indigo-600 text-xl font-black">
                                {selectedProfile.name ? selectedProfile.name.charAt(0) : 'B'}
                            </div>
                            <div>
                                <h2 className="text-2xl font-black text-gray-900 dark:text-white uppercase">{selectedProfile.name || selectedProfile.beneficiaryName}</h2>
                                <p className="text-xs text-gray-500 font-bold">Ben ID: {selectedProfile.beneficiaryId || selectedProfile.farmerId} · Aadhaar: {selectedProfile.beneficiaryAdhaar || '-'}</p>
                            </div>
                        </div>
                        <div className="grid grid-cols-2 gap-4 text-xs font-semibold bg-gray-50 dark:bg-gray-800/50 p-4 rounded-2xl">
                            <div><span className="text-gray-400 uppercase">Cluster / Village:</span> {selectedProfile.cluster} / {selectedProfile.village} ({selectedProfile.gp})</div>
                            <div><span className="text-gray-400 uppercase">Gender / Age:</span> {selectedProfile.gender || '-'} / {selectedProfile.age || '-'}</div>
                            <div><span className="text-gray-400 uppercase">HH ID / Phone:</span> {selectedProfile.hhId || '-'} / {selectedProfile.phoneNumber || '-'}</div>
                            <div><span className="text-gray-400 uppercase">Registered Activity:</span> <span className="text-indigo-600 font-bold">{selectedProfile.activity || 'NS'}</span></div>
                        </div>
                        <div className="space-y-3">
                            <h4 className="text-xs font-black uppercase text-gray-400 tracking-widest">Activity Status & History</h4>
                            <div className="p-4 bg-gray-50 dark:bg-gray-800/40 rounded-2xl border border-gray-100 dark:border-gray-700 space-y-2">
                                <div className="flex justify-between items-center text-xs">
                                    <span className="font-bold text-gray-700 dark:text-gray-300">Activity: {selectedProfile.activity || 'NS'}</span>
                                    <span className={`px-2.5 py-1 rounded-full text-[10px] font-black uppercase ${(selectedProfile.status || '').toLowerCase().includes('complete') ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'}`}>
                                        {selectedProfile.status || 'Not Started'}
                                    </span>
                                </div>
                                <p className="text-[11px] text-gray-500">Benefitted Date: {selectedProfile.benefitDate ? new Date(selectedProfile.benefitDate).toLocaleDateString() : '-'}</p>
                                {selectedProfile.reason && <p className="text-[11px] text-gray-500">Remarks: {selectedProfile.reason}</p>}
                                {selectedProfile.photo && (
                                    <div className="mt-2">
                                        <p className="text-[10px] font-bold text-gray-400 mb-1">Completion Photo:</p>
                                        <img src={selectedProfile.photo} alt="Completion" className="w-full h-36 object-cover rounded-xl" />
                                    </div>
                                )}
                            </div>
                        </div>

                        {/* Signed Letter Hard Copy Status from Upload Letters Spreadsheet */}
                        <div className="space-y-3">
                            <h4 className="text-xs font-black uppercase text-gray-400 tracking-widest">Signed Hard Copy Acknowledgement</h4>
                            {uploadedLettersMap.has((selectedProfile.id || '').toLowerCase().trim()) ? (
                                (() => {
                                    const letterRec = uploadedLettersMap.get((selectedProfile.id || '').toLowerCase().trim());
                                    return (
                                        <div className="p-4 bg-emerald-50 dark:bg-emerald-950/50 rounded-2xl border border-emerald-200 dark:border-emerald-800 space-y-2">
                                            <div className="flex items-center justify-between text-xs">
                                                <span className="font-bold text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
                                                    <CheckCircle2 className="w-4 h-4 text-emerald-600" /> Hard Copy Received & Uploaded
                                                </span>
                                                <span className="text-[10px] text-gray-500 font-mono">
                                                    {new Date(letterRec.timestamp || Date.now()).toLocaleDateString()}
                                                </span>
                                            </div>
                                            <p className="text-[11px] text-gray-600 dark:text-gray-400">
                                                Uploaded by: <strong className="text-gray-800 dark:text-white">{letterRec.uploadedBy || 'Admin/DA'}</strong>
                                            </p>
                                            {letterRec.fileUrl && letterRec.fileUrl !== '#' && (
                                                <button 
                                                    onClick={() => setPreviewDocUrl(letterRec.fileUrl)}
                                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 text-white rounded-xl text-[10px] font-black uppercase tracking-wider hover:bg-emerald-700 transition-colors mt-1 cursor-pointer border-none"
                                                >
                                                    <FileText className="w-3.5 h-3.5" /> View Signed Letter Scan
                                                </button>
                                            )}
                                        </div>
                                    );
                                })()
                            ) : (
                                <div className="p-4 bg-amber-50 dark:bg-amber-950/50 rounded-2xl border border-amber-200 dark:border-amber-800 flex items-center justify-between text-xs">
                                    <span className="font-bold text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                                        <AlertCircle className="w-4 h-4 text-amber-600" /> Hard Copy Not Yet Uploaded
                                    </span>
                                    <span className="text-[10px] text-amber-700 dark:text-amber-400 font-medium">Pending return from field staff</span>
                                </div>
                            )}
                        </div>

                        <div className="flex flex-wrap justify-end gap-3 pt-4 border-t border-gray-100 dark:border-gray-800">
                            <button 
                                onClick={() => { openAckLetter(selectedProfile); setSelectedProfile(null); }} 
                                className="px-4 py-2.5 bg-indigo-50 text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-300 rounded-xl text-xs font-bold uppercase hover:bg-indigo-100 transition-colors flex items-center gap-2"
                            >
                                <Eye size={14} /> View Generated Letter
                            </button>
                            <button 
                                onClick={() => { downloadAckLetterDirect(selectedProfile); setSelectedProfile(null); }} 
                                className="px-4 py-2.5 bg-indigo-600 text-white rounded-xl text-xs font-bold uppercase hover:bg-indigo-700 transition-colors flex items-center gap-2 shadow-sm"
                            >
                                <Download size={14} /> Download Letter (PDF)
                            </button>
                            <button onClick={() => setSelectedProfile(null)} className="px-5 py-2.5 bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300 rounded-xl text-xs font-bold uppercase">Close</button>
                        </div>
                    </div>
                </div>
            )}

            {/* Acknowledgement Letter Modal (HDFC Bank Parivartan - WASSAN Letterhead) */}
            {ackLetterData && (
                <div className="fixed inset-0 z-[9999] bg-black/80 backdrop-blur-md flex items-center justify-center p-4 animate-fade-in modal-backdrop-print" onClick={() => setAckLetterData(null)}>
                    {/* Embedded Print CSS for Guaranteed Single-Page A4 Letterhead with Header & Footer */}
                    <style>{`
                        @page {
                            size: A4 portrait;
                            margin: 0mm;
                        }
                        @media print {
                            html, body {
                                margin: 0 !important;
                                padding: 0 !important;
                                background: white !important;
                                width: 210mm !important;
                                height: 297mm !important;
                                -webkit-print-color-adjust: exact !important;
                                print-color-adjust: exact !important;
                                overflow: visible !important;
                            }
                            .modal-backdrop-print {
                                position: static !important;
                                background: white !important;
                                padding: 0 !important;
                                margin: 0 !important;
                                overflow: visible !important;
                                display: block !important;
                                width: 210mm !important;
                                height: 297mm !important;
                                z-index: auto !important;
                            }
                            .modal-content-print {
                                padding: 0 !important;
                                margin: 0 !important;
                                max-width: none !important;
                                max-height: none !important;
                                overflow: visible !important;
                                box-shadow: none !important;
                                border: none !important;
                                width: 210mm !important;
                                height: 297mm !important;
                            }
                            .a4-print-sheet {
                                width: 210mm !important;
                                height: 297mm !important;
                                min-height: 297mm !important;
                                max-height: 297mm !important;
                                margin: 0 auto !important;
                                padding: 0 !important;
                                box-sizing: border-box !important;
                                display: flex !important;
                                flex-direction: column !important;
                                justify-content: space-between !important;
                                page-break-after: avoid !important;
                                page-break-inside: avoid !important;
                                page-break-before: avoid !important;
                                overflow: hidden !important;
                                border: none !important;
                                box-shadow: none !important;
                                border-radius: 0 !important;
                                background: white !important;
                            }
                            .a4-content-area {
                                padding: 1.5mm 12mm 1mm 12mm !important;
                                gap: 2mm !important;
                                display: flex !important;
                                flex-direction: column !important;
                                flex: 1 !important;
                            }
                            .a4-grid {
                                padding: 2mm 3mm !important;
                                font-size: 8pt !important;
                                line-height: 1.25 !important;
                                gap: 1mm 3mm !important;
                            }
                            .a4-table th, .a4-table td {
                                padding: 1.2mm 2mm !important;
                                font-size: 8pt !important;
                                line-height: 1.2 !important;
                            }
                            .a4-decl {
                                padding: 2mm 3mm !important;
                                font-size: 8pt !important;
                                line-height: 1.2 !important;
                                gap: 1.2mm !important;
                            }
                            .a4-sig {
                                padding-top: 2.5mm !important;
                                padding-bottom: 0.5mm !important;
                                font-size: 8pt !important;
                            }
                            .a4-sig-line {
                                height: 7mm !important;
                                width: 42mm !important;
                            }
                            .a4-title h2 {
                                font-size: 10.5pt !important;
                                line-height: 1.2 !important;
                            }
                            .a4-title p {
                                font-size: 6.5pt !important;
                            }
                        }
                    `}</style>

                    <div className="bg-white text-gray-900 rounded-3xl p-6 max-w-4xl w-full max-h-[92vh] overflow-y-auto space-y-4 shadow-2xl relative modal-content-print print:p-0 print:max-h-none print:shadow-none" onClick={e => e.stopPropagation()}>
                        <div className="flex justify-between items-center print:hidden border-b border-gray-100 pb-3">
                            <div className="flex items-center gap-2">
                                <FileText className="text-indigo-600" size={20} />
                                <span className="text-xs font-black uppercase tracking-wider text-gray-700">Official Telugu Letterhead Preview</span>
                            </div>
                            <div className="flex items-center gap-3">
                                <button 
                                    onClick={handleDownloadCurrentModalPdf} 
                                    disabled={isDownloadingPdf}
                                    className="px-5 py-2.5 bg-indigo-600 text-white rounded-xl text-xs font-bold uppercase flex items-center gap-2 hover:bg-indigo-700 shadow-md disabled:opacity-50"
                                >
                                    <Download size={14} className={isDownloadingPdf ? "animate-bounce" : ""} /> 
                                    {isDownloadingPdf ? "Generating PDF..." : "Download PDF"}
                                </button>
                                <button 
                                    onClick={() => printA4Letter("activity-status-ack-sheet")} 
                                    className="px-4 py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-800 rounded-xl text-xs font-bold uppercase flex items-center gap-2 shadow-sm"
                                >
                                    <Printer size={14} /> Print Letter
                                </button>
                                <button onClick={() => setAckLetterData(null)} className="p-2 bg-gray-100 rounded-full text-gray-500 hover:text-gray-900"><X size={18} /></button>
                            </div>
                        </div>

                        {/* Letterhead Container with Header, Content, Activity Photo and Footer (Strictly 1 A4 Page) */}
                        <div className="w-full overflow-x-auto pb-2">
                            <AcknowledgementLetterSheet
                                id="activity-status-ack-sheet"
                                item={ackLetterData}
                                materials={modalMaterials.length > 0 ? modalMaterials : getIssuedMaterials(ackLetterData)}
                                odkSubmissions={submissions}
                                beneficiaries={beneficiaries}
                            />
                        </div>
                    </div>
                </div>
            )}
            
            {/* Photo Preview Modal */}
            {previewImage && (
                <div 
                    className="fixed inset-0 z-[9999] bg-black/80 backdrop-blur-md flex items-center justify-center p-4 animate-fade-in"
                    onClick={() => setPreviewImage(null)}
                >
                    <div className="relative max-w-4xl max-h-[90vh] bg-white dark:bg-gray-900 rounded-3xl overflow-hidden shadow-2xl p-2" onClick={e => e.stopPropagation()}>
                        <button 
                            onClick={() => setPreviewImage(null)}
                            className="absolute top-4 right-4 z-10 p-3 bg-black/60 hover:bg-black text-white rounded-full transition-colors backdrop-blur-sm"
                            title="Close Preview (Esc)"
                        >
                            <X className="w-5 h-5" />
                        </button>
                        <img src={previewImage} alt="Preview" className="max-w-full max-h-[85vh] object-contain rounded-2xl mx-auto" />
                    </div>
                </div>
            )}
            {/* In-App Document Preview Modal */}
            {previewDocUrl && (
                <div className="fixed inset-0 z-[99999] bg-black/80 backdrop-blur-md flex items-center justify-center p-4 animate-fade-in" onClick={() => setPreviewDocUrl(null)}>
                    <div className="bg-white dark:bg-gray-900 rounded-3xl p-6 max-w-4xl w-full h-[85vh] flex flex-col shadow-2xl relative" onClick={e => e.stopPropagation()}>
                        <div className="flex justify-between items-center pb-4 border-b border-gray-100 dark:border-gray-800">
                            <div className="flex items-center gap-2">
                                <FileText className="text-indigo-600" size={20} />
                                <h3 className="text-sm font-black uppercase tracking-tight text-gray-900 dark:text-white">In-App Document & Letter Preview</h3>
                            </div>
                            <button onClick={() => setPreviewDocUrl(null)} className="p-2 bg-gray-100 dark:bg-gray-800 rounded-full text-gray-500 hover:text-gray-900 transition-colors">
                                <X size={18} />
                            </button>
                        </div>
                        <div className="flex-1 w-full bg-gray-50 dark:bg-gray-950 rounded-2xl overflow-hidden mt-4 border border-gray-200 dark:border-gray-800 flex items-center justify-center">
                            {previewDocUrl.match(/\.(jpeg|jpg|png|gif|webp)$/i) || previewDocUrl.startsWith('data:image/') ? (
                                <img src={previewDocUrl} alt="Preview" className="max-w-full max-h-full object-contain" />
                            ) : (
                                <iframe 
                                    src={(() => {
                                        const url = previewDocUrl;
                                        if (url.includes('/preview') || url.startsWith('data:') || url.startsWith('blob:')) return url;
                                        const fileMatch = url.match(/\/file\/d\/([a-zA-Z0-9_-]+)/);
                                        if (fileMatch && fileMatch[1]) return `https://drive.google.com/file/d/${fileMatch[1]}/preview`;
                                        const docMatch = url.match(/\/(document|spreadsheets|presentation)\/d\/([a-zA-Z0-9_-]+)/);
                                        if (docMatch && docMatch[2]) return `https://docs.google.com/${docMatch[1]}/d/${docMatch[2]}/preview`;
                                        const openMatch = url.match(/[?&]id=([a-zA-Z0-9_-]+)/);
                                        if (openMatch && openMatch[1]) return `https://drive.google.com/file/d/${openMatch[1]}/preview`;
                                        return url;
                                    })()} 
                                    title="Document Preview" 
                                    className="w-full h-full border-none" 
                                />
                            )}
                        </div>
                        <div className="flex justify-end pt-4 border-t border-gray-100 dark:border-gray-800">
                            <button onClick={() => setPreviewDocUrl(null)} className="px-6 py-2.5 bg-gray-200 dark:bg-gray-800 text-gray-800 dark:text-white rounded-xl text-xs font-bold uppercase hover:bg-gray-300 dark:hover:bg-gray-700 transition-colors">
                                Close Preview
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Hidden Batch Render Staging Container */}
            {batchStagingItems.length > 0 && (
                <div 
                    id="activity-batch-render-container"
                    style={{
                        position: 'fixed',
                        top: 0,
                        left: '-9999px',
                        width: '794px',
                        zIndex: -9999,
                        background: '#ffffff',
                        pointerEvents: 'none'
                    }}
                >
                    {batchStagingItems.map((item, idx) => (
                        <AcknowledgementLetterSheet
                            key={idx}
                            id={`activity-batch-sheet-${idx}`}
                            item={item}
                            materials={item.materials}
                            odkSubmissions={submissions}
                            beneficiaries={beneficiaries}
                        />
                    ))}
                </div>
            )}

            {/* Batch Generation Progress Modal */}
            {batchProgress && (
                <div className="fixed inset-0 z-[100000] bg-black/80 backdrop-blur-md flex items-center justify-center p-4 animate-fade-in">
                    <div className="bg-white dark:bg-gray-900 rounded-3xl p-8 max-w-md w-full shadow-2xl border border-gray-100 dark:border-gray-800 text-center space-y-6">
                        <div className="w-16 h-16 bg-indigo-50 dark:bg-indigo-950/60 rounded-2xl flex items-center justify-center mx-auto text-indigo-600 animate-bounce">
                            <FileText className="w-8 h-8" />
                        </div>
                        <div>
                            <h3 className="text-xl font-black text-gray-900 dark:text-white uppercase tracking-tight">
                                Generating A4 Acknowledgement Letters
                            </h3>
                            <p className="text-xs text-gray-500 font-medium mt-1">
                                {batchProgress.statusText}
                            </p>
                        </div>
                        <div className="space-y-2">
                            <div className="flex justify-between text-xs font-bold text-gray-400">
                                <span>Progress</span>
                                <span className="tabular-nums font-mono text-indigo-600 font-black">
                                    {batchProgress.current} / {batchProgress.total}
                                </span>
                            </div>
                            <div className="w-full bg-gray-100 dark:bg-gray-800 h-3 rounded-full overflow-hidden">
                                <div 
                                    className="bg-indigo-600 h-full rounded-full transition-all duration-300"
                                    style={{ width: `${(batchProgress.current / Math.max(1, batchProgress.total)) * 100}%` }}
                                />
                            </div>
                        </div>
                        <p className="text-[11px] text-gray-400 font-medium">
                            Compiling sharp official letters in A4 print layout with Telugu content and letterhead. Please do not close this window.
                        </p>
                    </div>
                </div>
            )}

            {/* Activity Beneficiary Breakdown Drill-Down Modal */}
            {selectedActivityDrilldown && (() => {
                const actRow = stats.activitySummary.find(a => a.activity === selectedActivityDrilldown);
                if (!actRow) return null;
                const q = drilldownSearch.trim().toLowerCase();
                const filteredRows = actRow.records.filter(r => {
                    if (drilldownStatusFilter === 'COMPLETED' && r.matchedStatus !== 'Completed') return false;
                    if (drilldownStatusFilter === 'PENDING' && r.matchedStatus === 'Completed') return false;
                    if (!q) return true;
                    return (
                        r.name.toLowerCase().includes(q) ||
                        r.beneficiaryId.toLowerCase().includes(q) ||
                        r.hhId.toLowerCase().includes(q) ||
                        r.village.toLowerCase().includes(q) ||
                        r.gp.toLowerCase().includes(q) ||
                        r.cluster.toLowerCase().includes(q)
                    );
                });

                return (
                    <div
                        className="fixed inset-0 z-[100000] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
                        onClick={() => setSelectedActivityDrilldown(null)}
                    >
                        <div
                            className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-200 dark:border-gray-700 w-full max-w-5xl max-h-[88vh] flex flex-col shadow-2xl overflow-hidden"
                            onClick={e => e.stopPropagation()}
                        >
                            <div className="p-6 border-b border-gray-200 dark:border-gray-700 flex items-start justify-between gap-4">
                                <div>
                                    <h3 className="text-xl font-bold text-gray-900 dark:text-white tracking-tight">
                                        {actRow.displayName} — Beneficiary Status List
                                    </h3>
                                    <p className="text-xs text-gray-500 dark:text-gray-400 mt-1 font-mono tabular-nums">
                                        Total: {actRow.total} · Completed: {actRow.completed} · Pending: {actRow.pending} ({actRow.inProgress} In Progress · {actRow.notSubmitted} Not Submitted)
                                    </p>
                                </div>
                                <div className="flex items-center gap-2 shrink-0">
                                    <button
                                        type="button"
                                        onClick={() => {
                                            const safeAct = actRow.activity.replace(/[^a-zA-Z0-9_-]/g, '_');
                                            const dateStamp = new Date().toISOString().slice(0, 10);
                                            downloadCsvFile(
                                                `Activity_${safeAct}_${drilldownStatusFilter}_${dateStamp}.csv`,
                                                ['Activity', 'Beneficiary Name', 'Beneficiary ID / Aadhaar', 'HH ID', 'Cluster', 'GP', 'Village', 'Status'],
                                                filteredRows.map(r => [
                                                    actRow.displayName,
                                                    r.name,
                                                    r.beneficiaryId,
                                                    r.hhId,
                                                    r.cluster,
                                                    r.gp,
                                                    r.village,
                                                    r.matchedStatus
                                                ])
                                            );
                                        }}
                                        disabled={filteredRows.length === 0}
                                        className="px-3 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap"
                                    >
                                        <Download size={14} />
                                        Export CSV ({filteredRows.length})
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setSelectedActivityDrilldown(null)}
                                        className="p-2 rounded-lg bg-gray-100 dark:bg-gray-800 text-gray-500 hover:text-gray-900 dark:hover:text-white transition-colors"
                                        aria-label="Close beneficiary breakdown"
                                    >
                                        <X size={18} />
                                    </button>
                                </div>
                            </div>

                            <div className="px-6 py-4 border-b border-gray-200 dark:border-gray-700 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-gray-50/70 dark:bg-gray-800/40">
                                <div className="flex items-center gap-1 p-1 bg-gray-200/70 dark:bg-gray-800 rounded-lg self-start">
                                    {([
                                        { id: 'ALL', label: `All (${actRow.total})` },
                                        { id: 'COMPLETED', label: `Completed (${actRow.completed})` },
                                        { id: 'PENDING', label: `Pending (${actRow.pending})` }
                                    ] as const).map(tab => (
                                        <button
                                            key={tab.id}
                                            type="button"
                                            onClick={() => setDrilldownStatusFilter(tab.id)}
                                            className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                                                drilldownStatusFilter === tab.id
                                                    ? 'bg-white dark:bg-gray-900 text-gray-900 dark:text-white shadow-sm'
                                                    : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white'
                                            }`}
                                        >
                                            {tab.label}
                                        </button>
                                    ))}
                                </div>
                                <div className="relative w-full sm:w-64">
                                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                                    <input
                                        type="text"
                                        value={drilldownSearch}
                                        onChange={e => setDrilldownSearch(e.target.value)}
                                        placeholder="Search name, ID, village..."
                                        className="w-full pl-9 pr-3 py-2 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-lg text-xs text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                                    />
                                </div>
                            </div>

                            <div className="flex-1 overflow-auto">
                                <table className="w-full text-left border-collapse">
                                    <thead className="sticky top-0 bg-gray-50 dark:bg-gray-900 border-b border-gray-200 dark:border-gray-700 text-xs font-semibold text-gray-600 dark:text-gray-300">
                                        <tr>
                                            <th className="py-3 px-6">Beneficiary Name</th>
                                            <th className="py-3 px-4">Beneficiary ID / Aadhaar</th>
                                            <th className="py-3 px-4">HH ID</th>
                                            <th className="py-3 px-4">Village / GP</th>
                                            <th className="py-3 px-4">Cluster</th>
                                            <th className="py-3 px-6 text-right">Status</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-gray-100 dark:divide-gray-800 text-xs">
                                        {filteredRows.map((row, idx) => (
                                            <tr key={`${row.beneficiaryId}-${row.hhId}-${idx}`} className="hover:bg-gray-50 dark:hover:bg-gray-800/50">
                                                <td className="py-3 px-6 font-semibold text-gray-900 dark:text-white">{row.name}</td>
                                                <td className="py-3 px-4 font-mono tabular-nums text-gray-600 dark:text-gray-300">{row.beneficiaryId}</td>
                                                <td className="py-3 px-4 font-mono tabular-nums text-gray-600 dark:text-gray-300">{row.hhId}</td>
                                                <td className="py-3 px-4 text-gray-600 dark:text-gray-300">{row.village} ({row.gp})</td>
                                                <td className="py-3 px-4 text-gray-500 dark:text-gray-400">{row.cluster}</td>
                                                <td className="py-3 px-6 text-right font-semibold whitespace-nowrap">
                                                    <span className={
                                                        row.matchedStatus === 'Completed'
                                                            ? 'text-emerald-600 dark:text-emerald-400'
                                                            : row.matchedStatus === 'In Progress'
                                                                ? 'text-amber-600 dark:text-amber-400'
                                                                : 'text-gray-500 dark:text-gray-400'
                                                    }>
                                                        {row.matchedStatus}
                                                    </span>
                                                </td>
                                            </tr>
                                        ))}
                                        {filteredRows.length === 0 && (
                                            <tr>
                                                <td colSpan={6} className="py-10 text-center text-gray-500 dark:text-gray-400">
                                                    No beneficiaries match this filter.
                                                </td>
                                            </tr>
                                        )}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    </div>
                );
            })()}
        </div>
    );
};

export default ActivityStatusDashboard;
