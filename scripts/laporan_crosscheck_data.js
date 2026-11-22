/**
 * Data laporan crosscheck: Panduan Coding Agent SAR IAMSAR 2022 (PDF 100 hlm)
 * vs implementasi repo SAR-Calculation (commit cdd49fd, 2026-11-21).
 * Status: SESUAI / SEBAGIAN / TIDAK ADA — setiap baris disertai bukti di repo.
 */

const tableA = {
  title: "Tabel 2. Crosscheck panduan utama, Bagian 1-8 (sumber, App. K/L/M/N, plotting)",
  intro: "Delapan bagian pertama panduan mengatur sumber otoritas, konvensi data, dan alur Appendix K sampai Appendix N. Dua puluh lima butir diperiksa terhadap engine dan dokumentasi repo.",
  rows: [
    ["1.1-1.2 Sumber primer dan hierarki (IAMSAR 2022 otoritas, workbook sekunder)", "SESUAI", "docs/VERIFIKASI_IAMSAR_2022.md; profil iamsar terpisah di src/methods/iamsar/"],
    ["1.3 Label VERIFIED / APPROX / DERIVED", "SESUAI", "src/lib/sar/iamsarProvenance.ts (3 status + badge UI); 18 VERIFIED + 18 APPROX terdokumentasi di engine"],
    ["2. Crosswalk 26 sheet workbook ke IAMSAR", "SEBAGIAN", "Struktur worksheet workbook diadopsi (volIIIFormsN: worksheet lines Total Available Effort, Effort Allocation, Search Action Plan); artefak crosswalk 1:1 per sheet tidak dibuat"],
    ["3. Konvensi satuan (NM/kts/derajat) dan arsitektur tiga lapis", "SESUAI", "src/lib/sar (generik) vs src/methods/iamsar (spesifik manual); tidak ada logika hitung di komponen UI"],
    ["4.1/4.3 ASW berbobot (weighted) dan Wind Current (WC)", "SEBAGIAN", "ASW weighted vector ada (sarCalculations + uji); sheet WC eksplisit (graf angin-lintang ke arus) tidak ditemukan; WC masuk sebagai komponen TWC"],
    ["4.2 Average Tidal Water Current (helper workbook)", "SEBAGIAN", "Tidak ada sheet helper eksplisit; arus tidal diperlakukan sebagai komponen TWC generik di datum.ts"],
    ["4.4 Leeway dua sisi (kiri/kanan) dari downwind", "SESUAI", "leewayN.ts: 35 entri legenda N-2/N-3, sudut divergensi, sisi operator wajib eksplisit; uji 21"],
    ["4.5 Total Water Current (TC/SC/WC/OWC) vektor", "SESUAI", "datum.ts: komponen arus + probable error per komponen (F.4); uji ENV twc"],
    ["4.6 Datum worksheet marine (WGS-84)", "SESUAI", "datum.ts G: datum kiri/kanan Vincenty, DD, SR; golden App. Q"],
    ["4.7 Total Probable Error (X, De, Y, E)", "SESUAI", "datum.ts worksheet A/B/C: E = akar(X^2 + De^2 + Y^2), varian land dan marine"],
    ["4.8 Table N-1 / N-2 / N-3 (error posisi)", "SESUAI", "lookupFixErrorN1/N2, lookupDrErrorRateN3 (tablesN.ts)"],
    ["5.1 Zta: T = 0.85 x min(on-scene, daylight); Z = V x T x W", "SESUAI", "podEffort.ts: computeSearchEnduranceH, computeSearchEffortNm2, computeTotalAvailableEffortNm2"],
    ["5.2 Lookup sweep width N-4 sampai N-12", "SESUAI", "sweepWidthN.ts (N-4/N-5/N-6/N-9, fw N-7, fv N-8, ft N-10; 314 pasangan diverifikasi silang km-NM); posGraphsN.ts (N-11/N-12)"],
    ["5.3 Widely Diverging Datums (ambang SR > 4)", "SESUAI", "datumKind leeway-divergence pada alokasi; uji ENV-07 (div 50 derajat, SR > 4)"],
    ["5.4 Effort Allocation point / leeway-divergence / line", "SESUAI", "podEffort.ts: rantai optimal fZ -> Zr -> Zrc -> fs -> Ro/Ao/Co/So; golden App. Q-9 s.d. Q-12"],
    ["5.5 Plot adjusted area + pembagian sub-area per Ai", "SEBAGIAN", "Ro/Ao/Co/So + PlotScene ada; pembagian sub-area per upaya fasilitas (Ai) dan corner points P1-P4 belum"],
    ["5.6 Generalized distribution tiga trial (L-18 s.d. L-20)", "TIDAK ADA", "Tidak ditemukan di engine (pencarian trial/generalized kosong di src/methods/iamsar)"],
    ["5.7 Search Action Plan (L-23 s.d. L-27)", "SESUAI", "volIIIFormsN.ts: buildSearchActionPlanMessage 7 bagian + worksheet lines; panel W4 + cetak A4"],
    ["5.8 Search Evaluation tab mandiri (L-28 s.d. L-30)", "SEBAGIAN", "Rumus inti ada (C = W/S, POD Figure N-10, MPOC x POCold via updatePocAfterUnsuccessfulSearch, POS); tab mandiri dengan actual track/debrief belum"],
    ["6.1-6.3 Appendix M peta probabilitas (point/line/area grid)", "TIDAK ADA", "Tidak ada grid POC per cell, Table M-1/M-2, atau Figures M-3 s.d. M-13 di repo"],
    ["6.4 Pembaruan peta setelah pencarian", "SEBAGIAN", "updatePocAfterUnsuccessfulSearch skalar (POCnew = (1-POD) x POCold) ada; pembaruan per cell/bagian cell belum"],
    ["7. Katalog Tabel dan Graf N lengkap", "SESUAI", "N-1 s.d. N-14 tercakup; status per nilai VERIFIED/APPROX terdokumentasi di IAMSAR_INVENTORY"],
    ["8.1-8.7 Plotting peta, chart, UPS", "SESUAI", "buildIamsarPlotScene (SVG north-up) + upsGeodesic (Vincenty) + uji graticule"],
    ["8.8 Pola pencarian dan orientasi", "SESUAI", "patternsN.ts: 8 pola S5.5 (PS/SS/VS/TSR/TSN/SC/SB/CSC) + elektronik S5.6.3"],
    ["8.9 Sub-area reference dan format koordinat DD derajat MM.mm", "SEBAGIAN", "Koordinat lat/lng desimal di scene; format pertukaran DD derajat MM.mm belum diverifikasi/diimplementasi"],
  ],
  outro: "Enam belas dari dua puluh lima butir sesuai penuh. Kesenjangan terbesar ada pada generalized distribution (5.6) dan Appendix M (6.1-6.3) yang memang saling terkait: keduanya membutuhkan peta probabilitas ber-grid yang belum dibangun.",
};

