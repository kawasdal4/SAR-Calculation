/**
 * TAHAP 3 — dipindah dari src/lib/sar/aswTime.ts ke profil AusSAR
 * (src/methods/aussar/aswTime.ts). Isi TIDAK diubah selain jalur impor;
 * jalur lama menjadi shim re-export agar perilaku identik.
 */

/**
 * Parser waktu & generator baris pengamatan ASW (Appendix K-19).
 *
 * Masalah yang diperbaiki: parser lama (parseBasarnasHHMM) hanya mengenali
 * format Basarnas MMDD.HHMM ("1117.0700 Z"). Soal kasus nyata (mis. EXE
 * FAKFAK 2026) menulis waktu sebagai "07.00 UTC", "17 Nov 2026 07.00 UTC",
 * "0700Z", dll — semuanya gagal diparse → generateObservations mengembalikan
 * kosong → baris ASW dari AI assistant tetap timeObs/timeStart/timeEnd kosong
 * dan hours 0 (kolom "Time of observation" & "Time interval" kosong; kolom
 * itu read-only sehingga tidak bisa diperbaiki manual).
 *
 * Lib ini murni (tanpa dependensi React/server) supaya bisa dipakai baik di
 * page.tsx (handleApplyASW) maupun di ASWWorksheet (regenerasi ulang).
 */

import { type ASWObservation } from '../../lib/sar/sarCalculations';
import { TIMEZONES, type TzZone } from '../../lib/sar/basicCalculations';
import { dtgToZones, parseDtg } from '../../lib/sar/dtg.mjs';

export interface ParsedSarTime {
  /** Total jam: day*24 + jam + menit/60 bila ada info hari; tanpa info hari hanya jam+menit/60. */
  hours: number;
  /** true bila hari (tanggal) ikut terdeteksi dari input. */
  hasDay: boolean;
  /** Tanggal (1–31) bila terdeteksi. */
  day?: number;
  /** Bulan (1–12) bila terdeteksi. */
  month?: number;
}

export interface AswTimeRow {
  timeObs: string;
  timeStart: string;
  timeEnd: string;
  hours: number;
}

/**
 * Baris jendela observasi + jam absolut (day*24 + jam, acuan tanggal distress).
 * Dipakai untuk mencocokkan angin soal ke baris worksheet berdasarkan WAKTU
 * observasi — bukan urutan array — sehingga angin jam 00.00 tidak tertukar
 * dengan baris 06.00 (bug tabel "Data Angin" dua hari).
 */
export interface AswWindowRow extends AswTimeRow {
  /** Jam absolut time of observation (mis. 17 Nov 06.00 → 17*24+6 = 414). */
  absObs: number;
  /** Jam absolut mulai interval. */
  absStart: number;
  /** Jam absolut akhir interval (bisa melewati 24 hari berikutnya). */
  absEnd: number;
  /** true bila distress & datum memuat tanggal sehingga nilai absolut valid lintas hari. */
  absAnchored: boolean;
}

export interface SarDateParts {
  year?: number;
  month: number;
  day: number;
}

const MONTH_ALIASES: Record<string, number> = {
  JANUARI: 1, JANUARY: 1, JAN: 1,
  FEBRUARI: 2, FEBRUARY: 2, FEB: 2,
  MARET: 3, MARCH: 3, MAR: 3,
  APRIL: 4, APR: 4,
  MEI: 5, MAY: 5,
  JUNI: 6, JUNE: 6, JUN: 6,
  JULI: 7, JULY: 7, JUL: 7,
  AGUSTUS: 8, AUGUST: 8, AGT: 8, AGU: 8, AUG: 8,
  SEPTEMBER: 9, SEPT: 9, SEP: 9,
  OKTOBER: 10, OCTOBER: 10, OKT: 10, OCT: 10,
  NOVEMBER: 11, NOV: 11,
  DESEMBER: 12, DECEMBER: 12, DES: 12, DEC: 12,
};

/** Panjang bulan untuk penggulungan hari (format Basarnas tanpa tahun → Februari 28 hari). */
const MONTH_LENGTHS: Record<number, number> = {
  1: 31, 2: 28, 3: 31, 4: 30, 5: 31, 6: 30, 7: 31, 8: 31, 9: 30, 10: 31, 11: 30, 12: 31,
};

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

/** Format HH.MM / HH:MM / HHMM → jam desimal; pilih kandidat berakhiran Z/UTC bila ada. */
function extractTimeOfDay(s: string): { hour: number; minute: number } | null {
  const scan = (re: RegExp, groupHour: number, groupMinute: number) => {
    const matches = [...s.matchAll(re)];
    let fallback: { hour: number; minute: number } | null = null;
    for (const m of matches) {
      const hour = parseInt(m[groupHour], 10);
      const minute = parseInt(m[groupMinute], 10);
      if (hour > 23 || minute > 59) continue;
      const candidate = { hour, minute };
      // Utamakan waktu yang jelas UTC/Z (soal sering mencantumkan WIT dulu, UTC dalam kurung).
      const after = s.slice((m.index ?? 0) + m[0].length, (m.index ?? 0) + m[0].length + 8);
      if (/^\s*(UTC|Z)/.test(after)) return candidate;
      fallback ??= candidate;
    }
    return fallback;
  };

  // "07.00", "07:00", "15.56 WIT" — pemisah titik/koma/due-dua-titik wajib agar
  // tidak menelan bagian tanggal "2026" atau kode "1117".
  const sep = scan(/(\d{1,2})[.:](\d{2})(?!\d)/g, 1, 2);
  if (sep) return sep;
  // "0700Z", "0700" — empat digit berdiri sendiri (bukan bagian angka lebih panjang).
  return scan(/(?<!\d)(\d{2})(\d{2})(?!\d)/g, 1, 2);
}

