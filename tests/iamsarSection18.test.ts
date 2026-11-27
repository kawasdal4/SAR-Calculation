/**
 * TEST §18 — HASIL IMPLEMENTASI, BATASAN, DAN KNOWN LIMITATIONS (profil IAMSAR)
 *
 *  18.1 Contour Search (OS) fail-closed — tanpa geometry engine terverifikasi:
 *      tidak ada CSP/Exit Point otomatis dari perkiraan geometri; Planner
 *      Override wajib (koordinat + alasan + identitas planner + waktu);
 *      lembar rencana aktif yang titiknya belum lengkap TIDAK jatuh ke
 *      CSP/Exit global; Transit final tidak dihitung sebelum koordinat ada.
 *  18.2 Bounded event-driven iteration — setiap perubahan S = 1 iterasi
 *      tercatat (prev → baru) dengan dampak CSP/Exit/jarak & waktu transit/
 *      OSE/Z; deteksi osilasi; melewati batas → Planner Review Required;
 *      konfirmasi planner mengunci signature — perubahan baru = tidak final.
 *  18.3 Ekspor Excel — CSP/Exit Point masih GLOBAL (template & formula asli
 *      tidak diubah); peringatan konsistensi bila fasilitas berbeda; tidak
 *      ada klaim dukungan per-SRU.
 *
 * Jalankan: bun test tests/iamsarSection18.test.ts
 */
import { describe, expect, test } from 'bun:test';
import {
  IAMSAR_EXCEL_GLOBAL_NOTICE,
  IAMSAR_OS_STATUS,
  computeAssetPatternGeometry,
  countTrackSpacingChanges,
  detectOscillation,
  effectivePlanPoints,
  emptyAssetPatternPlan,
  excelGlobalReferenceCheck,
  isContourSearchOs,
  isPlanRouteBlocked,
  iterationSignature,
  recordChainIteration,
  resolveChainStatus,
  sanitizeAssetPatternPlan,
  type IamsarAssetPatternPlan,
} from '../src/methods/iamsar/assetPattern';
import {
  calculateIamsarAssetAllocationSummary,
  calculateIamsarSruAssetBlocked,
} from '../src/methods/iamsar/assetAllocation';
import { type SruAssetInput } from '../src/lib/sar/assetAllocation';
import { type LatLng } from '../src/lib/sar/sarCalculations';

const AREA_CENTER: LatLng = { lat: 3.55, lng: 127.35 };
const BASE: LatLng = { lat: 3.2, lng: 127.1 };
const GLOBAL_CSP: LatLng = { lat: 3.5, lng: 127.3 };
const GLOBAL_EXIT: LatLng = { lat: 3.6, lng: 127.4 };

function planFor(partial: Partial<IamsarAssetPatternPlan>): IamsarAssetPatternPlan {
  return { ...emptyAssetPatternPlan('sru-18'), ...partial };
}

function assetFor(partial: Partial<SruAssetInput>): SruAssetInput {
  return {
    id: 'sru-18',
    name: 'SRU UJI 18',
    type: 'rescue-vessel',
    homeBaseName: 'BASE',
    homeBasePos: BASE,
    transitSpeedKts: 15,
    searchSpeedKts: 10,
    enduranceHours: 24,
    sweepWidthNm: 3,
    ...partial,
  };
}

/* ============================================================
 * §18.1 — Contour Search (OS) fail-closed
 * ========================================================== */
