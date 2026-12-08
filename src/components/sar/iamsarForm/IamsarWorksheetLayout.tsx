'use client';

/**
 * LAYOUT BERSAMA TAB WORKSHEET IAMSAR (aturan A) — dipakai semua tab
 * worksheet IAMSAR; baru diaktifkan di WS 1 (Datum) menunggu persetujuan.
 *
 * Struktur satu kolom vertikal:
 *   (a) bilah status sticky (badge + tombol aksi) + bilah zoom/navigasi;
 *   (b) worksheet penuh (semua halaman ditumpuk, selebar kontainer, maks
 *       ±1100 px rata tengah — di HP selebar layar);
 *   (c) panel perhitungan berbentuk accordion DI BAWAH worksheet
 *       (nilai hulu/input/hasil antara default terbuka).
 *
 * Zoom: Fit lebar (default) · 100% · 125% · 150% · +/− · indikator jelas.
 * Zoom besar → kontainer scroll horizontal, halaman TIDAK terpotong.
 * Navigasi: chip halaman (K-13/K-14), tautan lompat panel, tombol sticky
 * "Ke atas" & "Ke input".
 */
import { useState, type ReactNode } from 'react';
import { ArrowUp, Minus, PenLine, Plus } from 'lucide-react';

export type WorksheetZoom = 'fit' | number;

export interface AccordionSection {
  /** id anchor untuk tautan lompat (mis. 'panel-hasil'). */
  id: string;
  title: string;
  /** Default terbuka (aturan A.1c: input & hasil antara terbuka). */
  open?: boolean;
  /** Titik kecil jumlah isian/peringatan di samping judul. */
  badge?: string;
  content: ReactNode;
}

export interface IamsarWorksheetLayoutProps {
  /** Bilah status (badge provenance + tombol aksi) — dirender pemanggil. */
  statusBar: ReactNode;
  /** Halaman worksheet (chip navigasi, mis. ['K-13', 'K-14']). */
  pageLabels: string[];
  /** Nama jump-link panel bawah (id & label) — dari daftar sections. */
  jumpLinks: Array<{ id: string; label: string }>;
  /** Worksheet (sheet) — menerima zoom aktif & melaporkan skala via render-prop. */
  renderWorksheet: (api: { zoom: WorksheetZoom; onScaleChange: (s: number) => void }) => ReactNode;
  sections: AccordionSection[];
}

const ZOOM_PRESETS: Array<{ label: string; value: WorksheetZoom }> = [
  { label: 'Fit lebar', value: 'fit' },
  { label: '100%', value: 1 },
  { label: '125%', value: 1.25 },
  { label: '150%', value: 1.5 },
];
const ZOOM_MIN = 0.5;
const ZOOM_MAX = 2;
const ZOOM_STEP = 0.25;

