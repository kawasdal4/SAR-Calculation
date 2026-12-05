/**
 * REGRESI — keluaran JSON terstruktur parse_case (9router, OpenAI-compatible).
 *
 * Invariant yang dijaga:
 *  - instruksi sistem memuat aturan ekstraksi + JSON Schema CaseSchema.
 *  - schema yang dikirim mencerminkan CaseSchema (`sarCaseSchema`).
 *  - output model (JSON) → extractJsonCandidate → buildCaseExtractionResult
 *    (Zod) — diloloskan dengan fixture PK-TAL yang nyata.
 *  - PDF PK-TAL melewati pipeline input (processUploadedFile → part document).
 *
 * Jalankan: bun test tests/parseCaseStructuredOutput.test.ts
 */
import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { buildSystemPrompt } from '../src/lib/ai/llmClient';
import {
  CASE_EXTRACTION_JSON_SCHEMA,
  EXTRACTION_SYSTEM_INSTRUCTION,
  buildCaseExtractionResult,
  extractJsonCandidate,
} from '../src/lib/ai/parseCase';
import { sarCaseSchema } from '../src/lib/sar/caseSchema';
import { processUploadedFile } from '../src/lib/sar/fileExtractor';
import pkTalCase from './golden/pk-tal.case.json';

const PDF_PK_TAL = 'upload/Pusat Final Test XL 2026 _1711_1200_rev kapten psw.pdf';

/** Bentuk responseFormat persis seperti yang dipakai route parse-case. */
const responseFormat = {
  type: 'text',
  mime_type: 'application/json',
  schema: CASE_EXTRACTION_JSON_SCHEMA,
};

describe('instruksi sistem JSON (9router)', () => {
  it('memuat instruksi ekstraksi + perintah JSON + JSON Schema CaseSchema', () => {
    const system = buildSystemPrompt(EXTRACTION_SYSTEM_INSTRUCTION, responseFormat);
    expect(system.startsWith(EXTRACTION_SYSTEM_INSTRUCTION)).toBe(true);
    expect(system).toContain('SATU objek JSON valid');
    expect(system).toContain(JSON.stringify(CASE_EXTRACTION_JSON_SCHEMA));
  });

  it('tanpa responseFormat → instruksi sistem apa adanya', () => {
    expect(buildSystemPrompt('sistem')).toBe('sistem');
  });
});

describe('schema JSON yang dikirim mencerminkan CaseSchema', () => {
  it('setiap key `sarCaseSchema` ada di properties CASE_EXTRACTION_JSON_SCHEMA', () => {
    const properties = CASE_EXTRACTION_JSON_SCHEMA['properties'] as Record<string, unknown>;
    expect(properties).toBeDefined();
    const schemaKeys = Object.keys(sarCaseSchema.shape);
    expect(schemaKeys.length).toBeGreaterThan(0);
    for (const key of schemaKeys) {
      expect(Object.keys(properties)).toContain(key);
    }
  });

  it('schema adalah object type dengan required blok kunci (incident wajib + blok data lain dipaksa hadir)', () => {
    expect(CASE_EXTRACTION_JSON_SCHEMA['type']).toBe('object');
    // Fase C2: blok kunci dipaksa hadir agar structured output tidak
    // "melonggarkan" field yang jelas tertulis di soal (regresi PK-TAL).
    expect(CASE_EXTRACTION_JSON_SCHEMA['required']).toEqual([
      'incident', 'target', 'sarOffice', 'lkp', 'aeroDrift', 'sea', 'search', 'sru', 'meta',
    ]);
  });
});

describe('output model → JSON parse → Zod (CaseSchema)', () => {
  it('JSON PK-TAL (output model tersimulasi) lolos jalur validasi route', () => {
    const outputText = JSON.stringify(pkTalCase);
    const candidate = extractJsonCandidate(outputText);
    expect(candidate.ok).toBe(true);
    const extraction = buildCaseExtractionResult(candidate.data, {}, { model: 'Narasi', attempts: 1 });
    expect(extraction.ok).toBe(true);
    if (extraction.ok) {
      expect(extraction.case.caseTitle).toBeTruthy();
      expect(extraction.attempts).toBe(1);
    }
  });

  it('output JSON di dalam code fence juga lolos (model suka bungkus ```json)', () => {
    const outputText = '```json\n' + JSON.stringify(pkTalCase) + '\n```';
    const candidate = extractJsonCandidate(outputText);
    expect(candidate.ok).toBe(true);
    const extraction = buildCaseExtractionResult(candidate.data);
    expect(extraction.ok).toBe(true);
  });

  it('output tidak valid → detail pesan koreksi tersedia untuk retry (maks 2)', () => {
    const candidate = extractJsonCandidate(JSON.stringify({ incident: { type: 123 } }));
    expect(candidate.ok).toBe(true);
    const extraction = buildCaseExtractionResult(candidate.data);
    expect(extraction.ok).toBe(false);
    expect(Array.isArray((extraction as { detail?: string[] }).detail)).toBe(true);
    expect(((extraction as { detail?: string[] }).detail ?? []).length).toBeGreaterThan(0);
  });
});

describe('PDF PK-TAL melewati pipeline input ekstraksi', () => {
  it('processUploadedFile → part document application/pdf (mekanisme PDF TIDAK berubah)', async () => {
    const bytes = readFileSync(PDF_PK_TAL);
    expect(bytes.byteLength).toBeGreaterThan(0);
    const processed = await processUploadedFile({
      name: PDF_PK_TAL.split('/').pop() ?? 'PK-TAL.pdf',
      type: 'application/pdf',
      base64: bytes.toString('base64'),
    });
    expect(processed.type).toBe('inlineData');
    expect(processed.inlineData?.mimeType).toBe('application/pdf');
    expect(processed.inlineData?.data.length).toBeGreaterThan(0);
  });


});
