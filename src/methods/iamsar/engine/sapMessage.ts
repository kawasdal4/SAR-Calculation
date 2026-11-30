/**
 * GENERATOR PESAN SEARCH ACTION PLAN (L-23/L-24) — otomatisasi dari data yang
 * ada (permintaan operator: "template action plan boleh digenerate ulang;
 * apa yang harus diisi tetap sesuai IAMSAR Manual; isinya otomatis").
 *
 * Struktur pesan mengikuti template asli IAMSAR Manual Vol II App. L-23/L-24:
 *   (precedence & DTG) FROM/TO/INFO, BT,
 *   baris identifikasi, "SEARCH ACTION PLAN FOR <tanggal>",
 *   1 SITUATION (A summary, B position/datum, C persons on board, D search
 *     objects, E weather/sea),
 *   2 ACTION, 3 SEARCH AREAS (AREA/CORNER POINTS), 4 EXECUTION (SAR facility/
 *     location/pattern/creep/CSP/altitude), 5 COORDINATION INSTRUCTIONS,
 *   6 COMMUNICATIONS, 7 REPORTS, BT.
 *
 * Nilai diambil dari store form IAMSAR + hasil engine (Zta/EA) + overlay peta
 * (datum, search area, CSP/Exit per SRU). Field yang memang keputusan/operator
 * (frekuensi, nama OSC, dsb.) diisi "—" dengan penanda isi manual — tanpa
 * nilai rekaan (aturan fail-closed proyek).
 */
import type { IamsarEngineResults } from '@/methods/iamsar/forms/types';
import type { IamsarMapOverlay } from '@/lib/sar/iamsarMapOverlay';
import { formatSapCorner } from './sapL23';

export interface IamsarSapMessageContext {
  values: Record<string, string>;
  results: IamsarEngineResults;
  overlay: IamsarMapOverlay;
  /** Tanggal pesan (default hari ini, ISO yyyy-mm-dd). */
  todayIso?: string;
}

const dash = '—';
const val = (values: Record<string, string>, key: string): string => {
  const raw = (values[key] ?? '').trim();
  return raw || dash;
};

const fmtPos = (pos: { lat: number; lng: number } | null | undefined): string => {
  if (!pos) return dash;
  try {
    return formatSapCorner(pos);
  } catch {
    return `${pos.lat.toFixed(4)}, ${pos.lng.toFixed(4)}`;
  }
};

const fmtDegMin = (pos: { lat: number; lng: number }): string => fmtPos(pos);

/** Format tanggal ISO → DDHHMMZ gaya pesan IAMSAR (fallback apa adanya). */
const fmtDtg = (iso: string): string => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!m) return iso || dash;
  return `${m[3]}/${m[2]}Z`;
};

/** Case title singkat untuk baris SITUATION A. */
const situationSummary = (values: Record<string, string>): string => {
  const parts = [
    val(values, 'id.caseTitle') !== dash ? `Case ${values['id.caseTitle'].trim()}` : '',
    val(values, 'id.searchObject') !== dash ? `objek pencarian ${values['id.searchObject'].trim()}` : '',
  ].filter(Boolean);
  return parts.length ? parts.join(' — ') : dash;
};

export interface IamsarSapMessageResult {
  text: string;
  /** Data yang masih perlu diisi planner (tidak tersedia dari worksheet). */
  manualGaps: string[];
}

