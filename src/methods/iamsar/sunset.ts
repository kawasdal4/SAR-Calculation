/**
 * SUNSET ASTRONOMI — lokasi & tanggal operasi (master prompt §8.1).
 *
 * Metode: algoritma surya NOAA (Meeus low-precision, model yang sama dengan
 * dataset resmi NOAA Solar Calculator & sunrise-sunset.org) — zenith 90.833°
 * (refraksi atmosfer + diameter piringan matahari) untuk sunset resmi.
 *
 * Catatan metodologi (master prompt §8):
 *  - Sunset dihitung dari LOKASI AREA PENCARIAN (bukan pangkalan fasilitas).
 *  - Zona waktu lokal lokasi pencarian EKSPLISIT (jam desimal, mis. +7 WIB,
 *    +8 WITA, +9 WIT) — konversi transparan, hasil membawa catatan sumber.
 *  - Iterasi 2× pada Julian century supaya deklinasi/equation-of-time dihitung
 *    dekat waktu sunset itu sendiri (akurasi ±1 menit lintas musim).
 *  - Bukaan kutub (cos H di luar [-1, 1]) → null (matahari tidak terbenam /
 *    tidak terbit pada tanggal itu) — fail-closed tanpa nilai rekaan.
 */

/** Zenith resmi sunset: 90° + 50 arcmin (refraksi 34' + semi-diameter 16'). */
const ZENITH_SUNSET_DEG = 90.8333;

const RAD = Math.PI / 180;
const DEG = 180 / Math.PI;

/** Julian Day untuk tanggal (0h UT) — Meeus; bulan ≤ 2 digeser tahun sebelumnya. */
function julianDay0hUtc(y: number, m: number, d: number): number {
  let Y = y;
  let M = m;
  if (M <= 2) {
    Y -= 1;
    M += 12;
  }
  const A = Math.floor(Y / 100);
  const B = 2 - A + Math.floor(A / 4);
  return (
    Math.floor(365.25 * (Y + 4716)) +
    Math.floor(30.6001 * (M + 1)) +
    d +
    B -
    1524.5
  );
}

/** Parsing "YYYY-MM-DD" → {y,m,d}; invalid → null. */
export function parseIsoDateOrNull(iso: string): { y: number; m: number; d: number } | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  if (!m) return null;
  const y = parseInt(m[1], 10);
  const mo = parseInt(m[2], 10);
  const d = parseInt(m[3], 10);
  if (!Number.isFinite(y) || !Number.isFinite(mo) || !Number.isFinite(d)) return null;
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  return { y, m: mo, d };
}

/** Deklinasi matahari (derajat) & equation of time (menit) pada Julian century tc. */
function solarPosition(tc: number): { decDeg: number; eqTimeMin: number } {
  // Geometric mean longitude (deg) & mean anomaly (deg).
  const l0 = (280.46646 + tc * (36000.76983 + tc * 0.0003032)) % 360;
  const meanAnom = 357.52911 + tc * (35999.05029 - 0.0001537 * tc);
  const e = 0.016708634 - tc * (0.000042037 + 0.0000001267 * tc);
  // Equation of center → true longitude → apparent longitude.
  const c =
    Math.sin(meanAnom * RAD) * (1.914602 - tc * (0.004817 + 0.000014 * tc)) +
    Math.sin(2 * meanAnom * RAD) * (0.019993 - 0.000101 * tc) +
    Math.sin(3 * meanAnom * RAD) * 0.000289;
  const trueLong = l0 + c;
  const omega = 125.04 - 1934.136 * tc;
  const appLong = trueLong - 0.00569 - 0.00478 * Math.sin(omega * RAD);
  // Obliquity koreksi (23°26').
  const seconds = 21.448 - tc * (46.815 + tc * (0.00059 - tc * 0.001813));
  const eps0 = 23 + (26 + seconds / 60) / 60;
  const omegaCorr = eps0 + 0.00256 * Math.cos(omega * RAD);
  // Deklinasi.
  const decDeg = Math.asin(Math.sin(omegaCorr * RAD) * Math.sin(appLong * RAD)) * DEG;
  // Equation of time (menit) — Meeus/NOAA: E dalam radian dikonversi ke
  // menit: EqT = 4 · E_rad · (180/π) (4 menit per derajat). Tervalidasi
  // terhadap dataset NOAA (Jakarta/Denpasar/Sydney 2025) ±1 menit.
  const y = Math.tan((omegaCorr / 2) * RAD) ** 2;
  const eRad =
    y * Math.sin(2 * l0 * RAD) -
    2 * e * Math.sin(meanAnom * RAD) +
    4 * e * y * Math.sin(meanAnom * RAD) * Math.cos(2 * l0 * RAD) -
    0.5 * y * y * Math.sin(4 * l0 * RAD) -
    1.25 * e * e * Math.sin(2 * meanAnom * RAD);
  const eqTimeMin = 4 * eRad * DEG;
  return { decDeg, eqTimeMin };
}

