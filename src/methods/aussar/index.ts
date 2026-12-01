/**
 * PROFIL AUSSAR (TAHAP 3) — perilaku aplikasi saat ini.
 * Semua logika spesifik sudah dipindah ke modul-modul di folder ini
 * (calculations, tables, landTables, datumWs1, aswTime, interceptCalculations,
 * dataBank, manualTables, reference) TANPA perubahan perilaku — dibekukan
 * oleh tests/baseline (bun run test:baseline) dan uji kontrak
 * (tests/methods/profileContract.test.ts).
 */
import type { SarProfile } from '../profile';
import * as calculations from './calculations';
import * as datumWs1 from './datumWs1';
import * as tables from './tables';
import * as landTables from './landTables';
import * as intercept from './interceptCalculations';
import { R2_BASE, MANUAL_DOCS, WORKSHEET_REFS } from './reference';
import * as appendixMN from './appendixMN';
import * as figureLookup from './figureLookup';

export { calculations, datumWs1, tables, landTables, intercept, appendixMN, figureLookup, R2_BASE, MANUAL_DOCS, WORKSHEET_REFS };

export const ausSarProfile: SarProfile = {
  id: 'aussar',
  label: 'AusSAR',
  edition: 'National SAR Manual (AMSA) — Appendix I/J/K + Panduan Basarnas',
  notPopulated: false,
  reference: {
    baseUrl: R2_BASE,
    docs: MANUAL_DOCS,
    worksheetRefs: WORKSHEET_REFS,
  },
  calculations: {
    computeWC: calculations.computeWC,
    computeLW: calculations.computeLW,
    computeSweepWidth: calculations.computeSweepWidth,
    computeWs1SearchArea: calculations.computeWs1SearchArea,
    getLeewayObjectById: calculations.getLeewayObjectById,
    mapNavAidToFixError: calculations.mapNavAidToFixError,
    computeDatumWs1: datumWs1.computeDatumWs1,
    computeW2Row: tables.computeW2Row,
    computeW8Row: tables.computeW8Row,
    lookupW2Wu: tables.lookupW2Wu,
    lookupW8Wu: tables.lookupW8Wu,
    lookupFw: tables.lookupFw,
    lookupFs: tables.lookupFs,
    computePOD: tables.computePOD,
    calculateIntercept: intercept.calculateIntercept,
  },
  // worksheets: dihubungkan ke komponen UI di TAHAP 4 (tab & pemisahan state) —
  // hingga saat itu UI tetap merender komponen langsung seperti sebelumnya.
  worksheets: [],
};
