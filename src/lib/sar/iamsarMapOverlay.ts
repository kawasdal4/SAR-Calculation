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
import { parseDegText } from './iamsarWs1State';
import { computeIamsarSapCorners } from '@/methods/iamsar/engine/sapL23';
import type { IamsarAeroPlot } from '@/lib/ai/iamsarCasePlan';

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
}

export interface IamsarMapPolygon {
  points: LatLng[];
  color: string;
  fillColor?: string;
  fillOpacity?: number;
  label?: string;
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
  /** Vektor ADW untuk UPS (B.8/B.9/B.11/B.12). */
  aero: IamsarAeroPlot;
  /** Pesan data yang belum lengkap (bukan error). */
  warnings: string[];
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

/** Pembulatan jarak label gaya AusSAR: 25.0 → "25", 12.34 → "12.3". */
const fmtMapNm = (v: number): string => {
  const rounded = Math.round(v * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
};

/** Format label vektor AusSAR: "NAMA - ddd°/d.d nm". */
const fmtVecLabel = (name: string, dirDegT: number, distNm: number): string =>
  `${name} - ${Math.round(((dirDegT % 360) + 360) % 360)}°/${fmtMapNm(distNm)} nm`;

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

  if (lkp) {
    markers.push({
      position: lkp,
      label: 'LKP',
      showLabel: true,
      color: COLOR_LKP,
      isStart: true,
    });
  } else {
    warnings.push('LKP belum terisi (form Datum A.3 / ADW A.2).');
  }

  if (datumLeft) {
    markers.push({
      position: datumLeft,
      label: 'Datum L',
      showLabel: true,
      color: COLOR_DATUM_L,
      isDatum: true,
      cross: true,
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
    });
    lines.push({
      from: p1,
      to: datumLeft,
      color: COLOR_LWL,
      weight: 3,
      arrow: true,
      label: fmtVecLabel('LWL', di.lw.left.dirDegT, di.lw.left.speedKts * hours),
    });
    lines.push({
      from: p1,
      to: datumRight,
      color: COLOR_LWR,
      weight: 3,
      arrow: true,
      label: fmtVecLabel('LWR', di.lw.right.dirDegT, di.lw.right.speedKts * hours),
    });
    lines.push({
      from: datumLeft,
      to: datumRight,
      color: COLOR_DD,
      dashed: true,
      weight: 2,
      label: `DD - ${fmtMapNm(results.datum.ddNm)} nm`,
    });
    lines.push({
      from: chainOrigin,
      to: datumLeft,
      color: COLOR_DL,
      dashed: true,
      label: fmtVecLabel('d(L)', bearingDeg(chainOrigin, datumLeft), distanceNm(chainOrigin, datumLeft)),
    });
    lines.push({
      from: chainOrigin,
      to: datumRight,
      color: COLOR_DD,
      dashed: true,
      label: fmtVecLabel('d(R)', bearingDeg(chainOrigin, datumRight), distanceNm(chainOrigin, datumRight)),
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
      });
    }
  }

  // Area pencarian dari EA L-7/L-8 (panjang/lebar) + orientasi operator.
  let searchArea: IamsarMapOverlay['searchArea'] = null;
  const lengthNm = results.ea?.lengthNm ?? null;
  const widthNm = results.ea?.widthNm ?? null;
  const orientationRaw = store.values['ea.orientation'] ?? '';
  const orientation = parseFloat(orientationRaw);
  const areaCenter =
    datumLeft && datumRight
      ? {
          lat: (datumLeft.lat + datumRight.lat) / 2,
          lng: (datumLeft.lng + datumRight.lng) / 2,
        }
      : datumLeft ?? datumRight ?? lkp;
  if (areaCenter && lengthNm !== null && widthNm !== null && lengthNm > 0 && widthNm > 0 && Number.isFinite(orientation)) {
    const corners = computeIamsarSapCorners({
      designation: 'A-1',
      center: areaCenter,
      lengthNm,
      widthNm,
      orientationDegT: orientation,
    }).corners.map((c) => c.pos);
    searchArea = {
      center: areaCenter,
      lengthNm,
      widthNm,
      orientationDegT: orientation,
      corners,
    };
    polygons.push({
      points: corners,
      color: COLOR_AREA,
      fillColor: COLOR_AREA,
      fillOpacity: 0.12,
      label: `Search Area ${lengthNm.toFixed(1)} × ${widthNm.toFixed(1)} NM`,
    });
    markers.push({ position: areaCenter, label: 'Pusat SA', showLabel: true, color: COLOR_AREA });
    // Pojok search area ber-marker huruf — pola corner marker AusSAR
    // ("A · WS1" dst.), disesuaikan ke search area IAMSAR ("A · SA").
    corners.forEach((pos, i) => {
      markers.push({
        position: pos,
        label: `${String.fromCharCode(65 + i)} · SA`,
        color: '#0f172a',
        showLabel: true,
      });
    });
  } else if (lengthNm !== null && widthNm !== null && !Number.isFinite(orientation)) {
    warnings.push('Orientasi area (ea.orientation) belum diisi — poligon search area tidak digambar.');
  } else if (!datumLeft && !datumRight) {
    warnings.push('Datum belum terhitung — isi rantai ASW/WC/TWC/LW/Datum terlebih dahulu.');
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
    });
    markers.push({
      position: aero.endGlidePos,
      label: 'Splash (B.14)',
      showLabel: true,
      color: COLOR_ADW,
    });
  }

  const center = searchArea?.center ?? lkp ?? datumLeft ?? datumRight ?? null;
  return { center, lkp, datumLeft, datumRight, searchArea, markers, lines, polygons, circles, aero, warnings };
}
