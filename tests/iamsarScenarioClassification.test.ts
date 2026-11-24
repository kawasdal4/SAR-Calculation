/**
 * ACCEPTANCE TESTS KLASIFIKASI SKENARIO (AT-01…AT-18) — spesifikasi
 * "Master Worksheet Applicability & Operation Scenario Matrix" §15, plus
 * uji rekomendasi pola (§10) dan media peta (spesifikasi plotting A/B/§1/§2).
 *
 * Catatan AT-16 (perubahan ASW setelah snapshot → stale + versi baru):
 * di-cover sistem staleness/snapshot yang sudah ada
 * (tests/methods/iamsarBatch2.test.ts — "staleness: perubahan Zta menandai
 * WDD/EA stale; snapshot per form").
 */
import { describe, expect, test } from 'bun:test';
import {
  classifyScenario,
  selectSweepWidthTables,
  validatePhaseContinuity,
  type ScenarioInput,
  type SearchObjectRecord,
} from '../src/methods/iamsar/scenarioClassification';
import { orientationGuardrail, recommendPatterns } from '../src/methods/iamsar/patternSelection';
import { selectPlotMedia, vectorToolGuidance, worksheetPlotProfile } from '../src/methods/iamsar/plotMedia';

const dec = (r: ReturnType<typeof classifyScenario>, id: string) =>
  r.decisions.find((d) => d.worksheetId === id)!;
const status = (r: ReturnType<typeof classifyScenario>, id: string) => dec(r, id).status;
const tables = (r: ReturnType<typeof classifyScenario>) =>
  r.sweepWidthSelections.map((s) => s.tableId).join(' | ');

// ---------------------------------------------------------------------------

