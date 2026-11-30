/**
 * AI ASISTEN LEBIH PINTAR — ekstraksi identitas kasus & alokasi aset dari soal
 * kasus nyata (soal "Pusat Final Test XL 2026" — pesawat callsign PK-TAL
 * kerusakan mesin, 3 SRU pencari di tabel data).
 *
 * Bug yang dikunci di sini (keluhan operator):
 * 1. Case title salah ekstraksi — AI Asisten memasukkan ALUT PENCARI dari
 *    tabel SRU ("SRU Kapal", "KN SAR Drupada") sebagai judul kasus. Judul yang
 *    benar: "PK-TAL Rusak Mesin" (subjek = pesawat korban dari narasi).
 * 2. Worksheet Alokasi Aset tetap kosong setelah data diterapkan — lembar
 *    alokasi 100% bergantung pada kemauan model memanggil
 *    set_iamsar_asset_allocation_case per SRU; sintesis deterministik kini
 *    menyiapkan panggilan untuk SETIAP SRU dari tabel soal.
 */
import { describe, expect, test } from 'bun:test';
import {
  deriveIamsarCaseTitle,
  deriveIamsarSearchObject,
  iamsarAssetAllocCallsFromFacts,
  iamsarNarrativeSection,
  iamsarSruNamesFromText,
  injectIamsarIdentityIntoCalls,
  isPlausibleIamsarCaseTitle,
} from '../src/lib/ai/iamsarCasePlan';
import { extractCaseFacts } from '../src/lib/ai/caseTextEnrich';

/** Soal PK-TAL — tabel SRU layout kolom-menurun persis seperti ekstraksi PDF
 *  (baris fisik = satu sel; header "SRU" berdiri sendiri; label baris pecah). */
const PK_TAL_SOAL = `Pada tanggal 18 November 2026 pukul 14.10 WIB Kantor SAR Banten menerima
informasi dari Jakarta Air Traffic Service (JATSC), bahwa pada pukul 13.50 WIB JATSC
menerima panggilan "MAYDAY" dari pesawat dengan callsign PK-TAL setelah cek point
ENSIB di ketinggian FL200 dengan heading 103(M). Dilaporkan bahwa PK-TAL
mengalami kerusakan mesin dan diindikasikan akan ditching. Berdasarkan data flight
plan, perlengkapan keselamatan yang tersedia di PK-TAL adalah 1 buah life raft kapasitas
6 orang dan POB PK-TAL sebanyak 5 orang.
Buatlah Rencana Operasi SAR Kecelakaan Pesawat PK – TAL yang meliputi :
1. Data Pesawat PK – TAL
Type : Cessna 208 Caravan
Bendera : Indonesia
2. Data perhitungan Aeronautical Drift :
Koordinat Lost Contact : 06° 52′ 46″ S – 105° 15′ 41″ E
Glide Speed : 121 Knots
Glide Ratio : 6:1
3. Data arus, angin, dan asset SRU :
Arus laut di lokasi : 250⁰ / 0,3 knots
SRU
Helikopter
Helikopter
Rescue Boat
Eurocopter AS-365 N3+
(Turbin)
Bell 505 Jet Ranger X
(Turbin)
Kapal 40 m
6° 50,5’ S – 105° 29,5’ E
6° 50,5’ S – 105° 29,5’ E
6° 50,75' S - 105° 16' E
2 jam 45 menit
2 jam 30 menit
50 Jam
Call-Sign
HR-3604
PK-ELS
KN SAR Drupada
TAS / Speed Max
150 kts
120 kts
20 kts
TAS / Speed di
area pencarian
90 kts
90 kts
15 kts
Visibility
10 km
10 km
20 km
055⁰ / 20 kts
055⁰ / 20 kts
055⁰ / 20 kts
Kondisi Observer
fresh
fresh
fresh
TAF
Inter
Inter
Radio Frequencies
123.1
123.1
Ch.16 and 123.1
Captain
Joko
Agus
Budi
870529828
870525252
870490183
GPS
GPS
GPS`;

