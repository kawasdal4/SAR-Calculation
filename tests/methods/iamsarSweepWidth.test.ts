/**
 * 6D — Uji digitisasi sweep width IAMSAR (Tabel N-4…N-9, App. N hal. N-5…N-8).
 * Nilai sampel dibaca langsung dari tabel PDF resmi (transkripsi tervalidasi
 * silang km↔NM oleh scripts/verify_sweepwidth_n.py). Rantai koreksi diuji
 * dengan contoh resmi §4.6.7: liferaft 6-person, vis 15 NM → Wu 6.2 (N-4),
 * fw 0.9 (N-7) → W = 6.2 × 0.9 = 5.6 NM.
 */
import { describe, expect, test } from 'bun:test';
import {
  computeCorrectedSweepWidthNm,
  lookupFsN8,
  lookupFwN7,
  lookupWuN4,
  lookupWuN5,
  lookupWuN6,
  lookupWuN9,
  selectAirVisibilityBandNm,
  selectMarineVisibilityBandNm,
} from '../../src/methods/iamsar/sweepWidthN';

describe('Table N-4 — merchant vessels (kolom visibilitas eksplisit)', () => {
  test('nilai sampel hal. N-5', () => {
    expect(lookupWuN4('piw', 15)).toBe(0.7);
    expect(lookupWuN4('liferaft-6', 15)).toBe(6.2);
    expect(lookupWuN4('liferaft-4', 3)).toBe(2.3);
    expect(lookupWuN4('boat-12m', 10)).toBe(7.6);
    expect(lookupWuN4('boat-24m', 20)).toBe(18.1);
    expect(lookupWuN4('boat-lt5m', 3)).toBe(1.1);
  });
});

describe('Table N-5 — helicopters (altitud × visibilitas)', () => {
  test('nilai sampel hal. N-5/N-6', () => {
    expect(lookupWuN5('liferaft-4', 500, 5)).toBe(1.6);
    expect(lookupWuN5('liferaft-25', 1000, 15)).toBe(5.1);
    expect(lookupWuN5('ship-gt91m', 1000, 20)).toBe(29.8);
    expect(lookupWuN5('power-boat-24m', 2000, 10)).toBe(10.9);
  });
  test('footnote PIW ×4 hanya pada 500 ft dengan PFD diketahui', () => {
    expect(lookupWuN5('piw', 500, 3, { piwPfdKnown: true })).toBeCloseTo(0.4, 10);
    expect(lookupWuN5('piw', 500, 3)).toBe(0.1);
    // ×4 tidak berlaku pada altitud lain (300/600 m).
    expect(lookupWuN5('piw', 2000, 20, { piwPfdKnown: true })).toBe(0.1);
  });
});

describe('Table N-6 — fixed-wing aircraft', () => {
  test('nilai sampel hal. N-6/N-7', () => {
    expect(lookupWuN6('liferaft-6', 1000, 5)).toBe(1.6);
    expect(lookupWuN6('power-boat-24m', 500, 20)).toBe(16.7);
    expect(lookupWuN6('ship-gt91m', 500, 5)).toBe(5.8);
    expect(lookupWuN6('ship-gt91m', 500, 10)).toBe(13.2);
    expect(lookupWuN6('sail-boat-25m', 2000, 15)).toBe(13.9);
  });
});

describe('Table N-7 — weather correction factors', () => {
  test('fw per band cuaca & kelompok objek', () => {
    expect(lookupFwN7('calm', 'piw-raft-small-boat')).toBe(1.0);
    expect(lookupFwN7('moderate', 'piw-raft-small-boat')).toBe(0.5);
    expect(lookupFwN7('severe', 'piw-raft-small-boat')).toBe(0.25);
    expect(lookupFwN7('calm', 'other')).toBe(1.0);
    expect(lookupFwN7('moderate', 'other')).toBe(0.9);
    expect(lookupFwN7('severe', 'other')).toBe(0.9);
  });
});

describe('Table N-8 — speed correction factors', () => {
  test('fs fixed-wing & helicopter per band kecepatan', () => {
    expect(lookupFsN8('fixed-wing', 'piw', 150)).toBe(1.2);
    expect(lookupFsN8('fixed-wing', 'piw', 210)).toBe(0.9);
    expect(lookupFsN8('fixed-wing', 'ship-gt27m', 150)).toBe(1.0);
    expect(lookupFsN8('helicopter', 'piw', 60)).toBe(1.5);
    expect(lookupFsN8('helicopter', 'piw', 140)).toBe(0.7);
    expect(lookupFsN8('helicopter', 'raft-6-25', 90)).toBe(1.0);
    expect(lookupFsN8('helicopter', 'sail-boat-25m', 120)).toBe(1.0);
  });
  test('band di luar tabel ditolak (tanpa interpolasi)', () => {
    expect(() => lookupFsN8('fixed-wing', 'piw', 120 as never)).toThrow();
    expect(() => lookupFsN8('helicopter', 'piw', 210 as never)).toThrow();
  });
});

describe('Table N-9 — visual land search', () => {
  test('nilai sampel & sel "—" (tanpa mengarang nilai)', () => {
    expect(lookupWuN9('person', 500, 10)).toBe(0.5);
    expect(lookupWuN9('person', 1000, 3)).toBe(0.4);
    expect(lookupWuN9('person', 1500, 5)).toBeNull(); // "—" di manual
    expect(lookupWuN9('vehicle', 2000, 10)).toBe(2.0);
    expect(lookupWuN9('aircraft-lt5700kg', 1000, 15)).toBe(1.6);
    // Pembulatan milik manual (5.2 km → 2.9 NM dicetak; 2.81 hitung).
    expect(lookupWuN9('aircraft-gt5700kg', 2000, 5)).toBe(2.9);
  });
});

describe('Konvensi pemilihan band visibilitas (aplikasi, bukan kutipan manual)', () => {
  test('band nominal terbesar ≤ visibilitas aktual', () => {
    expect(selectMarineVisibilityBandNm(12)).toBe(10);
    expect(selectMarineVisibilityBandNm(15)).toBe(15);
    expect(selectMarineVisibilityBandNm(25)).toBe(20);
    expect(selectAirVisibilityBandNm(2)).toBe(1);
    expect(selectAirVisibilityBandNm(17)).toBe(15);
    expect(selectAirVisibilityBandNm(25)).toBe(20); // kolom ">20 NM"
  });
});

describe('Rantai koreksi §4.6.7 — contoh resmi manual', () => {
  test('Wu 6.2 (N-4) × fw 0.9 (N-7) = 5.58 ≈ 5.6 NM', () => {
    const wu = lookupWuN4('liferaft-6', 15); // 6-person liferaft, vis 15 NM
    expect(wu).toBe(6.2);
    const fw = lookupFwN7('moderate', 'other'); // winds 15–25 kts
    expect(computeCorrectedSweepWidthNm(wu, fw)).toBeCloseTo(5.58, 10);
    // Dengan fs (fasilitas udara): W = Wu × fw × fs.
    expect(computeCorrectedSweepWidthNm(wu, fw, 0.9)).toBeCloseTo(5.022, 10);
  });
});
