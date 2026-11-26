/**
 * TEST PEMILIHAN DATUM SUNSET (G.1/G.2) & FORMAT KOORDINAT — panel bawah Zta
 * worksheet profil IAMSAR (spec §12 "Pengujian wajib", §13 acceptance):
 *
 *  A. Pemilihan datum — G.1 / G.2 / Both / belum ditugaskan (Sunset Reference
 *     Required) / Two separate point datums / Line datum (endpoint, TANPA
 *     titik tengah).
 *  B. Format koordinat — default DMS, DMS↔DDM↔DD beserta contoh string spec.
 *  C. Konsistensi koordinat — G.1 tidak tertukar G.2, konversi tidak
 *     mengubah lokasi, override tidak menimpa koordinat asli, koordinat
 *     NOAA = referensi terpilih.
 *  D. Perhitungan waktu — ETA tanggal sama, ETA lintas tengah malam,
 *     sunset G.1 ≠ G.2, Both → sunset lebih awal, perubahan referensi
 *     memperbarui daylight/T/Z.
 *  E. Regresi — formula Zta (daylight = sunset − ETA; T = 0.85 × lesser;
 *     Z = V × W × T) tidak berubah; referensi kosong → fail-closed.
 *
 * Jalankan: bun test tests/iamsarZtaDatumRef.test.ts
 */
import { describe, expect, test } from 'bun:test';
import {
  coordDecimalError,
  coordDmPartsError,
  coordDmsPartsError,
  formatCoordDisplay,
  joinDmParts,
  joinDmsParts,
  nextCoordInputFormat,
  splitDmParts,
  splitDmsParts,
} from '../src/lib/sar/coordFormat';
import {
  normalizeZtaSunsetRef,
  resolveZtaFacilityDatum,
  ZTA_SUNSET_REF_OPTIONS,
} from '../src/lib/sar/iamsarZtaDatumRef';
import { addDaysIso } from '../src/lib/sar/iamsarFormState';
import { computeIamsarZta, type IamsarZtaInput } from '../src/methods/iamsar/engine/ztaL1';
import { computeSunsetLocal } from '../src/methods/iamsar/sunset';

// ---------------------------------------------------------------------------
// Fixture — dua datum TERPISAH (G.1 left / G.2 right of downwind, App. K)
// ---------------------------------------------------------------------------

const G1 = { lat: -7.063, lng: 105.3453 }; // contoh koordinat spec §6/§7
const G2 = { lat: -6.0, lng: 106.5 };
const PAIR = { g1: G1, g2: G2 };
const DATE = '2026-11-19';
const TZ = 7;

const close = (a: number | null | undefined, b: number, eps = 1e-6): boolean =>
  a !== null && a !== undefined && Number.isFinite(a) && Math.abs(a - b) <= eps;

const col = (over: Partial<IamsarZtaInput['columns'][number]> = {}): IamsarZtaInput['columns'][number] => ({
  designation: '',
  facility: '',
  v: '',
  endurance: '',
  daylight: '',
  altitude: '',
  wu: '',
  fw: '',
  fv: '',
  ff: '',
  ...over,
});

// ---------------------------------------------------------------------------
// A — PEMILIHAN DATUM
// ---------------------------------------------------------------------------

