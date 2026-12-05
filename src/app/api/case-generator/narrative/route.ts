import { NextRequest, NextResponse } from 'next/server';
import { sarCaseSchema } from '@/lib/sar/caseSchema';
import { renderCaseNaskah, checkNaskahCoverage, type NaskahRenderOptions } from '@/lib/sar/caseNaskah';
import {
  buildCaseNarrative,
  buildNarrativeContext,
  parseBackNarrativeValues,
  allowedNarrativeNumberTokens,
  NARRATIVE_STYLES,
  type NarrativeStyle,
} from '@/lib/sar/caseNarrative';
import { callLlm, LlmConfigMissingError, type InteractionCallResult } from '@/lib/ai/llmClient';
import { getNarrativeModel, getModelFallbacks, isLlmConfigured, missingLlmConfigMessage } from '@/lib/ai/config';
import { fmtId } from '@/lib/sar/caseNaskah';
import { getSession, unauthorized } from '@/lib/auth';

export const runtime = 'nodejs';
export const maxDuration = 60;

const REQUEST_TIMEOUT_MS = 45_000;
/** Seluruh percobaan harus selesai sebelum maxDuration 60s Vercel. */
const DEADLINE_MS = 54_000;
/** Percobaan maksimal (percobaan ke-2 membawa umpan balik guardrail). */
const MAX_ATTEMPTS = 2;

const SYSTEM_INSTRUCTION = `Anda adalah penulis skenario soal latihan Search and Rescue (SAR) Basarnas yang berpengalaman. Tugas Anda: menulis NARASI KASUS yang hidup, mengalir, dan terasa seperti kejadian nyata — BUKAN daftar data dan BUKAN template kaku.

YANG HARUS ANDA LAKUKAN:
- Bangun cerita kasus: suasana dan latar kejadian (perjalanan/pelayaran/aktivitas sebelum insiden), apa yang dialami awak/korban, bagaimana tanda bahaya muncul, bagaimana kabar sampai ke Kantor SAR (siapa melapor, lewat saluran apa), reaksi dan langkah awal petugas, serta upaya pencarian yang sudah berjalan.
- Tulis 3–5 paragraf dengan alur kronologis yang wajar, kalimat bervariasi, transisi alami, dan sedikit detail manusiawi (kepanikan di radio, keluarga yang menunggu kabar, koordinasi antar-instansi) — tanpa berlebihan.
- Sisipkan SEMUA data kasus secara alami di dalam cerita, sehingga peserta harus membaca narasi untuk menemukan datanya.

ATURAN MUTLAK DATA (pelanggaran = narasi ditolak sistem):
1. Setiap "FRASA DATA WAJIB" yang diberikan HARUS muncul di narasi PERSIS seperti tertulis (angka, satuan, format waktu, koordinat, callsign tidak boleh diubah, dibulatkan, atau ditulis dengan huruf).
2. DILARANG menulis angka (digit) apa pun selain angka yang sudah ada pada frasa data wajib / narasi acuan. Jumlah atau detail tambahan yang tidak ada di data ditulis dengan KATA tanpa nilai pasti (mis. "beberapa nelayan", "tak lama kemudian", "menjelang sore") — jangan mengarang jarak, kecepatan, cuaca, frekuensi, nomor, atau jam baru.
3. Jangan mengubah fakta kasus (jenis kejadian, urutan waktu, sumber informasi, kantor SAR).
4. Bahasa Indonesia baku yang luwes. Keluarkan HANYA narasi — tanpa judul, tanpa poin-poin, tanpa penjelasan.`;

const STYLE_GUIDE: Record<Exclude<NarrativeStyle, 'otomatis'>, string> = {
  'formal-ujian': 'Gaya: narasi soal ujian kedinasan — tetap formal, namun bercerita (bukan daftar), menyebut tanggal dan pukul dengan lengkap.',
  'narasi-operasional': 'Gaya: kisah dari sudut pandang petugas jaga/operasi — padat, hidup, dengan nuansa ruang operasi (laporan masuk, koordinasi, keputusan).',
  'skenario-simulasi': 'Gaya: skenario simulasi latihan — sapa peserta sebagai "Anda" selaku SAR Mission Coordinator/perencana, bangun ketegangan situasi dan injeksi informasi.',
};

