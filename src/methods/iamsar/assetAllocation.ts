/**
 * KALKULASI ALOKASI ASET SRU — PROFIL IAMSAR (COPY FITUR dari AusSAR).
 *
 * Sumber: src/lib/sar/assetAllocation.ts (profil AusSAR) — disalin lalu
 * DIMODIFIKASI sesuai kebutuhan IAMSAR (permintaan operator, lembar EST
 * template Excel ASLI Formula_IAMSAR.xlsx kembali dipakai):
 *  1. ENGINE OSE mengikuti engine profil AusSAR (calculateSruAsset — TSF
 *     udara = total transit + variable transit piston 15%/turbin 10% +
 *     reserve 45'/30' + TAF cerah 0'/inter 30'/tempo 60'; TSF laut = Tr Go +
 *     Tr Back) dengan SATU PERBEDAAN: TIDAK ADA penghitungan EST (faktor
 *     0.85 × OSE milik lembar EST Diklat Basarnas tidak dipakai di profil
 *     IAMSAR). Worksheet berhenti di OSE; hasil OSE diteruskan ke worksheet
 *     Zta (L-1 baris 4) via matchAssetAllocation.
 *  2. Jarak transit diukur DI PETA dengan skala 1 menit peta = 1 NM
 *     (chartMinutesNm — metode menit peta), bukan geodesi bola.
 *  3. Luas sapuan A = Waktu Cari (OSE/60 jam) × V_search × S.
 *
 * Tipe aset (SruType/SruAssetInput) & klasifikasi domain tetap dipakai dari
 * modul AusSAR agar bank aset dan preset pangkalan berbagi satu sumber.
 */

import { type LatLng } from '@/lib/sar/sarCalculations';
import { type SruAssetInput } from '@/lib/sar/assetAllocation';
import { computeEstWorksheet, type EstRoutePoints } from './estWorksheet';

/**
 * Rute transit SATU lembar SRU (master prompt §7/§8): Transit Go =
 * Departure Point → CSP, Transit Back = Exit Point → Return Destination.
 * CSP/Exit Point per SRU berasal dari geometri search pattern lembar itu
 * (modul assetPattern) — TIDAK lagi satu CSP/Exit global untuk semua SRU.
 */
export interface IamsarAssetRoute {
  /** Commence Search Point (tujuan Transit Go) — geometri/override lembar. */
  csp: LatLng;
  /** Exit Point (awal rute Transit Back) — geometri/override lembar. */
  exitPoint: LatLng;
  /** Departure Point (default: posisi pangkalan lembar). */
  goFrom?: LatLng;
  /** Return Destination (default: posisi pangkalan lembar). */
  backTo?: LatLng;
  /** Transit Speed Go (kt) — default: V transit lembar. */
  goSpeedKts?: number;
  /** Transit Speed Back (kt) — default: V transit lembar. */
  backSpeedKts?: number;
}

/** Peta rute per Asset ID (multi-SRU — setiap fasilitas berdiri sendiri). */
export type IamsarAssetRoutesByAsset = Record<string, IamsarAssetRoute>;

/** Hasil hitung SATU lembar SRU (lembar EST template asli — tanpa EST 0.85). */
export interface IamsarAssetCalculation {
  asset: SruAssetInput;
  transitGoDistanceNm: number;
  transitGoHours: number;
  transitBackDistanceNm: number;
  transitBackHours: number;
  totalTransitHours: number;
  /** TSF (Total Safety Fuel) menit — null bila data udara belum lengkap. */
  tsfMinutes: number | null;
  /** Komponen TSF udara (null pada alut laut / engine-TAF belum diisi). */
  variableTransitMinutes: number | null;
  reserveMinutes: number | null;
  tafMinutes: number | null;
  enduranceMinutes: number;
  /** OSE (On Scene Endurance) menit = endurance − TSF (bila endurance > 0). */
  oseMinutes: number | null;
  /** OSE jam. */
  oseHours: number | null;
  /** Waktu cari (jam) = OSE / 60 — TANPA faktor EST 0.85 (profil IAMSAR). */
  searchTimeHours: number;
  /** Luas sapuan A (NM²) = searchTimeHours × V_search × S. */
  sweepAreaNm2: number;
  /** Luas area yang dinilai (NM²): luas sub-area ditugaskan, fallback Ao. */
  assignedAreaNm2: number;
  /** Waktu sapu dibutuhkan (jam) = area ÷ (V cari × S). */
  sweepTimeNeededHours: number | null;
  /** Selisih waktu (>0 = defisit; jam): butuh − tersedia (baris NOTES). */
  timeDeficitHours: number | null;
  /** Baris NOTES lembar EST: mampu/tidak menyapu search area + alasan. */
  notes: string[];
  isValid: boolean;
  isEnduranceDeficit: boolean;
  statusMessage: string;
}

