/**
 * Server-side proxy for LIVE forest vegetation lookups used by the AusSAR
 * Worksheet 3 (Land) "Ambil Vegetasi (Live)" button.
 *
 * Sumber yang diminta: data vegetasi hutan Indonesia dari Kementerian/
 * Instansi berwenang (KLHK — penutupan lahan; BRIN geoportal).
 *
 * REALITAS API (kejujuran sumber, aturan GEMINI.md §3, terverifikasi 2026-11):
 * - webgis.menlhk.go.id / sigap.menlhk.go.id / geoportal.brin.go.id TIDAK
 *   menyediakan endpoint query titik yang stabil & terbuka (server tidak
 *   dapat dijangkau / di balik proteksi).
 * - Route ini TETAP mencoba daftar endpoint resmi yang dikonfigurasi (bila
 *   suatu saat aktif / diakses dari jaringan yang diizinkan) dan memetakan
 *   kelas penutupan lahan ke kategori vegetasi IAMSAR (persentase tutupan:
 *   <15%, 15–60%, 60–85%, >85%).
 * - Bila SEMUA sumber gagal, route menjawab status 'unavailable' — TANPA
 *   mengarang nilai; UI mengarahkan planner memilih kategori manual.
 *
 * Contract:
 *   GET /api/geo/vegetation?lat=&lng=&heightFt=1000
 *   - Response: {
 *       ok: true,
 *       status: 'ok' | 'unavailable',
 *       source?, fetchedAt, vegetation?: '<15'|'15-60'|'60-85'|'>85',
 *       rawClass?, note, error?,
 *     }
 */

import { NextRequest, NextResponse } from 'next/server';
import { getSession, unauthorized } from '@/lib/auth';

const CACHE_TTL_MS = 60 * 60 * 1000;
const FETCH_TIMEOUT_MS = 12_000;

/** Endpoint resmi kandidat (dicoba berurutan; kunci layer per endpoint). */
const OFFICIAL_SOURCES = [
  {
    label: 'KLHK WebGIS — Penutupan Lahan (WFS)',
    wfs: 'https://webgis.menlhk.go.id/geoserver/wfs',
    layer: 'default:penutupan_lahan',
  },
  {
    label: 'Geoportal BRIN — Land Cover (WFS)',
    wfs: 'https://geoportal.brin.go.id/geoserver/wfs',
    layer: 'brin:land_cover',
  },
] as const;

const UNAVAILABLE_NOTE =
  'API terbuka Kementerian/Instansi berwenang (KLHK penutupan lahan, geoportal BRIN) ' +
  'belum dapat diakses secara programatik (server tidak dijangkau / di balik proteksi). ' +
  'Nilai vegetasi TIDAK dikarang — silakan pilih kategori persentase tutupan vegetasi ' +
  'manual dari peta resmi (KLHK/BRIN) atau hasil rekonsisi lapangan. Route ini otomatis ' +
  'memakai sumber resmi begitu endpoint-nya aktif.';

const cache = new Map<string, { payload: VegetationPayload; t: number }>();

interface VegetationPayload {
  ok: boolean;
  status: 'ok' | 'unavailable';
  source: string;
  fetchedAt: string;
  /** Kategori vegetasi IAMSAR Worksheet 3 (persentase tutupan). */
  vegetation: 'under-15' | '15-60' | '60-85' | 'over-85' | null;
  rawClass: string | null;
  note: string;
  error?: string;
}

/** Pemetaan nama kelas penutupan lahan KLHK → kategori persentase tutupan IAMSAR. */
function mapClassToVegetation(rawClass: string): 'under-15' | '15-60' | '60-85' | 'over-85' | null {
  const s = rawClass.toLowerCase();
  if (/hutan|forest|rimba/.test(s) && !/belukar|scrub/.test(s)) return 'over-85';
  if (/semak|belukar|scrub|shrub|kebun/.test(s)) return '60-85';
  if (/sawah|padi|perkebunan|pertanian|agri|plantation/.test(s)) return '15-60';
  if (/tanah terbuka|bare|lahan|savana|padang rumput|grass|open/.test(s)) return 'under-15';
  return null;
}

async function tryOfficialSource(
  lat: number,
  lng: number,
): Promise<{ vegetation: 'under-15' | '15-60' | '60-85' | 'over-85'; source: string; rawClass: string } | null> {
  const bbox = `${lng - 0.01},${lat - 0.01},${lng + 0.01},${lat + 0.01}`;
  for (const src of OFFICIAL_SOURCES) {
    try {
      const url =
        `${src.wfs}?service=WFS&version=1.1.0&request=GetFeature&typename=${encodeURIComponent(src.layer)}` +
        `&bbox=${bbox},urn:ogc:def:crs:OGC:1.3:CRS84&outputFormat=application/json&maxFeatures=5`;
      const res = await fetch(url, {
        headers: { 'User-Agent': 'sar-workbench/1.0 (vegetation proxy)' },
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
        cache: 'no-store',
      });
      if (!res.ok) continue;
      const json = (await res.json()) as {
        features?: Array<{ properties?: Record<string, unknown> }>;
      };
      const props = json.features?.[0]?.properties ?? {};
      const classKey = Object.keys(props).find((k) => /kelas|class|legenda|tipe|type|nama/i.test(k));
      const rawClass = classKey ? String(props[classKey]) : '';
      const vegetation = mapClassToVegetation(rawClass);
      if (vegetation) return { vegetation, source: src.label, rawClass };
    } catch {
      // Sumber tidak dapat dijangkau — coba kandidat berikutnya.
      continue;
    }
  }
  return null;
}

export async function GET(req: NextRequest) {
  if (!getSession(req)) return unauthorized();

  const lat = Number(req.nextUrl.searchParams.get('lat'));
  const lng = Number(req.nextUrl.searchParams.get('lng'));
  const heightFt = Number(req.nextUrl.searchParams.get('heightFt')) || 0;

  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 85 || Math.abs(lng) > 180) {
    return NextResponse.json(
      { ok: false, error: 'Parameter lat/lng tidak valid (derajat desimal bertanda)' },
      { status: 400 },
    );
  }

  const cacheKey = `veg|${lat.toFixed(3)},${lng.toFixed(3)}`;
  const now = Date.now();
  const hit = cache.get(cacheKey);
  if (hit && now - hit.t < CACHE_TTL_MS) {
    return NextResponse.json(hit.payload);
  }

  const found = await tryOfficialSource(lat, lng);
  let payload: VegetationPayload;
  if (found) {
    payload = {
      ok: true,
      status: 'ok',
      source: found.source,
      fetchedAt: new Date(now).toISOString(),
      vegetation: found.vegetation,
      rawClass: found.rawClass,
      note:
        `Vegetasi dari sumber resmi (${found.source}); kelas asli "${found.rawClass}" dipetakan ` +
        `ke kategori tutupan IAMSAR. Ketinggian cari ${heightFt > 0 ? `${heightFt} ft` : '-'} tidak memengaruhi kategori vegetasi.` +
        ' Verifikasi visual planter tetap disarankan.',
    };
  } else {
    payload = {
      ok: true,
      status: 'unavailable',
      source: '-',
      fetchedAt: new Date(now).toISOString(),
      vegetation: null,
      rawClass: null,
      note: UNAVAILABLE_NOTE,
      error: 'sumber resmi tidak dapat dijangkau',
    };
  }

  cache.set(cacheKey, { payload, t: now });
  return NextResponse.json(payload);
}
