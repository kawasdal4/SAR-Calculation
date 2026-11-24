'use client';

/**
 * PANEL PENYIAPAN PETA AWAL APP. M (Batch 6) — extraPanel tab "13. Peta
 * Awal". Menampilkan hasil engine mapPrepM (M-1/M-4), Table M-1 (M-9)
 * dengan baris nearest di-highlight, Table M-2 (M-10), dan cross-section
 * Figure M-13 (M-21) untuk huruf terpilih + preview peta garis
 * (divisions × strip) dari buildLineDatumMap. Pilihan huruf alternatif =
 * keputusan operator (kunci store `mpm.letter`, didaur ulang engine).
 *
 * Jembatan ke Batch 5: huruf terpilih = peta standar A–J yang dipakai
 * baris 13 L-28 di tab 12. Evaluation (evGrid); untuk line datum peta =
 * strip cross-section × divisions (M-5 langkah 9d-e).
 */

import type { IamsarFormStore } from '@/lib/sar/iamsarFormState';
import type { IamsarEngineResults } from '@/methods/iamsar/forms/types';
import {
  IAMSAR_CELL_WIDTHS_M2,
  IAMSAR_GRID_FINDER_M1,
} from '@/methods/iamsar/engine/mapPrepM';
import { buildLineDatumMap, iamsarCrossSection } from '@/methods/iamsar/engine/crossSectionsM21';

export interface IamsarMapPrepPanelProps {
  store: IamsarFormStore;
  results: IamsarEngineResults;
  setStore: (s: IamsarFormStore) => void;
}

const numFmt = (v: number | null | undefined, d = 2): string =>
  v === null || v === undefined || !Number.isFinite(v) ? '—' : v.toFixed(d);

const pctFmt = (v: number | null | undefined, d = 2): string =>
  v === null || v === undefined || !Number.isFinite(v) ? '—' : `${v.toFixed(d)}%`;

