/**
 * BRIDGE AI → FORM IAMSAR (profil IAMSAR): jalur TUNGGAL penerapan hasil
 * ekstraksi AI asisten ke store form asli IAMSAR (IamsarFormStore).
 *
 * - Panel chat memanggil emitIamsarAiFieldUpdate (via onApplyIamsarFields di
 *   page.tsx) dengan pasangan storeKey → nilai yang sudah divalidasi registry
 *   (src/lib/ai/tools/iamsarFields).
 * - Setiap instance IamsarFormChainTab yang ter-mount berlangganan update
 *   (merge ke state React; persist dilakukan effect store masing-masing).
 * - Bila tidak ada instance ter-mount, bridge tetap memperbarui localStorage
 *   (sar.iamsar.forms.v2) sehingga nilai tersedia saat form dibuka.
 *
 * Jalur ini TIDAK menyentuh state AusSAR — dua profil tetap terpisah total;
 * "wiring" hanya di dalam profil IAMSAR (AI → form IAMSAR).
 */
import { loadIamsarFormStore, saveIamsarFormStore, withIamsarStoreEdited, type IamsarFormStore } from './iamsarFormState';
import { basarnasClockZ, isBasarnasTimePhrase } from '@/methods/iamsar/forms/datumAutoFill';
import {
  aswNormalizeClockText,
  aswObsDisplay,
  buildAswIntervals,
  buildAswWorksheetRows,
  detectAswWindowMode,
  parseAswSourceWindData,
  toBasarnasDtgZ,
} from './iamsarAswIntervals';
import { parseDegText } from './iamsarWs1State';
import { formatBasarnasDateMmdd, parseSarTimeToHours, toBasarnasTimeFormat } from '@/methods/aussar/aswTime';
import { formatDmsDisplay } from '@/methods/iamsar/forms/overlay';

export interface IamsarAiFieldUpdate {
  /** Form tujuan (informasi/log) — nilai ditulis per storeKey global. */
  formId?: string;
  /** storeKey → nilai string hasil validasi registry. */
  values: Record<string, string>;
}

/**
 * Payload update ke form IAMSAR: 'merge' = hasil ekstraksi AI (nilai field
 * + provenance filledAt per storeKey); 'replace' = Save/Load Case profil
 * IAMSAR (pulihkan store penuh).
 */
export type IamsarAiUpdate =
  | { kind: 'merge'; formId?: string; values: Record<string, string>; filledAt?: Record<string, string> }
  | { kind: 'replace'; store: IamsarFormStore };

type IamsarAiListener = (update: IamsarAiUpdate) => void;
const listeners = new Set<IamsarAiListener>();

