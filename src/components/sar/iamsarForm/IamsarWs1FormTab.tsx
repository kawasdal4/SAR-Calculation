'use client';

/**
 * W1 — TAB DATUM WORKSHEET IAMSAR DALAM BENTUK FORM ASLI — RANTAI DATUM.
 *
 * Prinsip utama (aturan keras worksheet IAMSAR): halaman PDF ASLI sebagai
 * lapisan latar, nilai sebagai overlay pada koordinat garis isian asli —
 * TIDAK ada form tiruan di tab ini. Batch R2-1: switcher 5 form rantai
 * datum (Datum K-13/K-14 + ASW K-19 + TWC K-22 + LW K-28 + E K-31/K-32 —
 * worksheet yang di-ATTACH K-13) + ekspor per form & paket rantai.
 *
 * State store & engine TIDAK berubah (sar.iamsar.ws1.v1) — uji golden
 * App. Q tetap berlaku. Field 'unbound' (terkalibrasi, ikatan menyusul)
 * dirender kosong oleh sheet — tidak ada input hantu.
 */

import { useMemo, useState } from 'react';
import { ClipboardCheck, Download, Layers, RotateCcw } from 'lucide-react';
import { computeMarineDatum } from '@/methods/iamsar/datum';
import {
  buildMarineDatumInput,
  IAMSAR_WS1_DEFAULTS,
  ws1Staleness,
  type IamsarWs1Inputs,
  type Ws1Snapshot,
} from '@/lib/sar/iamsarWs1State';
import { IamsarEditionLine, ProvenanceBadge, StaleBadge } from '../ProvenanceBadges';
import IamsarOriginalFormSheet from './IamsarOriginalFormSheet';
import type { IamsarFormField } from '@/methods/iamsar/forms/types';
import { IAMSAR_DATUM_CHAIN, IAMSAR_FORM_REGISTRY } from '@/methods/iamsar/forms/registry';
import { overlayDatumWorksheet } from '@/methods/iamsar/forms/exportDatumWorksheet';
import { iamsarDocUrl, iamsarReferenceBaseUrl, iamsarReferenceDocs } from '@/methods/iamsar/reference';

const STORAGE_KEY = 'sar.iamsar.ws1.v1';
const DEFAULT_FORM_ID = 'iamsar-k13-datum';

function loadState(): { inputs: IamsarWs1Inputs; snapshot: Ws1Snapshot | null } {
  if (typeof window === 'undefined') return { inputs: IAMSAR_WS1_DEFAULTS, snapshot: null };
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as { inputs?: IamsarWs1Inputs; snapshot?: Ws1Snapshot | null };
      if (parsed.inputs) return { inputs: { ...IAMSAR_WS1_DEFAULTS, ...parsed.inputs }, snapshot: parsed.snapshot ?? null };
    }
  } catch {
    /* state korup → default */
  }
  return { inputs: IAMSAR_WS1_DEFAULTS, snapshot: null };
}

/** Kumpulkan overlay field (page/line/text) dari satu form terdaftar. */
function exportFieldsOf(
  formId: string,
  getFieldValue: (field: IamsarFormField) => string,
): Array<{ page: number; line: { x0: number; x1: number; y: number }; text: string }> {
  return IAMSAR_FORM_REGISTRY[formId].def.fields.map((f) => ({
    page: f.page,
    line: f.line,
    text: getFieldValue(f),
  }));
}

