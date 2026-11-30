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
 * PILIHAN STANDAR = TABEL SEARCH OBJECT IAMSAR MANUAL (permintaan operator):
 * baris objek Table N-4 (merchant vessel), N-5/N-6 (fasilitas udara), dan
 * N-9 (visual land search) — teks cetak manual, lihat
 * src/methods/iamsar/searchObjectCatalog.ts. Usulan AI yang tidak cocok
 * kategori tabel tetap dipertahankan sebagai mode "Lainnya".
 *
 * Props murni presentational — penerapan lewat onConfirm dari AIChatPanel
 * (bridge emitIamsarAiFieldUpdate, handler halaman yang SAMA dengan apply).
 */

import React, { useMemo, useState } from 'react';
import { Check, Search, SkipForward } from 'lucide-react';
import {
  IAMSAR_SEARCH_OBJECT_GROUPS,
  matchIamsarSearchObjectOption,
  type IamsarSearchObjectOption,
} from '@/methods/iamsar/searchObjectCatalog';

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
  // KATA KUNCI PENCARIAN (permintaan operator): kotak teks untuk MENYARING
  // daftar objek Tabel N-4/N-5/N-6/N-9 yang panjang — ketik "raft", "piw",
  // "vessel", dsb. → hanya baris yang cocok yang tampil. Isian bebas tetap
  // lewat mode "Lainnya".
  const [keyword, setKeyword] = useState('');
  const kw = keyword.trim().toLowerCase();
  // Usulan AI dicocokkan ke baris Tabel N-4/N-5/N-6/N-9 (exact + alias raft/
  // kapal/perahu + skor token); tanpa kecocokan meyakinkan → mode manual.
  const matchOption = useMemo<IamsarSearchObjectOption | null>(
    () => matchIamsarSearchObjectOption(proposed),
    [proposed],
  );
  const matchLabel = matchOption?.label ?? null;
  const visibleGroups = useMemo(
    () =>
      kw
        ? IAMSAR_SEARCH_OBJECT_GROUPS.map((group) => ({
            ...group,
            options: group.options.filter((option) => option.label.toLowerCase().includes(kw)),
          })).filter((group) => group.options.length > 0)
        : IAMSAR_SEARCH_OBJECT_GROUPS,
    [kw],
  );
  // Pilihan awal: usulan AI bila cocok baris tabel; bila tidak, mode manual
  // terisi usulan (atau kosong bila AI tidak mengusulkan apa pun).
  const [selected, setSelected] = useState<string>(matchLabel ?? 'custom');
  const [custom, setCustom] = useState<string>(matchLabel ? '' : proposed);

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
            {matchLabel && (
              <span className="ml-1">→ cocok kategori tabel <span className="font-bold">{matchOption?.table}</span></span>
            )}
          </p>
        )}
        <div className="relative">
          <Search className="pointer-events-none absolute left-2 top-1/2 h-3 w-3 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={keyword}
            onChange={(event) => setKeyword(event.target.value)}
            placeholder="Kata kunci pencarian — mis. raft, PIW, vessel, aircraft"
            className="w-full rounded border border-slate-300 bg-white pl-7 pr-2 py-1.5 text-[11px] focus:outline-none focus:ring-1 focus:ring-emerald-500"
            aria-label="Kata kunci pencarian objek"
          />
        </div>
        <div className="max-h-64 overflow-y-auto rounded border border-slate-200 bg-white">
          {visibleGroups.length === 0 && (
            <p className="px-2 py-2 text-[10px] text-slate-500">
              Tidak ada baris tabel yang cocok dengan kata kunci &quot;{keyword.trim()}&quot; — ketik objek langsung di kolom Lainnya di bawah.
            </p>
          )}
          {visibleGroups.map((group) => (
            <div key={group.table}>
              <p className="sticky top-0 z-10 bg-slate-50 border-y border-slate-200 px-2 py-1 text-[9px] font-bold uppercase tracking-wider text-slate-500 first:border-t-0">
                {group.title}
              </p>
              {group.options.map((option) => (
                <label
                  key={`${group.table}-${option.label}`}
                  className={`flex items-center gap-2 px-2 py-1.5 text-[11px] cursor-pointer transition-colors border-b border-slate-50 last:border-b-0 ${
                    selected === option.label
                      ? 'bg-emerald-50 text-emerald-900'
                      : 'bg-white hover:bg-slate-50 text-slate-700'
                  }`}
                >
                  <input
                    type="radio"
                    name="iamsar-search-object"
                    value={option.label}
                    checked={selected === option.label}
                    onChange={() => setSelected(option.label)}
                    className="accent-emerald-600 shrink-0"
                  />
                  <span className="font-semibold">{option.label}</span>
                  {option.label === matchLabel && proposed && (
                    <span className="ml-auto text-[9px] font-bold text-emerald-700 bg-emerald-100 border border-emerald-200 rounded px-1 py-0.5">
                      usulan AI
                    </span>
                  )}
                </label>
              ))}
            </div>
          ))}
        </div>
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
