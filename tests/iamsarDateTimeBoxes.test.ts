/**
 * UJI KOTAK TANGGAL/JAM WORKSHEET ADW & DATUM K-13 (permintaan operator):
 *  1. Layout template ASLI: pasangan "Date/time ______ Z ______" — kotak
 *     PERTAMA (diikuti huruf Z tercetak) = JAM HHMM, kotak KEDUA = TANGGAL
 *     format Basarnas MMDD ("27 Maret" → "0327"). Sebelumnya aplikasi
 *     menukar tanggal dan jam (tanggal di kotak Z) — kini dikunci uji.
 *  2. Datum K-13 A.2 (Position Date/time) & B.1 (Commence search date/time)
 *     SUDAH dipetakan dengan layout yang sama + storeKey datum.*.
 *  3. Lingkaran belahan N/S–E/W sesuai koordinat: nilai desimal bertanda
 *     dari ekstraksi AI (S/W negatif) → lingkaran S/E tergambar.
 * Jalankan: bun test tests/iamsarDateTimeBoxes.test.ts
 */
import { describe, expect, test } from 'bun:test';
import { IAMSAR_ADW_FORM, resolveAdwFieldValue } from '../src/methods/iamsar/forms/adw';
import { IAMSAR_K13_FORM } from '../src/methods/iamsar/forms/k13';
import { computeOverlayItems, formatCoordDisplay } from '../src/methods/iamsar/forms/overlay';
import { formatBasarnasDateMmdd } from '../src/methods/aussar/aswTime';
import { sanitizeIamsarAdwDateTime, sanitizeIamsarCoordinates } from '../src/lib/sar/iamsarAiBridge';
import type { IamsarFormStore } from '../src/lib/sar/iamsarFormState';

const emptyResults = { datum: null } as never;

function fieldById(form: typeof IAMSAR_ADW_FORM | typeof IAMSAR_K13_FORM, id: string) {
  const f = form.fields.find((x) => x.id === id);
  expect(f, `field ${id} harus ada di registry`).toBeDefined();
  return f!;
}

describe('Layout pasangan Date/time ADW (kotak Z = JAM, kotak kedua = TANGGAL)', () => {
  const PAIRS: Array<{ timeId: string; dateId: string; y: number; timeX: [number, number]; dateX: [number, number] }> = [
    { timeId: 'A.1-time', dateId: 'A.1-date', y: 636.39, timeX: [340.87, 410.87], dateX: [450.87, 520.87] },
    { timeId: 'B.13-time', dateId: 'B.13-date', y: 184.39, timeX: [340.87, 410.87], dateX: [450.87, 520.87] },
    { timeId: 'C.2-time', dateId: 'C.2-date', y: 682.48, timeX: [369.21, 439.21], dateX: [479.21, 549.21] },
    { timeId: 'C.11-time', dateId: 'C.11-date', y: 404.98, timeX: [369.21, 439.21], dateX: [479.21, 549.21] },
  ];
  for (const p of PAIRS) {
    test(`${p.timeId} di kotak PERTAMA (dengan Z) & ${p.dateId} di kotak KEDUA`, () => {
      const t = fieldById(IAMSAR_ADW_FORM, p.timeId);
      const d = fieldById(IAMSAR_ADW_FORM, p.dateId);
      expect(t.line.x0).toBe(p.timeX[0]);
      expect(t.line.x1).toBe(p.timeX[1]);
      expect(t.line.y).toBe(p.y);
      expect(d.line.x0).toBe(p.dateX[0]);
      expect(d.line.x1).toBe(p.dateX[1]);
      expect(d.line.y).toBe(p.y);
      // Jam selalu LEBIH KIRI dari tanggal (kotak jam = kotak sebelum Z).
      expect(t.line.x1).toBeLessThan(d.line.x0);
    });
  }
});

