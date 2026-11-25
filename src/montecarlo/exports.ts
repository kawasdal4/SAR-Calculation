/**
 * MONTE CARLO — ekspor hasil: GeoJSON poligon per horizon, CSV ringkasan,
 * laporan teks (seluruh parameter + asumsi), dan PNG skema (proyeksi sendiri
 * + garis pantai — bukan tangkapan peta Leaflet; dicatat di laporan).
 */

import { COASTLINE_ATTRIBUTION, coastlineRingsForBbox } from './coastline';
import { fmtBasarnas, fmtBasarnasZ, fmtDms, fmtUtc, polygonsAreaNm2 } from './geo';
import { getLeewayCategory } from './leeway';
import { AIRCRAFT_LABEL, SKENARIO_LABEL } from './types';
import type { LatLonRing, McResult } from './types';

const NM2_TO_KM2 = 3.429904; // 1.852²

// ---------------------------------------------------------------------------
// GeoJSON
// ---------------------------------------------------------------------------

function ringToGeoJson(ring: LatLonRing): number[][] {
  return ring.pts.map(([lat, lon]) => [lon, lat]);
}

function polygonsToGeometry(polys: LatLonRing[][]): object {
  if (polys.length === 1) {
    return {
      type: 'Polygon',
      coordinates: polys[0].map((r) => ringToGeoJson(r)),
    };
  }
  return {
    type: 'MultiPolygon',
    coordinates: polys.map((poly) => poly.map((r) => ringToGeoJson(r))),
  };
}

/** GeoJSON FeatureCollection poligon area per horizon (snapshot + envelope). */
export function buildGeoJson(result: McResult): string {
  const features: object[] = [];
  const pushFeatures = (list: typeof result.contourSnapshot): void => {
    for (const c of list) {
      if (c.polygons.length === 0) continue;
      const area = polygonsAreaNm2(c.polygons, result.datumLat);
      features.push({
        type: 'Feature',
        properties: {
          jenis_area: c.kind === 'snapshot' ? 'snapshot_akhir_horizon' : 'envelope_gabungan',
          horizon_jam: c.hours,
          waktu_utc: fmtUtc(c.t),
          confidence_pct: c.confidencePct,
          luas_nm2: Number(area.toFixed(2)),
          luas_km2: Number((area * NM2_TO_KM2).toFixed(2)),
          sumber: 'profil Monte Carlo — hasil prediksi, bukan jaminan lokasi',
        },
        geometry: polygonsToGeometry(c.polygons),
      });
    }
  };
  pushFeatures(result.contourSnapshot);
  pushFeatures(result.contourEnvelope);
  // titik LKP/distress & datum & pusat sebaran
  features.push({
    type: 'Feature',
    properties: { jenis: 'datum' },
    geometry: { type: 'Point', coordinates: [result.datumLon, result.datumLat] },
  });
  for (const h of result.horizons) {
    features.push({
      type: 'Feature',
      properties: { jenis: 'pusat_sebaran', horizon_jam: h.hours, waktu_utc: fmtUtc(h.t) },
      geometry: { type: 'Point', coordinates: [h.centerLon, h.centerLat] },
    });
  }
  return JSON.stringify({ type: 'FeatureCollection', features }, null, 1);
}

// ---------------------------------------------------------------------------
// CSV ringkasan
// ---------------------------------------------------------------------------

export function buildCsv(result: McResult): string {
  const rows: string[][] = [];
  rows.push(['jenis', 'horizon_jam', 'waktu_utc', 'luas_nm2', 'luas_km2', 'pusat_lat', 'pusat_lon']);
  for (const h of result.horizons) {
    rows.push([
      'snapshot',
      String(h.hours),
      fmtUtc(h.t),
      h.snapshotAreaNm2.toFixed(1),
      h.snapshotAreaKm2.toFixed(1),
      h.centerLat.toFixed(5),
      h.centerLon.toFixed(5),
    ]);
    rows.push([
      'envelope',
      String(h.hours),
      fmtUtc(h.t),
      h.envelopeAreaNm2.toFixed(1),
      h.envelopeAreaKm2.toFixed(1),
      h.centerLat.toFixed(5),
      h.centerLon.toFixed(5),
    ]);
  }
  rows.push([]);
  rows.push(['waktu_snapshot_utc', 'pusat_x_nm', 'pusat_y_nm', 'stranded']);
  for (const hd of result.headers) {
    rows.push([fmtUtc(hd.t), hd.cx.toFixed(2), hd.cy.toFixed(2), String(hd.stranded)]);
  }
  return rows.map((r) => r.join(';')).join('\n');
}

// ---------------------------------------------------------------------------
// Laporan teks (parameter penuh — dapat dipertanggungjawabkan)
// ---------------------------------------------------------------------------

