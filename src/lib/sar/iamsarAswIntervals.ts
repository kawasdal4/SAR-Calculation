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

import { buildAswObservationsFromCase, toBasarnasTimeFormat } from './aswTime';

export interface AswIntervalRow {
  intFrom: string;
  intTo: string;
  hours: number;
}

/** "18 November 2026 00.00 WIB" → menit sejak tengah malam. */
export function aswMinutesOfDay(raw: string): number | null {
  return parseObsMinutes(raw);
}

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

/** Menit → "HHMM" (rollover tengah malam dibungkus; 24.00 → "0000"). */
export function aswHhmm(minutes: number): string {
  const m = ((Math.round(minutes) % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}${String(m % 60).padStart(2, '0')}`;
}

/** Tampilan "Time of observation": JAM observasi HHMM ("0000", "0600") —
 *  contoh pengisian profil AusSAR (kolom ini BUKAN tanggal; tanggal kasus
 *  ada di header worksheet). null bila teks tidak memuat jam yang sah —
 *  pemanggil membiarkan teks asli (aturan: jangan mengarang). */
export function aswObsDisplay(raw: string): string | null {
  const minutes = parseObsMinutes(raw);
  return minutes === null ? null : aswHhmm(minutes);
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

// ── Baris worksheet gaya profil AusSAR: potongan jendela distress→datum ────
// Contoh pengisian AusSAR (AusSAR Manual §4.7.59): rata-rata angin dihitung
// per periode sinkoptik "or part thereof" — rentang distress→datum dipotong
// per jendela observasi (6 jam: 00/06/12/18; 3 jam), baris PERTAMA mulai
// tepat di jam distress dan baris TERAKHIR berakhir tepat di jam datum
// (ujungnya parsial), sehingga Σ jam (D) = durasi distress→datum persis.

/** Nama bulan Indonesia — menyusun teks waktu yang bisa diparse aswTime. */
const IDN_MONTHS = [
  'januari', 'februari', 'maret', 'april', 'mei', 'juni',
  'juli', 'agustus', 'september', 'oktober', 'november', 'desember',
] as const;

/** Komponen tanggal-jam soal → "18 November 2026 14.30" (parseable aswTime). */
export function composeAswTimeText(d: {
  day: number;
  month: number;
  year: number;
  hour: number;
  minute: number;
}): string {
  const hh = String(d.hour).padStart(2, '0');
  const mm = String(d.minute).padStart(2, '0');
  const monthName = IDN_MONTHS[d.month - 1]!;
  const cap = monthName.charAt(0).toUpperCase() + monthName.slice(1);
  return `${d.day} ${cap} ${d.year} ${hh}.${mm}`;
}

/**
 * Komponen tanggal-jam soal → FORMAT TANGGAL-WAKTU BASARNAS "MMDD.HHMM Z"
 * (permintaan operator: semua tanggal-waktu di profil IAMSAR memakai format
 * Basarnas — DTG kanonik aplikasi, bulan-tanggal + jam UTC + sufiks Z).
 * Contoh: {day:18, month:11, hour:14, minute:30} → "1118.1430 Z".
 * Dikenali parser jendela ASW (parseSarTimeToHours cabang Basarnas pertama)
 * sehingga bisa langsung dipakai generator jendela.
 */
export function composeBasarnasDtgText(d: {
  day: number;
  month: number;
  hour: number;
  minute: number;
}): string {
  const p2 = (n: number) => String(n).padStart(2, '0');
  return `${p2(d.month)}${p2(d.day)}.${p2(d.hour)}${p2(d.minute)} Z`;
}

/**
 * Teks tanggal-waktu apa pun → FORMAT BASARNAS "MMDD.HHMM Z" (UTC), atau
 * null bila tidak bisa diparse. Konversi memakai parser TW/DTG yang SAMA
 * dengan tab Penghitungan Dasar (describeBasarnasUtcConversion → dtg.mjs):
 * DTG huruf zona eksplisit (G/H/I/Z) dan narasi WIB/WITA/WIT/UTC± digeser
 * ke UTC; tanpa zona dianggap sudah UTC (perilaku lama — digit tetap).
 * Idempoten: "1118.1430 Z" → "1118.1430" (kembali tanpa merusak nilai).
 */
export function toBasarnasDtgZ(input: string): string | null {
  const v = toBasarnasTimeFormat(input);
  return v ? `${v} Z` : null;
}

/**
 * DTG Basarnas "MMDD.HHMM Z" + durasi jam → DTG Basarnas baru (kandidat
 * Datum time kartu pilihan kolom chat — distress + drift interval).
 * Tahun diambil TAHUN SAAT INI (DTG Basarnas tanpa tahun); rollover hari
 * dihitung kalender UTC sungguhan (lintas bulan aman). Null bila teks
 * tidak bisa diparse atau durasi negatif/tidak valid.
 */
export function addBasarnasDtgHours(dtg: string, hours: number): string | null {
  const parsed = /^(\d{2})(\d{2})[.\s]?(\d{2})(\d{2})$/.exec(dtg.trim().replace(/\s*Z$/i, ''));
  if (!parsed || !Number.isFinite(hours) || hours < 0) return null;
  const month = parseInt(parsed[1]!, 10);
  const day = parseInt(parsed[2]!, 10);
  const hh = parseInt(parsed[3]!, 10);
  const mm = parseInt(parsed[4]!, 10);
  if (month < 1 || month > 12 || day < 1 || day > 31 || hh > 23 || mm > 59) return null;
  const base = new Date(Date.UTC(new Date().getUTCFullYear(), month - 1, day, hh, mm));
  if (Number.isNaN(base.getTime())) return null;
  const shifted = new Date(base.getTime() + hours * 3_600_000);
  const p2 = (n: number) => String(n).padStart(2, '0');
  return `${p2(shifted.getUTCMonth() + 1)}${p2(shifted.getUTCDate())}.${p2(shifted.getUTCHours())}${p2(shifted.getUTCMinutes())} Z`;
}

/** Mode jendela observasi dari kadenza deret angin: jarak antar-observasi
 *  ≈3 jam → '3h' (delapan jendela 3 jam), selain itu '6h' (jendela sinkoptik
 *  00/06/12/18). Default '6h' bila kadenza tidak bisa ditentukan. */
export function detectAswWindowMode(
  surface: ReadonlyArray<{ obsTime: string }>,
): '6h' | '3h' {
  const mins = surface
    .map((r) => aswMinutesOfDay(r.obsTime))
    .filter((v): v is number => v !== null);
  if (mins.length < 2) return '6h';
  const gaps: number[] = [];
  for (let i = 1; i < mins.length; i += 1) {
    const g = (mins[i]! - mins[i - 1]! + 1440) % 1440;
    if (g > 0) gaps.push(g);
  }
  if (gaps.length === 0) return '6h';
  gaps.sort((a, b) => a - b);
  return gaps[Math.floor(gaps.length / 2)]! <= 4 * 60 ? '3h' : '6h';
}

export interface AswWorksheetRow {
  /** Nomor baris worksheet (1-based, maksimal 8 baris tercetak K-19). */
  r: number;
  /** Time of observation — jam observasi standar jendela (HHMM). */
  timeObs: string;
  /** Time interval from (HHMM) — ujung pertama bisa parsial di distress. */
  intFrom: string;
  /** Time interval to (HHMM) — ujung terakhir bisa parsial di datum. */
  intTo: string;
  /** Number of hours (A) — durasi interval jendela ini. */
  hours: number;
  /** Wind direction (B, °T FROM) — null bila tak ada angin soal yang cocok. */
  windDirFrom: number | null;
  /** Wind speed (C, kts) — null bila tak ada angin soal yang cocok. */
  windSpeedKts: number | null;
  /** true bila baris dapat angin dari deret soal. */
  matched: boolean;
}

/** Parse the AI/case source observations retained separately from the
 * distress-to-datum worksheet rows. Keeping source dates here prevents
 * repeated 0000/0600 observations on different days from collapsing into one
 * worksheet clock label. */
export function parseAswSourceWindData(raw: string): Array<{ obsTime: string; windDirFrom: number; windSpeedKts: number }> {
  if (!raw.trim()) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.flatMap((item) => {
      if (!item || typeof item !== 'object') return [];
      const row = item as Record<string, unknown>;
      const obsTime = typeof row.obsTime === 'string' ? row.obsTime.trim() : '';
      const windDirFrom = Number(row.windDirFrom);
      const windSpeedKts = Number(row.windSpeedKts);
      if (!obsTime || !Number.isFinite(windDirFrom) || windDirFrom < 0 || windDirFrom > 360
        || !Number.isFinite(windSpeedKts) || windSpeedKts < 0) return [];
      return [{ obsTime, windDirFrom, windSpeedKts }];
    });
  } catch {
    return [];
  }
}

export function serializeAswSourceWindData(
  rows: ReadonlyArray<{ obsTime: string; windDirFrom: number; windSpeedKts: number }>,
): string {
  return JSON.stringify(rows.map(({ obsTime, windDirFrom, windSpeedKts }) => ({ obsTime, windDirFrom, windSpeedKts })));
}

/**
 * Baris worksheet ASW gaya profil AusSAR: rentang distress→datum dipotong per
 * jendela observasi sinkoptik; angin (B/C) dipasangkan dari deret soal per
 * jam observasi jendela (±15 menit, alignment monotone — entri di luar rentang
 * atau hari lain tidak menempel). Baris tanpa angin yang cocok → dir/spd null
 * (jam tetap dihitung ke D, kontribusi nol — sama dengan worksheet AusSAR).
 * Mengembalikan null bila waktu distress/datum tidak bisa diparse (pemanggil
 * memakai fallback interval antar-observasi).
 */
export function buildAswWorksheetRows(
  surface: ReadonlyArray<{ obsTime: string; windDirFrom: number; windSpeedKts: number }>,
  distressText: string | null,
  datumText: string | null,
  modeOverride?: '6h' | '3h',
): AswWorksheetRow[] | null {
  if (!distressText || !datumText || surface.length === 0) return null;
  const mode = modeOverride ?? detectAswWindowMode(surface);
  const entries = surface.map((w) => ({
    obsTime: w.obsTime,
    windDirFrom: w.windDirFrom,
    windSpeed: w.windSpeedKts,
  }));
  const obs = buildAswObservationsFromCase(distressText, datumText, mode, entries);
  if (obs.length < 2 || !obs[0]!.timeStart) return null;
  // Generator jendela AusSAR menulis waktu berformat "HH.MM" (basarnas) —
  // worksheet K-19 IAMSAR & engine aswK19 memakai HHMM rapat ("1430");
  // "14.30" mentah akan terbaca engine sebagai desimal 14,3 jam. Normalisasi
  // DI SINI supaya rencana = anchor = store = engine konsisten satu format.
  const hhmm = (raw: string): string => aswNormalizeClockText(raw) ?? raw;
  const rows: AswWorksheetRow[] = [];
  for (let i = 0; i < obs.length && rows.length < 8; i += 1) {
    const o = obs[i]!;
    const matched = !(o.windDirFrom === 0 && o.windSpeed === 0);
    rows.push({
      r: rows.length + 1,
      timeObs: hhmm(o.timeObs ?? ''),
      intFrom: hhmm(o.timeStart),
      intTo: hhmm(o.timeEnd),
      hours: o.hours,
      windDirFrom: matched ? o.windDirFrom : null,
      windSpeedKts: matched ? o.windSpeed : null,
      matched,
    });
  }
  return rows.length >= 2 ? rows : null;
}
