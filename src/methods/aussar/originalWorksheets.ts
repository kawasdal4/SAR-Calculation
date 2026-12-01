/**
 * WORKSHEET ASLI AUS SAR — registry + builder nilai overlay.
 *
 * Setiap tab profil AusSAR menampilkan lembar kerja ASLI (PDF digiti —
 * halaman Appendix K IAMSAR Vol II / lembar EST Basarnas, dirender sebagai
 * SVG vektor di public/worksheets/) di paling atas panel, dengan OVERLAY NILAI
 * hasil hitung aplikasi pada posisi kotak isian lembar aslinya.
 *
 * Nilai overlay BISA DIKLIK: bila nilainya bersumber dari tabel/kurva appendix
 * (Wu → Table I-5/I-6/I-9, Fw → I-7, Fs → I-8, Fv → I-10, POD → Figure I-12,
 * arus angin → Figure I-1, dst.) klik membuka dialog Manual SAR AUS tepat pada
 * tabel/sel rujukan (infrastruktur TableRefContext yang sama dengan nilai
 * worksheet di bawah panel).
 *
 * Koordinat x/y = PERSEN lebar/tinggi halaman PDF asli (pusat chip), diukur
 * dari bbox teks lembar (pdftotext -bbox) — bukan tebakan visual.
 */

import type { TableRefRequest } from '@/components/sar/TableRefContext';
import {
  computeW2Row,
  computeW8Row,
  W2_TARGET_OPTIONS,
  W2_VISIBILITY_LABELS,
  type SearchNumber,
  type W2Target,
  type W8Target,
} from './tables';
import {
  lookupLandWu,
  lookupLandFv,
  nearestLandTrackSpacing,
  LAND_SEARCH_HEIGHTS,
  type LandSearchPlatform,
  type LandSearchTarget,
  type LandVegetation,
} from './landTables';
import { computeAWA, computeASW, type AWAObservation, type ASWObservation } from '@/lib/sar/sarCalculations';
import { readFigureI12 } from './tables';

// ---------------------------------------------------------------------------
// Tipe publik
// ---------------------------------------------------------------------------

/** Payload rujukan tabel (ringkas — currentValue opsional, chip overlay tidak override). */
export type OverlayTableRef = Omit<TableRefRequest, 'currentValue'> & { currentValue?: number | null };

export interface WorksheetOverlayValue {
  /** Identitas stabil (key React). */
  id: string;
  /** Tooltip / keterangan nilai (mis. 'Practical Track Spacing (S) — 1000 ft'). */
  label: string;
  /** Pusat chip — persen lebar halaman asli (fallback tanpa kotak terkalibrasi). */
  x: number;
  /** Pusat chip — persen tinggi halaman asli (fallback tanpa kotak terkalibrasi). */
  y: number;
  /** Kunci kotak isian terkalibrasi (ausSarBoxes.ts) — mekanisme IAMSAR (pt). */
  box?: string;
  /** Teks pendek yang tampil di chip. */
  display: string;
  /** Rujukan tabel/kurva/figure — bila ada, chip bisa diklik → dialog Manual. */
  request?: OverlayTableRef;
}

export type AusSarWsDocId =
  | 'awa' | 'adw' | 'asw' | 'ws1' | 'ws2' | 'ws3' | 'ws4' | 'ws8'
  | 'est-air' | 'est-maritime';

export interface AusSarOriginalWorksheetDef {
  file: string;
  /** URL PDF asli (R2) — dirender pdf.js seperti mekanisme IAMSAR. */
  docUrl: string;
  /** Nomor halaman PDF (1-based) lembar ini. */
  pdfPage: number;
  title: string;
  source: string;
}

// ---------------------------------------------------------------------------
// Registry lembar asli (SVG di public/worksheets/)
// ---------------------------------------------------------------------------

const R2_BASE = 'https://pub-d8c83cfa4b484c65bc116392ce0fc1a0.r2.dev/SAR-Calc';

export const AUS_SAR_ORIGINAL_WORKSHEETS: Record<AusSarWsDocId, AusSarOriginalWorksheetDef> = {
  awa: {
    file: '/worksheets/aussar-awa.svg',
    docUrl: `${R2_BASE}/AWA%20Ws.pdf`,
    pdfPage: 1,
    title: 'Average Wind Aloft (AWA) Worksheet',
    source: 'IAMSAR Vol II 2022 — Appendix K-10',
  },
  adw: {
    file: '/worksheets/aussar-adw.svg',
    docUrl: `${R2_BASE}/Aeronautical%20Drift%20Ws.pdf`,
    pdfPage: 1,
    title: 'Aeronautical Drift Worksheet',
    source: 'IAMSAR Vol II 2022 — Appendix K-6',
  },
  asw: {
    file: '/worksheets/aussar-asw.svg',
    docUrl: `${R2_BASE}/ASW.pdf`,
    pdfPage: 1,
    title: 'Average Surface Wind (ASW) Worksheet',
    source: 'IAMSAR Vol II 2022 — Appendix K-19',
  },
  ws1: {
    file: '/worksheets/aussar-ws1.svg',
    docUrl: `${R2_BASE}/WORKSHEET.pdf`,
    pdfPage: 1,
    title: 'Worksheet 1: Maritime Planning (Datum & Search Area)',
    source: 'IAMSAR Vol II 2022 — Appendix K-2',
  },
  ws2: {
    file: '/worksheets/aussar-ws2.svg',
    docUrl: `${R2_BASE}/WORKSHEET.pdf`,
    pdfPage: 2,
    title: 'Worksheet No. 2 (Maritime)',
    source: 'IAMSAR Vol II 2022 — Appendix K-3',
  },
  ws3: {
    file: '/worksheets/aussar-ws3.svg',
    docUrl: `${R2_BASE}/WORKSHEET.pdf`,
    pdfPage: 3,
    title: 'Worksheet No. 3 (Land)',
    source: 'IAMSAR Vol II 2022 — Appendix K-4',
  },
  ws4: {
    file: '/worksheets/aussar-ws4.svg',
    docUrl: `${R2_BASE}/WORKSHEET.pdf`,
    pdfPage: 4,
    title: 'Worksheet No. 4 (Search Radius)',
    source: 'IAMSAR Vol II 2022 — Appendix K-5',
  },
  ws8: {
    file: '/worksheets/aussar-ws8.svg',
    docUrl: `${R2_BASE}/WORKSHEET.pdf`,
    pdfPage: 5,
    title: 'Worksheet No. 8 (Cumulative POSC — Maritime)',
    source: 'IAMSAR Vol II 2022 — Appendix K-9',
  },
  'est-air': {
    file: '/worksheets/aussar-est-air.svg',
    docUrl: `${R2_BASE}/EST%20Air%20Asset%20_color.pdf`,
    pdfPage: 1,
    title: 'OSE & EST Worksheet for Air Asset',
    source: 'Lembar EST Aset Udara (Basarnas)',
  },
  'est-maritime': {
    file: '/worksheets/aussar-est-maritime.svg',
    docUrl: `${R2_BASE}/EST%20Maritime%20Asset%20_color.pdf`,
    pdfPage: 1,
    title: 'OSE & EST Worksheet for Maritime Asset',
    source: 'Lembar EST Aset Laut (Basarnas)',
  },
};

