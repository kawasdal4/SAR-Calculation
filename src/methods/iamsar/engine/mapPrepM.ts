/**
 * ENGINE PENYIAPAN PETA AWAL APP. M (Batch 6) — worksheet M-1 (titik),
 * M-4 (garis), Grid finder Table M-1 (M-9, hlm 427) + cell widths
 * Table M-2 (M-10, hlm 428), Vol II 2022.
 *
 * Aturan (VERIFIED instruksi M-2/M-5):
 *  - baris 3: Ra = width / 2.0; baris 4: fsa = Ra / E;
 *  - baris 5: "Enter table M-1 with the adjusted search factor, find the
 *    NEAREST value in the first column" → baris terdekat |fsa − row.fsa|
 *    (tie → baris lebih dulu di tabel); bila lebih dari satu huruf,
 *    "choose one of the alternatives. Usually, the first letter will be
 *    the best choice" → default huruf pertama; pilihan operator
 *    (letterChoice) divalidasi terhadap huruf baris terpilih;
 *  - baris 6: cell width = faktor TERCETAK Table M-2 × E (0.86/0.55/0.67
 *    dipakai apa adanya — bukan 6/size eksak; konsistensi ≈ 6E/size diuji);
 *  - baris 7 (M-1): skala peta standar TETAP — "Two centimetres = E
 *    nautical miles" (instruksi M-2; alternatif 1 in = 1.27×E NM dan
 *    1 cm = 0.926×E km tercatat di note form);
 *  - baris 8 (M-4): cell length = length / divisions (divisions = pilihan
 *    operator, integer ≥ 1).
 *
 * Data tabel = TER CETAK (VERIFIED print hlm 427/428, PyMuPDF word boxes —
 * scripts/batch6_calib.py + recon). Fungsi murni — nilai invalid → defect
 * + null (tanpa karangan), pola kejujuran Batch 4/5.
 */

/** Baris Table M-1 (M-9) — search factor → peta/cross-section + lebar (sel). */
export interface IamsarGridFinderRow {
  /** Nilai kolom 1 TERCETAK. */
  fsa: number;
  /** Kolom 2 — huruf peta/cross-section (urutan cetak). */
  letters: readonly string[];
  /** Kolom 3 — width (number of cells), urutan sama dengan letters. */
  widths: readonly number[];
}

