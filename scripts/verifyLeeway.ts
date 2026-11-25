/**
 * VERIFIKASI KURVA LEEWAY profil Monte Carlo terhadap manual IAMSAR.
 *
 * Referensi "manual": digitisasi resmi di src/methods/iamsar/leewayN.ts
 * (analisis piksel dari PDF IAMSAR 2022 Vol II milik pengguna, scripts/
 * figN23_lines.json; entri legenna VERIFIED = angka tercetak) + nilai uji
 * spesifikasi §5 (tests/montecarlo/mcLeeway.test.ts).
 *
 * Output: src/montecarlo/data/leeway_verifikasi.json — verdict per kategori
 * ('ya'/'tidak' + catatan) untuk mengisi kolom "Sesuai gambar IAMSAR?" di
 * halaman /montecarlo/verifikasi-leeway.
 *
 * Jalankan: bun scripts/verifyLeeway.ts
 */
import { writeFileSync } from 'node:fs';

import {
  LEEWAY_DATA,
  leewaySpeedKts,
  type LeewayCategory,
} from '../src/montecarlo/leeway';
import {
  IAMSAR_LEEWAY_ENTRIES,
  IAMSAR_LEEWAY_LINES,
  getIamsarLeewayEntry,
} from '../src/methods/iamsar/leewayN';

// ---------------------------------------------------------------------------
// Pemetaan id kategori MC → id entri digitisasi (sub-kasus legend dipisah)
// ---------------------------------------------------------------------------
const ID_MAP: Record<string, string> = {
  'n2-shallow-ballast-no-drogue': 'n2-shallow-ballast-no-or-unknown-drogue',
  'n2-shallow-ballast-unknown-drogue': 'n2-shallow-ballast-no-or-unknown-drogue',
  'n2-no-ballast-canopy-drogue': 'n2-no-ballast-with-canopy-and-drogue',
  'n2-piw-survival-suit': 'n2-piw-survival-suit-or-deceased',
  'n2-piw-deceased': 'n2-piw-survival-suit-or-deceased',
  'n2-piw-gear-unknown': 'n2-piw-position-gear-unknown',
  'n3-sailing-fin-keel': 'n3-sailing-fin-keel-shoal-sails-down',
  'n3-sailing-full-keel': 'n3-sailing-full-keel-deep-draft',
  'n3-surfboard': 'n3-surfboard-or-sea-kayak',
  'n3-sea-kayak': 'n3-surfboard-or-sea-kayak',
  'n3-bait-wharf-box-full': 'n3-bait-wharf-box-full',
  'n3-bait-wharf-box-unknown-loading': 'n3-bait-wharf-box-full',
  'n3-bait-wharf-box-light': 'n3-bait-wharf-box-lightly-loaded',
  'n3-coastal-fishing-vessel-125m': 'n3-coastal-fishing-vessel-12-5m',
};

const SUB_LABEL: Record<string, string> = {
  'n2-shallow-ballast-no-drogue': 'no drogue',
  'n2-shallow-ballast-unknown-drogue': 'unknown drogue',
  'n2-piw-survival-suit': 'survival suit',
  'n2-piw-deceased': 'deceased',
  'n3-surfboard': 'surfboard',
  'n3-sea-kayak': 'sea kayak',
  'n3-bait-wharf-box-full': 'full (365 kg)',
  'n3-bait-wharf-box-unknown-loading': 'unknown loading',
};

/** Toleransi pencocokan garis (kalibrasi piksel digitalisasi ±2 px ≈ ±0.002 kt/kt). */
const SLOPE_TOL = 0.002;
const INTERCEPT_TOL = 0.03;

const CHECK_WINDS = [10, 20, 30];

interface ResultRow {
  id: string;
  label: string;
  figure: string;
  verdict: 'ya' | 'tidak';
  mcLineId: string;
  refLineId: string;
  refSlope: number;
  refIntercept: number;
  divergenceOk: boolean;
  errorOk: boolean;
  lineOk: boolean;
  maxDeltaLwKt: number | null;
  lwTable: { u: number; mc: number; ref: number | null }[];
  note: string;
}

function subErrorKts(cat: LeewayCategory, entryErr: number | { label: string; leewayErrorKts: number }[]): number | null {
  if (typeof entryErr === 'number') return entryErr;
  const sub = SUB_LABEL[cat.id];
  const found = entryErr.find((s) => s.label === sub);
  return found ? found.leewayErrorKts : null;
}

const results: ResultRow[] = [];
const problems: string[] = [];

