/**
 * PROFIL IAMSAR — pengisian bertahap TAHAP 6A-6J.
 *
 * Status pengisian (dasar: docs/IAMSAR_INVENTORY.md):
 *  - 6C ✅: engine Datum marine (App. K-13/K-31, WGS-84) + Tabel N-1/N-2/N-3
 *    (App. N hal. N-4) — uji golden Appendix Q (tests/methods/iamsarDatum.test.ts).
 *  - 6D ✅: sweep width Tabel N-4/N-5/N-6/N-9 + faktor N-7/N-8 (App. N
 *    hal. N-5…N-8) — uji sampel + golden §4.6.7 (tests/methods/iamsarSweepWidth.test.ts).
 *  - 6E ✅: POD, effort & alokasi (Tabel N-10, worksheet Zta App. L-2,
 *    effort allocation App. L-9, coverage/POD/POS §4.6.13–4.6.16, graf fs
 *    N-5/N-6/N-7 & POD N-10) — uji golden App. Q-9…Q-12
 *    (tests/methods/iamsarPodEffort.test.ts).
 *  - 6F ✅: leeway Figure N-2/N-3 (App. N hal. N-2…N-3) + kurva lingkungan
 *    N-13/N-14 (hal. N-19) + validasi penuh ADW B.1–B.13 (App. K) — uji
 *    tests/methods/iamsarLeeway.test.ts, iamsarSurvival.test.ts, iamsarAdw.test.ts.
 *  - Sisa (6B, 6G-6J): pola & rute, form Vol III, ekspor berlabel edisi.
 *
 * Aturan yang terikat keputusan pengguna:
 *  - Satu implementasi bersama untuk bagian generik (src/lib/sar/, termasuk
 *    fisika AWA/ADW, computeE, dan Table N-13/N-14 yang sudah terdigitasi
 *    dari IAMSAR); yang spesifik IAMSAR ditulis di folder ini.
 *  - Geodesi WGS-84 (Vincenty, src/lib/sar/upsGeodesic.ts) untuk posisi datum
 *    & jarak panjang; jangan memakai geodesi bola profil AusSAR.
 *  - Perilaku profil AusSAR JANGAN disentuh: dibekukan tests/baseline.
 *  - Tabel/referensi tetap memakai penamaan IAMSAR asli (N-1, N-4, N-10, dsb.).
 *  - Nilai/provenance tiap tabel didokumentasikan di registry
 *    (pola referenceTables.ts) dan wajib berlabel edisi pada output/ekspor.
 */
import type { SarProfile } from '../profile';
import { IAMSAR_WORKSHEET_REFS, iamsarReferenceBaseUrl, iamsarReferenceDocs } from './reference';
import {
  computeDVe,
  computeDe,
  computeDatumPositions,
  computeDivergenceDistanceNm,
  computeInitialPositionError,
  computeMarineDatum,
  computeSearchFacilityError,
  computeSurfaceDrift,
} from './datum';
import {
  lookupDrErrorRateN3,
  lookupFixErrorN1,
  lookupFixErrorN2,
} from './tablesN';
import {
  computeCorrectedSweepWidthNm,
  lookupFsN8,
  lookupFwN7,
  lookupWuN4,
  lookupWuN5,
  lookupWuN6,
  lookupWuN9,
  selectAirVisibilityBandNm,
  selectMarineVisibilityBandNm,
} from './sweepWidthN';
import {
  computeAreaSearchedNm2,
  computeCorrectedSweepWidthZta,
  computeCoverageFactor,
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
  lookupFtN10,
  lookupOptimalSearchFactorLine,
  lookupOptimalSearchFactorPoint,
  lookupPodIdeal,
  updatePocAfterUnsuccessfulSearch,
} from './podEffort';
import {
  computeIamsarLeewayVector,
  getIamsarLeewayEntry,
  lookupIamsarLeewaySpeedKts,
} from './leewayN';
import { lookupSurvivalTimeHours, lookupWindChillZone } from './survivalN';
import {
  buildIamsarSearchPattern,
  computeCscVesselSpeedKts,
} from './patternsN';
import { buildIamsarPlotScene, buildIamsarUpsScene } from './plotSceneN';
import {
  lookupCumulativePosLine,
  lookupCumulativePosPoint,
} from './posGraphsN';
import {
  assessMarineWorksheetApplicability,
  assertMarineChainAllowed,
} from './applicability';
import {
  buildBriefingForm,
  buildDebriefingForm,
  buildSearchActionPlanMessage,
  buildSitrepFull,
  buildSitrepShort,
} from './volIIIFormsN';

/**
 * Registry hitung profil IAMSAR — 6C (Datum marine + Tabel N-1/N-2/N-3), 6D
 * (sweep width Tabel N-4…N-9), 6E (POD, effort & alokasi App. L), 6F
 * (leeway N-2/N-3 + kurva lingkungan N-13/N-14), 6G (pola pencarian
 * §5.5/§5.6 + graf cumulative POS N-11/N-12 + PlotScene) dan 6H (form &
 * checklist Vol III: SITREP, briefing/debriefing, search action plan).
 * worksheets tetap [] (UI wiring sub-tahap berikutnya); fungsi generik
 * (computeE, addVectors, upsGeodesic) tetap hidup di src/lib/sar/.
 */