describe('AI asisten lebih pintar — identitas kasus dari soal PK-TAL', () => {
  test('narrativeSection: pemotongan tabel SRU (jenis alut di baris setelah "SRU")', () => {
    const narrative = iamsarNarrativeSection(PK_TAL_SOAL);
    expect(narrative).toContain('kerusakan mesin');
    expect(narrative).toContain('PK-TAL');
    // Tabel SRU (HR-3604, KN SAR Drupada) TIDAK termasuk narasi.
    expect(narrative).not.toContain('HR-3604');
    expect(narrative).not.toContain('KN SAR Drupada');
  });

  test('case title = subjek korban + jenis kejadian: "PK-TAL Rusak Mesin"', () => {
    expect(deriveIamsarCaseTitle(PK_TAL_SOAL, 'aircraft')).toBe('PK-TAL Rusak Mesin');
    expect(deriveIamsarCaseTitle(PK_TAL_SOAL)).toBe('PK-TAL Rusak Mesin');
  });

  test('tipe pesawat SRU di tabel TIDAK mencemari search object (Bell 505 bukan korban)', () => {
    const label = deriveIamsarSearchObject(PK_TAL_SOAL, 'aircraft');
    expect(label).toContain('Life raft');
    expect(label).toContain('6 orang');
    expect(label).toContain('PK-TAL');
    expect(label).not.toContain('Bell');
    expect(label).not.toContain('BELL505');
  });

  test('guard anti-sampah: judul yang menyebut alut pencari ditolak', () => {
    expect(isPlausibleIamsarCaseTitle('SRU Kapal')).toBe(false);
    expect(isPlausibleIamsarCaseTitle('SRU')).toBe(false);
    expect(isPlausibleIamsarCaseTitle('Kapal')).toBe(false);
    expect(isPlausibleIamsarCaseTitle('KN SAR Drupada', ['KN SAR Drupada'])).toBe(false);
    expect(isPlausibleIamsarCaseTitle('PK-TAL Rusak Mesin', ['HR-3604', 'PK-ELS', 'KN SAR Drupada'])).toBe(true);
  });

  test('iamsarSruNamesFromText: nama alut pencari dibersihkan dari ekor label tabel', () => {
    const names = iamsarSruNamesFromText(PK_TAL_SOAL);
    expect(names).toContain('KN SAR Drupada');
    expect(names.some((name) => name.includes('TAS'))).toBe(false);
  });

  test('injectIamsarIdentityIntoCalls: nilai model sampah ("SRU Kapal") diganti usulan deterministik', () => {
    const calls: { name: string; arguments?: unknown }[] = [
      {
        name: 'set_iamsar_fields',
        arguments: { formId: 'iamsar-awa', values: { 'id.caseTitle': 'SRU Kapal', 'awa.A.1-r1-alt': 'Surface' } },
      },
    ];
    const result = injectIamsarIdentityIntoCalls(
      calls,
      { caseTitle: 'PK-TAL Rusak Mesin', searchObject: 'Life raft 6 orang — PK-TAL' },
      ['HR-3604', 'PK-ELS', 'KN SAR Drupada'],
    );
    const values = (calls[0]!.arguments as { values: Record<string, string> }).values;
    expect(values['id.caseTitle']).toBe('PK-TAL Rusak Mesin');
    expect(result.replacedJunk).toContain('id.caseTitle');
    // Isian form lain pada panggilan yang sama tidak tersentuh.
    expect(values['awa.A.1-r1-alt']).toBe('Surface');
  });

  test('injectIamsarIdentityIntoCalls: nilai model yang SAH tetap menang', () => {
    const calls: { name: string; arguments?: unknown }[] = [
      {
        name: 'set_iamsar_fields',
        arguments: { formId: 'iamsar-awa', values: { 'id.caseTitle': 'PK-TAL Rusak Mesin FL200' } },
      },
    ];
    const result = injectIamsarIdentityIntoCalls(
      calls,
      { caseTitle: 'PK-TAL Rusak Mesin' },
      ['HR-3604'],
    );
    const values = (calls[0]!.arguments as { values: Record<string, string> }).values;
    expect(values['id.caseTitle']).toBe('PK-TAL Rusak Mesin FL200');
    expect(result.injectedCaseTitle).toBe(false);
    expect(result.replacedJunk.length).toBe(0);
  });
});

