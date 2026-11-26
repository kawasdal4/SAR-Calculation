# PROGRESS — Refactor Dua Profil: AusSAR + IAMSAR 2022

> Dimulai: 21 November 2026. Protokol kerja: satu tahap per respons, selalu
> berhenti dan bertanya sebelum tahap berikutnya (maks 3 pertanyaan, bernomor,
> dengan rekomendasi). Instrumen perintah: instruksi pengguna
> "Pasted Content_1795262658006.txt" (3 lampiran chat identik, md5 sama).
> Bahasa komunikasi: Indonesia; nama variabel/komentar kode: Inggris boleh.

## Sumber (hierarki; yang lebih atas menang, perbedaan dilaporkan)

1. **IAMSAR Vol II 2022** (teks worksheet & instruksi); **Vol III** untuk bagian
   operasional — R2 (diunduh di Tahap 5, JANGAN di-commit/bundle)
2. **Appendix M–N** (lookup tabel/grafik/probability map)
3. **Panduan PDF 100 hlm** (lampiran chat) + **workbook Excel 26 sheet** (2018) —
   struktur & perilaku historis, BUKAN otoritas mengubah ketentuan 2022
4. **Keputusan SMC/operator** (nilai situasional)

Label wajib tiap nilai: `IAMSAR 2022` / `Workbook implementation` /
`Application rule` / `Planner decision`.

## Lokasi & aturan dokumen

- `/docs/iamsar/` di root repo (gitignored): Vol I–III, workbook, salinan
  panduan. **Tidak boleh masuk repo atau bundle publik.** Tidak ada link
  bertanda tangan/kredensial di kode, commit, atau file ini.
- Runtime loading dokumen (tab Referensi + template worksheet): keputusan
  penyimpanan & pembatasan akses ditanyakan ke pengguna di Tahap 5.

## Verifikasi lampiran (Tahap 0)

- Panduan PDF: **terbaca penuh** — 100 halaman A4, judul
  "Panduan Coding Agent SAR IAMSAR 2022 - Revisi Environment & Asset Worksheet
  Matrix", text-layer baik (sampel hal. 1/50/100 diekstrak mulus, ~43.000 kata).
- Section kunci terkonfirmasi ada di teks: Worksheet Dependency & Data Lineage,
  worksheet Appendix K (contoh AWA), data contract & acceptance tests (hal. 100),
  matriks environment/asset.

## Daftar tahap & status

