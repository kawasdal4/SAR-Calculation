/**
 * TEST D (WAJIB) — ACO Decision (koreksi terarah §6) dan
 * TEST E — Regression & Persistence (koreksi terarah §8.E).
 */

import { describe, expect, it } from 'bun:test';
import { upsDirect } from '../src/lib/sar/upsGeodesic';
import type { LatLng } from '../src/lib/sar/geo';
import {
  assessAcoRequirement, buildInitialAcoDecision, evaluateAcoDecisionCompleteness,
  IAMSAR_ACO_DECISION_LABELS, makeAcoAuditEntry,
} from '../src/methods/iamsar/acoDecision';
import {
  EMPTY_IAMSAR_OPERATION_GROUP, evaluateIamsarOperationReadiness, sanitizeIamsarOperationGroup,
  type IamsarOperationGroup, type IamsarMultiUnit,
} from '../src/methods/iamsar/multiUnit';
import { computeDeconflictionOptions, isDeconflictionConfigurationStale } from '../src/methods/iamsar/deconfliction';
import { emptyAssetPatternPlan } from '../src/methods/iamsar/assetPattern';

const unit = (id: string, type: string, patch: Partial<IamsarMultiUnit['plan']> = {}): IamsarMultiUnit => ({
  id, name: id, type, searchSpeedKts: 120, plan: { ...emptyAssetPatternPlan(id), callSign: id.toUpperCase(), code: 'PS', subAreaId: id.toUpperCase(), orientationDeg: 90, searchAltitudeM: 600, commenceTime: '08:00', arrivalTime: '07:30', searchSequence: 1, ...patch },
});

const group = (patch: Partial<IamsarOperationGroup> = {}): IamsarOperationGroup => ({ ...EMPTY_IAMSAR_OPERATION_GROUP, mode: 'multi', operationId: 'OP-T', ...patch });

