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
  return parseObsMinutes(raw);
}

/** Nama bulan penuh Inggris — worksheet IAMSAR berbahasa Inggris, label
 *  "Time of observation" mengikuti contoh profil AusSAR ("18 November"). */
const MONTH_NAMES_EN = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
] as const;

/** Alias nama bulan ID/EN/singkatan → nomor bulan (1–12). */
const MONTH_ALIAS: Record<string, number> = {
  jan: 1, januari: 1, january: 1,
  feb: 2, februari: 2, february: 2,
  mar: 3, maret: 3, march: 3,
  apr: 4, april: 4,
  mei: 5, may: 5,
  jun: 6, juni: 6, june: 6,
  jul: 7, juli: 7, july: 7,
  agu: 8, agt: 8, agustus: 8, aug: 8, august: 8,
  sep: 9, september: 9,
  okt: 10, oktober: 10, oct: 10, october: 10,
  nov: 11, november: 11,
  des: 12, desember: 12, dec: 12, december: 12,
};

/** Nama hari (ID/EN) — dibuang saat mencari jam agar tidak mengganggu. */
const WEEKDAY_RE = /(senin|selasa|rabu|kamis|jum'?at|sabtu|ahad|minggu|monday|tuesday|wednesday|thursday|friday|saturday|sunday)/gi;

/** Cari nomor bulan dari token nama (nama penuh atau awalan 3 huruf). */
function monthFromToken(token: string): number | null {
  const t = token.toLowerCase().replace(/\./g, '');
  if (MONTH_ALIAS[t] !== undefined) return MONTH_ALIAS[t]!;
  return MONTH_ALIAS[t.slice(0, 3)] ?? null;
}

/** Buang bagian tanggal (ISO, nama-bulan, numerik dd/mm) dari teks waktu. */
function stripDateParts(text: string): string {
  let t = text.replace(WEEKDAY_RE, ' ');
  // ISO "2026-11-18" / ISO-time "2026-11-18T00:00:00Z"
  t = t.replace(/\d{4}-\d{1,2}-\d{1,2}(?:[T\s]\d{1,2}:\d{2}(?::\d{2})?Z?)?/gi, ' ');
  // Nama bulan: "18 November 2026", "17 Nov", "18 November 2026, pukul 01.00"
  t = t.replace(/(\d{1,2})\s+([A-Za-z]{3,10})\.?(?:\s*,?\s*(\d{2,4}))?(?=[\s,.;:)]|$)/g, (m, _d, name, _y) => {
    return monthFromToken(String(name)) !== null ? ' ' : m;
  });
  // Numerik dd/mm(/yy) — ambigu (dd/mm vs mm/dd) tidak ditebak, cukup
  // dibuang agar jam di belakangnya tetap terbaca.
  t = t.replace(/\b\d{1,2}\/\d{1,2}(?:\/\d{2,4})?\b/g, ' ');
  // Tahun tersisa ("2026") — jangan sampai terbaca sebagai HHMM.
  t = t.replace(/\b(19|20)\d{2}\b/g, ' ');
  return t;
}

/** Menit sejak tengah malam dari teks waktu apa pun; null bila tidak sah.
 *  Mengenali: "00.00", "06:00", "0700", "0700 Z", "7 WIB", "1800 UTC",
 *  "18 November 2026 00.00 WIB", "2026-11-18T00:00:00Z". */
function parseObsMinutes(raw: string): number | null {
  const text = raw?.trim();
  if (!text) return null;
  const remainder = stripDateParts(text);
  // 1) Jam dengan pemisah ("00.00", "06:00") — prioritas pertama.
  const sep = remainder.match(/(\d{1,2})\s*[.:]\s*(\d{2})/);
  if (sep) {
    const h = parseInt(sep[1]!, 10);
    const m = parseInt(sep[2]!, 10);
    if (h <= 47 && m < 60) return h * 60 + m;
  }
  // 2) Jam + penanda zona ("0700 Z", "07 UTC", "7 WIB").
  const zoned = remainder.match(/(\d{1,2})\s*(?:Z|UTC|GMT|WIB|WITA|WIT)\b/i);
  if (zoned) {
    const h = parseInt(zoned[1]!, 10);
    if (h <= 47) return h * 60;
  }
  // 3) HHMM padat ("0700", "1800").
  const compact = remainder.match(/\b(\d{3,4})\b/);
  if (compact) {
    const digits = compact[1]!;
    const h = parseInt(digits.slice(0, -2), 10);
    const m = parseInt(digits.slice(-2), 10);
    if (h <= 47 && m < 60) return h * 60 + m;
  }
  return null;
}

/** Label tanggal pengamatan ("18 November") dari teks waktu apa pun; null
 *  bila tanggal tidak terdeteksi (bulatkan ke HHMM oleh pemanggil). */
export function aswObsDateLabel(raw: string): string | null {
  const text = raw?.trim();
  if (!text) return null;
  // ISO "2026-11-18" (bulan-jari-hari eksplisit — tidak ambigu).
  const iso = text.match(/\b(\d{4})-(\d{1,2})-(\d{1,2})\b/);
  if (iso) {
    const month = parseInt(iso[2]!, 10);
    const day = parseInt(iso[3]!, 10);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return `${day} ${MONTH_NAMES_EN[month - 1]}`;
    }
  }
  // Nama bulan: "18 November 2026", "17 Nov", "18 November, pukul 01.00".
  const named = text.match(/(\d{1,2})\s+([A-Za-z]{3,10})\.?/);
  if (named) {
    const month = monthFromToken(named[2]!);
    const day = parseInt(named[1]!, 10);
    if (month !== null && day >= 1 && day <= 31) {
      return `${day} ${MONTH_NAMES_EN[month - 1]}`;
    }
  }
  return null;
}

/** Menit → "HHMM" (rollover tengah malam dibungkus; 24.00 → "0000"). */
export function aswHhmm(minutes: number): string {
  const m = ((Math.round(minutes) % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}${String(m % 60).padStart(2, '0')}`;
}

/** Tampilan "Time of observation": label tanggal bila ada ("18 November"),
 *  selain itu HHMM jam observasi ("0700"); null bila teks tidak sah —
 *  pemanggil membiarkan teks asli (aturan: jangan mengarang). */
export function aswObsDisplay(raw: string): string | null {
  return aswObsDateLabel(raw) ?? (() => {
    const minutes = parseObsMinutes(raw);
    return minutes === null ? null : aswHhmm(minutes);
  })();
}

/** Normalisasi teks ujung interval ("06.00", "0600", "6", "24") → "HHMM"
 *  (aturan template: kolom interval memakai jam 4 digit, contoh 0000 – 0600).
 *  Angka 1–2 digit tanpa pemisah dibaca sebagai jam ("6" → "0600"); null
 *  bila tidak sah (pemanggil membiarkan teks asli). */
export function aswNormalizeClockText(raw: string): string | null {
  const text = raw?.trim();
  if (!text) return null;
  if (/^\d{1,2}$/.test(text)) {
    const h = parseInt(text, 10);
    if (h <= 47) return aswHhmm(h * 60);
    return null;
  }
  const minutes = parseObsMinutes(text);
  return minutes === null ? null : aswHhmm(minutes);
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
    out.push({ intFrom: aswHhmm(from), intTo: aswHhmm(to), hours: (to - from) / 60 });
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
