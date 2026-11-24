/**
 * ENGINE INTERCEPT & ESCORT (IAMSAR Vol III 2022, Section 19) — golden test.
 *
 * Angka acuan = contoh resmi panduan implementasi:
 *  - Head-on      : Sec. 19 hlm. 19-3 (25 NM, 8 kt vs 12 kt → 20 kt, 75 min, 10 NM, 15 NM).
 *  - Overtaking   : §5 panduan (30 NM, 240 vs 180 kt → 60 kt, 0.5 h, 90 NM, 120 NM).
 *  - Offset m1    : §6 panduan (180 kt east vs 240 kt 40 NM selatan → 15.12 min,
 *                   45.36 NM east, course 048.6°T, 60.47 NM).
 *  - MTTSI        : §12-13 panduan (D=600, Tmo=3.00, Dmo=232.258, T0≈34.672,
 *                   D0≈495.983, Ta1≈87.908, gap 12.487, catch-up 37.461 min).
 * Provenance: rumus closure/overtaking/MTTSI = IAMSAR verbatim; solver 2D &
 * catch-up = APP_DERIVED (diuji sebagai verifikasi silang, bukan rumus manual).
 */
import { describe, expect, test } from 'bun:test';
import {
  computeHeadOn,
  computeOvertaking,
  computeOffset,
  computeDfStep,
  computeMttsi,
  computeEscortPlan,
  buildEscortPlot,
} from '../../src/methods/iamsar/engine/escortI19';

const A_TARGET = { name: 'A — distressed', latDeg: '-2.0', lngDeg: '117.0', trackDegT: '080', gsKts: '8' };
const B_SRU = { name: 'B — SRU', latDeg: '-2.2', lngDeg: '117.1', trackDegT: '260', gsKts: '12' };

describe('escortI19 — head-on direct intercept (IAMSAR hlm. 19-2/19-3)', () => {
  test('contoh IAMSAR: 25 NM, 8 kt vs 12 kt → closure 20, 1.25 h, target 10 NM, SRU 15 NM', () => {
    const r = computeHeadOn({
      target: A_TARGET,
      sru: B_SRU,
      separationOverrideNm: '25',
      refTime: '09:00',
    });
    expect(r.ok).toBe(true);
    expect(r.closureKts).toBeCloseTo(20, 6);
    expect(r.timeHours).toBeCloseTo(1.25, 6);
    expect(r.timeMin).toBeCloseTo(75, 6);
    expect(r.distTargetNm).toBeCloseTo(10, 6);
    expect(r.distSruNm).toBeCloseTo(15, 6);
    expect(r.etaText).toBe('10:15');
    // trace substitusi lengkap + provenance IAMSAR
    expect(r.trace.some((s) => /20/.test(s.expr) && s.provenance === 'IAMSAR_FORMULA')).toBe(true);
  });

  test('track tidak reciprocal → peringatan metode (hlm. 19-2)', () => {
    const r = computeHeadOn({
      target: { ...A_TARGET, trackDegT: '080' },
      sru: { ...B_SRU, trackDegT: '150' },
      separationOverrideNm: '25',
    });
    expect(r.ok).toBe(true);
    expect(r.error).toContain('reciprocal');
  });

  test('posisi tanpa override → jarak geodesik dipakai (trace geodesik)', () => {
    const r = computeHeadOn({ target: A_TARGET, sru: B_SRU });
    expect(r.ok).toBe(true);
    expect(r.separationNm).toBeGreaterThan(0);
    expect(r.trace.some((s) => s.expr.includes('upsInverse'))).toBe(true);
  });
});

describe('escortI19 — overtaking (IAMSAR hlm. 19-3/19-4)', () => {
  test('contoh simulasi: gap 30 NM, SRU 240 vs target 180 → 60 kt, 0.5 h, 90/120 NM', () => {
    const r = computeOvertaking({
      target: { ...A_TARGET, trackDegT: '090', gsKts: '180' },
      sru: { ...B_SRU, trackDegT: '090', gsKts: '240' },
      separationOverrideNm: '30',
    });
    expect(r.ok).toBe(true);
    expect(r.closureKts).toBeCloseTo(60, 6);
    expect(r.timeHours).toBeCloseTo(0.5, 6);
    expect(r.timeMin).toBeCloseTo(30, 6);
    expect(r.distTargetNm).toBeCloseTo(90, 6);
    expect(r.distSruNm).toBeCloseTo(120, 6);
    expect(r.trace.some((s) => s.label.startsWith('Check gap'))).toBe(true);
  });

  test('GS SRU ≤ GS target → tidak ada intercept, tanpa waktu negatif (aturan §5)', () => {
    const r = computeOvertaking({
      target: { ...A_TARGET, trackDegT: '090', gsKts: '240' },
      sru: { ...B_SRU, trackDegT: '090', gsKts: '240' },
      separationOverrideNm: '30',
    });
    expect(r.ok).toBe(false);
    expect(r.error).toContain('Overtaking tidak dapat dicapai');
    expect(r.timeHours).toBeNull();
    expect(r.timeMin).toBeNull();
  });
});

