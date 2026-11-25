/**
 * IDENTITAS HEADER WORKSHEET ASLI IAMSAR (App. K/L) — derivasi BERSAMA kotak
 * header (Case title/number, Date, Planner's name, Datum number, Search plan)
 * yang kini terikat kunci store `id.*` (input dua arah, editable).
 *
 * Precedensi seragam (aturan b.2 — pola kotak A.2/B.1/A.3/B.2 worksheet
 * Datum K-13): isian operator/AI SELALU menang; derivasi hanya mengisi kotak
 * yang KOSONG:
 *  - id.caseTitle  → tanpa derivasi (analisis AI asisten dari soal kasus,
 *    mis. "PK-TAL Lost Contact");
 *  - id.caseNumber → "01";
 *  - id.date       → TANGGAL SAAT INPUT (hari ini) format Basarnas MMDD —
 *    instruksi operator ("Date: tanggal di-input nilainya"); ketikan
 *    operator/AI pada id.date tetap menang (aturan b.2 — editable);
 *  - id.planner    → tanpa derivasi resolver (seed nama akun login oleh
 *    chain tab — seedIamsarIdentityPlanner);
 *  - id.datumNumber→ "01";
 *  - id.searchPlan → "A" (lingkaran Search plan A/B/C = decision kunci ini);
 *  - id.searchObject → tanpa derivasi resolver (usulan objek pencarian dari
 *    analisis AI asisten; DITERAPKAN hanya setelah operator MENGONFIRMASI
 *    pilihan di kartu konfirmasi Search object pada kolom chat —
 *    IamsarSearchObjectCard — pola kartu konfirmasi profil AusSAR);
 *  - id.dateTime   → kotak "Date/time" (tanggal-jam DATUM, format Basarnas
 *    "MMDD.HHMM Z") dari Datum Time ASW (asw.datumTime) hasil analisis AI
 *    asisten; operator juga MEMILIH lewat kartu konfirmasi Datum time di
 *    kolom chat (IamsarDatumTimeCard) — pilihan kartu ditulis eksplisit ke
 *    kunci ini sehingga L-1/L-4/L-7 terisi serentak.
 *
 * Fungsi MURNI — dipakai identik layar & ekspor PDF (aturan B.10) oleh
 * resolver setiap form ber-header (AWA K-10, EA L-7/L-8, …).
 */
import { parseBasarnasDistressText } from './datumAutoFill';

/** MMDD sah (01-12 bulan, 01-31 hari) → terima apa adanya; selain itu ''. */
function validMmdd(raw: string): string {
  const s = raw.trim();
  if (!/^\d{4}$/.test(s)) return '';
  const month = parseInt(s.slice(0, 2), 10);
  const day = parseInt(s.slice(2), 10);
  return month >= 1 && month <= 12 && day >= 1 && day <= 31 ? s : '';
}

/**
 * Tanggal kasus format Basarnas MMDD dari worksheet hulu yang sudah
 * ter-input (urutan: Distress Time ASW → Datum Time ASW → kotak date Datum
 * A.2/B.1 → ADW A.1/C.2). Nilai DTG "MMDD.HHMM Z" diambil bagian
 * tanggalnya; kotak date sudah MMDD divalidasi. Null bila belum ada.
 *
 * BUKAN lagi sumber kotak header Date (itu TANGGAL SAAT INPUT — instruksi
 * operator); kini hanya fallback bagian TANGGAL kotak "Date/time" lampiran
 * L (deriveIamsarDatumDateTime) bila Datum Time AI berformat jam saja.
 */
export function deriveIamsarHeaderDateMmdd(
  get: (key: string) => string,
): string | null {
  for (const key of ['asw.distressTime', 'asw.datumTime']) {
    const parsed = parseBasarnasDistressText(get(key));
    if (parsed?.dateMmdd) return parsed.dateMmdd;
  }
  for (const key of ['datum.A.2-date', 'datum.B.1-date', 'adw.A.1-date', 'adw.C.2-date']) {
    const mmdd = validMmdd(get(key));
    if (mmdd) return mmdd;
  }
  return null;
}

/**
 * Tanggal HARI INI (saat operator mengisi worksheet) format Basarnas MMDD —
 * SUMBER KOTAK HEADER Date (instruksi operator "Date: tanggal di-input
 * nilainya"); ketikan operator/AI pada id.date tetap menang (aturan b.2).
 * Juga fallback bagian tanggal kotak "Date/time" lampiran L bila Datum Time
 * berformat jam saja tanpa tanggal kasus ter-input.
 */
export function basarnasTodayMmdd(now: Date = new Date()): string {
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  return `${mm}${dd}`;
}

