# PANDUAN PENGGUNAAN & PEMELIHARAAN — PROFIL IAMSAR (2026-11-21)

Panduan praktis untuk melanjutkan pengembangan profil IAMSAR setelah TAHAP 6
dan 7 ditutup (lihat docs/TAHAP7_REPORT.md). Untuk AusSAR: perilaku dibekukan
tests/baseline — jangan mengubahnya; panduan ini khusus IAMSAR.

## 1. Peta folder dan aturan pembagian

```
src/lib/sar/            → utilitas generik kedua profil (computeE, addVectors,
                          upsGeodesic, iamsarVolIIIExport, iamsarProvenance)
src/methods/iamsar/     → engine spesifik IAMSAR (13 modul; bebas layer UI)
src/methods/aussar/     → engine AusSAR (dibekukan)
src/components/sar/     → UI; TIDAK mencabangkan logika per profil di sini
tests/                  → uji bun (tests/methods/ untuk golden engine)
scripts/                → skrip verifikasi/transkripsi (mis. verify_sweepwidth_n.py)
docs/                   → PROGRESS.md (riwayat), IAMSAR_INVENTORY.md (inventaris),
                          TAHAP7_REPORT.md (penutupan), VERIFIKASI_IAMSAR_2022.md
```

Aturan mengikat (warisan AUDIT_TAHAP1.md §5b):
- Bagian generik TETAP di src/lib/sar/ — jangan menduplikasi ke methods/iamsar.
- Geodesi IAMSAR = WGS-84 (src/lib/sar/upsGeodesic.ts); jangan pakai geodesi
  bola AusSAR untuk datum IAMSAR.
- Nilai/tabel memakai penamaan manual asli (N-1, N-4, N-10, …) dan semua
  keluaran/ekspor wajib berlabel edisi "IAMSAR Manual 2022 (Vol I–III)".

## 2. Menjalankan uji dan build

```bash
bun run test:prov          # dasar provenance 6B (8 uji)
bun run test:integration   # matriks ENV-01…ENV-12 (16 uji)
bun run test:methods       # golden engine kedua profil (150 uji)
bun run test:registry      # kontrak registry (15 uji) — UPDATE bila registry berubah
bun run test:baseline      # AusSAR dibekukan (7 uji) — HARUS tetap hijau
bun run test:case          # kasus operasional (122 uji)
bun run test:voliii        # ekspor Vol III (10 uji)
bun run test:scan / test:eval / test:graticule / test:mef / test:landmap / test:dtg / test:generator
bunx tsc --noEmit          # 29 temuan pra-eksisting (baseline; tidak bertambah)
bun run build              # Next.js produksi — wajib exit 0
```

Gerbang minimum sebelum commit: baseline + methods + registry + build.

## 3. Badge provenance (komponen 6B)

Semantik status (konsisten dengan anotasi di engine):
- **VERIFIED** (emerald): transkripsi langsung teks tercetak IAMSAR 2022.
- **APPROX** (amber): hasil baca graf / analisis piksel — label yang sama
  dipakai manual (mis. kurva fs N-5/N-6/N-7, POD ideal N-10, N-14).
- **DERIVED** (sky): hasil engine dari input terverifikasi (bukan transkripsi).

Pemakaian di panel worksheet IAMSAR:

```tsx
import { ProvenanceBadge, StaleBadge, IamsarEditionLine } from '@/components/sar/ProvenanceBadges';

<ProvenanceBadge profileId={profile.id} status="VERIFIED" source="Tabel N-4" />
<ProvenanceBadge profileId={profile.id} status="APPROX" source="Figure N-10" />
<StaleBadge profileId={profile.id} state={stale ? 'stale' : snapshot ? 'snapshot' : 'fresh'} />
<IamsarEditionLine source="Vol I–III" />
```

- Gerbang profil otomatis: `profileId="aussar"` → komponen tidak merender
  apa pun (AusSAR dibekukan). Tanpa profileId → merender (untuk konteks
  yang sudah pasti IAMSAR, mis. ProfileSkeletonPage).
- Meta murni (warna/tooltip) di src/lib/sar/iamsarProvenance.ts — diuji
  bun run test:prov; ubah warna/teks di sana, bukan di komponen.

## 4. Aturan STALE / snapshot (hulu→hilir)

- Input hulu berubah → semua hasil hilir yang sudah dibuat ditandai
  **STALE — hitung ulang** (badge merah). Jangan mutasi nilai lama.
- Hasil yang disahkan operator = **snapshot** (badge emerald) — dibekukan,
  tidak ikut dihitung ulang otomatis.
- Status `fresh` → tanpa badge (worksheet bersih).
- Logika penandaan hulu→hilir sudah ada di src/lib/sar/workspaceContext.ts
  (status STALE/NEEDS_REVIEW); StaleBadge adalah tampilannya di level panel.

## 5. Menambah tabel/figure/engine baru (pola kerja)

1. Transkripsi ke modul baru di src/methods/iamsar/ dengan anotasi
   VERIFIED/APPROX per nilai + referensi halaman (pola: sweepWidthN.ts,
   podEffort.ts). Nilai di luar rentang/sel "—" → null, JANGAN dikarang.
