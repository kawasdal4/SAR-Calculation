'use client';

/**
 * WIRING UI IAMSAR — dispatcher per-tab profil IAMSAR.
 *
 * Tab yang sudah dipasang panelnya dirender langsung; tab lain tetap
 * halaman kerangka. Batch 1: AWA (K-10), Aero Drift (K-6/K-7), ASW (K-19)
 * punya tab sendiri (satu form asli = satu tab); WS 1 memuat rantai datum
 * (K-13/K-14 + TWC + WC + LW + E). Konten IAMSAR mandiri (pemisahan state
 * §5b) — hanya identitas profil + tab aktif yang diterima dari page.tsx.
 */

import type { JSX } from 'react';
import { useEffect, useMemo } from 'react';
import ProfileSkeletonPage from './ProfileSkeletonPage';
import IamsarWs1FormTab from './iamsarForm/IamsarWs1FormTab';
import IamsarDatumChainTab from './iamsarForm/IamsarDatumChainTab';
import IamsarAwaFormTab from './iamsarForm/IamsarAwaFormTab';
import IamsarAdwFormTab from './iamsarForm/IamsarAdwFormTab';
import IamsarAswFormTab from './iamsarForm/IamsarAswFormTab';
import IamsarSapTab from './iamsarForm/IamsarSapTab';
import IamsarAreaMapPanel from './iamsarForm/IamsarAreaMapPanel';
import IamsarPoscChainPanel from './iamsarForm/IamsarPoscChainPanel';
import IamsarMapPrepPanel from './iamsarForm/IamsarMapPrepPanel';
import IamsarZtaEtaPanel, { IamsarWddValidationPanel } from './iamsarForm/IamsarZtaEtaPanel';
import IamsarSweepWidthWorksheet from './IamsarSweepWidthWorksheet';
import IamsarPatternWorksheet from './IamsarPatternWorksheet';
import IamsarFormsWorksheet from './IamsarFormsWorksheet';
import IamsarChainSummary from './IamsarChainSummary';
import IamsarUpsSheet from './iamsar/IamsarUpsSheet';
import AdwUpsSheet from './AdwUpsSheet';
import IamsarWorksheetMedia from './iamsar/IamsarWorksheetMedia';
import IamsarTabLink from './iamsar/IamsarTabLink';
import IamsarFormChainTab from './iamsarForm/IamsarFormChainTab';
import IamsarScenarioGeneratorPanel from './IamsarScenarioGeneratorPanel';
import IamsarLandSearchPanel from './IamsarLandSearchPanel';
import IamsarEscortTab from './iamsar/IamsarEscortTab';
import IamsarAssetAllocationWorksheet from './iamsar/IamsarAssetAllocationWorksheet';
import BasicCalculation from './BasicCalculation';
import ChartDistanceGuide from './chart-distance/ChartDistanceGuide';
import { TabsContent } from '@/components/ui/tabs';
import { iamsarProfile } from '@/methods/iamsar';
import { IAMSAR_MAP_PREP_CHAIN } from '@/methods/iamsar/forms/registry';
import { iamsarZtaSheetChain } from '@/methods/iamsar/forms/l1Sheets';
import { iamsarZtaSheetCount } from '@/lib/sar/iamsarFormState';
import { IAMSAR_WS_SOURCE_FILE, iamsarWorksheetDocUrl } from '@/methods/iamsar/reference';
import { prefetchOriginalPdf } from '@/lib/pdf/originalPageLoader';
import { useIamsarFormStoreLive } from '@/lib/sar/useIamsarFormStoreLive';
import { buildIamsarMapOverlay } from '@/lib/sar/iamsarMapOverlay';

