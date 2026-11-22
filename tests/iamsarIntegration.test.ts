/**
 * 6J — UJI INTEGRASI IAMSAR: skenario ENV-01…ENV-12 (matriks
 * environment/asset) + rantai penuh
 * angin → leeway → arus → datum → TPE → endurance → sweep width → effort →
 * alokasi (fs/Ro/Ao/C0/S0) → pola (PS) → POD/POS.
 *
 * Definisi ENV (belum ada di dokumen; ditetapkan 2026-11-21 mengikuti
 * dimensi anti-salah-pakai di docs/IAMSAR_INVENTORY.md §7): 12 skenario =
 * targetEnvironment × platform × sensor × movementPhase × tipe datum.
 * Gerbang applicability = src/methods/iamsar/applicability.ts.
 *
 * Semua fungsi hitung = engine 6C–6H yang sudah punya uji golden App. Q
 * (tests/methods/*) — di sini diuji KETERHUBUNGAN hulu→hilir + gerbang
 * anti-salah-pakai, bukan angka baru.
 */
import { describe, expect, test } from 'bun:test';
import {
  assessMarineWorksheetApplicability,
  assertMarineChainAllowed,
  type EnvScenario,
} from '../src/methods/iamsar/applicability';
import { computeMarineDatum } from '../src/methods/iamsar/datum';
import {
  computeCorrectedSweepWidthNm,
  lookupFwN7,
  lookupFsN8,
  lookupWuN4,
} from '../src/methods/iamsar/sweepWidthN';
import {
  computeCoverageFactorParallelSweep,
  computeCumulativeRelativeEffort,
  computeEffortFactor,
  computeOptimalCoverageFactor,
  computeOptimalSearchAreaNm2,
  computeOptimalSearchRadiusNm,
  computeOptimalTrackSpacingNm,
  computePodNormal,
  computePos,
  computeRelativeEffort,
  computeSearchEffortNm2,
  computeSearchEnduranceH,
  computeTotalAvailableEffortNm2,
  updatePocAfterUnsuccessfulSearch,
  lookupOptimalSearchFactorLine,
  lookupOptimalSearchFactorPoint,
} from '../src/methods/iamsar/podEffort';
import { computeIamsarLeewayVector } from '../src/methods/iamsar/leewayN';
import { buildIamsarSearchPattern } from '../src/methods/iamsar/patternsN';

// ---------------------------------------------------------------------
// Matriks ENV-01…ENV-12 (dimensi anti-salah-pakai)
// ---------------------------------------------------------------------

type DatumKind = 'single' | 'leeway-divergence' | 'line';

interface EnvCase extends EnvScenario {
  judul: string;
  datumKind: DatumKind;
  /** Objek Tabel N-4 (visual laut). */
  objectN4?: string;
  leewayEntryId?: string;
  visNm: number;
  altitudeFt?: number;
  windKts: number;
  downwindDirDeg: number;
  twc: { dirDegT: number; speedKts: number; errorKts: number };
  driftIntervalHours: number;
  onSceneH: number;
  daylightH: number;
  facilities: Array<{ name: string; speedKts: number; platform: 'fixed-wing' | 'helicopter' | 'vessel' }>;
  /** ENV-12: cumulative relative effort dari pencarian sebelumnya. */
  previousZrc?: number;
  /** Jarak DR sejak fix (komponen error posisi awal); default 120 NM. */
  drDistanceNm?: number;
  /** ENV-06: posisi splash hasil ADW sebagai posisi awal. */
  startPos?: { lat: number; lng: number };
}

