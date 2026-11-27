'use client';

/**
 * PANEL ETA ON-SCENE, SUNSET & DAYLIGHT HOURS REMAINING — worksheet L-1 (Zta)
 * (master prompt §7/§8/§36 + ADDENDUM ZTA §1.1/§2/§3/§4) + PEMILIHAN DATUM
 * SUNSET G.1/G.2 + FORMAT KOORDINAT DMS/DDM/DD (spec "Pemilihan Datum
 * G.1/G.2 dan Format Koordinat pada Zta Worksheet" — IAMSAR Manual Vol II
 * 2022, Appendix K — datum positions and divergence distance & Appendix L —
 * Zta worksheet) + KARTU VALIDASI WDD (master prompt §22/§23).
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
 *  - Datum sunset ← G.1 (left of downwind) / G.2 (right of downwind) dari
 *    Datum Worksheet — DUA koordinat TERPISAH (tidak pernah dirata-rata);
 *    referensi per Search Facility = keputusan planner (Sunset Reference:
 *    G.1 / G.2 / Both). Referensi belum dipilih → "Sunset Reference
 *    Required" — daylight final TIDAK dihasilkan (spec §3.4);
 *  - Sunset ← modul sunset NOAA per fasilitas untuk TANGGAL KEDATANGAN
 *    LOKAL (addendum §3/§3.1 — pergantian hari transit ikut dihitung);
 *    Both Datum Points → kedua sunset dihitung terpisah, yang LEBIH AWAL
 *    dipakai sebagai batas daylight default (kebijakan konservatif
 *    aplikasi — BUKAN formula IAMSAR; selalu diberi keterangan);
 *  - Daylight hours remaining (baris 5) ← Sunset(tanggal kedatangan)
 *    − ETA (dibatasi ≥ 0; §8); ETA ≥ sunset → daylight 0, T 0, Z 0 +
 *    KEPUTUSAN Night Search DIMINTA dari planner (addendum §4.1 — sistem
 *    tidak pernah mengubah formula daylight menjadi night search otomatis).
 *
 * Format koordinat: DMS (derajat-menit-detik, detik desimal) DEFAULT dengan
 * tombol "Ubah Format Koordinat" (DMS/DDM/DD) — format BERSAMA semua
 * CoordinateInput aplikasi; nilai internal selalu derajat desimal bertanda
 * (signed DD) untuk NOAA; pergantian format TIDAK mengubah nilai/data
 * (spec §5-§7). Planner Override per fasilitas disimpan TERPISAH dari
 * G.1/G.2 (spec §8); kunci global lama zta.sunsetLat/Lng dipetakan
 * transparan sebagai override global (spec §3.6).
 *
 * Continuation sheet (addendum §1.1): fasilitas dikelompokkan per lembar
 * (5 kolom per lembar); subtotal per lembar HANYA informatif — Zta GLOBAL =
 * Σ seluruh fasilitas semua lembar (baris 14 worksheet). Formulir cetak L-1
 * TIDAK diubah (kolom koordinat/sunset hanya di panel ini).
 */

import type { IamsarFormStore } from '@/lib/sar/iamsarFormState';
import {
  addDaysIso,
  deriveZtaOpDate,
  readZtaSunsetOverride,
  readZtaSunsetRef,
  ztaDatumPairOf,
  ztaGlobalSunsetOverride,
  ztaTzOffsetHours,
} from '@/lib/sar/iamsarFormState';
import {
  resolveZtaFacilityDatum,
  ZTA_SUNSET_REF_OPTIONS,
  type ZtaDatumPoint,
} from '@/lib/sar/iamsarZtaDatumRef';
import type { IamsarEngineResults } from '@/methods/iamsar/forms/types';
import { useState } from 'react';
import { formatHoursHm } from '@/methods/iamsar/sunset';
import { IamsarEditionLine } from '../ProvenanceBadges';
import CoordinateInput, { useCoordinateFormat } from '../CoordinateInput';
import { IamsarCoordFormatButton, IamsarCoordValue } from './IamsarCoordFormatControls';
import { AlertTriangle, CalendarClock, Clock, Moon, Sun } from 'lucide-react';

