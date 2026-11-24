'use client';

/**
 * ProvenanceTip — tooltip provenance hover untuk SEMUA worksheet (kedua
 * profil). Permintaan operator: ketika mouse mengarah ke sebuah nilai/input:
 *  - angka  → asal angka dari mana (hulu/engine/manual, rantai worksheet);
 *  - rumus  → proses penggunaan rumus muncul (substitusi langkah demi langkah);
 *  - tabel/kurva → nama tabel/kurva beserta nomornya (mis. "Table N-12",
 *    "Figure N-5");
 *  - teks   → keterangan apa yang harus diisi.
 *  - kosong → badge merah ⚠️ Belum Terisi + penjelasan field mana yang perlu
 *    diisi dahulu sebelum angka ini bisa muncul.
 *
 * Teknis: portal ke <body> (posisi fixed) supaya tidak terpotong kontainer
 * overflow; tetap terbuka saat kursor berpindah ke kartu tooltip (delay 200 ms)
 * agar langkah rumus panjang bisa dibaca. Tanpa dependensi baru.
 */

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Sigma, Table2, Type, Hash, PencilLine, AlertTriangle } from 'lucide-react';

export interface ProvenanceSpec {
  /** Jenis sumber nilai — menentukan ikon & struktur tooltip. */
  kind: 'number' | 'formula' | 'table' | 'text';
  title: string;
  /** 'number': asal angka (hulu/engine/manual). 'text': apa yang harus diisi. */
  text?: string;
  /** 'formula': ekspresi rumus + langkah substitusi. */
  formula?: { expr: string; steps?: string[] };
  /** 'table': nama tabel/kurva + nomor (mis. "Table N-12"). */
  tableRef?: { name: string; no?: string };
  /** Override operator aktif (ditampilkan di tooltip + chip). */
  override?: { value: string; reason: string; at: number } | null;
  /**
   * Tandai nilai ini sebagai BELUM TERISI — tooltip menampilkan badge merah
   * ⚠️ Belum Terisi + penjelasan field/worksheet mana yang perlu diisi dahulu
   * sebelum angka ini bisa muncul.
   */
  isEmpty?: boolean;
  /** Petunjuk isian khusus untuk nilai kosong (mis. "Isi Worksheet Datum → Sea Current dahulu"). */
  emptyHint?: string;
}

