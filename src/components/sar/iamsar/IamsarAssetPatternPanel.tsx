'use client';

/**
 * PANEL SEARCH PATTERN & TRANSIT ROUTE PLANNING — ALOKASI ASET SRU IAMSAR
 * (Air Asset Allocation & Sea Asset Allocation — master prompt §3/§13).
 *
 * Ditempatkan SEBELUM perhitungan akhir Transit Go, Transit Back, dan OSE:
 * planner menentukan pola pencarian, track spacing (preliminary vs final
 * baris 10 Effort Allocation), CSP/Exit Point dari geometri engine TUNGGAL
 * patternsN (Vol II 2022 §5.5/§5.6 — satu sumber dengan tab Pola & Plotting
 * dan Search Action Plan), lalu titik rute transit.
 *
 * Ketentuan yang ditegakkan panel:
 *  - CSP/Exit Point berasal dari waypoint pertama/terakhir geometri — BUKAN
 *    otomatis datum/pusat area/pangkalan. Override planner disimpan TERPISAH
 *    (koordinat geometri asli tetap) dengan alasan + status Planner Override.
 *  - Pattern tanpa track spacing (VS sector, OS kontur) TIDAK memaksa input S;
 *    OS non-geometrik → CSP/Exit wajib Planner Override (fail-closed).
 *  - Status chain 8 keadaan + riwayat iterasi berbatas (S preliminary →
 *    S final → stabil → konfirmasi planner; tidak stabil → Planner Review).
 *  - Skema SVG pola/rute: marker CSP, Exit Point, datum, departure, return,
 *    leg pencarian, dan rute transit go/back — dari koordinat engine yang
 *    SAMA dengan perhitungan (bukan menggambar dekoratif).
 *
 * MURNI presentasi — state rencana (plansByAsset) & persist di worksheet
 * (IamsarAssetAllocationWorksheet) dan lib/sar/iamsarAssetAllocStore.
 */

import { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Compass, MapPin, Route, Undo2 } from 'lucide-react';
import { type LatLng, project } from '@/lib/sar/sarCalculations';
import { formatDMS } from '@/lib/sar/coordFormat';
import {
  IAMSAR_ASSET_CHAIN_STATUS_LABELS,
  IAMSAR_OS_STATUS,
  cscSurfaceSpeedKts,
  detectOscillation,
  patternNeedsTrackSpacing,
  type AssetPatternGeometry,
  type EffectivePlanPoints,
  type EffectiveTrackSpacing,
  type IamsarAssetChainIteration,
  type IamsarAssetChainStatus,
  type IamsarAssetPatternCode,
  type IamsarAssetPatternPlan,
} from '@/methods/iamsar/assetPattern';
import { assetPatternCatalog } from '@/methods/iamsar/assetPattern';
import CoordinateFieldPopup from '../CoordinateFieldPopup';

export interface IamsarAssetPatternPanelProps {
  domain: 'udara' | 'laut';
  asset: SruPanelAsset;
  plan: IamsarAssetPatternPlan;
  /** Kolom Effort Allocation: soNm = baris 9 (engine), sNm = baris 10 (input planner). */
  eaColumns: Array<{ col: number; soNm: number | null; sNm: number | null }>;
  geometry: AssetPatternGeometry;
  points: EffectivePlanPoints;
  effS: EffectiveTrackSpacing;
  status: IamsarAssetChainStatus;
  sChangeCount: number;
  onUpdate: (patch: Partial<IamsarAssetPatternPlan>) => void;
  onSetOverride: (kind: 'csp' | 'exit', pos: LatLng, reason: string, by: string) => void;
  onClearOverride: (kind: 'csp' | 'exit') => void;
  onToggleConfirm: () => void;
}

/** Subset SruAssetInput yang dipakai panel (hindari impor melingkar). */
export interface SruPanelAsset {
  id: string;
  name: string;
  transitSpeedKts: number;
  searchSpeedKts: number;
  homeBasePos: LatLng;
  homeBaseName: string;
  assignedSubArea?: string;
}

const CATALOG = assetPatternCatalog();
const PATTERN_CODES: ReadonlyArray<IamsarAssetPatternCode> = ['PS', 'CS', 'CSC', 'SS', 'VS', 'TSR', 'TSN', 'OS'];

const STATUS_STYLES: Record<IamsarAssetChainStatus, string> = {
  'initial-estimate': 'bg-slate-200 text-slate-800 border-slate-300',
  'preliminary-transit': 'bg-amber-100 text-amber-900 border-amber-300',
  'ea-pending': 'bg-amber-100 text-amber-900 border-amber-300',
  'final-s-applied': 'bg-sky-100 text-sky-900 border-sky-300',
  'recalc-required': 'bg-rose-100 text-rose-900 border-rose-300',
  'stable-awaiting-confirm': 'bg-emerald-100 text-emerald-900 border-emerald-300',
  'planner-review': 'bg-rose-100 text-rose-900 border-rose-300',
  confirmed: 'bg-emerald-600 text-white border-emerald-700',
};

const dms = (p: LatLng | null | undefined): string =>
  p ? `${formatDMS(p.lat, false)} ${formatDMS(p.lng, true)}` : '—';

/* ============================================================
 * Skema SVG — proyeksi kotak pembatas (bukan peta georeferensi;
 * koordinat = hasil engine yang dipakai perhitungan).
 * ========================================================== */
const SK_W = 560;
const SK_H = 300;

interface SketchLine { x1: number; y1: number; x2: number; y2: number; color: string; dash?: boolean; label?: string; w?: number }
interface SketchMarker { x: number; y: number; color: string; shape: 'circle' | 'square' | 'triangle' | 'cross'; label: string }

