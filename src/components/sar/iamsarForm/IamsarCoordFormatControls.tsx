'use client';

/**
 * KONTROL FORMAT KOORDINAT PANEL ZTA (profil IAMSAR — spec "Pemilihan Datum
 * G.1/G.2 dan Format Koordinat pada Zta Worksheet" §5/§6/§7):
 *  - IamsarCoordFormatButton — tombol "Ubah Format Koordinat" + menu pilihan
 *    DMS (default) / DDM / DD. Format BERSAMA dengan seluruh CoordinateInput
 *    aplikasi (pub/sub + localStorage) — berpindah di satu tempat, semua
 *    tampilan/input koordinat ikut (G.1 dan G.2 boleh memakai format sama).
 *  - IamsarCoordValue — tampilan read-only satu koordinat dalam format aktif.
 *
 * Pergantian format HANYA mengubah struktur tampilan field — nilai internal
 * (derajat desimal bertanda), koordinat asli G.1/G.2 Datum Worksheet, hasil
 * NOAA, Daylight Hours Remaining, T, Z, dan Zta TIDAK pernah berubah (§7).
 */

import { useEffect, useRef, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { formatCoordDisplay, type CoordAxis } from '@/lib/sar/coordFormat';
import { useCoordinateFormat } from '../CoordinateInput';

const FORMAT_OPTIONS: ReadonlyArray<{
  value: 'dms' | 'dm' | 'decimal';
  label: string;
  hint: string;
}> = [
  {
    value: 'dms',
    label: 'Derajat, Menit, Detik (DMS) — default',
    hint: '07° 03′ 46.80″ S · 105° 20′ 43.08″ E',
  },
  {
    value: 'dm',
    label: 'Derajat dan Menit Desimal (DDM)',
    hint: '07° 03.780′ S · 105° 20.718′ E',
  },
  {
    value: 'decimal',
    label: 'Derajat Desimal (DD)',
    hint: '-7.063000 · 105.345300',
  },
];

const FORMAT_LABEL: Record<string, string> = { dms: 'DMS', dm: 'DDM', decimal: 'DD' };

/** Tombol "Ubah Format Koordinat" + menu DMS/DDM/DD (format bersama). */
export function IamsarCoordFormatButton({ className = '' }: { className?: string }) {
  const [format, setFormat] = useCoordinateFormat();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);

  // Tutup menu saat klik di luar / Escape.
  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDoc);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDoc);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div className={'relative inline-block ' + className} ref={rootRef}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        title="Pilih format tampilan koordinat (DMS default) — nilai internal & hasil perhitungan tidak berubah"
        aria-expanded={open}
        aria-haspopup="menu"
        className="inline-flex items-center gap-1 rounded border border-sky-300 bg-sky-50 px-2 py-1 text-[10px] font-bold text-sky-900 hover:bg-sky-100 focus:border-sky-500 focus:outline-none"
      >
        <RefreshCw className="h-3 w-3" aria-hidden />
        Ubah Format Koordinat
        <span className="rounded bg-sky-700 px-1 text-white">{FORMAT_LABEL[format]}</span>
      </button>
      {open && (
        <div
          className="absolute right-0 z-40 mt-1 w-72 rounded-lg border border-slate-200 bg-white p-1.5 shadow-xl"
          role="menu"
          aria-label="Pilihan format koordinat"
        >
          {FORMAT_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              role="menuitemradio"
              aria-checked={format === opt.value}
              onClick={() => {
                setFormat(opt.value);
                setOpen(false);
              }}
              className={
                'block w-full rounded px-2 py-1.5 text-left text-[11px] hover:bg-slate-100 ' +
                (format === opt.value ? 'bg-sky-50 ring-1 ring-sky-300' : '')
              }
            >
              <span className="block font-semibold text-slate-800">{opt.label}</span>
              <span className="block font-mono text-[10px] text-slate-500">{opt.hint}</span>
            </button>
          ))}
          <p className="mt-1 px-1.5 text-[9px] leading-relaxed text-slate-500">
            Format tampilan/input saja — nilai internal derajat desimal, data asli G.1/G.2, dan hasil
            perhitungan NOAA/Zta tidak berubah.
          </p>
        </div>
      )}
    </div>
  );
}

/** Tampilan read-only SATU koordinat (signed DD) dalam format aktif. */
export function IamsarCoordValue({
  value,
  axis,
  className = '',
}: {
  value: number | null;
  axis: CoordAxis;
  className?: string;
}) {
  const [format] = useCoordinateFormat();
  return (
    <span className={'font-mono font-semibold text-slate-800 ' + className}>
      {value === null || !Number.isFinite(value)
        ? '—'
        : formatCoordDisplay(value, axis, format)}
    </span>
  );
}
