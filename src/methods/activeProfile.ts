/**
 * PEMILIH PROFIL AKTIF (TAHAP 4 — toggle & persistensi).
 *
 * Id profil aktif disimpan di variabel modul; pilihan pengguna dipersist di
 * localStorage (`sar.activeProfile`) dan SELALU divalidasi — nilai asing
 * rusak/tidak dikenal jatuh ke 'aussar'. Server/SSR dan lingkungan tanpa
 * localStorage selalu mulai dari 'aussar' sehingga render pertama
 * deterministik (bebas hydration mismatch); pilihan tersimpan diterapkan ke
 * variabel modul lewat `initializeActiveProfile()` dari klien saat mount, dan
 * pergantian lewat `setActiveProfileId()` (menulis storage sekaligus).
 *
 * Pemisahan state (docs/AUDIT_TAHAP1.md §5b): state AusSAR milik komponen
 * halaman dan tidak tersentuh toggle; konten profil yang `notPopulated`
 * (IAMSAR) dirender sebagai halaman kerangka tanpa akses ke state tersebut.
 * Preferensi basemap/layer peta tetap BERSAMA antar profil (kesepakatan §5b).
 *
 * UI memanggil getActiveProfile() dan TIDAK boleh membaca modul profil
 * tertentu langsung.
 */
import type { ProfileId, SarProfile } from './profile';
import { ausSarProfile } from './aussar';
import { iamsarProfile } from './iamsar';

const PROFILES: Record<ProfileId, SarProfile> = {
  aussar: ausSarProfile,
  iamsar: iamsarProfile,
};

/** Kunci localStorage pilihan profil (TAHAP 4). */
const STORAGE_KEY = 'sar.activeProfile';

const PROFILE_IDS: readonly ProfileId[] = ['aussar', 'iamsar'];

/** Profil aktif aplikasi — default 'aussar' (server, SSR, dan fallback). */
let activeId: ProfileId = 'aussar';

function isProfileId(value: unknown): value is ProfileId {
  return typeof value === 'string' && (PROFILE_IDS as readonly string[]).includes(value);
}

function defaultStorage(): Pick<Storage, 'getItem' | 'setItem'> | null {
  return typeof window !== 'undefined' && window.localStorage ? window.localStorage : null;
}

/**
 * Baca pilihan profil tersimpan TANPA mengubah profil aktif. `storage` boleh
 * di-inject untuk pengujian; bila kosong dipakai window.localStorage (null di
 * server/bun — hasil selalu 'aussar').
 */
export function readStoredProfileId(storage?: Pick<Storage, 'getItem'> | null): ProfileId {
  const target = storage === undefined ? defaultStorage() : storage;
  let raw: string | null = null;
  try {
    raw = target?.getItem(STORAGE_KEY) ?? null;
  } catch {
    raw = null; // storage diblokir/penuh — perlakukan sebagai tidak tersimpan
  }
  return isProfileId(raw) ? raw : 'aussar';
}

/** Terapkan pilihan tersimpan ke profil aktif (dipanggil dari klien saat mount). */
export function initializeActiveProfile(storage?: Pick<Storage, 'getItem'> | null): ProfileId {
  activeId = readStoredProfileId(storage);
  return activeId;
}

/** Ganti profil aktif + persist pilihan (kegagalan storage diabaikan). */
export function setActiveProfileId(id: ProfileId, storage?: Pick<Storage, 'setItem'> | null): void {
  activeId = id;
  const target = storage === undefined ? defaultStorage() : storage;
  try {
    target?.setItem(STORAGE_KEY, id);
  } catch {
    /* abaikan: pilihan tetap berlaku untuk sesi ini */
  }
}

/** Profil aktif aplikasi. */
export function getActiveProfile(): SarProfile {
  return PROFILES[activeId];
}

/** Id profil aktif (tanpa objek profil) — untuk key/tanda render. */
export function getActiveProfileId(): ProfileId {
  return activeId;
}

/** Daftar profil terdaftar — dipakai toggle profil di header. */
export function listProfiles(): SarProfile[] {
  return Object.values(PROFILES);
}
