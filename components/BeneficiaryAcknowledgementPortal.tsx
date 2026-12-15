import { 
    printA4Letter, 
    downloadA4LetterPdf, 
    downloadCombinedA4LettersPdf, 
    downloadZipA4LettersPdf, 
    printMultipleA4Letters 
} from "../utils/printLetter";
import AcknowledgementLetterSheet, { enrichWithOdkAdhaar } from "./AcknowledgementLetterSheet";
import AcknowledgementMappingScriptModal from "./AcknowledgementMappingScriptModal";
import React, { useState, useEffect, useMemo } from "react";
import { 
    FileText, CheckCircle2, Search, RefreshCw, 
    Printer, ArrowLeft, X, Shield, Clock, Users,
    Check, AlertTriangle, Eye, Download, Archive, Layers, Code, Copy, Upload, ExternalLink
} from "lucide-react";
import { BENEFICIARY_DATA_URL, ASSET_DISTRIBUTION_URL, ACKNOWLEDGEMENT_MAPPING_SCRIPT_URL, ACK_UUID_MAPPING_CSV_URL, getProxyUrl } from "../config";
import { useAuth } from "../hooks/useAuth";

interface AcknowledgementRecord {
    id: string;
    acknowledgement_number: string;
    activity_status_UUID: string;
    beneficiary_id: string;
    activity_name: string;
    beneficiary_name: string;
    cluster: string;
    gp: string;
    village: string;
    generation_status: "PENDING" | "GENERATED" | "FAILED";
    pdf_storage_path?: string;
    scanned_copy_url?: string;
    scanned_copy_name?: string;
    scanned_copy_mime?: string;
    google_drive_url?: string;
    scanned_uploaded_at?: string;
    scanned_uploaded_by?: string;
    pdf_version: number;
    hard_copy_status: "PENDING" | "RECEIVED" | "VERIFIED";
    received_date?: string | null;
    received_by?: string | null;
    photography_consent: "YES" | "NO" | "NOT_RECORDED";
    remarks?: string;
    created_at: string;
    updated_at: string;
}

