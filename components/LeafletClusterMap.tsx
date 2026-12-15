import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Maximize2, Minimize2 } from 'lucide-react';

export interface LeafletClusterPoint {
  lat: number;
  lng: number;
  title: string;
  popupHtml: string;
}

interface LeafletClusterMapProps {
  points: LeafletClusterPoint[];
  className?: string;
  defaultCenter?: [number, number];
  defaultZoom?: number;
  singlePointZoom?: number;
  defaultLayer?: 'satellite' | 'street';
}

const DEFAULT_INDIA_CENTER: [number, number] = [18.948, 83.792];

const createPinIcon = () =>
  L.divIcon({
    className: 'leaflet-custom-pin',
    html: `<div style="display:flex;align-items:center;justify-content:center;width:28px;height:36px;transform:translate(-50%,-100%);">
      <svg width="26" height="34" viewBox="0 0 24 32" fill="none" xmlns="http://www.w3.org/2000/svg" style="filter:drop-shadow(0 2px 4px rgba(0,0,0,0.45));">
        <path d="M12 0C5.373 0 0 5.373 0 12c0 8.5 12 20 12 20s12-11.5 12-20C24 5.373 18.627 0 12 0z" fill="#e11d48" stroke="#ffffff" stroke-width="1.8"/>
        <circle cx="12" cy="11.5" r="4.2" fill="#ffffff"/>
      </svg>
    </div>`,
    iconSize: [0, 0],
    iconAnchor: [0, 0],
    popupAnchor: [0, -32],
  });