describe('A — Pemilihan datum (Sunset Reference per Search Facility)', () => {
  test('A1 — Search Facility ditugaskan pada G.1 → koordinat & sunset G.1', () => {
    const r = resolveZtaFacilityDatum('G1', PAIR, null, null, DATE, TZ);
    expect(r.refRequired).toBe(false);
    expect(r.overrideApplied).toBe(false);
    expect(r.usedPoint).toEqual(G1); // tepat G.1 — bukan titik tengah
    expect(r.usedSource).toBe('G.1 (left of downwind)');
    expect(r.g1?.sunsetH).not.toBeNull();
    expect(r.g2).toBeNull(); // G.2 tidak ikut dihitung untuk ref G.1
    expect(close(r.selectedSunsetH, r.g1!.sunsetH!, 1e-9)).toBe(true);
  });

  test('A2 — Search Facility ditugaskan pada G.2 → koordinat & sunset G.2', () => {
    const r = resolveZtaFacilityDatum('G2', PAIR, null, null, DATE, TZ);
    expect(r.usedPoint).toEqual(G2); // tepat G.2
    expect(r.usedSource).toBe('G.2 (right of downwind)');
    expect(r.g1).toBeNull();
    expect(r.g2?.sunsetH).not.toBeNull();
    expect(close(r.selectedSunsetH, r.g2!.sunsetH!, 1e-9)).toBe(true);
  });

  test('A3 — mencakup kedua datum (Both) → kedua sunset TERPISAH + yang lebih awal', () => {
    const r = resolveZtaFacilityDatum('BOTH', PAIR, null, null, DATE, TZ);
    expect(r.g1?.sunsetH).not.toBeNull();
    expect(r.g2?.sunsetH).not.toBeNull();
    // Tidak dirata-rata: hasil = salah satu nilai sunset titik, bukan rerata.
    const avg = (r.g1!.sunsetH! + r.g2!.sunsetH!) / 2;
    expect(close(r.selectedSunsetH!, avg, 1e-9)).toBe(false);
    expect(close(r.selectedSunsetH, Math.min(r.g1!.sunsetH!, r.g2!.sunsetH!), 1e-9)).toBe(true);
    // Keterangan kebijakan aplikasi (bukan formula IAMSAR) wajib tampil.
    const notes = r.notes.join(' ');
    expect(notes).toContain('LEBIH AWAL');
    expect(notes).toContain('kebijakan konservatif aplikasi');
    expect(notes).toContain('BUKAN formula pemilihan sunset');
    expect(notes).toContain('konfirmasi');
  });

  test('A4 — belum ada penugasan sub-area → Sunset Reference Required (tidak ada pilihan otomatis)', () => {
    for (const ref of ['', '  ', 'garis', 'auto']) {
      const r = resolveZtaFacilityDatum(normalizeZtaSunsetRef(ref), PAIR, null, null, DATE, TZ);
      expect(r.refRequired).toBe(true);
      expect(r.selectedSunsetH).toBeNull(); // daylight final TIDAK dihasilkan
      expect(r.usedPoint).toBeNull();
      expect(r.g1).toBeNull(); // tidak ada sunset terhitung yang menyiratkan pilihan
      expect(r.g2).toBeNull();
      expect(r.notes.join(' ')).toContain('Sunset Reference Required');
    }
  });

  test('A5 — Two Separate Point Datums: G.1 & G.2 dua sumber independen (tidak pernah dirata-rata)', () => {
    const left = resolveZtaFacilityDatum('G1', PAIR, null, null, DATE, TZ);
    const right = resolveZtaFacilityDatum('G2', PAIR, null, null, DATE, TZ);
    // Titik tengah dilarang: koordinat efektif = endpoint persis.
    const mid = { lat: (G1.lat + G2.lat) / 2, lng: (G1.lng + G2.lng) / 2 };
    expect(left.usedPoint).not.toEqual(mid);
    expect(right.usedPoint).not.toEqual(mid);
    expect(left.usedPoint).toEqual(G1);
    expect(right.usedPoint).toEqual(G2);
    // Sunset kedua titik berbeda (datum benar-benar terpisah).
    expect(Math.abs(left.selectedSunsetH! - right.selectedSunsetH!)).toBeGreaterThan(0.05);
  });

  test('A6 — Line Datum: endpoint G.1/G.2 dipertahankan; area penuh → Both = endpoint lebih awal (bukan titik tengah)', () => {
    const r = resolveZtaFacilityDatum('BOTH', PAIR, null, null, DATE, TZ);
    const isEndpoint =
      JSON.stringify(r.usedPoint) === JSON.stringify(G1) ||
      JSON.stringify(r.usedPoint) === JSON.stringify(G2);
    expect(isEndpoint).toBe(true); // bukan titik tengah datum line
    expect(close(r.selectedSunsetH, Math.min(r.g1!.sunsetH!, r.g2!.sunsetH!), 1e-9)).toBe(true);
  });

  test('A7 — koordinat datum belum tersedia → fail-closed + pesan, tanpa nilai rekaan', () => {
    const r = resolveZtaFacilityDatum('G1', { g1: null, g2: G2 }, null, null, DATE, TZ);
    expect(r.selectedSunsetH).toBeNull();
    expect(r.usedPoint).toBeNull();
    expect(r.notes.join(' ')).toContain('G.1 belum tersedia');
  });

  test('A8 — normalisasi & label opsi select sesuai spec §3', () => {
    expect(normalizeZtaSunsetRef('g1')).toBe('G1');
    expect(normalizeZtaSunsetRef('G2')).toBe('G2');
    expect(normalizeZtaSunsetRef('both')).toBe('BOTH');
    expect(normalizeZtaSunsetRef('x')).toBe('');
    expect(ZTA_SUNSET_REF_OPTIONS.map((o) => o.label)).toContain('G.1 — Left of Downwind');
    expect(ZTA_SUNSET_REF_OPTIONS.map((o) => o.label)).toContain('G.2 — Right of Downwind');
    expect(ZTA_SUNSET_REF_OPTIONS.map((o) => o.label)).toContain('Both Datum Points — G.1 dan G.2');
  });
});