/** Deteksi tanggal+bulan: "17 NOV 2026", "18 NOVEMBER", "17/11", "17-11". */
function extractDateParts(s: string): SarDateParts | null {
  const byName = s.match(/\b(\d{1,2})\s*\.?\s*(JANUARI|FEBRUARI|MARET|APRIL|MEI|MAY|JUNI|JUNE|JULI|JULY|AGUSTUS|AUGUST|SEPTEMBER|OKTOBER|OCTOBER|NOVEMBER|DESEMBER|DECEMBER|JAN|FEB|MAR|APR|JUN|JUL|AGT|AGU|SEP|OKT|OCT|NOV|DES|DEC)\b/);
  if (byName) {
    const day = parseInt(byName[1], 10);
    const month = MONTH_ALIASES[byName[2]];
    if (day >= 1 && day <= 31 && month) return { day, month };
  }
  const numeric = s.match(/\b(\d{1,2})\s*[\/\-]\s*(\d{1,2})\b/);
  if (numeric) {
    const day = parseInt(numeric[1], 10);
    const month = parseInt(numeric[2], 10);
    // dd/mm gaya Indonesia; tolak "07.00 UTC" (bulan 0) — titik tidak termasuk pemisah di sini.
    if (day >= 1 && day <= 31 && month >= 1 && month <= 12) return { day, month };
  }
  return null;
}

/**
 * Parse waktu SAR liberal. Mengenali:
 *  - Basarnas MMDD.HHMM: "1117.0700 Z", "1122 1600 Z"
 *  - Berlabel zona: "07.00 UTC", "01.00 UTC", "0700Z", "15.56 WIT"
 *  - Dengan tanggal: "17 Nov 2026 07.00 UTC", "18 November 2026 pukul 01.00 UTC", "17/11 0700"
 *  - Waktu polos: "07:00", "07.00", "0700"
 * Mengembalikan null bila tidak ada jam yang sah.
 */
export function parseSarTimeToHours(input: string): ParsedSarTime | null {
  if (!input) return null;
  const s = input.trim().toUpperCase();
  if (!s) return null;

  // 1) Basarnas MMDD.HHMM (pemisah titik/spasi antara MMDD dan HHMM; pemisah
  //    opsional agar "11170700" dari model tetap dikenali seperti parser lama).
  const basarnas = s.match(/^(\d{2})(\d{2})\s*[.\s]?\s*(\d{2})(\d{2})/);
  if (basarnas) {
    const month = parseInt(basarnas[1], 10);
    const day = parseInt(basarnas[2], 10);
    const hour = parseInt(basarnas[3], 10);
    const minute = parseInt(basarnas[4], 10);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31 && hour <= 23 && minute <= 59) {
      return { hours: day * 24 + hour + minute / 60, hasDay: true, day, month };
    }
  }

  const timeOfDay = extractTimeOfDay(s);
  if (!timeOfDay) return null;
  const parts = extractDateParts(s);
  const base = timeOfDay.hour + timeOfDay.minute / 60;
  // Konvensi hari seragam dengan cabang Basarnas: day*24 + jam (hanya selisih
  // dan %24 yang dipakai, tapi nilai absolut harus konsisten antar format).
  return parts
    ? { hours: parts.day * 24 + base, hasDay: true, ...parts }
    : { hours: base, hasDay: false };
}

/** Jam desimal → "HH.MM" (format Basarnas pendek, dipakai di tabel ASW). */
export function formatHHMM(decimalHours: number): string {
  let h = decimalHours % 24;
  if (h < 0) h += 24;
  const hh = Math.floor(h);
  const mm = Math.round((h - hh) * 60);
  return `${String(hh).padStart(2, '0')}.${String(mm).padStart(2, '0')}`;
}

/** Jendela observasi standar BMKG/Basarnas (mode 6 jam dan 3 jam). */
export const OBS_WINDOWS_6H: { obsHour: number; startHour: number; endHour: number }[] = [
  { obsHour: 0,  startHour: 21, endHour: 3 },   // 21.00 – 03.00
  { obsHour: 6,  startHour: 3,  endHour: 9 },   // 03.00 – 09.00
  { obsHour: 12, startHour: 9,  endHour: 15 },  // 09.00 – 15.00
  { obsHour: 18, startHour: 15, endHour: 21 },  // 15.00 – 21.00
];

export const OBS_WINDOWS_3H: { obsHour: number; startHour: number; endHour: number }[] = [
  { obsHour: 0,  startHour: 22.5, endHour: 1.5 },   // 22.30 – 01.30
  { obsHour: 3,  startHour: 1.5,  endHour: 4.5 },   // 01.30 – 04.30
  { obsHour: 6,  startHour: 4.5,  endHour: 7.5 },   // 04.30 – 07.30
  { obsHour: 9,  startHour: 7.5,  endHour: 10.5 },  // 07.30 – 10.30
  { obsHour: 12, startHour: 10.5, endHour: 13.5 },  // 10.30 – 13.30
  { obsHour: 15, startHour: 13.5, endHour: 16.5 },  // 13.30 – 16.30
  { obsHour: 18, startHour: 16.5, endHour: 19.5 },  // 16.30 – 19.30
  { obsHour: 21, startHour: 19.5, endHour: 22.5 },  // 19.30 – 22.30
];

