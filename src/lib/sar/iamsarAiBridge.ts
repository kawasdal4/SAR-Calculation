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
import { loadIamsarFormStore, saveIamsarFormStore } from './iamsarFormState';

export interface IamsarAiFieldUpdate {
  /** Form tujuan (informasi/log) — nilai ditulis per storeKey global. */
  formId?: string;
  /** storeKey → nilai string hasil validasi registry. */
  values: Record<string, string>;
}

type IamsarAiListener = (update: IamsarAiFieldUpdate) => void;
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
 * broadcast ke semua instance form yang aktif.
 */
export function emitIamsarAiFieldUpdate(update: IamsarAiFieldUpdate): void {
  if (!update.values || Object.keys(update.values).length === 0) return;
  const store = loadIamsarFormStore();
  saveIamsarFormStore({
    ...store,
    values: { ...store.values, ...update.values },
  });
  for (const listener of [...listeners]) listener(update);
}
