'use client';

/**
 * KARTU KONFIRMASI SEARCH OBJECT (profil IAMSAR) — muncul di KOLOM CHAT
 * setelah asisten selesai menganalisa soal kasus (pola kartu konfirmasi
 * profil AusSAR — CaseExtractionCard): usulan objek pencarian dari analisis
 * AI TIDAK langsung diterapkan ke worksheet. Operator memilih objek di kartu
 * ini (usulan AI / pilihan standar IAMSAR / ketik manual), lalu konfirmasi →
 * nilai diterapkan ke kunci bersama `id.searchObject` — kotak "Search object"
 * SEMUA worksheet terlampir ber-header (K-13 Datum, ADW, LW, L-1, L-4, L-7,
 * L-18, M-1, M-4) terisi serentak (mirror satu store) dan tetap editable.
 *
 * Props murni presentational — penerapan lewat onConfirm dari AIChatPanel
 * (bridge emitIamsarAiFieldUpdate, handler halaman yang SAMA dengan apply).
 */

import React, { useMemo, useState } from 'react';
import { Check, Search, SkipForward } from 'lucide-react';

/** Pilihan standar objek pencarian (istilah IAMSAR — kembali bahasa asli). */
export const IAMSAR_SEARCH_OBJECT_OPTIONS: ReadonlyArray<string> = [
  'Person in water (PIW)',
  'Life raft',
  'Skiff / boat',
  'Vessel — sinking / adrift',
  'Aircraft wreck / debris',
  'Debris / floating objects',
];

export interface IamsarSearchObjectCardProps {
  /** Usulan objek dari analisis AI ('' bila AI tidak mengusulkan). */
  proposal?: string;
  /** True saat proses penerapan berjalan (tombol terkunci). */
  busy?: boolean;
  /** Konfirmasi objek terpilih → diterapkan ke store form IAMSAR. */
  onConfirm: (value: string) => void;
  /** Lewati — objek diisi manual operator di worksheet. */
  onSkip?: () => void;
}

export default function IamsarSearchObjectCard({
  proposal,
  busy = false,
  onConfirm,
  onSkip,
}: IamsarSearchObjectCardProps) {
  const proposed = (proposal ?? '').trim();
  const matchOption = useMemo(
    () =>
      IAMSAR_SEARCH_OBJECT_OPTIONS.find(
        (option) => option.toLowerCase() === proposed.toLowerCase(),
      ) ?? null,
    [proposed],
  );
  // Pilihan awal: usulan AI bila cocok opsi standar; bila tidak, mode manual
  // terisi usulan (atau kosong bila AI tidak mengusulkan apa pun).
  const [selected, setSelected] = useState<string>(matchOption ?? 'custom');
  const [custom, setCustom] = useState<string>(matchOption ? '' : proposed);

  const chosen = selected === 'custom' ? custom.trim() : selected;
  const canConfirm = chosen.length > 0 && !busy;

  return (
    <div className="mt-2 w-full rounded-lg border border-emerald-300 bg-white/95 text-slate-900 shadow-xs">
      <div className="flex items-center gap-1.5 px-2.5 py-2 border-b border-emerald-100">
        <Search className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-bold truncate">Konfirmasi Search object</p>
          <p className="text-[10px] text-slate-500 leading-snug">
            Pilih objek pencarian hasil analisis kasus — diterapkan ke kotak
            &quot;Search object&quot; seluruh worksheet terlampir setelah Anda konfirmasi.
          </p>
        </div>
      </div>

      <div className="px-2.5 py-2 space-y-1.5">
        {proposed && (
          <p className="text-[10px] text-emerald-800 bg-emerald-50 border border-emerald-200 rounded px-1.5 py-1">
            Usulan AI: <span className="font-bold">{proposed}</span>
          </p>
        )}
        {IAMSAR_SEARCH_OBJECT_OPTIONS.map((option) => (
          <label
            key={option}
            className={`flex items-center gap-2 rounded border px-2 py-1.5 text-[11px] cursor-pointer transition-colors ${
              selected === option
                ? 'border-emerald-400 bg-emerald-50 text-emerald-900'
                : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
            }`}
          >
            <input
              type="radio"
              name="iamsar-search-object"
              value={option}
              checked={selected === option}
              onChange={() => setSelected(option)}
              className="accent-emerald-600 shrink-0"
            />
            <span className="font-semibold">{option}</span>
            {option === matchOption && proposed && (
              <span className="ml-auto text-[9px] font-bold text-emerald-700 bg-emerald-100 border border-emerald-200 rounded px-1 py-0.5">
                usulan AI
              </span>
            )}
          </label>
        ))}
        <label
          className={`flex items-center gap-2 rounded border px-2 py-1.5 text-[11px] cursor-pointer transition-colors ${
            selected === 'custom'
              ? 'border-emerald-400 bg-emerald-50 text-emerald-900'
              : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
          }`}
        >
          <input
            type="radio"
            name="iamsar-search-object"
            value="custom"
            checked={selected === 'custom'}
            onChange={() => setSelected('custom')}
            className="accent-emerald-600 shrink-0"
          />
          <input
            value={custom}
            onChange={(event) => {
              setCustom(event.target.value);
              setSelected('custom');
            }}
            placeholder="Lainnya — ketik objek, mis. B737-500 PK-TAL + 3 PIW"
            className="flex-1 min-w-0 text-[11px] border border-slate-300 rounded px-1.5 py-1 focus:outline-none focus:ring-1 focus:ring-emerald-500 bg-white"
          />
        </label>
      </div>

      <div className="px-2.5 pb-2.5 flex gap-1.5">
        <button
          type="button"
          disabled={!canConfirm}
          onClick={() => onConfirm(chosen)}
          className="flex-1 text-[11px] bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-300 text-white font-bold py-1.5 rounded-md flex items-center justify-center gap-1.5 shadow-sm transition-colors"
          title="Terapkan objek terpilih ke kotak Search object seluruh worksheet terlampir"
        >
          <Check className="h-3.5 w-3.5" /> Konfirmasi &amp; Terapkan Search object
        </button>
        {onSkip && (
          <button
            type="button"
            disabled={busy}
            onClick={onSkip}
            className="text-[11px] bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 font-bold py-1.5 px-2.5 rounded-md flex items-center gap-1 transition-colors"
            title="Lewati — isi Search object manual di worksheet"
          >
            <SkipForward className="h-3.5 w-3.5" /> Lewati
          </button>
        )}
      </div>
    </div>
  );
}
