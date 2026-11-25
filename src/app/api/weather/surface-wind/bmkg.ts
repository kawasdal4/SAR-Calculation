/**
 * Helper server untuk API terbuka BMKG (prakiraan angin permukaan 10 m).
 *
 * API terbuka BMKG (api.bmkg.go.id/publik/prakiraan-cuaca) hanya menerima
 * kode wilayah adm4 (desa/kelurahan format Kemendagri "XX.XX.XX.XXXX"),
 * BUKAN lat/lon. TERVERIFIKASI 2026-11-25: cakupan BMKG mencakup SELURUH
 * KECAMATAN (titik prakiraan per kecamatan) lewat kode KEMENDAGRI kanonik:
 *  - "adm3.1001" = kelurahan pertama (wilayah urban),
 *  - "adm3.2001" = desa pertama (wilayah rural).
 * PERINGATAN PENTING: kode desa pada dataset open-admin-data (mis. "...0008")
 * BUKAN skema Kemendagri — probe dengan kode itu 404 hampir selalu (inilah
 * sebab walk lama nyaris selalu gagal dan dikira "cakupan sparse"). Oleh
 * karena itu kode diresolve dari 6 digit pertama id dataset (adm3 kecamatan,
 * yang VALID) + sufiks kanonik .1001/.2001; nama & koordinat FINAL diambil
 * dari respons BMKG (lokasi) — bukan dari desa dataset. Hasil (positif &
 * negatif) di-cache di memori proses. Tidak ada koordinat/kode yang dikarang
 * di repo ini (aturan GEMINI.md §3); atribusi BMKG wajib dan dicantumkan di UI.
 */

import dns from 'node:dns';

// marine-api.open-meteo.com punya rekam AAAA (IPv6) — undici Node mencoba
// IPv6 dulu lalu ETIMEDOUT di host tanpa rute IPv6 (terverifikasi 2026-11-25).
// Paksa urutan DNS IPv4-dulu untuk seluruh proses (aman juga di Vercel).
try {
  dns.setDefaultResultOrder('ipv4first');
} catch {
  /* runtime non-node (edge) — biarkan default */
}

const DATASET_BASE =
  'https://raw.githubusercontent.com/open-admin-data/indonesia-administrative-divisions/main/data';
const BMKG_ENDPOINT = 'https://api.bmkg.go.id/publik/prakiraan-cuaca';

const DATASET_TTL_MS = 24 * 60 * 60 * 1000; // indeks wilayah: sehari
const FORECAST_TTL_MS = 30 * 60 * 1000; // prakiraan BMKG: 30 menit
const WALK_CACHE_TTL_MS = 60 * 60 * 1000; // hasil walk per sel koordinat: 1 jam
const NEG_TTL_MS = 6 * 60 * 60 * 1000; // adm4 yang pernah 404: skip 6 jam
const FETCH_TIMEOUT_MS = 15_000;
const WALK_BATCH = 3; // probe paralel per batch — BMKG membatasi laju (HTTP 429
// terverifikasi 2026-11: ±13 request beruntun dalam ~3 detik sudah diblokir,
// burst 12 paralel pasti kena), jadi batch kecil + jeda panjang.
const WALK_MAX_CANDIDATES = 72; // batas total desa yang di-probe per permintaan
const WALK_BATCH_DELAY_MS = 800; // jeda antar batch — sopan ke server BMKG
const RATE_LIMIT_TTL_MS = 5 * 60 * 1000; // sel koordinat dipause 5 menit saat 429

/** BMKG membatasi laju permintaan (HTTP 429) — sementara, bukan tak tercakup. */
class BmkgRateLimited extends Error {}
function isRateLimited(err: unknown): boolean {
  return err instanceof BmkgRateLimited;
}

export interface BmkgLocation {
  adm4: string;
  desa: string;
  kecamatan: string;
  kotkab: string;
  provinsi: string;
  lat: number;
  lon: number;
  distanceKm: number;
}

export interface BmkgHourEntry {
  /** Kunci jam UTC "YYYY-MM-DDTHH". */
  hourKey: string;
  /** Arah angin DARI (derajat True). */
  wdDeg: number;
  /** Kecepatan angin km/jam (apa adanya dari BMKG; konversi knots di pemanggil). */
  wsKmh: number;
  /** Jarak pandang (visibility) km dari BMKG — null bila tidak disediakan titik ini. */
  vsKm: number | null;
}

