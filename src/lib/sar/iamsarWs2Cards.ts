/**
 * WS2 CALCULATION CARDS — lifecycle kartu Sweep Width Worksheet 2 (Maritime
 * Sweep Width + air facility N-5/N-6 pada worksheet yang sama).
 *
 * Perbaikan bug (master prompt bug fix): calculation card TIDAK BOLEH menunggu
 * SRU Assignment aktif. Kartu dibuat sebagai DRAFT untuk setiap SRU yang
 * dipilih pada Asset Allocation untuk Case dan Search Plan aktif — tanpa
 * menunggu Search Sub-area — dan BARU ditautkan (LINKED) ke Assignment ID
 * ketika assignment terbentuk.
 *
 * Aturan lifecycle (status kartu, satu status per kartu):
 *   Draft      — SRU tersedia, belum mempunyai Assignment ID (tidak menunggu apa pun).
 *   Ready      — data perhitungan yang diperlukan tersedia; menunggu keputusan planner.
 *   Calculated — Sweep Width telah berhasil dihitung, kartu belum tertaut.
 *   Linked     — Card sudah terhubung dengan SRU Assignment aktif (W dihitung).
 *   Needs Data — ada data perhitungan yang belum tersedia dari sumber.
 *   Outdated   — data sumber berubah sejak perhitungan terakhir dan membutuhkan
 *                kalkulasi ulang (W tersimpan tidak lagi dapat diverifikasi ulang).
 * Status Linked TIDAK menjadi syarat agar kartu dapat dibuat.
 *
 * Penyimpanan (kompatibel dengan skema lama):
 *   - Kartu assignment: `${IAMSAR_WS2_STORAGE_KEY}.sru.<assignmentId>` (sama seperti sebelumnya).
 *   - Kartu draft:      `${IAMSAR_WS2_STORAGE_KEY}.sru.<assetId>` (tanpa "@sub-area").
 *     encodeURIComponent membuat kedua keluarga key tidak mungkin berbenturan
 *     ("@" selalu ter-encode menjadi %40).
 *   - Penautan draft→assignment bersifat UPSERT: state draft dipindahkan HANYA
 *     bila slot assignment masih kosong; draft dihapus setelah dipindahkan
 *     (tidak pernah ada dua kartu untuk assignment yang sama).
 *
 * DATA LINEAGE: SRU, facility type, dan search speed diambil dari SRU Registry
 * / Asset Allocation tanpa meminta input ulang; search object, visibility,
 * cuaca, dan environment dari sumber bersama (Datum/Zta); fatigue dari
 * keputusan planner; Corrected Sweep Width W diteruskan ke Worksheet Zta hanya
 * setelah kartu tertaut ke assignment (kunci ws2.w/ws2.meta tetap milik L-1 —
 * tidak diubah).
 */

import {
  IAMSAR_WS2_ROSTER_KEY,
  IAMSAR_WS2_STORAGE_KEY,
  type Ws2Platform,
} from './iamsarWs2State';
import {
  readIamsarAssetAllocPersist,
  writeIamsarAssetAllocPersist,
  type IamsarAssetAllocDomain,
} from './iamsarAssetAllocStore';
import type { SruAssetInput } from './assetAllocation';

/** Sub-area assignment yang dinormalisasi; '' = SRU belum mempunyai assignment. */
export function assignmentSubAreaOf(asset: SruAssetInput | null | undefined): string {
  const subArea = asset?.assignedSubArea?.trim() ?? '';
  if (!subArea) return '';
  // Penanda "belum ditetapkan" yang sudah dikenal roster lama (konsisten filter
  // sebelumnya): '-', 'unassigned', 'not assigned'.
  return ['-', 'unassigned', 'not assigned'].includes(subArea.toLowerCase()) ? '' : subArea;
}
/** ID assignment yang dipakai WS2 dan L-1 (readback). */
export function ws2AssignmentKeyOf(assetId: string, subArea: string): string {
  return `${assetId}@${subArea.trim().toLowerCase()}`;
}

/** Storage key kartu DRAFT (sebelum ada assignment): key lama kartu per aset. */
export function ws2DraftStorageKey(assetId: string): string {
  return `${IAMSAR_WS2_STORAGE_KEY}.sru.${encodeURIComponent(assetId)}`;
}

/** Storage key kartu berdasar assignment ID. */
export function ws2AssignmentStorageKey(assetId: string, subArea: string): string {
  return `${IAMSAR_WS2_STORAGE_KEY}.sru.${encodeURIComponent(ws2AssignmentKeyOf(assetId, subArea))}`;
}

export type Ws2DraftLinkOutcome = 'moved' | 'assignment-exists' | 'no-draft';