/** UPS dengan overlay kasus live (store/engine yang sama dengan worksheet). */
function IamsarCaseUps() {
  const { store, results } = useIamsarFormStoreLive();
  const overlay = useMemo(() => buildIamsarMapOverlay(store, results), [store, results]);
  // UPS Digital hasil ADW (paritas AusSAR — AdwUpsSheet): digambar di ATAS
  // lembar scan bila posisi insiden A.2 sudah ada; sebelum itu tampil
  // peringatan dengan link ke worksheet ADW (tanpa nilai rekaan).
  const aeroDatum = overlay.aero.incidentPos ?? undefined;
  return (
    <div className="space-y-3">
      {aeroDatum ? (
        <AdwUpsSheet
          datum={aeroDatum}
          dg={overlay.aero.aircraftGlideVector ?? undefined}
          dd={overlay.aero.aircraftWindVector ?? undefined}
          pg={overlay.aero.parachuteGlideVector ?? undefined}
          pw={overlay.aero.parachuteWindVector ?? undefined}
          pp={overlay.aero.parachuteResultVector ?? undefined}
        />
      ) : (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs text-amber-900">
          <p className="font-bold">UPS Digital hasil ADW menunggu data</p>
          <p className="mt-0.5">
            Lembar digital (dg B.8/B.9, dd B.11, da B.12 — skala otomatis 3′–60′) digambar setelah
            posisi insiden (A.2) dan hasil ADW tersedia. Lembar UPS scan di bawah tetap dapat dipakai
            untuk plotting manual.
          </p>
          <div className="mt-1.5">
            <IamsarTabLink tab="aero" label="Buka Worksheet ADW (K-6/K-7)" />
          </div>
        </div>
      )}
      <IamsarUpsSheet
        lkp={overlay.lkp ?? undefined}
        datumLeft={overlay.datumLeft ?? undefined}
        datumRight={overlay.datumRight ?? undefined}
        searchAreaCenter={overlay.searchArea?.center}
        searchAreaLength={overlay.searchArea?.lengthNm}
        searchAreaWidth={overlay.searchArea?.widthNm}
        searchAreaOrientation={overlay.searchArea?.orientationDegT}
        aeroIncidentPos={overlay.aero.incidentPos ?? undefined}
        aeroEndGlidePos={overlay.aero.endGlidePos ?? undefined}
        aeroLandingPos={overlay.aero.landingPos ?? undefined}
        aeroAircraftGlideVector={overlay.aero.aircraftGlideVector ?? undefined}
        aeroAircraftWindVector={overlay.aero.aircraftWindVector ?? undefined}
        aeroParachuteGlideVector={overlay.aero.parachuteGlideVector ?? undefined}
        aeroParachuteWindVector={overlay.aero.parachuteWindVector ?? undefined}
        aeroParachuteResultVector={overlay.aero.parachuteResultVector ?? undefined}
        showDefaultLkp={Boolean(overlay.lkp)}
      />
    </div>
  );
}

/**
 * TAB ZTA (L-1) dengan CONTINUATION SHEET OTOMATIS (addendum §1): jumlah
 * lembar mengikuti jumlah Search Facility pada kumpulan data kasus (store +
 * hasil engine yang sama dengan worksheet) — 5 fasilitas per lembar;
 * fasilitas ke-6 dst otomatis membuka lembar lanjutan (switcher "Zta (L-1)
 * · lbr N"). Store live via hook yang mendengarkan bridge AI + save tab
 * form sehingga lembar baru MUNCUL SEKETIKA fasilitas ke-6 terisi.
 */
function IamsarZtaTab() {
  const { store, results } = useIamsarFormStoreLive();
  const sheetCount = useMemo(() => iamsarZtaSheetCount(store, results), [store, results]);
  const chain = useMemo(() => iamsarZtaSheetChain(sheetCount), [sheetCount]);
  return (
    <IamsarFormChainTab
      statusBarTitle="IAMSAR · 7. Zta"
      chain={chain}
      defaultFormId="iamsar-zta"
      extraPanel={(ctx) => <IamsarZtaEtaPanel store={ctx.store} results={ctx.results} setStore={ctx.setStore} />}
      applicability={{
        level: 'WAJIB',
        condition:
          'Wajib sebelum Effort Allocation (EA) — total available search effort Zta GLOBAL dari seluruh Search Facility (baris 14 → L-4/EA; SR baris 15 → SR > 4 ke worksheet L-4). Formulir L-1 asli = 5 kolom; fasilitas ke-6 dst otomatis continuation sheet (Page X of Y — struktur/header/format halaman asli dipertahankan; Zta = ΣZ SEMUA lembar, subtotal per lembar hanya informatif). OSE baris 4 & V baris 3 diisi dari lembar Alokasi Aset Udara/Laut yang cocok; baris 5 daylight = Sunset (tanggal kedatangan) − ETA on-scene (panel di bawah worksheet).',
      }}
      provenanceSource="engine L-2 (T = 85%, W koreksi dibulatkan 1 desimal App. Q, Z = V×T×W, sunset NOAA per tanggal kedatangan, Zta global semua lembar)"
    />
  );
}

