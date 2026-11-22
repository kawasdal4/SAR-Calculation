'use client';

/**
 * 6I — Ekspor form & checklist IAMSAR Vol III ke PDF (lembar cetak).
 *
 * Mengulang pola src/components/sar/ExportButtons.tsx (jsPDF + autoTable,
 * helper addHeading/addLine/addParagraph yang sama). Struktur form berasal
 * dari engine 6H (src/methods/iamsar/volIIIFormsN.ts — App. D/E/F, §9/§12,
 * semua field VERIFIED). Tanpa input → lembar kosong resmi siap diisi manual.
 */

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { FileText, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  MULTIPLE_AIRCRAFT_CHECKLIST,
  buildBriefingForm,
  buildDebriefingForm,
  buildSearchActionPlanMessage,
  buildSitrepFull,
  buildSitrepShort,
  type BuiltForm,
} from '@/methods/iamsar/volIIIFormsN';
import { IAMSAR_OUTPUT_EDITION } from '@/lib/sar/iamsarVolIIIExport';

export type VolIIIFormInput = Record<string, string>;

interface VolIIIFormsExportProps {
  inputs?: {
    sitrep?: VolIIIFormInput;
    briefing?: VolIIIFormInput;
    debriefing?: VolIIIFormInput;
    actionPlan?: VolIIIFormInput;
  };
  caseTitle?: string;
}

const MISSING = '*** BELUM DIISI ***';

function makeHelpers(pdf: jsPDF) {
  const margin = 40;
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const maxWidth = pageWidth - margin * 2;
  let y = 80;
  pdf.setTextColor(15, 23, 42);
  const addHeading = (text: string) => {
    if (y > pageHeight - 60) {
      pdf.addPage();
      y = margin;
    }
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(11);
    pdf.setTextColor(5, 102, 71);
    pdf.text(text, margin, y);
    y += 6;
    pdf.setDrawColor(5, 102, 71);
    pdf.setLineWidth(0.8);
    pdf.line(margin, y, pageWidth - margin, y);
    y += 12;
    pdf.setTextColor(15, 23, 42);
  };
  const addLine = (label: string, value: string) => {
    if (y > pageHeight - 30) {
      pdf.addPage();
      y = margin;
    }
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(9);
    pdf.text(pdf.splitTextToSize(label, maxWidth - 150), margin, y);
    pdf.setFont('helvetica', 'normal');
    const wrapped = pdf.splitTextToSize(value, maxWidth - 150);
    pdf.text(wrapped, margin + 150, y);
    y += Math.max(14, wrapped.length * 11);
  };
  const addParagraph = (text: string) => {
    if (y > pageHeight - 30) {
      pdf.addPage();
      y = margin;
    }
    pdf.setFont('helvetica', 'italic');
    pdf.setFontSize(8.5);
    const wrapped = pdf.splitTextToSize(text, maxWidth);
    pdf.text(wrapped, margin, y);
    y += wrapped.length * 10 + 4;
  };
  const titleBlock = (title: string, subtitle: string) => {
    pdf.setFillColor(15, 23, 42);
    pdf.rect(0, 0, pageWidth, 60, 'F');
    pdf.setTextColor(255, 255, 255);
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(14);
    pdf.text(title, margin, 28);
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(9);
    pdf.text(subtitle, margin, 44);
    pdf.setFontSize(8);
    pdf.text(IAMSAR_OUTPUT_EDITION, pageWidth - margin, 44, { align: 'right' });
    y = 80;
    pdf.setTextColor(15, 23, 42);
  };
  return { margin, pageHeight, addHeading, addLine, addParagraph, titleBlock, getY: () => y, setY: (v: number) => (y = v) };
}

function renderFormToPdf(pdf: jsPDF, form: BuiltForm, title: string, subtitle: string) {
  const h = makeHelpers(pdf);
  h.titleBlock(title, subtitle);
  for (const section of form.sections) {
    h.addHeading(section.section);
    for (const field of section.fields) {
      h.addLine(field.label + (field.required ? ' *' : ''), field.provided ? field.value : MISSING);
    }
  }
  if (form.missingRequired.length > 0) {
    h.addParagraph(`Field wajib (*) belum diisi: ${form.missingRequired.join('; ')}`);
  }
  for (const note of form.notes) h.addParagraph(note);
}

