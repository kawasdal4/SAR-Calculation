'use client';

/**
 * MONTE CARLO — peta mandiri (instance Leaflet sendiri + canvas overlay).
 *
 * Isolasi: TIDAK mengimpor komponen peta profil lain. Layer dasar, canvas
 * partikel/heatmap, poligon kontur, lintasan pusat sebaran, dan animasi
 * milik folder Monte Carlo (CSS module mc-*). Partikel & area memakai data
 * hasil simulasi yang sama (deterministik per seed) — tampilan animasi dan
 * angka panel hasil tidak pernah berbeda (§3.7).
 *
 * Animasi: putar/jeda, kecepatan (1/3/6/12 jam simulasi per detik), loop,
 * slider waktu (kontrol penuh user, label T_distress/T_datum/T_end), langkah
 * per jam, label waktu format Basarnas (TW); hormati prefers-reduced-motion
 * (mulai jeda). Ekspor WebM (MediaRecorder) + rangkaian PNG per jam.
 *
 * Perbaikan 2026-11-25:
 *  - ResizeObserver → map.invalidateSize(): peta tidak lagi "hilang"/abu-abu
 *    saat container berubah ukuran (penuh layar, layout berubah).
 *  - Fullscreen peta (Fullscreen API, hook use-fullscreen yang sama dengan
 *    Peta Laut profil) — kontrol + slider ikut tampil di layar penuh.
 *  - Layer Kantor SAR + Kantor Pusat Basarnas (44 titik, src/data/sarOffices
 *    via lib transportFacilities) dan layer Batas wilayah KANSAR (43 poligon,
 *    lazy fetch /api/kansar-boundaries — sumber sama dengan Peta Laut profil).
 *  - Vektor drift (hanya bila hasil simulasi benar-benar menghasilkan
 *    pergeseran): LKP → pusat sebaran T_datum + per horizon, garis berwarna
 *    berbeda per vektor + mata panah + tooltip arah/jarak.
 *  - Semua tampilan tanggal-waktu memakai format Basarnas (TW, geo.ts).
 *  - Titik partikel digambar TRANSPARAN 50% dan canvas overlay dipindah DI
 *    BAWAH pane vektor Leaflet (z-index 350 < overlayPane 400): ribuan titik
 *    tidak lagi menutupi kotak area pencarian (snapshot/envelope), kontur,
 *    vektor drift, dan marker datum — area & vektor selalu tergambar paling
 *    atas (terverifikasi 2026-11-25).
 *
 * Perbaikan 2026-11-25 (lanjutan — kotak search area & animasi):
 *  - Kotak SEARCH AREA: persegi sisi S = √(area snapshot X% horizon
 *    terbesar), pusat di pusat sebaran horizon itu, orientasi searah drift
 *    (bearing datum→pusat). Sudut diberi chip label A, B, C, D SEARAH JARUM
 *    JAM (A depan-kiri → B depan-kanan → C belakang-kanan → D belakang-kiri),
 *    digambar di markerPane (z 600) sehingga selalu terbaca di atas partikel.
 *  - Akar masalah "klik Putar tapi tidak ada yang bergerak" (lapor 2026-11-25
 *    kedua): timeRef membawa posisi akhir simulasi — playback selesai saat
 *    Loop OFF, slider digeser mentok ujung, ATAU simulasi baru dijalankan
 *    (timeRef tidak pernah di-reset). Frame pertama rAF langsung hitung
 *    next >= max → setPlaying(false) seketika → tombol tampak MATI
 *    (terverifikasi empiris: waktu stuck di ujung, label balik ke "Putar").
 *    Perbaikan: (1) hasil BARU selalu mengembalikan pemutar ke t=0 jeda;
 *    (2) klik "Putar" saat sudah di ujung → mulai lagi dari 0.
 *  - Animasi "Putar" kini BENAR-BENAR menggerakkan partikel: posisi
 *    diinterpolasi linier antar snapshot per jam (mengikuti integrasi drift
 *    arus+angin), bukan lompatan per jam. Bug diperbaiki: (a) `lastTs` yang
 *    di-nol-kan tiap toggle membuat dt frame pertama raksasa → Loop ON
 *    melompat balik ke awal, Loop OFF langsung lompat ke akhir & berhenti
 *    (tampak "tidak bergerak"); (b) prefers-reduced-motion tidak lagi membatalkan
 *    klik "Putar" yang eksplisit (hormati aksesibilitas saat autoplay saja —
 *    initial state memang jeda); (c) spike dt tab background di-clamp 0,25 s.
 *  - VEKTOR DRIFT LANGSUNG (merah) bergerak mengikuti animasi: datum/LKP →
 *    pusat sebaran pada waktu aktif (interpolasi antar header per jam) +
 *    mata panah + titik pusat, diperbarui tiap frame oleh loop animasi/slider.
 *
 * Perbaikan 2026-11-25 (keempat — "partikel sama kotak search area msh belum
 * gerak" — AKAR MASALAH SEBENARNYA, terverifikasi runtime headless):
 *  - Canvas partikel/heatmap dulu SAUDARA .leaflet-map-pane (anak langsung
 *    container) dengan z-index 350 — padahal .leaflet-map-pane sendiri ber-
 *    z-index 400 (rule .leaflet-pane di leaflet.css). Akibatnya SELURUH isi
 *    peta (tile + pane vektor + renderer canvas Leaflet) menggambar DI ATAS
 *    canvas partikel: partikel, trail, dan heatmap TAK PERNAH terlihat —
 *    yang tampil hanya kontur statis + vektor live (Leaflet layers) — persis
 *    keluhan "vektor & kotak bergerak, partikel tidak".
 *    Terverifikasi empiris: elementFromPoint di tengah peta mengenai canvas
 *    renderer Leaflet (z 400) — bukan canvas partikel; toDataURL canvas
 *    partikel berubah tiap frame (partikel memang bergerak — hanya tak
 *    terlihat).
 *  - Perbaikan: canvas dipindah ke PANE KHUSUS Leaflet 'mcParticles'
 *    (map.createPane, z-index 350) yang menjadi ANAK mapPane — urutan gambar
 *    benar: tile (tilePane 200) < partikel (mcParticles 350) < vektor/area
 *    (overlayPane 400) < label sudut (markerPane 600). Koordinat gambar
 *    berganti dari latLngToContainerPoint → latLngToLayerPoint (pane ikut
 *    transform peta, persis pola L.Canvas bawaan Leaflet).
 *
 * Perbaikan 2026-11-25 (ketiga — "partikel & kotak belum bergerak"):
 *  - (1) JEBAKAN "klik Putar saat simulasi masih berjalan": kontrol animasi
 *    dirender meski result belum ada; klik Putar diam tanpa penjelasan.
 *    Kini: Putar/-1j/+1j/kecepatan/slider DISABLE saat hasil belum tersedia
 *    (dengan tooltip penjelas), dan hasil BARU LANGSUNG AUTO-PUTAR (kecuali
 *    prefers-reduced-motion) — niat "klik Putar" user dihormati tanpa klik
 *    ulang setelah menunggu simulasi.
 *
 * Perbaikan 2026-11-25 (ketujuh — "kembalikan transparansi partikel ke 100%"):
 *  - Titik partikel digambar SOLID (opasitas 100%) lagi: pada 50% warna pita
 *    biru/cyan tenggelam di warna laut OSM sehingga awan partikel tampak
 *    "hilang". Kotak search area, kontur, vektor & label A–D tetap selalu
 *    terbaca karena berada di PANE Leaflet DI ATAS canvas partikel (z 350 <
 *    overlayPane 400 < markerPane 600) — transparan 50% tidak diperlukan lagi
 *    untuk itu. Trail memudar tetap samar (by design).
 *
 * Perbaikan 2026-11-25 (keenam — "partikel berbagai macam warna seperti efek
 * kontur"):
 *  - WARNA PARTIKEL KONTUR: tiap partikel diberi warna menurut JARAKNYA dari
 *    pusat sebaran aktif (interpolasi antar header per jam) — dikelaskan ke 7
 *    pita warna peta kontur (biru → cyan → hijau → lime → kuning → oranye →
 *    merah). Saat awan partikel mengeril/berkembang mengikuti drift arus+angin,
 *    pita warna bergerak BERSAMA partikel: biru = dekat pusat (estimasi titik
 *    terbaik), merah = tepi sebaran. Normalisasi dihitung tiap frame dari
 *    sebaran partikel yang TERLIHAT (max jarak) sehingga seluruh pita selalu
 *    terpakai. Partikel terdampar tetap kotak amber (makna khusus: sudah ashore).
 *  - Legenda skala warna overlay kiri-bawah peta (bar 7 pita + label "pusat"
 *    → nilai jarak maksimum NM yang diperbarui tiap frame via ref — tanpa
 *    re-render React). Trail memudar ikut memakai warna pita snapshot-nya.
 *
 * Perbaikan 2026-11-25 (kelima — "kotak harus selalu mengikuti partikel" +
 * "hapus bayangan partikel orange/merah/biru yang statis"):
 *  - KOTAK SEARCH AREA kini dihitung dari SEBARAN PARTIKEL AKTUAL tiap frame
 *    (computeParticleBox): seluruh posisi partikel (interpolasi antar
 *    snapshot per jam, aturan stranded SAMA dengan penggambaran di canvas)
 *    diproyeksikan ke sumbu drift (searah drift + tegak lurusnya), lalu kotak
 *    persegi = sekat terkecil berorientasi drift yang memuat SEMUA partikel
 *    (margin 6% + 0,1 NM). Akibatnya kotak SELALU mengikuti awan partikel
 *    dan tidak ada partikel di luar kotak — dulu sisi kotak = √(area kontur
 *    X%) sehingga partikel jelahan (di luar kontur 95%) sering keluar kotak.
 *  - BAYANGAN STATIS DIHAPUS (permintaan user): layer kontur "Area snapshot"
 *    & "Area envelope" (ring biru/orange/merah per horizon yang tidak
 *    bergerak saat animasi) serta "Heatmap POC" (blob gradasi statis) tidak
 *    lagi digambar di peta; checkbox-nya dihapus dari panel layer. Peta kini
 *    menampilkan objek yang benar-benar bergerak (partikel, kotak A-D,
 *    vektor merah) + referensi statis informatif (lintasan pusat, vektor
 *    drift per horizon, datum, kontur 50/90/95 opsional). Fit bounds awal
 *    mengikuti sebaran partikel akhir.
 */

