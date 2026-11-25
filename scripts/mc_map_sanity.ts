// Sanity check math for MCMap computeSearchBox + particle interpolation.
// Mirrors the exact formulas used in src/montecarlo/components/MCMap.tsx.

const NM_TO_KM = 1.852;

function offsetToLatLon(lat0, lon0, xNm, yNm) {
  const lat = lat0 + yNm / 60;
  const latMid = lat0 + (yNm / 60) * 0.5;
  const cosLat = Math.max(0.05, Math.cos((latMid * Math.PI) / 180));
  const lon = lon0 + xNm / (60 * cosLat);
  return [lat, lon];
}

function computeSearchBox(res) {
  const h = res.horizons.reduce((a, b) => (b.hours > a.hours ? b : a));
  const areaNm2 = h.snapshotAreaNm2 > 0.01 ? h.snapshotAreaNm2 : Math.max(0.01, h.envelopeAreaNm2);
  const sideNm = Math.sqrt(areaNm2);
  const dLatN = h.centerLat - res.datumLat;
  const dLonN = (h.centerLon - res.datumLon) * Math.cos((res.datumLat * Math.PI) / 180);
  const bearingDeg = ((Math.atan2(dLonN, dLatN) * 180) / Math.PI + 360) % 360;
  const cxNm = (h.centerLon - res.datumLon) * 60 * Math.max(0.05, Math.cos((res.datumLat * Math.PI) / 180));
  const cyNm = (h.centerLat - res.datumLat) * 60;
  const th = (bearingDeg * Math.PI) / 180;
  const ux = Math.sin(th);
  const uy = Math.cos(th);
  const vx = uy;
  const vy = -ux;
  const half = sideNm / 2;
  const corner = (su, sv) => offsetToLatLon(res.datumLat, res.datumLon, cxNm + su * ux + sv * vx, cyNm + su * uy + sv * vy);
  return {
    corners: { A: corner(half, -half), B: corner(half, half), C: corner(-half, half), D: corner(-half, -half) },
    sideNm, areaNm2, areaKm2: areaNm2 * NM_TO_KM * NM_TO_KM,
    centerLat: h.centerLat, centerLon: h.centerLon, bearingDeg, hours: h.hours,
  };
}

// Mirror computeBoxNow (kotak LIVE): pusat = pusat sebaran aktif (offset NM
// dari header per jam), sisi tumbuh ∝ waktu (min 0,5 NM) sampai ukuran penuh
// pada horizon terbesar.
function computeBoxNow(res, base, cxNm, cyNm, tMs) {
  const HOUR = 3600_000;
  const hoursNow = Math.max(0, (tMs - res.tDatumMs) / HOUR);
  const grow = Math.min(1, hoursNow / base.hours);
  const sideNow = Math.max(0.5, base.sideNm * grow);
  const cLat = res.datumLat + cyNm / 60;
  const cosLat = Math.max(0.05, Math.cos((res.datumLat * Math.PI) / 180));
  const cLon = res.datumLon + cxNm / (60 * cosLat);
  const dLat = cLat - res.datumLat;
  const dLon = cLon - res.datumLon;
  const bearingDeg = ((Math.atan2(dLon * cosLat, dLat) * 180) / Math.PI + 360) % 360;
  const th = (bearingDeg * Math.PI) / 180;
  const ux = Math.sin(th);
  const uy = Math.cos(th);
  const vx = uy;
  const vy = -ux;
  const half = sideNow / 2;
  const corner = (su, sv) => offsetToLatLon(res.datumLat, res.datumLon, cxNm + su * ux + sv * vx, cyNm + su * uy + sv * vy);
  return {
    corners: { A: corner(half, -half), B: corner(half, half), C: corner(-half, half), D: corner(-half, -half) },
    sideNm: sideNow, pct: Math.round(grow * 100), bearingDeg, cLat, cLon,
  };
}

// Case 1: drift ke utara (bearing ~0) — pusat 20 NM utara datum, area 400 NM² → sisi 20 NM
const r1 = { datumLat: -6.1, datumLon: 112.3, horizons: [{ hours: 72, snapshotAreaNm2: 400, envelopeAreaNm2: 900, centerLat: -6.1 + 20 / 60, centerLon: 112.3 }] };
const b1 = computeSearchBox(r1);
console.log('Case1 (drift utara): bearing', b1.bearingDeg.toFixed(1), 'sisi', b1.sideNm.toFixed(2), 'NM');
for (const k of ['A', 'B', 'C', 'D']) {
  const [la, lo] = b1.corners[k];
  console.log(' ', k, 'lat', la.toFixed(4), 'lon', lo.toFixed(4));
}
// shoelace pada (lon, lat): negatif = searah jarum jam di layar peta (y ke atas)
const pts = ['A', 'B', 'C', 'D'].map((k) => b1.corners[k]);
let sum = 0;
for (let i = 0; i < 4; i++) {
  const [la1, lo1] = pts[i];
  const [la2, lo2] = pts[(i + 1) % 4];
  sum += lo1 * la2 - lo2 * la1;
}
console.log('  shoelace (lon·lat):', sum.toFixed(3), sum < 0 ? '= SEARAH JARUM JAM ✓' : '= COUNTERCLOCKWISE ✗');
// sisi maksimum: jarak A-B harus ~20 NM
const d = (p, q) => Math.hypot((p[0] - q[0]) * 60, (p[1] - q[1]) * 60 * Math.cos((-6.1 * Math.PI) / 180));
console.log('  |A-B| =', d(pts[0], pts[1]).toFixed(2), 'NM (harus 20)  |B-C| =', d(pts[1], pts[2]).toFixed(2), 'NM (harus 20)');

