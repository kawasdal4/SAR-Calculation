'use client';

/**
 * IamsarOncMap — PETA ONC (Operational Navigation Chart) profil IAMSAR.
 *
 * COPY FITUR dari basemap ONC profil AusSAR (SeaMap): tile Esri World
 * Navigation Charts (≈1:1.000.000) + atribusi + disclaimer — konstanta
 * tile/atribusi disalin verbatim dari SeaMap.tsx. SESUAI PERMINTAAN
 * PLANNER: HANYA COPY FITUR — instance Leaflet sendiri, TANPA wiring
 * state/worksheet (tidak menerima datum/area dari mana pun; media peta
 * bersih untuk dilihat/dipakai operator).
 *
 * Posisi di IAMSAR (spesifikasi "Worksheet yang Memerlukan Plotting
 * Peta, Chart, UPS & MB" §A — MAP-16/17): ONC = media TAMBAHAN referensi
 * navigasi udara, dipakai BERSAMA Peta Darat ketika LKP darat dan SRU
 * udara dikerahkan — ONC TIDAK menggantikan Peta Darat dan tidak menjadi
 * peta utama. ONC tidak disebut sebagai kewajiban worksheet IAMSAR;
 * rekomendasi pemilihan media aplikasi.
 */

import { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useFullscreen } from '@/hooks/use-fullscreen';
import { FullscreenToggleButton } from '@/components/sar/FullscreenToggleButton';
import type {
  IamsarMapCircle,
  IamsarMapLine,
  IamsarMapMarker,
  IamsarMapPolygon,
} from '@/lib/sar/iamsarMapOverlay';

/** Tile ONC — disalin verbatim dari SeaMap (fitur yang sama). */
const ONC_URL =
  'https://services.arcgisonline.com/ArcGIS/rest/services/Specialty/World_Navigation_Charts/MapServer/tile/{z}/{y}/{x}';
const ONC_ATTR = '© Esri, East View Cartographic';

/** Disclaimer verbatim fitur ONC (SeaMap) + konteks IAMSAR MAP-17. */
const ONC_NOTICE =
  'Peta ONC referensi; bukan pengganti chart/produk aeronautika resmi. Referensi navigasi udara bersama Peta Darat — bukan peta utama area pencarian (MAP-17).';

interface IamsarOncMapProps {
  /** Pusat awal peta (default Indonesia). Diperbarui saat overlay berubah. */
  center?: { lat: number; lng: number };
  zoom?: number;
  height?: string;
  /**
   * Mode FILL: peta mengisi PENUH parent ber-tinggi pasti (root h-full
   * flex-col → host flex-1) — prop `height` diabaikan. Dipakai kontainer
   * Media Plot Worksheet saat layar penuh kontainer dan dialog cetak
   * (portal ber-tinggi px kertas). Tanpa fill, height:100% kolaps karena
   * ancestor ber-height auto → peta hilang (bug fullscreen kontainer).
   */
  fill?: boolean;
  /** Overlay kasus dari store/engine IAMSAR (opsional — tanpa prop = peta bersih). */
  markers?: IamsarMapMarker[];
  lines?: IamsarMapLine[];
  polygons?: IamsarMapPolygon[];
  circles?: IamsarMapCircle[];
}

