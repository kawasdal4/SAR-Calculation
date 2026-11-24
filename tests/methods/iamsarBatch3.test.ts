/**
 * BATCH 3 — mode "area" berlabel Application rule + keputusan media
 * (plotMediaDomain — resolusi audit A.5).
 *
 * Kontrak yang dikunci:
 *  1. plotMediaDomain = keputusan TERCATAT 'vector-computed' (bukan default
 *     diam-diam) + atribusi wajib + provenance 'Planner decision'.
 *  2. buildIamsarAreaScene: layer area berlabel 'Application rule: rumus
 *     tercetak L-8'; corner points CP-1…4 (engine sapL23, WGS-84); layer
 *     atribusi media WAJIB ada di setiap scene.
 *  3. Penolakan jujur: tanpa datum / area belum lengkap / orientasi bukan
 *     keputusan operator → scene DITOLAK (tanpa nilai rekaan, tanpa default).
 *  4. Integrasi: hasil EA (Batch 2) → panjang/lebar area → scene 4 sudut.
 */
import { describe, expect, test } from 'bun:test';
import {
  AREA_APPLICATION_RULE_LABEL,
  buildIamsarAreaScene,
  iamsarAreaSceneCenter,
} from '../../src/methods/iamsar/areaSceneL';
import {
  IAMSAR_PLOT_MEDIA_DOMAIN,
  IAMSAR_PLOT_MEDIA_LABEL,
  plotMediaAttribution,
} from '../../src/methods/iamsar/plotMediaDomain';
import { upsInverse } from '../../src/lib/sar/upsGeodesic';
import { buildIamsarResults, formStoreFromValues } from '../../src/lib/sar/iamsarFormState';
import { IAMSAR_WS1_DEFAULTS } from '../../src/lib/sar/iamsarWs1State';

const close = (a: number, b: number, tol = 0.05) => Math.abs(a - b) <= tol;

describe('B3 — keputusan media (plotMediaDomain, resolusi audit A.5)', () => {
  test('domain = vector-computed (tercatat, bukan silent default)', () => {
    expect(IAMSAR_PLOT_MEDIA_DOMAIN).toBe('vector-computed');
    const a = plotMediaAttribution();
    expect(a.domain).toBe('vector-computed');
    expect(a.provenance).toBe('Planner decision');
    expect(IAMSAR_PLOT_MEDIA_LABEL).toContain('Bukan peta laut resmi');
    expect(IAMSAR_PLOT_MEDIA_LABEL).toContain('tanpa basemap pihak ketiga');
    expect(IAMSAR_PLOT_MEDIA_LABEL).toContain('chart kertas');
  });
});

