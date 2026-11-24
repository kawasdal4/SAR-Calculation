/**
 * INTERVAL ASW (K-19) — util deterministik untuk baris angin permukaan.
 *
 * Soal sering hanya mencantumkan jam observasi + arah + kecepatan (tanpa
 * kolom "time interval from/to"). Engine ASW membutuhkan jam interval untuk
 * menghitung kontribusi = kecepatan × jam. Fungsi ini mengisi interval dari
 * urutan jam observasi (rollover tengah malam dihitung), sehingga worksheet
 * ASW tetap menghitung walau model hanya mengirim time/dir/spd.
 *
 * MURNI — tanpa React/state; dipakai bridge AI dan rencana kasus deterministik.
 */

export interface AswIntervalRow {
  intFrom: string;
  intTo: string;
  hours: number;
}

/** "18 November 2026 00.00 WIB" → menit sejak tengah malam. */
export function aswMinutesOfDay(raw: string): number | null {
  const m = raw.match(/(\d{1,2})[.:](\d{2})/);
  if (!m) return null;
  const h = parseInt(m[1], 10);
  const min = parseInt(m[2], 10);
  if (!Number.isFinite(h) || !Number.isFinite(min)) return null;
  return h * 60 + min;
}

function hhmm(minutes: number): string {
  const m = ((minutes % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}${String(m % 60).padStart(2, '0')}`;
}

/**
 * Interval per baris: dari jam observasi baris itu ke jam observasi berikutnya
 * (rollover tengah malam dihitung). Baris terakhir memakai rentang terakhir
 * yang teramati (default 6 jam bila hanya satu baris).
 */
export function buildAswIntervals(
  rows: Array<{ obsTime: string }>,
): AswIntervalRow[] {
  const times = rows.map((r) => aswMinutesOfDay(r.obsTime));
  if (times.some((t) => t === null)) return [];
  const out: AswIntervalRow[] = [];
  for (let i = 0; i < times.length; i += 1) {
    const from = times[i]!;
    let to: number;
    if (i < times.length - 1) {
      const next = times[i + 1]!;
      to = next <= from ? next + 1440 : next;
    } else {
      const prev = i > 0 ? times[i - 1]! : null;
      const lastSpan = prev !== null ? from - prev : 6 * 60;
      to = from + (lastSpan > 0 ? lastSpan : 6 * 60);
    }
    out.push({ intFrom: hhmm(from), intTo: hhmm(to), hours: (to - from) / 60 });
  }
  return out;
}

/**
 * Vektor ASW dari baris angin permukaan (arah DARI; kontribusi = jam × kts).
 * Dipakai untuk mengisi WC K-26 (Figure N-1) dan prediksi tampilan.
 */
export function computeAswFromRows(
  rows: Array<{ obsTime: string; windDirFrom: number; windSpeedKts: number }>,
): { dirDegT: number; speedKts: number; totalHours: number } | null {
  const intervals = buildAswIntervals(rows);
  if (intervals.length !== rows.length || rows.length === 0) return null;
  let east = 0;
  let north = 0;
  let totalHours = 0;
  for (let i = 0; i < rows.length; i += 1) {
    const hours = intervals[i]!.hours;
    totalHours += hours;
    const mag = rows[i]!.windSpeedKts * hours;
    const rad = (rows[i]!.windDirFrom * Math.PI) / 180;
    // arah FROM dipakai apa adanya (konvensi engine aswK19: vektor {dir, mag}).
    east += mag * Math.sin(rad);
    north += mag * Math.cos(rad);
  }
  if (!(totalHours > 0)) return null;
  let dir = (Math.atan2(east, north) * 180) / Math.PI;
  if (dir < 0) dir += 360;
  return { dirDegT: dir, speedKts: Math.sqrt(east * east + north * north) / totalHours, totalHours };
}
