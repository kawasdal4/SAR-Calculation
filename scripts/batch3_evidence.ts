/**
 * BUKTI BATCH 3 — mode "area" berlabel Application rule + keputusan media
 * plotMediaDomain. Merender scene IamsarSceneSvg (react-dom/server) dari
 * hasil engine Batch 1-2 yang sama dengan tab, menyimpan SVG + kontak HTML.
 */
import { renderToStaticMarkup } from 'react-dom/server';
import React from 'react';
import { mkdirSync, writeFileSync, existsSync } from 'fs';
import IamsarSceneSvg from '../src/components/sar/IamsarSceneSvg';
import { buildIamsarAreaScene } from '../src/methods/iamsar/areaSceneL';
import { plotMediaAttribution } from '../src/methods/iamsar/plotMediaDomain';
import { buildIamsarResults, formStoreFromValues } from '../src/lib/sar/iamsarFormState';
import { IAMSAR_WS1_DEFAULTS } from '../src/lib/sar/iamsarWs1State';

const OUT = '/home/z/my-project/download/bukti-batch3';
mkdirSync(OUT, { recursive: true });
if (!existsSync('/home/z/my-project/upload/iamsar 2022 vol 2.pdf')) {
  throw new Error('dokumen sumber tidak ditemukan');
}

const v: Record<string, string> = { ...IAMSAR_WS1_DEFAULTS };
// Zta (L-1) — 2 kolom (sama dengan bukti batch2)
v['zta.c1.r1'] = 'A-1'; v['zta.c1.r3'] = '90'; v['zta.c1.r4'] = '6'; v['zta.c1.r5'] = '8';
v['zta.c1.r8'] = '3'; v['zta.c1.r9'] = '0.8'; v['zta.c1.r10'] = '0.9'; v['zta.c1.r11'] = '0.9';
v['zta.c2.r1'] = 'A-2'; v['zta.c2.r3'] = '12'; v['zta.c2.r4'] = '10'; v['zta.c2.r5'] = '5';
v['zta.c2.r8'] = '2'; v['zta.c2.r9'] = '0.7';
// EA (L-7/L-8) — leeway divergence, orientasi = keputusan operator
v['ea.leftLat'] = '37-48.7'; v['ea.leftLng'] = '065-26.3';
v['ea.rightLat'] = '37-39.6'; v['ea.rightLng'] = '064-40.5';
v['ea.datumKind'] = 'leeway'; v['ea.fsMode'] = 'normal';
v['ea.c1.s'] = '2'; v['ea.c2.s'] = '2.5';
v['ea.orientation'] = '065';
const results = buildIamsarResults(formStoreFromValues(v));
if (!results.ea?.lengthNm || !results.ea.widthNm) throw new Error('hasil EA tidak lengkap untuk bukti');

// Scene 1 — area EA (leeway): datum kiri/kanan + area Application rule + CP-1..4
const sceneEa = buildIamsarAreaScene({
  datumLeft: { lat: 37.8117, lng: -65.4383 },
  datumRight: { lat: 37.66, lng: -64.675 },
  area: { lengthNm: results.ea.lengthNm, widthNm: results.ea.widthNm, orientationDegT: 65 },
  designation: 'A-1',
});
const svgEa = renderToStaticMarkup(React.createElement(IamsarSceneSvg, { scene: sceneEa }));
writeFileSync(`${OUT}/scene-ea-area.svg`, svgEa);

// Scene 2 — corner-point SAP (contoh geometri 20×10, orientasi 90)
const sceneSap = buildIamsarAreaScene({
  area: { lengthNm: 20, widthNm: 10, orientationDegT: 90, center: { lat: 37.736, lng: -65.057 } },
  designation: 'A-1',
});
const svgSap = renderToStaticMarkup(React.createElement(IamsarSceneSvg, { scene: sceneSap }));
writeFileSync(`${OUT}/scene-sap-corners.svg`, svgSap);

