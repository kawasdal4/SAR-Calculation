# IAMSAR_INVENTORY — Inventaris Referensi & Rencana Profil IAMSAR (TAHAP 5)

> Dokumen keluaran TAHAP 5 (sesuai keputusan pengguna 2026-11-21): inventaris
> form/tabel asli IAMSAR, rencana tab/plotting, dan graf dependency — dasar
> pengisian sub-tahap 6A–6J. Diperbarui: 2026-11-21.

## 1. Status sumber & kejujuran data

- **Edisi terkunci: IAMSAR Manual Vol I–III (2022)** — sama dengan label
  `iamsarProfile.edition` dan sumber digitisasi Table N-13/N-14 yang sudah
  ada (`tableN13.mjs`: Vol II 2022, Appendix N, hal. N-20). Amandemen lebih
  baru (efektif 1 Jan 2026 — MSC.1/Circ.1686) dicatat sebagai catatan
  pemeliharaan, **tidak** dipakai untuk nilai.
- **PDF Vol II & III DITERIMA (2026-11-21)** — salinan lokal
  `docs/iamsar/IAMSAR_2022_Vol_II.pdf` & `…_Vol_III.pdf` (gitignored);
  edisi 2022 dipastikan (Vol III Foreword: MSC.1/Circ.1640, berlaku
  1 Juni 2022). **Vol I belum diunggah** — tetap 📋. Hasil inspeksi:
  `VERIFIKASI_IAMSAR_2022.md` (9 rumus COCOK, 2 catatan). Konsekuensi:
  - `iamsarProfile.reference.baseUrl` membaca env `NEXT_PUBLIC_R2_IAMSAR_BASE`
    (null = belum dikonfigurasi — tidak ada silent default).
  - `reference.docs` resmi tetap `[]`; metadata Vol I/II/III hanya
    **DOCS_TEMPLATE** (rencana nama file) di `src/methods/iamsar/reference.ts`.
  - Butir inventaris: ✅ **terverifikasi** (PDF lokal / repo / web di §10),
    📋 **menunggu** (Vol I / halaman tertentu).
- Item terbuka dari TAHAP 1 yang masuk daftar verifikasi: kesamaan fs 1.1/1.6/
  2.0/2.3/2.5 dan rumus De/E antar manual (AMBIGU → cek Vol II); netralisasi
  default Search Action Plan buatan app (frekuensi 123.1/3023 dst.).

## 2. Peta tiga volume (peran & audiens)

| Vol | Judul | Audiens per IMO | Isi inti relevan app |
| --- | --- | --- | --- |
| I | Organization and Management | Pengelola layanan SAR nasional/regional | Konsep sistem SAR global, pendirian & penyempurnaan layanan, kerja sama antarnegara 📋 |
| II | Mission Coordination | Perencana & koordinator misi (SMC) | Bab 4 *Search Planning and Evaluation Concepts* ✅, Lampiran N *Tables and Graphs* ✅ (tabel sweep width/POD/parasut), Lampiran O *Ship Reporting Systems* ✅ |
| III | Mobile Facilities | Unit SAR, pesawat, kapal (OSC/nakhoda) | **23 seksi** (1 Overview … 9 On-scene coordinator, 12 Searching, 13 Rescue action plan … 23 Training) ✅ + **Lampiran A–F** ✅ (B search action message · C observer effectiveness · D SITREP · E briefing/debriefing · F multi-aircraft/action cards) — koreksi: klaim awal "4 seksi" dari snippet web ternyata salah |

Per IMO: ketiga volume dipakai sendiri-sendiri atau bersamaan "sebagai sarana
memperoleh pandangan penuh atas sistem SAR". Prioritas app = **Vol II**
(perencanaan datum/search area/sweep width/effort — inti kalkulasi), lalu
**Vol III** (prosedur OSC & form lapangan), Vol I terakhir (dokumentasi &
glosarium).

## 3. Inventaris tabel & graf — Vol II Appendix N

Status digitisasi (mirror `src/lib/sar/referenceTables.ts` — status VERIFIED/
UNVERIFIED/MISSING adalah kebenaran repo):

