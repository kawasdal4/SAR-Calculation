/**
 * Test prompt "Penggambaran Vektor, Search Area, Search Pattern, Peta dan
 * UPS" — profil IAMSAR (acceptance T01-T12, unit tests §9.1):
 *
 * 1. iamsarMapDomain    — pemilihan peta dari LKP (bukan SRU): T01/T02.
 * 2. iamsarAreaShapes   — single point (R, persegi 2R×2R), leeway divergence
 *    (DD vs 4E + konfirmasi wajib, warning Fig L-2/L-3), line datum
 *    tanpa/satu/dua extension (T03-T07).
 * 3. iamsarSubAreas     — A = V×T×S, lebar kelipatan S, CSP inset ½S dua
 *    sisi (T11), fail-closed tanpa S (§8.5).
 * 4. iamsarPatternState — overlay pola (T11/T12): legs S, CSP ber-marker,
 *    lineage sumber.
 * 5. caseProfile        — payload pola opsional valid (T13).
 *
 * Semua nilai fixture adalah TEST-ONLY (angka pilihan mudah diperiksa),
 * bukan contoh operasi aktual (prompt §9).
 */
import { describe, expect, it } from 'bun:test';
import { resolveIamsarMapDomainPlan, parseIamsarMapDomain, iamsarOverlayMediaForDomain } from '../src/lib/sar/iamsarMapDomain';
import { buildIamsarAreaShapes } from '../src/lib/sar/iamsarAreaShapes';
import { splitIamsarSubAreas } from '../src/lib/sar/iamsarSubAreas';
import { buildIamsarPatternOverlay, computeIamsarPattern, iamsarLkpDatumBearing, IAMSAR_PATTERN_DEFAULTS } from '../src/lib/sar/iamsarPatternState';
import { buildIamsarResults } from '../src/lib/sar/iamsarFormState';
import { IAMSAR_WS1_DEFAULTS } from '../src/lib/sar/iamsarWs1State';
import { isIamsarPatternPayload, writeIamsarPatternPayload } from '../src/lib/sar/caseProfile';

describe('iamsarMapDomain — pemilihan peta dari LKP (T01/T02)', () => {
  it('LKP laut → peta laut UTAMA walau SRU pesawat (T01)', () => {
    const plan = resolveIamsarMapDomainPlan('laut');
    expect(plan.primary).toBe('laut');
    expect(plan.mediaOrder[0]).toBe('laut');
    expect(plan.ruleText).toContain('pesawat');
    expect(plan.warning).toBeNull();
  });
  it('LKP darat → peta darat utama + ONC konteks udara (T02)', () => {
    const plan = resolveIamsarMapDomainPlan('darat');
    expect(plan.primary).toBe('darat');
    expect(plan.mediaOrder[0]).toBe('darat');
    expect(plan.mediaOrder[1]).toBe('onc');
  });
  it('belum diputuskan → warning + urutan default + catatan sumber wajib', () => {
    const plan = resolveIamsarMapDomainPlan('');
    expect(plan.primary).toBeNull();
    expect(plan.warning).toContain('map.domain');
    expect(plan.sourceNote).toContain('ONC');
    expect(plan.sourceNote).toContain('bukan ketentuan IAMSAR');
  });
  it('parse defensif: nilai asing → undecided', () => {
    expect(parseIamsarMapDomain('pesawat')).toBe('');
    expect(parseIamsarMapDomain(undefined)).toBe('');
    expect(parseIamsarMapDomain('DARAT')).toBe('');
  });
  // Permintaan operator: overlay vektor hanya pada peta yang SESUAI KETENTUAN.
  it('media overlay sesuai ketentuan: laut → laut saja; darat → darat+ONC; kosong → semua', () => {
    expect([...iamsarOverlayMediaForDomain('laut')]).toEqual(['laut']);
    expect([...iamsarOverlayMediaForDomain('darat')].sort()).toEqual(['darat', 'onc']);
    expect(iamsarOverlayMediaForDomain('').size).toBe(3);
  });
  // Deteksi garis pantai = FALLBACK bila keputusan belum diambil; operator menang.
  it('deteksi laut sebagai fallback: effective laut, keputusan operator tetap menang', () => {
    const detected = resolveIamsarMapDomainPlan('', 'laut');
    expect(detected.domain).toBe('');
    expect(detected.detected).toBe('laut');
    expect(detected.effective).toBe('laut');
    expect(detected.primary).toBe('laut');
    expect(detected.ruleText).toContain('TERDETEKSI');
    const overridden = resolveIamsarMapDomainPlan('darat', 'laut');
    expect(overridden.effective).toBe('darat');
    expect(overridden.ruleText).toContain('keputusan operator');
  });
});