const ENV_CASES: EnvCase[] = [
  {
    id: 'ENV-01', judul: 'Liferaft 6 orang, drift laut, pesawat visual, datum leeway divergence',
    targetEnvironment: 'sea', platform: 'fixed-wing', sensor: 'visual', movementPhase: 'drifting',
    datumKind: 'leeway-divergence', objectN4: 'liferaft-6',
    leewayEntryId: 'n2-no-ballast-canopy-unknown', visNm: 15,
    windKts: 20, downwindDirDeg: 90,
    twc: { dirDegT: 57, speedKts: 1.86, errorKts: 0.42 },
    driftIntervalHours: 18.75, onSceneH: 6, daylightH: 8,
    facilities: [{ name: 'B-1712', speedKts: 150, platform: 'fixed-wing' }],
  },
  {
    id: 'ENV-02', judul: 'KM 24 m underway (DR track), SRU kapal, datum single point',
    targetEnvironment: 'sea', platform: 'vessel', sensor: 'visual', movementPhase: 'underway',
    datumKind: 'single', objectN4: 'boat-24m', visNm: 10,
    windKts: 12, downwindDirDeg: 45,
    twc: { dirDegT: 30, speedKts: 1.0, errorKts: 0.3 },
    driftIntervalHours: 12, onSceneH: 10, daylightH: 12,
    facilities: [{ name: 'KRI NALA', speedKts: 18, platform: 'vessel' }],
  },
  {
    id: 'ENV-03', judul: 'Orang di air (PIW), heli visual, datum single point',
    targetEnvironment: 'sea', platform: 'helicopter', sensor: 'visual', movementPhase: 'drifting',
    datumKind: 'single', objectN4: 'piw', visNm: 5,
    windKts: 10, downwindDirDeg: 90,
    twc: { dirDegT: 60, speedKts: 0.8, errorKts: 0.3 },
    driftIntervalHours: 3, onSceneH: 2, daylightH: 6,
    facilities: [{ name: 'HELI SAR', speedKts: 120, platform: 'helicopter' }],
  },
  {
    id: 'ENV-04', judul: 'Wreckage pesawat >5700 kg di laut, radar fixed-wing (visual lookup DITOLAK — AT-17)',
    targetEnvironment: 'sea', platform: 'fixed-wing', sensor: 'radar', movementPhase: 'drifting',
    datumKind: 'single', visNm: 20,
    windKts: 15, downwindDirDeg: 120,
    twc: { dirDegT: 45, speedKts: 1.2, errorKts: 0.4 },
    driftIntervalHours: 10, onSceneH: 5, daylightH: 9,
    facilities: [{ name: 'B-1712', speedKts: 150, platform: 'fixed-wing' }],
  },
  {
    id: 'ENV-05', judul: 'Pendaki hilang di darat — marine worksheet DITOLAK',
    targetEnvironment: 'land', platform: 'fixed-wing', sensor: 'visual',
    movementPhase: 'stationary-on-land', datumKind: 'single', visNm: 10,
    windKts: 5, downwindDirDeg: 0,
    twc: { dirDegT: 0, speedKts: 0, errorKts: 0 },
    driftIntervalHours: 0, onSceneH: 4, daylightH: 6,
    facilities: [{ name: 'B-1712', speedKts: 150, platform: 'fixed-wing' }],
  },
  {
    id: 'ENV-06', judul: 'Pesawat jatuh — parasut descent → splash → drift laut',
    targetEnvironment: 'sea', platform: 'fixed-wing', sensor: 'visual',
    movementPhase: 'parachute-descent', datumKind: 'single', objectN4: 'piw', visNm: 15,
    windKts: 18, downwindDirDeg: 80,
    twc: { dirDegT: 50, speedKts: 1.0, errorKts: 0.35 },
    driftIntervalHours: 6, onSceneH: 4, daylightH: 7,
    facilities: [{ name: 'B-1712', speedKts: 150, platform: 'fixed-wing' }],
    // Posisi splash hasil ADW B.1–B.13 (input langsung ke rantai marine).
    startPos: { lat: 3.4, lng: 127.5 },
  },
  {
    id: 'ENV-07', judul: 'CFV tipe tak diketahui (div 50°) — SR > 4 → widely diverging',
    targetEnvironment: 'sea', platform: 'fixed-wing', sensor: 'visual', movementPhase: 'drifting',
    datumKind: 'leeway-divergence', objectN4: 'boat-12m',
    leewayEntryId: 'n3-cfv-unknown-type', visNm: 20,
    windKts: 30, downwindDirDeg: 90,
    twc: { dirDegT: 90, speedKts: 0.5, errorKts: 0.2 },
    driftIntervalHours: 24, onSceneH: 2, daylightH: 6,
    facilities: [{ name: 'HELI SAR', speedKts: 120, platform: 'helicopter' }],
    drDistanceNm: 20,
  },
  {
    id: 'ENV-08', judul: 'Line datum (reverse drift), L = 30 NM, kapal SRU',
    targetEnvironment: 'sea', platform: 'vessel', sensor: 'visual', movementPhase: 'underway',
    datumKind: 'line', objectN4: 'boat-12m', visNm: 15,
    windKts: 10, downwindDirDeg: 30,
    twc: { dirDegT: 30, speedKts: 1.0, errorKts: 0.3 },
    driftIntervalHours: 8, onSceneH: 10, daylightH: 11,
    facilities: [{ name: 'KRI NALA', speedKts: 18, platform: 'vessel' }],
  },
  {
    id: 'ENV-09', judul: 'Pencarian malam sensor IR — visual table conditional, POD N-10 ditolak',
    targetEnvironment: 'sea', platform: 'helicopter', sensor: 'ir', movementPhase: 'drifting',
    datumKind: 'single', objectN4: 'liferaft-6', visNm: 10,
    windKts: 15, downwindDirDeg: 90,
    twc: { dirDegT: 45, speedKts: 0.9, errorKts: 0.3 },
    driftIntervalHours: 6, onSceneH: 3, daylightH: 2,
    facilities: [{ name: 'HELI SAR', speedKts: 120, platform: 'helicopter' }],
  },
  {
    id: 'ENV-10', judul: 'Endurance terbatas — T = 85% × min(on-scene, daylight)',
    targetEnvironment: 'sea', platform: 'vessel', sensor: 'visual', movementPhase: 'drifting',
    datumKind: 'single', objectN4: 'liferaft-4', visNm: 10,
    windKts: 10, downwindDirDeg: 60,
    twc: { dirDegT: 30, speedKts: 0.8, errorKts: 0.3 },
    driftIntervalHours: 5, onSceneH: 6, daylightH: 2,
    facilities: [{ name: 'KN TERATAI', speedKts: 12, platform: 'vessel' }],
  },
  {
    id: 'ENV-11', judul: 'Dua fasilitas (pesawat + kapal) — Zta = Σ(Z per fasilitas)',
    targetEnvironment: 'sea', platform: 'fixed-wing', sensor: 'visual', movementPhase: 'drifting',
    datumKind: 'leeway-divergence', objectN4: 'liferaft-6',
    leewayEntryId: 'n2-no-ballast-canopy-unknown', visNm: 15,
    windKts: 20, downwindDirDeg: 90,
    twc: { dirDegT: 57, speedKts: 1.5, errorKts: 0.4 },
    driftIntervalHours: 12, onSceneH: 6, daylightH: 8,
    facilities: [
      { name: 'B-1712', speedKts: 150, platform: 'fixed-wing' },
      { name: 'KRI NALA', speedKts: 18, platform: 'vessel' },
    ],
  },
  {
    id: 'ENV-12', judul: 'Pencarian ke-2 — Zrc kumulatif + POC diperbarui setelah gagal',
    targetEnvironment: 'sea', platform: 'fixed-wing', sensor: 'visual', movementPhase: 'drifting',
    datumKind: 'leeway-divergence', objectN4: 'liferaft-6',
    leewayEntryId: 'n2-no-ballast-canopy-unknown', visNm: 15,
    windKts: 20, downwindDirDeg: 90,
    twc: { dirDegT: 57, speedKts: 1.86, errorKts: 0.42 },
    driftIntervalHours: 18.75, onSceneH: 6, daylightH: 8,
    facilities: [{ name: 'B-1712', speedKts: 150, platform: 'fixed-wing' }],
    previousZrc: 5.18,
  },
];

