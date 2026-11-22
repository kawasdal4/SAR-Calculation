/**
 * PEMBANGUN VEKTOR MANOEUVRING BOARD IAMSAR — jembatan murni store/engine →
 * komponen ManeuveringBoard yang SUDAH ADA (tidak diubah; perilaku AusSAR
 * tetap). MB hanya antarmuka tampilan vektor (aturan MB B.5): nilai yang
 * digambar = nilai engine yang sama yang mengisi kotak form → MB = form =
 * store = ekspor identik.
 *
 * Konvensi komponen (terpakai apa adanya):
 *  - id mengandung 'result' → digambar RESULTAN (penutup O → ujung rantai).
 *  - id mengandung 'twc'    → digambar RADIAL dari origin.
 *  - sisanya                → dirantai head-to-tail dari origin.
 *  - vektor angin digambar sebagai PERPINDAHAN downwind (dir+180°) —
 *    konvensi tampilan papan (Application rule); badge menampilkan arah
 *    FROM asli + nilai worksheet agar identik dengan angka di form.
 *  - vektor arus (TC/SC/WC/OWC/TWC/LW/drift) digambar searah set/drift.
 */
import type { BoardVector } from '@/lib/sar/maneuveringBoard';
import { normalizeAngle } from '@/lib/sar/geo';
import type { IamsarAswResult } from '@/methods/iamsar/engine/aswK19';
import type { IamsarAwaResult } from '@/methods/iamsar/engine/awaK10';
import type { IamsarTwcResult } from '@/methods/iamsar/engine/twcK22';
import type { SurfaceDriftResult } from '@/methods/iamsar/datum';

const WIND_COLORS = ['#1d4ed8', '#0e7490', '#6d28d9', '#b45309', '#334155', '#be185d', '#15803d', '#7c2d12'];
const COMPONENT_COLORS = ['#1d4ed8', '#0e7490', '#6d28d9', '#b45309'];

const fmt = (v: number | null | undefined, d = 1): string =>
  v === null || v === undefined || !Number.isFinite(v) ? '—' : v.toFixed(d);

// ============================================================================
// ASW (K-19) — kontribusi per baris + resultan E/F
// ============================================================================

export interface IamsarAswRowVectorSource {
  dir: string;
  spd: string;
  contribNm: number | null;
}

export function buildIamsarAswVectors(
  rows: IamsarAswRowVectorSource[],
  result: IamsarAswResult | null,
): BoardVector[] {
  const vectors: BoardVector[] = [];
  rows.forEach((row, i) => {
    const dir = parseFloat(row.dir);
    if (!Number.isFinite(dir) || row.contribNm === null || row.contribNm <= 0) return;
    vectors.push({
      id: `asw-r${i + 1}`,
      label: `A.1 r${i + 1}`,
      dirDeg: normalizeAngle(dir + 180),
      mag: row.contribNm,
      color: WIND_COLORS[i % WIND_COLORS.length],
      badge: `${dir.toFixed(0)}°T · ${fmt(parseFloat(row.spd))} kts`,
    });
  });
  if (result?.sumDirDegT !== null && result && result.sumMagNm !== null) {
    vectors.push({
      id: 'asw-result',
      label: 'Jumlah vektor (E/F)',
      dirDeg: normalizeAngle(result.sumDirDegT! + 180),
      mag: result.sumMagNm!,
      color: '#047857',
      badge: `E ${result.sumDirDegT!.toFixed(0)}°T · F ${fmt(result.sumMagNm)} NM`,
    });
  }
  return vectors;
}

// ============================================================================
// AWA (K-10) — kontribusi per baris + resultan E/F
// ============================================================================

export interface IamsarAwaRowVectorSource {
  dir: string;
  spd: string;
  contribKtFt: number | null;
}

export function buildIamsarAwaVectors(
  rows: IamsarAwaRowVectorSource[],
  result: IamsarAwaResult | null,
): BoardVector[] {
  const vectors: BoardVector[] = [];
  rows.forEach((row, i) => {
    const dir = parseFloat(row.dir);
    if (!Number.isFinite(dir) || row.contribKtFt === null || row.contribKtFt <= 0) return;
    vectors.push({
      id: `awa-r${i + 1}`,
      label: `A.1 r${i + 1}`,
      dirDeg: normalizeAngle(dir + 180),
      mag: row.contribKtFt,
      color: WIND_COLORS[i % WIND_COLORS.length],
      badge: `${dir.toFixed(0)}°T · ${fmt(parseFloat(row.spd))} kts`,
    });
  });
  if (result?.sumDirDegT !== null && result && result.sumMagKtFt !== null) {
    vectors.push({
      id: 'awa-result',
      label: 'Jumlah vektor (E/F)',
      dirDeg: normalizeAngle(result.sumDirDegT! + 180),
      mag: result.sumMagKtFt!,
      color: '#047857',
      badge: `E ${result.sumDirDegT!.toFixed(0)}°T · F ${fmt(result.sumMagKtFt)}`,
    });
  }
  return vectors;
}

// ============================================================================
// TWC (K-22) — komponen TC/SC/WC/OWC dirantai + resultan B.5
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
      badge: `${dir.toFixed(0)}°T · ${fmt(spd, 2)} kts`,
    });
  });
  if (computed) {
    vectors.push({
      id: 'result-b5',
      label: 'B.5 Computed TWC',
      dirDeg: computed.dirDegT,
      mag: computed.speedKts,
      color: '#047857',
      badge: `${computed.dirDegT.toFixed(0)}°T · ${fmt(computed.speedKts, 2)} kts`,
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
      badge: `${src.twc.dirDegT.toFixed(0)}°T · ${fmt(src.twc.speedKts, 2)} kts`,
    },
    {
      id: `e1-lw-${branch}`,
      label: `E LW ${suf}`,
      dirDeg: lwSrc.dirDegT,
      mag: lwSrc.speedKts,
      color: '#b45309',
      badge: `${lwSrc.dirDegT.toFixed(0)}°T · ${fmt(lwSrc.speedKts, 2)} kts`,
    },
    {
      id: `result-f-${branch}`,
      label: `F.1/F.2 drift ${suf}`,
      dirDeg: lw.dirDegT,
      mag: lw.speedKts,
      color: '#047857',
      badge: `F.1 ${lw.dirDegT.toFixed(1)}°T · F.2 ${fmt(lw.speedKts, 3)} kts`,
    },
  ];
  return vectors;
}