// Case 2: drift ke timur (bearing ~90) — pusat 30 NM timur, area 900 NM² → sisi 30 NM
const r2 = { datumLat: -6.1, datumLon: 112.3, horizons: [{ hours: 72, snapshotAreaNm2: 900, envelopeAreaNm2: 900, centerLat: -6.1, centerLon: 112.3 + 30 / (60 * Math.cos((-6.1 * Math.PI) / 180)) }] };
const b2 = computeSearchBox(r2);
console.log('Case2 (drift timur): bearing', b2.bearingDeg.toFixed(1), 'sisi', b2.sideNm.toFixed(2), 'NM');
const p2 = ['A', 'B', 'C', 'D'].map((k) => b2.corners[k]);
const off = (c) => [(c[1] - 112.3) * 60 * Math.cos((-6.1 * Math.PI) / 180), (c[0] + 6.1) * 60]; // [xEast, yNorth] NM
const o2 = p2.map(off);
console.log('  offset NM  A', o2[0].map((v) => v.toFixed(1)), ' B', o2[1].map((v) => v.toFixed(1)), ' C', o2[2].map((v) => v.toFixed(1)), ' D', o2[3].map((v) => v.toFixed(1)));
let sum2 = 0;
for (let i = 0; i < 4; i++) {
  const [x1, y1] = o2[i];
  const [x2, y2] = o2[(i + 1) % 4];
  sum2 += x1 * y2 - x2 * y1;
}
console.log('  shoelace:', sum2.toFixed(1), sum2 < 0 ? '= SEARAH JARUM JAM ✓' : '= ✗');
// A harus depan-kiri relatif heading timur → utara pusat: yA > 0
console.log('  A depan-kiri (yA>0):', o2[0][1] > 0 ? '✓' : '✗', '| B depan-kanan (yB<0):', o2[1][1] < 0 ? '✓' : '✗');
// pusat kotak harus di pusat sebaran (bukan di datum)
const ctr = [(b2.corners.A[0] + b2.corners.C[0]) / 2, (b2.corners.A[1] + b2.corners.C[1]) / 2];
const ctrOff = off(ctr);
console.log('  pusat kotak offset NM:', ctrOff.map((v) => v.toFixed(1)), '(harus ~[30, 0] = pusat sebaran timur)');

// Case 2b: kotak LIVE tumbuh ∝ waktu — datum t0, horizon 72 j, sisi penuh 30 NM
const resLive = { datumLat: -6.1, datumLon: 112.3, tDatumMs: 0 };
const live0 = computeBoxNow(resLive, b2, 30, 0, 0);            // t = T_datum
const live36 = computeBoxNow(resLive, b2, 15, 7.5, 36 * 3600_000); // t = T+36j, pusat setengah jalan
const live72 = computeBoxNow(resLive, b2, 30, 0, 72 * 3600_000);   // t = T+72j
console.log('Case2b kotak live: sisi@0j =', live0.sideNm.toFixed(2), '(min 0,5) · sisi@36j =', live36.sideNm.toFixed(2), '(= 15) · sisi@72j =', live72.sideNm.toFixed(2), '(= 30, penuh)');
console.log('  pct:', live0.pct, live36.pct, live72.pct, '· pusat@36j offset NM:', off([live36.cLat, live36.cLon]).map((v) => v.toFixed(1)), '(harus ~[15, 7.5])');
const ok = live0.sideNm === 0.5 && Math.abs(live36.sideNm - 15) < 1e-9 && Math.abs(live72.sideNm - 30) < 1e-9 && live72.pct === 100;
console.log('  pertumbuhan ∝ waktu:', ok ? '✓' : '✗');

// Case 3: interpolasi partikel (fractional index)
const snapX = [new Float32Array([0, 1]), new Float32Array([3, 5])]; // NM per jam
const snapY = [new Float32Array([0, 2]), new Float32Array([6, 8])];
const snapStranded = [new Float32Array([0, 0]), new Float32Array([1, 0])];
const fIdx = 0.5;
const idx = Math.floor(fIdx);
const idxNext = Math.min(1, idx + 1);
const frac = fIdx - idx;
for (let i = 0; i < 2; i++) {
  let x, y;
  if (snapStranded[idx][i] > 0 || snapStranded[idxNext][i] > 0 || frac <= 0) {
    x = snapX[idx][i]; y = snapY[idx][i];
  } else {
    x = snapX[idx][i] * (1 - frac) + snapX[idxNext][i] * frac;
    y = snapY[idx][i] * (1 - frac) + snapY[idxNext][i] * frac;
  }
  console.log(`partikel ${i}: x=${x} y=${y} (partikel 1 harus berhenti 1,2.5; bukan 4,5)`);
}
