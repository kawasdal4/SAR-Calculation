# VERIFIKASI_IAMSAR_2022 — Verifikasi Rumus App terhadap IAMSAR Vol II & III (2022)

> Hasil verifikasi 2026-11-21 terhadap PDF resmi yang diunggah pengguna
> (`iamsar 2022 vol 2.pdf` — 436 hal.; `iamsar 2022 vol 3.pdf`). Salinan
> lokal repo: `docs/iamsar/IAMSAR_2022_Vol_II.pdf` & `…_Vol_III.pdf`
> (gitignored). Metode: ekstraksi teks (`pdftotext`) + pembacaan halaman
> yang dirujuk; setiap klaim diberi lokasi halaman/sumber. Tugas terkait:
> todo "Verifikasi rumus SAR di aplikasi terhadap IAMSAR 2022 Vol 2 & Vol 3"
> + penyelesaian AMBIGU #3 dari `AUDIT_TAHAP1.md`.

## 1. Identitas edisi (dipastikan)

- **Vol II** = *IAMSAR Manual Volume II — Mission Coordination, 2022 edition*
  (header halaman "IAMSAR MANUAL VOLUME II (2022 EDITION)" pada semua halaman
  yang diperiksa: K-31, K-32, Q-9, Q-10, N-9, 5-3).
- **Vol III** = *IAMSAR Manual Volume III — Mobile Facilities, 2022 edition*;
  Foreword menyatakan amandemen disetujui ICAO & MSC sesi ke-103 (Mei 2021)
  melalui **MSC.1/Circ.1640, berlaku 1 Juni 2022** — label edisi app
  `IAMSAR Manual Vol I-III (2022)` **benar**.
- Vol III: **23 seksi + Lampiran A–F** (bukan "4 seksi" seperti sempat
  tertulis di inventaris dari snippet web — sudah dikoreksi di
  `IAMSAR_INVENTORY.md` §2).

## 2. Rumus inti — hasil perbandingan

Skor akhir: **9 COCOK, 2 CATATAN (tanpa perubahan kode), 1 KOREKSI registry**.
Tidak ada rumus app yang diubah pada verifikasi ini (AusSAR dibekukan
baseline; penyesuaian IAMSAR masuk sub-tahap 6C/6D/6E).

| # | Rumus / konsep | IAMSAR Vol II 2022 (lokasi) | Kode app | Hasil |
| --- | --- | --- | --- | --- |
| 1 | Total probable error **E = √(X²+De²+Y²)** | App. K "Determining datum" p. K-31; contoh App. Q p. Q-9 (E² = 1002.7 NM² → E = 31.67 NM; √1002.7 = 31.67 ✓ dihitung ulang) | `geo.ts:155 computeE` — persis, berlabel "Appendix K-31" | ✅ COCOK |
| 2 | Effort factor **fZp = E²** (point/leeway-divergence), **fZl = E × L** (line) | Worksheet App. Q p. Q-9 ("fZp = E² or fZl = E × L", 1002.7 NM²) | `sarCalculations.ts computeEffortAllocation` (`fZ = E*E` / `E*(L??1)`) | ✅ COCOK |
| 3 | **Zr = Za / fZ**, **Zrc = Zr sebelumnya + Zr** | App. Q p. Q-9 (Zr = 5.18; Zrc = 5.18) | `Zr = Zta/fZ; Zrc = Zr + previousZr` | ✅ COCOK |
| 4 | **Ro = fs × E** | Teks §4.5 (Ro = E × fs); App. Q p. Q-10: fs = 1.1 → Ro = 34.83 NM (= 1.1 × 31.66 ✓ dihitung ulang) | `sarCalculations.ts:502 Ro = fs * input.E` | ✅ COCOK |
| 5 | **SR = DD/E** (datum garis/leeway divergence) | Teks & worksheet App. P ("SR = DD/E"); glossary Separation ratio | `sarCalculations.ts:512 SR = DD/E` (tipe leeway-divergence) | ✅ COCOK |
| 6 | **C = W/S** dan **S = W/C** | §4.6 "C = W/S"; teks S = W/C | W/S/C/POD worksheets (`C = W/S`; `C = S>0 ? W/S : 0`) | ✅ COCOK |
| 7 | **Z = V × T × W**; **Zta = ΣZf** | §4.6.8 + worksheet (App. Q) | struktur sama di effort allocation | ✅ COCOK |
| 8 | **T = A/(V × S)** dan **T = At/(V × N × S)** | Worksheet (baris "T = A/(V × S)") | `capabilityRegistry` WS2: "T = A/(TAS×S)" (TAS = V pesawat) | ✅ COCOK |
| 9 | Rantai koreksi **W = Wu × fw × fv × ff** | Instruksi worksheet App. P/Q baris 12 ("multiply … lines 8, 9, 10, and 11"); contoh §4.6.7(b) W = 6.2 × 0.9 = 5.6 NM | AusSAR: `W = Wu×Fw×Fs×Ff` — **struktur identik**; perbedaan hanya penamaan (Fs↔fv) & tabel sumber (I-7/I-8 vs N-7/N-8) | ✅ COCOK (struktur) |
| 10 | Nilai **fs dari GRAF** App. N (kondisi ideal/normal), bukan tabel tetap | App. Q p. Q-10: fs = 1.1 pada Zrc = 5.18 ("Ideal/Normal ✗") | `lookupFsPoint(5.18)` = **1.2** (kurva bin AusSAR `[5,8) → 1.2`) | ⚠️ CATATAN — selisih 1 kelas bin vs graf IAMSAR. Jangan diubah sekarang (kurva app berasal dari graf AusSAR & baseline beku). Digitisasi graf fs IAMSAR App. N → sub-tahap 6E. |
| 11 | Faktor **fw N-7 berlaku semua fasilitas**; **N-8 = koreksi kecepatan pesawat** (visibilitas rendah) | §5.3.3 + contoh §4.6.7 | AusSAR memakai I-7 (Fw) & I-8 (Fs) — pasangan setara ada | ✅ COCOK (konsep) |
| 12 | **Leeway**: graf **Figure N-2** (liferafts/survival craft/PIW) & **Figure N-3** (leeway rates berbagai kapal) | App. N | App memakai AusSAR Table I-1/I-2 + Figure I-1 | ⚠️ CATATAN — sumber leeway BERBEDA antar manual; profil IAMSAR wajib digitisasi N-2/N-3 (6C), jangan pakai tabel I-x untuk IAMSAR. |

