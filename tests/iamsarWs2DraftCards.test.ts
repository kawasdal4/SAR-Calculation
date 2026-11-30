/**
 * TESTS WAJIB — bug fix WS2 calculation card (Maritime Sweep Width, profil IAMSAR).
 *
 * Skenario master prompt bug fix:
 *  1. SRU tersedia di Asset Allocation TANPA Search Sub-area → Draft card dibuat
 *     otomatis (Linked bukan syarat keberadaan kartu).
 *  2. Assignment dibuat SETELAH Draft card tersedia → kartu lama DITAUTKAN ke
 *     Assignment ID (state pindah), TANPA duplikasi.
 *  3. Assignment slot sudah terisi → draft tidak menimpa (upsert, state assignment menang).
 *  4. Aset sama dengan lebih dari satu SRU Assignment → state terpisah per Assignment ID.
 *  5. Reload → roster kartu tetap (card tetap tampil).
 *  6. Belum ada SRU sama sekali → roster kosong (UI menampilkan pesan arahan ke Asset Allocation).
 *  7. Status kartu Draft/Ready/Calculated/Linked/Needs Data/Outdated + signature
 *     sumber (perubahan Case/Search Plan membatalkan kalkulasi lama — konteks benar).
 */

import { afterAll, describe, expect, it } from 'bun:test';
import {
  assignmentSubAreaOf, readWs2SruSheets, ws2AssignmentStorageKey, ws2AssignmentKeyOf,
  ws2CardStatus, ws2DraftStorageKey, ws2SourceSignature,
  WS2_CARD_STATUS_LABELS,
} from '../src/lib/sar/iamsarWs2Cards';
import { IAMSAR_WS2_STORAGE_KEY } from '../src/lib/sar/iamsarWs2State';
import { writeIamsarAssetAllocPersist, readIamsarAssetAllocPersist } from '../src/lib/sar/iamsarAssetAllocStore';
import type { SruAssetInput } from '../src/lib/sar/assetAllocation';

/** Shim browser persist (localStorage + event) — pola tests/e2eIamsarWiring.test.ts. */
class MemoryStorage {
  private map = new Map<string, string>();
  getItem(k: string): string | null { return this.map.has(k) ? this.map.get(k)! : null; }
  setItem(k: string, v: string) { this.map.set(k, String(v)); }
  removeItem(k: string) { this.map.delete(k); }
  clear() { this.map.clear(); }
}
const storage = new MemoryStorage();
// Shim window/localStorage hanya selama file ini (proses bun dibagi antar
// file test — shim bocor mengubah hasil file "lingkungan tanpa window").
const priorWindow = (globalThis as Record<string, unknown>).window;
const priorLocalStorage = (globalThis as Record<string, unknown>).localStorage;
(globalThis as Record<string, unknown>).window = { localStorage: storage, dispatchEvent: () => true };
(globalThis as Record<string, unknown>).localStorage = storage;
afterAll(() => {
  if (priorWindow === undefined) delete (globalThis as Record<string, unknown>).window;
  else (globalThis as Record<string, unknown>).window = priorWindow;
  if (priorLocalStorage === undefined) delete (globalThis as Record<string, unknown>).localStorage;
  else (globalThis as Record<string, unknown>).localStorage = priorLocalStorage;
});

let seq = 0;
function vessel(patch: Partial<SruAssetInput> = {}): SruAssetInput {
  seq += 1;
  return {
    id: patch.id ?? `vessel-${seq}`, name: patch.name ?? `KN SAR ${seq}`, type: patch.type ?? 'rescue-vessel',
    homeBaseName: 'Base', homeBasePos: { lat: 0, lng: 0 }, transitSpeedKts: 12, searchSpeedKts: 14,
    enduranceHours: 8, sweepWidthNm: 1, ...patch,
  };
}

const DRAFT_MARKER = 'DRAFT-CARD-STATE-V1';

function resetStorage() {
  storage.clear();
}

