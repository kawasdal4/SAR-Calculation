# Refactor Multi-Unit Search Planning, Coordinated Search Pattern & Aircraft Deconfliction — Profil IAMSAR

**SAR Calculator — Basarnas · Referensi utama: IAMSAR Manual Volume II, 2022 Edition**
Tanggal: 2026-11-27 · Lingkup: modul **C. Koordinasi Multi-Unit dan Zona Operasi** pada profil `iamsar` (profil `aussar` tidak disentuh).

Target UX yang diwujudkan: **COMPUTE FIRST → SHOW FOUR OPTIONS → USER SELECTS → PREVIEW ON MAP → PLANNER CONFIRMS**.

---

## 1. Audit kondisi modul sebelum perubahan

| Komponen | Kondisi saat audit | Masalah utama |
|---|---|---|
| `src/methods/iamsar/multiUnit.ts` (369 baris) | Layer koordinasi + geometri + CSC; `IamsarOperationGroup` tersimpan di localStorage `sar.iamsar.operationGroup.v1` | Field `method` **mencampur 6 nilai**: `visual`/`flow` (metode deconfliction IAMSAR §7.5.4–7.5.5) dengan `csc`/`independent-sector`/`surface-parallel`/`electronic-visual` (Coordinated Search Pattern) — melanggar mandat pemisahan §2 master prompt |
| `IamsarDecisionCenter.tsx` §C | Formulir panjang: identitas (Operation/Case/Datum/SearchPlan ID, SMC/OSC/ACO, "Frekuensi koordinasi") sebagai **free text** | Identitas seharusnya read-only dari worksheet Identity (`id.caseNumber`, `id.datumNumber`, `id.searchPlan`); tidak ada Secondary Channel, tidak ada SITREP Schedule; tidak ada validasi personel |
| Zona | Dibuat lewat **textarea koordinat manual**; tombol "Usulkan dari shared boundary" (`proposeCoordinationZone`) hanya bekerja bila dua rectangle tepat berbagi edge | Bertentangan dengan §8: peta harus menjadi pusat interaksi; zona tidak dibuat bila boundary tidak persis sama |
| Per-SRU | `searchRole` hanya visual/electronic/surface (jenis sensor) | Tidak ada role operasional Search Unit / Surface Support-Evacuation / Rescue-Recovery; tidak ada rute kapal evakuasi; tidak ada status "Unassigned" yang ditonjolkan |
| Altitude | Peringatan 150 m hanya untuk metode `flow` | Tidak ada Common Altitude Reference sebagai keputusan planner, tidak ada validasi pasangan adjacent per §5.10.11 |
| Rekomendasi | Tidak ada — pengguna memilih metode lewat dropdown tanpa perhitungan | Tidak ada COMPUTE FIRST, tidak ada status kelayakan (Recommended/Available/Needs Data/Not Suitable), tidak ada perbandingan 4 opsi |
| Staleness | Tidak ada | Perubahan ETA/CSP/DoC/geometri tidak memicu pemeriksaan ulang konfigurasi |
| Status operasi | Tidak ada | Tidak ada Draft / Needs Planner Review / Confirmed by Planner |
| Peta | Panel hanya menampilkan tabel teks | Tidak ada preview zona/opsi; peta existing (`IamsarOncMap`, overlay `drawIamsarOverlayLayers`) tidak terhubung ke modul multi-unit |

Yang **sudah baik dan dipertahankan**: geometri geodesik (`upsDirect` Vincenty WGS-84, frame lokal AEQD `localMetricFrame`), `validateIamsarPolygon`, `convexOverlapAreaNm2`, topologi canonical (`searchAreaTopology` — shared boundary koordinat identik), deteksi kandidat kolinear `findManualSharedBoundaryCandidates` (ambang aplikasi 0.5 NM), simulator CSC, validasi containment/overlap, fail-closed Contour Search (OS), audit trail append-only.

## 2. Daftar file/component yang diubah

**File baru:**

