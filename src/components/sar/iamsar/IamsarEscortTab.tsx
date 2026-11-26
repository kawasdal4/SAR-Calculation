'use client';

/**
 * TAB ESCORT PESAWAT — Aircraft Intercept & Escort (IAMSAR Vol III 2022,
 * Section 19, hlm. 19-1..19-10). Implementasi panduan
 * "Panduan_Aircraft_Intercept_Escort_IAMSAR_2022":
 *  - Pemilihan metode: head-on, overtaking, offset/beam-on m1/m2, DF m3,
 *    MTTSI (4 syarat hlm. 19-8 dievaluasi sebelum rumus dijalankan).
 *  - Hasil + trace substitusi (asal angka: IAMSAR verbatim / APP_DERIVED /
 *    operator) — tooltip provenance tiap hasil.
 *  - Hasil digambar ke UPS sebagai VEKTOR (titik A/B/X/Y/W/D/F/G/H/P/T/O +
 *    track/konstruksi) via IamsarUpsSheet props eksternal (panduan §15:
 *    setiap garis bantu tersimpan sebagai geometri berlabel).
 *  - Escort plan: ETA target & SRU TERPISAH + fuel margin (panduan §9).
 *
 * Provenance: rumus direct & MTTSI = IAMSAR verbatim; solver 2D, closure
 * lead LCB, catch-up = turunan aplikasi (di label APP_DERIVED).
 */

import { useEffect, useMemo, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Crosshair, Plane, Ship, Wind, Calculator, AlertTriangle, Info, Route,
} from 'lucide-react';
import {
  computeHeadOn, computeOvertaking, computeOffset, computeMttsi,
  computeDfStep, computeEscortPlan, buildEscortPlot,
  ESCORT_I19_REFERENCE,
  type CraftInput, type EscortMethod, type EscortPlotPoint,
} from '@/methods/iamsar/engine/escortI19';
import { ProvenanceBadge } from '../ProvenanceBadges';
import { ProvenanceTip } from '../provenance/ProvenanceTip';
import { upsInverse } from '@/lib/sar/upsGeodesic';
import IamsarUpsSheet from './IamsarUpsSheet';
import type { LatLng } from '@/lib/sar/geo';

const STORAGE_KEY = 'sar.iamsar.escort.v1';

interface EscortState {
  method: EscortMethod;
  targetLat: string; targetLng: string; targetTrack: string; targetGs: string; targetTas: string;
  sruLat: string; sruLng: string; sruTrack: string; sruGs: string; sruTas: string;
  refTime: string; separation: string;
  windFrom: string; windSpd: string; leadMin: string;
  dfPrevBrg: string; dfCurBrg: string; dfCourse: string;
  mttsiD: string; mttsiVb: string; mttsiVa1: string; mttsiVa2: string;
  mttsiEnd: string; mttsiReserve: string; mttsiOnScene: string; mttsiT1: string;
  mttsiAeroLat: string; mttsiAeroLng: string;
  elNoDanger: boolean; elSameAero: boolean; elAccurate: boolean;
  escortLegName: string; escortLegDist: string; escortLegGs: string;
  fuelTargetUsable: string; fuelTargetBurn: string; fuelTargetReserve: string; fuelUnit: string;
  fuelSruUsable: string; fuelSruBurn: string; fuelSruReserve: string;
}

// Kondisi BERSIH (permintaan operator: setelah login semua worksheet bersih):
// koordinat/teks '-', angka '0', metode & satuan belum dipilih ('' — cast
// union), TANPA contoh posisi Makassar / jam 09:00 / nama leg.
const DEFAULT_STATE: EscortState = {
  method: '' as EscortMethod,
  targetLat: '-', targetLng: '-', targetTrack: '0', targetGs: '', targetTas: '',
  sruLat: '-', sruLng: '-', sruTrack: '0', sruGs: '', sruTas: '',
  refTime: '-', separation: '',
  windFrom: '', windSpd: '', leadMin: '0',
  dfPrevBrg: '', dfCurBrg: '', dfCourse: '',
  mttsiD: '', mttsiVb: '', mttsiVa1: '', mttsiVa2: '',
  mttsiEnd: '', mttsiReserve: '', mttsiOnScene: '', mttsiT1: '',
  mttsiAeroLat: '', mttsiAeroLng: '',
  elNoDanger: false, elSameAero: false, elAccurate: false,
  escortLegName: '-', escortLegDist: '', escortLegGs: '',
  fuelTargetUsable: '', fuelTargetBurn: '', fuelTargetReserve: '', fuelUnit: '',
  fuelSruUsable: '', fuelSruBurn: '', fuelSruReserve: '',
};

function loadState(): EscortState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_STATE;
    return { ...DEFAULT_STATE, ...(JSON.parse(raw) as Partial<EscortState>) };
  } catch {
    return DEFAULT_STATE;
  }
}

function Field({ label, value, onChange, tip, placeholder, mono = true }: {
  label: string; value: string; onChange: (v: string) => void;
  tip: string; placeholder?: string; mono?: boolean;
}) {
  return (
    <label className="block">
      <span className="text-[10px] font-semibold text-slate-500">{label}</span>
      <ProvenanceTip spec={{ kind: 'text', title: label, text: tip }}>
        <input
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          className={`mt-0.5 w-full rounded border border-slate-300 px-1.5 py-1 text-xs focus:border-sky-500 focus:outline-none ${mono ? 'font-mono' : ''}`}
        />
      </ProvenanceTip>
    </label>
  );
}

