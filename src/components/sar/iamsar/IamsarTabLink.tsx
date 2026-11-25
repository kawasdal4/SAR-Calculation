'use client';

/**
 * NAVIGASI ANTAR-WORKSHEET PROFIL IAMSAR — link "isi di worksheet X".
 *
 * Permintaan operator: pada worksheet IAMSAR, keterangan yang menuntut data
 * di worksheet LAIN (mis. "E belum tersedia — lengkapi Total probable error",
 * "Isi keputusan di panel Keputusan rantai worksheet EA", "gunakan konversi
 * pada tab Hitung Dasar") tidak boleh hanya teks — harus ada LINK yang
 * membawa operator ke worksheet yang harus diisi/ditetapkan.
 *
 * Mekanisme: event window `sar:iamsar-goto-tab` (pola sama dengan
 * `sar:open-ai-assistant`) — page.tsx memasang listener yang memanggil
 * setActiveTab. Dekopling penuh: komponen manapun (panel, peringatan,
 * worksheet) dapat memicu navigasi tanpa prop drilling dari page.tsx.
 *
 * TARGET DALAM-TAB (permintaan operator — link harus "bisa langsung diklik
 * dan di isi"): link dapat membawa `formId` (form rantai yang diaktifkan
 * lewat switcher IamsarFormChainTab) dan `panel` (anchor accordion yang
 * dibuka + di-scroll). Karena tab tujuan baru dimount SETELAH page.tsx
 * berganti tab, detail disimpan sementara (pending, TTL 10 dtk) dan
 * dikonsumsi IamsarFormChainTab saat mount — konsumen lain yang bukan
 * tujuan tidak menghapus pending (lihat consumePendingIamsarFocus).
 */

import type { ReactNode } from 'react';
import { ArrowRight } from 'lucide-react';

export const IAMSAR_GOTO_TAB_EVENT = 'sar:iamsar-goto-tab';

/** Detail navigasi: tab wajib; formId/panel/storeKey opsional (dalam-tab). */
export interface IamsarGotoDetail {
  tab: string;
  /** Form dalam rantai worksheet tujuan (diaktifkan lewat switcher rantai). */
  formId?: string;
  /** Anchor panel accordion di tab tujuan (mis. 'panel-decisions'). */
  panel?: string;
  /** Kunci store/form yang harus diisi — informasi target untuk konsumen. */
  storeKey?: string;
  /** Tanda waktu pembuatan (untuk TTL pending). */
  ts?: number;
}

const FOCUS_TTL_MS = 10000;
let pendingIamsarFocus: IamsarGotoDetail | null = null;

/**
 * Ambil permintaan fokus yang belum diproses. `chain` = rantai form milik
 * komponen pemanggil: pending dengan formId di luar rantai TIDAK diambil
 * (ditinggal untuk rantai tujuan). Pending kedaluwarsa (> TTL) dibuang.
 */
export function consumePendingIamsarFocus(chain?: readonly string[]): IamsarGotoDetail | null {
  const pending = pendingIamsarFocus;
  if (!pending) return null;
  if (Date.now() - (pending.ts ?? 0) > FOCUS_TTL_MS) {
    pendingIamsarFocus = null;
    return null;
  }
  if (chain && pending.formId && !chain.includes(pending.formId)) return null;
  pendingIamsarFocus = null;
  return pending;
}

/** Minta halaman berpindah ke tab profil IAMSAR (aman dipanggil dari mana pun). */
export function gotoIamsarTab(
  tab: string,
  opts?: { formId?: string; panel?: string; storeKey?: string },
): void {
  if (typeof window === 'undefined') return;
  const detail: IamsarGotoDetail = {
    tab,
    formId: opts?.formId,
    panel: opts?.panel,
    storeKey: opts?.storeKey,
    ts: Date.now(),
  };
  // Target dalam-tab disimpan untuk rantai tab tujuan (dimount belakangan).
  if (detail.formId || detail.panel) pendingIamsarFocus = detail;
  window.dispatchEvent(new CustomEvent(IAMSAR_GOTO_TAB_EVENT, { detail }));
}

export interface IamsarTabLinkProps {
  /** Nilai tab tujuan (mis. 'ws1', 'aero', 'ea', 'basic-calc', 'search-pattern'). */
  tab: string;
  /** Teks label link; default "Isi di worksheet X". */
  label?: ReactNode;
  /** Form rantai tujuan — switcher form di tab tujuan ikut dipindah. */
  formId?: string;
  /** Anchor panel accordion tujuan — dibuka + di-scroll setelah navigasi. */
  panel?: string;
  /** Kunci store/form yang harus diisi (informasi target). */
  storeKey?: string;
  title?: string;
  className?: string;
}

/** Label pendek tab tujuan (untuk link yang tidak memberi label eksplisit). */
export const IAMSAR_TAB_SHORT_LABEL: Record<string, string> = {
  awa: 'Worksheet AWA (K-10)',
  aero: 'Worksheet ADW (K-6/K-7)',
  asw: 'Worksheet ASW (K-19)',
  ws1: 'Worksheet Datum WS 1 (K-13/K-14)',
  ws2: 'Worksheet WS 2 (Sweep Width udara)',
  escort: 'Aircraft Intercept & Escort',
  land: 'Land Search (N-9/N-10)',
  zta: 'Worksheet Zta (L-1/L-2)',
  wdd: 'Worksheet Datums Diverging (L-4)',
  ea: 'Effort Allocation (L-7/L-8)',
  'ea-gen': 'EA Generalized (L-18/L-19)',
  sap: 'Search Action Plan (L-23)',
  eval: 'Search Evaluation (L-28)',
  mpm: 'Initial Probability Maps (App. M)',
  'search-pattern': 'Search Pattern & Plotting (§5.5)',
  'basic-calc': 'Hitung Dasar (konversi)',
  ups: 'UPS (lembar plotting)',
  'all-worksheets': 'Rangkuman Rantai',
};

export default function IamsarTabLink({
  tab,
  label,
  formId,
  panel,
  storeKey,
  title,
  className,
}: IamsarTabLinkProps) {
  const text = label ?? `Isi di ${IAMSAR_TAB_SHORT_LABEL[tab] ?? tab}`;
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        gotoIamsarTab(tab, { formId, panel, storeKey });
      }}
      title={title ?? `Buka ${IAMSAR_TAB_SHORT_LABEL[tab] ?? tab}`}
      className={`inline-flex items-center gap-1 font-semibold text-sky-700 underline decoration-sky-400 underline-offset-2 hover:text-sky-900 ${className ?? ''}`}
    >
      {text}
      <ArrowRight className="h-3 w-3" aria-hidden />
    </button>
  );
}
