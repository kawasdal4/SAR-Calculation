/**
 * Harness mandiri untuk MCMap — bundle statis (bun build), tanpa Next/ API.
 * Menjalankan engine sungguhan (manual env, arus+angin kuat) lalu merender
 * MCMap ASLI dengan hasilnya, autoplay, supaya animasi bisa diukur headless.
 */
import { createRoot } from 'react-dom/client';
import { createElement } from 'react';
import MCMap from '../src/montecarlo/components/MCMap';
import type { McLayerConfig } from '../src/montecarlo/components/MCMap';
import { runMonteCarlo } from '../src/montecarlo/engine';

const params = {
  datumLat: -6.1,
  datumLon: 112.3,
  tDistress: { local: '2026-11-20T07:00', tz: 'WIB' },
  tDatum: { local: '2026-11-20T10:00', tz: 'WIB' },
  horizonsHours: [24, 48, 72],
  skenario: 'maritim' as const,
  incidentAltitudeFt: 0,
  objectCategoryId: 'n2-piw-survival-suit',
  positionErrorNm: 1,
  timeErrorHours: 0.5,
  windForecastErrorKts: 8,
  currentErrorKts: 0.5,
  particles: 1500,
  dtMinutes: 15,
  seed: 42,
  confidencePct: 95,
  gridCellDeg: 0.05,
  sumber: 'manual' as const,
  manual: { windSpeedKts: 12, windDirDeg: 270, currentSpeedKts: 0.8, currentDirDeg: 90 },
  addWindCurrent: false,
  errorConversion: 'iamsar_radial' as const,
  ar1Enabled: false,
  ar1Phi: 0.7,
};

const res = runMonteCarlo(params, null, {
  onProgress: () => {},
  shouldCancel: () => false,
});

(window as unknown as { mcResult: unknown }).mcResult = res;

const layers: McLayerConfig = {
  showParticles: true,
  showHeatmap: false,
  showEnvelope: true,
  showSnapshot: true,
  showLevels: false,
  showTrack: true,
  showOffices: false,
  showKansar: false,
  showVectors: true,
  showSearchBox: true,
  particleCount: 1500,
};

const root = createRoot(document.getElementById('root')!);
root.render(createElement(MCMap, { result: res, layers }));
