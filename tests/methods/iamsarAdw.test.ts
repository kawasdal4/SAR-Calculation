/**
 * 6F — Validasi penuh ADW (Aeronautical Drift Worksheet) B.1–B.13 terhadap
 * instruksi resmi IAMSAR Vol II 2022, Appendix K "Aeronautical drift
 * worksheet instructions" (hal. K-8–K-9; diekstrak dari PDF resmi):
 *   B.3  Altitude loss = B.1 − B.2
 *   B.4  Glide ratio (aircraft: flight manual; parachute: Table N-13)
 *   B.5  Glide true air speed
 *   B.6  Rate of descent = (B.5 × 101) / B.4 untuk aircraft; parachute =
 *        nilai Table N-13 (101 = faktor konversi knots → feet per minute)
 *   B.7  Time of descent = B.3 / B.6
 *   B.8  Glide distance = B.5 × B.7 / 60 (NM)
 *   B.9  Descent heading (konversi ke True: Variation East +, West −)
 *   B.10 Average wind aloft (dari worksheet AWA)
 *   B.11 Downwind displacement: arah = B.10 + 180°; jarak = B.7 × kecepatan / 60
 *   B.12 Vector sum (B.9/B.8) ⊕ (B.11) bila haluan diketahui
 *   B.13 Date/time at end of glide = A.1 + B.7 (pembulatan UI setengah-ke-atas)
 *   B.14 Posisi akhir = plot geodesik (A.2) ⊕ (B.12); haluan tak diketahui →
 *        B.8 masuk worksheet Total probable error of position (A.5)
 *
 * Engine: src/lib/sar/aeroDriftCalculations.ts (shim dipertahankan untuk 64
 * peng-impor; bagian generik geo.ts). Tabel parasut: tableN13.mjs (N-13
 * terverifikasi terhadap hal. N-20 PDF 2022 — uji tableN13.test.mjs).
 */
import { describe, expect, test } from 'bun:test';
import {
  calculateAeroDrift,
  convertHeadingToTrue,
  normalizeHeading,
  type AeroDriftInput,
} from '../../src/lib/sar/aeroDriftCalculations';
import { N13_PARACHUTES } from '../../src/lib/sar/tableN13.mjs';
import { formatUtcEnd } from '../../src/components/sar/AeronauticalDriftWorksheet';
import { project } from '../../src/lib/sar/sarCalculations';

const INCIDENT = { lat: 3.55, lng: 127.35 }; // contoh: LKP laut utara Halmahera (LatLng: lat/lng)

function aircraftCase(overrides: Partial<AeroDriftInput> = {}): AeroDriftInput {
  return {
    caseTitle: 'Uji 6F',
    caseNumber: 'T-6F',
    date: '2026-11-21',
    plannerName: 'tester',
    searchObject: 'aircraft',
    incidentPos: INCIDENT,
    incidentTime: '231140Z',
    useAircraftGlide: true,
    aircraftAltMaxFt: 12000,
    aircraftAltMinFt: 2000,
    aircraftGlideRatio: 9,
    aircraftTASgKts: 110,
    aircraftDescentHeadingDeg: 120,
    aircraftHeadingReference: 'magnetic',
    useParachute: false,
    parachuteType: 'round-zero-glide',
    parachuteAltMaxFt: 0,
    parachuteTerrainAltFt: 0,
    parachuteRateOfDescentFtMin: 0,
    parachuteHeadingReference: 'true',
    magneticVariationDeg: 7,
    magneticVariationDirection: 'E',
    aircraftDeviationDeg: 0,
    aircraftDeviationDirection: 'E',
    parachuteDeviationDeg: 0,
    parachuteDeviationDirection: 'E',
    awaIsValid: true,
    awaGlideDirFrom: 270,
    awaGlideSpeedKts: 40,
    fixErrorXNm: 5,
    safetyFactorFs: 1.1,
    ...overrides,
  };
}

