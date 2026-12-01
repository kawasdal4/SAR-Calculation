/**
 * Util format tanggal & jam untuk header worksheet profil AusSAR.
 *
 * Permintaan operator:
 * - Bulan pada header worksheet (AWA/ADW/ASW) dipakai TIGA huruf pertama
 *   saja — "19 Nov 2026", bukan "19 November 2026".
 * - Total hours ASW tanpa digit ",00" bila tidak ada pecahan — "17", bukan
 *   "17.00"/"17.0"; pecahan tetap tampil ("17.5").
 */

/** Nama bulan lengkap (Indonesia + Inggris) → tiga huruf pertama. */
const MONTH_ABBR: Record<string, string> = {
  january: 'Jan', january_id: 'Jan', februari: 'Feb', february: 'Feb',
  maret: 'Mar', march: 'Mar', april: 'Apr', mei: 'Mei', juni: 'Jun', june: 'Jun',
  juli: 'Jul', july: 'Jul', agustus: 'Agu', august: 'Aug', september: 'Sep',
  oktober: 'Okt', october: 'Oct', november: 'Nov', desember: 'Des', december: 'Dec',
};

/** "19 November 2026" → "19 Nov 2026"; bulan lain dipertahankan apa adanya. */
export function toShortMonthDate(value: string | null | undefined): string {
  const raw = (value ?? '').trim();
  if (!raw) return '';
  return raw.replace(/[A-Za-z]+/g, (word) => {
    const lower = word.toLowerCase();
    // Pasangan ID/EN yang ejaannya sama (April, Mei, dst.) dicocokkan langsung.
    if (MONTH_ABBR[lower]) return MONTH_ABBR[lower];
    // Bulan yang sudah ≤3 huruf biarkan; selain itu ambil tiga huruf pertama.
    return word.length <= 3 ? word : word.slice(0, 3);
  });
}

/** Total hours: buang pecahan ",00" / ",0" bila tidak ada nilai di belakang koma. */
export function formatHoursShort(value: number | null | undefined): string {
  if (typeof value !== 'number' || !Number.isFinite(value)) return '-';
  return String(Number(value.toFixed(2)));
}
