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
 */

import type { ReactNode } from 'react';
import { ArrowRight } from 'lucide-react';

export const IAMSAR_GOTO_TAB_EVENT = 'sar:iamsar-goto-tab';

/** Minta halaman berpindah ke tab profil IAMSAR (aman dipanggil dari mana pun). */
export function gotoIamsarTab(tab: string): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(IAMSAR_GOTO_TAB_EVENT, { detail: { tab } }));
}

export interface IamsarTabLinkProps {
  /** Nilai tab tujuan (mis. 'ws1', 'aero', 'ea', 'basic-calc', 'search-pattern'). */
  tab: string;
  /** Teks label link; default "Isi di worksheet X". */
  label?: ReactNode;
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
  land: 'Pencarian Darat',
  zta: 'Worksheet Zta (L-1/L-2)',
  wdd: 'Worksheet Datums Diverging (L-4)',
  ea: 'Effort Allocation (L-7/L-8)',
  'ea-gen': 'EA Generalized (L-18/L-19)',
  sap: 'Search Action Plan (L-23)',
  eval: 'Search Evaluation (L-28)',
  mpm: 'Peta Awal (App. M)',
  'search-pattern': 'Pola & Plotting (§5.5)',
  'basic-calc': 'Hitung Dasar (konversi)',
  ups: 'UPS (lembar plotting)',
  'all-worksheets': 'Rangkuman Rantai',
};

export default function IamsarTabLink({ tab, label, title, className }: IamsarTabLinkProps) {
  const text = label ?? `Isi di ${IAMSAR_TAB_SHORT_LABEL[tab] ?? tab}`;
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        gotoIamsarTab(tab);
      }}
      title={title ?? `Buka ${IAMSAR_TAB_SHORT_LABEL[tab] ?? tab}`}
      className={`inline-flex items-center gap-1 font-semibold text-sky-700 underline decoration-sky-400 underline-offset-2 hover:text-sky-900 ${className ?? ''}`}
    >
      {text}
      <ArrowRight className="h-3 w-3" aria-hidden />
    </button>
  );
}
