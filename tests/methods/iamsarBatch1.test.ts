/**
 * BATCH 1 — uji engine App. K penuh + store terpusat v2 + MB builder.
 *
 * Kontrak yang dikunci:
 *  1. Engine ASW/AWA/TWC/WC/ADW/LW = rumus instruksi asli (golden python).
 *  2. Rantai store: ASW → WC → TWC → Datum (efektif: engine > manual;
 *     override tercatat > engine); AWA → ADW → TPE A.5 (MAP-04).
 *  3. Staleness hulu→hilir per form (proyeksi kunci).
 *  4. MB builder: vektor = nilai engine yang sama (MB = form = store).
 *  5. ADW: part B dua pass (p1 pesawat, p2 parasut tabel N-13); heading
 *     tidak diketahui → B.14 kosong + glide → TPE (tanpa bearing rekaan).
 */
import { describe, expect, test } from 'bun:test';
import { computeIamsarAsw } from '../../src/methods/iamsar/engine/aswK19';
import { computeIamsarAwa } from '../../src/methods/iamsar/engine/awaK10';
import { computeIamsarTwc } from '../../src/methods/iamsar/engine/twcK22';
import { computeIamsarWc } from '../../src/methods/iamsar/engine/wcK26';
import { computeIamsarAdwC, computeIamsarAdwPass } from '../../src/methods/iamsar/engine/adwK6';
import { computeIamsarLw } from '../../src/methods/iamsar/engine/lwK28';
import {
  addOverride,
  approveIamsarFormSnapshot,
  buildIamsarResults,
  buildDatumEngineInput,
  defaultIamsarFormStore,
  formStoreFromValues,
  iamsarFormStaleness,
  type IamsarFormStore,
} from '../../src/lib/sar/iamsarFormState';
import {
  buildIamsarAswVectors,
  buildIamsarAwaVectors,
  buildIamsarTwcVectors,
  buildIamsarDatumFVectors,
} from '../../src/lib/sar/iamsarMobo';
import { upsInverse } from '../../src/lib/sar/upsGeodesic';
import { IAMSAR_WS1_DEFAULTS } from '../../src/lib/sar/iamsarWs1State';
import { resolveTwcFieldValue } from '../../src/methods/iamsar/forms/twc';

const close = (a: number | null | undefined, b: number, tol = 1e-3) =>
  a !== null && a !== undefined && Math.abs(a - b) <= tol;

const emptyRows = (n: number) =>
  Array.from({ length: n }, () => ({ time: '', intFrom: '', intTo: '', hours: '', dir: '', spd: '', alt: '', kft: '' }));

describe('B1 — engine ASW (K-19, rumus K-20)', () => {
  const rows = [
    { time: '0600', intFrom: '0600', intTo: '1200', hours: '', dir: '250', spd: '15' },
    { time: '1200', intFrom: '1200', intTo: '1800', hours: '', dir: '290', spd: '10' },
  ];
  const result = computeIamsarAsw({ rows: [...rows, ...emptyRows(6).map((r) => ({ time: r.time, intFrom: r.intFrom, intTo: r.intTo, hours: r.hours, dir: r.dir, spd: r.spd }))], asweKts: '5', justifyOver24h: '' });

  test('jam dari interval (akhir−awal); kontribusi = jam × kecepatan', () => {
    expect(result.rows[0].hours).toBe(6);
    expect(result.rows[0].contribNm).toBe(90);
    expect(result.rows[1].contribNm).toBe(60);
    expect(result.rows[2].contribNm).toBeNull();
  });
  test('golden: D=12; E=265.8366°T; F=141.3269; ASW = E°T (F/D) kts', () => {
    expect(result.totalHours).toBe(12);
    expect(close(result.sumDirDegT, 265.836552, 1e-4)).toBe(true);
    expect(close(result.sumMagNm, 141.326855, 1e-4)).toBe(true);
    expect(close(result.aswDirDegT, 265.836552, 1e-4)).toBe(true);
    expect(close(result.aswSpeedKts, 11.777238, 1e-4)).toBe(true);
  });
  test('interval melewati tengah malam (+24); fallback isian jam manual', () => {
    const r = computeIamsarAsw({
      rows: [{ time: '', intFrom: '2300', intTo: '0100', hours: '', dir: '', spd: '' }],
      asweKts: '',
      justifyOver24h: '',
    });
    expect(r.rows[0].hours).toBe(2);
    const r2 = computeIamsarAsw({
      rows: [{ time: '', intFrom: '', intTo: '', hours: '4.5', dir: '90', spd: '10' }],
      asweKts: '',
      justifyOver24h: '',
    });
    expect(r2.rows[0].hours).toBe(4.5);
    expect(r2.rows[0].contribNm).toBe(45);
  });
  test('peringatan interval > 24 jam tanpa justifikasi (MB B.6); hilang bila dijustifikasi', () => {
    const over = computeIamsarAsw({
      rows: [{ time: '', intFrom: '', intTo: '', hours: '30', dir: '90', spd: '10' }],
      asweKts: '',
      justifyOver24h: '',
    });
    expect(over.warningOver24h).toBe(true);
    const justified = computeIamsarAsw({
      rows: [{ time: '', intFrom: '', intTo: '', hours: '30', dir: '90', spd: '10' }],
      asweKts: '',
      justifyOver24h: 'pasif permanen stabil (catatan SMC)',
    });
    expect(justified.warningOver24h).toBe(false);
  });
});