describe('AT-01…AT-08 — matriks skenario operasi', () => {
  const base: ScenarioInput = {
    targetEnvironment: 'marine_surface',
    movementPhase: 'water_drift',
    platform: 'fixed_wing',
    facilityOperatingEnvironment: 'over_water',
    sensor: 'visual_day',
    datumKind: 'leeway_divergence',
  };

  test('AT-01 — fixed-wing mencari raft hanyut (daylight visual)', () => {
    const r = classifyScenario(base);
    expect(status(r, 'marine_datum')).toBe('required');
    expect(status(r, 'zta')).toBe('required');
    expect(tables(r)).toContain('Table N-6');
    expect(tables(r)).toContain('Table N-7');
    expect(tables(r)).toContain('Table N-8');
    expect(tables(r)).not.toContain('Table N-9');
    expect(tables(r)).not.toContain('Table N-10');
    // N-10 tidak boleh masuk sumber Zta laut.
    expect(dec(r, 'zta').allowedSources!.every((s) => !s.includes('N-10'))).toBe(true);
  });

  test('AT-02 — helicopter mencari PIW di laut', () => {
    const r = classifyScenario({ ...base, platform: 'helicopter' });
    expect(tables(r)).toContain('Table N-5');
    expect(tables(r)).not.toContain('Table N-6');
    expect(dec(r, 'zta').allowedSources!.join()).toContain('N-8');
  });

  test('AT-03 — vessel mencari di laut (fv=1.0, N-8 ditolak)', () => {
    const r = classifyScenario({ ...base, platform: 'vessel' });
    expect(tables(r)).toContain('Table N-4');
    expect(r.sweepWidthSelections.every((s) => s.velocityFactor === '1.0')).toBe(true);
    expect(tables(r)).not.toContain('Table N-8');
    expect(r.guardrails.some((g) => g.includes('AT-18'))).toBe(true);
  });

  test('AT-04 — fixed-wing mencari objek di darat (N-9/N-10, fv=1.0, marine drift off)', () => {
    const r = classifyScenario({
      ...base,
      targetEnvironment: 'land',
      movementPhase: 'stationary_on_land',
      facilityOperatingEnvironment: 'over_land',
      datumKind: 'single_point',
    });
    expect(tables(r)).toContain('Table N-9');
    expect(tables(r)).toContain('Table N-10');
    expect(r.sweepWidthSelections.every((s) => s.velocityFactor === '1.0')).toBe(true);
    expect(tables(r)).not.toContain('Table N-8');
    expect(status(r, 'asw')).toBe('not_applicable');
    expect(status(r, 'marine_datum')).toBe('not_applicable');
    expect(status(r, 'zta')).toBe('required');
  });

  test('AT-05 — ground team di hutan (spacing leader, N-9 bukan sweep width tim)', () => {
    const r = classifyScenario({
      ...base,
      targetEnvironment: 'land',
      movementPhase: 'stationary_on_land',
      platform: 'ground_team',
      facilityOperatingEnvironment: 'over_land',
    });
    expect(status(r, 'land_search_planning')).toBe('required');
    const sel = r.sweepWidthSelections[0];
    expect(sel.tableId).toContain('TIDAK ADA');
    expect(sel.reason).toContain('5-8 m');
    expect(status(r, 'marine_datum')).toBe('not_applicable');
    expect(dec(r, 'land_search_planning').prohibited!.some((p) => p.includes('N-9'))).toBe(true);
  });

  test('AT-06 — target tidak bergerak di darat → marine worksheets not applicable', () => {
    const r = classifyScenario({
      ...base,
      targetEnvironment: 'land',
      movementPhase: 'stationary_on_land',
      facilityOperatingEnvironment: 'over_land',
    });
    for (const id of ['asw', 'wc', 'twc', 'leeway', 'marine_datum']) {
      expect(status(r, id)).toBe('not_applicable');
    }
  });

  test('AT-07 — aircraft glide → splash → raft drift: phase link + rantai per fase', () => {
    // Fase 1 glide: ADW wajib, marine conditional.
    const glide = classifyScenario({
      ...base,
      movementPhase: 'glide',
      targetEnvironment: 'airborne',
    });
    expect(status(glide, 'aeronautical_drift')).toBe('required');
    expect(status(glide, 'awa')).toBe('conditional');
    expect(status(glide, 'marine_datum')).toBe('conditional');
    // Kontinuitas fase: glide → water_drift TANPA water_entry = patah rantai.
    const objekPatah: SearchObjectRecord = {
      searchObjectId: 'OBJ-1',
      objectDescription: 'pesawat → kapal karet',
      phases: [
        { phaseId: 'P1', movementPhase: 'glide', targetEnvironment: 'airborne', position: { lat: 3.5, lng: 127.5 } },
        { phaseId: 'P2', movementPhase: 'water_drift', targetEnvironment: 'marine_surface', position: { lat: 3.3, lng: 127.6 } },
      ],
    };
    expect(validatePhaseContinuity(objekPatah).some((e) => e.includes('water_entry'))).toBe(true);
    // Dengan fase jembatan water_entry → kontinu.
    const objekBenar: SearchObjectRecord = {
      searchObjectId: 'OBJ-1',
      objectDescription: 'pesawat → kapal karet',
      phases: [
        { phaseId: 'P1', movementPhase: 'glide', targetEnvironment: 'airborne', position: { lat: 3.5, lng: 127.5 } },
        { phaseId: 'P2', movementPhase: 'water_entry', targetEnvironment: 'marine_surface', position: { lat: 3.3, lng: 127.6 } },
        { phaseId: 'P3', movementPhase: 'water_drift', targetEnvironment: 'marine_surface', position: { lat: 3.28, lng: 127.62 } },
      ],
    };
    expect(validatePhaseContinuity(objekBenar)).toEqual([]);
  });

  test('AT-08 — aircraft glide → land touchdown (marine drift tidak aktif)', () => {
    const r = classifyScenario({
      ...base,
      movementPhase: 'glide',
      targetEnvironment: 'airborne',
    });
    // Pada fase glide, marine tidak "required" — menunggu hasil ADW.
    expect(status(r, 'marine_datum')).not.toBe('required');
    expect(dec(r, 'aeronautical_drift').prohibited!.some((p) => p.includes('marine drift'))).toBe(true);
  });
});

