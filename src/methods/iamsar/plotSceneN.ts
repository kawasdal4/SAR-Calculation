/**
 * PLOT SCENE IAMSAR — antarmuka PlotScene/UPS profil (sub-tahap 6G).
 *
 * `buildPlotScene`/`buildUpsScene` pada SarProfile dideklarasikan sejak Tahap
 * 4 tanpa implementasi; 6G mengisinya untuk profil IAMSAR. Scene = struktur
 * data berlapis (layer) yang siap dirender peta/UPS — pemisahan geometri dari
 * rendering, dengan LABEL EDISI pada scene dan tiap layer.
 *
 * Konvensi id layer: `iamsar:<objek>[:<kode>]` — mis. `iamsar:datum`,
 * `iamsar:pattern:PS`, `iamsar:csp-exit`, `iamsar:trackline`. Profil AusSAR
 * tidak disentuh (buildPlotScene AusSAR tetap tidak ada — baseline beku).
 */

import { type LatLng } from '../../lib/sar/sarCalculations';
import { generateSearchPattern } from '../../lib/sar/searchPatterns';
import {
  type IamsarPatternResult,
  IAMSAR_PATTERN_EDITION,
  buildTrackLineReturn,
  buildTrackLineNonReturn,
} from './patternsN';

export const IAMSAR_SCENE_EDITION = IAMSAR_PATTERN_EDITION;

export type PlotLayerKind = 'points' | 'tracks' | 'area' | 'label';

export interface PlotPointItem {
  position: LatLng;
  label: string;
  sequence?: number;
}

export interface PlotTrackItem {
  from: LatLng;
  to: LatLng;
  /** Nomor kaki (1-based); kaki penyambung diberi dashed true. */
  legIndex: number;
  distanceNm: number;
  dashed?: boolean;
  label?: string;
}

export interface PlotAreaItem {
  center: LatLng;
  /** Persegi panjang pencarian: panjang × lebar (NM) + orientasi (derajat). */
  lengthNm?: number;
  widthNm?: number;
  orientationDeg?: number;
  radiusNm?: number;
  label?: string;
}

export interface PlotLayer {
  id: string;
  kind: PlotLayerKind;
  edition: string;
  items: Array<PlotPointItem | PlotTrackItem | PlotAreaItem>;
}

export interface PlotScene {
  profile: 'iamsar';
  edition: string;
  layers: PlotLayer[];
}

export interface IamsarSceneInput {
  datum: LatLng;
  /** Persegi panjang pencarian (opsional — layer area). */
  area?: { lengthNm: number; widthNm: number; orientationDeg: number };
  /** Pola terpilih + parameter geometriknya. */
  pattern?: {
    code: 'VS' | 'SS' | 'PS' | 'CS' | 'CSC';
    trackSpacingNm: number;
    speedKts: number;
    orientationDeg: number;
    lengthNm?: number;
    widthNm?: number;
    sectorAngleDeg?: number;
    sectorLegLengthNm?: number;
    sectorLegCount?: number;
    turnDirection?: 'right' | 'left';
  };
  /** Track line search: jalur pesawat/kapal yang hilang. */
  trackLine?: {
    start: LatLng;
    end: LatLng;
    trackSpacingNm: number;
    variant: 'TSR' | 'TSN';
    side: 'right' | 'left';
    speedKts: number;
  };
  /** Titik lintasan UPS (opsional — pasangan label). */
  upsSheet?: { scale: number; label: string };
}

function pointsLayer(id: string, items: PlotPointItem[]): PlotLayer {
  return { id, kind: 'points', edition: IAMSAR_SCENE_EDITION, items };
}

function tracksLayer(id: string, items: PlotTrackItem[]): PlotLayer {
  return { id, kind: 'tracks', edition: IAMSAR_SCENE_EDITION, items };
}

/** Bangun scene plot IAMSAR dari state worksheet (datum + pola + track line).
 *  Tanda tangan (state: unknown) mengikuti antarmuka SarProfile (Tahap 4). */
