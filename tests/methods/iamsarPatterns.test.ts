/**
 * 6G — Uji pola pencarian IAMSAR §5.5/§5.6, graf cumulative POS N-11/N-12,
 * dan builder PlotScene/UPS.
 *
 * VERIFIED (teks tercetak): katalog pola & aturan (§5.5.1-5.5.17, §5.6.1-5.6.4,
 * diekstrak dari PDF resmi), formula CSC Vs=(S×Va)/(L+S) (§5.5.13), rotasi
 * pencarian kedua VS/SS, offset TSR ½S / TSN S (Fig 5-4/5-5).
 * APPROX: kurva N-11/N-12 (analisis piksel, anchor dasar terverifikasi manual;
 * provenance scripts/figN11N12_curves.json).
 */
import { describe, expect, test } from 'bun:test';
import {
  IAMSAR_SEARCH_PATTERNS,
  IAMSAR_PATTERN_EDITION,
  buildIamsarSearchPattern,
  buildTrackLineReturn,
  buildTrackLineNonReturn,
  computeCscLegLengthNm,
  computeCscVesselSpeedKts,
  getIamsarPatternInfo,
  vsSecondSearchRotationDeg,
} from '../../src/methods/iamsar/patternsN';
import {
  buildIamsarPlotScene,
  buildIamsarUpsScene,
  type IamsarSceneInput,
} from '../../src/methods/iamsar/plotSceneN';
import {
  CUMULATIVE_POS_LIMITS,
  lookupCumulativePosLine,
  lookupCumulativePosPoint,
} from '../../src/methods/iamsar/posGraphsN';
import { distanceNm } from '../../src/lib/sar/sarCalculations';
import { iamsarProfile } from '../../src/methods/iamsar';

const DATUM = { lat: 3.55, lng: 127.35 };

describe('Katalog pola IAMSAR §5.5 (VERIFIED)', () => {
  test('delapan pola dengan kode/nama/referensi tercetak', () => {
    expect(IAMSAR_SEARCH_PATTERNS.map((p) => p.code)).toEqual([
      'VS', 'SS', 'TSR', 'TSN', 'PS', 'CS', 'CSC', 'OS',
    ]);
    expect(getIamsarPatternInfo('VS').reference).toContain('5.5.1');
    expect(getIamsarPatternInfo('PS').reference).toContain('5.5.8');
    expect(getIamsarPatternInfo('CSC').reference).toContain('5.5.13');
    expect(getIamsarPatternInfo('OS').geometric).toBe(false);
    expect(getIamsarPatternInfo('PS').usage).toContain('½S');
  });

  test('kode "parallel sweep NS/SS" edisi lama tidak ada di 2022', () => {
    // Satu-satunya "SS" di §5.5 adalah expanding square.
    expect(getIamsarPatternInfo('SS').name).toContain('Expanding square');
  });
});

describe('TSR/TSN — geometri Figure 5-4/5-5 (offset ½S / S)', () => {
  const track = {
    trackStart: { lat: 0, lng: 127 },
    trackEnd: { lat: 0, lng: 128 },
    trackSpacingNm: 4,
    side: 'right' as const,
    speedKts: 60,
  };

  test('TSR: kaki pada ±½S, keluar-kembali', () => {
    const r = buildTrackLineReturn(track);
    expect(r.code).toBe('TSR');
    expect(r.waypoints).toHaveLength(4);
    // leg 1: offset +½S; leg 2 (return): offset −½S (celah total S)
    const leg1 = distanceNm(r.waypoints[0], r.waypoints[1]);
    // WGS-84: 1° lon di ekuator = 60.1077 NM (model bola lama: 60.04 —
    // koreksi geodesi lihat src/lib/sar/geodesic.ts).
    expect(leg1).toBeCloseTo(60.1077, 3);
    const gap = distanceNm(r.waypoints[1], r.waypoints[2]);
    expect(gap).toBeCloseTo(4, 6); // ½S + ½S = S
    expect(r.totalDistanceNm).toBeCloseTo(2 * leg1 + 4, 3);
    expect(r.edition).toBe(IAMSAR_PATTERN_EDITION);
  });

  test('TSN: kaki pada ±S, sekali tiap sisi tanpa kembali', () => {
    const r = buildTrackLineNonReturn(track);
    expect(r.code).toBe('TSN');
    const leg1 = distanceNm(r.waypoints[0], r.waypoints[1]);
    const cross = distanceNm(r.waypoints[1], r.waypoints[2]);
    expect(cross).toBeCloseTo(8, 6); // S + S = 2S
    expect(r.totalDistanceNm).toBeCloseTo(2 * leg1 + 8, 3);
  });

  test('sisi offset = keputusan planner (right/left memantul)', () => {
    const right = buildTrackLineReturn(track);
    const left = buildTrackLineReturn({ ...track, side: 'left' });
    // jalur ke timur (090°T): sisi 'right' = selatan (lat negatif), 'left' = utara
    expect(right.csp.lat).toBeLessThan(0);
    expect(left.csp.lat).toBeGreaterThan(0);
  });

  test('input tidak valid ditolak', () => {
    expect(() => buildTrackLineReturn({ ...track, trackSpacingNm: 0 })).toThrow();
    expect(() => buildTrackLineReturn({ ...track, speedKts: 0 })).toThrow();
  });
});

