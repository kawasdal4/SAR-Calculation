/**
 * BATCH 4 — evaluasi kumulatif multi-pencarian (POSc antar-hari, L-28
 * berantai + pembaruan peta probabilitas per sub-area).
 *
 * Kontrak yang dikunci (golden python scripts/batch4_golden.py):
 *  1. Engine chain: POS(k) = POCt-old − POCt-new (baris 15 L-28);
 *     POSc(k) kumulatif (baris 16); POSc final & POC total akhir.
 *  2. Kronologi antar hari TERCATAT (POCt-old(k) ≠ POCt-new(k−1) → mismatch,
 *     tanpa penimpaan); POCt-new > POCt-old → defect; POSc putus (null).
 *  3. Peta probabilitas per sub-area (§4.6.16): POCnew = (1−POD)×POCold;
 *     hari k+1 memakai distribusi hasil hari k; Σ peta vs POCt-new →
 *     mapMismatch; kolom tanpa POD → POC tetap (`unchanged`); distribusi
 *     kosong = peta tidak aktif (tanpa default diam-diam); Σ ≠ 100% → defect.
 *  4. Feed L-28: precedensi override tercatat > feed > manual (aturan b.2);
 *     engine ev memakai feed yang sama (layar = ekspor, B.10).
 *  5. Store: `ev.chain.*` terbaca buildIamsarResults (evChain); staleness
 *     'iamsar-eval' mencakup kunci chain; field registry L-28 TIDAK berubah.
 */
import { describe, expect, test } from 'bun:test';
import { computeIamsarPoscChain } from '../../src/methods/iamsar/engine/evPoscChain';
import { computePodNormal } from '../../src/methods/iamsar/podEffort';
import { resolveL28FieldValue } from '../../src/methods/iamsar/forms/lResolvers';
import { IAMSAR_L28_FORM } from '../../src/methods/iamsar/forms/l28';
import {
  addOverride,
  approveIamsarFormSnapshot,
  buildIamsarResults,
  defaultIamsarFormStore,
  formStoreFromValues,
  iamsarFormStaleness,
} from '../../src/lib/sar/iamsarFormState';
import type { IamsarFormStore } from '../../src/lib/sar/iamsarFormState';

const close = (a: number | null | undefined, b: number, tol = 1e-3) =>
  a !== null && a !== undefined && Math.abs(a - b) <= tol;

const POD_C972 = computePodNormal(0.972); // golden L-28 kolom 1 (C = 0.972, P)
const POD_C7 = computePodNormal(0.7); // golden L-28 kolom 2 (C = 0.7, P)

/** Store chain dasar (golden python A/B) — bisa dimodifikasi per test. */
function chainStore(): IamsarFormStore {
  const store = defaultIamsarFormStore();
  const v = store.values;
  v['ev.chain.count'] = '3';
  v['ev.chain.n1.label'] = 'Hari 1';
  v['ev.chain.n1.pocOld'] = '0.85';
  v['ev.chain.n1.pocNew'] = '0.30';
  v['ev.chain.n2.label'] = 'Hari 2';
  v['ev.chain.n2.pocOld'] = '0.30';
  v['ev.chain.n2.pocNew'] = '0.12';
  v['ev.chain.n3.label'] = 'Hari 3';
  v['ev.chain.n3.pocOld'] = '0.12';
  v['ev.chain.n3.pocNew'] = '0.05';
  return store;
}