// Scene 3 — points-only EA generalized (datum saja; sub-area di chart kertas)
const sceneEg = buildIamsarAreaScene({ datumLeft: { lat: 37.736, lng: -65.057 } });
const svgEg = renderToStaticMarkup(React.createElement(IamsarSceneSvg, { scene: sceneEg }));
writeFileSync(`${OUT}/scene-eg-datum.svg`, svgEg);

// Validasi bukti (aturan visual check): XML termuat, label kunci ada, ukuran > 0
const checks: Array<[string, string, string[]]> = [
  ['scene-ea-area.svg', svgEa, ['Application rule', 'CP-1', 'CP-4', 'Datum', 'Bukan peta laut resmi']],
  ['scene-sap-corners.svg', svgSap, ['Application rule', 'CP-1', 'Bukan peta laut resmi']],
  ['scene-eg-datum.svg', svgEg, ['Datum', 'Bukan peta laut resmi']],
];
for (const [name, svg, needles] of checks) {
  if (svg.length < 500) throw new Error(`${name} terlalu kecil — scene kosong?`);
  for (const n of needles) {
    if (!svg.includes(n)) throw new Error(`${name} kehilangan label: ${n}`);
  }
  console.log(`${name}: ${(svg.length / 1024).toFixed(1)} KB, label lengkap ✓`);
}

const media = plotMediaAttribution();
const area = results.ea;
const html = `<!DOCTYPE html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Bukti BATCH 3 — mode area berlabel Application rule</title></head>
<body style="margin:0;background:#f4f6fa;font-family:system-ui"><div style="max-width:1200px;margin:0 auto;padding:clamp(12px,3vw,28px)">
<h1 style="color:#1a2a6c;font-size:clamp(1.2rem,4vw,1.8rem)">BATCH 3 — Bukti mode "area" (Application rule) &amp; keputusan media</h1>
<p style="color:#444">Keputusan <b>plotMediaDomain = ${media.domain}</b> (${media.provenance}): geometri terhitung WGS-84 tanpa basemap pihak ketiga; atribusi wajib pada tiap scene. Area dari engine L-8 (rumus tercetak); orientasi = keputusan operator.</p>
<p style="color:#444">Contoh rantai: Zta 963.7 → EA leeway → panjang × lebar = <b>${area.lengthNm.toFixed(1)} × ${area.widthNm.toFixed(1)} NM</b>, orientasi 065°T (keputusan operator) → 4 corner points WGS-84.</p>
<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,460px),1fr));gap:14px">
<figure style="margin:0;background:#fff;border:1px solid #d0d4dc;border-radius:10px;overflow:hidden"><div style="padding:8px 12px;background:#eef1f6;font:600 13px/1.4 system-ui;color:#1a2a6c">EA (L-7/L-8) — area Application rule + CP-1…4</div><img src="scene-ea-area.svg" style="display:block;width:100%;height:auto"></figure>
<figure style="margin:0;background:#fff;border:1px solid #d0d4dc;border-radius:10px;overflow:hidden"><div style="padding:8px 12px;background:#eef1f6;font:600 13px/1.4 system-ui;color:#1a2a6c">SAP corner-point (L-23/L-24) — 20×10 NM, 090°T</div><img src="scene-sap-corners.svg" style="display:block;width:100%;height:auto"></figure>
<figure style="margin:0;background:#fff;border:1px solid #d0d4dc;border-radius:10px;overflow:hidden"><div style="padding:8px 12px;background:#eef1f6;font:600 13px/1.4 system-ui;color:#1a2a6c">EA generalized (L-18/L-19) — datum saja (sub-area di chart kertas)</div><img src="scene-eg-datum.svg" style="display:block;width:100%;height:auto"></figure>
</div></div></body></html>`;
writeFileSync(`${OUT}/index.html`, html);
console.log('index.html OK; media domain:', media.domain, '| provenance:', media.provenance);
