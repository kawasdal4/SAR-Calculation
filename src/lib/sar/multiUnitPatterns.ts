/**
 * Multi-Unit Search Pattern generator — profil AusSAR.
 * Acuan: National Search and Rescue Manual (AusSAR), Version 0601, 30 Nov 2006.
 *
 * Mode yang dibedakan (jangan disatukan — lihat panduan implementasi):
 * - parallel-multi       : Parallel Track Pattern Multi-Unit (§5.4.19–5.4.21) —
 *                          beberapa SRU line abreast, satu track spacing antarjalur;
 *                          turn & jarak mengacu kapal OSC.
 * - creeping-multi       : Multi-Unit Creeping Line Pattern (§5.4.22–5.4.24) —
 *                          lima atau lebih Search Units, formasi konsentrasi di
 *                          datum, pivot pada SRU kedua, SRU 4/5 reposition mengikuti
 *                          prevailing drift ke atas sweep berikutnya.
 * - coordinated-overlay  : Coordinated Search Pattern (Glossary p. xiii — "multi-unit
 *                          pattern using vessel(s) and aircraft") + rute tengah kapal
 *                          rescue/evacuation (overlay koordinasi SMC/OSC, BUKAN
 *                          geometri baku manual dan BUKAN search leg).
 * - emu-hop              : Line Abreast Helicopter Searches (§5.5.44–5.5.46) —
 *                          saturated visual search area kecil, formasi line abreast.
 *
 * Konvensi geometri (§5.5.3–5.5.5):
 * - Track pertama ½S dari sisi boundary; track berikutnya paralel berjarak S
 *   (diukur tegak lurus antar-centerline).
 * - Orientasi pola (kemiringan) mengikuti arah drift LKP → Datum — dikirim
 *   pemanggil sebagai orientationDeg (driftOrientationDeg di page.tsx).
 * - Nilai yang TIDAK ditetapkan manual (lebar jalur formasi/Sform, interval
 *   antar-SRU, waypoint rute rescue, tempo perpindahan SRU 4/5) dihitung sebagai
 *   SKEMA perencanaan aplikasi dan wajib ditandai warning "perlu persetujuan
 *   SMC/OSC" — bukan angka resmi AusSAR.
 * - Track spacing S tiap SRU diambil dari worksheet sumbernya masing-masing
 *   (WS 2 udara di laut, WS 3 darat, WS 8 kapal). SRU tanpa S TIDAK meminjam S
 *   unit lain — jalurnya dilewati dengan warning (§5.3.37, prinsip provenance).
 */

import { type LatLng, project, distanceNm, bearingDeg } from './sarCalculations';

export type MultiUnitPatternMode =
  | 'parallel-multi'
  | 'creeping-multi'
  | 'coordinated-overlay'
  | 'emu-hop';

export const MULTI_UNIT_MODE_LABELS: Record<MultiUnitPatternMode, string> = {
  'parallel-multi': 'Parallel Track Pattern Multi-Unit (§5.4.19–21)',
  'creeping-multi': 'Multi-Unit Creeping Line Pattern (§5.4.22–24)',
  'coordinated-overlay': 'Coordinated Search — Aircraft + Vessel Rescue (Glossary)',
  'emu-hop': 'Line Abreast Helicopter Searches — Emu-hop (§5.5.44–46)',
};

export interface MultiUnitSruInput {
  id: string;
  callsign: string;
  /** 'udara' (fixed-wing/helikopter), 'laut' (kapal/perahu), 'darat'. */
  domain: 'udara' | 'laut' | 'darat';
  /** 'search' = ikut menyapu; 'rescue-only' = kapal platun rute tengah (tanpa S). */
  role: 'search' | 'rescue-only';
  /** Practical Track Spacing (NM) dari lembar worksheet SRU ini; null bila belum ada. */
  trackSpacingNm: number | null;
  /** Label provenance, mis. 'Worksheet 2 · 1000 ft' / 'Worksheet 8 · 14 ft'. */
  worksheetSource: string | null;
  /** Kecepatan pencarian (kts) untuk estimasi waktu sapuan. */
  searchSpeedKts: number;
  /** Warna jalur SRU pada peta. */
  color: string;
}