describe('B1 — engine AWA (K-10, rumus K-11)', () => {
  const rows = [
    { alt: 'FL350', intFrom: '35000', intTo: '30000', kft: '', dir: '270', spd: '50' },
    { alt: 'FL300', intFrom: '30000', intTo: '20000', kft: '', dir: '180', spd: '30' },
  ];
  const result = computeIamsarAwa({ rows: [...rows, ...emptyRows(6).map((r) => ({ alt: r.alt, intFrom: r.intFrom, intTo: r.intTo, kft: r.kft, dir: r.dir, spd: r.spd }))] });
  test('A = (atas − bawah)/1000; kontribusi = C × A', () => {
    expect(result.rows[0].kft).toBe(5);
    expect(result.rows[0].contribKtFt).toBe(250);
    expect(result.rows[1].kft).toBe(10);
    expect(result.rows[1].contribKtFt).toBe(300);
  });
  test('golden: D=15; E=219.8056°T; F=390.5125; AWA = E°T (F/D) kts', () => {
    expect(result.totalKft).toBe(15);
    expect(close(result.awaDirDegT, 219.805571, 1e-4)).toBe(true);
    expect(close(result.awaSpeedKts, 26.034166, 1e-4)).toBe(true);
  });
  test('fallback isian kft manual bila interval tidak terurai', () => {
    const r = computeIamsarAwa({ rows: [{ alt: '', intFrom: '', intTo: '', kft: '2.5', dir: '90', spd: '20' }] });
    expect(r.rows[0].kft).toBe(2.5);
    expect(r.rows[0].contribKtFt).toBe(50);
  });
});

describe('B1 — engine TWC (K-22): dua jalur tidak dijumlahkan bersamaan', () => {
  const input = {
    path: '' as const,
    observed: { dir: '110', spd: '1.5', err: '0.4' },
    components: [
      { dir: '120', spd: '1.0', err: '0.2' }, // B.1b TC
      { dir: '90', spd: '0.8', err: '0.1' }, // B.2b SC
      { dir: '180', spd: '0.5', err: '0.3' }, // B.3a WC
      { dir: '', spd: '', err: '' }, // B.4b OWC kosong
    ],
  };
  test('golden B.5: dir=120.9735°T spd=1.9431 kts; B.6=√Σe²=0.3742', () => {
    const r = computeIamsarTwc(input);
    expect(close(r.computed!.dirDegT, 120.973485, 1e-4)).toBe(true);
    expect(close(r.computed!.speedKts, 1.943101, 1e-4)).toBe(true);
    expect(close(r.computed!.errorKts, 0.374166, 1e-4)).toBe(true);
    expect(close(r.observed!.dirDegT, 110)).toBe(true);
  });
  test('pemilihan jalur = keputusan operator; fallback terdokumentasi', () => {
    expect(computeIamsarTwc({ ...input, path: 'observed' }).selected!.dirDegT).toBe(110);
    expect(computeIamsarTwc({ ...input, path: 'computed' }).selected!.dirDegT).toBeCloseTo(120.973485, 3);
    expect(computeIamsarTwc({ ...input, path: '' }).selectedPath).toBe('computed');
    const onlyObserved = computeIamsarTwc({ ...input, path: '', observed: input.observed, components: [input.components[3], input.components[3], input.components[3], input.components[3]] });
    expect(onlyObserved.selectedPath).toBe('observed');
  });
});

