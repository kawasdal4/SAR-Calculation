'use client';

/**
 * FIGURE I-12 TER-DIGITALISASI — kurva Probability of Detection (POD) vs
 * Coverage Factor (C) untuk urutan pencarian ke-1..5 (Appendix I, hal. I-11,
 * National SAR Manual / AusSAR).
 *
 * Kurva diplot dari readFigureI12 (fit polinomial Excel POD.xls atas kurva
 * Figure I-12 manual — src/methods/aussar/tables.ts). Bila worksheet mengirim
 * curvePoint (coverage, POD, searchNumber), titik nilai POD ditandai dengan
 * titik beranimasi PULSE warna ORANGE (ring membesar + titik berkedip).
 */

import { readFigureI12, type SearchNumber } from '@/methods/aussar/tables';

export interface FigureI12CurvePoint {
  /** Coverage factor C (0..2). */
  coverage: number;
  /** POD dalam persen (0..100). */
  pod: number;
  /** Urutan pencarian (1..5) — menyorot kurva aktif. */
  searchNumber?: number;
}

const SEARCHES: SearchNumber[] = [1, 2, 3, 4, 5];
const SEARCH_COLORS: Record<SearchNumber, string> = {
  1: '#0284c7',
  2: '#059669',
  3: '#7c3aed',
  4: '#db2777',
  5: '#d97706',
};

const W = 420;
const H = 260;
const M = { top: 14, right: 14, bottom: 30, left: 38 };
const PW = W - M.left - M.right;
const PH = H - M.top - M.bottom;
const X_MAX = 2;
const Y_MAX = 100;

const xScale = (c: number) => M.left + (Math.min(Math.max(c, 0), X_MAX) / X_MAX) * PW;
const yScale = (p: number) => M.top + PH - (Math.min(Math.max(p, 0), Y_MAX) / Y_MAX) * PH;

/** Path kurva POD per search number (C 0..2 langkah 0.02). */
function curvePath(search: SearchNumber): string {
  const pts: string[] = [];
  for (let c = 0; c <= X_MAX + 1e-9; c += 0.02) {
    pts.push(`${c === 0 ? 'M' : 'L'}${xScale(c).toFixed(2)},${yScale(readFigureI12(c, search)).toFixed(2)}`);
  }
  return pts.join(' ');
}

interface Props {
  /** Titik nilai POD aktif dari worksheet (opsional). */
  curvePoint?: FigureI12CurvePoint | null;
  className?: string;
}

export default function FigureI12Chart({ curvePoint, className }: Props) {
  const active = curvePoint?.searchNumber;
  const hasPoint = !!curvePoint && Number.isFinite(curvePoint.coverage) && Number.isFinite(curvePoint.pod);
  const px = hasPoint ? xScale(curvePoint!.coverage) : 0;
  const py = hasPoint ? yScale(curvePoint!.pod) : 0;

  return (
    <div className={className}>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full max-w-[520px] h-auto"
        role="img"
        aria-label="Figure I-12 ter-digitalisasi — kurva POD vs Coverage factor"
      >
        {/* background + grid */}
        <rect x={M.left} y={M.top} width={PW} height={PH} fill="#f8fafc" stroke="#cbd5e1" />
        {[0.5, 1, 1.5, 2].map((c) => (
          <g key={`gx${c}`}>
            <line x1={xScale(c)} y1={M.top} x2={xScale(c)} y2={M.top + PH} stroke="#e2e8f0" />
            <text x={xScale(c)} y={M.top + PH + 12} fontSize="9" textAnchor="middle" fill="#64748b">{c}</text>
          </g>
        ))}
        {[25, 50, 75, 100].map((p) => (
          <g key={`gy${p}`}>
            <line x1={M.left} y1={yScale(p)} x2={M.left + PW} y2={yScale(p)} stroke="#e2e8f0" />
            <text x={M.left - 5} y={yScale(p) + 3} fontSize="9" textAnchor="end" fill="#64748b">{p}</text>
          </g>
        ))}
        <text x={0} y={M.top + 4} fontSize="9" fill="#64748b">POD %</text>
        <text x={M.left + PW} y={M.top + PH + 24} fontSize="9" textAnchor="end" fill="#64748b">Coverage factor C (W/S)</text>

        {/* kurva pasif */}
        {SEARCHES.filter((s) => s !== active).map((s) => (
          <path key={s} d={curvePath(s)} fill="none" stroke="#94a3b8" strokeWidth="1.2" strokeDasharray="4 3" opacity="0.75" />
        ))}
        {/* kurva aktif */}
        {active && (
          <path d={curvePath(active as SearchNumber)} fill="none" stroke={SEARCH_COLORS[active as SearchNumber]} strokeWidth="2.4" />
        )}

        {/* TITIK NILAI POD — pulse orange */}
        {hasPoint && (
          <g>
            {/* ring pulse membesar + memudar */}
            <circle cx={px} cy={py} r="6" fill="none" stroke="#f97316" strokeWidth="2">
              <animate attributeName="r" values="5;16;5" dur="1.6s" repeatCount="indefinite" />
              <animate attributeName="opacity" values="0.9;0.15;0.9" dur="1.6s" repeatCount="indefinite" />
            </circle>
            {/* titik inti berkedip */}
            <circle cx={px} cy={py} r="4.5" fill="#f97316" stroke="#ea580c" strokeWidth="1.5">
              <animate attributeName="r" values="4.5;6;4.5" dur="1.6s" repeatCount="indefinite" />
            </circle>
            {/* garis bantu ke sumbu */}
            <line x1={px} y1={py} x2={px} y2={M.top + PH} stroke="#f97316" strokeWidth="1" strokeDasharray="3 3" opacity="0.8" />
            <line x1={M.left} y1={py} x2={px} y2={py} stroke="#f97316" strokeWidth="1" strokeDasharray="3 3" opacity="0.8" />
            {/* label nilai */}
            <text
              x={Math.min(px + 8, M.left + PW - 60)}
              y={Math.max(py - 8, M.top + 10)}
              fontSize="10"
              fontWeight="bold"
              fill="#c2410c"
            >
              {`C=${curvePoint!.coverage.toFixed(2)} · ${curvePoint!.pod.toFixed(1)}%`}
            </text>
          </g>
        )}

        {/* legend */}
        {SEARCHES.map((s, i) => (
          <g key={`lg${s}`}>
            <rect x={M.left + 8 + i * 74} y={M.top + 6} width="10" height="3" fill={s === active ? SEARCH_COLORS[s] : '#94a3b8'} />
            <text x={M.left + 21 + i * 74} y={M.top + 10} fontSize="8" fill={s === active ? '#0f172a' : '#64748b'} fontWeight={s === active ? 'bold' : 'normal'}>
              Search {s}
            </text>
          </g>
        ))}
      </svg>
      {hasPoint && (
        <div className="text-[10px] text-slate-600 mt-1">
          Titik <span className="font-bold text-orange-600">orange</span> = nilai POD worksheet — C = {curvePoint!.coverage.toFixed(2)}, POD = {curvePoint!.pod.toFixed(2)}%
          {active ? `, kurva pencarian ke-${active}` : ''}
        </div>
      )}
    </div>
  );
}
