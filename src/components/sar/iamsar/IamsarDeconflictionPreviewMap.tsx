'use client';

/**
 * IamsarDeconflictionPreviewMap — peta preview Bagian E planner multi-unit.
 *
 * Instance Leaflet sendiri (pola IamsarOncMap — tile ONC disalin verbatim)
 * yang MENGGAMBAR overlay yang dibangun planner: Overall Search Area,
 * Search Sub-area, search pattern, rute Surface Support/Evacuation, CSP,
 * Coordination Zone, No Fly Zone, dan titik potong zona. Mendukung polygon
 * EDITABLE (vertex draggable) untuk editing geometri zona — master prompt
 * §8.3: Preview / Edit polygon / Reset ke hasil generate, tanpa textarea
 * koordinat sebagai cara utama.
 */

import { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { drawIamsarOverlayLayers } from './iamsarOverlayLayers';
import type { IamsarMapLine, IamsarMapMarker, IamsarMapPolygon } from '@/lib/sar/iamsarMapOverlay';
import type { LatLng } from '@/lib/sar/geo';

/** Tile ONC — disalin verbatim dari IamsarOncMap/SeaMap (fitur yang sama). */
const ONC_URL =
  'https://services.arcgisonline.com/ArcGIS/rest/services/Specialty/World_Navigation_Charts/MapServer/tile/{z}/{y}/{x}';
const ONC_ATTR = '© Esri, East View Cartographic';

export interface IamsarEditableZonePolygon {
  id: string;
  points: LatLng[];
  color: string;
  fillColor?: string;
  fillOpacity?: number;
  label?: string;
  dashed?: boolean;
  /** Dipanggil pada dragend vertex — tanpa callback = polygon statis. */
  onPointsChange?: (points: LatLng[]) => void;
}

export default function IamsarDeconflictionPreviewMap({
  markers, lines, polygons, editablePolygons, fitPoints, fitKey, height = '340px',
}: {
  markers: IamsarMapMarker[];
  lines: IamsarMapLine[];
  polygons: IamsarMapPolygon[];
  editablePolygons?: IamsarEditableZonePolygon[];
  fitPoints: LatLng[];
  fitKey: string;
  height?: string;
}) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);
  const disposeRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    const host = hostRef.current;
    if (!host || mapRef.current) return;
    const map = L.map(host, {
      center: [-2.5, 118],
      zoom: 5,
      scrollWheelZoom: true,
      attributionControl: true,
    });
    L.tileLayer(ONC_URL, { attribution: ONC_ATTR, minZoom: 3, maxZoom: 10 }).addTo(map);
    const layer = L.layerGroup().addTo(map);
    mapRef.current = map;
    layerRef.current = layer;
    return () => {
      disposeRef.current?.();
      map.remove();
      mapRef.current = null;
      layerRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const layer = layerRef.current;
    if (!map || !layer) return;
    disposeRef.current?.();
    disposeRef.current = drawIamsarOverlayLayers(map, layer, { markers, lines, polygons });
    // Polygon editable (zona): garis zona + vertex marker draggable.
    for (const zone of editablePolygons ?? []) {
      if (zone.points.length < 3) continue;
      const latlngs = zone.points.map((p) => [p.lat, p.lng] as [number, number]);
      L.polygon(latlngs, {
        color: zone.color,
        fillColor: zone.fillColor ?? zone.color,
        fillOpacity: zone.fillOpacity ?? 0.15,
        weight: 2.5,
        dashArray: zone.dashed ? '6 5' : undefined,
      }).bindTooltip(zone.label ?? '', { permanent: true, direction: 'center', className: 'sar-point-label' }).addTo(layer);
      if (zone.onPointsChange) {
        zone.points.forEach((point, index) => {
          const vertex = L.marker([point.lat, point.lng], {
            draggable: true,
            icon: L.divIcon({ className: '', iconSize: [12, 12], html: `<div style="width:12px;height:12px;border-radius:50%;background:#ffffff;border:3px solid ${zone.color};box-shadow:0 0 3px rgba(0,0,0,.5)"></div>` }),
            zIndexOffset: 1000,
          }).addTo(layer);
          vertex.on('dragend', () => {
            const next = zone.points.map((p, i) => {
              if (i !== index) return p;
              const ll = vertex.getLatLng();
              return { lat: Number(ll.lat.toFixed(6)), lng: Number(ll.lng.toFixed(6)) };
            });
            zone.onPointsChange?.(next);
          });
        });
      }
    }
  }, [markers, lines, polygons, editablePolygons]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !fitPoints.length) return;
    const bounds = L.latLngBounds(fitPoints.map((p) => [p.lat, p.lng] as [number, number]));
    map.fitBounds(bounds, { padding: [30, 30], maxZoom: 11 });
  }, [fitKey]);

  return <div className="overflow-hidden rounded-lg border border-slate-300">
    <div ref={hostRef} style={{ height, width: '100%' }} />
    <p className="bg-slate-50 px-2 py-1 text-[10px] text-slate-500">Peta ONC referensi (Esri) — preview konfigurasi planner; bukan chart resmi dan bukan clearance operasional.</p>
  </div>;
}