const tableB = {
  title: "Tabel 3. Crosscheck panduan utama, Bagian 9-12 dan urutan implementasi",
  intro: "Bagian 9-12 panduan adalah spesifikasi teknis untuk coding agent: provenance, batas API, pseudocode, guardrail UI, rencana uji, dan kriteria penerimaan. Tiga belas butir diperiksa.",
  rows: [
    ["9.1 Sumber nilai per field dicatat (station, uncertainty, DTG, override)", "SEBAGIAN", "Badge status + string sumber per nilai ada; metadata terstruktur per field (station, uncertainty, method) belum"],
    ["9.2 API / batas fungsi satu tanggung jawab", "SESUAI", "Engine terpecah per tanggung jawab (datum.ts, podEffort.ts, sweepWidthN.ts, patternsN.ts); nama kontrak setara"],
    ["9.3 Pseudocode vektor dan drift datum", "SESUAI", "addVectors, computeE, upsGeodesic (Vincenty forward/inverse) di src/lib/sar"],
    ["9.4 Pseudocode total probable error", "SESUAI", "Persamaan sama: E = akar(X^2 + De^2 + Y^2) di datum.ts"],
    ["9.5 Pseudocode POC / POS update", "SEBAGIAN", "Rumus skalar sama (POS = POC x POD; POCnew = (1-POD) x POCold); pembagian partial cell belum"],
    ["9.6 Guardrail UI (10 aturan validasi)", "SEBAGIAN", "Ada: penolakan input negatif (throw), null di luar rentang tanpa ekstrapolasi, pemisahan So optimal vs S assignable; belum: blokir jalur WDD saat DD <= 4E, validasi ZaL+ZaR = Zta, cek grid 100 persen, warning otorisasi out-of-range"],
    ["10.1 Unit tests minimum (13 kasus)", "SEBAGIAN", "Mayoritas kasus tercakup (vektor berlawanan, weighted ASW, drift, E, T effort, W, Z, SR); kasus Za mismatch, POC grid, partial cell belum"],
    ["10.2 Regression test per worksheet dengan rujukan halaman", "SESUAI", "Suite methods 205 uji dengan golden App. Q + uji integrasi 12 skenario; rujukan halaman tercetak di VERIFIKASI_IAMSAR_2022.md"],
    ["10.3 Acceptance checklist operasional", "SEBAGIAN", "Snapshot disahkan, provenance, action plan, SMC mengatur S dengan alasan: ada; planned vs actual terpisah dan peta POC cells: belum"],
    ["Penutup tahap 1-4 (provenance, datum, error, effort)", "SESUAI", "TAHAP 6A-6E tuntas dan teruji"],
    ["Penutup tahap 5 (map/geometry: POC grids, P1-P4)", "TIDAK ADA", "POC grid belum dibangun"],
    ["Penutup tahap 6-7 (action plan, search evaluation)", "SEBAGIAN", "Action plan ada; evaluation dengan actual coverage belum"],
    ["Penutup tahap 8 (safety/audit: warnings, approvals, replay)", "SEBAGIAN", "Snapshot + stale propagation ada; version history dan replay penuh belum"],
  ],
  outro: "Spesifikasi teknis inti (arsitektur fungsi, pseudocode, regression per worksheet) sudah dipenuhi; yang tertinggal terkonsentrasi pada guardrail eksplisit dan audit trail versi.",
};

