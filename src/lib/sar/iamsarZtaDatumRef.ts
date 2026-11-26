/**
 * PEMILIHAN DATUM SUNSET — G.1 / G.2 / Both per Search Facility (profil
 * IAMSAR, panel bawah Zta worksheet — spec "Pemilihan Datum G.1/G.2 dan
 * Format Koordinat pada Zta Worksheet" §2-§4/§8).
 *
 * Referensi struktur: IAMSAR Manual Volume II 2022 — Appendix K (datum
 * positions and divergence distance) & Appendix L (Total available search
 * effort worksheet). Datum Worksheet menghasilkan DUA koordinat terpisah
 * bagian G: G.1 (left of downwind) dan G.2 (right of downwind) — keduanya
 * selalu dipertahankan sebagai sumber berbeda; TIDAK ADA titik tengah /
 * rata-rata koordinat maupun rata-rata waktu sunset di modul ini.
 *
 * Ketentuan utama yang diimplementasikan:
 *  - Sunset Reference adalah KEPUTUSAN PLANNER per Search Facility (G.1 /
 *    G.2 / Both) — sistem TIDAK pernah memilih otomatis tanpa penugasan;
 *    referensi kosong = status "Sunset Reference Required" dan Daylight
 *    Hours Remaining final TIDAK dihasilkan (fail-closed, tanpa nilai rekaan).
 *  - Both Datum Points: kedua sunset dihitung TERPISAH; yang lebih awal
 *    dipakai sebagai batas daylight default — KEBIJAKAN KONSERVATIF
 *    APLIKASI, bukan formula pemilihan sunset yang ditentukan eksplisit
 *    oleh IAMSAR (keterangan selalu ditampilkan; planner dapat memeriksa).
 *  - Two separate point datums / line datum (Widely Diverging Datums):
 *    G.1 dan G.2 tetap dua titik terpisah (dua endpoint line); pemilihan
 *    mengikuti penugasan aktual planner lewat referensi di atas — line
 *    datum yang mencakup seluruh area memakai Both (sunset lebih awal).
 *  - Planner Override: koordinat referensi lain disimpan TERPISAH dari
 *    G.1/G.2 (nilai internal derajat desimal bertanda); koordinat asli
 *    Datum Worksheet tidak pernah ditimpa. Kunci global lama
 *    `zta.sunsetLat/Lng` (input area pencarian / ekstraksi AI) dipetakan
 *    secara TRANSPARAN sebagai sumber override global — status "Planner
 *    Override" + sumber selalu tampil (§3.6 koordinat representatif lain).
 *  - Sunset dihitung NOAA (modul sunset.ts — Meeus low-precision, zenith
 *    90.833°) untuk TANGGAL KEDATANGAN LOKAL fasilitas (opDate + offset
 *    hari ETA — pergantian hari transit ikut dihitung, §4); zona waktu
 *    lokal lokasi pencarian eksplisit.
 *
 * Modul ini MURNI (tanpa React/store) dan dipakai BERSAMA oleh assembler
 * engine Zta (`iamsarFormState.ztaColumnInputs`) dan panel tampilan —
 * satu sumber logika agar nilai tidak bisa berbeda (single source of truth).
 */

import { computeSunsetLocal } from '@/methods/iamsar/sunset';

/** Referensi datum sunset per Search Facility — '' = belum ditentukan. */
export type ZtaSunsetRef = '' | 'G1' | 'G2' | 'BOTH';

/** Opsi select Sunset Reference (label sesuai spec §3). */
export const ZTA_SUNSET_REF_OPTIONS: ReadonlyArray<{ value: ZtaSunsetRef; label: string }> = [
  { value: '', label: '— pilih referensi datum (wajib oleh planner) —' },
  { value: 'G1', label: 'G.1 — Left of Downwind' },
  { value: 'G2', label: 'G.2 — Right of Downwind' },
  { value: 'BOTH', label: 'Both Datum Points — G.1 dan G.2' },
];

/** Normalisasi nilai store → referensi sah ('' bila kosong/tak dikenal). */
export function normalizeZtaSunsetRef(raw: string): ZtaSunsetRef {
  const s = raw.trim().toUpperCase();
  return s === 'G1' || s === 'G2' || s === 'BOTH' ? s : '';
}

