'use client';

/**
 * W1 — TAB DATUM WORKSHEET IAMSAR (K-13/K-14) — Batch 1.
 *
 * Inti bersama IamsarFormChainTab: switcher form rantai datum (TWC, WC,
 * LW, E — ASW/AWA/ADW punya tab sendiri agar form tidak duplikat), MB di
 * panel perhitungan (TWC: komponen+resultan B.5; Datum bagian F: TWC ⊕ LW
 * kiri/kanan), store terpusat v2 (override tercatat, snapshot per form),
 * ekspor form & paket rantai (8 form / 8 halaman asli).
 *
 * State legacy R1 dimigrasi satu arah ke `sar.iamsar.forms.v2` — nilai hulu
 * pengguna tetap ada. Engine & golden App. Q tidak berubah.
 */
import IamsarFormChainTab from './IamsarFormChainTab';
import { IAMSAR_WS1_SWITCHER } from '@/methods/iamsar/forms/registry';

export default function IamsarWs1FormTab() {
  return (
    <IamsarFormChainTab
      statusBarTitle="IAMSAR · WS 1"
      chain={IAMSAR_WS1_SWITCHER}
      defaultFormId="iamsar-k13-datum"
      mbFor={{ 'iamsar-k13-datum': 'datumF', 'iamsar-twc': 'twc' }}
      mediaWorksheet="ws1"
      applicability={{
        level: 'WAJIB',
        condition:
          'Wajib untuk menyelesaikan rantai datum marine (drift maritim relevan). C.1/D/E otomatis dari worksheet hulu (ASW/TWC/LW); field turunan read-only, perubahan lewat worksheet hulu atau override tercatat.',
      }}
      provenanceSource="engine 6C (golden App. Q)"
    />
  );
}
