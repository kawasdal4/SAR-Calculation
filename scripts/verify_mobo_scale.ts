/**
 * Replikasi logika chainGeometry + autoScaleBoard ManeuveringBoard untuk
 * vektor papan drift datum (contoh screenshot operator):
 *   KIRI : TWC 238°/0.4 kt, LW 246°/0.7 kt, result 243°/1.1 kt
 *   KANAN: TWC 285°/0.4 kt, LW 346°/0.7 kt, result 260°/1.0 kt
 */
import { autoScaleBoard, NICE_SCALES } from '../SAR-Calculation/src/lib/sar/maneuveringBoard';

function chainGeometry(vectors: Array<{ id: string; dirDeg: number; mag: number }>, autoFitOrigin: boolean, isChainedMode: boolean) {
  const pathVectors = vectors.filter((v) => !v.id.includes('result') && !v.id.includes('twc'));
  let x = 0; let y = 0;
  const pathPoints = [{ x, y }];
  for (const v of pathVectors) {
    const rad = (v.dirDeg * Math.PI) / 180;
    const dx = v.mag * Math.sin(rad);
    const dy = -v.mag * Math.cos(rad);
    if (isChainedMode) { x += dx; y += dy; } else { x = dx; y = dy; }
    pathPoints.push({ x, y });
  }
  const points = [...pathPoints];
  for (const v of vectors.filter((i) => i.id.includes('twc') || (!isChainedMode && i.id.includes('result')))) {
    const rad = (v.dirDeg * Math.PI) / 180;
    points.push({ x: v.mag * Math.sin(rad), y: -v.mag * Math.cos(rad) });
  }
  const minX = Math.min(...points.map((p) => p.x));
  const maxX = Math.max(...points.map((p) => p.x));
  const minY = Math.min(...points.map((p) => p.y));
  const maxY = Math.max(...points.map((p) => p.y));
  const center = { x: (minX + maxX) / 2, y: (minY + maxY) / 2 };
  const autoOrigin = autoFitOrigin && isChainedMode;
  const anchorIndex = autoOrigin
    ? pathPoints.reduce((bi, p, i) => {
        const b = pathPoints[bi]!;
        return Math.hypot(p.x - center.x, p.y - center.y) < Math.hypot(b.x - center.x, b.y - center.y) ? i : bi;
      }, 0)
    : 0;
  const fitCenter = autoOrigin ? pathPoints[anchorIndex]! : { x: 0, y: 0 };
  const radiusCenter = autoOrigin ? center : fitCenter;
  const rawRadius = points.reduce(
    (m, p) => Math.max(m, Math.hypot(p.x - radiusCenter.x, p.y - radiusCenter.y)),
    0,
  );
  const boardRadius = rawRadius > 0 ? rawRadius : 1;
  return { center, autoOrigin, anchorIndex, fitCenter, radiusCenter, boardRadius, points };
}

const cases = {
  KIRI: [
    { id: 'd1-base-left', dirDeg: 238, mag: 0.4 },
    { id: 'e1-lw-left', dirDeg: 246, mag: 0.7 },
    { id: 'result-f-left', dirDeg: 243, mag: 1.1 },
  ],
  KANAN: [
    { id: 'd1-base-right', dirDeg: 285, mag: 0.4 },
    { id: 'e1-lw-right', dirDeg: 346, mag: 0.7 },
    { id: 'result-f-right', dirDeg: 260, mag: 1.0 },
  ],
};

function roundUpScale(scale: number): number {
  if (scale >= 100) return Math.ceil(scale / 2.5) * 2.5;
  if (scale >= 20) return Math.ceil(scale * 2) / 2;
  if (scale >= 1) return Math.ceil(scale * 10) / 10;
  return Math.max(0.05, Math.ceil(scale * 20) / 20);
}

for (const [name, vectors] of Object.entries(cases)) {
  const g = chainGeometry(vectors, true, true);
  const scale = autoScaleBoard([g.boardRadius]);
  console.log(`${name}: autoOrigin=${g.autoOrigin} anchor=${g.anchorIndex} boardRadius=${g.boardRadius.toFixed(3)} → skala=${scale} (exact=${(g.boardRadius / 9.5).toFixed(4)})`);
  console.log(`  fill = ${(g.boardRadius / scale).toFixed(1)} ring dari 9.5 target`);
}
console.log('NICE min:', NICE_SCALES[0]);
