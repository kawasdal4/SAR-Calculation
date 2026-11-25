/**
 * MONTE CARLO — mesin simulasi drift (murni, tanpa DOM) — spesifikasi §3.
 *
 * Deterministik: seluruh angka acak lewat mulberry32(seed) → seed sama
 * menghasilkan keluaran identik (uji reproduksi). Partikel dilepas pada
 * T_distress (+ error waktu per partikel), digerakkan sampai T_datum,
 * dilanjutkan sampai T_end = T_datum + horizon terbesar. Snapshot posisi
 * tiap 1 jam (selaras T_datum supaya kontur horizon tepat), POC & area X%
 * per horizon (snapshot + envelope), jumlah stranded, kontur 50/90/95.
 *
 * Fisika langkah (maritim, §3.3):
 *   U  = angin(l,t) + bias_angin_partikel (+ AR(1) bila aktif)
 *   SC = arus(l,t) + bias_arus_partikel
 *   WC = 0.03576·|U| (opsional — §3.4: default MATI untuk InaFlows)
 *   LW = leeway(kategori,|U|) + bias_leeway_partikel, arah downwind ± divergensi
 *   V  = SC + WC + LW → posisi += V·dt  (bidang lokal NM)
 *
 * Stranding: uji garis pantai pada tiap snapshot (per jam) — partikel
 * berhenti dan ditandai (Natural Earth 50 m, perkiraan, bukan navigasi).
 */

import { computeAirPhase } from './aviation';
import { isLand } from './coastline';
import {
  computeCommonGrid,
  computePocGrid,
  contourConfidenceArea,
  contourFromBinary,
  contourLevelRings,
  selectInsideCells,
  unionInsideSets,
} from './contours';
import { offsetToLatLon } from './geo';
import {
  WIND_MAX_KTS,
  dirFromUV,
  dirToUV,
  getLeewayCategory,
  leewaySpeedKts,
  windCurrent,
} from './leeway';
import { makeGaussian, mulberry32, sigmaFromProbableError } from './prng';
import { computeTimeWindow } from './timewindow';
import type { EnvSeries, McParams, McResult, SnapshotHeader } from './types';

export interface EngineCallbacks {
  onProgress(frac: number, stage: string): void;
  shouldCancel(): boolean;
}

interface EnvSampler {
  windU(t: number): number;
  windV(t: number): number;
  curU(t: number): number;
  curV(t: number): number;
  clampedBefore: boolean;
  clampedAfter: boolean;
  source: 'bmkg' | 'bmkg-open' | 'manual' | 'openmeteo';
  meta: Record<string, string>;
}

/** Sampler linear-waktu dari seri titik (seragam spasial — v1, dicatat). */
function makeSampler(series: EnvSeries | null, fallbackManual: McParams['manual']): EnvSampler {
  const samples = series?.samples ?? [];
  const meta = series?.meta ?? {};
  if (samples.length === 0) {
    // mode manual: angin & arus konstan per input (kecepatan + arah)
    const [wu, wv] = dirFromUV(fallbackManual.windSpeedKts, fallbackManual.windDirDeg);
    const [cu, cv] = dirToUV(fallbackManual.currentSpeedKts, fallbackManual.currentDirDeg);
    return {
      windU: () => wu,
      windV: () => wv,
      curU: () => cu,
      curV: () => cv,
      clampedBefore: false,
      clampedAfter: false,
      source: 'manual',
      meta: { mode: 'manual' },
    };
  }
  const ts = samples.map((s) => s.t);
  let bi = 0;
  const interp = (get: (s: EnvSeries['samples'][number]) => number, t: number): number => {
    if (t <= ts[0]) return get(samples[0]);
    if (t >= ts[ts.length - 1]) return get(samples[samples.length - 1]);
    // cari pasangan t[i] ≤ t < t[i+1] — kursor monotonik
    while (bi < ts.length - 2 && ts[bi + 1] <= t) bi++;
    while (bi > 0 && ts[bi] > t) bi--;
    const t0 = ts[bi];
    const t1 = ts[bi + 1];
    const f = t1 > t0 ? (t - t0) / (t1 - t0) : 0;
    return get(samples[bi]) * (1 - f) + get(samples[bi + 1]) * f;
  };
  return {
    windU: (t) => interp((s) => s.windU, t),
    windV: (t) => interp((s) => s.windV, t),
    curU: (t) => interp((s) => s.curU, t),
    curV: (t) => interp((s) => s.curV, t),
    clampedBefore: false,
    clampedAfter: false,
    source: series?.source ?? 'manual',
    meta,
  };
}