export function buildReport(result: McResult): string {
  const p = result.params;
  const cat = p.objectCategoryId ? getLeewayCategory(p.objectCategoryId) : undefined;
  const lines: string[] = [];
  lines.push('LAPORAN SIMULASI MONTE CARLO — PROFIL MONTE CARLO (MANDIRI)');
  lines.push(`Dibuat: ${fmtBasarnas(Date.now())} / ${fmtBasarnasZ(Date.now())}`);
  lines.push('');
  lines.push('== INPUT ==');
  lines.push(`Datum: ${fmtDms(result.datumLat, true)} ${fmtDms(result.datumLon, false)} (${result.datumLat.toFixed(5)}, ${result.datumLon.toFixed(5)})`);
  lines.push(`T_distress: ${fmtBasarnas(result.tDistressMs)} (${p.tDistress.tz} — input: ${p.tDistress.local}) / UTC ${fmtBasarnasZ(result.tDistressMs)}`);
  lines.push(`T_datum:    ${fmtBasarnas(result.tDatumMs)} (${p.tDatum.tz} — input: ${p.tDatum.local}) / UTC ${fmtBasarnasZ(result.tDatumMs)}`);
  lines.push(`T_end:      ${fmtBasarnas(result.tEndMs)} / UTC ${fmtBasarnasZ(result.tEndMs)} (horizon maks ${Math.max(...p.horizonsHours)} jam)`);
  lines.push(`Skenario: ${SKENARIO_LABEL[p.skenario] ?? p.skenario}${p.skenario !== 'maritim' ? ` @ ${p.incidentAltitudeFt} ft (${AIRCRAFT_LABEL[p.aircraft] ?? p.aircraft})` : ''}`);
  lines.push(`Objek: ${cat ? `${cat.label} (Fig ${cat.figure}, divergensi ±${cat.divergenceDeg}°, probable leeway error ${cat.probableLeewayErrorKts} kt, garis ${cat.lineId})` : '(tanpa leeway)'}`);
  lines.push(`Error posisi X = ${p.positionErrorNm} NM; error waktu = ${p.timeErrorHours} jam; konversi = ${p.errorConversion} (σ = X/${p.errorConversion === 'iamsar_radial' ? '1.1774' : '0.6745'})`);
  lines.push(`Error angin prakiraan = ${p.windForecastErrorKts} kt; total error arus = ${p.currentErrorKts} kt`);
  lines.push(`Partikel N = ${p.particles}; dt = ${p.dtMinutes} menit; seed = ${p.seed}; grid = ${p.gridCellDeg}°; confidence = ${p.confidencePct}%`);
  lines.push(`Sumber cuaca: ${p.sumber === 'bmkg' ? 'BMKG — angin via API terbuka BMKG (api.bmkg.go.id, titik desa tercakup terdekat beserta jaraknya; jam di luar cakupan diisi GFS 10 m) + arus Open-Meteo Marine (arus InaFlows BMKG Maritim tertutup Cloudflare managed challenge — lihat rincian di Asumsi)' : 'manual'}; wind current IAMSAR: ${p.addWindCurrent ? 'DITERAPKAN' : 'TIDAK (arus model memuat efek angin — keputusan §8 no.2)'}`);
  if (p.aloftMean) lines.push(`Angin lapisan atas rata-rata: ${p.aloftMean.speedKts.toFixed(1)} kt dari ${p.aloftMean.dirDeg.toFixed(0)}° (${p.aloftMean.source})`);
  lines.push('');
  lines.push('== HASIL ==');
  for (const h of result.horizons) {
    lines.push(`Horizon +${h.hours} jam (${fmtBasarnas(h.t)}):`);
    lines.push(`  Area snapshot ${p.confidencePct}%: ${h.snapshotAreaNm2.toFixed(0)} NM² (${h.snapshotAreaKm2.toFixed(0)} km²) — posisi objek pada saat itu`);
    lines.push(`  Area envelope ${p.confidencePct}%: ${h.envelopeAreaNm2.toFixed(0)} NM² (${h.envelopeAreaKm2.toFixed(0)} km²) — gabungan seluruh snapshot sampai horizon`);
    lines.push(`  Pusat sebaran: ${fmtDms(h.centerLat, true)} ${fmtDms(h.centerLon, false)}`);
  }
  lines.push(`Partikel stranded: ${result.strandedTotal} dari ${p.particles}`);
  lines.push('');
  lines.push('== ASUMSI & RUJUKAN ==');
  for (const a of result.assumptions) lines.push(`- ${a}`);
  lines.push('');
  lines.push('== PERINGATAN ==');
  if (result.warnings.length === 0) lines.push('(tidak ada)');
  for (const w of result.warnings) lines.push(`- ${w}`);
  lines.push('');
  lines.push(`Atribusi: ${COASTLINE_ATTRIBUTION}`);
  lines.push('Catatan: hasil adalah PREDIKSI sebaran untuk perencanaan pencarian, bukan jaminan lokasi.');
  lines.push('Garis pantai dipakai untuk deteksi stranding beresolusi 1:50m — TIDAK untuk navigasi/pelayaran.');
  return lines.join('\n');
}

// ---------------------------------------------------------------------------
// PNG skema (proyeksi equirectangular lokal + garis pantai + kontur)
// ---------------------------------------------------------------------------

