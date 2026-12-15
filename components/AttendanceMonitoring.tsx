
import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { STAFF_ATTENDANCE_LOG_URL, getProxyUrl } from '../config';
import { MapPin, Calendar, Clock, ChevronRight, User, Shield, Info, AlertCircle, X, ChevronLeft, Map as MapIcon, Maximize2, Minimize2 } from 'lucide-react';
import { generateCalendarDays } from '../utils/calendar';

interface StaffAttendanceLog {
    timestamp: string;
    username: string;
    staffName: string;
    slot: string;
    photoUrl: string;
    description: string;
    lat: number;
    lng: number;
    accuracy: number;
}

interface StaffDaySummary {
    staffName: string;
    username: string;
    morningLog?: StaffAttendanceLog;
    eveningLog?: StaffAttendanceLog;
}

const formatLocalDate = (date: Date | string) => {
    const d = new Date(date);
    if (isNaN(d.getTime())) return '';
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
};

const AttendanceMonitoring: React.FC = () => {
    const [logs, setLogs] = useState<StaffAttendanceLog[]>([]);
    const [selectedDate, setSelectedDate] = useState(formatLocalDate(new Date()));
    const [selectedStaff, setSelectedStaff] = useState<StaffDaySummary | null>(null);
    const [currentMonth, setCurrentMonth] = useState(new Date());
    const [viewMode, setViewMode] = useState<'calendar' | 'map'>('calendar');
    const [loading, setLoading] = useState(false);
    const [mapZoom, setMapZoom] = useState(12);
    const [isMapFullscreen, setIsMapFullscreen] = useState(false);

    const mapRef = useRef<HTMLDivElement>(null);
    const leafletMap = useRef<L.Map | null>(null);
    const overlayGroup = useRef<L.LayerGroup | null>(null);

    const parseCSV = (csv: string): StaffAttendanceLog[] => {
        const lines = csv.split(/\r?\n/).filter(l => l.trim());
        if (lines.length < 1) return [];

        const parseCSVLine = (line: string) => {
            const result = [];
            let current = '';
            let inQuotes = false;
            for (let i = 0; i < line.length; i++) {
                const char = line[i];
                if (char === '"') {
                    inQuotes = !inQuotes;
                } else if (char === ',' && !inQuotes) {
                    result.push(current.trim());
                    current = '';
                } else {
                    current += char;
                }
            }
            result.push(current.trim());
            return result;
        };

        const headers = parseCSVLine(lines[0]);
        return lines.slice(1).map(line => {
            const values = parseCSVLine(line);
            const obj: any = {};
            headers.forEach((h, i) => { if (!Object.prototype.hasOwnProperty.call(obj, h) && h !== '') obj[h] = values[i]; });
            return {
                timestamp: obj['Timestamp'] || '',
                username: obj['Username'] || '',
                staffName: obj['Staff Name'] || '',
                slot: obj['Time Slot'] || '',
                photoUrl: obj['Photo Drive Link'] || '',
                description: obj['Description'] || '',
                lat: parseFloat(obj['Latitude']) || 0,
                lng: parseFloat(obj['Longitude']) || 0,
                accuracy: parseFloat(obj['Location Accuracy']) || 0,
            };
        }).filter(d => d.lat !== 0 && d.lng !== 0);
    };

    const fetchLogs = useCallback(async () => {
        setLoading(true);
        try {
            const res = await fetch(getProxyUrl(`${STAFF_ATTENDANCE_LOG_URL}&cb=${Date.now()}`));
            if (res.ok) {
                const text = await res.text();
                setLogs(parseCSV(text));
            } else {
                console.warn(`Fetch error: ${res.status}`);
            }
        } catch (err) {
            console.warn("Failed to fetch logs:", err);
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
         
        fetchLogs();
    }, [fetchLogs]);

    const filteredLogs = useMemo(() => {
        return logs.filter(l => {
            if (!l.timestamp) return false;
            try {
                const dateStr = formatLocalDate(l.timestamp);
                return dateStr === selectedDate;
            } catch {
                return false;
            }
        });
    }, [logs, selectedDate]);

    const calendarDays = useMemo(() => generateCalendarDays(currentMonth), [currentMonth]);

    const getAttendanceCountForDate = useCallback((date: Date) => {
        const dateStr = formatLocalDate(date);
        const dayLogs = logs.filter(l => {
            if (!l.timestamp) return false;
            try {
                return formatLocalDate(l.timestamp) === dateStr;
            } catch {
                return false;
            }
        });
        return new Set(dayLogs.map(l => l.username)).size;
    }, [logs]);

    const staffSummaries = useMemo(() => {
        const staffMap = new Map<string, StaffDaySummary>();
        filteredLogs.forEach(log => {
            if (!staffMap.has(log.username)) {
                staffMap.set(log.username, { 
                    staffName: log.staffName, 
                    username: log.username 
                });
            }
            const summary = staffMap.get(log.username)!;
            if (log.slot === 'Morning') summary.morningLog = log;
            else if (log.slot === 'Evening') summary.eveningLog = log;
        });
        return Array.from(staffMap.values()).sort((a, b) => {
            const timeA = Math.max(
                a.morningLog ? new Date(a.morningLog.timestamp).getTime() : 0,
                a.eveningLog ? new Date(a.eveningLog.timestamp).getTime() : 0
            );
            const timeB = Math.max(
                b.morningLog ? new Date(b.morningLog.timestamp).getTime() : 0,
                b.eveningLog ? new Date(b.eveningLog.timestamp).getTime() : 0
            );
            return timeB - timeA;
        });
    }, [filteredLogs]);

    const stats = useMemo(() => {
        const morningCount = filteredLogs.filter(l => l.slot === 'Morning').length;
        const eveningCount = filteredLogs.filter(l => l.slot === 'Evening').length;
        const uniqueStaff = new Set(filteredLogs.map(l => l.username)).size;
        return { morningCount, eveningCount, uniqueStaff };
    }, [filteredLogs]);

    const prevLogsRef = useRef<string>('');

    const initMap = useCallback(() => {
        if (viewMode !== 'map' || !mapRef.current) return;

        if (!leafletMap.current) {
            const satelliteLayer = L.tileLayer(
                'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
                { attribution: 'Tiles &copy; Esri', maxZoom: 19 }
            );
            const satelliteLabels = L.tileLayer(
                'https://services.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}',
                { attribution: '', maxZoom: 19, opacity: 0.85 }
            );
            const satelliteHybrid = L.layerGroup([satelliteLayer, satelliteLabels]);
            const streetLayer = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
                attribution: '&copy; OpenStreetMap contributors',
                maxZoom: 19,
            });

            const map = L.map(mapRef.current, {
                center: [18.948, 83.792],
                zoom: 12,
                layers: [satelliteHybrid],
                scrollWheelZoom: true,
            });

            L.control
                .layers(
                    { 'Satellite (Esri)': satelliteHybrid, OpenStreetMap: streetLayer },
                    undefined,
                    { position: 'topright' }
                )
                .addTo(map);

            map.on('zoomend', () => {
                const newZoom = map.getZoom();
                setMapZoom((prev: number) => (newZoom !== prev ? newZoom : prev));
            });

            overlayGroup.current = L.layerGroup().addTo(map);
            leafletMap.current = map;
            setTimeout(() => map.invalidateSize(), 120);
        }

        const map = leafletMap.current;
        const group = overlayGroup.current;
        if (!map || !group) return;

        group.clearLayers();

        const bounds = L.latLngBounds([]);
        let hasValidPoints = false;

        const project = (lat: number, lng: number) => {
            let siny = Math.sin((lat * Math.PI) / 180);
            siny = Math.min(Math.max(siny, -0.9999), 0.9999);
            return {
                x: 128 + lng * (256 / 360),
                y: 128 - 0.5 * Math.log((1 + siny) / (1 - siny)) * (256 / (2 * Math.PI))
            };
        };

        const zoomLevel = mapZoom || 12;
        const scale = Math.pow(2, zoomLevel);
        const PIXEL_THRESHOLD = 80;

        type Cluster = {
            centerLat: number;
            centerLng: number;
            pixelX: number;
            pixelY: number;
            logs: StaffAttendanceLog[];
        };

        const clusters: Cluster[] = [];

        filteredLogs.forEach(log => {
            if (isNaN(log.lat) || isNaN(log.lng) || log.lat === 0 || log.lng === 0) return;

            const worldCoord = project(log.lat, log.lng);
            const pixelX = worldCoord.x * scale;
            const pixelY = worldCoord.y * scale;

            let foundCluster = null;
            for (const cluster of clusters) {
                const dx = cluster.pixelX - pixelX;
                const dy = cluster.pixelY - pixelY;
                const dist = Math.sqrt(dx * dx + dy * dy);
                if (dist < PIXEL_THRESHOLD) {
                    foundCluster = cluster;
                    break;
                }
            }

            if (foundCluster) {
                foundCluster.logs.push(log);
                const total = foundCluster.logs.length;
                foundCluster.centerLat = ((foundCluster.centerLat * (total - 1)) + log.lat) / total;
                foundCluster.centerLng = ((foundCluster.centerLng * (total - 1)) + log.lng) / total;

                const newCenterCoord = project(foundCluster.centerLat, foundCluster.centerLng);
                foundCluster.pixelX = newCenterCoord.x * scale;
                foundCluster.pixelY = newCenterCoord.y * scale;
            } else {
                clusters.push({
                    centerLat: log.lat,
                    centerLng: log.lng,
                    pixelX,
                    pixelY,
                    logs: [log]
                });
            }
        });

        clusters.forEach(cluster => {
            const groupLogs = cluster.logs;
            const hasMultiple = groupLogs.length > 1;

            groupLogs.forEach((log, index) => {
                hasValidPoints = true;
                const isMorning = log.slot === 'Morning';
                let markerLat = log.lat;
                let markerLng = log.lng;

                if (hasMultiple) {
                    const angle = (index * 2 * Math.PI) / groupLogs.length;
                    const pixelDistance = 85 + (groupLogs.length * 10);

                    const latDegreesPerPixel = (360 / (256 * Math.pow(2, zoomLevel))) * Math.cos((cluster.centerLat * Math.PI) / 180);
                    const lngDegreesPerPixel = 360 / (256 * Math.pow(2, zoomLevel));

                    markerLat = cluster.centerLat + (pixelDistance * latDegreesPerPixel) * Math.sin(angle);
                    markerLng = cluster.centerLng + (pixelDistance * lngDegreesPerPixel) * Math.cos(angle);

                    L.polyline(
                        [[log.lat, log.lng], [markerLat, markerLng]],
                        { color: '#FFFFFF', opacity: 0.85, weight: 3 }
                    ).addTo(group);

                    L.circleMarker([log.lat, log.lng], {
                        radius: 4.5,
                        fillColor: '#4f46e5',
                        fillOpacity: 1,
                        color: '#FFFFFF',
                        weight: 2,
                    }).addTo(group);
                }

                const dotColor = isMorning ? '#10b981' : '#e11d48';
                const safeStaffName = log.staffName.replace(/</g, '&lt;').replace(/>/g, '&gt;');
                const staffIcon = L.divIcon({
                    className: 'leaflet-staff-marker',
                    html: `<div style="display:flex;flex-direction:column;align-items:center;transform:translate(-50%,-8px);">
                        <div style="width:16px;height:16px;border-radius:9999px;background:${dotColor};border:2px solid #ffffff;box-shadow:0 2px 5px rgba(0,0,0,0.4);"></div>
                        <div style="margin-top:4px;background:rgba(255,255,255,0.92);color:#111827;font-size:11px;font-weight:800;padding:2px 8px;border-radius:8px;border:1px solid #e5e7eb;box-shadow:0 1px 4px rgba(0,0,0,0.2);white-space:nowrap;">${safeStaffName}</div>
                    </div>`,
                    iconSize: [0, 0],
                    iconAnchor: [0, 0],
                    popupAnchor: [0, -10],
                });

                const safeUser = log.username.replace(/'/g, "\\'");
                const popupContent = `
                    <div style="padding: 6px; min-width: 180px; font-family: sans-serif;">
                        <div style="font-size: 10px; font-weight: 800; color: ${dotColor}; text-transform: uppercase;">${log.slot} Log</div>
                        <div style="font-size: 14px; font-weight: 900; margin: 4px 0; color: #111827;">${safeStaffName}</div>
                        <div style="font-size: 11px; color: #666; margin-bottom: 8px;">${new Date(log.timestamp).toLocaleTimeString()}</div>
                        <button onclick="window.dispatchEvent(new CustomEvent('map-select-staff', {detail: '${safeUser}'}))" style="width: 100%; padding: 6px; background: #4f46e5; color: white; border: none; border-radius: 6px; font-size: 10px; font-weight: 800; cursor: pointer;">VIEW FULL DETAILS</button>
                    </div>
                `;

                const marker = L.marker([markerLat, markerLng], {
                    icon: staffIcon,
                    title: `${log.staffName} (${log.slot})`,
                });
                marker.bindPopup(popupContent);
                marker.addTo(group);

                bounds.extend([markerLat, markerLng]);
                if (hasMultiple) bounds.extend([cluster.centerLat, cluster.centerLng]);
            });
        });

        const currentLogsHash = filteredLogs.map(l => `${l.username}-${l.timestamp}`).join(',');
        if (hasValidPoints && prevLogsRef.current !== currentLogsHash && bounds.isValid()) {
            map.fitBounds(bounds, { padding: [48, 48], maxZoom: 15 });
            prevLogsRef.current = currentLogsHash;
        }
    }, [filteredLogs, viewMode, mapZoom]);

    useEffect(() => {
        if (viewMode === 'map') {
            const t = setTimeout(initMap, 120);
            return () => clearTimeout(t);
        } else if (leafletMap.current) {
            leafletMap.current.remove();
            leafletMap.current = null;
            overlayGroup.current = null;
            prevLogsRef.current = '';
        }
    }, [viewMode, initMap]);

    useEffect(() => {
        const t = setTimeout(() => {
            leafletMap.current?.invalidateSize();
        }, 150);
        return () => clearTimeout(t);
    }, [isMapFullscreen]);

    useEffect(() => {
        return () => {
            if (leafletMap.current) {
                leafletMap.current.remove();
                leafletMap.current = null;
                overlayGroup.current = null;
            }
        };
    }, []);

    useEffect(() => {
        const handleSelect = (e: any) => {
            const summary = staffSummaries.find(s => s.username === e.detail);
            if (summary) setSelectedStaff(summary);
        };
        window.addEventListener('map-select-staff', handleSelect);
        return () => window.removeEventListener('map-select-staff', handleSelect);
    }, [staffSummaries]);

    const [showReminder, setShowReminder] = useState(false);
    const [permissionStatus, setPermissionStatus] = useState<NotificationPermission>(
        typeof window !== 'undefined' ? (Notification.permission || 'default' as NotificationPermission) : 'default'
    );

    useEffect(() => {
        const checkAttendance = () => {
            const now = new Date();
            const currentHour = now.getHours();
            const currentMinute = now.getMinutes();
            const currentTimeInMinutes = (currentHour * 60) + currentMinute;

            const morningDeadline = (10 * 60); 
            const eveningDeadline = (18 * 60); 

            const isNearMorningEnd = currentTimeInMinutes >= (morningDeadline - 30) && currentTimeInMinutes < morningDeadline;
            const isNearEveningEnd = currentTimeInMinutes >= (eveningDeadline - 30) && currentTimeInMinutes < eveningDeadline;

            if (isNearMorningEnd || isNearEveningEnd) {
                const requiredSlot = isNearMorningEnd ? 'Morning' : 'Evening';
                const hasLogged = filteredLogs.some(log => {
                    const logDate = new Date(log.timestamp);
                    return logDate.toDateString() === now.toDateString() && log.slot === requiredSlot;
                });

                if (!hasLogged) {
                    setShowReminder(true);
                    if (Notification.permission === 'granted') {
                        new Notification("Attendance Reminder", {
                            body: `You haven't completed your ${requiredSlot} attendance. Please do so before the deadline!`,
                            icon: "/icon-192x192.png"
                        });
                    }
                }
            }
        };

        const interval = setInterval(checkAttendance, 60000 * 5); 
        checkAttendance();
        return () => clearInterval(interval);
    }, [filteredLogs]);

    const requestPermission = async () => {
        if ("Notification" in window) {
            const permission = await Notification.requestPermission();
            setPermissionStatus(permission);
        }
    };

    const formatDriveUrl = (url: string) => {
        if (!url) return '';
        if (url.includes('drive.google.com') || url.includes('google.com/open') || url.includes('docs.google.com') || url.includes('drive.usercontent.google.com')) {
            const idMatch = url.match(/(?:id=|\/d\/|folders\/|file\/d\/|open\?id=)([-\w]{25,})/);
            if (idMatch) {
                return `https://drive.google.com/thumbnail?id=${idMatch[1]}&sz=w800`;
            }
        }
        return url;
    };

    return (
        <div className="space-y-6 animate-fade-in pb-20">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                    <h1 className="text-3xl font-black text-gray-900 dark:text-white uppercase tracking-tight">Attendance Monitoring</h1>
                    {permissionStatus === 'default' && (
                        <button 
                            onClick={requestPermission}
                            className="text-[10px] bg-blue-50 text-blue-600 px-3 py-1 rounded-full font-bold uppercase tracking-wider hover:bg-blue-100 transition-colors"
                        >
                            Enable Alerts
                        </button>
                    )}
                    {showReminder && (
                        <div className="flex items-center gap-2 bg-rose-50 text-rose-600 px-3 py-1 rounded-full animate-pulse border border-rose-100">
                            <AlertCircle size={12} />
                            <span className="text-[10px] font-black uppercase tracking-wider">Missing Log</span>
                        </div>
                    )}
                </div>

                <div className="flex items-center gap-2 bg-white dark:bg-gray-800 p-2 rounded-2xl border border-gray-100 dark:border-gray-700 shadow-sm overflow-x-auto no-scrollbar">
                    <button 
                        onClick={() => setViewMode('calendar')}
                        className={`flex items-center gap-2 px-4 py-2 rounded-xl text-[10px] font-black uppercase transition-all whitespace-nowrap ${viewMode === 'calendar' ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-100' : 'text-gray-400 hover:bg-gray-50'}`}
                    >
                        <Calendar className="w-3 h-3" /> Calendar
                    </button>
                    <button 
                        onClick={() => setViewMode('map')}
                        className={`flex items-center gap-2 px-4 py-2 rounded-xl text-[10px] font-black uppercase transition-all whitespace-nowrap ${viewMode === 'map' ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-100' : 'text-gray-400 hover:bg-gray-50'}`}
                    >
                        <MapIcon className="w-3 h-3" /> Attendance Map
                    </button>
                    <div className="w-px h-6 bg-gray-100 dark:bg-gray-700 mx-1 flex-shrink-0"></div>
                    <input 
                        type="date" 
                        value={selectedDate} 
                        onChange={(e) => setSelectedDate(e.target.value)}
                        className="bg-transparent border-none focus:ring-0 text-[10px] font-black uppercase text-gray-600 dark:text-gray-300 cursor-pointer flex-shrink-0"
                    />
                </div>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <StatCard icon={<User />} label="Unique Staff" value={stats.uniqueStaff} color="bg-indigo-600" />
                <StatCard icon={<Clock />} label="Morning Marks" value={stats.morningCount} color="bg-emerald-600" />
                <StatCard icon={<Shield />} label="Evening Marks" value={stats.eveningCount} color="bg-orange-600" />
                <StatCard icon={<Calendar />} label="Selected Date" value={new Date(selectedDate).toLocaleDateString([], { month: 'short', day: 'numeric' })} color="bg-gray-900" />
            </div>

            <div className="grid grid-cols-1 gap-6">
                <div className="w-full">
                    {viewMode === 'map' ? (
                        <div className={isMapFullscreen ? 'fixed inset-0 z-[9999] bg-slate-950 p-3 flex flex-col' : 'bg-white dark:bg-gray-800 rounded-[2.5rem] overflow-hidden border border-gray-100 dark:border-gray-700 shadow-sm relative h-[600px]'}>
                            <div ref={mapRef} className={isMapFullscreen ? 'w-full flex-1 rounded-xl z-0' : 'w-full h-full z-0'} />
                            <button
                                type="button"
                                onClick={() => setIsMapFullscreen(prev => !prev)}
                                title={isMapFullscreen ? 'Exit Fullscreen' : 'Fullscreen Map'}
                                className="absolute bottom-4 right-4 z-[400] bg-white/95 hover:bg-white text-slate-800 border border-slate-300 shadow-md rounded-lg p-2 transition-colors cursor-pointer"
                            >
                                {isMapFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
                            </button>
                            {loading && (
                                <div className="absolute inset-0 bg-white/50 backdrop-blur-sm flex items-center justify-center z-[500]">
                                    <div className="w-12 h-12 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin"></div>
                                </div>
                            )}
                        </div>
                    ) : (
                        <div className="bg-white dark:bg-gray-800 rounded-[2.5rem] border border-gray-100 dark:border-gray-700 shadow-sm overflow-hidden p-6">
                            <div className="flex items-center justify-between mb-8">
                                <h3 className="text-sm font-black uppercase text-gray-900 dark:text-white tracking-widest flex items-center gap-2">
                                    <Calendar className="w-4 h-4 text-indigo-600" />
                                    Attendance Calendar
                                </h3>
                                <div className="flex items-center gap-2">
                                    <button 
                                        onClick={() => setCurrentMonth(new Date(currentMonth.getFullYear(), currentMonth.getMonth() - 1))}
                                        className="p-2 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-xl transition-colors"
                                    >
                                        <ChevronLeft size={20} className="text-gray-500" />
                                    </button>
                                    <span className="text-xs font-black uppercase text-gray-700 dark:text-gray-300 min-w-[120px] text-center">
                                        {currentMonth.toLocaleDateString([], { month: 'long', year: 'numeric' })}
                                    </span>
                                    <button 
                                        onClick={() => setCurrentMonth(new Date(currentMonth.getFullYear(), currentMonth.getMonth() + 1))}
                                        className="p-2 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-xl transition-colors"
                                    >
                                        <ChevronRight size={20} className="text-gray-500" />
                                    </button>
                                </div>
                            </div>

                            <div className="grid grid-cols-7 gap-px bg-gray-100 dark:bg-gray-700 border border-gray-100 dark:border-gray-700 rounded-2xl overflow-hidden">
                                {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(d => (
                                    <div key={d} className="bg-gray-50 dark:bg-gray-900 py-3 text-center text-[10px] font-black uppercase text-gray-400 tracking-wider">
                                        {d}
                                    </div>
                                ))}
                                {calendarDays.map((day, i) => {
                                    const isCurrentMonth = day.getMonth() === currentMonth.getMonth();
                                    const dateStr = formatLocalDate(day);
                                    const isToday = dateStr === formatLocalDate(new Date());
                                    const isSelected = dateStr === selectedDate;
                                    const count = getAttendanceCountForDate(day);
                                    
                                    return (
                                        <button 
                                            key={i}
                                            onClick={() => setSelectedDate(dateStr)}
                                            className={`
                                                relative h-24 p-3 flex flex-col items-start transition-all
                                                ${!isCurrentMonth ? 'bg-gray-50/50 dark:bg-gray-900/50 text-gray-300 dark:text-gray-600' : 'bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-300 hover:bg-indigo-50/50 dark:hover:bg-indigo-900/10'}
                                                ${isSelected ? 'ring-2 ring-inset ring-indigo-600 z-10' : ''}
                                            `}
                                        >
                                            <span className={`text-xs font-black ${isToday ? 'bg-indigo-600 text-white w-6 h-6 flex items-center justify-center rounded-full -ml-1' : ''}`}>
                                                {day.getDate()}
                                            </span>
                                            {count > 0 && (
                                                <div className="mt-auto flex flex-col gap-1 w-full text-left">
                                                    <div className="h-1.5 w-full bg-indigo-100 dark:bg-indigo-900/30 rounded-full overflow-hidden">
                                                        <div 
                                                            className="h-full bg-indigo-600 transition-all" 
                                                            style={{ width: `${Math.min(100, (count / (stats.uniqueStaff || 1)) * 100)}%` }} 
                                                        />
                                                    </div>
                                                    <span className="text-[8px] font-black uppercase text-indigo-600 dark:text-indigo-400 truncate">
                                                        {count} Staff
                                                    </span>
                                                </div>
                                            )}
                                        </button>
                                    );
                                })}
                            </div>

                            <div className="mt-8 pt-8 border-t border-gray-100 dark:border-gray-700">
                                <div className="flex items-center justify-between mb-6">
                                    <h4 className="text-[10px] font-black uppercase text-gray-400 tracking-[0.2em]">Staff Attendance for {new Date(selectedDate).toLocaleDateString([], { month: 'long', day: 'numeric', year: 'numeric' })}</h4>
                                </div>
                                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                                    {staffSummaries.map((summary, i) => (
                                        <button 
                                            key={i} 
                                            onClick={() => setSelectedStaff(summary)}
                                            className="flex items-center gap-3 p-4 bg-gray-50 dark:bg-gray-900/50 rounded-2xl border border-transparent hover:border-indigo-200 hover:bg-indigo-50/30 transition-all text-left group"
                                        >
                                            <div className="w-12 h-12 rounded-xl overflow-hidden bg-white border border-gray-100 flex-shrink-0 shadow-sm group-hover:scale-105 transition-transform">
                                                <img 
                                                    src={formatDriveUrl(summary.morningLog?.photoUrl || summary.eveningLog?.photoUrl || '')} 
                                                    className="w-full h-full object-cover" 
                                                    onError={(e) => {
                                                        const target = e.target as HTMLImageElement;
                                                        target.src = `https://ui-avatars.com/api/?name=${encodeURIComponent(summary.staffName)}&background=4f46e5&color=fff`;
                                                        target.onerror = null;
                                                    }}
                                                />
                                            </div>
                                            <div className="min-w-0 flex-grow">
                                                <p className="text-[11px] font-black uppercase text-gray-900 dark:text-white truncate">{summary.staffName}</p>
                                                <div className="flex items-center gap-2 mt-1">
                                                    <div className={`w-2 h-2 rounded-full ${summary.morningLog ? 'bg-emerald-500' : 'bg-gray-200'}`} title="Morning"></div>
                                                    <div className={`w-2 h-2 rounded-full ${summary.eveningLog ? 'bg-rose-500' : 'bg-gray-200'}`} title="Evening"></div>
                                                    <span className="text-[8px] font-bold text-gray-400 ml-1">
                                                        {[summary.morningLog, summary.eveningLog].filter(Boolean).length} Marks
                                                    </span>
                                                </div>
                                            </div>
                                            <ChevronRight size={16} className="text-gray-200 group-hover:text-indigo-400 transition-colors" />
                                        </button>
                                    ))}
                                    {staffSummaries.length === 0 && (
                                        <div className="col-span-full py-12 text-center text-[10px] font-black text-gray-300 uppercase tracking-widest border-2 border-dashed border-gray-100 dark:border-gray-800 rounded-[2rem]">
                                            No staff attendance logged for this date
                                        </div>
                                    )}
                                </div>
                            </div>
                        </div>
                    )}
                </div>
            </div>

            {/* Staff Detail Modal */}
            {selectedStaff && (
                <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
                    <div className="absolute inset-0 bg-gray-950/60 backdrop-blur-md" onClick={() => setSelectedStaff(null)} />
                    <div className="relative bg-white dark:bg-gray-900 w-full max-w-2xl rounded-[3rem] shadow-2xl overflow-hidden animate-scale-up border border-white/20">
                        <div className="p-8 border-b border-gray-100 dark:border-gray-800 flex items-center justify-between">
                            <div>
                                <h3 className="text-2xl font-black text-gray-900 dark:text-white uppercase tracking-tight">{selectedStaff.staffName}</h3>
                                <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mt-1">Attendance Details • {new Date(selectedDate).toLocaleDateString([], { month: 'long', day: 'numeric', year: 'numeric' })}</p>
                            </div>
                            <button 
                                onClick={() => setSelectedStaff(null)}
                                className="p-3 bg-gray-100 dark:bg-gray-800 text-gray-500 rounded-2xl hover:bg-rose-50 hover:text-rose-600 transition-all"
                            >
                                <X size={20} />
                            </button>
                        </div>

                        <div className="p-8 grid grid-cols-1 md:grid-cols-2 gap-8 overflow-y-auto max-h-[70vh]">
                            {/* Tips for Drive Images */}
                            <div className="col-span-full bg-amber-50 dark:bg-amber-900/20 border border-amber-100 dark:border-amber-900/30 p-4 rounded-2xl flex items-start gap-3">
                                <Info className="text-amber-600 flex-shrink-0 mt-0.5" size={16} />
                                <div>
                                    <p className="text-[10px] font-black text-amber-800 dark:text-amber-400 uppercase tracking-wider">Image Loading Note</p>
                                    <p className="text-[9px] font-medium text-amber-700 dark:text-amber-500 mt-0.5 leading-relaxed">
                                        Google Drive images require files to be set as <span className="font-bold underline">"Anyone with the link can view"</span> in sharing settings. Private files will appear as placeholders.
                                    </p>
                                </div>
                            </div>

                            {/* Morning Log */}
                            <div className={`space-y-4 ${!selectedStaff.morningLog ? 'opacity-40 grayscale' : ''}`}>
                                <div className="flex items-center gap-2 mb-2">
                                    <div className="w-2 h-2 rounded-full bg-emerald-500"></div>
                                    <h4 className="text-[10px] font-black uppercase text-gray-400 tracking-widest">Login (Morning)</h4>
                                </div>
                                {selectedStaff.morningLog ? (
                                    <>
                                        <div className="aspect-square rounded-3xl overflow-hidden bg-gray-100 border border-gray-100">
                                            <img 
                                                src={formatDriveUrl(selectedStaff.morningLog.photoUrl)} 
                                                className="w-full h-full object-cover" 
                                                referrerPolicy="no-referrer"
                                                onError={(e) => {
                                                    const target = e.target as HTMLImageElement;
                                                    const idMatch = selectedStaff.morningLog?.photoUrl.match(/(?:id=|\/d\/|file\/d\/|open\?id=)([-\w]{25,})/);
                                                    if (idMatch && !target.src.includes('thumbnail')) {
                                                        target.src = `https://drive.google.com/thumbnail?id=${idMatch[1]}&sz=w600`;
                                                    } else {
                                                        target.src = `https://ui-avatars.com/api/?name=${encodeURIComponent(selectedStaff.staffName)}+Morning&background=10b981&color=fff`;
                                                    }
                                                    target.onerror = null;
                                                }}
                                            />
                                        </div>
                                        <div className="bg-gray-50 dark:bg-gray-800/50 p-4 rounded-2xl border border-gray-100 dark:border-gray-700">
                                            <div className="flex items-center gap-2 mb-1">
                                                <Clock size={12} className="text-emerald-500" />
                                                <span className="text-xs font-black text-gray-900 dark:text-white">
                                                    {new Date(selectedStaff.morningLog.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                                                </span>
                                            </div>
                                            <p className="text-[10px] font-bold text-gray-500 mt-2 line-clamp-3 italic">"{selectedStaff.morningLog.description || 'No description'}"</p>
                                            <div className="mt-3 pt-3 border-t border-gray-100 dark:border-gray-700 flex items-center justify-between">
                                                <span className="text-[8px] font-black uppercase text-gray-400">Accuracy: ±{Math.round(selectedStaff.morningLog.accuracy)}m</span>
                                                <button 
                                                    onClick={() => window.open(`https://www.google.com/maps?q=${selectedStaff.morningLog?.lat},${selectedStaff.morningLog?.lng}`, '_blank')}
                                                    className="text-[8px] font-black uppercase text-indigo-600 hover:underline"
                                                >
                                                    View Map
                                                </button>
                                            </div>
                                        </div>
                                    </>
                                ) : (
                                    <div className="aspect-square rounded-3xl border-2 border-dashed border-gray-200 flex items-center justify-center text-[10px] font-black uppercase text-gray-300">
                                        No Login Record
                                    </div>
                                )}
                            </div>

                            {/* Evening Log */}
                            <div className={`space-y-4 ${!selectedStaff.eveningLog ? 'opacity-40 grayscale' : ''}`}>
                                <div className="flex items-center gap-2 mb-2">
                                    <div className="w-2 h-2 rounded-full bg-rose-500"></div>
                                    <h4 className="text-[10px] font-black uppercase text-gray-400 tracking-widest">Logout (Evening)</h4>
                                </div>
                                {selectedStaff.eveningLog ? (
                                    <>
                                        <div className="aspect-square rounded-3xl overflow-hidden bg-gray-100 border border-gray-100">
                                            <img 
                                                src={formatDriveUrl(selectedStaff.eveningLog.photoUrl)} 
                                                className="w-full h-full object-cover" 
                                                referrerPolicy="no-referrer"
                                                onError={(e) => {
                                                    const target = e.target as HTMLImageElement;
                                                    const idMatch = selectedStaff.eveningLog?.photoUrl.match(/(?:id=|\/d\/|file\/d\/|open\?id=)([-\w]{25,})/);
                                                    if (idMatch && !target.src.includes('thumbnail')) {
                                                        target.src = `https://drive.google.com/thumbnail?id=${idMatch[1]}&sz=w600`;
                                                    } else {
                                                        target.src = `https://ui-avatars.com/api/?name=${encodeURIComponent(selectedStaff.staffName)}+Evening&background=e11d48&color=fff`;
                                                    }
                                                    target.onerror = null;
                                                }}
                                            />
                                        </div>
                                        <div className="bg-gray-50 dark:bg-gray-800/50 p-4 rounded-2xl border border-gray-100 dark:border-gray-700">
                                            <div className="flex items-center gap-2 mb-1">
                                                <Clock size={12} className="text-rose-500" />
                                                <span className="text-xs font-black text-gray-900 dark:text-white">
                                                    {new Date(selectedStaff.eveningLog.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                                                </span>
                                            </div>
                                            <p className="text-[10px] font-bold text-gray-500 mt-2 line-clamp-3 italic">"{selectedStaff.eveningLog.description || 'No description'}"</p>
                                            <div className="mt-3 pt-3 border-t border-gray-100 dark:border-gray-700 flex items-center justify-between">
                                                <span className="text-[8px] font-black uppercase text-gray-400">Accuracy: ±{Math.round(selectedStaff.eveningLog.accuracy)}m</span>
                                                <button 
                                                    onClick={() => window.open(`https://www.google.com/maps?q=${selectedStaff.eveningLog?.lat},${selectedStaff.eveningLog?.lng}`, '_blank')}
                                                    className="text-[8px] font-black uppercase text-indigo-600 hover:underline"
                                                >
                                                    View Map
                                                </button>
                                            </div>
                                        </div>
                                    </>
                                ) : (
                                    <div className="aspect-square rounded-3xl border-2 border-dashed border-gray-200 flex items-center justify-center text-[10px] font-black uppercase text-gray-300">
                                        No Logout Record
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

const StatCard: React.FC<{ icon: any; label: string; value: any; color: string }> = ({ icon, label, value, color }) => (
    <div className={`${color} p-6 rounded-[2.5rem] text-white shadow-lg flex items-center gap-4`}>
        <div className="p-3 bg-white/20 rounded-2xl">
            {React.cloneElement(icon, { size: 20 })}
        </div>
        <div>
            <p className="text-[9px] font-black uppercase opacity-60 tracking-widest mb-1">{label}</p>
            <p className="text-2xl font-black">{value}</p>
        </div>
    </div>
);

export default AttendanceMonitoring;
