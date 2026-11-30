/**
 * INTERVAL ASW IAMSAR MULAI DI DISTRESS, BERAKHIR DI DATUM.
 *
 * Permintaan operator: "pada profil IAMSAR worksheet ASW penghitungan time
 * interval masih keliru, harusnya dimulai dari distress time dan diakhiri
 * datum time".
 *
 * Kontrak yang dikunci (autoEnrichIamsarAswIntervals — jalur sanitize hasil
 * ekstraksi AI, satu-satunya jalur yang dulu mengisi interval antar-observasi):
 *  1. Bila distress & datum tersedia → baris DIPOTONG per jendela observasi
 *     sinkoptik gaya AusSAR: baris PERTAMA mulai tepat di jam distress,
 *     baris TERAKHIR berakhir tepat di jam datum; Σ jam = durasi
 *     distress→datum PERSIS (contoh 1118.1430 Z → 1119.0200 Z = 11,5 jam).
 *  2. Angin diikat ulang per jam observasi jendela; teks asli dipertahankan
 *     ("070" tetap 3 digit — template K-19); baris tanpa angin → kosong.
 *  3. Baris sisa (melebihi jumlah jendela) dibersihkan — tidak ada interval
 *     lama nyangkut.
 *  4. Pilihan interval tersimpan ('asw.obsIntervalMode') dipakai memotong
 *     (6h vs 3h — perhitungan BERBEDA, banner panel ASW = yang dipakai).
 *  5. FALLBACK (perilaku lama terjaga): tanpa distress/datum (atau tak
 *     bisa diparse) → interval antar-observasi blok penuh 0000–0600 …
 *  6. Paritas panel: hasil potong bridge = hasil "Potong Jendela" panel
 *     (generateAswObservationTimes + normalisasi HHMM).
 */
import { describe, expect, test } from 'bun:test';
import { autoEnrichIamsarAswIntervals } from '../src/lib/sar/iamsarAiBridge';
import { buildAswWorksheetRows } from '../src/lib/sar/iamsarAswIntervals';
import { generateAswObservationTimes } from '../src/lib/sar/aswTime';
import { aswNormalizeClockText } from '../src/lib/sar/iamsarAswIntervals';

/** Deret contoh: obs 0000/0600/1200/1800 — distress 1430, datum 0200 esok. */
const AI_ROWS: Record<string, string> = {
  'asw.A.1-r1-time': '0000', 'asw.A.1-r1-dir': '090', 'asw.A.1-r1-spd': '10',
  'asw.A.1-r2-time': '0600', 'asw.A.1-r2-dir': '080', 'asw.A.1-r2-spd': '12',
  'asw.A.1-r3-time': '1200', 'asw.A.1-r3-dir': '070', 'asw.A.1-r3-spd': '14',
  'asw.A.1-r4-time': '1800', 'asw.A.1-r4-dir': '060', 'asw.A.1-r4-spd': '16',
  'asw.distressTime': '1118.1430 Z',
  'asw.datumTime': '1119.0200 Z',
};

describe('autoEnrichIamsarAswIntervals — potong distress→datum', () => {
  test('baris pertama mulai tepat di distress, terakhir berakhir tepat di datum', () => {
    const out = autoEnrichIamsarAswIntervals(AI_ROWS, {});
    // 1430 → 1500 (ujung jendela 09–15), 1500 → 2100, 2100 → 0200 (ujung datum).
    expect(out['asw.A.1-r1-time']).toBe('1200');
    expect(out['asw.A.1-r1-intFrom']).toBe('1430');
    expect(out['asw.A.1-r1-intTo']).toBe('1500');
    expect(out['asw.A.1-r2-intFrom']).toBe('1500');
    expect(out['asw.A.1-r2-intTo']).toBe('2100');
    expect(out['asw.A.1-r3-intFrom']).toBe('2100');
    expect(out['asw.A.1-r3-intTo']).toBe('0200');
    expect(out['asw.A.1-r3-time']).toBe('0000');
  });

  test('Σ jam (D) = durasi distress→datum persis (11,5 jam)', () => {
    const out = autoEnrichIamsarAswIntervals(AI_ROWS, {});
    const hours = [1, 2, 3].map((r) => parseFloat(out[`asw.A.1-r${r}-hours`] ?? ''));
    expect(hours).toEqual([0.5, 6, 5]);
    expect(hours.reduce((a, b) => a + b, 0)).toBe(11.5);
  });

  test('angin diikat ulang per jam observasi; teks asli ("070") dipertahankan', () => {
    const out = autoEnrichIamsarAswIntervals(AI_ROWS, {});
    expect(out['asw.A.1-r1-dir']).toBe('070'); // jendela obs 1200
    expect(out['asw.A.1-r1-spd']).toBe('14');
    expect(out['asw.A.1-r2-dir']).toBe('060'); // jendela obs 1800
    expect(out['asw.A.1-r3-dir']).toBe('090'); // jendela obs 0000
  });

  test('baris sisa dibersihkan — tidak ada interval lama nyangkut', () => {
    const out = autoEnrichIamsarAswIntervals(AI_ROWS, {});
    for (let r = 4; r <= 8; r += 1) {
      expect(out[`asw.A.1-r${r}-intFrom`]).toBe('');
      expect(out[`asw.A.1-r${r}-intTo`]).toBe('');
    }
  });

  test('interval lama salah (blok penuh) DITIMPA saat distress/datum ada', () => {
    // Simulasi store lama: interval antar-observasi yang keliru tersimpan.
    const existing: Record<string, string> = {
      ...AI_ROWS,
      'asw.A.1-r1-intFrom': '0000',
      'asw.A.1-r1-intTo': '0600',
    };
    const out = autoEnrichIamsarAswIntervals({}, existing);
    expect(out['asw.A.1-r1-intFrom']).toBe('1430');
    expect(out['asw.A.1-r1-intTo']).toBe('1500');
  });

  test('pilihan Per 3 Jam dipakai memotong (hasil berbeda dari Per 6 Jam)', () => {
    const out = autoEnrichIamsarAswIntervals(
      { ...AI_ROWS, 'asw.obsIntervalMode': '3h' },
      {},
    );
    // Jendela 3 jam berbatas setengah jam: 1430–1630 (obs 15) … 0130–0200.
    expect(out['asw.obsIntervalMode']).toBe('3h');
    expect(out['asw.A.1-r1-intFrom']).toBe('1430');
    expect(out['asw.A.1-r1-intTo']).toBe('1630');
    const hours: number[] = [];
    for (let r = 1; r <= 8 && out[`asw.A.1-r${r}-hours`]; r += 1) {
      hours.push(parseFloat(out[`asw.A.1-r${r}-hours`]));
    }
    expect(hours.reduce((a, b) => a + b, 0)).toBe(11.5);
    expect(hours[hours.length - 1]).toBe(0.5); // ujung terakhir tepat di datum
  });
});

