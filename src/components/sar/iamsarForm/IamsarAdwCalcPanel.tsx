'use client';

/**
 * PANEL PERHITUNGAN ADW (K-6/K-7) GAYA WORKSHEET AusSAR — permintaan
 * operator: cara penghitungan, FORMAT KOORDINAT, dan FORMAT TANGGAL-WAKTU
 * meniru AeronauticalDriftWorksheet profil AusSAR:
 *  - A.1 Date/time (UTC): DUA kotak — tanggal format Basarnas "17 Nov 2026"
 *    (TANPA jam) + jam HHMM (huruf Z SUDAH tercetak di template — nilai
 *    TIDAK menambahkan Z lagi). Ketikan format/zona apa pun (mis. "15.56
 *    WIT", "171847G NOV 2026") dinormalisasi otomatis via toBasarnasTimeFormat
 *    (aswTime.ts — satu sumber konversi dengan tab Hitung Dasar profil
 *    AusSAR) → HHMM; geser hari konversi otomatis memindahkan tanggal.
 *  - A.2 / C.3 Latitude-longitude: KOORDINAT TERSTRUKTUR CoordinateInput
 *    (DMS °′″ / DM / desimal + pilihan hemisfer N-S/E-W — komponen yang
 *    sama dipakai ADW AusSAR), disimpan sebagai teks DERAJAT-MENIT-DETIK
 *    ("6-52-08S", seragam seluruh worksheet IAMSAR) pada kunci store yang
 *    sama agar form asli PDF, engine, peta, dan ekspor tetap sinkron.
 *    Huruf belahan dilingkari template — TIDAK diketik ulang di overlay.
 *  - Part B dua pass (pesawat p1 / parasut p2) + part C parasut zero-glide,
 *    hasil engine ditampilkan per baris (B.3/B.6/B.7/B.8/B.11/B.12/B.13/
 *    B.14, C.6/C.7/C.10/C.12).
 *
 * Menulis di panel ini = menulis pada kunci store form asli (adw.*) —
 * sumber tunggal; tidak ada state kedua.
 */
import { useMemo, useState } from 'react';
import { Plane, Umbrella } from 'lucide-react';
import type { IamsarFormStore } from '@/lib/sar/iamsarFormState';
import { lookupValue } from '@/lib/sar/iamsarFormState';
import type { IamsarEngineResults } from '@/methods/iamsar/forms/types';
import CoordinateFieldPopup from '../CoordinateFieldPopup';
import { parseDegText } from '@/lib/sar/iamsarWs1State';
import { formatDmsDisplay, formatDmsPair } from '@/methods/iamsar/forms/overlay';
import {
  describeBasarnasUtcConversion,
  formatBasarnasDateMmdd,
  roundHalfUpToMinute,
  shiftBasarnasDateLabel,
  toBasarnasTimeFormat,
} from '@/methods/aussar/aswTime';
import { addMinutesToHhmm } from '@/methods/iamsar/engine/adwK6';
import IamsarTabLink from '../iamsar/IamsarTabLink';

const fmtNum = (v: number | null | undefined, d = 1): string =>
  v === null || v === undefined || !Number.isFinite(v) ? '' : v.toFixed(d);

/** Kaki (ft) dengan pemisah ribuan titik — SAMA dengan worksheet ADW AusSAR. */
const formatFt = (val: number | null | undefined): string => {
  if (val === null || val === undefined || !Number.isFinite(val)) return '';
  return Math.round(val)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, '.');
};

/**
 * Angka hasil hitung dengan maksimal 4 desimal — SAMA dengan worksheet ADW
 * AusSAR (AeronauticalDriftWorksheet.formatNum4): koma pendek tampil apa
 * adanya, koma panjang dibulatkan ke 4 desimal dan nol di akhir dipangkas
 * (4797.5 → "4797.5"; 8.128999… → "8.129"; 25.743333… → "25.7433").
 * Dipakai penjabaran B.7 (B.3 ÷ B.6) sesuai worksheet AusSAR.
 */