describe('WS2 — Assignment ID otomatis dari sistem (draft langsung ter-link)', () => {
  it('Skenario 1: SRU tanpa Search Sub-area → sistem memberi designation AUTO-L<n> dan kartu ter-link', () => {
    resetStorage();
    writeIamsarAssetAllocPersist('laut', { assets: [vessel({ assignedSubArea: undefined })], csp: { lat: 0, lng: 0 }, exitPoint: { lat: 0, lng: 0 }, ao: 0 });
    const sheets = readWs2SruSheets();
    expect(sheets.length).toBe(1);
    // Assignment ID diisi otomatis oleh sistem — kartu TIDAK lagi draft.
    expect(sheets[0].isDraft).toBe(false);
    expect(sheets[0].key).toBe(ws2AssignmentKeyOf(sheets[0].asset.id, 'AUTO-L1'));
    expect(sheets[0].label).toContain('AUTO-L1');
    // Designation ter-persist di Alokasi Aset (idempoten — baca ulang tetap sama).
    expect(readIamsarAssetAllocPersist('laut').assets[0].assignedSubArea).toBe('AUTO-L1');
    expect(readWs2SruSheets()[0].key).toBe(sheets[0].key);
  });

  it('Skenario 1b: penanda "-" / "unassigned" juga diisi otomatis (udara → AUTO-A<n>)', () => {
    resetStorage();
    writeIamsarAssetAllocPersist('udara', {
      assets: [vessel({ type: 'fixed-wing-aircraft', assignedSubArea: '-' }), vessel({ type: 'helicopter', assignedSubArea: 'unassigned' })],
      csp: { lat: 0, lng: 0 }, exitPoint: { lat: 0, lng: 0 }, ao: 0,
    });
    const sheets = readWs2SruSheets();
    expect(sheets.length).toBe(2);
    expect(sheets.every((sheet) => !sheet.isDraft)).toBe(true);
    expect(sheets.map((sheet) => sheet.asset.assignedSubArea)).toEqual(['AUTO-A1', 'AUTO-A2']);
  });

  it('Skenario 2: assignment planner dibuat setelah designation otomatis → planner MENANG, tanpa duplikat', () => {
    resetStorage();
    const asset = vessel({ id: 'vessel-link', name: 'KN SAR Link' });
    writeIamsarAssetAllocPersist('laut', { assets: [asset], csp: { lat: 0, lng: 0 }, exitPoint: { lat: 0, lng: 0 }, ao: 0 });
    // Planner mengisi kartu sebelum assignment planner ada.
    storage.setItem(ws2DraftStorageKey(asset.id), JSON.stringify({ inputs: { fatigueAssessment: 'significant' }, note: DRAFT_MARKER }));
    // Pertama kali dibaca: sistem memberi designation AUTO-L1 → state draft pindah ke slot itu.
    const before = readWs2SruSheets();
    expect(before.length).toBe(1);
    expect(before[0].isDraft).toBe(false);
    expect(before[0].key).toBe(ws2AssignmentKeyOf(asset.id, 'AUTO-L1'));
    expect(before[0].linkOutcome).toBe('moved');
    expect(JSON.parse(storage.getItem(ws2AssignmentStorageKey(asset.id, 'AUTO-L1')) ?? '{}').note).toBe(DRAFT_MARKER);
    expect(storage.getItem(ws2DraftStorageKey(asset.id))).toBeNull();
    // SRU Assignment planner ditetapkan: designation otomatis DIGANTI 'Sub-Area 1'.
    writeIamsarAssetAllocPersist('laut', { assets: [{ ...asset, assignedSubArea: 'Sub-Area 1' }], csp: { lat: 0, lng: 0 }, exitPoint: { lat: 0, lng: 0 }, ao: 0 });
    const after = readWs2SruSheets();
    expect(after.length).toBe(1); // TIDAK ada kartu kedua — tidak duplikat
    expect(after[0].isDraft).toBe(false);
    expect(after[0].key).toBe(ws2AssignmentKeyOf(asset.id, 'Sub-Area 1'));
    expect(after[0].linkOutcome).toBe('no-draft'); // draft sudah pindah saat baca pertama
    // Idempoten: baca ulang tidak menciptakan record baru / mengubah state.
    const again = readWs2SruSheets();
    expect(again.length).toBe(1);
    expect(again[0].linkOutcome).toBe('no-draft');
  });

  it('Skenario 3: slot assignment sudah terisi → draft TIDAK menimpa (state assignment menang)', () => {
    resetStorage();
    const asset = vessel({ id: 'vessel-both', assignedSubArea: 'Sub-Area 2' });
    writeIamsarAssetAllocPersist('laut', { assets: [asset], csp: { lat: 0, lng: 0 }, exitPoint: { lat: 0, lng: 0 }, ao: 0 });
    const assignmentKey = ws2AssignmentStorageKey(asset.id, 'Sub-Area 2');
    storage.setItem(assignmentKey, JSON.stringify({ inputs: { fatigueAssessment: 'not-significant' }, note: 'ASSIGNMENT-STATE' }));
    storage.setItem(ws2DraftStorageKey(asset.id), JSON.stringify({ note: DRAFT_MARKER }));
    const sheets = readWs2SruSheets();
    expect(sheets.length).toBe(1);
    expect(sheets[0].linkOutcome).toBe('assignment-exists');
    expect(JSON.parse(storage.getItem(assignmentKey) ?? '{}').note).toBe('ASSIGNMENT-STATE');
    expect(storage.getItem(ws2DraftStorageKey(asset.id))).toBeNull();
  });

  it('Skenario 4: aset sama, dua SRU Assignment berbeda → dua kartu dengan state terpisah', () => {
    resetStorage();
    const base = vessel({ id: 'vessel-multi', name: 'KN SAR Multi' });
    writeIamsarAssetAllocPersist('laut', {
      assets: [
        { ...base, assignedSubArea: 'Datum Kiri' },
        { ...base, assignedSubArea: 'Datum Kanan' },
      ],
      csp: { lat: 0, lng: 0 }, exitPoint: { lat: 0, lng: 0 }, ao: 0,
    });
    const sheets = readWs2SruSheets();
    expect(sheets.length).toBe(2);
    expect(sheets.map((s) => s.key).sort()).toEqual([
      ws2AssignmentKeyOf('vessel-multi', 'Datum Kanan'), ws2AssignmentKeyOf('vessel-multi', 'Datum Kiri'),
    ].sort());
    // State per assignment saling terpisah (key berbeda).
    storage.setItem(ws2AssignmentStorageKey('vessel-multi', 'Datum Kiri'), JSON.stringify({ note: 'LEFT' }));
    storage.setItem(ws2AssignmentStorageKey('vessel-multi', 'Datum Kanan'), JSON.stringify({ note: 'RIGHT' }));
    expect(storage.getItem(ws2AssignmentStorageKey('vessel-multi', 'Datum Kiri'))).not
      .toBe(storage.getItem(ws2AssignmentStorageKey('vessel-multi', 'Datum Kanan')));
  });

  it('Skenario 5: reload → roster kartu tetap (designation planner & otomatis tetap tampil)', () => {
    resetStorage();
    writeIamsarAssetAllocPersist('udara', {
      assets: [vessel({ type: 'helicopter', assignedSubArea: undefined }), vessel({ type: 'fixed-wing-aircraft', assignedSubArea: 'A-1' })],
      csp: { lat: 0, lng: 0 }, exitPoint: { lat: 0, lng: 0 }, ao: 0,
    });
    const first = readWs2SruSheets();
    const second = readWs2SruSheets();
    expect(second.map((s) => s.key)).toEqual(first.map((s) => s.key));
    // Semua kartu ter-link (yang kosong diisi AUTO-A1; planner 'A-1' menang).
    expect(second.filter((s) => s.isDraft).length).toBe(0);
    expect(second.find((s) => s.asset.assignedSubArea === 'A-1')).toBeTruthy();
    expect(second.find((s) => s.asset.assignedSubArea === 'AUTO-A1')).toBeTruthy();
    // State kartu tetap terbaca setelah "reload" (localStorage sama).
    const autoSheet = second.find((s) => s.asset.assignedSubArea === 'AUTO-A1')!;
    storage.setItem(ws2AssignmentStorageKey(autoSheet.asset.id, 'AUTO-A1'), JSON.stringify({ inputs: {}, persisted: true }));
    const third = readWs2SruSheets();
    expect(JSON.parse(storage.getItem(ws2StorageKeyOf(third.find((s) => s.asset.assignedSubArea === 'AUTO-A1')!) ?? '') ?? '{}').persisted).toBe(true);
  });

  function ws2StorageKeyOf(sheet: { key: string }): string {
    return `${IAMSAR_WS2_STORAGE_KEY}.sru.${encodeURIComponent(sheet.key)}`;
  }

  it('Skenario 6: belum ada SRU sama sekali → roster kosong (UI arahkan ke Asset Allocation)', () => {
    resetStorage();
    writeIamsarAssetAllocPersist('udara', { assets: [], csp: { lat: 0, lng: 0 }, exitPoint: { lat: 0, lng: 0 }, ao: 0 });
    writeIamsarAssetAllocPersist('laut', { assets: [], csp: { lat: 0, lng: 0 }, exitPoint: { lat: 0, lng: 0 }, ao: 0 });
    expect(readWs2SruSheets()).toEqual([]);
  });

  it('Konteks: Case/Search Plan berbeda tidak menampilkan kartu silang — draft per aset milik Asset Allocation aktif', () => {
    resetStorage();
    // Konteks awal: satu SRU laut. Setelah "ganti kasus", Asset Allocation diganti
    // (asset berbeda) → roster mengikuti konteks baru, kartu konteks lama tidak muncul.
    const oldCaseAsset = vessel({ id: 'vessel-old-case', name: 'KN SAR Lama' });
    writeIamsarAssetAllocPersist('laut', { assets: [oldCaseAsset], csp: { lat: 0, lng: 0 }, exitPoint: { lat: 0, lng: 0 }, ao: 0 });
    storage.setItem(ws2DraftStorageKey(oldCaseAsset.id), JSON.stringify({ note: 'OLD-CASE-CARD' }));
    expect(readWs2SruSheets().length).toBe(1);
    // Case baru: Asset Allocation kini memuat SRU lain.
    writeIamsarAssetAllocPersist('laut', { assets: [vessel({ id: 'vessel-new-case', name: 'KN SAR Baru' })], csp: { lat: 0, lng: 0 }, exitPoint: { lat: 0, lng: 0 }, ao: 0 });
    const sheets = readWs2SruSheets();
    expect(sheets.length).toBe(1);
    expect(sheets[0].asset.id).toBe('vessel-new-case');
    // Kartu konteks lama tetap di slot assignment lamanya (AUTO-L1 aset lama), tidak tampil.
    expect(storage.getItem(ws2AssignmentStorageKey('vessel-old-case', 'AUTO-L1'))).toBe(JSON.stringify({ note: 'OLD-CASE-CARD' }));
    // Kartu konteks baru tanpa draft lama → tidak ada migrasi (no-draft).
    expect(sheets[0].linkOutcome).toBe('no-draft');
  });
});

