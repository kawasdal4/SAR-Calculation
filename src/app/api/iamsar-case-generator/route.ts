import { NextRequest, NextResponse } from 'next/server';
import {
  generateIamsarCase,
  buildIamsarApplyPlan,
  buildIamsarNaskah,
  checkIamsarPlanCompleteness,
  describeIamsarGeneratorCapabilities,
  IAMSAR_SCENARIO_TYPES,
  IAMSAR_GEN_STYLES,
  IAMSAR_GEN_DIFFICULTIES,
  type GenerateIamsarCaseParams,
  type IamsarGenStyle,
  type IamsarGenDifficulty,
} from '@/lib/sar/iamsarCaseGenerator';
import { getSession, unauthorized } from '@/lib/auth';

/** GET /api/iamsar-case-generator — kapabilitas generator profil IAMSAR
 *  (skenario 3, gaya naskah 3, kesulitan, interval datum, bank) untuk form UI. */
export async function GET(req: NextRequest) {
  if (!getSession(req)) return unauthorized();
  try {
    return NextResponse.json(describeIamsarGeneratorCapabilities());
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}

/** POST /api/iamsar-case-generator — generate soal versi IAMSAR deterministik
 *  ber-seed (tanpa LLM): kasus + naskah bergaya + rencana isian worksheet
 *  (storeKey registry form asli IAMSAR) + kelengkapan data + peringatan.
 *  Pemisahan profil §5b: TIDAK menyentuh generator/route AusSAR. */
export async function POST(req: NextRequest) {
  if (!getSession(req)) return unauthorized();
  try {
    const body = (await req.json()) as Partial<GenerateIamsarCaseParams> & {
      style?: string;
    };

    if (!body.seed || typeof body.seed !== 'string') {
      return NextResponse.json({ error: 'seed wajib diisi (string apa pun).' }, { status: 400 });
    }
    if (!IAMSAR_SCENARIO_TYPES.includes(body.scenarioType as (typeof IAMSAR_SCENARIO_TYPES)[number])) {
      return NextResponse.json({ error: `scenarioType harus salah satu dari: ${IAMSAR_SCENARIO_TYPES.join(', ')}.` }, { status: 400 });
    }
    const difficulty = (body.difficulty ?? 'sedang') as IamsarGenDifficulty;
    if (!IAMSAR_GEN_DIFFICULTIES.includes(difficulty)) {
      return NextResponse.json({ error: 'difficulty harus mudah/sedang/sulit.' }, { status: 400 });
    }
    const style = (body.style ?? 'ujian') as IamsarGenStyle;
    if (!IAMSAR_GEN_STYLES.includes(style)) {
      return NextResponse.json({ error: `style harus salah satu dari: ${IAMSAR_GEN_STYLES.join(', ')}.` }, { status: 400 });
    }

    const result = generateIamsarCase({
      seed: body.seed,
      scenarioType: body.scenarioType as GenerateIamsarCaseParams['scenarioType'],
      difficulty,
      ...(body.datumIntervalH !== undefined ? { datumIntervalH: Number(body.datumIntervalH) } : {}),
      ...(body.incidentDateISO ? { incidentDateISO: String(body.incidentDateISO) } : {}),
    });
    const applyPlan = buildIamsarApplyPlan(result.case);
    const completeness = checkIamsarPlanCompleteness(result.case);
    const naskah = buildIamsarNaskah(result.case, style);

    return NextResponse.json({
      case: result.case,
      naskah,
      applyPlan,
      completeness,
      warnings: result.warnings,
      resolvedKnobs: result.resolvedKnobs,
      params: result.case.params,
    });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 });
  }
}
