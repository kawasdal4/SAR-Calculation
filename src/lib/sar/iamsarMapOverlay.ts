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
 * Aturan: TIDAK ada koordinat rekaan. Bila datum belum terhitung, overlay
 * menampilkan apa yang ada (LKP) dan `warnings` menjelaskan yang kurang.
 */
import type { IamsarFormStore } from './iamsarFormState';
import type { IamsarEngineResults } from '@/methods/iamsar/forms/types';
import type { LatLng } from '@/lib/sar/geo';
import { parseDegText } from './iamsarWs1State';
import { computeIamsarSapCorners } from '@/methods/iamsar/engine/sapL23';
import type { IamsarAeroPlot } from '@/lib/ai/iamsarCasePlan';

export interface IamsarMapMarker {
  position: LatLng;
  label: string;
  showLabel?: boolean;
  color?: string;
  isDatum?: boolean;
  cross?: boolean;
}

export interface IamsarMapLine {
  from: LatLng;
  to: LatLng;
  color: string;
  label?: string;
  dashed?: boolean;
  weight?: number;
  opacity?: number;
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

const COLOR_LKP = '#0284c7';
const COLOR_DATUM_L = '#dc2626';
const COLOR_DATUM_R = '#ea580c';
const COLOR_AREA = '#16a34a';
const COLOR_ADW = '#2563eb';
const COLOR_ERROR = '#f59e0b';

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

  // Garis drift LKP → datum kiri/kanan + garis DD antar datum.
  if (lkp && datumLeft) {
    lines.push({ from: lkp, to: datumLeft, color: COLOR_DATUM_L, label: 'Drift kiri', dashed: true, weight: 1.5 });
  }
  if (lkp && datumRight) {
    lines.push({ from: lkp, to: datumRight, color: COLOR_DATUM_R, label: 'Drift kanan', dashed: true, weight: 1.5 });
  }
  if (datumLeft && datumRight) {
    lines.push({ from: datumLeft, to: datumRight, color: COLOR_ERROR, label: `DD ${results.datum?.ddNm.toFixed(2) ?? ''} NM`, dashed: true, weight: 1 });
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
        label: `E ${results.datum.e.E.toFixed(2)} NM`,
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
  } else if (lengthNm !== null && widthNm !== null && !Number.isFinite(orientation)) {
    warnings.push('Orientasi area (ea.orientation) belum diisi — poligon search area tidak digambar.');
  } else if (!datumLeft && !datumRight) {
    warnings.push('Datum belum terhitung — isi rantai ASW/WC/TWC/LW/Datum terlebih dahulu.');
  }

  // Vektor ADW untuk UPS.
  const incidentPos = readCoord(store, [['adw.A.2-lat', 'adw.A.2-lng']]);
  const pass1 = results.adwPass1;
  const pass2 = results.adwPass2;
  const headingKnown = Boolean(store.values['adw.pass.B.9']?.trim());
  const glideVector = pass1?.dgNm != null && headingKnown
    ? { dir: parseFloat(store.values['adw.pass.B.9'] ?? '0'), mag: pass1.dgNm }
    : null;
  const windVector = pass1?.ddNm != null && pass1.ddDirDegT != null
    ? { dir: pass1.ddDirDegT, mag: pass1.ddNm }
    : null;
  const parachuteGlideVector = pass2?.dgNm != null && store.values['adw.p2.B.9']?.trim()
    ? { dir: parseFloat(store.values['adw.p2.B.9'] ?? '0'), mag: pass2.dgNm }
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

  // Garis ADW di peta: insiden → akhir glide (splash).
  if (aero.incidentPos && aero.endGlidePos) {
    lines.push({
      from: aero.incidentPos,
      to: aero.endGlidePos,
      color: COLOR_ADW,
      label: 'Glide ADW',
      weight: 2,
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
