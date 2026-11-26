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
  type IamsarFormStore,
} from './iamsarFormState';
import { loadSanitizedIamsarFormStore, onIamsarAiFieldUpdate } from './iamsarAiBridge';
import { useIamsarAssetAllocSnapshot } from './useIamsarAssetAllocSnapshot';
import type { IamsarEngineResults } from '@/methods/iamsar/forms/types';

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
  return { store, results };
}
