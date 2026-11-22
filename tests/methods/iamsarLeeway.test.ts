/**
 * 6F — Uji leeway IAMSAR Figure N-2/N-3 (App. N hal. N-2…N-3).
 *
 * VERIFIED: sudut divergensi (±X°) dan probable leeway error ([X kts]) dibaca
 * dari teks legenda PDF resmi (tercetak). APPROX: persamaan garis hasil
 * analisis piksel 200 dpi (scripts/measure_figN23.py + figN23_lines.json;
 * kalibrasi label sumbu residu ≤ 2.4 px, cross-check band Beaufort ≤ 5.4 px).
 * Pemetaan entri→garis (brace+panah) = graph-read, konsistensi fisika diuji.
 */
import { describe, expect, test } from 'bun:test';
import {
  IAMSAR_LEEWAY_ENTRIES,
  IAMSAR_LEEWAY_LINES,
  computeIamsarLeewayVector,
  getIamsarLeewayEntry,
  getIamsarLeewayLine,
  lookupIamsarLeewaySpeedKts,
} from '../../src/methods/iamsar/leewayN';

describe('Legenda Figure N-2/N-3 — nilai tercetak (VERIFIED)', () => {
  test('jumlah entri: 16 (N-2) + 19 (N-3)', () => {
    expect(IAMSAR_LEEWAY_ENTRIES.filter((e) => e.figure === 'N-2')).toHaveLength(16);
    expect(IAMSAR_LEEWAY_ENTRIES.filter((e) => e.figure === 'N-3')).toHaveLength(19);
    expect(IAMSAR_LEEWAY_ENTRIES).toHaveLength(35);
  });

  test('sudut divergensi & leeway error sampel N-2 (tercetak)', () => {
    expect(getIamsarLeewayEntry('n2-no-ballast-no-canopy-no-drogue')).toMatchObject({
      divergenceDeg: 25, leewayErrorKts: 0.25,
    });
    expect(getIamsarLeewayEntry('n2-no-ballast-canopy-unknown')).toMatchObject({
      divergenceDeg: 30, leewayErrorKts: 0.35,
    });
    expect(getIamsarLeewayEntry('n2-sea-rescue-kit')).toMatchObject({
      divergenceDeg: 5, leewayErrorKts: 0.1,
    });
    expect(getIamsarLeewayEntry('n2-piw-scuba-suit')).toMatchObject({
      divergenceDeg: 30, leewayErrorKts: 0.15,
    });
    expect(getIamsarLeewayEntry('n2-piw-vertical')).toMatchObject({
      divergenceDeg: 20, leewayErrorKts: 0.25,
    });
  });

  test('sub-kasus error satu entri (baris lanjutan legenda)', () => {
    expect(getIamsarLeewayEntry('n2-shallow-ballast-no-or-unknown-drogue')?.leewayErrorKts)
      .toEqual([{ label: 'no drogue', leewayErrorKts: 0.1 }, { label: 'unknown drogue', leewayErrorKts: 0.35 }]);
    expect(getIamsarLeewayEntry('n2-piw-survival-suit-or-deceased')?.leewayErrorKts)
      .toEqual([{ label: 'survival suit', leewayErrorKts: 0.1 }, { label: 'deceased', leewayErrorKts: 0.25 }]);
    expect(getIamsarLeewayEntry('n3-surfboard-or-sea-kayak')?.leewayErrorKts)
      .toEqual([{ label: 'surfboard', leewayErrorKts: 0.25 }, { label: 'sea kayak', leewayErrorKts: 0.1 }]);
    expect(getIamsarLeewayEntry('n3-bait-wharf-box-full')?.leewayErrorKts)
      .toEqual([{ label: 'full (365 kg)', leewayErrorKts: 0.1 }, { label: 'unknown loading', leewayErrorKts: 0.15 }]);
  });

  test('sudut divergensi & error sampel N-3 (tercetak)', () => {
    expect(getIamsarLeewayEntry('n3-raft-with-sail')).toMatchObject({
      divergenceDeg: 35, leewayErrorKts: 0.15,
    });
    expect(getIamsarLeewayEntry('n3-cfv-trollers-sampans-longliners')).toMatchObject({
      divergenceDeg: 50, leewayErrorKts: 0.25,
    });
    expect(getIamsarLeewayEntry('n3-sailing-full-keel-deep-draft')).toMatchObject({
      divergenceDeg: 50, leewayErrorKts: 0.25,
    });
    expect(getIamsarLeewayEntry('n3-windsurfer')).toMatchObject({
      divergenceDeg: 10, leewayErrorKts: 0.1,
    });
  });
});

