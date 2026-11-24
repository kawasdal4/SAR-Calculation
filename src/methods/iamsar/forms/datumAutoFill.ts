/**
 * DERIVASI OTOMATIS DATUM K-13 DARI WORKSHEET HULU (permintaan operator).
 *
 * Permintaan (profil IAMSAR):
 *  1. Datum Point A.2 (Position Date/time) = tanggal-waktu Distress Time
 *     pada worksheet ASW — B.13 ADW bila ADW sudah menghitung akhir glide,
 *     fallback kotak Distress Time ASW ('asw.distressTime').
 *  2. Datum Point B.1 (Commence search date/time) = SUMBER SAMA dengan A.2
 *     (tanggal-waktu Distress Time ASW) — worksheet Datum ber-anchored di
 *     waktu distress, lama hanyut ditangani B.2 (konvensi sama dengan Datum
 *     DTG profil AusSAR = distress + Σ jam).
 *  3. Posisi Datum A.3 (LKP) = hasil worksheet ADW point B.14 (posisi akhir
 *     glide, pass aktif part B) — bukan koordinat mentah soal; fallback
 *     posisi insiden A.2 ADW bila heading turun tidak diketahui (B.14
 *     kosong — aturan K-6: ketidakpastian glide masuk TPE A.5, drift tetap
 *     berawal dari posisi insiden).
 *  4. Datum B.2 (Drift interval) = Total hours (D) worksheet ASW (Σ jam
 *     jendela distress→datum — sama dengan kolom A.1-D K-19).
 *
 * Precedensi seragam (aturan b.2 store): isian operator/AI (store/override)
 * SELALU menang atas derivasi — derivasi hanya mengisi kotak yang kosong.
 *
 * Fungsi MURNI bebas React DAN bebas impor iamsarFormState (pemanggil
 * menyuplai aksesor nilai) supaya bisa dipakai di DUA arah tanpa siklus
 * impor: resolver K-13 (layar = ekspor PDF) dan perakit input engine Datum
 * (iamsarFormState.buildDatumEngineInput) — satu sumber kebenaran sehingga
 * worksheet, engine drift, dan peta memakai nilai yang sama.
 */
import { parseDegText } from '@/lib/sar/iamsarWs1State';
import type { LatLng } from '@/lib/sar/geo';
import type { IamsarAdwPassResult } from '@/methods/iamsar/engine/adwK6';
import type { IamsarAswResult } from '@/methods/iamsar/engine/aswK19';

/** Aksesor nilai efektif store (override tercatat > nilai mentah). */
export type DatumValueAccessor = (key: string) => string;

export interface DerivedDatumDateTime {
  /** Jam HHMM (00–23). */
  timeHhmm: string;
  /** Tanggal MMDD Basarnas; null bila teks sumber tanpa tanggal. */
  dateMmdd: string | null;
  /** 'adw-b13' = hasil worksheet ADW B.13; 'asw-distressTime' = kotak Distress Time ASW. */
  source: 'adw-b13' | 'asw-distressTime';
}

/**
 * Teks Distress Time format Basarnas → komponen tanggal-jam kotak K-13.
 * Mengenali "1118.0656 Z", "1118 0656", "1118.0656" (tanggal+jam) dan
 * "0656" / "6.56" (jam saja — tanggal null). Null bila tidak sah.
 */
export function parseBasarnasDistressText(
  raw: string,
): { timeHhmm: string; dateMmdd: string | null } | null {
  const s = raw.trim().replace(/\s*Z$/i, '').trim();
  if (!s) return null;
  const full = s.match(/^(\d{2})(\d{2})[.\s]?(\d{2})(\d{2})$/);
  if (full) {
    const month = parseInt(full[1]!, 10);
    const day = parseInt(full[2]!, 10);
    const hh = parseInt(full[3]!, 10);
    const mm = parseInt(full[4]!, 10);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31 && hh <= 23 && mm <= 59) {
      return { timeHhmm: `${full[3]}${full[4]}`, dateMmdd: `${full[1]}${full[2]}` };
    }
    return null;
  }
  const timeOnly = s.match(/^(\d{1,2})[.:]?(\d{2})$/);
  if (timeOnly) {
    const hh = parseInt(timeOnly[1]!, 10);
    const mm = parseInt(timeOnly[2]!, 10);
    if (hh <= 23 && mm <= 59) {
      return { timeHhmm: `${timeOnly[1]!.padStart(2, '0')}${timeOnly[2]}`, dateMmdd: null };
    }
  }
  return null;
}

/**
 * Tanggal-waktu distress untuk kotak A.2/B.1 Datum: hasil ADW B.13 pass
 * aktif (argumen derivedB13 — pemanggil memakai deriveAswDistressFromAdwB13
 * agar pembulatan menit identik dengan kotak B.13 K-6) > kotak Distress
 * Time ASW ('asw.distressTime'). Null bila keduanya belum ada.
 */
export function deriveDatumDistressDateTime(
  get: DatumValueAccessor,
  derivedB13: { timeHhmm: string; dateMmdd: string | null } | null,
): DerivedDatumDateTime | null {
  if (derivedB13 && derivedB13.timeHhmm) {
    return { timeHhmm: derivedB13.timeHhmm, dateMmdd: derivedB13.dateMmdd, source: 'adw-b13' };
  }
  const parsed = parseBasarnasDistressText(get('asw.distressTime'));
  if (parsed) return { ...parsed, source: 'asw-distressTime' };
  return null;
}

/**
 * Posisi awal Datum (A.3) dari worksheet ADW: B.14 pass aktif (akhir glide
 * — LKP Datum kasus Pesawat/Helikopter) > posisi insiden A.2 ADW (heading
 * tidak diketahui → B.14 kosong; drift berawal dari posisi insiden dengan
 * ketidakpastian glide di TPE A.5). Null bila ADW sama sekali belum
 * menghasilkan posisi (kasus kapal — LKP langsung dari operator/AI).
 */
export function deriveDatumStartPos(
  get: DatumValueAccessor,
  adwPass1: IamsarAdwPassResult | null,
  adwPass2: IamsarAdwPassResult | null,
): LatLng | null {
  const pass = get('adw.pass') === 'p2' ? 'p2' : 'p1';
  const passResult = pass === 'p2' ? adwPass2 : adwPass1;
  if (passResult?.endPos) return passResult.endPos;
  const lat = parseDegText(get('adw.A.2-lat'));
  const lng = parseDegText(get('adw.A.2-lng'));
  if (lat !== null && lng !== null) return { lat, lng };
  return null;
}

/**
 * Datum B.2 (Drift interval) = Total hours (D) worksheet ASW — Σ jam
 * jendela distress→datum, SAMA dengan angka kolom A.1-D K-19. Null bila
 * ASW belum menghitung (Σ jam 0/kosong).
 */
export function datumIntervalHoursFromAsw(asw: IamsarAswResult | null): number | null {
  const h = asw?.totalHours ?? null;
  return h !== null && Number.isFinite(h) && h > 0 ? h : null;
}
