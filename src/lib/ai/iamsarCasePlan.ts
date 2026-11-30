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
import { type AssetAllocationCaseInput, normalizeTafCondition } from '@/lib/sar/assetAllocation';
import { autoEnrichIamsarAwaIntervals } from '@/lib/sar/iamsarAiBridge';
import { figureN1Lookup } from '@/lib/sar/iamsarCaseGenerator';
import {
  aswObsDisplay,
  buildAswIntervals,
  buildAswWorksheetRows,
  composeBasarnasDtgText,
  computeAswFromRows,
  detectAswWindowMode,
  serializeAswSourceWindData,
} from '@/lib/sar/iamsarAswIntervals';
import { computeASW } from '@/lib/sar/sarCalculations';
import { normalizeAngle } from '@/lib/sar/geo';
import type { LatLng } from '@/lib/sar/geo';

export interface IamsarCasePlanEntry {
  formId: string;
  values: Record<string, string>;
  note?: string;
}

/** Usulan IDENTITAS HEADER worksheet terlampir (kunci bersama id.*) dari
 *  sintesis deterministik — jaring penyelamat bila model tidak mengirim
 *  id.searchObject/id.caseTitle sama sekali. id.searchObject TIDAK pernah
 *  diterapkan langsung: client menahannya sebagai usulan KARTU KONFIRMASI
 *  SEARCH OBJECT di kolom chat (pola kartu profil AusSAR) dan baru
 *  diterapkan setelah operator memilih. */
export interface IamsarCaseIdentity {
  /** Usulan objek pencarian dari teks soal (mis. "PK-TAL B737-500"). */
  searchObject?: string;
  /** Usulan judul kasus ringkas (mis. "PK-TAL Lost Contact"). */
  caseTitle?: string;
}

export interface IamsarCasePlan {
  entries: IamsarCasePlanEntry[];
  /** Nilai default/asumsi yang dipakai — ditampilkan agar transparan. */
  assumptions: string[];
  /** Fakta wajib yang tidak ditemukan (tidak diisi). */
  missing: string[];
  /** Usulan identitas header (Search object / Case title) — bisa kosong. */
  identity: IamsarCaseIdentity;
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

// ── USULAN IDENTITAS HEADER (Search object & Case title) ───────────────────
// Sintesis deterministik TIDAK menggantikan analisis model — ini jaring
// penyelamat bila model tidak mengirim id.searchObject/id.caseTitle sama
// sekali (kasus nyata: model cadangan tidak memanggil tool, seluruh form
// diisi rencana deterministik, kartu konfirmasi Search object tidak pernah
// muncul — keluhan operator "belum ada kartu pemilihan search object").
// Hasilnya tetap lewat KARTU KONFIRMASI: operator memilih/mengubah.

/** Registrasi pesawat: "PK-TAL", "PKTAL", "PK TAL", registrasi AS "N123AB". */
const AIRCRAFT_REG_RE = /\b(PK[-\s]?[A-Z]{2,4}|N\d{1,4}[A-Z]{1,3})\b/g;
/** Tipe pesawat umum: B737-500, Boeing 737-500, A320, CN-235, F27, C-212,
 *  Cessna 208 Caravan, Bell 412, AS-365, EC-155, dll. */
const AIRCRAFT_TYPE_RE = /\b((?:Boeing|B)\s?7[3-8]\d(?:-\d{2,3})?|(?:Airbus|A)\s?3[2-3]\d(?:-?\d{2,3})?|A330|A320(?:neo)?|F\s?27|Fokker\s?(?:F)? ?27|CN-?235|C-?212|ATR-?\s?\d{2}(?:-\d{2,3})?|IL-?\d{2}|C-?130|Hercules|B747|B777|B757|B767|Super\s?King\s?Air|Cessna\s?\d{3}(?:\s?Caravan)?|Bell\s?\d{3}|AS\s?3\d\d|AS-?\s?35\d|EC\s?\d{2,3})\b/i;
/** Nama kapal: "KM Sinar Jaya", "KMV. Samudra", "TB. Karim 3", "KN Alif" —
 *  kata lanjutan hanya yang berawal kapital/angka (nama diri), berhenti di
 *  kata kecil berikutnya ("KM Sinar Jaya mengalami" → "KM Sinar Jaya"). */
const VESSEL_NAME_RE = /\b(KM|KMV|KPL|TB|KN|MV)\.?\s+([A-Z][A-Za-z0-9.'’-]*(?:\s+[A-Z0-9][A-Za-z0-9.'’-]*){0,3})/;

/** Normalisasi registrasi: "PKTAL"/"PK TAL" → "PK-TAL"; "N123AB" apa adanya. */
function normalizeAircraftReg(raw: string): string {
  const token = raw.toUpperCase().replace(/\s+/g, '');
  if (token.startsWith('N')) return token;
  return token.startsWith('PK-') ? token : `PK-${token.slice(2)}`;
}

/** Tipe pesawat ringkas: "Boeing 737-500" → "B737-500"; "Cessna 208 Caravan"
 *  → "C208"; "Bell 412" → "Bell 412"; token lain apa adanya. */
