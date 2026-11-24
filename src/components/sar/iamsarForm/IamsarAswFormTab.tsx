'use client';

/**
 * TAB "3. ASW + MoBo" (Batch 1) — worksheet ASW K-19 sebagai FORM ASLI +
 * MB di panel perhitungan. Peringatan interval > 24 jam tanpa justifikasi
 * (K-20) tampil otomatis. Inti bersama IamsarFormChainTab.
 */
import IamsarFormChainTab from './IamsarFormChainTab';

export default function IamsarAswFormTab() {
  return (
    <IamsarFormChainTab
      statusBarTitle="IAMSAR · 3. ASW"
      chain={['iamsar-asw']}
      defaultFormId="iamsar-asw"
      mbFor={{ 'iamsar-asw': 'asw' }}
      mediaWorksheet="asw"
      calcPanel="asw"
      applicability={{
        level: 'KONDISIONAL',
        condition:
          'Aktif untuk drift permukaan laut (input ke Datum C.1, WC baris 1, LW baris 1). Nonaktif untuk target darat — alasan: leeway & wind current laut tidak berlaku pada objek darat.',
      }}
      provenanceSource="engine K-20 (kontribusi = jam × kecepatan)"
    />
  );
}