export interface MultiUnitPatternInput {
  mode: MultiUnitPatternMode;
  /** Pusat Search Area (Datum). */
  center: LatLng;
  /** Dimensi sepanjang sumbu mayor (arah orientasi/drift), NM. */
  lengthNm: number;
  /** Dimensi tegak lurus sumbu mayor, NM. */
  widthNm: number;
  /** Kemiringan pola (°T) — default arah drift LKP → Datum. */
  orientationDeg: number;
  srus: MultiUnitSruInput[];
  /** SRU acuan formasi (OSC) — turn & jarak manuver mengacu padanya (§5.4.21). */
  oscSruId?: string | null;
  /** Kecepatan kapal pada rute rescue tengah (kts) untuk ETA. */
  rescueRouteSpeedKts?: number;
}

export type MultiUnitLegKind = 'search' | 'cross' | 'reposition' | 'rescue';

export interface MultiUnitLeg {
  from: LatLng;
  to: LatLng;
  distanceNm: number;
  bearingTrue: number;
  /** Nomor urut segmen dalam jalur SRU tsb (mulai 1). */
  legIndex: number;
  kind: MultiUnitLegKind;
  sruId: string;
  callsign: string;
}

export interface MultiUnitSruTrack {
  sruId: string;
  callsign: string;
  color: string;
  role: 'search' | 'rescue-only';
  /** S milik SRU ini (null = tidak dipakai / rescue-only). */
  spacingNm: number | null;
  worksheetSource: string | null;
  csp: LatLng | null;
  exitPoint: LatLng | null;
  waypoints: LatLng[];
  legs: MultiUnitLeg[];
  /** Jumlah search leg sungguhan (bukan connector). */
  searchLegCount: number;
  totalDistanceNm: number;
  /** Estimasi jam sapuan = jarak search / kecepatan cari (tanpa turn/transit). */
  estimatedHours: number;
  /** Offset lateral pusat jalur yang ditugaskan dari pusat area (NM, schematic). */
  laneCenterOffsetNm: number | null;
  /** Lebar jalur (koridor) yang ditugaskan (NM, schematic). */
  laneWidthNm: number | null;
  isPivot: boolean;
  isOsc: boolean;
}

export interface MultiUnitPatternResult {
  mode: MultiUnitPatternMode;
  modeLabel: string;
  valid: boolean;
  orientationDeg: number;
  tracks: MultiUnitSruTrack[];
  warnings: string[];
  description: string;
  /** Total jarak search leg seluruh SRU (connector/rescue tidak dihitung). */
  totalSearchDistanceNm: number;
  /** Lebar jalur formasi antar-SRU (schematic — konfirmasi SMC/OSC). */
  formationSpacingNm: number | null;
  /** Jumlah sweep (creeping line). */
  sweeps: number | null;
}

const clampBearing = (deg: number) => ((deg % 360) + 360) % 360;

/**
 * Leg paralel di dalam satu koridor/jalur milik satu SRU.
 * Track pertama ½S dari tepi koridor, track berikutnya berjarak S tegak lurus
 * (§5.5.4). Leg sepanjang sumbu mayor (arah orientasi = arah drift).
 * Arah leg berselang-seling (serpentine), connector cross digambar terpisah.
 */
