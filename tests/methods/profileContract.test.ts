/**
 * TAHAP 3+4 — Uji kontrak dua profil.
 * 1. Profil default = aussar (fallback server/SSR & storage kosong/invalid).
 * 2. Kontrak ausSarProfile: reference (4 dokumen R2 + 6 rujukan worksheet)
 *    dan registry calculations memakai FUNGSI YANG SAMA PERSIS dengan modul
 *    yang dipindah (identitas instance via shim jalur lama).
 * 3. Hasil hitung via profil = nilai golden baseline (drift.json).
 * 4. iamsarProfile = kerangka BELUM DIISI (notPopulated, registry kosong).
 * 5. TAHAP 4: toggle profil (set/get), persistensi localStorage
 *    `sar.activeProfile`, validasi nilai asing → fallback, dan pemisahan
 *    state (kerangka tidak punya akses hitung/builder/ekspor).
 * 6. TAHAP 5: URL referensi IAMSAR pakai env override atau fallback permanen
 *    ke bucket yang sudah diverifikasi; Vol I/II/III tetap tersedia tanpa env.
 */
import { afterEach, describe, test, expect } from 'bun:test';
import {
  getActiveProfile,
  getActiveProfileId,
  initializeActiveProfile,
  listProfiles,
  readStoredProfileId,
  setActiveProfileId,
} from '../../src/methods/activeProfile';
import { ausSarProfile } from '../../src/methods/aussar';
import { iamsarProfile } from '../../src/methods/iamsar';
import { DOCS_TEMPLATE, IAMSAR_REFERENCE_BASE_FALLBACK, IAMSAR_WORKSHEET_REFS, iamsarDocUrl, iamsarFormPageUrl, iamsarProxyDocUrl, iamsarReferenceBaseUrl, iamsarReferenceDocs, parseIamsarFormPages, R2_IAMSAR_BASE_ENV_KEY } from '../../src/methods/iamsar/reference';
import { canonical, loadGolden } from '../baseline/helpers';
import {
  computeW2Row as shimComputeW2Row,
} from '../../src/lib/sar/wscPodTables';
import { computeW2Row as movedComputeW2Row } from '../../src/methods/aussar/tables';
import {
  LEEWAY_OBJECT_TYPES as shimLeeway,
} from '../../src/lib/sar/sarCalculations';
import { LEEWAY_OBJECT_TYPES as movedLeeway } from '../../src/methods/aussar/calculations';

