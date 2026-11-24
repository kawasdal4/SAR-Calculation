/**
 * ENGINE ADW (K-6/K-7) IAMSAR — aeronautical drift worksheet.
 *
 * Rumus PERSIS tercetak pada form (hlm 348/349):
 *  B.3  Alt loss = Altmax − Altmin (ft)
 *  B.6  rated = (TASg × 101)/gr — PESAWAT; parasut = nilai dari tabel N-13
 *       (INPUT, bukan dihitung — mode 'table')
 *  B.7  td = Alt loss / rated (min)
 *  B.8  dg = (TASg × td)/60 (NM)
 *  B.11 dd = td × AWA/60 (NM), arah = downwind (AWA + 180)
 *  B.12 da = jumlah vektor dg (pada heading B.9) ⊕ dd (downwind)
 *  B.13 date/time akhir glide = incident + td
 *  B.14 posisi akhir glide = proyeksi WGS-84 dari posisi awal sepanjang da
 *       — BILA HEADING TIDAK DIKETAHUI: DIBIARKAN KOSONG (tanpa bearing
 *       rekaan) dan jumlah jarak glide masuk TPE A.5 sebagai uncertainty
 *       (teks asli B.14; aturan MAP-04).
 *  C.6  Alt loss = Altmax − Altmin
 *  C.10 dp = dp1 − dp2 (NM), arah = downwind (AWAp + 180)
 *  C.12 posisi = proyeksi WGS-84 dari C.3 sepanjang dp
 *
 * Part B dipakai DUA KALI (pass 1 = glide pesawat, pass 2 = glide parasut;
 * instruksi tercetak: "use this part twice") — pass diberi kunci store
 * terpisah; posisi awal pass 2 = hasil B.14 pass 1 (glide position).
 * Geodesi: Vincenty WGS-84 (upsDirect) — sama dengan engine datum.
 */
import { addVectors, normalizeAngle, type Vector } from '@/lib/sar/geo';
import { upsDirect } from '@/lib/sar/upsGeodesic';
import type { LatLng } from '@/lib/sar/geo';

export type IamsarAdwPassId = 'p1' | 'p2';

export interface IamsarAdwPassInput {
  /** B.1 — Altmax (ft). */
  altMaxFt: string;
  /** B.2 — Altmin (ft). */
  altMinFt: string;
  /** B.4 — glide ratio (gr). */
  glideRatio: string;
  /** B.5 — TASg (kts). */
  tasKts: string;
  /** Mode B.6: pesawat dihitung (TASg×101/gr); parasut dari tabel N-13. */
  ratedMode: 'computed' | 'table';
  /** B.6 manual (mode 'table' — tabel N-13, ft/min). */
  ratedManual: string;
  /** B.9 — descent heading (°T); kosong = tidak diketahui. */
  descentHeadingDegT: string;
  /** B.10 — AWAg dari worksheet AWA (null bila belum lengkap). */
  awaDirDegT: number | null;
  awaSpeedKts: number | null;
  /** Posisi awal pass (pass 1 = A.2; pass 2 = B.14 pass sebelumnya). */
  startPos: LatLng | null;
  /** B.13 — tanggal & waktu insiden (Z) untuk penjumlahan td. */
  incidentDateTime: { date: string; time: string } | null;
}

export interface IamsarAdwPassResult {
  altLossFt: number | null;
  ratedFtMin: number | null;
  tdMin: number | null;
  dgNm: number | null;
  /** B.11 — downwind displacement. */
  ddDirDegT: number | null;
  ddNm: number | null;
  /** B.12 — glide displacement (jumlah vektor dg ⊕ dd). */
  daDirDegT: number | null;
  daNm: number | null;
  /** true bila B.9 diisi (heading diketahui). */
  headingKnown: boolean;
  /** B.13 — waktu akhir glide (menit ditambahkan ke waktu insiden). */
  endDateTimeMin: number | null;
  /** B.14 — posisi akhir glide; null bila heading tidak diketahui. */
  endPos: LatLng | null;
  /** Jarak glide untuk TPE A.5 bila heading tidak diketahui (NM). */
  glideUncertaintyNm: number | null;
}

export interface IamsarAdwCInput {
  /** C.4/C.5 — Altmax/Altmin (ft). */
  altMaxFt: string;
  altMinFt: string;
  /** C.7 — AWAp dari worksheet AWA. */
  awaDirDegT: number | null;
  awaSpeedKts: number | null;
  /** C.8/C.9 — dp1/dp2 (NM, tabel N-14). */
  dp1Nm: string;
  dp2Nm: string;
  /** C.3 — bailout/estimasi/glide position (WGS-84). */
  startPos: LatLng | null;
}

export interface IamsarAdwCResult {
  altLossFt: number | null;
  /** C.10 — dp arah (downwind) & jarak (dp1−dp2). */
  dpDirDegT: number | null;
  dpNm: number | null;
  /** C.12 — posisi akhir (WGS-84). */
  endPos: LatLng | null;
}

