/**
 * Test generator Multi-Unit Search Pattern (profil AusSAR).
 * Acuan manual: AusSAR v0601 §5.4.19–5.4.26, §5.5.3–5.5.7, §5.5.44–5.5.46,
 * Glossary p. xiii. Jalankan: bun test tests/multiUnitPatterns.test.ts
 */
import { describe, expect, it } from 'bun:test';
import {
  assignSruColors,
  generateMultiUnitPattern,
  type MultiUnitPatternInput,
  type MultiUnitSruInput,
} from '../src/lib/sar/multiUnitPatterns';
import { distanceNm, bearingDeg, type LatLng } from '../src/lib/sar/sarCalculations';

const CENTER: LatLng = { lat: -4.0, lng: 118.0 };

function sru(overrides: Partial<MultiUnitSruInput> & { id: string; callsign: string }): MultiUnitSruInput {
  return {
    domain: 'laut',
    role: 'search',
    trackSpacingNm: 2,
    worksheetSource: 'Worksheet 8 · 14 ft',
    searchSpeedKts: 10,
    color: '#0e7490',
    ...overrides,
  };
}

function input(overrides: Partial<MultiUnitPatternInput>): MultiUnitPatternInput {
  return {
    mode: 'parallel-multi',
    center: CENTER,
    lengthNm: 20,
    widthNm: 12,
    // Kemiringan pola mengikuti arah drift LKP → Datum (contoh 065°T).
    orientationDeg: 65,
    srus: [
      sru({ id: 'v1', callsign: 'KN-01' }),
      sru({ id: 'v2', callsign: 'KN-02', color: '#7c3aed' }),
    ],
    oscSruId: 'v1',
    rescueRouteSpeedKts: 12,
    ...overrides,
  };
}

describe('Multi-unit pattern — orientasi mengikuti drift LKP→Datum', () => {
  it('Parallel track multi-unit: leg searah orientasi drift (065°T), connector 155°T', () => {
    const result = generateMultiUnitPattern(input({}));
    expect(result.valid).toBe(true);
    expect(result.tracks.length).toBe(2);
    for (const track of result.tracks) {
      const searchLegs = track.legs.filter((leg) => leg.kind === 'search');
      expect(searchLegs.length).toBeGreaterThan(0);
      for (const leg of searchLegs) {
        const bearing = bearingDeg(leg.from, leg.to);
        const aligned = Math.min(Math.abs(bearing - 65), Math.abs(bearing - 245));
        expect(aligned).toBeLessThan(0.5);
      }
    }
  });

  it('Track pertama ½S dari tepi koridor dan antar-track berjarak S tegak lurus (§5.5.4)', () => {
    // Satu SRU, koridor = lebar area penuh, S = 3 NM pada lebar 12 NM → 4 leg.
    const result = generateMultiUnitPattern(input({
      srus: [sru({ id: 'v1', callsign: 'KN-01', trackSpacingNm: 3 })],
    }));
    const track = result.tracks[0];
    expect(track.searchLegCount).toBe(4);
    // Semua search leg sepanjang sumbu mayor (panjang area 20 NM).
    for (const leg of track.legs.filter((l) => l.kind === 'search')) {
      expect(leg.distanceNm).toBeCloseTo(20, 5);
    }
    // Jarak tegak lurus antar-centerline search leg berturutan = S = 3 NM.
    const searchLegs = track.legs.filter((l) => l.kind === 'search');
    for (let i = 1; i < searchLegs.length; i++) {
      const prev = searchLegs[i - 1];
      const cur = searchLegs[i];
      // Titik tengah tiap leg, diukur tegak lurus (arah cross 155°T).
      const midPrev = { lat: (prev.from.lat + prev.to.lat) / 2, lng: (prev.from.lng + prev.to.lng) / 2 };
      const midCur = { lat: (cur.from.lat + cur.to.lat) / 2, lng: (cur.from.lng + cur.to.lng) / 2 };
      expect(distanceNm(midPrev, midCur)).toBeCloseTo(3, 1);
    }
  });

  it('Line abreast dua kapal dengan S sama: masing-masing satu koridor, S tercatat dari worksheet sumbernya', () => {
    const result = generateMultiUnitPattern(input({}));
    expect(result.formationSpacingNm).not.toBeNull();
    expect(result.formationSpacingNm).toBeCloseTo(6, 5); // 12 NM / 2 unit
    for (const track of result.tracks) {
      expect(track.spacingNm).toBe(2);
      expect(track.worksheetSource).toContain('Worksheet 8');
    }
  });
});

