'use client';

/**
 * WS2 is responsible only for Appendix N lookups, correction factors and W.
 * OSE/T/Z/Zta and all L-7 calculations stay in their existing worksheets.
 */

import { useEffect, useMemo, useState } from 'react';
import {
  IAMSAR_WS2_CLEAN_INPUTS,
  iamsarLandWStoreKey,
  iamsarWs2MetaStoreKey,
  iamsarWs2WStoreKey,
  resolveWs2SweepWidth,
  type IamsarWs2Inputs,
  type Ws2FatigueAssessment,
} from '@/lib/sar/iamsarWs2State';
import type { MarineObjectN4, WeatherBandN7 } from '@/methods/iamsar/sweepWidthN';
import { IamsarEditionLine, ProvenanceBadge } from './ProvenanceBadges';
import { cn } from '@/lib/utils';
import { loadIamsarFormStore, saveIamsarFormStore, withIamsarStoreEdited } from '@/lib/sar/iamsarFormState';
import { IAMSAR_WS2_CASE_EVENT, IAMSAR_WS2_ROSTER_KEY, IAMSAR_WS2_STORAGE_KEY, mapIamsarSearchObjectToWs2, type Ws2Platform } from '@/lib/sar/iamsarWs2State';
import {
  IAMSAR_ASSET_ALLOC_CHANGED_EVENT,
  IAMSAR_ASSET_CASE_EVENT,
  readIamsarAssetAllocPersist,
  writeIamsarAssetAllocPersist,
} from '@/lib/sar/iamsarAssetAllocStore';
import type { SruAssetInput } from '@/lib/sar/assetAllocation';
import type { Worksheet2InitialState } from './worksheets/Worksheet2';
import { useIamsarFormStoreLive } from '@/lib/sar/useIamsarFormStoreLive';
import IamsarTabLink from './iamsar/IamsarTabLink';

interface Ws2SruSheet {
  key: string;
  label: string;
  asset: SruAssetInput | null;
}

interface Ws2CaseRosterEntry {
  key: string;
  label: string;
  platform: Ws2Platform;
}

const normalizedSruName = (name: string) => name.trim().toLowerCase();
const ws2CaseStorageKey = (name: string) => `${IAMSAR_WS2_STORAGE_KEY}.case.${encodeURIComponent(normalizedSruName(name))}`;

function readWs2CaseRoster(): Ws2CaseRosterEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = JSON.parse(window.localStorage.getItem(IAMSAR_WS2_ROSTER_KEY) ?? '[]') as unknown;
    if (!Array.isArray(raw)) return [];
    return raw.filter((entry): entry is Ws2CaseRosterEntry => !!entry && typeof entry === 'object'
      && typeof (entry as Ws2CaseRosterEntry).key === 'string'
      && typeof (entry as Ws2CaseRosterEntry).label === 'string'
      && ['marine', 'helicopter', 'fixed-wing'].includes((entry as Ws2CaseRosterEntry).platform));
  } catch { return []; }
}

function readWs2SruSheets(): Ws2SruSheet[] {
  const assets = [
    ...readIamsarAssetAllocPersist('udara').assets,
    ...readIamsarAssetAllocPersist('laut').assets,
  ];
  const unique = assets.filter((asset, index) => assets.findIndex((candidate) => candidate.id === asset.id) === index)
    .filter((asset) => !!asset.assignedSubArea?.trim() && !['-', 'unassigned', 'not assigned'].includes(asset.assignedSubArea.trim().toLowerCase()));
  const cases = readWs2CaseRoster();
  const assetSheets = unique.map((asset) => {
    const matchedCase = cases.find((entry) => normalizedSruName(entry.label) === normalizedSruName(asset.name));
    const subArea = asset.assignedSubArea?.trim() ?? '';
    const assignmentKey = `${asset.id}@${normalizedSruName(subArea)}`;
    const assetKey = `${IAMSAR_WS2_STORAGE_KEY}.sru.${encodeURIComponent(assignmentKey)}`;
    try {
      const legacyKey = matchedCase ? ws2CaseStorageKey(matchedCase.label) : null;
      const oldAssetKey = `${IAMSAR_WS2_STORAGE_KEY}.sru.${encodeURIComponent(asset.id)}`;
      const savedCase = legacyKey ? window.localStorage.getItem(legacyKey) : null;
      const legacyAssetState = window.localStorage.getItem(oldAssetKey);
      if (savedCase && !window.localStorage.getItem(assetKey)) window.localStorage.setItem(assetKey, savedCase);
      else if (legacyAssetState && !window.localStorage.getItem(assetKey)) window.localStorage.setItem(assetKey, legacyAssetState);
    } catch { /* best-effort state migration */ }
    return {
      key: `${asset.id}@${normalizedSruName(subArea)}`,
      label: `${asset.name.trim() || `SRU ${asset.id}`} · ${subArea}`,
      asset,
    };
  });
  // Legacy AI-only pseudo-sheets without an actual SRU Assignment are ignored;
  // values are migrated only when they match an active assigned asset.
  return assetSheets;
}

