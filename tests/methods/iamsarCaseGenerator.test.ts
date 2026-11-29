/**
 * Test generator soal profil IAMSAR (deterministik ber-seed, tanpa LLM):
 * determinisme, validitas storeKey plan terhadap registry form asli,
 * naskah memuat data kunci, kelengkapan per skenario, guard parameter.
 */
import { describe, expect, test } from 'bun:test';
import {
  generateIamsarCase,
  buildIamsarApplyPlan,
  buildIamsarNaskah,
  checkIamsarPlanCompleteness,
  describeIamsarGeneratorCapabilities,
  figureN1Lookup,
  IAMSAR_SCENARIO_TYPES,
  formatCoordStr,
} from '../../src/lib/sar/iamsarCaseGenerator';
import { IAMSAR_FORM_REGISTRY } from '../../src/methods/iamsar/forms/registry';
import {
  IAMSAR_DECISION_KEYS,
  parseIamsarFieldsArgs,
} from '../../src/lib/ai/tools/iamsarFields';

const VALID_KEYS = new Set(
  Object.values(IAMSAR_FORM_REGISTRY).flatMap((e) =>
    e.def.fields.filter((f) => f.kind === 'input' && f.storeKey).map((f) => f.storeKey as string),
  ),
);

describe('Generator soal IAMSAR', () => {
  test('deterministik: seed + parameter sama → kasus identik (3 skenario)', () => {
    for (const t of IAMSAR_SCENARIO_TYPES) {
      const a = generateIamsarCase({ seed: 'uji-123', scenarioType: t, difficulty: 'sedang' });
      const b = generateIamsarCase({ seed: 'uji-123', scenarioType: t, difficulty: 'sedang' });
      expect(JSON.stringify(a.case)).toBe(JSON.stringify(b.case));
    }
  });

  test('seed berbeda → kasus berbeda (LKP/angin tidak selalu sama)', () => {
    const a = generateIamsarCase({ seed: 'satu', scenarioType: 'marine' });
    const b = generateIamsarCase({ seed: 'dua', scenarioType: 'marine' });
    const same = JSON.stringify(a.case) === JSON.stringify(b.case);
    expect(same).toBe(false);
  });

  test('plan marine: semua storeKey terdaftar + form inti ada (asw/wc/twc/datum)', () => {
    const { case: c } = generateIamsarCase({ seed: 'marine-x', scenarioType: 'marine' });
    const plan = buildIamsarApplyPlan(c);
    const ids = plan.map((p) => p.formId);
    for (const id of ['iamsar-asw', 'iamsar-wc', 'iamsar-twc', 'iamsar-k13-datum']) {
      expect(ids).toContain(id);
    }
    for (const p of plan) {
      expect(Object.keys(IAMSAR_FORM_REGISTRY)).toContain(p.formId);
      // Validasi tool yang sama dengan jalur apply nyata (panel generator
      // memanggil parseIamsarFieldsArgs per entry sebelum emit ke bridge).
      const parsed = parseIamsarFieldsArgs({ formId: p.formId, values: p.values });
      expect(parsed.ok, `${p.formId}: ${parsed.ok ? '' : parsed.errors[0]}`).toBe(true);
      for (const key of Object.keys(p.values)) {
        // Kontrak plan = registry input + kunci keputusan + identitas id.*
        expect(
          VALID_KEYS.has(key) || IAMSAR_DECISION_KEYS[p.formId]?.includes(key) || key.startsWith('id.'),
          `${p.formId}: ${key}`,
        ).toBe(true);
        expect(p.values[key]).not.toBe('');
      }
    }
    // Field engine TIDAK diisi (hours dihitung engine).
    const asw = plan.find((p) => p.formId === 'iamsar-asw')!;
    expect(Object.keys(asw.values).some((k) => k.endsWith('-hours'))).toBe(false);
  });

  test('plan aeronautical: AWA + ADW; heading sulit tidak diisi; ground: plan kosong', () => {
    const aero = generateIamsarCase({ seed: 'aero-x', scenarioType: 'aeronautical', difficulty: 'sedang' });
    const planA = buildIamsarApplyPlan(aero.case);
    expect(planA.map((p) => p.formId)).toEqual(['iamsar-awa', 'iamsar-adw']);
    expect(Object.keys(planA[1].values)).toContain('adw.pass.B.9');

    const sulit = generateIamsarCase({ seed: 'aero-h', scenarioType: 'aeronautical', difficulty: 'sulit' });
    const planH = buildIamsarApplyPlan(sulit.case);
    expect(sulit.case.aircraft?.headingDeg).toBeNull();
    expect(Object.keys(planH[1].values)).not.toContain('adw.pass.B.9');

    const ground = generateIamsarCase({ seed: 'gnd-x', scenarioType: 'ground' });
    expect(buildIamsarApplyPlan(ground.case)).toEqual([]);
  });

  test('naskah memuat data kunci (LKP, wind current Figure N-1, datum) per skenario', () => {
    const marine = generateIamsarCase({ seed: 'nas-m', scenarioType: 'marine' });
    const nasM = buildIamsarNaskah(marine.case, 'ujian');
    expect(nasM.text).toContain(formatCoordStr(marine.case.lkp.latStr, marine.case.lkp.lngStr));
    expect(nasM.text).toContain('Figure N-1');
    expect(nasM.text).toContain('K-13');
    const aero = generateIamsarCase({ seed: 'nas-a', scenarioType: 'aeronautical' });
    const nasA = buildIamsarNaskah(aero.case, 'resmi');
    expect(nasA.text).toContain('K-10');
    expect(nasA.text).toContain(String(aero.case.aircraft?.glideRatio));
    const ground = generateIamsarCase({ seed: 'nas-g', scenarioType: 'ground' });
    const nasG = buildIamsarNaskah(ground.case, 'kronologi');
    expect(nasG.text).toContain('TIDAK berlaku');
  });

  test('kelengkapan: marine ok+engine+lookup; ground menandai marine drift tidak berlaku', () => {
    const marine = generateIamsarCase({ seed: 'comp-m', scenarioType: 'marine' });
    const rows = checkIamsarPlanCompleteness(marine.case);
    expect(rows.some((r) => r.status === 'ok' && r.label.includes('Angin permukaan'))).toBe(true);
    expect(rows.some((r) => r.status === 'engine')).toBe(true);
    const ground = generateIamsarCase({ seed: 'comp-g', scenarioType: 'ground' });
    expect(checkIamsarPlanCompleteness(ground.case).some((r) => r.status === 'na')).toBe(true);
  });

  test('Figure N-1 lookup konsisten dengan band yang dipublikasikan', () => {
    expect(figureN1Lookup(8)).toEqual({ currentKts: 0.1, divDeg: 45 });
    expect(figureN1Lookup(15)).toEqual({ currentKts: 0.2, divDeg: 40 });
    expect(figureN1Lookup(25)).toEqual({ currentKts: 0.3, divDeg: 35 });
    expect(figureN1Lookup(65)).toEqual({ currentKts: 0.7, divDeg: 15 });
  });

  test('kapabilitas: 3 skenario + 3 gaya; guard parameter (seed/skenario/interval)', () => {
    const caps = describeIamsarGeneratorCapabilities() as { scenarioTypes: unknown[]; styles: unknown[] };
    expect(caps.scenarioTypes.length).toBe(3);
    expect(caps.styles.length).toBe(3);
    expect(() => generateIamsarCase({ seed: '', scenarioType: 'marine' })).toThrow();
    expect(() => generateIamsarCase({ seed: 'x', scenarioType: 'aussar' as (typeof IAMSAR_SCENARIO_TYPES)[number] })).toThrow();
    expect(() => generateIamsarCase({ seed: 'x', scenarioType: 'marine', datumIntervalH: 7 })).toThrow();
  });
});
