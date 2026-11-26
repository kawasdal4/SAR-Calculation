'use client';

/**
 * PANEL ETA ON-SCENE, SUNSET & DAYLIGHT HOURS REMAINING — worksheet L-1 (Zta)
 * (master prompt §7/§8/§36 + ADDENDUM ZTA §1.1/§2/§3/§4) + KARTU VALIDASI WDD
 * (master prompt §22/§23).
 *
 * Sumber nilai: hasil engine results.zta (computeIamsarZta) dan store yang
 * SAMA dengan worksheet asli (layar = ekspor — panel menulis kunci store
 * `zta.*`, bukan state paralel — addendum §2.2 single source of truth).
 * Precedensi b.2: ketikan operator/AI pada baris L-1 SELALU menang atas
 * derivasi; derivasi hanya mengisi kotak kosong:
 *  - OSE (baris 4) ← lembar Alokasi Aset Udara/Laut yang cocok (§6);
 *  - V cari (baris 3) ← lembar Alokasi Aset yang cocok;
 *  - ETA on-scene ← waktu keberangkatan + transit SATU ARAH (bukan total
 *    transit pergi+kembali — §7.3), dari lembar alokasi atau panel ini;
 *  - Datum Time ← Datum Worksheet (id.dateTime — acuan waktu kasus,
 *    addendum §2.2/§3 — TIDAK ada input Datum Time kedua di panel);
 *  - Sunset ← modul sunset NOAA per fasilitas untuk TANGGAL KEDATANGAN
 *    LOKAL (addendum §3/§3.1 — pergantian hari transit ikut dihitung);
 *  - Daylight hours remaining (baris 5) ← Sunset(tanggal kedatangan)
 *    − ETA (dibatasi ≥ 0; §8); ETA ≥ sunset → daylight 0, T 0, Z 0 +
 *    KEPUTUSAN Night Search DIMINTA dari planner (addendum §4.1 — sistem
 *    tidak pernah mengubah formula daylight menjadi night search otomatis).
 *
 * Continuation sheet (addendum §1.1): fasilitas dikelompokkan per lembar
 * (5 kolom per lembar); subtotal per lembar HANYA informatif — Zta GLOBAL =
 * Σ seluruh fasilitas semua lembar (baris 14 worksheet).
 */

import type { IamsarFormStore } from '@/lib/sar/iamsarFormState';
import {
  addDaysIso,
  deriveZtaOpDate,
  resolveZtaSunset,
} from '@/lib/sar/iamsarFormState';
import type { IamsarEngineResults } from '@/methods/iamsar/forms/types';
import { formatHoursHm } from '@/methods/iamsar/sunset';
import { IamsarEditionLine } from '../ProvenanceBadges';
import { AlertTriangle, CalendarClock, Clock, Moon, Sun } from 'lucide-react';

const inputCls =
  'w-full rounded border border-slate-300 bg-white px-1.5 py-1 text-xs font-sans focus:border-emerald-500 focus:outline-none';

const num2 = (v: number | null | undefined, d = 2): string =>
  v === null || v === undefined || !Number.isFinite(v) ? '—' : v.toFixed(d);

