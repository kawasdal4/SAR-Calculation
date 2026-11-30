/**
 * OVERLAY PETA/UPS IAMSAR — satu sumber geometri untuk seluruh media plot
 * (Peta Laut, Peta Darat, ONC, UPS) profil IAMSAR.
 *
 * Mengapa modul ini ada:
 * - Sebelumnya IamsarWorksheetMedia memasang IamsarUpsSheet/SeaMap/LandMap/
 *   ONC TANPA properti apa pun (instance "bersih"). Akibatnya walau form
 *   Datum/ADW sudah terisi, LKP, datum kiri/kanan, dan area pencarian tidak
 *   pernah tergambar — berbeda dari profil AusSAR yang menerima state halaman.
 * - Modul ini membaca store form terpusat + hasil engine (sumber yang SAMA
 *   dengan worksheet/ekspor) lalu membangun marker/garis/poligon/lingkaran.
 *
 * PELABELAN VEKTOR — TIRUAN PENUH CARA PROFIL AusSAR (permintaan operator;
 * pola `markers/lines/circles` halaman AusSAR):
 *  - Rantai drift digambar head-to-tail LKP → P1 (TWC) → datum L/R (LW),
 *    tiap vektor berpanah, label "NAMA - ddd°/d.d nm" (pembulatan AusSAR:
 *    25.0 → 25, 12.34 → 12.3), warna mengikuti palet SC/WC/LWL/LWR AusSAR.
 *  - Garis bantu: DD (datum kiri ↔ kanan), d(L)/d(R) dari LKP putus-putus.
 *  - Lingkaran error E berlabel "E - d.d nm" (pola de(L)/De/R AusSAR).
 *  - Marker LKP berbentuk titik-awal (isStart) ala AusSAR; pojok search area
 *    diberi marker huruf "A · SA" … "D · SA" (pola corner-marker AusSAR).
 *
 * Aturan: TIDAK ada koordinat rekaan. Bila datum belum terhitung, overlay
 * menampilkan apa yang ada (LKP) dan `warnings` menjelaskan yang kurang.
 */
import type { IamsarFormStore } from './iamsarFormState';
import type { IamsarEngineResults } from '@/methods/iamsar/forms/types';
import type { LatLng } from '@/lib/sar/geo';
import { distanceNm, bearingDeg } from '@/lib/sar/geo';
import { upsDirect } from '@/lib/sar/upsGeodesic';
import { readIamsarAssetAllocPersist } from './iamsarAssetAllocStore';
import { computeAssetPatternGeometry, effectivePlanPoints, resolveEffectiveTrackSpacing } from '@/methods/iamsar/assetPattern';
import { emptyAssetPatternPlan } from '@/methods/iamsar/assetPattern';
import { sanitizeIamsarOperationGroup, validateIamsarMultiUnit, validateIamsarSubAreas, validateZoneIntersections, alignPlanToSubAreaPolygon, IAMSAR_OPERATION_GROUP_KEY } from '@/methods/iamsar/multiUnit';
import { parseDegText } from './iamsarWs1State';
import { computedIamsarPatternPoints, readPersistedIamsarPatternPanel } from './iamsarPatternState';
import type { IamsarAeroPlot } from '@/lib/ai/iamsarCasePlan';
import {
  buildIamsarAreaShapes,
  type IamsarAreaDatumKind,
  type IamsarAreaExtension,
  type IamsarAreaExtEnd,
  type IamsarAreaShapeChoice,
} from './iamsarAreaShapes';
import { splitIamsarSubAreas, type IamsarSubAreaFacility } from './iamsarSubAreas';

export interface IamsarMapMarker {
  position: LatLng;
  label: string;
  showLabel?: boolean;
  labelDirection?: 'top' | 'right' | 'bottom' | 'left';
  color?: string;
  isStart?: boolean;
  isDatum?: boolean;
  cross?: boolean;
  sequence?: number;
  /** DATA LINEAGE (prompt §8.1): worksheet/field sumber nilai geometri. */
  source?: string;
}

export interface IamsarMapLine {
  from: LatLng;
  to: LatLng;
  color: string;
  label?: string;
  dashed?: boolean;
  arrow?: boolean;
  weight?: number;
  opacity?: number;
  labelClassName?: string;
  /** DATA LINEAGE: worksheet/field sumber arah/jarak vektor. */
  source?: string;
}

export interface IamsarMapPolygon {
  points: LatLng[];
  color: string;
  fillColor?: string;
  fillOpacity?: number;
  label?: string;
  designation?: string;
  /** Nama fasilitas penugasan (sub-area — prompt §6.1). */
  facility?: string;
  /** DATA LINEAGE: worksheet/field sumber dimensi/orientasi area. */
  source?: string;
}

export interface IamsarMapCircle {
  center: LatLng;
  radiusNm: number;
  color: string;
  fillColor?: string;
  fillOpacity?: number;
  label?: string;
  dashArray?: string | null;
  weight?: number;
  /** DATA LINEAGE: worksheet/field sumber radius. */
  source?: string;
}

export interface IamsarMapSru {
  /** Identitas SRU (call sign / nama aset). */
  name: string;
  /** Designation sub-area (A-1/A-2/…) bila ada. */
  subAreaId?: string;
  /** Kode pola (PS/CS/…) bila ada. */
  code?: string;
  /** Commencement Search Point — geometri rencana. */
  csp: LatLng | null;
  /** Titik keluar pola — geometri rencana. */
  exit: LatLng | null;
}

/** Label sudut kotak search area: A–D searah jarum jam mulai barat laut. */
export function labelSearchAreaCorners(corners: LatLng[]): Array<{ label: string; pos: LatLng }> {
  if (corners.length === 0) return [];
  const center = corners.reduce(
    (acc, p, _i, arr) => ({ lat: acc.lat + p.lat / arr.length, lng: acc.lng + p.lng / arr.length }),
    { lat: 0, lng: 0 },
  );
  const pts = corners.map((pos) => ({
    pos,
    // 0° = utara, berputar searah jarum jam (timur 90°) — arah mata angin.
    angle: (Math.atan2(pos.lng - center.lng, pos.lat - center.lat) * 180 / Math.PI + 360) % 360,
  })).sort((a, b) => a.angle - b.angle);
  // Mulai dari yang paling dekat barat laut (315°): A = NW, B = NE, C = SE, D = SW.
  const nwIdx = pts.reduce((best, p, i) => (Math.abs(p.angle - 315) < Math.abs(pts[best].angle - 315) ? i : best), 0);
  const ordered = [...pts.slice(nwIdx), ...pts.slice(0, nwIdx)];
  return ordered.map((p, i) => ({ label: String.fromCharCode(65 + i), pos: p.pos }));
}

