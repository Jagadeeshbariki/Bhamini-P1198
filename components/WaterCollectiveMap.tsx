import React, { useEffect, useMemo, useState } from 'react';
import { MapContainer, TileLayer, CircleMarker, Popup, LayersControl, useMap } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import L from 'leaflet';

export interface MapSitePoint {
  siteCode: string;
  siteName: string;
  cluster: string;
  gp: string;
  village: string;
  farmerCount: number;
  physicalIrrigatedAreaAcres: number;
  verificationStatus: 'Provisional' | 'Verified';
  completionStatus: string;
  latitude: number | null;
  longitude: number | null;
  gpsSource: 'verified_sheet_gps' | 'none_not_in_sheet';
  villageRefLat: number | null;
  villageRefLng: number | null;
}

export interface MapPlotPoint {
  submissionId: string;
  householdId: string;
  farmerName: string;
  village: string;
  gp: string;
  cluster: string;
  financialYear: string;
  season: string;
  mainCrop: string;
  registeredAreaAcres: number;
  isWaterCollectiveFarmer: boolean;
  siteName: string;
  activitySubmissionStatus: string;
  matchingStatus: string;
  latitude: number;
  longitude: number;
}

interface WaterCollectiveMapProps {
  sites: MapSitePoint[];
  plotMarkers: MapPlotPoint[];
  heightClass?: string;
  onSelectSite?: (siteCode: string) => void;
}

const BHAMINI_DEFAULT_CENTER: [number, number] = [18.948, 83.792];

const FitBoundsController: React.FC<{ points: Array<[number, number]> }> = ({ points }) => {
  const map = useMap();
  useEffect(() => {
    const timer = setTimeout(() => {
      map.invalidateSize();
      if (points.length >= 2) {
        const bounds = L.latLngBounds(points);
        if (bounds.isValid()) {
          map.fitBounds(bounds, { padding: [36, 36], maxZoom: 14 });
        }
      } else if (points.length === 1) {
        map.setView(points[0], 13);
      }
    }, 120);
    return () => clearTimeout(timer);
  }, [map, points]);
  return null;
};