// ---------------------------------------------------------------------------
// Util
// ---------------------------------------------------------------------------

const fmt = (v: number | null | undefined, digits = 1, suffix = ''): string =>
  typeof v === 'number' && Number.isFinite(v) ? `${v.toFixed(digits)}${suffix}` : '—';

const deg = (v: number | null | undefined, digits = 0): string =>
  typeof v === 'number' && Number.isFinite(v) && v > 0 ? `${v.toFixed(digits)}°T` : '—';

/** Rujukan Figure I-12 (kurva POD ter-digitalisasi) — titik (coverage, POD). */
function podRef(source: string, coverage: number, pod: number, searchNumber: number): OverlayTableRef {
  return {
    docId: 'appendix-i',
    page: 11,
    tableId: 'FIG-I-12',
    sourceLabel: source,
    currentValue: pod,
    currentValueLabel: `${fmt(pod, 1)} %`,
    allowOverride: false,
    curvePoint: { coverage, pod, searchNumber },
  };
}

// ---------------------------------------------------------------------------
// AWA — Appendix K-10 (halaman 653.622 × 900.236 pt)
// ---------------------------------------------------------------------------

export interface AwaOverlayCtx {
  observations?: AWAObservation[];
  awaDirFrom?: number;
  awaSpeed?: number;
  awaValid?: boolean;
}

export function buildAwaOverlays(ctx: AwaOverlayCtx): WorksheetOverlayValue[] {
  const values: WorksheetOverlayValue[] = [];
  const obs = ctx.observations ?? [];
  const rowY = [28.6, 30.6, 32.7, 34.8, 36.9, 38.9, 41.0, 43.1];
  const result = obs.length > 0 ? computeAWA(obs, 0) : null;

  obs.slice(0, 8).forEach((o, i) => {
    const y = rowY[i];
    const alt = o.altitudeFt ?? (o.altLow !== undefined ? o.altLow : undefined);
    values.push({ id: `obs-alt-${i}`, label: `Baris ${i + 1} — Altitude of observation (ft)`, x: 15, y, display: fmt(alt, 0) });
    values.push({ id: `obs-dir-${i}`, label: `Baris ${i + 1} — Wind direction (B)`, x: 49, y, display: deg(o.windDirFrom) });
    values.push({ id: `obs-spd-${i}`, label: `Baris ${i + 1} — Wind speed (C)`, x: 60.5, y, display: fmt(o.windSpeed, 1, ' kts') });
    values.push({
      id: `obs-con-${i}`,
      label: `Baris ${i + 1} — Wind contribution (A × C)`,
      x: 72.5,
      y,
      display: fmt(alt && o.windSpeed ? (alt / 1000) * o.windSpeed : null, 1, ' kts'),
    });
  });

  values.push({
    id: 'total-alt-loss',
    label: 'Total altitude loss (D) — ribuan kaki',
    x: 39,
    y: 48.3,
    display: fmt(result?.totalAltLossKft, 1),
  });
  values.push({
    id: 'vector-sum-dir',
    label: 'Vector sum of contributions — arah (E)',
    x: 62,
    y: 48.3,
    display: deg(ctx.awaValid ? ctx.awaDirFrom : undefined),
  });
  values.push({
    id: 'vector-sum-spd',
    label: 'Vector sum of contributions — laju (F)',
    x: 73.5,
    y: 48.3,
    display: fmt(ctx.awaValid ? ctx.awaSpeed : undefined, 2, ' kts'),
  });
  values.push({
    id: 'awa-dir',
    label: 'Average wind aloft (AWA) — arah (E)°T',
    x: 52,
    y: 52.9,
    display: deg(ctx.awaValid ? ctx.awaDirFrom : undefined),
  });
  values.push({
    id: 'awa-spd',
    label: 'Average wind aloft (AWA) — laju (F/D) kts',
    x: 65,
    y: 52.9,
    display: fmt(ctx.awaValid ? ctx.awaSpeed : undefined, 2, ' kts'),
  });
  return values;
}

// ---------------------------------------------------------------------------
// ADW — Aeronautical Drift (K-6, 653.622 × 900.236 pt)
// ---------------------------------------------------------------------------

export interface AdwOverlayCtx {
  aircraft?: {
    incidentPos?: { lat: number; lng: number } | null;
    altLossFt?: number | null;
    rateOfDescent?: number | null;
    timeOfDescentMin?: number | null;
    glideDistanceNm?: number | null;
    glideDir?: number | null;
    windDir?: number | null;
    windDisplacementNm?: number | null;
    displacementDir?: number | null;
    displacementNm?: number | null;
    descentHeading?: number | null;
    awaDir?: number | null;
    awaSpeed?: number | null;
    landingPos?: { lat: number; lng: number } | null;
  } | null;
  parachute?: AdwOverlayCtx['aircraft'];
}

const adwRowY: Record<string, number> = {
  incident: 28.5, latlng: 30.9, hmin: 40.6, hsurf: 43.1, altloss: 45.5, glide: 48.0,
  tas: 50.4, rod: 52.8, td: 55.3, dg: 57.7, hdg: 60.1, awa: 62.6, dw: 65.0,
  ag: 67.4, datetime: 69.7, endll: 74.9,
};