| Tabel | Isi — **judul terverifikasi dari PDF Vol II 2022** (VERIFIKASI §3) | Status | Pemakaian rencana |
| --- | --- | --- | --- |
| N-13 | Parachute descent data (ROD sea level & 7.000 ft, glide ratio) | ✅ VERIFIED (`tableN13.mjs`, Vol II 2022 App. N hal. N-20) | ADW fisika parasut — **sudah dipakai app** |
| N-14 | Parachute drift distance | ✅ VERIFIED (`tableN13.mjs`) | ADW fisika parasut — sudah dipakai app |
| N-1/N-2/N-3 | Navigation errors · Fix errors by craft type · Dead reckoning error rates ✅ | ✅ **VERIFIED** (digitisasi 6C: `tablesN.ts`, uji golden) — dipakai worksheet E | Komponen X & Y E — **dipakai engine datum 6C** |
| N-4 | Sweep widths for merchant vessels (km (NM)) ✅ | ✅ **VERIFIED** (digitisasi 6D: `sweepWidthN.ts`, 9 objek × 5 kolom vis NM) | **dipakai lookupWuN4 6D** |
| N-5/N-6 | Sweep widths for helicopters / fixed-wing aircraft (km (NM)) ✅ | ✅ **VERIFIED** (digitisasi 6D: 23 objek × 3 altitud × 6 vis; footnote PIW ×4 @500 ft via `piwPfdKnown`) | **dipakai lookupWuN5/N6 6D** |
| N-7/N-8 | Weather correction factors (semua fasilitas) / Speed (velocity) correction (pesawat, vis. rendah) ✅ | ✅ **VERIFIED** (digitisasi 6D: `lookupFwN7` 3 band × 2 kelompok; `lookupFsN8` fw 3 / heli 4 band) | **dipakai rantai W = Wu × fw × fs (§4.6.7)** |
| N-9 | Sweep widths for visual land search (km (NM)) ✅ | ✅ **VERIFIED** (digitisasi 6D; sel "—" = null tanpa interpolasi) | **dipakai lookupWuN9 6D** |
| N-10 | **Correction factors — vegetation and high terrain** ✅ — KOREKSI: bukan POD (label lama registry salah, sudah dibetulkan) | ✅ **VERIFIED** (digitisasi 6E: `lookupFtN10`, 4 objek × 3 band) | **dipakai ft darat pada worksheet Zta 6E** |
| N-11/N-12 | Recommended altitudes (objek & terrain) · Horizon range table ✅ | ❌ MISSING | 6D/6G |
| Graf App. N | Figure N-5/N-6/N-7 (optimal search factor) ✅ & Figure N-10 (POD vs C) ✅ — **terdigitasi 6E**; Figure N-2/N-3 (leeway, 16+19 entri) ✅ **terdigitasi 6F** (sumber leeway IAMSAR beda dari AusSAR I-1/I-2); Figure N-13 (wind chill zona) ✅ & N-14 (survival time) ✅ **terdigitasi 6F**; Figure N-11 (cumulative POS titik) ✅ & N-12 (cumulative POS garis) ✅ **terdigitasi 6G**; nomograf N-4/N-8/N-9 tercakup formula (Z=V·T·W; A=V·T·S; So=W/Co) | graf fs & POD & **N-2/N-3 & N-14 & N-11 & N-12 = APPROX (baca graf)**; N-13 zona = VERIFIED — status di registry; N-15/N-16 (parasut) = Table N-13/N-14 sudah VERIFIED | 6E/6F/6G |

Aturan yang mengikat pengisian (dari §5b audit + catatan teknis PROGRESS):
penamaan asli N-x dipertahankan; provenance tiap tabel dicatat di registry
(pola `referenceTables.ts`); nilai UNVERIFIED/MISSING **tidak boleh** dipakai
hasil final; RSS hanya untuk kombinasi yang eksplisit ditetapkan IAMSAR.

## 4. Form, checklist & prosedur

- Vol II: lampiran memuat *forms, checklists, step-by-step procedures,
  worksheets, and tables and graphs* ✅; worksheet resmi terverifikasi:
  "Determining datum" (App. K, hal. K-31–K-32), effort allocation &
  widely diverging datums (App. P), contoh masalah lengkap (App. Q,
  hal. Q-9–Q-10) ✅.
