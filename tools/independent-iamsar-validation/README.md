# Independent IAMSAR Validation Harness

Alat validasi independen untuk profil IAMSAR — TIDAK mengimpor kode produksi;
membandingkan ekspor produksi terhadap engine referensi Python (standard
library only, WGS-84 Vincenty direct/inverse).

## Alur

```bash
# 1. Ekspor output produksi (PS fixtures, topologi area, CSC, Appendix Q):
bun tools/independent-iamsar-validation/export.ts

# 2. Suite test independen (12 test):
cd tools/independent-iamsar-validation && python3 -m unittest test_independent_validation -v

# 3. Regenerate VALIDATION_REPORT.md + GEOMETRY_DIAGNOSTICS.json + APPENDIX_Q_REGISTRY.json:
cd tools/independent-iamsar-validation && python3 report.py
```

## Model geospasial yang dideklarasikan

Produksi kini memakai satu engine geodesik terdokumentasi
(`src/lib/sar/geodesic.ts`): WGS-84 (EPSG:4326), ellipsoid
a=6378137/1f=298.257223563, Vincenty direct/inverse, NM=1852 m. Geometri
lokal untuk pengukuran topologi = Azimuthal Equidistant dalam koordinat
polar geodesik per pusat operasi (identik definisi dengan `plane()` di
`reference.py`). Proyeksi peta hanya presentasi — zoom/pan tidak pernah
mengubah geometri; track spacing tidak pernah dihitung dari piksel.

## Status (lihat VALIDATION_REPORT.md)

Gate pembanding perangkat lunak: 0.0002 NM (koordinat/jarak), 1e-6 deg
(bearing), 1e-6 NM2 (luas) — BUKAN toleransi navigasi/ketentuan IAMSAR.
Status yang dipakai: PASS / FAIL / REVIEW_REQUIRED / NOT_VALIDATED /
THEORETICAL_ONLY / OPERATIONAL_VALIDATION_PENDING. Laporan tidak pernah
mengeluarkan klaim SAFE atau siap deployment.

Laporan tambahan: `E2E_WIRING_REPORT.md` (bukti wiring end-to-end melalui
mekanisme persistensi aktual).