export interface BmkgForecast {
  entries: BmkgHourEntry[];
  analysisDate: string;
  location: BmkgLocation;
}

interface DistrictRec {
  lat: number;
  lon: number;
  provSlug: string;
  provinsi: string;
}

interface VillageRec {
  id: string;
  desa: string;
  kecamatan: string;
  kotkab: string;
  provinsi: string;
  lat: number;
  lon: number;
}

// Cache modul proses server. Indeks kecamatan bersifat global (dipakai
// koordinat mana pun); daftar desa di-cache PER PROVINSI — provinsi penentu
// tergantung koordinat, jadi tidak boleh dibuat cache global tunggal.
const cacheRef: {
  districtsIndex: { recs: DistrictRec[]; t: number } | null;
  villagesByProv: Map<string, { recs: VillageRec[]; t: number }>;
} = { districtsIndex: null, villagesByProv: new Map() };
type WalkReason = 'covered' | 'no-coverage' | 'rate-limited' | 'error';
const walkCache = new Map<string, { data: BmkgForecast | null; reason?: WalkReason; t: number }>();
const negativeAdm4 = new Map<string, number>();

function freshT(store: { t: number } | undefined | null, ttl: number): boolean {
  return !!store && Date.now() - store.t < ttl;
}

/** Jarak lingkaran besar (km) antara dua titik derajat desimal. */
export function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371.0088;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

function toNum(v: unknown): number {
  const n = typeof v === 'number' ? v : Number.parseFloat(String(v ?? ''));
  return Number.isFinite(n) ? n : Number.NaN;
}

/** "1101010001" (10 digit) → "11.01.01" (adm3 kecamatan, 6 digit pertama = kode Kemendagri yang valid). */
function adm3Of(id: string): string {
  const raw = id.replace(/\D/g, '');
  return raw.length >= 6 ? `${raw.slice(0, 2)}.${raw.slice(2, 4)}.${raw.slice(4, 6)}` : raw;
}

async function fetchJson<T>(url: string): Promise<T> {
  const res = await fetch(url, {
    headers: { 'User-Agent': 'sar-workbench/1.0 (asw surface wind proxy)' },
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    cache: 'no-store',
  });
  if (!res.ok) throw new Error(`upstream ${res.status}: ${url}`);
  return (await res.json()) as T;
}

/**
 * Daftar desa pada provinsi kecamatan terdekat dari koordinat, terurut jarak.
 * Dua tahap (indeks kecamatan global → file desa per provinsi) agar payload
 * per proses kecil dan provinsi selalu dipilih berdasarkan koordinat kini.
 */
