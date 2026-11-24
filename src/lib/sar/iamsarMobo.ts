/**
 * PEMBANGUN VEKTOR MANOEUVRING BOARD IAMSAR — jembatan murni store/engine →
 * komponen ManeuveringBoard yang SUDAH ADA (tidak diubah; perilaku AusSAR
 * tetap). MB hanya antarmuka tampilan vektor (aturan MB B.5): nilai yang
 * digambar = nilai engine yang sama yang mengisi kotak form → MB = form =
 * store = ekspor identik.
 *
 * PELABELAN VEKTOR — TIRUAN PENUH CARA PROFIL AusSAR (permintaan operator):
 *  - Label baris: "W1 (3k, 1.2 kts)" (AWA, sumber altitude baris) dan
 *    "Obs 1 (18:00, 12.3 NM)" (ASW, sumber jam observasi) — persis pola
 *    awaBoardVectors/aswBoardVectors halaman AusSAR.
 *  - Label resultan: "Vector Sum (050.0°T / 12.34 kts, AWA: 6.50 kts)" /
 *    "Vector Sum (050°T / 25 NM, ASW: 5 kts)".
 *  - Badge papan: format AusSAR "ddd°/mag unit" dari arah+magnitudo yang
 *    DIGAMBAR (tanpa badge kustom) — id "result" tetap vektor penutup O →
 *    ujung rantai yang digambar komponen sebagai RESULTAN.
 *  - Arah vektor angin DIGAMBAR dari arah FROM (°T) — konvensi plotting
 *    profil AusSAR ("Plotting wind direction (°T) per documentation");
 *    resultan berakhir di arah E sehingga sama dengan angka A.2 di form.
 *  - Vektor arus (TC/SC/WC/OWC/TWC/LW/drift) digambar searah set/drift.
 */
import type { BoardVector } from '@/lib/sar/maneuveringBoard';
import { normalizeAngle } from '@/lib/sar/geo';
import type { IamsarAswResult } from '@/methods/iamsar/engine/aswK19';
import type { IamsarAwaResult } from '@/methods/iamsar/engine/awaK10';
import type { IamsarTwcResult } from '@/methods/iamsar/engine/twcK22';
import type { SurfaceDriftResult } from '@/methods/iamsar/datum';

/** Warna vektor — disamakan dengan papan AWA/ASW profil AusSAR. */
const AWA_ROW_COLOR = '#38bdf8';
const ASW_ROW_COLOR = '#0284c7';
const AWA_RESULT_COLOR = '#ef4444';
const ASW_RESULT_COLOR = '#059669';
const COMPONENT_COLORS = ['#1d4ed8', '#0e7490', '#6d28d9', '#b45309'];

const fmt = (v: number | null | undefined, d = 1): string =>
  v === null || v === undefined || !Number.isFinite(v) ? '—' : v.toFixed(d);

// ============================================================================
// ASW (K-19) — kontribusi per baris + resultan E/F
// Label/badge meniru aswBoardVectors profil AusSAR: "Obs 1 (18:00, 12.3 NM)".
// ============================================================================

export interface IamsarAswRowVectorSource {
  /** A.1 kolom pertama — Time of observation (untuk label vektor). */
  time: string;
  dir: string;
  spd: string;
  contribNm: number | null;
}

export function buildIamsarAswVectors(
  rows: IamsarAswRowVectorSource[],
  result: IamsarAswResult | null,
): BoardVector[] {
  const vectors: BoardVector[] = [];
  let n = 0;
  rows.forEach((row) => {
    const dir = parseFloat(row.dir);
    n += 1;
    if (!Number.isFinite(dir) || row.contribNm === null || row.contribNm <= 0) return;
    vectors.push({
      id: `asw-obs-${n}`,
      label: `Obs ${n} (${row.time.trim() || '-'}, ${fmt(row.contribNm)} NM)`,
      dirDeg: dir,
      mag: row.contribNm,
      color: ASW_ROW_COLOR,
    });
  });
  if (result?.sumDirDegT !== null && result && result.sumMagNm !== null) {
    // Persis aswBoardVectors AusSAR: arah & laju ASW apa adanya (angka
    // engine), magnitudo jumlah dibulatkan 1 desimal TANPA nol bergerigi
    // (25.0 → "25" — pola Number(x.toFixed(1)) halaman AusSAR).
    const sumNm = Number(result.sumMagNm.toFixed(1));
    vectors.push({
      id: 'asw-result',
      label: `Vector Sum (${result.sumDirDegT}°T / ${sumNm} NM, ASW: ${result.aswSpeedKts} kts)`,
      dirDeg: result.sumDirDegT!,
      mag: result.sumMagNm!,
      color: ASW_RESULT_COLOR,
    });
  }
  return vectors;
}

// ============================================================================
// AWA (K-10) — kontribusi per baris + resultan E/F
// Label/badge meniru awaBoardVectors profil AusSAR: "W1 (3k, 1.2 kts)".
// ============================================================================