/**
 * Potong rentang distress → datum ke jendela observasi BMKG (6h atau 3h)
 * beserta jam absolut tiap baris untuk pencocokan angin per waktu.
 * Interval pertama mulai tepat di waktu distress, interval terakhir berakhir
 * tepat di waktu datum. Bila kedua waktu tanpa info hari dan datum ≤ distress,
 * datum diasumsikan hari berikutnya (kasus soal: distress sore, datum dini hari).
 * Mengembalikan [] bila waktu tidak bisa diparse atau rentangnya tidak sah.
 */
export function generateAswObservationWindows(
  distressStr: string,
  datumStr: string,
  mode: '6h' | '3h',
): AswWindowRow[] {
  const distress = parseSarTimeToHours(distressStr);
  const datum = parseSarTimeToHours(datumStr);
  if (!distress || !datum) return [];

  const distressTotal = distress.hours;
  let datumTotal = datum.hours;
  if (!distress.hasDay && !datum.hasDay && datumTotal < distressTotal) {
    datumTotal += 24;
  }
  if (datumTotal <= distressTotal || datumTotal - distressTotal > 72) return [];

  const windows = mode === '6h' ? OBS_WINDOWS_6H : OBS_WINDOWS_3H;
  const totalSpanHours = datumTotal - distressTotal;
  const absAnchored = distress.hasDay && datum.hasDay;

  const result: AswWindowRow[] = [];
  let cursor = distressTotal % 24;
  let hoursAccounted = 0;
  let safetyCounter = 0;

  while (hoursAccounted < totalSpanHours && safetyCounter < 20) {
    safetyCounter += 1;

    // Cari jendela yang memuat posisi cursor (jendela bisa melewati tengah malam).
    let foundWindow: { obsHour: number; startHour: number; endHour: number } | null = null;
    for (const w of windows) {
      const ws = w.startHour;
      const we = w.endHour;
      if (ws > we) {
        if (cursor >= ws || cursor < we) { foundWindow = w; break; }
      } else if (cursor >= ws && cursor < we) {
        foundWindow = w; break;
      }
    }

    if (!foundWindow) {
      cursor = (cursor + 0.5) % 24;
      continue;
    }

    const windowEnd = foundWindow.endHour;
    const remainingSpan = totalSpanHours - hoursAccounted;
    const intervalStart = cursor;
    let intervalHours: number;
    if (windowEnd > intervalStart) {
      intervalHours = Math.min(windowEnd - intervalStart, remainingSpan);
    } else {
      intervalHours = Math.min((24 - intervalStart) + windowEnd, remainingSpan);
    }
    const intervalEnd = (intervalStart + intervalHours) % 24;

    // Jam absolut time of observation: kandidat hari yang sama / ±1 hari,
    // pilih yang terdekat ke tengah interval (jendela terpotong di distress/
    // datum membuat jam obs bisa berada di luar intervalnya sendiri).
    const absStart = distressTotal + hoursAccounted;
    const absEnd = absStart + intervalHours;
    const mid = (absStart + absEnd) / 2;
    const base = absStart - intervalStart + foundWindow.obsHour;
    let absObs = base;
    for (const cand of [base - 24, base, base + 24]) {
      if (Math.abs(cand - mid) < Math.abs(absObs - mid)) absObs = cand;
    }

    result.push({
      timeObs: formatHHMM(foundWindow.obsHour),
      timeStart: formatHHMM(intervalStart),
      timeEnd: formatHHMM(intervalEnd),
      hours: Math.round(intervalHours * 10) / 10,
      absObs,
      absStart,
      absEnd,
      absAnchored,
    });

    hoursAccounted += intervalHours;
    cursor = intervalEnd;
  }

  return result;
}

/**
 * Versi ringkas untuk worksheet: kolom waktu saja (bentuk publik lama yang
 * dibandingkan strict toEqual oleh pengujian & dirender tabel).
 */
export function generateAswObservationTimes(
  distressStr: string,
  datumStr: string,
  mode: '6h' | '3h',
): AswTimeRow[] {
  return generateAswObservationWindows(distressStr, datumStr, mode).map((w) => ({
    timeObs: w.timeObs,
    timeStart: w.timeStart,
    timeEnd: w.timeEnd,
    hours: w.hours,
  }));
}

/**
 * Satu baris angin dari model (set_asw_case). obsTime = waktu observasi baris
 * ini PERSIS seperti di soal ("17 November 2026 0000 Z", "0600 Z") — kunci
 * pencocokan angin ke baris worksheet yang benar.
 */
export interface AswCaseWindEntry {
  obsTime?: string;
  windDirFrom: number;
  windSpeed: number;
}

/** Toleransi pencocokan jam observasi: ±15 menit (jarak antar-observasi ≥ 3 jam). */
const ASW_MATCH_EPS_HOURS = 0.25;

interface AswTimedEntry {
  /** Jam-of-day (0–24) hasil parse obsTime; null bila tidak ada / tidak sah. */
  tod: number | null;
  /** Jam absolut (day*24 + jam) bila obsTime memuat tanggal; null bila tidak. */
  abs: number | null;
  windDirFrom: number;
  windSpeed: number;
}

