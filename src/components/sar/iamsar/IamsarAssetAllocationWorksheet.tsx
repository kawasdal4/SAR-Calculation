'use client';

/**
 * WORKSHEET ALOKASI ASET SRU — PROFIL IAMSAR (COPY FITUR dari profil AusSAR).
 *
 * Sumber: src/components/sar/AssetAllocationWorksheet.tsx (AusSAR). Disalin
 * sebagai INSTANSI MANDIRI (pola yang sama dengan copy fitur Hitung Dasar &
 * UPS Plotter): state aset, CSP, Exit Point, dan Ao dikelola LOKAL per domain
 * (persist di localStorage) sehingga instance IAMSAR dan AusSAR tidak saling
 * memengaruhi.
 *
 * LEMBAR EST TEMPLATE EXCEL ASLI (permintaan operator): worksheet mengikuti
 * template Formula_IAMSAR.xlsx (sheet "EST Air" alut udara & "EST Mar" alut
 * laut — file asli dipatch, bukan dibuat ulang):
 *  - ENGINE OSE = engine profil AusSAR TANPA EST (faktor 0.85 tidak dipakai):
 *    TSF udara = Tr Go + Tr Back + variable transit (piston 15%/turbin 10%)
 *    + reserve (piston 45'/turbin 30'/heli 30') + TAF (cerah 0'/inter 30'/
 *    tempo 60'); TSF laut = Tr Go + Tr Back; OSE = endurance − TSF.
 *  - Jarak transit diukur DI PETA: 1 menit peta = 1 NM (chartMinutesNm) —
 *    S go = pangkalan → CSP, S back = Exit Point → pangkalan.
 *  - Worksheet BERHENTI di OSE; hasil OSE diteruskan ke worksheet Zta (L-1
 *    baris 4) via matchAssetAllocation.
 *  - Baris NOTES diisi otomatis: mampu/tidak menyapu search area, alasannya,
 *    dan selisih waktunya (tanpa angka rekaan).
 *  - Tombol "Unduh Excel EST" meng-input nilai ke FILE TEMPLATE ASLI
 *    (src/methods/iamsar/forms/exportEstWorksheet.ts).
 *  - Kalkulasi memakai src/methods/iamsar/assetAllocation.ts (modul profil).
 *
 * CSP, Exit Point, dan Ao diisi MANUAL mengikuti hasil worksheet IAMSAR
 * (Datum K-13/K-14 & App. L) — tanpa nilai rekaan. Kalkulasi engine IAMSAR
 * tidak diotak-ek di luar modul profil (pemisahan profil §5b).
 */

import { useState, useMemo, useEffect, useRef } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import {
  Anchor,
  Ship,
  Plane,
  Plus,
  CheckCircle2,
  AlertTriangle,
  Compass,
  Printer,
  FileDown,
  Layers,
} from 'lucide-react';
import { toast } from 'sonner';
import { type LatLng } from '@/lib/sar/sarCalculations';
import CoordinateFieldPopup from '../CoordinateFieldPopup';

import {
  type SruAssetInput,
  type SruType,
  assetDomain,
} from '@/lib/sar/assetAllocation';
import WorksheetSheetBar from '../worksheets/WorksheetSheetBar';
import {
  IAMSAR_ALUT_BANK,
  IAMSAR_BASE_CATEGORY_LABELS,
  IAMSAR_TRANSPORT_BASES,
  type IamsarAlutBankEntry,
} from '@/lib/sar/iamsarAssetBank';
import {
  calculateIamsarAssetAllocationSummary,
  type IamsarAssetRoutesByAsset,
} from '@/methods/iamsar/assetAllocation';
import {
  emptyAssetPatternPlan,
  computeAssetPatternGeometry,
  effectivePlanPoints,
  resolveEffectiveTrackSpacing,
  resolveChainStatus,
  recordChainIteration,
  countTrackSpacingChanges,
  detectOscillation,
  iterationSignature,
  excelGlobalReferenceCheck,
  IAMSAR_EXCEL_GLOBAL_NOTICE,
  type IamsarAssetPatternPlan,
  type ExcelGlobalRefFacility,
} from '@/methods/iamsar/assetPattern';
import { useIamsarFormStoreLive } from '@/lib/sar/useIamsarFormStoreLive';
import {
  iamsarTrackSpacingFacilityResults,
  iamsarFacilityRecommendedSNm,
} from '@/methods/iamsar/decisionAutoFill';
import type { IamsarTrackSpacingFacility } from '@/methods/iamsar/iamsarTrackSpacing';
import IamsarAssetPatternPanel from './IamsarAssetPatternPanel';
import IamsarMultiUnitPanel from './IamsarMultiUnitPanel';
import {
  EST_TEMPLATE_PATH,
} from '@/methods/iamsar/estWorksheet';
import {
  buildEstWorkbookBytes,
} from '@/methods/iamsar/forms/exportEstWorksheet';
import {
  type IamsarAssetCaseEventDetail,
  type IamsarAssetAllocPersist,
  IAMSAR_ASSET_ALLOC_CHANGED_EVENT,
  IAMSAR_ASSET_ALLOC_EMPTY_POS,
  IAMSAR_ASSET_CASE_EVENT,
  readIamsarAssetAllocPersist,
  writeIamsarAssetAllocPersist,
} from '@/lib/sar/iamsarAssetAllocStore';
import IamsarEstOriginalSheet from './IamsarEstOriginalSheet';
import {
  buildEstSheetOverlayItems,
  EST_AIR_PDF_PATH,
  EST_MAR_PDF_PATH,
} from '@/methods/iamsar/estSheetOverlay';
import { overlayEstSheet } from '@/methods/iamsar/estSheetExport';
import { printPdfBlob } from '@/lib/sar/printPdfBlob';
import { prefetchOriginalPdf } from '@/lib/pdf/originalPageLoader';
import { computedIamsarPatternPoints } from '@/lib/sar/iamsarPatternState';

/** Aset kosong — bila belum ada SRU, lembar EST dicetak tampil kosong (paritas
 *  IamsarEstOriginalSheet: builder menerima objek aset walau nilainya kosong). */
const EST_EMPTY_ASSET = {
  id: '',
  name: '',
  type: 'rescue-vessel' as const,
  homeBaseName: '',
  homeBasePos: { lat: 0, lng: 0 },
  transitSpeedKts: 0,
  searchSpeedKts: 0,
  enduranceHours: 0,
  sweepWidthNm: 0,
  assignedSubArea: '-',
};

const SRU_TYPE_LABELS: Record<SruType, string> = {
  'rescue-vessel': 'Rescue Vessel',
  'patrol-boat': 'Patrol Boat (RB)',
  rib: 'Rigid Inflatable Boat (RIB)',
  'sea-rider': 'Sea Rider',
  helicopter: 'Rescue Helicopter',
  'fixed-wing-aircraft': 'Maritime Patrol Aircraft (Fixed-Wing)',
};

// Bank pangkalan penuh (copy data AusSAR: bandara, pelabuhan, terminal/
// dermaga + helipad + kantor SAR) — dikelompokkan per kategori untuk select.
const SRU_BASE_PRESETS = IAMSAR_TRANSPORT_BASES;
const BASE_CATEGORY_ORDER: ReadonlyArray<keyof typeof IAMSAR_BASE_CATEGORY_LABELS> = [
  'bandara', 'pelabuhan', 'terminal-dermaga', 'helipad', 'kantor-sar', 'kantor-pusat',
];

interface IamsarAssetAllocationWorksheetProps {
  /** Domain tab pemanggil: membatasi tombol tambah aset & menegaskan judul. */
  domain: 'udara' | 'laut';
}

