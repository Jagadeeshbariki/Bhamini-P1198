import { BENEFICIARY_DATA_URL, getProxyUrl } from '../config';

export interface OdkMaterialDistributionRecord {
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

export interface MaterialDistributionsApiResponse {
    success: boolean;
    total: number;
    submissions_count?: number;
    last_synced: string | null;
    cached?: boolean;
    source?: string;
    data: OdkMaterialDistributionRecord[];
    error?: string;
}

export interface MasterBeneficiaryRecord {
    hhId: string;
    hhHeadName: string;
    beneficiaryId: string;
    beneficiaryName: string;
    activity: string;
    rawActivity: string;
    age: number;
    gender: string;
    phoneNumber: string;
    cluster: string;
    gp: string;
    village: string;
    registrationDate: string;
    financialYear: string;
}

export function normalizeActivityName(activityName: string): string {
    if (!activityName) return '';
    const clean = activityName
        .toUpperCase()
        .replace(/^(BYP|BFE|AFT)[-\s]+/, '')
        .replace(/[\s_-]/g, '');

    if (clean === 'NS') return 'BYP-NS';
    if (clean === 'BFE') return 'BYP-BFE';
    if (clean.includes('FISHERIES')) return 'Fisheries';
    if (clean === 'CROPS' || clean.includes('CROPMODELS')) return 'Crop Models';
    if (clean === 'ECOFARMPOND') return 'Eco-Farmpond';
    if (clean === 'PROCESSINGHUBS' || clean.includes('PROCESSING')) return 'Processing Hubs';
    if (clean === 'ASC') return 'ASC';
    if (clean === 'GOATERY' || clean.includes('GOATSHED') || clean === 'GOAT') return 'goatery';
    if (clean === 'MOBILEIRRIGATION') return 'Mobile Irrigation';
    if (clean === 'FIXEDIRRIGATION' || clean.includes('FIXED')) return 'Fixed Irrigation';
    if (clean.includes('IRRIGATION')) return 'Mobile Irrigation';
    return activityName.trim();
}

export function normalizeBeneficiaryId(id: string | number | null | undefined): string {
    if (id === null || id === undefined) return '';
    return String(id).trim().replace(/\s+/g, '');
}

export function formatClusterLabel(cluster: string): string {
    const raw = (cluster || '').trim();
    if (!raw) return 'Unknown';
    const lower = raw.toLowerCase();
    if (lower === 'cluster_1' || lower === 'cluster 1') return 'Cluster 1';
    if (lower === 'cluster_2' || lower === 'cluster 2') return 'Cluster 2';
    if (lower === 'cluster_3' || lower === 'cluster 3') return 'Cluster 3';
    if (lower === 'cluster_4' || lower === 'cluster 4') return 'Cluster 4';
    return raw;
}

export function makeBenActivityKey(beneficiaryId: string, activity: string): string {
    return `${normalizeBeneficiaryId(beneficiaryId)}::${normalizeActivityName(activity).toLowerCase()}`;
}

export function parseCsvRows(csv: string): string[][] {
    const rows: string[][] = [];
    let currentRow: string[] = [];
    let currentVal = '';
    let inQuotes = false;

    for (let i = 0; i < csv.length; i++) {
        const char = csv[i];
        const nextChar = csv[i + 1];

        if (char === '"') {
            if (inQuotes && nextChar === '"') {
                currentVal += '"';
                i++;
            } else {
                inQuotes = !inQuotes;
            }
        } else if (char === ',' && !inQuotes) {
            currentRow.push(currentVal.trim());
            currentVal = '';
        } else if ((char === '\r' || char === '\n') && !inQuotes) {
            if (currentVal || currentRow.length > 0) {
                currentRow.push(currentVal.trim());
                rows.push(currentRow);
                currentVal = '';
                currentRow = [];
            }
            if (char === '\r' && nextChar === '\n') i++;
        } else {
            currentVal += char;
        }
    }
    if (currentVal || currentRow.length > 0) {
        currentRow.push(currentVal.trim());
        rows.push(currentRow);
    }

    return rows;
}

export function parseBeneficiaryMasterCSV(csv: string): MasterBeneficiaryRecord[] {
    const rows = parseCsvRows(csv);
    if (rows.length < 2) return [];

    const headers = rows[0];
    const normalize = (h: string) => (h || '').toLowerCase().trim().replace(/[^a-z0-9]/g, '');
    const normalizedHeaders = headers.map(normalize);

    const getVal = (row: string[], searchTerms: string[]) => {
        for (const term of searchTerms) {
            const searchNorm = normalize(term);
            const idx = normalizedHeaders.indexOf(searchNorm);
            if (idx !== -1) return (row[idx] || '').trim();
        }
        return '';
    };

    const dedupe = new Map<string, MasterBeneficiaryRecord>();

    rows.slice(1).forEach((row) => {
        if (row.length < 3) return;
        const bId = normalizeBeneficiaryId(
            getVal(row, ['Beneficiary ID', 'Ben_Id', 'bnf_section_-adhaar_number_', 'bnf_section-adhaar_number', 'adhaar'])
        );
        if (!bId) return;

        const rawActivity = getVal(row, ['activity', 'activity_registration-activity', 'Activity']);
        const activity = normalizeActivityName(rawActivity) || rawActivity;
        const key = makeBenActivityKey(bId, activity);

        if (!dedupe.has(key)) {
            dedupe.set(key, {
                hhId: getVal(row, ['HH_Id', 'HH_ID', 'HHID', 'HH ID', 'Farmer ID', 'location-farmer_id', 'location-show_farmer_id', 'farmer_id']),
                hhHeadName: getVal(row, ['location-farmer_name', 'location-show_farmer_name', 'HH Head Name', 'farmer_name']),
                beneficiaryId: bId,
                beneficiaryName: getVal(row, ['Name', 'Beneficiary name', 'bnf_section_-bnf_name_', 'bnf_section-bnf_name', 'bnf_name']),
                activity,
                rawActivity,
                age: parseInt(getVal(row, ['age', 'Age', 'bnf_section_-age_', 'bnf_section-age']), 10) || 0,
                gender: getVal(row, ['gender', 'Gender', 'bnf_section_-gender_', 'bnf_section-gender']),
                phoneNumber: getVal(row, ['phone number', 'Ben_phone', 'bnf_section_-phone_number_', 'bnf_section-phone_number']),
                cluster: getVal(row, ['cluster', 'location-block', 'Cluster', 'CLUSTER']),
                gp: getVal(row, ['GP', 'location-gp', 'gp']),
                village: getVal(row, ['Village', 'location-village', 'village']),
                registrationDate: getVal(row, ['Date of registration', 'activity_registration-date_reg', 'Date of Registration', 'Registration Date', 'date']),
                financialYear: getVal(row, ['financial_year', 'financial year', 'fy', 'year'])
            });
        }
    });

    return Array.from(dedupe.values());
}

export async function fetchBeneficiaryMasterList(): Promise<MasterBeneficiaryRecord[]> {
    const res = await fetch(getProxyUrl(`${BENEFICIARY_DATA_URL}&t=${Date.now()}`));
    if (!res.ok) {
        throw new Error(`Failed to fetch Beneficiary Master Data from Google Sheets (HTTP ${res.status})`);
    }
    const text = await res.text();
    return parseBeneficiaryMasterCSV(text);
}

// Client-side cache to avoid redundant calls when switching views
let clientCache: { response: MaterialDistributionsApiResponse; fetchedAt: number } | null = null;
const CLIENT_CACHE_TTL_MS = 2 * 60 * 1000;

export async function fetchOdkMaterialDistributions(
    forceRefresh = false
): Promise<MaterialDistributionsApiResponse> {
    if (!forceRefresh && clientCache && Date.now() - clientCache.fetchedAt < CLIENT_CACHE_TTL_MS) {
        return clientCache.response;
    }

    const url = forceRefresh
        ? `/api/material-distributions?refresh=true&t=${Date.now()}`
        : `/api/material-distributions`;

    const res = await fetch(url, { cache: 'no-store' });
    const text = await res.text();

    let json: MaterialDistributionsApiResponse;
    try {
        json = JSON.parse(text);
    } catch {
        throw new Error(`Invalid response from Material Distribution API (HTTP ${res.status})`);
    }

    if (!res.ok || !json.success) {
        throw new Error(json.error || `Material Distribution API failed (HTTP ${res.status})`);
    }

    clientCache = { response: json, fetchedAt: Date.now() };
    return json;
}