function TraceRow({ label, expr, provenance }: { label: string; expr: string; provenance: string }) {
  const isDerived = provenance === 'APP_DERIVED';
  return (
    <ProvenanceTip
      spec={{
        kind: 'formula',
        title: label,
        text: isDerived
          ? 'Turunan matematis APLIKASI (verifikasi silang/diagnostik) — bukan persamaan tercetak IAMSAR Section 19. Perlihatkan asumsi kepada subject-matter expert sebelum dipakai operasional.'
          : 'Langkah substitusi rumus IAMSAR Vol III 2022 Section 19 — angka dari input worksheet yang sama (layar = ekspor).',
        formula: { expr, steps: [provenance] },
      }}
    >
      <div className={`rounded border px-2 py-1 text-[11px] leading-relaxed ${isDerived ? 'border-violet-200 bg-violet-50' : 'border-slate-200 bg-slate-50'}`}>
        <span className="font-semibold text-slate-700">{label}</span>
        <span className={`ml-1.5 font-mono text-[10px] font-bold ${isDerived ? 'text-violet-700' : 'text-sky-700'}`}>
          [{provenance === 'IAMSAR_FORMULA' ? 'IAMSAR' : provenance === 'APP_DERIVED' ? 'APP-DERIVED' : provenance.toUpperCase()}]
        </span>
        <div className="font-mono text-[10px] text-slate-600">{expr}</div>
      </div>
    </ProvenanceTip>
  );
}