/**
 * Data kotak koordinat peta (layar penuh + cetak) dari overlay peta IAMSAR:
 * LKP, Datum L/R, sudut A–D search area, CSP & Exit tiap SRU. Struktur =
 * ScanPrintBoxData (satu sumber dengan cetakan peta hasil scan).
 */
export function buildIamsarCoordBoxData(overlay: IamsarMapOverlay): ScanPrintBoxData {
  const sruName = (sru: IamsarMapSru) => (sru.subAreaId ? `${sru.name} (${sru.subAreaId})` : sru.name);
  return {
    lkp: overlay.lkp,
    datumLeft: overlay.datumLeft,
    datumRight: overlay.datumRight,
    corners: labelSearchAreaCorners(overlay.searchArea?.corners ?? []),
    sruCsp: overlay.srus.filter((sru) => sru.csp !== null).map((sru) => ({ sru: sruName(sru), pos: sru.csp })),
    sruExit: overlay.srus.filter((sru) => sru.exit !== null).map((sru) => ({ sru: sruName(sru), pos: sru.exit })),
  };
}

export interface IamsarMapOverlay {
  /** Pusat tampilan yang disarankan (LKP/datum). */
  center: LatLng | null;
  lkp: LatLng | null;
  datumLeft: LatLng | null;
  datumRight: LatLng | null;
  /** Area pencarian hasil EA L-7/L-8 + orientasi operator. */
  searchArea: {
    center: LatLng;
    lengthNm: number;
    widthNm: number;
    orientationDegT: number;
    corners: LatLng[];
  } | null;
  markers: IamsarMapMarker[];
  lines: IamsarMapLine[];
  polygons: IamsarMapPolygon[];
  circles: IamsarMapCircle[];
  /** CSP & Exit point per SRU (pola tunggal + multi-unit) — dipakai kotak
   *  koordinat layar penuh & cetak peta (permintaan operator). */
  srus: IamsarMapSru[];
  /** Vektor ADW untuk UPS (B.8/B.9/B.11/B.12). */
  aero: IamsarAeroPlot;
  /** Pesan data yang belum lengkap (bukan error). */
  warnings: string[];
  /** Catatan informasi/provenance (BUKAN kekurangan data) — otomatisasi &
   *  acuan keputusan yang sudah sah; dirender panel terpisah agar panel
   *  "Data media belum lengkap" hanya berisi kekurangan data nyata. */
  notes: string[];
  /** Catatan keputusan bentuk area leeway (Fig L-2/L-3) bila relevan. */
  areaNote: string | null;
  /** Pemilihan bentuk area leeway (null bila belum dipilih/dikonfirmasi). */
  areaShape: 'rectangle' | 'squares' | null;
}

const COLOR_LKP = '#0ea5e9';
const COLOR_DATUM_L = '#dc2626';
const COLOR_DATUM_R = '#ea580c';
const COLOR_AREA = '#16a34a';
const COLOR_ADW = '#2563eb';
const COLOR_ERROR = '#f59e0b';

// Palet rantai drift — disamakan dengan halaman AusSAR (SC/WC/LWL/LWR).
const COLOR_TWC = '#2563eb';
const COLOR_LWL = '#f97316';
const COLOR_LWR = '#ea580c';
const COLOR_DD = '#64748b';
const COLOR_DL = '#111827';
const COLOR_SUBAREA = '#0d9488';
const COLOR_CONSTRUCTION = '#94a3b8';

// Label lineage vektor rantai drift — worksheet & field sumber (prompt §3.1).
const SRC_TWC = 'TWC worksheet A.2/B.5 — Datum D.1-D.2 (F = TWC + Leeway)';
const SRC_LW = (side: string) => `Leeway worksheet 6.${side} — Datum E.1-E.3`;
const SRC_DD = 'Datum worksheet G.1-G.3 (DD)';
const SRC_E = 'Total probable error D.2 — Datum H.2 (E)';
const SRC_DRIFT = 'Datum worksheet F.3 = F.2 × B.2 (drift interval)';
const SRC_DATUM = 'Datum worksheet G.1/G.2 (chart/UPS/calculator)';
const SRC_LKP = 'Datum worksheet A.1-A.3 (LKP/EIP/Previous Datum)';
const SRC_ADW = (field: string) => `Aeronautical drift worksheet ${field}`;