for (const cat of LEEWAY_DATA.categories) {
  const refEntry = getIamsarLeewayEntry(ID_MAP[cat.id] ?? cat.id);
  if (!refEntry) {
    problems.push(`${cat.id}: tidak ada entri digitisasi pembanding`);
    continue;
  }
  const mcLine = LEEWAY_DATA.lines.find((l) => l.id === cat.lineId);
  const refLine = IAMSAR_LEEWAY_LINES.find((l) => l.id === refEntry.lineId);
  if (!mcLine || !refLine) {
    problems.push(`${cat.id}: garis tidak ditemukan (MC ${cat.lineId} / ref ${refEntry.lineId})`);
    continue;
  }

  // --- divergensi & error (VERIFIED: angka tercetak legenda) ---
  const divergenceOk = Math.abs(cat.divergenceDeg - refEntry.divergenceDeg) < 0.5;
  const refErr = subErrorKts(cat, refEntry.leewayErrorKts);
  const errorOk = refErr !== null && Math.abs(cat.probableLeewayErrorKts - refErr) < 0.005;

  // --- garis (APPROX: baca graf; bandingkan koefisien & LW pada 10/20/30 kt) ---
  let lineOk = false;
  let maxDeltaLwKt: number | null = null;
  const lwTable: ResultRow['lwTable'] = [];
  if (mcLine.kind === 'table') {
    // garis tabel MC: bandingkan titik tabel terhadap formula garis digitisasi
    lineOk = Math.abs((mcLine.table!.lw[0] - (refLine.slope * mcLine.table!.u[0] + refLine.interceptKts))) < 0.02;
    for (let i = 0; i < mcLine.table!.u.length; i++) {
      const u = mcLine.table!.u[i];
      const mc = mcLine.table!.lw[i];
      const ref = refLine.slope * u + refLine.interceptKts;
      lwTable.push({ u, mc, ref });
      const d = Math.abs(mc - ref);
      if (maxDeltaLwKt === null || d > maxDeltaLwKt) maxDeltaLwKt = d;
    }
    lineOk = (maxDeltaLwKt ?? 1) < 0.02;
  } else {
    const dSlope = Math.abs((mcLine.a ?? 0) - refLine.slope);
    const dIntercept = Math.abs((mcLine.b ?? 0) - refLine.interceptKts);
    for (const u of CHECK_WINDS) {
      const mc = leewaySpeedKts(cat.id, u).speedKts;
      const ref = refLine.slope * u + refLine.interceptKts;
      lwTable.push({ u, mc, ref });
      const d = Math.abs(mc - ref);
      if (maxDeltaLwKt === null || d > maxDeltaLwKt) maxDeltaLwKt = d;
    }
    lineOk = dSlope <= SLOPE_TOL && dIntercept <= INTERCEPT_TOL && (maxDeltaLwKt ?? 1) < 0.05;
  }

  const verdict: 'ya' | 'tidak' = divergenceOk && errorOk && lineOk ? 'ya' : 'tidak';

  const notes: string[] = [];
  notes.push(`garis MC ${cat.lineId} = digitisasi ${refLine.id} (a·u+b: ${refLine.slope}/${refLine.interceptKts})`);
  if (!divergenceOk) notes.push(`divergensi MC ±${cat.divergenceDeg}° ≠ cetak ±${refEntry.divergenceDeg}°`);
  if (!errorOk) notes.push(`error MC ${cat.probableLeewayErrorKts} ≠ cetak ${refErr}`);
  if (!lineOk) {
    notes.push(
      `garis menyimpang: MC ${mcLine.a}/${mcLine.b} vs digitalisasi ${refLine.slope}/${refLine.interceptKts}` +
        ` (ΔLW maks ${maxDeltaLwKt?.toFixed(3)} kt @ ${CHECK_WINDS.join('/')})`,
    );
  }
  if (refLine.uncertain) notes.push('garis digitalisasi sendiri berlabel uncertain (dash sparse di manual)');

  results.push({
    id: cat.id,
    label: cat.label,
    figure: cat.figure,
    verdict,
    mcLineId: cat.lineId,
    refLineId: refLine.id,
    refSlope: refLine.slope,
    refIntercept: refLine.interceptKts,
    divergenceOk,
    errorOk,
    lineOk,
    maxDeltaLwKt,
    lwTable,
    note: notes.join('; '),
  });
}

const ya = results.filter((r) => r.verdict === 'ya').length;
const tidak = results.filter((r) => r.verdict === 'tidak').length;

const out = {
  meta: {
    generated_at: new Date().toISOString().slice(0, 10),
    metode:
      'Pencocokan otomatis (scripts/verifyLeeway.ts): kategori rekonstruksi MC (leeway_iamsar2022.json) vs digitisasi resmi manual (src/methods/iamsar/leewayN.ts — PDF IAMSAR 2022 Vol II, analisis piksel) + nilai uji spesifikasi §5. Divergensi & probable leeway error = angka TERcetak legenda (VERIFIED). Toleransi garis: Δslope ≤ 0.002, Δintercept ≤ 0.03, ΔLW(10/20/30 kt) < 0.05 kt.',
    aturan_kink:
      'Di bawah 6 kt MC memakai interpolasi lurus ke nol (keputusan §3.3) — graf manual tidak menggambar < ~6 kt, jadi pembandingan garis memakai 10/20/30 kt.',
    ringkasan: `${ya} ya / ${tidak} tidak dari ${results.length} kategori`,
    masalah_pemetaan: problems,
  },
  results,
};

const outPath = new URL('../src/montecarlo/data/leeway_verifikasi.json', import.meta.url);
writeFileSync(outPath, JSON.stringify(out, null, 1) + '\n');

console.log(`Selesai: ${ya} ya / ${tidak} tidak dari ${results.length} kategori`);
for (const p of problems) console.log(`  ! ${p}`);
for (const r of results.filter((x) => x.verdict === 'tidak')) {
  console.log(`  TIDAK: ${r.id} — ${r.note}`);
}
if (problems.length > 0) process.exit(1);
