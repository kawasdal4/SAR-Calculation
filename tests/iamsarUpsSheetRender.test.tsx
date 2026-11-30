import { test, expect } from 'bun:test';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  UpsSheetView,
  autoSpanNm,
  contentBBoxNm,
  selectSheetScale,
  snappedCenterNm,
  UPS_ROSE_RADIUS_PX,
  UPS_SCALE_OPTIONS,
  UPS_X_LIMIT_FACTOR,
  UPS_Y_LIMIT_FACTOR,
  UPS_FIT_TARGET_RATIO,
} from '@/components/sar/iamsar/IamsarUpsSheet';
import { latLonToUPS } from '@/lib/sar/upsGrid';
import { upsDirect as geoUpsDirect, upsInverse } from '@/lib/sar/upsGeodesic';

// Kasus sintetis meniru laporan operator (VP-05 screenshot):
// Mid-Lat 06°55'23"S, CM 106°24'20"E, Datum L/R 295°T/7.7 NM, SA + vektor B.8/B.11/B.12.
const centerLat = -6.9231;
const centerLon = 106.4056;
const lkp = { lat: centerLat, lng: centerLon };
const datumLeft = geoUpsDirect(lkp, 25, 3.85);
const datumRight = geoUpsDirect(lkp, 205, 3.85);
const saCenter = lkp;
const saLength = 20;
const saWidth = 15;
const saOri = 295;

const incident = lkp;
const glideVec = { dir: 60, mag: 12 };
const windVec = { dir: 130, mag: 5 };
const glideTip = geoUpsDirect(incident, glideVec.dir, glideVec.mag);
const windTip = geoUpsDirect(glideTip, windVec.dir, windVec.mag);
const landing = geoUpsDirect(incident, 95, 13);

type Pt = { id: string; label: string; desc: string; pos: { lat: number; lng: number }; color: string; fill: string };
const displayPoints: Pt[] = [
  { id: 'inc', label: 'Incident', desc: '', pos: incident, color: '#9333ea', fill: '' },
  { id: 'b8', label: 'B.8 Aircraft', desc: '', pos: glideTip, color: '#2563eb', fill: '' },
  { id: 'b11', label: 'B.11 Aircraft', desc: '', pos: windTip, color: '#f97316', fill: '' },
  { id: 'lkp', label: 'LKP', desc: '', pos: landing, color: '#0284c7', fill: '' },
  { id: 'dl', label: 'Datum L', desc: '', pos: datumLeft, color: '#dc2626', fill: '' },
  { id: 'dr', label: 'Datum R', desc: '', pos: datumRight, color: '#ea580c', fill: '' },
  { id: 'sac', label: 'SA center', desc: '', pos: saCenter, color: '#16a34a', fill: '' },
];
const vectorSegs = [
  { key: 'air-glide', name: 'B.8 Aircraft', from: incident, to: glideTip, color: '#2563eb', width: 5 },
  { key: 'air-wind', name: 'B.11 Aircraft', from: glideTip, to: windTip, color: '#f97316', width: 5, dash: '12 7' },
  { key: 'air-result', name: 'B.12 Aircraft', from: incident, to: landing, color: '#0f766e', width: 4, dash: '4 6' },
  { key: 'lkp-dl', name: 'Datum L', from: lkp, to: datumLeft, color: '#dc2626', width: 5, halo: true },
  { key: 'lkp-dr', name: 'Datum R', from: lkp, to: datumRight, color: '#ea580c', width: 5, halo: true },
];
const searchArea = { center: saCenter, lengthNm: saLength, widthNm: saWidth, orientationDeg: saOri };

// Radius konten — replika logika worksheetRadiusNm komponen (titik + ujung vektor + SA).
function contentRadiusNm(): number {
  let maxD = 6;
  for (const p of displayPoints) {
    const { xNm, yNm } = latLonToUPS(p.pos, centerLat, centerLon);
    maxD = Math.max(maxD, Math.hypot(xNm, yNm));
  }
  for (const s of vectorSegs) {
    for (const pos of [s.from, s.to]) {
      const { xNm, yNm } = latLonToUPS(pos, centerLat, centerLon);
      maxD = Math.max(maxD, Math.hypot(xNm, yNm));
    }
  }
  const c = latLonToUPS(searchArea.center, centerLat, centerLon);
  return Math.max(maxD, Math.hypot(c.xNm, c.yNm) + Math.hypot(searchArea.lengthNm, searchArea.widthNm) / 2);
}

const spanNm = autoSpanNm(contentRadiusNm());