// ---------------------------------------------------------------------
// Rantai penuh (komposisi engine 6C–6G; tanpa logika baru)
// ---------------------------------------------------------------------

interface ChainOk {
  refused: false;
  verdict: ReturnType<typeof assessMarineWorksheetApplicability>;
  eNm: number;
  datumLeft: { lat: number; lng: number };
  datumRight: { lat: number; lng: number };
  ddNm: number;
  sr: number | null;
  tH: number;
  wNm: number;
  zaNm2: number;
  ztaNm2: number;
  fzNm2: number;
  zr: number;
  zrc: number;
  fsOptimal: number;
  roNm: number;
  aoNm2: number;
  co: number;
  soNm: number;
  pod: number | null;
  pos: number | null;
  patternTotalNm: number;
  patternWaypoints: number;
}

type ChainResult =
  | ChainOk
  | { refused: true; verdict: ReturnType<typeof assessMarineWorksheetApplicability>; reason?: string };

const LKP_DEFAULT = { lat: 37 + 10 / 60, lng: -(65 + 45 / 60) }; // anchor App. Q-2

function runMarineChain(s: EnvCase, pocInitial = 0.5): ChainResult {
  const verdict = assessMarineWorksheetApplicability(s);
  if (verdict.marineDatumWorksheet === 'no') return { refused: true, verdict };
  assertMarineChainAllowed(s);

  // 1) Leeway (Fig. N-2/N-3) — dua sisi untuk datum divergence.
  const lwEntry = s.leewayEntryId
    ? computeIamsarLeewayVector(s.leewayEntryId, s.windKts, s.downwindDirDeg, 'port')
    : null;
  const lwEntryR = s.leewayEntryId
    ? computeIamsarLeewayVector(s.leewayEntryId, s.windKts, s.downwindDirDeg, 'starboard')
    : null;
  const lwLeft = lwEntry
    ? { dirDegT: lwEntry.directionDeg, speedKts: lwEntry.leewaySpeedKts }
    : { dirDegT: s.downwindDirDeg, speedKts: s.windKts * 0.03 };
  const lwRight = lwEntryR
    ? { dirDegT: lwEntryR.directionDeg, speedKts: lwEntryR.leewaySpeedKts }
    : { dirDegT: s.downwindDirDeg, speedKts: s.windKts * 0.03 };

  // 2) Datum marine (App. K-13, engine 6C; ENV-06 memakai titik splash ADW).
  const datum = computeMarineDatum({
    startPos: s.startPos ?? LKP_DEFAULT,
    driftIntervalHours: s.driftIntervalHours,
    aswdVeKts: 0.3,
    twc: s.twc,
    lw: { left: lwLeft, right: lwRight, errorKts: 0.3 },
    initial: { fixErrorNm: 2.0, drRatePct: 15, drDistanceNm: s.drDistanceNm ?? 120 },
    searchFacility: { fixErrorNm: 0.1 },
  });

  // 3) Endurance (baris 6 worksheet Zta): T = 85% × min(on-scene, daylight).
  const tH = computeSearchEnduranceH(s.onSceneH, s.daylightH);
  if (tH <= 0) return { refused: true, verdict };

  // 4) Sweep width: visual N-4 (siang); koreksi fw (N-7) + fs (N-8, pesawat).
  //    ENV-09 (IR): tabel visual berlabel APPROX. RADAR → lookup visual
  //    DITOLAK fail-closed (AT-17/AT-18: N-9 adalah tabel visual DARAT,
  //    bukan radar — sensor radar wajib model radar-spesifik tersendiri).
  if (s.sensor === 'radar') {
    return { refused: true, verdict, reason: 'sensor-radar: lookup sweep width visual ditolak — wajib model radar-spesifik' };
  }
  const wu = lookupWuN4(s.objectN4!, s.visNm);
  const fw = lookupFwN7('moderate', 'other');
  const fac = s.facilities[0];
  const fs = fac.platform === 'fixed-wing'
    ? lookupFsN8('fixed-wing', s.objectN4 === 'piw' || s.objectN4 === 'person' ? 'piw' : 'ship-gt27m', 150)
    : undefined;
  const wNm = computeCorrectedSweepWidthNm(wu, fw, fs);

  // 5) Effort per fasilitas + total (App. L-2).
  const efforts = s.facilities.map((f) => computeSearchEffortNm2(f.speedKts, tH, wNm));
  const ztaNm2 = computeTotalAvailableEffortNm2(efforts);

  // 6) Alokasi (App. L-9): fz → Zr → Zrc → fs → Ro → A0 → C0 → S0.
  const eNm = datum.e.E;
  const fzNm2 = computeEffortFactor(s.datumKind === 'line' ? 'line' : 'point', eNm,
    s.datumKind === 'line' ? 30 : undefined);
  const zr = computeRelativeEffort(ztaNm2, fzNm2);
  const zrc = computeCumulativeRelativeEffort(s.previousZrc ?? 0, zr);
  const fsOptimal = s.datumKind === 'line'
    ? lookupOptimalSearchFactorLine(zrc, 'normal')!
    : lookupOptimalSearchFactorPoint(zrc, 'normal')!;
  const roNm = computeOptimalSearchRadiusNm(fsOptimal, eNm);
  const aoNm2 = computeOptimalSearchAreaNm2(
    s.datumKind === 'line' ? 'line' : s.datumKind === 'single' ? 'point' : 'leeway',
    roNm,
    s.datumKind === 'leeway-divergence'
      ? { divergenceDistanceNm: datum.ddNm }
      : s.datumKind === 'line' ? { lineLengthNm: 30 } : {},
  );
  const co = computeOptimalCoverageFactor(ztaNm2, aoNm2);
  const soNm = computeOptimalTrackSpacingNm(wNm, co);

  // 7) POD & POS — N-10 hanya visual parallel sweep (gerbang anti-salah-pakai).
  let pod: number | null = null;
  let pos: number | null = null;
  if (verdict.podGraphN10 === 'yes') {
    const c = computeCoverageFactorParallelSweep(wNm, soNm);
    pod = computePodNormal(c);
    pos = computePos(pocInitial, pod);
  }

  // 8) Pola PS pada datum kiri (engine bersama + label edisi 6G).
  const pattern = buildIamsarSearchPattern({
    code: 'PS',
    center: datum.datumLeft,
    lengthNm: 2 * roNm,
    widthNm: 2 * roNm,
    orientationDeg: s.downwindDirDeg,
    trackSpacingNm: soNm,
    startPoint: undefined,
  });

  return {
    refused: false, verdict, eNm,
    datumLeft: datum.datumLeft, datumRight: datum.datumRight,
    ddNm: datum.ddNm, sr: datum.sr ?? null,
    tH, wNm, zaNm2: efforts[0], ztaNm2, fzNm2, zr, zrc, fsOptimal,
    roNm, aoNm2, co, soNm, pod, pos,
    patternTotalNm: 'totalDistanceNm' in pattern ? (pattern.totalDistanceNm as number) : 0,
    patternWaypoints: 'waypoints' in pattern ? (pattern.waypoints as unknown[]).length : 0,
  };
}