| File | Isi |
|---|---|
| `src/methods/iamsar/deconfliction.ts` | Engine Aircraft Deconfliction: adjacency detection, pembangun polygon zona dari shared boundary, crossings, vertical separation, 4 opsi + decision engine, fingerprint staleness, usulan rute evakuasi |
| `src/components/sar/iamsar/IamsarMultiUnitPlanner.tsx` | Dialog planner Bagian A–E (hook `useIasmultiUnitPlannerState` + render), satu instansi page-level |
| `src/components/sar/iamsar/IamsarDeconflictionPreviewMap.tsx` | Peta preview Leaflet (client-only) dengan polygon editable (vertex draggable) |
| `tests/iamsarDeconfliction.test.ts` | 31 test untuk 11 skenario wajib master prompt §12 |

**File yang dimodifikasi:**

| File | Perubahan |
|---|---|
| `src/methods/iamsar/multiUnit.ts` | Field additif Operation Group (primaryChannel/secondaryChannel/sitrepSchedule, oscSruId, sruRoles, evacuationRoutes, deconfliction, operationStatus), konstanta `IAMSAR_COORDINATED_PATTERN_METHODS`, sanitasi + migrasi label, `evaluateIamsarOperationReadiness` |
| `src/components/sar/iamsar/IamsarMultiUnitPanel.tsx` | Tombol "Buka Multi-Unit Planner" (event `sar:iamsar-open-multi-unit-planner`) |
| `src/components/sar/iamsarForm/IamsarDecisionCenter.tsx` | §C diringkas: pola Coordinated Search Pattern saja (4 nilai), identitas read-only dari store, Primary/Secondary Channel + SITREP, textarea koordinat zona diganti arahan ke planner (daftar zona tersimpan tetap tampil) |
| `src/app/page.tsx` | Mount `IamsarMultiUnitPlanner` (satu instansi, hanya profil iamsar) |

**Tidak disentuh:** semua worksheet (Datum, Zta, EA, Sweep Width), `assetAllocation`, `assetPattern`, `cscSimulation`, `searchAreaTopology`, `multiUnitPatterns.ts` (profil AusSAR), engine ekspor, modul montecarlo.

## 3. Perubahan database/schema/migration

Tidak ada perubahan skema Prisma/API — persistensi modul tetap localStorage `sar.iamsar.operationGroup.v1` dengan **skema additif** (kompatibel data lama):

1. Field baru bersifat opsional dengan default aman; `sanitizeIamsarOperationGroup` menerima payload lama tanpa field baru dan **tidak pernah menghapus/mengubah** field lama (`method`, `coordinationFrequency`, `smc/osc/aco`, `csc*`, `zones`, `audit` tetap).
2. Migrasi label (bukan data): `coordinationFrequency` lama **disalin** ke `primaryChannel` bila field baru kosong; field legacy dipertahankan.
3. Nilai `method` lama `visual`/`flow` dipertahankan apa adanya (data historis tidak rusak); UI menampilkan catatan migrasi dan memindahkan pilihan ke modul Deconfliction — tidak diubah diam-diam.
4. Sanitasi idempotent (uji: `sanitize(sanitize(x)) === sanitize(x)`) — update tidak membuat duplicate record; nilai asing ditolak (role bukan salah satu enum → dihapus; zona/rute < 2 titik → ditolak; `deconfliction.method` tidak valid → null).
5. Data historis (audit append-only, maks 100 entri) tetap utuh.

## 4. Diagram data flow baru

Lihat `download/dataflow_multiunit_iamsar.png` (juga tertanam pada laporan docx). Ringkasan: worksheet sumber (Identity, Alokasi Aset, Search Pattern, EA/Zta+Datum) → `IamsarOperationGroup` + engine deconfliction + evaluator kesiapan → UI planner (Bagian A–E) + peta preview + DecisionCenter ringkas → Search Action Plan (setelah validasi lolos dan konfigurasi tidak stale). Keputusan planner (pilih/konfirmasi) mengalir kembali ke Operation Group dengan audit trail. Satu data = satu sumber kebenaran; relasi antar-modul memakai ID (caseId/datumId/searchPlanId/assetId/subAreaId).

## 5. Penjelasan UI/UX setelah refactor