describe('Garis leeway terukur (APPROX — nilai dari figN23_lines.json)', () => {
  test('nilai pada wind 34 kts (leeway_at_34 hasil pengukuran)', () => {
    // N-2
    expect(lookupIamsarLeewaySpeedKts('n2-no-ballast-no-canopy-no-drogue', 34)?.leewaySpeedKts)
      .toBeCloseTo(2.146, 2);
    expect(lookupIamsarLeewaySpeedKts('n2-aviation-4-6-person-no-drogue', 34)?.leewaySpeedKts)
      .toBeCloseTo(1.454, 2);
    expect(lookupIamsarLeewaySpeedKts('n2-deep-ballast', 34)?.leewaySpeedKts)
      .toBeCloseTo(1.036, 2);
    expect(lookupIamsarLeewaySpeedKts('n2-piw-vertical', 34)?.leewaySpeedKts)
      .toBeCloseTo(0.218, 2);
    // N-3
    expect(lookupIamsarLeewaySpeedKts('n3-raft-with-sail', 34)?.leewaySpeedKts)
      .toBeCloseTo(2.502, 2);
    expect(lookupIamsarLeewaySpeedKts('n3-cfv-unknown-type', 34)?.leewaySpeedKts)
      .toBeCloseTo(1.940, 2);
    expect(lookupIamsarLeewaySpeedKts('n3-windsurfer', 34)?.leewaySpeedKts)
      .toBeCloseTo(0.680, 2);
  });

  test('linear: leeway = gradien × wind + intersep (titik tengah rentang ukur)', () => {
    const r = lookupIamsarLeewaySpeedKts('n3-raft-with-sail', 20);
    expect(r).not.toBeNull();
    const line = getIamsarLeewayLine('N3-M1')!;
    expect(r!.leewaySpeedKts).toBeCloseTo(line.slope * 20 + line.interceptKts, 10);
  });

  test('di luar rentang graf: wind > 34 → null; wind negatif → error', () => {
    expect(lookupIamsarLeewaySpeedKts('n3-raft-with-sail', 34.5)).toBeNull();
    expect(() => lookupIamsarLeewaySpeedKts('n3-raft-with-sail', -1)).toThrow();
  });

  test('entri tak dikenal → error', () => {
    expect(() => lookupIamsarLeewaySpeedKts('entri-ngawur', 10)).toThrow();
  });

  test('garis N2-L10 (PIW vertical) berlabel uncertain', () => {
    expect(getIamsarLeewayLine('N2-L10')?.uncertain).toBe(true);
    expect(lookupIamsarLeewaySpeedKts('n2-piw-vertical', 30)?.uncertain).toBe(true);
    expect(lookupIamsarLeewaySpeedKts('n2-no-ballast-no-canopy-no-drogue', 30)?.uncertain).toBe(false);
  });

  test('urutan garis sesuai pembacaan panah legenda (menurun pada ujung kanan)', () => {
    for (const fig of ['N-2', 'N-3'] as const) {
      const lines = IAMSAR_LEEWAY_LINES.filter((l) => l.figure === fig);
      const at34 = lines.map((l) => l.slope * 34 + l.interceptKts);
      for (let i = 1; i < at34.length; i++) {
        expect(at34[i - 1]).toBeGreaterThanOrEqual(at34[i]);
      }
      // setiap garis punya id unik & nilai terukur pada rentang wind valid
      expect(new Set(lines.map((l) => l.id)).size).toBe(lines.length);
      for (const l of lines) {
        expect(l.windMinMeasured).toBeGreaterThanOrEqual(0);
        expect(l.windMaxMeasured).toBeLessThanOrEqual(34);
      }
    }
  });
});

