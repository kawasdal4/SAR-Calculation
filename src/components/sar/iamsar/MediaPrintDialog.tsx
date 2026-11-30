'use client';

/**
 * MediaPrintDialog — dialog "Cetak Peta A3/A4" untuk kontainer Media Plot
 * Worksheet IAMSAR (fitur disetarakan dengan kartu Peta Laut Leaflet di
 * profil AusSAR yang punya Cetak A3). Pola = PrintMapA3 (live map di dialog,
 * lalu window.print dengan isolasi CSS) + dukungan kertas A3/A4.
 *
 * Kunci agar tile TERCEPAT lengkap (WYSIWYG — diperbaiki setelah bug "peta
 * tidak ada" saat cetak): kotak peta berukuran PIXEL PASTI sesuai kertas
 * (96dpi, margin @page 6mm) dan ukuran yang SAMA dipakai di layar dan di
 * media print. Leaflet memuat tile untuk kotak itu saat dialog dibuka;
 * saat window.print() me-layout ulang halaman, kotak tidak berubah ukuran
 * sehingga seluruh tile yang sudah dimuat persis menutup halaman — tidak
 * ada area kosong dan tidak ada race tile baru. (Rantai height:100% yang
 * lama kolaps di media print karena ancestor ber-height auto → halaman
 * cetak kosong; pola % hanya aman di layar.)
 *
 * Cara kerja cetak:
 *  1. Dialog membuka overlay fixed dan MOUNT peta aktif (Leaflet memuat tile
 *     sungguhan sebelum cetak — tidak ada race tile kosong).
 *  2. "Cetak" menyuntikkan @page A3/A4 Landscape (pola printSheets.ts),
 *     menandai <html data-media-print>, lalu window.print().
 *  3. CSS print (globals.css) menyembunyikan seluruh halaman KECUALI portal
 *     `.media-print-portal` (position:fixed + unit viewport, pola
 *     PrintMapA3) — kontrol Leaflet, panel Tampilan, dan chrome dialog
 *     disembunyikan; tile <img> tercetak warna persis (print-color-adjust).
 */

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import dynamic from 'next/dynamic';
import { Printer, X, Maximize2 } from 'lucide-react';
import SarMapCoordBox from '../SarMapCoordBox';
import type { ScanPrintBoxData } from '@/lib/sar/scanPrint';
import type { LatLng } from '@/lib/sar/geo';
import type {
  IamsarMapMarker,
  IamsarMapLine,
  IamsarMapPolygon,
  IamsarMapCircle,
} from '@/lib/sar/iamsarMapOverlay';

const SeaMapMount = dynamic(() => import('../SeaMapMount'), { ssr: false });
const IamsarLandMap = dynamic(() => import('./IamsarLandMap'), { ssr: false });
const IamsarOncMap = dynamic(() => import('./IamsarOncMap'), { ssr: false });

export type MediaPrintKind = 'laut' | 'darat' | 'onc';

/** Geometri kasus untuk dicetak (null/undefined = overlay ditahan domain). */
export interface MediaPrintOverlay {
  markers: IamsarMapMarker[];
  lines: IamsarMapLine[];
  polygons: IamsarMapPolygon[];
  circles: IamsarMapCircle[];
  autoFitTo?: { points: LatLng[]; radiusNm?: number; key: string };
}

const PAPER_MM: Record<'a3' | 'a4', [number, number]> = {
  a3: [420, 297],
  a4: [297, 210],
};

/**
 * Ukuran kotak peta dalam piksel CSS (96dpi) = kertas − margin @page 6mm
 * per sisi. Dipakai di layar DAN cetak (identik → tile WYSIWYG).
 *  - A3 landscape: 420mm=1587px, 297mm=1123px → −2×22.7px → 1542×1077
 *  - A4 landscape: 297mm=1123px, 210mm=794px  → −2×22.7px → 1077×748
 */
const PAPER_BOX_PX: Record<'a3' | 'a4', [number, number]> = {
  a3: [1542, 1077],
  a4: [1077, 748],
};

const KIND_LABEL: Record<MediaPrintKind, string> = {
  laut: 'Peta Laut (OSM + OpenSeaMap, MAP-16)',
  darat: 'Peta Darat (OpenTopoMap + grid UTM)',
  onc: 'Peta ONC (referensi navigasi udara)',
};

