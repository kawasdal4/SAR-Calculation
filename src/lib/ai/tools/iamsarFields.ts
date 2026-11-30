/**
 * TOOL `set_iamsar_fields` (profil IAMSAR) — kemampuan yang sama dengan
 * `set_fields` AusSAR (ekstraksi soal dialirkan ke worksheet); yang berbeda
 * HANYA target penerapannya: form asli IAMSAR (App. K/L/M, IAMSAR Manual
 * 2022), bukan state worksheet AusSAR.
 *
 * ATURAN MUTLAK:
 * 1. Satu sumber aturan: registry form asli (src/methods/iamsar/forms/registry)
 *    — server (deklarasi tool) dan client (validasi sebelum apply) memakai
 *    modul ini, tanpa daftar kunci yang di-hardcode terpisah.
 * 2. HANYA storeKey terdaftar (kind='input') yang boleh diisi — kunci computed/
 *    unbound dilarang (itu milik engine, bukan isian).
 * 3. Penerapan di client lewat onApplyIamsarFields (page.tsx) → bridge
 *    (src/lib/sar/iamsarAiBridge) → IamsarFormStore (values, localStorage
 *    sar.iamsar.forms.v2). TIDAK ada jalur tulis ke state AusSAR.
 */
import { IAMSAR_FORM_REGISTRY } from '@/methods/iamsar/forms/registry';
import { IAMSAR_L1_MAX_SHEETS } from '@/methods/iamsar/forms/l1Sheets';
import { IAMSAR_DATUM_DATE_TIME_KEY } from '@/methods/iamsar/forms/identityHeader';
import { basarnasClockZ, isBasarnasTimePhrase } from '@/methods/iamsar/forms/datumAutoFill';
import { addBasarnasDtgHours, toBasarnasDtgZ } from '@/lib/sar/iamsarAswIntervals';

export const IAMSAR_SET_FIELDS_TOOL_NAME = 'set_iamsar_fields';

/** Kunci store Search object (header worksheet ber-header, kunci bersama).
 *  Nilai dari AI TIDAK langsung diterapkan — dipegang sebagai usulan dan
 *  diterapkan hanya SETELAH operator mengonfirmasi pilihan objek di kartu
 *  kolom chat (IamsarSearchObjectCard — pola konfirmasi profil AusSAR). */
export const IAMSAR_SEARCH_OBJECT_KEY = 'id.searchObject';

/**
 * Kunci identitas bersama yang SAH untuk FORM MANA PUN (seperti
 * id.searchObject): identitas header cukup SEKALI pada salah satu panggilan
 * form ber-header, jadi panggilan pada form yang tidak memiliki kotak fisik
 * tidak boleh menolak seluruh ekstraksi. id.dateTime (kotak Date/time
 * L-1/L-4/L-7 — tanggal-jam DATUM format Basarnas "MMDD.HHMM Z") di-rute
 * splitIamsarFieldsCall ke form pemiliknya (iamsar-zta/wdd/ea).
 *
 * SELURUH kunci id.* bersifat BERSAMA satu store (semua worksheet ber-header
 * membaca nilai yang sama) — kasus nyata: id.caseTitle/id.searchPlan yang
 * dikirim AI pada form tanpa kotak fisik header (iamsar-eval/iamsar-sap/
 * iamsar-mpm-*) DITOLAK validasi per-form → judul kasus kosong + lingkaran
 * Search plan tidak muncul. Semua kunci identitas kini sah di form mana pun.
 */
const IAMSAR_SHARED_IDENTITY_KEYS: ReadonlySet<string> = new Set([
  IAMSAR_SEARCH_OBJECT_KEY,
  IAMSAR_DATUM_DATE_TIME_KEY,
  'id.caseTitle',
  'id.caseNumber',
  'id.date',
  'id.datumNumber',
  'id.planner',
  'id.searchPlan',
]);

/**
 * PISAHKAN usulan Search object dari pasangan nilai set_iamsar_fields
 * (satu sumber aturan dengan AIChatPanel — uji bun): kunci bersama
 * id.searchObject dikembalikan sebagai PROPOSAL (belum diterapkan ke store)
 * dan sisa nilai siap apply langsung. Proposal null bila panggilan tidak
 * menyertakan kunci itu.
 */
export function splitIamsarSearchObjectProposal(
  values: Record<string, string>,
): { values: Record<string, string>; proposal: string | null } {
  const proposed = values[IAMSAR_SEARCH_OBJECT_KEY];
  if (proposed === undefined) return { values, proposal: null };
  const rest = { ...values };
  delete rest[IAMSAR_SEARCH_OBJECT_KEY];
  return { values: rest, proposal: proposed };
}

interface FormIndexEntry {
  formId: string;
  shortLabel: string;
  inputKeys: string[];
}

/** Indeks form input — dibangun sekali dari registry (server & client sama). */
const FORM_INDEX: FormIndexEntry[] = Object.entries(IAMSAR_FORM_REGISTRY).map(([formId, entry]) => ({
  formId,
  shortLabel: entry.shortLabel || entry.def.title,
  inputKeys: entry.def.fields
    .filter((f) => f.kind === 'input' && f.storeKey)
    .map((f) => f.storeKey as string),
}));

export const IAMSAR_FORM_IDS: string[] = FORM_INDEX.map((f) => f.formId);

/**
 * KEPUTUSAN RANTAI — kunci store yang BUKAN field form asli (tidak punya
 * kotak isian pada halaman PDF) tetapi menentukan hasil engine: entri leeway,
 * hemisfer WC, jalur TWC, pass ADW, sumber alokasi EA, dll.
 *
 * Sebelumnya kunci ini sama sekali tidak bisa diisi AI (VALID_KEYS hanya dari
 * registry form) sehingga LW/WC/TWC/EA tidak pernah bisa dihitung dari hasil
 * ekstraksi soal. Kunci tetap dibatasi per form agar tidak menjadi lubang
 * bebas menulis storeKey arbitrer.
 */
