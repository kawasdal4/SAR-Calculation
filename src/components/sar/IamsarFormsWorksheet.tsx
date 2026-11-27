'use client';

/**
 * W4 — PANEL FORM VOL III IAMSAR (tab `briefing-debrief`): SITREP pendek/
 * penuh (App. D), briefing & de-briefing (App. E), search action plan
 * message (App. F) + checklist multiple aircraft (App. F) + worksheet lines
 * (struktur workbook pengguna, 6H). Cetak lembar via printSheet (idiom 6I).
 *
 * Pola W1–W3: state mandiri (localStorage `sar.iamsar.forms.v1`), badge
 * provenance, snapshot/stale (6B).
 */

import { useEffect, useMemo, useState } from 'react';
import { ClipboardCheck, Printer, RotateCcw, Eraser } from 'lucide-react';
import {
  computeIamsarForms,
  fieldsForMode,
  FORMS_EDITION,
  FORMS_MODE_LABELS,
  IAMSAR_FORMS_CLEAN_INPUTS,
  type FormsMode,
  type IamsarFormsInputs,
} from '@/lib/sar/iamsarFormsState';
import { printSheet } from '@/lib/sar/printSheets';
import { ws1Staleness, type Ws1Snapshot } from '@/lib/sar/iamsarWs1State';
import { MULTIPLE_AIRCRAFT_CHECKLIST, TOTAL_AVAILABLE_EFFORT_WORKSHEET_LINES } from '@/methods/iamsar/volIIIFormsN';
import { IamsarEditionLine, ProvenanceBadge, StaleBadge } from './ProvenanceBadges';
import { cn } from '@/lib/utils';

const STORAGE_KEY = 'sar.iamsar.forms.v1';
const SHEET_ID = 'iamsar-forms-sheet';

interface PersistedState {
  inputs: IamsarFormsInputs;
  snapshot: Ws1Snapshot | null;
}

// Fallback kondisi BERSIH (permintaan operator) — nomor SITREP '-' bukan "1, 2".
function loadPersisted(): PersistedState {
  if (typeof window === 'undefined') return { inputs: IAMSAR_FORMS_CLEAN_INPUTS, snapshot: null };
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { inputs: IAMSAR_FORMS_CLEAN_INPUTS, snapshot: null };
    const parsed = JSON.parse(raw) as Partial<PersistedState>;
    if (!parsed || typeof parsed !== 'object' || !parsed.inputs) {
      return { inputs: IAMSAR_FORMS_CLEAN_INPUTS, snapshot: null };
    }
    return { inputs: parsed.inputs, snapshot: parsed.snapshot ?? null };
  } catch {
    return { inputs: IAMSAR_FORMS_CLEAN_INPUTS, snapshot: null };
  }
}

