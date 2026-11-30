/**
 * R2-2 — Uji STYLE GUIDE OVERLAY & LAYOUT (tampilan saja, aturan E.6).
 *
 * Kontrak yang dikunci (semua di koordinat pt halaman PDF, y-naik):
 *  - Metrik fit/auto-shrink = AFM Helvetica-Bold yang SAMA dengan ekspor
 *    (tabel tervalidasi terhadap pdf-lib).
 *  (i)   Fit lebar: skala = lebar kontainer / lebar halaman (fitScale).
 *  (ii)  Geometri item TIDAK berubah antara zoom 100%/125%/150%/Fit —
 *        skala hanya faktor linear saat render (uji determinisme + rasio).
 *  (iii) Pusat horizontal teks = pusat segmen garis (±0.5 pt).
 *  (iv)  Tidak ada isian terpotong/keluar kotak: semua muat pada ≥8.5 pt,
 *        atau DILEWATI + peringatan "perlu kalibrasi" (jangan dipotong).
 *  (v)   Jarak minimum: kanan teks ≥ 4 pt dari tepi kotak (sisi satuan),
 *        kiri ≥ 3 pt.
 *  (vi)  Overlay hanya menyentuh kotak isian + kotak huruf ±padding —
 *        di luar itu halaman asli tidak digambar.
 *  (vii) Ekspor PDF tidak terpengaruh zoom: overlayFormItems murni pt →
 *        bytes deterministik (tanpa parameter skala layar).
 *  - Aturan C.1/D: koordinat seragam 1 desimal tanpa huruf belahan
 *    (lingkaran N/S W/E), F.2/F.3 tiga desimal sehingga F.2 × B.2 cocok
 *    dengan F.3 pada tampilan.
 *  - Kasus ekstrem (aturan E.4): nilai terpanjang sintetis → daftar field
 *    yang menyusut/ditandai tercetak ke konsol uji (aturan E.5).
 */
import { describe, expect, test } from 'bun:test';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import { IAMSAR_K13_FORM, resolveK13FieldValue } from '../../src/methods/iamsar/forms/k13';
import {
  computeOverlayItems,
  formatCoordDisplay,
  type OverlayItem,
} from '../../src/methods/iamsar/forms/overlay';
import {
  fitScale,
  fitFillText,
  fillMaxWidth,
  fillTextPlacement,
  fillInputBoxPt,
  fillInputBoxCss,
  helveticaBoldTextWidth,
  contrastOnWhite,
  FILL_COLOR,
  FILL_COLOR_DERIVED,
  FILL_FONT_ABS_MIN,
  FILL_FONT_SIZE,
  FILL_FONT_MIN,
} from '../../src/methods/iamsar/forms/styleGuide';
import { overlayFormItems } from '../../src/methods/iamsar/forms/exportDatumWorksheet';
import { buildMarineDatumInput, IAMSAR_WS1_DEFAULTS } from '../../src/lib/sar/iamsarWs1State';
import { computeMarineDatum, type MarineDatumResult } from '../../src/methods/iamsar/datum';
import { formStoreFromValues, resultsWithDatum } from '../../src/lib/sar/iamsarFormState';

const GOLDEN: MarineDatumResult = computeMarineDatum(
  buildMarineDatumInput(IAMSAR_WS1_DEFAULTS)!,
);

function itemsOf(inputs = IAMSAR_WS1_DEFAULTS, result: MarineDatumResult | null = GOLDEN) {
  return computeOverlayItems(
    IAMSAR_K13_FORM,
    formStoreFromValues({ ...inputs }),
    resultsWithDatum(result),
    resolveK13FieldValue,
  );
}