/** Berlangganan update AI (dipakai IamsarFormChainTab). Mengembalikan unsubscriber. */
export function onIamsarAiFieldUpdate(listener: IamsarAiListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function parseAltString(altStr: string): number | null {
  const s = altStr.trim().toLowerCase();
  if (!s) return null;
  if (s === 'surface' || s === 'sfc' || s === 'permukaan' || s === '0') return 0;
  const flMatch = s.match(/^fl\s*(\d+)$/);
  if (flMatch) return parseInt(flMatch[1], 10) * 100;
  const clean = s.replace(/ft|feet|\s/g, '').replace(/\./g, '').replace(',', '.');
  const n = parseFloat(clean);
  return Number.isFinite(n) ? n : null;
}

/**
 * Otomatis melengkapi interval midpoint (intFrom, intTo, kft) untuk form iamsar-awa
 * jika baris observasi ketinggian ada namun kolom interval/kft belum diisi.
 * Mengikuti instruksi resmi IAMSAR Vol II App. K-11 (midpoint antar level).
 */
export function autoEnrichIamsarAwaIntervals(
  inputValues: Record<string, string>,
  existingValues: Record<string, string> = {},
): Record<string, string> {
  const result = { ...inputValues };

  interface RowMeta {
    r: number;
    altFt: number;
  }
  const rows: RowMeta[] = [];
  for (let r = 1; r <= 8; r++) {
    const altStr = result[`awa.A.1-r${r}-alt`] ?? existingValues[`awa.A.1-r${r}-alt`] ?? '';
    const dirStr = result[`awa.A.1-r${r}-dir`] ?? existingValues[`awa.A.1-r${r}-dir`] ?? '';
    const spdStr = result[`awa.A.1-r${r}-spd`] ?? existingValues[`awa.A.1-r${r}-spd`] ?? '';
    if (!altStr && !dirStr && !spdStr) continue;
    const parsedAlt = parseAltString(altStr);
    if (parsedAlt !== null) {
      rows.push({ r, altFt: parsedAlt });
    }
  }

  if (rows.length < 2) return result;

  rows.sort((a, b) => a.altFt - b.altFt);

  for (let i = 0; i < rows.length; i++) {
    const { r, altFt } = rows[i];
    const existingFrom = result[`awa.A.1-r${r}-intFrom`] ?? existingValues[`awa.A.1-r${r}-intFrom`];
    const existingTo = result[`awa.A.1-r${r}-intTo`] ?? existingValues[`awa.A.1-r${r}-intTo`];
    const existingKft = result[`awa.A.1-r${r}-kft`] ?? existingValues[`awa.A.1-r${r}-kft`];

    // Bila interval atau kft sudah diisi eksplisit, pertahankan
    if ((existingFrom && existingTo) || existingKft) continue;

    let lowFt = altFt;
    let highFt = altFt;

    if (i === 0) {
      const nextAlt = rows[i + 1].altFt;
      lowFt = altFt;
      highFt = (altFt + nextAlt) / 2;
    } else if (i === rows.length - 1) {
      const prevAlt = rows[i - 1].altFt;
      lowFt = (prevAlt + altFt) / 2;
      highFt = altFt;
    } else {
      const prevAlt = rows[i - 1].altFt;
      const nextAlt = rows[i + 1].altFt;
      lowFt = (prevAlt + altFt) / 2;
      highFt = (altFt + nextAlt) / 2;
    }

    const kft = (highFt - lowFt) / 1000;
    if (kft > 0) {
      result[`awa.A.1-r${r}-intFrom`] = String(Math.round(highFt));
      result[`awa.A.1-r${r}-intTo`] = String(Math.round(lowFt));
      result[`awa.A.1-r${r}-kft`] = Number.isInteger(kft) ? String(kft) : kft.toFixed(1);
    }
  }

  return result;
}

/**
 * Otomatis melengkapi interval ASW (K-19) bila model hanya mengirim
 * time/dir/spd tanpa intFrom/intTo. Tanpa ini engine ASW tidak menghitung
 * kontribusi (jam interval kosong) → ASW, WC, TWC, Datum, dan peta tidak
 * terisi.
 *
 * PRIORITAS (permintaan operator — "penghitungan time interval harusnya
 * dimulai dari distress time dan diakhiri datum time"): bila waktu
 * distress & datum tersedia (isian AI/store, format apa pun — parser
 * Basarnas/liberal), baris DIPOTONG per jendela observasi sinkoptik gaya
 * profil AusSAR — baris pertama mulai tepat di jam distress, baris
 * terakhir berakhir tepat di jam datum (ujung parsial), sehingga Σ jam
 * (D) = durasi distress→datum PERSIS. Angin diikat ulang per jam
 * observasi jendela (alignment monotone — sama dengan panel ASW).
 *
 * Interval antar-observasi (blok penuh 0000–0600 …) hanya FALLBACK bila
 * distress/datum tidak tersedia atau tidak bisa diparse.
 */
export function autoEnrichIamsarAswIntervals(
  inputValues: Record<string, string>,
  existingValues: Record<string, string> = {},
): Record<string, string> {
  const result = { ...inputValues };
  const rows: Array<{ r: number; obsTime: string; dir: string; spd: string }> = [];
  for (let r = 1; r <= 8; r += 1) {
    const time = result[`asw.A.1-r${r}-time`] ?? existingValues[`asw.A.1-r${r}-time`] ?? '';
    const dir = result[`asw.A.1-r${r}-dir`] ?? existingValues[`asw.A.1-r${r}-dir`] ?? '';
    const spd = result[`asw.A.1-r${r}-spd`] ?? existingValues[`asw.A.1-r${r}-spd`] ?? '';
    // An AI row can contain valid wind values while its observation-time
    // cell is absent/unparseable. Keep it by source row so the UI's generated
    // HHMM label does not make us discard row-1 wind data during alignment.
    if (dir.trim() !== '' || spd.trim() !== '') rows.push({ r, obsTime: time, dir, spd });
  }
  if (rows.length === 0) return result;

  // ── Prioritas: potong jendela distress→datum ─────────────────────────
  const distress = (result['asw.distressTime'] ?? existingValues['asw.distressTime'] ?? '').trim();
  const datum = (result['asw.datumTime'] ?? existingValues['asw.datumTime'] ?? '').trim();
  if (distress && datum) {
    const surface = rows.filter((row) => row.obsTime.trim() && row.dir.trim() && row.spd.trim()).map((row) => ({
      obsTime: row.obsTime,
      windDirFrom: parseFloat(row.dir) || 0,
      windSpeedKts: parseFloat(row.spd) || 0,
    }));
    const modeRaw = (result['asw.obsIntervalMode'] ?? existingValues['asw.obsIntervalMode'] ?? '').trim();
    const effMode = modeRaw === '3h' || modeRaw === '6h' ? modeRaw : detectAswWindowMode(surface);
    const winRows = buildAswWorksheetRows(surface, distress, datum, effMode);
    if (winRows) {
      // Angin diikat ulang per JAM OBSERVASI jendela — teks asli AI dipakai
      // apa adanya ("070" tetap 3 digit, template K-19), persis perilaku
      // panel ASW saat "Potong Jendela".
      const windByObs = new Map<string, { dir: string; spd: string }>();
      const windBySourceRow = new Map<number, { dir: string; spd: string }>();
      rows.forEach((row) => {
        const t = aswNormalizeClockText(row.obsTime) ?? row.obsTime.trim();
        const wind = { dir: row.dir, spd: row.spd };
        if (t && parseSarTimeToHours(row.obsTime)) windByObs.set(t, wind);
        else windBySourceRow.set(row.r, wind);
      });
      for (let r = 1; r <= 8; r += 1) {
        const wr = winRows[r - 1];
        if (wr) {
          result[`asw.A.1-r${r}-time`] = wr.timeObs;
          result[`asw.A.1-r${r}-intFrom`] = wr.intFrom;
          result[`asw.A.1-r${r}-intTo`] = wr.intTo;
          result[`asw.A.1-r${r}-hours`] = String(wr.hours);
          const w = windByObs.get(wr.timeObs) ?? windBySourceRow.get(r);
          result[`asw.A.1-r${r}-dir`] = w?.dir ?? '';
          result[`asw.A.1-r${r}-spd`] = w?.spd ?? '';
        } else {
          for (const c of ['time', 'intFrom', 'intTo', 'hours', 'dir', 'spd']) {
            result[`asw.A.1-r${r}-${c}`] = '';
          }
        }
      }
      // Banner panel ASW = pilihan yang benar-benar dipakai memotong.
      result['asw.obsIntervalMode'] = effMode;
      return result;
    }
  }

  // ── Fallback: interval antar-observasi (blok penuh, perilaku lama) ──
  const intervals = buildAswIntervals(rows);
  if (intervals.length !== rows.length) return result;
  rows.forEach((row, i) => {
    const iv = intervals[i]!;
    const fromKey = `asw.A.1-r${row.r}-intFrom`;
    const toKey = `asw.A.1-r${row.r}-intTo`;
    if (!(result[fromKey] ?? existingValues[fromKey])) result[fromKey] = iv.intFrom;
    if (!(result[toKey] ?? existingValues[toKey])) result[toKey] = iv.intTo;
  });
  return result;
}

/**
 * SEED DEFAULT PANDUAN TPE (Total probable error of position, K-31) pada
 * update rantai Datum: bila operator/AI tidak mengisi fix error/DR (soal
 * jarang memberinya), isi kotak worksheet dengan default yang DIIZINKAN
 * instruksi K-31 ("Tables N-1 and N-2 … may be used when more accurate
 * information is not available"): GPS 0.1 NM, DR rate 15% (Tabel N-3),
 * jarak DR 0 (posisi fix) — Total E form = nilai yang benar-benar dipakai
 * engine (aturan MB = form = store = ekspor). Isian operator/AI yang sudah
 * ada TIDAK ditimpa (manual menang).
 */
export function seedIamsarTpeDefaults(
  inputValues: Record<string, string>,
  existingValues: Record<string, string> = {},
): Record<string, string> {
  const result = { ...inputValues };
  const seeds: Record<string, string> = {
    fixErrorNm: '0.1',
    drRatePct: '15',
    drDistanceNm: '0',
    facilityFixErrorNm: '0.1',
  };
  for (const [key, value] of Object.entries(seeds)) {
    if (result[key] !== undefined && result[key].trim() !== '') continue;
    if ((existingValues[key] ?? '').trim() !== '') continue;
    result[key] = value;
  }
  return result;
}

/**
 * SANITASI BARIS ASW (K-19) dari hasil ekstraksi AI — contoh pengisian
 * mengikuti profil AusSAR (permintaan operator):
 *  1. "Time of observation" → JAM observasi HHMM ("0000", "0600") — kolom
 *     ini BUKAN tanggal (tanggal kasus ada di header worksheet), persis
 *     worksheet ASW profil AusSAR. Tanpa ini teks panjang dari soal
 *     ("18 November 2026 00.00 WIB") tidak muat pada kotak.
 *  2. "Time interval" ujung from/to → "HHMM" empat digit ("0000"–"0600"),
 *     format apa pun dari model dinormalkan (aturan template, contoh
 *     0000 – 0600); interval kosong dilengkapi dari urutan jam observasi.
 *  3. "Number of hours" (A) dihitung engine dari interval dan ditampilkan
 *     resolver form (fallback) + panel hitung — kolom TIDAK kosong sesuai
 *     contoh pengisian AusSAR; isian manual tetap menang.
 * Nilai "time" lama yang diisi AI juga diheal (bukan isian manual — manual
 * selalu menang) agar store lama (termasuk label tanggal versi lama)
 * ikut membaik menjadi jam HHMM.
 */
export function sanitizeIamsarAswRows(
  inputValues: Record<string, string>,
  existingValues: Record<string, string> = {},
  aiFilled: Record<string, string> = {},
): Record<string, string> {
  const result = { ...inputValues };
  const sourceKey = 'asw.sourceWindData';
  const sourceRaw = result[sourceKey] ?? existingValues[sourceKey] ?? '';
  if (sourceRaw) {
    result[sourceKey] = sourceRaw;
    const sourceRows = parseAswSourceWindData(sourceRaw);
    const distress = result['asw.distressTime'] ?? existingValues['asw.distressTime'] ?? '';
    const datum = result['asw.datumTime'] ?? existingValues['asw.datumTime'] ?? '';
    const modeRaw = result['asw.obsIntervalMode'] ?? existingValues['asw.obsIntervalMode'];
    const mode = modeRaw === '3h' || modeRaw === '6h' ? modeRaw : undefined;
    const rebuilt = sourceRows.length >= 2 && distress && datum
      ? buildAswWorksheetRows(sourceRows, distress, datum, mode)
      : null;
    if (rebuilt) {
      for (let r = 1; r <= 8; r += 1) {
        const row = rebuilt[r - 1];
        result[`asw.A.1-r${r}-time`] = row?.timeObs ?? '';
        result[`asw.A.1-r${r}-intFrom`] = row?.intFrom ?? '';
        result[`asw.A.1-r${r}-intTo`] = row?.intTo ?? '';
        result[`asw.A.1-r${r}-hours`] = row ? String(row.hours) : '';
        result[`asw.A.1-r${r}-dir`] = row?.windDirFrom === null || row?.windDirFrom === undefined ? '' : String(row.windDirFrom);
        result[`asw.A.1-r${r}-spd`] = row?.windSpeedKts === null || row?.windSpeedKts === undefined ? '' : String(row.windSpeedKts);
      }
      if (!modeRaw) result['asw.obsIntervalMode'] = detectAswWindowMode(sourceRows);
      return result;
    }
  }
  for (let r = 1; r <= 8; r += 1) {
    const timeKey = `asw.A.1-r${r}-time`;
    const fromKey = `asw.A.1-r${r}-intFrom`;
    const toKey = `asw.A.1-r${r}-intTo`;
    // (1) Ujung interval yang dikirim model → HHMM empat digit.
    for (const key of [fromKey, toKey]) {
      const raw = result[key];
      if (raw === undefined) continue;
      const norm = aswNormalizeClockText(raw);
      if (norm) result[key] = norm;
    }
    // (3) Number of hours baris (A) tidak ditulis ke store di sini — engine
    //     aswK19 menghitung dari interval; resolver form + panel hitung
    //     menampilkannya (kolom A terisi, contoh pengisian profil AusSAR).
  }
  // (2) Interval kosong → dari urutan jam observasi (parser kini mengenali
  //     "0700", "0700 Z", tanggal lengkap, dll — bukan hanya "07.00").
  //     DIJALANKAN SEBELUM langkah (4): jam observasi masih format mentah
  //     sehingga parseable.
  const enriched = autoEnrichIamsarAswIntervals(result, existingValues);
  // (4) Time of observation → JAM observasi HHMM (bukan tanggal — contoh
  //     pengisian profil AusSAR). Nilai baru dari model dinormalkan; nilai
  //     lama diheal HANYA bila sebelumnya diisi AI (isian manual selalu
  //     menang). Store lama ber-label tanggal "18 November" ikut pulih
  //     menjadi jam HHMM karena parser jam-nya tetap terbaca.
  for (let r = 1; r <= 8; r += 1) {
    const timeKey = `asw.A.1-r${r}-time`;
    const rawNew = enriched[timeKey];
    const rawOld = existingValues[timeKey];
    const source = rawNew !== undefined && rawNew.trim() !== '' ? rawNew : aiFilled[timeKey] ? rawOld : undefined;
    if (source !== undefined && source.trim() !== '') {
      const display = aswObsDisplay(source);
      if (display) enriched[timeKey] = display;
    }
  }
  return enriched;
}

/**
 * ADW part B dipakai DUA KALI (pass 1 pesawat / pass 2 parasut): registry
 * memakai kunci generik `adw.pass.B.x` (satu kotak pada halaman asli), tetapi
 * engine membaca `adw.p1.B.x` / `adw.p2.B.x`. Tanpa pemetaan ini isian AI ADW
 * menulis ke kunci mati (bug nyata: worksheet ADW terisi di layar tetapi
 * B.3–B.14 tidak pernah terhitung). Pass tujuan = nilai 'adw.pass' terbaru
 * (dari update, lalu store, default 'p1') — jalur manual form sudah menulis
 * ke kunci pass aktif sehingga tidak diubah.
 */
export function remapIamsarAdwPassKeys(
  inputValues: Record<string, string>,
  existingValues: Record<string, string> = {},
): Record<string, string> {
  if (!Object.keys(inputValues).some((k) => k.startsWith('adw.pass.'))) return inputValues;
  const pass = (inputValues['adw.pass'] ?? existingValues['adw.pass'] ?? 'p1') === 'p2' ? 'p2' : 'p1';
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(inputValues)) {
    if (key.startsWith('adw.pass.')) {
      out[key.replace('adw.pass.', `adw.${pass}.`)] = value;
    } else {
      out[key] = value;
    }
  }
  return out;
}

