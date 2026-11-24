/**
 * Probe geometri ManeuveringBoard untuk papan IAMSAR (AWA/ASW/datum F):
 *  - boardRadius & skala auto (fit 9.5 ring) dengan dan tanpa autoFitOrigin.
 *  - Panjang vektor dalam px vs lebar label (font 32) — ukuran label relatif.
 * Nilai contoh TEST-ONLY dari verifikasi E2E sebelumnya.
 */
import { autoScaleBoard, polarToCartesian } from './src/lib/sar/maneuveringBoard';
import { placeAlongLineLabels, splitLabelLines } from './src/lib/sar/labelPlacement';

const RING = 919.2 / 10; // px per ring
const cx = 1209.2, cy = 1128.6;

type V = { id: string; dirDeg: number; mag: number; badge: string };

function chainGeometry(vectors: V[], autoFit: boolean) {
  const path = vectors.filter((v) => !v.id.includes('result') && !v.id.includes('twc'));
  let x = 0, y = 0;
  const pts = [{ x: 0, y: 0 }];
  for (const v of path) {
    const r = (v.dirDeg * Math.PI) / 180;
    x += v.mag * Math.sin(r);
    y += -v.mag * Math.cos(r);
    pts.push({ x, y });
  }
  for (const v of vectors.filter((v) => v.id.includes('result'))) {
    const r = (v.dirDeg * Math.PI) / 180;
    pts.push({ x: x + v.mag * Math.sin(r), y: y - v.mag * Math.cos(r) });
  }
  const minX = Math.min(...pts.map((p) => p.x));
  const maxX = Math.max(...pts.map((p) => p.x));
  const minY = Math.min(...pts.map((p) => p.y));
  const maxY = Math.max(...pts.map((p) => p.y));
  const center = { x: (minX + maxX) / 2, y: (minY + maxY) / 2 };
  const fitCenter = autoFit ? pts.reduce((b, p) => (Math.hypot(p.x - center.x, p.y - center.y) < Math.hypot(pts[b].x - center.x, pts[b].y - center.y) ? pts.indexOf(p) : b), 0) : 0;
  const fc = pts[fitCenter] ?? { x: 0, y: 0 };
  const radiusCenter = autoFit ? center : fc;
  const boardRadius = Math.max(...pts.map((p) => Math.hypot(p.x - radiusCenter.x, p.y - radiusCenter.y)), 1);
  return { boardRadius, autoOrigin: autoFit, fitIndex: fitCenter };
}

function labelFits(v: V, scale: number, originOffset: { x: number; y: number }, font: number) {
  const p0 = polarToCartesian(v.dirDeg, v.mag, scale, RING);
  const items = [
    {
      id: v.id,
      x1: cx + (originOffset.x / scale) * RING,
      y1: cy + (originOffset.y / scale) * RING,
      x2: cx + (originOffset.x / scale) * RING + p0.x,
      y2: cy + (originOffset.y / scale) * RING + p0.y,
      label: v.badge,
      lines: splitLabelLines(v.badge),
    },
  ];
  const pl = placeAlongLineLabels(items, { fontSize: font, minPad: 6, obstacleSegments: [], staticObstacles: [], sceneCenter: { x: cx, y: cy } })[0];
  return { pl, lenPx: Math.hypot(p0.x, p0.y), fits: pl?.fitsOnLine ?? false };
}

// ---- ASW: kontribusi kecil (1.2 NM) + resultan 12 NM (contoh) ----
const asw: V[] = [
  { id: 'asw-obs-1', dirDeg: 210, mag: 4.8, badge: '210°/4.8 nm' },
  { id: 'asw-obs-2', dirDeg: 250, mag: 7.2, badge: '250°/7.2 nm' },
  { id: 'asw-result', dirDeg: 232, mag: 12.3, badge: '232°/12.3 nm' },
];
const g1 = chainGeometry(asw, false);
const g1f = chainGeometry(asw, true);
const s1 = autoScaleBoard([g1.boardRadius]);
console.log('ASW tanpa autoFit: radius', g1.boardRadius.toFixed(2), 'skala', s1, '→ vektor resultan', (12.3 / s1).toFixed(1), 'ring');
console.log('ASW dengan autoFit: radius', g1f.boardRadius.toFixed(2), 'skala', autoScaleBoard([g1f.boardRadius]));

// ---- Datum F: vektor kecil TWC 0.8 + LW 0.5 → drift 1.2 ----
const datum: V[] = [
  { id: 'd1-base-left', dirDeg: 250, mag: 0.8, badge: '250°/0.8 kt' },
  { id: 'e1-lw-left', dirDeg: 235, mag: 0.5, badge: '235°/0.5 kt' },
  { id: 'result-f-left', dirDeg: 244, mag: 1.24, badge: '244°/1.2 kt' },
];
const g2 = chainGeometry(datum, false);
const s2 = autoScaleBoard([g2.boardRadius]);
console.log('\nDatum tanpa autoFit: radius', g2.boardRadius.toFixed(2), 'skala', s2, '→ tip', (1.24 / s2).toFixed(1), 'ring');
const g2f = chainGeometry(datum, true);
console.log('Datum dengan autoFit: radius', g2f.boardRadius.toFixed(2), 'skala', autoScaleBoard([g2f.boardRadius]));

// ---- Ukuran label vs panjang vektor (font 32 layar) ----
console.log('\nLabel vs panjang vektor (font 32):');
for (const v of datum) {
  const p0 = polarToCartesian(v.dirDeg, v.mag, s2, RING);
  const lenPx = Math.hypot(p0.x, p0.y);
  const badgeW = v.badge.length * 32 * 0.6;
  console.log(`  ${v.id}: panjang ${lenPx.toFixed(0)}px vs label ${badgeW.toFixed(0)}px → rasio ${(badgeW / lenPx).toFixed(2)}${badgeW > lenPx ? ' (LABEL > VEKTOR)' : ''}`);
}
for (const font of [32, 26, 20, 15]) {
  const r = labelFits(datum[0], s2, { x: 0, y: 0 }, font);
  console.log(`  font ${font}: fitsOnLine=${r.fits}`);
}