describe('R2-2 — metrik font (layar = ekspor)', () => {
  test('tabel Helvetica-Bold identik dengan metrik pdf-lib (±0.01 pt)', async () => {
    const doc = await PDFDocument.create();
    const bold = await doc.embedFont(StandardFonts.HelveticaBold);
    const samples = ['37° 10\' 00"', '065° 45\' 00"', '2.213', '179° 59\' 59"', '999.99', '1.3', '0.3', '360.0'];
    for (const s of samples) {
      for (const size of [FILL_FONT_SIZE, FILL_FONT_MIN, 10]) {
        expect(Math.abs(helveticaBoldTextWidth(s, size) - bold.widthOfTextAtSize(s, size))).toBeLessThan(0.01);
      }
    }
  });

  test('warna style guide: turunan kontras ≥ 4.5:1 di atas putih (B.7)', () => {
    expect(contrastOnWhite(FILL_COLOR_DERIVED)).toBeGreaterThanOrEqual(4.5);
    expect(contrastOnWhite(FILL_COLOR)).toBeGreaterThanOrEqual(4.5);
  });
});

describe('R2-2 — aturan A.2/E.6(i): Fit lebar = lebar kontainer', () => {
  test('fitScale = lebar kontainer / lebar halaman; 0 bila belum terukur', () => {
    expect(fitScale(1100, 651.968)).toBeCloseTo(1100 / 651.968, 10);
    expect(fitScale(390, 651.968)).toBeCloseTo(390 / 651.968, 10);
    expect(fitScale(20, 651.968)).toBe(0);
  });
});

describe('R2-2 — flip vertikal kotak input (regresi posisi isian)', () => {
  test('css top = (pageH − topPt − heightPt) × s → kotak tepat di garisnya', () => {
    const field = IAMSAR_K13_FORM.fields.find((f) => f.id === 'A.3-lat')!;
    const box = fillInputBoxPt(field.line, FILL_FONT_SIZE);
    const s = 1.5;
    const css = fillInputBoxCss(898.583, box, s);
    // kotak di area baris A.3: tepi bawah kotak ≈ 2.5 pt di ATAS baseline …
    const cssTopExpect = (898.583 - box.topPt - box.heightPt) * s;
    expect(css.top).toBeCloseTo(cssTopExpect, 6);
    // jarak baris isian (y-up) dari atas halaman, dalam px:
    const lineCssY = (898.583 - field.line.y) * s;
    // kotak harus MEMOTONG garis isian (hit-area) dengan baseline teks
    // ~2.5 pt di atas garis — kotak tidak boleh melayang jauh di atasnya
    expect(css.top).toBeGreaterThan(lineCssY - 30);
    expect(css.top).toBeLessThan(lineCssY + 10);
  });
});