describe('AT-09…AT-12 — inland water, sensor, gerbang WDD', () => {
  const base: ScenarioInput = {
    targetEnvironment: 'marine_surface',
    movementPhase: 'water_drift',
    platform: 'fixed_wing',
    facilityOperatingEnvironment: 'over_water',
    sensor: 'visual_day',
    datumKind: 'leeway_divergence',
    eNm: 5,
  };

  test('AT-09 — sungai/perairan pedalaman: not_provided_by_manual + fail-closed', () => {
    const r = classifyScenario({
      ...base,
      targetEnvironment: 'inland_water',
      movementPhase: 'underway',
      facilityOperatingEnvironment: 'inland_water',
      platform: 'small_boat',
    });
    expect(status(r, 'twc')).toBe('not_provided_by_manual');
    expect(status(r, 'marine_datum')).toBe('not_provided_by_manual');
    expect(r.failClosed.length).toBeGreaterThan(0);
    expect(r.sweepWidthSelections[0].reason).toContain('fail-closed');
  });

  test('AT-10 — night IR search: sensor-spesifik wajib, tidak ada fallback visual', () => {
    const r = classifyScenario({ ...base, sensor: 'IR_FLIR' });
    expect(status(r, 'zta')).toBe('conditional');
    expect(dec(r, 'zta').prohibited!.some((p) => p.includes('otomatis daylight visual Zta'))).toBe(true);
    expect(r.failClosed.some((f) => f.includes('sensor-spesifik'))).toBe(true);
    expect(r.guardrails.some((g) => g.includes('IR/FLIR'))).toBe(true);
  });

  test('AT-11 — DD = 4E: JANGAN masuk jalur widely diverging', () => {
    const r = classifyScenario({ ...base, ddNm: 20, eNm: 5 });
    expect(r.wddGate).toBe('dd_le_4e_skip');
    expect(status(r, 'widely_diverging_datums')).toBe('not_applicable');
  });

  test('AT-12 — DD > 4E: aktifkan WDD sebagai KEPUTUSAN OPERATOR', () => {
    const r = classifyScenario({ ...base, ddNm: 25, eNm: 5 });
    expect(r.wddGate).toBe('dd_over_4e_planner_choice');
    expect(status(r, 'widely_diverging_datums')).toBe('operator_decision');
    expect(dec(r, 'widely_diverging_datums').missingInputs![0]).toContain('keputusan planner');
  });
});

describe('AT-13…AT-18 — grid, evaluasi, koordinasi, dataset', () => {
  const base: ScenarioInput = {
    targetEnvironment: 'marine_surface',
    movementPhase: 'water_drift',
    platform: 'fixed_wing',
    facilityOperatingEnvironment: 'over_water',
    sensor: 'visual_day',
    datumKind: 'area_generalized',
  };

  test('AT-13 — generalized POC grid: 3 trial resmi + total POC 100%', () => {
    const r = classifyScenario(base);
    expect(status(r, 'generalized_trial_method')).toBe('required');
    expect(dec(r, 'generalized_trial_method').reason).toContain('TIGA trial');
    expect(status(r, 'probability_map')).toBe('required');
    expect(dec(r, 'probability_map').reason).toContain('total 100%');
  });

  test('AT-14 — evaluasi sebagian cell: hanya bagian tersapu di-update', () => {
    const r = classifyScenario({ ...base, searchExecuted: true, datumKind: 'single_point' });
    expect(status(r, 'search_evaluation')).toBe('required');
    expect(dec(r, 'search_evaluation').reason).toContain('parsial');
    expect(dec(r, 'search_evaluation').prohibited!.some((p) => p.includes('planned polygon'))).toBe(true);
  });

  test('AT-15 — dua fasilitas sub-area bersebelahan: koordinasi + comms di SAP', () => {
    const r = classifyScenario(base);
    expect(status(r, 'search_action_plan')).toBe('required');
    expect(dec(r, 'search_action_plan').reason).toContain('coordination');
    expect(dec(r, 'search_action_plan').reason).toContain('communications');
  });

  test('AT-17 — N-9 diminta untuk radar → ditolak (fail-closed)', () => {
    const r = classifyScenario({
      ...base,
      sensor: 'radar',
      facilityOperatingEnvironment: 'over_land',
      targetEnvironment: 'land',
      movementPhase: 'stationary_on_land',
    });
    expect(r.sweepWidthSelections[0].tableId).toContain('DITOLAK');
    expect(r.sweepWidthSelections[0].reason).toContain('bukan tabel radar');
    expect(status(r, 'zta')).toBe('not_applicable');
    expect(r.failClosed.some((f) => f.includes('radar'))).toBe(true);
    // Tabel visual murni juga ditolak di laut (guard sensor umum §9.1).
    const selLaut = selectSweepWidthTables('fixed_wing', 'over_water', 'radar');
    expect(selLaut.length).toBe(1);
    expect(selLaut[0].tableId).toContain('DITOLAK');
  });

  test('AT-18 — N-8 diminta untuk vessel → ditolak, fv=1.0 sesuai L-3', () => {
    const sel = selectSweepWidthTables('vessel', 'over_water', 'visual_day');
    expect(sel.every((s) => s.velocityFactor === '1.0')).toBe(true);
    expect(sel.some((s) => s.tableId.includes('N-8'))).toBe(false);
    // Land visual juga fv=1.0.
    const selLand = selectSweepWidthTables('fixed_wing', 'over_land', 'visual_day');
    expect(selLand.every((s) => s.velocityFactor === '1.0')).toBe(true);
  });
});