function normalizeAircraftType(raw: string): string {
  const compact = raw.replace(/\s+/g, '').toUpperCase();
  const m = compact.match(/^(BOEING|B)(7[3-8]\d(?:-\d{2,3})?)$/);
  if (m) return `B${m[2]}`;
  const a = compact.match(/^(AIRBUS|A)(3[2-3]\d(?:-?\d{2,3})?)$/);
  if (a) return `A${a[2]}`.replace(/^A(\d{3})(\d{2,3})$/, 'A$1-$2');
  const cessna = compact.match(/^CESSNA(\d{3})(CARAVAN)?$/);
  if (cessna) return `C${cessna[1]}`;
  const bell = compact.match(/^BELL(\d{3})$/);
  if (bell) return `Bell ${bell[1]}`;
  return compact;
}

function firstMatch(re: RegExp, text: string): string | null {
  re.lastIndex = 0;
  const m = re.exec(text);
  return m ? m[0] : null;
}

/**
 * POTONGAN NARASI soal — teks SEBELUM tabel SRU. Tabel SRU = penyebutan "SRU"
 * yang diikuti ≥2 kata jenis alut dalam jendela 160 karakter (baris narasi
 * "…tugas SRU di Lokasi…" hanya menyebut 0–1 kata jenis, header tabel kolom
 * "SRU / Helikopter / Helikopter / Rescue Boat" memuat ≥2). Nama alut SETELAH
 * tabel (HR-3604, PK-ELS, KN SAR Drupada) adalah ALUT PENCARI, bukan korban —
 * tanpa pemotongan ini detektor subjek memilih "KN SAR Drupada" sebagai
 * subjek judul kasus/search object padahal korban disebut di narasi (bug nyata
 * soal PK-TAL: case title terisi "SRU Kapal"/nama SRU).
 */
export function iamsarNarrativeSection(text: string): string {
  const re = /\bSRU\b/gi;
  let match: RegExpExecArray | null;
  while ((match = re.exec(text)) !== null) {
    const window = text.slice(match.index, match.index + 160);
    const kindCount = (window.match(/helikopter|helicopter|rescue\s*boat|kapal\b|vessel|patroli|fixed[\s-]*wing|pesawat\b/gi) ?? []).length;
    if (kindCount >= 2) return text.slice(0, match.index);
  }
  return text;
}

/** Guard anti-sampah judul kasus: menolak judul yang menyebut SRU/alut
 *  pencari ("SRU Kapal", "SRU", "KN SAR Drupada") atau hanya kata jenis alut
 *  tanpa subjek korban. Judul sah = subjek korban ± jenis kejadian. */
export function isPlausibleIamsarCaseTitle(raw: unknown, sruNames: ReadonlyArray<string> = []): boolean {
  const title = String(raw ?? '').replace(/\s+/g, ' ').trim();
  if (title.length < 3) return false;
  if (/\bSRU\b/i.test(title)) return false;
  if (/^(kapal|heli(?:kopter)?|pesawat|rescue\s*boat|fixed[\s-]*wing|vessel|boat|ship|alut)\s*$/i.test(title)) return false;
  const lower = title.toLowerCase();
  for (const name of sruNames) {
    const candidate = String(name ?? '').replace(/\s+/g, ' ').trim().toLowerCase();
    if (candidate.length >= 3 && (lower === candidate || lower.includes(candidate))) return false;
  }
  return true;
}

/** Guard anti-sampah search object: objek pencarian yang menyebut SRU pencari
 *  atau persis nama alut pencari = salah analisis (korban ≠ pencari). */
export function isPlausibleIamsarSearchObject(raw: unknown, sruNames: ReadonlyArray<string> = []): boolean {
  return isPlausibleIamsarCaseTitle(raw, sruNames);
}

/** Nama SRU pencari dari teks (setelah tabel SRU) — pembanding guard anti-
 *  sampah: judul kasus/search object yang berisi salah satu nama ini ditolak.
 *  Ekor kata label tabel ("KN SAR Drupada TAS / Speed Max" → "KN SAR Drupada")
 *  dibuang supaya pencocokan judul sampah akurat. */
export function iamsarSruNamesFromText(text: string): string[] {
  const narrative = iamsarNarrativeSection(text);
  if (narrative.length >= text.length) return [];
  const tableText = text.slice(narrative.length);
  const LABEL_TAIL_RE = /\s+(?:TAS|Speed|Max|di|area|pencarian|Visibility|Kondisi|Observer|TAF|Radio|Frequenc(?:y|ies)|Captain|Wind|HP|Satel?lite|Endurance|Call[- ]?Sign|Koordinat|lokasi|aset|Tipe|Navigasi|Navigation|Equipment)\b.*$/i;
  const cleanName = (raw: string): string => raw.replace(LABEL_TAIL_RE, '').trim();
  const names: string[] = [];
  const vessel = tableText.match(VESSEL_NAME_RE);
  if (vessel) {
    const name = cleanName(vessel[0]);
    if (name.length >= 3) names.push(name);
  }
  const reg = firstMatch(AIRCRAFT_REG_RE, tableText);
  if (reg) names.push(normalizeAircraftReg(reg));
  const model = tableText.match(/\b(?:Eurocopter|Bell|Cessna|Boeing|Airbus|Fokker|ATR)\b[^.;\n]{0,30}/i);
  if (model) {
    const name = cleanName(model[0]);
    if (name.length >= 3) names.push(name);
  }
  return names;
}