/**
 * Tautkan calculation card DRAFT yang sudah ada ke Assignment ID ketika SRU
 * mendapat Search Sub-area (master prompt bug fix butir 4-5):
 *  - slot assignment kosong  → state draft DIPINDAHKAN (link), draft dihapus;
 *  - slot assignment terisi  → draft dihapus tanpa menimpa (no duplicate,
 *    state assignment yang sudah ada menang);
 *  - tidak ada draft         → tidak ada aksi.
 * Selalu idempoten: memanggil ulang tidak menciptakan record baru.
 */
export function ws2LinkDraftCard(assetId: string, subArea: string): Ws2DraftLinkOutcome {
  if (typeof window === 'undefined') return 'no-draft';
  const area = assignmentSubAreaOf({ assignedSubArea: subArea } as SruAssetInput);
  if (!area) return 'no-draft';
  const draftKey = ws2DraftStorageKey(assetId);
  const assignmentKey = ws2AssignmentStorageKey(assetId, area);
  try {
    const draftState = window.localStorage.getItem(draftKey);
    if (!draftState) return 'no-draft';
    const outcome: Ws2DraftLinkOutcome = window.localStorage.getItem(assignmentKey) ? 'assignment-exists' : 'moved';
    if (outcome === 'moved') window.localStorage.setItem(assignmentKey, draftState);
    window.localStorage.removeItem(draftKey);
    return outcome;
  } catch {
    return 'no-draft';
  }
}

// ---------------------------------------------------------------------------
// Status kartu
// ---------------------------------------------------------------------------

export type Ws2CardStatus = 'draft' | 'ready' | 'calculated' | 'linked' | 'needs-data' | 'outdated';

export const WS2_CARD_STATUS_LABELS: Record<Ws2CardStatus, string> = {
  draft: 'Draft',
  ready: 'Ready',
  calculated: 'Calculated',
  linked: 'Linked',
  'needs-data': 'Needs Data',
  outdated: 'Outdated',
};

export const WS2_CARD_STATUS_NOTES: Record<Ws2CardStatus, string> = {
  draft: 'SRU tersedia pada Asset Allocation dan belum mempunyai Assignment ID — kartu tetap dapat dipakai menghitung.',
  ready: 'Data perhitungan yang diperlukan tersedia; menunggu keputusan planner (fatigue / klasifikasi / lookup review).',
  calculated: 'Sweep Width telah berhasil dihitung pada kartu draft — belum diteruskan ke Zta karena belum ada Assignment ID.',
  linked: 'Card terhubung dengan SRU Assignment aktif; Corrected Sweep Width W diteruskan ke Worksheet Zta.',
  'needs-data': 'Ada data perhitungan yang belum tersedia dari modul sumber — lihat daftar SOURCE NOT AVAILABLE di kartu.',
  outdated: 'Data sumber berubah sejak perhitungan terakhir dan membutuhkan kalkulasi ulang (Configuration Outdated).',
};

/** Status resolver yang berarti data sumber belum tersedia (bukan keputusan planner). */
const WS2_SOURCE_MISSING_STATUSES: ReadonlySet<string> = new Set([
  'environment-required', 'land-route-required', 'search-object-required', 'search-object-unavailable',
  'visibility-required', 'altitude-required', 'weather-required', 'search-speed-required',
]);

/** Status resolver yang berarti hanya keputusan planner yang belum diambil. */
const WS2_PLANNER_REVIEW_STATUSES: ReadonlySet<string> = new Set([
  'classification-required', 'fatigue-required', 'visibility-review-required', 'weather-review-required', 'speed-out-of-range',
]);

/** Input yang memengaruhi hasil WS2 — perubahan nilai manapun → signature berubah. */
export interface Ws2SourceSignatureInput {
  platform: Ws2Platform;
  searchEnvironment: string;
  object: string;
  altitudeFt: string;
  visibilityNm: string;
  weather: string;
  speedKts: string;
  /** Konteks operasi (Case + Search Plan) — perubahan konteks membatalkan signature. */
  caseRef: string;
}

