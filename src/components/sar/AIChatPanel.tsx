'use client';

import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  MessageCircle,
  Send,
  X,
  Settings,
  Trash2,
  Bot,
  User,
  Loader2,
  Zap,
  Check,
  FolderOpen,
  Paperclip,
  FileText,
  Image as ImageIcon,
  FileSpreadsheet,
  File,
  UploadCloud,
  HelpCircle,
  ClipboardList,
  History,
  Sparkles,
} from 'lucide-react';
import { formatDMS } from '@/lib/sar/coordFormat';
import { toBasarnasTimeFormat } from '@/lib/sar/aswTime';
import { basarnasClockZ, isBasarnasTimePhrase } from '@/methods/iamsar/forms/datumAutoFill';
import { buildChatPreviewContract, buildChatPreviewContracts, CHAT_NON_MUTATING_TOOLS, TARGET_LABELS } from '@/lib/sar/chatPreview';
import { parseSetFieldsArgs, type SetFieldsApplied } from '@/lib/ai/tools/setFields';import { type AiBatchInfo } from '@/lib/ai/changeLog';
import { nextWorkflowSteps, type ContextEntry } from '@/lib/sar/workspaceContext';
import type { InterceptInput } from '@/lib/sar/interceptCalculations';
import { normalizeTafCondition, type AssetAllocationCaseInput } from '@/lib/sar/assetAllocation';
import type { Worksheet2InitialState } from '@/components/sar/worksheets/Worksheet2';
import type { Worksheet3InitialState } from '@/components/sar/worksheets/Worksheet3';
import type { Worksheet4InitialState } from '@/components/sar/worksheets/Worksheet4';
import type { Worksheet8InitialState } from '@/components/sar/worksheets/Worksheet8';
import { W2_TARGET_OPTIONS, W8_TARGET_OPTIONS } from '@/lib/sar/wscPodTables';
import type { SearchPatternPlanInitialState } from '@/lib/sar/searchPatterns';
import type { AeroDriftInitialState } from '@/components/sar/AeronauticalDriftWorksheet';
import { LEEWAY_OBJECT_TYPES, mapNavAidToFixError, normalizeAwaWindRows, parseAltitudeFt } from '@/lib/sar/sarCalculations';
import { normalizeCaseToolArgs } from '@/lib/sar/caseToolNormalize';
import CaseExtractionCard, { type CaseExtractionData } from '@/components/sar/CaseExtractionCard';
import {
  buildCaseExtractionResult,
  mergeUserFieldValue,
  type CaseApplyStep,
} from '@/lib/ai/parseCase';
import { resolveDatumTimeValue } from '@/lib/ai/caseTextEnrich';
import type { SarCaseSchema } from '@/lib/sar/caseSchema';
import type { DocumentSnapshot } from '@/lib/sar/dataBank';
import type { SetFieldsWorksheet } from '@/lib/ai/tools/setFields';
import { extractIamsarProposalsFromCalls, parseIamsarFieldsArgs, splitIamsarSearchObjectProposal, IAMSAR_SEARCH_OBJECT_KEY } from '@/lib/ai/tools/iamsarFields';
import { IAMSAR_DATUM_DATE_TIME_KEY } from '@/methods/iamsar/forms/identityHeader';
import { addBasarnasDtgHours, toBasarnasDtgZ } from '@/lib/sar/iamsarAswIntervals';
import { loadIamsarFormStore } from '@/lib/sar/iamsarFormState';
import IamsarSearchObjectCard from '@/components/sar/iamsarForm/IamsarSearchObjectCard';
import IamsarDatumTimeCard from '@/components/sar/iamsarForm/IamsarDatumTimeCard';
import type { ReferenceChoicePayload } from '@/lib/ai/tools/referenceChoice';
import ReferenceChoiceCard, { type ReferenceSelectionResult } from '@/components/sar/ReferenceChoiceCard';

interface UploadedAttachment {
  name: string;
  type: string;
  size: number;
  base64: string;
}

/** Respons /api/ai/parse-case (satu sumber tipe untuk klien; bentuk server). */
type ParseCaseHttpResponse = {
  ok?: boolean;
  error?: string;
  detail?: string[];
  attempts?: number;
  warnings?: string[];
  case?: SarCaseSchema;
  completeness?: CaseExtractionData['completeness'];
  fieldRows?: CaseExtractionData['fieldRows'];
  applyPlan?: CaseExtractionData['applyPlan'];
  assumptions?: CaseExtractionData['assumptions'];
  /** Fase E: kartu pilihan Appendix/Table (mis. kategori leeway) — ditentukan
   *  server secara deterministik dari kasus terekstrak (tanpa menunggu tool). */
  referenceChoices?: ReferenceChoicePayload[];
  /** Kartu pilihan tanggal/waktu wajib (tanggal ambigu / ≥2 kandidat waktu). */
  timeClarifications?: ExtractionTimeClarificationCard[];
  model?: string;
};

interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
  files?: { name: string; type: string; size?: number }[];
  functionCalls?: { name: string; args: Record<string, unknown> }[] | null;
  applied?: boolean;
  /** PHASE 5: pengguna membatalkan pratinjau — tidak ada data diterapkan. */
  dismissed?: boolean;
  /** Fase 2: hasil tool server-side (get_state, lookup_table, run_worksheet,
   *  run_pipeline, validate_plan) — informasi saja; tool ini tidak mengubah state. */
  serverToolCalls?: Array<{ name: string; ok: boolean; summary: string }>;
  /** === Fase 3: alur parse-case (Ekstrak → Konfirmasi → Terapkan → Hitung → Review) === */
  /** Payload /api/ai/parse-case + kasus mentah untuk koreksi pengguna. */
  caseExtraction?: CaseExtractionData & { rawCase: SarCaseSchema };
  /** Langkah apply plan yang sudah diterapkan (mode per-langkah/full). */
  extractionAppliedStepIds?: string[];
  /** Seluruh langkah diterapkan dalam satu batch (mode otomatis penuh). */
  extractionAppliedAll?: boolean;
  /** Mode penerapan pratinjau ekstraksi. */
  extractionMode?: 'full' | 'step';
  /** Field HILANG yang disetujui pengguna sebagai asumsi (keputusan no.6). */
  extractionApprovedMissing?: string[];
  /** Error validasi input pengguna per field (path → pesan). */
  extractionFieldErrors?: Record<string, string>;
  /** Tombol "Hitung & Review dengan AI" sudah ditekan. */
  extractionReviewRequested?: boolean;
  /** === Fase 4: hasil tool fill_form (draf dokumen → form briefing/renops) === */
  fillForm?: FillFormPreview;
  /** Pratinjau fill_form sudah diterapkan ke form (via set_fields). */
  fillFormApplied?: boolean;
  /** === Fase E: kartu pilihan Appendix/Table interaktif (request_reference_choice) === */
  referenceChoices?: ReferenceChoicePayload[];
  /** Field referensi yang sudah DIKONFIRMASI pengguna di pesan ini
   *  (USER_CONFIRMED_REFERENCE — diterapkan via set_fields + change-log). */
  referenceConfirmed?: Array<{ fieldPath: string; referenceId: string; label: string; selectedBy: 'ai' | 'manual'; sourceTable: string }>;
  /** === Kartu konfirmasi Search object (profil IAMSAR): usulan objek
   *  pencarian hasil analisis AI menunggu pilihan operator — nilai TIDAK
   *  diterapkan ke worksheet sebelum dikonfirmasi di kartu (pola kartu
   *  konfirmasi profil AusSAR). === */
  iamsarObjectProposal?: { proposed: string; formId: string };
  /** Objek yang sudah DIKONFIRMASI operator dan diterapkan (kartu ditutup). */
  iamsarObjectConfirmed?: string;
  /** Kartu dilewati operator — Search object diisi manual di worksheet. */
  iamsarObjectSkipped?: boolean;
  /** === Kartu pilihan Datum time (profil IAMSAR): kotak "Date/time"
   *  worksheet lampiran L diisi dari analisis AI, dan operator MEMILIH nilai
   *  Datum time (usulan AI / distress + interval / manual) — diterapkan ke
   *  kunci bersama id.dateTime hanya setelah konfirmasi (format Basarnas
   *  MMDD.HHMM Z). === */
  iamsarDatumTimeProposal?: { proposed: string; distressPlus: string | null; formId: string };
  /** Datum time yang sudah DIKONFIRMASI operator dan diterapkan (kartu ditutup). */
  iamsarDatumTimeConfirmed?: string;
  /** Kartu dilewati operator — Date/time diisi manual di worksheet. */
  iamsarDatumTimeSkipped?: boolean;
  /** === Kartu pilihan tanggal/waktu (parse-case): tanggal ambigu / ≥2 kandidat === */
  timeClarifications?: ExtractionTimeClarificationCard[];
  /** Tanggal terpilih pengguna di kartu Waktu Kejadian (A.1) pesan ini —
   *  dipakai untuk menggabungkan kandidat Datum Time yang tanpa tanggal. */
  extractionIncidentDateChoice?: string;
}

/** Fase 4: pratinjau hasil fill_form dari respons /api/chat. */
interface FillFormPreview {
  docType?: string;
  title?: string;
  validation?: { ready?: number; pending?: number; actualRequired?: number; total?: number };
  questions?: Array<{ key?: string; label?: string; question?: string }>;
  worksheet: string;
  values: Record<string, string>;
  appliedKeys?: string[];
  skippedCount?: number;
}

interface AIChatPanelProps {
  /** Profil aktif aplikasi — asisten TERPISAH per profil (AusSAR/IAMSAR):
   *  prompt, data konteks, dan fitur yang tersedia berbeda. */
  profileId?: 'aussar' | 'iamsar';
  /** Identifier akun yang login — riwayat & sesi chat diisolasi PER AKUN:
   *  akun lain tidak bisa melihat riwayat chat milik akun ini, dan kolom
   *  chat selalu KOSONG saat login (riwayat sendiri dimuat lewat tombol
   *  "Muat Riwayat"). Berlaku untuk profil AusSAR & IAMSAR. */
  accountKey?: string;
  /** Profil IAMSAR: terapkan hasil ekstraksi AI ke form asli IAMSAR (bridge →
   *  IamsarFormStore). Return true = berhasil (laporan applied/failed chat). */
  onApplyIamsarFields?: (applied: { formId: string; values: Record<string, string> }) => boolean;
  onApplyASW?: (data: {
    distressTime: string;
    datumTime: string;
    intervalMode: '6h' | '3h';
    windData: { obsTime?: string; windDirFrom: number; windSpeed: number }[];
    caseTitle?: string;
  }) => void;
  onApplyAWA?: (data: {
    distressAltFt: number;
    windData: { altObs: string; windDirFrom: number; windSpeed: number }[];
    caseTitle?: string;
  }) => void;
  onApplyLKP?: (data: { lat: number; lng: number }) => void;
  onApplyAeroDrift?: (data: AeroDriftInitialState) => void;
  onApplyDatum?: (data: {
    latitude?: number;
    lkp?: { lat: number; lng: number };
    lkpSource?: 'adw-landing' | 'explicit';
    driftInterval: number;
    seaCurrentDir: number;
    seaCurrentSpeed: number;
    seaCurrentErr?: number;
    leewayObjectId?: string;
    /** ID alat navigasi distress craft dari Table J-1 (mis. 'gps') — dipetakan ke X. */
    xNavAid?: string;
    X?: number;
    /** ID alat navigasi SRU pencari dari Table J-1 (mis. 'gps') — dipetakan ke Y. */
    yNavAid?: string;
    Y?: number;
    /** Safety factor dari analisis soal: pencarian ke-1 → 1.1, ke-2 → 1.6, dst. */
    fs?: number;
  }) => void;
  onApplyWS2?: (data: Worksheet2InitialState) => void;
  onApplyWS3?: (data: Worksheet3InitialState) => void;
  onApplyWS4?: (data: Worksheet4InitialState) => void;
  onApplyWS8?: (data: Worksheet8InitialState) => void;
  /** Worksheet Alokasi Aset: 1 alut = 1 lembar — dipanggil untuk SETIAP SRU. */
  onApplyAssetAllocation?: (data: AssetAllocationCaseInput) => void;
  /** Profil IAMSAR — Worksheet Alokasi Aset SRU: 1 alut/SRU di soal kasus = 1
   *  lembar pada instansi domain alutnya (fixed wing/helikopter → tab udara,
   *  kapal/perahu → tab laut); dipanggil untuk SETIAP SRU hasil ekstraksi.
   *  TANPA penghitungan EST — payload tidak punya TAF/engine type. */
  onApplyIamsarAssetAllocation?: (data: AssetAllocationCaseInput) => void;
  onApplySearchPattern?: (data: SearchPatternPlanInitialState) => void;
  onApplyIntercept?: (data: InterceptInput) => boolean;
  /** Fase 2 tool `set_fields`: isi beberapa field terdaftar sekaligus (keputusan
   *  no.5). Validasi registry dilakukan di sini dengan parseSetFieldsArgs;
   *  applier di page menulis state via setter yang sama dengan handler lain. */
  onApplySetFields?: (applied: SetFieldsApplied) => boolean;
  /** Fase 3: terapkan langkah hasil parse-case lewat handler apply halaman
   *  yang SAMA (keputusan no.5 — satu mekanisme update). Return = id langkah
   *  yang berhasil/gagal (untuk pratinjau per-langkah). */
  onApplyCaseSteps?: (steps: CaseApplyStep[]) => { applied: string[]; failed: string[] };
  /** Fase 2: snapshot state worksheet (buildState().state) untuk tool server-side
   *  get_state/run_pipeline/validate_plan — hanya-dibaca di server. */
  stateSnapshot?: Record<string, unknown> | null;
  /** Fase 4: snapshot dokumen (buildDocumentSnapshot) untuk tool fill_form —
   *  bentuk identik dengan yang dipakai DocumentWorkbench (dokumen AI = dokumen UI). */
  documentSnapshot?: DocumentSnapshot | null;
  /** === Fase 2: change-log + undo per-batch (keputusan no.9 & 10) === */
  /** Dipanggil SEBELUM handler apply dijalankan (capture state sebelum). */
  onAiBatchStart?: () => void;
  /** Dipanggil SETELAH seluruh handler apply satu batch selesai. */
  onAiBatchEnd?: (appliedWorksheets: string[], applied: boolean) => void;
  /** Batch AI terakhir (untuk panel Undo). */
  aiBatches?: AiBatchInfo[];
  /** Undo satu batch (restore hanya field yang masih cocok — guard manual-change). */
  onUndoAiBatch?: (batchId: string) => void;
  onFocusWorksheet?: (worksheet: string) => void;
  isOpen?: boolean;
  onToggle?: (open: boolean) => void;
  className?: string;
  /** === SAR Workflow Memory & Context Manager === */
  /** Workspace aktif (= SarCase yang dimuat/di-save di CaseManager). */
  activeWorkspace?: { id: string; title: string } | null;
  /** Entry konteks workspace aktif (semua versi, dari /api/workspace-context). */
  workspaceEntries?: ContextEntry[];
  /** Blok konteks selektif (dibangun page.tsx via selectiveWorkspaceContext). */
  workspaceContextBlock?: string;
  /** Simpan snapshot state aplikasi ke konteks workspace (POST snapshot). */
  onSaveWorkspaceSnapshot?: () => Promise<boolean>;
  /** Catat keputusan/koreksi/konfirmasi pengguna ke konteks (category E). */
  onLogConversation?: (
    kind: 'decision' | 'correction' | 'pending-question' | 'approved-action' | 'note',
    text: string,
  ) => void;
}

// Fase 2 (keputusan no.1): API key tidak lagi disimpan/dikirim dari browser —
// hanya env server-side GEMINI_API_KEY. Yang disimpan lokal: ID sesi percakapan
// (untuk AiSessionLog + previous_interaction_id server-side).
// PEMISAHAN PROFIL: sesi & riwayat chat per profil — AusSAR dan IAMSAR
// terpisah total (toggle profil mengganti asisten beserta riwayatnya).
// Kunci lama TANPA sufiks dipertahankan untuk profil AusSAR agar riwayat
// pengguna lama tidak hilang (dianggap milik profil AusSAR).
const sessionKeyFor = (profileId: 'aussar' | 'iamsar', acct = ''): string =>
  (profileId === 'iamsar' ? 'sar-ai-chat-session-iamsar' : 'sar-ai-chat-session') +
  (acct ? `-${acct}` : '');
const chatHistoryKeyFor = (profileId: 'aussar' | 'iamsar', acct = ''): string =>
  (profileId === 'iamsar' ? 'sar-ai-chat-history-iamsar' : 'sar-ai-chat-history') +
  (acct ? `-${acct}` : '');

/** Fase 3: prompt review pasca-apply — AI menjalankan run_pipeline +
 *  validate_plan (tool server Fase 2) lalu MENYAMPAIKAN catatan/peringatan;
 *  DILARANG mengubah angka atau mengisi ulang worksheet. */
const CASE_REVIEW_PROMPT = 'Data kasus hasil ekstraksi soal sudah diterapkan ke worksheet. Jalankan validate_plan untuk memeriksa konsistensi data dan run_pipeline untuk menghitung seluruh rantai, lalu REVIEW hasilnya: ringkas langkah yang ok/skipped/error, peringatan penting, asumsi yang dipakai, dan data yang masih kurang untuk tahap berikutnya. DILARANG mengubah angka, mengisi ulang worksheet, atau menghitung sendiri — semua angka hanya dari tool aplikasi.';

const QUICK_PROMPTS = [
  {
    label: 'Buat Kasus ASW',
    prompt:
      'Buatkan contoh kasus SAR maritim lengkap dengan data ASW. Gunakan distress time hari ini, datum time 15 jam kemudian, dengan data angin dari BMKG per 6 jam.',
  },
  {
    label: 'Buat Kasus AWA',
    prompt:
      'Buatkan contoh kasus SAR penerbangan pesawat kecil yang mengalami engine failure pada ketinggian 12.000 feet. Lengkap dengan data angin atas per ketinggian.',
  },
  {
    label: 'Upload Soal / Kasus',
    prompt:
      'Saya akan melampirkan dokumen/gambar soal kasus SAR. Tolong telaah isinya, ekstrak data operasi, dan siapkan input ke worksheet.',
  },
  {
    label: 'Jelaskan ASW & Mobo',
    prompt:
      'Jelaskan cara menentukan arah dan kecepatan Average Surface Wind (ASW) menggunakan Maneuvering Board.',
  },
];

