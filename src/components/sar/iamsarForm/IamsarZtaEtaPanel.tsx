'use client';

/**
 * PANEL ETA ON-SCENE, SUNSET & DAYLIGHT HOURS REMAINING — worksheet L-1 (Zta)
 * (master prompt §7/§8/§36) + KARTU VALIDASI WDD (master prompt §22/§23).
 *
 * Sumber nilai: hasil engine results.zta (computeIamsarZta) dan store yang
 * SAMA dengan worksheet asli (layar = ekspor — panel menulis kunci store
 * `zta.*`, bukan state paralel). Precedensi b.2: ketikan operator/AI pada
 * baris L-1 SELALU menang atas derivasi; derivasi hanya mengisi kotak kosong:
 *  - OSE (baris 4) ← lembar Alokasi Aset Udara/Laut yang cocok (§6);
 *  - V cari (baris 3) ← lembar Alokasi Aset yang cocok;
 *  - ETA on-scene ← waktu keberangkatan + transit SATU ARAH (bukan total
 *    transit pergi+kembali — §7.3), dari lembar alokasi atau panel ini;
 *  - Sunset ← modul sunset NOAA (tanggal operasi + koordinat lokasi
 *    pencarian + zona waktu — §8.1);
 *  - Daylight hours remaining (baris 5) ← Sunset − ETA (dibatasi ≥ 0; §8);
 *    ETA ≥ sunset → daylight 0 + peringatan (§8.3 — tanpa search malam
 *    otomatis).
 */

import type { IamsarFormStore } from '@/lib/sar/iamsarFormState';
import { resolveZtaSunset } from '@/lib/sar/iamsarFormState';
import type { IamsarEngineResults } from '@/methods/iamsar/forms/types';
import { formatHoursHm } from '@/methods/iamsar/sunset';
import { IamsarEditionLine } from '../ProvenanceBadges';
import { AlertTriangle, Clock, Sun } from 'lucide-react';

const inputCls =
  'w-full rounded border border-slate-300 bg-white px-1.5 py-1 text-xs font-sans focus:border-emerald-500 focus:outline-none';

const num2 = (v: number | null | undefined, d = 2): string =>
  v === null || v === undefined || !Number.isFinite(v) ? '—' : v.toFixed(d);

export interface IamsarZtaEtaPanelProps {
  store: IamsarFormStore;
  results: IamsarEngineResults;
  setStore: (s: IamsarFormStore) => void;
}