// ---------------------------------------------------------------------------
// B — FORMAT KOORDINAT (DMS default; DMS/DDM/DD)
// ---------------------------------------------------------------------------

describe('B — Format koordinat DMS/DDM/DD', () => {
  test('B1 — DMS sesuai contoh spec (detik 2 desimal, belahan huruf)', () => {
    expect(formatCoordDisplay(-7.063, 'lat', 'dms')).toBe('07° 03′ 46.80″ S');
    expect(formatCoordDisplay(105.3453, 'lng', 'dms')).toBe('105° 20′ 43.08″ E');
    // Rounding mendekati 60″ → menit/derajat naik (string tampilan SELALU valid).
    expect(formatCoordDisplay(1.99994, 'lat', 'dms')).toBe('01° 59′ 59.78″ N');
    expect(formatCoordDisplay(1.999999, 'lat', 'dms')).toBe('02° 00′ 00.00″ N');
  });

  test('B2 — DDM sesuai contoh spec (menit desimal 3 angka)', () => {
    expect(formatCoordDisplay(-7.063, 'lat', 'dm')).toBe('07° 03.780′ S');
    expect(formatCoordDisplay(105.3453, 'lng', 'dm')).toBe('105° 20.718′ E');
  });

  test('B3 — DD sesuai contoh spec (6 desimal, tanda = belahan, tanpa huruf)', () => {
    expect(formatCoordDisplay(-7.063, 'lat', 'decimal')).toBe('-7.063000');
    expect(formatCoordDisplay(105.3453, 'lng', 'decimal')).toBe('105.345300');
  });

  test('B4 — konversi dua arah DMS↔DDM↔DD — satu lokasi yang sama (spec §7 tabel)', () => {
    const dd = -7.063;
    // DD → DMS → DD
    const dms = splitDmsParts(dd, 'lat');
    expect(dms).toEqual({ deg: 7, min: 3, sec: 46.8, hemi: '-' });
    expect(joinDmsParts(dms.deg, dms.min, dms.sec, dms.hemi)).toBeCloseTo(dd, 4);
    // DD → DDM → DD
    const ddm = splitDmParts(dd, 'lat');
    expect(ddm).toEqual({ deg: 7, min: 3.78, hemi: '-' });
    expect(joinDmParts(ddm.deg, ddm.min, ddm.hemi)).toBeCloseTo(dd, 4);
    // Rantai DMS → DD → DDM → DD — hasil lokasi identik dalam toleransi
    // pembulatan tampilan (≤ 2″ ≈ 60 m pada lintang menengah).
    const viaDms = joinDmsParts(dms.deg, dms.min, dms.sec, dms.hemi);
    const viaDdm = joinDmParts(splitDmParts(viaDms, 'lat').deg, splitDmParts(viaDms, 'lat').min, splitDmParts(viaDms, 'lat').hemi);
    expect(viaDdm).toBeCloseTo(dd, 3);
  });

  test('B5 — validasi DMS spec §10 (tanpa negatif; menit/detik < 60; batas 90/180; kutub menit-detik 0)', () => {
    expect(coordDmsPartsError(7, 3, 46.8, 'lat')).toBeNull();
    expect(coordDmsPartsError(-1, 0, 0, 'lat')).toContain('tidak boleh negatif');
    expect(coordDmsPartsError(7, -2, 0, 'lat')).toContain('tidak boleh negatif');
    expect(coordDmsPartsError(7, 0, -3, 'lat')).toContain('tidak boleh negatif');
    expect(coordDmsPartsError(7, 60, 0, 'lat')).toContain('Menit');
    expect(coordDmsPartsError(7, 0, 60, 'lat')).toContain('Detik');
    expect(coordDmsPartsError(91, 0, 0, 'lat')).toContain('90°');
    expect(coordDmsPartsError(181, 0, 0, 'lng')).toContain('180°');
    expect(coordDmsPartsError(90, 0, 0.01, 'lat')).toContain('harus 0');
    expect(coordDmsPartsError(90, 0, 0, 'lat')).toBeNull();
    expect(coordDmsPartsError(180, 0.5, 0, 'lng')).toContain('harus 0');
    expect(coordDmsPartsError(180, 0, 0, 'lng')).toBeNull();
  });

  test('B6 — validasi DDM & DD spec §10', () => {
    expect(coordDmPartsError(7, 59.999, 'lat')).toBeNull();
    expect(coordDmPartsError(7, 60, 'lat')).toContain('Menit');
    expect(coordDmPartsError(-7, 3.78, 'lat')).toContain('tidak boleh negatif');
    expect(coordDmPartsError(90, 0.001, 'lat')).toContain('harus 0');
    expect(coordDmPartsError(90, 0, 'lat')).toBeNull();
    expect(coordDmPartsError(181, 0, 'lng')).toContain('180°');
    expect(coordDecimalError(-90, 'lat')).toBeNull();
    expect(coordDecimalError(90.0001, 'lat')).toContain('-90');
    expect(coordDecimalError(-180.1, 'lng')).toContain('-180');
    expect(coordDecimalError(105.3453, 'lng')).toBeNull();
  });

  test('B7 — siklus tombol format DMS → DDM → DD → DMS (nilaisama, tanpa ketik ulang)', () => {
    expect(nextCoordInputFormat('dms')).toBe('dm');
    expect(nextCoordInputFormat('dm')).toBe('decimal');
    expect(nextCoordInputFormat('decimal')).toBe('dms');
  });
});

