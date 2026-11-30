/**
 * Test solusi track spacing (S) dari referensi IAMSAR Manual — permintaan
 * operator: S tidak menyusahkan user; nilai dari Tabel App. N (Wu × fw × fv =
 * W) → So = W/Co (EA baris 9) → pilihan nearest assignable (EA baris 10);
 * S + jarak transit S go/S back (lembar EST) → TSF → OSE → Zta.
 */
import { describe, expect, test } from 'bun:test';
import {
  metersFromFt,
  resolveIamsarTrackSpacing,
  resolveIamsarTrackSpacingFacility,
} from '../../src/methods/iamsar/iamsarTrackSpacing';
import { buildIamsarAutoFillSuggestions, pickIamsarAltitudeForLookup, type IamsarAutoFillAssetEntry } from '../../src/methods/iamsar/decisionAutoFill';
import { computeEstMaritimeWorksheet } from '../../src/methods/iamsar/estWorksheet';
import { emptyAssetPatternPlan } from '../../src/methods/iamsar/assetPattern';
import type { SruAssetInput } from '../../src/lib/sar/assetAllocation';
import type { IamsarFormStore } from '../../src/lib/sar/iamsarFormState';
import type { IamsarEngineResults } from '../../src/methods/iamsar/forms/types';

const ENV = {
  objectText: 'life raft kapasitas 6 orang',
  visibilityNm: 5,
  weatherBand: 'calm' as const,
};

const vesselInput = {
  facilityId: 'a1',
  name: 'KN SAR Drupada',
  domain: 'laut' as const,
  assetType: 'rescue-vessel',
  searchSpeedKts: 15,
  altitudeFt: null,
  coNm: 0.3,
  authoritativeWNm: null,
  eaColumn: 1,
  currentSNm: null,
};

describe('resolveIamsarTrackSpacingFacility — rantai App. N → So → pilihan S', () => {
  test('kapal: W = Wu × fw (fv=1.0), So = W/Co, rekomendasi = nearest assignable 0,5 NM', () => {
    const f = resolveIamsarTrackSpacingFacility(ENV, vesselInput);
    expect(f.wuNm).not.toBeNull();
    expect(f.fwNm).not.toBeNull();
    // fv kapal = 1.0 (App. L-3 AT-18) → W = Wu × fw persis.
    expect(f.wNm).toBeCloseTo(f.wuNm! * f.fwNm!, 9);
    expect(f.soNm).not.toBeNull();
    expect(f.soNm).toBeCloseTo(f.wNm! / 0.3, 9);
    // Pilihan nearest assignable 0,5 NM ada dan menjadi rekomendasi sistem.
    const half = f.choices.find((c) => c.kind === 'nearest-assignable-05');
    expect(half).toBeDefined();
    expect(half!.valueNm).toBe(Math.round(f.soNm! * 2) / 2);
    expect(f.recommendedNm).toBe(half!.valueNm);
    // Setiap pilihan membawa referensi IAMSAR (bukan angka rekaan).
    for (const choice of f.choices) {
      expect(choice.reference).toContain('IAMSAR');
      expect(choice.reason.length).toBeGreaterThan(10);
    }
  });

  test('fail-closed: objek/visibilitas tidak dikenal → tanpa pilihan, tanpa angka rekaan', () => {
    const f = resolveIamsarTrackSpacingFacility(
      { objectText: 'objek tidak dikenal sama sekali', visibilityNm: null, weatherBand: null },
      vesselInput,
    );
    expect(f.choices).toEqual([]);
    expect(f.recommendedNm).toBeNull();
    expect(f.errors.length).toBeGreaterThan(0);
  });

  test('fail-closed: platform tidak dikenal → error, tanpa pilihan', () => {
    const f = resolveIamsarTrackSpacingFacility(ENV, { ...vesselInput, assetType: 'jenis-tak-terdaftar' });
    expect(f.choices).toEqual([]);
    expect(f.recommendedNm).toBeNull();
    expect(f.errors.join(' ')).toContain('fail-closed');
  });

  test('udara tanpa altitude: needsAltitude + alternatif baris tabel N-5/N-6 (500/1000/2000 ft)', () => {
    const f = resolveIamsarTrackSpacingFacility(ENV, {
      ...vesselInput,
      facilityId: 'h1',
      name: 'HR-3604',
      domain: 'udara',
      assetType: 'helicopter',
      searchSpeedKts: 90,
      eaColumn: 2,
    });
    expect(f.needsAltitude).toBe(true);
    expect(f.altitudeAlternatives.map((a) => a.altitudeFt)).toEqual([500, 1000, 2000]);
    // Konversi ft → m baris tabel (1 ft = 0.3048 m).
    expect(metersFromFt(500)).toBe(152);
    expect(metersFromFt(2000)).toBe(610);
    // Setiap baris altitude menghasilkan W dan pilihan S tersendiri.
    for (const alt of f.altitudeAlternatives) {
      expect(alt.wNm).not.toBeNull();
      expect(alt.recommendedNm).not.toBeNull();
    }
    const pick = pickIamsarAltitudeForLookup(f);
    expect(pick).not.toBeNull();
    expect(pick!.recommendedNm).not.toBeNull();
  });

  test('W authoritative (Zta baris 12) menang; So = W/Co', () => {
    const f = resolveIamsarTrackSpacingFacility(ENV, { ...vesselInput, authoritativeWNm: 1.6, coNm: 0.4 });
    expect(f.wFromZta).toBe(true);
    expect(f.wNm).toBe(1.6);
    expect(f.soNm).toBeCloseTo(4, 9);
    expect(f.recommendedNm).toBe(4);
    expect(f.errors.join(' ')).not.toContain('Co');
  });

  test('resolveIamsarTrackSpacing: multi fasilitas mempertahankan kolom EA masing-masing', () => {
    const list = resolveIamsarTrackSpacing(ENV, [
      vesselInput,
      { ...vesselInput, facilityId: 'a2', name: 'HR-3604', domain: 'udara', assetType: 'helicopter', searchSpeedKts: 90, eaColumn: 2 },
    ]);
    expect(list.length).toBe(2);
    expect(list[0].eaColumn).toBe(1);
    expect(list[1].eaColumn).toBe(2);
  });
});