function parallelLegsInLane(params: {
  laneCenter: LatLng;
  laneWidthNm: number;
  legLengthNm: number;
  orientationDeg: number;
  spacingNm: number;
  sruId: string;
  callsign: string;
  color: string;
  /** Berapa leg yang diinginkan (default: sebanyak muat dalam koridor). */
  maxLegs?: number;
}): { track: MultiUnitSruTrack; edgeGapNm: number } {
  const { laneCenter, laneWidthNm, legLengthNm, orientationDeg, spacingNm, sruId, callsign } = params;
  const dirMajor = clampBearing(orientationDeg);
  const dirMajorRev = (dirMajor + 180) % 360;
  const dirCross = (dirMajor + 90) % 360;
  const dirCrossRev = (dirMajor + 270) % 360;

  const fitLegs = Math.max(1, Math.floor(laneWidthNm / spacingNm + 1e-9));
  const legCount = Math.min(fitLegs, Math.max(1, params.maxLegs ?? fitLegs));
  const crossMargin = legCount === 1
    ? laneWidthNm / 2
    : Math.max(0, (laneWidthNm - (legCount - 1) * spacingNm) / 2);
  // Sisa tepi tak tersapu di setiap sisi koridor; melebihi ½S berarti celah
  // lebih besar dari "setengah-spacing yang diharapkan" (panduan §5.5.4).
  const edgeGapNm = crossMargin - spacingNm / 2;

  // Titik awal: tepi koridor sisi dirCrossRev, mundur ke sisi awal sumbu mayor.
  const firstLanePoint = project(laneCenter, dirCrossRev, laneWidthNm / 2 - crossMargin);
  const csp = project(firstLanePoint, dirMajorRev, legLengthNm / 2);

  const waypoints: LatLng[] = [csp];
  const legs: MultiUnitLeg[] = [];
  let current = csp;
  let searchDistance = 0;
  let connectorDistance = 0;

  for (let i = 0; i < legCount; i++) {
    const legDir = i % 2 === 0 ? dirMajor : dirMajorRev;
    const next = project(current, legDir, legLengthNm);
    waypoints.push(next);
    legs.push({
      from: current,
      to: next,
      distanceNm: legLengthNm,
      bearingTrue: bearingDeg(current, next),
      legIndex: legs.length + 1,
      kind: 'search',
      sruId,
      callsign,
    });
    searchDistance += legLengthNm;
    current = next;
    if (i < legCount - 1) {
      const crossPoint = project(current, dirCross, spacingNm);
      waypoints.push(crossPoint);
      legs.push({
        from: current,
        to: crossPoint,
        distanceNm: spacingNm,
        bearingTrue: bearingDeg(current, crossPoint),
        legIndex: legs.length + 1,
        kind: 'cross',
        sruId,
        callsign,
      });
      connectorDistance += spacingNm;
      current = crossPoint;
    }
  }

  const exitPoint = current;
  const totalDistanceNm = searchDistance + connectorDistance;

  return {
    track: {
      sruId,
      callsign,
      color: params.color,
      role: 'search',
      spacingNm,
      worksheetSource: null,
      csp,
      exitPoint,
      waypoints,
      legs,
      searchLegCount: legCount,
      totalDistanceNm,
      // Estimasi jam dihitung pemanggil dari kecepatan cari SRU masing-masing.
      estimatedHours: 0,
      laneCenterOffsetNm: null,
      laneWidthNm,
      isPivot: false,
      isOsc: false,
    },
    edgeGapNm,
  };
}