// ---------------------------------------------------------------------------
// C — KONSISTENSI KOORDINAT
// ---------------------------------------------------------------------------

describe('C — Konsistensi koordinat', () => {
  test('C1 — G.1 tidak tertukar dengan G.2 (dua sumber independen, urutan apa pun)', () => {
    const a = resolveZtaFacilityDatum('G1', PAIR, null, null, DATE, TZ);
    const b = resolveZtaFacilityDatum('G2', PAIR, null, null, DATE, TZ);
    const swapped = resolveZtaFacilityDatum('G1', { g1: G2, g2: G1 }, null, null, DATE, TZ);
    expect(a.usedPoint).toEqual(G1);
    expect(b.usedPoint).toEqual(G2);
    expect(swapped.usedPoint).toEqual(G2); // mengikuti pasangan, bukan urutan mental
  });

  test('C2 — konversi format tidak mengubah lokasi & nilai internal tidak dibulatkan', () => {
    const v = -7.063123456; // presisi penuh internal
    const before = formatCoordDisplay(v, 'lat', 'dms');
    const after = formatCoordDisplay(v, 'lat', 'dm');
    // Murni — pemanggilan berulang + format lain tidak mengubah nilai asal.
    expect(formatCoordDisplay(v, 'lat', 'dms')).toBe(before);
    expect(formatCoordDisplay(v, 'lat', 'dm')).toBe(after);
    expect(splitDmsParts(v, 'lat').deg).toBe(7); // komponen tampilan, bukan penyimpanan
    expect(v).toBe(-7.063123456);
  });

  test('C3 — override tidak menimpa koordinat asli G.1/G.2 (data terpisah)', () => {
    const ov = { lat: -6.9, lng: 105.9, fmt: 'DMS' };
    const pair = { g1: G1, g2: G2 };
    const r = resolveZtaFacilityDatum('G1', pair, ov, null, DATE, TZ);
    expect(r.overrideApplied).toBe(true);
    expect(r.usedSource).toBe('Planner Override');
    expect(r.usedPoint).toEqual({ lat: -6.9, lng: 105.9 });
    // Sumber asli tetap utuh pada pasangan (tidak ditimpa).
    expect(pair.g1).toEqual(G1);
    expect(pair.g2).toEqual(G2);
  });

  test('C4 — koordinat yang dipakai NOAA sesuai Sunset Reference', () => {
    const rG1 = resolveZtaFacilityDatum('G1', PAIR, null, null, DATE, TZ);
    const rG2 = resolveZtaFacilityDatum('G2', PAIR, null, null, DATE, TZ);
    expect(close(rG1.selectedSunsetH, computeSunsetLocal(DATE, G1.lat, G1.lng, TZ).localHours!, 1e-9)).toBe(true);
    expect(close(rG2.selectedSunsetH, computeSunsetLocal(DATE, G2.lat, G2.lng, TZ).localHours!, 1e-9)).toBe(true);
  });

  test('C5 — kunci global lama dipetakan transparan sebagai Planner Override (bukan G.1 otomatis)', () => {
    const r = resolveZtaFacilityDatum('G1', PAIR, null, { lat: -6.5, lng: 105.2 }, DATE, TZ);
    expect(r.overrideApplied).toBe(true);
    expect(r.overrideFromGlobal).toBe(true);
    expect(r.usedPoint).toEqual({ lat: -6.5, lng: 105.2 });
    expect(r.notes.join(' ')).toContain('Planner Override');
    expect(pairUntouched(PAIR));
  });

  function pairUntouched(p: { g1: unknown; g2: unknown }): boolean {
    return JSON.stringify(p.g1) === JSON.stringify(G1) && JSON.stringify(p.g2) === JSON.stringify(G2);
  }
});