describe('B1 — engine WC (K-26): aturan hemisfer tercetak', () => {
  test('golden: downwind=100°T; utara → set=115°T; WC = 115°T / 0.9 kts', () => {
    const r = computeIamsarWc({ aswDirDegT: 280, aswSpeedKts: 12, driftKts: '0.9', divergenceDeg: '15', hemisphere: 'north' });
    expect(close(r.downwindDegT, 100, 1e-9)).toBe(true);
    expect(close(r.wcSetDegT, 115, 1e-9)).toBe(true);
    expect(close(r.wcDirDegT, 115, 1e-9)).toBe(true);
    expect(close(r.wcSpeedKts, 0.9)).toBe(true);
  });
  test('selatan → set = downwind − divergence', () => {
    const r = computeIamsarWc({ aswDirDegT: 280, aswSpeedKts: 12, driftKts: '0.9', divergenceDeg: '15', hemisphere: 'south' });
    expect(close(r.wcSetDegT, 85, 1e-9)).toBe(true);
  });
  test('hemisfer = keputusan operator — tidak dipilih diam-diam (penanda tampil)', () => {
    const r = computeIamsarWc({ aswDirDegT: 280, aswSpeedKts: 12, driftKts: '0.9', divergenceDeg: '15', hemisphere: '' });
    expect(r.wcSetDegT).toBeNull();
    expect(r.missingHemisphere).toBe(true);
  });
});

describe('B1 — engine ADW (K-6/K-7): dua pass + heading tidak diketahui', () => {
  const awa = { awaDirDegT: 280, awaSpeedKts: 45 };
  const start = { lat: 37.1667, lng: -65.75 };
  const p1 = computeIamsarAdwPass({
    altMaxFt: '30000', altMinFt: '5000', glideRatio: '10', tasKts: '200',
    ratedMode: 'computed', ratedManual: '', descentHeadingDegT: '90', ...awa,
    startPos: start, incidentDateTime: { date: '25 SEP', time: '2145' },
  });
  test('golden pass 1: rated=2020; td=12.3762; dg=41.2541; dd=9.2822@100; da=50.4211@91.8319', () => {
    expect(close(p1.ratedFtMin, 2020, 1e-6)).toBe(true);
    expect(close(p1.tdMin, 12.376238, 1e-4)).toBe(true);
    expect(close(p1.dgNm, 41.254125, 1e-4)).toBe(true);
    expect(close(p1.ddDirDegT, 100, 1e-9)).toBe(true);
    expect(close(p1.ddNm, 9.282178, 1e-4)).toBe(true);
    expect(close(p1.daDirDegT, 91.831913, 1e-4)).toBe(true);
    expect(close(p1.daNm, 50.421056, 1e-4)).toBe(true);
    expect(p1.headingKnown).toBe(true);
    expect(p1.endPos).not.toBeNull();
  });
  test('B.14 = proyeksi WGS-84 sepanjang da (inverse ≈ da, bearing ≈ da_dir)', () => {
    const inv = upsInverse(start, p1.endPos!);
    expect(inv.distanceNm).toBeCloseTo(p1.daNm!, 1);
    expect(inv.bearingDeg).toBeCloseTo(p1.daDirDegT!, 1);
  });
  test('heading TIDAK diketahui → B.14 kosong (tanpa bearing rekaan); dg → TPE A.5 (MAP-04)', () => {
    const p = computeIamsarAdwPass({
      altMaxFt: '10000', altMinFt: '0', glideRatio: '', tasKts: '100',
      ratedMode: 'table', ratedManual: '900', descentHeadingDegT: '', ...awa,
      startPos: start, incidentDateTime: { date: '', time: '2145' },
    });
    expect(p.headingKnown).toBe(false);
    expect(p.endPos).toBeNull();
    expect(close(p.glideUncertaintyNm, 18.518519, 1e-4)).toBe(true);
    expect(close(p.tdMin, 11.111111, 1e-4)).toBe(true);
    // da = dd saja (bukan dg digambar pada bearing rekaan)
    expect(close(p.daDirDegT, 100, 1e-9)).toBe(true);
    expect(close(p.daNm, 8.333333, 1e-4)).toBe(true);
  });
  test('part C (K-7): C.6 = Altmax−Altmin; C.10 = dp1−dp2 arah downwind; C.12 proyeksi WGS-84', () => {
    const c = computeIamsarAdwC({
      altMaxFt: '10000', altMinFt: '0', ...awa,
      dp1Nm: '30', dp2Nm: '12', startPos: start,
    });
    expect(c.altLossFt).toBe(10000);
    expect(close(c.dpDirDegT, 100, 1e-9)).toBe(true);
    expect(close(c.dpNm, 18, 1e-9)).toBe(true);
    const inv = upsInverse(start, c.endPos!);
    expect(inv.distanceNm).toBeCloseTo(18, 1);
    expect(inv.bearingDeg).toBeCloseTo(100, 1);
  });
});