/**
 * Pasangkan baris worksheet (urut waktu) dengan entri angin soal (urut tabel)
 * memakai alignment monotone (DP): keduanya kronologis, jadi pasangan yang sah
 * wajib naik bersama — alignment inilah yang membuat entri 0000 Z pertama
 * (sebelum distress) dilewati alih-alih menempel ke baris 00.00.
 * Entri tanpa obsTime yang sah tidak pernah dipasangkan.
 * Mengembalikan indeks entry untuk tiap baris (-1 = tidak ada yang cocok).
 */
function matchWindEntriesToWindows(rows: AswWindowRow[], entries: AswTimedEntry[]): number[] {
  const nR = rows.length;
  const nE = entries.length;
  const rowTod = rows.map((r) => parseSarTimeToHours(r.timeObs)?.hours ?? -1);

  const canMatch = (i: number, j: number): boolean => {
    const e = entries[j];
    if (e.tod === null) return false;
    if (rowTod[i] < 0 || Math.abs(e.tod - (rowTod[i] % 24)) > ASW_MATCH_EPS_HOURS) return false;
    // Entri bertanggal hanya cocok bila jam absolutnya sama — angin 0600 Z hari
    // lain tidak boleh menempel ke baris 06.00 hari ini.
    if (e.abs !== null && rows[i].absAnchored && Math.abs(e.abs - rows[i].absObs) > ASW_MATCH_EPS_HOURS) return false;
    return true;
  };

  // DP[i][j] = biaya minimum menyelaraskan rows[i..] dengan entries[j..]
  // (biaya = jumlah baris/entri yang tidak terpasang).
  const INF = 1e9;
  const dp: number[][] = Array.from({ length: nR + 1 }, () => new Array<number>(nE + 1).fill(0));
  for (let j = 0; j <= nE; j += 1) dp[nR][j] = nE - j;
  for (let i = 0; i <= nR; i += 1) dp[i][nE] = nR - i;
  for (let i = nR - 1; i >= 0; i -= 1) {
    for (let j = nE - 1; j >= 0; j -= 1) {
      let best = Math.min(dp[i][j + 1] + 1, dp[i + 1][j] + 1);
      if (canMatch(i, j)) best = Math.min(best, dp[i + 1][j + 1]);
      dp[i][j] = best;
    }
  }

  // Rekonstruksi pasangan (prioritas: match > lewati entry > lewati baris).
  const rowEntry = new Array<number>(nR).fill(-1);
  let i = 0;
  let j = 0;
  while (i < nR && j < nE) {
    const skipEntry = dp[i][j + 1] + 1;
    const skipRow = dp[i + 1][j] + 1;
    const take = canMatch(i, j) ? dp[i + 1][j + 1] : INF;
    if (take <= skipEntry && take <= skipRow) {
      rowEntry[i] = j;
      i += 1;
      j += 1;
    } else if (skipEntry <= skipRow) {
      j += 1;
    } else {
      i += 1;
    }
  }
  return rowEntry;
}

/**
 * Bangun baris observasi ASW lengkap dari data kasus AI. Waktu baris dihitung
 * dari rentang distress → datum; angin dipasangkan:
 *  1) bila entri membawa obsTime yang sah → per WAKTU observasi (alignment
 *     monotone, entri di luar rentang dilewati) — memperbaiki kasus angin
 *     jam 00.00 yang tertukar ke baris 06.00;
 *  2) bila tidak ada obsTime yang sah → perilaku lama (merge per indeks).
 * Bila waktu distress/datum tidak bisa diparse, fallback baris tanpa waktu
 * (hours 0) supaya worksheet tetap mencoba regenerasi sendiri.
 */
export function buildAswObservationsFromCase(
  distressTime: string,
  datumTime: string,
  intervalMode: '6h' | '3h',
  windData?: ReadonlyArray<AswCaseWindEntry>,
): ASWObservation[] {
  const windows = generateAswObservationWindows(distressTime, datumTime, intervalMode);
  if (windows.length === 0) {
    return (windData ?? []).map((w) => ({
      timeObs: '',
      timeStart: '',
      timeEnd: '',
      hours: 0,
      windDirFrom: w.windDirFrom,
      windSpeed: w.windSpeed,
    }));
  }

  const entries: AswTimedEntry[] = (windData ?? []).map((w) => {
    const parsed = w.obsTime && w.obsTime.trim() ? parseSarTimeToHours(w.obsTime) : null;
    return {
      tod: parsed ? parsed.hours % 24 : null,
      abs: parsed && parsed.hasDay ? parsed.hours : null,
      windDirFrom: w.windDirFrom,
      windSpeed: w.windSpeed,
    };
  });
  const anyTimed = entries.some((e) => e.tod !== null);

  if (!anyTimed) {
    // Perilaku lama (regresi terjaga): tanpa obsTime → merge per indeks.
    return windows.map((t, i) => ({
      timeObs: t.timeObs,
      timeStart: t.timeStart,
      timeEnd: t.timeEnd,
      hours: t.hours,
      windDirFrom: windData?.[i]?.windDirFrom ?? 0,
      windSpeed: windData?.[i]?.windSpeed ?? 0,
    }));
  }

  const rowEntry = matchWindEntriesToWindows(windows, entries);
  return windows.map((t, i) => ({
    timeObs: t.timeObs,
    timeStart: t.timeStart,
    timeEnd: t.timeEnd,
    hours: t.hours,
    windDirFrom: rowEntry[i] >= 0 ? entries[rowEntry[i]].windDirFrom : 0,
    windSpeed: rowEntry[i] >= 0 ? entries[rowEntry[i]].windSpeed : 0,
  }));
}

