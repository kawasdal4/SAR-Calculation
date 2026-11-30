'use client';

/**
 * TAB DATUM LANJUTAN — rantai arus/leeway/error posisi IAMSAR (Vol II App. K):
 * TWC (K-22) → WC (K-26) → LW (K-28) → Total probable error of position E
 * (K-31/K-32). Permintaan operator: worksheet rantai datum yang terlampir
 * ditampilkan sebagai tab tersendiri (dikumpulkan dalam satu tab) agar tidak
 * harus mencarinya di dalam tab Datum K-13/K-14.
 *
 * Inti bersama IamsarFormChainTab dengan switcher rantai yang sama (minus
 * K-13 yang punya tab sendiri) — state tetap SATU store bersama
 * `sar.iamsar.forms.v2`, jadi nilai di sini otomatis mengalir ke worksheet
 * Datum (K-13) dan worksheet lain tanpa duplikasi data.
 */
import IamsarFormChainTab from './IamsarFormChainTab';

/** Switcher rantai datum lanjutan (identik IAMSAR_WS1_SWITCHER minus K-13). */
const IAMSAR_DATUM_CHAIN_SWITCHER = ['iamsar-twc', 'iamsar-wc', 'iamsar-lw', 'iamsar-total-e'] as const;

export default function IamsarDatumChainTab() {
  return (
    <IamsarFormChainTab
      statusBarTitle="IAMSAR · DATUM CHAIN"
      chain={IAMSAR_DATUM_CHAIN_SWITCHER}
      defaultFormId="iamsar-twc"
      mbFor={{ 'iamsar-twc': 'twc' }}
      mediaWorksheet="ws1"
      applicability={{
        level: 'WAJIB',
        condition:
          'Rantai penentu datum maritim (App. K): TWC (K-22) arus total, WC (K-26) arus angin, LW (K-28) leeway, dan E (K-31/K-32) total probable error of position. C.1/D/E pada worksheet Datum otomatis dari rantai ini; field turunan read-only.',
      }}
      provenanceSource="engine 6C (golden App. Q)"
    />
  );
}