function adwSideOverlays(side: 'AC' | 'CH', d: NonNullable<AdwOverlayCtx['aircraft']>, xBase: number): WorksheetOverlayValue[] {
  const tas = d.timeOfDescentMin && d.timeOfDescentMin > 0 && d.glideDistanceNm
    ? d.glideDistanceNm / (d.timeOfDescentMin / 60) : null;
  const v: WorksheetOverlayValue[] = [
    { id: `${side}-altloss`, label: `${side} — Altitude loss (Alt Loss = Hmin − Hsurf) ft`, x: xBase, y: adwRowY.altloss, display: fmt(d.altLossFt, 0) },
    { id: `${side}-tas`, label: `${side} — Glide true air speed (TASg) kts`, x: xBase, y: adwRowY.tas, display: fmt(tas, 1) },
    { id: `${side}-rod`, label: `${side} — Rate of descent (kg) ft/min`, x: xBase, y: adwRowY.rod, display: fmt(d.rateOfDescent, 0) },
    { id: `${side}-td`, label: `${side} — Time of descent (td = Alt Loss / kg) min`, x: xBase, y: adwRowY.td, display: fmt(d.timeOfDescentMin, 1) },
    { id: `${side}-dg`, label: `${side} — Glide true distance (dg = TASg × td/60) NM`, x: xBase, y: adwRowY.dg, display: fmt(d.glideDistanceNm, 1) },
    { id: `${side}-hdg`, label: `${side} — Descent heading (if unknown, leave blank)`, x: xBase, y: adwRowY.hdg, display: deg(d.descentHeading) },
    { id: `${side}-awa-dir`, label: `${side} — Average wind aloft during glide (AWAg) — arah`, x: xBase - 9, y: adwRowY.awa, display: deg(d.awaDir) },
    { id: `${side}-awa-spd`, label: `${side} — Average wind aloft during glide (AWAg) — laju kts`, x: xBase + 7.5, y: adwRowY.awa, display: fmt(d.awaSpeed, 2, ' kts') },
    { id: `${side}-dw-dir`, label: `${side} — Downwind drift/displacement due to average wind (dwg) — arah`, x: xBase - 9, y: adwRowY.dw, display: deg(d.windDir) },
    { id: `${side}-dw-nm`, label: `${side} — dwg = td × AWA/60 NM`, x: xBase + 7.5, y: adwRowY.dw, display: fmt(d.windDisplacementNm, 1, ' NM') },
    { id: `${side}-ag-dir`, label: `${side} — Aircraft/parachute displacement (ag = dg + dw) — arah`, x: xBase - 9, y: adwRowY.ag, display: deg(d.displacementDir) },
    { id: `${side}-ag-nm`, label: `${side} — ag = dg + dw NM`, x: xBase + 7.5, y: adwRowY.ag, display: fmt(d.displacementNm, 1, ' NM') },
    { id: `${side}-endll`, label: `${side} — Latitude at end of glide (Total probable error of position → A.5)`, x: xBase + 2, y: adwRowY.endll, box: `${side}-endll`, display: d.landingPos ? d.landingPos.lat.toFixed(4) : '—' },
    { id: `${side}-endll-lng`, label: `${side} — Longitude at end of glide`, x: xBase + 8, y: adwRowY.endll, box: `${side}-endll-lng`, display: d.landingPos ? d.landingPos.lng.toFixed(4) : '—' },
  ];
  return v;
}

export function buildAdwOverlays(ctx: AdwOverlayCtx): WorksheetOverlayValue[] {
  const values: WorksheetOverlayValue[] = [];
  const ac = ctx.aircraft ?? null;
  const ch = ctx.parachute ?? null;
  const pos = ac?.incidentPos ?? ch?.incidentPos ?? null;
  if (pos) {
    values.push({ id: 'incident-ll', label: 'A.2 — Latitude, longitude (incident/bailout position)', x: 58, y: adwRowY.latlng, box: 'incident-ll', display: pos.lat.toFixed(4) });
    values.push({ id: 'incident-ll-lng', label: 'A.2 — Longitude (incident/bailout position)', x: 66, y: adwRowY.latlng, box: 'incident-ll-lng', display: pos.lng.toFixed(4) });
  }
  // Section B diisi dua kali (aircraft & parachute) — chip AC di kotak isian,
  // chip CH di margin kanan bila keduanya aktif.
  if (ac) values.push(...adwSideOverlays('AC', ac, 71));
  if (ch) values.push(...adwSideOverlays('CH', ch, ac ? 89 : 71));
  return values;
}

// ---------------------------------------------------------------------------
// ASW — Average Surface Wind (K-19, 651.968 × 898.583 pt)
// ---------------------------------------------------------------------------

export interface AswOverlayCtx {
  observations?: ASWObservation[];
  aswDirFrom?: number;
  aswSpeed?: number;
  aswErr?: number;
  aswdve?: number;
  totalHours?: number;
}

export function buildAswOverlays(ctx: AswOverlayCtx): WorksheetOverlayValue[] {
  const values: WorksheetOverlayValue[] = [];
  const obs = ctx.observations ?? [];
  const rowY = [31.6, 33.7, 35.7, 37.8, 40.0, 42.0, 44.1, 46.2];
  const result = obs.length > 0 ? computeASW(obs) : null;

  obs.slice(0, 8).forEach((o, i) => {
    const y = rowY[i];
    values.push({ id: `obs-hours-${i}`, label: `Baris ${i + 1} — Number of hours (A)`, x: 45.5, y, display: fmt(o.hours, 2, ' jam') });
    values.push({ id: `obs-dir-${i}`, label: `Baris ${i + 1} — Wind direction (B)`, x: 57.5, y, display: deg(o.windDirFrom) });
    values.push({ id: `obs-spd-${i}`, label: `Baris ${i + 1} — Wind speed (C)`, x: 69, y, display: fmt(o.windSpeed, 1, ' kts') });
    values.push({
      id: `obs-con-${i}`,
      label: `Baris ${i + 1} — Wind contribution (A × C)`,
      x: 81.5,
      y,
      display: fmt(o.hours * o.windSpeed, 1, ' NM'),
    });
  });

  values.push({ id: 'total-hours', label: 'Total hours (D)', x: 38, y: 51.6, display: fmt(result?.totalHours ?? ctx.totalHours, 2, ' jam') });
  values.push({ id: 'vector-dir', label: 'Vector sum of contributions — arah (E)', x: 63, y: 51.6, display: deg(ctx.aswDirFrom) });
  values.push({ id: 'vector-nm', label: 'Vector sum of contributions — jarak (F) NM', x: 75.5, y: 51.6, display: fmt(result?.totalWindVector?.mag, 1, ' NM') });
  values.push({ id: 'asw-dir', label: 'Average surface wind (ASW) — arah (E)°T', x: 64, y: 55.9, display: deg(ctx.aswDirFrom) });
  values.push({ id: 'asw-spd', label: 'Average surface wind (ASW) — laju (F/D) kts', x: 77, y: 55.9, display: fmt(ctx.aswSpeed, 2, ' kts') });
  values.push({ id: 'aswv', label: 'B.1 — Probable error of the average surface wind (ASWv) kts', x: 79, y: 60.0, display: fmt(ctx.aswErr, 2, ' kts') });
  values.push({ id: 'aswdve', label: 'B.2 — Probable error of drift velocity (ASWDVe) kts', x: 79, y: 62.3, display: fmt(ctx.aswdve, 2, ' kts') });
  return values;
}