function buildSketch(
  plan: IamsarAssetPatternPlan,
  geometry: AssetPatternGeometry,
  points: EffectivePlanPoints,
  homeBase: LatLng,
): { lines: SketchLine[]; markers: SketchMarker[] } | null {
  const pts: Array<{ p: LatLng; kind: string }> = [];
  if (plan.center) pts.push({ p: plan.center, kind: 'datum' });
  if (points.csp) pts.push({ p: points.csp, kind: 'csp' });
  if (points.exit) pts.push({ p: points.exit, kind: 'exit' });
  const departure = plan.departurePos ?? homeBase;
  const ret = plan.returnPos ?? homeBase;
  pts.push({ p: departure, kind: 'dep' });
  if (plan.returnPos) pts.push({ p: ret, kind: 'ret' });
  geometry.result?.waypoints.forEach((wp) => pts.push({ p: wp, kind: 'wp' }));
  if (pts.length < 2) return null;

  const lats = pts.map((x) => x.p.lat);
  const lngs = pts.map((x) => x.p.lng);
  let minLat = Math.min(...lats); let maxLat = Math.max(...lats);
  let minLng = Math.min(...lngs); let maxLng = Math.max(...lngs);
  const padLat = Math.max((maxLat - minLat) * 0.15, 0.02);
  const padLng = Math.max((maxLng - minLng) * 0.15, 0.02);
  minLat -= padLat; maxLat += padLat; minLng -= padLng; maxLng += padLng;
  const proj = (p: LatLng): [number, number] => [
    ((p.lng - minLng) / (maxLng - minLng)) * SK_W,
    SK_H - ((p.lat - minLat) / (maxLat - minLat)) * SK_H,
  ];

  const lines: SketchLine[] = [];
  const markers: SketchMarker[] = [];
  // Rute transit Go (departure → CSP) dan Back (exit → return) — koordinat engine.
  if (points.csp) {
    const [x1, y1] = proj(departure); const [x2, y2] = proj(points.csp);
    lines.push({ x1, y1, x2, y2, color: '#1d4ed8', dash: true, label: 'Transit Go (Departure → CSP)' });
    markers.push({ x: x1, y: y1, color: '#1d4ed8', shape: 'circle', label: `Departure — ${plan.departureName || 'pangkalan'} ${dms(departure)}` });
  }
  if (points.exit && plan.returnPos) {
    const [x1, y1] = proj(points.exit); const [x2, y2] = proj(ret);
    lines.push({ x1, y1, x2, y2, color: '#b45309', dash: true, label: 'Transit Back (Exit → Return)' });
    markers.push({ x: x2, y: y2, color: '#b45309', shape: 'square', label: `Return Destination — ${plan.returnName || 'pangkalan'} ${dms(ret)}` });
  }
  // Batas search area rectangle (PS/CS/CSC) — dari center+dims+orientasi.
  if (plan.center && (plan.code === 'PS' || plan.code === 'CS' || plan.code === 'CSC') && plan.lengthNm > 0 && plan.widthNm > 0) {
    const dirs = [plan.orientationDeg, (plan.orientationDeg + 90) % 360, (plan.orientationDeg + 180) % 360, (plan.orientationDeg + 270) % 360];
    const hl = plan.lengthNm / 2; const hw = plan.widthNm / 2;
    const corners = [
      project2(project2(plan.center, dirs[0], hl), dirs[1], hw),
      project2(project2(plan.center, dirs[1], hw), dirs[2], hl),
      project2(project2(plan.center, dirs[2], hl), dirs[3], hw),
      project2(project2(plan.center, dirs[3], hw), dirs[0], hl),
    ].map(proj);
    corners.forEach((c, i) => {
      const n = corners[(i + 1) % corners.length];
      lines.push({ x1: c[0], y1: c[1], x2: n[0], y2: n[1], color: '#64748b', dash: true, label: 'Batas search area', w: 1 });
    });
  }
  // Leg pencarian + turn points — geometri engine yang sama dengan transit.
  geometry.result?.segments.forEach((seg) => {
    const [x1, y1] = proj(seg.from); const [x2, y2] = proj(seg.to);
    lines.push({ x1, y1, x2, y2, color: '#7c3aed', label: `Leg ${seg.legIndex} — ${seg.distanceNm.toFixed(1)} NM` });
  });
  geometry.result?.waypoints.forEach((wp, i) => {
    const [x, y] = proj(wp);
    if (i > 0 && i < geometry.result!.waypoints.length - 1) {
      markers.push({ x, y, color: '#a855f7', shape: 'circle', label: `Turn point ${i} — ${dms(wp)}` });
    }
  });
  if (plan.center) {
    const [x, y] = proj(plan.center);
    markers.push({ x, y, color: '#0f766e', shape: 'cross', label: `Datum / pusat area — ${dms(plan.center)}` });
  }
  if (points.csp) {
    const [x, y] = proj(points.csp);
    markers.push({ x, y, color: points.cspSource === 'override' ? '#be185d' : '#7c3aed', shape: 'triangle', label: `CSP (${points.cspSource === 'override' ? 'Planner Override' : 'geometri'}) — ${dms(points.csp)}` });
  }
  if (points.exit) {
    const [x, y] = proj(points.exit);
    markers.push({ x, y, color: points.exitSource === 'override' ? '#be185d' : '#dc2626', shape: 'square', label: `Exit Point (${points.exitSource === 'override' ? 'Planner Override' : 'geometri'}) — ${dms(points.exit)}` });
  }
  return { lines, markers };
}

/** Proyeksi geodesik resmi (sarCalculations — engine yang sama dengan pattern). */
const project2 = project;

/* ============================================================
 * Panel
 * ========================================================== */