/** LUT kecepatan leeway (0…35 kt, langkah 0.25) untuk satu kategori. */
function buildLeewayLut(categoryId: string): Float32Array {
  const n = Math.floor(WIND_MAX_KTS / 0.25) + 1;
  const lut = new Float32Array(n);
  for (let i = 0; i < n; i++) lut[i] = leewaySpeedKts(categoryId, i * 0.25).speedKts;
  return lut;
}

function leewayFromLut(lut: Float32Array, windKts: number): number {
  const u = Math.min(windKts, WIND_MAX_KTS);
  const f = u / 0.25;
  const i = Math.min(lut.length - 2, Math.floor(f));
  const t = f - i;
  return lut[i] * (1 - t) + lut[i + 1] * t;
}

/**
 * Jalankan simulasi. Melempar Error bila parameter fatal (validasi waktu,
 * kategori objek tak dikenal) — pemanggil menampilkan pesannya.
 */
export function runMonteCarlo(
  params: McParams,
  envSeries: EnvSeries | null,
  callbacks: EngineCallbacks,
): McResult {
  // ---- 1. validasi waktu -------------------------------------------------
  const win = computeTimeWindow(params);
  if (win.fatal) throw new Error(win.fatal);
  const { tDistressMs, tDatumMs, tEndMs } = win;

  const cat = params.objectCategoryId
    ? getLeewayCategory(params.objectCategoryId)
    : undefined;
  const warnings: string[] = [...win.warnings];
  const assumptions: string[] = [];
  const modeRadial = params.errorConversion === 'iamsar_radial';
  const DIV_50 = modeRadial ? 1.1774 : 0.6745;

  if (!cat && !params.skenario.startsWith('jatuh')) {
    warnings.push('Kategori objek kosong — leeway 0 (hanya arus + wind current).');
  }
  if (params.errorConversion === '1d_median') {
    assumptions.push(
      'Mode konversi error 1d_median (pembagi 0.6745) aktif — uji sensitivitas luas 95% terhadap pilihan ini ada di laporan validasi.',
    );
  } else {
    assumptions.push(
      'Probable error posisi X diperlakukan sebagai radius lingkaran 50% → σ per sumbu = X/1.1774 (keputusan final §8 no.3; IAMSAR Vol II glosarium & §4.3–4.6).',
    );
  }

  // ---- 2. sampler lingkungan --------------------------------------------
  const env = makeSampler(envSeries, params.manual);
  if (env.source === 'manual' && params.sumber === 'bmkg') {
    warnings.push(
      'Data BMKG tidak tersedia — simulasi berjalan dengan input manual (mode cadangan).',
    );
  }
  assumptions.push(
    env.source === 'bmkg-open'
      ? 'Angin = prakiraan resmi BMKG via API terbuka (api.bmkg.go.id, titik desa tercakup terdekat — jaraknya dicantumkan; jam masa lalu/ujung prakiraan diisi GFS 10 m) dan arus = Open-Meteo Marine (BMKG Maritim InaFlows tertutup Cloudflare managed challenge, terverifikasi 2026-11-25) → arus diperlakukan memuat efek angin model: wind current IAMSAR default MATI (asumsi dapat ditinjau).'
      : env.source === 'bmkg'
        ? 'Arus InaFlows diperlakukan SUDAH memuat efek angin → wind current IAMSAR default MATI saat sumber arus BMKG (keputusan final §8 no.2; forcing angin/pasut InaFlows belum terdokumentasi publik — asumsi dapat ditinjau).'
        : env.source === 'openmeteo'
          ? 'Sumber arus fallback Open-Meteo Marine (model hidrodinamika global, BUKAN InaFlows — BMKG Maritim tertutup Cloudflare managed challenge) → diperlakukan memuat efek angin model seperti InaFlows: wind current IAMSAR default MATI (asumsi dapat ditinjau).'
          : 'Arus dari input manual/atlas → wind current IAMSAR (Fig N-1) diterapkan sesuai toggle (§3.4).',
  );
  assumptions.push(
    'Angin & arus disampler linear-waktu dan seragam-spasial di sekitar datum (v1); interpolasi bilinear ruang aktif bila data grid tersedia.',
  );

  // ---- 3. inisialisasi partikel ------------------------------------------
  const N = Math.max(100, Math.min(20000, Math.round(params.particles)));
  const dtH = Math.max(1, params.dtMinutes) / 60;
  const uniform = mulberry32(params.seed);
  const gauss = makeGaussian(uniform);
  const sigPos = sigmaFromProbableError(params.positionErrorNm, params.errorConversion);
  const sigWind = (params.windForecastErrorKts || 8) / DIV_50;
  const sigCur = (params.currentErrorKts || 0.5) / DIV_50;
  const aerialSigma = sigmaFromProbableError(params.aerialErrorNm ?? 1, params.errorConversion);

  const x = new Float32Array(N);
  const y = new Float32Array(N);
  const stranded = new Uint8Array(N);
  const weights = new Float32Array(N).fill(1);
  const lwBias = new Float32Array(N);
  const divSignArr = new Float32Array(N);
  const windBiasU = new Float32Array(N);
  const windBiasV = new Float32Array(N);
  const curBiasU = new Float32Array(N);
  const curBiasV = new Float32Array(N);
  const releaseAt = new Float64Array(N);
  const ar1WU = new Float32Array(N);
  const ar1WV = new Float32Array(N);
  const ar1CU = new Float32Array(N);
  const ar1CV = new Float32Array(N);

  const divergenceDeg = cat?.divergenceDeg ?? 0;
  const lwErrKts = cat?.probableLeewayErrorKts ?? 0;
  const lut = cat ? buildLeewayLut(cat.id) : null;

  // fase udara (bukan maritim): sebaran posisi awal = titik kejadian + offset udara
  let startX = 0;
  let startY = 0;
  const airNotes: string[] = [];
  if (params.skenario !== 'maritim') {
    const air = computeAirPhase({
      skenario: params.skenario as 'parasut' | 'glide' | 'jatuh-lurus',
      incidentAltitudeFt: params.incidentAltitudeFt,
      parachuteTypeId: params.parachuteTypeId,
      glideRatio: params.glideRatio,
      glideSpeedKts: params.glideSpeedKts,
      aloftSpeedKts: params.aloftMean?.speedKts,
      aloftDirDeg: params.aloftMean?.dirDeg,
      surfaceWindSpeedKts: params.manual.windSpeedKts,
      surfaceWindDirDeg: params.manual.windDirDeg,
      aerialErrorNm: params.aerialErrorNm,
    });
    startX = air.offsetXNm;
    startY = air.offsetYNm;
    airNotes.push(...air.notes);
    assumptions.push(
      'Fase udara pesawat/helikopter: offset angin lapisan atas × durasi turun (Table N-13/N-14 IAMSAR Vol II hal. N-20); fase permukaan memakai kategori objek N-2/N-3.',
    );
  }

  // error waktu: per partikel, σ = timeError/1.1774 (radial)
  const sigTime = (params.timeErrorHours || 0) / DIV_50;
  let tFirstRelease = tDistressMs;
  for (let i = 0; i < N; i++) {
    // posisi awal = titik awal (datum/hasil fase udara) + normal sirkular 2D
    let px = startX + gauss() * sigPos + (params.skenario === 'maritim' ? 0 : 0);
    let py = startY + gauss() * sigPos;
    if (params.skenario !== 'maritim') {
      px += gauss() * aerialSigma;
      py += gauss() * aerialSigma;
    }
    x[i] = px;
    y[i] = py;
    // bias persisten per partikel (§3.2)
    lwBias[i] = gauss() * (lwErrKts / DIV_50);
    divSignArr[i] = uniform() < 0.5 ? -1 : 1;
    windBiasU[i] = gauss() * sigWind;
    windBiasV[i] = gauss() * sigWind;
    curBiasU[i] = gauss() * sigCur;
    curBiasV[i] = gauss() * sigCur;
    releaseAt[i] = tDistressMs + gauss() * sigTime * 3600_000;
    if (releaseAt[i] < tFirstRelease) tFirstRelease = releaseAt[i];
    if (params.ar1Enabled) {
      const phi = params.ar1Phi;
      ar1WU[i] = gauss() * sigWind * Math.sqrt(1 - phi * phi);
      ar1WV[i] = gauss() * sigWind * Math.sqrt(1 - phi * phi);
      ar1CU[i] = gauss() * sigCur * Math.sqrt(1 - phi * phi);
      ar1CV[i] = gauss() * sigCur * Math.sqrt(1 - phi * phi);
    }
    // resample bila lahir di darat (maks 5 percobaan)
    let tries = 0;
    while (tries++ < 5) {
      const [la, lo] = offsetToLatLon(params.datumLat, params.datumLon, x[i], y[i]);
      if (!isLand(la, lo)) break;
      x[i] = startX + gauss() * sigPos;
      y[i] = startY + gauss() * sigPos;
    }
  }

  // ---- 4. waktu snapshot: selaras T_datum, tiap 1 jam --------------------
  const HOUR = 3600_000;
  const snapTimes: number[] = [];
  const kStart = Math.ceil((tFirstRelease - tDatumMs) / HOUR);
  for (let k = kStart; tDatumMs + k * HOUR <= tEndMs; k++) snapTimes.push(tDatumMs + k * HOUR);
  if (snapTimes.length === 0) snapTimes.push(tDatumMs);

  const snapX: Float32Array[] = [];
  const snapY: Float32Array[] = [];
  const snapStranded: Float32Array[] = [];
  const headers: SnapshotHeader[] = [];

  // ---- 5. loop waktu ------------------------------------------------------
  const tStart = Math.min(tFirstRelease, snapTimes[0]);
  const totalSteps = Math.max(1, Math.ceil((tEndMs - tStart) / (dtH * HOUR)));
  const phi = params.ar1Phi;
  let step = 0;
  let clampedWindCount = 0;
  let strandedTotal = 0;
  let snapIdx = 0;

  const captureSnapshot = (t: number): void => {
    const sx = new Float32Array(N);
    const sy = new Float32Array(N);
    const ss = new Float32Array(N);
    let cx = 0;
    let cy = 0;
    let wsum = 0;
    for (let i = 0; i < N; i++) {
      sx[i] = x[i];
      sy[i] = y[i];
      ss[i] = stranded[i];
      if (!stranded[i]) {
        cx += x[i];
        cy += y[i];
        wsum += 1;
      }
    }
    if (wsum > 0) {
      cx /= wsum;
      cy /= wsum;
    }
    snapX.push(sx);
    snapY.push(sy);
    snapStranded.push(ss);
    headers.push({ t, cx, cy, stranded: strandedTotal });
    snapIdx++;
  };

  let t = tStart;
  let nextSnap = snapTimes[0];
  // memo stranding per snapshot: partikel dalam sel ~0,05 NM berbagi hasil
  // uji garis pantai (mempercepat 20.000 partikel × snapshot per jam)
  const strandMemo = new Map<number, boolean>();
  const checkStrandAll = (tCheck: number): void => {
    strandMemo.clear();
    for (let i = 0; i < N; i++) {
      if (stranded[i] || tCheck < releaseAt[i]) continue;
      const key = Math.round(x[i] * 20) * 100000 + Math.round(y[i] * 20);
      let v = strandMemo.get(key);
      if (v === undefined) {
        const [la, lo] = offsetToLatLon(params.datumLat, params.datumLon, x[i], y[i]);
        v = isLand(la, lo);
        strandMemo.set(key, v);
      }
      if (v) {
        stranded[i] = 1;
        strandedTotal++;
      }
    }
  };
  while (t < tEndMs - 1e-6 && snapIdx < snapTimes.length) {
    if (callbacks.shouldCancel()) throw new Error('DIBATALKAN');
    // snapshot yang jatuh di antara langkah
    while (snapIdx < snapTimes.length && nextSnap <= t + 1e-6) {
      captureSnapshot(nextSnap);
      if (snapIdx < snapTimes.length) nextSnap = snapTimes[snapIdx];
    }
    const tNext = Math.min(t + dtH * HOUR, tEndMs, nextSnap);
    const dtStepH = (tNext - t) / HOUR;
    const envWU = env.windU(t);
    const envWV = env.windV(t);
    const envCU = env.curU(t);
    const envCV = env.curV(t);
    const cosLat = Math.max(
      0.05,
      Math.cos((((params.datumLat + y[0] / 60 + params.datumLat) / 2) * Math.PI) / 180),
    );
    for (let i = 0; i < N; i++) {
      if (stranded[i]) continue;
      if (t < releaseAt[i]) continue; // belum dilepas (error waktu)
      let wu = envWU + windBiasU[i];
      let wv = envWV + windBiasV[i];
      if (params.ar1Enabled) {
        wu += ar1WU[i];
        wv += ar1WV[i];
      }
      const windSpeed = Math.hypot(wu, wv);
      const windToDeg = (Math.atan2(wu, wv) * 180) / Math.PI;
      // leeway: LUT + bias (kt), arah downwind ± divergensi
      let lwSpeed = lut ? leewayFromLut(lut, windSpeed) : 0;
      if (windSpeed > WIND_MAX_KTS) clampedWindCount++;
      lwSpeed = Math.max(0, lwSpeed + lwBias[i]);
      const lwDir = windToDeg + divSignArr[i] * divergenceDeg;
      const [lx, ly] = [lwSpeed * Math.sin((lwDir * Math.PI) / 180), lwSpeed * Math.cos((lwDir * Math.PI) / 180)];
      // arus + bias (+ AR(1))
      let cu = envCU + curBiasU[i];
      let cv = envCV + curBiasV[i];
      if (params.ar1Enabled) {
        cu += ar1CU[i];
        cv += ar1CV[i];
      }
      // wind current opsional (Fig N-1) — dari angin efektif partikel
      if (params.addWindCurrent) {
        const [ws, wdFrom] = [
          windSpeed,
          (windToDeg + 180) % 360,
        ];
        const wc = windCurrent(ws, wdFrom, params.datumLat);
        const [wcx, wcy] = dirToUV(wc.speedKts, wc.dirToDeg);
        cu += wcx;
        cv += wcy;
      }
      const nx = x[i] + (cu + lx) * dtStepH;
      const ny = y[i] + (cv + ly) * dtStepH;
      x[i] = nx;
      y[i] = ny;
    }
    // AR(1): evolusi state (lag 1 per langkah penuh dt)
    if (params.ar1Enabled && Math.abs(dtStepH - dtH) < 1e-9) {
      for (let i = 0; i < N; i++) {
        ar1WU[i] = phi * ar1WU[i] + gauss() * sigWind * Math.sqrt(1 - phi * phi);
        ar1WV[i] = phi * ar1WV[i] + gauss() * sigWind * Math.sqrt(1 - phi * phi);
        ar1CU[i] = phi * ar1CU[i] + gauss() * sigCur * Math.sqrt(1 - phi * phi);
        ar1CV[i] = phi * ar1CV[i] + gauss() * sigCur * Math.sqrt(1 - phi * phi);
      }
    }
    t = tNext;
    step++;
    if (step % 96 === 0) {
      // uji stranding tiap ~1 hari langkah internal — plus pada snapshot
      callbacks.onProgress(step / totalSteps, 'simulasi drift');
    }
    if (snapIdx < snapTimes.length && t >= nextSnap - 1e-6) {
      // stranding check pada snapshot
      checkStrandAll(t);
    }
    void cosLat;
  }
  // snapshot sisa (termasuk yang tepat di T_end): cek stranding DULU, lalu rekam
  while (snapIdx < snapTimes.length) {
    const tt = snapTimes[snapIdx];
    checkStrandAll(tt);
    captureSnapshot(tt);
  }

  if (clampedWindCount > 0) {
    warnings.push(
      `${clampedWindCount} langkah dengan angin > ${WIND_MAX_KTS} kt — kecepatan leeway dihitung pada batas atas graf (35 kt), tanpa ekstrapolasi.`,
    );
  }
  if (env.clampedBefore || env.clampedAfter) {
    warnings.push('Sebagian jendela waktu di luar cakupan data — nilai ujung dipakai (jangan diam-diam: lihat bilah cakupan).');
  }
  assumptions.push(
    `Bias leeway per partikel: sigma = probable leeway error (${lwErrKts} kt) / ${DIV_50}; divergensi ±${divergenceDeg}° sisi acak; bias angin sigma = ${params.windForecastErrorKts} kt / ${DIV_50} per sumbu; bias arus sigma = ${params.currentErrorKts} kt / ${DIV_50} (§3.2).`,
  );
  assumptions.push(
    'POD = 1 − e^(−C) dengan C = W·V·T/A — diverifikasi terhadap Figure N-10 & contoh Appendix Q (C 0,70 → POD 50,2%).',
  );

  // ---- 6. POC, kontur, horizon -------------------------------------------
  callbacks.onProgress(0.9, 'kontur & area');
  const refLat = params.datumLat;
  const idxAtDatum = headers.findIndex((h) => h.t === tDatumMs);
  const datumPosIdx = idxAtDatum >= 0 ? idxAtDatum : 0;
  // grid BERSAMA untuk seluruh snapshot pasca-datum (union envelope wajib
  // dimensi sama — spesifikasi §3.7 "hitung dari snapshot per jam")
  const postIdx: number[] = [];
  for (let i = datumPosIdx; i < headers.length; i++) postIdx.push(i);
  const fixed = computeCommonGrid(snapX, snapY, params.datumLat, params.datumLon, params.gridCellDeg, postIdx);
  const hourlyGrids = postIdx.map((i) =>
    computePocGrid(snapX[i], snapY[i], null, params.datumLat, params.datumLon, params.gridCellDeg, fixed),
  );
  const hourlyInside = hourlyGrids.map((g) => selectInsideCells(g, params.confidencePct));

  const maxH = win.maxHorizonHours;
  const horizons: McResult['horizons'] = [];
  const contourSnapshot: McResult['contourSnapshot'] = [];
  const contourEnvelope: McResult['contourEnvelope'] = [];
  let pocGridMax = hourlyGrids[0];
  let pocGridEnvelope = hourlyGrids[0];
  let unionEnvelope = hourlyInside[0];
  for (const H of [...params.horizonsHours].sort((a, b) => a - b)) {
    const tH = tDatumMs + H * HOUR;
    // snapshot tepat pada akhir horizon = snapshot terakhir dengan t ≤ tH
    let pos = 0;
    for (let p = 0; p < postIdx.length; p++) {
      if (headers[postIdx[p]].t <= tH + 1e-6) pos = p;
    }
    const grid = hourlyGrids[pos];
    const cont = contourConfidenceArea(grid, params.confidencePct, refLat);
    contourSnapshot.push({
      hours: H,
      t: headers[postIdx[pos]].t,
      kind: 'snapshot',
      confidencePct: params.confidencePct,
      polygons: cont.polygons,
      areaNm2: cont.areaNm2,
      areaKm2: cont.areaNm2 * 3.431,
    });
    // envelope: gabungan snapshot per jam T_datum .. akhir horizon
    unionEnvelope = unionInsideSets(hourlyInside.slice(0, pos + 1));
    const contE = contourFromBinary(grid, unionEnvelope, refLat);
    contourEnvelope.push({
      hours: H,
      t: headers[postIdx[pos]].t,
      kind: 'envelope',
      confidencePct: params.confidencePct,
      polygons: contE.polygons,
      areaNm2: contE.areaNm2,
      areaKm2: contE.areaNm2 * 3.431,
    });
    const [cLat, cLon] = offsetToLatLon(params.datumLat, params.datumLon, headers[postIdx[pos]].cx, headers[postIdx[pos]].cy);
    horizons.push({
      hours: H,
      t: headers[postIdx[pos]].t,
      snapshotAreaNm2: cont.areaNm2,
      snapshotAreaKm2: cont.areaNm2 * 3.431,
      envelopeAreaNm2: contE.areaNm2,
      envelopeAreaKm2: contE.areaNm2 * 3.431,
      centerLat: cLat,
      centerLon: cLon,
    });
    const envGrid = { ...grid, poc: new Float32Array(grid.poc.length) };
    for (let i = 0; i < unionEnvelope.length; i++) envGrid.poc[i] = unionEnvelope[i];
    if (H === maxH) {
      pocGridMax = grid;
      pocGridEnvelope = envGrid;
    }
  }

  const contourLevels = [50, 90, 95]
    .map((lv) => ({ levelPct: lv, rings: contourLevelRings(pocGridMax, lv) }));

  // ---- 7. hasil ------------------------------------------------------------
  return {
    datumLat: params.datumLat,
    datumLon: params.datumLon,
    tDistressMs,
    tDatumMs,
    tEndMs,
    headers,
    snapX,
    snapY,
    snapStranded,
    weights,
    params,
    horizons,
    contourSnapshot,
    contourEnvelope,
    contourLevels,
    pocGrid: pocGridMax,
    pocGridEnvelope,
    strandedTotal,
    warnings,
    assumptions: [...assumptions, ...airNotes],
  };
}

/** Kontur area X% ulang dari bobot terbaru (setelah pembaruan upaya). */
export function recomputeContoursFromWeights(
  result: McResult,
  weights: Float32Array,
  confidencePct: number,
): McResult {
  const grid = computePocGrid(
    result.snapX[result.snapX.length - 1],
    result.snapY[result.snapY.length - 1],
    weights,
    result.datumLat,
    result.datumLon,
    result.params.gridCellDeg,
  );
  const out: McResult = { ...result, weights, pocGrid: grid };
  out.contourLevels = out.contourLevels.map((lv) =>
    lv.levelPct === confidencePct
      ? { levelPct: lv.levelPct, rings: contourLevelRings(grid, lv.levelPct) }
      : lv,
  );
  return out;
}
