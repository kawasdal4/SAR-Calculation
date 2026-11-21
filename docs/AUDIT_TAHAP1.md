# AUDIT TAHAP 1 — Inventaris Kode SAR Calculator (basis Refactor Dua Profil)

> Disusun 21 November 2026 dari audit 3 jalur (logika metode, tab/referensi,
> peta/UPS). Semua path relatif ke `src/`. Tujuan: dasar refactor Tahap 3
> (AusSAR identik + IAMSAR kerangka) dan persetujuan struktur profil.

## 1. INVENTARIS METODE

### 1a. SPESIFIK AusSAR / National SAR Manual / praktik Basarnas
| # | Bagian | Lokasi | Sumber nilai |
| --- | --- | --- | --- |
| 1 | Leeway 51 objek (Tabel I-1/I-2) | `lib/sar/sarCalculations.ts:488-929` | AusSAR App. I |
| 2 | Sweep width udara/kapal (I-3..I-6) | `lib/sar/wscPodTables.ts:34-105` | AusSAR App. I |
| 3 | `fw` (I-7) — catatan eksplisit "berbeda dari IAMSAR" | `wscPodTables.ts:118-131`, `manualTables.ts:84` | AusSAR |
| 4 | `fs` (I-8) + Wu darat (I-9/I-10) | `wscPodTables.ts:76-88,163-171`, `landSearchTables.ts:21-46` | AusSAR |
| 5 | POD polinomial derajat-6 (Figure I-12, pencarian 1-5) | `wscPodTables.ts:182-207` | fit Excel pemilik (kurva AusSAR) |
| 6 | WC coef 0.036 + divergensi 30°/±10° lat (Figure I-1) | `sarCalculations.ts:424-432`, `datumWs1.ts:45-57` | UNVERIFIED (registry `referenceTables.ts:97-102`) |
| 7 | Panduan Datum WS1 (De=[deL+deR+LR]/2, de=12.5%, fs Tabel 4.2, area πR²+4R²) | `datumWs1.ts:287-453` | NSM Bab 4 §4.7-4.8 (Basarnas) |
| 8 | Jendela observasi BMKG 6h/3h, waktu Basarnas WIB/WITA/WIT | `lib/sar/aswTime.ts` | praktik Basarnas |
| 9 | Intercept (head-on/overtaking/beam-on) | `lib/sar/interceptCalculations.ts` | Diklat Basarnas |
| 10 | RENOPS/Briefing/Debriefing, bank soal | `lib/sar/dataBank.ts`, `fillForm.ts` | format Basarnas |
| 11 | **UNCORRECTED_SWEEP_WIDTHS ad-hoc + weather/velocityCorrection** | `sarCalculations.ts:1388-1465` | **provenance MISSING** (bukan kedua manual) |
| 12 | Fatigue 0.9, pembulatan S 0.5/0.25, PIW×4 | `wscPodTables.ts:300-326` | konvensi app (registry: UNVERIFIED) |

### 1b. GENERIK (netral metode — dipakai kedua profil)
- **Vektor/geodesi**: `sarCalculations.ts:22-137` (normalisasi, UV, Haversine R=3440.065 NM, project, rectangleCorners); `datumWs1.ts:68-162`; **Vincenty WGS-84 lengkap sudah ada** di `lib/sar/upsGeodesic.ts` (direct+inverse, dipakai UPSPlotter). ⚠️ Dua implementasi geodesi paralel (bola vs WGS-84) dengan radius beda.
- **Formula identik kedua manual**: computeASW, computeAWA (bobot kft), computeTWC (RSS), computeE=√(X²+De²+Y²), computeDatum lembar K-13, computeSearchEffort T=0.85·min(endurance,daylight), computeEffortAllocation (fZ/Zr/Zrc/Ro/C/SR). Hanya konstanta fs yang datang dari tabel per-manual.
- **ADW fisika** (`aeroDriftCalculations.ts`, lembar K-6/K-7): glide/parasut ROD, drift angin, konversi magnetik→true — generik. **Tabel N-13/N-14 (ROD & drift parasut) sudah IAMSAR** (`tableN13.mjs`) — satu-satunya tabel IAMSAR yang sudah terdigitasi.
- **Pola pencarian** PS/CS/SS/VS/TS + clip (`searchPatterns.ts`), `searchActionPlan.ts` (format L-23; default isi buatan app perlu dinetralkan).
- **Infrastruktur**: stateSync, stateToCase, fillForm, fieldStatus, worksheetDependency (graf edge + WORKSHEET_EXECUTION_ORDER), workspaceContext (invalidateDependents transitif), capabilityRegistry, TableRefContext/TableValue/TableRefText.

