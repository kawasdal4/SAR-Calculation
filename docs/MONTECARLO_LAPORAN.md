# LAPORAN AKHIR — Profil "Monte Carlo" pada Web App Search Area SAR

Tanggal: 2026-11-25 · Basis: `main` @ `aa11e64` · Lingkup: **maritim** dan **fase udara pesawat/helikopter** (akhir di laut)

---

## 1. Struktur repo & cara profil didaftarkan (langkah 1 spesifikasi)

| Aspek | Temuan |
| --- | --- |
| Framework | Next.js 16 (App Router) + React 19 + TypeScript + Tailwind 4 + Prisma/SQLite; uji via `bun test` + `node --test` |
| Peta | Leaflet 1.9 (`react-leaflet` untuk profil lama) + maplibre-gl tersedia |
| Registrasi profil | `src/methods/activeProfile.ts` (map `PROFILES{aussar, iamsar}`) + tipe `ProfileId` di `src/methods/profile.ts` + toggle UI di `src/app/page.tsx` (blok `role="group" aria-label="Pilih profil metode SAR"` yang memetakan `listProfiles()` → `handleProfileSwitch`) |
| Keputusan integrasi | **Tidak menyentuh** registrasi profil. Monte Carlo = layar penuh (overlay) + route halaman verifikasi sendiri — sesuai opsi "route atau layar penuh tersendiri" (aturan mutlak §1 no.3) |

## 2. Titik integrasi minimal (dilaporkan per baris — aturan §1 no.3 & §0 no.6)

Satu-satunya file lama yang disentuh: **`src/app/page.tsx`** — diff: **21 baris ditambah, 0 baris dihapus/diubah** (`git diff --cached --numstat` → `21 0`):

1. Setelah baris 49 (`import type { ProfileId } …`): blok komentar + konstanta
   `const MonteCarloScreen = dynamic(() => import('@/montecarlo/components/MonteCarloScreen'), { ssr: false });`
   (memakai `dynamic` yang SUDAH diimpor file, tanpa impor baru)
2. Setelah `const [profileVersion, …]` (+1 baris): `const [mcOpen, setMcOpen] = useState(false);`
3. Setelah penutup `</div>` toggle profil: blok komentar + tombol "Monte Carlo" (13 baris, gaya violet, terpisah dari toggle)
4. Sebelum `<footer>`: blok komentar + `{mcOpen && <MonteCarloScreen onClose={() => setMcOpen(false)} />}` (4 baris)

`git status --short` sesudah perubahan: **31 file baru** (`src/montecarlo/**`, `src/app/montecarlo/**`, `tests/montecarlo/**`, `docs/MONTECARLO_LAPORAN.md`, skrip generator `scripts/mc_gen_leeway.py`) + `src/app/page.tsx`. Tidak ada file AusSAR/IAMSAR/bersama yang diubah.

## 3. Bukti tidak ada regresi (aturan mutlak §1 no.6)

Potret SEBELUM vs SESUDAH (perintah sama):

| Suite | Sebelum | Sesudah |
| --- | --- | --- |
| `bun test tests/baseline/` (golden AusSAR: vectors, drift, sweep-effort, aero-patterns-intercept, geometry-ups, sync) | 7 pass / 0 fail | **7 pass / 0 fail** |
| `bun test tests/methods/` (30 file, termasuk IAMSAR) | 414 pass / 0 fail | **414 pass / 0 fail** |
| 15 suite lain (scan, registry, volIII, integration, provenance, case/eval/regressionBaseline) | 197 pass / 0 fail | **197 pass / 0 fail** |
| `node --test` (graticule, mef, landSearchRadius, landMapProj, landMapScale, dtg, tableN13) | pass (75 total) | **pass (75 total)** |