/** Subjek pesawat dari teks: registrasi + tipe HANYA bila berdekatan (≤60
 *  karakter — penyebutan satu kalimat "PK-TAL (B737-500)"). Tipe yang jauh
 *  (tabel spek "Type : Cessna 208 Caravan") TIDAK digabung — judul kasus soal
 *  PK-TAL menjadi "PK-TAL Rusak Mesin", bukan "PK-TAL C208 Rusak Mesin". */
function subjectFromAircraftMention(t: string): string | null {
  const reg = firstMatch(AIRCRAFT_REG_RE, t);
  const typeMatch = t.match(AIRCRAFT_TYPE_RE);
  const type = typeMatch ? normalizeAircraftType(typeMatch[0]) : null;
  const regPos = reg ? t.indexOf(reg) : -1;
  const typePos = typeMatch?.index ?? -1;
  if (reg && type && regPos >= 0 && typePos >= 0 && Math.abs(typePos - regPos) <= 60) {
    return `${normalizeAircraftReg(reg)} ${type}`;
  }
  if (reg) return normalizeAircraftReg(reg);
  if (type) return type;
  return null;
}

/**
 * Usulan Search object dari teks soal — fakta yang BENAR-BENAR tertulis saja
 * (registrasi/tipe pesawat, nama kapal, life raft + kapasitas, PIW, puing).
 * Pencocokan dibatasi NARASI (iamsarNarrativeSection) supaya alut pencari di
 * tabel SRU tidak ikut terpilih. Null bila tidak ada satu pun disebut (kotak
 * tetap kosong — tanpa rekaan; operator tetap mendapat kartu dengan pilihan
 * standar IAMSAR + isian manual).
 */
export function deriveIamsarSearchObject(text: string, caseKind: 'aircraft' | 'vessel' | 'unknown' = 'unknown'): string | null {
  const t = iamsarNarrativeSection(text).replace(/\s+/g, ' ');
  const subject = subjectFromAircraftMention(t);
  const vessel = t.match(VESSEL_NAME_RE);

  // Kapasitas life raft: "life raft kapasitas 6 orang", "rakit penolong 6 orang",
  // "aviation life raft (4-6 person)". Dua pola pertama grup-1 = angka;
  // pola rentang grup-1/2 = batas bawah/atas.
  const raftCapOrang = t.match(/(?:life\s*raft|liferaft|rakit\s*penolong)[^.;]{0,60}?kapasitas\s*(\d{1,2})\s*(?:orang|person|pax)?/i)
    ?? t.match(/(?:life\s*raft|liferaft|rakit\s*penolong)[^.;]{0,60}?\b(\d{1,2})\s*(?:orang|person|pax)\b/i);
  const raftCapRange = t.match(/aviation\s*life\s*raft\s*\((\d+)\s*[-–]\s*(\d+)\s*person\)/i);
  const hasRaft = /life\s*raft|liferaft|rakit\s*penolong/i.test(t);
  const hasPiw = /person\s*in\s*water|\bPIW\b|orang\s*(?:jatuh|tercebur|di)\s*(?:ke\s*)?air|penumpang\s*(?:jatuh|di\s*air)/i.test(t);
  const hasDebris = /\bdebris\b|puing|bangkai\s*(?:pesawat|kapal)|olio|minyak\s*goreng|floating\s*(?:object|debris)/i.test(t);

  // Prioritas: life raft (objek pencarian pertama setelah ditching) →
  // pesawat (registrasi/tipe) → kapal → PIW → puing. Carrier (pesawat/kapal)
  // disebut sebagai konteks pada usulan life raft bila ada.
  if (hasRaft) {
    let label = 'Life raft';
    if (raftCapRange) label += ` ${raftCapRange[1]}-${raftCapRange[2]} person`;
    else if (raftCapOrang) label += ` ${raftCapOrang[1]} orang`;
    const carrier = caseKind === 'aircraft' ? subject : vessel ? vessel[0].trim().replace(/\s+/g, ' ') : '';
    if (carrier) label += ` — ${carrier}`;
    return label;
  }
  if ((subject || vessel) && (caseKind === 'aircraft' || caseKind === 'unknown')) {
    return subject ?? vessel![0].trim().replace(/\s+/g, ' ');
  }
  if (vessel) {
    return vessel[0].trim().replace(/\s+/g, ' ');
  }
  if (caseKind === 'aircraft' && subject) {
    return subject;
  }
  if (hasPiw) return 'Person in water (PIW)';
  if (hasDebris) return 'Aircraft wreck / debris';
  return null;
}