### 1c. AWA & ADW
Keduanya **ADA** dan **generik** (fisika, bukan tabel AusSAR): AWA `computeAWA` + `AWAWorksheet.tsx` (label lembar K-10, interpolasi manualTables); ADW `AeronauticalDriftWorksheet.tsx` (validasi B.1-B.13) + `AdwUpsSheet.tsx`/`upsAdw.mjs` (plot UPS planar N/E). Yang terikat sumber hanya label lembar dan Table N-13 (sudah IAMSAR). → kandidat implementasi bersama lintas profil (aturan "satu implementasi bersama").

### 1d. Registri provenance yang sudah ada
`lib/sar/referenceTables.ts`: status VERIFIED (I-1..I-10, J, FIG-I-12, N-13, N-14) / UNVERIFIED (FIG-I-1, fatigue) / **MISSING (N-4..N-8, N-10 — tabel sweep width & POD IAMSAR belum terdigitasi)**. Ini infrastruktur yang tepat untuk label asal nilai IAMSAR nanti.

## 2. STRUKTUR TAB & NAVIGASI (page.tsx 4.499 baris)

- Tab aktif: `useState('all-worksheets')` (page.tsx:484), Radix `<Tabs>` (:3049). **TabsContent unmount tab non-aktif** → semua state di-mirror ke level page (±100 useState, :303-575); remount paksa via `caseVersion` key. Tidak ada localStorage untuk tab.
- Grup tab: Komando (`all-worksheets`, `search-pattern`, `briefing-debrief`, `generator`); Udara (`awa`, `aero`, `ups`, `intercept-udara`, `asset-allocation-udara`, `basic-calc-udara`, `renops-udara`); Laut (`asw`, `ws1`, `ws2`, `ws8`, …); Darat (`ws3`, `ws4`, …). Sub-tab 1-SRU-1-lembar via `WorksheetSheetBar` (ws2Sheets/ws3Sheets/ws8Sheets). Search Plan A/B/C sinkron lintas worksheet.
- **Satu tab per worksheet**; `all-worksheets` = ringkasan read-only `AllWorksheetsView` (12 section + `window.print()`).
- Worksheet: Card shadcn + tabel HTML, hitung **live via useMemo** (tanpa tombol hitung), lapor balik via `onResults/onDataChange/onStateChange/onAoChange`; sinkron antar-worksheet lewat props dari page.tsx (ASW→Datum, AWA→ADW, WS1-Ao→WS2/WS8, ADW→LKP "Terapkan Jadi LKP").
- **Stale**: hanya di memori AI (`workspaceContext.invalidateDependents` + graf `SAR_CAPABILITY_REGISTRY`), **tidak ada badge stale di UI** — IAMSAR perlu badge UI, AusSAR dibiarkan.
- Persistensi: `buildState`/`applyState` snapshot penuh (CaseManager, AI undo, `?printTab` deep-link).

## 3. POLA TAB REFERENSI (yang ditiru untuk IAMSAR Vol I/II/III)

