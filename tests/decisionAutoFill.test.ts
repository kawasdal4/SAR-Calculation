/**
 * TEST AUTO-FILL KEPUTUSAN IAMSAR (src/methods/iamsar/decisionAutoFill.ts).
 *
 * Yang diuji (semua fail-closed, tanpa angka rekaan):
 *  - Jenis datum dari kondisi engine: base line → 'line'; DD > 0 → 'leeway';
 *    datum tunggal → 'point'.
 *  - Kondisi sweep width (fsMode) dari ASWDVe + TAF alut udara (App. N).
 *  - Bentuk area leeway dari aturan DD vs 4E (App. L-12 Fig L-2/L-3).
 *  - Kemiringan pola dari orientasi area / arah LKP → Titik Datum.
 *  - Garis rute transit Tr Go / Tr Back (jarak, arah, menit, tanpa nilai
 *    rekaan; jarak nol → null).
 *  - buildIamsarAutoFillSuggestions: hanya field KOSONG yang disarankan —
 *    nilai planner TIDAK ditimpa; sub-area per SRU (A = V×T×S); ETA dari
 *    waktu keberangkatan + Tr Go; departure/return/V transit dari Alokasi
 *    Aset; mode Operation Group dari jumlah SRU.
 *
 * Jalankan: bun test tests/decisionAutoFill.test.ts
 */
import { describe, expect, test } from 'bun:test';
import type { LatLng } from '../src/lib/sar/sarCalculations';
import type { SruAssetInput } from '../src/lib/sar/assetAllocation';
import { defaultIamsarFormStore, type IamsarFormStore } from '../src/lib/sar/iamsarFormState';
import type { IamsarEngineResults } from '../src/methods/iamsar/forms/types';
import {
  buildIamsarAutoFillSuggestions,
  buildIamsarTransitLine,
  recommendIamsarAreaShape,
  recommendIamsarDatumKind,
  recommendIamsarFsMode,
  recommendIamsarPatternOrientation,
  recommendSectorLegLength,
} from '../src/methods/iamsar/decisionAutoFill';

/* ---------------- fixture ---------------- */

const DATUM: LatLng = { lat: 1.2, lng: 110.2 };

function makeStore(values: Record<string, string> = {}): IamsarFormStore {
  const base = defaultIamsarFormStore();
  return { ...base, pristine: false, values: { ...base.values, ...values } };
}

function makeResults(overrides: Partial<{
  ddNm: number;
  eNm: number;
  aswdVeKts: number;
  lengthNm: number;
  widthNm: number;
  datumLeft: LatLng | null;
  datumRight: LatLng | null;
}> = {}): IamsarEngineResults {
  const {
    ddNm = 0,
    eNm = 1.5,
    aswdVeKts = 0.3,
    lengthNm = 20,
    widthNm = 10,
    datumLeft = DATUM,
    datumRight = DATUM,
  } = overrides;
  return {
    datum: {
      datumLeft,
      datumRight,
      ddNm,
      driftIntervalHours: 3,
      drift: { left: { dirDegT: 60, distanceNm: 1.5 }, right: { dirDegT: 120, distanceNm: 1.5 } },
      e: { E: eNm, de: 0.4, Du: 0.5, R: 0 },
    },
    datumInput: {
      startPos: { lat: 1, lng: 110 },
      driftIntervalHours: 3,
      aswdVeKts,
      twc: { dirDegT: 90, speedKts: 1, errorKts: 0.2 },
      lw: { left: { dirDegT: 60, speedKts: 0.5 }, right: { dirDegT: 120, speedKts: 0.5 }, errorKts: 0.1 },
    },
    ea: { lengthNm, widthNm, rNm: widthNm / 2 },
  } as unknown as IamsarEngineResults;
}

function makeVessel(overrides: Partial<SruAssetInput> = {}): SruAssetInput {
  return {
    id: 'sru-1',
    name: 'KN SAR Test',
    type: 'rescue-vessel',
    homeBaseName: 'Dermaga A',
    homeBasePos: { lat: 1.0, lng: 110.0 },
    transitSpeedKts: 12,
    searchSpeedKts: 8,
    enduranceHours: 6,
    sweepWidthNm: 2,
    ...overrides,
  };
}

