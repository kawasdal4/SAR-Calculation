'use client';

/**
 * TAB "2. Aero Drift (ADW)" (Batch 1) — worksheet Aeronautical Drift
 * K-6/K-7 sebagai FORM ASLI. Part B dipakai dua kali (pass 1 pesawat,
 * pass 2 parasut-glide; instruksi tercetak) dengan toggle pass; part C =
 * parasut zero-glide. Heading tidak diketahui → B.14 kosong (tanpa bearing
 * rekaan) dan jarak glide mengalir ke TPE A.5 (MAP-04).
 *
 * Output visual ADW = geographic_plot saat koordinat akhir dihitung —
 * keputusan media (plotMediaDomain) SUDAH DIPUTUSKAN di Batch 3:
 * 'vector-computed' (geometri terhitung WGS-84 tanpa basemap pihak ketiga,
 * atribusi wajib — plotMediaDomain.ts); koordinat & vektor tersedia di
 * store, panel datum ADW menyusul pada batch peta.
 */
import IamsarFormChainTab from './IamsarFormChainTab';

export default function IamsarAdwFormTab() {
  return (
    <IamsarFormChainTab
      statusBarTitle="IAMSAR · 2. Aero Drift"
      chain={['iamsar-adw']}
      defaultFormId="iamsar-adw"
      passToggle
      mediaWorksheet="aero"
      calcPanel="adw"
      applicability={{
        level: 'KONDISIONAL',
        condition:
          'Aktif bila search object turun dari udara (glide pesawat dan/atau parasut). Zero-glide parachute memakai part C (K-7); heading tidak diketahui → B.14 dikosongkan dan glide distance menjadi uncertainty TPE A.5.',
      }}
      provenanceSource="engine K-6/K-7 (rumus tercetak form + WGS-84 Vincenty)"
    />
  );
}