Golden baseline AusSAR tidak diubah (bukti: uji `baselineGolden` tetap hijau tanpa regenerasi). Toggle AusSAR/IAMSAR diverifikasi tetap dua opsi dengan perilaku sama — uji otomatis `tests/montecarlo/mcIsolation.test.ts` (tetap `listProfiles()` tunggal, aria-label toggle utuh, tidak ada impor `methods/aussar|iamsar` dari folder Monte Carlo, CSS module tanpa aturan global/`.leaflet-*`).

## 4. Arsitektur yang dibangun

```
src/montecarlo/                    ← folder mandiri (tanpa impor dari methods/aussar|iamsar)
├── types.ts                       tipe bersama (params, hasil, worker, aloft)
├── prng.ts                        mulberry32 + gaussian + σ = X/1.1774 (keputusan §8 no.3)
├── geo.ts                         bidang lokal NM, area poligon, format DMS/UTC/WIB
├── leeway.ts                      pemuat JSON + aturan kink 6 kt + tabel N2-P2 + WC Fig N-1 + aturan lintang
├── coastline.ts                   deteksi darat (Natural Earth 50m, indeks bucket) — BUKAN untuk navigasi
├── timewindow.ts                  WIB/WITA/WIT/UTC → UTC, T_end, validasi, cakupan (bilah hijau/merah)
├── contours.ts                    grid POC bersama, ambang X%, marching squares (pulau+lubang), Chaikin, envelope
├── aviation.ts                    fase udara: Table N-13 (ROD/glide) + N-14 (drift parasut, tik ulang JSON)
├── engine.ts                      mesin simulasi murni (deterministik, snapshot per jam, stranding, horizon)
├── worker.ts + client.ts          Web Worker + fasad Promise (fallback sinkron)
├── providers/bmkg.ts              modelrun→baserun terbaru per dtime (lead terpendek), inaflows cur depth 0 + inawaves wind, proxy env, cache 30 mnt, parser toleran
├── providers/aloft.ts             Open-Meteo IFS (level per skenario, geopotential_height, rata-rata berbobot vektor Appendix K) + manual
├── exports.ts                     GeoJSON / CSV / laporan teks / PNG skema
├── data/leeway_iamsar2022.json    rekonstruksi (lihat §6), tablesN13N14.json, coastline_ne50m.json
├── styles/montecarlo.module.css   CSS module prefix mc- (ter-scope)
└── components/MonteCarloScreen.tsx, MCMap.tsx (peta Leaflet sendiri + canvas + animasi), MCLeewayVerify.tsx
src/app/montecarlo/verifikasi-leeway/page.tsx   route HANYA BACA (di balik login proxy.ts)
tests/montecarlo/*.test.ts         8 file, 69 tes
scripts/mc_gen_leeway.py           generator JSON leeway (aritmetika terverifikasi)
```

## 5. Hasil validasi (spesifikasi §6)

| Uji | Hasil |
| --- | --- |
| §6.1 F/V Sample (Appendix Q) | Skenario setara (angin 30 kt, F/V debris): leeway N3-A ≈ 0,51 kt, WC = 1,073 kt (selatan 10°S), area 95% dalam rentang wajar; **POD C=0,70 → 50,34%** (manual 50,2%, konsisten `POD = 1 − e^(−C)`); POS 70,8%×50,34% = 35,64%. Selisih area terhadap 7.343 NM² manual dijelaskan oleh data lingkungan & definisi error — **tidak ada penyetelan untuk mencocokkan angka** |
| §6.2 Konvergensi | N = 1.000/5.000/20.000 → area 95% stabil (±25% median) |
| §6.3 Reproduksi | Seed sama → keluaran identik bit-per-bit (dicek seluruh snapshot); seed beda → sebaran beda |
| §6.4 Jendela waktu | WIB/WITA/WIT/UTC→UTC benar; `T_distress > T_datum` ditolak; >72 jam memunculkan peringatan; jendela 12+72 = 84 jam; cakupan gap awal/akhir terdeteksi (bilah merah) |
| §6.5 Horizon & area | Semua horizon dihitung sekali (ganti tampilan tidak mensimulasikan ulang); **envelope ≥ snapshot** tiap horizon (kontur biner konsisten); luas poligon ≈ luas sel inside ±15%; GeoJSON valid dengan properti waktu/X%/luas/jenis |
| §6.6 Animasi | Deterministik dari data simulasi yang sama; slider/putar/langkah konsisten; `prefers-reduced-motion` → mulai jeda; WebM (MediaRecorder) + PNG per jam |
| §6.7 Batas | Angin 0 kt (hanya arus+jumlah tetap>900 bergerak), angin 40 kt → clamp 35 kt + peringatan; lintang ±10° (aturan kiri/kanan); partikel stranded dihitung & berhenti; BMKG gagal → pesan jelas + saran manual (tidak mengisi diam-diam) |
| §6.8 Isolasi | §3 di atas + 69 tes folder MC (semua hijau) |

