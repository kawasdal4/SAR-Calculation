# Targeted Correction & Final Verification — Multi-Unit Search Planning & Aircraft Deconfliction

**Laporan Deliverable Coding Agent — 27 November 2026**
**Profil:** IAMSAR · SAR Calculator — Basarnas · IAMSAR Manual Volume II, 2022 Edition
**Basis:** Refactor Multi-Unit Search Planning dan Aircraft Deconfliction (commit `a16abc7`) — TIDAK ada refactor ulang; arsitektur, komponen, dan hasil yang sudah benar dipertahankan.

---

## 1. Ringkasan masalah sebelum perbaikan

1. **Shared boundary:** adjacency digabung dari dua sumber — exact edge dan "kandidat kolinear ≤ 0,5 NM" — keduanya sama-sama dipakai sebagai dasar generate Coordination Zone. Jarak antar-area dianggap berbatasan (padahal tidak), tidak ada klasifikasi Near Adjacent / Separate / Point Touch / Overlap / Invalid.
2. **Rute kapal:** containment dinilai dari **titik tengah** rute (`proposeSurfaceSupportCenterlineRoute` mengecek `plan.center` saja); tidak ada validasi LineString penuh, tidak ada pembedaan Transit / On-Scene Support / Evacuation, tidak ada laporan segmen keluar.
3. **Decision engine:** satu nilai `status` per opsi menggabungkan kelayakan + rekomendasi; ranking tetap (Flow → Zones → Visual → No Fly) membuat No Fly Zones otomatis selalu pilihan terakhir meskipun kondisi on-scene menuntut pembatasan ketat.
4. **ACO:** hanya field teks `aco` + audit trail; field kosong bisa tertafsir "tidak perlu ACO"; tidak ada status keputusan eksplisit.
5. **UI/evidence:** empat kartu ada, tetapi belum menampilkan kelayakan/rekomendasi/keselamatan terpisah dan belum ada bukti visual.

## 2. Daftar file yang diubah

| File | Perubahan |
| --- | --- |
| `src/methods/iamsar/sharedBoundary.ts` | **BARU** — klasifikasi 6 relasi boundary (True Shared / Near Adjacent / Separate / Point Touch / Overlap / Invalid) dengan epsilon sadar-skala frame AEQD. |
| `src/methods/iamsar/routeValidation.ts` | **BARU** — validasi LineString penuh per jenis rute + potongan keluar dilaporkan (interior-violation / endpoint-exception / fully-outside). |
| `src/methods/iamsar/acoDecision.ts` | **BARU** — ACO Decision Status, deteksi kebutuhan (IAMSAR Ch 5 §5.10.11), audit append-only, kelengkapan keputusan. |
| `src/methods/iamsar/deconfliction.ts` | Engine: klasifikasi pasangan penuh (`classifyAircraftPairGeometries`), zona hanya dari True Shared Boundary, opsi dengan `feasibility`/`recommendation`/`safety` terpisah, rekomendasi berbasis kondisi on-scene (IAMSAR §7.5.3), No Fly dapat Recommended; usulan rute tengah kini tervalidasi LineString penuh (bukan midpoint). |
| `src/methods/iamsar/multiUnit.ts` | Aditif: `acoDecision`, `acoAudit` (append-only), `evacuationRoutes[].kind`, sanitasi backward-compatible, readiness memakai keputusan ACO + validasi rute per jenis. Konstanta `IAMSAR_COORDINATE_ROUNDING_TOLERANCE_NM` dipindah ke modul leaf (searchAreaTopology) untuk memutus import melingkar; re-export menjaga kompatibilitas. |
| `src/components/sar/iamsar/IamsarMultiUnitPlanner.tsx` | Bagian A: panel ACO Decision + audit trail; Bagian B: pilihan jenis rute + panel validasi per rute; Bagian D: badge KELAYAKAN/REKOMENDASI/SAFETY per kartu + panel Klasifikasi Boundary; Bagian E: garis penghubung Near Adjacent, polygon konflik overlap, segmen rute keluar digambar merah. |
| `tests/sharedBoundary.test.ts`, `tests/routeValidation.test.ts`, `tests/deconflictionDecision.test.ts`, `tests/acoDecision.test.ts` | **BARU** — TEST A (11), TEST B (10), TEST C (11), TEST D (10) + TEST E (5). |
| `tests/iamsarDeconfliction.test.ts` | Dua asersi diperbarui secara sadar (dokumentasi di test): rekomendasi kini mengikuti kondisi on-scene (IAMSAR §7.5.3) — bukan lagi ranking tetap flow-dulu. |
| `scripts/seedScreenshotData.ts`, `scripts/takeScreenshots.sh` | Skrip seed data + sesi screenshot aplikasi berjalan. |
| `download/screenshots/*.png` | 12 screenshot aktual UI (bukan mockup). |

