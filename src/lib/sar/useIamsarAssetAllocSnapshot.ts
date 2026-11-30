'use client';

/**
 * HOOK SNAPSHOT ALOKASI ASET IAMSAR (master prompt §6/§34) — membaca instansi
 * Alokasi Aset Udara & Laut (localStorage `sar.iamsar.assetAlloc.<domain>`)
 * dan MENYEGARKAN otomatis bila lembar alokasi berubah:
 *  - event `sar:iamsar-assets-case` — apply tool AI / worksheet menyimpan;
 *  - event `storage` — perubahan dari tab browser lain.
 *
 * Snapshot diteruskan ke buildIamsarResults(store, assetAlloc) sehingga
 * perubahan OSE/ETA/v kecepatan cari pada worksheet alokasi memperbarui T, Z,
 * dan Zta tanpa field EST (auto-update — master prompt §34).
 */
import { useEffect, useMemo, useState } from 'react';
import {
  readIamsarAssetAllocSnapshot,
  type IamsarAssetAllocSnapshot,
} from '@/lib/sar/iamsarFormState';
import {
  IAMSAR_ASSET_CASE_EVENT,
  IAMSAR_ASSET_ALLOC_CHANGED_EVENT,
} from '@/lib/sar/iamsarAssetAllocStore';

export function useIamsarAssetAllocSnapshot(): IamsarAssetAllocSnapshot {
  const [version, setVersion] = useState(0);
  useEffect(() => {
    const refresh = () => setVersion((v) => v + 1);
    window.addEventListener(IAMSAR_ASSET_CASE_EVENT, refresh);
    // AUTO-ADOPT S / patch Pusat Keputusan (laporan operator "S belum muncul
    // sehingga Zta belum ada S"): worksheet menyimpan lembar via event
    // alloc-changed — tanpa listener ini engine L-1/EA/EG (buildIamsarResults)
    // tidak menghitung ulang derivasi alokasi setiap lembar berubah → nilai S
    // baru tidak pernah sampai worksheet hilir sampai reload.
    window.addEventListener(IAMSAR_ASSET_ALLOC_CHANGED_EVENT, refresh);
    window.addEventListener('storage', refresh);
    return () => {
      window.removeEventListener(IAMSAR_ASSET_CASE_EVENT, refresh);
      window.removeEventListener(IAMSAR_ASSET_ALLOC_CHANGED_EVENT, refresh);
      window.removeEventListener('storage', refresh);
    };
  }, []);
  return useMemo(() => readIamsarAssetAllocSnapshot(), [version]);
}