/**
 * SANITASI FORMAT A.1/C.2/C.11 ADW dari hasil ekstraksi AI (permintaan
 * operator — anti double): huruf Z SUDAH tercetak pada template → nilai jam
 * HARUS HHMM murni (Z/"Z"/zona apa pun dibuang); tanggal HARUS label Basarnas
 * "17 Nov 2026" TANPA jam (jam diketik ke kotak berikutnya). Konversi zona
 * (mis. AI kirim "17 Nov 2026 15.56 WIT" pada jam) memakai toBasarnasTimeFormat
 * — modul yang SAMA dengan tab Hitung Dasar.
 */
export function sanitizeIamsarAdwDateTime(
  inputValues: Record<string, string>,
  existingValues: Record<string, string> = {},
): Record<string, string> {
  const out = { ...inputValues };
  // Kotak "Date/time" lampiran L (id.dateTime — tanggal-jam DATUM, kunci
  // bersama L-1/L-4/L-7): format apa pun dari AI/operator → DTG Basarnas
  // PENUH "MMDD.HHMM Z" (bukan MMDD saja seperti kunci *-date, bukan HHMM
  // saja seperti kotak jam — kotak ini memuat tanggal + jam datum).
  const dtRaw = out['id.dateTime'];
  if (dtRaw !== undefined && dtRaw.trim() !== '') {
    // FRASA DDG (permintaan operator "isikan waktu saja"): "TW 1115 0700 Z"
    // → "0700 Z" — "TW 1115" adalah Time Word, BUKAN tanggal (parser DTG
    // lama salah membaca "1115" sebagai MMDD). Tanggal diambil derivasi
    // worksheet hulu (deriveIamsarHeaderDateMmdd).
    const dtg = isBasarnasTimePhrase(dtRaw.trim())
      ? (basarnasClockZ(dtRaw.trim()) ?? toBasarnasDtgZ(dtRaw.trim()))
      : toBasarnasDtgZ(dtRaw.trim());
    if (dtg) out['id.dateTime'] = dtg;
  }
  const timeKeys = [
    'adw.A.1-time',
    'adw.C.2-time',
    'adw.C.11-time',
    'datum.A.2-time',
    'datum.B.1-time',
  ];
  for (const key of timeKeys) {
    const raw = out[key];
    if (raw === undefined) continue;
    const text = raw.trim();
    if (!text) continue;
    // 1) "0656 Z" / "0656Z" / "06.56 UTC" / "06:56 GMT" → sudah UTC → HHMM
    //    murni (huruf Z SUDAH tercetak di template — jangan double).
    const utcMarked = /^(\d{1,2})[.:]?(\d{2})\s*(?:Z|UTC|GMT)$/i.exec(text);
    if (utcMarked) {
      out[key] = `${utcMarked[1].padStart(2, '0')}${utcMarked[2]}`;
      continue;
    }
    // 2) HHMM murni / H.MM tanpa zona apa pun → buang pemisah saja.
    if (/^\d{1,2}[.:]\d{2}$/.test(text)) {
      out[key] = text.replace(/[.:]/, '').padStart(4, '0');
      continue;
    }
    if (/^\d{4}$/.test(text)) {
      out[key] = text;
      continue;
    }
    // 3) Ada jam+zona lain (WIB/WITA/WIT/UTC+9/G/H/I) atau tanggal+jam →
    //    konversi ke UTC memakai modul Hitung Dasar yang sama.
    const fallbackDate = out[key.replace('-time', '-date')] ?? existingValues[key.replace('-time', '-date')] ?? '';
    const norm = toBasarnasTimeFormat(text, fallbackDate);
    if (norm) out[key] = norm.slice(-4);
  }
  const dateKeys = [
    'adw.A.1-date',
    'adw.C.2-date',
    'adw.C.11-date',
    'datum.A.2-date',
    'datum.B.1-date',
    // Identitas header worksheet (L-7 dkk. — permintaan operator): tanggal
    // kasus format apa pun dari soal/AI → Basarnas MMDD ("27 Maret" → "0327").
    'id.date',
  ];
  for (const key of dateKeys) {
    const raw = out[key];
    if (raw === undefined) continue;
    const text = raw.trim();
    if (!text) continue;
    // Format tanggal kotak worksheet = Basarnas MMDD numerik (permintaan
    // operator: 27 Maret → "0327") — konsisten dengan pasangan MMDD.HHMM Z.
    const mmdd = formatBasarnasDateMmdd(text);
    if (mmdd) out[key] = mmdd;
  }
  return out;
}

