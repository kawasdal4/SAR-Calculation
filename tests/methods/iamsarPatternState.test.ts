/**
 * W3 — Uji logika murni panel Pola & Plotting IAMSAR (iamsarPatternState):
 * pola geometrik §5.5, track line §5.6, scene plotting, validasi input.
 *
 * Nilai acuan = engine tests/methods/iamsarPatterns.test.ts (golden §5.5/
 * §5.6) — panel diuji pada rantan default-nya: PS 30×12 NM, 45°, S 3 NM,
 * laju 6 kts pada datum 3.55N 127.35E; TSR jalur 3.55/127.35 → 4.55/128.35.
 */
import { describe, expect, test } from 'bun:test';
import {
  buildSceneInput,
  computeIamsarPattern,
  IAMSAR_PATTERN_DEFAULTS,
  PATTERN_EDITION,
  type IamsarPatternInputs,
} from '../../src/lib/sar/iamsarPatternState';

describe('W3 — buildSceneInput (validasi tanpa nilai karangan)', () => {
  test('default PS valid: datum + pattern lengkap', () => {
    const s = buildSceneInput(IAMSAR_PATTERN_DEFAULTS);
    expect(s).not.toBeNull();
    expect(s!.datum.lat).toBeCloseTo(3.55, 6);
    expect(s!.datum.lng).toBeCloseTo(127.35, 6);
    expect(s!.pattern!.code).toBe('PS');
    expect(s!.pattern!.lengthNm).toBe(30);
    expect(s!.pattern!.widthNm).toBe(12);
    expect(s!.pattern!.orientationDeg).toBe(45);
    expect(s!.pattern!.trackSpacingNm).toBe(3);
    expect(s!.pattern!.speedKts).toBe(6);
  });

  test('VS mengisi sektor; SS tanpa lebar; trackline memakai jalur', () => {
    const vs = buildSceneInput({ ...IAMSAR_PATTERN_DEFAULTS, code: 'VS' });
    expect(vs!.pattern!.sectorAngleDeg).toBe(120);
    expect(vs!.pattern!.sectorLegLengthNm).toBe(15);
    expect(vs!.pattern!.sectorLegCount).toBe(3);
    expect(vs!.pattern!.turnDirection).toBe('right');
    expect(vs!.pattern!.widthNm).toBeUndefined();

    const ss = buildSceneInput({ ...IAMSAR_PATTERN_DEFAULTS, code: 'SS' });
    expect(ss!.pattern!.lengthNm).toBe(30);
    expect(ss!.pattern!.widthNm).toBeUndefined();

    const tl = buildSceneInput({ ...IAMSAR_PATTERN_DEFAULTS, mode: 'trackline' });
    expect(tl!.trackLine!.start.lat).toBeCloseTo(3.55, 6);
    expect(tl!.trackLine!.variant).toBe('TSR');
    expect(tl!.trackLine!.side).toBe('right');
    expect(tl!.pattern).toBeUndefined();
  });

  test('field tak valid → null (S ≤ 0, laju ≤ 0, kaki VS < 3, koordinat asing)', () => {
    expect(buildSceneInput({ ...IAMSAR_PATTERN_DEFAULTS, trackSpacingNm: '0' })).toBeNull();
    expect(buildSceneInput({ ...IAMSAR_PATTERN_DEFAULTS, speedKts: '-1' })).toBeNull();
    expect(
      buildSceneInput({ ...IAMSAR_PATTERN_DEFAULTS, code: 'VS', sectorLegCount: '2' }),
    ).toBeNull();
    expect(buildSceneInput({ ...IAMSAR_PATTERN_DEFAULTS, lat: 'tut' })).toBeNull();
    expect(
      buildSceneInput({ ...IAMSAR_PATTERN_DEFAULTS, mode: 'trackline', tlLngEnd: 'x' }),
    ).toBeNull();
  });
});

describe('W3 — computeIamsarPattern (golden §5.5 PS + §5.6 TSR)', () => {
  test('PS default: 117.00 NM, 7.80 jam, 8 waypoint, 7 kaki', () => {
    const p = computeIamsarPattern(IAMSAR_PATTERN_DEFAULTS);
    expect(p.error).toBeNull();
    expect(p.result!.code).toBe('PS');
    expect(p.result!.totalDistanceNm).toBeCloseTo(117.0, 2);
    expect(p.result!.estimatedHours).toBeCloseTo(7.8, 2);
    expect(p.result!.waypoints.length).toBe(8);
    expect(p.result!.segments.length).toBe(7);
    expect(p.result!.edition).toBe(PATTERN_EDITION);
  });

  test('scene PS: 4 layer (datum, area pola, waypoints, CSP–exit)', () => {
    const p = computeIamsarPattern(IAMSAR_PATTERN_DEFAULTS);
    expect(p.scene!.layers.map((l) => l.id)).toEqual([
      'iamsar:datum',
      'iamsar:pattern:PS',
      'iamsar:pattern-waypoints',
      'iamsar:csp-exit',
    ]);
  });

  test('TSR default: total 172.23 NM (WGS-84; bola lama 172.61), 4 waypoint (jalur + leg offset)', () => {
    const tl = computeIamsarPattern({ ...IAMSAR_PATTERN_DEFAULTS, mode: 'trackline' });
    expect(tl.error).toBeNull();
    expect(tl.result!.code).toBe('TSR');
    expect(tl.result!.totalDistanceNm).toBeCloseTo(172.23, 2);
    expect(tl.result!.waypoints.length).toBe(4);
  });

  test('input buruk → pesan jelas, tanpa throw; scene gagal → pesan', () => {
    const bad = computeIamsarPattern({ ...IAMSAR_PATTERN_DEFAULTS, trackSpacingNm: '0' });
    expect(bad.result).toBeNull();
    expect(bad.scene).toBeNull();
    expect(bad.error).toContain('tidak valid');
    // Kode geometrik tidak lewat jalur guide (TSR/TSN/OS hanya via trackline).
    const csc = computeIamsarPattern({ ...IAMSAR_PATTERN_DEFAULTS, code: 'CSC' });
    expect(csc.error).toBeNull();
    expect(csc.result!.code).toBe('CSC');
  });
});
