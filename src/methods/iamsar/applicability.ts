/**
 * GERBANG ANTI-SALAH-PAKAI IAMSAR — matriks applicability worksheet (6J).
 *
 * Sumber aturan (VERIFIED, docs/IAMSAR_INVENTORY.md & docs/PROGRESS.md —
 * keputusan pengguna sejak TAHAP 3/6):
 *  - "Marine drift worksheet bukan untuk target darat / pesawat di udara."
 *  - "Pisahkan: targetEnvironment, searchFacilityPlatform,
 *    facilityOperatingEnvironment, sensorType, movementPhase."
 *  - "Worksheet status applicability (yes/conditional/no) dari matriks
 *    panduan."
 *  - "Figure N-10 POD hanya visual parallel sweep (sensor lain wajib
 *    model/label estimasi)."
 *  - Skenario uji ENV-01…ENV-12 (matriks environment/asset) — dioperasikan
 *    oleh tests/iamsarIntegration.test.ts.
 *
 * Modul ini HANYA penentu verdict (tanpa perhitungan); rantai hitung penuh
 * tetap di engine 6C–6G.
 */

export type Applicability = 'yes' | 'conditional' | 'no';

export type TargetEnvironment = 'sea' | 'land' | 'airborne';
export type Platform = 'fixed-wing' | 'helicopter' | 'vessel' | 'none';
export type SensorType = 'visual' | 'radar' | 'ir';
export type MovementPhase =
  | 'drifting'
  | 'underway'
  | 'parachute-descent'
  | 'stationary-on-land'
  | 'in-flight';

export interface EnvScenario {
  id: string;
  targetEnvironment: TargetEnvironment;
  /** Platform fasilitas pencari (bukan platform target). */
  platform: Platform;
  sensor: SensorType;
  /** Fase gerak TARGET (bukan fasilitas). */
  movementPhase: MovementPhase;
}

export interface ApplicabilityVerdict {
  /** Marine datum worksheet (App. K-13, engine computeMarineDatum 6C). */
  marineDatumWorksheet: Applicability;
  /** Tabel sweep width visual N-4/N-5/N-6 (App. N). */
  visualSweepWidthTables: Applicability;
  /** Graf POD Figure N-10 (parallel sweep visual). */
  podGraphN10: Applicability;
  reasons: string[];
}

/** Verdict applicability worksheet dari dimensi skenario (matriks panduan). */
export function assessMarineWorksheetApplicability(s: EnvScenario): ApplicabilityVerdict {
  const reasons: string[] = [];

  let marine: Applicability = 'yes';
  if (s.targetEnvironment === 'land' || s.movementPhase === 'stationary-on-land') {
    marine = 'no';
    reasons.push('Marine drift worksheet bukan untuk target darat — pakai prosedur land search (matriks panduan).');
  } else if (s.movementPhase === 'in-flight') {
    marine = 'no';
    reasons.push('Target pesawat di udara — drift laut tidak berlaku; pakai ADW (App. K) untuk descent.');
  } else if (s.movementPhase === 'parachute-descent') {
    marine = 'conditional';
    reasons.push('Fase descent: marine worksheet berlaku SETELAH ADW menghitung titik splash sebagai posisi awal.');
  }
  if (marine === 'yes') {
    reasons.push('Target di laut & fase gerak drift/underway — marine worksheet berlaku.');
  }

  let visual: Applicability = 'yes';
  if (s.sensor === 'radar') {
    visual = 'no';
    // N-9 adalah "Sweep widths for visual land search" — BUKAN tabel radar
    // (spesifikasi klasifikasi §7/§9.1: radar wajib model radar-spesifik).
    reasons.push('Sensor radar: sweep width visual N-4/N-5/N-6 tidak berlaku — wajib model deteksi radar-spesifik; N-9 adalah tabel visual DARAT, bukan radar.');
  } else if (s.sensor === 'ir') {
    visual = 'conditional';
    reasons.push('Sensor IR: tidak ada tabel IAMSAR — sweep width wajib model/label estimasi (APPROX).');
  }

  const podN10: Applicability = s.sensor === 'visual' ? 'yes' : 'no';
  if (podN10 === 'no') {
    reasons.push('Figure N-10 POD hanya untuk visual parallel sweep — sensor lain wajib model estimasi.');
  }

  return { marineDatumWorksheet: marine, visualSweepWidthTables: visual, podGraphN10: podN10, reasons };
}

/** Gerbang keras: boleh menjalankan rantai marine penuh atau tidak. */
export function assertMarineChainAllowed(s: EnvScenario): void {
  const v = assessMarineWorksheetApplicability(s);
  if (v.marineDatumWorksheet === 'no') {
    throw new Error(`[${s.id}] Rantai marine ditolak: ${v.reasons[0]}`);
  }
}
