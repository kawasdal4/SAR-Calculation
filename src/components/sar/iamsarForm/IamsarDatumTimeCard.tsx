'use client';

/**
 * KARTU PILIHAN DATUM TIME (profil IAMSAR) — muncul di KOLOM CHAT setelah
 * asisten selesai menganalisa soal kasus (pola kartu konfirmasi Search
 * object / profil AusSAR): kotak "Date/time" worksheet lampiran L (L-1/L-4/
 * L-7 — tanggal-jam DATUM) diisi dari analisis AI, dan operator diberi
 * PILIHAN nilai Datum time sebelum diterapkan:
 *  1. Usulan analisis AI (Datum Time ASW dari ekstraksi soal);
 *  2. Waktu distress + interval drift (hasil hitung worksheet);
 *  3. Ketik manual.
 * Nilai terpilih diformat BASARNAS "MMDD.HHMM Z" (tanggal + jam UTC) dan
 * ditulis ke kunci bersama `id.dateTime` — ketiga kotak Date/time worksheet
 * terlampir terisi serentak (mirror satu store) dan tetap editable.
 *
 * Props murni presentational — penerapan lewat onConfirm dari AIChatPanel
 * (bridge emitIamsarAiFieldUpdate, handler halaman yang SAMA dengan apply).
 */

import React, { useMemo, useState } from 'react';
import { Check, Clock, SkipForward } from 'lucide-react';

export interface IamsarDatumTimeCardProps {
  /** Usulan Datum time dari analisis AI (format Basarnas "MMDD.HHMM Z"; '' bila AI tidak mengusulkan). */
  proposal?: string;
  /** Kandidat hitung: waktu distress + interval drift ('' bila tidak bisa dihitung). */
  distressPlus?: string | null;
  /** True saat proses penerapan berjalan (tombol terkunci). */
  busy?: boolean;
  /** Konfirmasi Datum time terpilih → diterapkan ke kunci bersama id.dateTime. */
  onConfirm: (value: string) => void;
  /** Lewati — Date/time diisi manual operator di worksheet. */
  onSkip?: () => void;
}

export default function IamsarDatumTimeCard({
  proposal,
  distressPlus,
  busy = false,
  onConfirm,
  onSkip,
}: IamsarDatumTimeCardProps) {
  const proposed = (proposal ?? '').trim();
  const computed = (distressPlus ?? '').trim();
  const candidates = useMemo(
    () =>
      [
        { value: proposed, label: 'Usulan analisis AI', badge: proposed ? 'usulan AI' : '' },
        { value: computed, label: 'Waktu distress + interval drift', badge: computed ? 'hasil hitung' : '' },
      ].filter((c) => c.value !== ''),
    [proposed, computed],
  );
  // Pilihan awal: usulan AI bila ada; bila tidak, kandidat hitung; bila
  // keduanya kosong, mode manual.
  const [selected, setSelected] = useState<string>(candidates[0]?.value ?? 'custom');
  const [custom, setCustom] = useState<string>('');

  const chosen = selected === 'custom' ? custom.trim() : selected;
  const canConfirm = chosen.length > 0 && !busy;

  return (
    <div className="mt-2 w-full rounded-lg border border-sky-300 bg-white/95 text-slate-900 shadow-xs">
      <div className="flex items-center gap-1.5 px-2.5 py-2 border-b border-sky-100">
        <Clock className="h-3.5 w-3.5 text-sky-600 shrink-0" />
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-bold truncate">Pilihan Datum time (Date/time)</p>
          <p className="text-[10px] text-slate-500 leading-snug">
            Pilih tanggal-jam DATUM hasil analisis kasus — diterapkan ke kotak
            &quot;Date/time&quot; worksheet L-1/L-4/L-7 (format Basarnas
            MMDD.HHMM Z) setelah Anda konfirmasi.
          </p>
        </div>
      </div>

      <div className="px-2.5 py-2 space-y-1.5">
        {candidates.map((candidate) => (
          <label
            key={candidate.value}
            className={`flex items-center gap-2 rounded border px-2 py-1.5 text-[11px] cursor-pointer transition-colors ${
              selected === candidate.value
                ? 'border-sky-400 bg-sky-50 text-sky-900'
                : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
            }`}
          >
            <input
              type="radio"
              name="iamsar-datum-time"
              value={candidate.value}
              checked={selected === candidate.value}
              onChange={() => setSelected(candidate.value)}
              className="accent-sky-600 shrink-0"
            />
            <span className="min-w-0 flex-1">
              <span className="font-semibold block">{candidate.value}</span>
              <span className="text-[9px] text-slate-500">{candidate.label}</span>
            </span>
            {candidate.badge && (
              <span className="text-[9px] font-bold text-sky-700 bg-sky-100 border border-sky-200 rounded px-1 py-0.5 shrink-0">
                {candidate.badge}
              </span>
            )}
          </label>
        ))}
        <label
          className={`flex items-center gap-2 rounded border px-2 py-1.5 text-[11px] cursor-pointer transition-colors ${
            selected === 'custom'
              ? 'border-sky-400 bg-sky-50 text-sky-900'
              : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
          }`}
        >
          <input
            type="radio"
            name="iamsar-datum-time"
            value="custom"
            checked={selected === 'custom'}
            onChange={() => setSelected('custom')}
            className="accent-sky-600 shrink-0"
          />
          <input
            value={custom}
            onChange={(event) => {
              setCustom(event.target.value);
              setSelected('custom');
            }}
            placeholder="Isi manual, mis. 18 November 2026 14.00 UTC"
            className="flex-1 min-w-0 text-[11px] border border-slate-300 rounded px-1.5 py-1 focus:outline-none focus:ring-1 focus:ring-sky-500 bg-white"
          />
        </label>
      </div>

      <div className="px-2.5 pb-2.5 flex gap-1.5">
        <button
          type="button"
          disabled={!canConfirm}
          onClick={() => onConfirm(chosen)}
          className="flex-1 text-[11px] bg-sky-600 hover:bg-sky-500 disabled:bg-slate-300 text-white font-bold py-1.5 rounded-md flex items-center justify-center gap-1.5 shadow-sm transition-colors"
          title="Terapkan Datum time terpilih ke kotak Date/time worksheet L-1/L-4/L-7"
        >
          <Check className="h-3.5 w-3.5" /> Konfirmasi &amp; Terapkan Datum time
        </button>
        {onSkip && (
          <button
            type="button"
            disabled={busy}
            onClick={onSkip}
            className="text-[11px] bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 font-bold py-1.5 px-2.5 rounded-md flex items-center gap-1 transition-colors"
            title="Lewati — isi Date/time manual di worksheet"
          >
            <SkipForward className="h-3.5 w-3.5" /> Lewati
          </button>
        )}
      </div>
    </div>
  );
}
