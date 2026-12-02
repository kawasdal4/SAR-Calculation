import { TABLE_J1_NAV_ERRORS, TABLE_J2_NAV_ERRORS } from './calculations';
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
  W8_TARGET_OPTIONS,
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
import { computeAWA, computeASW, parseAltitudeFt, type AWAObservation, type AWAResult, type ASWObservation } from '@/lib/sar/sarCalculations';
import { formatDMS } from '@/lib/sar/coordFormat';
import { formatHoursShort, formatDateShort } from '@/lib/sar/dateFormat';
import { readFigureI12 } from './tables';

// ---------------------------------------------------------------------------
// Tipe publik
// ---------------------------------------------------------------------------

/** Payload rujukan tabel (ringkas — currentValue opsional, chip overlay tidak override). */
export type OverlayTableRef = Omit<TableRefRequest, 'currentValue'> & { currentValue?: number | null };

export interface SourceNavTarget {
  target: 'map' | 'mobo-awa' | 'mobo-asw' | 'ups';
  vectorId: string;
  label: string;
}

export interface WorksheetOverlayValue {
  /** Identitas stabil (key React). */
  id: string;
  /** Tooltip / keterangan nilai (mis. 'Practical Track Spacing (S) — 1000 ft'). */
  label: string;
  /** Pusat chip — persen lebar halaman asli (fallback tanpa kotak terkalibrasi). */
  x?: number;
  /** Pusat chip — persen tinggi halaman asli (fallback tanpa kotak terkalibrasi). */
  y?: number;
  /** Kunci kotak isian terkalibrasi (ausSarBoxes.ts) — mekanisme IAMSAR (pt). */
  box?: string;
  /** Teks pendek yang tampil di chip (angka saja — unit tercetak di lembar). */
  display: string;
  /** Rujukan tabel/kurva/figure — bila ada, chip bisa diklik → dialog Manual. */
  request?: OverlayTableRef;
  /** Navigasi ke sumber vektor (Peta / MOBO / UPS) dengan efek blinking mask orange. */
  sourceNav?: SourceNavTarget;
  /** Gambar lingkaran mengelilingi kotak (fs — lingkari angka tercetak). */
  circle?: boolean;
  /** ENTRI KEDUA pada kotak yang sama (ADW: parachute glide setelah aircraft). */
  secondary?: boolean;
  /** Teks bebas panjang (baris NOTES lembar EST) — tidak menyeret ukuran
   *  font seragam tab dan selalu digambar pada ukuran fit kotaknya. */
  freeText?: boolean;
  /** CATATAN PENJABARAN (B.7 pembulatan ADW) — digambar gaya khusus:
   *  panah vektor → + teks "pembulatan" + angka tebal, ukuran font catatan
   *  (NOTE_FONT_*), tidak menyeret ukuran seragam tab. display = angkanya. */
  note?: boolean;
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

const fmt = (v: number | null | undefined, digits = 1): string =>
  typeof v === 'number' && Number.isFinite(v) ? `${v.toFixed(digits)}` : '—';

const deg = (v: number | null | undefined, digits = 0): string =>
  typeof v === 'number' && Number.isFinite(v) && v > 0 ? `${v.toFixed(digits)}` : '—';

/** Rujukan Figure I-12 (kurva POD ter-digitalisasi) — titik (coverage, POD). */
function podRef(source: string, coverage: number, pod: number, searchNumber: number): OverlayTableRef {
  return {
    docId: 'appendix-i',
    page: 11,
    tableId: 'FIG-I-12',
    sourceLabel: source,
    currentValue: pod,
    currentValueLabel: `${fmt(pod, 2)}%`,
    allowOverride: false,
    curvePoint: { coverage, pod, searchNumber },
  };
}

/** Teks nilai POD lembar asli — 2 desimal + '%' (permintaan operator,
 *  konsisten dengan worksheet klasik yang menampilkan "48.00%"). */
const podText = (pod: number | null, ready: boolean): string =>
  ready && pod !== null && Number.isFinite(pod) ? `${pod.toFixed(2)}%` : '—';

/** Teks nilai Search Hours (T / Total Available) — angka + ' jam'
 *  (permintaan operator WS 2/3/8; tanpa satuan bila belum terhitung). */
const hoursText = (v: number | null | undefined, ready = true): string =>
  ready && v !== null && v !== undefined && Number.isFinite(v) && v > 0 ? `${v.toFixed(1)} jam` : '—';

// ---------------------------------------------------------------------------
// Header lembar (Case title / number / Date / Planner / Datum / Search plan)
// — kalibrasi garis isian header dari geometri PDF (y-UP).
// ---------------------------------------------------------------------------

interface WsHeaderCtx {
  caseTitle?: string;
  caseNumber?: string;
  date?: string;
  plannerName?: string;
  datumNumber?: string;
  searchPlan?: string;
}

const txt = (v?: string | null): string => (v && v.trim() !== '' ? v.trim() : '—');

/** Format tanggal isian worksheet: "11 Nov 2026" / "06 Mar 2026".
 *  Bulan = TIGA huruf pertama (single source di lib/sar/dateFormat). */
export function formatWorksheetDate(d: Date): string {
  return formatDateShort(d);
}

/** Tanggal worksheet diisi — stabil per sesi halaman (sekali capture). */
let _wsFilledDate: string | null = null;
export function worksheetFilledDate(): string {
  if (_wsFilledDate === null) _wsFilledDate = formatWorksheetDate(new Date());
  return _wsFilledDate;
}
/** Uji/debug: reset cache tanggal isian. */
export function resetWorksheetFilledDate(): void { _wsFilledDate = null; }

/** Huruf Search plan dipilih (default A) — overlay MENGELILINGI huruf
 *  tercetak pada lembar (circle-only, tanpa teks; pilihan editable via
 *  tombol A/B/C pada worksheet interaktif yang tersinkron AWA/ADW/ASW).
 *  DITAMBAH (permintaan operator): huruf pilihan JUGA ditulis pada kotak
 *  isian di kanan huruf tercetak — jadi ada DUA: lingkaran di huruf A/B/C
 *  tercetak + huruf pada bagian isian (box 'hdr-plan'). */
function planOverlay(sheet: string, chosen?: string): WorksheetOverlayValue[] {
  const plan = (chosen ?? 'A').toString().trim().toUpperCase().charAt(0);
  const key = plan === 'B' ? 'b' : plan === 'C' ? 'c' : 'a';
  return [
    {
      id: `${sheet}-hdr-plan`,
      label: `Search plan (circle one) — ${key.toUpperCase()}`,
      box: `plan-${key}`,
      display: '',
      circle: true,
    },
    {
      id: `${sheet}-hdr-plan-fill`,
      label: `Search plan — isian huruf (${key.toUpperCase()})`,
      box: 'hdr-plan',
      display: key.toUpperCase(),
    },
  ];
}

function headerOverlays(sheet: string, h: WsHeaderCtx): WorksheetOverlayValue[] {
  return [
    { id: `${sheet}-hdr-title`, label: 'Case title', box: 'hdr-title', display: txt(h.caseTitle) },
    { id: `${sheet}-hdr-number`, label: 'Case number', box: 'hdr-number', display: txt(h.caseNumber) },
    { id: `${sheet}-hdr-date`, label: 'Date', box: 'hdr-date', display: txt(h.date) },
    { id: `${sheet}-hdr-planner`, label: 'Planner’s name', box: 'hdr-planner', display: txt(h.plannerName) },
    { id: `${sheet}-hdr-datum`, label: 'Datum number', box: 'hdr-datum', display: txt(h.datumNumber) },
    ...planOverlay(sheet, h.searchPlan),
  ];
}

// ---------------------------------------------------------------------------
// AWA — Appendix K-10 (halaman 653.622 × 900.236 pt)
// ---------------------------------------------------------------------------

export interface AwaOverlayCtx extends WsHeaderCtx {
  observations?: AWAObservation[];
  /** Baris terhitung worksheet interaktif (AWAData.rows) — sumber utama overlay. */
  rows?: AWAResult['rows'];
  awaDirFrom?: number;
  awaSpeed?: number;
  awaValid?: boolean;
}

export function buildAwaOverlays(ctx: AwaOverlayCtx): WorksheetOverlayValue[] {
  const values: WorksheetOverlayValue[] = [...headerOverlays('awa', ctx)];
  const obs = ctx.observations ?? [];
  const rowY = [28.6, 30.6, 32.7, 34.8, 36.9, 38.9, 41.0, 43.1];
  // Utamakan baris terhitung worksheet interaktif (target ketinggian yang
  // benar); fallback hitung sendiri dengan target = level pengamatan
  // tertinggi agar kolom altitude/interval/kontribusi tetap terisi bila
  // distressAltFt belum diisi.
  const maxAlt = obs.reduce((m, o) => {
    const a = o.altitudeFt ?? (o.altObs !== undefined ? parseAltitudeFt(o.altObs) : o.altLow);
    return typeof a === 'number' && Number.isFinite(a) ? Math.max(m, a) : m;
  }, 0);
  const result = ctx.rows?.length
    ? { rows: ctx.rows }
    : obs.length > 0 && maxAlt > 0
      ? computeAWA(obs, maxAlt)
      : null;

  const rowCalc = new Map<number, AWAResult['rows'][number]>();
  for (const r of result?.rows ?? []) rowCalc.set(r.inputIndex, r);

  obs.slice(0, 8).forEach((o, i) => {
    const y = rowY[i];
    // Baris terhitung (computeAWA mem-parse altObs teks → ketinggian +
    // interval + kontribusi) — sumber kebenaran yang sama dengan worksheet
    // interaktif; fallback ke field observasi mentah bila baris tak valid.
    const c = rowCalc.get(i);
    const alt = c?.altitudeFt ?? o.altitudeFt ?? (o.altLow !== undefined ? o.altLow : undefined);
    values.push({ id: `obs-alt-${i}`, label: `Baris ${i + 1} — Altitude of observation (ft)`, x: 12, y, box: `obs-alt-${i}`, display: fmt(alt, 0) });
    values.push({ id: `obs-low-${i}`, label: `Baris ${i + 1} — Altitude interval, batas bawah (ft)`, box: `obs-low-${i}`, display: fmt(c?.intervalLowFt ?? o.altLow, 0) });
    values.push({ id: `obs-high-${i}`, label: `Baris ${i + 1} — Altitude interval, batas atas (ft)`, box: `obs-high-${i}`, display: fmt(c?.intervalHighFt ?? o.altHigh, 0) });
    values.push({ id: `obs-kft-${i}`, label: `Baris ${i + 1} — Thousands of feet (A)`, x: 39, y, box: `obs-kft-${i}`, display: fmt(c?.altitudeKft ?? (alt ? alt / 1000 : null), 1) });
    values.push({ id: `obs-dir-${i}`, label: `Baris ${i + 1} — Wind direction (B) °T`, x: 49, y, box: `obs-dir-${i}`, display: deg(c?.windDirFrom ?? o.windDirFrom) });
    values.push({ id: `obs-spd-${i}`, label: `Baris ${i + 1} — Wind speed (C) kts`, x: 60.5, y, box: `obs-spd-${i}`, display: fmt(c?.windSpeed ?? o.windSpeed, 1) });
    values.push({
      id: `obs-con-${i}`,
      label: `Baris ${i + 1} — Wind contribution (A × C) kts`,
      x: 72.5,
      y,
      box: `obs-con-${i}`,
      display: fmt(c?.contributionKts ?? (alt && o.windSpeed ? (alt / 1000) * o.windSpeed : null), 1),
    });
  });

  values.push({
    id: 'total-alt-loss',
    label: 'Total altitude loss (D) — ribuan kaki',
    x: 39,
    y: 48.3,
    box: 'total-alt-loss',
    display: fmt(
      result
        ? ('totalAltLossKft' in result
          ? result.totalAltLossKft
          : (result.rows ?? []).reduce((s, r) => s + r.altitudeKft, 0))
        : null,
      1,
    ),
  });
  values.push({
    id: 'vector-sum-dir',
    label: 'Vector sum of contributions — arah (E) °T',
    x: 62,
    y: 48.3,
    box: 'vector-sum-dir',
    display: deg(ctx.awaValid ? ctx.awaDirFrom : undefined),
    sourceNav: { target: 'mobo-awa', vectorId: 'result', label: 'MOBO AWA — Resultant Vector' },
  });
  values.push({
    id: 'vector-sum-spd',
    label: 'Vector sum of contributions — laju (F) kts',
    x: 73.5,
    y: 48.3,
    box: 'vector-sum-spd',
    display: fmt(ctx.awaValid ? ctx.awaSpeed : undefined, 2),
    sourceNav: { target: 'mobo-awa', vectorId: 'result', label: 'MOBO AWA — Resultant Vector' },
  });
  values.push({
    id: 'awa-dir',
    label: 'Average wind aloft (AWA) — arah (E) °T',
    x: 52,
    y: 52.9,
    box: 'awa-dir',
    display: deg(ctx.awaValid ? ctx.awaDirFrom : undefined),
    sourceNav: { target: 'mobo-awa', vectorId: 'result', label: 'MOBO AWA — Resultant Vector' },
  });
  values.push({
    id: 'awa-spd',
    label: 'Average wind aloft (AWA) — laju (F/D) kts',
    x: 65,
    y: 52.9,
    box: 'awa-spd',
    display: fmt(ctx.awaValid ? ctx.awaSpeed : undefined, 2),
    sourceNav: { target: 'mobo-awa', vectorId: 'result', label: 'MOBO AWA — Resultant Vector' },
  });
  return values;
}

// ---------------------------------------------------------------------------
// ADW — Aeronautical Drift (K-6, 653.622 × 900.236 pt)
// ---------------------------------------------------------------------------

export interface AdwOverlayCtx extends WsHeaderCtx {
  searchObject?: string;
  incidentTime?: string;
  /** B.13 — Date/time at end of glide (A.1 + ΣB.7, format Basarnas). */
  endOfGlideTime?: string | null;
  aircraft?: {
    incidentPos?: { lat: number; lng: number } | null;
    altMaxFt?: number | null;
    altMinFt?: number | null;
    glideRatio?: number | null;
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

/** "1115.0900" (Basarnas MMDD.HHMM, Z) → waktu "0900" tanpa zona + tanggal
 *  "15 NOV" — sel A.1/B.13: sel di KIRI huruf Z = waktu, sel di KANAN Z =
 *  tanggal. Bukan format Basarnas → null (fallback: tampil apa adanya). */
function splitBasarnasDateTime(v?: string | null): { time: string; date: string } | null {
  const m = /^(\d{2})(\d{2})\.(\d{2})(\d{2})/.exec((v ?? '').trim());
  if (!m) return null;
  const months = ['JAN', 'FEB', 'MAR', 'APR', 'MEI', 'JUN', 'JUL', 'AGU', 'SEP', 'OKT', 'NOV', 'DES'];
  return { time: `${m[3]}${m[4]}`, date: `${m[2]} ${months[Number(m[1]) - 1] ?? ''}`.trim() };
}

/**
 * Worksheet K-6 punya SATU bagian B yang dipakai DUA kali — sekali untuk
 * aircraft glide, sekali lagi untuk parachute glide (petunjuk tercetak di
 * lembar). Overlay: aircraft = entri utama (di atas garis), parachute =
 * entri kedua lebih kecil di bawahnya pada kotak yang sama (secondary).
 */
function adwSideOverlays(side: 'AC' | 'CH', d: NonNullable<AdwOverlayCtx['aircraft']>, secondary: boolean): WorksheetOverlayValue[] {
  const tas = d.timeOfDescentMin && d.timeOfDescentMin > 0 && d.glideDistanceNm
    ? d.glideDistanceNm / (d.timeOfDescentMin / 60) : null;
  const s = side === 'AC' ? 'Aircraft' : 'Parachute';
  const v: WorksheetOverlayValue[] = [
    { id: `${side}-altmax`, label: `${s} — B.1 Incident/bailout (opening) altitude max ft`, box: 'B-altmax', display: fmt(d.altMaxFt, 0), secondary },
    { id: `${side}-altmin`, label: `${s} — B.2 Terrain/bailout (opening) altitude min ft`, box: 'B-altmin', display: fmt(d.altMinFt, 0), secondary },
    { id: `${side}-altloss`, label: `${s} — B.3 Altitude loss (Alt loss = Alt max − Alt min) ft`, box: 'B-altloss', display: fmt(d.altLossFt, 0), secondary },
    { id: `${side}-gr`, label: `${s} — B.4 Glide ratio (r = horizontal/vertical distance)`, box: 'B-gr', display: fmt(d.glideRatio, 1), secondary },
    { id: `${side}-tas`, label: `${s} — B.5 Glide true air speed (TASg) kts`, box: 'B-tas', display: fmt(tas, 1), secondary },
    { id: `${side}-rod`, label: `${s} — B.6 Rate of descent (rate) ft/min`, box: 'B-rod', display: fmt(d.rateOfDescent, 0), secondary },
    { id: `${side}-td`, label: `${s} — B.7 Time of descent (td = Alt Loss / rate) min`, box: 'B-td', display: fmt(d.timeOfDescentMin, 1), secondary },
    // Pembulatan B.7 (aturan pecahan ≥ 0,5 naik, < 0,5 turun) — ruang kosong
    // di kanan unit 'min' pada lembar; dipakai penjumlahan B.13. Digambar
    // sebagai CATATAN PENJABARAN (panah → + "pembulatan" + angka tebal,
    // gaya baris 7 worksheet ADW interaktif) — bukan angka polos.
    { id: `${side}-td-round`, label: `${s} — B.7 pembulatan menit (half-up)`, box: 'B-td-round', display: d.timeOfDescentMin && d.timeOfDescentMin > 0 ? String(Math.floor(d.timeOfDescentMin + 0.5)) : '', secondary, note: true },
    // vectorId = key segmen UPSPlotter ('air-glide'|'para-glide', dst.) —
    // klik overlay diarahkan ke vektor UPS yang bersangkutan (blink orange).
    { id: `${side}-dg`, label: `${s} — B.8 Glide true distance (dg = TASg × td/60) NM`, box: 'B-dg', display: fmt(d.glideDistanceNm, 1), secondary, sourceNav: { target: 'ups', vectorId: `${side === 'AC' ? 'air' : 'para'}-glide`, label: `UPS — ${s} Glide Vector (dg)` } },
    { id: `${side}-hdg`, label: `${s} — B.9 Descent heading (if unknown, leave blank) °T`, box: 'B-hdg', display: deg(d.descentHeading), secondary },
    { id: `${side}-awa-dir`, label: `${s} — B.10 Average wind aloft during glide (AWAg) — arah °T`, box: 'B-awa-dir', display: deg(d.awaDir), secondary },
    { id: `${side}-awa-spd`, label: `${s} — B.10 AWAg — laju kts`, box: 'B-awa-spd', display: fmt(d.awaSpeed, 2), secondary },
    { id: `${side}-dw-dir`, label: `${s} — B.11 Downwind displacement due to average wind (dw) — arah °T`, box: 'B-dw-dir', display: deg(d.windDir), secondary, sourceNav: { target: 'ups', vectorId: `${side === 'AC' ? 'air' : 'para'}-wind`, label: `UPS — ${s} Wind Vector (dw)` } },
    { id: `${side}-dw-nm`, label: `${s} — B.11 dw = td × AWA/60 NM`, box: 'B-dw-nm', display: fmt(d.windDisplacementNm, 1), secondary, sourceNav: { target: 'ups', vectorId: `${side === 'AC' ? 'air' : 'para'}-wind`, label: `UPS — ${s} Wind Vector (dw)` } },
    { id: `${side}-ag-dir`, label: `${s} — B.12 Aircraft/parachute glide displacement (ag) — arah °T`, box: 'B-ag-dir', display: deg(d.displacementDir), secondary, sourceNav: { target: 'ups', vectorId: `${side === 'AC' ? 'air' : 'para'}-result`, label: `UPS — ${s} Ground Track (ag)` } },
    { id: `${side}-ag-nm`, label: `${s} — B.12 ag = vector sum of dg and dw NM`, box: 'B-ag-nm', display: fmt(d.displacementNm, 1), secondary, sourceNav: { target: 'ups', vectorId: `${side === 'AC' ? 'air' : 'para'}-result`, label: `UPS — ${s} Ground Track (ag)` } },
    { id: `${side}-endll`, label: `${s} — B.14 Latitude at end of glide (DMS)`, box: 'B-endll', display: d.landingPos ? formatDMS(d.landingPos.lat, false) : '—', secondary, sourceNav: { target: 'ups', vectorId: `${side === 'AC' ? 'air' : 'para'}-result`, label: `UPS — ${s} Landing Position` } },
    { id: `${side}-endll-lng`, label: `${s} — B.14 Longitude at end of glide (DMS)`, box: 'B-endll-lng', display: d.landingPos ? formatDMS(d.landingPos.lng, true) : '—', secondary, sourceNav: { target: 'ups', vectorId: `${side === 'AC' ? 'air' : 'para'}-result`, label: `UPS — ${s} Landing Position` } },
  ];
  // B.14 — lingkari huruf hemisfer tercetak (N/S dan W/E) sesuai tanda
  // koordinat akhir glide.
  if (d.landingPos) {
    v.push(
      { id: `${side}-hemi-lat`, label: `${s} — B.14 hemisfer lintang (${d.landingPos.lat < 0 ? 'S' : 'N'})`, box: d.landingPos.lat < 0 ? 'hemi-lat-s2' : 'hemi-lat-n2', display: '', circle: true, secondary },
      { id: `${side}-hemi-lng`, label: `${s} — B.14 hemisfer bujur (${d.landingPos.lng >= 0 ? 'E' : 'W'})`, box: d.landingPos.lng >= 0 ? 'hemi-lng-e2' : 'hemi-lng-w2', display: '', circle: true, secondary },
    );
  }
  return v;
}

export function buildAdwOverlays(ctx: AdwOverlayCtx): WorksheetOverlayValue[] {
  const values: WorksheetOverlayValue[] = [...headerOverlays('adw', ctx)];
  values.push({ id: 'search-object', label: 'Search object', box: 'hdr-object', display: txt(ctx.searchObject) });
  const ac = ctx.aircraft ?? null;
  const ch = ctx.parachute ?? null;
  const pos = ac?.incidentPos ?? ch?.incidentPos ?? null;
  // A.1 — Basarnas MMDD.HHMM Z: sel sebelum huruf Z tercetak = WAKTU saja
  // (tanpa zona), sel sesudah Z = TANGGAL saja (tanpa waktu).
  const aDt = splitBasarnasDateTime(ctx.incidentTime);
  values.push({ id: 'a-time', label: 'A.1 — Time (Z) — waktu insiden/bailout tanpa zona', box: 'A-datetime', display: aDt?.time ?? '' });
  values.push({ id: 'a-date', label: 'A.1 — Date — tanggal insiden/bailout tanpa waktu', box: 'A-date', display: aDt?.date ?? '' });
  // B.13 — kondisi sama dengan A.1: waktu di sel kiri Z, tanggal di kanan Z.
  const bDt = splitBasarnasDateTime(ctx.endOfGlideTime);
  values.push({ id: 'b-endtime', label: 'B.13 — Time (Z) at end of glide (A.1 + Σ B.7)', box: 'B-endtime', display: bDt?.time ?? '' });
  values.push({ id: 'b-enddate', label: 'B.13 — Date at end of glide', box: 'B-enddate', display: bDt?.date ?? '' });
  if (pos) {
    // A.2 — koordinat DMS (derajat, menit, detik) + lingkari huruf hemisfer
    // tercetak: S bila lintang selatan, E bila bujur timur.
    values.push({ id: 'incident-ll', label: 'A.2 — Latitude (DMS)', x: 58, y: 31, box: 'incident-ll', display: formatDMS(pos.lat, false) });
    values.push({ id: 'incident-ll-lng', label: 'A.2 — Longitude (DMS)', x: 66, y: 31, box: 'incident-ll-lng', display: formatDMS(pos.lng, true) });
    values.push({ id: 'hemi-lat', label: `A.2 — hemisfer lintang (${pos.lat < 0 ? 'S' : 'N'})`, box: pos.lat < 0 ? 'hemi-lat-s' : 'hemi-lat-n', display: '', circle: true });
    values.push({ id: 'hemi-lng', label: `A.2 — hemisfer bujur (${pos.lng >= 0 ? 'E' : 'W'})`, box: pos.lng >= 0 ? 'hemi-lng-e' : 'hemi-lng-w', display: '', circle: true });
  }
  // Bagian B — aircraft dulu, lalu parachute (entri kedua, kotak sama)
  if (ac) values.push(...adwSideOverlays('AC', ac, false));
  if (ch) values.push(...adwSideOverlays('CH', ch, true));
  return values;
}

// ---------------------------------------------------------------------------
// ASW — Average Surface Wind (K-19, 651.968 × 898.583 pt)
// ---------------------------------------------------------------------------

export interface AswOverlayCtx extends WsHeaderCtx {
  observations?: ASWObservation[];
  aswDirFrom?: number;
  aswSpeed?: number;
  aswErr?: number;
  aswdve?: number;
  totalHours?: number;
}

export function buildAswOverlays(ctx: AswOverlayCtx): WorksheetOverlayValue[] {
  const values: WorksheetOverlayValue[] = [...headerOverlays('asw', ctx)];
  const obs = ctx.observations ?? [];
  const rowY = [31.6, 33.7, 35.7, 37.8, 40.0, 42.0, 44.1, 46.2];
  const result = obs.length > 0 ? computeASW(obs) : null;

  obs.slice(0, 8).forEach((o, i) => {
    const y = rowY[i];
    values.push({ id: `obs-time-${i}`, label: `Baris ${i + 1} — Time of observation (Z)`, box: `obs-time-${i}`, display: txt(o.timeObs) });
    values.push({ id: `obs-from-${i}`, label: `Baris ${i + 1} — Time of interval, dari (Z)`, box: `obs-from-${i}`, display: txt(o.timeStart) });
    values.push({ id: `obs-to-${i}`, label: `Baris ${i + 1} — Time of interval, sampai (Z)`, box: `obs-to-${i}`, display: txt(o.timeEnd) });
    values.push({ id: `obs-hours-${i}`, label: `Baris ${i + 1} — Number of hours (A) jam`, x: 45.5, y, box: `obs-hours-${i}`, display: fmt(o.hours, 2) });
    values.push({ id: `obs-dir-${i}`, label: `Baris ${i + 1} — Wind direction (B) °T`, x: 57.5, y, box: `obs-dir-${i}`, display: deg(o.windDirFrom) });
    values.push({ id: `obs-spd-${i}`, label: `Baris ${i + 1} — Wind speed (C) kts`, x: 69, y, box: `obs-spd-${i}`, display: fmt(o.windSpeed, 1) });
    values.push({
      id: `obs-con-${i}`,
      label: `Baris ${i + 1} — Wind contribution (A × C) NM`,
      x: 81.5,
      y,
      box: `obs-con-${i}`,
      display: fmt(o.hours * o.windSpeed, 1),
    });
  });

  values.push({ id: 'total-hours', label: 'Total hours (D) jam', x: 38, y: 51.6, box: 'total-hours', display: formatHoursShort(result?.totalHours ?? ctx.totalHours) });
  values.push({ id: 'vector-dir', label: 'Vector sum of contributions — arah (E) °T', x: 63, y: 51.6, box: 'vector-dir', display: deg(ctx.aswDirFrom), sourceNav: { target: 'mobo-asw', vectorId: 'result', label: 'MOBO ASW — Resultant Vector' } });
  values.push({ id: 'vector-nm', label: 'Vector sum of contributions — jarak (F) NM', x: 75.5, y: 51.6, box: 'vector-nm', display: fmt(result?.totalWindVector?.mag, 1), sourceNav: { target: 'mobo-asw', vectorId: 'result', label: 'MOBO ASW — Resultant Vector' } });
  values.push({ id: 'asw-dir', label: 'Average surface wind (ASW) — arah (E) °T', x: 64, y: 55.9, box: 'asw-dir', display: deg(ctx.aswDirFrom), sourceNav: { target: 'mobo-asw', vectorId: 'result', label: 'MOBO ASW — Resultant Vector' } });
  values.push({ id: 'asw-spd', label: 'Average surface wind (ASW) — laju (F/D) kts', x: 77, y: 55.9, box: 'asw-spd', display: fmt(ctx.aswSpeed, 2), sourceNav: { target: 'mobo-asw', vectorId: 'result', label: 'MOBO ASW — Resultant Vector' } });
  values.push({ id: 'aswv', label: 'B.1 — Probable error of the average surface wind (ASWv) kts', x: 79, y: 60.0, box: 'aswv', display: fmt(ctx.aswErr, 2) });
  values.push({ id: 'aswdve', label: 'B.2 — Probable error of drift velocity (ASWDVe) kts', x: 79, y: 62.3, box: 'aswdve', display: fmt(ctx.aswdve, 2) });
  return values;
}

// ---------------------------------------------------------------------------
// Worksheet 1 — Maritime Planning (K-2, 595 × 842 pt)
// ---------------------------------------------------------------------------

export interface Ws1OverlayCtx {
  lkp?: { lat: number; lng: number } | null;
  /** @ Time (UTC) — waktu LKP / kejadian. */
  incidentTime?: string | null;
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
  /** Sea current vector — arah (°T, konvensi SET). */
  seaVectorDir?: number | null;
  /** Reciprocal of Surface Winds (b) — arah (°T). */
  windRecip?: number | null;
  /** Wind current efektif — laju (kn) & arah (°T) hasil (reciprocal −30°T). */
  wcSpeedEff?: number | null;
  wcDirEff?: number | null;
  /** Leeway: multiplier, modifier, divergensi (±°), hasil kecepatan (kn). */
  lwMult?: number | null;
  lwMod?: number | null;
  lwDivAngle?: number | null;
  lwProduct?: number | null;
  lwSpeedFinal?: number | null;
  /** Distance Left/Right (jarak L–R, nm). */
  distLR?: number | null;
  /** Grup tabel leeway ('I-1'/'I-2') & id kategori aktif — rujukan klik overlay. */
  leewayGroup?: 'I-1' | 'I-2';
  leewayRowId?: string;
}

/** Rujukan Figure I-1 ter-digitasi — titik (ASW, drift 0,036×ASW) pulse orange. */
function figI1Ref(source: string, windSpeed?: number | null): OverlayTableRef {
  const ws = typeof windSpeed === 'number' && Number.isFinite(windSpeed) ? windSpeed : null;
  return {
    docId: 'appendix-i', page: 2, tableId: 'FIG-I-1', sourceLabel: source,
    currentValue: ws != null ? 0.036 * ws : null,
    currentValueLabel: ws != null ? `${fmt(0.036 * ws, 2)} knots` : undefined,
    allowOverride: false,
    curvePoint: ws != null ? { coverage: ws, pod: 0.036 * ws } : undefined,
  };
}

/** Rujukan Table I-1/I-2 leeway (multiplier/modifier/divergence) — sel blinking. */
function leewayRef(source: string, ctx: Ws1OverlayCtx, colKey: string, value: number | null | undefined, label: string): OverlayTableRef {
  return {
    docId: 'appendix-i', page: ctx.leewayGroup === 'I-2' ? 4 : 3, tableId: 'I-1',
    groupKey: ctx.leewayGroup, rowKey: ctx.leewayRowId, colKey,
    sourceLabel: source, currentValue: typeof value === 'number' ? value : null,
    currentValueLabel: label, allowOverride: false,
  };
}

/** Rujukan Table J-1/J-2 fix error — baris sesuai nilai x/y. */
function fixErrorRef(source: string, value: number | null | undefined, label: string): OverlayTableRef {
  const hit = [...TABLE_J1_NAV_ERRORS, ...TABLE_J2_NAV_ERRORS].find((e) => e.errorNm === value);
  return {
    docId: 'appendix-j', page: 1, tableId: TABLE_J1_NAV_ERRORS.some((e) => e.errorNm === value) ? 'J-1' : 'J-2',
    rowKey: hit?.id, colKey: 'error', sourceLabel: source,
    currentValue: typeof value === 'number' ? value : null,
    currentValueLabel: label, allowOverride: false,
  };
}

/** Kunci kotak opsi fs tercetak (dilingkari) sesuai nilai fs. */
function fsCircleBox(fs: number | null | undefined): string | undefined {
  const map: Record<string, string> = { '1.1': 'fs-1.1', '1.6': 'fs-1.6', '2': 'fs-2.0', '2.3': 'fs-2.3', '2.5': 'fs-2.5' };
  return fs != null ? map[String(fs)] : undefined;
}

export function buildWs1Overlays(ctx: Ws1OverlayCtx): WorksheetOverlayValue[] {
  const hours = ctx.totalHours ?? 0;
  const scDist = ctx.seaCurrentSpeed ? ctx.seaCurrentSpeed * hours : null;
  return [
    { id: 'target', label: 'Search target (description)', x: 40, y: 13.7, box: 'target', display: ctx.leewayObjectLabel || '—' },
    // Format DMS seragam profil AusSAR (sama dengan worksheet interaktif).
    { id: 'lkp', label: 'LKP (lat/long)', x: 47, y: 16.8, box: 'lkp', display: ctx.lkp ? `${formatDMS(ctx.lkp.lat, false)} - ${formatDMS(ctx.lkp.lng, true)}` : '—' },
    { id: 'a-time', label: '@ Time (UTC)', x: 47, y: 20.0, box: 'a-time', display: txt(ctx.incidentTime) },
    // Permintaan operator: setelah angka ditambahkan satuan "hours".
    { id: 'hours', label: 'Hours of drift (a) — jam', x: 46, y: 23.0, box: 'hours', display: `${formatHoursShort(hours)} hours` },
    { id: 'sc-dir', label: 'Sea / tidal current — arah (°T)', x: 48.5, y: 27.7, box: 'sc-dir', display: deg(ctx.seaCurrentDir) },
    { id: 'sc-spd', label: 'Sea / tidal current — laju (knots)', x: 60, y: 27.7, box: 'sc-spd', display: fmt(ctx.seaCurrentSpeed, 2) },
    { id: 'sc-dist', label: 'Sea current vector/distance (a hrs × knots) nm', x: 55, y: 30.8, box: 'sc-dist', display: fmt(scDist, 2) },
    { id: 'sw-dir', label: 'Surface winds — arah (°T)', x: 42, y: 36.0, box: 'sw-dir', display: deg(ctx.aswDirFrom) },
    { id: 'sw-spd', label: 'Surface winds — laju (knots)', x: 53, y: 36.0, box: 'sw-spd', display: fmt(ctx.aswSpeed, 2) },
    // Sea current vector/distance — baris lengkap UI klasik (arah, laju, a hrs, jarak).
    { id: 'scv-dir', label: 'Sea current vector — arah (°T)', x: 48, y: 30.0, box: 'scv-dir', display: deg(ctx.seaVectorDir ?? ctx.seaCurrentDir) },
    { id: 'scv-spd', label: 'Sea current vector — laju (knots)', x: 60, y: 30.0, box: 'scv-spd', display: fmt(ctx.seaCurrentSpeed, 2) },
    // Angka saja — teks "(a)hrs =" sudah tercetak di lembar (redundansi
    // membuat font seragam worksheet terseret kecil).
    { id: 'scv-hours', label: 'Sea current vector — (a) hrs', x: 70, y: 30.0, box: 'scv-hours', display: formatHoursShort(hours) },
    { id: 'sw-recip-dir', label: 'Reciprocal of Surface Winds (b) — arah (°T)', x: 44, y: 33.4, box: 'recip-dir', display: deg(ctx.windRecip) },
    { id: 'sw-recip-spd', label: 'Reciprocal of Surface Winds (b) — laju (knots)', x: 55, y: 33.4, box: 'recip-spd', display: fmt(ctx.aswSpeed, 2) },
    { id: 'recip30-dir', label: 'Reciprocal −30°T — arah (°T)', x: 66, y: 33.4, box: 'recip30-dir', display: deg(ctx.wcDirEff) },
    { id: 'recip30-spd', label: 'Reciprocal −30°T — laju (knots)', x: 78, y: 33.4, box: 'recip30-spd', display: fmt(ctx.wcSpeedEff, 2) },
    { id: 'wc-hours', label: 'Wind current vector — (a) hours', x: 44, y: 37.8, box: 'wc-hours', display: formatHoursShort(hours) },
    { id: 'wc-spd', label: 'Wind current — laju (knots, Figure I-1)', x: 56, y: 37.8, box: 'wc-spd', display: fmt(ctx.wcSpeedEff, 2), request: figI1Ref('Worksheet 1 — Wind current laju (Figure I-1)', ctx.aswSpeed) },
    { id: 'wc-dir', label: 'Wind current — arah hasil (°T)', x: 72, y: 37.8, box: 'wc-dir', display: deg(ctx.wcDirEff) },
    { id: 'wc', label: 'Wind current vector/distance (a hours × knots, Figure I-1) nm', x: 54, y: 42.1, box: 'wc', display: fmt(ctx.wcSpeedEff ? ctx.wcSpeedEff * hours : null, 2), request: figI1Ref('Worksheet 1 — Wind current vector (Figure I-1)', ctx.aswSpeed) },
    { id: 'lw-recip-dir', label: 'Leeway angles — Reciprocal Surface Wind (b) (°T)', x: 52, y: 45.5, box: 'lw-recip-dir', display: deg(ctx.windRecip) },
    { id: 'lw-div', label: 'Leeway angles divergence ± (°)', x: 62, y: 45.5, box: 'lw-div', display: ctx.lwDivAngle ? fmt(ctx.lwDivAngle, 0) : '—', request: leewayRef('Worksheet 1 — Leeway angles divergence (Table I-1/I-2)', ctx, 'divergence', ctx.lwDivAngle, `±${fmt(ctx.lwDivAngle ?? null, 0)}° — ${ctx.leewayRowId ?? 'kategori leeway'}`) },
    { id: 'lw-mult', label: 'Leeway speed — Multiplier (Table I-1/I-2)', x: 40, y: 49.0, box: 'lw-mult', display: fmt(ctx.lwMult, 3), request: leewayRef('Worksheet 1 — Leeway multiplier (Table I-1/I-2)', ctx, 'multiplier', ctx.lwMult, `${fmt(ctx.lwMult, 3)} — ${ctx.leewayRowId ?? 'kategori leeway'}`) },
    { id: 'lw-windspd', label: 'Leeway speed — Wind Speed (knots)', x: 52, y: 49.0, box: 'lw-windspd', display: formatHoursShort(ctx.aswSpeed ?? 0) },
    { id: 'lw-spd', label: 'Leeway speed — Multiplier × Wind Speed — knots', x: 42, y: 53.7, box: 'lw-spd', display: fmt(ctx.lwProduct, 2) },
    { id: 'lw-mod', label: 'Leeway speed — Modifier', x: 70, y: 49.0, box: 'lw-mod', display: fmt(ctx.lwMod, 2), request: leewayRef('Worksheet 1 — Leeway modifier (Table I-1/I-2)', ctx, 'modifier', ctx.lwMod, `${fmt(ctx.lwMod, 2)} — ${ctx.leewayRowId ?? 'kategori leeway'}`) },
    { id: 'lw-speed', label: 'Leeway speed hasil (knots)', x: 80, y: 49.0, box: 'lw-speed', display: fmt(ctx.lwSpeedFinal, 2) },
    // Baris Leeway distance: (Leeway speed ___ x (a) ___ hrs = ___ nm)
    { id: 'lw-dist-spd', label: 'Leeway distance — Leeway speed (knots)', x: 58, y: 56.0, box: 'lw-spd2', display: fmt(ctx.lwSpeedFinal, 2) },
    { id: 'lw-dist-hours', label: 'Leeway distance — (a) hrs', x: 68, y: 56.0, box: 'lw-hours', display: formatHoursShort(hours) },
    { id: 'lw-dist', label: 'Leeway distance (Leeway speed × a hrs) nm', x: 55, y: 56.7, box: 'lw-dist', display: fmt(ctx.lwSpeedFinal ? ctx.lwSpeedFinal * hours : null, 2) },
    { id: 'distLR', label: 'Distance Left/Right (jarak L–R) nm', x: 32, y: 67.0, box: 'distLR', display: fmt(ctx.distLR, 2), sourceNav: { target: 'map', vectorId: 'datum-sep', label: 'Peta — Jarak Antar Datum (L–R)' } },
    { id: 'lw-l', label: 'Leeway vector LW (L) — arah (°T)', x: 47, y: 50.1, box: 'lw-l', display: deg(ctx.leewayDivLeft), sourceNav: { target: 'map', vectorId: 'drift-left', label: 'Peta — Vektor Drift Kiri (L)' } },
    { id: 'lw-r', label: 'Leeway vector LW (R) — arah (°T)', x: 61, y: 50.1, box: 'lw-r', display: deg(ctx.leewayDivRight), sourceNav: { target: 'map', vectorId: 'drift-right', label: 'Peta — Vektor Drift Kanan (R)' } },
    { id: 'dl', label: 'Distance (L) nm', x: 45, y: 61.7, box: 'dl', display: fmt(ctx.dL, 2), sourceNav: { target: 'map', vectorId: 'drift-left', label: 'Peta — Vektor Drift Kiri (L)' } },
    { id: 'dr', label: 'Distance (R) nm', x: 74, y: 61.7, box: 'dr', display: fmt(ctx.dR, 2), sourceNav: { target: 'map', vectorId: 'drift-right', label: 'Peta — Vektor Drift Kanan (R)' } },
    { id: 'del', label: 'd(L) → de (L) nm', x: 45, y: 64.6, box: 'del', display: fmt(ctx.deL, 2), sourceNav: { target: 'map', vectorId: 'drift-left', label: 'Peta — Vektor Drift Kiri (L)' } },
    { id: 'der', label: 'd(R) → de (R) nm', x: 74, y: 64.6, box: 'der', display: fmt(ctx.deR, 2), sourceNav: { target: 'map', vectorId: 'drift-right', label: 'Peta — Vektor Drift Kanan (R)' } },
        // Jabarkan rumus De dengan angka (permintaan operator — ruang kotak lega).
    { id: 'de', label: 'De — Total drift error (nm)', x: 60, y: 65.8, box: 'de', display: ctx.De != null ? `(${fmt(ctx.deL, 2)}+${fmt(ctx.deR, 2)}+${fmt(ctx.distLR, 2)})/2 = ${fmt(ctx.De, 2)}` : '—', sourceNav: { target: 'map', vectorId: 'datum-sep', label: 'Peta — Total Drift Error (De)' } },
    { id: 'x-err', label: 'Distress craft error (x) — Table J-1 [1, 2 atau 3] nm', x: 47, y: 72.9, box: 'x-err', display: fmt(ctx.xErr, 1), request: fixErrorRef('Worksheet 1 — Distress craft error (x) (Table J)', ctx.xErr, `${fmt(ctx.xErr, 1)} NM`) },
    { id: 'y-err', label: 'Search craft error (y) — Table J-1 [1, 2 atau 3] nm', x: 76, y: 75.7, box: 'y-err', display: fmt(ctx.yErr, 1), request: fixErrorRef('Worksheet 1 — Search craft error (y) (Table J)', ctx.yErr, `${fmt(ctx.yErr, 1)} NM`) },
    // Jabarkan angka di rumus: √(De² + x² + y²) = hasil (permintaan operator).
    { id: 'e', label: 'Total probable error (E) = √(De² + x² + y²) nm', x: 46, y: 78.1, box: 'e', display: ctx.E != null ? `√(${fmt(ctx.De, 2)}² + ${fmt(ctx.xErr, 1)}² + ${fmt(ctx.yErr, 1)}²) = ${fmt(ctx.E, 2)}` : '—' },
    // Safety factor: JANGAN tulis angka — lingkari opsi tercetak di lembar.
    { id: 'fs', label: 'Safety factor (fs) — lingkari pilihan tercetak', box: fsCircleBox(ctx.fs), display: '', circle: true },
    { id: 'r', label: 'Search radius (E × fs) nm', x: 46, y: 87.8, box: 'r', display: fmt(ctx.R, 2) },
    { id: 'r-round', label: 'Search radius rounded up to whole figure — nm', x: 46, y: 90.6, box: 'r-round', display: ctx.R != null ? fmt(Math.ceil(ctx.R), 0) : '—' },
    { id: 'ao', label: 'Search area (nm²)', x: 46, y: 93.4, box: 'ao', display: fmt(ctx.Ao, 2) },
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

// ---------------------------------------------------------------------------
// Header Search Platform — format 'jenis SRU<spasi>Call Sign' (permintaan
// operator, mis. 'Helikopter HR-3604'). Jenis dari aset terikat lembar
// (assetType) atau enum platform worksheet; call sign dari nama aset /
// sruName lembar (isian AI Asisten juga lewat jalur ini).
// ---------------------------------------------------------------------------

const SRU_JENIS_LABELS: Record<string, string> = {
  helicopter: 'Helikopter',
  'fixed-wing-aircraft': 'Pesawat fixed wing',
  'fixed-wing': 'Pesawat fixed wing',
  'rescue-vessel': 'Kapal SAR',
  'patrol-boat': 'Kapal patroli',
  rib: 'RIB',
  'sea-rider': 'Sea Rider',
};

/** Gabungkan jenis SRU + call sign menjadi satu teks header (boleh kosong). */
export function composeSruPlatformDisplay(assetType?: string, sruName?: string, platform?: string): string {
  const jenis = SRU_JENIS_LABELS[assetType ?? ''] ?? SRU_JENIS_LABELS[platform ?? ''] ?? null;
  const callsign = (sruName ?? '').trim();
  if (jenis && callsign) return `${jenis} ${callsign}`;
  return jenis ?? (callsign || '');
}

/** Arah angin header 3 digit + simbol derajat (055°) — kosong bila tidak ada. */
function windDirHeaderText(dir?: number): string {
  if (dir == null || !(dir > 0)) return '';
  return `${Math.round(dir)}`.padStart(3, '0') + '°';
}

export interface Ws2OverlayCtx {
  platform?: 'fixed-wing' | 'helicopter' | '';
  tasKts?: number;
  target?: W2Target | '';
  targetLabel?: string | null;
  /** Call sign / nama SRU pemilik lembar (header 'jenis + call sign'). */
  sruName?: string;
  /** Tipe aset terikat lembar ('helicopter' | 'fixed-wing-aircraft' | ...). */
  assetType?: string;
  visibilityIndex?: number;
  windKts?: number;
  /** Arah angin ASW (°T, DARI) — fallback header Wind bila angin kasus kosong. */
  windDirFrom?: number;
  caseWindKts?: number;
  /** Arah angin KASUS (°T, DARI) — sumber utama header Wind WS2 (soal AI Asisten). */
  caseWindDirFrom?: number;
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
  /** Compiled By — nama akun login. */
  plannerName?: string;
  /** Date header — tanggal worksheet diisi. */
  date?: string;
}

interface WsRowSpec {
  id: string;
  label: string;
  y: number;
  ref?: (colIdx: number, heightLabel: string) => OverlayTableRef | undefined;
}

function i7RowKey(windKts?: number, waveM?: number): 'r1' | 'r2' | 'r3' {
  const w = windKts ?? 0;
  const s = waveM ?? 0;
  if (w > 25 || s > 1.5) return 'r3';
  if (w >= 15 || s >= 1) return 'r2';
  return 'r1';
}

function i7ColKey(target?: string): 'small' | 'other' {
  const t = (target ?? '').toLowerCase();
  if (t.includes('piw') || t.includes('raft') || t.includes('boat') || t.includes('10m') || t.includes('small')) {
    return 'small';
  }
  return 'other';
}

function i8ColKey(platform?: string, tasKts?: number): string | undefined {
  const tas = tasKts ?? 0;
  if (platform === 'helicopter') {
    if (tas <= 75) return 'heli60';
    if (tas <= 105) return 'heli90';
    if (tas <= 130) return 'heli120';
    return 'heli140';
  }
  if (platform === 'fixed-wing') {
    if (tas <= 165) return 'fw<=150';
    if (tas <= 195) return 'fw180';
    return 'fw210';
  }
  return undefined;
}

function w2RowSpecs(ctx: Ws2OverlayCtx): WsRowSpec[] {
  const vis = ctx.visibilityIndex != null && ctx.visibilityIndex >= 0 ? W2_VISIBILITY_LABELS[ctx.visibilityIndex] : undefined;
  const page = ctx.platform === 'helicopter' ? 15 : 13;
  const tableId = ctx.platform === 'helicopter' ? 'I-6' : 'I-5';
  const fsPage = 17;
  const fwRow = i7RowKey(ctx.windKts || ctx.caseWindKts, ctx.caseWaveHeightM);
  const fwCol = i7ColKey(ctx.target);
  const fsRow = ctx.target ? W2_TARGET_OPTIONS.find((t) => t.id === ctx.target)?.fsRow : undefined;
  const fsCol = i8ColKey(ctx.platform, ctx.tasKts);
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
      ref: () => ({ docId: 'appendix-i', page: 16, tableId: 'I-7', rowKey: fwRow, colKey: fwCol, sourceLabel: 'Worksheet 2 — Fw (Table I-7)', allowOverride: false }),
    },
    {
      id: 'fs', label: 'Speed Correction Factor (Fs) — Table I-8', y: 29.2,
      ref: () => ({ docId: 'appendix-i', page: fsPage, tableId: 'I-8', rowKey: fsRow, colKey: fsCol, sourceLabel: 'Worksheet 2 — Fs (Table I-8)', allowOverride: false }),
    },
    { id: 'ff', label: 'Fatigue Correction Factor (Ff) — 0.9 bila fatigue', y: 32.4 },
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
  // Fatigue default "No" (permintaan operator: header Fatigue Factor lingkaran
  // 'No' sejak awal, sinkron dengan Ff = 1.0 baris di bawahnya — editable via
  // klik lingkaran / dropdown worksheet klasik).
  const fatigue: 'Yes' | 'No' = ctx.fatigue === 'Yes' ? 'Yes' : 'No';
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
      fatigue,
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
    // Baris Ff (fatigue) — nilai yang dipakai engine baris ini (default No → 1.0)
    const ffVal = fatigue === 'Yes' ? 0.9 : 1.0;
    push(specs[3], ffVal.toFixed(2));
    push(specs[4], number(row.W, 2));
    push(specs[5], number(row.S, 1));
    push(specs[6], number(row.C, 2));
    push(specs[7], podText(row.POD, ready), podRef(`Worksheet 2 — POD (Figure I-12, ${h} ft)`, row.C, row.POD, Number(ctx.searchNumber) || 1));
    push(specs[8], ctx.areaAoNm2 ? ctx.areaAoNm2.toFixed(1) : '—');
    push(specs[9], hoursText(row.T, ready));
  });
  // Header worksheet 2 — kotak titik-titik terkalibrasi pada lembar asli.
  // Search Platform: format 'jenis SRU + Call Sign' (mis. 'Helikopter HR-3604').
  const platformDisplay = composeSruPlatformDisplay(ctx.assetType, ctx.sruName, ctx.platform);
  const targetMeta = ctx.target ? W2_TARGET_OPTIONS.find((t) => t.id === ctx.target) : undefined;
  const visLabel = ctx.visibilityIndex != null && ctx.visibilityIndex >= 0 ? W2_VISIBILITY_LABELS[ctx.visibilityIndex] : null;
  // Header Wind WS2 = angin SOAL KASUS yang di-upload AI Asisten
  // (caseWindDirFrom/caseWindKts — permintaan operator, contoh kasus PK-TAL);
  // fallback angin ASW bila kasus tidak mengisi angin.
  const hasCaseWind = (ctx.caseWindKts ?? 0) > 0;
  const windDir = hasCaseWind ? ctx.caseWindDirFrom : ctx.windDirFrom;
  const windSpeed = hasCaseWind ? ctx.caseWindKts : ctx.windKts;
  values.push({ id: 'hdr-platform', label: 'Search Platform', x: 20, y: 16.4, box: 'hdr-platform', display: platformDisplay });
  values.push({ id: 'hdr-tas', label: 'Search Platform TAS', x: 42, y: 14.6, box: 'hdr-tas', display: ctx.tasKts ? `${ctx.tasKts} knots` : '' });
  values.push({ id: 'hdr-object', label: 'Search Object', x: 80, y: 16.4, box: 'hdr-object', display: targetMeta?.label ?? '' });
  values.push({ id: 'hdr-visibility', label: 'MET Visibility (KM)', x: 16, y: 20.2, box: 'hdr-visibility', display: visLabel ?? '' });
  values.push({ id: 'hdr-wind-dir', label: `Wind — arah (°T) ${hasCaseWind ? 'dari soal kasus' : 'dari ASW (fallback)'}`, x: 33, y: 20.2, box: 'hdr-wind-dir', display: windDirHeaderText(windDir) });
  values.push({ id: 'hdr-wind', label: `Wind — laju (kts) ${hasCaseWind ? 'dari soal kasus' : 'dari ASW (fallback)'}`, x: 38, y: 20.2, box: 'hdr-wind', display: windSpeed ? `${Math.round(windSpeed)}` : '' });
  values.push({ id: 'hdr-hours', label: 'Total Search Hours Available at 120 KTS (V)', x: 40, y: 59.8, box: 'hdr-hours', display: ctx.hoursAvailable ? `${fmt(ctx.hoursAvailable, 1)} jam` : '' });
  values.push({ id: 'hdr-planner', label: 'Compiled By', x: 66, y: 7.4, box: 'hdr-planner', display: txt(ctx.plannerName) });
  values.push({ id: 'hdr-date', label: 'Date', x: 60, y: 10.0, box: 'hdr-date', display: txt(ctx.date) });
  // Lingkaran header Fatigue Factor — default "No", klik untuk mengganti Yes/No.
  values.push({ id: 'fatigue', label: `Fatigue Factor — ${fatigue} (klik untuk mengganti Yes/No)`, box: fatigue === 'Yes' ? 'fatigue-yes' : 'fatigue-no', display: '', circle: true });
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
  /** Compiled By — nama akun login. */
  plannerName?: string;
  /** Date header — tanggal worksheet diisi. */
  date?: string;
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
  // Fatigue default "No" (sinkron lingkaran header & Ff = 1.0) — editable.
  const fatigue: 'Yes' | 'No' = ctx.fatigue === 'Yes' ? 'Yes' : 'No';
  const fv = ctx.fvOverride !== undefined && ctx.fvOverride > 0 ? ctx.fvOverride : lookupLandFv(ctx.target || null, veg);
  const ff = fatigue === 'Yes' ? 0.9 : 1.0;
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
      rowKey: ctx.target || undefined, colKey: vis ? String(vis) : undefined,
      sourceLabel: `Worksheet 3 — Wu (Table I-9 · ${height} ft)`,
      currentValue: wu ?? null, currentValueLabel: wu !== null ? `${wu.toFixed(1)} NM` : undefined,
      allowOverride: false,
    });
    push('fv', 'Terrain/Vegetation Correction Factor (Fv) — Table I-10', Y.fv, fv !== null ? fv.toFixed(2) : '—', {
      docId: 'appendix-i', page: 19, tableId: 'I-10',
      rowKey: ctx.target || undefined, colKey: veg ? String(veg) : undefined,
      sourceLabel: 'Worksheet 3 — Fv (Table I-10)',
      currentValue: fv ?? null, currentValueLabel: fv !== null ? fv.toFixed(2) : undefined,
      allowOverride: false,
    });
    push('ff', 'Fatigue Correction Factor (Ff)', Y.ff, ff !== null ? ff.toFixed(2) : '—');
    push('w', 'Sweep Width Factor W = Wu·Fv·Ff', Y.w, w !== null ? w.toFixed(2) : '—');
    push('s', 'Practical Track Spacing S (NM)', Y.s, s !== null ? s.toFixed(1) : '—');
    push('c', 'Coverage Factor C = W/S', Y.c, c !== null ? c.toFixed(2) : '—');
    push('pod', 'Probability of Detection (POD) — Figure I-12', Y.pod, podText(pod, pod !== null),
      c !== null && pod !== null ? podRef(`Worksheet 3 — POD (Figure I-12, ${height} ft)`, c, pod, Number(ctx.searchNumber) || 1) : undefined);
    push('a', 'Search Area A (SQ NM)', Y.a, ctx.areaA ? ctx.areaA.toFixed(1) : '—');
    const t = ctx.searchSpeedKts && s && ctx.areaA ? ctx.areaA / (ctx.searchSpeedKts * s) : null;
    push('t', 'Search Hours (T) Required at 120 KTS (V)', Y.t, hoursText(t, t !== null));
  });
  values.push({ id: 'hdr-vis', label: 'MET Visibility (KM)', x: 20, y: 15.6, box: 'hdr-vis', display: vis ? `${vis}` : '' });
  values.push({ id: 'hdr-object', label: 'Search Object', x: 40, y: 14.2, box: 'hdr-object', display: ctx.target || '' });
  values.push({ id: 'hdr-spd', label: 'Total Search Hours Available at 120 KTS (dari Worksheet 4/6)', x: 55, y: 21.0, box: 'hdr-spd', display: ctx.hoursAvailable ? `${fmt(ctx.hoursAvailable, 1)} jam` : '' });
  values.push({ id: 'hdr-planner', label: 'Compiled By', x: 66, y: 7.4, box: 'hdr-planner', display: txt(ctx.plannerName) });
  values.push({ id: 'hdr-date', label: 'Date', x: 60, y: 10.4, box: 'hdr-date', display: txt(ctx.date) });
  // Lingkaran header Fatigue Factor — default "No", klik untuk mengganti Yes/No.
  values.push({ id: 'fatigue', label: `Fatigue Factor — ${fatigue} (klik untuk mengganti Yes/No)`, box: fatigue === 'Yes' ? 'fatigue-yes' : 'fatigue-no', display: '', circle: true });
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
    values.push({ id: `tr-${p}`, label: `Position ${p} — Track distance since last Positive Fix (Tr) nm`, x, y: W4_Y.tr, box: `tr-${i}`, display: fmt(tr ?? null, 1) });
    values.push({ id: `x-${p}`, label: `Position ${p} — Distress Craft Position Error (Fix+10%Tr) (x) nm`, x, y: W4_Y.x, box: `x-${i}`, display: fmt(xErr, 1), request: xErr != null ? jRef('Distress craft position error (x)', 'x') : undefined });
    values.push({ id: `y-${p}`, label: `Position ${p} — Search Draft Navigation Error (y) nm`, x, y: W4_Y.y, box: `y-${i}`, display: fmt(yErr ?? null, 1), request: yErr != null ? jRef('Search draft navigation error (y)', 'y') : undefined });
    values.push({ id: `e-${p}`, label: `Position ${p} — Probable Error of Position (e) nm`, x, y: W4_Y.e, box: `e-${i}`, display: fmt(eList ?? null, 1) });
    values.push({ id: `r-${p}`, label: `Position ${p} — Search Radius (R) = (e) × (fs) nm`, x, y: W4_Y.r, box: `r-${i}`, display: fmt(rList ?? null, 1) });
    values.push({ id: `rr-${p}`, label: `Position ${p} — Rounded up of Radius nm`, x, y: W4_Y.rr, box: `rr-${i}`, display: fmt(roundedList ?? null, 0) });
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
  /** Call sign / nama SRU kapal pemilik lembar (header 'jenis + call sign'). */
  sruName?: string;
  /** Tipe aset terikat lembar ('rescue-vessel' | 'patrol-boat' | 'rib' | 'sea-rider'). */
  assetType?: string;
  windKts?: number;
  /** Arah angin hasil ASW (°T, DARI) — sumber utama header Wind WS8. */
  windDirFrom?: number;
  caseWindKts?: number;
  /** Arah angin kasus (°T, DARI) — fallback header bila ASW kosong. */
  caseWindDirFrom?: number;
  caseWaveHeightM?: number;
  fatigue?: 'Yes' | 'No' | '';
  searchNumber?: SearchNumber | 0;
  vesselSpeedKts?: number;
  areaAoNm2?: number;
  hoursAvailable?: number;
  fwOverride?: number;
  wuOverrides?: Record<string, number>;
  /** Compiled By — nama akun login. */
  plannerName?: string;
  /** Date header — tanggal worksheet diisi. */
  date?: string;
}