async function nearestVillages(lat: number, lng: number): Promise<VillageRec[]> {
  // 1) Indeks kecamatan (7.215 baris, koordinat) — cache proses 24 jam.
  if (!(freshT(cacheRef.districtsIndex, DATASET_TTL_MS) && cacheRef.districtsIndex)) {
    type RawRec = {
      ancestors?: Array<{ level?: number; name?: { local?: string; slug?: string } }>;
      geo?: { lat?: unknown; lon?: unknown };
    };
    const raw = await fetchJson<RawRec[]>(`${DATASET_BASE}/all-district.json`);
    const recs: DistrictRec[] = [];
    for (const r of raw) {
      const dLat = toNum(r.geo?.lat);
      const dLon = toNum(r.geo?.lon);
      const prov = r.ancestors?.find((a) => a.level === 1);
      const provSlug = prov?.name?.slug; // slug ada di dalam objek name ("aceh-11")
      if (!Number.isFinite(dLat) || !Number.isFinite(dLon) || !provSlug) continue;
      recs.push({ lat: dLat, lon: dLon, provSlug, provinsi: prov?.name?.local ?? provSlug });
    }
    if (recs.length === 0) throw new Error('indeks wilayah kosong');
    cacheRef.districtsIndex = { recs, t: Date.now() };
  }

  // 2) Provinsi penentu = kecamatan terdekat dari KOORDINAT INI.
  let nearest: DistrictRec | null = null;
  let nearestKm = Number.POSITIVE_INFINITY;
  for (const d of cacheRef.districtsIndex!.recs) {
    const km = haversineKm(lat, lng, d.lat, d.lon);
    if (km < nearestKm) {
      nearestKm = km;
      nearest = d;
    }
  }
  if (!nearest) throw new Error('wilayah Indonesia tidak ditemukan untuk koordinat ini');

  // 3) Daftar desa provinsi terpilih — cache per provinsi 24 jam.
  let vEntry = cacheRef.villagesByProv.get(nearest.provSlug);
  if (!(freshT(vEntry, DATASET_TTL_MS) && vEntry)) {
    type VillageRaw = {
      code?: { id?: string };
      name?: { local?: string };
      parent?: { name?: { local?: string } };
      ancestors?: Array<{ level?: number; name?: { local?: string } }>;
      geo?: { lat?: unknown; lon?: unknown };
    };
    const villagesRaw = await fetchJson<VillageRaw[]>(
      `${DATASET_BASE}/village-by-province/${nearest.provSlug}.json`,
    );
    const recs: VillageRec[] = [];
    for (const r of villagesRaw) {
      const vLat = toNum(r.geo?.lat);
      const vLon = toNum(r.geo?.lon);
      const id = r.code?.id;
      if (!id || !Number.isFinite(vLat) || !Number.isFinite(vLon)) continue;
      recs.push({
        id,
        desa: r.name?.local ?? id,
        kecamatan: r.parent?.name?.local ?? '-',
        kotkab: r.ancestors?.find((a) => a.level === 2)?.name?.local ?? '-',
        provinsi: nearest.provinsi,
        lat: vLat,
        lon: vLon,
      });
    }
    if (recs.length === 0) throw new Error(`desa provinsi ${nearest.provSlug} kosong`);
    vEntry = { recs, t: Date.now() };
    cacheRef.villagesByProv.set(nearest.provSlug, vEntry);
  }
  return [...vEntry.recs].sort(
    (a, b) => haversineKm(lat, lng, a.lat, a.lon) - haversineKm(lat, lng, b.lat, b.lon),
  );
}

/** Prakiraan angin permukaan BMKG per jam UTC untuk satu adm4.
 * Nama & koordinat FINAL diambil dari respons BMKG (lokasi) — kode probe
 * kanonik kecamatan tidak selalu bernama desa dataset. */
async function fetchBmkgForecast(loc: BmkgLocation): Promise<BmkgForecast> {
  const json = await fetchJson<{
    data?: Array<{
      lokasi?: Record<string, unknown>;
      cuaca?: Array<Array<Record<string, unknown>>>;
    }>;
  }>(`${BMKG_ENDPOINT}?adm4=${encodeURIComponent(loc.adm4)}`);

  // Respons BMKG memuat lokasi sebenarnya dari titik prakiraan — pakai itu.
  const lok = json.data?.[0]?.lokasi;
  const location: BmkgLocation = lok
    ? {
        adm4: typeof lok.adm4 === 'string' && lok.adm4 ? lok.adm4 : loc.adm4,
        desa: typeof lok.desa === 'string' && lok.desa ? lok.desa : loc.desa,
        kecamatan: typeof lok.kecamatan === 'string' && lok.kecamatan ? lok.kecamatan : loc.kecamatan,
        kotkab: typeof lok.kotkab === 'string' && lok.kotkab ? lok.kotkab : loc.kotkab,
        provinsi: typeof lok.provinsi === 'string' && lok.provinsi ? lok.provinsi : loc.provinsi,
        lat: Number.isFinite(toNum(lok.lat)) ? (toNum(lok.lat) as number) : loc.lat,
        lon: Number.isFinite(toNum(lok.lon)) ? (toNum(lok.lon) as number) : loc.lon,
        distanceKm: loc.distanceKm,
      }
    : loc;

  const flat: BmkgHourEntry[] = [];
  let analysisDate = '';
  const days = json.data?.[0]?.cuaca ?? [];
  for (const day of days) {
    for (const e of day) {
      const dt = typeof e.datetime === 'string' ? e.datetime : '';
      const wd = toNum(e.wd_deg);
      const ws = toNum(e.ws);
      const vsRaw = e.vs;
      const vs = vsRaw === null || vsRaw === undefined ? null : toNum(vsRaw);
      if (!dt || !Number.isFinite(wd) || !Number.isFinite(ws)) continue;
      if (!analysisDate && typeof e.analysis_date === 'string') analysisDate = e.analysis_date;
      flat.push({
        hourKey: dt.slice(0, 13),
        wdDeg: ((wd % 360) + 360) % 360,
        wsKmh: ws,
        vsKm: vs !== null && Number.isFinite(vs) && vs > 0 ? vs : null,
      });
    }
  }
  if (flat.length === 0) throw new Error('BMKG tidak mengembalikan data prakiraan angin');
  return { entries: flat, analysisDate, location };
}