describe('B1 — engine LW (K-28): entri N-2/N-3, divergensi tercetak', () => {
  test('golden: downwind=100; kiri=75 (−25), kanan=125 (+25); laju garis N2-L2; LWe 0.1', () => {
    const r = computeIamsarLw({ entryId: 'n2-aviation-4-6-person-no-drogue', aswDirDegT: 280, aswSpeedKts: 12, errSubLabel: '' });
    expect(close(r.downwindDegT, 100, 1e-9)).toBe(true);
    expect(close(r.leewaySpeedKts!, 0.5282, 1e-6)).toBe(true);
    expect(r.divergenceDeg).toBe(25);
    expect(close(r.leftDirDegT!, 75, 1e-9)).toBe(true);
    expect(close(r.rightDirDegT!, 125, 1e-9)).toBe(true);
    expect(close(r.lwErrorKts!, 0.1, 1e-9)).toBe(true);
    expect(r.windOutOfRange).toBe(false);
  });
  test('sub-kasus wajib dipilih (tanpa default diam-diam); angin di luar graf → tandai', () => {
    const sub = computeIamsarLw({ entryId: 'n2-piw-survival-suit-or-deceased', aswDirDegT: 280, aswSpeedKts: 12, errSubLabel: '' });
    expect(sub.errSubMissing).toBe(true);
    expect(sub.lwErrorKts).toBeNull();
    const chosen = computeIamsarLw({ entryId: 'n2-piw-survival-suit-or-deceased', aswDirDegT: 280, aswSpeedKts: 12, errSubLabel: 'deceased' });
    expect(close(chosen.lwErrorKts!, 0.25, 1e-9)).toBe(true);
    const out = computeIamsarLw({ entryId: 'n2-aviation-4-6-person-no-drogue', aswDirDegT: 280, aswSpeedKts: 40, errSubLabel: '' });
    expect(out.windOutOfRange).toBe(true);
    expect(out.leewaySpeedKts).toBeNull();
  });
});

// ============================================================================
// Store terpusat — rantai, efektif, override, staleness
// ============================================================================

