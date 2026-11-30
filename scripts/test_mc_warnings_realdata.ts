/**
 * Uji jalur POSITIF: engine + data produksi nyata (/tmp/env_prod.json dari
 * /api/mc/env vercel) → warning "mode cadangan" HARUS hilang.
 */
import { runMonteCarlo } from '../src/montecarlo/engine';
import { dirFromUV, dirToUV } from '../src/montecarlo/leeway';

interface Payload {
  wind: { times: string[]; speedKts: number[]; dirDeg: number[] };
  current: { times: string[]; speedKts: number[]; dirDeg: number[] };
  source: string;
  windSource: string;
}
const p = JSON.parse(await Bun.file('/tmp/env_prod.json').text()) as Payload;

const byT = new Map<number, { t: number; windU: number; windV: number; curU: number; curV: number }>();
const put = (h: Payload['wind'], tgt: 'w' | 'c', toVec: (kn: number, d: number) => [number, number]) => {
  for (let i = 0; i < h.times.length; i++) {
    const t = Date.parse(`${h.times[i]}Z`);
    if (!Number.isFinite(t)) continue;
    const [a, b] = toVec(h.speedKts[i], h.dirDeg[i]);
    const s = byT.get(t) ?? { t, windU: NaN, windV: NaN, curU: NaN, curV: NaN };
    if (tgt === 'w') { s.windU = a; s.windV = b; } else { s.curU = a; s.curV = b; }
    byT.set(t, s);
  }
};
put(p.wind, 'w', dirFromUV);
put(p.current, 'c', dirToUV);
const samples = [...byT.values()].filter((s) => [s.windU, s.windV, s.curU, s.curV].every(Number.isFinite));
console.log('sampel gabungan angin+arus:', samples.length);

const res = runMonteCarlo(
  {
    datumLat: -6.0,
    datumLon: 105.5,
    tDistress: { local: '2026-11-26T06:00', tz: 'WIB' },
    tDatum: { local: '2026-11-26T10:00', tz: 'WIB' },
    horizonsHours: [24],
    skenario: 'maritim',
    objectCategoryId: 'n3-fv-debris',
    positionErrorNm: 2,
    timeErrorHours: 0.5,
    windForecastErrorKts: 8,
    currentErrorKts: 0.5,
    particles: 2000,
    dtMinutes: 15,
    seed: 2026,
    confidencePct: 95,
    gridCellDeg: 0.05,
    sumber: 'bmkg' as const,
    manual: { windSpeedKts: 15, windDirDeg: 90, currentSpeedKts: 1.0, currentDirDeg: 90 },
    addWindCurrent: false,
    errorConversion: 'iamsar_radial' as const,
    ar1Enabled: false,
    ar1Phi: 0.7,
  },
  { lat: -6, lon: 105.5, source: 'bmkg-open' as const, samples, meta: {} },
  { onProgress: () => {}, shouldCancel: () => false },
);
console.log('--- warnings dengan data nyata ---');
if (res.warnings.length === 0) console.log('  (tidak ada peringatan)');
res.warnings.forEach((w) => console.log(' •', w));
console.log('--- asumsi terkait sumber ---');
res.assumptions.filter((a) => a.includes('BMKG') || a.includes('Open-Meteo')).forEach((a) => console.log(' ·', a.slice(0, 160)));