export function buildWs8Overlays(ctx: Ws8OverlayCtx): WorksheetOverlayValue[] {
  const values: WorksheetOverlayValue[] = [];
  // Fatigue default "No" (sinkron lingkaran header & Ff = 1.0) — editable.
  const fatigue: 'Yes' | 'No' = ctx.fatigue === 'Yes' ? 'Yes' : 'No';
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
      fatigue,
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
    // KLIK NILAI → panel verifikasi + auto-scroll & blinking sel rujukan:
    // colKey WAJIB identik kunci kolom tabel manual — Table I-3 memakai kunci
    // komposit '<eye>:<vis>' ('8:20' / '14:20'), Table I-4 vis polos.
    // Sebelumnya colKey vis polos sehingga kolom tidak ketemu: sel tidak
    // di-blink dan panel tidak scroll ke nilai (keluhan operator WS 8).
    const wuVisKey = ctx.visibilityKm || undefined;
    const wuColKey = wuVisKey ? (eye === 'MERSHIP' ? wuVisKey : `${eye}:${wuVisKey}`) : undefined;
    push('wu', `Uncorrected Sweep Width (Wu) — Table ${wuTableId}`, Y.wu, number(row.Wu, 1), {
      docId: 'appendix-i', page: 12, tableId: wuTableId, groupKey: eye === 'MERSHIP' ? 'MERSHIP' : eye,
      rowKey: ctx.target || undefined, colKey: wuColKey,
      sourceLabel: `Worksheet 8 — Wu (Table ${wuTableId} · eye ${eye})`,
      currentValue: row.Wu, currentValueLabel: `${row.Wu.toFixed(1)} NM`,
      allowOverride: false,
    });
    push('fw', 'Maritime Weather Correction Factor (Fw) — Table I-7', Y.fw, number(row.fw, 2), {
      docId: 'appendix-i', page: 16, tableId: 'I-7',
      rowKey: i7RowKey(ctx.windKts || ctx.caseWindKts, ctx.caseWaveHeightM),
      colKey: i7ColKey(ctx.target),
      sourceLabel: 'Worksheet 8 — Fw (Table I-7)',
      currentValue: row.fw, currentValueLabel: row.fw.toFixed(2), allowOverride: false,
    });
    push('ff', 'Fatigue Correction Factor (Ff)', Y.ff, number(row.ff, 2));
    push('w', 'Sweep Width Factor W = Wu·Fw·Ff', Y.w, number(row.W, 2));
    push('s', 'Practical Track Spacing S (NM)', Y.s, number(row.S, 1));
    push('c', 'Coverage Factor C = W/S', Y.c, number(row.C, 2));
    push('pod', 'Probability of Detection (POD) — Figure I-12', Y.pod, podText(row.POD, ready),
      podRef(`Worksheet 8 — POD (Figure I-12, eye ${eye})`, row.C, row.POD, Number(ctx.searchNumber) || 1));
    push('a', 'Search Area A (SQ NM) — dari Worksheet 1', Y.a, ctx.areaAoNm2 ? ctx.areaAoNm2.toFixed(1) : '—');
    push('t', 'Search Hours (T) Required', Y.t, hoursText(row.T, ready));
  });
  // Header worksheet 8 — Search Platform 'jenis + call sign' (mekanisme sama
  // dengan WS2), Search Object = label terbaca dari W8_TARGET_OPTIONS (mekanisme
  // targetMeta WS2 — ikut pilihan kartu AI Asisten), Wind = HASIL ASW
  // (arah + laju; fallback angin kasus bila ASW belum dihitung).
  const platformDisplay = composeSruPlatformDisplay(ctx.assetType, ctx.sruName);
  const objectLabel = ctx.target ? (W8_TARGET_OPTIONS.find((t) => t.id === ctx.target)?.label ?? ctx.target) : '';
  const hasAswWind = (ctx.windKts ?? 0) > 0;
  const windDir = hasAswWind ? ctx.windDirFrom : ctx.caseWindDirFrom;
  const windSpeed = hasAswWind ? ctx.windKts : ctx.caseWindKts;
  values.push({ id: 'hdr-platform', label: 'Search Platform', x: 18, y: 16.8, box: 'hdr-platform', display: platformDisplay });
  values.push({ id: 'hdr-object', label: 'Search Object', x: 56, y: 16.8, box: 'hdr-object', display: objectLabel });
  values.push({ id: 'hdr-wind-dir', label: `Wind — arah (°T) ${hasAswWind ? 'hasil ASW' : 'dari soal kasus (fallback)'}`, x: 36, y: 19.2, box: 'hdr-wind-dir', display: windDirHeaderText(windDir) });
  values.push({ id: 'hdr-wind', label: `Wind — laju (kts) ${hasAswWind ? 'hasil ASW' : 'dari soal kasus (fallback)'}`, x: 41, y: 19.2, box: 'hdr-wind', display: windSpeed ? `${Math.round(windSpeed)}` : '' });
  values.push({ id: 'hdr-visibility', label: 'MET Visibility (KM) — header lembar', x: 30, y: 18.0, box: 'hdr-visibility', display: ctx.visibilityKm || '' });
  values.push({ id: 'hdr-hours', label: 'Total Search Hours Available — (dari Worksheet No.7)', x: 30, y: 46.0, box: 'hdr-hours', display: ctx.hoursAvailable ? `${fmt(ctx.hoursAvailable, 1)} jam` : '' });
  values.push({ id: 'hdr-planner', label: 'Compiled By', x: 62, y: 8.0, box: 'hdr-planner', display: txt(ctx.plannerName) });
  values.push({ id: 'hdr-date', label: 'Date', x: 56, y: 11.0, box: 'hdr-date', display: txt(ctx.date) });
  // Lingkaran header Fatigue Factor — default "No", klik untuk mengganti Yes/No.
  values.push({ id: 'fatigue', label: `Fatigue Factor — ${fatigue} (klik untuk mengganti Yes/No)`, box: fatigue === 'Yes' ? 'fatigue-yes' : 'fatigue-no', display: '', circle: true });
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
  /** Jarak transit berangkat S go (NM) — sel "= S go / V TAS". */
  transitGoNm?: number | null;
  /** Jarak transit kembali S back (NM) — sel "= S back / V". */
  transitBackNm?: number | null;
  totalTransitMins?: number | null;
  tsfMins?: number | null;
  oseMins?: number | null;
  oseHours?: number | null;
  estHours?: number | null;
  sweepWidthNm?: number | null;
  sweepAreaNm2?: number | null;
  /** Variable Transit udara (10%/15% mesin × Total Tr) — menit. */
  variableTransitMins?: number | null;
  /** Reserve udara (piston 45' / turbine-helikopter 30') — menit. */
  reserveMins?: number | null;
  /** Terminal Aerodrome Forecast (TAF) — menit (cerah 0 / inter 30 / tempo 60). */
  tafMins?: number | null;
  /** Luas search area yang ditugaskan pada SRU ini (NM²) — baris NOTES. */
  assignedAreaNm2?: number | null;
  /** Jenis mesin alut udara — penjabaran Variable (15%/10%) & Reserve
   *  (Piston 45' / Turbin 30' / Helicopter 30') pada sel tercetak seksi A. */
  airEngine?: 'piston' | 'turbine' | 'helicopter';
  /** Kondisi TAF aset — penjabaran pemilihan nilai TAF
   *  (Cerah 0' / Inter 30' / Tempo 60') pada sel tercetak seksi A. */
  tafCondition?: 'cerah' | 'inter' | 'tempo';
  /** Nama pangkalan aset — penjabaran asal S go / S back
   *  (udara: homebase/bandara; laut: dermaga/pelabuhan). */
  homeBaseLabel?: string;
  /** ID vektor rute transit di peta — klik S go / S back pada lembar asli
   *  mengarahkan (blink oranye) ke vektornya (mekanisme Worksheet 1). */
  vectorIdGo?: string;
  vectorIdBack?: string;
  /** true = lembar udara (y AIR), false = laut (y MAR). */
  air: boolean;
}