describe('B.1–B.3 — altitude & altitude loss', () => {
  test('B.3 = B.1 − B.2', () => {
    const r = calculateAeroDrift(aircraftCase());
    expect(r.aircraftAltLossFt).toBe(12000 - 2000);
  });

  test('gerbang B.1: Altmax belum diisi → error, tanpa nilai default', () => {
    const r = calculateAeroDrift(aircraftCase({ aircraftAltMaxFt: 0 }));
    expect(r.validationErrors.join(' ')).toContain('B.1');
    expect(r.positionValid).toBe(false);
  });

  test('gerbang B.1–B.3: Altmax < Altmin ditolak', () => {
    const r = calculateAeroDrift(aircraftCase({ aircraftAltMaxFt: 1500, aircraftAltMinFt: 2000 }));
    expect(r.validationErrors.join(' ')).toContain('Altmax');
  });
});

describe('B.4–B.6 — glide ratio, glide TAS, rate of descent', () => {
  test('B.6 aircraft = (TASg × 101) / gr — instruksi App. K', () => {
    const r = calculateAeroDrift(aircraftCase());
    const expected = (110 * 101) / 9;
    expect(r.aircraftRateOfDescentFtMin).toBeCloseTo(expected, 10);
  });

  test('konversi 101 = knots → feet per minute (identitas: TASg×101 ft/min)', () => {
    // 1 kt = 101.27 ft/min (6076.1 ft / 60 min) — manual memakai faktor 101.
    const r = calculateAeroDrift(aircraftCase());
    expect(r.aircraftRateOfDescentFtMin).toBeCloseTo(110 * 101 / 9, 6);
  });

  test('B.4/B.5 aircraft wajib > 0 (sumber Flight Manual, tanpa default)', () => {
    const r1 = calculateAeroDrift(aircraftCase({ aircraftGlideRatio: 0 }));
    expect(r1.validationErrors.join(' ')).toContain('B.4');
    const r2 = calculateAeroDrift(aircraftCase({ aircraftTASgKts: 0 }));
    expect(r2.validationErrors.join(' ')).toContain('B.5');
  });

  test('B.6 parachute = ROD Table N-13 (tanpa interpolasi), bukan (TASg×101)/gr', () => {
    const c9 = N13_PARACHUTES.find((p) => p.id === 'c9-escape')!;
    expect(c9.rodSeaLevelFtMin).toBe(1176); // tercetak hal. N-20
    const r = calculateAeroDrift(aircraftCase({
      useAircraftGlide: false,
      useParachute: true,
      parachuteType: 'round-zero-glide',
      parachuteAltMaxFt: 10000,
      parachuteTerrainAltFt: 0,
      parachuteRateOfDescentFtMin: c9.rodSeaLevelFtMin,
    }));
    expect(r.parachuteRateOfDescentFtMin).toBe(1176);
    expect(r.parachuteTimeOfDescentMin).toBeCloseTo(10000 / 1176, 10);
  });

  test('B.6 parasut: ROD tidak boleh diasumsikan (0 → error)', () => {
    const r = calculateAeroDrift(aircraftCase({
      useAircraftGlide: false,
      useParachute: true,
      parachuteAltMaxFt: 8000,
      parachuteRateOfDescentFtMin: 0,
    }));
    expect(r.validationErrors.join(' ')).toContain('B.6');
  });
});

describe('B.7–B.8 — time of descent & glide distance', () => {
  test('B.7 = B.3 / B.6 (menit desimal)', () => {
    const r = calculateAeroDrift(aircraftCase());
    const rod = (110 * 101) / 9;
    expect(r.aircraftTimeOfDescentMin).toBeCloseTo(10000 / rod, 10);
  });

  test('B.8 = TASg × B.7 / 60 (NM)', () => {
    const r = calculateAeroDrift(aircraftCase());
    const td = 10000 / ((110 * 101) / 9);
    const expected = (110 * td) / 60;
    expect(r.aircraftGlideDistanceNm).toBeCloseTo(expected, 10);
    expect(r.aircraftGlideVector.mag).toBeCloseTo(expected, 10);
  });
});

