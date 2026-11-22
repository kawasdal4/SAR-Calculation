'use client';

/**
 * W1 — TAB DATUM WORKSHEET IAMSAR (App. K-13/K-14) DALAM BENTUK FORM ASLI.
 *
 * Prinsip utama (aturan keras worksheet IAMSAR): halaman PDF ASLI sebagai
 * lapisan latar, nilai sebagai overlay pada koordinat garis isian asli —
 * TIDAK ada form tiruan di tab ini. Panel samping hanya memuat provenance,
 * staleness/snapshot, input hulu yang kotaknya ada di worksheet lain
 * (worksheet E — belum dipetakan), dan ekspor.
 *
 * State store & engine TIDAK berubah (sar.iamsar.ws1.v1) — uji golden
 * App. Q tetap berlaku.
 */

import { useMemo, useState } from 'react';
import { ClipboardCheck, Download, RotateCcw } from 'lucide-react';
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
import { resolveK13FieldValue, type IamsarFormField } from '@/methods/iamsar/forms/k13';
import { overlayDatumWorksheet } from '@/methods/iamsar/forms/exportDatumWorksheet';
import { iamsarDocUrl, iamsarReferenceBaseUrl, iamsarReferenceDocs } from '@/methods/iamsar/reference';

const STORAGE_KEY = 'sar.iamsar.ws1.v1';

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

/** Field hulu (tanpa kotak pada K-13/K-14 — kotaknya di worksheet E). */
const UPSTREAM_FIELDS: Array<{ key: keyof IamsarWs1Inputs; label: string; src: string }> = [
  { key: 'fixErrorNm', label: 'Fix error (NM)', src: 'worksheet E-A' },
  { key: 'drRatePct', label: 'DR rate (%)', src: 'worksheet E-A' },
  { key: 'drDistanceNm', label: 'Jarak DR (NM)', src: 'worksheet E-A' },
  { key: 'facilityFixErrorNm', label: 'Fix error unit pencari (NM)', src: 'worksheet E-C' },
];