async function downloadOverlayPdf(
  docUrl: string,
  fields: Array<{ page: number; line: { x0: number; x1: number; y: number }; text: string }>,
  filename: string,
  onStatus: (s: string) => void,
): Promise<void> {
  onStatus('Mengunduh halaman asli…');
  const res = await fetch(docUrl);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const bytes = new Uint8Array(await res.arrayBuffer());
  onStatus('Menimpa isian di halaman asli…');
  const { bytes: out } = await overlayDatumWorksheet(bytes, fields);
  const blob = new Blob([out as BlobPart], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
  onStatus('Ekspor selesai — cek unduhan.');
}

export default function IamsarWs1FormTab() {
  const [state, setState] = useState(loadState);
  const { inputs, snapshot } = state;
  const [activeFormId, setActiveFormId] = useState<string>(DEFAULT_FORM_ID);
  const [exportStatus, setExportStatus] = useState<string | null>(null);

  const inputsKey = useMemo(() => JSON.stringify(inputs), [inputs]);
  const engineInput = useMemo(() => buildMarineDatumInput(inputs), [inputs]);
  const result = useMemo(() => (engineInput ? computeMarineDatum(engineInput) : null), [engineInput]);
  const staleness = ws1Staleness(snapshot, inputsKey);

  const docUrl = useMemo(() => {
    const base = iamsarReferenceBaseUrl();
    const file = iamsarReferenceDocs().find((d) => d.id === 'iamsar-vol-ii')?.file;
    return base && file ? iamsarDocUrl(base, file) : null;
  }, []);

  const registered = IAMSAR_FORM_REGISTRY[activeFormId] ?? IAMSAR_FORM_REGISTRY[DEFAULT_FORM_ID];
  const form = registered.def;

  const set = (key: keyof IamsarWs1Inputs) => (value: string) =>
    setState((prev) => ({ ...prev, inputs: { ...prev.inputs, [key]: value } }));

  const getFieldValue = (field: IamsarFormField) => registered.resolve(field, inputs, result);

  const onFieldInput = (field: IamsarFormField, value: string) => {
    if (field.storeKey) set(field.storeKey)(value);
  };

  const runExport = async (mode: 'form' | 'chain') => {
    if (!docUrl || !result) return;
    try {
      if (mode === 'form') {
        await downloadOverlayPdf(docUrl, exportFieldsOf(activeFormId, getFieldValue), registered.exportFile, setExportStatus);
      } else {
        const fields = IAMSAR_DATUM_CHAIN.flatMap((id) => exportFieldsOf(id, (f) => IAMSAR_FORM_REGISTRY[id].resolve(f, inputs, result)));
        await downloadOverlayPdf(docUrl, fields, 'iamsar-rantai-datum-terisi.pdf', setExportStatus);
      }
    } catch (err) {
      setExportStatus(`Ekspor gagal: ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  const invalid = !result;

  return (
    <div className="rounded-xl border border-slate-300 bg-white shadow-sm overflow-hidden" key="iamsar-ws1-form">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-3">
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-2.5 py-1 text-xs font-bold text-white">
            IAMSAR · WS 1
          </span>
          <span className="text-xs font-bold text-slate-800">
            Form asli rantai datum App. K — nilai ditimpa di halaman asli (tanpa replika)
          </span>
        </div>
        <IamsarEditionLine source="Vol II App. K (hlm 355–356 · 361 · 364 · 370 · 373–374)" />
      </div>

      {/* SWITCHER FORM RANTAI DATUM */}
      <div className="flex flex-wrap items-center gap-1.5 border-b border-slate-200 bg-white px-4 py-2.5">
        <Layers className="h-3.5 w-3.5 text-slate-400" />
        {IAMSAR_DATUM_CHAIN.map((id) => {
          const reg = IAMSAR_FORM_REGISTRY[id];
          const active = id === activeFormId;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setActiveFormId(id)}
              className={
                'rounded-md px-2.5 py-1 text-[11px] font-bold transition-colors ' +
                (active
                  ? 'bg-slate-900 text-white'
                  : 'border border-slate-300 bg-white text-slate-700 hover:border-slate-400 hover:bg-slate-50')
              }
            >
              {reg.shortLabel}
            </button>
          );
        })}
        <span className="ml-1 text-[10px] text-slate-500">{form.title}</span>
      </div>

      <div className="grid gap-4 p-4 lg:grid-cols-[320px_1fr]">
        {/* PANEL SAMPING — provenance, stale, hulu, ekspor */}
        <div className="space-y-3">
          <div className="rounded-lg border border-slate-200 bg-slate-50/60 px-3 py-2.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <ProvenanceBadge status="VERIFIED" source="engine 6C (golden App. Q)" />
              <ProvenanceBadge status="APPROX" source="Figure N-2/N-3" />
              <StaleBadge state={staleness} />
            </div>
            <div className="mt-2 flex gap-1.5">
              <button
                type="button"
                disabled={!result}
                onClick={() =>
                  setState((prev) => ({
                    ...prev,
                    snapshot: { inputsKey, result: JSON.stringify(result), at: Date.now() },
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
            {staleness === 'stale' && (
              <p className="mt-1.5 text-[10px] text-red-700">
                Input hulu berubah setelah snapshot — sahkan ulang setelah verifikasi.
              </p>
            )}
          </div>

          {invalid && (
            <div className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-[11px] text-red-700">
              Ada input yang tidak valid — perbaiki nilai pada form (koordinat/angka).
              Hasil engine tidak dapat dihitung sehingga kotak F–H kosong.
            </div>
          )}

          <div className="rounded-lg border border-sky-200 bg-sky-50/70 px-3 py-2.5">
            <button
              type="button"
              disabled={!result || !docUrl}
              onClick={() => runExport('form')}
              className="flex w-full items-center justify-center gap-1.5 text-[11px] font-bold bg-sky-700 hover:bg-sky-600 disabled:opacity-40 text-white px-2 py-1.5 rounded transition-colors"
            >
              <Download className="h-3.5 w-3.5" /> Ekspor form aktif (isian di halaman asli)
            </button>
            <button
              type="button"
              disabled={!result || !docUrl}
              onClick={() => runExport('chain')}
              className="mt-1.5 flex w-full items-center justify-center gap-1.5 text-[11px] font-bold bg-slate-700 hover:bg-slate-600 disabled:opacity-40 text-white px-2 py-1.5 rounded transition-colors"
            >
              <Layers className="h-3.5 w-3.5" /> Ekspor paket rantai datum (5 form)
            </button>
            {exportStatus && <p className="mt-1.5 text-[10px] text-slate-600">{exportStatus}</p>}
            <p className="mt-1.5 text-[10px] leading-relaxed text-slate-500">
              Ekspor menyalin halaman asli form terpilih — atau 7 halaman rantai
              (355, 356, 361, 364, 370, 373, 374) untuk paket — lalu menimpa nilai
              pada koordinat yang sama dengan layar (poin PDF). Berkas sumber
              diunduh runtime dari R2 — tidak tersimpan di aplikasi.
            </p>
          </div>

          <div className="rounded-lg border border-slate-200 px-3 py-2 text-[10px] leading-relaxed text-slate-600">
            <b className="text-slate-800">Identitas kasus</b> (Case title/number, planner,
            Datum number, Search plan A/B/C, Search object, A.1/A.2, B.1, C.1) sudah
            TERKALIBRASI di kelima form tetapi sengaja kosong — ikatan menunggu store v2
            disetujui (dirender tanpa input hantu, bukan teks palsu).
          </div>
        </div>

        {/* FORM ASLI — latar PDF + overlay nilai (form aktif dari registry) */}
        <div className="min-w-0 pb-6">
          <IamsarOriginalFormSheet
            title={form.title}
            docUrl={docUrl}
            fields={form.fields}
            pageSize={form.pageSize}
            pages={form.pages}
            printedPageLabels={form.printedPageLabels as Record<number, string>}
            getFieldValue={getFieldValue}
            onFieldInput={onFieldInput}
          />
        </div>
      </div>
    </div>
  );
}