/** Kunci store yang berisi KOORDINAT (input worksheet) — lat/lng/varian form L. */
export function isIamsarCoordinateKey(key: string): boolean {
  return (
    key === 'lat' ||
    key === 'lng' ||
    /(?:^|-)lat$/i.test(key) ||
    /(?:^|-)lng$/i.test(key) ||
    /(?:left|right)(?:Lat|Lng)$/i.test(key) ||
    /(?:^|\.)lat$/.test(key) ||
    /(?:^|\.)lng$/.test(key)
  );
}

/**
 * Muat store form IAMSAR + SEMBUHkan nilai lama (heal on load):
 *  1. Koordinat lama (desimal bertanda / format lain dari sesi sebelumnya)
 *     → DMS kanonik ber-belahan ("06° 30' 50\" S") sehingga lingkaran
 *     belahan N/S–E/W worksheet selalu SESUAI koordinat.
 *  2. "Time of observation" ASW versi lama (label tanggal "18 November" /
 *     teks soal utuh "18 November 2026 00.00 WIB") → jam observasi HHMM —
 *     contoh pengisian profil AusSAR. Hanya kunci yang diisi AI (aiFilled);
 *     isian manual operator tidak pernah disentuh.
 *  3. Kotak "Date/time" lampiran L versi lama (kunci per form zta/wdd/ea
 *     .dateTime — sering teks bebas "19 November 2026 07.00") → kunci
 *     bersama id.dateTime format Basarnas "MMDD.HHMM Z" (migrasi senyap —
 *     kotak L-1/L-4/L-7 tetap berisi nilai yang sudah pernah diisi).
 * Store disimpan ulang hanya bila ada perubahan (sekali — bulir berikutnya
 * sudah kanonik).
 */
