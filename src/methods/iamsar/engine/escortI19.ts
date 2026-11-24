/**
 * ENGINE INTERCEPT & ESCORT — IAMSAR Manual Volume III (2022 Edition),
 * Section 19 - Intercepts (hlm. 19-1 s.d. 19-10).
 *
 * Sumber rumus (WAJIB — panduan implementasi worksheet "Aircraft Intercept &
 * Escort IAMSAR 2022", file Panduan_Aircraft_Intercept_Escort_IAMSAR_2022):
 *  - Head-on direct intercept      : Sec. 19 hlm. 19-2/19-3 (closure = GS+GS).
 *  - Overtaking direct intercept   : hlm. 19-3/19-4 (closure = GS−GS).
 *  - Offset/beam-on method 1       : hlm. 19-4/19-5 (konstruksi X-Y-W-D).
 *  - Offset/beam-on method 2       : hlm. 19-5..19-7 (LCB + vektor angin + TAS arc).
 *  - Method 3 (DF)                 : hlm. 19-7 (relative bearing 45°, koreksi 2×Δbearing).
 *  - MTTSI                         : hlm. 19-8..19-10 (Tmo, Dmo, T0, D0, Ta1 — verbatim).
 *  - Escort plan (ETA/fuel)        : hlm. 19-1 + aritmetika perencanaan §9 panduan.
 *
 * LABEL PROVENANCE (aturan panduan "JANGAN CAMPURKAN"):
 *  - Rumus closure/overtaking/MTTSI = IAMSAR verbatim (IAMSAR_FORMULA).
 *  - Solver kuadrat 2D, closure time lead LCB, dan catch-up turn-around =
 *    turunan matematis APLIKASI (APP_DERIVED) — bukan persamaan tercetak
 *    IAMSAR; hanya diagnostik/verifikasi silang.
 *
 * Semua jarak NM, kecepatan knot, arah TRUE kecuali metode DF (magnetic).
 * Full precision disimpan; pembulatan hanya di UI. Unit test golden:
 * tests/methods/iamsarEscort.test.ts (contoh angka IAMSAR p.19-3, offset
 * §6 panduan, dan contoh MTTSI §12-13 panduan).
 */

import { upsDirect, upsInverse } from '@/lib/sar/upsGeodesic';
import type { LatLng } from '@/lib/sar/geo';

export const ESCORT_I19_REFERENCE = 'IAMSAR Vol III 2022, Section 19 (hlm. 19-1..19-10)';
export const IAMSAR_FORMULA = 'IAMSAR_FORMULA';
export const APP_DERIVED = 'APP_DERIVED';

