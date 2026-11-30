'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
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
import { bearingDeg, project, type LatLng } from '@/lib/sar/geo';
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
import { seedIamsarAssetAllocTransitFromDatum } from '@/methods/iamsar/decisionAutoFill';
import { assessAcoRequirement } from '@/methods/iamsar/acoDecision';
import type { SruAssetInput } from '@/lib/sar/assetAllocation';
import { toast } from 'sonner';
import { EMPTY_IAMSAR_OPERATION_GROUP, IAMSAR_COORDINATED_PATTERN_METHODS, IAMSAR_OPERATION_GROUP_CHANGED_EVENT, IAMSAR_OPERATION_GROUP_KEY, sanitizeIamsarOperationGroup, validateIamsarCsc, validateIamsarMultiUnit, validateIamsarPolygon, validateIamsarSubAreas, validateZoneIntersections, type IamsarOperationGroup } from '@/methods/iamsar/multiUnit';
import { computeDeconflictionOptions, IAMSAR_COORDINATION_ZONE_GUIDE_WIDTH_NM, IAMSAR_DECONFLICTION_METHOD_LABELS, IAMSAR_VERTICAL_SEPARATION_MIN_FT } from '@/methods/iamsar/deconfliction';
import { readIamsarAssetAllocPersist, writeIamsarAssetAllocPersist } from '@/lib/sar/iamsarAssetAllocStore';
import { emptyAssetPatternPlan } from '@/methods/iamsar/assetPattern';
import type { IamsarAssetPatternPlan } from '@/methods/iamsar/assetPattern';
import {
  buildIamsarAutoFillSuggestions,
  iamsarTrackSpacingFacilityResults,
  recommendCoordinatedMethod,
  type IamsarAutoFillAssetEntry,
} from '@/methods/iamsar/decisionAutoFill';
import type { IamsarSpacingChoice, IamsarTrackSpacingFacility } from '@/methods/iamsar/iamsarTrackSpacing';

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