export const IAMSAR_DECISION_KEYS: Record<string, readonly string[]> = {
  'iamsar-lw': ['lw.entry', 'lw.errSub'],
  'iamsar-wc': ['wc.hemi'],
  'iamsar-twc': ['twc.path'],
  'iamsar-adw': ['adw.pass'],
  // Pilihan jendela observasi ASW seperti profil AusSAR (dropdown "Interval
  // BMKG: Per 6 Jam / Per 3 Jam" di panel perhitungan ASW) — mode mengubah
  // cara pemotongan baris distress→datum (6 jendela × 6 jam vs 8 jendela
  // × 3 jam per hari) sehingga Σ jam (D) tetap = durasi distress→datum.
  // Hidden source series keeps date-qualified observations distinct after
  // worksheet rows are regenerated (e.g. 0600 on consecutive days).
  'iamsar-asw': ['asw.distressTime', 'asw.datumTime', 'asw.obsIntervalMode', 'asw.sourceWindData'],
  // Master prompt §7/§8 — data kasus untuk ETA on-scene & sunset (BUKAN
  // kalkulasi AI: transit satu arah/ETA/sunset tetap dihitung engine dari
  // Alokasi Aset + modul sunset NOAA; AI hanya mengusulkan waktu keberangkatan
  // yang TERTULIS di soal, tanggal operasi, koordinat area pencarian, dan
  // zona waktu lokasi pencarian). Kolom dep 1-30 = SELURUH kolom global L-1
  // (lembar 1 + continuation sheet — addendum §1).
  'iamsar-zta': [
    'zta.unit',
    'zta.opDate',
    'zta.tzOffset',
    'zta.sunsetLat',
    'zta.sunsetLng',
    // Kunci lookup tabel Appendix N (wiring tabel/kurva L-1): visibilitas
    // aktual (NM) + band cuaca N-7 — menentukan kolom tabel Wu/fw.
    'zta.visNm',
    'zta.weather',
    // Data cuaca angka (permintaan operator — AI Asisten harus tahu data apa
    // saja yang dibutuhkan worksheet 2): angin permukaan pencarian (kt) &
    // sea state (m) menentukan band N-7 pada kartu Sweep Width WS2.
    'zta.windSpeedKts',
    'zta.seaStateM',
    // Waktu sumber & lokasi data cuaca pencarian (tampilan kartu WS2 —
    // "Search wind / sea state" baris waktu/lokasi; sintesis deterministik
    // mengisi dari datum time + LKP soal).
    'zta.weatherSourceTime',
    'zta.weatherLocation',
    ...Array.from({ length: IAMSAR_L1_MAX_SHEETS * 5 }, (_, i) => `zta.c${i + 1}.dep`),
  ],
  // Continuation sheet L-1 (addendum §1 — lembar 2..6): keputusan dep kolom
  // global masing-masing lembar (fasilitas 6-30).
  ...Object.fromEntries(
    Array.from({ length: IAMSAR_L1_MAX_SHEETS - 1 }, (_, i) => {
      const sheet = i + 2;
      return [
        `iamsar-zta-s${sheet}`,
        Array.from({ length: 5 }, (_, j) => `zta.c${(sheet - 1) * 5 + j + 1}.dep`),
      ] as const;
    }),
  ) as Record<string, readonly string[]>,
  'iamsar-wdd': ['wdd.path'],
  'iamsar-ea': [
    'ea.source',
    'ea.datumKind',
    'ea.fsMode',
    'ea.orientation',
    // Keputusan plotting (prompt §2/§5/§6): domain LKP, bentuk area leeway +
    // konfirmasi perencana/SMC (Fig L-2/L-3), ujung extension garis, sub-area.
    'map.domain',
    'ea.areaShape',
    'ea.areaShapeConfirmed',
    'ea.extEnd',
    'sa.enabled',
    'sa.fac.1.name',
    'sa.fac.1.v',
    'sa.fac.1.t',
    'sa.fac.1.s',
    'sa.fac.2.name',
    'sa.fac.2.v',
    'sa.fac.2.t',
    'sa.fac.2.s',
    'sa.fac.3.name',
    'sa.fac.3.v',
    'sa.fac.3.t',
    'sa.fac.3.s',
  ],
  'iamsar-eval': ['ev.mapId'],
};

const MAX_FIELDS_PER_CALL = 80;
const MAX_VALUE_LENGTH = 120;

/**
 * Peta storeKey → formId-formId pemiliknya (field input registry + kunci
 * keputusan rantai). Bisa lebih dari satu pemilik (satu kunci sah di beberapa
 * form, kasus nyata: aswdVeKts di K-13 Datum dan K-19 ASW). Satu sumber aturan
 * dengan validasi parse — dipakai pemecah panggilan gabungan
 * (splitIamsarFieldsCall) untuk me-rute tiap kunci ke form yang benar.
 */
const KEY_OWNERS = new Map<string, string[]>();
for (const f of FORM_INDEX) {
  for (const key of f.inputKeys) {
    const list = KEY_OWNERS.get(key);
    if (list) {
      if (!list.includes(f.formId)) list.push(f.formId);
    } else {
      KEY_OWNERS.set(key, [f.formId]);
    }
  }
}
for (const [formId, keys] of Object.entries(IAMSAR_DECISION_KEYS)) {
  for (const key of keys) {
    const list = KEY_OWNERS.get(key);
    if (list) {
      if (!list.includes(formId)) list.push(formId);
    } else {
      KEY_OWNERS.set(key, [formId]);
    }
  }
}

/** Normalisasi kunci toleran LLM: trim + varian double-r (-rr1- → -r1-). */
function normalizeStoreKey(rawKey: string): string {
  return rawKey.trim().replace(/-rr(\d+)-/, '-r$1-');
}

/**
 * Pemilik kunci untuk pemecah panggilan gabungan. Kunci bersama id.searchObject
 * tidak punya pemilik di form yang halaman aslinya tanpa garis "Search object"
 * (AWA K-10, ASW K-19, TWC K-22, WC K-26, K-31) — tetap dirutekan ke form
 * panggilan (usulan ditahan di client lewat splitIamsarSearchObjectProposal)
 * agar panggilan identitas gabungan tidak terbelah/dibuang.
 */
function ownersOfStoreKey(key: string, knownFormId: string | null): string[] | null {
  const owners = KEY_OWNERS.get(key);
  if (owners && owners.length > 0) return owners;
  if (key === IAMSAR_SEARCH_OBJECT_KEY) return [knownFormId ?? 'iamsar-k13-datum'];
  return null;
}

/** Koersi nilai isian ke string bersih (angka/boolean diterima, kosong → ''). */
function coerceFieldValue(raw: unknown): string {
  const value = typeof raw === 'string'
    ? raw
    : typeof raw === 'number' || typeof raw === 'boolean'
      ? String(raw)
      : '';
  return value.trim().slice(0, MAX_VALUE_LENGTH);
}

/** formId pemilik storeKey (null bila kunci tidak terdaftar di form mana pun). */
export function iamsarStoreKeyOwner(rawKey: string): string | null {
  return KEY_OWNERS.get(normalizeStoreKey(rawKey))?.[0] ?? null;
}

export interface IamsarFieldsCallPart {
  formId: string;
  values: Record<string, string>;
}

