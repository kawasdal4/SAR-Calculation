/**
 * MONTE CARLO — tipe data bersama profil Monte Carlo (folder mandiri).
 *
 * Aturan isolasi: semua kode di src/montecarlo/ BERDIRI SENDIRI — tidak ada
 * impor dari modul AusSAR (src/methods/aussar) atau IAMSAR (src/methods/
 * iamsar). CSS ter-scope via CSS module + prefix kelas `mc-`.
 *
 * Unit internal: posisi partikel dalam offset NM (x = timur, y = utara)
 * relatif datum; kecepatan knot (NM/jam); waktu epoch ms UTC.
 */

// ---------------------------------------------------------------------------
// Waktu & zona
// ---------------------------------------------------------------------------

export type TzId = 'WIB' | 'WITA' | 'WIT' | 'UTC';

export const TZ_OFFSET_HOURS: Record<TzId, number> = {
  WIB: 7,
  WITA: 8,
  WIT: 9,
  UTC: 0,
};

// ---------------------------------------------------------------------------
// Skenario & input pengguna
// ---------------------------------------------------------------------------

export type SkenarioJenis = 'maritim' | 'parasut' | 'glide' | 'jatuh-lurus';

/**
 * Label skenario untuk tampilan & ekspor — istilah IAMSAR (parachute, crash,
 * glide, maritime) TIDAK diterjemahkan, mengikuti bahasa asli manual
 * (Table N-13/N-14). Nilai internal ('parasut', 'jatuh-lurus') tetap apa adanya.
 */
export const SKENARIO_LABEL: Record<SkenarioJenis, string> = {
  maritim: 'maritime',
  parasut: 'parachute',
  glide: 'glide',
  'jatuh-lurus': 'crash/ditching',
};

/**
 * Label jenis pesawat untuk tampilan & ekspor — istilah asli IAMSAR
 * (helicopter, fixed-wing) TIDAK diterjemahkan. Nilai internal
 * ('helikopter', 'sayap-tetap') tetap apa adanya.
 */
export const AIRCRAFT_LABEL: Record<McParams['aircraft'], string> = {
  helikopter: 'helicopter',
  'sayap-tetap': 'fixed-wing',
};

export interface WaktuInput {
  /** ISO datetime-local "YYYY-MM-DDTHH:mm" dalam zona terpilih. */
  local: string;
  tz: TzId;
}

export type SumberCuaca = 'bmkg' | 'manual';

export interface ManualCuaca {
  /** Per segmen 6 jam: kecepatan angin (kt), arah angin (derajat, dari). */
  windSpeedKts: number;
  windDirDeg: number;
  /** Arus total (kt) dan arah (derajat menuju). */
  currentSpeedKts: number;
  currentDirDeg: number;
}

export interface McParams {
  /** Datum (LKP terkoreksi) — derajat desimal. */
  datumLat: number;
  datumLon: number;
  /** Jam distress (kejadian/LKP) — dikonversi ke UTC. */
  tDistress: WaktuInput;
  /** Datum time (saat datum dihitung / pencarian mulai) — dikonversi ke UTC. */
  tDatum: WaktuInput;
  /** Horizon prediksi terpilih (jam sejak T_datum): subset dari {24,48,72}. */
  horizonsHours: number[];
  /** Jenis skenario: maritim atau fase udara pesawat/helikopter. */
  skenario: SkenarioJenis;
  /** Ketinggian insiden (ft) — untuk skenario udara. */
  incidentAltitudeFt: number;
  /** Unit pesawat untuk pemilihan level tekanan angin lapisan atas. */
  aircraft: 'helikopter' | 'sayap-tetap';
  /** Id kategori objek di leeway_iamsar2022.json (kosong untuk PIW generik udara). */
  objectCategoryId: string;
  /** Probable error posisi X (NM, radius lingkaran 50%). */
  positionErrorNm: number;
  /** Probable error waktu (jam) — memicu sebaran waktu datum. */
  timeErrorHours: number;
  /** Error prakiraan angin (kt) → bias persisten per partikel. Default 8. */
  windForecastErrorKts: number;
  /** Total error arus (kt) → bias persisten per partikel. Default 0.5. */
  currentErrorKts: number;
  /** Jumlah partikel (1.000–20.000). Default 5.000. */
  particles: number;
  /** Langkah waktu integrasi (menit). Default 15. */
  dtMinutes: number;
  /** Seed PRNG (reproduksi). */
  seed: number;
  /** Tingkat kepercayaan area X% (50/80/90/95/99). Default 95. */
  confidencePct: number;
  /** Ukuran sel grid POC (derajat). Default 0.05. */
  gridCellDeg: number;
  sumber: SumberCuaca;
  manual: ManualCuaca;
  /**
   * Tambahkan wind current IAMSAR (Fig N-1) di atas arus. Keputusan final
   * §8 no.2: DEFAULT MATI saat arus dari InaFlows (sudah memuat efek angin),
   * DEFAULT MENYALA untuk arus manual/atlas — di-set pemanggil UI.
   */
  addWindCurrent: boolean;
  /** Mode konversi error radial (keputusan final §8 no.3). */
  errorConversion: 'iamsar_radial' | '1d_median';
  /** Komponen acak AR(1) berkorelasi waktu pada angin & arus (default mati). */
  ar1Enabled: boolean;
  ar1Phi: number;
  /** Fase udara: glide ratio (NM per NM turun) untuk skenario glide. */
  glideRatio?: number;
  /** Fase udara: kecepatan glide (kt). */
  glideSpeedKts?: number;
  /** Fase udara parasut: id jenis parasut Table N-13. */
  parachuteTypeId?: string;
  /**
   * Rata-rata angin lapisan atas (berbobot ketinggian, Appendix K) hasil
   * WindAloftProvider — dipakai fase udara. Kosong = pakai angin permukaan.
   */
  aloftMean?: { speedKts: number; dirDeg: number; source: string };
  /** Error sebaran fase udara (NM, probable error radius 50%). Default 1 NM. */
  aerialErrorNm?: number;
}

