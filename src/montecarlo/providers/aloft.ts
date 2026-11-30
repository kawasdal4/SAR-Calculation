/**
 * MONTE CARLO — WindAloftProvider (keputusan final §8 no.1).
 *
 * BMKG tidak menyediakan API angin lapisan atas numerik (hanya peta WRF/
 * IFS/InaNWP 925/850/700/500/200 hPa — dipakai sebagai TAUTAN PEMBANDING
 * visual, bukan sumber hitungan). Provider ini memakai:
 *  (a) Open-Meteo (ECMWF IFS 0,25°) sebagai default: angin U/V per level
 *      tekanan + geopotential_height per level untuk konversi ke ketinggian;
 *  (b) input manual profil angin per ketinggian sebagai cadangan.
 *
 * Level tekanan per skenario: helikopter sampai 700 hPa; pesawat sayap tetap
 * sampai 250 atau 200 hPa; SELALU sertakan angin 10 m dan level di bawah
 * ketinggian insiden. Rata-rata berbobot ketinggian (Appendix K IAMSAR):
 * bobot = ketebalan lapisan antar level dari permukaan ke ketinggian insiden,
 * rata-rata VEKTOR (u,v) — dipilih vektor agar arah lapisan tipis tidak hilang.
 *
 * Atribusi wajib: "Weather data by Open-Meteo.com" (CC BY 4.0).
 * Batas non-komersial ≤ 10.000 panggilan/hari → cache in-memory per titik.
 */

import { dirFromUV, uvToDirTo } from '../leeway';
import type { AloftProfilePoint, AloftResult } from '../types';

const DEFAULT_BASE = 'https://api.open-meteo.com/v1/forecast';

/** Semua level tekanan tersedia Open-Meteo (hPa). */
const ALL_LEVELS = [1000, 975, 950, 925, 900, 850, 800, 750, 700, 650, 600, 550, 500, 450, 400, 350, 300, 250, 200];

export function openMeteoBase(): string {
  const env =
    typeof process !== 'undefined' ? process.env.NEXT_PUBLIC_MC_OPENMETEO_BASE : undefined;
  return env && env.length > 0 ? env : DEFAULT_BASE;
}

/** Level yang diminta sesuai skenario + 10 m. */
export function levelsForScenario(aircraft: 'helikopter' | 'sayap-tetap', incidentAltitudeFt: number, fixedWingTopHPa: 250 | 200 = 250): number[] {
  const topHpa = aircraft === 'helikopter' ? 700 : fixedWingTopHPa;
  const incidentM = incidentAltitudeFt * 0.3048;
  // tekanan ~ tinggi: level dipertahankan bila ketinggian geopotenial tipikal
  // masih di bawah kejadian + margin. Batas kasar: 700 hPa ≈ 3.000 m,
  // 500 hPa ≈ 5.500 m, 250 hPa ≈ 10.500 m, 200 hPa ≈ 11.900 m.
  const approxHpa = (m: number): number => Math.round(44_330 / Math.pow(m + 11_132, 5.25588) * 100) / 1;
  const topNeeded = Math.min(200, approxHpa(incidentM));
  const top = Math.min(topHpa, topNeeded === 0 ? topHpa : topNeeded);
  const levels = ALL_LEVELS.filter((lv) => lv >= top);
  return levels.sort((a, b) => b - a); // turun (1000 dulu)
}

// ---------------------------------------------------------------------------
// Cache
// ---------------------------------------------------------------------------

const CACHE = new Map<string, { at: number; data: AloftResult }>();
const TTL_MS = 60 * 60_000; // 1 jam — data prakiraan per jam IFS

// ---------------------------------------------------------------------------
// Fetch Open-Meteo
// ---------------------------------------------------------------------------

