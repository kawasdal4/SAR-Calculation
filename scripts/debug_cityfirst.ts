/**
 * Debug 3: replicate the CITY-FIRST candidate ordering for a point, print the
 * first 24 candidates (1 nearest village per kotkab) and probe each — shows
 * exactly what resolveBmkgSurfaceWindDetailed does.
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

const lat = Number(process.argv[2] ?? -6.9);
const lng = Number(process.argv[3] ?? 112.6);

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
console.log(`Provinsi: ${nearest?.prov} (${nearest?.slug})`);

const villages = await fetchJson<Array<Record<string, any>>>(
  `${DATASET_BASE}/village-by-province/${nearest!.slug}.json`,
);
const recs = villages
  .map((r) => ({
    id: r.code?.id as string,
    desa: r.name?.local ?? '-',
    kotkab: r.ancestors?.find((a: any) => a.level === 2)?.name?.local ?? '-',
    lat: Number(r.geo?.lat),
    lon: Number(r.geo?.lon),
  }))
  .filter((r) => r.id && Number.isFinite(r.lat))
  .sort((a, b) => haversineKm(lat, lng, a.lat, a.lon) - haversineKm(lat, lng, b.lat, b.lon));

const seen = new Set<string>();
const cityFirsts: typeof recs = [];
for (const v of recs) {
  if (!seen.has(v.kotkab)) {
    seen.add(v.kotkab);
    cityFirsts.push(v);
  }
}
console.log(`cityFirsts (24 pertama dari ${cityFirsts.length} kotkab):`);

const dotted = (id: string) =>
  id.replace(/\D/g, '').length >= 10
    ? `${id.slice(0, 2)}.${id.slice(2, 4)}.${id.slice(4, 6)}.${id.slice(6, 10)}`
    : id;
for (const v of cityFirsts.slice(0, 24)) {
  const km = haversineKm(lat, lng, v.lat, v.lon).toFixed(1);
  const adm4 = dotted(v.id);
  await new Promise((r) => setTimeout(r, 1200));
  let status = 'neterr';
  try {
    const res = await fetch(`https://api.bmkg.go.id/publik/prakiraan-cuaca?adm4=${adm4}`, {
      headers: { 'User-Agent': 'sar-workbench/1.0 (debug)' },
      signal: AbortSignal.timeout(15_000),
    });
    status = String(res.status);
    if (res.ok) {
      console.log(`  HIT  ${adm4} ${v.desa} [${v.kotkab}] (${km} km)`);
      continue;
    }
  } catch {
    /* leave neterr */
  }
  console.log(`  ${status === '404' ? 'miss' : status}  ${adm4} ${v.desa} [${v.kotkab}] (${km} km)`);
}