// ---------------------------------------------------------------------------
// Worksheet 1 — Maritime Planning (K-2, 595 × 842 pt)
// ---------------------------------------------------------------------------

export interface Ws1OverlayCtx {
  lkp?: { lat: number; lng: number } | null;
  totalHours?: number;
  seaCurrentDir?: number | null;
  seaCurrentSpeed?: number | null;
  aswDirFrom?: number;
  aswSpeed?: number;
  latitude?: number;
  leewaySpeed?: number | null;
  leewayDivLeft?: number | null;
  leewayDivRight?: number | null;
  leewayObjectLabel?: string | null;
  dL?: number | null;
  dR?: number | null;
  deL?: number | null;
  deR?: number | null;
  De?: number | null;
  xErr?: number | null;
  yErr?: number | null;
  E?: number | null;
  fs?: number | null;
  R?: number | null;
  Ao?: number | null;
}

/** Rujukan Figure I-1 (arus angin) — hanya gambar, tanpa override. */
function figI1Ref(source: string): OverlayTableRef {
  return { docId: 'appendix-i', page: 2, tableId: 'FIG-I-1', sourceLabel: source, currentValue: null, allowOverride: false };
}

export function buildWs1Overlays(ctx: Ws1OverlayCtx): WorksheetOverlayValue[] {
  const hours = ctx.totalHours ?? 0;
  const scDist = ctx.seaCurrentSpeed ? ctx.seaCurrentSpeed * hours : null;
  return [
    { id: 'lkp', label: 'LKP (lat/long)', x: 47, y: 14.8, display: ctx.lkp ? `${ctx.lkp.lat.toFixed(4)}, ${ctx.lkp.lng.toFixed(4)}` : '—' },
    { id: 'hours', label: 'Hours of drift (a) — jam', x: 46, y: 21.0, display: fmt(hours, 2, ' jam') },
    { id: 'sc-dir', label: 'Sea / tidal current — arah (°T)', x: 48.5, y: 25.4, display: deg(ctx.seaCurrentDir) },
    { id: 'sc-spd', label: 'Sea / tidal current — laju (knots)', x: 60, y: 25.4, display: fmt(ctx.seaCurrentSpeed, 2, ' kts') },
    { id: 'sc-dist', label: 'Sea current vector/distance (a hrs × knots) nm', x: 55, y: 28.5, display: fmt(scDist, 1, ' NM') },
    { id: 'sw-dir', label: 'Surface winds — arah (°T)', x: 42, y: 33.7, display: deg(ctx.aswDirFrom) },
    { id: 'sw-spd', label: 'Surface winds — laju (knots)', x: 53, y: 33.7, display: fmt(ctx.aswSpeed, 2, ' kts') },
    { id: 'wc', label: 'Wind current vector (a hours × knots, Figure I-1)', x: 54, y: 39.6, display: fmt(ctx.aswSpeed ? 0.036 * ctx.aswSpeed * hours : null, 1, ' NM'), request: figI1Ref('Worksheet 1 — Wind current vector (Figure I-1)') },
    { id: 'lw-l', label: 'Leeway vector L W (L) — arah (°T)', x: 47, y: 47.8, display: deg(ctx.leewayDivLeft) },
    { id: 'lw-r', label: 'Leeway vector L W (R) — arah (°T)', x: 61, y: 47.8, display: deg(ctx.leewayDivRight) },
    { id: 'lw-spd', label: 'Leeway speed (Multiplier × Wind Speed) — knots', x: 42, y: 50.3, display: fmt(ctx.leewaySpeed, 2, ' kts') },
    { id: 'lw-dist', label: 'Leeway distance (Leeway speed × a hrs) nm', x: 55, y: 54.8, display: fmt(ctx.leewaySpeed ? ctx.leewaySpeed * hours : null, 1, ' NM') },
    { id: 'dl', label: 'Distance (L) nm', x: 45, y: 59.8, display: fmt(ctx.dL, 1, ' NM') },
    { id: 'dr', label: 'Distance (R) nm', x: 74, y: 59.8, display: fmt(ctx.dR, 1, ' NM') },
    { id: 'del', label: 'd(L) → de (L) nm', x: 45, y: 62.7, display: fmt(ctx.deL, 1, ' NM') },
    { id: 'der', label: 'd(R) → de (R) nm', x: 74, y: 62.7, display: fmt(ctx.deR, 1, ' NM') },
    { id: 'de', label: 'De — Total drift error (nm)', x: 60, y: 65.0, display: fmt(ctx.De, 1, ' NM') },
    { id: 'x-err', label: 'Search craft error (x) — Table J-1 [1, 2 atau 3] nm', x: 47, y: 71.8, display: fmt(ctx.xErr, 1, ' NM') },
    { id: 'y-err', label: 'Search craft error (y) — Table J-1 [1, 2 atau 3] nm', x: 76, y: 71.8, display: fmt(ctx.yErr, 1, ' NM') },
    { id: 'e', label: 'Total probable error (E) = √(De² + x² + y²)', x: 46, y: 78.5, display: fmt(ctx.E, 1, ' NM') },
    { id: 'r', label: 'Search radius (E × fs) nm', x: 46, y: 86.0, display: fmt(ctx.R, 1, ' NM') },
    { id: 'r-round', label: 'Search radius rounded up to whole figure — nm', x: 46, y: 88.7, display: ctx.R != null ? fmt(Math.ceil(ctx.R), 0, ' NM') : '—' },
    { id: 'ao', label: 'Search area (nm²)', x: 46, y: 91.3, display: fmt(ctx.Ao, 1, ' NM²') },
  ];
}

// ---------------------------------------------------------------------------
// Worksheet 2 — Maritime (K-3) & Worksheet 8 (K-9): kolom ketinggian mata
// ---------------------------------------------------------------------------

const W2_HEIGHTS = [500, 1000, 1500, 2000] as const;
/** x pusat kolom ketinggian 500/1000/1500/2000 ft pada lembar K-3. */
const W2_COL_X = [36, 49, 61, 75];
const W8_COL_X = [38, 54, 68];
const W8_EYES = ['8', '14', 'MERSHIP'] as const;