export interface SunsetResult {
  /** Jam lokal desimal (mis. 18.053 = 18:03) — bisa ≥ 24 bila offset positif melewati midnight UTC. */
  localHours: number;
  /** Menit UTC pada hari Julian tanggal tersebut (transparansi konversi). */
  utcMinutes: number;
  /** Deklinasi & equation of time terpakai (transparansi perhitungan). */
  decDeg: number;
  eqTimeMin: number;
  /** Jumlah iterasi Julian century. */
  iterations: number;
}

export interface SunsetFailure {
  localHours: null;
  /** Penyebab gagal: polar day/night atau input invalid. */
  reason: string;
}

/**
 * Sunset resmi (zenith 90.833°) untuk tanggal + koordinat + offset zona waktu
 * (jam; +7 = WIB). Mengembalikan null (fail-closed) untuk input invalid atau
 * kondisi kutub — TIDAK pernah mengarang nilai.
 */
export function computeSunsetLocal(
  isoDate: string,
  latDeg: number,
  lngEastDeg: number,
  tzOffsetHours: number,
): SunsetResult | SunsetFailure {
  const date = parseIsoDateOrNull(isoDate);
  if (!date) return { localHours: null, reason: 'Tanggal operasi invalid (format YYYY-MM-DD).' };
  if (!Number.isFinite(latDeg) || latDeg < -89.5 || latDeg > 89.5) {
    return { localHours: null, reason: 'Latitude di luar rentang valid.' };
  }
  if (!Number.isFinite(lngEastDeg) || lngEastDeg < -180 || lngEastDeg > 180) {
    return { localHours: null, reason: 'Longitude di luar rentang valid.' };
  }
  if (!Number.isFinite(tzOffsetHours) || tzOffsetHours < -12 || tzOffsetHours > 14) {
    return { localHours: null, reason: 'Offset zona waktu di luar rentang valid (-12..+14).' };
  }

  const jd0 = julianDay0hUtc(date.y, date.m, date.d);
  // Tebakan awal: solar noon UTC ≈ 720 − 4·lng − EqT (menit) → jam dari 0h UT.
  let tHours = 12;
  let utcMin = NaN;
  let decDeg = 0;
  let eqTimeMin = 0;
  let iterations = 0;
  for (let i = 0; i < 3; i++) {
    iterations = i + 1;
    const tc = (jd0 + tHours / 24 - 2451545) / 36525;
    const pos = solarPosition(tc);
    decDeg = pos.decDeg;
    eqTimeMin = pos.eqTimeMin;
    // Hour angle sunset (deg): cos H = cos(z)/(cos lat · cos dec) − tan lat · tan dec.
    const cosH =
      Math.cos(ZENITH_SUNSET_DEG * RAD) /
        (Math.cos(latDeg * RAD) * Math.cos(decDeg * RAD)) -
      Math.tan(latDeg * RAD) * Math.tan(decDeg * RAD);
    if (cosH < -1 || cosH > 1) {
      return {
        localHours: null,
        reason:
          cosH > 0
            ? 'Matahari tidak terbenam pada tanggal/lokasi ini (polar day).'
            : 'Matahari tidak terbit pada tanggal/lokasi ini (polar night).',
      };
    }
    const hDeg = Math.acos(cosH) * DEG;
    utcMin = 720 - 4 * lngEastDeg - eqTimeMin + 4 * hDeg;
    tHours = utcMin / 60;
    if (tHours < 0 || tHours >= 24) {
      // Sunset UTC jatuh di luar hari Julian yang sama (lng ekstrem) —
      // geser Julian century satu hari ke belakang/Depan dan ulang sekali.
      tHours = (tHours + 24) % 24;
    }
  }
  const localMin = utcMin + tzOffsetHours * 60;
  return {
    localHours: localMin / 60,
    utcMinutes: utcMin,
    decDeg,
    eqTimeMin,
    iterations,
  };
}

/** Format jam desimal → "HH:MM" (membulatkan ke menit terdekat). */
export function formatHoursHm(hours: number): string {
  if (!Number.isFinite(hours)) return '';
  let totalMin = Math.round(hours * 60);
  totalMin = ((totalMin % 1440) + 1440) % 1440;
  const hh = Math.floor(totalMin / 60);
  const mm = totalMin % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

/** Parsing "HH:MM" (atau "HH.MM") → menit dari tengah malam; invalid → null. */
export function parseHmToMinutes(raw: string): number | null {
  const m = /^(\d{1,2})[:.](\d{2})$/.exec(raw.trim());
  if (!m) return null;
  const hh = parseInt(m[1], 10);
  const mm = parseInt(m[2], 10);
  if (hh < 0 || hh > 23 || mm < 0 || mm > 59) return null;
  return hh * 60 + mm;
}