describe('TEST D — ACO Decision (koreksi §6)', () => {
  it('D1: satu aircraft → kebutuhan ACO tidak terdeteksi; status awal Pending Assessment', () => {
    const units = [unit('a1', 'fixed-wing-aircraft', { center: { lat: -4, lng: 118 }, lengthNm: 10, widthNm: 4, prelimSnm: 1 })];
    const assessment = assessAcoRequirement(units);
    expect(assessment.required).toBe(false);
    const decision = buildInitialAcoDecision(units, '2026-11-27T00:00:00Z');
    expect(decision.status).toBe('pending-assessment');
    expect(IAMSAR_ACO_DECISION_LABELS[decision.status]).toBe('Pending Assessment');
  });

  it('D2: dua aircraft berjauhan → kebutuhan ACO tidak terdeteksi (waktu identik saja bukan close proximity)', () => {
    const units = [
      unit('a1', 'fixed-wing-aircraft', { center: { lat: -4, lng: 118 }, lengthNm: 10, widthNm: 4, prelimSnm: 1 }),
      unit('a2', 'helicopter', { center: upsDirect({ lat: -4, lng: 118 }, 90, 60), lengthNm: 10, widthNm: 4, prelimSnm: 1, searchSequence: 2 }),
    ];
    expect(assessAcoRequirement(units).required).toBe(false);
  });

  it('D3: dua aircraft berdekatan (near-adjacent 0,3 NM) → ACO Required (IAMSAR §5.10.11)', () => {
    const units = [
      unit('a1', 'fixed-wing-aircraft', { center: { lat: -4, lng: 118 }, lengthNm: 10, widthNm: 4, prelimSnm: 1 }),
      unit('a2', 'helicopter', { center: upsDirect({ lat: -4, lng: 118 }, 90, 10.3), lengthNm: 10, widthNm: 4, prelimSnm: 1, searchSequence: 2 }),
    ];
    const assessment = assessAcoRequirement(units);
    expect(assessment.required).toBe(true);
    expect(assessment.reasons.join(' ')).toContain('near-adjacent');
    expect(buildInitialAcoDecision(units, 'x').status).toBe('required');
  });

  it('D4: dua aircraft pada adjacent Search Sub-area (True Shared Boundary) → ACO Required', () => {
    const units = [
      unit('a1', 'fixed-wing-aircraft', { center: { lat: -4, lng: 118 }, lengthNm: 10, widthNm: 4, prelimSnm: 1 }),
      unit('a2', 'helicopter', { center: upsDirect({ lat: -4, lng: 118 }, 90, 10), lengthNm: 10, widthNm: 4, prelimSnm: 1, searchSequence: 2 }),
    ];
    const assessment = assessAcoRequirement(units);
    expect(assessment.required).toBe(true);
    expect(assessment.reasons.join(' ')).toContain('True Shared Boundary');
  });

  it('D5: multiple aircraft dengan potensi konflik (overlap area) → ACO Required + alasan konflik', () => {
    const units = [
      unit('a1', 'fixed-wing-aircraft', { center: { lat: -4, lng: 118 }, lengthNm: 10, widthNm: 4, prelimSnm: 1 }),
      unit('a2', 'helicopter', { center: upsDirect({ lat: -4, lng: 118 }, 90, 8), lengthNm: 10, widthNm: 4, prelimSnm: 1, searchSequence: 2 }),
    ];
    const assessment = assessAcoRequirement(units);
    expect(assessment.required).toBe(true);
    expect(assessment.reasons.join(' ')).toContain('overlap');
  });

  it('D6: ACO Required tanpa ACO terpilih → readiness menuntut tindak lanjut (field kosong bukan keputusan)', () => {
    const units = [
      unit('a1', 'fixed-wing-aircraft', { center: { lat: -4, lng: 118 }, lengthNm: 10, widthNm: 4, prelimSnm: 1 }),
      unit('a2', 'helicopter', { center: upsDirect({ lat: -4, lng: 118 }, 90, 10), lengthNm: 10, widthNm: 4, prelimSnm: 1, searchSequence: 2 }),
    ];
    const decision = buildInitialAcoDecision(units, '2026-11-27T00:00:00Z');
    expect(decision.status).toBe('required');
    const readiness = evaluateIamsarOperationReadiness(group({ acoDecision: decision, aco: '' }), units, {
      identity: { caseId: 'C1', datumId: 'D1', searchPlanId: 'S1' },
      overallAreaReady: true, geometryErrors: [], altitudeIssues: [], deconflictionRequired: true, deconflictionStale: false, zoneWarnings: [],
    });
    const item = readiness.items.find((i) => i.id === 'aco-review')!;
    expect(item).toBeDefined();
    expect(item.message).toContain('ACO REQUIRED');
    expect(item.message).toContain('belum ditindaklanjuti');
  });

  it('D7: ACO Appointed dengan identitas valid → lengkap; readiness tidak menuntut lagi', () => {
    const units = [
      unit('a1', 'fixed-wing-aircraft', { center: { lat: -4, lng: 118 }, lengthNm: 10, widthNm: 4, prelimSnm: 1 }),
      unit('a2', 'helicopter', { center: upsDirect({ lat: -4, lng: 118 }, 90, 10), lengthNm: 10, widthNm: 4, prelimSnm: 1, searchSequence: 2 }),
    ];
    const decision = { ...buildInitialAcoDecision(units, '2026-11-27T00:00:00Z'), status: 'appointed' as const,
      appointed: { name: 'BCD Levi', facility: 'KN SAR-01', primaryChannel: 'CH 16', secondaryChannel: 'CH 12', notes: 'Koordinasi altitude & entry zona' } };
    expect(evaluateAcoDecisionCompleteness(decision).complete).toBe(true);
    const readiness = evaluateIamsarOperationReadiness(group({ acoDecision: decision, aco: 'BCD Levi' }), units, {
      identity: { caseId: 'C1', datumId: 'D1', searchPlanId: 'S1' },
      overallAreaReady: true, geometryErrors: [], altitudeIssues: [], deconflictionRequired: true, deconflictionStale: false, zoneWarnings: [],
    });
    expect(readiness.items.find((i) => i.id === 'aco-review')).toBeUndefined();
    expect(readiness.items.find((i) => i.id === 'aco-decision-incomplete')).toBeUndefined();
  });

  it('D8: ACO Not Appointed tanpa alasan → tidak lengkap (alasan/dasar/pihak/waktu wajib)', () => {
    const units = [
      unit('a1', 'fixed-wing-aircraft', { center: { lat: -4, lng: 118 }, lengthNm: 10, widthNm: 4, prelimSnm: 1 }),
      unit('a2', 'helicopter', { center: upsDirect({ lat: -4, lng: 118 }, 90, 10), lengthNm: 10, widthNm: 4, prelimSnm: 1, searchSequence: 2 }),
    ];
    const decision = { ...buildInitialAcoDecision(units, 'x'), status: 'not-appointed' as const, needsSmcReview: true };
    const completeness = evaluateAcoDecisionCompleteness(decision);
    expect(completeness.complete).toBe(false);
    expect(completeness.missing.join(' ')).toContain('Alasan');
    expect(completeness.missing.join(' ')).toContain('Dasar');
    expect(completeness.missing.join(' ')).toContain('pihak');
    expect(completeness.missing.join(' ')).toContain('Waktu');
  });

  it('D9: ACO Not Appointed dengan alasan namun proximity terdeteksi → Needs SMC Review + readiness error (tidak siap diterapkan)', () => {
    const units = [
      unit('a1', 'fixed-wing-aircraft', { center: { lat: -4, lng: 118 }, lengthNm: 10, widthNm: 4, prelimSnm: 1 }),
      unit('a2', 'helicopter', { center: upsDirect({ lat: -4, lng: 118 }, 90, 10), lengthNm: 10, widthNm: 4, prelimSnm: 1, searchSequence: 2 }),
    ];
    const decision = {
      ...buildInitialAcoDecision(units, 'x'), status: 'not-appointed' as const, needsSmcReview: true,
      notAppointed: { reason: 'OSC yang menangani koordinasi langsung', basis: 'Hanya dua aircraft dengan komunikasi radio stabil', decidedBy: 'SMC Andi', decidedAt: '2026-11-27T01:00:00Z', alternativeSafetyNotes: 'Pemantauan radio ketat + reporting interval 10 menit' },
    };
    expect(evaluateAcoDecisionCompleteness(decision).complete).toBe(true);
    const readiness = evaluateIamsarOperationReadiness(group({ acoDecision: decision, aco: '' }), units, {
      identity: { caseId: 'C1', datumId: 'D1', searchPlanId: 'S1' },
      overallAreaReady: true, geometryErrors: [], altitudeIssues: [], deconflictionRequired: true, deconflictionStale: false, zoneWarnings: [],
    });
    const item = readiness.items.find((i) => i.id === 'aco-review')!;
    expect(item.severity).toBe('error');
    expect(item.message).toContain('NEEDS SMC REVIEW');
    expect(readiness.canConfirm).toBe(false);
  });

  it('D10: perubahan keputusan ACO tercatat pada audit trail append-only (status sebelum/sesudah, pengguna, waktu, alasan)', () => {
    const entries = [];
    entries.push(makeAcoAuditEntry('2026-11-27T00:00:00Z', 'PLANNER-01', '', 'required', 'Deteksi: dua aircraft adjacent (IAMSAR §5.10.11).', entries.length));
    entries.push(makeAcoAuditEntry('2026-11-27T00:05:00Z', 'SMC Andi', 'required', 'appointed', 'SMC menunjuk ACO dari KN SAR-01.', entries.length));
    entries.push(makeAcoAuditEntry('2026-11-27T00:10:00Z', 'SMC Andi', 'appointed', 'not-appointed', 'Re-evaluasi: ACO dipindahkan ke fasyankes lain — keputusan dicatat.', entries.length));
    // Append-only: riwayat pertama tidak pernah tertimpa/dihapus.
    expect(entries.length).toBe(3);
    expect(entries[0].from).toBe('');
    expect(entries[0].to).toBe('required');
    expect(entries[1].from).toBe('required');
    expect(entries[2].to).toBe('not-appointed');
    // Persist + restore: seluruh riwayat tetap utuh (tidak dipotong).
    const saved = sanitizeIamsarOperationGroup(group({ acoAudit: entries }));
    expect(saved.acoAudit.length).toBe(3);
    expect(saved.acoAudit[0].id).toBe(entries[0].id);
    // Idempoten — sanitize ulang tidak menduplikasi atau mengubah urutan.
    expect(sanitizeIamsarOperationGroup(saved).acoAudit.map((e) => e.id)).toEqual(entries.map((e) => e.id));
  });
});

