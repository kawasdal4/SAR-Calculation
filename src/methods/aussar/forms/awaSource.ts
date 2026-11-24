/**
 * ADAPTER STATE AusSAR → SNAPSHOT OVERLAY — AWA worksheet (K-10).
 * Replika exact: computeAWA (fungsi lib yang sama dengan memo awaComputed)
 * + format toLocaleString('id-ID') PERSIS UI klasik AWAWorksheet.tsx.
 * Set() hanya lewat setAwaObservations (mirror halaman) — jalur yang sama
 * dengan update() UI klasik.
 */
import { computeAWA, type AWAObservation } from '@/lib/sar/sarCalculations';

export interface AwaFormInput {
  /** Mirror awaObservations (setAwaObservations). */
  observations: AWAObservation[] | null | undefined;
  /** Ketinggian bail-out (mirror awaContext.distressAltFt). */
  distressAltFt: number;
  /** Memo `awa` halaman (canonical — sumber ADW). */
  awa: { awaDirFrom: number; awaSpeed: number; vectorSumKts: number; totalAltLossKft: number; isValid: boolean };
}

const kftFmt = (v: number): string => v.toLocaleString('id-ID', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const twoFmt = (v: number): string => v.toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function buildAwaSnapshot(input: AwaFormInput): Record<string, string> {
  const observations = input.observations ?? [];
  const summary = computeAWA(observations, input.distressAltFt);
  const out: Record<string, string> = {};

  observations.forEach((obs, i) => {
    const r = i + 1;
    if (r > 8) return;
    const row = summary.rows.find((row) => row.inputIndex === i);
    const alt = Number.isFinite(obs.altitudeFt) ? obs.altitudeFt : undefined;
    out[`r${r}-altObs`] = obs.altObs ?? (alt !== undefined ? (alt === 0 ? 'Surface' : String(alt)) : '');
    if (row && row.intervalLowFt !== null && row.intervalHighFt !== null) {
      out[`r${r}-interval`] = `${(row.intervalLowFt / 1000).toLocaleString('id-ID', { maximumFractionDigits: 2 })} – ${(row.intervalHighFt / 1000).toLocaleString('id-ID', { maximumFractionDigits: 2 })}`;
    } else {
      out[`r${r}-interval`] = '';
    }
    out[`r${r}-kft`] = row && summary.rows.length > 0 ? kftFmt(row.altitudeKft) : '';
    out[`r${r}-dir`] = Number.isFinite(obs.windDirFrom) && obs.windDirFrom !== 0 ? String(Math.round(obs.windDirFrom)).padStart(3, '0') : '';
    out[`r${r}-spd`] = Number.isFinite(obs.windSpeed) && obs.windSpeed !== 0 ? String(obs.windSpeed) : '';
    out[`r${r}-contrib`] = row && summary.rows.length > 0 && row.contributionKts > 0 ? kftFmt(row.contributionKts) : '';
  });

  const valid = input.awa.isValid && summary.rows.length > 0;
  out['A.1-D'] = valid ? kftFmt(input.awa.totalAltLossKft) : '';
  out['A.1-E'] = valid && input.awa.vectorSumKts > 0 ? input.awa.awaDirFrom.toFixed(1) : '';
  out['A.1-F'] = valid ? twoFmt(input.awa.vectorSumKts) : '';
  out['A.2-dir'] = valid && input.awa.vectorSumKts > 0 ? input.awa.awaDirFrom.toFixed(1) : '';
  out['A.2-spd'] = valid ? twoFmt(input.awa.awaSpeed) : '';
  return out;
}

export interface AwaFormActions {
  observations: AWAObservation[] | null | undefined;
  /** setAwaObservations di page.tsx — jalur tulis tunggal (sama dengan update() klasik). */
  onObservationsChange: (next: AWAObservation[]) => void;
}

type AwaObsField = 'altObs' | 'windDirFrom' | 'windSpeed';

export function awaFormActions(a: AwaFormActions): (fieldId: string, value: string) => void {
  return (fieldId, value) => {
    const m = fieldId.match(/^r(\d)-(altObs|dir|spd)$/);
    if (!m) return;
    const idx = Number(m[1]) - 1;
    const obs = [...(a.observations ?? [])];
    while (obs.length <= idx) {
      obs.push({ windDirFrom: 0, windSpeed: 0 });
    }
    const field: AwaObsField = m[2] === 'altObs' ? 'altObs' : m[2] === 'dir' ? 'windDirFrom' : 'windSpeed';
    if (field === 'altObs') {
      obs[idx] = { ...obs[idx], altObs: value };
      a.onObservationsChange(obs);
      return;
    }
    const num = Number(value);
    if (!Number.isFinite(num)) return;
    obs[idx] = { ...obs[idx], [field]: num };
    a.onObservationsChange(obs);
  };
}
