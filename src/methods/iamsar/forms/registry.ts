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
