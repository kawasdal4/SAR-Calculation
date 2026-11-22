/**
 * Test matriks media plot per worksheet IAMSAR (spesifikasi "Worksheet
 * yang Memerlukan Plotting Peta, Chart, UPS & MB" §B + MAP-16/17/18):
 *  - AWA & Marine Datum = UPS saja (vektor/posisi, bukan peta geografis).
 *  - Worksheet darat (ADW, land, EA, EA-gen, App. M, SAP, pola, eval) =
 *    Peta Darat (utama LKP darat) + ONC (referensi udara, BERSAMA —
 *    tidak menggantikan Peta Darat).
 *  - Tab tanpa media (Zta/WDD numerik; ASW/WS2 vektor MB) TIDAK terdaftar.
 *  - Semua key matriks = tab bar IAMSAR yang valid.
 */
import { describe, expect, test } from 'bun:test';
import { WORKSHEET_MEDIA } from '../../src/components/sar/iamsar/IamsarWorksheetMedia';

/** Semua trigger bar tab IAMSAR (page.tsx grup Komando/Udara/Laut/Darat/App. L/M). */
const IAMSAR_TABS = [
  'all-worksheets', 'search-pattern', 'briefing-debrief', 'generator', 'ups',
  'awa', 'aero', 'asw', 'ws2', 'ws1', 'land',
  'zta', 'wdd', 'ea', 'ea-gen', 'sap', 'eval', 'mpm',
] as const;

describe('IAMSAR matriks media plot (IamsarWorksheetMedia)', () => {
  test('AWA & Marine Datum: UPS saja — tanpa peta geografis (MAP-05/19)', () => {
    expect(WORKSHEET_MEDIA.awa?.media).toEqual(['ups']);
    expect(WORKSHEET_MEDIA.ws1?.media).toEqual(['ups']);
  });

  test('Worksheet domain darat: Peta Darat + ONC bersama (MAP-17/18)', () => {
    const daratTabs = ['aero', 'land', 'ea', 'ea-gen', 'mpm', 'sap', 'search-pattern', 'eval'] as const;
    for (const t of daratTabs) {
      expect(WORKSHEET_MEDIA[t]?.media).toContain('darat');
      expect(WORKSHEET_MEDIA[t]?.media).toContain('onc');
    }
  });

  test('Tab tanpa media per spesifikasi tidak terdaftar (Zta/WDD/ASW/WS2/UPS-tab)', () => {
    for (const t of ['zta', 'wdd', 'asw', 'ws2', 'ups', 'all-worksheets', 'briefing-debrief', 'generator'] as const) {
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
