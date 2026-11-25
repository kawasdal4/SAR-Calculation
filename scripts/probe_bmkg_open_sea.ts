/**
 * Probe: apakah API terbuka BMKG (prakiraan-cuaca) memberi data angin
 * untuk koordinat LAUT (titik datum MC biasanya di tengah laut)?
 * Uji beberapa titik laut Indonesia + cetak jarak desa terdekat tercakup.
 */
import { resolveBmkgSurfaceWind, pickBmkgHour } from '../src/app/api/weather/surface-wind/bmkg';

const POINTS: Array<{ name: string; lat: number; lng: number }> = [
  { name: 'Laut Jawa (dekat Surabaya)', lat: -5.5, lng: 112.3 },
  { name: 'Selat Makassar', lat: -3.5, lng: 118.0 },
  { name: 'Laut Banda', lat: -5.0, lng: 128.5 },
];

const now = Date.now();
for (const p of POINTS) {
  console.log(`\n=== ${p.name} (${p.lat}, ${p.lng}) ===`);
  try {
    const fc = await resolveBmkgSurfaceWind(p.lat, p.lng);
    if (!fc) {
      console.log('  → null (BMKG tidak mencakup / rate-limited)');
      continue;
    }
    const loc = fc.location;
    console.log(
      `  → desa ${loc.desa}, kec ${loc.kecamatan}, ${loc.kotkab}, ${loc.provinsi}` +
        ` adm4=${loc.adm4} jarak=${loc.distanceKm} km, entri=${fc.entries.length}, analysisDate=${fc.analysisDate}`,
    );
    const first = fc.entries[0];
    const last = fc.entries[fc.entries.length - 1];
    console.log(`  rentang: ${first.hourKey} … ${last.hourKey} (UTC)`);
    // contoh pick untuk 3 jam: sekarang, +6h, +30h
    for (const off of [0, 6, 30]) {
      const t = now + off * 3600_000;
      const d = new Date(t);
      const hk = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}T${String(d.getUTCHours()).padStart(2, '0')}`;
      const e = pickBmkgHour(fc, hk);
      console.log(
        `  jam ${hk}: ${e ? `wd=${e.wdDeg}° ws=${e.wsKmh} km/h vs=${e.vsKm ?? '-'}` : 'TIDAK ADA'}`,
      );
    }
  } catch (err) {
    console.log(`  ERROR: ${err instanceof Error ? err.message : err}`);
  }
}