describe('Pemetaan entri→garis (graph-read) — konsistensi fisika', () => {
  test('entri yang berbagi garis memberi kecepatan identik', () => {
    const a = lookupIamsarLeewaySpeedKts('n2-no-ballast-canopy-unknown', 20)?.leewaySpeedKts;
    const b = lookupIamsarLeewaySpeedKts('n2-aviation-4-6-person-no-drogue', 20)?.leewaySpeedKts;
    expect(a).toBe(b);
    const c = lookupIamsarLeewaySpeedKts('n3-sport-boats-cuddy', 25)?.leewaySpeedKts;
    const d = lookupIamsarLeewaySpeedKts('n3-sport-fisher-center-console', 25)?.leewaySpeedKts;
    expect(c).toBe(d);
    // Brace bawah N-3: 5 entri pada satu garis.
    const ids = ['n3-surfboard-or-sea-kayak', 'n3-fv-debris', 'n3-bait-wharf-box-full',
      'n3-raft-no-sail', 'n3-skiff-v-hull-swamped'];
    const speeds = ids.map((id) => lookupIamsarLeewaySpeedKts(id, 30)!.leewaySpeedKts);
    expect(new Set(speeds).size).toBe(1);
  });

  test('drogue memperlambat leeway (shallow ballast)', () => {
    const w = 25;
    const withDrogue = lookupIamsarLeewaySpeedKts('n2-shallow-ballast-with-drogue', w)!.leewaySpeedKts;
    const noDrogue = lookupIamsarLeewaySpeedKts('n2-shallow-ballast-no-or-unknown-drogue', w)!.leewaySpeedKts;
    expect(withDrogue).toBeLessThan(noDrogue);
  });

  test('ballast menahan leeway (no ballast > deep ballast)', () => {
    const w = 25;
    const noBallast = lookupIamsarLeewaySpeedKts('n2-no-ballast-no-canopy-no-drogue', w)!.leewaySpeedKts;
    const deepBallast = lookupIamsarLeewaySpeedKts('n2-deep-ballast', w)!.leewaySpeedKts;
    expect(noBallast).toBeGreaterThan(deepBallast);
  });

  test('capsized lebih lambat dari kondisi tegak', () => {
    const w = 25;
    const shallowUpright = lookupIamsarLeewaySpeedKts('n2-shallow-ballast-no-or-unknown-drogue', w)!.leewaySpeedKts;
    const shallowCapsized = lookupIamsarLeewaySpeedKts('n2-shallow-ballast-capsized', w)!.leewaySpeedKts;
    const deepUpright = lookupIamsarLeewaySpeedKts('n2-deep-ballast', w)!.leewaySpeedKts;
    const deepCapsized = lookupIamsarLeewaySpeedKts('n2-deep-ballast-capsized-swamped', w)!.leewaySpeedKts;
    expect(shallowCapsized).toBeLessThan(shallowUpright);
    expect(deepCapsized).toBeLessThan(deepUpright);
  });

  test('layar menambah leeway raft (with sail > no sail)', () => {
    const w = 25;
    const withSail = lookupIamsarLeewaySpeedKts('n3-raft-with-sail', w)!.leewaySpeedKts;
    const noSail = lookupIamsarLeewaySpeedKts('n3-raft-no-sail', w)!.leewaySpeedKts;
    expect(withSail).toBeGreaterThan(noSail);
  });

  test('PIW paling lambat dibanding liferaft pada gambar yang sama', () => {
    const w = 25;
    const piwVertical = lookupIamsarLeewaySpeedKts('n2-piw-vertical', w)!.leewaySpeedKts;
    const raftNoBallast = lookupIamsarLeewaySpeedKts('n2-no-ballast-no-canopy-no-drogue', w)!.leewaySpeedKts;
    expect(piwVertical).toBeLessThan(raftNoBallast);
  });

  test('garis tercuram N-2 keluar tepi atas plot (leeway 2.0 pada ≈31 kts)', () => {
    const line = getIamsarLeewayLine('N2-L1')!;
    const exitWind = (2.0 - line.interceptKts) / line.slope;
    expect(exitWind).toBeGreaterThan(29);
    expect(exitWind).toBeLessThan(32.5);
    expect(line.windMaxMeasured).toBeLessThan(exitWind + 0.6);
  });
});

describe('Vektor leeway — divergensi ± terhadap arah turun-angin', () => {
  test('arah = downwind ± divergensi (sisi wajib dipilih operator)', () => {
    const star = computeIamsarLeewayVector('n2-no-ballast-canopy-unknown', 20, 90, 'starboard');
    const port = computeIamsarLeewayVector('n2-no-ballast-canopy-unknown', 20, 90, 'port');
    expect(star!.directionDeg).toBeCloseTo(120, 6);
    expect(port!.directionDeg).toBeCloseTo(60, 6);
    expect(star!.leewaySpeedKts).toBe(port!.leewaySpeedKts);
  });

  test('normalisasi 360° (350 − 30 → 20)', () => {
    const v = computeIamsarLeewayVector('n2-no-ballast-canopy-unknown', 10, 350, 'starboard');
    expect(v!.directionDeg).toBeCloseTo(20, 6);
  });

  test('sisi divergensi wajib eksplisit (tanpa default diam-diam)', () => {
    expect(() =>
      // @ts-expect-error uji tanpa parameter sisi
      computeIamsarLeewayVector('n2-sea-rescue-kit', 15, 45, undefined),
    ).toThrow();
    expect(() =>
      computeIamsarLeewayVector('n2-sea-rescue-kit', 15, 45, 'belakang' as 'port'),
    ).toThrow();
  });

  test('wind > 34 → null (vektor tidak diekstrapolasi)', () => {
    expect(computeIamsarLeewayVector('n3-raft-with-sail', 40, 180, 'port')).toBeNull();
  });
});
