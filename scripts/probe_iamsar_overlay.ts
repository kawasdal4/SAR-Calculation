/**
 * Probe: overlay K-13 & ADW — cek lingkaran belahan + urutan kotak A.1 date/time.
 * Jalankan: bun /home/z/my-project/scripts/probe_iamsar_overlay.ts
 */
import { IAMSAR_K13_FORM } from '../SAR-Calculation/src/methods/iamsar/forms/k13';
import { IAMSAR_ADW_FORM, resolveAdwFieldValue } from '../SAR-Calculation/src/methods/iamsar/forms/adw';
import { computeOverlayItems } from '../SAR-Calculation/src/methods/iamsar/forms/overlay';
import { loadIamsarFormStore } from '../SAR-Calculation/src/lib/sar/iamsarFormState';
import type { IamsarFormStore } from '../SAR-Calculation/src/lib/sar/iamsarFormState';

const store: IamsarFormStore = loadIamsarFormStore();
// Simulasikan koordinat terisi via popup (DMS + belahan) pada kunci global.
store.values = store.values ?? {};
(store.values as Record<string, string>)['lat'] = '06° 52\' 46" S';
(store.values as Record<string, string>)['lng'] = '105° 15\' 41" E';
(store.values as Record<string, string>)['adw.A.1-date'] = '18 Nov 2026';
(store.values as Record<string, string>)['adw.A.1-time'] = '0650';

const emptyResults = { datum: null } as never;

const k13 = computeOverlayItems(IAMSAR_K13_FORM, store, emptyResults, () => '');
console.log('K-13 items:', k13.items.length, 'circles:', k13.items.filter((i) => i.kind === 'circle').map((i) => `${i.fieldId}@cx${Math.round(i.cx)}`));

const adw = computeOverlayItems(IAMSAR_ADW_FORM, store, emptyResults, resolveAdwFieldValue);
console.log('ADW text items:');
for (const it of adw.items) {
  if (it.kind === 'text' && (it.fieldId.startsWith('A.1') || it.fieldId.startsWith('B.13'))) {
    console.log(`  ${it.fieldId}: "${it.text}" @cx=${Math.round(it.cx)} (box x ${(() => { const f = IAMSAR_ADW_FORM.fields.find((x) => x.id === it.fieldId); return f && f.kind !== 'unbound' ? `${f.line.x0}-${f.line.x1}` : '?'; })()})`);
  }
}
console.log('ADW circles:', adw.items.filter((i) => i.kind === 'circle').map((i) => i.fieldId));