describe('Wrapper pola geometrik (engine bersama) + panduan', () => {
  test('PS lewat engine: waypoint & jarak sesuai', () => {
    const r = buildIamsarSearchPattern({
      code: 'PS',
      center: DATUM,
      lengthNm: 30,
      widthNm: 12,
      orientationDeg: 45,
      trackSpacingNm: 3,
      startPoint: undefined,
    }) as Extract<ReturnType<typeof buildIamsarSearchPattern>, { guide?: false }>;
    if ('guide' in r && r.guide) throw new Error('PS harus geometrik');
    expect(r.code).toBe('PS');
    expect(r.waypoints.length).toBeGreaterThan(2);
    expect(r.totalDistanceNm).toBeGreaterThan(30);
    expect(r.edition).toBe(IAMSAR_PATTERN_EDITION);
  });

  test('CSC memakai geometri CS + formula kecepatan kapal terpisah', () => {
    const r = buildIamsarSearchPattern({
      code: 'CSC',
      center: DATUM,
      lengthNm: 20,
      widthNm: 9,
      orientationDeg: 90,
      trackSpacingNm: 3,
      startPoint: undefined,
    });
    if ('guide' in r && r.guide) throw new Error('CSC harus geometrik');
    expect(r.code).toBe('CSC');
    expect(r.name).toContain('coordinated');
  });

  test('TSR/TSN/OS → panduan (bukan geometri generik)', () => {
    const g = buildIamsarSearchPattern({
      code: 'TSR',
      center: DATUM,
      lengthNm: 30,
      widthNm: 12,
      orientationDeg: 0,
      trackSpacingNm: 3,
      startPoint: undefined,
    });
    if (!('guide' in g) || !g.guide) throw new Error('TSR harus panduan');
    expect(g.usage).toContain('buildTrackLineReturn');
    const os = buildIamsarSearchPattern({
      code: 'OS',
      center: DATUM,
      lengthNm: 30,
      widthNm: 12,
      orientationDeg: 0,
      trackSpacingNm: 3,
      startPoint: undefined,
    });
    if (!('guide' in os) || !os.guide) throw new Error('OS harus panduan');
    expect(os.usage).toContain('puncak ke bawah');
  });
});

describe('Formula CSC §5.5.13 (VERIFIED): Vs = (S×Va)/(L+S)', () => {
  test('nilai rumus & invers', () => {
    expect(computeCscVesselSpeedKts(3, 120, 9)).toBeCloseTo((3 * 120) / 12, 10);
    expect(computeCscLegLengthNm(3, 120, 30)).toBeCloseTo(3 * (120 - 30) / 30, 10);
    // konsistensi bolak-balik
    const L = computeCscLegLengthNm(4, 150, 25);
    expect(computeCscVesselSpeedKts(4, 150, L)).toBeCloseTo(25, 10);
  });

  test('pesawat melewati atas kapal di tengah tiap kaki → Vs < Va', () => {
    expect(() => computeCscLegLengthNm(3, 120, 130)).toThrow();
    expect(() => computeCscVesselSpeedKts(0, 120, 9)).toThrow();
  });
});