/** Quick prompt profil IAMSAR — soal kasus dianalisa AI → set_iamsar_fields. */
const QUICK_PROMPTS_IAMSAR = [
  {
    label: 'Soal Kasus Marine (App. K)',
    prompt:
      'Analisa soal kasus SAR metode IAMSAR 2022 berikut: kapal karet 6 orang hanyut — LKP 03°30N 127°30E, distress time hari ini 06:00Z, datum time 15 jam kemudian, angin permukaan per interval (mis. 010°/12 kts 0-6j, 020°/15 kts 6-12j, 030°/18 kts 12-15j), arus tidal 060°/0.8 kts, SRU: helikopter 120 kts + kapal 18 kts dengan endurance dan daylight. Ekstrak semua data dan isi worksheet IAMSAR yang relevan (ASW, WC, TWC, Datum, Zta) via tool.',
  },
  {
    label: 'Soal Kasus ADW (ditching)',
    prompt:
      'Analisa soal kasus IAMSAR ditching berikut: pesawat mengalami engine failure di ketinggian 12.000 feet, TAS 140 kts, glide ratio 9:1, angin atas per ketinggian (3000 ft 250°/30 kts, 6000 ft 240°/40 kts, 9000 ft 230°/50 kts), heading 270°. Ekstrak datanya dan isi worksheet AWA (K-10) dan Aeronautical Drift (K-6/K-7) via tool — heading dinyatakan jelas agar displacement dihitung.',
  },
  {
    label: 'Soal Kasus Darat / Ground Team',
    prompt:
      'Analisa soal kasus IAMSAR pencarian darat berikut: pendaki hilang di lereng gunung, terakhir terlihat di posisi shelter, visibility 10 km, ground team 12 orang, peta topografi 1:50.000. Ekstrak data kasus dan jelaskan klasifikasi skenarionya (marine drift worksheet TIDAK berlaku), lalu isi worksheet darat yang relevan via tool.',
  },
  {
    label: 'Upload Soal / Kasus',
    prompt:
      'Saya akan melampirkan dokumen/gambar soal kasus SAR. Tolong telaah isinya, ekstrak data operasi, dan siapkan input ke worksheet.',
  },
];

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const res = reader.result as string;
      const commaIdx = res.indexOf(',');
      resolve(commaIdx !== -1 ? res.substring(commaIdx + 1) : res);
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function getFileIcon(fileName: string) {
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.pdf')) return <FileText className="h-3.5 w-3.5 text-rose-500" />;
  if (
    lower.endsWith('.png') ||
    lower.endsWith('.jpg') ||
    lower.endsWith('.jpeg') ||
    lower.endsWith('.webp')
  )
    return <ImageIcon className="h-3.5 w-3.5 text-sky-500" />;
  if (lower.endsWith('.xlsx') || lower.endsWith('.xls') || lower.endsWith('.csv'))
    return <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-500" />;
  if (lower.endsWith('.docx') || lower.endsWith('.doc'))
    return <FileText className="h-3.5 w-3.5 text-blue-500" />;
  if (lower.endsWith('.pptx') || lower.endsWith('.ppt'))
    return <FileText className="h-3.5 w-3.5 text-amber-500" />;
  return <File className="h-3.5 w-3.5 text-slate-500" />;
}

function formatFileSize(bytes?: number): string {
  if (!bytes) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** Kandidat waktu hasil tafsiran AI atas soal (tool clarify_datum_time / clarify_incident_time). */
interface DatumTimeCandidate {
  label?: string;
  value?: string;
  source?: string;
  /** Tanggal bagian depan value (kartu ekstraksi — untuk penggabungan datum). */
  dateLabel?: string;
  /** 1 = frasa soal "esok"/"besok" — kandidat tanpa tanggal digabung tanggal soal +1 hari (resolveDatumTimeValue). */
  dayOffset?: number;
}

/** Kartu pilihan tanggal/waktu hasil parse-case (aturan pengguna): bila tanggal
 *  soal ambigu (DD/MM vs MM/DD) atau ≥2 kandidat waktu, pengguna MEMILIH di
 *  kartu — nilai otomatis tidak diisi server (lihat /api/ai/parse-case).
 *  Kandidat hanya tanggal/waktu yang tertulis di soal (data angin & forecast
 *  cuaca dikecualikan); kandidat berfrasa "esok"/"besok" = hari berikutnya
 *  (tanggal soal +1 hari — lihat dayOffset). */
interface ExtractionTimeClarificationCard {
  kind: 'incident' | 'datum';
  question: string;
  candidates: DatumTimeCandidate[];
  baseDateLabel?: string;
}

/**
 * Kartu klarifikasi waktu (tool clarify_datum_time / clarify_incident_time,
 * non-mutating): pengguna memilih salah satu kandidat tafsiran AI atau
 * mengisi manual di chat. Jawaban dikirim sebagai pesan user sehingga AI
 * meneruskan set_asw_case / set_aero_drift_case dengan nilai yang
 * dikonfirmasi (alur pratinjau/konfirmasi tetap berlaku).
 */
function DatumTimeClarifyCard({
  question,
  candidates,
  answered,
  onAnswer,
  title = 'Klarifikasi Datum Time',
  manualPlaceholder = 'Isi datum time manual, mis. 18 Nov 2026 03.00 UTC',
  answeredLabel = 'Datum time',
}: {
  question?: string;
  candidates?: DatumTimeCandidate[];
  answered?: string;
  onAnswer: (candidate: DatumTimeCandidate) => void;
  title?: string;
  manualPlaceholder?: string;
  answeredLabel?: string;
}) {
  const [manual, setManual] = useState('');
  const basarnasPreview = manual.trim() ? toBasarnasTimeFormat(manual) : null;
  const validCandidates = (candidates ?? []).filter((c) => c.value);
  return (
    <div className="mt-2 border border-amber-300 bg-amber-50 rounded-lg p-2.5 space-y-2">
      <div className="flex items-center gap-1.5 text-[11px] font-bold text-amber-900">
        <HelpCircle className="h-3.5 w-3.5" /> {title}
      </div>
      {question && <p className="text-[11px] text-slate-800 whitespace-pre-wrap">{question}</p>}
      {answered ? (
        <div className="text-[11px] font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded px-2 py-1.5 flex items-center gap-1.5">
          <Check className="h-3.5 w-3.5 shrink-0" />
          <span>{answeredLabel} dikirim ke chat: <span className="font-mono">{answered}</span></span>
        </div>
      ) : (
        <>
          {validCandidates.length > 0 && (
            <div className="space-y-1.5">
              {validCandidates.map((c, ci) => (
                <button
                  key={ci}
                  type="button"
                  onClick={() => onAnswer({ label: c.label, value: c.value as string, source: c.source, dateLabel: c.dateLabel, dayOffset: c.dayOffset })}
                  className="w-full text-left bg-white border border-slate-300 hover:border-emerald-400 hover:bg-emerald-50 rounded-md px-2 py-1.5 transition-colors"
                >
                  <span className="block text-[11px] font-bold text-slate-900">{c.label || c.value}</span>
                  {c.source && (
                    <span className="block text-[10px] text-slate-500 italic mt-0.5">&ldquo;{c.source}&rdquo;</span>
                  )}
                </button>
              ))}
            </div>
          )}
          <div className="flex items-center gap-1.5">
            <input
              type="text"
              value={manual}
              onChange={(e) => setManual(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && manual.trim()) {
                  e.preventDefault();
                  onAnswer({ value: manual.trim() });
                }
              }}
              placeholder={validCandidates.length > 0 ? 'atau isi manual' : manualPlaceholder}
              spellCheck={false}
              data-ms-editor="true"
              className="flex-1 min-w-0 text-[11px] font-mono bg-white border border-slate-300 rounded-md px-2 py-1.5 focus:outline-none focus:border-emerald-400"
            />
            <button
              type="button"
              disabled={!manual.trim()}
              onClick={() => manual.trim() && onAnswer({ value: manual.trim() })}
              className="shrink-0 text-[11px] bg-sar-primary hover:bg-sar-primary-hover disabled:bg-slate-300 text-white font-bold px-2.5 py-1.5 rounded-md flex items-center gap-1 transition-colors"
            >
              <Send className="h-3 w-3" /> Kirim
            </button>
          </div>
          {basarnasPreview && (
            <p className="text-[10px] text-slate-600">
              → format Basarnas: <b className="font-mono">{basarnasPreview} Z</b> (worksheet otomatis mengonversi)
            </p>
          )}
        </>
      )}
    </div>
  );
}

