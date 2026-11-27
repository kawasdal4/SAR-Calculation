'use client';

import { useEffect, useMemo, useState } from 'react';
import { Bell, Check, MapPinned, Plus, Trash2 } from 'lucide-react';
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
import { bearingDeg } from '@/lib/sar/geo';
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
import { EMPTY_IAMSAR_OPERATION_GROUP, IAMSAR_OPERATION_GROUP_CHANGED_EVENT, IAMSAR_OPERATION_GROUP_KEY, proposeCoordinationZone, sanitizeIamsarOperationGroup, validateIamsarCsc, validateIamsarMultiUnit, validateIamsarPolygon, validateIamsarSubAreas, validateZoneIntersections, type IamsarOperationalZone, type IamsarOperationGroup } from '@/methods/iamsar/multiUnit';
import { readIamsarAssetAllocPersist, writeIamsarAssetAllocPersist } from '@/lib/sar/iamsarAssetAllocStore';
import { emptyAssetPatternPlan } from '@/methods/iamsar/assetPattern';
import type { IamsarAssetPatternPlan } from '@/methods/iamsar/assetPattern';

const FIELD_LABELS: Record<string, string> = {
  'ea.datumKind': 'Jenis sebaran posisi korban',
  'ea.fsMode': 'Kondisi pencarian yang diperkirakan',
  'ea.orientation': 'Orientasi Area Pencarian (°T)',
  'ea.areaShape': 'Bentuk kotak untuk posisi yang menyebar',
  'ea.ext': 'Perpanjangan garis datum',
  'ea.extEnd': 'Ujung garis yang diperpanjang',
  'map.domain': 'Peta utama yang ingin digunakan',
  'pattern-code': 'Pilih bentuk pola pencarian',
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
  const [zoneType, setZoneType] = useState<IamsarOperationalZone['type']>('coordination');
  const [zoneCoordinates, setZoneCoordinates] = useState('');
  const [zoneWidth, setZoneWidth] = useState('');
  const [zoneSubAreas, setZoneSubAreas] = useState<string[]>([]);
  const [zoneSruIds, setZoneSruIds] = useState<string[]>([]);
  const [zoneReason, setZoneReason] = useState('');
  const [zoneActiveFrom, setZoneActiveFrom] = useState('');
  const [zoneActiveUntil, setZoneActiveUntil] = useState('');
  const [zoneEntry, setZoneEntry] = useState('');
  const [zoneComms, setZoneComms] = useState('');
  const [zoneExit, setZoneExit] = useState('');
  const [zoneDisposition, setZoneDisposition] = useState<IamsarOperationalZone['disposition']>('');
  const [zoneConfirmed, setZoneConfirmed] = useState(false);
  const [unitEdits, setUnitEdits] = useState<Record<string, Pick<IamsarAssetPatternPlan, 'callSign' | 'searchAltitudeM' | 'arrivalTime' | 'commenceTime' | 'searchSequence' | 'searchRole'>>>({});
  // Koreksi manual orientasi area — hanya aktif dengan alasan tercatat
  // (permintaan operator: otomatis per jenis datum, manual harus ber-alasan).
  const [orientationOverride, setOrientationOverride] = useState(false);
  const [orientationReason, setOrientationReason] = useState('');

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
    try { setMultiGroup(sanitizeIamsarOperationGroup(JSON.parse(window.localStorage.getItem(IAMSAR_OPERATION_GROUP_KEY) ?? 'null'))); }
    catch { setMultiGroup(EMPTY_IAMSAR_OPERATION_GROUP); }
    const airPersist = readIamsarAssetAllocPersist('udara'); const seaPersist = readIamsarAssetAllocPersist('laut');
    setUnitEdits(Object.fromEntries([...airPersist.assets.map((asset) => ({ asset, plan: airPersist.plansByAsset?.[asset.id] })), ...seaPersist.assets.map((asset) => ({ asset, plan: seaPersist.plansByAsset?.[asset.id] }))].map(({ asset, plan }) => [asset.id, {
      callSign: plan?.callSign ?? '', searchAltitudeM: plan?.searchAltitudeM ?? 0, arrivalTime: plan?.arrivalTime ?? '', commenceTime: plan?.commenceTime ?? '', searchSequence: plan?.searchSequence ?? 0, searchRole: plan?.searchRole ?? '',
    }])));
    setZoneCoordinates(''); setZoneWidth(''); setZoneSubAreas([]); setZoneSruIds([]); setZoneReason('');
    setZoneActiveFrom(''); setZoneActiveUntil(''); setZoneEntry(''); setZoneComms(''); setZoneExit('');
    setZoneDisposition(''); setZoneConfirmed(false); setZoneType('coordination');
    setOrientationOverride(false); setOrientationReason('');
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
      id: 'leeway-object:unresolved', question: 'Pilih jenis objek pencarian (leeway) pada card AI Asisten.',
    });
    for (const { domain, asset } of [
      ...(assetAlloc.udara?.assets ?? []).map((asset) => ({ domain: 'udara' as const, asset })),
      ...(assetAlloc.laut?.assets ?? []).map((asset) => ({ domain: 'laut' as const, asset })),
    ]) {
      const plan = (domain === 'udara' ? assetAlloc.udara : assetAlloc.laut)?.plansByAsset?.[asset.id] ?? emptyAssetPatternPlan(asset.id);
      const assigned = Boolean(asset.assignedSubArea && asset.assignedSubArea !== '-')
        || Boolean(plan.subAreaId && plan.subAreaId !== '-');
      if (!assigned) items.push({
        id: `assignment:${asset.id}`, question: `Pilih area pencarian untuk ${asset.name}.`,
      });
      if (['fixed-wing-aircraft', 'helicopter'].includes(asset.type) && !(plan.searchAltitudeM > 0)) items.push({
        id: `altitude:${asset.id}`, question: `Tentukan ketinggian pencarian ${asset.name} (meter).`,
      });
      if (assigned && !plan.code && !readPatternInputs().code) items.push({
        id: `pattern:${asset.id}:${plan.subAreaId}`, question: `Pilih pola pencarian untuk ${asset.name}.`,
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
    plannedVesselSpeedKts: multiGroup.cscPlannedVesselSpeedKts || null,
    aircraftTasKts: multiGroup.cscAircraftTasKts || null,
    aircraftStartTime: multiUnits.find((unit) => ['fixed-wing-aircraft','helicopter'].includes(unit.type))?.plan.commenceTime ?? '',
    vesselStartTime: multiUnits.find((unit) => !['fixed-wing-aircraft','helicopter'].includes(unit.type))?.plan.commenceTime ?? '',
    turnTimeMinutes: multiGroup.cscTurnTimeMinutes,
    vesselTrackStart: multiGroup.cscVesselTrackStart,
    vesselTrackEnd: multiGroup.cscVesselTrackEnd,
  }), [multiGroup.cscPlannedVesselSpeedKts, multiUnits]);
  const parseZonePolygon = (raw: string) => raw.split(/\r?\n/).map((line) => line.trim()).filter(Boolean).map((line) => {
    const [latText, lngText] = line.split(/[;,\s]+/);
    return { lat: Number(latText), lng: Number(lngText) };
  });
  const addZone = () => {
    const polygon = parseZonePolygon(zoneCoordinates);
    const validation = validateIamsarPolygon(polygon);
    if (!validation.valid) { setStatus(`Zona belum disimpan: ${validation.errors.join(' ')}`); return; }
    if (!zoneConfirmed) { setStatus('Tinjau koordinat dan tandai konfirmasi planner sebelum menyimpan zona.'); return; }
    if (zoneType === 'coordination' && (!(Number(zoneWidth) > 0) || zoneSubAreas.length !== 2 || !zoneSruIds.length || !zoneActiveFrom || !zoneActiveUntil || !zoneEntry || !zoneComms || !zoneExit)) {
      setStatus('Coordination Zone memerlukan lebar pilihan planner, dua sub-area, SRU berwenang, window aktif, syarat masuk, komunikasi, dan laporan keluar.'); return;
    }
    if (zoneType === 'no-fly' && (!zoneReason || !zoneActiveFrom || !zoneActiveUntil || !zoneDisposition)) {
      setStatus('No Fly Zone memerlukan alasan, waktu aktif, dan keputusan Search Disposition.'); return;
    }
    const zone: IamsarOperationalZone = {
      id: `${zoneType === 'coordination' ? 'CZ' : 'NFZ'}-${Date.now()}`, type: zoneType, polygon,
      widthNm: zoneType === 'coordination' ? Number(zoneWidth) : null, adjacentSubAreas: zoneSubAreas, participatingSruIds: zoneSruIds,
      activeFrom: zoneActiveFrom, activeUntil: zoneActiveUntil, reason: zoneReason, entryConditions: zoneEntry,
      communicationProcedure: zoneComms, exitReporting: zoneExit, disposition: zoneDisposition, confirmed: zoneConfirmed,
    };
    setMultiGroup((previous) => ({ ...previous, zones: [...previous.zones, zone], audit: [...previous.audit, { id: crypto.randomUUID(), at: new Date().toISOString(), message: `Buat ${zone.id}`, decision: 'Planner confirmed polygon' }].slice(-100) }));
    setZoneCoordinates(''); setZoneConfirmed(false); setStatus(`${zone.id} ditambahkan ke draft Operation Group.`);
  };
  const generateCoordinationZone = () => {
    if (zoneSubAreas.length !== 2) { setStatus('Pilih dua Search Sub-area terlebih dahulu.'); return; }
    const plans = zoneSubAreas.map((id) => multiUnits.find((unit) => unit.plan.subAreaId === id)?.plan);
    const polygon = plans[0] && plans[1] ? proposeCoordinationZone(plans[0], plans[1], Number(zoneWidth)) : null;
    if (!polygon) { setStatus('Shared boundary tidak ditemukan dari koordinat rectangle. Silakan masukkan titik polygon secara manual.'); return; }
    setZoneCoordinates(polygon.map((point) => `${point.lat.toFixed(6)}, ${point.lng.toFixed(6)}`).join('\n'));
    setStatus('Usulan zona mengikuti shared boundary. Periksa koordinat, lebar, dan konfirmasi planner sebelum menambahkannya.');
  };
  // === BELAHAN BUMI (OTOMATIS) — Figure N-1, IAMSAR Vol II 2022 ===
  // Sumber: lintang Search Object pada Datum Worksheet (A.3, fallback ADW
  // A.2) — BUKAN koordinat SRU atau lokasi perangkat pengguna.
  const soLatText = iamsarSearchObjectLatText(store);
  const autoHemi = iamsarHemisphereFromLatitude(parseDegText(soLatText));
  const hemiInfo = (() => {
    if (autoHemi === 'north') return {
      label: 'Utara',
      note: `Divergence 30° ke kanan (right) — ditambahkan ke arah downwind. Lintang Search Object: ${soLatText} (Datum Worksheet, Figure N-1).`,
    };
    if (autoHemi === 'south') return {
      label: 'Selatan',
      note: `Divergence 30° ke kiri (left) — dikurangkan dari arah downwind. Lintang Search Object: ${soLatText} (Datum Worksheet, Figure N-1).`,
    };
    if (autoHemi === 'equator') return {
      label: 'Pita ekuator (10°N–10°S)',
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
      return bearing !== null ? { value: bearing, source: 'arah drift LKP → Titik Datum (worksheet Datum)' } : null;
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
    for (const domain of ['udara', 'laut'] as const) {
      const persist = readIamsarAssetAllocPersist(domain);
      const plansByAsset = { ...(persist.plansByAsset ?? {}) };
      for (const asset of persist.assets) {
        const decision = unitEdits[asset.id];
        if (!decision) continue;
        plansByAsset[asset.id] = { ...(plansByAsset[asset.id] ?? emptyAssetPatternPlan(asset.id)), ...decision };
      }
      writeIamsarAssetAllocPersist(domain, { ...persist, plansByAsset });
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
        orientationDeg: patternDraft.orientationDeg || values['ea.orientation'] || '',
        lengthNm: String(area.lengthNm),
        widthNm: String(area.widthNm),
        turnDirection: patternDraft.turnDirection || 'right',
      };
      nextPattern.assetRef = assetSelection;
      if (patternDraft.code === 'VS') {
        nextPattern.sectorAngleDeg = patternDraft.sectorAngleDeg;
        nextPattern.sectorLegLengthNm = patternDraft.sectorLegLengthNm;
        nextPattern.sectorLegCount = patternDraft.sectorLegCount;
      }
      if (patternDraft.code === 'SS') nextPattern.lengthNm = String(Math.min(area.lengthNm, area.widthNm));
      applyIamsarPatternInputPatch({ ...patternDraft, ...nextPattern });
      if (patternMissing) {
        toast.warning('Kotak area sudah diperbarui. Lengkapi pilihan pola yang masih kurang pada worksheet Search Pattern.');
      } else {
        toast.success('Pilihan tersimpan. Kotak area dan pola sudah diperbarui pada peta.');
      }
      setOpen(false);
      return;
    }

    if (!areaRequiredMissing && !area) {
      toast.warning('Pilihan tersimpan. Kotak belum dapat dihitung; lengkapi Zta, datum, dan usaha pencarian pada worksheet.');
    } else {
      toast.warning('Keputusan tersimpan. Lengkapi pilihan yang masih kosong agar area dan pola dapat digambar.');
    }
    setOpen(false);
  };

  const fieldRow = (key: string, options: Array<{ value: string; label: string }>, help?: string) => (
    <div className="rounded-lg border border-slate-200 bg-white p-3" key={key}>
      <SelectField label={FIELD_LABELS[key] ?? key} value={draft[key] ?? ''} onChange={(value) => {
        updateDraft(key, value);
        if (key === 'lw.entry') updateDraft('lw.errSub', '');
      }} options={options} />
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
            {actionNotifications.length > 0 && <section className="rounded-lg border border-amber-300 bg-amber-50 p-3">
              <h3 className="text-sm font-bold text-amber-950">Keputusan yang masih diperlukan</h3>
              <ul className="mt-2 space-y-1">{actionNotifications.map((item) => <li key={item.id} className="rounded border border-amber-200 bg-white px-3 py-2 text-xs text-slate-900">
                {item.question}
              </li>)}</ul>
            </section>}
            <section className="space-y-2">
              <div>
                <h3 className="text-sm font-bold text-slate-900">A. Data dan area pencarian</h3>
                <p className="text-[11px] text-slate-500">Pilihan ini melengkapi perhitungan datum dan kotak search area.</p>
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                <div className="rounded-lg border border-slate-200 bg-white p-3">
                  <p className="text-xs font-semibold text-slate-700">Belahan Bumi (Otomatis)</p>
                  <p className="mt-1 text-sm font-bold text-slate-900">{hemiInfo.label}</p>
                  <p className="mt-1 text-[11px] text-slate-500">{hemiInfo.note}</p>
                </div>
                <div className="rounded-lg border border-slate-200 bg-white p-3">
                  <p className="text-xs font-semibold text-slate-700">Arah perhitungan arus</p>
                  <p className="mt-1 text-sm font-bold text-slate-900">Gunakan hasil hitung (default)</p>
                  <p className="mt-1 text-[11px] text-slate-500">Jalur computed worksheet TWC (K-22) dipakai otomatis; pengamatan langsung hanya bila diatur pada worksheet TWC.</p>
                </div>
                <SelectField label={FIELD_LABELS['ea.datumKind']} value={draft['ea.datumKind'] ?? ''} onChange={(value) => {
                  updateDraft('ea.datumKind', value);
                  // Orientasi bergantung jenis datum — reset koreksi manual.
                  updateDraft('ea.orientation', '');
                  setOrientationOverride(false);
                  setOrientationReason('');
                }} options={[{ value: 'point', label: 'Titik — satu perkiraan posisi' }, { value: 'leeway', label: 'Menyebar — dipengaruhi arah angin (leeway)' }, { value: 'line', label: 'Garis — posisi menyebar sepanjang garis' }]} />
                {fieldRow('ea.fsMode', [{ value: 'ideal', label: 'Kondisi ideal' }, { value: 'normal', label: 'Kondisi normal' }], 'Pilih kondisi pencarian yang paling sesuai dengan keadaan operasi.')}
                {fieldRow('map.domain', [{ value: 'laut', label: 'Peta laut' }, { value: 'darat', label: 'Peta darat' }])}
                <div className="rounded-lg border border-slate-200 bg-white p-3">
                  <p className="text-xs font-semibold text-slate-700">Track Spacing (S) — EA Worksheet (Appendix L-7, Line 10)</p>
                  <p className="mt-1 text-sm font-bold text-slate-900">{sNm > 0 ? `${store.values['ea.c1.s']} NM` : 'Belum ditentukan'}</p>
                  <p className="mt-1 text-[11px] text-slate-500">{sNm > 0 ? 'Nilai S dibaca dari worksheet Effort Allocation — tidak diubah pada dialog ini.' : 'Tentukan S pada worksheet Effort Allocation (Appendix L-7, Line 10) agar area dapat dihitung.'}</p>
                </div>
                <div className="rounded-lg border border-slate-200 bg-white p-3 sm:col-span-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-slate-700">Orientasi Area Pencarian (°T)</p>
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
                  {fieldRow('ea.areaShape', [{ value: 'rectangle', label: 'Satu kotak panjang' }, { value: 'squares', label: 'Dua kotak' }], 'Pilih bentuk area berdasarkan perbandingan DD dan 4×E yang ditampilkan di worksheet EA.')}
                  <label className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-950 sm:col-span-2">
                    <input type="checkbox" className="mt-0.5" checked={draft['ea.areaShapeConfirmed'] === 'ya'} onChange={(event) => updateDraft('ea.areaShapeConfirmed', event.target.checked ? 'ya' : '')} />
                    Saya mengonfirmasi bentuk area yang dipilih untuk rencana latihan/operasi ini.
                  </label>
                </>}
                {datumKind === 'line' && <>
                  {fieldRow('ea.ext', [{ value: 'none', label: 'Tanpa perpanjangan' }, { value: 'one', label: 'Perpanjang satu ujung' }, { value: 'two', label: 'Perpanjang kedua ujung' }])}
                  {draft['ea.ext'] === 'one' && fieldRow('ea.extEnd', [{ value: 'a', label: 'Ujung A' }, { value: 'b', label: 'Ujung B' }])}
                </>}
              </div>
            </section>

            <section className="space-y-2 border-t border-slate-200 pt-4">
              <div>
                <h3 className="text-sm font-bold text-slate-900">B. Search pattern</h3>
                <p className="text-[11px] text-slate-500">Pusat dan ukuran pola mengikuti hasil area. Kecepatan diambil dari SRU yang dipilih.</p>
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                <SelectField label={FIELD_LABELS['pattern-code']} value={patternDraft.code} onChange={(value) => updatePattern('code', value as GeometricCode)} options={[
                  { value: 'PS', label: 'PS — sapuan sejajar' },
                  { value: 'CS', label: 'CS — sapuan merayap' },
                  { value: 'SS', label: 'SS — kotak membesar' },
                  { value: 'VS', label: 'VS — pola sektor' },
                  { value: 'CSC', label: 'CSC — sapuan merayap terkoordinasi' },
                ]} />
                <label className="block rounded-lg border border-slate-200 bg-white p-3 text-xs font-semibold text-slate-700">
                  SRU pencari
                  <select className={INPUT_CLASS} value={assetSelection} onChange={(event) => selectAsset(event.target.value)}>
                    <option value="">Pilih SRU…</option>
                    {sruOptions.map(({ domain, asset }) => <option key={assetKey(domain, asset)} value={assetKey(domain, asset)}>{asset.name} · {domain} · {asset.searchSpeedKts || 'kecepatan belum ada'} kt</option>)}
                  </select>
                  {sruOptions.length === 0 && <span className="mt-1 block font-normal text-amber-800">Tambahkan SRU pada worksheet Alokasi Aset terlebih dahulu.</span>}
                </label>
                <div className="rounded-lg border border-slate-200 bg-white p-3">
                  <p className="text-xs font-semibold text-slate-700">Jarak antar lintasan (NM)</p>
                  <p className="mt-1 text-sm font-bold text-slate-900">{trackSpacingDisplay !== '' ? `${trackSpacingDisplay} NM` : 'Belum tersedia'}</p>
                  <p className="mt-1 text-[11px] text-slate-500">Mengikuti Track Spacing (S) yang dipilih pada worksheet EA (Appendix L-7, Line 10) — bukan keputusan dialog.</p>
                </div>
                <div className="rounded-lg border border-slate-200 bg-white p-3">
                  <p className="text-xs font-semibold text-slate-700">Kecepatan mencari (kt)</p>
                  <p className="mt-1 text-sm font-bold text-slate-900">{Number(patternDraft.speedKts) > 0 ? patternDraft.speedKts : '—'}</p>
                  <p className="mt-1 text-[11px] text-slate-500">Terisi otomatis saat SRU dipilih, atau dari worksheet alokasi usaha — bukan keputusan dialog.</p>
                </div>
                <div className="rounded-lg border border-slate-200 bg-white p-3">
                  <NumberField label="Arah pola (°T)" value={patternDraft.orientationDeg} onChange={(value) => updatePattern('orientationDeg', value)} />
                  <p className="mt-1 text-[11px] text-slate-500">Boleh sama dengan arah kotak area jika pola mengikuti orientasi area.</p>
                </div>
                {(patternDraft.code === 'SS' || patternDraft.code === 'VS') && (
                  <SelectField label="Arah putaran pola" value={patternDraft.turnDirection} onChange={(value) => updatePattern('turnDirection', value as 'right' | 'left')} options={[{ value: 'right', label: 'Ke kanan' }, { value: 'left', label: 'Ke kiri' }]} />
                )}
                {patternDraft.code === 'VS' && <>
                  <NumberField label="Sudut sektor (°)" value={patternDraft.sectorAngleDeg} onChange={(value) => updatePattern('sectorAngleDeg', value)} />
                  <NumberField label="Panjang tiap kaki (NM)" value={patternDraft.sectorLegLengthNm} onChange={(value) => updatePattern('sectorLegLengthNm', value)} />
                  <NumberField label="Jumlah kaki (minimal 3)" value={patternDraft.sectorLegCount} onChange={(value) => updatePattern('sectorLegCount', value)} />
                </>}
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] text-slate-700">
                Area hasil engine saat ini: {results.ea?.lengthNm && results.ea.widthNm ? `${results.ea.lengthNm.toFixed(1)} × ${results.ea.widthNm.toFixed(1)} NM` : 'belum tersedia'}; datum: {results.datum?.datumLeft ? `${results.datum.datumLeft.lat.toFixed(4)}, ${results.datum.datumLeft.lng.toFixed(4)}` : 'belum tersedia'}.
              </div>
            </section>

            <section className="space-y-3 border-t border-slate-200 pt-4">
              <div>
                <h3 className="text-sm font-bold text-slate-900">C. Koordinasi multi-unit dan zona operasi</h3>
                <p className="text-[11px] text-slate-500">Pilihan disimpan ke Operation Group. Sistem menandai kebutuhan tinjauan; persetujuan operasi tetap oleh SMC/OSC/ACO.</p>
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                <SelectField label="Mode rencana" value={multiGroup.mode} onChange={(value) => setMultiGroup((prev) => ({ ...prev, mode: value === 'multi' ? 'multi' : 'single' }))} options={[{ value: 'single', label: 'Single-unit' }, { value: 'multi', label: 'Multi-unit Search Planning' }]} />
                {multiGroup.mode === 'multi' && <SelectField label="Metode koordinasi" value={multiGroup.method} onChange={(value) => setMultiGroup((prev) => ({ ...prev, method: value as IamsarOperationGroup['method'] }))} options={[
                  { value: 'visual', label: 'Visual Methods' }, { value: 'flow', label: 'Flow Method (aircraft bersebelahan)' }, { value: 'csc', label: 'CSC (1 aircraft + 1 vessel)' },
                  { value: 'independent-sector', label: 'Independent Sector (1 aircraft + 1 vessel)' }, { value: 'surface-parallel', label: 'Surface Parallel Tracks' }, { value: 'electronic-visual', label: 'Electronic + Visual Search' },
                ]} />}
                {multiGroup.mode === 'multi' && <>
                  {(['operationId','caseId','datumId','searchPlanId','smc','osc','aco','coordinationFrequency'] as const).map((key) => <label key={key} className="block text-xs font-semibold text-slate-700">{{ operationId:'Operation ID', caseId:'Case ID', datumId:'Datum ID', searchPlanId:'Search Plan ID', smc:'SMC', osc:'OSC', aco:'ACO (jika ditunjuk SMC)', coordinationFrequency:'Frekuensi koordinasi' }[key]}<input className={INPUT_CLASS} value={multiGroup[key]} onChange={(event) => setMultiGroup((prev) => ({ ...prev, [key]: event.target.value }))}/></label>)}
                  <SelectField label="Acuan altitude bersama" value={multiGroup.altitudeReference} onChange={(value) => setMultiGroup((prev) => ({ ...prev, altitudeReference: value }))} options={[{ value:'MSL', label:'MSL' },{ value:'AGL',label:'AGL' },{ value:'Planner-defined',label:'Acuan lain (tetapkan planner)' }]} />
                </>}
              </div>

              {multiGroup.mode === 'multi' && <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
                <h4 className="bg-slate-100 px-3 py-2 text-xs font-bold">Keputusan per SRU</h4>
                <table className="w-full min-w-[880px] text-left text-[10px]"><thead><tr className="bg-slate-50"><th className="p-2">SRU</th><th className="p-2">Call sign</th><th className="p-2">Altitude (m)</th><th className="p-2">ETA</th><th className="p-2">Mulai cari</th><th className="p-2">Urutan</th><th className="p-2">Peran</th></tr></thead><tbody>
                  {multiUnits.map((unit) => { const value = unitEdits[unit.id] ?? { callSign:'', searchAltitudeM:0, arrivalTime:'', commenceTime:'', searchSequence:0, searchRole:'' as const }; return <tr key={unit.id} className="border-t"><td className="p-2">{unit.name}<div className="font-mono text-slate-500">{unit.id} · {unit.plan.subAreaId} · {unit.plan.code || 'pola belum dipilih'}</div></td>
                    <td className="p-2"><input aria-label={`Call sign ${unit.name}`} className="w-28 rounded border border-slate-300 px-1.5 py-1" value={value.callSign} onChange={(e) => updateUnit(unit.id,'callSign',e.target.value)}/></td>
                    <td className="p-2"><input aria-label={`Altitude ${unit.name}`} className="w-20 rounded border border-slate-300 px-1.5 py-1" type="number" min="0" value={value.searchAltitudeM || ''} onChange={(e) => updateUnit(unit.id,'searchAltitudeM',Number(e.target.value)||0)}/></td>
                    <td className="p-2"><input aria-label={`ETA ${unit.name}`} className="rounded border border-slate-300 px-1.5 py-1" type="time" value={value.arrivalTime} onChange={(e) => updateUnit(unit.id,'arrivalTime',e.target.value)}/></td>
                    <td className="p-2"><input aria-label={`Waktu mulai ${unit.name}`} className="rounded border border-slate-300 px-1.5 py-1" type="time" value={value.commenceTime} onChange={(e) => updateUnit(unit.id,'commenceTime',e.target.value)}/></td>
                    <td className="p-2"><input aria-label={`Urutan ${unit.name}`} className="w-16 rounded border border-slate-300 px-1.5 py-1" type="number" min="0" value={value.searchSequence || ''} onChange={(e) => updateUnit(unit.id,'searchSequence',Number(e.target.value)||0)}/></td>
                    <td className="p-2"><select aria-label={`Peran ${unit.name}`} className="rounded border border-slate-300 px-1.5 py-1" value={value.searchRole} onChange={(e) => updateUnit(unit.id,'searchRole',e.target.value as IamsarAssetPatternPlan['searchRole'])}><option value="">Pilih</option><option value="visual">Visual</option><option value="electronic">Electronic</option><option value="surface">Surface</option></select></td>
                  </tr>; })}
                </tbody></table>
                {multiGroup.method === 'csc' && <div className="grid gap-2 border-t p-3 sm:grid-cols-2">
                  <label className="text-xs font-semibold text-slate-700">Aircraft TAS (Va, kt)<input className={INPUT_CLASS} type="number" min="0" step="0.1" value={multiGroup.cscAircraftTasKts || ''} onChange={(e) => setMultiGroup((prev) => ({ ...prev, cscAircraftTasKts: Number(e.target.value)||0 }))}/></label>
                  <label className="text-xs font-semibold text-slate-700">Kecepatan kapal rencana (kt)<input className={INPUT_CLASS} type="number" min="0" step="0.1" value={multiGroup.cscPlannedVesselSpeedKts || ''} onChange={(e) => setMultiGroup((prev) => ({ ...prev, cscPlannedVesselSpeedKts: Number(e.target.value)||0 }))}/></label>
                  <label className="text-xs font-semibold text-slate-700">Waktu putar antar-leg (menit)<input className={INPUT_CLASS} type="number" min="0" step="0.1" value={multiGroup.cscTurnTimeMinutes || ''} onChange={(e) => setMultiGroup((prev) => ({ ...prev, cscTurnTimeMinutes: Number(e.target.value)||0 }))}/><span className="text-[10px] font-normal">Isi dari kemampuan aircraft/PIC; kosong berarti waktu maneuver belum terverifikasi.</span></label>
                  {(['cscVesselTrackStart','cscVesselTrackEnd'] as const).map((key) => <div key={key} className="grid grid-cols-2 gap-1"><span className="col-span-2 text-xs font-semibold text-slate-700">{key.endsWith('Start') ? 'Vessel track start' : 'Vessel track end'} (WGS84)</span><label className="text-[10px]">Latitude<input className={INPUT_CLASS} type="number" step="any" value={multiGroup[key]?.lat ?? ''} onChange={(e) => setMultiGroup((prev) => ({ ...prev, [key]: { lat: Number(e.target.value)||0, lng: prev[key]?.lng ?? 0 } }))}/></label><label className="text-[10px]">Longitude<input className={INPUT_CLASS} type="number" step="any" value={multiGroup[key]?.lng ?? ''} onChange={(e) => setMultiGroup((prev) => ({ ...prev, [key]: { lat: prev[key]?.lat ?? 0, lng: Number(e.target.value)||0 } }))}/></label></div>)}
                  <p className="self-end text-[10px] text-slate-600">S final dan panjang leg diambil dari EA/geometri CS. Field ini memisahkan pemeriksaan speed teoritis dan simulasi lintasan; tetap perlu verifikasi Master/PIC.</p>
                </div>}
              </div>}

              {multiGroup.mode === 'multi' && <div className="rounded-lg border border-slate-200 bg-white p-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div><h4 className="text-xs font-bold text-slate-900">Coordination Zone / No Fly Zone</h4><p className="text-[10px] text-slate-500">Masukkan satu titik latitude, longitude per baris. Polygon tidak akan ditambahkan sebelum validasi dan konfirmasi planner.</p></div>
                  <SelectField label="Jenis zona" value={zoneType} onChange={(value) => setZoneType(value as IamsarOperationalZone['type'])} options={[{value:'coordination',label:'Coordination Zone'}, {value:'no-fly',label:'No Fly Zone'}]} />
                </div>
                <div className="mt-2 grid gap-2 sm:grid-cols-2">
                  {zoneType === 'coordination' ? <>
                    <label className="text-xs font-semibold text-slate-700">Lebar zona (NM)<input className={INPUT_CLASS} type="number" min="0.1" step="0.1" value={zoneWidth} onChange={(e) => setZoneWidth(e.target.value)} placeholder="Panduan awal 2 NM; isi lebar pilihan planner"/><span className="mt-1 block text-[10px] font-normal text-slate-500">2 NM hanya panduan umum IAMSAR, bukan nilai wajib.</span></label>
                    <label className="text-xs font-semibold text-slate-700">Dua Search Sub-area<select multiple className={`${INPUT_CLASS} min-h-20`} value={zoneSubAreas} onChange={(e) => setZoneSubAreas(Array.from(e.target.selectedOptions).map((o) => o.value))}>{[...new Set(multiUnits.map((u) => u.plan.subAreaId).filter((v) => v && v !== '-'))].map((id) => <option key={id} value={id}>{id}</option>)}</select><span className="mt-1 block text-[10px] font-normal text-slate-500">Pilih dua. Bila batas bersama tidak ditemukan, gunakan koordinat manual.</span></label>
                    <label className="text-xs font-semibold text-slate-700">Syarat masuk zona<input className={INPUT_CLASS} value={zoneEntry} onChange={(e) => setZoneEntry(e.target.value)} placeholder="SRU yang berwenang dan kondisi masuk"/></label>
                    <label className="text-xs font-semibold text-slate-700">Prosedur komunikasi<input className={INPUT_CLASS} value={zoneComms} onChange={(e) => setZoneComms(e.target.value)} placeholder="Koordinasi ACO/OSC sebelum masuk"/></label>
                    <label className="text-xs font-semibold text-slate-700">Laporan keluar<input className={INPUT_CLASS} value={zoneExit} onChange={(e) => setZoneExit(e.target.value)} placeholder="Siapa yang menerima laporan exit"/></label>
                    <label className="text-xs font-semibold text-slate-700">SRU berwenang<select multiple className={`${INPUT_CLASS} min-h-20`} value={zoneSruIds} onChange={(e) => setZoneSruIds(Array.from(e.target.selectedOptions).map((o) => o.value))}>{multiUnits.map((u) => <option key={u.id} value={u.id}>{u.plan.callSign || u.name} · {u.id}</option>)}</select></label>
                    <label className="text-xs font-semibold text-slate-700">Window masuk mulai<input className={INPUT_CLASS} type="time" value={zoneActiveFrom} onChange={(e) => setZoneActiveFrom(e.target.value)}/></label>
                    <label className="text-xs font-semibold text-slate-700">Window masuk sampai<input className={INPUT_CLASS} type="time" value={zoneActiveUntil} onChange={(e) => setZoneActiveUntil(e.target.value)}/></label>
                    <div className="flex items-end"><button type="button" onClick={generateCoordinationZone} className="rounded border border-cyan-700 px-3 py-2 text-xs font-bold text-cyan-900 hover:bg-cyan-50">Usulkan dari shared boundary</button></div>
                  </> : <>
                    <label className="text-xs font-semibold text-slate-700">Alasan pembatasan<input className={INPUT_CLASS} value={zoneReason} onChange={(e) => setZoneReason(e.target.value)} placeholder="Contoh: area berbahaya"/></label>
                    <label className="text-xs font-semibold text-slate-700">SRU terdampak<select multiple className={`${INPUT_CLASS} min-h-20`} value={zoneSruIds} onChange={(e) => setZoneSruIds(Array.from(e.target.selectedOptions).map((o) => o.value))}>{multiUnits.map((u) => <option key={u.id} value={u.id}>{u.plan.callSign || u.name} · {u.id}</option>)}</select></label>
                    <label className="text-xs font-semibold text-slate-700">Aktif mulai<input className={INPUT_CLASS} type="time" value={zoneActiveFrom} onChange={(e) => setZoneActiveFrom(e.target.value)}/></label>
                    <label className="text-xs font-semibold text-slate-700">Aktif sampai<input className={INPUT_CLASS} type="time" value={zoneActiveUntil} onChange={(e) => setZoneActiveUntil(e.target.value)}/></label>
                    <SelectField label="Search Disposition (pilihan planner)" value={zoneDisposition} onChange={(value) => setZoneDisposition(value as IamsarOperationalZone['disposition'])} options={[{value:'deferred',label:'Deferred Search'},{value:'alternate',label:'Alternate Search Arrangement'},{value:'authorized-window',label:'Authorized Search Window'},{value:'reassessment',label:'Reassessment Required'},{value:'resolved',label:'Resolved by Planner'}]}/>
                  </>}
                </div>
                <label className="mt-2 block text-xs font-semibold text-slate-700">Koordinat polygon (latitude, longitude; satu titik per baris)<textarea className={`${INPUT_CLASS} min-h-24 font-mono`} value={zoneCoordinates} onChange={(e) => setZoneCoordinates(e.target.value)} placeholder={'-4.0000, 118.0000\n-4.0000, 118.1000\n-4.1000, 118.1000\n-4.1000, 118.0000'}/></label>
                {zoneCoordinates.trim() && (() => { const check = validateIamsarPolygon(parseZonePolygon(zoneCoordinates)); return <p className={`mt-1 text-[10px] ${check.valid ? 'text-emerald-800' : 'text-rose-800'}`}>{check.valid ? `Polygon valid secara dasar · ${check.areaNm2.toFixed(2)} NM²` : check.errors.join(' ')}</p>; })()}
                <label className="mt-2 flex items-start gap-2 text-[11px] text-amber-900"><input type="checkbox" checked={zoneConfirmed} onChange={(e) => setZoneConfirmed(e.target.checked)}/> Saya sudah memeriksa koordinat zona ini. Ini konfirmasi geometri planner, bukan clearance operasi.</label>
                <button type="button" onClick={addZone} className="mt-2 inline-flex items-center gap-1 rounded bg-slate-800 px-3 py-2 text-xs font-bold text-white"><Plus className="h-3 w-3"/> Tambahkan zona ke rencana</button>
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