export function loadSanitizedIamsarFormStore(): IamsarFormStore {
  const store = loadIamsarFormStore();
  const healedCoords = sanitizeIamsarCoordinates(store.values);
  const healedTimes = healIamsarAswObsTimes(healedCoords, store.aiFilled ?? {});
  // null = langkah heal itu tidak mengubah apa pun → pakai hasil langkah sebelumnya.
  const healedBase = healedTimes ?? healedCoords;
  const healedLegacy = healIamsarLegacyDateTime(healedBase);
  const healed = healedLegacy ?? healedBase;
  if (Object.keys(healed).some((k) => healed[k] !== store.values[k])) {
    const healedStore = { ...store, values: healed };
    saveIamsarFormStore(healedStore);
    return healedStore;
  }
  return store;
}

/**
 * Heal on load khusus kolom "Time of observation" worksheet ASW (K-19):
 * nilai lama berupa label tanggal ("18 November") atau teks soal utuh
 * ("18 November 2026 00.00 WIB") diubah ke jam observasi HHMM ("0000") —
 * kolom ini BUKAN tanggal (contoh pengisian profil AusSAR). Hanya kunci
 * yang sebelumnya diisi AI (aiFilled) yang diheal; null bila tidak ada
 * perubahan (pemanggil mempertahankan store lama).
 */
