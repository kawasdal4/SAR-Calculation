/**
 * ADAPTER STATE AusSAR → SNAPSHOT OVERLAY — Worksheet 1 (K-2).
 *
 * Kontrak tugas §5:
 *  - get(key) → string tampilan: builder di bawah MEMBACA state/hitungan
 *    AusSAR yang SUDAH ADA dan memformat PERSIS seperti UI klasik
 *    (Worksheet1.tsx — fungsi hitung & toFixed yang sama, tanpa rumus baru).
 *  - set(key, value) → HANYA lewat setter/handler yang sama dengan UI
 *    klasik: ws1Measured (mirror onMeasuredChange) dan onFsChange.
 *  - Tidak ada store persisten baru, tidak ada kunci localStorage data baru.
 */
import type { LatLng, Vector } from '@/lib/sar/geo';
import { formatDMS } from '@/lib/sar/coordFormat';
import { computeDatumWs1 } from '@/methods/aussar/datumWs1';
import { computeWs1SearchArea, TABLE_J_DEFAULT_GPS_ERROR_NM } from '@/lib/sar/sarCalculations';
import type { DatumData, DatumResults } from '@/components/sar/DatumWorksheet';
import type { Ws1Measured } from '@/components/sar/worksheets/Worksheet1';

/** Input builder — persis props/nilai yang diterima Worksheet1 di page.tsx. */
export interface Ws1FormInput {
  lkp: LatLng;
  datumData: DatumData | null;
  datumResults: DatumResults | null;
  aswDirFrom: number;
  aswSpeed: number;
  aswDistressTime?: string;
  aswTotalHours?: number;
  measured: Ws1Measured | null;
  fs: number;
}

/** Override jarak terukur — logika identik Worksheet1.numericOverride. */
function numericOverride(value: string, fallback: number): number {
  return value.trim() !== '' && Number.isFinite(Number(value)) && Number(value) >= 0
    ? Number(value)
    : fallback;
}

/**
 * Bangun snapshot overlay K-2 — rantai hitungan REPLIKA EXACT Worksheet1
 * (computeDatumWs1 + override terukur + computeWs1SearchArea), angka yang
 * sama dengan yang tampil di UI klasik termasuk pembulatan.
 */
