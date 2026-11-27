/**
 * TEST C (WAJIB) — Decision Engine Empat Opsi Aircraft Deconfliction
 * (koreksi terarah §5). Expected: feasibility/recommendation/safety terpisah;
 * rekomendasi berbasis kondisi on-scene aktual (IAMSAR §7.5.3); No Fly Zones
 * DAPAT direkomendasikan saat pembatasan ketat diperlukan dan TIDAK otomatis
 * pilihan terakhir; tidak ada scoring/threshold IAMSAR yang dikarang.
 */

import { describe, expect, it } from 'bun:test';
import { upsDirect } from '../src/lib/sar/upsGeodesic';
import type { LatLng } from '../src/lib/sar/geo';
import { computeDeconflictionOptions, type IamsarDeconflictionMethod } from '../src/methods/iamsar/deconfliction';
import { emptyAssetPatternPlan } from '../src/methods/iamsar/assetPattern';
import type { IamsarMultiUnit } from '../src/methods/iamsar/multiUnit';

const unit = (id: string, type: string, patch: Partial<IamsarMultiUnit['plan']> = {}): IamsarMultiUnit => ({
  id, name: id, type, searchSpeedKts: 120, plan: { ...emptyAssetPatternPlan(id), callSign: id.toUpperCase(), code: 'PS', subAreaId: id.toUpperCase(), orientationDeg: 90, searchAltitudeM: 600, commenceTime: '08:00', arrivalTime: '07:30', searchSequence: 1, ...patch },
});

/** Dua rect adjacent (shared edge pada +5 NM timur) — True Shared Boundary. */
function adjacentPair(patchA: Partial<IamsarMultiUnit['plan']> = {}, patchB: Partial<IamsarMultiUnit['plan']> = {}): IamsarMultiUnit[] {
  const centerA: LatLng = { lat: -4, lng: 118 };
  const centerB = upsDirect(centerA, 90, 10);
  return [
    unit('a1', 'fixed-wing-aircraft', { center: centerA, lengthNm: 10, widthNm: 4, prelimSnm: 1, searchSequence: 1, ...patchA }),
    unit('a2', 'helicopter', { center: centerB, lengthNm: 10, widthNm: 4, prelimSnm: 1, searchSequence: 2, ...patchB }),
  ];
}

/** Dua rect near-adjacent (gap 0,3 NM) — BUKAN shared boundary. */
function nearAdjacentPair(): IamsarMultiUnit[] {
  const centerA: LatLng = { lat: -4, lng: 118 };
  const centerB = upsDirect(centerA, 90, 10.3);
  return [
    unit('a1', 'fixed-wing-aircraft', { center: centerA, lengthNm: 10, widthNm: 4, prelimSnm: 1, searchSequence: 1 }),
    unit('a2', 'helicopter', { center: centerB, lengthNm: 10, widthNm: 4, prelimSnm: 1, searchSequence: 2 }),
  ];
}

const okAltitude = (u: IamsarMultiUnit, m: number) => ({ ...u.plan, searchAltitudeM: m });

