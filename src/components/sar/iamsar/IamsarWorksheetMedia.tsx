'use client';

/**
 * IamsarWorksheetMedia — SATU KONTAINER MEDIA PLOT per worksheet profil
 * IAMSAR. Semua tampilan plotting (MoBo papan manuver, Peta Laut digital,
 * Peta Darat, Peta ONC, dan UPS) digabung ke dalam satu Card dengan baris
 * sub-tab kecil di kepala kontainer — tampil satu media pada satu waktu,
 * konten media aktif saja yang dimount (Leaflet berat dirender lazy).
 *
 * Fitur kontainer disetarakan dengan kartu peta Leaflet profil AusSAR
 * (permintaan operator): LAYAR PENUH seluruh kontainer (media aktif memenuhi
 * viewport) dan CETAK A3/A4 full peta untuk media peta Leaflet (laut/darat/
 * onc) via MediaPrintDialog — UPS & MoBo punya menu cetak vektor sendiri
 * (SheetPrintMenu) di toolbarnya masing-masing.
 *
 * MoBo dirender mode `embedded` — TANPA Card sendiri sehingga papan manuver
 * menyatu dengan kontainer ini (satu kontainer, bukan card-dalam-card).
 *
 * Matriks media per worksheet mengikuti spesifikasi "Worksheet yang
 * Memerlukan Plotting Peta, Chart, UPS & MB" (IAMSAR 2022) bagian A/§B
 * + aturan MAP-16/17/18/19:
 *  - MoBo = papan manuver vektor dari store/engine worksheet yang SAMA
 *    (AWA, ASW, TWC, Datum bagian F) — dipindah dari accordion form ke
 *    kontainer ini (diterima via prop mbBoards dari IamsarFormChainTab).
 *  - Peta Laut = Leaflet digital (OSM + OpenSeaMap) — media utama LKP
 *    laut (MAP-16), tampilan sama dengan kartu Peta Laut bawah halaman.
 *  - Peta Darat + ONC bersama bila LKP darat & SRU udara (MAP-17/18).
 *  - UPS = lembar plotting vektor/posisi lokal (AWA, Marine Datum).
 *
 * Keputusan provenance: 'Planner decision' (aturan plotMediaDomain.ts —
 * bukan nilai engine; tanpa silent default).
 */

import dynamic from 'next/dynamic';
import { Minimize2 } from 'lucide-react';
import SarMapCoordBox from '../SarMapCoordBox';
import { useEffect, useMemo, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Map as MapIcon, Printer, Info, Eye, EyeOff, Route } from 'lucide-react';
import type { BoardVector } from '@/lib/sar/maneuveringBoard';
import { IAMSAR_PLOT_MEDIA_PROVENANCE } from '@/methods/iamsar/plotMediaDomain';
import ManeuveringBoard from '../ManeuveringBoard';
import { FullscreenToggleButton } from '../FullscreenToggleButton';
import { useFullscreen } from '@/hooks/use-fullscreen';
import MediaPrintDialog, { type MediaPrintKind } from './MediaPrintDialog';
import type { IamsarFormStore } from '@/lib/sar/iamsarFormState';
import type { IamsarEngineResults } from '@/methods/iamsar/forms/types';
import { buildIamsarMapOverlay, buildIamsarCoordBoxData, iamsarWarningLink, type IamsarMapOverlay } from '@/lib/sar/iamsarMapOverlay';
import { useIamsarFormStoreLive } from '@/lib/sar/useIamsarFormStoreLive';
import { IAMSAR_ASSET_ALLOC_CHANGED_EVENT } from '@/lib/sar/iamsarAssetAllocStore';
import { IAMSAR_OPERATION_GROUP_CHANGED_EVENT } from '@/methods/iamsar/multiUnit';
import { resolveIamsarMapDomainPlan, iamsarOverlayMediaForDomain } from '@/lib/sar/iamsarMapDomain';
import { detectLkpEnvironment } from '@/lib/sar/iamsarLandDetect';
import IamsarTabLink from './IamsarTabLink';
import {
  computeIamsarPattern,
  buildIamsarPatternOverlay,
  type IamsarPatternInputs,
  type IamsarPatternOverlay,
} from '@/lib/sar/iamsarPatternState';

// Leaflet butuh window → semua media peta didaftarkan dynamic ssr:false
// (pola yang sama dengan pemakaian fitur peta di profil AusSAR).
const SeaMapMount = dynamic(() => import('../SeaMapMount'), { ssr: false });
const IamsarLandMap = dynamic(() => import('./IamsarLandMap'), { ssr: false });
const IamsarOncMap = dynamic(() => import('./IamsarOncMap'), { ssr: false });
const IamsarUpsSheet = dynamic(() => import('./IamsarUpsSheet'), { ssr: false });
const AdwUpsSheet = dynamic(() => import('../AdwUpsSheet'), { ssr: false });

type MediaKind = 'mobo' | 'laut' | 'darat' | 'onc' | 'ups';

const PATTERN_STORAGE_KEY = 'sar.iamsar.pattern.v1';

/** Kelompok layer (prompt §4.1.6/§8.2): visibility on/off per kelompok. */
type LayerGroup = 'datum' | 'vektor' | 'area' | 'subarea' | 'konstruksi' | 'pola';

const LAYER_GROUP_LABEL: Record<LayerGroup, string> = {
  datum: 'Datum & LKP',
  vektor: 'Drift vectors (TWC/LW/DD/E + ADW)',
  area: 'Adjusted search area',
  subarea: 'Sub-area & CSP',
  konstruksi: 'Construction circles R',
  pola: 'Search pattern (legs)',
};

/** Baca state pola dari storage pola (satu sumber dengan worksheet pola). */
function readPatternInputs(): IamsarPatternInputs | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(PATTERN_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { inputs?: IamsarPatternInputs };
    return parsed.inputs ?? null;
  } catch {
    return null;
  }
}