describe('Aturan pencarian kedua / elektronik (VERIFIED)', () => {
  test('VS: kaki kedua jatuh di TENGAH antara kaki pertama → rotasi 60° utk sektor 120°', () => {
    // §5.5.3: pencarian kedua diputar sehingga kaki jatuh di tengah kaki
    // pertama → rotasi = setengah sudut sektor (120°/2 = 60°).
    expect(vsSecondSearchRotationDeg()).toBe(60);
    expect(vsSecondSearchRotationDeg(120)).toBe(60);
    expect(vsSecondSearchRotationDeg(90)).toBe(45);
  });
});

describe('Graf cumulative POS N-11/N-12 (APPROX, pencarian optimal)', () => {
  test('anchor terverifikasi (probe piksel) terbaca dari tabel', () => {
    // N-11 (point datums): ideal & normal pada beberapa effort kunci
    expect(lookupCumulativePosPoint(8, 'ideal')?.posPercent).toBeCloseTo(65.31, 1);
    expect(lookupCumulativePosPoint(8, 'normal')?.posPercent).toBeCloseTo(52.75, 1);
    expect(lookupCumulativePosPoint(20, 'ideal')?.posPercent).toBeCloseTo(88.43, 1);
    expect(lookupCumulativePosPoint(20, 'normal')?.posPercent).toBeCloseTo(75.87, 1);
    expect(lookupCumulativePosPoint(45, 'ideal')?.posPercent).toBeCloseTo(97.99, 1);
    // N-12 (line datums): ideal steep, normal landai
    expect(lookupCumulativePosLine(1.25, 'ideal')?.posPercent).toBeCloseTo(44.47, 1);
    expect(lookupCumulativePosLine(1.25, 'normal')?.posPercent).toBeCloseTo(35.9, 1);
    expect(lookupCumulativePosLine(11.25, 'normal')?.posPercent).toBeCloseTo(92.45, 1);
  });

  test('ideal selalu ≥ normal pada seluruh anchor bersama', () => {
    for (const [fig, lookup, max] of [
      ['N-11', lookupCumulativePosPoint, 100],
      ['N-12', lookupCumulativePosLine, 25],
    ] as const) {
      for (let e = 0.25; e <= max; e += 0.25) {
        const i = lookup(e, 'ideal');
        const n = lookup(e, 'normal');
        if (i && n && !i.saturated && !n.saturated) {
          expect(i.posPercent).toBeGreaterThanOrEqual(n.posPercent - 0.01);
        }
      }
    }
  });

  test('origin = 0% (VERIFIED) dan monotonik naik', () => {
    expect(lookupCumulativePosPoint(0)?.posPercent).toBe(0);
    expect(lookupCumulativePosLine(0)?.posPercent).toBe(0);
    let prev = 0;
    for (let e = 0.25; e <= 100; e += 0.5) {
      const r = lookupCumulativePosPoint(e, 'normal');
      if (r) {
        expect(r.posPercent).toBeGreaterThanOrEqual(prev - 0.01);
        prev = r.posPercent;
      }
    }
  });

  test('catatan wajib: berlaku utk PENCARIAN OPTIMAL (Bab 4)', () => {
    const r = lookupCumulativePosPoint(10)!;
    expect(r.note).toContain('PENCARIAN OPTIMAL');
    expect(r.figure).toBe('N-11');
    expect(lookupCumulativePosLine(5)!.figure).toBe('N-12');
  });

  test('saturasi: di luar jangkauan terukur → nilai jenuh + flag', () => {
    const sat = lookupCumulativePosPoint(60, 'ideal')!;
    expect(sat.saturated).toBe(true);
    expect(sat.posPercent).toBeCloseTo(98.773, 2);
    expect(sat.note).toContain('jenuh');
    const sat2 = lookupCumulativePosLine(20, 'normal')!;
    expect(sat2.saturated).toBe(true);
    // di dalam jangkauan → bukan jenuh
    expect(lookupCumulativePosPoint(50, 'ideal')!.saturated).toBe(false);
    expect(lookupCumulativePosLine(15, 'normal')!.saturated).toBe(false);
    // batas metadata
    expect(CUMULATIVE_POS_LIMITS['N-11'].axisMaxEffort).toBe(100);
    expect(CUMULATIVE_POS_LIMITS['N-12'].measuredMax.normal).toBeCloseTo(19.5, 6);
  });

  test('di luar sumbu graf → null; input negatif → error', () => {
    expect(lookupCumulativePosPoint(100.5)).toBeNull();
    expect(lookupCumulativePosLine(25.5)).toBeNull();
    expect(() => lookupCumulativePosPoint(-1)).toThrow();
  });
});