describe('Kontrak dua profil (TAHAP 3)', () => {
  test('Profil default = ausSarProfile (aussar) — tanpa pilihan tersimpan', () => {
    // initializeActiveProfile(null) meniru kondisi server/SSR & storage kosong.
    expect(initializeActiveProfile(null)).toBe('aussar');
    const active = getActiveProfile();
    expect(active.id).toBe('aussar');
    expect(active).toBe(ausSarProfile);
    expect(active.notPopulated).toBe(false);
  });

  test('ausSarProfile.reference = konfigurasi dokumen R2 AusSAR (4 dokumen, 6 rujukan WS)', () => {
    expect(ausSarProfile.reference.baseUrl).toContain('r2.dev');
    expect(ausSarProfile.reference.docs).toHaveLength(4);
    expect(ausSarProfile.reference.docs.map((d) => d.id)).toEqual([
      'combined', 'appendix-i', 'appendix-j', 'appendix-k',
    ]);
    expect(ausSarProfile.reference.worksheetRefs).toHaveLength(6);
  });

  test('Registry calculations profil = instance modul pindahan (identitas via shim jalur lama)', () => {
    expect(shimComputeW2Row).toBe(movedComputeW2Row);
    expect(shimLeeway).toBe(movedLeeway);
    for (const fnName of [
      'computeWC', 'computeLW', 'computeSweepWidth', 'computeWs1SearchArea',
      'computeDatumWs1', 'computeW2Row', 'computeW8Row', 'computePOD',
      'calculateIntercept',
    ] as const) {
      expect(typeof ausSarProfile.calculations[fnName]).toBe('function');
    }
  });

  test('Hasil hitung via profil = golden baseline (leeway raft-46 & datum WS1)', () => {
    const goldenDrift = canonical(loadGolden('drift.json')) as Record<string, unknown>;
    const leewayGolden = (goldenDrift.leewayRaft as Record<string, unknown>).result;
    const obj = (ausSarProfile.calculations.getLeewayObjectById as (id: string) => unknown)('raft-46-person');
    const lw = canonical((ausSarProfile.calculations.computeLW as (a: number, b: number, o: unknown) => unknown)(75, 15, obj));
    expect(lw).toEqual(leewayGolden);
    const ws1 = canonical((ausSarProfile.calculations.computeDatumWs1 as (i: unknown) => unknown)({
      lkp: { lat: -5.0, lng: 110.5 }, hours: 6,
      seaCurrentDir: 30, seaCurrentSpeed: 0.8,
      windFrom: 60, windSpeed: 15,
      leewayRate: 0.035, leewayModifier: 0, leewayDivergenceDeg: 25,
      x: 0.1, y: 0.5, dePercent: 12.5, searchNumber: 1,
    }));
    expect(ws1).toEqual(goldenDrift.ws1);
  });

  test('iamsarProfile = kerangka (UI belum diisi; 6C+6D+6E mengisi engine)', () => {
    expect(iamsarProfile.id).toBe('iamsar');
    // notPopulated tetap true — halaman kerangka TAHAP 4 tidak berubah.
    expect(iamsarProfile.notPopulated).toBe(true);
    // 6C: engine datum marine + tabel N-1/N-2/N-3 (uji golden
    // tests/methods/iamsarDatum.test.ts); 6D: sweep width N-4…N-9 (uji
    // tests/methods/iamsarSweepWidth.test.ts); 6E: POD/effort/alokasi
    // App. L (uji tests/methods/iamsarPodEffort.test.ts) — TIDAK ada
    // fungsi AusSAR yang bocor ke sini.
    const calcKeys = Object.keys(iamsarProfile.calculations as Record<string, unknown>);
    for (const key of [
      'lookupFixErrorN1', 'lookupFixErrorN2', 'lookupDrErrorRateN3',
      'computeInitialPositionError', 'computeSearchFacilityError',
      'computeDVe', 'computeDe', 'computeSurfaceDrift',
      'computeDatumPositions', 'computeDivergenceDistanceNm', 'computeMarineDatum',
      'lookupWuN4', 'lookupWuN5', 'lookupWuN6', 'lookupWuN9',
      'lookupFwN7', 'lookupFsN8', 'computeCorrectedSweepWidthNm',
      'selectMarineVisibilityBandNm', 'selectAirVisibilityBandNm',
      'lookupFtN10', 'computeSearchEnduranceH', 'computeCorrectedSweepWidthZta',
      'computeSearchEffortNm2', 'computeAreaSearchedNm2',
      'computeTotalAvailableEffortNm2', 'computeCoverageFactor',
      'computeCoverageFactorParallelSweep', 'computeEffortFactor',
      'computeRelativeEffort', 'computeCumulativeRelativeEffort',
      'lookupOptimalSearchFactorPoint', 'lookupOptimalSearchFactorLine',
      'computeOptimalSearchRadiusNm', 'computeOptimalSearchAreaNm2',
      'computeOptimalCoverageFactor', 'computeOptimalTrackSpacingNm',
      'computePodNormal', 'lookupPodIdeal', 'computePos',
      'updatePocAfterUnsuccessfulSearch',
      'lookupIamsarLeewaySpeedKts', 'computeIamsarLeewayVector', 'getIamsarLeewayEntry',
      'lookupWindChillZone', 'lookupSurvivalTimeHours',
      'lookupCumulativePosPoint', 'lookupCumulativePosLine', 'buildIamsarSearchPattern',
      'computeCscVesselSpeedKts', 'buildIamsarPlotScene',
      'buildSitrepShort', 'buildSitrepFull', 'buildBriefingForm',
      'buildDebriefingForm', 'buildSearchActionPlanMessage',
      'assessMarineWorksheetApplicability', 'assertMarineChainAllowed',
    ]) {
      expect(calcKeys).toContain(key);
    }
    expect(calcKeys).toHaveLength(58);
    // UI kerangka belum diisi (worksheets []). Referensi: sejak langkah 4
    // checklist §8 (2026-11-21) docs aktif = iamsarReferenceDocs() — [] bila
    // env baseUrl tidak diset (pastikan env bersih di sini agar kontrak
    // deterministik di CI maupun lokal yang memakai .env.local).
    // worksheetRefs: sejak percontohan W1 (2026-11-22) TERISI — registry
    // statis IAMSAR_WORKSHEET_REFS (tak tergantung env), lihat describe di
    // akhir file; fallback menjaga docs tetap tersedia tanpa env.
    const prevBase = process.env[R2_IAMSAR_BASE_ENV_KEY];
    delete process.env[R2_IAMSAR_BASE_ENV_KEY];
    try {
      expect(iamsarProfile.worksheets).toEqual([]);
      expect(iamsarProfile.reference.docs).toEqual(iamsarReferenceDocs());
      expect(iamsarProfile.reference.docs).toHaveLength(3);
      expect(iamsarProfile.reference.worksheetRefs).toBe(IAMSAR_WORKSHEET_REFS);
      expect(iamsarProfile.reference.worksheetRefs.map((r) => r.ws)).toEqual(['ws1', 'ws2']);
      // TAHAP 5: baseUrl fallback tersedia saat env tidak dipasang.
      expect(iamsarProfile.reference.baseUrl).toBe(iamsarReferenceBaseUrl());
    } finally {
      if (prevBase !== undefined) process.env[R2_IAMSAR_BASE_ENV_KEY] = prevBase;
    }
  });
});

