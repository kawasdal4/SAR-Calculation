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
- **PDF Vol I–III BELUM tersedia** — tidak ada di `docs/iamsar/` (gitignored,
  kosong) dan belum diunggah ke R2. Konsekuensinya:
  - `iamsarProfile.reference.baseUrl` membaca env `NEXT_PUBLIC_R2_IAMSAR_BASE`
    (null = belum dikonfigurasi — tidak ada silent default).
  - `reference.docs` resmi tetap `[]`; metadata Vol I/II/III hanya
    **DOCS_TEMPLATE** (rencana nama file) di `src/methods/iamsar/reference.ts`.
  - Setiap butir inventaris di bawah diberi tanda: ✅ **terverifikasi** (sumber
    repo/web di §10), 📋 **perlu konfirmasi di PDF** (judul persis/halaman/isi).
- Item terbuka dari TAHAP 1 yang masuk daftar verifikasi: kesamaan fs 1.1/1.6/
  2.0/2.3/2.5 dan rumus De/E antar manual (AMBIGU → cek Vol II); netralisasi
  default Search Action Plan buatan app (frekuensi 123.1/3023 dst.).

## 2. Peta tiga volume (peran & audiens)

| Vol | Judul | Audiens per IMO | Isi inti relevan app |
| --- | --- | --- | --- |
| I | Organization and Management | Pengelola layanan SAR nasional/regional | Konsep sistem SAR global, pendirian & penyempurnaan layanan, kerja sama antarnegara 📋 |
| II | Mission Coordination | Perencana & koordinator misi (SMC) | Bab 4 *Search Planning and Evaluation Concepts* ✅, Lampiran N *Tables and Graphs* ✅ (tabel sweep width/POD/parasut), Lampiran O *Ship Reporting Systems* ✅ |
| III | Mobile Facilities | Unit SAR, pesawat, kapal (OSC/nakhoda) | 4 seksi — Overview · Rendering assistance · On-scene co-ordination · On-board procedures ✅, + lampiran form/checklist 📋 |

Per IMO: ketiga volume dipakai sendiri-sendiri atau bersamaan "sebagai sarana
memperoleh pandangan penuh atas sistem SAR". Prioritas app = **Vol II**
(perencanaan datum/search area/sweep width/effort — inti kalkulasi), lalu
**Vol III** (prosedur OSC & form lapangan), Vol I terakhir (dokumentasi &
glosarium).

## 3. Inventaris tabel & graf — Vol II Appendix N

Status digitisasi (mirror `src/lib/sar/referenceTables.ts` — status VERIFIED/
UNVERIFIED/MISSING adalah kebenaran repo):

| Tabel | Isi (menurut audit TAHAP 1 / digitisasi) | Status | Pemakaian rencana |
| --- | --- | --- | --- |
| N-13 | Parachute descent data (ROD sea level & 7.000 ft, glide ratio) | ✅ VERIFIED (`tableN13.mjs`, Vol II 2022 App. N hal. N-20) | ADW fisika parasut — **sudah dipakai app** |
| N-14 | Data pendamping N-13 (parasut) | ✅ VERIFIED (`tableN13.mjs`) | ADW fisika parasut — sudah dipakai app |
| N-4 … N-8 | Tabel uncorrected sweep width & faktor koreksi cuaca (kapal/pesawat/visual) — **judul persis & halaman perlu konfirmasi di PDF** | ❌ MISSING | Sub-tahap sweep width IAMSAR (6D) |
| N-10 | Tabel POD IAMSAR (visual parallel sweep — sensor lain wajib model/label estimasi, aturan Appendix L) | ❌ MISSING | Sub-tahap POD & effort (6E) |
| Graf/lain di App. N | Prosedur menghitung corrected sweep width dari tabel App. N ✅ (disebut Circ.1686); graf lain 📋 | 📋 | 6D/6E |

Aturan yang mengikat pengisian (dari §5b audit + catatan teknis PROGRESS):
penamaan asli N-x dipertahankan; provenance tiap tabel dicatat di registry
(pola `referenceTables.ts`); nilai UNVERIFIED/MISSING **tidak boleh** dipakai
hasil final; RSS hanya untuk kombinasi yang eksplisit ditetapkan IAMSAR.

## 4. Form, checklist & prosedur

- Vol II: lampiran memuat *forms, checklists, step-by-step procedures,
  worksheets, and tables and graphs* ✅ (deskripsi DOC 9731). Daftar kode form
  persis (mis. SITREP, SAR Action Plan, SAR Situation Diagram) 📋 — diisi
  saat PDF Vol II tersedia; **tidak dikarang**.
- Vol III: 7 lampiran berisi form/checklist lapangan 📋 (jumlah & judul saat
  PDF tersedia).