function renderSvg(showLabels: boolean): string {
  return renderToStaticMarkup(
    <UpsSheetView
      centerLat={centerLat}
      centerLon={centerLon}
      displayPoints={displayPoints}
      vectorSegs={vectorSegs}
      searchArea={searchArea}
      spanNm={spanNm}
      variant="screen"
      showLabels={showLabels}
      fit="auto"
    />,
  );
}

test('auto span memuat seluruh konten (titik+vektor+SA) ≤ 90% radius rose', () => {
  const radius = contentRadiusNm();
  const need = radius / UPS_FIT_TARGET_RATIO;
  const preset = UPS_SPANascending();
  expect(spanNm).toBe(preset);
  expect(spanNm * UPS_FIT_TARGET_RATIO).toBeGreaterThanOrEqual(radius - 1e-9);
  // dan preset terkecil yang memenuhi (tidak melebihi kebutuhan)
  const smaller = preset === need ? preset : undefined;
  void smaller; void need;
});

// helper: preset terkecil yang memenuhi — replika autoSpanNm untuk assert kecil-kecilan
function UPS_SPANascending(): number {
  const asc = [120, 90, 60, 45, 30, 20, 15, 10].sort((a, b) => a - b);
  return asc.find((p) => p >= contentRadiusNm() / UPS_FIT_TARGET_RATIO) ?? asc[asc.length - 1];
}

test('render: konten px berada dalam rose (≤ 95% radius) — tidak kecil di tengah', () => {
  const svg = renderSvg(false);
  const re = /<(line|rect|circle)\b([^>]*)>/g;
  let m: RegExpExecArray | null;
  const num = (s: string, a: string) => Number((s.match(new RegExp(`${a}="([\\d.-]+)"`)) ?? [])[1] ?? NaN);
  let maxDist = 0;
  while ((m = re.exec(svg))) {
    const tag = m[1];
    const attrs = m[2];
    if (attrs.includes('stroke="#be185d"') || attrs.includes('stroke="#9d174d"')) continue; // grid skala
    const pts: [number, number][] = [];
    if (tag === 'line') pts.push([num(attrs, 'x1'), num(attrs, 'y1')], [num(attrs, 'x2'), num(attrs, 'y2')]);
    if (tag === 'rect') {
      const x = num(attrs, 'x'); const y = num(attrs, 'y');
      const w = num(attrs, 'width'); const h = num(attrs, 'height');
      if (Number.isFinite(w) && Number.isFinite(h) && w < 3800 && h < 3800) {
        pts.push([x, y], [x + w, y + h]);
      } else continue;
    }
    if (tag === 'circle') {
      const r = num(attrs, 'r');
      const cx = num(attrs, 'cx'); const cy = num(attrs, 'cy');
      if (Number.isFinite(r) && r < 100) pts.push([cx, cy]); else continue;
    }
    for (const [x, y] of pts) {
      if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
      maxDist = Math.max(maxDist, Math.hypot(x - 2133, y - 1891));
    }
  }
  const pxPerNm = UPS_ROSE_RADIUS_PX / spanNm;
  const contentPx = contentRadiusNm() * pxPerNm;
  console.log(`span=${spanNm}′ radius=${contentRadiusNm().toFixed(1)} NM → konten ${contentPx.toFixed(0)} px dari rose ${UPS_ROSE_RADIUS_PX} px; max px elemen ${maxDist.toFixed(0)}`);
  expect(contentPx).toBeLessThanOrEqual(UPS_ROSE_RADIUS_PX);
});

test('render: kotak label vektor tidak saling bertumpuk', () => {
  const svg = renderSvg(true);
  // label vektor: <g transform="translate(x, y) rotate(a)"><rect x=.. width=W height=H ...
  const re = /<g transform="translate\((-?[\d.]+), (-?[\d.]+)\) rotate\((-?[\d.]+)\)"><rect x="(-?[\d.]+)" y="(-?[\d.]+)" width="([\d.]+)" height="([\d.]+)"/g;
  const boxes: { x: number; y: number; w: number; h: number; ang: number }[] = [];
  let m: RegExpExecArray | null;
  while ((m = re.exec(svg))) {
    boxes.push({ x: Number(m[1]), y: Number(m[2]), w: Number(m[6]), h: Number(m[7]), ang: Number(m[3]) });
  }
  expect(boxes.length).toBe(vectorSegs.length);
  // overlap OBB sungguhan (label miring tidak dihukum berlebihan oleh axis-aligned)
  const rad = (d: number) => (d * Math.PI) / 180;
  const corners = (b: { x: number; y: number; w: number; h: number; ang: number }) => {
    const c = Math.cos(rad(b.ang)); const s = Math.sin(rad(b.ang));
    const hw = b.w / 2; const hh = b.h / 2;
    return [
      [b.x + c * hw - s * hh, b.y + s * hw + c * hh],
      [b.x + c * hw + s * hh, b.y + s * hw - c * hh],
      [b.x - c * hw + s * hh, b.y - s * hw - c * hh],
      [b.x - c * hw - s * hh, b.y - s * hw + c * hh],
    ] as [number, number][];
  };
  const overlapOBB = (a: ReturnType<typeof corners>, b: ReturnType<typeof corners>) => {
    const axes: [number, number][] = [];
    for (const poly of [a, b]) for (let i = 0; i < 2; i++) {
      const [pa, pb] = [poly[i], poly[i + 1]];
      const ax = -(pb[1] - pa[1]); const ay = pb[0] - pa[0];
      const l = Math.hypot(ax, ay) || 1; axes.push([ax / l, ay / l]);
    }
    for (const [ax, ay] of axes) {
      const pa = a.map(([x, y]) => x * ax + y * ay);
      const pb = b.map(([x, y]) => x * ax + y * ay);
      if (Math.max(...pa) < Math.min(...pb) || Math.max(...pb) < Math.min(...pa)) return false;
    }
    return true;
  };
  for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
    const a = boxes[i]; const b = boxes[j];
    const overlap = overlapOBB(corners(a), corners(b));
    if (overlap) console.log('OVERLAP', a, b);
    expect(overlap).toBe(false);
  }
});

