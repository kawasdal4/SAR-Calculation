/**
 * ADAPTER STATE AusSAR → SNAPSHOT OVERLAY — ADW worksheet (K-6 bagian A/B).
 * Nilai dari mirror formData (aeroDraft) + results (calculateAeroDrift —
 * fungsi lib yang sama dengan UI klasik). Pass = aircraft bila aktif,
 * selain itu parachute (satu lembar K-6 dipakai dua kali).
 * Set() hanya lewat setAeroDraft (mirror klasik).
 */
import type { AeroDriftInput, AeroDriftResult } from '@/lib/sar/aeroDriftCalculations';
import type { AeroDriftInitialState } from '@/components/sar/AeronauticalDriftWorksheet';
import { formatDmDisplay } from './overlay';

export interface AdwFormInput {
  draft: AeroDriftInitialState | null | undefined;
  results: AeroDriftResult | null | undefined;
  searchPlan?: 'A' | 'B' | 'C' | '';
}

const numFmt = (v: number | undefined, digits?: number): string => {
  if (v === undefined || !Number.isFinite(v)) return '';
  return digits !== undefined ? v.toFixed(digits) : String(v);
};

export function buildAdwSnapshot(input: AdwFormInput): Record<string, string> {
  const d = (input.draft ?? {}) as Partial<AeroDriftInput>;
  const r = input.results;
  const pass: 'aircraft' | 'parachute' = d.useAircraftGlide ? 'aircraft' : 'parachute';
  const out: Record<string, string> = {};

  out.caseTitle = d.caseTitle ?? '';
  out.caseNumber = d.caseNumber ?? '';
  out.date = d.date ?? '';
  out.plannerName = d.plannerName ?? '';
  out.searchPlan = input.searchPlan ?? '';
  out.searchObject = d.searchObject ?? '';

  out['A.1-dir'] = d.incidentTime ?? '';
  out['A.1-val'] = d.date ?? '';
  if (d.incidentPos && Number.isFinite(d.incidentPos.lat)) {
    out['A.2-dir'] = formatDmDisplay(d.incidentPos.lat, 'lat').text;
    out['A.2-val'] = formatDmDisplay(d.incidentPos.lng, 'lng').text;
  } else {
    out['A.2-dir'] = '';
    out['A.2-val'] = '';
  }

  const altMax = pass === 'aircraft' ? d.aircraftAltMaxFt : d.parachuteAltMaxFt;
  const altMin = pass === 'aircraft' ? d.aircraftAltMinFt : d.parachuteTerrainAltFt;
  const glideRatio = pass === 'aircraft' ? d.aircraftGlideRatio : d.parachuteGlideRatio;
  const tas = pass === 'aircraft' ? d.aircraftTASgKts : d.parachuteTASgKts;
  const headingTrue = pass === 'aircraft' ? r?.aircraftDescentHeadingTrueDeg : r?.parachuteDescentHeadingTrueDeg;
  const altLoss = pass === 'aircraft' ? r?.aircraftAltLossFt : r?.parachuteAltLossFt;
  const rodR = pass === 'aircraft' ? r?.aircraftRateOfDescentFtMin : r?.parachuteRateOfDescentFtMin;
  const tDesc = pass === 'aircraft' ? r?.aircraftTimeOfDescentMin : r?.parachuteTimeOfDescentMin;
  const glideDist = pass === 'aircraft' ? r?.aircraftGlideDistanceNm : r?.parachuteGlideDistanceNm;
  const dispVector = pass === 'aircraft' ? r?.aircraftGlideDisplacementVector : r?.parachuteDisplacementVector;
  const windDispNm = pass === 'aircraft' ? r?.aircraftWindDisplacementNm : r?.parachuteWindDisplacementNm;
  const windDispDir = pass === 'aircraft' ? r?.aircraftWindDisplacementDir : r?.parachuteWindDisplacementDir;
  const endPos = pass === 'aircraft' ? r?.aircraftEndGlidePos : r?.landingPos;

  out['B.1'] = numFmt(altMax);
  out['B.2'] = numFmt(altMin);
  out['B.3'] = numFmt(altLoss, 1);
  out['B.4'] = numFmt(glideRatio);
  out['B.5'] = numFmt(tas);
  out['B.6'] = numFmt(rodR);
  out['B.7'] = numFmt(tDesc, 1);
  out['B.8'] = numFmt(glideDist, 2);
  out['B.9'] = numFmt(headingTrue ?? d.aircraftDescentHeadingDeg ?? d.parachuteDescentHeadingDeg, 1);

  if (d.awaIsValid) {
    const awaDir = d.awaGlideDirFrom ?? 0;
    out['B.10-dir'] = Number.isInteger(awaDir) ? awaDir.toString().padStart(3, '0') : awaDir.toFixed(4);
    out['B.10-val'] = numFmt(d.awaGlideSpeedKts, 4);
    const downwind = ((d.awaGlideDirFrom ?? 0) + 180) % 360;
    out['B.11-dir'] = downwind.toFixed(0).padStart(3, '0');
    out['B.11-val'] = numFmt(windDispNm, 2);
  } else {
    out['B.10-dir'] = '';
    out['B.10-val'] = '';
    out['B.11-dir'] = '';
    out['B.11-val'] = '';
  }
  if (r?.positionValid && dispVector) {
    out['B.12-dir'] = dispVector.dir.toFixed(1).padStart(5, '0');
    out['B.12-val'] = dispVector.mag.toFixed(2);
  } else {
    out['B.12-dir'] = '';
    out['B.12-val'] = '';
  }
  if (endPos && Number.isFinite(endPos.lat)) {
    out['B.14-dir'] = formatDmDisplay(endPos.lat, 'lat').text;
    out['B.14-val'] = formatDmDisplay(endPos.lng, 'lng').text;
  } else {
    out['B.14-dir'] = '';
    out['B.14-val'] = '';
  }
  out.pass = pass;
  return out;
}

export interface AdwFormActions {
  draft: AeroDriftInitialState | null | undefined;
  /** handleAeroStateChange (setAeroDraft) — jalur tulis tunggal klasik. */
  onStateChange: (next: AeroDriftInitialState) => void;
}

export function adwFormActions(a: AdwFormActions): (fieldId: string, value: string) => void {
  return (fieldId, value) => {
    const d = (a.draft ?? {}) as Partial<AeroDriftInput>;
    const n = Number(value);
    const put = (patch: Partial<AeroDriftInput>) => a.onStateChange({ ...d, ...patch } as AeroDriftInitialState);
    const aircraft = d.useAircraftGlide !== false;
    switch (fieldId) {
      case 'B.1': return aircraft ? put({ aircraftAltMaxFt: n }) : put({ parachuteAltMaxFt: n });
      case 'B.2': return aircraft ? put({ aircraftAltMinFt: n }) : put({ parachuteTerrainAltFt: n });
      case 'B.4': return aircraft ? put({ aircraftGlideRatio: n }) : put({ parachuteGlideRatio: n });
      case 'B.5': return aircraft ? put({ aircraftTASgKts: n }) : put({ parachuteTASgKts: n });
      case 'B.9': return aircraft ? put({ aircraftDescentHeadingDeg: n }) : put({ parachuteDescentHeadingDeg: n });
      default: return;
    }
  };
}