// ─── Konversi ke format Basarnas (MMDD.HHMM Z) ────────────────────────────
// Permintaan workflow: format tanggal/waktu apa pun yang diberikan di soal
// kasus dikonversi otomatis oleh worksheet ke format Basarnas.

/**
 * Parse tanggal dari string konteks: "2026-11-17" (ISO) atau "17 Nov 2026" /
 * "17 November 2026" (nama bulan Indonesia/Inggris). Dipakai sebagai fallback
 * bulan/tanggal bila string waktunya tidak mencantumkan tanggal.
 */
export function parseDateParts(input: string): SarDateParts | null {
  if (!input) return null;
  const s = input.trim().toUpperCase();
  if (!s) return null;
  const iso = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (iso) {
    const year = parseInt(iso[1], 10);
    const month = parseInt(iso[2], 10);
    const day = parseInt(iso[3], 10);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) return { year, month, day };
    return null;
  }
  const text = s.match(/^(\d{1,2})\s+([A-Z]+)\s+(\d{4})$/);
  if (text) {
    const day = parseInt(text[1], 10);
    const month = MONTH_ALIASES[text[2]];
    if (day >= 1 && day <= 31 && month) return { year: parseInt(text[3], 10), month, day };
  }
  return null;
}

/** Susun "MMDD.HHMM" dari hasil parse; bulan/tanggal kosong diisi fallback. */
export function formatBasarnasTime(
  parsed: ParsedSarTime,
  fallback?: SarDateParts | null,
): string | null {
  const month = parsed.month ?? fallback?.month;
  const day = (parsed.hasDay ? parsed.day : undefined) ?? fallback?.day;
  if (!month || !day) return null;
  const minutesOfDay = Math.round((parsed.hours % 24) * 60);
  const hh = Math.floor(minutesOfDay / 60) % 24;
  const mm = minutesOfDay % 60;
  return `${pad2(month)}${pad2(day)}.${pad2(hh)}${pad2(mm)}`;
}

// ─── Label tanggal Basarnas ("17 Nov 2026", TANPA jam) ────────────────────
// Kotak tanggal worksheet (mis. A.1 tanggal ADW) berdampingan dengan kotak
// jam HHMM (Z tercetak di template): tanggal = format Basarnas dd MMM yyyy.

const MONTH_LABEL_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

/** Label "17 Nov 2026" dari komponen tanggal (bulan indeks 1-12). */
export function formatBasarnasDateParts(year: number, month: number, day: number): string {
  return `${day} ${MONTH_LABEL_SHORT[Math.min(Math.max(month, 1), 12) - 1]} ${year}`;
}

/**
 * Tanggal format Basarnas NUMERIK "MMDD" (contoh operator: 27 Maret → "0327")
 * — kotak tanggal worksheet berdampingan dengan kotak jam HHMM (MMDD.HHMM Z).
 * Mendukung ISO "2026-03-27", "27 Maret 2026", "27 Mar 2026". null bila tidak
 * bisa di-parse.
 */
export function formatBasarnasDateMmdd(input: string): string | null {
  const parts = parseDateParts(input);
  if (!parts) return null;
  return `${pad2(parts.month)}${pad2(parts.day)}`;
}

/**
 * Normalisasi tanggal apa pun → label Basarnas "17 Nov 2026" (tanpa jam).
 * Mendukung ISO "2026-11-17" dan "17 Nov/November 2026". Tanggal berslash
 * ambigu (dd/mm vs mm/dd) TIDAK ditebak — null (biarkan apa adanya).
 */
export function formatBasarnasDateLabel(input: string): string | null {
  if (!input || !input.trim()) return null;
  const parts = parseDateParts(input);
  if (!parts || parts.year === undefined) return null;
  return formatBasarnasDateParts(parts.year, parts.month, parts.day);
}