describe('buildIamsarAutoFillSuggestions — saran S + patch sweepWidth aset', () => {
  const asset: SruAssetInput = {
    id: 'a1', name: 'KN SAR Drupada', type: 'rescue-vessel',
    homeBaseName: 'Dermaga Banten', homeBasePos: { lat: -6.85, lng: 105.3 },
    transitSpeedKts: 20, searchSpeedKts: 15, enduranceHours: 50, sweepWidthNm: 0,
  };
  const plan = emptyAssetPatternPlan('a1');
  plan.eaColumn = 1;
  const entries: IamsarAutoFillAssetEntry[] = [{ asset, plan, domain: 'laut', depTime: '' }];
  const store = {
    values: {
      'id.searchObject': 'life raft kapasitas 6 orang',
      'zta.visNm': '5',
      'zta.weather': 'calm',
    },
  } as unknown as IamsarFormStore;
  const results = { datum: null, datumInput: null, ea: { co: 0.3 } } as unknown as IamsarEngineResults;

  test('saran ea.c1.s dari tabel App. N + patch sweepWidthNm aset (hanya bila kosong)', () => {
    const out = buildIamsarAutoFillSuggestions({
      store, results, entries, persistCsp: null, persistExit: null,
      operationGroupConfigured: true, coordinatedMethod: '',
    });
    const sSuggestion = out.decisions.find((d) => d.key === 'ea.c1.s');
    expect(sSuggestion).toBeDefined();
    expect(Number(sSuggestion!.value)).toBeGreaterThan(0);
    expect(sSuggestion!.reference).toContain('IAMSAR');
    const sweepPatch = out.assetPatches.find((p) => p.assetId === 'a1' && p.patch.sweepWidthNm != null);
    expect(sweepPatch).toBeDefined();
    expect(sweepPatch!.patch.sweepWidthNm).toBe(sSuggestion ? Number(sSuggestion.value) : expect.any(Number));
  });

  test('planner sudah mengisi S → TIDAK ada saran/patch (nilai planner menang)', () => {
    const storeFilled = {
      values: { ...store.values, 'ea.c1.s': '2.5' },
    } as unknown as IamsarFormStore;
    const assetFilled: SruAssetInput = { ...asset, sweepWidthNm: 2.5 };
    const out = buildIamsarAutoFillSuggestions({
      store: storeFilled,
      results,
      entries: [{ asset: assetFilled, plan, domain: 'laut', depTime: '' }],
      persistCsp: null, persistExit: null,
      operationGroupConfigured: true, coordinatedMethod: '',
    });
    expect(out.decisions.find((d) => d.key === 'ea.c1.s')).toBeUndefined();
    expect(out.assetPatches.find((p) => p.assetId === 'a1' && p.patch.sweepWidthNm != null)).toBeUndefined();
  });
});

describe('rantai S → Alokasi Aset (S go/S back) → TSF → OSE → A', () => {
  test('S pilihan tabel → transit go/back terhitung → OSE positif → A = (OSE/60) × V × S', () => {
    const sNm = 2; // hasil pilihan chip nearest assignable
    const asset: SruAssetInput = {
      id: 'a1', name: 'KN SAR Drupada', type: 'rescue-vessel',
      homeBaseName: 'Dermaga Banten', homeBasePos: { lat: -6.8458, lng: 105.2667 },
      transitSpeedKts: 20, searchSpeedKts: 15, enduranceHours: 50, sweepWidthNm: sNm,
    };
    const csp = { lat: -6.87, lng: 105.25 };
    const exit = { lat: -6.88, lng: 105.27 };
    const est = computeEstMaritimeWorksheet(asset, csp, exit, 100, {
      goFrom: asset.homeBasePos,
      backTo: asset.homeBasePos,
    });
    // S go / S back (jarak transit, lembar EST H11/H12) terhitung dari geometri.
    expect(est.transitGoDistanceNm).toBeGreaterThan(0);
    expect(est.transitBackDistanceNm).toBeGreaterThan(0);
    // TSF laut = Tr Go + Tr Back; OSE = endurance − TSF.
    expect(est.tsfMinutes).not.toBeNull();
    expect(est.tsfMinutes!).toBeCloseTo((est.transitGoHours + est.transitBackHours) * 60, 6);
    expect(est.oseMinutes).not.toBeNull();
    expect(est.oseMinutes!).toBeGreaterThan(0);
    // A = (OSE/60) × V cari × S — S dari pilihan tabel IAMSAR.
    expect(est.sweepAreaNm2).toBeCloseTo((est.oseMinutes! / 60) * 15 * sNm, 6);
  });
});