export default function IamsarAssetAllocationWorksheet({
  domain,
}: IamsarAssetAllocationWorksheetProps) {
  // Lembar aktif = SRU yang sedang diedit; fallback ke lembar pertama.
  const [activeAssetId, setActiveAssetId] = useState<string>('');
  const [assets, setAssets] = useState<SruAssetInput[]>([]);
  const [csp, setCsp] = useState<LatLng>(IAMSAR_ASSET_ALLOC_EMPTY_POS);
  const [exitPoint, setExitPoint] = useState<LatLng>(IAMSAR_ASSET_ALLOC_EMPTY_POS);
  const [ao, setAo] = useState<number>(0);
  // Waktu keberangkatan per lembar SRU (assetId → "HH:MM") — sumber ETA
  // on-scene (master prompt §5.1/§5.2/§7: ETA = keberangkatan + transit satu
  // arah Tr Go; disimpan di persist domain ini — bukan tipe bersama AusSAR).
  const [depTimeByAsset, setDepTimeByAsset] = useState<Record<string, string>>({});
  // Rencana Search Pattern & Transit Route per lembar SRU (master prompt §3/
  // §12): pattern, track spacing preliminary/final, CSP/Exit Point geometri,
  // override planner, departure/return, status chain & riwayat iterasi.
  const [plansByAsset, setPlansByAsset] = useState<Record<string, IamsarAssetPatternPlan>>({});
  // Tanda persist lokal sudah dimuat — mencegah save default menimpa data.
  const [hydrated, setHydrated] = useState(false);

  // AUTO-WIRING CSP/Exit Point dari Search Pattern yang SUDAH tergambar
  // (permintaan operator: "CSP dan exit point ditentukan otomatis saat search
  // pattern sudah tergambar; nilai S pun belum muncul"). Pattern digambar
  // operator di tab Pola & Plotting (state `sar.iamsar.pattern.v1`); sebelum
  // wiring ini lembar Alokasi Aset TIDAK membacanya — CSP/Exit global tetap
  // 0,0 → lembar EST tanpa rencana per-SRU menampilkan NOTES "BELUM DAPAT
  // DINILAI — CSP/Exit Point belum diisi" dan nilai S go/S back tidak muncul.
  // Keputusan manual planner TETAP MENANG: begitu operator mengedit salah satu
  // titik, sinkronisasi otomatis untuk titik itu berhenti (dapat dipulihkan
  // lewat tombol "Sinkron ulang dari pattern").
  const [patternAutoSource, setPatternAutoSource] = useState<string | null>(null);
  // Titik yang SENGJAHA diedit manual planner (persist — keputusan manual
  // tetap hidup setelah reload). Manual MENANG atas sinkron otomatis;
  // "Sinkron ulang dari pattern" memulihkan sinkronisasi kedua titik.
  const [manualPoints, setManualPoints] = useState<{ csp: boolean; exit: boolean }>({ csp: false, exit: false });
  // Mirror terbaru state untuk listener event berumur panjang (closureEffect
  // adopt/autowiring tidak perlu re-registrasi setiap render).
  const cspRef = useRef(csp);
  const exitRef = useRef(exitPoint);
  const aoRef = useRef(ao);
  const manualPointsRef = useRef(manualPoints);
  cspRef.current = csp;
  exitRef.current = exitPoint;
  aoRef.current = ao;
  manualPointsRef.current = manualPoints;
  const lastAutoRef = useRef<{ csp: LatLng | null; exit: LatLng | null }>({ csp: null, exit: null });
  const posEquals = (a: LatLng | null, b: LatLng | null): boolean =>
    a !== null && b !== null && a.lat === b.lat && a.lng === b.lng;

  /**
   * Terapkan CSP/Exit Point otomatis dari Search Pattern yang SUDAH tergambar
   * di tab Pola & Plotting (SATU sumber logika untuk mount, event pattern
   * live, dan tombol "Sinkron ulang"). Aturan:
   *  - pattern belum tergambar → label auto dikosongkan, nilai tidak disentuh;
   *  - titik manual (manualPoints) TIDAK ditimpa otomatis — kecuali nilai
   *    manual itu masih persis nilai auto sebelumnya (operator belum
   *    mengubah apa pun) atau `force` (tombol sinkron ulang);
   *  - nilai tidak berubah → tidak ada setState (tanpa loop render).
   */
  const applyPatternAuto = (
    cspCur: LatLng,
    exitCur: LatLng,
    manual: { csp: boolean; exit: boolean },
    force = false,
  ): void => {
    const auto = computedIamsarPatternPoints();
    if (!auto) {
      setPatternAutoSource(null);
      return;
    }
    const source = `Pola ${auto.code} (S ${auto.trackSpacingNm} NM) — tab Pola & Plotting`;
    let changed = false;
    const sync = (kind: 'csp' | 'exit', autoPos: LatLng, cur: LatLng, isManual: boolean): void => {
      const lastAuto = kind === 'csp' ? lastAutoRef.current.csp : lastAutoRef.current.exit;
      if (isManual && !force && !posEquals(cur, lastAuto)) return; // manual menang
      if (!posEquals(cur, autoPos)) {
        if (kind === 'csp') setCsp(autoPos);
        else setExitPoint(autoPos);
        changed = true;
      }
      if (kind === 'csp') lastAutoRef.current.csp = autoPos;
      else lastAutoRef.current.exit = autoPos;
    };
    sync('csp', auto.csp, cspCur, manual.csp);
    sync('exit', auto.exit, exitCur, manual.exit);
    if (changed || force) setPatternAutoSource(source);
  };

  // Sinkron saat mount/hydration (pattern tergambar sebelumnya langsung mengisi).
  useEffect(() => {
    if (!hydrated) return;
    applyPatternAuto(csp, exitPoint, manualPoints);
  }, [hydrated, domain]);
  // Ikuti perubahan pattern LIVE — operator menggambar/mengubah pola di tab
  // Pola & Plotting lalu kembali ke tab ini (juga saat event input dari
  // dialog Keputusan IAMSAR yang menulis pola lewat applyIamsarPatternInputPatch).
  useEffect(() => {
    const resync = () => applyPatternAuto(csp, exitPoint, manualPoints);
    window.addEventListener('sar:iamsar-pattern-changed', resync);
    window.addEventListener('sar:iamsar-pattern-input-updated', resync);
    return () => {
      window.removeEventListener('sar:iamsar-pattern-changed', resync);
      window.removeEventListener('sar:iamsar-pattern-input-updated', resync);
    };
  }, [hydrated, csp, exitPoint, manualPoints]);
  /** Sinkron ulang PAKSA kedua titik dari pattern — mengembalikan sinkronisasi
   *  otomatis yang berhenti karena edit manual (flag manual direset). */
  const resyncFromPattern = () => {
    setManualPoints({ csp: false, exit: false });
    applyPatternAuto(csp, exitPoint, { csp: false, exit: false }, true);
  };
  /** Edit manual titik — menandai titik itu manual (persist; otomatis berhenti). */
  const editPointManually = (kind: 'csp' | 'exit', patch: Partial<LatLng>) => {
    setManualPoints((prev) => ({ ...prev, [kind]: true }));
    if (kind === 'csp') setCsp((prev) => ({ ...prev, ...patch }));
    else setExitPoint((prev) => ({ ...prev, ...patch }));
  };

  // Muat persist lokal (khusus IAMSAR — tidak menyentuh state profil AusSAR).
  // Konteks operasi (CSP/Exit Point & Ao) = referensi level OPERASI yang sama
  // dengan pasangan GLOBAL ekspor Excel (§18.3) — dipakai BERSAMA kedua tab
  // domain: bila domain ini belum mengisi, pakai pasangan domain lain agar
  // nilai S go/S back (jarak pangkalan → CSP/Exit) langsung muncul di lembar
  // EST tanpa harus mengisi ulang di tiap tab (penyebab "Nilai S belum
  // muncul" — pengisian di tab laut tidak terbaca tab udara, dan sebaliknya).
  useEffect(() => {
    const saved = readIamsarAssetAllocPersist(domain);
    const other = readIamsarAssetAllocPersist(domain === 'udara' ? 'laut' : 'udara');
    if (saved.assets.length > 0) setAssets(saved.assets);
    const effCsp = saved.csp.lat !== 0 || saved.csp.lng !== 0 ? saved.csp : other.csp;
    const effExit = saved.exitPoint.lat !== 0 || saved.exitPoint.lng !== 0 ? saved.exitPoint : other.exitPoint;
    const effAo = saved.ao > 0 ? saved.ao : other.ao;
    if (effCsp.lat !== 0 || effCsp.lng !== 0) setCsp(effCsp);
    if (effExit.lat !== 0 || effExit.lng !== 0) setExitPoint(effExit);
    if (effAo > 0) setAo(effAo);
    if (saved.depTimeByAsset) setDepTimeByAsset(saved.depTimeByAsset);
    if (saved.plansByAsset) setPlansByAsset(saved.plansByAsset);
    if (saved.manualPoints) setManualPoints({ csp: saved.manualPoints.csp === true, exit: saved.manualPoints.exit === true });
    setHydrated(true);
  }, [domain]);

  // PREFETCH dokumen lembar EST asli (pdf.js) — permintaan operator: worksheet
  // tampil LANGSUNG seperti tab lain tanpa loading (cache dibagi semua tab).
  useEffect(() => {
    prefetchOriginalPdf(EST_AIR_PDF_PATH);
    prefetchOriginalPdf(EST_MAR_PDF_PATH);
  }, []);

  // Simpan setiap perubahan setelah hydration (instansi mandiri per domain).
  useEffect(() => {
    if (!hydrated) return;
    writeIamsarAssetAllocPersist(domain, { assets, csp, exitPoint, ao, depTimeByAsset, manualPoints, plansByAsset } satisfies IamsarAssetAllocPersist);
  }, [domain, hydrated, assets, csp, exitPoint, ao, depTimeByAsset, manualPoints, plansByAsset]);

  // Konteks operasi LINTAS DOMAIN (paritas pasangan GLOBAL ekspor Excel §18.3):
  // CSP/Exit Point & Ao yang diisi pada tab ini langsung dipakai tab domain
  // lain (udara ↔ laut) — cukup mengisi SATU kali untuk kedua lembar; inilah
  // yang membuat nilai S go/S back di lembar EST tab lain ikut muncul.
  useEffect(() => {
    if (!hydrated) return;
    if ((csp.lat === 0 && csp.lng === 0) && (exitPoint.lat === 0 && exitPoint.lng === 0) && ao <= 0) return;
    const otherDomain = domain === 'udara' ? 'laut' : 'udara';
    const other = readIamsarAssetAllocPersist(otherDomain);
    const sameCsp = other.csp.lat === csp.lat && other.csp.lng === csp.lng;
    const sameExit = other.exitPoint.lat === exitPoint.lat && other.exitPoint.lng === exitPoint.lng;
    const sameAo = other.ao === ao;
    if (sameCsp && sameExit && sameAo) return;
    writeIamsarAssetAllocPersist(otherDomain, { ...other, csp, exitPoint, ao });
  }, [domain, hydrated, csp, exitPoint, ao]);

  // "Bersihkan Semua" profil IAMSAR (page.tsx) menyiarkan event ini —
  // kosongkan instansi alokasi aset IAMSAR juga.
  useEffect(() => {
    const onClear = () => {
      setAssets([]);
      setCsp(IAMSAR_ASSET_ALLOC_EMPTY_POS);
      setExitPoint(IAMSAR_ASSET_ALLOC_EMPTY_POS);
      setAo(0);
      setDepTimeByAsset({});
      setPlansByAsset({});
      setActiveAssetId('');
    };
    window.addEventListener('sar:iamsar-assets-clear', onClear);
    return () => window.removeEventListener('sar:iamsar-assets-clear', onClear);
  }, []);

  // Lembar dari ekstraksi soal kasus (tool AI set_iamsar_asset_allocation_case
  // via handler page.tsx — 1 alut = 1 lembar): page.tsx menulis localStorage
  // domain ini lalu menyiarkan event live-sync. Instansi yang sedang ter-mount
  // (tab domain itu aktif) menerima event dan menambah/memperbarui lembar SRU
  // tanpa reload; instansi domain lain memuat dari localStorage saat di-mount.
  useEffect(() => {
    const onCase = (event: Event) => {
      const detail = (event as CustomEvent<IamsarAssetCaseEventDetail>).detail;
      if (!detail || detail.domain !== domain || !detail.asset) return;
      const incoming = detail.asset;
      setAssets((prev) => {
        const existing = prev.find((asset) => asset.id === incoming.id
          || (incoming.name.trim() !== ''
            && asset.name.trim().toLowerCase() === incoming.name.trim().toLowerCase()));
        if (existing) {
          return prev.map((asset) => (asset.id === existing.id ? { ...incoming, id: existing.id } : asset));
        }
        return [...prev, incoming];
      });
      setActiveAssetId(incoming.id);
    };
    window.addEventListener(IAMSAR_ASSET_CASE_EVENT, onCase);
    return () => window.removeEventListener(IAMSAR_ASSET_CASE_EVENT, onCase);
  }, [domain]);

  // Keputusan dari popup Notifikasi / Multi-Unit Planner (Decision Center —
  // writeIamsarAssetAllocPersist) langsung DIADOPSI worksheet yang ter-mount:
  // keputusan per SRU (call sign, altitude, ETA, commence, urutan, peran) ke
  // plansByAsset, CSP/Exit/Ao lintas domain. Aman dari loop simpan-sendiri:
  // event hasil simpanan worksheet ini memuat state yang sama → JSON
  // identik → setter mengembalikan referensi lama (tanpa re-render). Titik
  // yang diedit manual di tab ini TIDAK ditimpa (manual menang).
  useEffect(() => {
    if (!hydrated) return;
    const adopt = (event: Event) => {
      const detail = (event as CustomEvent<{ domain?: string }>).detail;
      if (detail?.domain && detail.domain !== domain) return;
      const saved = readIamsarAssetAllocPersist(domain);
      const sameJson = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);
      setPlansByAsset((prev) => {
        const next = saved.plansByAsset ?? {};
        return sameJson(prev, next) ? prev : next;
      });
      setDepTimeByAsset((prev) => {
        const next = saved.depTimeByAsset ?? {};
        return sameJson(prev, next) ? prev : next;
      });
      setAssets((prev) => (sameJson(prev, saved.assets) ? prev : saved.assets));
      const samePos = (a: LatLng, b: LatLng): boolean => a.lat === b.lat && a.lng === b.lng;
      if (!manualPointsRef.current.csp && !samePos(saved.csp, cspRef.current)) setCsp(saved.csp);
      if (!manualPointsRef.current.exit && !samePos(saved.exitPoint, exitRef.current)) setExitPoint(saved.exitPoint);
      if (saved.ao !== aoRef.current) setAo(saved.ao);
    };
    window.addEventListener(IAMSAR_ASSET_ALLOC_CHANGED_EVENT, adopt);
    return () => window.removeEventListener(IAMSAR_ASSET_ALLOC_CHANGED_EVENT, adopt);
  }, [domain, hydrated]);

  // Kalkulasi versi IAMSAR — TANPA penghitungan EST (lihat header modul).
  // Track spacing & rute per-SRU: S final (baris 10 EA kolom tertaut) menang
  // atas S preliminary; CSP/Exit Point dari geometri pattern lembar (atau
  // Planner Override) menang atas CSP/Exit global domain (fallback legacy).
  const { store: formStore, results: formResults } = useIamsarFormStoreLive();
  const eaColumnSnm = (col: number): number | null => {
    const v = parseFloat(formStore.values[`ea.c${col}.s`]?.trim() ?? '');
    return Number.isFinite(v) && v > 0 ? v : null;
  };
  const eaColumns = useMemo(() => {
    return Array.from({ length: 5 }, (_, i) => ({
      col: i + 1,
      soNm: formResults.ea?.soByColumn?.[i] ?? null,
      sNm: formResults.ea?.columns?.[i]?.sNm ?? eaColumnSnm(i + 1),
    }));

  }, [formResults.ea, formStore.values]);

  // Rantai track spacing S dari tabel/kurva IAMSAR (App. N: Wu × fw × fv = W
  // → So = W/Co → nearest assignable) — sumber pilihan chip pada field S
  // (permintaan operator: S tidak menyusahkan user; worksheet Alokasi Aset
  // memakai S + jarak transit go/back untuk TSF → OSE → Zta).
  const spacingFacilities = useMemo<IamsarTrackSpacingFacility[]>(() => {
    const entries = assets.map((asset) => ({
      asset,
      plan: plansByAsset[asset.id] ?? null,
      domain,
      depTime: depTimeByAsset[asset.id] ?? '',
    }));
    return iamsarTrackSpacingFacilityResults(formStore, formResults, entries);
  }, [assets, plansByAsset, formStore, formResults, domain, depTimeByAsset]);

  // ===== AUTO-ADOPT S (laporan operator: "worksheet Alokasi Aset nilai S
  // belum muncul, sehingga worksheet Zta belum ada nilai S") =====
  // Sebelumnya S (sweepWidthNm) hanya terisi setelah tombol "Simpan keputusan"
  // Pusat Keputusan ditekan — padahal rantai tabel IAMSAR sudah bisa
  // menghasilkan nilai itu. Sekarang lembar Alokasi Aset MENGADOPSI rekomendasi
  // sistem OTOMATIS begitu tersedia (prinsip "user tidak perlu cari-cari nilai
  // di table/kurva, semua harus berjalan otomatis"):
  //  - hanya lembar yang masih KOSONG (sweepWidthNm = 0) — ketikan planner/
  //    keputusan tersimpan SELALU menang (aturan b.2);
  //  - alut udara tanpa altitude memakai pilihan per-baris Tabel N-5/N-6
  //    (baris dengan W terbesar) dan baris altitude itu dicatat ke rencana
  //    (searchAltitudeM) bila masih kosong — S dan altitude tetap satu keputusan
  //    yang konsisten dengan lookup WS2;
  //  - domain pasangan (udara ↔ laut) ikut diisi lewat persist langsung —
  //    paritas lintas domain yang sama dengan CSP/Exit Point (§ konteks operasi).
  // Tanpa loop: nilai sama → setState mengembalikan referensi lama; lembar yang
  // sudah terisi tidak disentuh lagi.
  useEffect(() => {
    if (!hydrated || spacingFacilities.length === 0) return;
    const adoptPlanAltitude = (
      assetId: string,
      plan: IamsarAssetPatternPlan | undefined,
      altitudeM: number,
    ): IamsarAssetPatternPlan | null => {
      if (altitudeM <= 0) return null;
      if ((plan?.searchAltitudeM ?? 0) > 0) return null;
      return { ...emptyAssetPatternPlan(assetId), ...(plan ?? {}), searchAltitudeM: altitudeM };
    };
    // Domain tab ini: patch state lokal — efek save di atas yang menulis persist.
    // FIX LOOP RENDER (akar "Application error: client-side exception" saat
    // membuka Pusat Keputusan — React #185 Maximum update depth): updater lama
    // `setAssets(prev => prev.map(...))` mengembalikan ARRAY BARU WALAUI tidak
    // ada adopsi → render ulang → memo spacingFacilities (deps `assets`)
    // beridentitas baru → efek ini jalan lagi → setAssets lagi → loop ~1000×
    // (teramati instrumentasi console: adoptEffectRun 1000+ kali). Kini hasil
    // dihitung dari state saat ini dan HANYA setState bila ada item yang benar
    // benar berubah (referensi lama dikembalikan → React bailout → konvergen).
    let adoptedAny = false;
    const nextAssets = assets.map((asset) => {
      if (asset.sweepWidthNm > 0) return asset;
      const facility = spacingFacilities.find((f) => f.facilityId === asset.id);
      if (!facility) return asset;
      const rec = iamsarFacilityRecommendedSNm(facility);
      if (!rec) return asset;
      adoptedAny = true;
      return { ...asset, sweepWidthNm: rec.sNm };
    });
    if (nextAssets.some((asset, index) => asset !== assets[index])) setAssets(nextAssets);
    setPlansByAsset((prev) => {
      const next = { ...prev };
      let changed = false;
      for (const facility of spacingFacilities) {
        // Altitude diadopsi untuk SEMUA aset yang punya facility (bug laporan
        // operator "kolom Altitude (m) panel Multi-Unit masih kosong"): guard
        // lama `sweepWidthNm === 0` mengunci altitude bersama S — begitu S
        // terisi, altitude tidak pernah diadopsi lagi. Guard altitude sendiri
        // sudah ada di adoptPlanAltitude (plan.searchAltitudeM > 0 menang).
        if (!assets.some((a) => a.id === facility.facilityId)) continue;
        const rec = iamsarFacilityRecommendedSNm(facility);
        const altitudeM = rec?.altitudePick?.altitudeM ?? 0;
        const patched = adoptPlanAltitude(facility.facilityId, next[facility.facilityId], altitudeM);
        if (patched) {
          next[facility.facilityId] = patched;
          changed = true;
        }
      }
      return changed ? next : prev;
    });
    // Domain pasangan: baca persist → hitung rantai S yang sama → tulis.
    const otherDomain = domain === 'udara' ? 'laut' : 'udara';
    const otherPersist = readIamsarAssetAllocPersist(otherDomain);
    if (otherPersist.assets.length > 0) {
      const otherEntries = otherPersist.assets.map((asset) => ({
        asset,
        plan: otherPersist.plansByAsset?.[asset.id] ?? null,
        domain: otherDomain,
        depTime: otherPersist.depTimeByAsset?.[asset.id] ?? '',
      } as const));
      const otherFacilities = iamsarTrackSpacingFacilityResults(formStore, formResults, otherEntries);
      const otherAssets = otherPersist.assets.map((asset) => {
        if (asset.sweepWidthNm > 0) return asset;
        const facility = otherFacilities.find((f) => f.facilityId === asset.id);
        if (!facility) return asset;
        const rec = iamsarFacilityRecommendedSNm(facility);
        if (!rec) return asset;
        adoptedAny = true;
        return { ...asset, sweepWidthNm: rec.sNm };
      });
      const plans = { ...(otherPersist.plansByAsset ?? {}) };
      let plansChanged = false;
      for (const facility of otherFacilities) {
        const asset = otherAssets.find((a) => a.id === facility.facilityId);
        // Paritas domain pasangan: altitude diadopsi terlepas dari S (guard di
        // adoptPlanAltitude — plan.searchAltitudeM > 0 menang).
        if (!asset) continue;
        const rec = iamsarFacilityRecommendedSNm(facility);
        const altitudeM = rec?.altitudePick?.altitudeM ?? 0;
        const patched = adoptPlanAltitude(facility.facilityId, plans[facility.facilityId], altitudeM);
        if (patched) {
          plans[facility.facilityId] = patched;
          plansChanged = true;
        }
      }
      if (otherAssets.some((a, i) => a !== otherPersist.assets[i]) || plansChanged) {
        writeIamsarAssetAllocPersist(otherDomain, {
          ...otherPersist,
          assets: otherAssets,
          plansByAsset: plansChanged ? plans : otherPersist.plansByAsset,
        });
      }
    }
    if (adoptedAny) {
      toast.info('Track spacing S (NM) diisi otomatis dari tabel/kurva IAMSAR', {
        description: 'S nearest assignable (App. N → So = W/Co → baris 10 EA) diterapkan pada lembar yang masih kosong — nilai isian manual planner tidak ditimpa.',
      });
    }
  }, [hydrated, spacingFacilities, domain, formStore, formResults]);

  /**
   * Titik rute efektif satu rencana pola (geometri/Planner Override):
   *  - `undefined` = tanpa rencana (code '') → fallback CSP/Exit global (legacy §12);
   *  - `null` = rencana AKTIF tetapi titik belum lengkap (mis. Contour Search
   *    OS tanpa Planner Override) → FAIL-CLOSED §18.1 — pemanggil JANGAN
   *    jatuh ke CSP/Exit global (tanpa perkiraan geometri).
   */
  const planRoutePoints = (plan: IamsarAssetPatternPlan | undefined): { csp: LatLng; exit: LatLng } | null | undefined => {
    if (!plan || plan.code === '') return undefined;
    const eaS = plan.eaColumn >= 1 ? eaColumnSnm(plan.eaColumn) : null;
    const effS = resolveEffectiveTrackSpacing(plan, eaS);
    const geometry = computeAssetPatternGeometry(plan, effS.sNm);
    const points = effectivePlanPoints(plan, geometry, effS.sNm);
    if (!points.csp || !points.exit) return null;
    return { csp: points.csp, exit: points.exit };
  };

  // Rute per lembar + daftar lembar DIBLOKIR (rencana aktif titik belum
  // lengkap — fail-closed §18.1, tidak boleh memakai CSP/Exit global).
  const routePlans = useMemo<{ routes: IamsarAssetRoutesByAsset; blockedAssetIds: Set<string> }>(() => {
    const routes: IamsarAssetRoutesByAsset = {};
    const blockedAssetIds = new Set<string>();
    for (const a of assets) {
      const pts = planRoutePoints(plansByAsset[a.id]);
      if (pts === undefined) continue; // tanpa rencana → fallback global (legacy)
      if (pts === null) {
        blockedAssetIds.add(a.id); // fail-closed §18.1 — transit tidak dihitung
        continue;
      }
      const plan = plansByAsset[a.id]!;
      routes[a.id] = {
        csp: pts.csp,
        exitPoint: pts.exit,
        goFrom: plan.departurePos ?? undefined,
        backTo: plan.returnPos ?? undefined,
        goSpeedKts: plan.transitSpeedGoKts > 0 ? plan.transitSpeedGoKts : undefined,
        backSpeedKts: plan.transitSpeedBackKts > 0 ? plan.transitSpeedBackKts : undefined,
      };
    }
    return { routes, blockedAssetIds };
  }, [assets, plansByAsset, formStore.values['ea.c1.s'], formStore.values['ea.c2.s'], formStore.values['ea.c3.s'], formStore.values['ea.c4.s'], formStore.values['ea.c5.s']]);

  const summary = useMemo(() => {
    return calculateIamsarAssetAllocationSummary(assets, csp, exitPoint, ao, routePlans.routes, routePlans.blockedAssetIds);
  }, [assets, csp, exitPoint, ao, routePlans]);
  const hasValidAssets = summary.perAsset.some((result) => result.isValid);
  const activeAsset = assets.find((asset) => asset.id === activeAssetId) ?? assets[0];
  const activeResult = activeAsset
    ? summary.perAsset.find((result) => result.asset.id === activeAsset.id)
    : undefined;
  const activeDomain = activeAsset ? assetDomain(activeAsset.type) : domain;

  // ===== Rencana Search Pattern lembar AKTIF (master prompt §3/§10/§11) =====
  const activePlan = useMemo(() => {
    if (!activeAsset) return undefined;
    return plansByAsset[activeAsset.id] ?? emptyAssetPatternPlan(activeAsset.id);
  }, [activeAsset, plansByAsset]);

  const activePattern = useMemo(() => {
    if (!activePlan) return undefined;
    const eaS = activePlan.eaColumn >= 1 ? eaColumnSnm(activePlan.eaColumn) : null;
    const effS = resolveEffectiveTrackSpacing(activePlan, eaS);
    const geometry = computeAssetPatternGeometry(activePlan, effS.sNm);
    const points = effectivePlanPoints(activePlan, geometry, effS.sNm);
    return { effS, geometry, points };
     
  }, [activePlan, formStore.values['ea.c1.s'], formStore.values['ea.c2.s'], formStore.values['ea.c3.s'], formStore.values['ea.c4.s'], formStore.values['ea.c5.s']]);

  // Kolom Zta fasilitas aktif dari engine Zta yang SAMA (formResults.zta,
  // derivasi via snapshot alokasi — bukan duplikasi engine): dampak perubahan
  // rantai terhadap Z (baris 13, NM²) dicatat di riwayat iterasi (§18.2.3).
  const ztaColumnForActive = activeAsset && formResults.zta
    ? formResults.zta.columns.find((col) => col.allocation?.assetId === activeAsset.id) ?? null
    : null;

  // Signature hasil berjalan (S, CSP, Exit, TrGo/TrBack jarak & waktu, OSE, Z)
  // — perubahan apapun = satu iterasi baru pada riwayat berbatas (§18.2).
  const iterValues = activePattern && activePlan && activePlan.code !== ''
    && activePattern.points.csp !== null && activePattern.points.exit !== null
    ? {
      sNm: activePattern.effS.sNm,
      sSource: activePattern.effS.source,
      csp: activePattern.points.csp,
      exit: activePattern.points.exit,
      transitGoNm: activeResult && activeResult.transitGoDistanceNm > 0 ? activeResult.transitGoDistanceNm : null,
      transitBackNm: activeResult && activeResult.transitBackDistanceNm > 0 ? activeResult.transitBackDistanceNm : null,
      transitGoMin: activeResult && activeResult.transitGoHours > 0 ? activeResult.transitGoHours * 60 : null,
      transitBackMin: activeResult && activeResult.transitBackHours > 0 ? activeResult.transitBackHours * 60 : null,
      oseMinutes: activeResult?.oseMinutes ?? null,
      ztaNm2: ztaColumnForActive?.zNm2 ?? null,
    }
    : null;
  const currentSig = iterValues ? iterationSignature(iterValues) : null;
  const patternStatus: ReturnType<typeof resolveChainStatus> = activePattern && activePlan
    ? resolveChainStatus({
      plan: activePlan,
      sNm: activePattern.effS.sNm,
      sSource: activePattern.effS.source,
      pointsOk: activePattern.points.csp !== null && activePattern.points.exit !== null,
      sChangeCount: countTrackSpacingChanges(activePlan),
      oscillating: detectOscillation(activePlan),
      lastRecordedSig: activePlan.history.length > 0
        ? iterationSignature(activePlan.history[activePlan.history.length - 1])
        : null,
      currentSig,
    })
    : 'initial-estimate';

  // Catat iterasi berjalan bila signature berubah (riwayat dedupe by sig —
  // tidak ada loop render: nilai sama → recordChainIteration mengembalikan
  // objek lama → state tidak berubah).
  const iterRef = useRef<{ sig: string; entry: Parameters<typeof recordChainIteration>[1] } | null>(null);
  iterRef.current = currentSig && iterValues && activePattern
    ? {
      sig: currentSig,
      entry: {
        ...iterValues,
        trigger: activePattern.effS.source === 'ea-final'
          ? 'ea-final'
          : activePattern.effS.source === 'preliminary' ? 'preliminary' : 'parameter',
      },
    }
    : null;
  useEffect(() => {
    const cur = iterRef.current;
    if (!cur || !activeAsset) return;
    setPlansByAsset((prev) => {
      const existing = prev[activeAsset.id];
      if (!existing) return prev;
      const next = recordChainIteration(existing, cur.entry);
      if (next === existing) return prev;
      return { ...prev, [activeAsset.id]: next };
    });
     
  }, [currentSig, activeAssetId, domain]);

  /** Perbarui rencana pola lembar (patch aditif — field lain tetap). */
  const updatePlan = (assetId: string, patch: Partial<IamsarAssetPatternPlan>) => {
    setPlansByAsset((prev) => ({
      ...prev,
      [assetId]: { ...(prev[assetId] ?? emptyAssetPatternPlan(assetId)), ...patch },
    }));
  };
  /** Simpan override CSP/Exit TERPISAH dari geometri + alasan + identitas
   *  planner + waktu + S saat disimpan (metadata §18.1.6). */
  const setPointOverride = (assetId: string, kind: 'csp' | 'exit', pos: LatLng, reason: string, by: string) => {
    setPlansByAsset((prev) => {
      const base = prev[assetId] ?? emptyAssetPatternPlan(assetId);
      const eaS = base.eaColumn >= 1 ? eaColumnSnm(base.eaColumn) : null;
      const effS = resolveEffectiveTrackSpacing(base, eaS);
      return {
        ...prev,
        [assetId]: {
          ...base,
          [kind === 'csp' ? 'cspOverride' : 'exitOverride']: {
            pos,
            reason,
            by: by.trim(),
            ackSnm: effS.sNm ?? 0,
            setAt: new Date().toISOString(),
          },
        },
      };
    });
  };
  const clearPointOverride = (assetId: string, kind: 'csp' | 'exit') => {
    setPlansByAsset((prev) => {
      const base = prev[assetId] ?? emptyAssetPatternPlan(assetId);
      return { ...prev, [assetId]: { ...base, [kind === 'csp' ? 'cspOverride' : 'exitOverride']: null } };
    });
  };
  const toggleConfirmPlan = (assetId: string) => {
    setPlansByAsset((prev) => {
      const base = prev[assetId] ?? emptyAssetPatternPlan(assetId);
      if (base.confirmed) {
        // Batal konfirmasi — hasil kembali mengikuti rantai iterasi normal.
        return { ...prev, [assetId]: { ...base, confirmed: false, confirmedSig: null } };
      }
      // §18.2.7: konfirmasi MENGUNCI signature iterasi yang dilihat planner —
      // perubahan apa pun setelah ini = rencana TIDAK final lagi (ditampilkan,
      // menunggu konfirmasi ulang; tidak dikunci otomatis — §18.2.8).
      const sig = currentSig
        ?? (base.history.length > 0 ? iterationSignature(base.history[base.history.length - 1]) : null);
      return { ...prev, [assetId]: { ...base, confirmed: true, confirmedSig: sig } };
    });
  };

  const addAsset = (type: SruType) => {
    const newAsset: SruAssetInput = {
      id: `sru-${Date.now()}`,
      name: '',
      type,
      homeBaseName: '',
      homeBasePos: { lat: 0, lng: 0 },
      transitSpeedKts: 0,
      searchSpeedKts: 0,
      enduranceHours: 0,
      sweepWidthNm: 0,
      assignedSubArea: '-',
    };
    setAssets((prev) => [...prev, newAsset]);
    setActiveAssetId(newAsset.id);
  };

  // Tambah lembar dari BANK ASET (copy data alut udara & laut AusSAR →
  // IAMSAR): nama/callsign, tipe, pangkalan (teks bank + koordinat hasil
  // resolusi bank lokasi), dan spesifikasi kecepatan/endurance terisi
  // otomatis — operator tinggal melengkapi S (track spacing) & sub-area.
  const addAssetFromBank = (entry: IamsarAlutBankEntry) => {
    const newAsset: SruAssetInput = {
      id: `sru-${Date.now()}`,
      name: entry.hullNo?.trim() || entry.name,
      type: entry.sruType,
      homeBaseName: entry.homeBaseName?.trim() || '',
      homeBasePos: entry.homeBasePos ? { ...entry.homeBasePos } : { lat: 0, lng: 0 },
      transitSpeedKts: entry.specs.tasMaxKts ?? 0,
      searchSpeedKts: entry.specs.tasSearchKts ?? 0,
      enduranceHours: entry.specs.enduranceHours ?? 0,
      sweepWidthNm: 0,
      assignedSubArea: '-',
    };
    setAssets((prev) => [...prev, newAsset]);
    setActiveAssetId(newAsset.id);
  };

  /** Bank alut per domain tab (urut VERIFIED dulu — pola generator). */
  const bankAlut = useMemo(() => {
    return IAMSAR_ALUT_BANK
      .filter((entry) => entry.domain === domain)
      .sort((a, b) => (a.verification === 'VERIFIED' ? 0 : 1) - (b.verification === 'VERIFIED' ? 0 : 1));
  }, [domain]);

  const removeAsset = (id: string) => {
    if (assets.length <= 1) return;
    const remaining = assets.filter((a) => a.id !== id);
    setAssets(remaining);
    if (activeAsset?.id === id) {
      setActiveAssetId(remaining[0]?.id ?? '');
    }
  };

  const updateAsset = <K extends keyof SruAssetInput>(id: string, field: K, val: SruAssetInput[K]) => {
    setAssets((prev) => prev.map((a) => {
      if (a.id !== id) return a;
      return { ...a, [field]: val };
    }));
  };

  // §18.3 — status batasan ekspor untuk banner UI (rute live domain ini):
  // ekspor Excel TETAP memakai pasangan CSP/Exit GLOBAL; peringatan bila
  // fasilitas memiliki pasangan berbeda. Template tidak diubah.
  const excelCheckLive = useMemo(() => {
    const facilities: ExcelGlobalRefFacility[] = Object.entries(routePlans.routes).map(([assetId, r]) => {
      const a = assets.find((x) => x.id === assetId);
      return { assetId, label: a?.name?.trim() || assetId, csp: r.csp, exit: r.exitPoint };
    });
    return excelGlobalReferenceCheck(facilities, csp, exitPoint);
  }, [routePlans, assets, csp, exitPoint]);

  // Unduh file Excel TEMPLATE ASLI (Formula_IAMSAR.xlsx — bukan generate
  // ulang): nilai lembar EST kedua domain di-INPUT ke sel milik template
  // (patch in-place, formula asli tetap hidup). 1 alut = 1 lembar EST Air /
  // EST Mar; header dari data lembar (ekstraksi soal Kasus AI Asisten);
  // worksheet berhenti di OSE — hasil OSE dipakai worksheet Zta.
  const [exportingEst, setExportingEst] = useState(false);
  // ===== CETAK/UNDUH PDF LEMBAR EST — worksheet asli + overlay SAJA ======
  // Permintaan operator: hasil tombol cetak/ekspor = lembar EST template
  // ASLI + nilai overlay (PDF pdf-lib), tanpa kartu/tabel aplikasi lain.
  // printPdfBlob mencetak PDF lewat iframe tersembunyi → preview print
  // menampilkan PDF lembar itu saja (bukan halaman app).
  const [estPdfBusy, setEstPdfBusy] = useState<'' | 'cetak' | 'unduh'>('');
  const buildEstPdf = async () => {
    const pdfPath = domain === 'udara' ? EST_AIR_PDF_PATH : EST_MAR_PDF_PATH;
    const res = await fetch(pdfPath);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const bytes = new Uint8Array(await res.arrayBuffer());
    const items = buildEstSheetOverlayItems(domain, { asset: activeAsset ?? EST_EMPTY_ASSET, result: activeResult });
    const r = await overlayEstSheet(bytes, items);
    return {
      blob: new Blob([r.bytes as BlobPart], { type: 'application/pdf' }),
      drawn: r.drawn,
    };
  };
  const handlePrintEstPdf = async () => {
    if (estPdfBusy) return;
    setEstPdfBusy('cetak');
    try {
      const { blob, drawn } = await buildEstPdf();
      toast.success(`Mencetak lembar EST asli + overlay (${drawn} isian) — preview cetak berisi lembar ini saja.`);
      await printPdfBlob(blob);
    } catch (err) {
      console.error('Gagal menyiapkan PDF EST:', err);
      toast.error(err instanceof Error ? err.message : 'Gagal menyiapkan PDF EST.');
    } finally {
      setEstPdfBusy('');
    }
  };
  const handleDownloadEstPdf = async () => {
    if (estPdfBusy) return;
    setEstPdfBusy('unduh');
    try {
      const { blob, drawn } = await buildEstPdf();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = domain === 'udara' ? 'Formula_IAMSAR_EST_Air_Terisi.pdf' : 'Formula_IAMSAR_EST_Mar_Terisi.pdf';
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      toast.success(`PDF lembar EST asli + overlay (${drawn} isian) berhasil diunduh.`);
    } catch (err) {
      console.error('Gagal menyiapkan PDF EST:', err);
      toast.error(err instanceof Error ? err.message : 'Gagal menyiapkan PDF EST.');
    } finally {
      setEstPdfBusy('');
    }
  };

  const handleExportEstExcel = async () => {
    setExportingEst(true);
    try {
      const current = readIamsarAssetAllocPersist(domain);
      const other = readIamsarAssetAllocPersist(domain === 'udara' ? 'laut' : 'udara');
      const csp: LatLng = current.csp.lat !== 0 || current.csp.lng !== 0 ? current.csp : other.csp;
      const exitPoint: LatLng = current.exitPoint.lat !== 0 || current.exitPoint.lng !== 0
        ? current.exitPoint
        : other.exitPoint;
      const aoNm2 = current.ao > 0 ? current.ao : other.ao;
      const allAssets = [...current.assets, ...other.assets];
      // §18.3.4/§18.3.5 — informasi batasan ekspor GLOBAL + peringatan
      // konsistensi bila ada fasilitas dengan pasangan CSP/Exit berbeda
      // (kedua domain diperiksa — file Excel menampung SEMUA lembar).
      const pairOf = (persistPlans: Record<string, IamsarAssetPatternPlan> | undefined, list: readonly SruAssetInput[]): ExcelGlobalRefFacility[] => {
        const out: ExcelGlobalRefFacility[] = [];
        for (const a of list) {
          const pts = planRoutePoints(persistPlans?.[a.id]);
          if (pts) out.push({ assetId: a.id, label: a.name?.trim() || a.id, csp: pts.csp, exit: pts.exit });
        }
        return out;
      };
      const excelCheck = excelGlobalReferenceCheck(
        [...pairOf(current.plansByAsset, current.assets), ...pairOf(other.plansByAsset, other.assets)],
        csp,
        exitPoint,
      );
      toast.info(excelCheck.notice, { duration: 7000 });
      if (excelCheck.multiPairWarning) {
        toast.warning(
          `CSP/Exit Point berbeda antar Search Facility (${excelCheck.differingLabels.join(', ') || 'beberapa lembar'}) — file Excel tetap memakai pasangan GLOBAL. Periksa konsistensi nilai pada file Excel (batasan kompatibilitas §18.3).`,
          { duration: 10000 },
        );
      }
      const res = await fetch(EST_TEMPLATE_PATH);
      if (!res.ok) throw new Error(`Template EST tidak dapat dimuat (HTTP ${res.status}).`);
      const source = new Uint8Array(await res.arrayBuffer());
      const bytes = await buildEstWorkbookBytes(source, {
        airAssets: allAssets,
        marAssets: allAssets,
        csp,
        exitPoint,
        aoNm2,
      });
      // JSZip mengembalikan Uint8Array penuh — buffer-nya adalah blob part sah.
      const blob = new Blob([bytes.buffer as ArrayBuffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'Formula_IAMSAR_EST_Terisi.xlsx';
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      toast.success('File Excel EST (template asli) berhasil diisi dan diunduh.');
    } catch (err) {
      console.error('Gagal menyiapkan Excel EST:', err);
      toast.error(err instanceof Error ? err.message : 'Gagal menyiapkan file Excel EST.');
    } finally {
      setExportingEst(false);
    }
  };

  return (
    <div className="space-y-5">
      <IamsarMultiUnitPanel domain={domain} assets={assets} plansByAsset={plansByAsset} />
      {/* Main Container Card */}
      <Card className="border-slate-300 shadow-sm bg-white overflow-hidden text-slate-800">
        <CardHeader className="bg-slate-100 border-b border-slate-300 py-3.5 px-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Anchor className="h-5 w-5 text-purple-700" />
              <div>
                <CardTitle className="text-[9px] text-[9px] font-bold text-slate-900 tracking-tight">
                  PENGHITUNGAN ALOKASI ASET SRU — IAMSAR
                  {domain === 'udara' && <span className="ml-2 inline-flex whitespace-nowrap rounded bg-sky-700 px-1.5 py-0.5 text-[9px] font-extrabold uppercase tracking-wider text-white align-middle">Domain Udara</span>}
                  {domain === 'laut' && <span className="ml-2 inline-flex whitespace-nowrap rounded bg-blue-800 px-1.5 py-0.5 text-[9px] font-extrabold uppercase tracking-wider text-white align-middle">Domain Laut</span>}
                </CardTitle>
                <p className="text-[9px] text-slate-500 font-mono">
                  Worksheet template ASLI tampil + nilai overlay (EST Air/EST Mar — Formula_IAMSAR); 1 worksheet = 1 SRU; berhenti di OSE → Zta
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <Badge
                className={ao <= 0 || !hasValidAssets ? 'bg-amber-600 hover:bg-amber-700 text-white' : summary.isSufficient ? 'bg-emerald-600 hover:bg-emerald-700 text-white' : 'bg-rose-600 hover:bg-rose-700 text-white'}
              >
                {ao <= 0 || !summary.perAsset.some((result) => result.isValid)
                  ? 'Input/Area Belum Lengkap'
                  : summary.isSufficient ? 'Sweep Capacity: SUFFICIENT' : 'Sweep Capacity: DEFICIT'}
              </Badge>
              <span className="text-[9px] font-mono font-bold px-2 py-0.5 rounded bg-white border border-slate-300 text-slate-800">
                Total Sweep Area A: {summary.totalSweepAreaNm2.toFixed(2)} NM² / Ao: {ao.toFixed(2)} NM²
              </span>
              <button
                type="button"
                onClick={handleExportEstExcel}
                disabled={exportingEst}
                title="Input nilai lembar EST ke file template Excel ASLI (Formula_IAMSAR.xlsx) lalu unduh — alut udara → EST Air, alut laut → EST Mar, berhenti di OSE"
                className="flex items-center gap-1.5 text-[9px] bg-emerald-700 hover:bg-emerald-600 disabled:opacity-60 text-white font-medium px-2.5 py-1 rounded shadow-2xs transition-colors print:hidden"
              >
                <FileDown className="h-3.5 w-3.5" />
                {exportingEst ? 'Menyiapkan…' : 'Unduh Excel EST (Template Asli)'}
              </button>
              <button
                type="button"
                onClick={handlePrintEstPdf}
                disabled={estPdfBusy !== ''}
                title="Cetak lembar EST ASLI + overlay (SRU aktif) — preview cetak berisi PDF lembar ini saja, tanpa hal aplikasi lain"
                className="flex items-center gap-1.5 text-[9px] bg-slate-800 hover:bg-slate-700 disabled:opacity-60 text-white font-medium px-2.5 py-1 rounded shadow-2xs transition-colors print:hidden"
              >
                <Printer className="h-3.5 w-3.5" />
                {estPdfBusy === 'cetak' ? 'Menyiapkan…' : 'Cetak PDF Lembar EST'}
              </button>
              <button
                type="button"
                onClick={handleDownloadEstPdf}
                disabled={estPdfBusy !== ''}
                title="Unduh PDF lembar EST ASLI + overlay (SRU aktif) — berkas hanya berisi lembar asli + isian"
                className="flex items-center gap-1.5 text-[9px] bg-sky-800 hover:bg-sky-700 disabled:opacity-60 text-white font-medium px-2.5 py-1 rounded shadow-2xs transition-colors print:hidden"
              >
                <FileDown className="h-3.5 w-3.5" />
                {estPdfBusy === 'unduh' ? 'Menyiapkan…' : 'Unduh PDF EST'}
              </button>
            </div>
          </div>
        </CardHeader>

        <CardContent className="p-4 space-y-5">
          {/* ======= LEMBAR EST TEMPLATE ASLI — PANEL PALING ATAS =======
              Permintaan operator: template worksheet ASLI alokasi aset
              digeser ke panel teratas (sebelum konteks operasi & input
              lembar); lembar mengikuti SRU AKTIF di bar pilih lembar.
              Nilai overlay dari engine yang sama dengan rekapitulasi. */}
          <div className="space-y-2">
            <h3 className="flex items-center gap-1.5 text-[9px] font-bold text-slate-800 uppercase tracking-wider">
              <FileDown className="h-4 w-4 text-purple-700" />
              Lembar EST Template Asli — 1 Worksheet = 1 SRU
            </h3>
            {/* Tombol pindah lembar SRU LANGSUNG di panel lembar EST (permintaan
                operator — tanpa perlu mencari bar pilih lembar di bawah):
                klik chip = lembar EST & formulir ikut SRU itu (activeAssetId
                sama dengan bar pilih lembar — dua arah sinkron). */}
            {assets.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-2">
                <span className="flex items-center gap-1 text-[9px] font-bold uppercase tracking-wide text-slate-500">
                  <Layers className="h-3 w-3" />
                  Pilih lembar SRU:
                </span>
                {assets.map((asset, index) => {
                  const isActive = activeAsset?.id === asset.id;
                  return (
                    <button
                      key={asset.id}
                      type="button"
                      onClick={() => setActiveAssetId(asset.id)}
                      className={`inline-flex max-w-52 items-center truncate rounded-full border px-2.5 py-0.5 text-[9px] font-bold transition-colors ${
                        isActive
                          ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                          : 'border-slate-300 bg-slate-50 text-slate-600 hover:border-emerald-500 hover:text-emerald-700'
                      }`}
                      title={`Tampilkan lembar EST milik ${asset.name?.trim() || `SRU ${index + 1}`}`}
                    >
                      {asset.name?.trim() || `SRU ${index + 1}`}
                    </button>
                  );
                })}
              </div>
            )}
            <IamsarEstOriginalSheet domain={domain} asset={activeAsset} result={activeResult} />
          </div>

          {/* §18.3 — batasan kompatibilitas ekspor Excel: CSP/Exit Point masih
              GLOBAL (referensi sel template asli — tidak diubah). Keterbatasan
              ditampilkan jelas; ekspor per Search Facility = pekerjaan terpisah. */}
          <div className="rounded border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-[9px] text-slate-700 space-y-1">
            <p>
              <span className="font-bold text-slate-800">Batasan ekspor Excel (template asli Formula_IAMSAR):</span>{' '}
              {IAMSAR_EXCEL_GLOBAL_NOTICE} Formula &amp; struktur template dipertahankan — hasil perhitungan pada file Excel tidak diubah secara diam-diam.
            </p>
            {excelCheckLive.multiPairWarning && (
              <p className="rounded border border-rose-300 bg-rose-50 px-2 py-1 text-rose-900">
                <b>Peringatan konsistensi (§18.3.5):</b> beberapa Search Facility memiliki CSP/Exit Point berbeda
                {excelCheckLive.differingLabels.length > 0 ? ` (${excelCheckLive.differingLabels.join(', ')})` : ''}
                {' '}— file Excel hasil ekspor tetap memakai pasangan GLOBAL. Periksa konsistensi nilai pada file Excel;
                worksheet aplikasi sendiri tetap memakai CSP/Exit per lembar (bukan salah hitung).
              </p>
            )}
          </div>

          {/* Konteks operasi — DIISI MANUAL (hasil worksheet IAMSAR: Datum
              K-13/K-14 untuk titik, App. L untuk luas area). Tanpa nilai
              rekaan; angka 0 berarti belum diisi. CSP/Exit Point global ini
              kini FALLBACK untuk lembar tanpa rencana Search Pattern —
              lembar dengan rencana memakai CSP/Exit geometrinya sendiri. */}
          <div className="bg-purple-50/70 border border-purple-200 rounded-lg p-3 text-[9px] grid grid-cols-1 md:grid-cols-3 gap-3">
            {/* Status sinkron otomatis dari Search Pattern tergambar — CSP &
                Exit Point otomatis saat pola sudah ada; edit manual menghentikan
                sinkron titik itu (dapat dipulihkan lewat tombol sinkron ulang). */}
            <div className="md:col-span-3 flex flex-wrap items-center gap-1.5">
              {patternAutoSource ? (
                <span className="inline-flex items-center gap-1 rounded border border-emerald-300 bg-emerald-50 px-2 py-0.5 text-[9px] font-bold text-emerald-900">
                  CSP &amp; Exit Point otomatis: {patternAutoSource}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-0.5 text-[9px] font-bold text-slate-600">
                  CSP &amp; Exit Point otomatis menunggu Search Pattern tergambar (tab Pola &amp; Plotting) atau rencana pola per lembar
                </span>
              )}
              {(manualPoints.csp || manualPoints.exit) && (
                <span className="rounded border border-amber-300 bg-amber-50 px-2 py-0.5 text-[9px] font-bold text-amber-900">
                  {[
                    manualPoints.csp ? 'CSP manual' : null,
                    manualPoints.exit ? 'Exit Point manual' : null,
                  ].filter(Boolean).join(' · ')} — otomatis berhenti untuk titik itu
                </span>
              )}
              <button
                type="button"
                onClick={resyncFromPattern}
                className="rounded bg-purple-700 px-2 py-0.5 text-[9px] font-bold text-white hover:bg-purple-600"
              >
                Sinkron ulang dari pattern
              </button>
            </div>
            <div>
              <label className="text-purple-900 font-bold block mb-1">Target Search Area (Ao):</label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={ao || ''}
                onChange={(e) => setAo(Number(e.target.value) || 0)}
                className="w-28 bg-white border border-purple-300 rounded px-2 py-1 text-right font-mono text-[9px] font-extrabold text-purple-950" suppressHydrationWarning
              />
              <span className="font-mono text-purple-900 font-bold ml-1">NM²</span>
              <span className="text-[9px] text-purple-700 block mt-0.5 font-sans">
                Luas Search Area dari App. L (EA/EA Generalized)
              </span>
            </div>
            <div>
              <span className="text-purple-900 font-bold block mb-1">
                CSP Global (fallback){manualPoints.csp ? ' — manual' : ''}:
              </span>
              <div className="flex gap-1.5">
                <CoordinateFieldPopup
                  axis="lat"
                  value={csp.lat}
                  onChange={(lat) => editPointManually('csp', { lat })}
                  className="w-full bg-white border border-purple-300 rounded px-2 py-1 text-right font-mono"
                />
                <CoordinateFieldPopup
                  axis="lng"
                  value={csp.lng}
                  onChange={(lng) => editPointManually('csp', { lng })}
                  className="w-full bg-white border border-purple-300 rounded px-2 py-1 text-right font-mono"
                />
              </div>
              <span className="text-[9px] text-purple-700 block mt-0.5 font-sans">
                Tujuan Transit Go lembar TANPA rencana pola (dari Datum K-13/K-14)
              </span>
            </div>
            <div>
              <span className="text-purple-900 font-bold block mb-1">
                Exit Point Global (fallback){manualPoints.exit ? ' — manual' : ''}:
              </span>
              <div className="flex gap-1.5">
                <CoordinateFieldPopup
                  axis="lat"
                  value={exitPoint.lat}
                  onChange={(lat) => editPointManually('exit', { lat })}
                  className="w-full bg-white border border-purple-300 rounded px-2 py-1 text-right font-mono"
                />
                <CoordinateFieldPopup
                  axis="lng"
                  value={exitPoint.lng}
                  onChange={(lng) => editPointManually('exit', { lng })}
                  className="w-full bg-white border border-purple-300 rounded px-2 py-1 text-right font-mono"
                />
              </div>
              <span className="text-[9px] text-purple-700 block mt-0.5 font-sans">
                Awal rute Transit Back lembar TANPA rencana pola
              </span>
            </div>
          </div>

          {/* Bar pilih lembar: 1 alut/SRU = 1 lembar */}
          <WorksheetSheetBar
            title="Lembar Alokasi Aset SRU"
            sheets={assets.map((asset, index) => ({
              key: asset.id,
              label: asset.name?.trim() || `SRU ${index + 1}`,
              bound: true,
            }))}
            activeKey={activeAsset?.id ?? ''}
            assets={assets.map((asset, index) => ({ id: asset.id, label: asset.name?.trim() || `SRU ${index + 1}` }))}
            boundAssetIds={assets.map((asset) => asset.id)}
            onSelect={setActiveAssetId}
            onAddBlank={() => addAsset(domain === 'udara' ? 'fixed-wing-aircraft' : 'rescue-vessel')}
            onAddAsset={() => undefined}
            onRemove={(key) => removeAsset(key)}
            addControls={
              <span className="flex items-center gap-1.5">
                {/* Tab domain: hanya tampilkan tombol tambah sesuai domain tab. */}
                {domain === 'laut' && (
                  <button type="button" onClick={() => addAsset('rescue-vessel')} className="flex items-center gap-1 text-[9px] bg-blue-700 hover:bg-blue-800 text-white font-bold px-2.5 py-1 rounded-full transition">
                    <Plus className="h-3 w-3" /> Alut Laut
                  </button>
                )}
                {domain === 'udara' && (
                  <button type="button" onClick={() => addAsset('fixed-wing-aircraft')} className="flex items-center gap-1 text-[9px] bg-sky-700 hover:bg-sky-800 text-white font-bold px-2.5 py-1 rounded-full transition">
                    <Plus className="h-3 w-3" /> Alut Udara
                  </button>
                )}
                {/* Tambah lembar dari BANK DATA alut (copy AusSAR — armada
                    KN SAR/RB + katalog helikopter/pesawat): spesifikasi &
                    pangkalan terisi otomatis dari bank. */}
                <select
                  value=""
                  onChange={(e) => {
                    const found = bankAlut.find((entry) => entry.id === e.target.value);
                    if (found) addAssetFromBank(found);
                    e.currentTarget.value = '';
                  }}
                  title="Tambah lembar dari bank data alut udara & laut (copy profil AusSAR)"
                  className="text-[9px] font-semibold bg-white border border-slate-300 hover:border-slate-400 rounded-full px-2.5 py-1 max-w-52 truncate"
                >
                  <option value="">＋ Dari Bank ({bankAlut.length})…</option>
                  {bankAlut.map((entry) => (
                    <option key={entry.id} value={entry.id}>
                      {entry.hullNo?.trim() || entry.name}
                    </option>
                  ))}
                </select>
              </span>
            }
          />

          {/* ================= LEMBAR AKTIF (per SRU) ================= */}
          {activeAsset && (
            <div className="space-y-4 border border-slate-300 rounded-lg p-4 bg-white">
              {/* Identitas lembar */}
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200">
                <h3 className="text-[9px] font-bold text-slate-900 uppercase tracking-wider">
                  Lembar SRU: {activeAsset.name?.trim() || 'Belum dinamai'}
                  <span className="ml-2 font-normal normal-case text-slate-500">{SRU_TYPE_LABELS[activeAsset.type]}</span>
                </h3>
                <span className="flex items-center gap-2">
                  {activeDomain === 'udara' ? (
                    <Badge className="bg-sky-100 hover:bg-sky-100 text-sky-900 border border-sky-300">
                      <Plane className="h-3 w-3 mr-1" /> ALUT UDARA
                    </Badge>
                  ) : (
                    <Badge className="bg-blue-100 hover:bg-blue-100 text-blue-900 border border-blue-300">
                      <Ship className="h-3 w-3 mr-1" /> ALUT LAUT
                    </Badge>
                  )}
                  {activeResult?.isValid ? (
                    <Badge className="bg-emerald-100 hover:bg-emerald-100 text-emerald-900 border border-emerald-300">Hitungan Valid</Badge>
                  ) : (
                    <Badge className="bg-amber-100 hover:bg-amber-100 text-amber-900 border border-amber-300">Data Belum Lengkap</Badge>
                  )}
                </span>
              </div>

              {/* Input parameter lembar ini */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5 text-[9px]">
                <div className="md:col-span-2">
                  <label className="text-[9px] font-bold uppercase tracking-wide text-slate-500 block mb-1">Nama Aset / Call Sign</label>
                  <input
                    type="text"
                    value={activeAsset.name}
                    onChange={(e) => updateAsset(activeAsset.id, 'name', e.target.value)}
                    className="w-full bg-white border border-slate-300 rounded px-2 py-1.5 font-bold text-slate-900" suppressHydrationWarning
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="text-[9px] font-bold uppercase tracking-wide text-slate-500 block mb-1">Jenis SRU (klasifikasi udara/laut)</label>
                  <select
                    value={activeAsset.type}
                    onChange={(e) => updateAsset(activeAsset.id, 'type', e.target.value as SruType)}
                    className="w-full bg-white border border-slate-300 rounded px-2 py-1.5"
                  >
                    <option value="rescue-vessel">Rescue Vessel (laut)</option>
                    <option value="patrol-boat">Patrol Boat / RB (laut)</option>
                    <option value="rib">RIB (laut)</option>
                    <option value="sea-rider">Sea Rider (laut)</option>
                    <option value="helicopter">Helicopter (udara)</option>
                    <option value="fixed-wing-aircraft">Maritime Patrol Aircraft (udara)</option>
                  </select>
                </div>
                <div className="md:col-span-2">
                  <label className="text-[9px] font-bold uppercase tracking-wide text-slate-500 block mb-1">Pangkalan Asal (bandara/dermaga/pelabuhan)</label>
                  <input
                    type="text"
                    value={activeAsset.homeBaseName}
                    onChange={(e) => updateAsset(activeAsset.id, 'homeBaseName', e.target.value)}
                    placeholder="Nama pangkalan dari soal / ONC"
                    className="w-full bg-white border border-slate-300 rounded px-2 py-1.5 font-semibold text-slate-800" suppressHydrationWarning
                  />
                </div>
                <div>
                  <label className="text-[9px] font-bold uppercase tracking-wide text-slate-500 block mb-1">Preset Pangkalan (bank bandara/pelabuhan/dermaga)</label>
                  <select
                    value=""
                    onChange={(e) => {
                      const found = SRU_BASE_PRESETS.find((p) => p.name === e.target.value);
                      if (found) {
                        updateAsset(activeAsset.id, 'homeBaseName', found.name);
                        updateAsset(activeAsset.id, 'homeBasePos', { lat: found.lat, lng: found.lng });
                      }
                    }}
                    className="w-full bg-white border border-slate-300 rounded px-2 py-1.5"
                  >
                    <option value="">Pilih pangkalan dari bank ({SRU_BASE_PRESETS.length})…</option>
                    {BASE_CATEGORY_ORDER.map((category) => {
                      const group = SRU_BASE_PRESETS.filter((p) => p.category === category);
                      if (group.length === 0) return null;
                      return (
                        <optgroup key={category} label={IAMSAR_BASE_CATEGORY_LABELS[category]}>
                          {group.map((p) => (
                            <option key={p.id} value={p.name}>
                              {p.name}{p.code ? ` (${p.code})` : ''}
                            </option>
                          ))}
                        </optgroup>
                      );
                    })}
                  </select>
                </div>
                <div>
                  <label className="text-[9px] font-bold uppercase tracking-wide text-slate-500 block mb-1">Latitude Pangkalan (DMS)</label>
                  <CoordinateFieldPopup
                    axis="lat"
                    value={activeAsset.homeBasePos.lat}
                    onChange={(lat) => updateAsset(activeAsset.id, 'homeBasePos', { ...activeAsset.homeBasePos, lat })}
                    className="w-full bg-white border border-slate-300 rounded px-2 py-1.5 text-right font-mono"
                  />
                </div>
                <div>
                  <label className="text-[9px] font-bold uppercase tracking-wide text-slate-500 block mb-1">Longitude Pangkalan (DMS)</label>
                  <CoordinateFieldPopup
                    axis="lng"
                    value={activeAsset.homeBasePos.lng}
                    onChange={(lng) => updateAsset(activeAsset.id, 'homeBasePos', { ...activeAsset.homeBasePos, lng })}
                    className="w-full bg-white border border-slate-300 rounded px-2 py-1.5 text-right font-mono"
                  />
                </div>
                <div>
                  <label className="text-[9px] font-bold uppercase tracking-wide text-slate-500 block mb-1">{activeDomain === 'udara' ? 'V_TAS Transit (kt)' : 'V Transit (kt)'}</label>
                  <input
                    type="number" min="0" value={activeAsset.transitSpeedKts || ''}
                    onChange={(e) => updateAsset(activeAsset.id, 'transitSpeedKts', Number(e.target.value) || 0)}
                    className="w-full bg-white border border-slate-300 rounded px-2 py-1.5 text-right font-mono font-bold" suppressHydrationWarning
                  />
                </div>
                <div>
                  <label className="text-[9px] font-bold uppercase tracking-wide text-slate-500 block mb-1">V Cari (kt)</label>
                  <input
                    type="number" min="0" value={activeAsset.searchSpeedKts || ''}
                    onChange={(e) => updateAsset(activeAsset.id, 'searchSpeedKts', Number(e.target.value) || 0)}
                    className="w-full bg-white border border-slate-300 rounded px-2 py-1.5 text-right font-mono font-bold" suppressHydrationWarning
                  />
                </div>
                <div>
                  <label className="text-[9px] font-bold uppercase tracking-wide text-slate-500 block mb-1">Endurance E (jam)</label>
                  <input
                    type="number" step="0.5" min="0" value={activeAsset.enduranceHours || ''}
                    onChange={(e) => updateAsset(activeAsset.id, 'enduranceHours', Number(e.target.value) || 0)}
                    className="w-full bg-white border border-slate-300 rounded px-2 py-1.5 text-right font-mono font-bold" suppressHydrationWarning
                  />
                </div>
                <div>
                  <label className="text-[9px] font-bold uppercase tracking-wide text-slate-500 block mb-1">Track Spacing S (NM) — pilihan dari tabel IAMSAR</label>
                  <input
                    type="number" step="0.1" min="0" value={activeAsset.sweepWidthNm || ''}
                    onChange={(e) => updateAsset(activeAsset.id, 'sweepWidthNm', Number(e.target.value) || 0)}
                    className="w-full bg-white border border-slate-300 rounded px-2 py-1.5 text-right font-mono font-bold" suppressHydrationWarning
                  />
                  {(() => {
                    const facility = spacingFacilities.find((f) => f.facilityId === activeAsset.id);
                    if (!facility) return null;
                    return (
                      <div className="mt-1">
                        {facility.currentSNm !== null && (
                          <span className="block text-[9px] font-semibold text-emerald-800">S EA baris 10 kolom {facility.eaColumn}: {facility.currentSNm} NM — dipakai geometri pola; S aset di atas mengikuti bila kosong.</span>
                        )}
                        {!(activeAsset.sweepWidthNm > 0) && facility.choices.length > 0 && (
                          <div className="mt-1 flex flex-wrap gap-1">
                            {facility.choices.map((choice) => (
                              <button
                                key={`${choice.kind}-${choice.valueNm}`}
                                type="button"
                                title={`${choice.reason} — ${choice.reference}`}
                                onClick={() => updateAsset(activeAsset.id, 'sweepWidthNm', choice.valueNm)}
                                className={`rounded px-1.5 py-0.5 text-[9px] font-bold ${choice.kind === 'nearest-assignable-05' ? 'bg-emerald-700 text-white hover:bg-emerald-600' : 'border border-emerald-300 bg-white text-emerald-900 hover:bg-emerald-50'}`}
                              >
                                {choice.label}
                              </button>
                            ))}
                          </div>
                        )}
                        {!(activeAsset.sweepWidthNm > 0) && facility.choices.length === 0 && (
                          <span className="mt-1 block text-[9px] text-amber-800">{facility.errors[0] ?? 'S otomatis dari tabel App. N saat Pusat Keputusan disimpan — visibilitas (zta.visNm) & objek pencarian dibutuhkan.'}</span>
                        )}
                      </div>
                    );
                  })()}
                </div>
                <div className="md:col-span-2">
                  <label className="text-[9px] font-bold uppercase tracking-wide text-slate-500 block mb-1">Sub-Area yang Ditugaskan</label>
                  <input
                    type="text"
                    value={activeAsset.assignedSubArea ?? '-'}
                    onChange={(e) => updateAsset(activeAsset.id, 'assignedSubArea', e.target.value)}
                    className="w-full bg-white border border-slate-300 rounded px-2 py-1.5" suppressHydrationWarning
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="text-[9px] font-bold uppercase tracking-wide text-slate-500 block mb-1">CAPTAIN / PIC (header lembar EST)</label>
                  <input
                    type="text"
                    value={activeAsset.pic ?? ''}
                    onChange={(e) => updateAsset(activeAsset.id, 'pic', e.target.value)}
                    placeholder="Nama kapten/PIC bila disebut soal — kosong bila tidak ada"
                    className="w-full bg-white border border-slate-300 rounded px-2 py-1.5" suppressHydrationWarning
                  />
                </div>
                <div>
                  <label className="text-[9px] font-bold uppercase tracking-wide text-slate-500 block mb-1">Luas Sub-Area Ditugaskan (NM²)</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={activeAsset.assignedAreaNm2 ?? ''}
                    onChange={(e) => updateAsset(activeAsset.id, 'assignedAreaNm2', Number(e.target.value) || 0)}
                    placeholder="0 = fallback Ao"
                    className="w-full bg-white border border-slate-300 rounded px-2 py-1.5 text-right font-mono font-bold" suppressHydrationWarning
                  />
                  <span className="text-[9px] text-slate-500 block mt-0.5">Bahan baris NOTES (mampu/tidak menyapu area)</span>
                </div>
                {activeDomain === 'udara' && activeAsset.type !== 'helicopter' && (
                  <div>
                    <label className="text-[9px] font-bold uppercase tracking-wide text-slate-500 block mb-1">Engine Type (fixed-wing)</label>
                    <select
                      value={activeAsset.airEngineType ?? ''}
                      onChange={(e) => updateAsset(activeAsset.id, 'airEngineType', e.target.value === '' ? undefined : e.target.value as 'piston' | 'turbine')}
                      className="w-full bg-white border border-slate-300 rounded px-2 py-1.5"
                    >
                      <option value="">Belum diisi</option>
                      <option value="piston">Piston (variable 15%, reserve 45&apos;)</option>
                      <option value="turbine">Turbin (variable 10%, reserve 30&apos;)</option>
                    </select>
                  </div>
                )}
                {activeDomain === 'udara' && (
                  <div>
                    <label className="text-[9px] font-bold uppercase tracking-wide text-slate-500 block mb-1">TAF (Terminal Aerodrome Forecast)</label>
                    <select
                      value={activeAsset.tafCondition ?? ''}
                      onChange={(e) => updateAsset(activeAsset.id, 'tafCondition', e.target.value === '' ? undefined : e.target.value as 'cerah' | 'inter' | 'tempo')}
                      className="w-full bg-white border border-slate-300 rounded px-2 py-1.5"
                    >
                      <option value="">Belum diisi</option>
                      <option value="cerah">Cerah (0&apos;)</option>
                      <option value="inter">Inter (30&apos;)</option>
                      <option value="tempo">Tempo (60&apos;)</option>
                    </select>
                  </div>
                )}
                {activeDomain === 'udara' && activeAsset.type === 'helicopter' && (
                  <div>
                    <label className="text-[9px] font-bold uppercase tracking-wide text-slate-500 block mb-1">Engine Helikopter</label>
                    <div className="w-full bg-slate-100 border border-slate-300 rounded px-2 py-1.5 text-slate-600">
                      Helikopter → variable transit 10%, reserve 30&apos;
                    </div>
                  </div>
                )}
              </div>

              {/* ============ SEARCH PATTERN & TRANSIT ROUTE PLANNING ============
                  Master prompt §3: panel khusus SEBELUM perhitungan akhir
                  Transit Go/Back dan OSE — pola (katalog IAMSAR), track
                  spacing preliminary vs final (baris 10 EA), CSP/Exit Point
                  dari geometri engine, rute transit, override planner,
                  status chain & riwayat iterasi berbatas. */}
              {activeAsset && activePlan && activePattern && (
                <IamsarAssetPatternPanel
                  domain={domain}
                  asset={{
                    id: activeAsset.id,
                    name: activeAsset.name,
                    transitSpeedKts: activeAsset.transitSpeedKts,
                    searchSpeedKts: activeAsset.searchSpeedKts,
                    homeBasePos: activeAsset.homeBasePos,
                    homeBaseName: activeAsset.homeBaseName,
                    assignedSubArea: activeAsset.assignedSubArea,
                  }}
                  plan={activePlan}
                  eaColumns={eaColumns}
                  geometry={activePattern.geometry}
                  points={activePattern.points}
                  effS={activePattern.effS}
                  status={patternStatus}
                  sChangeCount={countTrackSpacingChanges(activePlan)}
                  onUpdate={(patch) => updatePlan(activeAsset.id, patch)}
                  onSetOverride={(kind, pos, reason, by) => setPointOverride(activeAsset.id, kind, pos, reason, by)}
                  onClearOverride={(kind) => clearPointOverride(activeAsset.id, kind)}
                  onToggleConfirm={() => toggleConfirmPlan(activeAsset.id)}
                />
              )}

              {/* Hasil hitung lembar ini — TANPA kotak EST (dihapus). */}
              {/* ETA on-scene (master prompt §5.1/§5.2/§7): waktu keberangkatan +
                  transit SATU ARAH (Tr Go — bukan TSF pergi+kembali). Nilainya
                  diteruskan ke worksheet Zta L-1 (baris ETA/daylight) per Asset ID. */}
              {activeAsset && (
                <div className="flex flex-wrap items-end gap-2 rounded border border-sky-200 bg-sky-50/60 px-2.5 py-2">
                  <label className="block">
                    <span className="block text-[9px] font-bold uppercase tracking-wide text-sky-700">Keberangkatan (HH:MM)</span>
                    <input
                      type="time"
                      value={depTimeByAsset[activeAsset.id] ?? ''}
                      onChange={(e) =>
                        setDepTimeByAsset((prev) => {
                          const next = { ...prev };
                          if (e.target.value) next[activeAsset.id] = e.target.value;
                          else delete next[activeAsset.id];
                          return next;
                        })
                      }
                      className="mt-0.5 w-32 rounded border border-slate-300 bg-white px-1.5 py-1 text-[9px] font-mono focus:border-sky-500 focus:outline-none"
                    />
                  </label>
                  <div className="rounded border border-slate-200 bg-white px-2 py-1.5">
                    <span className="block text-[9px] font-bold uppercase tracking-wide text-slate-500">ETA On-scene</span>
                    <span className="block font-mono font-bold text-slate-900">
                      {(() => {
                        const depRaw = depTimeByAsset[activeAsset.id] ?? '';
                        if (depRaw === '' || !activeResult) return '—';
                        const m = /^(\d{1,2})[:.](\d{2})$/.exec(depRaw.trim());
                        if (!m || activeResult.transitGoHours <= 0) return '—';
                        const depMin = parseInt(m[1], 10) * 60 + parseInt(m[2], 10);
                        const etaMin = depMin + activeResult.transitGoHours * 60;
                        const nextDay = etaMin >= 24 * 60;
                        const eff = ((Math.round(etaMin) % 1440) + 1440) % 1440;
                        const hh = String(Math.floor(eff / 60)).padStart(2, '0');
                        const mm = String(eff % 60).padStart(2, '0');
                        return `${hh}:${mm}${nextDay ? ' (+1 hari)' : ''}`;
                      })()}
                    </span>
                  </div>
                  <p className="max-w-md text-[9px] text-slate-500">
                    ETA on-scene = keberangkatan + transit satu arah (Tr Go). Kosong = belum tersedia —
                    worksheet Zta (L-1) memakai nilai lembar ini bila kolom ETA-nya kosong.
                  </p>
                </div>
              )}
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-8 gap-2 text-[9px]">
                {[
                  { label: 'Transit Go', value: activeResult ? `${activeResult.transitGoDistanceNm.toFixed(1)} NM / ${activeResult.transitGoHours.toFixed(2)} jam` : '—' },
                  { label: 'Transit Back', value: activeResult ? `${activeResult.transitBackDistanceNm.toFixed(1)} NM / ${activeResult.transitBackHours.toFixed(2)} jam` : '—' },
                  { label: 'Variable Transit (min)', value: activeDomain === 'udara' && activeResult && activeResult.variableTransitMinutes !== null ? activeResult.variableTransitMinutes.toFixed(2) : '—' },
                  { label: 'Reserve (min)', value: activeDomain === 'udara' && activeResult && activeResult.reserveMinutes !== null ? String(activeResult.reserveMinutes) : '—' },
                  { label: 'TAF (min)', value: activeDomain === 'udara' && activeResult && activeResult.tafMinutes !== null ? String(activeResult.tafMinutes) : '—' },
                  { label: 'TSF (min)', value: activeResult && activeResult.tsfMinutes !== null ? activeResult.tsfMinutes.toFixed(2) : '—' },
                  { label: 'OSE (min)', value: activeResult && activeResult.oseMinutes !== null ? activeResult.oseMinutes.toFixed(2) : '—' },
                  { label: 'Sweep Area A (NM²)', value: activeResult?.isValid ? activeResult.sweepAreaNm2.toFixed(2) : '—' },
                ].map((box) => (
                  <div key={box.label} className="rounded border border-slate-200 bg-slate-50 px-2 py-1.5">
                    <span className="block text-[9px] font-bold uppercase tracking-wide text-slate-500">{box.label}</span>
                    <span className="block font-mono font-bold text-slate-900">{box.value}</span>
                  </div>
                ))}
              </div>
              {activeResult && <p className="text-[9px] text-slate-500 font-mono">{activeResult.statusMessage}</p>}
              {/* Baris NOTES lembar EST (template Excel asli): mampu/tidak
                  menyapu search area + alasan + selisih waktu. */}
              {activeResult && activeResult.notes.length > 0 && (
                <div className="rounded border border-slate-300 bg-amber-50/70 px-2.5 py-2">
                  <span className="block text-[9px] font-bold uppercase tracking-wide text-amber-800">NOTES (baris lembar EST — diteruskan ke file Excel)</span>
                  <div className="mt-1 space-y-0.5">
                    {activeResult.notes.map((line, i) => (
                      <p key={i} className="text-[9px] text-amber-950 leading-snug">{line}</p>
                    ))}
                  </div>
                </div>
              )}
              <p className="text-[9px] text-slate-500">
                Jarak transit diukur di peta (skala 1 menit peta = 1 NM): Departure Point → CSP (Go) dan Exit Point → Return Destination (Back) — dari rencana Search Pattern lembar; tanpa rencana → CSP/Exit global fallback.
                {' '}TSF udara = Tr Go + Tr Back + variable transit (piston 15%/turbin 10%) + reserve (45&apos;/30&apos;) + TAF (cerah 0&apos;/inter 30&apos;/tempo 60&apos;);
                {' '}TSF laut = Tr Go + Tr Back; OSE = endurance − TSF; sweep area A = (OSE/60) × V × S —
                {' '}tanpa faktor EST 0.85 (engine AusSAR, perbedaan IAMSAR); worksheet berhenti di OSE → nilai diteruskan ke worksheet Zta.
              </p>
            </div>
          )}

          {/* ================= REKAPITULASI ARMADA ================= */}
          <div className="space-y-2">
            <h3 className="text-[9px] font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
              <Compass className="h-4 w-4 text-emerald-700" /> Rekapitulasi: Transit, OSE & Sweep Width Area A (Seluruh Lembar)
            </h3>

            <div className="overflow-x-auto border border-slate-300 rounded shadow-2xs">
              <table className="w-full text-[9px] border-collapse">
                <thead>
                  <tr className="bg-slate-200/80 text-slate-700 font-semibold border-b border-slate-300">
                    <th className="py-2 px-3 text-left">Unit SRU</th>
                    <th className="py-2 px-3 text-right">Transit Go (NM / Jam)</th>
                    <th className="py-2 px-3 text-right">Transit Back (NM / Jam)</th>
                    <th className="py-2 px-3 text-right">TSF (min)</th>
                    <th className="py-2 px-3 text-right bg-blue-50/70 text-blue-950">OSE (min)</th>
                    <th className="py-2 px-3 text-right">V cari × S</th>
                    <th className="py-2 px-3 text-right bg-emerald-50 text-emerald-950">Sweep Width Area A (NM²)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 font-mono text-[9px]">
                  {summary.perAsset.map((res) => (
                    <tr key={res.asset.id} className={`hover:bg-slate-50 ${res.asset.id === activeAsset?.id ? 'bg-purple-50/60' : ''}`}>
                      <td className="py-1.5 px-3 font-sans font-bold text-slate-900">
                        <button type="button" onClick={() => setActiveAssetId(res.asset.id)} className="hover:underline text-left">
                          {res.asset.name || '(tanpa nama)'}
                        </button>
                        <span className="block text-[9px] text-slate-500 font-normal">
                          {assetDomain(res.asset.type) === 'udara' ? 'Alut udara — ' : 'Alut laut — '}{SRU_TYPE_LABELS[res.asset.type]}
                        </span>
                      </td>
                      <td className="py-1.5 px-3 text-right">
                        {res.transitGoDistanceNm.toFixed(1)} NM
                        <span className="block text-[9px] text-slate-500 font-sans">
                          ({res.transitGoHours.toFixed(2)} jam)
                        </span>
                      </td>
                      <td className="py-1.5 px-3 text-right">
                        {res.transitBackDistanceNm.toFixed(1)} NM
                        <span className="block text-[9px] text-slate-500 font-sans">
                          ({res.transitBackHours.toFixed(2)} jam)
                        </span>
                      </td>
                      <td className="py-1.5 px-3 text-right text-slate-600">
                        {res.tsfMinutes !== null ? res.tsfMinutes.toFixed(2) : '—'}
                      </td>
                      <td className="py-1.5 px-3 text-right font-bold text-blue-900 bg-blue-50/40">
                        {res.oseMinutes !== null ? res.oseMinutes.toFixed(2) : '—'}
                      </td>
                      <td className="py-1.5 px-3 text-right">
                        {res.asset.searchSpeedKts > 0 && res.asset.sweepWidthNm > 0 ? `${res.asset.searchSpeedKts} × ${res.asset.sweepWidthNm}` : '—'}
                      </td>
                      <td className="py-1.5 px-3 text-right font-black text-emerald-900 bg-emerald-50">
                        {res.isValid ? `${res.sweepAreaNm2.toFixed(2)} NM²` : '—'}
                        <span className="block text-[9px] font-sans font-normal text-slate-500">{res.statusMessage}</span>
                      </td>
                    </tr>
                  ))}

                  {/* Summary Row */}
                  <tr className="bg-slate-100 font-bold border-t-2 border-slate-600 text-slate-900">
                    <td colSpan={6} className="py-2.5 px-3 text-right font-sans">TOTAL SWEEP AREA (Σ A):</td>
                    <td className="py-2.5 px-3 text-right text-emerald-950 bg-emerald-200 text-[9px] font-black">{summary.totalSweepAreaNm2.toFixed(2)} NM²</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          {/* Summary Decision Matrix — sama dengan AusSAR tanpa istilah EST */}
          <div className="p-4 rounded-lg border-2 border-slate-300 bg-slate-50 space-y-3">
            <div className="font-bold text-slate-900 text-[9px] uppercase tracking-wider">
              Kesimpulan Alokasi Armada:
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 font-mono text-[9px]">
              <div className="bg-white p-2.5 rounded border border-slate-200">
                <span className="text-slate-500 font-sans block">Total capability of all SRU:</span>
                <span className="text-[9px] font-extrabold text-blue-900">{summary.totalSweepAreaNm2.toFixed(2)} NM²</span>
              </div>
              <div className="bg-white p-2.5 rounded border border-slate-200">
                <span className="text-slate-500 font-sans block">Target Search Area (Ao):</span>
                <span className="text-[9px] font-extrabold text-purple-900">{ao.toFixed(2)} NM²</span>
              </div>
              <div className={`p-2.5 rounded border font-sans font-bold flex items-center gap-2 ${
                ao <= 0 || !hasValidAssets ? 'bg-amber-100 border-amber-300 text-amber-950' : summary.isSufficient ? 'bg-emerald-100 border-emerald-300 text-emerald-950' : 'bg-rose-100 border-rose-300 text-rose-950'
              }`}>
                {ao <= 0 || !hasValidAssets ? (
                  <><AlertTriangle className="h-5 w-5 text-amber-700 shrink-0" /><span>Masukkan Search Area Ao dan lengkapi data SRU untuk menilai kapasitas.</span></>
                ) : summary.isSufficient ? (
                  <>
                    <CheckCircle2 className="h-5 w-5 text-emerald-700 shrink-0" />
                    <span>Kapasitas sweep area gabungan memenuhi Search Area (Ao).</span>
                  </>
                ) : (
                  <>
                    <AlertTriangle className="h-5 w-5 text-rose-700 shrink-0" />
                    <span>Kapasitas sweep area belum memenuhi target; defisit {summary.deficitAreaNm2.toFixed(2)} NM².</span>
                  </>
                )}
              </div>
            </div>
          </div>
          <div className="rounded-lg border border-slate-300 bg-white p-4 space-y-2">
            <h3 className="text-[9px] font-bold uppercase tracking-wider text-slate-800">Uji Kombinasi SRU</h3>
            <p className="text-[9px] text-slate-600">Total A dibandingkan dengan Ao. Gabungkan aset hanya bila area dan pola pencariannya dikoordinasikan; ini evaluasi kapasitas, bukan keputusan operasi.</p>
            {ao <= 0 ? <p className="text-[9px] text-slate-500">Masukkan Ao sebelum menilai kombinasi.</p> : summary.combinations.length === 0 ? <p className="text-[9px] text-slate-500">Belum ada aset dengan hitungan valid.</p> : (() => {
              const meets = summary.combinations.filter((combo) => combo.meetsTarget).slice(0, 8);
              const shortfalls = summary.combinations.filter((combo) => !combo.meetsTarget).sort((a, b) => b.coveragePercent - a.coveragePercent).slice(0, 3);
              const displayed = [...meets, ...shortfalls.filter((combo) => !meets.includes(combo))];
              return <div className="overflow-x-auto"><table className="w-full text-[9px] border-collapse"><thead><tr className="bg-slate-100 text-slate-700"><th className="p-2 text-left">Kombinasi</th><th className="p-2 text-right">Total A (NM²)</th><th className="p-2 text-right">Coverage</th><th className="p-2 text-right">Surplus / Defisit (NM²)</th><th className="p-2 text-left">Status</th></tr></thead><tbody>{displayed.map((combo) => <tr key={combo.assetIds.join('|')} className="border-t border-slate-200"><td className="p-2">{combo.assetNames.join(' + ')}</td><td className="p-2 text-right font-mono">{combo.totalSweepAreaNm2.toFixed(2)}</td><td className="p-2 text-right font-mono">{combo.coveragePercent.toFixed(2)}%</td><td className="p-2 text-right font-mono">{combo.surplusNm2 >= 0 ? '+' : ''}{combo.surplusNm2.toFixed(2)}</td><td className="p-2">{combo.meetsTarget ? 'Memenuhi' : 'Belum memenuhi'}</td></tr>)}</tbody></table></div>;
            })()}
            <p className="text-[9px] font-semibold text-slate-800">{summary.recommendation}</p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