describe('Datum K-13 A.2 & B.1 — Position/Commence search Date/time terpetakan', () => {
  test('A.2 time/date: jam kotak pertama (Z), tanggal MMDD kotak kedua', () => {
    const t = fieldById(IAMSAR_K13_FORM, 'A.2-time');
    const d = fieldById(IAMSAR_K13_FORM, 'A.2-date');
    expect(t.kind === 'unbound' ? '' : t.storeKey).toBe('datum.A.2-time');
    expect(d.kind === 'unbound' ? '' : d.storeKey).toBe('datum.A.2-date');
    expect(t.line.x0).toBeCloseTo(369.21, 1);
    expect(t.line.x1).toBeCloseTo(439.21, 1);
    expect(t.line.y).toBeCloseTo(588.39, 1);
    expect(d.line.x0).toBeCloseTo(479.21, 1);
    expect(d.line.x1).toBeCloseTo(549.21, 1);
  });

  test('B.1 time/date: layout sama dengan A.2', () => {
    const t = fieldById(IAMSAR_K13_FORM, 'B.1-time');
    const d = fieldById(IAMSAR_K13_FORM, 'B.1-date');
    expect(t.kind === 'unbound' ? '' : t.storeKey).toBe('datum.B.1-time');
    expect(d.kind === 'unbound' ? '' : d.storeKey).toBe('datum.B.1-date');
    expect(t.line.y).toBeCloseTo(509.39, 1);
    expect(d.line.y).toBeCloseTo(509.39, 1);
    expect(t.line.x1).toBeLessThan(444.47); // huruf Z tercetak di 444.47–450.89
    expect(d.line.x0).toBeCloseTo(479.21, 1);
  });
});

describe('Format tanggal Basarnas MMDD (contoh operator: 27 Maret → "0327")', () => {
  test('format Indonesia & ISO → MMDD', () => {
    expect(formatBasarnasDateMmdd('27 Maret 2026')).toBe('0327');
    expect(formatBasarnasDateMmdd('2026-03-27')).toBe('0327');
    expect(formatBasarnasDateMmdd('18 November 2026')).toBe('1118');
    expect(formatBasarnasDateMmdd('18 Nov 2026')).toBe('1118');
  });
});

describe('Sanitasi AI → tanggal MMDD & jam HHMM untuk kotak ADW/K-13', () => {
  test('sanitizeIamsarAdwDateTime: tanggal → MMDD, jam zona → HHMM UTC', () => {
    const out = sanitizeIamsarAdwDateTime({
      'adw.A.1-date': '18 November 2026',
      'adw.A.1-time': '13.50 WIT',
      'datum.A.2-date': '18 November 2026',
      'datum.A.2-time': '0650',
    });
    expect(out['adw.A.1-date']).toBe('1118');
    expect(out['datum.A.2-date']).toBe('1118');
    expect(out['datum.A.2-time']).toBe('0650'); // HHMM murni apa adanya
    // 13.50 WIT (UTC+9) → 04.50 UTC (Hitung Dasar: konversi zona sama)
    expect(out['adw.A.1-time']).toBe('0450');
  });
});

describe('Lingkaran belahan N/S–E/W sesuai koordinat (nilai desimal AI)', () => {
  function storeWith(values: Record<string, string>): IamsarFormStore {
    return { values: { ...values }, overrides: [], snapshots: {}, aiFilled: {} };
  }

  test('lat/lng desimal bertanda AI → lingkaran S dan E pada K-13 A.3', () => {
    const store = storeWith(sanitizeIamsarCoordinates({ lat: '-6.879444', lng: '105.261389' }));
    const { items } = computeOverlayItems(IAMSAR_K13_FORM, store, emptyResults, () => '');
    const circles = items.filter((i) => i.kind === 'circle').map((i) => i.fieldId);
    expect(circles).toContain('A.3-lat-S');
    expect(circles).toContain('A.3-lng-E');
    expect(circles).not.toContain('A.3-lat-N');
    expect(circles).not.toContain('A.3-lng-W');
  });

  test('teks overlay koordinat TANPA huruf belahan (belahan cukup dilingkari)', () => {
    const fmt = formatCoordDisplay('06° 52\' 46" S', 'lat');
    expect(fmt.text).toBe('06° 52\' 46"');
    expect(fmt.hemi).toBe('S');
    const fmtE = formatCoordDisplay('105° 15\' 41" E', 'lng');
    expect(fmtE.text).toBe('105° 15\' 41"');
    expect(fmtE.hemi).toBe('E');
  });
});
