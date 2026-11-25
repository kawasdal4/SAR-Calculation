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
 *  - id.date       → tanggal kasus format Basarnas MMDD dari tanggal yang
 *    sudah di-input worksheet hulu (Distress Time ASW → Datum Time ASW →
 *    kotak date Datum A.2/B.1 → ADW A.1/C.2); bila belum ada satu pun →
 *    TANGGAL SAAT INPUT (hari ini) format Basarnas MMDD — permintaan
 *    operator, kotak Date tidak dibiarkan kosong;
 *  - id.planner    → tanpa derivasi resolver (seed nama akun login oleh
 *    chain tab — seedIamsarIdentityPlanner);
 *  - id.datumNumber→ "01";
 *  - id.searchPlan → "A" (lingkaran Search plan A/B/C = decision kunci ini);
 *  - id.searchObject → tanpa derivasi resolver (usulan objek pencarian dari
 *    analisis AI asisten; DITERAPKAN hanya setelah operator MENGONFIRMASI
 *    pilihan di kartu konfirmasi Search object pada kolom chat —
 *    IamsarSearchObjectCard — pola kartu konfirmasi profil AusSAR).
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
 * Tanggal kasus format Basarnas MMDD untuk header worksheet dari worksheet
 * hulu yang sudah ter-input (urutan: Distress Time ASW → Datum Time ASW →
 * kotak date Datum A.2/B.1 → ADW A.1/C.2). Nilai DTG "MMDD.HHMM Z" diambil
 * bagian tanggalnya; kotak date sudah MMDD divalidasi. Null bila belum ada.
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
 * permintaan operator: kotak Date terisi tanggal saat input nilainya, bukan
 * kosong. Dipakai sebagai fallback bila tidak ada tanggal kasus ter-input
 * (worksheet hulu) maupun isian id.date operator/AI.
 */
export function basarnasTodayMmdd(now: Date = new Date()): string {
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  return `${mm}${dd}`;
}

/**
 * Derivasi kotak identitas header yang KOSONG — sumber tunggal untuk semua
 * resolver form ber-header. Id field header seragam `header-case-title`,
 * `header-case-number`, `header-date`, `header-planner`,
 * `header-datum-number`, `header-search-plan`, `header-search-object`
 * di seluruh registry. Kotak tanpa derivasi (case title, planner, search
 * object) → '' (menunggu AI/seed akun/kartu konfirmasi objek chat).
 */
export function deriveIamsarIdentityHeader(
  fieldId: string,
  get: (key: string) => string,
): string {
  switch (fieldId) {
    case 'header-case-number':
      return '01';
    case 'header-date':
      // Tanggal kasus (worksheet hulu) → bila belum ada, tanggal SAAT INPUT
      // (hari ini) format Basarnas MMDD — permintaan operator.
      return deriveIamsarHeaderDateMmdd(get) ?? basarnasTodayMmdd();
    case 'header-datum-number':
      return '01';
    case 'header-search-plan':
      return 'A';
    case 'header-search-object':
      // Search object TIDAK pernah di-rekaan: diisi dari analisis AI asisten
      // SETELAH operator mengonfirmasi pilihan objek di kartu chat
      // (IamsarSearchObjectCard) atau mengetik manual di worksheet.
      return '';
    default:
      return '';
  }
}