**Tidak disentuh** (sesuai batasan): formula Worksheet Datum, Worksheet Zta, Effort Allocation, Sweep Width Worksheet 2, Land Search, Asset Allocation (struktur), Search Area Worksheet, Search Pattern Single-Unit, algoritma Coordinated Search Pattern yang sudah benar, simulator CSC, ekspor Search Action Plan, profil AusSAR, sistem auth/ownership API.

## 3. Perbaikan 1 — Shared Boundary Detection

`classifySharedBoundary(a, b)` mengklasifikasikan **enam relasi** dengan urutan: invalid → overlap signifikan → true-shared → point-touch → near-adjacent → separate.

- **True Shared Boundary** = pasangan edge kolinear yang benar-benar berimpit: pemisahan perpendikuler ≤ epsilon NUMERIK sadar-skala (`max(0,0002 NM, 3e-4 × jarak frame)` — menutup sliver konstruksi geodesik-AEQD yang terukur ~1e-4 NM/NM, tiga orde magnitud di bawah toleransi kandidat) DAN overlap proyeksi > 0,02 NM (epsilon anti-degenerat, 100× toleransi pembulatan). Identitas endpoint TIDAK diwajibkan — segmen bersama dihitung geometris sehingga edge parsial yang berimpit tetap True Shared.
- **Sliver bukan overlap:** luas tumpang tindih ~1e-4 NM² dari konstruksi rectangle geodesik independen dilaporkan 0 (lebar ekuivalen = luas ÷ edge terpanjang ≤ toleransi pembulatan) — melalui `significantOverlapAreaNm2`.
- **Near Adjacent** = gap ≤ 0,5 NM (toleransi KANDIDAT APLIKASI — ditulis eksplisit bukan IAMSAR): status "Planner Review", jarak aktual + kedua polygon + garis penghubung ditampilkan; **tidak ada Coordination Zone**, tidak ada offset garis tengah diam-diam.
- **Point Touch Only** (kontak ≤ 1e-6 NM tanpa segmen), **Separate Areas** (> 0,5 NM), **Overlapping Areas** (lebar ekuivalen > toleransi → konflik geometri), **Invalid Geometry** (polygon gagal `validateIamsarPolygon`).
- `buildZonePolygonFromBoundary` menolak pasangan bukan-true-shared (return null) — **hanya True Shared Boundary yang menjadi dasar zona otomatis**; lebar tetap total 2 NM (±1 NM per sisi, konsisten interpretasi lama).

## 4. Perbaikan 2 — Validasi seluruh route kapal

`validateIamsarRoute(points, kind, references)`:

- **LineString penuh** pada frame AEQD: geometri (≥2 titik, koordinat valid, tanpa segmen nol), lalu setiap segmen dipotong pada persilangan batas polygon; setiap potongan diklasifikasikan via point-in-polygon **potongan** (bukan rute). Potongan ≤ toleransi pembulatan koordinat (endpoint menyentuh tepi) = kontak batas, bukan jalur keluar.
- **Jenis rute dibedakan:** `transit` (pangkalan ⇄ operasi — tidak wajib di dalam Search Area; lintasan dilaporkan sebagai info; tetap perlu pemeriksaan navigasi), `on-scene-support` (wajib di Overall Search Area / area operasi / corridor), `evacuation` (endpoint di luar area = **endpoint-exception** yang dinyatakan eksplisit; `declaredEndpointException` planner menjadikan status Valid dengan potongan tetap tercatat).
- **Status:** `Valid` / `Needs Planner Review` / `Invalid Geometry` / `Not Evaluated` — setiap potongan keluar dilaporkan: lokasi (titik masuk/keluar), panjang NM, area yang dilanggar, klasifikasi.
- **Batasan keselamatan:** disclaimer eksplisit di setiap hasil — validasi geometri bukan keselamatan navigasi (kedalaman, karang, alur, rintangan, cuaca); rute major axis tetap Suggested Route.
- `proposeSurfaceSupportCenterlineRoute` kini menilai containment dari validasi LineString penuh (bukan `plan.center`), dan readiness memvalidasi setiap rute terhadap Overall Search Area **+ area operasi kapal yang ditentukan** (§4.3B).

## 5. Perbaikan 3 — Decision Engine empat opsi