// ---------------------------------------------------------------------
// Uji per skenario
// ---------------------------------------------------------------------

describe('Gerbang applicability ENV (anti-salah-pakai)', () => {
  test('ENV-05 (target darat) → marine worksheet NO + rantai ditolak', () => {
    const r = runMarineChain(ENV_CASES[4]);
    expect(r.refused).toBe(true);
    expect(r.verdict.marineDatumWorksheet).toBe('no');
    expect(r.verdict.reasons[0]).toContain('darat');
    expect(() => assertMarineChainAllowed(ENV_CASES[4])).toThrow();
  });

  test('ENV-04 (radar) → visual N-4 NO, POD N-10 NO, lookup visual ditolak; ENV-09 (IR) → conditional', () => {
    const radar = assessMarineWorksheetApplicability(ENV_CASES[3]);
    expect(radar.visualSweepWidthTables).toBe('no');
    expect(radar.podGraphN10).toBe('no');
    expect(radar.reasons.some((x) => x.includes('bukan radar'))).toBe(true);
    // AT-17: N-9 untuk radar ditolak — rantai tidak menghasilkan W visual.
    const chainRadar = runMarineChain(ENV_CASES[3]);
    expect(chainRadar.refused).toBe(true);
    if (chainRadar.refused) expect(chainRadar.reason).toContain('radar');
    const ir = assessMarineWorksheetApplicability(ENV_CASES[8]);
    expect(ir.visualSweepWidthTables).toBe('conditional');
    expect(ir.podGraphN10).toBe('no');
    expect(ir.reasons.some((x) => x.includes('APPROX'))).toBe(true);
  });

  test('ENV-06 (parasut) → conditional: splash ADW dulu, baru drift laut', () => {
    const v = assessMarineWorksheetApplicability(ENV_CASES[5]);
    expect(v.marineDatumWorksheet).toBe('conditional');
    expect(v.reasons[0]).toContain('ADW');
  });

  test('sepuluh skenario lain → marine worksheet yes (ENV-06 conditional)', () => {
    for (const c of ENV_CASES) {
      if (c.id === 'ENV-05') continue;
      const v = assessMarineWorksheetApplicability(c).marineDatumWorksheet;
      if (c.id === 'ENV-06') expect(v).toBe('conditional');
      else expect(v).toBe('yes');
    }
  });
});