describe('PlotScene IAMSAR — layer iamsar:… + label edisi', () => {
  const input: IamsarSceneInput = {
    datum: DATUM,
    area: { lengthNm: 30, widthNm: 12, orientationDeg: 45 },
    pattern: {
      code: 'PS', trackSpacingNm: 3, speedKts: 90,
      orientationDeg: 45, lengthNm: 30, widthNm: 12,
    },
    trackLine: {
      start: { lat: 0, lng: 127 }, end: { lat: 0, lng: 128 },
      trackSpacingNm: 4, variant: 'TSR', side: 'right', speedKts: 90,
    },
    upsSheet: { scale: 30, label: 'Lembar 1' },
  };

  test('scene membawa profil & edisi; id layer sesuai konvensi', () => {
    const scene = buildIamsarPlotScene(input);
    expect(scene.profile).toBe('iamsar');
    expect(scene.edition).toBe(IAMSAR_PATTERN_EDITION);
    const ids = scene.layers.map((l) => l.id);
    expect(ids).toContain('iamsar:datum');
    expect(ids).toContain('iamsar:area');
    expect(ids).toContain('iamsar:pattern:PS');
    expect(ids).toContain('iamsar:pattern-waypoints');
    expect(ids).toContain('iamsar:csp-exit');
    expect(ids).toContain('iamsar:trackline:TSR');
    expect(ids).toContain('iamsar:ups-sheet');
    for (const l of scene.layers) {
      expect(l.edition).toBe(IAMSAR_PATTERN_EDITION);
    }
  });

  test('layer pola: kaki penyambung PS digaris putus (legIndex genap)', () => {
    const scene = buildIamsarPlotScene(input);
    const pat = scene.layers.find((l) => l.id === 'iamsar:pattern:PS')!;
    const connectors = pat.items.filter((it) => 'dashed' in it && it.dashed);
    expect(connectors.length).toBeGreaterThan(0);
    for (const it of connectors) {
      expect((it as { legIndex: number }).legIndex % 2).toBe(0);
    }
  });

  test('layer CSP/EXIT menunjuk ujung pola', () => {
    const scene = buildIamsarPlotScene(input);
    const csp = scene.layers.find((l) => l.id === 'iamsar:csp-exit')!;
    expect(csp.items).toHaveLength(2);
    const pat = scene.layers.find((l) => l.id === 'iamsar:pattern:PS')!;
    const first = pat.items[0] as { from: { lat: number } };
    const csp0 = csp.items[0] as { position: { lat: number } };
    expect(csp0.position.lat).toBeCloseTo(first.from.lat, 12);
  });

  test('input minimal (datum saja) & input tidak valid', () => {
    const scene = buildIamsarPlotScene({ datum: DATUM });
    expect(scene.layers.map((l) => l.id)).toEqual(['iamsar:datum']);
    expect(() => buildIamsarPlotScene({ datum: { lat: NaN, lng: 0 } })).toThrow();
    expect(() => buildIamsarPlotScene({
      datum: DATUM,
      pattern: { code: 'PS', trackSpacingNm: 0, speedKts: 90, orientationDeg: 0 },
    })).toThrow();
  });

  test('buildUpsScene: id layer berakhiran :ups', () => {
    const ups = buildIamsarUpsScene({ datum: DATUM, upsSheet: { scale: 30, label: 'L1' } });
    expect(ups.layers.every((l) => l.id.endsWith(':ups'))).toBe(true);
  });

  test('profil iamsar memuat builder scene (antarmuka Tahap 4 terisi)', () => {
    expect(typeof iamsarProfile.buildPlotScene).toBe('function');
    expect(typeof iamsarProfile.buildUpsScene).toBe('function');
    const scene = iamsarProfile.buildPlotScene!(input) as ReturnType<typeof buildIamsarPlotScene>;
    expect(scene.profile).toBe('iamsar');
    expect(scene.layers.length).toBeGreaterThan(1);
  });
});
