/**
 * ENGINE POSc KUMULATIF MULTI-PENCARIAN (Batch 4) — L-28 berantai antar
 * hari/aksi pencarian + pembaruan peta probabilitas per sub-area.
 *
 * Rumus (semua VERIFIED dari instruksi form):
 *  - baris 15 L-28: POS = POCt-old − POCt-new (per pencarian);
 *  - baris 16 L-28: POSc = POSc sebelumnya + POS (kumulatif antar pencarian);
 *  - baris 13 L-28 + §4.6.16: POCnew per sel/sub-area = (1 − POD) × POCold
 *    (updatePocAfterUnsuccessfulSearch) — peta diperbarui berantai:
 *    distribusi awal = PANGSA dari POCt-old (keputusan operator, Σ = 100%),
 *    hari k+1 memakai distribusi hasil hari k (POC absolut);
 *  - sub-area tanpa POD hari itu (tidak dicari / W,S,kurva kosong) → POC
 *    TETAP (aturan tercatat, bukan default diam-diam; dicakup `unchanged`);
 *  - kronologi antar hari: POCt-old(k) harus = POCt-new(k−1) — selisih >
 *    1e-3 (pembulatan 3 desimal form) → mismatch TERCATAT (pola
 *    splitMismatch/bestMismatch, tanpa penimpaan diam-diam);
 *  - peta vs form: Σ POC per sub-area hasil peta diperiksa silang dengan
 *    POCt-new (baris 14, input dari peta) → mapMismatch bila beda > 1e-3.
 *
 * Fungsi murni — tanpa state global; nilai null = penolakan jujur.
 */

export interface IamsarChainSearchInput {
  /** Label pencarian (mis. "Hari 1", DTG) — bebas teks. */
  label: string;
  /** Baris 6 L-28 — POCt-old (0..1). */
  pocOld: string;
  /** Baris 14 L-28 — POCt-new (0..1, dari peta diperbarui). */
  pocNew: string;
  /**
   * POD per sub-area c1..c5 hari ini (hasil L-28 / input operator) untuk
   * pembaruan peta; null = sub-area tidak dicari hari itu (POC tetap).
   */
  podByColumn?: Array<number | null>;
}

export interface IamsarChainSearchMap {
  /** POC per sub-area SEBELUM pencarian (0..1). */
  distIn: Array<number | null>;
  /** POC per sub-area SESUDAH = (1 − POD) × POCold (0..1). */
  distOut: Array<number | null>;
  /** Index sub-area yang POC-nya tetap (tidak dicari hari itu). */
  unchanged: number[];
  /** Σ distOut — null bila ada sub-area yang tidak terhitung. */
  totalOut: number | null;
  /** Σ peta ≠ POCt-new (baris 14) → tercatat, tanpa penimpaan. */
  mapMismatch: boolean;
}

export interface IamsarChainSearchResult {
  label: string;
  pocOld: number | null;
  pocNew: number | null;
  /** Baris 15 — POS = POCt-old − POCt-new. */
  pos: number | null;
  /** Baris 16 — POSc kumulatif. */
  posc: number | null;
  valid: boolean;
  /** Penolakan jujur per pencarian (tanpa nilai karangan). */
  defects: string[];
  /** Masalah peta probabilitas (tidak memblokir POSc total level). */
  mapDefects: string[];
  /** Peta probabilitas per sub-area (bila distribusi awal lengkap). */
  map: IamsarChainSearchMap | null;
}

export interface IamsarPoscChainInput {
  searches: IamsarChainSearchInput[];
  /** Distribusi POC awal per sub-area c1..c5 dalam % — keputusan operator. */
  initialDistPercent: string[];
}

export interface IamsarPoscChainResult {
  searches: IamsarChainSearchResult[];
  /** POSc pencarian terakhir yang valid. */
  poscFinal: number | null;
  /** POCt-new pencarian terakhir (total POC tersisa). */
  pocTotalFinal: number | null;
  /** Semua pencarian valid TANPA putus kronologi. */
  chainValid: boolean;
  /** Kronologi putus antar hari (tercatat, tidak dinormalisasi). */
  chronologyMismatches: string[];
  /** Ada peta yang Σ-nya ≠ POCt-new pencarian itu. */
  mapMismatch: boolean;
}

/** Toleransi kronologi/peta = pembulatan 3 desimal form. */
export const IAMSAR_CHAIN_TOL = 1e-3;

const num01 = (raw: string): number | null => {
  const v = parseFloat(raw.trim());
  return Number.isFinite(v) && v >= 0 && v <= 1 ? v : null;
};

const pct = (raw: string): number | null => {
  const v = parseFloat(raw.trim());
  return Number.isFinite(v) ? v : null;
};