const PERSIST_CSP: LatLng = DATUM;

/* ---------------- jenis datum ---------------- */

describe('recommendIamsarDatumKind', () => {
  test('endpoint base line terisi → line datum', () => {
    const store = makeStore({
      'ea.leftLat': '1.0', 'ea.leftLng': '110.0', 'ea.rightLat': '1.5', 'ea.rightLng': '110.5',
    });
    const s = recommendIamsarDatumKind(store, makeResults());
    expect(s?.value).toBe('line');
    expect(s?.reference).toContain('L-13');
  });

  test('DD > 0 tanpa base line → leeway divergence', () => {
    const s = recommendIamsarDatumKind(makeStore(), makeResults({ ddNm: 6 }));
    expect(s?.value).toBe('leeway');
    expect(s?.reason).toContain('DD 6.0');
  });

  test('datum tunggal (DD ≈ 0) → point datum', () => {
    const s = recommendIamsarDatumKind(makeStore(), makeResults({ ddNm: 0 }));
    expect(s?.value).toBe('point');
  });

  test('field sudah diisi planner → tanpa saran (planner menang)', () => {
    const s = recommendIamsarDatumKind(makeStore({ 'ea.datumKind': 'point' }), makeResults({ ddNm: 6 }));
    expect(s).toBeNull();
  });

  test('datum belum terhitung → tanpa saran (tanpa angka rekaan)', () => {
    const s = recommendIamsarDatumKind(makeStore(), makeResults({ datumLeft: null, datumRight: null }));
    expect(s).toBeNull();
  });
});

/* ---------------- kondisi sweep width ---------------- */

describe('recommendIamsarFsMode', () => {
  test('ASWDVe kecil + tanpa TAF buruk → ideal', () => {
    const s = recommendIamsarFsMode(makeStore(), makeResults({ aswdVeKts: 0.2 }), []);
    expect(s?.value).toBe('ideal');
  });

  test('ASWDVe besar → normal', () => {
    const s = recommendIamsarFsMode(makeStore(), makeResults({ aswdVeKts: 1.5 }), []);
    expect(s?.value).toBe('normal');
  });

  test('TAF INTER alut udara → normal walau laut tenang', () => {
    const heli = makeVessel({ id: 'heli-1', type: 'helicopter', tafCondition: 'inter' });
    const s = recommendIamsarFsMode(
      makeStore(),
      makeResults({ aswdVeKts: 0.2 }),
      [{ asset: heli, plan: null, domain: 'udara', depTime: '' }],
    );
    expect(s?.value).toBe('normal');
  });

  test('ASWDVe belum ada → tanpa saran', () => {
    const results = makeResults();
    (results as unknown as { datumInput: Record<string, unknown> }).datumInput = {};
    expect(recommendIamsarFsMode(makeStore(), results, [])).toBeNull();
  });
});

/* ---------------- bentuk area leeway (DD vs 4E) ---------------- */

describe('recommendIamsarAreaShape', () => {
  test('DD < 4E → rectangle (Fig L-2)', () => {
    const s = recommendIamsarAreaShape(makeStore(), makeResults({ ddNm: 10, eNm: 5 }), 'leeway');
    expect(s?.value).toBe('rectangle');
    expect(s?.reason).toContain('20.0');
  });

  test('DD > 4E → two squares (Fig L-3)', () => {
    const s = recommendIamsarAreaShape(makeStore(), makeResults({ ddNm: 25, eNm: 5 }), 'leeway');
    expect(s?.value).toBe('squares');
  });

  test('bukan leeway → tanpa saran', () => {
    expect(recommendIamsarAreaShape(makeStore(), makeResults(), 'point')).toBeNull();
  });
});

/* ---------------- kemiringan pola ---------------- */