/**
 * Usulan Case title (judul kasus ringkas gaya "PK-TAL Rusak Mesin") —
 * subjek = alut KORBAN dari NARASI (registrasi pesawat/tipe/nama kapal yang
 * tertulis), bukan alut pencari di tabel SRU; frasa = JENIS KEJADIAN yang
 * tertulis. Prioritas frasa: jenis kerusakan/kejadian spesifik (Rusak Mesin,
 * Tenggelam, Terbakar, Ditching, Lost Contact, Hanyut) DIUTAMAKAN di atas
 * sinyal panggilan generik (MAYDAY/DETRESFA) — soal "panggilan MAYDAY …
 * mengalami kerusakan mesin … diindikasikan ditching" berjudul
 * "PK-TAL Rusak Mesin", bukan "PK-TAL MAYDAY". Null bila tidak ada subjek
 * dan frasa.
 */
export function deriveIamsarCaseTitle(text: string, caseKind: 'aircraft' | 'vessel' | 'unknown' = 'unknown'): string | null {
  const t = iamsarNarrativeSection(text).replace(/\s+/g, ' ');
  const subject = caseKind === 'aircraft'
    ? (subjectFromAircraftMention(t) ?? t.match(VESSEL_NAME_RE)?.[0]?.trim().replace(/\s+/g, ' ') ?? null)
    : t.match(VESSEL_NAME_RE)?.[0]?.trim().replace(/\s+/g, ' ')
      ?? subjectFromAircraftMention(t);
  const phrase =
    /rusak\s*mesin|kerusakan\s*mesin|mati\s*mesin|mesin\s*(?:rusak|mati)|engine\s*(?:failure|trouble|breakdown|flame\s*out)|flame\s*out/i.test(t) ? 'Rusak Mesin'
      : /tenggelam|\bkaram\b|sinking|karam\s*di\s*laut/i.test(t) ? 'Tenggelam'
        : /terbakar|kebakaran|on\s*fire/i.test(t) ? 'Terbakar'
          : /ditching|mendarat\s*darurat\s*di\s*air/i.test(t) ? 'Ditching'
            : /lost\s*contact|hilang\s*kontak/i.test(t) ? 'Lost Contact'
              : /hanyut|adrift/i.test(t) ? 'Hanyut'
                : /\bmayday\b/i.test(t) ? 'MAYDAY'
                  : /\bdetresfa\b|detressfa/i.test(t) ? 'DETRESFA'
                    : null;
  if (subject && phrase) return `${subject} ${phrase}`;
  if (subject) return subject;
  if (phrase) return phrase;
  return null;
}

/** Bentuk minimal panggilan tool yang dikenal injeksi (decoupled dari route). */
export interface IamsarIdentityCall {
  name: string;
  arguments?: unknown;
}

export interface IamsarIdentityInjectionResult {
  /** formId panggilan yang membawa usulan identitas (null bila tidak ada). */
  carrierFormId: string | null;
  injectedSearchObject: boolean;
  injectedCaseTitle: boolean;
  /** Kunci identitas yang nilainya sampah dari model dan diganti/dibuang. */
  replacedJunk: string[];
}

/**
 * INJEKSI usulan identitas header ke panggilan set_iamsar_fields — DIPAKAI
 * SERVER setelah sintesis rencana deterministik. Aturan:
 *  1. MODEL MENANG untuk nilai yang SAH: kunci id.searchObject/id.caseTitle
 *     yang sudah dikirim model dan lolos guard anti-sampah TIDAK ditimpa
 *     sintesis.
 *  2. NILAI MODEL YANG JELAS SALAH DIGANTI: judul kasus/search object yang
 *     menyebut alut PENCARI ("SRU Kapal", nama/callsign SRU) atau hanya kata
 *     jenis alut bukan analisis kasus — diganti usulan deterministik (bila
 *     ada) atau dibuang (kotak kosong lebih jujur daripada sampah).
 *  3. Pembawa usulan = panggilan set_iamsar_fields PERTAMA; bila belum ada
 *     satu pun, buat panggilan iamsar-k13-datum baru (form header — kedua
 *     kunci terdaftar di registry K-13 dan sah via kunci bersama identitas).
 *  4. id.searchObject tetap DITAHAN client sebagai usulan kartu konfirmasi
 *     (splitIamsarSearchObjectProposal) — tidak pernah langsung ke store.
 * Memutasi `calls` di tempat (pola yang sama dengan loop sintesis route).
 */
