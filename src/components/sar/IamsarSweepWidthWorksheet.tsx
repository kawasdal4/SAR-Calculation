'use client';

/**
 * W2 — PANEL WS 2 MARITIME IAMSAR (tab `ws2`): sweep width (Tabel N-4/N-7),
 * upaya & coverage (App. L baris 1–8) dan alokasi/optimal (App. L baris
 * 9–16). Pola W1: state mandiri (localStorage `sar.iamsar.ws2.v1`), badge
 * provenance per kelompok, snapshot/stale (6B).
 *
 * Rantai hulu→hilir WS 1 → WS 2: bila WS 1 punya snapshot disahkan, nilai
 * E dan DD dibawa read-only ke default alokasi (diberi label sumbernya).
 */

import { useEffect, useMemo, useState } from 'react';
import { ClipboardCheck, RotateCcw, Link2 } from 'lucide-react';
import {
  computeWs2Results,
  IAMSAR_WS2_CLEAN_INPUTS,
  readWs1CarryContext,
  type IamsarWs2Inputs,
  type Ws1CarryContext,
} from '@/lib/sar/iamsarWs2State';
import { ws1Staleness, type Ws1Snapshot } from '@/lib/sar/iamsarWs1State';
import type { MarineObjectN4, WeatherBandN7 } from '@/methods/iamsar/sweepWidthN';
import type { DatumKindEffort } from '@/methods/iamsar/podEffort';
import { IamsarEditionLine, ProvenanceBadge, StaleBadge } from './ProvenanceBadges';
import { cn } from '@/lib/utils';
import { loadIamsarFormStore, saveIamsarFormStore, withIamsarStoreEdited } from '@/lib/sar/iamsarFormState';
import { IAMSAR_WS2_SEARCH_OBJECT_EVENT, IAMSAR_WS2_STORAGE_KEY, mapIamsarSearchObjectToWs2 } from '@/lib/sar/iamsarWs2State';

const STORAGE_KEY = IAMSAR_WS2_STORAGE_KEY;

// Label memakai ISTILAH ASLI IAMSAR Manual (Table N-4, tidak diterjemahkan).
const OBJECT_LABELS: Record<MarineObjectN4, string> = {
  'piw': 'Person in water (PIW)',
  'liferaft-4': '4-person liferaft',
  'liferaft-6': '6-person liferaft',
  'liferaft-15': '15-person liferaft',
  'liferaft-25': '25-person liferaft',
  'boat-lt5m': 'Boat <5 m (17 ft)',
  'boat-7m': 'Boat 7 m (23 ft)',
  'boat-12m': 'Boat 12 m (40 ft)',
  'boat-24m': 'Boat 24 m (79 ft)',
};

interface PersistedState {
  inputs: IamsarWs2Inputs;
  snapshot: Ws1Snapshot | null;
}

function loadPersisted(carry: Ws1CarryContext | null): PersistedState {
  // Fallback kondisi BERSIH (permintaan operator): angka '0', katalog kosong —
  // konteks WS 1 yang terbawa (E/DD hasil engine) tetap diisi bila ada.
  const defaults = carry
    ? { ...IAMSAR_WS2_CLEAN_INPUTS, eTotalNm: carry.eNm.toFixed(3), divergenceNm: carry.ddNm.toFixed(2) }
    : IAMSAR_WS2_CLEAN_INPUTS;
  if (typeof window === 'undefined') return { inputs: defaults, snapshot: null };
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const sharedObject = mapIamsarSearchObjectToWs2(loadIamsarFormStore().values['id.searchObject'] ?? '');
      return { inputs: sharedObject ? { ...defaults, object: sharedObject } : defaults, snapshot: null };
    }
    const parsed = JSON.parse(raw) as Partial<PersistedState>;
    if (!parsed || typeof parsed !== 'object' || !parsed.inputs) {
      return { inputs: defaults, snapshot: null };
    }
    const storedObject = parsed.inputs.object;
    const sharedObject = mapIamsarSearchObjectToWs2(loadIamsarFormStore().values['id.searchObject'] ?? '');
    return {
      inputs: { ...parsed.inputs, object: storedObject || sharedObject || '' as MarineObjectN4 },
      snapshot: parsed.snapshot ?? null,
    };
  } catch {
    return { inputs: defaults, snapshot: null };
  }
}