export default function IamsarWs1FormTab() {
  const [state, setState] = useState(loadState);
  const { inputs, snapshot } = state;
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

  const set = (key: keyof IamsarWs1Inputs) => (value: string) =>
    setState((prev) => ({ ...prev, inputs: { ...prev.inputs, [key]: value } }));

  const getFieldValue = (field: IamsarFormField) => resolveK13FieldValue(field, inputs, result);

  const onFieldInput = (field: IamsarFormField, value: string) => {
    if (field.storeKey) set(field.storeKey)(value);
  };

  const exportFilled = async () => {
    if (!docUrl || !result) return;
    setExportStatus('Mengunduh halaman asli…');
    try {
      const res = await fetch(docUrl);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const bytes = new Uint8Array(await res.arrayBuffer());
      setExportStatus('Menimpa isian di halaman asli…');
      const { bytes: out } = await overlayDatumWorksheet(
        bytes,
        IAMSAR_K13_EXPORT_FIELDS(getFieldValue),
      );
      const blob = new Blob([out as BlobPart], { type: 'application/pdf' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'iamsar-k13-k14-datum-terisi.pdf';
      a.click();
      URL.revokeObjectURL(url);
      setExportStatus('Ekspor selesai — cek unduhan.');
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
            Form asli App. K-13/K-14 — nilai ditimpa di halaman asli (tanpa replika)
          </span>
        </div>
        <IamsarEditionLine source="Vol II App. K-13/K-14 (PDF 355–356)" />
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

          <div className="rounded-lg border border-slate-200 bg-slate-50/60 px-3 py-2.5">
            <h3 className="text-[11px] font-extrabold uppercase tracking-wide text-slate-700">
              Nilai hulu — worksheet E (form lain, belum dipetakan)
            </h3>
            <div className="mt-2 grid grid-cols-2 gap-2">
              {UPSTREAM_FIELDS.map((f) => (
                <label key={f.key} className="block">
                  <span className="text-[9px] font-semibold text-slate-500">{f.label}</span>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={inputs[f.key]}
                    onChange={(e) => set(f.key)(e.target.value)}
                    className="w-full rounded border border-slate-300 px-1.5 py-1 text-xs font-mono focus:border-emerald-500 focus:outline-none"
                  />
                </label>
              ))}
            </div>
            <p className="mt-1.5 text-[10px] text-slate-500">
              Kotak asli nilai-nilai ini ada di worksheet &ldquo;Total probable error of
              position (E)&rdquo; yang terpisah — dipetakan pada batch App. K berikutnya.
            </p>
          </div>

          <div className="rounded-lg border border-slate-200 bg-slate-50/60 px-3 py-2.5">
            <h3 className="text-[11px] font-extrabold uppercase tracking-wide text-slate-700">
              Hasil antara — tanpa kotak di K-13/K-14
            </h3>
            <div className="mt-2 grid grid-cols-3 gap-1.5 font-mono text-xs text-slate-800">
              <span>X (E-A.6)</span><span className="text-right">{result ? `${result.xNm.toFixed(2)} NM` : '—'}</span>
              <span>Y (E-C.5)</span><span className="text-right">{result ? `${result.yNm.toFixed(2)} NM` : '—'}</span>
              <span>De (E-B.3)</span><span className="text-right">{result ? `${result.deNm.toFixed(2)} NM` : '—'}</span>
            </div>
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
              onClick={exportFilled}
              className="flex w-full items-center justify-center gap-1.5 text-[11px] font-bold bg-sky-700 hover:bg-sky-600 disabled:opacity-40 text-white px-2 py-1.5 rounded transition-colors"
            >
              <Download className="h-3.5 w-3.5" /> Ekspor PDF (isian di halaman asli)
            </button>
            {exportStatus && <p className="mt-1.5 text-[10px] text-slate-600">{exportStatus}</p>}
            <p className="mt-1.5 text-[10px] leading-relaxed text-slate-500">
              Ekspor menyalin halaman asli K-13/K-14 lalu menimpa nilai pada koordinat
              yang sama dengan layar (poin PDF). Berkas sumber diunduh runtime dari R2
              — tidak tersimpan di aplikasi.
            </p>
          </div>

          <div className="rounded-lg border border-slate-200 px-3 py-2 text-[10px] leading-relaxed text-slate-600">
            <b className="text-slate-800">Identitas kasus</b> (Case title/number, planner,
            A.1/A.2, B.1, C.1) sengaja belum diisi — field identitas/tanggal akan menyusul
            saat store v2 disetujui; worksheet ASW/TWC/LW terpisah menyusul di batch App. K.
          </div>
        </div>

        {/* FORM ASLI — latar PDF + overlay nilai */}
        <div className="min-w-0 pb-6">
          <IamsarOriginalFormSheet
            title="Datum worksheet for computing drift in the marine environment"
            docUrl={docUrl}
            fields={IAMSAR_K13_SHEET_FIELDS}
            pageSize={IAMSAR_K13_PAGE_SIZE}
            pages={IAMSAR_K13_PAGES}
            printedPageLabels={IAMSAR_K13_PAGE_LABELS}
            getFieldValue={getFieldValue}
            onFieldInput={onFieldInput}
          />
        </div>
      </div>
    </div>
  );
}

// ---- konstanta yang diteruskan ke sheet (dari registry tunggal) ----
import { IAMSAR_K13_FORM } from '@/methods/iamsar/forms/k13';

const IAMSAR_K13_SHEET_FIELDS = IAMSAR_K13_FORM.fields;
const IAMSAR_K13_PAGE_SIZE = IAMSAR_K13_FORM.pageSize;
const IAMSAR_K13_PAGES = IAMSAR_K13_FORM.pages;
const IAMSAR_K13_PAGE_LABELS = IAMSAR_K13_FORM.printedPageLabels as Record<number, string>;

/** Kumpulkan nilai terkini untuk ekspor (input mentah + hasil terformat). */
function IAMSAR_K13_EXPORT_FIELDS(
  getFieldValue: (field: IamsarFormField) => string,
): Array<{ page: number; line: { x0: number; x1: number; y: number }; text: string }> {
  return IAMSAR_K13_FORM.fields.map((f) => ({
    page: f.page,
    line: f.line,
    text: getFieldValue(f),
  }));
}
