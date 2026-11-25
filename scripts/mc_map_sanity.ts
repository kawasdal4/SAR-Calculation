// Sanity check math for MCMap computeParticleBox (kotak search area yang
// mengikuti partikel). Mirrors the exact formulas used in
// src/montecarlo/components/MCMap.tsx (2026-11-25, perbaikan kelima).

function offsetToLatLon(lat0, lon0, xNm, yNm) {
  const lat = lat0 + yNm / 60;
  const latMid = lat0 + (yNm / 60) * 0.5;
  const cosLat = Math.max(0.05, Math.cos((latMid * Math.PI) / 180));
  const lon = lon0 + xNm / (60 * cosLat);
  return [lat, lon];
}

// Mirror of computeParticleBox in MCMap.tsx.
function computeParticleBox(res, fIdx, count) {
  const maxSnap = res.snapX.length - 1;
  const maxHdr = res.headers.length - 1;
  if (maxSnap < 0 || maxHdr < 0 || res.snapX[0].length === 0) return null;
  const i0 = Math.max(0, Math.min(maxSnap, Math.floor(fIdx)));
  const i1 = Math.min(maxSnap, i0 + 1);
  const f = Math.max(0, Math.min(1, fIdx - i0));
  const n = Math.max(1, Math.min(count, res.snapX[i0].length));
  const h0 = res.headers[Math.min(i0, maxHdr)];
  const h1 = res.headers[Math.min(i1, maxHdr)];
  const cx = h0.cx * (1 - f) + h1.cx * f;
  const cy = h0.cy * (1 - f) + h1.cy * f;
  const bearingDeg = (((Math.atan2(cx * Math.cos((res.datumLat * Math.PI) / 180), cy) * 180) / Math.PI + 360) % 360);
  const th = (bearingDeg * Math.PI) / 180;
  const ux = Math.sin(th);
  const uy = Math.cos(th);
  const vx = uy;
  const vy = -ux;
  const X0 = res.snapX[i0];
  const X1 = res.snapX[i1];
  const Y0 = res.snapY[i0];
  const Y1 = res.snapY[i1];
  const S0 = res.snapStranded[i0];
  const S1 = res.snapStranded[i1];
  let suMin = Infinity;
  let suMax = -Infinity;
  let svMin = Infinity;
  let svMax = -Infinity;
  for (let i = 0; i < n; i++) {
    let x;
    let y;
    if (S0[i] > 0 || S1[i] > 0 || f <= 0) {
      x = X0[i];
      y = Y0[i];
    } else {
      x = X0[i] * (1 - f) + X1[i] * f;
      y = Y0[i] * (1 - f) + Y1[i] * f;
    }
    const su = x * ux + y * uy;
    const sv = x * vx + y * vy;
    if (su < suMin) suMin = su;
    if (su > suMax) suMax = su;
    if (sv < svMin) svMin = sv;
    if (sv > svMax) svMax = sv;
  }
  if (!Number.isFinite(suMin) || !Number.isFinite(svMin)) return null;
  const spanU = suMax - suMin;
  const spanV = svMax - svMin;
  const sideNm = Math.max(0.5, Math.max(spanU, spanV) * 1.06 + 0.1);
  const half = sideNm / 2;
  const su0 = (suMin + suMax) / 2;
  const sv0 = (svMin + svMax) / 2;
  const corner = (su, sv) => offsetToLatLon(res.datumLat, res.datumLon, su * ux + sv * vx, su * uy + sv * vy);
  const [centerLat, centerLon] = offsetToLatLon(res.datumLat, res.datumLon, su0 * ux + sv0 * vx, su0 * uy + sv0 * vy);
  return {
    corners: {
      A: corner(su0 + half, sv0 - half),
      B: corner(su0 + half, sv0 + half),
      C: corner(su0 - half, sv0 + half),
      D: corner(su0 - half, sv0 - half),
    },
    sideNm,
    centerLat,
    centerLon,
    bearingDeg,
  };
}

// konversi sudut kotak → offset NM (timur, utara) dari datum
const off = (res, c) => [
  (c[1] - res.datumLon) * 60 * Math.cos(((c[0] + res.datumLat) / 2 * Math.PI) / 180),
  (c[0] - res.datumLat) * 60,
];

let failures = 0;
const check = (name, ok, detail) => {
  console.log(`  ${ok ? '✓' : '✗'} ${name}${detail ? ' — ' + detail : ''}`);
  if (!ok) failures++;
};