/** Leg tunggal sepanjang sumbu mayor pada offset lateral tertentu (line abreast). */
function singleLaneLeg(params: {
  center: LatLng;
  orientationDeg: number;
  lengthNm: number;
  lateralOffsetNm: number;
  sruId: string;
  callsign: string;
  color: string;
  spacingNm: number | null;
  kind?: MultiUnitLegKind;
  searchSpeedKts: number;
}): MultiUnitSruTrack {
  const { center, orientationDeg, lengthNm, lateralOffsetNm, sruId, callsign, color, spacingNm } = params;
  const dirMajor = clampBearing(orientationDeg);
  const dirMajorRev = (dirMajor + 180) % 360;
  const dirCross = (dirMajor + 90) % 360;
  const laneCenter = project(center, dirCross, lateralOffsetNm);
  const csp = project(laneCenter, dirMajorRev, lengthNm / 2);
  const exit = project(laneCenter, dirMajor, lengthNm / 2);
  const kind: MultiUnitLegKind = params.kind ?? 'search';
  const legs: MultiUnitLeg[] = [{
    from: csp,
    to: exit,
    distanceNm: lengthNm,
    bearingTrue: bearingDeg(csp, exit),
    legIndex: 1,
    kind,
    sruId,
    callsign,
  }];
  const isSearch = kind === 'search';
  return {
    sruId,
    callsign,
    color,
    role: isSearch ? 'search' : 'rescue-only',
    spacingNm,
    worksheetSource: null,
    csp,
    exitPoint: exit,
    waypoints: [csp, exit],
    legs,
    searchLegCount: isSearch ? 1 : 0,
    totalDistanceNm: lengthNm,
    estimatedHours: isSearch && params.searchSpeedKts > 0 ? lengthNm / params.searchSpeedKts : 0,
    laneCenterOffsetNm: lateralOffsetNm,
    laneWidthNm: null,
    isPivot: false,
    isOsc: false,
  };
}

/**
 * Leg merayap (creeping line) pada offset mayor tertentu: sejajar sisi pendek
 * (arah cross), memanjang selebar area.
 */
function creepingLeg(params: {
  center: LatLng;
  orientationDeg: number;
  widthNm: number;
  majorOffsetNm: number;
  /** true = bergerak ke arah dirCross, false = ke dirCrossRev. */
  towardCross: boolean;
  sruId: string;
  callsign: string;
  color: string;
  legIndex: number;
}): { leg: MultiUnitLeg; from: LatLng; to: LatLng } {
  const { center, orientationDeg, widthNm, majorOffsetNm, towardCross, sruId, callsign, legIndex } = params;
  const dirMajor = clampBearing(orientationDeg);
  const dirCross = (dirMajor + 90) % 360;
  const dirCrossRev = (dirMajor + 270) % 360;
  const legCenter = project(center, dirMajor, majorOffsetNm);
  const start = project(legCenter, towardCross ? dirCrossRev : dirCross, widthNm / 2);
  const end = project(legCenter, towardCross ? dirCross : dirCrossRev, widthNm / 2);
  return {
    leg: {
      from: start,
      to: end,
      distanceNm: widthNm,
      bearingTrue: bearingDeg(start, end),
      legIndex,
      kind: 'search',
      sruId,
      callsign,
    },
    from: start,
    to: end,
  };
}

/**
 * Generator utama pola multi-unit. Seluruh geometri adalah skema perencanaan;
 * nilai yang tidak ditetapkan manual diberi warning agar disahkan SMC/OSC.
 */