function chainStore(): IamsarFormStore {
  const store = defaultIamsarFormStore();
  const v = store.values;
  // Data kasus Datum (golden App. Q) — kini EKSPLISIT (store tidak lagi
  // men-seed contoh kerja: guard anti-rekaan + derivasi otomatis B.14).
  v['lat'] = '37-10';
  v['lng'] = '065-45W';
  v['intervalHours'] = '18.75';
  // ASW (2 baris terisi)
  v['asw.A.1-r1-time'] = '0600';
  v['asw.A.1-r1-intFrom'] = '0600';
  v['asw.A.1-r1-intTo'] = '1200';
  v['asw.A.1-r1-dir'] = '250';
  v['asw.A.1-r1-spd'] = '15';
  v['asw.A.1-r2-time'] = '1200';
  v['asw.A.1-r2-intFrom'] = '1200';
  v['asw.A.1-r2-intTo'] = '1800';
  v['asw.A.1-r2-dir'] = '290';
  v['asw.A.1-r2-spd'] = '10';
  v['asw.B.1'] = '5';
  // WC
  v['wc.3'] = '0.9';
  v['wc.4'] = '15';
  v['wc.hemi'] = 'north';
  v['wc.7'] = '0.3';
  // TWC computed: TC + SC + WC(engine)
  v['twc.B.1b-dir'] = '120';
  v['twc.B.1b-spd'] = '1.0';
  v['twc.B.1c'] = '0.2';
  v['twc.B.2b-dir'] = '90';
  v['twc.B.2b-spd'] = '0.8';
  v['twc.B.2c'] = '0.1';
  // LW
  v['lw.entry'] = 'n2-aviation-4-6-person-no-drogue';
  return store;
}

describe('B1 — store terpusat: ASW → WC → TWC → Datum (efektif)', () => {
  const results = buildIamsarResults(chainStore());
  test('ASW engine dari baris store', () => {
    expect(close(results.asw!.aswSpeedKts!, 11.777238, 1e-4)).toBe(true);
  });
  test('WC 1 = readback ASW; B.3a TWC = WC 6 (rantai: downwind 85.8366, set 100.8366)', () => {
    expect(close(results.wc!.downwindDegT!, 85.836552, 1e-4)).toBe(true);
    expect(close(results.wc!.wcSetDegT!, 100.836552, 1e-4)).toBe(true);
    expect(close(results.twc!.computed!.dirDegT, 104.704907, 1e-4)).toBe(true);
    expect(close(results.twc!.computed!.speedKts, 2.636326, 1e-4)).toBe(true);
  });
  test('Datum D efektif = hasil TWC engine (bukan nilai manual legacy)', () => {
    const di = results.datumInput!;
    expect(di.twc.dirDegT).toBeCloseTo(104.704907, 3);
    expect(di.twc.speedKts).toBeCloseTo(2.636326, 3);
    expect(di.twc.errorKts).toBeCloseTo(0.374166, 3);
    // LW efektif dari engine (bukan legacy default 324/1.3)
    // LW efektif dari engine (rantai ASW 11.7772 kt → downwind 85.8366; bukan legacy 324/1.3)
    expect(di.lw.left.dirDegT).toBeCloseTo(60.836552, 3);
    expect(di.lw.left.speedKts).toBeCloseTo(0.518822, 3);
    expect(di.lw.right.dirDegT).toBeCloseTo(110.836552, 3);
    expect(results.datum).not.toBeNull();
  });
  test('LWe efektif dari entri leeway (0.1), bukan legacy 0.3', () => {
    expect(results.datumInput!.lw.errorKts).toBeCloseTo(0.1, 6);
  });
  test('tanpa worksheet hulu → manual legacy tetap dipakai (perilaku R1)', () => {
    const r = buildIamsarResults(formStoreFromValues({ ...IAMSAR_WS1_DEFAULTS }));
    expect(r.datumInput!.twc.dirDegT).toBe(Number(IAMSAR_WS1_DEFAULTS.twcDir));
    expect(r.datumInput!.lw.left.dirDegT).toBe(Number(IAMSAR_WS1_DEFAULTS.lwLeftDir));
  });
});

describe('B1 — override tercatat > engine (aturan b.2)', () => {
  test('override B.5 TWC menimpa nilai engine pada resolver', () => {
    let store = chainStore();
    store = addOverride(store, { key: 'twc.B.5-dir', value: '999', reason: 'SMC: koreksi arus lokal' });
    const results = buildIamsarResults(store);
    const ctx = { store, results };
    const f = IAMSAR_TWC_FORM_field('B.5-dir');
    expect(resolveTwcFieldValue(f, ctx)).toBe('999');
  });
  test('override kunci legacy D.1 menimpa engine pada input datum', () => {
    let store = chainStore();
    store = addOverride(store, { key: 'twcDir', value: '42', reason: 'SMC: keputusan operator' });
    const results = buildIamsarResults(store);
    expect(results.datumInput!.twc.dirDegT).toBe(42);
  });
});