/**
 * Probe satu kecamatan dataset via KODE KEMENDAGRI KANONIK: "adm3.1001"
 * (kelurahan pertama) lalu "adm3.2001" (desa pertama). Kode desa dataset
 * ("...0008" dst.) BUKAN skema BMKG — 404 hampir selalu (bukti 2026-11-25).
 * 404 kedua kode → null (negatif di-cache), error jaringan/429 → throw.
 */
async function probeAdm4(v: VillageRec): Promise<BmkgForecast | null> {
  const adm3 = adm3Of(v.id);
  if (!/\d{2}\.\d{2}\.\d{2}/.test(adm3)) return null;
  const codes = [`${adm3}.1001`, `${adm3}.2001`];
  const baseLoc: Omit<BmkgLocation, 'adm4'> = {
    desa: v.desa,
    kecamatan: v.kecamatan,
    kotkab: v.kotkab,
    provinsi: v.provinsi,
    lat: v.lat,
    lon: v.lon,
    distanceKm: 0,
  };
  let lastNotFound = false;
  for (const adm4 of codes) {
    const neg = negativeAdm4.get(adm4);
    if (neg && Date.now() - neg < NEG_TTL_MS) {
      lastNotFound = true;
      continue;
    }
    try {
      return await fetchBmkgForecast({ adm4, ...baseLoc });
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (/upstream 429/.test(msg)) throw new BmkgRateLimited();
      if (/upstream 404|tidak ditemukan/.test(msg)) {
        negativeAdm4.set(adm4, Date.now());
        lastNotFound = true;
        continue;
      }
      throw err;
    }
  }
  return null;
}

/**
 * Resolve prakiraan BMKG untuk sebuah koordinat: walk KECAMATAN terdekat
 * (kode Kemendagri kanonik .1001/.2001 — cakupan titik BMKG per kecamatan,
 * terverifikasi 2026-11-25) per batch paralel sampai titik tercakup TERDEKAT.
 * Sel koordinat 0,05° di-cache 1 jam (positif maupun negatif) agar klik
 * berulang instan. Mengembalikan alasan bila gagal (no-coverage / 429 / error).
 */
export interface BmkgWalkResult {
  forecast: BmkgForecast | null;
  /** covered | no-coverage | rate-limited (BMKG 429) | error jaringan */
  reason: WalkReason;
  message?: string;
}

export async function resolveBmkgSurfaceWind(
  lat: number,
  lng: number,
  opts?: { maxCandidates?: number },
): Promise<BmkgForecast | null> {
  return (await resolveBmkgSurfaceWindDetailed(lat, lng, opts)).forecast;
}

/**
 * Resolve prakiraan BMKG untuk sebuah koordinat BESERTA alasan bila gagal —
 * MC route perlu membedakan "titik tak tercakup" (akhiri dengan GFS, tenang)
 * dari "BMKG membatasi laju 429" (coba lagi nanti) dan "error jaringan".
 */
