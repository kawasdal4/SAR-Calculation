# PROMPT UNTUK CODING AGENT: Profil "Monte Carlo" pada Web App Search Area SAR

## 0. Peran dan tujuan

Kamu menambahkan **profil metode ketiga, "Monte Carlo"**, ke web app penghitungan search area SAR yang sudah berjalan. Dua profil yang sudah ada (**AusSAR** dan **IAMSAR**) tidak boleh berubah sedikit pun. Profil Monte Carlo berdiri sendiri: kode, state, UI, dan hitungannya terpisah. UI boleh berbeda dari dua profil lain dan disesuaikan dengan kebutuhan Monte Carlo.

Lingkup: pencarian **maritim** dan **pesawat udara/helikopter**.

Berkas yang menyertai prompt ini:
- `leeway_iamsar2022.json`: data leeway dan wind current hasil digitalisasi vektor PDF IAMSAR 2022 (lihat bagian 5).
- IAMSAR Manual 2022 Vol II dan Vol III (PDF). Gunakan sebagai referensi tabel dan contoh validasi.

Bahasa antarmuka: Bahasa Indonesia. Identifier kode dalam bahasa Inggris.

---

## 1. ATURAN MUTLAK (baca dulu, jangan dilanggar)

1. **Dilarang mengubah, memformat ulang, me-rename, atau memindahkan satu pun file milik profil AusSAR dan IAMSAR**, termasuk file bersama yang dipakai keduanya (util, konstanta, tipe, CSS global, komponen peta, state global), kecuali penambahan murni yang dijelaskan di aturan 3.
2. Semua kode baru ada di folder baru (contoh `src/profiles/montecarlo/`, sesuaikan dengan struktur repo). Jangan mengimpor kode dari modul AusSAR atau IAMSAR. Kalau butuh fungsi yang mirip, tulis ulang di folder Monte Carlo.
3. **Pintu masuk Monte Carlo adalah tombol khusus yang berdiri sendiri, BUKAN bagian dari toggle switch.** Toggle switch yang ada hanya memuat dua metode (AusSAR dan IAMSAR) dan tidak boleh diubah: jangan menambah opsi ketiga, jangan mengubah state, label, gaya, atau logikanya. Tombol baru ditempatkan di dekat toggle tetapi terpisah, berlabel jelas (contoh "Monte Carlo") dan bergaya berbeda supaya tidak terbaca sebagai pilihan toggle. Tombol membuka mode Monte Carlo (route atau layar penuh tersendiri), dan di dalamnya ada tombol "Kembali" yang mengembalikan pengguna ke tampilan awal AusSAR/IAMSAR persis seperti sebelum masuk. Tombol dan route adalah **penambahan minimal tanpa mengubah perilaku yang ada**. Langkah wajib sebelum menulis kode:
   - Telusuri repo, temukan cara profil didaftarkan.
   - Tulis laporan singkat: file mana yang harus disentuh dan baris apa yang ditambahkan.
   - Kalau integrasi mengharuskan mengedit logika profil yang ada (bukan sekadar menambah satu entri registrasi), **berhenti dan tanyakan ke pengguna**.
4. CSS Monte Carlo harus ter-scope (CSS module, prefix kelas `mc-`, atau Shadow DOM). Jangan menambah aturan global.
5. Dependensi baru hanya bila perlu dan dicatat. Jangan mengubah versi dependensi yang ada.
6. **Bukti tidak ada regresi** (wajib di akhir): tampilkan `git diff --stat` yang hanya memuat file baru ditambah satu atau dua baris registrasi yang sudah dilaporkan, dan jalankan seluruh tes yang ada dengan hasil sama seperti sebelum perubahan. Kalau repo belum punya tes, ambil snapshot hasil hitung AusSAR dan IAMSAR untuk 3 kasus contoh sebelum dan sesudah perubahan, dan buktikan hasilnya identik.
7. **Jangan menebak angka.** Setiap parameter harus punya sumber (IAMSAR halaman/tabel, BMKG, atau keputusan final di bagian 8). Keputusan di bagian 8 sudah final dan tidak perlu ditanyakan ulang. Bila menemukan parameter lain yang tidak jelas sumbernya, catat di laporan akhir sebagai asumsi dan tampilkan di UI sebagai "asumsi"; jangan menghentikan pekerjaan.