export default function IamsarZtaEtaPanel({ store, results, setStore }: IamsarZtaEtaPanelProps) {
  const set = (key: string) => (value: string) =>
    setStore({ ...store, values: { ...store.values, [key]: value } });

  const datumLeft = results.datum ? results.datum.datumLeft : null;
  const sunset = resolveZtaSunset(store, datumLeft);
  const zta = results.zta;
  const columns = zta?.columns ?? [];
  const hasAnyFacility = columns.some((c) => c.allocation !== null);

  return (
    <div className="space-y-3 text-xs text-slate-700">
      <div className="flex flex-wrap items-center gap-2">
        <IamsarEditionLine source="master prompt §6/§7/§8 — OSE ← Alokasi Aset · ETA = keberangkatan + transit satu arah · Daylight = Sunset − ETA" />
      </div>

      {/* (1) Sunset lokasi pencarian — sumber tunggal seluruh kolom */}
      <div className="rounded-lg border border-slate-200 bg-white p-3">
        <div className="flex items-center gap-1.5 font-bold text-slate-800">
          <Sun className="h-3.5 w-3.5 text-amber-500" />
          Sunset di lokasi pencarian (sumber daylight — sama untuk semua fasilitas)
        </div>
        <div className="mt-2 grid gap-2 sm:grid-cols-4">
          <label className="block">
            <span className="text-[10px] font-semibold text-slate-500">Tanggal operasi</span>
            <input
              type="date"
              value={sunset.opDate}
              onChange={(e) => set('zta.opDate')(e.target.value)}
              className={inputCls}
            />
          </label>
          <label className="block">
            <span className="text-[10px] font-semibold text-slate-500">Latitude area pencarian</span>
            <input
              type="number"
              step="0.0001"
              placeholder={datumLeft ? datumLeft.lat.toFixed(4) : '-6.2000'}
              value={store.values['zta.sunsetLat'] ?? ''}
              onChange={(e) => set('zta.sunsetLat')(e.target.value)}
              className={inputCls}
            />
          </label>
          <label className="block">
            <span className="text-[10px] font-semibold text-slate-500">Longitude area pencarian</span>
            <input
              type="number"
              step="0.0001"
              placeholder={datumLeft ? datumLeft.lng.toFixed(4) : '106.8167'}
              value={store.values['zta.sunsetLng'] ?? ''}
              onChange={(e) => set('zta.sunsetLng')(e.target.value)}
              className={inputCls}
            />
          </label>
          <label className="block">
            <span className="text-[10px] font-semibold text-slate-500">Zona waktu (jam, +7 WIB)</span>
            <input
              type="number"
              step="0.5"
              value={store.values['zta.tzOffset'] ?? ''}
              placeholder={String(sunset.tzOffsetHours)}
              onChange={(e) => set('zta.tzOffset')(e.target.value)}
              className={inputCls}
            />
          </label>
        </div>
        <p className="mt-2 text-[11px] text-slate-600">
          {sunset.sunsetH !== null ? (
            <>
              Sunset: <span className="font-bold text-slate-800">{formatHoursHm(sunset.sunsetH)}</span> lokal
              {' '}({sunset.opDate} @ {sunset.lat?.toFixed(3)}, {sunset.lng?.toFixed(3)}, UTC
              {sunset.tzOffsetHours >= 0 ? '+' : ''}
              {sunset.tzOffsetHours}).
            </>
          ) : (
            <span className="text-amber-700">{sunset.note}</span>
          )}
          {sunset.sunsetH !== null && (store.values['zta.sunsetLat'] ?? '') === '' && datumLeft && (
            <span className="text-slate-500">
              {' '}Koordinat mengikuti Datum G.1 worksheet Datum (isi koordinat bila area pencarian berbeda).
            </span>
          )}
        </p>
      </div>

      {/* (2) Per fasilitas — keberangkatan/transit/ETA + sumber OSE/V */}
      <div className="rounded-lg border border-slate-200 bg-white p-3">
        <div className="flex items-center gap-1.5 font-bold text-slate-800">
          <Clock className="h-3.5 w-3.5 text-sky-600" />
          ETA on-scene &amp; daylight hours remaining — per Search Facility (kolom 1–5 L-1)
        </div>
        {columns.length === 0 && (
          <p className="mt-2 text-[11px] text-slate-500">Worksheet L-1 belum memiliki hasil engine.</p>
        )}
        <div className="mt-2 space-y-2">
          {columns.map((col, i) => {
            const c = i + 1;
            const facility = col.allocation?.assetName ?? store.values[`zta.c${c}.r2`] ?? '';
            if (!facility && !col.allocation && col.etaH === null && col.warnings.length === 0 && !store.values[`zta.c${c}.dep`]) {
              return null; // kolom benar-benar kosong — jangan tampilkan baris hampa
            }
            return (
              <div
                key={c}
                className={
                  'rounded-md border p-2.5 ' +
                  (col.afterSunset || col.crossesMidnight
                    ? 'border-amber-300 bg-amber-50'
                    : 'border-slate-200 bg-slate-50')
                }
              >
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-bold text-white">Kolom {c}</span>
                  <span className="font-semibold text-slate-800">{facility || 'fasilitas belum diisi (baris 2)'}</span>
                  {col.allocation && (
                    <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-800">
                      OSE/V dari lembar Alokasi Aset {col.allocation.domain} — {col.allocation.assetName}
                    </span>
                  )}
                  {col.oseSource === 'manual' && (
                    <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700">
                      OSE manual (baris 4)
                    </span>
                  )}
                </div>
                <div className="mt-2 grid gap-2 sm:grid-cols-4">
                  <label className="block">
                    <span className="text-[10px] font-semibold text-slate-500">Keberangkatan (HH:MM)</span>
                    <input
                      type="time"
                      value={store.values[`zta.c${c}.dep`] ?? col.allocation?.depTime ?? ''}
                      onChange={(e) => set(`zta.c${c}.dep`)(e.target.value)}
                      className={inputCls}
                    />
                  </label>
                  <label className="block">
                    <span className="text-[10px] font-semibold text-slate-500">
                      Transit satu arah (jam){col.transitGoSource === 'allocation' ? ' — dari Alokasi Aset' : ''}
                    </span>
                    <input
                      type="number"
                      step="0.01"
                      placeholder={col.allocation?.transitGoH != null ? col.allocation.transitGoH.toFixed(2) : '0.00'}
                      value={store.values[`zta.c${c}.transitGo`] ?? ''}
                      onChange={(e) => set(`zta.c${c}.transitGo`)(e.target.value)}
                      className={inputCls}
                    />
                  </label>
                  <div>
                    <span className="text-[10px] font-semibold text-slate-500">ETA on-scene</span>
                    <div className="rounded border border-slate-200 bg-white px-1.5 py-1 font-mono font-bold text-slate-800">
                      {col.etaH !== null ? formatHoursHm(col.etaH) : '—'}
                      <span className="ml-1 text-[10px] font-normal text-slate-500">({num2(col.etaH)} jam)</span>
                    </div>
                  </div>
                  <div>
                    <span className="text-[10px] font-semibold text-slate-500">Daylight hours remaining</span>
                    <div className="rounded border border-slate-200 bg-white px-1.5 py-1 font-mono font-bold text-slate-800">
                      {col.daylightUsedH !== null ? num2(col.daylightUsedH) : '—'} jam
                      {(store.values[`zta.c${c}.r5`] ?? '').trim() !== '' && (
                        <span className="ml-1 text-[10px] font-normal text-slate-500">(manual baris 5)</span>
                      )}
                    </div>
                  </div>
                </div>
                <p className="mt-1.5 text-[10px] text-slate-500">
                  OSE: {col.oseSource === 'allocation' ? num2(col.allocation?.oseH) : (store.values[`zta.c${c}.r4`] ?? '') || 'belum ada'}
                  {' '}· V cari: {col.vSource === 'allocation' ? num2(col.allocation?.vKts, 1) : (store.values[`zta.c${c}.r3`] ?? '') || 'belum ada'}
                  {' '}· Sunset: {col.sunsetH !== null ? formatHoursHm(col.sunsetH) : '—'}
                </p>
                {(col.afterSunset || col.crossesMidnight || col.warnings.length > 0) && (
                  <ul className="mt-1.5 space-y-0.5">
                    {col.warnings.map((w, wi) => (
                      <li key={wi} className="flex items-start gap-1 text-[10px] font-semibold text-amber-800">
                        <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0 text-amber-600" />
                        <span>{w}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            );
          })}
        </div>
        {!hasAnyFacility && (
          <p className="mt-2 rounded-md border border-slate-200 bg-slate-50 p-2 text-[11px] text-slate-600">
            Belum ada kolom yang cocok dengan lembar Alokasi Aset — isi baris 2 (Search facility assigned)
            dengan nama alut pada worksheet Alokasi Aset Udara/Laut agar OSE, V cari, transit, dan ETA
            diteruskan otomatis (ketikan manual di L-1 selalu menang).
          </p>
        )}
        {zta?.warnings.map((w, i) => (
          <p key={i} className="mt-1.5 flex items-start gap-1 text-[10px] font-semibold text-amber-800">
            <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0 text-amber-600" />
            <span>{w}</span>
          </p>
        ))}
      </div>
    </div>
  );
}

export interface IamsarWddValidationPanelProps {
  store: IamsarFormStore;
  results: IamsarEngineResults;
}

/** Kartu validasi L-4 (Widely diverging datums) — §22/§23 master prompt. */
export function IamsarWddValidationPanel({ results }: IamsarWddValidationPanelProps) {
  const wdd = results.wdd;
  if (!wdd) return null;
  const path = results.zta?.srOver4;
  return (
    <div className="space-y-2 text-xs text-slate-700">
      <div className="flex flex-wrap items-center gap-2">
        <IamsarEditionLine source="master prompt §21-§25 — DD > 4 × E (SR > 4) syarat worksheet ini · keputusan jalur a/b tetap pada planner" />
      </div>
      <div className="rounded-lg border border-slate-200 bg-white p-3">
        <div className="grid gap-2 text-[11px] sm:grid-cols-3">
          <div className="rounded border border-slate-200 bg-slate-50 p-2">
            <span className="font-semibold text-slate-500">Pemicu SR &gt; 4</span>
            <p className={'mt-1 font-bold ' + (path ? 'text-emerald-700' : 'text-slate-600')}>
              {path ? 'Terpenuhi (SR dari Datum H.3 > 4)' : 'Tidak terpenuhi / SR belum ada'}
            </p>
          </div>
          <div className="rounded border border-slate-200 bg-slate-50 p-2">
            <span className="font-semibold text-slate-500">Kondisi DD &gt; 4 × E</span>
            <p className={'mt-1 font-bold ' + (wdd.divergenceConditionMet ? 'text-emerald-700' : wdd.divergenceConditionUnmet ? 'text-amber-700' : 'text-slate-600')}>
              {wdd.ddReadback !== null && wdd.eReadback !== null
                ? `DD ${wdd.ddReadback.toFixed(2)} NM vs 4×E ${(4 * wdd.eReadback).toFixed(2)} NM — ${wdd.divergenceConditionMet ? 'terpenuhi' : 'TIDAK terpenuhi'}`
                : 'DD/E belum tersedia (readback Datum G.3/H.2)'}
            </p>
          </div>
          <div className="rounded border border-slate-200 bg-slate-50 p-2">
            <span className="font-semibold text-slate-500">Length of datum line L = DD + (2 × E)</span>
            <p className="mt-1 font-mono font-bold text-slate-800">
              {wdd.lineLengthNm !== null ? `${wdd.lineLengthNm.toFixed(2)} NM` : '—'}
            </p>
          </div>
        </div>
        <ul className="mt-2 space-y-1">
          {wdd.warnings.map((w, i) => (
            <li key={i} className="flex items-start gap-1 text-[11px] font-semibold text-amber-800">
              <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0 text-amber-600" />
              <span>{w}</span>
            </li>
          ))}
          {wdd.warnings.length === 0 && (
            <li className="text-[11px] text-slate-500">
              Tidak ada peringatan — bila jalur a: pastikan Za(left) + Za(right) = Zta; bila jalur b:
              Effort Allocation memakai Zta penuh dengan L di atas.
            </li>
          )}
        </ul>
      </div>
    </div>
  );
}