describe('Multi-unit pattern — provenance dan pengamanan nilai', () => {
  it('SRU tanpa S tidak meminjam S unit lain — jalur dilewati dengan warning', () => {
    const result = generateMultiUnitPattern(input({
      srus: [
        sru({ id: 'v1', callsign: 'KN-01', trackSpacingNm: 2 }),
        sru({ id: 'v2', callsign: 'KN-02', trackSpacingNm: null, worksheetSource: null }),
      ],
    }));
    expect(result.tracks.length).toBe(1);
    expect(result.tracks[0].sruId).toBe('v1');
    expect(result.warnings.some((w) => w.includes('KN-02') && w.includes('meminjam'))).toBe(true);
  });

  it('Area belum tersedia → tidak valid, tanpa jalur', () => {
    const result = generateMultiUnitPattern(input({ lengthNm: 0, widthNm: 0 }));
    expect(result.valid).toBe(false);
    expect(result.tracks.length).toBe(0);
    expect(result.warnings[0]).toContain('Search Area');
  });

  it('Kapal rescue-only tidak diberi Track Spacing dan bukan search leg', () => {
    const result = generateMultiUnitPattern(input({
      mode: 'coordinated-overlay',
      srus: [
        sru({ id: 'fw', callsign: 'PK-ELS', domain: 'udara', trackSpacingNm: 1.5, worksheetSource: 'Worksheet 2 · 1000 ft' }),
        sru({ id: 'ship', callsign: 'KN-TRISLA', role: 'rescue-only', trackSpacingNm: null, worksheetSource: null }),
      ],
    }));
    const ship = result.tracks.find((track) => track.sruId === 'ship');
    expect(ship).toBeDefined();
    expect(ship?.role).toBe('rescue-only');
    expect(ship?.spacingNm).toBeNull();
    expect(ship?.legs.every((leg) => leg.kind === 'rescue')).toBe(true);
    // Rute tengah di centerline (offset lateral 0) sepanjang sumbu mayor.
    expect(ship?.laneCenterOffsetNm).toBe(0);
    expect(ship?.legs[0].distanceNm).toBeCloseTo(20, 5);
    // Kapal tidak menambah search effort.
    const fw = result.tracks.find((track) => track.sruId === 'fw');
    expect(result.totalSearchDistanceNm).toBeCloseTo(fw!.legs.filter((l) => l.kind === 'search').reduce((s, l) => s + l.distanceNm, 0), 5);
    expect(result.warnings.some((w) => w.includes('bukan search leg') || w.includes('BUKAN search leg'))).toBe(true);
  });

  it('ETA rute rescue = jarak / kecepatan, dilaporkan sebagai waktu logistik', () => {
    const result = generateMultiUnitPattern(input({
      mode: 'coordinated-overlay',
      srus: [
        sru({ id: 'fw', callsign: 'PK-ELS', domain: 'udara', trackSpacingNm: 1.5 }),
        sru({ id: 'ship', callsign: 'KN-TRISLA', role: 'rescue-only', trackSpacingNm: null, searchSpeedKts: 15 }),
      ],
      rescueRouteSpeedKts: undefined,
    }));
    const hasEta = result.warnings.some((w) => w.includes('ETA rute tengah KN-TRISLA') && w.includes('1.33 jam'));
    expect(hasEta).toBe(true); // 20 NM / 15 kts = 1,33 jam
  });
});

describe('Multi-Unit Creeping Line (§5.4.22–5.4.24)', () => {
  it('Leg sejajar sisi pendek (tegak lurus arah drift) dan SRU 2 ditandai pivot', () => {
    const srus = ['s1', 's2', 's3', 's4', 's5'].map((id, i) =>
      sru({ id, callsign: `SRU-${i + 1}`, trackSpacingNm: 2, color: assignSruColors(['s1', 's2', 's3', 's4', 's5'])[id] }));
    const result = generateMultiUnitPattern(input({ mode: 'creeping-multi', srus }));
    expect(result.valid).toBe(true);
    expect(result.sweeps).toBe(2); // 20 NM / Sform 2 = 10 leg ÷ 5 unit = 2 sweep
    const pivot = result.tracks.find((track) => track.sruId === 's2');
    expect(pivot?.isPivot).toBe(true);
    const nonPivot = result.tracks.find((track) => track.sruId === 's3');
    expect(nonPivot?.isPivot).toBe(false);
    // Leg creeping sejajar sisi pendek → bearing leg ≈ orientasi ± 90°.
    for (const track of result.tracks) {
      for (const leg of track.legs.filter((l) => l.kind === 'search')) {
        const bearing = bearingDeg(leg.from, leg.to);
        const offAxis = Math.min(
          Math.abs(bearing - 155), Math.abs(bearing - 335),
        );
        expect(offAxis).toBeLessThan(0.5);
      }
    }
  });

  it('Kurang dari 5 SRU → warning kriteria manual, operator dapat lanjut (AT-08)', () => {
    const result = generateMultiUnitPattern(input({
      mode: 'creeping-multi',
      srus: [sru({ id: 's1', callsign: 'SRU-1' }), sru({ id: 's2', callsign: 'SRU-2' })],
    }));
    expect(result.warnings.some((w) => w.includes('LIMA ATAU LEBIH'))).toBe(true);
    expect(result.valid).toBe(true);
  });
});

