/**
 * RENCANA ISIAN KASUS IAMSAR (deterministik) — jembatan fakta soal → nilai
 * form asli App. K/L/M (storeKey registry).
 *
 * Mengapa modul ini ada:
 * - Alur AI profil IAMSAR sebelumnya hanya mensintesis form `iamsar-awa`
 *   (K-10). Form hilir (ADW, ASW, WC, TWC, LW, Datum, E) bergantung pada
 *   kemauan model memanggil `set_iamsar_fields` satu per satu, sehingga satu
 *   kasus nyata (PK-TAL) berhenti di AWA dan Datum/UPS/peta tidak tergambar.
 * - Modul ini mengisi HANYA nilai yang benar-benar dapat diturunkan dari fakta
 *   soal (atau default yang tercetak di instruksi IAMSAR). Nilai yang tidak
 *   diketahui dibiarkan kosong — TIDAK ada angka rekaan.
 *
 * Aturan (GEMINI.md §2/§3):
 * - ANGIN: arah DARI (°T), ARUS: arah KE (°T).
 * - TRUE = magnetic + variation (E ditambah, W dikurangi).
 * - WAKTU: string apa adanya + zona eksplisit; konversi WIB→UTC hanya untuk
 *   isian form yang meminta HHMM Z (A.1 ADW).
 * - Nilai default yang dipakai diberi tanda di `assumptions` (transparan).
 */
import type { CaseTextFacts } from './caseTextEnrich';
import { classifySarCaseKind } from './caseTextEnrich';
import { autoEnrichIamsarAwaIntervals } from '@/lib/sar/iamsarAiBridge';
import { figureN1Lookup } from '@/lib/sar/iamsarCaseGenerator';
import {
  aswObsDisplay,
  buildAswIntervals,
  buildAswWorksheetRows,
  composeBasarnasDtgText,
  computeAswFromRows,
  detectAswWindowMode,
} from '@/lib/sar/iamsarAswIntervals';
import { computeASW } from '@/lib/sar/sarCalculations';
import { normalizeAngle } from '@/lib/sar/geo';
import type { LatLng } from '@/lib/sar/geo';

export interface IamsarCasePlanEntry {
  formId: string;
  values: Record<string, string>;
  note?: string;
}

export interface IamsarCasePlan {
  entries: IamsarCasePlanEntry[];
  /** Nilai default/asumsi yang dipakai — ditampilkan agar transparan. */
  assumptions: string[];
  /** Fakta wajib yang tidak ditemukan (tidak diisi). */
  missing: string[];
}

const MONTHS: Record<string, number> = {
  januari: 1, februari: 2, maret: 3, april: 4, mei: 5, juni: 6, juli: 7,
  agustus: 8, september: 9, oktober: 10, november: 11, desember: 12,
  january: 1, february: 2, march: 3, may: 5, june: 6, july: 7, august: 8,
  october: 10, december: 12,
};


const ZONE_OFFSET_H: Record<string, number> = {
  WIB: 7, WITA: 8, WIT: 9, UTC: 0, GMT: 0, Z: 0,
};

interface ParsedDateTime {
  day: number;
  month: number;
  year: number;
  hour: number;
  minute: number;
  zone: string;
  /** Date dengan jam lokal soal (dipakai untuk selisih waktu, tanpa konversi). */
  local: Date;
}

/** "18 November 2026 13.50 WIB" → komponen tanggal/jam. */
export function parseIndoDateTime(raw: string): ParsedDateTime | null {
  const text = raw.replace(/\s+/g, ' ').trim();
  const monthPattern = Object.keys(MONTHS).join('|');
  const m = text.match(new RegExp(`(\\d{1,2})\\s+(${monthPattern})\\s+(\\d{4})`, 'i'));
  if (!m) return null;
  const day = parseInt(m[1], 10);
  const month = MONTHS[m[2].toLowerCase()];
  const year = parseInt(m[3], 10);
  const t = text.match(/(\d{1,2})[.:](\d{2})/);
  if (!t) return null;
  const hour = parseInt(t[1], 10);
  const minute = parseInt(t[2], 10);
  const zoneMatch = text.match(/\b(WIB|WITA|WIT|UTC|GMT|Z)\b/i);
  const zone = zoneMatch ? zoneMatch[1].toUpperCase() : 'WIB';
  if (![day, month, year, hour, minute].every((v) => Number.isFinite(v))) return null;
  const local = new Date(Date.UTC(year, month - 1, day, hour, minute));
  return { day, month, year, hour, minute, zone, local };
}