/** Geser tanggal label Basarnas ±N hari (penggulungan bulan/tahun, UTC). */
export function shiftBasarnasDateLabel(input: string, dayShift: number): string | null {
  const parts = parseDateParts(input);
  if (!parts || parts.year === undefined || dayShift === 0) return null;
  const d = new Date(Date.UTC(parts.year, parts.month - 1, parts.day + dayShift));
  return formatBasarnasDateParts(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
}

// ─── Konversi zona waktu → UTC (Z) — selaras dengan tab Penghitungan Dasar ─
// Point A.1 worksheet ADW wajib ditampilkan dalam format Basarnas MMDD.HHMM
// pada zona UTC (Z). Bila soal kasus masih memakai zona lain (WIB/WITA/WIT,
// huruf zona G/H/I, atau offset "UTC+9"), konversi ke UTC dilakukan otomatis
// memakai konstanta zona + parser TW/DTG yang sama dengan tab Penghitungan
// Dasar (basicCalculations.TIMEZONES + dtg.mjs: parseDtg & dtgToZones).

export interface DetectedSourceZone {
  zone: TzZone;
  /** Offset terhadap UTC dalam jam (bisa pecahan, mis. 9,5 untuk +09:30). */
  offsetHours: number;
  /** Posisi token zona pada string uppercase. */
  index: number;
  raw: string;
}

export interface BasarnasUtcConversion {
  /** Hasil akhir format Basarnas "MMDD.HHMM" dalam UTC. */
  value: string;
  /** true bila input memakai zona non-UTC sehingga waktunya digeser. */
  converted: boolean;
  fromZone?: TzZone;
  offsetHours?: number;
  /** Teks waktu lokal sumber, mis. "15.56". */
  localTimeText?: string;
  /** Teks waktu UTC hasil, mis. "06.56". */
  utcTimeText?: string;
  /** Pergeseran tanggal UTC terhadap tanggal lokal: -1 / 0 / +1. */
  dayShift?: number;
}

const LETTER_ZONE_OF: Record<string, TzZone> = { G: 'WIB', H: 'WITA', I: 'WIT', Z: 'UTC' };

/** Parse offset numerik "±H" / "±HH" / "±HH:MM" → jam desimal bertanda. */
function parseOffsetHours(sign: string, h: string, m?: string): number {
  const value = parseInt(h, 10) + (m ? parseInt(m, 10) / 60 : 0);
  return sign === '-' ? -value : value;
}

/**
 * Deteksi token zona sumber pada string waktu: kata WIB/WITA/WIT, UTC/GMT
 * (± offset numerik opsional), huruf zona menempel 6 digit DTG ("171847G"),
 * atau HHMM + huruf zona ("1900 G", "0700Z", "1122.1600 Z"). Token terawal
 * pada string yang menang. null bila tidak ada zona dicantumkan.
 */
export function detectSourceZone(input: string): DetectedSourceZone | null {
  const s = input.trim().toUpperCase();
  if (!s) return null;
  const found: DetectedSourceZone[] = [];

  // Kata zona Indonesia: WIB / WITA / WIT.
  for (const m of s.matchAll(/(?<![A-Z])(WIB|WITA|WIT)(?![A-Z])/g)) {
    const zone = m[1] as TzZone;
    found.push({ zone, offsetHours: TIMEZONES[zone].offset, index: m.index ?? 0, raw: m[0] });
  }
  // UTC/GMT dengan offset numerik opsional ("UTC+9", "GMT+09:30", "UTC").
  for (const m of s.matchAll(/(?<![A-Z])(UTC|GMT)(?![A-Z])\s*(?:([+\-])\s*(\d{1,2})(?::(\d{2}))?)?/g)) {
    const offsetHours = m[2] ? parseOffsetHours(m[2], m[3], m[4]) : 0;
    found.push({ zone: 'UTC', offsetHours, index: m.index ?? 0, raw: m[0].trim() });
  }
  // DTG militer tanpa spasi: "171847G" → huruf zona menempel pada 6 digit.
  for (const m of s.matchAll(/(?<!\d)(\d{2})(\d{2})(\d{2})\s*([GHIZ])(?![A-Z])/g)) {
    const zone = LETTER_ZONE_OF[m[4]];
    found.push({ zone, offsetHours: TIMEZONES[zone].offset, index: m.index ?? 0, raw: m[4] });
  }
  // HHMM + huruf zona: "1900 G", "0700Z", "1122.1600 Z".
  for (const m of s.matchAll(/(?<!\d)(\d{2})(\d{2})\s*([GHIZ])(?![A-Z])/g)) {
    const zone = LETTER_ZONE_OF[m[3]];
    found.push({ zone, offsetHours: TIMEZONES[zone].offset, index: m.index ?? 0, raw: m[3] });
  }
  if (found.length === 0) return null;
  found.sort((a, b) => a.index - b.index);
  return found[0];
}

interface TimeCandidate {
  hour: number;
  minute: number;
  start: number;
  end: number;
}

/** Semua kandidat jam:menit pada string (tanpa preferensi UTC), dengan posisi. */
function extractTimeCandidates(s: string): TimeCandidate[] {
  const out: TimeCandidate[] = [];
  const push = (m: RegExpMatchArray, gh: number, gm: number) => {
    const hour = parseInt(m[gh], 10);
    const minute = parseInt(m[gm], 10);
    if (hour > 23 || minute > 59) return;
    out.push({ hour, minute, start: m.index ?? 0, end: (m.index ?? 0) + m[0].length });
  };
  // "07.00", "07:00", "15.56" — pemisah titik/due-dua-titik wajib.
  for (const m of s.matchAll(/(\d{1,2})[.:](\d{2})(?!\d)/g)) push(m, 1, 2);
  // "0700", "1900" — empat digit berdiri sendiri.
  for (const m of s.matchAll(/(?<!\d)(\d{2})(\d{2})(?!\d)/g)) push(m, 1, 2);
  out.sort((a, b) => a.start - b.start);
  return out;
}

/** true bila ada kandidat waktu yang eksplisit menyebut UTC/Z/GMT (tanpa offset) di belakangnya. */
function hasExplicitUtcTime(s: string): boolean {
  for (const c of extractTimeCandidates(s)) {
    // "UTC+9" BUKAN penanda sudah-UTC — offsetnya harus ikut dikonversi.
    if (/^\s*(?:Z(?![A-Z])|(?:UTC|GMT)(?![A-Z])\s*(?![+\-]\d))/.test(s.slice(c.end, c.end + 10))) {
      return true;
    }
  }
  return false;
}

/** Geser tanggal-waktu lokal (zona offsetHours) ke UTC, termasuk penggulungan hari/bulan. */
function shiftToUtc(
  day: number,
  month: number,
  year: number,
  hour: number,
  minute: number,
  offsetHours: number,
): { month: number; day: number; hour: number; minute: number; dayShift: number } {
  const ms = Date.UTC(year, month - 1, day, hour, minute) - Math.round(offsetHours * 60) * 60_000;
  const d = new Date(ms);
  const baseDayMs = Date.UTC(year, month - 1, day);
  const dayShift = Math.round(
    (Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) - baseDayMs) / 86_400_000,
  );
  return {
    month: d.getUTCMonth() + 1,
    day: d.getUTCDate(),
    hour: d.getUTCHours(),
    minute: d.getUTCMinutes(),
    dayShift,
  };
}

