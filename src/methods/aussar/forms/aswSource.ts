/**
 * ADAPTER STATE AusSAR → SNAPSHOT OVERLAY — ASW worksheet (K-19).
 * Replika exact: computeASW (fungsi lib yang sama dengan memo `asw` di
 * page.tsx) untuk baris kontribusi/D/E/F/A.2; waktu observasi dari mirror
 * aswState.observations (hasil generateAswObservationTimes di worksheet).
 * Set() hanya lewat handleAswMirror (setAswState) — jalur yang sama dengan
 * UI klasik ASWWorksheet.
 */
import { computeASW } from '@/lib/sar/sarCalculations';
import type { ASWInitialState, ASWObservation } from '@/components/sar/ASWWorksheet';

/** Bentuk mirror handleAswMirror di page.tsx (observasi & aswErr wajib). */
export type AswMirrorState = {
  observations: ASWObservation[];
  aswErr: number;
  distressTime?: string;
  datumTime?: string;
  obsIntervalMode?: '6h' | '3h';
  caseTitle?: string;
};

export interface AswFormInput {
  /** Mirror aswState (handleAswMirror). */
  state: ASWInitialState | null | undefined;
  /** Memo `asw` halaman (canonical untuk rantai datum). */
  asw: { aswDirFrom: number; aswSpeed: number; aswErr: number; aswdve: number; totalHours: number };
}

export function buildAswSnapshot(input: AswFormInput): Record<string, string> {
  const state = input.state ?? {};
  const observations = state.observations ?? [];
  const summary = computeASW(observations);
  const out: Record<string, string> = {};

  observations.forEach((obs, i) => {
    const r = i + 1;
    if (r > 8) return;
    out[`r${r}-time`] = obs.timeObs ?? '';
    out[`r${r}-intFrom`] = obs.timeStart ?? '';
    out[`r${r}-intTo`] = obs.timeEnd ?? '';
    out[`r${r}-hours`] = obs.hours > 0 ? obs.hours.toFixed(1) : '';
    out[`r${r}-dir`] = obs.windDirFrom > 0 ? String(Math.round(obs.windDirFrom)) : '';
    out[`r${r}-spd`] = obs.windSpeed > 0 ? String(obs.windSpeed) : '';
    const row = summary.rows[i];
    out[`r${r}-contrib`] = row && row.contribution.mag > 0 ? row.contribution.mag.toFixed(1) : '';
  });

  out['A.1-D'] = summary.totalHours > 0 ? summary.totalHours.toFixed(1) : '';
  out['A.1-E'] = summary.totalHours > 0 ? String(Math.round(summary.totalWindVector.dir)) : '';
  out['A.1-F'] = summary.totalHours > 0 ? summary.totalWindVector.mag.toFixed(1) : '';
  out['A.2-dir'] = summary.totalHours > 0 ? String(Math.round(input.asw.aswDirFrom)) : '';
  out['A.2-spd'] = summary.totalHours > 0 ? input.asw.aswSpeed.toFixed(2) : '';
  out['B.1'] = input.asw.aswErr > 0 ? String(input.asw.aswErr) : '';
  out['B.2'] = input.asw.aswErr > 0 ? input.asw.aswdve.toFixed(2) : '';
  out.caseTitle = state.caseTitle ?? '';
  return out;
}

export interface AswFormActions {
  state: AswMirrorState | null | undefined;
  /** handleAswMirror di page.tsx (setAswState) — jalur tulis tunggal. */
  onStateChange: (next: AswMirrorState) => void;
}

export function aswFormActions(a: AswFormActions): (fieldId: string, value: string) => void {
  return (fieldId, value) => {
    const base: AswMirrorState = a.state ?? { observations: [], aswErr: 0 };
    const rowMatch = fieldId.match(/^r(\d)-(dir|spd)$/);
    if (rowMatch) {
      const idx = Number(rowMatch[1]) - 1;
      const obs = [...(base.observations ?? [])];
      while (obs.length <= idx) {
        obs.push({ timeObs: '', timeStart: '', timeEnd: '', hours: 0, windDirFrom: 0, windSpeed: 0 });
      }
      const num = Number(value);
      if (!Number.isFinite(num)) return;
      if (rowMatch[2] === 'dir') obs[idx] = { ...obs[idx], windDirFrom: num };
      else obs[idx] = { ...obs[idx], windSpeed: num };
      a.onStateChange({ ...base, observations: obs });
      return;
    }
    if (fieldId === 'B.1') {
      const num = Number(value);
      a.onStateChange({ ...base, aswErr: Number.isFinite(num) && num >= 0 ? num : base.aswErr ?? 0 });
      return;
    }
    if (fieldId === 'caseTitle') {
      a.onStateChange({ ...base, caseTitle: value });
      return;
    }
  };
}
