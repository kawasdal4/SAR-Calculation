/**
 * MODE "AREA" SCENE (Batch 3) — layer area/point berlabel aturan
 * `Application rule` dari hasil worksheet hulu Appendix L.
 *
 * Sumber nilai (TANPA nilai karangan):
 *  - Datum: kunci store koordinat worksheet (zta/wdd/ea/eg/sap) — ditolak
 *    bila tidak lengkap;
 *  - Area disesuaikan: panjang/lebar hasil engine L-8 baris 14 (rumus
 *    tercetak: 2R | 2R+DD | Lb+ekstensi × 2R) → label provenance
 *    `Application rule`;
 *  - Orientasi (arah legs/creep): TIDAK ada di form asli — keputusan
 *    operator (kunci store `ea.orientation`); scene MENOLAK dibangun
 *    tanpa orientasi (tanpa default diam-diam);
 *  - Corner points: engine sapL23 (geometri WGS-84, sudut 1-4).
 *
 * Scene mengikuti kontrak PlotScene 6G (points/area/label, edisi sama).
 */
import {
  computeIamsarSapCorners,
  type IamsarSapAreaInput,
} from './engine/sapL23';
import { IAMSAR_SCENE_EDITION, type PlotLayer, type PlotScene } from './plotSceneN';
import { IAMSAR_PLOT_MEDIA_LABEL } from './plotMediaDomain';
import type { LatLng } from '@/lib/sar/geo';

/** Label provenance layer area — aturan tercetak L-8, bukan nilai engine. */
export const AREA_APPLICATION_RULE_LABEL =
  'Search Area — Application rule: rumus tercetak L-8 baris 13-14';

export interface IamsarAreaSceneInput {
  /** Datum tunggal atau titik kiri (WGS-84). */
  datumLeft?: LatLng | null;
  /** Titik kanan (leeway divergence / line datum). */
  datumRight?: LatLng | null;
  /**
   * Area disesuaikan — panjang/lebar WAJIB dari hasil engine L-8 (Application
   * rule); orientasi = keputusan operator; tanpa orientasi → scene ditolak.
   */
  area?: {
    lengthNm: number;
    widthNm: number;
    orientationDegT: number;
    center?: LatLng;
  } | null;
  /** designation area (mis. 'A-1') untuk label corner points. */
  designation?: string;
}

/** Pusat efektif: titik tunggal, titik tengah dua datum, atau pusat eksplisit. */
export function iamsarAreaSceneCenter(input: IamsarAreaSceneInput): LatLng {
  if (input.area?.center) return input.area.center;
  if (input.datumLeft && input.datumRight) {
    return { lat: (input.datumLeft.lat + input.datumRight.lat) / 2, lng: (input.datumLeft.lng + input.datumRight.lng) / 2 };
  }
  if (input.datumLeft) return input.datumLeft;
  if (input.datumRight) return input.datumRight;
  throw new Error('Scene area membutuhkan minimal satu datum (tanpa koordinat rekaan).');
}

/** Mode area — bangun scene (fungsi murni). */
export function buildIamsarAreaScene(input: IamsarAreaSceneInput): PlotScene {
  if (!input.datumLeft && !input.datumRight && !input.area?.center) {
    throw new Error('Scene area membutuhkan minimal satu datum (tanpa koordinat rekaan).');
  }
  const center = iamsarAreaSceneCenter(input);
  const layers: PlotLayer[] = [];

  // Datum points (asli: kotak koordinat worksheet)
  const datumItems = [] as Array<{ position: LatLng; label: string }>;
  if (input.datumLeft) datumItems.push({ position: input.datumLeft, label: 'Datum' });
  if (input.datumRight) datumItems.push({ position: input.datumRight, label: 'Datum (right)' });
  layers.push({ id: 'iamsar:datum', kind: 'points', edition: IAMSAR_SCENE_EDITION, items: datumItems });

  // Area layer — HANYA bila panjang/lebar/orientasi lengkap (Application rule)
  const area = input.area;
  if (area) {
    if (!(area.lengthNm > 0) || !(area.widthNm > 0)) {
      throw new Error('Area disesuaikan belum lengkap (engine L-8 belum menghasilkan panjang × lebar > 0).');
    }
    if (!Number.isFinite(area.orientationDegT)) {
      throw new Error('Orientasi area = keputusan operator (ea.orientation) — scene ditolak tanpa keputusan (tanpa default).');
    }
    layers.push({
      id: 'iamsar:area-l',
      kind: 'area',
      edition: IAMSAR_SCENE_EDITION,
      items: [{
        center,
        lengthNm: area.lengthNm,
        widthNm: area.widthNm,
        orientationDeg: area.orientationDegT,
        label: AREA_APPLICATION_RULE_LABEL,
      }],
    });
    // Corner points (engine sapL23 — WGS-84)
    const sapInput: IamsarSapAreaInput = {
      designation: input.designation || 'A-1',
      center,
      lengthNm: area.lengthNm,
      widthNm: area.widthNm,
      orientationDegT: area.orientationDegT,
    };
    const corners = computeIamsarSapCorners(sapInput);
    layers.push({
      id: 'iamsar:corner-points',
      kind: 'points',
      edition: IAMSAR_SCENE_EDITION,
      items: corners.corners.map((c) => ({ position: c.pos, label: `CP-${c.corner}` })),
    });
  }

  // Label atribusi media (keputusan plotMediaDomain — WAJIB tampil)
  layers.push({
    id: 'iamsar:media-note',
    kind: 'label',
    edition: IAMSAR_SCENE_EDITION,
    items: [{ center, label: IAMSAR_PLOT_MEDIA_LABEL }],
  });

  return { profile: 'iamsar' as const, edition: IAMSAR_SCENE_EDITION, layers };
}