export async function fetchWindAloft(opts: {
  lat: number;
  lon: number;
  aircraft: 'helikopter' | 'sayap-tetap';
  incidentAltitudeFt: number;
  /** Waktu acuan fase udara (epoch ms UTC). */
  timeMs: number;
}): Promise<AloftResult> {
  const levels = levelsForScenario(opts.aircraft, opts.incidentAltitudeFt);
  const key = `${opts.lat.toFixed(2)},${opts.lon.toFixed(2)},${levels.join('-')},${Math.round(opts.timeMs / 3600_000)}`;
  const hit = CACHE.get(key);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.data;

  const hourlyVars: string[] = ['wind_speed_10m', 'wind_direction_10m'];
  for (const lv of levels) {
    hourlyVars.push(`wind_speed_${lv}hPa`, `wind_direction_${lv}hPa`, `geopotential_height_${lv}hPa`);
  }
  // past_days untuk jendela lampau (≤ 92 hari sesuai batas provider)
  const now = Date.now();
  const ageH = (now - opts.timeMs) / 3600_000;
  const pastDays = Math.min(92, Math.ceil(Math.max(0, ageH) / 24) + 1);
  const forecastDays = Math.max(1, Math.ceil((opts.timeMs - now) / 86_400_000) + 1);
  let url =
    `${openMeteoBase()}?latitude=${opts.lat.toFixed(4)}&longitude=${opts.lon.toFixed(4)}` +
    `&hourly=${hourlyVars.join(',')}&timezone=UTC&past_days=${pastDays}&forecast_days=${forecastDays}`;
  const apiKey =
    typeof process !== 'undefined' ? process.env.NEXT_PUBLIC_MC_OPENMETEO_API_KEY : undefined;
  if (apiKey && apiKey.length > 0) url += `&apikey=${apiKey}`;

  const res = await fetch(url, { signal: AbortSignal.timeout(20_000) });
  if (!res.ok) throw new Error(`Open-Meteo HTTP ${res.status}`);
  const json = (await res.json()) as {
    hourly?: Record<string, (number | string)[]>;
  };
  const hourly = json.hourly;
  if (!hourly || !hourly.time) throw new Error('Respons Open-Meteo tidak memuat hourly.');

  const times = hourly.time as string[];
  // indeks jam terdekat dengan timeMs
  let idx = 0;
  let bestDiff = Infinity;
  for (let i = 0; i < times.length; i++) {
    const t = Date.parse(`${times[i]}Z`);
    const diff = Math.abs(t - opts.timeMs);
    if (diff < bestDiff) {
      bestDiff = diff;
      idx = i;
    }
  }
  const notes: string[] = [];
  const profile: AloftProfilePoint[] = [];
  const s10 = Number(hourly.wind_speed_10m?.[idx]);
  const d10 = Number(hourly.wind_direction_10m?.[idx]);
  if (Number.isFinite(s10) && Number.isFinite(d10)) {
    profile.push({ heightM: 10, speedKts: s10 * 1.94384, dirDeg: d10 }); // km/j → kt
  } else {
    notes.push('Angin 10 m tidak tersedia pada jam acuan.');
  }
  let topH = 0;
  for (const lv of levels) {
    const sp = Number(hourly[`wind_speed_${lv}hPa`]?.[idx]);
    const dd = Number(hourly[`wind_direction_${lv}hPa`]?.[idx]);
    const gh = Number(hourly[`geopotential_height_${lv}hPa`]?.[idx]);
    if (Number.isFinite(sp) && Number.isFinite(dd) && Number.isFinite(gh)) {
      profile.push({ heightM: gh, speedKts: sp * 1.94384, dirDeg: dd });
      if (gh > topH) topH = gh;
    }
  }
  if (profile.length < 2) throw new Error('Profil angin lapisan atas tidak cukup (kurang dari 2 level).');
  profile.sort((a, b) => a.heightM - b.heightM);

  const incidentM = opts.incidentAltitudeFt * 0.3048;
  if (topH < incidentM) {
    notes.push(
      `Puncak profil ${Math.round(topH)} m di bawah ketinggian insiden ${Math.round(incidentM)} m — nilai teratas dipakai (ekstrapolasi terbatas).`,
    );
  }
  const mean = weightedMeanWind(profile, incidentM);
  const result: AloftResult = {
    meanSpeedKts: mean.speedKts,
    meanDirDeg: mean.dirDeg,
    profile,
    provider: 'open-meteo',
    attribution: 'Weather data by Open-Meteo.com (CC BY 4.0) — model ECMWF IFS 0,25°',
    notes: [
      ...notes,
      `Level diminta: ${levels.join('/')} hPa; jam acuan ${times[idx]}Z (diff ${Math.round(bestDiff / 60000)} menit).`,
      'Rata-rata berbobot ketinggian (Appendix K): bobot ketebalan lapisan permukaan→ketinggian insiden, rata-rata vektor (u,v).',
    ],
  };
  CACHE.set(key, { at: Date.now(), data: result });
  return result;
}