function healIamsarAswObsTimes(
  values: Record<string, string>,
  aiFilled: Record<string, string> = {},
): Record<string, string> | null {
  let changed = false;
  const out = { ...values };
  for (let r = 1; r <= 8; r += 1) {
    const key = `asw.A.1-r${r}-time`;
    const raw = out[key];
    if (raw === undefined || raw.trim() === '' || !aiFilled[key]) continue;
    const display = aswObsDisplay(raw);
    if (display && display !== raw) {
      out[key] = display;
      changed = true;
    }
  }
  return changed ? out : null;
}

/**
 * Migrasi kotak "Date/time" lampiran L versi lama → kunci bersama id.dateTime
 * (heal on load): kunci per form zta.dateTime / wdd.dateTime / ea.dateTime
 * (sering berisi teks bebas "19 November 2026 07.00" dari isian AI versi
 * lama) dipetakan ke id.dateTime format Basarnas "MMDD.HHMM Z" — sekali saja
 * (id.dateTime yang sudah terisi tidak pernah ditimpa). Null bila tidak ada
 * yang bisa dimigrasi.
 */
export function healIamsarLegacyDateTime(
  values: Record<string, string>,
): Record<string, string> | null {
  if ((values['id.dateTime'] ?? '').trim() !== '') return null;
  for (const legacy of ['ea.dateTime', 'wdd.dateTime', 'zta.dateTime']) {
    const raw = (values[legacy] ?? '').trim();
    if (!raw) continue;
    const dtg = toBasarnasDtgZ(raw);
    if (dtg) return { ...values, 'id.dateTime': dtg };
  }
  return null;
}

