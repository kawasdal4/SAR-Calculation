'use client';

/**
 * INTI TAB FORM ASLI IAMSAR (Batch 1) — dipakai semua tab worksheet form
 * asli (WS 1 Datum, ASW, AWA, ADW) supaya style guide overlay, layout,
 * ekspor, snapshot/staleness, override, dan MB identik di semua tab
 * (aturan: satu komponen bersama, bukan style per tab).
 *
 * Prinsip form asli tetap: halaman PDF ASLI sebagai latar (runtime R2),
 * nilai overlay dari computeOverlayItems (layar = ekspor), tanpa replika,
 * tanpa mengetik ulang label/nomor baris. Engine & store terpusat
 * (iamsarFormState) — MB hanya tampilan vektor dari nilai yang sama.
 */

import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { BookOpen, ClipboardCheck, Download, Layers, Printer, RotateCcw, Sparkles } from 'lucide-react';
import type { BoardVector } from '@/lib/sar/maneuveringBoard';
import { printPdfBlob } from '@/lib/sar/printPdfBlob';
import IamsarWorksheetMedia from '../iamsar/IamsarWorksheetMedia';
import { IamsarEditionLine, ProvenanceBadge, StaleBadge } from '../ProvenanceBadges';
import IamsarOriginalFormSheet from './IamsarOriginalFormSheet';
import IamsarWorksheetLayout, { type AccordionSection } from './IamsarWorksheetLayout';
import EditableValue from '../provenance/EditableValue';
import {
  computedOverrideKey,
  iamsarComputedTip,
} from '@/methods/iamsar/forms/provenanceTips';
import {
  IAMSAR_DATUM_CHAIN,
  IAMSAR_FORM_REGISTRY,
} from '@/methods/iamsar/forms/registry';
import type { IamsarEngineResults } from '@/methods/iamsar/forms/types';
import { computeOverlayItems, rawEditText } from '@/methods/iamsar/forms/overlay';
import { overlayFormItems } from '@/methods/iamsar/forms/exportDatumWorksheet';
import { IAMSAR_WS_SOURCE_FILE, iamsarWorksheetDocUrl } from '@/methods/iamsar/reference';
import {
  addOverride,
  approveIamsarFormSnapshot,
  buildIamsarResults,
  clearIamsarFormSnapshot,
  iamsarFormStaleness,
  iamsarSearchObjectLatText,
  lookupValue,
  removeOverride,
  saveIamsarFormStore,
  seedIamsarIdentityPlanner,
  withIamsarStoreEdited,
  type IamsarFormStore,
} from '@/lib/sar/iamsarFormState';
import { iamsarAutoDivergenceDeg, iamsarHemisphereFromLatitude } from '@/methods/iamsar/engine/wcK26';
import { parseDegText } from '@/lib/sar/iamsarWs1State';
import { loadSanitizedIamsarFormStore, onIamsarAiFieldUpdate } from '@/lib/sar/iamsarAiBridge';
import { useIamsarAssetAllocSnapshot } from '@/lib/sar/useIamsarAssetAllocSnapshot';

import {
  buildIamsarAswVectors,
  buildIamsarAwaVectors,
  buildIamsarTwcVectors,
  buildIamsarDatumFVectors,
} from '@/lib/sar/iamsarMobo';
import IamsarManualDialog from '../IamsarManualDialog';
import {
  IAMSAR_GOTO_TAB_EVENT,
  consumePendingIamsarFocus,
  type IamsarGotoDetail,
} from '../iamsar/IamsarTabLink';
import { IAMSAR_LEEWAY_ENTRIES } from '@/methods/iamsar/leewayN';
import IamsarAwaCalcPanel from './IamsarAwaCalcPanel';
import IamsarAswCalcPanel from './IamsarAswCalcPanel';
import IamsarAdwCalcPanel from './IamsarAdwCalcPanel';
import { iamsarLkpDatumBearing } from '@/lib/sar/iamsarPatternState';
import { Compass } from 'lucide-react';


export type IamsarMoboKind = 'asw' | 'awa' | 'twc' | 'datumF';

export interface IamsarFormChainTabProps {
  /** Judul chip bilah status (mis. 'IAMSAR · WS 1'). */
  statusBarTitle: string;
  /** Form yang bisa dipilih di tab ini (urutan switcher). */
  chain: readonly string[];
  defaultFormId: string;
  /** Banner applicability (aturan d — WAJIB/KONDISIONAL + syarat). */
  applicability: { level: 'WAJIB' | 'KONDISIONAL'; condition: string } | null;
  /** MB tampil untuk form tertentu — vektornya kini di kontainer Media Plot
   *  (IamsarWorksheetMedia, BAWAH worksheet) bukan di accordion form. */
  mbFor?: Record<string, IamsarMoboKind>;
  /** Kontainer Media Plot (MoBo/peta/UPS) ditampilkan di bawah worksheet
   *  untuk tab matriks media ini; MoBo otomatis memakai mbBoards dari
   *  store/engine yang sama. Kosong = tab tanpa seksi media. */
  mediaWorksheet?: string;
  /** ADW: part B dipakai 2× (toggle pass pesawat/parasut). */
  passToggle?: boolean;
  /** Teks provenance badge (mis. engine 6C golden App. Q). */
  provenanceSource?: string;
  /**
   * Panel perhitungan gaya worksheet AusSAR (tabel editable — permintaan
   * operator: cara penghitungan/format koordinat/format waktu/alur pengerjaan
   * AWA/ASW/ADW tiruan AusSAR). Menulis ke kunci store form asli yang sama
   * (sumber tunggal): panel = form asli = MB = peta/UPS = ekspor.
   */
  calcPanel?: 'awa' | 'asw' | 'adw';
  /**
   * Batch 3 — panel peta mode 'area' berlabel Application rule (opsional).
   * Konten dibangun dari store/results yang SAMA dengan worksheet (layar =
   * ekspor); atribusi media wajib (plotMediaDomain, keputusan tercatat).
   */
  mapBuilder?: (ctx: {
    store: IamsarFormStore;
    results: IamsarEngineResults;
    setStore: (s: IamsarFormStore) => void;
  }) => ReactNode;
  /**
   * Batch 4 — panel tambahan (mis. POSc kumulatif multi-pencarian) di atas
   * panel-peta; konten dibangun dari store/results yang SAMA (layar = ekspor).
   */
  extraPanel?: (ctx: {
    store: IamsarFormStore;
    results: IamsarEngineResults;
    setStore: (s: IamsarFormStore) => void;
  }) => ReactNode;
}

/** Proyeksi store untuk pass ADW aktif: 'adw.pass.*' ← pass terpilih. */
function projectAdwPass(store: IamsarFormStore, pass: 'p1' | 'p2'): IamsarFormStore {
  const values = { ...store.values };
  for (const id of ['B.1', 'B.2', 'B.4', 'B.5', 'B.6', 'B.9']) {
    values[`adw.pass.${id}`] = store.values[`adw.${pass}.${id}`] ?? '';
  }
  return { ...store, values };
}