function ws2StorageKey(sheet: Ws2SruSheet): string {
  if (sheet.asset) return `${IAMSAR_WS2_STORAGE_KEY}.sru.${encodeURIComponent(sheet.key)}`;
  return sheet.key === 'default' ? IAMSAR_WS2_STORAGE_KEY : ws2CaseStorageKey(sheet.label);
}

function platformForSheet(sheet: Ws2SruSheet): Ws2Platform {
  if (sheet.asset?.type === 'helicopter') return 'helicopter';
  if (sheet.asset?.type === 'fixed-wing-aircraft') return 'fixed-wing';
  return 'marine';
}

function targetLabelFromAi(target: string | undefined): string {
  return target ? LEGACY_W2_OBJECT_LABELS[target] ?? '' : '';
}

function n7BandFromWindSea(windKts: number | null, seaM: number | null): { band: WeatherBandN7 | ''; conflict: boolean } {
  const wind = windKts === null ? null : windKts > 25 ? 'severe' : windKts > 15 ? 'moderate' : 'calm';
  const sea = seaM === null ? null : seaM > 1.524 ? 'severe' : seaM > 0.9144 ? 'moderate' : 'calm';
  return { band: wind && sea && wind !== sea ? '' : (wind ?? sea ?? '') as WeatherBandN7 | '', conflict: !!wind && !!sea && wind !== sea };
}

function weatherFromAiCase(data: Worksheet2InitialState): WeatherBandN7 | null {
  const hasWind = typeof data.caseWindSpeed === 'number' && Number.isFinite(data.caseWindSpeed);
  const hasSea = typeof data.caseWaveHeightM === 'number' && Number.isFinite(data.caseWaveHeightM);
  if (!hasWind && !hasSea) return null;
  const windBand = hasWind
    ? data.caseWindSpeed! > 25 ? 'severe' : data.caseWindSpeed! > 15 ? 'moderate' : 'calm'
    : null;
  const seaBand = hasSea
    ? data.caseWaveHeightM! > 1.524 ? 'severe' : data.caseWaveHeightM! > 0.9144 ? 'moderate' : 'calm'
    : null;
  if (windBand && seaBand && windBand !== seaBand) return null;
  return windBand ?? seaBand;
}

function applyAiCaseToSourceWorksheets(data: Worksheet2InitialState): void {
  if (typeof window === 'undefined') return;
  const current = loadIamsarFormStore();
  const values = { ...current.values };
  const objectLabel = targetLabelFromAi(data.searchObject);
  if (objectLabel) values['id.searchObject'] = objectLabel;
  if (data.caseTitle?.trim()) values['id.caseTitle'] = data.caseTitle.trim();
  if (Number.isInteger(data.visibilityIndex) && data.visibilityIndex! >= 0 && data.visibilityIndex! <= 5) {
    const visibilityKm = [2, 5, 10, 20, 30, 40][data.visibilityIndex!]!;
    values['zta.visNm'] = String(visibilityKm / 1.852);
  }

  const caseWeather = weatherFromAiCase(data);
  const hasWeatherObservation = typeof data.caseWindSpeed === 'number' || typeof data.caseWaveHeightM === 'number';
  if (hasWeatherObservation && window.confirm('Apakah angin/sea state dari kasus ini adalah kondisi pada waktu dan lokasi operasi pencarian (bukan data drift historis)?')) {
    if (typeof data.caseWindSpeed === 'number') values['zta.windSpeedKts'] = String(data.caseWindSpeed);
    if (typeof data.caseWaveHeightM === 'number') values['zta.seaStateM'] = String(data.caseWaveHeightM);
    if (caseWeather) values['zta.weather'] = caseWeather;
    else if (typeof data.caseWindSpeed === 'number' && typeof data.caseWaveHeightM === 'number') {
      const choice = window.prompt(
        `Angin ${data.caseWindSpeed} kt dan sea state ${data.caseWaveHeightM} m menghasilkan kategori N-7 yang berbeda. Pilih kategori setelah review: calm / moderate / severe.`,
      )?.trim().toLowerCase();
      if (choice === 'calm' || choice === 'moderate' || choice === 'severe') values['zta.weather'] = choice;
    }
  }
  if (data.searchEnvironment === 'maritime' || data.searchEnvironment === 'land') values['zta.searchEnvironment'] = data.searchEnvironment;

  // Existing L-1 column is the shared source for assignment-specific V and altitude.
  const sruName = normalizedSruName(data.sruName ?? '');
  if (sruName) {
    let searchSpeedWrittenToAsset = false;
    if (typeof data.searchTas === 'number' && data.searchTas > 0) {
      for (const domain of ['udara', 'laut'] as const) {
        const persist = readIamsarAssetAllocPersist(domain);
        const target = persist.assets.find((asset) => normalizedSruName(asset.name) === sruName);
        if (!target) continue;
        writeIamsarAssetAllocPersist(domain, {
          ...persist,
          assets: persist.assets.map((asset) => asset.id === target.id ? { ...asset, searchSpeedKts: data.searchTas! } : asset),
        });
        searchSpeedWrittenToAsset = true;
      }
    }
    for (let column = 1; column <= 20; column += 1) {
      if (normalizedSruName(values[`zta.c${column}.r2`] ?? '') !== sruName) continue;
      if (!searchSpeedWrittenToAsset && typeof data.searchTas === 'number' && data.searchTas > 0) values[`zta.c${column}.r3`] = String(data.searchTas);
      if ([500, 1000, 2000].includes(data.selectedHeight ?? -1)) values[`zta.c${column}.r7`] = String(data.selectedHeight);
    }
  }

  const next = withIamsarStoreEdited({ ...current, values });
  saveIamsarFormStore(next);
}
// Label memakai ISTILAH ASLI IAMSAR Manual (Table N-4, tidak diterjemahkan).
const OBJECT_LABELS: Record<MarineObjectN4, string> = {
  'piw': 'Person in water (PIW)',
  'liferaft-4': '4-person liferaft',
  'liferaft-6': '6-person liferaft',
  'liferaft-15': '15-person liferaft',
  'liferaft-25': '25-person liferaft',
  'boat-lt5m': 'Boat <5 m (17 ft)',
  'boat-7m': 'Boat 7 m (23 ft)',
  'boat-12m': 'Boat 12 m (40 ft)',
  'boat-24m': 'Boat 24 m (79 ft)',
};