export interface Ws2OverlayCtx {
  platform?: 'fixed-wing' | 'helicopter' | '';
  tasKts?: number;
  target?: W2Target | '';
  targetLabel?: string | null;
  visibilityIndex?: number;
  windKts?: number;
  caseWindKts?: number;
  caseWaveHeightM?: number;
  fatigue?: 'Yes' | 'No' | '';
  searchNumber?: SearchNumber | 0;
  piwFlotationKnown?: boolean;
  areaAoNm2?: number;
  hoursAvailable?: number;
  fwOverride?: number;
  fsOverride?: number;
  wuOverrides?: Record<string, number>;
  /** Ketinggian terpilih di worksheet (kolom aktif). */
  selectedHeight?: 500 | 1000 | 1500 | 2000;
}

interface WsRowSpec {
  id: string;
  label: string;
  y: number;
  ref?: (colIdx: number, heightLabel: string) => OverlayTableRef | undefined;
}

function w2RowSpecs(ctx: Ws2OverlayCtx): WsRowSpec[] {
  const vis = ctx.visibilityIndex != null && ctx.visibilityIndex >= 0 ? W2_VISIBILITY_LABELS[ctx.visibilityIndex] : undefined;
  const page = ctx.platform === 'helicopter' ? 15 : 13;
  const tableId = ctx.platform === 'helicopter' ? 'I-6' : 'I-5';
  const fsPage = 17;
  return [
    {
      id: 'wu', label: 'Uncorrected Sweep Width (Wu)', y: 22.5,
      ref: (ci, h) => ({
        docId: 'appendix-i', page, tableId, groupKey: h, rowKey: ctx.target || undefined, colKey: vis,
        sourceLabel: `Worksheet 2 — Wu (Table ${tableId} · ${h} ft)`,
        allowOverride: false,
      }),
    },
    {
      id: 'fw', label: 'Maritime Weather Correction Factor (Fw) — Table I-7', y: 26.4,
      ref: () => ({ docId: 'appendix-i', page: 16, tableId: 'I-7', sourceLabel: 'Worksheet 2 — Fw (Table I-7)', allowOverride: false }),
    },
    {
      id: 'fs', label: 'Speed Correction Factor (Fs) — Table I-8', y: 29.2,
      ref: () => ({ docId: 'appendix-i', page: fsPage, tableId: 'I-8', sourceLabel: 'Worksheet 2 — Fs (Table I-8)', allowOverride: false }),
    },
    { id: 'w', label: 'Sweep Width Factor W = Wu·Fw·Fs·Ff', y: 39.4 },
    { id: 's', label: 'Practical Track Spacing S (NM)', y: 42.5 },
    { id: 'c', label: 'Coverage Factor C = W/S', y: 45.6 },
    { id: 'pod', label: 'Probability of Detection (POD) — Figure I-12', y: 48.7 },
    { id: 'a', label: 'Search Area A (SQ NM) — dari Worksheet 1', y: 51.9 },
    { id: 't', label: 'Search Hours (T) Required at 120 KTS (V)', y: 54.2 },
  ];
}

export function buildWs2Overlays(ctx: Ws2OverlayCtx): WorksheetOverlayValue[] {
  const values: WorksheetOverlayValue[] = [];
  const specs = w2RowSpecs(ctx);
  W2_HEIGHTS.forEach((height, ci) => {
    const row = computeW2Row({
      platform: ctx.platform ?? '',
      target: ctx.target ?? '',
      heightFt: height,
      visibilityIndex: ctx.visibilityIndex ?? -1,
      windKts: ctx.windKts ?? 0,
      caseWindKts: ctx.caseWindKts,
      caseWaveHeightM: ctx.caseWaveHeightM,
      tasKts: ctx.tasKts ?? 0,
      fatigue: ctx.fatigue ?? '',
      searchNumber: ctx.searchNumber ?? 0,
      piwFlotationKnown: ctx.piwFlotationKnown,
      areaAoNm2: ctx.areaAoNm2,
      overrides: { fw: ctx.fwOverride, fs: ctx.fsOverride, Wu: ctx.wuOverrides?.[String(height)] },
    });
    const ready = row.ready;
    const x = W2_COL_X[ci];
    const h = `${height}`;
    const sel = ctx.selectedHeight === height ? ' (aktif)' : '';
    const push = (spec: WsRowSpec, display: string, request?: OverlayTableRef) => {
      values.push({ id: `${spec.id}-${h}`, label: `${spec.label} — ${h} ft${sel}`, x, y: spec.y, box: `${spec.id}-${ci}`, display, request });
    };
    const number = (v: number, digits = 1) => (ready && Number.isFinite(v) ? v.toFixed(digits) : '—');
    push(specs[0], number(row.Wu, 1), specs[0].ref?.(ci, h) ? { ...specs[0].ref!(ci, h)!, currentValue: row.Wu, currentValueLabel: `${row.Wu.toFixed(1)} NM` } : undefined);
    push(specs[1], number(row.fw, 2), { ...specs[1].ref!(ci, h)!, currentValue: row.fw, currentValueLabel: row.fw.toFixed(2) });
    push(specs[2], number(row.fs, 2), { ...specs[2].ref!(ci, h)!, currentValue: row.fs, currentValueLabel: row.fs.toFixed(2) });
    push(specs[3], number(row.W, 2));
    push(specs[4], number(row.S, 1));
    push(specs[5], number(row.C, 2));
    push(specs[6], number(row.POD, 1), podRef(`Worksheet 2 — POD (Figure I-12, ${h} ft)`, row.C, row.POD, Number(ctx.searchNumber) || 1));
    push(specs[7], ctx.areaAoNm2 ? ctx.areaAoNm2.toFixed(1) : '—');
    push(specs[8], number(row.T, 1));
  });
  // Header worksheet 2 — kotak titik-titik terkalibrasi pada lembar asli
  const platformLabel = ctx.platform === 'helicopter' ? 'Helicopter' : ctx.platform === 'fixed-wing' ? 'Fixed-wing aircraft' : null;
  const targetMeta = ctx.target ? W2_TARGET_OPTIONS.find((t) => t.id === ctx.target) : undefined;
  const visLabel = ctx.visibilityIndex != null && ctx.visibilityIndex >= 0 ? W2_VISIBILITY_LABELS[ctx.visibilityIndex] : null;
  values.push({ id: 'hdr-platform', label: 'Search Platform', x: 20, y: 16.4, box: 'hdr-platform', display: platformLabel ?? '' });
  values.push({ id: 'hdr-tas', label: 'Search Platform TAS (kts)', x: 42, y: 14.6, box: 'hdr-tas', display: ctx.tasKts ? `${ctx.tasKts}` : '' });
  values.push({ id: 'hdr-object', label: 'Search Object', x: 80, y: 16.4, box: 'hdr-object', display: targetMeta?.label ?? '' });
  values.push({ id: 'hdr-visibility', label: 'MET Visibility (KM)', x: 16, y: 20.2, box: 'hdr-visibility', display: visLabel ?? '' });
  values.push({ id: 'hdr-wind', label: 'Wind (kts)', x: 33, y: 20.2, box: 'hdr-wind', display: ctx.windKts ? `${Math.round(ctx.windKts)}` : '' });
  return values;
}