// ---------------------------------------------------------------------------

describe('Rekomendasi pola pencarian (spesifikasi §10)', () => {
  test('VS untuk datum akurat area kecil; PS untuk uncertainty besar/luas', () => {
    const r1 = recommendPatterns({ datumAccuracy: 'accurate', areaSize: 'small', facilities: ['aircraft'] });
    expect(r1.find((x) => x.patternId === 'VS')!.suitability).toBe('recommended');
    const r2 = recommendPatterns({ datumAccuracy: 'poor', areaSize: 'large', facilities: ['aircraft', 'vessel'] });
    expect(r2.find((x) => x.patternId === 'PS')!.suitability).toBe('recommended');
  });

  test('TSR en route; CSC aircraft-vessel; OS gunung; ground team; elektronik/malam', () => {
    const r = recommendPatterns({
      datumAccuracy: 'fair', areaSize: 'medium', facilities: ['aircraft', 'vessel'],
      lostEnRoute: true, coordinatedAirVessel: true, mountainousTerrain: true,
      groundTeam: true, electronicOrNight: true,
    });
    expect(r.find((x) => x.patternId === 'TSR')!.suitability).toBe('recommended');
    expect(r.find((x) => x.patternId === 'CSC')!.suitability).toBe('recommended');
    expect(r.find((x) => x.patternId === 'OS')!.suitability).toBe('recommended');
    expect(r.find((x) => x.patternId === 'LAND_PS')!.suitability).toBe('recommended');
    expect(r.find((x) => x.patternId === 'ELECTRONIC_NIGHT')!.suitability).toBe('recommended');
  });

  test('Guardrail orientasi: SS into-wind vs VS down-drift (jangan ditukar)', () => {
    expect(orientationGuardrail('VS', true)).toContain('DOWN-DRIFT');
    expect(orientationGuardrail('SS', false)).toContain('INTO WIND');
    expect(orientationGuardrail('PS', true)).toBeNull();
    // Multi-aircraft altitude sama pada SS kecil → not_suitable.
    const r = recommendPatterns({
      datumAccuracy: 'accurate', areaSize: 'small',
      facilities: ['aircraft', 'aircraft'],
    });
    expect(r.filter((x) => x.patternId === 'SS' && x.suitability === 'not_suitable').length).toBe(1);
  });
});

// ---------------------------------------------------------------------------

describe('Media peta berbasis LKP + tipe output (spesifikasi plotting)', () => {
  test('MAP-16 — LKP laut + SRU pesawat: Peta Laut tetap utama, ONC hanya pelengkap', () => {
    const m = selectPlotMedia('sea', { platform: 'fixed_wing' });
    expect(m.mainMedia).toBe('peta_laut');
    expect(m.companionMedia[0]).toContain('ONC');
    expect(m.reasons[0]).toContain('meskipun');
  });

  test('MAP-17/18 — LKP darat: Peta Darat utama; ONC pendamping SRU udara; ground team topografi', () => {
    const udara = selectPlotMedia('land', { platform: 'fixed_wing' });
    expect(udara.mainMedia).toBe('peta_darat');
    expect(udara.companionMedia[0]).toContain('ONC');
    const tim = selectPlotMedia('land', { platform: 'ground_team' });
    expect(tim.mainMedia).toBe('peta_darat');
    expect(tim.companionMedia[0]).toContain('topografi');
  });

  test('MAP-05 — AWA/ASW/TWC hanya vector plot, tanpa peta geografis', () => {
    for (const id of ['awa', 'asw', 'twc']) {
      const p = worksheetPlotProfile(id)!;
      expect(p.outputTypes).toEqual(['vector_plot']);
      expect(p.outputTypes).not.toContain('geographic_plot');
    }
  });

  test('MAP-06 — TPE numeric_only (layer uncertainty opsional, bukan area resmi)', () => {
    const p = worksheetPlotProfile('tpe')!;
    expect(p.outputTypes).toEqual(['numeric_only']);
    expect(p.note).toContain('label uncertainty');
  });

  test('MAP-19 — UPS/MB bukan peta dasar; search area tidak digambar di MB', () => {
    const g = vectorToolGuidance().join(' ');
    expect(g).toContain('bukan peta geografis');
    expect(g).toContain('MAP-19');
    const datum = worksheetPlotProfile('marine_datum')!;
    expect(datum.companionMedia.join()).toContain('MB');
    expect(datum.outputTypes).toContain('geographic_plot');
  });
});