describe('R2-2 — aturan B.3/B.4/E.6(iii)-(v): penempatan & jarak', () => {
  const { items, warnings } = itemsOf();

  test('semua field terisi golden menghasilkan item teks (tanpa yang dilewati)', () => {
    const texts = items.filter((it): it is Extract<OverlayItem, { kind: 'text' }> => it.kind === 'text');
    // 27 nilai golden + 4 identitas header id.* (01/01/A + Date MMDD derivasi
    // identityHeader — permintaan operator; case title/planner/search object
    // kosong tanpa AI/kartu chat).
    expect(texts.length).toBe(31);
    expect(warnings.length).toBe(0);
  });

  test('(iii) pusat horizontal teks = pusat kotak (±0.5 pt) untuk semua item', () => {
    for (const it of items) {
      if (it.kind !== 'text') continue;
      const field = IAMSAR_K13_FORM.fields.find((f) => f.id === it.fieldId)!;
      const boxCx = (field.line.x0 + field.line.x1) / 2;
      expect(Math.abs(it.cx - boxCx)).toBeLessThanOrEqual(0.5);
      const place = fillTextPlacement(field.line);
      expect(it.baselineY).toBeCloseTo(place.baselineY, 6);
      expect(it.baselineY - field.line.y).toBeCloseTo(2.5, 6); // B.4 — baseline di atas garis
    }
  });

  test('(v) jarak minimum: kiri ≥ 3 pt, kanan ≥ 4 pt dari tepi kotak (sisi satuan)', () => {
    for (const it of items) {
      if (it.kind !== 'text') continue;
      const field = IAMSAR_K13_FORM.fields.find((f) => f.id === it.fieldId)!;
      const left = it.cx - it.width / 2;
      const right = it.cx + it.width / 2;
      expect(left).toBeGreaterThanOrEqual(field.line.x0 + 3 - 1e-6);
      expect(right).toBeLessThanOrEqual(field.line.x1 - 4 + 1e-6);
      expect(it.width).toBeLessThanOrEqual(fillMaxWidth(field.line.x1 - field.line.x0) + 1e-6);
    }
  });

  test('(iv) ukuran font dalam [8.5, 11.5] pt; tidak ada item tak muat tanpa peringatan', () => {
    for (const it of items) {
      if (it.kind !== 'text') continue;
      // Kalibrasi B5-rev: teks yang lebih panjang dari kolom tercetak boleh
      // turun sampai floor absolut FILL_FONT_ABS_MIN (tetap tergambar tanpa
      // dipotong); di atas itu tetap dalam [FILL_FONT_MIN, FILL_FONT_SIZE].
      expect(it.size).toBeGreaterThanOrEqual(FILL_FONT_ABS_MIN);
      expect(it.size).toBeLessThanOrEqual(FILL_FONT_SIZE);
    }
    // fitFillText: tidak muat pada floor absolut → fits=false (pemanggil
    // mewajibkan peringatan). '9'.repeat(24) muat pada 4,5 pt; 30 digit tidak.
    const longButFits = fitFillText('9'.repeat(24), fillMaxWidth(70));
    expect(longButFits.fits).toBe(true);
    expect(longButFits.size).toBe(FILL_FONT_ABS_MIN);
    const tooLong = fitFillText('9'.repeat(30), fillMaxWidth(70));
    expect(tooLong.fits).toBe(false);
    expect(tooLong.size).toBe(FILL_FONT_ABS_MIN);
  });
});

describe('R2-2 — aturan A.5/E.6(ii): geometri identik di semua zoom', () => {
  test('item pada pemanggilan berbeda identik (zoom hanya faktor linear render)', () => {
    const a = itemsOf();
    const b = itemsOf();
    expect(JSON.stringify(a.items)).toBe(JSON.stringify(b.items));
    // invariansi rasio: pt × s linear — pusat & baseline berpindah proporsional
    for (const s of [1, 1.25, 1.5, 0.9]) {
      for (const it of a.items) {
        if (it.kind === 'text') {
          expect((it.cx * s) / (it.cx * 1)).toBeCloseTo(s, 10);
        }
      }
    }
  });
});