/** Live state pola — ikut berubah saat worksheet pola menyimpan. */
function useIamsarPatternLive(): IamsarPatternInputs | null {
  const [inputs, setInputs] = useState<IamsarPatternInputs | null>(readPatternInputs);
  useEffect(() => {
    const sync = () => setInputs(readPatternInputs());
    window.addEventListener('sar:iamsar-pattern-changed', sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener('sar:iamsar-pattern-changed', sync);
      window.removeEventListener('storage', sync);
    };
  }, []);
  return inputs;
}

/** Satu papan manuver (vektor dari store/engine worksheet yang sama). */
export interface IamsarMbBoard {
  title: string;
  vectors: BoardVector[];
  unit: string;
  target: string;
}

interface MediaSpec {
  media: MediaKind[];
  /** Dasar penempatan menurut spesifikasi (ditampilkan ke operator). */
  alasan: string;
}

/** Matriks media per tab IAMSAR — turunan langsung spesifikasi §B. */
export const WORKSHEET_MEDIA: Record<string, MediaSpec> = {
  awa: {
    media: ['mobo', 'ups'],
    alasan:
      'AWA (K-10): Manoeuvring Board atau UPS untuk plot vektor kontribusi angin per interval — chart/calculator juga diperbolehkan instruksi (spesifikasi §B baris AWA; K-10–K-11).',
  },
  ws1: {
    media: ['mobo', 'ups'],
    alasan:
      'Marine Datum (K-13/K-14): UPS atau chart untuk memplot starting position, drift, datum kiri/kanan dan mengukur jarak DD (spesifikasi §B Marine Datum; K-12–K-18); papan manuver bagian F (TWC ⊕ LW kiri/kanan) dari nilai rantai yang sama.',
  },
  asw: {
    media: ['mobo'],
    alasan:
      'ASW (K-19): vektor kontribusi per interval di Manoeuvring Board — "bukan plot peta geografis" (spesifikasi §B baris ASW); resultan E/F digambar dari nilai worksheet yang sama.',
  },
  aero: {
    media: ['laut', 'darat', 'onc', 'ups'],
    alasan:
      'Aeronautical Drift (K-6/K-7): media mengikuti domain LKP — Peta Laut bila LKP laut (MAP-16); Peta Darat bila LKP darat; bila SRU udara dikerahkan, ONC menjadi referensi tambahan BERSAMA Peta Darat (MAP-17). UPS tersedia sebagai lembar plotting vektor glide/drift ADW (B.8/B.9/B.11/B.12).',
  },
  land: {
    media: ['laut', 'darat', 'onc'],
    alasan:
      'Pencarian darat: Peta Darat/topografi adalah peta utama (Vol III §12 — fasilitas darat dibekali peta skala besar dengan area ditandai); Peta Laut tersedia untuk konteks pantai/laut terdekat; ONC referensi navigasi udara, bukan pengganti (MAP-18).',
  },
  ea: {
    media: ['laut', 'darat', 'onc'],
    alasan:
      'Effort Allocation (L-7/L-8): plot circle/adjusted search area/corner points pada suitable chart — Peta Laut untuk area laut (MAP-16), Peta Darat untuk area darat; ONC referensi udara bila SRU udara; UPS hanya alat plot manual lokal.',
  },
  'ea-gen': {
    media: ['laut', 'darat', 'onc'],
    alasan:
      'Generalized EA (L-18/L-19): tiga trial area digambar di probability map sesuai domain — Peta Laut untuk probability area laut; Peta Darat untuk area darat; ONC referensi udara tambahan.',
  },
  mpm: {
    media: ['laut', 'darat', 'onc'],
    alasan:
      'Initial probability maps (App. M): probability grid digambar pada chart/map overlay — Peta Laut bila LKP/domain laut; Peta Darat bila darat; ONC mendampingi untuk gambaran navigasi udara (bukan media detail).',
  },
  sap: {
    media: ['laut', 'darat', 'onc'],
    alasan:
      'Search Action Plan (L-23/24): boundary, corner points, CSP, creep pada media sesuai LKP — Peta Laut bila LKP laut; Peta Darat bila LKP darat; bila SRU udara, Peta Darat BERSAMA ONC.',
  },
  'search-pattern': {
    media: ['laut', 'darat', 'onc'],
    alasan:
      'Pola & Rute (Vol II §5.5 / Vol III §12): CSP, leg, turn points, track spacing digambar pada media sesuai tugas yang dinavigasi — Peta Laut untuk operasi laut, Peta Darat untuk operasi darat, ONC perspektif udara.',
  },
  eval: {
    media: ['laut', 'darat', 'onc'],
    alasan:
      'Search Evaluation (L-28): sub-area diplot pada probability map media yang sama dengan awal — Peta Laut bila domain laut; Peta Darat bila domain darat; ONC hanya konteks/rute udara.',
  },
};

/** Urutan kanonik sub-tab di kepala kontainer. */
const MEDIA_ORDER: MediaKind[] = ['mobo', 'laut', 'darat', 'onc', 'ups'];

/** Label pendek sub-tab. */
const MEDIA_TAB_LABEL: Record<MediaKind, string> = {
  mobo: 'MoBo',
  laut: 'Peta Laut',
  darat: 'Peta Darat',
  onc: 'Peta ONC',
  ups: 'UPS',
};

/** Label panjang deskriptif (ditampilkan di kotak info mengikuti media aktif). */
const MEDIA_LABEL: Record<MediaKind, string> = {
  mobo: 'MoBo (Manoeuvring Board) — papan manuver vektor dari nilai worksheet yang sama',
  laut: 'Peta Laut — media utama LKP laut (Leaflet digital OSM + OpenSeaMap, MAP-16)',
  darat: 'Peta Darat — media utama search area (LKP darat)',
  onc: 'Peta ONC — referensi navigasi udara (bersama media utama)',
  ups: 'UPS — lembar plotting vektor & posisi (alat bantu lokal)',
};