const FACILITIES_PER_SHEET = 5;
/** Batas lembar continuation sheet L-1 (harus sama dengan l1Sheets). */
const L1_MAX_SHEETS = 6;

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
  const op = deriveZtaOpDate(store);
  const zta = results.zta;
  const columns = zta?.columns ?? [];
  const hasAnyFacility = columns.some((c) => c.allocation !== null);
  // Datum Time worksheet Datum — acuan waktu kasus (addendum §2.2): hanya
  // DITAMPILKAN (read-only), tidak ada input kedua di panel.
  const datumTimeText =
    store.values['id.dateTime']?.trim() || store.values['asw.datumTime']?.trim() || '';

  // Kelompokkan fasilitas per lembar L-1 (5 kolom per lembar — addendum §1).
  const sheets = Array.from({ length: L1_MAX_SHEETS }, (_, i) => ({
    sheet: i + 1,
    columns: columns.slice(i * FACILITIES_PER_SHEET, (i + 1) * FACILITIES_PER_SHEET),
  })).filter((g) => g.columns.some((col, j) => {
    const c = g.sheet * FACILITIES_PER_SHEET - FACILITIES_PER_SHEET + j + 1;
    const facility = col.allocation?.assetName ?? store.values[`zta.c${c}.r2`] ?? '';
    return facility || col.allocation || col.etaH !== null || col.warnings.length > 0 || (store.values[`zta.c${c}.dep`] ?? '') !== '';
  }));
  const totalSheets = Math.max(1, sheets.length);

  return (
    <div className="space-y-3 text-xs text-slate-700">
      <div className="flex flex-wrap items-center gap-2">
        <IamsarEditionLine source="master prompt §6/§7/§8 + addendum §1-§4 — OSE ← Alokasi Aset · ETA = keberangkatan + transit satu arah · Sunset NOAA tanggal kedatangan · Zta global semua lembar" />
      </div>

      {/* (1) Acuan waktu & sunset lokasi pencarian — sumber tanggal Datum Time */}
      <div className="rounded-lg border border-slate-200 bg-white p-3">
        <div className="flex items-center gap-1.5 font-bold text-slate-800">
          <Sun className="h-3.5 w-3.5 text-amber-500" />
          Sunset di lokasi pencarian — metode NOAA, acuan Datum Time worksheet Datum
        </div>
        <div className="mt-2 grid gap-2 sm:grid-cols-4">
          <label className="block">
            <span className="text-[10px] font-semibold text-slate-500">Datum Time (worksheet Datum — acuan, read-only)</span>
            <div className="rounded border border-slate-200 bg-slate-50 px-1.5 py-1 font-mono text-slate-700">
              {datumTimeText || '— belum ada (analisis AI/kartu Datum time)'}
            </div>
          </label>
          <label className="block">
            <span className="text-[10px] font-semibold text-slate-500">
              Tanggal operasi acuan
              {op.source === 'datum-time' ? ' — dari Datum Time' : op.source === 'manual' ? ' — manual (menang)' : ' — hari ini (Datum Time belum ada)'}
            </span>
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
          <div className="sm:col-span-3">
            <span className="text-[10px] font-semibold text-slate-500">Metode perhitungan (transparansi — addendum §3/§3.2)</span>
            <p className="rounded border border-slate-200 bg-slate-50 px-1.5 py-1 text-[11px] text-slate-600">
              Model NOAA (algoritma surya Meeus low-precision, zenith 90.833° — dataset NOAA Solar
              Calculator), dihitung dari koordinat LOKASI PENCARIAN &amp; tanggal kedatangan tiap
              fasilitas — bukan tabel kota/statis. Perbedaan ±1–2 menit dengan tabel/website online
              = perbedaan sumber/metode, bukan kesalahan program. Lokasi kutub tanpa sunset →
              status &quot;perlu pemeriksaan&quot; (tanpa nilai rekaan).
            </p>
          </div>
        </div>
        <p className="mt-2 text-[11px] text-slate-600">
          {sunset.sunsetH !== null ? (
            <>
              Sunset {formatHoursHm(sunset.sunsetH)} lokal pada tanggal acuan <b>{sunset.opDate}</b>
              {' '}({sunset.lat?.toFixed(3)}, {sunset.lng?.toFixed(3)}, UTC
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

      {/* (2) Per fasilitas — DIMEKKAN PER LEMBAR L-1 (continuation sheet §1.1);
             subtotal per lembar hanya informatif. */}
      <div className="rounded-lg border border-slate-200 bg-white p-3">
        <div className="flex items-center gap-1.5 font-bold text-slate-800">
          <Clock className="h-3.5 w-3.5 text-sky-600" />
          ETA on-scene &amp; daylight hours remaining — per Search Facility, per lembar L-1
          (total {totalSheets} lembar)
        </div>
        {columns.length === 0 && (
          <p className="mt-2 text-[11px] text-slate-500">Worksheet L-1 belum memiliki hasil engine.</p>
        )}
        {sheets.map((grp) => {
          const subtotal = grp.columns.reduce((s, col) => s + (col.zNm2 ?? 0), 0);
          const hasZ = grp.columns.some((col) => col.zNm2 !== null);
          return (
            <div key={grp.sheet} className="mt-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-bold text-white">
                  Lembar {grp.sheet} · Page {grp.sheet} of {totalSheets}
                </span>
                <span className="text-[10px] text-slate-500">
                  kolom {(grp.sheet - 1) * FACILITIES_PER_SHEET + 1}–{grp.sheet * FACILITIES_PER_SHEET} — struktur formulir L-1 asli (5 kolom tercetak)
                </span>
                {hasZ && (
                  <span className="rounded border border-slate-300 bg-slate-50 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                    Subtotal lembar {grp.sheet}: {subtotal.toFixed(1)} NM² (informatif)
                  </span>
                )}
              </div>
              <div className="mt-2 space-y-2">
                {grp.columns.map((col, j) => {
                  const c = (grp.sheet - 1) * FACILITIES_PER_SHEET + j + 1;
                  const facility = col.allocation?.assetName ?? store.values[`zta.c${c}.r2`] ?? '';
                  if (!facility && !col.allocation && col.etaH === null && col.warnings.length === 0 && !(store.values[`zta.c${c}.dep`] ?? '')) {
                    return null; // kolom benar-benar kosong — jangan tampilkan baris hampa
                  }
                  const arrivalIso = col.etaH !== null && col.etaDayOffset !== null
                    ? addDaysIso(sunset.opDate, col.etaDayOffset)
                    : null;
                  const nightDecision = store.values[`zta.c${c}.night`] ?? '';
                  return (
                    <div
                      key={c}
                      className={
                        'rounded-md border p-2.5 ' +
                        (col.afterSunset
                          ? 'border-amber-400 bg-amber-50'
                          : col.crossesMidnight
                            ? 'border-sky-300 bg-sky-50'
                            : 'border-slate-200 bg-slate-50')
                      }
                    >
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="rounded bg-slate-700 px-1.5 py-0.5 text-[10px] font-bold text-white">Kolom {c}</span>
                        <span className="font-semibold text-slate-800">{facility || 'fasilitas belum diisi (baris 2)'}</span>
                        {/* Asset ID stabil (addendum §1.2) — identitas fasilitas
                            bukan nomor kolom/halaman; hubungan data lembar
                            Alokasi Aset tetap terjaga saat lembar bertambah. */}
                        {col.allocation && (
                          <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-800">
                            Asset ID {col.allocation.assetId || '—'} · {col.allocation.domain} · {col.allocation.assetName}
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
                      {/* Data fasilitas + sumber/metode (addendum §2.1 terakhir
                          butir) — SEMUA dari sumber data calculation engine. */}
                      <p className="mt-1.5 text-[10px] leading-relaxed text-slate-500">
                        Datum Time: <b className="text-slate-700">{datumTimeText || '—'}</b> (worksheet Datum)
                        {' '}· Search area: <b className="text-slate-700">
                          {sunset.lat !== null ? `${sunset.lat.toFixed(4)}, ${sunset.lng?.toFixed(4)}` : '—'}
                        </b> (sumber: {(store.values['zta.sunsetLat'] ?? '').trim() !== '' ? 'input planner' : datumLeft ? 'Datum G.1 worksheet Datum' : 'belum ada'})
                        {' '}· Sunset lokal: <b className="text-slate-700">
                          {col.sunsetH !== null
                            ? `${formatHoursHm(col.sunsetH)} (${arrivalIso ?? sunset.opDate}${col.etaDayOffset ? ' — tanggal kedatangan, addendum §3.1' : ''})`
                            : '—'}
                        </b>
                        {' '}· OSE: {col.oseSource === 'allocation' ? num2(col.allocation?.oseH) : (store.values[`zta.c${c}.r4`] ?? '') || 'belum ada'}
                        {' '}· V cari: {col.vSource === 'allocation' ? num2(col.allocation?.vKts, 1) : (store.values[`zta.c${c}.r3`] ?? '') || 'belum ada'}
                        {' '}· ETA sumber: {col.etaManual ? 'input manual' : col.allocation && col.transitGoSource === 'allocation' ? 'Alokasi Aset (dep + transit Go)' : 'panel (dep + transit Go)'}
                        {' '}· Sunset sumber: NOAA (zenith 90.833°) tanggal kedatangan.
                      </p>
                      {/* KEPUTUSAN PLANNER NIGHT SEARCH (addendum §4.1) —
                          muncul saat ETA ≥ sunset; sistem TIDAK mengambil
                          keputusan otomatis dan TIDAK memakai formula daylight
                          untuk pencarian malam (§4.2). */}
                      {col.afterSunset && (
                        <div className="mt-2 rounded-md border border-amber-300 bg-amber-50 p-2">
                          <div className="flex items-start gap-1.5 font-semibold text-amber-900">
                            <Moon className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                            <span>
                              Operasi direncanakan setelah sunset (ETA {col.etaH !== null ? formatHoursHm(col.etaH) : '—'} ≥ sunset
                              {' '}{col.sunsetH !== null ? formatHoursHm(col.sunsetH) : '—'}) — Daylight hours remaining = 0,
                              Search endurance (T) daylight = 0, Z daylight = 0. Tentukan rencana Night Search (keputusan planner):
                            </span>
                          </div>
                          <label className="mt-1.5 block">
                            <span className="text-[10px] font-semibold text-amber-800">Keputusan Night Search — kolom {c}</span>
                            <select
                              value={nightDecision}
                              onChange={(e) => set(`zta.c${c}.night`)(e.target.value)}
                              className={inputCls}
                            >
                              <option value="">— keputusan belum dibuat (wajib oleh planner) —</option>
                              <option value="daylight-only">Daylight search saja — tunda/ubah rencana (fasilitas tidak beroperasi malam)</option>
                              <option value="night-planned">Night search direncanakan — perencanaan malam sesuai prosedur berlaku (di luar worksheet ini)</option>
                            </select>
                          </label>
                          {nightDecision === 'night-planned' && (
                            <p className="mt-1.5 rounded border border-amber-200 bg-white px-1.5 py-1 text-[10px] font-semibold text-amber-900">
                              Perhitungan Night Search BELUM didukung worksheet L-1 — formula daylight search (T = 85% × lesser
                              baris 4/5) tidak berlaku dan tidak dipakai untuk menghasilkan kemampuan pencarian malam. Lakukan
                              perencanaan pencarian malam sesuai prosedur yang berlaku (keputusan operasional SMC/planner atas
                              fasilitas, search object, kondisi lingkungan, peralatan, dan metode pencarian); nilai T/Z daylight
                              di worksheet TIDAK diubah oleh keputusan ini.
                            </p>
                          )}
                          {nightDecision === 'daylight-only' && (
                            <p className="mt-1.5 rounded border border-slate-200 bg-white px-1.5 py-1 text-[10px] text-slate-700">
                              Keputusan tercatat: fasilitas hanya beroperasi daylight — pencarian malam tidak direncanakan untuk
                              fasilitas ini (T/Z daylight tetap 0 untuk kedatangan setelah sunset).
                            </p>
                          )}
                        </div>
                      )}
                      {col.crossesMidnight && !col.afterSunset && (
                        <p className="mt-1.5 flex items-start gap-1 text-[10px] font-semibold text-sky-800">
                          <CalendarClock className="mt-0.5 h-3 w-3 shrink-0 text-sky-600" />
                          <span>
                            Kedatangan lintas tengah malam — tanggal sunset mengikuti tanggal kalender lokal saat fasilitas
                            tiba ({arrivalIso ?? '—'}, addendum §3.1); Datum Time TIDAK diubah.
                          </span>
                        </p>
                      )}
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
            </div>
          );
        })}
        {!hasAnyFacility && (
          <p className="mt-2 rounded-md border border-slate-200 bg-slate-50 p-2 text-[11px] text-slate-600">
            Belum ada kolom yang cocok dengan lembar Alokasi Aset — isi baris 2 (Search facility assigned)
            dengan nama alut pada worksheet Alokasi Aset Udara/Laut agar OSE, V cari, transit, dan ETA
            diteruskan otomatis (ketikan manual di L-1 selalu menang). Fasilitas ke-6 dst otomatis
            membuka lembar L-1 lanjutan (continuation sheet).
          </p>
        )}
        {/* Zta GLOBAL — Σ seluruh fasilitas SEMUA lembar (addendum §1.1). */}
        {zta?.ztaNm2 != null && (
          <p className="mt-2 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-1.5 text-[11px] font-bold text-emerald-900">
            Zta GLOBAL (baris 14, semua lembar): {zta.ztaNm2.toFixed(1)} NM² — ΣZ seluruh Search Facility
            (fasilitas pada continuation sheet ikut terhitung individual; tidak ada yang terhitung dua kali/terlewat).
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