## 3. Tabel Appendix N — judul terverifikasi (kunci untuk 6D/6E)

Dibaca langsung dari App. N Vol II 2022 (hal. N-2…N-12):

| Tabel | Judul persis (2022) | Status app |
| --- | --- | --- |
| N-1 | Navigation [errors] — judul penuh di halaman tabel | MISSING |
| N-2 | Fix errors by craft type | MISSING |
| N-3 | Dead reckoning error rates | MISSING |
| N-4 | Sweep widths for merchant vessels (km (NM)) | MISSING (matrix ad-hoc app tanpa provenance) |
| N-5 | Sweep widths for helicopters (km (NM)) | MISSING |
| N-6 | Sweep widths for fixed-wing aircraft (km (NM)) | MISSING |
| N-7 | Weather correction factors for all types of search facilities | MISSING |
| N-8 | Speed (velocity) correction factors for helicopter and fixed-wing aircraft | MISSING |
| N-9 | Sweep widths for visual land search (km (NM)) | MISSING |
| N-10 | **Correction factors — vegetation and high terrain** (bukan POD!) | MISSING — label lama "POD kurva" di `referenceTables.ts` **sudah dikoreksi** |
| N-11 | Recommended altitudes according to nature of search object and terrain | — |
| N-12 | Horizon range table | — |
| N-13 | Parachute descent data (hal. N-20) | ✅ VERIFIED (digitisasi ada; test tableN13.test.mjs) |
| N-14 | Parachute drift distance | ✅ VERIFIED |

Catatan POD: kurva POD IAMSAR = graf terpisah di App. N (Figure N-1…N-8,
judul figure per figure belum terpetakan). Graf fs ideal/normal juga di App. N.

## 4. Vol III (2022) — struktur & form (kunci untuk 6H)

- **23 seksi**: 1 Overview · 2 Distress alerts & messages · 3 Medical ·
  4 Vessel emergencies · 5 Aircraft emergencies · 6 Initial action by
  assisting vessels · 7 …by aircraft · 8 On-scene communications ·
  9 On-scene coordinator · 10 Multiple aircraft SAR · 11 Aircraft
  coordinator · 12 Searching · 13 Rescue action plan · 14 Rescue/assistance
  by vessels · 15 …by aircraft · 16 Vessel/helicopter ops · 17 Underwater
  search · 18 Rescue on land · 19 Intercepts · 20 Survivors · 21 Deceased ·
  22 Public relations · 23 Training.
- **Lampiran**: A — SOLAS Reg. V/33; B — **Search action message**;
  C — Factors affecting observer effectiveness; D — **Standard format SITREP**;
  E — **SAR briefing and debriefing form**; F — Multiple aircraft SAR
  operations / Action cards.