// ---------------------------------------------------------------------------
// Data lingkungan (angin & arus) — seri waktu titik / grid
// ---------------------------------------------------------------------------

export interface EnvSample {
  /** Epoch ms UTC. */
  t: number;
  /** Komponen angin 10 m (kt), konvensi meteorologi: arah DATANG. */
  windU: number;
  windV: number;
  /** Komponen arus total permukaan (kt), arah MENUJU. */
  curU: number;
  curV: number;
}

export interface EnvSeries {
  /** Bila lebih dari satu titik grid, nilai diambil titik terdekat/bilinear. */
  lat: number;
  lon: number;
  samples: EnvSample[];
  source: 'bmkg' | 'bmkg-open' | 'manual' | 'openmeteo';
  /** Info provenance untuk UI (baserun, umur data, dll). */
  meta: Record<string, string>;
}

// ---------------------------------------------------------------------------
// Hasil simulasi
// ---------------------------------------------------------------------------

export interface SnapshotHeader {
  /** Epoch ms UTC snapshot (tiap 1 jam dari T_distress). */
  t: number;
  /** Pusat sebaran (offset NM dari datum). */
  cx: number;
  cy: number;
  /** Jumlah partikel stranded kumulatif pada snapshot ini. */
  stranded: number;
}

export interface HorizonSummary {
  /** Jam sejak T_datum (24/48/72). */
  hours: number;
  t: number;
  /** Area snapshot (akhir horizon) — NM² dan km². */
  snapshotAreaNm2: number;
  snapshotAreaKm2: number;
  /** Area gabungan/envelope sampai horizon. */
  envelopeAreaNm2: number;
  envelopeAreaKm2: number;
  /** Pusat sebaran akhir horizon (lat/lon). */
  centerLat: number;
  centerLon: number;
}

export interface McResult {
  datumLat: number;
  datumLon: number;
  tDistressMs: number;
  tDatumMs: number;
  tEndMs: number;
  /** Header tiap snapshot per jam (t, pusat sebaran, stranded). */
  headers: SnapshotHeader[];
  /**
   * Posisi partikel tiap snapshot (per jam): panjang = jumlah snapshot,
   * tiap elemen Float32Array panjang N (offset NM x lalu y, berurutan).
   * Ditransfer dari worker via structured clone (postMessage biasa).
   */
  snapX: Float32Array[];
  snapY: Float32Array[];
  /** Status stranded kumulatif per snapshot (0/1 per partikel). */
  snapStranded: Float32Array[];
  /** Bobot partikel terakhir (setelah pembaruan upaya pencarian bila ada). */
  weights: Float32Array;
  params: McParams;
  horizons: HorizonSummary[];
  /** Kontur poligon per horizon (GeoJSON geometry ring lat/lon). */
  contourSnapshot: HorizonContour[];
  contourEnvelope: HorizonContour[];
  /** Kontur 50/90/95% pada horizon terbesar (untuk tampilan peta). */
  contourLevels: { levelPct: number; rings: LatLonRing[] }[];
  /** Grid POC pada snapshot terakhir horizon terbesar (untuk heatmap). */
  pocGrid: PocGrid;
  /** Grid POC gabungan (envelope) horizon terbesar. */
  pocGridEnvelope: PocGrid;
  strandedTotal: number;
  /** Peringatan non-fatal (angin di luar rentang graf, dsb). */
  warnings: string[];
  /** Asumsi aktif untuk tampilan UI + laporan. */
  assumptions: string[];
}

export interface LatLonRing {
  /** Ring tertutup lat/lon; orientasi: luar CCW, lubang CW (GeoJSON). */
  pts: [number, number][];
}

export interface HorizonContour {
  hours: number;
  t: number;
  kind: 'snapshot' | 'envelope';
  confidencePct: number;
  /** Poligon dengan lubang: ring pertama tiap grup = luar, sisanya lubang. */
  polygons: LatLonRing[][];
  areaNm2: number;
  areaKm2: number;
}

export interface PocGrid {
  cellDeg: number;
  /** Batas grid (derajat). */
  minLat: number;
  minLon: number;
  nx: number;
  ny: number;
  /** POC per sel (fraksi 0–1), urutan baris-dari-selatan. */
  poc: Float32Array;
}

// ---------------------------------------------------------------------------
// Pesan worker
// ---------------------------------------------------------------------------

export type WorkerRequest =
  | { type: 'run'; params: McParams; env?: EnvSeries | null }
  | { type: 'cancel' };

export type WorkerResponse =
  | { type: 'progress'; frac: number; stage: string }
  | { type: 'done'; result: McResult }
  | { type: 'error'; message: string };

// ---------------------------------------------------------------------------
// Angin lapisan atas (Open-Meteo / manual)
// ---------------------------------------------------------------------------

export interface AloftProfilePoint {
  /** Ketinggian (m di atas permukaan laut, dari geopotential_height). */
  heightM: number;
  /** Kecepatan angin (kt) dan arah DATANG (derajat). */
  speedKts: number;
  dirDeg: number;
}

export interface AloftResult {
  /** Rata-rata angin berbobot ketinggian permukaan→ketinggian insiden. */
  meanSpeedKts: number;
  meanDirDeg: number;
  /** Profil lengkap untuk tampilan UI. */
  profile: AloftProfilePoint[];
  provider: 'open-meteo' | 'manual';
  attribution: string;
  notes: string[];
}
