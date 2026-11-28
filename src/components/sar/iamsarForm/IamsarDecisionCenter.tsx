'use client';

import { useEffect, useMemo, useState } from 'react';
import { Bell, Check, MapPinned, Trash2 } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { emitIamsarAiFieldUpdate } from '@/lib/sar/iamsarAiBridge';
import { buildIamsarMapOverlay } from '@/lib/sar/iamsarMapOverlay';
import {
  buildIamsarResults,
  iamsarSearchObjectLatText,
  type IamsarFormStore,
} from '@/lib/sar/iamsarFormState';
import { parseDegText } from '@/lib/sar/iamsarWs1State';
import { bearingDeg, project } from '@/lib/sar/geo';
import { getIamsarPatternInfo, recommendIamsarSearchPatterns, type IamsarPatternFit } from '@/methods/iamsar/patternsN';
import { useIamsarFormStoreLive } from '@/lib/sar/useIamsarFormStoreLive';
import { useIamsarAssetAllocSnapshot } from '@/lib/sar/useIamsarAssetAllocSnapshot';
import {
  applyIamsarPatternInputPatch,
  iamsarLkpDatumBearing,
  IAMSAR_PATTERN_CLEAN_INPUTS,
  type GeometricCode,
  type IamsarPatternInputs,
} from '@/lib/sar/iamsarPatternState';
import { iamsarHemisphereFromLatitude } from '@/methods/iamsar/engine/wcK26';
import type { SruAssetInput } from '@/lib/sar/assetAllocation';
import { toast } from 'sonner';
import { EMPTY_IAMSAR_OPERATION_GROUP, IAMSAR_COORDINATED_PATTERN_METHODS, IAMSAR_OPERATION_GROUP_CHANGED_EVENT, IAMSAR_OPERATION_GROUP_KEY, sanitizeIamsarOperationGroup, validateIamsarCsc, validateIamsarMultiUnit, validateIamsarPolygon, validateIamsarSubAreas, validateZoneIntersections, type IamsarCoordinatedPatternMethod, type IamsarOperationGroup } from '@/methods/iamsar/multiUnit';
import { readIamsarAssetAllocPersist, writeIamsarAssetAllocPersist } from '@/lib/sar/iamsarAssetAllocStore';
import { emptyAssetPatternPlan } from '@/methods/iamsar/assetPattern';
import type { IamsarAssetPatternPlan } from '@/methods/iamsar/assetPattern';
import {
  buildIamsarAutoFillSuggestions,
  recommendCoordinatedMethod,
  type IamsarAutoFillAssetEntry,
} from '@/methods/iamsar/decisionAutoFill';

const FIELD_LABELS: Record<string, string> = {
  'ea.datumKind': 'Jenis Datum (datum distribution — IAMSAR App. L)',
  'ea.fsMode': 'Search conditions (kondisi sweep width — Figure N)',
  'ea.orientation': 'Search Area Orientation (°T)',
  'ea.areaShape': 'Bentuk search area untuk posisi menyebar (App. L-12)',
  'ea.ext': 'Datum line extension (perpanjangan datum line)',
  'ea.extEnd': 'Ujung datum line yang diperpanjang',
  'map.domain': 'Peta utama yang ingin digunakan',
  'pattern-code': 'Pilih search pattern (IAMSAR Vol II §5.5)',
};

// Nama pola memakai ISTILAH ASLI IAMSAR Manual Vol II §5.5 (tidak
// diterjemahkan) — satu sumber dengan katalog engine patternsN.ts dan
// worksheet Search Pattern (tab IAMSAR Manual).
const PATTERN_OPTIONS: Array<{ value: GeometricCode; label: string }> = (['PS', 'CS', 'SS', 'VS', 'CSC'] as GeometricCode[]).map((code) => ({
  value: code,
  label: `${code} — ${getIamsarPatternInfo(code).name}`,
}));

// Default komunikasi on-scene berdasar IAMSAR Manual (on-scene frequency
// 123.1 MHz untuk aircraft; VHF Ch 16 koordinasi awal maritime). Sistem
// mengisi duluan — planner cukup memverifikasi/mengubah bila perlu.
const IAMSAR_DEFAULT_PRIMARY_CHANNEL = '123.1 MHz (on-scene aircraft) / VHF Ch 16 (surface)';
const IAMSAR_DEFAULT_SITREP_SCHEDULE = 'Progress SITREP setiap 30 menit atau saat ada perubahan signifikan';

type AssetEntry = IamsarAutoFillAssetEntry;

/** SIMPLIFIKASI (permintaan operator): terapkan default terhitung ke Operation
 *  Group sebelum dialog ditampilkan — metode koordinasi yang belum ditetapkan
 *  diisi rekomendasi sistem, kanal komunikasi & SITREP dari default IAMSAR,
 *  parameter CSC dari Alokasi Aset + geometri pola kapal + kecepatan kapal
 *  teoritis Vs = (S × Va)/(L + S) (IAMSAR §5.5.13). Nilai terisi HANYA bila
 *  masih kosong — keputusan planner tidak pernah ditimpa. */
function withComputedMultiUnitDefaults(group: IamsarOperationGroup, assetEntries: AssetEntry[], patternCode: string, aircraftFinalSnm = 0): IamsarOperationGroup {
  const next: IamsarOperationGroup = { ...group };
  if (group.mode === 'multi' && !(IAMSAR_COORDINATED_PATTERN_METHODS as readonly string[]).includes(group.method)) {
    const recommendation = recommendCoordinatedMethod(assetEntries, patternCode);
    if (recommendation) next.method = recommendation.method;
  }
  next.primaryChannel = group.primaryChannel || IAMSAR_DEFAULT_PRIMARY_CHANNEL;
  next.sitrepSchedule = group.sitrepSchedule || IAMSAR_DEFAULT_SITREP_SCHEDULE;
  const aircraft = assetEntries.find(({ domain }) => domain === 'udara');
  const vessel = assetEntries.find(({ domain }) => domain === 'laut');
  if (!next.cscAircraftTasKts && aircraft?.asset.searchSpeedKts) next.cscAircraftTasKts = aircraft.asset.searchSpeedKts;
  if (!next.cscPlannedVesselSpeedKts && vessel) {
    // Kecepatan kapal CSC = kecepatan teoritis IAMSAR §5.5.13 Vs = (S × Va)/(L + S);
    // fallback kecepatan cari kapal bila S/L belum dapat dihitung.
    const vaKts = aircraft?.asset.searchSpeedKts || 0;
    const trackLengthNm = Number(vessel.plan?.lengthNm) || 0;
    if (vaKts > 0 && aircraftFinalSnm > 0 && trackLengthNm > 0) {
      next.cscPlannedVesselSpeedKts = Math.round(((aircraftFinalSnm * vaKts) / (trackLengthNm + aircraftFinalSnm)) * 1000) / 1000;
    } else if (vessel.asset.searchSpeedKts) {
      next.cscPlannedVesselSpeedKts = vessel.asset.searchSpeedKts;
    }
  }
  if (!next.cscVesselTrackStart && vessel?.plan?.center) {
    next.cscVesselTrackStart = vessel.plan.center;
    const lengthNm = Number(vessel.plan.lengthNm) || 0;
    const orientationDeg = Number(vessel.plan.orientationDeg) || 0;
    if (lengthNm > 0 && orientationDeg > 0) next.cscVesselTrackEnd = project(vessel.plan.center, orientationDeg, lengthNm);
  }
  return next;
}

/** Badge kesesuaian pola terhitung (IAMSAR §5.5) untuk chips rekomendasi. */
const PATTERN_FIT_BADGE: Record<IamsarPatternFit, { label: string; className: string }> = {
  recommended: { label: 'Recommended', className: 'border-emerald-300 bg-emerald-100 text-emerald-900' },
  suitable: { label: 'Suitable', className: 'border-sky-300 bg-sky-100 text-sky-900' },
  'less-suitable': { label: 'Less suitable', className: 'border-slate-300 bg-slate-100 text-slate-600' },
};

// Keputusan yang BENAR-BENAR milik dialog ini. Field tertaut tidak masuk
// daftar (permintaan operator — hapus keputusan yang tidak perlu):
//  - lw.entry / lw.errSub → dipilih di card AI Asisten (objek dicari);
//  - wc.hemi → otomatis dari lintang Search Object (Figure N-1, Datum worksheet);
//  - twc.path → default 'computed' (gunakan hasil hitung);
//  - ea.c1.s → Track Spacing (S) ditentukan di EA Worksheet Appendix L-7 Line 10.
const WORKSHEET_DECISION_KEYS = [
  'ea.datumKind', 'ea.fsMode', 'ea.orientation', 'ea.areaShape', 'ea.ext', 'ea.extEnd', 'map.domain',
];

const INPUT_CLASS = 'mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-100';

function readPatternInputs(): IamsarPatternInputs {
  try {
    const parsed = JSON.parse(window.localStorage.getItem('sar.iamsar.pattern.v1') ?? '{}') as {
      inputs?: Partial<IamsarPatternInputs>;
    };
    return { ...IAMSAR_PATTERN_CLEAN_INPUTS, ...(parsed.inputs ?? {}) };
  } catch {
    return { ...IAMSAR_PATTERN_CLEAN_INPUTS };
  }
}

