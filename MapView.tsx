import { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import type { LiveLead } from '@/lib/liveSearch';

interface Props {
  leads: Array<{ id: string; name: string; lat: number | null; lon: number | null; address: string; business_type: string; source?: string }>;
  demoMode?: boolean;
}

export default function MapView({ leads, demoMode }: Props) {
  const mapRef = useRef<L.Map | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const map = L.map(containerRef.current, { scrollWheelZoom: true }).setView([20.5937, 78.9629], 2);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
    }).addTo(map);
    layerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;
    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    const layer = layerRef.current;
    const map = mapRef.current;
    if (!layer || !map) return;
    layer.clearLayers();

    const pinIcon = L.divIcon({
      className: '',
      html: '<div style="width:26px;height:26px;border-radius:50% 50% 50% 0;transform:rotate(-45deg);background:#eab308;border:2px solid #92400e;box-shadow:0 2px 6px rgba(0,0,0,.3)"></div>',
      iconSize: [26, 26],
      iconAnchor: [13, 26],
    });

    const points = leads.filter((l) => l.lat != null && l.lon != null);
    for (const lead of points) {
      L.marker([lead.lat!, lead.lon!], { icon: pinIcon })
        .addTo(layer)
        .bindPopup(
          `<strong>${lead.name.replace(/</g, '&lt;')}</strong><br/><span style="font-size:11px;color:#555">${lead.address.replace(/</g, '&lt;') || lead.business_type}</span>`,
        );
    }

    if (points.length > 0) {
      const bounds = L.latLngBounds(points.map((p) => [p.lat!, p.lon!] as [number, number]));
      map.fitBounds(bounds.pad(0.25), { maxZoom: 12 });
    }
  }, [leads]);

  const pinned = leads.filter((l) => l.lat != null && l.lon != null).length;

  return (
    <div className="relative bg-white border border-gray-200 rounded-2xl overflow-hidden shadow-sm">
      {demoMode && (
        <span className="absolute top-3 left-3 z-[500] text-[10px] font-bold uppercase tracking-wide bg-gray-900/80 text-yellow-300 px-2.5 py-1 rounded-full">
          Demo Mode — sample locations
        </span>
      )}
      <div ref={containerRef} className="w-full h-[420px] z-0" />
      <div className="px-4 py-2.5 bg-white border-t border-gray-100 text-xs text-gray-500 flex items-center justify-between">
        <span>OpenStreetMap · Leaflet map pins</span>
        <span>{pinned} of {leads.length} leads have exact locations</span>
      </div>
    </div>
  );
}