const calculations = {
  // Tabel N-1/N-2/N-3 (App. N hal. N-4 — komponen X & Y worksheet E).
  lookupFixErrorN1,
  lookupFixErrorN2,
  lookupDrErrorRateN3,
  // Worksheet E (App. K-31): X, De, Y → E (via computeE generik).
  computeInitialPositionError,
  computeSearchFacilityError,
  computeDVe,
  computeDe,
  // Datum worksheet marine (App. K-13–K-15): drift TWC⊕LW, posisi datum
  // WGS-84, DD, dan worksheet E terlampir + SR (computeMarineDatum).
  computeSurfaceDrift,
  computeDatumPositions,
  computeDivergenceDistanceNm,
  computeMarineDatum,
  // Sweep width (App. N hal. N-5…N-8): Wu N-4/N-5/N-6/N-9, faktor fw N-7 &
  // fs N-8, rantai koreksi W = Wu × fw × fs (§4.6.7).
  lookupWuN4,
  lookupWuN5,
  lookupWuN6,
  lookupWuN9,
  lookupFwN7,
  lookupFsN8,
  computeCorrectedSweepWidthNm,
  selectMarineVisibilityBandNm,
  selectAirVisibilityBandNm,
  // Effort & alokasi (App. L-1…L-9; Tabel N-10; §4.6.12–4.6.16): worksheet
  // Zta, coverage, rantai alokasi fs/Ro/Ao/Co/So, POD & POS. Kurva graf
  // (fs N-5/N-6/N-7, POD ideal N-10) = APPROX baca graf — lihat podEffort.ts.
  lookupFtN10,
  computeSearchEnduranceH,
  computeCorrectedSweepWidthZta,
  computeSearchEffortNm2,
  computeAreaSearchedNm2,
  computeTotalAvailableEffortNm2,
  computeCoverageFactor,
  computeCoverageFactorParallelSweep,
  computeEffortFactor,
  computeRelativeEffort,
  computeCumulativeRelativeEffort,
  lookupOptimalSearchFactorPoint,
  lookupOptimalSearchFactorLine,
  computeOptimalSearchRadiusNm,
  computeOptimalSearchAreaNm2,
  computeOptimalCoverageFactor,
  computeOptimalTrackSpacingNm,
  computePodNormal,
  lookupPodIdeal,
  computePos,
  updatePocAfterUnsuccessfulSearch,
  // Leeway IAMSAR (App. N hal. N-2…N-3, Figure N-2/N-3): entri legenda dengan
  // sudut divergensi & leeway error tercetak (VERIFIED); kecepatan leeway dari
  // garis graf terukur (APPROX). Vektor = downwind ± divergensi (sisi operator).
  lookupIamsarLeewaySpeedKts,
  computeIamsarLeewayVector,
  getIamsarLeewayEntry,
  // Kurva lingkungan (App. N hal. N-19): zona wind chill (VERIFIED) & kurva
  // survival time (APPROX; bukan recommended search time — catatan di-echo).
  lookupWindChillZone,
  lookupSurvivalTimeHours,
  // 6G — Pola pencarian §5.5/§5.6 (katalog VERIFIED; geometri PS/CS/SS/VS via
  // engine bersama; TSR/TSN geometri Fig 5-4/5-5; CSC formula §5.5.13) dan
  // graf cumulative POS N-11/N-12 (APPROX, pencarian optimal) + PlotScene.
  lookupCumulativePosPoint,
  lookupCumulativePosLine,
  buildIamsarSearchPattern,
  computeCscVesselSpeedKts,
  buildIamsarPlotScene,
  // 6J — gerbang anti-salah-pakai (matriks applicability worksheet,
  // skenario ENV-01…ENV-12 = tests/iamsarIntegration.test.ts).
  assessMarineWorksheetApplicability,
  assertMarineChainAllowed,
  // 6H — form & checklist Vol III (SITREP App. D, briefing/debriefing App. E,
  // search action plan message §12) — builder form berlabel edisi.
  buildSitrepShort,
  buildSitrepFull,
  buildBriefingForm,
  buildDebriefingForm,
  buildSearchActionPlanMessage,
} as const;

export const iamsarProfile: SarProfile = {
  id: 'iamsar',
  label: 'IAMSAR',
  edition: 'IAMSAR Manual Vol I-III (2022)',
  notPopulated: true,
  reference: {
    // TAHAP 5 + langkah 1–4 checklist §8 (2026-11-21): baseUrl dari env
    // NEXT_PUBLIC_R2_IAMSAR_BASE (null = belum dikonfigurasi). PDF Vol I–III
    // 2022 telah diterima, terverifikasi, dan diunggah pengguna ke R2 →
    // DOCS_TEMPLATE dipromosikan menjadi docs aktif via
    // iamsarReferenceDocs() ([] bila env kosong — tanpa silent default).
    // Getter (bukan nilai beku saat import): baseUrl/docs dievaluasi ulang
    // setiap akses — lingkungan dengan .env.local produksi (NEXT_PUBLIC_*)
    // dan CI tanpa env sama-sama deterministik di uji kontrak.
    get baseUrl() {
      return iamsarReferenceBaseUrl();
    },
    get docs() {
      return iamsarReferenceDocs();
    },
    // worksheetRefs TERISI (percontohan W1/W2, 2026-11-22): pemetaan tab →
    // halaman PDF ASLI di R2 (IAMSAR_WORKSHEET_REFS; konvensi (pdf:a-b) di
    // reference.ts). Panel form asli dipasang di ws1 dulu (percontohan),
    // tab lain menyusul satu per satu.
    worksheetRefs: IAMSAR_WORKSHEET_REFS,
  },
  // 6C+6D+6E+6F: datum marine, sweep width N-4…N-9, POD/effort/alokasi App. L,
  // leeway N-2/N-3 & kurva lingkungan N-13/N-14.
  // Sisa pengisian bertahap 6B, 6G-6J — lihat docs/IAMSAR_INVENTORY.md §9.
  calculations,
  worksheets: [],
  // 6G: antarmuka PlotScene/UPS — layer `iamsar:…` berlabel edisi.
  buildPlotScene: buildIamsarPlotScene,
  buildUpsScene: buildIamsarUpsScene,
};