export default function IamsarWorksheetMedia({
  worksheet,
  mbBoards = [],
  mbEmptyHint = '',
  store: storeProp,
  results: resultsProp,
}: {
  worksheet: string;
  /** Papan manuver dari IamsarFormChainTab (store/engine yang sama). */
  mbBoards?: IamsarMbBoard[];
  /** Penjelasan input yang kurang saat papan belum dapat digambar (fail-closed). */
  mbEmptyHint?: string;
  /** Store form terpusat — bila kosong, dibaca live dari localStorage/bridge. */
  store?: IamsarFormStore;
  /** Hasil engine — bila kosong, dihitung dari store live. */
  results?: IamsarEngineResults;
}) {
  const spec = WORKSHEET_MEDIA[worksheet];
  const baseAvailable = spec ? MEDIA_ORDER.filter((k) => spec.media.includes(k)) : [];
  const [active, setActive] = useState<MediaKind>(baseAvailable[0] ?? 'laut');
  const [printKind, setPrintKind] = useState<MediaPrintKind | null>(null);
  // Layer visibility (prompt §4.1.6): on/off per kelompok — default semua ON.
  const [layers, setLayers] = useState<Record<LayerGroup, boolean>>({
    datum: true,
    vektor: true,
    area: true,
    subarea: true,
    konstruksi: true,
    pola: true,
  });
  const [showPatternOverlay, setShowPatternOverlay] = useState(true);
  // CHECKLIST LABEL VEKTOR (permintaan operator: "buat ceklist pilihan untuk
  // menyembunyikan label; bisa dipilih label pada vektor mana saja"): state
  // per vektor (key = kind:index:label) — persist di localStorage agar pilihan
  // bertahan antar sesi. showLabel=false menyembunyikan LABEL saja; geometri
  // vektor tetap digambar.
  const HIDDEN_LABELS_KEY = 'sar.iamsar.hiddenLabels.v1';
  const [hiddenLabels, setHiddenLabels] = useState<Record<string, boolean>>(() => {
    if (typeof window === 'undefined') return {};
    try { return JSON.parse(window.localStorage.getItem(HIDDEN_LABELS_KEY) ?? '{}') as Record<string, boolean>; }
    catch { return {}; }
  });
  const [showLabelPanel, setShowLabelPanel] = useState(false);
  useEffect(() => {
    try { window.localStorage.setItem(HIDDEN_LABELS_KEY, JSON.stringify(hiddenLabels)); }
    catch { /* storage penuh/tidak tersedia — pilihan sesi saja */ }
  }, [hiddenLabels]);
  const toggleLabelHidden = (key: string) => {
    setHiddenLabels((prev) => { const next = { ...prev }; if (next[key]) delete next[key]; else next[key] = true; return next; });
  };
  // Selalu berlangganan store live: tab non-form (sap/search-pattern/ups)
  // tidak punya props store, tetapi harus menampilkan overlay kasus yang sama.
  const live = useIamsarFormStoreLive();
  const effectiveStore = storeProp ?? live.store;
  const effectiveResults = resultsProp ?? live.results;
  const [assetOverlayRevision, setAssetOverlayRevision] = useState(0);
  useEffect(() => {
    const refresh = () => setAssetOverlayRevision((value) => value + 1);
    window.addEventListener(IAMSAR_ASSET_ALLOC_CHANGED_EVENT, refresh);
    window.addEventListener(IAMSAR_OPERATION_GROUP_CHANGED_EVENT, refresh);
    window.addEventListener('storage', refresh);
    return () => { window.removeEventListener(IAMSAR_ASSET_ALLOC_CHANGED_EVENT, refresh); window.removeEventListener(IAMSAR_OPERATION_GROUP_CHANGED_EVENT, refresh); window.removeEventListener('storage', refresh); };
  }, []);
  const overlay = useMemo(
    () => buildIamsarMapOverlay(effectiveStore, effectiveResults),
    [effectiveStore, effectiveResults, assetOverlayRevision],
  );
  // PEMILIHAN PETA BERDASARKAN LKP (prompt §2): keputusan operator map.domain
  // menentukan urutan media (utama dulu) — TIDAK dari jenis SRU. Bila keputusan
  // belum diambil, letak LKP diperkirakan dari garis pantai (plot dulu di peta,
  // deteksi perkiraan) — keputusan operator tetap yang menang.
  const detected = useMemo(
    () => (overlay.lkp ? detectLkpEnvironment(overlay.lkp.lat, overlay.lkp.lng) : null),
    [overlay.lkp],
  );
  const domainPlan = useMemo(
    () => resolveIamsarMapDomainPlan(effectiveStore.values['map.domain'], detected),
    [effectiveStore.values, detected],
  );
  // Overlay vektor HANYA pada media yang sesuai ketentuan domain (permintaan
  // operator): laut → Peta Laut; darat → Peta Darat + ONC; belum diketahui →
  // semua media (tahap plot LKP untuk menentukan letak).
  const overlayMedia = useMemo(
    () => iamsarOverlayMediaForDomain(domainPlan.effective),
    [domainPlan.effective],
  );
  const activeShowsOverlay = overlayMedia.has(active);
  // Overlay untuk dialog cetak A3/A4 — TAMPILAN YANG SAMA dengan layar /
  // layar penuh (permintaan operator: hasil cetak peta = tampilan fungsi
  // Fullscreen): marker/garis termasuk pola (bila toggle ON) + poligon +
  // lingkaran hasil filter layer, plus KOTAK KOORDINAT kiri-atas. HANYA bila
  // media cetak sesuai ketentuan domain (aturan identik layar — MAP-01..03).
  // Null → dialog menampilkan base map + catatan tanpa rekaan.
  const coordBoxData = useMemo(
    () => buildIamsarCoordBoxData(overlay),
    [overlay],
  );
  const available = useMemo(
    () =>
      [...baseAvailable].sort(
        (a, b) => domainPlan.mediaOrder.indexOf(a) - domainPlan.mediaOrder.indexOf(b),
      ),
    [baseAvailable, domainPlan],
  );
  // Overlay pola dari worksheet pola (satu sumber) — digambar saat toggle ON
  // dan pola valid; pola mengikuti media aktif (laut/darat/ONC).
  const patternInputs = useIamsarPatternLive();
  const patternOverlay = useMemo<IamsarPatternOverlay | null>(() => {
    if (!patternInputs) return null;
    const computed = computeIamsarPattern(patternInputs);
    return buildIamsarPatternOverlay(patternInputs, computed);
  }, [patternInputs]);
  // Filter overlay per kelompok layer + gabung pola (semua tetap satu geometri
  // sumber; hanya tampilan yang difilter — geometri worksheet tidak berubah).
  // Media yang tidak sesuai ketentuan domain → TANPA overlay vektor (dasar
  // peta saja; permintaan operator §2).
  const shownOverlay = useMemo<IamsarMapOverlay>(() => {
    if (!activeShowsOverlay) {
      return {
        ...overlay,
        markers: [],
        lines: [],
        polygons: [],
        circles: [],
        warnings: overlay.warnings,
      };
    }
    const isSub = (p: (typeof overlay.polygons)[number]) => Boolean(p.facility || (p.designation ?? '').includes('-'));
    const isZone = (p: (typeof overlay.polygons)[number]) => p.label?.startsWith('COORDINATION ZONE') || p.label?.startsWith('NO FLY / RESTRICTED');
    const filtered: IamsarMapOverlay = {
      ...overlay,
      markers: overlay.markers.filter((m) => {
        if (m.label.startsWith('CZ-') || m.label.startsWith('NFZ-')) return true;
        if (m.label.startsWith('CSP')) return layers.subarea;
        if (m.source?.includes('L-23')) return layers.area;
        if (m.label === 'Splash (B.14)') return layers.vektor;
        return layers.datum;
      }),
      lines: overlay.lines.filter(() => layers.vektor),
      polygons: overlay.polygons.filter((p) => isZone(p) || (isSub(p) ? layers.subarea : layers.area)),
      circles: overlay.circles.filter((c) => (c.color === '#f59e0b' ? layers.vektor : layers.konstruksi)),
    };
    return filtered;
  }, [overlay, layers, activeShowsOverlay]);
  const patternVisible = showPatternOverlay && layers.pola && patternOverlay !== null && activeShowsOverlay;
  // DAFTAR LABEL untuk ceklist: semua marker/vektor/polygon/lingkaran yang
  // berlabel, dari overlay worksheet + pola (identik dengan yang digambar).
  const labelItems = useMemo(() => {
    const items: Array<{ key: string; label: string; kind: string }> = [];
    shownOverlay.markers.forEach((m, i) => { if (m.label) items.push({ key: `marker:${i}:${m.label}`, label: m.label, kind: 'Marker' }); });
    shownOverlay.lines.forEach((l, i) => { if (l.label) items.push({ key: `line:${i}:${l.label}`, label: l.label, kind: 'Vektor' }); });
    shownOverlay.polygons.forEach((p, i) => { if (p.label) items.push({ key: `poly:${i}:${p.label}`, label: p.label, kind: 'Area' }); });
    shownOverlay.circles.forEach((c, i) => { if (c.label) items.push({ key: `circle:${i}:${c.label}`, label: c.label, kind: 'Radius' }); });
    if (patternVisible && patternOverlay) {
      patternOverlay.markers.forEach((m, i) => { if (m.label) items.push({ key: `pmarker:${i}:${m.label}`, label: m.label, kind: 'Pola' }); });
      patternOverlay.lines.forEach((l, i) => { if (l.label) items.push({ key: `pline:${i}:${l.label}`, label: l.label, kind: 'Leg pola' }); });
    }
    return items;
  }, [shownOverlay, patternOverlay, patternVisible]);
  const labelHidden = (key: string) => hiddenLabels[key] === true;
  const mergedMarkers = useMemo(() => {
    const base = shownOverlay.markers.map((m, i) => ({
      ...m,
      // Marker tanpa showLabel eksplisit tetap tanpa label (perilaku SeaMap);
      // hanya marker berlabel yang dapat disembunyikan lewat ceklist.
      showLabel: m.showLabel === true ? !(hiddenLabels[`marker:${i}:${m.label}`] === true) : m.showLabel,
    }));
    if (!patternVisible) return base;
    return [
      ...base,
      ...patternOverlay!.markers.map((m, i) => ({
        position: m.position,
        label: m.label,
        showLabel: m.showLabel !== false && !(hiddenLabels[`pmarker:${i}:${m.label}`] === true),
        color: m.color,
        isStart: m.isStart,
        source: m.source,
      })),
    ];
  }, [shownOverlay, patternVisible, patternOverlay, hiddenLabels]);
  const mergedLines = useMemo(() => {
    const base = shownOverlay.lines.map((l, i) => ({
      ...l,
      label: (hiddenLabels[`line:${i}:${l.label ?? ''}`] === true) ? undefined : l.label,
    }));
    if (!patternVisible) return base;
    return [
      ...base,
      ...patternOverlay!.lines.map((l, i) => ({
        from: l.from,
        to: l.to,
        color: l.color,
        label: (hiddenLabels[`pline:${i}:${l.label ?? ''}`] === true) ? undefined : l.label,
        dashed: l.dashed,
        arrow: l.arrow,
        weight: l.weight,
        source: l.source,
        labelClassName: 'sar-pattern-label',
      })),
    ];
  }, [shownOverlay, patternVisible, patternOverlay, hiddenLabels]);
  // Polygon & lingkaran: label disembunyikan bila dicentang di ceklist.
  const mergedPolygons = useMemo(() => shownOverlay.polygons.map((p, i) => ({
    ...p,
    label: (hiddenLabels[`poly:${i}:${p.label ?? ''}`] === true) ? undefined : p.label,
  })), [shownOverlay, hiddenLabels]);
  const mergedCircles = useMemo(() => shownOverlay.circles.map((c, i) => ({
    ...c,
    label: (hiddenLabels[`circle:${i}:${c.label ?? ''}`] === true) ? undefined : c.label,
  })), [shownOverlay, hiddenLabels]);
  // Overlay untuk dialog cetak A3/A4 — TAMPILAN YANG SAMA dengan layar (hasil
  // cetak peta = tampilan fungsi Fullscreen, permintaan operator): marker/garis
  // termasuk pola (toggle ON) + poligon + lingkaran hasil filter layer.
  // HANYA bila media cetak sesuai ketentuan domain (aturan identik layar —
  // MAP-01..03); null → dialog menampilkan base map + catatan tanpa rekaan.
  const printOverlay = useMemo(() => {
    if (!printKind) return null;
    if (!iamsarOverlayMediaForDomain(domainPlan.effective).has(printKind)) return null;
    return {
      markers: mergedMarkers,
      lines: mergedLines,
      polygons: mergedPolygons,
      circles: mergedCircles,
      autoFitTo: overlay.center
        ? {
            points: overlay.markers.map((m) => m.position),
            radiusNm: overlay.searchArea
              ? Math.max(overlay.searchArea.lengthNm, overlay.searchArea.widthNm) / 2
              : undefined,
            key: `iamsar-print-${printKind}-${overlay.center.lat}-${overlay.center.lng}`,
          }
        : undefined,
    };
  }, [printKind, domainPlan.effective, mergedMarkers, mergedLines, mergedPolygons, mergedCircles, overlay]);
  // Layar penuh kontainer: seluruh Card media memenuhi viewport (fitur
  // disetarakan dengan kartu Peta Laut AusSAR). Ref menempel pada wrapper
  // Card (fs-target) — media aktif memenuhi tinggi wrapper saat fullscreen.
  const { ref: cardFsRef, isFullscreen: cardFs, toggle: toggleCardFs } = useFullscreen<HTMLDivElement>();
  if (!spec || available.length === 0) return null; // tab tanpa media per matriks (Zta, WDD, WS2, …)

  const leafletActive = active === 'laut' || active === 'darat' || active === 'onc';
  // LAYAR PENUH PETA MURNI (permintaan operator): untuk peta geografis
  // (laut/darat/ONC) layar penuh menampilkan HANYA peta + vektor/label/kotak
  // search area/search pattern + text box koordinat kiri-atas — kepala
  // kontainer, sub-tab, panel info & peringatan disembunyikan (MoBo/UPS tetap
  // memakai layar penuh kontainer lama karena bukan peta koordinat).
  const mapOnlyFullscreen = cardFs && leafletActive;
  const mediaHeight = cardFs ? '100%' : '420px';
  const defaultCenter = overlay.center ?? { lat: -2.5, lng: 118 };
  const mapZoom = overlay.center ? 9 : 5;

  return (
    <>
      <div ref={cardFsRef} className={`fs-target ${cardFs ? 'flex flex-col' : ''}`}>
        <Card
          data-sar-component="iamsar-worksheet-media"
          className={`overflow-hidden ${cardFs ? 'flex flex-1 min-h-0 flex-col' : ''}`}
        >
          {/* SATU KONTAINER — semua media plot worksheet dalam Card ini, pindah
              media lewat sub-tab kecil di kepala kontainer. */}
          <Tabs value={active} onValueChange={(v) => setActive(v as MediaKind)} className={`gap-0 ${cardFs ? 'flex flex-col flex-1 min-h-0' : ''}`}>
            <CardHeader className={`pb-2 ${cardFs ? 'shrink-0' : ''} ${mapOnlyFullscreen ? 'hidden' : ''}`}>
              <CardTitle className="flex flex-wrap items-center gap-2 text-[8px]">
                <MapIcon className="h-4 w-4 text-slate-500" /> Media Plot Worksheet
                <span className="rounded border border-slate-300 bg-slate-50 px-1.5 py-0.5 text-[8px] font-semibold text-slate-600">
                  {IAMSAR_PLOT_MEDIA_PROVENANCE} · spesifikasi plotting IAMSAR 2022
                </span>
                {/* Fitur disetarakan dengan kartu peta Leaflet: cetak A3/A4
                    full peta + layar penuh kontainer. */}
                {leafletActive && !mapOnlyFullscreen && (
                  <button
                    type="button"
                    onClick={() => setPrintKind(active as MediaPrintKind)}
                    title="Cetak peta aktif full-page (A3/A4 Landscape) — hasil cetak = tampilan layar penuh (peta + vektor + kotak koordinat)"
                    className="print:hidden inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-1 text-[8px] font-semibold text-emerald-700 hover:bg-emerald-50"
                  >
                    <Printer className="h-3 w-3" /> Cetak A3/A4
                  </button>
                )}
                <FullscreenToggleButton isFullscreen={cardFs} onToggle={toggleCardFs} label="Layar Penuh Kontainer" />
              </CardTitle>
              <TabsList className={`mt-2 h-8 w-fit flex-wrap justify-start rounded-lg bg-slate-100 p-0.5 ${mapOnlyFullscreen ? 'hidden' : ''}`}>
                {available.map((k) => (
                  <TabsTrigger
                    key={k}
                    value={k}
                    className="h-7 flex-none px-2.5 text-[8px] font-semibold"
                  >
                    {MEDIA_TAB_LABEL[k]}
                    {domainPlan.primary === k && (
                      <span className="ml-1 rounded bg-emerald-600 px-1 py-px text-[8px] font-bold text-white">UTAMA</span>
                    )}
                  </TabsTrigger>
                ))}
              </TabsList>
              {/* Layer on/off + legenda (prompt §4.1.6/§8.2) — hanya media peta. */}
              {leafletActive && (
                <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                  {(Object.keys(LAYER_GROUP_LABEL) as LayerGroup[]).map((g) => (
                    <button
                      key={g}
                      type="button"
                      onClick={() => setLayers((prev) => ({ ...prev, [g]: !prev[g] }))}
                      className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[8px] font-semibold ${
                        layers[g]
                          ? 'border-slate-300 bg-white text-slate-700'
                          : 'border-slate-200 bg-slate-100 text-slate-400 line-through'
                      }`}
                    >
                      {layers[g] ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3" />}
                      {LAYER_GROUP_LABEL[g]}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => setShowPatternOverlay((v) => !v)}
                    className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[8px] font-semibold ${
                      showPatternOverlay && patternOverlay
                        ? 'border-violet-300 bg-violet-50 text-violet-700'
                        : 'border-slate-200 bg-slate-100 text-slate-400'
                    }`}
                    title="Gambar leg pola dari worksheet Pola & Plotting pada peta"
                  >
                    <Route className="h-3 w-3" /> Pola {patternOverlay ? `(${patternOverlay.summary})` : '— belum ada'}
                  </button>
                  {/* CEKLIST LABEL VEKTOR (permintaan operator): pilih label
                      pada vektor mana saja yang mau disembunyikan — geometri
                      tetap digambar, hanya labelnya yang hilang. */}
                  <button
                    type="button"
                    onClick={() => setShowLabelPanel((v) => !v)}
                    className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[8px] font-semibold ${
                      showLabelPanel
                        ? 'border-slate-900 bg-slate-900 text-white'
                        : 'border-slate-300 bg-white text-slate-700'
                    }`}
                    title="Ceklist label per vektor — sembunyikan/tampilkan label pilihan"
                  >
                    <EyeOff className="h-3 w-3" /> Label{Object.values(hiddenLabels).some(Boolean) ? ` (${Object.values(hiddenLabels).filter(Boolean).length} tersembunyi)` : ''}
                  </button>
                  {showLabelPanel && (
                    <div className="mt-1 flex max-h-48 w-full flex-col gap-0.5 overflow-y-auto rounded border border-slate-200 bg-white p-2 shadow-sm">
                      <div className="flex items-center justify-between text-[8px] font-bold text-slate-500">
                        <span>CEKLIS LABEL — centang = label disembunyikan</span>
                        <span className="flex gap-1">
                          <button type="button" onClick={() => setHiddenLabels({})} className="rounded border border-slate-300 px-1 py-0.5 font-semibold text-slate-600 hover:bg-slate-50">Tampilkan semua</button>
                          <button type="button" onClick={() => setHiddenLabels(Object.fromEntries(labelItems.map((it) => [it.key, true])))} className="rounded border border-slate-300 px-1 py-0.5 font-semibold text-slate-600 hover:bg-slate-50">Sembunyikan semua</button>
                        </span>
                      </div>
                      {labelItems.length === 0 && <span className="py-1 text-[8px] text-slate-400">Belum ada vektor berlabel pada tampilan aktif.</span>}
                      {labelItems.map((it) => (
                        <label key={it.key} className="flex items-center gap-1.5 text-[8px] font-semibold text-slate-700">
                          <input type="checkbox" checked={labelHidden(it.key)} onChange={() => toggleLabelHidden(it.key)} className="h-3 w-3" />
                          <span className={`rounded px-1 ${labelHidden(it.key) ? 'bg-slate-200 text-slate-400 line-through' : 'bg-slate-50'}`}>{it.kind}</span>
                          <span className="truncate" title={it.label}>{it.label}</span>
                        </label>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </CardHeader>
            <CardContent className={`space-y-3 ${cardFs ? 'flex-1 min-h-0 flex flex-col' : ''}`}>
              {/* Aturan pemilihan peta berdasarkan LKP (prompt §2) — bukan SRU.
                  Semua panel informasi/peringatan/catatan disembunyikan saat
                  LAYAR PENUH PETA MURNI (peta + kotak koordinat saja). */}
              <div className={`flex items-start gap-2 rounded-lg border p-2.5 text-[8px] leading-relaxed ${
                domainPlan.domain
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                  : domainPlan.effective
                    ? 'border-sky-200 bg-sky-50 text-sky-900'
                    : 'border-amber-300 bg-amber-50 text-amber-900'
              } ${cardFs ? 'shrink-0' : ''} ${mapOnlyFullscreen ? 'hidden' : ''}`}>
                <MapIcon className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <div>
                  <b>
                    Pemilihan peta (domain LKP:{' '}
                    {domainPlan.domain
                      ? domainPlan.domain
                      : domainPlan.effective
                        ? `${domainPlan.effective} — deteksi perkiraan`
                        : 'belum diketahui'}
                    ):
                  </b>{' '}
                  {domainPlan.ruleText}
                  <span className="ml-1">
                    <IamsarTabLink
                      tab="ea"
                      label={domainPlan.effective ? 'Keputusan domain di worksheet EA' : 'Putuskan domain peta di worksheet EA'}
                      formId="iamsar-ea"
                      panel="panel-decisions"
                      storeKey="map.domain"
                    />
                  </span>
                  <div className="mt-0.5 text-[8px] opacity-80">{domainPlan.sourceNote}</div>
                </div>
              </div>
              {/* Media tidak sesuai ketentuan domain → dasar peta saja TANPA
                  overlay vektor (permintaan operator §2). */}
              {leafletActive && !activeShowsOverlay && !mapOnlyFullscreen && (
                <div className={`flex items-start gap-2 rounded-lg border border-slate-300 bg-slate-100 p-2.5 text-[8px] text-slate-700 ${cardFs ? 'shrink-0' : ''}`}>
                  <EyeOff className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <p>
                    <b>Overlay vektor tidak ditampilkan pada peta ini</b> — peta tidak sesuai
                    ketentuan letak LKP ({domainPlan.effective === 'laut' ? 'LAUT → peta laut yang sesuai' : 'DARAT → peta darat + ONC yang sesuai'}).
                    Base map tetap tersedia untuk konteks.
                  </p>
                </div>
              )}
              <div className={`flex items-start gap-2 rounded-lg border border-sky-200 bg-sky-50 p-3 text-[8px] text-sky-900 ${cardFs ? 'shrink-0' : ''} ${mapOnlyFullscreen ? 'hidden' : ''}`}>
                <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <p>
                  <b>{MEDIA_LABEL[active]}.</b> {spec.alasan}{' '}
                  {activeShowsOverlay && (
                    <span className="text-sky-700">
                      Overlay LKP/datum/search area/ADW berasal dari store form &amp; engine IAMSAR yang
                      sama dengan worksheet (bukan peta bersih); klik elemen untuk melihat sumber
                      worksheet/field (data lineage).
                    </span>
                  )}
                  {activeShowsOverlay && (overlay.polygons.some((p) => p.label?.startsWith('COORDINATION ZONE')) || overlay.polygons.some((p) => p.label?.startsWith('NO FLY / RESTRICTED'))) && (
                    <span className="mt-2 flex flex-wrap gap-2 text-[8px] font-semibold">
                      {overlay.polygons.some((p) => p.label?.startsWith('COORDINATION ZONE')) && <span className="rounded bg-amber-100 px-2 py-1 text-amber-900">■ Coordination Zone · amber · masuk hanya sesuai prosedur</span>}
                      {overlay.polygons.some((p) => p.label?.startsWith('NO FLY / RESTRICTED')) && <span className="rounded bg-red-100 px-2 py-1 text-red-900">■ No Fly Zone · merah · Restricted/Unsearched</span>}
                    </span>
                  )}
                </p>
              </div>
              {overlay.warnings.length > 0 && !mapOnlyFullscreen && (
                <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-[8px] text-amber-900">
                  <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <div className="space-y-1">
                    <b>Data media belum lengkap:</b>
                    {overlay.warnings.map((w, i) => {
                      const link = iamsarWarningLink(w);
                      return (
                        <div key={i}>
                          {w}
                          {link && (
                            <span className="ml-1">
                              <IamsarTabLink
                                tab={link.tab}
                                label={link.label}
                                formId={link.formId}
                                panel={link.panel}
                                storeKey={link.storeKey}
                              />
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
              {/* Catatan informasi/provenance — TERPISAH dari panel "belum
                  lengkap": acuan keputusan yang sudah sah (SR = DD/E, Fig
                  L-2/L-3 pasca konfirmasi, otomatisasi penyerapan sisa lebar,
                  garis rencana) BUKAN kekurangan data. */}
              {overlay.notes.length > 0 && !mapOnlyFullscreen && (
                <div className="flex items-start gap-2 rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-[8px] text-slate-700">
                  <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                  <div className="space-y-1">
                    <b>Catatan media (informasi &amp; otomatisasi — data lengkap):</b>
                    {overlay.notes.map((n, i) => (
                      <div key={i}>{n}</div>
                    ))}
                  </div>
                </div>
              )}

              {/* MoBo — vektor dari IamsarFormChainTab (MB = form = store = ekspor).
                  Mode embedded: TANPA Card sendiri → SATU KONTAINER dengan media. */}
              <TabsContent value="mobo" className={`mt-0 ${cardFs ? 'flex-1 min-h-0 overflow-y-auto' : ''}`}>
                {mbBoards.length ? (
                  <div className={mbBoards.length > 1 ? 'grid gap-3 lg:grid-cols-2' : 'grid'}>
                    {mbBoards.map((b) => (
                      <ManeuveringBoard
                        key={b.target}
                        title={b.title}
                        vectors={b.vectors}
                        unitLabel={b.unit}
                        printTargetId={b.target}
                        // Titik awal O TIDAK harus di tengah papan — dipilih
                        // verteks rantai terdekat pusat bbox agar seluruh
                        // rantai kompak & memenuhi lingkaran (persis prop
                        // yang dipakai papan AWA/ASW profil AusSAR).
                        autoFitOrigin
                        embedded
                      />
                    ))}
                  </div>
                ) : (
                  <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-[8px] text-amber-900">
                    <p className="font-bold">Papan manuver menunggu hasil perhitungan worksheet</p>
                    <p className="mt-0.5">
                      {mbEmptyHint ||
                        'Vektor digambar otomatis dari nilai form/engine yang sama (tanpa nilai rekaan).'}
                    </p>
                    <div className="mt-1.5">
                      <IamsarTabLink tab={worksheet} label="Buka worksheet sumber untuk melengkapi input" />
                    </div>
                  </div>
                )}
              </TabsContent>

              {/* Peta Laut digital — overlay kasus (LKP/datum/area/ADW) dari
                  store & engine yang SAMA dengan worksheet (bukan peta bersih).
                  LAYAR PENUH PETA MURNI: wrapper relative menempatkan kotak
                  koordinat kiri-atas + tombol keluar (permintaan operator). */}
              <TabsContent value="laut" className={`mt-0 ${cardFs ? 'flex-1 min-h-0' : ''} ${mapOnlyFullscreen ? 'relative' : ''}`}>
                {mapOnlyFullscreen && <SarMapCoordBox box={coordBoxData} />}
                {mapOnlyFullscreen && (
                  <button
                    type="button"
                    onClick={toggleCardFs}
                    title="Keluar layar penuh (Esc)"
                    className="absolute right-3 top-3 z-[1200] print:hidden inline-flex items-center gap-1.5 rounded border border-slate-300 bg-white px-2.5 py-1.5 text-[10px] font-semibold text-slate-700 shadow-md hover:bg-slate-100"
                  >
                    <Minimize2 className="h-3.5 w-3.5" /> Keluar Layar Penuh
                  </button>
                )}
                <SeaMapMount
                  center={defaultCenter}
                  zoom={mapZoom}
                  height={mediaHeight}
                  preferenceKey="iamsar-media-laut"
                  markers={mergedMarkers}
                  lines={mergedLines}
                  polygons={mergedPolygons}
                  circles={mergedCircles}
                  autoFitTo={
                    overlay.center
                      ? {
                          points: overlay.markers.map((m) => m.position),
                          radiusNm: overlay.searchArea
                            ? Math.max(overlay.searchArea.lengthNm, overlay.searchArea.widthNm) / 2
                            : undefined,
                          key: `iamsar-${worksheet}-${overlay.center.lat}-${overlay.center.lng}`,
                        }
                      : undefined
                  }
                />
              </TabsContent>

              <TabsContent value="darat" className={`mt-0 ${cardFs ? 'flex-1 min-h-0' : ''} ${mapOnlyFullscreen ? 'relative' : ''}`}>
                {mapOnlyFullscreen && <SarMapCoordBox box={coordBoxData} />}
                {mapOnlyFullscreen && (
                  <button
                    type="button"
                    onClick={toggleCardFs}
                    title="Keluar layar penuh (Esc)"
                    className="absolute right-3 top-3 z-[1200] print:hidden inline-flex items-center gap-1.5 rounded border border-slate-300 bg-white px-2.5 py-1.5 text-[10px] font-semibold text-slate-700 shadow-md hover:bg-slate-100"
                  >
                    <Minimize2 className="h-3.5 w-3.5" /> Keluar Layar Penuh
                  </button>
                )}
                {/* fill saat layar penuh kontainer — tanpa fill, height:100%
                    kolaps (parent auto) → peta hilang di layar penuh. */}
                <IamsarLandMap
                  center={defaultCenter}
                  zoom={mapZoom}
                  height={mediaHeight}
                  fill={cardFs}
                  markers={mergedMarkers}
                  lines={mergedLines}
                  polygons={mergedPolygons}
                  circles={mergedCircles}
                  autoFitTo={
                    overlay.center
                      ? {
                          points: overlay.markers.map((m) => m.position),
                          radiusNm: overlay.searchArea
                            ? Math.max(overlay.searchArea.lengthNm, overlay.searchArea.widthNm) / 2
                            : undefined,
                          key: `iamsar-land-${worksheet}-${overlay.center.lat}-${overlay.center.lng}`,
                        }
                      : undefined
                  }
                />
              </TabsContent>

              <TabsContent value="onc" className={`mt-0 ${cardFs ? 'flex-1 min-h-0' : ''} ${mapOnlyFullscreen ? 'relative' : ''}`}>
                {mapOnlyFullscreen && <SarMapCoordBox box={coordBoxData} />}
                {mapOnlyFullscreen && (
                  <button
                    type="button"
                    onClick={toggleCardFs}
                    title="Keluar layar penuh (Esc)"
                    className="absolute right-3 top-3 z-[1200] print:hidden inline-flex items-center gap-1.5 rounded border border-slate-300 bg-white px-2.5 py-1.5 text-[10px] font-semibold text-slate-700 shadow-md hover:bg-slate-100"
                  >
                    <Minimize2 className="h-3.5 w-3.5" /> Keluar Layar Penuh
                  </button>
                )}
                <IamsarOncMap
                  center={defaultCenter}
                  zoom={mapZoom}
                  height={mediaHeight}
                  fill={cardFs}
                  markers={mergedMarkers}
                  lines={mergedLines}
                  polygons={mergedPolygons}
                  circles={mergedCircles}
                  autoFitTo={
                    overlay.center
                      ? {
                          points: overlay.markers.map((m) => m.position),
                          radiusNm: overlay.searchArea
                            ? Math.max(overlay.searchArea.lengthNm, overlay.searchArea.widthNm) / 2
                            : undefined,
                          key: `iamsar-onc-${worksheet}-${overlay.center.lat}-${overlay.center.lng}`,
                        }
                      : undefined
                  }
                />
              </TabsContent>

              <TabsContent value="ups" className={`mt-0 ${cardFs ? 'flex-1 min-h-0 overflow-y-auto' : ''}`}>
                {/* UPS Digital hasil ADW (paritas AusSAR — AdwUpsSheet): vektor
                    dg/dd/da & pg/pw/pp dengan skala otomatis 3′–60′, label
                    d_g/d_d/d_a (posisi, arah, font sama dengan AusSAR). Dirender
                    di ATAS lembar scan; bila posisi insiden A.2 belum ada →
                    peringatan ber-link ke worksheet ADW (tanpa nilai rekaan). */}
                {worksheet === 'aero' &&
                  (overlay.aero.incidentPos ? (
                    <div className="mb-3 space-y-2">
                      <AdwUpsSheet
                        datum={overlay.aero.incidentPos}
                        dg={overlay.aero.aircraftGlideVector ?? undefined}
                        dd={overlay.aero.aircraftWindVector ?? undefined}
                        pg={overlay.aero.parachuteGlideVector ?? undefined}
                        pw={overlay.aero.parachuteWindVector ?? undefined}
                        pp={overlay.aero.parachuteResultVector ?? undefined}
                      />
                      <p className="text-[8px] text-slate-500">
                        Di bawah: lembar UPS scan template asli — alat bantu plotting manual.
                      </p>
                    </div>
                  ) : (
                    <div className="mb-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-[8px] text-amber-900">
                      <p className="font-bold">UPS Digital hasil ADW menunggu data</p>
                      <p className="mt-0.5">
                        Lembar digital (dg B.8/B.9, dd B.11, da B.12 — skala otomatis 3′–60′) digambar
                        setelah posisi insiden (A.2) dan hasil ADW tersedia. Lembar UPS scan di bawah
                        tetap dapat dipakai untuk plotting manual.
                      </p>
                      <div className="mt-1.5">
                        <IamsarTabLink tab="aero" label="Buka Worksheet ADW (K-6/K-7)" />
                      </div>
                    </div>
                  ))}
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
                  ddNm={effectiveResults.datum?.ddNm ?? undefined}
                  caseInfo={{
                    environment: domainPlan.domain ? `LKP ${domainPlan.domain}` : 'belum diputuskan (map.domain)',
                    originType: (effectiveStore.values['datum.A.1'] ?? effectiveStore.values['adw.A.1'] ?? '') || undefined,
                  }}
                  validationNote={domainPlan.warning ?? overlay.areaNote ?? undefined}
                  showDefaultLkp={Boolean(overlay.lkp)}
                />
              </TabsContent>
            </CardContent>
          </Tabs>
        </Card>
      </div>

      {/* Dialog cetak A3/A4 full peta — live map (tile sungguhan), chrome disembunyikan saat cetak.
          Overlay kasus (LKP/datum/area/ADW) ikut tercetak bila media cetak sesuai ketentuan domain
          (permintaan operator: hasil penghitungan harus tergambar di peta — juga saat dicetak). */}
      {printKind && (
        <MediaPrintDialog
          kind={printKind}
          title={`${MEDIA_TAB_LABEL[printKind]} · Media Plot Worksheet (spesifikasi IAMSAR 2022)`}
          onClose={() => setPrintKind(null)}
          center={overlay.center ?? defaultCenter}
          zoom={mapZoom}
          overlay={printOverlay}
          coordBox={coordBoxData}
        />
      )}
    </>
  );
}