describe('Toggle profil & persistensi (TAHAP 4)', () => {
  afterEach(() => {
    // Kembalikan state modul — urutan uji tidak boleh saling memengaruhi.
    setActiveProfileId('aussar', null);
  });

  test('setActiveProfileId mengganti profil aktif (iamsar ↔ aussar)', () => {
    setActiveProfileId('iamsar', null);
    expect(getActiveProfileId()).toBe('iamsar');
    expect(getActiveProfile()).toBe(iamsarProfile);
    setActiveProfileId('aussar', null);
    expect(getActiveProfileId()).toBe('aussar');
    expect(getActiveProfile()).toBe(ausSarProfile);
  });

  test('Pilihan dipersist ke storage dengan kunci `sar.activeProfile`', () => {
    const store = new Map<string, string>();
    const fake = {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => void store.set(key, value),
    };
    setActiveProfileId('iamsar', fake);
    expect(store.get('sar.activeProfile')).toBe('iamsar');
    expect(readStoredProfileId(fake)).toBe('iamsar');
  });

  test('readStoredProfileId: nilai asing / storage kosong → fallback aussar', () => {
    expect(readStoredProfileId({ getItem: () => 'nilai-tak-dikenal' })).toBe('aussar');
    expect(readStoredProfileId({ getItem: () => null })).toBe('aussar');
    expect(readStoredProfileId(null)).toBe('aussar');
  });

  test('initializeActiveProfile menerapkan pilihan tersimpan (pola mount klien)', () => {
    expect(initializeActiveProfile({ getItem: () => 'iamsar' })).toBe('iamsar');
    expect(getActiveProfile()).toBe(iamsarProfile);
    expect(initializeActiveProfile(null)).toBe('aussar');
    expect(getActiveProfile()).toBe(ausSarProfile);
  });

  test('listProfiles = [aussar, iamsar] (urutan toggle header)', () => {
    expect(listProfiles().map((profile) => profile.id)).toEqual(['aussar', 'iamsar']);
  });

  test('Pemisahan state §5b: profil kerangka tanpa fungsi AusSAR; builder 6G milik IAMSAR', () => {
    // Kerangka (notPopulated) dirender sebagai halaman kerangka — tidak boleh
    // punya jalur apa pun ke logika/state AusSAR (uji jaring pengaman).
    // Sejak 6C registry berisi engine datum IAMSAR — fungsi AusSAR tidak
    // boleh muncul di sini. Sejak 6G builder PlotScene/UPS IAMSAR terisi
    // (antarmuka Tahap 4) — tetapi exports tetap kosong.
    expect(iamsarProfile.notPopulated).toBe(true);
    const calcKeys = Object.keys(iamsarProfile.calculations as Record<string, unknown>);
    expect(calcKeys).not.toContain('computeWs1SearchArea');
    expect(calcKeys).not.toContain('computeW2Row');
    expect(calcKeys).not.toContain('computePOD');
    expect(typeof iamsarProfile.buildPlotScene).toBe('function');
    expect(typeof iamsarProfile.buildUpsScene).toBe('function');
    expect(iamsarProfile.exports).toBeUndefined();
  });
});

