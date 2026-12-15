import { ExecutiveDashboard } from './ExecutiveDashboard';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { 
    Users, MapPin, Filter, Search, 
    Download, X, ArrowUpDown, ArrowUp,
    Activity as ActivityIcon, UserCheck,
    ChevronDown, ChevronUp, ArrowLeft,
    TrendingUp, TrendingDown, Target, Package, CheckCircle, AlertTriangle, Lightbulb, Calendar, Map as MapIcon, Heart, Star, LayoutDashboard, Database, RefreshCw, Clock, Image as ImageIcon
} from 'lucide-react';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { BENEFICIARY_DATA_URL, MASTER_TARGETS_URL, CONTRIBUTION_DATA_URL, BASELINE_DATA_URL, MATERIAL_CONTRIBUTION_URL, getProxyUrl, ACQUITTANCE_SCRIPT_URL } from '../config';
import { useAuth } from '../hooks/useAuth';
import {
    fetchOdkMaterialDistributions,
    normalizeActivityName as normalizeSharedActivityName,
    normalizeBeneficiaryId,
    makeBenActivityKey as makeSharedBenActivityKey,
    formatClusterLabel,
    type OdkMaterialDistributionRecord
} from '../utils/materialDistribution';

function cn(...inputs: ClassValue[]) {
    return twMerge(clsx(inputs));
}

interface ActivityTarget {
    cluster: string;
    activity: string;
    target: number;
    contributionTarget: number;
    financialYear: string;
    materialTarget: number;
}

interface Asset {
    code: string;
    materialId: string;
    label: string;
    count: number;
    unit: string;
    date: string;
    distributor: string;
    activity?: string;
    photo?: string;
    parentKey?: string;
    rowKey?: string;
    targetContribution?: number;
    acquittanceReceived?: boolean;
}

interface Beneficiary {
    hhId: string;
    hhHeadName: string;
    activity: string;
    beneficiaryName: string;
    beneficiaryId: string;
    age: number;
    gender: string;
    phoneNumber: string;
    cluster: string;
    gp: string;
    village: string;
    assets: Asset[];
    contribution: number;
    targetContribution: number;
    financialYear?: string;
    registrationDate?: string;
}

const COLORS = ['#6366f1', '#ec4899', '#10b981', '#f59e0b', '#3b82f6', '#8b5cf6', '#f43f5e'];

const formatDriveUrl = (url: string) => {
    if (!url) return '';
    if (url.includes('drive.google.com')) {
        const idMatch = url.match(/[-\w]{25,}/);
        if (idMatch) {
            return `https://docs.google.com/uc?export=view&id=${idMatch[0]}`;
        }
    }
    return url;
};

const MoneyTooltip = ({ active, payload }: any) => {
    if (active && payload && payload.length) {
        const data = payload[0].payload;
        return (
            <div className="bg-white dark:bg-gray-800 p-3 rounded-xl shadow-xl border border-gray-100 dark:border-gray-700 min-w-[140px]">
                <p className="text-[10px] font-black uppercase text-gray-400 mb-2 border-b border-gray-100 dark:border-gray-700 pb-1">{data.name}</p>
                <div className="flex flex-col gap-1.5">
                    {payload.map((entry: any, index: number) => (
                        <div key={index} className="flex justify-between items-center gap-4">
                            <div className="flex items-center gap-1.5">
                                <div className="w-2 h-2 rounded-full" style={{ backgroundColor: entry.color }} />
                                <span className="text-[9px] font-black uppercase text-gray-500 dark:text-gray-400">{entry.name}</span>
                            </div>
                            <span className="text-[10px] font-black text-gray-900 dark:text-white">
                                ₹{entry.value >= 1000 ? (entry.value / 1000).toFixed(entry.value % 1000 === 0 ? 0 : 1) + 'k' : (entry.value || 0).toLocaleString()}
                            </span>
                        </div>
                    ))}
                </div>
            </div>
        );
    }
    return null;
};

const CustomTooltip = ({ active, payload }: any) => {
    if (active && payload && payload.length) {
        const data = payload[0].payload;
        return (
            <div className="bg-white dark:bg-gray-800 p-3 rounded-xl shadow-xl border border-gray-100 dark:border-gray-700">
                <p className="text-[10px] font-black uppercase text-gray-400 mb-1">{data.name}</p>
                <div className="flex items-baseline gap-2">
                    <p className="text-lg font-black text-indigo-600 dark:text-indigo-400">
                        {(data.value || 0).toLocaleString()}
                    </p>
                    {data.percentage !== undefined && (
                        <p className="text-[10px] font-black text-gray-400">({data.percentage.toFixed(1)}%)</p>
                    )}
                </div>
                <p className="text-[8px] font-black uppercase text-gray-400 mt-1 italic">Click to filter</p>
            </div>
        );
    }
    return null;
};

const ACQUITTANCE_CACHE_KEY = 'acquittance_pending_updates';

export function getPendingAcquittances(): Record<string, string> {
    try {
        if (typeof window !== 'undefined') {
            const stored = localStorage.getItem(ACQUITTANCE_CACHE_KEY);
            return stored ? JSON.parse(stored) : {};
        }
        return {};
    } catch {
        return {};
    }
}

export function setPendingAcquittance(rowKey: string, value: string) {
    try {
        if (typeof window !== 'undefined') {
            const pending = getPendingAcquittances();
            pending[rowKey] = value;
            localStorage.setItem(ACQUITTANCE_CACHE_KEY, JSON.stringify(pending));
        }
    } catch (e) {
        // ignore
    }
}