- Saat ini **dialog**, bukan tab: tombol header "Manual SAR AUS" → `AusSarManualDialog` (page.tsx:4403).
- Sumber: PDF di **R2 public**, `R2_BASE='…/SAR-Calc/AUS_SAR'` (AusSarManualDialog.tsx:43), 4 dokumen (`MANUAL_DOCS` :53-82: combined/appendix-i/appendix-j/appendix-k). **Dimuat runtime via `<iframe src="…#page=N">`** (:550-556) — tidak dibundel. Navigasi = panel daftar dokumen + fragment `#page=`; "Tab baru" buka PDF eksternal; **tidak ada pencarian teks app** (find bawaan viewer PDF).
- Rujukan tabel: `WORKSHEET_REFS` (:85-116) memetakan worksheet→tabel→docId+halaman (`manualTablePage` manualTables.ts:475); lompat dari worksheet via `TableRefContext.Provider` (openTableRef) + `TableValue`/`TableRefText` clickable.
- Panel verifikasi nilai: `MANUAL_TABLES` (14 tabel HTML dari data terstruktur), blink sel rujukan, klik sel → applyOverride/applyRowKey → worksheet recompute.
- Pola ini memenuhi persis kebutuhan IAMSAR (viewer runtime, navigasi bab/halaman, tautan "lihat sumber") — tinggal ditambah volume selector I/II/III.

## 4. PETA LAUT & UPS

- **Peta digital**: Leaflet vanilla (dynamic ssr:false, `SeaMapMount.tsx`), 2.118 baris `SeaMap.tsx`, konsumsi props deklaratif `MapMarker/MapLine/MapPolygon/MapCircle` (SeaMap.tsx:41-96) + label rotasi + canvas kedalaman. Layer toggle persisten (fasilitas, pangkalan SRU, KANSAR, seamark, kedalaman). Interaksi: pickMode LKP/SRU/drop, measureMode, autoFit, onClick.
- **Engine kedua**: Worksheet4 MapLibre (raster OSM/OpenTopo, vector OpenAIP via proxy, GeoTIFF ONC, UTM proj4) — khusus darat.
- **Peta scan**: ScannedChartStudio + kalibrasi affine/equirectangular (`scanCalib.ts`), overlay canvas `drawScanOverlay` memakai tipe geometri **sama** dengan SeaMap; cetak A3/A4 200dpi + jsPDF (`scanPrint.ts`).
- **UPS**: `UPSPlotter.tsx` = **SVG di atas scan Celestaire VP-OS** (1′=1 NM), span adaptif 3′-60′, vektor head-to-tail + label anti-tabrakan (`labelPlacement.ts`), kotak area dengan rotasi, ukur WGS-84 (Vincenty). Tipe sendiri `UserPlotPoint/UpsVectorSeg/UpsSearchArea` (:121-148) — **satu-satunya renderer yang TIDAK memakai interface SeaMap**. Varian digital murni: `AdwUpsSheet` (graticule sendiri, `upsAdw.mjs`).
- **Geometri dari hasil hitung** dibangun di page.tsx:2374-2749 (markers LKP/Datum/B; lines rantai drift head-to-tail LKP→SC→WC→L/R, pola, transit; circles de/De/R; polygons kotak WS1/WS3 + corner A-D) → dikirim ke SeaMapMount (5 tempat), PrintCompanionMap, ScannedChartStudio. PrintMapA3 membangun ulang dari checklist overlay.
- **Ekspor**: ExportButtons (PDF jsPDF+autotable & XLSX SheetJS dari data Appendix L-23), print scope A3/A4 (printSheets.ts), Peta A3 modal, footer stempel. Label metode/edisi pada ekspor: belum ada (IAMSAR wajib).

## 5. USULAN STRUKTUR & ANTARMUKA PROFIL (menunggu persetujuan)

### 5a. Struktur folder
```
src/methods/
  profile.ts               # kontrak SarProfile + tipe bersama (PlotScene, WorksheetTabDef, ReferenceConfig)
  aussar/                  # seluruh logika AusSAR dipindah TANPA perubahan perilaku
    index.ts               # ausSarProfile: SarProfile
    calculations.ts        # rumus spesifik (leeway I-1/I-2, Wu I-3..I-6, fw/fs, POD I-12, WC fig I-1, WS1)
    tables.ts              # data tabel AusSAR (format registry + provenance)
    reference.ts           # MANUAL_DOCS + WORKSHEET_REFS + konfigurasi dialog
    plotting.ts            # buildPlotScene(state) — pindahkan konstruksi geometri page.tsx:2374-2749
  iamsar/
    index.ts               # iamsarProfile: SarProfile — KERANGKA "BELUM DIISI"
    …                      # diisi bertahap Tahap 6A-6J
```
Shared tetap di `src/lib/sar/` (geodesi, pola, stateSync, fillForm, TableRefContext, upsGeodesic, dst.) — tidak dipindah agar diff Tahap 3 minimal.