export default function IamsarOncMap({
  center = { lat: -2.5, lng: 118 },
  zoom = 5,
  height = '420px',
  fill = false,
  markers = [],
  lines = [],
  polygons = [],
  circles = [],
}: IamsarOncMapProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const overlayRef = useRef<L.LayerGroup | null>(null);
  const { ref: fsRootRef, isFullscreen: mapFullscreen, toggle: toggleMapFullscreen } = useFullscreen<HTMLDivElement>();

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return undefined;
    // Instance Leaflet sendiri — tidak berbagi apa pun dengan peta lain.
    const map = L.map(host, {
      center: [center.lat, center.lng],
      zoom,
      scrollWheelZoom: true,
      attributionControl: true,
    });
    mapRef.current = map;
    // Layer ONC — fitur yang di-copy (tile + atribusi verbatim SeaMap).
    L.tileLayer(ONC_URL, { attribution: ONC_ATTR, minZoom: 3, maxZoom: 10 }).addTo(map);
    L.control.scale({ metric: true, imperial: false, position: 'bottomleft' }).addTo(map);
    overlayRef.current = L.layerGroup().addTo(map);

    return () => {
      // Remove penuh saat unmount — tanpa kebocoran instance.
      mapRef.current = null;
      overlayRef.current = null;
      map.remove();
    };
    // Center/zoom hanya nilai awal media bersih — bukan wiring data.
  }, []);

  // Pusat peta mengikuti kasus (LKP/datum) — tanpa ini overlay muncul di luar
  // viewport default Indonesia.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    map.setView([center.lat, center.lng], zoom, { animate: false });
  }, [center.lat, center.lng, zoom]);

  // Overlay kasus (marker/garis/poligon/lingkaran) dari store/engine IAMSAR.
  useEffect(() => {
    const map = mapRef.current;
    const layer = overlayRef.current;
    if (!map || !layer) return;
    layer.clearLayers();
    for (const circle of circles) {
      L.circle([circle.center.lat, circle.center.lng], {
        radius: Math.max(1, circle.radiusNm * 1852),
        color: circle.color,
        fillColor: circle.fillColor ?? circle.color,
        fillOpacity: circle.fillOpacity ?? 0.1,
        weight: circle.weight ?? 1.5,
        dashArray: circle.dashArray === null ? undefined : circle.dashArray ?? '3 3',
      })
        .bindTooltip(circle.label ?? '', { direction: 'top' })
        .addTo(layer);
    }
    for (const polygon of polygons) {
      L.polygon(
        polygon.points.map((p) => [p.lat, p.lng] as [number, number]),
        {
          color: polygon.color,
          fillColor: polygon.fillColor ?? polygon.color,
          fillOpacity: polygon.fillOpacity ?? 0.12,
          weight: 2,
        },
      )
        .bindTooltip(polygon.label ?? '', { direction: 'top' })
        .addTo(layer);
    }
    for (const line of lines) {
      L.polyline(
        [
          [line.from.lat, line.from.lng],
          [line.to.lat, line.to.lng],
        ],
        {
          color: line.color,
          weight: line.weight ?? 2,
          opacity: line.opacity ?? 1,
          dashArray: line.dashed ? '6 4' : undefined,
        },
      )
        .bindTooltip(line.label ?? '', { direction: 'top' })
        .addTo(layer);
    }
    for (const marker of markers) {
      const m = L.circleMarker([marker.position.lat, marker.position.lng], {
        radius: marker.isDatum ? 7 : 6,
        color: marker.color ?? '#0284c7',
        fillColor: marker.color ?? '#0284c7',
        fillOpacity: 0.85,
        weight: 2,
      });
      if (marker.label) {
        m.bindTooltip(marker.label, { permanent: marker.showLabel !== false, direction: 'top' });
      }
      m.addTo(layer);
    }
  }, [markers, lines, polygons, circles]);

  // Leaflet meng-cache ukuran internal — invalidateSize dua tahap setelah
  // transisi fullscreen (masuk ATAU keluar, termasuk fullscreen KONTAINER
  // media yang membuat host membesar — selaras Peta Laut/Peta Darat).
  useEffect(() => {
    const onFullscreenChange = () => {
      const map = mapRef.current;
      if (!map) return;
      window.requestAnimationFrame(() => {
        map.invalidateSize();
        window.requestAnimationFrame(() => map.invalidateSize());
      });
    };
    document.addEventListener('fullscreenchange', onFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', onFullscreenChange);
  }, []);

  // ResizeObserver host: invalidateSize pada resize APAPUN — mount awal
  // di parent flex (fill), dialog cetak (portal px berubah A3↔A4), dan
  // fullscreen kontainer. Tanpa ini tile tergambar pada area lama saja.
  useEffect(() => {
    const host = hostRef.current;
    if (!host || typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(() => {
      const map = mapRef.current;
      if (!map) return;
      window.requestAnimationFrame(() => {
        map.invalidateSize();
        window.requestAnimationFrame(() => map.invalidateSize());
      });
    });
    ro.observe(host);
    return () => ro.disconnect();
  }, []);

  return (
    <div
      ref={fsRootRef}
      data-sar-component="iamsar-onc-map"
      className={`overflow-hidden rounded-lg border border-slate-200 bg-white${fill ? ' h-full flex flex-col' : ''}`}
    >
      <div className="flex items-center gap-2 border-b border-slate-200 bg-slate-50 px-3 py-1.5">
        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600">Peta ONC — referensi navigasi udara</span>
        <span className="rounded border border-sky-300 bg-sky-50 px-1.5 py-0.5 text-[10px] font-semibold text-sky-800">± 1:1.000.000</span>
        <FullscreenToggleButton
          isFullscreen={mapFullscreen}
          onToggle={toggleMapFullscreen}
          label="Layar Penuh"
          className="ml-auto"
        />
      </div>
      {/* className host KONSTAN antar-render — saat fill toggle, React tidak
          menulis ulang className sehingga kelas internal Leaflet
          (leaflet-container, …) selamat (pola yang sama dengan SeaMap).
          flex-1/min-h-0 tanpa parent flex = no-op, aman untuk semua mode. */}
      <div
        ref={hostRef}
        style={{ height: fill ? undefined : mapFullscreen ? '80vh' : height }}
        className="w-full flex-1 min-h-0"
      />
      <div className="border-t border-slate-200 bg-amber-50 px-3 py-1.5 text-[10px] leading-snug text-amber-900">
        {ONC_NOTICE}
      </div>
    </div>
  );
}
