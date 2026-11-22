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
  return {
    ztaReadback: readbacks.zta,
    ddReadback: readbacks.dd,
    eReadback: readbacks.e,
    zaSplitTotal,
    splitMismatch,
    lineLengthNm: lineLength,
  };
}
