'use client';

/**
 * IamsarMultiUnitPlanner — MODUL MULTI-UNIT SEARCH PLANNING (refactor UX).
 *
 * Menggantikan formulir C yang panjang pada IamsarDecisionCenter dengan empat
 * kelompok utama (master prompt §3) + integrasi peta (Bagian E):
 *
 *   Bagian A — 1. Operation Identity & Command Structure
 *   Bagian B — 2. SRU Assignment & Search Responsibilities
 *   Bagian C — 3. Aircraft Altitude & Separation
 *   Bagian D — 4. Computed Aircraft Deconfliction Options (FITUR UTAMA)
 *   Bagian E — Map & Geometry Integration (preview per opsi + editing zona)
 *
 * Alur UX wajib: COMPUTE FIRST → SHOW FOUR OPTIONS → USER SELECTS →
 * PREVIEW ON MAP → PLANNER CONFIRMS. Data otomatis diambil dari worksheet
 * sumber (Automatic Data); keputusan planner ditandai jelas; input kondisional
 * hanya muncul saat relevan (mis. visibilitas untuk Visual Methods). Sistem
 * TIDAK mengarang parameter dan TIDAK mengubah data sumber diam-diam.
 *
 * Dipasang SATU instansi di page.tsx (bersama IamsarDecisionCenter); dibuka
 * lewat event `sar:iamsar-open-multi-unit-planner` dari panel worksheet.
 */