describe('Status kartu WS2 (Draft/Ready/Calculated/Linked/Needs Data/Outdated)', () => {
  const base = { resolutionStatus: 'fatigue-required', hasAssignment: false, hasStoredW: false, signatureChanged: false };

  it('Draft — SRU tersedia tanpa Assignment ID (Linked bukan syarat)', () => {
    expect(ws2CardStatus(base)).toBe('draft');
    expect(WS2_CARD_STATUS_LABELS.draft).toBe('Draft');
  });

  it('Ready — data sumber tersedia, menunggu keputusan planner (kartu tertaut)', () => {
    expect(ws2CardStatus({ ...base, hasAssignment: true })).toBe('ready');
    expect(ws2CardStatus({ ...base, resolutionStatus: 'classification-required', hasAssignment: true })).toBe('ready');
    expect(ws2CardStatus({ ...base, resolutionStatus: 'visibility-review-required', hasAssignment: true })).toBe('ready');
  });

  it('Calculated — W berhasil dihitung pada kartu draft; Linked — tertaut assignment', () => {
    expect(ws2CardStatus({ ...base, resolutionStatus: 'ready' })).toBe('calculated');
    expect(ws2CardStatus({ ...base, resolutionStatus: 'ready', hasAssignment: true })).toBe('linked');
  });

  it('Needs Data — data perhitungan belum tersedia dari sumber (apa pun linkage)', () => {
    for (const status of ['environment-required', 'land-route-required', 'search-object-required', 'search-object-unavailable', 'visibility-required', 'altitude-required', 'weather-required', 'search-speed-required']) {
      expect(ws2CardStatus({ ...base, resolutionStatus: status })).toBe('needs-data');
      expect(ws2CardStatus({ ...base, resolutionStatus: status, hasAssignment: true })).toBe('needs-data');
    }
  });

  it('Outdated — sumber berubah sejak kalkulasi terakhir dan hitung ulang belum mungkin', () => {
    expect(ws2CardStatus({ ...base, resolutionStatus: 'fatigue-required', hasStoredW: true, signatureChanged: true })).toBe('outdated');
    expect(ws2CardStatus({ ...base, resolutionStatus: 'search-object-required', hasStoredW: true, signatureChanged: true, hasAssignment: true })).toBe('outdated');
    // Resolution 'ready' → kartu menghitung ulang sendiri (signature diperbarui) → bukan Outdated.
    expect(ws2CardStatus({ ...base, resolutionStatus: 'ready', hasStoredW: true, signatureChanged: true })).toBe('calculated');
    expect(ws2CardStatus({ ...base, resolutionStatus: 'ready', hasStoredW: true, signatureChanged: true, hasAssignment: true })).toBe('linked');
    // Signature berubah tanpa W tersimpan → bukan Outdated.
    expect(ws2CardStatus({ ...base, signatureChanged: true })).toBe('draft');
  });
});

