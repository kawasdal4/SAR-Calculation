'use client';

import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Users } from 'lucide-react';
import { IAMSAR_ASSET_ALLOC_CHANGED_EVENT, iamsarAssetAllocStorageKey, readIamsarAssetAllocPersist, type IamsarAssetAllocDomain } from '@/lib/sar/iamsarAssetAllocStore';
import { EMPTY_IAMSAR_OPERATION_GROUP, IAMSAR_OPERATION_GROUP_KEY, sanitizeIamsarOperationGroup, validateIamsarMultiUnit, type IamsarOperationGroup } from '@/methods/iamsar/multiUnit';
import type { IamsarAssetPatternPlan } from '@/methods/iamsar/assetPattern';
import type { SruAssetInput } from '@/lib/sar/assetAllocation';

export default function IamsarMultiUnitPanel({ domain, assets, plansByAsset }: {
  domain: IamsarAssetAllocDomain; assets: SruAssetInput[]; plansByAsset: Record<string, IamsarAssetPatternPlan>;
}) {
  const [group, setGroup] = useState<IamsarOperationGroup>(EMPTY_IAMSAR_OPERATION_GROUP);
  const [ready, setReady] = useState(false);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    try { setGroup(sanitizeIamsarOperationGroup(JSON.parse(localStorage.getItem(IAMSAR_OPERATION_GROUP_KEY) ?? 'null'))); } catch { setGroup(EMPTY_IAMSAR_OPERATION_GROUP); }
    setReady(true);
    const refresh = () => setRevision((value) => value + 1);
    const clear = () => setGroup(EMPTY_IAMSAR_OPERATION_GROUP);
    const onStorage = (event: StorageEvent) => { if (event.key === iamsarAssetAllocStorageKey('udara') || event.key === iamsarAssetAllocStorageKey('laut')) refresh(); };
    window.addEventListener(IAMSAR_ASSET_ALLOC_CHANGED_EVENT, refresh);
    window.addEventListener('storage', onStorage);
    window.addEventListener('sar:iamsar-assets-clear', clear);
    return () => { window.removeEventListener(IAMSAR_ASSET_ALLOC_CHANGED_EVENT, refresh); window.removeEventListener('storage', onStorage); window.removeEventListener('sar:iamsar-assets-clear', clear); };
  }, []);
  useEffect(() => { if (ready) { try { localStorage.setItem(IAMSAR_OPERATION_GROUP_KEY, JSON.stringify(group)); } catch { /* storage unavailable; keep in-memory planner state */ } } }, [group, ready]);

  const units = useMemo(() => {
    const current = { assets, plansByAsset };
    const otherDomain = domain === 'udara' ? 'laut' : 'udara';
    const other = readIamsarAssetAllocPersist(otherDomain);
    const all = [current, other];
    return all.flatMap((set) => set.assets.map((asset) => ({
      id: asset.id, name: asset.name, type: asset.type,
      plan: set.plansByAsset?.[asset.id] ?? {
        assetId: asset.id, subAreaId: asset.assignedSubArea ?? '-', eaColumn: 0, code: '', prelimSnm: 0, prelimSource: '',
        orientationDeg: 0, lengthNm: 0, widthNm: 0, center: null, turnDirection: '', sectorAngleDeg: 0, sectorLegLengthNm: 0,
        sectorLegCount: 0, tlStart: null, tlEnd: null, tlSide: '', departureName: '', departurePos: null, returnName: '', returnPos: null,
        transitSpeedGoKts: 0, transitSpeedBackKts: 0, cspOverride: null, exitOverride: null, confirmed: false, confirmedSig: null,
        maxIterations: 5, history: [], callSign: '', searchAltitudeM: 0, arrivalTime: '', commenceTime: '', searchSequence: 0, searchRole: '',
      } as IamsarAssetPatternPlan,
    })));
  }, [assets, plansByAsset, domain, revision]);
  const warnings = useMemo(() => validateIamsarMultiUnit(group, units), [group, units]);
  const set = (patch: Partial<IamsarOperationGroup>) => setGroup((prev) => ({ ...prev, ...patch }));
  const fields: Array<[keyof IamsarOperationGroup, string]> = [
    ['operationId','Operation ID'], ['caseId','Case ID'], ['datumId','Datum ID'], ['searchPlanId','Search Plan ID'],
    ['smc','SMC'], ['osc','OSC'], ['aco','ACO (ditunjuk SMC)'], ['coordinationFrequency','Frekuensi koordinasi'],
  ];

  return <section className="mb-3 rounded-lg border-2 border-cyan-300 bg-cyan-50/50 p-3">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h3 className="flex items-center gap-2 font-bold text-cyan-950"><Users className="h-4 w-4"/> IAMSAR Multi-Unit Search Planning</h3>
      <label className="flex items-center gap-2 text-xs font-semibold"><input type="checkbox" checked={group.mode === 'multi'} onChange={(e) => set({ mode: e.target.checked ? 'multi' : 'single' })}/> Aktifkan satu Operation Group multi-unit</label>
    </div>
    {group.mode === 'multi' && <>
      <div className="mt-2 grid grid-cols-2 gap-2 md:grid-cols-4">
        {fields.map(([key, label]) => <label key={key} className="text-[10px] font-bold text-slate-600">{label}<input value={String(group[key] ?? '')} onChange={(e) => set({ [key]: e.target.value } as Partial<IamsarOperationGroup>)} className="mt-0.5 block w-full rounded border border-slate-300 bg-white px-2 py-1 font-normal text-slate-900"/></label>)}
        <label className="text-[10px] font-bold text-slate-600">Metode koordinasi<select value={group.method} onChange={(e) => set({ method: e.target.value as IamsarOperationGroup['method'] })} className="mt-0.5 block w-full rounded border border-slate-300 bg-white px-2 py-1 font-normal text-slate-900">
          <option value="visual">Visual methods</option><option value="flow">Flow Method (aircraft adjacent)</option><option value="csc">CSC (1 aircraft + 1 vessel)</option><option value="independent-sector">Independent Sector (1 aircraft + 1 vessel)</option><option value="surface-parallel">Surface Parallel Tracks</option><option value="electronic-visual">Electronic + Visual Search</option>
        </select></label>
        <label className="text-[10px] font-bold text-slate-600">Acuan altitude<select value={group.altitudeReference} onChange={(e) => set({ altitudeReference: e.target.value })} className="mt-0.5 block w-full rounded border border-slate-300 bg-white px-2 py-1 font-normal text-slate-900"><option>MSL</option><option>AGL</option><option>Planner-defined</option></select></label>
      </div>
      <div className="mt-2 overflow-x-auto rounded border border-cyan-200 bg-white"><table className="w-full text-left text-[10px]"><thead><tr className="bg-cyan-100"><th className="p-1.5">SRU / ID</th><th className="p-1.5">Area</th><th className="p-1.5">Pattern</th><th className="p-1.5">Call sign</th><th className="p-1.5">Altitude (m)</th><th className="p-1.5">Tiba</th><th className="p-1.5">Mulai cari</th><th className="p-1.5">Urutan</th><th className="p-1.5">Peran</th></tr></thead><tbody>{units.map((u) => <tr key={u.id} className="border-t"><td className="p-1.5">{u.name}<div className="font-mono text-slate-500">{u.id}</div></td><td className="p-1.5">{u.plan.subAreaId}</td><td className="p-1.5">{u.plan.code || '—'}</td><td className="p-1.5">{u.plan.callSign || '—'}</td><td className="p-1.5">{u.plan.searchAltitudeM || '—'}</td><td className="p-1.5">{u.plan.arrivalTime || '—'}</td><td className="p-1.5">{u.plan.commenceTime || '—'}</td><td className="p-1.5">{u.plan.searchSequence || '—'}</td><td className="p-1.5">{u.plan.searchRole || '—'}</td></tr>)}</tbody></table></div>
      <div className="mt-2 rounded border border-amber-300 bg-amber-50 p-2 text-[10px] text-amber-950"><b>Masukkan data waktu, ketinggian, call sign, dan peran pada rencana masing-masing SRU.</b> Panel ini menggabungkan daftar dari worksheet Udara dan Laut. Pemeriksaan hanya memberi peringatan; penugasan dan persetujuan tetap keputusan SMC/OSC/PIC/Master.</div>
      {warnings.length > 0 && <div className="mt-2 space-y-1 rounded border border-rose-300 bg-rose-50 p-2 text-[10px] text-rose-950">{warnings.map((warning) => <div key={warning} className="flex gap-1.5"><AlertTriangle className="h-3 w-3 shrink-0"/>{warning}</div>)}</div>}
      {units.length === 0 && <p className="mt-2 text-xs text-slate-600">Tambahkan SRU pada worksheet Alokasi Aset terlebih dahulu.</p>}
    </>}
  </section>;
}