- **Kewajiban netralisasi** (temuan audit #4): default isi Search Action Plan
  app (frekuensi 123.1, 3023 kHz, dst.) buatan app — saat dipakai profil
  IAMSAR harus dinetralkan/diganti data operator, bukan default diam-diam
  (aturan "tidak ada silent default").
- **Kewajiban verifikasi** (temuan audit #3): fs 1.1/1.6/2.0/2.3/2.5 & rumus
  De/E identik kedua manual (AMBIGU) — konfirmasi di Vol II sebelum rumus
  generik dipakai lintas profil tanpa label sumber.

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
| Laut | WS 1 (Datum) | Datum IAMSAR: total probable error, D = 1.1 × (De+E) 📋 (rumus De/E — AMBIGU #3) | Vol II bab 4 |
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

1. Unggah 3 PDF (edisi 2022) ke bucket R2 public, mis. `SAR-Calc/IAMSAR/`:
   `IAMSAR_Vol_I_2022.pdf`, `IAMSAR_Vol_II_2022.pdf`, `IAMSAR_Vol_III_2022.pdf`
   (nama = DOCS_TEMPLATE; boleh berbeda — sesuaikan template).
2. Set env `NEXT_PUBLIC_R2_IAMSAR_BASE` (mis. `https://pub-….r2.dev/SAR-Calc/IAMSAR`)
   di `.env` + platform deployment → restart/build.
3. Verifikasi: hal. N-20 Vol II menampilkan Table N-13 (patokan digitisasi);
   catat judul persis & nomor halaman N-4…N-8, N-10 ke §3 dan
   `referenceTables.ts` (status MISSING → VERIFIED saat terdigitasi).
4. Promosikan DOCS_TEMPLATE → `reference.docs` (dengan uji kontrak diperbarui)
   + aktifkan tab Referensi IAMSAR (pola AusSarManualDialog).
5. Selesaikan verifikasi AMBIGU #3 (fs & De/E di Vol II) → catat hasil di §4
   dan PROGRESS.md.

## 9. Usulan urutan sub-tahap 6A–6J (disesuaikan dari usulan TAHAP 1)

- **6A** Inventory lock: PDF Vol II/III terinspeksi → isi §3–§4 (tanda 📋 habis),
  keputusan AMBIGU #3, netralisasi default.
- **6B** Dasar generik bersama: provenance label edisi pada keluaran/ekspor +
  badge stale UI (hanya IAMSAR).
- **6C** Datum IAMSAR (WS 1 versi IAMSAR, WGS-84) + uji.
- **6D** Sweep width IAMSAR: digitisasi N-4…N-8 + prosedur corrected sweep
  width + uji registry.
- **6E** POD/effort/alokasi (N-10 + pola & track spacing).
- **6F** ADW penyempurnaan (validasi B.1–B.13 penuh; N-13/N-14 sudah ada).
- **6G** Pola & rute + plotting PlotScene/UPS adapter.
- **6H** Form/checklist Vol III (briefing, SITREP, action plan netral).
- **6I** Ekspor IAMSAR (label edisi, snapshot hasil disahkan).
- **6J** Uji integrasi ENV-01…ENV-12 + penutupan dokumentasi.

Pengisian tetap **tanya per sub-tahap** (aturan PROGRESS) — urutan di atas
bukan komitmen sampai disetujui.

## 10. Sumber verifikasi TAHAP 5

- IMO — IAMSAR Manual (deskripsi 3 volume & audiens; adopsi 1999, amandemen
  tiga tahunan): https://www.imo.org/en/ourwork/safety/pages/iamsarmanual.aspx
  (dibuka 2026-11-21).
- MSC.1/Circ.1686 (27 Jan 2025) — Amandemen IAMSAR Vol III; menyebut prosedur
  corrected sweep width dari tabel Appendix N (snippet pencarian, PDF
  register-iri.com): https://www.register-iri.com/wp-content/uploads/MSC.1-Circ.1686.pdf
- Lloyd's Register 24/2025 — amandemen IAMSAR efektif 1 Jan 2026 (snippet
  pencarian): https://www.lr.org/en/knowledge/class-news/24-25
- Deskripsi Vol II (Bab 4; Lampiran N/O; lampiran berisi forms/checklists/
  worksheets) & Vol III (4 seksi, 7 lampiran): snippet pencarian web
  ("DOC 9731 IAMSAR Manual Volume 2, Mission Co-ordination"; overview
  structure) — halaman sumber lengkap 📋 dikutip ulang saat PDF/e-doc resmi
  tersedia.
- Repo: `docs/AUDIT_TAHAP1.md` (§1–§6), `src/lib/sar/referenceTables.ts`,
  `src/lib/sar/tableN13.mjs`, `src/methods/iamsar/reference.ts`,
  `docs/PROGRESS.md` (catatan teknis & keputusan).