const tableC = {
  title: "Tabel 4. Crosscheck tambahan: Worksheet Dependency & Data Lineage",
  intro: "Tambahan spesifikasi teknis mengatur ketergantungan antar-worksheet, aturan recalculation, immutable runs, provenance, dan acceptance test. Tujuh butir diperiksa.",
  rows: [
    ["Tiga lapisan sumber (ketentuan IAMSAR / fakta workbook / rancangan app) dipisah", "SESUAI", "Label VERIFIED/APPROX/DERIVED + edisi tercetak; workbook tidak pernah menjadi otoritas"],
    ["Dependensi antar-worksheet (hulu ke hilir)", "SESUAI", "Rantai snapshot WS 1 -> WS 2 -> Pola -> Ringkasan Rantai (W2/W3/W5)"],
    ["Recalculation: perubahan hulu menandai hilir stale, tanpa mutasi nilai", "SESUAI", "6B: StaleState fresh/stale/snapshot + snapshot disahkan; state panel terpisah (pemisahan S5b)"],
    ["Immutable versioned run (runId, methodId, algorithmVersion)", "SEBAGIAN", "Snapshot dengan inputsKey + timestamp ada; ID versi metode/engine belum"],
    ["Provenance metadata (inputRefs, methodId)", "SEBAGIAN", "String sumber + status per nilai; inputRefs terstruktur belum"],
    ["Master Dependency Matrix 26 sheet", "SEBAGIAN", "Rantai inti terimplementasi dan diuji; matriks penuh 26 sheet tidak dibuat sebagai artefak"],
    ["Acceptance test dan kontrol hasil", "SESUAI", "528 uji 0 fail (14 suite), tsc 0 temuan, build exit 0 pada commit cdd49fd"],
  ],
  outro: "Model event-sourcing versi panduan (immutable run dengan ID versi) belum diadopsi penuh; mekanisme snapshot-stale yang ada sudah memenuhi prinsip intinya (tidak mutasi, wajib hitung ulang).",
};

const tableD = {
  title: "Tabel 5. Crosscheck addendum: Search Pattern Geometry & Parameter Source Matrix",
  intro: "Addendum pola memperinci konstruksi geometri tiap pola (CSP, leg, turn point, spacing) dan sumber parameter. Enam butir diperiksa.",
  rows: [
    ["Prinsip dan matriks pemilihan pola", "SESUAI", "patternsN.ts: IamsarPatternInfo dengan aturan pakai + kecocokan per pola (usage)"],
    ["Konstruksi SS: CSP = datum, dua kaki pertama = S, pasangan berikut +S", "SESUAI", "Header patternsN.ts menyatakan aturan persis ini"],
    ["Konstruksi PS: CSP setengah S di dalam sudut, legs sejajar sisi panjang", "SESUAI", "Header patternsN.ts menyatakan aturan persis ini"],
    ["Konstruksi TSR/TSN + creeping line + CSC terkoordinasi", "SESUAI", "buildTrackLineReturn dan 8 pola 6G; uji patternsN 7+ uji"],
    ["Corner points P1-P4 + parameter source matrix per pola", "TIDAK ADA", "Waypoints/CSP/exit point diekspor; P1-P4 eksplisit dan sumber per parameter belum"],
    ["Ekspor CSP/waypoints ke chart/UPS sebagai berkas", "SEBAGIAN", "Scene SVG + cetak A4 (idiom 6I); ekspor berkas PNG/PDF belum (capabilityRegistry: status partial)"],
  ],
  outro: "Geometri pola mengikuti aturan konstruksi panduan; yang belum adalah metodologi corner points P1-P4 dan matriks sumber parameter eksplisit.",
};