// ---------------------------------------------------------------------------
// Worksheet 3 — Land (K-4)
// ---------------------------------------------------------------------------

export interface Ws3OverlayCtx {
  platform?: LandSearchPlatform | '';
  target?: LandSearchTarget | '';
  visibilityKm?: number;
  vegetation?: LandVegetation | '15-60' | '60-85' | '+85' | '-';
  fatigue?: 'Yes' | 'No' | null;
  searchNumber?: SearchNumber | null;
  searchSpeedKts?: number;
  areaA?: number | null;
  hoursAvailable?: number;
  fvOverride?: number;
  wuOverrides?: Record<string, number>;
}

function normVegetation(v: Ws3OverlayCtx['vegetation']): LandVegetation | null {
  if (v === 'under-15' || v === '15-60' || v === '60-85' || v === 'over-85') return v;
  if (v === '+85') return 'over-85';
  return null;
}

export function buildWs3Overlays(ctx: Ws3OverlayCtx): WorksheetOverlayValue[] {
  const values: WorksheetOverlayValue[] = [];
  const heights = LAND_SEARCH_HEIGHTS;
  const vis = ctx.visibilityKm ?? 0;
  const veg = normVegetation(ctx.vegetation);
  const fv = ctx.fvOverride !== undefined && ctx.fvOverride > 0 ? ctx.fvOverride : lookupLandFv(ctx.target || null, veg);
  const ff = ctx.fatigue === null || ctx.fatigue === undefined ? null : ctx.fatigue === 'Yes' ? 0.9 : 1.0;
  // Baris y lembar K-4 (persen): Wu 23.5, Fv 27.5, Ff 30.5, W 34.7, S 37.8, C 41.0, POD 44.1, A 47.2, T 49.6
  const Y = { wu: 23.5, fv: 27.5, ff: 30.5, w: 34.7, s: 37.8, c: 41.0, pod: 44.1, a: 47.2, t: 49.6 };
  heights.forEach((height, ci) => {
    const ov = ctx.wuOverrides?.[String(height)];
    const wu = ov !== undefined && ov > 0 ? ov : lookupLandWu(ctx.target || null, height, vis);
    const w = wu !== null && fv !== null && ff !== null ? Number((wu * fv * ff).toFixed(2)) : null;
    const s = w !== null && ctx.platform ? nearestLandTrackSpacing(w, ctx.platform) : null;
    const c = w !== null && s ? w / s : null;
    const pod = c !== null && ctx.searchNumber ? readPod(c, ctx.searchNumber) : null;
    const x = W2_COL_X[ci];
    const selSuffix = '';
    const push = (id: string, label: string, y: number, display: string, request?: OverlayTableRef) =>
      values.push({ id: `${id}-${height}`, label: `${label} — ${height} ft${selSuffix}`, x, y, box: `${id}-${ci}`, display, request });
    push('wu', 'Uncorrected Sweep Width (Wu) — Table I-9', Y.wu, wu !== null ? wu.toFixed(1) : '—', {
      docId: 'appendix-i', page: 18, tableId: 'I-9', groupKey: `${height}`,
      sourceLabel: `Worksheet 3 — Wu (Table I-9 · ${height} ft)`,
      currentValue: wu ?? null, currentValueLabel: wu !== null ? `${wu.toFixed(1)} NM` : undefined,
      allowOverride: false,
    });
    push('fv', 'Terrain/Vegetation Correction Factor (Fv) — Table I-10', Y.fv, fv !== null ? fv.toFixed(2) : '—', {
      docId: 'appendix-i', page: 19, tableId: 'I-10',
      sourceLabel: 'Worksheet 3 — Fv (Table I-10)',
      currentValue: fv ?? null, currentValueLabel: fv !== null ? fv.toFixed(2) : undefined,
      allowOverride: false,
    });
    push('ff', 'Fatigue Correction Factor (Ff)', Y.ff, ff !== null ? ff.toFixed(2) : '—');
    push('w', 'Sweep Width Factor W = Wu·Fv·Ff', Y.w, w !== null ? w.toFixed(2) : '—');
    push('s', 'Practical Track Spacing S (NM)', Y.s, s !== null ? s.toFixed(1) : '—');
    push('c', 'Coverage Factor C = W/S', Y.c, c !== null ? c.toFixed(2) : '—');
    push('pod', 'Probability of Detection (POD) — Figure I-12', Y.pod, pod !== null ? pod.toFixed(1) : '—',
      c !== null && pod !== null ? podRef(`Worksheet 3 — POD (Figure I-12, ${height} ft)`, c, pod, Number(ctx.searchNumber) || 1) : undefined);
    push('a', 'Search Area A (SQ NM)', Y.a, ctx.areaA ? ctx.areaA.toFixed(1) : '—');
    const t = ctx.searchSpeedKts && s && ctx.areaA ? ctx.areaA / (ctx.searchSpeedKts * s) : null;
    push('t', 'Search Hours (T) Required at 120 KTS (V)', Y.t, t !== null ? t.toFixed(1) : '—');
  });
  values.push({ id: 'hdr-vis', label: 'MET Visibility (KM)', x: 20, y: 15.6, box: 'hdr-vis', display: vis ? `${vis}` : '' });
  values.push({ id: 'hdr-object', label: 'Search Object', x: 40, y: 14.2, box: 'hdr-object', display: ctx.target || '' });
  values.push({ id: 'hdr-spd', label: 'Total Search Hours Available at 120 KTS (dari Worksheet 4/6)', x: 55, y: 21.0, box: 'hdr-spd', display: ctx.hoursAvailable ? fmt(ctx.hoursAvailable, 1) : '' });
  return values;
}

