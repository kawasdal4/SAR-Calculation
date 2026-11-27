'use client';

/**
 * W3 — PANEL POLA & PLOTTING IAMSAR (tab `search-pattern`): pola geometrik
 * VS/SS/PS/CS/CSC (Vol II §5.5) + track line TSR/TSN (§5.6) + scene SVG
 * (points/tracks/area). Pola W1/W2: state mandiri
 * (localStorage `sar.iamsar.pattern.v1`), badge provenance, snapshot/stale.
 */

import { useEffect, useMemo, useState } from 'react';
import { ClipboardCheck, Compass, RotateCcw } from 'lucide-react';
import {
  computeIamsarPattern,
  iamsarLkpDatumBearing,
  IAMSAR_PATTERN_STORAGE_KEY,
  IAMSAR_PATTERN_CLEAN_INPUTS,
  PATTERN_EDITION,
  type GeometricCode,
  type IamsarPatternInputs,
} from '@/lib/sar/iamsarPatternState';
import { useIamsarFormStoreLive } from '@/lib/sar/useIamsarFormStoreLive';
import { ws1Staleness, type Ws1Snapshot } from '@/lib/sar/iamsarWs1State';
import { IamsarEditionLine, ProvenanceBadge, StaleBadge } from './ProvenanceBadges';
import IamsarSceneSvg from './IamsarSceneSvg';
import IamsarTabLink from './iamsar/IamsarTabLink';
import { cn } from '@/lib/utils';

// Kode pola memakai ISTILAH ASLI IAMSAR Manual Vol II §5.5 (tidak diterjemahkan).
const CODE_LABELS: Record<GeometricCode, string> = {
  VS: 'VS — Sector search',
  SS: 'SS — Expanding square search',
  PS: 'PS — Parallel sweep search',
  CS: 'CS — Creeping line search',
  CSC: 'CSC — Creeping line search, coordinated',
};

interface PersistedState {
  inputs: IamsarPatternInputs;
  snapshot: Ws1Snapshot | null;
}

// Fallback kondisi BERSIH (permintaan operator): koordinat '-', angka '0',
// kode pola belum dipilih — TANPA contoh kerja PS 30×12 @ 3.55N 127.35E.
function loadPersisted(): PersistedState {
  if (typeof window === 'undefined') return { inputs: IAMSAR_PATTERN_CLEAN_INPUTS, snapshot: null };
  try {
    const raw = window.localStorage.getItem(IAMSAR_PATTERN_STORAGE_KEY);
    if (!raw) return { inputs: IAMSAR_PATTERN_CLEAN_INPUTS, snapshot: null };
    const parsed = JSON.parse(raw) as Partial<PersistedState>;
    if (!parsed || typeof parsed !== 'object' || !parsed.inputs) {
      return { inputs: IAMSAR_PATTERN_CLEAN_INPUTS, snapshot: null };
    }
    return { inputs: parsed.inputs, snapshot: parsed.snapshot ?? null };
  } catch {
    return { inputs: IAMSAR_PATTERN_CLEAN_INPUTS, snapshot: null };
  }
}

