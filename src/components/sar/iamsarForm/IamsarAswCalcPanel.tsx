'use client';

/**
 * PANEL PERHITUNGAN ASW (K-19) GAYA WORKSHEET AusSAR — tabel editable
 * "cara AusSAR" (permintaan operator): kolom waktu observasi + interval +
 * jam + arah + kecepatan + kontribusi terlihat satu pandangan, banner hasil
 * ASW di kepala, tombol kosongkan — alur yang sama dengan ASWWorksheet
 * profil AusSAR.
 *
 * PENTING: panel ini MENULIS KE KUNCI STORE YANG SAMA dengan form asli PDF
 * (asw.A.1-rN-*) — panel = form asli = MB = peta/UPS = ekspor. Kontribusi
 * dan D/E/F dibaca dari engine (results.asw); jam (A) dihitung engine dari
 * interval, isian manual tetap dipakai bila interval kosong.
 *
 * WAKTU DISTRESS (permintaan operator): diambil OTOMATIS dari hasil
 * worksheet ADW B.13 (akhir glide = A.1 + B.7 setengah-ke-atas, pass
 * aktif part B — saat objek menyentuh air, awal hanyut permukaan).
 * Isian manual 'asw.distressTime' hanya dipakai fallback bila B.13
 * belum dapat dihitung (ADW kosong).
 */
import { useEffect, useRef, useState } from 'react';
import type { IamsarFormStore } from '@/lib/sar/iamsarFormState';
import { lookupValue } from '@/lib/sar/iamsarFormState';
import type { IamsarEngineResults } from '@/methods/iamsar/forms/types';
import { generateAswObservationTimes } from '@/lib/sar/aswTime';
import { aswNormalizeClockText, buildAswWorksheetRows, parseAswSourceWindData, toBasarnasDtgZ } from '@/lib/sar/iamsarAswIntervals';
import { deriveAswDistressFromAdwB13 } from '@/methods/iamsar/forms/aswDistress';

const ROW_N = 8;

const fmtNum = (v: number | null | undefined, d = 1): string =>
  v === null || v === undefined || !Number.isFinite(v) ? '' : v.toFixed(d);

const CELL_INPUT =
  'w-full rounded border border-slate-300 bg-white px-1 py-1 text-center font-mono text-xs text-blue-900 focus:border-sky-500 focus:outline-none';
const CELL_RO =
  'w-full rounded border border-slate-200 bg-slate-50 px-1 py-1 text-center font-mono text-xs font-bold text-slate-800';

/** Normalisasi ketikan waktu ke HHMM ("18:00"/"18.00" → "1800"). */
const normHhmm = (raw: string): string => {
  const t = raw.trim();
  const m = t.match(/^(\d{1,2})[:.](\d{2})$/);
  return m ? `${m[1].padStart(2, '0')}${m[2]}` : t;
};

/**
 * Kotak tanggal-waktu FORMAT BASARNAS "MMDD.HHMM Z" (permintaan operator:
 * tampilan Datum/Distress Time wajib format tanggal waktu Basarnas).
 *
 * - Saat tidak disunting, nilai ditampilkan lewat parser TW/DTG yang SAMA
 *   dengan tab Penghitungan Dasar (toBasarnasDtgZ → dtg.mjs): ketikan apa
 *   pun ("18 November 2026 07.20", "171847G NOV 2026", "14.30 WIB") tampil
 *   sebagai "MMDD.HHMM Z"; bila tidak bisa diparse, teks mentah tampil apa
 *   adanya agar salah ketik tetap terlihat.
 * - Saat difokus, planner menyunting teks Basarnas itu langsung; saat blur
 *   nilai dinormalkan ke "MMDD.HHMM Z" dan ditulis ke store (sumber tunggal
 *   generator jendela, engine, dan ekspor).
 */