describe('escortI19 — offset/beam-on method 1 (IAMSAR hlm. 19-4/19-5)', () => {
  // Contoh panduan §6: target 180 kt ke Timur dari (0,0); SRU 240 kt di (0,-40)
  // → t = 0.25198 h = 15.12 min; target 45.36 NM east; course 048.6°T; 60.47 NM.
  const target = { name: 'A', latDeg: '0', lngDeg: '0', trackDegT: '090', gsKts: '180' };
  const sru = { name: 'B', latDeg: '-0.6666667', lngDeg: '0', trackDegT: '090', gsKts: '240' }; // 40 NM selatan

  test('solver 2D (APP_DERIVED): t, jarak, course sesuai contoh panduan', () => {
    const r = computeOffset({ target, sru, sruTasKts: '240' });
    expect(r.ok).toBe(true);
    expect(r.methodLabel).toBe('method 1 (tanpa angin)');
    expect(r.solver.possible).toBe(true);
    expect(r.solver.timeHours).toBeCloseTo(0.25198, 4);
    expect(r.solver.timeMin).toBeCloseTo(15.12, 1);
    expect(r.solver.distSruNm).toBeCloseTo(60.47, 1);
    expect(r.solver.interceptCourseDeg).toBeCloseTo(48.6, 0);
    // Intercept = 45.36 NM east of target start → lat tetap 0 (east), lng ≈ 45.356/60
    expect(r.solver.interceptPos?.lat).toBeCloseTo(0, 3);
    expect(r.solver.interceptPos?.lng).toBeCloseTo(0.7559, 3);
  });

  test('konstruksi grafis X-Y-W-D menghasilkan D ≈ titik solver (IAMSAR grafis)', () => {
    const r = computeOffset({ target, sru, sruTasKts: '240' });
    expect(r.construction.X).toBeDefined();
    expect(r.construction.W).toBeDefined();
    expect(r.construction.D).toBeDefined();
    expect(r.construction.interceptPos).toBeDefined();
    // D = (45.356, 0) datar → lng ≈ 0.7559, lat ≈ 0
    expect(r.construction.interceptPos?.lat).toBeCloseTo(0, 2);
    expect(r.construction.interceptPos?.lng).toBeCloseTo(0.7559, 2);
    expect(r.construction.timeMin).toBeCloseTo(15.12, 0);
    // Provenance trace: konstruksi = IAMSAR_FORMULA, solver = APP_DERIVED
    expect(r.trace.some((s) => s.label.includes('Konstruksi grafis m1') && s.provenance === 'IAMSAR_FORMULA')).toBe(true);
    expect(r.trace.some((s) => s.provenance === 'APP_DERIVED')).toBe(true);
  });
});

describe('escortI19 — offset method 2 dengan angin (hlm. 19-5..19-7)', () => {
  test('LCB + vektor angin TO + TAS arc → course/GS + total = en-route + closure lead', () => {
    const r = computeOffset({
      target: { name: 'A', latDeg: '-5.0', lngDeg: '110.0', trackDegT: '090', gsKts: '180' },
      sru: { name: 'B', latDeg: '-5.4', lngDeg: '109.4', trackDegT: '090', gsKts: '220' },
      sruTasKts: '240',
      wind: { dirFromDegT: '270', speedKts: '30' },
      leadMin: '10',
    });
    expect(r.methodLabel).toBe('method 2 (dengan angin)');
    // Konstruksi: C (lead), D (DR 1 jam), F (downwind), G (arc ∩ LCB2)
    expect(r.construction.C).toBeDefined();
    expect(r.construction.D).toBeDefined();
    expect(r.construction.F).toBeDefined();
    // F harus di sisi downwind (dari 270°T → TO 090°T = ke timur dari B)
    expect(r.construction.F?.lng).toBeGreaterThan(-5.4 * 0 + 109.4);
    // Total waktu = en-route + closure lead (IAMSAR: dijumlahkan)
    if (r.construction.enRouteMin !== undefined && r.construction.closureLeadMin !== undefined) {
      expect(r.construction.timeMin).toBeCloseTo(r.construction.enRouteMin + r.construction.closureLeadMin, 6);
    }
    // Trace angin membedakan FROM vs TO
    expect(r.trace.some((s) => s.expr.includes('+ 180'))).toBe(true);
  });
});

