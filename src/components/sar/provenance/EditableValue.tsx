'use client';

/**
 * EditableValue — nilai computed worksheet yang DAPAT diinput manual oleh
 * operator (permintaan: "semua worksheet bisa di input manual tapi tetap
 * sinkron dengan worksheet lain") sambil menampilkan provenance saat hover
 * (ProvenanceTip).
 *
 * Mekanisme sinkron:
 *  - IAMSAR: commit → addOverride ke IamsarFormStore (override tercatat >
 *    engine — aturan b.2) → store dipersist → SEMUA konsumen (overlay form
 *    asli, MoBo, peta/UPS, ekspor PDF, panel hasil) otomatis mengikuti karena
 *    semuanya membaca store/results yang sama.
 *  - Alasan override WAJIB (aturan b.2 — jejak keputusan operator).
 *  - Hapus override → nilai kembali ke engine.
 */

import { useEffect, useState } from 'react';
import { PencilLine, RotateCcw, X } from 'lucide-react';
import { ProvenanceTip, type ProvenanceSpec } from './ProvenanceTip';

export interface EditableValueProps {
  /** Nama field/baris (mis. "twc.B.5-dir", "E (galat total)"). */
  label: string;
  /** Nilai efektif yang tampil (engine ATAU override). */
  value: string;
  /** Provenance tooltip (asal angka/rumus/tabel/teks). */
  spec: ProvenanceSpec;
  /** Override operator aktif untuk field ini (null = nilai engine). */
  override?: { value: string; reason: string; at: number } | null;
  /** Commit override (alasan wajib). */
  onCommit: (value: string, reason: string) => void;
  /** Hapus override — nilai kembali ke engine. */
  onRemove?: () => void;
  /** Placeholder bila nilai kosong. */
  placeholder?: string;
  /** Kelas tambahan wrapper. */
  className?: string;
}

export function EditableValue({
  label,
  value,
  spec,
  override,
  onCommit,
  onRemove,
  placeholder = '—',
  className = '',
}: EditableValueProps) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);
  const [reason, setReason] = useState('');

  useEffect(() => {
    if (editing) {
      setDraft(override?.value ?? value);
      setReason('');
    }
  }, [editing, override?.value, value]);

  const commit = () => {
    if (!reason.trim()) return;
    onCommit(draft.trim(), reason.trim());
    setEditing(false);
  };

  if (editing) {
    return (
      <div className={`rounded-lg border border-sky-400 bg-sky-50 px-2 py-1.5 ${className}`}>
        <div className="text-[10px] font-semibold text-sky-700">Input manual — {label}</div>
        <input
          autoFocus
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') commit();
            if (e.key === 'Escape') setEditing(false);
          }}
          className="mt-1 w-full rounded border border-slate-300 px-1.5 py-1 font-mono text-xs"
          aria-label={`Nilai manual untuk ${label}`}
        />
        <input
          type="text"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="Alasan override (wajib — aturan b.2)"
          className="mt-1 w-full rounded border border-slate-300 px-1.5 py-1 text-[11px]"
          aria-label={`Alasan override untuk ${label}`}
        />
        <div className="mt-1 flex gap-1.5">
          <button
            type="button"
            onClick={commit}
            disabled={!reason.trim()}
            className="rounded bg-sky-700 px-2 py-1 text-[10px] font-bold text-white disabled:opacity-40"
          >
            Catat &amp; sinkron
          </button>
          <button
            type="button"
            onClick={() => setEditing(false)}
            className="rounded border border-slate-300 bg-white px-2 py-1 text-[10px] font-bold text-slate-600"
          >
            Batal
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className={`group relative rounded-lg border border-slate-100 bg-slate-50/60 px-2.5 py-2 transition-colors hover:border-sky-300 ${className}`}>
      <ProvenanceTip spec={{ ...spec, override: override ?? null }}>
        <div className="flex items-center gap-1">
          <span className="text-[10px] font-semibold text-slate-500">{label}</span>
          {override && (
            <span className="rounded border border-amber-300 bg-amber-50 px-1 text-[9px] font-bold text-amber-700" title={`Override: ${override.value} — ${override.reason}`}>
              manual
            </span>
          )}
        </div>
        <div className={`font-mono text-xs font-bold ${override ? 'text-amber-800' : 'text-slate-800'}`}>
          {value || placeholder}
        </div>
      </ProvenanceTip>
      <div className="absolute right-1 top-1 hidden gap-1 group-hover:flex">
        <button
          type="button"
          onClick={() => setEditing(true)}
          title={`Input manual ${label} (tetap sinkron dengan worksheet lain)`}
          className="rounded border border-slate-300 bg-white p-0.5 text-slate-500 hover:border-sky-400 hover:text-sky-700"
        >
          <PencilLine className="h-3 w-3" />
        </button>
        {override && onRemove && (
          <button
            type="button"
            onClick={onRemove}
            title="Hapus override — kembali ke nilai engine"
            className="rounded border border-slate-300 bg-white p-0.5 text-slate-500 hover:border-rose-400 hover:text-rose-600"
          >
            <RotateCcw className="h-3 w-3" />
          </button>
        )}
      </div>
      <span className="absolute right-1 top-1 group-hover:hidden">
        {override && <X className="h-2.5 w-2.5 text-amber-500" />}
      </span>
    </div>
  );
}

export default EditableValue;
