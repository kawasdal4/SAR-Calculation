/**
 * REGISTRY FORM ASLI AKTIF — rantai datum marine IAMSAR (batch R2-1).
 *
 * R1 memetakan Datum worksheet (K-13/K-14). Batch R2-1 menambah 4 worksheet
 * lampiran K yang di-ATTACH oleh K-13 (ASW, TWC, LW, E) — semuanya dari
 * halaman asli dengan pipeline kalibrasi yang sama (scripts/r2cal_*.py;
 * alat terevalidasi 27/27 terhadap registry K-13 teruji).
 *
 * Urutan IAMSAR_DATUM_CHAIN = urutan rantai hitung datum + urutan halaman
 * ekspor paket gabungan (355, 356, 361, 364, 370, 373, 374).
 */
import type { IamsarWs1Inputs } from '@/lib/sar/iamsarWs1State';
import type { MarineDatumResult } from '@/methods/iamsar/datum';
import type { IamsarFormField, IamsarFormDef } from './types';
import { IAMSAR_K13_FORM, resolveK13FieldValue } from './k13';
import { IAMSAR_ASW_FORM, resolveAswFieldValue } from './asw';
import { IAMSAR_TWC_FORM, resolveTwcFieldValue } from './twc';
import { IAMSAR_LW_FORM, resolveLwFieldValue } from './lw';
import { IAMSAR_TOTAL_E_FORM, resolveTotalEFieldValue } from './totalE';

/** Resolver nilai overlay per form — fungsi murni, layar = ekspor. */
export type IamsarFormResolver = (
  field: IamsarFormField,
  inputs: IamsarWs1Inputs,
  result: MarineDatumResult | null,
) => string;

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
};

/** Rantai datum marine — urutan switcher UI & ekspor paket gabungan. */
export const IAMSAR_DATUM_CHAIN: readonly string[] = [
  'iamsar-k13-datum',
  'iamsar-asw',
  'iamsar-twc',
  'iamsar-lw',
  'iamsar-total-e',
];
