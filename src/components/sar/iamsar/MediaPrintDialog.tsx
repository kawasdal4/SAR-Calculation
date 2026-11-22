'use client';

/**
 * MediaPrintDialog — dialog "Cetak Peta A3/A4" untuk kontainer Media Plot
 * Worksheet IAMSAR (fitur disetarakan dengan kartu Peta Laut Leaflet di
 * profil AusSAR yang punya Cetak A3). Pola = PrintMapA3 (live map di dialog,
 * lalu window.print dengan isolasi CSS) + dukungan kertas A3/A4.
 *
 * Cara kerja cetak:
 *  1. Dialog membuka overlay fixed dan MOUNT peta aktif (Leaflet memuat tile
 *     sungguhan sebelum cetak — tidak ada race tile kosong).
 *  2. "Cetak" menyuntikkan @page A3/A4 Landscape (pola printSheets.ts),
 *     menandai <html data-media-print>, lalu window.print().
 *  3. CSS print (globals.css) menyembunyikan seluruh halaman KECUALI portal
 *     `.media-print-portal` — kontrol Leaflet & chrome dialog disembunyikan,
 *     tile <img> tercetak warna persis (print-color-adjust: exact).
 */

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import dynamic from 'next/dynamic';
import { Printer, X, Maximize2 } from 'lucide-react';

const SeaMapMount = dynamic(() => import('../SeaMapMount'), { ssr: false });
const IamsarLandMap = dynamic(() => import('./IamsarLandMap'), { ssr: false });
const IamsarOncMap = dynamic(() => import('./IamsarOncMap'), { ssr: false });

export type MediaPrintKind = 'laut' | 'darat' | 'onc';

const PAPER_MM: Record<'a3' | 'a4', [number, number]> = {
  a3: [420, 297],
  a4: [297, 210],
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
}: {
  kind: MediaPrintKind;
  title: string;
  onClose: () => void;
}) {
  const [paper, setPaper] = useState<'a3' | 'a4'>('a3');
  const [printing, setPrinting] = useState(false);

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
    <div className="media-print-overlay fixed inset-0 z-[9200] bg-slate-950/80 backdrop-blur-sm flex flex-col">
      {/* Chrome dialog — disembunyikan saat cetak */}
      <div className="media-print-no flex items-center justify-between gap-3 bg-slate-900 text-white px-4 py-2.5">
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

      {/* Peta live — SATU-SATUNYA konten yang tercetak */}
      <div className="media-print-portal flex-1 min-h-0 bg-white m-3 rounded-lg overflow-hidden border border-slate-300">
        {kind === 'laut' && (
          <SeaMapMount center={{ lat: -2.5, lng: 118 }} zoom={5} height="100%" preferenceKey="iamsar-media-print" />
        )}
        {kind === 'darat' && <IamsarLandMap center={{ lat: -2.5, lng: 118 }} zoom={6} height="100%" />}
        {kind === 'onc' && <IamsarOncMap height="100%" />}
      </div>

      <p className="media-print-no bg-slate-900 text-slate-300 text-[11px] px-4 py-2 flex items-center gap-1.5">
        <Maximize2 className="h-3 w-3" />
        Peta memuat tile live (bukan tangkapan layar) — posisi/zoom saat ini yang dicetak. Gunakan pan/zoom pada peta sebelum mencetak bila area lain diinginkan.
      </p>
    </div>,
    document.body,
  );
}