/**
 * PEMECAH PANGGILAN GABUNGAN set_iamsar_fields (kasus nyata PK-TAL Final Test
 * XL 2026: model cadangan mengirim SATU panggilan berisi 283 storeKey — kunci
 * SEMUA form — sehingga validasi 80-kunci/panggilan MENOLAK SELURUH ekstraksi
 * dan jawaban lanjut ke daftar "data kurang" padahal soal lengkap).
 *
 * Fungsi ini memetakan tiap storeKey ke form pemiliknya (registry + keputusan
 * rantai) lalu mengelompokkannya per formId — satu panggilan per form, semua
 * di bawah batas kunci per form (form terbesar 57 kunci). Kunci yang tidak
 * terdaftar di form mana pun dibuang (dilaporkan di console). Bila tidak ada
 * satu pun kunci valid, dikembalikan [] agar panggilan asli tetap lewat ke
 * validasi reguler (pesannya lebih informatif untuk model/user).
 *
 * Variasi array (windData/observations pada iamsar-awa/iamsar-asw) dinormalkan
 * dulu lewat normalizeIamsarRowVariation, jadi gabungan "values objek campuran
 * + values.windData array" juga aman dipecah.
 */
export function splitIamsarFieldsCall(rawArgs: unknown): IamsarFieldsCallPart[] {
  const args = (rawArgs ?? {}) as Record<string, unknown>;
  const formId = typeof args.formId === 'string' ? args.formId.trim().toLowerCase() : '';
  const knownFormId = IAMSAR_FORM_IDS.includes(formId) ? formId : null;
  const normalized = formId === 'iamsar-awa' || formId === 'iamsar-asw'
    ? normalizeIamsarRowVariation(formId, args)
    : null;
  const sourceValues = normalized ?? args.values;
  if (!sourceValues || typeof sourceValues !== 'object' || Array.isArray(sourceValues)) return [];
  const groups = new Map<string, Record<string, string>>();
  const unknownKeys: string[] = [];
  for (const [rawKey, raw] of Object.entries(sourceValues as Record<string, unknown>)) {
    const key = normalizeStoreKey(rawKey);
    const owners = ownersOfStoreKey(key, knownFormId);
    if (!owners) {
      // Kunci kontrol variasi (windData/observations) sudah dicerna normalizer;
      // sisanya benar-benar tidak dikenal — catat dan buang.
      if (raw !== undefined && typeof raw !== 'object') unknownKeys.push(key);
      continue;
    }
    const value = coerceFieldValue(raw);
    // Nilai '' kunci baris AWA = pengosongan eksplisit (seleksi baris angin)
    // — ikut diteruskan agar menimpa isian lama; kunci lain kosong dibuang.
    if (!value && !isExplicitAwaRowClear(key)) continue;
    // Kunci milik form tujuan panggilan tetap di form itu; kunci lain (kunci
    // form lain yang digabung model, atau kunci multi-pemilik tanpa tujuan)
    // rute ke SEMUA form pemiliknya — sah di masing-masing registry.
    const targets = knownFormId && owners.includes(knownFormId) ? [knownFormId] : owners;
    for (const owner of targets) {
      const group = groups.get(owner) ?? {};
      group[key] = value;
      groups.set(owner, group);
    }
  }
  if (groups.size === 0) return [];
  if (unknownKeys.length > 0) {
    console.warn(`[set_iamsar_fields] split: ${unknownKeys.length} storeKey tidak terdaftar dibuang: ${unknownKeys.slice(0, 5).join(', ')}${unknownKeys.length > 5 ? ' …' : ''}`);
  }
  return [...groups.entries()].map(([ownerFormId, values]) => ({ formId: ownerFormId, values }));
}

/**
 * Kompres kunci baris beruntun menjadi pola {r1..rN} agar deskripsi tool
 * terbaca (mis. awa.A.1-r1-dir … r12 → awa.A.1-r{1..12}-dir). Kunci tak
 * beruntun tetap ditulis apa adanya.
 */
function compressKeys(keys: string[]): string {
  // Kolom global L-1 (zta.c{n}.rX) — kompres rentang kolom per baris:
  // zta.c6.r1 … zta.c10.r1 → zta.c{6..10}.r1 (deskripsi tool tetap ringkas
  // dengan 30 kolom fasilitas — addendum §1).
  const colGroups = new Map<string, Set<number>>();
  const restKeys: string[] = [];
  for (const key of keys) {
    const m = key.match(/^(.*)\.c(\d+)\.(.+)$/);
    if (m) {
      const gk = `${m[1]}|${m[3]}`;
      if (!colGroups.has(gk)) colGroups.set(gk, new Set());
      colGroups.get(gk)!.add(Number(m[2]));
    } else {
      restKeys.push(key);
    }
  }
  const colParts: string[] = [];
  for (const [gk, nums] of colGroups) {
    const [base, suffix] = gk.split('|');
    const sorted = [...nums].sort((a, b) => a - b);
    const contiguous = sorted.length > 1 && sorted.every((n, i) => i === 0 || n === sorted[i - 1] + 1);
    if (contiguous) colParts.push(`${base}.c{${sorted[0]}..${sorted[sorted.length - 1]}}.${suffix}`);
    else for (const n of sorted) colParts.push(`${base}.c${n}.${suffix}`);
  }
  const remaining = restKeys.filter((k) => {
    // kunci yang sudah masuk grup kolom tidak diulang
    return !/^(.*)\.c(\d+)\.(.+)$/.test(k) || !colGroups.has(`${RegExp.$1}|${RegExp.$3}`);
  });
  keys = [...remaining, ...colParts];
  const groups = new Map<string, Set<number>>();
  const scalars: string[] = [];
  for (const key of keys) {
    const m = key.match(/^(.*)-r(\d+)(-.*)$/);
    if (m) {
      const gk = `${m[1]}|${m[3]}`;
      if (!groups.has(gk)) groups.set(gk, new Set());
      groups.get(gk)!.add(Number(m[2]));
    } else {
      scalars.push(key);
    }
  }
  const parts: string[] = [...scalars];
  for (const [gk, nums] of groups) {
    const [base, suffix] = gk.split('|');
    const sorted = [...nums].sort((a, b) => a - b);
    const contiguous = sorted.length > 1 && sorted.every((n, i) => i === 0 || n === sorted[i - 1] + 1);
    if (contiguous) parts.push(`${base}-r{${sorted[0]}..${sorted[sorted.length - 1]}}${suffix}`);
    else for (const n of sorted) parts.push(`${base}-r${n}${suffix}`);
  }
  return parts.join(', ');
}

/** Ringkasan kunci per form (dipakai deskripsi tool + pesan error). */
export function iamsarFormKeysSummary(): string {
  return FORM_INDEX.map((f) => {
    const decisions = IAMSAR_DECISION_KEYS[f.formId] ?? [];
    const decisionText = decisions.length
      ? ` — keputusan rantai: ${decisions.join(', ')}`
      : '';
    return `${f.formId}: ${compressKeys(f.inputKeys) || '(tidak ada field input)'}${decisionText}`;
  }).join('\n');
}