describe('recommendIamsarPatternOrientation', () => {
  test('orientasi area (ea.orientation) dipakai duluan', () => {
    const r = recommendIamsarPatternOrientation(makeStore({ 'ea.orientation': '45' }), makeResults());
    expect(r?.value).toBe(45);
    expect(r?.source).toContain('orientasi search area');
  });

  test('fallback: arah LKP → Titik Datum', () => {
    const results = makeResults();
    const store = makeStore({ lat: '1.0', lng: '110.0' });
    const r = recommendIamsarPatternOrientation(store, results);
    expect(r).not.toBeNull();
    expect(r!.value).toBeGreaterThan(0);
    expect(r!.source).toContain('LKP');
  });
});

/* ---------------- sektor VS ---------------- */

describe('recommendSectorLegLength', () => {
  test('radius udara dijepit 5-20 NM; kapal 2-5 NM (§5.5.1)', () => {
    expect(recommendSectorLegLength(30, 'udara')).toBe(15);
    expect(recommendSectorLegLength(30, 'laut')).toBe(5);
    expect(recommendSectorLegLength(4, 'udara')).toBe(5);
    expect(recommendSectorLegLength(0, 'udara')).toBeNull();
  });
});

/* ---------------- garis rute transit ---------------- */

describe('buildIamsarTransitLine', () => {
  test('Tr Go: jarak, arah, menit, label + marker Departure', () => {
    const line = buildIamsarTransitLine('Tr Go', 'KN SAR', { lat: 0, lng: 0 }, { lat: 0, lng: 1 }, 30);
    expect(line).not.toBeNull();
    expect(line!.distNm).toBeGreaterThan(59);
    expect(line!.distNm).toBeLessThan(61);
    expect(line!.minutes).toBe(120);
    expect(line!.label).toContain('Tr Go · KN SAR - 90°/');
    expect(line!.label).toContain('120 min');
    expect(line!.endpointMarker.label).toBe('Departure · KN SAR');
    expect(line!.color).not.toBe(buildIamsarTransitLine('Tr Back', 'KN SAR', { lat: 0, lng: 0 }, { lat: 0, lng: 1 }, 30)!.color);
  });

  test('Tr Back: marker di Return; kecepatan kosong → tanpa menit', () => {
    const line = buildIamsarTransitLine('Tr Back', 'KN SAR', { lat: 0, lng: 0 }, { lat: 0, lng: 1 }, 0);
    expect(line!.minutes).toBeNull();
    expect(line!.endpointMarker.label).toBe('Return · KN SAR');
    expect(line!.label).not.toContain('min');
  });

  test('jarak nol (departure = CSP) → tanpa garis', () => {
    expect(buildIamsarTransitLine('Tr Go', 'KN', DATUM, DATUM, 12)).toBeNull();
  });
});

/* ---------------- aggregator (hanya-empty + per-SRU) ---------------- */