---

## 2. Sumber data

### 2.1 Referensi objek pencarian: IAMSAR Manual 2022
- Leeway tiap jenis objek: dari `leeway_iamsar2022.json` (Figure N-2 dan N-3, hasil digitalisasi, lihat bagian 5).
- Wind current: Figure N-1, `WC = 0,03576 × U` (knot, U dalam knot). Arah: sesuai aturan lintang, yaitu di utara 10°N 30° ke kanan dari arah searah angin, antara 10°N dan 10°S 0°, di selatan 10°S 30° ke kiri. Indonesia melintasi ekuator, jadi aturan lintang ini wajib diimplementasikan.
- Error default: baca ulang dari PDF Vol II (instruksi worksheet ASW, TWC, WC dan Table N-1 sampai N-3) dan kutip nomor halamannya di komentar kode. Ringkasan yang sudah diperiksa: error angin 5 kt (observasi) atau 8 kt (prakiraan); error arus pasut, arus laut, dan wind current masing-masing 0,3 kt secara default; total dihitung dengan akar jumlah kuadrat.
- Error posisi (fix error, DR error): Table N-1 sampai N-3.
- Sweep width, koreksi cuaca dan kecepatan: Table N-4 sampai N-8. POD: Figure N-10 dan contoh Appendix Q. Di contoh Appendix Q, coverage factor 0,70 memberi POD 50,2%, konsisten dengan `POD = 1 − e^(−C)`. Pakai rumus ini sebagai default dan beri catatan "diverifikasi terhadap Figure N-10".
- Drift pesawat (parasut, glide): Table N-13, N-14 dan Figure N-15 (Vol II).

### 2.2 Cuaca: BMKG (maksimal 3 hari ke depan)
API BMKG Maritim: `https://maritim.bmkg.go.id/pusmar/api23/arr_req` (baca dokumentasinya dulu).
- Alur: panggil `modelrun` untuk mendapat `baserun` terbaru, lalu minta data per `baserun` dan `dtime` (format `YYYYMMDDhhmm`). Respons berupa string JSON yang harus di-parse.
- Arus laut: model `inaflows`, parameter `cur` (komponen U/V), kedalaman 0 m untuk drift permukaan (kedalaman lain tersedia: 10, 25, 50, 100, 250 m).
- Angin permukaan: model `inawaves`, parameter `wind` (komponen U/V). **Verifikasi** tinggi referensi (diasumsikan 10 m) dan konvensi arah (dari atau menuju).
- **Hal yang harus diverifikasi saat uji coba:** rentang `dtime` yang valid (apakah benar sampai 72 jam), resolusi grid dan interval waktu, nilai tidak valid atau darat (nodata), dan perilaku arus InaFlows terhadap angin (lihat 3.4 dan keputusan 2 di bagian 8).
- **Angin lapisan atas (keputusan final, bagian 8 nomor 1):** API BMKG di atas tidak menyediakannya. Implementasikan `WindAloftProvider` dengan dua penyedia: (a) **Open-Meteo** sebagai default (model ECMWF IFS 0,25°, angin U/V pada level tekanan dan `geopotential_height` per level untuk konversi ke ketinggian, data masa lalu lewat `past_days` ≤ 92 hari, interval per jam), dan (b) **input manual** profil angin per ketinggian sebagai cadangan. Level tekanan yang diminta bergantung skenario: helikopter sampai 700 hPa; pesawat sayap tetap sampai 250 atau 200 hPa; selalu sertakan angin 10 m dan level di bawah ketinggian insiden, lalu hitung **average wind aloft** berbobot ketinggian sesuai worksheet IAMSAR (Appendix K). Wajib tampilkan atribusi "Weather data by Open-Meteo.com" (CC BY 4.0), taati batas penggunaan gratis non-komersial (≤ 10.000 panggilan per hari; gunakan cache), dan buat URL dasar serta kunci API opsional bisa dikonfigurasi lewat env. Peta angin lapisan atas BMKG (WRF/IFS/InaNWP pada 925/850/700/500/200 hPa) hanya sebagai tautan pembanding visual, bukan sumber hitungan.
- **CORS:** API kemungkinan tidak bisa dipanggil langsung dari browser. Sediakan lapisan proxy yang bisa dikonfigurasi lewat env (contoh Cloudflare Worker), dengan cache. Ambil hanya kotak area sekitar LKP plus margin, bukan seluruh Indonesia.
- Tampilkan di UI: waktu `baserun`, waktu pengambilan data, dan peringatan bila data lebih tua dari 6 jam atau masa simulasi melewati ujung prakiraan.
- **Jendela waktu data harus mengikuti jam distress dan datum time (wajib).** Data BMKG tidak diambil sembarang. Hitung jendela dari input pengguna:
  - `T_distress` = waktu kejadian atau distress (LKP). `T_datum` = datum time, yaitu waktu saat posisi datum dihitung atau pencarian dimulai. Kedua waktu diisi pengguna dengan pilihan zona WIB/WITA/WIT/UTC dan selalu dikonversi ke UTC secara internal; tampilkan keduanya di UI.
  - `T_end = T_datum + horizon terpilih` (24, 48, atau 72 jam; pilihan Hari 1/2/3 di 3.7, maksimum 72 jam).
  - Data yang dibutuhkan mencakup seluruh `[T_distress, T_end]`. Fase `T_distress → T_datum` adalah drift sampai datum; fase `T_datum → T_end` adalah prediksi pergerakan sebaran untuk perencanaan pencarian hari 1, 2, dan 3.
  - Pilih `dtime` sesuai interval data BMKG yang mencakup jendela itu. Untuk setiap `dtime`, ambil nilai dari `baserun` terbaru yang memuat `dtime` tersebut (lead time terpendek). Dengan begitu bagian lampau dan bagian prakiraan disambung dari beberapa `baserun`.
  - **Verifikasi saat uji coba:** apakah `baserun` lama masih bisa diminta, dan apakah `dtime` di masa lalu tersedia. Bila `T_distress` lebih awal dari data tertua yang tersedia, atau `T_end` melewati ujung prakiraan, tampilkan **bilah cakupan waktu** (timeline hijau untuk tercakup, merah untuk tidak tercakup), beri peringatan jelas, dan tawarkan input manual untuk bagian yang kosong. Jangan diam-diam mengisi dengan nilai terakhir.
  - Tampilkan di UI jendela yang diminta, jendela yang tercakup, `baserun` yang dipakai tiap bagian, dan umur data.