/**
 * Konversi narasi dengan zona non-UTC eksplisit ("17 Nov 2026 15.56 WIT") ke
 * format Basarnas MMDD.HHMM UTC. Waktu yang dipakai = kandidat jam terdekat di
 * depan token zona. null bila tidak ada zona non-UTC, bila UTC sudah
 * dicantumkan eksplisit (pasangan lokal + UTC), atau bila tanggal tak diketahui.
 */
function convertNarrativeToUtc(input: string, fallbackDate?: string): BasarnasUtcConversion | null {
  const s = input.trim().toUpperCase();
  if (!s) return null;
  const zone = detectSourceZone(s);
  if (!zone || zone.offsetHours === 0) return null;
  if (hasExplicitUtcTime(s)) return null;
  const candidates = extractTimeCandidates(s);
  if (candidates.length === 0) return null;
  // Kandidat jam terdekat SEBELUM token zona (zona mendifinisikan jam di depannya).
  const before = candidates.filter((c) => c.end <= zone.index);
  const chosen = before.length > 0 ? before[before.length - 1] : candidates[0];
  const dateParts = extractDateParts(s) ?? (fallbackDate ? parseDateParts(fallbackDate) : null);
  if (!dateParts) return null;
  const utc = shiftToUtc(
    dateParts.day,
    dateParts.month,
    dateParts.year ?? 2000,
    chosen.hour,
    chosen.minute,
    zone.offsetHours,
  );
  return {
    value: `${pad2(utc.month)}${pad2(utc.day)}.${pad2(utc.hour)}${pad2(utc.minute)}`,
    converted: true,
    fromZone: zone.zone,
    offsetHours: zone.offsetHours,
    localTimeText: `${pad2(chosen.hour)}.${pad2(chosen.minute)}`,
    utcTimeText: `${pad2(utc.hour)}.${pad2(utc.minute)}`,
    dayShift: utc.dayShift,
  };
}

/** Jalur lama: tanpa konversi zona (input dianggap sudah UTC). */
function legacyBasarnas(input: string, fallbackDate?: string): string | null {
  const parsed = parseSarTimeToHours(input);
  if (!parsed) return null;
  const fallback = fallbackDate ? parseDateParts(fallbackDate) : null;
  return formatBasarnasTime(parsed, fallback);
}

/**
 * Konversi string waktu apa pun → format Basarnas MMDD.HHMM dalam UTC (Z)
 * beserta metadata konversi zona untuk hint UI. Aturan (urut prioritas):
 *  1) TW/DTG dengan huruf zona eksplisit (G/H/I/Z) → parser tab Penghitungan
 *     Dasar (dtg.mjs); zona non-UTC digeser ke UTC lewat dtgToZones.
 *  2) Narasi dengan zona eksplisit non-UTC (WIB/WITA/WIT, "UTC+9") → geser ke
 *     UTC; bila soal mencantumkan pasangan lokal + UTC sekaligus, nilai UTC
 *     yang dipakai (tanpa konversi ulang).
 *  3) Sudah UTC (Z/UTC/GMT) atau tanpa zona → dianggap sudah UTC (perilaku lama).
 */
export function describeBasarnasUtcConversion(
  input: string,
  fallbackDate?: string,
): BasarnasUtcConversion | null {
  if (!input || !input.trim()) return null;
  const s = input.trim().toUpperCase();

  // 1) Format TW/DTG dengan huruf zona eksplisit.
  const dtg = parseDtg(input);
  if (dtg && !dtg.zoneAssumed) {
    const utcRow = dtgToZones(dtg).find((r) => r.zone === 'UTC');
    if (utcRow) {
      return {
        value: `${pad2(utcRow.month)}${pad2(utcRow.day)}.${utcRow.hhmm}`,
        converted: dtg.zone !== 'UTC',
        fromZone: dtg.zone,
        offsetHours: TIMEZONES[dtg.zone].offset,
        localTimeText: `${pad2(dtg.hour)}.${pad2(dtg.minute)}`,
        utcTimeText: `${pad2(utcRow.hour)}.${pad2(utcRow.minute)}`,
        dayShift: utcRow.dayShift,
      };
    }
  }

  // 2) Narasi dengan zona non-UTC eksplisit → konversi otomatis.
  const narrative = convertNarrativeToUtc(s, fallbackDate);
  if (narrative) return narrative;

  // 3) Tanpa zona / sudah UTC → perilaku lama.
  const legacy = legacyBasarnas(s, fallbackDate);
  return legacy ? { value: legacy, converted: false } : null;
}

/**
 * Konversi string waktu apa pun (dari soal/AI/manual) menjadi "MMDD.HHMM"
 * dalam zona UTC (Z). Bila input memakai zona lain (WIB/WITA/WIT, huruf
 * G/H/I, "UTC±offset"), konversi ke UTC dilakukan otomatis — selaras dengan
 * tab Penghitungan Dasar. Bila input tidak mencantumkan tanggal, bulan/
 * tanggal diambil dari fallbackDate (field tanggal worksheet). Mengembalikan
 * null bila waktu tidak bisa diparse atau bulan/tanggal tetap tidak diketahui.
 */
export function toBasarnasTimeFormat(input: string, fallbackDate?: string): string | null {
  return describeBasarnasUtcConversion(input, fallbackDate)?.value ?? null;
}

