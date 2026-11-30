'use client';

import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Users } from 'lucide-react';
import { IAMSAR_ASSET_ALLOC_CHANGED_EVENT, iamsarAssetAllocStorageKey, readIamsarAssetAllocPersist, type IamsarAssetAllocDomain } from '@/lib/sar/iamsarAssetAllocStore';
import { EMPTY_IAMSAR_OPERATION_GROUP, IAMSAR_OPERATION_GROUP_CHANGED_EVENT, IAMSAR_OPERATION_GROUP_KEY, sanitizeIamsarOperationGroup, validateIamsarMultiUnit, type IamsarOperationGroup } from '@/methods/iamsar/multiUnit';
import { IAMSAR_MULTI_UNIT_PLANNER_OPEN_EVENT } from './IamsarMultiUnitPlanner';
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
    const refreshGroup = () => { try { setGroup(sanitizeIamsarOperationGroup(JSON.parse(localStorage.getItem(IAMSAR_OPERATION_GROUP_KEY) ?? 'null'))); } catch { setGroup(EMPTY_IAMSAR_OPERATION_GROUP); } };
    const clear = () => setGroup(EMPTY_IAMSAR_OPERATION_GROUP);
    const onStorage = (event: StorageEvent) => { if (event.key === iamsarAssetAllocStorageKey('udara') || event.key === iamsarAssetAllocStorageKey('laut')) refresh(); };
    window.addEventListener(IAMSAR_ASSET_ALLOC_CHANGED_EVENT, refresh);
    window.addEventListener(IAMSAR_OPERATION_GROUP_CHANGED_EVENT, refreshGroup);
    window.addEventListener('storage', onStorage);
    window.addEventListener('sar:iamsar-assets-clear', clear);
    return () => { window.removeEventListener(IAMSAR_ASSET_ALLOC_CHANGED_EVENT, refresh); window.removeEventListener(IAMSAR_OPERATION_GROUP_CHANGED_EVENT, refreshGroup); window.removeEventListener('storage', onStorage); window.removeEventListener('sar:iamsar-assets-clear', clear); };
  }, []);
  useEffect(() => {
    // JANGAN menulis grup default saat mount: hanya efek samping menulis
    // grup KONFIGURASI nyata. Menulis EMPTY group saat mount menandai
    // Operation Group "sudah dikonfigurasi" (operationGroupConfigured) pada
    // Pusat Keputusan sehingga saran mode otomatis (single/multi) mati —
    // mode multi tak pernah disarankan (laporan operator: mode single
    // menempel padahal 3 SRU). Identitas objek dipakai sebagai penanda
    // "state masih default yang belum tersentuh".
    if (ready && group !== EMPTY_IAMSAR_OPERATION_GROUP) { try { localStorage.setItem(IAMSAR_OPERATION_GROUP_KEY, JSON.stringify(group)); } catch { /* storage unavailable; keep in-memory planner state */ } }
  }, [group, ready]);

  const units = useMemo(() => {
    const current = { assets, plansByAsset };
    const otherDomain = domain === 'udara' ? 'laut' : 'udara';
    const other = readIamsarAssetAllocPersist(otherDomain);
    const all = [current, other];
    return all.flatMap((set) => set.assets.map((asset) => ({
      id: asset.id, name: asset.name, type: asset.type, searchSpeedKts: asset.searchSpeedKts,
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
  return <section className="mb-3 rounded-lg border-2 border-cyan-300 bg-cyan-50/50 p-3">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h3 className="flex items-center gap-2 font-bold text-cyan-950"><Users className="h-4 w-4"/> IAMSAR Multi-Unit Search Planning</h3>
      <div className="flex flex-wrap gap-1.5">
        <button type="button" onClick={() => window.dispatchEvent(new Event(IAMSAR_MULTI_UNIT_PLANNER_OPEN_EVENT))} className="rounded bg-cyan-900 px-3 py-1.5 text-[10px] font-bold text-white hover:bg-cyan-800">Buka Multi-Unit Planner (Bagian A–E + peta)</button>
        <button type="button" onClick={() => window.dispatchEvent(new Event('sar:iamsar-open-decisions'))} className="rounded bg-cyan-800 px-3 py-1.5 text-[10px] font-bold text-white hover:bg-cyan-700">Atur keputusan operasi di Notifikasi</button>
      </div>
    </div>
    <>
      <p className="mt-2 text-[10px] text-slate-700">Mode: <b>{group.mode === 'multi' ? 'Multi-unit' : 'Single-unit'}</b>{group.mode === 'multi' ? ` · ${group.operationId || 'Operation ID belum diisi'} · ${group.method} · ${units.length} SRU` : ''}</p>
      {group.mode === 'multi' && <>
      <div className="mt-2 overflow-x-auto rounded border border-cyan-200 bg-white"><table className="w-full text-left text-[10px]"><thead><tr className="bg-cyan-100"><th className="p-1.5">SRU / ID</th><th className="p-1.5">Area</th><th className="p-1.5">Pattern</th><th className="p-1.5">Call sign</th><th className="p-1.5">Altitude (m)</th><th className="p-1.5">Tiba</th><th className="p-1.5">Mulai cari</th><th className="p-1.5">Urutan</th><th className="p-1.5">Peran</th></tr></thead><tbody>{units.map((u) => <tr key={u.id} className="border-t"><td className="p-1.5">{u.name}<div className="font-mono text-slate-500">{u.id}</div></td><td className="p-1.5">{u.plan.subAreaId}</td><td className="p-1.5">{u.plan.code || '—'}</td><td className="p-1.5">{u.plan.callSign || '—'}</td><td className="p-1.5">{u.plan.searchAltitudeM || '—'}</td><td className="p-1.5">{u.plan.arrivalTime || '—'}</td><td className="p-1.5">{u.plan.commenceTime || '—'}</td><td className="p-1.5">{u.plan.searchSequence || '—'}</td><td className="p-1.5">{u.plan.searchRole || '—'}</td></tr>)}</tbody></table></div>
      <div className="mt-2 rounded border border-amber-300 bg-amber-50 p-2 text-[10px] text-amber-950"><b>Masukkan data per SRU melalui worksheetnya.</b> Pilihan metode, Operation Group, zona, dan konfirmasi planner diputuskan melalui popup Notifikasi. Panel ini menggabungkan daftar lintas worksheet.</div>
      {warnings.length > 0 && <div className="mt-2 space-y-1 rounded border border-rose-300 bg-rose-50 p-2 text-[10px] text-rose-950">{warnings.map((warning) => <div key={warning} className="flex gap-1.5"><AlertTriangle className="h-3 w-3 shrink-0"/>{warning}</div>)}</div>}
      {units.length === 0 && <p className="mt-2 text-[10px] text-slate-600">Tambahkan SRU pada worksheet Alokasi Aset terlebih dahulu.</p>}
      </>}
    </>
  </section>;
}