- Mode cadangan: input manual angin dan arus (kecepatan, arah, sumber), untuk kondisi tanpa internet.

---

## 3. Algoritma inti (Web Worker)

### 3.1 Parameter
- Jumlah partikel `N`: default 5.000, rentang 1.000 sampai 20.000.
- Langkah waktu `dt`: default 15 menit. Seed PRNG dapat diatur (mulberry32 atau sejenis) supaya hasil bisa direproduksi.
- Input utama: datum (lat/lon), **jam distress (`T_distress`)** dan **datum time (`T_datum`)** masing-masing dengan pilihan zona waktu (WIB/WITA/WIT/UTC) dan dikonversi ke UTC, jenis objek (dropdown dari JSON), error posisi awal, error waktu. Durasi simulasi tidak diisi bebas: otomatis dari `T_distress` sampai `T_end = T_datum + horizon terpilih` (24/48/72 jam, lihat 2.2 dan 3.7). Validasi: `T_distress ≤ T_datum`, dan beri peringatan bila selisihnya ganjil (negatif atau lebih dari 72 jam).
- Partikel dilepas pada `T_distress`, digerakkan sampai `T_datum`, lalu dilanjutkan sampai `T_end`. Simpan snapshot posisi partikel tiap 1 jam (untuk slider) dan hitung ringkasan POC di `T_datum`, `T_datum+24j`, `T_datum+48j`, `T_datum+72j`.