export default function IamsarAssetPatternPanel({
  domain,
  asset,
  plan,
  eaColumns,
  geometry,
  points,
  effS,
  status,
  sChangeCount,
  onUpdate,
  onSetOverride,
  onClearOverride,
  onToggleConfirm,
}: IamsarAssetPatternPanelProps) {
  const needsS = patternNeedsTrackSpacing(plan.code);
  const eaCol = plan.eaColumn >= 1 ? eaColumns.find((c) => c.col === plan.eaColumn) : undefined;
  const csc = plan.code === 'CSC' && domain === 'udara'
    ? cscSurfaceSpeedKts(effS.sNm ?? 0, asset.searchSpeedKts, geometry.result?.segments[0]?.distanceNm ?? 0)
    : null;
  const sketch = useMemo(
    () => buildSketch(plan, geometry, points, asset.homeBasePos),
    [plan, geometry, points, asset.homeBasePos],
  );
  const statusLabel = IAMSAR_ASSET_CHAIN_STATUS_LABELS[status];

  const inputCls = 'w-full bg-white border border-slate-300 rounded px-2 py-1 text-[9px]';
  const labelCls = 'block font-bold uppercase tracking-wide text-slate-500 mb-0.5';

  return (
    <div className="space-y-2 rounded-lg border-2 border-violet-300 bg-violet-50/50 p-3">
      {/* Header + status chain */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-1.5 font-bold text-violet-900 uppercase tracking-wider">
          <Compass className="h-4 w-4 text-violet-700" />
          Search Pattern &amp; Transit Route Planning — {asset.name?.trim() || 'SRU'}
          <span className="ml-1 rounded bg-violet-100 px-1.5 py-0.5 text-[9px] font-extrabold text-violet-900">
            {domain === 'udara' ? 'ALUT UDARA' : 'ALUT LAUT'}
          </span>
        </h3>
        <div className="flex items-center gap-1.5">
          <span className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 font-bold ${STATUS_STYLES[status]}`}>
            {status === 'confirmed' ? <CheckCircle2 className="h-3 w-3" /> : <AlertTriangle className="h-3 w-3" />}
            {statusLabel}
          </span>
          <button
            type="button"
            onClick={onToggleConfirm}
            className="rounded bg-slate-800 px-2 py-1 text-[9px] font-bold text-white hover:bg-slate-700"
          >
            {plan.confirmed ? 'Batal Konfirmasi' : 'Konfirmasi Rencana Final'}
          </button>
        </div>
      </div>
      <p className="text-[9px] leading-snug text-slate-600">
        Transit Go dihitung <b>Departure Point → CSP</b> dan Transit Back <b>Exit Point → Return Destination</b>.
        CSP/Exit Point berasal dari geometri pattern engine IAMSAR Vol II (2022) §5.5/§5.6 — bukan datum/pusat area/pangkalan.
        Track spacing final = baris 10 Effort Allocation (So baris 9 tidak pernah dipakai sebagai S).
      </p>

      {/* §18.1 — Contour Search (OS) fail-closed: tanpa geometri otomatis */}
      {plan.code === 'OS' && (
        <div className="rounded border border-rose-400 bg-rose-100 px-2.5 py-2 text-[9px] leading-snug text-rose-950">
          <b>{IAMSAR_OS_STATUS}</b> — Contour Search (kontur gunung/lembah; katalog <span className="font-mono">geometric: false</span>) belum memiliki
          geometry engine terverifikasi: TIDAK ada CSP/Exit Point otomatis dan tidak ada perkiraan geometri. Tentukan kedua koordinat
          melalui <b>Planner Override</b> (wajib — dengan koordinat, alasan, dan identitas planner). Perhitungan Transit Go/Back
          final baru berjalan setelah kedua koordinat override tersedia; lembar ini tidak memakai CSP/Exit global (fail-closed).
        </div>
      )}

      {/* ================= Baris 1: identitas & pattern ================= */}
      <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
        <div>
          <label className={labelCls}>Search Facility</label>
          <input readOnly value={asset.name?.trim() || '—'} className={`${inputCls} bg-slate-100`} />
        </div>
        <div>
          <label className={labelCls}>Asset ID</label>
          <input readOnly value={asset.id} className={`${inputCls} bg-slate-100 font-mono`} />
        </div>
        <div>
          <label className={labelCls}>Search Sub-area Designation</label>
          <input
            value={plan.subAreaId}
            onChange={(e) => onUpdate({ subAreaId: e.target.value })}
            placeholder="mis. Sub-Area 1 / Datum Kiri"
            className={inputCls} suppressHydrationWarning
          />
        </div>
        <div>
          <label className={labelCls}>Search Pattern (katalog IAMSAR §5.5/§5.6)</label>
          <select
            value={plan.code}
            onChange={(e) => onUpdate({ code: (e.target.value || '') as IamsarAssetPatternCode | '' })}
            className={inputCls}
          >
            <option value="">— pilih pola (keputusan planner) —</option>
            {PATTERN_CODES.map((code) => {
              const info = CATALOG.find((c) => c.code === code);
              return <option key={code} value={code}>{code} — {info?.name ?? code}{info && !info.geometric ? ' (non-geometrik)' : ''}</option>;
            })}
          </select>
        </div>
      </div>

      {/* Identitas dan jadwal koordinasi per Search Unit (Appendix H/T). */}
      <div className="grid grid-cols-2 gap-2 rounded border border-cyan-200 bg-cyan-50/70 p-2 md:grid-cols-5">
        <div><label className={labelCls}>SRU Call Sign</label><input value={plan.callSign} onChange={(e) => onUpdate({ callSign: e.target.value })} className={inputCls} placeholder="Call sign"/></div>
        <div><label className={labelCls}>Search Altitude (m)</label><input type="number" min="0" value={plan.searchAltitudeM || ''} onChange={(e) => onUpdate({ searchAltitudeM: Number(e.target.value) || 0 })} className={inputCls} placeholder="ditetapkan planner"/></div>
        <div><label className={labelCls}>ETA On-scene</label><input type="time" value={plan.arrivalTime} onChange={(e) => onUpdate({ arrivalTime: e.target.value })} className={inputCls}/></div>
        <div><label className={labelCls}>Commence Search</label><input type="time" value={plan.commenceTime} onChange={(e) => onUpdate({ commenceTime: e.target.value })} className={inputCls}/></div>
        <div><label className={labelCls}>Urutan Search</label><input type="number" min="0" step="1" value={plan.searchSequence || ''} onChange={(e) => onUpdate({ searchSequence: Number(e.target.value) || 0 })} className={inputCls}/></div>
        <div><label className={labelCls}>Peran / sensor</label><select value={plan.searchRole} onChange={(e) => onUpdate({ searchRole: (e.target.value || '') as IamsarAssetPatternPlan['searchRole'] })} className={inputCls}><option value="">— pilih —</option><option value="visual">Visual</option><option value="electronic">Electronic</option><option value="surface">Surface lookout</option></select></div>
        <p className="col-span-2 self-end text-[9px] text-slate-600 md:col-span-4">Acuan ketinggian dan waktu ditetapkan planner/ACO. Kolom ini merekam koordinasi; tidak mengatur clearance operasi.</p>
      </div>

      {/* ================= Baris 2: track spacing ================= */}
      <div className="grid grid-cols-1 gap-2 md:grid-cols-3">
        {needsS && (
          <div>
            <label className={labelCls}>Preliminary / Requested Track Spacing (NM)</label>
            <input
              type="number" step="0.1" min="0"
              value={plan.prelimSnm || ''}
              onChange={(e) => onUpdate({ prelimSnm: Number(e.target.value) || 0 })}
              placeholder="0 = belum ada (tanpa nilai standar otomatis)"
              className={`${inputCls} text-right font-mono font-bold`} suppressHydrationWarning
            />
            <input
              value={plan.prelimSource}
              onChange={(e) => onUpdate({ prelimSource: e.target.value })}
              placeholder="Sumber: rencana operasi / tasking / planner"
              className={`${inputCls} mt-1`} suppressHydrationWarning
            />
          </div>
        )}
        <div>
          <label className={labelCls}>Kolom Effort Allocation (Search Facility)</label>
          <select
            value={plan.eaColumn || ''}
            onChange={(e) => onUpdate({ eaColumn: Number(e.target.value) || 0 })}
            className={inputCls}
          >
            <option value="">— belum tertaut (S preliminary saja) —</option>
            {eaColumns.map((c) => (
              <option key={c.col} value={c.col}>
                Kolom {c.col} — S baris 10: {c.sNm != null ? `${c.sNm} NM` : 'belum diisi'} · So baris 9: {c.soNm != null ? `${c.soNm.toFixed(2)} NM` : '—'}
              </option>
            ))}
          </select>
          <span className="mt-0.5 block text-[9px] text-slate-500">
            S final hanya dari baris 10 kolom ini; So (baris 9) hanya referensi.
          </span>
        </div>
        <div>
          <label className={labelCls}>Track Spacing Efektif</label>
          <div className={`rounded border px-2 py-1.5 ${effS.source === 'ea-final' ? 'border-emerald-300 bg-emerald-50' : 'border-amber-300 bg-amber-50'}`}>
            <span className="block font-mono text-[9px] font-bold text-slate-900">
              {effS.sNm != null ? `${effS.sNm} NM` : '— belum tersedia'}
            </span>
            <span className="block text-[9px] leading-snug text-slate-600">{effS.note}</span>
            {needsS && plan.eaColumn >= 1 && eaCol && eaCol.sNm == null && (
              <span className="mt-0.5 block text-[9px] font-bold text-amber-800">
                Effort Allocation Pending — isi baris 10 kolom {plan.eaColumn} di worksheet EA.
              </span>
            )}
          </div>
        </div>
      </div>

      {/* ================= Baris 3: parameter geometri per pola ================= */}
      {plan.code !== '' && (
        <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
          {/* Pusat area / datum — PS/CS/CSC/SS/VS */}
          {(plan.code === 'PS' || plan.code === 'CS' || plan.code === 'CSC' || plan.code === 'SS' || plan.code === 'VS') && (
            <div className="md:col-span-2">
              <label className={labelCls}>{plan.code === 'SS' || plan.code === 'VS' ? 'Datum (pusat pola)' : 'Pusat Search Area (rectangle)'}</label>
              <div className="flex gap-1.5">
                <CoordinateFieldPopup axis="lat" value={plan.center?.lat ?? 0} onChange={(lat) => onUpdate({ center: { lat, lng: plan.center?.lng ?? 0 } })} className="w-full bg-white border border-slate-300 rounded px-2 py-1 text-right font-mono" />
                <CoordinateFieldPopup axis="lng" value={plan.center?.lng ?? 0} onChange={(lng) => onUpdate({ center: { lat: plan.center?.lat ?? 0, lng } })} className="w-full bg-white border border-slate-300 rounded px-2 py-1 text-right font-mono" />
              </div>
            </div>
          )}
          {/* Orientation — semua kecuali OS */}
          {plan.code !== 'OS' && (
            <div>
              <label className={labelCls}>Search Direction / Orientation (°T)</label>
              <input
                type="number" min="0" max="359" step="1"
                value={plan.orientationDeg || ''}
                onChange={(e) => onUpdate({ orientationDeg: Number(e.target.value) || 0 })}
                className={`${inputCls} text-right font-mono`} suppressHydrationWarning
              />
            </div>
          )}
          {/* Dimensi rectangle — PS/CS/CSC */}
          {(plan.code === 'PS' || plan.code === 'CS' || plan.code === 'CSC') && (
            <>
              <div>
                <label className={labelCls}>Dimensi Sumbu Utama (NM)</label>
                <input type="number" step="0.1" min="0" value={plan.lengthNm || ''} onChange={(e) => onUpdate({ lengthNm: Number(e.target.value) || 0 })} className={`${inputCls} text-right font-mono`} suppressHydrationWarning />
              </div>
              <div>
                <label className={labelCls}>Dimensi Lebar (NM)</label>
                <input type="number" step="0.1" min="0" value={plan.widthNm || ''} onChange={(e) => onUpdate({ widthNm: Number(e.target.value) || 0 })} className={`${inputCls} text-right font-mono`} suppressHydrationWarning />
              </div>
            </>
          )}
          {/* SS / VS — arah putar */}
          {(plan.code === 'SS' || plan.code === 'VS') && (
            <div>
              <label className={labelCls}>Arah Putar</label>
              <select value={plan.turnDirection} onChange={(e) => onUpdate({ turnDirection: (e.target.value || '') as 'right' | 'left' | '' })} className={inputCls}>
                <option value="">— pilih —</option>
                <option value="right">Kanan (starboard)</option>
                <option value="left">Kiri (port)</option>
              </select>
            </div>
          )}
          {/* VS — parameter sector (tanpa track spacing) */}
          {plan.code === 'VS' && (
            <>
              <div>
                <label className={labelCls}>Sector Angle (°)</label>
                <input type="number" min="1" max="359" step="1" value={plan.sectorAngleDeg || ''} onChange={(e) => onUpdate({ sectorAngleDeg: Number(e.target.value) || 0 })} className={`${inputCls} text-right font-mono`} suppressHydrationWarning />
              </div>
              <div>
                <label className={labelCls}>Radius / Panjang Leg (NM)</label>
                <input type="number" step="0.1" min="0" value={plan.sectorLegLengthNm || ''} onChange={(e) => onUpdate({ sectorLegLengthNm: Number(e.target.value) || 0 })} className={`${inputCls} text-right font-mono`} suppressHydrationWarning />
              </div>
              <div>
                <label className={labelCls}>Jumlah Leg (min 3)</label>
                <input type="number" min="3" step="1" value={plan.sectorLegCount || ''} onChange={(e) => onUpdate({ sectorLegCount: Number(e.target.value) || 0 })} className={`${inputCls} text-right font-mono`} suppressHydrationWarning />
              </div>
            </>
          )}
          {/* TSR/TSN — jalur track line */}
          {(plan.code === 'TSR' || plan.code === 'TSN') && (
            <>
              <div className="md:col-span-2">
                <label className={labelCls}>Track Line — Start (pesawat/kapal hilang)</label>
                <div className="flex gap-1.5">
                  <CoordinateFieldPopup axis="lat" value={plan.tlStart?.lat ?? 0} onChange={(lat) => onUpdate({ tlStart: { lat, lng: plan.tlStart?.lng ?? 0 } })} className="w-full bg-white border border-slate-300 rounded px-2 py-1 text-right font-mono" />
                  <CoordinateFieldPopup axis="lng" value={plan.tlStart?.lng ?? 0} onChange={(lng) => onUpdate({ tlStart: { lat: plan.tlStart?.lat ?? 0, lng } })} className="w-full bg-white border border-slate-300 rounded px-2 py-1 text-right font-mono" />
                </div>
              </div>
              <div className="md:col-span-2">
                <label className={labelCls}>Track Line — End</label>
                <div className="flex gap-1.5">
                  <CoordinateFieldPopup axis="lat" value={plan.tlEnd?.lat ?? 0} onChange={(lat) => onUpdate({ tlEnd: { lat, lng: plan.tlEnd?.lng ?? 0 } })} className="w-full bg-white border border-slate-300 rounded px-2 py-1 text-right font-mono" />
                  <CoordinateFieldPopup axis="lng" value={plan.tlEnd?.lng ?? 0} onChange={(lng) => onUpdate({ tlEnd: { lat: plan.tlEnd?.lat ?? 0, lng } })} className="w-full bg-white border border-slate-300 rounded px-2 py-1 text-right font-mono" />
                </div>
              </div>
              <div>
                <label className={labelCls}>Sisi Offset (keputusan planner)</label>
                <select value={plan.tlSide} onChange={(e) => onUpdate({ tlSide: (e.target.value || '') as 'right' | 'left' | '' })} className={inputCls}>
                  <option value="">— pilih —</option>
                  <option value="right">Kanan jalur</option>
                  <option value="left">Kiri jalur</option>
                </select>
              </div>
            </>
          )}
        </div>
      )}

      {/* Validasi geometri — fail-closed, tanpa koordinat rekaan */}
      {plan.code !== '' && geometry.error && (
        <div className="flex items-start gap-1.5 rounded border border-amber-300 bg-amber-50 px-2 py-1.5 text-[9px] text-amber-900">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span><b>CSP / Exit Point belum dapat ditentukan:</b> {geometry.error}</span>
        </div>
      )}

      {/* ================= CSP & Exit Point ================= */}
      <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
        {([
          { kind: 'csp' as const, title: 'Commence Search Point (CSP)', geo: geometry.csp, eff: points.csp, src: points.cspSource },
          { kind: 'exit' as const, title: 'Exit Point (waypoint terakhir)', geo: geometry.exit, eff: points.exit, src: points.exitSource },
        ]).map((row) => (
          <div key={row.kind} className="rounded border border-slate-300 bg-white px-2 py-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold text-slate-800">{row.title}</span>
              <span className={`rounded px-1.5 py-0.5 text-[9px] font-bold ${row.src === 'override' ? 'bg-pink-100 text-pink-900' : row.src === 'geometry' ? 'bg-violet-100 text-violet-900' : 'bg-slate-100 text-slate-600'}`}>
                {row.src === 'override' ? 'PLANNER OVERRIDE' : row.src === 'geometry' ? 'GEOMETRI PATTERN' : 'BELUM TERSEDIA'}
              </span>
            </div>
            <span className="mt-0.5 block font-mono text-[9px] text-slate-900">Geometri: {dms(row.geo)}</span>
            <span className="block font-mono text-[9px] font-bold text-violet-900">Dipakai transit: {dms(row.eff)}</span>
            {row.src === 'override' && (() => {
              const ov = row.kind === 'csp' ? plan.cspOverride : plan.exitOverride;
              return (
                <span className="block text-[9px] leading-snug text-pink-800">
                  Alasan: {ov?.reason || '—'}
                  {ov?.by ? ` · Planner: ${ov.by}` : ''}
                  {ov?.setAt ? ` · Diubah ${ov.setAt.slice(0, 19).replace('T', ' ')} UTC` : ''}
                  {ov ? ` · S saat override ${ov.ackSnm} NM` : ''}
                </span>
              );
            })()}
            <div className="mt-1">
              <span className="block text-[9px] font-bold uppercase tracking-wide text-slate-500">
                {plan.code === 'OS'
                  ? 'Override planner — WAJIB untuk Contour Search (tanpa geometri otomatis)'
                  : 'Override planner (opsional — koordinat geometri asli tetap tersimpan)'}
              </span>
              <OverrideEditor
                key={`${row.kind}-${row.src}`}
                kind={row.kind}
                plan={plan}
                onSetOverride={onSetOverride}
                onClearOverride={onClearOverride}
              />
            </div>
          </div>
        ))}
      </div>
      {points.overrideStale && (
        <div className="flex items-start gap-1.5 rounded border border-rose-300 bg-rose-50 px-2 py-1.5 text-[9px] text-rose-900">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span><b>Override tidak sesuai geometri terbaru</b> — {points.staleNote} Perbarui atau hapus override.</span>
        </div>
      )}

      {/* ================= Rute transit ================= */}
      <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
        <div className="rounded border border-blue-300 bg-blue-50/70 px-2 py-1.5 text-[9px]">
          <div className="flex items-center gap-1 font-bold text-blue-900"><Route className="h-3.5 w-3.5" /> Transit Go — Departure Point → CSP</div>
          <div className="mt-1 grid grid-cols-2 gap-1.5">
            <div>
              <label className={labelCls}>Nama Departure Point</label>
              <input value={plan.departureName} onChange={(e) => onUpdate({ departureName: e.target.value })} placeholder="kosong = pangkalan lembar" className={inputCls} suppressHydrationWarning />
            </div>
            <div>
              <label className={labelCls}>Posisi (kosong = pangkalan)</label>
              <div className="flex gap-1">
                <CoordinateFieldPopup axis="lat" value={plan.departurePos?.lat ?? 0} onChange={(lat) => onUpdate({ departurePos: { lat, lng: plan.departurePos?.lng ?? 0 } })} className="w-full bg-white border border-slate-300 rounded px-1.5 py-0.5 text-right font-mono" />
                <CoordinateFieldPopup axis="lng" value={plan.departurePos?.lng ?? 0} onChange={(lng) => onUpdate({ departurePos: { lat: plan.departurePos?.lat ?? 0, lng } })} className="w-full bg-white border border-slate-300 rounded px-1.5 py-0.5 text-right font-mono" />
              </div>
            </div>
            <div>
              <label className={labelCls}>Transit Speed Go (kt)</label>
              <input type="number" step="1" min="0" value={plan.transitSpeedGoKts || ''} onChange={(e) => onUpdate({ transitSpeedGoKts: Number(e.target.value) || 0 })} placeholder={`${asset.transitSpeedKts || 0} (lembar)`} className={`${inputCls} text-right font-mono`} suppressHydrationWarning />
            </div>
          </div>
        </div>
        <div className="rounded border border-amber-300 bg-amber-50/70 px-2 py-1.5 text-[9px]">
          <div className="flex items-center gap-1 font-bold text-amber-900"><Route className="h-3.5 w-3.5" /> Transit Back — Exit Point → Return Destination</div>
          <div className="mt-1 grid grid-cols-2 gap-1.5">
            <div>
              <label className={labelCls}>Nama Return Destination</label>
              <input value={plan.returnName} onChange={(e) => onUpdate({ returnName: e.target.value })} placeholder="kosong = pangkalan lembar" className={inputCls} suppressHydrationWarning />
            </div>
            <div>
              <label className={labelCls}>Posisi (alternate airfield / pelabuhan lain)</label>
              <div className="flex gap-1">
                <CoordinateFieldPopup axis="lat" value={plan.returnPos?.lat ?? 0} onChange={(lat) => onUpdate({ returnPos: { lat, lng: plan.returnPos?.lng ?? 0 } })} className="w-full bg-white border border-slate-300 rounded px-1.5 py-0.5 text-right font-mono" />
                <CoordinateFieldPopup axis="lng" value={plan.returnPos?.lng ?? 0} onChange={(lng) => onUpdate({ returnPos: { lat: plan.returnPos?.lat ?? 0, lng } })} className="w-full bg-white border border-slate-300 rounded px-1.5 py-0.5 text-right font-mono" />
              </div>
            </div>
            <div>
              <label className={labelCls}>Transit Speed Back (kt)</label>
              <input type="number" step="1" min="0" value={plan.transitSpeedBackKts || ''} onChange={(e) => onUpdate({ transitSpeedBackKts: Number(e.target.value) || 0 })} placeholder={`${asset.transitSpeedKts || 0} (lembar)`} className={`${inputCls} text-right font-mono`} suppressHydrationWarning />
            </div>
          </div>
        </div>
      </div>

      {/* CSC — hubungan kecepatan koordinasi §5.5.13 (HANYA untuk CSC) */}
      {plan.code === 'CSC' && domain === 'udara' && (
        <div className="rounded border border-teal-300 bg-teal-50/70 px-2 py-1.5 text-[9px] text-teal-900">
          <b>Coordinated Creeping Line (§5.5.13):</b> Vs = (S × Va) / (L + S) = ({effS.sNm ?? '—'} × {asset.searchSpeedKts || '—'}) / ({geometry.result?.segments[0]?.distanceNm?.toFixed(1) ?? '—'} + {effS.sNm ?? '—'}) = <b>{csc != null ? `${csc.toFixed(2)} kt` : '— (S/Va/L belum lengkap)'}</b> — kecepatan kapal permukaan pendamping. Rumus ini HANYA untuk CSC, bukan pola lain.
        </div>
      )}

      {/* ================= Skema peta ================= */}
      <div className="rounded border border-slate-300 bg-white p-2">
        <div className="mb-1 flex items-center justify-between">
          <span className="flex items-center gap-1 font-bold text-slate-800"><MapPin className="h-3.5 w-3.5 text-violet-700" /> Search Pattern Map (skema geometri — koordinat engine)</span>
          <span className="text-[9px] text-slate-500">▲ CSP · ■ Exit Point · ✚ Datum · ● Departure · ■ Return</span>
        </div>
        {sketch ? (
          <svg viewBox={`0 0 ${SK_W} ${SK_H}`} className="h-auto w-full max-w-3xl" role="img" aria-label="Skema search pattern dan rute transit">
            <rect x="0" y="0" width={SK_W} height={SK_H} fill="#f8fafc" />
            {sketch.lines.map((l, i) => (
              <line key={`l${i}`} x1={l.x1} y1={l.y1} x2={l.x2} y2={l.y2} stroke={l.color} strokeWidth={l.w ?? 2}
                strokeDasharray={l.dash ? '6 4' : undefined} className="cursor-help">
                <title>{l.label}</title>
              </line>
            ))}
            {sketch.markers.map((m, i) => (
              <Marker key={`m${i}`} x={m.x} y={m.y} color={m.color} shape={m.shape} label={m.label} />
            ))}
          </svg>
        ) : (
          <p className="px-2 py-6 text-center text-[9px] text-slate-500">
            Skema tampil setelah pattern &amp; parameter geometri lengkap (CSP/Exit dihitung engine atau di-override planner).
          </p>
        )}
      </div>

      {/* §18.2 — deteksi ketidakstabilan hasil iterasi */}
      {status === 'planner-review' && (
        <div className="rounded border border-rose-400 bg-rose-100 px-2.5 py-2 text-[9px] leading-snug text-rose-950">
          <b>Planner Review Required</b> — hasil perhitungan tidak stabil: pergantian nilai S tercatat {sChangeCount}×
          (batas iterasi {plan.maxIterations}){detectOscillation(plan) ? ' dan/atau terdeteksi pola osilasi hasil (A→B→A)' : ''}.
          Recalculation TIDAK berjalan sebagai loop tanpa batas (event-driven per perubahan nilai). Hasil terakhir TETAP
          ditampilkan dan tidak dikunci otomatis; planner wajib meninjau lalu mengonfirmasi sebelum hasil iterasi
          berikutnya diterapkan sebagai rencana final — selama ada perubahan yang belum dikonfirmasi, rencana final TIDAK dikunci.
        </div>
      )}

      {/* ================= Riwayat iterasi (berbatas, event-driven §18.2) ================= */}
      {plan.history.length > 0 && (
        <div className="rounded border border-slate-300 bg-white px-2 py-1.5">
          <div className="flex flex-wrap items-center justify-between gap-1">
            <span className="font-bold text-slate-800">Riwayat Iterasi Kalkulasi ({plan.history.length} entri — pergantian nilai S: {sChangeCount}×, batas {plan.maxIterations})</span>
            <span className="text-[9px] text-slate-500">Event-driven: setiap perubahan S/CSP/Exit/transit/OSE/Z = 1 iterasi tercatat (prev → baru)</span>
          </div>
          <div className="mt-1 overflow-x-auto">
            <table className="w-full border-collapse text-[9px]">
              <thead>
                <tr className="bg-slate-100 text-left text-slate-700">
                  <th className="border border-slate-200 px-1.5 py-1">#</th>
                  <th className="border border-slate-200 px-1.5 py-1">Waktu (UTC)</th>
                  <th className="border border-slate-200 px-1.5 py-1">S−1 → S (NM)</th>
                  <th className="border border-slate-200 px-1.5 py-1">Sumber</th>
                  <th className="border border-slate-200 px-1.5 py-1">CSP</th>
                  <th className="border border-slate-200 px-1.5 py-1">Exit</th>
                  <th className="border border-slate-200 px-1.5 py-1">Tr Go (NM)</th>
                  <th className="border border-slate-200 px-1.5 py-1">Tr Back (NM)</th>
                  <th className="border border-slate-200 px-1.5 py-1">Tr Go (menit)</th>
                  <th className="border border-slate-200 px-1.5 py-1">Tr Back (menit)</th>
                  <th className="border border-slate-200 px-1.5 py-1">OSE (menit)</th>
                  <th className="border border-slate-200 px-1.5 py-1">Z kolom (NM²)</th>
                  <th className="border border-slate-200 px-1.5 py-1">Pemicu</th>
                </tr>
              </thead>
              <tbody className="font-mono">
                {[...plan.history].reverse().map((it) => (
                  <tr key={it.n} className="border-t border-slate-200">
                    <td className="border border-slate-200 px-1.5 py-1">{it.n}</td>
                    <IterationTime at={it.at} />
                    <td className="border border-slate-200 px-1.5 py-1">
                      {it.prevSnm != null ? `${it.prevSnm.toFixed(2)} → ` : ''}{it.sNm != null ? it.sNm.toFixed(2) : '—'}
                    </td>
                    <td className="border border-slate-200 px-1.5 py-1">{it.sSource === 'ea-final' ? 'FINAL (EA b.10)' : 'PRELIMINARY'}</td>
                    <td className="border border-slate-200 px-1.5 py-1">{dms(it.csp)}</td>
                    <td className="border border-slate-200 px-1.5 py-1">{dms(it.exit)}</td>
                    <td className="border border-slate-200 px-1.5 py-1">{it.transitGoNm != null ? it.transitGoNm.toFixed(1) : '—'}</td>
                    <td className="border border-slate-200 px-1.5 py-1">{it.transitBackNm != null ? it.transitBackNm.toFixed(1) : '—'}</td>
                    <td className="border border-slate-200 px-1.5 py-1">{it.transitGoMin != null ? it.transitGoMin.toFixed(1) : '—'}</td>
                    <td className="border border-slate-200 px-1.5 py-1">{it.transitBackMin != null ? it.transitBackMin.toFixed(1) : '—'}</td>
                    <td className="border border-slate-200 px-1.5 py-1">{it.oseMinutes != null ? it.oseMinutes.toFixed(1) : '—'}</td>
                    <td className="border border-slate-200 px-1.5 py-1">{it.ztaNm2 != null ? it.ztaNm2.toFixed(2) : '—'}</td>
                    <td className="border border-slate-200 px-1.5 py-1">{it.trigger}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

/** Editor override per titik — posisi + alasan (state lokal, validasi alasan wajib). */
function OverrideEditor({ kind, plan, onSetOverride, onClearOverride }: {
  kind: 'csp' | 'exit';
  plan: IamsarAssetPatternPlan;
  onSetOverride: (kind: 'csp' | 'exit', pos: LatLng, reason: string, by: string) => void;
  onClearOverride: (kind: 'csp' | 'exit') => void;
}) {
  const current = kind === 'csp' ? plan.cspOverride : plan.exitOverride;
  const [pos, setPos] = useState<LatLng>(current?.pos ?? { lat: 0, lng: 0 });
  const [reason, setReason] = useState('');
  const [by, setBy] = useState('');
  return (
    <div className="mt-0.5 flex flex-wrap items-end gap-1.5">
      <div className="flex grow gap-1">
        <CoordinateFieldPopup axis="lat" value={pos.lat} onChange={(lat) => setPos((p) => ({ ...p, lat }))} className="w-full bg-white border border-slate-300 rounded px-1.5 py-0.5 text-right font-mono" />
        <CoordinateFieldPopup axis="lng" value={pos.lng} onChange={(lng) => setPos((p) => ({ ...p, lng }))} className="w-full bg-white border border-slate-300 rounded px-1.5 py-0.5 text-right font-mono" />
      </div>
      <input
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        placeholder={current ? `Alasan: ${current.reason}` : 'Alasan perubahan (wajib)'}
        className="grow rounded border border-slate-300 bg-white px-1.5 py-0.5 text-[9px]"
        suppressHydrationWarning
      />
      <input
        value={by}
        onChange={(e) => setBy(e.target.value)}
        placeholder={current?.by ? `Planner: ${current.by}` : 'Identitas planner (wajib)'}
        className="w-36 shrink-0 rounded border border-slate-300 bg-white px-1.5 py-0.5 text-[9px]"
        suppressHydrationWarning
      />
      <span className="flex shrink-0 flex-col gap-1">
        <button
          type="button"
          onClick={() => {
            const trimmed = reason.trim() || current?.reason?.trim() || '';
            if (trimmed === '') {
              window.alert('Alasan override wajib diisi (ketentuan Planner Override §6.2).');
              return;
            }
            const byTrim = by.trim() || current?.by?.trim() || '';
            if (byTrim === '') {
              window.alert('Identitas planner wajib diisi (ketentuan §18.1.6 — sumber & identitas perubahan koordinat disimpan).');
              return;
            }
            if (!(pos.lat !== 0 || pos.lng !== 0)) {
              window.alert('Koordinat override belum diisi — tanpa koordinat rekaan.');
              return;
            }
            onSetOverride(kind, pos, trimmed, byTrim);
          }}
          className="rounded bg-pink-700 px-1.5 py-0.5 text-[9px] font-bold text-white hover:bg-pink-600"
        >
          Simpan Override
        </button>
        {current && (
          <button
            type="button"
            onClick={() => onClearOverride(kind)}
            className="flex items-center gap-0.5 rounded border border-slate-300 bg-white px-1.5 py-0.5 text-[9px] font-bold text-slate-700 hover:bg-slate-50"
          >
            <Undo2 className="h-3 w-3" /> Hapus
          </button>
        )}
      </span>
    </div>
  );
}

/** Waktu iterasi — substring ISO (deterministik, aman SSR). */
function IterationTime({ at }: { at: string }) {
  const iso = at || '';
  return (
    <td className="border border-slate-200 px-1.5 py-1" suppressHydrationWarning>
      {iso.length >= 19 ? iso.slice(11, 19) : '—'}
    </td>
  );
}

/** Marker skema: bentuk berbeda agar CSP/Exit/datum/pangkalan tidak tertukar. */
function Marker({ x, y, color, shape, label }: { x: number; y: number; color: string; shape: 'circle' | 'square' | 'triangle' | 'cross'; label: string }) {
  return (
    <g className="cursor-help">
      <title>{label}</title>
      {shape === 'circle' && <circle cx={x} cy={y} r="5" fill={color} fillOpacity="0.85" stroke="#ffffff" />}
      {shape === 'square' && <rect x={x - 5} y={y - 5} width="10" height="10" fill={color} fillOpacity="0.85" stroke="#ffffff" />}
      {shape === 'triangle' && <polygon points={`${x},${y - 7} ${x - 6},${y + 5} ${x + 6},${y + 5}`} fill={color} stroke="#ffffff" />}
      {shape === 'cross' && (
        <g stroke={color} strokeWidth="2.5">
          <line x1={x - 6} y1={y} x2={x + 6} y2={y} />
          <line x1={x} y1={y - 6} x2={x} y2={y + 6} />
        </g>
      )}
    </g>
  );
}

/** Kompatibilitas domain (badge) — dipakai worksheet bila perlu. */
export const IAMSAR_ASSET_PATTERN_PANEL_DOMAIN = (d: 'udara' | 'laut'): string => (d === 'udara' ? 'ALUT UDARA' : 'ALUT LAUT');