describe('autoEnrichIamsarAswIntervals — fallback antar-observasi', () => {
  test('tanpa distress/datum → blok penuh 0000–0600 … (perilaku lama)', () => {
    const out = autoEnrichIamsarAswIntervals(
      {
        'asw.A.1-r1-time': '0000', 'asw.A.1-r1-dir': '090', 'asw.A.1-r1-spd': '10',
        'asw.A.1-r2-time': '0600', 'asw.A.1-r2-dir': '080', 'asw.A.1-r2-spd': '12',
        'asw.A.1-r3-time': '1200', 'asw.A.1-r3-dir': '070', 'asw.A.1-r3-spd': '14',
      },
      {},
    );
    expect(out['asw.A.1-r1-intFrom']).toBe('0000');
    expect(out['asw.A.1-r1-intTo']).toBe('0600');
    expect(out['asw.A.1-r2-intFrom']).toBe('0600');
    expect(out['asw.A.1-r2-intTo']).toBe('1200');
    expect(out['asw.A.1-r3-intFrom']).toBe('1200');
    expect(out['asw.A.1-r3-intTo']).toBe('1800');
  });

  test('distress/datum tak bisa diparse → fallback (jangan kosongkan baris)', () => {
    const out = autoEnrichIamsarAswIntervals(
      {
        ...AI_ROWS,
        'asw.distressTime': 'bukan waktu',
        'asw.datumTime': 'juga bukan',
      },
      {},
    );
    expect(out['asw.A.1-r1-intFrom']).toBe('0000');
    expect(out['asw.A.1-r1-intTo']).toBe('0600');
    // Angin asli tidak dihapus pada fallback.
    expect(out['asw.A.1-r4-dir']).toBe('060');
  });
});

describe('paritas panel ASW (Potong Jendela) = potongan bridge', () => {
  test('generator jendela = baris bridge, HHMM rapat', () => {
    const gen = generateAswObservationTimes('1118.1430 Z', '1119.0200 Z', '6h');
    const out = autoEnrichIamsarAswIntervals(AI_ROWS, {});
    expect(gen.length).toBe(3);
    gen.forEach((g, i) => {
      const r = i + 1;
      expect(out[`asw.A.1-r${r}-time`]).toBe(aswNormalizeClockText(g.timeObs));
      expect(out[`asw.A.1-r${r}-intFrom`]).toBe(aswNormalizeClockText(g.timeStart));
      expect(out[`asw.A.1-r${r}-intTo`]).toBe(aswNormalizeClockText(g.timeEnd));
    });
  });

  test('buildAswWorksheetRows menghormati modeOverride (3h)', () => {
    const surface = [
      { obsTime: '0000', windDirFrom: 90, windSpeedKts: 10 },
      { obsTime: '0600', windDirFrom: 80, windSpeedKts: 12 },
      { obsTime: '1200', windDirFrom: 70, windSpeedKts: 14 },
      { obsTime: '1800', windDirFrom: 60, windSpeedKts: 16 },
    ];
    const rows = buildAswWorksheetRows(surface, '1118.1430 Z', '1119.0200 Z', '3h');
    expect(rows).not.toBeNull();
    expect(rows![0]!.intFrom).toBe('1430');
    expect(rows![0]!.intTo).toBe('1630');
    expect(rows![rows.length - 1]!.intTo).toBe('0200');
    const total = rows!.reduce((a, b) => a + b.hours, 0);
    expect(total).toBe(11.5);
  });
});
