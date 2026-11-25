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
 * slider waktu, langkah per jam, label WIB/UTC; hormati prefers-reduced-motion
 * (mulai jeda). Ekspor WebM (MediaRecorder) + rangkaian PNG per jam.
 */

import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useCallback, useEffect, useRef, useState } from 'react';

import { fmtUtc } from '../geo';
import type { LatLonRing, McResult } from '../types';
import styles from '../styles/montecarlo.module.css';

export interface McLayerConfig {
  showParticles: boolean;
  showHeatmap: boolean;
  showEnvelope: boolean;
  showSnapshot: boolean;
  showLevels: boolean;
  showTrack: boolean;
  particleCount: number;
}

const HORIZON_COLORS: Record<number, string> = { 24: '#2563eb', 48: '#f59e0b', 72: '#dc2626' };

interface Props {
  result: McResult | null;
  layers: McLayerConfig;
  onTimeIndexChange?: (idx: number) => void;
}

export default function MCMap({ result, layers, onTimeIndexChange }: Props) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const contoursRef = useRef<L.LayerGroup | null>(null);
  const trackRef = useRef<L.LayerGroup | null>(null);
  const markerRef = useRef<L.LayerGroup | null>(null);
  const [timeIdx, setTimeIdx] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(3); // jam simulasi per detik
  const [loop, setLoop] = useState(true);
  const [recording, setRecording] = useState(false);
  const timeRef = useRef(0); // indeks waktu mengambang (jam sejak snapshot pertama)
  const rafRef = useRef<number>(0);
  const reducedMotion =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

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
    mapRef.current = map;
    // sinkronkan ukuran canvas dengan container peta
    const resize = (): void => {
      const canvas = canvasRef.current;
      const el = containerRef.current;
      if (!canvas || !el) return;
      canvas.width = el.clientWidth;
      canvas.height = el.clientHeight;
    };
    map.on('move zoom resize viewreset', () => {
      resize();
      drawRef.current?.();
    });
    setTimeout(() => {
      resize();
      drawRef.current?.();
    }, 80);
    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // ---- gambar partikel + heatmap di canvas ---------------------------------
  const drawParticles = useCallback((): void => {
    const canvas = canvasRef.current;
    const map = mapRef.current;
    const res = result;
    if (!canvas || !map || !res) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const idx = Math.min(res.snapX.length - 1, Math.floor(timeRef.current));

    // heatmap POC (grid horizon terbesar / envelope sesuai toggle)
    if (layers.showHeatmap) {
      const grid = layers.showEnvelope ? res.pocGridEnvelope : res.pocGrid;
      const cellLon = grid.cellDeg / Math.max(0.05, Math.cos(((grid.minLat + grid.ny * grid.cellDeg / 2) * Math.PI) / 180));
      for (let j = 0; j < grid.ny; j++) {
        for (let i = 0; i < grid.nx; i++) {
          const v = grid.poc[j * grid.nx + i];
          if (v <= 0.0005) continue;
          const lat = grid.minLat + (j + 0.5) * grid.cellDeg;
          const lon = grid.minLon + (i + 0.5) * cellLon;
          const p = map.latLngToContainerPoint([lat, lon]);
          const degPx = Math.abs(
            map.latLngToContainerPoint([lat + grid.cellDeg, lon]).y - p.y,
          );
          const size = Math.max(4, degPx);
          ctx.globalAlpha = Math.min(0.85, 0.15 + v * 3);
          ctx.fillStyle = `hsl(${230 - v * 200}, 85%, ${75 - v * 3}%)`;
          ctx.fillRect(p.x - size / 2, p.y - size / 2, size, size);
        }
      }
      ctx.globalAlpha = 1;
    }
    if (!layers.showParticles) return;
    const count = Math.min(layers.particleCount, res.snapX[idx].length);
    // trail: posisi 3 snapshot sebelumnya dengan alpha memudar (saat animasi)
    if (playing) {
      for (let trail = 3; trail >= 1; trail--) {
        const ti = Math.max(0, idx - trail);
        if (ti === idx) continue;
        ctx.globalAlpha = 0.16 / trail;
        ctx.fillStyle = '#1e293b';
        for (let i = 0; i < count; i++) {
          if (res.snapStranded[ti][i]) continue;
          const p = map.latLngToContainerPoint([
            res.datumLat + res.snapY[ti][i] / 60,
            res.datumLon + res.snapX[ti][i] / 60,
          ]);
          ctx.fillRect(p.x - 1, p.y - 1, 2, 2);
        }
      }
    }
    ctx.globalAlpha = 0.6;
    for (let i = 0; i < count; i++) {
      const lat = res.datumLat + res.snapY[idx][i] / 60;
      const lon = res.datumLon + res.snapX[idx][i] / 60;
      const p = map.latLngToContainerPoint([lat, lon]);
      if (res.snapStranded[idx][i]) {
        ctx.globalAlpha = 0.95;
        ctx.fillStyle = '#b45309';
        ctx.fillRect(p.x - 2, p.y - 2, 4, 4);
        ctx.globalAlpha = 0.6;
      } else {
        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.arc(p.x, p.y, 2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }, [result, layers.showParticles, layers.showHeatmap, layers.showEnvelope, playing]);

  const drawRef = useRef<(() => void) | null>(null);
  drawRef.current = drawParticles;

  // redraw saat slider/layers berubah
  useEffect(() => {
    drawParticles();
  }, [drawParticles, timeIdx, layers]);

  // ---- kontur & marker & track (Leaflet vector layers) ---------------------
  useEffect(() => {
    const lg = contoursRef.current;
    const tg = trackRef.current;
    const mg = markerRef.current;
    const map = mapRef.current;
    const res = result;
    if (!lg || !tg || !mg || !map || !res) return;
    lg.clearLayers();
    tg.clearLayers();
    mg.clearLayers();

    const addPoly = (poly: LatLonRing[], color: string, weight: number, fillOpacity: number, dash?: string): void => {
      const rings = poly.map((r) => r.pts.map(([lat, lon]) => [lat, lon] as [number, number]));
      L.polygon(rings, { color, weight, fillOpacity, dashArray: dash }).addTo(lg);
    };

    for (const c of res.contourEnvelope) {
      if (!layers.showEnvelope) continue;
      for (const poly of c.polygons) addPoly(poly, HORIZON_COLORS[c.hours] ?? '#7c3aed', 2, 0.08, '6 4');
    }
    for (const c of res.contourSnapshot) {
      if (!layers.showSnapshot) continue;
      for (const poly of c.polygons) addPoly(poly, HORIZON_COLORS[c.hours] ?? '#7c3aed', 2.5, 0.18);
    }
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
            .bindTooltip(`Pusat sebaran ${fmtUtc(h.t)}`);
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
    // fit bounds sekali setelah result baru
    const pts: [number, number][] = [];
    for (const c of res.contourEnvelope) {
      for (const poly of c.polygons) for (const ring of poly) for (const [la, lo] of ring.pts) pts.push([la, lo]);
    }
    pts.push([res.datumLat, res.datumLon]);
    if (pts.length > 1) map.fitBounds(L.latLngBounds(pts), { padding: [30, 30] });
  }, [result, layers.showEnvelope, layers.showSnapshot, layers.showLevels, layers.showTrack]);

  // ---- animasi --------------------------------------------------------------
  useEffect(() => {
    if (!result) return;
    if (reducedMotion && playing) setPlaying(false);
    let lastTs = 0;
    const step = (ts: number): void => {
      rafRef.current = requestAnimationFrame(step);
      if (!playing) {
        lastTs = ts;
        return;
      }
      const dtHours = ((ts - lastTs) / 1000) * speed;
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
    };
    rafRef.current = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafRef.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, speed, loop, result, drawParticles]);

  const onSlider = (v: number): void => {
    timeRef.current = v;
    setTimeIdx(v);
    onTimeIndexChange?.(v);
    drawRef.current?.();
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

  // label waktu aktif (WIB & UTC) + fase
  const maxIdx = result ? result.snapX.length - 1 : 0;
  const curIdx = Math.min(maxIdx, Math.round(timeIdx));
  const activeTime = result ? result.headers[curIdx].t : 0;
  const phase = result ? (activeTime <= result.tDatumMs ? 'Sampai datum time' : 'Prediksi') : '';
  const wibTime =
    activeTime > 0
      ? new Date(activeTime + 7 * 3600e3).toISOString().slice(0, 16).replace('T', ' ')
      : '';

  return (
    <div className={styles.mcMapWrap}>
      <div ref={containerRef} className={styles.mcMapCanvas}>
        <canvas ref={canvasRef} className={styles.mcMapOverlay} />
      </div>
      <div className={styles.mcMapControls}>
        <button
          type="button"
          className={`${styles.mcBtn} ${styles.mcBtnSmall}`}
          onClick={() => setPlaying((p) => !p)}
          title={reducedMotion ? 'prefers-reduced-motion aktif — gunakan langkah per jam' : 'Putar/jeda animasi'}
        >
          {playing ? 'Jeda' : 'Putar'}
        </button>
        <button type="button" className={`${styles.mcBtn} ${styles.mcBtnSmall}`} onClick={() => onSlider(Math.max(0, curIdx - 1))}>
          -1 jam
        </button>
        <button type="button" className={`${styles.mcBtn} ${styles.mcBtnSmall}`} onClick={() => onSlider(Math.min(maxIdx, curIdx + 1))}>
          +1 jam
        </button>
        <label className={styles.mcInline}>
          Kecepatan
          <select value={speed} onChange={(e) => setSpeed(Number(e.target.value))} className={`${styles.mcSelect} ${styles.mcSelectSmall}`}>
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
          <span className={`${styles.mcPhase}`} title="Fase animasi & waktu aktif">
            {phase} · {fmtUtc(activeTime)} · {wibTime} WIB
          </span>
        )}
        <span className={styles.mcSpacer} />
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
        aria-label="Slider waktu simulasi"
      />
    </div>
  );
}