const EST_Y = {
  air: { name: 12.5, e: 13.9, v: 15.3, vsearch: 16.7, trgo: 21.9, trtot: 26.2, tsf: 56.8, ose: 64.9, est: 71.4, vsearchD: 77.1, s: 79.3, a: 81.2 },
  mar: { name: 12.5, e: 13.9, v: 15.3, vsearch: 16.7, trgo: 21.9, trtot: 26.2, tsf: 29.6, ose: 37.7, est: 44.1, vsearchD: 49.9, s: 52.0, a: 54.0 },
};

export function buildEstOverlays(ctx: EstOverlayCtx): WorksheetOverlayValue[] {
  const y = ctx.air ? EST_Y.air : EST_Y.mar;
  const mins = (v: number | null | undefined) => fmt(v, 1);
  const values: WorksheetOverlayValue[] = [
    { id: 'sru-name', label: 'SRU NAME', x: 34, y: y.name, box: 'sru-name', display: ctx.sruName || '—' },
    { id: 'pic', label: 'CAPTAIN / PIC', x: 78, y: y.name, box: 'pic', display: ctx.pic || '—' },
    { id: 'e', label: 'Endurance (E) — menit', x: 34, y: y.e, box: 'e', display: mins(ctx.enduranceMins) },
    { id: 'v', label: `Speed (V ${ctx.air ? 'TAS' : ''}) — kts`, x: 34, y: y.v, box: 'v', display: fmt(ctx.transitSpeedKts, 0) },
    { id: 'vsearch', label: 'Search Speed (V search) — kts', x: 34, y: y.vsearch, box: 'vsearch', display: fmt(ctx.searchSpeedKts, 0) },
    { id: 'trgo', label: 'Transit Go (Tr Go) — menit', x: 52, y: y.trgo, box: 'trgo', display: mins(ctx.transitGoMins) },
    { id: 'trback', label: 'Transit Back (Tr Back) — menit', x: 52, y: y.trgo, box: 'trback', display: mins(ctx.transitBackMins) },
    { id: 'trtot', label: 'Total Transit (Total Tr) — menit', x: 52, y: y.trtot, box: 'trtot', display: mins(ctx.totalTransitMins) },
    { id: 'tsf', label: 'Total Safety Fuel (TSF) — menit', x: 34, y: y.tsf, box: 'tsf', display: mins(ctx.tsfMins) },
    { id: 'ose', label: 'On Scene Endurance (OSE = E − TSF) — menit', x: 52, y: y.ose, box: 'ose', display: mins(ctx.oseMins) },
    { id: 'est', label: 'Effective Search Time (EST = 85% × OSE) — jam', x: 52, y: y.est, box: 'est', display: fmt(ctx.estHours, 2) },
    { id: 'vsearch-d', label: 'D.1 — Search Speed (V search) — kts', x: 34, y: y.vsearchD, box: 'vsearch-d', display: fmt(ctx.searchSpeedKts, 0) },
    { id: 's', label: 'D.2 — Spacing (S) — Nm', x: 34, y: y.s, box: 's', display: fmt(ctx.sweepWidthNm, 1) },
    { id: 'a', label: 'Sweep Width Area (A) = T × V × S — Nm²', x: 46, y: y.a, box: 'a', display: fmt(ctx.sweepAreaNm2, 2) },
  ];
  // Lembar udara: baris Variable Transit (10%/15% mesin), Reserve, dan TAF
  // pada seksi A — TSF total = Tr + Var + Reserve + TAF (nilai tsf di atas).
  if (ctx.air) {
    values.push(
      { id: 'tr-var', label: 'Variable Transit (10%/15% × Total Tr) — menit', box: 'tr-var', display: mins(ctx.variableTransitMins) },
      { id: 'reserve', label: 'Reserve — menit', box: 'reserve', display: mins(ctx.reserveMins) },
      { id: 'taf', label: 'Terminal Aerodrome Forecast (TAF) — menit', box: 'taf', display: mins(ctx.tafMins) },
    );
  }
  // Sel-dalam baris Section A/B/C/D — semua langkah rumus tercetak terisi
  // (referensi: worksheet alokasi aset interaktif di bawah lembar asli).
  // S go & S back — jarak DARI PETA (geodesik):
  //  - udara: S go = jarak Homebase/Bandara → CSP, S back = jarak Exit Point →
  //    Homebase/Bandara.
  //  - laut : S go = jarak Dermaga/Pelabuhan → CSP, S back = jarak Exit Point →
  //    Dermaga/Pelabuhan.
  // Klik nilai S go / S back → blink vektor rute transitnya di peta
  // (mekanisme sama dengan Worksheet 1 — SourceNav → highlightId SeaMap).
  const goNav = ctx.vectorIdGo && ctx.transitGoNm
    ? { target: 'map' as const, vectorId: ctx.vectorIdGo, label: `peta (rute transit Go: ${ctx.homeBaseLabel ?? 'pangkalan'} → CSP)` }
    : undefined;
  const backNav = ctx.vectorIdBack && ctx.transitBackNm
    ? { target: 'map' as const, vectorId: ctx.vectorIdBack, label: `peta (rute transit Back: Exit Point → ${ctx.homeBaseLabel ?? 'pangkalan'})` }
    : undefined;
  values.push(
    { id: 'trgo-s', label: `S go — jarak ${ctx.homeBaseLabel ?? 'pangkalan'} → CSP (NM)${goNav ? ' — klik untuk lihat vektornya di peta' : ''}`, box: 'trgo-s', display: ctx.transitGoNm ? fmt(ctx.transitGoNm, 1) : '', sourceNav: goNav },
    { id: 'trgo-h', label: 'V TAS — kecepatan transit (kts)', box: 'trgo-h', display: fmt(ctx.transitSpeedKts, 0) },
    { id: 'trback-s', label: `S back — jarak Exit Point → ${ctx.homeBaseLabel ?? 'pangkalan'} (NM)${backNav ? ' — klik untuk lihat vektornya di peta' : ''}`, box: 'trback-s', display: ctx.transitBackNm ? fmt(ctx.transitBackNm, 1) : '', sourceNav: backNav },
    { id: 'trback-h', label: 'V — kecepatan transit (kts)', box: 'trback-h', display: fmt(ctx.transitSpeedKts, 0) },
    { id: 'trtot-go', label: 'Total Transit — Tr Go (menit)', box: 'trtot-go', display: mins(ctx.transitGoMins) },
    { id: 'trtot-back', label: 'Total Transit — Tr Back (menit)', box: 'trtot-back', display: mins(ctx.transitBackMins) },
    { id: 'ose-e', label: 'OSE — Endurance E (menit)', box: 'ose-e', display: mins(ctx.enduranceMins) },
    { id: 'ose-tsf', label: 'OSE — TSF (menit)', box: 'ose-tsf', display: mins(ctx.tsfMins) },
    { id: 'ose-hrs', label: 'OSE dalam jam = OSE / 60', box: 'ose-hrs', display: fmt(ctx.oseMins != null ? ctx.oseMins / 60 : null, 2) },
    { id: 'est-ose', label: 'EST — OSE dalam jam', box: 'est-ose', display: fmt(ctx.oseMins != null ? ctx.oseMins / 60 : null, 2) },
    { id: 'a-est', label: 'Sweep Width Area — EST (jam)', box: 'a-est', display: fmt(ctx.estHours, 2) },
    { id: 'a-v', label: 'Sweep Width Area — V search (kts)', box: 'a-v', display: fmt(ctx.searchSpeedKts, 0) },
    { id: 'a-s', label: 'Sweep Width Area — S (NM)', box: 'a-s', display: fmt(ctx.sweepWidthNm, 1) },
  );
  // PENJABARAN seksi A lembar UDARA — sel langkah rumus tercetak terisi semua:
  //  1. Total Tr   : (sudah — trtot-go/trtot-back/trtot)
  //  2. Variable   : baris mesin terpilih "15%/10% x Total Tr = [Total Tr] = [var]"
  //  3. Reserve    : baris mesin terpilih "Piston 45' / Turbin 30' / Helicopter 30'"
  //  4. TAF        : baris kondisi terpilih "Cerah 0' / Inter 30' / Tempo 60'"
  //  5. TSF = 1+2+3+4 : sel penjumlahan
  if (ctx.air) {
    const engine = ctx.airEngine;
    const tt = ctx.totalTransitMins;
    if (engine && tt != null && tt > 0) {
      // Penjabaran penghitungan VARIABLE — hanya baris mesin terpilih yang terisi.
      const isPiston = engine === 'piston';
      values.push(
        { id: 'trtot-piston', label: `Variable — Total Tr pada baris Piston (15%) = ${fmt(tt, 1)} menit`, box: 'trtot-piston', display: fmt(tt, 1) },
        { id: 'var-piston', label: `Variable Transit mesin PISTON = 15% × ${fmt(tt, 1)} = ${fmt(ctx.variableTransitMins, 1)} menit`, box: 'var-piston', display: isPiston ? mins(ctx.variableTransitMins) : '' },
        { id: 'trtot-turbin', label: `Variable — Total Tr pada baris Turbin (10%) = ${fmt(tt, 1)} menit`, box: 'trtot-turbin', display: fmt(tt, 1) },
        { id: 'var-turbin', label: `Variable Transit mesin TURBIN = 10% × ${fmt(tt, 1)} = ${fmt(ctx.variableTransitMins, 1)} menit`, box: 'var-turbin', display: !isPiston ? mins(ctx.variableTransitMins) : '' },
      );
    }
    // Penjabaran PEMILIHAN NILAI RESERVE — hanya baris mesin terpilih.
    if (engine === 'piston') {
      values.push({ id: 'res-piston', label: 'Reserve mesin PISTON = 45 menit (baris Piston (45\') terisi)', box: 'res-piston', display: '45' });
    } else if (engine === 'turbine') {
      values.push({ id: 'res-turbin', label: 'Reserve mesin TURBIN = 30 menit (baris Turbin (30\') terisi)', box: 'res-turbin', display: '30' });
    } else if (engine === 'helicopter') {
      values.push({ id: 'res-heli', label: 'Reserve HELICOPTER = 30 menit (baris Helicopter (30\') terisi)', box: 'res-heli', display: '30' });
    }
    // Penjabaran PEMILIHAN NILAI TAF — hanya baris kondisi terpilih.
    if (ctx.tafCondition === 'cerah') {
      values.push({ id: 'taf-cerah', label: 'TAF kondisi CERAH = 0 menit (baris Cerah (0\') terisi)', box: 'taf-cerah', display: '0' });
    } else if (ctx.tafCondition === 'inter') {
      values.push({ id: 'taf-inter', label: 'TAF kondisi INTER = 30 menit (baris Inter (30\') terisi)', box: 'taf-inter', display: '30' });
    } else if (ctx.tafCondition === 'tempo') {
      values.push({ id: 'taf-tempo', label: 'TAF kondisi TEMPO = 60 menit (baris Tempo (60\') terisi)', box: 'taf-tempo', display: '60' });
    }
    // Penjabaran penghitungan TSF = 1 + 2 + 3 + 4.
    if (ctx.tsfMins != null) {
      values.push(
        { id: 'tsf-1', label: `TSF komponen 1 — Total Tr = ${mins(ctx.totalTransitMins)}`, box: 'tsf-1', display: mins(ctx.totalTransitMins) },
        { id: 'tsf-2', label: `TSF komponen 2 — Variable Transit = ${mins(ctx.variableTransitMins)}`, box: 'tsf-2', display: mins(ctx.variableTransitMins) },
        { id: 'tsf-3', label: `TSF komponen 3 — Reserve = ${mins(ctx.reserveMins)}`, box: 'tsf-3', display: mins(ctx.reserveMins) },
        { id: 'tsf-4', label: `TSF komponen 4 — TAF = ${mins(ctx.tafMins)}`, box: 'tsf-4', display: mins(ctx.tafMins) },
      );
    }
  } else if (ctx.tsfMins != null && ctx.transitGoMins != null && ctx.transitBackMins != null) {
    // Penjabaran penghitungan TSF lembar LAUT: TSF = Tr Go + Tr Back.
    values.push({
      id: 'tsf-sum',
      label: `TSF laut = Tr Go + Tr Back = ${fmt(ctx.transitGoMins, 1)} + ${fmt(ctx.transitBackMins, 1)} = ${fmt(ctx.tsfMins, 1)} menit`,
      box: 'tsf-sum',
      display: `${fmt(ctx.transitGoMins, 1)} + ${fmt(ctx.transitBackMins, 1)}`,
    });
  }
  // Baris NOTES — kapasitas sapuan A = (OSE/60) × V cari × S, dan kesimpulan
  // mampu/tidak terhadap luas search area yang ditugaskan BESERTA sisa
  // endurance (mampu) atau kekurangan endurance dalam menit (tidak mampu):
  // waktu sapu yang dibutuhkan = area / (V cari × S) × 60 menit.
  const oseVal = ctx.oseMins ?? null;
  const vSearch = ctx.searchSpeedKts ?? null;
  const sVal = ctx.sweepWidthNm ?? null;
  if (oseVal !== null && oseVal > 0 && vSearch !== null && vSearch > 0 && sVal !== null && sVal > 0) {
    const aVal = ctx.sweepAreaNm2 ?? (oseVal / 60) * vSearch * sVal;
    values.push({
      id: 'note-a',
      label: 'NOTES — Kapasitas sapuan A = (OSE/60) × V cari × S',
      box: 'note-a',
      display: `Kapasitas sapuan A = (OSE/60) × V cari × S = ${fmt(aVal, 2)} NM² (OSE ${fmt(oseVal, 2)} menit)`,
      freeText: true,
    });
    const area = ctx.assignedAreaNm2 ?? null;
    if (area != null && area > 0) {
      // Menit sapu yang dibutuhkan untuk menutup luas area ditugaskan.
      const needMins = (area / (vSearch * sVal)) * 60;
      const margin = oseVal - needMins;
      values.push({
        id: 'note-area',
        label: 'NOTES — Kesimpulan mampu/tidak + sisa/kekurangan endurance',
        box: 'note-area',
        display: margin >= 0
          ? `Luas search area ditugaskan = ${fmt(area, 2)} NM² — SRU ini MAMPU menyapu area tugas; sisa endurance ± ${fmt(margin, 0)} menit.`
          : `Luas search area ditugaskan = ${fmt(area, 2)} NM² — SRU ini TIDAK MAMPU menyapu seluruh area tugas; kekurangan endurance ± ${fmt(-margin, 0)} menit (perlu SRU tambahan / perpanjangan OSE).`,
        freeText: true,
      });
    } else {
      values.push({
        id: 'note-area',
        label: 'NOTES — Luas search area ditugaskan belum diisi',
        box: 'note-area',
        display: 'Luas search area yang ditugaskan belum diisi — kesimpulan mampu/tidak belum dapat ditentukan.',
        freeText: true,
      });
    }
  } else {
    values.push(
      {
        id: 'note-a',
        label: 'NOTES — Kapasitas sapuan (OSE/V cari/S belum lengkap)',
        box: 'note-a',
        display: 'Kapasitas sapuan A belum dapat dihitung — lengkapi E, TSF, V cari, dan S pada worksheet interaktif.',
        freeText: true,
      },
      {
        id: 'note-area',
        label: 'NOTES — Kesimpulan belum dapat dihitung',
        box: 'note-area',
        display: 'Kesimpulan mampu/tidak belum dapat dihitung — lengkapi E, TSF, V cari, S, dan luas area ditugaskan.',
        freeText: true,
      },
    );
  }
  return values;
}
