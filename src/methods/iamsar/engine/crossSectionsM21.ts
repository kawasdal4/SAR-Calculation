/**
 * REGISTRY PROBABILITY CROSS-SECTIONS UNTUK LINE DATUM (App. M-21, Figure
 * M-13, hlm fisik 439, Vol II 2022) — BATCH 6.
 *
 * Sumber: Figure M-13 — sepuluh cross-section A–J (3..12 sel melewati
 * datum line), nilai % TER CETAK di dalam kotak sel (VERIFIED print,
 * PyMuPDF word boxes scripts/batch6_calib.py). Validasi silang: cross-
 * section C = [1.7, 22.3, 52.0, 22.3, 1.7] PERSIS Figure M-1 (hlm 424,
 * contoh line datum). Nilai teratas F (0.4%) TIDAK terekstrak dari lapisan
 * teks — diverifikasi VISUAL dari render crop halaman asli (2026-11-22).
 *
 * Pemakaian (instruksi M-5 langkah 9c-e): rectangle 3.0×E di kedua sisi
 * datum line dibagi SEJUMLAH strip cross-section huruf terpilih (baris 5
 * worksheet M-4); POC tiap strip dari Figure M-13; lalu POC strip ÷
 * jumlah divisions (baris 7) = POC tiap sel peta garis. Semua section
 * simetris (palindrome) — tercetak Σ 99.9–100.1% (pembulatan cetak,
 * TERCATAT, tanpa penormalan — pola kejujuran Batch 4/5).
 *
 * Bentuk data kompatibel IamsarProbMapGridLike (engine Batch 5): peta
 * garis = sel baris-major r (divisions) × c (strip), pct = strip/divisions.
 */

export interface IamsarCrossSection {
  /** Huruf desig cross-section (A–J, sama dengan peta titik M-11..M-20). */
  letter: string;
  /** Jumlah strip melewati datum line (= lebar peta standar, sel). */
  size: number;
  /** POC per strip TER CETAK (%), urutan kiri → kanan datum line. */
  pct: number[];
  /** Σ tercetak (pembulatan cetak — TERCATAT). */
  printedTotalPct: number;
  /** Halaman fisik Vol II (M-21). */
  page: number;
}

/** Figure M-13 verbatim (hlm 439) — A..J. */
export const IAMSAR_CROSS_SECTIONS_M21: readonly IamsarCrossSection[] = [
  { letter: 'A', size: 3, pct: [11.9, 76.1, 11.9], printedTotalPct: 99.9, page: 439 },
  { letter: 'B', size: 4, pct: [3.9, 46.1, 46.1, 3.9], printedTotalPct: 100.0, page: 439 },
  { letter: 'C', size: 5, pct: [1.7, 22.3, 52.0, 22.3, 1.7], printedTotalPct: 100.0, page: 439 },
  { letter: 'D', size: 6, pct: [0.9, 11.0, 38.1, 38.1, 11.0, 0.9], printedTotalPct: 100.0, page: 439 },
  {
    letter: 'E', size: 7,
    pct: [0.6, 5.9, 24.2, 38.6, 24.2, 5.9, 0.6],
    printedTotalPct: 100.0, page: 439,
  },
  {
    letter: 'F', size: 8,
    // Nilai teratas 0.4% diverifikasi visual (tidak ada di lapisan teks).
    pct: [0.4, 3.5, 15.0, 31.1, 31.1, 15.0, 3.5, 0.4],
    printedTotalPct: 100.0, page: 439,
  },
  {
    letter: 'G', size: 9,
    pct: [0.3, 2.2, 9.5, 22.8, 30.5, 22.8, 9.5, 2.2, 0.3],
    printedTotalPct: 100.1, page: 439,
  },
  {
    letter: 'H', size: 10,
    pct: [0.2, 1.5, 6.2, 16.1, 26.0, 26.0, 16.1, 6.2, 1.5, 0.2],
    printedTotalPct: 99.9, page: 439,
  },
  {
    letter: 'I', size: 11,
    pct: [0.2, 1.0, 4.2, 11.4, 20.6, 25.2, 20.6, 11.4, 4.2, 1.0, 0.2],
    printedTotalPct: 100.0, page: 439,
  },
  {
    letter: 'J', size: 12,
    pct: [0.1, 0.8, 2.9, 8.1, 15.9, 22.2, 22.2, 15.9, 8.1, 2.9, 0.8, 0.1],
    printedTotalPct: 99.9, page: 439,
  },
];

/** Cross-section untuk satu huruf (null = bukan A–J). */
export function iamsarCrossSection(letter: string): IamsarCrossSection | null {
  return IAMSAR_CROSS_SECTIONS_M21.find((s) => s.letter === letter) ?? null;
}

/** Sel peta garis (kompatibel engine peta Batch 5) — baris-major. */
export interface IamsarLineMapCell {
  /** Baris pembagian sepanjang datum line (0 = pertama). */
  r: number;
  /** Kolom strip melewati datum line (0 = kiri). */
  c: number;
  /** POC sel (%) = pct strip ÷ divisions — presisi penuh, tanpa pembulatan. */
  pct: number;
}

export interface IamsarLineDatumMap {
  letter: string;
  /** Jumlah strip (= size cross-section). */
  strips: number;
  /** Jumlah pembagian sepanjang datum line. */
  divisions: number;
  /** POC strip tercetak (%). */
  stripPct: number[];
  /** Σ strip tercetak (%). */
  printedTotalPct: number;
  /** Sel baris-major strips × divisions. */
  cells: IamsarLineMapCell[];
  /** Defek (huruf tak dikenal / divisions invalid). */
  defects: string[];
}

/**
 * Peta awal line datum (instruksi M-5 langkah 9d-e): POC tiap sel strip c,
 * baris r = pct strip c ÷ divisions. Null bila huruf/divisions invalid.
 */
export function buildLineDatumMap(letter: string, divisions: number): IamsarLineDatumMap | null {
  const section = iamsarCrossSection(letter);
  const defects: string[] = [];
  if (!section) {
    defects.push(`Cross-section "${letter}" tidak ada di Figure M-13 (A–J)`);
    return null;
  }
  if (!Number.isInteger(divisions) || divisions < 1) {
    defects.push('Jumlah pembagian datum line harus integer ≥ 1');
    return null;
  }
  const cells: IamsarLineMapCell[] = [];
  for (let r = 0; r < divisions; r++) {
    for (let c = 0; c < section.size; c++) {
      cells.push({ r, c, pct: section.pct[c] / divisions });
    }
  }
  return {
    letter,
    strips: section.size,
    divisions,
    stripPct: [...section.pct],
    printedTotalPct: section.printedTotalPct,
    cells,
    defects,
  };
}