describe('iamsarAreaShapes — adjusted search area (T03-T07)', () => {
  const datum = { lat: -6.1, lng: 106.8 };
  const datumR = { lat: -6.3, lng: 107.0 };

  it('single point: lingkaran konstruksi R + persegi 2R×2R (T03)', () => {
    const r = buildIamsarAreaShapes({
      datumKind: 'point',
      datumLeft: datum,
      datumRight: null,
      ddNm: null,
      eNm: 5,
      rNm: 10,
      lengthNm: 20,
      widthNm: 20,
      orientationDegT: 90,
      extension: '',
      extEnd: '',
      shapeChoice: '',
      shapeConfirmed: false,
    });
    expect(r.circles).toHaveLength(1);
    expect(r.circles[0].radiusNm).toBe(10);
    expect(r.shape).toBe('rectangle');
    expect(r.polygons).toHaveLength(1);
    expect(r.polygons[0].label).toContain('2R');
    expect(r.corners).toHaveLength(4);
    expect(r.warnings).toHaveLength(0);
  });

  it('point tanpa orientasi → persegi TIDAK digambar (fail-closed §8.5)', () => {
    const r = buildIamsarAreaShapes({
      datumKind: 'point',
      datumLeft: datum,
      datumRight: null,
      ddNm: null,
      eNm: 5,
      rNm: 10,
      lengthNm: 20,
      widthNm: 20,
      orientationDegT: null,
      extension: '',
      extEnd: '',
      shapeChoice: '',
      shapeConfirmed: false,
    });
    expect(r.polygons).toHaveLength(0);
    expect(r.circles).toHaveLength(1);
    expect(r.warnings.join(' ')).toContain('Orientasi');
  });

  it('leeway: saran DD<4E → rectangle; tanpa pilihan/konfirmasi → area final TIDAK digambar (T04)', () => {
    const r = buildIamsarAreaShapes({
      datumKind: 'leeway',
      datumLeft: datum,
      datumRight: datumR,
      ddNm: 12,
      eNm: 5, // 4E = 20 > DD 12 → saran rectangle
      rNm: 8,
      lengthNm: 28,
      widthNm: 16,
      orientationDegT: 60,
      extension: '',
      extEnd: '',
      shapeChoice: '',
      shapeConfirmed: false,
    });
    expect(r.suggestedShape).toBe('rectangle');
    expect(r.sr).toBeCloseTo(12 / 5);
    expect(r.polygons).toHaveLength(0);
    expect(r.circles).toHaveLength(2); // konstruksi R di tiap datum
    expect(r.warnings.join(' ')).toContain('Pilih bentuk');
    expect(r.note).toContain('TERTUKAR');
  });

  it('leeway: pilihan squares + konfirmasi → dua persegi 2R×2R (T04)', () => {
    const r = buildIamsarAreaShapes({
      datumKind: 'leeway',
      datumLeft: datum,
      datumRight: datumR,
      ddNm: 30,
      eNm: 5, // DD>4E → saran squares
      rNm: 8,
      lengthNm: null,
      widthNm: null,
      orientationDegT: 60,
      extension: '',
      extEnd: '',
      shapeChoice: 'squares',
      shapeConfirmed: true,
    });
    expect(r.shape).toBe('squares');
    expect(r.suggestedShape).toBe('squares');
    expect(r.polygons).toHaveLength(2);
    for (const p of r.polygons) {
      expect(p.points).toHaveLength(4);
      expect(p.label).toContain('2R');
    }
  });

  it('leeway: pilihan berbeda dari saran → catatan override beralasan', () => {
    const r = buildIamsarAreaShapes({
      datumKind: 'leeway',
      datumLeft: datum,
      datumRight: datumR,
      ddNm: 12,
      eNm: 5,
      rNm: 8,
      lengthNm: 28,
      widthNm: 16,
      orientationDegT: 60,
      extension: '',
      extEnd: '',
      shapeChoice: 'squares',
      shapeConfirmed: true,
    });
    expect(r.suggestedShape).toBe('rectangle');
    expect(r.warnings.join(' ')).toContain('BERBEDA dari saran');
  });

  it('line datum tanpa extension: Length = Lb, tanpa lingkaran (T05)', () => {
    const r = buildIamsarAreaShapes({
      datumKind: 'line',
      datumLeft: datum,
      datumRight: datumR,
      ddNm: null,
      eNm: 5,
      rNm: 6,
      lengthNm: null,
      widthNm: null,
      orientationDegT: null,
      extension: 'none',
      extEnd: '',
      shapeChoice: '',
      shapeConfirmed: false,
    });
    expect(r.shape).toBe('rectangle');
    expect(r.circles).toHaveLength(0);
    expect(r.polygons).toHaveLength(1);
    expect(r.polygons[0].label).toContain('tanpa extension');
  });

  it('line datum satu extension tanpa extEnd → geometri DITAHAN (§5.4)', () => {
    const r = buildIamsarAreaShapes({
      datumKind: 'line',
      datumLeft: datum,
      datumRight: datumR,
      ddNm: null,
      eNm: 5,
      rNm: 6,
      lengthNm: null,
      widthNm: null,
      orientationDegT: null,
      extension: 'one',
      extEnd: '',
      shapeChoice: '',
      shapeConfirmed: false,
    });
    expect(r.polygons).toHaveLength(0);
    expect(r.warnings.join(' ')).toContain('ea.extEnd');
  });

  it('line datum satu extension: 1 lingkaran pada ujung base line yang benar (T06)', () => {
    const r = buildIamsarAreaShapes({
      datumKind: 'line',
      datumLeft: datum,
      datumRight: datumR,
      ddNm: null,
      eNm: 5,
      rNm: 6,
      lengthNm: null,
      widthNm: null,
      orientationDegT: null,
      extension: 'one',
      extEnd: 'b',
      shapeChoice: '',
      shapeConfirmed: false,
    });
    expect(r.circles).toHaveLength(1);
    // Lingkaran berpusat pada ujung base line B (bukan datum line hasil ekstensi)
    expect(r.circles[0].center.lat).toBeCloseTo(datumR.lat, 5);
    expect(r.polygons[0].label).toContain('satu extension (B)');
  });

  it('line datum dua extension: 2 lingkaran pada ujung BASE LINE (T07)', () => {
    const r = buildIamsarAreaShapes({
      datumKind: 'line',
      datumLeft: datum,
      datumRight: datumR,
      ddNm: null,
      eNm: 5,
      rNm: 6,
      lengthNm: null,
      widthNm: null,
      orientationDegT: null,
      extension: 'two',
      extEnd: '',
      shapeChoice: '',
      shapeConfirmed: false,
    });
    expect(r.circles).toHaveLength(2);
    expect(r.polygons[0].label).toContain('dua extension');
    // Label R menyebut base line (bukan datum line)
    expect(r.circles.every((c) => c.label.includes('base line'))).toBe(true);
  });
});

