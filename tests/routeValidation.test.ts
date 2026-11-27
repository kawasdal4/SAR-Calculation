/**
 * TEST B (WAJIB) — Validasi Route Kapal Evakuasi (koreksi terarah §4).
 * Expected: validasi LineString PENUH (bukan midpoint); Transit / On-Scene
 * Support / Evacuation dibedakan; segmen keluar dilaporkan eksplisit.
 */

import { describe, expect, it } from 'bun:test';
import { upsDirect } from '../src/lib/sar/upsGeodesic';
import type { LatLng } from '../src/lib/sar/geo';
import { validateIamsarRoute, type IamsarRouteReferenceArea } from '../src/methods/iamsar/routeValidation';

/** Rectangle geodesik (area referensi) berpusat di (118,-4): halfEast × halfNorth NM. */
function rectAt(center: LatLng, halfEastNm: number, halfNorthNm: number): LatLng[] {
  return [
    upsDirect(upsDirect(center, 90, halfEastNm), 0, halfNorthNm),
    upsDirect(upsDirect(center, 90, halfEastNm), 180, halfNorthNm),
    upsDirect(upsDirect(center, 270, halfEastNm), 180, halfNorthNm),
    upsDirect(upsDirect(center, 270, halfEastNm), 0, halfNorthNm),
  ];
}

function overallRect(): LatLng[] {
  return rectAt({ lat: -4, lng: 118 }, 15, 10);
}

const at = (eastNm: number, northNm: number): LatLng => upsDirect(upsDirect({ lat: -4, lng: 118 }, 90, eastNm), 0, northNm);

const reference: IamsarRouteReferenceArea[] = [{ id: 'overall', label: 'Overall Search Area', polygon: overallRect() }];

