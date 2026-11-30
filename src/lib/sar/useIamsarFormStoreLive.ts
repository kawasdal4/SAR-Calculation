'use client';

/**
 * HOOK STORE FORM IAMSAR (live) — dipakai komponen media/UPS di luar tab form
 * (mis. tab `sap`, `search-pattern`, `ups`) agar overlay peta/UPS selalu
 * memakai store yang SAMA dengan worksheet, bukan instance "bersih".
 *
 * Sumber update:
 * 1. bridge AI (`onIamsarAiFieldUpdate`) — merge/replace saat asisten mengisi;
 * 2. event `sar:iamsar-store-changed` — setiap save dari tab form;
 * 3. event `storage` — perubahan dari tab browser lain.
 */
import { useEffect, useMemo, useState } from 'react';
import {
  buildIamsarResults,
  saveIamsarFormStore,
  type IamsarFormStore,
} from './iamsarFormState';
import { loadSanitizedIamsarFormStore, onIamsarAiFieldUpdate } from './iamsarAiBridge';
import { useIamsarAssetAllocSnapshot } from './useIamsarAssetAllocSnapshot';
import type { IamsarEngineResults } from '@/methods/iamsar/forms/types';
import {
  seedIamsarSearchAltitudeValues,
  seedIamsarZtaIdentityValues,
  seedIamsarWddSplitValues,
  seedIamsarZtaFatigueValues,
  seedIamsarEgTrialModeValues,
} from '@/methods/iamsar/decisionAutoFill';

export function useIamsarFormStoreLive(): { store: IamsarFormStore; results: IamsarEngineResults } {
  const [store, setStore] = useState<IamsarFormStore>(loadSanitizedIamsarFormStore);
  // Snapshot Alokasi Aset (master prompt §6) — OSE/V/ETA L-1 tetap mengikuti
  // lembar alokasi terbaru juga di tab media/UPS (§34 auto-update).
  const assetAlloc = useIamsarAssetAllocSnapshot();

  useEffect(() => {
    const unsub = onIamsarAiFieldUpdate((upd) => {
      if (upd.kind === 'replace') {
        setStore(upd.store);
        return;
      }
      setStore((prev) => ({
        ...prev,
        values: { ...prev.values, ...upd.values },
        aiFilled: { ...(prev.aiFilled ?? {}), ...(upd.filledAt ?? {}) },
      }));
    });
    const reload = () => setStore(loadSanitizedIamsarFormStore());
    window.addEventListener('sar:iamsar-store-changed', reload);
    window.addEventListener('storage', reload);
    return () => {
      unsub();
      window.removeEventListener('sar:iamsar-store-changed', reload);
      window.removeEventListener('storage', reload);
    };
  }, []);

  const results = useMemo(() => buildIamsarResults(store, assetAlloc), [store, assetAlloc]);

  // SEED SEARCH ALTITUDE (zta.c{n}.r7) level store — laporan operator "search
  // altitude masih belum di otomatisasi": kolom udara yang KOSONG diisi baris
  // Tabel N-5/N-6 ber-W TERBESAR oleh sistem di SATU tempat (hook ini dipakai
  // semua worksheet/media/Pusat Keputusan), bukan per-kartu. Ketikan planner
  // TIDAK PERNAH ditimpa (hanya kolom kosong); tanpa baris sah → tanpa seed
  // (fail-closed).
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const entries = [
      ...(assetAlloc.udara?.assets ?? []).map((asset) => ({
        asset, plan: assetAlloc.udara?.plansByAsset?.[asset.id] ?? null, domain: 'udara' as const, depTime: assetAlloc.udara?.depTimeByAsset?.[asset.id] ?? '',
      })),
      ...(assetAlloc.laut?.assets ?? []).map((asset) => ({
        asset, plan: assetAlloc.laut?.plansByAsset?.[asset.id] ?? null, domain: 'laut' as const, depTime: assetAlloc.laut?.depTimeByAsset?.[asset.id] ?? '',
      })),
    ];
    const seeded = seedIamsarSearchAltitudeValues(store, results, entries);
    // SEED IDENTITAS L-1 (r1 designation / r2 facility dari alokasi yang sudah
    // dipasangkan engine — laporan operator "worksheet Zta ada yang masih
    // kosong") + SEED PEMECAHAN L-4 (5.a/5.b = Zta/2 — laporan operator
    // "worksheet Datum Diverging ada yang masih kosong") + SEED FATIGUE L-1
    // (r11 = 1.0 default editable — laporan operator "worksheet Zta masih ada
    // yang kosong; kalau fresh berarti nilainya 1.0") + SEED KURVA POD TRIAL
    // L-18 (eg.tN.mode default 'P' — rantai POS/best/Ao/Co/So mengalir).
    // Semuanya MURNI hanya-mengisi-kolom-kosong; ketikan planner tidak pernah
    // ditimpa. Seed dirantai: hasil seed sebelumnya jadi dasar seed berikutnya.
    let values: Record<string, string> | null = seeded;
    const storeFor = () => ({ ...store, values: values ?? store.values });
    const identitySeeded = seedIamsarZtaIdentityValues(storeFor(), results);
    if (identitySeeded) values = identitySeeded;
    const wddSeeded = seedIamsarWddSplitValues(storeFor(), results);
    if (wddSeeded) values = wddSeeded;
    const fatigueSeeded = seedIamsarZtaFatigueValues(storeFor(), results);
    if (fatigueSeeded) values = fatigueSeeded;
    const egModeSeeded = seedIamsarEgTrialModeValues(storeFor(), results);
    if (egModeSeeded) values = egModeSeeded;
    if (values) saveIamsarFormStore({ ...store, values });
  }, [store, results, assetAlloc]);

  return { store, results };
}
