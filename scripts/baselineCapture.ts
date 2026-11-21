/**
 * TAHAP 2 — Menangkap perilaku AusSAR saat ini sebagai golden baseline.
 * Jalankan: bun scripts/baselineCapture.ts
 * Output: tests/baseline/golden/*.json (dibandingkan PERSIS oleh uji baseline).
 * Golden = perilaku SEKARANG, bukan kebenaran menurut manual.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  computeVectors, computeDrift, computeSweepEffort,
  computeAeroPatternsIntercept, computeGeometryUps, computeSync,
} from '../tests/baseline/scenarios';
import { canonical } from '../tests/baseline/helpers';

const OUT = join(process.cwd(), 'tests/baseline/golden');
mkdirSync(OUT, { recursive: true });

const groups: Record<string, () => unknown> = {
  'vectors.json': computeVectors,
  'drift.json': computeDrift,
  'sweep-effort.json': computeSweepEffort,
  'aero-patterns-intercept.json': computeAeroPatternsIntercept,
  'geometry-ups.json': computeGeometryUps,
  'sync.json': computeSync,
};

let failed = 0;
for (const [file, fn] of Object.entries(groups)) {
  try {
    const data = canonical(fn());
    writeFileSync(join(OUT, file), JSON.stringify(data, null, 2) + '\n');
    const bytes = JSON.stringify(data).length;
    console.log(`OK  ${file}  (${bytes} B)`);
  } catch (err) {
    failed++;
    console.error(`GAGAL ${file}:`, err instanceof Error ? err.message : err);
  }
}
if (failed > 0) {
  console.error(`\n${failed} grup gagal — perbaiki sebelum lanjut.`);
  process.exit(1);
}
console.log('\nSemua golden tertulis di tests/baseline/golden/');
