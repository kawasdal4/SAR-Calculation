/**
 * BRIDGE AI → FORM IAMSAR (profil IAMSAR): jalur TUNGGAL penerapan hasil
 * ekstraksi AI asisten ke store form asli IAMSAR (IamsarFormStore).
 *
 * - Panel chat memanggil emitIamsarAiFieldUpdate (via onApplyIamsarFields di
 *   page.tsx) dengan pasangan storeKey → nilai yang sudah divalidasi registry
 *   (src/lib/ai/tools/iamsarFields).
 * - Setiap instance IamsarFormChainTab yang ter-mount berlangganan update
 *   (merge ke state React; persist dilakukan effect store masing-masing).
 * - Bila tidak ada instance ter-mount, bridge tetap memperbarui localStorage
 *   (sar.iamsar.forms.v2) sehingga nilai tersedia saat form dibuka.
 *
 * Jalur ini TIDAK menyentuh state AusSAR — dua profil tetap terpisah total;
 * "wiring" hanya di dalam profil IAMSAR (AI → form IAMSAR).
 */
import { loadIamsarFormStore, saveIamsarFormStore, type IamsarFormStore } from './iamsarFormState';

export interface IamsarAiFieldUpdate {
  /** Form tujuan (informasi/log) — nilai ditulis per storeKey global. */
  formId?: string;
  /** storeKey → nilai string hasil validasi registry. */
  values: Record<string, string>;
}

/**
 * Payload update ke form IAMSAR: 'merge' = hasil ekstraksi AI (nilai field
 * + provenance filledAt per storeKey); 'replace' = Save/Load Case profil
 * IAMSAR (pulihkan store penuh).
 */
export type IamsarAiUpdate =
  | { kind: 'merge'; formId?: string; values: Record<string, string>; filledAt?: Record<string, string> }
  | { kind: 'replace'; store: IamsarFormStore };

type IamsarAiListener = (update: IamsarAiUpdate) => void;
const listeners = new Set<IamsarAiListener>();

/** Berlangganan update AI (dipakai IamsarFormChainTab). Mengembalikan unsubscriber. */
export function onIamsarAiFieldUpdate(listener: IamsarAiListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * Terapkan nilai hasil ekstraksi AI ke store form IAMSAR: persist ke
 * localStorage lebih dulu (aman bila tidak ada form ter-mount), lalu
 * broadcast ke semua instance form yang aktif. Provenance dicatat: setiap
 * storeKey yang diisi AI ditandai di `aiFilled` (ISO waktu) — suntingan
 * manual di form MENGHAPUS tanda itu (manual menang).
 */
export function emitIamsarAiFieldUpdate(update: IamsarAiFieldUpdate): void {
  if (!update.values || Object.keys(update.values).length === 0) return;
  const store = loadIamsarFormStore();
  const now = new Date().toISOString();
  const filledAt: Record<string, string> = {};
  for (const key of Object.keys(update.values)) filledAt[key] = now;
  saveIamsarFormStore({
    ...store,
    values: { ...store.values, ...update.values },
    aiFilled: { ...(store.aiFilled ?? {}), ...filledAt },
  });
  const payload: IamsarAiUpdate = { kind: 'merge', formId: update.formId, values: update.values, filledAt };
  for (const listener of [...listeners]) listener(payload);
}

/**
 * Save/Load Case profil IAMSAR: pulihkan store form PENUH dari kasus yang
 * dimuat (values + overrides + snapshots) — persist ke localStorage lebih
 * dulu (aman bila tidak ada form ter-mount), lalu broadcast 'replace' ke
 * semua instance form yang aktif. TIDAK menyentuh state AusSAR.
 */
export function emitIamsarFormStoreReplace(store: IamsarFormStore): void {
  saveIamsarFormStore(store);
  const payload: IamsarAiUpdate = { kind: 'replace', store };
  for (const listener of [...listeners]) listener(payload);
}