const createClusterIcon = (count: number) => {
  const isLarge = count >= 10;
  const bg = isLarge ? '#dc2626' : '#2563eb';
  const ring = isLarge ? 'rgba(220, 38, 38, 0.32)' : 'rgba(37, 99, 235, 0.32)';
  const size = isLarge ? 42 : 36;
  return L.divIcon({
    className: 'leaflet-custom-cluster',
    html: `<div style="
      width:${size}px;
      height:${size}px;
      border-radius:9999px;
      background:${bg};
      color:#ffffff;
      font-weight:800;
      font-size:12px;
      font-family:Inter,system-ui,sans-serif;
      display:flex;
      align-items:center;
      justify-content:center;
      box-shadow:0 0 0 6px ${ring}, 0 2px 6px rgba(0,0,0,0.35);
      border:2px solid rgba(255,255,255,0.9);
      cursor:pointer;
    ">${count}</div>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
  });
};

const LeafletClusterMap: React.FC<LeafletClusterMapProps> = ({
  points,
  className = 'w-full h-full rounded-lg',
  defaultCenter = DEFAULT_INDIA_CENTER,
  defaultZoom = 11,
  singlePointZoom = 16,
  defaultLayer = 'satellite',
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);
  const pointsRef = useRef<LeafletClusterPoint[]>(points);
  const lastFitSignatureRef = useRef<string>('');
  const [isFullscreen, setIsFullscreen] = useState(false);

  pointsRef.current = points;

  const renderClusters = () => {
    const map = mapRef.current;
    const layerGroup = layerGroupRef.current;
    if (!map || !layerGroup) return;

    layerGroup.clearLayers();
    const validPoints = pointsRef.current.filter(
      (p) => Number.isFinite(p.lat) && Number.isFinite(p.lng) && p.lat !== 0 && p.lng !== 0
    );
    if (validPoints.length === 0) return;

    const zoom = map.getZoom();
    const clusterRadiusPx = zoom >= 17 ? 18 : 54;

    interface ClusterBucket {
      px: number;
      py: number;
      sumLat: number;
      sumLng: number;
      items: LeafletClusterPoint[];
    }

    const buckets: ClusterBucket[] = [];

    for (const pt of validPoints) {
      const projected = map.project([pt.lat, pt.lng], zoom);
      let matched: ClusterBucket | null = null;
      for (const b of buckets) {
        const dx = b.px - projected.x;
        const dy = b.py - projected.y;
        if (dx * dx + dy * dy <= clusterRadiusPx * clusterRadiusPx) {
          matched = b;
          break;
        }
      }
      if (matched) {
        matched.items.push(pt);
        matched.sumLat += pt.lat;
        matched.sumLng += pt.lng;
        const avgLat = matched.sumLat / matched.items.length;
        const avgLng = matched.sumLng / matched.items.length;
        const avgProj = map.project([avgLat, avgLng], zoom);
        matched.px = avgProj.x;
        matched.py = avgProj.y;
      } else {
        buckets.push({
          px: projected.x,
          py: projected.y,
          sumLat: pt.lat,
          sumLng: pt.lng,
          items: [pt],
        });
      }
    }

    const pinIcon = createPinIcon();

    for (const bucket of buckets) {
      if (bucket.items.length === 1) {
        const item = bucket.items[0];
        const marker = L.marker([item.lat, item.lng], {
          icon: pinIcon,
          title: item.title,
        });
        marker.bindPopup(item.popupHtml, { maxWidth: 300 });
        marker.addTo(layerGroup);
      } else {
        const centerLat = bucket.sumLat / bucket.items.length;
        const centerLng = bucket.sumLng / bucket.items.length;
        const clusterMarker = L.marker([centerLat, centerLng], {
          icon: createClusterIcon(bucket.items.length),
          title: `${bucket.items.length} locations — click to zoom`,
        });

        clusterMarker.on('click', () => {
          const bounds = L.latLngBounds(bucket.items.map((i) => [i.lat, i.lng] as [number, number]));
          const spanLat = Math.abs(bounds.getNorth() - bounds.getSouth());
          const spanLng = Math.abs(bounds.getEast() - bounds.getWest());
          const isCoLocated = spanLat < 0.00015 && spanLng < 0.00015;

          if (!isCoLocated && map.getZoom() < 17) {
            map.fitBounds(bounds, { padding: [48, 48], maxZoom: 17 });
          } else {
            const combinedHtml = `
              <div style="max-height:240px;overflow-y:auto;min-width:220px;">
                <div style="font-size:11px;font-weight:800;color:#4f46e5;margin-bottom:6px;text-transform:uppercase;">
                  ${bucket.items.length} Records at this location
                </div>
                ${bucket.items
                  .map(
                    (it) =>
                      `<div style="border-top:1px solid #e5e7eb;padding-top:6px;margin-top:6px;">${it.popupHtml}</div>`
                  )
                  .join('')}
              </div>
            `;
            L.popup({ maxWidth: 320 })
              .setLatLng([centerLat, centerLng])
              .setContent(combinedHtml)
              .openOn(map);
          }
        });

        clusterMarker.addTo(layerGroup);
      }
    }
  };

  useEffect(() => {
    const el = containerRef.current;
    if (!el || mapRef.current) return;

    const satelliteLayer = L.tileLayer(
      'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
      {
        attribution: 'Tiles &copy; Esri',
        maxZoom: 19,
      }
    );

    const satelliteLabelsOverlay = L.tileLayer(
      'https://services.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}',
      {
        attribution: '',
        maxZoom: 19,
        opacity: 0.85,
      }
    );

    const satelliteHybrid = L.layerGroup([satelliteLayer, satelliteLabelsOverlay]);

    const streetLayer = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    });

    const map = L.map(el, {
      center: defaultCenter,
      zoom: defaultZoom,
      layers: [defaultLayer === 'satellite' ? satelliteHybrid : streetLayer],
      scrollWheelZoom: true,
    });

    L.control
      .layers(
        {
          'Satellite (Esri)': satelliteHybrid,
          OpenStreetMap: streetLayer,
        },
        undefined,
        { position: 'topright' }
      )
      .addTo(map);

    const group = L.layerGroup().addTo(map);
    mapRef.current = map;
    layerGroupRef.current = group;

    const onZoomEnd = () => renderClusters();
    map.on('zoomend', onZoomEnd);

    const ro = new ResizeObserver(() => {
      map.invalidateSize();
    });
    ro.observe(el);

    setTimeout(() => map.invalidateSize(), 120);

    return () => {
      ro.disconnect();
      map.off('zoomend', onZoomEnd);
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const validPoints = points.filter(
      (p) => Number.isFinite(p.lat) && Number.isFinite(p.lng) && p.lat !== 0 && p.lng !== 0
    );

    const sig = validPoints.map((p) => `${p.lat.toFixed(5)},${p.lng.toFixed(5)}`).join('|');

    if (validPoints.length > 0 && sig !== lastFitSignatureRef.current) {
      lastFitSignatureRef.current = sig;
      if (validPoints.length === 1) {
        map.setView([validPoints[0].lat, validPoints[0].lng], singlePointZoom);
      } else {
        const bounds = L.latLngBounds(validPoints.map((p) => [p.lat, p.lng] as [number, number]));
        if (bounds.isValid()) {
          map.fitBounds(bounds, { padding: [36, 36], maxZoom: 16 });
        }
      }
    }

    renderClusters();
  }, [points, singlePointZoom]);

  useEffect(() => {
    const timer = setTimeout(() => {
      mapRef.current?.invalidateSize();
    }, 150);
    return () => clearTimeout(timer);
  }, [isFullscreen]);

  return (
    <div
      className={
        isFullscreen
          ? 'fixed inset-0 z-[9999] bg-slate-950 p-3 flex flex-col'
          : 'relative w-full h-full'
      }
    >
      <div ref={containerRef} className={isFullscreen ? 'w-full flex-1 rounded-xl z-0' : `${className} z-0`} />
      <button
        type="button"
        onClick={() => setIsFullscreen((prev) => !prev)}
        title={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen Map'}
        className="absolute bottom-3 right-3 z-[400] bg-white/95 hover:bg-white text-slate-800 border border-slate-300 shadow-md rounded-lg p-1.5 transition-colors cursor-pointer"
      >
        {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
      </button>
    </div>
  );
};

export default LeafletClusterMap;