### 3.2 Inisialisasi tiap partikel
1. Posisi awal = datum + offset acak dari distribusi normal sirkular 2D. **Keputusan final (bagian 8 nomor 3):** IAMSAR mendefinisikan probable error posisi (X, E) sebagai radius lingkaran yang memuat posisi sebenarnya dengan peluang 50%, jadi `sigma_per_sumbu = X / 1,1774` (`1,1774 = sqrt(2 ln 2)`). Error laju drift (angin, arus, leeway) diperlakukan dengan konversi radial yang sama, konsisten dengan cara IAMSAR menggabungkannya dengan akar jumlah kuadrat sebelum dikalikan waktu. Sediakan parameter lanjutan "mode konversi" (default `iamsar_radial`; alternatif `1d_median` dengan pembagi 0,6745 untuk error skalar) dan laporkan uji sensitivitas luas area 95% terhadap pilihan ini.
2. Sampel sekali per partikel (bias persisten): faktor leeway (skala dari probable leeway error kategori objek), tanda divergensi (kiri atau kanan secara acak, besar sesuai sudut divergensi kategori), serta bias angin dan arus dari error prakiraan (default 8 kt untuk angin prakiraan dan 0,5 kt untuk drift akibat error angin, sesuai IAMSAR).
3. Tambahkan komponen acak berkorelasi waktu (AR(1)) pada angin dan arus bila diaktifkan. Defaultnya mati; tampilkan sebagai opsi lanjutan.

### 3.3 Langkah drift (maritim)
Tiap `dt`, untuk tiap partikel:
```
U      = angin permukaan(lat, lon, t) + bias_angin      // interpolasi bilinear ruang, linear waktu
SC     = arus laut BMKG(lat, lon, t) + bias_arus
WC     = 0,03576 * |U|, arah = arah searah angin diputar sesuai aturan lintang   // opsional (3.4)
LW     = leeway(jenis_objek, |U|) * faktor_leeway, arah = searah angin ± divergensi
V      = SC + WC + LW
posisi += V * dt        // perhitungan di bidang lokal; jaga akurasi dekat ekuator dan di lintang tinggi
```
`leeway(jenis, U)` dibaca dari JSON: untuk U ≥ kink (6 kt) `LW = a·U + b`; untuk U < 6 kt `LW = LW(6)/6 · U`. Untuk garis dengan `a: null` (N2-P2) gunakan tabel dengan interpolasi linear. U dibatasi ke rentang grafik (0–35 kt); di luar itu beri peringatan dan ekstrapolasi dengan batas atas yang jelas.

Partikel yang menyentuh daratan (mask garis pantai) dihentikan dan ditandai `stranded`. Hitung dan tampilkan jumlahnya. **Sumber garis pantai (keputusan final, bagian 8 nomor 6):** utama memakai garis pantai resmi BIG (1:25.000 tahun 2022 atau layanan 1:5.000 tahun 2025 lewat REST service `geoservices.big.go.id`), diambil per kotak area sekitar simulasi, disederhanakan sesuai zoom, dan di-cache. Cadangan offline memakai OpenStreetMap land polygons (lisensi ODbL, wajib atribusi). Tampilkan atribusi sumber di peta dan laporan, dan catat di dokumentasi bahwa salah satu dataset garis pantai BIG mencantumkan pembatasan "tidak untuk navigasi atau pelayaran"; profil ini dipakai untuk perencanaan pencarian, bukan navigasi, dan label peta harus menyatakannya.

### 3.4 Wind current: hindari hitung ganda
Manual IAMSAR memperingatkan bahwa keluaran sebagian model arus sudah memuat efek angin lokal dan wind current tidak boleh ditambahkan pada data seperti itu. **Keputusan final (bagian 8 nomor 2):** arus InaFlows (model sirkulasi FVCOM milik BMKG-OFS) diperlakukan sebagai arus yang sudah memuat efek angin, sehingga toggle "Tambahkan wind current IAMSAR" **default mati** saat sumber arus adalah InaFlows. Default **menyala** bila arus berasal dari input manual atau atlas, kecuali di wilayah angin hampir konstan (aturan IAMSAR). Toggle selalu bisa diubah, dengan label yang menjelaskan alasannya, dan keputusan ini dicatat di laporan hasil. Tambahkan juga catatan di dokumentasi proyek bahwa forcing angin dan pasut InaFlows belum terdokumentasi publik, sehingga asumsi ini bisa ditinjau bila BMKG memberi keterangan.