export default function IamsarEscortTab() {
  const [st, setSt] = useState<EscortState>(loadState);
  const [legs, setLegs] = useState<Array<{ name: string; distNm: string; gsKts: string }>>([
    { name: '', distNm: '', gsKts: '' },
  ]);

  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(st)); } catch { /* kuota penuh */ }
  }, [st]);

  const upd = <K extends keyof EscortState>(key: K) => (value: EscortState[K]) =>
    setSt((prev) => ({ ...prev, [key]: value }));

  const target: CraftInput = useMemo(() => ({
    name: 'A — distressed', latDeg: st.targetLat, lngDeg: st.targetLng,
    trackDegT: st.targetTrack, gsKts: st.targetGs,
  }), [st.targetLat, st.targetLng, st.targetTrack, st.targetGs]);
  const sru: CraftInput = useMemo(() => ({
    name: 'B — SRU', latDeg: st.sruLat, lngDeg: st.sruLng,
    trackDegT: st.sruTrack, gsKts: st.sruGs,
  }), [st.sruLat, st.sruLng, st.sruTrack, st.sruGs]);

  // Hasil engine per metode (dihitung semuanya; tampil sesuai metode aktif —
  // perbandingan kualifikasi terlihat tanpa kehilangan trace).
  const headOn = useMemo(() => computeHeadOn({ target, sru, separationOverrideNm: st.separation, refTime: st.refTime }), [target, sru, st.separation, st.refTime]);
  const overtaking = useMemo(() => computeOvertaking({ target, sru, separationOverrideNm: st.separation, refTime: st.refTime }), [target, sru, st.separation, st.refTime]);
  const offset = useMemo(() => computeOffset({
    target, sru,
    wind: st.windFrom && st.windSpd ? { dirFromDegT: st.windFrom, speedKts: st.windSpd } : undefined,
    sruTasKts: st.sruTas || st.sruGs,
    leadMin: st.leadMin,
  }), [target, sru, st.windFrom, st.windSpd, st.sruTas, st.sruGs, st.leadMin]);
  const mttsi = useMemo(() => computeMttsi({
    dNm: st.mttsiD,
    tasSruKts: st.sruTas || st.sruGs,
    tasTargetKts: st.targetTas || st.targetGs,
    vbKts: st.mttsiVb || st.targetGs,
    va1Kts: st.mttsiVa1 || st.sruGs,
    va2Kts: st.mttsiVa2 || st.sruGs,
    maxEnduranceH: st.mttsiEnd,
    reserveTimeH: st.mttsiReserve,
    onSceneTimeH: st.mttsiOnScene,
    t1Min: st.mttsiT1,
    eligibility: { noImmediateDanger: st.elNoDanger, sameAerodrome: st.elSameAero, accuratePosition: st.elAccurate },
  }), [st.mttsiD, st.sruTas, st.sruGs, st.targetTas, st.targetGs, st.mttsiVb, st.mttsiVa1, st.mttsiVa2, st.mttsiEnd, st.mttsiReserve, st.mttsiOnScene, st.mttsiT1, st.elNoDanger, st.elSameAero, st.elAccurate]);
  const dfStep = useMemo(() => computeDfStep({ prevBearingMag: st.dfPrevBrg, currentBearingMag: st.dfCurBrg, currentCourseMag: st.dfCourse }), [st.dfPrevBrg, st.dfCurBrg, st.dfCourse]);
  const escortPlan = useMemo(() => computeEscortPlan({
    legs: [
      ...legs,
      ...(st.escortLegDist || st.escortLegGs ? [{ name: st.escortLegName, distNm: st.escortLegDist, gsKts: st.escortLegGs }] : []),
    ],
    targetFuel: { usable: st.fuelTargetUsable, burnPerH: st.fuelTargetBurn, reserve: st.fuelTargetReserve, unit: st.fuelUnit },
    sruFuel: { usable: st.fuelSruUsable, burnPerH: st.fuelSruBurn, reserve: st.fuelSruReserve, unit: st.fuelUnit },
    interceptMin: st.method === 'offset' ? (offset.construction.timeMin ?? offset.solver.timeMin) : st.method === 'mttsi' ? null : st.method === 'overtaking' ? overtaking.timeMin : headOn.timeMin,
    refTime: st.refTime,
  }), [legs, st.escortLegName, st.escortLegDist, st.escortLegGs, st.fuelTargetUsable, st.fuelTargetBurn, st.fuelTargetReserve, st.fuelUnit, st.fuelSruUsable, st.fuelSruBurn, st.fuelSruReserve, st.fuelSruReserve, st.method, offset.construction.timeMin, offset.solver.timeMin, overtaking.timeMin, headOn.timeMin, st.refTime]);

  // Rekomendasi metode dari geometri (bukan keputusan otomatis — panduan §1:
  // operator memilih; peringatan bila geometri tidak mendukung rumus cepat).
  const guidance = useMemo(() => {
    const A = { lat: Number(st.targetLat), lng: Number(st.targetLng) };
    const B = { lat: Number(st.sruLat), lng: Number(st.sruLng) };
    if (!Number.isFinite(A.lat) || !Number.isFinite(B.lat)) return 'Isi posisi A dan B untuk melihat rekomendasi geometri.';
    const inv = upsInverse(A, B);
    const gsS = Number(st.sruGs), gsT = Number(st.targetGs);
    const trackS = Number(st.sruTrack), trackT = Number(st.targetTrack);
    const parts: string[] = [`A→B ${inv.bearingDeg.toFixed(0)}°T / ${inv.distanceNm.toFixed(1)} NM.`];
    if (Number.isFinite(gsS) && Number.isFinite(gsT)) {
      if (gsS > gsT) parts.push(`GS SRU > GS target (${gsS} > ${gsT} kt) → direct intercept memenuhi asumsi kecepatan IAMSAR (hlm. 19-1).`);
      else parts.push(`GS SRU ≤ GS target → rumus head-on/overtaking TIDAK valid; pertimbangkan MTTSI bila TAS SRU < TAS target + 4 syarat hlm. 19-8 terpenuhi.`);
    }
    if (Number.isFinite(trackS) && Number.isFinite(trackT)) {
      const diff = Math.abs(((trackS - trackT) % 360 + 360) % 360);
      const dev = Math.min(diff, 360 - diff);
      if (dev > 170) parts.push('Track saling berhadapan (reciprocal) → head-on.');
      else if (dev < 10) parts.push('Track sama → overtaking (SRU di belakang).');
      else parts.push('SRU di samping track target → offset/beam-on (m1 tanpa angin; m2 bila angin signifikan; m3 bila DF).');
    }
    parts.push('Metode tetap keputusan operator — jangan memilih hanya dari perbandingan TAS (panduan §1).');
    return parts.join(' ');
  }, [st.targetLat, st.targetLng, st.sruLat, st.sruLng, st.sruGs, st.targetGs, st.sruTrack, st.targetTrack]);

  // Plot UPS — vektor hasil digambar ke lembar (panduan: "hasil penghitungan
  // digambar ke vektor dan digambarkan di UPS")
  const plot = useMemo(() => buildEscortPlot({
    method: st.method,
    target, sru,
    headOn: st.method === 'head-on' ? headOn : st.method === 'overtaking' ? overtaking : undefined,
    offset,
    aeroOrigin: st.mttsiAeroLat && st.mttsiAeroLng
      ? { lat: Number(st.mttsiAeroLat), lng: Number(st.mttsiAeroLng) }
      : undefined,
    mttsi,
  }), [st.method, target, sru, headOn, overtaking, offset, mttsi, st.mttsiAeroLat, st.mttsiAeroLng]);

  const upsCenter: LatLng | undefined = useMemo(() => {
    if (st.method === 'mttsi' && st.mttsiAeroLat && st.mttsiAeroLng && st.targetLat && st.targetLng) {
      return { lat: (Number(st.mttsiAeroLat) + Number(st.targetLat)) / 2, lng: (Number(st.mttsiAeroLng) + Number(st.targetLng)) / 2 };
    }
    if (st.targetLat && st.sruLat && st.targetLng && st.sruLng) {
      return { lat: (Number(st.targetLat) + Number(st.sruLat)) / 2, lng: (Number(st.targetLng) + Number(st.sruLng)) / 2 };
    }
    return undefined;
  }, [st.method, st.mttsiAeroLat, st.mttsiAeroLng, st.targetLat, st.targetLng, st.sruLat, st.sruLng]);

  const METHODS: Array<{ id: EscortMethod; label: string; hint: string }> = [
    { id: 'head-on', label: 'Head-on', hint: 'SRU lebih cepat; track mendekat reciprocal (hlm. 19-2)' },
    { id: 'overtaking', label: 'Overtaking', hint: 'Track sama, SRU di belakang & lebih cepat (hlm. 19-3/19-4)' },
    { id: 'offset', label: 'Offset / Beam-on', hint: 'SRU di samping track target — m1/m2 (hlm. 19-4..19-7)' },
    { id: 'mttsi', label: 'MTTSI', hint: 'SRU lebih lambat; turn-short (hlm. 19-8..19-10)' },
  ];

  const activeResult = st.method === 'head-on' ? headOn : st.method === 'overtaking' ? overtaking : st.method === 'offset' ? offset : mttsi;
  const interceptMin: number | null = st.method === 'offset'
    ? (offset.construction.timeMin ?? offset.solver.timeMin)
    : st.method === 'overtaking' ? overtaking.timeMin : st.method === 'head-on' ? headOn.timeMin : null;

  return (
    <div className="space-y-4">
      <Card data-sar-component="iamsar-escort">
        <CardHeader className="pb-2">
          <CardTitle className="flex flex-wrap items-center gap-2 text-base">
            <Crosshair className="h-4 w-4 text-rose-600" /> Aircraft Intercept &amp; Escort — Intercept and escort service (Sec. 19)
            <span className="rounded border border-slate-300 bg-slate-50 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
              IAMSAR Vol III 2022 · hlm. 19-1..19-10
            </span>
            <ProvenanceBadge status="VERIFIED" source={`engine escortI19 (${ESCORT_I19_REFERENCE})`} />
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <p>
              Worksheet alat bantu perencanaan — keputusan dispatch, heading, aerodrome, fuel reserve &amp; separation tetap
              pada SMC/pilot/ATC. Distressed aircraft <b>tidak diminta mengubah heading</b> untuk direct intercept kecuali
              pesawat hilang/perlu koreksi kecil/ dalam bahaya segera (hlm. 19-2). MTTSI hanya bila 4 syarat hlm. 19-8
              terpenuhi semua.
            </p>
          </div>

          {/* Pemilihan metode */}
          <div className="flex flex-wrap gap-1.5">
            {METHODS.map((m) => (
              <button
                key={m.id}
                type="button"
                title={m.hint}
                onClick={() => upd('method')(m.id)}
                className={`rounded-md px-2.5 py-1.5 text-xs font-bold transition-colors ${
                  st.method === m.id
                    ? 'bg-rose-700 text-white'
                    : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
          <div className="rounded-lg border border-sky-200 bg-sky-50 p-2.5 text-[11px] leading-relaxed text-sky-900">
            <b>Analisis geometri:</b> {guidance}
          </div>

          {/* Input posisi & track */}
          <div className="grid gap-3 md:grid-cols-2">
            <div className="rounded-lg border border-rose-200 bg-rose-50/40 p-3 space-y-2">
              <p className="flex items-center gap-1.5 text-xs font-bold text-rose-800">
                <Plane className="h-3.5 w-3.5" /> A — Distressed aircraft (posisi simultan, panduan §2)
              </p>
              <div className="grid grid-cols-2 gap-2">
                <Field label="Latitude (°)" value={st.targetLat} onChange={upd('targetLat')} tip="Posisi distressed aircraft pada waktu acuan — sumber: laporan pilot/ATC/radar/ADS-B; simpan time-of-position & akurasi; posisi lama diproyeksikan DR (jangan dianggap posisi sekarang)." />
                <Field label="Longitude (°)" value={st.targetLng} onChange={upd('targetLng')} tip="Posisi distressed aircraft pada waktu acuan — datum WGS-84; bedakan observed vs DR." />
                <Field label="Track made good (°T)" value={st.targetTrack} onChange={upd('targetTrack')} tip="Arah GERAK di atas bumi (bukan heading hidung pesawat) — dari GNSS/ADS-B/ATC atau flight plan sebagai referensi. Prioritaskan track/GS aktual." />
                <Field label="Ground speed Vb (kt)" value={st.targetGs} onChange={upd('targetGs')} tip="GS = laju terhadap permukaan bumi — dari ADS-B/GNSS/ATC atau TAS + vektor angin (panduan §3). Gunakan GS untuk perhitungan gerak di atas bumi." />
                <Field label="TAS (kt)" value={st.targetTas} onChange={upd('targetTas')} tip="True Airspeed — dipakai ELIGIBILITY MTTSI (perbandingan TAS↔TAS, hlm. 19-8), bukan untuk rumus GS." />
                <Field label="Waktu acuan (HH:MM)" value={st.refTime} onChange={upd('refTime')} tip="Waktu referensi posisi simultan kedua pesawat (UTC/mission time) — semua posisi untuk perhitungan simultan wajib timestamp sama (panduan §15)." />
              </div>
            </div>
            <div className="rounded-lg border border-sky-200 bg-sky-50/40 p-3 space-y-2">
              <p className="flex items-center gap-1.5 text-xs font-bold text-sky-800">
                <Ship className="h-3.5 w-3.5" /> B — SRU (posisi pada ready/launch time)
              </p>
              <div className="grid grid-cols-2 gap-2">
                <Field label="Latitude (°)" value={st.sruLat} onChange={upd('sruLat')} tip="Posisi SRU pada waktu siap bergerak/launch (bukan posisi stale) — GNSS/onboard nav/mission log." />
                <Field label="Longitude (°)" value={st.sruLng} onChange={upd('sruLng')} tip="Posisi SRU pada waktu siap bergerak/launch — datum WGS-84." />
                <Field label="Track / course (°T)" value={st.sruTrack} onChange={upd('sruTrack')} tip="Course made good SRU pada rute yang direncanakan (true bearing, kecuali metode DF yang memakai magnitik)." />
                <Field label="Ground speed (kt)" value={st.sruGs} onChange={upd('sruGs')} tip="GS SRU pada rute yang direncanakan — dari performa + angin pada altitude/rute. Head-on/overtaking memakai GS (Section 19)." />
                <Field label="TAS SRU (kt)" value={st.sruTas} onChange={upd('sruTas')} tip="TAS SRU — dipakai konstruksi metode offset (m1 contoh grafis pakai TAS) dan TAS arc metode 2, serta syarat MTTSI." />
                <Field label="Jarak A-B manual (NM)" value={st.separation} onChange={upd('separation')} tip="Opsional — isi bila jarak awal diukur langsung (contoh IAMSAR 25 NM); kosong = diukur geodesik dari posisi A/B." />
              </div>
            </div>
          </div>

          {/* Input per metode */}
          {st.method === 'offset' && (
            <div className="rounded-lg border border-slate-200 bg-slate-50/60 p-3">
              <p className="mb-2 flex items-center gap-1.5 text-xs font-bold text-slate-700"><Wind className="h-3.5 w-3.5" /> Metode offset — angin &amp; lead (m2; kosongkan angin = m1)</p>
              <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
                <Field label="Wind FROM (°T)" value={st.windFrom} onChange={upd('windFrom')} tip="Arah ASAL angin (laporan meteorologi). Engine mengkonversi ke arah TO (+180°) untuk vektor BF — JANGAN memakai FROM sebagai arah panah (panduan §7 PENGAMAN WIND DATA)." />
                <Field label="Wind speed (kt)" value={st.windSpd} onChange={upd('windSpd')} tip="Kecepatan angin pada altitude intercept + valid time; catat sumber (briefing/forecast/aktual)." />
                <Field label="Lead (menit)" value={st.leadMin} onChange={upd('leadMin')} tip="Lead dari posisi awal target untuk mengakomodasi galat navigasi — IAMSAR: 10 menit (hlm. 19-5)." />
                <Field label="TAS konstruksi (kt)" value={st.sruTas} onChange={upd('sruTas')} tip="TAS SRU yang dipakai pada busur konstruksi metode 1/2 — bukan GS." />
              </div>
            </div>
          )}

          {st.method === 'offset' && (
            <div className="rounded-lg border border-slate-200 bg-slate-50/60 p-3">
              <p className="mb-2 text-xs font-bold text-slate-700">Metode 3 — DF (magnetic, hlm. 19-7)</p>
              <div className="grid grid-cols-3 gap-2 md:grid-cols-3">
                <Field label="Bearing sebelumnya (°M)" value={st.dfPrevBrg} onChange={upd('dfPrevBrg')} tip="Bearing magnit ke distressed craft dari pembacaan DF sebelumnya — simpan timestamp." />
                <Field label="Bearing terakhir (°M)" value={st.dfCurBrg} onChange={upd('dfCurBrg')} tip="Bearing magnit pembacaan DF terakhir — jangan campur magnit dengan true tanpa variasi terdokumentasi." />
                <Field label="Course saat ini (°M)" value={st.dfCourse} onChange={upd('dfCourse')} tip="Intercept course magnit SRU saat ini (dasar koreksi 2×Δbearing)." />
              </div>
              {dfStep.ok && (
                <div className="mt-2 rounded border border-slate-200 bg-white px-2.5 py-2 text-[11px]">
                  <span className="font-bold text-slate-800">Koreksi course: {dfStep.direction === 'naik' ? '+' : dfStep.direction === 'turun' ? '−' : '±'}0° → {dfStep.suggestedCourseMag.toFixed(1)}°M</span>
                  <span className="ml-2 font-mono text-[10px] text-slate-500">Δbearing {dfStep.bearingChangeDeg.toFixed(1)}° ({dfStep.direction})</span>
                  <ul className="mt-1 list-disc pl-4 text-[10px] text-slate-500">{dfStep.procedure.map((p) => <li key={p}>{p}</li>)}</ul>
                </div>
              )}
            </div>
          )}

          {st.method === 'mttsi' && (
            <div className="rounded-lg border border-violet-200 bg-violet-50/40 p-3">
              <p className="mb-2 text-xs font-bold text-violet-800">MTTSI — data &amp; 4 syarat (hlm. 19-8..19-10)</p>
              <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
                <Field label="D — jarak target dari aerodrome saat emergency (NM)" value={st.mttsiD} onChange={upd('mttsiD')} tip="Jarak distressed aircraft dari aerodrome tujuan/base SRU pada waktu emergency diumumkan — diukur sepanjang track langsung." />
                <Field label="Vb — GS target (kt)" value={st.mttsiVb} onChange={upd('mttsiVb')} tip="Ground speed distressed aircraft (ADS-B/GNSS atau TAS+wind). Rumus MTTSI memakai GS; syarat eligibility memakai TAS." />
                <Field label="Va1 — GS SRU outbound (kt)" value={st.mttsiVa1} onChange={upd('mttsiVa1')} tip="GS SRU outbound menuju intercept — dari performa + angin pada altitude/rute outbound (definisi hlm. 19-9)." />
                <Field label="Va2 — GS SRU inbound (kt)" value={st.mttsiVa2} onChange={upd('mttsiVa2')} tip="GS SRU inbound setelah turn kembali ke aerodrome (definisi hlm. 19-9)." />
                <Field label="Max endurance (jam)" value={st.mttsiEnd} onChange={upd('mttsiEnd')} tip="Endurance maksimum pesawat dari data performa + usable fuel aktual (bukan tank nominal)." />
                <Field label="Reserve time (jam)" value={st.mttsiReserve} onChange={upd('mttsiReserve')} tip="Required fuel reserve time — WAJIB dari regulasi/SOP/otorisasi berwenang, bukan default software." />
                <Field label="On-scene time (jam)" value={st.mttsiOnScene} onChange={upd('mttsiOnScene')} tip="Estimasi waktu yang diperlukan di lokasi (estimated time required on scene)." />
                <Field label="T1 — launch aktual (menit)" value={st.mttsiT1} onChange={upd('mttsiT1')} tip="Waktu SRU diluncurkan (menit setelah emergency). Kosong = pakai T0 hasil hitung; T0 negatif → T1=0 (launch segera)." />
                <Field label="Aerodrome origin — lat (°)" value={st.mttsiAeroLat} onChange={upd('mttsiAeroLat')} tip="Aerodrome yang SAMA: SRU berangkat & kembali ke sana; tujuan distressed aircraft (syarat 2). Titik O pada UPS." />
                <Field label="Aerodrome origin — lng (°)" value={st.mttsiAeroLng} onChange={upd('mttsiAeroLng')} tip="Koordinat aerodrome origin (titik O di lembar UPS)." />
              </div>
              <div className="mt-2 grid gap-1.5 text-[11px] md:grid-cols-3">
                {([
                  ['elNoDanger', 'Syarat 1 — target TIDAK dalam bahaya segera (ditching/crash/bailout) sebelum max operating distance SRU (konfirmasi SMC/pilot).'],
                  ['elSameAero', 'Syarat 2 — SRU berangkat & kembali ke aerodrome yang sama dengan tujuan distressed aircraft.'],
                  ['elAccurate', 'Syarat 4 — posisi target akurat & bergerak langsung menuju aerodrome SRU.'],
                ] as const).map(([key, label]) => (
                  <label key={key} className="flex items-start gap-1.5 rounded border border-violet-200 bg-white px-2 py-1.5">
                    <input type="checkbox" checked={st[key] as boolean} onChange={(e) => upd(key)(e.target.checked)} className="mt-0.5" />
                    <span className="text-slate-700">{label}</span>
                  </label>
                ))}
              </div>
              <p className="mt-1.5 text-[10px] text-violet-700">Syarat 3 (TAS SRU &lt; TAS target) dievaluasi otomatis oleh engine dari input TAS — TAS↔TAS, bukan GS↔GS (hlm. 19-8).</p>
            </div>
          )}

          {/* Hasil + trace */}
          <div className="space-y-2">
            <p className="flex items-center gap-1.5 text-xs font-bold text-slate-700"><Calculator className="h-3.5 w-3.5" /> Hasil &amp; trace substitusi ({METHODS.find((m) => m.id === st.method)?.label})</p>
            {'error' in activeResult && activeResult.error && (
              <div className="rounded-lg border border-rose-300 bg-rose-50 px-2.5 py-2 text-[11px] text-rose-800">{activeResult.error}</div>
            )}
            {st.method === 'mttsi' && 'failedCriteria' in activeResult && activeResult.failedCriteria.map((c) => (
              <div key={c} className="rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-2 text-[11px] text-amber-800">{c}</div>
            ))}
            {st.method === 'mttsi' && 'failedCriteria' in activeResult && activeResult.failedCriteria.length === 0 && mttsi.ok && (
              <div className="grid gap-1.5 sm:grid-cols-2 lg:grid-cols-4">
                <ResultBox label="Tmo" value={`${mttsi.tmoH?.toFixed(3)} h`} tip="Max operational endurance = endurance − reserve − on-scene (hlm. 19-9)" />
                <ResultBox label="Dmo" value={`${mttsi.dmoNm?.toFixed(3)} NM`} tip="Max operating distance = Tmo×Va1×Va2/(Va1+Va2) (hlm. 19-9)" />
                <ResultBox label="T0 (time to launch)" value={mttsi.launchImmediately ? 'SEGERA (T0<0)' : `${mttsi.t0Min?.toFixed(3)} min`} tip="Waktu launch setelah emergency — T0 negatif = SRU dapat diluncurkan segera (hlm. 19-9)" />
                <ResultBox label="D0 (saat launch)" value={`${mttsi.d0Nm?.toFixed(3)} NM`} tip="D0 = D − (T1×Vb/60) — jarak target dari aerodrome saat SRU diluncurkan (hlm. 19-9)" />
                <ResultBox label="Ta1 (time to turn)" value={`${mttsi.ta1Min?.toFixed(3)} min`} tip="Waktu setelah launch saat SRU harus turn back (hlm. 19-10)" />
                <ResultBox label="SRU saat turn" value={`${mttsi.turn?.sruOutDistNm?.toFixed(3)} NM dari aerodrome`} tip="Va1 × Ta1 / 60 — jarak outbound SRU pada turn-around" />
                <ResultBox label="Gap saat turn" value={`${mttsi.turn?.gapAtTurnNm?.toFixed(3)} NM`} tip="Selisih jarak target & SRU dari aerodrome pada waktu yang sama (pemeriksaan §13)" />
                <ResultBox label="Catch-up (APP-DERIVED)" value={mttsi.catchUp ? `${mttsi.catchUp.timeMin.toFixed(1)} min · meet ${mttsi.catchUp.meetDistFromAeroNm.toFixed(1)} NM` : '—'} tip="Kinematika tambahan (bukan persamaan IAMSAR): gap/closure inbound — diagnostik visualisasi saja" />
                <ResultBox label="ETA target ke aerodrome" value={mttsi.remaining ? `${mttsi.remaining.targetMin.toFixed(1)} min` : '—'} tip="Sisa waktu target dari titik turn — ETA TERPISAH per craft (panduan §13)" />
                <ResultBox label="ETA SRU ke aerodrome" value={mttsi.remaining ? `${mttsi.remaining.sruMin.toFixed(1)} min` : '—'} tip="Sisa waktu SRU dari titik turn — ETA TERPISAH per craft (panduan §13)" />
              </div>
            )}
            {st.method === 'offset' && (offset.construction.interceptPos || offset.solver.possible) && (
              <div className="grid gap-1.5 sm:grid-cols-2 lg:grid-cols-4">
                <ResultBox label="Metode" value={offset.methodLabel} tip="m1 = tanpa angin (X-Y-W-D); m2 = dengan angin (LCB + TAS arc) — pilih m2 bila angin signifikan" />
                <ResultBox label="Course intercept (grafis)" value={offset.construction.interceptCourseDeg ? `${offset.construction.interceptCourseDeg.toFixed(1)}°T` : '—'} tip="Dari konstruksi IAMSAR: B→D (m1) atau B→G (m2) pada lembar UPS" />
                <ResultBox label="Ground speed (m2)" value={offset.construction.groundSpeedKts ? `${offset.construction.groundSpeedKts.toFixed(1)} kt` : '—'} tip="Panjang B→G pada konstruksi metode 2 = GS intercept" />
                <ResultBox label="Total waktu (grafis)" value={offset.construction.timeMin ? `${offset.construction.timeMin.toFixed(1)} min` : '—'} tip="m2 = en-route (B→H) + closure lead (B→C) — IAMSAR meminta dijumlahkan; m1 = BD/TAS" />
                <ResultBox label="Solver 2D (APP-DERIVED)" value={offset.solver.timeMin !== null ? `${offset.solver.timeMin.toFixed(2)} min` : 'tidak mungkin'} tip="Verifikasi silang |r+(vb−w)t| = Va·t — turunan aplikasi, bukan persamaan tercetak IAMSAR" />
                <ResultBox label="Course solver" value={offset.solver.interceptCourseDeg !== null ? `${offset.solver.interceptCourseDeg.toFixed(1)}°T` : '—'} tip="Bearing SRU→posisi intercept dari solver 2D (APP-DERIVED)" />
                <ResultBox label="Jarak SRU" value={offset.solver.distSruNm !== null ? `${offset.solver.distSruNm.toFixed(2)} NM` : '—'} tip="Va × t solver — bandingkan dengan pengukuran BD/BH di UPS" />
                <ResultBox label="Selisih grafis vs solver" value={offset.construction.timeMin && offset.solver.timeMin !== null ? `${(offset.construction.timeMin - offset.solver.timeMin).toFixed(2)} min` : '—'} tip="Panduan §17: selisih di atas toleransi harus TAMPIL, bukan disembunyikan" />
              </div>
            )}
            {st.method === 'head-on' && headOn.ok && (
              <div className="grid gap-1.5 sm:grid-cols-2 lg:grid-cols-4">
                <ResultBox label="Separation" value={`${headOn.separationNm?.toFixed(2)} NM`} tip="Jarak awal A-B pada waktu simultan — ukur UPS atau geodesik WGS-84 (contoh IAMSAR 25 NM)" />
                <ResultBox label="Closure speed" value={`${headOn.closureKts?.toFixed(1)} kt`} tip="GS_SRU + GS_Target — rumus hitung cepat head-on (hlm. 19-2)" />
                <ResultBox label="Time to intercept" value={`${headOn.timeHours?.toFixed(4)} h = ${headOn.timeMin?.toFixed(1)} min`} tip="Separation / Closure (contoh IAMSAR: 25/20 = 1.25 h = 75 min)" />
                <ResultBox label="ETA intercept" value={headOn.etaText ?? '—'} tip="Waktu acuan + time to intercept (contoh IAMSAR: 0900 + 75 menit = 1015)" />
                <ResultBox label="Jarak target" value={`${headOn.distTargetNm?.toFixed(2)} NM`} tip="GS_target × t (contoh IAMSAR: 8 × 1.25 = 10 NM — A bergerak sampai P)" />
                <ResultBox label="Jarak SRU" value={`${headOn.distSruNm?.toFixed(2)} NM`} tip="GS_SRU × t (contoh IAMSAR: 12 × 1.25 = 15 NM — B bergerak sampai P)" />
              </div>
            )}
            {st.method === 'overtaking' && overtaking.ok && (
              <div className="grid gap-1.5 sm:grid-cols-2 lg:grid-cols-4">
                <ResultBox label="Gap awal" value={`${overtaking.gapNm?.toFixed(2)} NM`} tip="Jarak sepanjang track antara posisi simultan SRU (belakang) dan target" />
                <ResultBox label="Closure speed" value={`${overtaking.closureKts?.toFixed(1)} kt`} tip="GS_SRU − GS_Target — rumus overtaking same-track (hlm. 19-3/19-4)" />
                <ResultBox label="Time to intercept" value={`${overtaking.timeHours?.toFixed(4)} h = ${overtaking.timeMin?.toFixed(1)} min`} tip="Gap / Closure (contoh §5: 30/60 = 0.5 h = 30 min)" />
                <ResultBox label="Jarak target / SRU" value={`${overtaking.distTargetNm?.toFixed(1)} / ${overtaking.distSruNm?.toFixed(1)} NM`} tip="GS × t masing-masing craft (contoh §5: 90 NM & 120 NM; check gap teratasi = 30 NM)" />
              </div>
            )}
            {('trace' in activeResult && activeResult.trace.length > 0) && (
              <details className="rounded-lg border border-slate-200 bg-white" open>
                <summary className="cursor-pointer px-2.5 py-1.5 text-[11px] font-bold text-slate-700">Langkah substitusi (tooltip provenance: hover tiap baris)</summary>
                <div className="space-y-1.5 px-2.5 pb-2.5">
                  {(activeResult as { trace: Array<{ label: string; expr: string; provenance: string }> }).trace.map((s, i) => (
                    <TraceRow key={`${s.label}-${i}`} {...s} />
                  ))}
                </div>
              </details>
            )}
          </div>

          {/* Escort plan */}
          <div className="rounded-lg border border-emerald-200 bg-emerald-50/40 p-3">
            <p className="mb-2 flex items-center gap-1.5 text-xs font-bold text-emerald-800"><Route className="h-3.5 w-3.5" /> Escort plan — rute, ETA terpisah &amp; fuel (panduan §8-9)</p>
            <p className="mb-2 text-[10px] leading-relaxed text-emerald-700">
              Nearest ≠ adequate — periksa runway/surface/approach/weather/NOTAM; pilihan akhir aerodrome dikonfirmasi SMC/pilot/ATC.
              Bantuan escort (hlm. 19-1): navigasi/komunikasi, pemeriksaan visual, saran ditching, penerangan, equipment, koordinasi rescue.
              Setelah kontak visual: posisi normal interceptor sedikit di atas, di belakang, di KIRI target (hlm. 19-8 — guidance referensi).
            </p>
            <div className="grid gap-2 md:grid-cols-3">
              {legs.map((leg, i) => (
                <div key={i} className="flex items-end gap-1.5 rounded border border-emerald-200 bg-white px-2 py-1.5">
                  <label className="flex-1"><span className="text-[10px] font-semibold text-slate-500">Leg {i + 1}</span>
                    <input type="text" value={leg.name} onChange={(e) => setLegs((prev) => prev.map((l, j) => j === i ? { ...l, name: e.target.value } : l))} className="mt-0.5 w-full rounded border border-slate-300 px-1.5 py-1 text-xs" /></label>
                  <label className="w-20"><span className="text-[10px] font-semibold text-slate-500">NM</span>
                    <input type="text" value={leg.distNm} onChange={(e) => setLegs((prev) => prev.map((l, j) => j === i ? { ...l, distNm: e.target.value } : l))} className="mt-0.5 w-full rounded border border-slate-300 px-1.5 py-1 font-mono text-xs" /></label>
                  <label className="w-20"><span className="text-[10px] font-semibold text-slate-500">GS kt</span>
                    <input type="text" value={leg.gsKts} onChange={(e) => setLegs((prev) => prev.map((l, j) => j === i ? { ...l, gsKts: e.target.value } : l))} className="mt-0.5 w-full rounded border border-slate-300 px-1.5 py-1 font-mono text-xs" /></label>
                  {legs.length > 1 && <button type="button" onClick={() => setLegs((prev) => prev.filter((_, j) => j !== i))} className="text-[10px] font-bold text-rose-600">hapus</button>}
                </div>
              ))}
              <button type="button" onClick={() => setLegs((prev) => [...prev, { name: `Leg ${prev.length + 1}`, distNm: '', gsKts: '' }])} className="h-fit rounded border border-emerald-300 bg-white px-2 py-1.5 text-[11px] font-bold text-emerald-700 hover:bg-emerald-50">+ tambah leg</button>
            </div>
            <div className="mt-2 grid grid-cols-2 gap-2 md:grid-cols-4">
              <Field label="Leg utama — jarak (NM)" value={st.escortLegDist} onChange={upd('escortLegDist')} tip="D_escort = jumlah seluruh leg distance pada rute escort yang dipilih (panduan §9)." />
              <Field label="Leg utama — GS (kt)" value={st.escortLegGs} onChange={upd('escortLegGs')} tip="GS per leg sesuai track/wind/altitude — jangan satu GS rata-rata bila kondisi berubah signifikan." />
              <Field label="Fuel target — usable / burn / reserve" value={`${st.fuelTargetUsable} / ${st.fuelTargetBurn} / ${st.fuelTargetReserve}`} onChange={(v) => { const [a, b, c] = v.split('/'); upd('fuelTargetUsable')(a?.trim() ?? ''); upd('fuelTargetBurn')(b?.trim() ?? ''); upd('fuelTargetReserve')(c?.trim() ?? ''); }} tip="Fuel quantity actual yang dapat dipakai (bukan tank nominal) / burn rate per fase (AFM/POH) / reserve dari aturan berwenang — format: usable/burn/reserve." />
              <Field label="Fuel SRU — usable / burn / reserve" value={`${st.fuelSruUsable} / ${st.fuelSruBurn} / ${st.fuelSruReserve}`} onChange={(v) => { const [a, b, c] = v.split('/'); upd('fuelSruUsable')(a?.trim() ?? ''); upd('fuelSruBurn')(b?.trim() ?? ''); upd('fuelSruReserve')(c?.trim() ?? ''); }} tip="Format: usable/burn/reserve — reserve WAJIB dari regulasi/SOP, bukan default software." />
            </div>
            {escortPlan.ok && (
              <div className="mt-2 grid gap-1.5 sm:grid-cols-2 lg:grid-cols-5">
                <ResultBox label="D_escort / Time" value={`${escortPlan.escortDistNm?.toFixed(1)} NM / ${escortPlan.escortTimeMin?.toFixed(0)} min`} tip="Σ leg distance / Σ(D/GS×60) — aritmetika perencanaan §9" />
                <ResultBox label="ETA destination" value={escortPlan.targetEtaText ?? '—'} tip={`refTime + intercept ${interceptMin?.toFixed(0) ?? 0} min + escort — ETA target & SRU dihitung TERPISAH dari GS/rute masing-masing`} />
                <ResultBox label="Fuel target" value={escortPlan.targetFuel ? `remaining ${escortPlan.targetFuel.remaining.toFixed(0)} ${st.fuelUnit} · margin ${escortPlan.targetFuel.margin?.toFixed(0) ?? '—'}` : '—'} tip="Fuel_remaining = usable − Σ(burn×time); Reserve_margin = remaining − reserve (panduan §9)" />
                <ResultBox label="Fuel SRU" value={escortPlan.sruFuel ? `remaining ${escortPlan.sruFuel.remaining.toFixed(0)} ${st.fuelUnit} · margin ${escortPlan.sruFuel.margin?.toFixed(0) ?? '—'}` : '—'} tip="Dua ETA & dua fuel state TERPISAH — jangan tampil seolah kedua pesawat sama" />
                <ResultBox label="Reserve status" value={escortPlan.targetFuel?.reserveFail || escortPlan.sruFuel?.reserveFail ? 'GAGAL — peringatan operasional' : 'OK'} tip="§17: fuel di bawah reserve → peringatan operasional, BUKAN status hijau/valid; tidak dioverride AI" />
              </div>
            )}
            {!escortPlan.ok && escortPlan.error && (
              <div className="mt-2 rounded border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] text-slate-600">{escortPlan.error}</div>
            )}
          </div>

          <div className="flex items-start gap-2 rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-[11px] text-slate-600">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <p>
              Resultan perhitungan digambar ke UPS di bawah sebagai vektor berlabel (A, B, X/Y/W/D, C/D/F/G/H, P/F, T/O, M —
              legenda mengikuti disiplin label panduan §15). Semua garis bantu tersimpan sebagai geometri berlabel, bukan gambar statis.
            </p>
          </div>
        </CardContent>
      </Card>

      {/* UPS dengan vektor hasil escort */}
      <IamsarUpsSheet
        title="UPS — Escort & Intercept (Sec. 19) — vektor hasil perhitungan"
        externalPoints={plot.points as EscortPlotPoint[]}
        externalSegs={plot.segs}
        externalCenter={upsCenter}
        showDefaultLkp={false}
      />
    </div>
  );
}

function ResultBox({ label, value, tip }: { label: string; value: string; tip: string }) {
  return (
    <ProvenanceTip spec={{ kind: 'number', title: label, text: tip }}>
      <div className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 hover:border-sky-300">
        <div className="text-[10px] font-semibold text-slate-500">{label}</div>
        <div className="font-mono text-xs font-bold text-slate-800">{value || '—'}</div>
      </div>
    </ProvenanceTip>
  );
}
