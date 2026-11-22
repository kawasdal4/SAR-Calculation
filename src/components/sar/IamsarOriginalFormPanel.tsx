'use client';

/**
 * PANEL FORM ASLI IAMSAR — merender HALAMAN PDF ASLI dari bucket R2 di
 * dalam tab worksheet (percontohan W1 = ws1, App. K-13/K-14). Bukan replika:
 * satu-satunya sumber adalah PDF yang diunggah pengguna (iamsar 2022 vol 2.pdf),
 * dimuat viewer PDF bawaan browser via iframe `#page=N&view=FitH` — TIDAK
 * butuh CORS (berbeda dari fetch bytes/pdf.js; r2.dev bucket belum punya
 * kebijakan CORS, lihat docs/IAMSAR_INVENTORY.md §8).
 *
 * Sumber pemetaan: iamsarProfile.reference.worksheetRefs
 * (IAMSAR_WORKSHEET_REFS, konvensi penanda (pdf:a-b) di reference.ts).
 * baseUrl null → kartu "belum dikonfigurasi" (pola IamsarManualDialog —
 * tanpa silent default). Tab tanpa entri registry → panel tak dirender.
 */

import { useMemo, useState } from 'react';
import { ExternalLink, FileWarning, ScrollText } from 'lucide-react';
import { iamsarProfile } from '@/methods/iamsar';
import {
  iamsarFormPageUrl,
  iamsarReferenceBaseUrl,
  iamsarReferenceDocs,
  parseIamsarFormPages,
} from '@/methods/iamsar/reference';
import { cn } from '@/lib/utils';

export default function IamsarOriginalFormPanel({ wsId }: { wsId: string }) {
  const baseUrl = useMemo(() => iamsarReferenceBaseUrl(), []);
  const docs = useMemo(() => iamsarReferenceDocs(), []);
  const ref = useMemo(
    () => iamsarProfile.reference.worksheetRefs.find((r) => r.ws === wsId) ?? null,
    [wsId],
  );
  const pages = useMemo(() => (ref ? parseIamsarFormPages(ref.refs) : []), [ref]);
  const [activePage, setActivePage] = useState<number>(pages[0] ?? 0);

  if (!ref || pages.length === 0) return null;

  const doc = docs.find((d) => ref.docIds.includes(d.id));
  const label = ref.refs.replace(/\s*\(pdf:[^)]*\)\s*$/, '').trim();

  if (baseUrl === null || !doc) {
    return (
      <div className="flex flex-col items-center justify-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-6 py-8 text-center">
        <FileWarning className="h-6 w-6 text-amber-600" />
        <div className="text-sm font-bold text-slate-900">Form asli IAMSAR belum dikonfigurasi</div>
        <p className="max-w-md text-xs leading-relaxed text-slate-600">
          Variabel lingkungan <code className="font-mono">NEXT_PUBLIC_R2_IAMSAR_BASE</code> belum
          diisi, jadi halaman form asli ({label}) tidak dapat dimuat — tanpa default senyap.
          Set variabel tersebut pada platform deployment (docs/IAMSAR_INVENTORY.md §8 langkah 2),
          lalu buka kembali tab ini.
        </p>
      </div>
    );
  }

  const page = pages.includes(activePage) ? activePage : pages[0];
  const pageUrl = iamsarFormPageUrl(baseUrl, doc.file, page);

  return (
    <section aria-label="Form asli IAMSAR" className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <ScrollText className="h-4 w-4 text-slate-600" />
          <h3 className="text-[11px] font-extrabold uppercase tracking-wide text-slate-700">
            Form asli IAMSAR — {label}
          </h3>
          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[9px] font-bold text-slate-500">
            PDF asli R2 · bukan replika
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {pages.map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => setActivePage(p)}
              className={cn(
                'text-[10px] font-bold px-2 py-1 rounded border transition-colors',
                p === page
                  ? 'border-emerald-500 bg-emerald-600 text-white'
                  : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100',
              )}
            >
              Hlm PDF {p}
            </button>
          ))}
          <a
            href={pageUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1 text-[10px] font-bold bg-sky-700 hover:bg-sky-600 text-white px-2 py-1 rounded transition-colors"
          >
            <ExternalLink className="h-3 w-3" /> Tab baru
          </a>
        </div>
      </div>
      <div className="h-[65vh] min-h-[380px] w-full rounded-lg border border-slate-300 bg-slate-100 overflow-hidden">
        {/* key={page} → iframe remount per halaman agar fragment #page diterapkan viewer */}
        <iframe
          key={page}
          src={pageUrl}
          title={`IAMSAR Vol II 2022 — ${label} (hlm PDF ${page})`}
          className="h-full w-full bg-white"
        />
      </div>
      <p className="text-[10px] leading-relaxed text-slate-500">
        Halaman PDF asli IAMSAR Manual Vol II (2022 Edition) — hak cipta IMO/ICAO; dimuat
        langsung dari bucket R2 yang sama dengan dialog Referensi, lewat viewer bawaan
        browser (fragment <code className="font-mono">#page={page}&amp;view=FitH</code> — di
        Safari fragment diabaikan, gunakan tombol Tab baru). Identitas dokumen: {doc.file}.
      </p>
    </section>
  );
}