### 3.5 Pesawat dan helikopter
Model dua fase:
1. **Fase udara** (bila skenario melibatkan parasut, glide, atau jatuh dari ketinggian): hitung offset dari titik awal memakai angin lapisan atas (lihat bagian 2.2, `WindAloftProvider`) dan Table N-13/N-14/Figure N-15. Hasilnya sebaran posisi awal fase permukaan, dengan error sesuai IAMSAR.
2. **Fase permukaan** (jatuh/ditching di laut): pilih objek (life raft, PIW, puing) dari kategori N-2/N-3, lalu pakai algoritma 3.3 dari sebaran posisi awal tadi.
Pencarian **darat**: di luar lingkup versi 1 (keputusan final, bagian 8 nomor 5). Tampilkan pesan jelas bahwa profil ini hanya untuk laut dan fase udara pesawat/helikopter yang berakhir di laut. Jangan membangun model darat. Catat di dokumentasi peta jalan yang disarankan: versi 2 reruntuhan statis (Monte Carlo posisi awal dari jalur terbang, glide, dan angin lapisan atas dengan DEM medan), versi 3 penyintas bergerak berbasis perilaku orang hilang.

### 3.6 Hasil simulasi
- Grid kepadatan (default sel 0,05° atau dapat diatur; bandingkan dengan Appendix P: contoh manual memakai 0,1°). **POC per sel** = jumlah partikel di sel ÷ N.
- Area pencarian: kumpulan sel terkecil yang memuat X% partikel (X default 95%, opsi 50/80/90/95/99). Tampilkan luas dalam NM² dan km².
- Kontur POC yang bisa diekspor (GeoJSON).
- **Prediksi area pencarian 1, 2, atau 3 hari ke depan:** pengguna memilih horizon (lihat 3.7). Untuk tiap horizon yang dipilih hitung area pada tingkat kepercayaan terpilih, luasnya (NM² dan km²), pusat sebaran, dan perubahannya dari horizon sebelumnya. Hasil ini adalah prediksi sebaran objek untuk perencanaan, bukan jaminan lokasi.
- **Alokasi upaya** (opsional di versi 1): input sweep width, kecepatan unit pencari, waktu on-scene → coverage factor `C = W·V·T / A`; `POD = 1 − e^(−C)`; `POS = POC × POD`. Alokasikan sel secara greedy menurut POC tertinggi. Setelah pencarian gagal, perbarui partikel (bobot partikel di sel tersapu dikalikan `1 − POD`, lalu normalisasi) dan hitung ulang peta. Alokasi default memakai pembobotan partikel, bukan menyimulasikan ulang.

---

### 3.7 Pilihan horizon prediksi, gambar di peta, dan animasi

### Pilihan horizon
- Pengguna memilih satu atau beberapa horizon: **Hari 1** (`T_datum` sampai +24 jam), **Hari 2** (sampai +48 jam), **Hari 3** (sampai +72 jam), atau **Semua**. Simulasi dan pengambilan data BMKG hanya sampai horizon terbesar yang dipilih (misalnya hanya Hari 1 berarti data sampai `T_datum + 24 j`). Mengganti tampilan antarhorizon yang sudah dihitung tidak memicu simulasi ulang.
- Untuk tiap horizon `H` hitung dua jenis area, dan pengguna memilih salah satu atau keduanya:
  1. **Area pada akhir horizon (snapshot):** wilayah terkecil yang memuat X% partikel pada `T_datum + H`. Berguna untuk menjawab "di mana objek diperkirakan berada pada saat itu".
  2. **Area gabungan (envelope) sampai horizon:** gabungan area X% dari seluruh snapshot jam `T_datum` sampai `T_datum + H`. Berguna untuk merencanakan pencarian yang menyapu seluruh periode. Hitung dari snapshot per jam, bukan hanya dari titik awal dan akhir.
- Label di UI harus tegas membedakan keduanya.

