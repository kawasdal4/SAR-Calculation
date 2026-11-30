/**
 * Test matriks media plot per worksheet IAMSAR (spesifikasi "Worksheet
 * yang Memerlukan Plotting Peta, Chart, UPS & MB" §B + MAP-16/17/18/19),
 * SATU KONTAINER (IamsarWorksheetMedia) dengan sub-tab kecil.
 *
 * PERMINTAAN OPERATOR (konsolidasi Peta dan UPS): SEMUA penempatan peta
 * (Peta Laut/Darat/ONC) dan UPS dipindah ke SATU tab `peta-ups`; tab UPS
 * lama dilebur ke tab tersebut. Tab worksheet lain hanya menyisakan MoBo:
 *  - peta-ups = Peta Laut (MAP-16) + Peta Darat + ONC (referensi udara)
 *    + UPS (lembar plotting vektor/posisi, incl. UPS Digital ADW).
 *  - AWA & Marine Datum = MoBo saja (peta & UPS-nya pindah ke peta-ups).
 *  - ASW = MoBo saja ("bukan plot peta geografis", §B ASW).
 *  - Worksheet domain darat/udara lain (ADW, land, EA, EA-gen, App. M,
 *    SAP, pola, eval) TIDAK lagi terdaftar — medianya tampil di peta-ups.
 *  - Semua key matriks = tab bar IAMSAR yang valid.
 */
import { describe, expect, test } from 'bun:test';
import { WORKSHEET_MEDIA } from '../../src/components/sar/iamsar/IamsarWorksheetMedia';

/** Semua trigger bar tab IAMSAR (page.tsx grup Komando/Udara/Laut/Darat/App. L/M). */
const IAMSAR_TABS = [
  'all-worksheets', 'search-pattern', 'briefing-debrief', 'generator', 'peta-ups',
  'awa', 'aero', 'escort', 'asw', 'ws2', 'ws1', 'land',
  'zta', 'wdd', 'ea', 'ea-gen', 'sap', 'eval', 'mpm',
] as const;

describe('IAMSAR matriks media plot (IamsarWorksheetMedia — satu kontainer)', () => {
  test('Tab peta-ups: Peta Laut + Peta Darat + ONC + UPS (konsolidasi MAP-16/17/18/19)', () => {
    expect(WORKSHEET_MEDIA['peta-ups']?.media).toEqual(['laut', 'darat', 'onc', 'ups']);
  });

  test('AWA & Marine Datum: MoBo saja — peta & UPS pindah ke tab peta-ups', () => {
    expect(WORKSHEET_MEDIA.awa?.media).toEqual(['mobo']);
    expect(WORKSHEET_MEDIA.ws1?.media).toEqual(['mobo']);
  });

  test('ASW: MoBo saja — bukan plot peta geografis (§B ASW)', () => {
    expect(WORKSHEET_MEDIA.asw?.media).toEqual(['mobo']);
  });

  test('Worksheet domain darat/udara tidak lagi memuat peta sendiri (konsolidasi ke peta-ups)', () => {
    for (const t of ['aero', 'land', 'ea', 'ea-gen', 'mpm', 'sap', 'search-pattern', 'eval'] as const) {
      expect(WORKSHEET_MEDIA[t]).toBeUndefined();
    }
  });

  test('Tab UPS lama tidak terdaftar lagi (dilebur ke peta-ups)', () => {
    expect(WORKSHEET_MEDIA.ups).toBeUndefined();
  });

  test('Semua key matriks adalah tab IAMSAR valid (tanpa typo/hantu)', () => {
    for (const key of Object.keys(WORKSHEET_MEDIA)) {
      expect(IAMSAR_TABS).toContain(key);
    }
  });

  test('Setiap entri punya alasan berbasis spesifikasi (tidak kosong)', () => {
    for (const spec of Object.values(WORKSHEET_MEDIA)) {
      expect(spec.alasan.length).toBeGreaterThan(40);
    }
  });
});
