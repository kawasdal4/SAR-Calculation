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
 */
import type { IamsarFormStore } from '@/lib/sar/iamsarFormState';
import { lookupValue } from '@/lib/sar/iamsarFormState';
import type { IamsarEngineResults } from '@/methods/iamsar/forms/types';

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

export interface IamsarAswCalcPanelProps {
  store: IamsarFormStore;
  results: IamsarEngineResults;
  setValue: (key: string, value: string) => void;
}

export default function IamsarAswCalcPanel({ store, results, setValue }: IamsarAswCalcPanelProps) {
  const asw = results.asw;
  const rows = Array.from({ length: ROW_N }, (_, i) => i + 1);

  const v = (key: string) => lookupValue(store, key);
  const val = (key: string, fallback: string) => {
    const raw = v(key).trim();
    return raw === '' ? fallback : raw;
  };
  const anyRow =
    rows.some((r) => v(`asw.A.1-r${r}-time`) || v(`asw.A.1-r${r}-dir`) || v(`asw.A.1-r${r}-spd`));

  const clearRows = () => {
    rows.forEach((r) => {
      ['time', 'intFrom', 'intTo', 'hours', 'dir', 'spd'].forEach((c) =>
        setValue(`asw.A.1-r${r}-${c}`, ''),
      );
    });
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
                      onBlur={(e) => setValue(`asw.A.1-r${r}-time`, normHhmm(e.target.value))}
                      onChange={(e) => setValue(`asw.A.1-r${r}-time`, e.target.value)}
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
                      onChange={(e) => setValue(`asw.A.1-r${r}-dir`, e.target.value)}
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
                      onChange={(e) => setValue(`asw.A.1-r${r}-spd`, e.target.value)}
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