/** Deskripsi tool set_iamsar_fields — dibangun dari registry, bukan hardcode. */
export function setIamsarFieldsToolDescription(): string {
  return `Isi field form IAMSAR (form asli App. K/L/M — IAMSAR Manual 2022) — SATU form per panggilan. ATURAN: formId wajib salah satu dari ${IAMSAR_FORM_IDS.join(', ')}; values = objek {storeKey: nilai string} — HANYA storeKey terdaftar di bawah. Angka ditulis apa adanya tanpa satuan bila kolomnya sudah bersatuan (mis. "250", "14", "0.8"); arah angin/arus dalam derajat True. KOORDINAT (kunci berakhiran -lat/-lng atau lat/lng) WAJIB menyertakan huruf belahan (N/S untuk latitude, E/W untuk longitude) atau derajat desimal bertanda (S/W negatif) — contoh benar: "06° 30' 50\" S", "-6.513889"; contoh SALAH: "06° 30' 50\"" tanpa belahan (belahan worksheet dilingkari otomatis dari nilai ini, jadi belahan wajib ada). TANGGAL kunci *-date = format apa pun dari soal (mis. "18 November 2026"); JAM kunci *-time = format apa pun dari soal (zona apa pun dikonversi aplikasi ke UTC). JAM OBSERVASI baris ASW (asw.A.1-r{n}-time) = format apa pun dari soal dan WAJIB menyertakan tanggal bila soal memberinya (mis. "18 November 2026 00.00 WIB") — worksheet menormalkan sendiri ke JAM observasi HHMM pada kolom "Time of observation" (contoh "0000", "0600" — kolom ini BUKAN tanggal, persis contoh pengisian profil AusSAR) dan interval HHMM. EKSTRAKSI ASW WAJIB LENGKAP: setiap baris data angin permukaan di soal harus dikirim sebagai tuple time/dir/spd pada indeks baris yang sama — misalnya "06.00 69° / 10 kts" → asw.A.1-rN-time="06.00", asw.A.1-rN-dir="69", asw.A.1-rN-spd="10". Jangan menghilangkan arah/kecepatan yang tertulis dan jangan membatasi daftar ke rentang distress–datum; aplikasi yang memilih observasi terpakai. Pertahankan urutan dan semua pengulangan jam 00.00/06.00 lintas tanggal; jangan campur dengan data angin ketinggian AWA. Kunci berpola {r1..rN} = baris observasi ke-N (urut waktu) — isi semua baris yang datanya ada di soal, JANGAN mengarang baris kosong. RANTAI DATUM (baris Datum worksheet lampiran L — titik G.1/G.2, Time, Total probable error E/H.2 — DIHITUNG ENGINE dari worksheet hulu): agar kotak itu terisi, soal kasus WAJIB memanggil rantai lengkap termasuk iamsar-twc (K-22 — arus laut: twc.path "computed" + twc.B.2b-dir/twc.B.2b-spd dari soal; tanpa arus di soal JANGAN mengarang — sebutkan datanya kurang) dan iamsar-lw (K-28 — lw.entry jenis objek: life raft/PIW/kapal dari soal); melewatkan salah satunya membuat seluruh baris Datum kosong. IDENTITAS HEADER (SEMUA form ber-header iamsar — id.caseTitle/id.date/id.caseNumber/id.datumNumber/id.planner/id.searchPlan/id.searchObject = kunci BERSAMA satu store seluruh worksheet, cukup diisi pada SATU panggilan form mana pun — WAJIB diisi dari analisis soal): id.caseTitle = JUDUL KASUS RINGKAS hasil analisismu atas soal (penanda kasus + jenis kejadian, contoh "PK-TAL Lost Contact", "KM Sinar Jaya Terbakar" — BUKAN kutipan panjang soal); id.date = JANGAN dikirim dari analisis soal (kotak Date otomatis terisi TANGGAL SAAT INPUT hari ini — format Basarnas MMDD; kirim hanya bila operator eksplisit meminta tanggal tertentu — format apa pun dikonversi ke MMDD Basarnas); id.caseNumber & id.datumNumber = nomor kasus/datum (default "01" — isi bila soal menyebut); id.planner = nama perencana HANYA bila soal menyebut (kosongkan = otomatis nama akun); id.searchPlan = huruf search plan A/B/C (default "A" — dilingkari otomatis); id.searchObject = OBJEK PENCARIAN hasil analisis soal (mis. "PK-TAL B737-500", "Person in water — 3 orang", "KM Sinar Jaya + 12 crew") — WAJIB dikirim (usulanmu TAMPIL sebagai kartu KONFIRMASI PILIHAN OBJEK di kolom chat dan baru diterapkan setelah operator memilih, jadi usulkan objek yang paling tepat dari soal, JANGAN mengarang). id.dateTime = tanggal-jam DATUM hasil analisis soal (kotak "Date/time" worksheet lampiran L — WAKTU DATUM, bukan waktu distress; contoh "18 November 2026 14.00 UTC") — format apa pun, aplikasi mengonversi ke Basarnas "MMDD.HHMM Z"; cukup SEKALI pada salah satu panggilan (kotak Date/time L-1/L-4/L-7 terisi serentak; operator juga bisa menggantinya lewat kartu PILIHAN DATUM TIME di kolom chat). LOOKUP TABEL APPENDIX N (wiring tabel/kurva worksheet L-1 — baris Wu/fw/fv diambil dari Table N-4/N-5/N-6/N-7/N-8 bila kolomnya kosong): zta.visNm = VISIBILITAS aktual (NM) dari soal/operasi (isi bila soal menyebut visibilitas, jangan mengarang — tanpa ini tabel Wu tidak bisa diambil; konversi km → NM: NM = km/1.852, contoh "Visibility 10 km" → zta.visNm="5.4") dan zta.weather = band cuaca Table N-7 "calm"/"moderate"/"severe" (pakai yang lebih buruk dari angin/laut di soal; default "calm" bila soal tidak menyebut cuaca berarti). DATA YANG DIBUTUHKAN WORKSHEET 2 (Sweep Width — WAJIB diambil dari soal bila tersedia): id.searchObject (jenis objek — liferaft/PIW/kapal), zta.visNm (visibility aktual NM — visibilitas per SRU di soal dipakai bila visibilitas umum tidak disebut), zta.windSpeedKts (angin permukaan pencarian kt) + zta.seaStateM (sea state m, bila soal menyebut tinggi gelombang) atau zta.weather bila soal hanya mendeskripsikan cuaca, dan environment laut/darat DITENTUKAN OTOMATIS SISTEM dari koordinat datum (jangan dikirim). Search altitude & Search Sub-area TIDAK diisi AI — keduanya ditetapkan sistem (baris Tabel N-5/N-6 dengan W terbesar / pembagian sub-area App. L-23) di Pusat Keputusan; kartu WS2 menerima keduanya dari store. Satu kasus dengan beberapa form → panggil tool SEKALI PER FORM, semua panggilan dalam satu respons. Daftar form & kunci:\n${iamsarFormKeysSummary()}`;
}