describe('B4 — engine chain POSc (baris 15/16 L-28, golden python)', () => {
  const chain = computeIamsarPoscChain({
    searches: [
      { label: 'Hari 1', pocOld: '0.85', pocNew: '0.30' },
      { label: 'Hari 2', pocOld: '0.30', pocNew: '0.12' },
      { label: 'Hari 3', pocOld: '0.12', pocNew: '0.05' },
    ],
    initialDistPercent: [],
  });
  test('POS per pencarian; POSc kumulatif; final 0.80', () => {
    expect(close(chain.searches[0].pos, 0.55, 1e-9)).toBe(true);
    expect(close(chain.searches[0].posc, 0.55, 1e-9)).toBe(true);
    expect(close(chain.searches[1].pos, 0.18, 1e-9)).toBe(true);
    expect(close(chain.searches[1].posc, 0.73, 1e-9)).toBe(true);
    expect(close(chain.searches[2].pos, 0.07, 1e-9)).toBe(true);
    expect(close(chain.searches[2].posc, 0.80, 1e-9)).toBe(true);
    expect(close(chain.poscFinal!, 0.8, 1e-9)).toBe(true);
    expect(close(chain.pocTotalFinal!, 0.05, 1e-9)).toBe(true);
    expect(chain.chainValid).toBe(true);
    expect(chain.chronologyMismatches).toEqual([]);
  });
  test('tanpa pencarian → chain kosong tanpa nilai karangan', () => {
    const empty = computeIamsarPoscChain({ searches: [], initialDistPercent: [] });
    expect(empty.searches).toEqual([]);
    expect(empty.poscFinal).toBeNull();
    expect(empty.chainValid).toBe(false);
  });
  test('POCt-new > POCt-old → defect; POSc putus (null) sampai akhir', () => {
    const broken = computeIamsarPoscChain({
      searches: [
        { pocOld: '0.85', pocNew: '0.30' },
        { pocOld: '0.35', pocNew: '0.40' }, // defect + kronologi putus
        { pocOld: '0.40', pocNew: '0.20' },
      ],
      initialDistPercent: [],
    });
    expect(broken.searches[0].valid).toBe(true);
    expect(broken.searches[1].valid).toBe(false);
    expect(broken.searches[1].defects).toContain('POCt-new > POCt-old');
    expect(broken.searches[1].pos).toBeNull();
    expect(broken.searches[2].posc).toBeNull();
    expect(broken.poscFinal).toBeNull();
    expect(broken.chronologyMismatches).toEqual(['n2: POCt-old 0.35 ≠ POCt-new n1 0.3']);
    expect(broken.chainValid).toBe(false);
  });
  test('POC di luar 0..1 → penolakan jujur', () => {
    const bad = computeIamsarPoscChain({
      searches: [{ pocOld: '1.20', pocNew: '0.30' }],
      initialDistPercent: [],
    });
    expect(bad.searches[0].defects).toContain('POC tidak valid / di luar 0..1');
    expect(bad.searches[0].pos).toBeNull();
  });
});

