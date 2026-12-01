/**
 * ADAPTER STATE AusSAR → SNAPSHOT OVERLAY — Worksheet 2 Maritime (K-3),
 * satu lembar per SRU (sheet.data = Worksheet2InitialState mirror).
 *
 * Nilai dihitung dengan FUNGSI LIB YANG SAMA (computeW2Row, readFigureI12)
 * dari input mirror yang sama dan diformat PERSIS seperti UI klasik
 * Worksheet2.tsx (toFixed identik) — tanpa rumus baru, tanpa store baru.
 * Header ber-dotted → tidak di-override (unbound di registry).
 */
import { computeW2Row, readFigureI12, type SearchNumber, type W2Target } from '@/lib/sar/wscPodTables';
import type { Worksheet2InitialState } from '@/components/sar/worksheets/Worksheet2';

export interface Ws2FormInput {
  /** sheet.data (mirror handleWS2SheetData) — undefined = lembar kosong. */
  sheet: Worksheet2InitialState | undefined;
  /** ws1Ao (Ao kanonik dari WS1). */
  ws1Ao: number;
  /** Angin ASW (memo asw.aswSpeed). */
  aswSpeedKts: number;
  aswDirFrom: number;
}

/** Format S UI klasik: 2 desimal, nol tertinggal & titik akhir dibuang. */
function fmtS(v: number): string {
  return v.toFixed(2).replace(/0+$/, '').replace(/\.$/, '');
}

export function buildWs2Snapshot(input: Ws2FormInput): Record<string, string> {
  const sheet = input.sheet ?? {};
  const searchPlatform = sheet.searchPlatform ?? '';
  const searchTas = sheet.searchTas ?? 0;
  const searchObject = (sheet.searchObject ?? '') as W2Target | '';
  const visibilityIndex = sheet.visibilityIndex ?? -1;
  // Fatigue default "No" (lingkaran di worksheet asli + Ff = 1.0) — editable.
  const isFatigue = sheet.isFatigue ?? 'No';
  const piwFlotationKnown = sheet.piwFlotationKnown ?? false;
  const searchNumber = (sheet.searchNumber ?? 1) as SearchNumber | 0;
  const selectedHeight = sheet.selectedHeight ?? 0;
  const hoursAvailable = sheet.hoursAvailable ?? 0;
  const windKts = input.aswSpeedKts;

  const heights: readonly number[] = [500, 1000, 1500, 2000];
  const w2Rows = heights.map((height) =>
    computeW2Row({
      platform: searchPlatform,
      target: searchObject,
      heightFt: height as 500 | 1000 | 1500 | 2000,
      visibilityIndex,
      windKts,
      caseWindKts: sheet.caseWindSpeed,
      caseWaveHeightM: sheet.caseWaveHeightM,
      tasKts: searchTas,
      fatigue: isFatigue,
      searchNumber,
      piwFlotationKnown,
      areaAoNm2: input.ws1Ao,
      overrides: { fw: sheet.fwOverride, fs: sheet.fsOverride, Wu: sheet.wuOverrides?.[String(height)] },
    }),
  );

  const selIdx = heights.indexOf(selectedHeight ?? 0);
  const selW = selIdx >= 0 ? w2Rows[selIdx].W : 0;
  const selS = selIdx >= 0 ? w2Rows[selIdx].S : 0;
  const selC = selIdx >= 0 ? w2Rows[selIdx].C : 0;
  const selP = selIdx >= 0 ? w2Rows[selIdx].POD : 0;
  const factorsReady = w2Rows[0].ready;
  const searchAreaAo = input.ws1Ao;

  // Opsi A–D — replika exact Worksheet2.tsx.
  const optA = { a: searchAreaAo, s: selS, c: selC, p: selP };
  const optB = { a: hoursAvailable * searchTas * selS, s: selS, c: selC, p: selP };
  const optC_S = searchTas > 0 && hoursAvailable > 0 ? searchAreaAo / (searchTas * hoursAvailable) : 0;
  const optC_C = optC_S > 0 ? selW / optC_S : 0;
  const optC_P = factorsReady ? readFigureI12(optC_C, searchNumber || 1) : 0;
  const optD_variations = [
    { sMod: selS * 0.8 }, { sMod: selS * 1.0 }, { sMod: selS * 1.2 }, { sMod: selS * 1.5 },
  ].map((item) => {
    const s = Number(item.sMod.toFixed(1));
    const a = hoursAvailable * searchTas * s;
    const c = s > 0 ? selW / s : 0;
    const p = factorsReady ? readFigureI12(c, searchNumber || 1) : 0;
    return { a, s, c, p };
  });

  const out: Record<string, string> = {};
  heights.forEach((height, i) => {
    const r = w2Rows[i];
    const h = String(height);
    out[`wu${h}`] = r.Wu.toFixed(1);
    out[`fw${h}`] = r.fw.toFixed(2);
    out[`fs${h}`] = r.fs.toFixed(2);
    out[`ff${h}`] = r.ff.toFixed(2);
    out[`w${h}`] = r.W.toFixed(2);
    out[`s${h}`] = fmtS(r.S);
    out[`c${h}`] = r.C.toFixed(2);
    out[`pod${h}`] = r.POD.toFixed(2);
    out[`a${h}`] = String(searchAreaAo);
    out[`t${h}`] = r.T.toFixed(1);
  });

  const optRow = (prefix: string, o: { a: number; s: number; c: number; p: number }) => {
    out[`${prefix}.a`] = String(o.a);
    out[`${prefix}.s`] = o.s.toFixed(1);
    out[`${prefix}.c`] = o.c.toFixed(2);
    out[`${prefix}.p`] = String(o.p);
  };
  optRow('optA', optA);
  optRow('optB', optB);
  optRow('optC', { a: searchAreaAo, s: optC_S, c: optC_C, p: optC_P });
  optD_variations.forEach((o, i) => optRow(`optD${i + 1}`, o));
  // Lingkaran keputusan fatigue (opsi tercetak "Yes or No")
  out.fatigue = isFatigue || '';
  return out;
}