/** POD Figure I-12 — delegasi ke tables.ts (polinomial POD.xls). */
function readPod(c: number, n: SearchNumber): number | null {
  const v = readFigureI12(c, n);
  return Number.isFinite(v) ? v : null;
}

// ---------------------------------------------------------------------------
// Worksheet 4 — Search Radius (K-5, landscape 842 × 595)
// ---------------------------------------------------------------------------

export interface Ws4OverlayCtx {
  trList?: [number, number, number, number];
  fixErrors?: [number, number, number, number];
  yNavError?: number;
  safetyFactor?: number;
  /** e per posisi A-D (NM) — dihitung Worksheet 4; kosong → tampil '—'. */
  eList?: [number | null, number | null, number | null, number | null];
  rList?: [number | null, number | null, number | null, number | null];
  roundedList?: [number | null, number | null, number | null, number | null];
}

const W4_COL_X = [38, 53, 68, 82];
const W4_Y = { tr: 35.4, x: 39.0, y: 42.6, e: 46.1, fs: 53.5, r: 57.4, rr: 60.2 };

export function buildWs4Overlays(ctx: Ws4OverlayCtx): WorksheetOverlayValue[] {
  const values: WorksheetOverlayValue[] = [];
  const pos = ['A', 'B', 'C', 'D'] as const;
  const fs = ctx.safetyFactor ?? 0;
  pos.forEach((p, i) => {
    const x = W4_COL_X[i];
    const tr = ctx.trList?.[i];
    const fx = ctx.fixErrors?.[i];
    const yErr = ctx.yNavError;
    // Rumus Worksheet 4: x = Fix + 10% Tr; e = √(x² + y²); R = e × fs.
    const xErr = fx != null ? fx + (tr != null ? 0.1 * tr : 0) : null;
    const e = xErr != null && yErr != null ? Math.sqrt(xErr * xErr + yErr * yErr) : null;
    const r = e != null && fs > 0 ? e * fs : null;
    const rr = r != null ? Math.ceil(r) : null;
    const eList = ctx.eList?.[i] ?? e;
    const rList = ctx.rList?.[i] ?? r;
    const roundedList = ctx.roundedList?.[i] ?? rr;
    const jRef = (label: string, row: string): OverlayTableRef => ({
      docId: 'appendix-j', page: 21, tableId: 'J-1', rowKey: row,
      sourceLabel: `Worksheet 4 — ${label} (Table J-1)`,
      allowOverride: false,
    });
    values.push({ id: `tr-${p}`, label: `Position ${p} — Track distance since last Positive Fix (Tr) nm`, x, y: W4_Y.tr, box: `tr-${i}`, display: fmt(tr ?? null, 1, ' NM') });
    values.push({ id: `x-${p}`, label: `Position ${p} — Distress Craft Position Error (Fix+10%Tr) (x) nm`, x, y: W4_Y.x, box: `x-${i}`, display: fmt(xErr, 1, ' NM'), request: xErr != null ? jRef('Distress craft position error (x)', 'x') : undefined });
    values.push({ id: `y-${p}`, label: `Position ${p} — Search Draft Navigation Error (y) nm`, x, y: W4_Y.y, box: `y-${i}`, display: fmt(yErr ?? null, 1, ' NM'), request: yErr != null ? jRef('Search draft navigation error (y)', 'y') : undefined });
    values.push({ id: `e-${p}`, label: `Position ${p} — Probable Error of Position (e) nm`, x, y: W4_Y.e, box: `e-${i}`, display: fmt(eList ?? null, 1, ' NM') });
    values.push({ id: `r-${p}`, label: `Position ${p} — Search Radius (R) = (e) × (fs) nm`, x, y: W4_Y.r, box: `r-${i}`, display: fmt(rList ?? null, 1, ' NM') });
    values.push({ id: `rr-${p}`, label: `Position ${p} — Rounded up of Radius nm`, x, y: W4_Y.rr, box: `rr-${i}`, display: fmt(roundedList ?? null, 0, ' NM') });
  });
  values.push({ id: 'fs', label: 'Safety Factor for this search (fs) — 1.1 / 1.6 / 2.0 / 2.3 / 2.5', x: 30, y: W4_Y.fs, box: 'fs-0', display: fmt(ctx.safetyFactor ?? null, 1) });
  return values;
}

// ---------------------------------------------------------------------------
// Worksheet 8 — Cumulative POSC (K-9)
// ---------------------------------------------------------------------------

export interface Ws8OverlayCtx {
  target?: W8Target | '';
  eyeHeight?: '8' | '14' | 'MERSHIP' | '';
  visibilityKm?: string;
  windKts?: number;
  caseWindKts?: number;
  caseWaveHeightM?: number;
  fatigue?: 'Yes' | 'No' | '';
  searchNumber?: SearchNumber | 0;
  vesselSpeedKts?: number;
  areaAoNm2?: number;
  hoursAvailable?: number;
  fwOverride?: number;
  wuOverrides?: Record<string, number>;
}