describe('buildIamsarAutoFillSuggestions', () => {
  test('satu SRU laut: keputusan + rencana + sub-area + ETA dari Tr Go', () => {
    const store = makeStore({ 'ea.orientation': '45' });
    const suggestions = buildIamsarAutoFillSuggestions({
      store,
      results: makeResults(),
      entries: [{ asset: makeVessel(), plan: null, domain: 'laut', depTime: '08:00' }],
      persistCsp: PERSIST_CSP,
      persistExit: PERSIST_CSP,
      operationGroupConfigured: false,
      coordinatedMethod: '',
    });

    const byKey = new Map(suggestions.decisions.map((d) => [d.key, d]));
    expect(byKey.get('ea.datumKind')?.value).toBe('point');
    expect(byKey.get('ea.fsMode')?.value).toBe('ideal');
    expect(byKey.get('map.domain')?.value).toBe('laut');
    expect(byKey.get('sa.enabled')?.value).toBe('ya');
    expect(byKey.get('sa.fac.1.name')?.value).toBe('KN SAR Test');
    expect(byKey.get('sa.fac.1.v')?.value).toBe('8');
    expect(byKey.get('sa.fac.1.s')?.value).toBe('2');
    expect(byKey.get('sa.fac.1.t')).toBeDefined();

    expect(suggestions.groupMode?.value).toBe('single');
    expect(suggestions.sruSelection?.value).toBe('laut:sru-1');
    expect(suggestions.patternOrientationDeg?.value).toBe(45);

    const fill = suggestions.planFills.find((f) => f.assetId === 'sru-1');
    expect(fill).toBeDefined();
    expect(fill!.patch.code).toBe('SS'); // datum titik + area kompak → SS §5.5.4
    expect(fill!.patch.orientationDeg).toBe(45);
    expect(fill!.patch.center).toBeDefined();
    expect(fill!.patch.departurePos).toEqual({ lat: 1.0, lng: 110.0 });
    expect(fill!.patch.returnPos).toEqual({ lat: 1.0, lng: 110.0 });
    expect(fill!.patch.transitSpeedGoKts).toBe(12);
    expect(fill!.patch.transitSpeedBackKts).toBe(12);
    expect(fill!.patch.subAreaId).toMatch(/^A-\d/);
    // ETA = 08:00 + Tr Go (dep → CSP) @ 12 kt; commence = ETA on-scene.
    expect(fill!.patch.arrivalTime).toMatch(/^\d{2}:\d{2}$/);
    expect(fill!.patch.commenceTime).toBe(fill!.patch.arrivalTime);
    const arrival = fill!.patch.arrivalTime!;
    expect(arrival > '08:00' && arrival < '10:00').toBe(true);

    // Penugasan aset mengikuti pembagian sub-area (App. L-23).
    expect(suggestions.assetPatches[0]?.patch.assignedSubArea).toMatch(/^A-\d/);
  });

  test('nilai planner TIDAK ditimpa — plan yang sudah berkode tidak dipatch kode/dimensi', () => {
    const plan = {
      assetId: 'sru-1', subAreaId: 'X-1', eaColumn: 1, code: 'PS' as const,
      prelimSnm: 0, prelimSource: '', orientationDeg: 90, lengthNm: 12, widthNm: 4,
      center: { lat: 1.2, lng: 110.2 }, turnDirection: 'left' as const,
      sectorAngleDeg: 0, sectorLegLengthNm: 0, sectorLegCount: 0,
      tlStart: null, tlEnd: null, tlSide: '',
      departureName: '', departurePos: null, returnName: '', returnPos: null,
      transitSpeedGoKts: 0, transitSpeedBackKts: 0,
      cspOverride: null, exitOverride: null,
      confirmed: false, confirmedSig: null, maxIterations: 5, history: [],
      callSign: '', searchAltitudeM: 0, arrivalTime: '', commenceTime: '',
      searchSequence: 0, searchRole: '' as const,
    };
    const suggestions = buildIamsarAutoFillSuggestions({
      store: makeStore({ 'ea.orientation': '45' }),
      results: makeResults(),
      entries: [{ asset: makeVessel(), plan, domain: 'laut', depTime: '08:00' }],
      persistCsp: PERSIST_CSP,
      persistExit: PERSIST_CSP,
      operationGroupConfigured: true,
      coordinatedMethod: '',
    });
    const fill = suggestions.planFills.find((f) => f.assetId === 'sru-1');
    expect(fill).toBeDefined();
    expect(fill!.patch.code).toBeUndefined();
    expect(fill!.patch.orientationDeg).toBeUndefined();
    expect(fill!.patch.center).toBeUndefined();
    expect(fill!.patch.lengthNm).toBeUndefined();
    expect(fill!.patch.turnDirection).toBeUndefined();
    expect(fill!.patch.subAreaId).toBeUndefined();
    // Transit & ETA tetap diisi (masih kosong).
    expect(fill!.patch.departurePos).toBeDefined();
    expect(fill!.patch.arrivalTime).toMatch(/^\d{2}:\d{2}$/);
    expect(suggestions.groupMode).toBeNull(); // sudah dikonfigurasi planner
  });
});