/** Pembulatan jarak label gaya AusSAR: 25.0 → "25", 12.34 → "12.3". */
const fmtMapNm = (v: number): string => {
  const rounded = Math.round(v * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
};

/** Format label vektor AusSAR: "NAMA - ddd°/d.d nm". */
const fmtVecLabel = (name: string, dirDegT: number, distNm: number): string =>
  `${name} - ${Math.round(((dirDegT % 360) + 360) % 360)}°/${fmtMapNm(distNm)} nm`;

/* RUTE TRANSIT (permintaan operator: garis putus-putus Transit Go & Transit
 * Back langsung tergambar) — Tr Go = Departure → CSP, Tr Back = Exit →
 * Return. Logika garis = fungsi murni decisionAutoFill (satu sumber dengan
 * test); warna membedakan Go/Back. */
import {
  buildIamsarTransitLine,
  IAMSAR_TRANSIT_COLOR_BACK,
  IAMSAR_TRANSIT_COLOR_GO,
} from '@/methods/iamsar/decisionAutoFill';
import type { ScanPrintBoxData } from '@/lib/sar/scanPrint';

function pushTransitLine(
  lines: IamsarMapLine[],
  markers: IamsarMapMarker[],
  kind: 'Tr Go' | 'Tr Back',
  name: string,
  from: LatLng,
  to: LatLng,
  speedKts: number,
): void {
  const line = buildIamsarTransitLine(kind, name, from, to, speedKts);
  if (!line) return;
  const color = kind === 'Tr Go' ? IAMSAR_TRANSIT_COLOR_GO : IAMSAR_TRANSIT_COLOR_BACK;
  lines.push({
    from: line.from,
    to: line.to,
    color,
    dashed: true,
    weight: 1.5,
    arrow: true,
    label: line.label,
    source: line.source,
  });
  markers.push({
    position: line.endpointMarker.position,
    label: line.endpointMarker.label,
    color,
    showLabel: true,
    source: line.source,
  });
}

/* ============================================================================
 * LINK ANTAR-WORKSHEET PADA PERINGATAN (permintaan operator): keterangan
 * "data harus di isi" tidak boleh hanya teks — sertakan tab worksheet tujuan
 * yang harus diisi/ditetapkan. IamsarTabLink (event sar:iamsar-goto-tab)
 * membawa operator ke tab tersebut. Dipakai kontainer media + panel rantai.
 * ==========================================================================*/
export interface IamsarWarningLink {
  tab: string;
  label: string;
  /** Form dalam rantai worksheet tujuan — switcher form rantai ikut dipindah. */
  formId?: string;
  /** Anchor panel accordion tujuan (mis. 'panel-decisions') — dibuka + di-scroll. */
  panel?: string;
  /** Kunci store/form yang harus diisi (informasi target). */
  storeKey?: string;
}

/**
 * Petakan teks peringatan → tab worksheet tujuan (null bila tidak relevan).
 * TEKS PERINGATAN TIDAK BOLEH DIUBAH (terkunci test iamsarPlotPrompt) —
 * matcher menyasar frasa pada teks yang sudah ada; setiap peringatan yang
 * benar-benar di-emit buildIamsarMapOverlay/buildIamsarAreaShapes/
 * splitIamsarSubAreas punya entri (fail-closed → selalu ada jalan mengisi).
 */
export function iamsarWarningLink(text: string): IamsarWarningLink | null {
  const t = text.toLowerCase();
  if (t.includes('lkp belum terisi')) {
    return {
      tab: 'ws1',
      label: 'Isi LKP pada Worksheet Datum (A.3) atau ADW (A.2)',
      formId: 'iamsar-k13-datum',
    };
  }
  if (t.includes('datum belum terhitung')) {
    return {
      tab: 'ws1',
      label: 'Lengkapi posisi (A.3), interval (B.2), TWC & LW pada Worksheet Datum WS 1',
      formId: 'iamsar-k13-datum',
      panel: 'panel-calc',
    };
  }
  if (t.includes('e belum tersedia') || t.includes('total probable error')) {
    return {
      tab: 'ws1',
      label: 'Isi Total probable error (D.2) di rantai WS 1',
      formId: 'iamsar-total-e',
    };
  }
  if (t.includes('w corrected')) {
    return {
      tab: 'zta',
      label: 'Isi W corrected pada Worksheet Zta (L-1 baris 12)',
      formId: 'iamsar-zta',
    };
  }
  if (t.includes('datumkind belum dipilih') || t.includes('pilih bentuk') || t.includes('pilihan bentuk belum dikonfirmasi') || t.includes('sub-area ditahan')) {
    return {
      tab: 'ea',
      label: 'Tetapkan di worksheet Effort Allocation (Keputusan)',
      formId: 'iamsar-ea',
      panel: 'panel-decisions',
    };
  }
  if (t.includes('dd belum terhitung') || t.includes('koordinat datum kiri/kanan belum lengkap')) {
    return {
      tab: 'ws1',
      label: 'Hitung Datum (G.1–G.3) pada Worksheet Datum WS 1',
      formId: 'iamsar-k13-datum',
      panel: 'panel-calc',
    };
  }
  if (t.includes('koordinat datum belum ada')) {
    return {
      tab: 'ws1',
      label: 'Hitung Datum pada Worksheet Datum WS 1 (tanpa koordinat rekaan)',
      formId: 'iamsar-k13-datum',
      panel: 'panel-calc',
    };
  }
  if (t.includes('belum terisi — lingkaran konstruksi')) {
    return {
      tab: 'ea',
      label: 'Isi R (baris 13) pada worksheet Effort Allocation',
      formId: 'iamsar-ea',
      panel: 'panel-decisions',
    };
  }
  if (t.includes('orientasi area')) {
    return {
      tab: 'ea',
      label: 'Isi orientasi (°T) pada Keputusan rantai worksheet EA',
      formId: 'iamsar-ea',
      panel: 'panel-decisions',
      storeKey: 'ea.orientation',
    };
  }
  if (t.includes('extension satu ujung')) {
    return {
      tab: 'ea',
      label: 'Tentukan ujung extension (ea.extEnd: a/b) pada Keputusan rantai EA',
      formId: 'iamsar-ea',
      panel: 'panel-decisions',
      storeKey: 'ea.extEnd',
    };
  }
  if (t.includes('endpoint base line')) {
    return {
      tab: 'ea',
      label: 'Isi endpoint base line (ea.left/right Lat-Lng) pada Keputusan rantai EA',
      formId: 'iamsar-ea',
      panel: 'panel-decisions',
    };
  }
  if (t.includes('s nearest assignable')) {
    return {
      tab: 'ea',
      label: 'Sahkan S nearest assignable (EA baris 10) pada panel Sub-area',
      formId: 'iamsar-ea',
      panel: 'panel-decisions',
    };
  }
  if (t.includes('sisa lebar')) {
    return {
      tab: 'ea',
      label: 'Atur lebar area / S / kapasitas fasilitas pada worksheet EA',
      formId: 'iamsar-ea',
      panel: 'panel-decisions',
    };
  }
  if (t.includes('fasilitas pencarian')) {
    return {
      tab: 'ea',
      label: 'Isi fasilitas (V/T/S) pada worksheet EA — Sub-area',
      formId: 'iamsar-ea',
      panel: 'panel-decisions',
    };
  }
  if (t.includes('dimensi adjusted area')) {
    return {
      tab: 'ea',
      label: 'Lengkapi panjang/lebar pada worksheet EA (baris 14)',
      formId: 'iamsar-ea',
      panel: 'panel-decisions',
    };
  }
  if (t.includes('map.domain')) {
    return {
      tab: 'ea',
      label: 'Putuskan domain peta (map.domain) pada Keputusan rantai EA',
      formId: 'iamsar-ea',
      panel: 'panel-decisions',
      storeKey: 'map.domain',
    };
  }
  return null;
}

function readCoord(store: IamsarFormStore, keys: Array<readonly [string, string]>): LatLng | null {
  for (const [latKey, lngKey] of keys) {
    const lat = parseDegText(store.values[latKey] ?? '');
    const lng = parseDegText(store.values[lngKey] ?? '');
    if (lat !== null && lng !== null) return { lat, lng };
  }
  return null;
}

/**
 * Bangun overlay dari store + hasil engine. Fungsi murni — dipakai layar
 * (media plot) dan potensi ekspor; tidak menulis state.
 */
export function buildIamsarMapOverlay(
  store: IamsarFormStore,
  results: IamsarEngineResults,
): IamsarMapOverlay {
  const warnings: string[] = [];
  const notes: string[] = [];
  const lkp =
    readCoord(store, [
      ['lat', 'lng'],
      ['adw.A.2-lat', 'adw.A.2-lng'],
    ]) ??
    (results.datum?.datumLeft ?? null);

  const datumLeft = results.datum?.datumLeft ?? null;
  const datumRight = results.datum?.datumRight ?? null;

  const markers: IamsarMapMarker[] = [];
  const lines: IamsarMapLine[] = [];
  const polygons: IamsarMapPolygon[] = [];
  const circles: IamsarMapCircle[] = [];
  const srus: IamsarMapSru[] = [];

  if (lkp) {
    markers.push({
      position: lkp,
      label: 'LKP',
      showLabel: true,
      color: COLOR_LKP,
      isStart: true,
      source: SRC_LKP,
    });
  } else {
    warnings.push('LKP belum terisi (form Datum A.3 / ADW A.2) — base position tidak dapat digambar.');
  }

  if (datumLeft) {
    markers.push({
      position: datumLeft,
      label: 'Datum L',
      showLabel: true,
      color: COLOR_DATUM_L,
      isDatum: true,
      cross: true,
      source: SRC_DATUM,
    });
  }
  if (datumRight) {
    markers.push({
      position: datumRight,
      label: 'Datum R',
      showLabel: true,
      color: COLOR_DATUM_R,
      isDatum: true,
      cross: true,
      source: SRC_DATUM,
    });
  }

  // ---- Rantai drift gaya AusSAR: LKP → P1 (TWC) → datum L/R (LW) ----
  // Datum engine menyediakan vektor efektif TWC & LW + interval jam; P1 =
  // ujung vektor TWC (persis pola SC → WC → leeway halaman AusSAR, disesuaikan
  // ke rantai IAMSAR TWC ⊕ LW). Tanpa datumInput lengkap → fallback garis
  // drift polos dari LKP ke tiap datum.
  const di = results.datumInput;
  const chainOrigin = di?.startPos ?? lkp;
  if (chainOrigin && datumLeft && datumRight && di && results.datum) {
    const hours = Math.max(0, results.datum.driftIntervalHours);
    const p1 = upsDirect(
      chainOrigin,
      di.twc.dirDegT,
      Math.max(0, di.twc.speedKts) * hours,
    );
    lines.push({
      from: chainOrigin,
      to: p1,
      color: COLOR_TWC,
      weight: 3,
      arrow: true,
      label: fmtVecLabel('TWC', di.twc.dirDegT, di.twc.speedKts * hours),
      source: `${SRC_TWC} · jarak = F.2 × drift interval B.2`,
    });
    lines.push({
      from: p1,
      to: datumLeft,
      color: COLOR_LWL,
      weight: 3,
      arrow: true,
      label: fmtVecLabel('LWL', di.lw.left.dirDegT, di.lw.left.speedKts * hours),
      source: `${SRC_LW('a')} · jarak = F.2 × drift interval B.2`,
    });
    lines.push({
      from: p1,
      to: datumRight,
      color: COLOR_LWR,
      weight: 3,
      arrow: true,
      label: fmtVecLabel('LWR', di.lw.right.dirDegT, di.lw.right.speedKts * hours),
      source: `${SRC_LW('b')} · jarak = F.2 × drift interval B.2`,
    });
    lines.push({
      from: datumLeft,
      to: datumRight,
      color: COLOR_DD,
      dashed: true,
      weight: 2,
      label: `DD - ${fmtMapNm(results.datum.ddNm)} nm`,
      source: SRC_DD,
    });
    lines.push({
      from: chainOrigin,
      to: datumLeft,
      color: COLOR_DL,
      dashed: true,
      label: fmtVecLabel('d(L)', bearingDeg(chainOrigin, datumLeft), distanceNm(chainOrigin, datumLeft)),
      source: SRC_DRIFT,
    });
    lines.push({
      from: chainOrigin,
      to: datumRight,
      color: COLOR_DD,
      dashed: true,
      label: fmtVecLabel('d(R)', bearingDeg(chainOrigin, datumRight), distanceNm(chainOrigin, datumRight)),
      source: SRC_DRIFT,
    });
  } else if (lkp && (datumLeft || datumRight)) {
    // Fallback parsial — datum terhitung tanpa input efektif (jalur override).
    if (lkp && datumLeft) {
      lines.push({ from: lkp, to: datumLeft, color: COLOR_DATUM_L, dashed: true, weight: 1.5 });
    }
    if (lkp && datumRight) {
      lines.push({ from: lkp, to: datumRight, color: COLOR_DATUM_R, dashed: true, weight: 1.5 });
    }
  }

  // Lingkaran error E bila belum ada area pencarian (probable error, bukan SA).
  if (results.datum && results.datum.e.E > 0 && !(results.ea?.lengthNm && results.ea?.widthNm)) {
    const center = datumLeft ?? datumRight ?? lkp;
    if (center) {
      circles.push({
        center,
        radiusNm: results.datum.e.E,
        color: COLOR_ERROR,
        fillColor: COLOR_ERROR,
        fillOpacity: 0.08,
        label: `E - ${fmtMapNm(results.datum.e.E)} nm`,
        dashArray: '4 4',
        source: SRC_E,
      });
    }
  } else if (!results.datum) {
    // Datum tidak terhitung — jelaskan rantai yang kurang agar peta kosong
    // selalu ada sebab (permintaan operator: hasil penghitungan tergambar
    // sesuai panduan; MAP-01..MAP-03).
    warnings.push(
      'Datum belum terhitung — peta hanya menampilkan hasil yang sah. Lengkapi Datum worksheet (K-13): posisi A.3, drift interval B.2, arus TWC (K-22/WC K-26), leeway LW (K-28); input Total probable error (K-31) yang kosong memakai default panduan Tabel N-1/N-2/N-3 (GPS 0.1 NM, DR 15%, jarak DR 0).',
    );
    warnings.push('E belum tersedia — lengkapi Total probable error of position worksheet (D.2) → Datum H.2.');
  }

  // Area pencarian — GEOMETRI PER JENIS DATUM (prompt §5) via
  // buildIamsarAreaShapes: lingkaran konstruksi R, persegi/rectangle/squares,
  // line datum tanpa/satu/dua extension, leeway dengan pilihan bentuk yang
  // WAJIB dikonfirmasi (warning Fig L-2/L-3), tanpa bentuk diam-diam.
  let searchArea: IamsarMapOverlay['searchArea'] = null;
  const orientationRaw = store.values['ea.orientation'] ?? '';
  const orientation = parseFloat(orientationRaw);
  const kindRaw = (store.values['ea.datumKind'] ?? '') as IamsarAreaDatumKind;
  const areaShapes = buildIamsarAreaShapes({
    datumKind: kindRaw === 'point' || kindRaw === 'leeway' || kindRaw === 'line' ? kindRaw : '',
    datumLeft,
    datumRight,
    ddNm: results.datum?.ddNm ?? null,
    eNm: results.datum ? results.datum.e.E : null,
    rNm: results.ea?.rNm ?? null,
    lengthNm: results.ea?.lengthNm ?? null,
    widthNm: results.ea?.widthNm ?? null,
    orientationDegT: Number.isFinite(orientation) ? orientation : null,
    extension: (store.values['ea.ext'] ?? '') as IamsarAreaExtension,
    extEnd: (store.values['ea.extEnd'] ?? '') as IamsarAreaExtEnd,
    shapeChoice: (store.values['ea.areaShape'] ?? '') as IamsarAreaShapeChoice,
    shapeConfirmed: (store.values['ea.areaShapeConfirmed'] ?? '') === 'ya',
  });
  for (const p of areaShapes.polygons) {
    polygons.push({
      points: p.points,
      color: COLOR_AREA,
      fillColor: COLOR_AREA,
      fillOpacity: 0.12,
      label: p.label,
      designation: p.designation,
      source: `Effort Allocation worksheet L-7/L-8 (R baris 13, length/width baris 14) + orientasi keputusan operator (ea.orientation)${areaShapes.sr !== null ? ` · SR = DD/E = ${areaShapes.sr.toFixed(2)}` : ''}`,
    });
    // Pojok search area ber-marker huruf — pola corner marker AusSAR.
    p.points.forEach((pos, i) => {
      markers.push({
        position: pos,
        label: `${String.fromCharCode(65 + i)} · ${p.designation}`,
        color: '#0f172a',
        showLabel: true,
        source: 'Search Action Plan corner-point method (L-23) — geometri final',
      });
    });
    if (areaShapes.shape === 'rectangle' && searchArea === null) {
      const c = p.points;
      const lenFallback =
        results.ea?.lengthNm ??
        (areaShapes.ddNm !== null && results.ea?.rNm != null ? areaShapes.ddNm + 2 * results.ea.rNm : 0);
      searchArea = {
        center: {
          lat: (c[0].lat + c[2].lat) / 2,
          lng: (c[0].lng + c[2].lng) / 2,
        },
        lengthNm: lenFallback > 0 ? lenFallback : results.ea?.lengthNm ?? 0,
        widthNm: results.ea?.widthNm ?? 2 * (results.ea?.rNm ?? 0),
        orientationDegT: orientation,
        corners: p.points,
      };
    }
  }
  for (const c of areaShapes.circles) {
    // Lingkaran konstruksi R — bukan batas akhir area (prompt §5.2/§5.4).
    circles.push({
      center: c.center,
      radiusNm: c.radiusNm,
      color: COLOR_CONSTRUCTION,
      fillOpacity: 0,
      label: c.label,
      dashArray: '6 5',
      weight: 1.5,
      source: 'Effort Allocation worksheet L-7 baris 13 (R) — lingkaran konstruksi pembentuk kotak',
    });
  }
  // Catatan Fig L-2/L-3 hanya KURANGAN DATA bila bentuk belum dipilih/dikonfirmasi;
  // setelah keputusan sah & geometri final tergambar, catatan ini jadi
  // PROVENANCE (bukan "belum lengkap") — pindah ke notes.
  if (areaShapes.note) {
    if (areaShapes.shape === null) warnings.push(areaShapes.note);
    else notes.push(areaShapes.note);
  }
  if (areaShapes.shape === null) {
    warnings.push(...areaShapes.warnings);
  } else {
    // postDrawNotes (SR = DD/E, override beralasan) — informasi acuan.
    notes.push(...areaShapes.warnings);
  }

  // Sub-area per fasilitas (prompt §6.1) — hanya pada geometri area FINAL
  // (shape sudah sah) + S nearest assignable yang disahkan per fasilitas.
  const saEnabled = (store.values['sa.enabled'] ?? '') === 'ya';
  // Split diangkat keluar scope agar polygon kanonik strip dapat dipakai
  // validasi multi-unit (menghapus sliver re-derivasi dari plan).
  let subAreaSplit: ReturnType<typeof splitIamsarSubAreas> | null = null;
  if (saEnabled && areaShapes.shape !== null && searchArea !== null && Number.isFinite(orientation)) {
    const facilities: IamsarSubAreaFacility[] = [];
    for (let i = 1; i <= 4; i += 1) {
      const name = (store.values[`sa.fac.${i}.name`] ?? '').trim();
      const v = parseFloat(store.values[`sa.fac.${i}.v`] ?? '');
      const t = parseFloat(store.values[`sa.fac.${i}.t`] ?? '');
      const s = parseFloat(store.values[`sa.fac.${i}.s`] ?? '');
      if (!name && !Number.isFinite(v)) continue;
      facilities.push({
        name: name || `SRU ${i}`,
        vKts: Number.isFinite(v) ? v : 0,
        tHours: Number.isFinite(t) ? t : 0,
        sNm: Number.isFinite(s) && s > 0 ? s : null,
        soNm: results.ea?.soByColumn?.[i - 1] ?? null,
      });
    }
    const split = splitIamsarSubAreas({
      center: searchArea.center,
      lengthNm: searchArea.lengthNm,
      widthNm: searchArea.widthNm,
      orientationDegT: orientation,
      facilities,
      // Rail batas = ring pojok overall YANG DIGAMBAR (bukan re-derivasi
      // dari pusat diagonal) — strip tepi identitas bitwise dengan poligon
      // overall yang divalidasi (sliver nol).
      overallCorners: searchArea.corners,
    });
    subAreaSplit = split;
    for (const sa of split.subAreas) {
      polygons.push({
        points: sa.corners,
        color: COLOR_SUBAREA,
        fillColor: COLOR_SUBAREA,
        fillOpacity: 0.1,
        // Label permanen pendek (ukuran/letak identik SeaMap AusSAR);
        // dimensi lengkap & sumber di popup klik.
        label: `${sa.designation} · ${sa.facilityName} (S=${sa.trackSpacingNm} NM)`,
        designation: sa.designation,
        facility: sa.facilityName,
        source: `${sa.facilityName}: ${sa.lengthNm.toFixed(1)} × ${sa.widthNm.toFixed(1)} NM — A = V × T × S (Total available search effort baris 3/6; S = EA baris 10) — lebar kelipatan S (L-13)`,
      });
      if (sa.csp) {
        markers.push({
          position: sa.csp,
          label: `CSP ${sa.designation}`,
          showLabel: true,
          color: COLOR_SUBAREA,
          source: 'CSP ½S di dalam dari dua sisi pembentuk sudut (Vol II 5.5.8-5.5.10, Fig 5-6)',
        });
      }
    }
    warnings.push(...split.warnings);
    notes.push(...split.notes);
  } else if (saEnabled && areaShapes.shape === null) {
    warnings.push('Sub-area ditahan — geometri adjusted area final belum sah (bentuk/konfirmasi/dimensi belum lengkap).');
  }
  if (!results.zta || results.zta.columns.every((c) => c.wNm === null)) {
    warnings.push('W corrected (Total available search effort baris 12) belum ada — So/S tidak dapat dihitung (Effort Allocation baris 9/10).');
  }

  // Vektor ADW untuk UPS.
  const incidentPos = readCoord(store, [['adw.A.2-lat', 'adw.A.2-lng']]);
  const pass1 = results.adwPass1;
  const pass2 = results.adwPass2;
  // Heading B.9 per pass: bridge menulis adw.p1.B.9 / adw.p2.B.9 (kunci
  // generik adw.pass.B.x dikonversi saat masuk store) — baca kunci per pass;
  // 'adw.pass.B.9' kini hanya fallback legacy bila ditulis langsung.
  const headingDegP1 = parseFloat(store.values['adw.p1.B.9'] ?? store.values['adw.pass.B.9'] ?? '');
  const headingDegP2 = parseFloat(store.values['adw.p2.B.9'] ?? '');
  const glideVector = pass1?.dgNm != null && pass1.headingKnown && Number.isFinite(headingDegP1)
    ? { dir: headingDegP1, mag: pass1.dgNm }
    : null;
  const windVector = pass1?.ddNm != null && pass1.ddDirDegT != null
    ? { dir: pass1.ddDirDegT, mag: pass1.ddNm }
    : null;
  const parachuteGlideVector = pass2?.dgNm != null && pass2.headingKnown && Number.isFinite(headingDegP2)
    ? { dir: headingDegP2, mag: pass2.dgNm }
    : null;
  const parachuteWindVector = pass2?.ddNm != null && pass2.ddDirDegT != null
    ? { dir: pass2.ddDirDegT, mag: pass2.ddNm }
    : null;
  const aero: IamsarAeroPlot = {
    incidentPos,
    endGlidePos: pass1?.endPos ?? null,
    landingPos: pass1?.endPos ?? null,
    aircraftGlideVector: glideVector,
    aircraftWindVector: windVector,
    parachuteGlideVector,
    parachuteWindVector,
    parachuteResultVector: pass2?.daNm != null && pass2.daDirDegT != null
      ? { dir: pass2.daDirDegT, mag: pass2.daNm }
      : null,
  };

  // Garis ADW di peta: insiden → akhir glide (splash) — label format AusSAR.
  if (aero.incidentPos && aero.endGlidePos) {
    lines.push({
      from: aero.incidentPos,
      to: aero.endGlidePos,
      color: COLOR_ADW,
      arrow: true,
      weight: 2,
      label: fmtVecLabel(
        'Glide ADW',
        bearingDeg(aero.incidentPos, aero.endGlidePos),
        distanceNm(aero.incidentPos, aero.endGlidePos),
      ),
      source: `${SRC_ADW('B.8/B.9/B.10-B.12')} — glide ⊕ downwind (vektor-sum); heading B.9 bila diketahui`,
    });
    markers.push({
      position: aero.endGlidePos,
      label: 'Splash (B.14)',
      showLabel: true,
      color: COLOR_ADW,
    });
  }

  const center = searchArea?.center ?? lkp ?? datumLeft ?? datumRight ?? null;

  // Multi-unit overlay — use the same per-SRU pattern engine as allocation
  // worksheets. The displayed track lines are planned ideal geometry, not
  // actual flown/surfaced tracks.
  if (typeof window !== 'undefined') {
    const groupRaw = (() => { try { return JSON.parse(window.localStorage.getItem(IAMSAR_OPERATION_GROUP_KEY) ?? 'null'); } catch { return null; } })();
    const group = sanitizeIamsarOperationGroup(groupRaw);
    const air = readIamsarAssetAllocPersist('udara');
    const sea = readIamsarAssetAllocPersist('laut');
    const units = [air, sea].flatMap((saved) => saved.assets.map((asset) => ({ asset, plan: saved.plansByAsset?.[asset.id] })));
    // RUTE TRANSIT POLA TUNGGAL — SRU terpilih pada worksheet Search Pattern
    // (assetRef "domain:assetId"); CSP/Exit dari engine pola yang SAMA.
    // Tanpa pola tergambar / tanpa SRU → tanpa garis (fail-closed).
    if (group.mode !== 'multi') {
      const patternPoints = computedIamsarPatternPoints();
      const assetRef = readPersistedIamsarPatternPanel().inputs.assetRef ?? '';
      const refParts = assetRef.split(':');
      if (patternPoints && refParts.length === 2) {
        const [refDomain, refId] = refParts;
        const persist = refDomain === 'udara' ? air : sea;
        const unit = persist.assets.find((a) => a.id === refId);
        if (unit && unit.homeBasePos) {
          const unitName = unit.name || unit.id;
          const goSpeedKts = unit.transitSpeedKts;
          srus.push({ name: unitName, csp: patternPoints.csp, exit: patternPoints.exit });
          pushTransitLine(lines, markers, 'Tr Go', unitName, unit.homeBasePos, patternPoints.csp, goSpeedKts);
          pushTransitLine(lines, markers, 'Tr Back', unitName, patternPoints.exit, unit.homeBasePos, goSpeedKts);
        }
      }
    }
    if (group.mode === 'multi') {
      const colors = ['#7c3aed', '#ea580c', '#0891b2', '#16a34a', '#db2777', '#4f46e5', '#ca8a04'];
      // Polygon sub-area kanonik dari pembagian sub-area worksheet: cocokkan
      // designation plan (A-1/A-2/… — diisi decisionAutoFill dari split)
      // dengan strip. Rectangle pola DISELARASKAN ke polygon kanonik ini
      // (alignPlanToSubAreaPolygon) sehingga geometri yang digambar, CSP/Exit,
      // polygon "planned sub-area", dan validasi pattern-fit memakai rectangle
      // yang SAMA — leg tidak mungkin keluar assigned area by construction.
      const canonicalByDesignation = new Map((subAreaSplit?.subAreas ?? []).map((sa) => [sa.designation, sa.corners]));
      units.forEach(({ asset, plan }, index) => {
        if (!plan || !plan.code) return;
        const alignedPlan = alignPlanToSubAreaPolygon(plan, canonicalByDesignation.get(plan.subAreaId ?? '') ?? null);
        const color = colors[index % colors.length];
        let eaValue = NaN;
        if (plan.eaColumn > 0) {
          try {
            const form = JSON.parse(window.localStorage.getItem('sar.iamsar.forms.v2') ?? 'null') as { values?: Record<string, string> } | null;
            eaValue = Number.parseFloat(form?.values?.[`ea.c${plan.eaColumn}.s`] ?? '');
          } catch { eaValue = NaN; }
        }
        // Pattern plan may carry a preliminary S; final S is resolved from the
        // live form store by worksheet consumers. Map falls back only to the
        // explicit preliminary value when a final column snapshot is absent.
        const eff = resolveEffectiveTrackSpacing(alignedPlan, Number.isFinite(eaValue) && eaValue > 0 ? eaValue : null);
        const geometry = computeAssetPatternGeometry(alignedPlan, eff.sNm);
        const points = effectivePlanPoints(alignedPlan, geometry, eff.sNm);
        const label = `${plan.callSign || asset.name || asset.id} · ${plan.subAreaId} · ${plan.code}`;
        if (points.csp) markers.push({ position: points.csp, label: `${label} · CSP`, showLabel: true, color, isStart: true, source: 'Alokasi Aset SRU · geometry engine IAMSAR' });
        if (points.exit) markers.push({ position: points.exit, label: `${label} · Exit`, showLabel: true, color, source: 'Alokasi Aset SRU · waypoint akhir / override planner' });
        srus.push({ name: plan.callSign || asset.name || asset.id, subAreaId: plan.subAreaId, code: plan.code, csp: points.csp, exit: points.exit });
        // Label kaki pola ringkas "sub-area · leg N" (identitas SRU sudah pada
        // marker CSP/Exit & label sub-area) — label panjang per kaki membuat
        // lencana bertumpuk menutup arah vektor/bentuk pola (permintaan
        // operator: label rapih namun pola tetap terlihat).
        geometry.result?.segments.forEach((segment) => lines.push({ from: segment.from, to: segment.to, color, weight: 2, label: `${plan.subAreaId} · leg ${segment.legIndex}`, source: `Search Pattern ${plan.code} · S ${eff.sNm ?? '—'} NM` }));
        // RUTE TRANSIT per SRU (garis putus-putus) — Tr Go = Departure → CSP,
        // Tr Back = Exit → Return; fallback titik/kecepatan = pangkalan &
        // V jelajah lembar Alokasi Aset (tanpa nilai → tanpa garis).
        const departurePos = plan.departurePos ?? asset.homeBasePos ?? null;
        const returnPos = plan.returnPos ?? asset.homeBasePos ?? null;
        const goSpeedKts = plan.transitSpeedGoKts > 0 ? plan.transitSpeedGoKts : asset.transitSpeedKts;
        const backSpeedKts = plan.transitSpeedBackKts > 0 ? plan.transitSpeedBackKts : asset.transitSpeedKts;
        const unitName = plan.callSign || asset.name || asset.id;
        if (departurePos && points.csp) {
          pushTransitLine(lines, markers, 'Tr Go', unitName, departurePos, points.csp, goSpeedKts);
        }
        if (returnPos && points.exit) {
          pushTransitLine(lines, markers, 'Tr Back', unitName, returnPos, points.exit, backSpeedKts);
        }
        if (alignedPlan.center && ['PS','CS','CSC'].includes(alignedPlan.code) && alignedPlan.lengthNm > 0 && alignedPlan.widthNm > 0) {
          const hL = alignedPlan.lengthNm / 2; const hW = alignedPlan.widthNm / 2; const b = alignedPlan.orientationDeg;
          const corners = [
            upsDirect(upsDirect(alignedPlan.center, b, hL), b + 90, hW),
            upsDirect(upsDirect(alignedPlan.center, b + 90, hW), b + 180, hL),
            upsDirect(upsDirect(alignedPlan.center, b + 180, hL), b + 270, hW),
            upsDirect(upsDirect(alignedPlan.center, b + 270, hW), b, hL),
          ];
          polygons.push({ points: corners, color, fillColor: color, fillOpacity: 0.06, label: `${plan.subAreaId} · planned sub-area`, designation: plan.subAreaId, facility: asset.name, source: canonicalByDesignation.get(plan.subAreaId ?? '') ? 'Search Pattern worksheet · diselaraskan ke sub-area kanonik (split worksheet)' : 'Search Pattern worksheet · dimensi/orientasi planner' });
        }
      });
      if (group.method === 'csc') {
        const aircraft = units.find(({ asset, plan }) => (asset.type === 'fixed-wing-aircraft' || asset.type === 'helicopter') && plan?.code === 'CS' && plan.center && plan.lengthNm > 0);
        const vessel = units.find(({ asset }) => !['fixed-wing-aircraft','helicopter'].includes(asset.type));
        if (aircraft?.plan?.center && vessel) {
          const aircraftAligned = alignPlanToSubAreaPolygon(aircraft.plan, canonicalByDesignation.get(aircraft.plan.subAreaId ?? '') ?? null);
          const start = aircraftAligned.center ? (group.cscVesselTrackStart ?? upsDirect(aircraftAligned.center, aircraftAligned.orientationDeg + 180, aircraftAligned.lengthNm / 2)) : null;
          const end = aircraftAligned.center ? (group.cscVesselTrackEnd ?? upsDirect(aircraftAligned.center, aircraftAligned.orientationDeg, aircraftAligned.lengthNm / 2)) : null;
          if (start && end) {
            const color = '#0369a1';
            lines.push({ from: start, to: end, color, weight: 3, arrow: true, label: `${vessel.asset.name || vessel.asset.id} · CSC surface track (planner review)`, source: 'Derivasi geometri dari major axis area CS; arah creep dan koordinasi akhir harus diverifikasi planner' });
            markers.push({ position: start, label: `${vessel.plan?.callSign || vessel.asset.name || vessel.asset.id} · CSC track start`, color, showLabel: true, source: 'CSC · track pendamping derivasi geometri' });
            markers.push({ position: end, label: `${vessel.plan?.callSign || vessel.asset.name || vessel.asset.id} · CSC track end`, color, showLabel: true, source: 'CSC · track pendamping derivasi geometri' });
          } else {
            warnings.push('Multi-unit CSC: lengkapi aircraft CS dengan pusat, panjang, dan orientation serta satu vessel agar track major-axis dapat diproyeksikan.');
          }
        }
      }
      group.zones.forEach((zone) => {
        const color = zone.type === 'no-fly' ? '#dc2626' : '#d97706';
        polygons.push({ points: zone.polygon, color, fillColor: color, fillOpacity: zone.type === 'no-fly' ? 0.2 : 0.14, label: `${zone.type === 'no-fly' ? 'NO FLY / RESTRICTED' : 'COORDINATION ZONE'} · ${zone.id}`, designation: zone.id, source: zone.type === 'no-fly' ? `Restricted/unsearched · ${zone.reason || 'alasan belum diisi'} · disposition ${zone.disposition || 'belum ditentukan'} · ${zone.activeFrom || 'awal?'}–${zone.activeUntil || 'akhir?'}` : `Border zone · lebar planner ${zone.widthNm ?? '—'} NM · entry ${zone.entryConditions || 'belum ditentukan'} · comms ${zone.communicationProcedure || 'belum ditentukan'}` });
        const centerPoint = { lat: zone.polygon.reduce((sum,p)=>sum+p.lat,0)/zone.polygon.length, lng: zone.polygon.reduce((sum,p)=>sum+p.lng,0)/zone.polygon.length };
        markers.push({ position: centerPoint, label: zone.id, showLabel: true, color, source: `${zone.type === 'no-fly' ? 'No Fly Zone — tidak dihitung searched' : 'Coordination Zone — tidak dihitung searched'}` });
      });
      // Polygon sub-area kanonik dari pembagian sub-area worksheet: cocokkan
      // designation plan (A-1/A-2/… — diisi decisionAutoFill dari split)
      // dengan strip; validasi memakai koordinat yang SAMA dengan poligon
      // yang digambar (bukan re-derivasi → sliver nol by construction).
      // Validasi memakai plan yang SUDAH diselaraskan ke polygon kanonik —
      // pattern-fit (leg/titik tengah di dalam rectangle assigned) terpenuhi
      // by construction bila designation plan tertaut ke strip kanonik.
      const multiUnits = units.map(({ asset, plan }) => ({ id: asset.id, name: asset.name, type: asset.type, searchSpeedKts: asset.searchSpeedKts, finalSnm: plan?.eaColumn ? (() => { try { const form=JSON.parse(window.localStorage.getItem('sar.iamsar.forms.v2')??'null') as {values?:Record<string,string>}|null;const n=Number.parseFloat(form?.values?.[`ea.c${plan.eaColumn}.s`]??'');return Number.isFinite(n)&&n>0?n:null;}catch{return null;} })() : null, plan: plan ? alignPlanToSubAreaPolygon(plan, canonicalByDesignation.get(plan.subAreaId ?? '') ?? null) : emptyAssetPatternPlan(asset.id), subAreaPolygon: canonicalByDesignation.get(plan?.subAreaId ?? '') ?? null }));
      const issues = validateIamsarMultiUnit(group, multiUnits);
      warnings.push(...issues.map((warning) => `Multi-unit: ${warning}`));
      warnings.push(...validateZoneIntersections(group, multiUnits).map((warning) => `Zona: ${warning}`));
      warnings.push(...validateIamsarSubAreas(multiUnits, searchArea?.corners, group.zones).filter((check) => check.status !== 'PASS').map((check) => `Geometri: ${check.message}`));
      notes.push('Garis pola adalah geometri rencana. Catat actual track dan area yang belum dicari secara terpisah setelah pelaksanaan.');
    }
  }
  return {
    center,
    lkp,
    datumLeft,
    datumRight,
    searchArea,
    markers,
    lines,
    polygons,
    circles,
    srus,
    aero,
    warnings,
    notes,
    areaNote: areaShapes.note,
    areaShape: areaShapes.shape,
  };
}