Formulir C panjang diganti **Multi-Unit Planner** (dialog satu instansi, dibuka dari panel worksheet atau DecisionCenter):

- **Bagian A — 1. Operation Identity & Command Structure**: identitas (Operation ID otomatis, Case/Datum/SearchPlan ID) read-only dengan indikator "Belum tersedia" + modul sumber; SMC dengan tombol "Gunakan planner aktif" (identitas dari `id.planner`); OSC dengan relasi SRU (`oscSruId`); ACO conditional dengan penekanan bahwa field kosong ≠ ACO tidak diperlukan; Primary/Secondary Communication Channel; SITREP Schedule.
- **Bagian B — 2. SRU Assignment & Search Responsibilities**: tabel SRU otomatis dari Alokasi Aset dua domain — Call Sign/Facility Type/Sub-area/Pattern/CSP/DoC/Altitude/ETA **linked/read-only** dengan penanda "Belum tersedia (modul sumber)"; kolom keputusan planner hanya **Assigned Role** (Search Unit / Surface Support-Evacuation / Rescue-Recovery); status **Unassigned** merah; kartu rute evakuasi untuk role Surface Support (usulan rute tengah = desain aplikasi, konfirmasi geometri wajib).
- **Bagian C — 3. Aircraft Altitude & Separation**: hanya tampil bila ada aircraft; Common Altitude Reference dipilih planner (MSL/AGL/Planner-defined — tidak dianggap otomatis); tabel altitude linked; hasil pemeriksaan pasangan adjacent (pass / insufficient / missing) — sistem hanya menandai, tidak mengubah altitude.
- **Bagian D — 4. Computed Aircraft Deconfliction Options**: hanya aktif bila ≥2 aircraft; Conditional Input visibilitas (null = belum tersedia, tidak pernah diasumsikan); lebar zona default 2 NM (panduan, bukan wajib, interpretasi geometri terdokumentasi); **4 kartu** berisi status kelayakan berwarna, alasan spesifik, kelebihan, keterbatasan, jumlah aircraft terdampak, tombol **Preview di peta** dan **Pilih metode**; panel metode terpilih menampilkan waktu/identitas/fingerprint dan **tabel alternatif** (hasil perbandingan, tidak aktif); banner **Configuration Outdated — Recalculation Required** dengan tombol hitung ulang; kandidat zona per pasangan sub-area dengan window aktif, syarat masuk/komunikasi/laporan keluar (template terisi otomatis, editable), Search Disposition untuk No Fly Zone, checkbox konfirmasi dengan teks wajib §8.3, tombol Reset ke hasil generate.
- **Bagian E — Map & Geometry Integration**: peta Leaflet dengan **9 toggle layer** (Overall Search Area, Sub-area, Aircraft Pattern, Vessel Pattern untuk Search Unit, Evacuation Route, CSP, Coordination Zone, No Fly Zone, titik masuk/keluar), preview per opsi, editing vertex zona (drag), Reset ke hasil generate — textarea koordinat tidak lagi menjadi cara utama.
- **Status operasi** pada header (Draft / Needs Planner Review / Confirmed by Planner) + panel validasi kesiapan yang memuat per item: severity, pesan spesifik, SRU terdampak, modul perbaikan, dan arahan data. Footer: **Confirm by Planner** terkunci saat masih ada error; konfirmasi tetap dinyatakan bukan clearance penerbangan.

## 6. Penjelasan sumber setiap field