describe('§18.1 — Contour Search (OS) fail-closed', () => {
  test('OS tidak menghasilkan CSP/Exit Point otomatis (tanpa perkiraan geometri)', () => {
    const plan = planFor({ code: 'OS' });
    const geom = computeAssetPatternGeometry(plan, null);
    expect(geom.result).toBeNull();
    expect(geom.csp).toBeNull();
    expect(geom.exit).toBeNull();
    expect(geom.error).toContain('Planner Override');
    // Tanpa override → kedua koordinat "BELUM TERSEDIA" (missing), bukan rekaan
    const pts = effectivePlanPoints(plan, geom, null);
    expect(pts.csp).toBeNull();
    expect(pts.exit).toBeNull();
    expect(pts.cspSource).toBe('missing');
    expect(pts.exitSource).toBe('missing');
  });

  test('Status yang ditampilkan: Contour Search (OS): Manual CSP / Exit Point Required', () => {
    expect(IAMSAR_OS_STATUS).toBe('Contour Search (OS): Manual CSP / Exit Point Required');
    expect(isContourSearchOs('OS')).toBe(true);
    expect(isContourSearchOs('PS')).toBe(false);
    expect(isContourSearchOs('')).toBe(false);
  });

  test('Planner Override menentukan CSP & Exit; sumber/identitas/waktu tersimpan (§18.1.3-6)', () => {
    const setAt = '2026-11-27T03:00:00Z';
    const plan = planFor({
      code: 'OS',
      cspOverride: { pos: AREA_CENTER, reason: 'awal kontur puncak', ackSnm: 0, setAt, by: 'Plan. Budi' },
      exitOverride: { pos: { lat: 3.6, lng: 127.4 }, reason: 'keluar lembah', ackSnm: 0, setAt, by: 'Plan. Budi' },
    });
    const pts = effectivePlanPoints(plan, computeAssetPatternGeometry(plan, null), null);
    expect(pts.cspSource).toBe('override'); // ditandai Planner Override
    expect(pts.exitSource).toBe('override');
    expect(pts.csp).toEqual(AREA_CENTER);
    // Metadata: sumber koordinat (alasan), waktu perubahan, identitas planner
    expect(plan.cspOverride?.reason).toBe('awal kontur puncak');
    expect(plan.cspOverride?.by).toBe('Plan. Budi');
    expect(plan.cspOverride?.setAt).toBe(setAt);
    // Persist lama/bercak: metadata tetap dinormalisasi
    const clean = sanitizeAssetPatternPlan(plan, 'sru-18');
    expect(clean.cspOverride?.by).toBe('Plan. Budi');
    expect(clean.exitOverride?.pos).toEqual({ lat: 3.6, lng: 127.4 });
    expect(clean.exitOverride?.setAt).toBe(setAt);
  });

  test('Rencana aktif tanpa titik → rute DIBLOKIR, tidak jatuh ke CSP/Exit global (§18.1.5)', () => {
    // OS tanpa override
    const osPlan = planFor({ code: 'OS' });
    expect(isPlanRouteBlocked(osPlan, { csp: null, exit: null })).toBe(true);
    // Pola geometrik dengan parameter belum lengkap (PS tanpus belum ada)
    const psPlan = planFor({ code: 'PS', lengthNm: 30, widthNm: 12 });
    expect(isPlanRouteBlocked(psPlan, { csp: null, exit: null })).toBe(true);
    // Tanpa rencana / rencana kosong → fallback global legacy tetap boleh
    expect(isPlanRouteBlocked(undefined, { csp: null, exit: null })).toBe(false);
    expect(isPlanRouteBlocked(planFor({ code: '' }), { csp: null, exit: null })).toBe(false);
  });

  test('Summary: lembar diblokir → transit 0, OSE null, isValid false, tanpa fallback global', () => {
    const a = assetFor({ id: 'sru-os', name: 'SRU OS' });
    const summary = calculateIamsarAssetAllocationSummary(
      [a], GLOBAL_CSP, GLOBAL_EXIT, 500, undefined, new Set(['sru-os']),
    );
    const res = summary.perAsset[0];
    expect(res.isValid).toBe(false);
    expect(res.transitGoDistanceNm).toBe(0); // bukan jarak ke GLOBAL_CSP (>0)
    expect(res.transitBackDistanceNm).toBe(0);
    expect(res.oseMinutes).toBeNull();
    expect(res.statusMessage).toContain('Fail-closed');
    expect(res.statusMessage).toContain('Planner Override');
    expect(res.notes.join(' ')).toContain('tidak memakai CSP/Exit global');
    // Pembanding: tanpa blokir, lembar memakai fallback global (jarak > 0)
    const legacy = calculateIamsarAssetAllocationSummary([a], GLOBAL_CSP, GLOBAL_EXIT, 500);
    expect(legacy.perAsset[0].transitGoDistanceNm).toBeGreaterThan(0);
  });

  test('calculateIamsarSruAssetBlocked — hasil fail-closed tanpa nilai rekaan', () => {
    const res = calculateIamsarSruAssetBlocked(assetFor({}), 'Fail-closed: uji.');
    expect(res.oseMinutes).toBeNull();
    expect(res.tsfMinutes).toBeNull();
    expect(res.sweepAreaNm2).toBe(0);
    expect(res.isValid).toBe(false);
    expect(res.statusMessage).toBe('Fail-closed: uji.');
  });
});