export default function IamsarPatternWorksheet() {
  const [{ inputs, snapshot }, setState] = useState<PersistedState>(loadPersisted);
  // Store form IAMSAR live — sumber arah LKP → Datum (worksheet Datum WS 1).
  const { store: formStore, results: formResults } = useIamsarFormStoreLive();
  const lkpDatum = useMemo(
    () => iamsarLkpDatumBearing(formStore, formResults),
    [formStore, formResults],
  );

  useEffect(() => {
    try {
      window.localStorage.setItem(IAMSAR_PATTERN_STORAGE_KEY, JSON.stringify({ inputs, snapshot }));
      // Broadcast untuk overlay pola pada kontainer media (Peta Laut/Darat/
      // ONC menggambar leg pola dari state yang SAMA — satu sumber).
      window.dispatchEvent(new CustomEvent('sar:iamsar-pattern-changed'));
    } catch {
      /* storage penuh / diblokir — panel tetap berjalan tanpa persist */
    }
  }, [inputs, snapshot]);

  useEffect(() => {
    const onDecisionUpdate = (event: Event) => {
      const nextInputs = (event as CustomEvent<IamsarPatternInputs>).detail;
      if (!nextInputs) return;
      setState({ inputs: nextInputs, snapshot: null });
    };
    window.addEventListener('sar:iamsar-pattern-input-updated', onDecisionUpdate);
    return () => window.removeEventListener('sar:iamsar-pattern-input-updated', onDecisionUpdate);
  }, []);

  const inputsKey = useMemo(() => JSON.stringify(inputs), [inputs]);
  const computed = useMemo(() => computeIamsarPattern(inputs), [inputs]);
  const staleness = ws1Staleness(snapshot, inputsKey);

  const set = <K extends keyof IamsarPatternInputs>(field: K, value: IamsarPatternInputs[K]) =>
    setState((prev) => ({ ...prev, inputs: { ...prev.inputs, [field]: value } }));

  const inputCls = 'w-full rounded-md border border-slate-300 bg-white px-2 py-1 text-[10px] font-mono focus:border-emerald-500 focus:outline-none';
  const selectCls = cn(inputCls, 'font-sans');

  const field = (label: string, key: keyof IamsarPatternInputs) => (
    <label className="block">
      <span className="text-[10px] font-semibold text-slate-500">{label}</span>
      <input
        type="text"
        inputMode="decimal"
        value={inputs[key] as string}
        onChange={(e) => set(key, e.target.value as IamsarPatternInputs[typeof key])}
        className={inputCls}
      />
    </label>
  );

  /** Permintaan operator: kemiringan pola = arah titik LKP (worksheet Datum)
   *  menuju Titik Datum — sekali klik mengambil datum + orientasi dari rantai. */
  const applyLkpDatumBearing = () => {
    if (lkpDatum.bearingDegT === null || !lkpDatum.datum) return;
    const b = lkpDatum.bearingDegT.toFixed(1).replace(/\.0$/, '');
    const fmtDeg = (v: number) => String(Number(v.toFixed(5)));
    setState((prev) => ({
      ...prev,
      inputs: {
        ...prev.inputs,
        orientationDeg: b,
        lat: fmtDeg(lkpDatum.datum!.lat),
        lng: fmtDeg(lkpDatum.datum!.lng),
      },
    }));
  };

  return (
    <div className="rounded-xl border border-slate-300 bg-white shadow-sm overflow-hidden" key="iamsar-pattern">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-3">
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-2.5 py-1 text-[10px] font-bold text-white">
            IAMSAR · POLA
          </span>
          <span className="text-[10px] font-bold text-slate-800">
            Search Pattern &amp; Plotting — §5.5/§5.6 (VS/SS/PS/CS/CSC + TSR/TSN)
          </span>
        </div>
        <IamsarEditionLine source={PATTERN_EDITION} />
      </div>

      <div className="grid gap-3 p-4 lg:grid-cols-2">
        {/* INPUT */}
        <div className="space-y-3">
          <div className="rounded-lg border border-slate-200 bg-slate-50/60 px-3 py-2.5">
            <div className="flex items-center gap-1.5">
              <h3 className="text-[10px] font-extrabold uppercase tracking-wide text-slate-700">
                Datum &amp; sumber geometri
              </h3>
              <ProvenanceBadge status="VERIFIED" source="§5.5/§5.6" />
            </div>
            <div className="mt-2 grid grid-cols-2 gap-2">
              {field('Datum latitude', 'lat')}
              {field('Datum longitude', 'lng')}
              <label className="block">
                <span className="text-[10px] font-semibold text-slate-500">Sumber</span>
                <select
                  value={inputs.mode}
                  onChange={(e) => set('mode', e.target.value as 'pattern' | 'trackline')}
                  className={selectCls}
                >
                  <option value="pattern">Planned pattern (geometric)</option>
                  <option value="trackline">Track line (TSR/TSN)</option>
                </select>
              </label>
              {inputs.mode === 'pattern' ? (
                <label className="block">
                  <span className="text-[10px] font-semibold text-slate-500">Pattern code</span>
                  <select
                    value={inputs.code}
                    onChange={(e) => set('code', e.target.value as GeometricCode)}
                    className={selectCls}
                  >
                    {(Object.keys(CODE_LABELS) as GeometricCode[]).map((k) => (
                      <option key={k} value={k}>
                        {CODE_LABELS[k]}
                      </option>
                    ))}
                  </select>
                </label>
              ) : (
                <label className="block">
                  <span className="text-[10px] font-semibold text-slate-500">Track line variant</span>
                  <select
                    value={inputs.variant}
                    onChange={(e) => set('variant', e.target.value as 'TSR' | 'TSN')}
                    className={selectCls}
                  >
                    <option value="TSR">TSR — track line return (½S)</option>
                    <option value="TSN">TSN — track line non-return (S)</option>
                  </select>
                </label>
              )}
              {field('Track spacing S (NM)', 'trackSpacingNm')}
              {field('Search speed (kts)', 'speedKts')}
            </div>
          </div>

          {inputs.mode === 'pattern' ? (
            <div className="rounded-lg border border-slate-200 bg-slate-50/60 px-3 py-2.5">
              <div className="flex items-center gap-1.5">
                <h3 className="text-[10px] font-extrabold uppercase tracking-wide text-slate-700">
                  Parameter geometrik ({inputs.code})
                </h3>
                <ProvenanceBadge status="VERIFIED" source={PATTERN_EDITION} />
              </div>
              <div className="mt-2 grid grid-cols-3 gap-2">
                <label className="block">
                  <span className="text-[10px] font-semibold text-slate-500">Orientation (°)</span>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={inputs.orientationDeg}
                    onChange={(e) => set('orientationDeg', e.target.value)}
                    className={inputCls}
                  />
                </label>
                {inputs.code !== 'VS' && field(inputs.code === 'SS' ? 'Side (NM)' : 'Length L (NM)', 'lengthNm')}
                {(inputs.code === 'PS' || inputs.code === 'CS' || inputs.code === 'CSC') &&
                  field('Width W (NM)', 'widthNm')}
                {inputs.code === 'VS' && field('Sector angle (°)', 'sectorAngleDeg')}
                {inputs.code === 'VS' && field('Leg length (NM)', 'sectorLegLengthNm')}
                {inputs.code === 'VS' && field('Leg count (≥3)', 'sectorLegCount')}
                {(inputs.code === 'SS' || inputs.code === 'VS') && (
                  <label className="block">
                    <span className="text-[10px] font-semibold text-slate-500">Turn direction</span>
                    <select
                      value={inputs.turnDirection}
                      onChange={(e) => set('turnDirection', e.target.value as 'right' | 'left')}
                      className={selectCls}
                    >
                      <option value="right">Right</option>
                      <option value="left">Left</option>
                    </select>
                  </label>
                )}
              </div>
              {/* Arah LKP → Datum (permintaan operator): kemiringan pola
                  disamakan dengan arah LKP worksheet Datum → Titik Datum. */}
              <div className="mt-2 flex flex-wrap items-center gap-2 rounded-md border border-violet-200 bg-violet-50/70 px-2.5 py-2 text-[10px] text-violet-900">
                <Compass className="h-3.5 w-3.5 shrink-0" aria-hidden />
                {lkpDatum.bearingDegT !== null && lkpDatum.datum ? (
                  <>
                    <span>
                      Arah LKP → Titik Datum (worksheet Datum WS 1): <b>{lkpDatum.bearingDegT.toFixed(1)}°T</b> — {lkpDatum.distanceNm?.toFixed(1)} NM
                    </span>
                    <button
                      type="button"
                      onClick={applyLkpDatumBearing}
                      className="rounded border border-violet-300 bg-white px-2 py-1 text-[10px] font-bold text-violet-800 hover:bg-violet-100"
                      title="Isi datum & orientasi pola dari arah LKP → Titik Datum worksheet Datum"
                    >
                      Samakan arah &amp; datum
                    </button>
                  </>
                ) : (
                  <span>
                    Belum dapat dibaca — lengkapi LKP dan hitung datum pada worksheet Datum WS 1
                    terlebih dahulu.{' '}
                    <IamsarTabLink tab="ws1" label="Buka Worksheet Datum WS 1" />
                  </span>
                )}
              </div>
            </div>
          ) : (
            <div className="rounded-lg border border-slate-200 bg-slate-50/60 px-3 py-2.5">
              <div className="flex items-center gap-1.5">
                <h3 className="text-[10px] font-extrabold uppercase tracking-wide text-slate-700">
                  Track line (jalur pesawat/kapal hilang)
                </h3>
                <ProvenanceBadge status="VERIFIED" source="§5.6 TSR/TSN" />
              </div>
              <div className="mt-2 grid grid-cols-2 gap-2">
                {field('Track start latitude', 'tlLatStart')}
                {field('Track start longitude', 'tlLngStart')}
                {field('Track end latitude', 'tlLatEnd')}
                {field('Track end longitude', 'tlLngEnd')}
                <label className="block">
                  <span className="text-[10px] font-semibold text-slate-500">Offset side</span>
                  <select
                    value={inputs.side}
                    onChange={(e) => set('side', e.target.value as 'right' | 'left')}
                    className={selectCls}
                  >
                    <option value="right">Right of track</option>
                    <option value="left">Left of track</option>
                  </select>
                </label>
              </div>
            </div>
          )}
        </div>

        {/* HASIL */}
        <div className="space-y-3">
          <div
            className={cn(
              'rounded-lg border px-3 py-2.5',
              staleness === 'stale' ? 'border-red-300 bg-red-50/60' : 'border-emerald-300 bg-emerald-50/60',
            )}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <h3 className="text-[10px] font-extrabold uppercase tracking-wide text-slate-700">
                  Pattern result
                </h3>
                <ProvenanceBadge status="DERIVED" source="engine §5.5/§5.6" />
                <StaleBadge state={staleness} />
              </div>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  disabled={!computed.result}
                  onClick={() =>
                    computed.result &&
                    setState((prev) => ({
                      ...prev,
                      snapshot: { inputsKey, result: JSON.stringify(computed.result), at: Date.now() },
                    }))
                  }
                  className="flex items-center gap-1 text-[10px] font-bold bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white px-2 py-1 rounded transition-colors"
                >
                  <ClipboardCheck className="h-3 w-3" /> Sahkan snapshot
                </button>
                {snapshot && (
                  <button
                    type="button"
                    onClick={() => setState((prev) => ({ ...prev, snapshot: null }))}
                    className="flex items-center gap-1 text-[10px] font-bold bg-slate-600 hover:bg-slate-500 text-white px-2 py-1 rounded transition-colors"
                  >
                    <RotateCcw className="h-3 w-3" /> Hitung ulang
                  </button>
                )}
              </div>
            </div>
            {computed.error ? (
              <p className="mt-2 text-[10px] text-red-700">{computed.error}</p>
            ) : computed.result ? (
              <div className="mt-2 grid grid-cols-2 gap-x-2 font-mono text-[10px] text-slate-800">
                <span>Pattern</span><span className="text-right">{computed.result.code} — {computed.result.name}</span>
                <span>CSP</span>
                <span className="text-right">{computed.result.csp.lat.toFixed(4)}, {computed.result.csp.lng.toFixed(4)}</span>
                <span>Exit</span>
                <span className="text-right">{computed.result.exitPoint.lat.toFixed(4)}, {computed.result.exitPoint.lng.toFixed(4)}</span>
                <span>Waypoints</span><span className="text-right">{computed.result.waypoints.length}</span>
                <span className="font-bold">Total jalur</span>
                <span className="text-right font-bold">{computed.result.totalDistanceNm.toFixed(2)} NM</span>
                <span>Estimasi durasi</span>
                <span className="text-right">{computed.result.estimatedHours.toFixed(2)} jam</span>
                <span className="col-span-2 mt-1 font-sans text-[10px] text-slate-500">
                  {computed.result.description}
                </span>
              </div>
            ) : null}
          </div>

          {computed.scene ? (
            <IamsarSceneSvg scene={computed.scene} />
          ) : null}

          <div className="rounded-lg border border-sky-200 bg-sky-50/70 px-3 py-2.5 text-[10px] leading-relaxed text-slate-600">
            <b className="text-slate-800">Catatan penggunaan:</b> pola geometrik mengikuti
            engine §5.5 (waypoint/CSP/exit persis); track line TSR/TSN offset ½S/S terhadap
            jalur. Plot = scene engine (datum, area, waypoints, CSP–exit), north-up
            equirectangular lokal. State panel mandiri
            (<code className="font-mono">sar.iamsar.pattern.v1</code>) — pemisahan §5b.
          </div>
        </div>
      </div>
    </div>
  );
}