/**
 * Normalisasi KOORDINAT hasil ekstraksi AI → DMS kanonik worksheet IAMSAR
 * ("06° 30' 50\" S") — format/zona/apapun dari soal dikonversi memakai parser
 * koordinat yang sama dengan tab Hitung Dasar (parseDegText menerima desimal,
 * DM, dan DMS ber-simbol). Huruf belahan ikut tersimpan (overlay worksheet
 * menampilkan TANPA huruf — belahan cukup dilingkari pada template).
 */
export function sanitizeIamsarCoordinates(
  inputValues: Record<string, string>,
): Record<string, string> {
  const out = { ...inputValues };
  for (const [key, raw] of Object.entries(out)) {
    if (!isIamsarCoordinateKey(key)) continue;
    const text = raw?.trim();
    if (!text) continue;
    const axis: 'lat' | 'lng' = key.toLowerCase().endsWith('lat') ? 'lat' : 'lng';
    const deg = parseDegText(text);
    if (deg === null) continue; // biarkan apa adanya (sedang diketik / tak valid)
    const dms = formatDmsDisplay(deg, axis);
    out[key] = `${dms.text} ${dms.hemi}`;
  }
  return out;
}

/**
 * Terapkan nilai hasil ekstraksi AI ke store form IAMSAR: persist ke
 * localStorage lebih dulu (aman bila tidak ada form ter-mount), lalu
 * broadcast ke semua instance form yang aktif. Provenance dicatat: setiap
 * storeKey yang diisi AI ditandai di `aiFilled` (ISO waktu) — suntingan
 * manual di form MENGHAPUS tanda itu (manual menang).
 */