const inputCls =
  'w-full rounded border border-slate-300 bg-white px-1.5 py-1 text-xs font-sans focus:border-emerald-500 focus:outline-none';

const num2 = (v: number | null | undefined, d = 2): string =>
  v === null || v === undefined || !Number.isFinite(v) ? '—' : v.toFixed(d);

const FACILITIES_PER_SHEET = 5;
/** Batas lembar continuation sheet L-1 (harus sama dengan l1Sheets). */
const L1_MAX_SHEETS = 6;

const NOAA_METHOD_TEXT =
  'NOAA — algoritma surya Meeus low-precision, zenith 90.833° (dataset NOAA Solar Calculator); dihitung dari koordinat efektif Sunset Reference & tanggal kalender lokal KEDATANGAN fasilitas (bukan tabel kota/statis); zona waktu lokal eksplisit. Perbedaan ±1–2 menit dengan tabel/website online = perbedaan sumber/metode, bukan kesalahan program.';

export interface IamsarZtaEtaPanelProps {
  store: IamsarFormStore;
  results: IamsarEngineResults;
  setStore: (s: IamsarFormStore) => void;
}

/**
 * SEKSI DATUM SUNSET SATU FASILITAS (spec §3/§9): select Sunset Reference,
 * status, koordinat efektif (DMS default + tombol format), Local ETA Date,
 * Local Sunset Time (Both → kedua sunset + yang terpilih), Planner Override.
 */
