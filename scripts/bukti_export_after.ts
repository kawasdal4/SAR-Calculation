/**
 * Bukti ekspor SESUDAH (style guide R2-2: Helvetica-Bold rata tengah,
 * warna #1a2a6c/#3b5bdb, lingkaran belahan) — jalur ekspor baru
 * overlayFormItems dari computeOverlayItems (identik layar).
 * Output: download/bukti-r2-2/ekspor-sesudah.pdf
 * Pemakaian: bun scripts/bukti_export_after.ts
 */
import { overlayFormItems } from '../src/methods/iamsar/forms/exportDatumWorksheet';
import { IAMSAR_K13_FORM, resolveK13FieldValue } from '../src/methods/iamsar/forms/k13';
import { computeOverlayItems } from '../src/methods/iamsar/forms/overlay';
import { buildMarineDatumInput, IAMSAR_WS1_DEFAULTS } from '../src/lib/sar/iamsarWs1State';
import { computeMarineDatum } from '../src/methods/iamsar/datum';

const base = process.env.NEXT_PUBLIC_R2_IAMSAR_BASE ?? '';
if (!base) throw new Error('NEXT_PUBLIC_R2_IAMSAR_BASE kosong di .env lokal');
const url = `${base}${encodeURIComponent('iamsar 2022 vol 2.pdf')}`;

const res = await fetch(url);
if (!res.ok) throw new Error(`HTTP ${res.status}`);
const bytes = new Uint8Array(await res.arrayBuffer());

const result = computeMarineDatum(buildMarineDatumInput(IAMSAR_WS1_DEFAULTS)!);
const { items, warnings } = computeOverlayItems(
  IAMSAR_K13_FORM,
  IAMSAR_WS1_DEFAULTS,
  result,
  resolveK13FieldValue,
);
console.log(`item teks: ${items.filter((i) => i.kind === 'text').length}, lingkaran: ${items.filter((i) => i.kind === 'circle').length}, peringatan: ${warnings.length}`);

const { bytes: out, drawn, circled } = await overlayFormItems(bytes, items);
await Bun.write('/home/z/my-project/download/bukti-r2-2/ekspor-sesudah.pdf', out);
console.log(`ekspor-sesudah.pdf: ${drawn} isian + ${circled} lingkaran, ${out.length} byte`);