/**
 * Kunci store BERSAMA kotak "Date/time" worksheet lampiran L (L-1 Zta hlm
 * 387, L-4 WDD hlm 390, L-7 EA hlm 393 — id field seragam `date-time`) —
 * satu tulisan mengisi KETIGA worksheet serentak (mirror satu store, pola
 * id.searchObject). Nilai = tanggal-jam DATUM format Basarnas "MMDD.HHMM Z".
 */
export const IAMSAR_DATUM_DATE_TIME_KEY = 'id.dateTime';

/**
 * Derivasi kotak "Date/time" (tanggal-jam DATUM) yang KOSONG — dari kotak
 * Datum Time ASW (`asw.datumTime`) hasil analisis AI asisten, format
 * Basarnas "MMDD.HHMM Z". Teks Datum Time berformat apa pun diterima:
 * "1118.1400 Z" / "1118 1400" (lengkap) atau "1400" (jam saja — tanggal
 * diambil dari tanggal kasus worksheet hulu, bila belum ada → tanggal saat
 * input). '' bila Datum Time belum ada — kotak tidak pernah di-rekaan;
 * operator mengisi lewat kartu pilihan Datum time di kolom chat
 * (IamsarDatumTimeCard) atau mengetik manual.
 */
export function deriveIamsarDatumDateTime(get: (key: string) => string): string {
  const raw = get('asw.datumTime').trim();
  if (!raw) return '';
  const parsed = parseBasarnasDistressText(raw);
  if (!parsed) return '';
  const dateMmdd = parsed.dateMmdd ?? deriveIamsarHeaderDateMmdd(get) ?? basarnasTodayMmdd();
  return `${dateMmdd}.${parsed.timeHhmm} Z`;
}

/**
 * Derivasi kotak "Time" baris Datum L-18 (worksheet EA generalized
 * distribution) yang kosong — waktu DATUM format DTG Basarnas "DDHHMM Z"
 * (instruksi operator "Time: waktu dari Datum, format waktu dan zona waktu
 * Basarnas"; kotak sempit L-18 dikalibrasi keputusan B5 khusus 6 digit DTG
 * — format panjang "MMDD.HHMM Z" tidak muat di sana).
 *
 * Sumber (urut): kunci bersama id.dateTime (pilihan kartu Datum time kolom
 * chat / tulisan bersama worksheet lampiran L) → Datum Time ASW
 * (asw.datumTime) hasil analisis AI asisten. Hari (DD) = tanggal datum pada
 * sumber; bila sumber berformat jam saja, tanggal diambil dari tanggal
 * kasus worksheet hulu (deriveIamsarHeaderDateMmdd); bila tak ada juga →
 * tanpa hari ("HHMM Z"). '' bila belum ada — kotak tidak pernah di-rekaan.
 */
export function deriveIamsarDatumTimeDtg(get: (key: string) => string): string {
  for (const key of ['id.dateTime', 'asw.datumTime']) {
    const parsed = parseBasarnasDistressText(get(key));
    if (!parsed) continue;
    const dd = (parsed.dateMmdd ?? deriveIamsarHeaderDateMmdd(get))?.slice(2, 4) ?? '';
    return `${dd}${parsed.timeHhmm} Z`;
  }
  return '';
}

/**
 * Derivasi kotak identitas header yang KOSONG — sumber tunggal untuk semua
 * resolver form ber-header. Id field header seragam `header-case-title`,
 * `header-case-number`, `header-date`, `header-planner`,
 * `header-datum-number`, `header-search-plan`, `header-search-object`
 * di seluruh registry; kotak "Date/time" lampiran L ber-id `date-time`.
 * Kotak tanpa derivasi (case title, planner, search object) → ''
 * (menunggu AI/seed akun/kartu konfirmasi objek chat).
 */
export function deriveIamsarIdentityHeader(
  fieldId: string,
  get: (key: string) => string,
): string {
  switch (fieldId) {
    case 'header-case-number':
      return '01';
    case 'header-date':
      // TANGGAL SAAT INPUT (hari ini) format Basarnas MMDD — instruksi
      // operator ("Date: tanggal di-input nilainya"); ketikan operator/AI
      // pada id.date tetap menang (aturan b.2 — dicek pemanggil sebelum
      // derivasi).
      return basarnasTodayMmdd();
    case 'header-datum-number':
      return '01';
    case 'header-search-plan':
      return 'A';
    case 'header-search-object':
      // Search object TIDAK pernah di-rekaan: diisi dari analisis AI asisten
      // SETELAH operator mengonfirmasi pilihan objek di kartu chat
      // (IamsarSearchObjectCard) atau mengetik manual di worksheet.
      return '';
    case 'date-time':
      // Date/time = tanggal-jam DATUM dari Datum Time ASW (analisis AI);
      // pilihan operator lewat kartu Datum time kolom chat menimpa.
      return deriveIamsarDatumDateTime(get);
    default:
      return '';
  }
}