const formatNum4 = (val: number | null | undefined): string => {
  if (val === null || val === undefined || !Number.isFinite(val)) return '';
  return val
    .toFixed(4)
    .replace(/(\.\d*?)0+$/, '$1')
    .replace(/\.$/, '');
};

const ROW_LABEL = 'text-slate-700';
const CELL_INPUT =
  'rounded border border-slate-300 bg-white px-1.5 py-1 text-center font-mono text-xs text-blue-900 focus:border-sky-500 focus:outline-none';
const CELL_RO =
  'rounded border border-slate-200 bg-slate-50 px-1.5 py-1 text-center font-mono text-xs font-bold text-slate-800';
const SECTION_TITLE = 'flex items-center gap-2 border-b border-slate-300 pb-1 text-sm font-bold text-slate-950';

export interface IamsarAdwCalcPanelProps {
  store: IamsarFormStore;
  results: IamsarEngineResults;
  setValue: (key: string, value: string) => void;
  /** Pass aktif part B — sinkron dengan toggle di tab worksheet. */
  activePass: 'p1' | 'p2';
}

export default function IamsarAdwCalcPanel({
  store,
  results,
  setValue,
  activePass,
}: IamsarAdwCalcPanelProps) {
  const [timeConverted, setTimeConverted] = useState<string | null>(null);
  const passResult = activePass === 'p1' ? results.adwPass1 : results.adwPass2;
  const awa = results.awa;

  const v = (key: string) => lookupValue(store, key);
  const passKey = (id: string) => `adw.${activePass}.${id}`;

  const setCoord = (key: string, deg: number, axis: 'lat' | 'lng') => {
    const dms = formatDmsDisplay(deg, axis);
    // Kanonik store: DMS ber-simbol + spasi + huruf belahan ("06° 30' 50\" S").
    // Overlay worksheet menampilkan TANPA huruf (belahan dilingkari template).
    setValue(key, `${dms.text} ${dms.hemi}`);
  };

  /** Normalisasi kotak tanggal → format Basarnas MMDD numerik (27 Maret → "0327"). */
  const normalizeDateMmdd = (key: string, raw: string) => {
    const mmdd = formatBasarnasDateMmdd(raw);
    if (mmdd && mmdd !== raw.trim()) setValue(key, mmdd);
  };

  const a1Time = v('adw.A.1-time');
  const b13Time = useMemo(() => {
    if (passResult?.tdMin === null || !passResult) return '';
    const t = addMinutesToHhmm(a1Time, passResult.tdMin);
    return t ?? '';
  }, [a1Time, passResult]);

  /** Normalisasi waktu A.1 gaya AusSAR: format/zona apa pun → HHMM (Z tercetak
   *  template — nilai tanpa Z). Geser hari konversi otomatis dipindahkan ke
   *  kotak tanggal (format Basarnas, tanpa jam). */
  const normalizeA1Time = (raw: string) => {
    const info = describeBasarnasUtcConversion(raw, v('adw.A.1-date'));
    const norm = toBasarnasTimeFormat(raw, v('adw.A.1-date'));
    if (!info || !norm) {
      setTimeConverted(null);
      return;
    }
    const hhmm = norm.slice(-4);
    if (hhmm && hhmm !== raw.trim()) setValue('adw.A.1-time', hhmm);
    if (typeof info.dayShift === 'number' && info.dayShift !== 0) {
      const shifted = shiftBasarnasDateLabel(v('adw.A.1-date'), info.dayShift);
      if (shifted) setValue('adw.A.1-date', shifted);
    }
    setTimeConverted(
      `Konversi otomatis ke UTC: ${info.utcTimeText} Z → disimpan ${hhmm} (huruf Z sudah tercetak pada template)` +
        (typeof info.dayShift === 'number' && info.dayShift !== 0
          ? ` (tanggal otomatis digeser ${info.dayShift > 0 ? '+' : ''}${info.dayShift} hari)`
          : ''),
    );
  };

  const endPos = passResult?.endPos ?? null;

  return (
    <div className="space-y-4 text-xs text-slate-900">
      {/* Banner hasil */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-slate-900 pb-2">
        <div>
          <p className="text-sm font-black uppercase tracking-tight text-slate-950">
            Aeronautical drift worksheet
          </p>
          <p className="text-[11px] text-slate-500">
            Panel perhitungan — cara worksheet AusSAR (koordinat &amp; waktu terstruktur)
          </p>
        </div>
        <span className="rounded border border-sky-300 bg-sky-100 px-3 py-1 font-mono text-xs font-bold text-sky-950">
          {passResult && passResult.daDirDegT !== null && passResult.daNm !== null
            ? `B.12 da: ${passResult.daDirDegT.toFixed(1)}°T / ${passResult.daNm.toFixed(1)} NM`
            : 'belum valid'}
        </span>
      </div>

      {/* SECTION A — Estimated incident/bailout position */}
      <div className="space-y-2">
        <div className={SECTION_TITLE}>
          <span className="font-serif text-base">A</span>
          <span>Estimated incident/bailout position</span>
        </div>
        <div className="space-y-1.5 pl-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="w-4 font-bold text-slate-900">1</span>
            <span className="w-40 text-slate-700">
              Date/time (UTC)
              <div className="text-[9px] italic text-slate-500">
                tanggal format Basarnas (tanpa jam) + jam HHMM — huruf Z sudah tercetak di template
              </div>
            </span>
            <input
              type="text"
              value={v('adw.A.1-date')}
              placeholder="17 Nov 2026"
              onBlur={(e) => normalizeDateMmdd('adw.A.1-date', e.target.value)}
              onChange={(e) => setValue('adw.A.1-date', e.target.value)}
              title="A.1 — tanggal kejadian, format Basarnas dd MMM yyyy (tanpa jam); jam di kotak berikutnya"
              className={`${CELL_INPUT} w-28`}
            />
            <input
              type="text"
              value={a1Time}
              placeholder="0656"
              onBlur={(e) => normalizeA1Time(e.target.value)}
              onChange={(e) => setValue('adw.A.1-time', e.target.value)}
              title="A.1 — jam kejadian HHMM (Z tercetak template, JANGAN menambah Z); ketik format/zona apa pun (mis. 15.56 WIT) — dikonversi ke UTC seperti tab Hitung Dasar"
              className={`${CELL_INPUT} w-20`}
            />
            <span className="font-bold text-slate-900" title="Huruf Z tercetak pada template — nilai jam tidak menambah Z lagi">Z</span>
          </div>
          {timeConverted && (
            <div className="pl-6 text-[9px] italic text-emerald-700">
              {timeConverted}{' '}
              <IamsarTabLink tab="basic-calc" label="Buka konversi Hitung Dasar" />
            </div>
          )}
          <div className="flex flex-wrap items-center gap-2">
            <span className="w-4 font-bold text-slate-900">2</span>
            <span className="w-40 text-slate-700">
              Latitude, longitude
              <div className="text-[9px] italic text-slate-500">
                klik kotak → popup Derajat°/Menit&apos;/Detik&quot; + N-S/E-W (belahan dilingkari template)
              </div>
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <CoordinateFieldPopup
                axis="lat"
                value={parseDegText(v('adw.A.2-lat')) ?? 0}
                onChange={(lat) => setCoord('adw.A.2-lat', lat, 'lat')}
                label="A.2 — Latitude insiden/bailout (belahan N/S dilingkari template)"
                aria-label="A.2 incident latitude"
              />
              <CoordinateFieldPopup
                axis="lng"
                value={parseDegText(v('adw.A.2-lng')) ?? 0}
                onChange={(lng) => setCoord('adw.A.2-lng', lng, 'lng')}
                label="A.2 — Longitude insiden/bailout (belahan E/W dilingkari template)"
                aria-label="A.2 incident longitude"
              />
            </div>
          </div>
        </div>
      </div>

      {/* SECTION B — Aircraft/parachute glide displacement */}
      <div className="space-y-2">
        <div className={SECTION_TITLE}>
          <span className="font-serif text-base">B</span>
          <span>Aircraft/parachute glide displacement (da/p)</span>
          {/* Pass toggle — sinkron dengan toggle tab worksheet */}
          <span className="ml-auto flex items-center overflow-hidden rounded border border-slate-300 text-[10px] font-bold">
            <span className="flex items-center gap-1 bg-sky-50 px-2 py-1 text-sky-900">
              <Plane className="h-3 w-3" aria-hidden /> Pass 1 · aircraft
            </span>
            <span className="flex items-center gap-1 bg-amber-50 px-2 py-1 text-amber-900">
              <Umbrella className="h-3 w-3" aria-hidden /> Pass 2 · parachute
            </span>
          </span>
        </div>
        <p className="pl-4 text-[10px] italic text-slate-500">
          Part B dipakai dua kali (instruksi tercetak): pass aktif sekarang{' '}
          <b>{activePass === 'p1' ? '1 — aircraft' : '2 — parachute'}</b> (ganti lewat tombol pass di bilah
          atas tab worksheet). Hasil di bawah menampilkan pass aktif; kotak form asli PDF juga merender
          pass aktif.
        </p>

        <div className="space-y-1.5 pl-4">
          {(
            [
              ['1', 'Incident or bailout/opening altitude (Altmax) ft', 'B.1', 'input'],
              ['2', 'Terminator altitude (Altmin) ft', 'B.2', 'input'],
              ['3', 'Alt loss (Altmax − Altmin) ft', 'B.3', 'ro'],
              ['4', 'Glide ratio (gr; flight manual / Table N-13)', 'B.4', 'input'],
              ['5', 'Glide TASg (kts)', 'B.5', 'input'],
              ['6', activePass === 'p1' ? 'Rate of descent (TASg × 101 / gr) ft/min' : 'Rate of descent (Table N-13) ft/min', 'B.6', activePass === 'p1' ? 'ro' : 'input'],
              ['7', 'Time of descent td = Alt loss / rated (min)', 'B.7', 'ro'],
              ['8', 'Glide distance dg = TASg × td / 60 (NM)', 'B.8', 'ro'],
              ['9', 'Descent heading (°T; KOSONG = tidak diketahui)', 'B.9', 'input'],
            ] as const
          ).map(([n, label, id, kind]) => {
            // B.7 — penjabaran gaya worksheet ADW AusSAR: nilai desimal maks
            // 4 desimal + satuan "min" + hitungan pembulatan inline
            // (B.3 ÷ B.6 → menit utuh SETENGAH-KE-ATAS) pada satu baris
            // (permintaan operator — PERSIS baris 7 worksheet AusSAR:
            // "7.9208 min (12.000 ÷ 1515 → 8 min)").
            if (id === 'B.7') {
              const td = passResult?.tdMin ?? null;
              const altLoss = passResult?.altLossFt ?? null;
              const rated = passResult?.ratedFtMin ?? null;
              const hasBreakdown =
                td !== null && Number.isFinite(td) &&
                altLoss !== null && Number.isFinite(altLoss) &&
                rated !== null && Number.isFinite(rated) && rated > 0;
              return (
                <div key={id} className="flex flex-wrap items-center gap-2 border-b border-slate-100 py-1">
                  <span className="w-4 font-bold text-slate-900">{n}</span>
                  <span className={`min-w-0 flex-1 ${ROW_LABEL}`}>
                    {label}
                    <div className="text-[9px] italic text-slate-500">
                      (hasil desimal; dibulatkan SETENGAH-KE-ATAS ke menit utuh — nilai bulat dipakai B.13, aturan yang sama dengan worksheet AusSAR)
                    </div>
                  </span>
                  <div className={`${CELL_RO} w-28`} title="B.7 — hasil desimal td (maks 4 desimal)">
                    {formatNum4(td)}
                  </div>
                  <span className="font-sans text-xs text-slate-600">min</span>
                  {hasBreakdown && (
                    <span className="text-[9px] leading-none text-slate-600">
                      ({formatFt(altLoss)} ÷ {formatNum4(rated)} → <b>{roundHalfUpToMinute(td)} min</b>)
                    </span>
                  )}
                </div>
              );
            }
            return (
            <div key={id} className="flex flex-wrap items-center gap-2 border-b border-slate-100 py-1">
              <span className="w-4 font-bold text-slate-900">{n}</span>
              <span className={`min-w-0 flex-1 ${ROW_LABEL}`}>{label}</span>
              {kind === 'input' ? (
                <input
                  type="text"
                  inputMode="decimal"
                  value={v(passKey(id))}
                  placeholder="—"
                  onChange={(e) => setValue(passKey(id), e.target.value)}
                  title={`${id} — ${label} (pass ${activePass === 'p1' ? '1 pesawat' : '2 parasut'})`}
                  className={`${CELL_INPUT} w-28`}
                />
              ) : (
                <div className={`${CELL_RO} w-28`}>
                  {id === 'B.3'
                    ? fmtNum(passResult?.altLossFt, 0)
                    : id === 'B.6'
                      ? formatNum4(passResult?.ratedFtMin)
                      : id === 'B.8'
                        ? fmtNum(passResult?.dgNm)
                        : '—'}
                </div>
              )}
            </div>
            );
          })}
          <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 py-1">
            <span className="w-4 font-bold text-slate-900">10</span>
            <span className={`min-w-0 flex-1 ${ROW_LABEL}`}>
              AWAg direction / speed (readback worksheet AWA){' '}
              <IamsarTabLink tab="awa" label="isi di worksheet AWA" />
            </span>
            <div className={`${CELL_RO} w-40`}>
              {awa && awa.awaDirDegT !== null && awa.awaSpeedKts !== null
                ? `${awa.awaDirDegT.toFixed(1)}°T / ${awa.awaSpeedKts.toFixed(2)} kts`
                : '—'}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 py-1">
            <span className="w-4 font-bold text-slate-900">11</span>
            <span className={`min-w-0 flex-1 ${ROW_LABEL}`}>dd — downwind displacement (dd direction = AWA + 180°)</span>
            <div className={`${CELL_RO} w-40`}>
              {passResult?.ddDirDegT != null ? `${fmtNum(passResult.ddDirDegT)}°T / ${fmtNum(passResult.ddNm)} NM` : '—'}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 py-1">
            <span className="w-4 font-bold text-slate-900">12</span>
            <span className={`min-w-0 flex-1 ${ROW_LABEL}`}>da — glide displacement (vector dg ⊕ dd)</span>
            <div className={`${CELL_RO} w-40`}>
              {passResult?.daDirDegT != null ? `${fmtNum(passResult.daDirDegT)}°T / ${fmtNum(passResult.daNm)} NM` : '—'}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 py-1">
            <span className="w-4 font-bold text-slate-900">13</span>
            <span className={`min-w-0 flex-1 ${ROW_LABEL}`}>Date/time at end of glide (A.1 + td)</span>
            <div className={`${CELL_RO} w-40`}>
              {`${v('adw.A.1-date') || '—'} ${b13Time || '—'}`}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 py-1">
            <span className="w-4 font-bold text-slate-900">14</span>
            <span className={`min-w-0 flex-1 ${ROW_LABEL}`}>
              Latitude, longitude at end of glide (WGS-84, DMS; kosong bila heading tidak diketahui)
            </span>
            <div className={`${CELL_RO} w-64`}>
              {endPos
                ? formatDmsPair(endPos.lat, endPos.lng)
                : '— heading tidak diketahui'}
            </div>
          </div>
        </div>
      </div>

      {/* SECTION C — Parachute zero-glide (K-7) */}
      <div className="space-y-2">
        <div className={SECTION_TITLE}>
          <span className="font-serif text-base">C</span>
          <span>Parachute zero-glide displacement (dp)</span>
        </div>
        <div className="space-y-1.5 pl-4">
          <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 py-1">
            <span className="w-4 font-bold text-slate-900">2</span>
            <span className={`w-40 shrink-0 ${ROW_LABEL}`}>
              Date/time (UTC)
              <div className="text-[9px] italic text-slate-500">tanggal Basarnas (tanpa jam) + jam HHMM — Z tercetak template</div>
            </span>
            <input
              type="text"
              value={v('adw.C.2-date')}
              placeholder="17 Nov 2026"
              onBlur={(e) => normalizeDateMmdd('adw.C.2-date', e.target.value)}
              onChange={(e) => setValue('adw.C.2-date', e.target.value)}
              title="C.2 — tanggal, format Basarnas dd MMM yyyy (tanpa jam)"
              className={`${CELL_INPUT} w-28`}
            />
            <input
              type="text"
              value={v('adw.C.2-time')}
              placeholder="0656"
              onBlur={(e) => {
                const norm = toBasarnasTimeFormat(e.target.value, v('adw.C.2-date'));
                if (norm) setValue('adw.C.2-time', norm.slice(-4));
              }}
              onChange={(e) => setValue('adw.C.2-time', e.target.value)}
              title="C.2 — jam HHMM (Z tercetak template, JANGAN menambah Z); format/zona apa pun dikonversi otomatis ke UTC"
              className={`${CELL_INPUT} w-20`}
            />
            <span className="font-bold text-slate-900">Z</span>
          </div>
          <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 py-1">
            <span className="w-4 font-bold text-slate-900">3</span>
            <span className={`w-40 shrink-0 ${ROW_LABEL}`}>
              Latitude, longitude
              <div className="text-[9px] italic text-slate-500">klik kotak → popup DMS — belahan dilingkari template</div>
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <CoordinateFieldPopup
                axis="lat"
                value={parseDegText(v('adw.C.3-lat')) ?? 0}
                onChange={(lat) => setCoord('adw.C.3-lat', lat, 'lat')}
                label="C.3 — Latitude (posisi = LKP/EIP/GP dilingkari di C.1)"
                aria-label="C.3 latitude"
              />
              <CoordinateFieldPopup
                axis="lng"
                value={parseDegText(v('adw.C.3-lng')) ?? 0}
                onChange={(lng) => setCoord('adw.C.3-lng', lng, 'lng')}
                label="C.3 — Longitude"
                aria-label="C.3 longitude"
              />
            </div>
          </div>
          {(
            [
              ['4', 'Parachute opening altitude Altmax (ft)', 'adw.C.4', 'input'],
              ['5', 'Terrain altitude Altmin (ft)', 'adw.C.5', 'input'],
              ['6', 'Alt loss (Altmax − Altmin) ft', 'C.6', 'ro'],
            ] as const
          ).map(([n, label, id, kind]) => (
            <div key={id} className="flex flex-wrap items-center gap-2 border-b border-slate-100 py-1">
              <span className="w-4 font-bold text-slate-900">{n}</span>
              <span className={`min-w-0 flex-1 ${ROW_LABEL}`}>{label}</span>
              {kind === 'input' ? (
                <input
                  type="text"
                  inputMode="decimal"
                  value={v(id)}
                  placeholder="—"
                  onChange={(e) => setValue(id, e.target.value)}
                  title={`${id} — ${label}`}
                  className={`${CELL_INPUT} w-28`}
                />
              ) : (
                <div className={`${CELL_RO} w-28`}>{fmtNum(results.adwC?.altLossFt, 0)}</div>
              )}
            </div>
          ))}
          <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 py-1">
            <span className="w-4 font-bold text-slate-900">7</span>
            <span className={`min-w-0 flex-1 ${ROW_LABEL}`}>
              AWAp direction / speed (readback worksheet AWA){' '}
              <IamsarTabLink tab="awa" label="isi di worksheet AWA" />
            </span>
            <div className={`${CELL_RO} w-40`}>
              {awa && awa.awaDirDegT !== null && awa.awaSpeedKts !== null
                ? `${awa.awaDirDegT.toFixed(1)}°T / ${awa.awaSpeedKts.toFixed(2)} kts`
                : '—'}
            </div>
          </div>
          {(
            [
              ['8', 'dp1 — drift from opening altitude (Table N-14, NM)', 'adw.C.8', 'input'],
              ['9', 'dp2 — drift from terrain altitude (Table N-14, NM)', 'adw.C.9', 'input'],
            ] as const
          ).map(([n, label, id]) => (
            <div key={id} className="flex flex-wrap items-center gap-2 border-b border-slate-100 py-1">
              <span className="w-4 font-bold text-slate-900">{n}</span>
              <span className={`min-w-0 flex-1 ${ROW_LABEL}`}>{label}</span>
              <input
                type="text"
                inputMode="decimal"
                value={v(id)}
                placeholder="—"
                onChange={(e) => setValue(id, e.target.value)}
                title={`${id} — ${label}`}
                className={`${CELL_INPUT} w-28`}
              />
            </div>
          ))}
          <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 py-1">
            <span className="w-4 font-bold text-slate-900">10</span>
            <span className={`min-w-0 flex-1 ${ROW_LABEL}`}>dp — downwind displacement (dp1 − dp2)</span>
            <div className={`${CELL_RO} w-40`}>
              {results.adwC?.dpDirDegT != null
                ? `${fmtNum(results.adwC.dpDirDegT)}°T / ${fmtNum(results.adwC.dpNm)} NM`
                : '—'}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 py-1">
            <span className="w-4 font-bold text-slate-900">11</span>
            <span className={`w-40 shrink-0 ${ROW_LABEL}`}>
              Time of arrival at surface
              <div className="text-[9px] italic text-slate-500">tanggal Basarnas (tanpa jam) + jam HHMM — Z tercetak template</div>
            </span>
            <input
              type="text"
              value={v('adw.C.11-date')}
              placeholder="17 Nov 2026"
              onBlur={(e) => normalizeDateMmdd('adw.C.11-date', e.target.value)}
              onChange={(e) => setValue('adw.C.11-date', e.target.value)}
              title="C.11 — tanggal kedatangan di permukaan, format Basarnas (tanpa jam)"
              className={`${CELL_INPUT} w-28`}
            />
            <input
              type="text"
              value={v('adw.C.11-time')}
              placeholder="0656"
              onBlur={(e) => {
                const norm = toBasarnasTimeFormat(e.target.value, v('adw.C.11-date'));
                if (norm) setValue('adw.C.11-time', norm.slice(-4));
              }}
              onChange={(e) => setValue('adw.C.11-time', e.target.value)}
              title="C.11 — jam HHMM (Z tercetak template, JANGAN menambah Z); format/zona apa pun dikonversi otomatis ke UTC"
              className={`${CELL_INPUT} w-20`}
            />
            <span className="font-bold text-slate-900">Z</span>
          </div>
          <div className="flex flex-wrap items-center gap-2 py-1">
            <span className="w-4 font-bold text-slate-900">12</span>
            <span className={`min-w-0 flex-1 ${ROW_LABEL}`}>Latitude, longitude at end (WGS-84, DMS)</span>
            <div className={`${CELL_RO} w-64`}>
              {results.adwC?.endPos
                ? formatDmsPair(results.adwC.endPos.lat, results.adwC.endPos.lng)
                : '—'}
            </div>
          </div>
        </div>
      </div>

      <p className="text-[10px] text-slate-500">
        Menulis di panel ini = menulis pada form asli K-6/K-7 (kunci adw.*) — perubahan langsung terlihat
        di form asli, peta (vektor glide B.8/B.11/B.12), UPS, dan ekspor PDF. Bila heading (B.9) tidak
        diketahui, B.14 dikosongkan dan jarak glide menjadi ketidakpastian TPE A.5 (MAP-04) —{' '}
        <IamsarTabLink tab="ws1" label="isi TPE di rantai WS 1" />.
      </p>
    </div>
  );
}
