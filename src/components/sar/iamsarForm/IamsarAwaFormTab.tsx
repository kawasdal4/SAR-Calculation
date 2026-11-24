'use client';

/**
 * TAB "1. AWA + MoBo" (Batch 1) — worksheet AWA K-10 sebagai FORM ASLI +
 * MB di panel perhitungan. Inti bersama IamsarFormChainTab.
 */
import IamsarFormChainTab from './IamsarFormChainTab';

export default function IamsarAwaFormTab() {
  return (
    <IamsarFormChainTab
      statusBarTitle="IAMSAR · 1. AWA"
      chain={['iamsar-awa']}
      defaultFormId="iamsar-awa"
      mbFor={{ 'iamsar-awa': 'awa' }}
      mediaWorksheet="awa"
      calcPanel="awa"
      applicability={{
        level: 'KONDISIONAL',
        condition:
          'Aktif untuk pencarian udara — fase airborne/glide/parachute descent (instruksi K-11: hasil menuang ke ADW B.10/C.7). Untuk target permukaan yang tidak turun dari udara, worksheet tidak dipakai.',
      }}
      provenanceSource="engine K-11 (kontribusi = kft × kecepatan)"
    />
  );
}