export interface ZtaDatumPoint {
  lat: number;
  lng: number;
}

/** Pasangan koordinat Datum Worksheet (bagian G) — dua titik TERPISAH. */
export interface ZtaDatumPair {
  /** G.1 — left of downwind (signed derajat desimal). */
  g1: ZtaDatumPoint | null;
  /** G.2 — right of downwind (signed derajat desimal). */
  g2: ZtaDatumPoint | null;
}

/** Planner Override tersimpan (nilai internal signed DD — data terpisah). */
export interface ZtaSunsetOverride {
  lat: number;
  lng: number;
  /** Format koordinat saat override dikonfirmasi (provenance tampilan). */
  fmt: string;
}

/** Hasil sunset NOAA pada satu titik datum untuk satu tanggal kedatangan. */
export interface ZtaPointSunsetInfo {
  point: ZtaDatumPoint | null;
  /** Tanggal kalender lokal kedatangan yang dipakai (YYYY-MM-DD). */
  dateIso: string;
  /** Sunset lokal (jam desimal) — null bila gagal (fail-closed). */
  sunsetH: number | null;
  /** Alasan kegagalan / catatan metode. */
  note: string;
}

export type ZtaDatumUsedSource =
  | 'G.1 (left of downwind)'
  | 'G.2 (right of downwind)'
  | 'Both — sunset lebih awal (kebijakan aplikasi)'
  | 'Planner Override'
  | null;

export interface ZtaFacilityDatumResolution {
  /** Referensi terpilih ('' = Sunset Reference Required). */
  ref: ZtaSunsetRef;
  /** true → planner WAJIB menentukan referensi dulu (tidak ada pilihan otomatis). */
  refRequired: boolean;
  /** Override per fasilitas terpasang (disimpan terpisah dari G.1/G.2). */
  overrideApplied: boolean;
  /** true → override berasal dari kunci global lama zta.sunsetLat/Lng. */
  overrideFromGlobal: boolean;
  /** Koordinat efektif yang dipakai NOAA (null bila belum tersedia). */
  usedPoint: ZtaDatumPoint | null;
  /** Sumber koordinat efektif (transparansi §9/§36). */
  usedSource: ZtaDatumUsedSource;
  /** Sunset G.1 (dihitung bila relevan untuk referensi ini). */
  g1: ZtaPointSunsetInfo | null;
  /** Sunset G.2 (dihitung bila relevan untuk referensi ini). */
  g2: ZtaPointSunsetInfo | null;
  /** Sunset TERPILIH untuk batas daylight (min dari kedua titik bila Both). */
  selectedSunsetH: number | null;
  /** Tanggal kedatangan lokal terpakai untuk sunset terpilih. */
  selectedDateIso: string;
  /** Catatan transparansi (kebijakan Both, override, koordinat hilang). */
  notes: string[];
}

/** Sunset NOAA satu titik pada tanggal kedatangan — fail-closed. */
function sunsetAtPoint(
  point: ZtaDatumPoint | null,
  dateIso: string,
  tzOffsetHours: number,
): ZtaPointSunsetInfo {
  if (!point) {
    return { point: null, dateIso, sunsetH: null, note: 'Koordinat belum tersedia.' };
  }
  const res = computeSunsetLocal(dateIso, point.lat, point.lng, tzOffsetHours);
  if (res.localHours === null) {
    return { point, dateIso, sunsetH: null, note: res.reason };
  }
  return {
    point,
    dateIso,
    sunsetH: res.localHours,
    note: `Sunset NOAA (zenith 90.833°) ${dateIso} @ ${point.lat.toFixed(4)}, ${point.lng.toFixed(4)} UTC${tzOffsetHours >= 0 ? '+' : ''}${tzOffsetHours}`,
  };
}