/** Frasa data yang wajib muncul verbatim (selaras pola parse-back). */
function mandatoryPhrases(sarCase: ReturnType<typeof sarCaseSchema.parse>, explicitSearchNumber: boolean): string[] {
  const c = buildNarrativeContext(sarCase, 'formal-ujian', { explicitSearchNumber });
  const inc = sarCase.incident;
  const phrases: string[] = [];
  if (inc.callsign) phrases.push(`callsign/nama: ${inc.callsign}`);
  if (c.reportTime) phrases.push(`waktu laporan diterima: tanggal ${c.reportDate} pukul ${c.reportTime} ${c.reportZone}`);
  if (c.lcTime) phrases.push(`waktu kontak terakhir/kejadian: tanggal ${c.lcDate} pukul ${c.lcTime} ${c.lcZone}`);
  if (c.levelStr) phrases.push(c.levelStr.startsWith('FL') ? `ketinggian: ${c.levelStr}` : `ketinggian: ${c.levelStr}`);
  if (c.headingStr) phrases.push(`"heading ${c.headingStr}" (tulis kata "heading" diikuti nilainya)`);
  if (inc.pob !== undefined) phrases.push(`"POB ... sebanyak ${inc.pob} orang" (kata POB, lalu angka diikuti kata "orang")`);
  if (inc.lifeRaftCount !== undefined) phrases.push(`"${inc.lifeRaftCount} buah life raft"`);
  if (inc.lifeRaftCapacityPerRaft !== undefined) phrases.push(`"kapasitas ${inc.lifeRaftCapacityPerRaft} orang"`);
  if (c.radialDeg !== undefined) phrases.push(`"radial ... ${Math.round(c.radialDeg)}°" (kata "radial" diikuti nilainya; radial LKP dari ${c.office})`);
  if (c.transitHours !== undefined) phrases.push(`"waktu tempuh ± ${fmtId(c.transitHours)} jam"`);
  if (c.lkpDms) phrases.push(`koordinat LKP persis: ${c.lkpDms}`);
  if (c.destination) phrases.push(`tujuan rute: ${c.destination}`);
  if (c.datumTime) phrases.push(`waktu pencarian berikutnya (Datum Time): tanggal ${c.datumDate} pukul ${c.datumTime} ${c.datumZone}`);
  if (c.searchNumberStr) phrases.push(`"${c.searchNumberStr}"`);
  if (c.stageList) phrases.push(`pencarian ${c.stageList} sudah dilakukan namun belum membuahkan hasil`);
  phrases.push(`kantor SAR: ${c.office}; sumber informasi: ${c.infoSource}`);
  return phrases;
}

function numericTokensOf(text: string): string[] {
  return text.match(/\d+(?:[.,]\d+)?/g) ?? [];
}

function normalizeNumberToken(t: string): string {
  return t.replace('.', ',');
}

/** POST /api/case-generator/narrative — narasi kasus LLM (9router).
 *  LLM mengembangkan cerita kasus; nilai data tetap dijaga guardrail:
 *  1. coverage naskah penuh, 2. parse-back nilai kunci, 3. daftar putih angka.
 *  Gagal → satu percobaan ulang dengan umpan balik; tetap gagal → HTTP 422 +
 *  narasi deterministik sebagai fallback. */
