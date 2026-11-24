/**
 * Test matriks media plot per worksheet IAMSAR (spesifikasi "Worksheet
 * yang Memerlukan Plotting Peta, Chart, UPS & MB" §B + MAP-16/17/18/19),
 * SATU KONTAINER (IamsarWorksheetMedia) dengan sub-tab kecil:
 *  - AWA & Marine Datum = MoBo (papan manuver) + UPS — vektor/posisi,
 *    tanpa peta geografis (MAP-05/19).
 *  - ASW = MoBo saja ("bukan plot peta geografis", §B ASW).
 *  - Worksheet darat/udara (ADW, land, EA, EA-gen, App. M, SAP, pola,
 *    eval) = Peta Laut (MAP-16) + Peta Darat (utama LKP darat) + ONC
 *    (referensi udara, BERSAMA — tidak menggantikan Peta Darat).
 *  - Tab tanpa media (Zta/WDD numerik; WS2; tab alat) TIDAK terdaftar.
 *  - Semua key matriks = tab bar IAMSAR yang valid.
 */
import { describe, expect, test } from 'bun:test';
import { WORKSHEET_MEDIA } from '../../src/components/sar/iamsar/IamsarWorksheetMedia';

/** Semua trigger bar tab IAMSAR (page.tsx grup Komando/Udara/Laut/Darat/App. L/M). */
const IAMSAR_TABS = [
  'all-worksheets', 'search-pattern', 'briefing-debrief', 'generator', 'ups',
  'awa', 'aero', 'escort', 'asw', 'ws2', 'ws1', 'land',
  'zta', 'wdd', 'ea', 'ea-gen', 'sap', 'eval', 'mpm',
] as const;

describe('IAMSAR matriks media plot (IamsarWorksheetMedia — satu kontainer)', () => {
  test('AWA & Marine Datum: MoBo + UPS — tanpa peta geografis (MAP-05/19)', () => {
    expect(WORKSHEET_MEDIA.awa?.media).toEqual(['mobo', 'ups']);
    expect(WORKSHEET_MEDIA.ws1?.media).toEqual(['mobo', 'ups']);
  });

  test('ASW: MoBo saja — bukan plot peta geografis (§B ASW)', () => {
    expect(WORKSHEET_MEDIA.asw?.media).toEqual(['mobo']);
  });

  test('Worksheet domain darat/udara: Peta Laut + Peta Darat + ONC bersama (MAP-16/17/18)', () => {
    const daratTabs = ['aero', 'land', 'ea', 'ea-gen', 'mpm', 'sap', 'search-pattern', 'eval'] as const;
    for (const t of daratTabs) {
      expect(WORKSHEET_MEDIA[t]?.media).toContain('laut');
      expect(WORKSHEET_MEDIA[t]?.media).toContain('darat');
      expect(WORKSHEET_MEDIA[t]?.media).toContain('onc');
    }
  });

  test('Tab tanpa media per spesifikasi tidak terdaftar (Zta/WDD/WS2/UPS-tab/alat)', () => {
    for (const t of ['zta', 'wdd', 'ws2', 'ups', 'all-worksheets', 'briefing-debrief', 'generator'] as const) {
      expect(WORKSHEET_MEDIA[t]).toBeUndefined();
    }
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