export function exportSchemaPng(
  result: McResult,
  horizonHours: number,
  opts?: { width?: number },
): void {
  const width = opts?.width ?? 1400;
  const height = Math.round(width * 0.7);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  // bbox dari kontur snapshot/envelope horizon + datum
  let minLat = result.datumLat;
  let maxLat = result.datumLat;
  let minLon = result.datumLon;
  let maxLon = result.datumLon;
  const eatRing = (ring: LatLonRing): void => {
    for (const [la, lo] of ring.pts) {
      if (la < minLat) minLat = la;
      if (la > maxLat) maxLat = la;
      if (lo < minLon) minLon = lo;
      if (lo > maxLon) maxLon = lo;
    }
  };
  const snap = result.contourSnapshot.find((c) => c.hours === horizonHours);
  const env = result.contourEnvelope.find((c) => c.hours === horizonHours);
  for (const poly of [...(snap?.polygons ?? []), ...(env?.polygons ?? [])]) {
    for (const ring of poly) eatRing(ring);
  }
  const padDeg = 0.35;
  minLat -= padDeg;
  maxLat += padDeg;
  minLon -= padDeg;
  maxLon += padDeg;
  const cosLat = Math.max(0.05, Math.cos((((minLat + maxLat) / 2) * Math.PI) / 180));
  const spanLat = maxLat - minLat;
  const spanLon = (maxLon - minLon) * cosLat;
  const scaleX = Math.min(width / spanLon, height / spanLat);
  const ox = (width - spanLon * scaleX) / 2;
  const oy = (height - spanLat * scaleX) / 2;
  const project = (lat: number, lon: number): [number, number] => [
    ox + (lon - minLon) * cosLat * scaleX,
    height - (oy + (lat - minLat) * scaleX),
  ];
  ctx.fillStyle = '#dbeafe';
  ctx.fillRect(0, 0, width, height);
  // garis pantai
  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 1;
  for (const ring of coastlineRingsForBbox(minLat, minLon, maxLat, maxLon)) {
    ctx.beginPath();
    let started = false;
    for (const [la, lo] of ring) {
      const [px, py] = project(la, lo);
      if (!started) {
        ctx.moveTo(px, py);
        started = true;
      } else ctx.lineTo(px, py);
    }
    ctx.stroke();
  }
  // poligon horizon (nested warna)
  const drawPolys = (polys: LatLonRing[][] | undefined, stroke: string, fill: string): void => {
    if (!polys) return;
    ctx.fillStyle = fill;
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 2;
    for (const poly of polys) {
      for (let i = 0; i < poly.length; i++) {
        ctx.beginPath();
        const ring = poly[i].pts;
        ring.forEach(([la, lo], k) => {
          const [px, py] = project(la, lo);
          if (k === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        });
        ctx.closePath();
        if (i === 0) {
          ctx.fill();
          ctx.stroke();
        } else {
          ctx.fillStyle = '#dbeafe';
          ctx.fill('evenodd');
          ctx.fillStyle = fill;
        }
      }
    }
  };
  drawPolys(env?.polygons, '#f97316', 'rgba(249,115,22,0.15)');
  drawPolys(snap?.polygons, '#7c3aed', 'rgba(124,58,237,0.18)');
  // datum & pusat sebaran
  const [dx, dy] = project(result.datumLat, result.datumLon);
  ctx.fillStyle = '#dc2626';
  ctx.beginPath();
  ctx.arc(dx, dy, 6, 0, Math.PI * 2);
  ctx.fill();
  const hz = result.horizons.find((h) => h.hours === horizonHours);
  if (hz) {
    const [cx, cy] = project(hz.centerLat, hz.centerLon);
    ctx.fillStyle = '#059669';
    ctx.fillRect(cx - 5, cy - 5, 10, 10);
  }
  // legenda & keterangan
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 20px sans-serif';
  ctx.fillText(`Monte Carlo — Horizon +${horizonHours} jam (conf ${result.params.confidencePct}%)`, 24, 36);
  ctx.font = '14px sans-serif';
  let ly = 64;
  const lines = [
    `Objek: ${result.params.objectCategoryId || '-'}`,
    `Partikel: ${result.params.particles} · seed ${result.params.seed} · dt ${result.params.dtMinutes} mnt`,
    `Snapshot (ungu): ${(snap?.areaNm2 ?? 0).toFixed(0)} NM² — Envelope (oranye): ${(env?.areaNm2 ?? 0).toFixed(0)} NM²`,
    `Datum ${fmtDms(result.datumLat, true)} ${fmtDms(result.datumLon, false)} — waktu ${fmtBasarnas(hz?.t ?? result.tEndMs)}`,
    'Hasil PREDIKSI untuk perencanaan pencarian — bukan jaminan lokasi.',
    'Garis pantai 1:50m (Natural Earth) — bukan untuk navigasi/pelayaran.',
  ];
  for (const line of lines) {
    ctx.fillText(line, 24, ly);
    ly += 22;
  }
  const url = canvas.toDataURL('image/png');
  const a = document.createElement('a');
  a.href = url;
  a.download = `montecarlo_horizon_${horizonHours}h.png`;
  a.click();
}