- Tiga kategori **terpisah** per opsi (tidak digabung skor): `feasibility` (Available / Needs Data / Not Suitable), `recommendation` (Recommended / Alternative / Not Recommended), `safety` (Clear / Warning / Critical-Requires Review) + `safetyFindings`. Field `status` lama dipertahankan sebagai turunan (kompatibilitas UI/test).
- **Rekomendasi berbasis kondisi on-scene aktual** (panduan kondisi IAMSAR §7.5.3 — bukan ranking tetap, bukan formula skor): cuaca baik + separation tervalidasi + tanpa konflik → **Visual**; kondisi visual tidak mendukung + pola selarat tanpa konflik → **Flow**; alur/visual tidak memenuhi syarat + True Shared Boundary tersedia → **Coordination Zones**; visibilitas buruk / separation tidak terpenuhi + alur tak selarat / konflik lintasan → **No Fly Zones DAPAT Recommended**.
- **No Fly Zones tidak lagi otomatis pilihan terakhir**; saat tidak dibutuhkan statusnya Alternative (bukan Not Recommended hanya karena restriktif). Kewajiban penanganan area tetap: statuses Active / Released for Search / Search Completed + reminder Restricted/Unsearched + safety findings.
- Near Adjacent → Coordination Zones & No Fly **Not Suitable** dengan alasan eksplisit (zona tidak dibuat dari batas yang tidak berimpit).
- Data kurang → **tidak ada opsi yang dipaksakan Recommended** (semua Not Recommended dengan alasan "bukti tidak cukup"); kualifikasi ganda → satu rekomendasi utama dipilih menurut kondisi, lainnya Alternative dengan catatan.
- Contoh terverifikasi: `flow.available` tetapi belum Recommended karena CSP belum selaras (Alternative); `visual.needs-data` saat visibilitas belum diketahui; `no-fly.recommended` saat visibilitas buruk.

## 6. Perbaikan 4 — ACO Decision Status

- Status eksplisit: **Pending Assessment / ACO Required / ACO Appointed / ACO Not Appointed — Justification Required** (`IamsarAcoDecision` pada Operation Group — aditif, data lama → null → readiness menilai Pending Assessment).
- **Deteksi** (IAMSAR Ch 5 §5.10.11, tanpa threshold dikarang): jumlah aircraft, True Shared Boundary, Near Adjacent (gap dilaporkan), overlap (potensi konflik), waktu operasi identik (memperkuat bukti saat kedekatan spasial ada — bukan pemicu mandiri). Deteksi → status awal `required`.
- **Appointed:** nama (riil, tidak fiktif), fasilitas/SRU, primary & secondary channel, catatan tugas; kelengkapan divalidasi.
- **Not Appointed:** wajib alasan, dasar pertimbangan, pihak pengambil keputusan, waktu keputusan, catatan keselamatan alternatif; bila proximity terdeteksi → **Needs SMC Review** → readiness **error** → `canConfirm = false` (konfigurasi tidak dianggap siap diterapkan). Field kosong tidak pernah ditafsirkan "tidak perlu ACO".
- **Audit trail append-only** (`acoAudit`): status sebelum → sesudah, pengguna, timestamp, alasan; tidak dipotong saat sanitize (idempoten, tanpa duplikat).

## 7. Bukti visual (screenshot aktual aplikasi berjalan)

Aplikasi production build dijalankan (`next start`), login dengan kredensial developer `.env`, data skenario di-seed via localStorage (payload dibangun modul geodesik aplikasi sendiri), planner dibuka dari tombol profil IAMSAR. Semua screenshot di `download/screenshots/`:

1. `01-tampilan-utama-planner.png` — Multi-Unit Planner terbuka (Bagian A, identitas linked).
2. `02-dua-aircraft-satu-vessel.png` — 2 aircraft + 1 vessel (Bagian B).
3. `03-empat-kartu-deconfliction.png` — **empat kartu sekaligus** dengan badge KELAYAKAN/REKOMENDASI/SAFETY terpisah.
4. `04-visual-methods-preview.png` — Visual Methods preview peta.
5. `05-flow-methods-preview.png` — Flow Methods preview peta.
6. `06-coordination-zones-polygon.png` — kandidat zona dari True Shared Boundary 4,00 NM, polygon valid 6,998 NM², template komunikasi.
7. `07-no-fly-zones-polygon.png` — No Fly Zones + status penanganan area.
8. `08-near-adjacent-review.png` — **Near Adjacent 0,300 NM bukan shared boundary palsu** — panel Klasifikasi Boundary + Coordination Zones/No Fly Zones "0 kandidat zona" (Not Suitable).
9. `09a-aco-required.png` + `09b-aco-not-appointed.png` — ACO Required (deteksi True Shared Boundary) dan Not Appointed dengan alasan + **NEEDS SMC REVIEW**.
10. `10-rute-validasi-segmen-keluar.png` — VALIDASI RUTE (Needs Planner Review): 2 SEGMENT KELUAR dengan koordinat, panjang (0,279 / 3,377 NM), area yang dilanggar, disclaimer navigasi.
11. `11-panel-validasi-akhir.png` — panel Validasi & Status Operasi (readiness).

## 8. Hasil pengujian

### Test baru (semua lulus — 47 test)