/** Konversi jam lokal soal → HHMM Z + label tanggal (A.1 ADW meminta Z). */
function toUtcHhmm(d: ParsedDateTime): { hhmm: string; mmdd: string } {
  const offset = ZONE_OFFSET_H[d.zone] ?? 7;
  const utc = new Date(d.local.getTime() - offset * 3_600_000);
  return {
    hhmm: `${String(utc.getUTCHours()).padStart(2, '0')}${String(utc.getUTCMinutes()).padStart(2, '0')}`,
    // Tanggal kotak worksheet = Basarnas MMDD numerik (27 Maret → "0327").
    mmdd: `${String(utc.getUTCMonth() + 1).padStart(2, '0')}${String(utc.getUTCDate()).padStart(2, '0')}`,
  };
}

/** Cari waktu kejadian (MAYDAY/DETRESFA) — bukan waktu RCC menerima informasi. */
export function resolveIncidentDateTime(facts: CaseTextFacts, text: string): ParsedDateTime | null {
  const candidates = facts.datumTimeCandidates?.value ?? [];
  const datum = facts.datumTime?.value ? parseIndoDateTime(facts.datumTime.value) : null;
  const eligible = candidates
    .filter((c) => !/kantor\s*sar|rcc|menerima\s+informasi/i.test(c.label))
    .map((c) => parseIndoDateTime(c.value))
    .filter((d): d is ParsedDateTime => d !== null)
    .filter((d) => !datum || d.local.getTime() < datum.local.getTime())
    .sort((a, b) => a.local.getTime() - b.local.getTime());
  if (eligible.length > 0) return eligible[0]!;

  const m = text.match(
    /(?:pada\s+tanggal|tanggal)\s+(\d{1,2}\s+\w+\s+\d{4})\s+pukul\s+(\d{1,2}[.:]\d{2})\s*(WIB|WITA|WIT|UTC|Z)?/i,
  );
  if (m) return parseIndoDateTime(`${m[1]} ${m[2]} ${m[3] ?? 'WIB'}`);
  return null;
}

/** Waktu datum (mulai pencarian) dari fakta soal. */
export function resolveDatumDateTime(facts: CaseTextFacts, text: string): ParsedDateTime | null {
  if (facts.datumTime?.value) {
    const parsed = parseIndoDateTime(facts.datumTime.value);
    if (parsed) return parsed;
  }
  const m = text.match(/(\d{1,2}\s+\w+\s+\d{4})\s+pukul\s+(\d{1,2}[.:]\d{2})\s*(WIB|WITA|WIT|UTC|Z)?\s*\(Datum\s+Time\)/i);
  if (m) return parseIndoDateTime(`${m[1]} ${m[2]} ${m[3] ?? 'WIB'}`);
  return null;
}

/** Selisih jam kejadian → datum (interval drift). */
export function driftIntervalHours(
  incident: ParsedDateTime | null,
  datum: ParsedDateTime | null,
): number | null {
  if (!incident || !datum) return null;
  const h = (datum.local.getTime() - incident.local.getTime()) / 3_600_000;
  return h > 0 && h <= 96 ? h : null;
}