interface BeneficiaryAcknowledgementPortalProps {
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

const BeneficiaryAcknowledgementPortal: React.FC<BeneficiaryAcknowledgementPortalProps> = ({ onBack }) => {
    const [acknowledgements, setAcknowledgements] = useState<AcknowledgementRecord[]>([]);
    const [odkSubmissions, setOdkSubmissions] = useState<any[]>([]);
    const [beneficiaries, setBeneficiaries] = useState<any[]>([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [searchQuery, setSearchQuery] = useState("");
    const [selectedCluster, setSelectedCluster] = useState("ALL");
    const [selectedActivity, setSelectedActivity] = useState("ALL");
    const [selectedHardCopy, setSelectedHardCopy] = useState("ALL");
    const [selectedTab, setSelectedTab] = useState<"dashboard" | "eligible" | "generate" | "tracking">("dashboard");
    const [selectedAckForPrint, setSelectedAckForPrint] = useState<any | null>(null);
    const [modalMaterials, setModalMaterials] = useState<any[]>([]);
    const [selectedBeneficiaryIds, setSelectedBeneficiaryIds] = useState<Set<string>>(new Set());
    const [selectedAckIds, setSelectedAckIds] = useState<Set<string>>(new Set());
    const [batchStagingItems, setBatchStagingItems] = useState<any[]>([]);
    const [batchProgress, setBatchProgress] = useState<{ current: number; total: number; statusText: string } | null>(null);
    const [successMessage, setSuccessMessage] = useState<string | null>(null);
    const [materialsMap, setMaterialsMap] = useState<Map<string, any[]>>(new Map());
    const [isDownloadingPdf, setIsDownloadingPdf] = useState(false);
    const [autoDownloadAck, setAutoDownloadAck] = useState(false);
    const [showAppsScriptModal, setShowAppsScriptModal] = useState(false);
    const [copiedKey, setCopiedKey] = useState<string | null>(null);
    const [trackingSearchQuery, setTrackingSearchQuery] = useState("");
    const [trackingScanFilter, setTrackingScanFilter] = useState<"ALL" | "SCANNED" | "PENDING">("ALL");
    const [uploadingAckId, setUploadingAckId] = useState<string | null>(null);
    const [previewScannedDoc, setPreviewScannedDoc] = useState<{
        url: string;
        name: string;
        mime?: string;
        beneficiaryName: string;
        ackNumber: string;
        driveUrl?: string;
        uploadedBy?: string;
        uploadedAt?: string;
    } | null>(null);

    const copyToClipboard = (text: string, key: string) => {
        navigator.clipboard.writeText(text);
        setCopiedKey(key);
        setTimeout(() => setCopiedKey(null), 2000);
    };

    // Fetch existing tracking records, uploaded scanned copies, and ODK data
    const fetchData = async () => {
        setLoading(true);
        setError(null);
        try {
            const gasDirectUrl = `/api/gas-proxy?url=${encodeURIComponent(ACKNOWLEDGEMENT_MAPPING_SCRIPT_URL)}`;
            const [ackRes, mapRes, gasRes, mapCsvText, odkRes, benRes, docsRes] = await Promise.all([
                fetch("/api/acknowledgements/list").then(safeJson).catch(() => ({ success: false, acknowledgements: [] })),
                fetch("/api/acknowledgement-mapping/list").then(safeJson).catch(() => ({ success: false, records: [] })),
                fetch(gasDirectUrl).then(safeJson).catch(() => ({ success: false, records: [] })),
                fetch(getProxyUrl(ACK_UUID_MAPPING_CSV_URL)).then(r => r.text()).catch(() => ""),
                fetch("/api/odk/data?formId=Status&projectId=3").then(safeJson).catch(() => ({ value: [] })),
                fetch(getProxyUrl(BENEFICIARY_DATA_URL)).then(r => r.text()).catch(() => ""),
                fetch("/api/beneficiary-documents/list").then(safeJson).catch(() => ({ success: false, documents: [] }))
            ]);

            // Parse published CSV for Ack_UUID_Mapping sheet (Columns A–R including Drive File URL & Hard-Copy Status)
            const parsedCsvMappings: any[] = [];
            if (mapCsvText) {
                const lines = mapCsvText.trim().split(/\r?\n/).filter(l => l.trim());
                if (lines.length > 1) {
                    const headers = parseCSVLine(lines[0]).map((h: string) => h.toLowerCase().trim());
                    const getCol = (cols: string[], keys: string[]) => {
                        for (const k of keys) {
                            const idx = headers.findIndex(h => h === k || h.includes(k));
                            if (idx !== -1 && cols[idx]) return cols[idx].trim();
                        }
                        return "";
                    };
                    for (let i = 1; i < lines.length; i++) {
                        const cols = parseCSVLine(lines[i]);
                        const timestamp = getCol(cols, ["timestamp"]);
                        const uuid = getCol(cols, ["uuid", "instanceid", "submission"]);
                        const ackId = getCol(cols, ["acknowledgement id", "acknowledgement", "ack_id", "ack"]);
                        const benId = getCol(cols, ["beneficiary id", "farmer_id", "ben_id", "farmerid"]);
                        const benName = getCol(cols, ["beneficiary name", "name", "farmer_name"]);
                        const activity = getCol(cols, ["activity", "activity_name"]);
                        const cluster = getCol(cols, ["cluster"]);
                        const gp = getCol(cols, ["gp", "gram_panchayat"]);
                        const village = getCol(cols, ["village"]);
                        const generatedBy = getCol(cols, ["generated by", "user"]);
                        const remarks = getCol(cols, ["remarks"]);
                        const fileUrl = getCol(cols, ["scanned file url", "file url", "drive url", "fileurl"]);
                        const fileName = getCol(cols, ["scanned file name", "file name", "filename"]);
                        const hardCopyStatus = getCol(cols, ["hard copy status", "hard_copy_status"]);
                        const photographyConsent = getCol(cols, ["photography consent", "consent"]);
                        const receivedBy = getCol(cols, ["received by", "uploaded by"]);
                        const receivedDate = getCol(cols, ["received date"]);

                        if (uuid || ackId || benId) {
                            parsedCsvMappings.push({
                                timestamp,
                                uuid,
                                acknowledgementId: ackId,
                                beneficiaryId: benId,
                                beneficiaryName: benName,
                                activity,
                                cluster,
                                gp,
                                village,
                                generatedBy,
                                remarks,
                                fileUrl,
                                fileName,
                                hardCopyStatus,
                                photographyConsent,
                                receivedBy,
                                receivedDate
                            });
                        }
                    }
                }
            }

            // Preload complete materials map from server
            try {
                const matAllRes = await fetch("/api/materials/all").then(safeJson).catch(() => ({ success: false, map: {} }));
                if (matAllRes.success && matAllRes.map) {
                    const loadedMap = new Map<string, any[]>();
                    for (const [k, v] of Object.entries(matAllRes.map)) {
                        loadedMap.set(k.toLowerCase().trim(), v as any[]);
                    }
                    setMaterialsMap(loadedMap);
                }
            } catch (matLoadErr) {
                console.warn("Failed to preload materials map:", matLoadErr);
            }

            const existingAcks = ackRes.success && Array.isArray(ackRes.acknowledgements) ? ackRes.acknowledgements : [];
            const mappedRecords = [
                ...(mapRes.success && Array.isArray(mapRes.records) ? mapRes.records : []),
                ...(gasRes.success && Array.isArray(gasRes.records) ? gasRes.records : []),
                ...parsedCsvMappings
            ];

            const normId = (v: any) => String(v || "").trim().toLowerCase().replace(/^uuid:/i, "");
            const mergedAcks = [...existingAcks];
            for (const m of mappedRecords) {
                const u = String(m.uuid || m.activityStatusUuid || m.submissionId || '').trim();
                const ackId = String(m.acknowledgementId || m.acknowledgement_number || m.ackId || '').trim();
                const bId = String(m.beneficiaryId || m.beneficiary_id || m.farmerId || m.hhId || '').trim();
                const act = String(m.activity || m.activityName || m.activity_name || '').trim();
                const driveUrl = String(m.fileUrl || m.scannedFileUrl || '').trim();
                const hasDriveFile = driveUrl.startsWith('http');
                const sheetStatus = String(m.hardCopyStatus || m.hard_copy_status || '').trim().toUpperCase();
                const sheetConsent = String(m.photographyConsent || m.photography_consent || '').trim().toUpperCase();

                if (ackId || u || bId) {
                    const existingIdx = mergedAcks.findIndex(a =>
                        (ackId && normId(a.acknowledgement_number) === normId(ackId)) ||
                        (u && normId(a.activity_status_UUID) === normId(u)) ||
                        (bId && bId !== '-' && normId(a.beneficiary_id) === normId(bId) && (!act || normId(a.activity_name) === normId(act)))
                    );
                    if (existingIdx === -1) {
                        const resolvedHardCopy: "PENDING" | "RECEIVED" | "VERIFIED" =
                            sheetStatus === "VERIFIED" ? "VERIFIED" :
                            (sheetStatus === "RECEIVED" || hasDriveFile ? "RECEIVED" : "PENDING");
                        const resolvedConsent: "YES" | "NO" | "NOT_RECORDED" =
                            sheetConsent === "YES" ? "YES" : sheetConsent === "NO" ? "NO" : "NOT_RECORDED";

                        mergedAcks.push({
                            id: u || ackId || ('ack_' + Math.random().toString(36).substring(2, 9)),
                            acknowledgement_number: ackId || `P1198-BHM-2026-${Math.abs(String(bId || u).split('').reduce((a, b) => ((a << 5) - a) + b.charCodeAt(0), 0)).toString().substring(0, 6)}`,
                            activity_status_UUID: u || bId,
                            beneficiary_id: bId || '-',
                            activity_name: act || '-',
                            beneficiary_name: m.beneficiaryName || m.beneficiary_name || m.name || 'Beneficiary',
                            cluster: m.cluster || '-',
                            gp: m.gp || '-',
                            village: m.village || '-',
                            generation_status: "GENERATED",
                            pdf_version: 1,
                            scanned_copy_url: hasDriveFile ? driveUrl : undefined,
                            scanned_copy_name: m.fileName || (hasDriveFile ? 'Signed_Letter.pdf' : undefined),
                            google_drive_url: hasDriveFile ? driveUrl : undefined,
                            hard_copy_status: resolvedHardCopy,
                            received_by: m.receivedBy || (hasDriveFile ? (m.generatedBy || 'Office Staff') : undefined),
                            received_date: m.receivedDate || (hasDriveFile ? m.timestamp : undefined),
                            photography_consent: resolvedConsent,
                            remarks: m.remarks || 'Synced from Ack_UUID_Mapping',
                            created_at: m.timestamp || new Date().toISOString(),
                            updated_at: m.timestamp || new Date().toISOString()
                        });
                    } else if (hasDriveFile && !mergedAcks[existingIdx].google_drive_url) {
                        mergedAcks[existingIdx] = {
                            ...mergedAcks[existingIdx],
                            google_drive_url: driveUrl,
                            scanned_copy_url: mergedAcks[existingIdx].scanned_copy_url || driveUrl,
                            scanned_copy_name: mergedAcks[existingIdx].scanned_copy_name || m.fileName || 'Signed_Letter.pdf',
                            hard_copy_status: mergedAcks[existingIdx].hard_copy_status === "VERIFIED" ? "VERIFIED" : "RECEIVED"
                        };
                    }
                }
            }

            // Cross-link uploaded scanned copies from server storage onto every matching acknowledgement
            const uploadedDocs: any[] = docsRes.success && Array.isArray(docsRes.documents) ? docsRes.documents : [];
            const normTok = (v: any) => String(v || '').trim().toLowerCase().replace(/^uuid:/, '');
            const hydratedAcks = mergedAcks.map(ack => {
                if (ack.scanned_copy_url) return ack;
                const ackNum = normTok(ack.acknowledgement_number);
                const ackUuid = normTok(ack.activity_status_UUID);
                const ackBenId = normTok(ack.beneficiary_id);
                const ackAct = normTok(ack.activity_name);
                const ackName = normTok(ack.beneficiary_name);

                const matchedDoc = uploadedDocs.find(d =>
                    (ackNum && normTok(d.acknowledgementId) === ackNum) ||
                    (ackUuid && normTok(d.submissionId) === ackUuid) ||
                    (ackBenId && ackBenId !== '-' && [d.beneficiaryId, d.farmerId, d.hhId].map(normTok).includes(ackBenId) && (!ackAct || normTok(d.activity) === ackAct)) ||
                    (ackBenId && ackBenId !== '-' && [d.beneficiaryId, d.farmerId, d.hhId].map(normTok).includes(ackBenId)) ||
                    (ackName && normTok(d.beneficiaryName) === ackName && (!ackAct || normTok(d.activity) === ackAct))
                );

                if (!matchedDoc) return ack;
                return {
                    ...ack,
                    hard_copy_status: ack.hard_copy_status === "VERIFIED" ? "VERIFIED" : "RECEIVED",
                    received_date: ack.received_date || matchedDoc.timestamp,
                    received_by: ack.received_by || matchedDoc.receivedBy || "Office Staff",
                    scanned_copy_url: matchedDoc.fileUrl || "",
                    scanned_copy_name: matchedDoc.fileName || "Signed_Letter.pdf",
                    scanned_copy_mime: matchedDoc.mimeType || "application/pdf",
                    google_drive_url: matchedDoc.googleDriveUrl || "",
                    scanned_uploaded_at: matchedDoc.timestamp || "",
                    scanned_uploaded_by: matchedDoc.receivedBy || ""
                };
            });

            setAcknowledgements(hydratedAcks);

            const rawOdk = odkRes.value || (Array.isArray(odkRes) ? odkRes : []);
            setOdkSubmissions(rawOdk);

            if (benRes) {
                const lines = benRes.trim().split("\n");
                if (lines.length > 1) {
                    const headers = lines[0].split(",").map((h: string) => h.toLowerCase().trim().replace(/^"|"$/g, ""));
                    const parsed = lines.slice(1).map((l: string) => {
                        const cols = l.split(",").map((c: string) => c.trim().replace(/^"|"$/g, ""));
                        const get = (keys: string[]) => {
                            for (const k of keys) {
                                const idx = headers.indexOf(k);
                                if (idx !== -1 && cols[idx]) return cols[idx];
                            }
                            return "";
                        };
                        return {
                            beneficiaryId: get(["beneficiary id", "farmer_id", "beneficiary_id", "bnf_section_-adhaar_number_"]),
                            name: get(["name", "beneficiary name", "farmer_name", "location-farmer_name"]),
                            cluster: get(["cluster", "location_info/cluster"]),
                            gp: get(["gp", "location-gp"]),
                            village: get(["village", "location-village"]),
                            activity: get(["activity", "activity_registration-activity"]) || "NS",
                            fatherSpouse: get(["father/spouse", "location-father_or_spouse_name", "hh head"])
                        };
                    }).filter((b: any) => b.beneficiaryId || b.name);
                    setBeneficiaries(parsed);
                }
            }
        } catch (err: any) {
            setError(err.message || "Failed to load data");
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchData();
    }, []);

    // Match Activity Status submissions with Beneficiary Registration where status is completed
    const eligibleRecords = useMemo(() => {
        const benMap = new Map<string, any>();
        beneficiaries.forEach(b => {
            if (b.beneficiaryId) benMap.set(b.beneficiaryId.toLowerCase().trim(), b);
            if (b.name) benMap.set(b.name.toLowerCase().trim(), b);
        });

        const list: any[] = [];
        odkSubmissions.forEach(sub => {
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
                return '';
            };

            const uuid = sub.__id || sub["meta/instanceID"] || sub.instanceID || sub["KEY"] || ("uuid-" + Math.random().toString(36).substring(2, 8));
            const rawBenAdhaar = String(findInFlat([
                'beneficiary_details-beneficiary_adhaar',
                'beneficiary_details/beneficiary_adhaar',
                'beneficiary_details_beneficiary_adhaar',
                'beneficiary_adhaar',
                'beneficiary_aadhaar',
                'adhaar',
                'aadhaar_number'
            ])).trim();
            const rawFarmerId = String(findInFlat([
                'farmer_id',
                'farmerId',
                'hh_id',
                'hhid',
                'household_id'
            ])).trim();
            const rawBenId = rawBenAdhaar || String(findInFlat(['beneficiary_id', 'beneficiaryId', 'ben_id', 'id'])).trim();
            const rawBenName = String(findInFlat(['beneficiary_details-beneficiary_name', 'beneficiary_name', 'name', 'farmer_name'])).trim();
            const rawStatus = String(findInFlat(['activity_works-work_status', 'work_status', 'status', 'completion_status', 'completed'])).trim().toLowerCase();

            const isCompleted = 
                rawStatus.includes('complete') || 
                rawStatus === 'yes' || 
                rawStatus === '1' || 
                rawStatus === 'done' || 
                rawStatus === 'true';

            const matchedBen = benMap.get(rawBenAdhaar.toLowerCase()) || benMap.get(rawBenId.toLowerCase()) || benMap.get(rawFarmerId.toLowerCase()) || benMap.get(rawBenName.toLowerCase());
            const benId = rawBenAdhaar || rawBenId || matchedBen?.beneficiaryId || ("BEN-" + Math.abs(uuid.split('').reduce((a: number, b: string)=>((a<<5)-a)+b.charCodeAt(0),0)).toString().substring(0,5));
            const farmerId = rawFarmerId || matchedBen?.hhId || '-';
            const benName = matchedBen?.name || rawBenName || 'Beneficiary';
            const activityName = String(findInFlat(['basic_info-activity', 'activity', 'work', 'project', 'topic']) || matchedBen?.activity || 'NS');
            const cluster = String(findInFlat(['cluster', 'zone']) || matchedBen?.cluster || 'Cluster 1');
            const gp = String(findInFlat(['gp', 'gram_panchayat', 'panchayat']) || matchedBen?.gp || 'GP');
            const village = String(findInFlat(['village', 'habitation']) || matchedBen?.village || 'Village');
            const completionDate = findInFlat(['status_of_activity/completion_date', 'status_of_activity-completion_date', 'completion_date', 'date_work_completed', 'date', 'today', 'timestamp']) || sub.__system?.submissionDate || new Date().toISOString();
            const rawPhotoFile = String(findInFlat(['status_of_activity/completed_img', 'status_of_activity-completed_img', 'completed_img', 'work_photo', 'activity_photo', 'photo', 'image']) || '').trim();
            const photoUrl = rawPhotoFile
                ? (rawPhotoFile.startsWith('http') || rawPhotoFile.startsWith('/api/')
                    ? rawPhotoFile
                    : `/api/odk/image?submissionId=${encodeURIComponent(uuid)}&filename=${encodeURIComponent(rawPhotoFile)}&form=Status`)
                : '';

            if (isCompleted || rawStatus === '') {
                const isExplicitlyIncomplete = rawStatus.includes('not') || rawStatus.includes('incomplete') || rawStatus === 'no' || rawStatus === '0' || rawStatus === 'false';
                if (!isExplicitlyIncomplete) {
                    const existingAck = acknowledgements.find(a => 
                        a.activity_status_UUID === uuid || 
                        (a.beneficiary_id && (a.beneficiary_id === benId || a.beneficiary_id === farmerId))
                    );
                    list.push({
                        uuid,
                        beneficiaryId: benId,
                        beneficiaryAdhaar: rawBenAdhaar || benId,
                        farmerId: farmerId,
                        beneficiaryName: benName,
                        activityName,
                        cluster,
                        gp,
                        village,
                        completionDate,
                        photo: photoUrl,
                        status: "Completed",
                        isGenerated: !!existingAck,
                        acknowledgement: existingAck || null
                    });
                }
            }
        });

        return list;
    }, [odkSubmissions, beneficiaries, acknowledgements]);

    const filteredEligible = useMemo(() => {
        return eligibleRecords.filter(item => {
            const matchesSearch = 
                item.beneficiaryName.toLowerCase().includes(searchQuery.toLowerCase()) ||
                item.beneficiaryId.toLowerCase().includes(searchQuery.toLowerCase()) ||
                item.village.toLowerCase().includes(searchQuery.toLowerCase());
            const matchesCluster = selectedCluster === "ALL" || item.cluster === selectedCluster;
            const matchesActivity = selectedActivity === "ALL" || item.activityName === selectedActivity;
            return matchesSearch && matchesCluster && matchesActivity;
        });
    }, [eligibleRecords, searchQuery, selectedCluster, selectedActivity]);

    // Summary Statistics
    const stats = useMemo(() => {
        const totalEligible = eligibleRecords.length;
        const generated = acknowledgements.filter(a => a.generation_status === "GENERATED").length;
        const pendingGeneration = Math.max(0, totalEligible - generated);
        const hardCopyReceived = acknowledgements.filter(a => a.hard_copy_status === "RECEIVED" || a.hard_copy_status === "VERIFIED").length;
        const hardCopyPending = Math.max(0, generated - hardCopyReceived);
        const consentYes = acknowledgements.filter(a => a.photography_consent === "YES").length;
        const consentNo = acknowledgements.filter(a => a.photography_consent === "NO").length;
        const consentNotRecorded = Math.max(0, generated - consentYes - consentNo);

        return {
            totalEligible,
            generated,
            pendingGeneration,
            hardCopyReceived,
            hardCopyPending,
            consentYes,
            consentNo,
            consentNotRecorded
        };
    }, [eligibleRecords, acknowledgements]);

    const [ackSearchQuery, setAckSearchQuery] = useState("");

    const filteredAcknowledgements = useMemo(() => {
        if (!ackSearchQuery) return acknowledgements;
        const q = ackSearchQuery.toLowerCase().trim();
        return acknowledgements.filter(a => 
            (a.acknowledgement_number && a.acknowledgement_number.toLowerCase().includes(q)) ||
            (a.activity_status_UUID && a.activity_status_UUID.toLowerCase().includes(q)) ||
            (a.beneficiary_id && a.beneficiary_id.toLowerCase().includes(q)) ||
            (a.beneficiary_name && a.beneficiary_name.toLowerCase().includes(q)) ||
            (a.village && a.village.toLowerCase().includes(q)) ||
            (a.activity_name && a.activity_name.toLowerCase().includes(q))
        );
    }, [acknowledgements, ackSearchQuery]);

    // Handle Generation
    const handleGenerate = async (item: any) => {
        if (!isAdminOrProject) {
            alert("Only authorized users (Admin, Project, DA) are permitted to generate acknowledgment letters.");
            return;
        }
        try {
                const currentUserName = user?.name || user?.username || 'Admin';
                const res = await fetch("/api/acknowledgements/generate", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                        activityStatusUuid: item.uuid,
                        beneficiaryId: item.beneficiaryId,
                        farmerId: item.farmerId,
                        beneficiaryAdhaar: item.beneficiaryAdhaar || item['beneficiary_details-beneficiary_adhaar'],
                        'beneficiary_details-beneficiary_adhaar': item['beneficiary_details-beneficiary_adhaar'] || item.beneficiaryAdhaar,
                        activityName: item.activityName,
                        beneficiaryName: item.beneficiaryName,
                        cluster: item.cluster,
                        gp: item.gp,
                        village: item.village,
                        generatedBy: currentUserName
                    })
                });
                const data = await safeJson(res);
                if (data.success) {
                    // Sync UUID <-> Acknowledgement ID mapping to tracking sheet
                    fetch("/api/acknowledgement-mapping", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({
                            uuid: item.uuid || item.beneficiaryId,
                            acknowledgementId: data.acknowledgement.acknowledgement_number,
                            beneficiaryId: item.beneficiaryId,
                            beneficiaryName: item.beneficiaryName,
                            activityName: item.activityName,
                            cluster: item.cluster,
                            gp: item.gp,
                            village: item.village,
                            generatedBy: currentUserName
                        })
                    }).catch(e => console.warn("Mapping sync notice:", e.message));

                setSuccessMessage(`Acknowledgement generated: ${data.acknowledgement.acknowledgement_number}`);
                fetchData();
                openPortalAckLetter(data.acknowledgement);
            } else {
                alert(data.error || "Failed to generate");
            }
        } catch (err: any) {
            alert("Error: " + err.message);
        }
    };

    // Bulk Generation
    const handleBulkGenerate = async () => {
        if (!isAdminOrProject) {
            alert("Only authorized users (Admin, Project, DA) are permitted to generate acknowledgment letters.");
            return;
        }
        const selectedItems = eligibleRecords.filter(r => selectedBeneficiaryIds.has(r.beneficiaryId) && !r.isGenerated);
        if (selectedItems.length === 0) {
            alert("No ungenerated records selected for bulk creation.");
            return;
        }

        try {
            const currentUserName = user?.name || user?.username || 'Admin';
            const res = await fetch("/api/acknowledgements/bulk", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    items: selectedItems.map(item => ({
                        activityStatusUuid: item.uuid,
                        beneficiaryId: item.beneficiaryId,
                        farmerId: item.farmerId,
                        beneficiaryAdhaar: item.beneficiaryAdhaar || item['beneficiary_details-beneficiary_adhaar'],
                        'beneficiary_details-beneficiary_adhaar': item['beneficiary_details-beneficiary_adhaar'] || item.beneficiaryAdhaar,
                        activityName: item.activityName,
                        beneficiaryName: item.beneficiaryName,
                        cluster: item.cluster,
                        gp: item.gp,
                        village: item.village
                    })),
                    generatedBy: currentUserName
                })
            });
            const data = await safeJson(res);
            if (data.success) {
                // Sync bulk mappings to tracking sheet
                if (Array.isArray(data.acknowledgements)) {
                    fetch("/api/acknowledgement-mapping", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({
                            items: data.acknowledgements.map((ack: any) => ({
                                uuid: ack.activity_status_UUID || ack.beneficiary_id,
                                acknowledgementId: ack.acknowledgement_number,
                                beneficiaryId: ack.beneficiary_id,
                                beneficiaryName: ack.beneficiary_name,
                                activityName: ack.activity_name,
                                cluster: ack.cluster,
                                gp: ack.gp,
                                village: ack.village,
                                generatedBy: 'User'
                            }))
                        })
                    }).catch(e => console.warn("Bulk mapping sync notice:", e.message));
                }

                setSuccessMessage(`Successfully generated ${data.count} acknowledgements in bulk.`);
                setSelectedBeneficiaryIds(new Set());
                fetchData();
            }
        } catch (err: any) {
            alert("Bulk generation error: " + err.message);
        }
    };

    const handleBatchDownload = async (items: any[], type: 'combined' | 'zip' | 'print') => {
        if (!items || items.length === 0) return;
        setBatchProgress({ current: 0, total: items.length, statusText: 'Resolving materials & asset catalogs...' });

        const resolvedItems = await Promise.all(items.map(async (item) => {
            const enriched = enrichWithOdkAdhaar(item, odkSubmissions, beneficiaries);
            let mats = getIssuedMaterials(enriched);
            if (!mats || mats.length === 0) {
                try {
                    const benId = item.beneficiary_id || item.beneficiaryId || "";
                    const farmerId = item.farmerId || item.hhId || "";
                    const bName = item.beneficiary_name || item.beneficiaryName || "";
                    const vName = item.village || "";
                    const params = new URLSearchParams({ beneficiaryId: benId, farmerId, hhId: item.hhId || "", name: bName, village: vName });
                    const res = await fetch(`/api/materials/query?${params.toString()}`);
                    const data = await safeJson(res);
                    if (data.success && Array.isArray(data.materials) && data.materials.length > 0) {
                        mats = data.materials;
                    }
                } catch {
                    // ignore
                }
            }
            if (!mats || mats.length === 0) {
                const actKey = String(item.activity_name || item.activityName || item.activity || "ns").toLowerCase().trim();
                let catalogKey = "ns";
                if (actKey.includes("goat") || actKey.includes("shed")) catalogKey = "elevated goat shed";
                else if (actKey.includes("farmpond") || actKey.includes("rk")) catalogKey = "eco farmpond";
                else if (actKey.includes("processing") || actKey.includes("hub") || actKey.includes("hammer")) catalogKey = "processing_hubs";
                else if (actKey.includes("crop") || actKey.includes("seed") || actKey.includes("npm")) catalogKey = "crops";
                else if (actKey.includes("kitchen")) catalogKey = "kitchen garden";
                else if (actKey.includes("biomass")) catalogKey = "biomass plantation";
                else if (actKey.includes("vermi")) catalogKey = "vermi compost";
                else if (actKey.includes("livestock")) catalogKey = "livestock health";
                mats = ACTIVITY_ASSET_CATALOG[catalogKey] || ACTIVITY_ASSET_CATALOG["ns"];
            }
            return {
                ...item,
                materials: mats
            };
        }));

        setBatchStagingItems(resolvedItems);
        setBatchProgress({ current: 0, total: items.length, statusText: 'Preparing letterhead templates...' });

        // Allow React to mount staging sheets into DOM
        await new Promise(resolve => setTimeout(resolve, 400));

        const elementIds = items.map((_, idx) => `portal-batch-sheet-${idx}`);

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
                const ackNum = item.acknowledgement_number || `P1198-BHM-2026-${Math.abs(String(item.beneficiary_id || item.beneficiaryId || item.farmerId || '0').split('').reduce((a, b) => ((a << 5) - a) + b.charCodeAt(0), 0)).toString().substring(0, 6)}`;
                return {
                    id: `portal-batch-sheet-${idx}`,
                    filename: `Acknowledgement_${ackNum}_${bName}.pdf`
                };
            });
            await downloadZipA4LettersPdf(zipItems, `Acknowledgement_Letters_${items.length}_Files_${timestamp}.zip`, (current, total) => {
                setBatchProgress({ current, total, statusText: `Compressing letter ${current} of ${total}...` });
            });
        }

        setBatchProgress(null);
        setBatchStagingItems([]);
        setSuccessMessage(`Successfully processed ${items.length} acknowledgement letters.`);
        setTimeout(() => setSuccessMessage(null), 5000);
    };

    
    
    
        const openPortalAckLetter = async (item: any, autoDownload = false) => {
        const enriched = enrichWithOdkAdhaar(item, odkSubmissions, beneficiaries);
        setSelectedAckForPrint(enriched);
        if (autoDownload) {
            setAutoDownloadAck(true);
        }
        const instantMats = getIssuedMaterials(item);
        if (instantMats && instantMats.length > 0) {
            setModalMaterials(instantMats);
        } else {
            setModalMaterials([]);
        }

        try {
            const benId = item.beneficiary_id || item.beneficiaryId || "";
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
            const data = await safeJson(res);
            if (data.success && Array.isArray(data.materials) && data.materials.length > 0) {
                setModalMaterials(data.materials);
            }
        } catch (e) {
            console.warn("Failed to query materials:", e);
        }
    };

    const downloadA4LetterDirect = (item: any) => {
        openPortalAckLetter(item, true);
    };

    const handleDownloadCurrentModalPdf = async () => {
        if (!selectedAckForPrint) return;
        setIsDownloadingPdf(true);
        const ackNum = selectedAckForPrint.acknowledgement_number || 'P1198';
        const bName = (selectedAckForPrint.beneficiary_name || 'beneficiary').replace(/[^a-zA-Z0-9]/g, '_');
        await downloadA4LetterPdf("portal-ack-sheet", `Acknowledgement_${ackNum}_${bName}.pdf`);
        setIsDownloadingPdf(false);
    };

    useEffect(() => {
        if (selectedAckForPrint && autoDownloadAck) {
            const timer = setTimeout(async () => {
                setIsDownloadingPdf(true);
                const ackNum = selectedAckForPrint.acknowledgement_number || 'P1198';
                const bName = (selectedAckForPrint.beneficiary_name || 'beneficiary').replace(/[^a-zA-Z0-9]/g, '_');
                await downloadA4LetterPdf("portal-ack-sheet", `Acknowledgement_${ackNum}_${bName}.pdf`);
                setIsDownloadingPdf(false);
                setAutoDownloadAck(false);
            }, 350);
            return () => clearTimeout(timer);
        }
    }, [selectedAckForPrint, autoDownloadAck]);
    const getIssuedMaterials = (item: any) => {
        if (!item) return [];
        const candidates = [
            item.farmerId,
            item.beneficiaryId,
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

        const rawName = (item.beneficiaryName || item.name || "").toLowerCase().replace(/[^a-z0-9]/g, "");
        const rawVillage = (item.village || "").toLowerCase().replace(/[^a-z0-9]/g, "");
        if (rawName && rawVillage && materialsMap.has(`${rawName}_${rawVillage}`)) {
            return materialsMap.get(`${rawName}_${rawVillage}`)!;
        }
        if (rawName && materialsMap.has(rawName)) {
            return materialsMap.get(rawName)!;
        }

        // If not found in recorded distribution, look up from activity catalog with precise matching!
        const rawAct = String(item.activity || item.activityName || "NS").toLowerCase().trim();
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

        const actDisplay = item.activity || item.activityName || "NS";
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
    const handleUpdateHardCopy = async (ack: AcknowledgementRecord, status: string) => {
        try {
            const res = await fetch("/api/acknowledgements/hardcopy", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    id: ack.id,
                    acknowledgement_number: ack.acknowledgement_number,
                    activity_status_UUID: ack.activity_status_UUID,
                    beneficiary_id: ack.beneficiary_id,
                    beneficiary_name: ack.beneficiary_name,
                    activity_name: ack.activity_name,
                    cluster: ack.cluster,
                    gp: ack.gp,
                    village: ack.village,
                    status,
                    receivedBy: user?.name || user?.username || "Office Staff"
                })
            });
            const data = await safeJson(res);
            if (data.success) {
                setSuccessMessage(`Hard-copy status updated to ${status} for ${ack.beneficiary_name}.`);
                fetchData();
            } else {
                setError(data.error || "Failed to update hard-copy status.");
            }
        } catch (err: any) {
            setError("Error updating hard-copy status: " + err.message);
        }
    };

    const handleUpdateConsent = async (ack: AcknowledgementRecord, consent: string) => {
        try {
            const res = await fetch("/api/acknowledgements/consent", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    id: ack.id,
                    acknowledgement_number: ack.acknowledgement_number,
                    activity_status_UUID: ack.activity_status_UUID,
                    beneficiary_id: ack.beneficiary_id,
                    beneficiary_name: ack.beneficiary_name,
                    activity_name: ack.activity_name,
                    cluster: ack.cluster,
                    gp: ack.gp,
                    village: ack.village,
                    consent
                })
            });
            const data = await safeJson(res);
            if (data.success) {
                setSuccessMessage(`Photography consent updated to ${consent} for ${ack.beneficiary_name}.`);
                fetchData();
            } else {
                setError(data.error || "Failed to update photography consent.");
            }
        } catch (err: any) {
            setError("Error updating consent: " + err.message);
        }
    };

    const handleUploadScannedCopyForAck = async (ack: AcknowledgementRecord, file: File) => {
        const validTypes = ["application/pdf", "image/jpeg", "image/jpg", "image/png", "image/webp"];
        if (!validTypes.includes(file.type.toLowerCase()) && !/\.(pdf|jpg|jpeg|png|webp)$/i.test(file.name)) {
            setError("Invalid file type. Please upload a PDF, JPG, PNG, or WebP scanned copy.");
            return;
        }
        if (file.size > 8 * 1024 * 1024) {
            setError("File size exceeds 8MB limit. Please select a smaller scanned copy.");
            return;
        }

        setUploadingAckId(ack.id);
        setError(null);
        setSuccessMessage(null);

        try {
            const dataUrl = await new Promise<string>((resolve, reject) => {
                const reader = new FileReader();
                reader.onload = () => resolve(String(reader.result || ""));
                reader.onerror = () => reject(new Error("Failed to read file"));
                reader.readAsDataURL(file);
            });

            const res = await fetch("/api/beneficiary-documents/upload", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    acknowledgementId: ack.acknowledgement_number,
                    activityStatusUuid: ack.activity_status_UUID,
                    beneficiaryId: ack.beneficiary_id,
                    beneficiaryName: ack.beneficiary_name,
                    cluster: ack.cluster,
                    gp: ack.gp,
                    village: ack.village,
                    activity: ack.activity_name,
                    fileBase64: dataUrl,
                    mimeType: file.type || "application/pdf",
                    fileName: file.name,
                    fileSize: file.size,
                    receivedBy: user?.name || user?.username || "Office Staff",
                    remarks: "Signed scanned copy uploaded in Hard-Copy Receipt Tracker"
                })
            });
            const data = await safeJson(res);
            if (data.success) {
                const lockedId = data.acknowledgementId || ack.acknowledgement_number;
                const driveSuffix = data.googleDriveUrl ? " + saved to Google Drive & Sheet (Col L)" : "";
                setSuccessMessage(`Scanned copy "${file.name}" uploaded${driveSuffix} for ${ack.beneficiary_name} (${lockedId}).`);
                await fetchData();
            } else {
                setError(data.error || "Failed to upload scanned copy.");
            }
        } catch (err: any) {
            setError("Upload failed: " + (err.message || "Unknown error"));
        } finally {
            setUploadingAckId(null);
        }
    };

    const filteredTrackingAcks = useMemo(() => {
        const q = trackingSearchQuery.trim().toLowerCase();
        return acknowledgements.filter(ack => {
            const hasScan = Boolean(ack.scanned_copy_url);
            if (trackingScanFilter === "SCANNED" && !hasScan) return false;
            if (trackingScanFilter === "PENDING" && hasScan) return false;
            if (!q) return true;
            return (
                (ack.acknowledgement_number || "").toLowerCase().includes(q) ||
                (ack.beneficiary_name || "").toLowerCase().includes(q) ||
                (ack.beneficiary_id || "").toLowerCase().includes(q) ||
                (ack.activity_name || "").toLowerCase().includes(q) ||
                (ack.village || "").toLowerCase().includes(q) ||
                (ack.scanned_copy_name || "").toLowerCase().includes(q)
            );
        });
    }, [acknowledgements, trackingSearchQuery, trackingScanFilter]);

    const scannedCopiesCount = useMemo(
        () => acknowledgements.filter(a => Boolean(a.scanned_copy_url)).length,
        [acknowledgements]
    );

    const clustersList = useMemo(() => {
        return ["ALL", ...Array.from(new Set(eligibleRecords.map(r => r.cluster))).filter(Boolean).sort()];
    }, [eligibleRecords]);

    const activitiesList = useMemo(() => {
        return ["ALL", ...Array.from(new Set(eligibleRecords.map(r => r.activityName))).filter(Boolean).sort()];
    }, [eligibleRecords]);

    const { user } = useAuth();
    const role = user?.role?.toLowerCase()?.trim() || '';
    const isAdminOrProject = role === "admin" || role === "project" || role === "da";
    const isAdmin = role === "admin";

    if (!isAdminOrProject) {
        return (
            <div className="max-w-4xl mx-auto py-20 text-center space-y-6">
                <div className="w-20 h-20 bg-rose-100 text-rose-600 rounded-full flex items-center justify-center mx-auto">
                    <AlertTriangle className="w-10 h-10" />
                </div>
                <h1 className="text-3xl font-black text-gray-900 dark:text-white uppercase tracking-tight">Access Restricted</h1>
                <p className="text-gray-500 font-medium">The Beneficiary Acknowledgement section is restricted to 'Admin', 'Project', and 'DA' roles only.</p>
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
        <div className="space-y-8 pb-16 animate-fade-in">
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
                        <span className="text-[10px] font-black uppercase text-indigo-600 tracking-[0.2em]">HDFC Bank Parivartan – WASSAN Project Bhamini-P1198</span>
                    </div>
                    <h1 className="text-4xl font-black text-gray-900 dark:text-white uppercase tracking-tight">Beneficiary Acknowledgement & Tracking</h1>
                    <p className="text-gray-500 dark:text-gray-400 text-sm font-medium max-w-2xl">
                        Generate official Telugu acknowledgement letters using original HDFC Bank Parivartan–WASSAN letterhead, track office hard-copy receipts, and manage photography consent.
                    </p>
                </div>
                <div className="flex items-center gap-3 flex-wrap">
                    <button
                        onClick={() => setShowAppsScriptModal(true)}
                        className="p-3 rounded-2xl bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 shadow-sm border border-indigo-200 dark:border-indigo-800 transition-all flex items-center gap-2 text-xs font-bold uppercase tracking-wider px-5"
                    >
                        <Code size={16} />
                        Drive &amp; Sheet Script
                    </button>
                    <button 
                        onClick={fetchData}
                        className="p-3 rounded-2xl bg-white dark:bg-gray-800 text-gray-400 hover:text-indigo-600 shadow-sm border border-gray-100 dark:border-gray-700 transition-all flex items-center gap-2 text-xs font-bold uppercase tracking-wider px-5"
                    >
                        <RefreshCw size={16} className={loading ? "animate-spin" : ""} />
                        Refresh Data
                    </button>
                </div>
            </div>

            {/* Success Banner */}
            {successMessage && (
                <div className="p-4 bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 rounded-2xl flex items-center justify-between text-emerald-700 dark:text-emerald-300 text-xs font-bold">
                    <span>{successMessage}</span>
                    <button onClick={() => setSuccessMessage(null)} className="text-emerald-500 hover:underline">Dismiss</button>
                </div>
            )}

            {/* Navigation Tabs */}
            <div className="flex items-center gap-2 border-b border-gray-200 dark:border-gray-800 pb-4 overflow-x-auto">
                {[
                    { id: "dashboard", label: "Dashboard & Metrics" },
                    { id: "eligible", label: `Eligible Beneficiaries (${eligibleRecords.length})` },
                    { id: "generate", label: `Generated Letters (${acknowledgements.length})` },
                    { id: "tracking", label: "Hard-Copy & Consent Tracking" }
                ].map(tab => (
                    <button
                        key={tab.id}
                        onClick={() => setSelectedTab(tab.id as any)}
                        className={`px-6 py-3 rounded-2xl text-xs font-black uppercase tracking-wider transition-all whitespace-nowrap ${selectedTab === tab.id ? "bg-indigo-600 text-white shadow-md shadow-indigo-500/20" : "bg-white dark:bg-gray-800 text-gray-600 dark:text-gray-400 hover:bg-gray-50"}`}
                    >
                        {tab.label}
                    </button>
                ))}
            </div>

            {loading && (
                <div className="space-y-6 animate-pulse py-12">
                    <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
                        {[1, 2, 3, 4].map(i => (
                            <div key={i} className="bg-gray-100 dark:bg-gray-800 rounded-3xl p-6 h-32" />
                        ))}
                    </div>
                    <div className="bg-gray-100 dark:bg-gray-800 rounded-3xl p-12 h-96 flex flex-col items-center justify-center space-y-4 shadow-sm border border-gray-100 dark:border-gray-800">
                        <div className="w-12 h-12 rounded-full border-4 border-indigo-600 border-t-transparent animate-spin" />
                        <p className="text-xs font-bold text-gray-400 uppercase tracking-widest">Loading Beneficiary Acknowledgements & Sheet Data...</p>
                    </div>
                </div>
            )}

            {/* TAB 1: DASHBOARD */}
            {!loading && selectedTab === "dashboard" && (
                <div className="space-y-8">
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                        <div className="bg-white dark:bg-gray-800 p-8 rounded-3xl shadow-sm border border-gray-100 dark:border-gray-700 flex items-center gap-6">
                            <div className="p-4 bg-indigo-50 dark:bg-indigo-900/30 rounded-2xl text-indigo-600"><Users className="w-6 h-6" /></div>
                            <div>
                                <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-1">Total Eligible</p>
                                <h3 className="text-3xl font-black text-gray-900 dark:text-white tabular-nums">{stats.totalEligible}</h3>
                            </div>
                        </div>
                        <div className="bg-white dark:bg-gray-800 p-8 rounded-3xl shadow-sm border border-gray-100 dark:border-gray-700 flex items-center gap-6">
                            <div className="p-4 bg-emerald-50 dark:bg-emerald-900/30 rounded-2xl text-emerald-600"><CheckCircle2 className="w-6 h-6" /></div>
                            <div>
                                <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-1">Generated</p>
                                <h3 className="text-3xl font-black text-gray-900 dark:text-white tabular-nums">{stats.generated}</h3>
                            </div>
                        </div>
                        <div className="bg-white dark:bg-gray-800 p-8 rounded-3xl shadow-sm border border-gray-100 dark:border-gray-700 flex items-center gap-6">
                            <div className="p-4 bg-amber-50 dark:bg-amber-900/30 rounded-2xl text-amber-600"><Clock className="w-6 h-6" /></div>
                            <div>
                                <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-1">Pending Generation</p>
                                <h3 className="text-3xl font-black text-gray-900 dark:text-white tabular-nums">{stats.pendingGeneration}</h3>
                            </div>
                        </div>
                        <div className="bg-white dark:bg-gray-800 p-8 rounded-3xl shadow-sm border border-gray-100 dark:border-gray-700 flex items-center gap-6">
                            <div className="p-4 bg-purple-50 dark:bg-purple-900/30 rounded-2xl text-purple-600"><Shield className="w-6 h-6" /></div>
                            <div>
                                <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-1">Hard Copies Received</p>
                                <h3 className="text-3xl font-black text-gray-900 dark:text-white tabular-nums">{stats.hardCopyReceived}</h3>
                            </div>
                        </div>
                    </div>

                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                        <div className="bg-white dark:bg-gray-800 p-8 rounded-3xl shadow-sm border border-gray-100 dark:border-gray-700 space-y-4">
                            <h3 className="text-lg font-black text-gray-900 dark:text-white uppercase tracking-tight">Photography Consent Tracking</h3>
                            <div className="space-y-3">
                                <div className="flex justify-between items-center text-xs font-bold p-4 bg-gray-50 dark:bg-gray-900/40 rounded-2xl">
                                    <span className="text-emerald-600">Consent Given (Yes)</span>
                                    <span className="tabular-nums font-black text-sm">{stats.consentYes}</span>
                                </div>
                                <div className="flex justify-between items-center text-xs font-bold p-4 bg-gray-50 dark:bg-gray-900/40 rounded-2xl">
                                    <span className="text-rose-600">Consent Declined (No)</span>
                                    <span className="tabular-nums font-black text-sm">{stats.consentNo}</span>
                                </div>
                                <div className="flex justify-between items-center text-xs font-bold p-4 bg-gray-50 dark:bg-gray-900/40 rounded-2xl">
                                    <span className="text-gray-400">Consent Not Recorded</span>
                                    <span className="tabular-nums font-black text-sm">{stats.consentNotRecorded}</span>
                                </div>
                            </div>
                        </div>
                        <div className="bg-white dark:bg-gray-800 p-8 rounded-3xl shadow-sm border border-gray-100 dark:border-gray-700 space-y-4">
                            <h3 className="text-lg font-black text-gray-900 dark:text-white uppercase tracking-tight">Signed Hard-Copy Receipts</h3>
                            <div className="space-y-3">
                                <div className="flex justify-between items-center text-xs font-bold p-4 bg-gray-50 dark:bg-gray-900/40 rounded-2xl">
                                    <span className="text-emerald-600">Received at Field Office</span>
                                    <span className="tabular-nums font-black text-sm">{stats.hardCopyReceived}</span>
                                </div>
                                <div className="flex justify-between items-center text-xs font-bold p-4 bg-gray-50 dark:bg-gray-900/40 rounded-2xl">
                                    <span className="text-amber-600">Pending Collection from Field</span>
                                    <span className="tabular-nums font-black text-sm">{stats.hardCopyPending}</span>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* TAB 2: ELIGIBLE BENEFICIARIES */}
            {!loading && selectedTab === "eligible" && (
                <div className="bg-white dark:bg-gray-800 p-8 rounded-3xl shadow-sm border border-gray-100 dark:border-gray-700 space-y-6">
                    <div className="flex flex-col lg:flex-row items-center justify-between gap-4">
                        <div className="relative w-full lg:w-72">
                            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                            <input 
                                type="text"
                                placeholder="Search by name, ID, village..."
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                className="w-full pl-12 pr-4 py-2.5 bg-gray-50 dark:bg-gray-900/50 border-none rounded-xl text-xs font-bold focus:ring-2 focus:ring-indigo-500 outline-none"
                            />
                        </div>
                        <div className="flex items-center gap-3 w-full lg:w-auto flex-wrap">
                            <div className="flex items-center gap-2">
                                <span className="text-[10px] font-black uppercase text-gray-400">Cluster:</span>
                                <select 
                                    value={selectedCluster} 
                                    onChange={(e) => setSelectedCluster(e.target.value)}
                                    className="bg-gray-50 dark:bg-gray-900 px-3 py-2 rounded-xl text-xs font-bold border-none"
                                >
                                    {clustersList.map(c => <option key={c} value={c}>{c}</option>)}
                                </select>
                            </div>
                            <div className="flex items-center gap-2">
                                <span className="text-[10px] font-black uppercase text-gray-400">Activity:</span>
                                <select 
                                    value={selectedActivity} 
                                    onChange={(e) => setSelectedActivity(e.target.value)}
                                    className="bg-gray-50 dark:bg-gray-900 px-3 py-2 rounded-xl text-xs font-bold border-none"
                                >
                                    {activitiesList.map(a => <option key={a} value={a}>{a}</option>)}
                                </select>
                            </div>
                            {selectedBeneficiaryIds.size > 0 && (
                                <div className="flex items-center gap-2 flex-wrap">
                                    <button
                                        onClick={handleBulkGenerate}
                                        className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold uppercase transition-all shadow-md flex items-center gap-1.5"
                                        title="Generate acknowledgement records"
                                    >
                                        <FileText size={13} /> Generate Selected ({selectedBeneficiaryIds.size})
                                    </button>
                                    <button
                                        onClick={() => {
                                            const selectedItems = filteredEligible
                                                .filter(r => selectedBeneficiaryIds.has(r.beneficiaryId))
                                                .map(r => r.acknowledgement || {
                                                    acknowledgement_number: `P1198-BHM-2026-${Math.abs(String(r.farmerId || r.beneficiaryId || '0').split('').reduce((a,b)=>((a<<5)-a)+b.charCodeAt(0),0)).toString().substring(0,6)}`,
                                                    beneficiary_name: r.beneficiaryName,
                                                    beneficiary_id: r.beneficiaryId,
                                                    farmerId: r.farmerId,
                                                    hhId: r.farmerId,
                                                    village: r.village,
                                                    gp: r.gp,
                                                    cluster: r.cluster,
                                                    activity_name: r.activityName,
                                                    created_at: new Date().toISOString()
                                                });
                                            handleBatchDownload(selectedItems, 'combined');
                                        }}
                                        className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold uppercase transition-all shadow-md flex items-center gap-1.5"
                                        title="Download all selected letters in one multi-page PDF"
                                    >
                                        <Download size={13} /> Combined PDF ({selectedBeneficiaryIds.size})
                                    </button>
                                    <button
                                        onClick={() => {
                                            const selectedItems = filteredEligible
                                                .filter(r => selectedBeneficiaryIds.has(r.beneficiaryId))
                                                .map(r => r.acknowledgement || {
                                                    acknowledgement_number: `P1198-BHM-2026-${Math.abs(String(r.farmerId || r.beneficiaryId || '0').split('').reduce((a,b)=>((a<<5)-a)+b.charCodeAt(0),0)).toString().substring(0,6)}`,
                                                    beneficiary_name: r.beneficiaryName,
                                                    beneficiary_id: r.beneficiaryId,
                                                    farmerId: r.farmerId,
                                                    hhId: r.farmerId,
                                                    village: r.village,
                                                    gp: r.gp,
                                                    cluster: r.cluster,
                                                    activity_name: r.activityName,
                                                    created_at: new Date().toISOString()
                                                });
                                            handleBatchDownload(selectedItems, 'zip');
                                        }}
                                        className="px-3.5 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-xl text-xs font-bold uppercase transition-all shadow-md flex items-center gap-1.5"
                                        title="Download all selected letters as individual PDFs in a ZIP archive"
                                    >
                                        <Archive size={13} /> ZIP ({selectedBeneficiaryIds.size})
                                    </button>
                                    <button
                                        onClick={() => {
                                            const selectedItems = filteredEligible
                                                .filter(r => selectedBeneficiaryIds.has(r.beneficiaryId))
                                                .map(r => r.acknowledgement || {
                                                    acknowledgement_number: `P1198-BHM-2026-${Math.abs(String(r.farmerId || r.beneficiaryId || '0').split('').reduce((a,b)=>((a<<5)-a)+b.charCodeAt(0),0)).toString().substring(0,6)}`,
                                                    beneficiary_name: r.beneficiaryName,
                                                    beneficiary_id: r.beneficiaryId,
                                                    farmerId: r.farmerId,
                                                    hhId: r.farmerId,
                                                    village: r.village,
                                                    gp: r.gp,
                                                    cluster: r.cluster,
                                                    activity_name: r.activityName,
                                                    created_at: new Date().toISOString()
                                                });
                                            handleBatchDownload(selectedItems, 'print');
                                        }}
                                        className="px-3.5 py-2 bg-gray-100 hover:bg-gray-200 dark:bg-gray-700 text-gray-800 dark:text-white rounded-xl text-xs font-bold uppercase transition-all flex items-center gap-1.5"
                                        title="Print all selected letters"
                                    >
                                        <Printer size={13} /> Print ({selectedBeneficiaryIds.size})
                                    </button>
                                    <button
                                        onClick={() => setSelectedBeneficiaryIds(new Set())}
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
                                                    setSelectedBeneficiaryIds(new Set(filteredEligible.map(r => r.beneficiaryId)));
                                                } else {
                                                    setSelectedBeneficiaryIds(new Set());
                                                }
                                            }}
                                            checked={selectedBeneficiaryIds.size === filteredEligible.length && filteredEligible.length > 0}
                                            className="rounded border-gray-300"
                                        />
                                    </th>
                                    <th className="py-4 px-6">Beneficiary Name</th>
                                    <th className="py-4 px-6">Beneficiary ID</th>
                                    <th className="py-4 px-6">Activity</th>
                                    <th className="py-4 px-6">Village / GP</th>
                                    <th className="py-4 px-6">Completion Status</th>
                                    <th className="py-4 px-6 text-right">Action</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-50 dark:divide-gray-800 text-xs font-medium">
                                {filteredEligible.map((item) => {
                                    const isSelected = selectedBeneficiaryIds.has(item.beneficiaryId);
                                    return (
                                        <tr key={item.uuid + item.beneficiaryId} className="hover:bg-gray-50/50 dark:hover:bg-gray-900/30 transition-colors">
                                            <td className="py-4 px-4">
                                                <input 
                                                    type="checkbox"
                                                    checked={isSelected}
                                                    onChange={() => {
                                                        const next = new Set(selectedBeneficiaryIds);
                                                        if (next.has(item.beneficiaryId)) next.delete(item.beneficiaryId);
                                                        else next.add(item.beneficiaryId);
                                                        setSelectedBeneficiaryIds(next);
                                                    }}
                                                    className="rounded border-gray-300"
                                                />
                                            </td>
                                            <td className="py-4 px-6 font-bold text-gray-900 dark:text-white">{item.beneficiaryName}</td>
                                            <td className="py-4 px-6 font-mono text-gray-500">{item.beneficiaryId}</td>
                                            <td className="py-4 px-6">
                                                <span className="px-2.5 py-1 bg-indigo-50 dark:bg-indigo-900/40 text-indigo-600 rounded-lg text-[10px] font-black uppercase">
                                                    {item.activityName}
                                                </span>
                                            </td>
                                            <td className="py-4 px-6 text-gray-500">{item.village} ({item.gp})</td>
                                            <td className="py-4 px-6">
                                                <span className="text-emerald-600 font-bold flex items-center gap-1.5">
                                                    <CheckCircle2 size={14} /> Verified Completed
                                                </span>
                                            </td>
                                            <td className="py-4 px-6 text-right">
                                                {item.isGenerated ? (
                                                    <div className="flex items-center justify-end gap-2">
                                                        <button 
                                                            onClick={() => openPortalAckLetter(item.acknowledgement)}
                                                            className="px-3 py-1.5 bg-gray-100 hover:bg-gray-200 dark:bg-gray-700 text-indigo-600 rounded-xl text-xs font-bold uppercase transition-colors flex items-center gap-1.5"
                                                            title="View Telugu Letter Preview"
                                                        >
                                                            <Eye size={13} /> View Letter
                                                        </button>
                                                        <button 
                                                            onClick={() => downloadA4LetterDirect(item.acknowledgement)}
                                                            className="px-3 py-1.5 bg-indigo-50 hover:bg-indigo-600 hover:text-white text-indigo-600 rounded-xl text-xs font-bold uppercase transition-colors flex items-center gap-1.5 shadow-sm"
                                                            title="Download Official A4 PDF"
                                                        >
                                                            <Download size={13} /> Download PDF
                                                        </button>
                                                    </div>
                                                ) : (
                                                    <button 
                                                        onClick={() => handleGenerate(item)}
                                                        className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold uppercase transition-colors shadow-sm"
                                                    >
                                                        Generate Letter
                                                    </button>
                                                )}
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}

            {/* TAB 3: GENERATED LETTERS */}
            {!loading && selectedTab === "generate" && (
                <div className="bg-white dark:bg-gray-800 p-8 rounded-3xl shadow-sm border border-gray-100 dark:border-gray-700 space-y-6">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div>
                            <h3 className="text-lg font-black text-gray-900 dark:text-white uppercase tracking-tight">Generated Acknowledgement Records</h3>
                            <p className="text-xs text-gray-500 font-medium">Linked with Submission UUID & ready for download or search</p>
                        </div>
                        <div className="flex items-center gap-2 flex-wrap">
                            {selectedAckIds.size > 0 ? (
                                <>
                                    <button
                                        onClick={() => {
                                            const selectedItems = filteredAcknowledgements.filter(a => selectedAckIds.has(a.id));
                                            handleBatchDownload(selectedItems, 'combined');
                                        }}
                                        className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold uppercase transition-all shadow-md flex items-center gap-1.5"
                                        title="Download all selected letters in one multi-page PDF"
                                    >
                                        <Download size={13} /> Combined PDF ({selectedAckIds.size})
                                    </button>
                                    <button
                                        onClick={() => {
                                            const selectedItems = filteredAcknowledgements.filter(a => selectedAckIds.has(a.id));
                                            handleBatchDownload(selectedItems, 'zip');
                                        }}
                                        className="px-3.5 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-xl text-xs font-bold uppercase transition-all shadow-md flex items-center gap-1.5"
                                        title="Download all selected letters as individual PDFs in a ZIP archive"
                                    >
                                        <Archive size={13} /> ZIP ({selectedAckIds.size})
                                    </button>
                                    <button
                                        onClick={() => {
                                            const selectedItems = filteredAcknowledgements.filter(a => selectedAckIds.has(a.id));
                                            handleBatchDownload(selectedItems, 'print');
                                        }}
                                        className="px-3.5 py-2 bg-gray-100 hover:bg-gray-200 dark:bg-gray-700 text-gray-800 dark:text-white rounded-xl text-xs font-bold uppercase transition-all flex items-center gap-1.5"
                                        title="Print all selected letters"
                                    >
                                        <Printer size={13} /> Print ({selectedAckIds.size})
                                    </button>
                                    <button
                                        onClick={() => setSelectedAckIds(new Set())}
                                        className="px-3 py-2 text-xs font-bold text-gray-400 hover:text-red-500 uppercase transition-colors"
                                    >
                                        Clear
                                    </button>
                                </>
                            ) : filteredAcknowledgements.length > 0 ? (
                                <>
                                    <button
                                        onClick={() => handleBatchDownload(filteredAcknowledgements, 'combined')}
                                        className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold uppercase transition-all shadow-md flex items-center gap-1.5"
                                        title="Download all generated letters in one multi-page PDF"
                                    >
                                        <Download size={13} /> Download All ({filteredAcknowledgements.length}) Combined PDF
                                    </button>
                                    <button
                                        onClick={() => handleBatchDownload(filteredAcknowledgements, 'zip')}
                                        className="px-3.5 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-xl text-xs font-bold uppercase transition-all shadow-md flex items-center gap-1.5"
                                        title="Download all generated letters as a ZIP file"
                                    >
                                        <Archive size={13} /> Download All ZIP
                                    </button>
                                    <span className="px-3 py-2 bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 rounded-xl text-xs font-black uppercase tracking-wider">
                                        Total: {filteredAcknowledgements.length}
                                    </span>
                                </>
                            ) : null}
                        </div>
                    </div>

                    {/* Search Bar for Searching by Acknowledgement ID or UUID */}
                    <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-2">
                        <div className="relative w-full sm:w-96">
                            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                            <input
                                type="text"
                                placeholder="Search by Acknowledgement ID (P1198-...), UUID, Name, Ben ID..."
                                value={ackSearchQuery}
                                onChange={(e) => setAckSearchQuery(e.target.value)}
                                className="w-full pl-12 pr-4 py-2.5 bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl text-xs font-bold focus:ring-2 focus:ring-indigo-500 outline-none"
                            />
                        </div>
                        {ackSearchQuery && (
                            <div className="flex items-center gap-2">
                                <span className="text-xs text-indigo-600 font-bold">
                                    Found {filteredAcknowledgements.length} of {acknowledgements.length} records
                                </span>
                                <button 
                                    onClick={() => setAckSearchQuery("")}
                                    className="text-xs text-gray-400 hover:text-red-500 font-bold"
                                >
                                    Clear Search
                                </button>
                            </div>
                        )}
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
                                                    setSelectedAckIds(new Set(filteredAcknowledgements.map(a => a.id)));
                                                } else {
                                                    setSelectedAckIds(new Set());
                                                }
                                            }}
                                            checked={selectedAckIds.size === filteredAcknowledgements.length && filteredAcknowledgements.length > 0}
                                            className="rounded border-gray-300"
                                        />
                                    </th>
                                    <th className="py-4 px-6">Ack Number</th>
                                    <th className="py-4 px-6">Linked UUID</th>
                                    <th className="py-4 px-6">Beneficiary Name</th>
                                    <th className="py-4 px-6">Beneficiary ID</th>
                                    <th className="py-4 px-6">Activity</th>
                                    <th className="py-4 px-6">Generated Date</th>
                                    <th className="py-4 px-6 text-right">Actions</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-50 dark:divide-gray-800 text-xs font-medium">
                                {filteredAcknowledgements.length === 0 ? (
                                    <tr>
                                        <td colSpan={8} className="py-8 text-center text-gray-400">
                                            {ackSearchQuery ? `No records found matching "${ackSearchQuery}"` : "No acknowledgements generated yet."}
                                        </td>
                                    </tr>
                                ) : (
                                    filteredAcknowledgements.map((ack) => {
                                        const isSelected = selectedAckIds.has(ack.id);
                                        return (
                                            <tr key={ack.id} className="hover:bg-gray-50/50 dark:hover:bg-gray-900/30 transition-colors">
                                                <td className="py-4 px-4">
                                                    <input 
                                                        type="checkbox"
                                                        checked={isSelected}
                                                        onChange={() => {
                                                            const next = new Set(selectedAckIds);
                                                            if (next.has(ack.id)) next.delete(ack.id);
                                                            else next.add(ack.id);
                                                            setSelectedAckIds(next);
                                                        }}
                                                        className="rounded border-gray-300"
                                                    />
                                                </td>
                                                <td className="py-4 px-6 font-mono font-bold text-indigo-600">
                                                    <div className="flex items-center gap-1.5">
                                                        <span>{ack.acknowledgement_number}</span>
                                                        <button 
                                                            onClick={() => copyToClipboard(ack.acknowledgement_number, `ack-${ack.id}`)}
                                                            className="text-gray-400 hover:text-indigo-600 p-1 transition-colors"
                                                            title="Copy Acknowledgement Number"
                                                        >
                                                            {copiedKey === `ack-${ack.id}` ? <Check size={12} className="text-emerald-500" /> : <Copy size={12} />}
                                                        </button>
                                                    </div>
                                                </td>
                                                <td className="py-4 px-6 font-mono text-[11px] text-gray-500">
                                                    <div className="flex items-center gap-1.5" title={ack.activity_status_UUID || ack.beneficiary_id}>
                                                        <span className="max-w-[130px] truncate">{ack.activity_status_UUID || ack.beneficiary_id || '-'}</span>
                                                        {(ack.activity_status_UUID || ack.beneficiary_id) && (
                                                            <button 
                                                                onClick={() => copyToClipboard(ack.activity_status_UUID || ack.beneficiary_id, `uuid-${ack.id}`)}
                                                                className="text-gray-400 hover:text-indigo-600 p-1 transition-colors"
                                                                title="Copy Linked UUID"
                                                            >
                                                                {copiedKey === `uuid-${ack.id}` ? <Check size={12} className="text-emerald-500" /> : <Copy size={12} />}
                                                            </button>
                                                        )}
                                                    </div>
                                                </td>
                                                <td className="py-4 px-6 font-bold text-gray-900 dark:text-white">{ack.beneficiary_name}</td>
                                                <td className="py-4 px-6 font-mono text-gray-500">{ack.beneficiary_id}</td>
                                                <td className="py-4 px-6">
                                                    <span className="px-2.5 py-1 bg-indigo-50 dark:bg-indigo-900/40 text-indigo-600 rounded-lg text-[10px] font-black uppercase">
                                                        {ack.activity_name}
                                                    </span>
                                                </td>
                                                <td className="py-4 px-6 text-gray-500">{new Date(ack.created_at).toLocaleDateString()}</td>
                                                <td className="py-4 px-6 text-right">
                                                    <div className="flex items-center justify-end gap-2">
                                                        <button 
                                                            onClick={() => openPortalAckLetter(ack)}
                                                            className="px-3 py-1.5 bg-gray-100 hover:bg-gray-200 dark:bg-gray-700 text-indigo-600 rounded-xl text-xs font-bold uppercase transition-colors flex items-center gap-1.5"
                                                            title="View Telugu Letter Preview"
                                                        >
                                                            <Eye size={13} /> View Letter
                                                        </button>
                                                        <button 
                                                            onClick={() => downloadA4LetterDirect(ack)}
                                                            className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold uppercase transition-colors flex items-center gap-1.5 shadow-sm"
                                                            title="Download Official A4 PDF"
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

            {/* TAB 4: TRACKING */}
            {!loading && selectedTab === "tracking" && (
                <div className="bg-white dark:bg-gray-800 p-8 rounded-3xl shadow-sm border border-gray-100 dark:border-gray-700 space-y-6">
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                        <div>
                            <h3 className="text-lg font-black text-gray-900 dark:text-white uppercase tracking-tight">Hard-Copy Office Receipt & Consent Tracker</h3>
                            <p className="text-xs text-gray-500 font-medium">
                                Record returned signed physical copies, upload/view scanned PDFs & photos, and track voluntary photography consent
                            </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                            <span className="px-3 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 text-[11px] font-black uppercase tracking-wider border border-emerald-200 dark:border-emerald-800">
                                {scannedCopiesCount} / {acknowledgements.length} Scanned Copies Stored
                            </span>
                            <div className="relative">
                                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                                <input
                                    type="text"
                                    value={trackingSearchQuery}
                                    onChange={(e) => setTrackingSearchQuery(e.target.value)}
                                    placeholder="Search Ack No, Name, Village..."
                                    className="pl-8 pr-3 py-2 bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl text-xs font-medium text-gray-900 dark:text-white focus:ring-2 focus:ring-indigo-500 outline-none w-56"
                                />
                            </div>
                            <select
                                value={trackingScanFilter}
                                onChange={(e) => setTrackingScanFilter(e.target.value as "ALL" | "SCANNED" | "PENDING")}
                                className="px-3 py-2 bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl text-xs font-bold text-gray-700 dark:text-gray-200"
                            >
                                <option value="ALL">All Records ({acknowledgements.length})</option>
                                <option value="SCANNED">Scanned Uploaded ({scannedCopiesCount})</option>
                                <option value="PENDING">Pending Scan ({Math.max(0, acknowledgements.length - scannedCopiesCount)})</option>
                            </select>
                        </div>
                    </div>

                    <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse">
                            <thead>
                                <tr className="border-b border-gray-100 dark:border-gray-700 text-[10px] font-black uppercase text-gray-400 tracking-wider">
                                    <th className="py-4 px-5">Ack Number</th>
                                    <th className="py-4 px-5">Beneficiary</th>
                                    <th className="py-4 px-5">Activity</th>
                                    <th className="py-4 px-5">Hard-Copy Status</th>
                                    <th className="py-4 px-5">Scanned Copy</th>
                                    <th className="py-4 px-5">Photography Consent</th>
                                    <th className="py-4 px-5 text-right">Actions</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-50 dark:divide-gray-800 text-xs font-medium">
                                {filteredTrackingAcks.length === 0 ? (
                                    <tr>
                                        <td colSpan={7} className="py-10 text-center text-gray-400">
                                            No acknowledgement records match the current filter.
                                        </td>
                                    </tr>
                                ) : (
                                    filteredTrackingAcks.map((ack) => {
                                        const isUploadingThis = uploadingAckId === ack.id;
                                        const hasScan = Boolean(ack.scanned_copy_url);
                                        return (
                                            <tr key={ack.id} className="hover:bg-gray-50/50 dark:hover:bg-gray-900/30 transition-colors">
                                                <td className="py-4 px-5 font-mono font-bold text-indigo-600">{ack.acknowledgement_number}</td>
                                                <td className="py-4 px-5">
                                                    <div className="font-bold text-gray-900 dark:text-white">{ack.beneficiary_name}</div>
                                                    <div className="text-[10px] text-gray-400 font-mono">{ack.village} • {ack.beneficiary_id}</div>
                                                </td>
                                                <td className="py-4 px-5">
                                                    <span className="px-2.5 py-1 bg-indigo-50 dark:bg-indigo-900/40 text-indigo-600 dark:text-indigo-300 rounded-lg text-[10px] font-black uppercase">
                                                        {ack.activity_name}
                                                    </span>
                                                </td>
                                                <td className="py-4 px-5">
                                                    <span className={`px-3 py-1 rounded-full text-[10px] font-black uppercase ${ack.hard_copy_status === "RECEIVED" || ack.hard_copy_status === "VERIFIED" ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-700"}`}>
                                                        {ack.hard_copy_status}
                                                    </span>
                                                    {ack.received_date && (
                                                        <div className="text-[10px] text-gray-400 mt-1">
                                                            {new Date(ack.received_date).toLocaleDateString()}
                                                        </div>
                                                    )}
                                                </td>
                                                <td className="py-4 px-5">
                                                    {hasScan ? (
                                                        <div className="flex flex-col gap-1">
                                                            <div className="flex items-center gap-1.5">
                                                                <button
                                                                    onClick={() => setPreviewScannedDoc({
                                                                        url: ack.scanned_copy_url!,
                                                                        name: ack.scanned_copy_name || "Signed_Acknowledgement.pdf",
                                                                        mime: ack.scanned_copy_mime,
                                                                        beneficiaryName: ack.beneficiary_name,
                                                                        ackNumber: ack.acknowledgement_number,
                                                                        driveUrl: ack.google_drive_url,
                                                                        uploadedBy: ack.scanned_uploaded_by || ack.received_by || undefined,
                                                                        uploadedAt: ack.scanned_uploaded_at || ack.received_date || undefined
                                                                    })}
                                                                    className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-[11px] font-bold flex items-center gap-1.5 shadow-sm transition-colors"
                                                                    title="View Uploaded Scanned Copy"
                                                                >
                                                                    <Eye size={12} /> View Scan
                                                                </button>
                                                                <label
                                                                    className="px-2.5 py-1.5 bg-gray-100 hover:bg-gray-200 dark:bg-gray-700 text-gray-700 dark:text-gray-200 rounded-xl text-[10px] font-bold cursor-pointer flex items-center gap-1 transition-colors"
                                                                    title="Replace Scanned Copy"
                                                                >
                                                                    <Upload size={11} />
                                                                    <span>{isUploadingThis ? "..." : "Replace"}</span>
                                                                    <input
                                                                        type="file"
                                                                        accept=".pdf,.jpg,.jpeg,.png,.webp"
                                                                        className="hidden"
                                                                        disabled={isUploadingThis}
                                                                        onChange={(e) => {
                                                                            const f = e.target.files?.[0];
                                                                            if (f) handleUploadScannedCopyForAck(ack, f);
                                                                            e.target.value = "";
                                                                        }}
                                                                    />
                                                                </label>
                                                            </div>
                                                            <span className="text-[10px] text-emerald-700 dark:text-emerald-400 font-semibold truncate max-w-[190px]" title={ack.scanned_copy_name}>
                                                                {ack.scanned_copy_name || "Uploaded Scan"}
                                                            </span>
                                                        </div>
                                                    ) : (
                                                        <label
                                                            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-bold cursor-pointer border border-dashed transition-colors ${
                                                                isUploadingThis
                                                                    ? "bg-indigo-50 text-indigo-400 border-indigo-200 cursor-wait"
                                                                    : "bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-700"
                                                            }`}
                                                        >
                                                            <Upload size={12} />
                                                            <span>{isUploadingThis ? "Uploading..." : "Upload Scan"}</span>
                                                            <input
                                                                type="file"
                                                                accept=".pdf,.jpg,.jpeg,.png,.webp"
                                                                className="hidden"
                                                                disabled={isUploadingThis}
                                                                onChange={(e) => {
                                                                    const f = e.target.files?.[0];
                                                                    if (f) handleUploadScannedCopyForAck(ack, f);
                                                                    e.target.value = "";
                                                                }}
                                                            />
                                                        </label>
                                                    )}
                                                </td>
                                                <td className="py-4 px-5">
                                                    <select
                                                        value={ack.photography_consent}
                                                        onChange={(e) => handleUpdateConsent(ack, e.target.value)}
                                                        className="bg-gray-50 dark:bg-gray-900 px-3 py-1.5 rounded-xl text-xs font-bold border border-gray-200 dark:border-gray-700"
                                                    >
                                                        <option value="NOT_RECORDED">Not Recorded</option>
                                                        <option value="YES">Yes</option>
                                                        <option value="NO">No</option>
                                                    </select>
                                                </td>
                                                <td className="py-4 px-5 text-right">
                                                    {ack.hard_copy_status !== "RECEIVED" && ack.hard_copy_status !== "VERIFIED" ? (
                                                        <button 
                                                            onClick={() => handleUpdateHardCopy(ack, "RECEIVED")}
                                                            className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-[11px] font-bold uppercase transition-colors"
                                                        >
                                                            Mark Received
                                                        </button>
                                                    ) : (
                                                        <span className="inline-flex items-center gap-1 text-xs text-emerald-600 font-bold">
                                                            <CheckCircle2 size={14} /> Received
                                                        </span>
                                                    )}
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

            {/* In-App Scanned Copy Viewer Modal */}
            {previewScannedDoc && (
                <div
                    className="fixed inset-0 z-[100001] bg-black/80 backdrop-blur-md flex items-center justify-center p-4 animate-fade-in"
                    onClick={() => setPreviewScannedDoc(null)}
                >
                    <div
                        className="bg-white dark:bg-gray-900 rounded-3xl p-6 max-w-4xl w-full h-[88vh] flex flex-col shadow-2xl border border-gray-200 dark:border-gray-800"
                        onClick={e => e.stopPropagation()}
                    >
                        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-gray-100 dark:border-gray-800">
                            <div>
                                <div className="flex items-center gap-2">
                                    <FileText className="text-indigo-600" size={18} />
                                    <h3 className="text-sm font-black uppercase tracking-tight text-gray-900 dark:text-white">
                                        Signed Scanned Acknowledgement Copy
                                    </h3>
                                </div>
                                <p className="text-xs text-gray-500 mt-0.5">
                                    <span className="font-bold text-gray-800 dark:text-gray-200">{previewScannedDoc.beneficiaryName}</span>
                                    {" • "}
                                    <span className="font-mono text-indigo-600">{previewScannedDoc.ackNumber}</span>
                                    {" • "}
                                    <span>{previewScannedDoc.name}</span>
                                    {previewScannedDoc.uploadedBy ? ` • Uploaded by ${previewScannedDoc.uploadedBy}` : ""}
                                </p>
                            </div>
                            <div className="flex items-center gap-2">
                                {previewScannedDoc.driveUrl && (
                                    <a
                                        href={previewScannedDoc.driveUrl}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="px-3.5 py-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 rounded-xl text-xs font-bold flex items-center gap-1.5"
                                    >
                                        <ExternalLink size={13} /> Google Drive
                                    </a>
                                )}
                                <a
                                    href={previewScannedDoc.url}
                                    download={previewScannedDoc.name}
                                    className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-sm"
                                >
                                    <Download size={13} /> Download Scan
                                </a>
                                <button
                                    onClick={() => setPreviewScannedDoc(null)}
                                    className="p-2 bg-gray-100 dark:bg-gray-800 rounded-full text-gray-500 hover:text-gray-900"
                                >
                                    <X size={18} />
                                </button>
                            </div>
                        </div>
                        <div className="flex-1 mt-4 rounded-2xl overflow-hidden bg-gray-50 dark:bg-gray-950 border border-gray-200 dark:border-gray-800 flex items-center justify-center">
                            {(previewScannedDoc.mime?.startsWith("image/") || /\.(jpg|jpeg|png|webp|gif)$/i.test(previewScannedDoc.name) || previewScannedDoc.url.startsWith("data:image/")) ? (
                                <img
                                    src={previewScannedDoc.url}
                                    alt={previewScannedDoc.name}
                                    className="max-w-full max-h-full object-contain"
                                />
                            ) : (
                                <iframe
                                    src={(() => {
                                        const url = previewScannedDoc.url;
                                        if (url.includes('/preview') || url.startsWith('/api/') || url.startsWith('data:') || url.startsWith('blob:')) return url;
                                        const fileMatch = url.match(/\/file\/d\/([a-zA-Z0-9_-]+)/);
                                        if (fileMatch && fileMatch[1]) return `https://drive.google.com/file/d/${fileMatch[1]}/preview`;
                                        return url;
                                    })()}
                                    title={previewScannedDoc.name}
                                    className="w-full h-full border-none"
                                />
                            )}
                        </div>
                    </div>
                </div>
            )}

            {/* Print Modal with Exact Letterhead Background from Google Docs */}
            {selectedAckForPrint && (
                <div className="fixed inset-0 z-[9999] bg-black/80 backdrop-blur-md flex items-center justify-center p-4 animate-fade-in modal-backdrop-print" onClick={() => setSelectedAckForPrint(null)}>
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
                                    onClick={() => printA4Letter("portal-ack-sheet")} 
                                    className="px-4 py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-800 rounded-xl text-xs font-bold uppercase flex items-center gap-2 shadow-sm"
                                >
                                    <Printer size={14} /> Print Letter
                                </button>
                                <button onClick={() => setSelectedAckForPrint(null)} className="p-2 bg-gray-100 rounded-full text-gray-500 hover:text-gray-900"><X size={18} /></button>
                            </div>
                        </div>

                        {/* Letterhead Container with Header, Content, Activity Photo and Footer (Strictly 1 A4 Page) */}
                        <div className="w-full overflow-x-auto pb-2">
                            <AcknowledgementLetterSheet
                                id="portal-ack-sheet"
                                item={selectedAckForPrint}
                                materials={modalMaterials.length > 0 ? modalMaterials : getIssuedMaterials(selectedAckForPrint)}
                                odkSubmissions={odkSubmissions}
                                beneficiaries={beneficiaries}
                            />
                        </div>
                    </div>
                </div>
            )}

            {/* Hidden Batch Render Staging Container */}
            {batchStagingItems.length > 0 && (
                <div 
                    id="portal-batch-render-container"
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
                            id={`portal-batch-sheet-${idx}`}
                            item={item}
                            materials={item.materials || getIssuedMaterials(item)}
                            odkSubmissions={odkSubmissions}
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
                                Generating Acknowledgement Letters
                            </h3>
                            <p className="text-xs text-gray-500 font-medium mt-1">
                                {batchProgress.statusText || `Processing ${batchProgress.current} of ${batchProgress.total}`}
                            </p>
                        </div>

                        {/* Progress Bar */}
                        <div className="w-full bg-gray-100 dark:bg-gray-800 rounded-full h-3 overflow-hidden p-0.5 border border-gray-200 dark:border-gray-700">
                            <div 
                                className="bg-indigo-600 h-full rounded-full transition-all duration-300"
                                style={{ width: `${Math.round((batchProgress.current / Math.max(batchProgress.total, 1)) * 100)}%` }}
                            />
                        </div>

                        <div className="flex justify-between items-center text-xs font-mono font-bold text-gray-400">
                            <span>{batchProgress.current} / {batchProgress.total} Letters</span>
                            <span>{Math.round((batchProgress.current / Math.max(batchProgress.total, 1)) * 100)}%</span>
                        </div>
                    </div>
                </div>
            )}

            <AcknowledgementMappingScriptModal
                isOpen={showAppsScriptModal}
                onClose={() => setShowAppsScriptModal(false)}
            />

        </div>
    );
};

export default BeneficiaryAcknowledgementPortal;