const tableE = {
  title: "Tabel 6. Crosscheck addendum: Environment & Asset Worksheet Matrix (matriks dan alur)",
  intro: "Addendum revisi (8 halaman) adalah bagian yang paling baru di panduan. Delapan butir struktural diperiksa; pemetaan ENV-01 s.d. ENV-12 dan kontrak data diperiksa terpisah pada Tabel 7 dan Tabel 8.",
  rows: [
    ["Tiga sumbu keputusan terpisah: gerak objek vs platform fasilitas vs sensor", "SESUAI", "EnvScenario memisahkan targetEnvironment, platform, dan sensor (applicability.ts)"],
    ["Lima larangan anti-salah-pakai (marine pada airborne; satu W semua platform; N-8 untuk kapal; split tanpa cek SR; POD graf untuk sensor non-visual)", "SESUAI", "Gate applicability (yes/conditional/no + alasan) + 12 skenario ENV repo (16 uji); fv default 1.0 untuk kapal/darat di podEffort"],
    ["Master worksheet applicability matrix (WAJIB/KONDISIONAL/TIDAK DIPAKAI per lingkungan)", "SEBAGIAN", "Gate mencakup 3 aspek inti (datum marine, sweep width visual, POD N-10) dengan alasan; matriks penuh 14 worksheet x 3 lingkungan objek belum"],
    ["Search facility x environment: N-4 vessel, N-5 heli, N-6 fw, N-9+N-10 land aerial", "SESUAI", "sweepWidthN.ts (lookupWuN9 = visual land search) + lookupFtN10 (vegetasi/terrain); pilihan tabel per platform di WS 2"],
    ["Ground team, shoreline, inland water (kelas fasilitas tambahan)", "TIDAK ADA", "Kelas fasilitas dan prosedur tim darat/pesisir/perairan pedalaman belum ada di engine maupun UI"],
    ["Matriks pola: environment x platform x use case", "SEBAGIAN", "Teks usage per pola menyebut kecocokan kapal/helikopter/darat; bukan matriks dinamis per kasus"],
    ["Skenario dua fase ditching: ADW sampai water entry, lalu rantai marine drift raft terpisah", "SESUAI", "Uji ENV-06 repo: parasut descent -> splash (posisi awal) -> drift laut"],
    ["Decision workflow: wizard 5 langkah (classify -> datum -> facility+sweep -> pattern -> evaluation)", "TIDAK ADA", "Panel Ringkasan Rantai W5 bersifat gate read-only; belum ada wizard terpandu"],
  ],
  outro: "Prinsip inti addendum (pemisahan sumbu dan larangan anti-salah-pakai) sudah ditegakkan mesin dan uji; yang belum adalah kelas fasilitas non-marine dan wizard keputusan.",
};