export function ProvenanceTip({
  spec,
  children,
  className = '',
}: {
  spec: ProvenanceSpec;
  children: ReactNode;
  className?: string;
}) {
  const wrapRef = useRef<HTMLSpanElement | null>(null);
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number; above: boolean } | null>(null);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const show = useCallback(() => {
    if (hideTimer.current) { clearTimeout(hideTimer.current); hideTimer.current = null; }
    const el = wrapRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const below = r.bottom + 8;
    const need = spec.isEmpty ? 200 : 260; // perkiraan tinggi kartu tooltip
    const above = below + need > window.innerHeight && r.top - need > 0;
    setPos({
      top: above ? Math.max(8, r.top - 8) : below,
      left: Math.min(Math.max(8, r.left), Math.max(8, window.innerWidth - 400)),
      above,
    });
    setOpen(true);
  }, [spec.isEmpty]);

  const scheduleHide = useCallback(() => {
    if (hideTimer.current) clearTimeout(hideTimer.current);
    hideTimer.current = setTimeout(() => setOpen(false), 200);
  }, []);

  useEffect(() => () => { if (hideTimer.current) clearTimeout(hideTimer.current); }, []);

  const Icon = spec.isEmpty
    ? AlertTriangle
    : spec.kind === 'formula' ? Sigma : spec.kind === 'table' ? Table2 : spec.kind === 'text' ? Type : Hash;

  const kindLabel = spec.isEmpty
    ? 'Belum Terisi'
    : spec.kind === 'formula'
      ? 'Rumus — proses substitusi'
      : spec.kind === 'table'
        ? 'Tabel/kurva referensi'
        : spec.kind === 'text'
          ? 'Petunjuk isian'
          : 'Asal angka';

  return (
    <span
      ref={wrapRef}
      className={`inline-flex items-center ${className}`}
      onMouseEnter={show}
      onMouseLeave={scheduleHide}
      onFocus={show}
      onBlur={scheduleHide}
    >
      {children}
      {spec.override && (
        <span className="ml-1 inline-flex items-center rounded border border-amber-300 bg-amber-50 px-1 py-px text-[9px] font-bold text-amber-700" title={`Override operator: ${spec.override.value} — ${spec.override.reason}`}>
          <PencilLine className="mr-0.5 inline h-2.5 w-2.5" /> OVR
        </span>
      )}
      {open && pos && typeof document !== 'undefined' && createPortal(
        <div
          role="tooltip"
          className={`pointer-events-auto fixed z-[9500] max-h-[70vh] w-[380px] max-w-[92vw] overflow-y-auto rounded-lg border shadow-2xl backdrop-blur-sm px-3 py-2.5 ${
            spec.isEmpty
              ? 'border-red-700 bg-red-950/95 text-red-100'
              : 'border-slate-700 bg-slate-900/95 text-slate-100'
          }`}
          style={{ top: pos.top, left: pos.left, transform: pos.above ? 'translateY(-100%)' : undefined }}
          onMouseEnter={() => { if (hideTimer.current) { clearTimeout(hideTimer.current); hideTimer.current = null; } }}
          onMouseLeave={scheduleHide}
        >
          {/* Header: kategori */}
          <div className={`flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wide ${spec.isEmpty ? 'text-red-300' : 'text-sky-300'}`}>
            <Icon className="h-3 w-3" /> {kindLabel}
          </div>

          {/* Judul field */}
          <div className="mt-0.5 text-xs font-bold text-white">{spec.title}</div>

          {/* Badge & hint khusus nilai kosong */}
          {spec.isEmpty && (
            <div className="mt-1.5 rounded border border-red-600 bg-red-900/60 px-2 py-1.5 text-[11px] leading-relaxed text-red-200">
              <div className="flex items-center gap-1 font-bold text-red-300 mb-0.5">
                <AlertTriangle className="h-3 w-3" />
                ⚠️ Belum Terisi — nilai ini belum dapat dihitung
              </div>
              {spec.emptyHint
                ? <p className="text-red-100">{spec.emptyHint}</p>
                : spec.text
                  ? <p className="text-red-100">{spec.text}</p>
                  : <p className="text-red-200/80 italic">Isi field input yang diperlukan terlebih dahulu agar nilai ini dapat muncul.</p>
              }
              {spec.formula?.expr && (
                <div className="mt-1.5 rounded border border-red-700 bg-red-950/80 px-2 py-1 font-mono text-[10px] text-red-200">
                  Rumus: {spec.formula.expr}
                </div>
              )}
            </div>
          )}

          {/* Konten normal (hanya tampil kalau bukan kosong) */}
          {!spec.isEmpty && (
            <>
              {spec.tableRef && (
                <div className="mt-1 rounded border border-sky-800 bg-sky-950/60 px-2 py-1 font-mono text-[11px] text-sky-200">
                  {spec.tableRef.name}{spec.tableRef.no ? ` · ${spec.tableRef.no}` : ''}
                </div>
              )}
              {spec.text && <p className="mt-1 text-[11px] leading-relaxed text-slate-300">{spec.text}</p>}
              {spec.formula?.expr && (
                <div className="mt-1.5 rounded border border-slate-700 bg-slate-800/80 px-2 py-1.5 font-mono text-[11px] leading-relaxed text-emerald-200">
                  {spec.formula.expr}
                </div>
              )}
              {spec.formula?.steps && spec.formula.steps.length > 0 && (
                <ol className="mt-1 list-decimal space-y-0.5 pl-4 text-[10px] leading-relaxed text-slate-400">
                  {spec.formula.steps.map((s, i) => <li key={i}>{s}</li>)}
                </ol>
              )}
              {spec.override && (
                <div className="mt-1.5 rounded border border-amber-700 bg-amber-950/50 px-2 py-1 text-[10px] text-amber-200">
                  <b>Override operator</b> = {spec.override.value} — {spec.override.reason}
                  <span className="text-amber-400"> ({new Date(spec.override.at).toLocaleString('id-ID')})</span>
                </div>
              )}
            </>
          )}
        </div>,
        document.body,
      )}
    </span>
  );
}

export default ProvenanceTip;
