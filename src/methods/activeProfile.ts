/**
 * PEMILIH PROFIL AKTIF (TAHAP 3).
 * Saat ini selalu AusSAR — toggle + localStorage (`sar.activeProfile`) +
 * pemisahan state per profil dibangun di TAHAP 4. UI memanggil
 * getActiveProfile() dan TIDAK boleh membaca modul profil tertentu langsung.
 */
import type { ProfileId, SarProfile } from './profile';
import { ausSarProfile } from './aussar';
import { iamsarProfile } from './iamsar';

const PROFILES: Record<ProfileId, SarProfile> = {
  aussar: ausSarProfile,
  iamsar: iamsarProfile,
};

/** Profil aktif aplikasi (TAHAP 3: tetap 'aussar' sampai toggle TAHAP 4). */
export function getActiveProfile(): SarProfile {
  return PROFILES.aussar;
}

/** Daftar profil terdaftar — dipakai toggle TAHAP 4. */
export function listProfiles(): SarProfile[] {
  return Object.values(PROFILES);
}
