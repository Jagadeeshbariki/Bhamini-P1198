
import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { 
    Search, PieChart as PieChartIcon, 
    TrendingUp, Users, IndianRupee, Globe, Camera, RefreshCw,
    ChevronDown, LayoutDashboard, ExternalLink, Loader2, ArrowLeft,
    Download, X, Calendar
} from 'lucide-react';
import { 
    ResponsiveContainer, PieChart, Pie, Cell, Tooltip, 
    Legend, BarChart, Bar, XAxis, YAxis, CartesianGrid
} from 'recharts';
import LeafletClusterMap, { LeafletClusterPoint } from './LeafletClusterMap';
import { BENEFICIARY_DATA_URL, CONTRIBUTION_DATA_URL, CROPS_DATA_URL, CROPS_MATERIAL_TARGETS_URL, ASSET_DISTRIBUTION_URL, BIO_INPUTS_DATA_URL, HARVEST_DATA_URL, MIS_TARGETS_URL, ACTIVITIES_MASTER_URL, IRRIGATION_DATA_URL, getProxyUrl } from '../config';
import ActivityPhotoUploadModal from './ActivityPhotoUploadModal';
import CapacityBuildingDashboard from './CapacityBuildingDashboard';
import WaterCollectiveModule from './WaterCollectiveModule';

interface CropRecord {
    hhId: string;
    cropType: string;
    extent: number;
    sowingDate: string;
    soilType: string;
    irrigationSource: string;
    cropModel: string;
    mainCrop: string;
    interCrops: string;
    area: string;
    season: string;
    year: string;
    lat: number;
    lng: number;
}

interface BioInputRecord {
    date: string;
    type: string;
    photo: string;
    parentKey?: string;
}

interface HarvestRecord {
    date: string;
    yieldQty: string;
    photo: string;
    parentKey?: string;
    cropName?: string;
    yieldKgs?: number;
}

interface BeneficiaryRecord {
    hhId: string;
    name: string;
    activity: string;
    gp: string;
    village: string;
    age: string;
    benId: string;
    cluster: string;
    lat: number;
    lng: number;
    photo: string;
    extent?: number;
    contribution?: number;
    cropDetails?: CropRecord[];
    materialsReceived?: Record<string, number>;
    materialTargets?: Record<string, number>;
    bioInputs?: BioInputRecord[];
    harvests?: HarvestRecord[];
}

interface ActivityDashboardsProps {
    onBack?: () => void;
}

const CHART_COLORS = ['#4f46e5', '#10b981', '#f59e0b', '#3b82f6', '#ef4444', '#8b5cf6', '#ec4899', '#f97316'];

const parseLine = (line: string): string[] => {
    const values = [];
    let inQuote = false, val = '';
    for (let j = 0; j < line.length; j++) {
        if (line[j] === '"') inQuote = !inQuote;
        else if (line[j] === ',' && !inQuote) { values.push(val.trim()); val = ''; }
        else val += line[j];
    }
    values.push(val.trim().replace(/^"|"$/g, ''));
    return values;
};

const normalizeActivity = (act: string) => {
    const upper = (act || '').trim().toUpperCase();
    if (upper.includes('GOAT')) return 'Goatery';
    return act.trim();
};

const normalizeId = (id: any): string => {
    if (!id) return '';
    const str = id.toString().trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (/^\d+$/.test(str)) {
        return parseInt(str, 10).toString();
    }
    return str;
};

const formatDriveUrl = (url: string) => {
    if (!url) return '';
    if (url.includes('drive.google.com') || url.includes('google.com/open')) {
        const idMatch = url.match(/(?:id=|\/d\/|folders\/|file\/d\/|open\?id=)([-\w]{25,})/);
        if (idMatch) {
            return `https://drive.google.com/thumbnail?id=${idMatch[1]}&sz=w1600`;
        }
    }
    return url;
};