describe('iamsarSubAreas — pembagian per fasilitas (T11, §6.1/§7)', () => {
  const center = { lat: -6.1, lng: 106.8 };
  const area = { center, lengthNm: 30, widthNm: 12, orientationDegT: 45 };

  it('lebar strip = kelipatan bulat S; A = V×T×S tercatat (T09/T11)', () => {
    const r = splitIamsarSubAreas({
      ...area,
      // A = 10 × 12 × 3 = 360 nm² → strip lebar 4×S = 12 NM (mencakup lebar penuh)
      facilities: [{ name: 'KN. Test', vKts: 10, tHours: 12, sNm: 3 }],
    });
    expect(r.subAreas.length).toBeGreaterThan(0);
    for (const sa of r.subAreas) {
      expect(sa.widthNm % 3).toBeCloseTo(0, 6);
      expect(sa.trackSpacingNm).toBe(3);
    }
    expect(r.perFacility[0].aNm2).toBeCloseTo(10 * 12 * 3);
    expect(r.complete).toBe(true);
  });

  it('CSP inset ½S dari dua sisi pembentuk sudut (T11)', () => {
    const r = splitIamsarSubAreas({
      ...area,
      facilities: [{ name: 'F1', vKts: 10, tHours: 6, sNm: 3 }],
    });
    const sa = r.subAreas[0];
    expect(sa.csp).not.toBeNull();
    // CSP berada DI DALAM strip: bukan sama dengan pojok
    const c0 = sa.corners[0];
    expect(sa.csp!.lat).not.toBe(c0.lat);
    expect(sa.csp!.lng).not.toBe(c0.lng);
  });

  it('tanpa S disahkan → sub-area tidak digambar + pesan field kurang (§8.5)', () => {
    const r = splitIamsarSubAreas({
      ...area,
      facilities: [{ name: 'F1', vKts: 10, tHours: 6, sNm: null, soNm: 4.2 }],
    });
    expect(r.subAreas).toHaveLength(0);
    expect(r.perFacility[0].soNm).toBe(4.2); // So tetap tersimpan
    expect(r.warnings.join(' ')).toContain('belum disahkan');
  });

  it('dua fasilitas: kapasitas dihormati, sisa lebar dilaporkan bila kurang', () => {
    const r = splitIamsarSubAreas({
      ...area,
      facilities: [
        { name: 'A', vKts: 5, tHours: 2, sNm: 3 }, // A=30 → strip 3 NM
        { name: 'B', vKts: 5, tHours: 2, sNm: 3 },
      ],
    });
    // Kapasitas tiap fasilitas 30 nm² → strip 30×3=90 nm² > kapasitas → n=1?
    // A = 5*2*3 = 30 nm²; strip 30 panjang × 3 lebar = 90 nm² > 30 → nCap = 0 → n = 1 (minimum)
    expect(r.subAreas.length).toBe(2);
    expect(r.warnings.join(' ')).toContain('belum terbagi');
  });
});