/** Engine chain POSc — fungsi murni. */
export function computeIamsarPoscChain(input: IamsarPoscChainInput): IamsarPoscChainResult {
  const NCOLS = 5;
  const searches: IamsarChainSearchResult[] = [];
  const chronologyMismatches: string[] = [];

  // Distribusi awal (hari 1) — keputusan operator; SEMUA kosong = fitur peta
  // tidak dipakai (tanpa defect); sebagian terisi → Σ wajib 100%, kosong = 0%.
  // Nilai = PANGSA dari POCt-old (POC c1 hari 1 = pocOld × share c1).
  let distFrac: Array<number | null> | null = null;
  let distDefect = '';
  if (input.searches.length > 0) {
    const dist: Array<number | null> = [];
    let sum = 0;
    let anyDist = false;
    let allValid = true;
    for (let j = 0; j < NCOLS; j++) {
      const raw = input.initialDistPercent[j] ?? '';
      if (raw.trim() === '') {
        dist.push(0);
        continue;
      }
      anyDist = true;
      const v = pct(raw);
      if (v === null || v < 0) {
        dist.push(null);
        allValid = false;
        continue;
      }
      dist.push(v / 100);
      sum += v;
    }
    if (anyDist) {
      if (!allValid) distDefect = 'Distribusi POC awal: ada nilai tidak valid (c1..c5, %)';
      else if (Math.abs(sum - 100) > 0.5) distDefect = `Distribusi POC awal ≠ 100% (Σ = ${sum}%)`;
      else distFrac = dist;
    }
  }

  let poscRunning: number | null = 0;

  input.searches.forEach((s, i) => {
    const k = i + 1;
    const pocOld = num01(s.pocOld);
    const pocNew = num01(s.pocNew);
    const defects: string[] = [];
    const mapDefects: string[] = [];
    if (i === 0 && distDefect) mapDefects.push(distDefect);
    if ((s.pocOld.trim() !== '' && pocOld === null) || (s.pocNew.trim() !== '' && pocNew === null)) {
      defects.push('POC tidak valid / di luar 0..1');
    }
    if (pocOld !== null && pocNew !== null && pocNew > pocOld) {
      defects.push('POCt-new > POCt-old');
    }
    const pos =
      pocOld !== null && pocNew !== null && pocNew <= pocOld ? pocOld - pocNew : null;
    const poscK =
      pos !== null && poscRunning !== null ? poscRunning + pos : null;
    if (poscK !== null) poscRunning = poscK;
    else poscRunning = null;

    // Kronologi antar hari: POCt-old(k) vs POCt-new(k−1)
    if (i > 0) {
      const prevNew = searches[i - 1].pocNew;
      if (prevNew !== null && pocOld !== null && Math.abs(pocOld - prevNew) > IAMSAR_CHAIN_TOL) {
        chronologyMismatches.push(
          `n${k}: POCt-old ${pocOld} ≠ POCt-new n${k - 1} ${prevNew}`,
        );
      }
    }

    // Peta probabilitas per sub-area — berantai dari distribusi hari sebelumnya.
    // Hari 1: distIn = POCt-old × pangsa (pocOld wajib valid); hari k>1:
    // distIn = distOut hari k−1 (nilai POC absolut, sudah tereskala).
    let map: IamsarChainSearchMap | null = null;
    if (distFrac !== null) {
      const distIn =
        i === 0
          ? pocOld !== null
            ? distFrac.map((v) => (v === null ? null : v * pocOld))
            : null
          : distFrac;
      if (distIn === null) {
        mapDefects.push('Distribusi POC awal memerlukan POCt-old valid (baris 6)');
        distFrac = null; // fitur peta dimatikan — tanpa nilai karangan
      } else {
        const pods = s.podByColumn ?? [];
        const distOut: Array<number | null> = [];
        const unchanged: number[] = [];
        let computable = true;
        for (let j = 0; j < NCOLS; j++) {
          const pod = pods[j] ?? null;
          const pin = distIn[j];
          if (pod === null) {
            // Tidak dicari hari itu → POC tetap (aturan tercatat).
            unchanged.push(j + 1);
            distOut.push(pin);
            continue;
          }
          if (pod < 0 || pod > 1) {
            mapDefects.push(`POD c${j + 1} di luar 0..1`);
            computable = false;
            distOut.push(null);
            continue;
          }
          if (pin === null) {
            distOut.push(null);
            computable = false;
            continue;
          }
          distOut.push((1 - pod) * pin);
        }
        const totalOut = computable && distOut.every((v) => v !== null)
          ? distOut.reduce((a, b) => a + (b as number), 0)
          : null;
        const mapMismatch =
          totalOut !== null && pocNew !== null && Math.abs(totalOut - pocNew) > IAMSAR_CHAIN_TOL;
        map = { distIn, distOut, unchanged, totalOut, mapMismatch };
        distFrac = distOut;
      }
    }

    searches.push({
      label: s.label,
      pocOld,
      pocNew,
      pos,
      posc: poscK,
      valid: defects.length === 0 && pos !== null,
      defects,
      mapDefects,
      map,
    });
  });

  const last = searches[searches.length - 1];
  return {
    searches,
    poscFinal: last?.posc ?? null,
    pocTotalFinal: last?.pocNew ?? null,
    chainValid: searches.length > 0 && searches.every((r) => r.valid) && chronologyMismatches.length === 0,
    chronologyMismatches,
    mapMismatch: searches.some((r) => r.map?.mapMismatch ?? false),
  };
}