export function generateMultiUnitPattern(input: MultiUnitPatternInput): MultiUnitPatternResult {
  const mode = input.mode;
  const modeLabel = MULTI_UNIT_MODE_LABELS[mode];
  const orientation = clampBearing(input.orientationDeg);
  const warnings: string[] = [];
  const tracks: MultiUnitSruTrack[] = [];

  const areaOk = input.lengthNm > 0 && input.widthNm > 0
    && Number.isFinite(input.lengthNm) && Number.isFinite(input.widthNm);
  if (!areaOk) {
    return {
      mode,
      modeLabel,
      valid: false,
      orientationDeg: orientation,
      tracks: [],
      warnings: ['Search Area persegi belum tersedia — lengkapi Worksheet 1 (Ao) terlebih dahulu.'],
      description: `${modeLabel} belum dapat digambar: dimensi Search Area (persegi berorientasi arah drift LKP→Datum) belum ada.`,
      totalSearchDistanceNm: 0,
      formationSpacingNm: null,
      sweeps: null,
    };
  }

  const dirMajor = orientation;
  const dirCross = (orientation + 90) % 360;

  const searchSrus = input.srus.filter((sru) => sru.role === 'search');
  const rescueSrus = input.srus.filter((sru) => sru.role === 'rescue-only');
  const noSpacing = searchSrus.filter((sru) => !(sru.trackSpacingNm && sru.trackSpacingNm > 0));
  for (const sru of noSpacing) {
    warnings.push(
      `Track spacing S ${sru.callsign} belum tersedia dari lembar worksheet sumbernya — jalur ini dilewati dan TIDAK meminjam S unit lain (§5.3.37).`,
    );
  }
  const activeSrus = searchSrus.filter((sru) => sru.trackSpacingNm && sru.trackSpacingNm > 0);

  if (searchSrus.length === 0 && rescueSrus.length === 0) {
    warnings.push('Belum ada SRU pada roster — tambahkan alut pada tab Alokasi Aset.');
  }

  const spacingList = activeSrus.map((sru) => sru.trackSpacingNm as number);
  const spacingsDiffer = spacingList.length > 1 && new Set(spacingList.map((s) => Math.round(s * 100) / 100)).size > 1;
  if (spacingsDiffer) {
    warnings.push(
      'S tiap SRU berbeda (sesuai worksheet masing-masing) — lebar jalur formasi (Sform) adalah skema aplikasi dan WAJIB dikonfirmasi SMC/OSC; jangan dirata-rata.',
    );
  }

  // OSC reference: SRU pertama yang aktif pada formasi line abreast.
  const oscId = input.oscSruId && activeSrus.some((sru) => sru.id === input.oscSruId)
    ? input.oscSruId
    : null;

  let formationSpacingNm: number | null = null;
  let sweeps: number | null = null;
  let totalSearchDistanceNm = 0;

  const finishTrack = (track: MultiUnitSruTrack): MultiUnitSruTrack => ({
    ...track,
    isOsc: track.role === 'search' && track.sruId === oscId,
    worksheetSource: track.worksheetSource
      ?? activeSrus.find((sru) => sru.id === track.sruId)?.worksheetSource ?? null,
  });

  if (mode === 'parallel-multi' || mode === 'coordinated-overlay') {
    if (activeSrus.length === 0 && rescueSrus.length === 0) {
      warnings.push('Tidak ada SRU ber-S yang dapat menggambar formasi.');
    }
    // Area dibagi menjadi koridor sama lebar (skema): tiap SRU menyapu koridor
    // sendiri dengan S miliknya — bila semua S sama, hasilnya line abreast
    // berjarak S antarjalur sesuai §5.4.21.
    const laneWidth = input.widthNm / Math.max(1, activeSrus.length);
    formationSpacingNm = activeSrus.length > 0 ? laneWidth : null;

    activeSrus.forEach((sru, index) => {
      const S = sru.trackSpacingNm as number;
      const laneCenterOffset = -input.widthNm / 2 + laneWidth * (index + 0.5);
      const laneCenter = project(input.center, dirCross, laneCenterOffset);
      const { track, edgeGapNm } = parallelLegsInLane({
        laneCenter,
        laneWidthNm: laneWidth,
        legLengthNm: input.lengthNm,
        orientationDeg: orientation,
        spacingNm: S,
        sruId: sru.id,
        callsign: sru.callsign,
        color: sru.color,
      });
      track.role = 'search';
      track.worksheetSource = sru.worksheetSource;
      track.laneCenterOffsetNm = laneCenterOffset;
      track.estimatedHours = sru.searchSpeedKts > 0
        ? track.legs.filter((leg) => leg.kind === 'search').reduce((sum, leg) => sum + leg.distanceNm, 0) / sru.searchSpeedKts
        : 0;
      totalSearchDistanceNm += track.legs.filter((leg) => leg.kind === 'search').reduce((sum, leg) => sum + leg.distanceNm, 0);
      if (edgeGapNm > S / 2) {
        warnings.push(
          `${sru.callsign}: sisa tepi koridor ${edgeGapNm.toFixed(2)} NM melebihi ½S — potensi celah tak tersapu di tepi; pilih S lain / orientasi lain / penyesuaian boundary (keputusan SMC/OSC).`,
        );
      }
      tracks.push(finishTrack(track));
    });

    if (mode === 'coordinated-overlay') {
      // Rute tengah kapal rescue-only: overlay evakuasi di centerline sumbu
      // mayor — bukan search leg, tanpa S, tanpa kontribusi POD/effort.
      rescueSrus.forEach((sru) => {
        const speed = input.rescueRouteSpeedKts && input.rescueRouteSpeedKts > 0
          ? input.rescueRouteSpeedKts
          : sru.searchSpeedKts;
        const route = singleLaneLeg({
          center: input.center,
          orientationDeg: orientation,
          lengthNm: input.lengthNm,
          lateralOffsetNm: 0,
          sruId: sru.id,
          callsign: sru.callsign,
          color: sru.color,
          spacingNm: null,
          kind: 'rescue',
          searchSpeedKts: 0,
        });
        route.worksheetSource = null;
        tracks.push(finishTrack(route));
        if (speed > 0) {
          warnings.push(
            `ETA rute tengah ${sru.callsign}: ${(input.lengthNm / speed).toFixed(2)} jam pada ${speed} kts — waktu rescue/logistik, BUKAN search effort (jangan dicampur ke Track Spacing/POD).`,
          );
        } else {
          warnings.push(
            `Kecepatan rute ${sru.callsign} belum diisi — ETA rute tengah tidak dihitung (isi kecepatan rencana OSC).`,
          );
        }
      });
      warnings.push(
        'Rute tengah kapal adalah overlay koordinasi rescue/evacuation yang ditetapkan SMC/OSC — bukan geometri baku Coordinated Search Pattern pada manual dan bukan search leg.',
      );
      warnings.push(
        'Search leg udara tetap mencakup penuh area yang ditugaskan — keberadaan koridor kapal tidak mengurangi jumlah jalur sapuan (§5.5.3–5.5.5).',
      );
      if (activeSrus.some((sru) => sru.domain === 'laut')) {
        warnings.push(
          'Kapal dengan peran Search memakai S dari Worksheet 8 miliknya — jangan mencampur faktor koreksi kecepatan pesawat ke Worksheet 8.',
        );
      }
    } else if (activeSrus.length > 1) {
      warnings.push(
        'Formasi line abreast satu track spacing antarjalur; seluruh turn dan jarak manuver mengacu pada kapal/SRU OSC (§5.4.21) — konfigurasikan OSC sebagai acuan.',
      );
    }
  } else if (mode === 'creeping-multi') {
    // Multi-Unit Creeping Line (§5.4.22–5.4.24): leg sejajar sisi pendek,
    // formasi N unit menyapu bersama, maju sepanjang sumbu mayor antar-sweep;
    // SRU 2 = pivot; SRU 4/5 reposition mengikuti prevailing drift (skema).
    if (activeSrus.length < 5) {
      warnings.push(
        `Manual menyebut multi-unit creeping line untuk LIMA ATAU LEBIH Search Units (§5.4.23) — saat ini ${activeSrus.length}. Operator dapat melanjutkan dengan catatan/override SMC.`,
      );
    }
    if (activeSrus.length === 0) {
      warnings.push('Tidak ada SRU ber-S untuk menyusun formasi creeping line.');
    } else {
      // Sform skema: S terbesar di formasi (manual tidak memberi formula Sform
      // campuran — tidak dirata-rata, wajib konfirmasi SMC/OSC).
      const sform = Math.max(...spacingList);
      formationSpacingNm = sform;
      const legCount = Math.max(1, Math.floor(input.lengthNm / sform + 1e-9));
      sweeps = Math.ceil(legCount / activeSrus.length);

      const legOwners: { sru: MultiUnitSruInput; legNo: number }[] = [];
      for (let j = 0; j < legCount; j++) {
        legOwners.push({ sru: activeSrus[j % activeSrus.length], legNo: j });
      }

      for (const sru of activeSrus) {
        const assigned = legOwners.filter((entry) => entry.sru.id === sru.id);
        const waypoints: LatLng[] = [];
        const legs: MultiUnitLeg[] = [];
        let searchDistance = 0;
        let connectorDistance = 0;
        let previousEnd: LatLng | null = null;

        for (const { legNo } of assigned) {
          const majorOffset = -input.lengthNm / 2 + sform / 2 + legNo * sform;
          const result = creepingLeg({
            center: input.center,
            orientationDeg: orientation,
            widthNm: input.widthNm,
            majorOffsetNm: majorOffset,
            // Arah sapuan berselang-seling antar leg (serpentine formasi).
            towardCross: legNo % 2 === 0,
            sruId: sru.id,
            callsign: sru.callsign,
            color: sru.color,
            legIndex: legs.length + 1,
          });
          if (previousEnd) {
            const repDistance = distanceNm(previousEnd, result.from);
            if (repDistance > 0.001) {
              legs.push({
                from: previousEnd,
                to: result.from,
                distanceNm: repDistance,
                bearingTrue: bearingDeg(previousEnd, result.from),
                legIndex: legs.length + 1,
                // SRU 4/5 bergerak mengikuti prevailing drift ke atas sweep
                // berikutnya (§5.4.24) — digambar sebagai reposition (skema).
                kind: 'reposition',
                sruId: sru.id,
                callsign: sru.callsign,
              });
              connectorDistance += repDistance;
            }
          }
          legs.push({ ...result.leg, legIndex: legs.length + 1 });
          waypoints.push(result.from, result.to);
          searchDistance += result.leg.distanceNm;
          previousEnd = result.to;
        }

        const track: MultiUnitSruTrack = {
          sruId: sru.id,
          callsign: sru.callsign,
          color: sru.color,
          role: 'search',
          spacingNm: sru.trackSpacingNm,
          worksheetSource: sru.worksheetSource,
          csp: waypoints[0] ?? null,
          exitPoint: waypoints[waypoints.length - 1] ?? null,
          waypoints,
          legs,
          searchLegCount: assigned.length,
          totalDistanceNm: searchDistance + connectorDistance,
          estimatedHours: sru.searchSpeedKts > 0 ? searchDistance / sru.searchSpeedKts : 0,
          laneCenterOffsetNm: null,
          laneWidthNm: null,
          // Pivot pada SRU kedua (§5.4.23: "Search Units pivot on the second
          // search unit").
          isPivot: activeSrus.findIndex((entry) => entry.id === sru.id) === 1,
          isOsc: sru.id === oscId,
        };
        totalSearchDistanceNm += searchDistance;
        tracks.push(track);
      }
      warnings.push(
        `Sform ${sform.toFixed(2)} NM (S terbesar formasi) dan tempo perpindahan SRU 4/5 adalah skema aplikasi — belum ditetapkan manual; sahkan lewat SMC/OSC (§5.4.24).`,
      );
      warnings.push(
        'Pola dimulai dari ujung area berprobabilitas tertinggi — arah awal sapuan dapat dibalik oleh operator bila HPA berada di sisi lain (catat alasan).',
      );
    }
  } else {
    // emu-hop — Line Abreast Helicopter Searches (§5.5.44–5.5.46).
    const helis = activeSrus.filter((sru) => sru.domain === 'udara');
    const nonHeli = activeSrus.filter((sru) => sru.domain !== 'udara');
    if (nonHeli.length > 0) {
      warnings.push(
        `Emu-hop adalah metode helikopter (§5.5.44) — ${nonHeli.map((sru) => sru.callsign).join(', ')} bukan helikopter dan tidak digambar pada formasi ini.`,
      );
    }
    if (rescueSrus.length > 0) {
      warnings.push('Rute kapal rescue/evacuation bukan bagian formasi Emu-hop — gunakan mode Coordinated Search untuk overlay kapal.');
    }
    if (helis.length === 0) {
      warnings.push('Tidak ada helikopter ber-S untuk formasi line abreast.');
    } else {
      const laneWidth = input.widthNm / helis.length;
      formationSpacingNm = laneWidth;
      helis.forEach((sru, index) => {
        const lateralOffset = -input.widthNm / 2 + laneWidth * (index + 0.5);
        const track = singleLaneLeg({
          center: input.center,
          orientationDeg: orientation,
          lengthNm: input.lengthNm,
          lateralOffsetNm: lateralOffset,
          sruId: sru.id,
          callsign: sru.callsign,
          color: sru.color,
          spacingNm: sru.trackSpacingNm,
          searchSpeedKts: sru.searchSpeedKts,
        });
        track.worksheetSource = sru.worksheetSource;
        track.laneWidthNm = laneWidth;
        totalSearchDistanceNm += input.lengthNm;
        tracks.push(finishTrack(track));
      });
      warnings.push(
        `Jarak antar-helikopter ${laneWidth.toFixed(2)} NM adalah skema aplikasi (lebar area / jumlah unit) — manual tidak menetapkan angka spacing khusus Emu-hop; disetujui SMC/OSC (§5.5.44–5.5.46).`,
      );
      warnings.push(
        'Seluruh SRU dikumpulkan di satu lokasi untuk briefing FCP/OSC sebelum bertugas; coordinator menjaga posisi tiap unit selama sapuan (§5.5.45–5.5.46).',
      );
    }
  }

  if (oscId) {
    const oscCallsign = input.srus.find((sru) => sru.id === oscId)?.callsign ?? 'OSC';
    warnings.push(
      `${oscCallsign} ditetapkan sebagai SRU acuan (OSC) — waypoint/turn/jarak manuver formasi diukur dari posisinya (§5.4.21).`,
    );
  }
  warnings.push(
    `Kemiringan pola ${orientation.toFixed(1)}°T mengikuti arah drift LKP → Datum — opsinya dapat diubah operator (major/minor axis) tanpa mengubah worksheet.`,
  );

  const trackSummary = tracks.length > 0
    ? tracks.map((track) => `${track.callsign}${track.isPivot ? ' (pivot)' : ''}${track.isOsc ? ' (OSC)' : ''}: ${track.searchLegCount} leg${track.spacingNm ? ` · S ${track.spacingNm.toFixed(2)} NM` : ''}`).join('; ')
    : 'tidak ada jalur SRU';

  return {
    mode,
    modeLabel,
    valid: tracks.length > 0,
    orientationDeg: orientation,
    tracks,
    warnings,
    description: `${modeLabel}: ${trackSummary}. Kemiringan mengikuti arah drift LKP→Datum (${orientation.toFixed(1)}°T).`,
    totalSearchDistanceNm,
    formationSpacingNm,
    sweeps,
  };
}

export const MULTI_UNIT_SRU_PALETTE = [
  '#0e7490', // teal — SRU udara 1
  '#7c3aed', // violet — SRU udara 2
  '#be185d', // pink — SRU udara 3
  '#b45309', // amber gelap — SRU laut 1
  '#1d4ed8', // biru — SRU laut 2
  '#15803d', // hijau — SRU laut 3
  '#c2410c', // oranye gelap
  '#4338ca',
];

/** Warna jalur per SRU mengikuti urutan roster (konsisten antar render). */
export function assignSruColors(sruIds: string[]): Record<string, string> {
  const map: Record<string, string> = {};
  sruIds.forEach((id, index) => {
    map[id] = MULTI_UNIT_SRU_PALETTE[index % MULTI_UNIT_SRU_PALETTE.length];
  });
  return map;
}