/** Konversi string input UI → angka (kosong/tidak valid → null). */
export function num(v: string | number | null | undefined): number | null {
  if (v === null || v === undefined) return null;
  const s = String(v).trim().replace(',', '.');
  if (!s) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

/** Normalisasi sudut 0..360. */
export function norm360(deg: number): number {
  return ((deg % 360) + 360) % 360;
}

/** Langkah trace substitusi (untuk tooltip provenance & laporan). */
export interface TraceStep {
  label: string;
  expr: string;
  /** Asal rumus langkah ini. */
  provenance: typeof IAMSAR_FORMULA | typeof APP_DERIVED | string;
}

export interface CraftInput {
  /** Nama/callsign (mis. "A — distressed", "B — SRU"). */
  name: string;
  latDeg: string;
  lngDeg: string;
  /** Track/course made good (°T). */
  trackDegT: string;
  /** Ground speed (kt). */
  gsKts: string;
}

export interface WindInput {
  /** Arah ASAL angin (meteorologi, FROM) — derajat TRUE. */
  dirFromDegT: string;
  speedKts: string;
}

export interface HeadOnInput {
  target: CraftInput;
  sru: CraftInput;
  /** Jarak awal A-B (NM); kosong = diukur dari posisi (geodesik WGS-84). */
  separationOverrideNm?: string;
  /** Waktu referensi posisi simultan (HH:MM) — untuk ETA intercept. */
  refTime?: string;
}

const EMPTY_HEADON: Omit<HeadOnResult, 'ok' | 'error' | 'trace'> = {
  separationNm: null, closureKts: null, timeHours: null, timeMin: null,
  distTargetNm: null, distSruNm: null, interceptPos: null, interceptBearingDeg: null, etaText: null,
};

export interface HeadOnResult {
  ok: boolean;
  error?: string;
  separationNm: number | null;
  closureKts: number | null;
  timeHours: number | null;
  timeMin: number | null;
  /** Jarak tempuh tiap craft sampai titik intercept (NM). */
  distTargetNm: number | null;
  distSruNm: number | null;
  interceptPos: LatLng | null;
  interceptBearingDeg: number | null;
  etaText: string | null;
  trace: TraceStep[];
}

function posOf(craft: CraftInput): LatLng | null {
  const lat = num(craft.latDeg);
  const lng = num(craft.lngDeg);
  return lat === null || lng === null ? null : { lat, lng };
}

/** Waktu "HH:MM" + menit → "HH:MM" (mod 24 jam). */
function addMinutes(refTime: string, minutes: number): string | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(refTime.trim());
  if (!m) return null;
  const base = Number(m[1]) * 60 + Number(m[2]);
  const total = (base + Math.round(minutes)) % 1440;
  const hh = String(Math.floor(total / 60)).padStart(2, '0');
  const mm = String(total % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}

/**
 * Head-on direct intercept — closure = GS_SRU + GS_Target
 * (IAMSAR 2022 Sec. 19, hlm. 19-2/19-3; contoh 25/(8+12) = 1.25 h = 75 min).
 */
export function computeHeadOn(input: HeadOnInput): HeadOnResult {
  const trace: TraceStep[] = [];
  const A = posOf(input.target);
  const B = posOf(input.sru);
  const gsT = num(input.target.gsKts);
  const gsS = num(input.sru.gsKts);
  if (!A || !B) return { ok: false, error: 'Posisi A (distressed) dan B (SRU) wajib diisi (lat/lng).', ...EMPTY_HEADON, trace };
  if (gsT === null || gsS === null) return { ok: false, error: 'Ground speed target dan SRU wajib diisi (kt).', ...EMPTY_HEADON, trace };

  const inv = upsInverse(A, B);
  let separationNm = inv.distanceNm;
  if (num(input.separationOverrideNm ?? '') !== null) {
    separationNm = num(input.separationOverrideNm) as number;
    trace.push({ label: 'Jarak awal A-B', expr: `${fmt(separationNm)} NM (input operator; ukur geodesik = ${fmt(inv.distanceNm)} NM)`, provenance: 'operator' });
  } else {
    trace.push({ label: 'Jarak awal A-B', expr: `upsInverse(A,B) = ${fmt(separationNm)} NM`, provenance: 'geodesik WGS-84' });
  }

  const closureKts = gsS + gsT;
  trace.push({
    label: 'Closure Speed',
    expr: `GS_SRU + GS_Target = ${fmt(gsS)} + ${fmt(gsT)} = ${fmt(closureKts)} kt`,
    provenance: IAMSAR_FORMULA,
  });

  const timeHours = closureKts > 0 ? separationNm / closureKts : null;
  if (timeHours === null) return { ok: false, error: 'Closure ≤ 0 — geometri bukan head-on; gunakan konstruksi grafis atau solver vektor (hlm. 19-2).', ...EMPTY_HEADON, separationNm, closureKts, trace };
  const timeMin = timeHours * 60;
  trace.push({
    label: 'Time to Intercept',
    expr: `Separation / Closure = ${fmt(separationNm)} / ${fmt(closureKts)} = ${fmt4(timeHours)} h = ${fmt(timeMin)} min`,
    provenance: IAMSAR_FORMULA,
  });

  const distTargetNm = gsT * timeHours;
  const distSruNm = gsS * timeHours;
  trace.push({ label: 'Jarak target', expr: `GS_Target × t = ${fmt(gsT)} × ${fmt4(timeHours)} = ${fmt(distTargetNm)} NM`, provenance: IAMSAR_FORMULA });
  trace.push({ label: 'Jarak SRU', expr: `GS_SRU × t = ${fmt(gsS)} × ${fmt4(timeHours)} = ${fmt(distSruNm)} NM`, provenance: IAMSAR_FORMULA });

  const trackT = num(input.target.trackDegT);
  const trackS = num(input.sru.trackDegT);
  const interceptPos = trackT !== null ? upsDirect(A, trackT, distTargetNm) : null;
  const interceptBearingDeg = trackT !== null ? trackT : null;
  // Validasi reciprocal (peringatan bila bukan reciprocal — hlm. 19-2)
  let error: string | undefined;
  if (trackT !== null && trackS !== null) {
    const diff = Math.abs(norm360(trackT + 180) - norm360(trackS));
    const dev = Math.min(diff, 360 - diff);
    if (dev > 10) {
      error = `Track tidak reciprocal (selisih ${fmt(dev)}°) — rumus hitung cepat hanya untuk geometri berhadapan; gunakan offset/beam-on (hlm. 19-2).`;
    }
  }
  const etaText = input.refTime ? addMinutes(input.refTime, timeMin) : null;
  if (etaText) trace.push({ label: 'ETA intercept', expr: `${input.refTime} + ${fmt(timeMin)} min = ${etaText}`, provenance: 'operator' });

  return { ok: true, error, separationNm, closureKts, timeHours, timeMin, distTargetNm, distSruNm, interceptPos, interceptBearingDeg, etaText, trace };
}

const EMPTY_OVERTAKE: Omit<OvertakingResult, 'ok' | 'error' | 'trace'> = {
  gapNm: null, closureKts: null, timeHours: null, timeMin: null,
  distTargetNm: null, distSruNm: null, interceptPos: null,
};

export interface OvertakingResult {
  ok: boolean;
  error?: string;
  gapNm: number | null;
  closureKts: number | null;
  timeHours: number | null;
  timeMin: number | null;
  distTargetNm: number | null;
  distSruNm: number | null;
  interceptPos: LatLng | null;
  trace: TraceStep[];
}

/**
 * Overtaking direct intercept — closure = GS_SRU − GS_Target, track sama,
 * SRU di belakang (IAMSAR 2022 Sec. 19, hlm. 19-3/19-4). Closure ≤ 0 → tidak
 * dapat overtaking (jangan hasilkan waktu negatif — aturan panduan §5).
 */
export function computeOvertaking(input: HeadOnInput): OvertakingResult {
  const trace: TraceStep[] = [];
  const A = posOf(input.target);
  const B = posOf(input.sru);
  const gsT = num(input.target.gsKts);
  const gsS = num(input.sru.gsKts);
  if (!A || !B) return { ok: false, error: 'Posisi A (target) dan B (SRU) wajib diisi.', ...EMPTY_OVERTAKE, trace };
  if (gsT === null || gsS === null) return { ok: false, error: 'Ground speed target dan SRU wajib diisi (kt).', ...EMPTY_OVERTAKE, trace };

  const inv = upsInverse(A, B);
  let gapNm = inv.distanceNm;
  if (num(input.separationOverrideNm ?? '') !== null) {
    gapNm = num(input.separationOverrideNm) as number;
    trace.push({ label: 'Gap awal sepanjang track', expr: `${fmt(gapNm)} NM (input operator; geodesik = ${fmt(inv.distanceNm)} NM)`, provenance: 'operator' });
  } else {
    trace.push({ label: 'Gap awal sepanjang track', expr: `upsInverse(A,B) = ${fmt(gapNm)} NM`, provenance: 'geodesik WGS-84' });
  }

  const closureKts = gsS - gsT;
  trace.push({
    label: 'Closure Speed',
    expr: `GS_SRU − GS_Target = ${fmt(gsS)} − ${fmt(gsT)} = ${fmt(closureKts)} kt`,
    provenance: IAMSAR_FORMULA,
  });
  if (closureKts <= 0) {
    return {
      ok: false,
      error: 'Overtaking tidak dapat dicapai dengan input ini (GS_SRU ≤ GS_Target) — tampilkan ke SMC untuk SRU lain / rencana lain (hlm. 19-4).',
      gapNm, closureKts, timeHours: null, timeMin: null, distTargetNm: null, distSruNm: null, interceptPos: null, trace,
    };
  }
  const timeHours = gapNm / closureKts;
  const timeMin = timeHours * 60;
  const distTargetNm = gsT * timeHours;
  const distSruNm = gsS * timeHours;
  trace.push({ label: 'Time to Intercept', expr: `Gap / Closure = ${fmt(gapNm)} / ${fmt(closureKts)} = ${fmt4(timeHours)} h = ${fmt(timeMin)} min`, provenance: IAMSAR_FORMULA });
  trace.push({ label: 'Jarak target', expr: `${fmt(gsT)} × ${fmt4(timeHours)} = ${fmt(distTargetNm)} NM`, provenance: IAMSAR_FORMULA });
  trace.push({ label: 'Jarak SRU', expr: `${fmt(gsS)} × ${fmt4(timeHours)} = ${fmt(distSruNm)} NM`, provenance: IAMSAR_FORMULA });
  trace.push({ label: 'Check gap teratasi', expr: `${fmt(distSruNm)} − ${fmt(distTargetNm)} = ${fmt(distSruNm - distTargetNm)} NM (gap awal ${fmt(gapNm)} NM)`, provenance: IAMSAR_FORMULA });

  const trackT = num(input.target.trackDegT);
  const interceptPos = trackT !== null ? upsDirect(A, trackT, distTargetNm) : null;
  return { ok: true, gapNm, closureKts, timeHours, timeMin, distTargetNm, distSruNm, interceptPos, trace };
}

/* ------------------------------------------------------------------ */
/* Vektor 2D datar (komponen East/North, NM & kt) — turunan aplikasi  */
/* ------------------------------------------------------------------ */

interface Vec { e: number; n: number }

/** Vektor unit dari bearing maritim (0°=U, 90°=T, CW). */
function unitOf(bearingDeg: number): Vec {
  const r = (bearingDeg * Math.PI) / 180;
  return { e: Math.sin(r), n: Math.cos(r) };
}

function scaleVec(v: Vec, k: number): Vec { return { e: v.e * k, n: v.n * k }; }
function addVec(a: Vec, b: Vec): Vec { return { e: a.e + b.e, n: a.n + b.n }; }
function subVec(a: Vec, b: Vec): Vec { return { e: a.e - b.e, n: a.n - b.n }; }
function dotVec(a: Vec, b: Vec): number { return a.e * b.e + a.n * b.n; }
function lenVec(v: Vec): number { return Math.hypot(v.e, v.n); }

/** Bearing maritim dari vektor (atan2 East, North). */
function bearingOf(v: Vec): number {
  return norm360((Math.atan2(v.e, v.n) * 180) / Math.PI);
}

/** Vektor kecepatan dari GS/track (kt). */
function velOf(trackDeg: number, gsKts: number): Vec {
  return scaleVec(unitOf(trackDeg), gsKts);
}

/**
 * Titik potong dua garis tak-hingga (koordinat datar NM, East/North).
 * return null bila paralel.
 */
function lineIntersect(p1: Vec, d1: Vec, p2: Vec, d2: Vec): Vec | null {
  const denom = d1.e * d2.n - d1.n * d2.e;
  if (Math.abs(denom) < 1e-12) return null;
  const t = ((p2.e - p1.e) * d2.n - (p2.n - p1.n) * d2.e) / denom;
  return { e: p1.e + d1.e * t, n: p1.n + d1.n * t };
}

/** Titik potong garis (p0 + s·d) dengan lingkaran (pusat c, radius r) — s real. */
function lineCircleIntersect(p0: Vec, d: Vec, c: Vec, r: number): number[] {
  const f = subVec(p0, c);
  const a = dotVec(d, d);
  const b = 2 * dotVec(f, d);
  const cc = dotVec(f, f) - r * r;
  const disc = b * b - 4 * a * cc;
  if (disc < 0) return [];
  const sq = Math.sqrt(disc);
  return [(-b - sq) / (2 * a), (-b + sq) / (2 * a)];
}

/** Lokal → LatLng datar (origin originPos, komponen NM East/North). */
function planeToLatLng(origin: LatLng, v: Vec): LatLng {
  // 1 menit lintang ≈ 1 NM — konversi lokal untuk lembar UPS (proyeksi tangent plane lokal).
  return { lat: origin.lat + v.n / 60, lng: origin.lng + (v.e / 60) / Math.cos(origin.lat * (Math.PI / 180)) };
}

/** LatLng → vektor datar lokal (NM) relatif origin (sama konvensi dengan planeToLatLng). */
function latLngToPlane(origin: LatLng, p: LatLng): Vec {
  return { e: (p.lng - origin.lng) * 60 * Math.cos(origin.lat * (Math.PI / 180)), n: (p.lat - origin.lat) * 60 };
}

export interface OffsetInput {
  target: CraftInput;
  sru: CraftInput;
  /** Angin (FROM) di altitude — metode 2; kosong → pakai metode 1. */
  wind?: WindInput;
  /** TAS SRU (kt) — metode 1 pakai TAS aircraft sesuai contoh grafis IAMSAR. */
  sruTasKts?: string;
  /** Lead menit (metode 2 — IAMSAR: 10 menit). */
  leadMin?: string;
}

export interface OffsetResult {
  ok: boolean;
  methodLabel: 'method 1 (tanpa angin)' | 'method 2 (dengan angin)';
  error?: string;
  /** Solusi numerik 2D (APP_DERIVED — verifikasi silang konstruksi grafis). */
  solver: {
    possible: boolean;
    timeHours: number | null;
    timeMin: number | null;
    interceptPos: LatLng | null;
    interceptCourseDeg: number | null;
    distSruNm: number | null;
    /** GS efektif sepanjang course intercept (metode 2). */
    groundSpeedKts: number | null;
  };
  /** Konstruksi grafis IAMSAR (titik lembar UPS — koordinat geodetik). */
  construction: {
    X?: LatLng;
    W?: LatLng;
    Y?: LatLng;
    C?: LatLng;
    D?: LatLng;
    F?: LatLng;
    G?: LatLng;
    H?: LatLng;
    /** Titik intercept hasil konstruksi (D untuk m1, H untuk m2). */
    interceptPos?: LatLng;
    interceptCourseDeg?: number;
    groundSpeedKts?: number;
    /** Total waktu intercept (metode 2: en-route + closure lead). */
    timeMin?: number;
    enRouteMin?: number;
    closureLeadMin?: number;
  };
  trace: TraceStep[];
}

/**
 * Offset / beam-on intercept — IAMSAR 2022 Sec. 19 hlm. 19-4..19-7.
 * Metode 1: tanpa angin (konstruksi X-Y-W-D, hlm. 19-4/19-5).
 * Metode 2: dengan angin (lead 10 menit, LCB, vektor angin, TAS arc, hlm. 19-5..19-7).
 * Solver kuadrat 2D = turunan aplikasi untuk verifikasi silang (label APP_DERIVED).
 */
export function computeOffset(input: OffsetInput): OffsetResult {
  const trace: TraceStep[] = [];
  const A = posOf(input.target);
  const B = posOf(input.sru);
  const trackT = num(input.target.trackDegT);
  const vb = num(input.target.gsKts);
  const tas = num(input.sruTasKts ?? '') ?? num(input.sru.gsKts);
  const windFrom = input.wind ? num(input.wind.dirFromDegT) : null;
  const windSpd = input.wind ? num(input.wind.speedKts) : null;
  const hasWind = windFrom !== null && windSpd !== null && windSpd > 0;

  const base = {
    ok: false as false,
    methodLabel: (hasWind ? 'method 2 (dengan angin)' : 'method 1 (tanpa angin)') as OffsetResult['methodLabel'],
    solver: {
      possible: false, timeHours: null, timeMin: null, interceptPos: null,
      interceptCourseDeg: null, distSruNm: null, groundSpeedKts: null,
    },
    construction: {},
    trace,
  };
  if (!A || !B) return { ...base, error: 'Posisi A (distressed) dan B (SRU) wajib diisi.' };
  if (trackT === null || vb === null) return { ...base, error: 'Track dan GS target wajib diisi.' };
  if (tas === null) return { ...base, error: 'TAS SRU wajib diisi (metode 1 memakai TAS aircraft sesuai contoh grafis IAMSAR hlm. 19-4).' };

  // Kerja di bidang lokal datar ber-origin A (NM); cukup untuk radius operasional
  // intercept (~ratusan NM) — posisi final dikonversi balik ke geodetik.
  const A0: Vec = { e: 0, n: 0 };
  const B0 = latLngToPlane(A, B);
  const uT = unitOf(trackT);
  const vbVec = scaleVec(uT, vb);
  const r = subVec(A0, B0); // vektor SRU→target (definisi panduan §6)

  let vaEff = tas;
  let wVec: Vec = { e: 0, n: 0 };
  if (hasWind) {
    // Angin TO = FROM + 180° (aturan panduan §3 — WAJIB dibedakan)
    const wTo = norm360(windFrom + 180);
    wVec = scaleVec(unitOf(wTo), windSpd as number);
    trace.push({
      label: 'Vektor angin',
      expr: `FROM ${fmt(windFrom)}°T + 180° → TO ${fmt(wTo)}°T, ${fmt(windSpd)} kt (komponen E=${fmt(wVec.e)}, N=${fmt(wVec.n)})`,
      provenance: IAMSAR_FORMULA,
    });
  }

  // ---- Solver 2D umum (APP_DERIVED): |r + (vb − w)·t| = Va·t
  const vbEff = subVec(vbVec, wVec); // kecepatan relatif target terhadap massa udara-sumbu SRU
  const a = dotVec(vbEff, vbEff) - vaEff * vaEff;
  const b = 2 * dotVec(r, vbEff);
  const c = dotVec(r, r);
  let tHours: number | null = null;
  if (Math.abs(a) < 1e-9) {
    if (Math.abs(b) > 1e-9) tHours = -c / b;
  } else {
    const disc = b * b - 4 * a * c;
    if (disc >= 0) {
      const sq = Math.sqrt(disc);
      const t1 = (-b - sq) / (2 * a);
      const t2 = (-b + sq) / (2 * a);
      const roots = [t1, t2].filter((v) => v > 0).sort((x, y) => x - y);
      if (roots.length) tHours = roots[0];
    }
  }
  trace.push({
    label: 'Solver 2D (verifikasi silang)',
    expr: `(vb·vb − Va²)t² + 2(r·vb)t + (r·r) = 0 → a=${fmt(a)}, b=${fmt(b)}, c=${fmt(c)}`,
    provenance: APP_DERIVED,
  });

  let solverPosPlane: Vec | null = null;
  let solverCourse: number | null = null;
  if (tHours !== null) {
    solverPosPlane = addVec(A0, scaleVec(vbVec, tHours)); // posisi intercept = posisi target awal + vb·t
    const vg = scaleVec(subVec(solverPosPlane, B0), 1 / tHours); // ground velocity SRU efektif
    solverCourse = bearingOf(vg);
    trace.push({
      label: 'Solusi solver',
      expr: `t = ${fmt4(tHours)} h = ${fmt(tHours * 60)} min · course SRU = ${fmt3(solverCourse)}°T · jarak SRU = ${fmt(vaEff * tHours)} NM`,
      provenance: APP_DERIVED,
    });
  } else {
    trace.push({ label: 'Solusi solver', expr: 'Tidak ada akar positif — intercept tidak mungkin dengan kecepatan ini', provenance: APP_DERIVED });
  }

  const construction: OffsetResult['construction'] = {};
  const solver = {
    possible: tHours !== null,
    timeHours: tHours,
    timeMin: tHours !== null ? tHours * 60 : null,
    interceptPos: solverPosPlane ? planeToLatLng(A, solverPosPlane) : null,
    interceptCourseDeg: solverCourse,
    distSruNm: tHours !== null ? vaEff * tHours : null,
    groundSpeedKts: null as number | null,
  };

  if (!hasWind) {
    // ---- Metode 1: konstruksi X-Y-W-D (hlm. 19-4/19-5)
    // 1. X = posisi target setelah 1 jam sepanjang track (TAS aircraft — contoh grafis IAMSAR)
    const X = addVec(A0, scaleVec(uT, vb));
    // 2. Garis XY = AB digeser ke X (paralel AB)
    const uAB = subVec(B0, A0);
    const uABn = scaleVec(uAB, 1 / Math.max(1e-9, lenVec(uAB)));
    // 3. W = busur pusat B radius jarak SRU 1 jam ∩ garis XY
    const candidates = lineCircleIntersect(X, uABn, B0, vaEff).map((s) => addVec(X, scaleVec(uABn, s)));
    // 4. D = perpotongan garis B→W dengan track AC — pilih W yang menghasilkan D di depan A
    let bestW: Vec | null = null;
    let bestD: Vec | null = null;
    for (const W of candidates) {
      const D = lineIntersect(B0, subVec(W, B0), A0, uT);
      if (!D) continue;
      const along = dotVec(D, uT);
      if (along <= 0) continue;
      if (!bestD || along < dotVec(bestD, uT)) { bestW = W; bestD = D; }
    }
    if (bestW) construction.W = planeToLatLng(A, bestW);
    construction.X = planeToLatLng(A, X);
    if (bestD) {
      construction.D = planeToLatLng(A, bestD);
      const bd = lenVec(subVec(bestD, B0));
      construction.interceptPos = construction.D;
      construction.interceptCourseDeg = bearingOf(subVec(bestD, B0));
      const tG = bd / vaEff;
      construction.timeMin = tG * 60;
      trace.push({
        label: 'Konstruksi grafis m1 (X-Y-W-D)',
        expr: `X = ${fmt(vb)} NM dari A sepanjang track · W = busur B radius ${fmt(vaEff)} NM ∩ XY · D = B→W ∩ track · BD = ${fmt(bd)} NM · t = ${fmt(construction.timeMin)} min`,
        provenance: IAMSAR_FORMULA,
      });
      if (solver.timeMin !== null && Math.abs(solver.timeMin - construction.timeMin) / solver.timeMin > 0.02) {
        trace.push({
          label: 'Selisih grafis vs solver',
          expr: `grafis ${fmt(construction.timeMin)} min vs solver ${fmt(solver.timeMin)} min — selisih di atas 2% (skala/ketebalan garis)`,
          provenance: APP_DERIVED,
        });
      }
    } else {
      trace.push({ label: 'Konstruksi grafis m1', expr: 'Titik W/D tidak konstruksi-able dari input ini (busur tidak memotong XY / D tidak di depan A)', provenance: IAMSAR_FORMULA });
    }
  } else {
    // ---- Metode 2: lead 10 menit, LCB, vektor angin, TAS arc (hlm. 19-5..19-7)
    const leadMin = num(input.leadMin ?? '') ?? 10;
    const C = addVec(A0, scaleVec(vbVec, leadMin / 60));
    const Dp = addVec(C, scaleVec(vbVec, 1)); // DR target 1 jam setelah C (total lead+60 menit dari A)
    construction.C = planeToLatLng(A, C);
    construction.D = planeToLatLng(A, Dp);
    trace.push({
      label: 'Lead & DR target',
      expr: `C = A + vb×${fmt(leadMin)}/60 (lead) · D = C + vb×1h (DR 1 jam) — speed/course made good`,
      provenance: IAMSAR_FORMULA,
    });

    // LCB1 = B→C; LCB2 = paralel BC melalui D
    const uBC = subVec(C, B0);
    const uBCn = scaleVec(uBC, 1 / Math.max(1e-9, lenVec(uBC)));
    // F = B + vektor angin TO × 1 jam (arah downwind)
    const F = addVec(B0, wVec);
    construction.F = planeToLatLng(A, F);
    // G = busur pusat F radius TAS ∩ LCB2 (garis melalui D sejajar BC)
    const gs = lineCircleIntersect(Dp, uBCn, F, tas).map((s) => addVec(Dp, scaleVec(uBCn, s)));
    let bestG: Vec | null = null;
    for (const G of gs) {
      const vgDir = subVec(G, B0);
      if (lenVec(vgDir) < 1e-6) continue;
      if (dotVec(vgDir, uT) <= 0) continue; // intercept course harus menuju track target
      if (!bestG || lenVec(vgDir) < lenVec(subVec(bestG, B0))) bestG = G;
    }
    if (bestG) {
      construction.G = planeToLatLng(A, bestG);
      const bgVec = subVec(bestG, B0);
      const gsBg = lenVec(bgVec);
      construction.interceptCourseDeg = bearingOf(bgVec);
      construction.groundSpeedKts = gsBg;
      trace.push({
        label: 'Konstruksi grafis m2 (LCB + TAS arc)',
        expr: `F = B + wind ${fmt(windSpd)} NM (downwind) · G = busur F radius TAS ${fmt(tas)} ∩ LCB2 · course = ${fmt3(construction.interceptCourseDeg)}°T · GS = ${fmt(gsBg)} kt`,
        provenance: IAMSAR_FORMULA,
      });

      // H = perpotongan B→G (diproyeksikan) dengan track target
      const H = lineIntersect(B0, bgVec, A0, uT);
      if (H && dotVec(subVec(H, A0), uT) > 0) {
        construction.H = planeToLatLng(A, H);
        const bh = lenVec(subVec(H, B0));
        const enRouteMin = (bh / gsBg) * 60;
        // Closure time lead: rate = komponen (v_SRU − v_target) sepanjang B→C (APP_DERIVED)
        const vgSru = scaleVec(bgVec, 1); // (kt) — panjang = GS
        const closureRate = dotVec(subVec(vgSru, vbVec), uBCn);
        const bcLen = lenVec(uBC);
        let closureLeadMin: number | null = null;
        if (closureRate > 1e-9) closureLeadMin = (bcLen / closureRate) * 60;
        construction.enRouteMin = enRouteMin;
        construction.closureLeadMin = closureLeadMin ?? undefined;
        if (closureLeadMin !== null) {
          construction.timeMin = enRouteMin + closureLeadMin;
          trace.push({
            label: 'Total waktu intercept m2',
            expr: `en-route B→H = ${fmt(bh)} NM / ${fmt(gsBg)} kt = ${fmt(enRouteMin)} min + closure lead B→C = ${fmt(bcLen)} NM / ${fmt(closureRate)} kt = ${fmt(closureLeadMin)} min → total ${fmt(construction.timeMin)} min (IAMSAR: kedua komponen dijumlahkan)`,
            provenance: IAMSAR_FORMULA,
          });
        } else {
          construction.timeMin = enRouteMin;
          trace.push({ label: 'Closure lead', expr: 'Rate closure sepanjang LCB tidak positif — waktu lead tidak dapat dipulihkan dengan profil ini', provenance: APP_DERIVED });
        }
      } else {
        trace.push({ label: 'Titik H', expr: 'Garis B→G sejajar/berlawanan track target — H tidak terdefinisi', provenance: IAMSAR_FORMULA });
      }
    } else {
      trace.push({ label: 'Konstruksi grafis m2', expr: 'Busur TAS tidak memotong LCB2 — konstruksi tidak menghasilkan course intercept', provenance: IAMSAR_FORMULA });
    }
    if (solver.timeMin !== null && solverPosPlane) {
      solver.groundSpeedKts = lenVec(scaleVec(subVec(solverPosPlane, B0), 1 / solver.timeMin));
    }
  }

  return {
    ok: solver.possible || Boolean(construction.interceptPos),
    error: solver.possible || construction.interceptPos
      ? undefined
      : 'Intercept tidak mungkin dengan kecepatan/input ini (tidak ada akar positif; periksa TAS/GS/angin).',
    methodLabel: hasWind ? 'method 2 (dengan angin)' : 'method 1 (tanpa angin)',
    solver,
    construction,
    trace,
  };
}

export interface DfStepInput {
  /** Bearing magnit ke distressed craft pembacaan sebelumnya. */
  prevBearingMag: string;
  /** Bearing magnit pembacaan terakhir. */
  currentBearingMag: string;
  /** Intercept course magnit saat ini. */
  currentCourseMag: string;
}

export interface DfStepResult {
  ok: boolean;
  error?: string;
  bearingChangeDeg: number;
  /** Tanda perubahan: 'naik' (bearing meningkat) | 'turun' | 'tetap'. */
  direction: 'naik' | 'turun' | 'tetap';
  /** Koreksi course disarankan = 2 × perubahan bearing (hlm. 19-7). */
  suggestedCourseMag: number;
  procedure: string[];
  trace: TraceStep[];
}

/**
 * Metode 3 DF — IAMSAR 2022 hlm. 19-7: heading 45° dari bearing ke arah gerak
 * target; pertahankan relative bearing 45°; bearing NAIK → course +2×Δbearing;
 * bearing TURUN → course −2×Δbearing (bracketing line of constant bearing).
 * Semua bearing MAGNETIK — jangan campur dengan true tanpa variasi terdokumentasi.
 */
export function computeDfStep(input: DfStepInput): DfStepResult {
  const prev = num(input.prevBearingMag);
  const cur = num(input.currentBearingMag);
  const course = num(input.currentCourseMag);
  const procedure = [
    'Arahkan SRU ke heading 45° dari bearing ke distressed craft (ke arah gerak target) — hlm. 19-7.',
    'Pertahankan relative bearing 45° melalui pemeriksaan DF berulang.',
    'Bearing naik → ubah intercept course +2× perubahan bearing; bearing turun → −2× (bracketing).',
    'Bearing magnitik — konversi variasi magnitik terdokumentasi bila course true dipakai.',
  ];
  if (prev === null || cur === null || course === null) {
    return { ok: false, error: 'Bearing sebelumnya, bearing terakhir, dan course saat ini wajib diisi (magnetik).', bearingChangeDeg: 0, direction: 'tetap', suggestedCourseMag: course ?? 0, procedure, trace: [] };
  }
  const change = cur - prev;
  const direction: DfStepResult['direction'] = Math.abs(change) < 0.05 ? 'tetap' : change > 0 ? 'naik' : 'turun';
  const suggested = norm360(course + 2 * change);
  return {
    ok: true,
    bearingChangeDeg: change,
    direction,
    suggestedCourseMag: suggested,
    procedure,
    trace: [
      { label: 'Perubahan bearing', expr: `${fmt(cur)}° − ${fmt(prev)}° = ${fmt(change)}° (${direction})`, provenance: IAMSAR_FORMULA },
      { label: 'Koreksi course', expr: `course ${fmt(course)}°M ${change >= 0 ? '+' : '−'} 2×|Δ| = ${fmt3(suggested)}°M`, provenance: IAMSAR_FORMULA },
    ],
  };
}

/* ------------------------------------------------------------------ */
/* MTTSI — IAMSAR 2022 hlm. 19-8..19-10 (rumus verbatim)              */
/* ------------------------------------------------------------------ */

export interface MttsiInput {
  /** D — jarak distressed aircraft dari aerodrome saat emergency diumumkan (NM). */
  dNm: string;
  /** TAS SRU (kt) — syarat eligibility dibanding TAS↔TAS (hlm. 19-8). */
  tasSruKts: string;
  /** TAS distressed aircraft (kt) — eligibility saja. */
  tasTargetKts: string;
  /** Vb — GS distressed aircraft (kt). */
  vbKts: string;
  /** Va1 — GS SRU outbound (kt). */
  va1Kts: string;
  /** Va2 — GS SRU inbound setelah turn (kt). */
  va2Kts: string;
  /** Maximum endurance (jam). */
  maxEnduranceH: string;
  /** Required fuel reserve time (jam) — dari aturan/SOP, bukan default software. */
  reserveTimeH: string;
  /** Estimated time required on scene (jam). */
  onSceneTimeH: string;
  /** T1 — waktu launch aktual (menit setelah emergency); default = T0 bila dihitung. */
  t1Min?: string;
  /** Konfirmasi 4 syarat MTTSI (hlm. 19-8). */
  eligibility: {
    /** Target tidak dalam bahaya segera (ditching/crash/bailout) sebelum max operating distance. */
    noImmediateDanger: boolean;
    /** SRU berangkat & kembali ke aerodrome yang sama dengan tujuan target. */
    sameAerodrome: boolean;
    /** Posisi target akurat & track langsung menuju aerodrome SRU. */
    accuratePosition: boolean;
  };
}

export interface MttsiResult {
  ok: boolean;
  error?: string;
  /** Syarat yang gagal/belum dikonfirmasi (jangan jalankan MTTSI otomatis). */
  failedCriteria: string[];
  tmoH: number | null;
  dmoNm: number | null;
  /** Target beyond Dmo? (T0 hanya untuk target di luar Dmo). */
  beyondDmo: boolean | null;
  t0Min: number | null;
  launchImmediately: boolean;
  t1UsedMin: number | null;
  d0Nm: number | null;
  ta1Min: number | null;
  /** Pemeriksaan posisi saat turn (APP_DERIVED + IAMSAR). */
  turn: {
    sruOutDistNm: number | null;
    targetMovedNm: number | null;
    targetDistFromAeroNm: number | null;
    gapAtTurnNm: number | null;
  } | null;
  /** Catch-up setelah turn (APP_DERIVED — bukan persamaan IAMSAR). */
  catchUp: { gapNm: number; relativeClosureKts: number; timeMin: number; meetDistFromAeroNm: number } | null;
  /** Sisa waktu ke aerodrome masing-masing craft saat turn (APP_DERIVED). */
  remaining: { targetMin: number; sruMin: number } | null;
  trace: TraceStep[];
}

/**
 * MTTSI — Minimum Time-to-Scene Intercept (IAMSAR 2022 Sec. 19, hlm. 19-8..19-10).
 * Syarat TAS↔TAS (hlm. 19-8); rumus Tmo/Dmo/T0/D0/Ta1 memakai GS (hlm. 19-9/19-10).
 */
export function computeMttsi(input: MttsiInput): MttsiResult {
  const trace: TraceStep[] = [];
  const failed: string[] = [];
  const { eligibility } = input;
  if (!eligibility.noImmediateDanger) failed.push('Distressed aircraft mungkin dalam bahaya segera sebelum maximum operating distance SRU (hlm. 19-8 syarat 1).');
  if (!eligibility.sameAerodrome) failed.push('SRU berangkat/kembali BUKAN ke aerodrome yang sama dengan tujuan distressed aircraft (hlm. 19-8 syarat 2).');
  const tasS = num(input.tasSruKts);
  const tasT = num(input.tasTargetKts);
  if (tasS === null || tasT === null || tasS >= tasT) {
    failed.push(`TAS SRU tidak lebih rendah dari TAS distressed aircraft (${tasS ?? '—'} kt vs ${tasT ?? '—'} kt — hlm. 19-8 syarat 3).`);
  }
  if (!eligibility.accuratePosition) failed.push('Posisi target tidak akurat / track tidak langsung menuju aerodrome SRU (hlm. 19-8 syarat 4).');

  const d = num(input.dNm);
  const vb = num(input.vbKts);
  const va1 = num(input.va1Kts);
  const va2 = num(input.va2Kts);
  const maxEnd = num(input.maxEnduranceH);
  const reserve = num(input.reserveTimeH);
  const onScene = num(input.onSceneTimeH);
  if (failed.length) {
    return { ok: false, error: 'MTTSI tidak memenuhi seluruh persyaratan IAMSAR 2022 p.19-8 — jangan jalankan rumus otomatis.', failedCriteria: failed, tmoH: null, dmoNm: null, beyondDmo: null, t0Min: null, launchImmediately: false, t1UsedMin: null, d0Nm: null, ta1Min: null, turn: null, catchUp: null, remaining: null, trace };
  }
  if (d === null || vb === null || va1 === null || va2 === null || maxEnd === null || reserve === null || onScene === null) {
    return { ok: false, error: 'Data D/Vb/Va1/Va2/endurance/reserve/on-scene wajib terisi sebelum MTTSI dihitung.', failedCriteria: [], tmoH: null, dmoNm: null, beyondDmo: null, t0Min: null, launchImmediately: false, t1UsedMin: null, d0Nm: null, ta1Min: null, turn: null, catchUp: null, remaining: null, trace };
  }

  // Langkah 1 — Tmo (hlm. 19-9)
  const tmoH = maxEnd - reserve - onScene;
  trace.push({ label: 'Tmo (langkah 1)', expr: `Max Endurance − Reserve − On-scene = ${fmt(maxEnd)} − ${fmt(reserve)} − ${fmt(onScene)} = ${fmt(tmoH)} h`, provenance: IAMSAR_FORMULA });

  // Langkah 2 — Dmo (hlm. 19-9)
  const dmoNm = (tmoH * va1 * va2) / (va1 + va2);
  trace.push({ label: 'Dmo (langkah 2)', expr: `(Tmo × Va1 × Va2)/(Va1 + Va2) = (${fmt(tmoH)} × ${fmt(va1)} × ${fmt(va2)})/(${fmt(va1)} + ${fmt(va2)}) = ${fmt3(dmoNm)} NM`, provenance: IAMSAR_FORMULA });

  const beyondDmo = d > dmoNm;

  // Langkah 3 — T0 (hlm. 19-9) — hanya untuk target di luar Dmo
  const nume = va1 * va1 + 2 * va1 * va2 + va2 * vb;
  const deno = va1 * vb * (va1 + va2);
  const ratio = nume / deno;
  let t0Min: number | null = null;
  if (beyondDmo) {
    t0Min = 60 * (d / vb - dmoNm * ratio);
    trace.push({
      label: 'T0 (langkah 3)',
      expr: `60 × {D/Vb − Dmo × [(Va1² + 2Va1Va2 + Va2Vb)/(Va1·Vb·(Va1+Va2))]} = 60 × {${fmt(d)}/${fmt(vb)} − ${fmt3(dmoNm)} × [${fmt(nume)}/${fmt(deno)} = ${fmt6(ratio)}]} = ${fmt3(t0Min)} min`,
      provenance: IAMSAR_FORMULA,
    });
  }
  const launchImmediately = beyondDmo && t0Min !== null && t0Min < 0;
  if (beyondDmo && launchImmediately) {
    trace.push({ label: 'T0 negatif', expr: 'T0 < 0 → SRU dapat diluncurkan segera (catatan IAMSAR hlm. 19-9); T1 = 0 untuk launch aktual.', provenance: IAMSAR_FORMULA });
  }

  // Langkah 4 — D0 (hlm. 19-9): T1 = input; default = max(T0, 0)
  const t1Input = num(input.t1Min ?? '');
  const t1Used = t1Input !== null ? t1Input : launchImmediately ? 0 : t0Min;
  const d0Nm = d - ((t1Used ?? 0) * vb) / 60;
  if (t1Used !== null) {
    trace.push({ label: 'D0 (langkah 4)', expr: `D − (T1 × Vb/60) = ${fmt(d)} − (${fmt(t1Used)} × ${fmt(vb)}/60) = ${fmt3(d0Nm)} NM`, provenance: IAMSAR_FORMULA });
  }

  // Langkah 5 — Ta1 (hlm. 19-10)
  let ta1Min: number | null = null;
  if (d0Nm > 0) {
    ta1Min = (60 * d0Nm * va2 * (va1 + vb)) / (vb * nume);
    trace.push({
      label: 'Ta1 (langkah 5)',
      expr: `[60 × D0 × Va2 × (Va1 + Vb)]/[Vb × (Va1² + 2Va1Va2 + Va2Vb)] = [60 × ${fmt3(d0Nm)} × ${fmt(va2)} × (${fmt(va1)} + ${fmt(vb)})]/[${fmt(vb)} × ${fmt(nume)}] = ${fmt3(ta1Min)} min setelah launch`,
      provenance: IAMSAR_FORMULA,
    });
  }

  // Pemeriksaan posisi saat turn (contoh §13 panduan)
  let turn: MttsiResult['turn'] = null;
  let catchUp: MttsiResult['catchUp'] = null;
  let remaining: MttsiResult['remaining'] = null;
  if (ta1Min !== null) {
    const sruOutDist = (va1 * ta1Min) / 60;
    const targetMoved = ((t1Used ?? 0) + ta1Min) * (vb / 60);
    const targetDistFromAero = d - targetMoved;
    const gapAtTurn = targetDistFromAero - sruOutDist;
    turn = { sruOutDistNm: sruOutDist, targetMovedNm: targetMoved, targetDistFromAeroNm: targetDistFromAero, gapAtTurnNm: gapAtTurn };
    trace.push({
      label: 'Pemeriksaan saat turn',
      expr: `SRU outbound = Va1×Ta1/60 = ${fmt3(sruOutDist)} NM · target bergerak = (T0/T1+Ta1)×Vb/60 = ${fmt3(targetMoved)} NM → target ${fmt3(targetDistFromAero)} NM dari aerodrome · gap = ${fmt3(gapAtTurn)} NM`,
      provenance: IAMSAR_FORMULA,
    });
    const relClosure = vb - va2;
    if (relClosure > 0 && gapAtTurn > 0) {
      const catchMin = (gapAtTurn / relClosure) * 60;
      const meetDist = targetDistFromAero - (vb * catchMin) / 60;
      catchUp = { gapNm: gapAtTurn, relativeClosureKts: relClosure, timeMin: catchMin, meetDistFromAeroNm: meetDist };
      trace.push({
        label: 'Catch-up setelah turn (turunan aplikasi)',
        expr: `gap ${fmt3(gapAtTurn)} NM / closure ${fmt(relClosure)} kt = ${fmt3(catchMin)} min · meet ≈ ${fmt3(meetDist)} NM dari aerodrome — BUKAN persamaan IAMSAR (kinematika tambahan)`,
        provenance: APP_DERIVED,
      });
    }
    remaining = {
      targetMin: (targetDistFromAero / vb) * 60,
      sruMin: (sruOutDist / va2) * 60,
    };
    trace.push({
      label: 'Sisa waktu ke aerodrome',
      expr: `target = ${fmt3(remaining.targetMin)} min · SRU = ${fmt3(remaining.sruMin)} min (ETA terpisah — jangan disatukan)`,
      provenance: APP_DERIVED,
    });
  }

  return {
    ok: true,
    failedCriteria: [],
    tmoH, dmoNm, beyondDmo, t0Min, launchImmediately, t1UsedMin: t1Used, d0Nm, ta1Min,
    turn, catchUp, remaining, trace,
  };
}

/* ------------------------------------------------------------------ */
/* Escort plan — ETA & fuel terpisah (panduan §9)                     */
/* ------------------------------------------------------------------ */

export interface EscortLegInput {
  /** Nama leg (mis. "Intercept→Aerodrome"). */
  name: string;
  distNm: string;
  gsKts: string;
}

export interface EscortPlanInput {
  legs: EscortLegInput[];
  /** Fuel usable awal tiap craft + burn rate (per jam) + reserve (unit sama). */
  targetFuel: { usable: string; burnPerH: string; reserve: string; unit: string };
  sruFuel: { usable: string; burnPerH: string; reserve: string; unit: string };
  /** Waktu intercept (menit) dari metode terpilih — ETA = refTime + intercept + escort. */
  interceptMin: number | null;
  refTime?: string;
}

export interface EscortPlanResult {
  ok: boolean;
  error?: string;
  escortDistNm: number | null;
  escortTimeMin: number | null;
  targetEtaText: string | null;
  sruEtaText: string | null;
  targetFuel: { used: number; remaining: number; margin: number | null; reserveFail: boolean } | null;
  sruFuel: { used: number; remaining: number; margin: number | null; reserveFail: boolean } | null;
  trace: TraceStep[];
}

function fuelCalc(
  usable: number | null,
  burn: number | null,
  reserve: number | null,
  hours: number | null,
): EscortPlanResult['targetFuel'] {
  if (usable === null || burn === null || hours === null) return null;
  const used = burn * hours;
  const remaining = usable - used;
  const margin = reserve === null ? null : remaining - reserve;
  return { used, remaining, margin, reserveFail: margin !== null ? margin < 0 : remaining < 0 };
}

/**
 * Escort plan — D_escort = Σ leg; Time = Σ(D/GS×60); ETA target & SRU TERPISAH
 * (panduan §9 "TAMPILKAN DUA ETA"); fuel per fase = burn × jam; margin vs reserve.
 */
export function computeEscortPlan(input: EscortPlanInput): EscortPlanResult {
  const trace: TraceStep[] = [];
  let dist = 0;
  let hours = 0;
  let valid = false;
  for (const leg of input.legs) {
    const dnum = num(leg.distNm);
    const gnum = num(leg.gsKts);
    if (dnum === null || gnum === null || gnum <= 0) continue;
    valid = true;
    dist += dnum;
    const h = dnum / gnum;
    hours += h;
    trace.push({ label: `Leg ${leg.name}`, expr: `${fmt(dnum)} NM / ${fmt(gnum)} kt = ${fmt4(h)} h = ${fmt(h * 60)} min`, provenance: 'aritmetika perencanaan §9' });
  }
  if (!valid) return { ok: false, error: 'Minimal satu leg dengan jarak & GS valid diperlukan.', escortDistNm: null, escortTimeMin: null, targetEtaText: null, sruEtaText: null, targetFuel: null, sruFuel: null, trace };
  const escortTimeMin = hours * 60;
  trace.push({ label: 'Escort total', expr: `D = ${fmt(dist)} NM · Time = ${fmt(escortTimeMin)} min`, provenance: 'aritmetika perencanaan §9' });

  const totalMin = (input.interceptMin ?? 0) + escortTimeMin;
  const targetEtaText = input.refTime ? addMinutes(input.refTime, totalMin) : null;
  const sruEtaText = input.refTime ? addMinutes(input.refTime, totalMin) : null;
  trace.push({ label: 'ETA destination', expr: `refTime + intercept (${fmt(input.interceptMin ?? 0)} min) + escort (${fmt(escortTimeMin)} min) — ETA target & SRU dihitung dari GS/rute masing-masing`, provenance: 'panduan §9 (dua ETA)' });

  const tHours = totalMin / 60;
  const tf = num(input.targetFuel.usable);
  const tb = num(input.targetFuel.burnPerH);
  const tr = num(input.targetFuel.reserve);
  const sf = num(input.sruFuel.usable);
  const sb = num(input.sruFuel.burnPerH);
  const sr = num(input.sruFuel.reserve);
  const targetFuel = fuelCalc(tf, tb, tr, tHours);
  const sruFuel = fuelCalc(sf, sb, sr, tHours);
  if (targetFuel) trace.push({ label: 'Fuel target', expr: `used = ${input.targetFuel.burnPerH || '?'}×${fmt4(tHours)} = ${fmt(targetFuel.used)} ${input.targetFuel.unit} · remaining = ${fmt(targetFuel.remaining)} · margin vs reserve = ${targetFuel.margin === null ? '—' : fmt(targetFuel.margin)}`, provenance: 'panduan §9' });
  if (sruFuel) trace.push({ label: 'Fuel SRU', expr: `used = ${input.sruFuel.burnPerH || '?'}×${fmt4(tHours)} = ${fmt(sruFuel.used)} ${input.sruFuel.unit} · remaining = ${fmt(sruFuel.remaining)} · margin vs reserve = ${sruFuel.margin === null ? '—' : fmt(sruFuel.margin)}`, provenance: 'panduan §9' });

  return { ok: true, escortDistNm: dist, escortTimeMin, targetEtaText, sruEtaText, targetFuel, sruFuel, trace };
}

/* ------------------------------------------------------------------ */
/* Builder plot UPS — vektor hasil → lembar UPS (panduan §15)         */
/* ------------------------------------------------------------------ */

export interface EscortPlotPoint {
  id: string;
  label: string;
  short?: string;
  desc: string;
  pos: LatLng;
  color: string;
  fill: string;
}

export interface EscortPlotSeg {
  key: string;
  name?: string;
  from: LatLng;
  to: LatLng;
  color: string;
  dash?: string;
  /** Lebar garis (px, konsisten konvensi UPSPlotter). */
  width?: number;
}

export type EscortMethod = 'head-on' | 'overtaking' | 'offset' | 'mttsi';

/** Bentuk hasil intercept umum (head-on ATAU overtaking) untuk builder plot. */
export interface EscortInterceptResultLike {
  ok: boolean;
  timeHours: number | null;
  timeMin: number | null;
  distTargetNm: number | null;
  distSruNm: number | null;
  closureKts: number | null;
  interceptPos: LatLng | null;
  etaText?: string | null;
}

export interface EscortPlotInput {
  method: EscortMethod;
  target: CraftInput;
  sru: CraftInput;
  headOn?: EscortInterceptResultLike;
  offset?: OffsetResult;
  /** MTTSI: posisi aerodrome origin (O) + posisi target saat emergency. */
  aeroOrigin?: LatLng;
  mttsi?: MttsiResult;
}

const C_TARGET = '#dc2626';
const C_SRU = '#2563eb';
const C_CONS = '#64748b';
const C_INTERCEPT = '#059669';
const C_WIND = '#f59e0b';
const C_TURN = '#7c3aed';

/**
 * Bangun titik & segmen vektor untuk lembar UPS dari hasil engine — geometri
 * prosedur mengikuti langkah grafis IAMSAR Section 19 (panduan §15: setiap
 * garis bantu tersimpan sebagai geometri berlabel, bukan gambar statis).
 */
export function buildEscortPlot(input: EscortPlotInput): { points: EscortPlotPoint[]; segs: EscortPlotSeg[] } {
  const points: EscortPlotPoint[] = [];
  const segs: EscortPlotSeg[] = [];
  const A = posOf(input.target);
  const B = posOf(input.sru);
  if (!A || !B) return { points, segs };
  points.push({ id: 'esc-a', label: `A — ${input.target.name} (distressed)`, short: 'A', desc: 'Posisi distressed aircraft pada waktu acuan simultan', pos: A, color: C_TARGET, fill: '#fee2e2' });
  points.push({ id: 'esc-b', label: `B — ${input.sru.name} (SRU)`, short: 'B', desc: 'Posisi SRU pada waktu acuan simultan (ready/launch)', pos: B, color: C_SRU, fill: '#dbeafe' });

  const trackT = num(input.target.trackDegT);
  const ho = input.headOn;

  if (input.method === 'head-on' && ho?.ok && ho.interceptPos && trackT !== null) {
    const P = ho.interceptPos;
    points.push({ id: 'esc-p', label: `P — Intercept (${ho.etaText ?? fmt(ho.timeMin ?? 0) + ' min'})`, short: 'P', desc: `Titik pertemuan: closure ${fmt(ho.closureKts ?? 0)} kt · t = ${fmt(ho.timeMin ?? 0)} min · target ${fmt(ho.distTargetNm ?? 0)} NM · SRU ${fmt(ho.distSruNm ?? 0)} NM`, pos: P, color: C_INTERCEPT, fill: '#d1fae5' });
    segs.push({ key: 'esc-track-a', name: `Track target ${fmt(trackT)}°T`, from: A, to: P, color: C_TARGET, dash: '14 8', width: 4 });
    const trackS = num(input.sru.trackDegT);
    if (trackS !== null) segs.push({ key: 'esc-track-b', name: `Track SRU ${fmt(trackS)}°T`, from: B, to: P, color: C_SRU, dash: '10 8', width: 4 });
  }

  if (input.method === 'overtaking' && ho?.ok && ho.interceptPos && trackT !== null) {
    const P = ho.interceptPos;
    points.push({ id: 'esc-f', label: `F — Intercept (overtaking)`, short: 'F', desc: `F = XY ∩ course line: t = ${fmt(ho.timeMin ?? 0)} min · target ${fmt(ho.distTargetNm ?? 0)} NM · SRU ${fmt(ho.distSruNm ?? 0)} NM`, pos: P, color: C_INTERCEPT, fill: '#d1fae5' });
    segs.push({ key: 'esc-track-a', name: 'Course made good', from: A, to: P, color: C_TARGET, dash: '14 8', width: 4 });
    segs.push({ key: 'esc-track-b', name: 'SRU sama track', from: B, to: P, color: C_SRU, dash: '10 8', width: 4 });
  }

  if (input.method === 'offset' && input.offset) {
    const o = input.offset.construction;
    if (o.X) points.push({ id: 'esc-x', label: 'X — ujung 1 jam target', short: 'X', desc: 'Jarak yang ditempuh target dalam interval konstruksi sepanjang track (hlm. 19-4/19-5)', pos: o.X, color: C_CONS, fill: '#f1f5f9' });
    if (o.W) points.push({ id: 'esc-w', label: 'W — busur SRU ∩ XY', short: 'W', desc: 'Busur pusat B radius jarak SRU pada interval sama ∩ garis XY (paralel AB)', pos: o.W, color: C_CONS, fill: '#f1f5f9' });
    if (o.C) points.push({ id: 'esc-c', label: `C — DR target (+lead)`, short: 'C', desc: 'DR target setelah lead 10 menit (akomodasi galat navigasi, hlm. 19-5)', pos: o.C, color: C_CONS, fill: '#f1f5f9' });
    if (o.D && input.offset.methodLabel.startsWith('method 2')) points.push({ id: 'esc-d', label: 'D — DR target (+1 jam)', short: 'D', desc: 'DR target 1 jam setelah C — LCB kedua melalui D paralel BC', pos: o.D, color: C_CONS, fill: '#f1f5f9' });
    if (o.F) points.push({ id: 'esc-f', label: 'F — ujung vektor angin', short: 'F', desc: 'B + vektor angin TO (downwind) sepanjang 1 jam — BUKAN arah FROM', pos: o.F, color: C_WIND, fill: '#fef3c7' });
    if (o.G) points.push({ id: 'esc-g', label: 'G — TAS arc ∩ LCB2', short: 'G', desc: 'Busur pusat F radius TAS ∩ LCB kedua → course/GS intercept (hlm. 19-6/19-7)', pos: o.G, color: C_INTERCEPT, fill: '#d1fae5' });
    const Pi = o.interceptPos;
    if (Pi) {
      points.push({ id: 'esc-p', label: `P — Intercept (${o.timeMin ? fmt(o.timeMin) + ' min' : 'grafis'})`, short: 'P', desc: `Titik intercept ${input.offset.methodLabel}: course ${o.interceptCourseDeg ? fmt3(o.interceptCourseDeg) + '°T' : '—'}`, pos: Pi, color: C_INTERCEPT, fill: '#d1fae5' });
      if (trackT !== null) segs.push({ key: 'esc-track-a', name: 'Track target (diproyeksikan)', from: A, to: Pi, color: C_TARGET, dash: '14 8', width: 4 });
      segs.push({ key: 'esc-course-b', name: `Course SRU ${o.interceptCourseDeg ? fmt3(o.interceptCourseDeg) + '°T' : ''}`, from: B, to: Pi, color: C_SRU, width: 5 });
    }
    if (o.F && o.G) segs.push({ key: 'esc-wind-bf', name: `Vektor angin TO`, from: B, to: o.F, color: C_WIND, dash: '3 5', width: 4 });
    if (o.C && o.D) segs.push({ key: 'esc-lcb2', name: 'LCB2 (sejajar BC melalui D)', from: o.C, to: o.D, color: C_CONS, dash: '6 6', width: 3 });
    if (o.X && o.W) segs.push({ key: 'esc-xy', name: 'XY (paralel AB melalui X)', from: o.X, to: o.W, color: C_CONS, dash: '6 6', width: 3 });
  }

  if (input.method === 'mttsi' && input.mttsi?.ok && input.aeroOrigin && input.mttsi.ta1Min !== null) {
    const O = input.aeroOrigin;
    const inv = upsInverse(O, A);
    const brg = inv.bearingDeg;
    points.push({ id: 'esc-o', label: 'O — Aerodrome (origin)', short: 'O', desc: 'Aerodrome yang sama: SRU berangkat & kembali; tujuan distressed aircraft (syarat 2, hlm. 19-8)', pos: O, color: C_SRU, fill: '#dbeafe' });
    const d0 = input.mttsi.d0Nm;
    const turn = input.mttsi.turn;
    if (d0 !== null && d0 <= inv.distanceNm) {
      const TLaunch = upsDirect(O, brg, d0);
      points.push({ id: 'esc-t0', label: 'Target saat SRU launch', short: 'T0', desc: `D0 = ${fmt3(d0)} NM dari aerodrome (D − T1×Vb/60)`, pos: TLaunch, color: C_TARGET, fill: '#fee2e2' });
    }
    if (turn && turn.sruOutDistNm !== null) {
      const T = upsDirect(O, brg, turn.sruOutDistNm);
      points.push({ id: 'esc-turn', label: `T — Turn-around SRU (${fmt3(turn.sruOutDistNm)} NM)`, short: 'T', desc: `SRU berbalik ${fmt(input.mttsi.ta1Min)} menit setelah launch (Ta1, hlm. 19-10)`, pos: T, color: C_TURN, fill: '#ede9fe' });
      if (turn.targetDistFromAeroNm !== null && turn.targetDistFromAeroNm <= inv.distanceNm) {
        const Tt = upsDirect(O, brg, turn.targetDistFromAeroNm);
        points.push({ id: 'esc-tturn', label: 'Target saat SRU turn', short: 'Tt', desc: `Target ${fmt3(turn.targetDistFromAeroNm)} NM dari aerodrome pada saat yang sama — gap ${fmt3(turn.gapAtTurnNm ?? 0)} NM`, pos: Tt, color: C_TARGET, fill: '#fee2e2' });
        segs.push({ key: 'esc-gap', name: `Gap ${fmt3(turn.gapAtTurnNm ?? 0)} NM`, from: T, to: Tt, color: C_TURN, dash: '4 4', width: 3 });
      }
      if (input.mttsi.catchUp && input.mttsi.catchUp.meetDistFromAeroNm <= inv.distanceNm) {
        const M = upsDirect(O, brg, input.mttsi.catchUp.meetDistFromAeroNm);
        points.push({ id: 'esc-meet', label: 'M — titik menyusul (derived)', short: 'M', desc: `Kinematika tambahan (BUKAN persamaan IAMSAR): catch-up ${fmt3(input.mttsi.catchUp.timeMin)} min`, pos: M, color: C_TURN, fill: '#ede9fe' });
      }
      segs.push({ key: 'esc-sru-out', name: 'SRU outbound (Va1)', from: O, to: T, color: C_SRU, width: 5 });
      segs.push({ key: 'esc-sru-in', name: 'SRU turn back menuju O', from: T, to: O, color: C_TURN, dash: '10 6', width: 4 });
    }
    segs.push({ key: 'esc-track-a', name: 'Track target menuju aerodrome', from: A, to: O, color: C_TARGET, dash: '14 8', width: 4 });
  }

  return { points, segs };
}

/* fmt helpers */
function fmt(n: number): string { return Number.isFinite(n) ? String(Math.round(n * 10) / 10) : '—'; }
function fmt3(n: number): string { return Number.isFinite(n) ? String(Math.round(n * 1000) / 1000) : '—'; }
function fmt4(n: number): string { return Number.isFinite(n) ? String(Math.round(n * 10000) / 10000) : '—'; }
function fmt6(n: number): string { return Number.isFinite(n) ? String(Math.round(n * 1e6) / 1e6) : '—'; }
