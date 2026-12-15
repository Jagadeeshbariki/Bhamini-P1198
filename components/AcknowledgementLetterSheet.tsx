import React, { useState } from 'react';
import { LETTERHEAD_HEADER_BASE64, LETTERHEAD_FOOTER_BASE64 } from '../utils/letterheadImages';

interface AcknowledgementLetterSheetProps {
    id: string;
    item: any;
    materials?: any[];
    odkSubmissions?: any[];
    beneficiaries?: any[];
    className?: string;
    style?: React.CSSProperties;
}

const TELUGU_ASSET_LABELS: Record<string, string> = {
    "cement bags": "సిమెంట్ బస్తాలు (Cement Bags)",
    "j bolts (12_inc)": "జే బోల్ట్‌లు (J Bolts 12 Inch)",
    "mesh roll 4ft": "మెష్ రోల్ 4 అడుగులు (Mesh Roll 4ft)",
    "asbestos cement sheets 2m": "ఆస్బెస్టాస్ సిమెంట్ షీట్లు (Asbestos Cement Sheets 2M)",
    "ridge sheet blue sheet": "రిడ్జ్ బ్లూ షీట్ (Ridge Sheet Blue Sheet)",
    "green shaded net": "గ్రీన్ షేడ్ నెట్ (Green Shaded Net)",
    "hammer grinders": "హామర్ గ్రైండర్ ప్రాసెసింగ్ యంత్రం (Hammer Grinders)",
    "bramhastram": "బ్రహ్మాస్త్రం జీవ ద్రావణం (Bramhastram)",
    "agniastram": "అగ్నిఅస్త్రం జీవ ద్రావణం (Agniastram)",
    "panchagavya": "పంచగవ్య జీవ ద్రావణం (Panchagavya)",
    "bio stimulant": "బయో స్టిమ్యులెంట్ (Bio Stimulant)",
    "seeds": "నాణ్యమైన విత్తనాలు (Quality Seeds)"
};

export const getAssetDisplayLabel = (mat: any): { title: string } => {
    if (!mat) return { title: "Activity Material / Asset" };
    const rawLabel = String(mat.label || mat.title || mat.name || "").trim();
    const lower = rawLabel.toLowerCase();
    if (TELUGU_ASSET_LABELS[lower]) {
        return { title: TELUGU_ASSET_LABELS[lower] };
    }
    if (mat.labelTe && mat.label && !String(mat.labelTe).includes(String(mat.label))) {
        return { title: `${mat.labelTe} (${mat.label})` };
    }
    if (mat.labelTe) {
        return { title: mat.labelTe };
    }
    if (rawLabel) {
        return { title: rawLabel };
    }
    return { title: "Activity Material / Asset" };
};