/** Parameter JSON Schema (subset OpenAPI — tipe UPPERCASE, dinormalisasi server). */
export function setIamsarFieldsToolParameters(): Record<string, unknown> {
  return {
    type: 'OBJECT',
    properties: {
      formId: {
        type: 'STRING',
        description: `Form IAMSAR tujuan. Nilai: ${IAMSAR_FORM_IDS.join(', ')}.`,
        enum: [...IAMSAR_FORM_IDS],
      },
      values: {
        type: 'OBJECT',
        description: `Pasangan storeKey → nilai (string). HANYA storeKey terdaftar per form:\n${iamsarFormKeysSummary()}`,
        additionalProperties: { type: 'STRING' },
      },
    },
    required: ['formId', 'values'],
  };
}

export interface IamsarFieldsApplied {
  formId: string;
  /** storeKey → nilai string, siap merge ke IamsarFormStore.values. */
  values: Record<string, string>;
}

export type IamsarFieldsParseResult =
  | {
      ok: true;
      applied: IamsarFieldsApplied;
      /** storeKey asing yang dibuang (tidak menggagalkan panggilan). */
      ignored: string[];
    }
  | { ok: false; errors: string[] };

/**
 * Normalisasi toleransi variasi LLM untuk form baris observasi (AWA/ASW):
 * bila model mengirim array observasi/windData (di values, di root args, atau
 * di dalam values objek), petakan ke storeKey baris terdaftar. Mengembalikan
 * objek values yang siap divalidasi/dipecah, atau null bila values bukan
 * variasi array (objek storeKey biasa). Satu sumber aturan untuk
 * parseIamsarFieldsArgs (validasi client+server) dan splitIamsarFieldsCall.
 */
function normalizeIamsarRowVariation(formId: string, args: Record<string, unknown>): Record<string, unknown> | null {
  const isArrayNonEmpty = (v: unknown): v is unknown[] => Array.isArray(v) && v.length > 0;
  const rawValues = args.values;
  let windList: unknown[] | null = null;
  if (isArrayNonEmpty(rawValues)) {
    windList = rawValues;
  } else if (isArrayNonEmpty(args.windData)) {
    windList = args.windData;
  } else if (formId === 'iamsar-awa' && isArrayNonEmpty(args.observations)) {
    windList = args.observations;
  } else if (rawValues && typeof rawValues === 'object' && !Array.isArray(rawValues)) {
    const rec = rawValues as Record<string, unknown>;
    if (isArrayNonEmpty(rec.windData)) windList = rec.windData;
    else if (formId === 'iamsar-awa' && isArrayNonEmpty(rec.observations)) windList = rec.observations;
  }
  if (!windList) return null;

  const normalizedMap: Record<string, unknown> =
    rawValues && typeof rawValues === 'object' && !Array.isArray(rawValues)
      ? { ...(rawValues as Record<string, unknown>) }
      : {};
  delete normalizedMap.windData;
  delete normalizedMap.observations;

  windList.slice(0, 8).forEach((item, idx) => {
    if (!item || typeof item !== 'object') return;
    const row = item as Record<string, unknown>;
    const r = idx + 1;
    if (formId === 'iamsar-awa') {
      const alt = row.altObs ?? row.altitudeFt ?? row.altitude ?? row.alt;
      const dir = row.windDirFrom ?? row.dir ?? row.direction ?? row.windDir;
      const spd = row.windSpeed ?? row.windSpeedKts ?? row.speed ?? row.spd;
      if (alt !== undefined && alt !== null && alt !== '') {
        normalizedMap[`awa.A.1-r${r}-alt`] = alt === 0 || alt === '0' ? 'Surface' : String(alt);
      }
      if (dir !== undefined && dir !== null && dir !== '') {
        normalizedMap[`awa.A.1-r${r}-dir`] = String(dir);
      }
      if (spd !== undefined && spd !== null && spd !== '') {
        normalizedMap[`awa.A.1-r${r}-spd`] = String(spd);
      }
    } else {
      const time = row.obsTime ?? row.timeObs ?? row.observationTime ?? row.time;
      const dir = row.windDirFrom ?? row.windDirection ?? row.windDirectionDeg ?? row.directionDeg ?? row.dir ?? row.direction;
      const spd = row.windSpeed ?? row.windSpeedKts ?? row.windSpeedKt ?? row.speedKts ?? row.speed ?? row.spd;
      if (time !== undefined && time !== null && time !== '') {
        normalizedMap[`asw.A.1-r${r}-time`] = String(time);
      }
      if (dir !== undefined && dir !== null && dir !== '') {
        normalizedMap[`asw.A.1-r${r}-dir`] = String(dir);
      }
      if (spd !== undefined && spd !== null && spd !== '') {
        normalizedMap[`asw.A.1-r${r}-spd`] = String(spd);
      }
    }
  });
  return normalizedMap;
}

/** Kunci baris worksheet AWA yang boleh dikosongkan eksplisit (nilai '') —
 *  mekanisme seleksi baris angin hasil sintesis deterministik. */
const AWA_ROW_KEY_RE = /^awa\.A\.1-r\d+-(alt|intFrom|intTo|kft|dir|spd)$/;
const isExplicitAwaRowClear = (key: string): boolean => AWA_ROW_KEY_RE.test(key);

/**
 * Parse & validasi argumen set_iamsar_fields — dipakai SERVER (ringkasan/log)
 * dan CLIENT (sebelum apply) satu sumber aturan. TIDAK pernah melempar;
 * semua kegagalan dikembalikan sebagai pesan terbaca.
 */
