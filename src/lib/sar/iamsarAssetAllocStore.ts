/**
 * PENYIMPANAN LEMBAR ALOKASI ASET SRU PROFIL IAMSAR (per domain).
 *
 * Worksheet Alokasi Aset IAMSAR (copy fitur dari AusSAR — penghitungan EST
 * dihapus) memakai INSTANSI MANDIRI per domain: state aset/CSP/Exit Point/Ao
 * persist di localStorage `sar.iamsar.assetAlloc.<domain>` sehingga tidak
 * menyentuh state profil AusSAR (pemisahan profil §5b).
 *
 * Modul ini satu sumber kebenaran untuk:
 *  - bentuk persist (interface + storage key) yang dipakai komponen worksheet
 *    (IamsarAssetAllocationWorksheet) dan page.tsx (handler apply tool AI),
 *  - merge payload tool AI `set_iamsar_asset_allocation_case` — 1 alut =
 *    1 lembar: lembar dicocokkan per sruName (lembar SRU lain tidak
 *    tersentuh, paritas dengan jalur AusSAR handleApplyAssetAllocation),
 *  - event live-sync `sar:iamsar-assets-case` ke instansi worksheet yang
 *    sedang ter-mount. IamsarTabPanel hanya merender tab aktif, jadi instansi
 *    domain lain membaca ulang localStorage saat di-mount nanti — penulisan
 *    localStorage oleh page.tsx menjamin lembar sudah ada di sana.
 *
 * Alur ekstraksi soal kasus (permintaan operator): soal dengan N SRU →
 * AI memanggil tool SEKALI PER SRU → tiap panggilan menambah/memperbarui
 * SATU lembar pada instansi domain alutnya (fixed wing + helikopter → 2
 * lembar tab udara; kapal → 1 lembar tab laut), tanpa lembar EST.
 */

import {
  type AssetAllocationCaseInput,
  type SruAssetInput,
  type SruType,
  assetDomain,
} from './assetAllocation';
import { type LatLng } from './sarCalculations';
import {
  sanitizeAssetPatternPlan,
  type IamsarAssetPatternPlan,
} from '@/methods/iamsar/assetPattern';

export type IamsarAssetAllocDomain = 'udara' | 'laut';

/** Bentuk persist lokal per domain (localStorage — instansi mandiri IAMSAR). */
export interface IamsarAssetAllocPersist {
  assets: SruAssetInput[];
  csp: LatLng;
  exitPoint: LatLng;
  ao: number;
  /**
   * Waktu keberangkatan menuju area pencarian per lembar SRU (assetId →
   * "HH:MM" lokal). Master prompt §5.1/§5.2/§7: ETA on-scene diturunkan dari
   * data keberangkatan + transit satu arah (Tr Go); kosong = belum tersedia
   * (tidak ada angka rekaan).
   */
  depTimeByAsset?: Record<string, string>;
  /**
   * Titik CSP/Exit Point yang SENGJAHA diedit manual planner (bukan hasil
   * sinkron otomatis dari Search Pattern tab Pola & Plotting). Manual MENANG:
   * sinkronisasi otomatis untuk titik itu berhenti sampai planner menekan
   * "Sinkron ulang dari pattern". Persist agar keputusan manual tetap hidup
   * setelah reload (bukan hanya dalam sesi).
   */
  manualPoints?: { csp?: boolean; exit?: boolean };
  /**
   * Rencana Search Pattern & Transit Route per lembar SRU (assetId → plan;
   * master prompt §3/§12 — setiap Search Facility punya pattern, S, CSP,
   * Exit Point, departure/return sendiri). CSP/Exit Point hasil geometri
   * plan MENANG atas `csp`/`exitPoint` global (legacy fallback untuk lembar
   * tanpa plan). Field aditif — persist lama tanpa kunci ini tetap sah.
   */
  plansByAsset?: Record<string, IamsarAssetPatternPlan>;
}

export const IAMSAR_ASSET_ALLOC_EMPTY_POS: LatLng = { lat: 0, lng: 0 };

export const IAMSAR_ASSET_ALLOC_EMPTY_PERSIST: IamsarAssetAllocPersist = {
  assets: [],
  csp: IAMSAR_ASSET_ALLOC_EMPTY_POS,
  exitPoint: IAMSAR_ASSET_ALLOC_EMPTY_POS,
  ao: 0,
};

/** Key persist instansi domain (satu sumber dengan komponen worksheet). */
export const iamsarAssetAllocStorageKey = (domain: IamsarAssetAllocDomain): string =>
  `sar.iamsar.assetAlloc.${domain}`;

/** Event live-sync instansi worksheet yang sedang ter-mount (tab domain itu aktif). */
export const IAMSAR_ASSET_CASE_EVENT = 'sar:iamsar-assets-case';
export const IAMSAR_ASSET_ALLOC_CHANGED_EVENT = 'sar:iamsar-asset-alloc-changed';

export interface IamsarAssetCaseEventDetail {
  domain: IamsarAssetAllocDomain;
  asset: SruAssetInput;
}