describe('escortI19 — metode 3 DF (hlm. 19-7)', () => {
  test('bearing naik → course + 2×Δbearing (magnetik)', () => {
    const r = computeDfStep({ prevBearingMag: '050', currentBearingMag: '055', currentCourseMag: '045' });
    expect(r.ok).toBe(true);
    expect(r.direction).toBe('naik');
    expect(r.bearingChangeDeg).toBeCloseTo(5, 6);
    expect(r.suggestedCourseMag).toBeCloseTo(55, 6); // 45 + 2×5
    expect(r.procedure.some((p) => p.includes('45°'))).toBe(true);
  });

  test('bearing turun → course − 2×Δbearing', () => {
    const r = computeDfStep({ prevBearingMag: '050', currentBearingMag: '046', currentCourseMag: '060' });
    expect(r.direction).toBe('turun');
    expect(r.suggestedCourseMag).toBeCloseTo(52, 6); // 60 − 2×4
  });
});

describe('escortI19 — MTTSI (IAMSAR hlm. 19-8..19-10, contoh §12-13 panduan)', () => {
  const base = {
    dNm: '600',
    tasSruKts: '170',
    tasTargetKts: '200',
    vbKts: '180',
    va1Kts: '150',
    va2Kts: '160',
    maxEnduranceH: '4.00',
    reserveTimeH: '0.75',
    onSceneTimeH: '0.25',
    eligibility: { noImmediateDanger: true, sameAerodrome: true, accuratePosition: true },
  };

  test('langkah 1-5 verbatim: Tmo, Dmo, T0, D0, Ta1 sesuai contoh panduan', () => {
    const r = computeMttsi(base);
    expect(r.ok).toBe(true);
    expect(r.tmoH).toBeCloseTo(3.0, 6);
    expect(r.dmoNm).toBeCloseTo(232.258, 2);
    expect(r.beyondDmo).toBe(true);
    expect(r.t0Min).toBeCloseTo(34.672, 1);
    expect(r.launchImmediately).toBe(false);
    expect(r.t1UsedMin).toBeCloseTo(34.672, 1);
    expect(r.d0Nm).toBeCloseTo(495.983, 2);
    expect(r.ta1Min).toBeCloseTo(87.908, 1);
  });

  test('pemeriksaan turn & catch-up (§13): gap 12.487, 37.461 min, meet ≈119.875 NM', () => {
    const r = computeMttsi(base);
    expect(r.turn).not.toBeNull();
    expect(r.turn?.sruOutDistNm).toBeCloseTo(219.771, 1);
    expect(r.turn?.targetDistFromAeroNm).toBeCloseTo(232.258, 1);
    expect(r.turn?.gapAtTurnNm).toBeCloseTo(12.487, 1);
    expect(r.catchUp?.timeMin).toBeCloseTo(37.461, 1);
    expect(r.catchUp?.meetDistFromAeroNm).toBeCloseTo(119.875, 1);
    expect(r.remaining?.targetMin).toBeCloseTo(77.419, 1);
    expect(r.remaining?.sruMin).toBeCloseTo(82.414, 1);
    // Catch-up diberi label APP_DERIVED (bukan persamaan IAMSAR)
    expect(r.trace.some((s) => s.label.includes('Catch-up') && s.provenance === 'APP_DERIVED')).toBe(true);
  });

  test('T0 negatif → launch immediately, T1=0, D0=D (catatan hlm. 19-9)', () => {
    const r = computeMttsi({ ...base, dNm: '300' });
    expect(r.ok).toBe(true);
    expect(r.beyondDmo).toBe(true);
    expect(r.t0Min).toBeLessThan(0);
    expect(r.launchImmediately).toBe(true);
    expect(r.t1UsedMin).toBe(0);
    expect(r.d0Nm).toBeCloseTo(300, 3);
  });

  test('syarat TAS gagal → MTTSI tidak dijalankan (hlm. 19-8 syarat 3)', () => {
    const r = computeMttsi({ ...base, tasSruKts: '220' });
    expect(r.ok).toBe(false);
    expect(r.failedCriteria.length).toBeGreaterThan(0);
    expect(r.failedCriteria[0]).toContain('TAS');
    expect(r.tmoH).toBeNull();
  });

  test('syarat tidak dikonfirmasi → gagal dengan daftar kriteria persis', () => {
    const r = computeMttsi({ ...base, eligibility: { noImmediateDanger: false, sameAerodrome: true, accuratePosition: false } });
    expect(r.ok).toBe(false);
    expect(r.failedCriteria.length).toBe(2);
  });
});