describe('B4 — peta probabilitas per sub-area (§4.6.16, golden python)', () => {
  // Hari 1: dist c1 60% / c2 40%, pocOld 0.85, POD L-28 golden (C 0.972 & 0.7)
  const pod1 = [POD_C972, POD_C7, null, null, null];
  const hari1 = computeIamsarPoscChain({
    searches: [{ label: 'Hari 1', pocOld: '0.85', pocNew: '0.30', podByColumn: pod1 }],
    initialDistPercent: ['60', '40', '', '', ''],
  });
  test('distIn = POCt-old × distribusi; distOut = (1−POD)×POCold (golden B)', () => {
    const m = hari1.searches[0].map!;
    expect(close(m.distIn[0]!, 0.51, 1e-9)).toBe(true);
    expect(close(m.distIn[1]!, 0.34, 1e-9)).toBe(true);
    expect(close(m.distOut[0]!, 0.19294607, 1e-5)).toBe(true);
    expect(close(m.distOut[1]!, 0.168839, 1e-5)).toBe(true);
    expect(m.unchanged).toEqual([3, 4, 5]);
    expect(close(m.totalOut!, 0.36178507, 1e-5)).toBe(true);
    // Σ peta 0.3618 ≠ POCt-new 0.30 → mismatch TERCATAT (tanpa penimpaan)
    expect(m.mapMismatch).toBe(true);
    expect(hari1.mapMismatch).toBe(true);
    // POS total level tetap dari baris 15 (0.85 − 0.30)
    expect(close(hari1.searches[0].pos!, 0.55, 1e-9)).toBe(true);
  });
  test('hari 2 berantai: distIn = distOut hari 1 (golden C); cocok → tanpa mismatch', () => {
    const chain = computeIamsarPoscChain({
      searches: [
        { label: 'Hari 1', pocOld: '0.85', pocNew: '0.36178507', podByColumn: pod1 },
        {
          label: 'Hari 2',
          pocOld: '0.36178507',
          pocNew: '0.18567252',
          podByColumn: [computePodNormal(0.5), computePodNormal(0.9), null, null, null],
        },
      ],
      initialDistPercent: ['60', '40', '', '', ''],
    });
    const m1 = chain.searches[0].map!;
    const m2 = chain.searches[1].map!;
    expect(close(m2.distIn[0]!, m1.distOut[0]!, 1e-12)).toBe(true);
    expect(close(m2.distOut[0]!, 0.11702771, 1e-5)).toBe(true);
    expect(close(m2.distOut[1]!, 0.06864482, 1e-5)).toBe(true);
    expect(close(m2.totalOut!, 0.18567252, 1e-5)).toBe(true);
    expect(m2.mapMismatch).toBe(false);
    expect(chain.mapMismatch).toBe(false);
    // POSc dua hari dari peta: 0.48821493 + 0.17611255 = 0.66432748
    expect(close(chain.searches[1].posc!, 0.66432748, 1e-5)).toBe(true);
    expect(chain.chainValid).toBe(true);
  });
  test('kolom tidak dicari hari itu → POC tetap (golden D, aturan tercatat)', () => {
    const keep = computeIamsarPoscChain({
      searches: [
        { pocOld: '0.85', pocNew: '0.36178507', podByColumn: pod1 },
        { pocOld: '0.36178507', pocNew: '', podByColumn: [computePodNormal(0.5), null, null, null, null] },
      ],
      initialDistPercent: ['60', '40', '', '', ''],
    });
    const m2 = keep.searches[1].map!;
    expect(m2.unchanged).toEqual([2, 3, 4, 5]);
    expect(close(m2.distOut[1]!, 0.168839, 1e-5)).toBe(true);
    expect(close(m2.totalOut!, 0.28586671, 1e-5)).toBe(true);
  });
  test('distribusi kosong → peta tidak aktif (tanpa defect); Σ ≠ 100% → defect', () => {
    const noDist = computeIamsarPoscChain({
      searches: [{ pocOld: '0.85', pocNew: '0.30' }],
      initialDistPercent: ['', '', '', '', ''],
    });
    expect(noDist.searches[0].map).toBeNull();
    expect(noDist.searches[0].defects).toEqual([]);
    const badSum = computeIamsarPoscChain({
      searches: [{ pocOld: '0.85', pocNew: '0.30' }],
      initialDistPercent: ['60', '30', '', '', ''],
    });
    expect(badSum.searches[0].mapDefects[0]).toContain('≠ 100% (Σ = 90%)');
    expect(badSum.searches[0].map).toBeNull();
    expect(badSum.searches[0].valid).toBe(true); // defect peta tidak memblokir POSc
    const badVal = computeIamsarPoscChain({
      searches: [{ pocOld: '0.85', pocNew: '0.30' }],
      initialDistPercent: ['60', 'x', '', '', ''],
    });
    expect(badVal.searches[0].mapDefects[0]).toContain('tidak valid');
    const noPocOld = computeIamsarPoscChain({
      searches: [{ pocOld: '1.20', pocNew: '' }],
      initialDistPercent: ['60', '40', '', '', ''],
    });
    expect(noPocOld.searches[0].mapDefects[0]).toContain('memerlukan POCt-old valid');
  });
});