const num = (raw: string): number | null => {
  const v = parseFloat(raw.trim());
  return Number.isFinite(v) ? v : null;
};

/** Menit "HHMM" + menit tambahan → jam desimal (untuk B.13/C.11 display). */
export function addMinutesToHhmm(hhmm: string, addMin: number | null): string | null {
  if (addMin === null) return null;
  const m = hhmm.trim().match(/^(\d{1,2})(\d{2})$/);
  if (!m) return null;
  // Pembulatan SETENGAH-KE-ATAS ke menit utuh (aturan worksheet — sama dengan
  // roundHalfUpToMinute AusSAR: 8.129 → 8; 8.5 → 9; 8.499 → 8). Engine tetap
  // presisi penuh; pembulatan hanya pada tampilan B.13.
  const total = parseInt(m[1], 10) * 60 + parseInt(m[2], 10) + Math.floor(addMin + 0.5);
  const hh = Math.floor(total / 60) % 48;
  const mm = total % 60;
  return `${String(hh).padStart(2, '0')}${String(mm).padStart(2, '0')}`;
}

/** Pass part B — fungsi murni (tanpa pembulatan rantai). */
export function computeIamsarAdwPass(input: IamsarAdwPassInput): IamsarAdwPassResult {
  const altMax = num(input.altMaxFt);
  const altMin = num(input.altMinFt);
  const altLoss = altMax !== null && altMin !== null ? altMax - altMin : null;

  const gr = num(input.glideRatio);
  const tas = num(input.tasKts);
  const ratedComputed = gr !== null && gr > 0 && tas !== null ? (tas * 101) / gr : null;
  const rated = input.ratedMode === 'computed' ? ratedComputed : num(input.ratedManual);

  const td = altLoss !== null && rated !== null && rated > 0 ? altLoss / rated : null;
  const dg = tas !== null && td !== null ? (tas * td) / 60 : null;

  const awaDir = input.awaDirDegT;
  const awaSpd = input.awaSpeedKts;
  const ddDir = awaDir === null ? null : normalizeAngle(awaDir + 180);
  const ddNm = td !== null && awaSpd !== null ? (td * awaSpd) / 60 : null;

  const headingRaw = input.descentHeadingDegT.trim();
  const heading = num(headingRaw);
  const headingKnown = heading !== null;

  let daDir: number | null = null;
  let daNm: number | null = null;
  if (headingKnown && dg !== null && ddDir !== null && ddNm !== null) {
    const sum = addVectors({ dir: heading!, mag: dg }, { dir: ddDir, mag: ddNm });
    daDir = normalizeAngle(sum.dir);
    daNm = sum.mag;
  } else if (ddDir !== null && ddNm !== null && !headingKnown) {
    // heading tidak diketahui: da = dd saja (dg masuk TPE A.5) — tanpa
    // bearing rekaan untuk komponen glide.
    daDir = ddDir;
    daNm = ddNm;
  }

  let endPos: LatLng | null = null;
  let glideUncertaintyNm: number | null = null;
  if (input.startPos && daDir !== null && daNm !== null) {
    if (headingKnown) {
      endPos = upsDirect(input.startPos, daDir, daNm);
    } else {
      // B.14 dibiarkan kosong; jumlah jarak glide → TPE A.5 (uncertainty)
      glideUncertaintyNm = dg;
    }
  }

  return {
    altLossFt: altLoss,
    ratedFtMin: rated,
    tdMin: td,
    dgNm: dg,
    ddDirDegT: ddDir,
    ddNm,
    daDirDegT: daDir,
    daNm,
    headingKnown,
    // B.13/C.11 — menit yang ditambahkan ke waktu insiden; format HHMM
    // dihasilkan resolver via addMinutesToHhmm(waktu insiden, td).
    endDateTimeMin: td,
    endPos,
    glideUncertaintyNm,
  };
}

/** Part C — parasut zero-glide (fungsi murni). */
export function computeIamsarAdwC(input: IamsarAdwCInput): IamsarAdwCResult {
  const altMax = num(input.altMaxFt);
  const altMin = num(input.altMinFt);
  const altLoss = altMax !== null && altMin !== null ? altMax - altMin : null;
  const dp1 = num(input.dp1Nm);
  const dp2 = num(input.dp2Nm);
  const dpNm = dp1 !== null && dp2 !== null ? dp1 - dp2 : null;
  const dpDir =
    input.awaDirDegT === null ? null : normalizeAngle(input.awaDirDegT + 180);
  const endPos =
    input.startPos && dpDir !== null && dpNm !== null
      ? upsDirect(input.startPos, dpDir, dpNm)
      : null;
  return { altLossFt: altLoss, dpDirDegT: dpDir, dpNm, endPos };
}