| Field | Sumber | Perlakuan |
|---|---|---|
| Operation ID | Dibuat otomatis (`OP-<caseNumber>-<YYYYMMDD>`) | Read-only, dibuat saat penyimpanan pertama |
| Case ID / Datum ID / Search Plan ID | `id.caseNumber` / `id.datumNumber` / `id.searchPlan` (worksheet Identity) | Read-only; kosong → "Belum tersedia" + modul tujuan |
| SMC / OSC / ACO | Keputusan planner; SMC dapat diambil dari `id.planner` | Input tervalidasi non-kosong; OSC dapat ditautkan ke SRU (`oscSruId`); tidak ada personel fiktif |
| Primary/Secondary Channel, SITREP Schedule | Planner | Field terpisah; sistem tidak mengarang kanal |
| SRU, Call Sign, Facility Type | SRU Registry / lembar Alokasi Aset | Linked/read-only |
| Assigned Role | Planner (Bagian B) | Enum 3 role |
| Assigned Search Sub-area | `assignedSubArea` / `plan.subAreaId` | Linked; '-' → Unassigned |
| Search Pattern, CSP, Direction of Creep, Track Spacing | Worksheet Search Pattern + engine (`computeAssetPatternGeometry`, `resolveEffectiveTrackSpacing`, CSP override planner) | Linked/read-only |
| Assigned Altitude | `plan.searchAltitudeM` (lembar SRU) | Linked/read-only; kosong → error readiness (tanpa default) |
| ETA | `plan.arrivalTime` (diturunkan depTime + transit) | Linked/read-only |
| Search Availability | Kecepatan cari lembar SRU | Read-only; kosong → "Belum tersedia" |
| Overall Search Area Geometry | `buildIamsarMapOverlay(store, results).searchArea.corners` | Sumber tunggal peta & validasi containment |
| Coordination Zone | Generate dari shared boundary (`buildZonePolygonFromBoundary`, width planner) | Tersimpan hanya setelah konfirmasi geometri |
| No Fly Zone | Kandidat dari geometri boundary + keputusan planner | Status Active/Released/Search Completed + disposition |
| Surface Support Route | Usulan aplikasi (major axis) + editing planner | Tersimpan per SRU dengan status konfirmasi |
| Visibility (Conditional Input) | Planner | null = belum tersedia (tidak pernah diasumsikan) |

## 7. Penjelasan logic perhitungan empat opsi

Semua opsi dihitung dari data sumber oleh `computeDeconflictionOptions(units, {altitudeReference, visibility, acoAssigned}, zoneWidthNm)`:

- **Prasyarat bersama**: deconfliction diperlukan hanya bila ≥2 aircraft (master prompt §2.2 — satu aircraft + satu kapal tidak mengaktifkan). Geometri rectangle per pola dibangun dari center/L/W/orientasi (PS/CS/CSC via `assetSearchAreaPolygon`; SS dibentuk lokal dengan formula sama; pola tanpa geometri → null tanpa dikarang).
- **Adjacency**: exact shared edge (koordinat identik, jalur canonical) atau kandidat kolinear ≤ 0.5 NM (`findManualSharedBoundaryCandidates`, ambang aplikasi — dipakai ulang dari topology, bukan ambang baru) → garis boundary = midline dua edge pada rentang overlap.
- **OPTION 1 Visual Methods**: menyiapkan assignment per aircraft (sub-area, CSP, altitude), cek overlap area (`convexOverlapAreaNm2`), cek altitude; kelayakan dari visibilitas (Needs Data bila null; Not Suitable bila buruk). Tidak membuat zona apa pun.
- **OPTION 2 Flow Methods**: baris alignment (CSP + DoC per aircraft), penilaian keselarasan numerik 0.1° untuk aircraft adjacent, urutan masuk dari ETA → commenceTime → searchSequence (catatan: aircraft pertama tiba dialokasikan ke area lebih jauh searah creep — usulan, tidak diterapkan), usulan window masuk/keluar (exit = commenceTime + estimasi panjang leg ÷ kecepatan cari — diberi label estimasi aplikasi), daftar konflik; bila tidak selaras → proposal before/after tanpa menyentuh data sumber.
- **OPTION 3 Coordination Zones**: kandidat zona per pasangan adjacent = strip persegi panjang simetris terhadap boundary (`upsDirect` geodesik, ±width/2), validasi polygon (`validateIamsarPolygon`), luas geodesik, titik masuk/keluar dari persimpangan lintasan (search leg + transit) dengan polygon bila dapat ditentukan, template instruksi komunikasi entry/in-zone/exit; tidak berbatasan → **tidak dibuat zona palsu** (Not Suitable dengan alasan).
- **OPTION 4 No Fly Zones**: kandidat strip sama (dimensi serupa CZ), deteksi leg pola yang melintasi zona, luas area tertutup per sub-area (wajib ditangani dalam Search Action Plan), tiga status zona, pengingat koordinasi SMC/OSC/ACO.