describe('B3 — buildIamsarAreaScene (mode area, label Application rule)', () => {
  const datum = { lat: 37.25, lng: -65.5 };
  const datumRight = { lat: 37.1, lng: -64.9 };

  test('label layer area = Application rule (rumus tercetak L-8); atribusi media wajib', () => {
    const scene = buildIamsarAreaScene({
      datumLeft: datum,
      area: { lengthNm: 20, widthNm: 10, orientationDegT: 90 },
      designation: 'A-1',
    });
    const areaLayer = scene.layers.find((l) => l.id === 'iamsar:area-l');
    expect(areaLayer).toBeDefined();
    expect(AREA_APPLICATION_RULE_LABEL).toContain('Application rule');
    expect(areaLayer!.items[0]).toMatchObject({ lengthNm: 20, widthNm: 10, orientationDeg: 90 });
    const cpLayer = scene.layers.find((l) => l.id === 'iamsar:corner-points');
    expect(cpLayer!.items.map((it) => (it as { label: string }).label)).toEqual(['CP-1', 'CP-2', 'CP-3', 'CP-4']);
    expect(scene.layers.find((l) => l.id === 'iamsar:media-note')).toBeDefined();
    expect(scene.layers.some((l) => l.items.some((it) => 'label' in it && it.label === IAMSAR_PLOT_MEDIA_LABEL))).toBe(true);
  });

  test('geometri sudut: orientasi 90°, 20×10 → CP di ±10 NM timur/barat, ±5 NM utara/selatan', () => {
    const scene = buildIamsarAreaScene({
      datumLeft: datum,
      area: { lengthNm: 20, widthNm: 10, orientationDegT: 90 },
    });
    const cp = scene.layers.find((l) => l.id === 'iamsar:corner-points')!;
    const inv = cp.items.map((it) => upsInverse(datum, (it as { position: typeof datum }).position));
    for (const x of inv) {
      expect(close(x.distanceNm, Math.sqrt(10 * 10 + 5 * 5), 0.02)).toBe(true); // 11.1803
    }
    // CP-1 timur-laut (≈63.4°T), CP-3 barat-daya (≈243.4°T)
    expect(close(inv[0].bearingDeg, 63.4, 0.2)).toBe(true);
    expect(close(inv[2].bearingDeg, 243.4, 0.2)).toBe(true);
  });

  test('pusat efektif: titik tengah dua datum (leeway) tanpa pusat eksplisit', () => {
    const c = iamsarAreaSceneCenter({ datumLeft: datum, datumRight });
    expect(close(c.lat, (datum.lat + datumRight.lat) / 2, 1e-9)).toBe(true);
    expect(close(c.lng, (datum.lng + datumRight.lng) / 2, 1e-9)).toBe(true);
  });

  test('scene points-only (EA generalized — sub-area digambar di chart kertas)', () => {
    const scene = buildIamsarAreaScene({ datumLeft: datum });
    expect(scene.layers.find((l) => l.id === 'iamsar:area-l')).toBeUndefined();
    expect(scene.layers.find((l) => l.id === 'iamsar:datum')).toBeDefined();
    expect(scene.layers.find((l) => l.id === 'iamsar:media-note')).toBeDefined();
  });

  test('penolakan jujur: tanpa datum; area belum lengkap; orientasi bukan keputusan operator', () => {
    expect(() => buildIamsarAreaScene({})).toThrow(/minimal satu datum/);
    expect(() =>
      buildIamsarAreaScene({ datumLeft: datum, area: { lengthNm: 0, widthNm: 10, orientationDegT: 90 } }),
    ).toThrow(/belum lengkap/);
    expect(() =>
      buildIamsarAreaScene({ datumLeft: datum, area: { lengthNm: 20, widthNm: 10, orientationDegT: Number.NaN } }),
    ).toThrow(/keputusan operator/);
  });

  test('integrasi Batch 2 → scene: hasil EA (panjang/lebar) membangun 4 sudut', () => {
    const v: Record<string, string> = { ...IAMSAR_WS1_DEFAULTS };
    v['zta.c1.r3'] = '90'; v['zta.c1.r4'] = '6'; v['zta.c1.r5'] = '8';
    v['zta.c1.r8'] = '3'; v['zta.c1.r9'] = '0.8'; v['zta.c1.r10'] = '0.9'; v['zta.c1.r11'] = '0.9';
    v['ea.leftLat'] = '37-48.7'; v['ea.leftLng'] = '065-26.3';
    v['ea.datumKind'] = 'point'; v['ea.fsMode'] = 'normal';
    v['ea.c1.s'] = '2';
    v['ea.orientation'] = '090';
    const store = formStoreFromValues(v);
    const results = buildIamsarResults(store);
    expect(results.ea!.lengthNm).toBeGreaterThan(0);
    expect(results.ea!.widthNm).toBeGreaterThan(0);
    const scene = buildIamsarAreaScene({
      datumLeft: { lat: 37.8117, lng: -65.4383 },
      area: { lengthNm: results.ea!.lengthNm, widthNm: results.ea!.widthNm, orientationDegT: 90 },
    });
    expect(scene.layers.find((l) => l.id === 'iamsar:corner-points')!.items.length).toBe(4);
  });
});