function IAMSAR_TWC_FORM_field(id: string) {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { IAMSAR_TWC_FORM } = require('../../src/methods/iamsar/forms/twc');
  return IAMSAR_TWC_FORM.fields.find((f: { id: string }) => f.id === id)!;
}

describe('B1 — AWA → ADW → TPE A.5 (MAP-04) → Datum H', () => {
  const store = chainStore();
  const v = store.values;
  v['awa.A.1-r1-intFrom'] = '35000';
  v['awa.A.1-r1-intTo'] = '30000';
  v['awa.A.1-r1-dir'] = '270';
  v['awa.A.1-r1-spd'] = '50';
  v['awa.A.1-r2-intFrom'] = '30000';
  v['awa.A.1-r2-intTo'] = '20000';
  v['awa.A.1-r2-dir'] = '180';
  v['awa.A.1-r2-spd'] = '30';
  v['adw.A.1-time'] = '2145';
  v['adw.A.2-lat'] = '37-10';
  v['adw.A.2-lng'] = '065-45W';
  v['adw.p1.B.1'] = '30000';
  v['adw.p1.B.2'] = '5000';
  v['adw.p1.B.4'] = '10';
  v['adw.p1.B.5'] = '200';
  v['adw.p1.B.9'] = ''; // heading tidak diketahui
  v['adw.pass'] = 'p1';

  const results = buildIamsarResults(store);
  test('AWA engine dari store; B.10 ADW = readback AWA', () => {
    expect(close(results.awa!.awaDirDegT!, 219.805571, 1e-4)).toBe(true);
    expect(close(results.awa!.awaSpeedKts!, 26.034166, 1e-4)).toBe(true);
  });
  test('pass 1: heading kosong → endPos null; glide uncertainty = dg', () => {
    expect(results.adwPass1!.endPos).toBeNull();
    expect(close(results.adwPass1!.glideUncertaintyNm!, 41.254125, 1e-4)).toBe(true);
  });
  test('TPE A.5 efektif = glide distance (masuk X → H)', () => {
    expect(results.datumInput!.initial.glideDistanceNm).toBeCloseTo(41.254125, 3);
    // X membesar dibanding kasus tanpa glide
    expect(results.datum!.xNm).toBeGreaterThan(
      buildIamsarResults(formStoreFromValues({ ...IAMSAR_WS1_DEFAULTS })).datum!.xNm,
    );
  });
});

describe('B1 — staleness hulu → hilir per form', () => {
  test('perubahan ASW menandai WC/TWC/LW/Datum stale; AWA tidak terpengaruh', () => {
    let store = approveIamsarFormSnapshot(chainStore(), 'iamsar-k13-datum');
    store = approveIamsarFormSnapshot(store, 'iamsar-wc');
    store = approveIamsarFormSnapshot(store, 'iamsar-awa');
    expect(iamsarFormStaleness(store, 'iamsar-k13-datum')).toBe('snapshot');
    expect(iamsarFormStaleness(store, 'iamsar-wc')).toBe('snapshot');
    const after = { ...store, values: { ...store.values, 'asw.A.1-r1-spd': '18' } };
    expect(iamsarFormStaleness(after, 'iamsar-k13-datum')).toBe('stale'); // hulu ASW → datum
    expect(iamsarFormStaleness(after, 'iamsar-wc')).toBe('stale'); // hulu ASW → WC
    expect(iamsarFormStaleness(after, 'iamsar-awa')).toBe('snapshot'); // AWA tidak terpengaruh ASW
  });
  test('override ikut memicu stale', () => {
    let store = approveIamsarFormSnapshot(chainStore(), 'iamsar-k13-datum');
    store = addOverride(store, { key: 'twcDir', value: '42', reason: 'SMC' });
    expect(iamsarFormStaleness(store, 'iamsar-k13-datum')).toBe('stale');
  });
});

// ============================================================================
// MB builder — vektor = nilai engine yang sama (MB = form = store)
// ============================================================================