/** Mapping teks objek → entri leeway resmi (Figure N-2/N-3). */
export function mapLeewayEntry(text: string): { entryId: string; errSub?: string } | null {
  const t = text.toLowerCase();
  const has = (re: RegExp) => re.test(t);
  if (has(/life\s*raft\s*(kapasitas\s*)?6|rakit\s*(penolong\s*)?6|liferaft[- ]6|aviation\s*\(4[–-]6/)) {
    return { entryId: 'n2-aviation-4-6-person-no-drogue' };
  }
  if (has(/life\s*raft|liferaft|rakit\s*penolong/)) {
    return { entryId: 'n2-no-ballast-canopy-unknown' };
  }
  if (has(/person\s*in\s*water|\bpiw\b|orang\s*di\s*air/)) {
    return { entryId: 'n2-piw-position-gear-unknown' };
  }
  if (has(/kapal\s*40\s*m|vessel\s*40/)) {
    return { entryId: 'n3-coastal-freighter' };
  }
  if (has(/perahu|boat|skiff/)) {
    return { entryId: 'n3-skiff-v-hull' };
  }
  return null;
}

/** Peta jenis alat navigasi → fix error Table N-1 (NM). GPS/GNSS = 0.1. */
export function mapFixErrorNm(text: string): number | null {
  const t = text.toLowerCase();
  if (/\bgps\b|\bgnss\b/.test(t)) return 0.1;
  if (/\bradar\b/.test(t)) return 1;
  if (/loran/.test(t)) return 1;
  return null;
}

/** True heading = magnetic + variation (E ditambah, W dikurangi). */
export function magneticToTrue(headingMagnetic: number, variation: { deg: number; dir: 'E' | 'W' }): number {
  return normalizeAngle(headingMagnetic + (variation.dir === 'E' ? variation.deg : -variation.deg));
}

function coordText(value: number): string {
  return String(Number(value.toFixed(6)));
}

/** Bangun rencana isian form IAMSAR dari fakta soal. */
export function buildIamsarCasePlan(facts: CaseTextFacts, text: string): IamsarCasePlan {
  const entries: IamsarCasePlanEntry[] = [];
  const assumptions: string[] = [];
  const missing: string[] = [];

  const incident = resolveIncidentDateTime(facts, text);
  const datum = resolveDatumDateTime(facts, text);
  const intervalH = driftIntervalHours(incident, datum);
  // ROUTING JENIS KASUS (permintaan operator):
  //  - Pesawat/Helikopter Lost Contact/MAYDAY/Distress → alur AWA + ADW,
  //    LKP worksheet Datum = hasil ADW point B.14 (derivasi otomatis).
  //  - Kapal tenggelam/mati mesin/Distress/butuh layanan SAR → LKP langsung
  //    ke worksheet Datum TANPA AWA/ADW.
  const caseKind = classifySarCaseKind(facts, text);

  // ── AWA (K-10) — HANYA kasus pesawat/helikopter ───────────────────
  if (caseKind === 'aircraft' && facts.windLayers?.value && facts.windLayers.value.length >= 2) {
    const awa: Record<string, string> = {};
    facts.windLayers.value.slice(0, 8).forEach((row, i) => {
      const r = i + 1;
      awa[`awa.A.1-r${r}-alt`] = row.altitudeFt === 0 ? 'Surface' : String(row.altitudeFt);
      awa[`awa.A.1-r${r}-dir`] = String(row.windDirFrom);
      awa[`awa.A.1-r${r}-spd`] = String(row.windSpeedKts);
    });
    entries.push({
      formId: 'iamsar-awa',
      values: autoEnrichIamsarAwaIntervals(awa),
      note: 'Angin atas per ketinggian dari teks soal; interval midpoint & kft dihitung otomatis.',
    });
  } else if (caseKind === 'vessel') {
    // Kasus kapal: worksheet AWA sengaja TIDAK diisi (permintaan operator —
    // LKP langsung ke Datum tanpa AWA/ADW); bukan data yang hilang.
    assumptions.push('Kasus kapal: worksheet AWA/ADW dilewati — LKP soal langsung dipakai worksheet Datum.');
  } else {
    missing.push('Tabel angin per ketinggian (≥2 baris) untuk AWA K-10');
  }

  // ── ASW (K-19) ──────────────────────────────────────────────────────
  const surface = facts.surfaceWindSeries?.value ?? [];
  let aswSpeed: number | null = null;
  if (surface.length >= 2) {
    const asw: Record<string, string> = {};
    // Contoh pengisian profil AusSAR (AusSAR Manual §4.7.59 — rata-rata angin
    // per periode sinkoptik "or part thereof"): rentang distress→datum
    // dipotong per jendela observasi, baris pertama mulai tepat di jam
    // distress, baris terakhir berakhir tepat di jam datum (ujung parsial),
    // dan angin dipasangkan per jam observasi jendela. Σ jam (D) = durasi
    // distress→datum persis.
    // Nilai tersimpan memakai FORMAT TANGGAL-WAKTU BASARNAS "MMDD.HHMM Z"
    // (permintaan operator — semua tanggal-waktu profil IAMSAR format
    // Basarnas); teks ini tetap diparse generator jendela (cabang Basarnas
    // parseSarTimeToHours) sehingga pemotongan baris tidak berubah.
    const distressText = incident ? composeBasarnasDtgText(incident) : null;
    const datumText = datum ? composeBasarnasDtgText(datum) : null;
    const winRows = buildAswWorksheetRows(surface, distressText, datumText);
    if (winRows) {
      for (const row of winRows) {
        asw[`asw.A.1-r${row.r}-time`] = row.timeObs;
        asw[`asw.A.1-r${row.r}-intFrom`] = row.intFrom;
        asw[`asw.A.1-r${row.r}-intTo`] = row.intTo;
        if (row.windDirFrom !== null) asw[`asw.A.1-r${row.r}-dir`] = String(row.windDirFrom);
        if (row.windSpeedKts !== null) asw[`asw.A.1-r${row.r}-spd`] = String(row.windSpeedKts);
      }
      // Pilihan jendela seperti profil AusSAR: waktu distress/datum + mode
      // "Per 6 Jam / Per 3 Jam" ikut tersimpan — panel perhitungan ASW
      // menampilkan banner pilihan ini dan memotong ulang baris saat planner
      // mengganti mode (perhitungan 6 jam ≠ 3 jam, jendela berbeda).
      asw['asw.distressTime'] = distressText!;
      asw['asw.datumTime'] = datumText!;
      asw['asw.obsIntervalMode'] = detectAswWindowMode(surface);
      const res = computeASW(
        winRows.map((row) => ({
          timeObs: row.timeObs,
          timeStart: row.intFrom,
          timeEnd: row.intTo,
          hours: row.hours,
          windDirFrom: row.windDirFrom ?? 0,
          windSpeed: row.windSpeedKts ?? 0,
        })),
      );
      if (res.totalHours > 0) aswSpeed = res.aswSpeed;
    } else {
      // Fallback: waktu distress/datum tidak bisa diparse — interval antar
      // observasi (blok penuh, perilaku lama).
      const intervals = buildAswIntervals(surface);
      surface.slice(0, 8).forEach((row, i) => {
        const r = i + 1;
        // Time of observation = JAM observasi HHMM (contoh pengisian profil
        // AusSAR — kolom ini bukan tanggal); teks soal apa pun dinormalkan
        // di sini supaya rencana = hasil bridge = worksheet.
        asw[`asw.A.1-r${r}-time`] = aswObsDisplay(row.obsTime ?? '') ?? row.obsTime ?? '';
        const iv = intervals[i];
        if (iv) {
          asw[`asw.A.1-r${r}-intFrom`] = iv.intFrom;
          asw[`asw.A.1-r${r}-intTo`] = iv.intTo;
        }
        asw[`asw.A.1-r${r}-dir`] = String(row.windDirFrom);
        asw[`asw.A.1-r${r}-spd`] = String(row.windSpeedKts);
      });
      const computed = computeAswFromRows(surface);
      if (computed) aswSpeed = computed.speedKts;
    }
    asw['asw.B.1'] = '5';
    asw['aswdVeKts'] = '0.3';
    assumptions.push('ASW B.1 ASWe = 5 kt dan B.2 ASWDVe = 0.3 kt (default instruksi K-20; soal tidak mencantumkan).');
    entries.push({
      formId: 'iamsar-asw',
      values: asw,
      note: winRows
        ? 'Angin permukaan dari teks soal; rentang distress→datum dipotong per jendela observasi sinkoptik (ujung pertama/terakhir parsial — contoh pengisian AusSAR); angin dipasangkan per jam observasi jendela; pilihan Interval BMKG "Per 6 Jam / Per 3 Jam" tersimpan di asw.obsIntervalMode dan bisa diganti planner di panel ASW.'
        : 'Angin permukaan dari teks soal; interval antar observasi dihitung otomatis.',
    });
  } else {
    missing.push('Deret angin permukaan (≥2 baris) untuk ASW K-19');
  }

  // ── ADW (K-6/K-7) — HANYA kasus pesawat/helikopter dengan data glide ─
  const lkp = facts.lkpCoord?.value;
  const glideSpeed = facts.glideSpeedKts?.value;
  const glideRatio = facts.glideRatio?.value.ratio;
  const altMax = facts.flightLevelFt ? facts.flightLevelFt.value * 100 : facts.altitudeFt?.value;
  const aeroDataComplete = lkp !== undefined
    && altMax !== undefined
    && glideSpeed !== undefined
    && glideRatio !== undefined;
  if (caseKind === 'aircraft' && aeroDataComplete) {
    const adw: Record<string, string> = {
      'adw.A.2-lat': coordText(lkp.lat),
      'adw.A.2-lng': coordText(lkp.lng),
      'adw.pass.B.1': String(altMax),
      'adw.pass.B.2': '0',
      'adw.pass.B.4': String(glideRatio),
      'adw.pass.B.5': String(glideSpeed),
      'adw.pass': 'p1',
    };
    if (incident) {
      const utc = toUtcHhmm(incident);
      adw['adw.A.1-date'] = utc.mmdd;
      adw['adw.A.1-time'] = utc.hhmm;
    } else {
      missing.push('Tanggal/waktu kejadian untuk A.1 ADW');
    }
    if (facts.headingDeg && facts.variationDeg) {
      adw['adw.pass.B.9'] = String(Math.round(magneticToTrue(facts.headingDeg.value.deg, facts.variationDeg.value)));
      assumptions.push('B.9 heading True = heading magnetic + variation (E ditambah, W dikurangi).');
    } else {
      missing.push('Heading + variation untuk B.9 ADW (kosong = heading tidak diketahui)');
    }
    entries.push({
      formId: 'iamsar-adw',
      values: adw,
      note: 'Posisi insiden = LKP soal; Altmin = 0 ft (ditching di laut); glide ratio & TASg dari soal.',
    });
    assumptions.push('ADW Altmin = 0 ft (ditching ke permukaan laut).');
  } else if (caseKind === 'vessel') {
    // Kasus kapal: ADW sengaja dilewati (LKP langsung ke Datum) — bukan data hilang.
    assumptions.push('Kasus kapal: worksheet ADW tidak dipakai — drift dihitung langsung dari LKP di worksheet Datum.');
  } else {
    missing.push('LKP + ketinggian + glide ratio/TAS untuk ADW K-6/K-7');
  }

  // ── Datum (K-13/K-14) ──────────────────────────────────────────────
  if (lkp) {
    const k13: Record<string, string> = {
      aswdVeKts: '0.3',
    };
    if (caseKind === 'aircraft' && aeroDataComplete) {
      // KASUS PESAWAT/HELIKOPTER (permintaan operator): LKP worksheet Datum
      // = hasil ADW point B.14, A.2/B.1 = Distress Time worksheet ASW
      // (ADW B.13), B.2 = Total hours ASW — SEMUA diturunkan otomatis di
      // runtime (resolver K-13 + buildDatumEngineInput — datumAutoFill).
      // JANGAN isi lat/lng/datum.A.2-*/intervalHours di sini: nilai mentah
      // soal menimpa derivasi B.14.
      assumptions.push('Datum K-13: LKP (A.3) = hasil ADW point B.14 otomatis; A.2/B.1 = Distress Time worksheet ASW (ADW B.13); B.2 = Total hours ASW — kotak bisa dioverride manual.');
      entries.push({
        formId: 'iamsar-k13-datum',
        values: k13,
        note: 'Kasus pesawat: A.3/A.2/B.1/B.2 otomatis dari ADW B.14 + Distress Time ASW + Total hours ASW (runtime); ASWDVe default instruksi.',
      });
    } else {
      // KASUS KAPAL (permintaan operator): LKP soal LANGSUNG dipakai
      // worksheet Datum — tanpa AWA/ADW. A.2 = waktu kejadian (= distress
      // untuk kasus kapal); B.1 diisi otomatis dari Distress Time ASW
      // (runtime); B.2 diisi interval soal, fallback Total hours ASW.
      k13.lat = coordText(lkp.lat);
      k13.lng = coordText(lkp.lng);
      if (intervalH !== null) {
        k13.intervalHours = intervalH.toFixed(2);
      } else {
        missing.push('Interval drift (waktu kejadian → datum time) untuk B.2 Datum (fallback: Total hours ASW)');
      }
      if (incident) {
        const utc = toUtcHhmm(incident);
        k13['datum.A.2-date'] = utc.mmdd;
        k13['datum.A.2-time'] = utc.hhmm;
      } else {
        missing.push('Tanggal/waktu kejadian untuk A.2 Datum (Position Date/time)');
      }
      entries.push({
        formId: 'iamsar-k13-datum',
        values: k13,
        note: 'Kasus kapal: LKP soal langsung ke Datum (tanpa AWA/ADW); A.2 = waktu kejadian; B.1 otomatis dari Distress Time ASW; ASWDVe default instruksi.',
      });
    }
  }

  // ── WC (K-26) ───────────────────────────────────────────────────────
  if (aswSpeed !== null) {
    const n1 = figureN1Lookup(aswSpeed);
    const hemi = lkp && lkp.lat < 0 ? 'south' : 'north';
    entries.push({
      formId: 'iamsar-wc',
      values: {
        'wc.3': n1.currentKts.toFixed(1),
        'wc.4': String(n1.divDeg),
        'wc.7': '0.3',
        'wc.hemi': hemi,
      },
      note: `Figure N-1 pada ASW ${aswSpeed.toFixed(1)} kt → wind current ${n1.currentKts} kt, divergence ±${n1.divDeg}°; hemisfer ${hemi}.`,
    });
    assumptions.push(`WC K-26: Figure N-1 (${n1.currentKts} kt / ±${n1.divDeg}°) dan WCe 0.3 kt — default pembacaan graf, soal tidak mencantumkan.`);
  }

  // ── TWC (K-22) ──────────────────────────────────────────────────────
  if (facts.current?.value) {
    entries.push({
      formId: 'iamsar-twc',
      values: {
        'twc.path': 'computed',
        'twc.B.2a': 'Arus laut (soal)',
        'twc.B.2b-dir': String(facts.current.value.dirToDeg),
        'twc.B.2b-spd': String(facts.current.value.speedKts),
      },
      note: 'Arus laut dari soal dipakai sebagai komponen sea current (B.2); jalur computed.',
    });
  } else {
    missing.push('Data arus laut untuk TWC K-22');
  }

  // ── LW (K-28) ───────────────────────────────────────────────────────
  const leeway = mapLeewayEntry(text);
  if (leeway) {
    const lw: Record<string, string> = { 'lw.entry': leeway.entryId };
    if (leeway.errSub) lw['lw.errSub'] = leeway.errSub;
    entries.push({
      formId: 'iamsar-lw',
      values: lw,
      note: `Entri leeway dari jenis objek soal: ${leeway.entryId}.`,
    });
  } else {
    missing.push('Jenis objek leeway (life raft/PIW/kapal) untuk LW K-28');
  }

  // ── Total probable error (E) ────────────────────────────────────────
  const fixError = mapFixErrorNm(text);
  if (fixError !== null) {
    entries.push({
      formId: 'iamsar-total-e',
      values: {
        fixErrorNm: String(fixError),
        drRatePct: '0',
        drDistanceNm: '0',
        facilityFixErrorNm: String(fixError),
        'te.C.2': '0',
        'te.C.3': '0',
      },
      note: 'GPS/GNSS pada soal → fix error Table N-1 = 0.1 NM; DR rate/distance 0 (posisi fix, bukan DR).',
    });
    assumptions.push('Total E: fix error GPS 0.1 NM (Table N-1); DR rate/jarak 0 karena soal tidak memberi DR.');
  } else {
    missing.push('Data alat navigasi untuk fix error Total E');
  }

  return { entries, assumptions, missing };
}

/** Bentuk props plotting ADW untuk UPS (B.8/B.9/B.11/B.12) — dipakai overlay peta. */
export interface IamsarAeroPlot {
  incidentPos: LatLng | null;
  endGlidePos: LatLng | null;
  landingPos: LatLng | null;
  aircraftGlideVector: { dir: number; mag: number } | null;
  aircraftWindVector: { dir: number; mag: number } | null;
  parachuteGlideVector: { dir: number; mag: number } | null;
  parachuteWindVector: { dir: number; mag: number } | null;
  parachuteResultVector: { dir: number; mag: number } | null;
}

export function emptyIamsarAeroPlot(): IamsarAeroPlot {
  return {
    incidentPos: null,
    endGlidePos: null,
    landingPos: null,
    aircraftGlideVector: null,
    aircraftWindVector: null,
    parachuteGlideVector: null,
    parachuteWindVector: null,
    parachuteResultVector: null,
  };
}