export function emitIamsarAiFieldUpdate(update: IamsarAiFieldUpdate): void {
  if (!update.values || Object.keys(update.values).length === 0) return;
  const store = loadIamsarFormStore();
  if (Object.prototype.hasOwnProperty.call(update.values, 'id.searchObject')) {
  }
  const keys = Object.keys(update.values);
  let valuesToMerge = sanitizeIamsarAdwDateTime(update.values, store.values);
  // Koordinat apa pun dari AI → DMS kanonik (konversi = modul Hitung Dasar).
  valuesToMerge = sanitizeIamsarCoordinates(valuesToMerge);
  if (update.formId === 'iamsar-awa' || keys.some((k) => k.startsWith('awa.A.1-'))) {
    valuesToMerge = autoEnrichIamsarAwaIntervals(valuesToMerge, store.values);
  } else if (update.formId === 'iamsar-asw' || keys.some((k) => k.startsWith('asw.A.1-'))) {
    valuesToMerge = sanitizeIamsarAswRows(valuesToMerge, store.values, store.aiFilled ?? {});
  }
  if (update.formId === 'iamsar-adw' || keys.some((k) => k.startsWith('adw.pass.'))) {
    valuesToMerge = remapIamsarAdwPassKeys(valuesToMerge, store.values);
  }
  // Rantai Datum terpengaruh update posisi/interval/arus/leeway/Total E →
  // kotak Total E yang kosong diisi default panduan (K-31) agar form =
  // engine (hasil penghitungan konsisten tergambar di peta).
  if (
    ['iamsar-k13-datum', 'iamsar-total-e', 'iamsar-twc', 'iamsar-lw', 'iamsar-wc'].includes(update.formId ?? '') ||
    keys.some((k) => /^(lat|lng|intervalHours|aswdVeKts|twc\.|lw\.|wc\.|fixErrorNm|drRatePct|drDistanceNm|facilityFixErrorNm)/.test(k))
  ) {
    valuesToMerge = seedIamsarTpeDefaults(valuesToMerge, store.values);
  }

  const now = new Date().toISOString();
  const filledAt: Record<string, string> = {};
  for (const key of Object.keys(valuesToMerge)) filledAt[key] = now;
  // Hasil ekstraksi AI = suntingan → kondisi bersih berakhir (pristine false).
  saveIamsarFormStore(withIamsarStoreEdited({
    ...store,
    values: { ...store.values, ...valuesToMerge },
    aiFilled: { ...(store.aiFilled ?? {}), ...filledAt },
  }));
  const payload: IamsarAiUpdate = { kind: 'merge', formId: update.formId, values: valuesToMerge, filledAt };
  for (const listener of [...listeners]) listener(payload);
}

/**
 * Save/Load Case profil IAMSAR: pulihkan store form PENUH dari kasus yang
 * dimuat (values + overrides + snapshots) — persist ke localStorage lebih
 * dulu (aman bila tidak ada form ter-mount), lalu broadcast 'replace' ke
 * semua instance form yang aktif. TIDAK menyentuh state AusSAR.
 */
export function emitIamsarFormStoreReplace(store: IamsarFormStore): void {
  // Kasus yang dimuat = data nyata → kondisi bersih berakhir (pristine false).
  const restored = withIamsarStoreEdited(store);
  saveIamsarFormStore(restored);
  if (Object.prototype.hasOwnProperty.call(restored.values, 'id.searchObject')) {
  }
  const payload: IamsarAiUpdate = { kind: 'replace', store: restored };
  for (const listener of [...listeners]) listener(payload);
}
