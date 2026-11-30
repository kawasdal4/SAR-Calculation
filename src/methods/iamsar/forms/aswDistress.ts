/**
 * WAKTU DISTRESS ASW ← HASIL WORKSHEET ADW B.13 (permintaan operator).
 *
 * Permintaan: "pada profile IAMSAR worksheet ASW, tanggal waktu distress
 * time pada worksheet ASW diambil dari hasil worksheet ADW point B.13".
 *
 * Alur worksheet IAMSAR: A.1 = waktu insiden/bailout; B.7 = time of
 * descent (menit desimal); B.13 = Date/time at end of glide = A.1 + B.7
 * (dibulatkan SETENGAH-KE-ATAS ke menit utuh — aturan AusSAR). Objek
 * menyentuh permukaan air pada B.13, sehingga jendela angin permukaan
 * ASW (K-19) HARUS mulai dari B.13 — bukan dari waktu insiden mentah
 * dan bukan ketikan manual terpisah.
 *
 * Helper MURNI ini menurunkan teks tanggal-jam distress ASW dari hasil
 * B.13 pass AKTIF part B ('adw.pass' — sama dengan yang ditampilkan
 * kotak B.13 worksheet K-6). Format keluaran Basarnas "MMDD.HHMM"
 * (bila tanggal A.1 terbaca) atau "HHMM" (bila tanggal kosong/tak
 * terbaca) — keduanya dikenali parser jendela ASW
 * (generateAswObservationTimes → parseSarTimeToHours, cabang Basarnas
 * pertama).
 *
 * Pembulatan menit SENGAJA direplikasi persis addMinutesToHhmm
 * (Math.floor(td + 0.5) — setengah-ke-atas) agar angka yang dipakai
 * ASW = angka yang tercetak di kotak B.13. Penggulungan tengah malam
 * (>24 jam) menggeser TANGGAL +1 hari (kotak B.13-time template
 * menampilkan 2400+; ASW butuh jam 00–23 + tanggal benar agar jendela
 * lintas hari ter-anchor).
 */
import type { IamsarFormStore } from '@/lib/sar/iamsarFormState';
import { lookupValue } from '@/lib/sar/iamsarFormState';
import { parseDateParts } from '@/methods/aussar/aswTime';
import type { IamsarEngineResults } from './types';
import { activeAdwPassOf } from './adwNotes';

/** Panjang bulan (non-kabisat — batasan sama dengan addMinutesBasarnas). */
const MONTH_LENGTHS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31] as const;

const pad2 = (n: number): string => String(n).padStart(2, '0');

export interface AswDistressFromAdwB13 {
  /**
   * Teks siap-pakai untuk pemotongan jendela ASW: "MMDD.HHMM" (Basarnas,
   * tanggal terbaca) atau "HHMM" (tanggal A.1 kosong/tak terbaca).
   */
  text: string;
  /** Jam B.13 setelah gulung hari (HHMM, 00–23). */
  timeHhmm: string;
  /** Tanggal B.13 (MMDD, sudah digeser bila melewati tengah malam); null bila tanggal A.1 tak terbaca. */
  dateMmdd: string | null;
  /** Pass part B yang dipakai ('adw.pass' — sama dengan tampilan B.13 K-6). */
  pass: 'p1' | 'p2';
  /** td pass aktif (menit desimal, engine tanpa pembulatan). */
  tdMin: number;
}

/** Tanggal apa pun → {month, day}; mendukung Basarnas mentah "MMDD" ("1117")
 *  dan format teks/ISO yang sudah dikenali parseDateParts ("17 Nov 2026"). */
function resolveMmdd(raw: string): { month: number; day: number } | null {
  const s = raw.trim();
  const basarnas = s.match(/^(\d{2})(\d{2})$/);
  if (basarnas) {
    const month = parseInt(basarnas[1], 10);
    const day = parseInt(basarnas[2], 10);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) return { month, day };
    return null;
  }
  const parts = parseDateParts(s);
  return parts ? { month: parts.month, day: parts.day } : null;
}

/**
 * Turunkan tanggal-jam distress ASW dari hasil B.13 pass aktif — null bila
 * B.13 belum dapat dihitung (td kosong, A.1 jam kosong/salah format).
 */
export function deriveAswDistressFromAdwB13(
  store: IamsarFormStore,
  results: IamsarEngineResults,
): AswDistressFromAdwB13 | null {
  const pass = activeAdwPassOf(store.values);
  const passResult = pass === 'p2' ? results.adwPass2 : results.adwPass1;
  const td = passResult?.tdMin ?? null;
  if (td === null || !Number.isFinite(td) || td < 0) return null;
  const a1Time = lookupValue(store, 'adw.A.1-time').trim();
  const m = a1Time.match(/^(\d{1,2})(\d{2})$/);
  if (!m) return null;
  // Pembulatan IDENTIK dengan kotak B.13 (addMinutesToHhmm): floor(td+0.5).
  const totalMin = parseInt(m[1], 10) * 60 + parseInt(m[2], 10) + Math.floor(td + 0.5);
  let hh = Math.floor(totalMin / 60);
  const mm = totalMin % 60;
  let dayShift = 0;
  if (hh >= 24) {
    dayShift = Math.floor(hh / 24);
    hh %= 24;
  }
  const timeHhmm = `${pad2(hh)}${pad2(mm)}`;
  const mmdd = resolveMmdd(lookupValue(store, 'adw.A.1-date'));
  if (!mmdd) {
    return { text: timeHhmm, timeHhmm, dateMmdd: null, pass, tdMin: td };
  }
  // Geser tanggal bila melewati tengah malam (gulung bulan; batasan non-kabisat
  // terdokumentasi — sama dengan addMinutesBasarnas).
  let month = mmdd.month;
  let day = mmdd.day + dayShift;
  let guard = 0;
  while (day > (MONTH_LENGTHS[month - 1] ?? 30) && guard < 24) {
    day -= MONTH_LENGTHS[month - 1] ?? 30;
    month = month === 12 ? 1 : month + 1;
    guard += 1;
  }
  const dateMmdd = `${pad2(month)}${pad2(day)}`;
  return { text: `${dateMmdd}.${timeHhmm}`, timeHhmm, dateMmdd, pass, tdMin: td };
}