export default function IamsarSweepWidthWorksheet() {
  // Rantai WS 1 → WS 2: snapshot WS 1 dibaca sekali saat mount (read-only).
  const [carry] = useState<Ws1CarryContext | null>(() => {
    if (typeof window === 'undefined') return null;
    return readWs1CarryContext(window.localStorage);
  });
  const [{ inputs, snapshot }, setState] = useState<PersistedState>(() => loadPersisted(carry));

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ inputs, snapshot }));
    } catch {
      /* storage penuh / diblokir — panel tetap berjalan tanpa persist */
    }
  }, [inputs, snapshot]);

  useEffect(() => {
    const syncObject = (event: Event) => {
      const object = (event as CustomEvent<{ object?: MarineObjectN4 | '' }>).detail?.object;
      if (object === undefined) return;
      setState((prev) => ({ ...prev, inputs: { ...prev.inputs, object } }));
    };
    window.addEventListener(IAMSAR_WS2_SEARCH_OBJECT_EVENT, syncObject);
    return () => window.removeEventListener(IAMSAR_WS2_SEARCH_OBJECT_EVENT, syncObject);
  }, []);

  const inputsKey = useMemo(() => JSON.stringify(inputs), [inputs]);
  const results = useMemo(() => computeWs2Results(inputs), [inputs]);
  const staleness = ws1Staleness(snapshot, inputsKey);

  const set = <K extends keyof IamsarWs2Inputs>(field: K, value: IamsarWs2Inputs[K]) => {
    setState((prev) => ({ ...prev, inputs: { ...prev.inputs, [field]: value } }));
    if (field === 'object') {
      const store = loadIamsarFormStore();
      const values = { ...store.values };
      const aiFilled = { ...(store.aiFilled ?? {}) };
      if (value) values['id.searchObject'] = OBJECT_LABELS[value as MarineObjectN4];
      else delete values['id.searchObject'];
      delete aiFilled['id.searchObject'];
      saveIamsarFormStore(withIamsarStoreEdited({ ...store, values, aiFilled }));
    }
  };

  const inputCls = 'w-full rounded-md border border-slate-300 bg-white px-2 py-1 text-[10px] font-mono focus:border-emerald-500 focus:outline-none';

  const field = (label: string, key: keyof IamsarWs2Inputs) => (
    <label className="block">
      <span className="text-[10px] font-semibold text-slate-500">{label}</span>
      <input
        type="text"
        inputMode="decimal"
        value={inputs[key] as string}
        onChange={(e) => set(key, e.target.value as IamsarWs2Inputs[typeof key])}
        className={inputCls}
      />
    </label>
  );

  const select = <K extends keyof IamsarWs2Inputs>(label: string, key: K, options: Array<{ value: IamsarWs2Inputs[K]; label: string }>) => (
    <label className="block">
      <span className="text-[10px] font-semibold text-slate-500">{label}</span>
      <select
        value={inputs[key] as string}
        onChange={(e) => set(key, e.target.value as IamsarWs2Inputs[K])}
        className={cn(inputCls, 'font-sans')}
      >
        {options.map((o) => (
          <option key={String(o.value)} value={String(o.value)}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );

  const numOr = (v: number | null | undefined, digits = 2, suffix = '') =>
    v === null || v === undefined ? '—' : `${v.toFixed(digits)}${suffix}`;

  return (
    <div className="rounded-xl border border-slate-300 bg-white shadow-sm overflow-hidden" key="iamsar-ws2">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-3">
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-2.5 py-1 text-[10px] font-bold text-white">
            IAMSAR · WS 2
          </span>
          <span className="text-[10px] font-bold text-slate-800">
            Sweep Width &amp; Search Effort — Tabel N-4/N-7 + App. L
          </span>
        </div>
        <IamsarEditionLine source="Vol II App. N + App. L" />
      </div>

      {carry && (
        <div className="flex items-center gap-1.5 border-b border-sky-200 bg-sky-50 px-4 py-1.5 text-[10px] text-slate-600">
          <Link2 className="h-3 w-3 text-sky-600" />
          E = {carry.eNm.toFixed(2)} NM &amp; DD = {carry.ddNm.toFixed(2)} NM terbawa dari
          snapshot WS 1 (disahkan {new Date(carry.at).toLocaleString()}) — read-only,
          boleh dioverride di bawah.
        </div>
      )}

      <div className="grid gap-3 p-4 lg:grid-cols-3">
        {/* KARTU 1 — SWEEP WIDTH */}
        <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50/60 px-3 py-2.5">
          <div className="flex items-center gap-1.5">
            <h3 className="text-[10px] font-extrabold uppercase tracking-wide text-slate-700">
              Sweep width (N-4 × N-7)
            </h3>
            <ProvenanceBadge status="VERIFIED" source="N-4/N-7" />
          </div>
          <div className="grid grid-cols-2 gap-2">
            {select('Search object (N-4)', 'object', [
              { value: '' as MarineObjectN4, label: 'Select search object…' },
              ...(Object.keys(OBJECT_LABELS) as MarineObjectN4[]).map((k) => ({ value: k, label: OBJECT_LABELS[k] })),
            ])}
            {field('Visibility (NM)', 'visibilityNm')}
            {select('Weather (N-7)', 'weather', [
              { value: 'calm' as WeatherBandN7, label: 'Calm — winds ≤15 kts / seas ≤3 ft' },
              { value: 'moderate' as WeatherBandN7, label: 'Moderate — winds 15–25 kts / seas 3–5 ft' },
              { value: 'severe' as WeatherBandN7, label: 'Severe — winds >25 kts / seas >5 ft' },
            ])}
            <label className="flex items-end gap-1.5 pb-1">
              <input
                type="checkbox"
                checked={inputs.fatigue}
                onChange={(e) => set('fatigue', e.target.checked)}
                className="h-3.5 w-3.5 accent-emerald-600"
              />
              <span className="text-[10px] font-semibold text-slate-600">Fatigue correction factor (ff 0.9)</span>
            </label>
          </div>
          {results ? (
            <div className="grid grid-cols-2 gap-x-2 font-mono text-[10px] text-slate-800">
              <span>Wu (N-4)</span><span className="text-right">{results.sweep.wuNm.toFixed(2)} NM</span>
              <span>fw (N-7)</span><span className="text-right">{results.sweep.fw.toFixed(2)}</span>
              <span>ff (baris 11)</span><span className="text-right">{results.sweep.ff.toFixed(2)}</span>
              <span className="font-bold">W koreksi</span>
              <span className="text-right font-bold">{results.sweep.wNm.toFixed(2)} NM</span>
            </div>
          ) : (
            <p className="text-[10px] text-red-700">Visibilitas tak valid — perbaiki.</p>
          )}
        </div>

        {/* KARTU 2 — UPAYA & COVERAGE */}
        <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50/60 px-3 py-2.5">
          <div className="flex items-center gap-1.5">
            <h3 className="text-[10px] font-extrabold uppercase tracking-wide text-slate-700">
              Effort &amp; coverage (App. L 1–8)
            </h3>
            <ProvenanceBadge status="VERIFIED" source="App. L" />
          </div>
          <div className="grid grid-cols-2 gap-2">
            {field('Search speed (kts)', 'speedKts')}
            {field('Track spacing S (NM)', 'spacingNm')}
            {field('Endurance on-scene (jam)', 'onSceneH')}
            {field('Daylight remaining (jam)', 'daylightH')}
          </div>
          {results?.effort ? (
            <div className="grid grid-cols-2 gap-x-2 font-mono text-[10px] text-slate-800">
              <span>T = 0.85 × min</span><span className="text-right">{results.effort.enduranceH.toFixed(3)} jam</span>
              <span>Z = V·T·W</span><span className="text-right">{results.effort.zNm2.toFixed(2)} NM²</span>
              <span>A = V·T·S</span><span className="text-right">{results.effort.aNm2.toFixed(2)} NM²</span>
              <span className="font-bold">C = Z/A</span>
              <span className="text-right font-bold">{results.effort.cFactor.toFixed(3)}</span>
              <span>C paralel = W/S</span><span className="text-right">{results.effort.cParallel.toFixed(3)}</span>
              <span>POD ideal @C</span>
              <span className="text-right">{results.effort.podIdeal === null ? '—' : `${(results.effort.podIdeal * 100).toFixed(1)}%`}</span>
            </div>
          ) : (
            <p className="text-[10px] text-red-700">Laju/spacing/endurance tak valid — perbaiki.</p>
          )}
        </div>

        {/* KARTU 3 — ALOKASI & OPTIMAL */}
        <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50/60 px-3 py-2.5">
          <div className="flex items-center gap-1.5">
            <h3 className="text-[10px] font-extrabold uppercase tracking-wide text-slate-700">
              Alokasi &amp; optimal (App. L 9–16)
            </h3>
            <ProvenanceBadge status="APPROX" source="Fig. N-5/N-7" />
          </div>
          <div className="grid grid-cols-2 gap-2">
            {select('Datum', 'datumKind', [
              { value: 'point' as DatumKindEffort, label: 'Point datum (leeway divergence opt.)' },
              { value: 'line' as DatumKindEffort, label: 'Line datum' },
            ])}
            {field('E total (dari WS 1)', 'eTotalNm')}
            {inputs.datumKind === 'point'
              ? field('DD leeway divergence (NM, opt.)', 'divergenceNm')
              : field('Line datum length L (NM)', 'lineLengthNm')}
            {select('Fs curve conditions (Fig. N-5..N-7)', 'conditions', [
              { value: 'ideal' as const, label: 'Ideal' },
              { value: 'normal' as const, label: 'Normal' },
            ])}
            <label className="col-span-2 block">
              <span className="text-[10px] font-semibold text-slate-500">
                Total available search effort Z (NM²), koma untuk multi-aset
              </span>
              <input
                type="text"
                value={inputs.assetEfforts}
                onChange={(e) => set('assetEfforts', e.target.value)}
                className={inputCls}
              />
            </label>
          </div>
          {results?.allocation ? (
            <div className="grid grid-cols-2 gap-x-2 font-mono text-[10px] text-slate-800">
              <span>fZ (point E² / line E×L)</span>
              <span className="text-right">{results.allocation.effortFactorNm2.toFixed(2)} NM²</span>
              <span>Total available ΣZ</span>
              <span className="text-right">{results.allocation.totalAvailableNm2.toFixed(1)} NM²</span>
              <span>ZR relatif total</span>
              <span className="text-right">{results.allocation.zrTotal.toFixed(3)}</span>
              <span>Fs optimal (graph)</span>
              <span className="text-right">{results.allocation.fsOptimal === null ? 'di luar graf' : results.allocation.fsOptimal.toFixed(2)}</span>
              <span>Ro optimal</span><span className="text-right">{numOr(results.allocation.roNm, 2, ' NM')}</span>
              <span>Ao optimal</span><span className="text-right">{numOr(results.allocation.aoNm2, 1, ' NM²')}</span>
              <span>Co = ΣZ/Ao</span><span className="text-right">{numOr(results.allocation.coOptimal, 3)}</span>
              <span>So = W/Co</span><span className="text-right">{numOr(results.allocation.soOptimalNm, 2, ' NM')}</span>
              {results.allocation.relatives.length > 1 && (
                <>
                  <span className="col-span-2 mt-1 font-sans text-[10px] font-semibold text-slate-500">
                    Aset (ZR kumulatif):
                  </span>
                  {results.allocation.relatives.map((zr, i) => (
                    <span key={i} className="col-span-2 text-right text-[10px]">
                      aset {i + 1}: ZR {zr.toFixed(3)} · kum {results.allocation!.cumulatives[i].toFixed(3)}
                    </span>
                  ))}
                </>
              )}
            </div>
          ) : (
            <p className="text-[10px] text-red-700">
              E atau daftar upaya aset tak valid — perbaiki (E &gt; 0; upaya &gt; 0, koma).
            </p>
          )}
        </div>
      </div>

      {/* Pengesahan snapshot */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50 px-4 py-2.5">
        <div className="flex items-center gap-1.5">
          <ProvenanceBadge status="DERIVED" source="engine 6D+6E" />
          <StaleBadge state={staleness} />
          {snapshot && staleness === 'snapshot' && (
            <span className="text-[10px] text-emerald-700">
              Snapshot disahkan {new Date(snapshot.at).toLocaleString()}.
            </span>
          )}
          {staleness === 'stale' && (
            <span className="text-[10px] text-red-700">
              Input berubah setelah snapshot — sahkan ulang setelah verifikasi.
            </span>
          )}
        </div>
        <div className="flex gap-1.5">
          <button
            type="button"
            disabled={!results || !results.effort}
            onClick={() =>
              results &&
              setState((prev) => ({
                ...prev,
                snapshot: { inputsKey, result: JSON.stringify(results), at: Date.now() },
              }))
            }
            title="Sahkan hasil saat ini sebagai snapshot — dasar rantai hulu→hilir panel berikutnya"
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
    </div>
  );
}
