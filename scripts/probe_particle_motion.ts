/**
 * Probe: apakah posisi partikel BENAR-BENAR berubah antar snapshot (per jam)?
 * Menjalankan runMonteCarlo dengan env BMKG-like + mengukur delta per partikel
 * dan delta pusat (headers.cx/cy) — plus estimasi pergeseran piksel di zoom fitBounds.
 */
import { runMonteCarlo } from '../src/montecarlo/engine';
import type { EnvSeries } from '../src/montecarlo/types';

const HOUR = 3600_000;
// Env seri hipotetis: arus 0.8 kt ke timur, angin 12 kt dari 090° (timur) — tipikal
const t0 = Date.UTC(2026, 10, 20, 0, 0, 0);
const samples = Array.from({ length: 96 }, (_, i) => {
  const t = t0 + i * HOUR;
  return {
    t,
    windU: 12 * 0.2, // kt, angin timur → u positif kecil (komponen leeway)
    windV: 0,
    curU: 0.8, // arus ke timur 0.8 kt
    curV: 0.0,
  };
});
const env: EnvSeries = {
  samples: samples as EnvSeries['samples'],
  source: 'bmkg-open',
  meta: { sumber_ringkas: 'BMKG (probe)' },
} as unknown as EnvSeries;

const params = {
  datumLat: -6.1,
  datumLon: 112.3,
  tDistress: { local: '2026-11-20T07:00', tz: 'WIB' as never },
  tDatum: { local: '2026-11-20T10:00', tz: 'WIB' as never },
  horizonsHours: [72],
  skenario: 'maritim',
  incidentAltitudeFt: 0,
  objectCategoryId: 'n2-piw-survival-suit',
  positionErrorNm: 1,
  timeErrorHours: 0.5,
  windForecastErrorKts: 8,
  currentErrorKts: 0.5,
  particles: 2000,
  dtMinutes: 15,
  seed: 42,
  confidencePct: 95,
  gridCellDeg: 0.05,
  sumber: 'bmkg' as const,
  manual: { windSpeedKts: 10, windDirDeg: 90, currentSpeedKts: 0.5, currentDirDeg: 90 },
  addWindCurrent: false,
  errorConversion: 'iamsar_radial' as const,
  ar1Enabled: false,
  ar1Phi: 0.7,
};

const res = runMonteCarlo(params, env, { onProgress: () => {}, shouldCancel: () => false });
const n = res.snapX.length;
console.log(`snapshot count = ${n}`);
console.log(`headers count  = ${res.headers.length}`);

// delta per partikel antar snapshot berturutan (sample 5 partikel)
for (const i of [0, 1, 2, 500, 1500]) {
  const deltas: number[] = [];
  for (let k = 1; k < Math.min(n, 12); k++) {
    deltas.push(Math.hypot(res.snapX[k][i] - res.snapX[k - 1][i], res.snapY[k][i] - res.snapY[k - 1][i]));
  }
  const total = Math.hypot(
    res.snapX[n - 1][i] - res.snapX[0][i],
    res.snapY[n - 1][i] - res.snapY[0][i],
  );
  console.log(
    `partikel ${String(i).padStart(4)}: delta/jam [${deltas.slice(0, 6).map((d) => d.toFixed(3)).join(', ')}] NM — total ${total.toFixed(1)} NM`,
  );
}

// delta pusat (headers) — inilah yang menggerakkan vektor & kotak
const cx0 = res.headers[0].cx;
const cy0 = res.headers[0].cy;
const cxEnd = res.headers[res.headers.length - 1].cx;
const cyEnd = res.headers[res.headers.length - 1].cy;
console.log(
  `pusat sebaran: awal (${cx0.toFixed(2)}, ${cy0.toFixed(2)}) NM → akhir (${cxEnd.toFixed(2)}, ${cyEnd.toFixed(2)}) NM — total ${Math.hypot(cxEnd - cx0, cyEnd - cy0).toFixed(1)} NM`,
);

// estimasi piksel: fitBounds area ~envelope 72j; asumsi peta 800px utk ~60 NM → 13.3 px/NM
const pxPerNm = 800 / 60;
const perHourNm = Math.hypot(res.snapX[2][0] - res.snapX[1][0], res.snapY[2][0] - res.snapY[1][0]);
console.log(
  `estimasi gerak partikel per jam ≈ ${(perHourNm * pxPerNm).toFixed(1)} px (asumsi 13.3 px/NM) — per detik animasi 3 j/s ≈ ${(perHourNm * pxPerNm * 3).toFixed(1)} px/s`,
);