describe('TEST C — Decision Engine (koreksi §5)', () => {
  it('C1: Visual Methods dengan visibilitas baik + separation OK → Recommended', () => {
    const units = adjacentPair({ searchAltitudeM: 600 }, { searchAltitudeM: 800, commenceTime: '08:10' });
    const result = computeDeconflictionOptions(units, { altitudeReference: 'MSL', visibility: 'good', acoAssigned: true });
    const visual = result.options.find((o) => o.method === 'visual')!;
    expect(visual.feasibility).toBe('available');
    expect(visual.recommendation).toBe('recommended');
    expect(visual.safety).toBe('clear');
    expect(visual.recommendationReasons.join(' ')).toContain('DIREKOMENDASIKAN');
  });

  it('C2: Visual Methods dengan visibilitas belum diketahui → Needs Data; tidak ada yang dipaksakan Recommended hanya dari asumsi', () => {
    const units = adjacentPair({ searchAltitudeM: 600 }, { searchAltitudeM: 800, commenceTime: '08:10' });
    const result = computeDeconflictionOptions(units, { altitudeReference: 'MSL', visibility: null, acoAssigned: false });
    const visual = result.options.find((o) => o.method === 'visual')!;
    expect(visual.feasibility).toBe('needs-data');
    expect(visual.recommendation).toBe('not-recommended');
    expect(visual.recommendationReasons.join(' ')).toContain('bukti tidak cukup');
  });

  it('C3: Visual Methods dengan kondisi tidak sesuai (visibilitas buruk) → Not Suitable', () => {
    const units = adjacentPair({ searchAltitudeM: 600 }, { searchAltitudeM: 800, commenceTime: '08:10' });
    const result = computeDeconflictionOptions(units, { altitudeReference: 'MSL', visibility: 'poor', acoAssigned: false });
    const visual = result.options.find((o) => o.method === 'visual')!;
    expect(visual.feasibility).toBe('not-suitable');
    expect(visual.recommendation).toBe('not-recommended');
  });

  it('C4: Flow Methods dengan CSP/Direction of Creep selaras → Recommended (kondisi visual moderate)', () => {
    const units = adjacentPair({ searchAltitudeM: 600 }, { searchAltitudeM: 800, commenceTime: '08:10' });
    const result = computeDeconflictionOptions(units, { altitudeReference: 'MSL', visibility: 'moderate', acoAssigned: true });
    const flow = result.options.find((o) => o.method === 'flow')!;
    expect(flow.feasibility).toBe('available');
    expect(flow.recommendation).toBe('recommended');
    expect(flow.config.flow!.aligned).toBe(true);
  });

  it('C5: Flow Methods dengan arah pencarian tidak selaras → Alternative (bukan Recommended)', () => {
    // Center +7 NM dengan orientation 0 (N–S): edge kolinear overlap → True
    // Shared Boundary (segmen bersama terhitung), tetapi Direction of Creep
    // 90° vs 0° → Flow tidak selaras.
    const centerA: LatLng = { lat: -4, lng: 118 };
    const units = [
      unit('a1', 'fixed-wing-aircraft', { center: centerA, lengthNm: 10, widthNm: 4, prelimSnm: 1, searchSequence: 1, searchAltitudeM: 600 }),
      unit('a2', 'helicopter', { center: upsDirect(centerA, 90, 7), lengthNm: 10, widthNm: 4, prelimSnm: 1, searchSequence: 2, orientationDeg: 0, searchAltitudeM: 800, commenceTime: '08:10' }),
    ];
    const result = computeDeconflictionOptions(units, { altitudeReference: 'MSL', visibility: 'moderate', acoAssigned: true });
    const flow = result.options.find((o) => o.method === 'flow')!;
    expect(flow.config.flow!.aligned).toBe(false);
    expect(flow.recommendation).toBe('alternative');
    expect(flow.recommendationReasons.join(' ')).toContain('belum selaras');
    // Coordination Zones menjadi rekomendasi utama (True Shared Boundary tersedia).
    const zones = result.options.find((o) => o.method === 'coordination-zones')!;
    expect(zones.feasibility).toBe('available');
    expect(zones.config.coordinationZones!.candidates.length).toBeGreaterThan(0);
  });

  it('C6: Coordination Zones dengan True Shared Boundary → kandidat zona valid (lebar 2 NM, ±1 NM per sisi)', () => {
    const units = adjacentPair();
    const result = computeDeconflictionOptions(units, { altitudeReference: 'MSL', visibility: null, acoAssigned: false });
    const zones = result.options.find((o) => o.method === 'coordination-zones')!;
    expect(zones.feasibility).toBe('available');
    expect(zones.config.coordinationZones!.widthNm).toBe(2);
    expect(zones.config.coordinationZones!.candidates[0].polygonValid).toBe(true);
    expect(zones.config.coordinationZones!.widthInterpretation).toContain('lebar TOTAL');
  });

  it('C7: Coordination Zones hanya dengan Near Adjacent → Not Suitable, TANPA polygon zona palsu', () => {
    const result = computeDeconflictionOptions(nearAdjacentPair(), { altitudeReference: 'MSL', visibility: null, acoAssigned: false });
    const zones = result.options.find((o) => o.method === 'coordination-zones')!;
    expect(zones.feasibility).toBe('not-suitable');
    expect(zones.config.coordinationZones!.candidates.length).toBe(0);
    expect(zones.reasons.join(' ')).toContain('Near Adjacent');
    expect(zones.reasons.join(' ')).toContain('TIDAK dihasilkan');
    // Flow tetap menilai adjacency (near-adjacent) dengan catatan review.
    const flow = result.options.find((o) => o.method === 'flow')!;
    expect(flow.reasons.join(' ')).toContain('Near Adjacent');
  });

  it('C8: No Fly Zones ketika pembatasan ketat diperlukan (visibilitas buruk) → Recommended + kewajiban penanganan area', () => {
    const units = adjacentPair({ searchAltitudeM: 600 }, { searchAltitudeM: 800, commenceTime: '08:10' });
    const result = computeDeconflictionOptions(units, { altitudeReference: 'MSL', visibility: 'poor', acoAssigned: true });
    const nofly = result.options.find((o) => o.method === 'no-fly-zones')!;
    expect(nofly.feasibility).toBe('available');
    expect(nofly.recommendation).toBe('recommended');
    expect(nofly.config.noFlyZones!.statuses).toContain('Active / No Flight Allowed');
    expect(nofly.config.noFlyZones!.statuses).toContain('Released for Search');
    expect(nofly.config.noFlyZones!.reminder).toContain('Restricted/Unsearched');
    // Zona memotong assigned area → safety findings wajib menyebut penanganan.
    expect(nofly.safetyFindings.join(' ')).toContain('rencana penanganan');
  });

  it('C9: No Fly Zone ketika kondisi tidak membutuhkan pembatasan → Alternative (BUKAN Not Recommended hanya karena restriktif)', () => {
    const units = adjacentPair({ searchAltitudeM: 600 }, { searchAltitudeM: 800, commenceTime: '08:10' });
    const result = computeDeconflictionOptions(units, { altitudeReference: 'MSL', visibility: 'good', acoAssigned: true });
    const nofly = result.options.find((o) => o.method === 'no-fly-zones')!;
    expect(nofly.feasibility).toBe('available');
    expect(nofly.recommendation).toBe('alternative');
    expect(nofly.recommendationReasons.join(' ')).toContain('bukan');
  });

  it('C10: data belum lengkap (geometri kosong) → TIDAK ADA opsi Recommended', () => {
    const units = [
      unit('a1', 'fixed-wing-aircraft', { center: null, lengthNm: 0, widthNm: 0 }),
      unit('a2', 'helicopter', { center: null, lengthNm: 0, widthNm: 0 }),
    ];
    const result = computeDeconflictionOptions(units, { altitudeReference: 'MSL', visibility: null, acoAssigned: false });
    const recommended = result.options.filter((o) => o.recommendation === 'recommended');
    expect(recommended.length).toBe(0);
    expect(result.options.every((o) => o.recommendation === 'not-recommended')).toBe(true);
  });

  it('C11: sistem tidak mengarang scoring/threshold IAMSAR — audit eksplisit; satu rekomendasi utama hanya bila bukti cukup', () => {
    const units = adjacentPair({ searchAltitudeM: 600 }, { searchAltitudeM: 800, commenceTime: '08:10' });
    const result = computeDeconflictionOptions(units, { altitudeReference: 'MSL', visibility: 'good', acoAssigned: true });
    for (const option of result.options) {
      expect(option.audit.scoringLabel).toContain('bukan formula IAMSAR');
      expect(option.audit.decisionInputs.length).toBeGreaterThan(0);
    }
    const recommended = result.options.filter((o) => o.recommendation === 'recommended');
    expect(recommended.length).toBe(1);
    // Empat opsi tetap tersedia untuk perbandingan dan pilihan planner.
    expect(result.options.map((o) => o.method).sort()).toEqual(['coordination-zones', 'flow', 'no-fly-zones', 'visual']);
    // Tidak ada konstanta threshold cuaca/visibilitas IAMSAR yang diekspos —
    // satu-satunya input kondisi adalah pilihan planner (visibility).
    for (const method of ['visual', 'flow', 'coordination-zones', 'no-fly-zones'] as IamsarDeconflictionMethod[]) {
      const option = result.options.find((o) => o.method === method)!;
      expect(option.feasibility).toBeDefined();
      expect(Array.isArray(option.safetyFindings)).toBe(true);
    }
  });
});