import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import type { FeatureCollection } from 'geojson';
import { useCallback, useEffect, useRef, useState } from 'react';

import useFullscreen from '@/hooks/use-fullscreen';
import {
  FACILITY_LAYER_COLORS,
  SAR_OFFICES,
  facilityTooltip,
} from '@/lib/sar/transportFacilities';
import { fmtBasarnas, fmtDms, fmtTw, fmtTwZ, haversineNm, offsetToLatLon } from '../geo';
import type { McResult } from '../types';
import styles from '../styles/montecarlo.module.css';

export interface McLayerConfig {
  showParticles: boolean;
  showLevels: boolean;
  showTrack: boolean;
  showOffices: boolean;
  showKansar: boolean;
  showVectors: boolean;
  showSearchBox: boolean;
  particleCount: number;
}

const HORIZON_COLORS: Record<number, string> = { 24: '#2563eb', 48: '#f59e0b', 72: '#dc2626' };

// ---------------------------------------------------------------------------
// Palet warna partikel "efek kontur" (permintaan 2026-11-25): 7 pita warna
// peta kontur klasik — biru (dekat pusat sebaran) → cyan → hijau → lime →
// kuning → oranye → merah (tepi sebaran). Kuantisasi ke pita (bukan gradien
// mulus) yang membuat awan partikel tampak seperti lapisan kontur yang ikut
// bergerak mengikuti animasi drift.
// ---------------------------------------------------------------------------
const CONTOUR_BAND_COLORS: readonly string[] = [
  '#2563eb', // pita 0 — pusat sebaran (biru)
  '#0ea5e9', // pita 1 — cyan
  '#10b981', // pita 2 — hijau
  '#a3e635', // pita 3 — lime
  '#facc15', // pita 4 — kuning
  '#fb923c', // pita 5 — oranye
  '#ef4444', // pita 6 — tepi sebaran (merah)
];
const BAND_COUNT = CONTOUR_BAND_COLORS.length;

/** Pita kontur untuk jarak d (NM) pada skala aktif dMax (NM) — 0..BAND_COUNT-1. */
function contourBandIndex(d: number, dMax: number): number {
  if (!(dMax > 1e-6)) return 0;
  return Math.min(BAND_COUNT - 1, Math.floor((d / dMax) * BAND_COUNT));
}

// Buffer goresan reusable (di-grow sesuai kebutuhan) — menghindari alokasi
// Float32Array per frame untuk puluhan ribu partikel (GC churn). Komponen ini
// satu instance per halaman, aman sebagai singleton modul.
let scratchXBuf = new Float32Array(0);
let scratchYBuf = new Float32Array(0);
let scratchDBuf = new Float32Array(0);
// penghitung partikel per pita warna (untuk persentase survivor per pita)
const bandCountBuf = new Int32Array(BAND_COUNT);
function ensureScratch(n: number): void {
  if (scratchXBuf.length >= n) return;
  const cap = Math.max(n, 1024, scratchXBuf.length * 2);
  scratchXBuf = new Float32Array(cap);
  scratchYBuf = new Float32Array(cap);
  scratchDBuf = new Float32Array(cap);
}