const ActivityDashboardContent: React.FC<{ 
    data: BeneficiaryRecord[]; 
    targetCount?: number;
    targetUnit?: string;
    activityName?: string;
    cropYears?: string[];
    cropSeasons?: string[];
    onRefresh: (url?: string, hhId?: string) => void;
}> = ({ data, targetCount = 0, targetUnit = '', activityName = '', cropYears = [], cropSeasons = [], onRefresh }) => {
    const [selectedCluster, setSelectedCluster] = useState('All');
    const [selectedVillageSite, setSelectedVillageSite] = useState('All');
    const [selectedYear, setSelectedYear] = useState('All');
    const [selectedSeason, setSelectedSeason] = useState('All');
    const [searchQuery, setSearchQuery] = useState('');
    const [selectedBeneficiary, setSelectedBeneficiary] = useState<BeneficiaryRecord | null>(null);
    const [isPhotoModalOpen, setIsPhotoModalOpen] = useState(false);
    const [showCropDetails, setShowCropDetails] = useState<BeneficiaryRecord | null>(null);
    const [previewImage, setPreviewImage] = useState<string | null>(null);
    const [chartFilter, setChartFilter] = useState<{ chart: string, category: string } | null>(null);

    // Unique list of village / site names for filtering
    const villageSites = useMemo(() => ['All', ...Array.from(new Set(data.map(d => d.village).filter(Boolean))).sort()], [data]);

    const yearOptions = useMemo(() => {
        const set = new Set<string>(cropYears);
        data.forEach(d => d.cropDetails?.forEach(c => { if (c.year) set.add(c.year); }));
        return ['All', ...Array.from(set).sort((a, b) => b.localeCompare(a))];
    }, [cropYears, data]);

    const seasonOptions = useMemo(() => {
        const set = new Set<string>(cropSeasons);
        data.forEach(d => d.cropDetails?.forEach(c => { if (c.season) set.add(c.season); }));
        return ['All', ...Array.from(set).sort()];
    }, [cropSeasons, data]);

    const isIrrigation = useMemo(() => {
        const actLower = (activityName || '').toLowerCase();
        if (actLower.includes('irrigation')) return true;
        return data.some(d => (d.activity || '').toLowerCase().includes('irrigation'));
    }, [activityName, data]);

    const isCropsOnly = useMemo(() => {
        if (isIrrigation) return false;
        return data[0]?.activity?.toLowerCase() === 'crops';
    }, [isIrrigation, data]);

    const baseFilteredData = useMemo(() => {
        return data
            .filter(d => {
                const matchesCluster = selectedCluster === 'All' || d.cluster === selectedCluster;
                const matchesVillage = selectedVillageSite === 'All' || d.village === selectedVillageSite;
                const matchesSearch = d.name.toLowerCase().includes(searchQuery.toLowerCase()) || 
                                     d.hhId.toLowerCase().includes(searchQuery.toLowerCase()) ||
                                     (d.benId && d.benId.toLowerCase().includes(searchQuery.toLowerCase()));
                return matchesCluster && matchesVillage && matchesSearch;
            })
            .map(d => {
                if (selectedYear === 'All' && selectedSeason === 'All') return d;
                if (!d.cropDetails) return d;
                const filteredCrops = d.cropDetails.filter(c => {
                    const matchYear = selectedYear === 'All' || c.year === selectedYear;
                    const matchSeason = selectedSeason === 'All' || c.season.toLowerCase() === selectedSeason.toLowerCase();
                    return matchYear && matchSeason;
                });
                return { ...d, cropDetails: filteredCrops };
            });
    }, [data, selectedCluster, selectedVillageSite, searchQuery, selectedYear, selectedSeason]);

    const filteredData = useMemo(() => {
        return baseFilteredData.filter(d => {
            if (!chartFilter) return true;
            
            if (chartFilter.chart === 'cluster') {
                return d.cluster === chartFilter.category;
            } else if (chartFilter.chart === 'bio') {
                const hasBio = d.bioInputs && d.bioInputs.length > 0;
                return chartFilter.category === 'Data Received' ? !!hasBio : !hasBio;
            } else if (chartFilter.chart === 'harvest') {
                const hasHarvest = d.harvests && d.harvests.length > 0;
                return chartFilter.category === 'Data Received' ? !!hasHarvest : !hasHarvest;
            } else if (chartFilter.chart === 'expectedCrop') {
                return d.cropDetails && d.cropDetails.some(c => (c.mainCrop || 'UNKNOWN').toUpperCase() === chartFilter.category);
            } else if (chartFilter.chart === 'harvestedCrop') {
                return d.harvests && d.harvests.some(h => (h.cropName || 'UNKNOWN').toUpperCase() === chartFilter.category);
            }
            return true;
        });
    }, [baseFilteredData, chartFilter]);

    const stats = useMemo(() => {
        const achieved = baseFilteredData.length;
        const totalContribution = baseFilteredData.reduce((sum, d) => sum + (d.contribution || 0), 0);
        
        let bioInputsCount = 0;
        let harvestsCount = 0;
        let cropMatchedFarmers = 0;
        baseFilteredData.forEach(d => {
            if (d.bioInputs && d.bioInputs.length > 0) bioInputsCount++;
            if (d.harvests && d.harvests.length > 0) harvestsCount++;
            if (d.cropDetails && d.cropDetails.length > 0) cropMatchedFarmers++;
        });

        // Total registered irrigation/beneficiary extent from beneficiary list
        const totalBeneficiaryAcres = baseFilteredData.reduce((sum, d) => sum + (d.extent || 0), 0);

        // Calculate total crop acres covered (deduplicated by normalized hhId to prevent double-counting shared HHs)
        const seenCropHhIds = new Set<string>();
        let totalCropAcresCovered = 0;
        baseFilteredData.forEach(d => {
            const normId = normalizeId(d.hhId);
            if (!normId || seenCropHhIds.has(normId)) return;
            seenCropHhIds.add(normId);
            if (d.cropDetails && d.cropDetails.length > 0) {
                totalCropAcresCovered += d.cropDetails.reduce((s, c) => s + (c.extent || 0), 0);
            }
        });

        // Calculate total acres (for Crops dashboard, use cropSum; for Irrigation, totalBeneficiaryAcres is beneficiary list total)
        const totalAcres = isIrrigation
            ? totalBeneficiaryAcres
            : baseFilteredData.reduce((sum, d) => {
                const cropSum = d.cropDetails?.reduce((s, c) => s + (c.extent || 0), 0) || 0;
                const recordExtent = d.extent || 0;
                return sum + (recordExtent > 0 ? recordExtent : cropSum);
            }, 0);

        const irrigationCoveragePct = totalBeneficiaryAcres > 0
            ? Math.round((totalCropAcresCovered / totalBeneficiaryAcres) * 1000) / 10
            : 0;

        const clusterMap: Record<string, number> = {};
        const cropYields: Record<string, number> = {};
        const cropBreakdownMap: Record<string, { acres: number; farmers: Set<string>; plots: number }> = {};

        baseFilteredData.forEach(d => {
            clusterMap[d.cluster] = (clusterMap[d.cluster] || 0) + 1;
            
            if (d.harvests) {
                d.harvests.forEach(h => {
                    const cname = h.cropName || 'UNKNOWN';
                    cropYields[cname.toUpperCase()] = (cropYields[cname.toUpperCase()] || 0) + (h.yieldKgs || 0);
                });
            }
        });

        // Aggregate crop acres & unique farmer counts per crop (deduplicated by HH ID)
        const seenBreakdownHhIds = new Set<string>();
        baseFilteredData.forEach(d => {
            const normId = normalizeId(d.hhId);
            if (!normId || seenBreakdownHhIds.has(normId)) return;
            seenBreakdownHhIds.add(normId);
            if (d.cropDetails) {
                d.cropDetails.forEach(c => {
                    const mname = (c.mainCrop || 'UNKNOWN').toUpperCase();
                    if (!cropBreakdownMap[mname]) {
                        cropBreakdownMap[mname] = { acres: 0, farmers: new Set<string>(), plots: 0 };
                    }
                    cropBreakdownMap[mname].acres += (c.extent || 0);
                    cropBreakdownMap[mname].farmers.add(normId);
                    cropBreakdownMap[mname].plots += 1;
                });
            }
        });
        
        const clusterDist = Object.entries(clusterMap).map(([name, value]) => ({ name, value }));
        
        const irrigationCropBreakdown = Object.entries(cropBreakdownMap)
            .map(([name, info]) => ({
                name,
                value: Number(info.acres.toFixed(2)),
                acres: Number(info.acres.toFixed(2)),
                farmers: info.farmers.size,
                plots: info.plots,
                pctOfTotal: totalBeneficiaryAcres > 0 ? Number(((info.acres / totalBeneficiaryAcres) * 100).toFixed(1)) : 0
            }))
            .sort((a, b) => b.acres - a.acres);

        const topExpectedCrops = irrigationCropBreakdown.slice(0, 8);
            
        const topHarvestedCrops = Object.entries(cropYields)
            .map(([name, value]) => ({ name, value: Number(value.toFixed(2)) }))
            .sort((a, b) => b.value - a.value)
            .slice(0, 8); // top 8

        const mapPoints: Array<{
            lat: number;
            lng: number;
            name: string;
            village: string;
            gp: string;
            cluster: string;
            hhId: string;
            benId: string;
            crop?: string;
            extent?: number;
            season?: string;
            year?: string;
        }> = [];
        const seenPlotKeys = new Set<string>();

        filteredData.forEach(d => {
            const normId = normalizeId(d.hhId);
            let addedPlotPoint = false;

            if (d.cropDetails && d.cropDetails.length > 0) {
                d.cropDetails.forEach(c => {
                    if (c.lat !== 0 && c.lng !== 0) {
                        const plotKey = `${normId}-${c.lat.toFixed(6)}-${c.lng.toFixed(6)}-${(c.mainCrop || '').toUpperCase()}-${c.season}-${c.year}`;
                        if (!seenPlotKeys.has(plotKey)) {
                            seenPlotKeys.add(plotKey);
                            mapPoints.push({
                                lat: c.lat,
                                lng: c.lng,
                                name: d.name,
                                village: d.village,
                                gp: d.gp,
                                cluster: d.cluster,
                                hhId: d.hhId,
                                benId: d.benId,
                                crop: c.mainCrop,
                                extent: c.extent,
                                season: c.season,
                                year: c.year
                            });
                        }
                        addedPlotPoint = true;
                    }
                });
            }

            const hasCropDateFilter = selectedYear !== 'All' || selectedSeason !== 'All';
            if (!addedPlotPoint && !hasCropDateFilter && d.lat !== 0 && d.lng !== 0) {
                const benKey = `${normId}-${d.lat.toFixed(6)}-${d.lng.toFixed(6)}-BEN`;
                if (!seenPlotKeys.has(benKey)) {
                    seenPlotKeys.add(benKey);
                    mapPoints.push({
                        lat: d.lat,
                        lng: d.lng,
                        name: d.name,
                        village: d.village,
                        gp: d.gp,
                        cluster: d.cluster,
                        hhId: d.hhId,
                        benId: d.benId,
                        extent: d.extent
                    });
                }
            }
        });

        return {
            achieved,
            totalContribution,
            clusterDist,
            mapPoints,
            totalAcres,
            totalBeneficiaryAcres,
            totalCropAcresCovered,
            irrigationCoveragePct,
            cropMatchedFarmers,
            irrigationCropBreakdown,
            bioInputsCount,
            harvestsCount,
            topExpectedCrops,
            topHarvestedCrops
        };
    }, [baseFilteredData, filteredData, isIrrigation, selectedYear, selectedSeason]);

    const leafletMapPoints: LeafletClusterPoint[] = useMemo(
        () =>
            stats.mapPoints.map(p => ({
                lat: p.lat,
                lng: p.lng,
                title: p.crop ? `${p.name} - ${p.crop} (${p.extent || 0} Ac)` : p.name,
                popupHtml: `
                    <div style="padding: 4px; font-family: 'Inter', sans-serif; min-width: 200px;">
                        <div style="margin-bottom: 8px;">
                            <p style="font-weight: 900; font-size: 14px; margin: 0; color: #111827; text-transform: uppercase;">${p.name}</p>
                            <p style="font-size: 10px; font-weight: 700; color: #4f46e5; margin: 2px 0; letter-spacing: 0.05em;">BEN ID: ${p.benId || 'N/A'}</p>
                            <p style="font-size: 10px; font-weight: 700; color: #6b7280; margin: 0; letter-spacing: 0.05em;">HH ID: ${p.hhId}</p>
                        </div>
                        ${p.crop ? `
                            <div style="padding: 6px 8px; margin-bottom: 8px; background: #ecfdf5; border-radius: 8px; border: 1px solid #a7f3d0;">
                                <p style="font-size: 11px; font-weight: 900; color: #047857; margin: 0; text-transform: uppercase;">${p.crop} • ${p.extent || 0} Ac</p>
                                ${(p.year || p.season) ? `<p style="font-size: 10px; font-weight: 700; color: #065f46; margin: 2px 0 0 0; text-transform: uppercase;">${[p.year, p.season].filter(Boolean).join(' • ')}</p>` : ''}
                            </div>
                        ` : ''}
                        <div style="padding-top: 8px; border-top: 1px solid #f3f4f6;">
                            <p style="font-size: 11px; font-weight: 800; color: #374151; margin: 0; text-transform: uppercase;">${p.village}</p>
                            <p style="font-size: 10px; font-weight: 600; color: #9ca3af; margin: 2px 0; text-transform: uppercase;">${p.gp} • ${p.cluster}</p>
                        </div>
                    </div>
                `,
            })),
        [stats.mapPoints]
    );

    const clusters = useMemo(() => ['All', ...Array.from(new Set(data.map(d => d.cluster))).sort()], [data]);

    const downloadCSV = () => {
        let csvContent = '';
        const isCrops = data[0]?.activity === 'crops';
        
        if (isCrops) {
            // Find all unique material names to create dynamic columns
            const materialSet = new Set<string>();
            filteredData.forEach(d => {
                if (d.materialsReceived) {
                    Object.keys(d.materialsReceived).forEach(k => materialSet.add(k));
                }
                if (d.materialTargets) {
                    Object.keys(d.materialTargets).forEach(k => materialSet.add(k));
                }
            });
            const materialHeaders = Array.from(materialSet).sort();
            
            const headers = [
                'Cluster', 'GP', 'Village', 'Beneficiary Name', 'HH ID', 'Ben ID', 
                'Main Crop', 'Extent', ...materialHeaders.flatMap(m => [`${m} (Target)`, `${m} (Issued)`])
            ];
            
            const rows: any[][] = [];
            filteredData.forEach(d => {
                const crops = d.cropDetails && d.cropDetails.length > 0 
                    ? d.cropDetails 
                    : [{ mainCrop: 'N/A', extent: 0 }];
                
                crops.forEach(c => {
                    const baseRow = [
                        `"${d.cluster}"`, `"${d.gp}"`, `"${d.village}"`, `"${d.name}"`, 
                        `"${d.hhId}"`, `"${d.benId}"`, `"${c.mainCrop || 'N/A'}"`, c.extent || 0
                    ];
                    
                    const materialRow = materialHeaders.flatMap(m => [d.materialTargets?.[m] || 0, d.materialsReceived?.[m] || 0]);
                    rows.push([...baseRow, ...materialRow]);
                });
            });
            
            csvContent = [headers.map(h => `"${h}"`).join(','), ...rows.map(r => r.join(','))].join('\n');
        } else if (isIrrigation) {
            const headers = [
                'HH ID', 'Beneficiary ID', 'Name', 'Activity', 'Cluster', 'GP', 'Village / Site',
                'Irrigation Extent (Ac)', 'Crops Planted', 'Crop Acres Covered (Ac)', 'Lat', 'Lng'
            ];
            csvContent = [
                headers.map(h => `"${h}"`).join(','),
                ...filteredData.map(d => {
                    const cropsList = d.cropDetails && d.cropDetails.length > 0
                        ? d.cropDetails.map(c => `${c.mainCrop || 'Unknown'} (${c.extent || 0} Ac)`).join('; ')
                        : 'No Crop Data';
                    const cropAcresSum = d.cropDetails?.reduce((s, c) => s + (c.extent || 0), 0) || 0;
                    return [
                        `"${d.hhId}"`, `"${d.benId}"`, `"${d.name}"`, `"${d.activity}"`, `"${d.cluster}"`,
                        `"${d.gp}"`, `"${d.village}"`, d.extent || 0, `"${cropsList}"`, cropAcresSum.toFixed(2),
                        d.lat, d.lng
                    ].join(',');
                })
            ].join('\n');
        } else {
            const headers = ['HH ID', 'Name', 'Activity', 'GP', 'Village', 'Age', 'Ben ID', 'Cluster', 'Contribution', 'Lat', 'Lng', 'Photo'];
            csvContent = [
                headers.join(','),
                ...filteredData.map(d => [
                    `"${d.hhId}"`, `"${d.name}"`, `"${d.activity}"`, `"${d.gp}"`, `"${d.village}"`, 
                    `"${d.age}"`, `"${d.benId}"`, `"${d.cluster}"`, d.contribution || 0,
                    d.lat, d.lng, `"${d.photo}"`
                ].join(','))
            ].join('\n');
        }

        const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
        const link = document.createElement('a');
        const url = URL.createObjectURL(blob);
        link.setAttribute('href', url);
        link.setAttribute('download', `activity_report_${data[0]?.activity || 'data'}_${new Date().toISOString().split('T')[0]}.csv`);
        link.style.visibility = 'hidden';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    };

    return (
        <div className="space-y-4 md:space-y-6 p-2 md:p-4">
            {/* Irrigation Filters (Site / Village, Year, Season from Crops Sheet) */}
            {isIrrigation && (
                <div className="flex flex-wrap items-center justify-between gap-3 bg-gray-50 dark:bg-gray-800/70 p-3 md:p-4 rounded-2xl border border-gray-100 dark:border-gray-700">
                    <div className="flex flex-wrap items-center gap-2.5">
                        {villageSites.length > 1 && (
                            <div className="flex items-center gap-2 bg-white dark:bg-gray-900 px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 text-xs font-bold text-gray-700 dark:text-gray-200 shadow-sm">
                                <span className="text-[10px] font-black uppercase text-gray-400 whitespace-nowrap">Site / Village:</span>
                                <select
                                    value={selectedVillageSite}
                                    onChange={(e) => setSelectedVillageSite(e.target.value)}
                                    className="bg-transparent text-xs font-bold border-none outline-none cursor-pointer"
                                >
                                    {villageSites.map(v => (
                                        <option key={v} value={v} className="bg-white dark:bg-gray-800 text-gray-900 dark:text-white">
                                            {v}
                                        </option>
                                    ))}
                                </select>
                            </div>
                        )}

                        <div className="flex items-center gap-2 bg-white dark:bg-gray-900 px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 text-xs font-bold text-gray-700 dark:text-gray-200 shadow-sm">
                            <Calendar className="w-3.5 h-3.5 text-indigo-600" />
                            <span className="text-[10px] font-black uppercase text-gray-400 whitespace-nowrap">Crop Year:</span>
                            <select
                                value={selectedYear}
                                onChange={(e) => setSelectedYear(e.target.value)}
                                className="bg-transparent text-xs font-bold border-none outline-none cursor-pointer"
                            >
                                {yearOptions.map(y => (
                                    <option key={y} value={y} className="bg-white dark:bg-gray-800 text-gray-900 dark:text-white">
                                        {y === 'All' ? 'All Years' : y}
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div className="flex items-center gap-2 bg-white dark:bg-gray-900 px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 text-xs font-bold text-gray-700 dark:text-gray-200 shadow-sm">
                            <span className="text-[10px] font-black uppercase text-gray-400 whitespace-nowrap">Season:</span>
                            <select
                                value={selectedSeason}
                                onChange={(e) => setSelectedSeason(e.target.value)}
                                className="bg-transparent text-xs font-bold border-none outline-none cursor-pointer"
                            >
                                {seasonOptions.map(s => (
                                    <option key={s} value={s} className="bg-white dark:bg-gray-800 text-gray-900 dark:text-white">
                                        {s === 'All' ? 'All Seasons' : s}
                                    </option>
                                ))}
                            </select>
                        </div>

                        {(selectedVillageSite !== 'All' || selectedYear !== 'All' || selectedSeason !== 'All' || chartFilter !== null) && (
                            <button
                                onClick={() => {
                                    setSelectedVillageSite('All');
                                    setSelectedYear('All');
                                    setSelectedSeason('All');
                                    setChartFilter(null);
                                }}
                                className="flex items-center gap-1 px-3 py-2 bg-indigo-50 dark:bg-indigo-900/30 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-100 rounded-xl text-[10px] font-black uppercase tracking-wider transition-colors"
                            >
                                <X className="w-3 h-3" />
                                Reset Filters
                            </button>
                        )}
                    </div>
                    <span className="text-[10px] font-black text-emerald-600 dark:text-emerald-400 uppercase tracking-widest">
                        {stats.mapPoints.length} Plot Locations Mapped
                    </span>
                </div>
            )}

            {/* KPI Row */}
            <div className={`grid grid-cols-2 ${isIrrigation ? (targetCount > 0 ? 'md:grid-cols-5' : 'md:grid-cols-4') : (targetCount > 0 ? 'md:grid-cols-5' : 'md:grid-cols-4')} gap-2 md:gap-3`}>
                {targetCount > 0 && (
                    <div className="bg-white dark:bg-gray-800 p-3 md:p-4 rounded-xl shadow-md border border-indigo-100 dark:border-indigo-900/50 flex items-center gap-2">
                        <div className="p-2 bg-indigo-50 dark:bg-indigo-900/40 rounded-lg text-indigo-600">
                            <TrendingUp className="w-4 h-4 md:w-5 md:h-5" />
                        </div>
                        <div>
                            <p className="text-[8px] md:text-[9px] font-black text-indigo-400 uppercase tracking-widest">Target {targetUnit ? `(${targetUnit})` : 'Beneficiaries'}</p>
                            <p className="text-lg md:text-xl font-black text-indigo-600 dark:text-indigo-400">{targetCount} {targetUnit}</p>
                        </div>
                    </div>
                )}

                <div className="bg-white dark:bg-gray-800 p-3 md:p-4 rounded-xl shadow-md border border-gray-100 dark:border-gray-700 flex items-center gap-2">
                    <div className="p-2 bg-emerald-50 dark:bg-emerald-900/40 rounded-lg text-emerald-600">
                        <Users className="w-4 h-4 md:w-5 md:h-5" />
                    </div>
                    <div>
                        <div className="flex items-center gap-1.5">
                            <p className="text-[8px] md:text-[9px] font-black text-gray-400 uppercase tracking-widest">
                                {isIrrigation ? 'Irrigation Farmers' : 'Total Achieved'}
                            </p>
                            {targetCount > 0 && (
                                <span className="px-1.5 py-0.5 bg-emerald-100 dark:bg-emerald-900/60 text-emerald-700 dark:text-emerald-300 rounded-full text-[8px] font-black">
                                    {Math.min(100, Math.round((stats.achieved / targetCount) * 100))}%
                                </span>
                            )}
                        </div>
                        <p className="text-lg md:text-xl font-black text-emerald-600 dark:text-emerald-400">{stats.achieved}</p>
                        {isIrrigation && (
                            <p className="text-[9px] font-bold text-indigo-500 dark:text-indigo-400 mt-0.5">
                                {stats.cropMatchedFarmers} / {stats.achieved} with Crops Data
                            </p>
                        )}
                    </div>
                </div>

                {isIrrigation ? (
                    <div className="bg-white dark:bg-gray-800 p-3 md:p-4 rounded-xl shadow-md border border-amber-100 dark:border-amber-900/40 flex items-center gap-2">
                        <div className="p-2 bg-amber-50 dark:bg-amber-900/40 rounded-lg text-amber-600">
                            <TrendingUp className="w-4 h-4 md:w-5 md:h-5" />
                        </div>
                        <div className="min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                                <p className="text-[8px] md:text-[9px] font-black text-gray-400 uppercase tracking-widest">Acres Covered / Total Acres</p>
                                <span className="px-1.5 py-0.5 bg-amber-100 dark:bg-amber-900/60 text-amber-700 dark:text-amber-300 rounded-full text-[8px] font-black">
                                    {stats.irrigationCoveragePct}%
                                </span>
                            </div>
                            <p className="text-base md:text-lg font-black text-gray-900 dark:text-white truncate">
                                <span className="text-emerald-600 dark:text-emerald-400">{stats.totalCropAcresCovered.toFixed(2)}</span>
                                <span className="text-gray-400 mx-1">/</span>
                                <span>{stats.totalBeneficiaryAcres.toFixed(2)} Ac</span>
                            </p>
                            <p className="text-[9px] font-bold text-gray-400 mt-0.5">Crops Covered vs Beneficiary List</p>
                        </div>
                    </div>
                ) : stats.totalAcres > 0 ? (
                    <div className="bg-white dark:bg-gray-800 p-3 md:p-4 rounded-xl shadow-md border border-gray-100 dark:border-gray-700 flex items-center gap-2">
                        <div className="p-2 bg-amber-50 dark:bg-amber-900/40 rounded-lg text-amber-600">
                            <TrendingUp className="w-4 h-4 md:w-5 md:h-5" />
                        </div>
                        <div>
                            <p className="text-[8px] md:text-[9px] font-black text-gray-400 uppercase tracking-widest">Total Acres Covered</p>
                            <p className="text-lg md:text-xl font-black text-gray-900 dark:text-white">{stats.totalAcres.toFixed(2)} Ac</p>
                        </div>
                    </div>
                ) : (
                    <div className="bg-white dark:bg-gray-800 p-3 md:p-4 rounded-xl shadow-md border border-gray-100 dark:border-gray-700 flex items-center gap-2">
                        <div className="p-2 bg-amber-50 dark:bg-amber-900/40 rounded-lg text-amber-600">
                            <IndianRupee className="w-4 h-4 md:w-5 md:h-5" />
                        </div>
                        <div>
                            <p className="text-[8px] md:text-[9px] font-black text-gray-400 uppercase tracking-widest">Total Contribution</p>
                            <p className="text-lg md:text-xl font-black text-gray-900 dark:text-white">₹{stats.totalContribution.toLocaleString()}</p>
                        </div>
                    </div>
                )}

                {isIrrigation ? (
                    <div className="bg-white dark:bg-gray-800 p-3 md:p-4 rounded-xl shadow-md border border-gray-100 dark:border-gray-700 flex items-center gap-2">
                        <div className="p-2 bg-purple-50 dark:bg-purple-900/40 rounded-lg text-purple-600">
                            <Globe className="w-4 h-4 md:w-5 md:h-5" />
                        </div>
                        <div>
                            <p className="text-[8px] md:text-[9px] font-black text-gray-400 uppercase tracking-widest">Crops Planted</p>
                            <p className="text-lg md:text-xl font-black text-gray-900 dark:text-white">{stats.irrigationCropBreakdown.length}</p>
                            <p className="text-[9px] font-bold text-gray-400 mt-0.5">{Math.max(0, villageSites.length - 1)} Sites • {stats.mapPoints.length} Mapped</p>
                        </div>
                    </div>
                ) : (
                    <div className="bg-white dark:bg-gray-800 p-3 md:p-4 rounded-xl shadow-md border border-gray-100 dark:border-gray-700 flex items-center gap-2">
                        <div className="p-2 bg-purple-50 dark:bg-purple-900/40 rounded-lg text-purple-600">
                            <Globe className="w-4 h-4 md:w-5 md:h-5" />
                        </div>
                        <div>
                            <p className="text-[8px] md:text-[9px] font-black text-gray-400 uppercase tracking-widest">Mapped Locations</p>
                            <p className="text-lg md:text-xl font-black text-gray-900 dark:text-white">{stats.mapPoints.length}</p>
                        </div>
                    </div>
                )}
            </div>

            {/* Charts */}
            <div className={`grid grid-cols-1 ${isCropsOnly ? 'lg:grid-cols-3' : isIrrigation ? 'lg:grid-cols-3' : 'lg:grid-cols-1'} gap-2 md:gap-3`}>
                <div className="bg-white dark:bg-gray-800 p-3 md:p-4 rounded-xl shadow-md border border-gray-100 dark:border-gray-700">
                    <div className="flex items-center justify-between mb-2">
                        <h3 className="text-xs font-black text-gray-900 dark:text-white uppercase tracking-tight flex items-center gap-1.5">
                            <PieChartIcon className="w-3 h-3 text-indigo-600" />
                            Cluster Distribution
                        </h3>
                    </div>
                    <div className="h-40">
                        <ResponsiveContainer width="100%" height="100%">
                            <PieChart>
                                <Pie
                                    data={stats.clusterDist}
                                    cx="50%"
                                    cy="50%"
                                    innerRadius={40}
                                    outerRadius={55}
                                    paddingAngle={5}
                                    dataKey="value"
                                    onClick={(data) => setChartFilter({ chart: 'cluster', category: data.name })}
                                    style={{ cursor: 'pointer' }}
                                    label={({ cx, cy, midAngle, innerRadius, outerRadius, value, index }) => {
                                        const RADIAN = Math.PI / 180;
                                        const radius = outerRadius + 10;
                                        const x = cx + radius * Math.cos(-midAngle * RADIAN);
                                        const y = cy + radius * Math.sin(-midAngle * RADIAN);
                                        return value > 0 ? (
                                            <text x={x} y={y} fill="currentColor" className="text-gray-600 dark:text-gray-300" textAnchor={x > cx ? 'start' : 'end'} dominantBaseline="central" fontSize={10} fontWeight="bold">
                                                {value}
                                            </text>
                                        ) : null;
                                    }}
                                    labelLine={false}
                                >
                                    {stats.clusterDist.map((entry, index) => (
                                        <Cell 
                                            key={`cell-${index}`} 
                                            fill={CHART_COLORS[index % CHART_COLORS.length]} 
                                            opacity={chartFilter && (chartFilter.chart !== 'cluster' || chartFilter.category !== entry.name) ? 0.3 : 1}
                                        />
                                    ))}
                                </Pie>
                                <Tooltip 
                                    contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 4px 15px rgba(0,0,0,0.1)' }}
                                    itemStyle={{ fontSize: '10px' }}
                                />
                                <Legend verticalAlign="bottom" height={20} iconSize={8} wrapperStyle={{ fontSize: '9px' }}/>
                            </PieChart>
                        </ResponsiveContainer>
                    </div>
                </div>

                {isIrrigation && (
                    <div className="lg:col-span-2 bg-white dark:bg-gray-800 p-3 md:p-4 rounded-xl shadow-md border border-gray-100 dark:border-gray-700 flex flex-col justify-between">
                        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                            <h3 className="text-xs font-black text-gray-900 dark:text-white uppercase tracking-tight flex items-center gap-1.5">
                                <TrendingUp className="w-3.5 h-3.5 text-emerald-600" />
                                Total Acres Covered Out of Total Irrigation Acres
                            </h3>
                            <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300 text-[10px] font-black uppercase">
                                {stats.irrigationCoveragePct}% Covered
                            </span>
                        </div>

                        <div className="grid grid-cols-3 gap-3 mb-3">
                            <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-900/20 border border-emerald-100 dark:border-emerald-900/40">
                                <p className="text-[9px] font-black text-emerald-700 dark:text-emerald-300 uppercase tracking-widest">Crop Acres Covered</p>
                                <p className="text-xl font-black text-emerald-600 dark:text-emerald-400 mt-1">{stats.totalCropAcresCovered.toFixed(2)} Ac</p>
                                <p className="text-[10px] font-bold text-gray-500 dark:text-gray-400 mt-0.5">{stats.cropMatchedFarmers} Farmers Planted</p>
                            </div>
                            <div className="p-3 rounded-xl bg-indigo-50 dark:bg-indigo-900/20 border border-indigo-100 dark:border-indigo-900/40">
                                <p className="text-[9px] font-black text-indigo-700 dark:text-indigo-300 uppercase tracking-widest">Total Beneficiary Acres</p>
                                <p className="text-xl font-black text-indigo-600 dark:text-indigo-400 mt-1">{stats.totalBeneficiaryAcres.toFixed(2)} Ac</p>
                                <p className="text-[10px] font-bold text-gray-500 dark:text-gray-400 mt-0.5">{stats.achieved} Registered Farmers</p>
                            </div>
                            <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-900/20 border border-amber-100 dark:border-amber-900/40">
                                <p className="text-[9px] font-black text-amber-700 dark:text-amber-300 uppercase tracking-widest">Balance / Uncovered</p>
                                <p className="text-xl font-black text-amber-600 dark:text-amber-400 mt-1">
                                    {Math.max(0, stats.totalBeneficiaryAcres - stats.totalCropAcresCovered).toFixed(2)} Ac
                                </p>
                                <p className="text-[10px] font-bold text-gray-500 dark:text-gray-400 mt-0.5">
                                    {Math.max(0, stats.achieved - stats.cropMatchedFarmers)} Pending Crop Data
                                </p>
                            </div>
                        </div>

                        <div>
                            <div className="flex justify-between text-[10px] font-black uppercase text-gray-500 dark:text-gray-400 mb-1">
                                <span>Coverage Progress ({stats.totalCropAcresCovered.toFixed(2)} / {stats.totalBeneficiaryAcres.toFixed(2)} Ac)</span>
                                <span>{stats.irrigationCoveragePct}%</span>
                            </div>
                            <div className="w-full h-3 bg-gray-100 dark:bg-gray-700 rounded-full overflow-hidden">
                                <div
                                    className="h-full bg-gradient-to-r from-emerald-500 to-teal-500 rounded-full transition-all duration-500"
                                    style={{ width: `${Math.min(100, stats.irrigationCoveragePct)}%` }}
                                />
                            </div>
                        </div>
                    </div>
                )}

                {isCropsOnly && (
                    <>
                        <div className="bg-white dark:bg-gray-800 p-3 md:p-4 rounded-xl shadow-md border border-gray-100 dark:border-gray-700">
                            <div className="flex items-center justify-between mb-2">
                                <h3 className="text-xs font-black text-gray-900 dark:text-white uppercase tracking-tight flex items-center gap-1.5">
                                    <PieChartIcon className="w-3 h-3 text-emerald-600" />
                                    Bio Inputs Apply Data Status
                                </h3>
                            </div>
                            <div className="h-40">
                                <ResponsiveContainer width="100%" height="100%">
                                    <PieChart>
                                        <Pie
                                            data={[
                                                { name: 'Data Received', value: stats.bioInputsCount },
                                                { name: 'Pending', value: stats.achieved > stats.bioInputsCount ? stats.achieved - stats.bioInputsCount : 0 }
                                            ]}
                                            cx="50%"
                                            cy="50%"
                                            innerRadius={40}
                                            outerRadius={55}
                                            paddingAngle={5}
                                            dataKey="value"
                                            onClick={(data) => setChartFilter({ chart: 'bio', category: data.name })}
                                            style={{ cursor: 'pointer' }}
                                            label={({ cx, cy, midAngle, innerRadius, outerRadius, value, index }) => {
                                                const RADIAN = Math.PI / 180;
                                                const radius = outerRadius + 10;
                                                const x = cx + radius * Math.cos(-midAngle * RADIAN);
                                                const y = cy + radius * Math.sin(-midAngle * RADIAN);
                                                return value > 0 ? (
                                                    <text x={x} y={y} fill="currentColor" className="text-gray-600 dark:text-gray-300" textAnchor={x > cx ? 'start' : 'end'} dominantBaseline="central" fontSize={10} fontWeight="bold">
                                                        {value}
                                                    </text>
                                                ) : null;
                                            }}
                                            labelLine={false}
                                        >
                                            <Cell fill="#10b981" opacity={chartFilter && (chartFilter.chart !== 'bio' || chartFilter.category !== 'Data Received') ? 0.3 : 1} />
                                            <Cell fill="#f3f4f6" opacity={chartFilter && (chartFilter.chart !== 'bio' || chartFilter.category !== 'Pending') ? 0.3 : 1} />
                                        </Pie>
                                        <Tooltip contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 4px 15px rgba(0,0,0,0.1)' }} itemStyle={{ fontSize: '10px' }} />
                                        <Legend verticalAlign="bottom" height={20} iconSize={8} wrapperStyle={{ fontSize: '9px' }}/>
                                    </PieChart>
                                </ResponsiveContainer>
                            </div>
                        </div>
                        
                        <div className="bg-white dark:bg-gray-800 p-3 md:p-4 rounded-xl shadow-md border border-gray-100 dark:border-gray-700">
                            <div className="flex items-center justify-between mb-2">
                                <h3 className="text-xs font-black text-gray-900 dark:text-white uppercase tracking-tight flex items-center gap-1.5">
                                    <PieChartIcon className="w-3 h-3 text-amber-600" />
                                    Harvest Data Status
                                </h3>
                            </div>
                            <div className="h-40">
                                <ResponsiveContainer width="100%" height="100%">
                                    <PieChart>
                                        <Pie
                                            data={[
                                                { name: 'Data Received', value: stats.harvestsCount },
                                                { name: 'Pending', value: stats.achieved > stats.harvestsCount ? stats.achieved - stats.harvestsCount : 0 }
                                            ]}
                                            cx="50%"
                                            cy="50%"
                                            innerRadius={40}
                                            outerRadius={55}
                                            paddingAngle={5}
                                            dataKey="value"
                                            onClick={(data) => setChartFilter({ chart: 'harvest', category: data.name })}
                                            style={{ cursor: 'pointer' }}
                                            label={({ cx, cy, midAngle, innerRadius, outerRadius, value, index }) => {
                                                const RADIAN = Math.PI / 180;
                                                const radius = outerRadius + 10;
                                                const x = cx + radius * Math.cos(-midAngle * RADIAN);
                                                const y = cy + radius * Math.sin(-midAngle * RADIAN);
                                                return value > 0 ? (
                                                    <text x={x} y={y} fill="currentColor" className="text-gray-600 dark:text-gray-300" textAnchor={x > cx ? 'start' : 'end'} dominantBaseline="central" fontSize={10} fontWeight="bold">
                                                        {value}
                                                    </text>
                                                ) : null;
                                            }}
                                            labelLine={false}
                                        >
                                            <Cell fill="#f59e0b" opacity={chartFilter && (chartFilter.chart !== 'harvest' || chartFilter.category !== 'Data Received') ? 0.3 : 1} />
                                            <Cell fill="#f3f4f6" opacity={chartFilter && (chartFilter.chart !== 'harvest' || chartFilter.category !== 'Pending') ? 0.3 : 1} />
                                        </Pie>
                                        <Tooltip contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 4px 15px rgba(0,0,0,0.1)' }} itemStyle={{ fontSize: '10px' }} />
                                        <Legend verticalAlign="bottom" height={20} iconSize={8} wrapperStyle={{ fontSize: '9px' }}/>
                                    </PieChart>
                                </ResponsiveContainer>
                            </div>
                        </div>
                    </>
                )}
            </div>

            {/* Irrigation: Acres-wise Crops Covered (Chart + Breakdown Table) */}
            {isIrrigation && (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                    <div className="bg-white dark:bg-gray-800 p-4 rounded-xl shadow-md border border-gray-100 dark:border-gray-700">
                        <div className="flex items-center justify-between mb-2">
                            <h3 className="text-xs font-black text-gray-900 dark:text-white uppercase tracking-tight">
                                1. Acres-wise Crops Covered (Irrigation Farmers)
                            </h3>
                            <span className="text-[10px] font-bold text-gray-400">Click bar to filter</span>
                        </div>
                        {stats.irrigationCropBreakdown.length > 0 ? (
                            <div className="h-60">
                                <ResponsiveContainer width="100%" height="100%">
                                    <BarChart data={stats.irrigationCropBreakdown} layout="vertical" margin={{ top: 5, right: 40, left: 20, bottom: 5 }}>
                                        <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#e5e7eb" className="dark:stroke-gray-700" />
                                        <XAxis type="number" tick={{ fontSize: 10, fill: '#6b7280' }} unit=" Ac" />
                                        <YAxis dataKey="name" type="category" width={95} tick={{ fontSize: 10, fill: '#374151', fontWeight: 700 }} />
                                        <Tooltip
                                            contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 4px 15px rgba(0,0,0,0.1)', fontSize: '12px', fontWeight: 700 }}
                                            formatter={(value: any, _name: any, props: any) => [`${value} Ac (${props.payload.farmers} Farmers)`, 'Covered']}
                                            cursor={{ fill: 'rgba(16, 185, 129, 0.08)' }}
                                        />
                                        <Bar
                                            dataKey="acres"
                                            fill="#10b981"
                                            radius={[0, 4, 4, 0]}
                                            barSize={20}
                                            onClick={(entry: any) => {
                                                const cat = entry?.name || entry?.payload?.name;
                                                if (cat) setChartFilter(prev => prev?.chart === 'expectedCrop' && prev.category === cat ? null : { chart: 'expectedCrop', category: cat });
                                            }}
                                            style={{ cursor: 'pointer' }}
                                            label={{ position: 'right', fill: '#10b981', fontSize: 10, fontWeight: 'bold', formatter: (v: any) => `${v} Ac` }}
                                        >
                                            {stats.irrigationCropBreakdown.map((entry, index) => (
                                                <Cell
                                                    key={`irri-crop-cell-${index}`}
                                                    fill={CHART_COLORS[index % CHART_COLORS.length]}
                                                    opacity={chartFilter && (chartFilter.chart !== 'expectedCrop' || chartFilter.category !== entry.name) ? 0.3 : 1}
                                                />
                                            ))}
                                        </Bar>
                                    </BarChart>
                                </ResponsiveContainer>
                            </div>
                        ) : (
                            <div className="h-40 flex items-center justify-center text-xs font-bold text-gray-400 uppercase">
                                No matching crop records found for selected irrigation farmers
                            </div>
                        )}
                    </div>

                    <div className="bg-white dark:bg-gray-800 p-4 rounded-xl shadow-md border border-gray-100 dark:border-gray-700 flex flex-col">
                        <div className="flex items-center justify-between mb-3">
                            <h3 className="text-xs font-black text-gray-900 dark:text-white uppercase tracking-tight">
                                Crop-Wise Farmers & Acres Summary
                            </h3>
                            <span className="text-[10px] font-black text-indigo-600 dark:text-indigo-400 uppercase">
                                Matched by HH ID ↔ plot_reg-farmer_Id
                            </span>
                        </div>
                        <div className="overflow-x-auto flex-1">
                            <table className="w-full text-left border-collapse">
                                <thead>
                                    <tr className="border-b border-gray-100 dark:border-gray-700 text-[9px] font-black text-gray-400 uppercase tracking-widest">
                                        <th className="py-2 pr-3">Crop</th>
                                        <th className="py-2 px-3 text-right">Farmers</th>
                                        <th className="py-2 px-3 text-right">Plots</th>
                                        <th className="py-2 px-3 text-right">Acres Covered</th>
                                        <th className="py-2 pl-3 text-right">% of Total Acres</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-gray-100 dark:divide-gray-800 text-xs">
                                    {stats.irrigationCropBreakdown.map((crop, idx) => {
                                        const isSelected = chartFilter?.chart === 'expectedCrop' && chartFilter.category === crop.name;
                                        return (
                                            <tr
                                                key={crop.name}
                                                onClick={() => setChartFilter(isSelected ? null : { chart: 'expectedCrop', category: crop.name })}
                                                className={`cursor-pointer transition-colors ${isSelected ? 'bg-indigo-50 dark:bg-indigo-900/30' : 'hover:bg-gray-50 dark:hover:bg-gray-900/30'}`}
                                            >
                                                <td className="py-2.5 pr-3 font-black text-gray-900 dark:text-white flex items-center gap-2">
                                                    <span className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ backgroundColor: CHART_COLORS[idx % CHART_COLORS.length] }} />
                                                    {crop.name}
                                                </td>
                                                <td className="py-2.5 px-3 text-right font-bold text-indigo-600 dark:text-indigo-400">{crop.farmers}</td>
                                                <td className="py-2.5 px-3 text-right font-bold text-gray-500">{crop.plots}</td>
                                                <td className="py-2.5 px-3 text-right font-black text-emerald-600 dark:text-emerald-400">{crop.acres.toFixed(2)} Ac</td>
                                                <td className="py-2.5 pl-3 text-right font-bold text-gray-600 dark:text-gray-300">{crop.pctOfTotal}%</td>
                                            </tr>
                                        );
                                    })}
                                    {stats.irrigationCropBreakdown.length === 0 && (
                                        <tr>
                                            <td colSpan={5} className="py-6 text-center text-xs font-bold text-gray-400 uppercase">
                                                No matched crops in current filter
                                            </td>
                                        </tr>
                                    )}
                                </tbody>
                                {stats.irrigationCropBreakdown.length > 0 && (
                                    <tfoot>
                                        <tr className="border-t-2 border-gray-200 dark:border-gray-700 text-xs font-black bg-gray-50/70 dark:bg-gray-900/40">
                                            <td className="py-2.5 pr-3 uppercase text-gray-700 dark:text-gray-200">Total Covered / Beneficiary Acres</td>
                                            <td className="py-2.5 px-3 text-right text-indigo-600 dark:text-indigo-400">{stats.cropMatchedFarmers} / {stats.achieved}</td>
                                            <td className="py-2.5 px-3 text-right text-gray-500">
                                                {stats.irrigationCropBreakdown.reduce((s, c) => s + c.plots, 0)}
                                            </td>
                                            <td className="py-2.5 px-3 text-right text-emerald-600 dark:text-emerald-400">
                                                {stats.totalCropAcresCovered.toFixed(2)} / {stats.totalBeneficiaryAcres.toFixed(2)} Ac
                                            </td>
                                            <td className="py-2.5 pl-3 text-right text-amber-600 dark:text-amber-400">{stats.irrigationCoveragePct}%</td>
                                        </tr>
                                    </tfoot>
                                )}
                            </table>
                        </div>
                    </div>
                </div>
            )}

            {/* Added Crops Insights Bar Charts */}
            {isCropsOnly && (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-2 md:gap-3 mb-2 md:gap-3 mb-2 md:mb-3">
                    {stats.topExpectedCrops.length > 0 && (
                        <div className="bg-white dark:bg-gray-800 p-3 md:p-4 rounded-xl shadow-md border border-gray-100 dark:border-gray-700">
                            <div className="flex items-center justify-between mb-2">
                                <h3 className="text-xs font-black text-gray-900 dark:text-white uppercase tracking-tight">
                                    Top Crops by Area (Acres)
                                </h3>
                            </div>
                            <div className="h-56">
                                <ResponsiveContainer width="100%" height="100%">
                                    <BarChart data={stats.topExpectedCrops} layout="vertical" margin={{ top: 5, right: 30, left: 40, bottom: 5 }}>
                                        <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#e5e7eb" className="dark:stroke-gray-700" />
                                        <XAxis type="number" tick={{ fontSize: 10, fill: '#6b7280' }} />
                                        <YAxis dataKey="name" type="category" width={80} tick={{ fontSize: 10, fill: '#374151', fontWeight: 600 }} />
                                        <Tooltip 
                                            contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 4px 15px rgba(0,0,0,0.1)', fontSize: '12px', fontWeight: 700 }}
                                            cursor={{ fill: 'rgba(59, 130, 246, 0.05)' }} 
                                        />
                                        <Bar 
                                            dataKey="value" 
                                            fill="#3b82f6" 
                                            radius={[0, 4, 4, 0]} 
                                            barSize={20} 
                                            onClick={(data) => setChartFilter({ chart: 'expectedCrop', category: data.name })}
                                            style={{ cursor: 'pointer' }}
                                            label={{ position: 'right', fill: '#3b82f6', fontSize: 10, fontWeight: 'bold' }} 
                                        >
                                            {stats.topExpectedCrops.map((entry, index) => (
                                                <Cell 
                                                    key={`cell-${index}`} 
                                                    opacity={chartFilter && (chartFilter.chart !== 'expectedCrop' || chartFilter.category !== entry.name) ? 0.3 : 1}
                                                />
                                            ))}
                                        </Bar>
                                    </BarChart>
                                </ResponsiveContainer>
                            </div>
                        </div>
                    )}
                    
                    {stats.topHarvestedCrops.length > 0 && (
                        <div className="bg-white dark:bg-gray-800 p-3 md:p-4 rounded-xl shadow-md border border-gray-100 dark:border-gray-700">
                            <div className="flex items-center justify-between mb-2">
                                <h3 className="text-xs font-black text-gray-900 dark:text-white uppercase tracking-tight">
                                    Top Harvested Crops (KG)
                                </h3>
                            </div>
                            <div className="h-56">
                                <ResponsiveContainer width="100%" height="100%">
                                    <BarChart data={stats.topHarvestedCrops} layout="vertical" margin={{ top: 5, right: 30, left: 40, bottom: 5 }}>
                                        <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#e5e7eb" className="dark:stroke-gray-700" />
                                        <XAxis type="number" tick={{ fontSize: 10, fill: '#6b7280' }} />
                                        <YAxis dataKey="name" type="category" width={80} tick={{ fontSize: 10, fill: '#374151', fontWeight: 600 }} />
                                        <Tooltip 
                                            contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 4px 15px rgba(0,0,0,0.1)', fontSize: '12px', fontWeight: 700 }}
                                            cursor={{ fill: 'rgba(16, 185, 129, 0.05)' }} 
                                        />
                                        <Bar 
                                            dataKey="value" 
                                            fill="#10b981" 
                                            radius={[0, 4, 4, 0]} 
                                            barSize={20} 
                                            onClick={(data) => setChartFilter({ chart: 'harvestedCrop', category: data.name })}
                                            style={{ cursor: 'pointer' }}
                                            label={{ position: 'right', fill: '#10b981', fontSize: 10, fontWeight: 'bold' }} 
                                        >
                                            {stats.topHarvestedCrops.map((entry, index) => (
                                                <Cell 
                                                    key={`cell-${index}`} 
                                                    opacity={chartFilter && (chartFilter.chart !== 'harvestedCrop' || chartFilter.category !== entry.name) ? 0.3 : 1}
                                                />
                                            ))}
                                        </Bar>
                                    </BarChart>
                                </ResponsiveContainer>
                            </div>
                        </div>
                    )}
                </div>
            )}

            {/* Map */}
            <div className={`bg-white dark:bg-gray-800 p-2 rounded-xl shadow-md border border-gray-100 dark:border-gray-700 mb-2 md:mb-3 overflow-hidden ${isCropsOnly ? 'h-[200px] lg:w-1/2 mx-auto' : 'h-[300px] min-h-[300px]'}`}>
                <LeafletClusterMap points={leafletMapPoints} className="w-full h-full rounded-lg" singlePointZoom={16} />
            </div>

            {/* Table & Filters */}
            <div className="bg-white dark:bg-gray-800 rounded-2xl md:rounded-3xl shadow-xl border border-gray-100 dark:border-gray-700 overflow-hidden">
                <div className="p-4 md:p-6 border-b border-gray-100 dark:border-gray-700 flex flex-col md:flex-row gap-4 items-center justify-between">
                    <div className="flex flex-col md:flex-row gap-3 w-full md:w-auto items-center flex-wrap">
                        <div className="relative w-full md:w-64 flex-shrink-0">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                            <input
                                type="text"
                                placeholder="Search by ID, Name or Ben ID..."
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                className="w-full pl-10 pr-4 py-2 bg-gray-50 dark:bg-gray-900 border-none rounded-xl text-xs font-bold focus:ring-2 focus:ring-indigo-500"
                            />
                        </div>

                        {!isIrrigation && villageSites.length > 2 && (
                            <div className="flex items-center gap-2 bg-gray-50 dark:bg-gray-900 px-3 py-2 rounded-xl border border-gray-100 dark:border-gray-800 text-xs font-bold text-gray-700 dark:text-gray-200">
                                <span className="text-[10px] font-black uppercase text-gray-400 whitespace-nowrap">Site / Village:</span>
                                <select 
                                    value={selectedVillageSite} 
                                    onChange={(e) => setSelectedVillageSite(e.target.value)}
                                    className="bg-transparent text-xs font-bold border-none outline-none cursor-pointer max-w-[150px] truncate"
                                >
                                    {villageSites.map(v => (
                                        <option key={v} value={v} className="bg-white dark:bg-gray-800 text-gray-900 dark:text-white">
                                            {v}
                                        </option>
                                    ))}
                                </select>
                            </div>
                        )}

                        {chartFilter && (
                            <button
                                onClick={() => setChartFilter(null)}
                                className="flex items-center gap-1.5 px-3 py-1.5 bg-indigo-50 dark:bg-indigo-900/30 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-100 dark:hover:bg-indigo-900/50 rounded-xl transition-colors text-[10px] font-black uppercase tracking-wider whitespace-nowrap"
                            >
                                <X className="w-3 h-3" />
                                Clear Filter ({chartFilter.category})
                            </button>
                        )}
                    </div>
                    <div className="flex items-center gap-2 w-full md:w-auto overflow-x-auto pb-2 md:pb-0 scrollbar-hide">
                        <button 
                            onClick={downloadCSV}
                            className="flex items-center gap-2 px-4 py-2 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl text-[10px] font-black uppercase tracking-widest text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700 transition-all shadow-sm mr-2"
                        >
                            <Download className="w-3.5 h-3.5" />
                            Export
                        </button>
                        {clusters.map(c => {
                            const count = c === 'All' ? stats.achieved : (stats.clusterDist.find(d => d.name === c)?.value || 0);
                            return (
                                <button
                                    key={c}
                                    onClick={() => setSelectedCluster(c)}
                                    className={`px-4 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all whitespace-nowrap flex items-center gap-2 ${
                                        selectedCluster === c 
                                        ? 'bg-indigo-600 text-white shadow-lg' 
                                        : 'bg-gray-50 dark:bg-gray-900 text-gray-500 hover:bg-gray-100'
                                    }`}
                                >
                                    {c}
                                    <span className={`px-1.5 py-0.5 rounded-md text-[8px] ${selectedCluster === c ? 'bg-white/20 text-white' : 'bg-gray-200 dark:bg-gray-700 text-gray-500'}`}>
                                        {count}
                                    </span>
                                </button>
                            );
                        })}
                    </div>
                </div>

                <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                        <thead>
                            <tr className="bg-gray-50 dark:bg-gray-900/50">
                                <th className="px-6 py-4 text-[10px] font-black text-gray-400 uppercase tracking-widest">Beneficiary</th>
                                <th className="px-6 py-4 text-[10px] font-black text-gray-400 uppercase tracking-widest">Irrigation Site / Location</th>
                                {isIrrigation && (
                                    <th className="px-6 py-4 text-[10px] font-black text-gray-400 uppercase tracking-widest">Crops &amp; Acres Covered</th>
                                )}
                                <th className="px-6 py-4 text-[10px] font-black text-gray-400 uppercase tracking-widest">
                                    {isIrrigation ? 'Beneficiary Extent' : 'Extent / Contribution'}
                                </th>
                                <th className="px-6 py-4 text-[10px] font-black text-gray-400 uppercase tracking-widest">Media</th>
                                <th className="px-6 py-4 text-[10px] font-black text-gray-400 uppercase tracking-widest">Action</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                            {filteredData.map((row, idx) => (
                                <tr key={idx} className="hover:bg-gray-50/50 dark:hover:bg-gray-900/30 transition-colors">
                                    <td className="px-6 py-4 cursor-pointer" onClick={() => (row.cropDetails || row.bioInputs || row.harvests) && setShowCropDetails(row)}>
                                        <div className="flex items-center gap-2 flex-wrap">
                                            <div>
                                                <p className="text-xs font-black text-gray-900 dark:text-white uppercase tracking-tight">{row.name}</p>
                                                <p className="text-[10px] font-bold text-indigo-600 dark:text-indigo-400 uppercase tracking-widest mt-0.5">HH: {row.hhId} {row.benId ? `• BEN: ${row.benId}` : ''}</p>
                                            </div>
                                            {row.cropDetails && row.cropDetails.length > 0 && (
                                                <span className="px-1.5 py-0.5 bg-indigo-100 dark:bg-indigo-900/40 text-indigo-600 text-[8px] font-black rounded uppercase">
                                                    {row.cropDetails.length} Crop Plots
                                                </span>
                                            )}
                                            {row.bioInputs && row.bioInputs.length > 0 && (
                                                <span className="px-1.5 py-0.5 bg-emerald-100 dark:bg-emerald-900/40 text-emerald-600 text-[8px] font-black rounded uppercase">
                                                    Bio Applied
                                                </span>
                                            )}
                                            {row.harvests && row.harvests.length > 0 && (() => {
                                                const totalYield = row.harvests.reduce((acc, h) => acc + (h.yieldKgs || 0), 0);
                                                return (
                                                    <span className="px-1.5 py-0.5 bg-amber-100 dark:bg-amber-900/40 text-amber-600 text-[8px] font-black rounded uppercase">
                                                        Harvested {totalYield > 0 ? `(${Number(totalYield).toFixed(1)} KG)` : ''}
                                                    </span>
                                                );
                                            })()}
                                        </div>
                                    </td>
                                    <td className="px-6 py-4">
                                        <p className="text-[10px] font-black text-gray-700 dark:text-gray-300 uppercase">{row.village}</p>
                                        <p className="text-[9px] font-bold text-gray-400 uppercase mt-0.5">{row.gp} • {row.cluster}</p>
                                    </td>
                                    {isIrrigation && (
                                        <td className="px-6 py-4 cursor-pointer" onClick={() => row.cropDetails && row.cropDetails.length > 0 && setShowCropDetails(row)}>
                                            {row.cropDetails && row.cropDetails.length > 0 ? (
                                                <div className="flex flex-wrap gap-1.5">
                                                    {row.cropDetails.map((c, ci) => (
                                                        <span key={ci} className="px-2 py-0.5 bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 rounded-md text-[10px] font-black uppercase">
                                                            {c.mainCrop || 'Crop'}: {(c.extent || 0).toFixed(2)} Ac
                                                        </span>
                                                    ))}
                                                </div>
                                            ) : (
                                                <span className="text-[10px] font-bold text-gray-400 italic">No Crop Match</span>
                                            )}
                                        </td>
                                    )}
                                    <td className="px-6 py-4">
                                        {row.extent && row.extent > 0 ? (
                                            <span className="px-3 py-1 bg-amber-50 dark:bg-amber-900/20 text-amber-700 dark:text-amber-300 rounded-full text-[10px] font-black">
                                                {row.extent} Ac
                                            </span>
                                        ) : isIrrigation ? (
                                            <span className="px-3 py-1 bg-gray-100 dark:bg-gray-800 text-gray-500 rounded-full text-[10px] font-black">
                                                0 Ac
                                            </span>
                                        ) : (
                                            <span className="px-3 py-1 bg-emerald-50 dark:bg-emerald-900/20 text-emerald-600 dark:text-emerald-400 rounded-full text-[10px] font-black">
                                                ₹{row.contribution?.toLocaleString() || 0}
                                            </span>
                                        )}
                                    </td>
                                    <td className="px-6 py-4">
                                        {row.photo ? (
                                            <div 
                                                onClick={() => setPreviewImage(formatDriveUrl(row.photo))}
                                                className="flex items-center gap-2 text-indigo-600 hover:text-indigo-700 transition-colors cursor-pointer group/photo"
                                            >
                                                <div className="w-10 h-10 rounded-xl overflow-hidden border-2 border-indigo-100 group-hover/photo:border-indigo-500 transition-all shadow-sm">
                                                    <img 
                                                        src={formatDriveUrl(row.photo)} 
                                                        alt="Activity" 
                                                        className="w-full h-full object-cover" 
                                                        referrerPolicy="no-referrer"
                                                    />
                                                </div>
                                                <div className="flex flex-col">
                                                    <span className="text-[9px] font-black uppercase tracking-tighter">View</span>
                                                    <ExternalLink className="w-3 h-3 opacity-40 group-hover/photo:opacity-100 transition-opacity" />
                                                </div>
                                            </div>
                                        ) : (
                                            <span className="text-[9px] font-black text-gray-300 uppercase italic">No Photo</span>
                                        )}
                                    </td>
                                    <td className="px-6 py-4">
                                        <button 
                                            onClick={() => {
                                                setSelectedBeneficiary(row);
                                                setIsPhotoModalOpen(true);
                                            }}
                                            className="p-2 bg-indigo-50 dark:bg-indigo-900/20 text-indigo-600 dark:text-indigo-400 rounded-xl hover:bg-indigo-600 hover:text-white transition-all shadow-sm"
                                        >
                                            <Camera className="w-4 h-4" />
                                        </button>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </div>

            {isPhotoModalOpen && selectedBeneficiary && (
                <ActivityPhotoUploadModal 
                    beneficiary={selectedBeneficiary}
                    onClose={() => setIsPhotoModalOpen(false)}
                    onSuccess={(url) => onRefresh(url, selectedBeneficiary.hhId)}
                />
            )}

            {showCropDetails && (
                <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-300">
                    <div className="bg-white dark:bg-gray-900 w-full max-w-2xl rounded-[2.5rem] shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
                        <div className="p-8 border-b border-gray-100 dark:border-gray-800 flex justify-between items-center">
                            <div>
                                <h2 className="text-2xl font-black text-gray-900 dark:text-white uppercase tracking-tight">Crop Details</h2>
                                <p className="text-xs font-bold text-indigo-600 uppercase tracking-widest mt-1">{showCropDetails.name} • {showCropDetails.hhId}</p>
                            </div>
                            <button 
                                onClick={() => setShowCropDetails(null)}
                                className="p-3 bg-gray-100 dark:bg-gray-800 rounded-2xl hover:bg-gray-200 transition-colors"
                            >
                                <ChevronDown className="w-6 h-6 text-gray-500" />
                            </button>
                        </div>
                        <div className="p-8 overflow-y-auto space-y-6">
                            {showCropDetails.cropDetails?.map((crop, i) => (
                                <div key={i} className="bg-gray-50 dark:bg-gray-800/50 p-6 rounded-3xl border border-gray-100 dark:border-gray-700 space-y-4">
                                    <div className="flex justify-between items-start">
                                        <div>
                                            <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Main Crop</p>
                                            <p className="text-lg font-black text-indigo-600 uppercase">{crop.mainCrop || 'N/A'}</p>
                                        </div>
                                        <div className="text-right">
                                            <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Extent</p>
                                            <p className="text-lg font-black text-emerald-600 uppercase">{crop.extent} Acres</p>
                                        </div>
                                    </div>
                                    <div className="grid grid-cols-2 gap-4">
                                        <div>
                                            <p className="text-[9px] font-black text-gray-400 uppercase tracking-widest">Year / Season</p>
                                            <p className="text-xs font-bold text-gray-700 dark:text-gray-300">
                                                {[crop.year, crop.season].filter(Boolean).join(' • ') || 'N/A'}
                                            </p>
                                        </div>
                                        <div>
                                            <p className="text-[9px] font-black text-gray-400 uppercase tracking-widest">Sowing Date</p>
                                            <p className="text-xs font-bold text-gray-700 dark:text-gray-300">{crop.sowingDate || 'N/A'}</p>
                                        </div>
                                        <div>
                                            <p className="text-[9px] font-black text-gray-400 uppercase tracking-widest">Crop Model</p>
                                            <p className="text-xs font-bold text-gray-700 dark:text-gray-300">{crop.cropModel || 'N/A'}</p>
                                        </div>
                                        <div>
                                            <p className="text-[9px] font-black text-gray-400 uppercase tracking-widest">Soil Type</p>
                                            <p className="text-xs font-bold text-gray-700 dark:text-gray-300">{crop.soilType || 'N/A'}</p>
                                        </div>
                                        <div>
                                            <p className="text-[9px] font-black text-gray-400 uppercase tracking-widest">Irrigation</p>
                                            <p className="text-xs font-bold text-gray-700 dark:text-gray-300">{crop.irrigationSource || 'N/A'}</p>
                                        </div>
                                    </div>
                                    {crop.interCrops && (
                                        <div className="pt-2 border-t border-gray-200 dark:border-gray-700">
                                            <p className="text-[9px] font-black text-gray-400 uppercase tracking-widest">Inter Crops</p>
                                            <p className="text-xs font-bold text-gray-600 dark:text-gray-400">{crop.interCrops}</p>
                                        </div>
                                    )}
                                </div>
                            ))}
                            
                            {(() => {
                                const allMaterials = {...(showCropDetails.materialTargets || {}), ...(showCropDetails.materialsReceived || {})};
                                if (Object.keys(allMaterials).length === 0) return null;
                                
                                return (
                                    <div className="space-y-4 pt-4 border-t border-gray-100 dark:border-gray-800">
                                        <h3 className="text-sm font-black text-gray-900 dark:text-white uppercase tracking-tight">Material Distribution</h3>
                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                            {Object.keys(allMaterials).map(materialName => {
                                                const target = (showCropDetails.materialTargets && showCropDetails.materialTargets[materialName]) || 0;
                                                const issued = (showCropDetails.materialsReceived && showCropDetails.materialsReceived[materialName]) || 0;
                                                const progress = target > 0 ? Math.min(100, Math.round((issued / target) * 100)) : 100;
                                                return (
                                                    <div key={materialName} className="bg-indigo-50/50 dark:bg-indigo-900/10 p-4 rounded-2xl border border-indigo-100 dark:border-indigo-900/30">
                                                        <p className="text-[10px] font-black text-gray-500 uppercase tracking-widest">{materialName}</p>
                                                        <div className="flex justify-between items-end mt-2">
                                                            <div>
                                                                <p className="text-[9px] font-bold text-gray-400 uppercase">Target (Total)</p>
                                                                <p className="text-sm font-black text-indigo-600">{target > 0 ? target.toFixed(1) : '—'}</p>
                                                            </div>
                                                            <div className="text-right">
                                                                <p className="text-[9px] font-bold text-gray-400 uppercase">Issued</p>
                                                                <p className="text-sm font-black text-emerald-600">{issued > 0 ? issued.toFixed(1) : '—'}</p>
                                                            </div>
                                                        </div>
                                                        {target > 0 && (
                                                            <div className="mt-3 h-1.5 bg-gray-200 dark:bg-gray-700 rounded-full overflow-hidden">
                                                                <div 
                                                                    className={`h-full rounded-full transition-all duration-500 ${issued >= target ? 'bg-emerald-500' : 'bg-indigo-500'}`} 
                                                                    style={{ width: `${progress}%` }} 
                                                                />
                                                            </div>
                                                        )}
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    </div>
                                );
                            })()}

                            {showCropDetails.bioInputs && showCropDetails.bioInputs.length > 0 && (
                                <div className="space-y-4 pt-4 border-t border-gray-100 dark:border-gray-800">
                                    <h3 className="text-sm font-black text-gray-900 dark:text-white uppercase tracking-tight">Bio Inputs Applied</h3>
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                        {showCropDetails.bioInputs.map((bio, i) => (
                                            <div key={i} className="bg-emerald-50/50 dark:bg-emerald-900/10 p-4 rounded-2xl border border-emerald-100 dark:border-emerald-900/30 flex gap-4">
                                                {bio.photo && (
                                                    <div 
                                                        className="w-16 h-16 rounded-xl overflow-hidden cursor-pointer flex-shrink-0"
                                                        onClick={(e) => { e.stopPropagation(); setPreviewImage(bio.photo); }}
                                                    >
                                                        <img src={bio.photo} alt="Bio Input" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                                                    </div>
                                                )}
                                                <div className="flex flex-col justify-center">
                                                    <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest">{bio.date || 'Unknown Date'}</p>
                                                    <p className="text-sm font-black text-emerald-600 uppercase">{bio.type}</p>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}

                            {showCropDetails.harvests && showCropDetails.harvests.length > 0 && (() => {
                                const consolidated = showCropDetails.harvests.reduce((acc: Record<string, number>, h) => {
                                    const crop = h.cropName || 'Unknown Crop';
                                    acc[crop] = (acc[crop] || 0) + (h.yieldKgs || 0);
                                    return acc;
                                }, {});

                                return (
                                    <div className="space-y-4 pt-4 border-t border-gray-100 dark:border-gray-800">
                                        <h3 className="text-sm font-black text-gray-900 dark:text-white uppercase tracking-tight">Harvest Data</h3>
                                        
                                        {Object.keys(consolidated).length > 0 && (
                                            <div className="flex flex-wrap gap-2 mb-4">
                                                {Object.entries(consolidated).map(([crop, totalKgs], i) => (
                                                    <div key={i} className="bg-amber-100 dark:bg-amber-900/40 px-3 py-2 rounded-lg border border-amber-200 dark:border-amber-800 flex items-center gap-2">
                                                        <span className="font-bold text-amber-900 dark:text-amber-100 text-[11px] uppercase tracking-wider">{crop}</span>
                                                        <span className="bg-amber-500 text-white text-[10px] font-black px-2 py-0.5 rounded-full">{Number(totalKgs).toFixed(1)} KG</span>
                                                    </div>
                                                ))}
                                            </div>
                                        )}

                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                            {showCropDetails.harvests!.map((harvest, i) => (
                                                <div key={i} className="bg-amber-50/50 dark:bg-amber-900/10 p-4 rounded-2xl border border-amber-100 dark:border-amber-900/30 flex gap-4">
                                                    {harvest.photo && (
                                                        <div 
                                                            className="w-16 h-16 rounded-xl overflow-hidden cursor-pointer flex-shrink-0"
                                                            onClick={(e) => { e.stopPropagation(); setPreviewImage(harvest.photo); }}
                                                        >
                                                            <img src={harvest.photo} alt="Harvest" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                                                        </div>
                                                    )}
                                                    <div className="flex flex-col justify-center">
                                                        <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest">{harvest.date || 'Unknown Date'}</p>
                                                        <p className="text-sm font-black text-amber-600 uppercase">{harvest.yieldQty}</p>
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                );
                            })()}
                        </div>
                    </div>
                </div>
            )}

            {previewImage && (
                <div 
                    className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-black/90 backdrop-blur-md animate-in fade-in duration-300"
                    onClick={() => setPreviewImage(null)}
                >
                    <div 
                        className="relative max-w-4xl w-full"
                        onClick={e => e.stopPropagation()}
                    >
                        <button 
                            onClick={() => setPreviewImage(null)}
                            className="absolute -top-12 right-0 p-3 bg-white/10 hover:bg-white/20 text-white rounded-full transition-all"
                        >
                            <X className="w-6 h-6" />
                        </button>
                        <img 
                            src={previewImage} 
                            alt="Preview Full" 
                            className="w-full h-auto max-h-[80vh] rounded-3xl shadow-2xl object-contain border border-white/10" 
                            referrerPolicy="no-referrer"
                        />
                    </div>
                </div>
            )}
        </div>
    );
};

export interface MasterActivityItem {
    code: string;
    name: string;
}

export const FROZEN_MASTER_ACTIVITIES: MasterActivityItem[] = [
    { code: 'A.1.1', name: 'Irrigation for crop intensification' },
    { code: 'A.1.2', name: 'Mobile irrigation systems' },
    { code: 'A.1.3', name: 'Eco-farm ponds' },
    { code: 'A.1.4', name: 'Bio resource center' },
    { code: 'A.1.5', name: 'Custom Hiring Centre' },
    { code: 'A.1.6', name: 'Strengthening IB & enterprise CB' },
    { code: 'A.1.7', name: 'Intensive poultry integrated farms' },
    { code: 'A.1.8', name: 'Goatery sheds' },
    { code: 'A.1.9', name: 'Processing hubs' },
    { code: 'A.1.10', name: 'Rainfed Fisheries' },
    { code: 'A.1.11', name: 'Crop diversification' },
    { code: 'A.1.12', name: 'Capacity building' },
    { code: 'A.1.13', name: 'Capacity Building of farmers' },
    { code: 'A.1.14', name: 'On FRP support' },
    { code: 'A.1.15', name: 'Video documentation of all activities' }
];

const ActivityDashboards: React.FC<ActivityDashboardsProps> = ({ onBack }) => {
    const [data, setData] = useState<BeneficiaryRecord[]>([]);
    const [loading, setLoading] = useState(true);
    const [expandedActivity, setExpandedActivity] = useState<string | null>(null);
    const [misTargets, setMisTargets] = useState<any[]>([]);
    const [selectedFY, setSelectedFY] = useState<string>('ALL');
    const [masterActivities, setMasterActivities] = useState<MasterActivityItem[]>(FROZEN_MASTER_ACTIVITIES);
    const [selectedMasterCode, setSelectedMasterCode] = useState<string>('ALL');
    const [cropYears, setCropYears] = useState<string[]>([]);
    const [cropSeasons, setCropSeasons] = useState<string[]>([]);

    const parseCSV = (csv: string): any[] => {
        const lines = csv.trim().split(/\r?\n/).filter(l => l.trim());
        if (lines.length < 1) return [];
        
        const rawHeaders = parseLine(lines[0]);
        const normalize = (h: string) => h.toLowerCase().trim().replace(/[^a-z0-9]/g, '');
        const normalizedHeaders = rawHeaders.map(normalize);

        const getVal = (row: string[], terms: string[], allowFuzzy: boolean = true) => {
            // Priority 1: Exact matches
            for (const term of terms) {
                const searchNorm = normalize(term);
                const idx = normalizedHeaders.findIndex(h => h === searchNorm);
                if (idx !== -1) return row[idx];
            }
            // Priority 2: Fuzzy matches (if allowed)
            if (allowFuzzy) {
                for (const term of terms) {
                    const searchNorm = normalize(term);
                    const idx = normalizedHeaders.findIndex(h => h.includes(searchNorm));
                    if (idx !== -1) return row[idx];
                }
            }
            return '';
        };
        
        const beneficiaries = lines.slice(1).map(line => {
            const vals = parseLine(line);
            return {
                hhId: getVal(vals, ['HH_Id', 'HH_ID', 'HH ID', 'HHID', 'Farmer ID', 'FID']),
                name: getVal(vals, ['Name', 'Beneficiary name', 'Farmer Name']),
                activity: normalizeActivity((getVal(vals, ['activity', 'Activity']) || '').trim().replace(/^(BYP-|BFE-|AFT-)/, '')),
                gp: getVal(vals, ['GP', 'Gram Panchayat', 'location-gp']),
                village: getVal(vals, ['Village', 'location-village']),
                age: getVal(vals, ['age', 'Age']),
                benId: getVal(vals, ['Beneficiary ID', 'Ben_id', 'ID', 'location-farmer_id']),
                cluster: getVal(vals, ['cluster', 'Cluster']),
                lat: parseFloat(getVal(vals, ['lat', 'Latitude', 'gps-Latitude'])) || 0,
                lng: parseFloat(getVal(vals, ['long', 'Longitude', 'gps-Longitude', 'lng'])) || 0,
                photo: getVal(vals, ['photo', 'Photo_link', 'Image', 'Picture', 'photo_link', 'PhotoLink']),
            };
        }).filter(b => b.hhId && b.activity);

        // Deduplicate by normalized hhId and activity to prevent double-counting contributions
        const uniqueBens = new Map<string, any>();
        beneficiaries.forEach(b => {
            const normId = normalizeId(b.hhId);
            const key = `${normId}-${b.activity.toUpperCase()}`;
            if (!uniqueBens.has(key)) {
                uniqueBens.set(key, b);
            }
        });

        return Array.from(uniqueBens.values());
    };

    const fetchData = useCallback(async () => {
        setLoading(true);
        try {
            const fetchSafe = async (url: string) => {
                if (!url) return { ok: true, text: async () => '' };
                try {
                    return await fetch(getProxyUrl(url));
                } catch {
                    return { ok: false, text: async () => '' };
                }
            };

            const [benRes, contribRes, cropsRes, assetRes, bioRes, harvRes, targetsRes, misRes, masterRes, irriRes] = await Promise.all([
                fetchSafe(BENEFICIARY_DATA_URL),
                fetchSafe(CONTRIBUTION_DATA_URL),
                fetchSafe(CROPS_DATA_URL),
                fetchSafe(ASSET_DISTRIBUTION_URL),
                fetchSafe(BIO_INPUTS_DATA_URL),
                fetchSafe(HARVEST_DATA_URL),
                fetchSafe(CROPS_MATERIAL_TARGETS_URL),
                fetchSafe(MIS_TARGETS_URL),
                fetchSafe(ACTIVITIES_MASTER_URL),
                fetchSafe(IRRIGATION_DATA_URL)
            ]);

            if (!benRes.ok || !contribRes.ok || !cropsRes.ok) throw new Error("Failed to fetch primary data.");

            const benText = await benRes.text();
            const contribText = await contribRes.text();
            const cropsText = await cropsRes.text();
            const assetText = (assetRes.ok && assetRes.text) ? await assetRes.text() : '';
            const bioText = await bioRes.text();
            const harvestText = await harvRes.text();
            const targetsText = await targetsRes.text();
            const misText = (misRes.ok && misRes.text) ? await misRes.text() : '';
            const masterText = (masterRes.ok && masterRes.text) ? await masterRes.text() : '';
            const irriText = (irriRes.ok && irriRes.text) ? await irriRes.text() : '';

            if (masterText) {
                try {
                    const lines = masterText.trim().split(/\r?\n/).filter(l => l.trim());
                    if (lines.length > 1) {
                        const parsedList: MasterActivityItem[] = [];
                        lines.slice(1).forEach(line => {
                            const parts = parseLine(line);
                            const code = (parts[0] || '').trim();
                            const name = (parts[1] || '').trim();
                            if (code && name) {
                                parsedList.push({ code, name });
                            }
                        });
                        if (parsedList.length > 0) {
                            setMasterActivities(parsedList);
                        }
                    }
                } catch (e) {
                    console.warn("Failed to parse master activities CSV:", e);
                }
            }

            if (misText) {
                try {
                    const lines = misText.trim().split(/\r?\n/).filter(l => l.trim());
                    if (lines.length > 1) {
                        const rows = lines.slice(1).map(line => {
                            const parts = parseLine(line);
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
                } catch (e) {
                    console.warn("Failed to parse misTargets:", e);
                }
            }

            const parsedBens = parseCSV(benText);
            const parsedTargets = (() => {
                if (!targetsText) return [];
                const lines = targetsText.trim().split(/\r?\n/).filter(l => l.trim());
                if (lines.length < 1) return [];
                const headers = parseLine(lines[0]).map(h => h.trim().toUpperCase());
                return lines.slice(1).map(line => {
                    const vals = parseLine(line);
                    const obj: any = {};
                    headers.forEach((h, i) => { if (h) obj[h] = vals[i] || ''; });
                    return obj;
                });
            })();

            const materialTargetsByCode = new Map<string, { targetPerAcre: number, unit: string, name: string }>();
            parsedTargets.forEach(row => {
                const code = (row['MATERIAL ID'] || '').trim().toUpperCase();
                const materialName = row['MATERIAL NAME'] || '';
                const targetStr = row['TARGET'];
                const units = row['UNITS'] || '';
                if (code && targetStr) {
                    const targetPerAcre = parseFloat(targetStr);
                    if (!isNaN(targetPerAcre)) {
                        materialTargetsByCode.set(code, { targetPerAcre, unit: units, name: materialName });
                    }
                }
            });
            
            // Create a lookup for village -> cluster to assign clusters to "crops-only" farmers
            const villageClusterMap = new Map<string, string>();
            parsedBens.forEach(b => {
                const vNorm = b.village.toUpperCase();
                if (vNorm && b.cluster && b.cluster !== 'N/A' && b.cluster !== 'All') {
                    villageClusterMap.set(vNorm, b.cluster);
                }
            });

            const rawCsv = (csv: string) => {
                const lines = csv.trim().split(/\r?\n/).filter(l => l.trim());
                if (lines.length < 1) return [];
                const headers = parseLine(lines[0]).map(h => h.trim().toUpperCase());
                return lines.slice(1).map(line => {
                    const vals = parseLine(line);
                    const obj: any = {};
                    headers.forEach((h, i) => obj[h] = vals[i] || '');
                    return obj;
                });
            };
            const parsedContribs = rawCsv(contribText);
            const parsedCropsRaw = rawCsv(cropsText);
            const parsedAssets = rawCsv(assetText);
            const parsedBio = rawCsv(bioText);
            const parsedHarvest = rawCsv(harvestText);

        const bioMap = new Map<string, BioInputRecord[]>();
        parsedBio.forEach(row => {
            const hhId = row['HH_Id'] || row['HH_ID'] || row['FARMER_ID'] || row['HH ID'] || row['HHID'] || row['FARMER ID'] || row['FID'] || Object.values(row).find((v:any) => normalizeId(v).startsWith('F'));
            if (hhId) {
                const normId = normalizeId(hhId);
                const current = bioMap.get(normId) || [];
                
                // Construct type including quantity if available
                let typeStr = row['INPUTS_APPLIED'] || row['TYPE'] || row['BIO_INPUT_TYPE'] || row['BIO INPUT TYPE'] || row['BIOINPUT'] || 'Unknown';
                const qtyKeys = Object.keys(row).filter(k => k.includes('QUANTITY') || k.includes('KGS'));
                const qtyStrs = qtyKeys.map(k => row[k]).filter(v => v);
                if (qtyStrs.length > 0) {
                    typeStr += ` (${qtyStrs.join(', ')})`;
                }
                if (row['BIOINPUTS_SOURCE']) {
                    typeStr += ` - Source: ${row['BIOINPUTS_SOURCE']}`;
                }

                let finalPhoto = formatDriveUrl(row['PHOTOS'] || row['PHOTO'] || row['IMAGE'] || row['PICTURE'] || row['PHOTO_LINK'] || '');
                if (finalPhoto && !finalPhoto.startsWith('http') && row['PARENT_KEY']) {
                    finalPhoto = `/api/odk/image?form=${encodeURIComponent('NF- Activities')}&submissionId=${encodeURIComponent(row['PARENT_KEY'])}&filename=${encodeURIComponent(finalPhoto)}`;
                }

                current.push({
                    date: row['APPLICATION_DATE_BIO_INPUT'] || row['DATE'] || row['SUBMISSIONDATE'] || row['SUBMISSION DATE'] || '',
                    type: typeStr,
                    photo: finalPhoto,
                    parentKey: row['PARENT_KEY']
                });
                bioMap.set(normId, current);
            }
        });

        const harvestMap = new Map<string, HarvestRecord[]>();
        parsedHarvest.forEach(row => {
            const hhId = row['HH_Id'] || row['HH_ID'] || row['FARMER_ID'] || row['HH ID'] || row['HHID'] || row['FARMER ID'] || row['FID'] || Object.values(row).find((v:any) => normalizeId(v).startsWith('F'));
            if (hhId) {
                const normId = normalizeId(hhId);
                const current = harvestMap.get(normId) || [];
                
                // Fetch quantity
                const yieldRaw = row['YIELD_QNTL'] || row['YIELD'] || row['QTY'] || row['QUANTITY'] || row['HARVEST_AMT'] || '0';
                const yieldKgs = parseFloat(yieldRaw) || 0;
                
                const cropName = row['CROP_HARVESTED'] || row['CROP_TYPE'] || row['CROP'] || 'Unknown Crop';
                const yieldStr = yieldKgs > 0 ? `${cropName} - ${yieldKgs} KG` : cropName;

                let finalPhoto = formatDriveUrl(row['PHOTO'] || row['PHOTOS'] || row['IMAGE'] || row['PICTURE'] || row['PHOTO_LINK'] || '');
                if (finalPhoto && !finalPhoto.startsWith('http') && row['PARENT_KEY']) {
                    finalPhoto = `/api/odk/image?form=${encodeURIComponent('NF- Activities')}&submissionId=${encodeURIComponent(row['PARENT_KEY'])}&filename=${encodeURIComponent(finalPhoto)}`;
                }

                current.push({
                    date: row['DATE_HARVEST'] || row['DATE'] || row['SUBMISSIONDATE'] || row['SUBMISSION DATE'] || '',
                    yieldQty: yieldStr,
                    photo: finalPhoto,
                    parentKey: row['PARENT_KEY'],
                    cropName: cropName,
                    yieldKgs: yieldKgs
                });
                harvestMap.set(normId, current);
            }
        });



            const cropsMap = new Map<string, CropRecord[]>();
            const cropsInfoMap = new Map<string, any>(); // To store name, gp, village for synthetic records
            const cropYearSet = new Set<string>();
            const cropSeasonSet = new Set<string>();
            
            parsedCropsRaw.forEach(row => {
                const yearVal = (row['YEAR'] || row['PLOT_REG-YEAR_ONLY'] || '').trim();
                const seasonVal = (row['PLOT_REG-SEASON'] || row['SEASON'] || '').trim();
                if (yearVal) cropYearSet.add(yearVal);
                if (seasonVal) cropSeasonSet.add(seasonVal);

                const rawShowId = row['PLOT_REG-SHOW_FARMER_ID'];
                const validShowId = rawShowId && rawShowId !== '0' ? rawShowId : '';
                const hhId = row['PLOT_REG-FARMER_ID'] || row['HH ID'] || row['HH_ID'] || row['HH_Id'] || row['HHID'] || row['HOUSE HOLD ID'] || row['HOUSEHOLD ID'] || row['FARMER ID'] || row['FID'] || validShowId;
                if (hhId) {
                    const normId = normalizeId(hhId);
                    if (!normId || normId === '0') return;

                    const plotLat = parseFloat(row['PLOT_REG-PLOT_GPS-LATITUDE'] || row['LAT'] || row['LATITUDE'] || '0') || 0;
                    const plotLng = parseFloat(row['PLOT_REG-PLOT_GPS-LONGITUDE'] || row['LONG'] || row['LONGITUDE'] || '0') || 0;

                    // Store farmer info for synthetic records
                    if (!cropsInfoMap.has(normId)) {
                        cropsInfoMap.set(normId, {
                            name: row['FARMER NAME'] || row['NAME'] || 'Unknown Farmer',
                            gp: row['GP'] || '',
                            village: row['VILLAGE'] || '',
                            lat: plotLat,
                            lng: plotLng
                        });
                    }

                    const mainCropVal = (row['PLOT_REG-MAIN_CROP'] && row['PLOT_REG-MAIN_CROP'].toLowerCase() !== 'others')
                        ? row['PLOT_REG-MAIN_CROP']
                        : (row['PLOT_REG-MAIN_CROP_OTHERS'] || row['PLOT_REG-MAIN_CROP'] || '');

                    const current = cropsMap.get(normId) || [];
                    current.push({
                        hhId: hhId,
                        cropType: row['PLOT_REG-CROP_TYPE'] || '',
                        extent: parseFloat(row['EXTENT'] || row['PLOT_REG-AREA'] || '0') || 0,
                        sowingDate: row['PLOT_REG-SOWING_DATE'] || '',
                        soilType: row['PLOT_REG-SOIL_TYPE'] || '',
                        irrigationSource: row['PLOT_REG-IRRIGATION_SOURCE'] || '',
                        cropModel: row['PLOT_REG-CROP_MODEL'] || '',
                        mainCrop: mainCropVal,
                        interCrops: row['PLOT_REG-INTER_CROPS'] || '',
                        area: row['PLOT_REG-AREA'] || '',
                        season: seasonVal,
                        year: yearVal,
                        lat: plotLat,
                        lng: plotLng
                    });
                    cropsMap.set(normId, current);
                }
            });

            setCropYears(Array.from(cropYearSet).sort((a, b) => b.localeCompare(a)));
            setCropSeasons(Array.from(cropSeasonSet).sort());

            const contribMap = new Map<string, Record<string, number>>();
            parsedContribs.forEach(row => {
                const hhId = row['HH_Id'] || row['FARMERID'] || row['FID'] || row['ID'] || row['FARMER ID'] || row['HHID'] || row['HH ID'] || row['HH_ID'];
                if (hhId) {
                    const normId = normalizeId(hhId);
                    const current = contribMap.get(normId) || {};
                    const idHeaders = [
                        'HH_Id', 'FARMERID', 'FID', 'ID', 'FARMER ID', 'HHID', 'HH ID', 'HH_ID', 
                        'BENID', 'BEN_ID', 'FARMER_ID', 'DATE', 'TIMESTAMP', 'TIME', 
                        'SUBMISSIONDATE', 'VILLAGE', 'GP', 'CLUSTER', 'NAME', 'FARMER NAME',
                        'HHHEADNAME', 'BENEFICIARYNAME', 'CASTE', 'CATEGORY'
                    ];
                    Object.entries(row).forEach(([key, val]) => {
                        const kUpper = key.toUpperCase();
                        if (!idHeaders.includes(kUpper)) {
                            const amount = parseFloat((val?.toString() || '').replace(/[^0-9.]/g, '') || '0') || 0;
                            if (amount > 0) {
                                current[key] = (current[key] || 0) + amount;
                            }
                        }
                    });
                    contribMap.set(normId, current);
                }
            });

            // Parse Assets for materialsReceived
            const assetMap = new Map<string, Record<string, number>>();
            parsedAssets.forEach(row => {
                const activityStr = String(row['ACTIVITY'] || '').toUpperCase();
                if (activityStr.includes('CROP')) {
                    const hhId = row['HH_Id'] || row['FARMER ID'] || row['BEN_ID'] || row['BENID'] || row['HH ID'] || row['HHID'] || row['HH_ID'];
                    if (hhId) {
                        const normId = normalizeId(hhId);
                        const current = assetMap.get(normId) || {};
                        const code = String(row['MATERIAL_ID'] || '').trim().toUpperCase();
                        let materialName = row['THIS_MATERIAL_LABEL']?.trim() || code;
                        
                        if (materialTargetsByCode.has(code)) {
                            materialName = materialTargetsByCode.get(code)!.name;
                        } else if (!materialName) {
                            materialName = 'Unknown Material';
                        }
                        
                        const count = parseFloat(row['MATERIALS_DETAILS-MATERIAL_COUNT'] || '0') || 0;
                        if (materialName && count > 0) {
                            current[materialName] = (current[materialName] || 0) + count;
                        }
                        assetMap.set(normId, current);
                    }
                }
            });

            // Parse Irrigation Dataset (authoritative list for Irrigation Extent & Site, keeping all 48 beneficiary rows = 50.08 Ac)
            const parsedIrriRaw = rawCsv(irriText);
            const irriBensRaw: BeneficiaryRecord[] = parsedIrriRaw.map(row => {
                const hhId = row['HOUSE HOLD ID'] || row['HOUSEHOLD ID'] || row['HH_ID'] || row['HH ID'] || row['HH_Id'] || row['HHID'] || row['FARMER ID'] || row['FID'];
                const normId = normalizeId(hhId);
                const extentVal = parseFloat(row['EXTENT'] || '0') || 0;
                const actName = row['ACTIVITY'] || 'Fixed_Irrigation';
                return {
                    hhId: hhId || normId,
                    name: row['NAME'] || row['BENEFICIARY NAME'] || 'Unknown Farmer',
                    activity: actName,
                    gp: row['GP'] || '',
                    village: row['VILLAGE'] || '',
                    age: row['AGE'] || '',
                    benId: row['BENEFICIARY ID'] || row['BENEFICIARY_ID'] || row['BEN_ID'] || '',
                    cluster: row['CLUSTER'] || 'Other',
                    lat: parseFloat(row['LAT'] || row['LATITUDE'] || '0') || 0,
                    lng: parseFloat(row['LONG'] || row['LONGITUDE'] || '0') || 0,
                    photo: row['PHOTO'] || row['PHOTO_LINK'] || '',
                    extent: extentVal,
                    contribution: (contribMap.get(normId) || {})['Irrigation'] || 0,
                    cropDetails: cropsMap.get(normId),
                    bioInputs: bioMap.get(normId),
                    harvests: harvestMap.get(normId),
                    materialsReceived: assetMap.get(normId)
                };
            }).filter(b => b.hhId);

            // Build lookup from master beneficiaries (for lat, lng, photo, contribution fallback)
            const masterIrriByBenId = new Map<string, any>();
            const masterIrriByHhId = new Map<string, any>();
            parsedBens.forEach(b => {
                if (b.activity.toLowerCase().includes('irrigation')) {
                    const normBen = normalizeId(b.benId);
                    const normHh = normalizeId(b.hhId);
                    if (normBen && !masterIrriByBenId.has(normBen)) masterIrriByBenId.set(normBen, b);
                    if (normHh && !masterIrriByHhId.has(normHh)) masterIrriByHhId.set(normHh, b);
                }
            });

            const irriBens: BeneficiaryRecord[] = irriBensRaw.map(irri => {
                const normBen = normalizeId(irri.benId);
                const normId = normalizeId(irri.hhId);
                const masterRec = (normBen && masterIrriByBenId.get(normBen)) || masterIrriByHhId.get(normId);
                const userContribs = contribMap.get(normId) || {};
                const actUpper = irri.activity.toUpperCase();
                const contribKey = Object.keys(userContribs).find(k => k.toUpperCase().includes(actUpper) || actUpper.includes(k.toUpperCase()) || k.toUpperCase().includes('IRRIGATION'));
                const contribVal = contribKey ? userContribs[contribKey] : irri.contribution;

                return {
                    ...irri,
                    lat: irri.lat || masterRec?.lat || 0,
                    lng: irri.lng || masterRec?.lng || 0,
                    photo: irri.photo || masterRec?.photo || '',
                    cluster: (irri.cluster && irri.cluster !== 'Other') ? irri.cluster : (masterRec?.cluster || 'Other'),
                    gp: irri.gp || masterRec?.gp || '',
                    village: irri.village || masterRec?.village || '',
                    contribution: contribVal || 0
                };
            });

            const irriActivitiesPresent = new Set(irriBens.map(b => b.activity.toUpperCase()));

            const processedBens = parsedBens
                // Replace master rows for activities covered authoritatively by IRRIGATION_DATA_URL so all beneficiary rows & full extent (e.g. 50.08 Ac) are preserved
                .filter(b => !irriActivitiesPresent.has(b.activity.toUpperCase()))
                .map(b => {
                    const normId = normalizeId(b.hhId);
                    const userContribs = contribMap.get(normId) || {};
                    const isCropsActivity = b.activity.toLowerCase() === 'crops';
                    const isIrrigationActivity = b.activity.toLowerCase().includes('irrigation');

                    const cropDetails = (isCropsActivity || isIrrigationActivity) ? cropsMap.get(normId) : undefined;
                    const userAssets = assetMap.get(normId) || {};
                    const bioInputs = (isCropsActivity || isIrrigationActivity) ? bioMap.get(normId) : undefined;
                    const harvests = (isCropsActivity || isIrrigationActivity) ? harvestMap.get(normId) : undefined;
                    
                    // Find contribution matching activity
                    const activityUpper = b.activity.toUpperCase();
                    const isGoatActivity = activityUpper.includes('GOAT');
                    
                    const activityKey = Object.keys(userContribs).find(k => {
                        const keyUpper = k.toUpperCase();
                        const isKeyGoat = keyUpper.includes('GOAT');
                        
                        // Match if keys are similar or both are goat-related
                        return keyUpper.includes(activityUpper) || 
                               activityUpper.includes(keyUpper) || 
                               (isGoatActivity && isKeyGoat);
                    });
                    
                    const contribution = activityKey ? userContribs[activityKey] : 0;

                    let materialTargets: Record<string, number> | undefined = undefined;
                    if (isCropsActivity && cropDetails) {
                        const totalExtent = cropDetails.reduce((sum, c) => sum + (c.extent || 0), 0);
                        materialTargets = {};
                        materialTargetsByCode.forEach((meta, code) => {
                            const targetVal = (code === 'HDFC-A1.11-0044' || code === 'HDFC-A1.11-0051') 
                                ? meta.targetPerAcre 
                                : meta.targetPerAcre * totalExtent;
                            materialTargets![meta.name] = (materialTargets![meta.name] || 0) + targetVal;
                        });
                    }

                    return {
                        ...b,
                        contribution,
                        cropDetails,
                        normId,
                        materialsReceived: userAssets,
                        materialTargets,
                        bioInputs,
                        harvests
                    };
                });

            // Augment with missing crops records
            const existingCropsIds = new Set(
                processedBens
                    .filter(b => b.activity.toLowerCase() === 'crops')
                    .map(b => b.normId)
            );

            const augmentedBens: BeneficiaryRecord[] = [...processedBens];
            cropsMap.forEach((plots, normId) => {
                if (!existingCropsIds.has(normId)) {
                    const info = cropsInfoMap.get(normId);
                    const villageNorm = (info?.village || '').toUpperCase();
                    const cluster = villageClusterMap.get(villageNorm) || 'Other';
                    
                    const materialTargets: Record<string, number> = {};
                    const totalExtent = plots.reduce((sum, c) => sum + (c.extent || 0), 0);
                    materialTargetsByCode.forEach((meta, code) => {
                        const targetVal = (code === 'HDFC-A1.11-0044' || code === 'HDFC-A1.11-0051') 
                            ? meta.targetPerAcre 
                            : meta.targetPerAcre * totalExtent;
                        materialTargets[meta.name] = (materialTargets[meta.name] || 0) + targetVal;
                    });
                    
                    augmentedBens.push({
                        hhId: plots[0].hhId,
                        name: info?.name || 'Unknown Farmer',
                        activity: 'crops',
                        gp: info?.gp || 'N/A',
                        village: info?.village || 'N/A',
                        age: '',
                        benId: '',
                        cluster: cluster,
                        lat: info?.lat || 0,
                        lng: info?.lng || 0,
                        photo: '',
                        contribution: 0,
                        cropDetails: plots,
                        materialsReceived: assetMap.get(normId) || {},
                        materialTargets: materialTargets,
                        bioInputs: bioMap.get(normId),
                        harvests: harvestMap.get(normId)
                    });
                }
            });

            setData([...augmentedBens, ...irriBens]);
        } catch (err: any) {
            console.warn("Fetch error:", err.message);
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        fetchData();
    }, [fetchData]);

    const matchRecordToMasterActivity = useCallback((m: MasterActivityItem, recActivity: string): boolean => {
        if (!recActivity) return false;
        const r = recActivity.toLowerCase().trim();
        const code = m.code.toLowerCase().trim();
        const name = m.name.toLowerCase().trim();

        if (r === name || r === code || r.includes(code)) return true;

        if (code === 'a.1.1' || name.includes('intensification')) {
            return r.includes('fixed_irrigation') || r.includes('intensification') || (r.includes('irrigation') && !r.includes('mobile'));
        }
        if (code === 'a.1.2' || name.includes('mobile')) {
            return r.includes('mobile');
        }
        if (code === 'a.1.3' || name.includes('eco-farm') || name.includes('farmpond') || name.includes('farm pond')) {
            return r.includes('farmpond') || r.includes('farm pond') || r.includes('eco');
        }
        if (code === 'a.1.4' || name.includes('bio resource') || name.includes('brc')) {
            return r.includes('brc') || r.includes('bio resource') || r.includes('bio');
        }
        if (code === 'a.1.5' || name.includes('custom hiring') || name.includes('chc')) {
            return r.includes('chc') || r.includes('custom hiring') || r.includes('hiring');
        }
        if (code === 'a.1.6' || name.includes('strengthening ib') || name.includes('enterprise cb')) {
            return r.includes('ib') || r.includes('enterprise') || r.includes('group') || r.includes('shg') || r.includes('institution');
        }
        if (code === 'a.1.7' || name.includes('poultry')) {
            return r.includes('poultry') || r.includes('byp');
        }
        if (code === 'a.1.8' || name.includes('goatery')) {
            return r.includes('goat') || r.includes('goatery') || r.includes('shed');
        }
        if (code === 'a.1.9' || name.includes('processing')) {
            return r.includes('processing');
        }
        if (code === 'a.1.10' || name.includes('fisheries')) {
            return r.includes('fish') || r.includes('fisheries');
        }
        if (code === 'a.1.11' || name.includes('crop diversification')) {
            return r.includes('crops') || r.includes('crop');
        }
        if (code === 'a.1.12' || name === 'capacity building') {
            return r === 'capacity building' || (r.includes('capacity') && !r.includes('farmer'));
        }
        if (code === 'a.1.13' || name.includes('capacity building of farmers')) {
            return r.includes('capacity building of farmers') || r.includes('training') || r.includes('farmer');
        }
        if (code === 'a.1.14' || name.includes('frp')) {
            return r.includes('frp');
        }
        if (code === 'a.1.15' || name.includes('video')) {
            return r.includes('video');
        }

        return false;
    }, []);

    const getTargetForMasterActivity = useCallback((m: MasterActivityItem): { target: number; unit: string } => {
        if (misTargets.length === 0) return { target: 0, unit: '' };
        const filtered = misTargets.filter(r => {
            if (selectedFY === 'ALL') return true;
            const fy = (r.financialYear || '').replace(/^FY\s*-\s*/i, '').trim();
            return fy === selectedFY || r.financialYear === selectedFY;
        });

        let sum = 0;
        let detectedUnit = '';
        filtered.forEach(r => {
            const tId = (r.activityId || '').toLowerCase().trim();
            const tName = (r.activityName || '').toLowerCase().trim();
            const code = m.code.toLowerCase().trim();
            const name = m.name.toLowerCase().trim();

            const isMatch = tId === code || tName === name ||
                (code === 'a.1.1' && (tName.includes('irrigation for crop intensification') || tName.includes('fixed_irrigation') || tName.includes('intensification'))) ||
                (code === 'a.1.2' && tName.includes('mobile irrigation')) ||
                (code === 'a.1.3' && (tName.includes('eco-farm') || tName.includes('farmpond') || tName.includes('farm pond'))) ||
                (code === 'a.1.4' && (tName.includes('bio resource') || tName.includes('brc'))) ||
                (code === 'a.1.5' && (tName.includes('custom hiring') || tName.includes('chc'))) ||
                (code === 'a.1.6' && (tName.includes('strengthening ib') || tName.includes('enterprise'))) ||
                (code === 'a.1.7' && tName.includes('poultry')) ||
                (code === 'a.1.8' && (tName.includes('goatery') || tName.includes('goat'))) ||
                (code === 'a.1.9' && tName.includes('processing')) ||
                (code === 'a.1.10' && (tName.includes('fisheries') || tName.includes('fish'))) ||
                (code === 'a.1.11' && (tName.includes('crop diversification') || tName.includes('crop'))) ||
                (code === 'a.1.12' && tName === 'capacity building') ||
                (code === 'a.1.13' && (tName.includes('farmers') || tName.includes('training'))) ||
                (code === 'a.1.14' && tName.includes('frp')) ||
                (code === 'a.1.15' && tName.includes('video'));

            if (isMatch) {
                sum += r.target;
                if (r.unit && !detectedUnit) detectedUnit = r.unit;
            }
        });
        return { target: sum, unit: detectedUnit };
    }, [misTargets, selectedFY]);

    const handleRefresh = (newPhotoUrl?: string, hhId?: string) => {
        if (newPhotoUrl && hhId) {
            setData(prev => prev.map(b => 
                b.hhId === hhId ? { ...b, photo: newPhotoUrl } : b
            ));
            setTimeout(() => fetchData(), 5000);
        } else {
            fetchData();
        }
    };

    const displayedActivities = useMemo(() => {
        if (selectedMasterCode === 'ALL') {
            return masterActivities;
        }
        return masterActivities.filter(m => m.code === selectedMasterCode);
    }, [masterActivities, selectedMasterCode]);

    if (loading) {
        return (
            <div className="flex flex-col items-center justify-center min-h-[60vh] gap-4">
                <Loader2 className="w-12 h-12 text-indigo-600 animate-spin" />
                <p className="text-xs font-black text-gray-400 uppercase tracking-[0.3em] animate-pulse">Synchronizing Master Activities Dashboards...</p>
            </div>
        );
    }

    return (
        <div className="w-full mx-auto space-y-8 pb-20">
            {onBack && (
                <button 
                    onClick={onBack}
                    className="flex items-center gap-2 text-xs font-black text-gray-400 uppercase tracking-widest hover:text-indigo-600 transition-colors mb-4 group"
                >
                    <ArrowLeft className="w-4 h-4 group-hover:-translate-x-1 transition-transform" />
                    Back to Dashboards
                </button>
            )}

            <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
                <div>
                    <div className="flex items-center gap-2 mb-2">
                        <span className="px-2.5 py-1 bg-indigo-100 dark:bg-indigo-900/50 text-indigo-600 dark:text-indigo-300 rounded-full text-[10px] font-black uppercase tracking-widest">
                            Frozen Master List (A.1.1 – A.1.15)
                        </span>
                    </div>
                    <h1 className="text-4xl font-black text-gray-900 dark:text-white uppercase tracking-tighter leading-none">
                        Activities Dashboards
                    </h1>
                    <p className="text-xs font-bold text-indigo-600 dark:text-indigo-400 uppercase tracking-widest mt-2 flex items-center gap-2">
                        <LayoutDashboard className="w-3 h-3" />
                        Unified Project Monitoring & Activity-Wise Tracking
                    </p>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                    <div className="flex items-center gap-2 bg-white dark:bg-gray-800 px-4 py-2.5 rounded-2xl shadow-sm border border-gray-100 dark:border-gray-700">
                        <Calendar className="w-4 h-4 text-indigo-600" />
                        <span className="text-[10px] font-black uppercase text-gray-400">Financial Year:</span>
                        <select 
                            value={selectedFY} 
                            onChange={(e) => setSelectedFY(e.target.value)}
                            className="bg-transparent text-xs font-bold text-gray-900 dark:text-white border-none outline-none cursor-pointer"
                        >
                            <option value="ALL">ALL FYs</option>
                            <option value="2025-26">2025-26</option>
                            <option value="2026-27">2026-27</option>
                            <option value="2027-28">2027-28</option>
                            <option value="2028-Part">2028-Part</option>
                        </select>
                    </div>

                    <button 
                        onClick={fetchData}
                        className="p-3.5 bg-white dark:bg-gray-800 rounded-2xl shadow-xl border border-gray-100 dark:border-gray-700 hover:scale-110 active:rotate-180 transition-all duration-500 group"
                        title="Refresh Data"
                    >
                        <RefreshCw className="w-5 h-5 text-indigo-600 group-hover:animate-spin" />
                    </button>
                </div>
            </div>

            {/* Quick Activity Filter Bar */}
            <div className="flex items-center gap-2 bg-white dark:bg-gray-900 p-3 rounded-2xl border border-gray-100 dark:border-gray-800 shadow-sm overflow-x-auto scrollbar-hide">
                <button
                    onClick={() => setSelectedMasterCode('ALL')}
                    className={`px-4 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all whitespace-nowrap flex items-center gap-2 ${
                        selectedMasterCode === 'ALL'
                        ? 'bg-indigo-600 text-white shadow-md'
                        : 'bg-gray-50 dark:bg-gray-800 text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-700'
                    }`}
                >
                    All 15 Activities
                    <span className="px-1.5 py-0.5 rounded-md text-[8px] bg-white/20 text-white">15</span>
                </button>
                {masterActivities.map((m) => (
                    <button
                        key={m.code}
                        onClick={() => setSelectedMasterCode(m.code)}
                        className={`px-3 py-2 rounded-xl text-[10px] font-black uppercase tracking-wider transition-all whitespace-nowrap flex items-center gap-1.5 ${
                            selectedMasterCode === m.code
                            ? 'bg-indigo-600 text-white shadow-md'
                            : 'bg-gray-50 dark:bg-gray-800 text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700'
                        }`}
                    >
                        <span className="font-mono text-indigo-400 dark:text-indigo-300">{m.code}</span>
                        <span className="truncate max-w-[120px]">{m.name}</span>
                    </button>
                ))}
            </div>

            <div className="space-y-4">
                {displayedActivities.map((m) => {
                    const activityData = data.filter(d => matchRecordToMasterActivity(m, d.activity));
                    const isExpanded = expandedActivity === m.code || expandedActivity === m.name;
                    const { target: targetVal, unit: targetUnit } = getTargetForMasterActivity(m);
                    const pct = targetVal > 0 ? Math.min(100, Math.round((activityData.length / targetVal) * 100)) : 0;

                    return (
                        <div 
                            key={m.code}
                            className={`bg-white dark:bg-gray-900 rounded-[2.5rem] shadow-2xl border transition-all duration-500 overflow-hidden ${
                                isExpanded 
                                ? 'border-indigo-500 ring-4 ring-indigo-500/10' 
                                : 'border-gray-100 dark:border-gray-800 hover:border-indigo-200'
                            }`}
                        >
                            <button
                                onClick={() => setExpandedActivity(isExpanded ? null : m.code)}
                                className="w-full flex items-center justify-between p-8 text-left group"
                            >
                                <div className="flex items-center gap-6 flex-1 min-w-0 pr-4">
                                    <div className={`w-16 h-16 rounded-3xl flex items-center justify-center transition-all duration-500 flex-shrink-0 ${
                                        isExpanded ? 'bg-indigo-600 text-white rotate-12' : 'bg-indigo-50 dark:bg-indigo-900/20 text-indigo-600 group-hover:rotate-12'
                                    }`}>
                                        <TrendingUp className="w-8 h-8" />
                                    </div>
                                    <div className="min-w-0 flex-1">
                                        <div className="flex items-center gap-3 flex-wrap">
                                            <span className="px-3 py-1 bg-indigo-600 text-white rounded-full text-xs font-mono font-black uppercase tracking-widest shadow-sm">
                                                {m.code}
                                            </span>
                                            <h2 className="text-2xl font-black text-gray-900 dark:text-white uppercase tracking-tight">{m.name}</h2>
                                            {targetVal > 0 && (
                                                <span className="px-3 py-1 bg-indigo-100 dark:bg-indigo-900/50 text-indigo-600 dark:text-indigo-300 rounded-full text-[10px] font-black uppercase tracking-widest">
                                                    Target: {targetVal} {targetUnit}
                                                </span>
                                            )}
                                        </div>
                                        <div className="flex items-center gap-4 mt-2 flex-wrap">
                                            {m.name.toLowerCase().includes('capacity building') ? (
                                                <span className="flex items-center gap-1 text-[10px] font-black text-indigo-600 dark:text-indigo-400 uppercase tracking-widest">
                                                    <Calendar className="w-3 h-3" />
                                                    Training & Event Reports
                                                </span>
                                            ) : (
                                                <>
                                                    <span className="flex items-center gap-1 text-[10px] font-black text-indigo-600 dark:text-indigo-400 uppercase tracking-widest">
                                                        <Users className="w-3 h-3" />
                                                        {activityData.length} {targetVal > 0 ? `/ ${targetVal}` : ''} Beneficiaries
                                                    </span>
                                                    {targetVal > 0 && (
                                                        <>
                                                            <span className="w-1 h-1 bg-gray-300 rounded-full" />
                                                            <span className="flex items-center gap-1 text-[10px] font-black text-emerald-600 dark:text-emerald-400 uppercase tracking-widest">
                                                                {pct}% Achieved
                                                            </span>
                                                        </>
                                                    )}
                                                    <span className="w-1 h-1 bg-gray-300 rounded-full" />
                                                    {m.name.toUpperCase().includes('IRRIGATION') ? (() => {
                                                        const totalBenAc = activityData.reduce((sum, d) => sum + (d.extent || 0), 0);
                                                        const seenHh = new Set<string>();
                                                        let cropCovAc = 0;
                                                        activityData.forEach(d => {
                                                            const nid = normalizeId(d.hhId);
                                                            if (nid && !seenHh.has(nid)) {
                                                                seenHh.add(nid);
                                                                cropCovAc += d.cropDetails?.reduce((s, c) => s + (c.extent || 0), 0) || 0;
                                                            }
                                                        });
                                                        return (
                                                            <span className="flex items-center gap-1 text-[10px] font-black text-amber-600 dark:text-amber-400 uppercase tracking-widest">
                                                                <TrendingUp className="w-3 h-3" />
                                                                {cropCovAc.toFixed(2)} / {totalBenAc.toFixed(2)} Acres Covered
                                                            </span>
                                                        );
                                                    })() : m.name.toUpperCase().includes('CROP') ? (
                                                        <span className="flex items-center gap-1 text-[10px] font-black text-amber-600 dark:text-amber-400 uppercase tracking-widest">
                                                            <TrendingUp className="w-3 h-3" />
                                                            {activityData.reduce((sum, d) => sum + (d.cropDetails?.reduce((s, c) => s + (c.extent || 0), 0) || 0), 0).toFixed(2)} Acres
                                                        </span>
                                                    ) : (
                                                        <span className="flex items-center gap-1 text-[10px] font-black text-emerald-600 dark:text-emerald-400 uppercase tracking-widest">
                                                            <IndianRupee className="w-3 h-3" />
                                                            ₹{activityData.reduce((sum, d) => sum + (d.contribution || 0), 0).toLocaleString()}
                                                        </span>
                                                    )}
                                                </>
                                            )}
                                        </div>

                                        {targetVal > 0 && (
                                            <div className="w-full max-w-xs bg-gray-100 dark:bg-gray-800 h-2 rounded-full overflow-hidden mt-3">
                                                <div 
                                                    className={`h-full rounded-full transition-all duration-500 ${pct >= 100 ? 'bg-emerald-500' : 'bg-indigo-600'}`} 
                                                    style={{ width: `${pct}%` }} 
                                                />
                                            </div>
                                        )}
                                    </div>
                                </div>
                                <div className={`p-4 rounded-2xl transition-all duration-500 ${isExpanded ? 'bg-indigo-600 text-white rotate-180' : 'bg-gray-50 dark:bg-gray-800 text-gray-400'}`}>
                                    <ChevronDown className="w-6 h-6" />
                                </div>
                            </button>

                            {isExpanded && (
                                <div className="border-t border-gray-50 dark:border-gray-800 animate-in slide-in-from-top-4 duration-500">
                                    {m.name.toLowerCase().includes('capacity building') ? (
                                        <CapacityBuildingDashboard />
                                    ) : (m.code === 'A.1.1' || m.name.toLowerCase().includes('irrigation for crop intensification')) ? (
                                        <div className="p-4 sm:p-6">
                                            <WaterCollectiveModule embedded />
                                        </div>
                                    ) : (
                                        <ActivityDashboardContent 
                                            data={activityData} 
                                            targetCount={targetVal}
                                            targetUnit={targetUnit}
                                            activityName={m.name}
                                            cropYears={cropYears}
                                            cropSeasons={cropSeasons}
                                            onRefresh={handleRefresh}
                                        />
                                    )}
                                </div>
                            )}
                        </div>
                    );
                })}
            </div>
        </div>
    );
};

export default ActivityDashboards;
