'use client';

/**
 * PENAMPIL REFERENSI IAMSAR (langkah 4 checklist §8 — pola AusSarManualDialog).
 *
 * Menampilkan 3 volume IAMSAR Manual 2022 dari bucket R2 profil
 * (baseUrl = env NEXT_PUBLIC_R2_IAMSAR_BASE; docs = iamsarReferenceDocs()).
 * - Bila env belum dikonfigurasi → kartu "belum dikonfigurasi" (tanpa
 *   silent default, perilaku TAHAP 5 tetap terjaga).
 * - URL selalu dibangun lewat iamsarDocUrl() (nama file ada spasinya).
 * - Pencarian = find bawaan viewer PDF (keputusan TAHAP 5; full-text
 *   ditunda).
 * - Akses dokumen tetap lewat mekanisme login portal yang ada.
 */

import { useMemo, useState } from 'react';
import { BookOpen, ExternalLink, FileWarning } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { cn } from '@/lib/utils';
import { iamsarDocUrl, iamsarReferenceBaseUrl, iamsarReferenceDocs } from '@/methods/iamsar/reference';

interface IamsarManualDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export default function IamsarManualDialog({ open, onOpenChange }: IamsarManualDialogProps) {
  const docs = useMemo(() => iamsarReferenceDocs(), []);
  const baseUrl = useMemo(() => iamsarReferenceBaseUrl(), []);
  const [selectedDocId, setSelectedDocId] = useState<string>(docs[0]?.id ?? '');
  const selectedDoc = docs.find((doc) => doc.id === selectedDocId) ?? docs[0];
  const selectedUrl = baseUrl && selectedDoc ? `${iamsarDocUrl(baseUrl, selectedDoc.file)}#view=FitH` : null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-6xl w-full h-[85vh] flex flex-col bg-white">
        <DialogHeader className="shrink-0">
          <DialogTitle className="flex items-center gap-2 text-base">
            <BookOpen className="h-4 w-4 text-blue-600" /> Referensi IAMSAR Manual 2022 (Vol I–III)
          </DialogTitle>
          <DialogDescription asChild>
            <div className="text-xs text-slate-600">
              Sumber resmi kedua profil hitung — cari di PDF memakai find bawaan viewer. Akses
              lewat portal yang sudah ada; dokumen berhak cipta IMO/ICAO.
            </div>
          </DialogDescription>
        </DialogHeader>

        {baseUrl === null ? (
          <div className="flex-1 min-h-[30vh] flex flex-col items-center justify-center gap-3 rounded-lg border border-amber-300 bg-amber-50 px-6 py-10 text-center">
            <FileWarning className="h-8 w-8 text-amber-600" />
            <div className="text-sm font-bold text-slate-900">Referensi IAMSAR belum dikonfigurasi</div>
            <div className="max-w-md text-xs leading-relaxed text-slate-600">
              Variabel lingkungan <code className="font-mono">NEXT_PUBLIC_R2_IAMSAR_BASE</code> belum
              diisi, jadi dokumen tidak dapat diakses (tanpa default senyap). Set variabel tersebut
              pada platform deployment (lihat docs/IAMSAR_INVENTORY.md §8 langkah 2), lalu
              buka kembali dialog ini.
            </div>
          </div>
        ) : (
          <div className="flex-1 min-h-0 flex gap-3 pt-2">
            {/* Daftar volume */}
            <div className="w-56 shrink-0 flex flex-col gap-1.5 overflow-y-auto">
              {docs.map((doc) => (
                <button
                  key={doc.id}
                  type="button"
                  onClick={() => setSelectedDocId(doc.id)}
                  title={doc.detail}
                  className={cn(
                    'text-left rounded-lg border px-3 py-2 transition-colors',
                    doc.id === selectedDoc?.id
                      ? 'border-blue-400 bg-blue-50 shadow-sm'
                      : 'border-slate-200 bg-slate-50 hover:bg-slate-100',
                  )}
                >
                  <div className="text-xs font-bold text-slate-900">{doc.label}</div>
                  <div className="mt-0.5 text-[10px] leading-snug text-slate-500 line-clamp-2">
                    {doc.title}
                  </div>
                </button>
              ))}
              <div className="mt-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-[10px] leading-relaxed text-slate-500">
                Vol II = tabel/graf N (datum, sweep width, POD) & App. L; Vol III = form
                SITREP/briefing/action plan/checklist; Vol I = organisasi &amp; manajemen.
              </div>
            </div>

            {/* Viewer PDF */}
            <div className="flex-1 min-h-[30vh] flex flex-col rounded-lg border border-slate-300 overflow-hidden bg-slate-100">
              <div className="flex items-center justify-between gap-2 bg-slate-800 text-white px-3 py-1.5">
                <div className="text-[11px] font-bold truncate" title={selectedDoc?.title}>
                  {selectedDoc?.title}
                </div>
                {selectedUrl && (
                  <a
                    href={selectedUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-1 text-[10px] font-bold bg-emerald-600 hover:bg-emerald-500 text-white px-2 py-1 rounded transition-colors shrink-0"
                  >
                    <ExternalLink className="h-3 w-3" /> Tab baru
                  </a>
                )}
              </div>
              {selectedUrl ? (
                <iframe
                  key={`${selectedDoc?.id}`}
                  src={selectedUrl}
                  title={selectedDoc?.title}
                  className="flex-1 w-full min-h-0 bg-white"
                  loading="lazy"
                />
              ) : (
                <div className="flex-1 flex items-center justify-center text-xs text-slate-500">
                  Pilih dokumen.
                </div>
              )}
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