export interface IamsarAwaRowVectorSource {
  /** A.1 kolom pertama — Altitude of observation ft (untuk label vektor). */
  alt: string;
  dir: string;
  spd: string;
  contribKtFt: number | null;
}

export function buildIamsarAwaVectors(
  rows: IamsarAwaRowVectorSource[],
  result: IamsarAwaResult | null,
): BoardVector[] {
  const vectors: BoardVector[] = [];
  let n = 0;
  rows.forEach((row) => {
    const dir = parseFloat(row.dir);
    n += 1;
    if (!Number.isFinite(dir) || row.contribKtFt === null || row.contribKtFt <= 0) return;
    const altFt = parseFloat(row.alt);
    const kft = Number.isFinite(altFt) ? Math.round(altFt / 100) / 10 : null;
    const kTxt = kft !== null ? `${kft.toLocaleString('id-ID', { maximumFractionDigits: 1 })}k` : '-';
    vectors.push({
      id: `awa-obs-${n}`,
      label: `W${n} (${kTxt}, ${fmt(row.contribKtFt)} kts)`,
      dirDeg: dir,
      mag: row.contribKtFt,
      color: AWA_ROW_COLOR,
    });
  });
  if (result?.sumDirDegT !== null && result && result.sumMagKtFt !== null && result.awaSpeedKts !== null) {
    // Persis awaBoardVectors AusSAR: arah toFixed(1), magnitudo toFixed(2),
    // laju AWA toFixed(2) — template halaman AusSAR "Vector Sum".
    vectors.push({
      id: 'awa-result',
      label: `Vector Sum (${result.sumDirDegT.toFixed(1)}°T / ${result.sumMagKtFt.toFixed(2)} kts, AWA: ${result.awaSpeedKts.toFixed(2)} kts)`,
      dirDeg: result.sumDirDegT!,
      mag: result.sumMagKtFt!,
      color: AWA_RESULT_COLOR,
    });
  }
  return vectors;
}

// ============================================================================
// TWC (K-22) — komponen TC/SC/WC/OWC dirantai + resultan B.5
// Badge kustom dihapus → format default AusSAR "ddd°/mag unit".
// ============================================================================

export interface IamsarTwcComponentSource {
  label: string;
  dir: string;
  spd: string;
}

export function buildIamsarTwcVectors(
  components: IamsarTwcComponentSource[],
  computed: IamsarTwcResult['computed'],
): BoardVector[] {
  const vectors: BoardVector[] = [];
  components.forEach((comp, i) => {
    const dir = parseFloat(comp.dir);
    const spd = parseFloat(comp.spd);
    if (!Number.isFinite(dir) || !Number.isFinite(spd) || spd <= 0) return;
    vectors.push({
      // id TANPA substring 'twc'/'result' — konvensi komponen MB (dirantai)
      id: `cur-comp-${i}`,
      label: comp.label,
      dirDeg: dir,
      mag: spd,
      color: COMPONENT_COLORS[i % COMPONENT_COLORS.length],
    });
  });
  if (computed) {
    vectors.push({
      id: 'result-b5',
      label: 'B.5 Computed TWC',
      dirDeg: computed.dirDegT,
      mag: computed.speedKts,
      color: ASW_RESULT_COLOR,
    });
  }
  return vectors;
}

// ============================================================================
// DATUM bagian F — TWC ⊕ LW (kiri & kanan, dua papan kecil)
// Kunci: vektor TWC TANPA substring 'twc' agar dirantai head-to-tail.
// ============================================================================

export interface IamsarDatumFSource {
  /** D.1 — vektor TWC efektif (input engine datum). */
  twc: { dirDegT: number; speedKts: number };
  /** E.1/E.2 — vektor LW kiri & kanan efektif. */
  lwLeft: { dirDegT: number; speedKts: number };
  lwRight: { dirDegT: number; speedKts: number };
  /** F.1/F.2 — hasil drift kiri & kanan (engine datum). */
  drift: SurfaceDriftResult;
}

export function buildIamsarDatumFVectors(
  src: IamsarDatumFSource,
  branch: 'left' | 'right',
): BoardVector[] {
  const suf = branch === 'left' ? 'kiri' : 'kanan';
  const lw = branch === 'left' ? src.drift.left : src.drift.right;
  const lwSrc = branch === 'left' ? src.lwLeft : src.lwRight;
  const vectors: BoardVector[] = [
    {
      id: `d1-base-${branch}`,
      label: 'D.1 TWC',
      dirDeg: src.twc.dirDegT,
      mag: src.twc.speedKts,
      color: '#1d4ed8',
    },
    {
      id: `e1-lw-${branch}`,
      label: `E LW ${suf}`,
      dirDeg: lwSrc.dirDegT,
      mag: lwSrc.speedKts,
      color: '#b45309',
    },
    {
      id: `result-f-${branch}`,
      label: `F.1/F.2 drift ${suf}`,
      dirDeg: normalizeAngle(lw.dirDegT),
      mag: lw.speedKts,
      color: ASW_RESULT_COLOR,
    },
  ];
  return vectors;
}