describe('B.9 — descent heading ke True (Variation East +, West −)', () => {
  test('magnetic → true: East ditambahkan', () => {
    expect(convertHeadingToTrue(120, 'magnetic', 7, 'E')).toBe(127);
    expect(convertHeadingToTrue(120, 'magnetic', 7, 'W')).toBe(113);
  });

  test('compass → true: Deviation dulu, lalu Variation (East +)', () => {
    expect(convertHeadingToTrue(118, 'compass', 7, 'E', 2, 'E')).toBe(127);
    expect(convertHeadingToTrue(118, 'compass', 7, 'W', 2, 'W')).toBe(109);
  });

  test('true → tanpa konversi; normalisasi 0–360', () => {
    expect(convertHeadingToTrue(370, 'true')).toBe(10);
    expect(normalizeHeading(-15)).toBe(345);
  });

  test('B.9 haluan tak diketahui → null + pesan (B.8 masuk A.5, bukan karangan)', () => {
    const r = calculateAeroDrift(aircraftCase({ aircraftDescentHeadingDeg: undefined }));
    expect(r.aircraftDescentHeadingTrueDeg).toBeNull();
    expect(r.validationErrors.join(' ')).toContain('B.9');
  });

  test('engine memakai B.9 hasil konversi untuk vektor glide', () => {
    const r = calculateAeroDrift(aircraftCase());
    expect(r.aircraftGlideVector.dir).toBe(127);
    expect(r.aircraftDescentHeadingTrueDeg).toBe(127);
  });
});

describe('B.10–B.11 — average wind aloft & downwind displacement', () => {
  test('B.11 arah = AWA dari + 180° (turun-angin)', () => {
    const r = calculateAeroDrift(aircraftCase());
    expect(r.aircraftWindDisplacementDir).toBe(normalizeHeading(270 + 180)); // = 90
  });

  test('B.11 jarak = B.7 × kecepatan angin / 60 (NM)', () => {
    const r = calculateAeroDrift(aircraftCase());
    const td = 10000 / ((110 * 101) / 9);
    expect(r.aircraftWindDisplacementNm).toBeCloseTo((td * 40) / 60, 10);
  });

  test('AWA tidak valid → terkendali (tanpa tebak angin)', () => {
    const r = calculateAeroDrift(aircraftCase({ awaIsValid: false }));
    expect(r.validationErrors.join(' ')).toContain('AWA');
    expect(r.positionValid).toBe(false);
  });
});

describe('B.12 — vector sum glide ⊕ downwind (head-to-tail, geodesik)', () => {
  test('resultan glide+wind = penjumlahan vektor (bukan aritmetika jarak)', () => {
    const r = calculateAeroDrift(aircraftCase());
    const td = 10000 / ((110 * 101) / 9);
    // vektor glide: 127°T, TASg×td/60; vektor wind: 090°T, td×40/60
    const glide = { mag: (110 * td) / 60, dir: 127 };
    const wind = { mag: (td * 40) / 60, dir: 90 };
    const x = glide.mag * Math.sin((glide.dir * Math.PI) / 180) +
      wind.mag * Math.sin((wind.dir * Math.PI) / 180);
    const y = glide.mag * Math.cos((glide.dir * Math.PI) / 180) +
      wind.mag * Math.cos((wind.dir * Math.PI) / 180);
    const expectedMag = Math.sqrt(x * x + y * y);
    expect(r.aircraftGlideDisplacementVector.mag).toBeCloseTo(expectedMag, 6);
    expect(r.aircraftGlideDisplacementVector.dir).toBeCloseTo(
      normalizeHeading((Math.atan2(x, y) * 180) / Math.PI), 6);
  });

  test('posisi akhir glide (B.14) = project geodesik dari A.2 ⊕ B.12', () => {
    const r = calculateAeroDrift(aircraftCase());
    const expected = project(INCIDENT, r.aircraftGlideDisplacementVector.dir,
      r.aircraftGlideDisplacementVector.mag);
    expect(r.aircraftEndGlidePos.lat).toBeCloseTo(expected.lat, 12);
    expect(r.aircraftEndGlidePos.lng).toBeCloseTo(expected.lng, 12);
  });

  test('parasut zero-glide: B.12 = downwind displacement saja (part C)', () => {
    const r = calculateAeroDrift(aircraftCase({
      useAircraftGlide: false,
      useParachute: true,
      parachuteType: 'round-zero-glide',
      parachuteAltMaxFt: 10000,
      parachuteTerrainAltFt: 0,
      parachuteRateOfDescentFtMin: 1176,
    }));
    expect(r.parachuteGlideDistanceNm).toBe(0);
    expect(r.parachuteDisplacementVector.mag).toBeCloseTo(r.parachuteWindDisplacementNm, 10);
    expect(r.parachuteDisplacementVector.dir).toBe(90); // AWA 270 + 180
  });
});

