'use client';

/**
 * INPUT KOORDINAT POPUP — profil IAMSAR (permintaan operator):
 * "klik dulu input koordinatnya dan munculkan pop up untuk input koordinat
 * yang terdiri dari masing-masing kotak input Derajat, Menit, Detik dan
 * N/S, W/E — di masing-masing kotak terdapat simbolnya — dan ada tombol
 * untuk switch format koordinat lain (derajat atau derajat-menit)".
 *
 * Trigger = satu field koordinat (menampilkan nilai DMS penuh dengan
 * belahan, contoh "06° 30' 50\" S"); klik membuka popup berisi komponen
 * CoordinateInput TERSTRUKTUR yang sama dengan profil AusSAR:
 *  - DMS: 3 kotak derajat(°) / menit(') / detik(") + tombol hemisfer N-S/E-W,
 *  - tombol switch format: DMS → DM (derajat-menit) → derajat desimal,
 *  - belahan dipilih tombol (tidak diketik) — pada worksheet template,
 *    huruf N/S/E/W tercetak dan cukup DILINGKARI (tidak ditulis lagi).
 *
 * Nilai keluar = derajat desimal bertanda (sama dengan CoordinateInput);
 * penulisan ke store worksheet memakai format DMS kanonik
 * (`formatDmsDisplay().text + ' ' + hemi`) oleh pemanggil.
 */

import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import CoordinateInput from './CoordinateInput';
import { formatDmsFull } from '@/methods/iamsar/forms/overlay';
import type { CoordAxis } from '@/lib/sar/coordFormat';

export interface CoordinateFieldPopupProps {
  axis: CoordAxis;
  /** Derajat desimal bertanda. */
  value: number;
  onChange: (value: number) => void;
  /** Judul popup (mis. "A.2 — Latitude insiden/bailout"). */
  label?: string;
  /** Placeholder trigger bila nilai masih nol/kosong. */
  placeholder?: string;
  className?: string;
  disabled?: boolean;
  /** Id tombol trigger (untuk pairing <Label htmlFor>). */
  id?: string;
  'aria-label'?: string;
}

const AXIS_LABEL: Record<CoordAxis, string> = { lat: 'Latitude', lng: 'Longitude' };
const HEMI_PAIR: Record<CoordAxis, string> = { lat: 'N/S', lng: 'E/W' };

export default function CoordinateFieldPopup({
  axis,
  value,
  onChange,
  label,
  placeholder,
  className,
  disabled = false,
  id,
  'aria-label': ariaLabel,
}: CoordinateFieldPopupProps) {
  const [open, setOpen] = useState(false);

  // Tutup popup dengan Escape (aksesibilitas) — tanpa efek samping lain.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  const hasValue = Number.isFinite(value) && value !== 0;
  const triggerText = hasValue ? formatDmsFull(value, axis) : (placeholder ?? '— klik untuk isi —');

  // Trigger = tombol berisi teks DMS penuh (contoh "06° 30' 50\" S"). Bila
  // pemanggil memberi className (gaya worksheet asli, mis. garis titik-titik
  // ADW), className MENGGANTIKAN gaya bawaan agar tampilan lembar tidak rusak.
  const triggerClass = className
    ? `inline-flex items-center justify-center gap-1 focus:outline-none ${className}`
    : 'inline-flex min-w-[11rem] items-center justify-center gap-1 rounded border border-slate-300 bg-white px-2 py-1 font-mono text-xs font-bold text-blue-900 hover:border-sky-400 hover:bg-sky-50 focus:border-sky-500 focus:outline-none';

  return (
    <>
      <button
        type="button"
        id={id}
        disabled={disabled}
        onClick={(e) => {
          e.stopPropagation();
          setOpen(true);
        }}
        title={ariaLabel ?? `${AXIS_LABEL[axis]} — klik untuk buka input koordinat (Derajat/Menit/Detik + ${HEMI_PAIR[axis]})`}
        aria-label={ariaLabel ?? `${AXIS_LABEL[axis]} — buka popup input koordinat`}
        className={triggerClass}
      >
        {triggerText}
      </button>

      {open && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-label={`Input koordinat ${AXIS_LABEL[axis]}${label ? ` — ${label}` : ''}`}
          onClick={() => setOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2 border-b border-slate-200 pb-2">
              <div>
                <p className="text-sm font-black uppercase tracking-tight text-slate-950">
                  {AXIS_LABEL[axis]} — input koordinat
                </p>
                {label && <p className="text-[11px] text-slate-500">{label}</p>}
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Tutup popup koordinat"
                className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-3 flex justify-center">
              <CoordinateInput axis={axis} value={Number.isFinite(value) ? value : 0} onChange={onChange} />
            </div>

            <ul className="mt-3 space-y-1 text-[10px] leading-relaxed text-slate-500">
              <li>
                Kotak <b>Derajat (°)</b>, <b>Menit (&apos;)</b>, <b>Detik (&quot;)</b> + pilihan belahan{' '}
                <b>{HEMI_PAIR[axis]}</b> — belahan dipilih tombol, tidak diketik.
              </li>
              <li>
                Tombol <b>DMS / DM / DD</b> mengganti format input (DMS → derajat-menit → derajat
                desimal) — tersinkron antar seluruh field koordinat aplikasi.
              </li>
              <li>
                Pada template worksheet yang huruf N/S atau E/W-nya tercetak, belahan cukup{' '}
                <b>dilingkari</b> — tidak ditulis lagi pada kotak isian.
              </li>
              <li>
                Format lain dari soal (mis. desimal) dikonversi otomatis memakai logika tab{' '}
                <b>Hitung Dasar</b>.
              </li>
            </ul>

            <div className="mt-3 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-md bg-slate-800 px-3 py-1.5 text-xs font-bold text-white hover:bg-slate-700"
              >
                Selesai
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
