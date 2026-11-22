# LAPORAN PENUTUPAN TAHAP 7 — DUA PROFIL SAR (2026-11-21)

Dokumen penutup proyek perbaikan aplikasi SAR Calculation: aplikasi satu-repo
dua profil (AusSAR dibekukan sebagai baseline + IAMSAR 2022 diisi penuh pada
TAHAP 6). Laporan ini merangkum seluruh tahap, kapabilitas kedua profil,
disiplin provenance, dan hasil verifikasi akhir lintas-tahap. Detail teknis
per tahap tetap hidup di docs/PROGRESS.md (catatan per tahap) dan
docs/IAMSAR_INVENTORY.md (inventaris + status pengisian).

## 1. Ringkasan tahap 0–7

| Tahap | Nama | Hasil utama |
| --- | --- | --- |
| 0 | Persiapan | PROGRESS.md, verifikasi panduan, konfirmasi stack (Next.js + TypeScript + bun test; runner tambahan node:test) |
| 1 | Audit kode | docs/AUDIT_TAHAP1.md; struktur dua profil disetujui (keputusan 1a/2a/3a) |
| 2 | Baseline AusSAR | tests/baseline/ — 7 uji, 6 golden; perilaku AusSAR dibekukan |
| 3 | Refactor dua profil | src/methods/aussar/ + src/methods/iamsar/; satu implementasi bersama di src/lib/sar/; baseline hijau |
| 4 | Toggle & pemisahan state | toggle header + localStorage `sar.activeProfile`; halaman kerangka per tab IAMSAR; tanpa DB |
| 5 | Referensi & inventaris | env `NEXT_PUBLIC_R2_IAMSAR_BASE`; docs/IAMSAR_INVENTORY.md (tabel, form, AMBIGU, graf dependency) |
| 6A–6J | Pengisian profil IAMSAR | Engine penuh: datum marine WGS-84 (App. K), sweep width N-4…N-9, POD/effort/alokasi (App. L + N-10), leeway N-2/N-3 + ADW B.1–B.13 + kurva N-13/N-14, pola §5.5/§5.6 + graf POS N-11/N-12 + PlotScene, form Vol III (SITREP/briefing/debriefing/action plan/checklist), ekspor berlabel edisi, matriks ENV-01…ENV-12, dasar provenance & badge stale |
| 7 | Penutupan & dokumentasi | Dokumen ini + docs/PANDUAN_IAMSAR.md + verifikasi akhir 473 uji 0 fail (lihat §4) |

## 2. Kapabilitas kedua profil

### 2.1 Profil AusSAR (dibekukan, tetap tersedia penuh)

- Worksheet lengkap: AWA + MoBo, ADW, UPS Plotter, ASW + MoBo, WS 1 (Datum),
  WS 2 (Maritime), WS 3 (Land), WS 4 (Radius), WS 8 (Kapal), Intercept,
  Alokasi Aset, Hitung Dasar, Renops, Generator Soal, Briefing/De-briefing.
- Mesin: 12 modul di src/methods/aussar/ (aswTime, datumWs1, landTables,
  manualTables, tables, dataBank, interceptCalculations, dst.).
- Referensi: tab Manual SAR AUS (dialog rujukan tabel appendix) tetap aktif.
- Jaminan: tests/baseline/ mengunci 6 golden — perubahan apa pun yang
  menggeser perilaku AusSAR gagal uji.

### 2.2 Profil IAMSAR 2022 (diisi TAHAP 6 — UI worksheet menyusul)

- 13 modul engine di src/methods/iamsar/, registry profil **58 fungsi**
  (kontrak tests/methods/profileContract.test.ts).
- Cakupan hitung (semua berlabel edisi "IAMSAR Manual 2022 (Vol I–III)"):
  - **Datum**: worksheet marine App. K-13 (ASW/WC/TWC/LW → drift → datum
    kiri/kanan WGS-84 Vincenty, DD, SR) + worksheet E App. K-31 (N-1/N-2/N-3
    → X, De, Y → E) + cabang widely diverging (SR > 4).
  - **Sweep width**: N-4 (visual laut 9 objek × 5 vis), N-5/N-6 (23 objek ×
    3 altitud × 6 vis, footnote PIW ×4), N-7 (fw), N-8 (fs), N-9 (radar
    darat, sel "—" = null), rantai W = Wu × fw × fs.
  - **POD/effort/alokasi**: Tabel N-10, worksheet Zta App. L-2 (T = 85% ×
    min(on-scene, daylight)), coverage, alokasi App. L-9 (fz → Zr → Zrc → fs
    → Ro → Ao → Co → So), POS = POC × POD, POCnew = (1−POD)·POCold.
  - **Leeway & ADW**: Figure N-2/N-3 (35 entri legenda, sudut divergensi,
    tanpa ekstrapolasi di luar rentang terukur), kurva survival N-13/N-14,
    validasi penuh ADW B.1–B.13.
  - **Pola & plotting**: 8 pola §5.5 (PS/SS/VS/TSR/TSN/SC/SB/CSC) + elektronik
    §5.6.3, graf cumulative POS N-11/N-12, PlotScene/UPS layer berlabel edisi.
  - **Form Vol III**: SITREP App. D (short/full + 6 notes), briefing &
    debriefing App. E, search action plan §12, checklist App. F (17×4 peran),
    ekspor lembar cetak PDF + paket gabungan.
  - **Gerbang anti-salah-pakai**: matriks applicability (marine worksheet,
    tabel visual, graf POD N-10 → yes/conditional/no + alasan) dan matriks
    uji integrasi ENV-01…ENV-12 (targetEnvironment × platform × sensor ×
    movementPhase × tipe datum).

### 2.3 Disiplin provenance