export interface IamsarAssetAllocationSummary {
  perAsset: IamsarAssetCalculation[];
  totalSweepAreaNm2: number;
  requiredAreaAoNm2: number;
  coverageRatio: number;
  surplusAreaNm2: number;
  isSufficient: boolean;
  deficitAreaNm2: number;
  recommendation: string;
  combinations: IamsarAllocationCombination[];
}

export interface IamsarAllocationCombination {
  assetIds: string[];
  assetNames: string[];
  totalSweepAreaNm2: number;
  coveragePercent: number;
  surplusNm2: number;
  meetsTarget: boolean;
}

/**
 * Hitung satu lembar SRU (lembar EST template asli, engine AusSAR TANPA EST):
 * udara → TSF = total transit + variable + reserve + TAF; laut → TSF = total
 * transit; OSE = endurance − TSF; A = (OSE/60) × V_search × S. Jarak transit
 * diukur di peta (1 menit peta = 1 NM). `aoNm2` opsional untuk baris NOTES
 * (fallback luas area bila lembar tidak ditugaskan sub-area tertentu).
 */
export function calculateIamsarSruAsset(
  input: SruAssetInput,
  csp: LatLng,
  exitPoint: LatLng,
  aoNm2 = 0,
  route?: IamsarAssetRoute,
): IamsarAssetCalculation {
  // Rute per-SRU (master prompt §12): bila lembar punya CSP/Exit/departure/
  // return sendiri, pakai itu; fallback argumen global (kompatibilitas lama).
  const est = computeEstWorksheet(
    input,
    route?.csp ?? csp,
    route?.exitPoint ?? exitPoint,
    aoNm2,
    route
      ? { goFrom: route.goFrom, backTo: route.backTo, goSpeedKts: route.goSpeedKts, backSpeedKts: route.backSpeedKts }
      : undefined,
  );
  return {
    ...est,
    totalTransitHours: est.transitGoHours + est.transitBackHours,
  };
}

/**
 * Hasil FAIL-CLOSED untuk lembar dengan rencana Search Pattern AKTIF yang
 * CSP/Exit Point-nya belum lengkap (mis. Contour Search OS tanpa Planner
 * Override — §18.1): transit TIDAK dihitung dan TIDAK memakai CSP/Exit
 * global (tanpa perkiraan geometri, tanpa koordinat rekaan). Nilai nol/null
 * berarti belum dihitung, bukan hasil nol sah.
 */
export function calculateIamsarSruAssetBlocked(asset: SruAssetInput, reason: string): IamsarAssetCalculation {
  return {
    asset,
    transitGoDistanceNm: 0,
    transitGoHours: 0,
    transitBackDistanceNm: 0,
    transitBackHours: 0,
    totalTransitHours: 0,
    tsfMinutes: null,
    variableTransitMinutes: null,
    reserveMinutes: null,
    tafMinutes: null,
    enduranceMinutes: asset.enduranceHours > 0 ? asset.enduranceHours * 60 : 0,
    oseMinutes: null,
    oseHours: null,
    searchTimeHours: 0,
    sweepAreaNm2: 0,
    assignedAreaNm2: asset.assignedAreaNm2 ?? 0,
    sweepTimeNeededHours: null,
    timeDeficitHours: null,
    notes: [reason],
    isValid: false,
    isEnduranceDeficit: false,
    statusMessage: reason,
  };
}

