'use client';

/**
 * PANEL WORKSHEET ASLI AusSAR — pembungkus per worksheet yang menampilkan
 * HALAMAN PDF ASLI (pdf.js) + overlay nilai (pola profil IAMSAR) dengan
 * FEATURE FLAG per worksheet: tampilan klasik tetap tersedia satu klik dan
 * bisa dikembalikan seketika (aturan tugas §8.2 — kode klasik TIDAK dihapus).
 *
 * Isolasi profil:
 *  - Komponen sheet halaman asli DIREUSE lewat tipe struktural
 *    (IamsarOriginalFormSheet — generik, tanpa binding store IAMSAR;
 *    diizinkan tugas §8.1).
 *  - Overlay/nilai dari computeOverlayItems AusSAR + adapter snapshot;
 *    ekspor lewat overlayAusSarWorksheet AusSAR (dukungan rotasi K-5).
 *  - Tidak ada perubahan perilaku file IAMSAR.
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Download, FileText, ListCollapse } from 'lucide-react';
import IamsarOriginalFormSheet from '@/components/sar/iamsarForm/IamsarOriginalFormSheet';
import type { OverlayItem } from '@/methods/aussar/forms/overlay';
import { computeOverlayItems, sanitizeWinAnsiText } from '@/methods/aussar/forms/overlay';
import type { AusSarFormDef, AusSarFormResolver, AusSarStoreView } from '@/methods/aussar/forms/types';
import { overlayAusSarWorksheet } from '@/methods/aussar/forms/exportFilledWorksheet';

export interface AussarOriginalFormPanelProps {
  /** Kunci tab worksheet (mis. 'ws1') — dasar feature flag localStorage. */
  wsKey: string;
  /** Def registry AusSAR (kalibrasi halaman asli). */
  form: AusSarFormDef;
  /** URL dokumen sumber R2 (null → panel "belum dikonfigurasi"). */
  docUrl: string | null;
  /** Snapshot adapter (nilai terformat persis UI klasik). */
  snapshot: AusSarStoreView;
  /** Resolver nilai computed. */
  resolve: AusSarFormResolver;
  /** Commit input pengguna (fieldId → adapter → setter klasik). */
  onFieldInput?: (fieldId: string, value: string) => void;
  /** Nama berkas unduhan ekspor. */
  exportFile: string;
  /** Tampilan klasik (dirender HANYA saat flag klasik aktif). */
  renderClassic: () => React.ReactNode;
  /** Anotasi kecil di toolbar (mis. catatan template). */
  note?: string;
}

type ViewMode = 'sheet' | 'classic';

const STORAGE_PREFIX = 'sar.aussarWsView.';

function readViewMode(wsKey: string): ViewMode {
  if (typeof window === 'undefined') return 'sheet';
  try {
    return window.localStorage.getItem(STORAGE_PREFIX + wsKey) === 'classic' ? 'classic' : 'sheet';
  } catch {
    return 'sheet';
  }
}

export default function AussarOriginalFormPanel({
  wsKey,
  form,
  docUrl,
  snapshot,
  resolve,
  onFieldInput,
  exportFile,
  renderClassic,
  note,
}: AussarOriginalFormPanelProps) {
  const [mode, setMode] = useState<ViewMode>('sheet');
  const [zoom, setZoom] = useState<'fit' | number>('fit');
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);

  useEffect(() => {
    setMode(readViewMode(wsKey));
  }, [wsKey]);

  const switchMode = useCallback(
    (next: ViewMode) => {
      setMode(next);
      try {
        window.localStorage.setItem(STORAGE_PREFIX + wsKey, next);
      } catch {
        /* localStorage tidak tersedia — flag hanya sesi */
      }
    },
    [wsKey],
  );

  const { items, warnings } = useMemo(
    () => computeOverlayItems(form, snapshot, resolve),
    [form, snapshot, resolve],
  );

  const getEditText = useCallback(
    (fieldId: string) => {
      const field = form.fields.find((f) => f.id === fieldId);
      if (!field?.storeKey) return '';
      const raw = snapshot[field.storeKey] ?? '';
      return /-(lat|lng)$/.test(field.id) ? raw.replace(/\s*[NSEWnsew]$/, '') : raw;
    },
    [form, snapshot],
  );

  const handleExport = useCallback(async () => {
    if (!docUrl || exporting) return;
    setExporting(true);
    setExportError(null);
    try {
      const res = await fetch(docUrl);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const bytes = new Uint8Array(await res.arrayBuffer());
      const out = await overlayAusSarWorksheet(bytes, form, items);
      const blob = new Blob([out.bytes as unknown as BlobPart], { type: 'application/pdf' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = exportFile;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setExportError(err instanceof Error ? err.message : String(err));
    } finally {
      setExporting(false);
    }
  }, [docUrl, exporting, form, items, exportFile]);

  if (mode === 'classic') return <>{renderClassic()}</>;

  const pageCount = form.pages.length;
  const textCount = items.filter((it) => it.kind === 'text').length;
  const circleCount = items.filter((it) => it.kind === 'circle').length;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2">
        <FileText className="h-4 w-4 text-slate-500" />
        <span className="text-xs font-bold text-slate-900">Form asli — {form.title}</span>
        <span className="text-[10px] text-slate-500">
          {form.file} · hlm {form.pages.map((p) => form.printedPageLabels[p] ?? String(p)).join('/')}
          {' · '}
          {textCount} isian · {circleCount} lingkaran
        </span>
        {note ? <span className="text-[10px] italic text-slate-400">{note}</span> : null}
        <span className="grow" />
        {warnings.length > 0 ? (
          <span
            className="rounded bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900"
            title={warnings.map((w) => sanitizeWinAnsiText(w.message)).join('\n')}
          >
            {warnings.length} perlu kalibrasi
          </span>
        ) : null}
        <select
          aria-label="Zoom form asli"
          value={zoom === 'fit' ? 'fit' : String(zoom)}
          onChange={(e) => setZoom(e.target.value === 'fit' ? 'fit' : Number(e.target.value))}
          className="rounded border border-slate-300 bg-white px-1.5 py-0.5 text-xs"
        >
          <option value="fit">Fit lebar</option>
          <option value="1">100%</option>
          <option value="1.5">150%</option>
          <option value="2">200%</option>
        </select>
        <button
          type="button"
          onClick={handleExport}
          disabled={!docUrl || exporting}
          className="inline-flex items-center gap-1 rounded border border-emerald-300 bg-emerald-50 px-2 py-0.5 text-xs font-bold text-emerald-900 disabled:opacity-50"
        >
          <Download className="h-3.5 w-3.5" />
          {exporting ? 'Menyiapkan…' : 'PDF terisi'}
        </button>
        <button
          type="button"
          onClick={() => switchMode('classic')}
          className="inline-flex items-center gap-1 rounded border border-slate-300 bg-slate-50 px-2 py-0.5 text-xs font-bold text-slate-700"
          title="Kembalikan tampilan worksheet klasik (feature flag per worksheet)"
        >
          <ListCollapse className="h-3.5 w-3.5" />
          Klasik
        </button>
      </div>
      {exportError ? (
        <div className="rounded border border-red-300 bg-red-50 px-3 py-1.5 text-xs text-red-800">
          Ekspor gagal: {exportError}
        </div>
      ) : null}
      <IamsarOriginalFormSheet
        title={form.title}
        docUrl={docUrl}
        form={form}
        items={items}
        zoom={zoom}
        onFieldInput={(fieldId, value) => onFieldInput?.(fieldId, value)}
        getEditText={getEditText}
      />
      {pageCount > 1 ? null : null}
    </div>
  );
}
