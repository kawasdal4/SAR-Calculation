/**
 * 6B — DASAR GENERIK BERSAMA: label provenance & badge stale (hanya IAMSAR).
 *
 * Sumber aturan (VERIFIED):
 *  - docs/IAMSAR_INVENTORY.md §9 sub-tahap 6B: "Dasar generik bersama:
 *    provenance label edisi pada keluaran/ekspor + badge stale UI (hanya
 *    IAMSAR)."
 *  - docs/PROGRESS.md (keputusan TAHAP 3/6): "Perubahan hulu → hilir
 *    'stale' + recalculation; hasil disahkan = snapshot."
 *  - Profil: logika spesifik manual di <profil>/, utilitas generik di
 *    src/lib/sar/ (src/methods/profile.ts) — modul ini utilitas generik
 *    dengan gerbang profil (hanya iamsar).
 *
 * Komponen React-nya ada di src/components/sar/ProvenanceBadges.tsx; modul
 * ini sengaja bebas React agar bisa diuji dengan bun test.
 */

import type { ProfileId } from '@/methods/profile';

/** Edisi resmi yang menyertai semua keluaran IAMSAR. */
export const IAMSAR_EDITION_LABEL = 'IAMSAR Manual 2022 (Vol I–III)';

export type ProvenanceStatus = 'VERIFIED' | 'APPROX' | 'DERIVED';

export interface ProvenanceMeta {
  /** Teks pendek pada badge. */
  label: string;
  /** Kelas warna (idiom ScenarioGeneratorPanel: emerald/amber). */
  className: string;
  /** Tooltip penjelasan provenance. */
  tooltip: string;
}

const PROVENANCE_META: Record<ProvenanceStatus, ProvenanceMeta> = {
  VERIFIED: {
    label: 'VERIFIED',
    className: 'bg-emerald-100 text-emerald-800 border-emerald-300',
    tooltip: 'Nilai/transkripsi terverifikasi terhadap teks tercetak IAMSAR 2022.',
  },
  APPROX: {
    label: 'APPROX',
    className: 'bg-amber-100 text-amber-800 border-amber-300',
    tooltip:
      'Nilai hasil pembacaan graf/analisis piksel (pendekatan) — tercantum di label IAMSAR sebagai APPROX.',
  },
  DERIVED: {
    label: 'DERIVED',
    className: 'bg-sky-100 text-sky-800 border-sky-300',
    tooltip: 'Hasil perhitungan engine dari input terverifikasi (bukan transkripsi langsung).',
  },
};

export function provenanceBadgeMeta(status: ProvenanceStatus): ProvenanceMeta {
  return PROVENANCE_META[status];
}

export type StaleState = 'fresh' | 'stale' | 'snapshot';

export interface StaleMeta {
  label: string;
  className: string;
  tooltip: string;
}

/**
 * Meta badge stale. `fresh` → null: badge tidak ditampilkan (worksheet
 * bersih). Aturan: perubahan hulu → hilir STALE (wajib hitung ulang);
 * hasil disahkan = snapshot yang dibekukan.
 */
export function staleBadgeMeta(state: StaleState): StaleMeta | null {
  if (state === 'fresh') return null;
  if (state === 'stale') {
    return {
      label: 'STALE — hitung ulang',
      className: 'bg-red-100 text-red-800 border-red-300',
      tooltip:
        'Input hulu berubah setelah hasil ini dibuat — hasil tidak lagi konsisten; wajib perhitungan ulang sebelum disahkan.',
    };
  }
  return {
    label: 'Snapshot disahkan',
    className: 'bg-emerald-100 text-emerald-800 border-emerald-300',
    tooltip:
      'Hasil yang disahkan tersimpan sebagai snapshot — tidak dihitung ulang otomatis; perubahan hulu memicu status STALE, bukan mutasi nilai.',
  };
}

/**
 * Gerbang "hanya IAMSAR": badge provenance/stale hanya tampil pada profil
 * iamsar. Profil aussar dibekukan tests/baseline — tidak disentuh.
 */
export function showIamsarProvenance(profile: ProfileId): boolean {
  return profile === 'iamsar';
}

/** Label provenance siap-tempel untuk keluaran/ekspor IAMSAR. */
export function iamsarProvenanceLine(source: string): string {
  return `${source} — Sumber: ${IAMSAR_EDITION_LABEL}`;
}