/**
 * Pembulatan setengah-ke-atas ke menit utuh (aturan worksheet): pecahan ≥ 0,5
 * naik — 8.129 → 8; 8.500 → 9; 8.499 → 8. Dipakai B.13 dan waktu distress ASW.
 */
export function roundHalfUpToMinute(minutes: number): number {
  return Math.floor(minutes + 0.5);
}

/**
 * Tambah menit ke waktu Basarnas ("1117.0700" + 4 → "1117.0704"). Hari yang
 * melewati 2400 berlanjut ke tanggal berikutnya, termasuk penggulungan bulan
 * (30 Nov + 45 menit → 1 Des). Bila input tanpa tanggal, bulan/tanggal
 * diambil dari fallbackDate. Mengembalikan null bila tidak bisa diparse.
 */
export function addMinutesBasarnas(input: string, minutes: number, fallbackDate?: string): string | null {
  const parsed = parseSarTimeToHours(input);
  if (!parsed || !Number.isFinite(minutes)) return null;
  const fallback = fallbackDate ? parseDateParts(fallbackDate) : null;
  const month = parsed.month ?? fallback?.month;
  const day = (parsed.hasDay ? parsed.day : undefined) ?? fallback?.day;
  if (!month || !day) return null;

  const minutesOfDay = Math.round((parsed.hours % 24) * 60) + Math.round(minutes);
  let nextDay = day + Math.floor(minutesOfDay / 1440);
  let nextMonth = month;
  const remaining = minutesOfDay % 1440;
  // Penggulungan tanggal/bulan (tanpa tahun → Februari 28 hari, batasan terdokumentasi).
  let guard = 0;
  while (nextDay > (MONTH_LENGTHS[nextMonth] ?? 30) && guard < 24) {
    nextDay -= MONTH_LENGTHS[nextMonth] ?? 30;
    nextMonth = nextMonth === 12 ? 1 : nextMonth + 1;
    guard += 1;
  }
  return `${pad2(nextMonth)}${pad2(nextDay)}.${pad2(Math.floor(remaining / 60))}${pad2(remaining % 60)}`;
}

/**
 * Konversi jam absolut tiap baris jendela observasi (absObs, hari*24+jam
 * beracuan tanggal distress) menjadi stempel waktu ISO UTC nyata — dipakai
 * tombol "Ambil Angin Permukaan (Live)" worksheet ASW untuk mengambil angin
 * 10 m BMKG/model tepat pada Time of observation tiap baris.
 *
 * Tahun tidak pernah ada di soal (format Basarnas MMDD.HHMM) → tahun dipilih
 * yang membuat tanggal distress paling dekat dengan "now" (kasus latihan
 * berjalan/selesai baru). Bila distress tanpa tanggal sama sekali, jangkar =
 * hari ini (UTC) pada jam distress. Offset antar baris mengikuti absObs -
 * jam distress, sehingga baris lintas hari tetap benar.
 * Mengembalikan [] bila distress tidak bisa diparse atau windows kosong.
 */
export function windowTimesToIsoUtc(
  windows: AswWindowRow[],
  distressStr: string,
  now: Date = new Date(),
): string[] {
  const anchor = sarTimeAnchorMs(distressStr, now);
  if (anchor === null || windows.length === 0) return [];
  const { anchorMs, distressHours } = anchor;

  return windows.map((w) => {
    const offsetMs = Math.round((w.absObs - distressHours) * 3_600_000);
    return `${new Date(anchorMs + offsetMs).toISOString().slice(0, 16)}Z`;
  });
}

/**
 * Jangkar waktu ISO UTC untuk SATU string waktu SAR ("1125.1000 Z",
 * "17 Nov 2026 07.00 UTC", "07.00 UTC") — dipakai tombol ambil data live
 * (arus laut worksheet 1, MET visibility WS 2/WS 3) agar waktu soal
 * dikonversi deterministik dengan aturan yang sama seperti baris ASW.
 * Mengembalikan null bila tidak bisa diparse.
 */
export function sarTimeToIsoUtc(input: string, now: Date = new Date()): string | null {
  const anchor = sarTimeAnchorMs(input, now);
  if (anchor === null) return null;
  return `${new Date(anchor.anchorMs).toISOString().slice(0, 16)}Z`;
}

/** Jangkar (ms UTC + jam distress desimal) dengan tahun terdekat dari "now". */
function sarTimeAnchorMs(
  input: string,
  now: Date,
): { anchorMs: number; distressHours: number } | null {
  const distress = parseSarTimeToHours(input);
  if (!distress) return null;

  const minutesOfDay = Math.round((distress.hours % 24) * 60);
  let anchorMs: number;
  if (distress.hasDay && distress.month && distress.day) {
    const year = now.getUTCFullYear();
    let chosenYear = year;
    let bestDiff = Number.POSITIVE_INFINITY;
    for (const dy of [0, 1, -1]) {
      const candidate = Date.UTC(year + dy, distress.month - 1, distress.day, 12, 0, 0);
      const diff = Math.abs(candidate - now.getTime());
      if (diff < bestDiff) {
        bestDiff = diff;
        chosenYear = year + dy;
      }
    }
    anchorMs = Date.UTC(
      chosenYear,
      distress.month - 1,
      distress.day,
      Math.floor(minutesOfDay / 60),
      minutesOfDay % 60,
    );
  } else {
    const base = new Date(now.getTime());
    base.setUTCHours(Math.floor(minutesOfDay / 60), minutesOfDay % 60, 0, 0);
    anchorMs = base.getTime();
  }
  return { anchorMs, distressHours: distress.hours };
}
