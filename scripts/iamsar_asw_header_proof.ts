/**
 * Bukti visual ekspor worksheet ASW K-19 (worksheet terlampir) — overlay
 * engine produksi (computeOverlayItems + overlayFormItems) pada PDF asli
 * Vol II hlm fisik 361. Simulasi kondisi operator:
 *  - store default (Case/Datum number "01", Search plan "A");
 *  - id.caseTitle "PK-TAL Lost Contact" (hasil analisis AI asisten);
 *  - id.planner "Developer" (seed nama akun login);
 *  - Date kosong → derivasi tanggal saat input (MMDD Basarnas).
 */
import { PDFDocument } from 'pdf-lib';
import { readFileSync, writeFileSync } from 'node:fs';
import { computeOverlayItems } from '../src/methods/iamsar/forms/overlay';
import { overlayFormItems } from '../src/methods/iamsar/forms/exportDatumWorksheet';
import { IAMSAR_ASW_FORM } from '../src/methods/iamsar/forms/asw';
import { resolveAswFieldValue } from '../src/methods/iamsar/forms/asw';


async function main() {
  const mod = await import('../src/lib/sar/iamsarFormState');
  const resultsMod = await import('../src/methods/iamsar/forms/overlay');
  void resultsMod;
  const store = mod.defaultIamsarFormStore();
  store.values['id.caseTitle'] = 'PK-TAL Lost Contact';
  store.values['id.planner'] = 'Developer';
  const results = mod.resultsWithDatum(null);
  const { items } = computeOverlayItems(IAMSAR_ASW_FORM, store, results, resolveAswFieldValue);
  const texts = items.filter((it) => it.kind === 'text').map((it) => `${it.fieldId}="${(it as { text: string }).text}"`);
  console.log('item teks:', texts.join(' | '));
  console.log('lingkaran:', items.filter((it) => it.kind === 'circle').map((it) => it.fieldId).join(', '));

  const bytes = readFileSync('/home/z/my-project/upload/iamsar 2022 vol 2.pdf');
  const out = await overlayFormItems(new Uint8Array(bytes), items);
  writeFileSync('/home/z/my-project/scripts/asw_k19_header_bukti.pdf', out.bytes);
  console.log('PDF ditulis: scripts/asw_k19_header_bukti.pdf, drawn =', out.drawn, 'circled =', out.circled);
  void PDFDocument;
}

main().catch((e) => { console.error(e); process.exit(1); });