2. Tulis uji golden terpisah di tests/methods/ (pola: iamsarSweepWidth.test.ts)
   — sertakan anchor dari manual (contoh resmi §4.6.7, App. Q bila ada).
3. Daftarkan fungsi ke registry di src/methods/iamsar/index.ts dan **naikkan
   kontrak** `expect(calcKeys).toHaveLength(N)` di
   tests/methods/profileContract.test.ts (kini 58).
4. Keluaran baru membawa label edisi (`iamsarProvenanceLine` untuk teks,
   `IAMSAR_EDITION_LABEL` untuk string).
5. Jika menambah gerbang anti-salah-pakai: perluas applicability.ts + satu
   skenario ENV di tests/iamsarIntegration.test.ts.
6. Catat di docs/PROGRESS.md (satu sub-bagian per sub-tahap) dan perbarui
   status di docs/IAMSAR_INVENTORY.md.

## 6. Wiring UI worksheet (sisa kerja utama)

- Panel terpasang: W1 (ws1 Datum, App. K-13), W2 (ws2 Sweep Width &
  Upaya, Tabel N-4/N-7 + App. L), W3 (search-pattern Pola & Plotting,
  §5.5/§5.6 + scene SVG — konsumen UI pertama buildIamsarPlotScene), dan
  W4 (briefing-debrief Form Vol III — SITREP/briefing/action plan +
  checklist App. F + cetak A4 idiom 6I), dan W5 (all-worksheets Ringkasan
  Rantai & Gate — applicability per-kasus + rantai lintas-panel read-only)
  — `IamsarTabPanel.tsx` memetakan tab →
  panel (PANELS map); tab tanpa panel tetap menampilkan
  ProfileSkeletonPage. **Sub-wiring W1–W5 selesai penuh.** Rantai
  antar-panel: WS 2 membaca snapshot WS 1
  (E, DD) read-only saat mount.
- Menambah panel baru (W2+): tulis komponen + helper murni
  (src/lib/sar/iamsarWs*.ts, teruji) → daftarkan di PANELS → uji golden
  via builder (pola tests/methods/iamsarWs1.test.ts).
- Pasang engine ke panel dengan struktur state pemisahan §5b (state IAMSAR
  mandiri, localStorage `sar.iamsar.*`; tidak boleh membaca/mengubah
  state AusSAR). Badge provenance + StaleBadge wajib pada setiap panel
  (pola IamsarDatumWorksheet).
- Setiap panel minimal memuat: badge provenance per kelompok input (§3),
  StaleBadge pada keluaran (§4), dan label edisi pada area hasil.
- Worksheet applicability: mulai dari `assessMarineWorksheetApplicability`
  (yes/conditional/no + alasan) — jangan tampilkan worksheet marine untuk
  target darat/pesawat di udara (matriks ENV-05/ENV-06 adalah contoh ujinya).

## 7. Referensi aktif (R2) — AKTIF (selesai 2026-11-21)

1. ✅ 3 PDF edisi 2022 diunggah pengguna ke R2 `SAR-Calc/` (nama aktual
   `iamsar 2022 vol N.pdf`; salinan lokal `docs/iamsar/`, gitignored).
2. ✅ Env `NEXT_PUBLIC_R2_IAMSAR_BASE` di Vercel (Production + Preview +
   Development) = `https://pub-d8c83cfa4b484c65bc116392ce0fc1a0.r2.dev/SAR-Calc`.
3. ✅ DOCS_TEMPLATE → docs aktif (`iamsarReferenceDocs()` — [] bila env
   kosong); dialog `IamsarManualDialog.tsx` + tombol "Manual IAMSAR"
   di header saat profil iamsar aktif.
- Pencarian = find bawaan viewer PDF (full-text ditunda — keputusan TAHAP 5).
- Mengganti/mentransfer bucket: cukup ubah env di Vercel + redeploy; untuk
  lokal, `npx vercel env pull .env.local` lalu jalankan dev server.

## 8. Jebakan yang sudah ditemukan (jangan diulang)

- `lookupIamsarLeewaySpeedKts` mengembalikan null di luar rentang angin
  terukur — ini desain (tanpa ekstrapolasi); tangani null di UI.
- Sisi divergensi leeway ('port'/'starboard') wajib disuplai eksplisit.
- `lookupWuN9` butuh band visibilitas sebagai argumen ke-3.
- POS = POC × POD (§4.6.15a), bukan POC + POD(1−POC).
- Vincenty (upsInverse) melempar error untuk pasangan titik bermasalah —
  tangkap dan laporkan sebagai error input, jangan biarkan NaN masuk.
- Pembulatan worksheet kertas (mis. W 4.59→4.6, E 31.6659→31.66) dilakukan
  manual antar-langkah; engine memakai presisi penuh — beda kecil vs kertas
  adalah perilaku yang disengaja.
- tsc: 29 temuan pra-eksisting — jangan menambah yang baru.