// ---------------------------------------------------------------------------
// Case 1 — awan partikel membentang (drift timur), semua partikel HARUS di
// dalam kotak pada beberapa waktu fraksional, dan kotak mengikuti awan.
// ---------------------------------------------------------------------------
{
  const N = 500;
  const snaps = 4; // snapshot 0..3 jam
  const rnd = (() => {
    let s = 12345;
    return () => {
      s = (s * 1103515245 + 12345) % 2147483648;
      return s / 2147483648;
    };
  })();
  const res = {
    datumLat: -6.1,
    datumLon: 112.3,
    headers: [],
    snapX: [],
    snapY: [],
    snapStranded: [],
  };
  for (let t = 0; t < snaps; t++) {
    const x = new Float32Array(N);
    const y = new Float32Array(N);
    const st = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      // awan drift timur + MENYEBAR makin lebar tiap jam (dispersi)
      x[i] = t * 10 + (rnd() - 0.5) * 2 * (5 + 5 * t); // lebar 10 → 40 NM
      y[i] = (rnd() - 0.5) * 2 * (2 + 2 * t); // lebar 4 → 16 NM
      if (i === 7 && t >= 2) {
        // satu partikel mencapai pantai pada snapshot 2 — berhenti di sana
        x[i] = 15;
        y[i] = 3;
        st[i] = 1;
      }
      if (i === 7 && t === 3) {
        // posisi snapshot-3 dibuat jelas berbeda agar uji "tidak diinterpolasi
        // melewati pantai" benar-benar membedakan aturan stranded vs interpolasi
        x[i] = 35;
        y[i] = -5;
      }
    }
    res.snapX.push(x);
    res.snapY.push(y);
    res.snapStranded.push(st);
    const meanX = x.reduce((a, v) => a + v, 0) / N;
    const meanY = y.reduce((a, v) => a + v, 0) / N;
    res.headers.push({ t: t * 3600_000, cx: meanX, cy: meanY, stranded: st.reduce((a, v) => a + v, 0) });
  }

  console.log('Case 1 — drift timur, 500 partikel, cek berbagai waktu:');
  for (const fIdx of [0, 0.5, 1, 1.75, 2.4, 3]) {
    const box = computeParticleBox(res, fIdx, N);
    if (!box) {
      check(`fIdx=${fIdx} kotak terhitung`, false, 'computeParticleBox null');
      continue;
    }
    // hitung ulang proyeksi semua partikel (logika sama) dan uji containment
    const i0 = Math.floor(Math.min(fIdx, snaps - 1));
    const i1 = Math.min(snaps - 1, i0 + 1);
    const f = Math.max(0, Math.min(1, fIdx - i0));
    const th = (box.bearingDeg * Math.PI) / 180;
    const ux = Math.sin(th);
    const uy = Math.cos(th);
    const vx = uy;
    const vy = -ux;
    const [cLat, cLon] = [box.centerLat, box.centerLon];
    const [cxNm, cyNm] = off(res, [cLat, cLon]);
    const half = box.sideNm / 2;
    let outside = 0;
    for (let i = 0; i < N; i++) {
      let x;
      let y;
      if (res.snapStranded[i0][i] > 0 || res.snapStranded[i1][i] > 0 || f <= 0) {
        x = res.snapX[i0][i];
        y = res.snapY[i0][i];
      } else {
        x = res.snapX[i0][i] * (1 - f) + res.snapX[i1][i] * f;
        y = res.snapY[i0][i] * (1 - f) + res.snapY[i1][i] * f;
      }
      const su = x * ux + y * uy;
      const sv = x * vx + y * vy;
      const su0 = cxNm * ux + cyNm * uy;
      const sv0 = cxNm * vx + cyNm * vy;
      if (Math.abs(su - su0) > half + 1e-6 || Math.abs(sv - sv0) > half + 1e-6) outside++;
    }
    check(`fIdx=${fIdx}`, outside === 0, `sisi ${box.sideNm.toFixed(2)} NM, bearing ${box.bearingDeg.toFixed(1)}°, di luar kotak: ${outside}`);
  }

  const b0 = computeParticleBox(res, 0, N);
  const b3 = computeParticleBox(res, 3, N);
  check('kotak tumbuh mengikuti awan', b3.sideNm > b0.sideNm * 3, `sisi@0j=${b0.sideNm.toFixed(2)} → sisi@3j=${b3.sideNm.toFixed(2)} NM`);
  // pusat kotak @3j harus dekat pusat sebaran header (awan bergeser timur)
  const [ctrX, ctrY] = off(res, [b3.centerLat, b3.centerLon]);
  const hdr = res.headers[3];
  check(
    'pusat kotak mengikuti pusat sebaran',
    Math.hypot(ctrX - hdr.cx, ctrY - hdr.cy) < Math.max(12, b3.sideNm / 2),
    `kotak(${ctrX.toFixed(1)},${ctrY.toFixed(1)}) vs header(${hdr.cx.toFixed(1)},${hdr.cy.toFixed(1)}) NM`,
  );

  // persegi: |A-B| == |B-C| == sisi (drift timur → bearing ~90°)
  const p = ['A', 'B', 'C', 'D'].map((k) => off(res, b3.corners[k]));
  const dAB = Math.hypot(p[0][0] - p[1][0], p[0][1] - p[1][1]);
  const dBC = Math.hypot(p[1][0] - p[2][0], p[1][1] - p[2][1]);
  check('persegi (|A-B|=|B-C|=sisi)', Math.abs(dAB - b3.sideNm) < 0.15 && Math.abs(dBC - b3.sideNm) < 0.15, `|AB|=${dAB.toFixed(2)} |BC|=${dBC.toFixed(2)} sisi=${b3.sideNm.toFixed(2)} NM`);

  // A depan-kiri arah drift timur → yA > 0; B depan-kanan → yB < 0
  check('A depan-kiri (yA>0), B depan-kanan (yB<0)', p[0][1] > 0 && p[1][1] < 0, `yA=${p[0][1].toFixed(1)} yB=${p[1][1].toFixed(1)}`);

  // searah jarum jam A→B→C→D (shoelace pada layar NM)
  let sum2 = 0;
  for (let i = 0; i < 4; i++) {
    const [x1, y1] = p[i];
    const [x2, y2] = p[(i + 1) % 4];
    sum2 += x1 * y2 - x2 * y1;
  }
  check('urutan A→B→C→D searah jarum jam', sum2 < 0, `shoelace=${sum2.toFixed(1)}`);

  // partikel stranded: pada fIdx=2.5 posisinya tetap di snapshot 2 (15,3),
  // bukan diinterpolasi menuju snapshot 3 — kotak memuat posisi itulah.
  const b25 = computeParticleBox(res, 2.5, N);
  const i0b = 2;
  const f25 = 0.5;
  const thB = (b25.bearingDeg * Math.PI) / 180;
  const sux = (x, y) => x * Math.sin(thB) + y * Math.cos(thB);
  const [clat, clon] = [b25.centerLat, b25.centerLon];
  const [cx25, cy25] = off(res, [clat, clon]);
  const su0b = cx25 * Math.sin(thB) + cy25 * Math.cos(thB);
  const strandedSu = sux(15, 3);
  const inBox = Math.abs(strandedSu - su0b) <= b25.sideNm / 2 + 1e-6;
  const interpolatedSu = sux(15 * (1 - f25) + res.snapX[3][7] * f25, 3 * (1 - f25) + res.snapY[3][7] * f25);
  const interpDifferent = Math.abs(interpolatedSu - strandedSu) > 1e-3;
  check('aturan stranded = aturan canvas (berhenti di snapshot)', inBox && interpDifferent, `stranded su=${strandedSu.toFixed(2)} di dalam kotak: ${inBox}; interpolasi akan berbeda: ${interpDifferent}`);
}