### Gambar di peta
- Poligon area tiap horizon digambar bersarang dengan warna berbeda dan legenda (Hari 1, Hari 2, Hari 3), beserta: titik LKP/distress, datum, pusat sebaran tiap horizon, dan garis lintasan pusat sebaran dari `T_distress` sampai horizon terpilih.
- Poligon dibuat dari grid POC dengan marching squares pada ambang yang memuat X% massa partikel, lalu dihaluskan ringan tanpa memperluas area (verifikasi bahwa luas poligon dalam toleransi terhadap luas sel grid). Tangani poligon berlubang dan beberapa pulau.
- Keterangan pada peta: tingkat kepercayaan, jumlah partikel, jenis objek, waktu (WIB dan UTC), sumber data BMKG beserta `baserun`, dan catatan bahwa ini hasil prediksi.
- Ekspor: PNG per horizon (peta, legenda, dan keterangan di atas), PNG gabungan 3 horizon, dan GeoJSON poligon per horizon dengan properti waktu, X%, luas, dan jenis area (snapshot atau envelope).

### Animasi pergerakan drift dan perubahan area
- Animasi memutar waktu simulasi dari `T_distress` sampai horizon terpilih, dengan penanda jelas fase "sampai datum time" dan fase "prediksi".
- Yang dianimasikan:
  - **Partikel:** titik bergerak dengan jejak (trail) pendek yang memudar. Tampilkan subset (default 2.000) agar lancar; partikel `stranded` berubah warna dan berhenti.
  - **Area pencarian:** batas poligon X% dihitung per snapshot (tiap 1 jam) lalu diinterpolasi antar snapshot supaya bentuknya berubah mulus; isi poligon memperlihatkan densitas POC.
  - **Pusat sebaran** bergerak sepanjang lintasannya.
  - Panel kecil: luas area (NM²) terhadap waktu, dengan penanda horizon Hari 1/2/3.
- Kontrol: putar/jeda, kecepatan (mis. 1, 3, 6, 12 jam simulasi per detik), loop, slider waktu yang sama dengan bilah waktu di UI, langkah per jam (maju/mundur), dan label waktu aktif dalam WIB dan UTC.
- Rendering memakai canvas atau WebGL milik Monte Carlo sendiri (lapisan di atas peta, tanpa menyentuh peta profil lain). Target minimal 30 fps pada tablet menengah dengan 2.000 partikel tampil. Hormati `prefers-reduced-motion` (mulai dalam keadaan jeda dan tawarkan tampilan per langkah).
- Ekspor animasi: rekam kanvas ke video WebM (MediaRecorder) dan sediakan alternatif rangkaian PNG per jam. Bila GIF ditambahkan, jelaskan batas ukurannya.
- Animasi dan area harus memakai data hasil simulasi yang sama dan deterministik untuk seed yang sama, supaya tampilan animasi dan angka di panel hasil tidak pernah berbeda.

---

## 4. UI profil Monte Carlo (terpisah)

- **Pintu masuk:** tombol khusus "Monte Carlo" di luar toggle switch (lihat aturan mutlak nomor 3). Toggle tetap hanya AusSAR dan IAMSAR. Di dalam mode Monte Carlo ada tombol "Kembali" yang memulihkan tampilan awal app tanpa mengubah state profil lain.
- **Pilihan horizon:** kontrol "Prediksi: Hari 1 / Hari 2 / Hari 3 / Semua" dan pilihan jenis area (snapshot, envelope, atau keduanya), plus tombol "Hitung dan gambar di peta" dan tombol "Putar animasi" (rincian di 3.7).
- **Bilah waktu:** satu timeline yang menampilkan `T_distress`, `T_datum`, `T_end`, pembagian Hari 1/2/3, dan cakupan data BMKG (lihat 2.2). Slider waktu mengikuti timeline ini.

- Panel input: datum, jam distress dan datum time (dengan pilihan zona waktu), jenis objek (dropdown dua kelompok: "Life raft/PIW/Aviation (Fig N-2)" dan "Kapal/perahu/puing (Fig N-3)", plus kategori pesawat), error posisi, sumber cuaca (BMKG, manual), N partikel, seed, tingkat kepercayaan area.
- Peta: awan partikel (opsional), heatmap POC, kontur area 50/90/95%, lintasan sampel beberapa partikel, titik datum. Slider waktu untuk melihat sebaran per jam. Peta dasar dan layer boleh meniru gaya app yang ada, tetapi memakai instance dan kode sendiri.
- Panel hasil: luas area, POC maksimum, jumlah partikel stranded, sumber dan umur data cuaca, daftar asumsi dan error yang dipakai (dengan referensi halaman IAMSAR).
- Progress bar saat simulasi, tombol batal, dan hasil yang bisa diekspor (GeoJSON, CSV ringkasan, PNG, laporan teks dengan seluruh parameter agar bisa dipertanggungjawabkan).
- Penanda jelas bila memakai data yang belum terverifikasi (lihat bagian 5, kolom `confidence`).
- Responsif untuk tablet dan ponsel.