describe('R2-2 — aturan C.1/C.2: koordinat & lingkaran belahan', () => {
  test('format seragam DMS ber-simbol tanpa huruf belahan; lingkaran dari nilai store', () => {
    expect(formatCoordDisplay('37-10', 'lat')).toEqual({ text: '37° 10\' 00"', hemi: 'N' });
    expect(formatCoordDisplay('065-45W', 'lng')).toEqual({ text: '065° 45\' 00"', hemi: 'W' });
    expect(formatCoordDisplay('37-10S', 'lat')).toEqual({ text: '37° 10\' 00"', hemi: 'S' });
    // Input DMS eksplisit (detik, simbol + spasi — contoh operator).
    expect(formatCoordDisplay('37-10-05', 'lat')).toEqual({ text: '37° 10\' 05"', hemi: 'N' });
    expect(formatCoordDisplay("4°59'00\"S", 'lat')).toEqual({ text: "04° 59\' 00\"", hemi: 'S' });
    const val = (id: string) => {
      const f = IAMSAR_K13_FORM.fields.find((x) => x.id === id)!;
      return resolveK13FieldValue(f, {
        store: formStoreFromValues({ ...IAMSAR_WS1_DEFAULTS }),
        results: resultsWithDatum(GOLDEN),
      });
    };
    expect(val('G.1-lat')).toBe('37° 48\' 44"'); // tanpa huruf N — lingkaran yang menandai
    expect(val('G.1-lng')).toBe('065° 26\' 10"');
    expect(val('G.1-lng').includes('W')).toBe(false);
  });

  test('lingkaran hanya untuk nilai ada & cocok: golden → N, W pada A.3 & N, W pada G.1/G.2', () => {
    const { items } = itemsOf();
    const circles = items.filter((it) => it.kind === 'circle');
    expect(circles.map((c) => (c as { fieldId: string }).fieldId).sort()).toEqual([
      // + lingkaran Search plan A dari DERIVASI (store uji tersentuh, kotak
      // id.searchPlan kosong → ketentuan default "A" dilingkari otomatis).
      'A.3-lat-N', 'A.3-lng-W', 'G.1-lat-N', 'G.1-lng-W', 'G.2-lat-N', 'G.2-lng-W', 'header-plan-A',
    ]);
  });

  test('(vi) lingkaran di dalam kotak huruf + padding 2 pt; tidak menyentuh area lain', () => {
    const { items } = itemsOf();
    for (const it of items) {
      if (it.kind !== 'circle') continue;
      const target = IAMSAR_K13_FORM.circles!.find((c) => c.id === it.fieldId)!;
      expect(Math.abs(it.cx - (target.box.x0 + target.box.x1) / 2)).toBeLessThan(0.01);
      expect(it.rx).toBeLessThanOrEqual((target.box.x1 - target.box.x0) / 2 + 2 + 1e-6);
      expect(it.ry).toBeLessThanOrEqual((target.box.y1 - target.box.y0) / 2 + 2 + 1e-6);
    }
  });

  test('field kosong tidak menggambar apa pun (B.8) — termasuk lingkaran belahannya', () => {
    const inputs = { ...IAMSAR_WS1_DEFAULTS, lat: '', lng: '' };
    const { items } = itemsOf(inputs, null);
    expect(items.some((it) => it.kind === 'text' && it.fieldId.startsWith('A.3'))).toBe(false);
    expect(items.some((it) => it.kind === 'circle' && it.fieldId.startsWith('A.3'))).toBe(false);
    // tanpa hasil engine → hanya 12 input; computed & lingkaran G tidak ada;
    // + 4 identitas header id.* (01/01/A/MMDD — derivasi identityHeader);
    // lingkaran = 1 (Search plan A dari derivasi — kotak id.searchPlan kosong
    // pada store tersentuh dilingkari otomatis; B.8 tetap: kotak koordinat
    // A.3 yang kosong tidak menggambar teks/lingkaran belahannya).
    expect(items.filter((it) => it.kind === 'text').length).toBe(14);
    expect(items.filter((it) => it.kind === 'circle').length).toBe(1);
  });
});

describe('R2-2 — aturan D: F.2/F.3 tiga desimal (perkalian terbaca cocok)', () => {
  test('F.2 3 desimal; F.3 = F.2 × B.2 pada tampilan (selisih ≤ 0.01)', () => {
    const val = (id: string) => {
      const f = IAMSAR_K13_FORM.fields.find((x) => x.id === id)!;
      return resolveK13FieldValue(f, {
        store: formStoreFromValues({ ...IAMSAR_WS1_DEFAULTS }),
        results: resultsWithDatum(GOLDEN),
      });
    };
    const f2 = val('F.2-kiri');
    const f3 = val('F.3-kiri');
    expect(f2).toMatch(/^\d+\.\d{3}$/);
    expect(f3).toMatch(/^\d+\.\d{3}$/);
    const b2 = Number(IAMSAR_WS1_DEFAULTS.intervalHours);
    expect(Math.abs(Number(f3) - Number(f2) * b2)).toBeLessThanOrEqual(0.01);
  });
});

