/**
 * Isolasi akar masalah animasi MC: jalankan engine dengan parameter default UI
 * dan laporkan jumlah snapshot (snapX.length) + struktur waktu.
 */
import { runMonteCarlo } from '../src/montecarlo/engine';
import type { McParams } from '../src/montecarlo/types';

function defaultLocal(hoursAgo: number): string {
  const d = new Date(Date.now() - 3600_000 * hoursAgo);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

const params: McParams = {
  datumLat: -6.1,
  datumLon: 112.3,
  tDistress: { local: defaultLocal(12), tz: 'WIB' },
  tDatum: { local: defaultLocal(2), tz: 'WIB' },
  horizonsHours: [24, 48, 72],
  skenario: 'maritim',
  incidentAltitudeFt: 0,
  aircraft: 'helikopter',
  objectCategoryId: 'n3-fv-debris',
  positionErrorNm: 2,
  timeErrorHours: 0.5,
  windForecastErrorKts: 8,
  currentErrorKts: 0.5,
  particles: 1000,
  dtMinutes: 15,
  seed: 2026,
  confidencePct: 95,
  gridCellDeg: 0.05,
  sumber: 'manual',
  manual: { windSpeedKts: 15, windDirDeg: 90, currentSpeedKts: 1.0, currentDirDeg: 90 },
  addWindCurrent: false,
  errorConversion: 'iamsar_radial',
  ar1Enabled: false,
  ar1Phi: 0.7,
};

const t0 = Date.now();
const res = runMonteCarlo(params, null, {
  onProgress: () => {},
  shouldCancel: () => false,
});
const HOUR = 3600_000;
console.log('--- hasil engine ---');
console.log('snapX.length :', res.snapX.length);
console.log('headers.length:', res.headers.length);
console.log('tDistress:', new Date(res.tDistressMs).toISOString());
console.log('tDatum   :', new Date(res.tDatumMs).toISOString());
console.log('tEnd     :', new Date(res.tEndMs).toISOString());
console.log('headers[0] :', res.headers[0]?.t, new Date(res.headers[0]?.t ?? 0).toISOString());
console.log('headers[-1]:', res.headers[res.headers.length - 1]?.t, new Date(res.headers[res.headers.length - 1]?.t ?? 0).toISOString());
const gaps: number[] = [];
for (let i = 1; i < res.headers.length; i++) {
  const d = (res.headers[i].t - res.headers[i - 1].t) / HOUR;
  if (Math.abs(d - 1) > 1e-6) gaps.push(i);
}
console.log('gap non-1-jam:', gaps.length === 0 ? 'tidak ada' : gaps.slice(0, 10).join(','));
console.log('snapX[last] len:', res.snapX[res.snapX.length - 1].length);
console.log('durasi ms:', Date.now() - t0);
console.log('slider maxIdx = snapX.length - 1 =', res.snapX.length - 1);