const WaterCollectiveMap: React.FC<WaterCollectiveMapProps> = ({
  sites,
  plotMarkers,
  heightClass = 'h-[460px]',
  onSelectSite,
}) => {
  const [mapMode, setMapMode] = useState<'impact' | 'mis'>('impact');
  const [showSites, setShowSites] = useState(true);
  const [showProvisionalRef, setShowProvisionalRef] = useState(true);
  const [showPlots, setShowPlots] = useState(true);

  const verifiedSitesWithGps = useMemo(
    () => sites.filter((s) => s.gpsSource === 'verified_sheet_gps' && s.latitude !== null && s.longitude !== null),
    [sites]
  );

  const provisionalSitesWithVillageRef = useMemo(
    () =>
      sites.filter(
        (s) =>
          s.gpsSource === 'none_not_in_sheet' &&
          s.villageRefLat !== null &&
          s.villageRefLng !== null
      ),
    [sites]
  );

  const allActiveCoords = useMemo(() => {
    const pts: Array<[number, number]> = [];
    if (showSites) {
      verifiedSitesWithGps.forEach((s) => {
        if (s.latitude != null && s.longitude != null) pts.push([s.latitude, s.longitude]);
      });
    }
    if (showProvisionalRef) {
      provisionalSitesWithVillageRef.forEach((s) => {
        if (s.villageRefLat != null && s.villageRefLng != null) pts.push([s.villageRefLat, s.villageRefLng]);
      });
    }
    if (showPlots) {
      plotMarkers.forEach((p) => pts.push([p.latitude, p.longitude]));
    }
    return pts;
  }, [showSites, showProvisionalRef, showPlots, verifiedSitesWithGps, provisionalSitesWithVillageRef, plotMarkers]);

  const getPlotColor = (p: MapPlotPoint) => {
    if (mapMode === 'impact') {
      return p.isWaterCollectiveFarmer ? '#0d9488' : '#4f46e5';
    }
    if (p.activitySubmissionStatus === 'Activity Submitted') return '#16a34a';
    if (p.activitySubmissionStatus === 'Activity Pending') return '#d97706';
    if (p.activitySubmissionStatus === 'No Cultivation') return '#64748b';
    return '#dc2626';
  };

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
      {/* Toolbar */}
      <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Bhamini Water Collective Spatial View (Actual GPS Coordinates Only)
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
            {verifiedSitesWithGps.length} Verified Site GPS · {provisionalSitesWithVillageRef.length} Provisional Village Reference · {plotMarkers.length} ODK Plot GPS Points · No Synthetic Boundaries
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex items-center p-0.5 bg-slate-100 dark:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700">
            <button
              type="button"
              onClick={() => setMapMode('impact')}
              className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                mapMode === 'impact'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
              }`}
            >
              Impact View
            </button>
            <button
              type="button"
              onClick={() => setMapMode('mis')}
              className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                mapMode === 'mis'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
              }`}
            >
              MIS Submission View
            </button>
          </div>

          <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={showSites}
              onChange={(e) => setShowSites(e.target.checked)}
              className="rounded border-slate-300 text-teal-600 focus:ring-teal-500"
            />
            Verified Sites
          </label>
          <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={showProvisionalRef}
              onChange={(e) => setShowProvisionalRef(e.target.checked)}
              className="rounded border-slate-300 text-amber-600 focus:ring-amber-500"
            />
            Provisional Village Ref
          </label>
          <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={showPlots}
              onChange={(e) => setShowPlots(e.target.checked)}
              className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
            />
            Plot GPS ({plotMarkers.length})
          </label>
        </div>
      </div>

      {/* Map Canvas */}
      <div className={`w-full ${heightClass} relative z-0`}>
        <MapContainer
          center={BHAMINI_DEFAULT_CENTER}
          zoom={12}
          scrollWheelZoom={true}
          style={{ height: '100%', width: '100%' }}
        >
          <FitBoundsController points={allActiveCoords} />
          <LayersControl position="topright">
            <LayersControl.BaseLayer checked name="OpenStreetMap">
              <TileLayer
                attribution="&copy; OpenStreetMap contributors"
                url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
              />
            </LayersControl.BaseLayer>
            <LayersControl.BaseLayer name="Satellite Imagery (Esri)">
              <TileLayer
                attribution="Tiles &copy; Esri"
                url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"
              />
            </LayersControl.BaseLayer>
          </LayersControl>

          {/* Verified Site GPS Markers (only when actual site lat/lng exist in master sheet) */}
          {showSites &&
            verifiedSitesWithGps.map((site) => (
              <CircleMarker
                key={`site-v-${site.siteCode}`}
                center={[site.latitude!, site.longitude!]}
                radius={11}
                pathOptions={{
                  color: '#0f766e',
                  weight: 2.5,
                  fillColor: '#14b8a6',
                  fillOpacity: 0.85,
                }}
              >
                <Popup>
                  <div className="min-w-[210px] text-xs space-y-1">
                    <div className="font-semibold text-slate-900">{site.siteName}</div>
                    <div className="text-slate-500 font-mono">
                      {site.siteCode} · Verified Site
                    </div>
                    <div className="pt-1 border-t border-slate-200 space-y-0.5 text-slate-700">
                      <div>Village: {site.village} ({site.gp})</div>
                      <div>Cluster: {site.cluster}</div>
                      <div className="tabular-nums">Farmers: {site.farmerCount}</div>
                      <div className="tabular-nums">
                        Physical Extent: {site.physicalIrrigatedAreaAcres.toFixed(2)} acres
                      </div>
                      <div className="font-mono text-[11px] text-slate-500">
                        GPS: {site.latitude?.toFixed(5)}, {site.longitude?.toFixed(5)}
                      </div>
                    </div>
                    {onSelectSite && (
                      <button
                        type="button"
                        onClick={() => onSelectSite(site.siteCode)}
                        className="mt-1.5 text-teal-700 font-medium hover:underline"
                      >
                        Filter dashboard to this site
                      </button>
                    )}
                  </div>
                </Popup>
              </CircleMarker>
            ))}

          {/* Provisional Village Reference Markers (distinct dashed amber ring — clearly marked as village centroid, NOT verified site GPS) */}
          {showProvisionalRef &&
            provisionalSitesWithVillageRef.map((site) => (
              <CircleMarker
                key={`site-p-${site.siteCode}`}
                center={[site.villageRefLat!, site.villageRefLng!]}
                radius={12}
                pathOptions={{
                  color: '#b45309',
                  weight: 2,
                  dashArray: '4 4',
                  fillColor: '#f59e0b',
                  fillOpacity: 0.25,
                }}
              >
                <Popup>
                  <div className="min-w-[220px] text-xs space-y-1">
                    <div className="font-semibold text-slate-900">{site.siteName}</div>
                    <div className="text-amber-700 font-medium">
                      Provisional Grouping · Village Reference Point Only
                    </div>
                    <p className="text-[11px] text-slate-500">
                      No physical site GPS recorded in Irrigation Master Sheet yet; anchored to official village coordinates from VILLAGES_DATA_URL.
                    </p>
                    <div className="pt-1 border-t border-slate-200 space-y-0.5 text-slate-700">
                      <div>Code: <span className="font-mono">{site.siteCode}</span></div>
                      <div>Village: {site.village} ({site.gp})</div>
                      <div>Cluster: {site.cluster}</div>
                      <div className="tabular-nums">Beneficiaries: {site.farmerCount}</div>
                      <div className="tabular-nums">
                        Master Sheet Extent: {site.physicalIrrigatedAreaAcres.toFixed(2)} acres
                      </div>
                    </div>
                    {onSelectSite && (
                      <button
                        type="button"
                        onClick={() => onSelectSite(site.siteCode)}
                        className="mt-1.5 text-amber-700 font-medium hover:underline"
                      >
                        Filter dashboard to this site
                      </button>
                    )}
                  </div>
                </Popup>
              </CircleMarker>
            ))}

          {/* Farmer / Plot GPS Markers from ODK NF- Register */}
          {showPlots &&
            plotMarkers.map((p) => {
              const color = getPlotColor(p);
              return (
                <CircleMarker
                  key={`plot-${p.submissionId}`}
                  center={[p.latitude, p.longitude]}
                  radius={p.isWaterCollectiveFarmer ? 6 : 4.5}
                  pathOptions={{
                    color: '#ffffff',
                    weight: 1,
                    fillColor: color,
                    fillOpacity: 0.85,
                  }}
                >
                  <Popup>
                    <div className="min-w-[210px] text-xs space-y-1">
                      <div className="font-semibold text-slate-900">{p.farmerName}</div>
                      <div className="font-mono text-[11px] text-slate-500">
                        HH ID: {p.householdId}
                      </div>
                      <div className="pt-1 border-t border-slate-200 space-y-0.5 text-slate-700">
                        <div>{p.village} · {p.gp} · {p.cluster}</div>
                        <div>{p.financialYear} · {p.season}</div>
                        <div>Crop: {p.mainCrop}</div>
                        <div className="tabular-nums">
                          Registered Area: {p.registeredAreaAcres.toFixed(2)} acres
                        </div>
                        <div>
                          Source: {p.isWaterCollectiveFarmer ? `Water Collective (${p.siteName})` : 'General NF'}
                        </div>
                        <div>Activity Status: {p.activitySubmissionStatus}</div>
                        <div className="font-mono text-[11px] text-slate-500">
                          GPS: {p.latitude.toFixed(5)}, {p.longitude.toFixed(5)}
                        </div>
                      </div>
                    </div>
                  </Popup>
                </CircleMarker>
              );
            })}
        </MapContainer>
      </div>

      {/* Clean Legend Footer */}
      <div className="px-5 py-2.5 bg-slate-50 dark:bg-slate-800/50 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-slate-600 dark:text-slate-300">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-full bg-teal-500 border border-teal-700 inline-block" />
          Verified Site GPS
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-full bg-amber-400/40 border border-dashed border-amber-700 inline-block" />
          Provisional Village Reference
        </span>
        {mapMode === 'impact' ? (
          <>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-teal-600 inline-block" />
              Water Collective Plot GPS
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-indigo-600 inline-block" />
              Other Bhamini NF Plot GPS
            </span>
          </>
        ) : (
          <>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-green-600 inline-block" />
              Activity Submitted
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-amber-600 inline-block" />
              Activity Pending
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-red-600 inline-block" />
              Needs Review
            </span>
          </>
        )}
      </div>
    </div>
  );
};

export default WaterCollectiveMap;