---

## 5. Data leeway (`leeway_iamsar2022.json`)

Berkas ini hasil ekstraksi koordinat garis dari data vektor PDF IAMSAR 2022 (bukan tabel resmi). Struktur: `lines` (garis leeway, rumus plus tabel titik tiap 2 kt), `categories` (kategori objek, divergensi, probable leeway error, `lineId`), dan `wind_current_fig_N1`.

Status verifikasi yang **wajib ditampilkan** di UI dan laporan:
- **Figure N-3 (kapal, perahu, puing):** garis lurus di atas 6 kt dengan koefisien rapi dan residual ≤ 0,002 kt. Pemetaan kategori ke garis ditentukan dari geometri garis leader dan brace pada gambar. Keyakinan tinggi.
- **Figure N-2 (life raft, PIW, aviation):** garis `N2-P1` sampai `N2-P7` terekstrak bersih. `N2-P2` tidak lurus penuh sehingga memakai tabel. `N2-D1` dan `N2-D2` adalah garis putus-putus; fit dari segmen dash dan data di bawah 6 kt sedikit, sehingga `confidence: lebih rendah`. Untuk U < 6 kt, kedua garis ini hanya diinterpolasi lurus ke nol.
- "Shallow ballast with no drogue" memakai ±20° dan error 0,1 kt, sedangkan "Shallow ballast with unknown drogue" memakai ±20° dan error 0,35 kt. Label di Figure N-2 memuat pasangan nilainya masing-masing, jadi tidak ada ambiguitas (sudah dipisah menjadi dua entri di JSON).
- **Bangun halaman verifikasi** (`/montecarlo/verifikasi-leeway`, hanya baca): plot kurva leeway per kategori dan tabel nilai pada 5/10/20/30 kt, dengan kolom "sesuai gambar IAMSAR? (ya/tidak)" yang disimpan lokal, supaya pengguna bisa memeriksa dengan Figure N-2 dan N-3 di manual.

Nilai uji unit minimal (dari ekstraksi):
- `N3-D` pada 20 kt → 0,60 kt; `N3-J` pada 20 kt → 1,41 kt; `N3-A` pada 34 kt → 0,58 kt.
- `N2-P6` pada 20 kt → 0,87 kt (0,042×20+0,03).
- Wind current pada 20 kt → 0,715 kt.

---

## 6. Validasi

1. **Kasus F/V Sample (IAMSAR Vol II, Appendix Q).** Baca masukan dan hasil dari PDF (halaman Q-1 sampai Q-13). Contoh manual: 500 partikel per warna, area 7.343 NM², POC 70,8%, coverage 0,70, POD 50,2%, POS 35,6%. Jalankan skenario setara dan laporkan selisihnya. Hasil acak tidak harus identik; targetnya dalam rentang yang wajar, dan setiap selisih besar harus dijelaskan (perbedaan data lingkungan, definisi error, dan sebagainya). Jangan menyetel parameter agar angkanya "cocok".
2. **Uji konvergensi:** N = 1.000, 5.000, 20.000 harus memberi area 95% yang stabil.
3. **Uji reproduksi:** seed sama menghasilkan keluaran identik.
4. **Uji jendela waktu:** bila `T_distress` = 12 jam sebelum `T_datum`, jendela data = 12 j + 72 j; periksa konversi zona WIB/WITA/WIT ke UTC, `T_distress > T_datum` ditolak, `T_end` melewati prakiraan memunculkan peringatan dan bilah cakupan merah, serta penyambungan beberapa `baserun` memakai lead time terpendek.
5. **Uji horizon dan area:** memilih Hari 1 hanya memicu data dan simulasi sampai +24 j; mengganti horizon yang sudah dihitung tidak mensimulasikan ulang; area envelope selalu ≥ area snapshot untuk horizon yang sama; luas poligon dalam toleransi terhadap jumlah sel grid; GeoJSON valid.
6. **Uji animasi:** frame pada waktu t menampilkan snapshot yang sama dengan angka di panel hasil; slider, putar, dan langkah per jam konsisten; seed sama menghasilkan animasi identik; 30 fps tercapai pada perangkat uji yang ditentukan; mode reduced-motion bekerja.
7. **Uji batas:** angin 0 kt, angin di atas 35 kt, lintang di sekitar 10°N dan 10°S, partikel menyentuh darat, data BMKG kosong atau gagal diambil (harus jatuh ke mode manual dengan pesan jelas).
8. **Uji isolasi:** bukti sesuai aturan mutlak nomor 6, ditambah bukti bahwa toggle AusSAR/IAMSAR tetap dua opsi dengan perilaku sama dan tombol Monte Carlo tidak memengaruhinya.