describe('escortI19 — escort plan ETA & fuel terpisah (panduan §9)', () => {
  test('Σ leg, waktu, ETA, fuel margin & reserve fail', () => {
    const r = computeEscortPlan({
      legs: [
        { name: 'P→Aero', distNm: '120', gsKts: '160' },
        { name: 'Aero orbit', distNm: '30', gsKts: '150' },
      ],
      targetFuel: { usable: '8000', burnPerH: '1800', reserve: '1200', unit: 'kg' },
      sruFuel: { usable: '2000', burnPerH: '500', reserve: '400', unit: 'kg' },
      interceptMin: 75,
      refTime: '10:15',
    });
    expect(r.ok).toBe(true);
    expect(r.escortDistNm).toBeCloseTo(150, 6);
    // 120/160 h + 30/150 h = 0.75 + 0.2 = 0.95 h = 57 min
    expect(r.escortTimeMin).toBeCloseTo(57, 6);
    expect(r.targetEtaText).toBe('12:27'); // 10:15 + (75 intercept + 57 escort) = 132 min
    // target: 1800×(132/60=2.2h)=3960 → remaining 4040 → margin 2840
    expect(r.targetFuel?.used).toBeCloseTo(3960, 6);
    expect(r.targetFuel?.margin).toBeCloseTo(2840, 6);
    // SRU: 500×2.2=1100 → remaining 900 → margin 500
    expect(r.sruFuel?.margin).toBeCloseTo(500, 6);
  });

  test('reserve tidak terpenuhi → reserveFail (peringatan operasional, §17)', () => {
    const r = computeEscortPlan({
      legs: [{ name: 'leg', distNm: '300', gsKts: '150' }],
      targetFuel: { usable: '1000', burnPerH: '800', reserve: '500', unit: 'kg' },
      sruFuel: { usable: '1000', burnPerH: '800', reserve: '500', unit: 'kg' },
      interceptMin: 0,
    });
    expect(r.targetFuel?.reserveFail).toBe(true);
  });
});

describe('escortI19 — builder plot UPS (panduan §15 disiplin label)', () => {
  test('head-on: A, B, P + segmen track berlabel', () => {
    const ho = computeHeadOn({ target: A_TARGET, sru: B_SRU, separationOverrideNm: '25', refTime: '09:00' });
    const plot = buildEscortPlot({ method: 'head-on', target: A_TARGET, sru: B_SRU, headOn: ho });
    const ids = plot.points.map((p) => p.id);
    expect(ids).toContain('esc-a');
    expect(ids).toContain('esc-b');
    expect(ids).toContain('esc-p');
    expect(plot.segs.length).toBeGreaterThanOrEqual(2);
    expect(plot.segs.some((s) => s.name?.includes('Track target'))).toBe(true);
  });

  test('MTTSI: O, turn point, target saat turn, gap, track target menuju aerodrome', () => {
    const mttsi = computeMttsi({
      dNm: '600', tasSruKts: '170', tasTargetKts: '200', vbKts: '180',
      va1Kts: '150', va2Kts: '160', maxEnduranceH: '4.00', reserveTimeH: '0.75', onSceneTimeH: '0.25',
      eligibility: { noImmediateDanger: true, sameAerodrome: true, accuratePosition: true },
    });
    const plot = buildEscortPlot({
      method: 'mttsi',
      target: { ...A_TARGET, latDeg: '7.8', lngDeg: '117.1', trackDegT: '180', gsKts: '180' }, // ±600 NM utara aerodrome
      sru: B_SRU,
      aeroOrigin: { lat: -2.2, lng: 117.1 },
      mttsi,
    });
    const ids = plot.points.map((p) => p.id);
    expect(ids).toContain('esc-o');
    expect(ids).toContain('esc-turn');
    expect(ids).toContain('esc-tturn');
    expect(plot.segs.some((s) => s.key === 'esc-gap')).toBe(true);
    expect(plot.segs.some((s) => s.name?.toLowerCase().includes('turn back'))).toBe(true);
  });
});