describe('B4 — store & feed L-28 (precedensi override > feed > manual)', () => {
  test('buildIamsarResults membaca ev.chain.* → evChain golden', () => {
    const results = buildIamsarResults(chainStore());
    expect(results.evChain!.searches.length).toBe(3);
    expect(close(results.evChain!.poscFinal!, 0.8, 1e-9)).toBe(true);
    expect(results.evChain!.chainValid).toBe(true);
  });

  test('feed ya + aktif n2 → engine L-28 memakai pocOld/prevPosc chain (layar = ekspor)', () => {
    const store = chainStore();
    store.values['ev.chain.feed'] = 'ya';
    store.values['ev.chain.active'] = '2';
    store.values['ev.pocNew'] = '0.12';
    const results = buildIamsarResults(store);
    expect(close(results.ev!.pocOld!, 0.30, 1e-9)).toBe(true);
    expect(close(results.ev!.pos!, 0.18, 1e-9)).toBe(true);
    expect(close(results.ev!.posc!, 0.73, 1e-9)).toBe(true);
    // resolver baris 6 → string mentah chain; baris 16 → POSc 0.730
    const field6 = IAMSAR_L28_FORM.fields.find((f) => f.id === '6-poc-old')!;
    const field16 = IAMSAR_L28_FORM.fields.find((f) => f.id === '16-posc')!;
    const ctx = { store, results };
    expect(resolveL28FieldValue(field6, ctx)).toBe('0.30');
    expect(resolveL28FieldValue(field16, ctx)).toBe('0.730');
  });

  test('feed aktif n1 → prevPosc 0.000 (pencarian pertama)', () => {
    const store = chainStore();
    store.values['ev.chain.feed'] = 'ya';
    store.values['ev.chain.active'] = '1';
    store.values['ev.pocNew'] = '0.30';
    const results = buildIamsarResults(store);
    expect(close(results.ev!.posc!, 0.55, 1e-9)).toBe(true);
    const field6 = IAMSAR_L28_FORM.fields.find((f) => f.id === '6-poc-old')!;
    expect(resolveL28FieldValue(field6, { store, results })).toBe('0.85');
  });

  test('override tercatat menang atas feed (aturan b.2) — resolver & engine konsisten', () => {
    let store = chainStore();
    store.values['ev.chain.feed'] = 'ya';
    store.values['ev.chain.active'] = '2';
    store.values['ev.pocNew'] = '0.12';
    store = addOverride(store, { key: 'ev.pocOld', value: '0.42', reason: 'uji b.2' });
    const results = buildIamsarResults(store);
    expect(close(results.ev!.pocOld!, 0.42, 1e-9)).toBe(true);
    const field6 = IAMSAR_L28_FORM.fields.find((f) => f.id === '6-poc-old')!;
    expect(resolveL28FieldValue(field6, { store, results })).toBe('0.42');
  });

  test('feed tidak (manual) → perilaku Batch 2 dipertahankan (tanpa regresi)', () => {
    const store = chainStore();
    store.values['ev.pocOld'] = '0.50';
    store.values['ev.prevPosc'] = '0.10';
    store.values['ev.pocNew'] = '0.20';
    const results = buildIamsarResults(store);
    expect(close(results.ev!.pocOld!, 0.5, 1e-9)).toBe(true);
    expect(close(results.ev!.posc!, 0.40, 1e-9)).toBe(true);
    const field6 = IAMSAR_L28_FORM.fields.find((f) => f.id === '6-poc-old')!;
    expect(resolveL28FieldValue(field6, { store, results })).toBe('0.50');
  });

  test('feed ya tanpa pencarian aktif valid → jatuh ke manual (tanpa karangan)', () => {
    const store = chainStore();
    store.values['ev.chain.feed'] = 'ya';
    store.values['ev.chain.active'] = '9'; // di luar chain (3 pencarian)
    store.values['ev.pocOld'] = '0.44';
    const results = buildIamsarResults(store);
    const field6 = IAMSAR_L28_FORM.fields.find((f) => f.id === '6-poc-old')!;
    expect(resolveL28FieldValue(field6, { store, results })).toBe('0.44');
  });
});

describe('B4 — staleness & registry', () => {
  test('snapshot iamsar-eval mencakup kunci chain; perubahan chain → STALE', () => {
    const store = approveIamsarFormSnapshot(chainStore(), 'iamsar-eval');
    expect(iamsarFormStaleness(store, 'iamsar-eval')).toBe('snapshot');
    const after = { ...store, values: { ...store.values, 'ev.chain.n2.pocNew': '0.13' } };
    expect(iamsarFormStaleness(after, 'iamsar-eval')).toBe('stale');
  });
  test('registry L-28 TIDAK berubah (45 field, 10 lingkaran) — chain di panel, bukan halaman asli', () => {
    expect(IAMSAR_L28_FORM.fields.length).toBe(45);
    expect(IAMSAR_L28_FORM.circles?.length).toBe(10);
  });
  test('store tanpa chain → evChain kosong (kompat Batch 1-3)', () => {
    const results = buildIamsarResults(formStoreFromValues({}));
    expect(results.evChain!.searches).toEqual([]);
    expect(results.evChain!.poscFinal).toBeNull();
  });
});