/* ============================================================
 * §18.2 — Bounded iteration event-driven
 * ========================================================== */
describe('§18.2 — Bounded iteration event-driven', () => {
  test('Setiap perubahan S = satu iterasi tercatat dengan nilai S prev → baru', () => {
    let p = planFor({ code: 'PS', prelimSnm: 5, orientationDeg: 45, lengthNm: 30, widthNm: 12, center: AREA_CENTER });
    p = recordChainIteration(p, {
      sNm: 5, sSource: 'preliminary', csp: { lat: 3.5, lng: 127.3 }, exit: { lat: 3.55, lng: 127.4 },
      transitGoNm: 40, transitBackNm: 41, oseMinutes: 120,
    });
    expect(p.history).toHaveLength(1);
    expect(p.history[0].prevSnm).toBeNull(); // iterasi pertama — belum ada S sebelumnya
    p = recordChainIteration(p, {
      sNm: 2.4, sSource: 'ea-final', csp: { lat: 3.52, lng: 127.32 }, exit: { lat: 3.56, lng: 127.42 },
      transitGoNm: 38, transitBackNm: 39, oseMinutes: 125, transitGoMin: 16.3, transitBackMin: 15.6, ztaNm2: 310.5,
    });
    expect(p.history).toHaveLength(2);
    expect(p.history[1].prevSnm).toBe(5); // S sebelumnya tersimpan
    expect(p.history[1].sNm).toBe(2.4); // nilai S terbaru
  });

  test('Dampak CSP/Exit/jarak & waktu transit/OSE/Z tercatat per iterasi (§18.2.3)', () => {
    let p = planFor({ code: 'PS' });
    p = recordChainIteration(p, {
      sNm: 2.4, sSource: 'ea-final',
      csp: { lat: 3.52, lng: 127.32 }, exit: { lat: 3.56, lng: 127.42 },
      transitGoNm: 38, transitBackNm: 39, transitGoMin: 16.3, transitBackMin: 15.6,
      oseMinutes: 125, ztaNm2: 310.5,
    });
    const it = p.history[0];
    expect(it.csp).toEqual({ lat: 3.52, lng: 127.32 });
    expect(it.exit).toEqual({ lat: 3.56, lng: 127.42 });
    expect(it.transitGoNm).toBe(38);
    expect(it.transitBackNm).toBe(39);
    expect(it.transitGoMin).toBeCloseTo(16.3, 9);
    expect(it.transitBackMin).toBeCloseTo(15.6, 9);
    expect(it.oseMinutes).toBe(125);
    expect(it.ztaNm2).toBeCloseTo(310.5, 9);
    // Perubahan Z saja (OSE sama) → iterasi baru (signature memasukkan Z)
    const p2 = recordChainIteration(p, {
      sNm: 2.4, sSource: 'ea-final',
      csp: { lat: 3.52, lng: 127.32 }, exit: { lat: 3.56, lng: 127.42 },
      transitGoNm: 38, transitBackNm: 39, transitGoMin: 16.3, transitBackMin: 15.6,
      oseMinutes: 125, ztaNm2: 312,
    });
    expect(p2.history).toHaveLength(2);
  });

  test('Iterasi identik tidak dicatat dua kali; riwayat dibatasi 48 entri (tanpa loop)', () => {
    const entry = {
      sNm: 3, sSource: 'preliminary' as const, csp: { lat: 3.5, lng: 127.3 }, exit: { lat: 3.55, lng: 127.4 },
      transitGoNm: 40, transitBackNm: 41, oseMinutes: 120,
    };
    const p1 = recordChainIteration(planFor({ code: 'PS' }), entry);
    const p2 = recordChainIteration(p1, entry);
    expect(p2.history).toHaveLength(p1.history.length);
    let p = planFor({ code: 'PS', maxIterations: 5 });
    for (let i = 0; i < 60; i += 1) {
      p = recordChainIteration(p, { ...entry, sNm: 1 + i * 0.1 });
    }
    expect(p.history.length).toBeLessThanOrEqual(48);
    expect(p.history[p.history.length - 1].sNm).toBeCloseTo(1 + 59 * 0.1, 9);
  });

  test('Deteksi osilasi hasil A→B→A → tidak stabil (§18.2.4)', () => {
    let p = planFor({ code: 'PS' });
    const mk = (s: number, lat: number) => ({
      sNm: s, sSource: 'ea-final' as const,
      csp: { lat, lng: 127.3 }, exit: { lat: lat + 0.05, lng: 127.4 },
      transitGoNm: 30 + s, transitBackNm: 31 + s, oseMinutes: 90 + s,
    });
    p = recordChainIteration(p, mk(3, 3.5));      // A
    expect(detectOscillation(p)).toBe(false);
    p = recordChainIteration(p, mk(2.4, 3.52));   // B
    expect(detectOscillation(p)).toBe(false);
    p = recordChainIteration(p, mk(3, 3.5));      // A lagi
    expect(detectOscillation(p)).toBe(true);
    // Tanpa osilasi (monoton) → false
    let q = planFor({ code: 'PS' });
    q = recordChainIteration(q, mk(3, 3.5));
    q = recordChainIteration(q, mk(2.4, 3.52));
    q = recordChainIteration(q, mk(2.0, 3.54));
    expect(detectOscillation(q)).toBe(false);
  });

  test('Pergantian nilai S melewati batas (semua sumber) → Planner Review Required', () => {
    let p = planFor({ code: 'PS', maxIterations: 4 });
    const mk = (s: number, src: 'preliminary' | 'ea-final') => ({
      sNm: s, sSource: src, csp: { lat: 3.5, lng: 127.3 }, exit: { lat: 3.55, lng: 127.4 },
      transitGoNm: 30 + s, transitBackNm: 31 + s, oseMinutes: 90 + s,
    });
    // 6 entri → 5 pergantian nilai S (campuran sumber — semua tercatat §18.2.1)
    const list: Array<[number, 'preliminary' | 'ea-final']> = [
      [3, 'preliminary'], [2.4, 'ea-final'], [2.0, 'preliminary'], [1.6, 'ea-final'], [1.2, 'ea-final'], [0.8, 'ea-final'],
    ];
    for (const [s, src] of list) p = recordChainIteration(p, mk(s, src));
    expect(countTrackSpacingChanges(p)).toBe(5);
    expect(countTrackSpacingChanges(p)).toBeGreaterThan(p.maxIterations);
    const status = resolveChainStatus({
      plan: p, sNm: 1.2, sSource: 'ea-final', pointsOk: true,
      sChangeCount: countTrackSpacingChanges(p),
      oscillating: detectOscillation(p),
      lastRecordedSig: iterationSignature(p.history[p.history.length - 1]),
      currentSig: iterationSignature(p.history[p.history.length - 1]),
    });
    expect(status).toBe('planner-review');
    // Osilasi saja (di bawah batas) → juga Planner Review Required
    const statusOsc = resolveChainStatus({
      plan: { ...planFor({ code: 'PS', maxIterations: 5 }), history: p.history },
      sNm: 1.2, sSource: 'ea-final', pointsOk: true,
      sChangeCount: 2, oscillating: true,
      lastRecordedSig: iterationSignature(p.history[p.history.length - 1]),
      currentSig: iterationSignature(p.history[p.history.length - 1]),
    });
    expect(statusOsc).toBe('planner-review');
  });

  test('Konfirmasi planner mengunci signature; perubahan baru = tidak final lagi (§18.2.7-8)', () => {
    const entry = {
      sNm: 2.4, sSource: 'ea-final' as const, csp: { lat: 3.52, lng: 127.32 }, exit: { lat: 3.56, lng: 127.42 },
      transitGoNm: 38, transitBackNm: 39, oseMinutes: 125,
    };
    const p1 = recordChainIteration(planFor({ code: 'PS' }), entry);
    const sig1 = iterationSignature(p1.history[0]);
    // Dikonfirmasi pada signature iterasi ini → final
    const confirmed = resolveChainStatus({
      plan: { ...p1, confirmed: true, confirmedSig: sig1 },
      sNm: 2.4, sSource: 'ea-final', pointsOk: true,
      sChangeCount: 0, lastRecordedSig: sig1, currentSig: sig1,
    });
    expect(confirmed).toBe('confirmed');
    // Iterasi BARU setelah konfirmasi (S berubah 2.4 → 2.0) → TIDAK final lagi
    const p2 = recordChainIteration(p1, { ...entry, sNm: 2.0, transitGoNm: 36 });
    const sig2 = iterationSignature(p2.history[1]);
    // Selama iterasi baru BELUM tercatat (current ≠ recorded) → status transisi
    const pending = resolveChainStatus({
      plan: { ...p2, confirmed: true, confirmedSig: sig1 },
      sNm: 2.0, sSource: 'ea-final', pointsOk: true,
      sChangeCount: 1, lastRecordedSig: sig1, currentSig: sig2,
    });
    expect(pending).not.toBe('confirmed'); // tidak dikunci otomatis
    expect(pending).toBe('final-s-applied');
    // Setelah tercatat → menunggu konfirmasi ulang (bukan confirmed)
    const afterChange = resolveChainStatus({
      plan: { ...p2, confirmed: true, confirmedSig: sig1 },
      sNm: 2.0, sSource: 'ea-final', pointsOk: true,
      sChangeCount: 1, lastRecordedSig: sig2, currentSig: sig2,
    });
    expect(afterChange).toBe('stable-awaiting-confirm');
    // Konfirmasi ulang pada signature baru → final kembali
    const reconfirmed = resolveChainStatus({
      plan: { ...p2, confirmed: true, confirmedSig: sig2 },
      sNm: 2.0, sSource: 'ea-final', pointsOk: true,
      sChangeCount: 1, lastRecordedSig: sig2, currentSig: sig2,
    });
    expect(reconfirmed).toBe('confirmed');
    // Data lama (confirmedSig null — sebelum §18) → perilaku legacy
    const legacy = resolveChainStatus({
      plan: { ...p1, confirmed: true, confirmedSig: null },
      sNm: 2.4, sSource: 'ea-final', pointsOk: true,
      sChangeCount: 0, lastRecordedSig: sig1, currentSig: sig1,
    });
    expect(legacy).toBe('confirmed');
  });
});