export async function POST(req: NextRequest) {
  if (!getSession(req)) return unauthorized();
  let body: {
    case?: unknown;
    style?: string;
    seed?: string;
    explicitSearchNumber?: boolean;
    includeReferenceNote?: boolean;
  };
  try {
    body = await req.json() as typeof body;
  } catch {
    return NextResponse.json({ error: 'Body JSON tidak valid.' }, { status: 400 });
  }

  const parsedCase = sarCaseSchema.safeParse(body.case);
  if (!parsedCase.success) {
    return NextResponse.json({ error: 'Case tidak valid menurut sarCaseSchema.' }, { status: 400 });
  }
  const sarCase = parsedCase.data;
  const styleInput = (body.style ?? 'otomatis') as NarrativeStyle;
  if (!NARRATIVE_STYLES.includes(styleInput)) {
    return NextResponse.json({ error: `style harus salah satu dari: ${NARRATIVE_STYLES.join(', ')}.` }, { status: 400 });
  }
  const opts: NaskahRenderOptions = {
    explicitSearchNumber: body.explicitSearchNumber ?? true,
    includeReferenceNote: body.includeReferenceNote ?? true,
  };

  const variantSeed = body.seed ?? sarCase.meta?.seed ?? 'naskah';
  const deterministic = buildCaseNarrative(sarCase, styleInput, { explicitSearchNumber: opts.explicitSearchNumber, variantSeed });
  const allowedNumbers = allowedNarrativeNumberTokens(sarCase, { explicitSearchNumber: opts.explicitSearchNumber, variantSeed });
  const fallback = { narrative: deterministic.text, style: deterministic.style };

  if (!isLlmConfigured()) {
    return NextResponse.json({ error: missingLlmConfigMessage(), fallback }, { status: 503 });
  }
  const startedAt = Date.now();

  const styleLine = `Gaya bahasa: ${styleInput === 'otomatis'
    ? STYLE_GUIDE[deterministic.style] ?? STYLE_GUIDE['formal-ujian']
    : STYLE_GUIDE[styleInput as Exclude<NarrativeStyle, 'otomatis'>] ?? STYLE_GUIDE['formal-ujian']}`;
  const basePrompt = [
    styleLine,
    '',
    'FRASA DATA WAJIB (muncul verbatim di narasi):',
    ...mandatoryPhrases(sarCase, opts.explicitSearchNumber ?? true).map((p) => `- ${p}`),
    '',
    'NARASI ACUAN (sumber fakta — JANGAN disalin mentah; kembangkan menjadi cerita kasus):',
    deterministic.text,
  ].join('\n');

  const primaryModel = getNarrativeModel();
  const modelChain = [primaryModel, ...getModelFallbacks(primaryModel)];
  let lastError: string | undefined;
  let lastChecks: Record<string, unknown> | undefined;
  let feedback = '';
  let lastResult: InteractionCallResult | null = null;

  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt += 1) {
    let result: InteractionCallResult | null = null;
    for (const model of modelChain) {
      const attemptTimeoutMs = Math.min(REQUEST_TIMEOUT_MS, startedAt + DEADLINE_MS - Date.now());
      if (attemptTimeoutMs < 10_000) { lastError = lastError ?? 'Waktu permintaan habis.'; break; }
      try {
        const call = await callLlm({
          model,
          input: [{ type: 'text', text: feedback ? `${basePrompt}\n\n${feedback}` : basePrompt }],
          systemInstruction: SYSTEM_INSTRUCTION,
          generationConfig: { temperature: attempt === 0 ? 0.9 : 0.6, max_output_tokens: 4096 },
          timeoutMs: attemptTimeoutMs,
        });
        if (call.ok && call.text.trim()) { result = call; break; }
        lastError = call.errorMessage ?? `HTTP ${call.status}`;
      } catch (err) {
        if (err instanceof LlmConfigMissingError) {
          return NextResponse.json({ error: err.message, fallback }, { status: 503 });
        }
        lastError = err instanceof Error ? err.message : 'Panggilan LLM gagal.';
      }
    }
    if (!result) break;
    lastResult = result;

    const llmText = result.text.trim().replace(/^```[\w]*\s*|\s*```$/g, '');
    const naskah = renderCaseNaskah(sarCase, { ...opts, narrativeText: llmText });
    const coverage = checkNaskahCoverage(sarCase, naskah, opts);
    const parseBack = parseBackNarrativeValues(sarCase, naskah.text, { explicitSearchNumber: opts.explicitSearchNumber, variantSeed });
    const numberIssues: string[] = [];
    for (const token of numericTokensOf(llmText)) {
      const normalized = normalizeNumberToken(token);
      if (!allowedNumbers.has(token) && !allowedNumbers.has(normalized) && !allowedNumbers.has(normalized.replace(',0', ''))) {
        numberIssues.push(token);
      }
    }

    if (coverage.covered && parseBack.ok && numberIssues.length === 0) {
      return NextResponse.json({
        narrative: llmText,
        style: deterministic.style,
        deterministicNarrative: deterministic.text,
        checks: {
          coverage: { ok: true, total: coverage.total, coveredCount: coverage.coveredCount },
          parseBack: { ok: true, checkedFields: parseBack.checkedFields },
          numbers: { ok: true, allowedCount: allowedNumbers.size },
        },
        attempts: attempt + 1,
        model: result.model,
        usage: result.usage,
      });
    }

    lastChecks = {
      coverage: { ok: coverage.covered, issues: coverage.issues.slice(0, 10) },
      parseBack: { ok: parseBack.ok, issues: parseBack.issues.slice(0, 10) },
      numbers: { ok: numberIssues.length === 0, unexpected: numberIssues.slice(0, 10) },
    };
    const problems = [
      ...parseBack.issues.slice(0, 8).map((i) => `- ${i.field}: harus tertulis "${i.expected}"${i.extracted ? ` (tertulis "${i.extracted}")` : ' (tidak ditemukan)'}`),
      ...coverage.issues.slice(0, 8).map((i) => `- ${i.field}: ${i.reason}`),
      ...(numberIssues.length > 0 ? [`- Angka berikut TIDAK ada di data kasus, hapus atau ganti dengan kata: ${[...new Set(numberIssues)].slice(0, 10).join(', ')}`] : []),
    ];
    feedback = `NARASI SEBELUMNYA DITOLAK pemeriksa data karena:\n${problems.join('\n')}\nTulis ulang narasi lengkap (tetap bercerita) dengan memperbaiki semua masalah di atas.`;
  }

  if (!lastResult) {
    return NextResponse.json({
      error: 'Panggilan LLM gagal.',
      detail: lastError ?? 'respons kosong',
      fallback,
    }, { status: 502 });
  }
  return NextResponse.json({
    error: 'Narasi LLM ditolak guardrail — nilai berubah atau field hilang.',
    checks: lastChecks,
    fallback,
  }, { status: 422 });
}