export function buildWs1Snapshot(input: Ws1FormInput): Record<string, string> {
  const { lkp, datumData, datumResults, aswDirFrom, aswSpeed, aswDistressTime, aswTotalHours } = input;
  const measured = input.measured;
  const driftErrorPercent = measured?.driftErrorPercent ?? 12.5;
  const fsSelected = input.fs;

  const hours = aswTotalHours && aswTotalHours > 0 ? aswTotalHours : (datumData?.driftInterval ?? 0);
  const distressTimeUtc = aswDistressTime?.trim()
    ? (/^\d{4}\.\d{4}$/.test(aswDistressTime.trim()) ? `${aswDistressTime.trim()} Z` : aswDistressTime.trim())
    : '-';
  const targetDesc = datumResults?.lw?.objectType?.label ?? '-';
  const lkpStr = `${formatDMS(lkp.lat, false)} - ${formatDMS(lkp.lng, true)}`;

  const scDir = datumData?.seaCurrent.dir ?? 0;
  const scSpeed = datumData?.seaCurrent.mag ?? 0;
  const windDir = aswSpeed > 0 ? aswDirFrom : 0;
  const windSpeed = aswSpeed;
  const lwDivAngle = datumResults?.lw?.divergenceAngle ?? 0;
  const lwMult = datumResults?.lw?.objectType?.leewayRate ?? 0;
  const lwMod = datumResults?.lw?.objectType?.leewayModifier ?? 0;
  const useWindCurrent = datumData?.useWindCurrent !== false;

  const ws1 = computeDatumWs1({
    lkp,
    hours,
    seaCurrentDir: scDir,
    seaCurrentSpeed: scSpeed,
    windFrom: windDir,
    windSpeed,
    leewayRate: lwMult,
    leewayModifier: lwMod,
    leewayDivergenceDeg: lwDivAngle,
    x: datumResults?.X ?? TABLE_J_DEFAULT_GPS_ERROR_NM,
    y: datumResults?.Y ?? TABLE_J_DEFAULT_GPS_ERROR_NM,
    dePercent: driftErrorPercent,
    fs: fsSelected > 0 ? fsSelected : undefined,
    searchNumber: 1,
    useWindCurrent,
  });

  const windRecip = windSpeed > 0 ? (windDir + 180) % 360 : 0;
  const wcSpeed = useWindCurrent ? (datumResults?.wc?.wcDrift ?? ws1.wcSpeed) : 0;
  const wcDir = datumResults?.wc?.wcSet ?? ws1.wcVector.dir;
  const wcDist = wcSpeed * hours;
  const lwDirL = (windRecip - lwDivAngle + 360) % 360;
  const lwDirR = (windRecip + lwDivAngle) % 360;
  const lwSpeed = datumResults?.lw?.leewaySpeed ?? ws1.lwSpeed;
  const lwDist = lwSpeed * hours;

  const distL = numericOverride(measured?.left ?? '', ws1.dL);
  const distR = numericOverride(measured?.right ?? '', ws1.dR);
  const distLR = numericOverride(measured?.leftRight ?? '', ws1.LR);
  const deL = distL * driftErrorPercent / 100;
  const deR = distR * driftErrorPercent / 100;
  const De = (deL + deR + distLR) / 2;
  const distressCraftX = datumResults?.X ?? TABLE_J_DEFAULT_GPS_ERROR_NM;
  const searchCraftY = datumResults?.Y ?? TABLE_J_DEFAULT_GPS_ERROR_NM;
  const { E, R: R_round, Ao } = computeWs1SearchArea({ De, X: distressCraftX, Y: searchCraftY, fs: fsSelected });
  const R_exact = E * fsSelected;

  const hoursTxt = String(hours);
  return {
    searchTarget: targetDesc,
    lkp: lkpStr,
    timeUtc: distressTimeUtc,
    hoursA: hoursTxt,
    scDir: scDir.toFixed(0),
    scSpeed: scSpeed.toFixed(1),
    scvDir: ws1.seaVector.dir.toFixed(0),
    scvSpeed: scSpeed.toFixed(1),
    scvHours: hoursTxt,
    scvDist: ws1.seaVector.dist.toFixed(2),
    windDir: windDir.toFixed(0),
    windSpeed: windSpeed.toFixed(1),
    recipDir: windRecip.toFixed(0),
    recipSpeed: windSpeed.toFixed(1),
    recip30Dir: wcDir.toFixed(0),
    recip30Speed: wcSpeed.toFixed(2),
    wcHours: hoursTxt,
    wcSpeed: wcSpeed.toFixed(2),
    wcDir: wcDir.toFixed(0),
    wcDist: wcDist.toFixed(2),
    lwRecipDir: windRecip.toFixed(0),
    lwDiv: lwDivAngle.toFixed(0),
    lwDirL: lwDirL.toFixed(0),
    lwDirR: lwDirR.toFixed(0),
    lwMult: lwMult.toFixed(3),
    lwWindSpd: windSpeed.toFixed(2),
    lwProduct: (lwMult * windSpeed).toFixed(3),
    lwMod: lwMod.toFixed(2),
    lwDist: lwDist.toFixed(2),
    // Input pengguna — teks mentah mirror ws1Measured (kosong = estimasi analitik)
    distL: measured?.left ?? '',
    distR: measured?.right ?? '',
    distLR: measured?.leftRight ?? '',
    deL: deL.toFixed(4),
    deR: deR.toFixed(4),
    de: De.toFixed(4),
    // Fix error x/y tampil read-only (setter-nya berpola command → butuh
    // DatumWorksheet terpasang; penyuntingan tetap di UI klasik/rujukan tabel)
    xErr: distressCraftX.toFixed(1),
    yErr: searchCraftY.toFixed(1),
    eVal: E.toFixed(2),
    rExact: R_exact.toFixed(2),
    rRound: String(R_round),
    ao: Ao.toLocaleString('id-ID'),
    fs: String(fsSelected),
  };
}

export interface Ws1FormActions {
  /** Mirror ws1Measured + nilai terkini (persis prop onMeasuredChange klasik). */
  measured: Ws1Measured | null;
  onMeasuredChange: (measured: Ws1Measured | null) => void;
  /** Handler fs klasik (handleWorksheet1FsChange di page). */
  onFsChange?: (fs: number) => void;
}

/**
 * Action overlay K-2 — SATU-satunya jalur tulis: input jarak terukur ke
 * ws1Measured (via onMeasuredChange, handler yang sama dengan UI klasik) dan
 * fs ke onFsChange. x/y TIDAK dapat disunting di sheet (lihat note registry).
 */
export function ws1FormActions(a: Ws1FormActions): (fieldId: string, value: string) => void {
  return (fieldId, value) => {
    switch (fieldId) {
      case 'distL':
        a.onMeasuredChange({ left: value, right: a.measured?.right ?? '', leftRight: a.measured?.leftRight ?? '', driftErrorPercent: a.measured?.driftErrorPercent ?? 12.5 });
        return;
      case 'distR':
        a.onMeasuredChange({ left: a.measured?.left ?? '', right: value, leftRight: a.measured?.leftRight ?? '', driftErrorPercent: a.measured?.driftErrorPercent ?? 12.5 });
        return;
      case 'distLR':
        a.onMeasuredChange({ left: a.measured?.left ?? '', right: a.measured?.right ?? '', leftRight: value, driftErrorPercent: a.measured?.driftErrorPercent ?? 12.5 });
        return;
      case 'fs': {
        const n = Number(value);
        if (Number.isFinite(n)) a.onFsChange?.(n);
        return;
      }
      default:
        return;
    }
  };
}

export type { Vector };