export function buildIamsarSapMessage(ctx: IamsarSapMessageContext): IamsarSapMessageResult {
  const { values, results, overlay } = ctx;
  const todayIso = ctx.todayIso ?? new Date().toISOString();
  const manualGaps: string[] = [];

  // ---- Data hulu ----
  const caseNumber = val(values, 'id.caseNumber');
  const caseTitle = val(values, 'id.caseTitle');
  const planner = val(values, 'id.planner');
  const searchPlan = val(values, 'id.searchPlan');
  const searchObject = val(values, 'id.searchObject');
  const datumTime = val(values, 'id.dateTime');
  const visNm = val(values, 'zta.visNm');
  const windKts = val(values, 'zta.windSpeedKts');
  const seaM = val(values, 'zta.seaStateM');
  const weatherBand = val(values, 'zta.weather');
  const weatherTime = val(values, 'zta.weatherSourceTime');
  const weatherLoc = val(values, 'zta.weatherLocation');

  const area = overlay.searchArea;
  const datum = overlay.datumLeft ?? overlay.datumRight ?? area?.center ?? null;
  const eaLength = results.ea?.lengthNm ?? area?.lengthNm ?? null;
  const eaWidth = results.ea?.widthNm ?? area?.widthNm ?? null;
  const orientation = area?.orientationDegT ?? Number.parseFloat(values['ea.orientation'] ?? '');

  // AREA/CORNER POINTS — dari polygon search area engine (format sudut
  // derajat-menit persis contoh tercetak L-24).
  const corners = (area?.corners ?? []).map((p) => fmtDegMin(p));

  // EXECUTION — per SRU dari overlay (CSP/Exit hasil geometri) + altitude
  // kolom Zta assignment (zta.c{n}.r7) yang cocok designation sub-area.
  type ExecRow = { facility: string; subArea: string; code: string; csp: string; exit: string; altitude: string; speed: string };
  const execRows: ExecRow[] = overlay.srus.map((sru) => {
    let altitude = dash;
    let speed = dash;
    const columns = results.zta?.columns ?? [];
    for (let i = 0; i < columns.length; i++) {
      const alloc = columns[i].allocation;
      if (!alloc) continue;
      const sameArea = sru.subAreaId && String(alloc.assignedSubArea).trim() === sru.subAreaId.trim();
      const colAlt = (values[`zta.c${i + 1}.r7`] ?? '').trim();
      const colSpeed = alloc.vKts != null && Number.isFinite(Number(alloc.vKts)) ? `${Number(alloc.vKts)} kt` : '';
      if (sameArea) {
        if (colAlt) altitude = `${colAlt} ft`;
        if (colSpeed) speed = colSpeed;
        break;
      }
      if (colAlt && altitude === dash) altitude = `${colAlt} ft`;
      if (colSpeed && speed === dash) speed = colSpeed;
    }
    return {
      facility: sru.name || dash,
      subArea: sru.subAreaId || dash,
      code: sru.code || dash,
      csp: fmtPos(sru.csp),
      exit: fmtPos(sru.exit),
      altitude,
      speed,
    };
  });

  if (!cornerPointsReady(corners)) manualGaps.push('Corner points area pencarian (lengkapi EA L-8 baris 14 + orientasi di worksheet hulu).');
  if (execRows.length === 0) manualGaps.push('Baris EXECUTION: belum ada SRU dengan CSP/Exit — lengkapi Alokasi Aset & Search Pattern (media plot).');
  if (execRows.every((r) => r.altitude === dash)) manualGaps.push('Search altitude per SRU (Tabel N-5/N-6 — kolom Zta assignment).');

  const L: string[] = [];
  // ---- Header pesan (precedence/DTG/from/to/info sesuai template L-23) ----
  L.push(`FM: SMC/RSC ${planner !== dash ? planner : '(nama SMC — isi manual)'}`);
  L.push(`TO: SAR FACILITIES ON SCENE`);
  L.push(`INFO: OSC / ACO / RESCUE COORDINATION CENTRE`);
  L.push('BT');
  L.push(`UNCLASSIFIED // SEARCH AND RESCUE`);
  L.push(`SAR SITREP ${caseNumber !== dash ? caseNumber : '01'} — ${caseTitle !== dash ? caseTitle : '(judul kasus — isi manual)'}`);
  L.push('');
  L.push(`SEARCH ACTION PLAN FOR ${fmtDtg(todayIso)}`);
  L.push('');

  // 1 SITUATION
  L.push('1. SITUATION.');
  L.push(`   A. ${situationSummary(values)}.`);
  L.push(`   B. POSITION/LAST KNOWN POSITION: ${datum ? fmtPos(datum) : dash}${datumTime !== dash ? ` — datum time ${datumTime}` : ''}${searchPlan !== dash ? ` — search plan ${searchPlan}` : ''}.`);
  L.push('   C. PERSONS ON BOARD: — (isi jumlah POB dari kasus).');
  L.push(`   D. SEARCH OBJECTS: ${searchObject}.`);
  L.push(`   E. WEATHER ON SCENE: ${weatherBand !== dash ? `weather ${weatherBand}` : 'weather —'}${windKts !== dash ? `, wind ${windKts} kt` : ''}${seaM !== dash ? `, sea state ${seaM} m` : ''}${visNm !== dash ? `, visibility ${visNm} NM` : ''}${weatherTime !== dash ? ` (sumber ${weatherTime}${weatherLoc !== dash ? ` @ ${weatherLoc}` : ''})` : ''}.`);

  // 2 ACTION
  L.push('');
  L.push('2. ACTION.');
  L.push(`   BY ${planner !== dash ? planner.toUpperCase() : 'SMC'}: request all facilities proceed to assigned search area and commence search per this plan (IAMSAR Vol II App. L-23 section 2). On-scene coordinator: — (isi manual bila ditunjuk).`);
  L.push('   Maintain continuous watch VHF ch 16 / 2182 kHz and report deviations from plan immediately.');

  // 3 SEARCH AREAS
  L.push('');
  L.push('3. SEARCH AREAS.  (READ IN FIVE COLUMNS — corner points derajat-menit)');
  L.push('   AREA   | CORNER POINTS (1 → 4)');
  if (corners.length >= 1) {
    const designation = execRows.find((r) => r.subArea !== dash)?.subArea ?? 'A';
    L.push(`   ${designation.padEnd(6)} | ${corners.join('  ·  ')}`);
  } else {
    L.push(`   ${'A-1'.padEnd(6)} | ${dash} (corner points belum tersedia dari engine)`);
  }
  if (area && Number.isFinite(eaLength) && Number.isFinite(eaWidth)) {
    L.push(`   Dimensi: ${Number(eaLength).toFixed(1)} x ${Number(eaWidth).toFixed(1)} NM${Number.isFinite(orientation) ? `, orientasi ${Number(orientation).toFixed(1)} deg T` : ''} — pusat ${fmtPos(area.center)} (EA L-8 baris 14).`);
  }

  // 4 EXECUTION
  L.push('');
  L.push('4. EXECUTION.  (READ IN SEVEN COLUMNS)');
  L.push('   FACILITY                  | SUB-AREA | PATTERN | CREEP          | CSP                | EXIT               | ALT/SPEED');
  if (execRows.length) {
    execRows.forEach((r) => {
      const creep = Number.isFinite(orientation) ? `${Number(orientation).toFixed(0)} deg T` : '—';
      L.push(`   ${r.facility.padEnd(25).slice(0, 25)} | ${r.subArea.padEnd(8)} | ${r.code.padEnd(7)} | ${creep.padEnd(14)} | ${r.csp.padEnd(18)} | ${r.exit.padEnd(18)} | ${r.altitude}${r.speed !== dash ? ` / ${r.speed}` : ''}`);
    });
  } else {
    L.push(`   ${dash.padEnd(25)} | ${dash.padEnd(8)} | ${dash.padEnd(7)} | ${dash.padEnd(14)} | ${dash.padEnd(18)} | ${dash.padEnd(18)} | ${dash}`);
  }

  // 5 COORDINATION INSTRUCTIONS
  L.push('');
  L.push('5. COORDINATION INSTRUCTIONS.');
  L.push(`   A. SMC: ${planner !== dash ? planner : '— (isi manual)'} — koordinasi melalui RCC/RSC.`);
  L.push(`   B. COMMENCE SEARCH: ${datumTime !== dash ? `mulai pencarian sesuai datum/time ${datumTime} atau segera setelah tiba di CSP` : 'segera setelah tiba di CSP — tetapkan waktu dengan SMC'}.`);
  L.push('   C. OSC: — (isi manual bila ditunjuk); ACO: — (isi manual bila ditunjuk).');
  L.push('   D. Facilities report readiness and any limitation before commencing search.');

  // 6 COMMUNICATIONS
  L.push('');
  L.push('6. COMMUNICATIONS.');
  L.push('   A. ON-SCENE: VHF ch 16 (primary) / ch 67 (secondary) — frekuensi khusus operasi: — (isi manual).');
  L.push('   B. SMC LINK: — (isi frekuensi/kanal SMC-facility sesuai rencana komunikasi).');
  L.push('   C. Emergency: 121.5 / 406 MHz ELT/EPIRB watch continuously.');

  // 7 REPORTS
  L.push('');
  L.push('7. REPORTS.');
  L.push('   A. Facilities send initial position report on reaching CSP and hourly position/weather/POC reports to SMC.');
  L.push('   B. Report negative search results, sightings, and termination per IAMSAR Vol II L-23 section 7.');
  L.push('');
  L.push('BT');

  return { text: L.join('\n'), manualGaps };
}

const cornerPointsReady = (corners: string[]): boolean => corners.length >= 4 && corners.every((c) => c && c !== dash);