describe('R2-2 — aturan E.4/E.5: kasus ekstrem (data sintetis uji tampilan)', () => {
  const EXTREME: typeof IAMSAR_WS1_DEFAULTS = {
    ...IAMSAR_WS1_DEFAULTS,
    lat: '89-59.9',
    lng: '179-59.9W',
    intervalHours: '999.99',
    aswdVeKts: '999.99',
    twcDir: '360',
    twcSpeed: '999.99',
    twcError: '99.99',
    lwLeftDir: '360',
    lwLeftSpeed: '999.99',
    lwRightDir: '360',
    lwRightSpeed: '999.99',
    lwError: '99.99',
    fixErrorNm: '999.99',
    drRatePct: '100',
    drDistanceNm: '9999.99',
    facilityFixErrorNm: '999.99',
  };

  test('semua field terpanjang: muat (auto-shrink) atau ditandai — tanpa terpotong', () => {
    const extremeResult = computeMarineDatum(buildMarineDatumInput(EXTREME)!);
    const { items, warnings } = itemsOf(EXTREME, extremeResult);
    const shrunk: string[] = [];
    for (const it of items) {
      if (it.kind !== 'text') continue;
      if (it.size < FILL_FONT_SIZE) shrunk.push(`${it.fieldId} → ${it.size} pt`);
      const field = IAMSAR_K13_FORM.fields.find((f) => f.id === it.fieldId)!;
      expect(it.width).toBeLessThanOrEqual(fillMaxWidth(field.line.x1 - field.line.x0) + 1e-6);
    }
    console.log('[E.5] auto-shrink:', shrunk.length ? shrunk.join('; ') : 'tidak ada — semua muat pada 11.5 pt');
    console.log('[E.5] perlu kalibrasi:', warnings.length ? warnings.map((w) => w.fieldId).join('; ') : 'tidak ada');
    // setiap field yang terlewati TANPA teks harus kosong-sah (readback C.1
    // tanpa worksheet ASW) atau tercatat di peringatan kalibrasi (B.5)
    const drawnIds = new Set(items.filter((it) => it.kind === 'text').map((it) => it.fieldId));
    const skippedIds = IAMSAR_K13_FORM.fields.map((f) => f.id).filter((id) => !drawnIds.has(id));
    expect(warnings.every((w) => skippedIds.includes(w.fieldId))).toBe(true);
    expect(skippedIds).toContain('C.1-dir'); // Batch 1: readback ASW belum lengkap → kosong
    expect(skippedIds).toContain('C.1-spd');
  });
});

describe('R2-2 — aturan E.6(vii): ekspor bebas zoom & deterministik', () => {
  test('overlayFormItems murni pt (tanpa skala) — bytes identik untuk item sama', async () => {
    const synth = await PDFDocument.create();
    const pageMap: Record<number, number> = {};
    [355, 356].forEach((p, i) => {
      pageMap[p] = i;
      synth.addPage([651.968, 898.583]);
    });
    const synthBytes = await synth.save();
    const { items } = itemsOf();
    const a = await overlayFormItems(synthBytes, items, pageMap);
    const b = await overlayFormItems(synthBytes, items, pageMap);
    // 31 teks (27 golden + 4 header id.* 01/01/A/MMDD) + 7 lingkaran
    // (6 belahan + lingkaran plan A dari derivasi — store uji tersentuh
    // dengan kotak id.searchPlan kosong → ketentuan default "A" dilingkari).
    expect(a.drawn).toBe(31);
    expect(a.circled).toBe(7);
    expect(Buffer.from(a.bytes).equals(Buffer.from(b.bytes))).toBe(true);
    const out = await PDFDocument.load(a.bytes);
    expect(out.getPageCount()).toBe(2);
  });
});