describe('Referensi IAMSAR — env & template (TAHAP 5)', () => {
  test('baseUrl env: trim + buang trailing slash; kosong/tak ada → fallback', () => {
    // Simpan-restore env agar uji tidak bocor ke proses/uji lain.
    const prev = process.env[R2_IAMSAR_BASE_ENV_KEY];
    try {
      process.env[R2_IAMSAR_BASE_ENV_KEY] = '  https://pub-contoh.r2.dev/IAMSAR/  ';
      expect(iamsarReferenceBaseUrl()).toBe('https://pub-contoh.r2.dev/IAMSAR');
      process.env[R2_IAMSAR_BASE_ENV_KEY] = '';
      expect(iamsarReferenceBaseUrl()).toBe(IAMSAR_REFERENCE_BASE_FALLBACK);
      delete process.env[R2_IAMSAR_BASE_ENV_KEY];
      expect(iamsarReferenceBaseUrl()).toBe(IAMSAR_REFERENCE_BASE_FALLBACK);
    } finally {
      if (prev === undefined) delete process.env[R2_IAMSAR_BASE_ENV_KEY];
      else process.env[R2_IAMSAR_BASE_ENV_KEY] = prev;
    }
  });

  test('DOCS_TEMPLATE = 3 volume IAMSAR, nama file aktual R2 (langkah 1–4 §8, 2026-11-21)', () => {
    expect(DOCS_TEMPLATE.map((doc) => doc.id)).toEqual([
      'iamsar-vol-i', 'iamsar-vol-ii', 'iamsar-vol-iii',
    ]);
    // Nama file = unggahan aktual pengguna di R2 (ada spasi → URL wajib
    // lewat iamsarDocUrl() yang meng-encodeURIComponent).
    expect(DOCS_TEMPLATE.map((doc) => doc.file)).toEqual([
      'iamsar 2022 vol 1.pdf', 'iamsar 2022 vol 2.pdf', 'iamsar 2022 vol 3.pdf',
    ]);
    // Metadata mengunci edisi 2022 (N-13/N-14 yang terdigitasi = Vol II 2022).
    expect(DOCS_TEMPLATE[1].title).toContain('2022');
    expect(DOCS_TEMPLATE[1].detail).toContain('Lampiran N');
  });

  test('iamsarDocUrl meng-encodeURIComponent nama file (spasi → %20)', () => {
    expect(iamsarDocUrl('https://pub-x.r2.dev/SAR-Calc', 'iamsar 2022 vol 1.pdf')).toBe(
      'https://pub-x.r2.dev/SAR-Calc/iamsar%202022%20vol%201.pdf',
    );
    expect(iamsarDocUrl('https://pub-x.r2.dev/SAR-Calc/', 'a b.pdf')).toBe(
      'https://pub-x.r2.dev/SAR-Calc/a%20b.pdf',
    );
  });

  test('viewer PDF manual memakai proxy same-origin dan meng-encode nama file', () => {
    expect(iamsarProxyDocUrl('iamsar 2022 vol 1.pdf')).toBe(
      '/api/iamsar-doc?file=iamsar%202022%20vol%201.pdf',
    );
  });

  test('iamsarReferenceDocs: env override atau fallback → 3 dokumen selalu aktif', () => {
    const prev = process.env[R2_IAMSAR_BASE_ENV_KEY];
    try {
      process.env[R2_IAMSAR_BASE_ENV_KEY] = 'https://pub-x.r2.dev/SAR-Calc';
      const docs = iamsarReferenceDocs();
      expect(docs).toHaveLength(3);
      expect(docs[0].file).toBe('iamsar 2022 vol 1.pdf');
      // Profil mengikuti helper (getter, bukan nilai beku saat import).
      expect(iamsarProfile.reference.docs).toHaveLength(3);
      expect(iamsarProfile.reference.baseUrl).toBe('https://pub-x.r2.dev/SAR-Calc');
      delete process.env[R2_IAMSAR_BASE_ENV_KEY];
      expect(iamsarReferenceDocs()).toHaveLength(3);
      expect(iamsarProfile.reference.docs).toHaveLength(3);
      expect(iamsarReferenceBaseUrl()).toBe(IAMSAR_REFERENCE_BASE_FALLBACK);
      expect(iamsarProfile.reference.baseUrl).toBe(IAMSAR_REFERENCE_BASE_FALLBACK);
    } finally {
      if (prev === undefined) delete process.env[R2_IAMSAR_BASE_ENV_KEY];
      else process.env[R2_IAMSAR_BASE_ENV_KEY] = prev;
    }
  });
});