// ---------------------------------------------------------------------------
// Kotak search area mengikuti partikel (permintaan 2026-11-25):
// tiap frame, SEMUA posisi partikel (offset NM dari datum; interpolasi antar
// snapshot per jam dengan aturan stranded yang SAMA dengan penggambaran di
// canvas) diproyeksikan ke sumbu drift — u searah drift, v ke kanan arah
// drift. Kotak persegi = sekat terkecil berorientasi drift yang memuat
// SELURUH partikel (margin 6% + 0,1 NM) — pusat kotak otomatis mengikuti
// awan partikel dan tidak ada partikel di luar kotak. Sudut A→B→C→D
// SEARAH JARUM JAM dengan A di depan-kiri (kiri arah drift), mengikuti
// kebiasaan peta SAR Basarnas.
// ---------------------------------------------------------------------------

export interface ParticleBox {
  corners: Record<'A' | 'B' | 'C' | 'D', [number, number]>;
  sideNm: number;
  centerLat: number;
  centerLon: number;
  bearingDeg: number;
}

export function computeParticleBox(
  res: Pick<McResult, 'datumLat' | 'datumLon' | 'headers' | 'snapX' | 'snapY' | 'snapStranded'>,
  fIdx: number,
  count: number,
): ParticleBox | null {
  const maxSnap = res.snapX.length - 1;
  const maxHdr = res.headers.length - 1;
  if (maxSnap < 0 || maxHdr < 0 || res.snapX[0].length === 0) return null;
  const i0 = Math.max(0, Math.min(maxSnap, Math.floor(fIdx)));
  const i1 = Math.min(maxSnap, i0 + 1);
  const f = Math.max(0, Math.min(1, fIdx - i0));
  const n = Math.max(1, Math.min(count, res.snapX[i0].length));
  // orientasi searah drift: bearing datum → pusat sebaran aktif (header per jam)
  const h0 = res.headers[Math.min(i0, maxHdr)];
  const h1 = res.headers[Math.min(i1, maxHdr)];
  const cx = h0.cx * (1 - f) + h1.cx * f;
  const cy = h0.cy * (1 - f) + h1.cy * f;
  const bearingDeg = ((Math.atan2(cx * Math.cos((res.datumLat * Math.PI) / 180), cy) * 180) / Math.PI + 360) % 360;
  const th = (bearingDeg * Math.PI) / 180;
  const ux = Math.sin(th); // sumbu searah drift (komponen timur, NM)
  const uy = Math.cos(th); // sumbu searah drift (komponen utara, NM)
  const vx = uy; // sumbu ke-KANAN arah drift
  const vy = -ux;
  const X0 = res.snapX[i0];
  const X1 = res.snapX[i1];
  const Y0 = res.snapY[i0];
  const Y1 = res.snapY[i1];
  const S0 = res.snapStranded[i0];
  const S1 = res.snapStranded[i1];
  let suMin = Infinity;
  let suMax = -Infinity;
  let svMin = Infinity;
  let svMax = -Infinity;
  for (let i = 0; i < n; i++) {
    let x: number;
    let y: number;
    if (S0[i] > 0 || S1[i] > 0 || f <= 0) {
      // terdampar sekarang / mencapai pantai berikutnya / tepat pada snapshot —
      // persis logika penggambaran partikel di canvas (tidak diinterpolasi
      // melewati pantai) agar kotak selalu cocok dengan titik yang terlihat
      x = X0[i];
      y = Y0[i];
    } else {
      x = X0[i] * (1 - f) + X1[i] * f;
      y = Y0[i] * (1 - f) + Y1[i] * f;
    }
    const su = x * ux + y * uy;
    const sv = x * vx + y * vy;
    if (su < suMin) suMin = su;
    if (su > suMax) suMax = su;
    if (sv < svMin) svMin = sv;
    if (sv > svMax) svMax = sv;
  }
  if (!Number.isFinite(suMin) || !Number.isFinite(svMin)) return null;
  // persegi bersekat terkecil yang memuat SEMUA partikel + margin kecil
  const spanU = suMax - suMin;
  const spanV = svMax - svMin;
  const sideNm = Math.max(0.5, Math.max(spanU, spanV) * 1.06 + 0.1);
  const half = sideNm / 2;
  const su0 = (suMin + suMax) / 2;
  const sv0 = (svMin + svMax) / 2;
  const corner = (su: number, sv: number): [number, number] =>
    offsetToLatLon(res.datumLat, res.datumLon, su * ux + sv * vx, su * uy + sv * vy);
  const [centerLat, centerLon] = offsetToLatLon(res.datumLat, res.datumLon, su0 * ux + sv0 * vx, su0 * uy + sv0 * vy);
  return {
    corners: {
      A: corner(su0 + half, sv0 - half),
      B: corner(su0 + half, sv0 + half),
      C: corner(su0 - half, sv0 + half),
      D: corner(su0 - half, sv0 - half),
    },
    sideNm,
    centerLat,
    centerLon,
    bearingDeg,
  };
}

// Cache data batas KANSAR per proses browser — sekali fetch, dipakai toggle berulang.
let kansarCache: FeatureCollection | null = null;
async function ensureKansarData(): Promise<FeatureCollection | null> {
  if (kansarCache) return kansarCache;
  const res = await fetch('/api/kansar-boundaries');
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  kansarCache = (await res.json()) as FeatureCollection;
  return kansarCache;
}

interface Props {
  result: McResult | null;
  layers: McLayerConfig;
  onTimeIndexChange?: (idx: number) => void;
}

