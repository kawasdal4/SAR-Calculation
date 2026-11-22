'use client';

/**
 * PANEL POSc KUMULATIF MULTI-PENCARIAN (Batch 4) — L-28 berantai antar
 * hari/aksi pencarian + pembaruan peta probabilitas per sub-area.
 *
 * Sumber nilai: hasil engine `results.evChain` (computeIamsarPoscChain —
 * rumus baris 15/16 L-28 + §4.6.16) dan store `ev.chain.*` yang SAMA dengan
 * worksheet (layar = ekspor). Keputusan operator tercatat:
 *  - `ev.chain.count` — jumlah pencarian (eksplisit, tanpa default diam-diam);
 *  - `ev.chain.active` — pencarian ke-N yang dievaluasi worksheet L-28 aktif;
 *  - `ev.chain.feed` — 'ya' = baris 6 (POCt-old) & POSc sebelumnya di L-28
 *    diambil dari chain (precedensi override > feed > manual, aturan b.2);
 *  - `ev.chain.dist.c1..c5` — distribusi POC awal (%) hari 1;
 *  - `ev.chain.nK.pod.cJ` — POD per sub-area hari K (kosong + K aktif →
 *    POD dari L-28; kosong di hari lain = sub-area tidak dicari, POC tetap).
 *
 * BATCH 5 — peta standar A–J per sel (baris 13 L-28 pada grid Appendix M,
 * registry `forms/probMap.ts`): `ev.chain.map.grid` (huruf A–J, eksplisit),
 * `ev.chain.map.assign.rRcC` (sel → kolom c1..c5) & `ev.chain.map.frac.rRcC`
 * (fraksi parsial 0..1, catatan L-30) = keputusan operator; hasil
 * `results.evGrid` (computeIamsarProbMapChain — POC per sel berantai, Σ
 * diperiksa silang dengan POCt-new baris 14).
 */

import { useState } from 'react';
import type { IamsarFormStore } from '@/lib/sar/iamsarFormState';
import type { IamsarEngineResults } from '@/methods/iamsar/forms/types';
import { IAMSAR_CHAIN_MAX } from '@/lib/sar/iamsarFormState';
import { IAMSAR_PROB_MAP_GRIDS } from '@/methods/iamsar/forms/probMap';
import { IamsarEditionLine, ProvenanceBadge } from '../ProvenanceBadges';

export interface IamsarPoscChainPanelProps {
  store: IamsarFormStore;
  results: IamsarEngineResults;
  setStore: (s: IamsarFormStore) => void;
}

const pctFmt = (v: number | null | undefined, d = 3): string =>
  v === null || v === undefined || !Number.isFinite(v) ? '—' : v.toFixed(d);

const pctWidth = (v: number | null | undefined): string =>
  v === null || v === undefined || !Number.isFinite(v) || v <= 0
    ? '0%'
    : `${Math.min(100, v * 100).toFixed(1)}%`;

