/**
 * REGISTRY FORM ASLI AKTIF — rantai datum marine IAMSAR (R2-1) + Batch 1
 * (AWA K-10, ADW K-6/K-7, WC K-26; ASW pindah ke tab sendiri).
 *
 * R1 memetakan Datum worksheet (K-13/K-14). Batch R2-1 menambah 4 worksheet
 * lampiran K yang di-ATTACH oleh K-13 (ASW, TWC, LW, E). Batch 1 menambah
 * AWA, ADW, WC dan MENGIKAT seluruh engine + store terpusat (v2).
 *
 * Urutan IAMSAR_DATUM_CHAIN = urutan halaman ekspor paket gabungan
 * (355, 356, 361, 364, 368, 370, 373, 374).
 */
import type { IamsarFormField, IamsarFormDef, IamsarFormResolver } from './types';
import { IAMSAR_K13_FORM, resolveK13FieldValue } from './k13';
import { IAMSAR_ASW_FORM, resolveAswFieldValue } from './asw';
import { IAMSAR_TWC_FORM, resolveTwcFieldValue } from './twc';
import { IAMSAR_LW_FORM, resolveLwFieldValue } from './lw';
import { IAMSAR_TOTAL_E_FORM, resolveTotalEFieldValue } from './totalE';
import { IAMSAR_AWA_FORM, resolveAwaFieldValue } from './awa';
import { IAMSAR_WC_FORM, resolveWcFieldValue } from './wc';
import { IAMSAR_ADW_FORM, resolveAdwFieldValue } from './adw';
import { IAMSAR_L1_FORM } from './l1';
import {
  IAMSAR_L1_MAX_SHEETS,
  buildIamsarZtaSheetDef,
  iamsarZtaSheetFormId,
} from './l1Sheets';
import { IAMSAR_L4_FORM } from './l4';
import { IAMSAR_L7_FORM } from './l7';
import { IAMSAR_L18_FORM } from './l18';
import { IAMSAR_L23_FORM } from './l23';
import { IAMSAR_L28_FORM } from './l28';
import { IAMSAR_MPM_POINT_FORM } from './mpm';
import { IAMSAR_MPM_LINE_FORM } from './mpm';
import { IAMSAR_MPM_AREA_UNIFORM_FORM } from './mpm';
import { IAMSAR_MPM_AREA_GENERALIZED_FORM } from './mpm';
import { resolveMpmFieldValue } from './mpmResolvers';
import {
  resolveL1FieldValue,
  resolveL4FieldValue,
  resolveL7FieldValue,
  resolveL18FieldValue,
  resolveL28FieldValue,
} from './lResolvers';

export type { IamsarFormResolver } from './types';

export interface IamsarRegisteredForm {
  def: IamsarFormDef;
  resolve: IamsarFormResolver;
  /** Label pendek switcher UI (memuat penomoran cetak asli). */
  shortLabel: string;
  /** Nama berkas ekspor form tunggal. */
  exportFile: string;
}