/** Baca persist lokal domain; data rusak/tidak ada → kondisi awal (jangan crash). */
export function readIamsarAssetAllocPersist(domain: IamsarAssetAllocDomain): IamsarAssetAllocPersist {
  if (typeof window === 'undefined') return IAMSAR_ASSET_ALLOC_EMPTY_PERSIST;
  try {
    const raw = window.localStorage.getItem(iamsarAssetAllocStorageKey(domain));
    if (!raw) return IAMSAR_ASSET_ALLOC_EMPTY_PERSIST;
    const saved = JSON.parse(raw) as Partial<IamsarAssetAllocPersist>;
    const persist: IamsarAssetAllocPersist = { ...IAMSAR_ASSET_ALLOC_EMPTY_PERSIST };
    if (Array.isArray(saved.assets)) persist.assets = saved.assets;
    if (saved.csp && typeof saved.csp.lat === 'number' && typeof saved.csp.lng === 'number') persist.csp = saved.csp;
    if (saved.exitPoint && typeof saved.exitPoint.lat === 'number' && typeof saved.exitPoint.lng === 'number') persist.exitPoint = saved.exitPoint;
    if (typeof saved.ao === 'number') persist.ao = saved.ao;
    if (saved.depTimeByAsset) persist.depTimeByAsset = saved.depTimeByAsset;
    if (saved.manualPoints && typeof saved.manualPoints === 'object') {
      persist.manualPoints = {
        csp: (saved.manualPoints as { csp?: unknown }).csp === true,
        exit: (saved.manualPoints as { exit?: unknown }).exit === true,
      };
    }
    if (saved.plansByAsset && typeof saved.plansByAsset === 'object') {
      const plans: Record<string, IamsarAssetPatternPlan> = {};
      for (const [assetId, raw] of Object.entries(saved.plansByAsset)) {
        plans[assetId] = sanitizeAssetPatternPlan(raw, assetId);
      }
      persist.plansByAsset = plans;
    }
    return persist;
  } catch {
    return IAMSAR_ASSET_ALLOC_EMPTY_PERSIST;
  }
}

/** Tulis persist lokal domain (best-effort — kuota/pribadi mode diabaikan). */
export function writeIamsarAssetAllocPersist(domain: IamsarAssetAllocDomain, persist: IamsarAssetAllocPersist): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(iamsarAssetAllocStorageKey(domain), JSON.stringify(persist));
    window.dispatchEvent(new CustomEvent(IAMSAR_ASSET_ALLOC_CHANGED_EVENT, { detail: { domain } }));
  } catch {
    // kuota/pribadi mode — abaikan, UI tetap jalan.
  }
}

/**
 * Merge payload tool AI alokasi aset (SATU lembar) ke persist domain:
 * lembar dicocokkan per sruName (case-insensitive) — lembar SRU lain tidak
 * tersentuh (paritas dengan jalur AusSAR). Field angka kosong pada payload
 * tidak menimpa nilai lama lembar yang sudah ada; `homeBasePos` sudah
 * diresolusi pemanggil (koordinat soal apa adanya → preset/fasilitas → 0,0).
 */
export function mergeIamsarAssetAllocCase(
  domain: IamsarAssetAllocDomain,
  data: AssetAllocationCaseInput,
  homeBasePos: LatLng,
): { persist: IamsarAssetAllocPersist; asset: SruAssetInput } {
  const current = readIamsarAssetAllocPersist(domain);
  const sruName = (data.sruName ?? '').trim();
  const existing = sruName !== ''
    ? current.assets.find((asset) => asset.name.trim().toLowerCase() === sruName.toLowerCase())
    : undefined;
  const asset: SruAssetInput = {
    id: existing?.id ?? `sru-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: sruName || existing?.name?.trim() || 'SRU',
    type: data.sruType,
    homeBaseName: data.homeBaseName.trim(),
    homeBasePos,
    transitSpeedKts: data.transitSpeedKts ?? existing?.transitSpeedKts ?? 0,
    searchSpeedKts: data.searchSpeedKts ?? existing?.searchSpeedKts ?? 0,
    enduranceHours: data.enduranceHours ?? existing?.enduranceHours ?? 0,
    sweepWidthNm: data.sweepWidthNm ?? existing?.sweepWidthNm ?? 0,
    assignedSubArea: data.assignedSubArea ?? existing?.assignedSubArea ?? '-',
    // Komponen TSF udara lembar EST (template Excel asli) + header NOTES:
    // engine type & TAF dari ekstraksi soal, PIC & luas sub-area opsional.
    airEngineType: data.airEngineType ?? existing?.airEngineType,
    tafCondition: data.tafCondition ?? existing?.tafCondition,
    pic: data.pic ?? existing?.pic,
    assignedAreaNm2: data.assignedAreaNm2 ?? existing?.assignedAreaNm2,
  };
  const persist: IamsarAssetAllocPersist = {
    ...current,
    assets: existing
      ? current.assets.map((item) => (item.id === existing.id ? asset : item))
      : [...current.assets, asset],
  };
  return { persist, asset };
}

/** Tab alokasi aset tujuan dari jenis SRU (darat belum punya lembar → null). */
export function iamsarAssetAllocationTab(type: SruType): 'asset-allocation-udara' | 'asset-allocation-laut' | null {
  const domain = assetDomain(type);
  return domain === 'udara' ? 'asset-allocation-udara' : domain === 'laut' ? 'asset-allocation-laut' : null;
}