export default function IamsarFormChainTab({
  statusBarTitle,
  chain,
  defaultFormId,
  applicability,
  mbFor,
  mediaWorksheet,
  passToggle = false,
  provenanceSource,
  calcPanel,
  mapBuilder,
  extraPanel,
}: IamsarFormChainTabProps) {
  // Store awal di-heal (koordinat → DMS kanonik ber-belahan) supaya lingkaran
  // N/S–E/W worksheet sesuai koordinat sejak mount (nilai lama dari sesi
  // sebelumnya dinormalkan sekali lalu tersimpan kanonik).
  const [store, setStore] = useState<IamsarFormStore>(loadSanitizedIamsarFormStore);
  const [activeFormId, setActiveFormId] = useState<string>(defaultFormId);
  const [activePass, setActivePass] = useState<'p1' | 'p2'>('p1');
  // Snapshot Alokasi Aset Udara/Laut (master prompt §6): sumber OSE/ETA/V untuk
  // L-1; disegarkan otomatis bila lembar alokasi berubah (§34 auto-update).
  const assetAlloc = useIamsarAssetAllocSnapshot();

  // TARGET DALAM-TAB dari link peringatan (permintaan operator: "link-nya
  // supaya bisa langsung diklik dan di isi"). Link peringatan peta/UPS dapat
  // membawa formId (switcher rantai) + panel (accordion) — diproses di sini:
  //  (a) event sar:iamsar-goto-tab dengan formId milik rantai ini → aktifkan
  //      formnya, buka panelnya, scroll ke panel;
  //  (b) pending yang dikonsumsi saat mount (tab tujuan baru dirender
  //      SETELAH page.tsx berganti tab — detail disimpan IamsarTabLink).
  useEffect(() => {
    const applyFocus = (detail: IamsarGotoDetail) => {
      if (detail.formId && chain.includes(detail.formId)) setActiveFormId(detail.formId);
      if (detail.panel) {
        const el = document.getElementById(detail.panel);
        el?.setAttribute('open', '');
        el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    };
    const onGoto = (e: Event) => {
      const detail = (e as CustomEvent<IamsarGotoDetail>).detail;
      if (!detail?.formId) return; // tanpa formId → ditangani rantai tab tujuan via pending
      if (!chain.includes(detail.formId)) return;
      consumePendingIamsarFocus(chain); // event tertangani → pending tidak perlu lagi
      applyFocus(detail);
    };
    window.addEventListener(IAMSAR_GOTO_TAB_EVENT, onGoto);
    const pending = consumePendingIamsarFocus(chain);
    let timer = 0;
    if (pending) {
      timer = window.setTimeout(() => applyFocus(pending), 80);
    }
    return () => {
      window.removeEventListener(IAMSAR_GOTO_TAB_EVENT, onGoto);
      if (timer) window.clearTimeout(timer);
    };
  }, [chain]);
  const [exportStatus, setExportStatus] = useState<string | null>(null);
  const [manualOpen, setManualOpen] = useState(false);
  const [ovrKey, setOvrKey] = useState('');
  const [ovrValue, setOvrValue] = useState('');
  const [ovrReason, setOvrReason] = useState('');

  // persist tiap perubahan store (localStorage namespace iamsar — §5b)
  useEffect(() => {
    saveIamsarFormStore(store);
  }, [store]);

  // AI asisten (profil IAMSAR): hasil ekstraksi AI dialirkan ke store form
  // asli lewat bridge — merge ke state React (effect persist di atas yang
  // menyimpan). Provenance: filledAt per storeKey ditandai aiFilled — chip
  // di toolbar menunjukkan field "diisi AI"; suntingan manual menghapusnya.
  // Bila tab ini tidak terbuka, bridge sudah memperbarui localStorage
  // sehingga nilai dimuat saat form dibuka. kind='replace' = Save/Load Case
  // profil IAMSAR: pulihkan store penuh dari kasus dimuat.
  useEffect(() => onIamsarAiFieldUpdate((upd) => {
    if (upd.kind === 'replace') {
      setStore(withIamsarStoreEdited(upd.store));
      return;
    }
    setStore((prev) => withIamsarStoreEdited({
      ...prev,
      values: { ...prev.values, ...upd.values },
      aiFilled: { ...(prev.aiFilled ?? {}), ...(upd.filledAt ?? {}) },
    }));
  }), []);

  // Identitas header worksheet (permintaan operator): "Planner's name" diisi
  // SESUAI NAMA AKUN login (/api/auth/me). Seed hanya mengisi kotak kosong
  // atau nilai auto yang belum disunting manual (lihat
  // seedIamsarIdentityPlanner) — ketikan operator/AI selalu dihormati.
  useEffect(() => {
    let cancelled = false;
    fetch('/api/auth/me')
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { u?: unknown; name?: unknown } | null) => {
        if (cancelled || !d) return;
        const accountName = typeof d.name === 'string' && d.name.trim()
          ? d.name
          : typeof d.u === 'string' ? d.u : '';
        if (!accountName.trim()) return;
        setStore((prev) => seedIamsarIdentityPlanner(prev, accountName) ?? prev);
      })
      .catch(() => {
        /* tanpa sesi → planner tetap kosong (operator isi manual) */
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const results = useMemo(() => buildIamsarResults(store, assetAlloc), [store, assetAlloc]);
  const registered = IAMSAR_FORM_REGISTRY[activeFormId] ?? IAMSAR_FORM_REGISTRY[chain[0]];
  const form = registered.def;
  // Arah acuan kemiringan area/pola: dari LKP (worksheet Datum) menuju Titik
  // Datum (G.1/G.2) — permintaan operator; tombol "Samakan" pada input
  // orientasi EA menerapkan nilai ini.
  const lkpDatum = useMemo(() => iamsarLkpDatumBearing(store, results), [store, results]);

  // Provenance AI form aktif (chip toolbar): field input yang diisi AI asisten
  // dari soal kasus — suntingan manual di sheet menghapus tandanya.
  const aiFilledKeys = useMemo(() => {
    const ai = store.aiFilled ?? {};
    return form.fields
      .filter((f) => f.kind === 'input' && f.storeKey && ai[f.storeKey])
      .map((f) => f.storeKey as string);
  }, [store.aiFilled, form]);
  const aiFilledCount = aiFilledKeys.length;

  // proyeksi pass ADW (pass aktif menentukan nilai part B)
  const effectiveStore = useMemo(
    () => (passToggle ? projectAdwPass(store, activePass) : store),
    [passToggle, store, activePass],
  );

  const { items, warnings } = useMemo(
    () => computeOverlayItems(form, effectiveStore, results, registered.resolve),
    [form, effectiveStore, results, registered],
  );

  const staleness = iamsarFormStaleness(store, activeFormId);
  const fillable = form.fields.filter((f) => f.kind !== 'unbound');
  const filled = items.filter((it) => it.kind === 'text').length;
  const fillLabel = fillable.length ? `${filled}/${fillable.length} terisi` : '';

  // docUrl SELALU lewat proxy same-origin /api/iamsar-doc — bucket r2.dev
  // tidak mengirim header CORS sehingga fetch bytes pdf.js dari browser
  // langsung ke R2 selalu gagal "Failed to fetch" (semua worksheet asli
  // menampilkan panel error). Route meneruskan Range/206 ke upstream.
  const docUrl = useMemo(() => iamsarWorksheetDocUrl(IAMSAR_WS_SOURCE_FILE), []);

  // Input manual user (jalur kedua selain AI): nilai ditulis apa adanya dan
  // tanda provenance AI untuk kunci ini DIHAPUS — manual selalu menang.
  const set = (key: string) => (value: string) =>
    setStore((prev) => {
      const aiFilled = { ...(prev.aiFilled ?? {}) };
      delete aiFilled[key];
      return withIamsarStoreEdited({ ...prev, values: { ...prev.values, [key]: value }, aiFilled });
    });

  // Keputusan rantai (bukan field form asli): entri leeway, hemisfer WC,
  // jalur TWC, pass ADW, sumber alokasi EA. Tanpa panel ini nilai tersebut
  // tidak bisa diubah dari UI sama sekali (bukan kotak di halaman PDF).
  const setDecision = (key: string, value: string) => setStore((prev) => {
    const aiFilled = { ...(prev.aiFilled ?? {}) };
    delete aiFilled[key];
    return withIamsarStoreEdited({ ...prev, values: { ...prev.values, [key]: value }, aiFilled });
  });

  const onFieldInput = (fieldId: string, value: string) => {
    const field = form.fields.find((f) => f.id === fieldId);
    if (!field?.storeKey) return;
    const key = passToggle && field.storeKey.startsWith('adw.pass.')
      ? field.storeKey.replace('adw.pass.', `adw.${activePass}.`)
      : field.storeKey;
    setStore((prev) => {
      const aiFilled = { ...(prev.aiFilled ?? {}) };
      delete aiFilled[key];
      const values = { ...prev.values, [key]: value };
      // Wind source is only authoritative until a planner edits an ASW row.
      // Clear the hidden source series so a later rebuild cannot overwrite it.
      if (/^asw\.A\.1-r\d+-(?:time|dir|spd)$/.test(key)) values['asw.sourceWindData'] = '';
      return withIamsarStoreEdited({ ...prev, values, aiFilled });
    });
  };

  const getEditText = (fieldId: string) => {
    const field = form.fields.find((f) => f.id === fieldId);
    return field ? rawEditText(field, effectiveStore) : '';
  };

  // PDF worksheet asli + overlay — SATU pembuat untuk dua aksi (permintaan
  // operator: hasil tombol Cetak & Ekspor = worksheet asli + overlay SAJA,
  // tanpa hal lain — halaman PDF hasil pdf-lib memang hanya itu).
  const buildOverlayPdf = async (mode: 'form' | 'chain') => {
    if (!docUrl) throw new Error('Dokumen sumber belum siap');
    const res = await fetch(docUrl);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const bytes = new Uint8Array(await res.arrayBuffer());
    if (mode === 'form') {
      const r = await overlayFormItems(bytes, items);
      return { bytes: r.bytes, filename: registered.exportFile, drawn: r.drawn, circled: r.circled };
    }
    const all = IAMSAR_DATUM_CHAIN.flatMap((id) => {
      const reg = IAMSAR_FORM_REGISTRY[id];
      const st = passToggle ? projectAdwPass(store, activePass) : store;
      return computeOverlayItems(reg.def, st, results, reg.resolve).items;
    });
    const r = await overlayFormItems(bytes, all);
    return { bytes: r.bytes, filename: 'iamsar-rantai-datum-terisi.pdf', drawn: r.drawn, circled: r.circled };
  };

  // CETAK: preview print = PDF worksheet asli + overlay (via iframe tersembunyi
  // — browser mencetak PDF itu, BUKAN halaman app: kartu/tombol/tab tidak ikut).
  const runPrint = async (mode: 'form' | 'chain') => {
    if (!docUrl) return;
    setExportStatus('Menyiapkan lembar untuk cetak…');
    try {
      const pdf = await buildOverlayPdf(mode);
      setExportStatus(`Mencetak — ${pdf.drawn} isian, ${pdf.circled} lingkaran.`);
      await printPdfBlob(new Blob([pdf.bytes as BlobPart], { type: 'application/pdf' }));
      setExportStatus('Cetak selesai.');
    } catch (err) {
      setExportStatus(`Cetak gagal: ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  const runExport = async (mode: 'form' | 'chain') => {
    if (!docUrl) return;
    setExportStatus('Mengunduh halaman asli…');
    try {
      setExportStatus('Menimpa isian di halaman asli…');
      const pdf = await buildOverlayPdf(mode);
      setExportStatus(`Ekspor selesai — ${pdf.drawn} isian, ${pdf.circled} lingkaran.`);
      const blob = new Blob([pdf.bytes as BlobPart], { type: 'application/pdf' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = pdf.filename;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setExportStatus(`Ekspor gagal: ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  // ==================================================================
  // MB — vektor dari store/engine yang sama (MB = form = store = ekspor)
  // ==================================================================
  const mbKind = mbFor?.[activeFormId];
  const mbBoards = useMemo((): Array<{ title: string; vectors: BoardVector[]; unit: string; target: string }> => {
    if (!mbKind) return [];
    if (mbKind === 'asw') {
      const rows = form.fields
        .filter((f) => /^A\.1-r\d+-dir$/.test(f.id))
        .map((f, i) => ({
          time: lookupValue(effectiveStore, `asw.A.1-r${i + 1}-time`),
          dir: lookupValue(effectiveStore, `asw.A.1-r${i + 1}-dir`),
          spd: lookupValue(effectiveStore, `asw.A.1-r${i + 1}-spd`),
          contribNm: results.asw?.rows[i]?.contribNm ?? null,
        }));
      return [
        {
          title: 'Papan Manuver Vektor Permukaan (ASW K-19) — kontribusi per interval & resultan E/F',
          vectors: buildIamsarAswVectors(rows, results.asw),
          unit: 'NM',
          target: 'mobo-iamsar-asw',
        },
      ];
    }
    if (mbKind === 'awa') {
      const rows = form.fields
        .filter((f) => /^A\.1-r\d+-dir$/.test(f.id))
        .map((f, i) => ({
          alt: lookupValue(effectiveStore, `awa.A.1-r${i + 1}-alt`),
          dir: lookupValue(effectiveStore, `awa.A.1-r${i + 1}-dir`),
          spd: lookupValue(effectiveStore, `awa.A.1-r${i + 1}-spd`),
          contribKtFt: results.awa?.rows[i]?.contribKtFt ?? null,
        }));
      return [
        {
          title: 'Papan Manuver Angin Atas (AWA K-10) — kontribusi per lapisan & resultan E/F',
          vectors: buildIamsarAwaVectors(rows, results.awa),
          unit: 'kts',
          target: 'mobo-iamsar-awa',
        },
      ];
    }
    if (mbKind === 'twc') {
      const comps = [
        { label: 'B.1b TC', dir: lookupValue(effectiveStore, 'twc.B.1b-dir'), spd: lookupValue(effectiveStore, 'twc.B.1b-spd') },
        { label: 'B.2b SC', dir: lookupValue(effectiveStore, 'twc.B.2b-dir'), spd: lookupValue(effectiveStore, 'twc.B.2b-spd') },
        { label: 'B.3a WC', dir: results.wc?.wcDirDegT !== null && results.wc ? String(results.wc.wcDirDegT) : '', spd: results.wc?.wcSpeedKts !== null && results.wc ? String(results.wc.wcSpeedKts) : '' },
        { label: 'B.4b OWC', dir: lookupValue(effectiveStore, 'twc.B.4b-dir'), spd: lookupValue(effectiveStore, 'twc.B.4b-spd') },
      ];
      return [
        {
          title: 'Papan manuver TWC — komponen TC/SC/WC/OWC & resultan B.5',
          vectors: buildIamsarTwcVectors(comps, results.twc?.computed ?? null),
          unit: 'kts',
          target: 'mobo-iamsar-twc',
        },
      ];
    }
    // datumF — dua papan (kiri & kanan): TWC ⊕ LW → F.1/F.2
    const di = results.datumInput;
    if (!di || !results.datum) return [];
    const src = {
      twc: { dirDegT: di.twc.dirDegT, speedKts: di.twc.speedKts },
      lwLeft: { dirDegT: di.lw.left.dirDegT, speedKts: di.lw.left.speedKts },
      lwRight: { dirDegT: di.lw.right.dirDegT, speedKts: di.lw.right.speedKts },
      drift: results.datum.drift,
    };
    return [
      { title: 'F — Drift KIRI: TWC ⊕ LW', vectors: buildIamsarDatumFVectors(src, 'left'), unit: 'kts', target: 'mobo-iamsar-datum-f-l' },
      { title: 'F — Drift KANAN: TWC ⊕ LW', vectors: buildIamsarDatumFVectors(src, 'right'), unit: 'kts', target: 'mobo-iamsar-datum-f-r' },
    ];
  }, [mbKind, form, effectiveStore, results]);

  // Penjelasan fail-closed ketika papan MB belum dapat digambar (mbBoards
  // kosong): sebutkan input yang kurang agar operator tahu harus mengisi apa
  // + link ke worksheet sumber (kontainer media merender IamsarTabLink).
  const mbEmptyHint = useMemo(() => {
    if (mbBoards.length || !mbKind) return '';
    if (mbKind === 'datumF') {
      return 'Papan Drift KIRI/KANAN (F.1/F.2 = TWC ⊕ LW) digambar otomatis setelah posisi awal (A.3), drift interval (B.2), arus TWC efektif (K-22/WC K-26), dan leeway LW efektif (K-28) menghasilkan drift. Skala papan otomatis memilih pembagian ring agar seluruh vektor fit di dalam lingkaran (paritas auto-scale papan AusSAR).';
    }
    if (mbKind === 'twc') {
      return 'Vektor TWC menunggu komponen arus (B.1b TC / B.2b SC / B.4b OWC) atau hasil WC K-26 — resultan B.5 digambar otomatis setelah terisi.';
    }
    if (mbKind === 'asw') {
      return 'Vektor ASW menunggu baris observasi A.1 (arah + laju per interval) — kontribusi NM per baris & resultan E/F digambar otomatis dari engine.';
    }
    if (mbKind === 'awa') {
      return 'Vektor AWA menunggu baris observasi A.1 (arah + kecepatan per lapisan) — kontribusi kts/ft per baris & resultan E/F digambar otomatis dari engine.';
    }
    return '';
  }, [mbBoards.length, mbKind]);

  const pageLabels = form.pages.map((p) => form.printedPageLabels[p] ?? String(p));

  const statusBar = (
    <>
      <span className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-2.5 py-1 text-xs font-bold text-white">
        {statusBarTitle}
      </span>
      {provenanceSource && <ProvenanceBadge status="VERIFIED" source={provenanceSource} />}
      {fillLabel && (
        <span className="rounded-md bg-slate-100 px-2 py-1 text-[11px] font-bold text-slate-700">
          {form.printedPageLabels[form.pages[0]]} · {fillLabel}
        </span>
      )}
      <StaleBadge state={staleness} />
      <span className="mx-1 h-4 w-px bg-slate-200" />
      {chain.map((id) => {
        const reg = IAMSAR_FORM_REGISTRY[id];
        const active = id === activeFormId;
        const st = iamsarFormStaleness(store, id);
        return (
          <button
            key={id}
            type="button"
            onClick={() => setActiveFormId(id)}
            className={
              'rounded-md px-2 py-1 text-[11px] font-bold transition-colors ' +
              (active
                ? 'bg-slate-800 text-white'
                : 'border border-slate-300 bg-white text-slate-700 hover:border-slate-400 hover:bg-slate-50')
            }
            title={st === 'stale' ? 'Hasil tersimpan sudah stale — hitung ulang' : undefined}
          >
            {reg.shortLabel}
            {st === 'stale' && <span className="ml-1 text-amber-500">●</span>}
          </button>
        );
      })}
      {passToggle && (
        <span className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-1 py-0.5">
          {(['p1', 'p2'] as const).map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => setActivePass(p)}
              className={
                'rounded px-1.5 py-0.5 text-[10px] font-bold ' +
                (activePass === p ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100')
              }
            >
              {p === 'p1' ? 'Pass 1 · pesawat' : 'Pass 2 · parasut'}
            </button>
          ))}
        </span>
      )}
      <span className="mx-1 hidden h-4 w-px bg-slate-200 sm:block" />
      {/* Isi field dua jalur: (1) AI asisten menganalisa soal kasus → tool
          set_iamsar_fields → bridge → form ini, atau Generator Soal IAMSAR
          (tab Generator); (2) sunting manual di sheet.
          Provenance: field yang diisi asisten bertanda aiFilled (chip di bawah). */}
      <button
        type="button"
        onClick={() => window.dispatchEvent(new CustomEvent('sar:open-ai-assistant'))}
        className="flex items-center gap-1 text-[11px] font-bold bg-violet-700 hover:bg-violet-600 text-white px-2.5 py-1 rounded-md transition-colors"
        title="Buka AI asisten untuk menganalisa soal kasus dan mengisi worksheet ini (atau isi manual langsung di sheet)"
      >
        <Sparkles className="h-3.5 w-3.5" /> Isi via AI (soal kasus)
      </button>
      {aiFilledCount > 0 && (
        <span
          className="inline-flex items-center gap-1 rounded-md border border-violet-300 bg-violet-50 px-1.5 py-0.5 text-[10px] font-semibold text-violet-700"
          title={`Field diisi asisten (AI soal kasus / Generator Soal IAMSAR): ${aiFilledKeys.join(', ')} — sunting manual mengganti sumbernya`}
        >
          <Sparkles className="h-3 w-3" /> {aiFilledCount} diisi asisten
        </span>
      )}
      <button
        type="button"
        onClick={() => setStore((prev) => approveIamsarFormSnapshot(prev, activeFormId))}
        className="flex items-center gap-1 text-[11px] font-bold bg-emerald-600 hover:bg-emerald-500 text-white px-2.5 py-1 rounded-md transition-colors"
      >
        <ClipboardCheck className="h-3.5 w-3.5" /> Sahkan snapshot
      </button>
      <button
        type="button"
        disabled={!store.snapshots[activeFormId]}
        onClick={() => setStore((prev) => clearIamsarFormSnapshot(prev, activeFormId))}
        className="flex items-center gap-1 text-[11px] font-bold bg-slate-600 hover:bg-slate-500 disabled:opacity-40 text-white px-2.5 py-1 rounded-md transition-colors"
      >
        <RotateCcw className="h-3.5 w-3.5" /> Hitung ulang
      </button>
      <button
        type="button"
        disabled={!docUrl}
        onClick={() => runPrint('form')}
        title="Cetak lembar worksheet asli + overlay — preview cetak berisi PDF lembar ini saja (tanpa kartu/tab aplikasi)"
        className="flex items-center gap-1 text-[11px] font-bold bg-slate-700 hover:bg-slate-600 disabled:opacity-40 text-white px-2.5 py-1 rounded-md transition-colors"
      >
        <Printer className="h-3.5 w-3.5" /> Cetak
      </button>
      <button
        type="button"
        disabled={!docUrl}
        onClick={() => runExport('form')}
        className="flex items-center gap-1 text-[11px] font-bold bg-sky-700 hover:bg-sky-600 disabled:opacity-40 text-white px-2.5 py-1 rounded-md transition-colors"
      >
        <Download className="h-3.5 w-3.5" /> Ekspor PDF
      </button>
      <button
        type="button"
        onClick={() => setManualOpen(true)}
        className="flex items-center gap-1 text-[11px] font-bold text-slate-700 border border-slate-300 bg-white hover:bg-slate-50 px-2.5 py-1 rounded-md transition-colors"
      >
        <BookOpen className="h-3.5 w-3.5" /> Lihat sumber
      </button>
      {exportStatus && (
        <span className="w-full text-[10px] text-slate-500 sm:hidden lg:inline">{exportStatus}</span>
      )}
    </>
  );

  // panel hasil antara — nilai computed form aktif (identik overlay/ekspor)
  const computedRows = form.fields
    .filter((f) => f.kind === 'computed')
    .map((f) => {
      const found = items.find((it) => it.kind === 'text' && it.fieldId === f.id);
      return {
        id: f.id,
        value: found && found.kind === 'text' ? found.text : '',
        note: f.note,
      };
    });

  const sections: AccordionSection[] = [
    {
      id: 'panel-applicability',
      title: 'Applicability & status',
      open: true,
      content: (
        <div className="space-y-1.5 text-[11px] leading-relaxed">
          {applicability ? (
            <div className="rounded-lg border border-sky-300 bg-sky-50 px-2.5 py-2 text-sky-900">
              <b>{applicability.level}</b> — {applicability.condition}
            </div>
          ) : (
            <div className="text-slate-500">Tidak ada syarat khusus untuk worksheet ini.</div>
          )}
          <div className="text-slate-500">
            Status: {staleness === 'stale' ? 'STALE — input hulu berubah, hitung ulang & sahkan ulang' : staleness === 'snapshot' ? 'SNAPSHOT disahkan' : 'FRESH (belum disahkan)'}. Field turunan read-only — perubahan hanya lewat worksheet hulu atau override tercatat.
          </div>
        </div>
      ),
    },
    // Panel perhitungan gaya worksheet AusSAR (AWA/ASW/ADW): tabel editable
    // menulis ke kunci store form asli yang sama — alur pengerjaan AusSAR
    // (isian → hasil kolom terlihat satu pandangan → mengalir ke worksheet
    // hilir) tanpa menduplikasi state.
    ...(calcPanel
      ? [
          {
            id: 'panel-calc',
            title:
              calcPanel === 'awa'
                ? 'Perhitungan AWA — cara worksheet AusSAR (tabel editable)'
                : calcPanel === 'asw'
                  ? 'Perhitungan ASW — cara worksheet AusSAR (tabel editable)'
                  : 'Perhitungan ADW — cara worksheet AusSAR (koordinat & waktu terstruktur)',
            open: true,
            content: (() => {
              // setValue langsung ke store (sumber tunggal — sama dengan form
              // asli; suntingan manual menghapus tanda provenance AI).
              const setValue = (key: string, value: string) => set(key)(value);
              if (calcPanel === 'awa') {
                return <IamsarAwaCalcPanel store={store} results={results} setValue={setValue} />;
              }
              if (calcPanel === 'asw') {
                return <IamsarAswCalcPanel store={store} results={results} setValue={setValue} />;
              }
              return (
                <IamsarAdwCalcPanel store={store} results={results} setValue={setValue} activePass={activePass} />
              );
            })(),
          } satisfies AccordionSection,
        ]
      : []),
    {
      id: 'panel-decisions',
      title: 'Keputusan rantai (LW / WC / TWC / ADW / EA)',
      open: true,
      content: (() => {
        const lwEntryId = lookupValue(store, 'lw.entry');
        const lwEntry = IAMSAR_LEEWAY_ENTRIES.find((e) => e.id === lwEntryId);
        const lwSubs = Array.isArray(lwEntry?.leewayErrorKts) ? lwEntry.leewayErrorKts : [];
        const selectCls = 'mt-0.5 w-full rounded border border-slate-300 bg-white px-1.5 py-1 text-xs font-sans focus:border-emerald-500 focus:outline-none';
        return (
          <>
          <div className="grid gap-2 text-[11px] sm:grid-cols-2">
            <label className="block">
              <span className="text-[10px] font-semibold text-slate-500">ADW active pass</span>
              <select
                value={lookupValue(store, 'adw.pass') || 'p1'}
                onChange={(e) => setDecision('adw.pass', e.target.value)}
                className={selectCls}
              >
                <option value="p1">Pass 1 — aircraft</option>
                <option value="p2">Pass 2 — parachute</option>
              </select>
            </label>
            <label className="block">
              <span className="text-[10px] font-semibold text-slate-500">LW — leeway entry (Figure N-2/N-3)</span>
              <select
                value={lwEntryId}
                onChange={(e) => setDecision('lw.entry', e.target.value)}
                className={selectCls}
              >
                <option value="">— pilih entri objek —</option>
                {IAMSAR_LEEWAY_ENTRIES.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.figure} · {e.label}
                  </option>
                ))}
              </select>
            </label>
            {lwSubs.length > 0 && (
              <label className="block">
                <span className="text-[10px] font-semibold text-slate-500">LW — leeway error sub-case</span>
                <select
                  value={lookupValue(store, 'lw.errSub')}
                  onChange={(e) => setDecision('lw.errSub', e.target.value)}
                  className={selectCls}
                >
                  <option value="">— pilih sub-kasus —</option>
                  {lwSubs.map((s) => (
                    <option key={s.label} value={s.label}>
                      {s.label} ({s.leewayErrorKts} kt)
                    </option>
                  ))}
                </select>
              </label>
            )}
            {/* Belahan bumi OTOMATIS dari lintang Search Object (Datum
                worksheet A.3 / fallback ADW A.2) per Figure N-1 — bukan
                pilihan operator; tidak ada select manual. */}
            <div className="block rounded border border-slate-200 bg-slate-50 px-2 py-1.5">
              <span className="text-[10px] font-semibold text-slate-500">WC — Hemisphere (otomatis — Figure N-1)</span>
              {(() => {
                const latText = iamsarSearchObjectLatText(store);
                const hemi = iamsarHemisphereFromLatitude(parseDegText(latText));
                const label = hemi === 'north' ? 'Utara (divergence 30° ke kanan/right)'
                  : hemi === 'south' ? 'Selatan (divergence 30° ke kiri/left)'
                  : hemi === 'equator' ? 'Pita ekuator 10°N–10°S (divergence 0°)'
                  : 'Belum dapat ditentukan';
                return (
                  <>
                    <div className="mt-0.5 text-xs font-bold text-slate-800">{label}</div>
                    <span className="mt-0.5 block text-[9px] text-slate-400">
                      {hemi !== null
                        ? `Dari lintang Search Object ${latText} (Figure N-1) — divergence default ${iamsarAutoDivergenceDeg(hemi)}°; nilai wc.4 yang terisi tetap menang.`
                        : `Lintang Search Object belum ada (A.3 / ADW A.2); koordinat SRU/perangkat tidak dipakai.${lookupValue(store, 'wc.hemi') ? ` Fallback manual tercatat: ${lookupValue(store, 'wc.hemi')}.` : ''}`}
                    </span>
                  </>
                );
              })()}
            </div>
            <label className="block">
              <span className="text-[10px] font-semibold text-slate-500">TWC — path to Datum D</span>
              <select
                value={lookupValue(store, 'twc.path')}
                onChange={(e) => setDecision('twc.path', e.target.value)}
                className={selectCls}
              >
                <option value="">— otomatis (computed bila ada) —</option>
                <option value="computed">Computed (part B)</option>
                <option value="observed">Observed (part A)</option>
              </select>
            </label>
            <label className="block">
              <span className="text-[10px] font-semibold text-slate-500">EA — Za source</span>
              <select
                value={lookupValue(store, 'ea.source')}
                onChange={(e) => setDecision('ea.source', e.target.value)}
                className={selectCls}
              >
                <option value="">— Zta (default) —</option>
                <option value="zta">Zta (L-1)</option>
                <option value="wdd-left">WDD left</option>
                <option value="wdd-right">WDD right</option>
              </select>
            </label>
            <label className="block">
              <span className="text-[10px] font-semibold text-slate-500">EA — datum kind</span>
              <select
                value={lookupValue(store, 'ea.datumKind')}
                onChange={(e) => setDecision('ea.datumKind', e.target.value)}
                className={selectCls}
              >
                <option value="">— pilih jenis datum —</option>
                <option value="point">Point</option>
                <option value="leeway">Leeway divergence</option>
                <option value="line">Line</option>
              </select>
            </label>
            <label className="block">
              <span className="text-[10px] font-semibold text-slate-500">EA — fs curve condition</span>
              <select
                value={lookupValue(store, 'ea.fsMode')}
                onChange={(e) => setDecision('ea.fsMode', e.target.value)}
                className={selectCls}
              >
                <option value="">— pilih kondisi —</option>
                <option value="ideal">Ideal</option>
                <option value="normal">Normal</option>
              </select>
            </label>
            <label className="block">
              <span className="text-[10px] font-semibold text-slate-500">EA — area orientation (°T)</span>
              <div className="mt-0.5 flex items-center gap-1">
                <input
                  type="text"
                  inputMode="decimal"
                  value={lookupValue(store, 'ea.orientation')}
                  onChange={(e) => setDecision('ea.orientation', e.target.value)}
                  placeholder="mis. 90"
                  className="w-16 rounded border border-slate-300 bg-white px-1.5 py-1 text-xs font-mono focus:border-emerald-500 focus:outline-none"
                />
                {lkpDatum.bearingDegT !== null && (
                  <button
                    type="button"
                    onClick={() => setDecision('ea.orientation', lkpDatum.bearingDegT!.toFixed(1).replace(/\.0$/, ''))}
                    title="Samakan kemiringan kotak search area dengan arah LKP (worksheet Datum) → Datum"
                    className="inline-flex items-center gap-1 rounded border border-violet-300 bg-violet-50 px-1.5 py-1 text-[10px] font-bold text-violet-800 hover:bg-violet-100"
                  >
                    <Compass className="h-3 w-3" aria-hidden />
                    {lkpDatum.bearingDegT.toFixed(1)}°T
                  </button>
                )}
              </div>
              <span className="mt-0.5 block text-[9px] text-slate-400">
                {lkpDatum.bearingDegT !== null
                  ? `arah LKP → Datum ${lkpDatum.distanceNm?.toFixed(1)} NM — klik untuk menyamakan`
                  : 'arah LKP → Datum belum dapat dibaca (hitung datum dulu)'}
              </span>
            </label>
            {/* ---- Keputusan baru prompt §2/§5/§6/§7 ---- */}
            <label className="block">
              <span className="text-[10px] font-semibold text-slate-500">Peta — domain LKP (map.domain)</span>
              <select
                value={lookupValue(store, 'map.domain')}
                onChange={(e) => setDecision('map.domain', e.target.value)}
                className={selectCls}
              >
                <option value="">— belum diputuskan —</option>
                <option value="laut">Laut — peta laut utama (SRU apa pun)</option>
                <option value="darat">Darat — peta darat + ONC konteks udara</option>
              </select>
            </label>
            <label className="block">
              <span className="text-[10px] font-semibold text-slate-500">EA — leeway area shape (ea.areaShape)</span>
              <select
                value={lookupValue(store, 'ea.areaShape')}
                onChange={(e) => setDecision('ea.areaShape', e.target.value)}
                className={selectCls}
              >
                <option value="">— pilih (saran: DD vs 4E) —</option>
                <option value="rectangle">Single rectangle (teks/caption Fig L-2, DD&lt;4E)</option>
                <option value="squares">Two squares (teks/caption Fig L-3, DD&gt;4E)</option>
              </select>
            </label>
            <label className="block">
              <span className="text-[10px] font-semibold text-slate-500">EA — line extension end (ea.extEnd)</span>
              <select
                value={lookupValue(store, 'ea.extEnd')}
                onChange={(e) => setDecision('ea.extEnd', e.target.value)}
                className={selectCls}
              >
                <option value="">— (hanya untuk extension satu ujung) —</option>
                <option value="a">End A (left datum)</option>
                <option value="b">End B (right datum)</option>
              </select>
            </label>
            <label className="block">
              <span className="text-[10px] font-semibold text-slate-500">Sub-area — aktif (sa.enabled)</span>
              <select
                value={lookupValue(store, 'sa.enabled')}
                onChange={(e) => setDecision('sa.enabled', e.target.value)}
                className={selectCls}
              >
                <option value="">— tidak —</option>
                <option value="ya">Ya — bagi area per fasilitas (V×T×S)</option>
              </select>
            </label>
          </div>
          {/* Konfirmasi bentuk leeway + DD/E/SR (prompt §5.3 — tanpa generate
              otomatis; teks/caption vs gambar Fig L-2/L-3 tertukar). */}
          <div className="mt-2 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-2 text-[11px] text-amber-900">
            <div className="font-bold">Konfirmasi bentuk area leeway divergence (Appendix L-12, Fig L-2/L-3 — leeway divergence area shape)</div>
            <div className="mt-1 grid grid-cols-2 gap-1 font-mono sm:grid-cols-4">
              <span>DD: {results.datum?.ddNm != null ? `${results.datum.ddNm.toFixed(1)} NM` : '—'}</span>
              <span>E: {results.datum ? `${results.datum.e.E.toFixed(1)} NM` : '—'}</span>
              <span>4×E: {results.datum ? `${(4 * results.datum.e.E).toFixed(1)} NM` : '—'}</span>
              <span>SR: {results.datum && results.datum.e.E > 0 ? (results.datum.ddNm / results.datum.e.E).toFixed(2) : '—'}</span>
            </div>
            <div className="mt-1">
              Saran teks/caption: {results.datum && results.datum.ddNm < 4 * results.datum.e.E ? 'single rectangle (DD<4E)' : results.datum && results.datum.ddNm > 4 * results.datum.e.E ? 'two squares (DD>4E)' : '— (DD=E·4 tepat atau data kurang)'}. Gambar pada
              salinan manual tampak tertukar terhadap teks — pilihan wajib dikonfirmasi perencana/SMC.
            </div>
            <label className="mt-1.5 flex items-center gap-2 font-semibold">
              <input
                type="checkbox"
                checked={lookupValue(store, 'ea.areaShapeConfirmed') === 'ya'}
                onChange={(e) => setDecision('ea.areaShapeConfirmed', e.target.checked ? 'ya' : '')}
              />
              Konfirmasi perencana/SMC atas pilihan bentuk (area final baru digambar setelah ini)
            </label>
          </div>
          {/* Pembagian sub-area per fasilitas (prompt §6.1): V/T/S + lebar
              kelipatan S; S nearest assignable dari EA baris 10. */}
          {lookupValue(store, 'sa.enabled') === 'ya' && (
            <div className="mt-2 rounded-lg border border-teal-200 bg-teal-50/60 px-2.5 py-2 text-[11px] text-teal-900">
              <div className="font-bold">Fasilitas sub-area — A = V × T × S (V baris 3, T baris 6, S baris 10)</div>
              <div className="mt-1 space-y-1">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="grid grid-cols-4 gap-1">
                    <input
                      type="text"
                      value={lookupValue(store, `sa.fac.${i}.name`)}
                      onChange={(e) => setDecision(`sa.fac.${i}.name`, e.target.value)}
                      placeholder={`Nama SRU ${i}`}
                      className="col-span-2 rounded border border-slate-300 px-1.5 py-1"
                    />
                    <input
                      type="text"
                      inputMode="decimal"
                      value={lookupValue(store, `sa.fac.${i}.v`)}
                      onChange={(e) => setDecision(`sa.fac.${i}.v`, e.target.value)}
                      placeholder="V kts"
                      className="rounded border border-slate-300 px-1.5 py-1 font-mono"
                    />
                    <input
                      type="text"
                      inputMode="decimal"
                      value={lookupValue(store, `sa.fac.${i}.t`)}
                      onChange={(e) => setDecision(`sa.fac.${i}.t`, e.target.value)}
                      placeholder="T jam"
                      className="rounded border border-slate-300 px-1.5 py-1 font-mono"
                    />
                    <input
                      type="text"
                      inputMode="decimal"
                      value={lookupValue(store, `sa.fac.${i}.s`)}
                      onChange={(e) => setDecision(`sa.fac.${i}.s`, e.target.value)}
                      placeholder="S nm (baris 10)"
                      className="col-span-4 rounded border border-slate-300 px-1.5 py-1 font-mono"
                    />
                  </div>
                ))}
              </div>
              <div className="mt-1 text-[10px] text-teal-800">
                Regu darat (jika ada): jarak antar-personel 5–8 m adalah pedoman normal Vol II 5.8.4 yang
                diputuskan team leader di lapangan — BUKAN hasil rumus W/Co (field terpisah, bukan S udara/laut).
              </div>
            </div>
          )}
          {/* Lineage track spacing (prompt §7.4): W/Co/So/S tersimpan terpisah. */}
          {(() => {
            const ea = results.ea;
            if (!ea) return null;
            return (
            <div className="mt-2 rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-[11px] text-slate-700">
              <div className="font-bold">Lineage track spacing (S tidak menimpa So — §7.1.6)</div>
              <div className="mt-1 overflow-x-auto">
                <table className="w-full border-collapse text-[10px]">
                  <thead>
                    <tr className="bg-slate-50 text-left">
                      <th className="border border-slate-200 px-1.5 py-1">Kolom</th>
                      <th className="border border-slate-200 px-1.5 py-1">W corrected (Zta b.12)</th>
                      <th className="border border-slate-200 px-1.5 py-1">Co = Za/Ao (b.8)</th>
                      <th className="border border-slate-200 px-1.5 py-1">So = W/Co (b.9)</th>
                      <th className="border border-slate-200 px-1.5 py-1">S assignable (b.10)</th>
                      <th className="border border-slate-200 px-1.5 py-1">A = V×T×S</th>
                    </tr>
                  </thead>
                  <tbody>
                    {ea.columns.map((c, i) => {
                      const w = results.zta?.columns[i]?.wNm ?? null;
                      const so = ea.soByColumn[i] ?? null;
                      const fmt = (v: number | null, d = 2) => (v == null || !Number.isFinite(v) ? '—' : v.toFixed(d));
                      return (
                        <tr key={i}>
                          <td className="border border-slate-200 px-1.5 py-1 font-mono">{i + 1}</td>
                          <td className="border border-slate-200 px-1.5 py-1 font-mono">{fmt(w)} nm</td>
                          <td className="border border-slate-200 px-1.5 py-1 font-mono">{fmt(ea.co)}</td>
                          <td className="border border-slate-200 px-1.5 py-1 font-mono">{fmt(so)} nm</td>
                          <td className="border border-slate-200 px-1.5 py-1 font-mono">{fmt(c.sNm)} nm</td>
                          <td className="border border-slate-200 px-1.5 py-1 font-mono">{fmt(c.aNm2)} nm²</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <div className="mt-1 text-[10px] text-slate-500">
                Actual track spacing diisi setelah operasi pada Search evaluation worksheet (field terpisah — bukan untuk perencanaan awal).
              </div>
            </div>
            );
          })()}
          </>
        );
      })(),
    },
    {
      id: 'panel-hasil',
      title: 'Hasil antara (identik form/MB/ekspor) — input manual + tooltip provenance',
      open: true,
      content: (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
          {computedRows.map((r) => {
            const field = form.fields.find((f) => f.id === r.id);
            if (!field) return null;
            // Kunci override = kunci yang DIPAKAI resolver (probe sentinel —
            // asw memakai field.id, twc/wc/k13/... memakai '<prefix>.<id>').
            const ovrKey = computedOverrideKey(activeFormId, field, registered.resolve, results);
            const ovr = store.overrides.find((o) => o.key === ovrKey) ?? null;
            return (
              <EditableValue
                key={r.id}
                label={r.id}
                value={r.value}
                spec={iamsarComputedTip(activeFormId, field, r.value, provenanceSource, ovr)}
                override={ovr}
                onCommit={(value, reason) =>
                  setStore((prev) => withIamsarStoreEdited(addOverride(prev, { key: ovrKey, value, reason })))
                }
                onRemove={() => setStore((prev) => removeOverride(prev, ovrKey))}
              />
            );
          })}
        </div>
      ),
    },
    ...(extraPanel
      ? [
          {
            id: 'panel-kumulatif',
            title: 'POSc kumulatif multi-pencarian (L-28 berantai + peta probabilitas)',
            open: true,
            content: extraPanel({ store, results, setStore }),
          } satisfies AccordionSection,
        ]
      : []),
    ...(mapBuilder
      ? [
          {
            id: 'panel-peta',
            title: 'Peta area (mode area — geometri terhitung, bukan chart resmi)',
            open: true,
            content: mapBuilder({ store, results, setStore }),
          } satisfies AccordionSection,
        ]
      : []),
    {
      id: 'panel-peringatan',
      title: 'Peringatan & status',
      open: warnings.length > 0 || staleness === 'stale',
      badge: warnings.length > 0 ? `${warnings.length} perlu kalibrasi` : undefined,
      content: (
        <div className="space-y-1.5 text-[11px] leading-relaxed">
          {staleness === 'stale' && (
            <div className="rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-2 text-amber-800">
              Input (atau worksheet hulu) berubah setelah snapshot disahkan — sahkan ulang
              setelah verifikasi.
            </div>
          )}
          {results.asw?.warningOver24h && (
            <div className="rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-2 text-amber-800">
              Interval perataan ASW &gt; 24 jam tanpa justifikasi (K-20) — isi justifikasi
              atau rata-rata per 24 jam.
            </div>
          )}
          {results.wc?.missingHemisphere && (
            <div className="rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-2 text-amber-800">
              Hemisfer belum dipilih (WC baris 5) — keputusan operator (utara: tambah
              divergence; selatan: kurang).
            </div>
          )}
          {results.lw?.windOutOfRange && (
            <div className="rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-2 text-amber-800">
              Kecepatan ASW di luar rentang graf leeway (0–34 kts) — tidak diekstrapolasi.
            </div>
          )}
          {results.lw?.errSubMissing && (
            <div className="rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-2 text-amber-800">
              Entri leeway ber-sub-kasus — pilih sub-kasus error di panel input LW.
            </div>
          )}
          {warnings.length === 0 && staleness !== 'stale' && (
            <div className="text-slate-500">Tidak ada peringatan — semua isian muat pada kotaknya.</div>
          )}
          {warnings.map((w) => (
            <div key={w.fieldId} className="rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-2 text-amber-800">
              <b>{w.fieldId}</b> — {w.message}
            </div>
          ))}
        </div>
      ),
    },
    {
      id: 'panel-override',
      title: 'Override operator (tercatat — aturan b.2)',
      badge: store.overrides.length ? `${store.overrides.length} aktif` : undefined,
      content: (
        <div className="space-y-2 text-[11px]">
          <div className="flex flex-wrap items-end gap-2">
            <label className="block">
              <span className="text-[10px] font-semibold text-slate-500">Field/kunci</span>
              <input
                type="text"
                value={ovrKey}
                onChange={(e) => setOvrKey(e.target.value)}
                placeholder="mis. twc.B.5-dir"
                className="mt-0.5 w-40 rounded border border-slate-300 px-1.5 py-1 text-xs"
              />
            </label>
            <label className="block">
              <span className="text-[10px] font-semibold text-slate-500">Nilai</span>
              <input
                type="text"
                value={ovrValue}
                onChange={(e) => setOvrValue(e.target.value)}
                className="mt-0.5 w-24 rounded border border-slate-300 px-1.5 py-1 text-xs"
              />
            </label>
            <label className="block flex-1">
              <span className="text-[10px] font-semibold text-slate-500">Alasan (wajib)</span>
              <input
                type="text"
                value={ovrReason}
                onChange={(e) => setOvrReason(e.target.value)}
                className="mt-0.5 w-full rounded border border-slate-300 px-1.5 py-1 text-xs"
              />
            </label>
            <button
              type="button"
              disabled={!ovrKey.trim() || !ovrReason.trim()}
              onClick={() => {
                setStore((prev) => withIamsarStoreEdited(addOverride(prev, { key: ovrKey.trim(), value: ovrValue, reason: ovrReason.trim() })));
                setOvrKey('');
                setOvrValue('');
                setOvrReason('');
              }}
              className="rounded-md bg-slate-800 px-2.5 py-1.5 text-[11px] font-bold text-white disabled:opacity-40"
            >
              Catat override
            </button>
          </div>
          {store.overrides.length === 0 ? (
            <div className="text-slate-500">Tidak ada override — semua nilai dari input/engine.</div>
          ) : (
            <div className="space-y-1">
              {store.overrides.map((o) => (
                <div key={o.key} className="flex items-center justify-between rounded border border-slate-200 bg-slate-50 px-2 py-1">
                  <span>
                    <b>{o.key}</b> = {o.value} — {o.reason}{' '}
                    <span className="text-slate-400">({new Date(o.at).toLocaleString('id-ID')})</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setStore((prev) => removeOverride(prev, o.key))}
                    className="text-[10px] font-bold text-red-600 hover:underline"
                  >
                    hapus
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      ),
    },
    {
      id: 'panel-provenance',
      title: 'Provenance & snapshot',
      content: (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {provenanceSource && <ProvenanceBadge status="VERIFIED" source={provenanceSource} />}
            <StaleBadge state={staleness} />
          </div>
          <IamsarEditionLine source="Vol II 2022 · App. K (halaman asli — runtime R2)" />
          <div className="text-[10px] leading-relaxed text-slate-500">
            Nilai di form, MB, peta/UPS, dan ekspor berasal dari satu store & engine yang
            sama. Snapshot: {store.snapshots[activeFormId] ? 'disahkan (badge SNAPSHOT; berubah → STALE)' : 'belum ada (badge tanpa status)'}.
          </div>
        </div>
      ),
    },
    {
      id: 'panel-sumber',
      title: 'Sumber & ekspor paket rantai',
      content: (
        <div className="space-y-2">
          <div className="text-[11px] leading-relaxed text-slate-600">
            Halaman asli: {form.pages.map((p) => `${form.printedPageLabels[p]} (PDF ${p})`).join(', ')}.
            {passToggle && ' Part B dipakai dua kali (pass pesawat & parasut) — ekspor merender pass aktif.'}
          </div>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setManualOpen(true)}
              className="flex items-center gap-1 text-[11px] font-bold text-slate-700 border border-slate-300 bg-white hover:bg-slate-50 px-2.5 py-1 rounded-md"
            >
              <BookOpen className="h-3.5 w-3.5" /> Lihat sumber (manual)
            </button>
            <button
              type="button"
              disabled={!docUrl}
              onClick={() => runPrint('chain')}
              title="Cetak seluruh rantai datum (K-13/K-14 → E) — preview cetak berisi PDF paket rantai saja"
              className="flex items-center gap-1 text-[11px] font-bold bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-white px-2.5 py-1 rounded-md"
            >
              <Printer className="h-3.5 w-3.5" /> Cetak paket rantai datum
            </button>
            <button
              type="button"
              disabled={!docUrl}
              onClick={() => runExport('chain')}
              className="flex items-center gap-1 text-[11px] font-bold bg-slate-700 hover:bg-slate-600 disabled:opacity-40 text-white px-2.5 py-1 rounded-md"
            >
              <Layers className="h-3.5 w-3.5" /> Ekspor paket rantai datum ({IAMSAR_DATUM_CHAIN.length} form)
            </button>
          </div>
          <p className="text-[10px] leading-relaxed text-slate-500">
            Ekspor menyalin halaman ASLI sebagai vektor lalu menimpa isian pada koordinat pt
            yang sama dengan layar (Helvetica-Bold rata tengah + lingkaran belahan).
            {exportStatus}
          </p>
        </div>
      ),
    },
  ];

  return (
    <>
      <IamsarWorksheetLayout
        statusBar={statusBar}
        pageLabels={pageLabels}
        jumpLinks={[
          { id: 'panel-applicability', label: 'Status' },
          ...(calcPanel ? [{ id: 'panel-calc', label: 'Perhitungan' }] : []),
          { id: 'panel-decisions', label: 'Keputusan rantai' },
          { id: 'panel-hasil', label: 'Hasil antara' },
          ...(extraPanel ? [{ id: 'panel-kumulatif', label: 'POSc kumulatif' }] : []),
          ...(mapBuilder ? [{ id: 'panel-peta', label: 'Peta area' }] : []),
          { id: 'panel-peringatan', label: 'Peringatan' },
          { id: 'panel-sumber', label: 'Sumber' },
        ]}
        renderWorksheet={({ zoom, onScaleChange }) => (
          <IamsarOriginalFormSheet
            title={form.title}
            docUrl={docUrl}
            form={form}
            items={items}
            zoom={zoom}
            onScaleChange={onScaleChange}
            onFieldInput={onFieldInput}
            getEditText={getEditText}
            aiFilled={store.aiFilled}
          />
        )}
        sections={sections}
      />
      {/* Kontainer Media Plot SATU CARD (MoBo/Peta Laut/Darat/ONC/UPS via
          sub-tab) — MoBo memakai mbBoards dari store/engine yang SAMA dengan
          form di atas (layar = ekspor). Tab tanpa media: mediaWorksheet
          kosong → tidak dirender. */}
      {mediaWorksheet && (
        <IamsarWorksheetMedia worksheet={mediaWorksheet} mbBoards={mbBoards} mbEmptyHint={mbEmptyHint} store={store} results={results} />
      )}
      <IamsarManualDialog open={manualOpen} onOpenChange={setManualOpen} />
    </>
  );
}