describe('Signature sumber WS2 (konteks Case/Search Plan ikut)', () => {
  const base = { platform: 'marine' as const, searchEnvironment: 'maritime', object: 'piw', altitudeFt: '', visibilityNm: '5', weather: 'calm', speedKts: '', caseRef: 'CASE-1|SPLAN-1' };

  it('stabil untuk input sama; berubah saat Case/Search Plan atau data sumber berubah', () => {
    const sig = ws2SourceSignature(base);
    expect(ws2SourceSignature({ ...base })).toBe(sig);
    for (const [label, variant] of [
      ['caseRef', { ...base, caseRef: 'CASE-2|SPLAN-1' }],
      ['searchPlan', { ...base, caseRef: 'CASE-1|SPLAN-9' }],
      ['object', { ...base, object: 'boat-7m' }],
      ['visibility', { ...base, visibilityNm: '10' }],
      ['weather', { ...base, weather: 'moderate' }],
      ['environment', { ...base, searchEnvironment: 'land' }],
      ['platform', { ...base, platform: 'helicopter' as const }],
      ['altitude', { ...base, altitudeFt: '1000' }],
      ['speed', { ...base, speedKts: '90' }],
    ] as Array<[string, typeof base]>) {
      if (ws2SourceSignature(variant) === sig) throw new Error(`signature tidak berubah untuk: ${label}`);
    }
  });

  it('assignmentSubAreaOf menormalkan penanda belum ditetapkan', () => {
    expect(assignmentSubAreaOf({ assignedSubArea: '  Sub 1 ' } as SruAssetInput)).toBe('Sub 1');
    expect(assignmentSubAreaOf({ assignedSubArea: '-' } as SruAssetInput)).toBe('');
    expect(assignmentSubAreaOf({ assignedSubArea: 'unassigned' } as SruAssetInput)).toBe('');
    expect(assignmentSubAreaOf({ assignedSubArea: undefined } as SruAssetInput)).toBe('');
    expect(assignmentSubAreaOf(null)).toBe('');
  });
});