const PANELS: Record<string, () => JSX.Element> = {
  // Batch 1: form asli App. K penuh — AWA (K-10), ADW (K-6/K-7), ASW (K-19)
  // masing-masing satu tab; WS 1 = rantai datum (K-13/K-14 + TWC + WC + LW + E).
  // Media plot (§B) dirender OLEH form tab itu sendiri sebagai SATU KONTAINER
  // (IamsarWorksheetMedia — sub-tab MoBo/Peta Laut/Darat/ONC/UPS) di bawah
  // worksheet; MoBo memakai mbBoards dari store/engine yang sama.
  awa: () => <IamsarAwaFormTab />,
  aero: () => <IamsarAdwFormTab />,
  ws1: () => <IamsarWs1FormTab />,
  // ASW (K-19): vektor MB — kontainer media (sub-tab MoBo) dirender oleh
  // IamsarAswFormTab; tanpa peta geografis per spesifikasi §B ASW.
  asw: IamsarAswFormTab,
  // Escort Pesawat — Aircraft Intercept & Escort (Vol III 2022 Sec. 19):
  // metode head-on/overtaking/offset m1-m2/DF m3/MTTSI + escort plan
  // (ETA & fuel terpisah). Hasil digambar ke UPS sebagai VEKTOR berlabel
  // (panduan §15) via IamsarUpsSheet props eksternal — tab ini menyematkan
  // UPS sendiri sehingga tidak masuk matriks WORKSHEET_MEDIA (§B).
  escort: () => <IamsarEscortTab />,
  // Alokasi Aset SRU — COPY FITUR dari profil AusSAR (permintaan operator):
  // penghitungan transit/OSE/luas sapuan per alut (1 alut = 1 lembar).
  // BAGIAN PENGHITUNGAN EST DIHAPUS di profil IAMSAR — tanpa lembar EST
  // Udara/Maritim dan tanpa faktor 0.85 × OSE (lihat komponen & modul
  // methods/iamsar/assetAllocation). Instansi mandiri per domain: state
  // aset/CSP/Exit/Ao persist localStorage `sar.iamsar.assetAlloc.<domain>`
  // sehingga tidak menyentuh state AusSAR (pemisahan profil §5b).
  'asset-allocation-udara': () => <IamsarAssetAllocationWorksheet domain="udara" />,
  'asset-allocation-laut': () => <IamsarAssetAllocationWorksheet domain="laut" />,
  // Batch 2: perencanaan pencarian App. L — Zta (continuation sheet otomatis
  // untuk > 5 fasilitas), Datums Diverging, Effort Allocation (L-7/L-8 satu
  // tab), EA Generalized (L-18/L-19 tab terpisah), Action Plan (template
  // pesan + corner-point), Evaluation.
  zta: () => <IamsarZtaTab />,
  wdd: () => (
    <IamsarFormChainTab
      statusBarTitle="IAMSAR · 8. Datums Diverging"
      chain={['iamsar-wdd']}
      defaultFormId="iamsar-wdd"
      extraPanel={(ctx) => <IamsarWddValidationPanel store={ctx.store} results={ctx.results} />}
      applicability={{
        level: 'KONDISIONAL',
        condition:
          'Aktif hanya bila SR (Datum H.3) > 4 (baris 16 L-1). Pemilihan jalur a/b = keputusan operator (lingkaran tercetak).',
      }}
      provenanceSource="readback Zta/G.3/H.2 + L = DD + 2E (tercetak)"
    />
  ),
  ea: () => (
    <IamsarFormChainTab
      statusBarTitle="IAMSAR · 9. Effort Allocation"
      chain={['iamsar-ea']}
      defaultFormId="iamsar-ea"
      mapBuilder={(ctx) => (
        <IamsarAreaMapPanel store={ctx.store} results={ctx.results} setStore={ctx.setStore} datumSource="ea" withArea />
      )}
      mediaWorksheet="ea"
      applicability={{
        level: 'KONDISIONAL',
        condition:
          'Satu worksheet per datum (titik/leeway divergence/garis) — jenis datum & kondisi kurva fs (ideal/normal) = keputusan operator; fs dari Figure N-5/N-6/N-7 (APPROX baca graf).',
      }}
      provenanceSource="engine L-9..L-17 + podEffort (fs N-5/N-6/N-7, App. Q-11 anchor)"
    />
  ),
  'ea-gen': () => (
    <IamsarFormChainTab
      statusBarTitle="IAMSAR · 10. EA Generalized"
      chain={['iamsar-ea-gen']}
      defaultFormId="iamsar-ea-gen"
      mapBuilder={(ctx) => (
        <IamsarAreaMapPanel store={ctx.store} results={ctx.results} setStore={ctx.setStore} datumSource="eg" withArea={false} />
      )}
      mediaWorksheet="ea-gen"
      applicability={{
        level: 'KONDISIONAL',
        condition:
          'Untuk distribusi probabilitas umum (peta sel) — trial 1/2/3 dengan target C ≈ 1.0/0.5/1.5; kurva POD I/P per trial = keputusan operator; best trial = POS tertinggi (engine) dikonfirmasi operator.',
      }}
      provenanceSource="engine L-20 + POD N-10/normal (podEffort terevaluasi)"
    />
  ),
  sap: () => (
    <>
      <IamsarSapTab />
      <IamsarWorksheetMedia worksheet="sap" />
    </>
  ),
  eval: () => (
    <IamsarFormChainTab
      statusBarTitle="IAMSAR · 12. Evaluation"
      chain={['iamsar-eval']}
      defaultFormId="iamsar-eval"
      extraPanel={(ctx) => (
        <IamsarPoscChainPanel store={ctx.store} results={ctx.results} setStore={ctx.setStore} />
      )}
      mediaWorksheet="eval"
      applicability={{
        level: 'WAJIB',
        condition:
          'Setelah setiap pencarian — pembaruan peta probabilitas: C = W/S, POD (kurva I/P keputusan operator), MPOC = 1 − POD, POS = POCt-old − POCt-new, POSc kumulatif.',
      }}
      provenanceSource="engine L-29 (podEffort: C, POD N-10/normal, MPOC)"
    />
  ),
  // Batch 6 — penyiapan peta awal App. M (M-1 titik, M-4 garis, M-7 area
  // uniform, M-8 area generalized) + Table M-1/M-2 + Figure M-13 di panel.
  mpm: () => (
    <IamsarFormChainTab
      statusBarTitle="IAMSAR · 13. Initial Probability Maps (App. M)"
      chain={IAMSAR_MAP_PREP_CHAIN}
      defaultFormId="iamsar-mpm-point"
      extraPanel={(ctx) => (
        <IamsarMapPrepPanel store={ctx.store} results={ctx.results} setStore={ctx.setStore} />
      )}
      mediaWorksheet="mpm"
      applicability={{
        level: 'WAJIB',
        condition:
          'Sebelum evaluasi pencarian pertama — peta probabilitas awal: baris 5 dari Table M-1 (fsa nearest), baris 6 cell width dari Table M-2, line datum = cross-section Figure M-13 ÷ divisions.',
      }}
      provenanceSource="Table M-1 (M-9) + Table M-2 (M-10) + Figure M-13 (M-21) VERIFIED print; E = Datum H.2, area = EA 14.a/14.b"
    />
  ),
  ws2: IamsarSweepWidthWorksheet,
  // Datum lanjutan — rantai TWC (K-22) / WC (K-26) / LW (K-28) / E (K-31/32)
  // sebagai tab tersendiri (permintaan operator; satu store bersama dengan
  // tab Datum K-13 — tidak ada duplikasi state).
  'datum-chain': IamsarDatumChainTab,
  'search-pattern': () => (
    <>
      <IamsarPatternWorksheet />
      <IamsarWorksheetMedia worksheet="search-pattern" />
    </>
  ),
  'briefing-debrief': IamsarFormsWorksheet,
  'all-worksheets': IamsarChainSummary,
  // Generator soal versi IAMSAR (deterministik ber-seed) — trigger oleh
  // toggle profil: hanya dirender di dispatcher ini; terapkan plan → form
  // asli IAMSAR via bridge (provenance 'diisi asisten').
  generator: IamsarScenarioGeneratorPanel,
  // Hitung Dasar — COPY FITUR dari profil AusSAR: konversi tanggal/waktu,
  // zona waktu (UTC/WIB/WITA/WIT), jarak, kecepatan, kalkulator S·V·T &
  // A·T·V·S + bank latihan. Komponen mandiri (tanpa state profil) sehingga
  // instance IAMSAR dan AusSAR tidak saling memengaruhi.
  'basic-calc': () => (
    <>
      <BasicCalculation />
      <ChartDistanceGuide />
    </>
  ),
  // Darat IAMSAR — pencarian darat via Tabel N-9 (sweep width visual land)
  // + N-10 (koreksi vegetasi/terrain): pengganti tab AusSAR WS 3/WS 4 yang
  // tidak ada di IAMSAR (inventaris §5: IAMSAR inti = laut/udara; darat
  // memakai App. N darat + App. L). Media: SATU KONTAINER (Peta Laut +
  // Peta Darat utama + ONC via sub-tab — MAP-18).
  land: () => (
    <>
      <IamsarLandSearchPanel />
      <IamsarWorksheetMedia worksheet="land" />
    </>
  ),
  // UPS (spesifikasi plotting bagian A/§8): alat plotting vektor manual untuk
  // AWA/Marine Datum/ukur DD — di profil IAMSAR berdiri sendiri (tanpa state
  // AusSAR; semua prop opsional, leg manual di dalam komponen). UPS bukan
  // peta dasar operasional (MAP-19) — search area/grid tetap di layer peta.
  // Memakai fork IamsarUpsSheet (copy fitur UPSPlotter, instance mandiri).
  ups: () => (
    <div className="space-y-3">
      <div className="rounded-lg border border-slate-200 bg-white p-3 text-xs text-slate-600">
        <p className="font-semibold text-slate-800">Universal Plotting Sheet (UPS) — alat bantu plotting vektor manual</p>
        <p className="mt-1">
          Untuk penjumlahan vektor (AWA, ASW, TWC), plotting posisi datum, dan pengukuran DD
          (IAMSAR App. K: chart, UPS atau calculator). UPS bukan peta dasar operasional —
          hasil koordinat/geometri dipakai kembali di layer peta search area (Peta Laut/Peta Darat
          mengikuti lokasi LKP), bukan penggantinya. LKP/datum/area/vektor ADW di bawah otomatis
          dari worksheet IAMSAR yang sama (tanpa nilai rekaan).
        </p>
      </div>
      <IamsarCaseUps />
    </div>
  ),
};

export default function IamsarTabPanel({ activeTab }: { activeTab: string }) {
  // PREFETCH dokumen worksheet asli (pdf.js) begitu profil IAMSAR dibuka —
  // permintaan operator: template worksheet asli di SEMUA tab muncul LANGSUNG
  // tanpa loading. Dokumen dibagi seluruh tab (cache modul per URL) + bitmap
  // halaman di-cache (LRU) sehingga pindah tab menggambar ulang seketika.
  useEffect(() => {
    prefetchOriginalPdf(iamsarWorksheetDocUrl(IAMSAR_WS_SOURCE_FILE));
  }, []);
  const Panel = PANELS[activeTab];
  if (!Panel) {
    return <ProfileSkeletonPage profile={iamsarProfile} activeTab={activeTab} />;
  }
  return (
    <TabsContent value={activeTab} className="mt-0 space-y-4" key={`iamsar-${activeTab}`}>
      <Panel />
    </TabsContent>
  );
}