---

## 7. Urutan kerja yang diminta

1. Jelajahi repo dan laporkan: struktur, cara profil didaftarkan, titik integrasi minimal, framework, dan teknologi peta. **Berhenti dan minta persetujuan** bila ada yang menyentuh kode profil lain.
2. Buat kerangka folder Monte Carlo, tipe data, pemuat JSON leeway, dan unit test leeway dan wind current.
3. Implementasikan penyedia data BMKG (dengan proxy, cache, dan mode manual). Uji nyata terhadap API dan laporkan temuan soal rentang waktu, resolusi, satuan, konvensi arah, dan nodata.
4. Implementasikan mesin simulasi di Web Worker, lalu uji validasi F/V Sample.
5. Bangun UI, pilihan horizon, gambar area di peta, animasi, ekspor, dan halaman verifikasi leeway.
6. Fase udara pesawat dan helikopter (setelah sumber angin lapisan atas ditentukan).
7. Laporan akhir: bukti isolasi, hasil validasi, daftar asumsi yang masih terbuka, dan hasil verifikasi API BMKG (rentang waktu, resolusi, satuan, arah, nodata, ketersediaan `baserun` lama).

## 8. Keputusan final (berdasarkan referensi, tidak perlu ditanyakan ulang)

1. **Angin lapisan atas:** Open-Meteo (ECMWF IFS 0,25°) sebagai default dengan input manual sebagai cadangan. Ketinggian: angin 10 m ditambah level tekanan di bawah ketinggian insiden; helikopter sampai 700 hPa, pesawat sayap tetap sampai 250 atau 200 hPa; konversi ke ketinggian memakai `geopotential_height`. Dasar: IAMSAR memakai rata-rata angin berbobot ketinggian sepanjang penurunan (Appendix K, Table N-13/N-14 mencakup tinggi pembukaan 2.000 sampai 30.000 kaki); BMKG hanya menyediakan peta angin lapisan atas, bukan API numerik.
2. **Arus InaFlows:** diperlakukan sudah memuat efek angin; wind current IAMSAR default mati untuk InaFlows dan default menyala untuk sumber arus lain (3.4). Dasar: IAMSAR melarang menambah wind current pada keluaran model arus yang memuat efek angin; InaFlows adalah model sirkulasi FVCOM.
3. **Probable error:** radius lingkaran 50% pada distribusi normal sirkular, `sigma = X / 1,1774` per sumbu, juga untuk error laju drift (3.2). Dasar: definisi di IAMSAR Vol II (glosarium dan Section 4.3 sampai 4.6).
4. **Shallow ballast:** "no drogue" ±20° dan 0,1 kt; "unknown drogue" ±20° dan 0,35 kt (label Figure N-2).
5. **Pencarian darat:** di luar versi 1 (3.5).
6. **Garis pantai:** BIG sebagai sumber utama dengan cache dan penyederhanaan; OpenStreetMap land polygons sebagai cadangan offline (3.3).

Bila selama pengerjaan agent menemukan fakta yang bertentangan dengan salah satu keputusan di atas (misalnya BMKG menerbitkan dokumentasi forcing InaFlows), catat di laporan akhir beserta usulan perubahan; jangan mengubah keputusan secara diam-diam.