/** Rekapitulasi seluruh aset terhadap Ao (lembar EST IAMSAR tanpa EST 0.85). */
export function calculateIamsarAssetAllocationSummary(
  assets: SruAssetInput[],
  csp: LatLng,
  exitPoint: LatLng,
  requiredAreaAoNm2: number,
  routesByAsset?: IamsarAssetRoutesByAsset,
  /** Asset ID dengan rencana aktif yang titiknya belum lengkap — fail-closed §18.1. */
  blockedAssetIds?: ReadonlySet<string>,
): IamsarAssetAllocationSummary {
  // Ao diteruskan ke tiap lembar untuk fallback luas area pada baris NOTES
  // (lembar tanpa sub-area tertentu dinilai terhadap Ao penuh). Rute per
  // lembar (routesByAsset) menang atas CSP/Exit global — multi-SRU §12.
  // Lembar dengan rencana aktif yang titiknya belum lengkap DIBLOKIR
  // (fail-closed §18.1) — TIDAK jatuh ke CSP/Exit global.
  const perAsset = assets.map((a) =>
    blockedAssetIds?.has(a.id)
      ? calculateIamsarSruAssetBlocked(
        a,
        'Fail-closed: CSP/Exit Point rencana Search Pattern belum lengkap (Contour Search OS wajib Planner Override) — Transit Go/Back tidak dihitung dan tidak memakai CSP/Exit global (§18.1).',
      )
      : calculateIamsarSruAsset(a, csp, exitPoint, requiredAreaAoNm2, routesByAsset?.[a.id]),
  );
  const totalSweepAreaNm2 = perAsset.filter((r) => r.isValid).reduce((sum, r) => sum + r.sweepAreaNm2, 0);
  const Ao = requiredAreaAoNm2;
  const coverageRatio = Ao > 0 ? totalSweepAreaNm2 / Ao : 0;
  const surplusAreaNm2 = totalSweepAreaNm2 - Ao;
  const isSufficient = Ao > 0 && surplusAreaNm2 >= 0;
  const deficitAreaNm2 = Ao > 0 ? Math.max(0, -surplusAreaNm2) : 0;

  const validAssets = perAsset.filter((r) => r.isValid);
  const combinations: IamsarAllocationCombination[] = [];
  const addCombination = (group: IamsarAssetCalculation[]) => {
    const total = group.reduce((sum, asset) => sum + asset.sweepAreaNm2, 0);
    combinations.push({
      assetIds: group.map((asset) => asset.asset.id),
      assetNames: group.map((asset) => asset.asset.name),
      totalSweepAreaNm2: total,
      coveragePercent: Ao > 0 ? total / Ao * 100 : 0,
      surplusNm2: total - Ao,
      meetsTarget: Ao > 0 && total >= Ao,
    });
  };
  if (validAssets.length <= 12) {
    for (let mask = 1; mask < 2 ** validAssets.length; mask += 1) {
      addCombination(validAssets.filter((_, index) => mask & (1 << index)));
    }
  } else {
    validAssets.forEach((asset) => addCombination([asset]));
    addCombination(validAssets);
  }
  combinations.sort((a, b) => a.assetIds.length - b.assetIds.length || Math.abs(a.surplusNm2) - Math.abs(b.surplusNm2));

  let recommendation = '';
  if (Ao <= 0) {
    recommendation = 'Search Area (Ao) belum diisi; kombinasi aset belum dapat dibandingkan.';
  } else if (isSufficient) {
    const best = combinations.find((combo) => combo.meetsTarget);
    recommendation = best
      ? `Kombinasi yang memenuhi dengan unit paling sedikit: ${best.assetNames.join(', ')} (${best.totalSweepAreaNm2.toFixed(2)} NM²; surplus ${best.surplusNm2.toFixed(2)} NM²). Validasi koordinasi dan keputusan operasional tetap diperlukan.`
      : `Kapasitas armada valid ${totalSweepAreaNm2.toFixed(2)} NM² (${(coverageRatio * 100).toFixed(2)}% dari target ${Ao.toFixed(2)} NM²).`;
  } else {
    recommendation = validAssets.length
      ? `Kapasitas sapuan gabungan ${totalSweepAreaNm2.toFixed(2)} NM² (${(coverageRatio * 100).toFixed(2)}%); defisit ${deficitAreaNm2.toFixed(2)} NM².`
      : 'Belum ada SRU dengan parameter lengkap untuk menghitung kapasitas sapuan.';
  }

  return {
    perAsset,
    totalSweepAreaNm2,
    requiredAreaAoNm2: Ao,
    coverageRatio,
    surplusAreaNm2,
    isSufficient,
    deficitAreaNm2,
    recommendation,
    combinations,
  };
}