export function buildWs8Overlays(ctx: Ws8OverlayCtx): WorksheetOverlayValue[] {
  const values: WorksheetOverlayValue[] = [];
  // Baris y lembar K-9 (persen): Wu 23.7, Fw 27.1, Ff 30.0, W 34.4, S 37.5, C 40.6, POD 43.7, A 46.9, T 49.5
  const Y = { wu: 23.7, fw: 27.1, ff: 30.0, w: 34.4, s: 37.5, c: 40.6, pod: 43.7, a: 46.9, t: 49.5 };
  W8_EYES.forEach((eye, ci) => {
    const row = computeW8Row({
      target: ctx.target ?? '',
      eyeHeight: eye,
      visibilityKm: ctx.visibilityKm ?? '',
      windKts: ctx.windKts ?? 0,
      caseWindKts: ctx.windKts && ctx.windKts > 0 ? undefined : ctx.caseWindKts,
      caseWaveHeightM: ctx.caseWaveHeightM,
      fatigue: ctx.fatigue ?? '',
      searchNumber: ctx.searchNumber ?? 0,
      vesselSpeedKts: ctx.vesselSpeedKts ?? 0,
      areaAoNm2: ctx.areaAoNm2,
      overrides: { fw: ctx.fwOverride, Wu: ctx.wuOverrides?.[eye] },
    });
    const ready = row.ready;
    const x = W8_COL_X[ci];
    const number = (v: number, digits = 1) => (ready && Number.isFinite(v) ? v.toFixed(digits) : '—');
    const sel = ctx.eyeHeight === eye ? ' (aktif)' : '';
    const push = (id: string, label: string, y: number, display: string, request?: OverlayTableRef) =>
      values.push({ id: `${id}-${eye}`, label: `${label} — ${eye} ft${sel}`, x, y, box: `${id}-${ci}`, display, request });
    const wuTableId = eye === 'MERSHIP' ? 'I-4' : 'I-3';
    push('wu', `Uncorrected Sweep Width (Wu) — Table ${wuTableId}`, Y.wu, number(row.Wu, 1), {
      docId: 'appendix-i', page: eye === 'MERSHIP' ? 10 : 9, tableId: wuTableId, groupKey: eye === 'MERSHIP' ? 'MERSHIP' : eye,
      rowKey: ctx.target || undefined, colKey: ctx.visibilityKm || undefined,
      sourceLabel: `Worksheet 8 — Wu (Table ${wuTableId} · eye ${eye})`,
      currentValue: row.Wu, currentValueLabel: `${row.Wu.toFixed(1)} NM`,
      allowOverride: false,
    });
    push('fw', 'Maritime Weather Correction Factor (Fw) — Table I-7', Y.fw, number(row.fw, 2), {
      docId: 'appendix-i', page: 16, tableId: 'I-7',
      sourceLabel: 'Worksheet 8 — Fw (Table I-7)',
      currentValue: row.fw, currentValueLabel: row.fw.toFixed(2), allowOverride: false,
    });
    push('ff', 'Fatigue Correction Factor (Ff)', Y.ff, number(row.ff, 2));
    push('w', 'Sweep Width Factor W = Wu·Fw·Ff', Y.w, number(row.W, 2));
    push('s', 'Practical Track Spacing S (NM)', Y.s, number(row.S, 1));
    push('c', 'Coverage Factor C = W/S', Y.c, number(row.C, 2));
    push('pod', 'Probability of Detection (POD) — Figure I-12', Y.pod, number(row.POD, 1),
      podRef(`Worksheet 8 — POD (Figure I-12, eye ${eye})`, row.C, row.POD, Number(ctx.searchNumber) || 1));
    push('a', 'Search Area A (SQ NM) — dari Worksheet 1', Y.a, ctx.areaAoNm2 ? ctx.areaAoNm2.toFixed(1) : '—');
    push('t', 'Search Hours (T) Required', Y.t, number(row.T, 1));
  });
  values.push({ id: 'hdr-wind', label: 'Wind (kts) — header lembar', x: 44, y: 18.2, box: 'hdr-wind', display: ctx.windKts || ctx.caseWindKts ? `${Math.round(ctx.windKts || ctx.caseWindKts || 0)}` : '' });
  values.push({ id: 'hdr-visibility', label: 'MET Visibility (KM) — header lembar', x: 30, y: 18.0, box: 'hdr-visibility', display: ctx.visibilityKm || '' });
  return values;
}

// ---------------------------------------------------------------------------
// EST Air / Maritime Asset (lembar Basarnas, A4 595.2 × 841.68 pt)
// ---------------------------------------------------------------------------

export interface EstOverlayCtx {
  sruName?: string;
  pic?: string;
  /** Ketahanan bahan bakar (menit). */
  enduranceMins?: number | null;
  transitSpeedKts?: number | null;
  searchSpeedKts?: number | null;
  transitGoMins?: number | null;
  transitBackMins?: number | null;
  totalTransitMins?: number | null;
  tsfMins?: number | null;
  oseMins?: number | null;
  oseHours?: number | null;
  estHours?: number | null;
  sweepWidthNm?: number | null;
  sweepAreaNm2?: number | null;
  /** true = lembar udara (y AIR), false = laut (y MAR). */
  air: boolean;
}

const EST_Y = {
  air: { name: 12.5, e: 13.9, v: 15.3, vsearch: 16.7, trgo: 21.9, trtot: 26.2, tsf: 56.8, ose: 64.9, est: 71.4, vsearchD: 77.1, s: 79.3, a: 81.2 },
  mar: { name: 12.5, e: 13.9, v: 15.3, vsearch: 16.7, trgo: 21.9, trtot: 26.2, tsf: 29.6, ose: 37.7, est: 44.1, vsearchD: 49.9, s: 52.0, a: 54.0 },
};

export function buildEstOverlays(ctx: EstOverlayCtx): WorksheetOverlayValue[] {
  const y = ctx.air ? EST_Y.air : EST_Y.mar;
  const mins = (v: number | null | undefined) => fmt(v, 1, ' min');
  return [
    { id: 'sru-name', label: 'SRU NAME', x: 34, y: y.name, display: ctx.sruName || '—' },
    { id: 'pic', label: 'CAPTAIN / PIC', x: 78, y: y.name, display: ctx.pic || '—' },
    { id: 'e', label: 'Endurance (E) — menit', x: 34, y: y.e, display: mins(ctx.enduranceMins) },
    { id: 'v', label: `Speed (V ${ctx.air ? 'TAS' : ''}) — kts`, x: 34, y: y.v, display: fmt(ctx.transitSpeedKts, 0, ' kts') },
    { id: 'vsearch', label: 'Search Speed (V search) — kts', x: 34, y: y.vsearch, display: fmt(ctx.searchSpeedKts, 0, ' kts') },
    { id: 'trgo', label: 'Transit Go (Tr Go) — menit', x: 52, y: y.trgo, display: mins(ctx.transitGoMins) },
    { id: 'trtot', label: 'Total Transit (Total Tr) — menit', x: 52, y: y.trtot, display: mins(ctx.totalTransitMins) },
    { id: 'tsf', label: 'Total Safety Fuel (TSF) — menit', x: 34, y: y.tsf, display: mins(ctx.tsfMins) },
    { id: 'ose', label: 'On Scene Endurance (OSE = E − TSF) — menit', x: 52, y: y.ose, display: mins(ctx.oseMins) },
    { id: 'est', label: 'Effective Search Time (EST = 85% × OSE) — jam', x: 52, y: y.est, display: fmt(ctx.estHours, 2, ' jam') },
    { id: 'vsearch-d', label: 'D.1 — Search Speed (V search) — kts', x: 34, y: y.vsearchD, display: fmt(ctx.searchSpeedKts, 0, ' kts') },
    { id: 's', label: 'D.2 — Spacing (S) — Nm', x: 34, y: y.s, display: fmt(ctx.sweepWidthNm, 1, ' NM') },
    { id: 'a', label: 'Sweep Width Area (A) = T × V × S — Nm²', x: 46, y: y.a, display: fmt(ctx.sweepAreaNm2, 2, ' NM²') },
  ];
}