describe('AI asisten lebih pintar — sintesis alokasi aset dari tabel SRU soal', () => {
  test('extractCaseFacts: tabel SRU kolom-menurun terparse (3 SRU lengkap)', () => {
    const facts = extractCaseFacts(PK_TAL_SOAL);
    const sru = facts.sruCandidates?.value ?? [];
    expect(sru.length).toBe(3);
    expect(sru[0]).toMatchObject({ callsign: 'HR-3604', kind: 'helicopter' });
    expect(sru[0]).toMatchObject({ enduranceHours: 2, enduranceMinutes: 45 });
    expect(sru[1]).toMatchObject({ callsign: 'PK-ELS', kind: 'helicopter', tasMaxKts: 120, tasSearchKts: 90, visibilityKm: 10 });
    expect(sru[2]).toMatchObject({ callsign: 'KN SAR Drupada', kind: 'vessel' });
    expect(sru[2]).toMatchObject({ enduranceHours: 50 });
    // Koordinat lokasi aset soal dipakai apa adanya (S negatif).
    const coord = sru[2]!['coord'] as { lat: number; lng: number };
    expect(coord.lat).toBeCloseTo(-6.8458, 3);
    expect(coord.lng).toBeCloseTo(105.2667, 3);
  });

  test('iamsarAssetAllocCallsFromFacts: 3 panggilan (1 alut = 1 lembar, 2 udara + 1 laut)', () => {
    const facts = extractCaseFacts(PK_TAL_SOAL);
    const calls = iamsarAssetAllocCallsFromFacts(facts.sruCandidates?.value, []);
    expect(calls.length).toBe(3);
    const byName = new Map(calls.map((call) => [call.sruName, call.payload]));
    const hr = byName.get('HR-3604');
    expect(hr).toMatchObject({ sruType: 'helicopter', transitSpeedKts: 150, searchSpeedKts: 90, enduranceHours: 2.75 });
    expect(hr?.homeBaseLat).toBeCloseTo(-6.8417, 3);
    expect(hr?.homeBaseName).toBe('Lokasi aset HR-3604');
    expect(byName.get('PK-ELS')).toMatchObject({ sruType: 'helicopter', enduranceHours: 2.5 });
    expect(byName.get('KN SAR Drupada')).toMatchObject({ sruType: 'rescue-vessel', transitSpeedKts: 20, enduranceHours: 50 });
    // PIC lembar = captain di soal.
    expect(hr?.pic).toBe('Joko');
  });

  test('iamsarAssetAllocCallsFromFacts: SRU yang SUDAH dipanggil model tidak diusulkan ulang (model menang)', () => {
    const facts = extractCaseFacts(PK_TAL_SOAL);
    const calls = iamsarAssetAllocCallsFromFacts(facts.sruCandidates?.value, ['KN SAR Drupada']);
    expect(calls.length).toBe(2);
    expect(calls.some((call) => call.sruName === 'KN SAR Drupada')).toBe(false);
  });

  test('iamsarAssetAllocCallsFromFacts: dedupe antar identitas (callsign vs model alut)', () => {
    const facts = extractCaseFacts(PK_TAL_SOAL);
    const calls = iamsarAssetAllocCallsFromFacts(facts.sruCandidates?.value, ['Eurocopter AS-365 N3+ (Turbin)']);
    expect(calls.some((call) => call.sruName === 'HR-3604')).toBe(false);
    expect(calls.some((call) => call.sruName === 'PK-ELS')).toBe(true);
  });

  test('iamsarAssetAllocCallsFromFacts: tanpa tabel SRU → kosong (tanpa rekaan)', () => {
    expect(iamsarAssetAllocCallsFromFacts(undefined, [])).toEqual([]);
    expect(iamsarAssetAllocCallsFromFacts([], [])).toEqual([]);
  });

  test('iamsarAssetAllocCallsFromFacts: TAF + jenis mesin tabel SRU ikut ke lembar EST (laporan operator "TAF ada di soal tapi tidak muncul")', () => {
    const facts = extractCaseFacts(PK_TAL_SOAL);
    const calls = iamsarAssetAllocCallsFromFacts(facts.sruCandidates?.value, []);
    const byName = new Map(calls.map((call) => [call.sruName, call.payload]));
    // "TAF Inter" pada tabel SRU → tafCondition 'inter' (komponen TSF 30 menit).
    expect(byName.get('HR-3604')?.tafCondition).toBe('inter');
    expect(byName.get('PK-ELS')?.tafCondition).toBe('inter');
    // Alut laut tanpa TAF — tidak dikarang.
    expect(byName.get('KN SAR Drupada')?.tafCondition).toBeUndefined();
  });

  test('iamsarAssetAllocCallsFromFacts: fixed-wing "(Turbin)" pada model → airEngineType turbine', () => {
    const calls = iamsarAssetAllocCallsFromFacts([
      { callsign: 'PK-ELS', kind: 'fixed-wing', model: 'Cessna 208 Caravan (Turbin)', coord: { lat: -6.84, lng: 105.49 }, tasMaxKts: 120, tasSearchKts: 90 },
    ], []);
    expect(calls[0]?.payload.airEngineType).toBe('turbine');
    expect(calls[0]?.payload.tafCondition).toBeUndefined();
  });
});