function FacilityDatumSection({
  store,
  c,
  set,
  designation,
  datumLeft,
  datumRight,
  etaH,
  etaDayOffset,
  opDate,
}: {
  store: IamsarFormStore;
  c: number;
  set: (key: string) => (value: string) => void;
  designation: string;
  datumLeft: ZtaDatumPoint | null;
  datumRight: ZtaDatumPoint | null;
  etaH: number | null;
  etaDayOffset: number | null;
  opDate: string;
}) {
  const [format] = useCoordinateFormat();
  const [ovDraftLat, setOvDraftLat] = useState<number | null>(null);
  const [ovDraftLng, setOvDraftLng] = useState<number | null>(null);
  const [ovErr, setOvErr] = useState('');

  const ref = readZtaSunsetRef(store, c);
  const override = readZtaSunsetOverride(store, c);
  const globalOv = ztaGlobalSunsetOverride(store);
  const tz = ztaTzOffsetHours(store);
  const arrivalIso = etaH !== null && etaDayOffset !== null ? addDaysIso(opDate, etaDayOffset) : null;
  const resolution = resolveZtaFacilityDatum(
    ref,
    ztaDatumPairOf(datumLeft, datumRight),
    override,
    globalOv,
    arrivalIso ?? opDate,
    tz,
  );

  const confirmOverride = () => {
    const lat = ovDraftLat;
    const lng = ovDraftLng;
    if (
      lat === null || lng === null ||
      !Number.isFinite(lat) || !Number.isFinite(lng)
    ) {
      setOvErr('Koordinat override belum lengkap / bukan angka yang valid — lengkapi kedua field.');
      return;
    }
    if (lat === 0 && lng === 0) {
      setOvErr('Koordinat masih 0,0 — masukkan koordinat referensi yang sebenarnya (bukan kosong).');
      return;
    }
    setOvErr('');
    // Nilai internal disimpan sebagai signed derajat desimal (spec §8.6) —
    // data TERPISAH dari G.1/G.2 Datum Worksheet.
    set(`zta.c${c}.ovLat`)(String(lat));
    set(`zta.c${c}.ovLng`)(String(lng));
    set(`zta.c${c}.ovFmt`)(format);
  };

  const cancelOverride = () => {
    set(`zta.c${c}.ovLat`)('');
    set(`zta.c${c}.ovLng`)('');
    set(`zta.c${c}.ovFmt`)('');
    setOvDraftLat(null);
    setOvDraftLng(null);
    setOvErr('');
  };

  return (
    <div className="mt-2 rounded-md border border-slate-200 bg-white p-2">
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-[10px] font-bold uppercase tracking-tight text-slate-600">
          Datum Sunset Reference — kolom {c}
        </span>
        {designation.trim() !== '' && (
          <span className="rounded bg-indigo-100 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-800">
            Sub-area designation: {designation}
          </span>
        )}
        {ref === '' && (
          <span className="rounded border border-amber-400 bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-900">
            Sunset Reference Required
          </span>
        )}
        {override && (
          <span className="rounded border border-emerald-400 bg-emerald-100 px-1.5 py-0.5 text-[10px] font-bold text-emerald-900">
            Planner Override{override.fmt ? ` — dimasukkan sebagai ${override.fmt.toUpperCase()}` : ''}
          </span>
        )}
        <span className="ml-auto">
          <IamsarCoordFormatButton />
        </span>
      </div>

      <div className="mt-2 grid gap-2 sm:grid-cols-4">
        <label className="block sm:col-span-2">
          <span className="text-[10px] font-semibold text-slate-500">
            Sunset Reference — referensi datum untuk sunset fasilitas ini (keputusan planner)
          </span>
          <select
            value={ref}
            onChange={(e) => set(`zta.c${c}.sunsetRef`)(e.target.value)}
            className={inputCls}
          >
            {ZTA_SUNSET_REF_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </label>
        <div>
          <span className="text-[10px] font-semibold text-slate-500">Datum Latitude (efektif)</span>
          <div className="rounded border border-slate-200 bg-slate-50 px-1.5 py-1">
            <IamsarCoordValue value={resolution.usedPoint ? resolution.usedPoint.lat : null} axis="lat" />
          </div>
        </div>
        <div>
          <span className="text-[10px] font-semibold text-slate-500">Datum Longitude (efektif)</span>
          <div className="rounded border border-slate-200 bg-slate-50 px-1.5 py-1">
            <IamsarCoordValue value={resolution.usedPoint ? resolution.usedPoint.lng : null} axis="lng" />
          </div>
        </div>
        <div>
          <span className="text-[10px] font-semibold text-slate-500">Coordinate Format</span>
          <div className="rounded border border-slate-200 bg-slate-50 px-1.5 py-1 font-semibold text-slate-700">
            {format.toUpperCase()}
            <span className="ml-1 text-[10px] font-normal text-slate-500">
              ({format === 'dms' ? 'derajat° menit′ detik″' : format === 'dm' ? 'derajat° menit desimal′' : 'derajat desimal — tanda = belahan'})
            </span>
          </div>
        </div>
        <div>
          <span className="text-[10px] font-semibold text-slate-500">Local ETA Date</span>
          <div className="rounded border border-slate-200 bg-white px-1.5 py-1 font-mono font-bold text-slate-800">
            {arrivalIso ?? '—'}
            {col_crossesMidnightHint(etaH)}
          </div>
        </div>
        <div>
          <span className="text-[10px] font-semibold text-slate-500">Local Sunset Time</span>
          <div className="rounded border border-slate-200 bg-white px-1.5 py-1 font-mono font-bold text-slate-800">
            {ref !== '' && arrivalIso !== null && resolution.selectedSunsetH !== null
              ? formatHoursHm(resolution.selectedSunsetH)
              : '—'}
          </div>
        </div>
        <div>
          <span className="text-[10px] font-semibold text-slate-500">Sumber koordinat sunset</span>
          <div className="rounded border border-slate-200 bg-slate-50 px-1.5 py-1 text-[10px] font-semibold text-slate-700">
            {ref === '' ? '— pilih referensi —' : resolution.usedSource ?? 'koordinat belum tersedia'}
          </div>
        </div>
        <div>
          <span className="text-[10px] font-semibold text-slate-500">NOAA calculation method</span>
          <div className="rounded border border-slate-200 bg-slate-50 px-1.5 py-1 text-[10px] text-slate-600" title={NOAA_METHOD_TEXT}>
            NOAA Meeus low-precision, zenith 90.833°, tanggal kedatangan lokal
          </div>
        </div>
      </div>

      {/* BOTH Datum Points — kedua sunset TERPISAH + yang terpilih (spec §3.3). */}
      {ref === 'BOTH' && !override && (resolution.g1 || resolution.g2) && (
        <div className="mt-2 grid gap-2 sm:grid-cols-3">
          <div className="rounded border border-slate-200 bg-slate-50 p-2">
            <span className="text-[10px] font-semibold text-slate-500">G.1 — Left of Downwind</span>
            <div className="font-mono text-[11px] font-bold text-slate-800">
              <IamsarCoordValue value={datumLeft ? datumLeft.lat : null} axis="lat" />{' '}
              <IamsarCoordValue value={datumLeft ? datumLeft.lng : null} axis="lng" />
            </div>
            <div className="mt-0.5 text-[11px] text-slate-700">
              Sunset: <b>{resolution.g1?.sunsetH !== null && resolution.g1 ? formatHoursHm(resolution.g1.sunsetH) : '—'}</b>
            </div>
          </div>
          <div className="rounded border border-slate-200 bg-slate-50 p-2">
            <span className="text-[10px] font-semibold text-slate-500">G.2 — Right of Downwind</span>
            <div className="font-mono text-[11px] font-bold text-slate-800">
              <IamsarCoordValue value={datumRight ? datumRight.lat : null} axis="lat" />{' '}
              <IamsarCoordValue value={datumRight ? datumRight.lng : null} axis="lng" />
            </div>
            <div className="mt-0.5 text-[11px] text-slate-700">
              Sunset: <b>{resolution.g2?.sunsetH !== null && resolution.g2 ? formatHoursHm(resolution.g2.sunsetH) : '—'}</b>
            </div>
          </div>
          <div className="rounded border border-emerald-300 bg-emerald-50 p-2">
            <span className="text-[10px] font-semibold text-emerald-700">Selected Sunset Time (batas daylight)</span>
            <div className="font-mono text-[11px] font-bold text-emerald-900">
              {resolution.selectedSunsetH !== null ? formatHoursHm(resolution.selectedSunsetH) : '—'} — lebih awal dari kedua datum
            </div>
          </div>
        </div>
      )}

      {/* Catatan transparansi (kebijakan Both, override, koordinat hilang). */}
      {ref !== '' && resolution.notes.length > 0 && (
        <ul className="mt-2 space-y-0.5">
          {resolution.notes.map((n, i) => (
            <li key={i} className="text-[10px] leading-relaxed text-slate-500">
              • {n}
            </li>
          ))}
        </ul>
      )}
      {ref === '' && (
        <p className="mt-2 rounded border border-amber-300 bg-amber-50 px-2 py-1 text-[10px] font-semibold text-amber-900">
          {resolution.notes[0]} Daylight Hours Remaining final, T, Z, dan Zta untuk fasilitas ini tidak
          dihasilkan sebelum referensi ditetapkan — sistem tidak memilih G.1/G.2/Both secara otomatis.
        </p>
      )}
      {ref !== '' && arrivalIso === null && (
        <p className="mt-2 text-[10px] font-semibold text-slate-500">
          ETA on-scene belum ada — tanggal kedatangan lokal (dan sunset terikat tanggal) belum dapat
          ditentukan; isi keberangkatan + transit (atau lembar Alokasi Aset) terlebih dahulu.
        </p>
      )}

      {/* PLANNER OVERRIDE (spec §8) — data terpisah; koordinat asli G.1/G.2
          tetap tersimpan; format awal DMS mengikuti format bersama; input
          pakai CoordinateInput (kotak derajat/menit/detik + belahan). */}
      <details className="mt-2 rounded-md border border-slate-200 bg-slate-50 p-2" open={false}>
        <summary className="cursor-pointer text-[10px] font-bold uppercase tracking-tight text-slate-600">
          Planner Override — koordinat referensi lain (opsional)
        </summary>
        <p className="mt-1.5 text-[10px] leading-relaxed text-slate-500">
          Gunakan hanya bila planner memakai koordinat referensi selain G.1/G.2 (mis. koordinat
          representatif area line datum). Nilai disimpan TERPISAH (signed derajat desimal) — koordinat
          asli G.1/G.2 Datum Worksheet TIDAK ditimpa. Pergantian format tampilan saja BUKAN override.
          {override && (
            <>
              {' '}Override aktif:{' '}
              <IamsarCoordValue value={override.lat} axis="lat" />{' '}
              <IamsarCoordValue value={override.lng} axis="lng" />
              {' '}· sumber koordinat per referensi: G.1{' '}
              <IamsarCoordValue value={datumLeft ? datumLeft.lat : null} axis="lat" />{' '}
              <IamsarCoordValue value={datumLeft ? datumLeft.lng : null} axis="lng" />
              {' '}, G.2{' '}
              <IamsarCoordValue value={datumRight ? datumRight.lat : null} axis="lat" />{' '}
              <IamsarCoordValue value={datumRight ? datumRight.lng : null} axis="lng" />.
            </>
          )}
        </p>
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          <div>
            <span className="text-[10px] font-semibold text-slate-500">Override Latitude</span>
            <CoordinateInput
              axis="lat"
              value={ovDraftLat ?? 0}
              onChange={(v) => setOvDraftLat(v)}
              aria-label={`Kolom ${c} — override latitude`}
            />
          </div>
          <div>
            <span className="text-[10px] font-semibold text-slate-500">Override Longitude</span>
            <CoordinateInput
              axis="lng"
              value={ovDraftLng ?? 0}
              onChange={(v) => setOvDraftLng(v)}
              aria-label={`Kolom ${c} — override longitude`}
            />
          </div>
        </div>
        {ovErr !== '' && (
          <p className="mt-1.5 rounded border border-rose-300 bg-rose-50 px-2 py-1 text-[10px] font-semibold text-rose-700">
            {ovErr}
          </p>
        )}
        <div className="mt-2 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={confirmOverride}
            className="rounded bg-emerald-700 px-2 py-1 text-[10px] font-bold text-white hover:bg-emerald-600"
          >
            Gunakan Override (simpan internal DD)
          </button>
          {override && (
            <button
              type="button"
              onClick={cancelOverride}
              className="rounded border border-slate-300 bg-white px-2 py-1 text-[10px] font-bold text-slate-700 hover:bg-slate-100"
            >
              Batalkan Override — kembali ke G.1/G.2
            </button>
          )}
        </div>
      </details>
    </div>
  );
}

/** Tanda kecil "(+n hari)" pada Local ETA Date bila kedatangan lintas hari. */
function col_crossesMidnightHint(etaH: number | null): string {
  if (etaH === null || etaH < 24) return '';
  return ` (+${Math.floor(etaH / 24)} hari — lintas tengah malam)`;
}

export default function IamsarZtaEtaPanel({ store, results, setStore }: IamsarZtaEtaPanelProps) {
  const set = (key: string) => (value: string) =>
    setStore({ ...store, values: { ...store.values, [key]: value } });

  const datumLeft = results.datum ? results.datum.datumLeft : null;
  const datumRight = results.datum ? results.datum.datumRight : null;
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
        <IamsarEditionLine source="master prompt §6/§7/§8 + addendum §1-§4 + spec datum sunset — Datum G.1/G.2 Sunset Reference per Search Facility · Both = sunset lebih awal (kebijakan aplikasi) · koordinat DMS default + tombol DMS/DDM/DD · Zta global semua lembar" />
      </div>

      <section className="rounded-lg border border-sky-200 bg-sky-50/60 p-3">
        <h3 className="text-xs font-bold text-slate-800">Search Conditions — common source for WS 2</h3>
        <p className="mt-0.5 text-[10px] text-slate-600">Input visibility and operation-time weather once here. WS 2 reads these fields and flags missing or conflicting lookup data.</p>
        <div className="mt-2 grid gap-2 sm:grid-cols-3 lg:grid-cols-6">
          <label className="block text-[10px] font-semibold text-slate-600">Search environment
            <select value={store.values['zta.searchEnvironment'] ?? ''} onChange={(e) => set('zta.searchEnvironment')(e.target.value)} className={inputCls}>
              <option value="">Select…</option><option value="maritime">Maritime</option><option value="land">Land</option>
            </select>
          </label>
          <label className="block text-[10px] font-semibold text-slate-600">Visibility actual (NM)
            <input type="number" min="0" step="any" value={store.values['zta.visNm'] ?? ''} onChange={(e) => set('zta.visNm')(e.target.value)} className={inputCls} />
          </label>
          <label className="block text-[10px] font-semibold text-slate-600">Search wind (kt)
            <input type="number" min="0" step="any" value={store.values['zta.windSpeedKts'] ?? ''} onChange={(e) => set('zta.windSpeedKts')(e.target.value)} className={inputCls} />
          </label>
          <label className="block text-[10px] font-semibold text-slate-600">Sea state / wave (m)
            <input type="number" min="0" step="any" value={store.values['zta.seaStateM'] ?? ''} onChange={(e) => set('zta.seaStateM')(e.target.value)} className={inputCls} />
          </label>
          <label className="block text-[10px] font-semibold text-slate-600">Observation time / source
            <input type="text" value={store.values['zta.weatherSourceTime'] ?? ''} onChange={(e) => set('zta.weatherSourceTime')(e.target.value)} placeholder="time · report/source" className={inputCls} />
          </label>
          <label className="block text-[10px] font-semibold text-slate-600">Observation location
            <input type="text" value={store.values['zta.weatherLocation'] ?? ''} onChange={(e) => set('zta.weatherLocation')(e.target.value)} placeholder="search area" className={inputCls} />
          </label>
        </div>
        {store.values['zta.searchEnvironment'] === 'land' && (
          <label className="mt-2 block max-w-sm text-[10px] font-semibold text-slate-600">Terrain / vegetation category (N-10)
            <select value={store.values['zta.terrainBandN10'] ?? ''} onChange={(e) => set('zta.terrainBandN10')(e.target.value)} className={inputCls}>
              <option value="">Select terrain…</option><option value="light">Light (15–60% vegetation or hilly)</option><option value="moderate">Moderate (60–85% or mountainous)</option><option value="heavy">Heavy (&gt;85% vegetation)</option>
            </select>
          </label>
        )}
      </section>

      {/* (1) Acuan waktu & koordinat Datum Worksheet G.1/G.2 — dua titik
             TERPISAH (Appendix K); tampil DMS default + tombol format. */}
      <div className="rounded-lg border border-slate-200 bg-white p-3">
        <div className="flex items-center gap-1.5 font-bold text-slate-800">
          <Sun className="h-3.5 w-3.5 text-amber-500" />
          Acuan Datum Time &amp; koordinat Datum G.1/G.2 — metode sunset NOAA (IAMSAR Vol II App. K/L)
        </div>
        <div className="mt-2 grid gap-2 sm:grid-cols-3">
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
              value={op.opDate}
              onChange={(e) => set('zta.opDate')(e.target.value)}
              className={inputCls}
            />
          </label>
          <label className="block">
            <span className="text-[10px] font-semibold text-slate-500">Zona waktu (jam, +7 WIB)</span>
            <input
              type="number"
              step="0.5"
              value={store.values['zta.tzOffset'] ?? ''}
              placeholder={String(ztaTzOffsetHours(store))}
              onChange={(e) => set('zta.tzOffset')(e.target.value)}
              className={inputCls}
            />
          </label>
        </div>
        <div className="mt-2 grid items-end gap-2 sm:grid-cols-3">
          <div className="rounded border border-slate-200 bg-slate-50 px-2 py-1.5">
            <span className="text-[10px] font-semibold text-slate-500">
              Datum G.1 — Latitude/Longitude (left of downwind) — otomatis dari Datum Worksheet, read-only
            </span>
            <div className="font-mono text-[11px] font-bold text-slate-800">
              <IamsarCoordValue value={datumLeft ? datumLeft.lat : null} axis="lat" />{' '}
              <IamsarCoordValue value={datumLeft ? datumLeft.lng : null} axis="lng" />
            </div>
          </div>
          <div className="rounded border border-slate-200 bg-slate-50 px-2 py-1.5">
            <span className="text-[10px] font-semibold text-slate-500">
              Datum G.2 — Latitude/Longitude (right of downwind) — otomatis dari Datum Worksheet, read-only
            </span>
            <div className="font-mono text-[11px] font-bold text-slate-800">
              <IamsarCoordValue value={datumRight ? datumRight.lat : null} axis="lat" />{' '}
              <IamsarCoordValue value={datumRight ? datumRight.lng : null} axis="lng" />
            </div>
          </div>
          <div className="text-center sm:text-left">
            <IamsarCoordFormatButton />
            <p className="mt-1 text-[9px] text-slate-500">
              Format berlaku serentak untuk seluruh tampilan/input koordinat panel — nilai internal &amp; hasil perhitungan tidak berubah.
            </p>
          </div>
        </div>
        <p className="mt-2 rounded border border-slate-200 bg-slate-50 px-1.5 py-1 text-[11px] text-slate-600">
          {NOAA_METHOD_TEXT} Koordinat G.1/G.2 diambil OTOMATIS dari Datum Worksheet (dua titik
          terpisah — tidak dirata-rata); sunset per fasilitas mengikuti Sunset Reference yang dipilih
          planner pada kartu di bawah. Bila planner memakai koordinat representatif lain → Planner
          Override per fasilitas (data terpisah, sumber ditampilkan).
        </p>
        {!results.datum && (
          <p className="mt-2 text-[11px] font-semibold text-amber-700">
            Koordinat Datum G.1/G.2 belum tersedia — lengkapi Datum Worksheet bagian G (datum
            divergen akibat leeway) bila kasus memakai dua titik datum.
          </p>
        )}
      </div>

      {/* (2) Per fasilitas — DIMEKKAN PER LEMBAR L-1 (continuation sheet §1.1);
             subtotal per lembar hanya informatif. */}
      <div className="rounded-lg border border-slate-200 bg-white p-3">
        <div className="flex items-center gap-1.5 font-bold text-slate-800">
          <Clock className="h-3.5 w-3.5 text-sky-600" />
          ETA on-scene, sunset per Search Facility &amp; daylight hours remaining — per lembar L-1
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
                    ? addDaysIso(op.opDate, col.etaDayOffset)
                    : null;
                  const nightDecision = store.values[`zta.c${c}.night`] ?? '';
                  const designation =
                    store.values[`zta.c${c}.r1`] ?? col.allocation?.assignedSubArea ?? '';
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

                      {/* SEKSI DATUM SUNSET — select referensi, koordinat
                          efektif, sunset, override (spec §3/§9). */}
                      <FacilityDatumSection
                        store={store}
                        c={c}
                        set={set}
                        designation={designation}
                        datumLeft={datumLeft}
                        datumRight={datumRight}
                        etaH={col.etaH}
                        etaDayOffset={col.etaDayOffset}
                        opDate={op.opDate}
                      />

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
                        {' '}· Sunset lokal: <b className="text-slate-700">
                          {col.sunsetH !== null
                            ? `${formatHoursHm(col.sunsetH)} (${arrivalIso ?? op.opDate}${col.etaDayOffset ? ' — tanggal kedatangan, addendum §3.1' : ''})`
                            : '—'}
                        </b>
                        {' '}· OSE: {col.oseSource === 'allocation' ? num2(col.allocation?.oseH) : (store.values[`zta.c${c}.r4`] ?? '') || 'belum ada'}
                        {' '}· V cari: {col.vSource === 'allocation' ? num2(col.allocation?.vKts, 1) : (store.values[`zta.c${c}.r3`] ?? '') || 'belum ada'}
                        {' '}· ETA sumber: {col.etaManual ? 'input manual' : col.allocation && col.transitGoSource === 'allocation' ? 'Alokasi Aset (dep + transit Go)' : 'panel (dep + transit Go)'}
                        {' '}· Sunset sumber: NOAA (zenith 90.833°) tanggal kedatangan lokal — koordinat mengikuti Sunset Reference fasilitas.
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