describe('iamsarPatternState — overlay pola (T11/T12)', () => {
  it('PS: legs ber-label + CSP ber-marker + sumber lineage', () => {
    const inputs = { ...IAMSAR_PATTERN_DEFAULTS };
    const computed = computeIamsarPattern(inputs);
    expect(computed.error).toBeNull();
    const ov = buildIamsarPatternOverlay(inputs, computed);
    expect(ov).not.toBeNull();
    expect(ov!.lines.length).toBe(computed.result!.segments.length);
    expect(ov!.lines.every((l) => l.source!.includes('§5.5'))).toBe(true);
    const csp = ov!.markers.find((m) => m.label.startsWith('CSP'));
    expect(csp).toBeDefined();
    expect(csp!.isStart).toBe(true);
    expect(ov!.summary).toContain('PS');
  });

  it('pola invalid → overlay null (tanpa geometri rekaan)', () => {
    const bad = { ...IAMSAR_PATTERN_DEFAULTS, trackSpacingNm: '' };
    const computed = computeIamsarPattern(bad);
    expect(computed.error).not.toBeNull();
    expect(buildIamsarPatternOverlay(bad, computed)).toBeNull();
  });

  // Permintaan operator: kemiringan pola mengikuti arah LKP → Titik Datum.
  it('arah LKP → Datum terbaca dari store/engine rantai yang sama', () => {
    const store = { values: { ...IAMSAR_WS1_DEFAULTS }, overrides: [], aiFilled: {}, snapshots: {} };
    const v = iamsarLkpDatumBearing(store, buildIamsarResults(store));
    expect(v.lkp).not.toBeNull();
    expect(v.datum).not.toBeNull();
    expect(v.bearingDegT).toBeGreaterThan(0);
    expect(v.bearingDegT).toBeLessThan(360);
    expect(v.distanceNm).toBeGreaterThan(0);
    // Tanpa datum → null (tanpa angka rekaan)
    const empty = iamsarLkpDatumBearing(
      { values: {}, overrides: [], aiFilled: {}, snapshots: {} },
      buildIamsarResults({ values: {}, overrides: [], aiFilled: {}, snapshots: {} }),
    );
    expect(empty.bearingDegT).toBeNull();
  });
});

describe('caseProfile — payload pola opsional (T13)', () => {
  it('payload tanpa inputs → tidak sah', () => {
    expect(isIamsarPatternPayload({ snapshot: null })).toBe(false);
    expect(isIamsarPatternPayload(null)).toBe(false);
    expect(isIamsarPatternPayload({ inputs: { code: 'PS' } })).toBe(true);
  });
  it('write di lingkungan tanpa window → false tanpa lempar', () => {
    expect(writeIamsarPatternPayload({ inputs: {} })).toBe(false);
  });
});