export default function IamsarPoscChainPanel({ store, results, setStore }: IamsarPoscChainPanelProps) {
  const chain = results.evChain;
  const evGrid = results.evGrid;
  const countRaw = store.values['ev.chain.count'] ?? '';
  const count = parseInt(countRaw.trim(), 10);
  const countOk = Number.isFinite(count) && count >= 1;
  const feedOn = (store.values['ev.chain.feed'] ?? '') === 'ya';
  const activeRaw = store.values['ev.chain.active'] ?? '';
  const active = parseInt(activeRaw.trim(), 10);
  const [viewDayRaw, setViewDayRaw] = useState(1);

  const set = (key: string) => (value: string) =>
    setStore({ ...store, values: { ...store.values, [key]: value } });

  const setCount = (next: number) => {
    const v = Math.max(0, Math.min(IAMSAR_CHAIN_MAX, next));
    setStore({ ...store, values: { ...store.values, 'ev.chain.count': v > 0 ? String(v) : '' } });
  };

  const ks = countOk ? Array.from({ length: Math.min(count, IAMSAR_CHAIN_MAX) }, (_, i) => i + 1) : [];
  const viewDay = Math.min(Math.max(1, viewDayRaw), Math.max(1, ks.length));
  const mapLetterRaw = (store.values['ev.chain.map.grid'] ?? '').trim().toUpperCase();
  const gd = evGrid?.grid ?? null;
  const gCells = evGrid?.cells ?? [];
  const gDays = evGrid?.days ?? [];
  const gDefects = evGrid?.defects ?? [];

  return (
    <div className="space-y-3">
      {/* Keputusan operator tercatat */}
      <div className="flex flex-wrap items-end gap-3 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2">
        <div className="flex items-center gap-1.5">
          <span className="text-[10px] font-semibold text-slate-500">Jumlah pencarian</span>
          <button type="button" onClick={() => setCount((isNaN(count) ? 0 : count) - 1)} className="h-6 w-6 rounded border border-slate-300 bg-white font-bold text-slate-700">−</button>
          <span className="w-8 text-center font-mono text-xs font-bold text-slate-800">{countOk ? count : '—'}</span>
          <button type="button" onClick={() => setCount((isNaN(count) ? 0 : count) + 1)} className="h-6 w-6 rounded border border-slate-300 bg-white font-bold text-slate-700">+</button>
        </div>
        <label className="flex items-center gap-1.5">
          <span className="text-[10px] font-semibold text-slate-500">L-28 aktif = pencarian ke-</span>
          <select
            value={activeRaw}
            onChange={(e) => set('ev.chain.active')(e.target.value)}
            disabled={!countOk}
            className="rounded border border-slate-300 bg-white px-1.5 py-1 text-xs disabled:opacity-40"
          >
            <option value="">—</option>
            {ks.map((k) => (
              <option key={k} value={String(k)}>{k}</option>
            ))}
          </select>
        </label>
        <label className="flex items-center gap-1.5">
          <span className="text-[10px] font-semibold text-slate-500">Feed ke worksheet L-28 (baris 6 &amp; POSc sebelumnya):</span>
          <select
            value={store.values['ev.chain.feed'] ?? ''}
            onChange={(e) => set('ev.chain.feed')(e.target.value)}
            className="rounded border border-slate-300 bg-white px-1.5 py-1 text-xs"
          >
            <option value="">tidak (manual)</option>
            <option value="ya">ya — pakai nilai chain</option>
          </select>
        </label>
        {feedOn && (
          <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700 ring-1 ring-emerald-300">
            FEED AKTIF{Number.isFinite(active) ? ` — n${active}` : ''} (override tercatat tetap menang)
          </span>
        )}
      </div>

      {!countOk ? (
        <div className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-[11px] text-slate-500">
          Tidak ada pencarian tercatat — tambah jumlah pencarian untuk membangun chain
          POSc (POS = POCt-old − POCt-new per pencarian; POSc kumulatif antar hari).
        </div>
      ) : (
        <>
          {/* Tabel chain per pencarian */}
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] border-collapse text-[11px]">
              <thead>
                <tr className="bg-slate-100 text-left text-[10px] font-bold text-slate-600">
                  <th className="border border-slate-200 px-1.5 py-1">#</th>
                  <th className="border border-slate-200 px-1.5 py-1">Label / DTG</th>
                  <th className="border border-slate-200 px-1.5 py-1">POCt-old (6)</th>
                  <th className="border border-slate-200 px-1.5 py-1">POCt-new (14)</th>
                  <th className="border border-slate-200 px-1.5 py-1">POS (15)</th>
                  <th className="border border-slate-200 px-1.5 py-1">POSc (16)</th>
                  <th className="border border-slate-200 px-1.5 py-1">Status</th>
                </tr>
              </thead>
              <tbody>
                {ks.map((k) => {
                  const r = chain?.searches[k - 1];
                  return (
                    <tr key={k} className={active === k ? 'bg-sky-50' : 'bg-white'}>
                      <td className="border border-slate-200 px-1.5 py-1 font-bold text-slate-700">{k}</td>
                      <td className="border border-slate-200 px-1.5 py-1">
                        <input
                          type="text"
                          value={store.values[`ev.chain.n${k}.label`] ?? ''}
                          onChange={(e) => set(`ev.chain.n${k}.label`)(e.target.value)}
                          placeholder="Hari 1 / DTG…"
                          className="w-28 rounded border border-slate-300 px-1.5 py-0.5 font-mono text-xs"
                        />
                      </td>
                      <td className="border border-slate-200 px-1.5 py-1">
                        <input
                          type="text"
                          value={store.values[`ev.chain.n${k}.pocOld`] ?? ''}
                          onChange={(e) => set(`ev.chain.n${k}.pocOld`)(e.target.value)}
                          className="w-16 rounded border border-slate-300 px-1.5 py-0.5 font-mono text-xs"
                        />
                      </td>
                      <td className="border border-slate-200 px-1.5 py-1">
                        <input
                          type="text"
                          value={store.values[`ev.chain.n${k}.pocNew`] ?? ''}
                          onChange={(e) => set(`ev.chain.n${k}.pocNew`)(e.target.value)}
                          className="w-16 rounded border border-slate-300 px-1.5 py-0.5 font-mono text-xs"
                        />
                      </td>
                      <td className="border border-slate-200 px-1.5 py-1 font-mono font-bold text-slate-800">{pctFmt(r?.pos)}</td>
                      <td className="border border-slate-200 px-1.5 py-1 font-mono font-bold text-slate-800">{pctFmt(r?.posc)}</td>
                      <td className="border border-slate-200 px-1.5 py-1">
                        {r === undefined ? (
                          <span className="text-slate-400">belum dihitung</span>
                        ) : r.valid && chain?.chronologyMismatches.every((m) => !m.startsWith(`n${k}:`)) ? (
                          <span className="font-bold text-emerald-700">OK</span>
                        ) : (
                          <span className="font-bold text-amber-700" title={r?.defects.join('; ')}>
                            {r?.defects[0] ?? 'kronologi putus'}
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Ringkasan chain */}
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            <div className="rounded-lg border border-slate-100 bg-slate-50/60 px-2.5 py-2">
              <div className="text-[10px] font-semibold text-slate-500">POSc kumulatif akhir (16)</div>
              <div className="font-mono text-xs font-bold text-slate-800">{pctFmt(chain?.poscFinal)}</div>
            </div>
            <div className="rounded-lg border border-slate-100 bg-slate-50/60 px-2.5 py-2">
              <div className="text-[10px] font-semibold text-slate-500">POC total tersisa (akhir)</div>
              <div className="font-mono text-xs font-bold text-slate-800">{pctFmt(chain?.pocTotalFinal)}</div>
            </div>
            <div className="rounded-lg border border-slate-100 bg-slate-50/60 px-2.5 py-2">
              <div className="text-[10px] font-semibold text-slate-500">Status chain</div>
              <div className={`text-xs font-bold ${chain?.chainValid ? 'text-emerald-700' : 'text-amber-700'}`}>
                {chain && chain.searches.length > 0 ? (chain.chainValid ? 'VALID — kronologi kontinu' : 'PERLU PERIKSA') : '—'}
              </div>
            </div>
          </div>

          {/* Distribusi POC awal + peta probabilitas per sub-area */}
          <div className="rounded-lg border border-slate-200 bg-white px-2.5 py-2">
            <div className="mb-1.5 text-[10px] font-bold text-slate-600">
              Peta probabilitas per sub-area (§4.6.16: POC baru = (1 − POD) × POC lama; hari berikut memakai
              distribusi hasil hari sebelumnya). POD kolom kosong = sub-area tidak dicari hari itu → POC tetap.
            </div>
            <div className="mb-2 flex flex-wrap items-center gap-1.5">
              <span className="text-[10px] font-semibold text-slate-500">Distribusi POC awal hari 1 (% — keputusan operator, Σ = 100):</span>
              {[1, 2, 3, 4, 5].map((j) => (
                <input
                  key={j}
                  type="text"
                  value={store.values[`ev.chain.dist.c${j}`] ?? ''}
                  onChange={(e) => set(`ev.chain.dist.c${j}`)(e.target.value)}
                  placeholder={`c${j}`}
                  className="w-12 rounded border border-slate-300 px-1 py-0.5 font-mono text-xs"
                />
              ))}
            </div>
            {chain?.searches.some((s) => s.mapDefects.length > 0) && (
              <div className="mb-2 space-y-1">
                {chain.searches.map((s, i) =>
                  s.mapDefects.map((d) => (
                    <div key={`md-${i}-${d}`} className="rounded border border-amber-300 bg-amber-50 px-2 py-1 text-[10px] text-amber-800">
                      Peta n{i + 1} — <b>{d}</b> (POSc total level tidak terpengaruh)
                    </div>
                  )),
                )}
              </div>
            )}
            {chain?.searches.some((s) => s.map) ? (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[560px] border-collapse text-[11px]">
                  <thead>
                    <tr className="bg-slate-100 text-left text-[10px] font-bold text-slate-600">
                      <th className="border border-slate-200 px-1.5 py-1">Hari</th>
                      {[1, 2, 3, 4, 5].map((j) => (
                        <th key={j} className="border border-slate-200 px-1.5 py-1">POC c{j} (in → out)</th>
                      ))}
                      <th className="border border-slate-200 px-1.5 py-1">Σ peta vs POCt-new</th>
                    </tr>
                  </thead>
                  <tbody>
                    {chain.searches.map((s, i) =>
                      s.map ? (
                        <tr key={i} className="bg-white">
                          <td className="border border-slate-200 px-1.5 py-1 font-bold text-slate-700">
                            n{i + 1}{s.label ? ` — ${s.label}` : ''}
                          </td>
                          {[1, 2, 3, 4, 5].map((j) => {
                            const pin = s.map!.distIn[j - 1];
                            const pout = s.map!.distOut[j - 1];
                            const kept = s.map!.unchanged.includes(j);
                            return (
                              <td key={j} className="border border-slate-200 px-1.5 py-1">
                                <div className="flex items-center gap-1">
                                  <div className="h-2 w-10 rounded-sm bg-emerald-200">
                                    <div className="h-2 rounded-sm bg-emerald-600" style={{ width: pctWidth(pout) }} />
                                  </div>
                                  <span className="font-mono text-[10px] text-slate-700">
                                    {pctFmt(pin, 4)} → {pctFmt(pout, 4)}{kept ? ' (tetap)' : ''}
                                  </span>
                                </div>
                              </td>
                            );
                          })}
                          <td className="border border-slate-200 px-1.5 py-1">
                            <span className={`font-mono text-[10px] ${s.map!.mapMismatch ? 'font-bold text-amber-700' : 'text-slate-700'}`}>
                              {pctFmt(s.map!.totalOut, 4)}
                              {s.map!.mapMismatch ? ' ≠ POCt-new — PERIKSA' : ' ✓'}
                            </span>
                          </td>
                        </tr>
                      ) : null,
                    )}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="text-[11px] text-slate-500">
                Peta tidak dihitung — isi distribusi POC awal (Σ = 100%) untuk mengaktifkan
                pembaruan peta per sub-area.
              </div>
            )}
          </div>

          {/* Peta standar A–J per sel (Batch 5 — baris 13 L-28 pada grid App. M) */}
          <div className="rounded-lg border border-slate-200 bg-white px-2.5 py-2">
            <div className="mb-1.5 flex flex-wrap items-center gap-2">
              <span className="text-[10px] font-bold text-slate-600">
                Peta standar (A–J) per sel — baris 13 L-28 pada grid Appendix M:
              </span>
              <select
                value={mapLetterRaw}
                onChange={(e) => set('ev.chain.map.grid')(e.target.value)}
                className="rounded border border-slate-300 bg-white px-1.5 py-1 text-xs"
              >
                <option value="">— tidak dipakai —</option>
                {IAMSAR_PROB_MAP_GRIDS.map((g) => (
                  <option key={g.letter} value={g.letter}>
                    {g.letter} — {g.printedLabel} / Fig {g.figure} ({g.size} × {g.size})
                  </option>
                ))}
              </select>
              {gd && (
                <label className="flex items-center gap-1">
                  <span className="text-[10px] font-semibold text-slate-500">Lihat hari</span>
                  <select
                    value={String(viewDay)}
                    onChange={(e) => setViewDayRaw(parseInt(e.target.value, 10))}
                    className="rounded border border-slate-300 bg-white px-1.5 py-1 text-xs"
                  >
                    {ks.map((k) => (
                      <option key={k} value={String(k)}>{k}</option>
                    ))}
                  </select>
                </label>
              )}
            </div>
            {gd ? (
              <>
                <div className="mb-2 text-[10px] leading-relaxed text-slate-500">
                  POC awal per sel = nilai tercetak VERIFIED ({gd.figure}, {gd.printedLabel}; Σ init{' '}
                  {gd.printedTotalPct}% — pembulatan cetak, tanpa penormalan). POC baru = POC lama ×
                  (1 − f × POD) sub-area yang mengandung sel; sel tanpa pencarian → POC tetap. Penugasan sel →
                  sub-area &amp; fraksi parsial f = keputusan operator (catatan akhir L-30).
                </div>
                {gDefects.length > 0 && (
                  <div className="mb-2 space-y-1">
                    {gDefects.map((d) => (
                      <div key={d} className="rounded border border-amber-300 bg-amber-50 px-2 py-1 text-[10px] text-amber-800">
                        Peta standar — <b>{d}</b>
                      </div>
                    ))}
                  </div>
                )}
                {gDays[viewDay - 1] && (
                  <div className="mb-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px]">
                    <span className="text-slate-600">
                      Σ peta hari {viewDay}: <b className="font-mono">{pctFmt(gDays[viewDay - 1].totalOut, 4)}</b>
                    </span>
                    <span className="text-slate-600">
                      vs POCt-new (baris 14):{' '}
                      {gDays[viewDay - 1].mapMismatch ? (
                        <b className="text-amber-700">≠ — PERIKSA</b>
                      ) : (
                        <b className="text-emerald-700">cocok ✓</b>
                      )}
                    </span>
                    <span className="text-slate-500">
                      sel diperbarui {gDays[viewDay - 1].updatedCells} · tetap {gDays[viewDay - 1].unchangedCells}
                    </span>
                  </div>
                )}
                <div className="overflow-x-auto">
                  <table className="border-collapse text-[10px]" style={{ minWidth: gd.size * 118 + 48 }}>
                    <thead>
                      <tr className="bg-slate-100 text-[9px] font-bold text-slate-600">
                        <th className="border border-slate-200 px-1 py-0.5">#</th>
                        {Array.from({ length: gd.size }, (_, c) => (
                          <th key={c} className="border border-slate-200 px-1 py-0.5">k{c + 1}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {Array.from({ length: gd.size }, (_, r) => (
                        <tr key={r}>
                          <td className="border border-slate-200 bg-slate-50 px-1 py-0.5 font-bold text-slate-600">b{r + 1}</td>
                          {Array.from({ length: gd.size }, (_, c) => {
                            const idx = r * gd.size + c;
                            const cellRes = gCells[idx];
                            const aKey = `ev.chain.map.assign.r${r + 1}c${c + 1}`;
                            const fKey = `ev.chain.map.frac.r${r + 1}c${c + 1}`;
                            const val = cellRes?.values[viewDay - 1] ?? null;
                            const kept = cellRes?.unchangedDays.includes(viewDay) ?? false;
                            return (
                              <td key={c} className="border border-slate-200 px-1 py-0.5 align-top">
                                <div className="flex items-center gap-1">
                                  <div className="h-1.5 w-8 rounded-sm bg-emerald-200">
                                    <div className="h-1.5 rounded-sm bg-emerald-600" style={{ width: pctWidth(val) }} />
                                  </div>
                                  <span className={`font-mono ${kept ? 'text-slate-400' : 'font-bold text-slate-800'}`}>
                                    {pctFmt(val, 4)}{kept ? ' •' : ''}
                                  </span>
                                </div>
                                <div className="mt-0.5 flex items-center gap-0.5">
                                  <span className="w-9 text-[8px] text-slate-400">
                                    {cellRes ? cellRes.initial.toFixed(2) : ''}
                                  </span>
                                  <select
                                    value={store.values[aKey] ?? ''}
                                    onChange={(e) => set(aKey)(e.target.value)}
                                    title={`Penugasan sel b${r + 1}k${c + 1} → sub-area (keputusan operator)`}
                                    className="w-11 rounded border border-slate-200 px-0.5 py-0 text-[9px]"
                                  >
                                    <option value="">—</option>
                                    {[1, 2, 3, 4, 5].map((j) => (
                                      <option key={j} value={`c${j}`}>c{j}</option>
                                    ))}
                                  </select>
                                  <input
                                    type="text"
                                    value={store.values[fKey] ?? ''}
                                    onChange={(e) => set(fKey)(e.target.value)}
                                    placeholder="f=1"
                                    title={`Fraksi cakupan sel b${r + 1}k${c + 1} (0..1, kosong = utuh) — catatan parsial L-30`}
                                    className="w-9 rounded border border-slate-200 px-0.5 py-0 text-center font-mono text-[9px]"
                                  />
                                </div>
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="mt-1 text-[9px] text-slate-400">
                  Nilai kecil abu-abu = POC awal tercetak (%); • = POC tetap hari itu; f = fraksi cakupan sel
                  (kosong = utuh).
                </div>
              </>
            ) : (
              <div className="text-[11px] text-slate-500">
                Peta standar tidak dipakai — pilih huruf peta A–J (baris 3 L-28, Appendix M) untuk
                pembaruan POC per sel pada grid standar.
              </div>
            )}
          </div>

          {/* Peringatan chain */}
          {(chain?.chronologyMismatches.length || chain?.mapMismatch) && (
            <div className="space-y-1.5">
              {chain?.chronologyMismatches.map((m) => (
                <div key={m} className="rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-2 text-[11px] text-amber-800">
                  Kronologi putus — <b>{m}</b> (tercatat, tidak dinormalisasi; periksa isian POCt).
                </div>
              ))}
              {chain?.mapMismatch && (
                <div className="rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-2 text-[11px] text-amber-800">
                  Σ POC peta ≠ POCt-new pada minimal satu pencarian — peta kertas (baris 13/14 L-28)
                  perlu diperiksa silang; engine tidak menimpa nilai operator.
                </div>
              )}
            </div>
          )}
        </>
      )}

      <div className="flex flex-wrap items-center gap-1.5">
        <ProvenanceBadge status="VERIFIED" source="engine baris 15/16 L-28 + §4.6.16 (updatePocAfterUnsuccessfulSearch)" />
        <ProvenanceBadge status="VERIFIED" source="peta standar: nilai tercetak Figure M-3..M-12 (App. M-11..M-20, hlm 429-438) + baris 13 L-28" />
        <IamsarEditionLine source="Vol II 2022 · L-28/L-29 (chain kumulatif Batch 4) · App. M peta standar A–J (Batch 5)" />
      </div>
      <div className="text-[10px] leading-relaxed text-slate-500">
        Nilai feed, peta, dan tabel berasal dari satu store &amp; engine yang sama dengan worksheet
        L-28 (layar = ekspor). Peta standar A–J per sel terikat registry Figure M-3..M-12 (Batch 5);
        penugasan sel → sub-area &amp; fraksi parsial = keputusan operator tercatat. Worksheet Appendix M
        lain (M-1/M-4/M-7/M-8 menyiapkan peta awal) belum diikat — tercatat di inventaris §11.
      </div>
    </div>
  );
}