- **TEST A** (11): shared boundary identik; floating-point discrepancy; point-touch; near-adjacent 0,1 / 0,49 / 0,5 NM; separate 0,51 NM; overlap; invalid polygon; zona hanya dari boundary valid (near-adjacent → null); interpretasi tidak menyebut shared boundary palsu.
- **TEST B** (10): rute penuh di dalam → Valid; **midpoint dalam tapi segmen keluar → Needs Planner Review**; keluar via sisi polygon (lokasi+panjang dilaporkan); banyak titik belok; transit legal di luar; on-scene support dalam corridor; evacuation endpoint pickup di luar (endpoint-exception eksplisit, declared → Valid); invalid LineString (3 varian); referensi kosong → Not Evaluated; disclaimer navigasi.
- **TEST C** (11): visual baik → Recommended; visibilitas tidak diketahui → Needs Data + tidak ada yang dipaksakan; kondisi buruk → Not Suitable; flow selarat → Recommended; flow tidak selarat → Alternative + zones jadi utama; zona dengan True Shared Boundary valid; zona hanya Near Adjacent → Not Suitable tanpa zona palsu; No Fly Recommended saat pembatasan ketat; No Fly Alternative saat tidak dibutuhkan; data kosong → 0 recommended; audit "bukan formula IAMSAR" + tepat satu rekomendasi utama hanya bila bukti cukup.
- **TEST D** (10): satu aircraft; dua berjauhan; dua berdekatan (0,3 NM); adjacent sub-area; overlap konflik; Required tanpa tindak lanjut; Appointed valid; Not Appointed tanpa alasan; Not Appointed + proximity → Needs SMC Review + canConfirm false; audit append-only (dari→ke, user, waktu, alasan; persist utuh).
- **TEST E** (5): data lama utuh; save/load idempoten tanpa duplikat; empat opsi + metode terpilih persist setelah reload; perubahan sumber → Configuration Outdated; rute lama tanpa `kind` tidak dikarang.

### Regression vs baseline

- Full suite **2.093 test**: daftar kegagalan **identik dengan baseline** (29 fail — semuanya pre-existing pada engine L-1 sebelum refactor, sesuai catatan laporan sebelumnya). **Tidak ada kegagalan baru; tidak ada test yang semula lulus menjadi gagal** — kecuali 2 asersi deconfliction yang diperbarui secara sadar karena perilakunya memang dikoreksi (dokumentasi di dalam test).
- Test terarah modul (7 file): **103 test, 0 fail**.

## 9. TypeScript check

`tsc --noEmit` — **0 error**.

## 10. ESLint

Semua file yang diubah/ditambah: **0 error, 0 warning**. (2 temuan di file lain yang tidak disentuh — pre-existing: `useIamsarAssetAllocSnapshot.ts` unused disable directive; `tests/methods/iamsarGeodesyTopology.test.ts` require import.)

## 11. Production build

`next build` — **Compiled successfully** (32/32 halaman statis).

## 12. Masalah yang masih terbuka

1. **29 fail pre-existing engine L-1** (belum tersentuh — di luar lingkup koreksi ini, konsisten baseline).
2. **Polygon Overall Search Area pada peta planner** berasal dari rantai EA (L-7/L-8). Pada sesi screenshot dengan data seed, referensi "Overall Search Area" berstatus Not Evaluated; validasi rute tetap berjalan penuh terhadap "Area operasi kapal (assigned pattern)". Status Valid Overall akan otomatis aktif ketika EA dihitung pada worksheet.
3. **Tile peta Leaflet** membutuhkan akses tile server eksternal; pada sandbox, tile OSM dibatasi — polygon/marker tetap digambar, basemap bisa kosong.
4. Keputusan ACO appointed **tidak men-sync field `aco` otomatis** (sinkronisasi manual dengan peringatan — konsisten prinsip "tidak ada perubahan sumber diam-diam").
5. Deteksi waktu operasi tumpang tindih masih berbasis kesamaan `commenceTime` (field jendela waktu belum ada di sumber); bukan pemicu mandiri kebutuhan ACO.

## 13. Kriteria penerimaan

Semua kriteria §11 terpenuhi dan dibuktikan oleh test + screenshot aktual (lihat tabel di atas). Near Adjacent tidak lagi dianggap True Shared Boundary; Coordination Zone hanya dari geometri valid; seluruh segmen rute divalidasi; tiga jenis rute dibedakan; tidak ada route valid hanya berdasarkan midpoint; No Fly Zones dapat direkomendasikan berdasarkan kondisi dan tidak otomatis pilihan terakhir; area No Fly Zone punya rencana penanganan; ACO eksplisit, terdeteksi, teraudit; empat opsi tetap dapat dibandingkan dan dipilih; tidak ada perubahan formula worksheet lain; seluruh test tambahan lulus; tidak ada regresi baru; screenshot aktual membuktikan UI.
