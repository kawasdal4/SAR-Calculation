/**
 * Kontrak iamsarWarningLink (permintaan operator: peringatan penggambaran
 * peta harus punya LINK yang bisa diklik untuk langsung mengisi worksheet
 * tujuan). Teks peringatan di sini = teks persis yang di-emit
 * buildIamsarMapOverlay / buildIamsarAreaShapes / splitIamsarSubAreas /
 * resolveIamsarMapDomainPlan — teks TIDAK boleh diubah (terkunci
 * tests/iamsarPlotPrompt.test.ts), mapper menyasar frasa pada teks itu.
 */
import { describe, expect, test } from 'bun:test';
import { iamsarWarningLink } from '../src/lib/sar/iamsarMapOverlay';

/** Tab tujuan yang sah (PANELS profil IAMSAR / IAMSAR_TAB_SHORT_LABEL). */
const VALID_TABS = new Set([
  'awa', 'aero', 'asw', 'ws1', 'ws2', 'escort', 'land', 'zta', 'wdd',
  'ea', 'ea-gen', 'sap', 'eval', 'mpm', 'search-pattern', 'basic-calc', 'ups',
]);

/** Form rantai yang sah (registry — target switcher IamsarFormChainTab). */
const VALID_FORMS = new Set([
  'iamsar-k13-datum', 'iamsar-twc', 'iamsar-wc', 'iamsar-lw',
  'iamsar-total-e', 'iamsar-zta', 'iamsar-wdd', 'iamsar-ea', 'iamsar-ea-gen',
  'iamsar-sap', 'iamsar-eval',
]);

function expectLink(text: string, expectedTab: string) {
  const link = iamsarWarningLink(text);
  expect(link).not.toBeNull();
  expect(link!.tab).toBe(expectedTab);
  expect(VALID_TABS.has(link!.tab)).toBe(true);
  if (link!.formId) expect(VALID_FORMS.has(link!.formId)).toBe(true);
  expect(link!.label.length).toBeGreaterThan(0);
  return link;
}

describe('iamsarWarningLink — semua peringatan overlay punya link', () => {
  test('LKP belum terisi → ws1 (form K-13)', () => {
    const link = expectLink(
      'LKP belum terisi (form Datum A.3 / ADW A.2) — base position tidak dapat digambar.',
      'ws1',
    );
    expect(link!.formId).toBe('iamsar-k13-datum');
  });

  test('Datum belum terhitung → ws1 + panel-calc', () => {
    const link = expectLink(
      'Datum belum terhitung — peta hanya menampilkan hasil yang sah. Lengkapi Datum worksheet (K-13): posisi A.3, drift interval B.2, arus TWC (K-22/WC K-26), leeway LW (K-28); input Total probable error (K-31) yang kosong memakai default panduan Tabel N-1/N-2/N-3 (GPS 0.1 NM, DR 15%, jarak DR 0).',
      'ws1',
    );
    expect(link!.formId).toBe('iamsar-k13-datum');
    expect(link!.panel).toBe('panel-calc');
  });

  test('E belum tersedia → form Total E rantai WS 1', () => {
    const link = expectLink(
      'E belum tersedia — lengkapi Total probable error of position worksheet (D.2) → Datum H.2.',
      'ws1',
    );
    expect(link!.formId).toBe('iamsar-total-e');
  });

  test('W corrected belum ada → zta', () => {
    const link = expectLink(
      'W corrected (Total available search effort baris 12) belum ada — So/S tidak dapat dihitung (Effort Allocation baris 9/10).',
      'zta',
    );
    expect(link!.formId).toBe('iamsar-zta');
  });

  test('ea.datumKind / pilih bentuk / konfirmasi bentuk / sub-area ditahan → ea + Keputusan', () => {
    for (const text of [
      'ea.datumKind belum dipilih — jenis distribusi datum wajib diputuskan sebelum geometri area digambar.',
      'Pilih bentuk (sarannya single rectangle) pada panel Keputusan — area final tidak digambar tanpa pilihan + konfirmasi.',
      'Pilihan bentuk belum dikonfirmasi perencana/SMC — area final ditahan (konfirmasi pada panel Keputusan).',
      'Sub-area ditahan — geometri adjusted area final belum sah (bentuk/konfirmasi/dimensi belum lengkap).',
    ]) {
      const link = expectLink(text, 'ea');
      expect(link!.formId).toBe('iamsar-ea');
      expect(link!.panel).toBe('panel-decisions');
    }
  });

  test('DD / koordinat datum kiri-kanan / koordinat datum belum ada → ws1', () => {
    expectLink('DD belum terhitung (Datum G.3) — pilihan bentuk leeway divergence tidak dapat dinilai.', 'ws1');
    expectLink('Koordinat datum kiri/kanan belum lengkap — squares tidak dapat digambar (tanpa angka asumsi).', 'ws1');
    expectLink('Koordinat datum belum ada — isi worksheet Datum (tanpa koordinat rekaan).', 'ws1');
  });

  test('R lingkaran konstruksi belum terisi → ea', () => {
    expectLink('R — baris 13 belum terisi — lingkaran konstruksi & dimensi area tidak digambar.', 'ea');
  });

  test('Orientasi area belum diisi → ea + Keputusan + storeKey ea.orientation', () => {
    const link = expectLink(
      'Orientasi area (ea.orientation) belum diisi — persegi tidak dapat diputar mengikuti arah gerak search object.',
      'ea',
    );
    expect(link!.panel).toBe('panel-decisions');
    expect(link!.storeKey).toBe('ea.orientation');
  });

  test('Extension satu ujung / endpoint base line → ea + Keputusan', () => {
    const link = expectLink(
      'Extension satu ujung dipilih tetapi ujungnya belum ditentukan (ea.extEnd: a/b) — geometri ditahan.',
      'ea',
    );
    expect(link!.storeKey).toBe('ea.extEnd');
    expectLink('Endpoint base line belum lengkap (ea.left/right Lat-Lng) — geometri line datum tidak digambar.', 'ea');
  });

  test('S nearest assignable / sisa lebar / fasilitas / dimensi adjusted → ea', () => {
    expectLink(
      'S nearest assignable untuk SRU 1 belum disahkan (EA baris 10) — sub-area final tidak digambar untuk fasilitas ini; So 12.5 NM tetap tersimpan sebagai optimal.',
      'ea',
    );
    expectLink(
      'Sisa lebar area 3.0 NM belum terbagi — kapasitas fasilitas (A = V×T×S) kurang; tambah fasilitas, perbesar endurance, atau sesuaikan S dalam batas navigasi (L-13).',
      'ea',
    );
    expectLink('Belum ada fasilitas pencarian (V/T/S) — isi pada panel Sub-area (tanpa nilai default).', 'ea');
    expectLink('Dimensi adjusted area belum sah (length/width engine L-8) — sub-area tidak dibagi.', 'ea');
  });

  test('map.domain belum diputuskan → ea + Keputusan + storeKey map.domain', () => {
    const link = expectLink(
      'map.domain belum diputuskan — urutan media belum mengikuti aturan LKP (laut/darat); geometri tetap digambar pada semua layer yang tersedia.',
      'ea',
    );
    expect(link!.panel).toBe('panel-decisions');
    expect(link!.storeKey).toBe('map.domain');
  });

  test('Teks di luar daftar → null (tanpa link rekaan)', () => {
    expect(iamsarWarningLink('peringatan tak dikenal xyz')).toBeNull();
    expect(iamsarWarningLink('')).toBeNull();
  });
});
