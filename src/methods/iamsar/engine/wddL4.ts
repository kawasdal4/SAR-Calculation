/**
 * ENGINE Widely diverging datums (L-4) IAMSAR.
 *
 * Baris form (hlm 390) — readback dari worksheet hulu + keputusan operator:
 *  1. Zta (baca-balik L-1 baris 14);
 *  2. DD (baca-balik Datum G.3);
 *  3. E (baca-balik Datum H.2);
 *  4. keputusan operator (lingkaran a/b): a = dua titik datum terpisah,
 *     b = garis datum antara dua titik datum;
 *  5.a/5.b Za kiri/kanan (input); 5.c = 5.a + 5.b (engine; wajib = baris 1);
 *  6.a L = DD + (2 × E) — rumus tercetak pada form.
 *  6.b → Effort allocation worksheet (instruksi garis datum).
 *
 * VALIDASI (master prompt §22/§23/§24):
 *  - Worksheet ini hanya berlaku bila kondisi SR > 4 terpenuhi, yaitu
 *    DD > 4 × E (konsistensi dengan instruksi Manual) — bila tidak, planner
 *    diarahkan kembali ke Effort Allocation Worksheet.
 *  - Rentang alokasi: 0 ≤ Za(left) ≤ Zta dan 0 ≤ Za(right) ≤ Zta.
 *  - Keputusan jalur a/b TIDAK diambil otomatis oleh engine — hanya
 *    dilingkarkan sesuai pilihan operator.
 */
export interface IamsarWddInput {
  path: 'a' | 'b' | '';
  /** 5.a — Za kiri (NM²). */
  zaLeft: string;
  /** 5.b — Za kanan (NM²). */
  zaRight: string;
}

export interface IamsarWddResult {
  /** Readback dari worksheet hulu (null bila belum lengkap). */
  ztaReadback: number | null;
  ddReadback: number | null;
  eReadback: number | null;
  /** 5.c — total pemecahan (null bila keduanya kosong). */
  zaSplitTotal: number | null;
  /** true bila 5.c ≠ baris 1 (validasi tercetak "must equal value on line 1"). */
  splitMismatch: boolean;
  /** 6.a — panjang garis datum L = DD + 2E. */
  lineLengthNm: number | null;
  /** true bila readback DD & E tersedia dan DD ≤ 4 × E (kondisi SR > 4 TIDAK terpenuhi). */
  divergenceConditionUnmet: boolean;
  /** true bila DD > 4 × E (pemicu sah worksheet ini — SR > 4). */
  divergenceConditionMet: boolean;
  /** true bila ada alokasi di luar rentang 0 ≤ Za ≤ Zta (butuh Zta readback). */
  zaOutOfRange: boolean;
  /** Peringatan validasi (master prompt §37). */
  warnings: string[];
}

const num = (raw: string): number | null => {
  const v = parseFloat(raw.trim());
  return Number.isFinite(v) && v >= 0 ? v : null;
};

/** Engine L-4 — fungsi murni. */
export function computeIamsarWdd(
  input: IamsarWddInput,
  readbacks: { zta: number | null; dd: number | null; e: number | null },
): IamsarWddResult {
  const zaLeft = num(input.zaLeft);
  const zaRight = num(input.zaRight);
  const zaSplitTotal =
    zaLeft !== null || zaRight !== null ? (zaLeft ?? 0) + (zaRight ?? 0) : null;
  const splitMismatch =
    zaSplitTotal !== null && readbacks.zta !== null &&
    Math.abs(zaSplitTotal - readbacks.zta) > 1e-9;
  const lineLength =
    readbacks.dd !== null && readbacks.e !== null ? readbacks.dd + 2 * readbacks.e : null;
  const divergenceConditionMet =
    readbacks.dd !== null && readbacks.e !== null && readbacks.dd > 4 * readbacks.e;
  const divergenceConditionUnmet =
    readbacks.dd !== null && readbacks.e !== null && !divergenceConditionMet;
  const zaOutOfRange =
    readbacks.zta !== null &&
    ((zaLeft !== null && (zaLeft < 0 || zaLeft > readbacks.zta)) ||
      (zaRight !== null && (zaRight < 0 || zaRight > readbacks.zta)));

  const warnings: string[] = [];
  if (divergenceConditionUnmet) {
    warnings.push(
      `Kondisi widely diverging datums TIDAK terpenuhi (DD ${readbacks.dd?.toFixed(2)} NM ≤ 4 × E ${readbacks.e?.toFixed(2)} NM) — lanjutkan ke Effort Allocation Worksheet sesuai instruksi Manual.`,
    );
  }
  if (zaOutOfRange) {
    warnings.push('Alokasi Za di luar rentang 0 ≤ Za ≤ Zta — periksa kembali pembagian usaha pencarian.');
  }
  if (splitMismatch) {
    warnings.push('5.c (Za kiri + Za kanan) harus sama dengan baris 1 (Zta) — nilai saat ini tidak sama.');
  }
  if (input.path === 'a' && readbacks.zta !== null && zaSplitTotal === null) {
    warnings.push('Jalur a (dua titik datum terpisah) dipilih — isi 5.a/5.b: Za(left) + Za(right) = Zta; Effort Allocation dibuat untuk masing-masing datum.');
  }
  if (input.path === 'b') {
    warnings.push('Jalur b (line datum) dipilih — gunakan SATU Effort Allocation dengan Za = Zta penuh dan Length of datum line L = DD + (2 × E).');
  }

  return {
    ztaReadback: readbacks.zta,
    ddReadback: readbacks.dd,
    eReadback: readbacks.e,
    zaSplitTotal,
    splitMismatch,
    lineLengthNm: lineLength,
    divergenceConditionUnmet,
    divergenceConditionMet,
    zaOutOfRange,
    warnings,
  };
}