const tableF = {
  title: "Tabel 7. Pemetaan ENV-01 s.d. ENV-12 panduan terhadap uji integrasi repo",
  intro: "Nomor ENV-01 s.d. ENV-12 di repo (tests/iamsarIntegration.test.ts, tahap 6J) tidak satu-satu sama dengan nomor di addendum panduan; tema overlap tetap dapat dipetakan. Pemetaan per butir berikut.",
  rows: [
    ["ENV-01", "Pesawat mencari raft hanyut: rantai marine untuk raft, tabel sweep per platform", "SESUAI", "Repo ENV-01: liferaft 6 orang, pesawat visual, datum leeway divergence"],
    ["ENV-02", "Ditching di laut: ADW sampai touchdown, lalu rantai raft terpisah dengan ID objek", "SEBAGIAN", "Repo ENV-06: ADW -> splash -> drift laut; ID objek dan timeline terpisah belum"],
    ["ENV-03", "Pesawat visual di darat: N-9 + N-10, fv = 1.0, tanpa N-8", "SEBAGIAN", "lookupWuN9 + lookupFtN10 ada; skenario integrasi land aerial happy-path belum diuji"],
    ["ENV-04", "Ground team hutan: line-abreast/contour, panduan 5-8 m, jangan pakai N-9 aerial", "TIDAK ADA", "Kelas ground team belum ada"],
    ["ENV-05", "Vessel di laut: N-4, fw N-7, fv = 1.0, tanpa N-8", "SESUAI", "Repo ENV-02: KM 24 m, SRU kapal, N-4"],
    ["ENV-06", "Helikopter di laut: N-5 + N-7 + N-8", "SESUAI", "Repo ENV-03: orang di air (PIW), heli visual, footnote PIW x4 tersedia"],
    ["ENV-07", "Fixed-wing di laut: N-6 + N-7 + N-8", "SESUAI", "Repo ENV-01/ENV-04: fixed-wing dengan altitud/vis N-6"],
    ["ENV-08", "FW/heli visual di darat: N-9 + N-10, fv = 1.0", "SEBAGIAN", "lookupWuN9 + lookupFtN10 ada; tidak ada uji rantai penuh di atas darat"],
    ["ENV-09", "Inland river: tanpa default arus lepas pantai/sweep N-4", "TIDAK ADA", "Policy perairan pedalaman belum ada"],
    ["ENV-10", "POD N-10 setelah pencarian IR malam: tolak otomatis", "SESUAI", "Repo ENV-09: malam IR -> visual conditional, POD N-10 ditolak"],
    ["ENV-11", "Target darat tanpa gerak: tanpa De/WC/TWC/LW marine", "SESUAI", "Repo ENV-05: pendaki hilang -> marine worksheet DITOLAK"],
    ["ENV-12", "Descent lalu touchdown darat: switch ke model land", "TIDAK ADA", "ADW -> splash laut ada; transisi ke target darat belum"],
  ],
  outro: "Dari dua belas skenario panduan: enam sesuai penuh, tiga sebagian, tiga belum ada. Ketiga yang belum (ground team, inland water, transisi ke darat) konsisten dengan gap kelas fasilitas non-marine.",
};

const tableG = {
  title: "Tabel 8. Kontrak data addendum (10 field) terhadap implementasi",
  intro: "Addendum menetapkan sepuluh field agar keputusan lingkungan dan aset tertelusur ke setiap output. Status per field berikut.",
  rows: [
    ["targetEnvironment", "SEBAGIAN", "Repo: sea/land/airborne; panduan: airborne/marine_surface/land/inland_water/littoral_transition (kosakata lebih kaya)"],
    ["movementPhase", "SEBAGIAN", "Repo: drifting/underway/parachute-descent/stationary-on-land/in-flight; panduan menambah distress/glide/water_drift/land_moving/unknown + timeline per objek"],
    ["searchFacilityPlatform", "SEBAGIAN", "Repo: fixed-wing/helicopter/vessel/none; panduan menambah small_boat/ground_team/other"],
    ["facilityOperatingEnvironment", "TIDAK ADA", "Sumbu over_water/over_land/shoreline/inland_water belum ada (menentukan lookup sweep width fasilitas)"],
    ["sensorType", "SEBAGIAN", "Repo: visual/radar/ir; panduan: visual_day/visual_night/radar/survival_beacon/DF/IR_FLIR/NVD/other"],
    ["worksheetApplicability", "SEBAGIAN", "Verdict gate 3 aspek + alasan ada; keputusan tersimpan per worksheet belum"],
    ["sweepWidthProvenance", "SEBAGIAN", "Status sumber + label edisi ada; row keys dan versi tabel per nilai belum"],
    ["podModelProvenance", "SEBAGIAN", "Aturan Figure N-10 hanya visual parallel + penolakan sensor lain (ENV-09) ada; metadata model belum"],
    ["manualDecision", "TIDAK ADA", "Override SMC/OSC/ACO dengan rationale + timestamp + approval state belum"],
    ["movementPhaseLink", "TIDAK ADA", "Rantai ADW -> drift ada di uji; field tautan antar-fase belum"],
  ],
  outro: "Tujuh field sebagian terpenuhi dan tiga belum ada. Kesenjangan utamanya adalah sumbu lingkungan operasi fasilitas dan pencatatan keputusan manual dengan jejak persetujuan.",
};

module.exports = { tableA, tableB, tableC, tableD, tableE, tableF, tableG };