### 5b. Antarmuka profil
```ts
interface SarProfile {
  id: 'aussar' | 'iamsar';
  label: string; edition: string;          // tampil di semua output/ekspor
  calculations: CalculationEngine;          // fungsi hitung terisolasi
  worksheets: WorksheetTabDef[];            // id, label, komponen, applicability, urutan
  reference: ReferenceConfig;               // daftar dokumen, R2 base, registry tabel, pemetaan worksheet→sumber
  buildPlotScene(state): PlotScene;         // geometri untuk peta laut/scan/print
  buildUpsScene(state): UpsScene;           // geometri untuk UPSPlotter
  exports(state): ExportDef[];              // daftar ekspor per profil
}
```
- `<SarProfileProvider>` + `useActiveProfile()`; UI/peta/UPS **hanya membaca profil aktif**. Mode tersimpan di localStorage (`sar.activeProfile`), aksen warna header per mode.
- `PlotScene { profileId, markers, lines, polygons, circles, meta }` — renderer Leaflet/canvas/MapLibre/print sudah mengonsumsi tipe ini; **adapter PlotScene→UPS** ditambahkan di UPSPlotter (satu-satunya yang belum memakai interface; perubahan terbatas pada sumber data props, bukan renderer).
- State: `{ aussar: <state lama utuh>, iamsar: <store baru kosong> }` — namespace terpisah sejak Tahap 4; AusSAR tidak disentuh semantiknya.
- Layer peta: namespace layer per profil (`iamsar:…` / `aussar:…`); basemap & layer dasar (OSM, scan, KANSAR, SRU) bersama.

### 5c. Keputusan implisit dari aturan (tanpa pertanyaan)
- AusSAR **tetap memakai geodesi bola saat ini** (perilaku identik); IAMSAR memakai Vincenty WGS-84 (`upsGeodesic.ts`) sesuai aturan geodesic.
- Badge stale & label provenance UI **hanya ditambahkan di profil IAMSAR**.
- Fitur IAMSAR yang sudah ada di app: Table N-13/N-14 (dipakai ADW) → berlabel `IAMSAR 2022`; dipakai bersama via satu implementasi.
- Dokumen referensi dimuat runtime dari R2 (pola sudah terbukti di AusSarManualDialog); keputusan penyimpanan/pembatasan akses formal tetap di Tahap 5.
- Pencarian di tab Referensi: mengandalkan find bawaan viewer PDF di iframe (pola AusSAR tidak punya pencarian app); pencarian teks penuh dievaluasi setelah dokumen Vol I-III diinspeksi (Tahap 5).

## 6. TEMUAN LAPORAN (di luar keduanya)
1. **Geodesi ganda** bola vs Vincenty (lihat 1b) — dua sumber kebenaran; tidak diubah di Tahap 3 untuk AusSAR.
2. **UNCORRECTED_SWEEP_WIDTHS** provenance MISSING — dipakai jalur "Panduan Pencarian"; harus berlabel `Application rule`.
3. fs 1.1/1.6/2.0/2.3/2.5 & rumus De/E identik kedua manual (AMBIGU → cek Vol II saat Tahap 5).
4. Default isi Search Action Plan (frekuensi 123.1/3023 dst.) buatan app — perlu dinetralkan saat dipakai IAMSAR.
5. Tidak ada badge stale UI saat ini — infrastruktur `worksheetDependency.ts` + `capabilityRegistry` sudah siap dipakai untuk recalculation/stale IAMSAR.