export function parseIamsarFieldsArgs(rawArgs: unknown): IamsarFieldsParseResult {
  const errors: string[] = [];
  const args = (rawArgs ?? {}) as Record<string, unknown>;
  const formId = typeof args.formId === 'string' ? args.formId.trim().toLowerCase() : '';
  if (!IAMSAR_FORM_IDS.includes(formId)) {
    return { ok: false, errors: [`formId "${formId || '(kosong)'}" tidak dikenal. Gunakan salah satu: ${IAMSAR_FORM_IDS.join(', ')}.`] };
  }
  let rawValues = args.values;

  // Normalisasi toleransi variasi LLM: bila model mengirimkan array observasi/windData
  // pada iamsar-awa atau iamsar-asw, petakan ke storeKey baris terdaftar.
  const rowVariation = formId === 'iamsar-awa' || formId === 'iamsar-asw'
    ? normalizeIamsarRowVariation(formId, args)
    : null;
  if (rowVariation) rawValues = rowVariation;

  if (typeof rawValues !== 'object' || rawValues === null || Array.isArray(rawValues)) {
    return { ok: false, errors: ['values wajib objek {storeKey: nilai string}.'] };
  }
  const entries = Object.entries(rawValues as Record<string, unknown>);
  if (entries.length === 0) {
    return { ok: false, errors: ['values kosong — sediakan minimal satu storeKey.'] };
  }
  if (entries.length > MAX_FIELDS_PER_CALL) {
    errors.push(`values berisi ${entries.length} storeKey — maksimal ${MAX_FIELDS_PER_CALL} per panggilan; pecah ke beberapa panggilan per form.`);
  }
  const values: Record<string, string> = {};
  // Kunci asing TIDAK lagi menggagalkan seluruh panggilan (kasus nyata:
  // satu storeKey rekaan model membuat SELURUH ekstraksi form itu kosong —
  // "isi worksheet masih banyak yang kosong"). Kunci tidak terdaftar
  // dibuang dan dilaporkan; sisanya tetap diterapkan.
  const ignoredKeys: string[] = [];
  // Validasi PER FORM: field input form aktif + kunci keputusan rantainya.
  const formEntry = FORM_INDEX.find((f) => f.formId === formId);
  const validKeys = new Set([
    ...(formEntry?.inputKeys ?? []),
    ...(IAMSAR_DECISION_KEYS[formId] ?? []),
  ]);
  for (const [rawKey, raw] of entries) {
    let key = rawKey.trim();
    // Normalisasi bila model/riwayat menghasilkan format double-r (mis. awa.A.1-rr1-dir -> awa.A.1-r1-dir)
    key = key.replace(/-rr(\d+)-/, '-r$1-');
    // Kunci bersama identitas (id.searchObject, id.caseTitle, id.searchPlan,
    // …) sah untuk FORM MANA PUN (instruksi AI: identitas header cukup
    // SEKALI pada salah satu panggilan — form tanpa kotak fisik itu tidak
    // menolak seluruh panggilan; id.searchObject ditahan client sebagai
    // usulan kartu konfirmasi, id.dateTime di-rute splitIamsarFieldsCall
    // ke form pemiliknya).
    if (!validKeys.has(key) && !IAMSAR_SHARED_IDENTITY_KEYS.has(key)) {
      ignoredKeys.push(key);
      continue;
    }
    const value = typeof raw === 'string'
      ? raw
      : typeof raw === 'number' || typeof raw === 'boolean'
        ? String(raw)
        : '';
    if (!value.trim()) {
      // KOSONG EKSPLISIT baris AWA (sintesis deterministik memilih baris angin
      // ≤ ketinggian distress: baris soal di atas ketinggian pesawat tidak
      // dipakai AWA dan harus hilang dari worksheet — nilai '' menimpa isian
      // model pada kunci yang sama saat panggilan digabung). Hanya kunci baris
      // AWA yang boleh '' (kunci lain tetap wajib berisi).
      if (!isExplicitAwaRowClear(key)) {
        errors.push(`values["${key}"]: nilai wajib string/angka yang tidak kosong.`);
        continue;
      }
      values[key] = '';
      continue;
    }
    // FORMAT TANGGAL-WAKTU BASARNAS (permintaan operator — semua tanggal-
    // waktu profil IAMSAR memakai format Basarnas "MMDD.HHMM Z"): nilai
    // distress/datum time apa pun yang bisa diparse dinormalkan lewat parser
    // TW/DTG tab Penghitungan Dasar (zona eksplisit digeser ke UTC); kotak
    // Date/time lampiran L (id.dateTime) dinormalkan ke format yang SAMA;
    // nilai yang tidak bisa diparse diteruskan apa adanya (tidak dianggap
    // error — engine/tampilan yang memutuskan). Idempoten untuk nilai yang
    // sudah Basarnas.
    // FRASA DDG (permintaan operator "isikan waktu saja"): "Datum time:
    // TW 1115 0700 Z" → jam DATUM = HHMM TERAKHIR frasa ("0700 Z") — "TW
    // 1115" adalah Time Word, BUKAN tanggal (parser DTG lama salah membaca
    // "1115" sebagai MMDD). Kotak Time baris Datum L-18 (eg.time) = waktu
    // saja "HHMM Z".
    const trimmedValue = value.trim();
    let normalized: string | null = null;
    if (key === 'eg.time') {
      normalized = basarnasClockZ(trimmedValue);
    } else if (key === 'asw.distressTime' || key === 'asw.datumTime' || key === IAMSAR_DATUM_DATE_TIME_KEY) {
      normalized = isBasarnasTimePhrase(trimmedValue)
        ? (basarnasClockZ(trimmedValue) ?? toBasarnasDtgZ(trimmedValue))
        : (toBasarnasDtgZ(trimmedValue) ?? basarnasClockZ(trimmedValue));
    } else if (key === 'id.searchPlan') {
      // Lingkaran Search plan membandingkan huruf persis "A"/"B"/"C" —
      // toleransi varian LLM ("plan A", "a", "Search plan B") → huruf tunggal.
      const letter = /([ABC])/.exec(trimmedValue.toUpperCase())?.[1] ?? null;
      if (letter) normalized = letter;
    } else if (key === 'zta.visNm') {
      // Visibilitas aktual (NM) — "5 NM" / "5,5" / "vis 10" → angka desimal.
      const m = /(\d{1,3}(?:[.,]\d+)?)/.exec(trimmedValue);
      if (m) normalized = m[1].replace(',', '.');
    } else if (key === 'zta.weather') {
      // Band cuaca Table N-7 — toleransi varian LLM (Indonesia/Inggris).
      const s = trimmedValue.toLowerCase();
      if (/calm|tenang|cerah|nett/.test(s)) normalized = 'calm';
      else if (/moderate|sedang/.test(s)) normalized = 'moderate';
      else if (/severe|berat|buruk|kasar|badai|storm/.test(s)) normalized = 'severe';
    } else if (key === 'ea.datumKind') {
      // Jenis datum worksheet EA — toleransi varian LLM ('single'/'titik'
      // → 'point', 'garis' → 'line') agar rumus Ao/Co/So menyala.
      const s = trimmedValue.toLowerCase();
      if (/point|single|titik|tunggal/.test(s)) normalized = 'point';
      else if (/leeway|divergen/.test(s)) normalized = 'leeway';
      else if (/line|garis/.test(s)) normalized = 'line';
    } else if (/^zta\.c\d+\.dep$/.test(key)) {
      // Waktu keberangkatan kolom L-1 → kanonik "HH:MM" (parser ETA hanya
      // menerima HH:MM/HH.MM — format padat "0100" membuat ETA/Sunset/T/Z
      // seluruhnya kosong).
      const m = /^(\d{1,2})[:.]?(\d{2})$/.exec(trimmedValue);
      if (m) {
        const hh = Number(m[1]);
        const mm = Number(m[2]);
        if (hh <= 23 && mm <= 59) normalized = `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
      }
    }
    const maxLength = key === 'asw.sourceWindData' ? 2000 : MAX_VALUE_LENGTH;
    values[key] = (normalized ?? trimmedValue).slice(0, maxLength);
  }
  if (Object.keys(values).length === 0) {
    // Tidak ada satu pun nilai valid — bila semuanya kunci asing, laporkan
    // (ok:false) supaya model mendapat umpan balik; selain itu struktur args.
    if (ignoredKeys.length > 0) {
      return {
        ok: false,
        errors: [
          `semua storeKey tidak terdaftar dan dibuang: ${ignoredKeys.slice(0, 8).join(', ')}${ignoredKeys.length > 8 ? ' …' : ''} — gunakan daftar kunci pada deskripsi tool (formId ${formId}).`,
        ],
      };
    }
    return { ok: false, errors: ['tidak ada nilai valid untuk diterapkan.'] };
  }
  if (errors.length > 0) return { ok: false, errors };
  return { ok: true, applied: { formId, values }, ignored: ignoredKeys };
}

/** Nama tool profil IAMSAR (deklarasi = set_iamsar_fields +
 *  set_iamsar_asset_allocation_case + klarifikasi ask_for_case_data). */
export const IAMSAR_TOOL_NAMES = [
  IAMSAR_SET_FIELDS_TOOL_NAME,
  'set_iamsar_asset_allocation_case',
  'ask_for_case_data',
] as const;

/** Nama tool alokasi aset profil IAMSAR (dipakai normalizer + forced retry). */
export const IAMSAR_ASSET_ALLOCATION_TOOL_NAME = 'set_iamsar_asset_allocation_case';

export interface IamsarObjectProposal {
  proposed: string;
  formId: string;
}

export interface IamsarDatumTimeProposal {
  proposed: string;
  distressPlus: string | null;
  formId: string;
}

export interface IamsarProposalExtraction {
  /** Minimal SATU panggilan set_iamsar_fields ada di respons analisis. */
  hasIamsarCalls: boolean;
  /** formId panggilan IAMSAR pertama — carrier kartu fallback manual. */
  firstFormId: string;
  objectProposal: IamsarObjectProposal | null;
  datumTimeProposal: IamsarDatumTimeProposal | null;
}

/**
 * EKSTRAKSI USULAN KARTU SEKETIKA RESPONS ANALISIS TIBA — TANPA menerapkan
 * apa pun (permintaan operator: kartu konfirmasi Search object/Datum time
 * tampil LANGSUNG begitu analisa selesai, tidak lagi menunggu operator
 * menekan "Konfirmasi & Terapkan"). Fungsi MURNI MEMBACA args tool: tidak
 * ada store yang ditulis di sini; penerapan nilai tetap butuh konfirmasi
 * operator di kartu masing-masing (handleConfirmIamsarObject / handleConfirm
 * IamsarDatumTime), dan field worksheet lain tetap lewat pratinjau apply.
 *
 * - Search object: usulan dari values panggilan sah (parse), atau diselamatkan
 *   dari args mentah panggilan gagal validasi (satu kunci asing tidak lagi
 *   membuang usulan objek — paritas dengan jalur apply).
 * - Datum time: usulan asw.datumTime (dinormalkan Basarnas "MMDD.HHMM Z")
 *   + kandidat hitung distress + interval; TIDAK diusulkan bila kunci
 *   bersama id.dateTime ikut dikirim model ATAU sudah terisi store (nilai
 *   AI sudah ada lewat apply — kartu tidak perlu menanyakannya lagi).
 *
 * `context` = nilai store yang dibaca pemanggil (client): kunci bersama
 * id.dateTime dan intervalHours (K-13 B.2) untuk kandidat distress+interval.
 */
export function extractIamsarProposalsFromCalls(
  calls: ReadonlyArray<{ name: string; args: Record<string, unknown> }>,
  context?: { sharedDateTime?: string; intervalHours?: string },
): IamsarProposalExtraction {
  let firstFormId = '';
  let objectProposal: IamsarObjectProposal | null = null;
  let datumTimeProposal: IamsarDatumTimeProposal | null = null;
  let argsSetSharedDateTime = false;
  // Gabungan nilai waktu yang relevan dari SEMUA panggilan: nilai sah hasil
  // parse (sudah dinormalkan Basarnas oleh parseIamsarFieldsArgs) + teks
  // mentah yang selamat dari panggilan gagal validasi.
  const merged: Record<string, string> = {};
  for (const call of calls) {
    if (call.name !== IAMSAR_SET_FIELDS_TOOL_NAME) continue;
    const args = call.args ?? {};
    const rawFormId = typeof args.formId === 'string' ? args.formId.trim() : '';
    if (!firstFormId) firstFormId = rawFormId || 'iamsar-k13-datum';
    const rawValues = args.values;
    const rawObject = rawValues && typeof rawValues === 'object' && !Array.isArray(rawValues)
      ? (rawValues as Record<string, unknown>)[IAMSAR_SEARCH_OBJECT_KEY]
      : undefined;
    const parsed = parseIamsarFieldsArgs(args);
    if (parsed.ok) {
      if (parsed.applied.values[IAMSAR_DATUM_DATE_TIME_KEY]) argsSetSharedDateTime = true;
      const { values, proposal } = splitIamsarSearchObjectProposal(parsed.applied.values);
      if (proposal !== null && !objectProposal) {
        objectProposal = { proposed: proposal, formId: parsed.applied.formId };
      }
      for (const key of ['asw.datumTime', 'asw.distressTime', 'intervalHours'] as const) {
        const v = values[key];
        if (v && !merged[key]) merged[key] = v;
      }
    }
    // Panggilan gagal validasi: usulan objek dari args mentah tetap diselamatkan.
    if (!objectProposal && typeof rawObject === 'string' && rawObject.trim()) {
      objectProposal = {
        proposed: rawObject.trim().slice(0, MAX_VALUE_LENGTH),
        formId: rawFormId || 'iamsar-k13-datum',
      };
    }
    if (rawValues && typeof rawValues === 'object' && !Array.isArray(rawValues)) {
      for (const [key, raw] of Object.entries(rawValues as Record<string, unknown>)) {
        if (key === IAMSAR_DATUM_DATE_TIME_KEY && typeof raw === 'string' && raw.trim()) {
          argsSetSharedDateTime = true;
        }
        if (
          (key === 'asw.datumTime' || key === 'asw.distressTime' || key === 'intervalHours')
          && typeof raw === 'string' && raw.trim() && !merged[key]
        ) {
          merged[key] = raw.trim();
        }
      }
    }
  }
  const hasIamsarCalls = firstFormId !== '';
  const proposedRaw = (merged['asw.datumTime'] ?? '').trim();
  const sharedFilled = argsSetSharedDateTime || (context?.sharedDateTime ?? '').trim() !== '';
  if (hasIamsarCalls && proposedRaw && !sharedFilled) {
    const proposed = toBasarnasDtgZ(proposedRaw) ?? proposedRaw;
    const distressRaw = (merged['asw.distressTime'] ?? '').trim();
    const distressNorm = distressRaw ? (toBasarnasDtgZ(distressRaw) ?? distressRaw) : '';
    const intervalH = parseFloat((merged['intervalHours'] || context?.intervalHours || '').trim());
    const distressPlus = distressNorm && Number.isFinite(intervalH) && intervalH > 0
      ? addBasarnasDtgHours(distressNorm, intervalH)
      : null;
    datumTimeProposal = { proposed, distressPlus, formId: firstFormId || 'iamsar-zta' };
  }
  return {
    hasIamsarCalls,
    firstFormId: firstFormId || 'iamsar-k13-datum',
    objectProposal,
    datumTimeProposal,
  };
}

/**
 * Instruksi paksa (jaring pengaman soal kasus tanpa panggilan tool) profil
 * IAMSAR — pasangan FORCED_RETRY_INSTRUCTION AusSAR.
 */
export const IAMSAR_FORCED_RETRY_INSTRUCTION = 'PENTING: ini soal kasus perencanaan SAR metode IAMSAR. Panggil SEKARANG, pada respons ini, tool set_iamsar_fields untuk SETIAP form IAMSAR yang relevan dengan data dari soal — satu panggilan per form, SEMUA dalam SATU respons (mis. iamsar-awa untuk angin atas K-10, iamsar-adw untuk drift K-6/K-7, iamsar-asw untuk angin permukaan + Distress/Datum Time K-19, iamsar-twc untuk arus laut K-22 (twc.path "computed" + twc.B.2b-dir/twc.B.2b-spd dari soal), iamsar-lw untuk leeway jenis objek K-28 (lw.entry: life raft/PIW/kapal dari soal), iamsar-k13-datum untuk Datum K-13/K-14, iamsar-zta untuk usaha pencarian total L-2 (isi JUGA zta.visNm visibilitas NM dari soal bila menyebut + zta.weather band cuaca calm/moderate/severe — kunci lookup tabel Appendix N baris Wu/fw worksheet L-1), iamsar-ea untuk alokasi usaha L-7/L-8, iamsar-ea-gen untuk worksheet generalized L-18/L-19 bila soal memakai grid sel pencarian (ukuran sel eg.cellW/eg.cellH), iamsar-total-e untuk Total probable error K-31 bila soal menyebut alat navigasi/GPS). KHUSUS iamsar-asw: salin SETIAP baris angin permukaan dari soal sebagai tuple time/dir/spd pada indeks yang sama; jangan hilangkan wind direction atau wind speed yang tertulis, jangan potong ke rentang distress–datum, pertahankan urutan dan pengulangan jam 00/06 lintas tanggal. ALOKASI ASET SRU: bila soal menyebut SRU/alut pencari, panggil JUGA tool set_iamsar_asset_allocation_case SEKALI UNTUK SETIAP SRU dengan sruName berbeda — 1 alut = 1 lembar, SEMUA dalam respons yang sama (mis. 1 fixed wing + 1 helikopter + 1 kapal = 3 panggilan → aplikasi membuat 3 lembar: 2 lembar Alokasi Aset Udara untuk fixed wing + helikopter dan 1 lembar Alokasi Aset Laut untuk kapal — begitu seterusnya sesuai jumlah SRU di soal). Klasifikasikan alut udara (fixed-wing-aircraft/helicopter) atau laut (rescue-vessel/patrol-boat/rib/sea-rider) dari jenis alut di soal; koordinat pangkalan yang TERCANTUM di soal WAJIB dipakai apa adanya sebagai homeBaseLat/homeBaseLng (DILARANG mengganti dengan bandara/dermaga terdekat); bila soal tidak memberi koordinat pangkalan, resolusikan nama bandara/dermaga pada peta ONC dan nyatakan sebagai asumsi; KIRIM JUGA tafCondition (cerah/inter/tempo — mis. "TAF Inter" → inter), airEngineType (piston/turbine dari jenis mesin di soal; helikopter tidak perlu), dan pic (nama captain bila soal menyebut) — lembar EST asli alut udara membutuhkan mesin & TAF (TAF inter = 30 menit komponen TSF); kosongkan hanya bila soal tidak menyebut. Pada form ber-header mana pun yang kamu panggil (mis. iamsar-awa, iamsar-asw, iamsar-ea) isi JUGA identitas header dari analisis soal — cukup SEKALI pada salah satu panggilan (kunci id.* dibagi seluruh worksheet): id.caseTitle (JUDUL KASUS = SUBJEK KORBAN + JENIS KEJADIAN yang tertulis di soal, mis. "PK-TAL Rusak Mesin" (pesawat PK-TAL kerusakan mesin), "PK-TAL Lost Contact", "KM Sinar Jaya Tenggelam" — SUBJEK = pesawat/kapal KORBAN dari narasi (callsign/registrasi/nama kapal); DILARANG memakai nama/jenis SRU/alut PENCARI dari tabel data SRU (HR-3604, PK-ELS, KN SAR Drupada, "SRU Kapal", "Helikopter", "Rescue Boat") sebagai case title — itu alut pencari, bukan korban), id.date JANGAN dikirim (kotak Date otomatis TANGGAL SAAT INPUT — Basarnas MMDD), id.caseNumber & id.datumNumber ("01" bila soal tidak menyebut), id.searchPlan ("A" bila tidak menyebut), id.searchObject (OBJEK YANG DICARI hasil analisis soal — life raft/PIW/pesawat korban, BUKAN alut pencari — diterapkan aplikasi setelah operator konfirmasi pilihan di kartu chat, jadi kirim usulan terbaik dari soal) dan id.dateTime (tanggal-jam DATUM hasil analisis soal — kotak "Date/time" worksheet lampiran L, format apa pun dikonversi aplikasi ke Basarnas "MMDD.HHMM Z"). RANTAI DATUM: kotak Datum worksheet lampiran L (titik G.1/G.2, Time, Total probable error E) DIHITUNG ENGINE aplikasi dari worksheet hulu — melewatkan iamsar-twc ATAU iamsar-lw membuat seluruh baris Datum kosong, jadi WAJIB ikut dipanggil bila soal menyebut arus dan jenis objek; bila soal tidak menyebut arus, sebutkan datanya kurang (jangan mengarang). HANYA storeKey terdaftar yang boleh diisi. FAKTA soal yang wajib dan benar-benar tidak ada JANGAN dikarang: sebutkan di jawaban dan tanyakan via ask_for_case_data; form lain yang datanya lengkap tetap dipanggil. Pilihan planner (trial C, kurva POD, kondisi kurva fs) pakai default standar IAMSAR tanpa bertanya dan nyatakan sebagai asumsi.';
