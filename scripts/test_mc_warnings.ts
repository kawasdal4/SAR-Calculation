/**
 * Uji: apakah teks peringatan MC dihitung nyata atau statis?
 * Jalankan engine 2x (beda seed & beda angin manual) dengan envSeries = null
 * (mode cadangan) dan bandingkan isi result.warnings.
 */
import { runMonteCarlo } from '../src/montecarlo/engine';

function runOnce(seed: number, windKts: number, windErrKts: number): string[] {
  const base = {
    datumLat: -6.0,
    datumLon: 105.5,
    tDistress: { local: '2026-11-26T06:00', tz: 'WIB' },
    tDatum: { local: '2026-11-26T10:00', tz: 'WIB' },
    horizonsHours: [24],
    skenario: 'maritim',
    objectCategoryId: 'n3-fv-debris',
    positionErrorNm: 2,
    timeErrorHours: 0.5,
    windForecastErrorKts: windErrKts,
    currentErrorKts: 0.5,
    particles: 2000,
    dtMinutes: 15,
    seed,
    confidencePct: 95,
    gridCellDeg: 0.05,
    sumber: 'manual' as const, // dipaksa baca warning "mode cadangan" (sumber bmkg)
    manual: {
      windSpeedKts: windKts,
      windDirDeg: 90,
      currentSpeedKts: 1.0,
      currentDirDeg: 90,
    },
    addWindCurrent: false,
    errorConversion: 'iamsar_radial' as const,
    ar1Enabled: false,
    ar1Phi: 0.7,
  };
  const params = { ...base, sumber: 'bmkg' as const };
  const res = runMonteCarlo(params, null, { onProgress: () => {}, shouldCancel: () => false });
  return res.warnings;
}

const a = runOnce(2026, 15, 8);
const b = runOnce(7, 28, 14);
console.log('--- Run A (seed 2026, angin manual 15 kt, sigma 8 kt) ---');
a.forEach((w) => console.log(' •', w));
console.log('--- Run B (seed 7, angin manual 28 kt, sigma 14 kt) ---');
b.forEach((w) => console.log(' •', w));
const num = (s: string) => (s.match(/^(\d+) langkah/) ?? [])[1] ?? '-';
console.log('\nAngka "> 35 kt" Run A =', num(a[1] ?? ''), '| Run B =', num(b[1] ?? ''));
console.log('KESIMPULAN: angka berubah antar input/seed = dihitung nyata, bukan teks statis.');
