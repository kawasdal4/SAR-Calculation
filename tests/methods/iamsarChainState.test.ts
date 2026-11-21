/**
 * W5 — Uji logika murni panel Ringkasan Rantai (iamsarChainState): baca
 * snapshot panel, ekstrak nilai kunci, konsistensi lintas-panel, gate
 * applicability per-kasus.
 */
import { describe, expect, test } from 'bun:test';
import {
  checkChainConsistency,
  evaluateChainGate,
  extractPatternValues,
  extractWs1Values,
  extractWs2Values,
  readPanelSnapshot,
  summarizePanel,
  type PanelPersistShape,
} from '../../src/lib/sar/iamsarChainState';

const mkStore = (items: Record<string, unknown>) => ({
  getItem: (key: string) => (key in items ? (items[key] as string) : null),
});

const persist = (inputsKey: string, result: unknown, at = 111): string =>
  JSON.stringify({ inputs: {}, snapshot: { inputsKey, result: JSON.stringify(result), at } } satisfies PanelPersistShape);

describe('W5 — readPanelSnapshot & ekstraksi nilai kunci', () => {
  test('snapshot valid terbaca; rusak/tanpa snapshot → null', () => {
    const store = mkStore({
      'a': persist('k1', { x: 1 }),
      'b': 'bukan json',
      'c': JSON.stringify({ inputs: {}, snapshot: null }),
    });
    expect(readPanelSnapshot(store, 'a')?.at).toBe(111);
    expect(readPanelSnapshot(store, 'b')).toBeNull();
    expect(readPanelSnapshot(store, 'c')).toBeNull();
    expect(readPanelSnapshot(store, 'z')).toBeNull();
  });

  test('WS 1: E & DD dari JSON snapshot; bentuk lain → null', () => {
    expect(extractWs1Values(JSON.stringify({ e: { E: 31.646 }, ddNm: 37.5 }))).toEqual({
      eNm: 31.646,
      ddNm: 37.5,
    });
    expect(extractWs1Values(JSON.stringify({ e: { E: -1 }, ddNm: 37.5 }))).toBeNull();
    expect(extractWs1Values('x')).toBeNull();
  });

  test('WS 2: W koreksi + So optimal opsional', () => {
    expect(extractWs2Values(JSON.stringify({ sweep: { wNm: 3.1 }, allocation: { soOptimalNm: 4.45 } }))).toEqual({
      wNm: 3.1,
      soOptimalNm: 4.45,
    });
    expect(extractWs2Values(JSON.stringify({ sweep: { wNm: 3.1 }, allocation: null }))?.soOptimalNm).toBeNull();
    expect(extractWs2Values(JSON.stringify({ sweep: {} }))).toBeNull();
  });

  test('Pola: kode + total NM', () => {
    expect(extractPatternValues(JSON.stringify({ code: 'PS', totalDistanceNm: 117 }))).toEqual({
      code: 'PS',
      totalDistanceNm: 117,
    });
    expect(extractPatternValues('{}')).toBeNull();
  });

  test('summarizePanel: none bila kosong; label bila ada', () => {
    const store = mkStore({ 'p': persist('k', { code: 'PS', totalDistanceNm: 117 }) });
    const none = summarizePanel(store, 'absen', () => null);
    expect(none.state).toBe('none');
    const ok = summarizePanel(store, 'p', (r) => {
      const v = extractPatternValues(r);
      return v ? `pola ${v.code}` : null;
    });
    expect(ok.state).toBe('snapshot');
    expect(ok.values).toBe('pola PS');
  });
});

describe('W5 — konsistensi lintas-panel (WS 1 → WS 2 → Pola)', () => {
  const ws1 = persist('k1', { e: { E: 31.646 }, ddNm: 37.5 });
  const ws2 = persist(JSON.stringify({ eTotalNm: '31.646', divergenceNm: '37.5' }), {
    sweep: { wNm: 3.1 },
    allocation: { soOptimalNm: 4.45 },
  });
  const patternMatch = persist(JSON.stringify({ trackSpacingNm: '4.45' }), { code: 'PS', totalDistanceNm: 117 });
  const patternOther = persist(JSON.stringify({ trackSpacingNm: '3' }), { code: 'PS', totalDistanceNm: 90 });

  test('WS 2 membawa E WS 1 → true; pola pakai So → true', () => {
    const c = checkChainConsistency(mkStore({ 'sar.iamsar.ws1.v1': ws1, 'sar.iamsar.ws2.v1': ws2, 'sar.iamsar.pattern.v1': patternMatch }));
    expect(c.ws2CarriesWs1).toBe(true);
    expect(c.patternMatchesSo).toBe(true);
  });

  test('pola dengan S lain → false; tanpa snapshot → null', () => {
    const c = checkChainConsistency(mkStore({ 'sar.iamsar.ws1.v1': ws1, 'sar.iamsar.ws2.v1': ws2, 'sar.iamsar.pattern.v1': patternOther }));
    expect(c.ws2CarriesWs1).toBe(true);
    expect(c.patternMatchesSo).toBe(false);
    const empty = checkChainConsistency(mkStore({}));
    expect(empty.ws2CarriesWs1).toBeNull();
    expect(empty.patternMatchesSo).toBeNull();
  });
});

describe('W5 — gate applicability per-kasus (6J di UI)', () => {
  test('laut vessel visual drifting → rantai boleh', () => {
    const g = evaluateChainGate({
      id: 'ui-marine',
      targetEnvironment: 'sea',
      platform: 'vessel',
      sensor: 'visual',
      movementPhase: 'drifting',
    });
    expect(g.allowed).toBe(true);
    expect(g.error).toBeNull();
    expect(g.verdict.marineDatumWorksheet).toBe('yes');
  });

  test('target darat → rantai marine ditolak dengan alasan', () => {
    const g = evaluateChainGate({
      id: 'ui-land',
      targetEnvironment: 'land',
      platform: 'vessel',
      sensor: 'visual',
      movementPhase: 'stationary-on-land',
    });
    expect(g.allowed).toBe(false);
    expect(g.error).not.toBeNull();
    expect(g.verdict.marineDatumWorksheet).toBe('no');
    expect(g.verdict.reasons.some((r) => r.includes('darat'))).toBe(true);
  });

  test('target udara in-flight → ditolak (pakai ADW)', () => {
    const g = evaluateChainGate({
      id: 'ui-air',
      targetEnvironment: 'airborne',
      platform: 'fixed-wing',
      sensor: 'visual',
      movementPhase: 'in-flight',
    });
    expect(g.allowed).toBe(false);
    expect(g.verdict.reasons.some((r) => r.includes('ADW'))).toBe(true);
  });
});