export async function resolveBmkgSurfaceWindDetailed(
  lat: number,
  lng: number,
  opts?: { maxCandidates?: number },
): Promise<BmkgWalkResult> {
  const cellKey = `${(Math.round(lat * 20) / 20).toFixed(2)},${(Math.round(lng * 20) / 20).toFixed(2)}`;
  const cached = walkCache.get(cellKey);
  if (freshT(cached, WALK_CACHE_TTL_MS) && cached) {
    return { forecast: cached.data, reason: cached.data ? 'covered' : cached.reason ?? 'no-coverage' };
  }
  if (freshT(walkCache.get(`rate:${cellKey}`), RATE_LIMIT_TTL_MS)) {
    return { forecast: null, reason: 'rate-limited' };
  }

  const sorted = await nearestVillages(lat, lng);
  let best: { forecast: BmkgForecast; km: number } | null = null;

  // Cakupan BMKG berbasis KOTA (kotkab): terverifikasi 2026-11 — se-kota
  // Surabaya tercakup (termasuk desa pesisir utara), kabupaten tetangga tidak.
  // Jadi kandidat diurutkan: 1 desa TERDEKAT per kotkab dulu (jangkauan jauh
  // dengan sedikit probe), baru sisa desa berurutan jarak (presisi dalam kota
  // yang sudah ketahuan tercakup bila masih ada anggaran probe).
  const seenKotkab = new Set<string>();
  const cityFirsts: VillageRec[] = [];
  for (const v of sorted) {
    if (!seenKotkab.has(v.kotkab)) {
      seenKotkab.add(v.kotkab);
      cityFirsts.push(v);
    }
  }
  const cityIds = new Set(cityFirsts.map((v) => v.id));
  const ordered = [...cityFirsts, ...sorted.filter((v) => !cityIds.has(v.id))];

  try {
    for (let start = 0; start < Math.min(ordered.length, opts?.maxCandidates ?? WALK_MAX_CANDIDATES); start += WALK_BATCH) {
      const batch = ordered.slice(start, start + WALK_BATCH);
      if (start > 0) await new Promise((r) => setTimeout(r, WALK_BATCH_DELAY_MS));
      const probed = await Promise.all(
        batch.map(async (v) => {
          const forecast = await probeAdm4(v);
          // Jarak memakai KOORDINAT RESPONS BMKG (titik prakiraan sebenarnya),
          // bukan desa dataset — kode kanonik kecamatan bisa desa lain.
          const km = forecast
            ? haversineKm(lat, lng, forecast.location.lat, forecast.location.lon)
            : haversineKm(lat, lng, v.lat, v.lon);
          return { forecast, km };
        }),
      );
      for (const p of probed) {
        if (p.forecast && (best === null || p.km < best.km)) {
          best = { forecast: p.forecast, km: p.km };
        }
      }
      if (best) break; // batch terdekat yang memuat hit sudah memuat hit terdekat
    }
  } catch (err) {
    if (isRateLimited(err)) {
      // Jangan menghajar BMKG saat dibatasi: pause sel koordinat ini sebentar.
      walkCache.set(`rate:${cellKey}`, { data: null, reason: 'rate-limited', t: Date.now() });
      return { forecast: null, reason: 'rate-limited' };
    }
    return {
      forecast: null,
      reason: 'error',
      message: err instanceof Error ? err.message : 'kesalahan jaringan',
    };
  }

  if (best) {
    best.forecast.location.distanceKm = Math.round(best.km * 10) / 10;
    walkCache.set(cellKey, { data: best.forecast, reason: 'covered', t: Date.now() });
    return { forecast: best.forecast, reason: 'covered' };
  }
  walkCache.set(cellKey, { data: null, reason: 'no-coverage', t: Date.now() });
  return { forecast: null, reason: 'no-coverage' };
}

/** Cari entri jam persis; bila tidak ada, jam terdekat maksimum ±1 jam. */
export function pickBmkgHour(forecast: BmkgForecast, hourKey: string): BmkgHourEntry | null {
  const byKey = new Map(forecast.entries.map((e) => [e.hourKey, e]));
  const exact = byKey.get(hourKey);
  if (exact) return exact;
  const target = Date.parse(`${hourKey}:00:00Z`);
  if (!Number.isFinite(target)) return null;
  let best: BmkgHourEntry | null = null;
  let bestDiff = Number.POSITIVE_INFINITY;
  for (const e of forecast.entries) {
    const diff = Math.abs(Date.parse(`${e.hourKey}:00:00Z`) - target);
    if (diff < bestDiff) {
      bestDiff = diff;
      best = e;
    }
  }
  return best !== null && bestDiff <= 3_600_000 ? best : null;
}