/* ============================================================
 * §18.3 — Ekspor Excel: CSP & Exit Point masih GLOBAL
 * ========================================================== */
describe('§18.3 — Ekspor Excel CSP/Exit global', () => {
  test('Fasilitas dengan pasangan berbeda dari global → peringatan konsistensi', () => {
    const check = excelGlobalReferenceCheck(
      [
        { assetId: 'a1', label: 'KN-01', csp: GLOBAL_CSP, exit: GLOBAL_EXIT },
        { assetId: 'a2', label: 'KN-02', csp: { lat: 3.52, lng: 127.32 }, exit: { lat: 3.61, lng: 127.41 } },
      ],
      GLOBAL_CSP,
      GLOBAL_EXIT,
    );
    expect(check.multiPairWarning).toBe(true);
    expect(check.differingAssetIds).toEqual(['a2']);
    expect(check.differingLabels).toEqual(['KN-02']);
    expect(check.distinctPairs).toHaveLength(2);
  });

  test('Semua fasilitas identik dengan pasangan global → tanpa peringatan', () => {
    const check = excelGlobalReferenceCheck(
      [
        { assetId: 'a1', label: 'KN-01', csp: GLOBAL_CSP, exit: GLOBAL_EXIT },
        { assetId: 'a2', label: 'KN-02', csp: GLOBAL_CSP, exit: GLOBAL_EXIT },
      ],
      GLOBAL_CSP,
      GLOBAL_EXIT,
    );
    expect(check.multiPairWarning).toBe(false);
    expect(check.differingAssetIds).toHaveLength(0);
    expect(check.distinctPairs).toHaveLength(1);
  });

  test('Informasi batasan selalu ada — tanpa klaim dukungan per-SRU', () => {
    const empty = excelGlobalReferenceCheck([], null, null);
    expect(empty.notice).toBe(IAMSAR_EXCEL_GLOBAL_NOTICE);
    expect(IAMSAR_EXCEL_GLOBAL_NOTICE).toContain('GLOBAL');
    expect(IAMSAR_EXCEL_GLOBAL_NOTICE).toContain('belum ditulis per SRU');
    expect(IAMSAR_EXCEL_GLOBAL_NOTICE).toContain('Template & formula asli tidak diubah');
    // Dua fasilitas beda pasangan tanpa global pun → ≥ 2 pasangan unik
    const check = excelGlobalReferenceCheck(
      [
        { assetId: 'a1', label: 'KN-01', csp: GLOBAL_CSP, exit: GLOBAL_EXIT },
        { assetId: 'a2', label: 'KN-02', csp: { lat: 1, lng: 2 }, exit: { lat: 3, lng: 4 } },
      ],
      null,
      null,
    );
    expect(check.multiPairWarning).toBe(true);
  });
});