describe('Emu-hop — Line Abreast Helicopter (§5.5.44–5.5.46)', () => {
  it('Tiap helikopter satu leg line abreast pada koridor sama lebar', () => {
    const srus = [
      sru({ id: 'h1', callsign: 'H-01', domain: 'udara', trackSpacingNm: 1, worksheetSource: 'Worksheet 2 · 1000 ft' }),
      sru({ id: 'h2', callsign: 'H-02', domain: 'udara', trackSpacingNm: 1, worksheetSource: 'Worksheet 2 · 1000 ft', color: '#7c3aed' }),
      sru({ id: 'h3', callsign: 'H-03', domain: 'udara', trackSpacingNm: 1, worksheetSource: 'Worksheet 2 · 1000 ft', color: '#be185d' }),
    ];
    const result = generateMultiUnitPattern(input({ mode: 'emu-hop', srus, widthNm: 9 }));
    expect(result.tracks.length).toBe(3);
    expect(result.formationSpacingNm).toBeCloseTo(3, 5);
    for (const track of result.tracks) {
      expect(track.searchLegCount).toBe(1);
      expect(track.legs[0].distanceNm).toBeCloseTo(20, 5);
      expect(track.legs[0].bearingTrue).toBeCloseTo(65, 1);
    }
    // Offset lateral koridor simetris: -3, 0, +3 NM.
    const offsets = result.tracks.map((track) => track.laneCenterOffsetNm).sort((a, b) => a - b);
    expect(offsets[0]).toBeCloseTo(-3, 5);
    expect(offsets[1]).toBeCloseTo(0, 5);
    expect(offsets[2]).toBeCloseTo(3, 5);
    expect(result.warnings.some((w) => w.includes('tidak menetapkan angka spacing khusus Emu-hop'))).toBe(true);
  });

  it('Emu-hop tetap menggambar SRU udara (fixed-wing domain udara) pada formasi', () => {
    const result = generateMultiUnitPattern(input({
      mode: 'emu-hop',
      srus: [sru({ id: 'fw', callsign: 'PK-ELS', domain: 'udara', trackSpacingNm: 1 })],
    }));
    // Domain 'udara' mencakup fixed-wing — tetap digambar, tapi diberi catatan.
    expect(result.tracks.length).toBe(1);
  });
});

describe('OSC & formasi (§5.4.21)', () => {
  it('SRU OSC ditandai dan dicatat sebagai acuan turn/jarak manuver', () => {
    const result = generateMultiUnitPattern(input({ oscSruId: 'v2' }));
    const osc = result.tracks.find((track) => track.sruId === 'v2');
    expect(osc?.isOsc).toBe(true);
    expect(result.warnings.some((w) => w.includes('KN-02 ditetapkan sebagai SRU acuan (OSC)'))).toBe(true);
  });

  it('S campuran berbeda → Sform tidak dirata-rata, wajib konfirmasi SMC/OSC', () => {
    const result = generateMultiUnitPattern(input({
      srus: [
        sru({ id: 'v1', callsign: 'KN-01', trackSpacingNm: 2 }),
        sru({ id: 'v2', callsign: 'KN-02', trackSpacingNm: 3.5, color: '#7c3aed' }),
      ],
    }));
    expect(result.warnings.some((w) => w.includes('WAJIB dikonfirmasi SMC/OSC'))).toBe(true);
    // Tiap SRU tetap memakai S worksheet-nya sendiri.
    expect(result.tracks.find((t) => t.sruId === 'v1')?.spacingNm).toBe(2);
    expect(result.tracks.find((t) => t.sruId === 'v2')?.spacingNm).toBe(3.5);
  });

  it('Estimasi jam sapuan = jarak search / kecepatan cari SRU', () => {
    const result = generateMultiUnitPattern(input({
      srus: [sru({ id: 'v1', callsign: 'KN-01', trackSpacingNm: 6, searchSpeedKts: 10 })],
    }));
    const track = result.tracks[0];
    const searchDistance = track.legs.filter((l) => l.kind === 'search').reduce((s, l) => s + l.distanceNm, 0);
    expect(track.estimatedHours).toBeCloseTo(searchDistance / 10, 5);
  });
});