export default function AIChatPanel({
  profileId = 'aussar',
  accountKey,
  onApplyASW,
  onApplyAWA,
  onApplyLKP,
  onApplyAeroDrift,
  onApplyDatum,
  onApplyWS2,
  onApplyWS3,
  onApplyWS4,
  onApplyWS8,
  onApplyAssetAllocation,
  onApplyIamsarAssetAllocation,
  onApplySearchPattern,
  onApplyIntercept,
  onApplySetFields,
  onApplyIamsarFields,
  onApplyCaseSteps,
  stateSnapshot,
  documentSnapshot,
  onAiBatchStart,
  onAiBatchEnd,
  aiBatches,
  onUndoAiBatch,
  onFocusWorksheet,
  isOpen: controlledIsOpen,
  onToggle,
  className = '',
  activeWorkspace,
  workspaceEntries = [],
  workspaceContextBlock,
  onSaveWorkspaceSnapshot,
  onLogConversation,
}: AIChatPanelProps) {
  const [internalIsOpen, setInternalIsOpen] = useState(false);
  const isOpen = controlledIsOpen !== undefined ? controlledIsOpen : internalIsOpen;
  const setIsOpen = (open: boolean) => {
    if (onToggle) onToggle(open);
    else setInternalIsOpen(open);
  };

  const [showSettings, setShowSettings] = useState(false);
  // PEMISAHAN PROFIL: sessionId & riwayat percakapan PER PROFIL — toggle
  // AusSAR/IAMSAR mengganti sesi chat sepenuhnya (riwayat & rantai interaksi
  // Gemini tidak terbawa antar profil).
  const [sessionIdByProfile, setSessionIdByProfile] = useState<Record<'aussar' | 'iamsar', string>>({ aussar: '', iamsar: '' });
  const sessionId = sessionIdByProfile[profileId];
  const setSessionId = (value: string) => setSessionIdByProfile((prev) => ({ ...prev, [profileId]: value }));
  const [messagesByProfile, setMessagesByProfile] = useState<Record<'aussar' | 'iamsar', ChatMessage[]>>({ aussar: [], iamsar: [] });
  const messages = messagesByProfile[profileId];
  const setMessages = (value: ChatMessage[] | ((prev: ChatMessage[]) => ChatMessage[])) =>
    setMessagesByProfile((prev) => ({
      ...prev,
      [profileId]: typeof value === 'function'
        ? (value as (p: ChatMessage[]) => ChatMessage[])(prev[profileId])
        : value,
    }));
  const [input, setInput] = useState('');
  // Jawaban pengguna atas kartu klarifikasi datum time (key: `clarify-<msgIdx>-<fi>`).
  const [clarifyAnswers, setClarifyAnswers] = useState<Record<string, string>>({});
  const [attachedFiles, setAttachedFiles] = useState<UploadedAttachment[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  // Catatan auto-retry sisi klien saat Gemini high-demand (tampil di indikator loading).
  const [autoRetryNote, setAutoRetryNote] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [snapshotSaving, setSnapshotSaving] = useState(false);
  const [showWorkspace, setShowWorkspace] = useState(true);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  // Kartu konfirmasi Search object profil IAMSAR sudah dibuat untuk analisis
  // kasus BERJALAN (reset tiap kirim pesan baru) — mencegah kartu dobel saat
  // operator menerapkan beberapa batch pratinjau untuk kasus yang sama, dan
  // fallback kartu TIDAK lagi digerbangi nilai store (nilai lama kasus lampau
  // membuat kartu tidak pernah muncul untuk kasus baru — keluhan operator).
  const iamsarIdentityCardShownRef = useRef(false);

  const applyFunctionCalls = useCallback((calls: ChatMessage['functionCalls']) => {
    if (!calls?.length) return { applied: false, invalidIntercept: false, attempted: false, appliedWorksheetNames: [] as string[], failedWorksheets: [] as string[], incompleteWorksheetNames: [] as string[], preferredWorksheet: '', iamsarObjectProposal: null as { proposed: string; formId: string } | null };
    let applied = false;
    let invalidIntercept = false;
    let attempted = false;
    const appliedWorksheets: string[] = [];
    const failedWorksheets: string[] = [];
    // Worksheet yang diterapkan dengan data parsial (pilihan planner belum lengkap
    // — visibilitas/kelelahan/TAS/safety factor). Dilaporkan ke pengguna agar
    // tahu field apa yang harus dilengkapi manual di worksheet.
    const incompleteWorksheets: string[] = [];
    // Usulan Search object pertama dari set_iamsar_fields (profil IAMSAR) —
    // TIDAK diterapkan langsung; ditampilkan sebagai kartu konfirmasi di kolom
    // chat (pola kartu AusSAR) dan baru ditulis ke store setelah operator memilih.
    let iamsarObjectProposal: { proposed: string; formId: string } | null = null;
    for (const call of calls) {
      // Normalisasi argumen SEBELUM gate validasi: angka-string ("140"),
      // varian enum ("Fixed Wing", "no", "20 km"), dan teks target bebas
      // ("life raft 6 person") dikonversi ke bentuk kanonik. Tanpa ini satu
      // format menyimpang menolak SELURUH worksheet padahal pratinjau sudah
      // menampilkannya (bug: hanya AWA yang terisi setelah Terapkan).
      const args = normalizeCaseToolArgs(call.name, call.args ?? {});
      switch (call.name) {
        case 'set_fields': {
          // Fase 2 (keputusan no.5): tool generik — validasi registry, lalu
          // teruskan ke applier halaman (satu mekanisme update yang sama).
          attempted = true;
          const parsed = parseSetFieldsArgs(args);
          if (!parsed.ok) {
            failedWorksheets.push(`set_fields: ${parsed.errors[0] ?? 'argumen tidak valid'}`);
            break;
          }
          const appliedOk = onApplySetFields?.(parsed.applied) ?? false;
          if (appliedOk) {
            applied = true;
            appliedWorksheets.push(parsed.applied.worksheet);
          } else {
            failedWorksheets.push(parsed.applied.worksheet);
          }
          break;
        }
        case 'set_iamsar_fields': {
          // Profil IAMSAR: kemampuan sama dengan set_fields — validasi registry
          // (satu sumber aturan dengan server), penerapan ke form asli IAMSAR
          // via bridge (IamsarFormStore), BUKAN ke state worksheet AusSAR.
          attempted = true;
          const parsedIamsar = parseIamsarFieldsArgs(args);
          if (!parsedIamsar.ok) {
            // SELAMATKAN usulan Search object: satu kunci tidak terdaftar
            // menolak SELURUH panggilan, tetapi usulan objek dari analisis AI
            // tidak boleh hilang bersama panggilan itu — ambil id.searchObject
            // dari args mentah sebagai usulan kartu konfirmasi.
            const rawSalvage = (args as { values?: unknown }).values;
            if (rawSalvage && typeof rawSalvage === 'object' && !Array.isArray(rawSalvage) && !iamsarObjectProposal) {
              const rawObject = (rawSalvage as Record<string, unknown>)[IAMSAR_SEARCH_OBJECT_KEY];
              const salvaged = typeof rawObject === 'string' ? rawObject.trim().slice(0, 120) : '';
              if (salvaged) {
                iamsarObjectProposal = {
                  proposed: salvaged,
                  formId: typeof args.formId === 'string' ? args.formId : 'iamsar-k13-datum',
                };
              }
            }
            failedWorksheets.push(`set_iamsar_fields: ${parsedIamsar.errors[0] ?? 'argumen tidak valid'}`);
            break;
          }
          // Search object dari AI DITAHAN sebagai usulan kartu konfirmasi
          // (id.searchObject tidak ditulis ke store sebelum operator memilih).
          const { values: applyValues, proposal } = splitIamsarSearchObjectProposal(parsedIamsar.applied.values);
          if (proposal !== null && !iamsarObjectProposal) {
            iamsarObjectProposal = { proposed: proposal, formId: parsedIamsar.applied.formId };
          }
          if (Object.keys(applyValues).length === 0) break; // panggilan hanya usulan objek
          const appliedIamsarOk = onApplyIamsarFields?.({ formId: parsedIamsar.applied.formId, values: applyValues }) ?? false;
          if (appliedIamsarOk) {
            applied = true;
            appliedWorksheets.push(parsedIamsar.applied.formId);
            // Kunci asing tidak lagi menggagalkan panggilan — cukup catatan
            // konsol (sisanya sudah diterapkan ke worksheet).
            if (parsedIamsar.ignored.length > 0) {
              console.warn(
                `[set_iamsar_fields] ${parsedIamsar.ignored.length} storeKey tidak terdaftar diabaikan: ${parsedIamsar.ignored.slice(0, 5).join(', ')}${parsedIamsar.ignored.length > 5 ? ' …' : ''}`,
              );
            }
          } else {
            failedWorksheets.push(parsedIamsar.applied.formId);
          }
          break;
        }
        case 'set_asw_case': {
          const data = args as Parameters<NonNullable<typeof onApplyASW>>[0];
          attempted = true;
          if (data.windData?.length && data.distressTime && data.datumTime && ['3h', '6h'].includes(data.intervalMode)) {
            onApplyASW?.(data);
            applied = true;
            appliedWorksheets.push('asw');
          } else {
            failedWorksheets.push('ASW');
          }
          break;
        }
        case 'set_awa_case': {
          const raw = args as Parameters<NonNullable<typeof onApplyAWA>>[0];
          attempted = true;
          // distressAltFt kadang dikirim AI sebagai string ("10000") — koerce
          // dulu; sebelumnya string lolos gate ("10000" > 0) lalu menggagalkan
          // computeAWA (Number.isFinite menolak string) sehingga SELURUH kolom
          // hasil worksheet AWA kosong walau baris angin terisi.
          const distressAltFt = parseAltitudeFt(raw.distressAltFt);
          // Normalisasi baris angin SEBELUM gate & apply: altObs "Surface"/
          // "3000 FT"/FL → angka, baris tak valid dibuang, duplikat didedup,
          // urut naik. Tanpa ini SATU baris rusak membuat computeAWA menolak
          // seluruh perhitungan → kolom "Altitude interval (A)" dan hasil AWA
          // kosong semua (bug soal kasus FULL EXERCISE SRX48).
          const windRows = normalizeAwaWindRows(
            ((raw as { windData?: unknown[] }).windData
              ?? (raw as { observations?: unknown[] }).observations
              ?? []) as unknown,
          );
          const data = {
            ...raw,
            distressAltFt: Number.isFinite(distressAltFt) ? distressAltFt : raw.distressAltFt,
            windData: windRows,
          };
          // Gate sejajar worksheet: distressAltFt 0 (soal tak menyebut
          // ketinggian) TETAP boleh diisi — computeAWA menghitung dari surface;
          // yang wajib hanya ≥2 baris angin (hitung SETELAH normalisasi).
          if (Number.isFinite(distressAltFt) && distressAltFt >= 0 && windRows.length >= 2) {
            onApplyAWA?.(data);
            applied = true;
            appliedWorksheets.push('awa');
          } else {
            failedWorksheets.push('AWA (butuh ≥2 baris angin valid + ketinggian valid)');
          }
          break;
        }
        case 'set_aero_drift_case': {
          const data = args as unknown as AeroDriftInitialState;
          attempted = true;
          const incidentOk = Number.isFinite(data.incidentPos?.lat)
            && Math.abs(data.incidentPos?.lat ?? 999) <= 90
            && Number.isFinite(data.incidentPos?.lng)
            && Math.abs(data.incidentPos?.lng ?? 999) <= 180;
          const aircraftReady = data.useAircraftGlide === true
            ? Number.isFinite(data.aircraftAltMaxFt) && Number.isFinite(data.aircraftAltMinFt)
              && (data.aircraftAltMaxFt ?? 0) > (data.aircraftAltMinFt ?? -1) && (data.aircraftAltMinFt ?? -1) >= 0
              && (data.aircraftGlideRatio ?? 0) > 0 && (data.aircraftTASgKts ?? 0) > 0
              && Number.isFinite(data.aircraftDescentHeadingDeg)
            : true;
          const parachuteReady = data.useParachute === true
            ? Number.isFinite(data.parachuteAltMaxFt) && Number.isFinite(data.parachuteTerrainAltFt)
              && (data.parachuteAltMaxFt ?? 0) > (data.parachuteTerrainAltFt ?? -1) && (data.parachuteTerrainAltFt ?? -1) >= 0
              && (data.parachuteRateOfDescentFtMin ?? 0) > 0
              && (data.parachuteType === 'round-zero-glide'
                || ((data.parachuteGlideRatio ?? 0) > 0 && (data.parachuteTASgKts ?? 0) > 0
                  && Number.isFinite(data.parachuteDescentHeadingDeg)))
            : true;
          const anySegment = data.useAircraftGlide === true || data.useParachute === true;
          if (incidentOk && anySegment && aircraftReady && parachuteReady) {
            onApplyAeroDrift?.(data);
            applied = true;
            appliedWorksheets.push('aero');
          } else {
            failedWorksheets.push('ADW (Aero Drift)');
          }
          break;
        }
        case 'set_lkp': {
          const data = args as { lat: number; lng: number };
          attempted = true;
          if (Number.isFinite(data.lat) && Math.abs(data.lat) <= 90 && Number.isFinite(data.lng) && Math.abs(data.lng) <= 180) {
            onApplyLKP?.(data);
            applied = true;
            appliedWorksheets.push('datum');
          } else {
            failedWorksheets.push('LKP');
          }
          break;
        }
        case 'set_datum_case': {
          const data = args as Parameters<NonNullable<typeof onApplyDatum>>[0];
          attempted = true;
          // Validasi id leeway langsung dari Table I-1/I-2 di lib (satu sumber kebenaran).
          const leewayIds = LEEWAY_OBJECT_TYPES.map((t) => t.id);
          const currentsOk = Number.isFinite(data.driftInterval) && data.driftInterval > 0
            && Number.isFinite(data.seaCurrentDir) && data.seaCurrentDir >= 0 && data.seaCurrentDir < 360
            && Number.isFinite(data.seaCurrentSpeed) && data.seaCurrentSpeed >= 0;
          // Rantai penerbangan (ADW → Datum): LKP otomatis dari posisi ditching
          // hasil ADW — lkp/latitude tidak dikirim oleh AI.
          const adwLandingOk = data.lkpSource === 'adw-landing';
          const explicitOk = Number.isFinite(data.latitude) && (data.latitude ?? -1) >= 0 && (data.latitude ?? 91) <= 90
            && Number.isFinite(data.lkp?.lat) && Math.abs(data.lkp?.lat ?? 999) <= 90
            && Number.isFinite(data.lkp?.lng) && Math.abs(data.lkp?.lng ?? 999) <= 180;
          if (currentsOk && leewayIds.includes(data.leewayObjectId ?? '') && (adwLandingOk || explicitOk)) {
            // Table J (Appendix J): id alat navigasi → fix error NM dipetakan
            // DETERMINISTIK di aplikasi (satu sumber kebenaran: TABLE_J1/J2_NAV_ERRORS),
            // bukan angka yang dikira-kira model — mis. yNavAid 'gps' → Y = 0.1 NM.
            // X/Y numerik tetap dipakai hanya bila id tidak dikenal/tidak dikirim.
            const xFromNavAid = mapNavAidToFixError(data.xNavAid);
            const yFromNavAid = mapNavAidToFixError(data.yNavAid);
            onApplyDatum?.({ ...data, X: xFromNavAid ?? data.X, Y: yFromNavAid ?? data.Y });
            applied = true;
            appliedWorksheets.push('datum');
          } else {
            failedWorksheets.push('Datum (WS 1)');
          }
          break;
        }
        case 'set_ws2_case': {
          const data = args as Worksheet2InitialState;
          attempted = true;
          // Gate DUA TINGKAT: platform + objek = fakta inti (wajib); TAS,
          // visibilitas, kelelahan = pilihan planner (boleh menyusul — lembar
          // tetap terisi parsial dan planner melengkapinya manual). Sebelumnya
          // SEMUA field wajib → soal tanpa visibilitas/fatigue menolak seluruh
          // WS 2 padahal pratinjau menampilkannya (hanya AWA yang terisi).
          const coreOk = ['fixed-wing', 'helicopter'].includes(data.searchPlatform ?? '')
            && W2_TARGET_OPTIONS.some((target) => target.id === data.searchObject);
          const missing: string[] = [];
          if (!(Number.isFinite(data.searchTas) && (data.searchTas ?? 0) > 0)) missing.push('TAS pencarian');
          if (!(Number.isInteger(data.visibilityIndex) && (data.visibilityIndex ?? -1) >= 0 && (data.visibilityIndex ?? 6) <= 5)) missing.push('visibilitas');
          if (!['Yes', 'No'].includes(data.isFatigue ?? '')) missing.push('kelelahan (fatigue)');
          if (coreOk) {
            onApplyWS2?.(data);
            applied = true;
            appliedWorksheets.push('ws2');
            if (missing.length > 0) incompleteWorksheets.push(`WS 2 — lengkapi: ${missing.join(', ')}`);
          } else {
            failedWorksheets.push('WS 2');
          }
          break;
        }
        case 'set_ws3_case': {
          const data = args as Worksheet3InitialState;
          attempted = true;
          // Gate dua tingkat (lihat WS 2): objek = fakta inti; visibilitas,
          // vegetasi, fatigue, platform = pilihan planner yang boleh menyusul.
          const coreOk = ['person', 'vehicle', 'aircraft-under-5700', 'aircraft-over-5700'].includes(data.searchObject ?? '');
          const missing: string[] = [];
          if (![5, 10, 20, 30, 40].includes(data.visibilityKm ?? 0)) missing.push('visibilitas (km)');
          if (!['under-15', '15-60', '60-85', 'over-85'].includes(data.vegetationType ?? '')) missing.push('vegetasi');
          if (typeof data.isFatigue !== 'boolean') missing.push('kelelahan (fatigue)');
          if (!['fixed-wing', 'helicopter'].includes(data.searchPlatform ?? '')) missing.push('platform pencarian');
          if (coreOk) {
            onApplyWS3?.(data);
            applied = true;
            appliedWorksheets.push('ws3');
            if (missing.length > 0) incompleteWorksheets.push(`WS 3 — lengkapi: ${missing.join(', ')}`);
          } else {
            failedWorksheets.push('WS 3 (Land)');
          }
          break;
        }
        case 'set_ws4_case': {
          const data = args as Worksheet4InitialState;
          attempted = true;
          const validFactors = [1.1, 1.8, 2, 2.3, 2.6];
          const validLegs = Array.isArray(data.routeLegDistancesNm) && data.routeLegDistancesNm.length === 3 && data.routeLegDistancesNm.every((value) => Number.isFinite(value) && value >= 0);
          const validLegacyTr = Array.isArray(data.trList) && data.trList.length === 4 && data.trList.every((value) => Number.isFinite(value) && value >= 0);
          const validStart = data.trStartMode === 'manual'
            ? Number.isFinite(data.initialTrNm) && (data.initialTrNm ?? -1) >= 0
            : data.trStartMode === 'elapsed-time'
              && Number.isFinite(data.targetTasKts) && (data.targetTasKts ?? 0) > 0
              && Number.isFinite(data.elapsedMinutesSinceLastFix) && (data.elapsedMinutesSinceLastFix ?? -1) >= 0;
          const validTargetNav = ['gps', 'non-gps', 'custom', 'self-contained', 'other-aircraft', 'dead-reckoning'].includes(data.targetNavigationType ?? '');
          const requiresBaseErrors = data.targetNavigationType === 'custom';
          const validFixErrors = !requiresBaseErrors || (Array.isArray(data.fixErrors) && data.fixErrors.length === 4 && data.fixErrors.every((value) => Number.isFinite(value) && value >= 0));
          const validWaypoints = data.routePoints === undefined || (Array.isArray(data.routePoints) && data.routePoints.length === 4 && data.routePoints.every((point) => point !== null && typeof point === 'object' && typeof point.name === 'string'
            && Number.isFinite(point.lat) && Math.abs(point.lat) <= 90 && Number.isFinite(point.lng) && Math.abs(point.lng) <= 180
            && typeof point.active === 'boolean'));
          // Gate dua tingkat (lihat WS 2): data rute/TR + y = fakta inti; tipe
          // navigasi, safety factor, fix error dasar boleh menyusul (default
          // planner: circle 1.1 diisi normalizer).
          const routeOk = (validStart && (validLegs || validWaypoints)) || validLegacyTr;
          const coreOk = routeOk && Number.isFinite(data.yNavError) && (data.yNavError ?? -1) >= 0;
          const missing: string[] = [];
          if (!validTargetNav) missing.push('tipe navigasi target');
          if (!validFactors.includes(data.safetyFactor ?? 0)) missing.push('safety factor');
          if (requiresBaseErrors && !validFixErrors) missing.push('fix error dasar (custom)');
          if (coreOk && validFixErrors) {
            onApplyWS4?.(data);
            applied = true;
            appliedWorksheets.push('ws4');
            if (missing.length > 0) incompleteWorksheets.push(`WS 4 — lengkapi: ${missing.join(', ')}`);
          } else {
            failedWorksheets.push('WS 4');
          }
          break;
        }
        case 'set_ws8_case': {
          const data = args as Worksheet8InitialState;
          attempted = true;
          const validVisibility = data.eyeHeight === 'MERSHIP'
            ? ['5', '10', '20', '30', '40'].includes(data.visibilityKm ?? '')
            : ['2', '5', '10', '15', '20', '>25'].includes(data.visibilityKm ?? '');
          // Gate dua tingkat (lihat WS 2): jenis SRU + eye height + objek = inti;
          // visibilitas/kelelahan/kecepatan = pilihan planner yang boleh menyusul.
          const coreOk = ['rescue-vessel', 'patrol-boat', 'rib', 'sea-rider'].includes(data.sruType ?? '')
            && ['8', '14', 'MERSHIP'].includes(data.eyeHeight ?? '')
            && W8_TARGET_OPTIONS.some((target) => target.id === data.searchObject);
          const missing: string[] = [];
          if (!validVisibility) missing.push('visibilitas (km)');
          if (!['Yes', 'No'].includes(data.isFatigue ?? '')) missing.push('kelelahan (fatigue)');
          if (!(data.vesselSpeedKts === undefined || (Number.isFinite(data.vesselSpeedKts) && data.vesselSpeedKts >= 0))) missing.push('kecepatan kapal');
          if (coreOk) {
            onApplyWS8?.(data);
            applied = true;
            appliedWorksheets.push('ws8');
            if (missing.length > 0) incompleteWorksheets.push(`WS 8 — lengkapi: ${missing.join(', ')}`);
          } else {
            failedWorksheets.push('WS 8');
          }
          break;
        }
        case 'set_asset_allocation_case': {
          // TAF dari soal kasus (analisa AI) dinormalisasi dulu: terima variasi
          // tulisan seperti "Cerah"/"CLEAR"/"INTER"/"intermittent"/"temporary"
          // agar lembar tetap diterapkan dan TAF terisi, bukan ditolak.
          const data: AssetAllocationCaseInput = { ...(args as unknown as AssetAllocationCaseInput), tafCondition: normalizeTafCondition((args as unknown as AssetAllocationCaseInput).tafCondition) };
          attempted = true;
          const validType = ['rescue-vessel', 'patrol-boat', 'rib', 'sea-rider', 'helicopter', 'fixed-wing-aircraft'].includes(data.sruType ?? '');
          const validBaseName = typeof data.homeBaseName === 'string' && data.homeBaseName.trim() !== '';
          const validBaseCoords = (data.homeBaseLat === undefined && data.homeBaseLng === undefined)
            || (Number.isFinite(data.homeBaseLat) && Math.abs(data.homeBaseLat ?? 0) <= 90
              && Number.isFinite(data.homeBaseLng) && Math.abs(data.homeBaseLng ?? 0) <= 180);
          const nonNegative = (value?: number) => value === undefined || (Number.isFinite(value) && value >= 0);
          if (validType && validBaseName && validBaseCoords
            && nonNegative(data.transitSpeedKts) && nonNegative(data.searchSpeedKts)
            && nonNegative(data.enduranceHours) && nonNegative(data.sweepWidthNm)
            && (data.airEngineType === undefined || ['piston', 'turbine'].includes(data.airEngineType))
            && (data.tafCondition === undefined || ['cerah', 'inter', 'tempo'].includes(data.tafCondition))) {
            onApplyAssetAllocation?.(data);
            applied = true;
            appliedWorksheets.push('asset-allocation');
          } else {
            failedWorksheets.push('Alokasi Aset');
          }
          break;
        }
        case 'set_iamsar_asset_allocation_case': {
          // Profil IAMSAR — Worksheet Alokasi Aset SRU (copy fitur AusSAR,
          // penghitungan EST DIHAPUS): 1 alut/SRU di soal kasus = 1 lembar pada
          // instansi domain alutnya. Validasi sama dengan jalur AusSAR TANPA
          // airEngineType/tafCondition (TSF IAMSAR = Tr Go + Tr Back otomatis;
          // TAF tidak dipakai) — payload di luar itu diabaikan.
          const dataIamsar = args as unknown as AssetAllocationCaseInput;
          // TAF dari soal dinormalisasi (paritas jalur AusSAR) — lembar EST
          // asli alut udara membutuhkannya untuk komponen TSF.
          if (dataIamsar.tafCondition !== undefined) {
            dataIamsar.tafCondition = normalizeTafCondition(dataIamsar.tafCondition);
          }
          if (dataIamsar.airEngineType !== undefined
            && !['piston', 'turbine'].includes(String(dataIamsar.airEngineType))) {
            delete dataIamsar.airEngineType; // nilai di luar enum → abaikan, operator melengkapi
          }
          attempted = true;
          // Nama pangkalan kosong dari model → default deterministik (soal
          // lazimnya hanya memberi KOORDINAT lokasi aset tanpa nama pangkalan —
          // lembar tetap dibuat, bukan ditolak gate karena nama kosong).
          if (typeof dataIamsar.sruName === 'string' && dataIamsar.sruName.trim() !== ''
            && (typeof dataIamsar.homeBaseName !== 'string' || dataIamsar.homeBaseName.trim() === '')) {
            dataIamsar.homeBaseName = `Lokasi aset ${dataIamsar.sruName.trim()}`;
          }
          const validTypeIamsar = ['rescue-vessel', 'patrol-boat', 'rib', 'sea-rider', 'helicopter', 'fixed-wing-aircraft'].includes(dataIamsar.sruType ?? '');
          const validBaseNameIamsar = typeof dataIamsar.homeBaseName === 'string' && dataIamsar.homeBaseName.trim() !== '';
          const validBaseCoordsIamsar = (dataIamsar.homeBaseLat === undefined && dataIamsar.homeBaseLng === undefined)
            || (Number.isFinite(dataIamsar.homeBaseLat) && Math.abs(dataIamsar.homeBaseLat ?? 0) <= 90
              && Number.isFinite(dataIamsar.homeBaseLng) && Math.abs(dataIamsar.homeBaseLng ?? 0) <= 180);
          const nonNegativeIamsar = (value?: number) => value === undefined || (Number.isFinite(value) && value >= 0);
          if (validTypeIamsar && validBaseNameIamsar && validBaseCoordsIamsar
            && nonNegativeIamsar(dataIamsar.transitSpeedKts) && nonNegativeIamsar(dataIamsar.searchSpeedKts)
            && nonNegativeIamsar(dataIamsar.enduranceHours) && nonNegativeIamsar(dataIamsar.sweepWidthNm)) {
            onApplyIamsarAssetAllocation?.(dataIamsar);
            applied = true;
            appliedWorksheets.push(
              dataIamsar.sruType === 'helicopter' || dataIamsar.sruType === 'fixed-wing-aircraft'
                ? 'asset-allocation-udara'
                : 'asset-allocation-laut',
            );
          } else {
            failedWorksheets.push('Alokasi Aset (IAMSAR)');
          }
          break;
        }
        case 'set_search_pattern_case': {
          const data = args as unknown as SearchPatternPlanInitialState;
          attempted = true;
          const validType = ['PS', 'CS', 'SS', 'VS', 'TS'].includes(data.patternType);
          const validHeading = Number.isFinite(data.orientationDeg) && data.orientationDeg >= 0 && data.orientationDeg < 360;
          const validTurn = data.turnDirection === 'right' || data.turnDirection === 'left';
          const validPatternParameters = data.patternType === 'VS'
            ? Number.isFinite(data.sectorAngleDeg) && (data.sectorAngleDeg ?? 0) > 0 && (data.sectorAngleDeg ?? 360) < 360
              && Number.isFinite(data.sectorLegLengthNm) && (data.sectorLegLengthNm ?? 0) > 0
              && Number.isInteger(data.sectorLegCount) && (data.sectorLegCount ?? 0) > 0
              && validTurn
            : data.patternType === 'SS'
              ? validTurn
              : data.patternType === 'TS'
                ? Number.isFinite(data.trackLineLengthNm) && (data.trackLineLengthNm ?? 0) > 0
                  && typeof data.tsReturn === 'boolean'
                  && (!data.tsReturn || (Number.isFinite(data.tsReturnOffsetNm) && (data.tsReturnOffsetNm ?? 0) > 0))
                : true;
          if (validType && validHeading && validPatternParameters) {
            onApplySearchPattern?.(data);
            applied = true;
            appliedWorksheets.push('search-pattern');
          } else {
            failedWorksheets.push('Search Pattern');
          }
          break;
        }
        case 'set_intercept_case': {
          const data = args as unknown as InterceptInput;
          attempted = true;
          const target = data.target;
          const sru = data.sru;
          const valid = ['head-on', 'overtaking', 'beam-on'].includes(data.type)
            && [target?.pos?.lat, target?.pos?.lng, sru?.pos?.lat, sru?.pos?.lng].every(Number.isFinite)
            && [target?.speedKts, sru?.speedKts].every((value) => Number.isFinite(value) && value > 0)
            && Number.isFinite(target?.courseDeg) && target.courseDeg >= 0 && target.courseDeg < 360
            && Math.abs(target.pos.lat) <= 90 && Math.abs(sru.pos.lat) <= 90
            && Math.abs(target.pos.lng) <= 180 && Math.abs(sru.pos.lng) <= 180;
          if (valid && onApplyIntercept?.(data)) {
            applied = true;
            appliedWorksheets.push('intercept');
          } else {
            invalidIntercept = true;
            failedWorksheets.push('Intercept');
          }
          break;
        }
        default:
          if (call.name.startsWith('set_')) {
            attempted = true;
            failedWorksheets.push(call.name);
          }
          break;
      }
    }
    const preferredWorksheet = appliedWorksheets.includes('intercept') ? 'intercept'
      : appliedWorksheets.includes('search-pattern') ? 'search-pattern'
      : appliedWorksheets.includes('ws3') ? 'ws3'
        : appliedWorksheets.includes('ws4') ? 'ws4'
        : appliedWorksheets.includes('ws2') ? 'ws2'
        : appliedWorksheets.includes('ws8') ? 'ws8'
      : appliedWorksheets.includes('aero') || appliedWorksheets.includes('iamsar-adw') ? 'aero'
      : appliedWorksheets.includes('datum') || appliedWorksheets.includes('iamsar-k13-datum') ? 'datum'
        : appliedWorksheets.includes('awa') || appliedWorksheets.includes('iamsar-awa') ? 'awa'
          : appliedWorksheets.includes('asw') || appliedWorksheets.includes('iamsar-asw') ? 'asw' : '';
    if (preferredWorksheet) onFocusWorksheet?.(preferredWorksheet);
    return { applied, invalidIntercept, attempted, appliedWorksheetNames: appliedWorksheets, failedWorksheets, incompleteWorksheetNames: incompleteWorksheets, preferredWorksheet, iamsarObjectProposal };
  }, [onApplyASW, onApplyAWA, onApplyLKP, onApplyAeroDrift, onApplyDatum, onApplyWS2, onApplyWS3, onApplyWS4, onApplyWS8, onApplyAssetAllocation, onApplyIamsarAssetAllocation, onApplySearchPattern, onApplyIntercept, onApplySetFields, onApplyIamsarFields, onFocusWorksheet]);

  // Load session ID & chat history from localStorage — PER PROFIL + PER AKUN
  // (AusSAR/IAMSAR terpisah, dan setiap akun hanya punya riwayatnya sendiri;
  // akun lain TIDAK bisa melihat riwayat ini). Kolom chat selalu KOSONG saat
  // login — riwayat sendiri hanya dimuat bila pengguna menekan "Muat Riwayat".
  // Kunci lama tanpa sufiks akun dianggap milik profil AusSAR dan tidak lagi
  // dipakai (isolasi akun — permintaan operator).
  const chatAcct = (accountKey ?? '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '-')
    .slice(0, 64);
  const savedHistoryRef = useRef<Record<'aussar' | 'iamsar', ChatMessage[]>>({ aussar: [], iamsar: [] });
  const [hasSavedHistory, setHasSavedHistory] = useState(false);
  useEffect(() => {
    if (typeof window === 'undefined') return;
    setMessagesByProfile({ aussar: [], iamsar: [] });
    for (const pid of ['aussar', 'iamsar'] as const) {
      const sKey = sessionKeyFor(pid, chatAcct);
      const existing = localStorage.getItem(sKey);
      const sid = existing && /^[\w\-]{8,64}$/.test(existing)
        ? existing
        : ((typeof crypto !== 'undefined' && 'randomUUID' in crypto)
          ? crypto.randomUUID()
          : `ses-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`);
      localStorage.setItem(sKey, sid);
      setSessionIdByProfile((prev) => ({ ...prev, [pid]: sid }));
      const history = localStorage.getItem(chatHistoryKeyFor(pid, chatAcct));
      if (history) {
        try {
          const parsed = JSON.parse(history) as ChatMessage[];
          savedHistoryRef.current[pid] = Array.isArray(parsed) ? parsed : [];
        } catch {
          savedHistoryRef.current[pid] = [];
        }
      } else {
        savedHistoryRef.current[pid] = [];
      }
    }
    setHasSavedHistory(
      savedHistoryRef.current.aussar.length > 0 || savedHistoryRef.current.iamsar.length > 0,
    );
  }, [chatAcct]);

  // "Muat Riwayat" — hanya memuat riwayat milik akun ini (per profil),
  // diambil dari snapshot yang dibaca saat login (tidak pernah dari akun lain).
  const loadSavedHistory = useCallback(() => {
    const saved = savedHistoryRef.current[profileId];
    if (!saved.length) return;
    setMessages(saved);
  }, [profileId]);

  // Toggle profil: draft input, lampiran, dan jawaban klarifikasi milik profil
  // lain tidak dibawa — setiap profil mulai dari keadaannya sendiri.
  useEffect(() => {
    setInput('');
    setAttachedFiles([]);
    setClarifyAnswers({});
  }, [profileId]);

  // Save chat history (without base64 payloads to save storage quota) — ke
  // kunci milik profil aktif.
  useEffect(() => {
    if (typeof window !== 'undefined' && messages.length > 0) {
      const sanitized = messages.slice(-50).map((m) => ({
        role: m.role,
        content: m.content,
        files: m.files,
        functionCalls: m.functionCalls,
        applied: m.applied,
        dismissed: m.dismissed,
        // Kartu IAMSAR ikut tersimpan — reload halaman tidak boleh membuat
        // kartu konfirmasi Search object/Datum time yang belum dijawab hilang.
        ...(m.iamsarObjectProposal ? { iamsarObjectProposal: m.iamsarObjectProposal } : {}),
        ...(m.iamsarObjectConfirmed ? { iamsarObjectConfirmed: m.iamsarObjectConfirmed } : {}),
        ...(m.iamsarObjectSkipped ? { iamsarObjectSkipped: m.iamsarObjectSkipped } : {}),
        ...(m.iamsarDatumTimeProposal ? { iamsarDatumTimeProposal: m.iamsarDatumTimeProposal } : {}),
        ...(m.iamsarDatumTimeConfirmed ? { iamsarDatumTimeConfirmed: m.iamsarDatumTimeConfirmed } : {}),
        ...(m.iamsarDatumTimeSkipped ? { iamsarDatumTimeSkipped: m.iamsarDatumTimeSkipped } : {}),
      }));
      localStorage.setItem(chatHistoryKeyFor(profileId, chatAcct), JSON.stringify(sanitized));
    }
  }, [messages, profileId, chatAcct]);

  // Auto-scroll to bottom
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isLoading]);

  const handleFiles = async (filesList: FileList | File[]) => {
    const newFiles: UploadedAttachment[] = [];
    for (let i = 0; i < filesList.length; i++) {
      const file = filesList[i];
      if (file.size > 20 * 1024 * 1024) {
        alert(`File "${file.name}" melebihi batas ukuran 20MB.`);
        continue;
      }
      try {
        const base64 = await readFileAsBase64(file);
        newFiles.push({
          name: file.name,
          type: file.type || 'application/octet-stream',
          size: file.size,
          base64,
        });
      } catch (err) {
        console.error(`Gagal membaca file ${file.name}:`, err);
      }
    }
    setAttachedFiles((prev) => [...prev, ...newFiles]);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      handleFiles(e.target.files);
    }
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const removeAttachedFile = (idx: number) => {
    setAttachedFiles((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      handleFiles(e.dataTransfer.files);
    }
  };

  const sendMessage = useCallback(
    async (text: string) => {
      const trimmed = text.trim();
      if ((!trimmed && attachedFiles.length === 0) || isLoading) return;

      // Analisis kasus baru: kartu konfirmasi Search object boleh muncul lagi
      // (satu kartu per analisis — reset di sini, bukan digerbangi nilai store
      // lama dari kasus sebelumnya).
      iamsarIdentityCardShownRef.current = false;

      const filesToSend = [...attachedFiles];
      const userMsg: ChatMessage = {
        role: 'user',
        content: trimmed || (filesToSend.length > 0 ? 'Mohon telaah dan analisis file terlampir untuk kasus operasi SAR.' : ''),
        files: filesToSend.map((f) => ({ name: f.name, type: f.type, size: f.size })),
      };

      const newMessages = [...messages, userMsg];
      setMessages(newMessages);
      setInput('');
      setAttachedFiles([]);
      setIsLoading(true);

      try {
        const requestPayload: Record<string, unknown> = {
          messages: newMessages.map((m) => ({ role: m.role, content: m.content })),
          // Fase 2: tanpa apiKey (server memakai env GEMINI_API_KEY). sessionId
          // untuk log & riwayat interaksi server-side; caseId untuk konteks.
          files: filesToSend.map((f) => ({ name: f.name, type: f.type, base64: f.base64 })),
        };
        if (sessionId) requestPayload.sessionId = sessionId;
        // PEMISAHAN PROFIL: asisten diarahkan per profil. Profil IAMSAR TIDAK
        // mengirim konteks AusSAR (caseId/Bank Data, state worksheet, snapshot
        // dokumen, workspace memory) — dua profil terpisah total tanpa wiring.
        requestPayload.profileId = profileId;
        if (profileId !== 'iamsar') {
          if (activeWorkspace?.id) requestPayload.caseId = activeWorkspace.id;
          // Fase 2: snapshot state worksheet (get_state/run_pipeline/validate_plan
          // di server memakai data TERKONFIRMASI — tanpa ini tool mengembalikan
          // pesan "state tidak tersedia").
          if (stateSnapshot && Object.keys(stateSnapshot).length > 0) {
            requestPayload.state = stateSnapshot;
          }
          // Fase 4: snapshot dokumen untuk tool fill_form (draf dokumen dari state).
          if (documentSnapshot) {
            requestPayload.documentSnapshot = documentSnapshot;
          }
        }
        // SAR Workflow Memory: blok konteks selektif workspace aktif ikut dikirim
        // (retrieval selektif — bukan seluruh DB/riwayat). AusSAR saja.
        if (workspaceContextBlock && profileId !== 'iamsar') requestPayload.workspaceContext = workspaceContextBlock;
        const requestBody = JSON.stringify(requestPayload);
        // Vercel Functions reject request bodies above 4.5 MB before this route runs.
        // Leave headroom for platform/proxy overhead and give users a useful error.
        if (new Blob([requestBody]).size > 4 * 1024 * 1024) {
          throw new Error(
            'Ukuran lampiran dan riwayat chat melewati batas upload Vercel (4,5 MB). Kompres file atau kirim file yang lebih kecil (sekitar 3 MB atau kurang).'
          );
        }

        // Auto-retry sisi klien: server tidak bisa menunggu lonjakan high-demand
        // Google melewati anggarannya (batas function Vercel 300s), tapi klien
        // bisa. Error transient (high demand/overloaded/timeout/anggaran waktu)
        // dicoba ulang OTOMATIS maksimal 3 percobaan dengan jeda 20 detik
        // berhitung mundur, sehingga pengguna tidak perlu mengirim ulang manual.
        // Error non-transient (kunci salah, lampiran oversize, respons rusak)
        // langsung ditampilkan tanpa retry.
        const TRANSIENT_ERROR_RE = /high demand|resource_exhausted|overloaded|unavailable|lonjakan|sedang sibuk|tidak merespons|anggaran waktu/i;
        const MAX_CHAT_ATTEMPTS = 3;
        for (let chatAttempt = 1; chatAttempt <= MAX_CHAT_ATTEMPTS; chatAttempt += 1) {
          try {
            const res = await fetch('/api/chat', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: requestBody,
            });

            const responseBody = await res.text();
            let data: {
              error?: string;
              text?: string;
              functionCalls?: ChatMessage['functionCalls'];
              serverToolCalls?: ChatMessage['serverToolCalls'];
              fillFormPreview?: FillFormPreview;
              referenceChoices?: ReferenceChoicePayload[];
              bankFallback?: Array<{ caseTitle?: string | null; incidentType?: string; rawText?: string; fields?: unknown[] }>;
            };
            try {
              data = JSON.parse(responseBody);
            } catch {
              const detail = responseBody.trim().slice(0, 600);
              throw new Error(
                `Server mengembalikan respons non-JSON (HTTP ${res.status}). ${detail || 'Isi respons kosong.'}`
              );
            }

            if (!res.ok) {
              throw new Error(data.error || 'API Error');
            }

            // Bank Data lokal (fallback serverless): simpan hasil analisis ke localStorage
            // agar tetap bisa dipakai di panel Bank Data & Dokumen (tab Briefing/Renops).
            if (Array.isArray(data.bankFallback) && data.bankFallback.length > 0) {
              try {
                const LOCAL_BANKS_KEY = 'sar-data-bank-local';
                const stored = JSON.parse(localStorage.getItem(LOCAL_BANKS_KEY) ?? '[]') as Array<Record<string, unknown>>;
                const nowIso = new Date().toISOString();
                for (const rec of data.bankFallback) {
                  if (!Array.isArray(rec.fields)) continue;
                  stored.unshift({
                    id: `local_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
                    caseTitle: rec.caseTitle ?? null,
                    incidentType: rec.incidentType === 'DISASTER' ? 'DISASTER' : 'ACCIDENT',
                    rawText: typeof rec.rawText === 'string' ? rec.rawText : '',
                    fields: rec.fields,
                    createdAt: nowIso,
                    updatedAt: nowIso,
                  });
                }
                localStorage.setItem(LOCAL_BANKS_KEY, JSON.stringify(stored.slice(0, 50)));
              } catch { /* penyimpanan lokal gagal — abaikan */ }
            }

            // PHASE 5: TIDAK auto-apply — semua tool-call yang mengubah
            // peta/state/dokumen lewat kontrak preview/konfirmasi seragam
            // (chatPreview.ts). Pengguna meninjau pratinjau di kartu pesan lalu
            // menekan "Konfirmasi & Terapkan" (handleApply yang sama).
            // Argumen dinormalisasi SEKALI di sini agar pratinjau dan apply
            // memakai nilai yang sama (angka-string/varian enum → kanonik).
            const normalizedCalls = (data.functionCalls ?? []).map(
              (c: { name: string; args: Record<string, unknown> }) => ({
                name: c.name,
                args: normalizeCaseToolArgs(c.name, c.args ?? {}),
              }),
            );
            const mutating = normalizedCalls.filter(
              (c: { name: string }) => !CHAT_NON_MUTATING_TOOLS.has(c.name),
            );
            const assistantMsg: ChatMessage = {
              role: 'assistant',
              content: data.text || 'Server tidak mengirim teks jawaban.',
              functionCalls: normalizedCalls,
              ...(Array.isArray(data.serverToolCalls) && data.serverToolCalls.length > 0
                ? { serverToolCalls: data.serverToolCalls }
                : {}),
                ...(data.fillFormPreview
                ? {
                    fillForm: data.fillFormPreview,
                    fillFormApplied: false,
                    content: `${data.text || 'Server tidak mengirim teks jawaban.'}\n\n📄 Draf dokumen "${data.fillFormPreview.title ?? data.fillFormPreview.docType ?? ''}" siap — ${Object.keys(data.fillFormPreview.values ?? {}).length} field form bisa diisi. Tinjau di bawah, lalu konfirmasi untuk menerapkan.`,
                  }
                : {}),
              ...(Array.isArray(data.referenceChoices) && data.referenceChoices.length > 0
                ? {
                    referenceChoices: data.referenceChoices,
                    content: `${data.text || 'Server tidak mengirim teks jawaban.'}\n\n🧭 Pilihan parameter dari Appendix/Table tersedia di kartu di bawah — pilih rekomendasi AI atau alternatif, lalu konfirmasi. Tidak ada yang diterapkan sebelum Anda konfirmasi.`,
                  }
                : {}),
            };
            if (mutating.length > 0) {
              const targets = [...new Set(buildChatPreviewContracts(mutating).map((c) => c.target))];
              const targetText = targets.map((t) => TARGET_LABELS[t] ?? t).join(', ');
              assistantMsg.content +=
                targets.length > 0
                  ? `\n\n📋 Pratinjau ${mutating.length} operasi siap diterapkan (${targetText}). Tinjau di bawah, lalu konfirmasi untuk menerapkan — tidak ada data yang berubah sebelum Anda konfirmasi.`
                  : '\n\n📋 Pratinjau operasi siap diterapkan. Tinjau di bawah, lalu konfirmasi untuk menerapkan.';
            }
            // Kartu konfirmasi IAMSAR TAMPIL SEKETIKA analisa selesai — TANPA
            // menunggu klik "Konfirmasi & Terapkan" (permintaan operator):
            // usulan Search object/Datum time diekstrak murni dari args tool
            // (TIDAK ada store yang ditulis di sini). Nilai kartu baru masuk
            // worksheet setelah operator memilih di kartu; field worksheet
            // lain tetap lewat pratinjau + "Konfirmasi & Terapkan".
            if (profileId === 'iamsar' && mutating.some((c) => c.name === 'set_iamsar_fields')) {
              const storeVals = loadIamsarFormStore().values;
              const extracted = extractIamsarProposalsFromCalls(mutating, {
                sharedDateTime: storeVals[IAMSAR_DATUM_DATE_TIME_KEY],
                intervalHours: storeVals['intervalHours'],
              });
              const objectProposal = extracted.objectProposal
                ?? (iamsarIdentityCardShownRef.current
                  ? null
                  : { proposed: '', formId: extracted.firstFormId });
              if (objectProposal) {
                assistantMsg.iamsarObjectProposal = objectProposal;
                iamsarIdentityCardShownRef.current = true;
                assistantMsg.content += '\n\n🔎 Pilih Search object di kartu di bawah — usulan hasil analisis baru diterapkan ke worksheet setelah Anda konfirmasi.';
              }
              if (extracted.datumTimeProposal) {
                assistantMsg.iamsarDatumTimeProposal = extracted.datumTimeProposal;
                assistantMsg.content += '\n\n🕒 Pilih Datum time di kartu di bawah — kotak "Date/time" worksheet L-1/L-4/L-7 terisi (format Basarnas) setelah Anda konfirmasi.';
              }
            }
            setMessages([...newMessages, assistantMsg]);
            break;
          } catch (attemptErr) {
            const attemptMsg = attemptErr instanceof Error ? attemptErr.message : 'Unknown error';
            if (chatAttempt >= MAX_CHAT_ATTEMPTS || !TRANSIENT_ERROR_RE.test(attemptMsg)) {
              throw attemptErr;
            }
            // Jeda berhitung mundur; catatan tampil di indikator loading.
            for (let remainS = 20; remainS > 0; remainS -= 1) {
              setAutoRetryNote(`Asisten AI sedang sibuk — mencoba ulang otomatis dalam ${remainS} detik (percobaan ${chatAttempt + 1}/${MAX_CHAT_ATTEMPTS})…`);
              await new Promise((resolve) => setTimeout(resolve, 1000));
            }
            setAutoRetryNote(null);
          }
        }
      } catch (err) {
        const errMsg = err instanceof Error ? err.message : 'Unknown error';
        setMessages([
          ...newMessages,
          { role: 'assistant', content: `❌ Error: ${errMsg}` },
        ]);
      } finally {
        setIsLoading(false);
        setAutoRetryNote(null);
      }
    },
    [sessionId, activeWorkspace, attachedFiles, isLoading, messages, applyFunctionCalls, stateSnapshot, documentSnapshot, profileId]
  );

  // ═══ Fase 3: alur parse-case (Ekstrak → Konfirmasi → Terapkan → Hitung → Review) ═══

  /** Kirim soal (lampiran + teks) ke /api/ai/parse-case: SATU panggilan tanpa
   *  tools, hasil = kasus tervalidasi Zod + pratinjau per-field + apply plan.
   *  Tidak ada state worksheet yang berubah sampai pengguna konfirmasi. */
  const sendParseCase = useCallback(async () => {
    if (isLoading) return;
    // Profil IAMSAR: endpoint parse-case menulis ke worksheet/Bank Data AusSAR
    // — arahkan ke alur chat IAMSAR (analisis + set_iamsar_fields ke form
    // asli App. K/L/M). Kemampuan ekstraksi sama, target penerapan berbeda.
    if (profileId === 'iamsar') {
      await sendMessage('Ekstrak seluruh data kasus dari soal terlampir lalu isi form IAMSAR yang relevan (set_iamsar_fields, satu panggilan per form).');
      return;
    }
    const filesToSend = [...attachedFiles];
    const note = input.trim();
    if (filesToSend.length === 0 && !note) return;

    const userMsg: ChatMessage = {
      role: 'user',
      content: note || 'Ekstrak data kasus dari soal terlampir.',
      files: filesToSend.map((f) => ({ name: f.name, type: f.type, size: f.size })),
    };
    const newMessages = [...messages, userMsg];
    setMessages(newMessages);
    setInput('');
    setAttachedFiles([]);
    setIsLoading(true);

    try {
      const requestPayload: Record<string, unknown> = {
        text: note || 'Ekstrak seluruh data kasus dari soal terlampir.',
        files: filesToSend.map((f) => ({ name: f.name, type: f.type, base64: f.base64 })),
      };
      if (sessionId) requestPayload.sessionId = sessionId;
      if (activeWorkspace?.id) requestPayload.caseId = activeWorkspace.id;

      const res = await fetch('/api/ai/parse-case', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(requestPayload),
      });
      // Baca sebagai TEKS dulu, baru parse terkontrol — bila server/proxy
      // mengembalikan halaman HTML atau plain-text error ("An error occurred…"),
      // JSON.parse langsung melempar "Unexpected token 'A', … is not valid
      // JSON" yang menyesatkan. Non-JSON dikategorikan error transport dengan
      // potongan isi + status HTTP, bukan kesalahan ekstraksi.
      const resText = await res.text();
      let data: ParseCaseHttpResponse | null = null;
      if (resText) {
        try {
          data = JSON.parse(resText) as ParseCaseHttpResponse;
        } catch {
          const snippet = resText.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 160);
          throw new Error(
            `Server mengembalikan respons non-JSON (HTTP ${res.status} ${res.statusText || ''}) — kemungkinan gangguan transport, bukan gagal ekstraksi. Isi: ${snippet || '(kosong)'}`,
          );
        }
      }
      if (!res.ok || !data || !data.ok || !data.case) {
        const detail = Array.isArray(data?.detail) && data.detail.length > 0 ? ` (${data.detail.slice(0, 3).join('; ')})` : '';
        throw new Error(`${data?.error || `Ekstraksi gagal (HTTP ${res.status} ${res.statusText || ''}).`}${detail}`);
      }
      const assistantMsg: ChatMessage = {
        role: 'assistant',
        content: `📋 Ekstraksi soal kasus selesai (model ${data.model ?? '?'}${data.attempts ? `, ${data.attempts} percobaan` : ''}). Tinjau data per field di bawah: lengkapi atau setujui data yang HILANG, lalu terapkan ke worksheet — tidak ada data yang berubah sebelum Anda konfirmasi.${(data.referenceChoices?.length ?? 0) > 0 ? '\n\n🧭 Parameter yang butuh pilihan Appendix/Table ada di kartu di bawah — AI sudah menganalisis; bila yakin, rekomendasi diterapkan otomatis.' : ''}${(data.timeClarifications?.length ?? 0) > 0 ? '\n\n⏰ Tanggal/waktu soal punya beberapa kandidat (termasuk kemungkinan terbalik bulan/tanggal) — AI TIDAK memilih sendiri: pilih tanggal & waktu yang benar di kartu Klarifikasi Waktu di bawah sebelum menerapkan.' : ''}`,
        caseExtraction: {
          caseTitle: data.case.caseTitle,
          incidentType: data.case.incident.type,
          fieldRows: data.fieldRows ?? [],
          applyPlan: data.applyPlan ?? { steps: [], skipped: [] },
          completeness: data.completeness ?? { complete: true, missingCount: 0, assumedCount: 0 },
          assumptions: data.assumptions ?? [],
          model: data.model,
          attempts: data.attempts,
          warnings: data.warnings,
          rawCase: data.case,
        },
        ...(Array.isArray(data.referenceChoices) && data.referenceChoices.length > 0
          ? { referenceChoices: data.referenceChoices }
          : {}),
        ...(Array.isArray(data.timeClarifications) && data.timeClarifications.length > 0
          ? { timeClarifications: data.timeClarifications }
          : {}),
        extractionAppliedStepIds: [],
        extractionAppliedAll: false,
        extractionMode: 'full',
        extractionApprovedMissing: [],
        extractionFieldErrors: {},
      };
      setMessages([...newMessages, assistantMsg]);
      // SAR Workflow Memory: hasil ekstraksi dicatat sebagai konteks (angka belum diterapkan).
      onLogConversation?.('note', `Soal kasus diekstraksi via parse-case (${(data.fieldRows ?? []).length} field; ${(data.completeness?.missingCount ?? 0)} hilang) — menunggu konfirmasi pengguna.`);
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'Unknown error';
      setMessages([
        ...newMessages,
        { role: 'assistant', content: `❌ Ekstraksi gagal: ${errMsg}` },
      ]);
    } finally {
      setIsLoading(false);
    }
  }, [activeWorkspace, attachedFiles, input, isLoading, messages, sessionId, onLogConversation, profileId, sendMessage]);

  /** Isi nilai field HILANG: validasi + merge ke kasus → rencana penerapan
   *  dihitung ULANG oleh lib yang sama (deterministik) — tidak ada re-fetch. */
  const handleCaseFieldValue = useCallback((idx: number, field: string, rawValue: string) => {
    setMessages((prev) => prev.map((msg, i) => {
      if (i !== idx || !msg.caseExtraction) return msg;
      const workingCase = structuredClone(msg.caseExtraction.rawCase) as SarCaseSchema;
      const merged = mergeUserFieldValue(workingCase, field, rawValue);
      if (!merged.ok) {
        return { ...msg, extractionFieldErrors: { ...(msg.extractionFieldErrors ?? {}), [field]: merged.error ?? 'Nilai tidak valid.' } };
      }
      // Nilai diisi pengguna dicatat sebagai asumsi (keputusan no.6 — bukan dari soal).
      workingCase.meta = {
        ...workingCase.meta,
        assumptions: [...(workingCase.meta?.assumptions ?? []), merged.assumption!],
      };
      const rebuilt = buildCaseExtractionResult(workingCase, {});
      if (!rebuilt.ok) {
        return { ...msg, extractionFieldErrors: { ...(msg.extractionFieldErrors ?? {}), [field]: rebuilt.detail?.[0] ?? 'Kasus tidak valid setelah koreksi.' } };
      }
      onLogConversation?.('decision', `Field ${field} diisi pengguna pada panel ekstraksi: ${rawValue.trim()}`);
      return {
        ...msg,
        extractionFieldErrors: Object.fromEntries(Object.entries(msg.extractionFieldErrors ?? {}).filter(([key]) => key !== field)),
        caseExtraction: {
          ...msg.caseExtraction,
          caseTitle: rebuilt.case.caseTitle,
          fieldRows: rebuilt.fieldRows,
          applyPlan: rebuilt.applyPlan,
          completeness: rebuilt.completeness,
          assumptions: rebuilt.assumptions,
          rawCase: workingCase,
        },
      };
    }));
  }, [onLogConversation]);

  /** Field HILANG disetujui sebagai asumsi → blokir penerapan dilepas;
   *  nilai tetap kosong dan WAJIB dilengkapi manual di worksheet. */
  const handleApproveMissing = useCallback((idx: number, field: string) => {
    setMessages((prev) => prev.map((msg, i) => {
      if (i !== idx || !msg.caseExtraction) return msg;
      const approved = msg.extractionApprovedMissing ?? [];
      if (approved.includes(field)) return msg;
      return { ...msg, extractionApprovedMissing: [...approved, field] };
    }));
    onLogConversation?.('decision', `Field ${field} disetujui pengguna sebagai asumsi (lengkap manual di worksheet).`);
  }, [onLogConversation]);

  /** Terapkan langkah apply plan lewat handler apply halaman yang SAMA.
   *  Mode 'full': semua langkah tersisa dalam SATU batch (keputusan no.10).
   *  Mode 'step': satu klik = satu langkah = satu batch tersendiri. */
  const handleApplyCaseSteps = useCallback((idx: number, steps: CaseApplyStep[], asFull: boolean) => {
    if (!onApplyCaseSteps || steps.length === 0) return;
    onAiBatchStart?.();
    const result = onApplyCaseSteps(steps);
    onAiBatchEnd?.(
      [...new Set(steps.map((step) => step.worksheet))],
      result.applied.length > 0,
    );
    const failedIds = new Set(result.failed);
    const appliedIds = steps.filter((step) => !failedIds.has(step.id)).map((step) => step.id);
    setMessages((prev) => prev.map((msg, i) => {
      if (i !== idx || !msg.caseExtraction) return msg;
      const previous = msg.extractionAppliedStepIds ?? [];
      return {
        ...msg,
        extractionAppliedStepIds: [...previous, ...appliedIds],
        extractionAppliedAll: asFull ? true : msg.extractionAppliedAll,
        content: result.failed.length > 0
          ? `${msg.content}\n\n⚠️ ${appliedIds.length} langkah diterapkan; GAGAL: ${result.failed.join(', ')}.`
          : msg.content,
      };
    }));
    // SAR Workflow Memory: konfirmasi pengguna = keputusan tercatat di konteks.
    onLogConversation?.(
      'approved-action',
      `Pengguna mengonfirmasi penerapan hasil ekstraksi (${appliedIds.length} langkah: ${steps.map((s) => s.worksheet).join(', ')})`,
    );
  }, [onApplyCaseSteps, onAiBatchStart, onAiBatchEnd, onLogConversation]);

  /** Hitung & Review: jalankan validate_plan + run_pipeline (tool server) dan
   *  minta AI mereview — AI dilarang mengubah angka (teks prompt sudah mengunci). */
  const handleRunCaseReview = useCallback((idx: number) => {
    setMessages((prev) => prev.map((msg, i) => (i === idx ? { ...msg, extractionReviewRequested: true } : msg)));
    void sendMessage(CASE_REVIEW_PROMPT);
  }, [sendMessage]);

  /** Fase 4: terapkan pratinjau fill_form lewat set_fields (form bebas string
   *  briefing/renops) — SATU mekanisme update yang sama (keputusan no.5);
   *  satu klik = satu batch (keputusan no.10). Dokumen resmi tetap DRAFT
   *  sampai disetujui SMC/Developer/Admin (keputusan no.12). */
  const handleApplyFillForm = useCallback((idx: number) => {
    setMessages((prev) => prev.map((msg, i) => {
      if (i !== idx || !msg.fillForm || msg.fillFormApplied) return msg;
      const worksheet = msg.fillForm.worksheet as SetFieldsWorksheet;
      if (worksheet !== 'briefing' && worksheet !== 'renops') return msg;
      onAiBatchStart?.();
      const ok = onApplySetFields?.({ worksheet, values: { ...msg.fillForm.values } }) ?? false;
      onAiBatchEnd?.([worksheet], ok);
      if (!ok) return msg;
      onLogConversation?.('approved-action', `Pengguna mengonfirmasi penerapan draf ${msg.fillForm.docType ?? 'dokumen'} ke form ${worksheet} (${Object.keys(msg.fillForm.values).length} field)`);
      return {
        ...msg,
        fillFormApplied: true,
        content: `${msg.content}\n\n✅ ${Object.keys(msg.fillForm.values).length} field diterapkan ke form ${worksheet === 'briefing' ? 'Briefing/De-Briefing' : 'RENOPS'}. Dokumen resmi tetap DRAFT — generate di tab Dokumen lalu Setujui (SMC/Developer/Admin).`,
      };
    }));
  }, [onApplySetFields, onAiBatchStart, onAiBatchEnd, onLogConversation]);

  /** Fase E: konfirmasi pilihan Appendix/Table dari kartu interaktif — apply
   *  lewat set_fields resmi (handler halaman yang sama → change-log + undo
   *  otomatis); keputusan dicatat sebagai USER_CONFIRMED_REFERENCE di
   *  SAR Workflow Memory. Reference ID (bukan label) yang disimpan. */
  const handleConfirmReference = useCallback(
    (msgIndex: number, choice: ReferenceChoicePayload, result: ReferenceSelectionResult) => {
      const fieldName = result.fieldPath.split('.').pop() ?? result.fieldPath;
      const parsed = parseSetFieldsArgs({
        worksheet: choice.worksheet,
        fields: [{ name: fieldName, value_string: result.referenceId }],
      });
      if (!parsed.ok) {
        setMessages((prev) => prev.map((message, index) => index === msgIndex && message.role === 'assistant'
          ? { ...message, content: `${message.content}\n\n❌ Gagal menerapkan pilihan referensi: ${parsed.errors.join('; ')}` }
          : message));
        return;
      }
      // SATU klik konfirmasi / satu auto-apply = SATU batch (change-log + Undo konsisten).
      onAiBatchStart?.();
      const ok = onApplySetFields?.(parsed.applied) ?? false;
      onAiBatchEnd?.([choice.worksheet], ok);
      if (!ok) return;
      setMessages((prev) => prev.map((message, index) => index === msgIndex && message.role === 'assistant'
        ? {
            ...message,
            referenceConfirmed: [
              ...(message.referenceConfirmed ?? []),
              { fieldPath: result.fieldPath, referenceId: result.referenceId, label: result.label, selectedBy: result.selectedBy, sourceTable: result.sourceTable },
            ],
            content: `${message.content}\n\n${result.autoApplied ? '⚡' : '✅'} ${result.label} (${result.referenceId}) ${result.autoApplied ? 'diterapkan OTOMATIS (AI yakin dari analisis soal)' : 'dikonfirmasi dan diterapkan'} ke ${choice.consumerWorksheetLabel} — status USER_CONFIRMED_REFERENCE (sumber: Appendix/Table ${result.sourceTable}; ${result.selectedBy === 'ai' ? 'rekomendasi AI' : 'pilihan manual planner'}). Bisa diganti lewat "Pilih kategori lainnya" atau Undo.`,
          }
        : message));
      onLogConversation?.('approved-action', result.autoApplied
        ? `AI MENERAPKAN OTOMATIS rekomendasi Appendix/Table ${result.sourceTable}: ${result.label} (referenceId ${result.referenceId}) untuk ${result.fieldPath} — status USER_CONFIRMED_REFERENCE (AI yakin, skor cukup; planner dapat mengganti/Undo), via set_fields worksheet ${choice.worksheet}.`
        : `Pengguna MENGONFIRMASI pilihan Appendix/Table ${result.sourceTable}: ${result.label} (referenceId ${result.referenceId}) untuk ${result.fieldPath} — status USER_CONFIRMED_REFERENCE (${result.selectedBy === 'ai' ? 'menerima rekomendasi AI' : 'pilihan manual'}), diterapkan via set_fields worksheet ${choice.worksheet}.`);
    },
    [onApplySetFields, onAiBatchStart, onAiBatchEnd, onLogConversation],
  );

  /** Jawaban klarifikasi waktu (datum time / waktu insiden A.1): catat keputusan, kirim ke chat agar AI meneruskan set_asw_case / set_aero_drift_case dengan nilai terkonfirmasi. */
  const handleClarifyAnswer = useCallback(
    (key: string, value: string, label?: string, kind: 'datum' | 'incident' = 'datum') => {
      setClarifyAnswers((prev) => ({ ...prev, [key]: value }));
      // Profil IAMSAR: pilihan pengguna LANGSUNG menulis store form asli.
      // Waktu kejadian → A.1 ADW saja (permintaan operator: A.2/B.1 Datum
      // K-13 diisi OTOMATIS dari Distress Time worksheet ASW/ADW B.13);
      // Datum time → asw.datumTime (ujung jendela ASW; B.1 Datum otomatis
      // dari distress — konversi Basarnas MMDD.HHMM via modul Hitung Dasar
      // yang sama; worksheet terisi tanpa menunggu model).
      // FRASA DDG (permintaan operator "isikan waktu saja"): "TW 1115 0700 Z"
      // → jam DATUM = HHMM terakhir frasa ("0700 Z") — "TW 1115" Time Word,
      // bukan tanggal.
      const phraseClock = isBasarnasTimePhrase(value) ? basarnasClockZ(value) : null;
      const norm = phraseClock ?? toBasarnasTimeFormat(value);
      if (profileId === 'iamsar') {
        if (norm && onApplyIamsarFields) {
          const time = phraseClock ? phraseClock.slice(0, 4) : norm.slice(-4);
          const date = phraseClock ? '' : norm.slice(0, 4);
          if (kind === 'incident') {
            onApplyIamsarFields({
              formId: 'iamsar-adw',
              values: date ? { 'adw.A.1-time': time, 'adw.A.1-date': date } : { 'adw.A.1-time': time },
            });
          } else {
            onApplyIamsarFields({
              formId: 'iamsar-asw',
              values: { 'asw.datumTime': phraseClock ?? `${norm} Z` },
            });
          }
        }
      }
      // SAR Workflow Memory: keputusan pengguna atas waktu tercatat di konteks.
      onLogConversation?.(
        'decision',
        kind === 'incident'
          ? `Waktu kejadian (A.1) dikonfirmasi pengguna: ${value}${label ? ` (${label})` : ''}`
          : `Datum time dikonfirmasi pengguna: ${value}${label ? ` (${label})` : ''}`,
      );
      // PERMINTAAN OPERATOR (profil IAMSAR): nilai SUDAH masuk worksheet —
      // JANGAN minta asisten menganalisa ulang (analisa kedua menimpa isian
      // dan mengunci kartu konfirmasi selama berjalan). Profil AusSAR tetap
      // meneruskan ke model karena nilai di sana diterapkan lewat tool call.
      if (profileId !== 'iamsar') {
        void sendMessage(
          kind === 'incident'
            ? `Waktu kejadian (A.1) yang benar: ${value}${label ? ` — ${label}` : ''}. Gunakan nilai ini sebagai tanggal & waktu kejadian point A.1 worksheet ADW saja (profil IAMSAR: nilai ini SUDAH ditulis aplikasi ke store — jangan menimpanya; A.2/B.1 Datum K-13 diisi OTOMATIS dari Distress Time worksheet ASW/ADW B.13, jangan tulis manual), lalu lanjutkan pengisian worksheet lain.`
            : `Datum time yang benar: ${value}${label ? ` — ${label}` : ''}. Gunakan nilai ini sebagai datum time worksheet ASW (profil IAMSAR: nilai ini SUDAH ditulis aplikasi ke store 'asw.datumTime' — jangan menimpanya; B.1 Datum K-13 diisi OTOMATIS dari Distress Time ASW, distress time dan data angin tetap dari soal), lalu lanjutkan pengisian worksheet.`,
        );
      }
    },
    [sendMessage, onLogConversation, profileId, onApplyIamsarFields],
  );

  /** Kartu pilihan tanggal/waktu pada pratinjau ekstraksi (parse-case): pilihan
   *  pengguna LANGSUNG diubah ke field kasus (incident.lastContactTime /
   *  search.datumTime) dan apply plan dihitung ulang — tanpa panggilan chat.
   *  Kandidat datum time tanpa tanggal digabung dengan tanggal pilihan kartu
   *  Waktu Kejadian (fallback: bacaan DD/MM server) — KECUALI kandidat esok/
   *  besok (dayOffset=1): digabung tanggal soal +1 HARI (resolveDatumTimeValue).
   *  Kartu terpilih ditutup. */
  const handleExtractionTimeChoice = useCallback(
    (msgIdx: number, card: ExtractionTimeClarificationCard, candidate: DatumTimeCandidate) => {
      const chosenValue = (candidate.value ?? '').trim();
      if (!chosenValue) return;
      setMessages((prev) => prev.map((msg, i) => {
        if (i !== msgIdx || !msg.caseExtraction) return msg;
        const workingCase = structuredClone(msg.caseExtraction.rawCase) as SarCaseSchema;
        // Tanggal dasar penggabungan (datum tanpa tanggal): pilihan kartu
        // Waktu Kejadian > fallback bacaan DD/MM dari server.
        const incidentDateChoice = msg.extractionIncidentDateChoice;
        const baseDate = card.kind === 'datum' ? (incidentDateChoice || card.baseDateLabel) : undefined;
        const value = card.kind === 'datum'
          ? resolveDatumTimeValue({ value: chosenValue, source: candidate.source, label: candidate.label, dayOffset: candidate.dayOffset }, baseDate)
          : chosenValue;
        const field = card.kind === 'incident' ? 'incident.lastContactTime' : 'search.datumTime';
        const merged = mergeUserFieldValue(workingCase, field, value);
        if (!merged.ok) {
          return { ...msg, extractionFieldErrors: { ...(msg.extractionFieldErrors ?? {}), [field]: merged.error ?? 'Nilai tidak valid.' } };
        }
        // Pilihan pengguna di kartu = konfirmasi (keputusan no.6 — bukan teks soal).
        workingCase.meta = {
          ...workingCase.meta,
          assumptions: [...(workingCase.meta?.assumptions ?? []), merged.assumption!],
        };
        const rebuilt = buildCaseExtractionResult(workingCase, {});
        if (!rebuilt.ok) {
          return { ...msg, extractionFieldErrors: { ...(msg.extractionFieldErrors ?? {}), [field]: rebuilt.detail?.[0] ?? 'Kasus tidak valid setelah koreksi.' } };
        }
        onLogConversation?.(
          'decision',
          card.kind === 'incident'
            ? `Waktu kejadian (A.1) dikonfirmasi pengguna di kartu ekstraksi: ${value}${candidate.label ? ` — ${candidate.label}` : ''}`
            : `Datum time dikonfirmasi pengguna di kartu ekstraksi: ${value}${candidate.label ? ` — ${candidate.label}` : ''}`,
        );
        // Buang catatan "pilih di kartu" untuk field yang sudah dijawab.
        const keptWarnings = (msg.caseExtraction.warnings ?? []).filter((w) => !w.includes(`"${field}"`));
        return {
          ...msg,
          extractionFieldErrors: Object.fromEntries(Object.entries(msg.extractionFieldErrors ?? {}).filter(([key]) => key !== field)),
          caseExtraction: {
            ...msg.caseExtraction,
            caseTitle: rebuilt.case.caseTitle,
            fieldRows: rebuilt.fieldRows,
            applyPlan: rebuilt.applyPlan,
            completeness: rebuilt.completeness,
            assumptions: rebuilt.assumptions,
            warnings: keptWarnings.length > 0 ? keptWarnings : undefined,
            rawCase: workingCase,
          },
          // Pilihan tanggal A.1 diingat untuk penggabungan kandidat datum.
          ...(card.kind === 'incident' && candidate.dateLabel
            ? { extractionIncidentDateChoice: candidate.dateLabel }
            : {}),
          timeClarifications: (msg.timeClarifications ?? []).filter((c) => c.kind !== card.kind),
        };
      }));
    },
    [onLogConversation],
  );

  const handleApply = useCallback(
    (msg: ChatMessage, idx: number) => {
      if (!msg.functionCalls) return;
      // Fase 2 (keputusan no.10): satu klik Konfirmasi & Terapkan = SATU batch
      // — capture state sebelum → apply → diff field → change-log + Undo.
      onAiBatchStart?.();
      const result = applyFunctionCalls(msg.functionCalls);
      onAiBatchEnd?.(result.appliedWorksheetNames ?? [], result.applied);
      const incomplete = result.incompleteWorksheetNames ?? [];
      const partialNote = incomplete.length > 0
        ? `\n\n✍️ Diterapkan dengan data parsial — lengkapi pilihan planner berikut langsung di worksheet: ${incomplete.join('; ')}.`
        : '';
      // Kartu konfirmasi Search object (profil IAMSAR — pola kartu AusSAR).
      // SEJAK respons analisis tiba kartu sudah ditempel di pesan (ekstraksi
      // args saat pesan masuk — tanpa menunggu Terapkan). Di sini kartu yang
      // SUDAH terbuka dipertahankan apa adanya; kartu baru hanya ditempel
      // bila pesan belum punya kartu (riwayat lama) — dari usulan apply atau
      // fallback kartu pilihan manual. Kartu yang sudah dijawab (konfirmasi/
      // skip) tidak ditempel ulang. Objek diterapkan ke store HANYA setelah
      // operator memilih di kartu.
      const objectAnswered = !!(msg.iamsarObjectConfirmed || msg.iamsarObjectSkipped);
      let objectProposal = objectAnswered
        ? null
        : msg.iamsarObjectProposal ?? result.iamsarObjectProposal ?? null;
      if (profileId === 'iamsar' && !objectProposal && !msg.iamsarObjectProposal && !iamsarIdentityCardShownRef.current) {
        const appliedNames = result.appliedWorksheetNames ?? [];
        if (appliedNames.some((name) => name.startsWith('iamsar-'))) {
          objectProposal = {
            proposed: '',
            formId: appliedNames.find((name) => name.startsWith('iamsar-')) ?? 'iamsar-k13-datum',
          };
        }
      }
      if (objectProposal) {
        iamsarIdentityCardShownRef.current = true;
      }
      // Catatan kartu hanya untuk kartu yang BARU ditempel di pesan ini —
      // kartu yang sudah ada sejak respons tiba sudah punya catatannya.
      const objectNote = objectProposal && !msg.iamsarObjectProposal
        ? '\n\n🔎 Pilih Search object di kartu di bawah — usulan hasil analisis baru diterapkan ke worksheet setelah Anda konfirmasi.'
        : '';
      // Kartu pilihan Datum time (profil IAMSAR): kotak "Date/time" worksheet
      // lampiran L — kartu yang sudah ada sejak respons tiba dipertahankan;
      // pesan riwayat lama tanpa kartu tetap dapat kartu dari hasil apply
      // (usulan asw.datumTime + kandidat hitung distress + interval; format
      // Basarnas). Diterapkan ke kunci bersama id.dateTime hanya SETELAH
      // operator memilih di kartu.
      const datumAnswered = !!(msg.iamsarDatumTimeConfirmed || msg.iamsarDatumTimeSkipped);
      let datumTimeProposal: { proposed: string; distressPlus: string | null; formId: string } | null = null;
      if (profileId === 'iamsar' && !datumAnswered) {
        if (msg.iamsarDatumTimeProposal) {
          datumTimeProposal = msg.iamsarDatumTimeProposal;
        } else if ((result.appliedWorksheetNames ?? []).some((name) => name.startsWith('iamsar-'))) {
          const storeVals = loadIamsarFormStore().values;
          const proposedDt = (storeVals['asw.datumTime'] ?? '').trim();
          const currentDt = (storeVals[IAMSAR_DATUM_DATE_TIME_KEY] ?? '').trim();
          if (proposedDt && !currentDt) {
            const distress = (storeVals['asw.distressTime'] ?? '').trim();
            const intervalH = parseFloat((storeVals['intervalHours'] ?? '').trim());
            const distressNorm = distress ? toBasarnasDtgZ(distress) ?? distress : '';
            const distressPlus = distressNorm && Number.isFinite(intervalH) && intervalH > 0
              ? addBasarnasDtgHours(distressNorm, intervalH)
              : null;
            datumTimeProposal = {
              proposed: proposedDt,
              distressPlus: distressPlus ?? null,
              formId: (result.appliedWorksheetNames ?? []).find((name) => name.startsWith('iamsar-')) ?? 'iamsar-zta',
            };
          }
        }
      }
      const datumTimeNote = datumTimeProposal && !msg.iamsarDatumTimeProposal
        ? '\n\n🕒 Pilih Datum time di kartu di bawah — kotak "Date/time" worksheet L-1/L-4/L-7 terisi (format Basarnas) setelah Anda konfirmasi.'
        : '';
      if (result.applied && result.failedWorksheets.length === 0) {
        setMessages((prev) => prev.map((m, i) => (i === idx ? { ...m, applied: true, ...(objectProposal ? { iamsarObjectProposal: objectProposal } : {}), ...(datumTimeProposal ? { iamsarDatumTimeProposal: datumTimeProposal } : {}), content: (partialNote ? m.content + partialNote : m.content) + objectNote + datumTimeNote } : m)));
        // SAR Workflow Memory: konfirmasi pengguna = keputusan tercatat di konteks.
        onLogConversation?.(
          'approved-action',
          `Pengguna mengonfirmasi penerapan: ${msg.functionCalls.map((c) => c.name).join(', ')}`,
        );
        return;
      }
      // Penerapan PARSIAL tidak boleh diam: worksheet yang gagal validasi wajib
      // dilaporkan secara eksplisit, dan tombol penerapan tetap tersedia agar
      // pengguna bisa mengulang setelah data dilengkapi. Catatan ⚠ tidak
      // ditumpuk, tetapi kartu Search object/Datum time TETAP ditempel —
      // usulan tidak boleh hilang hanya karena catatan sudah ada.
      let note: string;
      if (result.applied) {
        note = `\n\n⚠️ Sebagian diterapkan (${result.appliedWorksheetNames.join(', ')}).${partialNote} GAGAL diterapkan: ${result.failedWorksheets.join(', ')} — ada nilai wajib inti yang kurang atau tidak valid. Lengkapi datanya, lalu minta asisten mengekstrak ulang atau konfirmasi lagi.`;
      } else if (result.invalidIntercept) {
        note = '\n\n⚠️ Data Intercept belum lengkap: posisi target dan SRU/pangkalan, kecepatan keduanya, serta haluan target wajib diisi sebelum data bisa diterapkan.';
      } else {
        note = `\n\n⚠️ Data ${result.failedWorksheets.length ? result.failedWorksheets.join(', ') : 'worksheet'} belum dapat diterapkan karena ada nilai wajib yang kurang atau tidak valid. Lengkapi datanya, lalu minta asisten mengekstrak ulang.`;
      }
      setMessages((prev) => prev.map((m, i) => {
        if (i !== idx) return m;
        const noteText = m.content.includes('⚠️') ? '' : note;
        return {
          ...m,
          ...(objectProposal ? { iamsarObjectProposal: objectProposal } : {}),
          ...(datumTimeProposal ? { iamsarDatumTimeProposal: datumTimeProposal } : {}),
          content: m.content + noteText + objectNote + datumTimeNote,
        };
      }));
    },
    [applyFunctionCalls, onLogConversation, onAiBatchStart, onAiBatchEnd, profileId]
  );

  /** Konfirmasi Search object dari kartu kolom chat (profil IAMSAR): nilai
   *  terpilih ditulis ke kunci bersama id.searchObject lewat handler halaman
   *  yang SAMA (bridge → store → semua worksheet terlampir ber-header terisi).
   *  Satu klik = SATU batch (change-log + Undo konsisten dengan apply lain). */
  const handleConfirmIamsarObject = useCallback(
    (msgIndex: number, formId: string, value: string) => {
      const chosen = value.trim();
      if (!chosen) return;
      onAiBatchStart?.();
      const ok = onApplyIamsarFields?.({ formId, values: { [IAMSAR_SEARCH_OBJECT_KEY]: chosen } }) ?? false;
      onAiBatchEnd?.(['iamsar-search-object'], ok);
      setMessages((prev) => prev.map((message, index) => index === msgIndex && message.role === 'assistant'
        ? {
            ...message,
            ...(ok ? { iamsarObjectConfirmed: chosen } : {}),
            content: ok
              ? `${message.content}\n\n✅ Search object dikonfirmasi: "${chosen}" — kotak "Search object" seluruh worksheet terlampir ber-header terisi (tetap editable).`
              : `${message.content}\n\n❌ Gagal menerapkan Search object — coba lagi atau isi manual di worksheet.`,
          }
        : message));
      if (ok) {
        onLogConversation?.('approved-action', `Pengguna MENGONFIRMASI Search object dari kartu chat: "${chosen}" — diterapkan ke kunci bersama id.searchObject (header worksheet terlampir IAMSAR) via ${formId}.`);
      }
    },
    [onApplyIamsarFields, onAiBatchStart, onAiBatchEnd, onLogConversation],
  );

  /** Kartu Search object dilewati operator — objek diisi manual di worksheet. */
  const handleSkipIamsarObject = useCallback(
    (msgIndex: number) => {
      setMessages((prev) => prev.map((message, index) => index === msgIndex && message.role === 'assistant'
        ? { ...message, iamsarObjectSkipped: true, content: `${message.content}\n\n⏭ Kartu Search object dilewati — isi manual di worksheet.` }
        : message));
      onLogConversation?.('decision', 'Pengguna melewat kartu konfirmasi Search object (akan diisi manual di worksheet).');
    },
    [onLogConversation],
  );

  /** Konfirmasi Datum time dari kartu kolom chat (profil IAMSAR): nilai
   *  terpilih dinormalkan ke DTG Basarnas "MMDD.HHMM Z" lalu ditulis ke kunci
   *  bersama id.dateTime lewat handler halaman yang SAMA (bridge → store →
   *  kotak Date/time L-1/L-4/L-7 terisi serentak). Satu klik = SATU batch.
   *  FRASA DDG (permintaan operator "isikan waktu saja"): "TW 1115 0700 Z"
   *  → "0700 Z" (jam terakhir frasa) — tanggal diambil derivasi worksheet
   *  hulu, bukan dibaca dari "TW 1115" sebagai MMDD. */
  const handleConfirmIamsarDatumTime = useCallback(
    (msgIndex: number, value: string) => {
      const chosenRaw = value.trim();
      if (!chosenRaw) return;
      const chosen = isBasarnasTimePhrase(chosenRaw)
        ? (basarnasClockZ(chosenRaw) ?? toBasarnasDtgZ(chosenRaw) ?? chosenRaw)
        : (toBasarnasDtgZ(chosenRaw) ?? chosenRaw);
      onAiBatchStart?.();
      const ok = onApplyIamsarFields?.({ formId: 'iamsar-zta', values: { [IAMSAR_DATUM_DATE_TIME_KEY]: chosen } }) ?? false;
      onAiBatchEnd?.(['iamsar-date-time'], ok);
      setMessages((prev) => prev.map((message, index) => index === msgIndex && message.role === 'assistant'
        ? {
            ...message,
            ...(ok ? { iamsarDatumTimeConfirmed: chosen } : {}),
            content: ok
              ? `${message.content}\n\n✅ Datum time dikonfirmasi: "${chosen}" — kotak "Date/time" worksheet L-1/L-4/L-7 terisi format Basarnas (tetap editable).`
              : `${message.content}\n\n❌ Gagal menerapkan Datum time — coba lagi atau isi manual di worksheet.`,
          }
        : message));
      if (ok) {
        onLogConversation?.('approved-action', `Pengguna MENGONFIRMASI Datum time dari kartu chat: "${chosen}" — diterapkan ke kunci bersama id.dateTime (kotak Date/time L-1/L-4/L-7 format Basarnas).`);
      }
    },
    [onApplyIamsarFields, onAiBatchStart, onAiBatchEnd, onLogConversation],
  );

  /** Kartu Datum time dilewati operator — Date/time diisi manual di worksheet. */
  const handleSkipIamsarDatumTime = useCallback(
    (msgIndex: number) => {
      setMessages((prev) => prev.map((message, index) => index === msgIndex && message.role === 'assistant'
        ? { ...message, iamsarDatumTimeSkipped: true, content: `${message.content}\n\n⏭ Kartu Datum time dilewati — isi manual di worksheet.` }
        : message));
      onLogConversation?.('decision', 'Pengguna melewat kartu pilihan Datum time (akan diisi manual di worksheet).');
    },
    [onLogConversation],
  );

  /** PHASE 5: batalkan pratinjau — tandai pesan dismissed tanpa menerapkan apa pun. */
  const handleDismiss = useCallback((idx: number) => {
    setMessages((prev) =>
      prev.map((m, i) =>
        i === idx
          ? {
              ...m,
              dismissed: true,
              content: m.content.includes('✕ Pratinjau dibatalkan')
                ? m.content
                : `${m.content}\n\n✕ Pratinjau dibatalkan — tidak ada data yang diterapkan ke aplikasi.`,
            }
          : m
      )
    );
    // SAR Workflow Memory: koreksi pengguna tercatat di konteks workspace.
    onLogConversation?.('correction', 'Pengguna membatalkan pratinjau penerapan data AI.');
  }, [onLogConversation]);

  const clearHistory = useCallback(() => {
    setMessages([]);
    // Sesi baru: riwayat interaksi server-side (previous_interaction_id) tidak
    // boleh terbawa ke percakapan yang dihapus (mencegah konteks basi).
    // Per profil: hanya sesi & riwayat profil aktif yang dihapus.
    if (typeof window !== 'undefined') {
      localStorage.removeItem(chatHistoryKeyFor(profileId, chatAcct));
      savedHistoryRef.current[profileId] = [];
      setHasSavedHistory(
        savedHistoryRef.current.aussar.length > 0 || savedHistoryRef.current.iamsar.length > 0,
      );
      const fresh = (typeof crypto !== 'undefined' && 'randomUUID' in crypto)
        ? crypto.randomUUID()
        : `ses-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
      localStorage.setItem(sessionKeyFor(profileId, chatAcct), fresh);
      setSessionId(fresh);
    }
  }, [profileId, chatAcct]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage(input);
    }
  };

  const getFunctionCallSummary = (fc: { name: string; args: Record<string, unknown> }) => {
    switch (fc.name) {
      case 'clarify_datum_time': {
        const a = fc.args as { question?: string; candidates?: DatumTimeCandidate[] };
        const list = (a.candidates ?? [])
          .map((c) => `• ${c.label || c.value}${c.source ? ` — “${c.source}”` : ''}`)
          .join('\n');
        return `❓ Klarifikasi Datum Time\n${a.question || ''}${list ? `\nKandidat:\n${list}` : '\n(menunggu input manual)'}`;
      }
      case 'clarify_incident_time': {
        const a = fc.args as { question?: string; candidates?: DatumTimeCandidate[] };
        const list = (a.candidates ?? [])
          .map((c) => `• ${c.label || c.value}${c.source ? ` — “${c.source}”` : ''}`)
          .join('\n');
        return `❓ Klarifikasi Waktu Kejadian (ADW A.1)\n${a.question || ''}${list ? `\nKandidat:\n${list}` : '\n(menunggu input manual)'}`;
      }
      case 'set_asw_case': {
        const a = fc.args as {
          distressTime?: string;
          datumTime?: string;
          intervalMode?: string;
          windData?: { obsTime?: string; windDirFrom?: number; windSpeed?: number }[];
          caseTitle?: string;
        };
        // Pratinjau memuat tiap baris angin beserta obsTime-nya supaya pengguna
        // bisa memastikan angin jam 00.00 tidak tertukar dengan baris 06.00.
        const windRows = a.windData ?? [];
        const windSummary = windRows.length
          ? windRows.map((w) => `  • ${w.obsTime ? `${w.obsTime}: ` : ''}${w.windDirFrom ?? '?'}° / ${w.windSpeed ?? '?'} kts`).join('\n')
          : '  (tidak ada)';
        return `📋 ASW: ${a.caseTitle || 'Kasus Baru'}\nDistress: ${a.distressTime} → Datum: ${a.datumTime}\nInterval: ${a.intervalMode}, ${windRows.length} observasi\n${windSummary}`;
      }
      case 'set_awa_case': {
        const a = fc.args as {
          distressAltFt?: number;
          windData?: unknown[];
          caseTitle?: string;
        };
        return `✈️ AWA: ${a.caseTitle || 'Kasus Penerbangan'}\nAltitude: ${a.distressAltFt} ft, ${a.windData?.length || 0} lapisan angin`;
      }
      case 'set_iamsar_fields': {
        const a = fc.args as { formId?: string; values?: Record<string, string> };
        const formId = a.formId || 'form';
        const vals = a.values || {};
        if (formId === 'iamsar-awa') {
          const rows: string[] = [];
          for (let r = 1; r <= 8; r++) {
            const alt = vals[`awa.A.1-r${r}-alt`];
            const dir = vals[`awa.A.1-r${r}-dir`];
            const spd = vals[`awa.A.1-r${r}-spd`];
            if (alt || dir || spd) {
              rows.push(`  • ${alt ?? '?'}: ${dir ?? '?'}° / ${spd ?? '?'} kts`);
            }
          }
          return `✈️ AWA (K-10): Average Wind Aloft\n${rows.length} level observasi angin:\n${rows.join('\n')}\n(Interval midpoint dan kontribusi dihitung otomatis oleh engine)`;
        }
        if (formId === 'iamsar-adw') {
          return `🪂 ADW (K-6/K-7): Aeronautical Drift Worksheet\n${Object.keys(vals).length} field diisi`;
        }
        if (formId === 'iamsar-asw') {
          const rows: string[] = [];
          for (let r = 1; r <= 8; r++) {
            const time = vals[`asw.A.1-r${r}-time`];
            const dir = vals[`asw.A.1-r${r}-dir`];
            const spd = vals[`asw.A.1-r${r}-spd`];
            if (time || dir || spd) {
              rows.push(`  • ${time ?? '?'}: ${dir ?? '?'}° / ${spd ?? '?'} kts`);
            }
          }
          return `📋 ASW (K-19): Average Surface Wind\n${rows.length} observasi angin permukaan`;
        }
        return `📋 Form IAMSAR (${formId}): ${Object.keys(vals).length} field diisi`;
      }
      case 'set_aero_drift_case': {
        const a = fc.args as AeroDriftInitialState;
        const segments = [
          a.useAircraftGlide ? `Pesawat (Altmax ${a.aircraftAltMaxFt ?? '?'} ft → Altmin ${a.aircraftAltMinFt ?? '?'} ft, L/D ${a.aircraftGlideRatio ?? '?'} , TAS ${a.aircraftTASgKts ?? '?'} kt, haluan ${a.aircraftDescentHeadingDeg ?? '?'}°T)` : null,
          a.useParachute ? `Parasut ${(a.parachuteType ?? 'round-zero-glide') === 'steerable' ? 'steerable' : 'round'} (Altmax ${a.parachuteAltMaxFt ?? '?'} ft, ROD ${a.parachuteRateOfDescentFtMin ?? '?'} ft/min)` : null,
        ].filter(Boolean).join(' + ') || 'tanpa segmen';
        return `🪂 ADW: ${a.incidentPos ? `${formatDMS(a.incidentPos.lat ?? 0, false)}, ${formatDMS(a.incidentPos.lng ?? 0, true)}` : 'posisi insiden?'}\nSegmen: ${segments}\nAngin atas otomatis dari AWA, hasil digambar di UPS`;
      }
      case 'set_lkp': {
        const a = fc.args as { lat?: number; lng?: number };
        return `📍 LKP: ${formatDMS(a.lat ?? 0, false)}, ${formatDMS(a.lng ?? 0, true)}`;
      }
      case 'set_datum_case': {
        const a = fc.args as { lkpSource?: string; lkp?: { lat?: number; lng?: number }; driftInterval?: number; seaCurrentDir?: number; seaCurrentSpeed?: number; leewayObjectId?: string; xNavAid?: string; yNavAid?: string };
        const lkpText = a.lkpSource === 'adw-landing'
          ? 'LKP otomatis dari posisi ditching hasil ADW'
          : a.lkp ? `${formatDMS(a.lkp.lat ?? 0, false)}, ${formatDMS(a.lkp.lng ?? 0, true)}` : 'LKP?';
        const navText = [a.xNavAid ? `x ${a.xNavAid}` : null, a.yNavAid ? `y ${a.yNavAid} (Table J-1)` : null].filter(Boolean).join(' · ');
        return `🧭 Datum / WS 1: ${lkpText}\ndrift ${a.driftInterval ?? 0} jam · arus ${a.seaCurrentDir ?? 0}°T / ${a.seaCurrentSpeed ?? 0} kt${a.leewayObjectId ? ` · objek ${a.leewayObjectId}` : ''}${navText ? ` · ${navText}` : ''}`;
      }
      case 'set_ws2_case': {
        const a = fc.args as Worksheet2InitialState;
        const wind = a.caseWindSpeed !== undefined ? ` · wind kasus ${a.caseWindDirFrom !== undefined ? `${a.caseWindDirFrom}° / ` : ''}${a.caseWindSpeed} kt` : '';
        return `✈️ WS 2: ${a.searchPlatform ?? 'platform?'} · ${a.searchObject ?? 'objek?'} · visibilitas kolom ${a.visibilityIndex ?? '?'} · ${a.selectedHeight ?? '?'} ft${wind}`;
      }
      case 'set_ws3_case': {
        const a = fc.args as Worksheet3InitialState;
        return `🌲 WS 3 (Land): ${a.searchObject ?? 'objek?'} · ${a.searchPlatform ?? 'platform?'} · visibilitas ${a.visibilityKm ?? '?'} km · search no. ${a.searchNumber ?? '?'} · V ${a.searchSpeedKts ?? a.searchTas ?? '?'} kt · area ${a.searchAreaNm2 ?? 'dari WS 1'} NM²`;
      }
      case 'set_ws4_case': {
        const a = fc.args as Worksheet4InitialState;
        return `📐 WS 4 (mandiri): Tr A ${a.trStartMode === 'elapsed-time' ? `${a.targetTasKts} kt × ${a.elapsedMinutesSinceLastFix} menit` : `${a.initialTrNm ?? a.trList?.[0] ?? '?'} NM`} · route legs ${(a.routeLegDistancesNm ?? []).join('/')} NM · nav target ${a.targetNavigationType ?? '?'} · y ${a.yNavError ?? '?'} NM · Fs ${a.safetyFactor ?? '?'}`;
      }
      case 'set_ws8_case': {
        const a = fc.args as Worksheet8InitialState;
        const wind = a.caseWindSpeed !== undefined ? ` · wind kasus ${a.caseWindDirFrom !== undefined ? `${a.caseWindDirFrom}° / ` : ''}${a.caseWindSpeed} kt` : '';
        return `🚢 WS 8: ${a.searchObject ?? 'objek?'} · mata ${a.eyeHeight ?? '?'} ft · visibilitas ${a.visibilityKm ?? '?'} km${wind}`;
      }
      case 'set_intercept_case': {
        const a = fc.args as unknown as InterceptInput;
        return `🎯 Intercept: ${a.target?.name || 'Target'} → ${a.sru?.name || 'SRU'}\nMetode: ${a.type}\nTarget: ${formatDMS(a.target?.pos?.lat ?? 0, false)}, ${formatDMS(a.target?.pos?.lng ?? 0, true)} · ${a.target?.speedKts ?? 0} kt · haluan ${a.target?.courseDeg ?? 0}°T\nSRU: ${formatDMS(a.sru?.pos?.lat ?? 0, false)}, ${formatDMS(a.sru?.pos?.lng ?? 0, true)} · ${a.sru?.speedKts ?? 0} kt`;
      }
      default:
        return `🔧 ${fc.name}`;
    }
  };

  return (
    <>
      {/* Floating Chat Button */}
      {!isOpen && (
        <button
          type="button"
          onClick={() => setIsOpen(true)}
          className="fixed bottom-6 right-6 z-50 w-14 h-14 rounded-full bg-sar-primary hover:bg-sar-primary-hover text-white shadow-lg flex items-center justify-center transition-all hover:scale-110 print:hidden"
          title="SAR AI Assistant"
        >
          <MessageCircle className="h-6 w-6" />
        </button>
      )}

      {/* Chat Panel */}
      {isOpen && (
        <div
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          className={`fixed bottom-4 right-4 z-50 w-[440px] max-w-[calc(100vw-2rem)] h-[620px] max-h-[calc(100vh-2rem)] bg-white rounded-xl shadow-2xl border border-sar-outline-variant flex flex-col overflow-hidden print:hidden ${
            isDragging ? 'ring-2 ring-emerald-500 bg-emerald-50/20' : ''
          } ${className}`}
        >
          {/* Header */}
          <div className="bg-cmd text-cmd-fg rounded-t-xl border-b border-cmd-surface px-4 py-3 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-sar-primary-light" />
              <div>
                <h3 className="font-bold text-sm flex items-center gap-1.5">
                  SAR AI Assistant
                  {/* Chip profil: asisten terpisah per profil (AusSAR/IAMSAR) */}
                  <span
                    className={`inline-flex items-center rounded px-1.5 py-0.5 text-[9px] font-extrabold uppercase tracking-wide ring-1 ${
                      profileId === 'iamsar'
                        ? 'bg-sar-info text-white ring-sky-300/40'
                        : 'bg-sar-primary text-white ring-emerald-300/40'
                    }`}
                    title={profileId === 'iamsar'
                      ? 'Asisten profil IAMSAR — rujukan IAMSAR 2022 (App. K/L/M/N); worksheet AusSAR tidak berlaku'
                      : 'Asisten profil AusSAR — worksheet & tabel manual SAR AUS'}
                  >
                    {profileId === 'iamsar' ? 'IAMSAR' : 'AusSAR'}
                  </span>
                </h3>
                <p className="text-[10px] text-cmd-surface-fg/80">
                  {profileId === 'iamsar'
                    ? 'Profil IAMSAR: analisis metode IAMSAR — form App. K/L/M diisi manual'
                    : 'Multimodal: PDF • Office • Gambar • AI 9router'}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setShowSettings(!showSettings)}
                className="p-1.5 text-cmd-surface-fg hover:bg-cmd-surface hover:text-cmd-fg rounded-md transition-colors"
                title="Info Koneksi AI"
              >
                <Settings className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={loadSavedHistory}
                disabled={!hasSavedHistory}
                className="p-1.5 text-cmd-surface-fg hover:bg-cmd-surface hover:text-cmd-fg rounded-md transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                title="Muat Riwayat — hanya riwayat milik akun ini"
              >
                <History className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={clearHistory}
                className="p-1.5 text-cmd-surface-fg hover:bg-cmd-surface hover:text-cmd-fg rounded-md transition-colors"
                title="Hapus Riwayat"
              >
                <Trash2 className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="p-1.5 text-cmd-surface-fg hover:bg-cmd-surface hover:text-cmd-fg rounded-md transition-colors"
                title="Tutup"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Settings Panel — Fase 2: koneksi AI dikelola server */}
          {showSettings && (
            <div className="p-3 bg-slate-50 border-b border-slate-200 space-y-1.5 shrink-0">
              <label className="text-xs font-bold text-slate-700 block">Koneksi AI</label>
              <p className="text-[10px] text-slate-500">
                Model AI (9router) dipanggil lewat server aplikasi dengan API key yang dikonfigurasi admin
                (environment variable <span className="font-mono">NINEROUTER_API_KEY</span>). Anda tidak perlu
                memasukkan atau menyimpan API key di browser.
              </p>
              {sessionId && (
                <p className="text-[10px] text-slate-400">Sesi percakapan: <span className="font-mono">{sessionId.slice(0, 13)}…</span></p>
              )}
            </div>
          )}

          {/* Drag Overlay Notice */}
          {isDragging && (
            <div className="absolute inset-0 z-20 bg-sar-primary/90 rounded-xl flex flex-col items-center justify-center text-white space-y-2 backdrop-blur-xs">
              <UploadCloud className="h-12 w-12 animate-bounce" />
              <p className="font-bold text-sm">Lepaskan file di sini</p>
              <p className="text-xs text-emerald-100">
                Mendukung PDF, Word (.docx), PowerPoint (.pptx), Excel (.xlsx), atau Gambar
              </p>
            </div>
          )}

          {/* SAR Workflow Memory — panel konteks workspace aktif */}
          {activeWorkspace && (
            <div className="border-b border-slate-200 bg-slate-50 shrink-0">
              <button
                type="button"
                onClick={() => setShowWorkspace((v) => !v)}
                className="w-full px-3 py-2 flex items-center justify-between gap-2 text-left"
              >
                <span className="text-[11px] font-bold text-slate-700 flex items-center gap-1.5 min-w-0">
                  <FolderOpen className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                  <span className="truncate">Workspace: {activeWorkspace.title || activeWorkspace.id}</span>
                </span>
                <span className="text-[10px] text-slate-500 shrink-0">{showWorkspace ? '▲' : '▼'}</span>
              </button>
              {showWorkspace && (() => {
                const steps = nextWorkflowSteps(workspaceEntries, activeWorkspace.id);
                const staleCount = steps.filter((s) => s.state === 'STALE_INPUT').length;
                const doneCount = steps.filter((s) => s.state === 'DONE').length;
                const badge: Record<string, string> = {
                  DONE: 'bg-emerald-100 text-emerald-800 border-emerald-300',
                  READY: 'bg-blue-100 text-blue-800 border-blue-300',
                  BLOCKED: 'bg-amber-100 text-amber-800 border-amber-300',
                  STALE_INPUT: 'bg-rose-100 text-rose-800 border-rose-300',
                  PENDING_DATA: 'bg-slate-100 text-slate-600 border-slate-300',
                };
                return (
                  <div className="px-3 pb-2.5 space-y-2">
                    <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                      <span className="font-bold text-slate-600">
                        {doneCount}/{steps.length} tahap selesai
                      </span>
                      {staleCount > 0 && (
                        <span className="font-bold text-rose-700 bg-rose-50 border border-rose-300 rounded px-1.5 py-0.5">
                          ⚠ {staleCount} perlu dihitung ulang
                        </span>
                      )}
                      <button
                        type="button"
                        disabled={snapshotSaving}
                        onClick={async () => {
                          setSnapshotSaving(true);
                          try { await onSaveWorkspaceSnapshot?.(); } finally { setSnapshotSaving(false); }
                        }}
                        className="ml-auto text-[10px] font-bold text-white bg-sar-primary hover:bg-sar-primary-hover disabled:bg-slate-300 rounded px-2 py-1 transition-colors"
                      >
                        {snapshotSaving ? 'Menyimpan…' : 'Simpan snapshot konteks'}
                      </button>
                    </div>
                    <div className="max-h-40 overflow-y-auto space-y-1">
                      {steps.map((s) => (
                        <div key={s.slotKey} className="flex items-start gap-1.5 text-[10px] leading-snug">
                          <span className={`shrink-0 font-bold border rounded px-1 py-0.5 ${badge[s.state]}`}>
                            {s.state === 'DONE' ? '✓' : s.state === 'READY' ? '▶' : s.state === 'BLOCKED' ? '⛔' : s.state === 'STALE_INPUT' ? '⚠' : '◻'} {s.state}
                          </span>
                          <span className="text-slate-700">{s.detail}</span>
                        </div>
                      ))}
                    </div>
                    <p className="text-[9px] text-slate-400">
                      Konteks workspace aktif dikirim ke AI secara selektif (bukan seluruh data) — aturan memori: hanya entry CURRENT yang dipakai.
                    </p>
                  </div>
                );
              })()}
            </div>
          )}

          {/* Messages List */}
          <div className="flex-1 overflow-y-auto p-3 space-y-3">
            {messages.length === 0 && (
              <div className="text-center py-6 space-y-3">
                <Bot className="h-12 w-12 text-slate-300 mx-auto" />
                <div>
                  <p className="text-sm font-bold text-slate-700">Halo, SAR Planner! 👋</p>
                  <p className="text-xs text-slate-500 mt-1">
                    Upload soal latihan/kasus (PDF, Office, Gambar) atau ketik pertanyaan SAR.
                  </p>
                </div>
                {/* Pintasan Ekstrak → Terapkan: alur parse-case (AusSAR) di
                    profil AusSAR; di profil IAMSAR diarahkan ke alur chat
                    set_iamsar_fields (lihat sendParseCase). */}
                <button
                  type="button"
                  onClick={() => sendParseCase()}
                  disabled={isLoading || (attachedFiles.length === 0 && !input.trim())}
                  className="w-full mx-1 text-[11px] font-bold text-white bg-sar-primary hover:bg-sar-primary-hover disabled:bg-slate-300 rounded-lg py-2 flex items-center justify-center gap-1.5 transition-colors"
                  title="Lampirkan soal (PDF/gambar) lalu tekan: ekstraksi satu panggilan + pratinjau per-field"
                >
                  <ClipboardList className="h-4 w-4" /> Ekstrak Soal Kasus ke Worksheet
                </button>
                <div className="grid grid-cols-2 gap-2 px-1 text-left">
                  {(profileId === 'iamsar' ? QUICK_PROMPTS_IAMSAR : QUICK_PROMPTS).map((qp) => (
                    <button
                      key={qp.label}
                      type="button"
                      onClick={() => sendMessage(qp.prompt)}
                      className="text-left text-[11px] p-2 bg-slate-50 hover:bg-emerald-50 border border-slate-200 hover:border-emerald-300 rounded-lg transition-colors"
                    >
                      <span className="font-bold text-slate-800 block mb-0.5">{qp.label}</span>
                      <span className="text-[10px] text-slate-500 line-clamp-1">{qp.prompt}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {messages.map((msg, idx) => (
              <div
                key={idx}
                className={`flex gap-2 ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                {msg.role === 'assistant' && (
                  <div className="w-6 h-6 rounded-full bg-emerald-100 flex items-center justify-center shrink-0 mt-1">
                    <Bot className="h-3.5 w-3.5 text-emerald-700" />
                  </div>
                )}
                <div
                  className={`max-w-[85%] rounded-xl px-3 py-2 text-xs leading-relaxed space-y-1.5 ${
                    msg.role === 'user'
                      ? 'bg-sar-primary text-white rounded-br-sm'
                      : 'bg-slate-100 text-slate-800 rounded-bl-sm'
                  }`}
                >
                  {/* File Badges in Message */}
                  {msg.files && msg.files.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pb-1">
                      {msg.files.map((f, fi) => (
                        <span
                          key={fi}
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-mono ${
                            msg.role === 'user'
                              ? 'bg-emerald-700/80 text-white border border-emerald-500'
                              : 'bg-white text-slate-700 border border-slate-300 shadow-2xs'
                          }`}
                        >
                          {getFileIcon(f.name)}
                          <span className="truncate max-w-[150px]">{f.name}</span>
                          {f.size && <span className="opacity-70">({formatFileSize(f.size)})</span>}
                        </span>
                      ))}
                    </div>
                  )}

                  <div className="whitespace-pre-wrap">{msg.content}</div>

                  {/* Fase 2: hasil tool server-side (hanya-dibaca) — transparansi
                      bahwa angka berasal dari engine aplikasi, bukan karangan. */}
                  {msg.serverToolCalls && msg.serverToolCalls.length > 0 && (
                    <div className="mt-2 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 space-y-1">
                      <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                        Hasil tool aplikasi (server)
                      </p>
                      {msg.serverToolCalls.map((tool, ti) => (
                        <div key={ti} className="text-[11px] leading-snug text-slate-700 flex gap-1.5">
                          <span className={tool.ok ? 'text-emerald-600' : 'text-amber-600'}>
                            {tool.ok ? 'OK' : 'GAGAL'}
                          </span>
                          <span className="font-mono text-[10px] text-slate-500">{tool.name}</span>
                          <span className="flex-1">{tool.summary}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Fase E: kartu pilihan Appendix/Table interaktif — rekomendasi
                      AI + alternatif resmi; konfirmasi klik → set_fields + change-log. */}
                  {msg.referenceChoices && msg.referenceChoices.length > 0 && (
                    msg.referenceChoices.map((choice) => {
                      const confirmed = (msg.referenceConfirmed ?? []).some((entry) => entry.fieldPath === choice.fieldPath);
                      if (confirmed) return null;
                      return (
                        <ReferenceChoiceCard
                          key={choice.fieldPath}
                          choice={choice}
                          busy={isLoading}
                          onConfirm={(result) => handleConfirmReference(idx, choice, result)}
                          onReject={() => setMessages((prev) => prev.map((m, i) => (i === idx
                            ? { ...m, referenceChoices: (m.referenceChoices ?? []).filter((c) => c.fieldPath !== choice.fieldPath) }
                            : m)))}
                        />
                      );
                    })
                  )}

                  {/* Fase 3: pratinjau per-field hasil parse-case — menggantikan
                      pratinjau tool-by-tool untuk alur soal kasus. */}
                  {msg.caseExtraction && (
                    <CaseExtractionCard
                      data={msg.caseExtraction}
                      mode={msg.extractionMode ?? 'full'}
                      onModeChange={(mode) => setMessages((prev) => prev.map((m, i) => (i === idx ? { ...m, extractionMode: mode } : m)))}
                      appliedStepIds={msg.extractionAppliedStepIds ?? []}
                      appliedAll={msg.extractionAppliedAll ?? false}
                      approvedMissingPaths={msg.extractionApprovedMissing ?? []}
                      fieldErrors={msg.extractionFieldErrors ?? {}}
                      busyStepId={isLoading ? 'all' : null}
                      reviewRequested={msg.extractionReviewRequested ?? false}
                      onApplyAll={() => {
                        const pending = (msg.caseExtraction?.applyPlan.steps ?? [])
                          .filter((step) => !(msg.extractionAppliedStepIds ?? []).includes(step.id));
                        handleApplyCaseSteps(idx, pending, true);
                      }}
                      onApplyStep={(step) => handleApplyCaseSteps(idx, [step], false)}
                      onFieldValue={(field, rawValue) => handleCaseFieldValue(idx, field, rawValue)}
                      onApproveMissing={(field) => handleApproveMissing(idx, field)}
                      onRunReview={() => handleRunCaseReview(idx)}
                    />
                  )}

                  {/* Kartu konfirmasi Search object (profil IAMSAR): usulan
                      objek hasil analisis soal menunggu pilihan operator —
                      pola kartu konfirmasi kolom chat profil AusSAR. */}
                  {msg.iamsarObjectProposal && !msg.iamsarObjectConfirmed && !msg.iamsarObjectSkipped && (
                    <IamsarSearchObjectCard
                      proposal={msg.iamsarObjectProposal.proposed}
                      onConfirm={(value) => handleConfirmIamsarObject(idx, msg.iamsarObjectProposal!.formId, value)}
                      onSkip={() => handleSkipIamsarObject(idx)}
                    />
                  )}

                  {/* Kartu pilihan Datum time (profil IAMSAR): kotak "Date/time"
                      worksheet lampiran L — operator memilih tanggal-jam datum
                      (usulan AI / distress + interval / manual) sebelum
                      diterapkan ke kunci bersama id.dateTime. */}
                  {msg.iamsarDatumTimeProposal && !msg.iamsarDatumTimeConfirmed && !msg.iamsarDatumTimeSkipped && (
                    <IamsarDatumTimeCard
                      proposal={msg.iamsarDatumTimeProposal.proposed}
                      distressPlus={msg.iamsarDatumTimeProposal.distressPlus}
                      onConfirm={(value) => handleConfirmIamsarDatumTime(idx, value)}
                      onSkip={() => handleSkipIamsarDatumTime(idx)}
                    />
                  )}

                  {/* Kartu pilihan tanggal/waktu (aturan pengguna): tanggal soal
                      ambigu (DD/MM vs MM/DD) atau ≥2 kandidat waktu — pilihan
                      pengguna mengisi field kasus langsung (tanpa panggilan chat). */}
                  {msg.timeClarifications && msg.timeClarifications.length > 0 && (
                    <div className="mt-2 space-y-2">
                      {msg.timeClarifications.map((card, ci) => (
                        <DatumTimeClarifyCard
                          key={`${card.kind}-${ci}`}
                          question={card.question}
                          candidates={card.candidates}
                          onAnswer={(candidate) => handleExtractionTimeChoice(idx, card, candidate)}
                          title={card.kind === 'incident' ? 'Klarifikasi Waktu Kejadian (ADW A.1)' : 'Klarifikasi Datum Time (ASW)'}
                          manualPlaceholder={card.kind === 'incident'
                            ? 'Isi waktu kejadian manual, mis. 03 Desember 2024 10.53 WIT'
                            : 'Isi datum time manual, mis. 03 Desember 2024 06.00 WIT'}
                          answeredLabel={card.kind === 'incident' ? 'Waktu kejadian' : 'Datum time'}
                        />
                      ))}
                    </div>
                  )}

                  {/* Fase 4: pratinjau draf dokumen fill_form — apply lewat set_fields
                      (satu mekanisme); dokumen resmi tetap DRAFT sampai disetujui. */}
                  {msg.fillForm && (
                    <div className="mt-2 rounded-lg border border-blue-300 bg-white/95 text-slate-900 shadow-xs">
                      <div className="px-2.5 py-2 border-b border-blue-100">
                        <p className="text-[11px] font-bold">
                          📄 Draf {msg.fillForm.docType ?? 'dokumen'}{msg.fillForm.title ? ` — ${msg.fillForm.title}` : ''}
                        </p>
                        <p className="text-[10px] text-slate-500">
                          {msg.fillForm.validation
                            ? `${msg.fillForm.validation.ready ?? 0}/${msg.fillForm.validation.total ?? 0} field READY · ${msg.fillForm.validation.pending ?? 0} PENDING · ${msg.fillForm.validation.actualRequired ?? 0} perlu data aktual · `
                            : ''}
                          {Object.keys(msg.fillForm.values ?? {}).length} field form siap diisi
                          {msg.fillForm.skippedCount ? ` · ${msg.fillForm.skippedCount} field tidak dipetakan (diisi manual)` : ''}
                        </p>
                      </div>
                      {msg.fillForm.questions && msg.fillForm.questions.length > 0 && (
                        <div className="mx-2.5 mt-2 rounded border border-amber-200 bg-amber-50/70 px-2 py-1.5">
                          <p className="text-[10px] font-bold text-amber-800">Data hilang — pertanyaan ke pengguna:</p>
                          <ul className="mt-0.5 space-y-0.5">
                            {msg.fillForm.questions.slice(0, 4).map((q, qi) => (
                              <li key={qi} className="text-[10px] text-amber-900 leading-snug">• {q.question ?? q.label}</li>
                            ))}
                            {msg.fillForm.questions.length > 4 && (
                              <li className="text-[10px] text-amber-700">… +{msg.fillForm.questions.length - 4} pertanyaan lainnya</li>
                            )}
                          </ul>
                        </div>
                      )}
                      {msg.fillFormApplied ? (
                        <div className="m-2.5 text-[11px] text-emerald-800 font-bold text-center py-1 bg-emerald-50 rounded">
                          ✅ Field form sudah diterapkan (bisa di-Undo per batch)
                        </div>
                      ) : (
                        <div className="px-2.5 pb-2.5 pt-2">
                          <button
                            type="button"
                            disabled={isLoading || Object.keys(msg.fillForm.values ?? {}).length === 0}
                            onClick={() => handleApplyFillForm(idx)}
                            className="w-full text-[11px] bg-blue-600 hover:bg-blue-500 disabled:bg-slate-300 text-white font-bold py-1.5 rounded-md flex items-center justify-center gap-1.5 shadow-sm transition-colors"
                            title="Isi field READY ke form Briefing/Renops lewat set_fields (satu mekanisme; bisa di-Undo). Field PENDING/data aktual tetap diisi manual."
                          >
                            <Check className="h-3.5 w-3.5" /> Terapkan ke Form {msg.fillForm.worksheet === 'renops' ? 'RENOPS' : 'Briefing/De-Briefing'}
                          </button>
                          <p className="mt-1 text-[9px] text-slate-500">
                            Hanya field READY yang diisi — data PENDING/AKTUAL tidak pernah diambil dari rencana. Dokumen resmi tetap DRAFT sampai disetujui SMC/Developer/Admin.
                          </p>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Function Call / Action Card */}
                  {msg.functionCalls && msg.functionCalls.length > 0 && (
                    <div className="mt-2 space-y-2">
                      {msg.functionCalls.map((fc, fi) => {
                        // Klarifikasi datum time: kartu interaktif (kandidat +
                        // input manual) — bukan kontrak mutasi worksheet.
                        if (fc.name === 'clarify_datum_time') {
                          const a = fc.args as { question?: string; candidates?: DatumTimeCandidate[] };
                          const clarifyKey = `clarify-${idx}-${fi}`;
                          return (
                            <DatumTimeClarifyCard
                              key={fi}
                              question={a.question}
                              candidates={a.candidates}
                              answered={clarifyAnswers[clarifyKey]}
                              onAnswer={(candidate) => handleClarifyAnswer(clarifyKey, candidate.value ?? '', candidate.label, 'datum')}
                            />
                          );
                        }
                        // Klarifikasi waktu kejadian ADW A.1: kartu interaktif
                        // (kandidat + input manual) — bukan kontrak mutasi worksheet.
                        if (fc.name === 'clarify_incident_time') {
                          const a = fc.args as { question?: string; candidates?: DatumTimeCandidate[] };
                          const clarifyKey = `clarify-incident-${idx}-${fi}`;
                          return (
                            <DatumTimeClarifyCard
                              key={fi}
                              question={a.question}
                              candidates={a.candidates}
                              answered={clarifyAnswers[clarifyKey]}
                              onAnswer={(candidate) => handleClarifyAnswer(clarifyKey, candidate.value ?? '', candidate.label, 'incident')}
                              title="Klarifikasi Waktu Kejadian (ADW A.1)"
                              manualPlaceholder="Isi waktu kejadian manual, mis. 17 Nov 2026 15.56 WIT"
                              answeredLabel="Waktu kejadian"
                            />
                          );
                        }
                        // PHASE 5: kontrak preview/konfirmasi seragam per tool-call.
                        const contract = buildChatPreviewContract(fc);
                        return (
                          <div
                            key={fi}
                            className="bg-white/95 border border-emerald-300 rounded-lg p-2.5 shadow-xs text-slate-900"
                          >
                            <pre className="text-[10px] text-slate-700 whitespace-pre-wrap font-mono font-medium">
                              {getFunctionCallSummary(fc)}
                            </pre>
                            {msg.applied ? (
                              <div className="mt-2 text-[11px] text-emerald-800 font-bold text-center py-1 bg-emerald-50 rounded">
                                {msg.functionCalls?.some((call) => call.name === 'set_intercept_case')
                                  ? '✅ Data otomatis diterapkan; hasil dihitung dan dipetakan di tab Intercept'
                                  : '✅ Data sudah diterapkan ke Worksheet'}
                              </div>
                            ) : msg.dismissed ? (
                              <div className="mt-2 text-[11px] text-slate-500 font-bold text-center py-1 bg-slate-100 rounded">
                                ✕ Pratinjau dibatalkan — tidak ada data diterapkan
                              </div>
                            ) : contract ? (
                              <div className="mt-2 border-t border-emerald-200 pt-2">
                                <p className="text-[11px] font-bold text-slate-800 leading-relaxed">
                                  📋 {contract.summary}
                                  <span className="ml-1 text-[10px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded px-1.5 py-0.5">
                                    {TARGET_LABELS[contract.target]}
                                  </span>
                                </p>
                                {contract.warnings?.map((w, wi) => (
                                  <p key={wi} className="text-[10px] text-amber-800 mt-1">⚠ {w}</p>
                                ))}
                                <div className="mt-2 flex gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => handleApply(msg, idx)}
                                    className="flex-1 text-[11px] bg-sar-primary hover:bg-sar-primary-hover text-white font-bold py-1.5 rounded-md flex items-center justify-center gap-1.5 shadow-sm transition-colors"
                                  >
                                    <Check className="h-3.5 w-3.5" /> Konfirmasi &amp; Terapkan
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDismiss(idx)}
                                    className="text-[11px] bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 font-bold py-1.5 px-2.5 rounded-md flex items-center gap-1 transition-colors"
                                  >
                                    <X className="h-3.5 w-3.5" /> Batal
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleApply(msg, idx)}
                                className="mt-2 w-full text-[11px] bg-sar-primary hover:bg-sar-primary-hover text-white font-bold py-1.5 rounded-md flex items-center justify-center gap-1.5 shadow-sm transition-colors"
                              >
                                <Zap className="h-3.5 w-3.5" /> Terapkan ke Worksheet
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
                {msg.role === 'user' && (
                  <div className="w-6 h-6 rounded-full bg-slate-200 flex items-center justify-center shrink-0 mt-1">
                    <User className="h-3.5 w-3.5 text-slate-600" />
                  </div>
                )}
              </div>
            ))}

            {isLoading && (
              <div className="flex flex-col gap-1 items-start">
                <div className="flex gap-2 justify-start">
                  <div className="w-6 h-6 rounded-full bg-emerald-100 flex items-center justify-center shrink-0">
                    <Bot className="h-3.5 w-3.5 text-emerald-700" />
                  </div>
                  <div className="bg-slate-100 rounded-xl px-3 py-2 text-xs text-slate-600 flex items-center gap-2">
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-emerald-600" />
                    Membaca dokumen & menganalisis kasus...
                  </div>
                </div>
                {autoRetryNote && (
                  <div className="ml-8 text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5 max-w-md">
                    {autoRetryNote}
                  </div>
                )}
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          {/* Attached Files Chips Bar */}
          {attachedFiles.length > 0 && (
            <div className="px-3 py-1.5 bg-slate-50 border-t border-slate-200 space-y-1.5 shrink-0">
              <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
                {attachedFiles.map((f, i) => (
                  <div
                    key={i}
                    className="flex items-center gap-1 bg-white border border-slate-300 rounded px-2 py-0.5 text-[11px] font-mono shadow-2xs text-slate-800"
                  >
                    {getFileIcon(f.name)}
                    <span className="truncate max-w-[130px] font-medium">{f.name}</span>
                    <span className="text-[9px] text-slate-500">({formatFileSize(f.size)})</span>
                    <button
                      type="button"
                      onClick={() => removeAttachedFile(i)}
                      className="text-slate-400 hover:text-rose-600 ml-1"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                ))}
              </div>
              {/* Aksi ekstraksi langsung dari lampiran soal kasus (AusSAR:
                  parse-case; IAMSAR: alur chat set_iamsar_fields) */}
              <button
                type="button"
                onClick={() => sendParseCase()}
                disabled={isLoading}
                className="w-full text-[11px] font-bold text-white bg-sar-primary hover:bg-sar-primary-hover disabled:bg-slate-300 rounded-lg py-1.5 flex items-center justify-center gap-1.5 transition-colors"
                title="Ekstrak data kasus dari lampiran: satu panggilan + pratinjau per-field + apply plan"
              >
                <ClipboardList className="h-3.5 w-3.5" /> Ekstrak Soal Kasus ke Worksheet
              </button>
            </div>
          )}

          {/* Fase 2 (keputusan no.10): Undo per-batch AI — restore hanya field
              yang masih cocok dengan nilai sesudah batch (perubahan manual
              setelah batch tidak pernah ditimpa). */}
          {aiBatches && aiBatches.length > 0 && onUndoAiBatch && (
            <div className="border-t border-slate-200 px-3 py-2 shrink-0 bg-amber-50/60">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-amber-700 mb-1">
                Perubahan AI (bisa di-Undo per batch)
              </p>
              <div className="space-y-1 max-h-28 overflow-y-auto">
                {aiBatches.slice(0, 5).map((batch) => (
                  <div key={batch.batchId} className="flex items-center gap-2 text-[11px] text-slate-700">
                    <span className="flex-1 truncate">
                      {new Date(batch.at).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}
                      {' — '}
                      {batch.changedCount} field ({batch.worksheets.join(', ')})
                      {batch.undone
                        ? ` — ${batch.undone.undoneCount > 0 ? `DI-UNDO (${batch.undone.undoneCount} field)` : 'tidak ada yang bisa di-undo'}${batch.undone.skippedManual > 0 ? `, ${batch.undone.skippedManual} field dilewati (sudah diubah manual)` : ''}`
                        : ''}
                    </span>
                    {!batch.undone && (
                      <button
                        type="button"
                        onClick={() => onUndoAiBatch(batch.batchId)}
                        className="px-2 py-0.5 rounded border border-amber-300 bg-white hover:bg-amber-100 text-[10px] font-semibold text-amber-700"
                      >
                        Undo
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Input & Action Bar */}
          <div className="p-3 border-t border-slate-200 shrink-0 bg-white rounded-b-xl">
            <input
              type="file"
              ref={fileInputRef}
              onChange={handleFileChange}
              multiple
              accept=".pdf,.png,.jpg,.jpeg,.webp,.docx,.pptx,.xlsx,.xls,.txt,.csv"
              className="hidden"
            />
            <div className="flex items-end gap-2">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={isLoading}
                className="w-9 h-9 rounded-lg border border-slate-300 hover:bg-slate-100 text-slate-600 hover:text-slate-900 flex items-center justify-center transition-colors shrink-0"
                title="Lampirkan File (PDF, Word, Excel, PowerPoint, Gambar)"
              >
                <Paperclip className="h-4 w-4" />
              </button>
              <textarea
                ref={inputRef}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder={
                  attachedFiles.length > 0
                    ? 'Tulis instruksi untuk file terlampir...'
                    : 'Tanya SAR atau lampirkan PDF/Office/gambar...'
                }
                rows={1}
                className="flex-1 text-xs border border-slate-300 rounded-lg px-3 py-2 resize-none focus:outline-none focus:ring-2 focus:ring-sar-primary-hover focus:border-transparent max-h-24"
                disabled={isLoading}
              />
              <button
                type="button"
                onClick={() => sendMessage(input)}
                disabled={isLoading || (!input.trim() && attachedFiles.length === 0)}
                className="w-9 h-9 rounded-lg bg-sar-primary hover:bg-sar-primary-hover disabled:bg-slate-300 text-white flex items-center justify-center transition-colors shrink-0 shadow-xs"
                title="Kirim"
              >
                <Send className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-1 flex items-center justify-between text-[10px] text-slate-400 px-0.5">
              <span>Bisa drag & drop PDF/Office/Gambar ke panel chat</span>
              <span>Shift + Enter untuk baris baru</span>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
