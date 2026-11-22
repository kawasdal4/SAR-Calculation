'use client';

/**
 * W3 — Renderer SVG PlotScene IAMSAR (points/tracks/area) — proyeksi
 * equirectangular lokal (skala puluhan NM, cukup akurat untuk area pola):
 * x = Δlon·cos(lat0)·60 NM, y = Δlat·60 NM, north-up, fit ke viewBox.
 *
 * Engine scene: buildIamsarPlotScene (methods/iamsar/plotSceneN.ts) —
 * konsumen UI pertama (W3).
 */

import type { PlotScene, PlotTrackItem } from '@/methods/iamsar/plotSceneN';

const W = 460;
const H = 360;
const MARGIN_PX = 34;

interface Pt {
  x: number;
  y: number;
}

/** Proyeksi derajat → koordinat NM lokal (north-up). */
function project(lat: number, lng: number, lat0: number, lng0: number): Pt {
  return {
    x: (lng - lng0) * Math.cos((lat0 * Math.PI) / 180) * 60,
    y: (lat - lat0) * 60,
  };
}

export default function IamsarSceneSvg({ scene }: { scene: PlotScene }) {
  // Kumpulkan semua titik dari semua layer.
  const pts: Array<{ lat: number; lng: number }> = [];
  for (const layer of scene.layers) {
    for (const item of layer.items) {
      if ('position' in item) pts.push(item.position);
      else if ('from' in item) pts.push(item.from, item.to);
      else if ('center' in item) pts.push(item.center);
    }
  }
  if (pts.length === 0) return null;
  const lat0 = pts.reduce((a, p) => a + p.lat, 0) / pts.length;
  const lng0 = pts.reduce((a, p) => a + p.lng, 0) / pts.length;
  const nm = pts.map((p) => project(p.lat, p.lng, lat0, lng0));
  const minX = Math.min(...nm.map((p) => p.x));
  const maxX = Math.max(...nm.map((p) => p.x));
  const minY = Math.min(...nm.map((p) => p.y));
  const maxY = Math.max(...nm.map((p) => p.y));
  const spanX = Math.max(maxX - minX, 0.5);
  const spanY = Math.max(maxY - minY, 0.5);
  const scale = Math.min((W - 2 * MARGIN_PX) / spanX, (H - 2 * MARGIN_PX) / spanY);
  const toPx = (p: Pt): [number, number] => [
    MARGIN_PX + (p.x - minX) * scale,
    H - MARGIN_PX - (p.y - minY) * scale,
  ];

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="h-auto w-full rounded-lg border border-slate-200 bg-slate-50"
      role="img"
      aria-label="Plot pola pencarian IAMSAR (north-up)"
    >
      {/* Graticule kasar */}
      <g stroke="#e2e8f0" strokeWidth={1}>
        {[0.25, 0.5, 0.75].map((f) => (
          <line key={`v${f}`} x1={W * f} y1={8} x2={W * f} y2={H - 8} />
        ))}
        {[0.25, 0.5, 0.75].map((f) => (
          <line key={`h${f}`} x1={8} y1={H * f} x2={W - 8} y2={H * f} />
        ))}
      </g>

      {/* Layer area */}
      {scene.layers
        .filter((l) => l.kind === 'area')
        .map((layer) =>
          layer.items.map((item, i) => {
            if (!('center' in item)) return null;
            const [cx, cy] = toPx(project(item.center.lat, item.center.lng, lat0, lng0));
            if (item.radiusNm) {
              return (
                <circle
                  key={`${layer.id}-${i}`}
                  cx={cx}
                  cy={cy}
                  r={item.radiusNm * scale}
                  fill="rgba(16,185,129,0.08)"
                  stroke="#10b981"
                  strokeDasharray="4 3"
                />
              );
            }
            if (item.lengthNm && item.widthNm) {
              const w = item.lengthNm * scale;
              const h = item.widthNm * scale;
              return (
                <rect
                  key={`${layer.id}-${i}`}
                  x={cx - w / 2}
                  y={cy - h / 2}
                  width={w}
                  height={h}
                  transform={`rotate(${-(item.orientationDeg ?? 0)} ${cx} ${cy})`}
                  fill="rgba(16,185,129,0.08)"
                  stroke="#10b981"
                />
              );
            }
            return null;
          }),
        )}
      {/* Label layer area (mis. provenance 'Application rule') — Batch 3 */}
      {scene.layers
        .filter((l) => l.kind === 'area')
        .map((layer) =>
          layer.items.map((item, i) => {
            if (!('center' in item) || !('lengthNm' in item) || !item.label) return null;
            const [x, y] = toPx(project(item.center.lat, item.center.lng, lat0, lng0));
            return (
              <text
                key={`area-label-${layer.id}-${i}`}
                x={x}
                y={y + 3}
                fontSize={8.5}
                fontWeight={600}
                fill="#047857"
                textAnchor="middle"
              >
                {item.label}
              </text>
            );
          }),
        )}

      {/* Layer tracks */}
      {scene.layers
        .filter((l) => l.kind === 'tracks')
        .map((layer) =>
          layer.items.map((item, i) => {
            if (!('from' in item)) return null;
            const t = item as PlotTrackItem;
            const [x1, y1] = toPx(project(t.from.lat, t.from.lng, lat0, lng0));
            const [x2, y2] = toPx(project(t.to.lat, t.to.lng, lat0, lng0));
            return (
              <line
                key={`${layer.id}-${i}`}
                x1={x1}
                y1={y1}
                x2={x2}
                y2={y2}
                stroke={t.dashed ? '#94a3b8' : '#0f172a'}
                strokeWidth={t.dashed ? 1.2 : 1.8}
                strokeDasharray={t.dashed ? '3 3' : undefined}
              />
            );
          }),
        )}

      {/* Layer points */}
      {scene.layers
        .filter((l) => l.kind === 'points')
        .map((layer) =>
          layer.items.map((item, i) => {
            if (!('position' in item)) return null;
            const [x, y] = toPx(project(item.position.lat, item.position.lng, lat0, lng0));
            return (
              <g key={`${layer.id}-${i}`}>
                <circle cx={x} cy={y} r={3.5} fill="#0f172a" />
                <text x={x + 6} y={y - 5} fontSize={9} fill="#334155">
                  {item.label}
                  {item.sequence !== undefined ? ` #${item.sequence}` : ''}
                </text>
              </g>
            );
          }),
        )}

      {/* Layer label (anotasi, mis. atribusi media plotMediaDomain) — Batch 3 */}
      {scene.layers
        .filter((l) => l.kind === 'label')
        .flatMap((layer) =>
          layer.items.map((item, i) => {
            if (!('label' in item) || !item.label) return null;
            const lines = item.label.split('. ').slice(0, 3);
            return (
              <text key={`note-${layer.id}-${i}`} x={10} y={H - 26 + i * 0} fontSize={8.5} fill="#475569">
                {lines.map((ln, li) => (
                  <tspan key={li} x={10} dy={li === 0 ? 0 : 10}>
                    {ln}
                  </tspan>
                ))}
              </text>
            );
          }),
        )}

      {/* Panah utara + edisi */}
      <g>
        <line x1={W - 18} y1={26} x2={W - 18} y2={10} stroke="#334155" strokeWidth={1.4} />
        <polygon points={`${W - 18},6 ${W - 21},14 ${W - 15},14`} fill="#334155" />
        <text x={W - 14} y={22} fontSize={9} fill="#334155">
          N
        </text>
        <text x={8} y={H - 6} fontSize={8} fill="#94a3b8">
          {scene.edition} — equirectangular lokal (north-up)
        </text>
      </g>
    </svg>
  );
}