export default function MediaPrintDialog({
  kind,
  title,
  onClose,
  center,
  zoom,
  overlay,
  coordBox,
}: {
  kind: MediaPrintKind;
  title: string;
  onClose: () => void;
  /** Pusat peta dari kasus (fallback: pusat Indonesia bila LKP belum ada). */
  center?: LatLng;
  /** Zoom awal dari kontainer media (fallback sesuai kind). */
  zoom?: number;
  /** Overlay kasus — null bila media cetak tidak sesuai ketentuan domain. */
  overlay?: MediaPrintOverlay | null;
  /** Kotak koordinat kiri-atas (LKP, A-D, Datum, CSP & Exit tiap SRU) —
   *  hasil cetak = tampilan fungsi layar penuh (permintaan operator). */
  coordBox?: ScanPrintBoxData;
}) {
  const [paper, setPaper] = useState<'a3' | 'a4'>('a3');
  const [printing, setPrinting] = useState(false);
  const [boxW, boxH] = PAPER_BOX_PX[paper];
  const mapCenter = center ?? { lat: -2.5, lng: 118 };
  const mapZoom = zoom ?? (kind === 'laut' ? 5 : 6);
  // autoFitTo stabil: hanya mengubah key saat kasus/kertas berubah (pola
  // kontainer media) agar Leaflet tidak memfit ulang tiap ketikan form.
  const overlayKey = overlay
    ? `${overlay.autoFitTo?.key ?? 'no-case'}-${boxW}x${boxH}`
    : `base-${boxW}x${boxH}`;
  const printAutoFitTo = overlay?.autoFitTo
    ? { ...overlay.autoFitTo, key: overlayKey }
    : undefined;

  const handlePrint = () => {
    setPrinting(true);
    const [w, h] = PAPER_MM[paper];
    let style = document.getElementById('media-print-page-style') as HTMLStyleElement | null;
    if (!style) {
      style = document.createElement('style');
      style.id = 'media-print-page-style';
      document.head.appendChild(style);
    }
    style.textContent = `@page { size: ${w}mm ${h}mm; margin: 6mm; }`;
    document.documentElement.dataset.mediaPrint = paper;
    const cleanup = () => {
      window.removeEventListener('afterprint', cleanup);
      delete document.documentElement.dataset.mediaPrint;
      setPrinting(false);
    };
    window.addEventListener('afterprint', cleanup);
    window.setTimeout(() => window.print(), 250);
  };

  // Esc menutup dialog
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  if (typeof document === 'undefined') return null;

  return createPortal(
    <div className="media-print-overlay fixed inset-0 z-[9200] bg-slate-950/80 backdrop-blur-sm flex flex-col overflow-auto">
      {/* Chrome dialog — disembunyikan saat cetak */}
      <div className="media-print-no sticky top-0 z-10 flex items-center justify-between gap-3 bg-slate-900 text-white px-4 py-2.5">
        <div>
          <p className="text-sm font-bold">Cetak {KIND_LABEL[kind]} — full peta</p>
          <p className="text-[11px] text-slate-300">{title} · pilih kertas lalu cetak (Save as PDF, margin Default)</p>
        </div>
        <div className="flex items-center gap-2">
          {(['a3', 'a4'] as const).map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => setPaper(p)}
              className={`rounded px-2.5 py-1.5 text-xs font-bold ${
                paper === p ? 'bg-emerald-600 text-white' : 'bg-white/10 text-slate-200 hover:bg-white/20'
              }`}
              aria-pressed={paper === p}
            >
              {p.toUpperCase()} Landscape
            </button>
          ))}
          <button
            type="button"
            onClick={handlePrint}
            disabled={printing}
            className="flex items-center gap-1.5 rounded bg-sky-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-sky-500 disabled:opacity-50"
          >
            <Printer className="h-3.5 w-3.5" /> {printing ? 'Menyiapkan…' : 'Cetak Sekarang'}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1.5 text-slate-300 hover:bg-white/10 hover:text-white"
            aria-label="Tutup dialog cetak"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Peta live — SATU-SATUNYA konten yang tercetak. Kotak ber-ukuran px
          kertas (WYSIWYG): yang dilihat operator di layar = yang tercetak.
          Overlay kasus (LKP/datum/area/ADW/sub-area) dari store & engine yang
          sama dirender bila overlay diberikan; bila ditahan domain, catatan
          tampil (tanpa geometri rekaan). */}
      {!overlay && (
        <div className="media-print-no shrink-0 mx-3 mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-900">
          <b>Overlay kasus tidak dicetak pada peta ini</b> — media cetak tidak sesuai ketentuan
          letak LKP (map.domain). Pilih media yang sesuai di kontainer Media Plot Worksheet, atau
          tetapkan domain pada worksheet EA.
        </div>
      )}
      <div
        className="media-print-portal shrink-0 mx-auto my-3 bg-white rounded-lg overflow-hidden border border-slate-300 relative"
        style={{ width: boxW, height: boxH }}
      >
        {kind === 'laut' && (
          <SeaMapMount
            center={mapCenter}
            zoom={mapZoom}
            height="100%"
            preferenceKey="iamsar-media-print"
            markers={overlay?.markers}
            lines={overlay?.lines}
            polygons={overlay?.polygons}
            circles={overlay?.circles}
            autoFitTo={printAutoFitTo}
          />
        )}
        {kind === 'darat' && (
          <IamsarLandMap
            center={mapCenter}
            zoom={mapZoom}
            fill
            markers={overlay?.markers}
            lines={overlay?.lines}
            polygons={overlay?.polygons}
            circles={overlay?.circles}
            autoFitTo={printAutoFitTo}
          />
        )}
        {kind === 'onc' && (
          <IamsarOncMap
            center={mapCenter}
            zoom={mapZoom}
            fill
            markers={overlay?.markers}
            lines={overlay?.lines}
            polygons={overlay?.polygons}
            circles={overlay?.circles}
            autoFitTo={printAutoFitTo}
          />
        )}
        {coordBox && <SarMapCoordBox box={coordBox} />}
      </div>

      <p className="media-print-no sticky bottom-0 z-10 bg-slate-900 text-slate-300 text-[11px] px-4 py-2 flex items-center gap-1.5">
        <Maximize2 className="h-3 w-3 shrink-0" />
        Kotak peta berukuran persis lembar {paper.toUpperCase()} Landscape (WYSIWYG) — tile live yang dimuat di kotak inilah yang
        tercetak. Gunakan pan/zoom pada peta sebelum mencetak bila area lain diinginkan.
      </p>
    </div>,
    document.body,
  );
}