import { useEffect, useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import {
  AlertTriangle, Check, ChevronDown, ChevronUp, Compass, Layers, MapPinned,
  Plane, RefreshCw, Route, Save, ShieldBan, Ship, Users,
} from 'lucide-react';
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog';
import { toast } from 'sonner';
import { useIamsarFormStoreLive } from '@/lib/sar/useIamsarFormStoreLive';
import {
  IAMSAR_ASSET_ALLOC_CHANGED_EVENT, iamsarAssetAllocStorageKey,
  readIamsarAssetAllocPersist, type IamsarAssetAllocDomain,
} from '@/lib/sar/iamsarAssetAllocStore';
import { buildIamsarMapOverlay, type IamsarMapLine, type IamsarMapMarker, type IamsarMapPolygon } from '@/lib/sar/iamsarMapOverlay';
import type { LatLng } from '@/lib/sar/geo';

import {
  EMPTY_IAMSAR_OPERATION_GROUP, assetSearchAreaPolygon, evaluateIamsarOperationReadiness, IAMSAR_OPERATION_GROUP_CHANGED_EVENT,
  IAMSAR_OPERATION_GROUP_KEY, IAMSAR_OPERATION_STATUS_LABELS, IAMSAR_SRU_ROLE_LABELS,
  sanitizeIamsarOperationGroup, validateIamsarPolygon, validateIamsarSubAreas, validateZoneIntersections,
  type IamsarOperationGroup, type IamsarOperationalZone,
  type IamsarSruRole,
} from '@/methods/iamsar/multiUnit';
import {
  computeDeconflictionOptions, IAMSAR_COORDINATION_ZONE_GUIDE_WIDTH_NM,
  IAMSAR_DECONFLICTION_METHOD_LABELS, IAMSAR_DECONFLICTION_STATUS_LABELS,
  IAMSAR_VERTICAL_SEPARATION_MIN_FT, IAMSAR_VERTICAL_SEPARATION_MIN_M,
  isDeconflictionConfigurationStale, proposeSurfaceSupportCenterlineRoute,
  type IamsarDeconflictionMethod, type IamsarDeconflictionOption, type IamsarDeconflictionStatus,
  type IamsarZoneCandidateGeometry,
} from '@/methods/iamsar/deconfliction';
import {
  assessAcoRequirement, buildInitialAcoDecision, evaluateAcoDecisionCompleteness,
  IAMSAR_ACO_DECISION_LABELS, makeAcoAuditEntry,
  type IamsarAcoDecisionStatus,
} from '@/methods/iamsar/acoDecision';
import {
  IAMSAR_BOUNDARY_RELATION_LABELS,
} from '@/methods/iamsar/sharedBoundary';
import {
  IAMSAR_ROUTE_KIND_LABELS, IAMSAR_ROUTE_STATUS_LABELS, validateIamsarRoute,
  type IamsarRouteKind,
} from '@/methods/iamsar/routeValidation';
import { computeAssetPatternGeometry, effectivePlanPoints, resolveEffectiveTrackSpacing } from '@/methods/iamsar/assetPattern';
import type { IamsarMultiUnit } from '@/methods/iamsar/multiUnit';
// Peta Leaflet WAJIB client-only (pola IamsarWorksheetMedia): modul leaflet
// menyentuh `window` saat evaluasi — tanpa ssr:false prerender "/" gagal.
const IamsarDeconflictionPreviewMap = dynamic(() => import('./IamsarDeconflictionPreviewMap'), { ssr: false });

export const IAMSAR_MULTI_UNIT_PLANNER_OPEN_EVENT = 'sar:iamsar-open-multi-unit-planner';

// Default komunikasi on-scene berdasar IAMSAR Manual (on-scene frequency
// 123.1 MHz aircraft; VHF Ch 16 koordinasi awal maritime) — prefill saat
// planner dibuka bila masih kosong; planner cukup memverifikasi.
const IAMSAR_DEFAULT_PRIMARY_CHANNEL = '123.1 MHz (on-scene aircraft) / VHF Ch 16 (surface)';
const IAMSAR_DEFAULT_SITREP_SCHEDULE = 'Progress SITREP setiap 30 menit atau saat ada perubahan signifikan';

/** Unit planner = unit engine + domain asal (untuk tabel Bagian B). */
type PlannerUnit = IamsarMultiUnit & { domain: IamsarAssetAllocDomain };

const FACILITY_LABELS: Record<string, string> = {
  'rescue-vessel': 'Rescue Vessel',
  'patrol-boat': 'Patrol Boat (RB)',
  rib: 'Rigid Inflatable Boat (RIB)',
  'sea-rider': 'Sea Rider',
  helicopter: 'Rescue Helicopter',
  'fixed-wing-aircraft': 'Maritime Patrol Aircraft (Fixed-Wing)',
};

const SRU_COLORS = ['#2563eb', '#0d9488', '#9333ea', '#ea580c', '#0284c7', '#be123c'];

const INPUT_CLASS = 'mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-900 focus:border-cyan-600 focus:outline-none focus:ring-2 focus:ring-cyan-100';

const STATUS_BADGE: Record<IamsarDeconflictionStatus, string> = {
  recommended: 'bg-emerald-100 text-emerald-900 border-emerald-300',
  available: 'bg-sky-100 text-sky-900 border-sky-300',
  'needs-data': 'bg-amber-100 text-amber-950 border-amber-300',
  'not-suitable': 'bg-rose-100 text-rose-950 border-rose-300',
};

const fmtPoint = (p: LatLng) => `${p.lat.toFixed(5)}, ${p.lng.toFixed(5)}`;

function SectionCard({ id, step, title, subtitle, icon, children, defaultOpen = true }: {
  id: string; step: string; title: string; subtitle: string; icon: React.ReactNode; children: React.ReactNode; defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return <section id={id} className="rounded-lg border border-cyan-200 bg-white">
    <button type="button" onClick={() => setOpen((v) => !v)} className="flex w-full items-center gap-2 px-4 py-3 text-left">
      <span className="rounded bg-cyan-800 px-2 py-1 text-[10px] font-bold text-white">{step}</span>
      <span className="text-cyan-900">{icon}</span>
      <span className="flex-1">
        <span className="block text-sm font-bold text-slate-900">{title}</span>
        <span className="block text-[11px] text-slate-500">{subtitle}</span>
      </span>
      {open ? <ChevronUp className="h-4 w-4 text-slate-400"/> : <ChevronDown className="h-4 w-4 text-slate-400"/>}
    </button>
    {open && <div className="border-t border-cyan-100 px-4 py-3">{children}</div>}
  </section>;
}

function InfoRow({ label, value, note, missing = false }: { label: string; value: string; note?: string; missing?: boolean }) {
  return <div className="rounded-md border border-slate-200 bg-slate-50 p-2">
    <p className="text-[10px] font-semibold text-slate-600">{label}</p>
    <p className={`text-sm font-bold ${missing ? 'text-amber-800' : 'text-slate-900'}`}>{value}</p>
    {note && <p className="mt-0.5 text-[10px] text-slate-500">{note}</p>}
  </div>;
}

export default function IamsarMultiUnitPlanner() {
  const planner = useIamsarMultiUnitPlannerState();
  return <IamsarMultiUnitPlannerDialog {...planner} />;
}

/** Seluruh state, data turunan, dan aksi planner (hook — tanpa render). */
export function useIamsarMultiUnitPlannerState() {
  const [open, setOpen] = useState(false);
  const { store, results } = useIamsarFormStoreLive();
  const [group, setGroup] = useState<IamsarOperationGroup>(EMPTY_IAMSAR_OPERATION_GROUP);
  const [ready, setReady] = useState(false);
  const [revision, setRevision] = useState(0);
  const [status, setStatus] = useState('');
  // Conditional input (kategori C): visibilitas hanya untuk Visual Methods —
  // null = belum tersedia (tidak pernah diasumsikan baik).
  const [visibility, setVisibility] = useState<'good' | 'moderate' | 'poor' | null>(null);
  // Lebar zona pilihan planner — default panduan IAMSAR 2 NM (bukan wajib).
  const [zoneWidthText, setZoneWidthText] = useState(String(IAMSAR_COORDINATION_ZONE_GUIDE_WIDTH_NM));
  const [previewMethod, setPreviewMethod] = useState<IamsarDeconflictionMethod | null>(null);
  /** Editing state polygon per kandidat zona (vertex draggable di peta). */
  const [zoneDrafts, setZoneDrafts] = useState<Record<string, LatLng[]>>({});
  const [zoneWindowFrom, setZoneWindowFrom] = useState('');
  const [zoneWindowUntil, setZoneWindowUntil] = useState('');
  const [zoneEntryText, setZoneEntryText] = useState('');
  const [zoneCommsText, setZoneCommsText] = useState('');
  const [zoneExitText, setZoneExitText] = useState('');
  const [zoneDisposition, setZoneDisposition] = useState<IamsarOperationalZone['disposition']>('');
  const [zoneConfirmChecked, setZoneConfirmChecked] = useState<Record<string, boolean>>({});
  const [fitKey, setFitKey] = useState('');
  const [layers, setLayers] = useState({
    overall: true, subareas: true, aircraftPattern: true, vesselPattern: false,
    routes: true, csp: true, coordination: true, nofly: true, crossings: true,
  });

  // ---- Muat / simpan Operation Group (localStorage schema v1, additif) ----
  useEffect(() => {
    const load = () => {
      try { setGroup(sanitizeIamsarOperationGroup(JSON.parse(localStorage.getItem(IAMSAR_OPERATION_GROUP_KEY) ?? 'null'))); }
      catch { setGroup(EMPTY_IAMSAR_OPERATION_GROUP); }
      setReady(true);
    };
    load();
    const bump = () => setRevision((v) => v + 1);
    const reload = () => load();
    const clear = () => { setGroup(EMPTY_IAMSAR_OPERATION_GROUP); setRevision((v) => v + 1); };
    window.addEventListener(IAMSAR_ASSET_ALLOC_CHANGED_EVENT, bump);
    window.addEventListener(IAMSAR_OPERATION_GROUP_CHANGED_EVENT, reload);
    const onStorage = (event: StorageEvent) => {
      if (event.key === iamsarAssetAllocStorageKey('udara') || event.key === iamsarAssetAllocStorageKey('laut')) bump();
    };
    window.addEventListener('storage', onStorage);
    window.addEventListener('sar:iamsar-assets-clear', clear);
    return () => {
      window.removeEventListener(IAMSAR_ASSET_ALLOC_CHANGED_EVENT, bump);
      window.removeEventListener(IAMSAR_OPERATION_GROUP_CHANGED_EVENT, reload);
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('sar:iamsar-assets-clear', clear);
    };
  }, []);
  useEffect(() => {
    // JANGAN menulis grup default saat mount (paritas IamsarMultiUnitPanel):
    // menulis EMPTY group menandai Operation Group "sudah dikonfigurasi" di
    // Pusat Keputusan (saran mode single/multi otomatis mati). Grup ditulis
    // hanya bila bukan default yang belum tersentuh — identitas objek sebagai
    // penanda state masih awal.
    if (ready && group !== EMPTY_IAMSAR_OPERATION_GROUP) { try { localStorage.setItem(IAMSAR_OPERATION_GROUP_KEY, JSON.stringify(group)); } catch { /* keep in-memory */ } }
  }, [group, ready]);

  // ---- Identitas operasi dari sumber kebenarannya (worksheet Identity) ----
  // Dinyatakan sebelum openPlanner — prefill SMC membaca planner aktif.
  const identity = useMemo(() => ({
    caseId: store.values['id.caseNumber'] ?? '',
    datumId: store.values['id.datumNumber'] ?? '',
    searchPlanId: store.values['id.searchPlan'] ?? '',
    plannerName: store.values['id.planner'] ?? store.values['id.plannerAuto'] ?? '',
  }), [store.values]);

  const openPlanner = () => {
    let loaded = EMPTY_IAMSAR_OPERATION_GROUP;
    try { loaded = sanitizeIamsarOperationGroup(JSON.parse(localStorage.getItem(IAMSAR_OPERATION_GROUP_KEY) ?? 'null')); }
    catch { loaded = EMPTY_IAMSAR_OPERATION_GROUP; }
    // SIMPLIFIKASI (permintaan operator): prefill keputusan yang bisa dihitung
    // sistem — SMC dari planner aktif (worksheet Identity), Primary/Secondary
    // Communication Channel & SITREP Schedule dari default IAMSAR. Hanya nilai
    // KOSONG yang diisi; keputusan planner tidak pernah ditimpa, dan setiap
    // prefill tercatat append-only di audit trail.
    const audit = [...loaded.audit];
    const stamp = new Date().toISOString();
    if (!loaded.smc.trim() && identity.plannerName.trim()) {
      audit.push({ id: crypto.randomUUID(), at: stamp, message: 'Prefill otomatis saat buka planner', decision: `SMC = ${identity.plannerName} (planner aktif, worksheet Identity) — ubah bila perlu.` });
      loaded = { ...loaded, smc: identity.plannerName };
    }
    if (!loaded.primaryChannel.trim() || !loaded.sitrepSchedule.trim()) {
      audit.push({ id: crypto.randomUUID(), at: stamp, message: 'Prefill otomatis saat buka planner', decision: 'Primary Communication Channel & SITREP Schedule diisi default IAMSAR (123.1 MHz / VHF Ch 16; Progress SITREP per 30 menit) — verifikasi planner.' });
      loaded = { ...loaded, primaryChannel: loaded.primaryChannel || IAMSAR_DEFAULT_PRIMARY_CHANNEL, sitrepSchedule: loaded.sitrepSchedule || IAMSAR_DEFAULT_SITREP_SCHEDULE };
    }
    // OPERATION ID DIBUAT SEKARANG (permintaan operator: warning "Isi Operation
    // ID" tidak boleh menunggu penyimpanan pertama) — Case ID + tanggal.
    if (loaded.mode === 'multi' && !loaded.operationId.trim()) {
      const datestamp = stamp.slice(0, 10).replace(/-/g, '');
      loaded = { ...loaded, operationId: identity.caseId.trim() ? `OP-${identity.caseId.trim()}-${datestamp}` : `OP-${datestamp}` };
      audit.push({ id: crypto.randomUUID(), at: stamp, message: 'Prefill otomatis saat buka planner', decision: `Operation ID ${loaded.operationId} dibuat sistem (Case ID + tanggal).` });
    }
    // PENILAIAN ACO dijalankan otomatis (tidak menggantung Pending Assessment —
    // §5.10.11) + usulan identitas dari PIC alut udara (§5.4.3: pilot in
    // command dapat ditunjuk sebagai aircraft coordinator saat beberapa
    // aircraft terlibat; nama PIC dari lembar Alokasi Aset, bukan rekaan).
    if (loaded.mode === 'multi') {
      const airAssets = readIamsarAssetAllocPersist('udara').assets;
      if (airAssets.length >= 2) {
        const acoUnits = airAssets.map((asset) => ({
          id: asset.id, name: asset.name, type: asset.type, searchSpeedKts: asset.searchSpeedKts,
          plan: readIamsarAssetAllocPersist('udara').plansByAsset?.[asset.id] ?? {
            assetId: asset.id, subAreaId: '-', eaColumn: 0, code: '', prelimSnm: 0, prelimSource: '',
            orientationDeg: 0, lengthNm: 0, widthNm: 0, center: null, turnDirection: '', sectorAngleDeg: 0, sectorLegLengthNm: 0,
            sectorLegCount: 0, tlStart: null, tlEnd: null, tlSide: '', departureName: '', departurePos: null, returnName: '', returnPos: null,
            transitSpeedGoKts: 0, transitSpeedBackKts: 0, cspOverride: null, exitOverride: null, confirmed: false, confirmedSig: null,
            maxIterations: 5, history: [], callSign: '', searchAltitudeM: 0, arrivalTime: '', commenceTime: '', searchSequence: 0, searchRole: '',
          },
        }));
        const assessment = assessAcoRequirement(acoUnits);
        if (!loaded.acoDecision || loaded.acoDecision.status === 'pending-assessment') {
          loaded = {
            ...loaded,
            acoDecision: buildInitialAcoDecision(acoUnits, stamp),
          };
          audit.push({ id: crypto.randomUUID(), at: stamp, message: 'Penilaian ACO otomatis saat buka planner', decision: `Status: ${IAMSAR_ACO_DECISION_LABELS[loaded.acoDecision!.status]}. ${assessment.reasons.join(' ')}` });
        }
        if (!loaded.aco.trim()) {
          const picProposed = airAssets.find((asset) => (asset.pic ?? '').trim() !== '');
          if (picProposed) {
            loaded = { ...loaded, aco: (picProposed.pic ?? '').trim() };
            audit.push({ id: crypto.randomUUID(), at: stamp, message: 'Usulan ACO otomatis saat buka planner', decision: `ACO = ${loaded.aco} (PIC ${picProposed.name}, lembar Alokasi Aset — §5.4.3). SMC dapat mengubah.` });
          }
        }
      }
    }
    setGroup({ ...loaded, audit: audit.slice(-100) });
    setStatus('');
    setOpen(true);
    setFitKey(`open-${Date.now()}`);
  };
  useEffect(() => {
    const handler = () => openPlanner();
    window.addEventListener(IAMSAR_MULTI_UNIT_PLANNER_OPEN_EVENT, handler);
    return () => window.removeEventListener(IAMSAR_MULTI_UNIT_PLANNER_OPEN_EVENT, handler);
  }, []);

  // ---- Unit SRU gabungan dua domain + S final dari EA (single source) ----
  const units = useMemo<PlannerUnit[]>(() => {
    void revision;
    const air = readIamsarAssetAllocPersist('udara');
    const sea = readIamsarAssetAllocPersist('laut');
    return ([['udara', air], ['laut', sea]] as Array<[IamsarAssetAllocDomain, ReturnType<typeof readIamsarAssetAllocPersist>]>).flatMap(([domain, saved]) =>
      saved.assets.map((asset) => ({
        id: asset.id, name: asset.name, type: asset.type, searchSpeedKts: asset.searchSpeedKts,
        domain,
        finalSnm: (() => {
          const plan = saved.plansByAsset?.[asset.id];
          const value = plan?.eaColumn ? Number.parseFloat(store.values[`ea.c${plan.eaColumn}.s`] ?? '') : NaN;
          return Number.isFinite(value) && value > 0 ? value : null;
        })(),
        plan: saved.plansByAsset?.[asset.id] ?? {
          assetId: asset.id, subAreaId: asset.assignedSubArea ?? '-', eaColumn: 0, code: '', prelimSnm: 0, prelimSource: '',
          orientationDeg: 0, lengthNm: 0, widthNm: 0, center: null, turnDirection: '', sectorAngleDeg: 0, sectorLegLengthNm: 0,
          sectorLegCount: 0, tlStart: null, tlEnd: null, tlSide: '', departureName: '', departurePos: null, returnName: '', returnPos: null,
          transitSpeedGoKts: 0, transitSpeedBackKts: 0, cspOverride: null, exitOverride: null, confirmed: false, confirmedSig: null,
          maxIterations: 5, history: [], callSign: '', searchAltitudeM: 0, arrivalTime: '', commenceTime: '', searchSequence: 0, searchRole: '',
        } as IamsarMultiUnit['plan'],
      })),
    );
  }, [revision, store.values]);

  const overlay = useMemo(() => buildIamsarMapOverlay(store, results), [store, results]);
  const overallPolygon = overlay.searchArea?.corners ?? null;

  // ---- ENGINE: hitung 4 opsi deconfliction dari data sumber ----
  const zoneWidthNm = Number(zoneWidthText);
  const computed = useMemo(() => computeDeconflictionOptions(units, {
    altitudeReference: group.altitudeReference,
    visibility,
    // KOREKSI TERARAH §6: status ACO mengikuti keputusan eksplisit (bukan field kosong).
    acoAssigned: group.acoDecision?.status === 'appointed' || (!group.acoDecision && Boolean(group.aco.trim())),
  }, zoneWidthNm > 0 ? zoneWidthNm : IAMSAR_COORDINATION_ZONE_GUIDE_WIDTH_NM), [units, group.altitudeReference, group.aco, group.acoDecision, visibility, zoneWidthNm, revision]);
  const stale = isDeconflictionConfigurationStale(group.deconfliction, computed.sourceFingerprint);
  const geometryChecks = useMemo(() => validateIamsarSubAreas(units, overallPolygon ?? undefined, group.zones), [units, overallPolygon, group.zones]);
  const geometryErrors = geometryChecks.filter((c) => c.status !== 'PASS').map((c) => c.message);
  const zoneWarnings = useMemo(() => validateZoneIntersections(group, units), [group, units]);
  const readiness = useMemo(() => evaluateIamsarOperationReadiness(group, units, {
    identity: { caseId: identity.caseId || group.caseId, datumId: identity.datumId || group.datumId, searchPlanId: identity.searchPlanId || group.searchPlanId },
    overallAreaReady: Boolean(overallPolygon),
    overallPolygon,
    geometryErrors,
    altitudeIssues: computed.altitudeChecks.filter((c) => c.status !== 'pass' && c.status !== 'not-adjacent').map((c) => c.message),
    deconflictionRequired: computed.required,
    deconflictionStale: stale,
    zoneWarnings,
  }), [group, units, identity, overallPolygon, geometryErrors, computed.altitudeChecks, computed.required, stale, zoneWarnings]);

  // ---- KOREKSI TERARAH §6: keputusan ACO eksplisit + audit append-only ----
  const acoAssessment = useMemo(() => assessAcoRequirement(units), [units]);
  const setAcoDecisionStatus = (next: IamsarAcoDecisionStatus, reason: string) => {
    setGroup((prev) => {
      const from = prev.acoDecision?.status ?? '';
      const base = prev.acoDecision ?? buildInitialAcoDecision(units, new Date().toISOString());
      const decision = { ...base, status: next, assessedAt: new Date().toISOString() };
      // Koreksi §6.5: not-appointed saat proximity terdeteksi → Needs SMC Review.
      if (next === 'not-appointed') {
        decision.needsSmcReview = acoAssessment.required && acoAssessment.aircraftCount >= 2;
      }
      if (next === 'appointed' && decision.appointed.name.trim()) {
        decision.appointed = { ...decision.appointed };
      }
      return {
        ...prev,
        acoDecision: decision,
        aco: next === 'appointed' ? (decision.appointed.name.trim() || prev.aco) : prev.aco,
        acoAudit: [...prev.acoAudit, makeAcoAuditEntry(new Date().toISOString(), identity.plannerName || '(planner belum teridentifikasi)', from, next, reason, prev.acoAudit.length)],
      };
    });
  };
  const patchAcoDecision = (patch: Partial<NonNullable<IamsarOperationGroup['acoDecision']>>) => {
    setGroup((prev) => ({ ...prev, acoDecision: { ...(prev.acoDecision ?? buildInitialAcoDecision(units, new Date().toISOString())), ...patch } }));
  };

  // ---- Aksi group + audit trail (append-only, identitas & waktu planner) ----
  const patchGroup = (patch: Partial<IamsarOperationGroup>, auditMessage: string, decision: string) => {
    setGroup((prev) => ({
      ...prev, ...patch,
      audit: [...prev.audit, { id: crypto.randomUUID(), at: new Date().toISOString(), message: auditMessage, decision }].slice(-100),
    }));
  };

  const ensureOperationId = (base: IamsarOperationGroup): string => {
    if (base.operationId.trim()) return base.operationId;
    const datestamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    return identity.caseId.trim() ? `OP-${identity.caseId.trim()}-${datestamp}` : `OP-${datestamp}`;
  };

  const selectDeconflictionMethod = (option: IamsarDeconflictionOption) => {
    if (option.status === 'not-suitable') { setStatus('Metode dengan status Not Suitable tidak dapat diterapkan — lengkapi penyebabnya terlebih dahulu.'); return; }
    const operationId = ensureOperationId(group);
    const alternatives = computed.options
      .filter((o) => o.method !== option.method)
      .map((o) => ({ method: o.method, status: o.status, reasons: o.reasons }));
    patchGroup(
      {
        operationId,
        deconfliction: {
          method: option.method,
          selectedAt: new Date().toISOString(),
          selectedBy: identity.plannerName || '(planner belum teridentifikasi pada worksheet Identity)',
          statusAtSelection: option.status,
          reasonsAtSelection: [...option.reasons],
          configSnapshot: option.config,
          alternatives,
          sourceFingerprint: computed.sourceFingerprint,
          computedAt: computed.computedAt,
        },
        operationStatus: group.operationStatus === 'confirmed-by-planner' ? 'needs-planner-review' : group.operationStatus,
      },
      `Pilih metode Aircraft Deconfliction: ${IAMSAR_DECONFLICTION_METHOD_LABELS[option.method]}`,
      `Status saat pemilihan: ${IAMSAR_DECONFLICTION_STATUS_LABELS[option.status]}; fingerprint sumber ${computed.sourceFingerprint}; ${alternatives.length} alternatif disimpan sebagai hasil perbandingan. Konfirmasi planner, bukan clearance penerbangan.`,
    );
    setStatus(`Metode ${IAMSAR_DECONFLICTION_METHOD_LABELS[option.method]} tersimpan sebagai pilihan utama. Alternatif lain tetap tercatat sebagai hasil perbandingan (bukan konfigurasi aktif).`);
    toast.success('Metode deconfliction tersimpan.');
  };

  const recomputeSelection = () => {
    if (!group.deconfliction) return;
    const current = computed.options.find((o) => o.method === group.deconfliction!.method);
    if (!current) { setStatus('Metode terpilih tidak lagi tersedia pada hasil perhitungan — pilih ulang metode.'); return; }
    selectDeconflictionMethod(current);
    setStatus('Konfigurasi dihitung ulang dari data sumber terbaru dan diterapkan atas konfirmasi planner.');
  };

  /** Simpan zona ke group.zones — HANYA setelah konfirmasi geometri planner. */
  const saveZoneFromCandidate = (candidate: IamsarZoneCandidateGeometry, type: IamsarOperationalZone['type']) => {
    const points = zoneDrafts[candidate.id] ?? candidate.polygon;
    const check = validateIamsarPolygon(points);
    if (!check.valid) { setStatus(`Geometri zona belum valid (${check.errors.join('; ')}) — perbaiki atau reset ke hasil generate sebelum konfirmasi.`); return; }
    if (!zoneConfirmChecked[candidate.id]) { setStatus('Tandai konfirmasi geometri planner terlebih dahulu.'); return; }
    if (!zoneWindowFrom || !zoneWindowUntil) { setStatus('Isi jendela waktu aktif zona (mulai dan sampai).'); return; }
    if (type === 'coordination' && (!zoneEntryText.trim() || !zoneCommsText.trim() || !zoneExitText.trim())) { setStatus('Lengkapi syarat masuk, prosedur komunikasi, dan laporan keluar zona.'); return; }
    if (type === 'no-fly' && !zoneDisposition) { setStatus('Pilih Search Disposition untuk No Fly Zone (keputusan planner).'); return; }
    const zone: IamsarOperationalZone = {
      id: `${type === 'coordination' ? 'CZ' : 'NFZ'}-${candidate.subAreaAId}-${candidate.subAreaBId}-${Date.now()}`,
      type, polygon: points,
      widthNm: type === 'coordination' ? candidate.widthNm : null,
      adjacentSubAreas: [candidate.subAreaAId, candidate.subAreaBId],
      participatingSruIds: [candidate.sruAId, candidate.sruBId],
      activeFrom: zoneWindowFrom, activeUntil: zoneWindowUntil,
      reason: type === 'no-fly' ? 'Pemisahan aircraft adjacent — No Fly Zone IAMSAR §7.5.9 (lokasi & ukuran ditinjau planner).' : '',
      entryConditions: type === 'coordination' ? zoneEntryText : '',
      communicationProcedure: type === 'coordination' ? zoneCommsText : '',
      exitReporting: type === 'coordination' ? zoneExitText : '',
      disposition: type === 'no-fly' ? zoneDisposition : '',
      confirmed: true,
    };
    patchGroup({ zones: [...group.zones, zone] }, `Simpan ${zone.id} (${type === 'coordination' ? 'Coordination Zone' : 'No Fly Zone'}) dari kandidat ${candidate.id}`, 'Geometri dikonfirmasi planner pada peta; bukan clearance atau persetujuan operasional dari otoritas penerbangan.');
    setZoneConfirmChecked((prev) => ({ ...prev, [candidate.id]: false }));
    setStatus(`${zone.id} tersimpan pada Operation Group.`);
    toast.success('Zona tersimpan.');
  };

  const proposeRoute = (unitId: string) => {
    const unit = units.find((u) => u.id === unitId);
    if (!unit) return;
    const proposal = proposeSurfaceSupportCenterlineRoute(unit, overallPolygon);
    if (!proposal) { setStatus('Rute belum dapat diusulkan — geometri area SRU belum lengkap pada worksheet sumber.'); return; }
    patchGroup(
      { evacuationRoutes: { ...group.evacuationRoutes, [unitId]: { points: proposal.points, basis: proposal.basis, confirmed: false, confirmedAt: '', confirmedBy: '' } } },
      `Usulkan rute Surface Support untuk SRU ${unitId}`,
      'Usulan aplikasi (rute tengah major axis) — bukan formula IAMSAR; menunggu review dan konfirmasi planner.',
    );
    setStatus('Usulan rute tengah ditambahkan — tinjau pada peta (Bagian E), edit bila perlu, lalu konfirmasi.');
  };

  const updateRoutePoints = (unitId: string, points: LatLng[]) => {
    const route = group.evacuationRoutes[unitId];
    if (!route) return;
    setGroup((prev) => ({
      ...prev,
      evacuationRoutes: { ...prev.evacuationRoutes, [unitId]: { ...route, points, confirmed: false } },
    }));
  };

  const confirmRoute = (unitId: string) => {
    const route = group.evacuationRoutes[unitId];
    if (!route) return;
    patchGroup(
      { evacuationRoutes: { ...group.evacuationRoutes, [unitId]: { ...route, confirmed: true, confirmedAt: new Date().toISOString(), confirmedBy: identity.plannerName || '(planner belum teridentifikasi)' } } },
      `Konfirmasi rute Surface Support SRU ${unitId}`,
      'Konfirmasi geometri rute oleh planner — bukan clearance navigasi resmi.',
    );
    toast.success('Rute dikonfirmasi.');
  };

  const confirmOperation = () => {
    if (!readiness.canConfirm) { setStatus('Masih ada item error pada validasi — perbaiki terlebih dahulu (lihat daftar validasi).'); return; }
    patchGroup(
      { operationId: ensureOperationId(group), operationStatus: 'confirmed-by-planner' },
      'Konfirmasi konfigurasi operasi oleh planner',
      `Status Confirmed by Planner — bukan izin/clearance resmi penerbangan. Validasi: ${readiness.items.filter((i) => i.severity !== 'info').length} catatan, 0 error.`,
    );
    toast.success('Konfigurasi dikonfirmasi planner (bukan clearance penerbangan).');
  };

  const revokeConfirmation = () => {
    patchGroup({ operationStatus: 'needs-planner-review' }, 'Batalkan status Confirmed by Planner', 'Planner menarik konfirmasi untuk revisi konfigurasi.');
  };

  return { open, setOpen, group, units, identity, overlay, overallPolygon, computed, stale, readiness, geometryChecks, zoneWarnings, patchGroup, setAcoDecisionStatus, patchAcoDecision, selectDeconflictionMethod, recomputeSelection, saveZoneFromCandidate, proposeRoute, updateRoutePoints, confirmRoute, confirmOperation, revokeConfirmation, status, setStatus, visibility, setVisibility, zoneWidthText, setZoneWidthText, previewMethod, setPreviewMethod, zoneDrafts, setZoneDrafts, fitKey, setFitKey, layers, setLayers, zoneWindowFrom, setZoneWindowFrom, zoneWindowUntil, setZoneWindowUntil, zoneEntryText, setZoneEntryText, zoneCommsText, setZoneCommsText, zoneExitText, setZoneExitText, zoneDisposition, setZoneDisposition, zoneConfirmChecked, setZoneConfirmChecked };
}

type PlannerState = ReturnType<typeof useIamsarMultiUnitPlannerState>;

const METHOD_SHORT_DESC: Record<IamsarDeconflictionMethod, string> = {
  visual: 'Pemisahan aircraft melalui alokasi search area dan penghindaran secara visual (IAMSAR §7.5.4).',
  flow: 'Pemisahan melalui pengaturan alur pergerakan: keselarasan pola, CSP, Direction of Creep, dan waktu (IAMSAR §7.5.5).',
  'coordination-zones': 'Zona koordinasi pada shared boundary antara Search Sub-area adjacent (IAMSAR §7.5.7–7.5.8).',
  'no-fly-zones': 'Zona larangan terbang selama pencarian adjacent berlangsung (IAMSAR §7.5.9).',
};

/** Bangun overlay peta Bagian E sesuai toggle layer + opsi yang dipreview. */
function buildPlannerOverlay(planner: PlannerState): { markers: IamsarMapMarker[]; lines: IamsarMapLine[]; polygons: IamsarMapPolygon[] } {
  const { layers, units, overallPolygon, computed, previewMethod, zoneDrafts, group } = planner;
  const polygons: IamsarMapPolygon[] = [];
  const lines: IamsarMapLine[] = [];
  const markers: IamsarMapMarker[] = [];
  if (layers.overall && overallPolygon) polygons.push({ points: overallPolygon, color: '#16a34a', fillColor: '#16a34a', fillOpacity: 0.05, label: 'Overall Search Area', source: 'Worksheet EA/Zta (buildIamsarMapOverlay)' });
  units.forEach((unit, index) => {
    const color = SRU_COLORS[index % SRU_COLORS.length];
    const isAircraft = unit.type === 'fixed-wing-aircraft' || unit.type === 'helicopter';
    // Sub-area polygon (rectangle plan) — untuk semua unit yang punya geometri.
    if (layers.subareas && unit.plan.center && unit.plan.lengthNm > 0 && unit.plan.widthNm > 0) {
      const rect = assetSearchAreaPolygon(unit.plan);
      if (rect) polygons.push({ points: rect, color, fillColor: color, fillOpacity: 0.08, label: `Sub-area ${unit.plan.subAreaId || 'Unassigned'} · ${unit.plan.callSign || unit.name}`, source: 'Worksheet Search Pattern (plan rectangle)' });
    }
    // Search pattern legs — aircraft vs vessel dipisah layer (master prompt §8).
    const showPattern = isAircraft ? layers.aircraftPattern : layers.vesselPattern && group.sruRoles[unit.id] === 'search-unit';
    if (showPattern && unit.plan.center && unit.plan.code) {
      const spacing = resolveEffectiveTrackSpacing(unit.plan, unit.finalSnm ?? null);
      const geometry = computeAssetPatternGeometry(unit.plan, spacing.sNm);
      for (const segment of geometry.result?.segments ?? []) {
        lines.push({ from: segment.from, to: segment.to, color, weight: 2, label: `${unit.plan.callSign || unit.name} leg ${segment.legIndex}`, source: 'Search Pattern engine' });
      }
    }
    if (layers.csp && unit.plan.center && unit.plan.code) {
      const spacing = resolveEffectiveTrackSpacing(unit.plan, unit.finalSnm ?? null);
      const geometry = computeAssetPatternGeometry(unit.plan, spacing.sNm);
      const planPoints = geometry.result ? effectivePlanPoints(unit.plan, geometry, spacing.sNm) : null;
      const csp = unit.plan.cspOverride?.pos ?? planPoints?.csp ?? null;
      if (csp) markers.push({ position: csp, label: `CSP ${unit.plan.callSign || unit.name}`, color, isStart: true, showLabel: true, source: 'Search Pattern (CSP)' });
    }
    // Rute Surface Support / Evacuation (visual terpisah dari search legs).
    if (layers.routes && group.evacuationRoutes[unit.id]) {
      const route = group.evacuationRoutes[unit.id];
      route.points.slice(0, -1).forEach((point, i) => lines.push({ from: point, to: route.points[i + 1], color: '#ea580c', dashed: true, weight: 3, arrow: true, label: `Evac route ${unit.plan.callSign || unit.name}${route.confirmed ? ' (confirmed)' : ' (draft)'}`, source: 'Multi-Unit Planner Bagian B' }));
      route.points.forEach((point, i) => markers.push({ position: point, label: `${i === 0 ? 'Start' : 'End'} route ${unit.plan.callSign || unit.name}`, color: '#ea580c', showLabel: true, source: 'Multi-Unit Planner Bagian B' }));
    }
  });
  // KOREKSI TERARAH §3.2B: Near Adjacent — garis penghubung + indikasi jarak
  // (bukan shared boundary, tanpa zona). Digambar saat layer coordination aktif.
  if (layers.coordination) {
    for (const pair of computed.adjacentPairs.filter((p) => p.relation === 'near-adjacent')) {
      lines.push({ from: pair.boundaryLine[0], to: pair.boundaryLine[1], color: '#f59e0b', dashed: true, weight: 2, arrow: false, label: `Near Adjacent ${pair.subAreaAId} ↔ ${pair.subAreaBId}: jarak ${pair.gapNm?.toFixed(3)} NM (Planner Review — bukan shared boundary, tidak ada zona otomatis)`, source: 'Near Adjacent review (koreksi §3.2B)' });
    }
    for (const finding of computed.geometryFindings) {
      if (finding.relation === 'overlapping-areas') {
        const a = units.find((u) => u.id === finding.sruAId);
        const b = units.find((u) => u.id === finding.sruBId);
        const pa = a ? assetSearchAreaPolygon(a.plan) : null;
        const pb = b ? assetSearchAreaPolygon(b.plan) : null;
        if (pa) polygons.push({ points: pa, color: '#dc2626', fillColor: '#dc2626', fillOpacity: 0.08, label: `${finding.subAreaAId}: Overlapping Areas — geometry conflict`, source: 'Geometry conflict (koreksi §3.2E)' });
        if (pb) polygons.push({ points: pb, color: '#dc2626', fillColor: '#dc2626', fillOpacity: 0.08, label: `${finding.subAreaBId}: Overlapping Areas — geometry conflict`, source: 'Geometry conflict (koreksi §3.2E)' });
      }
    }
  }
  // KOREKSI TERARAH §4.4: segmen rute yang keluar area digambar merah tebal.
  for (const [, route] of Object.entries(group.evacuationRoutes)) {
    const kind: IamsarRouteKind = route.kind ?? 'evacuation';
    const validation = validateIamsarRoute(route.points, kind, [{ id: 'overall', label: 'Overall Search Area', polygon: overallPolygon }]);
    for (const portion of validation.outsidePortions) {
      lines.push({ from: portion.from, to: portion.to, color: '#dc2626', dashed: false, weight: 5, arrow: false, label: `${portion.classification === 'endpoint-exception' ? 'ENDPOINT-EXCEPTION' : 'SEGMENT KELUAR'} ${portion.areaLabel} · ${portion.lengthNm.toFixed(3)} NM`, source: `Validasi rute ${kind} (koreksi §4.4)` });
    }
  }
  // Kandidat zona opsi yang dipreview (editable di peta Bagian E).
  const zoneOption = previewMethod ? computed.options.find((o) => o.method === previewMethod) : null;
  const zoneColor = previewMethod === 'no-fly-zones' ? '#dc2626' : '#7c3aed';
  const candidates = previewMethod === 'coordination-zones' ? zoneOption?.config.coordinationZones?.candidates ?? [] : previewMethod === 'no-fly-zones' ? zoneOption?.config.noFlyZones?.candidates ?? [] : [];
  if ((layers.coordination && previewMethod === 'coordination-zones') || (layers.nofly && previewMethod === 'no-fly-zones')) {
    for (const candidate of candidates) {
      // Polygon hasil editing planner (zoneDrafts) atau hasil generate.
      const draft = zoneDrafts[candidate.id] ?? candidate.polygon;
      if (zoneDrafts[candidate.id]) {
        polygons.push({ points: draft, color: zoneColor, fillColor: zoneColor, fillOpacity: 0.15, label: `${candidate.id} (draft edit)`, source: 'Editing planner Bagian E' });
      } // else: digambar sebagai editablePolygons di peta (vertex draggable).
      markers.push({ position: candidate.boundaryLine[0], label: `${candidate.id} boundary A`, color: zoneColor, showLabel: true, source: `Shared boundary ${candidate.detection}` });
      markers.push({ position: candidate.boundaryLine[1], label: `${candidate.id} boundary B`, color: zoneColor, showLabel: true, source: `Shared boundary ${candidate.detection}` });
    }
  }
  // Titik masuk/keluar zona (crossings) opsi yang dipreview.
  if (layers.crossings && zoneOption) {
    const crossings = zoneOption.config.coordinationZones?.crossings ?? [];
    for (const crossing of crossings) {
      markers.push({ position: crossing.point, label: `${crossing.sruId} ${crossing.order === 0 ? 'entry' : 'exit'} (${crossing.legKind})`, color: '#111827', cross: true, showLabel: true, source: 'Titik potong lintasan dengan zona' });
    }
  }
  // Zona tersimpan pada Operation Group (CZ/NFZ aktif).
  for (const zone of group.zones) {
    polygons.push({ points: zone.polygon, color: zone.type === 'no-fly' ? '#dc2626' : '#7c3aed', fillColor: zone.type === 'no-fly' ? '#dc2626' : '#7c3aed', fillOpacity: 0.2, label: `${zone.id}${zone.type === 'no-fly' ? ' · NO FLY' : ' · CZ'}`, source: 'Operation Group zones (planner confirmed)' });
  }
  return { markers, lines, polygons };
}

function IamsarMultiUnitPlannerDialog(planner: PlannerState) {
  const {
    open, setOpen, group, units, identity, overallPolygon, computed, stale, readiness,
    status, setStatus, visibility, setVisibility, zoneWidthText, setZoneWidthText,
    previewMethod, setPreviewMethod, zoneDrafts, setZoneDrafts, fitKey, setFitKey, layers, setLayers,
    zoneWindowFrom, setZoneWindowFrom, zoneWindowUntil, setZoneWindowUntil,
    zoneEntryText, setZoneEntryText, zoneCommsText, setZoneCommsText, zoneExitText, setZoneExitText,
    zoneDisposition, setZoneDisposition, zoneConfirmChecked, setZoneConfirmChecked,
    patchGroup, setAcoDecisionStatus, patchAcoDecision,
  } = planner;
  const aircraftUnits = units.filter((u) => u.type === 'fixed-wing-aircraft' || u.type === 'helicopter');
  const vesselUnits = units.filter((u) => !(u.type === 'fixed-wing-aircraft' || u.type === 'helicopter'));

  // ==== USULAN ROLE OTOMATIS (SIMPLIFIKASI — permintaan operator) ====
  // Sistem mengusulkan role per SRU dari data worksheet: aircraft selalu
  // Search Unit; vessel dengan pattern pada sub-areanya → Search Unit;
  // vessel tanpa pattern → Surface Support / Evacuation (butuh rute —
  // validator Bagian B). Planner tinggal menerapkan/usulan atau mengubah.
  const suggestedRoles = useMemo(() => {
    const suggestions: Record<string, IamsarSruRole> = {};
    for (const u of units) {
      const isAircraft = u.type === 'fixed-wing-aircraft' || u.type === 'helicopter';
      if (isAircraft) { suggestions[u.id] = 'search-unit'; continue; }
      suggestions[u.id] = u.plan.code ? 'search-unit' : 'surface-support-evacuation';
    }
    return suggestions;
  }, [units]);
  const rolesNeedingSuggestion = units.filter((u) => !group.sruRoles[u.id] && suggestedRoles[u.id]);
  const applySuggestedRoles = () => {
    if (rolesNeedingSuggestion.length === 0) return;
    const nextRoles = { ...group.sruRoles };
    const applied = rolesNeedingSuggestion.map((u) => {
      nextRoles[u.id] = suggestedRoles[u.id];
      return `${u.plan.callSign || u.name} → ${IAMSAR_SRU_ROLE_LABELS[suggestedRoles[u.id]]}`;
    });
    patchGroup(
      { sruRoles: nextRoles },
      'Terapkan usulan role sistem (Bagian B)',
      `Usulan dari worksheet: ${applied.join('; ')}. Role dapat diubah per SRU — keputusan tetap planner.`,
    );
    setStatus(`Usulan role diterapkan pada ${applied.length} SRU — periksa dan sesuaikan bila perlu.`);
    toast.success('Usulan role sistem diterapkan.');
  };
  const previewOverlay = useMemo(() => buildPlannerOverlay(planner), [planner]);
  const editCandidates = useMemo(() => {
    if (!previewMethod) return [];
    const option = computed.options.find((o) => o.method === previewMethod);
    const candidates = previewMethod === 'coordination-zones' ? option?.config.coordinationZones?.candidates ?? [] : previewMethod === 'no-fly-zones' ? option?.config.noFlyZones?.candidates ?? [] : [];
    return candidates.filter((c) => c.polygonValid && !zoneDrafts[c.id]).map((c) => ({
      id: c.id, points: zoneDrafts[c.id] ?? c.polygon, color: previewMethod === 'no-fly-zones' ? '#dc2626' : '#7c3aed',
      fillColor: previewMethod === 'no-fly-zones' ? '#dc2626' : '#7c3aed', fillOpacity: 0.15,
      label: `${c.id} (edit vertex)`, dashed: true,
      onPointsChange: (points: LatLng[]) => setZoneDrafts((prev) => ({ ...prev, [c.id]: points })),
    }));
  }, [previewMethod, computed, zoneDrafts, setZoneDrafts]);
  const fitPoints = useMemo(() => {
    const points: LatLng[] = [...(overallPolygon ?? [])];
    for (const u of units) if (u.plan.center) points.push(u.plan.center);
    return points.length ? points : [{ lat: -2.5, lng: 118 }];
  }, [overallPolygon, units]);

  const openPreview = (method: IamsarDeconflictionMethod) => {
    setPreviewMethod(method);
    const option = computed.options.find((o) => o.method === method);
    if (method === 'coordination-zones' && option?.config.coordinationZones) {
      setZoneEntryText((prev) => prev || option.config.coordinationZones!.communicationTemplate.entry);
      setZoneCommsText((prev) => prev || option.config.coordinationZones!.communicationTemplate.inZone);
      setZoneExitText((prev) => prev || option.config.coordinationZones!.communicationTemplate.exit);
    }
    setFitKey(`preview-${method}-${computed.computedAt}`);
  };

  const toggleLayer = (key: keyof typeof layers) => setLayers((prev) => ({ ...prev, [key]: !prev[key] }));

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="flex max-h-[92vh] w-full max-w-5xl flex-col gap-0 overflow-hidden p-0 sm:max-w-5xl">
        <DialogHeader className="shrink-0 border-b border-cyan-200 bg-cyan-50 px-5 py-4 pr-12">
          <DialogTitle className="flex flex-wrap items-center gap-2 text-base text-slate-900">
            <Users className="h-5 w-5 text-cyan-800" /> Multi-Unit Search Planning — Koordinasi &amp; Deconfliction
            <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${group.operationStatus === 'confirmed-by-planner' ? 'border-emerald-300 bg-emerald-100 text-emerald-900' : group.operationStatus === 'needs-planner-review' ? 'border-amber-300 bg-amber-100 text-amber-950' : 'border-slate-300 bg-slate-100 text-slate-700'}`}>
              {IAMSAR_OPERATION_STATUS_LABELS[group.operationStatus]}
            </span>
            {group.mode !== 'multi' && <span className="rounded-full border border-slate-300 bg-white px-2 py-0.5 text-[10px] text-slate-600">Mode: single-unit</span>}
          </DialogTitle>
          <DialogDescription className="text-xs leading-relaxed">
            Coordinated Search Pattern (penugasan pola) dan Aircraft Deconfliction (pemisahan antar-pesawat, IAMSAR §7.5) dikelola terpisah di sini. Sistem menghitung konfigurasi otomatis — planner memeriksa, memilih, mempreview di peta, lalu mengonfirmasi. Konfirmasi planner bukan clearance atau izin operasional penerbangan.
          </DialogDescription>
        </DialogHeader>

        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto bg-slate-50 px-4 py-3">
          {group.method === 'visual' || group.method === 'flow' ? (
            <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-[11px] text-amber-950">
              <b>Catatan migrasi:</b> Operation Group lama memakai metode koordinasi <b>{group.method === 'visual' ? 'Visual Methods' : 'Flow Method'}</b> — metode ini kini dikelola pada modul <b>Aircraft Deconfliction</b> (Bagian D), bukan pola Coordinated Search Pattern. Pilih ulang metode pada Bagian D dan tetapkan pola koordinasi pada worksheet Search Pattern bila masih diperlukan.
            </div>
          ) : null}
          {group.deconfliction && stale && (
            <div className="rounded-lg border border-rose-300 bg-rose-50 p-3 text-[11px] text-rose-950">
              <b>Configuration Outdated — Recalculation Required.</b> Data sumber konfigurasi deconfliction telah berubah (fingerprint tersimpan {group.deconfliction.sourceFingerprint}, saat ini {computed.sourceFingerprint}). Konfigurasi terkonfirmasi TIDAK ditimpa otomatis — hitung ulang lalu pilih dan konfirmasi ulang.
              <button type="button" onClick={planner.recomputeSelection} className="ml-2 inline-flex items-center gap-1 rounded border border-rose-400 bg-white px-2 py-1 font-bold text-rose-900 hover:bg-rose-100"><RefreshCw className="h-3 w-3"/> Hitung ulang &amp; terapkan ulang</button>
            </div>
          )}

          {/* ================= BAGIAN A ================= */}
          <SectionCard id="bagian-a" step="BAGIAN A" title="1. Operation Identity &amp; Command Structure" subtitle="Identitas otomatis dari worksheet sumber; komando dan komunikasi adalah keputusan planner." icon={<Compass className="h-4 w-4"/>}>
            <div className="grid gap-2 sm:grid-cols-4">
              <InfoRow label="Operation ID (otomatis)" value={group.operationId || (group.mode === 'multi' ? 'Dibuat saat penyimpanan pertama' : '—')} note="Dibuat otomatis dari Case ID + tanggal; tidak diketik ulang." />
              <InfoRow label="Case ID" value={identity.caseId || 'Belum tersedia'} note={identity.caseId ? 'Sumber: worksheet Identity (id.caseNumber)' : 'Lengkapi pada worksheet Identity.'} missing={!identity.caseId} />
              <InfoRow label="Datum ID" value={identity.datumId || 'Belum tersedia'} note={identity.datumId ? 'Sumber: worksheet Identity (id.datumNumber)' : 'Lengkapi pada worksheet Identity.'} missing={!identity.datumId} />
              <InfoRow label="Search Plan ID" value={identity.searchPlanId || 'Belum tersedia'} note={identity.searchPlanId ? 'Sumber: worksheet Identity (id.searchPlan)' : 'Lengkapi pada worksheet Identity.'} missing={!identity.searchPlanId} />
            </div>
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              <label className="block text-xs font-semibold text-slate-700">SMC (Search Mission Coordinator)
                <input className={INPUT_CLASS} value={group.smc} onChange={(e) => planner.patchGroup({ smc: e.target.value }, 'Isi SMC', 'Keputusan planner — personel valid, bukan teks kosong.')} placeholder="Nama personel SMC" />
                {identity.plannerName && <button type="button" onClick={() => planner.patchGroup({ smc: identity.plannerName }, 'Set SMC dari identitas planner aktif', `SMC = ${identity.plannerName} (worksheet Identity)`)} className="mt-1 rounded border border-cyan-300 bg-white px-2 py-1 text-[10px] font-bold text-cyan-900 hover:bg-cyan-50">Gunakan planner aktif: {identity.plannerName}</button>}
                {!group.smc.trim() && <span className="mt-1 block text-[10px] text-amber-800">SMC wajib tercatat untuk operasi multi-unit (IAMSAR §5.12).</span>}
              </label>
              <label className="block text-xs font-semibold text-slate-700">OSC (On-Scene Coordinator) — ditunjuk oleh SMC
                <input className={INPUT_CLASS} value={group.osc} onChange={(e) => planner.patchGroup({ osc: e.target.value }, 'Isi OSC', 'Penunjukan oleh SMC — IAMSAR §1.2.4.')} placeholder="Nama personel / pimpinan SRU" />
                <select className={INPUT_CLASS} value={group.oscSruId} onChange={(e) => planner.patchGroup({ oscSruId: e.target.value }, 'Hubungkan OSC dengan SRU', e.target.value ? `OSC berasal dari SRU ${e.target.value}` : 'OSC tidak terkait SRU tertentu')}>
                  <option value="">Bukan pimpinan SRU / belum ditentukan</option>
                  {units.map((u) => <option key={u.id} value={u.id}>{u.plan.callSign || u.name} · {u.id}</option>)}
                </select>
                {group.oscSruId && <span className="mt-1 block text-[10px] text-cyan-900">Relasi tercatat: OSC berasal dari SRU <b>{units.find((u) => u.id === group.oscSruId)?.plan.callSign || group.oscSruId}</b>.</span>}
              </label>
              <label className="block text-xs font-semibold text-slate-700">ACO (Aircraft Coordinator) — conditional
                <input className={INPUT_CLASS} value={group.aco} onChange={(e) => planner.patchGroup({ aco: e.target.value }, 'Isi ACO', 'Penunjukan ACO oleh SMC/OSC — IAMSAR §1.2.5.')} placeholder={aircraftUnits.length > 1 ? 'Beberapa aircraft beroperasi — penunjukan ACO perlu ditinjau' : 'Kosong bila tidak ditunjuk'} />
                {aircraftUnits.length > 1 && !group.aco.trim() && <span className="mt-1 block text-[10px] text-amber-800">Beberapa aircraft berdekatan: field kosong TIDAK berarti ACO tidak diperlukan — SMC perlu memutuskan (IAMSAR §1.2.5).</span>}
                {aircraftUnits.length <= 1 && <span className="mt-1 block text-[10px] text-slate-500">Satu aircraft: ACO biasanya tidak diperlukan; tetap merupakan keputusan SMC/OSC.</span>}
              </label>
              {/* ============ KOREKSI TERARAH §6: KEPUTUSAN ACO EKSPLISIT ============ */}
              <div className="rounded-lg border border-cyan-300 bg-cyan-50/60 p-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded bg-cyan-900 px-2 py-0.5 text-[10px] font-bold text-white">ACO DECISION STATUS</span>
                  <span className={`rounded border px-2 py-0.5 text-[10px] font-extrabold ${!group.acoDecision ? 'border-slate-300 bg-white text-slate-700' : group.acoDecision.status === 'appointed' ? 'border-emerald-300 bg-emerald-100 text-emerald-900' : group.acoDecision.status === 'required' ? 'border-amber-400 bg-amber-100 text-amber-950' : group.acoDecision.status === 'not-appointed' ? 'border-rose-300 bg-rose-100 text-rose-950' : 'border-slate-300 bg-white text-slate-700'}`}>
                    {group.acoDecision ? IAMSAR_ACO_DECISION_LABELS[group.acoDecision.status] : 'Pending Assessment (belum dinilai)'}
                  </span>
                  {group.acoDecision?.needsSmcReview && <span className="rounded border border-rose-400 bg-rose-100 px-2 py-0.5 text-[10px] font-extrabold text-rose-950">NEEDS SMC REVIEW — proximity terdeteksi, konfigurasi tidak siap diterapkan</span>}
                  {aircraftUnits.length > 1 && !group.acoDecision && (
                    <button type="button" onClick={() => patchGroup(
                      { acoDecision: buildInitialAcoDecision(units, new Date().toISOString()) },
                      'Nilai kebutuhan ACO (ACO Decision Assessment)',
                      'Deteksi kebutuhan ACO dari jumlah aircraft, kedekatan sub-area, overlap, dan waktu operasi (IAMSAR Ch 5 §5.10.11) — status awal mengikuti hasil deteksi.',
                    )} className="inline-flex items-center gap-1 rounded bg-cyan-800 px-2 py-1 font-bold text-white"><RefreshCw className="h-3 w-3"/> Nilai kebutuhan ACO</button>
                  )}
                </div>
                {group.acoDecision && <>
                  <div className="mt-2 grid gap-1 text-[10px] text-slate-700">
                    {group.acoDecision.detectionReasons.map((reason, i) => <p key={i}>• {reason}</p>)}
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1">
                    {(['appointed', 'not-appointed', 'pending-assessment'] as IamsarAcoDecisionStatus[]).map((next) => (
                      <button key={next} type="button"
                        onClick={() => setAcoDecisionStatus(next, next === 'appointed'
                          ? 'SMC menunjuk ACO (identitas & saluran diisi planner).'
                          : next === 'not-appointed'
                            ? 'SMC memutuskan TIDAK menunjuk ACO — alasan & dasar pertimbangan wajib diisi.'
                            : 'Keputusan dikembalikan ke Pending Assessment oleh planner.')}
                        className={`rounded px-2 py-1 text-[10px] font-bold ${group.acoDecision!.status === next ? 'bg-slate-900 text-white' : 'bg-white text-slate-700 hover:bg-slate-100 border border-slate-300'}`}>
                        {next === 'appointed' ? 'Tunjuk ACO' : next === 'not-appointed' ? 'Tidak menunjuk ACO (justifikasi wajib)' : 'Pending Assessment'}
                      </button>
                    ))}
                  </div>
                  {group.acoDecision.status === 'appointed' && <div className="mt-2 grid gap-2">
                    <label className="block text-xs font-semibold text-slate-700">Nama / identitas ACO (riil — tidak boleh fiktif)
                      <input className={INPUT_CLASS} value={group.acoDecision.appointed.name} onChange={(e) => patchAcoDecision({ appointed: { ...group.acoDecision!.appointed, name: e.target.value } })} placeholder="Nama personel ACO" />
                    </label>
                    <label className="block text-xs font-semibold text-slate-700">SRU / fasilitas ACO (jika relevan)
                      <input className={INPUT_CLASS} value={group.acoDecision.appointed.facility} onChange={(e) => patchAcoDecision({ appointed: { ...group.acoDecision!.appointed, facility: e.target.value } })} placeholder="SRU tempat ACO bertugas" />
                    </label>
                    <div className="grid gap-2 sm:grid-cols-2">
                      <label className="block text-xs font-semibold text-slate-700">Primary Communication Channel ACO
                        <input className={INPUT_CLASS} value={group.acoDecision.appointed.primaryChannel} onChange={(e) => patchAcoDecision({ appointed: { ...group.acoDecision!.appointed, primaryChannel: e.target.value } })} placeholder="Kanal utama ACO" />
                      </label>
                      <label className="block text-xs font-semibold text-slate-700">Secondary Communication Channel ACO
                        <input className={INPUT_CLASS} value={group.acoDecision.appointed.secondaryChannel} onChange={(e) => patchAcoDecision({ appointed: { ...group.acoDecision!.appointed, secondaryChannel: e.target.value } })} placeholder="Kanal cadangan" />
                      </label>
                    </div>
                    <label className="block text-xs font-semibold text-slate-700">Catatan tugas / instruksi koordinasi
                      <input className={INPUT_CLASS} value={group.acoDecision.appointed.notes} onChange={(e) => patchAcoDecision({ appointed: { ...group.acoDecision!.appointed, notes: e.target.value } })} placeholder="Instruksi koordinasi ACO" />
                    </label>
                    {group.acoDecision.appointed.name.trim() && group.aco !== group.acoDecision.appointed.name.trim() && <p className="text-[10px] text-amber-800">Field ACO pada struktur komando belum sama dengan nama ACO yang ditunjuk — sinkronkan di atas (tanpa perubahan otomatis).</p>}
                    {!evaluateAcoDecisionCompleteness(group.acoDecision).complete && <p className="text-[10px] text-rose-800">Kelengkapan: {evaluateAcoDecisionCompleteness(group.acoDecision).missing.join(' ')}</p>}
                  </div>}
                  {group.acoDecision.status === 'not-appointed' && <div className="mt-2 grid gap-2">
                    <label className="block text-xs font-semibold text-slate-700">Alasan tidak menunjuk ACO (wajib)
                      <input className={INPUT_CLASS} value={group.acoDecision.notAppointed.reason} onChange={(e) => patchAcoDecision({ notAppointed: { ...group.acoDecision!.notAppointed, reason: e.target.value } })} placeholder="Alasan keputusan SMC" />
                    </label>
                    <label className="block text-xs font-semibold text-slate-700">Dasar pertimbangan (wajib)
                      <input className={INPUT_CLASS} value={group.acoDecision.notAppointed.basis} onChange={(e) => patchAcoDecision({ notAppointed: { ...group.acoDecision!.notAppointed, basis: e.target.value } })} placeholder="Dasar pertimbangan keputusan" />
                    </label>
                    <div className="grid gap-2 sm:grid-cols-2">
                      <label className="block text-xs font-semibold text-slate-700">Pihak pengambil keputusan (wajib)
                        <input className={INPUT_CLASS} value={group.acoDecision.notAppointed.decidedBy} onChange={(e) => patchAcoDecision({ notAppointed: { ...group.acoDecision!.notAppointed, decidedBy: e.target.value } })} placeholder="Nama SMC/OSC" />
                      </label>
                      <label className="block text-xs font-semibold text-slate-700">Waktu keputusan (wajib)
                        <input className={INPUT_CLASS} type="datetime-local" value={group.acoDecision.notAppointed.decidedAt.slice(0, 16)} onChange={(e) => patchAcoDecision({ notAppointed: { ...group.acoDecision!.notAppointed, decidedAt: e.target.value ? new Date(e.target.value).toISOString() : '' } })} />
                      </label>
                    </div>
                    <label className="block text-xs font-semibold text-slate-700">Pengaturan keselamatan alternatif (jika ada)
                      <input className={INPUT_CLASS} value={group.acoDecision.notAppointed.alternativeSafetyNotes} onChange={(e) => patchAcoDecision({ notAppointed: { ...group.acoDecision!.notAppointed, alternativeSafetyNotes: e.target.value } })} placeholder="Misal: pemantauan radio ketat oleh OSC" />
                    </label>
                    {group.acoDecision.needsSmcReview && <p className="text-[10px] font-bold text-rose-800">NEEDS SMC REVIEW: sistem mendeteksi aircraft beroperasi berdekatan — keputusan tidak menunjuk ACO tidak boleh dianggap konfigurasi siap diterapkan.</p>}
                    {!evaluateAcoDecisionCompleteness(group.acoDecision).complete && <p className="text-[10px] text-rose-800">Kelengkapan: {evaluateAcoDecisionCompleteness(group.acoDecision).missing.join(' ')}</p>}
                  </div>}
                  {group.acoAudit.length > 0 && <div className="mt-2">
                    <p className="text-[10px] font-bold text-slate-700">Audit trail keputusan ACO (append-only):</p>
                    <ul className="mt-1 space-y-0.5 text-[10px] text-slate-600">
                      {group.acoAudit.map((entry) => <li key={entry.id}>{new Date(entry.at).toLocaleString()} · {entry.user} · {entry.from ? IAMSAR_ACO_DECISION_LABELS[entry.from] : '(belum ada status)'} → {IAMSAR_ACO_DECISION_LABELS[entry.to]} · {entry.reason}</li>)}
                    </ul>
                  </div>}
                </>}
              </div>
              <div className="grid gap-2">
                <label className="block text-xs font-semibold text-slate-700">Primary Communication Channel
                  <input className={INPUT_CLASS} value={group.primaryChannel} onChange={(e) => planner.patchGroup({ primaryChannel: e.target.value }, 'Isi Primary Communication Channel', 'Kanal yang benar-benar dialokasikan — tidak dikarang sistem.')} placeholder="Kanal utama koordinasi on-scene" />
                </label>
                <label className="block text-xs font-semibold text-slate-700">Secondary Communication Channel (opsional)
                  <input className={INPUT_CLASS} value={group.secondaryChannel} onChange={(e) => planner.patchGroup({ secondaryChannel: e.target.value }, 'Isi Secondary Communication Channel', 'Opsional.')} placeholder="Kanal cadangan" />
                </label>
                <label className="block text-xs font-semibold text-slate-700">SITREP Schedule
                  <input className={INPUT_CLASS} value={group.sitrepSchedule} onChange={(e) => planner.patchGroup({ sitrepSchedule: e.target.value }, 'Isi SITREP Schedule', 'Jadwal pelaporan oleh planner.')} placeholder="Misal: per 30 menit / saat event" />
                </label>
              </div>
            </div>
            <p className="mt-2 text-[10px] text-slate-500">Label lama &ldquo;Frekuensi koordinasi&rdquo; diganti Primary/Secondary Communication Channel; nilai lama tetap tersimpan dan dimigrasikan otomatis.</p>
          </SectionCard>

          {/* ================= BAGIAN B ================= */}
          <SectionCard id="bagian-b" step="BAGIAN B" title="2. SRU Assignment &amp; Search Responsibilities" subtitle="SRU diambil otomatis dari SRU Registry &amp; Asset Allocation — field linked/read-only, kecuali keputusan planner." icon={<Ship className="h-4 w-4"/>}>
            {units.length === 0 ? <p className="text-xs text-slate-600">Tambahkan SRU pada worksheet Alokasi Aset terlebih dahulu.</p> : (
              <>
              {rolesNeedingSuggestion.length > 0 && <div className="mb-2 flex flex-wrap items-center justify-between gap-2 rounded border border-cyan-300 bg-cyan-50 p-2">
                <p className="text-[10px] text-cyan-950"><b>Usulan role sistem ({rolesNeedingSuggestion.length} SRU):</b> {rolesNeedingSuggestion.map((u) => `${u.plan.callSign || u.name} → ${IAMSAR_SRU_ROLE_LABELS[suggestedRoles[u.id]]}`).join('; ')} — dari komposisi worksheet (aircraft/vessel dengan pola → Search Unit; vessel tanpa pola → Surface Support / Evacuation).</p>
                <button type="button" onClick={applySuggestedRoles} className="rounded bg-cyan-800 px-2 py-1 text-[10px] font-bold text-white hover:bg-cyan-700">Terapkan usulan role ({rolesNeedingSuggestion.length})</button>
              </div>}
              <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
                <table className="w-full min-w-[980px] text-left text-[10px]"><thead><tr className="bg-slate-100">
                  <th className="p-2">SRU (Registry)</th><th className="p-2">Call Sign</th><th className="p-2">Facility Type</th><th className="p-2">Assigned Role (planner)</th><th className="p-2">Assigned Search Sub-area</th><th className="p-2">Search Pattern</th><th className="p-2">CSP</th><th className="p-2">Direction of Creep</th><th className="p-2">Altitude</th><th className="p-2">ETA</th><th className="p-2">Search Availability</th>
                </tr></thead><tbody>
                  {units.map((u, _index) => {
                    const isAircraft = u.type === 'fixed-wing-aircraft' || u.type === 'helicopter';
                    const spacing = resolveEffectiveTrackSpacing(u.plan, u.finalSnm ?? null);
                    const geometry = u.plan.center && u.plan.code ? computeAssetPatternGeometry(u.plan, spacing.sNm) : null;
                    const csp = u.plan.cspOverride?.pos ?? (geometry ? effectivePlanPoints(u.plan, geometry, spacing.sNm).csp : null);
                    const creep = ['PS', 'CS'].includes(u.plan.code) ? `${u.plan.orientationDeg}°T` : u.plan.code ? '— (pola tanpa creep)' : 'Belum tersedia';
                    const availability = (u.searchSpeedKts ?? 0) > 0 ? `Kecepatan ${u.searchSpeedKts} kt` : 'Belum tersedia';
                    return <tr key={u.id} className="border-t align-top">
                      <td className="p-2">{u.name}<div className="font-mono text-slate-500">{u.id} · domain {u.domain}</div></td>
                      <td className="p-2">{u.plan.callSign || <span className="text-amber-800">Belum tersedia (worksheet Alokasi Aset)</span>}</td>
                      <td className="p-2">{FACILITY_LABELS[u.type] ?? u.type}</td>
                      <td className="p-2">
                        <select aria-label={`Assigned role ${u.name}`} className="w-36 rounded border border-slate-300 px-1 py-1" value={group.sruRoles[u.id] ?? ''} onChange={(e) => planner.patchGroup({ sruRoles: { ...group.sruRoles, [u.id]: (e.target.value || undefined) as IamsarSruRole } }, `Set role SRU ${u.id}`, e.target.value ? IAMSAR_SRU_ROLE_LABELS[e.target.value as IamsarSruRole] : 'Role dihapus (kembali belum ditentukan)')}>
                          <option value="">Pilih role…</option>
                          {Object.entries(IAMSAR_SRU_ROLE_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                        </select>
                        {!group.sruRoles[u.id] && suggestedRoles[u.id] && <span className="mt-1 block text-[9px] font-bold text-cyan-800">Usulan: {IAMSAR_SRU_ROLE_LABELS[suggestedRoles[u.id]]}</span>}
                      </td>
                      <td className="p-2">{u.plan.subAreaId && u.plan.subAreaId !== '-' ? u.plan.subAreaId : <span className="font-bold text-rose-800">Unassigned</span>}</td>
                      <td className="p-2">{u.plan.code || <span className="text-amber-800">Belum tersedia (Search Pattern)</span>}{u.finalSnm ? <div className="text-slate-500">S final {u.finalSnm} NM (EA)</div> : null}</td>
                      <td className="p-2">{csp ? fmtPoint(csp) : <span className="text-amber-800">{u.plan.code === 'OS' ? 'OS: wajib Planner Override' : 'Belum tersedia'}</span>}</td>
                      <td className="p-2">{creep}</td>
                      <td className="p-2">{isAircraft ? (u.plan.searchAltitudeM > 0 ? `${u.plan.searchAltitudeM} m` : <span className="text-amber-800">Belum tersedia (Alokasi Aset)</span>) : '—'}</td>
                      <td className="p-2">{u.plan.arrivalTime || <span className="text-amber-800">Belum tersedia</span>}</td>
                      <td className="p-2">{availability}</td>
                    </tr>;
                  })}
                </tbody></table>
              </div>
              </>
            )}
            <div className="mt-2 space-y-2">
              <p className="text-[11px] font-semibold text-slate-700">Surface Support / Evacuation Unit — rute pendukung (bukan search legs):</p>
              {vesselUnits.filter((u) => group.sruRoles[u.id] === 'surface-support-evacuation').map((u) => {
                const route = group.evacuationRoutes[u.id];
                // KOREKSI TERARAH §4: validasi LineString PENUH per jenis rute.
                // Referensi: Overall Search Area (bila tersedia) + Area operasi
                // kapal yang ditentukan (assigned pattern area — §4.3B).
                const kind: IamsarRouteKind = route?.kind ?? 'evacuation';
                const operationArea = assetSearchAreaPolygon(u.plan);
                const validation = route ? validateIamsarRoute(route.points, kind, [
                  { id: 'overall', label: 'Overall Search Area', polygon: overallPolygon },
                  { id: 'operation', label: 'Area operasi kapal (assigned pattern)', polygon: operationArea },
                ]) : null;
                return <div key={u.id} className="rounded border border-orange-200 bg-orange-50 p-2 text-[10px]">
                  <p className="font-bold text-orange-950">{u.plan.callSign || u.name} — Surface Support / Evacuation Unit</p>
                  <p className="mt-1 text-orange-950">Kapal tidak dihitung sebagai aircraft search coverage dan tidak menerima sweep width/track spacing/POD dari pola pesawat. Rute divisualisasikan terpisah pada peta (Bagian E).</p>
                  {route ? <div className="mt-1">
                    <label className="block font-semibold text-slate-700">Jenis rute (menentukan aturan validasi — bukan formula IAMSAR)
                      <select className={INPUT_CLASS} value={kind} onChange={(e) => planner.patchGroup(
                        { evacuationRoutes: { ...group.evacuationRoutes, [u.id]: { ...route, kind: e.target.value as IamsarRouteKind, confirmed: false } } },
                        `Set jenis rute SRU ${u.plan.callSign || u.name}: ${e.target.value}`,
                        'Transit tidak wajib di dalam Search Area; on-scene-support wajib di area/corridor; evacuation endpoint di luar area dinyatakan eksplisit.',
                      )}>
                        {(['transit', 'on-scene-support', 'evacuation'] as IamsarRouteKind[]).map((k) => <option key={k} value={k}>{IAMSAR_ROUTE_KIND_LABELS[k]}</option>)}
                      </select>
                    </label>
                    <p>Rute: {route.points.length} titik · {route.points.map((p, i) => `${i === 0 ? 'A' : 'B'}: ${fmtPoint(p)}`).join(' → ')} · total {validation?.totalLengthNm.toFixed(2) ?? '—'} NM</p>
                    <p className="mt-0.5 text-slate-600">{route.basis}</p>
                    {/* Status validasi LineString penuh (koreksi §4.4) */}
                    {validation && <div className={`mt-1 rounded border p-2 ${validation.status === 'valid' ? 'border-emerald-300 bg-emerald-50 text-emerald-950' : validation.status === 'needs-planner-review' ? 'border-amber-300 bg-amber-50 text-amber-950' : validation.status === 'invalid-geometry' ? 'border-rose-300 bg-rose-50 text-rose-950' : 'border-slate-300 bg-slate-100 text-slate-700'}`}>
                      <p className="font-extrabold">VALIDASI RUTE ({IAMSAR_ROUTE_STATUS_LABELS[validation.status]})</p>
                      {validation.geometryErrors.length > 0 && <p className="mt-0.5 font-bold">Geometri: {validation.geometryErrors.join('; ')}</p>}
                      <ul className="mt-0.5 space-y-0.5">
                        {validation.reasons.map((reason, i) => <li key={i}>• {reason}</li>)}
                      </ul>
                      {validation.outsidePortions.length > 0 && <div className="mt-1">
                        <p className="font-bold">Segmen keluar area ({validation.outsidePortions.length}):</p>
                        <ul className="space-y-0.5">
                          {validation.outsidePortions.map((p, i) => <li key={i} className={p.classification === 'interior-violation' ? 'text-rose-800 font-semibold' : ''}>
                            • [{p.classification === 'endpoint-exception' ? 'ENDPOINT-EXCEPTION (bagian evakuasi/transit direncanakan)' : p.classification === 'fully-outside' ? 'SELURUH RUTE DI LUAR' : 'SEGMENT KELUAR'}] {p.areaLabel}: {p.from.lat.toFixed(4)}, {p.from.lng.toFixed(4)} → {p.to.lat.toFixed(4)}, {p.to.lng.toFixed(4)} · {p.lengthNm.toFixed(3)} NM{p.exitBoundary ? ` · keluar di ${p.exitBoundary.lat.toFixed(4)}, ${p.exitBoundary.lng.toFixed(4)}` : ''}
                          </li>)}
                        </ul>
                      </div>}
                      <p className="mt-1 text-[9px] text-slate-600">{validation.navigationDisclaimer}</p>
                    </div>}
                    <p className="mt-0.5">{route.confirmed ? <span className="font-bold text-emerald-800">Geometri rute dikonfirmasi planner {route.confirmedAt ? `(${new Date(route.confirmedAt).toLocaleString()})` : ''}</span> : <span className="font-bold text-amber-800">Menunggu konfirmasi geometri planner — edit vertex pada peta Bagian E.</span>}</p>
                    {!route.confirmed && <button type="button" onClick={() => planner.confirmRoute(u.id)} className="mt-1 inline-flex items-center gap-1 rounded bg-emerald-700 px-2 py-1 font-bold text-white"><Check className="h-3 w-3"/> Konfirmasi geometri rute</button>}
                  </div> : <button type="button" onClick={() => planner.proposeRoute(u.id)} className="mt-1 inline-flex items-center gap-1 rounded bg-orange-700 px-2 py-1 font-bold text-white"><Route className="h-3 w-3"/> Usulkan rute tengah area (usulan aplikasi)</button>}
                </div>;
              })}
              {vesselUnits.length > 0 && !vesselUnits.some((u) => group.sruRoles[u.id] === 'surface-support-evacuation') && <p className="text-[10px] text-slate-500">Tidak ada vessel ber-role Surface Support / Evacuation. Kapal dengan role Search Unit tetap mengikuti pola pencarian pada sub-areanya sendiri.</p>}
            </div>
          </SectionCard>

          {/* ================= BAGIAN C ================= */}
          <SectionCard id="bagian-c" step="BAGIAN C" title="3. Aircraft Altitude &amp; Separation" subtitle={`Altitude dari worksheet sumber (linked). Vertical separation minimum ${IAMSAR_VERTICAL_SEPARATION_MIN_M} m (${IAMSAR_VERTICAL_SEPARATION_MIN_FT} ft) — IAMSAR §5.10.11.`} icon={<Plane className="h-4 w-4"/>} defaultOpen={aircraftUnits.length > 0}>
            {aircraftUnits.length === 0 ? <p className="text-xs text-slate-600">Tidak ada SRU aircraft — bagian ini hanya berlaku untuk aircraft.</p> : (
              <>
                <label className="block text-xs font-semibold text-slate-700">Common Altitude Reference (dipilih planner)
                  <select className={INPUT_CLASS} value={group.altitudeReference} onChange={(e) => planner.patchGroup({ altitudeReference: e.target.value }, 'Set Common Altitude Reference', `Referensi: ${e.target.value} — semua aircraft wajib memakai referensi sama.`)}>
                    <option value="MSL">MSL</option>
                    <option value="AGL">AGL</option>
                    <option value="Planner-defined">Acuan lain (tetapkan planner)</option>
                  </select>
                  <span className="mt-1 block text-[10px] font-normal text-slate-500">Referensi tidak diasumsikan otomatis; jangan mencampur referensi tanpa konversi dan validasi oleh planner.</span>
                </label>
                <div className="mt-2 overflow-x-auto rounded-lg border border-slate-200 bg-white">
                  <table className="w-full min-w-[560px] text-left text-[10px]"><thead><tr className="bg-slate-100"><th className="p-2">Aircraft</th><th className="p-2">Sub-area</th><th className="p-2">Assigned Altitude (linked)</th><th className="p-2">Reference</th></tr></thead><tbody>
                    {aircraftUnits.map((u) => <tr key={u.id} className="border-t"><td className="p-2">{u.plan.callSign || u.name}</td><td className="p-2">{u.plan.subAreaId || 'Unassigned'}</td><td className="p-2">{u.plan.searchAltitudeM > 0 ? `${u.plan.searchAltitudeM} m` : <span className="text-amber-800">Belum tersedia — tetapkan pada Alokasi Aset (tanpa default)</span>}</td><td className="p-2">{group.altitudeReference || <span className="text-amber-800">Belum dipilih</span>}</td></tr>)}
                  </tbody></table>
                </div>
                <div className="mt-2 space-y-1">
                  {computed.altitudeChecks.map((check) => <div key={`${check.sruAId}-${check.sruBId}-${check.status}`} className={`rounded border p-2 text-[10px] ${check.status === 'pass' ? 'border-emerald-200 bg-emerald-50 text-emerald-950' : check.status === 'not-adjacent' ? 'border-slate-200 bg-slate-50 text-slate-600' : check.status === 'insufficient-separation' ? 'border-rose-300 bg-rose-50 text-rose-950' : 'border-amber-300 bg-amber-50 text-amber-950'}`}>
                    <span className="font-bold">{check.status === 'pass' ? 'PASS' : check.status === 'not-adjacent' ? 'NOT APPLICABLE' : check.status === 'insufficient-separation' ? 'VERTICAL SEPARATION INSUFFICIENT' : 'NEEDS DATA'} · </span>{check.message}
                  </div>)}
                  <p className="text-[10px] text-slate-500">Sistem hanya menandai — tidak otomatis menaikkan/menurunkan altitude. Perubahan altitude adalah keputusan planner/ACO pada worksheet sumber.</p>
                </div>
              </>
            )}
          </SectionCard>

          {/* ================= BAGIAN D ================= */}
          <SectionCard id="bagian-d" step="BAGIAN D" title="4. Computed Aircraft Deconfliction Options" subtitle="COMPUTE FIRST → SHOW FOUR OPTIONS → SELECT → PREVIEW → CONFIRM (IAMSAR §7.5). Empat konfigurasi dihitung otomatis dari data sumber." icon={<ShieldBan className="h-4 w-4"/>} defaultOpen={computed.required}>
            <div className={`rounded-lg border p-3 text-[11px] ${computed.required ? 'border-cyan-300 bg-cyan-50 text-cyan-950' : 'border-slate-300 bg-slate-100 text-slate-700'}`}>
              <b>Aircraft Deconfliction {computed.required ? 'AKTIF' : 'TIDAK DIAKTIFKAN'} · </b>{computed.requiredReason}
              {!computed.required && <span> Bagian ini tidak menuntut konfigurasi; satu aircraft + satu kapal tidak otomatis mengaktifkan deconfliction (master prompt §2.2).</span>}
            </div>
            {computed.required && <>
              <div className="mt-2 flex flex-wrap items-end gap-2 rounded-lg border border-slate-200 bg-white p-2">
                <label className="text-[10px] font-semibold text-slate-700">Kondisi visibilitas on-scene (Conditional Input — hanya planner yang tahu)
                  <select className={INPUT_CLASS} value={visibility ?? ''} onChange={(e) => setVisibility((e.target.value || null) as 'good' | 'moderate' | 'poor' | null)}>
                    <option value="">Belum tersedia (jangan diasumsikan)</option>
                    <option value="good">Good (baik)</option>
                    <option value="moderate">Moderate (moderat)</option>
                    <option value="poor">Poor (buruk)</option>
                  </select>
                </label>
                <label className="text-[10px] font-semibold text-slate-700">Lebar zona (panduan {IAMSAR_COORDINATION_ZONE_GUIDE_WIDTH_NM} NM — bukan wajib)
                  <input className={INPUT_CLASS} type="number" min="0.1" step="0.1" value={zoneWidthText} onChange={(e) => setZoneWidthText(e.target.value)} />
                </label>
                <p className="max-w-xs text-[10px] text-slate-500">Lebar diinterpretasikan sebagai lebar TOTAL strip zona; shared boundary di tengah (±½ lebar ke tiap sub-area). Mengubah lebar menghitung ulang kandidat.</p>
              </div>
              <div className="mt-2 grid gap-2 lg:grid-cols-2">
                {computed.options.map((option) => <div key={option.method} className={`rounded-lg border bg-white p-3 ${option.recommendation === 'recommended' ? 'border-emerald-400 ring-1 ring-emerald-200' : 'border-slate-200'}`}>
                  <div className="flex flex-wrap items-center justify-between gap-1">
                    <p className="text-xs font-bold text-slate-900">{IAMSAR_DECONFLICTION_METHOD_LABELS[option.method]}</p>
                    <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${STATUS_BADGE[option.status]}`}>{IAMSAR_DECONFLICTION_STATUS_LABELS[option.status]}</span>
                  </div>
                  {/* KOREKSI TERARAH §5.5: kelayakan / rekomendasi / keselamatan TERPISAH */}
                  <div className="mt-1 grid gap-1 text-[10px]">
                    <div className="flex flex-wrap items-center gap-1">
                      <span className="rounded border border-slate-300 bg-slate-50 px-1.5 py-0.5 font-bold text-slate-700">KELAYAKAN: {IAMSAR_DECONFLICTION_STATUS_LABELS[option.feasibility]}</span>
                      <span className={`rounded border px-1.5 py-0.5 font-bold ${option.recommendation === 'recommended' ? 'border-emerald-300 bg-emerald-100 text-emerald-900' : option.recommendation === 'alternative' ? 'border-sky-300 bg-sky-100 text-sky-900' : 'border-slate-300 bg-slate-100 text-slate-700'}`}>REKOMENDASI: {option.recommendation === 'recommended' ? 'Recommended' : option.recommendation === 'alternative' ? 'Alternative' : 'Not Recommended'}</span>
                      <span className={`rounded border px-1.5 py-0.5 font-bold ${option.safety === 'clear' ? 'border-emerald-300 bg-emerald-100 text-emerald-900' : option.safety === 'warning' ? 'border-amber-300 bg-amber-100 text-amber-950' : 'border-rose-300 bg-rose-100 text-rose-950'}`}>SAFETY: {option.safety === 'clear' ? 'Clear' : option.safety === 'warning' ? 'Warning' : 'Critical / Requires Review'}</span>
                    </div>
                    <ul className="space-y-0.5 text-slate-800">{option.recommendationReasons.map((reason, i) => <li key={i} className="text-sky-950">▸ {reason}</li>)}</ul>
                    {option.safetyFindings.length > 0 && <ul className={`space-y-0.5 rounded border p-1 ${option.safety === 'critical-review' ? 'border-rose-300 bg-rose-50 text-rose-950' : option.safety === 'warning' ? 'border-amber-300 bg-amber-50 text-amber-950' : 'border-emerald-200 bg-emerald-50 text-emerald-950'}`}>
                      {option.safetyFindings.map((finding, i) => <li key={i}>⚠ {finding}</li>)}
                    </ul>}
                  </div>
                  <p className="mt-1 text-[10px] text-slate-600">{METHOD_SHORT_DESC[option.method]}</p>
                  <ul className="mt-1 space-y-0.5 text-[10px] text-slate-800">{option.reasons.map((reason, i) => <li key={i}>• {reason}</li>)}</ul>
                  <div className="mt-1 grid grid-cols-2 gap-1 text-[10px]">
                    <div className="rounded bg-emerald-50 p-1 text-emerald-950"><b>Kelebihan:</b> {option.strengths.join(' ')}</div>
                    <div className="rounded bg-amber-50 p-1 text-amber-950"><b>Keterbatasan:</b> {option.limitations.join(' ')}</div>
                  </div>
                  <p className="mt-1 text-[10px] text-slate-600">Aircraft terpengaruh: <b>{option.affectedAircraftIds.length}</b> · {option.affectedAircraftIds.join(', ') || '—'}</p>
                  <div className="mt-2 flex gap-1">
                    <button type="button" onClick={() => openPreview(option.method)} className="inline-flex items-center gap-1 rounded border border-cyan-700 px-2 py-1 text-[10px] font-bold text-cyan-900 hover:bg-cyan-50"><MapPinned className="h-3 w-3"/> Preview di peta</button>
                    <button type="button" disabled={option.status === 'not-suitable'} onClick={() => planner.selectDeconflictionMethod(option)} className="inline-flex items-center gap-1 rounded bg-cyan-800 px-2 py-1 text-[10px] font-bold text-white hover:bg-cyan-700 disabled:opacity-40"><Check className="h-3 w-3"/> Pilih metode</button>
                  </div>
                </div>)}
              </div>
              {/* KOREKSI TERARAH §3: klasifikasi boundary per pasangan (Non-adjacency & Near Adjacent dilaporkan, tanpa zona palsu) */}
              {(computed.geometryFindings.length > 0 || computed.adjacentPairs.some((p) => p.relation === 'near-adjacent')) && <div className="mt-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-[10px]">
                <p className="text-xs font-bold text-amber-950">KLASIFIKASI BOUNDARY ANTAR SUB-AREA (Planner Review)</p>
                <ul className="mt-1 space-y-0.5 text-amber-950">
                  {computed.adjacentPairs.filter((p) => p.relation === 'near-adjacent').map((p) => <li key={`na-${p.sruAId}-${p.sruBId}`}>
                    <b>{IAMSAR_BOUNDARY_RELATION_LABELS[p.relation]}</b> · {p.subAreaAId} ↔ {p.subAreaBId} · jarak antarbatas <b>{p.gapNm?.toFixed(3)} NM</b> (≤ 0,5 NM toleransi KANDIDAT APLIKASI — bukan IAMSAR, bukan shared boundary). Tidak ada Coordination Zone yang dibuat dari asumsi batas ini.
                  </li>)}
                  {computed.geometryFindings.map((f) => <li key={`${f.sruAId}-${f.sruBId}`}><b>{f.relationLabel}</b> · {f.subAreaAId} ↔ {f.subAreaBId} · {f.detail}</li>)}
                </ul>
              </div>}
              {group.deconfliction && <div className="mt-2 rounded-lg border border-cyan-300 bg-white p-3 text-[10px]">
                <p className="text-xs font-bold text-slate-900">Metode utama terpilih: {IAMSAR_DECONFLICTION_METHOD_LABELS[group.deconfliction.method]}</p>
                <p>Dipilih {new Date(group.deconfliction.selectedAt).toLocaleString()} oleh {group.deconfliction.selectedBy} · status saat pemilihan: {IAMSAR_DECONFLICTION_STATUS_LABELS[group.deconfliction.statusAtSelection]} · fingerprint sumber: <span className="font-mono">{group.deconfliction.sourceFingerprint}</span></p>
                <table className="mt-1 w-full text-left"><thead><tr className="bg-slate-100"><th className="p-1">Alternatif (hasil perbandingan — tidak aktif)</th><th className="p-1">Status</th><th className="p-1">Alasan</th></tr></thead><tbody>
                  {group.deconfliction.alternatives.map((alt) => <tr key={alt.method} className="border-t"><td className="p-1">{IAMSAR_DECONFLICTION_METHOD_LABELS[alt.method]}</td><td className="p-1">{IAMSAR_DECONFLICTION_STATUS_LABELS[alt.status]}</td><td className="p-1">{alt.reasons[0] ?? '—'}</td></tr>)}
                </tbody></table>
                <p className="mt-1 text-slate-500">Satu metode menjadi pilihan utama. Kombinasi metode hanya bila planner mengaturnya eksplisit — sistem tidak menggabungkan diam-diam.</p>
              </div>}
              {/* Kandidat zona metode yang dipreview / terpilih */}
              {(previewMethod === 'coordination-zones' || previewMethod === 'no-fly-zones') && (() => {
                const option = computed.options.find((o) => o.method === previewMethod)!;
                const candidates = previewMethod === 'coordination-zones' ? option.config.coordinationZones?.candidates ?? [] : option.config.noFlyZones?.candidates ?? [];
                return <div className="mt-2 rounded-lg border border-slate-200 bg-white p-3">
                  <p className="text-xs font-bold text-slate-900">Kandidat zona — {IAMSAR_DECONFLICTION_METHOD_LABELS[previewMethod]}</p>
                  {previewMethod === 'no-fly-zones' && option.config.noFlyZones && <div className="mt-1 rounded border border-rose-200 bg-rose-50 p-2 text-[10px] text-rose-950">
                    <p><b>Status zona:</b> {option.config.noFlyZones.statuses.join(' · ')}</p>
                    <p className="mt-0.5">{option.config.noFlyZones.reminder}</p>
                    {option.config.noFlyZones.crossingWarnings.map((warning, i) => <p key={i} className="mt-0.5 font-bold">⚠ {warning}</p>)}
                    {option.config.noFlyZones.unhandledArea.map((area, i) => <p key={i} className="mt-0.5">Area belum ditangani: {area.subAreaId} tertutup zona {area.zoneId} seluas {area.overlapNm2.toFixed(2)} NM² — tangani dalam Search Action Plan.</p>)}
                  </div>}
                  {candidates.length === 0 && <p className="mt-1 text-[10px] text-amber-900">Tidak ada kandidat zona — shared boundary tidak ditemukan atau geometri belum siap. Sistem tidak membuat zona palsu; lihat alasan status pada kartu metode.</p>}
                  {candidates.map((candidate) => {
                    const draft = zoneDrafts[candidate.id] ?? candidate.polygon;
                    const check = validateIamsarPolygon(draft);
                    const crossings = option.config.coordinationZones?.crossings.filter((c) => c.point && (candidate.sruAId === c.sruId || candidate.sruBId === c.sruId)) ?? [];
                    return <div key={candidate.id} className="mt-2 rounded border border-slate-200 bg-slate-50 p-2 text-[10px]">
                      <p className="font-bold text-slate-900">{candidate.id} · {candidate.subAreaAId} ↔ {candidate.subAreaBId}</p>
                      <p>Shared boundary: {candidate.detection === 'exact-edge' ? 'exact edge (koordinat identik)' : candidate.detection === 'computed-shared-segment' ? 'segmen bersama terhitung geometris (True Shared Boundary — edge pasangan berimpit)' : 'garis penghubung review (Near Adjacent — bukan shared boundary)'} · panjang {candidate.boundaryLengthNm.toFixed(2)} NM</p>
                      {previewMethod === 'coordination-zones' && <p>Lebar: {candidate.widthNm} NM — {candidate.widthInterpretation}</p>}
                      <p>Luas zona: {check.areaNm2.toFixed(2)} NM² · validitas: {check.valid ? <span className="font-bold text-emerald-800">VALID</span> : <span className="font-bold text-rose-800">INVALID ({check.errors.join('; ')})</span>}</p>
                      <p>Aircraft terdampak: {candidate.sruAId}, {candidate.sruBId}</p>
                      {crossings.length > 0 && <p>Titik masuk/keluar (dari lintasan): {crossings.map((c, i) => `#${i + 1} ${fmtPoint(c.point)} (${c.legKind})`).join('; ')}</p>}
                      {check.valid && <div className="mt-1 flex flex-wrap items-center gap-1">
                        <button type="button" onClick={() => setZoneDrafts((prev) => { const next = { ...prev }; delete next[candidate.id]; return next; })} className="rounded border border-slate-400 px-2 py-1 font-bold text-slate-700 hover:bg-slate-100"><RefreshCw className="mr-1 inline h-3 w-3"/>Reset ke hasil generate</button>
                        {zoneDrafts[candidate.id] && <span className="font-bold text-amber-900">Draft editing aktif — vertex pada peta dapat digeser.</span>}
                      </div>}
                      <div className="mt-1 grid gap-1 sm:grid-cols-2">
                        <label className="font-semibold text-slate-700">Window aktif mulai<input className={INPUT_CLASS} type="time" value={zoneWindowFrom} onChange={(e) => setZoneWindowFrom(e.target.value)} /></label>
                        <label className="font-semibold text-slate-700">Window aktif sampai<input className={INPUT_CLASS} type="time" value={zoneWindowUntil} onChange={(e) => setZoneWindowUntil(e.target.value)} /></label>
                        {previewMethod === 'coordination-zones' && <>
                          <label className="font-semibold text-slate-700">Syarat masuk zona<input className={INPUT_CLASS} value={zoneEntryText} onChange={(e) => setZoneEntryText(e.target.value)} /></label>
                          <label className="font-semibold text-slate-700">Prosedur komunikasi<input className={INPUT_CLASS} value={zoneCommsText} onChange={(e) => setZoneCommsText(e.target.value)} /></label>
                          <label className="font-semibold text-slate-700">Laporan keluar<input className={INPUT_CLASS} value={zoneExitText} onChange={(e) => setZoneExitText(e.target.value)} /></label>
                        </>}
                        {previewMethod === 'no-fly-zones' && <label className="font-semibold text-slate-700">Search Disposition (keputusan planner)
                          <select className={INPUT_CLASS} value={zoneDisposition} onChange={(e) => setZoneDisposition(e.target.value as IamsarOperationalZone['disposition'])}>
                            <option value="">Pilih…</option>
                            <option value="deferred">Deferred Search</option>
                            <option value="alternate">Alternate Search Arrangement</option>
                            <option value="authorized-window">Authorized Search Window</option>
                            <option value="reassessment">Reassessment Required</option>
                            <option value="resolved">Resolved by Planner</option>
                          </select>
                        </label>}
                      </div>
                      <label className="mt-1 flex items-start gap-2 font-semibold text-amber-900">
                        <input type="checkbox" checked={zoneConfirmChecked[candidate.id] === true} onChange={(e) => setZoneConfirmChecked((prev) => ({ ...prev, [candidate.id]: e.target.checked }))} />
                        Saya telah memeriksa dan mengonfirmasi geometri zona pada peta. Konfirmasi ini bukan clearance atau persetujuan operasional dari otoritas penerbangan.
                      </label>
                      <button type="button" disabled={!check.valid} onClick={() => planner.saveZoneFromCandidate(candidate, previewMethod === 'coordination-zones' ? 'coordination' : 'no-fly')} className="mt-1 inline-flex items-center gap-1 rounded bg-slate-800 px-2 py-1 font-bold text-white disabled:opacity-40"><Save className="h-3 w-3"/> Simpan zona ke Operation Group (Confirm Geometry)</button>
                    </div>;
                  })}
                </div>;
              })()}
            </>}
          </SectionCard>

          {/* ================= BAGIAN E ================= */}
          <SectionCard id="bagian-e" step="BAGIAN E" title="Map &amp; Geometry Integration" subtitle="Peta pusat interaksi: layer terpisah, preview per opsi, editing polygon zona (bukan textarea koordinat)." icon={<Layers className="h-4 w-4"/>}>
            <div className="flex flex-wrap gap-1">
              {([
                ['overall', 'Overall Search Area'], ['subareas', 'Search Sub-area'], ['aircraftPattern', 'Aircraft Search Pattern'],
                ['vesselPattern', 'Vessel Search Pattern (Search Unit)'], ['routes', 'Surface Support / Evacuation Route'],
                ['csp', 'CSP setiap SRU'], ['coordination', 'Coordination Zone'], ['nofly', 'No Fly Zone'], ['crossings', 'Zone entry/exit points (titik masuk/keluar)'],
              ] as Array<[keyof typeof layers, string]>).map(([key, label]) => (
                <button key={key} type="button" onClick={() => toggleLayer(key)} className={`rounded border px-2 py-1 text-[10px] font-bold ${layers[key] ? 'border-cyan-700 bg-cyan-800 text-white' : 'border-slate-300 bg-white text-slate-600'}`}>{layers[key] ? '◉' : '○'} {label}</button>
              ))}
            </div>
            <div className="mt-2">
              <IamsarDeconflictionPreviewMap
                markers={previewOverlay.markers}
                lines={previewOverlay.lines}
                polygons={previewOverlay.polygons}
                editablePolygons={editCandidates}
                fitPoints={fitPoints}
                fitKey={fitKey}
                height="360px"
              />
            </div>
            <p className="mt-1 text-[10px] text-slate-500">Preview mengikuti tombol &ldquo;Preview di peta&rdquo; pada kartu opsi (Bagian D). Vertex zona dapat digeser untuk editing; gunakan Reset ke hasil generate bila perlu. Luas dan jarak dihitung geodesik WGS-84 — bukan dari derajat lat-lng langsung.</p>
          </SectionCard>

          {/* ================= VALIDASI KESIAPAN OPERASI ================= */}
          <SectionCard id="validasi" step="STATUS" title="Validasi &amp; Status Operasi" subtitle="Draft → Needs Planner Review → Confirmed by Planner. Bukan izin/clearance penerbangan." icon={<AlertTriangle className="h-4 w-4"/>} defaultOpen={false}>
            <ul className="space-y-1">
              {readiness.items.length === 0 && <li className="rounded border border-emerald-200 bg-emerald-50 p-2 text-[10px] text-emerald-950">Semua validasi wajib terpenuhi — planner dapat mengonfirmasi konfigurasi.</li>}
              {readiness.items.map((item) => <li key={item.id} className={`rounded border p-2 text-[10px] ${item.severity === 'error' ? 'border-rose-300 bg-rose-50 text-rose-950' : item.severity === 'warning' ? 'border-amber-300 bg-amber-50 text-amber-950' : 'border-slate-200 bg-slate-50 text-slate-600'}`}>
                <b>{item.severity === 'error' ? 'ERROR' : item.severity === 'warning' ? 'PERLU TINJAUAN' : 'INFO'} · </b>{item.message}
                {item.sruIds.length > 0 && <div>SRU terdampak: {item.sruIds.join(', ')}</div>}
                <div className="text-slate-600">Perbaiki pada: <b>{item.sourceModule}</b> — {item.fixHint}</div>
              </li>)}
            </ul>
          </SectionCard>

          {status && <p role="status" className="rounded-md border border-cyan-200 bg-cyan-50 px-3 py-2 text-xs text-cyan-900">{status}</p>}
        </div>

        <DialogFooter className="shrink-0 flex-wrap items-center gap-2 border-t border-slate-200 bg-white px-5 py-3">
          <button type="button" onClick={() => setOpen(false)} className="rounded-md border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50">Tutup</button>
          {group.operationStatus === 'confirmed-by-planner'
            ? <button type="button" onClick={planner.revokeConfirmation} className="rounded-md border border-amber-400 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-900 hover:bg-amber-100">Tarik konfirmasi (revisi)</button>
            : <button type="button" disabled={!readiness.canConfirm} onClick={planner.confirmOperation} title={readiness.canConfirm ? 'Konfirmasi konfigurasi operasi' : 'Masih ada item error pada validasi'} className="inline-flex items-center gap-1.5 rounded-md bg-emerald-700 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-600 disabled:opacity-40">
                <Check className="h-3.5 w-3.5" /> Confirm by Planner {readiness.canConfirm ? '' : `(${readiness.items.filter((i) => i.severity === 'error').length} error)`}
              </button>}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