describe('worksheetRefs IAMSAR → form asli (percontohan W1, 2026-11-22)', () => {
  test('registry: ws1 → Lampiran K hlm PDF 355–356 Vol II; ws2 → tabel N-4…N-9 (PDF 447–451)', () => {
    const ws1 = IAMSAR_WORKSHEET_REFS.find((r) => r.ws === 'ws1');
    expect(ws1).toBeDefined();
    if (!ws1) throw new Error('ws1 hilang dari registry worksheetRefs');
    expect(ws1.docIds).toEqual(['iamsar-vol-ii']);
    expect(ws1.refs).toContain('K-13');
    expect(parseIamsarFormPages(ws1.refs)).toEqual([355, 356]);
    const ws2 = IAMSAR_WORKSHEET_REFS.find((r) => r.ws === 'ws2');
    expect(ws2).toBeDefined();
    if (!ws2) throw new Error('ws2 hilang dari registry worksheetRefs');
    expect(parseIamsarFormPages(ws2.refs)).toEqual([447, 448, 449, 450, 451]);
    // Profil memakai registry yang sama persis (bukan salinan beku).
    expect(iamsarProfile.reference.worksheetRefs).toBe(IAMSAR_WORKSHEET_REFS);
  });

  test('tanpa penanda (pdf:…) / format salah → [] (tab tanpa form asli tak merender panel)', () => {
    expect(parseIamsarFormPages('Tabel I-1/I-2 (leeway)')).toEqual([]);
    expect(parseIamsarFormPages('salah format (pdf:abc)')).toEqual([]);
    expect(parseIamsarFormPages('terbalik (pdf:356-355)')).toEqual([]);
  });

  test('iamsarFormPageUrl: nama file ter-encode + fragment #page&view (iframe — tanpa CORS)', () => {
    expect(iamsarFormPageUrl('https://pub-x.r2.dev/SAR-Calc', 'iamsar 2022 vol 2.pdf', 355)).toBe(
      'https://pub-x.r2.dev/SAR-Calc/iamsar%202022%20vol%202.pdf#page=355&view=FitH',
    );
    expect(iamsarFormPageUrl('https://pub-x.r2.dev/SAR-Calc/', 'iamsar 2022 vol 2.pdf', 451)).toBe(
      'https://pub-x.r2.dev/SAR-Calc/iamsar%202022%20vol%202.pdf#page=451&view=FitH',
    );
  });

  test('docIds ws1 mengacu dokumen Vol II aktual yang aktif saat env diset', () => {
    const prev = process.env[R2_IAMSAR_BASE_ENV_KEY];
    try {
      process.env[R2_IAMSAR_BASE_ENV_KEY] = 'https://pub-x.r2.dev/SAR-Calc';
      const docs = iamsarReferenceDocs();
      const ws1 = IAMSAR_WORKSHEET_REFS.find((r) => r.ws === 'ws1');
      expect(ws1).toBeDefined();
      const doc = ws1 ? docs.find((d) => ws1.docIds.includes(d.id)) : undefined;
      expect(doc?.file).toBe('iamsar 2022 vol 2.pdf');
    } finally {
      if (prev === undefined) delete process.env[R2_IAMSAR_BASE_ENV_KEY];
      else process.env[R2_IAMSAR_BASE_ENV_KEY] = prev;
    }
  });
});