- Vol III: **Lampiran A–F** ✅ — A SOLAS V/33 · B Search action message ·
  C Factors affecting observer effectiveness · **D Standard format SITREP** ·
  **E SAR briefing and debriefing form** · F Multiple aircraft SAR/Action
  cards. Prioritas 6H: D & E (template asli hal. D-1/E-1 — jangan tiruan
  buatan).
- **Kewajiban netralisasi** (temuan audit #4): default isi Search Action Plan
  app (frekuensi 123.1, 3023 kHz, dst.) buatan app — saat dipakai profil
  IAMSAR harus dinetralkan/diganti data operator, bukan default diam-diam
  (aturan "tidak ada silent default").
- **AMBIGU #3 SELESAI (2026-11-21)**: fs IAMSAR berasal dari **graf App. N**
  per kondisi ideal/normal (bukan daftar tetap; contoh Q-10: fs = 1.1 pada
  Zrc = 5.18); rumus **E = √(X²+De²+Y²)** (App. K-31) sudah diimplementasi
  persis di `geo.ts computeE`. Catatan: kurva fs app (digitisasi graf
  AusSAR) memberi 1.2 pada Zrc 5.18 — beda 1 kelas bin dari graf IAMSAR;
  dipertahankan (AusSAR beku), graf fs IAMSAR didigitasi di 6E. Detail:
  `VERIFIKASI_IAMSAR_2022.md` §2.

## 5. Rencana tab profil IAMSAR (struktur navigasi)

Struktur grup tab mengikuti kerangka app (Komando/Udara/Laut/Darat — sudah
ditampilkan sebagai halaman kerangka `ProfileSkeletonPage` sejak TAHAP 4).
Rencana pengisian per tab (komponen dihubungkan lewat registry
`WorksheetTabDef.componentId` di Tahap 6):

| Grup | Tab | Isi rencana IAMSAR | Sumber utama |
| --- | --- | --- | --- |
| Komando | Semua Worksheet | Ringkasan worksheet IAMSAR (read-only saat kerangka) | — |
| Komando | Pola & Rute | Pola pencarian Vol II (parallel sweep, NS/SS, sector, dsb. — set pola IAMSAR 📋) | Vol II App. N + bab pola |
| Komando | Briefing & De-briefing | Form briefing OSC 📋 | Vol III |
| Komando | Generator Soal | Soal berlabel edisi IAMSAR |Vol II contoh 📋 |
| Udara | AWA + MoBo | Fisika generik bersama (label lembar diganti IAMSAR 📋) | generik |
| Udara | Aero Drift (ADW) | **Sudah IAMSAR-ready**: Table N-13/N-14 dipakai app ✅; sisanya validasi B.1–B.13 📋 | Vol II App. N |
| Udara/Laut/Darat | Intercept · Alokasi Aset · Hitung Dasar · Renops | Kerangka; alokasi mengikuti effort IAMSAR (6E) | Vol II |
| Laut | ASW + MoBo | Drift laut: leeway IAMSAR (karakteristik objek Vol II 📋) + current | Vol II |
| Laut | WS 1 (Datum) | Datum IAMSAR: **E = √(X²+De²+Y²)** ✅ (App. K-31; sudah ada di `geo.ts computeE`) — X dari N-1/N-2, De dari drift, Y = C.1+C.4; SR = DD/E ✅ | Vol II App. K/Q |
| Laut | WS 2 / WS 8 | Sweep width IAMSAR N-4…N-8 (❌ MISSING → 6D) + faktor cuaca | Vol II App. N |
| Darat | WS 3 / WS 4 | Pencarian darat IAMSAR: apakah dicakup Vol II/III atau diserah national supplement 📋 (IAMSAR inti = laut/udara) | Vol II 📋 |

Tab Referensi (selector Vol I/II/III, iframe PDF R2 `#page=`, find bawaan
viewer — tanpa full-text search sampai Vol I–III terinspeksi) mengikuti pola
`AusSarManualDialog`; diaktifkan setelah checklist unggah §8 selesai.

## 6. Rencana plotting & geodesi

- **Geodesi**: posisi datum & jarak panjang memakai WGS-84 Vincenty
  (`src/lib/sar/upsGeodesic.ts`) — BUKAN geodesi bola AusSAR (aturan §5b).
  AusSAR tidak diubah (dibekukan baseline).
- **PlotScene adapter**: `SarProfile.buildPlotScene`/`buildUpsScene` (kontrak
  TAHAP 3, diisi Tahap 6) — builder geometri dari state profil ke renderer
  peta/UPS yang sama (renderer generik, data per profil).
- **Layer peta**: namespace per profil `iamsar:…` / `aussar:…`; basemap &
  layer dasar (OSM, scan, KANSAR, SRU) tetap bersama (kesepakatan §5b).
- **UPS**: kalibrasi/scan/petak UPS generik tetap dipakai; label edisi pada
  keluaran cetak wajib IAMSAR (ekspor belum berlabel metode — temuan audit).

## 7. Graf dependency worksheet & staleness

- Infrastruktur siap: `worksheetDependency.ts` (graf hulu→hilir) +
  `capabilityRegistry` (`SAR_CAPABILITY_REGISTRY`) + invalidasi
  `workspaceContext.invalidateDependents`.
- TAHAP 1: badge stale **tidak ada di UI** — untuk IAMSAR badge stale &
  label provenance UI ditambahkan (§5c), AusSAR dibiarkan tanpa badge.
- Rencana graf IAMSAR (hulu → hilir):
  - N-13/N-14 + TASg/glide → ADW (B.4/B.6) → posisi awal.
  - Leeway IAMSAR + current → drift laut → datum (WS 1) → search area.
  - N-4…N-8 + faktor cuaca → corrected sweep width (prosedur App. N) →
    track spacing/pola → effort & alokasi (N-10 POD) → pola & rute.
- Aturan hulu→hilir yang berlaku sejak TAHAP 3: perubahan hulu → hilir
  "stale" + recalculation; hasil disahkan = snapshot.
- Skenario uji ENV-01…ENV-12 (matriks environment/asset) menjadi kasus uji
  graf ketika worksheet IAMSAR mulai terisi (6B+).

## 8. Checklist unggah R2 (prasyarat aktif referensi)

Progress 2026-11-21: **PDF Vol II & III diterima & diinspeksi** (salinan
lokal `docs/iamsar/`); langkah 3 & 5 selesai (judul tabel ✅, AMBIGU #3 ✅).
**Vol I diterima 2026-11-21** (164 hlm., "2022 EDITION — Volume I
Organization and Management"; set 3 volume lengkap di sisi pengguna —
lihat VERIFIKASI_IAMSAR_2022.md §7).
**SELESAI PENUH 2026-11-21**: langkah 1 ✅ (3 PDF diunggah pengguna ke R2,
URL 200 OK), 2 ✅ (`NEXT_PUBLIC_R2_IAMSAR_BASE` di Vercel: Production +
Preview + Development via CLI), 4 ✅ (DOCS_TEMPLATE → docs aktif
`iamsarReferenceDocs()` + dialog `IamsarManualDialog` + tombol Manual
per-profil; uji kontrak diperbarui). **Prasyarat tab Referensi aktif —
TUNTAS.** Checklist terakhir:

1. ✅ Unggah 3 PDF ke bucket R2 public `SAR-Calc/` — **selesai 2026-11-21
   (pengguna)**: nama file aktual `iamsar 2022 vol 1.pdf`,
   `iamsar 2022 vol 2.pdf`, `iamsar 2022 vol 3.pdf` (beda dari DOCS_TEMPLATE
   awal → template disesuaikan; URL dibangun `iamsarDocUrl()` dengan
   encodeURIComponent). Semua URL 200 OK.
2. ✅ Set env `NEXT_PUBLIC_R2_IAMSAR_BASE` = `https://pub-d8c83cfa4b484c65bc116392ce0fc1a0.r2.dev/SAR-Calc`
   — **selesai 2026-11-21** di Vercel (Production + Preview + Development,
   via CLI `vercel env add`) → build berikutnya memakainya.
3. ✅ Verifikasi patokan: Table N-13 hal. N-20 Vol II (digitisasi cocok);
   judul N-1…N-14 terkunci (VERIFIKASI §3).
4. ✅ Promosikan DOCS_TEMPLATE → `reference.docs` (`iamsarReferenceDocs()`,
   getter — [] bila env kosong) + aktifkan Referensi IAMSAR:
   `src/components/sar/IamsarManualDialog.tsx` (pola AusSarManualDialog,
   state "belum dikonfigurasi" bila env kosong) + tombol Manual per-profil
   di header ("Manual IAMSAR" saat profil iamsar) — uji kontrak diperbarui
   (test:methods 152).
5. ✅ AMBIGU #3 (fs & De/E di Vol II) selesai → `VERIFIKASI_IAMSAR_2022.md`
   §2 + PROGRESS.md.

## 9. Usulan urutan sub-tahap 6A–6J (disesuaikan dari usulan TAHAP 1)

- **6A** Inventory lock: PDF Vol II/III terinspeksi → isi §3–§4 (tanda 📋 habis),
  keputusan AMBIGU #3, netralisasi default.
- **6B** Dasar generik bersama: provenance label edisi pada keluaran/ekspor +
  badge stale UI (hanya IAMSAR) — ✅ **selesai 2026-11-21**: `src/lib/sar/iamsarProvenance.ts` (meta VERIFIED/APPROX/DERIVED + stale/snapshot + gerbang profil) + `src/components/sar/ProvenanceBadges.tsx` (ProvenanceBadge/StaleBadge/IamsarEditionLine) + terpasang di ProfileSkeletonPage; uji `test:prov` (8). **TAHAP 6 SELESAI PENUH (6A–6J).**
- **Wiring UI (pasca-tahap 7)**: W1 ✅ 2026-11-21 — panel WS 1 Datum marine
  App. K-13 (`IamsarDatumWorksheet` + `iamsarWs1State` + dispatcher
  `IamsarTabPanel`) pada tab `ws1` profil IAMSAR; uji +11 (methods 163);
  gerbang 486 uji 0 fail. W2+ menyusul (sweep width/POS, pola, form).
- **Wiring W2** ✅ 2026-11-21 — panel WS 2 Maritime (`IamsarSweepWidthWorksheet`
  + `iamsarWs2State`): sweep width N-4×N-7, upaya/coverage App. L 1–8
  (aturan T 85%), alokasi & optimal App. L 9–16 (Fs graf → Ro/Ao/Co/So);
  rantai WS 1 → WS 2 via snapshot read-only. Uji +17 (methods 180);
  gerbang 503 uji 0 fail. Sisa W3+.
- **Wiring W3** ✅ 2026-11-21 — panel Pola & Plotting (`IamsarPatternWorksheet` +
  `iamsarPatternState` + renderer `IamsarSceneSvg` — konsumen UI pertama
  `buildIamsarPlotScene`): pola §5.5 (VS/SS/PS/CS/CSC) + track line §5.6
  (TSR/TSN), plot north-up. Uji +7 (methods 187); gerbang 510 uji 0 fail.
  Sisa W4+.
- **Wiring W4** ✅ 2026-11-21 — panel Form Vol III (`IamsarFormsWorksheet` +
  `iamsarFormsState`): SITREP pendek/penuh, briefing/de-briefing, search
  action plan message di UI + cek urutan SITREP + cetak A4 (idiom 6I) +
  checklist App. F. Uji +8 (methods 195); gerbang 518 uji 0 fail. Sisa W5.
- **6C** Datum IAMSAR (WS 1 versi IAMSAR, WGS-84) + uji — ✅ **selesai
  2026-11-21**: `src/methods/iamsar/tablesN.ts` (N-1/N-2/N-3 VERIFIED) +
  `datum.ts` (worksheet Datum marine App. K-13 + E App. K-31, WGS-84
  Vincenty) — 14 uji golden dari Appendix Q (datum 37-48.7N/065-26.3W ✓,
  DD 37.5, E 31.67, SR 1.18). ASW/WC/TWC/LW worksheet engines menyusul
  (input engine datum 6C menerima hasilnya).
- **6D** Sweep width IAMSAR: digitisasi N-4…N-8 + prosedur corrected sweep
  width + uji registry — ✅ **selesai 2026-11-21** (diperluas sampai N-9):
  `src/methods/iamsar/sweepWidthN.ts` — TABLE N-4 (9 objek × 5 vis), N-5/N-6
  (23 objek × 3 altitud × 6 vis, footnote PIW ×4 @500 ft), N-7 (fw), N-8 (fs),
  N-9 (darat, sel "—" = null) + `selectMarine/AirVisibilityBandNm` (konvensi
  aplikasi, dilabeli jelas) + `computeCorrectedSweepWidthNm` (W = Wu × fw ×
  fs). Transkripsi 314 pasangan (km,NM) diverifikasi silang km×0.53996
  (scripts/verify_sweepwidth_n.py); uji sampel + golden rantai §4.6.7
  (6.2 × 0.9 = 5.58 ≈ 5.6 NM).
- **6E** POD/effort/alokasi (N-10 + pola & track spacing) — ✅ **selesai
  2026-11-21**: `src/methods/iamsar/podEffort.ts` — Tabel N-10 (ft darat),
  worksheet Zta App. L-2 (T = 85% × min; W = Wu×fw×fv×ff; Z = V·T·W;
  Zta = ΣZ), coverage C = Z/A & C = W/S (§4.6.13), rantai alokasi App. L-9
  (fZ = E²/E·L → Zr → Zrc → fs → Ro → Ao titik/leeway/garis → Co → So),
  POD normal = 1−e^(−C) (VERIFIED, 3 validasi), POD ideal & graf fs
  N-5/N-6/N-7 (APPROX baca graf via analisis piksel; anchor §4.6.15b &
  App. Q-11 ✓), POS = POC×POD, POCnew = (1−POD)·POCold. Uji golden rantai
  penuh App. Q (Zta 5193.5 → Zr 5.18 → fs 1.1 → Ro 34.83 → Ao 7464 →
  Co 0.70 → So 6.47/6.5). Catatan pembulatan worksheet: manual membulatkan
  W (4.59→4.6) & E (31.6659→31.66) antar-langkah — engine presisi penuh.
- **6F** ADW penyempurnaan — ✅ **selesai 2026-11-21**: `src/methods/iamsar/leewayN.ts` (Figure N-2/N-3 leeway: 16+19 entri legenda dengan sudut divergensi & leeway error tercetak VERIFIED; persamaan garis hasil analisis piksel APPROX; entri berbagi garis via grup brace+panah; vektor downwind ± divergensi dengan sisi operator wajib eksplisit) + `src/methods/iamsar/survivalN.ts` (Figure N-13 zona wind chill VERIFIED + Figure N-14 kurva survival time APPROX, catatan "bukan recommended search time" di-echo) + validasi penuh ADW B.1–B.13 terhadap instruksi App. K (tests/methods/iamsarAdw.test.ts). Uji: iamsarLeeway.test.ts (21), iamsarSurvival.test.ts (11), iamsarAdw.test.ts (26).
- **6G** Pola & rute + plotting — ✅ **selesai 2026-11-21**: `src/methods/iamsar/patternsN.ts` (katalog 8 pola §5.5 VERIFIED; TSR/TSN geometri Fig 5-4/5-5 offset ±½S/±S; CSC Vs=(S×Va)/(L+S) §5.5.13; rotasi pencarian kedua VS ½sektor/SS 45°; elektronik §5.6.3: kedua tegak lurus, ketiga ½S) + `src/methods/iamsar/posGraphsN.ts` (Figure N-11/N-12 cumulative POS pencarian optimal, APPROX — analisis piksel guided, 4 kurva monotonik; saturasi dilabeli; catatan "optimal (Bab 4)" di-echo) + `src/methods/iamsar/plotSceneN.ts` (implementasi pertama buildPlotScene/buildUpsScene: layer `iamsar:datum|area|pattern:<kode>|pattern-waypoints|csp-exit|trackline:<var>|ups-sheet` berlabel edisi). Uji: iamsarPatterns.test.ts (24).
- **6H** Form/checklist Vol III — ✅ **selesai 2026-11-21**: `src/methods/iamsar/volIIIFormsN.ts` (SITREP App. D short/full + 6 notes + urutan nomor & interval "no change" 3 jam; briefing/debriefing App. E; search action plan message §12 tujuh bagian; checklist App. F 17×4 peran) + struktur lembar kerja workbook pengguna "Optimal Search Planning New (1).xls" (Total Available Search Effort & Effort Allocation baris 1-16 — T=85% rule identik engine 6E; Search Action Plan per tipe datum — hitung tetap di 6E/6G). Uji: iamsarVolIIIForms.test.ts (18).
- **6I** Ekspor IAMSAR — ✅ **selesai 2026-11-21**: `src/lib/sar/iamsarVolIIIExport.ts` (renderer lembar cetak SITREP/briefing/debriefing/action plan/checklist App. F + paket gabungan, semua berlabel edisi "IAMSAR Manual 2022 (Vol I–III)"; wajib kosong = *** BELUM DIISI ***), `renderSearchActionPlanText` App. L-23 kini berlabel edisi, `src/components/sar/VolIIIFormsExport.tsx` (5 tombol PDF pola ExportButtons, lembar kosong resmi bila tanpa input), registry kapabilitas `doc-iamsar-voliii-forms`, script `test:voliii` (10 uji).
- **6J** Uji integrasi ENV-01…ENV-12 + penutupan dokumentasi — ✅ **selesai 2026-11-21**: matriks 12 skenario didefinisikan eksplisit (dimensi anti-salah-pakai; lihat tests/iamsarIntegration.test.ts) + gerbang `src/methods/iamsar/applicability.ts` (yes/conditional/no + alasan) + rantai penuh angin→…→POS per skenario; gerbang akhir 358 uji 0 fail. **TAHAP 6 (6A–6J) SELESAI** — sisa terbuka hanya 6B (kosmetik label provenance di UI worksheet).

Pengisian tetap **tanya per sub-tahap** (aturan PROGRESS) — urutan di atas
bukan komitmen sampai disetujui.

## 10. Sumber verifikasi TAHAP 5

- **PDF resmi (diunggah pengguna 2026-11-21, dibaca via pdftotext + halaman
  terpilih):** `docs/iamsar/IAMSAR_2022_Vol_II.pdf` (App. K-31–K-32,
  Q-9–Q-10, N-2–N-12, §4.5–4.6, §5.3.3, glossary) &
  `docs/iamsar/IAMSAR_2022_Vol_III.pdf` (daftar isi iii–iv, Foreword, §9,
  §12) — detail halaman di `VERIFIKASI_IAMSAR_2022.md` §6.
- Laporan verifikasi repo: `docs/VERIFIKASI_IAMSAR_2022.md` (2026-11-21).
- IMO — IAMSAR Manual (deskripsi 3 volume & audiens; adopsi 1999, amandemen
  tiga tahunan): https://www.imo.org/en/ourwork/safety/pages/iamsarmanual.aspx
  (dibuka 2026-11-21).
- MSC.1/Circ.1686 (27 Jan 2025) — Amandemen IAMSAR Vol III; menyebut prosedur
  corrected sweep width dari tabel Appendix N (snippet pencarian, PDF
  register-iri.com): https://www.register-iri.com/wp-content/uploads/MSC.1-Circ.1686.pdf
- Lloyd's Register 24/2025 — amandemen IAMSAR efektif 1 Jan 2026 (snippet
  pencarian): https://www.lr.org/en/knowledge/class-news/24-25
- Repo: `docs/AUDIT_TAHAP1.md` (§1–§6), `src/lib/sar/referenceTables.ts`,
  `src/lib/sar/tableN13.mjs`, `src/methods/iamsar/reference.ts`,
  `docs/PROGRESS.md` (catatan teknis & keputusan).

## 11. Status pemetaan FORM ASLI — reform R0–R2 (2026-11-22)

Prinsip (aturan R0–R1): halaman PDF ASLI sebagai latar, nilai overlay pada
garis isian asli (sistem koordinat pt tunggal layar=ekspor), tanpa form
tiruan, panel error tanpa fallback (aturan 3), dokumen runtime dari R2 via
HTTP Range — tidak pernah masuk repo/bundle (aturan 4).

**Alat kalibrasi internal** (batch R2-1, generalisasi pipeline R1; lokal,
tanpa byte berhak cipta di repo):
- `scripts/r2cal_scan.py` — peta halaman form (label cetak + judul).
- `scripts/r2cal_extract.py` — ekstraksi garis isian vektor (stroke tipis
  horizontal) + label + PNG kalibrasi bernomor; **TEREVALIDASI: mereproduksi
  27/27 garis registry K-13 teruji** (miss 0).
- `scripts/r2cal_gen.py` — ikatan field (id/kind/storeKey) + koordinat JSON →
  registry TS (`src/methods/iamsar/forms/{asw,twc,lw,totalE}.ts`).

**Tabel status batch (rantai datum marine, Vol II App. K):**

| Form | Label cetak | Hlm fisik | Field | Input terikat | Computed | Unbound (menunggu store v2/engine) |
| --- | --- | --- | --- | --- | --- | --- |
| Datum worksheet | K-13/K-14 | 355–356 | 27 | 12 | 15 | 0 (identitas menyusul v2) |
| Average surface wind (ASW) | K-19 | 361 | 69 | 1 (B.2→aswdVeKts) | 0 | 68 |
| Total water current (TWC) | K-22 | 364 | 28 | 3 (B.5→twcDir/twcSpeed, B.6→twcError) | 0 | 25 |
| Leeway (LW) | K-28 | 370 | 19 | 5 (6a/6b→lw*, 7→lwError) | 0 | 14 |
| Total probable error (E) | K-31/K-32 | 373–374 | 22 | 4 (A.1–A.3, C.1) | 7 (A.6 X, B.1, B.2, B.3 De, C.5 Y, D.1 E², D.2 E) | 11 |

Total batch R2-1: **138 field** (13 input + 7 computed + 118 unbound) —
16/16 kunci `IamsarWs1Inputs` kini punya kotak aslinya. Switcher 5 form di
WS 1 + ekspor per form + ekspor paket rantai (7 halaman, 355→374).

**Inventaris lampiran K lain (halaman fisik terverifikasi, BELUM dipetakan):**
Aeronautical drift worksheet K-6/K-7 (348–349) + instruksi K-8? (350);
Average wind aloft (AWA) worksheet (352, label cetak K-10? — terverifikasi
judul) + instruksi K-11 (353); Wind current (WC) worksheet K-26 (368) +
instruksi K-27 (369); instruksi datum K-15–K-18 (357–360); instruksi ASW
K-20/K-21 (362–363); instruksi TWC K-23–K-25 (365–367); instruksi LW
K-29/K-30 (371–372); instruksi E K-33+ (375+). **[Inspeksi K-34–K-37 —
Batch 5, 2026-11-22]** K-34 (376) = instruksi E lanjutan bagian C
"Probable search facility position error (Y)" (navigational fix error →
Tabel N-1/N-2 [sudah terdigitisasi 6C], DR error rate — tanpa form baru);
K-35 (377) = **WORKSHEET BARU** "Determining datum, estimating range and
bearing of pyrotechnic distress signals" (bagian A jenis flare: parachute /
meteor / hand-held; 44 objek gambar = garis form, BELUM terkalibrasi —
kandidat batch berikut) + instruksi K-36/K-37 (378–379: pelaporan bearing
jam "o'clock", flare balik/bawah horizon, bagian D). Prioritas lama
(ADW/AWA rantai udara + WC) ✅ tuntas di Batch 1.

