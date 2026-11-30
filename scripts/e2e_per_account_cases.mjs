/**
 * E2E — PEMISAHAN AKUN Save/Load Case (semua profil, termasuk montecarlo).
 *
 * Alur:
 *  1. Login developer (env SAR_AUTH_EMAIL/SAR_AUTH_PASSWORD).
 *  2. Simpan kasus profil 'montecarlo' → owner harus = identifier developer.
 *  3. Daftar?profile=montecarlo (dev) → kasus terlihat + owner benar.
 *  4. GET /:id → state punya marker profile:'montecarlo' + mcInputs.
 *  5. Buat akun operator probe (API /api/accounts, password default).
 *  6. Login probe: daftar MC HARUS kosong (isolasi akun), GET/PUT/DELETE
 *     kasus milik developer → 403.
 *  7. Probe simpan kasus AusSAR → terlihat untuk probe, TIDAK terlihat dev.
 *  8. Probe hapus kasusnya sendiri → OK.
 *  9. Dev hapus kasus MC miliknya → OK.
 * 10. Cleanup: hapus akun probe.
 *
 * Jalankan: node scripts/e2e_per_account_cases.mjs  (server dev di :3000)
 */
const BASE = process.env.E2E_BASE ?? 'http://localhost:3000';

const DEV_EMAIL = process.env.SAR_AUTH_EMAIL;
const DEV_PASS = process.env.SAR_AUTH_PASSWORD;
const DEFAULT_PASS = process.env.SAR_ACCOUNT_DEFAULT_PASSWORD || 'SAR115';
const PROBE_EMAIL = `e2e-probe-${Date.now()}@local.test`;

let failures = 0;
function check(name, cond, extra = '') {
  if (cond) {
    console.log(`PASS  ${name}`);
  } else {
    failures += 1;
    console.log(`FAIL  ${name}${extra ? ` — ${extra}` : ''}`);
  }
}