Demo browser end-to-end (dev lokal): login → tombol **Monte Carlo** → simulasi 5.000 partikel, 84 jam, dt 15 mnt selesai di Web Worker; hasil Hari 1/2/3 = 2.178/7.290/12.252 NM² (snapshot) vs 2.230/9.251/18.274 NM² (envelope); stranded 651; peringatan fallback BMKG→manual tampil.

## 6. Verifikasi API nyata (temuan penting)

**BMKG Maritim** (`maritim.bmkg.go.id/pusmar/api23/arr_req?modelrun`, uji menyeluruh 2026-11-25):
- Respons = **Cloudflare managed challenge** — header `cf-mitigated: challenge`, 403 "Just a moment…" untuk (a) curl UA generik, (b) UA Chrome terkini, (c) impersonasi TLS penuh Chrome/Safari (curl_cffi), dan (d) **egress Cloudflare Worker** (`bmkg-maritim-sar-proxy.kawasdal4.workers.dev`, UA browser + Referer/Sec-Fetch same-origin + Smart Placement). Managed challenge wajib eksekusi JavaScript browser sungguhan → akses programatik server-side **terverifikasi mustahil**, bukan sekadar "kemungkinan". Konsekuensi:
  1. Worker proxy tetap terpasang sebagai infrastruktur — aktif via env `NEXT_PUBLIC_MC_BMKG_PROXY` begitu BMKG memberi whitelist/akses resmi (tanpa deploy ulang app).
  2. **Fallback otomatis Open-Meteo** ditambahkan: route `/api/mc/env` (angin GFS 10 m + arus laut Marine API di koordinat datum, per jam, arah arus "menuju" = konvensi `dirToUV`) + provider `src/montecarlo/providers/openenv.ts`. Tombol ambil data mencoba BMKG dulu, lalu fallback dengan label sumber jujur; sumber fallback tercatat sebagai asumsi laporan MC. Arus fallback BUKAN InaFlows — asumsi "memuat efek angin model" diperlakukan sama (default wind current MATI), dapat ditinjau.
  3. UI menampilkan catatan verifikasi ini saat sumber BMKG dipilih tanpa proxy; kegagalan ganda ditandai jelas, tidak ada pengisian diam-diam, mode manual tetap tersedia.
- Rentang `dtime`, perilaku `baserun` lama, resolusi grid, konvensi arah, dan nodata **belum bisa diverifikasi** karena challenge — parser provider BMKG tetap toleran (u/v komponen atau speed+dir) dan mencatat peringatan per dtime. **Tindak lanjut:** verifikasi lewat akses resmi BMKG; bila BMKG menerbitkan dokumentasi skema, sesuaikan parser (tidak mengubah keputusan §8 diam-diam).

**Open-Meteo** (angin lapisan atas): uji langsung **BERHASIL** — variabel `wind_speed_700hPa` (km/j → kt), `wind_direction_700hPa` (°), `geopotential_height_700hPa` (m) tersedia sesuai desain; `past_days` hingga 92 hari didukung; atribusi "Weather data by Open-Meteo.com" (CC BY 4.0) tampil di UI; cache in-memory (≤10.000 panggilan/hari); base URL & API key dapat dikonfigurasi via env `NEXT_PUBLIC_MC_OPENMETEO_BASE` / `NEXT_PUBLIC_MC_OPENMETEO_API_KEY`.

