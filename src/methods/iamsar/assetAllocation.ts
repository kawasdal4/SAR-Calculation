/**
 * KALKULASI ALOKASI ASET SRU — PROFIL IAMSAR (COPY FITUR dari AusSAR).
 *
 * Sumber: src/lib/sar/assetAllocation.ts (profil AusSAR) — disalin lalu
 * DIMODIFIKASI sesuai kebutuhan IAMSAR:
 *  1. BAGIAN PENGHITUNGAN EST DIHAPUS (permintaan operator):
 *     - Tidak ada Effective Search Time (EST = 0.85 × OSE) — faktor 0.85
 *       milik lembar EST Diklat Basarnas tidak dipakai di profil IAMSAR.
 *     - Tidak ada TSF udara gaya lembar EST (variable transit %, reserve,
 *       TAF) karena input-input itu hidup di lembar EST yang dihapus.
 *  2. TSF seragam untuk SEMUA alut (udara & laut) = Tr Go + Tr Back
 *     (total transit) — OSE = endurance − TSF.
 *  3. Luas sapuan A = Waktu Cari (OSE/60 jam) × V_search × S.
 *
 * Tipe aset (SruType/SruAssetInput) & klasifikasi domain tetap dipakai dari
 * modul AusSAR agar bank aset dan preset pangkalan berbagi satu sumber.
 */

import { type LatLng, distanceNm } from '@/lib/sar/sarCalculations';
import { type SruAssetInput } from '@/lib/sar/assetAllocation';

/** Hasil hitung SATU lembar SRU (versi IAMSAR — tanpa EST). */
export interface IamsarAssetCalculation {
  asset: SruAssetInput;
  transitGoDistanceNm: number;
  transitGoHours: number;
  transitBackDistanceNm: number;
  transitBackHours: number;
  totalTransitHours: number;
  /** TSF (Total Safety Fuel) menit = Tr Go + Tr Back (seragam udara/laut). */
  tsfMinutes: number;
  /** OSE (On Scene Endurance) menit = endurance − TSF (bila endurance > 0). */
  oseMinutes: number | null;
  /** Waktu cari (jam) = OSE / 60 — pengganti EST yang dihapus. */
  searchTimeHours: number;
  /** Luas sapuan A (NM²) = searchTimeHours × V_search × S. */
  sweepAreaNm2: number;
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
 * Hitung satu lembar SRU (versi IAMSAR — tanpa penghitungan EST):
 * TSF = total transit; OSE = endurance − TSF; A = (OSE/60) × V_search × S.
 */
export function calculateIamsarSruAsset(
  input: SruAssetInput,
  csp: LatLng,
  exitPoint: LatLng
): IamsarAssetCalculation {
  const validTransitSpeed = input.transitSpeedKts > 0;
  const transitGoDist = distanceNm(input.homeBasePos, csp);
  const transitBackDist = distanceNm(exitPoint, input.homeBasePos);
  const transitGoHours = validTransitSpeed ? transitGoDist / input.transitSpeedKts : 0;
  const transitBackHours = validTransitSpeed ? transitBackDist / input.transitSpeedKts : 0;
  const totalTransitHours = transitGoHours + transitBackHours;
  const tsfMinutes = totalTransitHours * 60;

  const enduranceMinutes = input.enduranceHours * 60;
  const oseMinutes = input.enduranceHours > 0 ? enduranceMinutes - tsfMinutes : null;
  const isEnduranceDeficit = oseMinutes !== null && oseMinutes <= 0;

  const validInputs = validTransitSpeed
    && input.name.trim() !== '' && input.name !== '-'
    && input.homeBaseName.trim() !== '' && input.homeBaseName !== '-'
    && input.searchSpeedKts > 0 && input.sweepWidthNm > 0
    && input.enduranceHours > 0;
  const searchTimeHours = validInputs && oseMinutes !== null && oseMinutes > 0
    ? oseMinutes / 60
    : 0;
  const sweepAreaNm2 = searchTimeHours * input.searchSpeedKts * input.sweepWidthNm;
  const isValid = validInputs && oseMinutes !== null && oseMinutes > 0;
  const statusMessage = !validInputs
    ? 'Lengkapi nama, pangkalan, endurance, V transit, V cari, dan S; TSF = Tr Go + Tr Back (otomatis).'
    : isEnduranceDeficit
      ? `OSE tidak positif (${oseMinutes?.toFixed(2)} menit); kapasitas sapuan tidak tersedia.`
      : 'Perhitungan OSE, waktu cari, dan Sweep Width Area valid (tanpa EST).';

  return {
    asset: input,
    transitGoDistanceNm: transitGoDist,
    transitGoHours,
    transitBackDistanceNm: transitBackDist,
    transitBackHours,
    totalTransitHours,
    tsfMinutes,
    oseMinutes,
    searchTimeHours,
    sweepAreaNm2,
    isValid,
    isEnduranceDeficit,
    statusMessage,
  };
}

/** Rekapitulasi seluruh aset terhadap Ao (veri IAMSAR tanpa EST). */
export function calculateIamsarAssetAllocationSummary(
  assets: SruAssetInput[],
  csp: LatLng,
  exitPoint: LatLng,
  requiredAreaAoNm2: number
): IamsarAssetAllocationSummary {
  const perAsset = assets.map((a) => calculateIamsarSruAsset(a, csp, exitPoint));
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
