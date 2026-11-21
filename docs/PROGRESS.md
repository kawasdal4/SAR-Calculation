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
| 1 | Audit kode & inventaris metode/generik + usulan struktur profil | ✅ selesai 2026-11-21 (docs/AUDIT_TAHAP1.md; menunggu persetujuan struktur) |
| 2 | Baseline pengujian AusSAR | ⬜ |
| 3 | Refactor ke dua profil (/methods/aussar + /methods/iamsar kosong) | ⬜ |
| 4 | Toggle & pemisahan state | ⬜ |
| 5 | Baca referensi R2, inventaris form asli, rencana tab/plotting, graf dependency | ⬜ |
| 6A–6J | Isi profil IAMSAR (sub-tahap, tanya per sub-tahap) | ⬜ |
| 7 | Penutupan & dokumentasi | ⬜ |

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

## Pertanyaan terbuka

- Tahap 1 (3 pertanyaan terlampir di akhir respons): persetujuan struktur
  `src/methods/` + antarmuka SarProfile; pola tab Referensi IAMSAR (tab baru
  meniru pola dialog AusSAR); penanganan UNCORRECTED_SWEEP_WIDTHS
  (provenance MISSING) pada refactor.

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
