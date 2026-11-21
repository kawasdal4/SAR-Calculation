/**
 * KURVA LINGKUNGAN IAMSAR — Figure N-13 & N-14 (Appendix N, hal. N-19) —
 * sub-tahap 6F.
 *
 * SUMBER RESMI (digitisasi 2026-11-21 dari PDF resmi milik pengguna,
 * docs/iamsar/…Vol II…, hal. N-19 / PDF p.461):
 *
 * VERIFIED (zona & teks cetak):
 *  - Figure N-13 — Wind chill and frostbite: matriks zona 5 band angin
 *    (0/10/20/30/40+ kts) × 6 kolom suhu udara (10/0/−12/−23/−35/−45 °C) dengan
 *    tiga zona tercetak: "Little danger for properly dressed persons",
 *    "Increased danger of freezing of exposed flesh", "Great danger of
 *    freezing of exposed flesh". Batas tangga zona tercetak pada graf.
 *  - Figure N-14 — Realistic upper limit of survival time for people in the
 *    water wearing normal clothing, from time of entry into the water.
 *    CATATAN MANUAL TERcetak pada graf: "this graph does NOT show a
 *    'recommended search time'" — lihat Vol II §3.8.8. Wajib di-echo oleh
 *    pemakai hasil lookup.
 *
 * APPROX (terbaca dari graf — analisis piksel 200 dpi,
 * scripts/figN14_curve.json):
 *  - Kurva N-14: waktu (jam) vs suhu air (°C), 26 anchor pada 2.5–19.5 °C;
 *    kalibrasi dari label sumbu (x: 44.95 px/°C; y: 11.38 px/jam; residu
 *    label ≤ 2 px). Kurva graf mulai ≈ 2 °C — di bawah itu → null.
 *  - Ambang antar-kolom suhu N-13 dibaca pada batas cetak tabel; lookup suhu
 *    antara label memakai kolom terdekat (konvensi aplikasi, dilabeli).
 */

// ============================================================================
// Figure N-13 — Wind chill and frostbite (zona)
// ============================================================================

export type WindChillZone =
  | 'little-danger'
  | 'increased-danger'
  | 'great-danger';

/** Label zona persis seperti tercetak pada graf (bahasa Inggris teknis). */
export const WIND_CHILL_ZONE_LABELS: Record<WindChillZone, string> = {
  'little-danger': 'Little danger for properly dressed persons',
  'increased-danger': 'Increased danger of freezing of exposed flesh',
  'great-danger': 'Great danger of freezing of exposed flesh',
};

/** Band angin tercetak pada sumbu graf: 0 / 10 / 20 / 30 / 40 atau lebih. */
export const WIND_CHILL_WIND_BANDS_KTS = [0, 10, 20, 30, 40] as const;

/** Kolom suhu udara tercetak (°C): 10 / 0 / −12 / −23 / −35 / −45. */
export const WIND_CHILL_TEMP_COLUMNS_C = [10, 0, -12, -23, -35, -45] as const;

type ZoneMatrix = WindChillZone[][]; // [baris angin][kolom suhu]

/**
 * Matriks zona hasil pembacaan batas tangga pada graf:
 *  - wind 0    : little {10,0,−12,−23} · increased {−35,−45} · great {}
 *  - wind 10–20: little {10,0,−12}     · increased {−23,−35} · great {−45}
 *  - wind 30–40+: little {10,0}        · increased {−12,−23} · great {−35,−45}
 */
const WIND_CHILL_ZONES: ZoneMatrix = [
  // suhu: 10      0            -12            -23            -35            -45
  ['little-danger', 'little-danger', 'little-danger', 'little-danger', 'increased-danger', 'increased-danger'], // wind 0
  ['little-danger', 'little-danger', 'little-danger', 'increased-danger', 'increased-danger', 'great-danger'], // wind 10
  ['little-danger', 'little-danger', 'little-danger', 'increased-danger', 'increased-danger', 'great-danger'], // wind 20
  ['little-danger', 'little-danger', 'increased-danger', 'increased-danger', 'great-danger', 'great-danger'], // wind 30
  ['little-danger', 'little-danger', 'increased-danger', 'increased-danger', 'great-danger', 'great-danger'], // wind 40+
];

/**
 * Konvensi aplikasi (dilabeli — bukan kutipan manual): suhu aktual dipetakan
 * ke kolom terdekat pada skala label 10/0/−12/−23/−35/−45 °C (jarak terkecil).
 */