export default function VolIIIFormsExport({ inputs, caseTitle }: VolIIIFormsExportProps) {
  const [busy, setBusy] = useState<'sitrep' | 'brief' | 'debrief' | 'plan' | 'check' | null>(null);
  const safeName = (caseTitle || 'IAMSAR_VolIII_Forms').replace(/[^a-zA-Z0-9_\- ]/g, '').trim() || 'IAMSAR_VolIII_Forms';

  const exportForm = (
    kind: 'sitrep' | 'brief' | 'debrief' | 'plan' | 'check',
    build: () => void,
  ) => {
    setBusy(kind);
    void (async () => {
      try {
        await new Promise((r) => setTimeout(r, 50));
        build();
      } catch (e) {
        toast.error('PDF export failed', { description: (e as Error).message });
      } finally {
        setBusy(null);
      }
    })();
  };

  const handleSitrep = () =>
    exportForm('sitrep', () => {
      const pdf = new jsPDF({ unit: 'pt', format: 'a4' });
      const input = inputs?.sitrep ?? {};
      const full = Boolean(input.__full);
      const form = full ? buildSitrepFull(input) : buildSitrepShort(input);
      renderFormToPdf(
        pdf,
        form,
        full ? 'SITREP — Full Form' : 'SITREP — Short Form',
        'Appendix D • * = field wajib (short form: semua wajib)',
      );
      pdf.save(`${safeName}_SITREP.pdf`);
    });

  const handleBriefing = () =>
    exportForm('brief', () => {
      const pdf = new jsPDF({ unit: 'pt', format: 'a4' });
      renderFormToPdf(pdf, buildBriefingForm(inputs?.briefing ?? {}),
        'SAR Briefing Form', 'Appendix E • lembar serah perintah sebelum penugasan');
      pdf.save(`${safeName}_Briefing.pdf`);
    });

  const handleDebriefing = () =>
    exportForm('debrief', () => {
      const pdf = new jsPDF({ unit: 'pt', format: 'a4' });
      renderFormToPdf(pdf, buildDebriefingForm(inputs?.debriefing ?? {}),
        'SAR Debriefing Form', 'Appendix E • hasil pencarian memengaruhi rencana berikutnya');
      pdf.save(`${safeName}_Debriefing.pdf`);
    });

  const handleActionPlan = () =>
    exportForm('plan', () => {
      const pdf = new jsPDF({ unit: 'pt', format: 'a4' });
      renderFormToPdf(pdf, buildSearchActionPlanMessage(inputs?.actionPlan ?? {}),
        'Search Action Plan Message', '§12 • tujuh bagian (contoh pesan: Appendix B)');
      pdf.save(`${safeName}_ActionPlanMessage.pdf`);
    });

  const handleChecklist = () =>
    exportForm('check', () => {
      const pdf = new jsPDF({ unit: 'pt', format: 'a4' });
      const h = makeHelpers(pdf);
      h.titleBlock('Checklist Multiple Aircraft SAR Operations', 'Appendix F • X = tindakan/informasi pada peran terkait');
      autoTable(pdf, {
        startY: h.getY(),
        head: [['No', 'Tugas', 'ACO', 'SMC', 'ATS', 'SRU']],
        body: MULTIPLE_AIRCRAFT_CHECKLIST.map((r) => [
          String(r.serial), r.task,
          r.roles.ACO ? 'X' : '', r.roles.SMC ? 'X' : '', r.roles.ATS ? 'X' : '', r.roles.SRU ? 'X' : '',
        ]),
        styles: { fontSize: 8, cellPadding: 3 },
        headStyles: { fillColor: [5, 102, 71] },
        columnStyles: { 0: { cellWidth: 26 }, 2: { cellWidth: 30, halign: 'center' }, 3: { cellWidth: 30, halign: 'center' }, 4: { cellWidth: 30, halign: 'center' }, 5: { cellWidth: 30, halign: 'center' } },
      });
      h.setY((pdf as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? h.getY());
      h.addParagraph('Catatan: "X" menandakan tindakan diperlukan atau penerimaan informasi (form resmi App. F).');
      pdf.save(`${safeName}_Checklist_AppF.pdf`);
    });

  return (
    <div className="flex flex-wrap gap-2">
      <Button onClick={handleSitrep} disabled={busy !== null} size="sm" variant="outline">
        {busy === 'sitrep' ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <FileText className="mr-2 h-4 w-4" />}
        PDF SITREP
      </Button>
      <Button onClick={handleBriefing} disabled={busy !== null} size="sm" variant="outline">
        {busy === 'brief' ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <FileText className="mr-2 h-4 w-4" />}
        PDF Briefing
      </Button>
      <Button onClick={handleDebriefing} disabled={busy !== null} size="sm" variant="outline">
        {busy === 'debrief' ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <FileText className="mr-2 h-4 w-4" />}
        PDF Debriefing
      </Button>
      <Button onClick={handleActionPlan} disabled={busy !== null} size="sm" variant="outline">
        {busy === 'plan' ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <FileText className="mr-2 h-4 w-4" />}
        PDF Action Plan Msg
      </Button>
      <Button onClick={handleChecklist} disabled={busy !== null} size="sm" variant="outline">
        {busy === 'check' ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <FileText className="mr-2 h-4 w-4" />}
        PDF Checklist App. F
      </Button>
    </div>
  );
}
