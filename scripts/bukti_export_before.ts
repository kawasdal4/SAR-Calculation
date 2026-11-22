/**
 * Bukti ekspor SEBELUM (gaya lama: Helvetica reguler, rata kiri, tanpa
 * lingkaran) — memakai jalur ekspor legacy overlayDatumWorksheet yang sama
 * dengan tombol Ekspor di app. Output: download/bukti-r2-2/ekspor-sebelum.pdf
 * Pemakaian: bun scripts/bukti_export_before.ts
 */
import { overlayDatumWorksheet } from '../src/methods/iamsar/forms/exportDatumWorksheet';
import { IAMSAR_K13_FORM, resolveK13FieldValue } from '../src/methods/iamsar/forms/k13';
import { buildMarineDatumInput, IAMSAR_WS1_DEFAULTS } from '../src/lib/sar/iamsarWs1State';
import { computeMarineDatum } from '../src/methods/iamsar/datum';

const base = process.env.NEXT_PUBLIC_R2_IAMSAR_BASE ?? '';
if (!base) throw new Error('NEXT_PUBLIC_R2_IAMSAR_BASE kosong di .env lokal');
const url = `${base}${encodeURIComponent('iamsar 2022 vol 2.pdf')}`;

const res = await fetch(url);
if (!res.ok) throw new Error(`HTTP ${res.status}`);
const bytes = new Uint8Array(await res.arrayBuffer());

const result = computeMarineDatum(buildMarineDatumInput(IAMSAR_WS1_DEFAULTS)!);
const fields = IAMSAR_K13_FORM.fields.map((f) => ({
  page: f.page,
  line: f.line,
  text: resolveK13FieldValue(f, IAMSAR_WS1_DEFAULTS, result),
}));

const { bytes: out, drawn } = await overlayDatumWorksheet(bytes, fields);
await Bun.write('/home/z/my-project/download/bukti-r2-2/ekspor-sebelum.pdf', out);
console.log(`ekspor-sebelum.pdf: ${drawn} nilai digambar, ${out.length} byte`);