const AIR_OBJECT_LABELS: Record<string, string> = {
  piw: 'Person in water',
  'liferaft-1': 'Raft 1-person', 'liferaft-4': 'Raft 4-person', 'liferaft-6': 'Raft 6-person',
  'liferaft-8': 'Raft 8-person', 'liferaft-10': 'Raft 10-person', 'liferaft-15': 'Raft 15-person',
  'liferaft-20': 'Raft 20-person', 'liferaft-25': 'Raft 25-person',
  'power-boat-lt5m': 'Power boat < 5 (15)', 'power-boat-6m': 'Power boat 6 (20)',
  'power-boat-10m': 'Power boat 10 (33)', 'power-boat-16m': 'Power boat 16 (53)', 'power-boat-24m': 'Power boat 24 (78)',
  'sail-boat-5m': 'Sail boat 5 (15)', 'sail-boat-8m': 'Sail boat 8 (26)', 'sail-boat-12m': 'Sail boat 12 (39)',
  'sail-boat-15m': 'Sail boat 15 (49)', 'sail-boat-21m': 'Sail boat 21 (69)', 'sail-boat-25m': 'Sail boat 25 (83)',
  'ship-27-46m': 'Ship 27–46 (90–150)', 'ship-46-91m': 'Ship 46–91 (150–300)', 'ship-gt91m': 'Ship > 91 (300)',
};

const LEGACY_W2_OBJECT_LABELS: Record<string, string> = {
  piw: 'Person in water', raft1: 'Raft 1-person', raft4: 'Raft 4-person', raft6: 'Raft 6-person',
  raft8: 'Raft 8-person', raft10: 'Raft 10-person', raft15: 'Raft 15-person', raft20: 'Raft 20-person', raft25: 'Raft 25-person',
  boatSmall: 'Boat <5 m (17 ft)', boat10: 'Power boat 10 (33)', boat16: 'Power boat 16 (53)', boat24: 'Power boat 24 (78)',
  sail5: 'Sail boat 5 (15)', sail8: 'Sail boat 8 (26)', sail12: 'Sail boat 12 (39)', sail15: 'Sail boat 15 (49)',
  sail21: 'Sail boat 21 (69)', sail25: 'Sail boat 25 (83)', ship27: 'Ship 27–46 (90–150)',
  ship46: 'Ship 46–91 (150–300)', shipOver91: 'Ship > 91 (300)',
};