## 8. Penjelasan decision engine dan alasan rekomendasi

- **Status**: `Recommended` / `Available` / `Needs Data` / `Not Suitable` — setiap status disertai alasan spesifik (data apa yang kurang, syarat struktural apa yang tidak terpenuhi).
- **Aturan keselamatan wajib dipisah dari skor**: vertical separation < 150 m (500 ft) pada pasangan adjacent selalu dilaporkan sebagai temuan error terlepas dari metode; tidak pernah dinilai lewat skor; tidak ada koreksi otomatis.
- **Penilaian rekomendasi = algoritmik aplikasi** (label tercetak pada setiap opsi, `audit.scoringLabel`): urutan deterministik — Flow direkomendasikan bila adjacent, selaras, waktu lengkap, tanpa konflik; bila tidak, Coordination Zones bila boundary valid; bila tidak, Visual bila visibilitas diketahui baik; No Fly Zones hanya sebagai pilihan terakhir. Bobot tidak dipakai untuk mengabaikan hard constraint. Input keputusan didokumentasikan per opsi (`audit.decisionInputs`). Bila tidak ada yang memenuhi syarat penuh, beberapa opsi ditampilkan Available/Needs Data — tidak ada rekomendasi paksa.
- **Pemilihan planner**: satu metode utama; alternatif disimpan sebagai hasil perbandingan (`deconfliction.alternatives`); rekam waktu + identitas (`selectedBy` dari `id.planner`) + `sourceFingerprint` + `computedAt`. Kombinasi metode hanya lewat pengaturan eksplisit — tidak digabung diam-diam.

## 9. Hasil validasi geometri

- Polygon zona: divalidasi `validateIamsarPolygon` (≥3 titik, rentang lat/lng, duplikat, luas nol, self-intersection) — **geometri invalid tidak dapat dikonfirmasi** (tombol simpan disabled, pesan error per sebab).
- Containment sub-area di Overall Search Area + gap/overlap + topologi canonical (`validateIamsarSubAreas`, jalur canonical tetap dipakai) tampil pada panel validasi.
- Jarak & luas dihitung geodesik WGS-84 (Vincenty `upsDirect`, frame AEQD per operasi) — tidak pernah dari derajat lat-lng langsung; `evaluateLocalGeometryModel` memberi peringatan GEOSPATIAL MODEL REVIEW bila extent > 300 NM atau lintang ekstrem.
- Offset zona 2 NM diverifikasi uji: jarak tepi polygon terhadap boundary = 1.000 NM (±0.01), width 3 NM → 1.5 NM.
- Rute evakuasi dinilai containment dari titik tengah (ujung rute memang di tepi area) dan peringatan "keluar area referensi" bila tengah di luar.

## 10. Hasil automated test

`bun test tests/iamsarDeconfliction.test.ts` — **31 pass, 0 fail** (135+ assertion), memetakan 11 skenario wajib §12:

| Skenario master prompt | Hasil kunci |
|---|---|
| Test 1 heli + kapal evakuasi | `required=false`, semua opsi Not Suitable, kapal bukan aircraft, usulan rute aplikasi, role evakuasi tak menuntut pola |
| Test 2 dua heli adjacent | adjacency terdeteksi (boundary ≈ 4 NM), CSP/DoC dari pattern, pass 600/750 m, insufficient 600/650 m, missing-reference tanpa pilihan planner, 4 opsi tampil, ACO diingatkan |
| Test 3 Visual | visibilitas null → Needs Data; poor → Not Suitable; good → Available/Recommended tanpa zona otomatis |
| Test 4 Flow | selaras + waktu lengkap → urutan ETA + window + Recommended; tidak selaras → proposal before/after tanpa ubah sumber; DoC kosong → Needs Data spesifik |
| Test 5 Coordination Zones | kandidat otomatis, lebar panduan 2 NM (±1 NM terverifikasi), width planner 3 NM, polygon valid, template komunikasi, crossing dihitung, lebar ≤0 → tanpa polygon |
| Test 6 No Fly Zones | kandidat disiapkan, leg penyeberangan & area tertutup tercatat, tiga status zona, pengingat SMC/OSC/ACO/Search Action Plan |
| Test 7 perbandingan | 4 opsi dengan status+alasan+audit, tepat satu Recommended, selection menyimpan fingerprint + 3 alternatif |
| Test 8 geometri kosong | Needs Data, nol polygon dikarang, readiness menandai Unassigned + overall area kosong, `canConfirm=false` |
| Test 9 persistence | sanitize idempotent, data lama utuh + migrasi label, nilai asing ditolak, rute tersimpan utuh |
| Test 10 sumber berubah | fingerprint stabil; berubah untuk ETA/CSP/DoC/altitude/geometri/reference/visibility; stale → error readiness dengan arahan modul |
| Test 11 regresi | validator lama (`validateIamsarMultiUnit` flow/csc/visual) perilaku tidak berubah; readiness spesifik per item; gate Confirmed |

