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

import { printActiveWorksheetFit } from '@/lib/sar/printFit';
import { useState, useMemo, useEffect } from 'react';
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
} from 'lucide-react';
import { toast } from 'sonner';
import { type LatLng } from '@/lib/sar/sarCalculations';
import CoordinateFieldPopup from '../CoordinateFieldPopup';
import { formatDMS } from '@/lib/sar/coordFormat';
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
} from '@/methods/iamsar/assetAllocation';
import {
  EST_TEMPLATE_PATH,
} from '@/methods/iamsar/estWorksheet';
import {
  buildEstWorkbookBytes,
} from '@/methods/iamsar/forms/exportEstWorksheet';
import {
  type IamsarAssetCaseEventDetail,
  type IamsarAssetAllocPersist,
  IAMSAR_ASSET_ALLOC_EMPTY_POS,
  IAMSAR_ASSET_CASE_EVENT,
  readIamsarAssetAllocPersist,
  writeIamsarAssetAllocPersist,
} from '@/lib/sar/iamsarAssetAllocStore';
import IamsarEstOriginalSheet from './IamsarEstOriginalSheet';
import {
  EST_AIR_PDF_PATH,
  EST_MAR_PDF_PATH,
} from '@/methods/iamsar/estSheetOverlay';
import { prefetchOriginalPdf } from '@/lib/pdf/originalPageLoader';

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
  // Tanda persist lokal sudah dimuat — mencegah save default menimpa data.
  const [hydrated, setHydrated] = useState(false);

  // Muat persist lokal (khusus IAMSAR — tidak menyentuh state profil AusSAR).
  useEffect(() => {
    const saved = readIamsarAssetAllocPersist(domain);
    if (saved.assets.length > 0) setAssets(saved.assets);
    if (saved.csp.lat !== 0 || saved.csp.lng !== 0) setCsp(saved.csp);
    if (saved.exitPoint.lat !== 0 || saved.exitPoint.lng !== 0) setExitPoint(saved.exitPoint);
    if (saved.ao > 0) setAo(saved.ao);
    if (saved.depTimeByAsset) setDepTimeByAsset(saved.depTimeByAsset);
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
    writeIamsarAssetAllocPersist(domain, { assets, csp, exitPoint, ao, depTimeByAsset } satisfies IamsarAssetAllocPersist);
  }, [domain, hydrated, assets, csp, exitPoint, ao, depTimeByAsset]);

  // "Bersihkan Semua" profil IAMSAR (page.tsx) menyiarkan event ini —
  // kosongkan instansi alokasi aset IAMSAR juga.
  useEffect(() => {
    const onClear = () => {
      setAssets([]);
      setCsp(IAMSAR_ASSET_ALLOC_EMPTY_POS);
      setExitPoint(IAMSAR_ASSET_ALLOC_EMPTY_POS);
      setAo(0);
      setDepTimeByAsset({});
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

  // Kalkulasi versi IAMSAR — TANPA penghitungan EST (lihat header modul).
  const summary = useMemo(() => {
    return calculateIamsarAssetAllocationSummary(assets, csp, exitPoint, ao);
  }, [assets, csp, exitPoint, ao]);
  const hasValidAssets = summary.perAsset.some((result) => result.isValid);
  const activeAsset = assets.find((asset) => asset.id === activeAssetId) ?? assets[0];
  const activeResult = activeAsset
    ? summary.perAsset.find((result) => result.asset.id === activeAsset.id)
    : undefined;
  const activeDomain = activeAsset ? assetDomain(activeAsset.type) : domain;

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

  // Unduh file Excel TEMPLATE ASLI (Formula_IAMSAR.xlsx — bukan generate
  // ulang): nilai lembar EST kedua domain di-INPUT ke sel milik template
  // (patch in-place, formula asli tetap hidup). 1 alut = 1 lembar EST Air /
  // EST Mar; header dari data lembar (ekstraksi soal Kasus AI Asisten);
  // worksheet berhenti di OSE — hasil OSE dipakai worksheet Zta.
  const [exportingEst, setExportingEst] = useState(false);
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
      {/* Main Container Card */}
      <Card className="border-slate-300 shadow-sm bg-white overflow-hidden text-slate-800">
        <CardHeader className="bg-slate-100 border-b border-slate-300 py-3.5 px-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Anchor className="h-5 w-5 text-purple-700" />
              <div>
                <CardTitle className="text-sm sm:text-base font-bold text-slate-900 tracking-tight">
                  PENGHITUNGAN ALOKASI ASET SRU — IAMSAR
                  {domain === 'udara' && <span className="ml-2 inline-flex whitespace-nowrap rounded bg-sky-700 px-1.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-white align-middle">Domain Udara</span>}
                  {domain === 'laut' && <span className="ml-2 inline-flex whitespace-nowrap rounded bg-blue-800 px-1.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-white align-middle">Domain Laut</span>}
                </CardTitle>
                <p className="text-[11px] text-slate-500 font-mono">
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
              <span className="text-xs font-mono font-bold px-2 py-0.5 rounded bg-white border border-slate-300 text-slate-800">
                Total Sweep Area A: {summary.totalSweepAreaNm2.toFixed(2)} NM² / Ao: {ao.toFixed(2)} NM²
              </span>
              <button
                type="button"
                onClick={handleExportEstExcel}
                disabled={exportingEst}
                title="Input nilai lembar EST ke file template Excel ASLI (Formula_IAMSAR.xlsx) lalu unduh — alut udara → EST Air, alut laut → EST Mar, berhenti di OSE"
                className="flex items-center gap-1.5 text-xs bg-emerald-700 hover:bg-emerald-600 disabled:opacity-60 text-white font-medium px-2.5 py-1 rounded shadow-2xs transition-colors print:hidden"
              >
                <FileDown className="h-3.5 w-3.5" />
                {exportingEst ? 'Menyiapkan…' : 'Unduh Excel EST (Template Asli)'}
              </button>
              <button
                type="button"
                onClick={() => printActiveWorksheetFit()}
                className="flex items-center gap-1.5 text-xs bg-slate-800 hover:bg-slate-700 text-white font-medium px-2.5 py-1 rounded shadow-2xs transition-colors print:hidden"
              >
                <Printer className="h-3.5 w-3.5" />
                Cetak Lembar Ini
              </button>
            </div>
          </div>
        </CardHeader>

        <CardContent className="p-4 space-y-5">
          {/* Konteks operasi — DIISI MANUAL (hasil worksheet IAMSAR: Datum
              K-13/K-14 untuk titik, App. L untuk luas area). Tanpa nilai
              rekaan; angka 0 berarti belum diisi. */}
          <div className="bg-purple-50/70 border border-purple-200 rounded-lg p-3 text-xs grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label className="text-purple-900 font-bold block mb-1">Target Search Area (Ao):</label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={ao || ''}
                onChange={(e) => setAo(Number(e.target.value) || 0)}
                className="w-28 bg-white border border-purple-300 rounded px-2 py-1 text-right font-mono text-base font-extrabold text-purple-950" suppressHydrationWarning
              />
              <span className="font-mono text-purple-900 font-bold ml-1">NM²</span>
              <span className="text-[10px] text-purple-700 block mt-0.5 font-sans">
                Luas area pencarian dari App. L (EA/EA Generalized)
              </span>
            </div>
            <div>
              <span className="text-purple-900 font-bold block mb-1">Commence Search Point (CSP):</span>
              <div className="flex gap-1.5">
                <CoordinateFieldPopup
                  axis="lat"
                  value={csp.lat}
                  onChange={(lat) => setCsp((prev) => ({ ...prev, lat }))}
                  className="w-full bg-white border border-purple-300 rounded px-2 py-1 text-right font-mono"
                />
                <CoordinateFieldPopup
                  axis="lng"
                  value={csp.lng}
                  onChange={(lng) => setCsp((prev) => ({ ...prev, lng }))}
                  className="w-full bg-white border border-purple-300 rounded px-2 py-1 text-right font-mono"
                />
              </div>
              <span className="text-[10px] text-purple-700 block mt-0.5 font-sans">
                (Tujuan rute Transit Go seluruh SRU — dari Datum K-13/K-14)
              </span>
            </div>
            <div>
              <span className="text-purple-900 font-bold block mb-1">Search Area Exit Point:</span>
              <div className="flex gap-1.5">
                <CoordinateFieldPopup
                  axis="lat"
                  value={exitPoint.lat}
                  onChange={(lat) => setExitPoint((prev) => ({ ...prev, lat }))}
                  className="w-full bg-white border border-purple-300 rounded px-2 py-1 text-right font-mono"
                />
                <CoordinateFieldPopup
                  axis="lng"
                  value={exitPoint.lng}
                  onChange={(lng) => setExitPoint((prev) => ({ ...prev, lng }))}
                  className="w-full bg-white border border-purple-300 rounded px-2 py-1 text-right font-mono"
                />
              </div>
              <span className="text-[10px] text-purple-700 block mt-0.5 font-sans">
                (Titik awal rute Transit Back ke Pangkalan Asal)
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
                  <button type="button" onClick={() => addAsset('rescue-vessel')} className="flex items-center gap-1 text-[11px] bg-blue-700 hover:bg-blue-800 text-white font-bold px-2.5 py-1 rounded-full transition">
                    <Plus className="h-3 w-3" /> Alut Laut
                  </button>
                )}
                {domain === 'udara' && (
                  <button type="button" onClick={() => addAsset('fixed-wing-aircraft')} className="flex items-center gap-1 text-[11px] bg-sky-700 hover:bg-sky-800 text-white font-bold px-2.5 py-1 rounded-full transition">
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
                  className="text-[11px] font-semibold bg-white border border-slate-300 hover:border-slate-400 rounded-full px-2.5 py-1 max-w-52 truncate"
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
                <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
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
              <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5 text-xs">
                <div className="md:col-span-2">
                  <label className="text-[10px] font-bold uppercase tracking-wide text-slate-500 block mb-1">Nama Aset / Call Sign</label>
                  <input
                    type="text"
                    value={activeAsset.name}
                    onChange={(e) => updateAsset(activeAsset.id, 'name', e.target.value)}
                    className="w-full bg-white border border-slate-300 rounded px-2 py-1.5 font-bold text-slate-900" suppressHydrationWarning
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="text-[10px] font-bold uppercase tracking-wide text-slate-500 block mb-1">Jenis SRU (klasifikasi udara/laut)</label>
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
                  <label className="text-[10px] font-bold uppercase tracking-wide text-slate-500 block mb-1">Pangkalan Asal (bandara/dermaga/pelabuhan)</label>
                  <input
                    type="text"
                    value={activeAsset.homeBaseName}
                    onChange={(e) => updateAsset(activeAsset.id, 'homeBaseName', e.target.value)}
                    placeholder="Nama pangkalan dari soal / ONC"
                    className="w-full bg-white border border-slate-300 rounded px-2 py-1.5 font-semibold text-slate-800" suppressHydrationWarning
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold uppercase tracking-wide text-slate-500 block mb-1">Preset Pangkalan (bank bandara/pelabuhan/dermaga)</label>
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
                  <label className="text-[10px] font-bold uppercase tracking-wide text-slate-500 block mb-1">Latitude Pangkalan (DMS)</label>
                  <CoordinateFieldPopup
                    axis="lat"
                    value={activeAsset.homeBasePos.lat}
                    onChange={(lat) => updateAsset(activeAsset.id, 'homeBasePos', { ...activeAsset.homeBasePos, lat })}
                    className="w-full bg-white border border-slate-300 rounded px-2 py-1.5 text-right font-mono"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold uppercase tracking-wide text-slate-500 block mb-1">Longitude Pangkalan (DMS)</label>
                  <CoordinateFieldPopup
                    axis="lng"
                    value={activeAsset.homeBasePos.lng}
                    onChange={(lng) => updateAsset(activeAsset.id, 'homeBasePos', { ...activeAsset.homeBasePos, lng })}
                    className="w-full bg-white border border-slate-300 rounded px-2 py-1.5 text-right font-mono"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold uppercase tracking-wide text-slate-500 block mb-1">{activeDomain === 'udara' ? 'V_TAS Transit (kt)' : 'V Transit (kt)'}</label>
                  <input
                    type="number" min="0" value={activeAsset.transitSpeedKts || ''}
                    onChange={(e) => updateAsset(activeAsset.id, 'transitSpeedKts', Number(e.target.value) || 0)}
                    className="w-full bg-white border border-slate-300 rounded px-2 py-1.5 text-right font-mono font-bold" suppressHydrationWarning
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold uppercase tracking-wide text-slate-500 block mb-1">V Cari (kt)</label>
                  <input
                    type="number" min="0" value={activeAsset.searchSpeedKts || ''}
                    onChange={(e) => updateAsset(activeAsset.id, 'searchSpeedKts', Number(e.target.value) || 0)}
                    className="w-full bg-white border border-slate-300 rounded px-2 py-1.5 text-right font-mono font-bold" suppressHydrationWarning
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold uppercase tracking-wide text-slate-500 block mb-1">Endurance E (jam)</label>
                  <input
                    type="number" step="0.5" min="0" value={activeAsset.enduranceHours || ''}
                    onChange={(e) => updateAsset(activeAsset.id, 'enduranceHours', Number(e.target.value) || 0)}
                    className="w-full bg-white border border-slate-300 rounded px-2 py-1.5 text-right font-mono font-bold" suppressHydrationWarning
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold uppercase tracking-wide text-slate-500 block mb-1">Track Spacing S (NM)</label>
                  <input
                    type="number" step="0.1" min="0" value={activeAsset.sweepWidthNm || ''}
                    onChange={(e) => updateAsset(activeAsset.id, 'sweepWidthNm', Number(e.target.value) || 0)}
                    className="w-full bg-white border border-slate-300 rounded px-2 py-1.5 text-right font-mono font-bold" suppressHydrationWarning
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="text-[10px] font-bold uppercase tracking-wide text-slate-500 block mb-1">Sub-Area yang Ditugaskan</label>
                  <input
                    type="text"
                    value={activeAsset.assignedSubArea ?? '-'}
                    onChange={(e) => updateAsset(activeAsset.id, 'assignedSubArea', e.target.value)}
                    className="w-full bg-white border border-slate-300 rounded px-2 py-1.5" suppressHydrationWarning
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="text-[10px] font-bold uppercase tracking-wide text-slate-500 block mb-1">CAPTAIN / PIC (header lembar EST)</label>
                  <input
                    type="text"
                    value={activeAsset.pic ?? ''}
                    onChange={(e) => updateAsset(activeAsset.id, 'pic', e.target.value)}
                    placeholder="Nama kapten/PIC bila disebut soal — kosong bila tidak ada"
                    className="w-full bg-white border border-slate-300 rounded px-2 py-1.5" suppressHydrationWarning
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold uppercase tracking-wide text-slate-500 block mb-1">Luas Sub-Area Ditugaskan (NM²)</label>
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
                    <label className="text-[10px] font-bold uppercase tracking-wide text-slate-500 block mb-1">Engine Type (fixed-wing)</label>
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
                    <label className="text-[10px] font-bold uppercase tracking-wide text-slate-500 block mb-1">TAF (Terminal Aerodrome Forecast)</label>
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
                    <label className="text-[10px] font-bold uppercase tracking-wide text-slate-500 block mb-1">Engine Helikopter</label>
                    <div className="w-full bg-slate-100 border border-slate-300 rounded px-2 py-1.5 text-slate-600">
                      Helikopter → variable transit 10%, reserve 30&apos;
                    </div>
                  </div>
                )}
              </div>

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
                      className="mt-0.5 w-32 rounded border border-slate-300 bg-white px-1.5 py-1 text-xs font-mono focus:border-sky-500 focus:outline-none"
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
                  <p className="max-w-md text-[10px] text-slate-500">
                    ETA on-scene = keberangkatan + transit satu arah (Tr Go). Kosong = belum tersedia —
                    worksheet Zta (L-1) memakai nilai lembar ini bila kolom ETA-nya kosong.
                  </p>
                </div>
              )}
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-8 gap-2 text-[11px]">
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
              {activeResult && <p className="text-[10px] text-slate-500 font-mono">{activeResult.statusMessage}</p>}
              {/* Baris NOTES lembar EST (template Excel asli): mampu/tidak
                  menyapu search area + alasan + selisih waktu. */}
              {activeResult && activeResult.notes.length > 0 && (
                <div className="rounded border border-slate-300 bg-amber-50/70 px-2.5 py-2">
                  <span className="block text-[9px] font-bold uppercase tracking-wide text-amber-800">NOTES (baris lembar EST — diteruskan ke file Excel)</span>
                  <div className="mt-1 space-y-0.5">
                    {activeResult.notes.map((line, i) => (
                      <p key={i} className="text-[11px] text-amber-950 leading-snug">{line}</p>
                    ))}
                  </div>
                </div>
              )}
              <p className="text-[10px] text-slate-500">
                Jarak transit diukur di peta (skala 1 menit peta = 1 NM): pangkalan → CSP (Go) dan Exit Point → pangkalan (Back).
                {' '}TSF udara = Tr Go + Tr Back + variable transit (piston 15%/turbin 10%) + reserve (45&apos;/30&apos;) + TAF (cerah 0&apos;/inter 30&apos;/tempo 60&apos;);
                {' '}TSF laut = Tr Go + Tr Back; OSE = endurance − TSF; luas sapuan A = (OSE/60) × V cari × S —
                {' '}tanpa faktor EST 0.85 (engine AusSAR, perbedaan IAMSAR); worksheet berhenti di OSE → nilai diteruskan ke worksheet Zta.
              </p>
            </div>
          )}

          {/* ============ LEMBAR EST TEMPLATE ASLI (1 WORKSHEET = 1 SRU) ============
              Permintaan operator: worksheet Alokasi Aset tampil SEPERTI TAB
              LAIN — halaman template ASLI (EST Air/EST Mar cetak
              Formula_IAMSAR.xlsx) digambar utuh + NILAI di-OVERLAY pada kotak
              isian (engine sama dengan rekapitulasi & ekspor Excel EST).
              Lembar mengikuti SRU AKTIF di bar pilih lembar di atas; template
              tetap tampil (kosong) sebelum ada SRU. */}
          <div className="space-y-2">
            <h3 className="flex items-center gap-1.5 text-xs font-bold text-slate-800 uppercase tracking-wider">
              <FileDown className="h-4 w-4 text-purple-700" />
              Lembar EST Template Asli — 1 Worksheet = 1 SRU
            </h3>
            <IamsarEstOriginalSheet domain={domain} asset={activeAsset} result={activeResult} />
          </div>

          {/* ================= REKAPITULASI ARMADA ================= */}
          <div className="space-y-2">
            <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
              <Compass className="h-4 w-4 text-emerald-700" /> Rekapitulasi: Transit, OSE & Sweep Width Area A (Seluruh Lembar)
            </h3>

            <div className="overflow-x-auto border border-slate-300 rounded shadow-2xs">
              <table className="w-full text-xs border-collapse">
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
                <tbody className="divide-y divide-slate-200 font-mono text-[11px]">
                  {summary.perAsset.map((res) => (
                    <tr key={res.asset.id} className={`hover:bg-slate-50 ${res.asset.id === activeAsset?.id ? 'bg-purple-50/60' : ''}`}>
                      <td className="py-1.5 px-3 font-sans font-bold text-slate-900">
                        <button type="button" onClick={() => setActiveAssetId(res.asset.id)} className="hover:underline text-left">
                          {res.asset.name || '(tanpa nama)'}
                        </button>
                        <span className="block text-[10px] text-slate-500 font-normal">
                          {assetDomain(res.asset.type) === 'udara' ? 'Alut udara — ' : 'Alut laut — '}{SRU_TYPE_LABELS[res.asset.type]}
                        </span>
                      </td>
                      <td className="py-1.5 px-3 text-right">
                        {res.transitGoDistanceNm.toFixed(1)} NM
                        <span className="block text-[10px] text-slate-500 font-sans">
                          ({res.transitGoHours.toFixed(2)} jam)
                        </span>
                      </td>
                      <td className="py-1.5 px-3 text-right">
                        {res.transitBackDistanceNm.toFixed(1)} NM
                        <span className="block text-[10px] text-slate-500 font-sans">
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
                    <td className="py-2.5 px-3 text-right text-emerald-950 bg-emerald-200 text-xs font-black">{summary.totalSweepAreaNm2.toFixed(2)} NM²</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          {/* Summary Decision Matrix — sama dengan AusSAR tanpa istilah EST */}
          <div className="p-4 rounded-lg border-2 border-slate-300 bg-slate-50 space-y-3">
            <div className="font-bold text-slate-900 text-xs uppercase tracking-wider">
              Kesimpulan Alokasi Armada:
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 font-mono text-xs">
              <div className="bg-white p-2.5 rounded border border-slate-200">
                <span className="text-slate-500 font-sans block">Total capability of all SRU:</span>
                <span className="text-base font-extrabold text-blue-900">{summary.totalSweepAreaNm2.toFixed(2)} NM²</span>
              </div>
              <div className="bg-white p-2.5 rounded border border-slate-200">
                <span className="text-slate-500 font-sans block">Target Search Area (Ao):</span>
                <span className="text-base font-extrabold text-purple-900">{ao.toFixed(2)} NM²</span>
              </div>
              <div className={`p-2.5 rounded border font-sans font-bold flex items-center gap-2 ${
                ao <= 0 || !hasValidAssets ? 'bg-amber-100 border-amber-300 text-amber-950' : summary.isSufficient ? 'bg-emerald-100 border-emerald-300 text-emerald-950' : 'bg-rose-100 border-rose-300 text-rose-950'
              }`}>
                {ao <= 0 || !hasValidAssets ? (
                  <><AlertTriangle className="h-5 w-5 text-amber-700 shrink-0" /><span>Masukkan Search Area Ao dan lengkapi data SRU untuk menilai kapasitas.</span></>
                ) : summary.isSufficient ? (
                  <>
                    <CheckCircle2 className="h-5 w-5 text-emerald-700 shrink-0" />
                    <span>Kapasitas luas sapuan gabungan memenuhi Search Area (Ao).</span>
                  </>
                ) : (
                  <>
                    <AlertTriangle className="h-5 w-5 text-rose-700 shrink-0" />
                    <span>Kapasitas luas sapuan belum memenuhi target; defisit {summary.deficitAreaNm2.toFixed(2)} NM².</span>
                  </>
                )}
              </div>
            </div>
          </div>
          <div className="rounded-lg border border-slate-300 bg-white p-4 space-y-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800">Uji Kombinasi SRU</h3>
            <p className="text-[10px] text-slate-600">Total A dibandingkan dengan Ao. Gabungkan aset hanya bila area dan pola pencariannya dikoordinasikan; ini evaluasi kapasitas, bukan keputusan operasi.</p>
            {ao <= 0 ? <p className="text-xs text-slate-500">Masukkan Ao sebelum menilai kombinasi.</p> : summary.combinations.length === 0 ? <p className="text-xs text-slate-500">Belum ada aset dengan hitungan valid.</p> : (() => {
              const meets = summary.combinations.filter((combo) => combo.meetsTarget).slice(0, 8);
              const shortfalls = summary.combinations.filter((combo) => !combo.meetsTarget).sort((a, b) => b.coveragePercent - a.coveragePercent).slice(0, 3);
              const displayed = [...meets, ...shortfalls.filter((combo) => !meets.includes(combo))];
              return <div className="overflow-x-auto"><table className="w-full text-xs border-collapse"><thead><tr className="bg-slate-100 text-slate-700"><th className="p-2 text-left">Kombinasi</th><th className="p-2 text-right">Total A (NM²)</th><th className="p-2 text-right">Coverage</th><th className="p-2 text-right">Surplus / Defisit (NM²)</th><th className="p-2 text-left">Status</th></tr></thead><tbody>{displayed.map((combo) => <tr key={combo.assetIds.join('|')} className="border-t border-slate-200"><td className="p-2">{combo.assetNames.join(' + ')}</td><td className="p-2 text-right font-mono">{combo.totalSweepAreaNm2.toFixed(2)}</td><td className="p-2 text-right font-mono">{combo.coveragePercent.toFixed(2)}%</td><td className="p-2 text-right font-mono">{combo.surplusNm2 >= 0 ? '+' : ''}{combo.surplusNm2.toFixed(2)}</td><td className="p-2">{combo.meetsTarget ? 'Memenuhi' : 'Belum memenuhi'}</td></tr>)}</tbody></table></div>;
            })()}
            <p className="text-xs font-semibold text-slate-800">{summary.recommendation}</p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