describe('Rantai penuh ENV-01…ENV-12', () => {
  const results = new Map<string, ChainResult>();
  for (const c of ENV_CASES) results.set(c.id, runMarineChain(c));

  const ok = (id: string) => {
    const r = results.get(id)!;
    if (r.refused) throw new Error(`${id} harus lolos gerbang`);
    return r;
  };

  test('ENV-01 — rantai penuh leeway divergence + invarian hilir', () => {
    const r = ok('ENV-01');
    // Nilai kertas App. Q (E 31.65/DD 37.5) terikat di unit test 6C dengan
    // vektor leeway kertas; rantai ENV-01 memakai entri graf N-2 (div 30°)
    // sehingga besarnya berbeda — yang diuji: konsistensi rantai.
    expect(r.eNm).toBeGreaterThan(20);
    expect(r.eNm).toBeLessThan(26);
    expect(r.ddNm).toBeGreaterThan(10);
    expect(r.ddNm).toBeLessThan(25);
    expect(r.sr!).toBeGreaterThan(0);
    expect(r.sr!).toBeLessThan(4);
    // T = 85% × 6 = 5.1 h (on-scene < daylight).
    expect(r.tH).toBeCloseTo(5.1, 10);
    // Rantai hilir monotone & konsisten.
    expect(r.wNm).toBeGreaterThan(0);
    expect(r.ztaNm2).toBeGreaterThan(0);
    expect(r.aoNm2).toBeCloseTo(4 * r.roNm * r.roNm + 2 * r.roNm * r.ddNm, 6);
    expect(r.soNm).toBeCloseTo(r.wNm / r.co, 6);
    expect(r.pod!).toBeGreaterThan(0);
    // §4.6.15(a): POS = POC × POD (joint probability), POC awal 0.5.
    expect(r.pos!).toBeCloseTo(0.5 * r.pod!, 10);
    expect(r.patternWaypoints).toBeGreaterThan(2);
    expect(r.patternTotalNm).toBeGreaterThan(2 * r.roNm);
  });

  test('ENV-02 — kapal SRU, single point: tanpa DD/SR divergence', () => {
    const r = ok('ENV-02');
    expect(r.ddNm).toBeGreaterThanOrEqual(0);
    expect(r.aoNm2).toBeCloseTo(4 * r.roNm * r.roNm, 6); // A0 = 4Ro² (point)
    expect(r.tH).toBeCloseTo(8.5, 10); // 85% × 10
  });

  test('ENV-03 — PIW: sweep width kecil (tabel N-4 piw)', () => {
    const r = ok('ENV-03');
    expect(r.wNm).toBeLessThan(2);
    expect(r.tH).toBeCloseTo(1.7, 10); // 85% × 2
  });

  test('ENV-04 — radar: rantai DITOLAK fail-closed (AT-17 — visual N-lookup bukan tabel radar)', () => {
    const r = results.get('ENV-04')!;
    expect(r.refused).toBe(true);
    if (r.refused) {
      expect(r.verdict.visualSweepWidthTables).toBe('no');
      expect(r.verdict.podGraphN10).toBe('no');
      expect(r.reason).toContain('radar');
    }
  });

  test('ENV-06 — splash ADW sebagai posisi awal rantai marine', () => {
    const r = ok('ENV-06');
    // Datum harus dekat splash (3.4N 127.5E), bukan anchor App. Q Atlantik.
    expect(Math.abs(r.datumLeft.lat - 3.4)).toBeLessThan(1.5);
    expect(Math.abs(r.datumLeft.lng - 127.5)).toBeLessThan(1.5);
    expect(r.pod).not.toBeNull();
  });

  test('ENV-07 — SR > 4 → cabang widely diverging datum', () => {
    const r = ok('ENV-07');
    expect(r.sr!).toBeGreaterThan(4);
  });

  test('ENV-08 — line datum: fz = E·L, A0 = 2·Ro·L, graf fs garis', () => {
    const r = ok('ENV-08');
    expect(r.fzNm2).toBeCloseTo(r.eNm * 30, 6);
    expect(r.aoNm2).toBeCloseTo(2 * r.roNm * 30, 6);
    expect(r.zr).toBeGreaterThan(0);
  });

  test('ENV-09 — IR: rantai jalan, POD null + alasan estimasi', () => {
    const r = ok('ENV-09');
    expect(r.pod).toBeNull();
    expect(r.verdict.reasons.some((x) => x.toLowerCase().includes('model'))).toBe(true);
    expect(r.soNm).toBeGreaterThan(0);
  });

  test('ENV-10 — T = 85% × min(6, 2) = 1.7 h (gerbang daylight)', () => {
    const r = ok('ENV-10');
    expect(r.tH).toBeCloseTo(1.7, 10);
  });

  test('ENV-11 — dua fasilitas: Zta = Z1 + Z2', () => {
    const r = ok('ENV-11');
    expect(r.ztaNm2).toBeGreaterThan(r.zaNm2);
    // Pesawat 150 kt vs kapal 18 kt pada W sama: rasio effort = rasio speed.
    const ratio = r.ztaNm2 / r.zaNm2;
    expect(ratio).toBeCloseTo((150 + 18) / 150, 6);
  });

  test('ENV-12 — pencarian ke-2: Zrc kumulatif, fs naik, POC diperbarui', () => {
    const r1 = ok('ENV-01');
    const r2 = ok('ENV-12');
    expect(r2.zrc).toBeCloseTo(5.18 + r2.zr, 6);
    expect(r2.zrc).toBeGreaterThan(r2.zr);
    // fs optimal naik terhadap Zrc (kurva naik) → Ro juga naik pada E sama.
    expect(r2.fsOptimal).toBeGreaterThanOrEqual(r1.fsOptimal);
    expect(r2.roNm).toBeGreaterThanOrEqual(r1.roNm);
    // POC setelah pencarian gagal (pod1): POC' = POC × (1 - POD).
    const poc2 = updatePocAfterUnsuccessfulSearch(0.5, r1.pod!);
    expect(poc2).toBeLessThan(0.5);
    // POS pencarian ke-2 = POC tersisa × POD ke-2 (§4.6.15(a)).
    const pos2 = computePos(poc2, r2.pod!);
    expect(pos2).toBeCloseTo(poc2 * r2.pod!, 10);
  });

  test('invarian rantai untuk semua skenario yang lolos gerbang', () => {
    for (const c of ENV_CASES) {
      const r = results.get(c.id)!;
      if (r.refused) continue;
      expect(r.eNm).toBeGreaterThan(0);
      expect(r.tH).toBeGreaterThan(0);
      expect(r.wNm).toBeGreaterThan(0);
      expect(r.ztaNm2).toBeGreaterThan(0);
      expect(r.aoNm2).toBeGreaterThan(0);
      expect(r.co).toBeGreaterThan(0);
      expect(r.soNm).toBeGreaterThan(0);
      expect(r.patternWaypoints).toBeGreaterThan(2);
    }
  });
});
