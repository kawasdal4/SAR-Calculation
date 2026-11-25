/**
 * Debug 2: paced walk (2s antar request) untuk titik laut — cari desa
 * tercakup BMKG pertama, cetak jaraknya. Batas 40 kandidat.
 */
const DATASET_BASE =
  'https://raw.githubusercontent.com/open-admin-data/indonesia-administrative-divisions/main/data';

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371.0088;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

async function fetchJson<T>(url: string): Promise<T> {
  const res = await fetch(url, {
    headers: { 'User-Agent': 'sar-workbench/1.0 (debug)' },
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) throw new Error(`upstream ${res.status}: ${url}`);
  return (await res.json()) as T;
}

const lat = Number(process.argv[2] ?? -5.5);
const lng = Number(process.argv[3] ?? 112.3);
const MAX = Number(process.argv[4] ?? 40);
const GAP_MS = Number(process.argv[5] ?? 2000);
console.log(`Titik: ${lat}, ${lng} — pacing ${GAP_MS} ms, max ${MAX} kandidat`);

const districts = await fetchJson<Array<Record<string, any>>>(`${DATASET_BASE}/all-district.json`);
let nearest: { slug: string; prov: string; km: number } | null = null;
for (const r of districts) {
  const dLat = Number(r.geo?.lat);
  const dLon = Number(r.geo?.lon);
  if (!Number.isFinite(dLat) || !Number.isFinite(dLon)) continue;
  const prov = r.ancestors?.find((a: any) => a.level === 1);
  const slug = prov?.name?.slug;
  if (!slug) continue;
  const km = haversineKm(lat, lng, dLat, dLon);
  if (!nearest || km < nearest.km) nearest = { slug, prov: prov?.name?.local ?? slug, km };
}
console.log(`Provinsi terdekat: ${nearest?.prov} (${nearest?.slug})`);

const villages = await fetchJson<Array<Record<string, any>>>(
  `${DATASET_BASE}/village-by-province/${nearest!.slug}.json`,
);
const recs = villages
  .map((r) => ({
    id: r.code?.id as string,
    desa: r.name?.local ?? '-',
    lat: Number(r.geo?.lat),
    lon: Number(r.geo?.lon),
  }))
  .filter((r) => r.id && Number.isFinite(r.lat))
  .sort((a, b) => haversineKm(lat, lng, a.lat, a.lon) - haversineKm(lat, lng, b.lat, b.lon));

const dotted = (id: string) =>
  id.replace(/\D/g, '').length >= 10
    ? `${id.slice(0, 2)}.${id.slice(2, 4)}.${id.slice(4, 6)}.${id.slice(6, 10)}`
    : id;
let hit = 0;
for (let i = 0; i < Math.min(MAX, recs.length); i++) {
  const v = recs[i];
  const km = haversineKm(lat, lng, v.lat, v.lon).toFixed(1);
  if (i > 0) await new Promise((r) => setTimeout(r, GAP_MS));
  const adm4 = dotted(v.id);
  let res: Response;
  try {
    res = await fetch(`https://api.bmkg.go.id/publik/prakiraan-cuaca?adm4=${adm4}`, {
      headers: { 'User-Agent': 'sar-workbench/1.0 (debug)' },
      signal: AbortSignal.timeout(15_000),
    });
  } catch (e) {
    console.log(`  neterr ${adm4} ${v.desa} (${km} km)`);
    continue;
  }
  if (res.ok) {
    const j: any = await res.json();
    const days = j.data?.[0]?.cuaca ?? [];
    let n = 0;
    for (const day of days) n += day.length;
    const first = days[0]?.[0]?.datetime;
    const last = days[days.length - 1]?.[days[days.length - 1].length - 1]?.datetime;
    console.log(`  HIT  ${adm4} ${v.desa} (${km} km): ${n} entri, ${first} → ${last}`);
    hit++;
    if (hit >= 2) break;
  } else if (res.status === 429) {
    console.log(`  429  ${adm4} ${v.desa} (${km} km) — RATE LIMITED, tunggu 10s…`);
    await new Promise((r) => setTimeout(r, 10_000));
  } else {
    console.log(`  miss ${adm4} ${v.desa} (${km} km): HTTP ${res.status}`);
  }
}
console.log(hit === 0 ? 'TIDAK ADA HIT dalam batas kandidat' : `selesai, ${hit} hit`);
