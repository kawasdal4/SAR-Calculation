/**
 * REGISTRY WORKSHEET ASLI AKTIF AusSAR — per form: def + resolver + label
 * switcher + nama berkas ekspor. Kontrak identik dengan registry IAMSAR
 * (Record id → registered form) tetapi seluruh nilai berasal dari adapter
 * snapshot AusSAR (ws1Source dkk.), TANPA menyentuh store/engine IAMSAR.
 */
import type { AusSarFormDef, AusSarFormResolver } from './types';
import { AUSSAR_WS1_FORM, resolveAusSarFieldValue } from './ws1';
import { AUSSAR_WS2_FORM } from './ws2';
import { AUSSAR_WS3_FORM } from './ws3';
import { AUSSAR_WS8_FORM } from './ws8';
import { AUSSAR_ASW_FORM } from './asw';
import { AUSSAR_AWA_FORM } from './awa';
import { AUSSAR_ADW_FORM } from './adw';

export interface AusSarRegisteredForm {
  def: AusSarFormDef;
  resolve: AusSarFormResolver;
  /** Label pendek switcher UI (memuat penomoran cetak asli). */
  shortLabel: string;
  /** Nama berkas ekspor form tunggal. */
  exportFile: string;
}

export const AUSSAR_FORM_REGISTRY: Record<string, AusSarRegisteredForm> = {
  'aussar-ws1-maritime-planning': {
    def: AUSSAR_WS1_FORM,
    resolve: resolveAusSarFieldValue,
    shortLabel: 'WS1 Maritime Planning (K-2)',
    exportFile: 'aussar-ws1-k2-terisi.pdf',
  },
  'aussar-ws2-maritime': {
    def: AUSSAR_WS2_FORM,
    resolve: resolveAusSarFieldValue,
    shortLabel: 'WS2 Maritime (K-3)',
    exportFile: 'aussar-ws2-k3-terisi.pdf',
  },
  'aussar-ws3-land': {
    def: AUSSAR_WS3_FORM,
    resolve: resolveAusSarFieldValue,
    shortLabel: 'WS3 Land (K-4)',
    exportFile: 'aussar-ws3-k4-terisi.pdf',
  },
  'aussar-asw-k19': {
    def: AUSSAR_ASW_FORM,
    resolve: resolveAusSarFieldValue,
    shortLabel: 'ASW (K-19)',
    exportFile: 'aussar-asw-k19-terisi.pdf',
  },
  'aussar-awa-k10': {
    def: AUSSAR_AWA_FORM,
    resolve: resolveAusSarFieldValue,
    shortLabel: 'AWA (K-10)',
    exportFile: 'aussar-awa-k10-terisi.pdf',
  },
  'aussar-adw-k6': {
    def: AUSSAR_ADW_FORM,
    resolve: resolveAusSarFieldValue,
    shortLabel: 'ADW (K-6 A/B)',
    exportFile: 'aussar-adw-k6-terisi.pdf',
  },
  'aussar-ws8-vessel': {
    def: AUSSAR_WS8_FORM,
    resolve: resolveAusSarFieldValue,
    shortLabel: 'WS8 Kapal (K-9)',
    exportFile: 'aussar-ws8-k9-terisi.pdf',
  },
};

/** Form aktif untuk satu tab worksheet app (mis. tab 'ws1' → K-2). */
export const AUSSAR_TAB_FORM: Record<string, string> = {
  ws1: 'aussar-ws1-maritime-planning',
  ws2: 'aussar-ws2-maritime',
  ws3: 'aussar-ws3-land',
  ws8: 'aussar-ws8-vessel',
  asw: 'aussar-asw-k19',
  awa: 'aussar-awa-k10',
  aero: 'aussar-adw-k6',
};

export type { AusSarFormDef, AusSarFormField, AusSarFormResolver } from './types';