/**
 * Rata-rata angin berbobot ketinggian (Appendix K): integral berbobot
 * ketinggian komponen (u,v) dari permukaan (10 m) sampai ketinggian insiden.
 * Profil diinterpolasi linear antar level; integral dihitung aturan titik
 * tengah (40 sub-lapisan). Arah hasil = DATANG (konvensi meteorologi).
 */
export function weightedMeanWind(
  profile: AloftProfilePoint[],
  incidentHeightM: number,
): { speedKts: number; dirDeg: number } {
  const pts = [...profile].sort((a, b) => a.heightM - b.heightM);
  const hMin = pts[0].heightM;
  const hMax = Math.min(incidentHeightM, pts[pts.length - 1].heightM);
  const interpUV = (h: number): [number, number] => {
    if (h <= pts[0].heightM) return dirFromUV(pts[0].speedKts, pts[0].dirDeg);
    if (h >= pts[pts.length - 1].heightM) {
      return dirFromUV(pts[pts.length - 1].speedKts, pts[pts.length - 1].dirDeg);
    }
    for (let i = 0; i < pts.length - 1; i++) {
      if (h >= pts[i].heightM && h <= pts[i + 1].heightM) {
        const t = (h - pts[i].heightM) / (pts[i + 1].heightM - pts[i].heightM);
        const [u0, v0] = dirFromUV(pts[i].speedKts, pts[i].dirDeg);
        const [u1, v1] = dirFromUV(pts[i + 1].speedKts, pts[i + 1].dirDeg);
        return [u0 + t * (u1 - u0), v0 + t * (v1 - v0)];
      }
    }
    return [0, 0];
  };
  if (hMax <= hMin) {
    const [u, v] = interpUV(hMin);
    const [sp, dd] = uvToDirTo(u, v);
    return { speedKts: sp, dirDeg: (dd + 180) % 360 };
  }
  const SUB = 40; // sub-lapisan (aturan titik tengah)
  const dh = (hMax - hMin) / SUB;
  let uSum = 0;
  let vSum = 0;
  for (let i = 0; i < SUB; i++) {
    const hMid = hMin + (i + 0.5) * dh;
    const [u, v] = interpUV(hMid);
    uSum += u * dh;
    vSum += v * dh;
  }
  const [sp, dd] = uvToDirTo(uSum / (hMax - hMin), vSum / (hMax - hMin));
  return { speedKts: sp, dirDeg: (dd + 180) % 360 }; // arah DATANG
}

/** Profil manual dari input pengguna (cadangan offline). */
export function manualWindAloft(
  entries: { heightM: number; speedKts: number; dirDeg: number }[],
  incidentAltitudeFt: number,
): AloftResult {
  const profile = [...entries].sort((a, b) => a.heightM - b.heightM);
  const mean = weightedMeanWind(profile, incidentAltitudeFt * 0.3048);
  return {
    meanSpeedKts: mean.speedKts,
    meanDirDeg: mean.dirDeg,
    profile,
    provider: 'manual',
    attribution: 'Input manual pengguna',
    notes: ['Profil angin manual (tanpa internet). Rata-rata berbobot ketinggian Appendix K.'],
  };
}

/** Bersihkan cache (uji). */
export function clearAloftCache(): void {
  CACHE.clear();
}
