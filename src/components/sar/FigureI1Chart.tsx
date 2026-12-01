'use client';

/**
 * FIGURE I-1 TER-DIGITALISASI — Local Wind Current Graph (Appendix I, hal. 2):
 * kecepatan arus angin (kt) vs kecepatan angin permukaan (kt), hubungan linear
 * drift = 0,036 × ASW (aturan yang sama dipakai Worksheet Datum & Worksheet 1).
 *
 * Bila worksheet mengirim curvePoint (coverage = kecepatan angin ASW,
 * pod = drift arus angin), titik nilai ditandai dengan titik beranimasi
 * PULSE warna ORANGE (ring membesar + titik berkedip) — mekanisme sama
 * dengan Figure I-12 (POD).
 */

export interface FigureI1CurvePoint {
  /** Kecepatan angin permukaan ASW (kt). */
  coverage: number;
  /** Drift arus angin hasil (kt) = 0,036 × ASW. */
  pod: number;
}

const W = 420;
const H = 240;
const M = { top: 14, right: 14, bottom: 30, left: 40 };
const PW = W - M.left - M.right;
const PH = H - M.top - M.bottom;
const X_MAX = 120;
const Y_MAX = 4.4;
const SLOPE = 0.036;

const xScale = (v: number) => M.left + (Math.min(Math.max(v, 0), X_MAX) / X_MAX) * PW;
const yScale = (v: number) => M.top + PH - (Math.min(Math.max(v, 0), Y_MAX) / Y_MAX) * PH;

interface Props {
  /** Titik nilai aktif dari worksheet (opsional). */
  curvePoint?: FigureI1CurvePoint | null;
  className?: string;
}

export default function FigureI1Chart({ curvePoint, className }: Props) {
  const linePath = `M${xScale(0).toFixed(2)},${yScale(0).toFixed(2)} L${xScale(X_MAX).toFixed(2)},${yScale(SLOPE * X_MAX).toFixed(2)}`;
  const pt = curvePoint && Number.isFinite(curvePoint.coverage) && Number.isFinite(curvePoint.pod)
    ? { x: xScale(curvePoint.coverage), y: yScale(curvePoint.pod) }
    : null;
  const xTicks = [0, 20, 40, 60, 80, 100, 120];
  const yTicks = [0, 1, 2, 3, 4];
  return (
    <div className={className}>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full max-w-[520px] h-auto">
        {/* grid */}
        {yTicks.map((v) => (
          <g key={`y${v}`}>
            <line x1={M.left} y1={yScale(v)} x2={W - M.right} y2={yScale(v)} stroke="#e2e8f0" strokeWidth="1" />
            <text x={M.left - 6} y={yScale(v) + 3} textAnchor="end" fontSize="9" fill="#64748b">{v}</text>
          </g>
        ))}
        {xTicks.map((v) => (
          <g key={`x${v}`}>
            <line x1={xScale(v)} y1={M.top} x2={xScale(v)} y2={M.top + PH} stroke="#f1f5f9" strokeWidth="1" />
            <text x={xScale(v)} y={H - M.bottom + 12} textAnchor="middle" fontSize="9" fill="#64748b">{v}</text>
          </g>
        ))}
        {/* sumbu */}
        <line x1={M.left} y1={M.top + PH} x2={W - M.right} y2={M.top + PH} stroke="#334155" strokeWidth="1.5" />
        <line x1={M.left} y1={M.top} x2={M.left} y2={M.top + PH} stroke="#334155" strokeWidth="1.5" />
        <text x={M.left + PW / 2} y={H - 4} textAnchor="middle" fontSize="10" fill="#334155">Surface wind speed (kt)</text>
        <text x={12} y={M.top + PH / 2} textAnchor="middle" fontSize="10" fill="#334155" transform={`rotate(-90 12 ${M.top + PH / 2})`}>Wind current (kt)</text>
        {/* garis drift = 0,036 × ASW */}
        <path d={linePath} fill="none" stroke="#0284c7" strokeWidth="2.5" />
        <text x={xScale(84)} y={yScale(SLOPE * 84) - 8} fontSize="10" fill="#0284c7" fontWeight="700">0,036 × ASW</text>
        {/* TITIK NILAI — pulse orange (mekanisme Figure I-12) */}
        {pt && (
          <g>
            {/* ring pulse membesar + memudar */}
            <circle cx={pt.x} cy={pt.y} r="6" fill="none" stroke="#f97316" strokeWidth="2">
              <animate attributeName="r" values="5;16;5" dur="1.6s" repeatCount="indefinite" />
              <animate attributeName="opacity" values="0.9;0.15;0.9" dur="1.6s" repeatCount="indefinite" />
            </circle>
            <circle cx={pt.x} cy={pt.y} r="4.5" fill="#f97316" stroke="#ea580c" strokeWidth="1.5">
              <animate attributeName="opacity" values="1;0.55;1" dur="1.6s" repeatCount="indefinite" />
            </circle>
          </g>
        )}
      </svg>
      {pt && (
        <div className="mt-1 text-[11px] font-bold text-orange-700">
          Titik aktif: ASW {curvePoint!.coverage.toFixed(2)} kt → drift {(SLOPE * curvePoint!.coverage).toFixed(2)} kt
        </div>
      )}
    </div>
  );
}