export function injectIamsarIdentityIntoCalls(
  calls: IamsarIdentityCall[],
  identity: IamsarCaseIdentity | null | undefined,
  sruNames: ReadonlyArray<string> = [],
): IamsarIdentityInjectionResult {
  const result: IamsarIdentityInjectionResult = {
    carrierFormId: null,
    injectedSearchObject: false,
    injectedCaseTitle: false,
    replacedJunk: [],
  };
  const searchObject = (identity?.searchObject ?? '').trim();
  const caseTitle = (identity?.caseTitle ?? '').trim();

  const readArgs = (call: IamsarIdentityCall): Record<string, unknown> =>
    (call.arguments && typeof call.arguments === 'object' && !Array.isArray(call.arguments)
      ? call.arguments : {}) as Record<string, unknown>;
  const readValues = (call: IamsarIdentityCall): Record<string, unknown> => {
    const args = readArgs(call);
    return args.values && typeof args.values === 'object' && !Array.isArray(args.values)
      ? args.values as Record<string, unknown>
      : {};
  };

  // ── Guard anti-sampah: nilai model yang jelas salah diganti/dibuang ──
  for (const call of calls) {
    if (call.name !== 'set_iamsar_fields') continue;
    const values = readValues(call);
    let mutated = false;
    for (const [key, plausible, replacement] of [
      ['id.caseTitle', isPlausibleIamsarCaseTitle, caseTitle] as const,
      ['id.searchObject', isPlausibleIamsarSearchObject, searchObject] as const,
    ]) {
      const current = values[key];
      if (typeof current !== 'string' || current.trim() === '' || plausible(current, sruNames)) continue;
      if (replacement && plausible(replacement, sruNames)) {
        values[key] = replacement;
        result.replacedJunk.push(key);
      } else {
        delete values[key];
        result.replacedJunk.push(key);
      }
      mutated = true;
    }
    if (mutated) {
      const args = readArgs(call);
      args.values = values;
      call.arguments = args;
    }
  }

  const hasKey = (key: string): boolean =>
    calls.some((call) => {
      if (call.name !== 'set_iamsar_fields') return false;
      const v = readValues(call)[key];
      return typeof v === 'string' ? v.trim().length > 0 : Boolean(v);
    });

  const needObject = searchObject.length > 0 && !hasKey('id.searchObject');
  const needTitle = caseTitle.length > 0 && !hasKey('id.caseTitle');
  if (!needObject && !needTitle) {
    // Model sudah mengirim kuncinya sendiri (atau kunci terisi oleh guard) — sintesis diam.
    return result;
  }

  const carrier = calls.find((call) => call.name === 'set_iamsar_fields') ?? null;
  let target = carrier;
  if (!target) {
    target = { name: 'set_iamsar_fields', arguments: { formId: 'iamsar-k13-datum', values: {} } };
    calls.push(target);
  }
  const args = (target.arguments && typeof target.arguments === 'object' && !Array.isArray(target.arguments)
    ? target.arguments : {}) as Record<string, unknown>;
  const values = readValues(target);
  if (needObject) values['id.searchObject'] = searchObject;
  if (needTitle) values['id.caseTitle'] = caseTitle;
  args.values = values;
  target.arguments = args;
  result.carrierFormId = typeof args.formId === 'string' ? args.formId : 'iamsar-k13-datum';
  result.injectedSearchObject = needObject;
  result.injectedCaseTitle = needTitle;
  return result;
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
    const altMax = facts.flightLevelFt ? facts.flightLevelFt.value * 100 : facts.altitudeFt?.value;
    // SELEKSI DATA UNTUK AWA (permintaan operator: "data altitude of
    // observation 24000 tidak dipakai — seharusnya tidak perlu dimasukkan ke
    // worksheet; AI asisten dituntut bisa memilih data yang dipakai"):
    // Aeronautical Drift menurun dari ketinggian distress pesawat ke
    // permukaan (K-10/K-11: A = thousands of feet interval dari ketinggian
    // distress turun ke surface — (D) = total altitude loss), sehingga hanya
    // angin level ≤ ketinggian distress yang berkontribusi. Observasi soal
    // DI ATAS ketinggian distress (mis. 24000 ft saat FL200) TIDAK dipakai
    // dan TIDAK dimasukkan ke worksheet — barisnya dikosongkan eksplisit
    // (menimpa salinan model bila model ikut menyalin seluruh tabel).
    const allWindRows = facts.windLayers.value.slice(0, 8);
    const windRows = (altMax !== undefined
      ? allWindRows.filter((row) => row.altitudeFt <= altMax)
      : allWindRows);
    windRows.forEach((row, i) => {
      const r = i + 1;
      awa[`awa.A.1-r${r}-alt`] = row.altitudeFt === 0 ? 'Surface' : String(row.altitudeFt);
      awa[`awa.A.1-r${r}-dir`] = String(row.windDirFrom);
      awa[`awa.A.1-r${r}-spd`] = String(row.windSpeedKts);
    });
    const enrichedAwa = autoEnrichIamsarAwaIntervals(awa);
    // Baris terakhir ≤ ketinggian distress mewakili interval sampai batas
    // itu (sampel terakhir di bawah batas mewakili angin hingga ketinggian
    // distress pesawat).
    if (altMax !== undefined && windRows.length >= 2) {
      const active = windRows[windRows.length - 1];
      const activeR = windRows.length;
      const prev = windRows[activeR - 2]?.altitudeFt ?? active.altitudeFt;
      const lowerFt = activeR === 1 ? active.altitudeFt : (prev + active.altitudeFt) / 2;
      enrichedAwa[`awa.A.1-r${activeR}-intFrom`] = String(Math.round(altMax));
      enrichedAwa[`awa.A.1-r${activeR}-intTo`] = String(Math.round(lowerFt));
      enrichedAwa[`awa.A.1-r${activeR}-kft`] = ((altMax - lowerFt) / 1000).toFixed(1).replace(/\.0$/, '');
    }
    // KOSONGKAN baris yang diseleksi keluar (di atas ketinggian distress):
    // nilai '' menimpa isian model pada kunci yang sama saat merge panggilan
    // di chat route, sehingga worksheet tidak menampilkan baris tak terpakai.
    if (altMax !== undefined) {
      allWindRows.forEach((row, index) => {
        if (row.altitudeFt <= altMax) return;
        const r = index + 1;
        for (const col of ['alt', 'dir', 'spd', 'intFrom', 'intTo', 'kft']) {
          enrichedAwa[`awa.A.1-r${r}-${col}`] = '';
        }
      });
    }
    entries.push({
      formId: 'iamsar-awa',
      values: enrichedAwa,
      note: altMax === undefined
        ? 'Angin atas per ketinggian dari teks soal; interval midpoint & kft dihitung otomatis.'
        : `Angin atas HANYA level ≤ ketinggian distress ${altMax} ft (drift turun dari ketinggian distress ke permukaan — K-10/K-11); observasi soal di atas ketinggian itu (mis. ${allWindRows.filter((row) => row.altitudeFt > altMax).map((row) => `${row.altitudeFt} ft`).join(', ') || '—'}) tidak dipakai dan barisnya dikosongkan; interval midpoint + batas atas ${altMax} ft otomatis.`,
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
    asw['asw.sourceWindData'] = serializeAswSourceWindData(surface);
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

  // ── Zta (L-1) — kondisi pencarian lookup tabel Appendix N ────────────
  // (permintaan operator: "worksheet 2 nilainya masih tidak otomatis terisi
  // berdasarkan data" — Visibility/Weather/Wind pada Linked Search Conditions
  // kartu WS2 membaca kunci ini; tanpa isian, lookup Wu/fw fail-closed dan
  // seluruh rantai S → area tidak terhitung).
  {
    const sruFactRows = facts.sruCandidates?.value ?? [];
    const zta: Record<string, string> = {};
    const visKmList = sruFactRows
      .map((entry) => factNumber(entry['visibilityKm']))
      .filter((v): v is number => v !== undefined);
    if (visKmList.length > 0) {
      // Visibilitas TERSAMA KECIL antar SRU soal (konservatif — kolom Wu
      // terkecil; konvensi konversi soal km → NM: NM = km/1.852).
      const minKm = Math.min(...visKmList);
      zta['zta.visNm'] = (minKm / 1.852).toFixed(1).replace(/\.0$/, '');
      assumptions.push(`Zta L-1: zta.visNm = visibilitas terkecil SRU soal ${minKm} km → ${(minKm / 1.852).toFixed(1)} NM (visibilitas umum tidak disebut soal; konservatif).`);
    }
    const windKtsList = sruFactRows
      .map((entry) => factNumber(entry['windSpeedKts']))
      .filter((v): v is number => v !== undefined);
    if (windKtsList.length > 0) {
      // Angin permukaan saat pencarian dari tabel SRU soal (terburuk antar
      // SRU — band N-7 tidak boleh lebih optimistis dari data).
      const maxWind = Math.max(...windKtsList);
      zta['zta.windSpeedKts'] = String(maxWind);
      const band = n7BandFromWindKts(maxWind);
      if (band) {
        zta['zta.weather'] = band;
        assumptions.push(`Zta L-1: zta.weather = ${band} (Table N-7 dari angin ${maxWind} kt tabel SRU soal — band konservatif terburuk antar SRU).`);
      }
    }
    if (datum) {
      zta['zta.weatherSourceTime'] = composeBasarnasDtgText(datum);
    }
    if (lkp) {
      zta['zta.weatherLocation'] = `Area pencarian — LKP soal ${coordText(lkp.lat)}, ${coordText(lkp.lng)}`;
    }
    if (Object.keys(zta).length > 0) {
      entries.push({
        formId: 'iamsar-zta',
        values: zta,
        note: 'Kondisi pencarian dari tabel SRU & waktu soal: visibilitas terkecil SRU (→ NM), angin permukaan terburuk → band Table N-7, waktu sumber = datum time, lokasi = LKP soal — kunci lookup tabel Appendix N baris Wu/fw worksheet L-1.',
      });
    }
  }

  // ── Usulan identitas header (kartu konfirmasi Search object) ────────
  // Dari teks soal apa adanya; null = tidak diusulkan (kotak tetap kosong).
  // id.searchObject TIDAK masuk values form manapun di sini — client yang
  // menahan sebagai usulan kartu konfirmasi sebelum diterapkan.
  const identity: IamsarCaseIdentity = {};
  const proposedObject = deriveIamsarSearchObject(text, caseKind);
  if (proposedObject) {
    identity.searchObject = proposedObject;
    assumptions.push(`Usulan Search object (kartu konfirmasi di kolom chat — diterapkan setelah operator memilih): "${proposedObject}".`);
  }
  const proposedTitle = deriveIamsarCaseTitle(text, caseKind);
  if (proposedTitle) {
    identity.caseTitle = proposedTitle;
    assumptions.push(`Usulan Case title header: "${proposedTitle}".`);
  }

  return { entries, assumptions, missing, identity };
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

// ── SINTESIS ALOKASI ASET DARI TABEL SRU SOAL ───────────────────────────────

export interface IamsarAssetAllocSynthesis {
  sruName: string;
  payload: AssetAllocationCaseInput;
  /** Ringkasan sumber untuk catatan chat (mis. "HR-3604 (Eurocopter AS-365 N3+)"). */
  note: string;
}

const factNumber = (value: unknown): number | undefined =>
  typeof value === 'number' && Number.isFinite(value) ? value : undefined;

/** Band cuaca Table N-7 dari kecepatan angin — ambang SAMA dengan panel WS2
 * (n7BandFromWindSea: >25 kt severe, >15 kt moderate, selain itu calm). */
function n7BandFromWindKts(windKts: number): 'calm' | 'moderate' | 'severe' | '' {
  if (!(windKts >= 0)) return '';
  if (windKts > 25) return 'severe';
  if (windKts > 15) return 'moderate';
  return 'calm';
}

/** Payload deterministik per SRU dari tabel SRU soal — kunci = sruName
 * (lowercase; callsign ATAU model alut). Dipakai (a) usulan panggilan baru
 * (iamsarAssetAllocCallsFromFacts) dan (b) MEMPERKAYA panggilan model yang
 * sudah ada (chat route: field yang tidak dikirim model diisi dari tabel
 * soal — V search, PIC/captain, endurance, transit, TAF, mesin). */
export function iamsarAssetAllocFactPayloads(
  sruFacts: ReadonlyArray<Record<string, unknown>> | undefined,
): Map<string, AssetAllocationCaseInput> {
  const map = new Map<string, AssetAllocationCaseInput>();
  if (!Array.isArray(sruFacts)) return map;
  for (const raw of sruFacts) {
    if (!raw || typeof raw !== 'object') continue;
    const entry = raw as Record<string, unknown>;
    const payload = iamsarAssetAllocPayloadFromSruFact(entry);
    if (!payload) continue;
    map.set(String(entry['callsign'] ?? '').trim().toLowerCase(), payload);
    const model = String(entry['model'] ?? '').trim().toLowerCase();
    if (model) map.set(model, payload);
  }
  return map;
}

/** Payload satu SRU dari satu baris tabel SRU soal — null bila callsign atau
 * seluruh data kuantitatifnya kosong. */
function iamsarAssetAllocPayloadFromSruFact(entry: Record<string, unknown>): AssetAllocationCaseInput | null {
  const sruName = String(entry['callsign'] ?? '').trim();
  if (!sruName) return null;
  const model = String(entry['model'] ?? '').trim();
  const transit = factNumber(entry['tasMaxKts']) ?? factNumber(entry['tasSearchKts']);
  const search = factNumber(entry['tasSearchKts']) ?? factNumber(entry['tasMaxKts']);
  const hours = factNumber(entry['enduranceHours']) ?? 0;
  const minutes = factNumber(entry['enduranceMinutes']) ?? 0;
  const endurance = hours + minutes / 60;
  const coord = entry['coord'] as { lat?: unknown; lng?: unknown } | undefined;
  const lat = factNumber(coord?.lat);
  const lng = factNumber(coord?.lng);
  if (transit === undefined && search === undefined && endurance <= 0 && lat === undefined) return null;
  const sruType = sruTypeFromSruFact(entry);
  const captain = String(entry['captain'] ?? '').trim();
  const tafCondition = normalizeTafCondition(String(entry['taf'] ?? ''));
  const engineOfFact = (): 'piston' | 'turbine' | undefined => {
    const raw = String(entry['engine'] ?? '').trim().toLowerCase();
    const haystack = `${raw} ${model.toLowerCase()}`;
    if (/\bpiston\b/.test(haystack)) return 'piston';
    if (/\bturbin|turbine|turboprop|\bjet\b/.test(haystack)) return 'turbine';
    return undefined;
  };
  const airEngineType = sruType === 'fixed-wing-aircraft' ? engineOfFact() : undefined;
  return {
    sruName,
    sruType,
    homeBaseName: `Lokasi aset ${sruName}`,
    ...(lat !== undefined && lng !== undefined ? { homeBaseLat: lat, homeBaseLng: lng } : {}),
    ...(transit !== undefined ? { transitSpeedKts: transit } : {}),
    ...(search !== undefined ? { searchSpeedKts: search } : {}),
    ...(endurance > 0 ? { enduranceHours: Math.round(endurance * 100) / 100 } : {}),
    ...(captain ? { pic: captain } : {}),
    ...(airEngineType ? { airEngineType } : {}),
    ...(tafCondition ? { tafCondition } : {}),
  };
}

/** Jenis alut alokasi aset dari entri tabel SRU (paritas sruTypeFromCase di
 *  caseAdapter: model menentukan rib/patrol/sea-rider, sisanya rescue-vessel). */
function sruTypeFromSruFact(entry: Record<string, unknown>): AssetAllocationCaseInput['sruType'] {
  const kind = String(entry['kind'] ?? '').toLowerCase();
  if (kind === 'helicopter') return 'helicopter';
  if (kind === 'fixed-wing') return 'fixed-wing-aircraft';
  const model = String(entry['model'] ?? '').toLowerCase();
  if (/\brib\b|rigid\s*inflatable|perahu\s*karet/.test(model)) return 'rib';
  if (/sea\s?rider|speed\s?boat|kapal\s+cepat|fibra|fiber/.test(model)) return 'sea-rider';
  if (/patroli|patrol|pc-?\s?\d\d/.test(model)) return 'patrol-boat';
  return 'rescue-vessel';
}

/**
 * USULAN PANGGILAN set_iamsar_asset_allocation_case dari tabel SRU soal
 * (facts.sruCandidates) — jaring penyelamat worksheet Alokasi Aset: sebelumnya
 * lembar alokasi 100% bergantung pada kemauan model memanggil tool per SRU;
 * model yang melewatkan tabel SRU meninggalkan tab Alokasi Aset KOSONG padahal
 * data soal lengkap (keluhan operator soal PK-TAL: 3 SRU → 0 lembar).
 *
 * Panggilan hanya diusulkan untuk SRU yang BELUM dipanggil model (model bisa
 * memakai callsign ATAU model alut sebagai sruName). Koordinat lokasi aset
 * soal dipakai APA ADANYA sebagai pangkalan (keputusan fixture PK-TAL: soal
 * memberi koordinat lokasi aset, bukan nama pangkalan) — tanpa koordinat,
 * resolusi preset/fasilitas di client yang bekerja. Nama captain soal ikut
 * sebagai PIC lembar. Nilai yang tidak tertulis dibiarkan kosong — tanpa
 * angka rekaan.
 */
export function iamsarAssetAllocCallsFromFacts(
  sruFacts: ReadonlyArray<Record<string, unknown>> | undefined,
  existingSruNames: ReadonlyArray<string> = [],
): IamsarAssetAllocSynthesis[] {
  if (!Array.isArray(sruFacts)) return [];
  const taken = existingSruNames.map((name) => String(name ?? '').trim().toLowerCase()).filter(Boolean);
  const calls: IamsarAssetAllocSynthesis[] = [];
  for (const raw of sruFacts) {
    if (!raw || typeof raw !== 'object') continue;
    const entry = raw as Record<string, unknown>;
    const sruName = String(entry['callsign'] ?? '').trim();
    if (!sruName) continue;
    const model = String(entry['model'] ?? '').trim();
    if (taken.includes(sruName.toLowerCase()) || (model && taken.includes(model.toLowerCase()))) continue;
    const transit = factNumber(entry['tasMaxKts']) ?? factNumber(entry['tasSearchKts']);
    const search = factNumber(entry['tasSearchKts']) ?? factNumber(entry['tasMaxKts']);
    const hours = factNumber(entry['enduranceHours']) ?? 0;
    const minutes = factNumber(entry['enduranceMinutes']) ?? 0;
    const endurance = hours + minutes / 60;
    const coord = entry['coord'] as { lat?: unknown; lng?: unknown } | undefined;
    const lat = factNumber(coord?.lat);
    const lng = factNumber(coord?.lng);
    if (transit === undefined && search === undefined && endurance <= 0 && lat === undefined) continue;
    const sruType = sruTypeFromSruFact(entry);
    const captain = String(entry['captain'] ?? '').trim();
    // Lembar EST asli alut udara memerlukan mesin & TAF (laporan operator:
    // "soal kasus sudah ada data TAF, tapi tidak muncul") — bawa dari tabel
    // SRU soal apa adanya; tanpa angka rekaan.
    const tafCondition = normalizeTafCondition(String(entry['taf'] ?? ''));
    const engineOfFact = (): 'piston' | 'turbine' | undefined => {
      const raw = String(entry['engine'] ?? '').trim().toLowerCase();
      const haystack = `${raw} ${model.toLowerCase()}`;
      if (/\bpiston\b/.test(haystack)) return 'piston';
      if (/\bturbin|turbine|turboprop|\bjet\b/.test(haystack)) return 'turbine';
      return undefined;
    };
    const airEngineType = sruType === 'fixed-wing-aircraft' ? engineOfFact() : undefined;
    calls.push({
      sruName,
      payload: {
        sruName,
        sruType,
        homeBaseName: `Lokasi aset ${sruName}`,
        ...(lat !== undefined && lng !== undefined ? { homeBaseLat: lat, homeBaseLng: lng } : {}),
        ...(transit !== undefined ? { transitSpeedKts: transit } : {}),
        ...(search !== undefined ? { searchSpeedKts: search } : {}),
        ...(endurance > 0 ? { enduranceHours: Math.round(endurance * 100) / 100 } : {}),
        ...(captain ? { pic: captain } : {}),
        ...(airEngineType ? { airEngineType } : {}),
        ...(tafCondition ? { tafCondition } : {}),
      },
      note: model ? `${sruName} (${model})` : `${sruName} (${sruType})`,
    });
    taken.push(sruName.toLowerCase());
    if (model) taken.push(model.toLowerCase());
  }
  return calls;
}