## 11. Hasil end-to-end test

`bun test tests/e2eIamsarWiring.test.ts` — **5 pass, 0 fail**: rantai simpan → muat ulang dengan identifier & geometri konsisten, isolasi per-SRU (perubahan S SRU-01 tidak menyentuh SRU-02/03), Search Action Plan konsisten dengan worksheet sumber, audit history append-only, validasi multi-unit & zona tidak melempar pada konfigurasi E2E. Operation Group skema baru lulus seluruh e2e tanpa migrasi data.

## 12. Bukti tidak ada regresi

- `bun test tests/` (full suite, 2046 test / 139 file): **2031 pass / 15 fail / 23594 assertion** pada tree berubah — daftar kegagalan **identik byte-per-byte** dengan tree bersih (`git stash` → run → `git stash pop` → run; diff hanya menunjukkan satu unhandled-error antar-test yang muncul di tree bersih dan tidak muncul di tree berubah). Ke-15 kegagalan pre-existing berada di `tests/methods/iamsarBatch2.test.ts` (engine L-1 Zta/WDD/EA) dan test CHANGE_LOG — modul yang tidak disentuh refactor ini.
- Fokus: 71 test pada 6 file terkait (deconfliction, multiUnit, e2e wiring, integration, provenance, profileContract) — **71 pass, 0 fail**.
- `tsc --noEmit` bersih; `eslint` pada 6 file berubah — 0 error/0 warning; `next build` sukses (32 halaman statis; peta memakai `next/dynamic ssr:false` sesuai pola existing agar prerender "/" tidak menyentuh `window`).

## 13. Daftar masalah yang belum terselesaikan

1. **Registry personel belum ada di aplikasi** — validasi SMC/OSC/ACO membatasi pada input tervalidasi non-kosong + identitas planner worksheet + link OSC→SRU. Bila Basarnas menyediakan data personel (mis. dari modul SDM), field SMC/OSC/ACO dapat diubah menjadi select dengan validasi registry (ketergantungan modul lain — tidak dipalsukan).
2. **Visibilitas/cuaca on-scene** belum memiliki sumber worksheet otomatis; saat ini Conditional Input planner. Jika weather panel menyimpan observasi on-scene, engine dapat membacanya sebagai data otomatis.
3. **Kegagalan test pre-existing** (15) di `tests/methods/iamsarBatch2.test.ts` dsb. — ada sebelum refactor ini, di luar lingkup (engine L-1); tidak diperbaiki demi aturan "jangan ubah modul lain".
4. **Titik masuk/keluar zona** dihitung dari segmen lintasan yang tersedia; bila pola belum lengkap, UI menyatakan "belum dapat ditentukan" sesuai ketentuan "jika dapat ditentukan".
5. **Editing polygon zona** memakai drag vertex; tidak ada pemindahan seluruh polygon sekaligus (dapat ditambahkan bila operator meminta).
6. **ACO decision record** — bila SMC memutuskan ACO tidak diperlukan, keputusan tersebut saat ini tercatat lewat audit trail (isi ACO dikosongkan + catatan); field eksplisit "ACO not required (SMC decision)" dapat ditambahkan bila diminta.