/** Table M-1 verbatim (hlm 427) — 23 baris termasuk 3.00 "All". */
export const IAMSAR_GRID_FINDER_M1: readonly IamsarGridFinderRow[] = [
  { fsa: 0.27, letters: ['I'], widths: [11] },
  { fsa: 0.33, letters: ['G'], widths: [9] },
  { fsa: 0.43, letters: ['E'], widths: [7] },
  { fsa: 0.5, letters: ['J'], widths: [12] },
  { fsa: 0.6, letters: ['H', 'C'], widths: [10, 5] },
  { fsa: 0.75, letters: ['F'], widths: [8] },
  { fsa: 0.82, letters: ['I'], widths: [11] },
  { fsa: 1.0, letters: ['J', 'G', 'D', 'A'], widths: [12, 9, 6, 3] },
  { fsa: 1.2, letters: ['H'], widths: [10] },
  { fsa: 1.29, letters: ['E'], widths: [7] },
  { fsa: 1.36, letters: ['I'], widths: [11] },
  { fsa: 1.5, letters: ['J', 'F', 'B'], widths: [12, 8, 4] },
  { fsa: 1.67, letters: ['G'], widths: [9] },
  { fsa: 1.8, letters: ['H', 'C'], widths: [10, 5] },
  { fsa: 1.91, letters: ['I'], widths: [11] },
  { fsa: 2.0, letters: ['J', 'D'], widths: [12, 6] },
  { fsa: 2.14, letters: ['E'], widths: [7] },
  { fsa: 2.25, letters: ['F'], widths: [8] },
  { fsa: 2.33, letters: ['G'], widths: [9] },
  { fsa: 2.4, letters: ['H'], widths: [10] },
  { fsa: 2.45, letters: ['I'], widths: [11] },
  { fsa: 2.5, letters: ['J'], widths: [12] },
  // 3.00 — kolom 2 "All" (A–J), kolom 3 lebar penuh 12..3 (urutan A–J).
  {
    fsa: 3.0,
    letters: ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J'],
    widths: [3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
  },
];

/** Baris Table M-2 (M-10) — huruf → cell width (× E, faktor TERCETAK). */
export interface IamsarCellWidthRow {
  letter: string;
  /** Faktor tercetak kolom 2 ("2.00 × E" dst). */
  factor: number;
  /** Halaman fisik Vol II (M-10). */
  page: number;
}

/** Table M-2 verbatim (hlm 428) — A..J. */
export const IAMSAR_CELL_WIDTHS_M2: readonly IamsarCellWidthRow[] = [
  { letter: 'A', factor: 2.0, page: 428 },
  { letter: 'B', factor: 1.5, page: 428 },
  { letter: 'C', factor: 1.2, page: 428 },
  { letter: 'D', factor: 1.0, page: 428 },
  { letter: 'E', factor: 0.86, page: 428 },
  { letter: 'F', factor: 0.75, page: 428 },
  { letter: 'G', factor: 0.67, page: 428 },
  { letter: 'H', factor: 0.6, page: 428 },
  { letter: 'I', factor: 0.55, page: 428 },
  { letter: 'J', factor: 0.5, page: 428 },
];

/** Faktor cell width tercetak untuk satu huruf (null = bukan A–J). */
export function iamsarCellWidthFactor(letter: string): number | null {
  const row = IAMSAR_CELL_WIDTHS_M2.find((r) => r.letter === letter);
  return row ? row.factor : null;
}

export interface IamsarGridFinderMatch {
  /** Baris Table M-1 terpilih (nearest). */
  row: IamsarGridFinderRow;
  /** Index baris di IAMSAR_GRID_FINDER_M1. */
  index: number;
  /** |fsa − row.fsa| (terkecil di antara semua baris; tie → index awal). */
  distance: number;
}

/** Lookup Table M-1: baris dengan nilai kolom 1 TERDEKAT ke fsa.
 * Epsilon 1e-9 menjaga niat desimal: fsa 0.55 persis di tengah 0.50/0.60 —
 * float murni memilih 0.60 (|0.55−0.60| < |0.55−0.50| sebesar ~1e-17);
 * dengan epsilon, seri → baris LEBIH AWAL di tabel (deterministik). */
export function iamsarGridFinderNearest(fsa: number): IamsarGridFinderMatch | null {
  if (!Number.isFinite(fsa) || fsa < 0) return null;
  let best: IamsarGridFinderMatch | null = null;
  IAMSAR_GRID_FINDER_M1.forEach((row, index) => {
    const distance = Math.abs(fsa - row.fsa);
    if (best === null || distance < best.distance - 1e-9) best = { row, index, distance };
  });
  return best;
}

export interface IamsarMapPrepInput {
  /** Baris 1 — total probable error of position E (NM, dari Datum H.2). */
  eNm: number | null;
  /** Baris 2 — adjusted search area width (NM, dari EA 14.b). */
  widthNm: number | null;
  /** M-4 baris 2 — adjusted search area length (NM, dari EA 14.a). */
  lengthNm?: number | null;
  /** M-4 baris 7 — jumlah pembagian sepanjang datum line (pilihan operator). */
  divisions?: number | null;
  /** Baris 5 — pilihan operator di antara huruf alternatif (default = pertama). */
  letterChoice?: string | null;
  /** M-7 baris 2 — Number of cells (grid uniform, pilihan operator). */
  areaCells?: number | null;
}

export interface IamsarMapPrepResult {
  valid: boolean;
  defects: string[];
  eNm: number | null;
  widthNm: number | null;
  /** Baris 3 — Ra = width / 2.0 (NM). */
  raNm: number | null;
  /** Baris 4 — fsa = Ra / E. */
  fsa: number | null;
  /** Baris 5 sumber — baris Table M-1 terdekat. */
  nearest: { fsa: number; letters: string[]; widths: number[]; index: number } | null;
  /** Baris 5 — huruf terpilih (default huruf pertama baris terdekat). */
  letter: string | null;
  /** Alternatif huruf baris terdekat (untuk keputusan operator). */
  letterAlternatives: string[];
  /** Table M-2 faktor tercetak untuk huruf terpilih. */
  cellWidthFactor: number | null;
  /** Baris 6 — cell width = faktor × E (NM). */
  cellWidthNm: number | null;
  /** Lebar peta standar dalam sel (Table M-1 kolom 3 / Table M-2 A–J). */
  mapSize: number | null;
  /** Baris 7a (M-1) — skala peta standar bagian kiri "=" (tetap "2 cm"). */
  scaleLeft: string;
  /** Baris 7b (M-1) — "E nautical miles" bagian kanan "=" (nilai E). */
  scaleRightNm: number | null;
  /** M-4 baris 2 — length (NM). */
  lengthNm: number | null;
  /** M-4 baris 7 — divisions (operator). */
  divisions: number | null;
  /** M-4 baris 8 — cell length = length / divisions (NM). */
  cellLengthNm: number | null;
  /** M-7 baris 2 — jumlah sel tervalidasi (null = input invalid/kosong). */
  areaCellCount: number | null;
  /** M-7 baris 3 — Cell POC = 100 / jumlah sel (%). */
  areaCellPocPct: number | null;
  /** Defek khusus M-7 (di luar rantai E/width — tidak menurunkan `valid`). */
  areaCellDefect: string | null;
}

const pos = (raw: number | null | undefined): number | null =>
  raw !== null && raw !== undefined && Number.isFinite(raw) && raw > 0 ? raw : null;

/**
 * Engine penyiapan peta awal M-1 (titik) & M-4 (garis) — fungsi murni.
 * Bagian titik (Ra/fsa/letter/cell width/skala) berlaku untuk kedua jenis;
 * bagian garis (divisions/cell length) hanya terisi bila inputnya ada.
 */
export function computeIamsarMapPrep(input: IamsarMapPrepInput): IamsarMapPrepResult {
  const defects: string[] = [];
  const e = pos(input.eNm);
  const width = pos(input.widthNm);
  if (input.eNm !== null && input.eNm !== undefined && e === null) {
    defects.push('E (baris 1) harus > 0');
  }
  if (input.widthNm !== null && input.widthNm !== undefined && width === null) {
    defects.push('Width area disesuaikan (baris 2) harus > 0');
  }

  const ra = e !== null && width !== null ? width / 2 : null;
  const fsa = ra !== null && e !== null ? ra / e : null;

  const match = fsa !== null ? iamsarGridFinderNearest(fsa) : null;
  let letter: string | null = null;
  let letterAlternatives: string[] = [];
  if (match) {
    letterAlternatives = [...match.row.letters];
    letter = match.row.letters[0];
    const choice = input.letterChoice?.trim().toUpperCase();
    if (choice) {
      if (match.row.letters.includes(choice)) letter = choice;
      else {
        defects.push(
          `Huruf "${input.letterChoice}" bukan alternatif baris ${match.row.fsa} Table M-1 (${match.row.letters.join(', ')})`,
        );
      }
    }
  }

  const factor = letter !== null ? iamsarCellWidthFactor(letter) : null;
  const cellWidth = factor !== null && e !== null ? factor * e : null;
  const mapSize = letter !== null && match ? match.row.widths[match.row.letters.indexOf(letter)] ?? null : null;

  const length = input.lengthNm !== null && input.lengthNm !== undefined ? pos(input.lengthNm) : null;
  if (input.lengthNm != null && length === null) defects.push('Length area disesuaikan (M-4 baris 2) harus > 0');
  let divisions: number | null = null;
  const rawDiv = input.divisions;
  if (rawDiv !== null && rawDiv !== undefined && `${rawDiv}`.trim() !== '') {
    if (Number.isInteger(rawDiv) && rawDiv >= 1) divisions = rawDiv;
    else defects.push('Jumlah pembagian datum line (M-4 baris 7) harus integer ≥ 1');
  }
  const cellLength = divisions !== null && length !== null ? length / divisions : null;

  // M-7 (area uniform) — Number of cells → Cell POC = 100/n. Defeknya
  // TERCATAT terpisah (areaCellDefect) supaya tidak menurunkan valid M-1/M-4.
  let areaCellCount: number | null = null;
  let areaCellPocPct: number | null = null;
  let areaCellDefect: string | null = null;
  const rawCells = input.areaCells;
  if (rawCells !== null && rawCells !== undefined) {
    if (Number.isInteger(rawCells) && rawCells >= 1) {
      areaCellCount = rawCells;
      areaCellPocPct = 100 / rawCells;
    } else {
      areaCellDefect = 'Number of cells (M-7 baris 2) harus integer ≥ 1';
    }
  }

  return {
    valid: defects.length === 0 && e !== null && width !== null,
    defects,
    eNm: e,
    widthNm: width,
    raNm: ra,
    fsa,
    nearest: match
      ? { fsa: match.row.fsa, letters: [...match.row.letters], widths: [...match.row.widths], index: match.index }
      : null,
    letter,
    letterAlternatives,
    cellWidthFactor: factor,
    cellWidthNm: cellWidth,
    mapSize,
    scaleLeft: '2 cm',
    scaleRightNm: e,
    lengthNm: length,
    divisions,
    cellLengthNm: cellLength,
    areaCellCount,
    areaCellPocPct,
    areaCellDefect,
  };
}