describe('TEST B — Validasi Route (koreksi §4)', () => {
  it('B1: seluruh route di dalam area referensi → Valid (validasi LineString penuh)', () => {
    const route = [at(-2, -1), at(2, -1), at(2, 1), at(-2, 1)];
    const result = validateIamsarRoute(route, 'on-scene-support', reference);
    expect(result.status).toBe('valid');
    expect(result.outsidePortions.length).toBe(0);
    expect(result.insideLengthNm).toBeCloseTo(result.totalLengthNm, 6);
  });

  it('B2: midpoint di dalam tetapi sebagian segmen keluar → Needs Planner Review (bukan valid!)', () => {
    // Start & end di dalam; jalur menyelam keluar batas selatan (lat < -14) dan
    // kembali. Titik tengah rute berada di dalam polygon — midpoint-only check
    // lama akan salah menyatakan valid.
    const route = [at(12, -4), at(14, -18), at(12, -4)];
    const result = validateIamsarRoute(route, 'on-scene-support', reference);
    expect(result.status).toBe('needs-planner-review');
    expect(result.outsidePortions.length).toBeGreaterThan(0);
    expect(result.outsidePortions.some((p) => p.classification === 'interior-violation')).toBe(true);
    expect(result.outsideLengthNm).toBeGreaterThan(1);
  });

  it('B3: segmen keluar melalui sisi polygon — lokasi & panjang potongan dilaporkan', () => {
    const route = [at(12, -4), at(20, -4)]; // menembus batas timur (lng 133)
    const result = validateIamsarRoute(route, 'on-scene-support', reference);
    expect(result.status).toBe('needs-planner-review');
    const portion = result.outsidePortions[0];
    expect(portion.lengthNm).toBeGreaterThan(4); // sisa di luar batas timur
    expect(portion.exitBoundary).not.toBeNull();
    expect(portion.areaLabel).toBe('Overall Search Area');
  });

  it('B4: route dengan beberapa titik belok di dalam → Valid', () => {
    const route = [at(-5, -3), at(0, -3), at(0, 0), at(5, 0), at(5, -3), at(-5, -3)];
    const result = validateIamsarRoute(route, 'on-scene-support', reference);
    expect(result.status).toBe('valid');
  });

  it('B5: Transit Route di luar Search Area secara sah → Valid (tidak wajib di dalam area)', () => {
    const route = [at(40, 30), at(60, 40)]; // jauh di luar overall
    const result = validateIamsarRoute(route, 'transit', reference);
    expect(result.status).toBe('valid');
    expect(result.infoNotes.length).toBeGreaterThan(0);
    expect(result.reasons.join(' ')).toContain('tidak wajib berada di dalam Search Area');
  });

  it('B6: On-Scene Support Route di dalam corridor yang ditetapkan → Valid terhadap corridor', () => {
    // Corridor sempit sepanjang lat -4 (lebar 2 NM, panjang 20 NM).
    const corridor = rectAt(at(0, 0), 10, 1);
    const route = [at(-8, 0), at(8, 0)];
    const result = validateIamsarRoute(route, 'on-scene-support', [{ id: 'corridor', label: 'Corridor planner', polygon: corridor }]);
    expect(result.status).toBe('valid');
  });

  it('B7: Evacuation Route dengan endpoint pickup di luar Search Sub-area → endpoint-exception eksplisit', () => {
    // Sub-area 10×4 di (118,-4). Pickup di luar sub-area (7 NM ke timur dari
    // pusat = 2 NM di luar tepi timur sub-area), interior menuju pusat sub-area.
    const subRect = rectAt({ lat: -4, lng: 118 }, 5, 2);
    const pickup = upsDirect({ lat: -4, lng: 118 }, 90, 7); // 2 NM di luar tepi timur sub-area
    const inside = upsDirect({ lat: -4, lng: 118 }, 90, 2);
    const route = [pickup, inside];
    const undeclared = validateIamsarRoute(route, 'evacuation', [{ id: 'sub', label: 'Search Sub-area A', polygon: subRect }]);
    expect(undeclared.status).toBe('needs-planner-review');
    expect(undeclared.outsidePortions.some((p) => p.classification === 'endpoint-exception')).toBe(true);
    expect(undeclared.reasons.join(' ')).toContain('endpoint-exception');
    // Setelah planner MENYATAKAN pengecualian → Valid, potongan tetap dilaporkan.
    const declared = validateIamsarRoute(route, 'evacuation', [{ id: 'sub', label: 'Search Sub-area A', polygon: subRect }], { declaredEndpointException: true });
    expect(declared.status).toBe('valid');
    expect(declared.outsidePortions.some((p) => p.classification === 'endpoint-exception')).toBe(true);
    expect(declared.reasons.join(' ')).toContain('DINYATAKAN');
  });

  it('B8: Invalid LineString (satu titik / NaN / segmen nol panjang) → Invalid Geometry', () => {
    expect(validateIamsarRoute([at(0, 0)], 'on-scene-support', reference).status).toBe('invalid-geometry');
    const nanRoute: LatLng[] = [{ lat: Number.NaN, lng: 118 }, { lat: -4, lng: 118.1 }];
    expect(validateIamsarRoute(nanRoute, 'on-scene-support', reference).status).toBe('invalid-geometry');
    const zeroSeg: LatLng[] = [at(0, 0), at(0, 0), at(1, 0)];
    expect(validateIamsarRoute(zeroSeg, 'on-scene-support', reference).status).toBe('invalid-geometry');
  });

  it('B9: area referensi belum tersedia → Not Evaluated (bukan valid, bukan gagal)', () => {
    const result = validateIamsarRoute([at(0, 0), at(1, 0)], 'on-scene-support', [
      { id: 'overall', label: 'Overall Search Area', polygon: null },
    ]);
    expect(result.status).toBe('not-evaluated');
    expect(result.perArea[0].evaluated).toBe(false);
  });

  it('B10: disclaimer keselamatan navigasi selalu ada; tidak ada klaim aman navigasi', () => {
    const result = validateIamsarRoute([at(0, 0), at(1, 0)], 'transit', reference);
    expect(result.navigationDisclaimer).toContain('bukan keselamatan navigasi');
    expect(result.navigationDisclaimer).toContain('Suggested Route');
  });
});