- Sumber tercetak (transkripsi) → **VERIFIED**; pembacaan graf/analisis
  piksel → **APPROX** (sesuai label manual); hasil engine dari input
  terverifikasi → **DERIVED**. Hitungan di kode engine: 18 titik VERIFIED +
  18 titik APPROX terdokumentasi eksplisit di src/methods/iamsar/.
- Dasar UI generik (6B): `src/lib/sar/iamsarProvenance.ts` + `ProvenanceBadges.tsx`
  — badge hanya aktif pada profil IAMSAR; aturan hulu→hilir STALE +
  snapshot disahkan; panduan pemakaian di docs/PANDUAN_IAMSAR.md.
- Nilai di luar graf tidak dikarang: lookup mengembalikan null (contoh:
  leeway di luar rentang angin terukur, sel "—" N-9).

## 3. Keputusan desain yang mengikat (warisan tahap 3–6)

1. Satu implementasi bersama untuk bagian generik (src/lib/sar/); yang
   spesifik manual di methods/<profil>/. Tidak ada percabangan logika di
   level komponen.
2. Geodesi: IAMSAR memakai WGS-84 (Vincenty); profil AusSAR memakai geodesi
   bola — keduanya tidak boleh saling menggantikan.
3. Sisi divergensi leeway & pola tidak punya default diam-diam — operator
   (SMC) wajib memilih eksplisit.
4. Hasil disahkan = snapshot; perubahan input hulu menandai hilir STALE
   (wajib hitung ulang), bukan mutasi nilai.
5. Output/ekspor wajib membawa label edisi sumber.

## 4. Verifikasi akhir lintas-tahap (2026-11-21)

| Suite (bun run) | Uji | Hasil |
| --- | --- | --- |
| test:prov (6B provenance) | 8 | 0 fail |
| test:integration (ENV-01…ENV-12) | 16 | 0 fail |
| test:methods (golden engine kedua profil + state panel W1–W5) | 205 | 0 fail |
| test:scan (inventaris & referensi) | 26 | 0 fail |
| test:registry (kontrak registry) | 15 | 0 fail |
| test:case (kasus operasional) | 122 | 0 fail |
| test:eval (generator soal/evaluasi) | 12 | 0 fail |
| test:baseline (AusSAR dibekukan) | 7 | 0 fail |
| test:voliii (ekspor Vol III) | 10 | 0 fail |
| test:graticule, test:mef, test:landmap, test:dtg (node:test) | 5+5+22+18 = 50 | 0 fail |
| test:generator | 57 | 0 fail |
| **Total** | **528** | **0 fail** |

- `bunx tsc --noEmit`: **0 temuan** (baseline pra-eksisting 30 dibersihkan
  pasca-penutupan 2026-11-21 — type-only: cast di batas lib/typed-array
  generik, field opsional `PipelineStep.warnings`, pemetaan API script uji
  yang bergeser; runtime identik, kedua script diuji jalan).
- `bun run build`: sukses (exit 0, Next.js production).
- Uji kontrak registry (58 fungsi) dan baseline AusSAR menjamin tidak ada
  regresi lintas profil.

## 5. Sisa kerja (di luar tahap 0–7; tidak menghalangi penutupan)

1. ~~Wiring UI worksheet IAMSAR~~ — **selesai 2026-11-21**: W1 ✅ (WS 1
   Datum App. K-13), W2 ✅ (WS 2 Sweep Width & Upaya/alokasi App. L +
   rantai WS 1 → WS 2), W3 ✅ (Pola & Plotting §5.5/§5.6 + renderer scene
   SVG — konsumen UI pertama buildIamsarPlotScene), W4 ✅ (Form Vol III di
   UI: SITREP/briefing/action plan + checklist App. F + cetak A4), W5 ✅
   (Ringkasan Rantai & Gate applicability per-kasus + integrasi
   lintas-panel read-only). **5 tab aktif, sub-wiring W1–W5 tuntas.**
2. ~~Prasyarat R2 tab Referensi IAMSAR~~ — **selesai 2026-11-21** (pasca
   penutupan): 3 PDF diunggah pengguna ke R2, env di-set via CLI Vercel
   (Production + Preview + Development), DOCS_TEMPLATE → docs aktif +
   `IamsarManualDialog` + tombol Manual per-profil; detail
   IAMSAR_INVENTORY §8 & PROGRESS (catatan pasca-penutupan).
3. Salinan PDF lokal (docs/iamsar/) — Vol I 2022 kini tersimpan di repo
   (dipulihkan saat pemulihan pasca-recycle W2); Vol II/III hanya di R2
   (repo tetap ringan). Hasil verifikasi 6A tetap tercatat di
   docs/VERIFIKASI_IAMSAR_2022.md dan IAMSAR_INVENTORY.md §3–§4.
4. ~~Baseline tsc 30 temuan pra-eksisting~~ — **dibersihkan 2026-11-21**
   (pasca-penutupan): 30 → 0 error, tanpa perubahan perilaku; detail di
   PROGRESS (catatan pasca-penutupan). **Sisa kerja: kosong.**

## 6. Status akhir

Seluruh tahap terjadwal (0, 1, 2, 3, 4, 5, 6A–6J, 7) **selesai**, ditambah
sisa kerja pasca-penutupan (wiring UI W1–W5, prasyarat R2, pembersihan
baseline tsc) — semuanya tuntas. Aplikasi dalam keadaan: **528 uji hijau,
tsc 0 temuan, build produksi sukses**, dua profil terpisah bersih (AusSAR
dibekukan + IAMSAR engine penuh dengan 5 tab worksheet aktif), dan
dokumentasi penutupan/panduan tersedia (dokumen ini + docs/PANDUAN_IAMSAR.md).