export default function IamsarMapPrepPanel({ store, results, setStore }: IamsarMapPrepPanelProps) {
  const mpm = results.mpm;
  const set = (key: string) => (value: string) =>
    setStore({ ...store, values: { ...store.values, [key]: value } });

  if (!mpm) return null;
  const letter = mpm.letter;
  const nearestFsa = mpm.nearest?.fsa ?? null;

  return (
    <div className="space-y-3" data-testid="iamsar-map-prep-panel">
      {/* Ringkasan M-1/M-4 */}
      <div className="rounded-lg border border-slate-200 bg-white px-2.5 py-2">
        <div className="mb-1.5 text-[10px] font-bold text-slate-600">
          Ringkasan engine (M-1 titik / M-4 garis) — E = Datum H.2; width/length = Effort Allocation 14.a/14.b;
          pilihan huruf alternatif Table M-1 = keputusan operator (default huruf pertama).
        </div>
        {mpm.defects.length > 0 && (
          <div className="mb-1.5 rounded border border-amber-200 bg-amber-50 px-2 py-1 text-[11px] font-semibold text-amber-800">
            {mpm.defects.join(' • ')}
          </div>
        )}
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {[
            ['E (baris 1)', `${numFmt(mpm.eNm)} NM`],
            ['Width (baris 2)', `${numFmt(mpm.widthNm)} NM`],
            ['Length (M-4 baris 2)', `${numFmt(mpm.lengthNm)} NM`],
            ['Ra = Width/2 (baris 3)', `${numFmt(mpm.raNm)} NM`],
            ['fsa = Ra/E (baris 4)', numFmt(mpm.fsa)],
            ['Table M-1 nearest', nearestFsa !== null ? String(nearestFsa) : '—'],
            ['Cell width (baris 6)', `${numFmt(mpm.cellWidthNm)} NM (${mpm.cellWidthFactor ?? '—'}×E)`],
            ['Skala peta (baris 7)', `${mpm.scaleLeft} = ${numFmt(mpm.scaleRightNm)} NM`],
          ].map(([k, v]) => (
            <div key={k} className="rounded-lg border border-slate-100 bg-slate-50/60 px-2.5 py-2">
              <div className="text-[10px] font-semibold text-slate-500">{k}</div>
              <div className="font-mono text-xs font-bold text-slate-800">{v}</div>
            </div>
          ))}
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          <span className="text-[10px] font-semibold text-slate-500">Baris 5 — Standard probability map:</span>
          {mpm.letterAlternatives.length > 0 ? (
            mpm.letterAlternatives.map((alt) => (
              <button
                key={alt}
                type="button"
                onClick={() => set('mpm.letter')(alt)}
                className={`rounded border px-2 py-0.5 font-mono text-xs font-bold ${
                  letter === alt
                    ? 'border-sky-500 bg-sky-50 text-sky-800'
                    : 'border-slate-300 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                {alt}
              </button>
            ))
          ) : (
            <span className="text-[11px] text-slate-400">— (lengkapi E & width)</span>
          )}
          {mpm.letterAlternatives.length > 1 && (
            <span className="text-[10px] text-slate-400">alternatif tercetak — default huruf pertama</span>
          )}
        </div>
      </div>

      {/* M-4 baris 7/8 + M-7 */}
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <div className="rounded-lg border border-slate-200 bg-white px-2.5 py-2">
          <div className="mb-1 text-[10px] font-bold text-slate-600">M-4 garis — pembagian datum line</div>
          <label className="flex items-center gap-1.5 text-[11px] text-slate-600">
            Baris 7 — Number of divisions (operator):
            <input
              type="text"
              inputMode="numeric"
              value={store.values['mpm.line.divisions'] ?? ''}
              onChange={(e) => set('mpm.line.divisions')(e.target.value)}
              className="w-14 rounded border border-slate-300 px-1.5 py-0.5 font-mono text-xs"
            />
          </label>
          <div className="mt-1 font-mono text-xs font-bold text-slate-800">
            Baris 8 — Cell length = {numFmt(mpm.cellLengthNm)} NM
          </div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white px-2.5 py-2">
          <div className="mb-1 text-[10px] font-bold text-slate-600">M-7 area uniform</div>
          {mpm.areaCellDefect && (
            <div className="mb-1 rounded border border-amber-200 bg-amber-50 px-2 py-1 text-[11px] font-semibold text-amber-800">
              {mpm.areaCellDefect}
            </div>
          )}
          <label className="flex items-center gap-1.5 text-[11px] text-slate-600">
            Baris 2 — Number of cells (operator):
            <input
              type="text"
              inputMode="numeric"
              value={store.values['mpm.areaU.cells'] ?? ''}
              onChange={(e) => set('mpm.areaU.cells')(e.target.value)}
              className="w-14 rounded border border-slate-300 px-1.5 py-0.5 font-mono text-xs"
            />
          </label>
          <div className="mt-1 font-mono text-xs font-bold text-slate-800">
            Baris 3 — Cell POC = {pctFmt(mpm.areaCellPocPct)}
          </div>
        </div>
      </div>

      {/* Table M-1 (M-9) */}
      <div className="rounded-lg border border-slate-200 bg-white px-2.5 py-2">
        <div className="mb-1.5 text-[10px] font-bold text-slate-600">
          Grid finder — Table M-1 (M-9, hlm 427): Matching optimal search factors and probability maps/cross-sections.
          Baris terdekat fsa di-highlight (nilai tercetak VERIFIED, 23 baris termasuk 3.00 &quot;All&quot;).
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[420px] border-collapse text-xs">
            <thead>
              <tr className="bg-slate-100">
                <th className="border border-slate-200 px-1.5 py-1 text-left font-semibold text-slate-600">Search factor</th>
                <th className="border border-slate-200 px-1.5 py-1 text-left font-semibold text-slate-600">Probability map/cross-section</th>
                <th className="border border-slate-200 px-1.5 py-1 text-left font-semibold text-slate-600">Width (number of cells)</th>
              </tr>
            </thead>
            <tbody>
              {IAMSAR_GRID_FINDER_M1.map((row, i) => {
                const active = nearestFsa !== null && Math.abs(row.fsa - nearestFsa) < 1e-9 && mpm.nearest?.index === i;
                return (
                  <tr key={row.fsa} className={active ? 'bg-sky-50' : 'bg-white'}>
                    <td className="border border-slate-200 px-1.5 py-1 font-mono">{row.fsa.toFixed(2)}</td>
                    <td className="border border-slate-200 px-1.5 py-1 font-mono font-bold text-slate-800">
                      {row.letters.join(', ')}
                    </td>
                    <td className="border border-slate-200 px-1.5 py-1 font-mono">{row.widths.join(', ')}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Table M-2 (M-10) + Cross-section M-21 */}
      <div className="grid grid-cols-1 gap-2 lg:grid-cols-2">
        <div className="rounded-lg border border-slate-200 bg-white px-2.5 py-2">
          <div className="mb-1.5 text-[10px] font-bold text-slate-600">
            Matching probability maps/cross-sections with cell widths — Table M-2 (M-10, hlm 428).
          </div>
          <table className="w-full border-collapse text-xs">
            <thead>
              <tr className="bg-slate-100">
                <th className="border border-slate-200 px-1.5 py-1 text-left font-semibold text-slate-600">Probability map/cross-section</th>
                <th className="border border-slate-200 px-1.5 py-1 text-left font-semibold text-slate-600">Cell width</th>
              </tr>
            </thead>
            <tbody>
              {IAMSAR_CELL_WIDTHS_M2.map((row) => (
                <tr key={row.letter} className={letter === row.letter ? 'bg-sky-50' : 'bg-white'}>
                  <td className="border border-slate-200 px-1.5 py-1 font-mono font-bold text-slate-800">{row.letter}</td>
                  <td className="border border-slate-200 px-1.5 py-1 font-mono">{row.factor.toFixed(2)} × E</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white px-2.5 py-2">
          <div className="mb-1.5 text-[10px] font-bold text-slate-600">
            Probability cross-sections for line datums — Figure M-13 (M-21, hlm 439): POC strip tercetak untuk huruf
            terpilih; peta garis = POC strip ÷ divisions (M-5 langkah 9d-e).
          </div>
          {letter ? (
            <LineMapPreview letter={letter} divisions={mpm.divisions} />
          ) : (
            <div className="text-[11px] text-slate-400">— pilih huruf baris 5</div>
          )}
        </div>
      </div>

      {/* M-8 + jembatan B5 */}
      <div className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-[11px] leading-relaxed text-slate-600">
        <span className="font-bold text-slate-700">M-8 (area generalized):</span> halaman instruksi murni — POC tiap
        sel = estimasi manual operator berdasarkan fakta/asumsi skenario (tanpa garis isian tercetak; kalibrasi
        batch6_calib.py). <span className="font-bold text-slate-700">Jembatan ke Evaluation:</span> huruf baris 5 =
        peta standar A–J per sel (grid titik, registry Batch 5) yang dievaluasi baris 13 L-28 di tab 12. Evaluation;
        untuk line datum peta = strip cross-section di atas × divisions (sel r×c, kompatibel engine peta Batch 5).
      </div>
    </div>
  );
}

/** Preview cross-section M-21 + peta garis divisions × strip. */
function LineMapPreview({ letter, divisions }: { letter: string; divisions: number | null }) {
  // Bar cross-section selalu tampil bila huruf dikenal (data Figure M-13);
  // tabel sel peta garis hanya bila divisions valid (integer ≥ 1).
  const section = iamsarCrossSection(letter);
  const map = divisions !== null ? buildLineDatumMap(letter, divisions) : null;
  if (!section) {
    return <div className="text-[11px] text-slate-400">— cross-section tidak dikenal</div>;
  }
  const maxPct = Math.max(...section.pct);
  return (
    <div>
      <div className="mb-1 text-[10px] font-semibold text-slate-500">
        Cross-section {letter} ({section.size} strip) — Σ tercetak {section.printedTotalPct.toFixed(1)}%
      </div>
      <div className="flex items-end gap-0.5" style={{ height: 72 }}>
        {section.pct.map((p, i) => (
          <div key={i} className="flex flex-1 flex-col items-center justify-end">
            <div
              className="w-full rounded-t bg-sky-500/80"
              style={{ height: `${Math.max(4, (p / maxPct) * 64)}px` }}
              title={`strip ${i + 1}: ${p.toFixed(1)}%`}
            />
            <div className="mt-0.5 font-mono text-[8px] text-slate-500">{p.toFixed(1)}</div>
          </div>
        ))}
      </div>
      {map ? (
        <>
          <div className="mt-1.5 text-[10px] font-semibold text-slate-500">
            Peta garis {map.divisions} × {map.strips} sel — POC per sel = strip ÷ {map.divisions} (Σ sel = Σ strip):
          </div>
          <div className="mt-1 overflow-x-auto">
            <table className="border-collapse text-[9px]">
              <tbody>
                {Array.from({ length: map.divisions }, (_, r) => (
                  <tr key={r}>
                    {Array.from({ length: map.strips }, (_, c) => {
                      const cell = map.cells[r * map.strips + c];
                      return (
                        <td
                          key={c}
                          className="border border-slate-200 px-1 py-0.5 text-center font-mono text-slate-700"
                          title={`r${r + 1}c${c + 1}`}
                        >
                          {cell.pct.toFixed(cell.pct < 1 ? 2 : 1)}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      ) : (
        <div className="mt-1.5 text-[11px] text-slate-500">
          Isi Number of divisions (M-4 baris 7, integer ≥ 1) untuk preview peta garis.
        </div>
      )}
    </div>
  );
}