function flattenSubmissionObject(obj: any): Record<string, any> {
    const flatData: Record<string, any> = {};
    const flatten = (curr: any, prefix = '') => {
        if (curr && typeof curr === 'object' && !Array.isArray(curr)) {
            Object.keys(curr).forEach(k => {
                const newKey = prefix ? `${prefix}/${k}` : k;
                flatData[newKey] = curr[k];
                flatData[newKey.replace(/\//g, '.')] = curr[k];
                flatData[newKey.replace(/\//g, '_')] = curr[k];
                flatData[newKey.replace(/\//g, '-')] = curr[k];
                flatten(curr[k], newKey);
            });
        }
    };
    flatten(obj);
    return flatData;
}

function findValueInFlat(flatData: Record<string, any>, keywords: string[]): any {
    for (const kw of keywords) {
        if (flatData[kw] !== undefined && flatData[kw] !== null && flatData[kw] !== '') return flatData[kw];
    }
    const allKeys = Object.keys(flatData);
    for (const kw of keywords) {
        const lowerKw = kw.toLowerCase();
        const match = allKeys.find(k => k.toLowerCase().endsWith(lowerKw));
        if (match && flatData[match] !== undefined && flatData[match] !== null && flatData[match] !== '') return flatData[match];
    }
    for (const kw of keywords) {
        const lowerKw = kw.toLowerCase();
        const match = allKeys.find(k => k.toLowerCase().includes(lowerKw));
        if (match && flatData[match] !== undefined && flatData[match] !== null && flatData[match] !== '') return flatData[match];
    }
    return '';
}

function isDirectImageUrl(val: string): boolean {
    if (!val) return false;
    const s = val.trim();
    return s.startsWith('/api/odk/image') || s.startsWith('http://') || s.startsWith('https://') || s.startsWith('data:image/');
}

function isLikelyImageFilename(val: string): boolean {
    if (!val) return false;
    const s = val.trim();
    if (isDirectImageUrl(s)) return true;
    return /\.(jpg|jpeg|png|webp|gif)$/i.test(s);
}

function buildStatusImageUrl(submissionId: string, filename: string): string {
    const cleanFile = String(filename || '').trim();
    if (!cleanFile) return '';
    if (isDirectImageUrl(cleanFile)) return cleanFile;
    const cleanSub = String(submissionId || '').trim();
    if (!cleanSub) return '';
    return `/api/odk/image?submissionId=${encodeURIComponent(cleanSub)}&filename=${encodeURIComponent(cleanFile)}&form=Status`;
}

function extractSubmissionUuid(obj: any): string {
    if (!obj || typeof obj !== 'object') return '';
    return String(
        obj.__id ||
        obj['meta/instanceID'] ||
        obj.meta?.instanceID ||
        obj.instanceID ||
        obj.KEY ||
        obj.activity_status_UUID ||
        obj.submissionId ||
        obj.uuid ||
        ''
    ).trim();
}

function extractPhotoFilenameFromObject(obj: any): string {
    if (!obj || typeof obj !== 'object') return '';
    const directCandidates = [
        obj.status_of_activity?.completed_img,
        obj['status_of_activity/completed_img'],
        obj['status_of_activity-completed_img'],
        obj['status_of_activity_completed_img'],
        obj.completed_img,
        obj.completedImg,
        obj.activityPhoto,
        obj.work_photo,
        obj.photo,
        obj.image
    ];
    for (const c of directCandidates) {
        if (typeof c === 'string' && isLikelyImageFilename(c)) {
            return c.trim();
        }
    }

    const flat = flattenSubmissionObject(obj);
    const val = findValueInFlat(flat, [
        'status_of_activity/completed_img',
        'status_of_activity.completed_img',
        'completed_img',
        'completed_photo',
        'work_photo',
        'activity_photo',
        '_img',
        'photo',
        'image'
    ]);
    if (typeof val === 'string' && isLikelyImageFilename(val)) {
        return val.trim();
    }
    return '';
}

function extractCompletionDateFromObject(obj: any): string {
    if (!obj || typeof obj !== 'object') return '';
    const flat = flattenSubmissionObject(obj);
    const val = findValueInFlat(flat, [
        'status_of_activity/completion_date',
        'status_of_activity.completion_date',
        'completion_date',
        'date_work_completed',
        'benefitDate',
        'date_of_completion'
    ]);
    return val ? String(val).trim() : '';
}

function normalizeIdToken(val: any): string {
    return String(val || '').trim().toLowerCase().replace(/^uuid:/, '');
}

function normalizeTextToken(val: any): string {
    return String(val || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

export function resolveActivityStatusPhoto(
    item: any,
    odkSubmissions: any[] = []
): { photoUrl: string; completionDate: string } {
    if (!item) return { photoUrl: '', completionDate: '' };

    // 1. Direct URL already attached on item (e.g., ActivityStatusDashboard or Portal eligibleRecords)
    const directUrlCandidates = [
        item.photo,
        item.completedImgUrl,
        item.activityPhotoUrl,
        item.completed_img_url
    ];
    let directPhotoUrl = '';
    for (const candidate of directUrlCandidates) {
        if (typeof candidate === 'string' && isDirectImageUrl(candidate)) {
            directPhotoUrl = candidate.trim();
            break;
        }
    }

    let directCompletionDate = String(
        item.completionDate ||
        item.completion_date ||
        item.benefitDate ||
        ''
    ).trim();

    // 2. Check if item.raw or item itself has completed_img + submission UUID
    if (!directPhotoUrl && item.raw) {
        const rawUuid = extractSubmissionUuid(item.raw) || extractSubmissionUuid(item);
        const rawFile = extractPhotoFilenameFromObject(item.raw);
        if (rawFile) {
            directPhotoUrl = buildStatusImageUrl(rawUuid, rawFile);
        }
        if (!directCompletionDate) {
            directCompletionDate = extractCompletionDateFromObject(item.raw);
        }
    }

    if (!directPhotoUrl) {
        const itemUuid = extractSubmissionUuid(item);
        const itemFile = extractPhotoFilenameFromObject(item);
        if (itemFile) {
            directPhotoUrl = buildStatusImageUrl(itemUuid, itemFile);
        }
    }

    if (directPhotoUrl) {
        return { photoUrl: directPhotoUrl, completionDate: directCompletionDate };
    }

    // 3. Search across ODK Status submissions with prioritized matching
    if (!odkSubmissions || odkSubmissions.length === 0) {
        return { photoUrl: '', completionDate: directCompletionDate };
    }

    const itemUuid = normalizeIdToken(
        item.activity_status_UUID || item.uuid || item.submissionId || item.__id || ''
    );
    const itemIdSet = new Set(
        [
            item['beneficiary_details-beneficiary_adhaar'],
            item['beneficiary_details/beneficiary_adhaar'],
            item.beneficiary_adhaar,
            item.beneficiaryAdhaar,
            item.aadhaar,
            item.adhaar,
            item.beneficiary_id,
            item.beneficiaryId,
            item.farmer_id,
            item.farmerId,
            item.hh_id,
            item.hhId,
            item.householdId
        ]
            .map(v => normalizeIdToken(v))
            .filter(v => v && v !== '-' && v !== 'n/a')
    );
    const itemName = normalizeTextToken(
        item.beneficiary_name || item.beneficiaryName || item.farmer_name || item.farmerName || item.beneficiary || item.name || ''
    );
    const itemVillage = normalizeTextToken(item.village || '');
    const itemActivity = normalizeTextToken(item.activity_name || item.activityName || item.activity || '');

    let bestScore = -1;
    let bestPhotoUrl = '';
    let bestDate = directCompletionDate;

    for (const sub of odkSubmissions) {
        if (!sub || typeof sub !== 'object') continue;
        const subUuidRaw = extractSubmissionUuid(sub);
        const subUuidNorm = normalizeIdToken(subUuidRaw);
        const flat = flattenSubmissionObject(sub);

        const subIds = [
            findValueInFlat(flat, [
                'beneficiary_details-beneficiary_adhaar',
                'beneficiary_details/beneficiary_adhaar',
                'beneficiary_details_beneficiary_adhaar',
                'beneficiary_adhaar',
                'beneficiary_aadhaar',
                'adhaar',
                'aadhaar_number'
            ]),
            findValueInFlat(flat, ['farmer_id', 'farmerId', 'hh_id', 'hhid', 'household_id']),
            findValueInFlat(flat, ['beneficiary_id', 'beneficiaryId', 'ben_id'])
        ]
            .map(v => normalizeIdToken(v))
            .filter(v => v && v !== '-' && v !== 'n/a');

        const subName = normalizeTextToken(
            findValueInFlat(flat, ['beneficiary_details-beneficiary_name', 'beneficiary_name', 'name', 'farmer_name'])
        );
        const subVillage = normalizeTextToken(
            findValueInFlat(flat, ['basic_info/village', 'basic_info-village', 'village', 'habitation'])
        );
        const subActivity = normalizeTextToken(
            findValueInFlat(flat, ['basic_info/activity', 'basic_info-activity', 'activity', 'work'])
        );

        const matchesUuid = Boolean(
            itemUuid && subUuidNorm && (itemUuid === subUuidNorm || subUuidNorm.includes(itemUuid) || itemUuid.includes(subUuidNorm))
        );
        const matchesId = subIds.some(id => itemIdSet.has(id));
        const matchesName = Boolean(itemName && subName && (itemName === subName || subName.includes(itemName) || itemName.includes(subName)));
        const matchesVillage = Boolean(itemVillage && subVillage && (itemVillage === subVillage || subVillage.includes(itemVillage) || itemVillage.includes(subVillage)));
        const matchesActivity = Boolean(itemActivity && subActivity && (itemActivity === subActivity || subActivity.includes(itemActivity) || itemActivity.includes(subActivity)));

        let score = 0;
        if (matchesUuid) {
            score = 100;
        } else if (matchesId && matchesActivity) {
            score = 85;
        } else if (matchesId) {
            score = 65;
        } else if (matchesName && matchesVillage && matchesActivity) {
            score = 50;
        } else if (matchesName && matchesVillage) {
            score = 35;
        } else if (matchesName && matchesActivity) {
            score = 25;
        }

        if (score <= 0) continue;

        const file = extractPhotoFilenameFromObject(sub);
        const photoUrl = file ? buildStatusImageUrl(subUuidRaw, file) : '';
        const effectiveScore = photoUrl ? score + 5 : score;

        if (effectiveScore > bestScore) {
            bestScore = effectiveScore;
            if (photoUrl) {
                bestPhotoUrl = photoUrl;
            }
            const subDate = extractCompletionDateFromObject(sub);
            if (subDate) {
                bestDate = subDate;
            }
            if (matchesUuid && bestPhotoUrl) {
                break;
            }
        }
    }

    return {
        photoUrl: bestPhotoUrl,
        completionDate: bestDate
    };
}

export function enrichWithOdkAdhaar(item: any, odkSubmissions: any[] = [], beneficiaries: any[] = []): any {
    if (!item) return item;

    const hhIdCandidates = [
        item.farmerId,
        item.farmer_id,
        item.hhId,
        item.hh_id,
        item.householdId,
        item.beneficiary_id,
        item.beneficiaryId
    ].filter(Boolean).map(s => String(s).trim());

    const nameCandidate = String(item.beneficiary_name || item.beneficiaryName || item.beneficiary || item.name || '').trim().toLowerCase();
    const uuidCandidate = String(item.activity_status_UUID || item.uuid || item.submissionId || '').trim();

    let foundAdhaar = '';

    // 1. Search in ODK Submissions (Activity Status Table) for beneficiary_details-beneficiary_adhaar
    if (odkSubmissions && odkSubmissions.length > 0) {
        for (const sub of odkSubmissions) {
            const flatData = flattenSubmissionObject(sub);
            const subUuid = extractSubmissionUuid(sub);
            const subFarmerId = String(findValueInFlat(flatData, ['farmer_id', 'farmerId', 'hh_id', 'hhid', 'household_id'])).trim();
            const subName = String(findValueInFlat(flatData, ['beneficiary_details-beneficiary_name', 'beneficiary_name', 'name', 'farmer_name'])).trim().toLowerCase();
            const subAdhaar = String(findValueInFlat(flatData, [
                'beneficiary_details-beneficiary_adhaar',
                'beneficiary_details/beneficiary_adhaar',
                'beneficiary_details_beneficiary_adhaar',
                'beneficiary_adhaar',
                'beneficiary_aadhaar',
                'adhaar',
                'aadhaar_number'
            ])).trim();

            if (subAdhaar) {
                const matchesUuid = uuidCandidate && subUuid && (uuidCandidate === subUuid || subUuid.includes(uuidCandidate) || uuidCandidate.includes(subUuid));
                const matchesHhId = hhIdCandidates.some(id => subFarmerId && id === subFarmerId);
                const matchesName = nameCandidate && subName && (nameCandidate === subName || subName.includes(nameCandidate) || nameCandidate.includes(subName));

                if (matchesUuid || matchesHhId || matchesName) {
                    foundAdhaar = subAdhaar;
                    break;
                }
            }
        }
    }

    // 2. Search in Master Beneficiaries List
    if (!foundAdhaar && beneficiaries && beneficiaries.length > 0) {
        for (const b of beneficiaries) {
            const bId = String(b.beneficiaryId || b.adhaar || '').trim();
            const bName = String(b.name || '').trim().toLowerCase();
            const bHhId = String(b.hhId || b.farmerId || '').trim();

            if (bId) {
                const matchesHhId = hhIdCandidates.some(id => bHhId && id === bHhId);
                const matchesName = nameCandidate && bName && nameCandidate === bName;
                if (matchesHhId || matchesName) {
                    foundAdhaar = bId;
                    break;
                }
            }
        }
    }

    if (foundAdhaar) {
        return {
            ...item,
            beneficiaryAdhaar: foundAdhaar,
            beneficiary_adhaar: foundAdhaar,
            'beneficiary_details-beneficiary_adhaar': foundAdhaar
        };
    }

    return item;
}

export function resolveSmartIds(item: any, odkSubmissions: any[] = [], beneficiaries: any[] = []): { hhId: string; benId: string; benName: string } {
    if (!item) return { hhId: '-', benId: '-', benName: 'Beneficiary' };

    const enrichedItem = (odkSubmissions.length > 0 || beneficiaries.length > 0)
        ? enrichWithOdkAdhaar(item, odkSubmissions, beneficiaries)
        : item;

    const benName =
        enrichedItem.beneficiary_name ||
        enrichedItem.beneficiaryName ||
        enrichedItem.farmer_name ||
        enrichedItem.farmerName ||
        enrichedItem.beneficiary ||
        enrichedItem.name ||
        'Beneficiary';

    const directBenAdhaar =
        enrichedItem['beneficiary_details-beneficiary_adhaar'] ||
        enrichedItem['beneficiary_details/beneficiary_adhaar'] ||
        enrichedItem['beneficiary_details_beneficiary_adhaar'] ||
        enrichedItem['beneficiary_adhaar'] ||
        enrichedItem.beneficiaryAdhaar ||
        enrichedItem.aadhaar ||
        enrichedItem.adhaar;

    const directHhId =
        enrichedItem.farmerId ||
        enrichedItem.farmer_id ||
        enrichedItem.hhId ||
        enrichedItem.hh_id ||
        enrichedItem.householdId ||
        enrichedItem.household_id;

    const directBenId =
        enrichedItem.beneficiary_id ||
        enrichedItem.beneficiaryId;

    const rawCandidates = [
        directBenAdhaar,
        directBenId,
        directHhId,
        enrichedItem.activity_status_UUID
    ].filter(Boolean).map(s => String(s).trim());

    let hhId = '-';
    let benId = '-';

    // 1. Strict digit matching: 13 digits = Household ID, 12 digits = Beneficiary ID
    for (const idStr of rawCandidates) {
        const cleanDigits = idStr.replace(/\D/g, '');
        if (cleanDigits.length === 13 && hhId === '-') {
            hhId = idStr;
        } else if (cleanDigits.length === 12 && benId === '-') {
            benId = idStr;
        }
    }

    // 2. Household ID fallback
    if (hhId === '-') {
        if (directHhId) {
            hhId = String(directHhId);
        }
    }

    // 3. Beneficiary ID fallback (NEVER SET benId = hhId IF hhId IS A 13-DIGIT HOUSEHOLD ID!)
    if (benId === '-') {
        if (directBenAdhaar) {
            benId = String(directBenAdhaar);
        } else if (directBenId) {
            const bStr = String(directBenId).trim();
            const bDigits = bStr.replace(/\D/g, '');
            if (bDigits.length !== 13 && bStr !== hhId) {
                benId = bStr;
            }
        }
    }

    // 4. Final check: ensure hhId and benId do NOT duplicate a 13-digit Household ID into Beneficiary ID
    if (benId !== '-' && hhId !== '-' && benId === hhId) {
        const cleanDigits = benId.replace(/\D/g, '');
        if (cleanDigits.length === 13) {
            benId = directBenAdhaar && String(directBenAdhaar) !== hhId ? String(directBenAdhaar) : '-';
        } else if (cleanDigits.length === 12) {
            hhId = directHhId && String(directHhId) !== benId ? String(directHhId) : '-';
        }
    }

    return { hhId, benId, benName };
}

function formatCompletionDate(rawDate: any): string {
    if (!rawDate) return new Date().toLocaleDateString('en-IN');
    const parsed = new Date(rawDate);
    if (Number.isNaN(parsed.getTime())) {
        return String(rawDate);
    }
    return parsed.toLocaleDateString('en-IN');
}

const AcknowledgementLetterSheet: React.FC<AcknowledgementLetterSheetProps> = ({
    id,
    item,
    materials = [],
    odkSubmissions = [],
    beneficiaries = [],
    className = "",
    style = {}
}) => {
    const resolvedPhoto = resolveActivityStatusPhoto(item, odkSubmissions);
    const activityPhotoUrl = resolvedPhoto.photoUrl;
    const [failedPhotoUrl, setFailedPhotoUrl] = useState<string | null>(null);

    if (!item) return null;

    const { hhId, benId, benName } = resolveSmartIds(item, odkSubmissions, beneficiaries);

    const ackNumber = item.acknowledgement_number ||
        `P1198-BHM-2026-${Math.abs(String(hhId !== '-' ? hhId : benId !== '-' ? benId : '0').split('').reduce((a, b) => ((a << 5) - a) + b.charCodeAt(0), 0)).toString().substring(0, 6)}`;

    const village = item.village || '-';
    const gp = item.gp || '-';
    const cluster = item.cluster || '-';
    const activityName = item.activity_name || item.activityName || item.activity || 'NS';
    const rawCompletionDate =
        resolvedPhoto.completionDate ||
        item.completionDate ||
        item.benefitDate ||
        item.created_at ||
        item.timestamp ||
        new Date().toISOString();
    const completionDateDisplay = formatCompletionDate(rawCompletionDate);

    // Fallback default material if none found
    const displayMaterials = (materials && materials.length > 0)
        ? materials
        : (item.materials && item.materials.length > 0)
            ? item.materials
            : [
                {
                    label: `${activityName} Work & Input Support Package`,
                    labelTe: `${activityName} పనులు & సహాయ సామాగ్రి ప్యాకేజీ`,
                    count: 1,
                    unit: "Unit"
                }
            ];

    const matCount = displayMaterials.length;
    const showPhoto = Boolean(activityPhotoUrl && failedPhotoUrl !== activityPhotoUrl);

    // Adaptive density so 1 to 16+ materials + Activity Status photo ALWAYS fit strictly on 1 single A4 page (794x1123 px)
    const isDense = matCount > 6;
    const isUltraDense = matCount > 10;
    const rowPad = isUltraDense ? "1.5px 4px" : isDense ? "2px 5px" : matCount > 4 ? "2.5px 6px" : "3.5px 7px";
    const rowFontSize = isUltraDense ? "8.5px" : isDense ? "9.5px" : matCount > 4 ? "10px" : "10.5px";
    const thPad = isUltraDense ? "2.5px 4px" : "3.5px 6px";
    const photoHeight = isUltraDense ? "96px" : isDense ? "106px" : "118px";
    const declFontSize = isUltraDense ? "9px" : isDense ? "9.5px" : "10px";
    const declLineHeight = isUltraDense ? 1.24 : 1.3;
    const sigLineHeight = isUltraDense ? "20px" : "24px";

    return (
        <div
            id={id}
            className={`mx-auto bg-white border border-gray-300 rounded-xl shadow-lg flex flex-col justify-between overflow-hidden a4-print-sheet print:border-none print:shadow-none print:rounded-none print:m-0 ${className}`}
            style={{
                width: "794px",
                minWidth: "794px",
                maxWidth: "794px",
                height: "1123px",
                minHeight: "1123px",
                maxHeight: "1123px",
                overflow: "hidden",
                boxSizing: "border-box",
                display: "flex",
                flexDirection: "column",
                justifyContent: "space-between",
                background: "#ffffff",
                ...style
            }}
        >
            {/* 1. Official Google Docs Letterhead Header (~156px at 794px width) */}
            <div className="w-full bg-white flex-shrink-0" style={{ width: "100%", flexShrink: 0, margin: 0, padding: 0 }}>
                <img
                    src={LETTERHEAD_HEADER_BASE64}
                    alt="HDFC Bank Parivartan – WASSAN Letterhead"
                    className="w-full block select-none"
                    style={{ width: "100%", maxWidth: "100%", height: "auto", display: "block", border: 0 }}
                />
            </div>

            {/* 2. Single-Page Content Area (strictly budgeted within ~820px between header & footer) */}
            <div
                className="a4-content-area text-gray-900 font-sans"
                style={{
                    padding: isUltraDense ? "4px 36px 4px 36px" : "6px 40px 5px 40px",
                    display: "flex",
                    flexDirection: "column",
                    flex: "1 1 auto",
                    minHeight: 0,
                    overflow: "hidden",
                    justifyContent: "space-between",
                    gap: isUltraDense ? "4px" : "6px",
                    boxSizing: "border-box"
                }}
            >
                {/* Ack Number and Date Header */}
                <div
                    style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        borderBottom: "1px solid #d1d5db",
                        paddingBottom: "4px",
                        fontSize: "10.5px",
                        flexShrink: 0
                    }}
                >
                    <span style={{ fontFamily: "monospace", color: "#1e1b4b", fontWeight: 900 }}>
                        రసీదు సంఖ్య (ACK NO): {ackNumber}
                    </span>
                    <span style={{ fontSize: "10.5px", fontWeight: "bold", color: "#111827" }}>
                        తేదీ (Date): {new Date().toLocaleDateString("te-IN")}
                    </span>
                </div>

                {/* Telugu Letter Title */}
                <div className="a4-title" style={{ textAlign: "center", margin: "1px 0", flexShrink: 0 }}>
                    <h2 style={{ fontSize: isUltraDense ? "13.5px" : "14.5px", fontWeight: 900, color: "#111827", margin: 0, lineHeight: 1.25 }}>
                        వస్తువుల స్వీకరణ, పనుల నిర్మాణం పూర్తి మరియు ఫోటోగ్రఫీ సమ్మతి పత్రం
                    </h2>
                    <p style={{ fontSize: "8.5px", fontWeight: "bold", color: "#4b5563", letterSpacing: "1px", margin: "2px 0 0 0", textTransform: "uppercase" }}>
                        HDFC Bank Parivartan - P1198
                    </p>
                </div>

                {/* Beneficiary Information + Activity Status Completion Photo Side-by-Side Card */}
                <div
                    className="a4-grid"
                    style={{
                        display: "flex",
                        flexDirection: "row",
                        alignItems: "stretch",
                        gap: "12px",
                        background: "#f9fafb",
                        border: "1px solid #e5e7eb",
                        borderRadius: "8px",
                        padding: isUltraDense ? "5px 9px" : "7px 11px",
                        flexShrink: 0,
                        boxSizing: "border-box"
                    }}
                >
                    {/* Left: Beneficiary Details Grid */}
                    <div
                        style={{
                            flex: 1,
                            minWidth: 0,
                            display: "grid",
                            gridTemplateColumns: "1fr 1fr",
                            gap: isUltraDense ? "3px 10px" : "4px 12px",
                            alignContent: "center",
                            fontSize: isUltraDense ? "10px" : "10.5px",
                            lineHeight: 1.32
                        }}
                    >
                        <div style={{ gridColumn: "1 / -1", borderBottom: "1px dashed #e5e7eb", paddingBottom: "3px" }}>
                            <span style={{ fontWeight: "bold", color: "#4b5563" }}>లబ్ధిదారుని పేరు (Name):</span>
                            <span style={{ fontWeight: 900, color: "#111827", marginLeft: "5px", fontSize: "11px" }}>{benName}</span>
                        </div>
                        <div>
                            <span style={{ fontWeight: "bold", color: "#4b5563" }}>గృహ ఐడి (HH ID):</span>
                            <span style={{ fontFamily: "monospace", fontWeight: "bold", color: "#111827", marginLeft: "4px" }}>{hhId}</span>
                        </div>
                        <div>
                            <span style={{ fontWeight: "bold", color: "#4b5563" }}>లబ్ధిదారుని ఐడి (Ben ID):</span>
                            <span style={{ fontFamily: "monospace", fontWeight: "bold", color: "#111827", marginLeft: "4px" }}>{benId}</span>
                        </div>
                        <div>
                            <span style={{ fontWeight: "bold", color: "#4b5563" }}>గ్రామం / పంచాయతీ:</span>
                            <span style={{ fontWeight: "bold", color: "#111827", marginLeft: "4px" }}>{village} / {gp}</span>
                        </div>
                        <div>
                            <span style={{ fontWeight: "bold", color: "#4b5563" }}>క్లస్టర్ (Cluster):</span>
                            <span style={{ fontWeight: "bold", color: "#111827", marginLeft: "4px" }}>{cluster}</span>
                        </div>
                        <div>
                            <span style={{ fontWeight: "bold", color: "#4b5563" }}>కార్యాచరణ (Activity):</span>
                            <span style={{ fontWeight: 900, color: "#312e81", marginLeft: "4px" }}>{activityName}</span>
                        </div>
                        <div>
                            <span style={{ fontWeight: "bold", color: "#4b5563" }}>పూర్తయిన తేదీ (Date):</span>
                            <span style={{ fontWeight: "bold", color: "#111827", marginLeft: "4px" }}>{completionDateDisplay}</span>
                        </div>
                    </div>

                    {/* Right: Beneficiary Activity Status Photo */}
                    {showPhoto && (
                        <div
                            data-activity-photo-box="true"
                            style={{
                                width: "184px",
                                flexShrink: 0,
                                display: "flex",
                                flexDirection: "column",
                                justifyContent: "space-between",
                                background: "#ffffff",
                                border: "1px solid #cbd5e1",
                                borderRadius: "6px",
                                padding: "3px",
                                boxSizing: "border-box"
                            }}
                        >
                            <img
                                src={activityPhotoUrl}
                                alt={`${benName} - Activity Status Photo`}
                                crossOrigin="anonymous"
                                onError={() => setFailedPhotoUrl(activityPhotoUrl)}
                                style={{
                                    width: "100%",
                                    height: photoHeight,
                                    objectFit: "cover",
                                    objectPosition: "center",
                                    borderRadius: "4px",
                                    display: "block",
                                    background: "#f1f5f9"
                                }}
                            />
                            <div
                                style={{
                                    fontSize: "8px",
                                    fontWeight: 800,
                                    color: "#334155",
                                    textAlign: "center",
                                    paddingTop: "3px",
                                    lineHeight: 1.15,
                                    letterSpacing: "0.2px"
                                }}
                            >
                                పూర్తయిన పని ఫోటో (Activity Photo)
                            </div>
                        </div>
                    )}
                </div>

                {/* Material Details Table */}
                <div style={{ flexShrink: 0 }}>
                    <h3 style={{ fontSize: "10px", fontWeight: 900, textTransform: "uppercase", color: "#1f2937", letterSpacing: "0.4px", margin: "0 0 3px 0" }}>
                        అందజేయబడిన వస్తువులు / సహాయ వివరాలు (ISSUED MATERIALS & ASSETS)
                    </h3>
                    <table
                        className="w-full text-xs border-collapse border border-gray-400 bg-white a4-table"
                        style={{ width: "100%", borderCollapse: "collapse", background: "#ffffff", fontSize: rowFontSize }}
                    >
                        <thead>
                            <tr style={{ background: "#f3f4f6", color: "#111827", fontWeight: 900, fontSize: isUltraDense ? "9px" : "10px" }}>
                                <th style={{ border: "1px solid #9ca3af", padding: thPad, textAlign: "center", width: "44px" }}>క్రమ సంఖ్య</th>
                                <th style={{ border: "1px solid #9ca3af", padding: thPad, textAlign: "left" }}>వస్తువు పేరు (Material / Asset Name)</th>
                                <th style={{ border: "1px solid #9ca3af", padding: thPad, textAlign: "center", width: "68px" }}>పరిమాణం</th>
                                <th style={{ border: "1px solid #9ca3af", padding: thPad, textAlign: "center", width: "68px" }}>యూనిట్</th>
                            </tr>
                        </thead>
                        <tbody>
                            {displayMaterials.map((mat: any, idx: number) => {
                                const display = getAssetDisplayLabel(mat);
                                return (
                                    <tr key={idx} style={{ background: idx % 2 === 0 ? "#ffffff" : "#fcfcfd", fontSize: rowFontSize }}>
                                        <td style={{ border: "1px solid #9ca3af", padding: rowPad, textAlign: "center", fontWeight: "bold", color: "#374151" }}>{idx + 1}</td>
                                        <td style={{ border: "1px solid #9ca3af", padding: rowPad }}>
                                            <span style={{ fontWeight: "bold", color: "#111827", display: "block", lineHeight: 1.25 }}>{display.title}</span>
                                        </td>
                                        <td style={{ border: "1px solid #9ca3af", padding: rowPad, textAlign: "center", fontWeight: "bold", color: "#111827" }}>{mat.count || 1}</td>
                                        <td style={{ border: "1px solid #9ca3af", padding: rowPad, textAlign: "center", color: "#374151", fontWeight: 500 }}>{mat.unit || "Unit"}</td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>

                {/* Beneficiary Acknowledgement & Declarations (All 3 Key Points) */}
                <div
                    className="a4-decl"
                    style={{
                        background: "#f9fafb",
                        border: "1px solid #e5e7eb",
                        borderRadius: "8px",
                        padding: isUltraDense ? "5px 9px" : "7px 11px",
                        fontSize: declFontSize,
                        display: "flex",
                        flexDirection: "column",
                        gap: isUltraDense ? "3px" : "4.5px",
                        flexShrink: 0
                    }}
                >
                    <h4 style={{ fontSize: "9.8px", fontWeight: 900, textTransform: "uppercase", color: "#1e1b4b", letterSpacing: "0.4px", margin: "0 0 1px 0" }}>
                        లబ్ధిదారుని స్వీకృతి & ధృవీకరణ పత్రం (BENEFICIARY ACKNOWLEDGEMENT & DECLARATIONS)
                    </h4>

                    {/* Point 1: Receipt of Materials */}
                    <div style={{ display: "flex", alignItems: "flex-start", gap: "5px" }}>
                        <span style={{ fontWeight: "bold", color: "#4338ca" }}>1.</span>
                        <p style={{ margin: 0, lineHeight: declLineHeight }}>
                            <strong>వస్తువుల స్వీకరణ (Receipt of Materials):</strong> పైన పట్టికలో పేర్కొన్న వస్తువులు / సహాయ సామాగ్రిని నా జీవనోపాధి అభివృద్ధి కొరకు వాసన్ (WASSAN) ద్వారా సరైన స్థితిలో పూర్తిగా స్వీకరించాను.
                        </p>
                    </div>

                    {/* Point 2: Construction / Installation Completion */}
                    <div
                        className="a4-decl-highlight"
                        style={{
                            display: "flex",
                            alignItems: "flex-start",
                            gap: "5px",
                            background: "#eef2ff",
                            padding: isUltraDense ? "3.5px 7px" : "4.5px 8px",
                            borderRadius: "6px",
                            border: "1px solid #c7d2fe"
                        }}
                    >
                        <span style={{ fontWeight: 900, color: "#3730a3" }}>2.</span>
                        <p style={{ margin: 0, lineHeight: declLineHeight, color: "#1e1b4b" }}>
                            <strong>పనుల నిర్మాణం / సంస్థాపన పూర్తి (Completion of Work / Installation):</strong> HDFC బ్యాంక్ పరివర్తన్ (HDFC Bank Parivartan) వారి ఆర్థిక సహాయంతో, వాసన్ (WASSAN) సంస్థ ద్వారా నాకు మంజూరు చేయబడిన పనుల నిర్మాణం / వస్తువుల సంస్థాపన (Construction of work / Installation) ను నేను క్షేత్రస్థాయిలో విజయవంతంగా మరియు సంతృప్తికరంగా పూర్తి చేశానని దీనిద్వారా ధృవీకరిస్తున్నాను / అంగీకరిస్తున్నాను.
                        </p>
                    </div>

                    {/* Point 3: Photography Consent */}
                    <div style={{ display: "flex", alignItems: "flex-start", gap: "5px", borderTop: "1px solid #e5e7eb", paddingTop: "3.5px" }}>
                        <span style={{ fontWeight: "bold", color: "#4b5563" }}>3.</span>
                        <div style={{ display: "flex", flexDirection: "column", gap: "2px", width: "100%" }}>
                            <p style={{ margin: 0, lineHeight: declLineHeight, fontSize: isUltraDense ? "8.8px" : "9.5px", color: "#374151" }}>
                                <strong>ఫోటోగ్రఫీ సమ్మతి (Photography Consent):</strong> ప్రాజెక్ట్ డాక్యుమెంటేషన్, పర్యవేక్షణ కొరకు నా ఫోటో / పూర్తయిన పనుల ఫోటోల వినియోగానికి స్వచ్ఛందంగా సమ్మతిస్తున్నాను (ఫోటోగ్రఫీ సమ్మతి నిరాకరించడం వలన ప్రాజెక్ట్ ప్రయోజనాలపై ఎటువంటి ప్రభావం ఉండదు).
                            </p>
                            <div style={{ display: "flex", alignItems: "center", gap: "22px", fontSize: isUltraDense ? "9.5px" : "10px", fontWeight: "bold", paddingTop: "1px" }}>
                                <span style={{ display: "flex", alignItems: "center", gap: "5px" }}>
                                    <span style={{ width: "12px", height: "12px", border: "1px solid #6b7280", display: "inline-block", borderRadius: "2px", background: "#ffffff" }}></span>
                                    సమ్మతిస్తున్నాను (Yes)
                                </span>
                                <span style={{ display: "flex", alignItems: "center", gap: "5px" }}>
                                    <span style={{ width: "12px", height: "12px", border: "1px solid #6b7280", display: "inline-block", borderRadius: "2px", background: "#ffffff" }}></span>
                                    సమ్మతించడం లేదు (No)
                                </span>
                            </div>
                        </div>
                    </div>
                </div>

                {/* Signatures */}
                <div
                    className="a4-sig"
                    style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "flex-end",
                        paddingTop: isUltraDense ? "4px" : "8px",
                        paddingBottom: "2px",
                        fontSize: "10.5px",
                        fontWeight: "bold",
                        color: "#111827",
                        flexShrink: 0
                    }}
                >
                    <div style={{ textAlign: "center" }}>
                        <div className="a4-sig-line" style={{ height: sigLineHeight, borderBottom: "1px dashed #6b7280", width: "175px", marginBottom: "3px" }}></div>
                        <p style={{ margin: 0, lineHeight: 1.2 }}>లబ్ధిదారుని సంతకం / వేలిముద్ర</p>
                        <p style={{ margin: "1px 0 0 0", fontSize: "8.5px", color: "#6b7280", fontWeight: "normal" }}>Beneficiary Signature / Thumb Impression</p>
                    </div>
                    <div style={{ textAlign: "center" }}>
                        <div className="a4-sig-line" style={{ height: sigLineHeight, borderBottom: "1px dashed #6b7280", width: "175px", marginBottom: "3px" }}></div>
                        <p style={{ margin: 0, lineHeight: 1.2 }}>అధికారిక సంతకం</p>
                        <p style={{ margin: "1px 0 0 0", fontSize: "8.5px", color: "#6b7280", fontWeight: "normal" }}>WASSAN / HDFC Parivartan Project Team</p>
                    </div>
                </div>
            </div>

            {/* 3. Official Google Docs Letterhead Footer (~147px at 794px width) */}
            <div className="w-full bg-white mt-auto flex-shrink-0" style={{ width: "100%", flexShrink: 0, marginTop: "auto", margin: 0, padding: 0 }}>
                <img
                    src={LETTERHEAD_FOOTER_BASE64}
                    alt="HDFC Bank Parivartan – WASSAN Letterhead Footer"
                    className="w-full block select-none"
                    style={{ width: "100%", maxWidth: "100%", height: "auto", display: "block", border: 0 }}
                />
            </div>
        </div>
    );
};

export default AcknowledgementLetterSheet;
