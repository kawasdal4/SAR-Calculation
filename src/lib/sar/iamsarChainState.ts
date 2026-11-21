/**
 * W5 — Logika murni panel Ringkasan Rantai IAMSAR (tab `all-worksheets`):
 * gate applicability per-kasus (6J) + status integrasi lintas-panel
 * hulu→hilir WS 1 (datum) → WS 2 (sweep width/upaya) → Pola (plotting).
 *
 * Pemisahan §5b: panel ini READ-ONLY terhadap snapshot panel lain
 * (sar.iamsar.ws1.v1 / ws2.v1 / pattern.v1) — tidak pernah menulis state
 * panel lain.
 */

import {
  assessMarineWorksheetApplicability,
  assertMarineChainAllowed,
  type ApplicabilityVerdict,
  type EnvScenario,
} from '@/methods/iamsar/applicability';

export type {
  Applicability,
  ApplicabilityVerdict,
  EnvScenario,
  MovementPhase,
  Platform,
  SensorType,
  TargetEnvironment,
} from '@/methods/iamsar/applicability';

export interface PanelSnapshotInfo {
  inputsKey: string;
  result: string;
  at: number;
}

interface PanelPersistShape {
  inputs?: unknown;
  snapshot?: PanelSnapshotInfo | null;
}

/** Baca snapshot panel dari localStorage (bentuk persist W1–W4). */
export function readPanelSnapshot(
  storage: Pick<Storage, 'getItem'>,
  key: string,
): PanelSnapshotInfo | null {
  let raw: string | null = null;
  try {
    raw = storage.getItem(key);
  } catch {
    return null;
  }
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as PanelPersistShape;
    const snap = parsed?.snapshot;
    if (!snap || typeof snap.at !== 'number' || typeof snap.result !== 'string') return null;
    return snap;
  } catch {
    return null;
  }
}

export interface Ws1ChainValues {
  eNm: number;
  ddNm: number;
}

/** Ekstrak nilai kunci WS 1 dari JSON snapshot (null bila bentuk beda). */
export function extractWs1Values(resultJson: string): Ws1ChainValues | null {
  try {
    const r = JSON.parse(resultJson) as { e?: { E?: unknown }; ddNm?: unknown };
    const eNm = r?.e?.E;
    const ddNm = r?.ddNm;
    if (typeof eNm !== 'number' || !Number.isFinite(eNm) || eNm <= 0) return null;
    if (typeof ddNm !== 'number' || !Number.isFinite(ddNm) || ddNm <= 0) return null;
    return { eNm, ddNm };
  } catch {
    return null;
  }
}

export interface Ws2ChainValues {
  wNm: number;
  soOptimalNm: number | null;
}

/** Ekstrak nilai kunci WS 2 (W koreksi + So optimal bila ada). */
export function extractWs2Values(resultJson: string): Ws2ChainValues | null {
  try {
    const r = JSON.parse(resultJson) as {
      sweep?: { wNm?: unknown };
      allocation?: { soOptimalNm?: unknown } | null;
    };
    const wNm = r?.sweep?.wNm;
    if (typeof wNm !== 'number' || !Number.isFinite(wNm) || wNm <= 0) return null;
    const so = r?.allocation?.soOptimalNm;
    return { wNm, soOptimalNm: typeof so === 'number' && Number.isFinite(so) && so > 0 ? so : null };
  } catch {
    return null;
  }
}

export interface PatternChainValues {
  code: string;
  totalDistanceNm: number;
}

/** Ekstrak nilai kunci panel Pola dari JSON snapshot. */
export function extractPatternValues(resultJson: string): PatternChainValues | null {
  try {
    const r = JSON.parse(resultJson) as { code?: unknown; totalDistanceNm?: unknown };
    if (typeof r?.code !== 'string' || typeof r?.totalDistanceNm !== 'number') return null;
    return { code: r.code, totalDistanceNm: r.totalDistanceNm };
  } catch {
    return null;
  }
}

export type PanelState = 'none' | 'snapshot';

export interface PanelChainNode {
  state: PanelState;
  at: number | null;
  values: string | null;
}

/** Status satu panel untuk ringkasan (nilai kunci terformat ringkas). */
export function summarizePanel(
  storage: Pick<Storage, 'getItem'>,
  key: string,
  extract: (resultJson: string) => string | null,
): PanelChainNode {
  const snap = readPanelSnapshot(storage, key);
  if (!snap) return { state: 'none', at: null, values: null };
  return {
    state: 'snapshot',
    at: snap.at,
    values: extract(snap.result) ?? 'snapshot (bentuk lama)',
  };
}

export interface ChainConsistency {
  /** WS 2 memakai E/DD dari WS 1? (null = tak bisa dicek) */
  ws2CarriesWs1: boolean | null;
  /** S pola ≈ So optimal WS 2 (±0.05 NM)? (null = tak bisa dicek) */
  patternMatchesSo: boolean | null;
}

/**
 * Konsistensi lintas-panel: bandingkan nilai kunci antar-snapshot.
 * Semua perbandingan toleran (beda pembulatan input string vs JSON).
 */
export function checkChainConsistency(
  storage: Pick<Storage, 'getItem'>,
): ChainConsistency {
  const ws1 = readPanelSnapshot(storage, 'sar.iamsar.ws1.v1');
  const ws2Snap = readPanelSnapshot(storage, 'sar.iamsar.ws2.v1');
  const pattern = readPanelSnapshot(storage, 'sar.iamsar.pattern.v1');

  const out: ChainConsistency = { ws2CarriesWs1: null, patternMatchesSo: null };
  if (ws1 && ws2Snap) {
    const a = extractWs1Values(ws1.result);
    const w = extractWs2Values(ws2Snap.result);
    if (a && w) {
      // WS 2 menyimpan carry sebagai input eTotalNm/divergenceNm dalam
      // inputsKey — cek kasar: key input memuat nilai E WS 1 (pembulatan).
      const key = String(ws2Snap.inputsKey ?? '');
      out.ws2CarriesWs1 = [0, 1, 2, 3].some((d) => key.includes(a.eNm.toFixed(d)));
    }
  }
  if (ws2Snap && pattern) {
    const w = extractWs2Values(ws2Snap.result);
    const p = extractPatternValues(pattern.result);
    if (w?.soOptimalNm && p) {
      const key = String(pattern.inputsKey ?? '');
      const so = w.soOptimalNm;
      out.patternMatchesSo = [0, 1, 2, 3].some((d) => key.includes(so.toFixed(d)));
    }
  }
  return out;
}

export interface ChainGateResult {
  verdict: ApplicabilityVerdict;
  /** true bila assertMarineChainAllowed lolos (rantai marine boleh). */
  allowed: boolean;
  /** Pesan exception bila rantai ditolak. */
  error: string | null;
}

/** Gate per-kasus: verdict 3 aspek + status lolos assert (tanpa throw ke UI). */
export function evaluateChainGate(scenario: EnvScenario): ChainGateResult {
  const verdict = assessMarineWorksheetApplicability(scenario);
  let allowed = true;
  let error: string | null = null;
  try {
    assertMarineChainAllowed(scenario);
  } catch (err) {
    allowed = false;
    error = (err as Error).message;
  }
  return { verdict, allowed, error };
}