function SelectField({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: Array<{ value: string; label: string }>;
}) {
  return (
    <label className="block text-xs font-semibold text-slate-700">
      {label}
      <select className={INPUT_CLASS} value={value} onChange={(event) => onChange(event.target.value)}>
        <option value="">Pilih salah satu…</option>
        {options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
      </select>
    </label>
  );
}

function NumberField({
  label,
  value,
  onChange,
  step = 'any',
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  step?: string;
}) {
  return (
    <label className="block text-xs font-semibold text-slate-700">
      {label}
      <input className={INPUT_CLASS} type="number" min="0" step={step} value={value} onChange={(event) => onChange(event.target.value)} />
    </label>
  );
}

function assetKey(domain: 'udara' | 'laut', asset: SruAssetInput) {
  return `${domain}:${asset.id}`;
}

type UserActionNotification = {
  id: string;
  question: string;
};

export default function IamsarDecisionCenter() {
  const [open, setOpen] = useState(false);
  const { store, results } = useIamsarFormStoreLive();
  const assetAlloc = useIamsarAssetAllocSnapshot();
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [patternDraft, setPatternDraft] = useState<IamsarPatternInputs>(IAMSAR_PATTERN_CLEAN_INPUTS);
  const [assetSelection, setAssetSelection] = useState('');
  const [status, setStatus] = useState('');
  const [multiGroup, setMultiGroup] = useState<IamsarOperationGroup>(EMPTY_IAMSAR_OPERATION_GROUP);
  const [unitEdits, setUnitEdits] = useState<Record<string, Pick<IamsarAssetPatternPlan, 'callSign' | 'searchAltitudeM' | 'arrivalTime' | 'commenceTime' | 'searchSequence' | 'searchRole'>>>({});
  // Koreksi manual orientasi area — hanya aktif dengan alasan tercatat
  // (permintaan operator: otomatis per jenis datum, manual harus ber-alasan).
  const [orientationOverride, setOrientationOverride] = useState(false);
  const [orientationReason, setOrientationReason] = useState('');
  // AUTO-FILL (permintaan operator): log isian yang diisi otomatis sistem
  // (tampil pada notifikasi keputusan) + patch rencana per SRU dari tombol
  // "selesaikan otomatis" pada notifikasi. Nilai planner TIDAK ditimpa.
  const [autoFilledLog, setAutoFilledLog] = useState<string[]>([]);
  const [planPatches, setPlanPatches] = useState<Record<string, Partial<IamsarAssetPatternPlan>>>({});
  const [assetPatchState, setAssetPatchState] = useState<Record<string, { assignedSubArea: string }>>({});

  const sruOptions = useMemo(() => ([
    ...(assetAlloc.udara?.assets ?? []).map((asset) => ({ domain: 'udara' as const, asset })),
    ...(assetAlloc.laut?.assets ?? []).map((asset) => ({ domain: 'laut' as const, asset })),
  ]), [assetAlloc]);

  useEffect(() => {
    const refreshPattern = () => setPatternDraft(readPatternInputs());
    refreshPattern();
    window.addEventListener('sar:iamsar-pattern-changed', refreshPattern);
    return () => window.removeEventListener('sar:iamsar-pattern-changed', refreshPattern);
  }, []);

  useEffect(() => {
    const savedAssetRef = readPatternInputs().assetRef ?? '';
    if (sruOptions.some(({ domain, asset }) => assetKey(domain, asset) === savedAssetRef)) {
      setAssetSelection(savedAssetRef);
    }
  }, [sruOptions]);

  const openDialog = () => {
    const currentPattern = readPatternInputs();
    const values: Record<string, string> = {};
    for (const key of WORKSHEET_DECISION_KEYS) values[key] = store.values[key] ?? '';
    values['ea.areaShapeConfirmed'] = store.values['ea.areaShapeConfirmed'] ?? '';
    // Track spacing pola mengikuti S worksheet EA (Appendix L-7, Line 10) —
    // bukan keputusan dialog. Kecepatan tetap dari SRU/worksheet alokasi.
    if (Number(store.values['ea.c1.s']) > 0) currentPattern.trackSpacingNm = store.values['ea.c1.s'];
    if ((currentPattern.orientationDeg === '0' || currentPattern.orientationDeg === '') && store.values['ea.orientation']) {
      currentPattern.orientationDeg = store.values['ea.orientation'];
    }
    setDraft(values);
    setPatternDraft(currentPattern);
    const airPersist = readIamsarAssetAllocPersist('udara'); const seaPersist = readIamsarAssetAllocPersist('laut');
    const assetEntries: AssetEntry[] = [
      ...airPersist.assets.map((asset) => ({ asset, plan: airPersist.plansByAsset?.[asset.id] ?? null, domain: 'udara' as const, depTime: airPersist.depTimeByAsset?.[asset.id] ?? '' })),
      ...seaPersist.assets.map((asset) => ({ asset, plan: seaPersist.plansByAsset?.[asset.id] ?? null, domain: 'laut' as const, depTime: seaPersist.depTimeByAsset?.[asset.id] ?? '' })),
    ];
    // SIMPLIFIKASI: sistem mengisi duluan — call sign dari nama aset, search
    // sequence urut daftar SRU, role dari domain; user tinggal mengubah bila
    // perlu (nilai tersimpan apa adanya saat Simpan).
    let sequence = 0;
    setUnitEdits(Object.fromEntries(assetEntries.map(({ asset, plan, domain }) => {
      sequence += 1;
      return [asset.id, {
        callSign: plan?.callSign || asset.name,
        searchAltitudeM: plan?.searchAltitudeM ?? 0,
        arrivalTime: plan?.arrivalTime ?? '',
        commenceTime: plan?.commenceTime ?? '',
        searchSequence: plan?.searchSequence || sequence,
        searchRole: plan?.searchRole || (domain === 'udara' ? 'visual' : 'surface'),
      } as NonNullable<typeof unitEdits[string]>];
    })));
    // Operation Group: prefill keputusan yang bisa dihitung sistem (metode
    // koordinasi direkomendasikan dari komposisi SRU, kanal & SITREP default
    // IAMSAR, parameter CSC dari aset/pola kapal + Vs teoritis §5.5.13) — lihat
    // withComputedMultiUnitDefaults.
    const aircraftEntryForS = assetEntries.find(({ domain }) => domain === 'udara');
    const aircraftSnmForCsc = (() => {
      const col = aircraftEntryForS?.plan?.eaColumn || 1;
      const value = Number(store.values[`ea.c${col}.s`]) || Number(store.values['ea.c1.s']) || 0;
      return value > 0 ? value : 0;
    })();
    let loadedGroup = EMPTY_IAMSAR_OPERATION_GROUP;
    try { loadedGroup = sanitizeIamsarOperationGroup(JSON.parse(window.localStorage.getItem(IAMSAR_OPERATION_GROUP_KEY) ?? 'null')); }
    catch { loadedGroup = EMPTY_IAMSAR_OPERATION_GROUP; }
    setMultiGroup(withComputedMultiUnitDefaults(loadedGroup, assetEntries, currentPattern.code, aircraftSnmForCsc));
    setOrientationOverride(false); setOrientationReason('');
    setPlanPatches({});
    setAssetPatchState({});
    setAutoFilledLog([]);
    setAssetSelection(sruOptions.some(({ domain, asset }) => assetKey(domain, asset) === currentPattern.assetRef)
      ? currentPattern.assetRef ?? ''
      : '');
    setStatus('');
    setOpen(true);
  };

  useEffect(() => {
    const open = () => openDialog();
    window.addEventListener('sar:iamsar-open-decisions', open);
    return () => window.removeEventListener('sar:iamsar-open-decisions', open);
  // Dialog open action snapshots current form and SRU data.
  }, [store, sruOptions]);

  const coordinatedAssetEntries = useMemo<AssetEntry[]>(() => {
    const air = readIamsarAssetAllocPersist('udara'); const sea = readIamsarAssetAllocPersist('laut');
    return [
      ...air.assets.map((asset) => ({ asset, plan: air.plansByAsset?.[asset.id] ?? null, domain: 'udara' as const, depTime: air.depTimeByAsset?.[asset.id] ?? '' })),
      ...sea.assets.map((asset) => ({ asset, plan: sea.plansByAsset?.[asset.id] ?? null, domain: 'laut' as const, depTime: sea.depTimeByAsset?.[asset.id] ?? '' })),
    ];
  // Recompute saat dialog dibuka atau alokasi aset berubah.
  }, [assetAlloc, open]);
  const coordinatedRecommendation = useMemo(() => recommendCoordinatedMethod(coordinatedAssetEntries, patternDraft.code), [coordinatedAssetEntries, patternDraft.code]);

  // === SARAN AUTO-FILL (ketentuan IAMSAR + worksheet lain + data kasus AI)
  // — dihitung dari kondisi TERKINI; hanya field KOSONG yang disarankan.
  // Dipakai tombol "Isi otomatis", chip saran per field, dan tombol pada
  // notifikasi keputusan; setiap saran membawa alasan + referensi IAMSAR.
  const autoSuggestions = useMemo(() => {
    const airPersist = readIamsarAssetAllocPersist('udara');
    const seaPersist = readIamsarAssetAllocPersist('laut');
    const groupConfigured = (() => {
      try { return Boolean(JSON.parse(window.localStorage.getItem(IAMSAR_OPERATION_GROUP_KEY) ?? 'null')); }
      catch { return false; }
    })();
    const primaryPersist = airPersist.assets.length > 0 ? airPersist : seaPersist;
    return buildIamsarAutoFillSuggestions({
      store,
      results,
      entries: coordinatedAssetEntries,
      persistCsp: primaryPersist.csp ?? null,
      persistExit: primaryPersist.exitPoint ?? null,
      operationGroupConfigured: groupConfigured,
      coordinatedMethod: multiGroup.mode === 'multi' ? multiGroup.method : '',
    });
  }, [store, results, coordinatedAssetEntries, multiGroup.mode, multiGroup.method]);

  /** Terapkan satu saran ke draft dialog + catat pada log auto-fill. */
  const applyAutoDecision = (suggestion: { key: string; value: string; label: string; reason: string; reference: string }) => {
    updateDraft(suggestion.key, suggestion.value);
    if (suggestion.key === 'ea.datumKind') {
      updateDraft('ea.orientation', '');
      setOrientationOverride(false);
      setOrientationReason('');
    }
    setAutoFilledLog((prev) => [...prev, `${suggestion.label} — ${suggestion.reason} (${suggestion.reference})`]);
  };

  /** Tombol "Isi otomatis": terapkan SEMUA saran untuk isian yang kosong. */
  const applyAutoFillAll = () => {
    const applied: string[] = [];
    const next = { ...draft };
    for (const suggestion of autoSuggestions.decisions) {
      if (!(next[suggestion.key] ?? '').trim()) {
        next[suggestion.key] = suggestion.value;
        applied.push(`${suggestion.label} — ${suggestion.reason} (${suggestion.reference})`);
      }
    }
    if ((next['ea.datumKind'] ?? '') !== draft['ea.datumKind']) {
      next['ea.orientation'] = '';
      setOrientationOverride(false);
      setOrientationReason('');
    }
    // Konfirmasi bentuk area leeway: penyimpanan lewat Pusat Keputusan adalah
    // tindakan planner (bentuk dipilih dari aturan DD vs 4E — App. L-12).
    if ((next['ea.datumKind'] ?? '') === 'leeway' && (next['ea.areaShape'] ?? '').trim() !== ''
      && (next['ea.areaShapeConfirmed'] ?? '') !== 'ya') {
      next['ea.areaShapeConfirmed'] = 'ya';
      applied.push('Bentuk area leeway dikonfirmasi lewat Pusat Keputusan (Fig L-2/L-3).');
    }
    setDraft(next);
    if (autoSuggestions.patternOrientationDeg && !(Number(patternDraft.orientationDeg) > 0)) {
      updatePattern('orientationDeg', String(autoSuggestions.patternOrientationDeg.value));
      applied.push(`Pattern orientation ${autoSuggestions.patternOrientationDeg.value}°T — ${autoSuggestions.patternOrientationDeg.source}`);
    }
    if (autoSuggestions.turnDirection && !patternDraft.turnDirection) {
      updatePattern('turnDirection', autoSuggestions.turnDirection.value);
      applied.push(`Turn direction ${autoSuggestions.turnDirection.value} — ${autoSuggestions.turnDirection.reason}`);
    }
    if (patternDraft.code === 'VS' && autoSuggestions.vsSector) {
      const sector = autoSuggestions.vsSector;
      if (!(Number(patternDraft.sectorAngleDeg) > 0)) updatePattern('sectorAngleDeg', String(sector.sectorAngleDeg));
      if (!(Number(patternDraft.sectorLegLengthNm) > 0)) updatePattern('sectorLegLengthNm', String(sector.sectorLegLengthNm));
      if (!(Number(patternDraft.sectorLegCount) >= 3)) updatePattern('sectorLegCount', String(sector.sectorLegCount));
      applied.push(`VS sector ${sector.sectorAngleDeg}° / 3 leg / ${sector.sectorLegLengthNm} NM — ${sector.reason}`);
    }
    if (autoSuggestions.sruSelection && !assetSelection) {
      setAssetSelection(autoSuggestions.sruSelection.value);
      applied.push(`SRU pola tunggal = ${autoSuggestions.sruSelection.value} — ${autoSuggestions.sruSelection.reason}`);
    }
    if (autoSuggestions.groupMode) {
      const mode = autoSuggestions.groupMode.value;
      // Rekomendasi metode dihitung DI LUAR updater (React strict mode
      // double-invoke → hindari efek samping dalam updater).
      let nextMethod: IamsarOperationGroup['method'] | null = null;
      if (mode === 'multi' && !(IAMSAR_COORDINATED_PATTERN_METHODS as readonly string[]).includes(multiGroup.method)) {
        const recommendation = recommendCoordinatedMethod(coordinatedAssetEntries, patternDraft.code);
        if (recommendation) {
          nextMethod = recommendation.method as IamsarOperationGroup['method'];
          applied.push(`Metode koordinasi ${recommendation.method} — ${recommendation.reason}`);
        }
      }
      setMultiGroup((prev) => nextMethod ? { ...prev, mode, method: nextMethod } : { ...prev, mode });
      applied.push(`Mode rencana ${mode} — ${autoSuggestions.groupMode.reason}`);
    }
    setAutoFilledLog((prev) => [...prev, ...applied]);
    if (applied.length === 0) {
      setStatus('Tidak ada isian kosong yang dapat diisi otomatis — sumber data (worksheet/Alokasi Aset) belum tersedia atau sudah diisi planner.');
    }
  };

  /** Tombol "selesaikan otomatis" pada notifikasi keputusan. */
  const resolveNotification = (id: string): { label: string; run: () => void } | null => {
    if (id.startsWith('assignment:')) {
      const assetId = id.slice('assignment:'.length);
      const patchSuggestion = autoSuggestions.assetPatches.find((item) => item.assetId === assetId);
      if (!patchSuggestion) return null;
      return {
        label: `Bagi otomatis → ${patchSuggestion.patch.assignedSubArea}`,
        run: () => {
          setAssetPatchState((prev) => ({ ...prev, [assetId]: { assignedSubArea: patchSuggestion.patch.assignedSubArea ?? '' } }));
          setPlanPatches((prev) => ({ ...prev, [assetId]: { ...prev[assetId], subAreaId: patchSuggestion.patch.assignedSubArea } }));
          setAutoFilledLog((prev) => [...prev, `Sub-area ${assetId} → ${patchSuggestion.patch.assignedSubArea} — ${patchSuggestion.reason}`]);
        },
      };
    }
    if (id.startsWith('pattern:')) {
      const assetId = id.split(':')[1];
      const fill = autoSuggestions.planFills.find((item) => item.assetId === assetId);
      if (!fill) return null;
      return {
        label: 'Gunakan rencana otomatis IAMSAR',
        run: () => {
          setPlanPatches((prev) => ({ ...prev, [assetId]: { ...prev[assetId], ...fill.patch } }));
          setAutoFilledLog((prev) => [...prev, `Rencana ${fill.assetName} terisi otomatis: ${fill.reasons.join(' ')} `]);
        },
      };
    }
    if (id === 'operation-mode:unresolved' && autoSuggestions.groupMode) {
      const mode = autoSuggestions.groupMode.value;
      return {
        label: `Atur otomatis → ${mode === 'multi' ? 'Multi-unit' : 'Single-unit'}`,
        run: () => {
          setMultiGroup((prev) => ({ ...prev, mode }));
          setAutoFilledLog((prev) => [...prev, `Mode rencana ${mode} — ${autoSuggestions.groupMode?.reason ?? ''}`]);
        },
      };
    }
    return null;
  };

  // === REKOMENDASI POLA TERHITUNG (IAMSAR Vol II §5.5) — sistem menilai
  // kandidat pola geometrik dari data worksheet: jenis datum, kotak area EA
  // (14.a/14.b), posisi datum, dan komposisi SRU Alokasi Aset. Planner tinggal
  // memilih dari opsi terhitung; keputusan tetap milik planner.
  const patternRecommendations = useMemo(() => recommendIamsarSearchPatterns({
    datumKind: store.values['ea.datumKind'] ?? '',
    datumAvailable: Boolean(results.datum?.datumLeft || results.datum?.datumRight),
    areaLengthNm: results.ea?.lengthNm ?? 0,
    areaWidthNm: results.ea?.widthNm ?? 0,
    aircraftCount: coordinatedAssetEntries.filter(({ domain }) => domain === 'udara').length,
    vesselCount: coordinatedAssetEntries.filter(({ domain }) => domain === 'laut').length,
  }), [store.values, results.datum, results.ea, coordinatedAssetEntries]);
  const recommendedPattern = patternRecommendations.find((item) => item.fit === 'recommended') ?? null;

  // === PARAMETER CSC OTOMATIS (§5.5.13) — dihitung langsung dari sumber
  // (Alokasi Aset + geometri pola kapal + S final EA); nilai group hanya
  // fallback bila sumber belum lengkap. Tidak ada input koordinat manual.
  const cscAuto = useMemo(() => {
    const aircraftEntry = coordinatedAssetEntries.find(({ asset }) => ['fixed-wing-aircraft', 'helicopter'].includes(asset.type));
    const vesselEntry = coordinatedAssetEntries.find(({ asset }) => !['fixed-wing-aircraft', 'helicopter'].includes(asset.type));
    if (!aircraftEntry || !vesselEntry) return null;
    const vaKts = aircraftEntry.asset.searchSpeedKts || 0;
    const eaCol = aircraftEntry.plan?.eaColumn || 1;
    const sNmCsc = Number(store.values[`ea.c${eaCol}.s`]) || Number(store.values['ea.c1.s']) || 0;
    const vesselPlan = vesselEntry.plan ?? null;
    const trackLengthNm = Number(vesselPlan?.lengthNm) || 0;
    const orientationDeg = Number(vesselPlan?.orientationDeg) || 0;
    const start = vesselPlan?.center ?? null;
    const end = start && trackLengthNm > 0 && orientationDeg > 0 ? project(start, orientationDeg, trackLengthNm) : null;
    const theoreticalVsKts = vaKts > 0 && sNmCsc > 0 && trackLengthNm > 0
      ? Math.round(((sNmCsc * vaKts) / (trackLengthNm + sNmCsc)) * 1000) / 1000
      : null;
    return { vaKts, sNm: sNmCsc, trackLengthNm, vesselTrackStart: start, vesselTrackEnd: end, theoreticalVsKts, vesselSearchSpeedKts: vesselEntry.asset.searchSpeedKts || 0 };
  }, [coordinatedAssetEntries, store.values]);

  const updateDraft = (key: string, value: string) => setDraft((prev) => ({ ...prev, [key]: value }));
  const updatePattern = <K extends keyof IamsarPatternInputs>(key: K, value: IamsarPatternInputs[K]) =>
    setPatternDraft((prev) => ({ ...prev, [key]: value }));
  const updateUnit = <K extends keyof NonNullable<typeof unitEdits[string]>>(id: string, key: K, value: NonNullable<typeof unitEdits[string]>[K]) => setUnitEdits((prev) => ({ ...prev, [id]: { ...(prev[id] ?? { callSign: '', searchAltitudeM: 0, arrivalTime: '', commenceTime: '', searchSequence: 0, searchRole: '' }), [key]: value } }));

  const datumKind = draft['ea.datumKind'] ?? '';
  const multiUnits = useMemo(() => {
    const air = readIamsarAssetAllocPersist('udara'); const sea = readIamsarAssetAllocPersist('laut');
    return [air, sea].flatMap((saved) => saved.assets.map((asset) => ({
      id: asset.id, name: asset.name, type: asset.type, searchSpeedKts: asset.searchSpeedKts,
      finalSnm: (() => { const plan = saved.plansByAsset?.[asset.id]; const value = plan?.eaColumn ? Number.parseFloat(store.values[`ea.c${plan.eaColumn}.s`] ?? '') : NaN; return Number.isFinite(value) && value > 0 ? value : null; })(),
      plan: { ...(saved.plansByAsset?.[asset.id] ?? emptyAssetPatternPlan(asset.id)), ...(unitEdits[asset.id] ?? {}) },
    })));
  }, [assetAlloc, open, unitEdits, store.values]);
  const actionNotifications = useMemo<UserActionNotification[]>(() => {
    const items: UserActionNotification[] = [];
    if (!store.values['id.searchObject']?.trim()) items.push({
      id: 'search-object:unresolved', question: 'Tentukan objek yang dicari.',
    });
    // Objek leeway dipilih di card AI Asisten (bukan input dialog) — dialog
    // hanya mengingatkan bila pilihan itu belum ada (permintaan operator).
    if (!store.values['lw.entry']?.trim()) items.push({
      id: 'leeway-object:unresolved', question: 'Pilih Search Object (leeway) pada card AI Asisten.',
    });
    for (const { domain, asset } of [
      ...(assetAlloc.udara?.assets ?? []).map((asset) => ({ domain: 'udara' as const, asset })),
      ...(assetAlloc.laut?.assets ?? []).map((asset) => ({ domain: 'laut' as const, asset })),
    ]) {
      const plan = (domain === 'udara' ? assetAlloc.udara : assetAlloc.laut)?.plansByAsset?.[asset.id] ?? emptyAssetPatternPlan(asset.id);
      const assigned = Boolean(asset.assignedSubArea && asset.assignedSubArea !== '-')
        || Boolean(plan.subAreaId && plan.subAreaId !== '-');
      if (!assigned) items.push({
        id: `assignment:${asset.id}`, question: `Pilih search sub-area untuk ${asset.name}.`,
      });
      if (['fixed-wing-aircraft', 'helicopter'].includes(asset.type) && !(plan.searchAltitudeM > 0)) items.push({
        id: `altitude:${asset.id}`, question: `Tentukan search altitude ${asset.name} (meter).`,
      });
      if (assigned && !plan.code && !readPatternInputs().code) items.push({
        id: `pattern:${asset.id}:${plan.subAreaId}`, question: `Pilih search pattern untuk ${asset.name}.`,
      });
    }
    const assignedCount = [
      ...(assetAlloc.udara?.assets ?? []).map((asset) => ({ asset, plan: assetAlloc.udara?.plansByAsset?.[asset.id] })),
      ...(assetAlloc.laut?.assets ?? []).map((asset) => ({ asset, plan: assetAlloc.laut?.plansByAsset?.[asset.id] })),
    ].filter(({ asset, plan }) => Boolean(asset.assignedSubArea && asset.assignedSubArea !== '-')
      || Boolean(plan?.subAreaId && plan.subAreaId !== '-')).length;
    if (assignedCount > 1) {
      let configuredMode = '';
      try {
        const saved = JSON.parse(window.localStorage.getItem(IAMSAR_OPERATION_GROUP_KEY) ?? 'null') as { mode?: string } | null;
        configuredMode = saved?.mode ?? '';
      } catch { /* missing/corrupt Operation Group remains unresolved */ }
      if (configuredMode !== 'single' && configuredMode !== 'multi') items.push({
        id: 'operation-mode:unresolved', question: 'Pilih mode operasi: satu SRU atau beberapa SRU terkoordinasi.',
      });
    }
    return items;
  }, [store.values, assetAlloc]);
  const multiUnitWarnings = useMemo(() => validateIamsarMultiUnit(multiGroup, multiUnits), [multiGroup, multiUnits]);
  const operationOverlay = useMemo(() => buildIamsarMapOverlay(store, results), [store, results]);
  const geometryChecks = useMemo(() => validateIamsarSubAreas(multiUnits, operationOverlay.searchArea?.corners, multiGroup.zones), [multiUnits, operationOverlay.searchArea, multiGroup.zones]);
  const zoneWarnings = useMemo(() => validateZoneIntersections(multiGroup, multiUnits), [multiGroup, multiUnits]);
  const cscCheck = useMemo(() => validateIamsarCsc({
    aircraft: multiUnits.find((unit) => ['fixed-wing-aircraft','helicopter'].includes(unit.type)),
    vessel: multiUnits.find((unit) => !['fixed-wing-aircraft','helicopter'].includes(unit.type)),
    finalSnm: multiUnits.find((unit) => ['fixed-wing-aircraft','helicopter'].includes(unit.type))?.finalSnm ?? null,
    plannedVesselSpeedKts: multiGroup.cscPlannedVesselSpeedKts || cscAuto?.theoreticalVsKts || cscAuto?.vesselSearchSpeedKts || 0,
    aircraftTasKts: multiGroup.cscAircraftTasKts || cscAuto?.vaKts || 0,
    aircraftStartTime: multiUnits.find((unit) => ['fixed-wing-aircraft','helicopter'].includes(unit.type))?.plan.commenceTime ?? '',
    vesselStartTime: multiUnits.find((unit) => !['fixed-wing-aircraft','helicopter'].includes(unit.type))?.plan.commenceTime ?? '',
    turnTimeMinutes: multiGroup.cscTurnTimeMinutes,
    vesselTrackStart: multiGroup.cscVesselTrackStart ?? cscAuto?.vesselTrackStart ?? null,
    vesselTrackEnd: multiGroup.cscVesselTrackEnd ?? cscAuto?.vesselTrackEnd ?? null,
  }), [multiGroup.cscPlannedVesselSpeedKts, multiGroup.cscAircraftTasKts, multiGroup.cscTurnTimeMinutes, multiGroup.cscVesselTrackStart, multiGroup.cscVesselTrackEnd, cscAuto, multiUnits]);
  // === BELAHAN BUMI (OTOMATIS) — Figure N-1, IAMSAR Vol II 2022 ===
  // Sumber: lintang Search Object pada Datum Worksheet (A.3, fallback ADW
  // A.2) — BUKAN koordinat SRU atau lokasi perangkat pengguna.
  const soLatText = iamsarSearchObjectLatText(store);
  const autoHemi = iamsarHemisphereFromLatitude(parseDegText(soLatText));
  const hemiInfo = (() => {
    if (autoHemi === 'north') return {
      label: 'North (Utara)',
      note: `Divergence 30° ke kanan (right) — ditambahkan ke arah downwind. Lintang Search Object: ${soLatText} (Datum Worksheet, Figure N-1).`,
    };
    if (autoHemi === 'south') return {
      label: 'South (Selatan)',
      note: `Divergence 30° ke kiri (left) — dikurangkan dari arah downwind. Lintang Search Object: ${soLatText} (Datum Worksheet, Figure N-1).`,
    };
    if (autoHemi === 'equator') return {
      label: 'Equator band (10°N–10°S)',
      note: `Divergence 0°. Lintang Search Object: ${soLatText} (Datum Worksheet, Figure N-1).`,
    };
    return {
      label: 'Belum dapat ditentukan',
      note: 'Koordinat Search Object belum ada pada Datum Worksheet — isi posisi A.3 (atau ADW A.2). Koordinat SRU/lokasi perangkat tidak dipakai.',
    };
  })();

  // === ORIENTASI AREA PENCARIAN (°T) — otomatis per jenis datum ===
  // (IAMSAR Vol II 2022, Appendix L-12/L-13):
  //  - Single Point → arah drift prediksi (LKP → Titik Datum);
  //  - Leeway Divergence → arah drift prediksi datum kiri/kanan (F.1);
  //  - Line → geometri datum line A → B (base line + extension).
  // Tanpa data pendukung → kosong (tanpa asumsi); koreksi manual oleh Search
  // Planner wajib menyertai alasan.
  const orientationAuto = useMemo<{ value: number; source: string } | null>(() => {
    if (datumKind === 'point') {
      const bearing = iamsarLkpDatumBearing(store, results).bearingDegT;
      return bearing !== null ? { value: bearing, source: 'arah drift LKP → Datum (worksheet Datum)' } : null;
    }
    if (datumKind === 'leeway') {
      const branches = [
        results.datum?.drift.left.dirDegT ?? null,
        results.datum?.drift.right.dirDegT ?? null,
      ].filter((value): value is number => value !== null);
      if (branches.length === 0) return null;
      // Rata-rata vektor cabang kiri/kanan downwind — satu nilai orientasi
      // untuk area; perbedaan per kotak tetap dapat dikoreksi manual.
      const x = branches.reduce((sum, d) => sum + Math.cos((d * Math.PI) / 180), 0);
      const y = branches.reduce((sum, d) => sum + Math.sin((d * Math.PI) / 180), 0);
      return { value: ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360, source: 'rata-rata arah drift datum kiri/kanan (Datum F.1)' };
    }
    if (datumKind === 'line') {
      const a = results.datum?.datumLeft ?? null;
      const b = results.datum?.datumRight ?? null;
      if (!a || !b) return null;
      return { value: ((bearingDeg(a, b) % 360) + 360) % 360, source: 'geometri datum line A → B (Appendix L-12)' };
    }
    return null;
  }, [datumKind, store, results]);
  const formatDeg = (value: number) => value.toFixed(1).replace(/\.0$/, '');
  // Orientasi efektif: hasil otomatis, atau koreksi manual ber-alasan.
  const orientationDeg = orientationOverride
    ? Number(draft['ea.orientation'])
    : orientationAuto?.value ?? NaN;
  const sNm = Number(store.values['ea.c1.s']);
  const trackSpacingDisplay = Number(patternDraft.trackSpacingNm) > 0
    ? patternDraft.trackSpacingNm
    : (sNm > 0 ? store.values['ea.c1.s'] : '');
  const areaRequiredMissing = !datumKind
    || !draft['ea.fsMode']
    || !(sNm > 0)
    || !Number.isFinite(orientationDeg) || orientationDeg < 0 || orientationDeg >= 360
    || (datumKind === 'leeway' && (!draft['ea.areaShape'] || draft['ea.areaShapeConfirmed'] !== 'ya'))
    || (datumKind === 'line' && !draft['ea.ext']);
  const patternMissing = !patternDraft.code
    || !(Number(Number(patternDraft.trackSpacingNm) > 0 ? patternDraft.trackSpacingNm : store.values['ea.c1.s']) > 0)
    || !(Number(patternDraft.speedKts) > 0)
    || !assetSelection
    || !Number.isFinite(Number(patternDraft.orientationDeg)) || Number(patternDraft.orientationDeg) < 0 || Number(patternDraft.orientationDeg) >= 360
    || (['SS', 'VS'].includes(patternDraft.code) && !patternDraft.turnDirection)
    || (patternDraft.code === 'VS'
      ? !(Number(patternDraft.sectorAngleDeg) > 0) || Number(patternDraft.sectorAngleDeg) > 360 || !(Number(patternDraft.sectorLegLengthNm) > 0) || Number(patternDraft.sectorLegCount) < 3
      : false);
  const pendingCount = useMemo(() => {
    const values = open ? draft : store.values;
    const selectedDatumKind = values['ea.datumKind'] ?? '';
    // The badge is a planner-decision count, not a missing-data or validation
    // count. Linked/calculated fields (S, orientation, speed, hemisphere,
    // object/source data, search conditions and map domain) must not create a
    // user-decision notification merely because their source has not arrived.
    // Keep only explicit choices that this planning panel owns.
    let count = actionNotifications.length;
    if (selectedDatumKind === 'leeway') {
      count += Number(!values['ea.areaShape']);
      count += Number(values['ea.areaShapeConfirmed'] !== 'ya');
    }
    if (selectedDatumKind === 'line') {
      count += Number(!values['ea.ext']);
      count += Number(values['ea.ext'] === 'one' && !values['ea.extEnd']);
    }
    count += Number(['SS', 'VS'].includes(patternDraft.code) && !patternDraft.turnDirection);
    count += Number(patternDraft.code === 'VS' && (!(Number(patternDraft.sectorAngleDeg) > 0) || Number(patternDraft.sectorAngleDeg) > 360 || !(Number(patternDraft.sectorLegLengthNm) > 0) || Number(patternDraft.sectorLegCount) < 3));
    return count;
  }, [open, draft, store.values, patternDraft, actionNotifications.length]);

  const selectAsset = (key: string) => {
    setAssetSelection(key);
    const selected = sruOptions.find(({ domain, asset }) => assetKey(domain, asset) === key)?.asset;
    if (selected?.searchSpeedKts && selected.searchSpeedKts > 0) {
      updatePattern('speedKts', String(selected.searchSpeedKts));
    }
  };

  const applyDecisions = () => {
    const prior = (() => { try { return JSON.parse(window.localStorage.getItem(IAMSAR_OPERATION_GROUP_KEY) ?? 'null') as IamsarOperationGroup | null; } catch { return null; } })();
    const groupChanged = JSON.stringify(prior) !== JSON.stringify(multiGroup);
    const savedGroup: IamsarOperationGroup = groupChanged ? {
      ...multiGroup,
      audit: [...multiGroup.audit, { id: crypto.randomUUID(), at: new Date().toISOString(), message: 'Simpan keputusan Operation Group', decision: multiGroup.mode === 'multi' ? `${multiGroup.method}; Operation ID ${multiGroup.operationId || '(belum diisi)'}` : 'single-unit mode' }].slice(-100),
    } : multiGroup;
    try {
      window.localStorage.setItem(IAMSAR_OPERATION_GROUP_KEY, JSON.stringify(savedGroup));
      window.dispatchEvent(new Event(IAMSAR_OPERATION_GROUP_CHANGED_EVENT));
    } catch { toast.error('Keputusan multi-unit tidak dapat disimpan di penyimpanan browser.'); }
    // AUTO-FILL rencana per SRU (permintaan operator): patch manual dari tombol
    // notifikasi MENANG, saran engine hanya mengisi field yang masih KOSONG.
    const autoFillSummary: string[] = [];
    for (const domain of ['udara', 'laut'] as const) {
      const persist = readIamsarAssetAllocPersist(domain);
      const plansByAsset = { ...(persist.plansByAsset ?? {}) };
      const assetsNext = persist.assets.map((asset) => {
        const decision = unitEdits[asset.id];
        const manualPatch = planPatches[asset.id];
        let plan: IamsarAssetPatternPlan = { ...(persist.plansByAsset?.[asset.id] ?? emptyAssetPatternPlan(asset.id)), ...(decision ?? {}) };
        if (manualPatch) plan = { ...plan, ...manualPatch };
        const fill = autoSuggestions.planFills.find((item) => item.assetId === asset.id);
        if (fill) {
          const merged: Record<string, unknown> = {};
          for (const [key, value] of Object.entries(fill.patch)) {
            const current = (plan as unknown as Record<string, unknown>)[key];
            const empty = current === null || current === undefined || current === '' || current === '-'
              || (typeof current === 'number' && current === 0);
            if (empty) merged[key] = value;
          }
          if (Object.keys(merged).length > 0) {
            plan = { ...plan, ...merged } as IamsarAssetPatternPlan;
            autoFillSummary.push(`${asset.name}: ${Object.keys(merged).length} isian rencana terisi otomatis (IAMSAR)`);
          }
        }
        if (decision || manualPatch || Object.keys(plan).length > 0) plansByAsset[asset.id] = plan;
        const assetPatch = assetPatchState[asset.id]
          ?? autoSuggestions.assetPatches.find((item) => item.assetId === asset.id)?.patch;
        if (assetPatch && !(asset.assignedSubArea && asset.assignedSubArea !== '-')) {
          autoFillSummary.push(`${asset.name} → sub-area ${assetPatch.assignedSubArea} (App. L-23)`);
          return { ...asset, ...assetPatch };
        }
        return asset;
      });
      writeIamsarAssetAllocPersist(domain, { ...persist, assets: assetsNext, plansByAsset });
    }
    const values = { ...draft };
    if (datumKind === 'line' && values['ea.ext'] === 'one' && !values['ea.extEnd']) {
      setStatus('Pilih ujung A atau B untuk satu perpanjangan garis.');
      return;
    }
    // Orientasi area: nilai otomatis per jenis datum ditulis tercatat;
    // koreksi manual wajib menyertai alasan (permintaan operator — IAMSAR
    // Appendix L-12/L-13, tanpa asumsi yang tidak didukung data).
    if (orientationOverride) {
      if ((values['ea.orientation'] ?? '').trim() === '') {
        setStatus('Isi nilai koreksi orientasi (°T) atau matikan koreksi manual.');
        return;
      }
      if (orientationReason.trim() === '') {
        setStatus('Koreksi manual orientasi wajib disertai alasan perubahan.');
        return;
      }
      values['ea.orientation.reason'] = orientationReason.trim();
    } else if (orientationAuto) {
      values['ea.orientation'] = formatDeg(orientationAuto.value);
    }

    // AUTO-FILL keputusan store yang masih KOSONG (permintaan operator:
    // simpan = isi kekosongan semua worksheet sesuai ketentuan IAMSAR —
    // nilai dari worksheet lain, tabel/kurva, dan data kasus; planner menang).
    for (const suggestion of autoSuggestions.decisions) {
      const draftValue = (values[suggestion.key] ?? '').trim();
      const storeValue = (store.values[suggestion.key] ?? '').trim();
      if (draftValue === '' && storeValue === '') {
        values[suggestion.key] = suggestion.value;
        autoFillSummary.push(`${suggestion.label} (${suggestion.reference})`);
      }
    }
    if ((values['ea.datumKind'] ?? '') === 'leeway' && (values['ea.areaShape'] ?? '').trim() !== ''
      && (values['ea.areaShapeConfirmed'] ?? '') !== 'ya') {
      values['ea.areaShapeConfirmed'] = 'ya';
    }

    emitIamsarAiFieldUpdate({ formId: 'iamsar-ea', values });
    const nextStore: IamsarFormStore = { ...store, values: { ...store.values, ...values } };
    const nextResults = buildIamsarResults(nextStore, assetAlloc);
    const overlay = buildIamsarMapOverlay(nextStore, nextResults);
    const area = overlay.searchArea;
    if (area && !areaRequiredMissing) {
      const nextPattern: Partial<IamsarPatternInputs> = {
        mode: 'pattern',
        code: patternDraft.code as GeometricCode,
        lat: String(area.center.lat),
        lng: String(area.center.lng),
        trackSpacingNm: Number(patternDraft.trackSpacingNm) > 0 ? patternDraft.trackSpacingNm : store.values['ea.c1.s'] || '',
        speedKts: patternDraft.speedKts,
        // Kemiringan pola: pilihan planner → orientasi area → arah otomatis
        // LKP → Titik Datum (permintaan operator / App. L-13).
        orientationDeg: patternDraft.orientationDeg || values['ea.orientation'] || String(autoSuggestions.patternOrientationDeg?.value ?? ''),
        lengthNm: String(area.lengthNm),
        widthNm: String(area.widthNm),
        turnDirection: patternDraft.turnDirection || autoSuggestions.turnDirection?.value || 'right',
      };
      nextPattern.assetRef = assetSelection || autoSuggestions.sruSelection?.value || '';
      if (nextPattern.code === 'VS') {
        const sector = autoSuggestions.vsSector;
        nextPattern.sectorAngleDeg = patternDraft.sectorAngleDeg || String(sector?.sectorAngleDeg ?? '0');
        nextPattern.sectorLegLengthNm = patternDraft.sectorLegLengthNm || String(sector?.sectorLegLengthNm ?? '0');
        nextPattern.sectorLegCount = patternDraft.sectorLegCount || String(sector?.sectorLegCount ?? '0');
      }
      if (patternDraft.code === 'SS') nextPattern.lengthNm = String(Math.min(area.lengthNm, area.widthNm));
      applyIamsarPatternInputPatch({ ...patternDraft, ...nextPattern });
      if (autoFillSummary.length > 0) {
        toast.success(`Auto-fill IAMSAR: ${autoFillSummary.length} isian kosong terisi otomatis sesuai IAMSAR`, {
          description: `${autoFillSummary.slice(0, 6).join('\n')}${autoFillSummary.length > 6 ? `\n+${autoFillSummary.length - 6} lainnya — log pada Pusat Keputusan` : ''}`,
        });
      }
      if (patternMissing) {
        toast.warning('Kotak area sudah diperbarui. Lengkapi pilihan pola yang masih kurang pada worksheet Search Pattern.');
      } else {
        toast.success('Pilihan tersimpan. Kotak area, pola, dan rute transit sudah diperbarui pada peta.');
      }
      setOpen(false);
      return;
    }

    if (autoFillSummary.length > 0) {
      toast.success(`Auto-fill IAMSAR: ${autoFillSummary.length} isian kosong terisi otomatis sesuai IAMSAR`, {
        description: `${autoFillSummary.slice(0, 6).join('\n')}${autoFillSummary.length > 6 ? `\n+${autoFillSummary.length - 6} lainnya — log pada Pusat Keputusan` : ''}`,
      });
    }
    if (!areaRequiredMissing && !area) {
      toast.warning('Pilihan tersimpan. Kotak belum dapat dihitung; lengkapi Zta, datum, dan usaha pencarian pada worksheet.');
    } else {
      toast.warning('Keputusan tersimpan. Lengkapi pilihan yang masih kosong agar area dan pola dapat digambar.');
    }
    setOpen(false);
  };

  const suggestionFor = (key: string) => autoSuggestions.decisions.find((s) => s.key === key) ?? null;

  /** Chip "isi otomatis" untuk satu field (muncul hanya bila field kosong). */
  const suggestionChip = (key: string) => {
    const suggestion = suggestionFor(key);
    if (!suggestion || (draft[key] ?? '').trim() !== '') return null;
    return (
      <button
        type="button"
        onClick={() => applyAutoDecision(suggestion)}
        title={`${suggestion.reason} — ${suggestion.reference}`}
        className="mt-1 rounded bg-emerald-700 px-2 py-1 text-[10px] font-bold text-white hover:bg-emerald-600"
      >
        Isi otomatis: {suggestion.label}
      </button>
    );
  };

  const fieldRow = (key: string, options: Array<{ value: string; label: string }>, help?: string) => (
    <div className="rounded-lg border border-slate-200 bg-white p-3" key={key}>
      <SelectField label={FIELD_LABELS[key] ?? key} value={draft[key] ?? ''} onChange={(value) => {
        updateDraft(key, value);
        if (key === 'lw.entry') updateDraft('lw.errSub', '');
      }} options={options} />
      {suggestionChip(key)}
      {help && <p className="mt-1 text-[11px] text-slate-500">{help}</p>}
    </div>
  );

  return (
    <>
      <button
        type="button"
        onClick={openDialog}
        className="relative inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-500 px-3 py-1.5 text-xs font-bold text-slate-950 shadow transition hover:bg-amber-400 focus:outline-none focus:ring-2 focus:ring-amber-200"
        aria-label={`Buka keputusan IAMSAR, ${pendingCount} belum dipilih`}
        title="Kumpulkan keputusan worksheet dan peta IAMSAR"
      >
        <Bell className="h-3.5 w-3.5" aria-hidden="true" /> Keputusan IAMSAR
        {pendingCount > 0 && <span className="rounded-full bg-white px-1.5 py-0.5 text-[10px] leading-none">{pendingCount}</span>}
      </button>

      <Dialog open={open} onOpenChange={setOpen}>
        {/* Flex kolom + footer shrink-0: footer (Tutup/Simpan) tidak lagi
            terpotong overflow-hidden — grid+gap bawaan membuat tinggi total
            melebihi max-h sehingga tombol simpan tak terlihat. */}
        <DialogContent className="flex max-h-[90vh] w-full max-w-3xl flex-col gap-0 overflow-hidden p-0 sm:max-w-3xl">
          <DialogHeader className="shrink-0 border-b border-slate-200 bg-slate-50 px-5 py-4 pr-12">
            <DialogTitle className="flex items-center gap-2 text-base text-slate-900">
              <MapPinned className="h-5 w-5 text-emerald-700" /> Keputusan pencarian IAMSAR
            </DialogTitle>
            <DialogDescription className="text-xs leading-relaxed">
              Tinjau dan isi keputusan yang masih diperlukan, lalu simpan.
            </DialogDescription>
          </DialogHeader>
          <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-5 py-4">
            <section className="rounded-lg border border-emerald-300 bg-emerald-50 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-emerald-950">Isi otomatis sesuai IAMSAR</h3>
                  <p className="text-[11px] text-emerald-900">Sistem mengisi SEMUA keputusan/isian yang masih kosong dari worksheet lain, tabel/kurva IAMSAR, dan data kasus AI — kemiringan pola dari arah LKP → Titik Datum, bentuk area dari DD vs 4E, sub-area per SRU, ETA dari Tr Go. Nilai planner tidak ditimpa; setiap isian membawa alasan + referensi IAMSAR.</p>
                </div>
                <button type="button" onClick={applyAutoFillAll} className="rounded bg-emerald-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-600">
                  Isi otomatis semua keputusan kosong
                </button>
              </div>
              {autoFilledLog.length > 0 && <details className="mt-2 rounded border border-emerald-200 bg-white px-3 py-2" open>
                <summary className="cursor-pointer text-[11px] font-bold text-emerald-900">Log isian otomatis ({autoFilledLog.length})</summary>
                <ul className="mt-1 space-y-1">{autoFilledLog.map((item, index) => <li key={index} className="text-[10px] leading-relaxed text-slate-700">• {item}</li>)}</ul>
              </details>}
            </section>
            {actionNotifications.length > 0 && <section className="rounded-lg border border-amber-300 bg-amber-50 p-3">
              <h3 className="text-sm font-bold text-amber-950">Keputusan yang masih diperlukan</h3>
              <ul className="mt-2 space-y-1">{actionNotifications.map((item) => {
                const action = resolveNotification(item.id);
                return <li key={item.id} className="rounded border border-amber-200 bg-white px-3 py-2 text-xs text-slate-900">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span>{item.question}</span>
                    {action && <button type="button" onClick={action.run} className="rounded bg-emerald-700 px-2 py-1 text-[10px] font-bold text-white hover:bg-emerald-600">{action.label}</button>}
                  </div>
                </li>;
              })}</ul>
            </section>}
            <section className="space-y-2">
              <div>
                <h3 className="text-sm font-bold text-slate-900">A. Data &amp; Search Area</h3>
                <p className="text-[11px] text-slate-500">Pilihan ini melengkapi perhitungan datum dan kotak search area.</p>
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                <div className="rounded-lg border border-slate-200 bg-white p-3">
                  <p className="text-xs font-semibold text-slate-700">Hemisphere (otomatis — Figure N-1)</p>
                  <p className="mt-1 text-sm font-bold text-slate-900">{hemiInfo.label}</p>
                  <p className="mt-1 text-[11px] text-slate-500">{hemiInfo.note}</p>
                </div>
                <div className="rounded-lg border border-slate-200 bg-white p-3">
                  <p className="text-xs font-semibold text-slate-700">Total Water Current (TWC) — arah perhitungan arus</p>
                  <p className="mt-1 text-sm font-bold text-slate-900">Gunakan hasil hitung (default)</p>
                  <p className="mt-1 text-[11px] text-slate-500">Jalur computed worksheet TWC (K-22) dipakai otomatis; pengamatan langsung hanya bila diatur pada worksheet TWC.</p>
                </div>
                <div className="rounded-lg border border-slate-200 bg-white p-3">
                  <SelectField label={FIELD_LABELS['ea.datumKind']} value={draft['ea.datumKind'] ?? ''} onChange={(value) => {
                    updateDraft('ea.datumKind', value);
                    // Orientasi bergantung jenis datum — reset koreksi manual.
                    updateDraft('ea.orientation', '');
                    setOrientationOverride(false);
                    setOrientationReason('');
                  }} options={[{ value: 'point', label: 'Point Datum — satu perkiraan posisi' }, { value: 'leeway', label: 'Area Datum (leeway) — menyebar mengikuti drift angin' }, { value: 'line', label: 'Line Datum — menyebar sepanjang datum line' }]} />
                  {suggestionChip('ea.datumKind')}
                </div>
                {fieldRow('ea.fsMode', [{ value: 'ideal', label: 'Ideal conditions (kondisi ideal)' }, { value: 'normal', label: 'Normal conditions (kondisi normal)' }], 'Pilih kondisi sweep width yang paling sesuai (Figure N — ideal/normal).')}
                {fieldRow('map.domain', [{ value: 'laut', label: 'Peta laut' }, { value: 'darat', label: 'Peta darat' }])}
                <div className="rounded-lg border border-slate-200 bg-white p-3">
                  <p className="text-xs font-semibold text-slate-700">Track Spacing (S) — EA Worksheet (Appendix L-7, Line 10)</p>
                  <p className="mt-1 text-sm font-bold text-slate-900">{sNm > 0 ? `${store.values['ea.c1.s']} NM` : 'Belum ditentukan'}</p>
                  <p className="mt-1 text-[11px] text-slate-500">{sNm > 0 ? 'Nilai S dibaca dari worksheet Effort Allocation — tidak diubah pada dialog ini.' : 'Tentukan S pada worksheet Effort Allocation (Appendix L-7, Line 10) agar area dapat dihitung.'}</p>
                </div>
                <div className="rounded-lg border border-slate-200 bg-white p-3 sm:col-span-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-slate-700">Search Area Orientation (°T)</p>
                    {!orientationOverride && <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-800">Otomatis</span>}
                    {orientationOverride && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900">Koreksi manual</span>}
                  </div>
                  {!orientationOverride ? (
                    <p className="mt-1 text-sm font-bold text-slate-900">{orientationAuto ? `${formatDeg(orientationAuto.value)}°T` : 'Belum dapat dihitung'}</p>
                  ) : (
                    <div className="mt-1 grid gap-2 sm:grid-cols-2">
                      <NumberField label="Nilai koreksi (°T)" value={draft['ea.orientation'] ?? ''} onChange={(value) => updateDraft('ea.orientation', value)} />
                      <label className="block text-xs font-semibold text-slate-700">Alasan koreksi (wajib)
                        <input className={INPUT_CLASS} value={orientationReason} onChange={(event) => setOrientationReason(event.target.value)} placeholder="Misal: drift aktual berbeda dari prediksi engine" />
                      </label>
                    </div>
                  )}
                  <p className="mt-1 text-[11px] text-slate-500">{orientationAuto ? `Sumber otomatis: ${orientationAuto.source}. Search legs dibuat sejajar arah pergerakan Search Object (IAMSAR Vol II, Appendix L-13); orientasi kotak tidak selalu sama dengan arah lintasan pencarian.` : 'Data drift/datum belum cukup — hitung worksheet Datum, atau gunakan koreksi manual dengan alasan (tanpa asumsi yang tidak didukung data).'}</p>
                  <label className="mt-2 flex items-center gap-2 text-[11px] text-slate-700">
                    <input type="checkbox" checked={orientationOverride} onChange={(event) => {
                      setOrientationOverride(event.target.checked);
                      if (event.target.checked) updateDraft('ea.orientation', store.values['ea.orientation'] ?? '');
                      else { setOrientationReason(''); updateDraft('ea.orientation', ''); }
                    }} />
                    Koreksi manual oleh Search Planner (wajib menyertai alasan)
                  </label>
                </div>
                {datumKind === 'leeway' && <>
                  {fieldRow('ea.areaShape', [{ value: 'rectangle', label: 'Rectangle — satu kotak panjang' }, { value: 'squares', label: 'Two squares — dua kotak' }], 'Pilih bentuk area berdasarkan perbandingan DD dan 4×E yang ditampilkan di worksheet EA (App. L-12).')}
                  <label className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-950 sm:col-span-2">
                    <input type="checkbox" className="mt-0.5" checked={draft['ea.areaShapeConfirmed'] === 'ya'} onChange={(event) => updateDraft('ea.areaShapeConfirmed', event.target.checked ? 'ya' : '')} />
                    Saya mengonfirmasi bentuk area yang dipilih untuk rencana latihan/operasi ini.
                  </label>
                </>}
                {datumKind === 'line' && <>
                  {fieldRow('ea.ext', [{ value: 'none', label: 'No extension — tanpa perpanjangan' }, { value: 'one', label: 'Extend one end — perpanjang satu ujung' }, { value: 'two', label: 'Extend both ends — perpanjang kedua ujung' }])}
                  {draft['ea.ext'] === 'one' && fieldRow('ea.extEnd', [{ value: 'a', label: 'End A' }, { value: 'b', label: 'End B' }])}
                </>}
              </div>
            </section>

            <section className="space-y-2 border-t border-slate-200 pt-4">
              <div>
                <h3 className="text-sm font-bold text-slate-900">B. Search pattern</h3>
                <p className="text-[11px] text-slate-500">Pusat dan ukuran pola mengikuti hasil area. Kecepatan diambil dari SRU yang dipilih.</p>
              </div>
              {/* OPSI POLA TERHITUNG (IAMSAR §5.5) — sistem menilai kandidat
                  dari data worksheet; planner tinggal memilih (★ = rekomendasi). */}
              {patternRecommendations.length > 0 && (
                <div className="rounded-lg border border-emerald-200 bg-emerald-50/60 p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-emerald-900">Opsi pola terhitung sistem (IAMSAR Vol II §5.5)</p>
                    {recommendedPattern && patternDraft.code !== recommendedPattern.code && (
                      <button type="button" onClick={() => updatePattern('code', recommendedPattern.code as GeometricCode)} className="rounded bg-emerald-700 px-2 py-1 text-[10px] font-bold text-white hover:bg-emerald-600">
                        Gunakan rekomendasi: {recommendedPattern.code}
                      </button>
                    )}
                    {recommendedPattern && patternDraft.code === recommendedPattern.code && (
                      <span className="rounded-full border border-emerald-300 bg-white px-2 py-0.5 text-[10px] font-bold text-emerald-800">Sesuai rekomendasi sistem</span>
                    )}
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {patternRecommendations.map((item) => (
                      <button key={item.code} type="button" onClick={() => updatePattern('code', item.code as GeometricCode)} title={item.reason}
                        className={`inline-flex items-center gap-1 rounded border px-2 py-1 text-[10px] font-bold ${patternDraft.code === item.code ? 'border-slate-900 bg-slate-900 text-white' : PATTERN_FIT_BADGE[item.fit].className}`}>
                        {item.code}{item.fit === 'recommended' ? ' ★' : ''} · {PATTERN_FIT_BADGE[item.fit].label}
                      </button>
                    ))}
                  </div>
                  {recommendedPattern && <p className="mt-2 text-[11px] text-emerald-950"><b>Alasan rekomendasi ({recommendedPattern.code}):</b> {recommendedPattern.reason}</p>}
                  <p className="mt-1 text-[10px] text-emerald-800">Penilaian dari data worksheet (jenis datum, kotak area EA, posisi datum, komposisi SRU) — katalog lengkap TSR/TSN/OS tetap tersedia pada worksheet Search Pattern bila kebutuhan operasi berbeda.</p>
                </div>
              )}
              <div className="grid gap-2 sm:grid-cols-2">
                <SelectField label={FIELD_LABELS['pattern-code']} value={patternDraft.code} onChange={(value) => updatePattern('code', value as GeometricCode)} options={PATTERN_OPTIONS.map((option) => recommendedPattern?.code === option.value ? { ...option, label: `${option.label} ★ Rekomendasi sistem` } : option)} />
                <label className="block rounded-lg border border-slate-200 bg-white p-3 text-xs font-semibold text-slate-700">
                  Search facility (SRU)
                  <select className={INPUT_CLASS} value={assetSelection} onChange={(event) => selectAsset(event.target.value)}>
                    <option value="">Pilih SRU…</option>
                    {sruOptions.map(({ domain, asset }) => <option key={assetKey(domain, asset)} value={assetKey(domain, asset)}>{asset.name} · {domain} · {asset.searchSpeedKts || 'kecepatan belum ada'} kt</option>)}
                  </select>
                  {sruOptions.length === 0 && <span className="mt-1 block font-normal text-amber-800">Tambahkan SRU pada worksheet Alokasi Aset terlebih dahulu.</span>}
                </label>
                <div className="rounded-lg border border-slate-200 bg-white p-3">
                  <p className="text-xs font-semibold text-slate-700">Track Spacing (S) (NM)</p>
                  <p className="mt-1 text-sm font-bold text-slate-900">{trackSpacingDisplay !== '' ? `${trackSpacingDisplay} NM` : 'Belum tersedia'}</p>
                  <p className="mt-1 text-[11px] text-slate-500">Mengikuti Track Spacing (S) yang dipilih pada worksheet EA (Appendix L-7, Line 10) — bukan keputusan dialog.</p>
                </div>
                <div className="rounded-lg border border-slate-200 bg-white p-3">
                  <p className="text-xs font-semibold text-slate-700">Search speed (kt)</p>
                  <p className="mt-1 text-sm font-bold text-slate-900">{Number(patternDraft.speedKts) > 0 ? patternDraft.speedKts : '—'}</p>
                  <p className="mt-1 text-[11px] text-slate-500">Terisi otomatis saat SRU dipilih, atau dari worksheet Effort Allocation (EA) — bukan keputusan dialog.</p>
                </div>
                <div className="rounded-lg border border-slate-200 bg-white p-3">
                  <NumberField label="Pattern orientation (°T)" value={patternDraft.orientationDeg} onChange={(value) => updatePattern('orientationDeg', value)} />
                  {autoSuggestions.patternOrientationDeg && !(Number(patternDraft.orientationDeg) > 0) && (
                    <button type="button" onClick={() => {
                      updatePattern('orientationDeg', String(autoSuggestions.patternOrientationDeg!.value));
                      setAutoFilledLog((prev) => [...prev, `Pattern orientation ${autoSuggestions.patternOrientationDeg!.value}°T — ${autoSuggestions.patternOrientationDeg!.source}`]);
                    }} title={autoSuggestions.patternOrientationDeg.source} className="mt-1 rounded bg-emerald-700 px-2 py-1 text-[10px] font-bold text-white hover:bg-emerald-600">
                      Isi otomatis: {autoSuggestions.patternOrientationDeg.value}°T (arah drift/LKP → Datum)
                    </button>
                  )}
                  <p className="mt-1 text-[11px] text-slate-500">Boleh sama dengan arah kotak area jika pola mengikuti orientasi area.</p>
                </div>
                {(patternDraft.code === 'SS' || patternDraft.code === 'VS') && (
                  <div className="rounded-lg border border-slate-200 bg-white p-3">
                    <SelectField label="Turn direction" value={patternDraft.turnDirection} onChange={(value) => updatePattern('turnDirection', value as 'right' | 'left')} options={[{ value: 'right', label: 'Right (kanan)' }, { value: 'left', label: 'Left (kiri)' }]} />
                    {autoSuggestions.turnDirection && !patternDraft.turnDirection && (
                      <button type="button" onClick={() => {
                        updatePattern('turnDirection', autoSuggestions.turnDirection!.value);
                        setAutoFilledLog((prev) => [...prev, `Turn direction ${autoSuggestions.turnDirection!.value} — ${autoSuggestions.turnDirection!.reason} (${autoSuggestions.turnDirection!.reference})`]);
                      }} className="mt-1 rounded bg-emerald-700 px-2 py-1 text-[10px] font-bold text-white hover:bg-emerald-600">
                        Isi otomatis: {autoSuggestions.turnDirection.value}
                      </button>
                    )}
                  </div>
                )}
                {patternDraft.code === 'VS' && <>
                  <NumberField label="Sector angle (°)" value={patternDraft.sectorAngleDeg} onChange={(value) => updatePattern('sectorAngleDeg', value)} />
                  <NumberField label="Leg length (NM)" value={patternDraft.sectorLegLengthNm} onChange={(value) => updatePattern('sectorLegLengthNm', value)} />
                  <NumberField label="Leg count (≥3)" value={patternDraft.sectorLegCount} onChange={(value) => updatePattern('sectorLegCount', value)} />
                  {autoSuggestions.vsSector && !(Number(patternDraft.sectorAngleDeg) > 0) && (
                    <button type="button" onClick={() => {
                      const sector = autoSuggestions.vsSector!;
                      updatePattern('sectorAngleDeg', String(sector.sectorAngleDeg));
                      updatePattern('sectorLegLengthNm', String(sector.sectorLegLengthNm));
                      updatePattern('sectorLegCount', String(sector.sectorLegCount));
                      setAutoFilledLog((prev) => [...prev, `VS sector ${sector.sectorAngleDeg}° / 3 leg / ${sector.sectorLegLengthNm} NM — ${sector.reason}`]);
                    }} className="rounded bg-emerald-700 px-2 py-1 text-[10px] font-bold text-white hover:bg-emerald-600 sm:col-span-2">
                      Isi otomatis sektor VS: {autoSuggestions.vsSector.sectorAngleDeg}° · 3 leg · {autoSuggestions.vsSector.sectorLegLengthNm} NM (§5.5.1/§5.5.3)
                    </button>
                  )}
                </>}
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] text-slate-700">
                Area hasil engine saat ini: {results.ea?.lengthNm && results.ea.widthNm ? `${results.ea.lengthNm.toFixed(1)} × ${results.ea.widthNm.toFixed(1)} NM` : 'belum tersedia'}; datum: {results.datum?.datumLeft ? `${results.datum.datumLeft.lat.toFixed(4)}, ${results.datum.datumLeft.lng.toFixed(4)}` : 'belum tersedia'}.
              </div>
            </section>

            <section className="space-y-3 border-t border-slate-200 pt-4">
              <div>
                <h3 className="text-sm font-bold text-slate-900">C. Koordinasi multi-unit — ringkas</h3>
                <p className="text-[11px] text-slate-500">Sistem mengisi otomatis: identitas dari worksheet, metode Coordinated Search Pattern direkomendasikan dari komposisi SRU, kanal komunikasi &amp; SITREP default IAMSAR, dan rencana per SRU dari Alokasi Aset — planner tinggal meninjau, memilih, dan mengubah bila perlu. Detail lengkap di Multi-Unit Planner (Bagian A–E); persetujuan operasi tetap oleh SMC/OSC/ACO.</p>
              </div>
              <button type="button" onClick={() => window.dispatchEvent(new Event('sar:iamsar-open-multi-unit-planner'))} className="inline-flex items-center gap-1.5 rounded bg-cyan-800 px-3 py-2 text-xs font-bold text-white hover:bg-cyan-700">
                Buka Multi-Unit Planner — Bagian A–E + peta
              </button>
              <div className="grid gap-2 sm:grid-cols-2">
                <SelectField label="Mode rencana" value={multiGroup.mode} onChange={(value) => setMultiGroup((prev) => {
                  const mode = value === 'multi' ? 'multi' : 'single';
                  // SIMPLIFIKASI: pindah ke multi → sistem langsung mengusulkan
                  // metode Coordinated Search Pattern terbaik (tinggal pilih).
                  if (mode === 'multi' && !(IAMSAR_COORDINATED_PATTERN_METHODS as readonly string[]).includes(prev.method)) {
                    const recommendation = recommendCoordinatedMethod(coordinatedAssetEntries, patternDraft.code);
                    if (recommendation) return { ...prev, mode, method: recommendation.method };
                  }
                  return { ...prev, mode };
                })} options={[{ value: 'single', label: 'Single-unit' }, { value: 'multi', label: 'Multi-unit Search Planning' }]} />
                {multiGroup.mode === 'multi' && <SelectField label="Pola Coordinated Search Pattern (penugasan gabungan vessel + aircraft)" value={(IAMSAR_COORDINATED_PATTERN_METHODS as readonly string[]).includes(multiGroup.method) ? multiGroup.method : ''} onChange={(value) => setMultiGroup((prev) => ({ ...prev, method: (value || 'visual') as IamsarOperationGroup['method'] }))} options={([
                  { value: 'csc', label: 'CSC — Creeping line search, coordinated (1 aircraft + 1 vessel)' },
                  { value: 'independent-sector', label: 'Independent Sector (1 aircraft + 1 vessel)' },
                  { value: 'surface-parallel', label: 'Surface Parallel Tracks' },
                  { value: 'electronic-visual', label: 'Electronic + Visual Search' },
                ] as Array<{ value: string; label: string }>).map((option) => coordinatedRecommendation?.method === option.value ? { ...option, label: `${option.label} ★ Rekomendasi sistem` } : option)} />}
                {multiGroup.mode === 'multi' && coordinatedRecommendation && <p className="text-[10px] text-cyan-900 sm:col-span-2">Rekomendasi sistem: <b>{coordinatedRecommendation.method.toUpperCase()}</b> — {coordinatedRecommendation.reason}</p>}
                {multiGroup.mode === 'multi' && !(IAMSAR_COORDINATED_PATTERN_METHODS as readonly string[]).includes(multiGroup.method) && <p className="text-[10px] text-amber-800 sm:col-span-2">Metode lama &ldquo;{multiGroup.method}&rdquo; adalah metode Aircraft Deconfliction (IAMSAR §7.5) — kini dikelola pada Multi-Unit Planner Bagian D, bukan pola pencarian gabungan. Pilih ulang pada Bagian D.</p>}
                {multiGroup.mode === 'multi' && <>
                  <div className="rounded-lg border border-slate-200 bg-white p-3">
                    <p className="text-xs font-semibold text-slate-700">Operation ID (otomatis)</p>
                    <p className="mt-1 text-sm font-bold text-slate-900">{multiGroup.operationId || 'Dibuat otomatis pada Multi-Unit Planner'}</p>
                    <p className="mt-1 text-[11px] text-slate-500">Tidak diketik ulang — identitas dibuat sistem dari Case ID + tanggal.</p>
                  </div>
                  {(['caseId','datumId','searchPlanId'] as const).map((key) => {
                    const storeKey = key === 'caseId' ? 'id.caseNumber' : key === 'datumId' ? 'id.datumNumber' : 'id.searchPlan';
                    const value = store.values[storeKey] ?? multiGroup[key];
                    return <div key={key} className="rounded-lg border border-slate-200 bg-white p-3">
                      <p className="text-xs font-semibold text-slate-700">{key === 'caseId' ? 'Case ID' : key === 'datumId' ? 'Datum ID' : 'Search Plan ID'} (sumber worksheet)</p>
                      <p className="mt-1 text-sm font-bold text-slate-900">{value || 'Belum tersedia'}</p>
                      <p className="mt-1 text-[11px] text-slate-500">Read-only — lengkapi pada worksheet Identity ({storeKey}), bukan di sini.</p>
                    </div>;
                  })}
                  <label className="text-xs font-semibold text-slate-700">Primary Communication Channel<input className={INPUT_CLASS} value={multiGroup.primaryChannel} onChange={(event) => setMultiGroup((prev) => ({ ...prev, primaryChannel: event.target.value }))} placeholder="Kanal utama koordinasi on-scene"/><span className="mt-1 block text-[10px] font-normal text-slate-500">Menggantikan label lama &ldquo;Frekuensi koordinasi&rdquo;; nilai lama dimigrasikan otomatis. Jangan mengarang kanal.</span></label>
                  <label className="text-xs font-semibold text-slate-700">Secondary Communication Channel (opsional)<input className={INPUT_CLASS} value={multiGroup.secondaryChannel} onChange={(event) => setMultiGroup((prev) => ({ ...prev, secondaryChannel: event.target.value }))} placeholder="Kanal cadangan"/></label>
                  <label className="text-xs font-semibold text-slate-700">SITREP Schedule<input className={INPUT_CLASS} value={multiGroup.sitrepSchedule} onChange={(event) => setMultiGroup((prev) => ({ ...prev, sitrepSchedule: event.target.value }))} placeholder="Jadwal pelaporan (mis. per 30 menit)"/></label>
                </>}
              </div>

              {multiGroup.mode === 'multi' && <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
                <h4 className="bg-slate-100 px-3 py-2 text-xs font-bold">Rencana per SRU — terisi otomatis dari worksheet &amp; rekomendasi sistem (ubah bila perlu)</h4>
                <table className="w-full min-w-[880px] text-left text-[10px]"><thead><tr className="bg-slate-50"><th className="p-2">SRU</th><th className="p-2">Call sign</th><th className="p-2">Altitude (m)</th><th className="p-2">ETA</th><th className="p-2">Commence search</th><th className="p-2">Sequence</th><th className="p-2">Role</th></tr></thead><tbody>
                  {multiUnits.map((unit) => { const value = unitEdits[unit.id] ?? { callSign:'', searchAltitudeM:0, arrivalTime:'', commenceTime:'', searchSequence:0, searchRole:'' as const }; return <tr key={unit.id} className="border-t"><td className="p-2">{unit.name}<div className="font-mono text-slate-500">{unit.id} · {unit.plan.subAreaId} · {unit.plan.code || 'pola belum dipilih'}</div></td>
                    <td className="p-2"><input aria-label={`Call sign ${unit.name}`} className="w-28 rounded border border-slate-300 px-1.5 py-1" value={value.callSign} onChange={(e) => updateUnit(unit.id,'callSign',e.target.value)}/></td>
                    <td className="p-2"><input aria-label={`Altitude ${unit.name}`} className="w-20 rounded border border-slate-300 px-1.5 py-1" type="number" min="0" value={value.searchAltitudeM || ''} onChange={(e) => updateUnit(unit.id,'searchAltitudeM',Number(e.target.value)||0)}/></td>
                    <td className="p-2"><input aria-label={`ETA ${unit.name}`} className="rounded border border-slate-300 px-1.5 py-1" type="time" value={value.arrivalTime} onChange={(e) => updateUnit(unit.id,'arrivalTime',e.target.value)}/></td>
                    <td className="p-2"><input aria-label={`Commence search time ${unit.name}`} className="rounded border border-slate-300 px-1.5 py-1" type="time" value={value.commenceTime} onChange={(e) => updateUnit(unit.id,'commenceTime',e.target.value)}/></td>
                    <td className="p-2"><input aria-label={`Search sequence ${unit.name}`} className="w-16 rounded border border-slate-300 px-1.5 py-1" type="number" min="0" value={value.searchSequence || ''} onChange={(e) => updateUnit(unit.id,'searchSequence',Number(e.target.value)||0)}/></td>
                    <td className="p-2"><select aria-label={`Search role ${unit.name}`} className="rounded border border-slate-300 px-1.5 py-1" value={value.searchRole} onChange={(e) => updateUnit(unit.id,'searchRole',e.target.value as IamsarAssetPatternPlan['searchRole'])}><option value="">Pilih</option><option value="visual">Visual</option><option value="electronic">Electronic</option><option value="surface">Surface</option></select></td>
                  </tr>; })}
                </tbody></table>
                {multiGroup.method === 'csc' && <div className="grid gap-2 border-t p-3 sm:grid-cols-2">
                  {/* PARAMETER CSC TERHITUNG OTOMATIS (IAMSAR §5.5.13) —
                      tidak ada input koordinat/kecepatan manual: Va dari search
                      speed aircraft (Alokasi Aset), Vs teoritis = (S×Va)/(L+S),
                      vessel track dari geometri pola kapal, S final dari EA. */}
                  <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-2">
                    <p className="text-[10px] font-semibold text-emerald-900">Aircraft TAS — Va (otomatis)</p>
                    <p className="text-sm font-bold text-slate-900">{(multiGroup.cscAircraftTasKts || cscAuto?.vaKts) ? `${multiGroup.cscAircraftTasKts || cscAuto?.vaKts} kt` : '— belum tersedia'}</p>
                    <p className="text-[10px] text-emerald-800">Sumber: search speed aircraft pada Alokasi Aset.</p>
                  </div>
                  <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-2">
                    <p className="text-[10px] font-semibold text-emerald-900">Planned vessel speed — Vs (otomatis, teoritis IAMSAR)</p>
                    <p className="text-sm font-bold text-slate-900">{(multiGroup.cscPlannedVesselSpeedKts || cscAuto?.theoreticalVsKts) ? `${multiGroup.cscPlannedVesselSpeedKts || cscAuto?.theoreticalVsKts} kt` : '— belum dapat dihitung'}</p>
                    <p className="text-[10px] text-emerald-800">{cscAuto?.theoreticalVsKts ? `Vs = (S × Va)/(L + S) = (${cscAuto.sNm} × ${cscAuto.vaKts})/(${cscAuto.trackLengthNm} + ${cscAuto.sNm}) — §5.5.13.` : 'Perlu S final (EA), Va aircraft, dan panjang track kapal (geometri pola) — fallback: search speed kapal.'}</p>
                  </div>
                  <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-2 sm:col-span-2">
                    <p className="text-[10px] font-semibold text-emerald-900">Vessel track (otomatis dari geometri pola kapal)</p>
                    <p className="text-sm font-bold text-slate-900">
                      {(() => {
                        const start = multiGroup.cscVesselTrackStart ?? cscAuto?.vesselTrackStart ?? null;
                        const end = multiGroup.cscVesselTrackEnd ?? cscAuto?.vesselTrackEnd ?? null;
                        if (!start || !end) return '— lengkapi pola kapal pada Alokasi Aset (center, orientation, length)';
                        return `${start.lat.toFixed(5)}, ${start.lng.toFixed(5)} → ${end.lat.toFixed(5)}, ${end.lng.toFixed(5)} · L ${cscAuto?.trackLengthNm ?? '—'} NM`;
                      })()}
                    </p>
                    <p className="text-[10px] text-emerald-800">Track sepanjang sumbu utama pola kapal searah creep; panjang leg L dan S final diambil dari geometri CS dan worksheet EA — ubah pola pada Alokasi Aset bila perlu, bukan di sini.</p>
                  </div>
                  <label className="text-xs font-semibold text-slate-700">Turn time between legs (menit) — data PIC<input className={INPUT_CLASS} type="number" min="0" step="0.1" value={multiGroup.cscTurnTimeMinutes || ''} onChange={(e) => setMultiGroup((prev) => ({ ...prev, cscTurnTimeMinutes: Number(e.target.value)||0 }))}/><span className="text-[10px] font-normal">Kemampuan aircraft/PIC — kosong berarti waktu maneuver belum terverifikasi.</span></label>
                  <p className="self-end text-[10px] text-slate-600">S final dan panjang leg diambil dari EA/geometri CS. Field ini memisahkan pemeriksaan speed teoritis dan simulasi lintasan; tetap perlu verifikasi Master/PIC.</p>
                </div>}
              </div>}

              {multiGroup.mode === 'multi' && <div className="rounded-lg border border-slate-200 bg-white p-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div><h4 className="text-xs font-bold text-slate-900">Coordination Zone / No Fly Zone</h4><p className="text-[10px] text-slate-500">Pembuatan zona kini otomatis dari shared boundary pada Multi-Unit Planner (Bagian D + peta Bagian E, dengan editing vertex) — textarea koordinat bukan lagi cara utama menggambar zona. Sistem tidak membuat zona palsu bila shared boundary tidak ditemukan.</p></div>
                  <button type="button" onClick={() => window.dispatchEvent(new Event('sar:iamsar-open-multi-unit-planner'))} className="rounded bg-cyan-800 px-3 py-1.5 text-[10px] font-bold text-white hover:bg-cyan-700">Hitung &amp; gambar zona di planner</button>
                </div>
                {multiGroup.zones.map((zone) => <div key={zone.id} className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded border border-slate-200 bg-slate-50 p-2 text-[10px]"><span><b>{zone.type === 'coordination' ? 'Coordination Zone' : 'No Fly Zone'} · {zone.id}</b> · {zone.polygon.length} titik · {validateIamsarPolygon(zone.polygon).areaNm2.toFixed(2)} NM² · {zone.confirmed ? 'planner reviewed' : 'review pending'}</span><button type="button" onClick={() => setMultiGroup((prev) => ({ ...prev, zones: prev.zones.filter((item) => item.id !== zone.id), audit: [...prev.audit, { id: crypto.randomUUID(), at: new Date().toISOString(), message: `Hapus ${zone.id}`, decision: 'Planner removed zone' }].slice(-100) }))} className="inline-flex items-center gap-1 rounded border border-rose-300 px-2 py-1 text-rose-800"><Trash2 className="h-3 w-3"/> Hapus</button></div>)}
              </div>}

              {multiGroup.mode === 'multi' && <div className="space-y-1 rounded border border-amber-300 bg-amber-50 p-3 text-[10px] text-amber-950">
                <b>Perlu keputusan / tinjauan planner</b>
                {[...multiUnitWarnings, ...geometryChecks.filter((check) => check.status !== 'PASS').map((check) => check.message), ...zoneWarnings].map((warning, index) => <p key={`${index}-${warning}`}>• {warning}</p>)}
                {geometryChecks.filter((check) => check.status === 'PASS').map((check) => <p key={check.id}>• {check.message}</p>)}
                {multiGroup.zones.some((zone) => zone.type === 'no-fly') && <p>• No Fly Zone tetap ditandai Restricted/Unsearched; koordinasikan penanganan dengan SMC/OSC. Zona tidak dihitung sebagai area searched.</p>}
                {multiGroup.method === 'csc' && <div className="mt-2 border-t border-amber-300 pt-2"><b>CSC — pemeriksaan terpisah · {cscCheck.status}</b><p>Vs teoritis IAMSAR: {cscCheck.requiredSpeedKts !== null ? `${cscCheck.requiredSpeedKts.toFixed(3)} kt` : 'belum dapat dihitung'} · kecepatan kapal rencana: {cscCheck.plannedSpeedKts ?? 'belum diisi'} kt · selisih: {cscCheck.speedDifferenceKts !== null ? `${cscCheck.speedDifferenceKts.toFixed(3)} kt` : '—'}.</p>{cscCheck.missing.map((item) => <p key={item}>MISSING INPUT · {item}</p>)}{cscCheck.warnings.map((item) => <p key={item}>WARNING · {item}</p>)}{cscCheck.midpointCrossings.map((point) => <p key={point.leg}>Leg {point.leg}: midpoint pesawat {point.aircraftMidpoint.lat.toFixed(5)}, {point.aircraftMidpoint.lng.toFixed(5)} · posisi kapal saat itu {point.vesselPosition.lat.toFixed(5)}, {point.vesselPosition.lng.toFixed(5)} · separasi {point.separationNm.toFixed(3)} NM.</p>)}<p>Simulasi memakai kecepatan teoritis lurus dan waktu putar yang dimasukkan. Angin, manuver aktual, navigasi, dan clearance tetap harus ditinjau PIC/Master/ACO.</p></div>}
              </div>}
            </section>

            {status && <p role="status" className="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-900">{status}</p>}
          </div>
          <DialogFooter className="shrink-0 border-t border-slate-200 bg-white px-5 py-3">
            <button type="button" onClick={() => setOpen(false)} className="rounded-md border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50">Tutup</button>
            <button type="button" onClick={applyDecisions} className="inline-flex items-center gap-1.5 rounded-md bg-emerald-700 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-600">
              <Check className="h-3.5 w-3.5" /> Simpan keputusan
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
