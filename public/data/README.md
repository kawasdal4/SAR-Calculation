# Worksheet 4 MEF data

Generate `mef_60min.geojson`, `mef_30min.geojson`, and `mef_15min.geojson` with `python build_mef.py`. Test around Mamuju first:

```powershell
python build_mef.py --bbox 117 -4 120 0 --out public/data
```

After reviewing the regional layer, generate the full Indonesia bounding box:

```powershell
python build_mef.py --out public/data
```

The client fetches these static files only when the MEF layer is enabled. See [`docs/worksheet4-onc-overlays.md`](../../docs/worksheet4-onc-overlays.md) for data source attribution and limitations. Do not store raw DEM tiles in this directory.

## land-polys.json — polygon darat (deteksi laut/darat search pattern)

`land-polys.json` dipakai modul `src/lib/sar/seaLandDetection.ts` untuk deteksi
otomatis laut/darat dari koordinat search pattern (permintaan operator: bila
SRU hanya mencari di laut, Worksheet 3 darat tidak perlu diisi).

- Sumber: Natural Earth 50m Land (public domain) — geojson ne_50m_land.
- Isi: 1.358 ring (outer+hole diratakan; presisi 2 desimal; ring < ±11 km
  dibuang) — tes titik pakai parity genap-ganjil global.
- Di-fetch client sekali (cache modul) hanya saat profil AusSAR menghitung
  search pattern; tidak masuk bundle JS.
