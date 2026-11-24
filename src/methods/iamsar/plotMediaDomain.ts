/**
 * KEPUTUSAN MEDIA PLOTTING (resolusi audit A.5 — Batch 3).
 *
 * Pertanyaan: media apa yang dipakai panel peta worksheet (audit menyebut
 * keputusan `plotMediaDomain` yang menunggu basemap)?
 *
 * Keputusan (tercatat, diuji — BUKAN default diam-diam):
 *   'vector-computed' — panel merender HANYA geometri terhitung (datum,
 *   area, corner points, pola) pada proyeksi SVG lokal IamsarSceneSvg,
 *   TANPA basemap/chart pihak ketiga. Alasan: tidak ada aset chart
 *   berlisensi di repo; menempelkan peta raster berhak cipta (mis. NOAA/
 *   C-MAP) butuh lisensi & pemeriksaan hukum; menampilkan geometri SAR
 *   di atas "peta" generik berisiko dibaca sebagai chart resmi.
 *   Setiap panel WAJIB menampilkan label atribusi di bawah (persis).
 *
 * Akibat yang disengaja: koordinat geodetik tetap WGS-84 (Vincenty,
 * upsDirect/upsInverse) sehingga bila basemap berlisensi ditambahkan
 * kemudian, lapisan geometri tidak berubah — hanya media latarnya.
 * Kebutuhan chart untuk pekerjaan nyata tetap dirujuk ke kertas (L-8
 * baris 15 "suitable chart", L-22 baris 26).
 */
export const IAMSAR_PLOT_MEDIA_DOMAIN = 'vector-computed' as const;

export type IamsarPlotMediaDomain = typeof IAMSAR_PLOT_MEDIA_DOMAIN;

/** Label atribusi WAJIB di bawah setiap panel peta (verbatim). */
export const IAMSAR_PLOT_MEDIA_LABEL =
  'Bukan peta laut resmi — geometri terhitung WGS-84, tanpa basemap pihak ketiga. Untuk pekerjaan nyata gunakan chart kertas (L-8 baris 15; L-22 baris 26).';

/** Provenance keputusan media (aturan PROVENANCE — bukan nilai engine). */
export const IAMSAR_PLOT_MEDIA_PROVENANCE = 'Planner decision' as const;

export function plotMediaAttribution(): {
  domain: IamsarPlotMediaDomain;
  label: string;
  provenance: typeof IAMSAR_PLOT_MEDIA_PROVENANCE;
} {
  return {
    domain: IAMSAR_PLOT_MEDIA_DOMAIN,
    label: IAMSAR_PLOT_MEDIA_LABEL,
    provenance: IAMSAR_PLOT_MEDIA_PROVENANCE,
  };
}