// ---------------------------------------------------------------------------
// Case 2 — satu partikel jauh (outlier): kotak HARUS memuatnya (dulu kotak
// berbasis √area kontur bisa membiarkan partikel jelahan di luar).
// ---------------------------------------------------------------------------
{
  const res = {
    datumLat: -6.1,
    datumLon: 112.3,
    headers: [
      { t: 0, cx: 1, cy: 0.5, stranded: 0 },
      { t: 3600_000, cx: 2, cy: 1, stranded: 0 },
    ],
    snapX: [new Float32Array([0, 1, 2, 60]), new Float32Array([1, 2, 3, 61])],
    snapY: [new Float32Array([0, 1, -1, 45]), new Float32Array([1, 2, -2, 46])],
    snapStranded: [new Float32Array([0, 0, 0, 0]), new Float32Array([0, 0, 0, 0])],
  };
  const box = computeParticleBox(res, 1, 4);
  console.log('\nCase 2 — outlier (60,45) NM harus di dalam kotak:');
  const th = (box.bearingDeg * Math.PI) / 180;
  const ux = Math.sin(th);
  const uy = Math.cos(th);
  const [cLat, cLon] = [box.centerLat, box.centerLon];
  const [cxNm, cyNm] = off(res, [cLat, cLon]);
  const su = 60 * ux + 45 * uy;
  const su0 = cxNm * ux + cyNm * uy;
  check(
    'outlier di dalam kotak',
    Math.abs(su - su0) <= box.sideNm / 2 + 1e-6,
    `sisi ${box.sideNm.toFixed(2)} NM (harus ≥ jarak/outlier span ~70 NM)`,
  );
  check('kotak minimal 0,5 NM', computeParticleBox(res, 0, 4).sideNm >= 0.5);
}

console.log(failures === 0 ? '\nSEMUA CEK LULUS ✓' : `\n${failures} CEK GAGAL ✗`);
process.exit(failures === 0 ? 0 : 1);