// ---------------------------------------------------------------------------
// D — PERHITUNGAN WAKTU
// ---------------------------------------------------------------------------

describe('D — Perhitungan waktu (tanggal kedatangan lokal)', () => {
  test('D1 — ETA pada tanggal yang sama dengan Datum Time → sunset tanggal acuan', () => {
    const r = resolveZtaFacilityDatum('G1', PAIR, null, null, DATE, TZ);
    expect(r.selectedDateIso).toBe(DATE);
    expect(close(r.selectedSunsetH, computeSunsetLocal(DATE, G1.lat, G1.lng, TZ).localHours!, 1e-9)).toBe(true);
  });

  test('D2 — ETA melewati tengah malam → tanggal kalender lokal KEDATANGAN yang dipakai', () => {
    const arrival = addDaysIso(DATE, 1);
    expect(arrival).toBe('2026-11-20');
    const r = resolveZtaFacilityDatum('G1', PAIR, null, null, arrival, TZ);
    const sunsetArrival = computeSunsetLocal(arrival, G1.lat, G1.lng, TZ).localHours!;
    const sunsetDatum = computeSunsetLocal(DATE, G1.lat, G1.lng, TZ).localHours!;
    expect(close(r.selectedSunsetH, sunsetArrival, 1e-9)).toBe(true);
    expect(close(r.selectedSunsetH, sunsetDatum, 1e-9)).toBe(false); // bukan tanggal Datum Time
    expect(r.selectedDateIso).toBe(arrival);
  });

  test('D3 — Sunset G.1 dan G.2 berbeda pada koordinat berbeda', () => {
    const r = resolveZtaFacilityDatum('BOTH', PAIR, null, null, DATE, TZ);
    expect(r.g1!.sunsetH).not.toBeNull();
    expect(r.g2!.sunsetH).not.toBeNull();
    expect(Math.abs(r.g1!.sunsetH! - r.g2!.sunsetH!)).toBeGreaterThan(0.05);
  });

  test('D4 — Both Datum Points → sunset LEBIH AWAL sebagai batas daylight default', () => {
    const r = resolveZtaFacilityDatum('BOTH', PAIR, null, null, DATE, TZ);
    expect(close(r.selectedSunsetH, Math.min(r.g1!.sunsetH!, r.g2!.sunsetH!), 1e-9)).toBe(true);
  });

  test('D5 — perubahan Sunset Reference memperbarui daylight, T, Z, Zta (seluruh rantai)', () => {
    // ETA 16.5 (dep 15:30 + transit 1) — daylight < OSE 3.0 sehingga perubahan
    // sunset langsung mengubah T dan Z.
    const eta = 16.5;
    const sunsetG1 = computeSunsetLocal(DATE, G1.lat, G1.lng, TZ).localHours!;
    const sunsetG2 = computeSunsetLocal(DATE, G2.lat, G2.lng, TZ).localHours!;
    const earlier = Math.min(sunsetG1, sunsetG2);
    const mk = (sunsetH: string) =>
      computeIamsarZta({ unit: '', columns: [
        col({ v: '180', endurance: '3.0', wu: '5.0', fw: '0.9', fv: '1.0', ff: '1.0', depTime: '15:30', transitGoHours: '1.0', sunsetH }),
      ] }, null);
    const withG1 = mk(String(sunsetG1));
    const withBoth = mk(String(earlier));
    const withoutRef = mk('');
    expect(close(withG1.columns[0].daylightUsedH, sunsetG1 - eta, 1e-4)).toBe(true);
    expect(close(withBoth.columns[0].daylightUsedH, earlier - eta, 1e-4)).toBe(true);
    expect(withG1.columns[0].daylightUsedH).not.toBe(withBoth.columns[0].daylightUsedH);
    expect(withG1.columns[0].tH).not.toBe(withBoth.columns[0].tH);
    expect(withG1.columns[0].zNm2).not.toBe(withBoth.columns[0].zNm2);
    expect(withG1.ztaNm2).not.toBe(withBoth.ztaNm2);
    // Referensi kosong → fail-closed: tidak ada daylight/Z rekaan.
    expect(withoutRef.columns[0].sunsetH).toBeNull();
    expect(withoutRef.columns[0].daylightUsedH).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// E — REGRESI (formula Zta tidak berubah)
// ---------------------------------------------------------------------------

describe('E — Regresi formula Zta & integrasi datum', () => {
  test('E1 — daylight = sunset − ETA hari kedatangan; T = 0.85 × lesser; Z = V × W × T (angka kanari lama)', () => {
    const r = computeIamsarZta({ unit: '', columns: [
      col({ v: '180', endurance: '3.0', wu: '5.0', fw: '0.9', fv: '1.0', ff: '1.0', depTime: '12:30', transitGoHours: '1.0', sunsetH: '19' }),
    ] }, null);
    expect(close(r.columns[0].etaH, 13.5, 1e-9)).toBe(true);
    expect(close(r.columns[0].daylightUsedH, 5.5, 1e-9)).toBe(true);
    expect(close(r.columns[0].tH, 0.85 * 3.0, 1e-9)).toBe(true);
    expect(close(r.columns[0].zNm2, 180 * 2.55 * 4.5, 1e-6)).toBe(true);
    expect(close(r.ztaNm2, 2065.5, 1e-6)).toBe(true);
  });

  test('E2 — sunset lebih awal (hasil Both) mengalir utuh ke daylight engine', () => {
    // OSE 6.0 > daylight 5.25 → T mengikuti daylight (sunset lebih awal).
    const r = computeIamsarZta({ unit: '', columns: [
      col({ v: '180', endurance: '6.0', wu: '5.0', fw: '0.9', depTime: '12:00', transitGoHours: '1.0', sunsetH: '18.25' }),
    ] }, null);
    expect(close(r.columns[0].daylightUsedH, 18.25 - 13, 1e-9)).toBe(true);
    expect(close(r.columns[0].tH, 0.85 * 5.25, 1e-9)).toBe(true);
  });
});