function IamsarSweepWidthSheet({ sheet }: { sheet: Ws2SruSheet }) {
  const storageKey = ws2StorageKey(sheet);
  const platform = platformForSheet(sheet);
  const { store: formStore, results: iamsarResults } = useIamsarFormStoreLive();
  const assignmentColumnIndex = sheet.asset
    ? iamsarResults.zta?.columns.findIndex((column) => !!column.allocation && column.allocation.assetId === sheet.asset?.id
      && normalizedSruName(column.allocation.assignedSubArea) === normalizedSruName(sheet.asset?.assignedSubArea ?? '')) ?? -1
    : -1;
  const sruZta = assignmentColumnIndex >= 0 ? iamsarResults.zta?.columns[assignmentColumnIndex] ?? null : null;
  const linkedValues = formStore.values;
  const rawObject = linkedValues['id.searchObject'] || linkedValues['lw.entry'] || '';
  const linkedObject = mapIamsarSearchObjectToWs2(rawObject, platform);
  const assignmentEnvironment = assignmentColumnIndex >= 0 ? linkedValues[`zta.c${assignmentColumnIndex + 1}.searchEnvironment`] : '';
  const rawEnvironment = assignmentEnvironment || linkedValues['zta.searchEnvironment'];
  const searchEnvironment = rawEnvironment === 'maritime' ? 'maritime' : rawEnvironment === 'land' ? 'land' : '';
  const visibilityNm = linkedValues['zta.visNm'] ?? '';
  const windKtsNumber = Number(linkedValues['zta.windSpeedKts']);
  const seaMNumber = Number(linkedValues['zta.seaStateM']);
  const windKts = Number.isFinite(windKtsNumber) && windKtsNumber >= 0 ? windKtsNumber : null;
  const seaM = Number.isFinite(seaMNumber) && seaMNumber >= 0 ? seaMNumber : null;
  const n7Candidate = n7BandFromWindSea(windKts, seaM);
  const weatherSignature = `${linkedValues['zta.windSpeedKts'] ?? ''}|${linkedValues['zta.seaStateM'] ?? ''}`;
  const altitudeFt = assignmentColumnIndex >= 0 ? linkedValues[`zta.c${assignmentColumnIndex + 1}.r7`] ?? '' : '';
  const linkedSpeed = sruZta?.allocation?.vKts
    ?? (assignmentColumnIndex >= 0 ? Number(linkedValues[`zta.c${assignmentColumnIndex + 1}.r3`]) : NaN);

  const [{ inputs }, setState] = useState<{ inputs: IamsarWs2Inputs }>(() => {
    let inputs = IAMSAR_WS2_CLEAN_INPUTS;
    if (typeof window !== 'undefined') {
      try {
        const parsed = JSON.parse(window.localStorage.getItem(storageKey) ?? 'null') as { inputs?: Partial<IamsarWs2Inputs> } | null;
        if (parsed?.inputs) {
          const old = parsed.inputs as Partial<IamsarWs2Inputs> & { fatigue?: boolean };
          const classificationConfirmed = old.surfaceN4ClassificationConfirmed === true && !!old.surfaceN4ClassificationRationale?.trim();
          const fatigueAssessment: Ws2FatigueAssessment = ['significant', 'not-significant', 'not-assessed'].includes(old.fatigueAssessment ?? '')
            ? old.fatigueAssessment as Ws2FatigueAssessment
            : old.fatigue === true ? 'significant' : 'not-assessed';
          inputs = {
            ...IAMSAR_WS2_CLEAN_INPUTS,
            surfaceN4ClassificationConfirmed: classificationConfirmed,
            surfaceN4ClassificationRationale: classificationConfirmed ? old.surfaceN4ClassificationRationale! : '',
            fatigueAssessment,
            visibilityPolicy: ['lower', 'upper'].includes(old.visibilityPolicy ?? '') ? old.visibilityPolicy as IamsarWs2Inputs['visibilityPolicy'] : 'not-selected',
            visibilityPolicyApprovedForNm: old.visibilityPolicyApprovedForNm ?? '',
            visibilityPolicyRationale: old.visibilityPolicyRationale ?? '',
          };
        }
      } catch { /* invalid legacy state falls back to clean values */ }
    }
    return { inputs };
  });
  const linkedWeatherPolicy = inputs.weatherPolicyApprovedForSignature === weatherSignature
    && !!inputs.weatherPolicyRationale.trim() && inputs.weatherPolicyBand !== 'not-selected'
    ? inputs.weatherPolicyBand : '';
  const weather = n7Candidate.conflict ? linkedWeatherPolicy : n7Candidate.band;
  const weatherBand = weather;

  useEffect(() => {
    try { window.localStorage.setItem(storageKey, JSON.stringify({ inputs })); }
    catch { /* storage unavailable; live calculation remains available */ }
  }, [inputs, storageKey]);

  const resolution = useMemo(() => resolveWs2SweepWidth({
    platform,
    searchEnvironment,
    object: linkedObject ?? '',
    altitudeFt,
    visibilityNm,
    weather: weatherBand as WeatherBandN7 | '',
    speedKts: Number.isFinite(linkedSpeed) ? String(linkedSpeed) : '',
    fatigueAssessment: inputs.fatigueAssessment,
    surfaceN4ClassificationConfirmed: inputs.surfaceN4ClassificationConfirmed,
    surfaceN4ClassificationRationale: inputs.surfaceN4ClassificationRationale,
    visibilityPolicy: inputs.visibilityPolicy,
    visibilityPolicyApprovedForNm: inputs.visibilityPolicyApprovedForNm,
    visibilityPolicyRationale: inputs.visibilityPolicyRationale,
  }), [platform, linkedObject, searchEnvironment, altitudeFt, visibilityNm, weatherBand, linkedSpeed, inputs.fatigueAssessment, inputs.surfaceN4ClassificationConfirmed, inputs.surfaceN4ClassificationRationale, inputs.visibilityPolicy, inputs.visibilityPolicyApprovedForNm, inputs.visibilityPolicyRationale]);

  const assignmentWKey = sheet.asset ? iamsarWs2WStoreKey(sheet.asset.id, sheet.asset.assignedSubArea ?? '') : '';
  useEffect(() => {
    if (!assignmentWKey) return;
    const current = loadIamsarFormStore();
    const values = { ...current.values };
    const nextW = resolution.status === 'ready' ? String(resolution.output.correctedSweepWidthNm) : '';
    const assignment = sheet.asset;
    const metaKey = assignment ? iamsarWs2MetaStoreKey(assignment.id, assignment.assignedSubArea ?? '') : '';
    const metadata = resolution.status === 'ready' && assignment ? JSON.stringify({
      calculationId: `maritime:${assignment.id}:${encodeURIComponent(assignment.assignedSubArea ?? '')}:${resolution.output.table}:${nextW}`,
      source: 'MARITIME_WS2', assignmentId: `${assignment.id}@${normalizedSruName(assignment.assignedSubArea ?? '')}`,
      tableWu: resolution.output.table, tableWeather: 'N-7', tableVelocity: resolution.output.speedReference ? 'N-8' : null,
      wuNm: resolution.output.wuNm, fw: resolution.output.weatherFactor, fv: resolution.output.velocityFactor,
      ff: resolution.output.fatigueFactor, correctedWNm: resolution.output.correctedSweepWidthNm, version: 1,
    }) : '';
    if ((values[assignmentWKey] ?? '') === nextW && (!metaKey || (values[metaKey] ?? '') === metadata)) return;
    if (nextW) values[assignmentWKey] = nextW;
    else delete values[assignmentWKey];
    if (metaKey && metadata) values[metaKey] = metadata;
    else if (metaKey) delete values[metaKey];
    saveIamsarFormStore(withIamsarStoreEdited({ ...current, values }));
  }, [assignmentWKey, resolution, sheet.asset]);

  const setInput = <K extends keyof IamsarWs2Inputs>(field: K, value: IamsarWs2Inputs[K]) => {
    setState((prev) => ({ ...prev, inputs: { ...prev.inputs, [field]: value } }));
  };
  const decideFatigue = () => {
    const choice = window.prompt(
      'Penilaian fatigue untuk assignment ini (masukkan 1, 2, atau 3):\n1 = Significant fatigue (ff 0.9)\n2 = Fatigue not significant (ff 1.0)\n3 = Not assessed (W belum dapat disahkan)',
      inputs.fatigueAssessment === 'significant' ? '1' : inputs.fatigueAssessment === 'not-significant' ? '2' : '3',
    );
    const map: Record<string, Ws2FatigueAssessment> = { '1': 'significant', '2': 'not-significant', '3': 'not-assessed' };
    if (choice && map[choice.trim()]) setInput('fatigueAssessment', map[choice.trim()]);
  };
  const decideSurfaceClassification = () => {
    if (!window.confirm('Table N-4 is for merchant vessels. Apakah Anda mengonfirmasi klasifikasi fasilitas permukaan ini ke N-4?')) return;
    const rationale = window.prompt('Catat alasan/basis klasifikasi planner untuk audit assignment:');
    if (!rationale?.trim()) {
      window.alert('Konfirmasi tidak disimpan karena alasan klasifikasi wajib diisi.');
      return;
    }
    setState((prev) => ({ ...prev, inputs: { ...prev.inputs, surfaceN4ClassificationConfirmed: true, surfaceN4ClassificationRationale: rationale.trim() } }));
  };
  const decideVisibilityLookup = () => {
    if (resolution.status !== 'visibility-review-required') return;
    const choice = window.prompt(`${resolution.detail ?? 'Visibility berada di antara kolom tabel.'}\nPilih kolom rujukan: L = lower, U = upper.`)?.trim().toLowerCase();
    if (choice !== 'l' && choice !== 'u' && choice !== 'lower' && choice !== 'upper') return;
    const rationale = window.prompt('Catat alasan/policy planner untuk pemilihan kolom visibility:');
    if (!rationale?.trim()) {
      window.alert('Pilihan tidak disimpan karena alasan lookup wajib diisi.');
      return;
    }
    setState((prev) => ({ ...prev, inputs: {
      ...prev.inputs,
      visibilityPolicy: choice === 'l' || choice === 'lower' ? 'lower' : 'upper',
      visibilityPolicyApprovedForNm: visibilityNm,
      visibilityPolicyRationale: rationale.trim(),
    } }));
  };
  const decideWeatherLookup = () => {
    if (!n7Candidate.conflict) return;
    const choice = window.prompt('Wind and sea observations fall in different Table N-7 rows. Choose the row after review: calm / moderate / severe.')?.trim().toLowerCase();
    if (choice !== 'calm' && choice !== 'moderate' && choice !== 'severe') return;
    const rationale = window.prompt('Catat alasan/policy planner untuk memilih baris N-7:');
    if (!rationale?.trim()) {
      window.alert('Pilihan cuaca tidak disimpan karena alasan lookup wajib diisi.');
      return;
    }
    setState((prev) => ({ ...prev, inputs: {
      ...prev.inputs,
      weatherPolicyBand: choice,
      weatherPolicyApprovedForSignature: weatherSignature,
      weatherPolicyRationale: rationale.trim(),
    } }));
  };
  const clearSurfaceClassification = () => setState((prev) => ({ ...prev, inputs: { ...prev.inputs, surfaceN4ClassificationConfirmed: false, surfaceN4ClassificationRationale: '' } }));

  const statusText: Record<string, string> = {
    'environment-required': 'SOURCE NOT AVAILABLE — pilih Search Environment pada common Search Conditions.',
    'land-route-required': 'ASSIGNMENT LAND — gunakan worksheet terpisah N-9/N-10.',
    'search-object-required': 'SOURCE NOT AVAILABLE — Search Object belum diisi pada Datum Worksheet / Case Data.',
    'search-object-unavailable': 'SEARCH OBJECT CATEGORY NOT AVAILABLE pada tabel untuk facility ini.',
    'visibility-required': 'SOURCE NOT AVAILABLE — visibility belum tersedia pada Search Conditions.',
    'visibility-review-required': `VISIBILITY_LOOKUP_REVIEW_REQUIRED — ${resolution.status === 'visibility-review-required' ? resolution.detail ?? '' : ''}`,
    'altitude-required': 'SEARCH ALTITUDE REQUIRED — tetapkan di sumber assignment / Zta.',
    'weather-required': 'SOURCE NOT AVAILABLE — kondisi cuaca pencarian belum dipilih pada sumber bersama.',
    'weather-review-required': `WEATHER_LOOKUP_REVIEW_REQUIRED — angin ${windKts ?? '—'} kt dan sea state ${seaM ?? '—'} m jatuh pada baris N-7 berbeda.`,
    'fatigue-required': 'FATIGUE_ASSESSMENT_REQUIRED — tetapkan penilaian planner untuk SRU ini.',
    'classification-required': 'PLANNER REVIEW REQUIRED — klasifikasi N-4 dan alasan belum dikonfirmasi.',
    'search-speed-required': 'SOURCE NOT AVAILABLE — planned search speed belum tersedia untuk lookup N-8.',
    'speed-out-of-range': resolution.status === 'speed-out-of-range' ? `N-8 LOOKUP REVIEW REQUIRED — ${resolution.detail ?? ''}` : 'N-8 LOOKUP REVIEW REQUIRED.',
  };
  const setSearchEnvironment = (environment: 'maritime' | 'land' | '') => {
    if (assignmentColumnIndex < 0) return;
    const column = assignmentColumnIndex + 1;
    const current = loadIamsarFormStore();
    const values = { ...current.values };
    const key = `zta.c${column}.searchEnvironment`;
    if (values[key] === environment) return;
    if (environment) values[key] = environment; else delete values[key];
    delete values[iamsarLandWStoreKey(column)];
    delete values[`land.meta.zta.c${column}`];
    saveIamsarFormStore(withIamsarStoreEdited({ ...current, values }));
  };

  return (
    <div className="overflow-hidden rounded-xl border border-slate-300 bg-white shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-md bg-slate-900 px-2.5 py-1 text-[10px] font-bold text-white">IAMSAR · WS 2</span>
          <span className="text-[10px] font-bold text-slate-800">Sweep Width — {sheet.label}</span>
        </div>
        <IamsarEditionLine source="Vol II 2022 · Appendix N / L-3" />
      </div>

      <div className="grid gap-3 p-4 md:grid-cols-2">
        <section className="space-y-2 rounded-lg border border-slate-200 bg-slate-50/60 p-3">
          <h3 className="text-[10px] font-extrabold uppercase tracking-wide text-slate-700">Linked SRU Assignment</h3>
          <dl className="grid grid-cols-[minmax(9rem,auto)_1fr] gap-x-3 gap-y-1 text-xs">
            <dt className="text-slate-500">Call sign / SRU</dt><dd className="font-semibold text-slate-800">{sheet.asset?.name ?? sheet.label}</dd>
            <dt className="text-slate-500">Asset ID</dt><dd className="font-mono text-slate-800">{sheet.asset?.id ?? '—'}</dd>
            <dt className="text-slate-500">Facility type</dt><dd className="text-slate-800">{platform === 'marine' ? sheet.asset?.type ?? 'Surface facility' : platform}</dd>
            <dt className="text-slate-500">Search sub-area</dt><dd className="text-slate-800">{sheet.asset?.assignedSubArea ?? '—'}</dd>
            <dt className="text-slate-500">Search environment</dt><dd>
              <select aria-label="Search environment for this assignment" className="h-7 rounded border border-slate-300 bg-white px-2 text-xs" value={searchEnvironment}
                onChange={(event) => setSearchEnvironment(event.target.value as 'maritime' | 'land' | '')}>
                <option value="">Select environment</option><option value="maritime">Maritime</option><option value="land">Land</option>
              </select>
            </dd>
          </dl>
          <div className="flex flex-wrap gap-x-3 gap-y-1 border-t border-slate-200 pt-2 text-[10px]">
            <IamsarTabLink tab="ws1" label="Datum / Search Object" />
            <IamsarTabLink tab={platform === 'marine' ? 'asset-allocation-laut' : 'asset-allocation-udara'} label="SRU Assignment / Asset Allocation" />
            <IamsarTabLink tab="zta" label="Search Conditions / Zta" />
            <IamsarTabLink tab="land" label="Land Search N-9/N-10" />
          </div>
        </section>

        <section className="space-y-2 rounded-lg border border-slate-200 bg-slate-50/60 p-3">
          <h3 className="text-[10px] font-extrabold uppercase tracking-wide text-slate-700">Linked Search Conditions (read only)</h3>
          <dl className="grid grid-cols-[minmax(9rem,auto)_1fr] gap-x-3 gap-y-1 text-xs">
            <dt className="text-slate-500">Search object</dt><dd className="font-semibold text-slate-800">{linkedObject ? (OBJECT_LABELS[linkedObject as MarineObjectN4] ?? AIR_OBJECT_LABELS[linkedObject]) : rawObject ? `${rawObject} — category unavailable` : 'Not available'}</dd>
            <dt className="text-slate-500">Visibility (actual)</dt><dd className="text-slate-800">{visibilityNm ? `${visibilityNm} NM` : 'Not available'}</dd>
            {platform !== 'marine' && <><dt className="text-slate-500">Search altitude</dt><dd className="text-slate-800">{altitudeFt ? `${altitudeFt} ft` : 'SEARCH ALTITUDE REQUIRED'}</dd></>}
            {searchEnvironment === 'maritime' && <><dt className="text-slate-500">Search wind / sea state</dt><dd className="text-slate-800">{windKts === null ? '—' : `${windKts} kt`} / {seaM === null ? '—' : `${seaM} m`} · {linkedValues['zta.weatherSourceTime'] || 'time/source unavailable'} · {linkedValues['zta.weatherLocation'] || 'location unavailable'}</dd></>}
            {platform !== 'marine' && searchEnvironment === 'maritime' && <><dt className="text-slate-500">Planned search speed</dt><dd className="text-slate-800">{Number.isFinite(linkedSpeed) && linkedSpeed > 0 ? `${linkedSpeed} kt` : 'Not available'}</dd></>}
          </dl>
        </section>

        <section className="space-y-2 rounded-lg border border-slate-200 bg-slate-50/60 p-3 md:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-[10px] font-extrabold uppercase tracking-wide text-slate-700">Appendix N sweep width lookup and corrections</h3>
            <ProvenanceBadge status={resolution.status === 'ready' ? 'APPROX' : 'DERIVED'} source={resolution.status === 'ready' ? `Table ${resolution.output.table}/${resolution.output.correctionTable}` : 'source-linked; review required'} />
          </div>

            {searchEnvironment === 'maritime' && platform === 'marine' && sheet.asset && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded border border-amber-200 bg-amber-50 p-2 text-[10px]">
              <span className="text-amber-900">
                {inputs.surfaceN4ClassificationConfirmed
                  ? `N-4 classification confirmed: ${inputs.surfaceN4ClassificationRationale}`
                  : 'Rescue/surface facility classification is not assumed to be Merchant Vessel.'}
              </span>
              {inputs.surfaceN4ClassificationConfirmed ? (
                <button type="button" onClick={clearSurfaceClassification} className="font-semibold text-amber-900 underline">Remove confirmation</button>
              ) : (
                <button type="button" onClick={decideSurfaceClassification} className="rounded bg-amber-700 px-2 py-1 font-bold text-white">Review classification</button>
              )}
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded border border-slate-200 bg-white p-2 text-xs"><div className="text-[10px] text-slate-500">Selected table / reference</div><div className="font-semibold">{resolution.status === 'ready' ? resolution.output.table : platform === 'marine' ? 'N-4 candidate' : platform === 'helicopter' ? 'N-5' : 'N-6'} · {visibilityNm ? `visibility ${visibilityNm} NM` : 'visibility unavailable'}</div>{altitudeFt && <div>Altitude {altitudeFt} ft</div>}</div>
            <div className="rounded border border-slate-200 bg-white p-2 text-xs"><div className="text-[10px] text-slate-500">Uncorrected sweep width (Wu)</div><div className="font-mono font-bold">{resolution.status === 'ready' ? `${resolution.output.wuNm.toFixed(2)} NM` : '—'}</div></div>
            <div className="rounded border border-slate-200 bg-white p-2 text-xs"><div className="text-[10px] text-slate-500">fw / ft · fv · ff</div><div className="font-mono font-bold">{resolution.status === 'ready' ? `${resolution.output.correctionFactor.toFixed(2)} · ${resolution.output.velocityFactor.toFixed(2)} · ${resolution.output.fatigueFactor.toFixed(2)}` : '—'}</div></div>
            <div className="rounded border border-emerald-300 bg-emerald-50 p-2 text-xs"><div className="text-[10px] text-emerald-800">Corrected Sweep Width (W)</div><div className="font-mono text-base font-extrabold text-emerald-900">{resolution.status === 'ready' ? `${resolution.output.correctedSweepWidthNm.toFixed(2)} NM` : 'Pending'}</div></div>
          </div>

          <div className="flex flex-wrap items-center gap-2 border-t border-slate-200 pt-2 text-[10px]">
            <span className="font-semibold text-slate-600">Crew fatigue assessment:</span>
            <span className="text-slate-700">{inputs.fatigueAssessment === 'significant' ? 'Significant fatigue (ff 0.9)' : inputs.fatigueAssessment === 'not-significant' ? 'Fatigue not significant (ff 1.0)' : 'Not assessed'}</span>
            <button type="button" onClick={decideFatigue} className="rounded border border-slate-300 bg-white px-2 py-1 font-semibold text-slate-700">Set planner assessment</button>
          </div>
          {resolution.status === 'ready' ? (
            <div className="space-y-1 border-t border-slate-200 pt-2 text-[10px] text-slate-600">
              {resolution.output.sources.map((source) => <div key={source}>{source}</div>)}
              <div>W = Wu × fw × fv × ff; linked to Zta using this SRU Assignment.</div>
            </div>
          ) : (
            <div role="status" className="space-y-2 rounded bg-amber-50 px-2 py-1.5 text-[10px] font-semibold text-amber-900">
              <p>{statusText[resolution.status] ?? 'LOOKUP REVIEW REQUIRED'}</p>
              {resolution.status === 'visibility-review-required' && (
                <button type="button" onClick={decideVisibilityLookup} className="rounded bg-amber-700 px-2 py-1 text-white">Review visibility lookup</button>
              )}
              {resolution.status === 'weather-review-required' && (
                <button type="button" onClick={decideWeatherLookup} className="rounded bg-amber-700 px-2 py-1 text-white">Review N-7 category</button>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
export default function IamsarSweepWidthWorksheet() {
  const [sheets, setSheets] = useState<Ws2SruSheet[]>([]);
  const [activeKey, setActiveKey] = useState('');

  useEffect(() => {
    const refresh = () => {
      const next = readWs2SruSheets();
      // Migrasi data WS2 tunggal lama ke lembar SRU pertama pada kasus multi-SRU.
      const first = next[0];
      if (first?.asset) {
        const targetKey = ws2StorageKey(first);
        if (!window.localStorage.getItem(targetKey)) {
          const legacy = window.localStorage.getItem(IAMSAR_WS2_STORAGE_KEY);
          if (legacy) window.localStorage.setItem(targetKey, legacy);
        }
      }
      setSheets(next);
      setActiveKey((current) => next.some((sheet) => sheet.key === current) ? current : next[0]?.key ?? '');
    };
    refresh();
    window.addEventListener(IAMSAR_ASSET_CASE_EVENT, refresh);
    window.addEventListener(IAMSAR_ASSET_ALLOC_CHANGED_EVENT, refresh);
    const applyCase = (event: Event) => {
      const data = (event as CustomEvent<Worksheet2InitialState>).detail;
      if (!data) return;
      applyAiCaseToSourceWorksheets(data);
      const roster = readWs2SruSheets();
      const sruName = data.sruName?.trim().toLowerCase() ?? '';
      const exact = sruName ? roster.find((sheet) => (sheet.asset?.name ?? sheet.label).trim().toLowerCase() === sruName) : undefined;
      if (exact) setActiveKey(exact.key);
      else window.alert(`Nilai kasus diarahkan ke sumber bersama. WS2 belum membuat kartu untuk “${data.sruName || 'SRU tanpa nama'}” karena belum ada SRU Assignment aktif. Tetapkan SRU dan Search Sub-area pada Asset Allocation terlebih dahulu.`);
      setSheets(roster);
    };
    window.addEventListener(IAMSAR_WS2_CASE_EVENT, applyCase);
    return () => {
      window.removeEventListener(IAMSAR_ASSET_CASE_EVENT, refresh);
      window.removeEventListener(IAMSAR_ASSET_ALLOC_CHANGED_EVENT, refresh);
      window.removeEventListener(IAMSAR_WS2_CASE_EVENT, applyCase);
    };
  }, []);

  const active = sheets.find((sheet) => sheet.key === activeKey) ?? sheets[0];
  return (
    <div className="space-y-2">
      {sheets.length > 1 && (
        <div className="flex flex-wrap gap-1 rounded-lg border border-slate-200 bg-slate-50 p-2">
          {sheets.map((sheet, index) => (
            <button key={sheet.key} type="button" onClick={() => setActiveKey(sheet.key)}
              className={cn('rounded-md px-3 py-1.5 text-xs font-semibold', active?.key === sheet.key ? 'bg-slate-900 text-white' : 'bg-white text-slate-700 hover:bg-slate-100')}>
              {sheet.label || `SRU ${index + 1}`}
            </button>
          ))}
        </div>
      )}
      {active && <IamsarSweepWidthSheet key={active.key} sheet={active} />}
      {!active && (
        <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 p-4 text-xs text-slate-600">
          Belum ada SRU Assignment aktif. Tetapkan Search Sub-area pada Asset Allocation untuk membuat calculation card WS 2.
        </div>
      )}
      <p className="px-1 text-[10px] text-slate-500">Satu calculation card mengikuti setiap SRU Assignment aktif; assignment berbeda untuk aset yang sama memiliki state terpisah.</p>
    </div>
  );
}