export default function IamsarFormsWorksheet() {
  const [{ inputs, snapshot }, setState] = useState<PersistedState>(loadPersisted);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ inputs, snapshot }));
    } catch {
      /* storage penuh / diblokir — panel tetap berjalan tanpa persist */
    }
  }, [inputs, snapshot]);

  const inputsKey = useMemo(() => JSON.stringify(inputs), [inputs]);
  const computed = useMemo(() => computeIamsarForms(inputs), [inputs]);
  const fields = useMemo(() => fieldsForMode(inputs.mode), [inputs.mode]);
  const staleness = ws1Staleness(snapshot, inputsKey);
  const complete = computed.missingRequired.length === 0;

  const setValue = (id: string, value: string) =>
    setState((prev) => ({ ...prev, inputs: { ...prev.inputs, values: { ...prev.inputs.values, [id]: value } } }));

  const inputCls = 'w-full rounded-md border border-slate-300 bg-white px-2 py-1 text-[10px] font-mono focus:border-emerald-500 focus:outline-none';

  const fillSample = () =>
    setState((prev) => ({
      ...prev,
      inputs: {
        ...prev.inputs,
        values: Object.fromEntries(fieldsForMode(prev.inputs.mode).map((f) => [f.id, '[CONTOH]'])),
      },
    }));

  return (
    <div className="rounded-xl border border-slate-300 bg-white shadow-sm overflow-hidden" key="iamsar-forms">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-3">
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-2.5 py-1 text-[10px] font-bold text-white">
            IAMSAR · FORM
          </span>
          <span className="text-[10px] font-bold text-slate-800">
            Form Vol III — SITREP / Briefing / Search Action Plan
          </span>
        </div>
        <IamsarEditionLine source={FORMS_EDITION} />
      </div>

      <div className="grid gap-3 p-4 lg:grid-cols-2">
        {/* INPUT */}
        <div className="space-y-3">
          <div className="rounded-lg border border-slate-200 bg-slate-50/60 px-3 py-2.5">
            <div className="flex items-center gap-1.5">
              <h3 className="text-[10px] font-extrabold uppercase tracking-wide text-slate-700">
                Pilih form &amp; isi
              </h3>
              <ProvenanceBadge status="VERIFIED" source="App. D/E/F" />
            </div>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <label className="col-span-2 block">
                <span className="text-[10px] font-semibold text-slate-500">Form</span>
                <select
                  value={inputs.mode}
                  onChange={(e) =>
                    setState((prev) => ({ ...prev, inputs: { ...prev.inputs, mode: e.target.value as FormsMode } }))
                  }
                  className={cn(inputCls, 'font-sans')}
                >
                  {(Object.keys(FORMS_MODE_LABELS) as FormsMode[]).map((m) => (
                    <option key={m} value={m}>
                      {FORMS_MODE_LABELS[m]}
                    </option>
                  ))}
                </select>
              </label>
              {inputs.mode.startsWith('sitrep') && (
                <label className="col-span-2 block">
                  <span className="text-[10px] font-semibold text-slate-500">
                    Nomor SITREP sebelumnya (koma) — cek urutan App. D note 1
                  </span>
                  <input
                    type="text"
                    value={inputs.prevSitrepNumbers}
                    onChange={(e) =>
                      setState((prev) => ({
                        ...prev,
                        inputs: { ...prev.inputs, prevSitrepNumbers: e.target.value },
                      }))
                    }
                    className={inputCls}
                  />
                </label>
              )}
            </div>
            <div className="mt-2 grid gap-1.5 md:grid-cols-2">
              {fields.map((f) => (
                <label key={f.id} className="block">
                  <span className="text-[10px] font-semibold text-slate-500">
                    {f.label}
                    {f.required && <span className="text-red-600"> *</span>}
                  </span>
                  <input
                    type="text"
                    value={inputs.values[f.id] ?? ''}
                    onChange={(e) => setValue(f.id, e.target.value)}
                    className={inputCls}
                  />
                </label>
              ))}
            </div>
            <div className="mt-2 flex gap-1.5">
              <button
                type="button"
                onClick={fillSample}
                className="flex items-center gap-1 text-[10px] font-bold bg-slate-600 hover:bg-slate-500 text-white px-2 py-1 rounded transition-colors"
              >
                <Eraser className="h-3 w-3" /> Isi contoh
              </button>
              <button
                type="button"
                onClick={() => setState((prev) => ({ ...prev, inputs: { ...prev.inputs, values: {} } }))}
                className="flex items-center gap-1 text-[10px] font-bold bg-slate-400 hover:bg-slate-300 text-white px-2 py-1 rounded transition-colors"
              >
                <RotateCcw className="h-3 w-3" /> Kosongkan
              </button>
            </div>
          </div>

          {/* Checklist + worksheet lines (referensi, 6H) */}
          <div className="rounded-lg border border-slate-200 bg-slate-50/60 px-3 py-2.5">
            <div className="flex items-center gap-1.5">
              <h3 className="text-[10px] font-extrabold uppercase tracking-wide text-slate-700">
                Checklist pesawat jamak (App. F — 17 tugas)
              </h3>
              <ProvenanceBadge status="VERIFIED" source="App. F" />
            </div>
            <div className="mt-2 max-h-44 overflow-y-auto">
              <table className="w-full text-[10px]">
                <thead>
                  <tr className="text-left text-slate-500">
                    <th className="py-0.5 pr-1">#</th>
                    <th className="py-0.5 pr-1">Tugas</th>
                    <th className="py-0.5">X oleh</th>
                  </tr>
                </thead>
                <tbody>
                  {MULTIPLE_AIRCRAFT_CHECKLIST.map((row) => (
                    <tr key={row.serial} className="border-t border-slate-200">
                      <td className="py-0.5 pr-1 font-mono">{row.serial}</td>
                      <td className="py-0.5 pr-1 text-slate-700">{row.task}</td>
                      <td className="py-0.5 font-mono text-emerald-700">
                        {Object.entries(row.roles)
                          .filter(([, on]) => on)
                          .map(([role]) => role)
                          .join(' · ') || '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="mt-2 text-[10px] text-slate-500">
              Worksheet lines workbook (Total Available Search Effort &amp; Effort Allocation,
              {` ${TOTAL_AVAILABLE_EFFORT_WORKSHEET_LINES.length}+ baris`}) tercakup di panel WS 2 (App. L).
            </div>
          </div>
        </div>

        {/* LEMBAR HASIL */}
        <div className="space-y-3">
          <div
            id={SHEET_ID}
            className={cn(
              'rounded-lg border px-3 py-2.5',
              complete && staleness !== 'stale' ? 'border-emerald-300 bg-emerald-50/60' : 'border-amber-300 bg-amber-50/60',
            )}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <h3 className="text-[10px] font-extrabold uppercase tracking-wide text-slate-700">
                  {computed.built?.form ?? 'Form'}
                </h3>
                <ProvenanceBadge status="DERIVED" source="Vol III" />
                <StaleBadge state={staleness} />
              </div>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => printSheet('a4', SHEET_ID, `${computed.built?.form} — IAMSAR Vol III`)}
                  className="flex items-center gap-1 text-[10px] font-bold bg-slate-800 hover:bg-slate-700 text-white px-2 py-1 rounded transition-colors"
                >
                  <Printer className="h-3 w-3" /> Cetak A4
                </button>
                <button
                  type="button"
                  disabled={!computed.built}
                  onClick={() =>
                    computed.built &&
                    setState((prev) => ({
                      ...prev,
                      snapshot: { inputsKey, result: JSON.stringify(computed.built), at: Date.now() },
                    }))
                  }
                  className="flex items-center gap-1 text-[10px] font-bold bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white px-2 py-1 rounded transition-colors"
                >
                  <ClipboardCheck className="h-3 w-3" /> Sahkan snapshot
                </button>
                {snapshot && (
                  <button
                    type="button"
                    onClick={() => setState((prev) => ({ ...prev, snapshot: null }))}
                    className="flex items-center gap-1 text-[10px] font-bold bg-slate-600 hover:bg-slate-500 text-white px-2 py-1 rounded transition-colors"
                  >
                    <RotateCcw className="h-3 w-3" /> Hitung ulang
                  </button>
                )}
              </div>
            </div>

            {/* Kelengkapan */}
            <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[10px]">
              <span className="font-mono text-slate-600">
                terisi {computed.providedCount}/{computed.totalCount}
              </span>
              {complete ? (
                <span className="font-bold text-emerald-700">form sah untuk dikirim</span>
              ) : (
                <span className="font-bold text-red-700">
                  wajib belum lengkap ({computed.missingRequired.length})
                </span>
              )}
              {!computed.sitrepCheck.ok && (
                <span className="font-bold text-red-700">urutan SITREP: {computed.sitrepCheck.problem}</span>
              )}
              {snapshot && staleness === 'snapshot' && (
                <span className="text-emerald-700">snapshot disahkan {new Date(snapshot.at).toLocaleString()}.</span>
              )}
              {staleness === 'stale' && (
                <span className="text-red-700">input berubah setelah snapshot — sahkan ulang.</span>
              )}
            </div>

            {/* Isi form */}
            <div className="mt-2 space-y-2">
              {computed.built?.sections.map((sec) => (
                <div key={sec.section}>
                  <div className="text-[10px] font-extrabold uppercase tracking-wide text-slate-600">
                    {sec.section}
                  </div>
                  <div className="mt-0.5 space-y-0.5">
                    {sec.fields.map((f) => (
                      <div key={f.id} className="flex gap-1.5 text-[10px]">
                        <span className="w-1/2 shrink-0 text-slate-500">{f.label}{f.required ? ' *' : ''}</span>
                        <span
                          className={cn(
                            'font-mono',
                            f.provided && f.value.trim() !== '' ? 'text-slate-800' : 'text-slate-300',
                          )}
                        >
                          {f.provided && f.value.trim() !== '' ? f.value : '—'}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
              {computed.built?.notes.map((n) => (
                <p key={n} className="text-[10px] text-slate-500">
                  Note: {n}
                </p>
              ))}
            </div>
          </div>

          <div className="rounded-lg border border-sky-200 bg-sky-50/70 px-3 py-2.5 text-[10px] leading-relaxed text-slate-600">
            <b className="text-slate-800">Catatan penggunaan:</b> label form persis mengikuti
            Vol III App. D/E/F (field wajib ditandai *; form tetap terbangun walau belum
            lengkap — kelengkapan dilaporkan). SITREP pertama pendek, berikutnya penuh;
            nomor berurutan sepanjang kasus. Cetak = lembar A4 via scope cetak proyek.
            State panel mandiri (<code className="font-mono">sar.iamsar.forms.v1</code>).
          </div>
        </div>
      </div>
    </div>
  );
}