export const IAMSAR_FORM_REGISTRY: Record<string, IamsarRegisteredForm> = {
  // CONTINUATION SHEET L-1 (addendum §1) — fasilitas ke-6 dst otomatis lembar
  // lanjutan (satu lembar = 5 kolom tercetak asli; maks 6 lembar = 30
  // fasilitas; Zta baris 14 GLOBAL semua lembar). Sheet 1 = 'iamsar-zta'.
  ...Object.fromEntries(
    Array.from({ length: IAMSAR_L1_MAX_SHEETS - 1 }, (_, i) => {
      const sheet = i + 2;
      return [
        iamsarZtaSheetFormId(sheet),
        {
          def: buildIamsarZtaSheetDef(sheet),
          resolve: resolveL1FieldValue,
          shortLabel: `Zta (L-1) · lbr ${sheet}`,
          exportFile: `iamsar-zta-l${sheet}-terisi.pdf`,
        } satisfies IamsarRegisteredForm,
      ];
    }),
  ) as Record<string, IamsarRegisteredForm>,
  'iamsar-k13-datum': {
    def: IAMSAR_K13_FORM,
    resolve: resolveK13FieldValue,
    shortLabel: 'Datum (K-13/K-14)',
    exportFile: 'iamsar-k13-k14-datum-terisi.pdf',
  },
  'iamsar-asw': {
    def: IAMSAR_ASW_FORM,
    resolve: resolveAswFieldValue,
    shortLabel: 'ASW (K-19)',
    exportFile: 'iamsar-asw-terisi.pdf',
  },
  'iamsar-twc': {
    def: IAMSAR_TWC_FORM,
    resolve: resolveTwcFieldValue,
    shortLabel: 'TWC (K-22)',
    exportFile: 'iamsar-twc-terisi.pdf',
  },
  'iamsar-wc': {
    def: IAMSAR_WC_FORM,
    resolve: resolveWcFieldValue,
    shortLabel: 'WC (K-26)',
    exportFile: 'iamsar-wc-terisi.pdf',
  },
  'iamsar-lw': {
    def: IAMSAR_LW_FORM,
    resolve: resolveLwFieldValue,
    shortLabel: 'LW (K-28)',
    exportFile: 'iamsar-lw-terisi.pdf',
  },
  'iamsar-total-e': {
    def: IAMSAR_TOTAL_E_FORM,
    resolve: resolveTotalEFieldValue,
    shortLabel: 'E (K-31/K-32)',
    exportFile: 'iamsar-total-e-terisi.pdf',
  },
  'iamsar-awa': {
    def: IAMSAR_AWA_FORM,
    resolve: resolveAwaFieldValue,
    shortLabel: 'AWA (K-10)',
    exportFile: 'iamsar-awa-terisi.pdf',
  },
  'iamsar-adw': {
    def: IAMSAR_ADW_FORM,
    resolve: resolveAdwFieldValue,
    shortLabel: 'ADW (K-6/K-7)',
    exportFile: 'iamsar-adw-terisi.pdf',
  },
  'iamsar-zta': {
    def: IAMSAR_L1_FORM,
    resolve: resolveL1FieldValue,
    shortLabel: 'Zta (L-1)',
    exportFile: 'iamsar-zta-terisi.pdf',
  },
  'iamsar-wdd': {
    def: IAMSAR_L4_FORM,
    resolve: resolveL4FieldValue,
    shortLabel: 'Datums Diverging (L-4)',
    exportFile: 'iamsar-wdd-terisi.pdf',
  },
  'iamsar-ea': {
    def: IAMSAR_L7_FORM,
    resolve: resolveL7FieldValue,
    shortLabel: 'Effort Allocation (L-7/L-8)',
    exportFile: 'iamsar-ea-terisi.pdf',
  },
  'iamsar-ea-gen': {
    def: IAMSAR_L18_FORM,
    resolve: resolveL18FieldValue,
    shortLabel: 'EA Generalized (L-18/L-19)',
    exportFile: 'iamsar-ea-gen-terisi.pdf',
  },
  'iamsar-sap': {
    def: IAMSAR_L23_FORM,
    resolve: () => '',
    shortLabel: 'Action Plan (L-23/L-24)',
    exportFile: 'iamsar-sap-l23-l24.pdf',
  },
  'iamsar-eval': {
    def: IAMSAR_L28_FORM,
    resolve: resolveL28FieldValue,
    shortLabel: 'Evaluation (L-28)',
    exportFile: 'iamsar-eval-terisi.pdf',
  },
  // Batch 6 — penyiapan peta awal App. M (M-1 titik, M-4 garis, M-7 area
  // uniform, M-8 area generalized tanpa isian).
  'iamsar-mpm-point': {
    def: IAMSAR_MPM_POINT_FORM,
    resolve: resolveMpmFieldValue,
    shortLabel: 'Initial Prob. Map — Point (M-1)',
    exportFile: 'iamsar-mpm-point-terisi.pdf',
  },
  'iamsar-mpm-line': {
    def: IAMSAR_MPM_LINE_FORM,
    resolve: resolveMpmFieldValue,
    shortLabel: 'Initial Prob. Map — Line (M-4)',
    exportFile: 'iamsar-mpm-line-terisi.pdf',
  },
  'iamsar-mpm-area-uniform': {
    def: IAMSAR_MPM_AREA_UNIFORM_FORM,
    resolve: resolveMpmFieldValue,
    shortLabel: 'Area Datum — Uniform Distribution (M-7)',
    exportFile: 'iamsar-mpm-area-uniform-terisi.pdf',
  },
  'iamsar-mpm-area-generalized': {
    def: IAMSAR_MPM_AREA_GENERALIZED_FORM,
    resolve: resolveMpmFieldValue,
    shortLabel: 'Area Datum — Generalized Distribution (M-8)',
    exportFile: 'iamsar-mpm-area-generalized.pdf',
  },
};

/**
 * Rantai datum marine — urutan halaman ekspor paket gabungan. ASW/AWA/ADW
 * punya tab sendiri (aturan satu form = satu tab) tetapi tetap bagian
 * rantai ekspor.
 */
export const IAMSAR_DATUM_CHAIN: readonly string[] = [
  'iamsar-k13-datum',
  'iamsar-asw',
  'iamsar-twc',
  'iamsar-wc',
  'iamsar-lw',
  'iamsar-total-e',
  'iamsar-awa',
  'iamsar-adw',
];

/**
 * Rantai perencanaan pencarian App. L (Batch 2) — urutan halaman ekspor
 * paket: 387, 390, 393, 394, 404, 405, 409, 410, 414.
 */
export const IAMSAR_PLANNING_CHAIN: readonly string[] = [
  'iamsar-zta',
  'iamsar-wdd',
  'iamsar-ea',
  'iamsar-ea-gen',
  'iamsar-sap',
  'iamsar-eval',
];

/**
 * Rantai penyiapan peta awal App. M (Batch 6) — urutan halaman ekspor
 * paket: 419, 422, 425, 426. Table M-1 (M-9), Table M-2 (M-10) dan Figure
 * M-13 (M-21) = data registry engine (mapPrepM / crossSectionsM21), bukan
 * form isian.
 */
export const IAMSAR_MAP_PREP_CHAIN: readonly string[] = [
  'iamsar-mpm-point',
  'iamsar-mpm-line',
  'iamsar-mpm-area-uniform',
  'iamsar-mpm-area-generalized',
];

/**
 * Switcher tab WS 1 (Datum) — ASW/AWA/ADW TIDAK duplikat di sini (masing-
 * mating punya tab sendiri; aturan "jangan menduplikasi halaman form yang
 * sama ke dua tab").
 */
export const IAMSAR_WS1_SWITCHER: readonly string[] = [
  'iamsar-k13-datum',
  'iamsar-twc',
  'iamsar-wc',
  'iamsar-lw',
  'iamsar-total-e',
];

export type { IamsarFormField, IamsarFormDef } from './types';