- **Pola pencarian** (§12 Searching): parallel track, sector search,
  expanding square — app sudah punya ketiganya (`searchPatterns.ts`: PS/SS/VS)
  ✅; pengecekan parameter IAMSAR (spacing/leg/orientasi) menyusul di 6G.
- Form prioritas 6H: **D (SITREP)** dan **E (briefing/debriefing)** —
  template form asli tersedia di PDF hal. D-1/E-1; jangan tiruan buatan.

## 5. Dampak & tindak lanjut

1. **AMBIGU #3 (audit) SELESAI**: fs berasal dari graf App. N per kondisi
   (bukan daftar tetap); rumus De/E di app = rumus IAMSAR K-31 (identik).
2. **N-10 dikoreksi** di `referenceTables.ts` (vegetasi/terrain, bukan POD).
3. Inventaris `IAMSAR_INVENTORY.md` diperbarui (§2 Vol III 23 seksi +
   lampiran A–F; §3 judul N-1…N-14; §4 AMBIGU selesai & form Vol III).
4. Tanpa perubahan kode hitung: perilaku AusSAR beku (baseline hijau),
   perbedaan fs & leeway dicatat sebagai pekerjaan 6E/6C.
5. Vol I **tidak diunggah** pengguna — tetap 📋 (dokumen organisasi/manajemen,
   prioritas paling akhir; tidak menghalangi 6C–6J).

## 6. Sumber halaman yang dibaca

- Vol II 2022: hal. K-31–K-32 (worksheet E + instruksinya), Q-9–Q-10
  (contoh masalah: E, Zta, effort allocation, fs, Ro), N-2–N-12 (judul
  tabel), §4.5–4.6 (teks rumus E/Z/C), §5.3.3 (tabel sweep width & koreksi),
  glossary (E, De, fs, fw, SR, W).
- Vol III 2022: hal. iii–iv (daftar isi 23 seksi + lampiran A–F), Foreword
  (edisi & MSC.1/Circ.1640), §9 (SITREP rujukan App. D), §12 (pola).
- Kode app: `src/lib/sar/geo.ts` (computeE), `sarCalculations.ts`
  (computeEffortAllocation: fZ/Zr/Zrc/fs/Ro/Ao/C/SR),
  `capabilityRegistry.ts` (W/S/C/POD, T = A/(TAS×S)), `searchPatterns.ts`
  (PS/SS/VS), `referenceTables.ts` (registry), `tableN13.mjs` (N-13/N-14).

## 7. Vol I (2022) — penerimaan & pemeriksaan (2026-11-21)

- **PDF diterima**: `iamsar 2022 vol 1.pdf` → salinan lokal
  `docs/iamsar/IAMSAR_Vol_I_2022.pdf` (praktik sama dengan Vol II/III:
  salinan lokal TIDAK di-commit ke git; unggahan R2 tetap ⬜ di
  IAMSAR_INVENTORY §8). Metadata: Adobe InDesign 17.1, dibuat 2022-02-17,
  dimodifikasi 2022-09-20, **164 halaman**.
- **Identitas edisi (dipastikan)**: halaman judul "IAMSAR MANUAL — 2022
  EDITION — International Aeronautical and Maritime Search and Rescue
  Manual — VOLUME I — ORGANIZATION AND MANAGEMENT" → set 3 volume edisi
  2022 kini lengkap di sisi pengguna.
- **Struktur**: Glossary + Appendix A–L (A sample legislation, B supply
  pictograms, C sources for SAR assistance, D information sources,
  E false alerts, F alerting/locating preference satellite, G mobile
  communication services, H national self-assessment, I SAR agreements,
  J sample national SAR committee agreement, K–L lanjutan) — volume
  organisasi/manajemen, TIDAK memuat materi perhitungan.
- **Pemetaan lintas volume (validasi label provenance)**: istilah kunci
  engine TIDAK ada di Vol I — "wind chill" 0, "coverage factor" 0;
  "sweep width" hanya 2 kemunculan (konteks umum/glossary), "leeway" 1,
  "SITREP" 2, "Search Action Plan" 1 (butir kuesioner pelatihan SMC, bukan
  format pesan). Konsisten dengan sitasi engine kita: graf/tabel hitung =
  Vol II App. N; form SITREP/briefing/action plan = Vol III (App. D/E/F,
  §9/§12). **Tidak ada koreksi label edisi yang diperlukan.**
- **Tindak lanjut**: Vol I relevan untuk tab Referensi (R2) dan konteks
  organisasi (peran SMC/OSC/RSC, pelatihan, perjanjian) — tidak menambah
  angka baru ke engine 6C–6J.
