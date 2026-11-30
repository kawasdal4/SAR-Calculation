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
import {
  assignmentSubAreaOf,
  isAutoSubArea,
  readWs2SruSheets,
  ws2AssignmentKeyOf,
  ws2CardStatus,
  ws2SourceSignature,
  WS2_CARD_STATUS_LABELS,
  WS2_CARD_STATUS_NOTES,
  type Ws2CardStatus,
  type Ws2SruSheet,
} from '@/lib/sar/iamsarWs2Cards';
import { detectLkpEnvironment } from '@/lib/sar/iamsarLandDetect';
import { parseDegText } from '@/lib/sar/iamsarWs1State';
import type { MarineObjectN4, WeatherBandN7 } from '@/methods/iamsar/sweepWidthN';
import { IamsarEditionLine, ProvenanceBadge } from './ProvenanceBadges';
import { cn } from '@/lib/utils';
import { loadIamsarFormStore, saveIamsarFormStore, withIamsarStoreEdited } from '@/lib/sar/iamsarFormState';
import { IAMSAR_WS2_CASE_EVENT, IAMSAR_WS2_STORAGE_KEY, mapIamsarSearchObjectToWs2, type Ws2Platform, type Ws2SearchObject } from '@/lib/sar/iamsarWs2State';
import {
  IAMSAR_ASSET_CASE_EVENT,
  IAMSAR_ASSET_ALLOC_CHANGED_EVENT,
  readIamsarAssetAllocPersist,
  writeIamsarAssetAllocPersist,
} from '@/lib/sar/iamsarAssetAllocStore';

import type { Worksheet2InitialState } from './worksheets/Worksheet2';
import { useIamsarFormStoreLive } from '@/lib/sar/useIamsarFormStoreLive';
import IamsarTabLink from './iamsar/IamsarTabLink';

/** Keputusan planner + hasil kalkulasi terakhir yang dipersist per kartu WS2. */
interface Ws2CardPersistState {
  inputs: IamsarWs2Inputs;
  /** Rekam kalkulasi terakhir — dasar deteksi Outdated dan W draft antar-reload. */
  calculated?: { w: number; signature: string; caseRef: string; at: string };
}

const normalizedSruName = (name: string) => name.trim().toLowerCase();

