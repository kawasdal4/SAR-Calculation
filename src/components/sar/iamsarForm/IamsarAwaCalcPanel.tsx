'use client';

/**
 * PANEL PERHITUNGAN AWA (K-10) GAYA WORKSHEET AusSAR — tabel editable
 * "cara AusSAR" (permintaan operator): kolom input + kolom hasil terhitung
 * terlihat satu pandangan, banner hasil AWA di kepala, dan alur pengerjaan
 * yang sama dengan AWAWorksheet profil AusSAR.
 *
 * PENTING: panel ini MENULIS KE KUNCI STORE YANG SAMA dengan form asli PDF
 * (awa.A.1-rN-*) sehingga nilai di panel = form asli = MB = peta/UPS = ekspor
 * (prinsip satu sumber; tidak ada state kedua). Hasil kolom dibaca dari
 * engine (results.awa) — override tercatat tetap menang via lookupComputed.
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

export interface IamsarAwaCalcPanelProps {
  store: IamsarFormStore;
  results: IamsarEngineResults;
  setValue: (key: string, value: string) => void;
}

export default function IamsarAwaCalcPanel({ store, results, setValue }: IamsarAwaCalcPanelProps) {
  const awa = results.awa;
  const rows = Array.from({ length: ROW_N }, (_, i) => i + 1);

  const v = (key: string) => lookupValue(store, key);
  const val = (key: string, fallback: string) => {
    const raw = v(key).trim();
    return raw === '' ? fallback : raw;
  };

  return (
    <div className="space-y-3 text-xs text-slate-900">
      {/* Banner hasil — pola AWAWorksheet AusSAR */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-slate-900 pb-2">
        <div>
          <p className="text-sm font-black uppercase tracking-tight text-slate-950">
            Average wind aloft (AWA) worksheet
          </p>
          <p className="text-[11px] text-slate-500">Panel perhitungan — cara worksheet AusSAR (tabel editable)</p>
        </div>
        <span className="rounded border border-sky-300 bg-sky-100 px-3 py-1 font-mono text-xs font-bold text-sky-950">
          AWA:{' '}
          {awa && awa.awaDirDegT !== null && awa.awaSpeedKts !== null
            ? `${awa.awaDirDegT.toFixed(1)}°T / ${awa.awaSpeedKts.toFixed(2)} kts`
            : 'belum valid'}
        </span>
      </div>
      <p className="text-[11px] text-slate-600">
        Arah angin (kolom B) adalah bearing <b>True</b> dan dipakai langsung untuk vektor — aplikasi tidak
        menambahkan 180° (aturan yang sama dengan worksheet AWA AusSAR). Kecepatan dalam knots. Kolom A
        (kft) &amp; kontribusi dihitung engine dari interval; isian manual kolom A tetap dipakai bila
        interval kosong.
      </p>

      {/* Tabel A.1 — kolom persis form K-10 */}
      <div className="overflow-x-auto rounded border border-slate-800">
        <table className="w-full border-collapse text-[11px] table-fixed">
          <thead>
            <tr className="border-b-2 border-slate-800 bg-slate-200/90 font-bold text-slate-950">
              <th className="w-[16%] border-r border-slate-400 px-1 py-2 text-center">Altitude of observation (ft)</th>
              <th className="w-[22%] border-r border-slate-400 px-1 py-2 text-center">Altitude interval (ft)</th>
              <th className="w-[12%] border-r border-slate-400 px-1 py-2 text-center">(A) kft</th>
              <th className="w-[14%] border-r border-slate-400 px-1 py-2 text-center">(B) Wind dir (°T)</th>
              <th className="w-[14%] border-r border-slate-400 px-1 py-2 text-center">(C) Wind speed (kts)</th>
              <th className="w-[18%] bg-blue-50/70 px-1 py-2 text-center">Wind contribution (A × C)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-300 font-mono">
            {rows.map((r) => {
              const kftEngine = awa?.rows[r - 1]?.kft ?? null;
              const contrib = awa?.rows[r - 1]?.contribKtFt ?? null;
              return (
                <tr key={r} className="hover:bg-slate-50">
                  <td className="border-r border-slate-300 px-1 py-1.5">
                    <input
                      type="text"
                      inputMode="numeric"
                      value={v(`awa.A.1-r${r}-alt`)}
                      placeholder="0"
                      onChange={(e) => setValue(`awa.A.1-r${r}-alt`, e.target.value)}
                      title={`A.1 baris ${r} — Altitude of observation (ft)`}
                      className={CELL_INPUT}
                    />
                  </td>
                  <td className="border-r border-slate-300 px-1 py-1.5">
                    <div className="flex items-center gap-1">
                      <input
                        type="text"
                        inputMode="numeric"
                        value={v(`awa.A.1-r${r}-intFrom`)}
                        placeholder="from"
                        onChange={(e) => setValue(`awa.A.1-r${r}-intFrom`, e.target.value)}
                        title={`A.1 baris ${r} — batas atas interval (ft)`}
                        className={CELL_INPUT}
                      />
                      <span className="text-slate-400">–</span>
                      <input
                        type="text"
                        inputMode="numeric"
                        value={v(`awa.A.1-r${r}-intTo`)}
                        placeholder="to"
                        onChange={(e) => setValue(`awa.A.1-r${r}-intTo`, e.target.value)}
                        title={`A.1 baris ${r} — batas bawah interval (ft)`}
                        className={CELL_INPUT}
                      />
                    </div>
                  </td>
                  <td className="border-r border-slate-300 px-1 py-1.5">
                    <input
                      type="text"
                      inputMode="decimal"
                      value={val(`awa.A.1-r${r}-kft`, kftEngine !== null ? fmtNum(kftEngine) : '')}
                      placeholder="—"
                      onChange={(e) => setValue(`awa.A.1-r${r}-kft`, e.target.value)}
                      title={`A.1 baris ${r} — (A) thousands of feet; dihitung engine dari interval, isian manual dipakai bila interval kosong`}
                      className={CELL_INPUT}
                    />
                  </td>
                  <td className="border-r border-slate-300 px-1 py-1.5">
                    <input
                      type="text"
                      inputMode="numeric"
                      value={v(`awa.A.1-r${r}-dir`)}
                      placeholder="000"
                      onChange={(e) => setValue(`awa.A.1-r${r}-dir`, e.target.value)}
                      title={`A.1 baris ${r} — (B) arah angin FROM (°T)`}
                      className={CELL_INPUT}
                    />
                  </td>
                  <td className="border-r border-slate-300 px-1 py-1.5">
                    <input
                      type="text"
                      inputMode="decimal"
                      value={v(`awa.A.1-r${r}-spd`)}
                      placeholder="0"
                      onChange={(e) => setValue(`awa.A.1-r${r}-spd`, e.target.value)}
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
                (D) Total altitude loss: {awa?.totalKft !== null && awa ? fmtNum(awa.totalKft) : '—'} kft
              </td>
              <td className="border-r border-slate-300 px-1 py-2 text-center" colSpan={2}>
                (E) Arah jumlah vektor: {awa?.sumDirDegT !== null && awa ? fmtNum(awa.sumDirDegT) : '—'}°T
              </td>
              <td className="border-r border-slate-300 px-1 py-2 text-center">
                (F) {awa?.sumMagKtFt !== null && awa ? fmtNum(awa.sumMagKtFt) : '—'}
              </td>
              <td className="bg-blue-50/70 px-1 py-2 text-center">
                A.2 AWA: {awa && awa.awaDirDegT !== null && awa.awaSpeedKts !== null
                  ? `${awa.awaDirDegT.toFixed(1)}°T / ${awa.awaSpeedKts.toFixed(2)} kts`
                  : '—'}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <p className="text-[10px] text-slate-500">
        Hasil A.2 mengalir otomatis ke worksheet ADW (B.10/C.7). Menulis di panel ini = menulis pada form
        asli K-10 (sumber tunggal) — perubahan langsung terlihat di form, MoBo, peta, dan ekspor PDF.
      </p>
    </div>
  );
}