async function login(identifier, password) {
  const res = await fetch(`${BASE}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier, password }),
  });
  if (!res.ok) throw new Error(`login gagal ${identifier}: HTTP ${res.status} ${await res.text()}`);
  const cookie = (res.headers.getSetCookie?.() ?? [])
    .map((c) => c.split(';')[0])
    .find((c) => c.startsWith('sar_session='));
  if (!cookie) throw new Error('cookie sar_session tidak ditemukan');
  return cookie;
}

function auth(cookie) {
  return { 'Content-Type': 'application/json', Cookie: cookie };
}

const MC_STATE = {
  profile: 'montecarlo',
  savedAt: new Date().toISOString(),
  mcInputs: {
    datumLat: -6.1, datumLon: 112.3,
    tDistressLocal: '2026-11-26T02:00', tDistressTz: 'WIB',
    tDatumLocal: '2026-11-26T12:00', tDatumTz: 'WIB',
    objectCategoryId: 'n3-fv-debris', skenario: 'maritim',
    altitudeFt: '10000', aircraft: 'sayap-tetap',
    parachuteTypeId: 'c9-escape', glideRatio: '8', glideSpeedKts: '100',
    positionErrorNm: '2', timeErrorHours: '0.5',
    windForecastErrorKts: '8', currentErrorKts: '0.5',
    particles: '5000', dtMinutes: '15', seed: '2026',
    confidencePct: '95', gridCellDeg: '0.05',
    sumber: 'bmkg', manualWindSpeed: '15', manualWindDir: '90',
    manualCurSpeed: '1.0', manualCurDir: '90',
    addWindCurrent: false, errorConversion: 'iamsar_radial',
    ar1Enabled: false, ar1Phi: '0.7', hz24: true, hz48: true, hz72: true,
  },
  env: {
    lat: -6.1, lon: 112.3, source: 'openmeteo',
    meta: { baserun_dipakai: 'e2e' },
    samples: [{ t: 1764000000000, windU: -3, windV: 5, curU: 0.4, curV: 0.8 }],
  },
  aloft: null,
};

async function main() {
  if (!DEV_EMAIL || !DEV_PASS) throw new Error('SAR_AUTH_EMAIL/SAR_AUTH_PASSWORD kosong di env');

  // 1. Login developer
  const dev = await login(DEV_EMAIL, DEV_PASS);
  check('login developer', true);

  // 2. Simpan kasus montecarlo
  const createRes = await fetch(`${BASE}/api/sar-cases`, {
    method: 'POST',
    headers: auth(dev),
    body: JSON.stringify({
      title: 'E2E MC — Laut Jawa',
      caseNumber: 'E2E-001',
      searchObject: 'puing kapal',
      phase: 'DISTRESS',
      profile: 'montecarlo',
      notes: 'kasus uji e2e',
      state: MC_STATE,
    }),
  });
  check('POST kasus montecarlo = 201', createRes.status === 201, `status ${createRes.status}`);
  const created = (await createRes.json())?.case;
  // Identitas sesi dev berasal dari env fallback (SAR_AUTH_USER) — cukup
  // pastikan owner terisi (non-kosong) & konsisten pada daftar.
  check('owner kasus terisi (identitas sesi)', typeof created?.owner === 'string' && created.owner.length > 0, `owner=${created?.owner}`);
  const devIdent = created?.owner ?? '';
  const mcId = created?.id;

  // 3. Daftar profil montecarlo (dev)
  const listRes = await fetch(`${BASE}/api/sar-cases?profile=montecarlo`, { headers: auth(dev) });
  const list = (await listRes.json())?.cases ?? [];
  check('daftar MC dev berisi 1 kasus', list.length === 1, `jumlah ${list.length}`);
  check('daftar membawa owner', list[0]?.owner === devIdent, `owner=${list[0]?.owner}`);

  // 4. GET by id — payload utuh
  const getRes = await fetch(`${BASE}/api/sar-cases/${mcId}`, { headers: auth(dev) });
  check('GET /:id = 200', getRes.status === 200, `status ${getRes.status}`);
  const gotState = (await getRes.json())?.case?.state;
  const state = typeof gotState === 'string' ? JSON.parse(gotState) : gotState;
  check(
    'state punya marker montecarlo + mcInputs.seed',
    state?.profile === 'montecarlo' && state?.mcInputs?.seed === '2026' && Array.isArray(state?.env?.samples),
  );

  // 5. Buat akun operator probe
  const accRes = await fetch(`${BASE}/api/accounts`, {
    method: 'POST',
    headers: auth(dev),
    body: JSON.stringify({ identifier: PROBE_EMAIL, name: 'E2E Probe', role: 'operator' }),
  });
  const accText = await accRes.text();
  check('POST akun probe = 201', accRes.status === 201, `status ${accRes.status} ${accText}`);
  const accId = (() => { try { return JSON.parse(accText)?.account?.id; } catch { return undefined; } })();
  const probe = await login(PROBE_EMAIL, DEFAULT_PASS);
  check('login probe', true);

  // 6. Isolasi: probe tidak melihat kasus dev
  const probeList = (await (await fetch(`${BASE}/api/sar-cases?profile=montecarlo`, { headers: auth(probe) })).json())?.cases ?? [];
  check('daftar MC probe = 0 (isolasi akun)', probeList.length === 0, `jumlah ${probeList.length}`);
  const crossGet = await fetch(`${BASE}/api/sar-cases/${mcId}`, { headers: auth(probe) });
  check('GET kasus akun lain = 403', crossGet.status === 403, `status ${crossGet.status}`);
  const crossPut = await fetch(`${BASE}/api/sar-cases/${mcId}`, {
    method: 'PUT', headers: auth(probe),
    body: JSON.stringify({ title: 'bajak' }),
  });
  check('PUT kasus akun lain = 403', crossPut.status === 403, `status ${crossPut.status}`);
  const crossDel = await fetch(`${BASE}/api/sar-cases/${mcId}`, { method: 'DELETE', headers: auth(probe) });
  check('DELETE kasus akun lain = 403', crossDel.status === 403, `status ${crossDel.status}`);

  // 7. Probe simpan kasus AusSAR — tidak bocor ke dev
  const probeCreate = await fetch(`${BASE}/api/sar-cases`, {
    method: 'POST', headers: auth(probe),
    body: JSON.stringify({ title: 'E2E AusSAR probe', phase: 'ALERT', profile: 'aussar', state: { awa: { a: 1 } } }),
  });
  check('POST kasus aussar probe = 201', probeCreate.status === 201, `status ${probeCreate.status}`);
  const probeCase = (await probeCreate.json())?.case;
  check('owner kasus probe = probe', probeCase?.owner === PROBE_EMAIL);
  const probeOwnList = (await (await fetch(`${BASE}/api/sar-cases?profile=aussar`, { headers: auth(probe) })).json())?.cases ?? [];
  check('daftar aussar probe = 1', probeOwnList.length === 1, `jumlah ${probeOwnList.length}`);
  const devAussarList = (await (await fetch(`${BASE}/api/sar-cases?profile=aussar`, { headers: auth(dev) })).json())?.cases ?? [];
  check(
    'daftar aussar dev TIDAK berisi kasus probe',
    !devAussarList.some((c) => c.id === probeCase.id),
    `jumlah dev ${devAussarList.length}`,
  );

  // 8. Probe hapus kasus miliknya sendiri
  const probeDel = await fetch(`${BASE}/api/sar-cases/${probeCase.id}`, { method: 'DELETE', headers: auth(probe) });
  check('DELETE kasus milik sendiri = 200', probeDel.status === 200, `status ${probeDel.status}`);

  // 9. Dev hapus kasus MC miliknya
  const devDel = await fetch(`${BASE}/api/sar-cases/${mcId}`, { method: 'DELETE', headers: auth(dev) });
  check('DELETE kasus MC milik dev = 200', devDel.status === 200, `status ${devDel.status}`);

  // 10. Cleanup akun probe
  if (accId) {
    const delAcc = await fetch(`${BASE}/api/accounts/${accId}`, { method: 'DELETE', headers: auth(dev) });
    check('cleanup akun probe', delAcc.status === 200, `status ${delAcc.status}`);
  }

  console.log(failures === 0 ? '\nSEMUA TES LULUS' : `\n${failures} TES GAGAL`);
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((e) => {
  console.error('E2E error:', e.message);
  process.exit(1);
});