describe('B1 — MB builder: vektor identik dengan engine', () => {
  const results = buildIamsarResults(chainStore());
  const store = chainStore();
  test('ASW: rantai kontribusi (arah FROM seperti AusSAR, mag=kontribusi) + resultan E/F', () => {
    const rows = [1, 2].map((r) => ({
      time: store.values[`asw.A.1-r${r}-time`],
      dir: store.values[`asw.A.1-r${r}-dir`],
      spd: store.values[`asw.A.1-r${r}-spd`],
      contribNm: results.asw!.rows[r - 1].contribNm,
    }));
    const vectors = buildIamsarAswVectors(rows, results.asw);
    expect(vectors.length).toBe(3);
    expect(vectors[0].id).toBe('asw-obs-1');
    // Label gaya AusSAR: "Obs 1 (jam, kontribusi NM)"
    expect(vectors[0].label).toBe('Obs 1 (0600, 90.0 NM)');
    expect(vectors[0].dirDeg).toBeCloseTo(250, 6); // arah FROM — tiruan aswBoardVectors AusSAR
    expect(vectors[0].mag).toBe(90);
    const res = vectors.find((v) => v.id === 'asw-result')!;
    expect(res.dirDeg).toBeCloseTo(265.836552, 4); // E langsung (arah FROM resultan)
    expect(res.mag).toBeCloseTo(141.326855, 3);
    expect(res.label).toContain('Vector Sum');
    expect(res.label).toContain('265.8');
  });
  test('AWA: resultan = E/F dari engine', () => {
    const awa = computeIamsarAwa({
      rows: [
        { alt: '', intFrom: '35000', intTo: '30000', kft: '', dir: '270', spd: '50' },
        { alt: '', intFrom: '30000', intTo: '20000', kft: '', dir: '180', spd: '30' },
      ],
    });
    const vectors = buildIamsarAwaVectors(
      [
        { alt: '35000', dir: '270', spd: '50', contribKtFt: awa.rows[0].contribKtFt },
        { alt: '30000', dir: '180', spd: '30', contribKtFt: awa.rows[1].contribKtFt },
      ],
      awa,
    );
    // Label baris gaya AusSAR: "W1 (35k, 250.0 kts)"
    expect(vectors[0].label).toBe('W1 (35k, 250.0 kts)');
    const res = vectors.find((v) => v.id === 'awa-result')!;
    expect(res.dirDeg).toBeCloseTo(219.805571, 4); // E langsung (arah FROM resultan)
    expect(res.mag).toBeCloseTo(390.512484, 3);
  });
  test('TWC: komponen dirantai, id resultan result-b5; nilai = engine', () => {
    const vectors = buildIamsarTwcVectors(
      [
        { label: 'B.1b TC', dir: '120', spd: '1.0' },
        { label: 'B.2b SC', dir: '90', spd: '0.8' },
        { label: 'B.3a WC', dir: '180', spd: '0.5' },
      ],
      results.twc!.computed,
    );
    const res = vectors.find((v) => v.id === 'result-b5')!;
    expect(res.dirDeg).toBeCloseTo(104.704907, 4);
    expect(res.mag).toBeCloseTo(2.636326, 4);
    // id komponen TIDAK mengandung 'twc' (agar dirantai, bukan radial)
    expect(vectors[0].id.includes('twc')).toBe(false);
  });
  test('Datum F: rantai TWC→LW→resultan F.1/F.2 kiri; id TWC bebas substring twc', () => {
    const di = results.datumInput!;
    const vectors = buildIamsarDatumFVectors(
      {
        twc: { dirDegT: di.twc.dirDegT, speedKts: di.twc.speedKts },
        lwLeft: { dirDegT: di.lw.left.dirDegT, speedKts: di.lw.left.speedKts },
        lwRight: { dirDegT: di.lw.right.dirDegT, speedKts: di.lw.right.speedKts },
        drift: results.datum!.drift,
      },
      'left',
    );
    expect(vectors.map((v) => v.id)).toEqual(['d1-base-left', 'e1-lw-left', 'result-f-left']);
    expect(vectors[0].id.includes('twc')).toBe(false);
    expect(vectors[2].dirDeg).toBeCloseTo(results.datum!.drift.left.dirDegT, 6);
    expect(vectors[2].mag).toBeCloseTo(results.datum!.drift.left.speedKts, 6);
  });
});
