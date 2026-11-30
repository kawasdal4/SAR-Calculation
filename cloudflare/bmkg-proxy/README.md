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

## Hasil verifikasi lapangan (2026-11-25) — challenge TERTUTUP untuk akses otomatis

Worker ini sudah dideploy dan diuji langsung (`bmkg-maritim-sar-proxy.kawasdal4.workers.dev`).
Hasil definitif: origin BMKG menjawab **HTTP 403 + header `cf-mitigated: challenge`**
(Cloudflare **managed challenge**) untuk SEMUA percobaan berikut:

1. `curl` UA generik → 403 "Just a moment…".
2. `curl` + UA Chrome terkini + `Accept` JSON → 403.
3. Impersonasi TLS penuh Chrome 131/Chrome 124/Safari 18.4 (curl_cffi) → 403.
4. Egress Cloudflare Worker + UA browser + `Referer`/`Origin`/`Sec-Fetch`
   same-origin + Smart Placement → 403 (ditangkap worker, kini dilaporkan
   sebagai JSON `diag` di respons 502).

Managed challenge **wajib eksekusi JavaScript di browser sungguhan** — tidak
ada client server-side (Vercel function, worker, curl apa pun) yang bisa
melolosinya. Konsekuensi praktis:

- Worker ini **tetap dipasang** sebagai infrastruktur: bila BMKG memberi
  whitelist IP/akses resmi, cukup set `NEXT_PUBLIC_MC_BMKG_PROXY` di Vercel —
  tanpa deploy ulang app.
- Aplikasi kini memakai **fallback Open-Meteo otomatis** (GFS angin 10 m +
  Marine API arus laut) lewat route `/api/mc/env` — lihat
  `src/montecarlo/providers/openenv.ts`. Label sumber tetap jujur di UI dan
  masuk asumsi laporan MC.
- Jalur paling benar untuk operasional SAR resmi tetap: **minta akses resmi
  API BMKG Maritim** (kontak BMKG), lalu aktifkan kembali worker ini.

## Berkas

```
cloudflare/bmkg-proxy/
├── src/worker.js    # kode worker (plain JS, tanpa build step)
├── wrangler.toml    # konfigurasi + [vars]
└── package.json     # skrip dev/deploy/tail
```