/**
 * Resolusi datum sunset SATU Search Facility (dipakai assembler engine &
 * panel — nilai dijamin identik):
 *
 * @param ref            referensi terpilih planner ('' = wajib pilih dulu)
 * @param pair           koordinat Datum Worksheet G.1/G.2 (dua titik terpisah)
 * @param override       override per fasilitas (signed DD — data terpisah)
 * @param globalOverride kunci global lama zta.sunsetLat/Lng bila terisi —
 *                       dipetakan transparan sebagai Planner Override
 * @param dateIso        tanggal kalender lokal KEDATANGAN fasilitas
 * @param tzOffsetHours  zona waktu lokal lokasi pencarian (jam)
 */
export function resolveZtaFacilityDatum(
  ref: ZtaSunsetRef,
  pair: ZtaDatumPair,
  override: ZtaSunsetOverride | null,
  globalOverride: ZtaDatumPoint | null,
  dateIso: string,
  tzOffsetHours: number,
): ZtaFacilityDatumResolution {
  const notes: string[] = [];
  // Override efektif: per fasilitas > kunci global lama (transparan).
  let effOverride = override;
  let overrideFromGlobal = false;
  if (!effOverride && globalOverride) {
    effOverride = { lat: globalOverride.lat, lng: globalOverride.lng, fmt: '' };
    overrideFromGlobal = true;
    notes.push(
      'Planner Override — koordinat area pencarian global (input planner/ekstraksi AI pada zta.sunsetLat/Lng) dipakai sebagai koordinat referensi; G.1/G.2 Datum Worksheet tetap tersimpan dan tidak berubah.',
    );
  }
  if (override) {
    notes.push(
      'Planner Override — koordinat referensi lain per fasilitas dipakai untuk sunset; koordinat asli G.1/G.2 Datum Worksheet tetap tersimpan dan tidak berubah.',
    );
  }

  // §3.4 — referensi belum ditentukan: TIDAK memilih otomatis (bukan G.1,
  // bukan G.2, bukan Both); Daylight Hours Remaining final tidak dihasilkan.
  if (ref === '') {
    return {
      ref,
      refRequired: true,
      overrideApplied: false,
      overrideFromGlobal: false,
      usedPoint: null,
      usedSource: null,
      g1: null,
      g2: null,
      selectedSunsetH: null,
      selectedDateIso: dateIso,
      notes: [
        'Sunset Reference Required — tentukan referensi datum (G.1 / G.2 / Both Datum Points) sesuai Search Sub-area Designation dan penugasan Search Facility sebelum Daylight Hours Remaining dihitung.',
        ...notes,
      ],
    };
  }

  // Override terpasang → satu titik efektif (menggantikan koordinat G.1/G.2).
  if (effOverride) {
    const info = sunsetAtPoint({ lat: effOverride.lat, lng: effOverride.lng }, dateIso, tzOffsetHours);
    return {
      ref,
      refRequired: false,
      overrideApplied: true,
      overrideFromGlobal,
      usedPoint: info.point,
      usedSource: 'Planner Override',
      // Sunset kedua titik asli TETAP tersedia untuk ditampilkan bila ref Both.
      g1: ref === 'BOTH' ? sunsetAtPoint(pair.g1, dateIso, tzOffsetHours) : null,
      g2: ref === 'BOTH' ? sunsetAtPoint(pair.g2, dateIso, tzOffsetHours) : null,
      selectedSunsetH: info.sunsetH,
      selectedDateIso: dateIso,
      notes: [...notes, ...(info.sunsetH === null ? [info.note] : [])],
    };
  }

  if (ref === 'G1') {
    const info = sunsetAtPoint(pair.g1, dateIso, tzOffsetHours);
    if (!pair.g1) {
      notes.push('Koordinat Datum G.1 belum tersedia — lengkapi Datum Worksheet bagian G (left of downwind).');
    }
    return {
      ref,
      refRequired: false,
      overrideApplied: false,
      overrideFromGlobal: false,
      usedPoint: info.point,
      usedSource: 'G.1 (left of downwind)',
      g1: info,
      g2: null,
      selectedSunsetH: info.sunsetH,
      selectedDateIso: dateIso,
      notes: [...notes, ...(info.sunsetH === null && pair.g1 ? [info.note] : [])],
    };
  }

  if (ref === 'G2') {
    const info = sunsetAtPoint(pair.g2, dateIso, tzOffsetHours);
    if (!pair.g2) {
      notes.push('Koordinat Datum G.2 belum tersedia — lengkapi Datum Worksheet bagian G (right of downwind).');
    }
    return {
      ref,
      refRequired: false,
      overrideApplied: false,
      overrideFromGlobal: false,
      usedPoint: info.point,
      usedSource: 'G.2 (right of downwind)',
      g1: null,
      g2: info,
      selectedSunsetH: info.sunsetH,
      selectedDateIso: dateIso,
      notes: [...notes, ...(info.sunsetH === null && pair.g2 ? [info.note] : [])],
    };
  }

  // BOTH — kedua titik dihitung TERPISAH; yang lebih awal dipakai sebagai
  // batas daylight default (kebijakan konservatif aplikasi — BUKAN formula
  // IAMSAR; planner memeriksa & mengonfirmasi). Rata-rata dilarang.
  const g1Info = sunsetAtPoint(pair.g1, dateIso, tzOffsetHours);
  const g2Info = sunsetAtPoint(pair.g2, dateIso, tzOffsetHours);
  const available: ZtaPointSunsetInfo[] = [g1Info, g2Info].filter(
    (x): x is ZtaPointSunsetInfo & { sunsetH: number } => x.sunsetH !== null,
  );
  if (!pair.g1) notes.push('Koordinat Datum G.1 belum tersedia — lengkapi Datum Worksheet bagian G (left of downwind).');
  if (!pair.g2) notes.push('Koordinat Datum G.2 belum tersedia — lengkapi Datum Worksheet bagian G (right of downwind).');
  let selected: number | null = null;
  let selectedNote: string | null = null;
  if (available.length === 2) {
    const earlier = g1Info.sunsetH !== null && g2Info.sunsetH !== null
      ? (g1Info.sunsetH <= g2Info.sunsetH ? g1Info : g2Info)
      : available[0];
    selected = earlier.sunsetH;
    selectedNote = `Both Datum Points — Sunset G.1 ${fmtH(g1Info.sunsetH)} dan G.2 ${fmtH(g2Info.sunsetH)} dihitung terpisah; sunset yang LEBIH AWAL (${fmtH(selected)}) dipakai sebagai batas daylight default. Penggunaan sunset lebih awal = kebijakan konservatif aplikasi, BUKAN formula pemilihan sunset yang ditentukan eksplisit IAMSAR — periksa dan konfirmasi referensi yang digunakan.`;
    if (!pair.g1 || !pair.g2) notes.push('Two separate point datums / line datum: G.1 dan G.2 diperlakukan dua titik terpisah (endpoint line) — tidak ada titik tengah.');
  } else if (available.length === 1) {
    selected = available[0].sunsetH;
    selectedNote = `Hanya sunset ${available[0].point === g1Info.point ? 'G.1' : 'G.2'} yang dapat dihitung pada tanggal ini (${fmtH(selected)}) — titik lain gagal/koordinatnya belum ada; tidak ada rata-rata.`;
  } else {
    selectedNote = 'Sunset kedua datum gagal dihitung (koordinat/tanggal tidak valid atau kondisi kutub) — daylight tidak dihasilkan (fail-closed).';
    notes.push(g1Info.sunsetH === null && g1Info.point ? g1Info.note : '');
    notes.push(g2Info.sunsetH === null && g2Info.point ? g2Info.note : '');
  }
  if (selectedNote) notes.push(selectedNote);
  return {
    ref,
    refRequired: false,
    overrideApplied: false,
    overrideFromGlobal: false,
    usedPoint: available.length > 0 ? available[0].point : null,
    usedSource: available.length > 0 ? 'Both — sunset lebih awal (kebijakan aplikasi)' : null,
    g1: g1Info,
    g2: g2Info,
    selectedSunsetH: selected,
    selectedDateIso: dateIso,
    notes: notes.filter((n) => n !== ''),
  };
}

/** Jam desimal → "HH:MM" (tampilan catatan; pembulatan ke menit). */
function fmtH(hours: number | null): string {
  if (hours === null || !Number.isFinite(hours)) return '—';
  const totalMin = Math.round(hours * 60);
  const hh = Math.floor(totalMin / 60) % 24;
  const mm = totalMin % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}
