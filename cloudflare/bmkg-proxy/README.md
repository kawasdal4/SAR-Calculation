# BMKG Maritim Proxy — Cloudflare Worker

Proxy ber-cache untuk API BMKG Maritim (`https://maritim.bmkg.go.id/pusmar/api23/arr_req`)
yang dipakai **profil Monte Carlo** aplikasi SAR-Calculation
(`src/montecarlo/providers/bmkg.ts`) untuk mengambil arus InaFlows & angin
InaWaves di titik datum.

Kenapa perlu proxy:

1. **CORS** — API BMKG tidak mengirim header CORS, sehingga `fetch` langsung
   dari browser diblokir.
2. **Cloudflare challenge** — origin BMKG berada di balik proteksi Cloudflare;
   permintaan dari browser sering menerima halaman "Just a moment…" (HTML).
   Worker menerima permintaan dari sisi server dan mengubah HTML challenge
   menjadi error JSON yang jelas (HTTP 502) — aplikasi langsung menawarkan
   mode manual, tidak ada JSON rusak yang di-parse diam-diam.
3. **Cache** — MC meminta data per `dtime` (per jam) untuk 2 model; dengan
   cache edge (`?modelrun` 30 menit, `baserun+dtime` 24 jam) volume ke origin
   turun drastis dan respons antar-partisi pengguna dibagi bersama.
4. **Pembatasan area** — env `ALLOW_BOX` membatasi permintaan hanya pada kotak
   area sekitar LKP (spesifikasi §2.2).

## Bentuk API yang dilayani (kontrak `providers/bmkg.ts`)

```
GET /?modelrun
GET /?model=inaflows|inawaves&param=cur|wind&lat=-6.1000&lon=112.3000
        &baserun=YYYYMMDDhhmm&dtime=YYYYMMDDhhmm&depth=0
```

- Respons = body origin apa adanya (parser aplikasi sudah toleran terhadap
  beberapa bentuk respons BMKG).
- Query di luar bentuk ini ditolak `400` (allowlist) — proxy bukan pintu
  terbuka.
- Setiap respons memuat header `X-Proxy-Cache: HIT|MISS`.

## Deploy (± 5 menit)

```bash
cd cloudflare/bmkg-proxy
npm install            # memasang wrangler
npx wrangler login     # buka browser, izinkan akun Cloudflare Anda
npx wrangler deploy    # terbit → https://bmkg-maritim-sar-proxy.<subdomain>.workers.dev
```

Uji cepat:

```bash
curl "https://bmkg-maritim-sar-proxy.<subdomain>.workers.dev/?modelrun"
curl "https://bmkg-maritim-sar-proxy.<subdomain>.workers.dev/?model=inaflows&param=cur&lat=-6.1&lon=112.3&baserun=2026112500&dtime=202611251200&depth=0" -i
```

Log langsung (memantau challenge/HIT/MISS):

```bash
npx wrangler tail
```

## Sambungkan ke aplikasi SAR-Calculation

Set env saat build/run app Next.js:

```bash
NEXT_PUBLIC_MC_BMKG_PROXY="https://bmkg-maritim-sar-proxy.<subdomain>.workers.dev"
```

Setelah itu tombol **"Ambil data BMKG"** di layar Monte Carlo memakai proxy
(tanda peringatan "Cloudflare challenge" di panel input otomatis menghilang
karena `isProxyConfigured()` bernilai true).

## Konfigurasi (wrangler.toml → [vars])

| Variabel | Default | Fungsi |
| --- | --- | --- |
| `ALLOW_ORIGIN` | `*` | Header CORS `Access-Control-Allow-Origin`. Produksi: isi domain app. |
| `ALLOW_BOX` | (kosong) | `latMin,lonMin,latMax,lonMax` — titik di luar kotak ditolak `403`. Contoh laut Jawa: `-8.0,110.0,-5.0,116.0` |
| `USER_AGENT` | `SAR-Calculation-BMKG-Proxy/1.0 (…)` | UA ke origin. Jika challenge terus, isi UA browser terkini. |

Ganti variabel tanpa deploy ulang penuh:

```bash
npx wrangler secret put USER_AGENT        # atau edit [vars] lalu deploy ulang
npx wrangler deploy
```

## Catatan jujur tentang Cloudflare challenge

Worker ini **bukan jaminan** lolos challenge: origin BMKG bisa meminta
challenge ke penangan yang berasal dari IP datacenter Cloudflare (worker).
Yang sudah dilakukan: UA jelas, `Accept` JSON, error 502 informatif.
Bila challenge tetap muncul, opsi lanjutan (urut biaya):

1. Isi `USER_AGENT` browser terkini (paling sering cukup).
2. Jadwalkan pengambilan di luar worker (cron + penyimpanan, mis. VPS kecil
   atau GitHub Actions yang menulis hasil ke KV/R2/D1, lalu worker membaca
   dari situ — origin hanya diambil 1×/jam oleh satu klien "rumah").
3. Minta akses/izin resmi API BMKG Maritim (jalur paling benar untuk operasional
   SAR resmi).

## Berkas

```
cloudflare/bmkg-proxy/
├── src/worker.js    # kode worker (plain JS, tanpa build step)
├── wrangler.toml    # konfigurasi + [vars]
└── package.json     # skrip dev/deploy/tail
```