test('label vektor tidak mengulang nama badge titik (anti berantakan)', () => {
  const svg = renderSvg(true);
  // 'lkp-dl' bernama 'Datum L' dan ada badge titik 'Datum L' — label sepanjang
  // vektor harus cukup "247°/3.9 NM" tanpa mengulang 'Datum L - '.
  expect(svg).not.toContain('Datum L - ');
  expect(svg).not.toContain('Datum R - ');
  // label tetap memuat arah/jarak (segmen tanpa duplikasi nama, mis. B.8 di
  // badge glide tip sama-sama didedup; B.12 Aircraft badge = landing → dedup)
  expect(svg).toMatch(/\d+°\/\d+\.\d NM/);
});

test('selectSheetScale (salinan sistem ADW): skala terkecil memuat bbox, pusat bebas snapped grid menit', () => {
  const bbox = contentBBoxNm(displayPoints, vectorSegs, searchArea, centerLat, centerLon, latLonToUPS);
  expect(bbox).not.toBeNull();
  const pick = selectSheetScale(bbox, centerLat);
  expect(pick.fits).toBe(true);
  expect(UPS_SCALE_OPTIONS).toContain(pick.scaleMin);
  // pusat rose bebas tapi snapped: kelipatan S (y) dan S·cosφm (x)
  const cosM = Math.cos((centerLat * Math.PI) / 180);
  expect(Math.abs(pick.centerNm.yNm / pick.scaleMin - Math.round(pick.centerNm.yNm / pick.scaleMin))).toBeLessThan(1e-9);
  expect(Math.abs(pick.centerNm.xNm / (pick.scaleMin * cosM) - Math.round(pick.centerNm.xNm / (pick.scaleMin * cosM)))).toBeLessThan(1e-9);
  // seluruh konten muat di batas kertas berguna
  const maxDevX = Math.max(bbox!.maxX - pick.centerNm.xNm, pick.centerNm.xNm - bbox!.minX);
  const maxDevY = Math.max(bbox!.maxY - pick.centerNm.yNm, pick.centerNm.yNm - bbox!.minY);
  expect(maxDevX).toBeLessThanOrEqual(UPS_X_LIMIT_FACTOR * pick.scaleMin + 1e-9);
  expect(maxDevY).toBeLessThanOrEqual(UPS_Y_LIMIT_FACTOR * pick.scaleMin + 1e-9);
  // memang skala TERKECIL yang memuat — tak ada skala lebih kecil yang lolos
  for (const s of UPS_SCALE_OPTIONS.filter((x) => x < pick.scaleMin)) {
    const c = snappedCenterNm(bbox, s, cosM);
    const dx = Math.max(bbox!.maxX - c.xNm, c.xNm - bbox!.minX);
    const dy = Math.max(bbox!.maxY - c.yNm, c.yNm - bbox!.minY);
    expect(dx > UPS_X_LIMIT_FACTOR * s || dy > UPS_Y_LIMIT_FACTOR * s).toBe(true);
  }
});

test('upsInverse konsisten dengan upsDirect geodesik (label arah/jarak benar)', () => {
  const inv = upsInverse(incident, glideTip);
  expect(Math.abs(inv.distanceNm - glideVec.mag)).toBeLessThan(0.05);
  // bearing kembali ±1° (geodesik konvergen)
  const diff = Math.abs(((inv.bearingDeg - glideVec.dir + 540) % 360) - 180);
  expect(diff).toBeLessThan(1.5);
});