const BeneficiaryExpandedDetails: React.FC<{ b: Beneficiary, setPreviewImage: (url: string) => void, formatDriveUrl: (url: string) => string }> = ({ b, setPreviewImage, formatDriveUrl }) => {
    const totalTarget = b.targetContribution || 0;
    const { user } = useAuth();
    const isProjectRole = user?.role === 'admin' || user?.role === 'da' || user?.role === 'project';
    
    const [localAssets, setLocalAssets] = useState(b.assets);
    const [updatingAsset, setUpdatingAsset] = useState<string | null>(null);

    useEffect(() => {
        setLocalAssets(b.assets);
    }, [b.assets]);

    const handleAcquittanceToggle = async (assetIndex: number, currentValue: boolean) => {
        const asset = localAssets[assetIndex];
        const newValue = !currentValue;
        
        const newAssets = [...localAssets];
        newAssets[assetIndex] = { ...asset, acquittanceReceived: newValue };
        setLocalAssets(newAssets);
        setUpdatingAsset(`${b.beneficiaryId}-${b.activity}-${assetIndex}`);
        
        if (asset.rowKey) {
            setPendingAcquittance(asset.rowKey, newValue ? 'Yes' : 'No');
        }

        try {
            const payload = {
                action: 'updateAcquittance',
                hhId: b.hhId,
                beneficiaryId: b.beneficiaryId,
                materialId: asset.materialId || asset.code,
                rowKey: asset.rowKey,
                parentKey: asset.parentKey,
                label: asset.label,
                acquittanceReceived: newValue ? 'Yes' : 'No',
                updatedBy: user?.username || 'Unknown',
                timestamp: new Date().toISOString()
            };

            const response = await fetch(ACQUITTANCE_SCRIPT_URL, {
                method: 'POST',
                headers: { 'Content-Type': 'text/plain' },
                body: JSON.stringify(payload)
            });
            
            const resultText = await response.text();
            console.log("Acquittance update response:", resultText);
            
            try {
                const resultJson = JSON.parse(resultText);
                if (resultJson.error) {
                    console.warn("Apps Script Error:", resultJson.error);
                }
            } catch (e) {
                // Not JSON or parse error
            }
        } catch (error) {
            console.warn('Failed to update acquittance:', error);
            const revertedAssets = [...localAssets];
            revertedAssets[assetIndex] = { ...asset, acquittanceReceived: currentValue };
            setLocalAssets(revertedAssets);
        } finally {
            setUpdatingAsset(null);
        }
    };

    return (
        <div className="animate-fade-in flex flex-col gap-4">
            {/* Beneficiary Details Slide Summary */}
            <div className="bg-gradient-to-r from-indigo-50 to-blue-50 dark:from-indigo-950/30 dark:to-blue-950/30 p-6 rounded-2xl border border-indigo-100 dark:border-indigo-900/50 shadow-sm space-y-4">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-indigo-100 dark:border-indigo-900/50 pb-4">
                    <div>
                        <div className="flex items-center gap-2">
                            <span className="px-2.5 py-0.5 bg-indigo-600 text-white rounded-md text-[9px] font-black uppercase tracking-wider">
                                Farmer ID: {b.hhId || b.beneficiaryId || 'N/A'}
                            </span>
                            <span className="text-[10px] font-bold text-gray-500 uppercase">Beneficiary ID: {b.beneficiaryId || 'N/A'}</span>
                        </div>
                        <h3 className="text-xl font-black text-gray-900 dark:text-white uppercase tracking-tight mt-1">
                            {b.beneficiaryName || 'Unnamed Beneficiary'}
                        </h3>
                    </div>
                    <div className="flex items-center gap-2">
                        <span className="px-3 py-1 bg-white dark:bg-gray-800 text-indigo-600 dark:text-indigo-400 rounded-xl text-xs font-black uppercase tracking-wider shadow-sm border border-indigo-100 dark:border-indigo-800">
                            {b.activity || 'General Activity'}
                        </span>
                    </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs font-bold text-gray-600 dark:text-gray-300">
                    <div>
                        <p className="text-[9px] font-black uppercase text-gray-400 tracking-widest">HH Head Name</p>
                        <p className="text-gray-900 dark:text-white uppercase mt-0.5">{b.hhHeadName || 'N/A'}</p>
                    </div>
                    <div>
                        <p className="text-[9px] font-black uppercase text-gray-400 tracking-widest">Age / Gender</p>
                        <p className="text-gray-900 dark:text-white uppercase mt-0.5">{b.age || '-'} Yrs / {b.gender || '-'}</p>
                    </div>
                    <div>
                        <p className="text-[9px] font-black uppercase text-gray-400 tracking-widest">Phone Number</p>
                        <p className="text-indigo-600 dark:text-indigo-400 font-mono mt-0.5">{b.phoneNumber || 'N/A'}</p>
                    </div>
                    <div>
                        <p className="text-[9px] font-black uppercase text-gray-400 tracking-widest">Location</p>
                        <p className="text-gray-900 dark:text-white uppercase mt-0.5">{b.village || 'N/A'}, {b.gp || 'N/A'} ({b.cluster || 'N/A'})</p>
                    </div>
                </div>
            </div>

            {/* Material Distribution */}
            <div className="bg-white dark:bg-gray-800 rounded-xl overflow-hidden border border-gray-100 dark:border-gray-700">
                <div className="w-full flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-4 bg-gray-50/50 dark:bg-gray-900/50">
                    <div>
                        <h4 className="text-[11px] font-black uppercase text-indigo-600 dark:text-indigo-400 tracking-widest flex items-center gap-2">
                            <Package className="w-3.5 h-3.5" />
                            Material Distribution
                        </h4>
                        <p className="text-[10px] font-bold text-gray-500 dark:text-gray-400 mt-0.5">
                            Beneficiary: <span className="text-gray-800 dark:text-gray-200">{b.beneficiaryName || 'N/A'}</span> ({b.beneficiaryId || 'N/A'}) • Activity: <span className="text-indigo-600 dark:text-indigo-400">{b.activity || 'N/A'}</span>
                        </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                        <span className="px-2.5 py-0.5 bg-indigo-50 dark:bg-indigo-900/30 text-indigo-600 dark:text-indigo-400 rounded text-[9px] font-black uppercase">
                            {localAssets.length} {localAssets.length === 1 ? 'Record' : 'Records'}
                        </span>
                        {localAssets.length > 0 && Array.from(
                            localAssets.reduce((acc, a) => {
                                const unit = (a.unit || 'Units').trim();
                                acc.set(unit, (acc.get(unit) || 0) + (a.count || 0));
                                return acc;
                            }, new Map<string, number>()).entries()
                        ).map(([unit, qty]) => (
                            <span key={unit} className="px-2 py-0.5 bg-emerald-50 dark:bg-emerald-900/20 text-emerald-700 dark:text-emerald-400 rounded text-[9px] font-black uppercase">
                                {Number.isInteger(qty) ? qty.toLocaleString() : qty.toFixed(2)} {unit}
                            </span>
                        ))}
                    </div>
                </div>
                <div className="border-t border-gray-100 dark:border-gray-700">
                    {localAssets.length > 0 ? (
                        <div className="overflow-x-auto">
                            <table className="w-full text-left border-collapse">
                                <thead>
                                    <tr className="bg-gray-50/70 dark:bg-gray-900/40 border-b border-gray-100 dark:border-gray-700 text-[9px] font-black uppercase tracking-wider text-gray-500 dark:text-gray-400">
                                        <th className="px-4 py-2.5">S.No</th>
                                        <th className="px-4 py-2.5">Beneficiary ID</th>
                                        <th className="px-4 py-2.5">Beneficiary Name</th>
                                        <th className="px-4 py-2.5">Material Name</th>
                                        <th className="px-4 py-2.5 text-right">Quantity</th>
                                        <th className="px-4 py-2.5">Unit</th>
                                        <th className="px-4 py-2.5">Distribution Date</th>
                                        <th className="px-4 py-2.5">Distributor</th>
                                        <th className="px-4 py-2.5 text-center">Photo</th>
                                        {isProjectRole && <th className="px-4 py-2.5 text-center">Acquittance</th>}
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-gray-100 dark:divide-gray-700/70 text-xs">
                                    {localAssets.map((asset, idx) => (
                                        <tr key={asset.rowKey || `${asset.parentKey}-${asset.code}-${idx}`} className="hover:bg-gray-50/60 dark:hover:bg-gray-700/20 transition-colors">
                                            <td className="px-4 py-2.5 font-bold text-gray-400">{idx + 1}</td>
                                            <td className="px-4 py-2.5 font-mono text-[11px] font-bold text-gray-700 dark:text-gray-300 whitespace-nowrap">{b.beneficiaryId || 'N/A'}</td>
                                            <td className="px-4 py-2.5 font-bold text-gray-800 dark:text-gray-200 whitespace-nowrap">{b.beneficiaryName || 'N/A'}</td>
                                            <td className="px-4 py-2.5">
                                                <div className="font-black text-gray-900 dark:text-white">{asset.label || asset.code || 'Unknown Material'}</div>
                                                {(asset.materialId || asset.code) && (
                                                    <div className="text-[10px] font-mono text-gray-400">
                                                        {asset.materialId || asset.code}
                                                    </div>
                                                )}
                                            </td>
                                            <td className="px-4 py-2.5 text-right font-black text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                                                {Number.isInteger(asset.count) ? asset.count.toLocaleString() : asset.count.toFixed(2)}
                                            </td>
                                            <td className="px-4 py-2.5 whitespace-nowrap">
                                                <span className="px-2 py-0.5 bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300 rounded text-[10px] font-bold">
                                                    {asset.unit || '-'}
                                                </span>
                                            </td>
                                            <td className="px-4 py-2.5 text-[11px] font-semibold text-gray-600 dark:text-gray-300 whitespace-nowrap">
                                                {asset.date || '-'}
                                            </td>
                                            <td className="px-4 py-2.5 text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 whitespace-nowrap">
                                                {asset.distributor || '-'}
                                            </td>
                                            <td className="px-4 py-2.5 text-center">
                                                {asset.photo ? (
                                                    <button
                                                        type="button"
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            if (asset.photo?.startsWith('http')) {
                                                                setPreviewImage(formatDriveUrl(asset.photo));
                                                            } else if (asset.parentKey && asset.photo) {
                                                                setPreviewImage(`/api/odk/image?submissionId=${encodeURIComponent(asset.parentKey!)}&filename=${encodeURIComponent(asset.photo!)}&cb=${Date.now()}`);
                                                            }
                                                        }}
                                                        className="inline-flex items-center gap-1 px-2 py-1 bg-indigo-50 dark:bg-indigo-900/30 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-100 rounded text-[10px] font-bold transition-colors"
                                                    >
                                                        <ImageIcon className="w-3 h-3" /> View
                                                    </button>
                                                ) : (
                                                    <span className="text-[10px] text-gray-400">-</span>
                                                )}
                                            </td>
                                            {isProjectRole && (
                                                <td className="px-4 py-2.5 text-center" onClick={(e) => e.stopPropagation()}>
                                                    <label className={cn("relative inline-flex items-center", updatingAsset === `${b.beneficiaryId}-${b.activity}-${idx}` ? "opacity-50 cursor-not-allowed" : "cursor-pointer")}>
                                                        <input 
                                                            type="checkbox" 
                                                            className="sr-only peer"
                                                            checked={asset.acquittanceReceived || false}
                                                            onChange={() => handleAcquittanceToggle(idx, asset.acquittanceReceived || false)}
                                                            disabled={updatingAsset === `${b.beneficiaryId}-${b.activity}-${idx}`}
                                                        />
                                                        <div className="w-7 h-4 bg-gray-200 peer-focus:outline-none rounded-full peer dark:bg-gray-700 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-3 after:w-3 after:transition-all dark:border-gray-600 peer-checked:bg-indigo-500"></div>
                                                    </label>
                                                </td>
                                            )}
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    ) : (
                        <div className="p-6 text-center bg-gray-50/70 dark:bg-gray-900/40">
                            <p className="text-xs font-bold text-gray-500 dark:text-gray-400">
                                No material distribution records found for this beneficiary.
                            </p>
                        </div>
                    )}
                </div>
            </div>

            {/* Contribution Details */}
            {(b.contribution > 0 || totalTarget > 0) && (
            <div className="bg-white dark:bg-gray-800 rounded-xl overflow-hidden border border-gray-100 dark:border-gray-700">
                <div className="w-full flex items-center justify-between p-4 bg-gray-50/50 dark:bg-gray-900/50">
                    <h4 className="text-[10px] font-black uppercase text-indigo-500 tracking-widest">Contribution Details</h4>
                </div>
                <div className="p-4 border-t border-gray-100 dark:border-gray-700">
                    <div className="flex flex-col gap-2 p-4 bg-gray-50 dark:bg-gray-900/50 rounded-lg max-w-sm border border-gray-100 dark:border-gray-800">
                        <div className="flex justify-between items-center text-[10px] font-bold text-gray-500 uppercase">
                            <span>Activity</span>
                            <span>{b.activity}</span>
                        </div>
                        <div className="w-full h-px bg-gray-200 dark:bg-gray-700 my-1" />
                        
                        {(b.activity.toLowerCase().includes('processing') || b.activity.toLowerCase().includes('asc')) && b.assets.length > 0 && (
                            <div className="flex flex-col gap-1 mb-2">
                                <span className="text-[9px] font-black uppercase text-indigo-500 mb-1">Products Received:</span>
                                {b.assets.map((a, i) => {
                                    const itemContrib = (a.targetContribution || 0) * (a.count || 1);
                                    return (
                                        <div key={i} className="flex justify-between items-center bg-white dark:bg-gray-800 p-1.5 rounded-md border border-gray-100 dark:border-gray-700">
                                            <div className="flex flex-col">
                                                <span className="text-[10px] font-bold text-gray-700 dark:text-gray-300">{a.label || a.code || 'Unknown Product'}</span>
                                                <span className="text-[8px] text-gray-500">Qty: {a.count || 1} × ₹{((a.targetContribution || 0) || 0).toLocaleString()}</span>
                                            </div>
                                            <span className="text-[10px] font-black text-gray-900 dark:text-white">
                                                ₹{(itemContrib || 0).toLocaleString()}
                                            </span>
                                        </div>
                                    );
                                })}
                                <div className="w-full h-px bg-gray-200 dark:bg-gray-700 my-1" />
                            </div>
                        )}

                        <div className="flex justify-between items-center">
                            <span className="text-[11px] font-black text-gray-900 dark:text-white uppercase">Overall Target</span>
                            <span className="text-[11px] font-black uppercase text-gray-700 dark:text-gray-300">
                                ₹{(totalTarget || 0).toLocaleString()}
                            </span>
                        </div>
                        <div className="flex justify-between items-center mt-1">
                            <span className="text-[11px] font-black text-gray-900 dark:text-white uppercase">Paid Contribution</span>
                            <span className="px-2 py-1 bg-emerald-50 dark:bg-emerald-900/20 text-emerald-600 dark:text-emerald-400 rounded text-[11px] font-black uppercase">
                                ₹{(b.contribution || 0).toLocaleString()}
                            </span>
                        </div>
                    </div>
                </div>
            </div>
            )}
        </div>
    );
};

interface BeneficiaryExplorerProps {
    onBack?: () => void;
}

const BeneficiaryExplorer: React.FC<BeneficiaryExplorerProps> = ({ onBack }) => {
    const [data, setData] = useState<Beneficiary[]>([]);
    const [targets, setTargets] = useState<ActivityTarget[]>([]);
    const [unitContributionMap, setUnitContributionMap] = useState<Map<string, number>>(new Map());
    const [loading, setLoading] = useState(true);
    const [refreshingMaterials, setRefreshingMaterials] = useState(false);
    const [lastSynced, setLastSynced] = useState<string | null>(null);
    const [odkError, setOdkError] = useState<string | null>(null);
    const [unmatchedRecords, setUnmatchedRecords] = useState<OdkMaterialDistributionRecord[]>([]);
    const [showUnmatched, setShowUnmatched] = useState(false);
    const [baselineSize, setBaselineSize] = useState(0);
    
    // Filters
    const [filterCluster, setFilterCluster] = useState('All');
    const [filterGP, setFilterGP] = useState('All');
    const [filterVillage, setFilterVillage] = useState('All');
    const [filterActivity, setFilterActivity] = useState('All');
    const [filterFinancialYear, setFilterFinancialYear] = useState('All');
    const [filterGender, setFilterGender] = useState('All');
    const [filterMaterialStatus, setFilterMaterialStatus] = useState('All');
    const [searchQuery, setSearchQuery] = useState('');
    const [sortConfig, setSortConfig] = useState<{ key: keyof Beneficiary; direction: 'asc' | 'desc' } | null>(null);
    const [expandedRows, setExpandedRows] = useState<Set<number>>(new Set());
    const [previewImage, setPreviewImage] = useState<string | null>(null);
    const [showScrollTop, setShowScrollTop] = useState(false);

    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') setPreviewImage(null);
        };
        if (previewImage) {
            document.body.style.overflow = 'hidden';
            window.addEventListener('keydown', handleKeyDown);
        }
        return () => {
            document.body.style.overflow = 'unset';
            window.removeEventListener('keydown', handleKeyDown);
        };
    }, [previewImage]);

    useEffect(() => {
        const handleScroll = () => setShowScrollTop(window.scrollY > 300);
        window.addEventListener('scroll', handleScroll);
        return () => window.removeEventListener('scroll', handleScroll);
    }, []);

    const toggleRow = (index: number) => {
        const newExpanded = new Set(expandedRows);
        if (newExpanded.has(index)) {
            newExpanded.delete(index);
        } else {
            newExpanded.add(index);
        }
        setExpandedRows(newExpanded);
    };

    const normalizeActivityName = normalizeSharedActivityName;
    const makeBenActivityKey = makeSharedBenActivityKey;

    const parseCSV = useCallback((csv: string, sourceName: string): Beneficiary[] => {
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

        if (rows.length < 2) return [];

        const headers = rows[0];
        const normalize = (h: string) => (h || '').toLowerCase().trim().replace(/[^a-z0-9]/g, '');
        const normalizedHeaders = headers.map(normalize);

        const getVal = (row: string[], searchTerms: string[], allowFuzzy = false) => {
            for (const term of searchTerms) {
                const searchNorm = normalize(term);
                const idx = normalizedHeaders.indexOf(searchNorm);
                if (idx !== -1) return (row[idx] || '').trim();
            }
            if (allowFuzzy) {
                for (const term of searchTerms) {
                    const searchNorm = normalize(term);
                    const idx = normalizedHeaders.findIndex(h => h.includes(searchNorm));
                    if (idx !== -1) return (row[idx] || '').trim();
                }
            }
            return '';
        };

        const beneficiaryMap = new Map<string, Beneficiary>();

        rows.slice(1).forEach(row => {
            if (row.length < 3) return;

            const bId = normalizeBeneficiaryId(
                getVal(row, ['Beneficiary ID', 'Ben_Id', 'bnf_section_-adhaar_number_', 'bnf_section-adhaar_number', 'adhaar'])
            );
            const hhId = getVal(row, ['HH_Id', 'HH_ID', 'HHID', 'HH ID', 'Farmer ID', 'location-farmer_id', 'location-show_farmer_id', 'farmer_id']);
            if (!bId) return;

            const rawActivity = getVal(row, ['activity', 'activity_registration-activity', 'Activity']);
            const normalizedActivity = normalizeActivityName(rawActivity);
            // Key by (Beneficiary ID + Activity) so multi-activity beneficiaries stay separated per activity
            const key = sourceName === 'Baseline List' ? bId : makeBenActivityKey(bId, normalizedActivity);

            if (!beneficiaryMap.has(key)) {
                beneficiaryMap.set(key, {
                    hhId,
                    hhHeadName: getVal(row, ['location-farmer_name', 'location-show_farmer_name', 'HH Head Name', 'farmer_name']),
                    activity: normalizedActivity || rawActivity,
                    beneficiaryName: getVal(row, ['Name', 'Beneficiary name', 'bnf_section_-bnf_name_', 'bnf_section-bnf_name', 'bnf_name']),
                    beneficiaryId: bId,
                    age: parseInt(getVal(row, ['age', 'Age', 'bnf_section_-age_', 'bnf_section-age']), 10) || 0,
                    gender: getVal(row, ['gender', 'Gender', 'bnf_section_-gender_', 'bnf_section-gender']),
                    phoneNumber: getVal(row, ['phone number', 'Ben_phone', 'bnf_section_-phone_number_', 'bnf_section-phone_number']),
                    cluster: getVal(row, ['cluster', 'location-block', 'Cluster', 'CLUSTER']),
                    gp: getVal(row, ['GP', 'location-gp', 'gp']),
                    village: getVal(row, ['Village', 'location-village', 'village']),
                    assets: [],
                    contribution: 0,
                    targetContribution: 0,
                    financialYear: getVal(row, ['financial_year', 'financial year', 'fy', 'year']),
                    registrationDate: getVal(row, ['Date of registration', 'activity_registration-date_reg', 'Date of Registration', 'Registration Date', 'date', 'Timestamp', 'timestamp', 'submission_time', 'time'])
                });
            }
        });

        return Array.from(beneficiaryMap.values());
    }, [makeBenActivityKey, normalizeActivityName]);

    const loadData = useCallback(async (forceRefreshMaterials = false) => {
        if (forceRefreshMaterials) {
            setRefreshingMaterials(true);
        } else {
            setLoading(true);
        }
        setOdkError(null);

        try {
            const safeFetch = (url: string) => fetch(getProxyUrl(url)).catch(err => {
                console.warn('Fetch failed for ' + url, err);
                return { ok: false, text: async () => '' } as any;
            });

            // Fetch Google Sheets Master Data & Live ODK Material Distributions in parallel
            const odkPromise = fetchOdkMaterialDistributions(forceRefreshMaterials)
                .then(res => ({ ok: true as const, res }))
                .catch((err: any) => ({
                    ok: false as const,
                    error: err?.message || 'Unable to connect to ODK Central Material Distribution API.'
                }));

            const [masterRes, targetRes, contribRes, materialMapRes, baselineRes, odkResult] = await Promise.all([
                safeFetch(`${BENEFICIARY_DATA_URL}&t=${Date.now()}`),
                safeFetch(`${MASTER_TARGETS_URL}&t=${Date.now()}`),
                safeFetch(`${CONTRIBUTION_DATA_URL}&t=${Date.now()}`),
                safeFetch(`${MATERIAL_CONTRIBUTION_URL}&t=${Date.now()}`),
                safeFetch(`${BASELINE_DATA_URL}&t=${Date.now()}`),
                odkPromise
            ]);

            const masterText = await masterRes.text();
            const targetText = targetRes.ok ? await targetRes.text() : '';
            const contribText = contribRes.ok ? await contribRes.text() : '';
            const materialMapText = materialMapRes.ok ? await materialMapRes.text() : '';
            const baselineText = baselineRes.ok ? await baselineRes.text() : '';

            const masterData = parseCSV(masterText, 'Master List');
            const baselineData = parseCSV(baselineText, 'Baseline List');

            const parseGenericCSV = (csv: string) => {
                const lines = csv.split(/\r?\n/).filter(line => line.trim());
                if (lines.length < 2) return [];
                const headers = lines[0].split(',').map(h => h.trim().replace(/^"|"$/g, ''));
                return lines.slice(1).map(line => {
                    const values: string[] = [];
                    let cur = '';
                    let inQuotes = false;
                    for (let i = 0; i < line.length; i++) {
                        if (line[i] === '"') inQuotes = !inQuotes;
                        else if (line[i] === ',' && !inQuotes) { values.push(cur.trim()); cur = ''; }
                        else cur += line[i];
                    }
                    values.push(cur.trim());
                    return headers.reduce((obj, header, index) => {
                        obj[header] = values[index] ? values[index].replace(/^"|"$/g, '') : '';
                        return obj;
                    }, {} as any);
                });
            };

            const getContribActivityColumn = normalizeActivityName;

            const rawTargets = parseGenericCSV(targetText);
            const parsedTargets = rawTargets.map((r: any) => ({
                cluster: r['Cluster'] || r['cluster'] || '',
                activity: getContribActivityColumn(r['activity'] || r['Activity'] || ''),
                target: parseFloat(r['Target'] || '0') || 0,
                contributionTarget: parseFloat(r['Contribution Target'] || '0') || 0,
                financialYear: r['Financial Year'] || r['Financial year'] || r['financial_year'] || r['FY'] || r['financial_year '] || '',
                materialTarget: parseFloat(r['Material Target'] || r['material_target'] || '0') || 0
            }));
            setTargets(parsedTargets);
            setBaselineSize(baselineData.length);

            const rawContrib = parseGenericCSV(contribText);
            const contribMap = new Map<string, Record<string, number>>();
            rawContrib.forEach((row: any) => {
                const id = row['HH_Id'] || row['HH_ID'] || row['HHID'] || row['HH ID'] || row['Farmer ID'] || row['FARMERID'];
                const activity = getContribActivityColumn(row['Activity_name'] || row['Activity Name'] || '');
                const amount = parseFloat((row['Total Amount Paid '] || row['Total Amount Paid'] || row['Contribution Amount'] || '0').toString().replace(/,/g, '')) || 0;
                if (id && activity) {
                    const hhid = id.toString().trim();
                    if (!contribMap.has(hhid)) contribMap.set(hhid, {});
                    const obj = contribMap.get(hhid);
                    if (obj) {
                        obj[activity] = (obj[activity] || 0) + amount;
                    }
                }
            });

            const rawMaterialMap = parseGenericCSV(materialMapText);
            const assetContributionMap = new Map<string, number>();
            rawMaterialMap.forEach((row: any) => {
                const code = row['Asset Code'] || row['Asset_code'] || row['this_material_code'] || '';
                const contrib = parseFloat(row['Contribution']?.toString().replace(/,/g, '') || '0') || 0;
                if (code) {
                    assetContributionMap.set(code.toString().trim().toLowerCase(), contrib);
                }
            });

            // Build Beneficiary Master Map keyed by (Beneficiary ID + Normalized Activity)
            const mergedMap = new Map<string, Beneficiary>();
            const masterByBenId = new Map<string, Beneficiary[]>();

            masterData.forEach(b => {
                if (b.beneficiaryId) {
                    const key = makeBenActivityKey(b.beneficiaryId, b.activity);
                    const hhId = b.hhId;
                    const cObj = hhId ? contribMap.get(hhId.toString().trim()) : undefined;
                    let contrib = 0;
                    if (cObj) {
                        const colName = getContribActivityColumn(b.activity);
                        if (colName && cObj[colName]) {
                            contrib = cObj[colName];
                        }
                    }
                    b.contribution = contrib;
                    mergedMap.set(key, b);

                    const normId = normalizeBeneficiaryId(b.beneficiaryId);
                    const list = masterByBenId.get(normId) || [];
                    list.push(b);
                    masterByBenId.set(normId, list);
                }
            });

            // Attach Live ODK Central Material Distribution records
            const pendingAcquittances = getPendingAcquittances();
            const unmatched: OdkMaterialDistributionRecord[] = [];
            const seenUniqueAssetKeys = new Map<string, Set<string>>();

            if (odkResult.ok) {
                setLastSynced(odkResult.res.last_synced || new Date().toISOString());

                odkResult.res.data.forEach((rec) => {
                    const normBenId = normalizeBeneficiaryId(rec.beneficiary_id);
                    if (!normBenId) {
                        unmatched.push(rec);
                        return;
                    }

                    const normAct = normalizeActivityName(rec.activity || '');
                    const exactKey = makeBenActivityKey(normBenId, normAct);
                    let targetBen = mergedMap.get(exactKey);

                    // If ODK activity is empty and beneficiary has a single registered row, allow ID match
                    if (!targetBen && !normAct) {
                        const candidates = masterByBenId.get(normBenId);
                        if (candidates && candidates.length === 1) {
                            targetBen = candidates[0];
                        }
                    }

                    if (!targetBen) {
                        // Beneficiary ID not in Google Sheets Master List (or activity mismatch) — track separately without altering master data
                        if (!masterByBenId.has(normBenId)) {
                            unmatched.push(rec);
                        }
                        return;
                    }

                    const benKey = makeBenActivityKey(targetBen.beneficiaryId, targetBen.activity);
                    if (!seenUniqueAssetKeys.has(benKey)) {
                        seenUniqueAssetKeys.set(benKey, new Set());
                    }
                    const uniqueSet = seenUniqueAssetKeys.get(benKey)!;
                    const dedupeId = rec.unique_id || `${rec.submission_id}::${rec.repeat_id || rec.material_code}`;
                    if (uniqueSet.has(dedupeId)) {
                        return;
                    }
                    uniqueSet.add(dedupeId);

                    const matIdLower = (rec.material_id || '').trim().toLowerCase();
                    const matCodeLower = (rec.material_code || '').trim().toLowerCase();
                    const targetContrib = assetContributionMap.get(matIdLower) || assetContributionMap.get(matCodeLower) || 0;

                    const isAcq = pendingAcquittances[dedupeId] !== undefined
                        ? pendingAcquittances[dedupeId] === 'Yes'
                        : false;

                    const asset: Asset = {
                        code: rec.material_code || '',
                        materialId: rec.material_id || '',
                        label: rec.material_name || rec.material_code || 'Unknown Material',
                        count: rec.quantity || 0,
                        unit: rec.unit || '',
                        date: rec.distribution_date || '',
                        distributor: rec.distributor_name || rec.submitter || '',
                        activity: normAct || targetBen.activity,
                        photo: rec.photo || '',
                        parentKey: rec.submission_id || '',
                        rowKey: dedupeId,
                        targetContribution: targetContrib,
                        acquittanceReceived: isAcq
                    };

                    targetBen.assets.push(asset);
                });
            } else {
                setOdkError(odkResult.error);
            }

            setUnmatchedRecords(unmatched);

            // Final pass for calculating target contribution
            const activityTargetMap = new Map<string, number>();
            rawMaterialMap.forEach((row: any) => {
                const assetName = row['Asset Name'] || row['Asset Name '] || '';
                const contrib = parseFloat(row['Contribution']?.toString().replace(/,/g, '') || '0') || 0;
                if (assetName && contrib > 0) {
                    activityTargetMap.set(assetName.toString().trim().toLowerCase(), contrib);
                }
            });

            const allMerged = Array.from(mergedMap.values());
            allMerged.forEach(b => {
                let targetContrib = 0;
                const normalizedActivity = getContribActivityColumn(b.activity) || b.activity;
                b.activity = normalizedActivity;

                const activityLower = b.activity.toLowerCase();
                if (activityLower.includes('processing') || activityLower.includes('asc')) {
                    targetContrib = b.assets.reduce((sum, a) => sum + ((a.targetContribution || 0) * (a.count || 1)), 0);
                } else {
                    targetContrib = activityTargetMap.get(activityLower) || activityTargetMap.get(activityLower.replace(/byp-/, '')) || 0;
                    if (targetContrib === 0) {
                        if (activityLower.includes('eco-farmpond') || activityLower.includes('eco formpond')) targetContrib = activityTargetMap.get('eco-farm pond') || 10000;
                        else if (activityLower === 'ns' || activityLower === 'byp-ns') targetContrib = activityTargetMap.get('ns') || 1000;
                        else if (activityLower === 'bfe' || activityLower === 'byp-bfe') targetContrib = activityTargetMap.get('bfe') || 10000;
                        else if (activityLower.includes('goatery')) targetContrib = activityTargetMap.get('goat shed') || 6000;
                    }
                }
                b.targetContribution = targetContrib;
            });

            setUnitContributionMap(activityTargetMap);
            setData(allMerged);
        } catch (err) {
            console.warn('Beneficiary fetch failed', err);
        } finally {
            setLoading(false);
            setRefreshingMaterials(false);
        }
    }, [makeBenActivityKey, normalizeActivityName, parseCSV]);

    useEffect(() => {
        loadData(false);
    }, [loadData]);

    // Filter Options
    const clusterOptions = useMemo(() => ['All', ...Array.from(new Set(data.map(d => (d.cluster || '').trim()))).filter(Boolean).sort()], [data]);
    const gpOptions = useMemo(() => ['All', ...Array.from(new Set(data.filter(d => filterCluster === 'All' || d.cluster === filterCluster).map(d => (d.gp || '').trim()))).filter(Boolean).sort()], [data, filterCluster]);
    const villageOptions = useMemo(() => ['All', ...Array.from(new Set(data.filter(d => (filterCluster === 'All' || d.cluster === filterCluster) && (filterGP === 'All' || d.gp === filterGP)).map(d => (d.village || '').trim()))).filter(Boolean).sort()], [data, filterCluster, filterGP]);
    const activityOptions = useMemo(() => ['All', ...Array.from(new Set(data.map(d => (d.activity || '').trim()))).filter(Boolean).sort()], [data]);
    const financialYearOptions = useMemo(() => ['All', ...Array.from(new Set(targets.map(t => (t.financialYear || '').trim()))).filter(Boolean).sort((a,b) => b.localeCompare(a))], [targets]);

    const filteredData = useMemo(() => {
        return data.filter(d => {
            const matchesCluster = filterCluster === 'All' || d.cluster === filterCluster;
            const matchesGP = filterGP === 'All' || d.gp === filterGP;
            const matchesVillage = filterVillage === 'All' || d.village === filterVillage;
            const matchesActivity = filterActivity === 'All' || d.activity === filterActivity;
            const matchesGender = filterGender === 'All' || (() => {
                const g = d.gender?.trim().toLowerCase() || 'unknown';
                const label = g.startsWith('m') ? 'Male' : g.startsWith('f') ? 'Female' : 'Other';
                return label === filterGender;
            })();
            const matchesMaterial = filterMaterialStatus === 'All' || (
                filterMaterialStatus === 'Received' ? d.assets.length > 0 : d.assets.length === 0
            );
            const matchesSearch = d.beneficiaryName.toLowerCase().includes(searchQuery.toLowerCase()) || 
                                 d.beneficiaryId.toLowerCase().includes(searchQuery.toLowerCase()) ||
                                 d.hhHeadName.toLowerCase().includes(searchQuery.toLowerCase()) ||
                                 d.hhId.toLowerCase().includes(searchQuery.toLowerCase());
            return matchesCluster && matchesGP && matchesVillage && matchesActivity && matchesGender && matchesMaterial && matchesSearch;
        });
    }, [data, filterCluster, filterGP, filterVillage, filterActivity, filterGender, filterMaterialStatus, searchQuery]);

    const sortedData = useMemo(() => {
        const sortableItems = [...filteredData];
        if (sortConfig !== null) {
            sortableItems.sort((a, b) => {
                const aValue = a[sortConfig.key];
                const bValue = b[sortConfig.key];

                if (aValue < bValue) {
                    return sortConfig.direction === 'asc' ? -1 : 1;
                }
                if (aValue > bValue) {
                    return sortConfig.direction === 'asc' ? 1 : -1;
                }
                return 0;
            });
        }
        return sortableItems;
    }, [filteredData, sortConfig]);

    const requestSort = (key: keyof Beneficiary) => {
        let direction: 'asc' | 'desc' = 'asc';
        if (sortConfig && sortConfig.key === key && sortConfig.direction === 'asc') {
            direction = 'desc';
        }
        setSortConfig({ key, direction });
    };

    const stats = useMemo(() => {
        const baselineTotal = baselineSize;
        const total = filteredData.length;
        
        const activityCounts: Record<string, number> = {};
        const materialCounts = {
            'Received': 0,
            'Not Received': 0
        };

        const clusterCounts: Record<string, number> = {};
        
        const activityContribMap: Record<string, { collected: number, target: number }> = {};
        const clusterContribMap: Record<string, { collected: number, target: number }> = {};
        const activityTargetCountMap: Record<string, number> = {};
        const clusterTargetCountMap: Record<string, number> = {};

        let totalCollectedContrib = 0;
        let totalTargetContrib = 0;
        let totalTargetCount = 0;

        targets.forEach(t => {
            const mCluster = filterCluster === 'All' || t.cluster === filterCluster;
            const targetActivityClean = t.activity.toLowerCase().replace(/_/g, ' ');
            const selectedActivityClean = filterActivity.toLowerCase().replace(/_/g, ' ');
            const mActivity = filterActivity === 'All' || targetActivityClean === selectedActivityClean;
            const mFinancialYear = filterFinancialYear === 'All' || t.financialYear === filterFinancialYear;
            
            if (mCluster && mActivity && mFinancialYear) {
                totalTargetCount += t.target;
                
                if (!activityTargetCountMap[t.activity]) activityTargetCountMap[t.activity] = 0;
                activityTargetCountMap[t.activity] += t.target;
                if (!clusterTargetCountMap[t.cluster]) clusterTargetCountMap[t.cluster] = 0;
                clusterTargetCountMap[t.cluster] += t.target;

                const activityLower = t.activity.toLowerCase();
                if (!activityLower.includes('processing') && !activityLower.includes('asc')) {
                     let unitPrice = unitContributionMap.get(activityLower) || unitContributionMap.get(activityLower.replace(/byp-/, '')) || 0;
                     if (unitPrice === 0) {
                            if (activityLower.includes('eco-farmpond') || activityLower.includes('eco formpond')) unitPrice = unitContributionMap.get('eco-farm pond') || 10000;
                            else if (activityLower === 'ns' || activityLower === 'byp-ns') unitPrice = unitContributionMap.get('ns') || 1000;
                            else if (activityLower === 'bfe' || activityLower === 'byp-bfe') unitPrice = unitContributionMap.get('bfe') || 10000;
                            else if (activityLower.includes('goatery')) unitPrice = unitContributionMap.get('goat shed') || 6000;
                     }
                     const money = t.target * unitPrice;
                     totalTargetContrib += money;

                     if (!clusterContribMap[t.cluster]) clusterContribMap[t.cluster] = { collected: 0, target: 0 };
                     clusterContribMap[t.cluster].target += money;

                     if (!activityContribMap[t.activity]) activityContribMap[t.activity] = { collected: 0, target: 0 };
                     activityContribMap[t.activity].target += money;
                }
            }
        });

        filteredData.forEach(d => {
            const act = d.activity || 'Unassigned';
            const c = d.cluster || 'Unknown';

            activityCounts[act] = (activityCounts[act] || 0) + 1;
            clusterCounts[c] = (clusterCounts[c] || 0) + 1;
            
            if (d.assets && d.assets.length > 0) {
                materialCounts['Received']++;
            } else {
                materialCounts['Not Received']++;
            }

            const activityLower = act.toLowerCase();
            if (activityLower.includes('processing') || activityLower.includes('asc')) {
                const targetMoney = d.targetContribution || 0;
                totalTargetContrib += targetMoney;
                
                if (!clusterContribMap[c]) clusterContribMap[c] = { collected: 0, target: 0 };
                clusterContribMap[c].target += targetMoney;

                if (!activityContribMap[act]) activityContribMap[act] = { collected: 0, target: 0 };
                activityContribMap[act].target += targetMoney;
            }

            const collectedMoney = d.contribution || 0;
            totalCollectedContrib += collectedMoney;

            if (!clusterContribMap[c]) clusterContribMap[c] = { collected: 0, target: 0 };
            clusterContribMap[c].collected += collectedMoney;

            if (!activityContribMap[act]) activityContribMap[act] = { collected: 0, target: 0 };
            activityContribMap[act].collected += collectedMoney;
        });

        const allActivities = new Set([...Object.keys(activityCounts), ...Object.keys(activityTargetCountMap)]);

        const activityData = Array.from(allActivities)
            .map(name => ({ 
                name, 
                value: activityCounts[name] || 0, // number of beneficiaries (achievement count)
                targetCount: activityTargetCountMap[name] || 0, // target count from sheet
                target: activityContribMap[name]?.target || 0, // money
                collected: activityContribMap[name]?.collected || 0, // money
                percentage: total > 0 ? ((activityCounts[name] || 0) / total) * 100 : 0
            }))
            .sort((a, b) => b.value - a.value);

        const allClusters = new Set([...Object.keys(clusterCounts), ...Object.keys(clusterTargetCountMap)]);
        const clusterData = Array.from(allClusters)
            .map(name => ({
                name,
                collected: clusterCounts[name] || 0,
                target: clusterTargetCountMap[name] || 0,
                percentage: total > 0 ? ((clusterCounts[name] || 0) / total) * 100 : 0
            }))
            .sort((a, b) => a.name.localeCompare(b.name));

        const materialData = [
            { name: 'Received', value: materialCounts['Received'], percentage: total > 0 ? (materialCounts['Received'] / total) * 100 : 0 },
            { name: 'Not Received', value: materialCounts['Not Received'], percentage: total > 0 ? (materialCounts['Not Received'] / total) * 100 : 0 }
        ];

        const genderCounts: Record<string, number> = {};
        filteredData.forEach(d => {
            const g = d.gender?.trim().toLowerCase() || 'unknown';
            const label = g.startsWith('m') ? 'Male' : g.startsWith('f') ? 'Female' : 'Other';
            genderCounts[label] = (genderCounts[label] || 0) + 1;
        });

        const genderData = Object.entries(genderCounts).map(([name, value]) => ({
            name,
            value,
            percentage: total > 0 ? (value / total) * 100 : 0
        }));

        const averageAge = total > 0 ? filteredData.reduce((acc, d) => acc + d.age, 0) / total : 0;
        const uniqueVillages = new Set(filteredData.map(d => d.village)).size;
        const uniqueGPs = new Set(filteredData.map(d => d.gp)).size;

        return { total, totalTarget: totalTargetCount, totalCollectedContrib, totalTargetContrib, activityData, genderData, averageAge, uniqueVillages, uniqueGPs, clusterData, materialData, baselineTotal };
    }, [filteredData, targets, filterCluster, filterActivity, filterFinancialYear, unitContributionMap, baselineSize]);

    const clearFilters = () => {
        setFilterCluster('All');
        setFilterGP('All');
        setFilterVillage('All');
        setFilterActivity('All');
        setFilterFinancialYear('All');
        setFilterGender('All');
        setFilterMaterialStatus('All');
        setSearchQuery('');
    };

    const downloadCSV = () => {
        const headers = ['HH Id', 'HH Head', 'Activity', 'Beneficiary', 'ID', 'Age', 'Gender', 'Phone', 'Village', 'GP', 'Cluster'];
        const csvContent = [
            headers.join(','),
            ...filteredData.map(b => [
                `"${b.hhId}"`, `"${b.hhHeadName}"`, `"${b.activity}"`, `"${b.beneficiaryName}"`, 
                `"${b.beneficiaryId}"`, b.age, `"${b.gender}"`, `"${b.phoneNumber}"`, 
                `"${b.village}"`, `"${b.gp}"`, `"${b.cluster}"`
            ].join(','))
        ].join('\n');

        const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
        const link = document.createElement('a');
        const url = URL.createObjectURL(blob);
        link.setAttribute('href', url);
        link.setAttribute('download', `beneficiary_report_${new Date().toISOString().split('T')[0]}.csv`);
        link.style.visibility = 'hidden';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    };

    if (loading) return (
        <div className="flex flex-col items-center justify-center min-h-[60vh] animate-pulse">
            <div className="relative w-16 h-16">
                <div className="absolute inset-0 border-4 border-indigo-100 rounded-full"></div>
                <div className="absolute inset-0 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin"></div>
            </div>
            <p className="mt-6 text-xs font-black uppercase text-gray-400 tracking-[0.3em]">Syncing MIS Core...</p>
        </div>
    );

    return (
        <div className="flex flex-col gap-3 animate-fade-in pb-20">
            {onBack && (
                <button 
                    onClick={onBack}
                    className="flex items-center gap-2 text-xs font-black text-gray-400 uppercase tracking-widest hover:text-indigo-600 transition-colors mb-4 group w-fit"
                >
                    <ArrowLeft className="w-4 h-4 group-hover:-translate-x-1 transition-transform" />
                    Back to Dashboards
                </button>
            )}
            {/* 1. HEADER & GLOBAL ACTIONS */}
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                <div>
                    <h1 className="text-2xl font-black text-gray-900 dark:text-white uppercase tracking-tight">Beneficiary Explorer</h1>
                    <p className="text-[10px] font-black text-indigo-500 uppercase tracking-[0.2em] mt-1">
                        Google Sheets Beneficiary Master • ODK Central Live Material Distribution
                    </p>
                </div>
                <div className="flex flex-wrap items-center gap-2.5">
                    {lastSynced && (
                        <div className="flex items-center gap-1.5 px-3 py-2 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl text-[10px] font-bold text-gray-600 dark:text-gray-300">
                            <Clock className="w-3.5 h-3.5 text-indigo-500" />
                            <span>Synced: {new Date(lastSynced).toLocaleString()}</span>
                        </div>
                    )}
                    <button
                        onClick={() => loadData(true)}
                        disabled={refreshingMaterials}
                        className="flex items-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white rounded-xl text-[10px] font-black uppercase tracking-widest transition-all shadow-sm"
                    >
                        <RefreshCw className={cn("w-3.5 h-3.5", refreshingMaterials && "animate-spin")} />
                        {refreshingMaterials ? 'Refreshing...' : 'Refresh Material Data'}
                    </button>
                    <button 
                        onClick={downloadCSV}
                        className="flex items-center gap-2 px-4 py-2 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl text-[10px] font-black uppercase tracking-widest text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700 transition-all shadow-sm"
                    >
                        <Download className="w-3.5 h-3.5" />
                        Export Data
                    </button>
                    {(filterCluster !== 'All' || filterGP !== 'All' || filterVillage !== 'All' || filterActivity !== 'All' || filterFinancialYear !== 'All' || filterGender !== 'All' || filterMaterialStatus !== 'All' || searchQuery !== '') && (
                        <button 
                            onClick={clearFilters}
                            className="flex items-center gap-2 px-4 py-2 bg-red-50 dark:bg-red-900/20 border border-red-100 dark:border-red-900/40 rounded-xl text-[10px] font-black uppercase tracking-widest text-red-600 dark:text-red-400 hover:bg-red-100 transition-all"
                        >
                            <X className="w-3.5 h-3.5" />
                            Clear
                        </button>
                    )}
                </div>
            </div>

            {odkError && (
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/50 rounded-2xl text-rose-800 dark:text-rose-200">
                    <div className="flex items-start gap-2.5">
                        <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                        <div>
                            <p className="text-xs font-black uppercase tracking-wider">ODK Central Material Distribution Unavailable</p>
                            <p className="text-xs font-medium mt-0.5">{odkError} Google Sheets beneficiary master records are still shown.</p>
                        </div>
                    </div>
                    <button
                        onClick={() => loadData(true)}
                        className="px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-[10px] font-black uppercase tracking-wider shrink-0"
                    >
                        Retry Sync
                    </button>
                </div>
            )}

            {unmatchedRecords.length > 0 && (
                <div className="bg-amber-50/80 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900/40 rounded-2xl overflow-hidden">
                    <button
                        type="button"
                        onClick={() => setShowUnmatched(v => !v)}
                        className="w-full px-4 py-3 flex items-center justify-between text-left"
                    >
                        <div className="flex items-center gap-2.5">
                            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                            <span className="text-xs font-bold text-amber-900 dark:text-amber-200">
                                {unmatchedRecords.length} ODK Material Distribution {unmatchedRecords.length === 1 ? 'record' : 'records'} ({new Set(unmatchedRecords.map(r => r.beneficiary_id)).size} unmatched Beneficiary IDs) did not match the Google Sheets Beneficiary Master list.
                            </span>
                        </div>
                        <span className="text-[10px] font-black uppercase text-amber-700 dark:text-amber-300 flex items-center gap-1 shrink-0">
                            {showUnmatched ? 'Hide' : 'Inspect'}
                            {showUnmatched ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                        </span>
                    </button>
                    {showUnmatched && (
                        <div className="border-t border-amber-200/70 dark:border-amber-900/40 max-h-60 overflow-auto bg-white dark:bg-gray-900/40">
                            <table className="w-full text-left border-collapse text-xs">
                                <thead>
                                    <tr className="bg-amber-50/60 dark:bg-amber-950/40 text-[9px] font-black uppercase text-amber-800 dark:text-amber-300 border-b border-amber-100">
                                        <th className="px-3 py-2">Beneficiary ID</th>
                                        <th className="px-3 py-2">ODK Beneficiary Name</th>
                                        <th className="px-3 py-2">Cluster / GP / Village</th>
                                        <th className="px-3 py-2">Material</th>
                                        <th className="px-3 py-2 text-right">Qty</th>
                                        <th className="px-3 py-2">Date</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-amber-100/60 dark:divide-gray-800">
                                    {unmatchedRecords.slice(0, 100).map((r) => (
                                        <tr key={r.unique_id}>
                                            <td className="px-3 py-1.5 font-mono font-bold text-gray-800 dark:text-gray-200">{r.beneficiary_id || 'Missing'}</td>
                                            <td className="px-3 py-1.5 font-semibold text-gray-700 dark:text-gray-300">{r.beneficiary_name || '-'}</td>
                                            <td className="px-3 py-1.5 text-gray-600 dark:text-gray-400">{formatClusterLabel(r.cluster)} / {r.gp || '-'} / {r.village || '-'}</td>
                                            <td className="px-3 py-1.5 font-semibold text-gray-800 dark:text-gray-200">{r.material_name}</td>
                                            <td className="px-3 py-1.5 text-right font-bold">{r.quantity} {r.unit}</td>
                                            <td className="px-3 py-1.5 text-gray-500">{r.distribution_date || '-'}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </div>
            )}

            {/* 2. FILTERS */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-7 gap-2 bg-white dark:bg-gray-800 p-3 rounded-2xl border border-gray-100 dark:border-gray-700 shadow-sm">
                <div className="space-y-1.5">
                    <label className="flex items-center gap-2 text-[9px] font-black uppercase text-gray-400 tracking-widest ml-1">
                        <MapPin className="w-3 h-3" /> Cluster
                    </label>
                    <select value={filterCluster} onChange={e => { setFilterCluster(e.target.value); setFilterGP('All'); setFilterVillage('All'); }} className="w-full bg-gray-50 dark:bg-gray-900 px-4 py-2.5 rounded-2xl text-[10px] font-black uppercase ring-1 ring-gray-200 dark:ring-gray-700 border-none cursor-pointer focus:ring-2 focus:ring-indigo-500 transition-all">
                        {clusterOptions.map(o => <option key={o} value={o}>{o}</option>)}
                    </select>
                </div>
                <div className="space-y-1.5">
                    <label className="flex items-center gap-2 text-[9px] font-black uppercase text-gray-400 tracking-widest ml-1">
                        <Filter className="w-3 h-3" /> GP
                    </label>
                    <select value={filterGP} onChange={e => { setFilterGP(e.target.value); setFilterVillage('All'); }} className="w-full bg-gray-50 dark:bg-gray-900 px-4 py-2.5 rounded-2xl text-[10px] font-black uppercase ring-1 ring-gray-200 dark:ring-gray-700 border-none cursor-pointer focus:ring-2 focus:ring-indigo-500 transition-all">
                        {gpOptions.map(o => <option key={o} value={o}>{o}</option>)}
                    </select>
                </div>
                <div className="space-y-1.5">
                    <label className="flex items-center gap-2 text-[9px] font-black uppercase text-gray-400 tracking-widest ml-1">
                        <MapPin className="w-3 h-3" /> Village
                    </label>
                    <select value={filterVillage} onChange={e => setFilterVillage(e.target.value)} className="w-full bg-gray-50 dark:bg-gray-900 px-4 py-2.5 rounded-2xl text-[10px] font-black uppercase ring-1 ring-gray-200 dark:ring-gray-700 border-none cursor-pointer focus:ring-2 focus:ring-indigo-500 transition-all">
                        {villageOptions.map(o => <option key={o} value={o}>{o}</option>)}
                    </select>
                </div>
                <div className="space-y-1.5">
                    <label className="flex items-center gap-2 text-[9px] font-black uppercase text-gray-400 tracking-widest ml-1">
                        <ActivityIcon className="w-3 h-3" /> Activity
                    </label>
                    <select value={filterActivity} onChange={e => setFilterActivity(e.target.value)} className="w-full bg-gray-50 dark:bg-gray-900 px-4 py-2.5 rounded-2xl text-[10px] font-black uppercase ring-1 ring-gray-200 dark:ring-gray-700 border-none cursor-pointer focus:ring-2 focus:ring-indigo-500 transition-all">
                        {activityOptions.map(o => <option key={o} value={o}>{o}</option>)}
                    </select>
                </div>
                <div className="space-y-1.5">
                    <label className="flex items-center gap-2 text-[9px] font-black uppercase text-gray-400 tracking-widest ml-1">
                        <ActivityIcon className="w-3 h-3" /> Financial Year
                    </label>
                    <select value={filterFinancialYear} onChange={e => setFilterFinancialYear(e.target.value)} className="w-full bg-gray-50 dark:bg-gray-900 px-4 py-2.5 rounded-2xl text-[10px] font-black uppercase ring-1 ring-gray-200 dark:ring-gray-700 border-none cursor-pointer focus:ring-2 focus:ring-indigo-500 transition-all">
                        {financialYearOptions.map(o => <option key={o} value={o}>{o}</option>)}
                    </select>
                </div>
                <div className="space-y-1.5">
                    <label className="flex items-center gap-2 text-[9px] font-black uppercase text-gray-400 tracking-widest ml-1">
                        <ActivityIcon className="w-3 h-3" /> Material
                    </label>
                    <select value={filterMaterialStatus} onChange={e => setFilterMaterialStatus(e.target.value)} className="w-full bg-gray-50 dark:bg-gray-900 px-4 py-2.5 rounded-2xl text-[10px] font-black uppercase ring-1 ring-gray-200 dark:ring-gray-700 border-none cursor-pointer focus:ring-2 focus:ring-indigo-500 transition-all">
                        <option value="All">All Status</option>
                        <option value="Received">Material Received Farmer</option>
                        <option value="Not Received">No Material Received Farmers</option>
                    </select>
                </div>
                <div className="space-y-1.5">
                    <label className="flex items-center gap-2 text-[9px] font-black uppercase text-gray-400 tracking-widest ml-1">
                        <Search className="w-3 h-3" /> Search
                    </label>
                    <div className="relative">
                        <input 
                            type="text" 
                            placeholder="NAME / ID..." 
                            value={searchQuery}
                            onChange={e => setSearchQuery(e.target.value)}
                            className="w-full bg-gray-50 dark:bg-gray-900 pl-4 pr-10 py-2.5 rounded-2xl text-[10px] font-black uppercase ring-1 ring-gray-200 dark:ring-gray-700 border-none focus:ring-2 focus:ring-indigo-500 transition-all"
                        />
                        <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-gray-400" />
                    </div>
                </div>
            </div>

            
            {/* 3. EXECUTIVE DASHBOARD */}
            <ExecutiveDashboard 
                stats={stats} 
                filteredData={filteredData} 
                targets={targets} 
                filterCluster={filterCluster} 
                filterGP={filterGP} 
                filterVillage={filterVillage} 
                filterActivity={filterActivity} 
                filterFinancialYear={filterFinancialYear} 
            />

            {/* 4. DETAILED TABLE */}
            <div className="bg-white dark:bg-gray-800 rounded-3xl border border-gray-100 dark:border-gray-700 shadow-sm overflow-hidden flex flex-col">
                <div className="p-4 border-b border-gray-50 dark:border-gray-700 flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 bg-gray-50/50 dark:bg-gray-900/20">
                    <div>
                        <h2 className="text-lg font-black text-gray-800 dark:text-white uppercase tracking-tight">Beneficiary Registry</h2>
                        <p className="text-[9px] font-black text-indigo-500 uppercase tracking-widest mt-0.5">Detailed Demographics & Activity Log</p>
                    </div>
                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-4 w-full lg:w-auto">
                        <div className="relative flex-1 sm:flex-none">
                            <input 
                                type="text" 
                                placeholder="QUICK SEARCH (NAME/ID/AADHAR)..." 
                                value={searchQuery}
                                onChange={e => setSearchQuery(e.target.value)}
                                className="w-full sm:w-72 bg-white dark:bg-gray-800 pl-4 pr-10 py-2.5 rounded-2xl text-[10px] font-black uppercase ring-1 ring-gray-200 dark:ring-gray-700 border-none focus:ring-2 focus:ring-indigo-500 transition-all shadow-sm"
                            />
                            <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-gray-400" />
                        </div>
                        <div className="flex items-center justify-center gap-2 px-4 py-2 bg-indigo-100 dark:bg-indigo-900/30 text-indigo-600 dark:text-indigo-400 rounded-2xl text-[9px] font-black uppercase tracking-widest whitespace-nowrap">
                            <UserCheck className="w-3 h-3" />
                            {filteredData.length.toLocaleString()} Records
                        </div>
                    </div>
                </div>
                
                {/* Desktop View */}
                <div className="hidden md:block overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                        <thead>
                            <tr className="bg-gray-50/80 dark:bg-gray-900/50 border-b border-gray-100 dark:border-gray-800">
                                <th 
                                    className="px-6 py-4 text-[9px] font-black uppercase text-gray-400 tracking-widest cursor-pointer group hover:text-indigo-500 transition-colors"
                                    onClick={() => requestSort('hhId')}
                                >
                                    <div className="flex items-center gap-2">
                                        HH ID & Head
                                        <ArrowUpDown className={cn("w-3 h-3 transition-opacity", sortConfig?.key === 'hhId' ? "opacity-100 text-indigo-500" : "opacity-20 group-hover:opacity-50")} />
                                    </div>
                                </th>
                                <th 
                                    className="px-6 py-4 text-[9px] font-black uppercase text-gray-400 tracking-widest cursor-pointer group hover:text-indigo-500 transition-colors"
                                    onClick={() => requestSort('beneficiaryId')}
                                >
                                    <div className="flex items-center gap-2">
                                        Beneficiary ID & Name
                                        <ArrowUpDown className={cn("w-3 h-3 transition-opacity", sortConfig?.key === 'beneficiaryId' ? "opacity-100 text-indigo-500" : "opacity-20 group-hover:opacity-50")} />
                                    </div>
                                </th>
                                <th 
                                    className="px-6 py-4 text-[9px] font-black uppercase text-gray-400 tracking-widest cursor-pointer group hover:text-indigo-500 transition-colors"
                                    onClick={() => requestSort('activity')}
                                >
                                    <div className="flex items-center gap-2">
                                        Activity
                                        <ArrowUpDown className={cn("w-3 h-3 transition-opacity", sortConfig?.key === 'activity' ? "opacity-100 text-indigo-500" : "opacity-20 group-hover:opacity-50")} />
                                    </div>
                                </th>
                                <th 
                                    className="px-6 py-4 text-[9px] font-black uppercase text-gray-400 tracking-widest cursor-pointer group hover:text-indigo-500 transition-colors"
                                    onClick={() => requestSort('cluster')}
                                >
                                    <div className="flex items-center gap-2">
                                        Location
                                        <ArrowUpDown className={cn("w-3 h-3 transition-opacity", sortConfig?.key === 'cluster' ? "opacity-100 text-indigo-500" : "opacity-20 group-hover:opacity-50")} />
                                    </div>
                                </th>
                                <th 
                                    className="px-6 py-4 text-[9px] font-black uppercase text-gray-400 tracking-widest cursor-pointer group hover:text-indigo-500 transition-colors"
                                    onClick={() => requestSort('age')}
                                >
                                    <div className="flex items-center gap-2">
                                        Age/Gender
                                        <ArrowUpDown className={cn("w-3 h-3 transition-opacity", sortConfig?.key === 'age' ? "opacity-100 text-indigo-500" : "opacity-20 group-hover:opacity-50")} />
                                    </div>
                                </th>
                                <th 
                                    className="px-6 py-4 text-[9px] font-black uppercase text-gray-400 tracking-widest cursor-pointer group hover:text-indigo-500 transition-colors"
                                    onClick={() => requestSort('phoneNumber')}
                                >
                                    <div className="flex items-center gap-2">
                                        Contact
                                        <ArrowUpDown className={cn("w-3 h-3 transition-opacity", sortConfig?.key === 'phoneNumber' ? "opacity-100 text-indigo-500" : "opacity-20 group-hover:opacity-50")} />
                                    </div>
                                </th>
                                <th className="px-6 py-4 text-[9px] font-black uppercase text-gray-400 tracking-widest">
                                    More
                                </th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-50 dark:divide-gray-800">
                            {sortedData.length > 0 ? sortedData.map((b, i) => (
                                <React.Fragment key={`${b.beneficiaryId}-${b.activity}-${i}`}>
                                    <tr 
                                        onClick={() => toggleRow(i)}
                                        className="hover:bg-gray-50/50 dark:hover:bg-gray-700/30 transition-colors group cursor-pointer"
                                    >
                                        <td className="px-6 py-4">
                                            <div className="text-[11px] font-black text-gray-900 dark:text-white uppercase group-hover:text-indigo-600 transition-colors">{b.hhId}</div>
                                            <div className="text-[9px] font-bold text-gray-400 uppercase tracking-tight">{b.hhHeadName}</div>
                                        </td>
                                        <td className="px-6 py-4">
                                            <div className="text-[11px] font-black text-gray-900 dark:text-white uppercase">{b.beneficiaryId}</div>
                                            <div className="text-[9px] font-bold text-indigo-500 uppercase tracking-tighter opacity-80">{b.beneficiaryName}</div>
                                        </td>
                                        <td className="px-6 py-4">
                                            <span className="inline-flex items-center px-2.5 py-1 bg-indigo-50 dark:bg-indigo-900/20 text-indigo-600 dark:text-indigo-400 rounded-lg text-[8px] font-black uppercase tracking-widest border border-indigo-100/50 dark:border-indigo-900/50">
                                                {b.activity}
                                            </span>
                                        </td>
                                        <td className="px-6 py-4">
                                            <div className="text-[11px] font-black text-gray-900 dark:text-white uppercase">{b.cluster}</div>
                                            <div className="text-[9px] font-bold text-gray-400 uppercase tracking-tight">{b.gp}, {b.village}</div>
                                        </td>
                                        <td className="px-6 py-4">
                                            <div className="flex items-center gap-2">
                                                <span className="text-[11px] font-black text-gray-700 dark:text-gray-300">{b.age} Yrs</span>
                                                <span className={cn(
                                                    "px-2 py-0.5 rounded text-[7px] font-black uppercase tracking-widest",
                                                    b.gender?.toLowerCase().startsWith('m') 
                                                        ? 'bg-blue-50 text-blue-600 border border-blue-100' 
                                                        : 'bg-pink-50 text-pink-600 border border-pink-100'
                                                )}>
                                                    {b.gender}
                                                </span>
                                            </div>
                                        </td>
                                        <td className="px-6 py-4">
                                            <div className="text-[11px] font-black text-gray-600 dark:text-gray-400 font-mono tracking-tighter">{b.phoneNumber}</div>
                                        </td>
                                        <td className="px-6 py-4">
                                            <button 
                                                className="flex items-center gap-1 px-3 py-1 bg-gray-100 dark:bg-gray-700 rounded-lg text-[9px] font-black uppercase tracking-widest text-gray-600 dark:text-gray-300 group-hover:bg-indigo-600 group-hover:text-white transition-all"
                                            >
                                                {expandedRows.has(i) ? 'Less' : 'More'}
                                                {expandedRows.has(i) ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                                            </button>
                                        </td>
                                    </tr>
                                    {expandedRows.has(i) && (
                                        <tr className="bg-gray-50/30 dark:bg-gray-900/20">
                                            <td colSpan={7} className="px-6 py-4">
                                                <BeneficiaryExpandedDetails b={b} setPreviewImage={setPreviewImage} formatDriveUrl={formatDriveUrl} />
                                            </td>
                                        </tr>
                                    )}
                                </React.Fragment>
                            )) : (
                                <tr>
                                    <td colSpan={5} className="px-6 py-20 text-center">
                                        <div className="flex flex-col items-center gap-3 opacity-30">
                                            <Search className="w-12 h-12" />
                                            <p className="text-xs font-black uppercase tracking-[0.3em]">No matching records found</p>
                                        </div>
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>

                {/* Mobile View (Cards) */}
                <div className="md:hidden">
                    {sortedData.length > 0 ? (
                        <div className="divide-y divide-gray-50 dark:divide-gray-800">
                            {sortedData.map((b, i) => (
                                <div key={i} className="p-4 hover:bg-gray-50/50 dark:hover:bg-gray-700/30 transition-colors">
                                    <div className="flex justify-between items-start gap-4" onClick={() => toggleRow(i)}>
                                        <div className="space-y-2 flex-1">
                                            {/* Beneficiary Name */}
                                            <div>
                                                <p className="text-[8px] font-black uppercase text-gray-400 tracking-widest">Beneficiary</p>
                                                <p className="text-sm font-black text-gray-900 dark:text-white uppercase">{b.beneficiaryName}</p>
                                            </div>
                                            
                                            {/* Activity */}
                                            <div>
                                                <span className="inline-flex items-center px-2 py-1 bg-indigo-50 dark:bg-indigo-900/20 text-indigo-600 dark:text-indigo-400 rounded-md text-[8px] font-black uppercase tracking-widest border border-indigo-100/50 dark:border-indigo-900/50">
                                                    {b.activity}
                                                </span>
                                            </div>

                                            {/* HH Head Name */}
                                            <div>
                                                <p className="text-[8px] font-black uppercase text-gray-400 tracking-widest">HH Head</p>
                                                <p className="text-xs font-bold text-gray-700 dark:text-gray-300 uppercase">{b.hhHeadName}</p>
                                            </div>
                                        </div>
                                        
                                        <button 
                                            className="p-2 text-gray-400 hover:text-indigo-500 transition-colors"
                                        >
                                            {expandedRows.has(i) ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                                        </button>
                                    </div>

                                    {/* Expanded Details */}
                                    {expandedRows.has(i) && (
                                        <div className="mt-4 pt-4 border-t border-gray-100 dark:border-gray-800 grid grid-cols-2 gap-4 animate-fade-in">
                                            <div>
                                                <p className="text-[8px] font-black uppercase text-gray-400 tracking-widest">HH ID</p>
                                                <p className="text-[10px] font-bold text-gray-700 dark:text-gray-300 font-mono">{b.hhId}</p>
                                            </div>
                                            <div>
                                                <p className="text-[8px] font-black uppercase text-gray-400 tracking-widest">Beneficiary ID</p>
                                                <p className="text-[10px] font-bold text-gray-700 dark:text-gray-300 font-mono">{b.beneficiaryId}</p>
                                            </div>
                                            <div>
                                                <p className="text-[8px] font-black uppercase text-gray-400 tracking-widest">Age / Gender</p>
                                                <p className="text-[10px] font-bold text-gray-700 dark:text-gray-300">{b.age} Yrs / {b.gender}</p>
                                            </div>
                                            <div>
                                                <p className="text-[8px] font-black uppercase text-gray-400 tracking-widest">Phone</p>
                                                <p className="text-[10px] font-bold text-gray-700 dark:text-gray-300 font-mono">{b.phoneNumber}</p>
                                            </div>
                                            <div className="col-span-2">
                                                <p className="text-[8px] font-black uppercase text-gray-400 tracking-widest">Location</p>
                                                <p className="text-[10px] font-bold text-gray-700 dark:text-gray-300 uppercase">{b.village}, {b.gp}, {b.cluster}</p>
                                            </div>

                                            {/* Accordions */}
                                            <div className="col-span-2 mt-2 pt-4 border-t border-gray-100 dark:border-gray-800">
                                                <BeneficiaryExpandedDetails b={b} setPreviewImage={setPreviewImage} formatDriveUrl={formatDriveUrl} />
                                            </div>
                                        </div>
                                    )}
                                </div>
                            ))}
                        </div>
                    ) : (
                        <div className="p-12 text-center">
                            <div className="flex flex-col items-center gap-3 opacity-30">
                                <Search className="w-10 h-10" />
                                <p className="text-[10px] font-black uppercase tracking-[0.3em]">No records found</p>
                            </div>
                        </div>
                    )}
                </div>
            </div>

            <style>{`
                @keyframes fade-in { from { opacity: 0; transform: translateY(10px); } to { opacity: 1; transform: translateY(0); } }
                .animate-fade-in { animation: fade-in 0.5s cubic-bezier(0.16, 1, 0.3, 1) forwards; }
                .custom-scrollbar::-webkit-scrollbar { width: 4px; }
                .custom-scrollbar::-webkit-scrollbar-thumb { background: #E5E7EB; border-radius: 10px; }
                .dark .custom-scrollbar::-webkit-scrollbar-thumb { background: #374151; }
            `}</style>

            {previewImage && typeof document !== 'undefined' && createPortal(
                <div 
                    className="fixed inset-0 z-[999999] bg-black/95 overflow-y-auto block"
                    onClick={() => setPreviewImage(null)}
                >
                    <button 
                        onClick={() => setPreviewImage(null)}
                        className="fixed top-4 right-4 md:top-6 md:right-6 p-3 bg-gray-800/80 hover:bg-gray-700 text-white rounded-full transition-all z-[10010] border border-gray-600 shadow-xl"
                        aria-label="Close image preview"
                    >
                        <X className="w-6 h-6" />
                    </button>
                    
                    <div className="min-h-full w-full flex items-start justify-center p-4 pt-24 pb-20 md:p-8 md:pt-24" onClick={() => setPreviewImage(null)}>
                        <img 
                            src={previewImage} 
                            alt="Preview Full" 
                            className="w-full max-w-5xl h-auto rounded flex-shrink-0 shadow-2xl relative z-10" 
                            style={{ minHeight: '200px' }}
                            onClick={(e) => e.stopPropagation()}
                            referrerPolicy="no-referrer"
                        />
                    </div>
                </div>,
                document.body
            )}

            {/* Scroll to Top Button */}
            <button
                onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
                className={cn(
                    "fixed bottom-6 right-6 p-3 bg-indigo-600 hover:bg-indigo-700 text-white rounded-full shadow-xl transition-all duration-300 z-[99] focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2",
                    showScrollTop ? "opacity-100 translate-y-0" : "opacity-0 translate-y-10 pointer-events-none"
                )}
                aria-label="Scroll to top"
            >
                <ArrowUp className="w-6 h-6" />
            </button>
        </div>
    );
};

export default BeneficiaryExplorer;