describe('B.13 — date/time at end of glide (A.1 + B.7 dibulatkan ke menit)', () => {
  test('A.1 + B.7 (pembulatan setengah-ke-atas: 8.129 → 8; 8.5 → 9)', () => {
    // B.7 = B.3 / B.6 = 10000 / (110×101/9) ≈ 8.1008 menit desimal
    const td = 10000 / ((110 * 101) / 9);
    expect(td).toBeGreaterThan(8.0);
    expect(td).toBeLessThan(8.2);
    expect(Math.round(td)).toBe(8);
    expect(Math.round(8.129)).toBe(8);
    expect(Math.round(8.5)).toBe(9);
    // 1140Z + 8 menit → 1148Z (format Basarnas MMDD.HHMM Z, DD MMM YYYY)
    expect(formatUtcEnd('2026-02-23', '0223.1140 Z', 8)).toBe('0223.1148 Z, 23 Feb 2026');
  });

  test('melewati 2400 → tanggal berikutnya, suffix Z dipertahankan', () => {
    const crossed = formatUtcEnd('2026-02-23', '0223.2355 Z', 10);
    expect(crossed).toBe('0224.0005 Z, 24 Feb 2026');
    expect(crossed!.endsWith('Feb 2026')).toBe(true);
    expect(crossed!.startsWith('0224.')).toBe(true);
  });
});

describe('Rantai penuh B.1–B.13 + B.14 — kasus gabungan pesawat & parasut', () => {
  test('posisi valid & resultan = glide ⊕ wind(pesawat) ⊕ glide(parasut) ⊕ wind(parasut)', () => {
    const r = calculateAeroDrift(aircraftCase({
      useParachute: true,
      parachuteType: 'steerable',
      parachuteAltMaxFt: 9000,
      parachuteTerrainAltFt: 500,
      parachuteGlideRatio: 1.2,
      parachuteTASgKts: 25,
      parachuteRateOfDescentFtMin: 900,
      parachuteDescentHeadingDeg: 100,
      parachuteHeadingReference: 'magnetic',
    }));
    expect(r.positionValid).toBe(true);
    // B.3 parasut
    expect(r.parachuteAltLossFt).toBe(8500);
    // B.7 parasut
    expect(r.parachuteTimeOfDescentMin).toBeCloseTo(8500 / 900, 10);
    // B.8 parasut
    expect(r.parachuteGlideDistanceNm).toBeCloseTo((25 * 8500 / 900) / 60, 10);
    // B.9 parasut
    expect(r.parachuteDescentHeadingTrueDeg).toBe(107);
    // B.11 parasut
    expect(r.parachuteWindDisplacementNm).toBeCloseTo(((8500 / 900) * 40) / 60, 10);
    // resultan total ≠ penjumlahan jarak aritmetika
    const parts = [
      r.aircraftGlideVector, r.aircraftWindVector,
      r.parachuteGlideVector, r.parachuteWindVector,
    ];
    const sumDist = parts.reduce((s, v) => s + v.mag, 0);
    expect(r.totalDisplacementNm).toBeLessThan(sumDist);
    expect(r.totalDisplacementNm).toBeGreaterThan(0);
  });

  test('segmen tidak aktif tidak ikut resultan', () => {
    const r = calculateAeroDrift(aircraftCase({ useParachute: false }));
    expect(r.parachuteActive).toBe(false);
    expect(r.totalDisplacementNm).toBeCloseTo(r.aircraftGlideDisplacementVector.mag, 10);
  });

  test('koreksi kebalikan: memilih salah satu sisi variasi mengubah B.9', () => {
    const east = calculateAeroDrift(aircraftCase({ magneticVariationDirection: 'E' }));
    const west = calculateAeroDrift(aircraftCase({ magneticVariationDirection: 'W' }));
    expect(east.aircraftDescentHeadingTrueDeg).toBe(127);
    expect(west.aircraftDescentHeadingTrueDeg).toBe(113);
  });
});