/** Opsi select + nilai tersimpan (bila di luar daftar) sebagai opsi pertama. */
function withStoredOption(options: Array<{ value: string; label: string }>, current: string): Array<{ value: string; label: string }> {
  return current && !options.some((option) => option.value === current)
    ? [{ value: current, label: `${current} — nilai tersimpan` }, ...options]
    : options;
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
  const [assetPatchState, setAssetPatchState] = useState<Record<string, { assignedSubArea?: string; sweepWidthNm?: number }>>({});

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
    // Pengaman klik tombol notifikasi keputusan (laporan operator produksi:
    // "Application error: a client-side exception has occurred" saat klik) —
    // snapshot state yang gagal tidak boleh menjatuhkan seluruh aplikasi;
    // dialog tetap terbuka dengan pesan kesalahan yang bisa ditindaklanjuti.
    try {
      openDialogInner();
    } catch (error) {
      console.error('[IamsarDecisionCenter] gagal membuka dialog keputusan:', error);
      toast.error('Dialog keputusan tidak dapat dibuka dengan data saat ini.', {
        description: `${error instanceof Error ? error.message : String(error)} — periksa konsol browser; aplikasi tetap berjalan. Coba "Bersihkan Semua" bila data lokal korup.`,
      });
    }
  };

  const openDialogInner = () => {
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
    return;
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

  // === RANTAI TRACK SPACING S DARI TABEL IAMSAR (App. N → W → So → nearest
  // assignable) — pilihan chip per fasilitas; tidak ada input angka manual.
  // S makanan rantai OSE: S + jarak transit go/back (lembar EST) → TSF → OSE
  // → Zta (permintaan operator).
  const spacingFacilities = useMemo(
    () => iamsarTrackSpacingFacilityResults(store, results, coordinatedAssetEntries),
    [store, results, coordinatedAssetEntries],
  );

  // ===== AUTO-SEED TRANSIT (S go/S back lembar EST muncul otomatis) =====
  // Laporan operator: "untuk worksheet alokasi aset Udara, nilai S go dan S
  // back belum muncul" — CSP/Exit Point global sebelumnya hanya terisi lewat
  // tombol "Simpan keputusan" atau pola tergambar; kini komponen ini (selalu
  // ter-mount di profil IAMSAR) menyemai kekosongan (0,0) begitu titik Datum
  // engine tersedia (tengah G.1–G.2). Idempotent: hanya mengisi kekosongan;
  // rencana Search Pattern lengkap tetap menimpa lewat geometri per lembar.
  // BUG URUTAN PRODUKSI (laporan operator "S go/S back masih belum muncul"):
  // tanda tangan datum dicatat SEBELUM cek apakah ada lembar SRU — saat data
  // kasus (fields) tiba lebih dulu daripada lembar Alokasi Aset (urutan dua
  // pesan "Terapkan" yang berbeda), seed jalan sekali sebagai no-op lalu
  // PERMANEN mati: CSP/Exit tetap (0,0) untuk kedua domain. Kini: tanda
  // tangan hanya dicatat bila saat itu lembar SRU SUDAH ada — bila belum,
  // seed diulang begitu snapshot Alokasi Aset bertambah (assetAlloc masuk
  // deps; fungsi seed idempotent — hanya mengisi kekosongan).
  const seedDatumSigRef = useRef<string>('');
  useEffect(() => {
    const l = results?.datum?.datumLeft ?? null;
    const r = results?.datum?.datumRight ?? null;
    if (!l && !r) return;
    const sig = `${l ? `${l.lat},${l.lng}` : ''}|${r ? `${r.lat},${r.lng}` : ''}`;
    const assetsPresent = ((assetAlloc.udara?.assets.length ?? 0) + (assetAlloc.laut?.assets.length ?? 0)) > 0;
    if (seedDatumSigRef.current === sig && assetsPresent) return;
    if (assetsPresent) seedDatumSigRef.current = sig;
    seedIamsarAssetAllocTransitFromDatum(results, store.values);
  }, [results?.datum?.datumLeft, results?.datum?.datumRight, store.values, results, assetAlloc]);

  /** Terapkan satu pilihan S terhitung → draft EA + patch S aset (bila kosong). */
  const applySpacingChoice = (facility: IamsarTrackSpacingFacility, choice: IamsarSpacingChoice) => {
    updateDraft(`ea.c${facility.eaColumn}.s`, String(choice.valueNm));
    const entry = coordinatedAssetEntries.find((item) => item.asset.id === facility.facilityId);
    if (entry && !(entry.asset.sweepWidthNm > 0)) {
      setAssetPatchState((prev) => ({ ...prev, [facility.facilityId]: { ...prev[facility.facilityId], sweepWidthNm: choice.valueNm } }));
    }
    setAutoFilledLog((prev) => [...prev, `S ${facility.name} = ${choice.valueNm} NM (EA baris 10 kolom ${facility.eaColumn}) — ${choice.reason} (${choice.reference})`]);
  };

  /** Terapkan satu pilihan altitude (baris tabel N-5/N-6) → rencana SRU. */
  const applyAltitudeChoice = (facility: IamsarTrackSpacingFacility, altitudeM: number, altitudeFt: number) => {
    setUnitEdits((prev) => ({ ...prev, [facility.facilityId]: { ...(prev[facility.facilityId] ?? { callSign: '', searchAltitudeM: 0, arrivalTime: '', commenceTime: '', searchSequence: 0, searchRole: '' }), searchAltitudeM: altitudeM } }));
    setPlanPatches((prev) => ({ ...prev, [facility.facilityId]: { ...prev[facility.facilityId], searchAltitudeM: altitudeM } }));
    setAutoFilledLog((prev) => [...prev, `Search altitude ${facility.name} = ${altitudeM} m (${altitudeFt} ft — baris Tabel N-5/N-6; lookup Wu memakai baris altitude ini)`]);
  };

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
    // POLA & KECEPATAN (laporan operator: "sudah klik rekomendasi semua, klik
    // simpan, masih ada saja data yang harus diisi — jadi useless"): kode pola
    // rekomendasi sistem (§5.5) dan kecepatan cari SRU terpilih ikut diisi
    // bila masih kosong. Sebelumnya keduanya TIDAK pernah diisi otomatis
    // (rekomendasi hanya ditandai ★ pada opsi) sehingga Simpan selalu
    // tersandung gate pola. Kecepatan mengikuti jalur selectAsset (manual
    // planner tetap menang — hanya mengisi yang kosong).
    if (!patternDraft.code && recommendedPattern
      && (PATTERN_OPTIONS.some((option) => option.value === recommendedPattern.code))) {
      updatePattern('code', recommendedPattern.code as GeometricCode);
      applied.push(`Kode pola ${recommendedPattern.code} — ${recommendedPattern.reason} (IAMSAR Vol II §5.5)`);
    }
    if (!(Number(patternDraft.speedKts) > 0)) {
      const selectionKey = assetSelection || autoSuggestions.sruSelection?.value || '';
      const selected = sruOptions.find(({ domain, asset }) => assetKey(domain, asset) === selectionKey)?.asset;
      const speed = selected?.searchSpeedKts ?? 0;
      if (speed > 0) {
        updatePattern('speedKts', String(speed));
        applied.push(`Kecepatan cari pola = ${speed} kts (V search ${selected?.name ?? ''} — Alokasi Aset)`);
      }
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
      const patchSuggestion = autoSuggestions.assetPatches.find((item) => item.assetId === assetId && Boolean(item.patch.assignedSubArea));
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
    if (id.startsWith('altitude:')) {
      // LAPORAN OPERATOR: notifikasi "Tentukan search altitude" sebelumnya
      // TIDAK punya tombol penyelesaian (resolveNotification mengembalikan
      // null) — satu-satunya jalan adalah Simpan (planFill). Kini tombol
      // "Gunakan rekomendasi" memakai baris Tabel N-5/N-6 ber-W terbesar
      // dari saran engine (sumber sama dengan applyAltitudeChoice).
      const assetId = id.slice('altitude:'.length);
      const fill = autoSuggestions.planFills.find((item) => item.assetId === assetId);
      const altitudeM = fill?.patch.searchAltitudeM ?? 0;
      if (!(altitudeM > 0)) return null;
      const assetName = coordinatedAssetEntries.find((item) => item.asset.id === assetId)?.asset.name
        ?? multiUnits.find((unit) => unit.id === assetId)?.name ?? assetId;
      return {
        label: `Gunakan rekomendasi ${altitudeM} m`,
        run: () => {
          setUnitEdits((prev) => ({ ...prev, [assetId]: { ...(prev[assetId] ?? { callSign: '', searchAltitudeM: 0, arrivalTime: '', commenceTime: '', searchSequence: 0, searchRole: '' }), searchAltitudeM: altitudeM } }));
          setPlanPatches((prev) => ({ ...prev, [assetId]: { ...prev[assetId], searchAltitudeM: altitudeM } }));
          setAutoFilledLog((prev) => [...prev, `Search altitude ${assetName} = ${altitudeM} m (baris Tabel N-5/N-6 dengan W terbesar — dipakai lookup Wu WS2)`]);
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
    // METODE DECONFLICTION — terapkan rekomendasi engine (satu sumber dengan
    // planner; status not-suitable tidak diterapkan — fail-closed).
    if (id === 'deconfliction-method:unresolved' && deconflictionRecommended) {
      const option = deconflictionRecommended;
      return {
        label: `Terapkan rekomendasi: ${IAMSAR_DECONFLICTION_METHOD_LABELS[option.method]}`,
        run: () => {
          setMultiGroup((prev) => ({
            ...prev,
            deconfliction: {
              method: option.method,
              selectedAt: new Date().toISOString(),
              selectedBy: 'sistem (Pusat Keputusan — rekomendasi engine, planner dapat mengubah)',
              statusAtSelection: option.status,
              reasonsAtSelection: [...option.recommendationReasons, ...option.reasons],
              configSnapshot: option.config,
              alternatives: deconflictionComputed.options
                .filter((o) => o.method !== option.method)
                .map((o) => ({ method: o.method, status: o.status, reasons: o.reasons })),
              sourceFingerprint: deconflictionComputed.sourceFingerprint,
              computedAt: deconflictionComputed.computedAt,
            },
          }));
          setAutoFilledLog((prev) => [...prev, `Metode Aircraft Deconfliction = ${IAMSAR_DECONFLICTION_METHOD_LABELS[option.method]} — rekomendasi engine (IAMSAR §7.5.3); planner review di Multi-Unit Planner Bagian D.`]);
        },
      };
    }
    // VERTICAL SEPARATION §5.10.11 — chip menaikkan altitude aircraft yang
    // LEBIH RENDAH sebesar selisih minimum 500 ft dari yang lebih tinggi
    // (keputusan diterapkan planner via tombol — audit tercatat).
    if (id.startsWith('altitude-separation:')) {
      const issue = altitudeSeparationIssues.find((c) => id === `altitude-separation:${c.sruAId}|${c.sruBId}`);
      if (!issue || issue.altitudeAM === null || issue.altitudeBM === null) return null;
      const lowerId = (issue.altitudeAM ?? 0) < (issue.altitudeBM ?? 0) ? issue.sruAId : issue.sruBId;
      const higherM = Math.max(issue.altitudeAM ?? 0, issue.altitudeBM ?? 0);
      const targetM = higherM + Math.ceil(IAMSAR_VERTICAL_SEPARATION_MIN_FT * 0.3048);
      const lowerName = multiUnits.find((u) => u.id === lowerId)?.name ?? lowerId;
      return {
        label: `Naikkan ${lowerName} → ${targetM} m (+500 ft)`,
        run: () => {
          setUnitEdits((prev) => ({ ...prev, [lowerId]: { ...(prev[lowerId] ?? { callSign: '', searchAltitudeM: 0, arrivalTime: '', commenceTime: '', searchSequence: 0, searchRole: '' }), searchAltitudeM: targetM } }));
          setPlanPatches((prev) => ({ ...prev, [lowerId]: { ...prev[lowerId], searchAltitudeM: targetM } }));
          setAutoFilledLog((prev) => [...prev, `Altitude ${lowerName} = ${targetM} m — vertical separation ≥ 150 m (500 ft) terhadap pasangan adjacent (IAMSAR §5.10.11)`]);
        },
      };
    }
    // ASSIGNED ROLE — usulan komposisi worksheet: alut udara / ber-pola =
    // Search Unit; alut laut tanpa pola = Surface Support & Evacuation.
    if (id === 'sru-roles:unassigned') {
      const roleUpdates: Record<string, 'search-unit' | 'surface-support-evacuation' | 'rescue-recovery-support'> = {};
      coordinatedAssetEntries.forEach(({ asset, plan, domain }) => {
        if (multiGroup.sruRoles[asset.id]) return;
        roleUpdates[asset.id] = domain === 'udara' || Boolean(plan?.code) ? 'search-unit' : 'surface-support-evacuation';
      });
      if (Object.keys(roleUpdates).length === 0) return null;
      return {
        label: 'Terapkan usulan role sistem',
        run: () => {
          setMultiGroup((prev) => ({ ...prev, sruRoles: { ...prev.sruRoles, ...roleUpdates } }));
          setAutoFilledLog((prev) => [...prev, `Assigned role diterapkan (komposisi worksheet — IAMSAR Vol II §5.4): ${Object.entries(roleUpdates).map(([id, role]) => `${id} → ${role === 'search-unit' ? 'Search Unit' : 'Surface Support/Evacuation'}`).join(', ')}`]);
        },
      };
    }
    // NO FLY ZONES §7.5.9 — simpan kandidat zona dari True Shared Boundary ke
    // Operation Group (confirmed=false — planner konfirmasi jendela waktu,
    // Search Disposition, dan aturan masuk pada Multi-Unit Planner Bagian E;
    // zona tidak dihitung searched sebelum dikonfirmasi).
    if (id === 'no-fly-zones:pending') {
      if (zoneCandidatesFromOptions.length === 0) return null;
      return {
        label: `Terapkan ${zoneCandidatesFromOptions.length} kandidat zona`,
        run: () => {
          setMultiGroup((prev) => {
            const existing = new Set(prev.zones.map((z) => z.id));
            const added = zoneCandidatesFromOptions
              .filter((c) => !existing.has(c.id))
              .map((c) => ({
                id: c.id,
                type: 'no-fly' as const,
                polygon: c.polygon,
                widthNm: c.widthNm,
                adjacentSubAreas: [c.subAreaAId, c.subAreaBId],
                participatingSruIds: [c.sruAId, c.sruBId],
                activeFrom: '',
                activeUntil: '',
                reason: `Kandidat zona dari True Shared Boundary ${c.subAreaAId}/${c.subAreaBId} (lebar ${c.widthNm} NM) — dibuat otomatis Pusat Keputusan; konfirmasi planner wajib (IAMSAR §7.5.9).`,
                entryConditions: '',
                communicationProcedure: '',
                exitReporting: '',
                disposition: '' as const,
                confirmed: false,
              }));
            return { ...prev, zones: [...prev.zones, ...added] };
          });
          setAutoFilledLog((prev) => [...prev, `${zoneCandidatesFromOptions.length} kandidat No Fly Zone ditambahkan dari shared boundary (IAMSAR §7.5.9) — lengkapi jendela waktu, Search Disposition, dan konfirmasi pada Multi-Unit Planner Bagian E.`]);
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

  const datumKind = draft['ea.datumKind'] ?? '';
  const multiUnits = useMemo(() => {
    const air = readIamsarAssetAllocPersist('udara'); const sea = readIamsarAssetAllocPersist('laut');
    return [air, sea].flatMap((saved) => saved.assets.map((asset) => ({
      id: asset.id, name: asset.name, type: asset.type, searchSpeedKts: asset.searchSpeedKts,
      finalSnm: (() => { const plan = saved.plansByAsset?.[asset.id]; const value = plan?.eaColumn ? Number.parseFloat(store.values[`ea.c${plan.eaColumn}.s`] ?? '') : NaN; return Number.isFinite(value) && value > 0 ? value : null; })(),
      plan: { ...(saved.plansByAsset?.[asset.id] ?? emptyAssetPatternPlan(asset.id)), ...(unitEdits[asset.id] ?? {}) },
    })));
  }, [assetAlloc, open, unitEdits, store.values]);
  // === ENGINE DECONFLICTION (satu sumber dengan Multi-Unit Planner) — dasar
  // rekomendasi notification centre: metode utama, pemisahan altitude §5.10.11,
  // dan kandidat zona (coordination/no-fly §7.5.8/§7.5.9). Simpan menerapkan
  // pilihan yang masih kosong; keputusan planner TIDAK ditimpa.
  const deconflictionComputed = useMemo(() => computeDeconflictionOptions(multiUnits, {
    altitudeReference: multiGroup.altitudeReference,
    visibility: null,
    acoAssigned: multiGroup.acoDecision?.status === 'appointed' || Boolean(multiGroup.aco.trim()),
  }, IAMSAR_COORDINATION_ZONE_GUIDE_WIDTH_NM), [multiUnits, multiGroup.altitudeReference, multiGroup.aco, multiGroup.acoDecision]);
  const deconflictionRecommended = useMemo(
    () => deconflictionComputed.options.find((o) => o.recommendation === 'recommended' && o.status !== 'not-suitable') ?? null,
    [deconflictionComputed],
  );
  // Kandidat zona dari opsi coordination-zones/no-fly-zones (True Shared
  // Boundary — fail-closed; tanpa boundary tidak ada kandidat).
  const zoneCandidatesFromOptions = useMemo(
    () => deconflictionComputed.options.flatMap((o) => {
      const config = o.config as { coordinationZones?: { candidates?: { id: string; polygon: LatLng[]; widthNm: number; subAreaAId: string; subAreaBId: string; sruAId: string; sruBId: string }[] }; noFlyZones?: { candidates?: { id: string; polygon: LatLng[]; widthNm: number; subAreaAId: string; subAreaBId: string; sruAId: string; sruBId: string }[] } };
      return [...(config.coordinationZones?.candidates ?? []), ...(config.noFlyZones?.candidates ?? [])];
    }),
    [deconflictionComputed],
  );
  const altitudeSeparationIssues = useMemo(
    () => deconflictionComputed.altitudeChecks.filter((c) => c.status === 'insufficient-separation'),
    [deconflictionComputed],
  );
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
      // MULTI-UNIT OTOMATIS (laporan operator "belum di otomatisasi sesuai
      // rekomendasi" + "No Fly Zone ga ada rekomendasi"): rekomendasi engine
      // deconfliction tampil sebagai notifikasi dengan tombol terapkan —
      // Simpan menerapkan pilihan kosong; keputusan planner tidak ditimpa.
      if (multiGroup.mode === 'multi') {
        if (!multiGroup.deconfliction?.method) {
          items.push({
            id: 'deconfliction-method:unresolved',
            question: deconflictionRecommended
              ? `Pilih metode Aircraft Deconfliction — rekomendasi sistem: ${IAMSAR_DECONFLICTION_METHOD_LABELS[deconflictionRecommended.method]} (IAMSAR §7.5.3).`
              : 'Pilih metode Aircraft Deconfliction — lengkapi data (altitude/visibilitas/geometri) agar sistem dapat merekomendasikan (IAMSAR §7.5.3).',
          });
        }
        const separationIssue = altitudeSeparationIssues[0];
        if (separationIssue) {
          items.push({
            id: `altitude-separation:${separationIssue.sruAId}|${separationIssue.sruBId}`,
            question: `Pisahkan altitude aircraft adjacent: ${separationIssue.message}`,
          });
        }
        const roleMissing = multiUnits.filter((unit) => !multiGroup.sruRoles[unit.id]);
        if (roleMissing.length > 0) {
          items.push({
            id: 'sru-roles:unassigned',
            question: `Assigned role belum lengkap untuk ${roleMissing.length} SRU (usulan sistem: komposisi worksheet — IAMSAR Vol II §5.4).`,
          });
        }
        if (multiGroup.deconfliction?.method === 'no-fly-zones' && multiGroup.zones.length === 0 && zoneCandidatesFromOptions.length > 0) {
          items.push({
            id: 'no-fly-zones:pending',
            question: `Metode No Fly Zones dipilih — simpan ${zoneCandidatesFromOptions.length} kandidat zona dari True Shared Boundary (IAMSAR §7.5.9), lalu konfirmasi pada Multi-Unit Planner Bagian E.`,
          });
        }
      }
    }
    return items;
  }, [store.values, assetAlloc, multiGroup, multiUnits, deconflictionRecommended, altitudeSeparationIssues, zoneCandidatesFromOptions]);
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
    // ── OPERASI MULTI-UNIT DIATUR SISTEM (laporan operator: "masih ada warning
    // isian — seharusnya semua sudah dibuatkan oleh sistem"): (a) metode
    // independent-sector hanya sah untuk TEPAT satu aircraft + satu vessel
    // (Vol II §5.5.1: "an aircraft and a vessel may be used together to
    // perform independent sector searches of the same area") — komposisi lain
    // dikoreksi ke deconfliction aircraft; (b) Operation ID dibuat dari
    // Case ID + tanggal bila masih kosong; (c) penilaian kebutuhan ACO
    // dijalankan otomatis (tidak menggantung Pending Assessment — §5.10.11)
    // + usulan identitas ACO dari PIC alut udara (§5.4.3: pilot in command
    // dapat ditunjuk sebagai aircraft coordinator saat beberapa aircraft
    // terlibat). Semua keputusan sistem tercatat pada audit trail + log.
    const systemAutoFill: string[] = [];
    let groupNext: IamsarOperationGroup = multiGroup;
    const aircraftEntries = coordinatedAssetEntries.filter(({ domain }) => domain === 'udara');
    const vesselEntries = coordinatedAssetEntries.filter(({ domain }) => domain === 'laut');
    if (groupNext.mode === 'multi' && groupNext.method === 'independent-sector'
      && (aircraftEntries.length !== 1 || vesselEntries.length !== 1)) {
      groupNext = { ...groupNext, method: 'visual' };
      systemAutoFill.push(`Metode koordinasi dikoreksi ke 'visual' (deconfliction aircraft §5.4.3/§7.5.4) — Independent Sector Search hanya untuk tepat 1 aircraft + 1 vessel (Vol II §5.5.1); komposisi saat ini ${aircraftEntries.length} alut udara + ${vesselEntries.length} alut laut pada sub-area masing-masing.`);
    }
    if (groupNext.mode === 'multi' && !groupNext.operationId.trim()) {
      const caseId = (draft['id.caseNumber'] ?? store.values['id.caseNumber'] ?? '').trim();
      const datestamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
      groupNext = { ...groupNext, operationId: caseId ? `OP-${caseId}-${datestamp}` : `OP-${datestamp}` };
      systemAutoFill.push(`Operation ID ${groupNext.operationId} dibuat sistem (Case ID + tanggal).`);
    }
    if (groupNext.mode === 'multi' && aircraftEntries.length >= 2) {
      const acoAssessment = assessAcoRequirement(multiUnits);
      if (!groupNext.acoDecision || groupNext.acoDecision.status === 'pending-assessment') {
        groupNext = {
          ...groupNext,
          acoDecision: {
            status: acoAssessment.required ? 'required' : 'not-appointed',
            assessedAt: new Date().toISOString(),
            detectionReasons: acoAssessment.reasons,
            appointed: groupNext.acoDecision?.appointed ?? { name: '', facility: '', primaryChannel: '', secondaryChannel: '', notes: '' },
            notAppointed: groupNext.acoDecision?.notAppointed ?? { reason: '', basis: '', decidedBy: '', decidedAt: '', alternativeSafetyNotes: '' },
            needsSmcReview: false,
          },
        };
        systemAutoFill.push(`Penilaian ACO dijalankan sistem: ${acoAssessment.required ? 'ACO REQUIRED' : 'kedekatan aircraft belum terdeteksi pada geometri sub-area'} (§5.10.11).`);
      }
      if (!groupNext.aco.trim()) {
        // USULAN ACO dari data kasus: PIC alut udara pertama (captain soal —
        // §5.4.3 "pilot in command ... may be assigned as aircraft coordinator
        // when multiple aircraft are involved"). Bukan angka rekaan: nama
        // diambil dari lembar Alokasi Aset.
        const airWithPic = aircraftEntries.find(({ asset }) => (asset.pic ?? '').trim() !== '');
        if (airWithPic) {
          const proposedName = (airWithPic.asset.pic ?? '').trim();
          groupNext = { ...groupNext, aco: proposedName };
          systemAutoFill.push(`Usulan ACO = ${proposedName} (PIC ${airWithPic.asset.name}, lembar Alokasi Aset — §5.4.3); SMC dapat mengubah pada Multi-Unit Planner.`);
        }
      }
      // ASSIGNED ROLE OTOMATIS (laporan operator "assign role belum di
      // otomatisasi lewat notifikasi centre rekomendasi"): SRU TANPA role
      // diisi usulan komposisi worksheet — alut udara / ber-pola = Search
      // Unit; alut laut tanpa pola = Surface Support & Evacuation (IAMSAR
      // Vol II §5.4). Role yang sudah ditetapkan planner TIDAK ditimpa.
      {
        const roleUpdates: Record<string, 'search-unit' | 'surface-support-evacuation'> = {};
        coordinatedAssetEntries.forEach(({ asset, plan, domain }) => {
          if (groupNext.sruRoles[asset.id]) return;
          roleUpdates[asset.id] = domain === 'udara' || Boolean(plan?.code) ? 'search-unit' : 'surface-support-evacuation';
        });
        if (Object.keys(roleUpdates).length > 0) {
          groupNext = { ...groupNext, sruRoles: { ...groupNext.sruRoles, ...roleUpdates } };
          systemAutoFill.push(`Assigned role otomatis: ${Object.entries(roleUpdates).map(([unitId, role]) => `${unitId} → ${role === 'search-unit' ? 'Search Unit' : 'Surface Support/Evacuation'}`).join(', ')} (komposisi worksheet — IAMSAR Vol II §5.4).`);
        }
      }
      // METODE DECONFLICTION OTOMATIS (laporan operator "masih banyak yang
      // error pada pengaturan multi unit"): bila belum dipilih dan engine
      // merekomendasikan satu metode (kondisi on-scene — IAMSAR §7.5.3),
      // terapkan dengan alasan tercatat; planner dapat mengganti di Bagian D.
      if (!groupNext.deconfliction?.method && deconflictionRecommended) {
        const option = deconflictionRecommended;
        groupNext = {
          ...groupNext,
          deconfliction: {
            method: option.method,
            selectedAt: new Date().toISOString(),
            selectedBy: 'sistem (Pusat Keputusan — rekomendasi engine, planner dapat mengubah)',
            statusAtSelection: option.status,
            reasonsAtSelection: [...option.recommendationReasons, ...option.reasons],
            configSnapshot: option.config,
            alternatives: deconflictionComputed.options
              .filter((o) => o.method !== option.method)
              .map((o) => ({ method: o.method, status: o.status, reasons: o.reasons })),
            sourceFingerprint: deconflictionComputed.sourceFingerprint,
            computedAt: deconflictionComputed.computedAt,
          },
        };
        systemAutoFill.push(`Metode Aircraft Deconfliction = ${IAMSAR_DECONFLICTION_METHOD_LABELS[option.method]} (rekomendasi engine — kondisi on-scene IAMSAR §7.5.3); planner review di Multi-Unit Planner Bagian D.`);
      }
    }
    if (systemAutoFill.length > 0) {
      groupNext = {
        ...groupNext,
        audit: [...groupNext.audit, { id: crypto.randomUUID(), at: new Date().toISOString(), message: 'Penyetelan otomatis sistem (Pusat Keputusan)', decision: systemAutoFill.join(' ') }].slice(-100),
      };
    }
    const prior = (() => { try { return JSON.parse(window.localStorage.getItem(IAMSAR_OPERATION_GROUP_KEY) ?? 'null') as IamsarOperationGroup | null; } catch { return null; } })();
    const groupChanged = JSON.stringify(prior) !== JSON.stringify(groupNext);
    const savedGroup: IamsarOperationGroup = groupChanged ? {
      ...groupNext,
      audit: [...groupNext.audit, { id: crypto.randomUUID(), at: new Date().toISOString(), message: 'Simpan keputusan Operation Group', decision: groupNext.mode === 'multi' ? `${groupNext.method}; Operation ID ${groupNext.operationId || '(belum diisi)'}` : 'single-unit mode' }].slice(-100),
    } : groupNext;
    try {
      window.localStorage.setItem(IAMSAR_OPERATION_GROUP_KEY, JSON.stringify(savedGroup));
      window.dispatchEvent(new Event(IAMSAR_OPERATION_GROUP_CHANGED_EVENT));
    } catch { toast.error('Keputusan multi-unit tidak dapat disimpan di penyimpanan browser.'); }
    // AUTO-FILL rencana per SRU (permintaan operator): patch manual dari tombol
    // notifikasi MENANG, saran engine hanya mengisi field yang masih KOSONG.
    const autoFillSummary: string[] = [...systemAutoFill];
    // PENGAMAN S GO/S BACK (laporan operator: "setelah menggunakan rekomendasi
    // dari notifikasi keputusan, nilai S go dan S back hilang"): rencana yang
    // mendapat KODE pola tetapi BELUM punya pusat/ukuran membuat lembar EST
    // fail-closed §18.1 (routePlans memblokir transit — S go/S back justru
    // hilang). Kode pola DITUNDA: rencana ditulis TANPA kode dulu (EST tetap
    // memakai CSP/Exit global hasil seed — S go/S back tetap terhitung), dan
    // kode dipulihkan di bawah begitu kotak area terhitung (patch geometri).
    const deferredPlanCodes: Record<string, string> = {};
    for (const domain of ['udara', 'laut'] as const) {
      const persist = readIamsarAssetAllocPersist(domain);
      const plansByAsset = { ...(persist.plansByAsset ?? {}) };
      const assetsNext = persist.assets.map((asset) => {
        const decision = unitEdits[asset.id];
        const manualPatch = planPatches[asset.id];
        // ALTITUDE (laporan operator "nilai altitude belum terisi walaupun di
        // notifikasi center sudah dikonfirmasi"): `decision` hanya snapshot
        // saat dialog DIBUKA — bila ikut di-spread, nilai basi/0 MENIMPA
        // altitude yang sudah diadopsi worksheet setelah itu. Perubahan
        // altitude dari dialog SELALU masuk `planPatches` (applyAltitudeChoice
        // / chip altitude & altitude-separation) yang di-merge SETELAH
        // decision → cukup strip searchAltitudeM dari decision (aturan b.2:
        // pilihan planner via planPatches tetap menang; worksheet menang atas
        // snapshot basi).
        const { searchAltitudeM: _dropAlt, ...decisionRest } = decision ?? {};
        void _dropAlt;
        let plan: IamsarAssetPatternPlan = { ...(persist.plansByAsset?.[asset.id] ?? emptyAssetPatternPlan(asset.id)), ...(decisionRest ?? {}) };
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
        if (plan.code !== '' && plan.center === null) {
          deferredPlanCodes[asset.id] = plan.code;
          plan = { ...plan, code: '' };
        }
        if (decision || manualPatch || Object.keys(plan).length > 0) plansByAsset[asset.id] = plan;
        // Patch aset: sub-area DAN track spacing S dari rantai tabel IAMSAR —
        // masing-masing hanya bila field lamanya masih kosong (planner menang).
        const mergedAssetPatch: Partial<SruAssetInput> = {
          ...(autoSuggestions.assetPatches.find((item) => item.assetId === asset.id)?.patch ?? {}),
          ...(assetPatchState[asset.id] ?? {}),
        };
        const nextAsset: SruAssetInput = { ...asset };
        let assetPatched = false;
        if (mergedAssetPatch.assignedSubArea && !(asset.assignedSubArea && asset.assignedSubArea !== '-')) {
          nextAsset.assignedSubArea = mergedAssetPatch.assignedSubArea;
          autoFillSummary.push(`${asset.name} → sub-area ${mergedAssetPatch.assignedSubArea} (App. L-23)`);
          assetPatched = true;
        }
        if (mergedAssetPatch.sweepWidthNm != null && mergedAssetPatch.sweepWidthNm > 0 && !(asset.sweepWidthNm > 0)) {
          nextAsset.sweepWidthNm = mergedAssetPatch.sweepWidthNm;
          autoFillSummary.push(`${asset.name} → S ${mergedAssetPatch.sweepWidthNm} NM (tabel App. N → So → nearest assignable)`);
          assetPatched = true;
        }
        return assetPatched ? nextAsset : asset;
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

    // SEARCH ALTITUDE (alut udara) → kolom Zta baris 7 (zta.c{n}.r7) — wiring
    // WS2: lookup Tabel N-5/N-6 membaca altitude HANYA dari kunci itu, jadi
    // pilihan sistem (baris dengan W terbesar) diteruskan ke kolom assignment.
    // HANYA kolom kosong yang diisi (planner menang). Sumber: rencana SRU yang
    // baru ditulis di atas (patch manual chip + auto-fill baris W terbesar).
    // PEMETAAN KOLOM DISATUKAN dengan engine (aturan b.2): kolom = hasil
    // pencocokan alokasi di results.zta (identitas r1/r2 atau fallback posisi
    // ztaColumnInputs) dulu — eaColumn/index hanya fallback terakhir, sehingga
    // r7 tidak tertulis di kolom yang salah.
    const altitudeColumnByAllocation = new Map<string, number>();
    (results?.zta?.columns ?? []).forEach((col, idx) => {
      if (col.allocation && !altitudeColumnByAllocation.has(col.allocation.assetId)) {
        altitudeColumnByAllocation.set(col.allocation.assetId, idx + 1);
      }
    });
    const altitudeColumnFallback = new Map(coordinatedAssetEntries.map((entry, idx) => [entry.asset.id, entry.plan?.eaColumn || idx + 1] as const));
    const airPersist = readIamsarAssetAllocPersist('udara');
    airPersist.assets.forEach((asset, idx) => {
      const plan = airPersist.plansByAsset?.[asset.id];
      const altitudeM = plan?.searchAltitudeM ?? 0;
      if (!(altitudeM > 0)) return;
      const column = altitudeColumnByAllocation.get(asset.id)
        ?? (plan && plan.eaColumn >= 1 ? plan.eaColumn : (altitudeColumnFallback.get(asset.id) ?? idx + 1));
      const key = `zta.c${column}.r7`;
      if ((values[key] ?? '').trim() !== '' || (store.values[key] ?? '').trim() !== '') return;
      const altitudeFt = Math.round(altitudeM / 0.3048);
      values[key] = String(altitudeFt);
      autoFillSummary.push(`${asset.name}: search altitude ${altitudeFt} ft → Zta kolom ${column} baris 7 (baris Tabel N-5/N-6 dengan W terbesar — dipakai lookup Wu WS2)`);
    });

    // SUNSET REFERENCE otomatis per kolom Zta (keputusan sistem — planner
    // menang; permintaan operator "semua harus berjalan otomatis"): kolom
    // ber-alokasi tanpa pilihan memakai G.1/G.2 dari engine Datum — BOTH bila
    // kedua titik ada (konservatif: sunset lebih awal jadi batas daylight,
    // kebijakan §3/§4), satu titik → titik itu. Tanpa datum engine → dibiarkan
    // kosong (fail-closed, tanpa rekaan).
    const datumLeftPt = results?.datum?.datumLeft ?? null;
    const datumRightPt = results?.datum?.datumRight ?? null;
    const sunsetRefValue: 'G1' | 'G2' | 'BOTH' | '' =
      datumLeftPt && datumRightPt ? 'BOTH' : datumLeftPt ? 'G1' : datumRightPt ? 'G2' : '';
    if (sunsetRefValue) {
      const ztaColumns = results?.zta?.columns ?? [];
      ztaColumns.forEach((col, colIdx) => {
        if (!col.allocation) return;
        const key = `zta.c${colIdx + 1}.sunsetRef`;
        if ((values[key] ?? '').trim() !== '') return;
        if ((store.values[key] ?? '').trim() !== '') return;
        values[key] = sunsetRefValue;
        autoFillSummary.push(`Sunset reference kolom ${colIdx + 1} = ${sunsetRefValue} (titik datum engine — batas daylight per fasilitas)`);
      });
    }

    // SEED RANTAI WAKTU/TRANSIT (keputusan sistem — planner menang; permintaan
    // operator "semua harus berjalan otomatis") — satu sumber logika dengan
    // lembar Alokasi Aset (seedIamsarAssetAllocTransitFromDatum): CSP/Exit
    // global kosong diisi titik datum engine, waktu keberangkat lembar kosong
    // diisi Datum Time kasus; rencana Search Pattern lengkap selalu menimpa
    // lewat geometri pola per lembar (assetRouteForPlan — route plan menang).
    autoFillSummary.push(...seedIamsarAssetAllocTransitFromDatum(results, store.values));
    emitIamsarAiFieldUpdate({ formId: 'iamsar-ea', values });
    const nextStore: IamsarFormStore = { ...store, values: { ...store.values, ...values } };
    const nextResults = buildIamsarResults(nextStore, assetAlloc);
    const overlay = buildIamsarMapOverlay(nextStore, nextResults);
    const area = overlay.searchArea;
    // GATE DIHITUNG ULANG DARI NILAI GABUNGAN PASCA-ISI-OTOMATIS (laporan
    // operator: "klik rekomendasi semua + simpan masih minta isian — jadi
    // useless"): boolean areaRequiredMissing/patternMissing dihitung saat
    // render dari STORE, sedangkan Simpan menulis saran ke `values` (draft) —
    // pada simpan pertama gate masih memakai nilai basi sehingga toast selalu
    // "lengkapi pilihan yang masih kosong" meski isian sudah terisi. Kini
    // kelengkapan dinilai dari `values` (draft + saran yang baru ditulis).
    const mergedKind = (values['ea.datumKind'] ?? '') || (store.values['ea.datumKind'] ?? '');
    const sNmMerged = Number(values['ea.c1.s']) || Number(store.values['ea.c1.s']);
    const orientationMerged = orientationOverride
      ? Number(values['ea.orientation'])
      : orientationAuto?.value ?? NaN;
    const areaComplete = !!mergedKind
      && !!(values['ea.fsMode'] ?? store.values['ea.fsMode'])
      && sNmMerged > 0
      && Number.isFinite(orientationMerged) && orientationMerged >= 0 && orientationMerged < 360
      && (mergedKind !== 'leeway' || (!!values['ea.areaShape'] && values['ea.areaShapeConfirmed'] === 'ya'))
      && (mergedKind !== 'line' || !!values['ea.ext']);
    // GEOMETRI RENCANA PER-SRU DARI KOTAK AREA (laporan operator: setelah
    // "rekomendasi semua + simpan", S go/S back lembar EST Asli+Overlay justru
    // HILANG — rencana ber-kode tanpa titik membuat lembar fail-closed §18.1).
    // planFill memo (autoSuggestions) dihitung dari hasil SEBELUM simpan —
    // kotak area belum tersedia saat itu, jadi rencana baru mendapat kode
    // tanpa pusat/ukuran. Kini, begitu kotak area terhitung, rencana ber-kode
    // yang masih tanpa geometri diisi pusat/ukuran/orientasi area → rencana
    // lengkap → rute & Transit Go/Back (S go/S back) terhitung engine pola.
    if (area && areaComplete) {
      const planOrientation = Number(patternDraft.orientationDeg) > 0
        ? Number(patternDraft.orientationDeg)
        : Number(values['ea.orientation']) || 0;
      // Kolom EA per aset (pemetaan sama dengan wiring altitude → zta.c{n}.r7):
      // kolom = hasil pencocokan alokasi di results.zta (identitas r1/r2),
      // fallback posisi daftar terkoordinasi.
      const allocationColumnByAsset = new Map<string, number>();
      (results?.zta?.columns ?? []).forEach((col, idx) => {
        if (col.allocation && !allocationColumnByAsset.has(col.allocation.assetId)) {
          allocationColumnByAsset.set(col.allocation.assetId, idx + 1);
        }
      });
      const allocationColumnFallback = new Map(coordinatedAssetEntries.map((entry, idx) => [entry.asset.id, entry.plan?.eaColumn || idx + 1] as const));
      for (const patchDomain of ['udara', 'laut'] as const) {
        const persist = readIamsarAssetAllocPersist(patchDomain);
        const plansByAsset = { ...(persist.plansByAsset ?? {}) };
        let patched = false;
        for (const asset of persist.assets) {
          const plan = plansByAsset[asset.id];
          // SKIP hanya bila geometri SUDAH ada (center). Rencana ber-kode
          // tanpa center justru kasus yang HARUS dipatch (bug kondisi lama
          // `plan.code ||` men-skipp rencana itu — geometri tak pernah
          // terisi). Kode yang DITUNDA di atas dipulihkan bersama geometri.
          if (!plan || plan.center) continue;
          // Kode yang DITUNDA (lihat pengaman S go/S back di atas) dipulihkan
          // bersama geometri; rencana tanpa kode pun siapkan geometri (dipakai
          // bila kode datang dari Simpan/saran berikutnya).
          const deferredCode = deferredPlanCodes[asset.id];
          const code = plan.code !== '' ? plan.code : deferredCode ?? '';
          const eaColumn = plan.eaColumn >= 1
            ? plan.eaColumn
            : allocationColumnByAsset.get(asset.id) ?? allocationColumnFallback.get(asset.id) ?? 0;
          plansByAsset[asset.id] = {
            ...plan,
            code: (code || plan.code) as IamsarAssetPatternPlan['code'],
            center: area.center,
            lengthNm: area.lengthNm,
            widthNm: area.widthNm,
            orientationDeg: planOrientation,
            eaColumn,
            // Tanpa kolom EA terpetakan, S preliminary = S final EA saat ini
            // (baris 10) supaya geometri/transit rencana tetap terhitung
            // (resolveEffectiveTrackSpacing jalur PRELIMINARY).
            prelimSnm: eaColumn >= 1 || plan.prelimSnm > 0 ? plan.prelimSnm : Math.round(sNmMerged * 100) / 100,
            prelimSource: eaColumn >= 1 || plan.prelimSnm > 0 ? plan.prelimSource : 'EA baris 10 (S final saat Simpan keputusan)',
          };
          patched = true;
        }
        if (patched) {
          writeIamsarAssetAllocPersist(patchDomain, { ...persist, plansByAsset });
          autoFillSummary.push(`Geometri rencana ${persist.assets.length} lembar ${patchDomain} = kotak area EA (pusat ${area.center.lat.toFixed(2)}, ${area.center.lng.toFixed(2)} · ${area.lengthNm.toFixed(1)}×${area.widthNm.toFixed(1)} NM) — Transit Go/Back rencana terhitung`);
        }
      }
    }
    const patternSpacingNm = Number(patternDraft.trackSpacingNm) > 0
      ? Number(patternDraft.trackSpacingNm)
      : (Number(values['ea.c1.s']) || Number(store.values['ea.c1.s']));
    const patternComplete = !!patternDraft.code
      && patternSpacingNm > 0
      && Number(patternDraft.speedKts) > 0
      && !!assetSelection
      && Number.isFinite(Number(patternDraft.orientationDeg)) && Number(patternDraft.orientationDeg) >= 0 && Number(patternDraft.orientationDeg) < 360
      && (!['SS', 'VS'].includes(patternDraft.code) || !!patternDraft.turnDirection)
      && (patternDraft.code !== 'VS'
        ? true
        : Number(patternDraft.sectorAngleDeg) > 0 && Number(patternDraft.sectorAngleDeg) <= 360 && Number(patternDraft.sectorLegLengthNm) > 0 && Number(patternDraft.sectorLegCount) >= 3);
    if (area && areaComplete) {
      const nextPattern: Partial<IamsarPatternInputs> = {
        mode: 'pattern',
        code: patternDraft.code as GeometricCode,
        lat: String(area.center.lat),
        lng: String(area.center.lng),
        trackSpacingNm: Number(patternDraft.trackSpacingNm) > 0 ? patternDraft.trackSpacingNm : values['ea.c1.s'] || store.values['ea.c1.s'] || '',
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
      if (!patternComplete) {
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
    if (!areaComplete && !area) {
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
                <div className="rounded-lg border border-slate-200 bg-white p-3 sm:col-span-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-slate-700">Track Spacing (S) — EA Worksheet (Appendix L-7, Line 10)</p>
                    <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-800">Pilihan dari tabel/kurva IAMSAR — bukan isian manual</span>
                  </div>
                  {spacingFacilities.length === 0 && (
                    <p className="mt-1 text-[11px] text-slate-500">Belum ada SRU pada Alokasi Aset — S per fasilitas mengikuti worksheet Effort Allocation.</p>
                  )}
                  {spacingFacilities.length > 0 && <div className="mt-2 space-y-2">
                    {spacingFacilities.map((facility) => {
                      const currentKey = `ea.c${facility.eaColumn}.s`;
                      const currentValue = (draft[currentKey] ?? store.values[currentKey] ?? '').trim();
                      return (
                        <div key={facility.facilityId} className="rounded border border-slate-200 bg-slate-50 p-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-xs font-bold text-slate-900">{facility.name} <span className="font-normal text-slate-500">· kolom EA {facility.eaColumn} · {facility.domain}</span></p>
                            {currentValue !== '' && <span className="rounded-full border border-emerald-300 bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-900">S = {currentValue} NM</span>}
                          </div>
                          {facility.wNm !== null && <p className="mt-1 text-[10px] text-slate-600">W {facility.wNm} NM{facility.coNm !== null ? ` · Co ${facility.coNm.toFixed(3)}` : ''}{facility.soNm !== null ? ` · So ${facility.soNm.toFixed(2)} NM (W/Co, EA baris 9)` : ''} — {facility.sources.join(' ; ')}</p>}
                          {facility.errors.length > 0 && facility.choices.length === 0 && <p className="mt-1 text-[10px] text-amber-800">{facility.errors.join(' ')}</p>}
                          {currentValue === '' && facility.choices.length > 0 && (
                            <div className="mt-1.5 flex flex-wrap gap-1.5">
                              {facility.choices.map((choice) => (
                                <button key={`${choice.kind}-${choice.valueNm}`} type="button" onClick={() => applySpacingChoice(facility, choice)} title={`${choice.reason} — ${choice.reference}`} className={`rounded px-2 py-1 text-[10px] font-bold ${choice.kind === 'nearest-assignable-05' ? 'bg-emerald-700 text-white hover:bg-emerald-600' : 'border border-emerald-300 bg-white text-emerald-900 hover:bg-emerald-50'}`}>{choice.label}</button>
                              ))}
                            </div>
                          )}
                          {facility.needsAltitude && <p className="mt-1.5 text-[10px] text-amber-800">Alut udara tanpa search altitude — lookup Tabel N-5/N-6 memakai baris altitude (pilih pada tabel Multi-unit Bagian C, atau auto-fill memilih baris dengan W terbesar saat Simpan).</p>}
                        </div>
                      );
                    })}
                  </div>}
                  <p className="mt-1 text-[10px] text-slate-500">Rantai IAMSAR: Wu (Tabel N-4/N-5/N-6) × fw (N-7) × fv (N-8) = W (Zta baris 12) → So = W/Co (EA baris 9) → S nearest assignable (EA baris 10). S + jarak transit go/back lembar EST → TSF → OSE → Zta.</p>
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
                  <p className="text-xs font-semibold text-slate-700">Pattern orientation (°T) — otomatis</p>
                  <p className="mt-1 text-sm font-bold text-slate-900">{Number(patternDraft.orientationDeg) > 0 ? `${patternDraft.orientationDeg}°T` : 'Belum ditentukan'}</p>
                  {autoSuggestions.patternOrientationDeg && !(Number(patternDraft.orientationDeg) > 0) && (
                    <button type="button" onClick={() => {
                      updatePattern('orientationDeg', String(autoSuggestions.patternOrientationDeg!.value));
                      setAutoFilledLog((prev) => [...prev, `Pattern orientation ${autoSuggestions.patternOrientationDeg!.value}°T — ${autoSuggestions.patternOrientationDeg!.source}`]);
                    }} title={autoSuggestions.patternOrientationDeg.source} className="mt-1 rounded bg-emerald-700 px-2 py-1 text-[10px] font-bold text-white hover:bg-emerald-600">
                      Isi otomatis: {autoSuggestions.patternOrientationDeg.value}°T (arah drift/LKP → Datum)
                    </button>
                  )}
                  <p className="mt-1 text-[11px] text-slate-500">Dari arah drift LKP → Titik Datum / orientasi area (App. L-13) — tidak diketik manual; koreksi beralasan tetap tersedia pada worksheet Search Pattern.</p>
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
                {patternDraft.code === 'VS' && (
                  <div className="rounded-lg border border-slate-200 bg-white p-3 sm:col-span-2">
                    <p className="text-xs font-semibold text-slate-700">Sector Visual Search — otomatis (§5.5.1/§5.5.3)</p>
                    <p className="mt-1 text-sm font-bold text-slate-900">
                      {Number(patternDraft.sectorAngleDeg) > 0
                        ? `${patternDraft.sectorAngleDeg}° · ${patternDraft.sectorLegCount} leg · radius ${patternDraft.sectorLegLengthNm} NM`
                        : 'Belum ditentukan'}
                    </p>
                    {autoSuggestions.vsSector && !(Number(patternDraft.sectorAngleDeg) > 0) && (
                      <button type="button" onClick={() => {
                        const sector = autoSuggestions.vsSector!;
                        updatePattern('sectorAngleDeg', String(sector.sectorAngleDeg));
                        updatePattern('sectorLegLengthNm', String(sector.sectorLegLengthNm));
                        updatePattern('sectorLegCount', String(sector.sectorLegCount));
                        setAutoFilledLog((prev) => [...prev, `VS sector ${sector.sectorAngleDeg}° / 3 leg / ${sector.sectorLegLengthNm} NM — ${sector.reason}`]);
                      }} className="mt-1 rounded bg-emerald-700 px-2 py-1 text-[10px] font-bold text-white hover:bg-emerald-600">
                        Isi otomatis sektor VS: {autoSuggestions.vsSector.sectorAngleDeg}° · 3 leg · {autoSuggestions.vsSector.sectorLegLengthNm} NM (§5.5.1/§5.5.3)
                      </button>
                    )}
                    <p className="mt-1 text-[11px] text-slate-500">Sektor 120°, minimal 3 leg; radius dijepit ke batas §5.5.1 (pesawat 5-20 NM, kapal 2-5 NM) — dihitung sistem dari lebar area, tanpa isian manual.</p>
                  </div>
                )}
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
                  {/* KANAL & SITREP = PILIHAN (bukan teks bebas — permintaan
                      operator): opsi dari ketentuan/default IAMSAR yang sudah
                      menjadi nilai sistem; nilai lama tersimpan tetap tampil. */}
                  <SelectField label="Primary Communication Channel" value={multiGroup.primaryChannel} onChange={(value) => setMultiGroup((prev) => ({ ...prev, primaryChannel: value }))} options={withStoredOption([
                    { value: IAMSAR_DEFAULT_PRIMARY_CHANNEL, label: `${IAMSAR_DEFAULT_PRIMARY_CHANNEL} — default sistem` },
                    { value: '123.1 MHz — on-scene aircraft', label: '123.1 MHz — on-scene aircraft' },
                    { value: 'VHF Ch 16 (156.8 MHz) — maritime', label: 'VHF Ch 16 (156.8 MHz) — maritime' },
                    { value: 'Ch 16 + 123.1 MHz (air + surface)', label: 'Ch 16 + 123.1 MHz (air + surface)' },
                  ], multiGroup.primaryChannel)} />
                  <p className="text-[10px] font-normal text-slate-500 sm:col-span-2">Pilihan dari default IAMSAR (on-scene 123.1 MHz aircraft; VHF Ch 16 koordinasi awal maritime) — tidak mengetik kanal manual; nilai lama yang tersimpan tetap tersedia sebagai opsi.</p>
                  <SelectField label="Secondary Communication Channel (opsional)" value={multiGroup.secondaryChannel} onChange={(value) => setMultiGroup((prev) => ({ ...prev, secondaryChannel: value }))} options={withStoredOption([
                    { value: '', label: '— tidak dipakai' },
                    { value: 'VHF Ch 16 (156.8 MHz) — maritime', label: 'VHF Ch 16 (156.8 MHz) — maritime' },
                    { value: '123.1 MHz — on-scene aircraft', label: '123.1 MHz — on-scene aircraft' },
                  ], multiGroup.secondaryChannel)} />
                  <SelectField label="SITREP Schedule" value={multiGroup.sitrepSchedule} onChange={(value) => setMultiGroup((prev) => ({ ...prev, sitrepSchedule: value }))} options={withStoredOption([
                    { value: IAMSAR_DEFAULT_SITREP_SCHEDULE, label: `${IAMSAR_DEFAULT_SITREP_SCHEDULE} — default sistem` },
                    { value: 'Progress SITREP setiap 30 menit', label: 'Progress SITREP setiap 30 menit' },
                    { value: 'Progress SITREP setiap 60 menit', label: 'Progress SITREP setiap 60 menit' },
                    { value: 'SITREP saat ada perubahan signifikan (special SITREP)', label: 'SITREP saat ada perubahan signifikan (special SITREP)' },
                  ], multiGroup.sitrepSchedule)} />
                </>}
              </div>

              {multiGroup.mode === 'multi' && <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
                <h4 className="bg-slate-100 px-3 py-2 text-xs font-bold">Rencana per SRU — otomatis dari worksheet &amp; kasus AI (tanpa isian manual; pilihan tampil hanya bila data belum ada)</h4>
                <table className="w-full min-w-[980px] text-left text-[10px]"><thead><tr className="bg-slate-50"><th className="p-2">SRU</th><th className="p-2">Call sign</th><th className="p-2">Altitude</th><th className="p-2">ETA</th><th className="p-2">Commence search</th><th className="p-2">Sequence</th><th className="p-2">Role</th><th className="p-2">Track spacing S</th></tr></thead><tbody>
                  {multiUnits.map((unit) => {
                    const value = unitEdits[unit.id] ?? { callSign:'', searchAltitudeM:0, arrivalTime:'', commenceTime:'', searchSequence:0, searchRole:'' as const };
                    const facility = spacingFacilities.find((f) => f.facilityId === unit.id);
                    const sKey = `ea.c${facility?.eaColumn ?? 1}.s`;
                    const sCurrent = (draft[sKey] ?? store.values[sKey] ?? '').trim();
                    const isAir = ['fixed-wing-aircraft','helicopter'].includes(unit.type);
                    return <tr key={unit.id} className="border-t align-top"><td className="p-2">{unit.name}<div className="font-mono text-slate-500">{unit.id} · {unit.plan.subAreaId} · {unit.plan.code || 'pola belum dipilih'}</div></td>
                      <td className="p-2">{value.callSign || unit.name}<div className="text-slate-500">otomatis dari Alokasi Aset / kasus AI</div></td>
                      <td className="p-2">{!isAir ? '— (SRU laut)' : (unit.plan.searchAltitudeM > 0 ? <span>{unit.plan.searchAltitudeM} m<div className="text-slate-500">otomatis / pilihan planner</div></span> : (
                        facility && facility.altitudeAlternatives.length > 0 ? <div>
                          <div className="text-slate-500">pilih baris altitude Tabel N-5/N-6:</div>
                          {facility.altitudeAlternatives.map((alt) => (
                            <button key={alt.altitudeFt} type="button" onClick={() => applyAltitudeChoice(facility, alt.altitudeM, alt.altitudeFt)} title={`${alt.sources.join(' ; ')}${alt.recommendedNm !== null ? ` — S ${alt.recommendedNm} NM` : ''}`} className="mt-1 mr-1 inline-block rounded border border-emerald-300 bg-white px-1.5 py-0.5 font-bold text-emerald-900 hover:bg-emerald-50">{alt.altitudeM} m ({alt.altitudeFt} ft){alt.recommendedNm !== null ? ` → S ${alt.recommendedNm}` : ''}</button>
                          ))}
                        </div> : <div className="text-amber-800">Sistem mengisi otomatis saat Simpan (baris Tabel N-5/N-6 dengan W terbesar)</div>
                      ))}</td>
                      <td className="p-2">{value.arrivalTime || '— otomatis: keberangkatan + Tr Go'}</td>
                      <td className="p-2">{value.commenceTime || '— otomatis: ETA on-scene'}</td>
                      <td className="p-2">{value.searchSequence || '— otomatis urut daftar SRU'}</td>
                      <td className="p-2">{value.searchRole || '— otomatis dari domain SRU'}</td>
                      <td className="p-2">{sCurrent !== '' ? <span className="font-bold text-emerald-900">{sCurrent} NM</span> : facility && facility.choices.length > 0 ? <div>
                        {facility.choices.map((choice) => (
                          <button key={`${choice.kind}-${choice.valueNm}`} type="button" onClick={() => applySpacingChoice(facility, choice)} title={`${choice.reason} — ${choice.reference}`} className={`mr-1 mb-1 inline-block rounded px-1.5 py-0.5 font-bold ${choice.kind === 'nearest-assignable-05' ? 'bg-emerald-700 text-white hover:bg-emerald-600' : 'border border-emerald-300 bg-white text-emerald-900 hover:bg-emerald-50'}`}>{choice.valueNm} NM{choice.kind === 'nearest-assignable-05' ? ' ★' : ''}</button>
                        ))}
                        <div className="text-slate-500">So {facility.soNm !== null ? facility.soNm.toFixed(2) : '—'} NM · W {facility.wNm ?? '—'} NM (App. N → EA baris 9/10)</div>
                      </div> : <span className="text-amber-800">Menunggu data tabel App. N (visibilitas/objek pencarian) — auto-fill saat Simpan bila tersedia</span>}</td>
                    </tr>;
                  })}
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
                  <div className="text-xs font-semibold text-slate-700">Turn time between legs (menit) — pilihan sistem, bukan isian manual
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {([
                        { v: 0, label: '0 — baseline teoritis' },
                        { v: 1, label: '1 — standard rate 3°/s, belok 180° (60 s)' },
                        { v: 2, label: '2 menit' },
                        { v: 3, label: '3 menit' },
                        { v: 5, label: '5 menit' },
                      ] as const).map((opt) => (
                        <button key={opt.v} type="button" onClick={() => setMultiGroup((prev) => ({ ...prev, cscTurnTimeMinutes: opt.v }))} className={`rounded px-2 py-1 text-[10px] font-bold ${multiGroup.cscTurnTimeMinutes === opt.v ? 'bg-emerald-700 text-white hover:bg-emerald-600' : 'border border-emerald-300 bg-white text-emerald-900 hover:bg-emerald-50'}`}>{opt.label}</button>
                      ))}
                    </div>
                    <span className="mt-1 block text-[10px] font-normal">Kemampuan manuver aircraft/PIC tidak ditetapkan angkanya oleh IAMSAR — sistem menyediakan pilihan umum (1 menit = belokan 180° pada standard rate 3°/s). 0 = baseline teoritis tanpa waktu manuver; pilihan aktual sebaiknya dikonfirmasi PIC.</span>
                  </div>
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