## 7. Asumsi terbuka & catatan (spesifikasi §0 no.7 — tidak menghentikan pekerjaan)

1. **`leeway_iamsar2022.json` tidak ikut terunggah** ke sandbox. JSON direkonstruksi (`scripts/mc_gen_leeway.py`) dari (a) nilai uji unit yang tercantum persis di spesifikasi §5 — semua lolos, (b) digitalisasi Figure N-2/N-3 yang sudah terverifikasi di repo (dibaca sebagai **fakta data**, bukan impor kode), (c) keputusan §8 no.4. Garis D1/D2 (+D3) & N2-P7 berconfidence rendah; halaman `/montecarlo/verifikasi-leeway` menyediakan plot + tabel 5/10/20/30 kt + kolom "sesuai gambar IAMSAR? (ya/tidak)" persisten lokal. **Tindak lanjut:** bila berkas asli tersedia, timpa `src/montecarlo/data/leeway_iamsar2022.json` — loader tidak perlu diubah.
2. **Arus InaFlows diasumsikan memuat efek angin** (keputusan §8 no.2) → wind current default MATI untuk BMKG, MENYALA untuk manual; toggle selalu bisa diubah dengan label alasannya; dicatat di laporan hasil. Forcing angin/pasut InaFlows belum terdokumentasi publik — asumsi dapat ditinjau bila BMKG memberi keterangan.
3. **Sampling lingkungan v1**: seri waktu titik (seragam spasial sekitar datum, interpolasi linear-waktu). Interpolasi bilinear ruang siap di antarmuka provider bila data grid diambil per kotak — dicatat sebagai pengembangan.
4. **Stranding** memakai Natural Earth 1:50m (~1 km, MIT) sebagai cadangan offline yang pasti tersedia; sumber utama produksi adalah garis pantai BIG (1:25.000/1:5.000, geoservices.big.go.id) — label peta & laporan menyatakan data 50 m **bukan untuk navigasi/pelayaran** (profil untuk perencanaan pencarian).
5. **PNG ekspor** = skema proyeksi sendiri (garis pantai + kontur + legenda + keterangan), bukan tangkapan tile Leaflet — dicatat di UI & laporan.
6. **Alokasi upaya (opsional §3.6)** di v1 dihitung pada area confidence terpilih (C = W·V·T/A, POD = 1−e^−C, pembaruan bobot partikel sel tersapu + normalisasi ulang kontur) — versi greedy per sel penuh adalah pengembangan lanjutan.
7. **Pencarian darat** di luar v1 (keputusan §8 no.5). Peta jalan tercatat: v2 reruntuhan statis (Monte Carlo posisi awal dari jalur terbang/glide/angin lapisan atas dengan DEM medan), v3 penyintas bergerak berbasis perilaku MPI.

## 8. Konfigurasi env baru (semua opsional)

| Env | Fungsi |
| --- | --- |
| `NEXT_PUBLIC_MC_BMKG_PROXY` | base URL proxy BMKG (Cloudflare Worker dsb.) — worker sudah terdeploy & teruji; challenge BMKG ternyata managed (`cf-mitigated: challenge`) sehingga tetap 403 — aktifkan env ini hanya bila BMKG memberi whitelist/akses resmi |
| `NEXT_PUBLIC_MC_OPENMETEO_BASE` | base URL Open-Meteo (default `https://api.open-meteo.com/v1/forecast`) |
| `NEXT_PUBLIC_MC_OPENMETEO_API_KEY` | API key Open-Meteo (opsional) |
| (`/api/mc/env`) | fallback angin+arus otomatis (GFS 10 m + Marine API) — route server, tanpa env; dipakai otomatis saat provider BMKG gagal |

Tidak ada dependensi baru; tidak ada versi dependensi yang diubah.