**Menunggu keputusan (bukan pekerjaan teknis):** purge sejarah `download/`
(keputusan R1 masih terbuka). *[Ditutup di Batch 1: store v2 + pengikatan
engine ASW/TWC/WC/LW terikat & diuji; field identitas kasus header tetap
`unbound` sesuai kebijakan.]*

**Appendix M status (Batch 5 + 6):** grid standar A–J (M-11..M-20, Figure
M-3..M-12) TERIKAT registry `forms/probMap.ts` — POC per sel VERIFIED dari
cetakan, Σ cetak 99.80–100.08% tercatat tanpa penormalan; dipakai engine
`probMapChain.ts` (baris 13 L-28 per sel) + panel evaluasi. ✅ Batch 6
menutup sisanya: worksheet penyiapan peta M-1 (point, 18 field), M-4
(line, 18 field), M-7 (area uniform, 2 field), M-8 (area generalized, 0
field — instruksi murni, POC per sel manual) TERIKAT registry
`forms/mpm.ts` + chain `IAMSAR_MAP_PREP_CHAIN` (tab "13. Peta Awal");
Grid finder M-9 = Table M-1 (23 baris verbatim) + matching cell widths
M-10 = Table M-2 (10 huruf) di `engine/mapPrepM.ts` (nearest ε 1e-9,
faktor tercetak apa adanya); cross-sections line datum M-21 = Figure
M-13 A–J verbatim di `engine/crossSectionsM21.ts` (C = Figure M-1 persis;
F[0] 0.4% verifikasi visual) + `buildLineDatumMap` kompatibel engine
peta Batch 5. Instruksi M-2/M-3/M-5/M-6 tidak didaftarkan (konsisten
kebijakan: halaman instruksi tanpa isian tidak masuk registry).