export default function IamsarWorksheetLayout({
  statusBar,
  pageLabels,
  jumpLinks,
  renderWorksheet,
  sections,
}: IamsarWorksheetLayoutProps) {
  const [zoom, setZoom] = useState<WorksheetZoom>('fit');
  const [scale, setScale] = useState(0);

  const stepFrom = (from: WorksheetZoom, delta: number): number => {
    const base = from === 'fit' ? (scale > 0 ? scale : 1) : from;
    return Math.round(Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, base + delta)) * 100) / 100;
  };
  const zoomLabel =
    zoom === 'fit' ? (scale > 0 ? `Fit lebar · ${Math.round(scale * 100)}%` : 'Fit lebar') : `${Math.round(zoom * 100)}%`;

  const scrollToId = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="relative">
      {/* (a) BILAH STICKY — status + zoom/navigasi */}
      <div className="sticky top-0 z-30 -mx-2 bg-white/95 px-2 pb-2 pt-2 backdrop-blur supports-[backdrop-filter]:bg-white/80 print:hidden">
        <div className="rounded-xl border border-slate-300 bg-white shadow-sm">
          <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 px-3 py-2">
            {statusBar}
          </div>
          <div className="flex flex-wrap items-center gap-1.5 px-3 py-2">
            <span className="mr-1 text-[10px] font-bold uppercase tracking-wide text-slate-500">Zoom</span>
            {ZOOM_PRESETS.map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => setZoom(p.value)}
                className={
                  'rounded-md px-2 py-1 text-[11px] font-bold transition-colors ' +
                  (zoom === p.value
                    ? 'bg-slate-900 text-white'
                    : 'border border-slate-300 bg-white text-slate-700 hover:border-slate-400 hover:bg-slate-50')
                }
              >
                {p.label}
              </button>
            ))}
            <button
              type="button"
              aria-label="Perkecil"
              onClick={() => setZoom(stepFrom(zoom, -ZOOM_STEP))}
              className="rounded-md border border-slate-300 bg-white px-2 py-1 text-slate-700 hover:bg-slate-50"
            >
              <Minus className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              aria-label="Perbesar"
              onClick={() => setZoom(stepFrom(zoom, ZOOM_STEP))}
              className="rounded-md border border-slate-300 bg-white px-2 py-1 text-slate-700 hover:bg-slate-50"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
            <span className="ml-1 rounded-md bg-slate-100 px-2 py-1 text-[11px] font-bold text-slate-700">
              {zoomLabel}
            </span>
            <span className="mx-1 h-4 w-px bg-slate-200" />
            <span className="mr-1 text-[10px] font-bold uppercase tracking-wide text-slate-500">Halaman</span>
            {pageLabels.map((label) => (
              <a
                key={label}
                href={`#hlm-${label}`}
                className="rounded-md border border-slate-300 bg-white px-2 py-1 text-[11px] font-bold text-slate-700 hover:bg-slate-50"
              >
                {label}
              </a>
            ))}
            <span className="mx-1 h-4 w-px bg-slate-200" />
            {jumpLinks.map((l) => (
              <button
                key={l.id}
                type="button"
                onClick={() => scrollToId(l.id)}
                className="rounded-md px-2 py-1 text-[11px] font-semibold text-sky-700 hover:bg-sky-50"
              >
                {l.label} ↓
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* (b) WORKSHEET PENUH — satu kolom, maks ±1100 px, rata tengah */}
      <div className="mx-auto w-full max-w-[1100px] px-0 pb-4 pt-3 sm:px-2">
        {renderWorksheet({
          zoom,
          onScaleChange: (s) => setScale((prev) => (Math.abs(prev - s) > 0.001 ? s : prev)),
        })}
      </div>

      {/* (c) PANEL PERHITUNGAN — accordion DI BAWAH worksheet */}
      <div className="mx-auto w-full max-w-[1100px] space-y-2 px-0 pb-24 sm:px-2">
        {sections.map((s) => (
          <details
            key={s.id}
            id={s.id}
            open={s.open}
            className="group scroll-mt-28 rounded-xl border border-slate-200 bg-white shadow-sm"
          >
            <summary className="flex cursor-pointer select-none items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-xs font-bold text-slate-800 marker:content-none hover:bg-slate-50">
              <span className="flex items-center gap-2">
                {s.title}
                {s.badge && (
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600">
                    {s.badge}
                  </span>
                )}
              </span>
              <span className="text-[10px] font-semibold text-slate-400 group-open:hidden">buka ▾</span>
              <span className="hidden text-[10px] font-semibold text-slate-400 group-open:inline">tutup ▴</span>
            </summary>
            <div className="border-t border-slate-100 px-3 py-3">{s.content}</div>
          </details>
        ))}
      </div>

      {/* Navigasi sticky — input mudah dijangkau dari worksheet (aturan A.6) */}
      <div className="fixed bottom-4 right-4 z-40 flex flex-col gap-1.5">
        <button
          type="button"
          onClick={() => scrollToId('panel-hulu')}
          className="flex items-center gap-1 rounded-full bg-slate-900 px-3 py-2 text-[11px] font-bold text-white shadow-lg hover:bg-slate-700"
        >
          <PenLine className="h-3.5 w-3.5" /> Ke input
        </button>
        <button
          type="button"
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          className="flex items-center gap-1 rounded-full border border-slate-300 bg-white px-3 py-2 text-[11px] font-bold text-slate-700 shadow-lg hover:bg-slate-50"
        >
          <ArrowUp className="h-3.5 w-3.5" /> Ke atas
        </button>
      </div>
    </div>
  );
}