| Tahap | Nama | Status |
| --- | --- | --- |
| 0 | Persiapan (PROGRESS.md, verifikasi panduan, konfirmasi stack) | ✅ selesai 2026-11-21 |
| 1 | Audit kode & inventaris metode/generik + usulan struktur profil | ✅ selesai 2026-11-21 (docs/AUDIT_TAHAP1.md; struktur disetujui 1a/2a/3a) |
| 2 | Baseline pengujian AusSAR | ✅ selesai 2026-11-21 (tests/baseline/ — 7 uji, 6 golden; kasus dianggap cukup) |
| 3 | Refactor ke dua profil (/methods/aussar + /methods/iamsar kosong) | ✅ selesai 2026-11-21 (baseline & semua uji tetap hijau; build sukses) |
| 4 | Toggle & pemisahan state | ✅ selesai 2026-11-21 (toggle header + localStorage `sar.activeProfile`; halaman kerangka IAMSAR; baseline & semua uji tetap hijau; build sukses) |
| 5 | Baca referensi R2, inventaris form asli, rencana tab/plotting, graf dependency | ✅ selesai 2026-11-21 (docs/IAMSAR_INVENTORY.md; baseUrl env `NEXT_PUBLIC_R2_IAMSAR_BASE`, PDF Vol I-III belum terunggah — checklist §8) |
| 6A–6J | Isi profil IAMSAR (sub-tahap, tanya per sub-tahap) | 6A parsial ✅ (PDF Vol II/III diinspeksi, AMBIGU #3 selesai) · 6C ✅ (engine datum marine + N-1/N-2/N-3, golden App. Q) · 6D ✅ (sweep width N-4…N-9, golden §4.6.7) · 6E ✅ (POD/effort/alokasi App. L, golden App. Q-9…Q-12) · 6F ✅ (leeway N-2/N-3 + kurva N-13/N-14 + validasi ADW B.1–B.13) · 6G ✅ (pola §5.5/§5.6 + graf N-11/N-12 + PlotScene/UPS) · 6H ✅ (form & checklist Vol III + struktur lembar kerja workbook pengguna) · 6I ✅ (ekspor lembar cetak form Vol III + label edisi) · 6J ✅ (matriks ENV-01…ENV-12 + uji integrasi rantai penuh) · 6B ✅ (dasar provenance & badge stale UI, hanya IAMSAR) — **TAHAP 6 SELESAI PENUH (6A–6J, tanpa sisa)** |
| 7 | Penutupan & dokumentasi | ✅ selesai 2026-11-21 (docs/TAHAP7_REPORT.md — laporan penutupan + docs/PANDUAN_IAMSAR.md — panduan penggunaan/pemeliharaan; verifikasi akhir 473 uji 0 fail, build exit 0) |

## Fakta stack (dari repo — dikonfirmasi ke pengguna di akhir Tahap 0)

- Next.js 16.1.1 (App Router) + React 19 + TypeScript 5 + Tailwind 4 + Prisma
  (SQLite dev: `prisma/schema.sqlite.prisma`; PG: `schema.prisma`), runtime `bun`.
- Jalankan: `bun run dev` (port 3000); build `bun run build` (standalone);
  start `bun run start`.
- Uji: skrip `test:*` di package.json — `bun test` untuk TS (test:scan,
  test:registry, test:case, test:eval...), `node --test` untuk .mjs
  (test:graticule, test:mef, test:ws4, test:landmap, test:dtg, test:n13).
  `bunx tsc --noEmit` ada **30 error pra-eksisting** (scripts/ & file lama) —
  baseline, bukan blocker; refactor tidak boleh menambah error baru.
- App ter-lindungi login (sesi pengembangan: developer/SAR115).
- Peta: "Peta Digital" + studio "Peta Laut Hasil Scan (Upload)" (kalibrasi,
  overlay worksheet, zoom/pan, cetak A3/PDF); UPS Plotter sebagai tab sendiri.

## Keputusan pengguna (tercatat)

- 2026-11-21 (Tahap 0, jawaban "lanjut" = rekomendasi diterima): (1a) stack
  sesuai audit repo; (2a) `/docs/` dalam repo, `/docs/iamsar/` gitignored;
  (3a) state profil = React state + localStorage, tanpa tabel Prisma baru
  di Tahap 3-4.
- 2026-11-21 (Tahap 1, jawaban "lanjut" = rekomendasi diterima): (1a) struktur
  `src/methods/{aussar,iamsar}` + kontrak SarProfile + adapter PlotScene→UPS,
  shared tetap di `src/lib/sar/`; (2a) tab Referensi IAMSAR meniru pola
  AusSarManualDialog (iframe PDF R2 `#page=`, selector Vol I/II/III); (3a)
  UNCORRECTED_SWEEP_WIDTHS pindah utuh ke profil ausSAR berlabel
  `Application rule`.
- 2026-11-21 (Tahap 2, jawaban "lanjut" = rekomendasi diterima): (1a) kasus
  baseline dianggap cukup, sisanya ditambah seiring tahap berikutnya; (2a)
  sinkronisasi UI lintas-tab ditangani uji manual + screenshot (tanpa
  Playwright); (3a) baseline AI/case tidak diduplikasi (suite test:case 122
  uji sudah mencakup).
- 2026-11-21 (Tahap 3 → Tahap 4, jawaban "lanjut" = rekomendasi diterima):
  (1a) pilihan profil dipersist di localStorage `sar.activeProfile` (tanpa
  DB); (2a) grup tab IAMSAR berhalaman kerangka (skeleton per tab); (3a)
  title/subtitle header boleh menyesuaikan profil aktif.
- 2026-11-21 (Tahap 4 → Tahap 5, jawaban "lanjut" = rekomendasi diterima):
  (1a) baseUrl R2 Vol I–III dari env baru per profil
  (`NEXT_PUBLIC_R2_IAMSAR_BASE`), akses lewat login portal yang ada (tanpa
  sistem hak akses baru); (2a) pencarian referensi cukup find bawaan viewer
  PDF, full-text search ditunda sampai Vol I–III terinspeksi; (3a) keluaran
  TAHAP 5 = `docs/IAMSAR_INVENTORY.md`.

## Catatan 2026-11-24 — perbaikan akar masalah: profil IAMSAR tidak mengisi semua worksheet & tidak tergambar di UPS/peta

Laporan pengguna: setelah upload soal kasus (PK-TAL Final Test XL 2026) via AI
asisten pada profil IAMSAR, worksheet lain tidak terisi dan UPS/peta tidak
tergambar — tidak seperti profil AusSAR. Deep-search menemukan EMPAT akar
masalah (semua diperbaiki tanpa menyentuh mesin AusSAR):

1. **Kunci keputusan rantai ditolak tool.** `parseIamsarFieldsArgs`
   (src/lib/ai/tools/iamsarFields.ts) hanya menerima storeKey field INPUT
   registry — padahal engine LW/WC/TWC/EA/ADW membaca kunci keputusan
   (`lw.entry`, `lw.errSub`, `wc.hemi`, `twc.path`, `adw.pass`, `zta.unit`,
   `wdd.path`, `ea.source|datumKind|fsMode|orientation`, `ev.mapId`) yang
   TIDAK punya kotak pada halaman PDF. Akibatnya LW/WC/TWC tidak pernah bisa
   diisi AI → Datum/E/Zta tidak terhitung. Kini diterima per form
   (`IAMSAR_DECISION_KEYS`) + panel UI "Keputusan rantai" di
   IamsarFormChainTab agar operator juga bisa mengisinya.
2. **Sintesis server hanya AWA.** `/api/chat` hanya mensintesis panggilan
   `set_iamsar_fields` untuk `iamsar-awa`; form lain bergantung pada kemauan
   model. Kini `buildIamsarCasePlan` (src/lib/ai/iamsarCasePlan.ts) membangun
   rencana deterministik SEMUA form App. K dari `CaseTextFacts` teks soal
   (LKP, glide, heading→True, interval drift kejadian→datum time, angin atas
   & permukaan, arus, objek leeway, fix error GPS) dan server mensintesis
   panggilan per form (nilai deterministik menang atas isian model).
3. **Isian ADW menulis ke kunci mati.** Registry memakai `adw.pass.B.*`
   (satu kotak, dua pass) sedangkan engine membaca `adw.p1.B.*`/`adw.p2.B.*`
   → `remapIamsarAdwPassKeys` di bridge (src/lib/sar/iamsarAiBridge.ts).
   Ditambah `autoEnrichIamsarAswIntervals`: interval ASW dihitung otomatis
   dari jam observasi (tanpa ini kontribusi ASW = null → Datum mati).
4. **Media plot instance "bersih".** IamsarWorksheetMedia memasang
   SeaMap/LandMap/ONC/UPS tanpa properti; kini `buildIamsarMapOverlay`
   (src/lib/sar/iamsarMapOverlay.ts) membangun marker/garis/poligon/lingkaran
   + vektor ADW dari store & engine yang sama dengan worksheet, dipakai
   IamsarWorksheetMedia (semua tab, via `useIamsarFormStoreLive` — update live
   dari bridge AI + event `sar:iamsar-store-changed` + event `storage`) dan
   tab `ups` (IamsarCaseUps). IamsarOncMap menerima overlay + setView ke LKP.

Verifikasi: `bun test` 1460+28 lulus 0 fail (28 test baru di
tests/iamsarCasePlan.test.ts — PK-TAL verbatim); `bun run lint` bersih;
build sukses. Error tsc yang tersisa (page.tsx/WsTip/Worksheet8, 9 buah)
sudah ada sebelum perubahan (baseline sama) dan berada di profil AusSAR yang
dibekukan. `awaParsing.test.mjs` gagal juga di HEAD asli (resolusi ESM node).

## Catatan refactor TAHAP 3

- Struktur baru: `src/methods/` — `profile.ts` (kontrak SarProfile),
  `activeProfile.ts` (getActiveProfile → tetap aussar sampai toggle Tahap 4),
  `aussar/` (calculations, tables, landTables, datumWs1, aswTime,
  interceptCalculations, dataBank, manualTables, reference, index) dan
  `iamsar/index.ts` (kerangka `notPopulated: true`, komentar BELUM DIISI +
  aturan Tahap 6).
- `src/lib/sar/sarCalculations.ts` dipecah: utilitas generik → `geo.ts`
  (vektor/geodesi bola/E/format), inti generik tetap (AWA/ASW/TWC/Datum K-13/
  effort+alokasi), blok spesifik → `methods/aussar/calculations.ts` (WC
  Fig I-1, leeway I-1/I-2, WS1+Table J, sweep width "Application rule").
- 7 file utuh pindah ke `methods/aussar/` (wscPodTables→tables,
  landSearchTables→landTables, datumWs1, aswTime, interceptCalculations,
  dataBank, manualTables) dengan **shim `export *`** di jalur lama — 64
  peng-impor tak tersentuh. Konfigurasi MANUAL_DOCS/WORKSHEET_REFS/R2_BASE
  pindah ke `aussar/reference.ts` (dialog hanya mengimpor).
- UI: `page.tsx` memanggil `getActiveProfile()` dan menempel
  `data-sar-profile` pada root div (tak mengubah tampilan/perilaku).
- Identitas terbukti: baseline golden 7/7 hijau TANPA perubahan golden; uji
  kontrak baru `tests/methods/profileContract.test.ts` (5 uji: profil aktif,
  reference 4 dokumen+6 rujukan, identitas instance shim `toBe`, hasil via
  profil = golden drift.json, iamsar masih kosong).
- Hasil jalankan 2026-11-21: scan 26, registry 15, case 122, eval 12,
  baseline 7, methods 5 (bun) + dtg 18, n13 9, ws4 16, landmap 22, ws1/adw/
  n13 node 17 — semua 0 fail; `bun run build` sukses; tsc tetap 30 error
  pra-eksisting (0 dari refactor). Skrip mekanis: scripts/refactor_tahap3.py.

## Catatan TAHAP 4 — toggle & pemisahan state

- `src/methods/activeProfile.ts` diisi toggle: variabel modul `activeId` +
  `getActiveProfileId()`, `setActiveProfileId(id)` (menulis storage),
  `initializeActiveProfile()` (menerapkan pilihan tersimpan saat mount),
  `readStoredProfileId()` (validasi; nilai asing/tak tersimpan → 'aussar'),
  `listProfiles()`. Kunci localStorage: `sar.activeProfile`. Server/SSR dan
  lingkungan tanpa localStorage selalu mulai 'aussar' → render pertama
  deterministik (bebas hydration mismatch); storage dapat di-inject untuk uji.
- `src/app/page.tsx`: `profileVersion` (state) + effect mount
  `initializeActiveProfile()` + `handleProfileSwitch()` (set profil + bump
  versi). Toggle segmented AusSAR/IAMSAR di header kanan (badge "kerangka"
  untuk profil `notPopulated`); subtitle header per profil (AusSAR: alur
  AWA→…; IAMSAR: label + edisi + catatan diisi bertahap). Root div kini juga
  membawa `data-profile-version` untuk observabilitas uji.
- Halaman kerangka: `src/components/sar/ProfileSkeletonPage.tsx` — dirender
  sebagai satu-satunya TabsContent saat profil `notPopulated` (pembungkus
  ternary di JSX konten `<Tabs>`): struktur grup tab (Komando/Udara/Laut/
  Darat) tetap tampil, tiap tab membuka halaman kerangka berisi identitas
  profil, tab/grup aktif, cermin daftar tab per grup, dan rencana pengisian.
  Komponen sengaja TIDAK menerima state AusSAR (pemisahan §5b).
- Pemisahan state: state halaman AusSAR tetap terpasang & tak tersentuh
  toggle (kembali ke AusSAR = semuanya utuh); konten kerangka tanpa akses
  state; preferensi basemap/layer peta tetap BERSAMA (kesepakatan §5b).
  Registry `WorksheetTabDef.componentId` → komponen ditunda ke Tahap 6
  (saat lembar kerja IAMSAR mulai diisi).
- Uji: `tests/methods/profileContract.test.ts` diperluas 5 → 11 uji (default
  fallback, set/get iamsar↔aussar, persist kunci `sar.activeProfile`,
  validasi nilai asing, initialize dari storage, urutan listProfiles,
  jaring pengaman tanpa hitung/builder/ekspor di kerangka). Hasil jalankan
  2026-11-21: methods 11, scan 26, registry 15, case 122, eval 12, baseline 7
  — semua 0 fail; `bunx tsc --noEmit` tetap 29 error pra-eksisting (0 dari
  TAHAP 4); `bun run build` sukses.

## Catatan TAHAP 5 — referensi & inventaris IAMSAR

- Keluaran utama: `docs/IAMSAR_INVENTORY.md` — peta 3 volume (Vol I/II/III,
  audiens per IMO), inventaris Appendix N (N-13/N-14 ✅ terdigitasi;
  N-4…N-8, N-10 ❌ MISSING), rencana tab per grup, rencana plotting/geodesi
  (WGS-84 Vincenty, layer namespace per profil), graf dependency worksheet,
  usulan urutan 6A–6J, dan checklist unggah R2 §8. Butir tak dapat
  diverifikasi (PDF belum ada) diberi tanda 📋 — tidak ada yang dikarang.
- `src/methods/iamsar/reference.ts` (baru): baseUrl dari env
  `NEXT_PUBLIC_R2_IAMSAR_BASE` (`iamsarReferenceBaseUrl()` — trim + tanpa
  trailing slash; kosong/tak ada → null = belum dikonfigurasi, tidak ada
  silent default) + `DOCS_TEMPLATE` metadata rencana Vol I/II/III (edisi
  2022; TIDAK dipromosikan ke docs aktif sebelum PDF terunggah & terverifikasi).
- `src/methods/iamsar/index.ts`: `reference.baseUrl` kini membaca helper env
  (dokumen aktif & worksheetRefs tetap kosong — diisi Tahap 6).
- `.env.example`: blok env baru dengan penjelasan + rujukan checklist.
- Uji kontrak diperluas 11 → 13: baseUrl profil = helper (konsistensi),
  env trim/fallback null, DOCS_TEMPLATE 3 volume (metadata, bukan aktif).
- Verifikasi web 2026-11-21: IMO (deskripsi & audiens 3 volume), Vol II =
  Mission Coordination (Bab 4 Search Planning; Lampiran N Tables and Graphs;
  Lampiran O Ship Reporting Systems), Vol III = Mobile Facilities (4 seksi +
  lampiran form/checklist), amandemen efektif 2026 dicatat sebagai
  pemeliharaan — edisi tetap dikunci 2022. Sitasi di IAMSAR_INVENTORY.md §10.

## Catatan pasca-penutupan — baseline tsc 30 → 0 (2026-11-21)

Sisa kerja terakhir TAHAP 7 (item 4 baru di §5 TAHAP7_REPORT): seluruh
30 temuan `bunx tsc --noEmit` yang pra-eksisting dibersihkan **tanpa
perubahan perilaku runtime**:

- `src/` (8): `caseAdapter` (hapus anotasi AWAObservation — altObs opsional
  vs wajib di seeds), `casePipeline` (field opsional `warnings?: string[]`
  pada PipelineStep), `tempMapStorage` ×5 (cast di batas BYTEA prisma
  `Uint8Array<ArrayBuffer>` + union `Buffer | Uint8Array`, cast BodyInit
  untuk fetch/sign), `proxy` (return type helper `Uint8Array<ArrayBuffer>`.
- `scripts/` (21): `test-pipeline-pktal.ts` ×18 — pemetaan API yang
  bergeser (aswDirFrom/aswSpeed, awaDirFrom/awaSpeed, POD persen langsung,
  type/totalDistanceNm pola, totalSweepAreaNm2/requiredAreaAoNm2/
  coverageRatio/perAsset alokasi) + cast type-only untuk golden `as const`;
  `verify_pod_ts.ts` ×3 — cast closure-narrowing `worst`; `evalParseCase.ts`
  — cast `import.meta.dir` (Bun).
- `skills/` (1): `image-edit` — `images: [{url}]` → `image: <string>`
  sesuai CreateImageEditBody SDK (perbaikan nyata: script lama memakai API
  usang).

Verifikasi: kedua script diuji jalan (verify_pod_ts "SEMUA COCOK ✓";
pipeline PK-TAL mencetak penuh); gerbang penuh **528 uji 0 fail**,
tsc **0**, build exit 0. TAHAP7_REPORT §4/§5/§6 disegarkan ke keadaan
akhir (528 uji; sisa kerja: kosong).

## Catatan W5 — panel Ringkasan Rantai + gate applicability di UI; SUB-WIRING SELESAI (2026-11-21)

- **Sub-wiring W5** (tab `all-worksheets` "Semua Worksheet"):
  - `src/lib/sar/iamsarChainState.ts` — logika murni teruji:
    `readPanelSnapshot` (bentuk persist W1–W4), ekstraksi nilai kunci per
    panel (`extractWs1Values` E/DD, `extractWs2Values` W/So,
    `extractPatternValues` kode/jalur), `summarizePanel`,
    `checkChainConsistency` (WS 2 membawa E WS 1? S pola = So WS 2? —
    toleran pembulatan; null bila tak bisa dicek), `evaluateChainGate`
    (verdict 3 aspek + assertMarineChainAllowed tanpa throw ke UI).
  - `src/components/sar/IamsarChainSummary.tsx` — panel READ-ONLY:
    gate applicability per-kasus (dropdown lingkungan/platform/sensor/fase
    gerak target → verdict yes/conditional/no + alasan + status rantai)
    dan rantai hulu→hilir WS 1 → WS 2 → Pola dari snapshot (waktu sahkan +
    nilai kunci + badge konsistensi); guard SSR localStorage.
  - `PANELS` dispatcher kini ws1, ws2, search-pattern, briefing-debrief,
    all-worksheets — **5 tab aktif**.
- **Sub-wiring UI IAMSAR SELESAI PENUH (W1–W5)**: Datum (App. K-13) →
  Sweep Width & Upaya (App. L) → Pola & Plotting (§5.5/§5.6 + scene SVG)
  → Form Vol III (App. D/E/F + cetak) → Ringkasan Rantai & Gate.
  Semua panel: state mandiri §5b, badge provenance, snapshot/stale 6B,
  rantai antar-panel via snapshot read-only.
- **Uji baru**: tests/methods/iamsarChainState.test.ts (10). Perbaikan
  selama proses: re-export tipe scenario dari helper, signature
  `summarizePanel` (callback → string|null), guard SSR. Gerbang penuh
  **528 uji, 0 fail** (methods kini 205); tsc 30 baseline (0 dari file
  baru); build exit 0.

## Catatan W4 — panel Form Vol III di UI (2026-11-21)

- **Sub-wiring W4** (tab `briefing-debrief` "Briefing & De-briefing"):
  - `src/lib/sar/iamsarFormsState.ts` — logika murni teruji:
    `fieldsForMode` (11 SITREP pendek, 18 penuh, 25 briefing, 21
    de-briefing, 14 action plan — id unik; perbaikan bug flatMap
    `SEARCH_ACTION_PLAN_PARTS` berbentuk {part, items}), komposit
    `computeIamsarForms` (BuiltForm engine; kelengkapan wajib dilaporkan,
    form tetap terbangun), `parseSitrepNumbers` + cek urutan SITREP.
  - `src/components/sar/IamsarFormsWorksheet.tsx` — panel: dropdown 5 form
    (App. D/E/F), input per field berlabel resmi (wajib bertanda *), tombol
    isi contoh/kosongkan; lembar hasil = BuiltForm per section + badge
    kelengkapan ("form sah untuk dikirim" / wajib belum lengkap) + cek
    urutan SITREP; **cetak A4 via printSheet (idiom 6I)**; checklist
    multiple aircraft 17 tugas (App. F, peran ACO/SMC/ATS/SRU) sebagai
    referensi; badge provenance + snapshot/stale (6B) + persist
    `sar.iamsar.forms.v1`.
  - `PANELS` dispatcher kini ws1 + ws2 + search-pattern + briefing-debrief.
- **Klarifikasi rencana**: daftar tugas awal giliran ini (Fase 6F: unduh
  Vol II, digitasi N-2/N-3, validasi B.1–B.13, env Vercel) adalah duplikat
  pekerjaan yang SUDAH tuntas — diverifikasi langsung di repo (leewayN/
  survivalN + iamsarAdw B.1–B.13 pass; TAHAP 6 6A–6J selesai; env Vercel
  fase R2). Tidak diulang; lanjut ke sub-wiring W4 yang memang tersisa.
- **Uji baru**: tests/methods/iamsarFormsState.test.ts (8). Gerbang penuh
  **518 uji, 0 fail** (methods kini 195); tsc 30 baseline (0 dari file
  baru); build exit 0.
- Sisa sub-wiring: **W5** — gate applicability per-kasus + integrasi
  lintas-panel penuh (angin → … → POS) di UI.

## Catatan W3 — panel Pola & Plotting + renderer scene SVG (2026-11-21)

- **Sub-wiring W3** (tab `search-pattern` "Pola & Rute"):
  - `src/lib/sar/iamsarPatternState.ts` — logika murni teruji:
    `buildSceneInput` (validasi datum/S/laju/dimensi per kode — tanpa nilai
    karangan; VS wajib sektor ≥3 kaki; trackline wajib jalur valid) +
    `computeIamsarPattern` (pola geometrik VS/SS/PS/CS/CSC §5.5 via engine;
    TSR/TSN §5.6 via buildTrackLineReturn/NonReturn; input buruk → pesan,
    bukan throw).
  - `src/components/sar/IamsarSceneSvg.tsx` — **konsumen UI pertama
    buildIamsarPlotScene**: renderer SVG layer points/tracks/area
    (proyeksi equirectangular lokal north-up, area rect rotasi/circle,
    kaki penyambung dashed, label waypoint + panah utara + edisi).
  - `src/components/sar/IamsarPatternWorksheet.tsx` — panel: dropdown
    sumber (pola terencana / track line) + kode pola + parameter geometrik
    kondisional per kode; hasil (CSP/exit, waypoints, total NM, estimasi
    jam, deskripsi + referensi); plot scene SVG; badge provenance
    (VERIFIED §5.5/§5.6, DERIVED) + snapshot/stale (6B) + persist
    `sar.iamsar.pattern.v1`.
  - `PANELS` dispatcher kini ws1 + ws2 + search-pattern.
- **Uji baru**: tests/methods/iamsarPatternState.test.ts (7) — validasi
  builder per kode (PS/VS/SS/trackline + 5 kasus tak valid), golden
  PS 30×12/45°/S 3 → 117.00 NM / 7.80 jam / 8 wp / 7 kaki + scene 4 layer
  (ids persis), TSR → 172.61 NM / 4 wp, CSC geometrik, pesan error.
  Dua perbaikan tipe selama proses (param builder ternyata `unknown` →
  pakai `IamsarSceneInput`; perbandingan VS redundan di cabang else).
  Gerbang penuh **510 uji, 0 fail** (methods kini 187); tsc 30 baseline
  (0 dari file baru); build exit 0.
- Sisa sub-wiring: W4 (form Vol III di UI + ekspor), W5 (gate
  applicability per-kasus + integrasi lintas-panel penuh).

## Catatan W2 — panel WS 2 Maritime: sweep width + upaya/alokasi (2026-11-21)

- **Pemulihan lingkungan**: sandbox direcycle — salinan repo lokal
  (`SAR-Calculation/`) hilang; seluruh riwayat aman di remote dan dipulihkan
  via fetch+reset ke `5420a45`. Catatan operasional: **root repo kini
  /home/z/my-project** (proyek SAR-Calculation hidup di root workspace,
  origin tetap github.com/kawasdal4/SAR-Calculation). Salinan lokal
  docs/iamsar/ Vol I dipulihkan dari upload/; Vol II/III tinggal di R2
  (bucket publik) — salinan lokal tidak kritis.
- **Sub-wiring W2** (tab `ws2` "5. WS 2 (Maritime)"):
  - `src/lib/sar/iamsarWs2State.ts` — logika murni teruji: kelas objek
    N-7 (`objectClassN7`), ff kelelahan, parser daftar upaya aset,
    `readWs1CarryContext` (baca snapshot WS 1 read-only), komposit
    `computeWs2Results` (sweep → effort → alokasi; bagian tak valid → null
    per bagian, tanpa nilai karangan).
  - `src/components/sar/IamsarSweepWidthWorksheet.tsx` — 3 kartu:
    sweep width (Tabel N-4 × N-7 × ff, VERIFIED), upaya & coverage
    (T = 0.85 × min — aturan 85% workbook pengguna; Z/A/C + C paralel +
    POD ideal, VERIFIED), alokasi & optimal (fZ titik E²/garis E×L, ZR
    relatif & kumulatif, Fs optimal graf N-5/N-7 APPROX → Ro → Ao → Co →
    So) + pengesahan snapshot/stale (6B) + persist `sar.iamsar.ws2.v1`.
  - **Rantai hulu→hilir WS 1 → WS 2**: E dan DD dari snapshot WS 1 dibawa
    read-only ke default alokasi (banner sumber + boleh override).
  - Daftar `PANELS` dispatcher kini ws1 + ws2; tab lain tetap kerangka.
- **Uji baru**: tests/methods/iamsarWs2.test.ts (17) — golden Tabel N-7
  (kolom kiri moderate = 0.5 → W 3.1 NM), T/Z/A/C/POD, rantai F/V SAMPLE
  App. Q (fZ 1001.47, ZR 5.186, Fs 1.08–1.12, Ro 34.83±0.1, Ao 7465.6±10,
  Co 0.7, So = W/Co), multi-aset kumulatif, datum garis E×L, utilitas &
  WS 1 carry. Gerbang penuh **503 uji, 0 fail** (methods kini 180);
  tsc 30 baseline workspace (0 dari file baru); build exit 0.
- Sisa sub-wiring: W3 (pola & plotting), W4 (form Vol III di UI), W5
  (gate applicability per-kasus + integrasi lintas-panel penuh).

## Catatan W1 — wiring UI worksheet IAMSAR dimulai: WS 1 Datum marine (2026-11-21)

- Sisa kerja profil IAMSAR setelah tahap 0–7 ditutup adalah **wiring UI
  worksheet**; sub-wiring dibuka dengan **W1 — panel Worksheet Datum marine
  App. K-13** pada tab `ws1` (engine 6C `computeMarineDatum`, WGS-84
  Vincenty).
- **Baru**:
  - `src/lib/sar/iamsarWs1State.ts` — logika murni panel (teruji): parser
    koordinat `parseDegText` (desimal / derajat-menit "37-10" / suffix
    "065-45W"), builder `buildMarineDatumInput` (null bila ada field tak
    valid — tanpa nilai karangan), `formatDm`, aturan staleness
    `ws1Staleness` (fresh/stale/snapshot) + default golden App. Q.
  - `src/components/sar/IamsarDatumWorksheet.tsx` — panel A–H: input
    terkelompok (posisi/interval, ASW/TWC, leeway kiri/kanan eksplisit,
    fix error X/Y), hasil live F–H (DVe, drift kiri/kanan, X/De/Y/E, datum
    kiri/kanan DD° MM.M, DD, SR) + badge provenance per kelompok
    (VERIFIED/APPROX/DERIVED) + tombol "Sahkan snapshot"/"Hitung ulang"
    dengan badge StaleBadge (6B) + persist localStorage
    `sar.iamsar.ws1.v1` (pemisahan §5b — tanpa state AusSAR).
  - `src/components/sar/IamsarTabPanel.tsx` — dispatcher per-tab profil
    IAMSAR (PANELS map; tab lain tetap kerangka); page.tsx kini memakai
    dispatcher ini sebagai fallback profil iamsar.
- **Uji baru**: tests/methods/iamsarWs1.test.ts (11) — parser, golden
  penuh via builder (E 31.646, datum kiri 37-48.7N 065-26.3W, DD ≈ 37.5
  ±0.5 toleransi plot kertas, SR 1.18), input tak valid → null, format,
  staleness. Gerbang penuh **486 uji, 0 fail** (methods kini 163); tsc 29
  pra-eksisting; build exit 0.
- Sub-wiring berikutnya (W2+): sweep width & POS/effort, pola & plotting,
  form Vol III panel, integrasi gate applicability per-kasus.

## Catatan pasca-penutupan — Vol I diterima (2026-11-21)

- Pengguna mengunggah `iamsar 2022 vol 1.pdf` (164 hlm.; halaman judul
  "IAMSAR MANUAL 2022 EDITION — VOLUME I — ORGANIZATION AND MANAGEMENT")
  → set 3 volume edisi 2022 lengkap di sisi pengguna; salinan lokal
  dipulihkan di `docs/iamsar/IAMSAR_Vol_I_2022.pdf` (tidak di-commit ke
  git, praktik sama dengan Vol II/III).
- Pemeriksaan (VERIFIKASI_IAMSAR_2022.md §7): Vol I = volume organisasi
  (Glossary + App. A–L) tanpa materi perhitungan; istilah kunci engine
  (wind chill, coverage factor) tidak ada di Vol I — pemetaan volume
  provenance engine 6C–6J terkonfirmasi tanpa koreksi.
- Tindak lanjut (2026-11-21, sesudah catatan di atas): pengguna mengunggah
  3 PDF ke R2 dan memberi token Vercel — **checklist §8 TUNTAS**: env
  `NEXT_PUBLIC_R2_IAMSAR_BASE` di-set via CLI (Production + Preview +
  Development), DOCS_TEMPLATE dipromosikan → docs aktif
  (`iamsarReferenceDocs()`, nama file aktual `iamsar 2022 vol N.pdf` +
  `iamsarDocUrl()` dengan encodeURIComponent), dialog
  `IamsarManualDialog.tsx` + tombol Manual per-profil ("Manual IAMSAR").
  Uji kontrak diperbarui & diperkuat (getter baseUrl/docs deterministik
  terhadap env) — test:methods kini 152 uji (dari 150), total gerbang
  **475 uji, 0 fail**; tsc 29 pra-eksisting; build exit 0. Redeploy
  produksi dilakukan agar env terbaca (NEXT_PUBLIC_* diinline saat build).

## Catatan TAHAP 7 — penutupan & dokumentasi (2026-11-21)

- **Baru**: docs/TAHAP7_REPORT.md — laporan penutupan dua-profil: ringkasan
  tahap 0–7, kapabilitas kedua profil (AusSAR dibekukan; IAMSAR 58 fungsi
  registry, 13 modul engine, cakupan hitung per domain), keputusan desain
  yang mengikat, verifikasi akhir, sisa kerja (wiring UI + R2 §8).
- **Baru**: docs/PANDUAN_IAMSAR.md — panduan penggunaan & pemeliharaan:
  peta folder & aturan pembagian, perintah uji/build + gerbang minimum,
  semantik badge provenance (VERIFIED/APPROX/DERIVED) & pemakaiannya,
  aturan STALE/snapshot, pola menambah tabel baru (transkripsi → golden →
  registry + kontrak 58 → N → label edisi), wiring UI worksheet, checklist
  R2 tersisa, dan daftar jebakan (null di luar graf, sisi divergensi
  eksplisit, lookupWuN9 3 argumen, POS = POC × POD, dst.).
- **Verifikasi akhir lintas-tahap**: bun (prov 8, integration 16, methods
  150, scan 26, registry 15, case 122, eval 12, baseline 7, voliii 10 =
  366) + node:test (graticule 5, mef 5, landmap 22, dtg 18 = 50) +
  generator 57 = **473 uji, 0 fail**; tsc 29 pra-eksisting (0 baru);
  build exit 0.
- **Status akhir proyek**: seluruh tahap terjadwal (0–7) selesai. Sisa
  kerja di luar tahap: wiring UI worksheet IAMSAR dan prasyarat R2 §8
  (unggah PDF — Vol I belum tersedia; env; langkah 4 DOCS_TEMPLATE).
- Catatan: salinan PDF lokal docs/iamsar/ yang dipakai saat inspeksi 6A
  tidak bertahan di sandbox/repo — hasil verifikasinya tetap tercatat di
  docs/VERIFIKASI_IAMSAR_2022.md + IAMSAR_INVENTORY.md §3–§4.

## Catatan 6B — dasar generik bersama: provenance & badge stale (hanya IAMSAR) (2026-11-21)

- **Baru**: `src/lib/sar/iamsarProvenance.ts` — meta murni teruji:
  `provenanceBadgeMeta` (VERIFIED emerald / APPROX amber / DERIVED sky —
  idiom warna ScenarioGeneratorPanel), `staleBadgeMeta` (fresh → tanpa
  badge; stale → merah "STALE — hitung ulang"; snapshot → emerald
  "Snapshot disahkan"), gerbang `showIamsarProvenance` (hanya iamsar;
  aussar dibekukan tests/baseline), `IAMSAR_EDITION_LABEL` +
  `iamsarProvenanceLine`.
- **Baru**: `src/components/sar/ProvenanceBadges.tsx` — `ProvenanceBadge`,
  `StaleBadge` (dengan gerbang profileId, fresh → null) dan
  `IamsarEditionLine` (edisi + sumber) — dipakai panel worksheet IAMSAR
  pada wiring UI berikutnya.
- **Terpasang**: ProfileSkeletonPage — catatan penyusunan kini menampilkan
  status pengisian nyata (mesin 6C–6J terisi & diuji; UI worksheet
  menyusul) + legenda badge provenance/stale. Tanpa state AusSAR (pemisahan
  §5b tetap terjaga).
- **Uji baru**: tests/iamsarProvenance.test.ts (`bun run test:prov`,
  8 uji: meta tiga status, fresh→null, stale/snapshot, gerbang profil,
  label edisi).
- **Gerbang penuh**: prov 8, integration 16, methods 150, scan 26, registry
  15, case 122, eval 12, baseline 7, voliii 10 = **366 uji, 0 fail**;
  tsc 29 pra-eksisting (0 baru); build exit 0.
- **TAHAP 6 (6A–6J) — SELESAI PENUH.** Semua sub-tahap terisi; sisa kerja
  profil IAMSAR kini hanya wiring UI worksheet (di luar sub-tahap 6).

## Catatan 6J — matriks ENV-01…ENV-12 + uji integrasi rantai penuh; TAHAP 6 DITUTUP (2026-11-21)

- **Definisi ENV (baru; sebelumnya hanya dirujuk di dokumen)**: 12 skenario
  matriks environment/asset pada dimensi anti-salah-pakai
  (targetEnvironment × platform × sensor × movementPhase × tipe datum):
  ENV-01 liferaft/leeway divergence, ENV-02 kapal DR single point, ENV-03 PIW
  heli, ENV-04 radar N-9, ENV-05 target darat (DITOLAK), ENV-06 parasut
  (conditional → splash ADW), ENV-07 CFV div 50° SR>4 (widely diverging),
  ENV-08 line datum L=30, ENV-09 malam IR (conditional, POD N-10 ditolak),
  ENV-10 gerbang daylight T=85%, ENV-11 dua fasilitas Zta=Σ, ENV-12 pencarian
  ke-2 (Zrc kumulatif + POC diperbarui).
- **Baru**: `src/methods/iamsar/applicability.ts` — gerbang
  `assessMarineWorksheetApplicability` (verdict yes/conditional/no untuk
  marine worksheet, tabel sweep width visual, graf POD N-10 + alasan) dan
  `assertMarineChainAllowed`. Registry profil kini **58 fungsi**.
- **Baru**: `tests/iamsarIntegration.test.ts` (`bun run test:integration`) —
  rantai penuh leeway → arus → datum → TPE → T=85% → sweep width (N-4/N-9 +
  fw/fs) → effort → alokasi (fz/Zr/Zrc/fs/Ro/Ao/C0/S0) → pola PS → POD/POS;
  gerbang applicability diuji keras (ENV-05 throw, ENV-04/09 pod null,
  ENV-06 conditional, invarian hilir semua skenario).
- Penemuan rantai (didokumentasikan di uji): `lookupIamsarLeewaySpeedKts`
  menolak angin di luar rentang terukur (null — tanpa ekstrapolasi);
  `computePos` = POC × POD (§4.6.15a); N-9 butuh band visibilitas sebagai
  argumen ke-3; fs graf point-normal terdigitasi sampai Zrc 54.2.
- **Gerbang akhir TAHAP 6**: integration 16, methods 150, scan 26, registry
  15, case 122, eval 12, baseline 7, voliii 10 = **358 uji, 0 fail**;
  `tsc --noEmit` 29 pra-eksisting (0 baru); `bun run build` exit 0.

## Catatan 6I — ekspor form & checklist Vol III + label edisi (2026-11-21)

- **Baru**: `src/lib/sar/iamsarVolIIIExport.ts` — renderer teks lembar cetak
  dari BuiltForm engine 6H (tanpa logika baru, hanya format):
  `renderSitrepText` (short/full; `final` → full + Status of case §9;
  `onScene` melampirkan 5 bagian SITREP on-scene), `renderBriefingText`,
  `renderDebriefingText`, `renderActionPlanMessageText`,
  `renderMultipleAircraftChecklistText` (matriks 17×4),
  `renderWorksheetAttachmentsText` (lembar kerja workbook pengguna) dan
  `renderVolIIIFormsPack` (paket gabungan). Setiap lembar berlabel edisi
  `[judul] — Sumber: IAMSAR Vol III (2022 ed.), App. D/E/F, §9/§12 — IAMSAR
  Manual 2022 (Vol I–III)`; field wajib kosong = `*** BELUM DIISI ***` +
  daftar "WAJIB BELUM DIISI (n)" (lembar kosong = form resmi siap isi).
- **Label edisi pada keluaran yang disahkan**: `renderSearchActionPlanText`
  (App. L-23) kini mencetak `EDISI: IAMSAR Manual 2022 (Vol I–III) — format
  App. L-23` sebagai baris pertama.
- **Baru**: `src/components/sar/VolIIIFormsExport.tsx` — 5 tombol PDF
  (SITREP, Briefing, Debriefing, Action Plan Msg, Checklist App. F) mengulang
  pola ExportButtons (jsPDF + autoTable, helper addHeading/addLine sama);
  tanpa input = lembar kosong resmi; checklist App. F sebagai autoTable.
- **Registry kapabilitas**: entri baru `doc-iamsar-voliii-forms`
  (OPERATIONAL_DOCUMENT, status available, executionMode lib).
- **Script uji baru**: `bun run test:voliii` (tests/iamsarVolIIIExport.test.ts,
  10 uji: label edisi, L-23 berlabel, SITREP terisi/kosong/final, briefing &
  debriefing, urutan 7 bagian action plan, matriks App. F, lampiran lembar
  kerja, paket gabungan).
- Verifikasi: voliii **10** pass, methods **150**, registry **15**, case
  **122**, eval **12**, baseline **7** — **0 fail**; `tsc --noEmit` **29**
  pra-eksisting (0 dari 6I); `bun run build` sukses.

## Catatan 6H — form & checklist Vol III + lembar kerja workbook pengguna (2026-11-21)

- **Baru**: `src/methods/iamsar/volIIIFormsN.ts` — form & checklist Vol III 2022
  (semua field/label diekstrak dari teks tercetak — VERIFIED):
  - **SITREP App. D**: short form (11 kolom, semua wajib) & full form (7 bagian
    tambahan) + 6 catatan resmi; builder `buildSitrepShort`/`buildSitrepFull`
    dengan deteksi field wajib kosong; `checkSitrepSequence` (note 1: nomor
    berurutan); interval "no change" ±3 jam (note 5); final SITREP (note 6);
    struktur SITREP on-scene §9 (Identification / Situation / Action taken /
    Future plans / Status of case).
  - **Briefing & debriefing App. E**: bagian Briefing (header, nature of
    distress, description of search object, assigned search areas, progress
    reports, special instructions) & Debriefing (header+waktu, area actually
    searched, type of search, terrain/sea state, observers, weather, object
    located, survivors, sightings, telecommunications, remarks) — builder
    `buildBriefingForm`/`buildDebriefingForm`.
  - **Search action plan message §12**: tujuh bagian (Situation, Action,
    Search area(s), Execution, Coordination required, Communications, Reports)
    dengan sub-field tercetak — builder `buildSearchActionPlanMessage`.
  - **Checklist Appendix F**: 17 tugas × peran (ACO/SMC/ATS/SRU) — matriks "X"
    resmi tercetak.
- **Cross-check workbook pengguna** `upload/Optimal Search Planning New
  (1).xls` (26 sheet, xlrd dump = scripts/dump_osp_xls.py / dump_osp_sheets.py):
  sheet graf (POS/POD/fs/Sweep Width) hanya berisi objek chart (data numerik
  sudah kami digitisasi langsung dari IAMSAR pada 6D/6E/6G); nilai port =
  struktur lembar kerja — Total Available Search Effort (baris 1-16; rule
  **T = 85% dari baris 4 ATAU 5 yang lebih kecil** identik dengan
  `computeSearchEnduranceH` 6E), Effort Allocation (baris 1-16 + dimensi per
  tipe datum: single 2R; leeway divergence 2R+DD; line Lb / R+Lb / 2R+Lb),
  Search Action Plan (baris 1-12 + P1-P4 + ringkasan POC/Coverage/POD/POS) —
  di-ship sebagai definisi lembar cetak (TOTAL_AVAILABLE_EFFORT_WORKSHEET_LINES
  dsb.) dengan mesin hitung tetap di 6E/6G.
- Registry `iamsarProfile.calculations` kini **56 fungsi** (+5 form builder).
- Verifikasi: methods **150** pass (18 baru: iamsarVolIIIForms.test.ts), scan
  26, registry 15, case 122, eval 12, baseline 7 — **0 fail**; `tsc --noEmit`
  **29** pra-eksisting (0 dari 6H); `bun run build` sukses.

## Catatan 6G — pola pencarian §5.5/§5.6, graf cumulative POS N-11/N-12 & PlotScene (2026-11-21)

- **Baru**: `src/methods/iamsar/patternsN.ts` — katalog 8 pola individual Vol II
  §5.5 (VS, SS, TSR, TSN, PS, CS, CSC, OS) dengan nama/referensi/usage dari teks
  tercetak (VERIFIED). CATATAN EDISI: kode "parallel sweep NS/SS" edisi lama
  TIDAK ada di 2022 — satu-satunya "SS" di §5.5 adalah expanding square.
  - TSR/TSN digambar sesuai Fig 5-4/5-5: kaki pada ±½S (TSR, keluar-kembali)
    dan ±S (TSN, sekali tiap sisi tanpa kembali); sisi terhadap jalur =
    keputusan planner (right/left). PS/CS/SS/VS/CSC memakai engine bersama
    Basarnas (searchPatterns.ts — baseline beku).
  - Formula CSC tercetak (§5.5.13): Vs=(S×Va)/(L+S) + invers L; aturan
    pencarian kedua: VS diputar ½ sektor (120°→60°), SS 45°, elektronik
    (§5.6.3): kedua tegak lurus, ketiga offset ½S; sweep width elektronik ≈ ½
    horizon range (Table N-12).
- **Baru**: `src/methods/iamsar/posGraphsN.ts` — Figure N-11 (point datums,
  effort 0-100) & N-12 (line datums, 0-25), masing-masing kurva Ideal & Normal
  (judul & label = VERIFIED). Kurva = **analisis piksel 200 dpi** dengan metode
  *guided digitisation*: ~50 anchor dasar diverifikasi manual (probe kolom
  per kolom), lalu pengisian anchor 0.25-effort berpandu jendela ±4%
  (`scripts/measure_figN11N12.py`; provenance `scripts/figN11N12_curves.json`;
  generator tabel `scripts/gen_posGraphs_tables.py`; tabel engine 0.5-effort).
  Monotonik dijamin; ideal ≥ normal diuji pada seluruh anchor bersama.
  Saturasi (konvensi dilabeli): N-11 ideal terukur s.d. effort 55.25 (≥98.8 —
  menyatu bingkai 100%), N-12 ideal s.d. 8.75, N-12 normal s.d. 19.5; di luar
  jangkauan → nilai anchor terakhir + flag `saturated`; di luar sumbu → null.
  Catatan wajib ter-echo: graf berlaku untuk PENCARIAN OPTIMAL (Bab 4), bukan
  pencarian tunggal arbitrer.
- **Baru**: `src/methods/iamsar/plotSceneN.ts` — implementasi pertama
  antarmuka `buildPlotScene`/`buildUpsScene` SarProfile (dideklarasikan Tahap 4
  tanpa isi): scene berlapis `iamsar:datum`, `iamsar:area`,
  `iamsar:pattern:<kode>`, `iamsar:pattern-waypoints`, `iamsar:csp-exit`,
  `iamsar:trackline:<TSR|TSN>`, `iamsar:ups-sheet` — tiap layer & scene membawa
  label edisi; kaki penyambung PS/CS/CSC ditandai dashed (legIndex genap,
  konsisten page.tsx). Profil AusSAR tidak disentuh.
- Registry `iamsarProfile.calculations` kini **51 fungsi** (+5:
  lookupCumulativePosPoint, lookupCumulativePosLine, buildIamsarSearchPattern,
  computeCscVesselSpeedKts, buildIamsarPlotScene). Registry referensi +2 butir
  (N-11, N-12 — APPROX).
- Verifikasi: methods **132** pass (24 baru: iamsarPatterns.test.ts), scan 26,
  registry 15, case 122, eval 12, baseline 7, adw/ws1/node/ups/dtg/n13/ws4/
  landmap/graticule/mef tetap — **0 fail**; `bunx tsc --noEmit` **29** error
  pra-eksisting (0 dari 6G); `bun run build` sukses.

## Catatan 6F — leeway N-2/N-3, kurva lingkungan N-13/N-14 & validasi ADW (2026-11-21)

- **Baru**: `src/methods/iamsar/leewayN.ts` — Figure N-2 (16 entri legenda:
  liferafts, survival craft & PIWs) & Figure N-3 (19 entri: power vessels,
  sailing vessels & person-powered craft). VERIFIED: sudut divergensi (±X°) &
  probable leeway error ([X kts]) tercetak pada legenda, termasuk 4 entri
  ber-sub-kasus (shallow ballast no/unknown drogue 0.1/0.35; PIW survival
  suit/deceased 0.1/0.25; surfboard/sea kayak 0.25/0.1; bait-wharf full/
  unknown loading 0.1/0.15). APPROX: persamaan garis (leeway = gradien × wind
  + intersep) hasil **analisis piksel 200 dpi** (scripts/measure_figN23.py;
  kalibrasi dari label sumbu via pdftotext -bbox, residu ≤2.4 px; cross-check
  independen posisi band Beaufort ≤5.4 px; fit rms ≤2.8 px; provenance
  scripts/figN23_lines.json).
- **Temuan struktur penting**: kedua graf menggambar LEBIH SEDIKIT garis
  daripada entri legenda (N-2: 10 garis untuk 16 entri; N-3: 9 garis untuk 19
  entri) — entri berbagi garis, dikelompokkan kurung kurawal "{" + panah
  legenda (pemetaan graph-read, didokumentasikan per entri; uji konsistensi
  fisika: drogue < no-drogue, ballast menahan, capsized paling lambat, layar
  menambah). Artefak blend Hough dihapus via uji kolom-eksklusif
  (0.0300/+0.075 N-3 = blend 1/72 kolom; 0.0145 & 0.0113 N-2 garis nyata
  25–26/73 kolom). N2-L10 (PIW vertical) hanya ~5 dash (menumpuk gridline
  0.2 kts) → slope 0.0064 ±0.0015, berlabel `uncertain`. Di luar 0–34 kts →
  null. `computeIamsarLeewayVector` = downwind ± divergensi, **sisi
  port/starboard wajib eksplisit** (tanpa default).
- **Baru**: `src/methods/iamsar/survivalN.ts` — Figure N-13 (wind chill &
  frostbite: matriks zona 5 band angin × 6 kolom suhu, VERIFIED; kolom suhu
  antar-label → terdekat, konvensi aplikasi dilabeli) & Figure N-14 (kurva
  survival time, APPROX: 26 anchor 2.5–19.5 °C via analisis piksel
  scripts/figN14_curve.json; interpolasi linear; di luar rentang → null;
  catatan wajib graf "BUKAN recommended search time — lihat §3.8.8" di-echo
  pada hasil).
- **Validasi penuh ADW B.1–B.13** (`tests/methods/iamsarAdw.test.ts`, 17 uji):
  setiap langkah diverifikasi terhadap instruksi resmi App. K (hal. K-8–K-9,
  diekstrak dari PDF 2022): B.3 = B.1−B.2; B.6 aircraft = (TASg×101)/gr
  (101 = konversi knots→ft/min, tercetak); B.6 parachute = ROD Table N-13
  tanpa interpolasi (1176 ft/min C-9 escape — identik hal. N-20); B.7 = B.3/B.6;
  B.8 = TASg×B.7/60; B.9 M→T East +/West − (compass: deviation dulu);
  B.11 arah = AWA+180° & jarak = B.7×kecepatan/60; B.12 vector sum
  head-to-tail (bukan aritmetika jarak); B.13 = A.1 + pembulatan
  setengah-ke-atas B.7 (formatUtcEnd: rollover 2400 → tanggal berikutnya,
  suffix Z dipertahankan); B.14 = project geodesik; gerbang validasi B.1/B.4/
  B.5/B.6/B.9/AWA (tanpa nilai default).
- Registry `iamsarProfile.calculations` kini **46 fungsi** (+5: leeway lookup/
  vector/entry, wind chill zone, survival time) — uji kontrak diperbarui
  (worksheets tetap [], notPopulated tetap true). Registry referensi +
  FIG-N-2/N-3 (APPROX), N-13 graf (VERIFIED), N-14 graf (APPROX).
- Verifikasi: methods **108** (13 kontrak + 14 datum + 10 sweep + 13
  pod/effort + 58 baru 6F), scan 26, registry 15, case 122, eval 12,
  baseline 7, adw/ws1 83+13 node/ups, dtg 18, n13 9, ws4 16, landmap 22,
  graticule 5, mef 5 — **0 fail**; `bun run build` sukses; tsc kembali
  29 error pra-eksisting (0 dari 6F). `bun install` dijalankan (clone baru).

## Catatan 6E — POD, effort & alokasi IAMSAR (2026-11-21)

- **Baru**: `src/methods/iamsar/podEffort.ts` — Tabel N-10 (ft vegetasi/
  terrain darat), worksheet Zta App. L-2 (T = 85% × min(on-scene, daylight)
  dengan kelonggaran 15%; W = Wu × fw/ft × fv × ff; Z = V·T·W; Zta = ΣZ),
  coverage C = Z/A dan C = W/S (§4.6.13), rantai effort allocation App. L-9
  (fZ = E² | E·L → Zr → Zrc → fs → Ro → Ao titik/4Ro², leeway/4Ro²+2Ro·DD,
  garis/2Ro·L → Co → So), POD & POS (§4.6.14–4.6.16).
- **VERIFIED**: POD normal = 1−e^(−C) (kurva pencarian acak) — tiga
  validasi independen: footnote §4.6.14, contoh §4.6.15(b) (C=1 → 0.63),
  contoh App. Q (C≈0.696 → POD 50.2%); plus identitas nomograf caption
  Figure N-4/N-9 (8.5 h × 120 kts × 2 NM = 2040 NM²) dan contoh C=W/S
  (3/5 = 0.6, §4.6.13(d)).
- **APPROX (baca graf, dilabeli eksplisit di registry)**: kurva POD ideal
  Figure N-10 (hukum kubik invers Koopman — anchor §4.6.15(b) 0.79@C=1,
  terukur 0.789) dan kurva optimal search factor Figure N-5/N-6/N-7 —
  diukur via **analisis piksel render 130 dpi** (kalibrasi gridline,
  pelacakan kurva dengan penolakan blob teks/panah; skrip
  scripts/measure_figN10.py, measure_figN5.py, measure_figN67.py).
  Temuan tafsir penting: kedua kurva fs **bersilang sekali** (N-5 ≈ Zrc
  4.7/fs 1.10; N-7 ≈ Zrc 2.4/fs 1.13) — keempat panah label tiap gambar
  konsisten dengan pembacaan "ideal = fs-kecil di bawah silang, fs-besar
  di atasnya"; anchor App. Q-11 (Zrc 5.18, normal → fs 1.1) terpenuhi.
  Di luar graf → null (tanpa mengarang).
- **Golden rantai penuh App. Q** (F/V SAMPLE, uji
  tests/methods/iamsarPodEffort.test.ts): Wu 5.0/5.1 (N-6, reproduksi 6D)
  × fw 0.9 → W 4.5/4.6; Z = 2065.5/3128 → Zta 5193.5 → fZp = E²
  (E² dari komponen = 1002.7325, dicetak 1002.7) → Zr 5.18 → fs 1.1
  (normal) → Ro 34.83 → Ao 7464 (leeway: 4Ro²+2Ro·DD, DD 37.5) → Co 0.70
  → So 6.47 (assigned 6.5) → A 2983.5/4420; Monte Carlo Q: POD 50.2% =
  1−e^(−0.696) ✓, POS = 0.708×0.502 = 35.6% ✓.
- **Catatan pembulatan worksheet**: manual membulatkan nilai antar-langkah
  (W 4.59→4.6 sebelum menghitung Z; E 31.6659→31.66) — engine memakai
  presisi penuh; kebijakan pembulatan tampilan menjadi tanggung jawab
  lapisan UI (dicatat di uji).
- Registry kini **41 fungsi** (uji kontrak diperbarui; worksheets tetap
  [], notPopulated tetap true). Status 'APPROX' ditambahkan ke
  TableVerificationStatus untuk entri baca graf. Matrix ad-hoc AusSAR
  tidak disentuh — baseline tetap hijau.
- Verifikasi: methods 50 (13 kontrak + 14 datum + 10 sweep width + 13
  pod/effort), scan 26, registry 15, case 122, eval 12, baseline 7 —
  0 fail; tsc hanya error pra-eksisting di scripts/; build sukses.

## Catatan 6D — sweep width IAMSAR N-4…N-9 (2026-11-21)

- **Baru**: `src/methods/iamsar/sweepWidthN.ts` — digitisasi Tabel N-4
  (merchant vessels, 9 objek × 5 kolom visibilitas), N-5 (helikopter) &
  N-6 (fixed-wing, 23 objek × 3 altitud × 6 visibilitas; footnote PIW ×4
  pada 500 ft bila PFD diketahui via opsi `piwPfdKnown`), N-7 (faktor cuaca
  `lookupFwN7`), N-8 (faktor kecepatan `lookupFsN8`), N-9 (darat; sel "—"
  dikembalikan null — tanpa interpolasi/mengarang nilai).
- Rantai koreksi §4.6.7: `computeCorrectedSweepWidthNm` (W = Wu × fw × fs).
  `selectMarine/AirVisibilityBandNm` = KONVENSI APLIKASI (band nominal
  terbesar ≤ visibilitas aktual) — dilabeli eksplisit bukan kutipan manual;
  contoh resmi manual memakai kecocokan kolom persis.
- **Gerbang kualitas data**: scripts/verify_sweepwidth_n.py — seluruh 314
  pasangan (km, NM) transkripsi diverifikasi silang km×0.53996 ≈ NM; satu
  pengecualian adalah pembulatan milik manual sendiri (N-9 aircraft >5700
  kg, 2000 ft, vis 5 NM: manual mencetak 2.9 NM untuk 5.2 km) — nilai
  cetakan dipertahankan & dicatat di registry.
- **Uji**: `tests/methods/iamsarSweepWidth.test.ts` — 10 uji (nilai sampel
  tiap tabel, penolakan band di luar tabel, footnote PIW, sel null, dan
  golden §4.6.7: liferaft 6-person vis 15 NM → Wu 6.2 × fw 0.9 = 5.58 ≈
  5.6 NM). Registry kini 20 fungsi (uji kontrak diperbarui; worksheets
  tetap [], notPopulated tetap true — halaman kerangka tidak berubah).
- Matrix ad-hoc AusSAR (computeSweepWidth) TIDAK disentuh — baseline tetap
  hijau.
- Verifikasi: methods 37 (13 kontrak + 14 datum + 10 sweep width), scan 26,
  registry 15, case 122, eval 12, baseline 7 — 0 fail; tsc 29 pra-eksisting;
  build sukses.

## Catatan 6C — engine Datum marine IAMSAR (2026-11-21)

- **Baru**: `src/methods/iamsar/tablesN.ts` — digitisasi Table N-1 (fix error
  sarana navigasi; INS & VOR/TACAN kondisional via `lookupFixErrorN1`),
  N-2 (fix error per tipe unit), N-3 (laju DR % jarak) — App. N hal. N-4,
  status VERIFIED di `referenceTables.ts` (id `N-1/N-2/N-3`).
- **Baru**: `src/methods/iamsar/datum.ts` — worksheet Datum marine
  (App. K-13–K-15) + worksheet E (App. K-31): `computeDVe`
  (√(ASWDVe²+TWCe²+LWe²)), `computeDe` (interval×DVe),
  `computeInitialPositionError` (X=A.1+A.4+A.5), `computeSearchFacilityError`
  (Y=C.1+C.4), `computeSurfaceDrift` (TWC⊕LW vektor via addVectors generik),
  `computeDatumPositions` & `computeDivergenceDistanceNm` (WGS-84 Vincenty
  `upsDirect`/`upsInverse`), dan `computeMarineDatum` (A→H penuh + SR=DD/E;
  E via `computeE` generik).
- **Uji golden**: `tests/methods/iamsarDatum.test.ts` — 14 uji dari contoh
  resmi Appendix Q (F/V SAMPLE): drift kiri 021°T @ 2.21 → 41.49 NM, kanan
  060°T @ 3.15 → 59.14 NM; datum kiri 37-48.7N 065-26.3W & kanan 37-39.6N
  064-40.5W dari LKP 37-10N 065-45W (WGS-84) ✓; DD 37.5 NM; X 29.6, De
  11.25 (rantai kertas), E 31.67 (E² 1002.7), SR 1.18. Engine tanpa
  pembulatan antara: De 11.19 / E 31.646 (beda ~0.5% dari kertas —
  didokumentasikan di uji).
- Registry `iamsarProfile.calculations` kini berisi 11 fungsi 6C
  (uji kontrak diperbarui: worksheets tetap [], notPopulated tetap true —
  halaman kerangka tidak berubah; fungsi AusSAR tidak bocor).
- Verifikasi: methods 27 (13 kontrak + 14 golden), scan 26, registry 15,
  case 122, eval 12, baseline 7 — 0 fail; tsc 29 pra-eksisting; build sukses.

## Catatan verifikasi IAMSAR 2022 (6A parsial — PDF Vol II/III)

- **PDF Vol II & III diterima** dari pengguna (2026-11-21); salinan lokal
  `docs/iamsar/` (gitignored); edisi 2022 dipastikan (Vol III Foreword:
  MSC.1/Circ.1640, berlaku 1 Juni 2022). Vol I belum diunggah.
- **Laporan verifikasi: `docs/VERIFIKASI_IAMSAR_2022.md`** — 9 rumus COCOK
  (E = √(X²+De²+Y²) App. K-31 ↔ `geo.ts computeE`; fZp=E² / fZl=E×L;
  Zr, Zrc; Ro=fs×E; SR=DD/E; C=W/S; Z=V×T×W; T=A/(V×S);
  W=Wu×fw×fv×ff ↔ struktur AusSAR Wu×Fw×Fs×Ff), 2 CATATAN (kurva fs app vs
  graf IAMSAR beda 1 bin di Zrc 5.18 — dibekukan, digitisasi graf fs di 6E;
  leeway IAMSAR = Figure N-2/N-3, bukan tabel AusSAR — kerja 6C), 1 KOREKSI
  (N-10 = "Correction factors — vegetation and high terrain", BUKAN POD —
  label di `referenceTables.ts` dibetulkan; kurva POD = graf terpisah).
- AMBIGU #3 (audit TAHAP 1) **selesai**: fs dari graf App. N per kondisi
  ideal/normal (contoh Q-10: fs = 1.1 @ Zrc 5.18); rumus De/E app identik
  IAMSAR K-31.
- `IAMSAR_INVENTORY.md` diperbarui: judul resmi N-1…N-14 terkunci, Vol III =
  23 seksi + Lampiran A–F (D SITREP, E briefing form — prioritas 6H),
  checklist §8 langkah 3 & 5 ✅.

## Catatan baseline TAHAP 2

- Golden perilaku: `tests/baseline/golden/` (6 file) dihasilkan oleh
  `bun run baseline:capture` (scripts/baselineCapture.ts) dari skenario
  `tests/baseline/scenarios.ts`. Uji: `bun run test:baseline` (7 uji).
- Golden = perilaku SEKARANG (sebelum refactor), bukan kebenaran manual;
  NaN/undefined/Infinity dibekukan sebagai penanda eksplisit
  (`__NaN__`, `__undefined__`, `__Infinity__`) lewat `canonical()` helpers.
- Kategori: vektor/geodesi bola; drift penuh (ASW/AWA/WC/LW/TWC/E/Datum
  K-13/Datum WS1 ×2); sweep width & effort (W ad-hoc, W2/W8, lookup I-3..I-8,
  alokasi point/divergence/line, POD); aero + pola PS/CS/SS/VS/TS + clip +
  intercept ×3; geometri UPS (Vincenty, grid UPS, rantai ADW, kalibrasi
  scan 2&3 titik); sinkronisasi (stateSync, graf dependency, stateToCase).
- Hasil jalankan 2026-11-21: baseline 7/7 hijau; suite existing tetap hijau
  (scan 26, registry 15, case 122, eval 12, dtg 18, n13 9, ws4 16, landmap 22,
  ws1/adw/n13 node 17 — semua 0 fail); tsc tetap 30 error pra-eksisting,
  0 dari file baru.

## Pertanyaan terbuka

- ~~Tahap 3 (3 pertanyaan terlampir di akhir respons)~~ **terjawab**
  (keputusan "lanjut" 2026-11-21, diimplementasi pada TAHAP 4): toggle
  berlaku untuk seluruh grup tab dengan halaman kerangka per tab; pilihan
  profil disimpan di localStorage `sar.activeProfile` (tanpa DB);
  title/subtitle header menyesuaikan profil aktif.
- ~~TAHAP 5: konfigurasi baseUrl R2 Vol I–III; cakupan pencarian teks
  penuh; keluaran~~ **terjawab** (keputusan "lanjut" 2026-11-21,
  diimplementasi pada TAHAP 5): env `NEXT_PUBLIC_R2_IAMSAR_BASE` + login
  portal yang ada; find bawaan viewer PDF (full-text ditunda);
  keluaran = docs/IAMSAR_INVENTORY.md.
- TAHAP 6 (akan ditanya per sub-tahap, dasar: IAMSAR_INVENTORY.md §9):
  persetujuan urutan 6A–6J; sumber PDF Vol II/III untuk mengunci butir 📋
  (judul persis tabel N-4…N-8/N-10, form Vol III, AMBIGU fs & De/E).

## Catatan teknis penting (berlaku sejak Tahap 3+)

- Nilai mentah penuh selama rantai hitung; pembulatan hanya tampilan.
- Bearing: jumlah per komponen vektor, hasil via `normalize360()`.
- RSS hanya untuk kombinasi yang eksplisit ditetapkan IAMSAR.
- Posisi datum & jarak panjang: geodesic WGS84 (atau prosedur chart/UPS
  setara) — bukan derajat longitude tetap.
- Metadata tiap field: sourceType (observed/estimated/derived/tableLookup/
  graphLookup/operatorOverride), sumber, waktu+zona, unit, versi tabel/figure,
  operator/penyetuju. Tidak ada silent default.
- Pisahkan fungsi: normalizeBearing, vectorFromBearing, sumVectors,
  weightedAverageVector, calculateDrift, calculateTotalProbableError,
  calculateSweepWidth, calculateSearchEffort, allocateEffort,
  updateProbabilityGrid. Engine bebas dari layer form/tab/peta.
- Appendix L berbasis daylight visual search; Figure N-10 POD hanya visual
  parallel sweep (sensor lain wajib model/label estimasi).
- Marine drift worksheet bukan untuk target darat / pesawat di udara.
- Pisahkan: targetEnvironment, searchFacilityPlatform,
  facilityOperatingEnvironment, sensorType, movementPhase.
- Worksheet status applicability (yes/conditional/no) dari matriks panduan.
- Perubahan hulu → hilir "stale" + recalculation; hasil disahkan = snapshot.
- Skenario uji ENV-01 s.d. ENV-12 (lihat instruksi tahap 6 & anti-salah-pakai).
- Trial ke-4 = ekstensi workbook 2018, bukan kewajiban IAMSAR (3 trial).

## Reformasi FORM ASLI (2026-11-22, R0–R4)

### R1 — pilot Datum Worksheet App. K-13/K-14 (SELESAI, menunggu persetujuan)

- Prinsip: halaman PDF ASLI (Vol II 2022, hlm fisik 355–356) = lapisan latar;
  nilai = overlay pada garis isian ASLI; TANPA form tiruan di tab ws1
  (panel lama dinonaktifkan dari render, hapus total di R4).
- Koordinat garis isian diekstrak dari path vektor halaman itu sendiri
  (`re`/`m/l/S` stroke; garis isian 70pt, kolom terverifikasi visual — nol
  deviasi). Registry tunggal: `src/methods/iamsar/forms/k13.ts` (27 field,
  penomoran asli A.3…H.3; pt y-up, rotasi 0, MediaBox 651.968×898.583).
- Loader pdf.js (pdfjs-dist 6.5.438, worker publik `public/pdfjs/`) memuat
  per-Range (disableAutoFetch) — bukan unduh seluruh volume; dokumen hanya
  di memori runtime (aturan 4: tidak masuk repo/bundle; rasterisasi bukti
  ada di `download/` yang gitignored).
- Layar & ekspor satu sistem koordinat (pt): ekspor pdf-lib menyalin halaman
  asli lalu menimpa nilai (`src/methods/iamsar/forms/exportDatumWorksheet.ts`,
  uji dengan PDF sintetis — bukan dokumen asli).
- Panel samping: provenance/stale/snapshot, input hulu worksheet E (fix
  error/DR/facility — kotaknya di form lain), hasil antara X/Y/De, ekspor.
- Field tanpa kunci store (identitas kasus, A.1/A.2/B.1, C.1) belum diisi —
  menunggu store v2 / batch App. K berikutnya.
- Uji: `tests/methods/iamsarK13Form.test.ts` (7) + seluruh suite 216/216 &
  34/34; tsc & build bersih.
- Kepatuhan aturan 4: `download/` dikeluarkan dari repo & gitignored
  (rasterisasi halaman sempat masuk via checkpoint otomatis — commit
  e3be6fc menghapus dari tracking; purge sejarah menunggu keputusan).
- Cara memetakan form baru (R2+): ekstraksi path/teks halaman asli
  (pola `scripts/k13Extract.py`), kalibrasi visual (`k13Compose.py`),
  registry TS + uji struktural, sheet overlay generik, eksporter pdf-lib.


## Reform form asli IAMSAR — LANGKAH R2 batch 1 (2026-11-22)

- Alat kalibrasi internal digeneralisasi dari pipeline R1 (`k13Extract.py`/
  `k13Compose.py` → `scripts/r2cal_scan.py` + `r2cal_extract.py` +
  `r2cal_gen.py`): peta halaman form, ekstraksi garis isian vektor +
  PNG kalibrasi bernomor, generator registry TS dari JSON + tabel ikatan.
  Validasi alat: reproduksi 27/27 garis K-13 teruji (miss 0) sebelum dipakai.
- 4 worksheet lampiran K terkalibrasi & terikat (yang di-ATTACH K-13):
  ASW K-19 (hlm 361), TWC K-22 (364), LW K-28 (370), E K-31/K-32 (373–374)
  — registry baru 138 field: 13 input (semua kunci ws1 kini punya kotak
  aslinya), 7 computed (X/De/Y/E²/E + baca-balik interval), 118 unbound
  (terkalibrasi, menunggu store v2/engine — dirender kosong, tanpa input
  hantu; pola kind baru 'unbound').
- `forms/types.ts` (tipe generik IamsarFormDef/FormField + formLineToScreenBox
  dipindah dari k13.ts, re-export demi kompatibilitas R1) +
  `forms/registry.ts` (IAMSAR_FORM_REGISTRY + IAMSAR_DATUM_CHAIN).
- UI WS 1: switcher 5 form rantai datum; panel samping dirapikan (input hulu
  worksheet E & hasil antara X/Y/De DIHAPUS — kini jadi kotak asli di form E);
  ekspor per form (nama lama K-13 dipertahankan) + ekspor paket rantai
  7 halaman `iamsar-rantai-datum-terisi.pdf`; sheet melewati field unbound.
- State store & engine TIDAK berubah (sar.iamsar.ws1.v1; golden App. Q utuh).
- Uji: `tests/methods/iamsarFormsR2.test.ts` (+8: kontrak 5 form, geometri
  terkunci 69/28/19/22, 16 kunci tercakup, aliran ikatan, resolver golden,
  unbound kosong, ekspor paket 47 nilai/7 halaman); gerbang 1162 uji 0 fail;
  tsc 0 error; build bersih.
- Kebersihan gerbang: prisma client regenerasi; `tsconfig.json` exclude
  `download/` + `skills/` (tooling lingkungan tak ter-track — mencegah
  kebisingan tsc/build); `.gitignore` +`/scripts/r2cal*.json`.
- Status inventaris & keputusan yang menunggu: `docs/IAMSAR_INVENTORY.md` §11
  (K-34–K-37 perlu inspeksi; store v2 + engine ASW/TWC/WC/LW = butuh
  persetujuan; purge sejarah R1 masih terbuka).

## Reform tampilan worksheet IAMSAR — R2-2 style guide & layout (2026-11-22)

- LINGKUP: tampilan saja — hanya tab WS 1 (Datum K-13/K-14) yang diaktifkan;
  engine/store/data/halaman asli TIDAK berubah; tanpa URL sumber/kredensial
  di kode/commit/file ini.
- Style guide global SATU sumber (`forms/styleGuide.ts`): FILL_FONT_SIZE 11.5
  pt / FILL_FONT_MIN 8.5 pt (langkah 0.25), baseline 2.5 pt (FILL_BASELINE_
  OFFSET), warna isian #1a2a6c & turunan #3b5bdb (kontras ≥ 4.5:1), padding
  kiri 3 pt, jarak satuan kanan 4 pt, lingkaran circle-one 0.8 pt + padding
  2 pt, metrik Helvetica-Bold (tabel AFM tervalidasi terhadap pdf-lib ±0.01
  pt). Semua koordinat di pt halaman PDF × faktor skala — layar = ekspor.
- Mesin overlay murni (`forms/overlay.ts`): computeOverlayItems → item teks
  (pusat kotak, auto-shrink, tanpa pemotongan; gagal muat → peringatan "perlu
  kalibrasi") + lingkaran circle-one dari kotak huruf tercetak (diekstrak per
  karakter — scripts/r2cal_chars.py). Format tampilan C.1: koordinat seragam
  derajat-menit 1 desimal TANPA huruf N/S/W/E (belahan = lingkaran pada
  huruf tercetak); D: F.2/F.3 tiga desimal agar F.2 × B.2 cocok dengan F.3
  (nilai mentah engine tetap dipakai rantai).
- Layout bersama (`IamsarWorksheetLayout.tsx`, siap dipakai tab lain):
  satu kolom (status bar sticky → worksheet penuh → accordion di bawah),
  halaman maks ±1100 px rata tengah (di shell app kontainer aktual yang
  tersedia — Fit mengikuti kontainer), zoom Fit lebar/100/125/150%/± dengan
  indikator persen, render kanvas × devicePixelRatio (min 2, target 3) +
  debounce resize, scroll horizontal pada zoom besar (halaman tak terpotong),
  navigasi chip halaman + jump-link panel + tombol sticky "Ke atas"/"Ke
  input".
- Sheet baru: overlay SVG (viewBox pt) untuk nilai turunan & lingkaran +
  input transparan rata tengah (teks mentah saat fokus — hemisphere dibuang
  saat tampil). Perbaikan regresi posisi: konversi y-naik→y-turun kotak
  input dikumpat menjadi fillInputBoxCss (uji regresi khusus).
- Ekspor baru `overlayFormItems`: halaman asli disalin VEKTOR + isian
  Helvetica-Bold rata tengah + lingkaran elips — geometri identik layar
  (satu sumber item); ekspor lama dipertahankan demi uji legacy.
- Panel bawah (accordion): nilai hulu E, input worksheet (dua arah, store
  sama), hasil antara X/De/Y + koordinat datum (identik form/ekspor/peta),
  rumus & langkah, peringatan (invalid/stale/perlu kalibrasi), provenance &
  snapshot, sumber tabel/figure + ekspor paket rantai, catatan persetujuan.
- Bukti di download/bukti-r2-2/ (gitignored): tangkapan 1920/390 fit,
  150% kiri+kanan (bukti scroll horizontal), crop A–E & F–H, raster ekspor
  sebelum/sesudah + komposit. Uji baru +16 (metrik, fitScale, flip kotak
  input, pusat ±0.5 pt, jarak min, lingkaran dalam kotak huruf, format
  koordinat, F.3 konsisten, kasus ekstrem auto-shrink — F.3 menyusut ke
  10.75 pt & H.1 ditandai, ekspor deterministik) → gerbang 1177 uji 0 fail;
  kontrak lama G.1 diperbarui (tanpa huruf belahan).
- Menunggu keputusan tampilan: normalisasi desimal input saat blur,
  perilaku "Tampilkan di peta/UPS" (sementara jump-link ke koordinat datum),
  penerapan layout ke tab berikutnya.

## R2-B1 (Batch 1) — Appendix K penuh sebagai form asli + engine + store v2 + MB (2026-11-22)

- Tiga form baru dari halaman asli: AWA K-10 (hlm 352), ADW K-6/K-7 (348/349),
  WC K-26 (368) — koordinat dari pipeline kalibrasi baru (scripts/
  r2cal2_extract.py, PyMuPDF) yang TEREVALIDASI 165/165 garis registry lama.
  Registry kini 8 form / 296 field; rantai ekspor paket = 11 halaman asli.
- Engine murni per form (src/methods/iamsar/engine/): aswK19 (kontribusi =
  jam × kecepatan; peringatan >24 jam tanpa justifikasi), awaK10 (A = kft
  interval), twcK22 (dua jalur observed/computed + B.6 = √Σe²), wcK26
  (downwind ± divergence per hemisfer keputusan operator), adwK6 (part B dua
  pass pesawat/parasut; heading tidak diketahui → B.14 kosong, glide → TPE
  A.5; C.10 = dp1−dp2 downwind), lwK28 (entri Figure N-2/N-3 + sub-kasus
  error wajib dipilih). Tanpa pembulatan rantai; golden python terkunci di
  tests/methods/iamsarBatch1.test.ts.
- Store terpusat v2 (src/lib/sar/iamsarFormState.ts, sar.iamsar.forms.v2):
  nilai + override operator TERECATAT (precedensi override > engine >
  manual) + snapshot/staleness per form via proyeksi kunci hulu→hilir.
  Datum C.1 = readback ASW; D/E = nilai EFEKTIF (worksheet hulu > manual)
  — kotak, engine, MB, dan ekspot identik. Migrasi satu arah dari state R1.
- MB: komponen ManeuveringBoard ASLI dipakai ulang tanpa diubah (baseline
  AusSAR 36/36 tetap); builder per profil iamsarMobo.ts (konvensi id
  result/twc; vektor angin = perpindahan downwind, badge arah FROM asli).
  MB di panel perhitungan BAWAH worksheet: ASW, AWA, TWC (komponen +
  resultan B.5), Datum bagian F (TWC ⊕ LW kiri/kanan, dua papan).
- Tab baru: "1. AWA + MoBo", "2. Aero Drift (ADW)" (toggle pass), "3. ASW +
  MoBo" — satu form asli = satu tab; WS 1 = switcher rantai (Datum, TWC,
  WC, LW, E) + MB TWC & Datum-F. Inti bersama IamsarFormChainTab (status
  bar, applicability banner, snapshot/stale, override panel, ekspor form &
  paket, accordion). Refinement style guide B.6: kotak tanpa satuan
  tercetak (kolom interval/waktu) memakai margin 1 pt via flag noUnit —
  ukuran font & rata tengah tidak berubah.
- Uji: +34 baru (engine golden, rantai store, override, staleness, MB=store,
  ekspor sintetis) → total 1212 uji 0 fail; baseline AusSAR 36/36; tsc 0;
  build Compiled successfully (butuh NODE_OPTIONS memori di sandbox 4 GB).
- Ikatan lama "menunggu store v2" kini terikat: ASW 69 field (8 baris × 7
  kolom), TWC 28, LW 19 (6a/6b/7 engine), E 22 (A.4/A.5/C.2/C.3/C.4) —
  unbound tersisa hanya identitas kasus (header/lingkaran) sesuai kebijakan.
- Bukti download/bukti-batch1/ (gitignored): ekspor PDF per form pada halaman
  asli + paket rantai 11 hlm (162 isian, 10 lingkaran) + raster + lembar
  kontak index.html + MB (mb-batch1.png/html — vektor = nilai engine).
- Perlu keputusan: kolom Altitude interval (intTo) AWA 5-digit tidak muat
  pada 20,3 pt bahkan di 8,5 pt (aturan B.5 — ditandai perlu kalibrasi,
  tidak dipotong); panel peta/UPS ADW menunggu keputusan basemap (audit A.5).

## R2-B2 (Batch 2) — Appendix L penuh sebagai form asli + engine podEffort + perencanaan (2026-11-22)

- Enam form asli lampiran L: Zta L-1 (hlm 387), Widely diverging datums L-4
  (390), Effort allocation L-7/L-8 (393/394 — SATU tab), EA generalized
  L-18/L-19 (404/405 — tab terpisah), Search action plan L-23/L-24 (409/410),
  Search evaluation L-28 (414). Kalibrasi r2cal2 terevalidasi 184/184 garis
  registry; 6 form = 234 field; rantai ekspor paket perencanaan 7 halaman.
- L-23/L-24 TIDAK punya kotak isian (template pesan — 0 segmen terverifikasi)
  → tanpa overlay nilai; tab menyusun pesan + tabel AREA/CORNER POINTS dari
  hasil hulu (engine sapL23: geometri sudut WGS-84, format derajat-menit
  contoh tercetak L-24) — tanpa bearing rekaan; orientasi = keputusan operator.
- Engine mengikat podEffort yang sudah terevaluasi: T = 85% × lesser(4,5);
  W = Wu×fw×fv×ff (fv pesawat saja); Z = V×T×W; Zta = ΣZ; SR readback Datum
  H.3 dengan arah SR > 4 → L-4; fZ = E²|E×L; Zr/Zrc; fs Ideal/Normal Figure
  N-5/N-6/N-7 (APPROX) + fs terpilih = keputusan operator; Ro/Ao/Co/So;
  A = V×T×S per kolom; R = √(At/2) | (√(DD²+4At)−DD)/4 | At/(2L) (rumus
  tercetak); dimensi + ekstensi garis; trial 1/2/3 C ≈ 1.0/0.5/1.5, POD
  Ideal (N-10)/Normal (1 − e^(−C)), POS = POC×POD, best trial = POS
  tertinggi (engine) dikonfirmasi operator (mismatch terdeteksi);
  evaluasi: C = W/S, POD I/P per kolom, MPOC = 1 − POD, POS = POCt-old −
  POCt-new, POSc kumulatif.
- Lingkaran keputusan BARU (source kind 'decision'): lingkaran pada huruf
  tercetak hanya bila nilai kunci store = opsi — L-1 metres/feet, L-4 jalur
  a/b, L-18 best trial 1/2/3, L-28 I/P per kolom (10 kotak huruf asli
  diekstrak per karakter); tanpa pilihan → tanpa lingkaran (tidak ada
  default diam-diam). Refinement B.6: kotak pasangan tanpa satuan (POD,
  cell size, waktu) memakai flag noUnit.
- Tab baru (domain laut, nomor 7-12): Zta, Datums Diverging, Effort
  Allocation (satu tab L-7/L-8), EA Generalized (tab terpisah), Action Plan
  (composer + halaman asli), Evaluation — inti bersama IamsarFormChainTab
  + mirror ProfileSkeletonPage; dispatch IamsarTabPanel.
- Uji: +19 (golden python Zta/WDD/EA/EA-gen/Eval/corner-point, registry
  terkunci, lingkaran decision, staleness Zta→WDD/EA, ekspor sintetis 7
  hlm) → total 1231 uji 0 fail; baseline AusSAR 36/36; tsc 0; build compiled.
- Bukti download/bukti-batch2/ (gitignored): ekspor PDF per form + paket
  perencanaan (121 isian, 5 lingkaran) + raster + lembar kontak index.html.
  Nilai contoh rantai penuh: Zta 963.7 → WDD 5.c sama → EA fZ/Zr/fs/R →
  EG best trial 1 → EV POS 0.550.
- Perlu keputusan: kolom facility Zta (23 pt) & datum-time L-18 (30,3 pt)
  tidak memuat 5-7 karakter pada minimum 8,5 pt (B.5 — ditandai, tidak
  dipotong); panel peta untuk titik datum/sudut SAP menunggu keputusan
  basemap (audit A.5).

## R2-B3 (Batch 3) — mode "area" berlabel Application rule & keputusan media plot (2026-11-22)

- KEPUTUSAN TERCATAT (resolusi audit A.5 — `plotMediaDomain`):
  `IAMSAR_PLOT_MEDIA_DOMAIN = 'vector-computed'` — panel peta merender HANYA
  geometri terhitung WGS-84 TANPA basemap pihak ketiga (tidak ada aset chart
  berlisensi; geometri di atas "peta" generik berisiko dibaca chart resmi);
  atribusi verbatim wajib di tiap scene (rugi label panjang: chart kertas
  L-8 baris 15 / L-22 baris 26). Provenance keputusan = `Planner decision`
  (diuji — bukan default diam-diam). Lapisan geometri tetap Vincenty sehingga
  basemap berlisensi dapat ditambah kemudian tanpa mengubah scene.
- MODE "AREA" BARU: `buildIamsarAreaScene` (areaSceneL.ts) — layer area
  berlabel `Search Area — Application rule: rumus tercetak L-8 baris 13-14`
  (panjang/lebar dari engine L-8), corner points CP-1…4 (engine sapL23,
  WGS-84), datum points worksheet, dan layer atribusi media. Penolakan jujur:
  tanpa datum / area belum lengkap / orientasi bukan keputusan operator
  (`ea.orientation`) → scene DITOLAK (tanpa koordinat rekaan, tanpa default).
- Renderer IamsarSceneSvg diperluas kompatibel-mundur: label item area
  (provenance hijau tengah rect) + layer kind 'label' (anotasi kiri-bawah,
  tspan multi-baris) — scene 6G lama tanpa layer label tidak berubah.
- Panel peta: prop `mapBuilder` (render-prop store/results/setStore yang SAMA
  dengan worksheet — layar = ekspor) di IamsarFormChainTab + section
  'panel-peta' + navigasi sticky; EA tab = area + CP (orientasi via input
  keputusan), EA-generalized = datum points saja (sub-area digambar di chart
  kertas sesuai L-22 baris 26), tab SAP = scene corner-point dari composer.
- Uji +7 (keputusan media, label Application rule, geometri sudut 63.4°T/
  11.18 NM golden, pusat tengah dua datum, points-only, 3 penolakan jujur,
  integrasi Batch 2 → scene 4 sudut) → total 1238 uji 0 fail; tsc 0; build
  compiled (EXIT=0); baseline aman.
- Bukti download/bukti-batch3 (gitignored): 3 scene SVG+PNG (flatten putih)
  + index.html — EA area 55.9×18.7 NM @065°T + CP, SAP corner-point 20×10
  @090°T, EG datum-only; semua berlabel atribusi media wajib.

## R2-B4 (Batch 4) — evaluasi kumulatif multi-pencarian: POSc antar-hari, L-28 berantai + pembaruan peta probabilitas (2026-11-22)

- ENGINE BARU `computeIamsarPoscChain` (evPoscChain.ts) — fungsi murni chain
  evaluasi multi-pencarian: POS(k) = POCt-old − POCt-new (baris 15 L-28);
  POSc(k) kumulatif antar hari (baris 16); kronologi antar hari diperiksa
  (POCt-old(k) ≠ POCt-new(k−1) > 1e-3 → mismatch TERCATAT, tanpa
  penormalisasi — pola splitMismatch/bestMismatch); POCt-new > POCt-old /
  POC di luar 0..1 → defect; POSc putus (null) tanpa nilai karangan.
- PETA PROBABILITAS PER SUB-AREA (§4.6.16, baris 13 L-28): POCbaru =
  (1 − POD) × POClama berantai — distribusi awal = PANGSA dari POCt-old
  (keputusan operator, Σ = 100%, kosong = 0%), hari k+1 memakai distribusi
  hasil hari k (POC absolut); kolom tanpa POD hari itu → POC TETAP
  (aturan tercatat `unchanged`, bukan default diam-diam); Σ peta vs
  POCt-new → `mapMismatch` (pemeriksaan silang peta kertas); masalah peta =
  `mapDefects` TERPISAH (tidak memblokir POSc total level). KEPUTUSAN
  TERCATAT: peta Batch 4 = distribusi per sub-area, BUKAN grid A–J per sel
  (grid menunggu registry peta standar — diuji penolakan jujurnya).
- FEED-FORWARD L-28: keputusan operator `ev.chain.feed = 'ya'` + pencarian
  aktif `ev.chain.active` → baris 6 (POCt-old) & POSc sebelumnya worksheet
  L-28 diambil dari chain (string mentah operator / POSc engine 3 desimal);
  precedensi override tercatat > feed > manual (aturan b.2) konsisten di
  resolver & engine (layar = ekspor, B.10); feed off / aktif di luar chain →
  perilaku manual Batch 2 persis (tanpa regresi).
- STORE: kunci `ev.chain.*` (count EKSPLISIT via panel — tanpa default;
  nK.label/pocOld/pocNew/pod.c1..5; dist.c1..5) terbaca `buildIamsarResults`
  dua-pass (pass 1 tanpa POD hari aktif → feed; pass 2 peta penuh dengan
  POD aktif dari L-28) → `results.evChain`; proyeksi 'iamsar-eval' otomatis
  mencakup `ev.chain.` (staleness diuji); registry L-28 TIDAK berubah
  (45 field, 10 lingkaran — chain hidup di panel, bukan halaman asli).
- UI: panel `IamsarPoscChainPanel` di tab Evaluation via prop baru
  `extraPanel` IamsarFormChainTab (section 'panel-kumulatif' + jump link
  sticky) — tabel chain per hari (label/POCt/POS/POSc/status), keputusan
  count/active/feed, distribusi awal, tabel peta antar hari dengan bar
  intensitas + pemeriksaan Σ vs POCt-new, peringatan kronologi & peta,
  provenance VERIFIED (baris 15/16 L-28 + §4.6.16).
- Uji +17 (golden python A–F: chain 3 hari 0.55/0.73/0.80; kronologi putus;
  defect; peta golden B/C/D — distOut 0.19294607/0.16883900 → 0.11702771/
  0.06864482 → 0.08669626+0.06864482; Σ ≠ 100%; POCt-old invalid; feed
  override/manual/aktif-n1; staleness chain; registry terkunci) → total
  1255 uji 0 fail, tsc 0, build EXIT=0, baseline AusSAR aman.
- Bukti download/bukti-batch4: demo-posc-chain.json (engine aktual, skenario
  3 hari: POSc final 0.69465893, feed L-28 aktif n2 → POSc 0.66432748,
  mismatch peta hari 1 tercatat) + uji-batch4.txt (1255 pass / 0 fail).

## R2-B5 (Batch 5) — registry peta standar A–J per sel (App. M) + chain baris 13 L-28 per sel + penutupan keputusan kalibrasi (2026-11-22)

- REGISTRY BARU `forms/probMap.ts` — 10 peta probabilitas standar A–J
  (point datum grids, Figure M-3..M-12 = hlm fisik 429–438 / M-11..M-20
  Vol II 2022): grid 3×3 (A) sampai 12×12 (J), 645 sel total. Geometri sel
  dari garis grid vektor seragam (langkah 108/81/64.8/.../27 pt, y-naik —
  konvensi koordinat registry dikoreksi dari PyMuPDF y-turun); POC awal per
  sel = NILAI TER CETAK VERIFIED (A: sudut 1.42 / tepi 9.08 / pusat 57.91;
  Σ cetak per grid 99.80–100.08% — pembulatan cetak TERCATAT per grid,
  keputusan B5: TANPA penormalan, konsisten pola kejujuran B4). Generator
  `scripts/batch5_gen.py` + verifikasi independen `scripts/batch5_golden.py`
  (ekstraksi jalur terpisah, memvalidasi ulang registry).
- KEPUTUSAN TERCATAT B4 terbuka kini tertutup: peta B4 = distribusi per
  sub-area (tetap hidup); Batch 5 menambah LAPIS peta standar per sel —
  baris 3 L-28 "Standard probability map (A–J)" = huruf desig peta
  (L-29 line 3: datum titik/garis dari baris 5 worksheet Appendix M; datum
  area = kosong), baris 13 = update POC per sel grid. Engine murni baru
  `engine/probMapChain.ts`: POCnew = POCold × (1 − f × POD) sub-area yang
  mengandung sel (f = fraksi parsial sel, catatan akhir instruksi L-30,
  default 1 = sel utuh); sel/kolom tanpa POD hari itu → POC TETAP
  (`unchangedDays`, pola B4); carry ANTAR HARI per sel absolut (tanpa
  redistribusi — lebih ketat dari chain sub-area); Σ sel per hari vs
  POCt-new baris 14 → `mapMismatch` toleransi 5e-3 TERCATAT (mencakup
  pembulatan cetak Σ init 99.80–100.08% + 3 desimal form), tanpa penimpaan;
  POD/penugasan/fraksi invalid → defect + null (tanpa nilai karangan);
  kolom dicari tapi tak ada sel ditugaskan → `columnsWithoutCells` +
  defect (tidak memblokir POSc level chain — konsisten pemisahan
  mapDefects B4).
- STORE: kunci `ev.chain.map.grid` (huruf A–J EKSPLISIT, kosong = fitur
  tidak aktif), `ev.chain.map.assign.rRcC` ('c1'..'c5' = keputusan operator
  sel→sub-area), `ev.chain.map.frac.rRcC` (0..1, kosong = 1) —
  `buildIamsarProbMapInput` membaca grid registry; POD per hari SAMA dengan
  chain B4 (satu sumber, dua lapis peta); hasil `results.evGrid` di
  `buildIamsarResults` langkah 14; proyeksi staleness 'iamsar-eval'
  otomatis mencakup kunci peta (prefix 'ev.') — diuji baru kunci → STALE.
- UI: section "Peta standar (A–J) per sel" di `IamsarPoscChainPanel` —
  pemilih huruf peta (label M-x / Figure / ukuran), pemilih hari (n1..nK),
  tabel grid N×N per sel: POC hari terpilih + bar intensitas + marker
  "tetap", POC awal tercetak abu-abu, penugasan c1..c5 (select) + fraksi
  parsial f (input, placeholder 1) per sel; ringkasan Σ hari vs POCt-new
  (cocok ✓ / ≠ PERIKSA) + hitungan sel diperbarui/tetap; peringatan defect
  & kolom tanpa sel; provenance VERIFIED (nilai cetakan Figure M-3..M-12 +
  baris 13 L-28); halaman asli M-11..M-20 TIDAK diubah (grid hidup di
  panel, layar=ekspor tetap via worksheet L-28).
- KALIBRASI TERTUNDA B1/B2 ditutup dengan keputusan tercatat (gap cetak
  kosong diverifikasi skrip `batch5_calib.py` — konvensi koordinat
  y-naik/y-turun dikoreksi dulu): AWA intTo 187.18..207.50 → 187.18..227.00
  (+19,5 pt, margin 4,5 pt ke kolom (A); 5 digit muat ≥ 8,5 pt floor),
  Zta facility c2 454.10..477.10 → 450.10..483.10 (gap kiri+kanan kosong
  untuk seluruh 13 baris; ≤6 karakter muat), L-18 datum-time 347.12 →
  358.00 (gap 4,1 pt ke kotak E; DTG DDHHMM 6 digit muat). Uji terkunci
  lebar kotak + fitFillText muat (dan bukti lebar lama TIDAK muat).
- INSPEKSI K-34–K-37 (hlm 376–379) → inventaris §11 diperbarui: K-34 =
  instruksi E bagian C (Y — fix error N-1/N-2 sudah tercakup 6C); K-35 =
  WORKSHEET BARU pyrotechnic flare datum (belum terkalibrasi, kandidat
  batch berikut); K-36/K-37 = instruksinya (bearing jam, flare horizon).
  Status Appendix M dicatat: M-1/M-4/M-7/M-8 + Grid finder M-9 + matching
  M-10 + cross-sections M-21 belum dipetakan.
- Uji +18 (registry A–J terkunci: Σ cetak & geometri y-naik & penolahan
  K/huruf kecil; golden chain grid C 3 hari — Σ 0.723435 / 0.47729945 /
  0.47681945, pusat 0.121725→0.03286575, sudut f=0.5 → 0.00018, sel tetap
  0.0038; updated/unchanged per hari; mismatch 0.700 & toleransi tepi
  0.72/0.718; POD 1.5 → null berantai; penugasan/fraksi invalid; kolom
  tanpa sel; grid null → penolakan jujur; store ev.chain.map.* → evGrid;
  staleness; kalibrasi AWA/Zta/L-18) → total 1273 uji 0 fail, tsc 0,
  build EXIT=0, baseline AusSAR aman.
- Bukti download/bukti-batch5: demo-probmap.json (matriks grid C + chain
  3 hari + mismatch demo + fakta registry 10 grid) + uji-batch5.txt
  (1273 pass / 0 fail).

## R2-B6 (Batch 6) — penyiapan peta awal App. M: worksheet M-1/M-4/M-7/M-8 + Table M-1/M-2 + Figure M-13 (2026-11-22)

- EMPAT FORM ASLI BARU dari halaman asli Vol II 2022 (garis isian vektor
  `scripts/batch6_calib.py`, PyMuPDF, y-naik pt — layar = ekspor): M-1
  titik (hlm 419; 18 field = 7 header unbound + 9 computed + 2 check),
  M-4 garis (hlm 422; 18 field — baris 2 Length+Width terpisah, baris 7
  divisions input), M-7 area uniform (hlm 425; 2 field — Number of cells
  input, Cell POC computed), M-8 area generalized (hlm 426; 0 field —
  instruksi murni TANPA garis isian tercetak, POC per sel = estimasi
  manual operator; tetap terdaftar agar halaman asli bisa dilihat/ekspor).
  Registry kini 18 form; chain baru `IAMSAR_MAP_PREP_CHAIN` (419, 422,
  425, 426) + tab "13. Peta Awal (M-1..M-21)" (IamsarFormChainTab + panel
  IamsarMapPrepPanel: ringkasan engine, Table M-1 23 baris dengan baris
  nearest di-highlight, Table M-2, cross-section huruf terpilih + preview
  peta garis divisions × strip, jembatan ke grid A–J B5).
- ENGINE MURNI `engine/mapPrepM.ts`: Ra = width/2, fsa = Ra/E, baris 5 =
  Table M-1 NEAREST (23 baris verbatim termasuk 3.00 "All"; epsilon 1e-9 —
  fsa 0.55 persis di tengah 0.50/0.60 → baris 0.50, bukan pemenang float
  tipis 0.60; default huruf pertama; pilihan operator `mpm.letter`
  divalidasi terhadap alternatif baris), baris 6 = cell width FAKTOR
  TER CETAK Table M-2 × E (0.86/0.55/0.67 dipakai apa adanya; konsistensi
  |f − 6/size| ≤ 0.005 diuji), baris 7 = skala peta standar tetap
  "2 cm = E NM" (alternatif 1 in = 1.27×E NM, 1 cm = 0.926×E km di note),
  M-4 baris 8 = cell length = length/divisions (integer ≥ 1). E hanya dari
  Datum H.2; width/length dari EA 14.a/14.b (readback ea) — tanpa input
  karangan; defek M-7 TERCATAT terpisah (tidak menurunkan valid M-1/M-4).
- ENGINE MURNI `engine/crossSectionsM21.ts`: Figure M-13 (hlm 439) A–J
  verbatim — 10 cross-section 3..12 strip, semua simetris (palindrome),
  Σ tercetak 99.9–100.1% TERCATAT tanpa penormalan (pola kejujuran B4/B5).
  Validasi silang: C = [1.7, 22.3, 52.0, 22.3, 1.7] PERSIS Figure M-1
  (hlm 424); nilai teratas F (0.4%) TIDAK ada di lapisan teks PDF —
  diverifikasi VISUAL dari render crop halaman asli. `buildLineDatumMap`
  (M-5 langkah 9d-e) = sel baris-major divisions × strip, POC = strip ÷
  divisions presisi penuh — KOMPATIBEL IamsarProbMapGridLike: peta garis
  langsung dijalankan engine peta standar Batch 5 (computeIamsarProbMapChain).
- Sanitasi WinAnsi di sumber tunggal overlay (`sanitizeWinAnsiText`):
  ✓/✔/☑ isian field check → 'v', karakter di luar WinAnsi → '?' — ekspor
  (Helvetica-Bold standar) tidak pernah crash karena karakter isian
  (jebakan laten yang sebelumnya menimpa SEMUA field check App. K/L/M).
- Store: `results.mpm` (2 interface IamsarEngineResults disinkronkan) +
  buildIamsarResults langkah 15 + proyeksi staleness per form (mpm.letter
  → M-1 DAN M-4 stale; check/cells hanya form sendiri). Resolver
  `forms/mpmResolvers.ts`: kunci computed dinamespaced PER HALAMAN FORM
  (mpm.point.* / mpm.line.* / mpm.areaU.*) — id baris sengaja sama antara
  M-1/M-4, override satu form tidak bocor ke form lain (diuji).
- Uji baru `tests/methods/iamsarBatch6.test.ts` +24 (registry/kalibrasi,
  Table M-1 verbatim + epsilon seri, Table M-2 + konsistensi, engine
  golden point/line, penolakan jujur, Figure M-13 + F[0] visual,
  buildLineDatumMap + kompat B5 dua arah, M-7, resolver namespacing +
  override, overlay 10 teks + ekspor sintetis M-1/M-8 nol-field, wiring,
  staleness) — golden `scripts/batch6_golden.py`. Gerbang: 1297 uji
  0 fail, tsc 0, build EXIT=0.
- Bukti download/bukti-batch6: demo-mapprep.json (engine aktual: titik
  E=2.5/W=15 → fsa 3.0 → baris 3.00 → A, cell width 5.0 NM; pilihan D
  pada fsa 1.0 → 2.0 NM size 6; garis divisions 8 → cell length 3.75 NM;
  area uniform 8 sel → 12.50%; peta garis C ÷ 8 = 40 sel Σ = 100.0% di
  engine B5) + uji-batch6.txt (24 pass / 0 fail).
- Tambahan B6 (commit fix): tab bar app shell ternyata inline di
  `src/app/page.tsx` (bukan ProfileSkeletonPage) — TabsTrigger 'mpm'
  ditambahkan di sana; diverifikasi VISUAL di server produksi: klik tab →
  panel `iamsar-map-prep-panel` dirender, switcher M-1/M-4 berfungsi
  (tangkapan download/bukti-batch6/tab13-M1-peta-awal-titik.png +
  tab13-M4-peta-awal-garis.png). bukti_seed_user.ts dimigrasi ke Prisma
  (DB dev pindah SQLite→PostgreSQL); scripts/batch6_screenshot.sh = alur
  login→IAMSAR→tab13 (klik mouse CDP — klik DOM tidak mengganti tab Radix;
  dev server harus produksi `next start` — `next dev` kena OOM-kill saat
  berjalan bersama browser).

## Tahap: Lembar EST Template Excel ASLI — Alokasi Aset Udara & Laut (2026-11-26)

Permintaan operator: worksheet alokasi aset Alut Udara & Alut Laut memakai
template Excel ASLI `Formula_IAMSAR.xlsx` (2 sheet terlihat: "EST Air" & "EST
Mar"; 6 master "OSE *" tetap hidden) — file ASLI di-patch nilainya, BUKAN
generate ulang; penghitungan berhenti di OSE dan hasil OSE diteruskan ke
worksheet Zta.

- Template asli disimpan `public/templates/iamsar/Formula_IAMSAR.xlsx` (byte
  identik dengan berkas operator; md5 264b95258d8205020bca945bf19a1094).
- Engine baru `src/methods/iamsar/estWorksheet.ts`: OSE mengikuti engine
  profil AusSAR (`calculateSruAsset`) TANPA EST 0.85 — TSF udara = Tr Go +
  Tr Back + variable transit (piston 15% / turbin-helikopter 10%) + reserve
  (piston 45' / turbin-heli 30') + TAF (cerah 0' / inter 30' / tempo 60');
  TSF laut = Tr Go + Tr Back; OSE = E − TSF; A = (OSE/60) × V cari × S.
  Jarak transit diukur DI PETA skala 1 menit peta = 1 NM (`chartMinutesNm`,
  metode menit peta dLat'² + (dLon'×cos lat)²) — S go = pangkalan → CSP,
  S back = Exit Point → pangkalan.
- `calculateIamsarSruAsset` kini mendelegasikan ke engine EST per domain
  (udara → EST Air, laut → EST Mar) sehingga derivasi OSE→Zta
  (matchAssetAllocation) otomatis memakai OSE lembar EST. Fixture §6 test
  integrasi diperbarui: fixed-wing kini wajib `airEngineType` + `tafCondition`
  (engine AusSAR: TSF udara null bila engine/TAF belum diisi — fail-closed).
- Baris NOTES otomatis per lembar (permintaan operator): mampu / tidak mampu
  menyapu search area + alasan + selisih waktu defisit. Luas area yang dinilai
  = luas sub-area ditugaskan (field opsional baru `assignedAreaNm2`), fallback
  Ao penuh bila lembar tanpa sub-area; data belum lengkap → "belum dapat
  dinilai" (tanpa angka rekaan). Field opsional baru lain: `pic` (CAPTAIN/PIC
  header EST) pada SruAssetInput + AssetAllocationCaseInput + merge tool AI.
- Patch file template ASLI `src/methods/iamsar/forms/exportEstWorksheet.ts`
  (JSZip XML — bytes-in/bytes-out): sel input milik template di-INPUT nilai
  (header SRU NAME / CAPTAIN-PIC / E / V TAS / V search / SPACING dari data
  lembar hasil ekstraksi soal Kasus AI Asisten), wiring piston (J15 bawaan)
  vs turbin/helikopter (H16=0.1 + J16=P13), reserve N19/N20/N21, TAF
  N24/N25/N26, NOTES C40+/C25+; SRU ke-2 dst = klon XML sheet dasar + rels
  printer (1 alut = 1 lembar, nama "EST Air 2", dst); `xl/calcChain.xml`
  dihapus + `calcPr fullCalcOnLoad="1"` → Excel menghitung ulang formula
  ASLI saat file dibuka; gaya sel, merge, hidden master, print settings tetap
  utuh. Extra Fuel (P29 air / P15 laut) sengaja tidak diisi engine — operator
  mengisi manual di Excel (paritas engine AusSAR).
- UI `IamsarAssetAllocationWorksheet`: breakdown variable/reserve/TAF + blok
  NOTES per lembar, input engine type/TAF (udara), PIC, luas sub-area, dan
  tombol "Unduh Excel EST (Template Asli)" (patch template kedua domain →
  unduh satu workbook).
- Uji baru `tests/methods/iamsarEstWorksheet.test.ts` (18: chartMinutesNm;
  engine vs contoh master 'OSE Formula _INA' → TSF 91 / OSE 149 menit persis;
  helikopter; TSF null fail-closed; NOTES mampu/tidak + selisih waktu;
  patchSheetXml insert/gaya; builder patch udara & laut; patch workbook ASLI —
  SheetJS baca ulang, formula asli hidup, calcChain hilang, fullCalcOnLoad).
  Script: `bun run test:est`. Gerbang: bun test penuh **1906 pass / 0 fail**,
  tsc 0 error, `bun run build` EXIT=0; hasil patch diverifikasi openpyxl
  (sheet klon + nilai + formula + merge) dan LibreOffice (konversi PDF sukses,
  formula terhitung ulang dari nilai patch).
