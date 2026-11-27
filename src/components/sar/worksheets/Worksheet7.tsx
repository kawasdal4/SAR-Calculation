'use client';

import React, { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Layers, Plus, Trash2 } from 'lucide-react';
import { WsTip } from '@/components/sar/WsTip';

interface SubAreaRow {
  id: string;
  subAreaName: string;
  facilityName: string;
  areaNm2: number;
  sweepWidthNm: number;
  trackSpacingNm: number;
}

interface Worksheet7Props {
  readOnly?: boolean;
}

export default function Worksheet7({ readOnly = false }: Worksheet7Props) {
  const [rows, setRows] = useState<SubAreaRow[]>([]);

  const addRow = () => {
    setRows([
      ...rows,
      {
        id: String(Date.now()),
        subAreaName: '-',
        facilityName: '-',
        areaNm2: 0,
        sweepWidthNm: 0,
        trackSpacingNm: 0,
      },
    ]);
  };

  const removeRow = (id: string) => {
    if (rows.length <= 1) return;
    setRows(rows.filter((r) => r.id !== id));
  };

  const updateRow = (id: string, field: keyof SubAreaRow, val: any) => {
    setRows(
      rows.map((r) => (r.id === id ? { ...r, [field]: val } : r))
    );
  };

  // Calculations
  const calculatedRows = rows.map((r) => {
    const C = r.sweepWidthNm / Math.max(0.1, r.trackSpacingNm);
    const POD = 1 - Math.exp(-C);
    return {
      ...r,
      C,
      POD,
    };
  });

  const totalArea = calculatedRows.reduce((acc, r) => acc + r.areaNm2, 0);
  const weightedCoverage =
    totalArea > 0
      ? calculatedRows.reduce((acc, r) => acc + r.areaNm2 * r.C, 0) / totalArea
      : 0;
  const compositePOD =
    totalArea > 0
      ? calculatedRows.reduce((acc, r) => acc + r.areaNm2 * r.POD, 0) / totalArea
      : 0;

  // Overlapping cumulative POD if all searched the same area
  const cumulativeOverlapPOD =
    1 - calculatedRows.reduce((acc, r) => acc * (1 - r.POD), 1);

  return (
    <Card className="border-slate-300 shadow-sm bg-white overflow-hidden text-slate-800">
      <CardHeader className="bg-slate-100 border-b border-slate-300 py-3 px-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Layers className="h-5 w-5 text-indigo-700" />
            <div>
              <CardTitle className="text-[10px] sm:text-[10px] font-bold text-slate-900 tracking-tight">
                WORKSHEET 7 — COMPOSITE POD (PROBABILITY OF DETECTION)
              </CardTitle>
              <p className="text-[10px] text-slate-500 font-mono">
                Appendix L-20 — Composite POD, multi-asset search evaluation
              </p>
            </div>
          </div>
          <span className="text-[10px] bg-indigo-100 text-indigo-800 font-bold px-2.5 py-1 rounded border border-indigo-300">
            Composite POD: {(compositePOD * 100).toFixed(2)}% | Total Area: {totalArea.toFixed(0)} NM²
          </span>
        </div>
      </CardHeader>

      <CardContent className="p-4 space-y-4">
        <div className="overflow-x-auto border border-slate-300 rounded shadow-2xs">
          <table className="w-full text-[10px] border-collapse">
            <thead>
              <tr className="bg-slate-200/80 text-slate-700 font-semibold border-b border-slate-300">
                <th className="py-2 px-3 text-left">Sub-Area</th>
                <th className="py-2 px-3 text-left">Nama Fasilitas / SRU</th>
                <th className="py-2 px-3 text-right">Area (NM²)</th>
                <th className="py-2 px-3 text-right">Sweep Width W (NM)</th>
                <th className="py-2 px-3 text-right">Spasi S (NM)</th>
                <th className="py-2 px-3 text-right">Coverage (C=W/S)</th>
                <th className="py-2 px-3 text-right">POD Sub-Area</th>
                {!readOnly && <th className="py-2 px-3 text-center">Aksi</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 font-mono text-[10px]">
              {calculatedRows.map((r) => (
                <tr key={r.id} className="hover:bg-slate-50">
                  <td className="py-1.5 px-3 font-sans font-bold text-slate-800">
                    {!readOnly ? (
                      <input
                        type="text"
                        value={r.subAreaName}
                        onChange={(e) => updateRow(r.id, 'subAreaName', e.target.value)}
                        className="w-16 bg-white border border-slate-300 rounded px-1.5 py-0.5 font-bold" suppressHydrationWarning
                      />
                    ) : (
                      r.subAreaName
                    )}
                  </td>
                  <td className="py-1.5 px-3 font-sans text-slate-700">
                    {!readOnly ? (
                      <input
                        type="text"
                        value={r.facilityName}
                        onChange={(e) => updateRow(r.id, 'facilityName', e.target.value)}
                        className="w-full bg-white border border-slate-300 rounded px-1.5 py-0.5" suppressHydrationWarning
                      />
                    ) : (
                      r.facilityName
                    )}
                  </td>
                  <td className="py-1.5 px-3 text-right">
                    {!readOnly ? (
                      <input
                        type="number"
                        value={r.areaNm2}
                        onChange={(e) =>
                          updateRow(r.id, 'areaNm2', parseFloat(e.target.value) || 0)
                        }
                        className="w-20 text-right bg-white border border-slate-300 rounded px-1.5 py-0.5" suppressHydrationWarning
                      />
                    ) : (
                      `${r.areaNm2} NM²`
                    )}
                  </td>
                  <td className="py-1.5 px-3 text-right">
                    {!readOnly ? (
                      <input
                        type="number"
                        step="0.1"
                        value={r.sweepWidthNm}
                        onChange={(e) =>
                          updateRow(r.id, 'sweepWidthNm', parseFloat(e.target.value) || 0)
                        }
                        className="w-16 text-right bg-white border border-slate-300 rounded px-1.5 py-0.5" suppressHydrationWarning
                      />
                    ) : (
                      `${r.sweepWidthNm} NM`
                    )}
                  </td>
                  <td className="py-1.5 px-3 text-right">
                    {!readOnly ? (
                      <input
                        type="number"
                        step="0.1"
                        value={r.trackSpacingNm}
                        onChange={(e) =>
                          updateRow(r.id, 'trackSpacingNm', parseFloat(e.target.value) || 0)
                        }
                        className="w-16 text-right bg-white border border-slate-300 rounded px-1.5 py-0.5" suppressHydrationWarning
                      />
                    ) : (
                      `${r.trackSpacingNm} NM`
                    )}
                  </td>
                  <td className="py-1.5 px-3 text-right font-bold text-blue-700">
                    <WsTip kind="formula" title="Coverage Sub-Area (C)" emptyHint="Perlu nilai Sweep Width (W) dan Track Spacing (S) sub-area terlebih dahulu agar C = W / S dapat dihitung." formula={{ expr: "C = W / S", steps: [`W = ${r.sweepWidthNm} NM`, `S = ${r.trackSpacingNm} NM`, `C = ${r.sweepWidthNm} / ${r.trackSpacingNm} = ${r.C.toFixed(2)}`] }}>
                      <span>{r.C.toFixed(2)}</span>
                    </WsTip>
                  </td>
                  <td className="py-1.5 px-3 text-right font-bold text-emerald-700">
                    <WsTip kind="formula" title="POD Sub-Area" emptyHint="Perlu nilai Coverage C terlebih dahulu agar POD = 1 - e^(-C) dapat dihitung." formula={{ expr: "POD = 1 - e^(-C)", steps: [`C = ${r.C.toFixed(2)}`, `POD = 1 - e^(-${r.C.toFixed(2)}) = ${(r.POD * 100).toFixed(2)}%`] }}>
                      <span>{(r.POD * 100).toFixed(2)}%</span>
                    </WsTip>
                  </td>
                  {!readOnly && (
                    <td className="py-1.5 px-3 text-center">
                      <button
                        type="button"
                        onClick={() => removeRow(r.id)}
                        className="text-slate-400 hover:text-rose-600 transition-colors"
                        title="Hapus baris"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  )}
                </tr>
              ))}

              {/* Total & Composite Summary Row */}
              <tr className="bg-indigo-50/70 font-sans font-bold text-indigo-950 border-t-2 border-indigo-200">
                <td colSpan={2} className="py-2 px-3">
                  TOTAL / COMPOSITE OVERALL
                </td>
                <td className="py-2 px-3 text-right font-mono">{totalArea.toFixed(0)} NM²</td>
                <td colSpan={2} className="py-2 px-3 text-right font-sans text-slate-600 text-[10px]">
                  Rata-rata tertimbang
                </td>
                <td className="py-2 px-3 text-right font-mono text-blue-900">
                  <WsTip kind="formula" title="Weighted Coverage" emptyHint="Perlu minimal satu sub-area dengan Area dan Coverage terisi agar Weighted Coverage dapat dihitung." formula={{ expr: "C_weighted = Σ(Area_i × C_i) / Total_Area", steps: [`Total Area = ${totalArea.toFixed(0)} NM²`, `C_weighted = ${weightedCoverage.toFixed(2)}`] }}>
                    <span>{weightedCoverage.toFixed(2)}</span>
                  </WsTip>
                </td>
                <td className="py-2 px-3 text-right font-mono text-[10px] text-emerald-800">
                  <WsTip kind="formula" title="Composite POD Overall" emptyHint="Perlu minimal satu sub-area dengan Area dan POD terisi agar Composite POD dapat dihitung." formula={{ expr: "POD_composite = Σ(Area_i × POD_i) / Total_Area", steps: [`Total Area = ${totalArea.toFixed(0)} NM²`, `Composite POD = ${(compositePOD * 100).toFixed(2)}%`] }}>
                    <span>{(compositePOD * 100).toFixed(2)}%</span>
                  </WsTip>
                </td>
                {!readOnly && <td />}
              </tr>
            </tbody>
          </table>
        </div>

        {!readOnly && (
          <div className="flex items-center justify-between pt-1">
            <button
              type="button"
              onClick={addRow}
              className="text-[10px] flex items-center gap-1.5 px-3 py-1.5 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold border border-slate-300 transition-colors"
            >
              <Plus className="h-3.5 w-3.5" /> Tambah Sub-Area / SRU
            </button>
            <div className="text-[10px] text-slate-500 font-mono">
              Jika mencari area yang sama tumpang-tindih (Overlapping): Cumulative POD ={' '}
              <span className="font-bold text-emerald-700">
                {(cumulativeOverlapPOD * 100).toFixed(2)}%
              </span>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