function BasarnasTimeInput({
  value,
  onCommit,
  placeholder,
  title,
  className,
}: {
  value: string;
  onCommit: (normalized: string) => void;
  placeholder: string;
  title: string;
  className: string;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const display = draft ?? toBasarnasDtgZ(value) ?? value;
  return (
    <input
      type="text"
      value={display}
      suppressHydrationWarning
      spellCheck={false}
      onChange={(e) => setDraft(e.target.value)}
      onFocus={() => setDraft(toBasarnasDtgZ(value) ?? value)}
      onBlur={() => {
        if (draft !== null) onCommit(toBasarnasDtgZ(draft) ?? draft.trim());
        setDraft(null);
      }}
      placeholder={placeholder}
      title={title}
      className={className}
    />
  );
}

export interface IamsarAswCalcPanelProps {
  store: IamsarFormStore;
  results: IamsarEngineResults;
  setValue: (key: string, value: string) => void;
}

export default function IamsarAswCalcPanel({ store, results, setValue }: IamsarAswCalcPanelProps) {
  const asw = results.asw;
  const rows = Array.from({ length: ROW_N }, (_, i) => i + 1);

  const v = (key: string) => lookupValue(store, key);
  const setManualWindValue = (key: string, value: string) => {
    setValue('asw.sourceWindData', '');
    setValue(key, value);
  };
  const val = (key: string, fallback: string) => {
    const raw = v(key).trim();
    return raw === '' ? fallback : raw;
  };
  const anyRow =
    rows.some((r) => v(`asw.A.1-r${r}-time`) || v(`asw.A.1-r${r}-dir`) || v(`asw.A.1-r${r}-spd`));

  // ── Waktu distress ASW ← HASIL WORKSHEET ADW B.13 (permintaan operator) ─
  // B.13 = akhir glide = saat objek menyentuh air = mulai hanyut permukaan,
  // jadi jendela angin ASW mulai dari B.13 (A.1 + B.7 setengah-ke-atas),
  // pass aktif part B — SAMA dengan kotak B.13 worksheet K-6. Bila ADW
  // belum menghasilkan B.13, jatuh ke isian manual/ekstraksi
  // ('asw.distressTime') seperti sebelumnya.
  const derivedDistress = deriveAswDistressFromAdwB13(store, results);
  const distressText = derivedDistress?.text ?? v('asw.distressTime').trim();

  // ── Pilihan jendela observasi — persis worksheet AusSAR ─────────
  // Mode "Per 6 Jam" (00, 06, 12, 18) vs "Per 3 Jam" (00, 03, 06, 09, 12,
  // 15, 18, 21): perhitungannya BERBEDA — 6h memotong distress→datum per
  // jendela 6 jam (21–03, 03–09, 09–15, 15–21), 3h per jendela 3 jam
  // (±1,5 jam sekitar jam observasi, batas setengah jam seperti 22.30–01.30).
  const mode = (v('asw.obsIntervalMode').trim() === '3h' ? '3h' : '6h') as '6h' | '3h';
  const datumText = v('asw.datumTime').trim();
  const sourceWindData = v('asw.sourceWindData');

  const regenerateRows = (nextMode: '6h' | '3h' = mode) => {
    const distress = distressText;
    const datum = datumText;
    if (!distress || !datum) return;
    const sourceRows = parseAswSourceWindData(sourceWindData);
    const rebuilt = sourceRows.length >= 2
      ? buildAswWorksheetRows(sourceRows, distress, datum, nextMode)
      : null;
    if (rebuilt) {
      rebuilt.forEach((row) => {
        const r = row.r;
        setValue(`asw.A.1-r${r}-time`, row.timeObs);
        setValue(`asw.A.1-r${r}-intFrom`, row.intFrom);
        setValue(`asw.A.1-r${r}-intTo`, row.intTo);
        setValue(`asw.A.1-r${r}-hours`, String(row.hours));
        setValue(`asw.A.1-r${r}-dir`, row.windDirFrom === null ? '' : String(row.windDirFrom));
        setValue(`asw.A.1-r${r}-spd`, row.windSpeedKts === null ? '' : String(row.windSpeedKts));
      });
      for (let r = rebuilt.length + 1; r <= ROW_N; r += 1) {
        ['time', 'intFrom', 'intTo', 'hours', 'dir', 'spd'].forEach((c) => setValue(`asw.A.1-r${r}-${c}`, ''));
      }
      return;
    }
    const gen = generateAswObservationTimes(distress, datum, nextMode);
    if (gen.length === 0) return;
    // Angin lama diikat per JAM OBSERVASI ("0600") — jam obs 00/06/12/18 sama
    // di kedua mode sehingga ganti mode tidak memindah angin antar baris.
    const oldWind = new Map<string, { dir: string; spd: string }>();
    const oldWindByRow = new Map<number, { dir: string; spd: string }>();
    rows.forEach((r) => {
      const rawTime = v(`asw.A.1-r${r}-time`);
      const t = aswNormalizeClockText(rawTime) ?? rawTime.trim();
      const d = v(`asw.A.1-r${r}-dir`).trim();
      const s = v(`asw.A.1-r${r}-spd`).trim();
      if (t && (d || s)) oldWind.set(t, { dir: d, spd: s });
      else if (d || s) oldWindByRow.set(r, { dir: d, spd: s });
    });
    // Generator menulis "HH.MM" — dinormalkan ke HHMM rapat ("2230") karena
    // engine K-19 membaca interval 4 digit ("22.30" mentah terbaca desimal).
    const norm = (raw: string) => aswNormalizeClockText(raw) ?? raw;
    gen.slice(0, ROW_N).forEach((g, i) => {
      const r = i + 1;
      const tObs = norm(g.timeObs);
      setValue(`asw.A.1-r${r}-time`, tObs);
      setValue(`asw.A.1-r${r}-intFrom`, norm(g.timeStart));
      setValue(`asw.A.1-r${r}-intTo`, norm(g.timeEnd));
      setValue(`asw.A.1-r${r}-hours`, String(g.hours));
      const w = oldWind.get(tObs) ?? oldWindByRow.get(r);
      setValue(`asw.A.1-r${r}-dir`, w?.dir ?? '');
      setValue(`asw.A.1-r${r}-spd`, w?.spd ?? '');
    });
    for (let r = gen.length + 1; r <= ROW_N; r += 1) {
      ['time', 'intFrom', 'intTo', 'hours', 'dir', 'spd'].forEach((c) =>
        setValue(`asw.A.1-r${r}-${c}`, ''),
      );
    }
  };

  // ── POTONG OTOMATIS (permintaan operator) ────────────────────────────
  // "Penghitungan time interval harusnya dimulai dari distress time dan
  // diakhiri datum time" — begitu sumber jendela berubah (distress turunan
  // ADW B.13 ikut bergeser saat planner mengedit ADW, datum diketik/diterima
  // AI, atau pilihan Interval BMKG diganti), baris DIPOTONG ULANG otomatis:
  // baris pertama mulai tepat di distress, terakhir berakhir tepat di datum.
  // Penanda terakhir mencegah pemotongan berulang pada render yang sama;
  // suntingan manual interval hanya tertimpa saat sumber jendela berubah.
  const lastCutRef = useRef<string>('');
  useEffect(() => {
    if (!distressText || !datumText) return;
    const key = `${distressText}|${datumText}|${mode}|${sourceWindData}`;
    if (lastCutRef.current === key) return;
    lastCutRef.current = key;
    regenerateRows(mode);
  }, [distressText, datumText, mode, sourceWindData]);

  const clearRows = () => {
    rows.forEach((r) => {
      ['time', 'intFrom', 'intTo', 'hours', 'dir', 'spd'].forEach((c) =>
        setValue(`asw.A.1-r${r}-${c}`, ''),
      );
    });
    setValue('asw.distressTime', '');
    setValue('asw.datumTime', '');
    setValue('asw.obsIntervalMode', '6h');
    setValue('asw.sourceWindData', '');
    lastCutRef.current = '';
  };

  return (
    <div className="space-y-3 text-xs text-slate-900">
      {/* Banner hasil — pola ASWWorksheet AusSAR */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-slate-900 pb-2">
        <div>
          <p className="text-sm font-black uppercase tracking-tight text-slate-950">
            Average surface wind (ASW) worksheet
          </p>
          <p className="text-[11px] text-slate-500">Panel perhitungan — cara worksheet AusSAR (tabel editable)</p>
        </div>
        <div className="flex items-center gap-2">
          {asw?.warningOver24h && (
            <span className="rounded border border-amber-300 bg-amber-50 px-2 py-1 text-[10px] font-bold text-amber-900">
              Interval &gt; 24 jam tanpa justifikasi (K-20)
            </span>
          )}
          <span className="rounded border border-sky-300 bg-sky-100 px-3 py-1 font-mono text-xs font-bold text-sky-950">
            ASW:{' '}
            {asw && asw.aswDirDegT !== null && asw.aswSpeedKts !== null
              ? `${asw.aswDirDegT.toFixed(1)}°T / ${asw.aswSpeedKts.toFixed(2)} kts`
              : 'belum valid'}
          </span>
        </div>
      </div>
      <p className="text-[11px] text-slate-600">
        Arah angin (kolom B) adalah bearing <b>True FROM</b> — dipakai langsung untuk vektor (aturan yang
        sama dengan worksheet ASW AusSAR). Waktu ditulis <b>HHMM</b> (contoh 1800; ketik 18:00 akan
        dinormalisasi otomatis). Interval jam (A) dihitung engine dari interval waktu.
      </p>

      {/* Banner distress/datum + pilihan interval BMKG — persis worksheet AusSAR:
          pilihan "Per 6 Jam / Per 3 Jam" mengubah cara pemotongan jendela dan
          hasilnya (Σ jam tetap = durasi distress→datum, barisnya yang berbeda). */}
      <div className="rounded border border-amber-300 bg-amber-50/70 px-2.5 py-2 print:hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 text-[11px]">
          <div className="flex flex-wrap items-center gap-4">
            {derivedDistress ? (
              // B.13 pass aktif tersedia → distress time OTOMATIS (bisa dibaca,
              // bukan diketik) sesuai permintaan operator.
              <div
                className="flex items-center gap-1.5"
                title={`Otomatis dari worksheet ADW B.13 (akhir glide = A.1 + B.7 dibulatkan setengah-ke-atas, pass ${derivedDistress.pass}) — waktu objek menyentuh air, awal hanyut permukaan${derivedDistress.dateMmdd ? ` · tanggal ${derivedDistress.dateMmdd}` : ' · tanggal A.1 belum terbaca'}`}
              >
                <span className="font-bold text-amber-950">Distress Time:</span>
                <span className="w-40 rounded border border-sky-300 bg-sky-50 px-1.5 py-0.5 text-center font-mono font-bold text-sky-950">
                  {derivedDistress.text} Z
                </span>
                <span className="rounded bg-sky-600 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-white">
                  Dari ADW B.13
                </span>
              </div>
            ) : (
              <label className="flex items-center gap-1.5">
                <span className="font-bold text-amber-950">Distress Time:</span>
                <BasarnasTimeInput
                  value={v('asw.distressTime')}
                  onCommit={(norm) => {
                    setValue('asw.distressTime', norm);
                    regenerateRows();
                  }}
                  placeholder="1118.1430 Z"
                  title="Format tanggal-waktu Basarnas MMDD.HHMM Z (UTC) — ketik format/zona apa pun (mis. '18 Nov 2026 14.30 WIT', DTG '171430Z NOV 26') dan dikonversi otomatis lewat parser tab Hitung Dasar. OTOMATIS terisi dari worksheet ADW B.13 bila ADW sudah menghasilkan akhir glide; kotak ini hanya dipakai bila B.13 belum ada"
                  className="w-40 rounded border border-amber-300 bg-white px-1.5 py-0.5 text-center font-mono font-bold text-blue-900"
                />
              </label>
            )}
            <label className="flex items-center gap-1.5">
              <span className="font-bold text-amber-950">Datum Time:</span>
              <BasarnasTimeInput
                value={v('asw.datumTime')}
                onCommit={(norm) => {
                  setValue('asw.datumTime', norm);
                  regenerateRows();
                }}
                placeholder="1119.0200 Z"
                title="Format tanggal-waktu Basarnas MMDD.HHMM Z (UTC) — ketik format/zona apa pun (mis. '19 Nov 2026 09.00 WIT', DTG '190900Z NOV 26') dan dikonversi otomatis lewat parser tab Hitung Dasar; ujung terakhir baris interval berakhir tepat di sini"
                className="w-40 rounded border border-amber-300 bg-white px-1.5 py-0.5 text-center font-mono font-bold text-blue-900"
              />
            </label>
          </div>
          <div className="flex items-center gap-2 text-[11px] font-medium text-amber-900">
            <span>Interval BMKG:</span>
            <select
              value={mode}
              onChange={(e) => {
                const next = e.target.value as '6h' | '3h';
                setValue('asw.obsIntervalMode', next);
                regenerateRows(next);
              }}
              className="rounded border border-amber-300 bg-white px-2 py-0.5 font-bold text-amber-950"
              title="Per 6 Jam: jendela 6 jam (21–03, 03–09, 09–15, 15–21) — Per 3 Jam: jendela 3 jam (±1,5 jam sekitar jam observasi)"
            >
              <option value="6h">Per 6 Jam (00, 06, 12, 18)</option>
              <option value="3h">Per 3 Jam (00, 03, 06, 09, 12, 15, 18, 21)</option>
            </select>
            <button
              type="button"
              onClick={() => regenerateRows()}
              className="rounded border border-amber-400 bg-white px-2 py-0.5 text-[10px] font-bold text-amber-950 transition-colors hover:bg-amber-100"
              title="Potong ulang rentang distress→datum per jendela observasi sesuai pilihan interval"
            >
              Potong Jendela
            </button>
          </div>
        </div>
        <p className="mt-1 text-[10px] leading-relaxed text-amber-800">
          <b>Format tanggal-waktu Basarnas "MMDD.HHMM Z"</b> (bulan-tanggal jam UTC, contoh 1118.1430 Z =
          18 Nov 2026 pukul 14.30 Z) — ketikan format/zona apa pun dikonversi otomatis memakai parser yang
          sama dengan tab Hitung Dasar. Perhitungan berbeda per pilihan (contoh pengisian profil AusSAR): <b>Per 6 Jam</b> = rata-rata per
          jendela sinkoptik 6 jam — obs 00/06/12/18, jendela 21–03 / 03–09 / 09–15 / 15–21; <b>Per 3 Jam</b> =
          obs 00/03/06/09/12/15/18/21, jendela 3 jam berbatas setengah jam (22.30–01.30, 01.30–04.30, …).
          Ujung pertama mulai tepat di jam distress, terakhir berakhir tepat di jam datum; angin yang sudah
          diketik ikut pindah mengikuti jam observasinya.
          {" "}<b>Distress time diambil otomatis dari worksheet ADW B.13</b> (akhir glide = A.1 + B.7 dibulatkan
          setengah-ke-atas — saat objek menyentuh air, awal hanyut permukaan); isian manual hanya dipakai bila
          B.13 belum dapat dihitung.
        </p>
      </div>

      {/* Tabel A.1 — kolom persis form K-19 */}
      <div className="overflow-x-auto rounded border border-slate-800">
        <table className="w-full border-collapse text-[11px] table-fixed">
          <thead>
            <tr className="border-b-2 border-slate-800 bg-slate-200/90 font-bold text-slate-950">
              <th className="w-[15%] border-r border-slate-400 px-1 py-2 text-center">Time of observation</th>
              <th className="w-[21%] border-r border-slate-400 px-1 py-2 text-center">Time interval (–)</th>
              <th className="w-[12%] border-r border-slate-400 px-1 py-2 text-center">(A) Number of hours</th>
              <th className="w-[14%] border-r border-slate-400 px-1 py-2 text-center">(B) Wind dir (°T)</th>
              <th className="w-[14%] border-r border-slate-400 px-1 py-2 text-center">(C) Wind speed (kts)</th>
              <th className="w-[17%] bg-blue-50/70 px-1 py-2 text-center">Wind contribution (A × C)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-300 font-mono">
            {rows.map((r) => {
              const contrib = asw?.rows[r - 1]?.contribNm ?? null;
              return (
                <tr key={r} className="hover:bg-slate-50">
                  <td className="border-r border-slate-300 px-1 py-1.5">
                    <input
                      type="text"
                      inputMode="numeric"
                      value={v(`asw.A.1-r${r}-time`)}
                      placeholder="1800"
                      onBlur={(e) => setManualWindValue(`asw.A.1-r${r}-time`, normHhmm(e.target.value))}
                      onChange={(e) => setManualWindValue(`asw.A.1-r${r}-time`, e.target.value)}
                      title={`A.1 baris ${r} — Time of observation (HHMM)`}
                      className={CELL_INPUT}
                    />
                  </td>
                  <td className="border-r border-slate-300 px-1 py-1.5">
                    <div className="flex items-center gap-1">
                      <input
                        type="text"
                        inputMode="numeric"
                        value={v(`asw.A.1-r${r}-intFrom`)}
                        placeholder="from"
                        onChange={(e) => setValue(`asw.A.1-r${r}-intFrom`, e.target.value)}
                        title={`A.1 baris ${r} — batas awal interval (HHMM)`}
                        className={CELL_INPUT}
                      />
                      <span className="text-slate-400">–</span>
                      <input
                        type="text"
                        inputMode="numeric"
                        value={v(`asw.A.1-r${r}-intTo`)}
                        placeholder="to"
                        onChange={(e) => setValue(`asw.A.1-r${r}-intTo`, e.target.value)}
                        title={`A.1 baris ${r} — batas akhir interval (HHMM)`}
                        className={CELL_INPUT}
                      />
                    </div>
                  </td>
                  <td className="border-r border-slate-300 px-1 py-1.5">
                    <input
                      type="text"
                      inputMode="decimal"
                      value={val(`asw.A.1-r${r}-hours`, asw?.rows[r - 1]?.hours != null ? fmtNum(asw.rows[r - 1].hours!) : '')}
                      placeholder="—"
                      onChange={(e) => setValue(`asw.A.1-r${r}-hours`, e.target.value)}
                      title={`A.1 baris ${r} — (A) jam; dihitung engine dari interval, isian manual dipakai bila interval kosong`}
                      className={CELL_INPUT}
                    />
                  </td>
                  <td className="border-r border-slate-300 px-1 py-1.5">
                    <input
                      type="text"
                      inputMode="numeric"
                      value={v(`asw.A.1-r${r}-dir`)}
                      placeholder="000"
                      onChange={(e) => setManualWindValue(`asw.A.1-r${r}-dir`, e.target.value)}
                      title={`A.1 baris ${r} — (B) arah angin FROM (°T)`}
                      className={CELL_INPUT}
                    />
                  </td>
                  <td className="border-r border-slate-300 px-1 py-1.5">
                    <input
                      type="text"
                      inputMode="decimal"
                      value={v(`asw.A.1-r${r}-spd`)}
                      placeholder="0"
                      onChange={(e) => setManualWindValue(`asw.A.1-r${r}-spd`, e.target.value)}
                      title={`A.1 baris ${r} — (C) kecepatan angin (kts)`}
                      className={CELL_INPUT}
                    />
                  </td>
                  <td className="bg-blue-50/40 px-1 py-1.5">
                    <div className={CELL_RO}>{fmtNum(contrib) || '—'}</div>
                  </td>
                </tr>
              );
            })}
            {/* Total D/E/F + hasil A.2 (engine) */}
            <tr className="border-t-2 border-slate-800 bg-slate-100 font-bold">
              <td className="border-r border-slate-300 px-1 py-2 text-center" colSpan={2}>
                (D) Total jam: {asw?.totalHours !== null && asw ? fmtNum(asw.totalHours) : '—'} jam
              </td>
              <td className="border-r border-slate-300 px-1 py-2 text-center" colSpan={2}>
                (E) Arah jumlah vektor: {asw?.sumDirDegT !== null && asw ? fmtNum(asw.sumDirDegT) : '—'}°T
              </td>
              <td className="border-r border-slate-300 px-1 py-2 text-center">
                (F) {asw?.sumMagNm !== null && asw ? fmtNum(asw.sumMagNm) : '—'} NM
              </td>
              <td className="bg-blue-50/70 px-1 py-2 text-center">
                A.2 ASW: {asw && asw.aswDirDegT !== null && asw.aswSpeedKts !== null
                  ? `${asw.aswDirDegT.toFixed(1)}°T / ${asw.aswSpeedKts.toFixed(2)} kts`
                  : '—'}
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      {/* B.1/B.2 — estimasi manual (default instruksi) */}
      <div className="grid grid-cols-1 gap-3 border-t border-slate-200 pt-2 sm:grid-cols-2">
        <label className="block">
          <span className="text-[10px] font-semibold text-slate-500">B.1 — ASWe (kts; default instruksi 5 observed / 8 forecast)</span>
          <input
            type="text"
            inputMode="decimal"
            value={v('asw.B.1')}
            placeholder="5"
            onChange={(e) => setValue('asw.B.1', e.target.value)}
            className="mt-0.5 w-full rounded border border-slate-300 px-1.5 py-1 text-center font-mono text-xs text-blue-900"
          />
        </label>
        <label className="block">
          <span className="text-[10px] font-semibold text-slate-500">B.2 — ASWDVe (kts; default instruksi 0.3/0.5) → Datum C.2</span>
          <input
            type="text"
            inputMode="decimal"
            value={v('aswdVeKts')}
            placeholder="0.3"
            onChange={(e) => setValue('aswdVeKts', e.target.value)}
            className="mt-0.5 w-full rounded border border-slate-300 px-1.5 py-1 text-center font-mono text-xs text-blue-900"
          />
        </label>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5 print:hidden">
        <p className="text-[10px] text-slate-500">
          Hasil A.2 mengalir otomatis ke Datum C.1, WC baris 1, dan LW baris 1. Menulis di panel ini =
          menulis pada form asli K-19 (sumber tunggal).
        </p>
        {anyRow && (
          <button
            type="button"
            onClick={clearRows}
            className="rounded border border-rose-300 bg-rose-50 px-2.5 py-1 text-[10px] font-bold text-rose-700 transition-colors hover:bg-rose-100"
            title="Kosongkan seluruh baris pengamatan di panel & form asli K-19"
          >
            Kosongkan Baris (Clear)
          </button>
        )}
      </div>
    </div>
  );
}