/** Kartu WS2 selalu ber-asset: draft → key aset, assignment → key Assignment ID. */
function ws2StorageKey(sheet: Ws2SruSheet): string {
  return `${IAMSAR_WS2_STORAGE_KEY}.sru.${encodeURIComponent(sheet.key)}`;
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

/** Band N-7 TERBURUK dari angin/sea state — pilihan default sistem saat konflik. */
function worseN7Band(windKts: number | null, seaM: number | null): WeatherBandN7 | '' {
  const wind = windKts === null ? null : windKts > 25 ? 'severe' : windKts > 15 ? 'moderate' : 'calm';
  const sea = seaM === null ? null : seaM > 1.524 ? 'severe' : seaM > 0.9144 ? 'moderate' : 'calm';
  const rank = { calm: 0, moderate: 1, severe: 2 } as const;
  if (wind && sea) return rank[wind] >= rank[sea] ? wind : sea;
  return (wind ?? sea ?? '') as WeatherBandN7 | '';
}

// Rationale keputusan OTOMATIS SISTEM (audit WS2) — planner dapat menimpa
// lewat tombol keputusan di kartu; nilai sistem hanya mengisi yang kosong.
const WS2_SYSTEM_CLASSIFICATION_RATIONALE = 'Keputusan otomatis sistem: fasilitas permukaan SAR bukan merchant vessel — kolom N-4 terdekat untuk objek yang dicari (planner dapat meninjau/menimpa).';
const WS2_SYSTEM_VISIBILITY_RATIONALE = 'Keputusan otomatis sistem: kolom visibilitas lebih rendah (konservatif) dipilih dari dua kolom tabel yang mengapit visibilitas aktual (planner dapat menimpa).';
const WS2_SYSTEM_WEATHER_RATIONALE = 'Keputusan otomatis sistem: band N-7 terburuk dari pengamatan angin/sea state yang jatuh di baris berbeda (planner dapat menimpa).';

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

const WS2_STATUS_BADGE: Record<Ws2CardStatus, string> = {
  draft: 'border-slate-400 bg-slate-100 text-slate-800',
  ready: 'border-sky-300 bg-sky-100 text-sky-900',
  calculated: 'border-violet-300 bg-violet-100 text-violet-900',
  linked: 'border-emerald-300 bg-emerald-100 text-emerald-900',
  'needs-data': 'border-amber-300 bg-amber-100 text-amber-950',
  outdated: 'border-rose-300 bg-rose-100 text-rose-950',
};

function IamsarSweepWidthSheet({ sheet }: { sheet: Ws2SruSheet }) {
  const storageKey = ws2StorageKey(sheet);
  const platform = platformForSheet(sheet);
  const { store: formStore, results: iamsarResults } = useIamsarFormStoreLive();
  // PERBAIKAN BUG: kartu dibuat untuk SEMUA SRU Asset Allocation. Draft = belum
  // ada Search Sub-area (tanpa Assignment ID) — Linked tidak menjadi syarat kartu.
  const assignmentSubArea = assignmentSubAreaOf(sheet.asset);
  const hasAssignment = !!assignmentSubArea;
  const assignmentColumnIndex = hasAssignment && sheet.asset
    ? iamsarResults.zta?.columns.findIndex((column) => !!column.allocation && column.allocation.assetId === sheet.asset?.id
      && normalizedSruName(column.allocation.assignedSubArea) === normalizedSruName(assignmentSubArea)) ?? -1
    : -1;
  const sruZta = assignmentColumnIndex >= 0 ? iamsarResults.zta?.columns[assignmentColumnIndex] ?? null : null;
  const linkedValues = formStore.values;
  const rawObject = linkedValues['id.searchObject'] || linkedValues['lw.entry'] || '';
  const linkedObject = mapIamsarSearchObjectToWs2(rawObject, platform);
  const linkedObjectLabel = linkedObject ? (OBJECT_LABELS[linkedObject as MarineObjectN4] ?? AIR_OBJECT_LABELS[linkedObject]) : '';
  const assignmentEnvironment = assignmentColumnIndex >= 0 ? linkedValues[`zta.c${assignmentColumnIndex + 1}.searchEnvironment`] : '';
  const globalEnvironmentRaw = linkedValues['zta.searchEnvironment'];
  const globalEnvironment = globalEnvironmentRaw === 'maritime' || globalEnvironmentRaw === 'land' ? globalEnvironmentRaw : '';
  const rawEnvironment = assignmentEnvironment || globalEnvironmentRaw;
  const searchEnvironment = rawEnvironment === 'maritime' ? 'maritime' : rawEnvironment === 'land' ? 'land' : '';
  // Badge otomatis: nilai per-kolom yang sama dengan nilai global terdeteksi
  // otomatis (propagasi sistem) tetap dianggap otomatis — planner yang mengubah
  // kolomnya membuat nilai berbeda dari global dan badge hilang.
  const environmentIsAuto = !!globalEnvironment
    && (assignmentEnvironment === '' || assignmentEnvironment === globalEnvironment)
    && !!linkedValues['zta.searchEnvironment.source']?.startsWith('AUTO_DETECTED');
  const visibilityNm = linkedValues['zta.visNm'] ?? '';
  const windKtsNumber = Number(linkedValues['zta.windSpeedKts']);
  const seaMNumber = Number(linkedValues['zta.seaStateM']);
  const windKts = Number.isFinite(windKtsNumber) && windKtsNumber >= 0 ? windKtsNumber : null;
  const seaM = Number.isFinite(seaMNumber) && seaMNumber >= 0 ? seaMNumber : null;
  const n7Candidate = n7BandFromWindSea(windKts, seaM);
  const weatherSignature = `${linkedValues['zta.windSpeedKts'] ?? ''}|${linkedValues['zta.seaStateM'] ?? ''}`;
  const altitudeFt = assignmentColumnIndex >= 0 ? linkedValues[`zta.c${assignmentColumnIndex + 1}.r7`] ?? '' : '';
  // DATA LINEAGE search speed: kolom Zta assignment (sumber utama) → fallback
  // searchSpeedKts SRU di Asset Allocation (sudah tersedia — tidak diminta
  // ulang). Fallback berlaku bila kolom Zta assignment BELUM ADA (kartu draft
  // maupun kartu ter-link sebelum baris L-1 diisi) — tanpa ini kartu ter-link
  // kehilangan kecepatan cari dan lookup N-8 gagal fail-closed.
  const linkedSpeedBase = sruZta?.allocation?.vKts
    ?? (assignmentColumnIndex >= 0 ? Number(linkedValues[`zta.c${assignmentColumnIndex + 1}.r3`]) : NaN);
  const draftSpeedKts = assignmentColumnIndex < 0 && Number(sheet.asset?.searchSpeedKts ?? 0) > 0
    ? Number(sheet.asset?.searchSpeedKts) : NaN;
  const linkedSpeed = Number.isFinite(linkedSpeedBase) && linkedSpeedBase > 0
    ? linkedSpeedBase
    : (Number.isFinite(draftSpeedKts) ? draftSpeedKts : linkedSpeedBase);

  const [{ inputs, calculated }, setState] = useState<Ws2CardPersistState>(() => {
    let inputs = IAMSAR_WS2_CLEAN_INPUTS;
    let calculated: Ws2CardPersistState['calculated'];
    if (typeof window !== 'undefined') {
      try {
        const parsed = JSON.parse(window.localStorage.getItem(storageKey) ?? 'null') as { inputs?: Partial<IamsarWs2Inputs>; calculated?: { w?: unknown; signature?: unknown; caseRef?: unknown; at?: unknown } } | null;
        if (parsed?.inputs) {
          const old = parsed.inputs as Partial<IamsarWs2Inputs> & { fatigue?: boolean };
          const classificationConfirmed = old.surfaceN4ClassificationConfirmed === true && !!old.surfaceN4ClassificationRationale?.trim();
          const fatigueAssessment: Ws2FatigueAssessment = ['significant', 'not-significant', 'not-assessed'].includes(old.fatigueAssessment ?? '')
            ? old.fatigueAssessment as Ws2FatigueAssessment
            : old.fatigue === true ? 'significant' : 'not-assessed';
          inputs = {
            ...IAMSAR_WS2_CLEAN_INPUTS,
            altitudeFt: (['500', '1000', '2000'] as const).includes(old.altitudeFt as '500') ? old.altitudeFt as IamsarWs2Inputs['altitudeFt'] : '',
            surfaceN4ClassificationConfirmed: classificationConfirmed,
            surfaceN4ClassificationRationale: classificationConfirmed ? old.surfaceN4ClassificationRationale! : '',
            fatigueAssessment,
            visibilityPolicy: ['lower', 'upper'].includes(old.visibilityPolicy ?? '') ? old.visibilityPolicy as IamsarWs2Inputs['visibilityPolicy'] : 'not-selected',
            visibilityPolicyApprovedForNm: old.visibilityPolicyApprovedForNm ?? '',
            visibilityPolicyRationale: old.visibilityPolicyRationale ?? '',
          };
        }
        // Rekam kalkulasi terakhir (reload-safe): W draft tetap tampil, signature
        // menjadi dasar status Outdated. Nilai tidak valid diabaikan (fail-safe).
        if (parsed?.calculated && Number.isFinite(parsed.calculated.w) && Number(parsed.calculated.w) > 0
          && typeof parsed.calculated.signature === 'string' && parsed.calculated.signature
          && typeof parsed.calculated.caseRef === 'string' && typeof parsed.calculated.at === 'string') {
          calculated = {
            w: Number(parsed.calculated.w), signature: parsed.calculated.signature,
            caseRef: parsed.calculated.caseRef, at: parsed.calculated.at,
          };
        }
      } catch { /* invalid legacy state falls back to clean values */ }
    }
    return { inputs, calculated };
  });
  const linkedWeatherPolicy = inputs.weatherPolicyApprovedForSignature === weatherSignature
    && !!inputs.weatherPolicyRationale.trim() && inputs.weatherPolicyBand !== 'not-selected'
    ? inputs.weatherPolicyBand : '';
  // Pilihan altitude planner untuk kartu DRAFT (belum punya kolom Zta):
  // linked → zta.c{n}.r7 (sistem/Pusat Keputusan/planner), draft → inputs.altitudeFt.
  const effectiveAltitudeFt = altitudeFt || (platform !== 'marine' ? inputs.altitudeFt : '');
  // Fallback band N-7 dari kunci keputusan zta.weather (ekstraksi kasus/AI/
  // Pusat Keputusan) bila angin/sea state angka belum tersedia — tanpa ini
  // WS2 selalu "WEATHER REQUIRED" padahal hasil ekstraksi sudah ada.
  const ztaWeatherRaw = (linkedValues['zta.weather'] ?? '').trim().toLowerCase();
  const ztaWeatherBand = (['calm', 'moderate', 'severe'] as const).includes(ztaWeatherRaw as 'calm')
    ? ztaWeatherRaw as WeatherBandN7 : '';
  const weather = n7Candidate.conflict ? linkedWeatherPolicy : (n7Candidate.band || ztaWeatherBand);
  const weatherBand = weather;
  const weatherIsFromDecision = !n7Candidate.band && !!ztaWeatherBand;

  useEffect(() => {
    try { window.localStorage.setItem(storageKey, JSON.stringify({ inputs, calculated })); }
    catch { /* storage unavailable; live calculation remains available */ }
  }, [inputs, calculated, storageKey]);

  const resolution = useMemo(() => resolveWs2SweepWidth({
    platform,
    searchEnvironment,
    object: linkedObject ?? '',
    altitudeFt: effectiveAltitudeFt,
    visibilityNm,
    weather: weatherBand as WeatherBandN7 | '',
    speedKts: Number.isFinite(linkedSpeed) ? String(linkedSpeed) : '',
    fatigueAssessment: inputs.fatigueAssessment,
    surfaceN4ClassificationConfirmed: inputs.surfaceN4ClassificationConfirmed,
    surfaceN4ClassificationRationale: inputs.surfaceN4ClassificationRationale,
    visibilityPolicy: inputs.visibilityPolicy,
    visibilityPolicyApprovedForNm: inputs.visibilityPolicyApprovedForNm,
    visibilityPolicyRationale: inputs.visibilityPolicyRationale,
  }), [platform, linkedObject, searchEnvironment, effectiveAltitudeFt, visibilityNm, weatherBand, linkedSpeed, inputs.fatigueAssessment, inputs.surfaceN4ClassificationConfirmed, inputs.surfaceN4ClassificationRationale, inputs.visibilityPolicy, inputs.visibilityPolicyApprovedForNm, inputs.visibilityPolicyRationale]);

  // Konteks operasi (Case + Search Plan) — masuk ke signature sehingga perubahan
  // Case/Search Plan membatalkan validitas kalkulasi lama (bug fix butir 7).
  // Nilai linkage dihitung ulang DI SINIA (setelah memo resolution) — binding
  // pre-memo tidak boleh melintasi batas manual memo di luar deps-nya
  // (react-hooks/preserve-manual-memoization).
  const assignmentArea = assignmentSubAreaOf(sheet.asset);
  const isLinked = !!assignmentArea;
  const assignmentId = isLinked ? ws2AssignmentKeyOf(sheet.asset.id, assignmentArea) : '';
  const caseRef = `${linkedValues['id.caseNumber'] ?? ''}|${linkedValues['id.searchPlan'] ?? ''}`;
  const sourceSignature = ws2SourceSignature({
    platform,
    searchEnvironment,
    object: linkedObject ?? '',
    altitudeFt: effectiveAltitudeFt || '',
    visibilityNm,
    weather: weatherBand || '',
    speedKts: Number.isFinite(linkedSpeed) && linkedSpeed > 0 ? String(linkedSpeed) : '',
    caseRef,
  });
  const storedW = isLinked
    ? linkedValues[iamsarWs2WStoreKey(sheet.asset.id, assignmentArea)] ?? ''
    : calculated ? String(calculated.w) : '';
  const signatureChanged = !!calculated && calculated.signature !== sourceSignature;
  const cardStatus: Ws2CardStatus = ws2CardStatus({
    resolutionStatus: resolution.status, hasAssignment: isLinked, hasStoredW: !!storedW, signatureChanged,
  });

  // Rekam kalkulasi terakhir pada state kartu (reload-safe; dasar status Outdated).
  useEffect(() => {
    if (resolution.status !== 'ready') return;
    const next = { w: resolution.output.correctedSweepWidthNm, signature: sourceSignature, caseRef, at: new Date().toISOString() };
    setState((prev) => prev.calculated && prev.calculated.w === next.w
      && prev.calculated.signature === next.signature && prev.calculated.caseRef === next.caseRef
      ? prev : { ...prev, calculated: next });
  }, [resolution, sourceSignature, caseRef]);

  // Corrected Sweep Width W diteruskan ke kunci bersama Zta/L-1 HANYA setelah
  // kartu tertaut ke SRU Assignment (Linked). Kartu Draft menyimpan W pada
  // state kartunya sendiri — tidak ada tulisan ke Zta tanpa assignment.
  const assignmentWKey = isLinked ? iamsarWs2WStoreKey(sheet.asset.id, assignmentArea) : '';
  useEffect(() => {
    if (!assignmentWKey || !isLinked) return;
    const current = loadIamsarFormStore();
    const values = { ...current.values };
    const nextW = resolution.status === 'ready' ? String(resolution.output.correctedSweepWidthNm) : '';
    const metaKey = iamsarWs2MetaStoreKey(sheet.asset.id, assignmentArea);
    const metadata = resolution.status === 'ready' ? JSON.stringify({
      calculationId: `maritime:${sheet.asset.id}:${encodeURIComponent(assignmentArea)}:${resolution.output.table}:${nextW}`,
      source: 'MARITIME_WS2', assignmentId: `${sheet.asset.id}@${normalizedSruName(assignmentArea)}`,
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
  }, [assignmentWKey, resolution, sheet.asset, isLinked, assignmentArea]);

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
    'altitude-required': 'SEARCH ALTITUDE — diisi otomatis sistem dengan baris Tabel N-5/N-6 ber-W terbesar (rekomendasi tampil pada kartu); planner dapat menimpa lewat dropdown.',
    'weather-required': 'SOURCE NOT AVAILABLE — kondisi cuaca pencarian belum tersedia: isi zta.weather (ekstraksi kasus / Pusat Keputusan) atau angin & sea state pada Search Conditions.',
    'weather-review-required': `WEATHER_LOOKUP_REVIEW_REQUIRED — angin ${windKts ?? '—'} kt dan sea state ${seaM ?? '—'} m jatuh pada baris N-7 berbeda.`,
    'fatigue-required': 'FATIGUE — diisi otomatis sistem dengan "tidak signifikan" (ff 1.0, default IAMSAR); planner dapat menimpa lewat Set planner assessment.',
    'classification-required': 'KLASIFIKASI N-4 — dikonfirmasi otomatis sistem dengan rationale tercatat; planner dapat meninjau lewat tombol Review classification.',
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

  /** Pilihan altitude planner → kolom Zta assignment (baris sah Tabel N-5/N-6). */
  const setLinkedAltitude = (ft: string) => {
    if (assignmentColumnIndex < 0) return;
    const column = assignmentColumnIndex + 1;
    const current = loadIamsarFormStore();
    const values = { ...current.values };
    const key = `zta.c${column}.r7`;
    if (!ft) delete values[key]; else values[key] = ft;
    saveIamsarFormStore(withIamsarStoreEdited({ ...current, values }));
  };

  // REKOMENDASI ALTITUDE SISTEM (permintaan operator: "search altitude
  // harusnya bisa diatur oleh sistem, pengaturan yang ideal — user hanya
  // memilih rekomendasi dari sistem"): evaluasi Wu/fw/fv tiap baris sah
  // Tabel N-5/N-6 (500/1000/2000 ft) dengan data yang tersedia dan pilih
  // baris dengan Corrected Sweep Width (W) TERBESAR — deterministik.
  const altitudeRecommendation = useMemo(() => {
    if (platform === 'marine' || searchEnvironment !== 'maritime') return null;
    const baseInput = {
      platform,
      searchEnvironment: searchEnvironment as 'maritime' | 'land' | '',
      object: (linkedObject ?? '') as Ws2SearchObject | '',
      visibilityNm,
      weather: (n7Candidate.band || ztaWeatherBand) as WeatherBandN7 | '',
      speedKts: Number.isFinite(linkedSpeed) ? String(linkedSpeed) : '',
      fatigueAssessment: 'not-significant' as Ws2FatigueAssessment,
      surfaceN4ClassificationConfirmed: true,
      surfaceN4ClassificationRationale: 'system',
      // BUG (laporan operator "search altitude masih harus dipilih manual"):
      // memo lama tanpa policy visibilitas — visibilitas aktual di antara
      // kolom tabel (mis. 5,4 NM antara 5 dan 10 NM) membuat SETIAP baris
      // altitude kembali 'visibility-review-required' → tidak ada baris sah →
      // rekomendasi null → dropdown altitude tetap manual padahal kartu akan
      // memilih kolom bawah secara otomatis juga. Policy kolom KONSERVATIF
      // (bawah) dipakai di sini — keputusan yang sama dengan jalur
      // keputusan kartu (WS2_SYSTEM_VISIBILITY_RATIONALE), jadi rekomendasi
      // altitude dan kalkulasi kartu tidak pernah saling bertentangan.
      visibilityPolicy: 'lower' as IamsarWs2Inputs['visibilityPolicy'],
      visibilityPolicyApprovedForNm: visibilityNm,
      visibilityPolicyRationale: 'rekomendasi sistem (kolom visibilitas bawah — konservatif)',
    };
    const options = (['500', '1000', '2000'] as const).map((ft) => {
      const r = resolveWs2SweepWidth({ ...baseInput, altitudeFt: ft });
      return { ft, w: r.status === 'ready' ? r.output.correctedSweepWidthNm : null };
    });
    const valid = options.filter((o): o is { ft: '500' | '1000' | '2000'; w: number } => o.w !== null);
    if (valid.length === 0) return null;
    return valid.reduce((acc, a) => (a.w > acc.w ? a : acc));
  }, [platform, searchEnvironment, linkedObject, visibilityNm, n7Candidate.band, ztaWeatherBand, linkedSpeed]);

  // KEPUTUSAN KARTU DIISI OTOMATIS SISTEM (permintaan operator: "user tidak
  // perlu cari-cari nilai di table/kurva, semua harus berjalan otomatis"):
  // setiap keputusan planner yang MASIH KOSONG diisi default standar IAMSAR
  // oleh sistem dengan rationale tercatat — klasifikasi N-4, baris altitude
  // (rekomendasi W terbesar), kolom visibility konservatif, band N-7 terburuk,
  // fatigue tidak signifikan. Ketikan/keputusan planner TIDAK PERNAH ditimpa
  // (aturan b.2) — tombol keputusan di kartu tetap tersedia untuk review.
  useEffect(() => {
    if (searchEnvironment !== 'maritime') return;
    const st = resolution.status;
    if (st === 'ready') return;
    const handled = ['classification-required', 'altitude-required', 'fatigue-required', 'visibility-review-required', 'weather-review-required'];
    if (!handled.includes(st)) return;
    setState((prev) => {
      const cur = prev.inputs;
      const next = { ...cur };
      if (st === 'classification-required' && platform === 'marine' && !cur.surfaceN4ClassificationConfirmed) {
        next.surfaceN4ClassificationConfirmed = true;
        next.surfaceN4ClassificationRationale = WS2_SYSTEM_CLASSIFICATION_RATIONALE;
      }
      if (st === 'fatigue-required' && cur.fatigueAssessment === 'not-assessed') {
        next.fatigueAssessment = 'not-significant';
      }
      if (st === 'visibility-review-required' && visibilityNm
        && (cur.visibilityPolicy === 'not-selected' || cur.visibilityPolicyApprovedForNm !== visibilityNm)) {
        next.visibilityPolicy = 'lower';
        next.visibilityPolicyApprovedForNm = visibilityNm;
        next.visibilityPolicyRationale = WS2_SYSTEM_VISIBILITY_RATIONALE;
      }
      if (st === 'weather-review-required'
        && (cur.weatherPolicyBand === 'not-selected' || cur.weatherPolicyApprovedForSignature !== weatherSignature)) {
        const band = worseN7Band(windKts, seaM);
        if (band) {
          next.weatherPolicyBand = band;
          next.weatherPolicyApprovedForSignature = weatherSignature;
          next.weatherPolicyRationale = WS2_SYSTEM_WEATHER_RATIONALE;
        }
      }
      // Altitude kartu DRAFT — rekomendasi sistem (kartu ter-link ditulis ke
      // kolom Zta assignment di bawah, bukan ke state kartu).
      if (st === 'altitude-required' && platform !== 'marine' && assignmentColumnIndex < 0 && !cur.altitudeFt && altitudeRecommendation) {
        next.altitudeFt = altitudeRecommendation.ft;
      }
      if (next === cur) return prev;
      return { ...prev, inputs: next };
    });
    // Altitude kartu TER-LINK → kolom Zta assignment (zta.c{n}.r7) oleh sistem.
    if (st === 'altitude-required' && platform !== 'marine' && assignmentColumnIndex >= 0 && !altitudeFt && altitudeRecommendation) {
      setLinkedAltitude(altitudeRecommendation.ft);
    }
  }, [resolution.status, searchEnvironment, platform, visibilityNm, weatherSignature, windKts, seaM, assignmentColumnIndex, altitudeFt, altitudeRecommendation]);

  // FALLBACK ALTITUDE (bug laporan operator "search altitude masih belum
  // terisi"): efek di atas hanya berjalan saat status kartu tepat
  // 'altitude-required' — status lain yang diproses lebih dulu oleh resolver
  // (mis. 'speed-out-of-range' / review weather/visibility yang butuh keputusan
  // planner) membuat dropdown altitude tetap kosong padahal rekomendasi sistem
  // sudah tersedia. Efek ini mengisi altitude dari rekomendasi sistem kapan
  // pun nilainya KOSONG, apa pun status kartu — ketikan planner TIDAK PERNAH
  // ditimpa (hanya mengisi saat kosong).
  useEffect(() => {
    if (!altitudeRecommendation || platform === 'marine') return;
    if (assignmentColumnIndex >= 0) {
      if (!altitudeFt) setLinkedAltitude(altitudeRecommendation.ft);
      return;
    }
    setState((prev) => prev.inputs.altitudeFt ? prev : {
      ...prev,
      inputs: { ...prev.inputs, altitudeFt: altitudeRecommendation.ft },
    });
  }, [altitudeRecommendation, platform, assignmentColumnIndex, altitudeFt]);

  return (
    <div className="overflow-hidden rounded-xl border border-slate-300 bg-white shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-md bg-slate-900 px-2.5 py-1 text-[10px] font-bold text-white">IAMSAR · WS 2</span>
          <span className="text-[10px] font-bold text-slate-800">Sweep Width — {sheet.label}</span>
          <span title={WS2_CARD_STATUS_NOTES[cardStatus]} className={cn('rounded-md border px-2 py-1 text-[10px] font-extrabold uppercase', WS2_STATUS_BADGE[cardStatus])}>
            {WS2_CARD_STATUS_LABELS[cardStatus]}
          </span>
        </div>
        <IamsarEditionLine source="Vol II 2022 · Appendix N / L-3" />
      </div>
      <p className="border-b border-slate-100 bg-white px-4 py-1.5 text-[10px] text-slate-600">{WS2_CARD_STATUS_NOTES[cardStatus]}</p>

      <div className="grid gap-3 p-4 md:grid-cols-2">
        <section className="space-y-2 rounded-lg border border-slate-200 bg-slate-50/60 p-3">
          <h3 className="text-[10px] font-extrabold uppercase tracking-wide text-slate-700">SRU Assignment / Calculation Card</h3>
          <dl className="grid grid-cols-[minmax(9rem,auto)_1fr] gap-x-3 gap-y-1 text-xs">
            <dt className="text-slate-500">Call sign / SRU</dt><dd className="font-semibold text-slate-800">{sheet.asset?.name ?? sheet.label}</dd>
            <dt className="text-slate-500">Asset ID</dt><dd className="font-mono text-slate-800">{sheet.asset?.id ?? '—'}</dd>
            <dt className="text-slate-500">Facility type</dt><dd className="text-slate-800">{platform === 'marine' ? sheet.asset?.type ?? 'Surface facility' : platform}</dd>
            <dt className="text-slate-500">Search sub-area</dt><dd className="text-slate-800">{assignmentArea || '— (belum ditetapkan)'}{assignmentArea && isAutoSubArea(assignmentArea) && <span className="ml-1 rounded bg-slate-200 px-1 text-[10px] font-semibold text-slate-600" title="Designation dibuat otomatis oleh sistem karena SRU belum ditugaskan sub-area — keputusan planner (Pusat Keputusan App. L-23) menimpa nilai ini.">otomatis sistem</span>}</dd>
            <dt className="text-slate-500">Assignment ID</dt><dd className="font-mono text-slate-800">{assignmentId || '— (Draft — belum tertaut ke SRU Assignment)'}</dd>
            <dt className="text-slate-500">Konteks operasi</dt><dd className="text-slate-800">{linkedValues['id.caseNumber'] || 'Case belum terisi'} · {linkedValues['id.searchPlan'] || 'Search Plan belum terisi'}</dd>
            <dt className="text-slate-500">Search environment</dt><dd>
              <select aria-label="Search environment for this assignment" className="h-7 rounded border border-slate-300 bg-white px-2 text-xs" value={searchEnvironment}
                onChange={(event) => setSearchEnvironment(event.target.value as 'maritime' | 'land' | '')}>
                <option value="">Select environment</option><option value="maritime">Maritime</option><option value="land">Land</option>
              </select>
              {environmentIsAuto && <span className="ml-1 text-[10px] text-emerald-700" title="Ditentukan otomatis oleh sistem dari koordinat datum (deteksi laut/darat garis pantai Natural Earth 1:50m) — koreksi planner menimpa.">otomatis dari koordinat datum</span>}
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
            <dt className="text-slate-500">Search object</dt><dd className="font-semibold text-slate-800">{linkedObject ? (<>{linkedObjectLabel}{(rawObject && rawObject !== linkedObjectLabel) && <span className="ml-1 rounded bg-amber-100 px-1 text-[10px] font-bold text-amber-900" title={`Objek kasus "${rawObject}" dipetakan sistem ke kategori tabel udara terdekat di sisi kecil (konservatif, Wu lebih kecil — cakupan terjamin). Padanan kategori: ${linkedObjectLabel}. Planner dapat menimpa lewat Datum/Case Data.`}>padanan {platform === 'marine' ? 'N-4' : 'N-5/N-6'}</span>}{linkedObject && formStore.aiFilled?.['id.searchObject'] && <span className="ml-1 rounded bg-sky-100 px-1 text-[10px] font-bold text-sky-800" title={`Hasil ekstraksi AI Asisten (${formStore.aiFilled['id.searchObject']})`}>AI</span>}</>) : rawObject ? `${rawObject} — category unavailable` : 'Not available'}</dd>
            <dt className="text-slate-500">Visibility (actual)</dt><dd className="text-slate-800">{visibilityNm ? `${visibilityNm} NM` : 'Not available'}{visibilityNm && formStore.aiFilled?.['zta.visNm'] && <span className="ml-1 rounded bg-sky-100 px-1 text-[10px] font-bold text-sky-800" title={`Hasil ekstraksi AI Asisten dari soal kasus (${formStore.aiFilled['zta.visNm']})`}>AI</span>}</dd>
            {platform !== 'marine' && <><dt className="text-slate-500">Search altitude</dt><dd>
              {assignmentColumnIndex >= 0 ? (
                <select aria-label="Search altitude for this assignment" className="h-7 rounded border border-slate-300 bg-white px-2 text-xs" value={altitudeFt}
                  onChange={(event) => setLinkedAltitude(event.target.value)}>
                  <option value="">Select altitude (N-5/N-6)</option>
                  <option value="500">500 ft</option>
                  <option value="1000">1000 ft</option>
                  <option value="2000">2000 ft</option>
                </select>
              ) : (
                <select aria-label="Search altitude (draft card)" className="h-7 rounded border border-slate-300 bg-white px-2 text-xs" value={inputs.altitudeFt}
                  onChange={(event) => setInput('altitudeFt', event.target.value as IamsarWs2Inputs['altitudeFt'])}>
                  <option value="">Select altitude (N-5/N-6)</option>
                  <option value="500">500 ft</option>
                  <option value="1000">1000 ft</option>
                  <option value="2000">2000 ft</option>
                </select>
              )}
              {altitudeRecommendation && (
                <span className="ml-1 rounded bg-emerald-100 px-1 text-[10px] font-bold text-emerald-800" title="Rekomendasi sistem: baris Tabel N-5/N-6 dengan Corrected Sweep Width (W) terbesar untuk SRU yang tersedia — diterapkan otomatis; planner dapat menimpa lewat dropdown.">
                  rekomendasi sistem: {altitudeRecommendation.ft} ft (W terbesar)
                </span>
              )}
              <span className="ml-1 text-[10px] text-slate-500">diatur sistem (baris W terbesar) — planner dapat menimpa</span>
            </dd></>}
            {platform !== 'marine' && searchEnvironment === 'maritime' && <><dt className="text-slate-500">Weather (Table N-7)</dt><dd className="text-slate-800">{weatherBand ? `${weatherBand}${weatherIsFromDecision ? ' — dari keputusan zta.weather (ekstraksi kasus/Pusat Keputusan)' : ' — dari angin/sea state'}` : 'Not available'}</dd></>}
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
            <div className={cn('rounded border p-2 text-xs', resolution.status === 'ready' ? 'border-emerald-300 bg-emerald-50' : storedW && cardStatus === 'outdated' ? 'border-rose-300 bg-rose-50' : 'border-emerald-200 bg-emerald-50/50')}>
              <div className="text-[10px] text-emerald-800">Corrected Sweep Width (W)</div>
              {resolution.status === 'ready'
                ? <div className="font-mono text-base font-extrabold text-emerald-900">{resolution.output.correctedSweepWidthNm.toFixed(2)} NM</div>
                : cardStatus === 'outdated'
                  ? <div className="font-mono text-base font-extrabold text-rose-900" title="Data sumber berubah sejak perhitungan terakhir — kalkulasi ulang diperlukan">{storedW} NM · Outdated</div>
                  : <div className="font-mono text-base font-extrabold text-emerald-900/60">Pending</div>}
            </div>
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
  const { store: envStore, results: envResults } = useIamsarFormStoreLive();

  // SEARCH ENVIRONMENT OTOMATIS DARI KOORDINAT DATUM (permintaan operator:
  // "user masih harus memilih — harusnya otomatis ditentukan dari koordinat
  // datum pada peta, laut atau darat"): bila `zta.searchEnvironment` masih
  // kosong, sistem mendeteksi laut/darat dari garis pantai Natural Earth
  // 1:50m (point-in-polygon) dan mengisi environment. Provenance dicatat
  // pada `zta.searchEnvironment.source`. Keputusan planner/ekstraksi (nilai
  // sudah ada) TIDAK pernah ditimpa.
  // BUG ALUR PRODUKSI (laporan operator "search environment masih manual"):
  // efek lama hanya membaca kunci mentah `lat`/`lng` (A.3 worksheet Datum) —
  // pada kasus pesawat/helikopter (PK-TAL), A.3 KOSONG karena LKP diturunkan
  // engine dari worksheet ADW (B.14 titik akhir glide / A.2 posisi insiden)
  // dan datum G.1/G.2 dihitung engine — akibatnya deteksi tidak pernah jalan
  // dan dropdown environment (serta rantai altitude otomatis yang syaratkan
  // environment) tetap manual. Kini posisi acuan berjenjang:
  //   A.3 (lat/lng) → ADW A.2 (adw.A.2-lat/lng) → titik datum engine
  //   (tengah G.1–G.2) — sumber yang sama dengan engine (fail-closed).
  // Kolom assignment `zta.c{n}.searchEnvironment` yang masih kosong ikut
  // diisi nilai terdeteksi (provenance global dicatat) supaya kartu WS2
  // per-assignment langsung menunjuk environment yang benar tanpa pilihan
  // manual — nilai planner pada kolom itu tetap menang (tidak ditimpa).
  useEffect(() => {
    const existing = (envStore.values['zta.searchEnvironment'] ?? '').trim();
    if (existing) return;
    const lat = parseDegText(envStore.values['lat'] ?? '')
      ?? parseDegText(envStore.values['adw.A.2-lat'] ?? '');
    const lng = parseDegText(envStore.values['lng'] ?? '')
      ?? parseDegText(envStore.values['adw.A.2-lng'] ?? '');
    let detected: ReturnType<typeof detectLkpEnvironment> = null;
    let originText = 'koordinat A.3 / ADW A.2 worksheet Datum';
    if (lat !== null && lng !== null) {
      detected = detectLkpEnvironment(lat, lng);
    }
    if (!detected && envResults?.datum?.datumLeft || !detected && envResults?.datum?.datumRight) {
      const l = envResults?.datum?.datumLeft ?? null;
      const r = envResults?.datum?.datumRight ?? null;
      const midLat = l && r ? (l.lat + r.lat) / 2 : (l ?? r)!.lat;
      const midLng = l && r ? (l.lng + r.lng) / 2 : (l ?? r)!.lng;
      detected = detectLkpEnvironment(midLat, midLng);
      originText = 'titik datum engine (tengah G.1–G.2)';
    }
    if (!detected) return;
    const environment = detected === 'laut' ? 'maritime' : 'land';
    const current = loadIamsarFormStore();
    const values = {
      ...current.values,
      'zta.searchEnvironment': environment,
      'zta.searchEnvironment.source': `AUTO_DETECTED: ${originText} terdeteksi di ${detected === 'laut' ? 'LAUT' : 'DARAT'} (garis pantai Natural Earth 1:50m)`,
    };
    // Propagasi ke kolom assignment yang masih kosong (kartu WS2 per-SRU
    // membaca zta.c{n}.searchEnvironment lebih dulu — tanpa ini dropdown
    // kartu tetap "Select environment" meski global sudah terdeteksi).
    for (const column of envResults?.zta?.columns ?? []) {
      if (!column.allocation) continue;
      const idx = envResults.zta!.columns.indexOf(column) + 1;
      const key = `zta.c${idx}.searchEnvironment`;
      if (!(values[key] ?? '').trim()) values[key] = environment;
    }
    saveIamsarFormStore(withIamsarStoreEdited({ ...current, values }));
  }, [envStore, envResults]);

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
      else window.alert(`Nilai kasus diarahkan ke sumber bersama. WS2 belum membuat kartu untuk “${data.sruName || 'SRU tanpa nama'}” karena SRU tersebut belum terdaftar pada Asset Allocation. Tambahkan SRU pada Asset Allocation terlebih dahulu — kartu draft dibuat otomatis tanpa menunggu Search Sub-area.`);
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
        // Bug fix butir 8: kartu kosong hanya bila BENAR-BENAR belum ada SRU pada
        // Asset Allocation (draft kartu dibuat otomatis untuk setiap SRU yang ada).
        <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 p-4 text-xs text-slate-600">
          <p className="font-bold text-slate-800">Belum ada SRU yang dapat diproses menjadi calculation card WS 2.</p>
          <p className="mt-1">Asset Allocation untuk Case dan Search Plan aktif belum memuat SRU. Pilih/tambahkan SRU pada Asset Allocation (udara atau laut) — calculation card WS 2 dibuat otomatis sebagai <b>Draft</b> tanpa menunggu Search Sub-area, dan menjadi <b>Linked</b> ketika SRU Assignment terbentuk.</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <IamsarTabLink tab="asset-allocation-udara" label="Asset Allocation — Udara" />
            <IamsarTabLink tab="asset-allocation-laut" label="Asset Allocation — Laut" />
          </div>
        </div>
      )}
      <p className="px-1 text-[10px] text-slate-500">Calculation card dibuat otomatis (Draft) untuk setiap SRU pada Asset Allocation — tanpa menunggu Search Sub-area. Ketika SRU Assignment terbentuk, kartu draft yang sudah ada ditautkan ke Assignment ID (upsert, tanpa duplikat); assignment berbeda untuk aset yang sama memiliki calculation state terpisah sesuai Assignment ID.</p>
    </div>
  );
}
