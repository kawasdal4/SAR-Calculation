// Sanity check math untuk partikel warna kontur + persentase survivor per
// pita (MCMap.tsx, perbaikan keenam 2026-11-25). Mirror persis formula
// contourBandIndex + distribusi bandCountBuf yang dipakai di drawParticles.

const CONTOUR_BAND_COLORS = ['#2563eb', '#0ea5e9', '#10b981', '#a3e635', '#facc15', '#fb923c', '#ef4444'];
const BAND_COUNT = CONTOUR_BAND_COLORS.length;

function contourBandIndex(d, dMax) {
  if (!(dMax > 1e-6)) return 0;
  return Math.min(BAND_COUNT - 1, Math.floor((d / dMax) * BAND_COUNT));
}

let failures = 0;
const check = (name, ok, detail) => {
  console.log(`  ${ok ? '✓' : '✗'} ${name}${detail ? ' — ' + detail : ''}`);
  if (!ok) failures++;
};

// Case 1 — pemetaan pita: monoton, selalu dalam [0, BAND_COUNT-1], d=0 → pita 0
{
  let ok = true;
  let detail = '';
  let prev = -1;
  for (let k = 0; k <= 20; k++) {
    const d = (k / 20) * 42; // dMax=42 NM
    const b = contourBandIndex(d, 42);
    if (b < 0 || b >= BAND_COUNT) ok = false;
    if (b < prev) ok = false; // tidak monoton naik
    prev = b;
  }
  check('pita monoton & dalam rentang', ok, `d=42 → pita ${contourBandIndex(42, 42)} (harus 6)`);
  check('d=0 → pita 0', contourBandIndex(0, 42) === 0);
  check('dMax=0 (awan menyatu) → semua pita 0', contourBandIndex(3, 0) === 0 && contourBandIndex(0, 0) === 0);
}

// Case 2 — distribusi persentase: jumlah partikel per pita + total 100%
{
  const N = 20000;
  const counts = new Array(BAND_COUNT).fill(0);
  const rnd = (() => {
    let s = 42;
    return () => {
      s = (s * 1103515245 + 12345) % 2147483648;
      return s / 2147483648;
    };
  })();
  // jarak eksponensial-ish (padat pusat, jarang tepi) — seperti awan partikel
  const ds = [];
  let dMax = 0;
  for (let i = 0; i < N; i++) {
    const d = -18 * Math.log(1 - rnd() * 0.999);
    ds.push(d);
    if (d > dMax) dMax = d;
  }
  for (const d of ds) counts[contourBandIndex(d, dMax)]++;
  const total = counts.reduce((a, v) => a + v, 0);
  check('semua partikel terklasifikasi', total === N, `total=${total} N=${N}`);
  const pcts = counts.map((c) => (c / N) * 100);
  const sumPct = pcts.reduce((a, v) => a + v, 0);
  check('jumlah persentase = 100%', Math.abs(sumPct - 100) < 1e-9, `sum=${sumPct.toFixed(3)}%`);
  check('pita 0 (biru, pusat) terpadat', pcts[0] === Math.max(...pcts), `p0=${pcts[0].toFixed(1)}% p6=${pcts[6].toFixed(1)}%`);
  const label = (p) => (p > 0 && p < 1 ? '<1%' : `${Math.round(p)}%`);
  console.log('  distribusi contoh:', pcts.map(label).join(' '));
  check('label <1% untuk pita kecil', label(0.4) === '<1%' && label(1.4) === '1%');
}

// Case 3 — stranded ikut dihitung: posisi stranded punya jarak & pita
{
  const ds = [2, 30, 8]; // dua berenang, satu terdampar (jarak 30 NM)
  const dMax = 30;
  const counts = new Array(BAND_COUNT).fill(0);
  for (const d of ds) counts[contourBandIndex(d, dMax)]++;
  const pctStranded = (counts[contourBandIndex(30, 30)] / ds.length) * 100;
  check('stranded terhitung dalam distribusi', Math.abs(pctStranded - 100 / 3) < 1e-9, `pita merah=${pctStranded.toFixed(1)}%`);
}

console.log(failures === 0 ? '\nSEMUA CEK LULUS ✓' : `\n${failures} CEK GAGAL ✗`);
process.exit(failures === 0 ? 0 : 1);