/** Signature deterministik sumber perhitungan (FNV-1a atas string kunci terurut). */
export function ws2SourceSignature(input: Ws2SourceSignatureInput): string {
  const payload = [
    input.platform, input.searchEnvironment, input.object, input.altitudeFt,
    input.visibilityNm, input.weather, input.speedKts, input.caseRef,
  ].join('|');
  let hash = 0x811c9dc5;
  for (let i = 0; i < payload.length; i++) {
    hash ^= payload.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

export interface Ws2CardStatusArgs {
  /** Status terakhir resolveWs2SweepWidth untuk kartu ini. */
  resolutionStatus: string;
  /** Kartu sudah tertaut ke Assignment ID (SRU punya Search Sub-area). */
  hasAssignment: boolean;
  /** Ada W hasil perhitungan sebelumnya (form store untuk kartu linked, state kartu untuk draft). */
  hasStoredW: boolean;
  /** Signature sumber sekarang berbeda dari signature saat perhitungan terakhir. */
  signatureChanged: boolean;
}

/**
 * Satu status per kartu (urutan prioritas terdokumentasi):
 *  1. outdated   — pernah dihitung, sumber berubah, dan perhitungan ulang belum mungkin.
 *  2. needs-data — data sumber belum tersedia (termasuk assignment Land → worksheet N-9/N-10).
 *  3. calculated — W berhasil dihitung, kartu belum tertaut.
 *  4. linked     — W berhasil dihitung dan kartu tertaut ke assignment aktif.
 *  5. draft      — SRU tersedia tanpa Assignment ID, keputusan planner belum lengkap.
 *  6. ready      — kartu tertaut dengan sumber lengkap, keputusan planner belum diambil.
 * Linked tidak pernah menjadi syarat keberadaan kartu (butir 4-5 bug fix).
 */
export function ws2CardStatus(args: Ws2CardStatusArgs): Ws2CardStatus {
  const { resolutionStatus, hasAssignment, hasStoredW, signatureChanged } = args;
  // 1. Pernah dihitung lalu sumber berubah dan perhitungan ulang belum mungkin
  //    (resolver bukan 'ready') → W tersimpan tidak dapat diverifikasi ulang.
  if (signatureChanged && hasStoredW && resolutionStatus !== 'ready') return 'outdated';
  // 2. Data sumber belum tersedia (bukan keputusan planner).
  if (WS2_SOURCE_MISSING_STATUSES.has(resolutionStatus)) return 'needs-data';
  // 3-4. W berhasil dihitung: Linked bila tertaut, Calculated bila draft.
  if (resolutionStatus === 'ready') return hasAssignment ? 'linked' : 'calculated';
  // 5-6. Keputusan planner belum lengkap.
  if (!hasAssignment) return 'draft';
  if (WS2_PLANNER_REVIEW_STATUSES.has(resolutionStatus)) return 'ready';
  return hasAssignment ? 'ready' : 'draft';
}

// ---------------------------------------------------------------------------
// Roster kartu: semua SRU Asset Allocation (draft + assignment)
// ---------------------------------------------------------------------------

/** Prefix designation sub-area yang dibuat otomatis oleh sistem (bukan planner). */
export const WS2_AUTO_SUBAREA_PREFIX = 'AUTO-';

/**
 * ASSIGNMENT ID OTOMATIS (permintaan operator: "Assignment ID masih kosong,
 * belum diisi oleh sistem — user harus mengisi manual"): setiap SRU Alokasi
 * Aset yang belum mempunyai Search Sub-area langsung diberi designation
 * `AUTO-A<n>` (udara) / `AUTO-L<n>` (laut) oleh sistem dan DIPERSIST ke store
 * Alokasi Aset, sehingga kartu WS2 ter-link sejak awal dan Corrected Sweep
 * Width W diteruskan ke Worksheet Zta/Pusat Keputusan tanpa isian manual.
 * Keputusan planner MENANG: designation yang sudah ada (hasil pembagian
 * sub-area App. L-23 di Pusat Keputusan) tidak pernah ditimpa — hanya field
 * kosong/"-"/"unassigned" yang diisi. Idempoten: tanpa perubahan, tanpa tulis.
 */
export function ensureIamsarAutoAssignmentIds(): boolean {
  if (typeof window === 'undefined') return false;
  let changed = false;
  for (const domain of ['udara', 'laut'] as const) {
    const persist = readIamsarAssetAllocPersist(domain);
    if (!persist.assets.length) continue;
    let counter = 0;
    const assets = persist.assets.map((asset) => {
      const existing = assignmentSubAreaOf(asset);
      if (existing) return asset;
      counter += 1;
      changed = true;
      return { ...asset, assignedSubArea: `${WS2_AUTO_SUBAREA_PREFIX}${domain === 'udara' ? 'A' : 'L'}${counter}` };
    });
    if (changed && counter > 0) writeIamsarAssetAllocPersist(domain, { ...persist, assets });
  }
  return changed;
}

/** true bila designation sub-area dibuat otomatis oleh sistem (bukan planner). */
export function isAutoSubArea(subArea: string): boolean {
  return subArea.trim().toUpperCase().startsWith(WS2_AUTO_SUBAREA_PREFIX);
}

export interface Ws2SruSheet {
  /** Draft = assetId saja; assignment = assetId@sub-area (Assignment ID). */
  key: string;
  label: string;
  asset: SruAssetInput;
  domain: IamsarAssetAllocDomain;
  /** true = kartu draft (SRU belum mempunyai Search Sub-area). */
  isDraft: boolean;
  /** Outcome migrasi draft→assignment pada pembacaan terakhir ('moved' = tertaut). */
  linkOutcome?: Ws2DraftLinkOutcome;
}

/**
 * Baca daftar kartu WS2 dari Asset Allocation dua domain untuk konteks aktif.
 * PERBAIKAN BUG: kartu dibuat untuk SEMUA SRU yang dipilih (master prompt
 * bug fix butir 1-2, 8) — tanpa menunggu Search Sub-area. Kartu assignment
 * berbeda untuk aset yang sama tetap state terpisah sesuai Assignment ID
 * (butir 6). Aset yang baru mendapat sub-area menautkan draft yang sudah ada
 * melalui ws2LinkDraftCard (upsert — tidak ada duplikat, butir 4-5).
 */
export function readWs2SruSheets(): Ws2SruSheet[] {
  if (typeof window === 'undefined') return [];
  // ASSIGNMENT ID otomatis: isi designation sub-area sistem untuk SRU yang
  // belum punya (idempoten — planner menang). Setelah ini SEMUA kartu ber-status
  // linked sehingga W langsung diteruskan ke Zta/Pusat Keputusan.
  ensureIamsarAutoAssignmentIds();
  const cases = readWs2CaseRoster();
  const rows: Array<{ asset: SruAssetInput; domain: IamsarAssetAllocDomain }> = [
    ...readIamsarAssetAllocPersist('udara').assets.map((asset) => ({ asset, domain: 'udara' as const })),
    ...readIamsarAssetAllocPersist('laut').assets.map((asset) => ({ asset, domain: 'laut' as const })),
  ];
  const sheets = new Map<string, Ws2SruSheet>();
  for (const { asset, domain } of rows) {
    const subArea = assignmentSubAreaOf(asset);
    const isDraft = !subArea;
    const key = isDraft ? asset.id : ws2AssignmentKeyOf(asset.id, subArea);
    if (sheets.has(key)) continue; // dedupe per Assignment ID — tanpa duplikat kartu
    let linkOutcome: Ws2DraftLinkOutcome | undefined;
    if (!isDraft) {
      migrateLegacyCardState(asset, subArea, cases);
      linkOutcome = ws2LinkDraftCard(asset.id, subArea);
    }
    const name = asset.name.trim() || `SRU ${asset.id}`;
    sheets.set(key, {
      key,
      label: isDraft ? `${name} · belum ditetapkan Search Sub-area` : `${name} · ${subArea}`,
      asset,
      domain,
      isDraft,
      linkOutcome,
    });
  }
  return [...sheets.values()];
}

// ---------------------------------------------------------------------------
// Migrasi state lama (kompatibilitas — kartu tetap tampil setelah reload)
// ---------------------------------------------------------------------------

interface Ws2LegacyCaseRosterEntry { key: string; label: string; platform: Ws2Platform }

function readWs2CaseRoster(): Ws2LegacyCaseRosterEntry[] {
  try {
    const raw = JSON.parse(window.localStorage.getItem(IAMSAR_WS2_ROSTER_KEY) ?? '[]') as unknown;
    if (!Array.isArray(raw)) return [];
    return raw.filter((entry): entry is Ws2LegacyCaseRosterEntry => !!entry && typeof entry === 'object'
      && typeof (entry as Ws2LegacyCaseRosterEntry).key === 'string'
      && typeof (entry as Ws2LegacyCaseRosterEntry).label === 'string'
      && ['marine', 'helicopter', 'fixed-wing'].includes((entry as Ws2LegacyCaseRosterEntry).platform));
  } catch { return []; }
}

const ws2LegacyCaseStorageKey = (label: string) =>
  `${IAMSAR_WS2_STORAGE_KEY}.case.${encodeURIComponent(label.trim().toLowerCase())}`;

/**
 * Migrasi state kartu lama ber-key CASE AI (roster lama) ke slot assignment —
 * sekali jalan, tanpa menimpa slot yang sudah terisi. State ber-key aset lama
 * (`sru.<assetId>` tanpa "@") TIDAK ditangani di sini: key itu kini adalah slot
 * kartu DRAFT yang ditautkan oleh ws2LinkDraftCard (dengan penghapusan draft —
 * upsert, tanpa duplikat).
 */
function migrateLegacyCardState(asset: SruAssetInput, subArea: string, cases: Ws2LegacyCaseRosterEntry[]): void {
  try {
    const assignmentKey = ws2AssignmentStorageKey(asset.id, subArea);
    if (window.localStorage.getItem(assignmentKey)) return;
    const matchedCase = cases.find((entry) => entry.label.trim().toLowerCase() === asset.name.trim().toLowerCase());
    const savedCase = matchedCase ? window.localStorage.getItem(ws2LegacyCaseStorageKey(matchedCase.label)) : null;
    if (savedCase) window.localStorage.setItem(assignmentKey, savedCase);
  } catch { /* best-effort state migration */ }
}