export function selectWindChillTempColumnC(airTempC: number): number {
  if (!Number.isFinite(airTempC)) throw new Error('Suhu udara tidak valid.');
  let best: number = WIND_CHILL_TEMP_COLUMNS_C[0];
  let bestD = Infinity;
  for (const c of WIND_CHILL_TEMP_COLUMNS_C) {
    const d = Math.abs(airTempC - c);
    if (d < bestD) {
      bestD = d;
      best = c;
    }
  }
  return best;
}

/** Indeks band angin (konvensi aplikasi: band terbesar yang ≤ angin aktual). */
function windBandIndex(windKts: number): number {
  if (!Number.isFinite(windKts) || windKts < 0) throw new Error('Kecepatan angin tidak valid.');
  if (windKts >= 40) return 4;
  if (windKts >= 30) return 3;
  if (windKts >= 20) return 2;
  if (windKts >= 10) return 1;
  return 0;
}

export interface WindChillZoneResult {
  windKts: number;
  windBandKts: number;
  airTempC: number;
  tempColumnC: number;
  zone: WindChillZone;
  /** Label zona persis graf. */
  zoneLabel: string;
}

/** Zona wind chill (Figure N-13) untuk band angin & suhu udara. */
export function lookupWindChillZone(windKts: number, airTempC: number): WindChillZoneResult {
  const band = windBandIndex(windKts);
  const col = selectWindChillTempColumnC(airTempC);
  const colIdx = WIND_CHILL_TEMP_COLUMNS_C.indexOf(col as (typeof WIND_CHILL_TEMP_COLUMNS_C)[number]);
  const zone = WIND_CHILL_ZONES[band][colIdx];
  return {
    windKts,
    windBandKts: WIND_CHILL_WIND_BANDS_KTS[band],
    airTempC,
    tempColumnC: col,
    zone,
    zoneLabel: WIND_CHILL_ZONE_LABELS[zone],
  };
}

// ============================================================================
// Figure N-14 — Realistic upper limit of survival time (kurva)
// ============================================================================

/**
 * Anchor kurva terukur (APPROX, analisis piksel; provenance
 * scripts/figN14_curve.json): [suhu air °C, waktu bertahan jam].
 * Kurva graf mulai ≈ 2 °C.
 */
export const SURVIVAL_TIME_CURVE: Array<[number, number]> = [
  [2.5, 6.98], [3.0, 7.3], [3.5, 7.65], [4.5, 8.48], [5.0, 8.95], [5.5, 9.43],
  [6.5, 10.49], [7.0, 11.08], [7.5, 11.67], [8.5, 12.99], [9.0, 13.68], [9.5, 14.42],
  [10.5, 15.99], [11.0, 16.8], [11.5, 17.71], [12.5, 19.53], [13.0, 20.57], [13.5, 21.59],
  [14.5, 23.84], [15.5, 26.3], [16.5, 29.02], [17.0, 30.54], [17.5, 32.06], [18.5, 35.46],
  [19.0, 37.33], [19.5, 39.27],
];

export interface SurvivalTimeResult {
  waterTempC: number;
  /** Realistic upper limit of survival time (jam) — BUKAN recommended search time. */
  survivalTimeHours: number;
  /** Peringatan wajib dari catatan tercetak di bawah Figure N-14. */
  note: string;
}

/**
 * Batas atas realistis waktu bertahan (jam) pada suhu air tertentu — Figure
 * N-14. Interpolasi linear antar-anchor; di luar rentang kurva (< 2.5 °C atau
 * > 19.5 °C) → null (tidak diekstrapolasi).
 */
export function lookupSurvivalTimeHours(waterTempC: number): SurvivalTimeResult | null {
  if (!Number.isFinite(waterTempC)) throw new Error('Suhu air tidak valid.');
  const first = SURVIVAL_TIME_CURVE[0];
  const last = SURVIVAL_TIME_CURVE[SURVIVAL_TIME_CURVE.length - 1];
  if (waterTempC < first[0] || waterTempC > last[0]) return null;
  for (let i = 1; i < SURVIVAL_TIME_CURVE.length; i++) {
    const [t0, h0] = SURVIVAL_TIME_CURVE[i - 1];
    const [t1, h1] = SURVIVAL_TIME_CURVE[i];
    if (waterTempC <= t1) {
      const h = h0 + ((waterTempC - t0) / (t1 - t0)) * (h1 - h0);
      return {
        waterTempC,
        survivalTimeHours: h,
        note: 'Figure N-14 menunjukkan realistic upper limit of survival time — BUKAN recommended search time (lihat IAMSAR Vol II §3.8.8).',
      };
    }
  }
  return null;
}
