/**
 * Dump registry AusSAR → JSON untuk validasi visual Python.
 * Jalankan: bun scripts/dump_aussar_registry.ts <ws1|ws2|ws3|ws8|...>
 */
const FORMS: Record<string, () => Promise<unknown>> = {
  ws1: async () => (await import('../src/methods/aussar/forms/ws1')).AUSSAR_WS1_FORM,
  ws2: async () => (await import('../src/methods/aussar/forms/ws2')).AUSSAR_WS2_FORM,
  ws3: async () => (await import('../src/methods/aussar/forms/ws3')).AUSSAR_WS3_FORM,
  ws8: async () => (await import('../src/methods/aussar/forms/ws8')).AUSSAR_WS8_FORM,
  asw: async () => (await import('../src/methods/aussar/forms/asw')).AUSSAR_ASW_FORM,
  awa: async () => (await import('../src/methods/aussar/forms/awa')).AUSSAR_AWA_FORM,
  adw: async () => (await import('../src/methods/aussar/forms/adw')).AUSSAR_ADW_FORM,
};
const key = process.argv[2] ?? 'ws1';
const form = await FORMS[key]();
console.log(JSON.stringify(form, null, 1));