export function buildIamsarPlotScene(state: unknown): PlotScene {
  const input = state as IamsarSceneInput;
  if (!input || !input.datum ||
      !Number.isFinite(input.datum.lat) || !Number.isFinite(input.datum.lng)) {
    throw new Error('Datum wajib tersedia untuk membangun scene IAMSAR.');
  }
  const layers: PlotLayer[] = [];

  layers.push(pointsLayer('iamsar:datum', [
    { position: input.datum, label: 'Datum' },
  ]));

  if (input.area) {
    if (!(input.area.lengthNm > 0) || !(input.area.widthNm > 0) ||
        !Number.isFinite(input.area.orientationDeg)) {
      throw new Error('Area pencarian tidak lengkap (panjang, lebar, orientasi).');
    }
    layers.push({
      id: 'iamsar:area',
      kind: 'area',
      edition: IAMSAR_SCENE_EDITION,
      items: [{
        center: input.datum,
        lengthNm: input.area.lengthNm,
        widthNm: input.area.widthNm,
        orientationDeg: input.area.orientationDeg,
        label: 'Search Area',
      }],
    });
  }

  if (input.pattern) {
    const p = input.pattern;
    if (!(p.trackSpacingNm > 0) || !(p.speedKts > 0)) {
      throw new Error('Parameter pola tidak lengkap (S dan kecepatan fasilitas).');
    }
    const engineType = p.code === 'CSC' ? 'CS' : p.code;
    const base = generateSearchPattern({
      type: engineType,
      center: input.datum,
      lengthNm: p.lengthNm ?? p.widthNm ?? 0,
      widthNm: p.widthNm ?? p.lengthNm ?? 0,
      orientationDeg: p.orientationDeg,
      trackSpacingNm: p.trackSpacingNm,
      turnDirection: p.turnDirection,
      sectorAngleDeg: p.sectorAngleDeg,
      sectorLegLengthNm: p.sectorLegLengthNm,
      sectorLegCount: p.sectorLegCount,
    }, p.speedKts);
    const isCreep = p.code === 'PS' || p.code === 'CS' || p.code === 'CSC';
    const tracks: PlotTrackItem[] = base.segments.map((seg) => ({
      from: seg.from,
      to: seg.to,
      legIndex: seg.legIndex,
      distanceNm: seg.distanceNm,
      // kaki penyambung PS/CS/CSC = legIndex genap (konvensi page.tsx)
      dashed: isCreep && seg.legIndex % 2 === 0,
    }));
    layers.push(tracksLayer(`iamsar:pattern:${p.code}`, tracks));
    if (base.waypoints.length > 0) {
      layers.push(pointsLayer('iamsar:pattern-waypoints', base.waypoints.map((w, i) => ({
        position: w,
        label: `WP${i + 1}`,
        sequence: i + 1,
      }))));
    }
    layers.push(pointsLayer('iamsar:csp-exit', [
      { position: base.csp, label: 'CSP' },
      { position: base.exitPoint, label: 'EXIT' },
    ]));
  }

  if (input.trackLine) {
    const t = input.trackLine;
    const result: IamsarPatternResult = t.variant === 'TSR'
      ? buildTrackLineReturn({
        trackStart: t.start, trackEnd: t.end,
        trackSpacingNm: t.trackSpacingNm, side: t.side, speedKts: t.speedKts,
      })
      : buildTrackLineNonReturn({
        trackStart: t.start, trackEnd: t.end,
        trackSpacingNm: t.trackSpacingNm, side: t.side, speedKts: t.speedKts,
      });
    layers.push(tracksLayer(`iamsar:trackline:${t.variant}`,
      result.segments.map((seg) => ({
        from: seg.from,
        to: seg.to,
        legIndex: seg.legIndex,
        distanceNm: seg.distanceNm,
        dashed: seg.legIndex > 2, // kaki kembali/sisi lain digaris putus
        label: `${t.variant} leg ${seg.legIndex}`,
      }))));
    layers.push(pointsLayer('iamsar:trackline-endpoints', [
      { position: t.start, label: 'Track start' },
      { position: t.end, label: 'Track end' },
    ]));
  }

  if (input.upsSheet) {
    layers.push({
      id: 'iamsar:ups-sheet',
      kind: 'label',
      edition: IAMSAR_SCENE_EDITION,
      items: [{ center: input.datum, label: `UPS 1:${input.upsSheet.scale}K ${input.upsSheet.label}` }],
    });
  }

  return { profile: 'iamsar', edition: IAMSAR_SCENE_EDITION, layers };
}

/**
 * Scene UPS ringkas (untuk lembar UPS AdwUpsSheet): id layer berakhiran
 * `:ups`; tanda tangan (state: unknown) mengikuti antarmuka SarProfile.
 */
export function buildIamsarUpsScene(state: unknown): PlotScene {
  const scene = buildIamsarPlotScene(state);
  return {
    ...scene,
    layers: scene.layers.map((l) => ({ ...l, id: `${l.id}:ups` })),
  };
}

export type { IamsarPatternResult };