describe('TEST E — Regression & Persistence (koreksi §8.E)', () => {
  it('E1: data lama tanpa field baru tetap utuh (aditif, backward-compatible)', () => {
    const legacy = group({ smc: 'SMC X', osc: 'OSC Y', aco: '', primaryChannel: 'CH 16' });
    const restored = sanitizeIamsarOperationGroup(JSON.parse(JSON.stringify(legacy)));
    expect(restored.acoDecision).toBeNull();
    expect(restored.acoAudit).toEqual([]);
    expect(restored.smc).toBe('SMC X');
    expect(restored.primaryChannel).toBe('CH 16');
  });

  it('E2: Operation Group lengkap tersimpan dan dimuat kembali tanpa duplikasi (sanitize idempoten)', () => {
    const units = [
      unit('a1', 'fixed-wing-aircraft', { center: { lat: -4, lng: 118 }, lengthNm: 10, widthNm: 4, prelimSnm: 1 }),
      unit('a2', 'helicopter', { center: upsDirect({ lat: -4, lng: 118 }, 90, 10), lengthNm: 10, widthNm: 4, prelimSnm: 1, searchSequence: 2 }),
    ];
    const computed = computeDeconflictionOptions(units, { altitudeReference: 'MSL', visibility: 'good', acoAssigned: true });
    const zones = computed.options.find((o) => o.method === 'coordination-zones')!;
    const selection = {
      method: zones.method, selectedAt: '2026-11-27T00:00:00Z', selectedBy: 'PLANNER-01',
      statusAtSelection: zones.status, reasonsAtSelection: zones.reasons, configSnapshot: zones.config,
      alternatives: computed.options.filter((o) => o.method !== zones.method).map((o) => ({ method: o.method, status: o.status, reasons: o.reasons })),
      sourceFingerprint: computed.sourceFingerprint, computedAt: computed.computedAt,
    };
    const full = group({
      deconfliction: selection,
      evacuationRoutes: { v1: { points: [{ lat: -4, lng: 118.2 }, { lat: -4, lng: 118.5 }], basis: 'corridor', confirmed: true, confirmedAt: '2026-11-27T01:00:00Z', confirmedBy: 'PLANNER-01', kind: 'on-scene-support' } },
      acoDecision: { ...buildInitialAcoDecision(units, '2026-11-27T00:00:00Z'), status: 'appointed', appointed: { name: 'BCD Levi', facility: 'KN SAR-01', primaryChannel: 'CH 16', secondaryChannel: '', notes: '' } },
      acoAudit: [makeAcoAuditEntry('2026-11-27T00:00:00Z', 'PLANNER-01', '', 'appointed', 'Tunjuk ACO', 0)],
    });
    const restored = sanitizeIamsarOperationGroup(JSON.parse(JSON.stringify(full)));
    expect(restored.deconfliction?.method).toBe(zones.method);
    expect(restored.evacuationRoutes.v1.kind).toBe('on-scene-support');
    expect(restored.acoDecision?.status).toBe('appointed');
    expect(restored.acoDecision?.appointed.name).toBe('BCD Levi');
    expect(restored.acoAudit.length).toBe(1);
    // Idempoten: sanitize ulang tidak menduplikasi record.
    const twice = sanitizeIamsarOperationGroup(restored);
    expect(twice.acoAudit.length).toBe(1);
    expect(twice.deconfliction?.sourceFingerprint).toBe(computed.sourceFingerprint);
  });

  it('E3: empat opsi tetap terhitung dan metode terpilih tetap tersimpan setelah reload', () => {
    const units = [
      unit('a1', 'fixed-wing-aircraft', { center: { lat: -4, lng: 118 }, lengthNm: 10, widthNm: 4, prelimSnm: 1, searchAltitudeM: 600 }),
      unit('a2', 'helicopter', { center: upsDirect({ lat: -4, lng: 118 }, 90, 10), lengthNm: 10, widthNm: 4, prelimSnm: 1, searchAltitudeM: 800, searchSequence: 2 }),
    ];
    const computed = computeDeconflictionOptions(units, { altitudeReference: 'MSL', visibility: 'good', acoAssigned: true });
    expect(computed.options.length).toBe(4);
    const visual = computed.options.find((o) => o.method === 'visual')!;
    const selection = { method: visual.method, selectedAt: '2026-11-27T00:00:00Z', selectedBy: 'PLANNER-01', statusAtSelection: visual.status, reasonsAtSelection: visual.reasons, configSnapshot: visual.config, alternatives: [], sourceFingerprint: computed.sourceFingerprint, computedAt: computed.computedAt };
    const restored = sanitizeIamsarOperationGroup(JSON.parse(JSON.stringify(group({ deconfliction: selection }))));
    expect(restored.deconfliction?.method).toBe('visual');
  });

  it('E4: perubahan sumber memicu Configuration Outdated; konfigurasi terkonfirmasi tidak ditimpa', () => {
    const units = [
      unit('a1', 'fixed-wing-aircraft', { center: { lat: -4, lng: 118 }, lengthNm: 10, widthNm: 4, prelimSnm: 1, searchAltitudeM: 600 }),
      unit('a2', 'helicopter', { center: upsDirect({ lat: -4, lng: 118 }, 90, 10), lengthNm: 10, widthNm: 4, prelimSnm: 1, searchAltitudeM: 800, searchSequence: 2 }),
    ];
    const before = computeDeconflictionOptions(units, { altitudeReference: 'MSL', visibility: 'good', acoAssigned: true });
    const after = computeDeconflictionOptions(units.map((u) => u.id === 'a2' ? { ...u, plan: { ...u.plan, searchAltitudeM: 1000 } } : u), { altitudeReference: 'MSL', visibility: 'good', acoAssigned: true });
    expect(before.sourceFingerprint).not.toBe(after.sourceFingerprint);
    expect(isDeconflictionConfigurationStale({ sourceFingerprint: before.sourceFingerprint }, after.sourceFingerprint)).toBe(true);
    expect(isDeconflictionConfigurationStale({ sourceFingerprint: after.sourceFingerprint }, after.sourceFingerprint)).toBe(false);
  });

  it('E5: rute evakuasi data lama (tanpa kind) tetap dimuat utuh — tidak ada perubahan struktur yang merusak', () => {
    const legacyRoute = { points: [{ lat: -4, lng: 118.1 }, { lat: -4, lng: 118.6 }], basis: 'usulan tengah', confirmed: false, confirmedAt: '', confirmedBy: '' };
    const restored = sanitizeIamsarOperationGroup({ ...group({}), evacuationRoutes: { v1: legacyRoute } });
    expect(restored.evacuationRoutes.v1.points.length).toBe(2);
    expect(restored.evacuationRoutes.v1.basis).toBe('usulan tengah');
    expect(restored.evacuationRoutes.v1.kind).toBeUndefined(); // tidak dikarang
  });
});
