/**
 * ADAPTER STATE AusSAR → SNAPSHOT OVERLAY — Worksheet 8 kapal laut (K-9),
 * satu lembar per SRU (sheet.data = Worksheet8InitialState mirror).
 * Fungsi lib yang sama (computeW8Row, readFigureI12), format PERSIS UI
 * klasik Worksheet8.tsx (termasuk pembulatan khusus opsi B/C/D).
 */
import { computeW8Row, readFigureI12, type SearchNumber, type W8Target } from '@/lib/sar/wscPodTables';
import type { Worksheet8InitialState } from '@/components/sar/worksheets/Worksheet8';

export interface Ws8FormInput {
  sheet: Worksheet8InitialState | undefined;
  ws1Ao: number;
  /** Angin ASW (fallback header klasik: aswSpeed ?? datumData.aswSpeed). */
  aswSpeedKts: number;
}

function fmtS(v: number): string {
  return v.toFixed(2).replace(/0+$/, '').replace(/\.$/, '');
}

export function buildWs8Snapshot(input: Ws8FormInput): Record<string, string> {
  const sheet = input.sheet ?? {};
  // Search object default dari soal kasus Diklat XL 2026: life raft 6 orang —
  // selaras default Worksheet8.tsx (nilai sheet/AI tetap menimpa).
  const searchObject = (sheet.searchObject ?? 'raft6') as W8Target | '';
  const visibilityKm = sheet.visibilityKm ?? '';
  // Fatigue default "No" (lingkaran worksheet asli + Ff = 1.0) — editable.
  const isFatigue = sheet.isFatigue ?? 'No';
  const searchNumber = (sheet.searchNumber ?? 1) as SearchNumber | 0;
  const vesselSpeedKts = sheet.vesselSpeedKts ?? 0;
  const eyeHeight = sheet.eyeHeight ?? '';
  const hoursAvailable = sheet.hoursAvailable ?? 0;
  const windKts = input.aswSpeedKts;

  const heights = ['8', '14', 'MERSHIP'] as const;
  const w8Rows = heights.map((eye) =>
    computeW8Row({
      target: searchObject,
      eyeHeight: eye,
      visibilityKm,
      windKts,
      caseWindKts: sheet.caseWindSpeed,
      caseWaveHeightM: sheet.caseWaveHeightM,
      fatigue: isFatigue,
      searchNumber,
      vesselSpeedKts,
      areaAoNm2: input.ws1Ao,
      overrides: { fw: sheet.fwOverride, Wu: sheet.wuOverrides?.[eye] },
    }),
  );
  const ready = w8Rows[0].ready;

  const selIdx = heights.indexOf(eyeHeight as typeof heights[number]);
  const selW = selIdx >= 0 ? w8Rows[selIdx].W : 0;
  const selS = selIdx >= 0 ? w8Rows[selIdx].S : 0;
  const selC = selIdx >= 0 ? w8Rows[selIdx].C : 0;
  const selP = selIdx >= 0 ? w8Rows[selIdx].POD : 0;
  const searchAreaA = input.ws1Ao;

  // Opsi A–D — replika exact Worksheet8.tsx (Math.round untuk B/D, Number(toFixed(2)) untuk C).
  const optA = { a: searchAreaA, s: selS, c: selC, p: selP };
  const optB = { a: Math.round(hoursAvailable * vesselSpeedKts * selS), s: selS, c: selC, p: selP };
  const optC_S = vesselSpeedKts > 0 && hoursAvailable > 0 ? Number((searchAreaA / (vesselSpeedKts * hoursAvailable)).toFixed(2)) : 0;
  const optC_C = optC_S > 0 ? Number((selW / optC_S).toFixed(2)) : 0;
  const optC_P = ready ? readFigureI12(optC_C, searchNumber || 1) : 0;
  const optD_variations = [
    { sMod: selS * 0.8 }, { sMod: selS * 1.0 }, { sMod: selS * 1.2 }, { sMod: selS * 1.5 },
  ].map((item) => {
    const s = Number(item.sMod.toFixed(1));
    const a = Math.round(hoursAvailable * vesselSpeedKts * s);
    const c = s > 0 ? Number((selW / s).toFixed(2)) : 0;
    const p = ready ? readFigureI12(c, searchNumber || 1) : 0;
    return { a, s, c, p };
  });

  const out: Record<string, string> = {};
  heights.forEach((eye, i) => {
    const r = w8Rows[i];
    out[`wu${eye}`] = r.Wu.toFixed(1);
    out[`fw${eye}`] = r.fw.toFixed(2);
    out[`ff${eye}`] = r.ff.toFixed(2);
    out[`w${eye}`] = r.W.toFixed(2);
    out[`s${eye}`] = fmtS(r.S);
    out[`c${eye}`] = r.C.toFixed(2);
    out[`pod${eye}`] = r.POD.toFixed(2);
    out[`a${eye}`] = String(searchAreaA);
    out[`t${eye}`] = r.T.toFixed(1);
  });

  const optRow = (prefix: string, o: { a: number; s: number; c: number; p: number }) => {
    out[`${prefix}.a`] = String(o.a);
    out[`${prefix}.s`] = o.s.toFixed(1);
    out[`${prefix}.c`] = o.c.toFixed(2);
    out[`${prefix}.p`] = String(o.p);
  };
  optRow('optA', optA);
  optRow('optB', optB);
  optRow('optC', { a: searchAreaA, s: optC_S, c: optC_C, p: optC_P });
  optD_variations.forEach((o, i) => optRow(`optD${i + 1}`, o));
  return out;
}
