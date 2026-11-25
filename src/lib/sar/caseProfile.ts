/**
 * PEMISAHAN PROFIL Save/Load Case — satu sumber aturan tipe payload & profil
 * kasus, dipakai page.tsx (build/apply per profil), CaseManager (guard muat),
 * dan API /api/sar-cases (validasi profil server-side).
 *
 * ATURAN KOMPATIBILITAS:
 * - File kasus LAMA (tanpa marker `profile`) = milik profil AusSAR — data
 *   pengguna lama tidak berubah perilaku.
 * - Payload profil IAMSAR SELALU membawa marker:
 *   { profile:'iamsar', iamsarStore:{ values, overrides, snapshots, aiFilled } } —
 *   store form asli App. K/L/M (IamsarFormStore), BUKAN worksheet AusSAR.
 * - Payload profil MONTE CARLO membawa marker:
 *   { profile:'montecarlo', mcInputs:{…}, env?:EnvSeries, aloft?:AloftResult } —
 *   snapshot seluruh input layar MC + data lingkungan yang sudah diambil.
 * - Kasus profil lain TIDAK BOLEH dimuat di profil aktif (guard client +
 *   filter API server) — kontrol pada toggle profil.
 */
import type { IamsarFormStore } from './iamsarFormState';

export const CASE_PROFILE_IDS = ['aussar', 'iamsar', 'montecarlo'] as const;
export type CaseProfileId = (typeof CASE_PROFILE_IDS)[number];

/** Normalisasi nilai profil (request DB/storage) → CaseProfileId | null. */
export function normalizeCaseProfile(value: unknown): CaseProfileId | null {
  return typeof value === 'string' && (CASE_PROFILE_IDS as readonly string[]).includes(value)
    ? (value as CaseProfileId)
    : null;
}

/** True bila state blob adalah payload form asli IAMSAR (marker profile). */
export function isIamsarCaseState(state: unknown): boolean {
  return Boolean(
    state && typeof state === 'object' && (state as Record<string, unknown>)['profile'] === 'iamsar',
  );
}

/**
 * Validasi & normalisasi payload kasus IAMSAR → IamsarFormStore utuh
 * (values + overrides + snapshots + aiFilled provenance). Mengembalikan null
 * bila struktur tidak valid. TIDAK pernah melempar; semua kegagalan jadi
 * null (pemanggil yang menampilkan pesan ke pengguna).
 */
export function parseIamsarStorePayload(state: unknown): IamsarFormStore | null {
  if (!state || typeof state !== 'object') return null;
  const s = state as Record<string, unknown>;
  if (s['profile'] !== 'iamsar') return null;
  const raw = s['iamsarStore'];
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const store = raw as Partial<IamsarFormStore>;
  const values = store.values && typeof store.values === 'object' && !Array.isArray(store.values)
    ? { ...(store.values as Record<string, string>) }
    : {};
  const overrides = Array.isArray(store.overrides)
    ? store.overrides.filter(
        (rec): rec is IamsarFormStore['overrides'][number] => Boolean(rec && typeof rec === 'object'),
      )
    : [];
  const snapshots = store.snapshots && typeof store.snapshots === 'object' && !Array.isArray(store.snapshots)
    ? { ...(store.snapshots as IamsarFormStore['snapshots']) }
    : {};
  const aiFilled = store.aiFilled && typeof store.aiFilled === 'object' && !Array.isArray(store.aiFilled)
    ? { ...(store.aiFilled as Record<string, string>) }
    : {};
  return { values, overrides, snapshots, aiFilled };
}

/* ============================================================
 * STATE POLA & PLOT (prompt §8 Save/Load, acceptance T13): state
 * worksheet Pola & Plotting (CSP, kode pola, S, orientasi) hidup
 * di storage `sar.iamsar.pattern.v1` (terpisah dari store form) —
 * ikut disimpan & dipulihkan bersama kasus agar Load Case pulih
 * identik. Payload OPSIONAL — kasus lama tanpa field ini tetap sah.
 * ========================================================== */

/** Storage key state pola (satu sumber dengan IamsarPatternWorksheet). */
export const IAMSAR_PATTERN_STORAGE_KEY = 'sar.iamsar.pattern.v1';

/** Baca state pola (raw payload) — null bila tidak ada/invalid. */
export function readIamsarPatternPayload(): Record<string, unknown> | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(IAMSAR_PATTERN_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
    return parsed as Record<string, unknown>;
  } catch {
    return null;
  }
}

/** True bila payload pola sah (objek dengan `inputs` objek). */
export function isIamsarPatternPayload(value: unknown): value is Record<string, unknown> {
  if (!value || typeof value === 'object' || Array.isArray(value)) return false;
  const inputs = (value as Record<string, unknown>)['inputs'];
  return Boolean(inputs && typeof inputs === 'object' && !Array.isArray(inputs));
}

/** Tulis state pola hasil Load Case + broadcast (false bila tidak sah). */
export function writeIamsarPatternPayload(payload: unknown): boolean {
  if (typeof window === 'undefined' || !isIamsarPatternPayload(payload)) return false;
  try {
    window.localStorage.setItem(IAMSAR_PATTERN_STORAGE_KEY, JSON.stringify(payload));
    window.dispatchEvent(new CustomEvent('sar:iamsar-pattern-changed'));
    return true;
  } catch {
    return false;
  }
}