export default function MCMap({ result, layers, onTimeIndexChange }: Props) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const { ref: wrapRef, isFullscreen: isFullscreen, toggle: toggleFullscreen } = useFullscreen<HTMLDivElement>();
  const mapRef = useRef<L.Map | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  // label ujung skala legenda warna partikel (diperbarui langsung tiap frame
  // oleh drawParticles via ref — tanpa memicu re-render React per frame)
  const legendMaxRef = useRef<HTMLSpanElement | null>(null);
  // label persentase survivor per pita warna (7 pita, di-update langsung via ref)
  const bandPctRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const contoursRef = useRef<L.LayerGroup | null>(null);
  const trackRef = useRef<L.LayerGroup | null>(null);
  const markerRef = useRef<L.LayerGroup | null>(null);
  const vectorsRef = useRef<L.LayerGroup | null>(null);
  const liveRef = useRef<L.LayerGroup | null>(null);
  const officesRef = useRef<L.LayerGroup | null>(null);
  const kansarRef = useRef<L.LayerGroup | null>(null);
  // updater vektor drift langsung (didaftarkan efek, dipanggil loop animasi/slider)
  const liveUpdateRef = useRef<((fIdx: number) => void) | null>(null);
  const [timeIdx, setTimeIdx] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(3); // jam simulasi per detik
  const [loop, setLoop] = useState(true);
  const [recording, setRecording] = useState(false);
  const timeRef = useRef(0); // indeks waktu mengambang (jam sejak snapshot pertama)
  const rafRef = useRef<number>(0);

  const resizeCanvas = useCallback((): void => {
    const canvas = canvasRef.current;
    const el = containerRef.current;
    if (!canvas || !el) return;
    const w = el.clientWidth;
    const h = el.clientHeight;
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
  }, []);


  // ---- gambar partikel (warna kontur) di canvas ----------------------------
  const drawParticles = useCallback((): void => {
    const canvas = canvasRef.current;
    const map = mapRef.current;
    const res = result;
    if (!canvas || !map || !res) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    // indeks waktu PECAHAN (jam sejak snapshot pertama): posisi partikel
    // diinterpolasi linier antara dua snapshot per jam → gerakan halus yang
    // mengikuti hasil integrasi drift arus+angin, bukan lompatan per jam.
    const fIdx = Math.max(0, Math.min(res.snapX.length - 1, timeRef.current));
    const idx = Math.floor(fIdx);
    const idxNext = Math.min(res.snapX.length - 1, idx + 1);
    const frac = fIdx - idx;

    // heatmap POC DIHAPUS (permintaan 2026-11-25): blob gradasi biru→merah
    // itu statis (grid POC akhir, tidak bergerak saat animasi) — oleh user
    // disebut "bayangan partikel" dan diminta dihapus. Hanya partikel yang
    // digambar di canvas kini.
    if (!layers.showParticles) return;
    const count = Math.min(layers.particleCount, res.snapX[idx].length);

    // pusat sebaran AKTIF (interpolasi antar header per jam) — acuan warna
    // kontur: jarak tiap partikel ke titik ini menentukan pita warnanya.
    const maxHdr = res.headers.length - 1;
    const h0 = res.headers[Math.min(idx, maxHdr)];
    const h1 = res.headers[Math.min(idxNext, maxHdr)];
    const cxAktif = h0.cx * (1 - frac) + h1.cx * frac;
    const cyAktif = h0.cy * (1 - frac) + h1.cy * frac;

    // PASS 1 — posisi (offset NM, aturan stranded SAMA dengan kotak & canvas)
    // + jarak ke pusat aktif; cari jarak maksimum partikel TERLIHAT sebagai
    // skala pita kontur frame ini (seluruh palet selalu terpakai).
    ensureScratch(count);
    let dMax = 0;
    for (let i = 0; i < count; i++) {
      let x: number;
      let y: number;
      if (res.snapStranded[idx][i] > 0 || res.snapStranded[idxNext][i] > 0 || frac <= 0) {
        // terdampar sekarang, atau mencapai pantai pada snapshot berikutnya —
        // berhenti di posisi snapshot aktif (tidak diinterpolasi melewati pantai)
        x = res.snapX[idx][i];
        y = res.snapY[idx][i];
      } else {
        x = res.snapX[idx][i] * (1 - frac) + res.snapX[idxNext][i] * frac;
        y = res.snapY[idx][i] * (1 - frac) + res.snapY[idxNext][i] * frac;
      }
      scratchXBuf[i] = x;
      scratchYBuf[i] = y;
      const dx = x - cxAktif;
      const dy = y - cyAktif;
      const d = Math.sqrt(dx * dx + dy * dy);
      scratchDBuf[i] = d;
      if (d > dMax) dMax = d;
    }
    // legenda: nilai ujung skala diperbarui langsung via ref (tanpa re-render)
    if (legendMaxRef.current) legendMaxRef.current.textContent = `${dMax.toFixed(1)} NM`;

    // persentase survivor per pita warna (permintaan user 2026-11-25): semua
    // partikel TERLIHAT dikelaskan ke pita jaraknya — stranded ikut dihitung
    // (mereka tetap survivor, posisinya pun punya jarak ke pusat). Di-update
    // langsung via ref per band — tanpa re-render React per frame.
    bandCountBuf.fill(0, 0, BAND_COUNT);
    for (let i = 0; i < count; i++) bandCountBuf[contourBandIndex(scratchDBuf[i], dMax)]++;
    for (let b = 0; b < BAND_COUNT; b++) {
      const el = bandPctRefs.current[b];
      if (!el) continue;
      const pct = count > 0 ? (bandCountBuf[b] / count) * 100 : 0;
      el.textContent = pct > 0 && pct < 1 ? '<1%' : `${Math.round(pct)}%`;
    }

    // trail: posisi 3 snapshot sebelumnya dengan alpha memudar (saat animasi),
    // warna mengikuti pita kontur jarak snapshot tersebut pada skala frame ini
    if (playing) {
      for (let trail = 3; trail >= 1; trail--) {
        const ti = Math.max(0, idx - trail);
        if (ti === idx) continue;
        for (let i = 0; i < count; i++) {
          if (res.snapStranded[ti][i]) continue;
          const tx = res.snapX[ti][i];
          const ty = res.snapY[ti][i];
          const tdx = tx - cxAktif;
          const tdy = ty - cyAktif;
          ctx.globalAlpha = 0.16 / trail;
          ctx.fillStyle = CONTOUR_BAND_COLORS[contourBandIndex(Math.sqrt(tdx * tdx + tdy * tdy), dMax)];
          const p = map.latLngToLayerPoint([res.datumLat + ty / 60, res.datumLon + tx / 60]);
          ctx.fillRect(p.x - 1, p.y - 1, 2, 2);
        }
      }
    }

    // Titik partikel SOLID 100% (permintaan user 2026-11-25 — dulu 50%, lalu
    // warna pita biru/cyan tampak tenggelam di warna laut sehingga partikel
    // terasa "hilang") dengan WARNA KONTUR: pita jarak dari pusat sebaran
    // aktif — biru pusat → merah tepi. Partikel terdampar tetap kotak amber
    // (sudah ashore). Canvas berada DI BAWAH pane vektor Leaflet sehingga
    // kotak search area, kontur, vektor drift dan datum tetap terlihat.
    ctx.globalAlpha = 1;
    for (let i = 0; i < count; i++) {
      const lat = res.datumLat + scratchYBuf[i] / 60;
      const lon = res.datumLon + scratchXBuf[i] / 60;
      const p = map.latLngToLayerPoint([lat, lon]);
      if (res.snapStranded[idx][i] > 0) {
        ctx.fillStyle = '#b45309';
        ctx.fillRect(p.x - 2, p.y - 2, 4, 4);
      } else {
        ctx.fillStyle = CONTOUR_BAND_COLORS[contourBandIndex(scratchDBuf[i], dMax)];
        ctx.beginPath();
        ctx.arc(p.x, p.y, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }, [result, layers.showParticles, layers.particleCount, playing]);

  const drawRef = useRef<(() => void) | null>(null);
  useEffect(() => {
    drawRef.current = drawParticles;
  }, [drawParticles]);

  // ---- inisialisasi peta (sekali) ------------------------------------------
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const map = L.map(containerRef.current, {
      center: [-6.1, 112.3],
      zoom: 8,
      attributionControl: true,
      zoomControl: true,
      preferCanvas: true,
    });
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 18,
      attribution: '&copy; OpenStreetMap contributors',
      crossOrigin: true,
    }).addTo(map);
    contoursRef.current = L.layerGroup().addTo(map);
    trackRef.current = L.layerGroup().addTo(map);
    markerRef.current = L.layerGroup().addTo(map);
    vectorsRef.current = L.layerGroup().addTo(map);
    liveRef.current = L.layerGroup().addTo(map);
    officesRef.current = L.layerGroup().addTo(map);
    kansarRef.current = L.layerGroup().addTo(map);
    // PANE KHUSUS canvas partikel — ANAK mapPane dengan z 350: di atas tile
    // (tilePane 200), di bawah vektor/area (overlayPane 400) & label sudut
    // (markerPane 600). Dulu canvas = SAUDARA mapPane (z-index 350 < 400)
    // sehingga SELURUH peta menggambar di atasnya — partikel/heatmap tak
    // pernah terlihat (akar masalah "partikel tidak bergerak", 2026-11-25).
    const particlePane = map.createPane('mcParticles');
    particlePane.style.zIndex = '350';
    particlePane.style.pointerEvents = 'none';
    if (canvasRef.current) particlePane.appendChild(canvasRef.current);
    mapRef.current = map;
    // sinkronkan ukuran canvas dengan container peta
    const resize = (): void => {
      resizeCanvas();
      drawRef.current?.();
    };
    map.on('move zoom resize viewreset', resize);
    setTimeout(resize, 80);
    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, [resizeCanvas]);

  // ---- invalidateSize saat container berubah ukuran -------------------------
  // Dulu: peta digambar sekali saat init; begitu layout berubah (panel hasil
  // muncul, layar penuh) Leaflet memakai ukuran lama → ubin berhenti & peta
  // tampak "hilang". ResizeObserver memaksa Leaflet hitung ulang selalu.
  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => {
      mapRef.current?.invalidateSize({ animate: false });
      drawRef.current?.();
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // layar penuh: ukuran berubah besar — invalidate beberapa kali (transisi UA)
  useEffect(() => {
    if (!isFullscreen) return;
    const t1 = setTimeout(() => {
      resizeCanvas();
      mapRef.current?.invalidateSize({ animate: false });
      drawRef.current?.();
    }, 120);
    const t2 = setTimeout(() => mapRef.current?.invalidateSize({ animate: false }), 450);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [isFullscreen, resizeCanvas]);

  // redraw saat layers/hasil berubah — slider & animasi menggambar sendiri
  // via onSlider/rAF (dulu timeIdx ikut dep sehingga tiap frame animasi
  // menggambar 2× — boros dengan 20 ribu partikel).
  useEffect(() => {
    drawParticles();
  }, [drawParticles]);

  // ---- layer Kantor SAR + Kantor Pusat Basarnas -----------------------------
  useEffect(() => {
    const group = officesRef.current;
    if (!group) return;
    group.clearLayers();
    if (!layers.showOffices) return;
    for (const office of SAR_OFFICES) {
      const marker = L.circleMarker([office.lat, office.lng], {
        radius: office.category === 'kantor-pusat' ? 7 : 5.5,
        color: '#ffffff',
        weight: 1,
        fillColor: FACILITY_LAYER_COLORS[office.category],
        fillOpacity: 0.9,
      });
      marker.bindTooltip(facilityTooltip(office), { direction: 'top', offset: [0, -4] });
      group.addLayer(marker);
    }
  }, [layers.showOffices]);

  // ---- layer Batas wilayah KANSAR (lazy fetch, cache per browser) -----------
  useEffect(() => {
    const group = kansarRef.current;
    if (!group) return;
    if (!layers.showKansar) {
      group.clearLayers();
      return;
    }
    let cancelled = false;
    void (async () => {
      try {
        const data = await ensureKansarData();
        if (cancelled || !data || !group) return;
        group.clearLayers();
        L.geoJSON(data, {
          style: () => ({
            color: '#92400e',
            weight: 1.5,
            opacity: 0.8,
            dashArray: '5 4',
            fillColor: '#f59e0b',
            fillOpacity: 0.05,
          }),
          onEachFeature: (feature, layer) => {
            const name = (feature?.properties?.kansar ?? '') as string;
            const path = layer as unknown as L.Path;
            path.bindTooltip(`Batas wilayah KANSAR ${name}`, { sticky: true });
            path.on('mouseout', () => path.closeTooltip());
          },
        }).addTo(group);
      } catch {
        // data gagal dimuat — layer tetap tidak aktif, checkbox bisa dicoba lagi
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [layers.showKansar]);

  // ---- kontur & marker & track & vektor (Leaflet vector layers) -------------
  useEffect(() => {
    const lg = contoursRef.current;
    const tg = trackRef.current;
    const mg = markerRef.current;
    const vg = vectorsRef.current;
    const map = mapRef.current;
    const res = result;
    if (!lg || !tg || !mg || !vg || !map || !res) return;
    lg.clearLayers();
    tg.clearLayers();
    mg.clearLayers();
    vg.clearLayers();

    // BAYANGAN STATIS DIHAPUS (permintaan 2026-11-25): kontur "Area snapshot"
    // & "Area envelope" (ring biru/orange/merah per horizon) tidak bergerak
    // saat animasi — tidak digambar lagi di peta. Data kontur tetap dihitung
    // engine untuk panel hasil & laporan; hanya render peta yang dihapus.
    if (layers.showLevels) {
      for (const lv of res.contourLevels) {
        for (const ring of lv.rings) {
          if (ring.pts.length < 8) continue;
          L.polyline(
            ring.pts.map(([lat, lon]) => [lat, lon] as [number, number]),
            { color: '#334155', opacity: 0.5, weight: 1, dashArray: lv.levelPct === 50 ? '2 3' : undefined },
          ).addTo(lg);
        }
      }
    }
    // lintasan pusat sebaran T_distress → T_end + penanda horizon
    if (layers.showTrack && res.headers.length > 1) {
      const latlngs = res.headers.map((h) => [res.datumLat + h.cy / 60, res.datumLon + h.cx / 60] as [number, number]);
      L.polyline(latlngs, { color: '#059669', weight: 2, dashArray: '1 3' }).addTo(tg);
      const marks = [res.tDatumMs, res.tDatumMs + 24 * 3600e3, res.tDatumMs + 48 * 3600e3, res.tDatumMs + 72 * 3600e3];
      for (const h of res.headers) {
        if (marks.includes(h.t)) {
          L.circleMarker([res.datumLat + h.cy / 60, res.datumLon + h.cx / 60], {
            radius: 4,
            color: '#059669',
            fillOpacity: 0.9,
          })
            .addTo(tg)
            .bindTooltip(`Pusat sebaran ${fmtTw(h.t)}`);
        }
      }
    }
    // datum marker
    L.circleMarker([res.datumLat, res.datumLon], {
      radius: 6,
      color: '#dc2626',
      fillOpacity: 1,
      fillColor: '#dc2626',
    })
      .addTo(mg)
      .bindTooltip(`Datum ${res.datumLat.toFixed(4)}, ${res.datumLon.toFixed(4)}`);

    // ---- vektor drift (hanya yang benar-benar dihasilkan simulasi) ----------
    // LKP(datum) → pusat sebaran pada T_datum (emerald) dan per horizon
    // (biru/amber/merah). Pergeseran < 0,05 NM → tidak digambar (tanpa vektor
    // buatan); warna berbeda antar vektor + mata panah + tooltip arah/jarak.
    if (layers.showVectors) {
      const addVector = (targetLat: number, targetLon: number, color: string, label: string): void => {
        const distNm = haversineNm(res.datumLat, res.datumLon, targetLat, targetLon);
        if (distNm < 0.05) return; // tidak ada pergeseran berarti — bukan vektor
        const dLat = targetLat - res.datumLat;
        const dLon = targetLon - res.datumLon;
        const bearing = ((Math.atan2(dLon * Math.cos((res.datumLat * Math.PI) / 180), dLat) * 180) / Math.PI + 360) % 360;
        L.polyline([[res.datumLat, res.datumLon], [targetLat, targetLon]], {
          color,
          weight: 3,
          opacity: 0.95,
        })
          .addTo(vg)
          .bindTooltip(`${label} — arah ${bearing.toFixed(0)}° · jarak ${distNm.toFixed(1)} NM`, { sticky: true });
        L.marker([targetLat, targetLon], {
          icon: L.divIcon({
            className: styles.mcVectorArrow,
            html: `<div style="transform:rotate(${bearing.toFixed(1)}deg);width:0;height:0;border-left:6px solid transparent;border-right:6px solid transparent;border-bottom:12px solid ${color};"></div>`,
            iconSize: [12, 12],
            iconAnchor: [6, 6],
          }),
          interactive: false,
        }).addTo(vg);
      };
      const hd = res.headers.find((h) => h.t === res.tDatumMs);
      if (hd) {
        addVector(res.datumLat + hd.cy / 60, res.datumLon + hd.cx / 60, '#059669', 'Vektor drift ke T_datum');
      }
      for (const h of res.horizons) {
        addVector(
          h.centerLat,
          h.centerLon,
          HORIZON_COLORS[h.hours] ?? '#7c3aed',
          `Vektor drift Hari ${h.hours / 24} (+${h.hours} j)`,
        );
      }
    }

    // fit bounds sekali setelah result baru — mengikuti sebaran partikel
    // AKTUAL pada snapshot terakhir (kotak search area kini mengikuti
    // partikel; kontur statis sudah dihapus dari peta)
    const pts: [number, number][] = [[res.datumLat, res.datumLon]];
    const fullBox = computeParticleBox(res, res.snapX.length - 1, res.snapX[0]?.length ?? 0);
    if (fullBox) for (const k of ['A', 'B', 'C', 'D'] as const) pts.push(fullBox.corners[k]);
    if (pts.length > 1) map.fitBounds(L.latLngBounds(pts), { padding: [30, 30] });
  }, [result, layers.showLevels, layers.showTrack, layers.showVectors]);

  // ---- vektor drift LANGSUNG + kotak search area LANGSUNG — bergerak -------
  // Datum/LKP → pusat sebaran pada waktu aktif (interpolasi antar header per
  // jam): saat "Putar" dipencet, garis + mata panah tumbuh mengikuti hasil
  // hitungan drift arus & angin — bukan garis statis. Kotak search area +
  // label sudut A–D ikut bergerak dan kini dihitung dari SEBARAN PARTIKEL
  // AKTUAL (computeParticleBox): semua partikel SELALU di dalam kotak, sisi
  // tumbuh mengikuti lebarnya awan partikel, pusat mengikuti drift. Keduanya
  // diperbarui tiap frame oleh loop animasi/slider.
  useEffect(() => {
    const lg = liveRef.current;
    const res = result;
    if (!lg) return;
    liveUpdateRef.current = null;
    lg.clearLayers();
    if (!res) return;

    const line = L.polyline([], { color: '#b91c1c', weight: 3, opacity: 0.95 })
      .addTo(lg)
      .bindTooltip('', { sticky: true });
    const dot = L.circleMarker([res.datumLat, res.datumLon], {
      radius: 4,
      color: '#b91c1c',
      weight: 2,
      fillColor: '#fef2f2',
      fillOpacity: 0.95,
    }).addTo(lg);
    const arrow = L.marker([res.datumLat, res.datumLon], {
      icon: L.divIcon({ className: styles.mcVectorArrow, html: '', iconSize: [12, 12], iconAnchor: [6, 6] }),
      interactive: false,
    }).addTo(lg);

    // kotak search area live + label sudut (bila layer aktif)
    const cornerNames: Record<'A' | 'B' | 'C' | 'D', string> = {
      A: 'Sudut A — depan kiri (arah drift)',
      B: 'Sudut B — depan kanan',
      C: 'Sudut C — belakang kanan',
      D: 'Sudut D — belakang kiri',
    };
    const showBox = layers.showSearchBox;
    const boxPoly = showBox
      ? L.polygon([], {
          color: '#0f172a',
          weight: 2.5,
          opacity: 0.95,
          fillColor: '#0f172a',
          fillOpacity: 0.02,
        })
          .addTo(lg)
          .bindTooltip('', { sticky: true })
      : null;
    const boxMarkers: Partial<Record<'A' | 'B' | 'C' | 'D', L.Marker>> = {};
    if (showBox && boxPoly) {
      for (const k of ['A', 'B', 'C', 'D'] as const) {
        boxMarkers[k] = L.marker([res.datumLat, res.datumLon], {
          icon: L.divIcon({
            className: styles.mcCornerLabel,
            html: `<span>${k}</span>`,
            iconSize: [22, 22],
            iconAnchor: [11, 11],
          }),
        })
          .addTo(lg)
          .bindTooltip(`${cornerNames[k]}`, { direction: 'top', offset: [0, -10] });
      }
    }
    let lastBoxHour = -1;

    const update = (fIdx: number): void => {
      const max = res.headers.length - 1;
      const i0 = Math.max(0, Math.min(max, Math.floor(fIdx)));
      const i1 = Math.min(max, i0 + 1);
      const f = Math.max(0, Math.min(1, fIdx - i0));
      const cx = res.headers[i0].cx * (1 - f) + res.headers[i1].cx * f;
      const cy = res.headers[i0].cy * (1 - f) + res.headers[i1].cy * f;
      const tNow = res.headers[i0].t * (1 - f) + res.headers[i1].t * f;
      const [tLat, tLon] = offsetToLatLon(res.datumLat, res.datumLon, cx, cy);

      // ---- vektor drift live (datum → pusat sebaran aktif) ----------------
      const distNm = haversineNm(res.datumLat, res.datumLon, tLat, tLon);
      dot.setLatLng([tLat, tLon]);
      if (distNm < 0.05) {
        line.setLatLngs([]);
        line.setTooltipContent('');
        arrow.setLatLng([tLat, tLon]);
        arrow.setIcon(L.divIcon({ className: styles.mcVectorArrow, html: '', iconSize: [12, 12], iconAnchor: [6, 6] }));
      } else {
        const dLat = tLat - res.datumLat;
        const dLon = tLon - res.datumLon;
        const bearing = ((Math.atan2(dLon * Math.cos((res.datumLat * Math.PI) / 180), dLat) * 180) / Math.PI + 360) % 360;
        line.setLatLngs([[res.datumLat, res.datumLon], [tLat, tLon]]);
        line.setTooltipContent(
          `Vektor drift @ ${fmtTw(tNow)} — arah ${bearing.toFixed(0)}° · jarak ${distNm.toFixed(1)} NM`,
        );
        arrow.setLatLng([tLat, tLon]);
        arrow.setIcon(
          L.divIcon({
            className: styles.mcVectorArrow,
            html: `<div style="transform:rotate(${bearing.toFixed(1)}deg);width:0;height:0;border-left:6px solid transparent;border-right:6px solid transparent;border-bottom:12px solid #b91c1c;"></div>`,
            iconSize: [12, 12],
            iconAnchor: [6, 6],
          }),
        );
      }

      // ---- kotak search area live: dari SEBARAN PARTIKEL AKTUAL ----------
      // Semua partikel (interpolasi antar snapshot per jam + aturan stranded
      // sama persis dengan canvas) diproyeksikan ke sumbu drift → persegi
      // bersekat terkecil yang memuat SEMUA partikel + margin. Kotak
      // otomatis mengikuti awan partikel & tumbuh bersamaannya.
      if (boxPoly) {
        const snapIdx = Math.max(0, Math.min(res.snapX.length - 1, Math.floor(fIdx)));
        const count = Math.min(layers.particleCount, res.snapX[snapIdx]?.length ?? 0);
        const live = computeParticleBox(res, fIdx, count);
        if (live) {
          const c = live.corners;
          boxPoly.setLatLngs([c.A, c.B, c.C, c.D]);
          for (const k of ['A', 'B', 'C', 'D'] as const) boxMarkers[k]?.setLatLng(c[k]);
          const hourTick = Math.round(fIdx);
          if (hourTick !== lastBoxHour) {
            lastBoxHour = hourTick;
            boxPoly.setTooltipContent(
              `Kotak search area (mengikuti partikel) @ ${fmtTw(tNow)} — sisi ${live.sideNm.toFixed(1)} NM × ${live.sideNm.toFixed(1)} NM ` +
                `· SEMUA partikel di dalam kotak · pusat ${fmtDms(live.centerLat, true)} ${fmtDms(live.centerLon, false)} ` +
                `· orientasi searah drift ${live.bearingDeg.toFixed(0)}° · sudut A→B→C→D searah jarum jam`,
            );
          }
        }
      }
    };
    liveUpdateRef.current = update;
    update(timeRef.current);
  }, [result, layers.showVectors, layers.showSearchBox, layers.particleCount]);

  // ---- animasi --------------------------------------------------------------
  useEffect(() => {
    if (!result) return;
    // lastTs di-prime pada frame pertama. Dulu di-nol-kan setiap toggle sehingga
    // dt frame pertama raksasa: Loop ON → waktu melompat balik ke 0 (klik
    // "Putar" selalu mulai dari awal), Loop OFF → langsung lompat ke akhir &
    // berhenti — keduanya tampak "animasi jalan tapi partikel tak bergerak".
    let lastTs: number | null = null;
    const step = (ts: number): void => {
      rafRef.current = requestAnimationFrame(step);
      if (!playing || lastTs === null) {
        lastTs = ts;
        return;
      }
      // clamp spike (tab background/rAF tertunda) maks 0,25 s per frame
      const dtHours = Math.min(0.25, (ts - lastTs) / 1000) * speed;
      lastTs = ts;
      let next = timeRef.current + dtHours;
      const max = result.snapX.length - 1;
      if (next >= max) {
        if (loop) next = 0;
        else {
          next = max;
          setPlaying(false);
        }
      }
      timeRef.current = next;
      setTimeIdx(next);
      onTimeIndexChange?.(Math.floor(next));
      drawRef.current?.();
      liveUpdateRef.current?.(next);
    };
    rafRef.current = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafRef.current);
    // catatan: prefers-reduced-motion hanya membuat animasi TIDAK autoplay
    // (state awal memang jeda) — klik "Putar" eksplisit dari user tetap
    // dihormati; dulu efek ini memaksa berhenti sehingga tombol terasa mati.
  }, [playing, speed, loop, result]);

  const onSlider = (v: number): void => {
    timeRef.current = v;
    setTimeIdx(v);
    onTimeIndexChange?.(v);
    drawRef.current?.();
    liveUpdateRef.current?.(v);
  };

  // ---- hasil BARU: pemutar di-reset ke t=0 lalu AUTO-PUTAR -------------------
  // Dulu timeRef (dan playing) dibawa dari simulasi sebelumnya: klik "Putar"
  // pada hasil baru memakai posisi akhir lama → frame pertama langsung mentok
  // max → berhenti seketika — inilah "animasi di klik putar tapi tidak ada
  // yang bergerak". Kini setiap hasil baru mulai dari awal dan LANGSUNG
  // DIPUTAR (kecuali prefers-reduced-motion — hormati preferensi aksesibilitas
  // untuk autoplay; user tetap bisa menekan Putar manual). Ini menghormati
  // niat user yang menekan "Putar" saat simulasi masih berjalan: begitu hasil
  // siap, animasi langsung hidup tanpa klik ulang.
  useEffect(() => {
    if (!result) {
      timeRef.current = 0;
      setTimeIdx(0);
      setPlaying(false);
      return;
    }
    const rm =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    timeRef.current = 0;
    setTimeIdx(0);
    setPlaying(!rm);
    drawRef.current?.();
    liveUpdateRef.current?.(0);
  }, [result]);

  // ---- tombol Putar pintar: sudah di ujung → mulai lagi dari 0 --------------
  // Dulu: klik "Putar" saat waktu sudah di max (Loop OFF habis memutar, atau
  // slider digeser mentok ujung) → frame pertama rAF langsung setPlaying(false)
  // → tombol mati tanpa gerakan apa pun. Kini restart dari awal, mengikuti
  // kebiasaan pemutar media.
  const togglePlay = (): void => {
    if (!result) return; // kontrol disabled saat hasil belum ada — jaga-jaga
    const max = result.snapX.length - 1;
    if (!playing && max > 0 && timeRef.current >= max - 1e-6) onSlider(0);
    setPlaying(!playing);
  };

  // ---- ekspor animasi -------------------------------------------------------
  const recordWebm = (): void => {
    const canvas = canvasRef.current;
    if (!canvas || typeof MediaRecorder === 'undefined') return;
    const stream = canvas.captureStream(30);
    const chunks: Blob[] = [];
    const rec = new MediaRecorder(stream, { mimeType: 'video/webm' });
    rec.ondataavailable = (e) => {
      if (e.data.size > 0) chunks.push(e.data);
    };
    rec.onstop = () => {
      const blob = new Blob(chunks, { type: 'video/webm' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'montecarlo_animasi.webm';
      a.click();
      setRecording(false);
    };
    setRecording(true);
    rec.start();
    timeRef.current = 0;
    setPlaying(true);
    const max = result ? result.snapX.length - 1 : 0;
    const stopWhenDone = (): void => {
      if (timeRef.current >= max - 0.05) {
        setTimeout(() => rec.stop(), 400);
        return;
      }
      requestAnimationFrame(stopWhenDone);
    };
    requestAnimationFrame(stopWhenDone);
  };

  const exportPngSequence = (): void => {
    if (!result) return;
    for (let i = 0; i < result.snapX.length; i += 6) {
      setTimeout(() => {
        timeRef.current = i;
        setTimeIdx(i);
        liveUpdateRef.current?.(i);
        setTimeout(() => {
          const canvas = canvasRef.current;
          if (!canvas) return;
          drawRef.current?.();
          const a = document.createElement('a');
          a.href = canvas.toDataURL('image/png');
          a.download = `mc_frame_${String(i).padStart(3, '0')}.png`;
          a.click();
        }, 150);
      }, i * 80);
    }
  };

  // label waktu aktif (format Basarnas) + fase
  const maxIdx = result ? result.snapX.length - 1 : 0;
  const curIdx = Math.min(maxIdx, Math.round(timeIdx));
  const activeTime = result ? result.headers[curIdx].t : 0;
  const phase = result ? (activeTime <= result.tDatumMs ? 'Sampai datum time' : 'Prediksi') : '';

  return (
    <div ref={wrapRef} className={`${styles.mcMapWrap} ${isFullscreen ? styles.mcMapWrapFs : ''}`}>
      <div ref={containerRef} className={styles.mcMapCanvas}>
        <canvas ref={canvasRef} className={styles.mcMapOverlay} />
        {/* Legenda warna partikel "efek kontur": bar 7 pita biru→merah +
            skala jarak dari pusat sebaran (ujung kanan diperbarui tiap frame
            via legendMaxRef) + persentase survivor per pita warna (di-update
            tiap frame via bandPctRefs). Overlay non-interaktif di atas peta. */}
        {result && layers.showParticles && (
          <div className={styles.mcColorLegend} aria-hidden="true">
            <span className={styles.mcColorLegendTitle}>Jarak dari pusat sebaran</span>
            <span className={styles.mcColorLegendBar}>
              {CONTOUR_BAND_COLORS.map((c) => (
                <i key={c} style={{ background: c }} />
              ))}
            </span>
            <span className={styles.mcColorLegendScale}>
              <span>pusat · 0 NM</span>
              <span ref={legendMaxRef}>0 NM</span>
            </span>
            <span className={styles.mcColorLegendTitle}>Persentase survivor</span>
            <span className={styles.mcColorLegendRows}>
              {CONTOUR_BAND_COLORS.map((c, b) => (
                <span key={c} className={styles.mcColorLegendRow}>
                  <i style={{ background: c }} />
                  <span
                    ref={(el) => {
                      bandPctRefs.current[b] = el;
                    }}
                  >
                    0%
                  </span>
                </span>
              ))}
            </span>
          </div>
        )}
      </div>
      <div className={styles.mcMapControls}>
        <button
          type="button"
          className={`${styles.mcBtn} ${styles.mcBtnSmall}`}
          onClick={togglePlay}
          disabled={!result}
          title={
            !result
              ? 'Jalankan simulasi dulu — animasi aktif otomatis begitu hasil tersedia'
              : 'Putar/jeda animasi drift per jam (sudah di ujung → mulai lagi dari awal)'
          }
        >
          {playing ? 'Jeda' : 'Putar'}
        </button>
        <button type="button" className={`${styles.mcBtn} ${styles.mcBtnSmall}`} onClick={() => onSlider(Math.max(0, curIdx - 1))} disabled={!result} title={!result ? 'Jalankan simulasi dulu' : 'Mundur 1 jam'}>
          -1 jam
        </button>
        <button type="button" className={`${styles.mcBtn} ${styles.mcBtnSmall}`} onClick={() => onSlider(Math.min(maxIdx, curIdx + 1))} disabled={!result} title={!result ? 'Jalankan simulasi dulu' : 'Maju 1 jam'}>
          +1 jam
        </button>
        <label className={styles.mcInline}>
          Kecepatan
          <select value={speed} onChange={(e) => setSpeed(Number(e.target.value))} disabled={!result} className={`${styles.mcSelect} ${styles.mcSelectSmall}`}>
            <option value={1}>1 j/s</option>
            <option value={3}>3 j/s</option>
            <option value={6}>6 j/s</option>
            <option value={12}>12 j/s</option>
          </select>
        </label>
        <label className={styles.mcInline}>
          <input type="checkbox" checked={loop} onChange={(e) => setLoop(e.target.checked)} /> Loop
        </label>
        {phase && (
          <span className={`${styles.mcPhase}`} title="Fase animasi & waktu aktif (format Basarnas)">
            {phase} · {fmtBasarnas(activeTime)} · {fmtTwZ(activeTime)}
          </span>
        )}
        <span className={styles.mcSpacer} />
        <button
          type="button"
          className={`${styles.mcBtn} ${styles.mcBtnSmall}`}
          onClick={toggleFullscreen}
          title={isFullscreen ? 'Keluar layar penuh (Esc)' : 'Layar penuh peta (kontrol & slider tetap tampil)'}
        >
          {isFullscreen ? 'Keluar layar penuh' : 'Layar penuh'}
        </button>
        <button type="button" className={`${styles.mcBtn} ${styles.mcBtnSmall}`} onClick={recordWebm} disabled={!result || recording}>
          {recording ? 'Merekam…' : 'Rekam WebM'}
        </button>
        <button type="button" className={`${styles.mcBtn} ${styles.mcBtnSmall}`} onClick={exportPngSequence} disabled={!result}>
          PNG per jam
        </button>
      </div>
      <input
        type="range"
        min={0}
        max={maxIdx}
        value={curIdx}
        onChange={(e) => onSlider(Number(e.target.value))}
        className={styles.mcSlider}
        disabled={!result}
        aria-label="Slider waktu simulasi drift per jam"
      />
      <div className={styles.mcSliderLabels}>
        {result && result.headers.length > 0 ? (
          <>
            <span>T_distress {fmtTw(result.headers[0].t)}</span>
            <span>T_datum {fmtTw(result.tDatumMs)}</span>
            <span>T_end {fmtTw(result.headers[result.headers.length - 1].t)}</span>
          </>
        ) : (
          <>
            <span>T_distress</span>
            <span>T_datum</span>
            <span>T_end</span>
          </>
        )}
      </div>
    </div>
  );
}
