'use client';

/**
 * PANEL WORKSHEET ASLI (profil AusSAR) — MEKANISME IAMSAR (bukan alur perhitungan
 * IAMSAR — hanya mekanisme render + jenis font + cara memposisikan overlay):
 *
 *  - Halaman PDF ASLI (R2) dirender pdf.js ke canvas tajam 2–3× perangkat
 *    (loader & cache bitmap yang sama dengan worksheet IAMSAR).
 *  - Overlay = SVG satu sistem koordinat pt (viewBox = ukuran halaman): nilai
 *    digambar sebagai teks Helvetica-Bold RATA TENGAH pada pusat KOTAK ISIAN
 *    terkalibrasi (ausSarBoxes.ts — hasil kalibrasi geometri PDF asli), tanpa
 *    chip/border/background (aturan gaya IAMSAR B.1).
 *  - Ukuran font fit dulu per kotak (metrik Helvetica-Bold), lalu ukuran
 *    TERKECIL hasil fit dijadikan ukuran SERAGAM seluruh teks overlay di tab
 *    tersebut (persis semantik "ukuran terkecil per form" IAMSAR).
 *  - Nilai yang bersumber tabel/kurva appendix BISA DIKLIK → dialog Manual SAR
 *    AUS pada tabel/sel rujukan (Wu → I-5/I-6, Fw → I-7, Fs → I-8, Fv → I-10,
 *    POD → Figure I-12 titik pulse orange, arus angin → Figure I-1, dst.).
 *  - Field kosong tidak digambar teksnya (aturan B.8) — hover menampilkan
 *    keterangan "Belum Terisi".
 */

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ScrollText, MousePointerClick, Printer } from 'lucide-react';
import { printOriginalWorksheet } from '@/lib/sar/printOriginalWorksheet';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import {
  isRenderCancelledException,
  loadOriginalPdf,
  peekOriginalPdf,
  PdfPageError,
  renderOriginalPage,
} from '@/lib/pdf/originalPageLoader';
import { useSourceNav, useTableRef } from './TableRefContext';
import {
  AUS_SAR_ORIGINAL_WORKSHEETS,
  type AusSarWsDocId,
  type WorksheetOverlayValue,
} from '@/methods/aussar/originalWorksheets';
import {
  AUS_SAR_BOXES,
  AUS_SAR_PAGE_SIZE,
  type AusSarBox,
} from '@/methods/aussar/ausSarBoxes';
import {
  FILL_COLOR,
  FILL_COLOR_DERIVED,
  FILL_FONT_SIZE,
  FILL_FONT_MIN,
  FILL_FONT_STEP,
  FILL_FONT_ABS_MIN,
  FILL_BASELINE_OFFSET,
  FILL_FONT_STACK,
  FILL_PAD_LEFT,
  NOTE_COLOR,
  NOTE_FONT_MAX,
  NOTE_FONT_MIN,
  NOTE_FONT_STEP,
  NOTE_ARROW_W,
  NOTE_ARROW_HEAD_FRAC,
  NOTE_ARROW_HALF_FRAC,
  NOTE_ARROW_RISE_FRAC,
  NOTE_ARROW_STROKE,
  noteSegmentWidth,
  helveticaBoldTextWidth,
} from '@/methods/iamsar/forms/styleGuide';
import {
  isHeaderPerBoxSheet,
  isHeaderUniformSheet,
  overlayItemFontSize,
  overlayUniformSizes,
  type OverlayFontItem,
} from '@/methods/aussar/overlayFontSizing';

interface Props {
  docId: AusSarWsDocId;
  values: WorksheetOverlayValue[];
  /** Klik lingkaran "circle one" (mis. Fatigue Factor Yes/No WS 2/3/8) —
   *  toggle opsi lewat handler halaman (editable, sinkron nilai lembar). */
  onCircleToggle?: (circleId: string) => void;
}

interface LaidItem {
  key: string;
  cx: number;
  baselineSvgY: number;
  /** Tengah vertikal band baris (svgY) — bila kotak membawa `yt`, baseline
   *  dihitung dari sini (teks di TENGAH band, buhan menempel garis bawah). */
  centerSvgY?: number;
  /** Baseline entri kedua (secondary — ADW parachute) bila ada. */
  baseline2SvgY?: number;
  text: string;
  text2?: string;
  label2?: string;
  box: AusSarBox;
  fitSize: number;
  /** CATATAN PENJABARAN (B.7 pembulatan ADW): panah → + "pembulatan" +
   *  angka tebal pada ukuran note (NOTE_FONT_*) — bukan teks isian. */
  note?: boolean;
  noteSize?: number;
  /** Catatan entri kedua (parachute) pada kotak sama — angka pembulatan. */
  note2?: string;
  /** ws1 — 4 isian awal: font MAKSIMAL per kotak (tidak diseragamkan). */
  maxFit?: boolean;
  /** Gambar lingkaran di sekeliling kotak (fs) — tanpa teks. */
  circle?: boolean;
  request: WorksheetOverlayValue['request'];
  sourceNav?: WorksheetOverlayValue['sourceNav'];
  label: string;
  /** Nilai kosong — tidak digambar, hanya tooltip hover. */
  empty: boolean;
  /** true = turun di bawah FILL_FONT_NORMAL agar muat — TIDAK menyeret ukuran seragam. */
  subMin: boolean;
  /** Anggota GRUP HEADER AWA/ADW/ASW (kunci 'hdr-*') — seragam antar header,
   *  terpisah dari ukuran isian tabel (permintaan operator). */
  headerGroup?: boolean;
}

/** Lebar maksimum teks dalam kotak (aturan B.5 — margin kanan-kiri kecil). */
function fillMaxWidth(boxW: number): number {
  return Math.max(6, boxW - 5);
}

/** Segmen catatan pembulatan B.7 — permintaan operator format lengkap:
 *  "→ Pembulatan = 10 menit". Label reguler sebelum angka tebal + satuan
 *  " menit" reguler sesudahnya. */
const NOTE_ROUND_LABEL = ' Pembulatan = ';
const NOTE_ROUND_UNIT = ' menit';

/** Lebar catatan pembulatan utuh (panah + "Pembulatan = " + angka + " menit") pada ukuran size. */
function noteRoundWidth(digits: string, size: number): number {
  return NOTE_ARROW_W + noteSegmentWidth(NOTE_ROUND_LABEL, false, size) + helveticaBoldTextWidth(digits, size) + noteSegmentWidth(NOTE_ROUND_UNIT, false, size);
}

/** Muat catatan pembulatan pada lebar kotak — kecilkan NOTE_FONT_MAX → MIN. */
function fitNoteRound(digits: string, maxW: number): number {
  let size = NOTE_FONT_MAX;
  for (;;) {
    if (noteRoundWidth(digits, size) <= maxW) return size;
    if (size - NOTE_FONT_STEP < NOTE_FONT_MIN) return NOTE_FONT_MIN;
    size = Math.round((size - NOTE_FONT_STEP) * 100) / 100;
  }
}

/** Fit gaya IAMSAR: mulai FILL_FONT_SIZE, kecilkan bertahap sampai muat
 *  (floor FILL_FONT_ABS_MIN — tetap digambar meski sub-minimal). */
/** ws1 — 4 bagian isian awal (di atas SEA CURRENT): font MAKSIMAL per kotak,
 *  tidak ikut diseragamkan mengikuti ukuran terkecil worksheet. */
const WS1_MAX_FIT_BOXES = new Set(['target', 'lkp', 'a-time', 'hours']);

/** Cap ukuran font isian ws1 — diminta operator lebih besar (ruang masih lega). */
const WS1_FILL_FONT_MAX = 14;

function fitSizeFor(text: string, maxW: number, startSize = FILL_FONT_SIZE): number {
  let size = startSize;
  for (;;) {
    if (helveticaBoldTextWidth(text || '0', size) <= maxW) return size;
    if (size - FILL_FONT_STEP < FILL_FONT_ABS_MIN) return FILL_FONT_ABS_MIN;
    size = Math.round((size - FILL_FONT_STEP) * 100) / 100;
  }
}

export default function AusSarOriginalWorksheet({ docId, values, onCircleToggle }: Props) {
  const def = AUS_SAR_ORIGINAL_WORKSHEETS[docId];
  const openTableRef = useTableRef();
  const openSourceNav = useSourceNav();

  const pageSize = AUS_SAR_PAGE_SIZE[docId] ?? { w: 595, h: 842 };
  const containerRef = useRef<HTMLDivElement | null>(null);
  const printTargetRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [width, setWidth] = useState(0);
  const initialDoc = def ? peekOriginalPdf(def.docUrl) : null;
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(initialDoc);
  const [error, setError] = useState<string | null>(null);

  // Ukuran font seragam tab ini — dihitung dari fit terkecil seluruh item.
  // PASS 1 — fit tiap nilai pada kotaknya (font DIMAKSIMAL: mulai dari
  // FILL_FONT_SIZE dan hanya mengecil bila lebar teks melampaui kotak).
  // PASS 2 — entri kedua (ADW parachute): digambar lebih kecil DI BAWAH
  // entri utama pada kotak yang sama (lembar K-6 dipakai dua kali).
  const { items, uniformSize, headerUniformSize } = useMemo(() => {
    const laid: LaidItem[] = [];
    const secondaryOf = new Map<string, WorksheetOverlayValue>();
    const headerUniformSheet = isHeaderUniformSheet(docId);
    const headerPerBoxSheet = isHeaderPerBoxSheet(docId);
    if (def) {
      const sheetBoxes = AUS_SAR_BOXES[docId] ?? {};
      for (const v of values) {
        const b = sheetBoxes[v.box ?? v.id];
        if (!b) continue;
        if (v.secondary) {
          secondaryOf.set(v.box ?? v.id, v);
          continue;
        }
        const text = (v.display ?? '').trim();
        const noteItem = v.note === true;
        const empty = !v.circle && !noteItem && (!text || text === '—');
        const fitStart = docId === 'ws1' ? WS1_FILL_FONT_MAX : FILL_FONT_SIZE;
        const fit = empty
          ? fitStart
          : noteItem
            ? fitNoteRound(text, fillMaxWidth(b.x1 - b.x0))
            : fitSizeFor(text, fillMaxWidth(b.x1 - b.x0), fitStart);
        laid.push({
          key: v.id,
          cx: (b.x0 + b.x1) / 2,
          baselineSvgY: pageSize.h - b.y - FILL_BASELINE_OFFSET,
          centerSvgY: typeof b.yt === 'number' ? pageSize.h - (b.y + b.yt) / 2 : undefined,
          text,
          box: b,
          fitSize: fit,
          note: noteItem,
          noteSize: noteItem ? fit : undefined,
          request: v.request,
        sourceNav: v.sourceNav,
          label: v.label,
          empty,
          // freeText (NOTES lembar EST) & catatan B.7 tidak menyeret ukuran seragam tab.
          subMin: noteItem || (!empty && (fit < FILL_FONT_MIN || v.freeText === true)),
          circle: v.circle,
          // ws1: 4 isian awal (Search target, LKP, @ Time, Hours of drift)
          // dirender MAKSIMAL pada kotaknya masing-masing — tidak ikut ukuran seragam.
          // ws2/ws3/ws8: SEMUA field HEADER (hdr-*) juga fit per kotak — permintaan
          // operator: header tidak diseragamkan mengikuti isian tabel.
          maxFit: (docId === 'ws1' && WS1_MAX_FIT_BOXES.has(v.box ?? v.id))
            || (headerPerBoxSheet && (v.box ?? v.id).startsWith('hdr-')),
          // awa/adw/asw: header grup TERSEDIRI — fit maksimal per kotak dulu,
          // lalu diseragamkan pada fit terkecil ANTAR HEADER (tidak tersedot
          // ukuran terkecil isian tabel di bawah header — permintaan operator).
          headerGroup: headerUniformSheet && (v.box ?? v.id).startsWith('hdr-'),
        });
      }
    }
    // Semantik IAMSAR (kalibrasi B5-rev): ukuran seragam tab = TERKECIL hasil
    // fit seluruh item bernilai NORMAL (≥ FILL_FONT_MIN). Item yang hanya
    // muat di bawah ukuran normal dirender pada ukuran fit-nya sendiri dan
    // TIDAK menyeret seluruh worksheet menjadi kecil.
    // PENGECUALIAN ws1 (permintaan operator): SEMUA isian (kecuali 4 bagian
    // isian awal — target/LKP/time/hours yang MAKSIMAL per kotak) diikutkan
    // memilih ukuran — satu ukuran dipilih dari hasil fit terkecil seluruh
    // isian lainnya dan diseragamkan.
    // PENGECUALIAN awa/adw/asw: grup header diseragamkan terpisah (lihat
    // overlayFontSizing.ts) — isian tabel tidak ikut dikecilkan oleh header.
    const capSize = docId === 'ws1' ? WS1_FILL_FONT_MAX : FILL_FONT_SIZE;
    const fontItems: OverlayFontItem[] = laid.map((it) => ({
      empty: it.empty,
      fitSize: it.fitSize,
      subMin: it.subMin,
      maxFit: it.maxFit === true,
      headerGroup: it.headerGroup === true,
    }));
    const { uniformSize: uniform, headerUniformSize: headerUniform } = overlayUniformSizes(
      fontItems,
      { capSize, headerUniform: headerUniformSheet, includeSubMin: docId === 'ws1' },
    );
    for (const [boxKey, sec] of secondaryOf) {
      const secBox = AUS_SAR_BOXES[docId]?.[boxKey];
      const prim = secBox
        ? laid.find((it) => it.box.x0 === secBox.x0 && it.box.y === secBox.y)
        : undefined;
      if (!prim) continue;
      const text2 = (sec.display ?? '').trim();
      if (!text2 || text2 === '—') continue;
      if (sec.note === true) {
        // Catatan entri kedua (parachute) — digambar gaya note di bawah catatan utama.
        prim.note2 = text2;
      } else {
        prim.text2 = text2;
        prim.label2 = sec.label;
      }
    }
    return { items: laid, uniformSize: uniform, headerUniformSize: headerUniform };
  }, [def, docId, values, pageSize.h]);

  // ukur lebar kontainer → skala fit (debounce 150 ms seperti IAMSAR)
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    let measured = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const apply = (w: number) => {
      if (w <= 0) return;
      if (measured) {
        if (timer) clearTimeout(timer);
        timer = setTimeout(() => setWidth(w), 150);
        return;
      }
      measured = true;
      setWidth(w);
    };
    apply(el.getBoundingClientRect().width);
    const ro = new ResizeObserver((entries) => apply(entries[0]?.contentRect.width ?? 0));
    ro.observe(el);
    return () => {
      ro.disconnect();
      if (timer) clearTimeout(timer);
    };
  }, []);

  // muat dokumen pdf.js (cache dibagi semua tab — peekOriginalPdf sinkron)
  useEffect(() => {
    if (!def) return;
    if (doc && doc === peekOriginalPdf(def.docUrl)) return;
    let cancelled = false;
    setError(null);
    loadOriginalPdf(def.docUrl)
      .then((d) => {
        if (!cancelled) setDoc(d);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        const pe = err instanceof PdfPageError ? err : new PdfPageError('parse', err instanceof Error ? err.message : String(err));
        setError(`${pe.phase}: ${pe.message}`);
      });
    return () => {
      cancelled = true;
    };
  }, [def, doc]);

  const scale = width > 0 ? width / pageSize.w : 0;

  // render halaman ke canvas (bitmap cache per docUrl+page+scale)
  useEffect(() => {
    if (!doc || scale <= 0 || !canvasRef.current) return;
    let cancelled = false;
    (async () => {
      try {
        await renderOriginalPage(doc, def?.pdfPage ?? 1, canvasRef.current!, scale, def?.docUrl);
      } catch (err) {
        if (cancelled || isRenderCancelledException(err)) return;
        setError(err instanceof Error ? err.message : String(err));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [doc, scale, def]);

  const openRef = useCallback(
    (req: NonNullable<WorksheetOverlayValue['request']>) => {
      openTableRef(req as Parameters<typeof openTableRef>[0]);
    },
    [openTableRef],
  );

  if (!def) return null;
  const clickable = values.filter((v) => v.request || v.sourceNav).length;
  const pxW = pageSize.w * scale;
  const pxH = pageSize.h * scale;

  return (
    <section aria-label={`Worksheet asli — ${def.title}`} className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
          <div className="flex flex-wrap items-center gap-1.5">
            <ScrollText className="h-4 w-4 text-slate-600" />
            <h3 className="text-[11px] font-extrabold uppercase tracking-wide text-slate-700">
              Worksheet asli — {def.title}
            </h3>
          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[9px] font-bold text-slate-500">
            {def.source} · overlay nilai aplikasi (mekanisme IAMSAR — teks rata tengah kotak isian)
          </span>
          <span className="inline-flex items-center gap-1 rounded bg-orange-50 px-1.5 py-0.5 text-[9px] font-bold text-orange-700 border border-orange-200">
            <MousePointerClick className="h-3 w-3" />
            {clickable} nilai bisa diklik → tabel/kurva appendix
          </span>
          <span className="rounded bg-sky-50 px-1.5 py-0.5 text-[9px] font-bold text-sky-700 border border-sky-200">
            {docId === 'ws2' || docId === 'ws3' || docId === 'ws8'
              ? `font isian tabel: ${uniformSize.toFixed(2)} pt (seragam) · header fit per kotak`
              : docId === 'awa' || docId === 'adw' || docId === 'asw'
                ? `font isian: ${uniformSize.toFixed(2)} pt · header: ${headerUniformSize.toFixed(2)} pt (seragam antar header, terpisah dari isian)`
                : `font overlay tab ini: ${uniformSize.toFixed(2)} pt (seragam, acuan fit terkecil)`}
          </span>
          </div>
          <button
            type="button"
            onClick={() => printOriginalWorksheet(printTargetRef.current, `Worksheet Asli — ${def.title}`)}
            className="inline-flex shrink-0 items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-bold text-slate-700 shadow-sm hover:border-sky-500 hover:text-sky-700"
            title={`Cetak hanya lembar asli + overlay nilainya — fit satu halaman A4 (${def.title})`}
          >
            <Printer className="h-3.5 w-3.5" />
            Cetak lembar ini
          </button>
        </div>

      {error ? (
        <div className="rounded-lg border border-red-300 bg-red-50 px-4 py-6 text-center">
          <div className="text-sm font-bold text-slate-900">Worksheet asli gagal dimuat — {def.title}</div>
          <p className="mt-1 text-xs text-slate-700">Penyebab: {error}. Muat ulang halaman setelah koneksi stabil.</p>
        </div>
      ) : (
        <div ref={containerRef} className="aussar-original-holder w-full overflow-x-auto rounded-lg">
          <div
            ref={printTargetRef}
            className="sar-ws-print-target relative bg-white"
            style={{ width: pxW || undefined, height: pxH || undefined, minWidth: pxW || undefined }}
          >
            <canvas
              ref={canvasRef}
              className="absolute left-0 top-0 h-full w-full rounded border border-slate-300 bg-white"
            />
            {/* Overlay SVG — viewBox pt halaman; teks rata tengah kotak isian */}
            {scale > 0 && (
              <svg
                className="absolute left-0 top-0"
                width={pxW}
                height={pxH}
                viewBox={`0 0 ${pageSize.w} ${pageSize.h}`}
                aria-hidden="false"
              >
                {items.map((it) => {
                  if (it.empty && !it.text2 && !it.note2) {
                    // Area hover field belum terisi — keterangan (aturan B.8 IAMSAR)
                    return (
                      <rect
                        key={`empty-${it.key}`}
                        x={it.box.x0}
                        y={it.baselineSvgY - 9}
                        width={Math.max(14, it.box.x1 - it.box.x0)}
                        height={13}
                        fill="transparent"
                        className="cursor-help"
                      >
                        <title>{`⚠️ Belum Terisi — ${it.label}. Isi parameter pada worksheet interaktif di bawah agar nilai muncul.`}</title>
                      </rect>
                    );
                  }
                  // CATATAN PENJABARAN (B.7 pembulatan ADW) — permintaan operator:
                  // BUKAN angka polos — panah → (vektor, WinAnsi tak punya U+2192)
                  // + teks "pembulatan" reguler + angka hasil TEBAL, gaya baris 7
                  // worksheet ADW interaktif (AeronauticalDriftWorksheet). Ukuran
                  // note (NOTE_FONT_*) — tidak ikut ukuran seragam tab.
                  if (it.note) {
                    // SAMAKAN ukuran font catatan pembulatan B.7 dengan angka
                    // isian di sebelahnya (uniformSize) — permintaan operator.
                    // Tetap di-cap oleh hasil fit lebar kotak (diberi toleransi
                    // 35% karena kotak catatan berada di ruang kosong lembar).
                    const size = Math.min(
                      Math.max(uniformSize, it.noteSize ?? NOTE_FONT_MIN),
                      fitNoteRound(it.text, fillMaxWidth((it.box.x1 - it.box.x0) * 1.35)),
                    );
                    const size2 = Math.max(NOTE_FONT_MIN, size * 0.85);
                    const noteBase = it.baselineSvgY;
                    const drawOne = (digits: string, base: number, sz: number, keypfx: string): ReactNode[] => {
                      const arrowMidY = base - sz * NOTE_ARROW_RISE_FRAC;
                      const head = sz * NOTE_ARROW_HEAD_FRAC;
                      const half = sz * NOTE_ARROW_HALF_FRAC;
                      let cx = it.box.x0 + 2;
                      const nodes: ReactNode[] = [];
                      const tipX = cx + NOTE_ARROW_W;
                      const shaftEnd = tipX - head;
                      nodes.push(
                        <g key={`${keypfx}-arrow`} stroke={NOTE_COLOR} strokeWidth={NOTE_ARROW_STROKE}>
                          <line x1={cx + 0.4} y1={arrowMidY} x2={shaftEnd} y2={arrowMidY} />
                          <line x1={shaftEnd} y1={arrowMidY + half} x2={tipX} y2={arrowMidY} />
                          <line x1={shaftEnd} y1={arrowMidY - half} x2={tipX} y2={arrowMidY} />
                        </g>,
                      );
                      cx += NOTE_ARROW_W;
                      nodes.push(
                        <text
                          key={`${keypfx}-label`}
                          x={cx}
                          y={base}
                          textAnchor="start"
                          fontSize={sz}
                          fontWeight={400}
                          fontFamily={FILL_FONT_STACK}
                          fill={NOTE_COLOR}
                        >
                          {NOTE_ROUND_LABEL}
                        </text>,
                      );
                      cx += noteSegmentWidth(NOTE_ROUND_LABEL, false, sz);
                      nodes.push(
                        <text
                          key={`${keypfx}-digits`}
                          x={cx}
                          y={base}
                          textAnchor="start"
                          fontSize={sz}
                          fontWeight={700}
                          fontFamily={FILL_FONT_STACK}
                          fill={NOTE_COLOR}
                        >
                          {digits}
                        </text>,
                      );
                      cx += helveticaBoldTextWidth(digits, sz);
                      nodes.push(
                        <text
                          key={`${keypfx}-unit`}
                          x={cx}
                          y={base}
                          textAnchor="start"
                          fontSize={sz}
                          fontWeight={400}
                          fontFamily={FILL_FONT_STACK}
                          fill={NOTE_COLOR}
                        >
                          {NOTE_ROUND_UNIT}
                        </text>,
                      );
                      return nodes;
                    };
                    return (
                      <g key={it.key} className="cursor-help">
                        <title>{`${it.label} — pembulatan setengah-ke-atas ke menit utuh (dipakai penjumlahan B.13)`}</title>
                        {it.text && drawOne(it.text, noteBase - (it.note2 ? 3.5 : 0), size, 'n1')}
                        {it.note2 && drawOne(it.note2, noteBase + 5.5, size2, 'n2')}
                      </g>
                    );
                  }
                  const clickable = Boolean(it.request || it.sourceNav || (it.circle && onCircleToggle));
                  // ws1: 4 isian awal pakai fit maksimal kotaknya; isian lain
                  // memakai ukuran seragam (tanpa pengecualian sub-min).
                  const primarySize = overlayItemFontSize(
                    { fitSize: it.fitSize, subMin: it.subMin, maxFit: it.maxFit === true, headerGroup: it.headerGroup === true },
                    { uniformSize, headerUniformSize },
                    { isWs1: docId === 'ws1' },
                  );
                  const secondarySize = Math.max(FILL_FONT_ABS_MIN, primarySize * 0.62);
                  // Band tengah (kotak ber-`yt`): baseline = tengah band + 0.35×size
                  // (optikal) — teks persis di tengah vertikal baris tabel.
                  const baselineY = it.centerSvgY !== undefined
                    ? it.centerSvgY + primarySize * 0.35
                    : it.baselineSvgY - (it.text2 ? primarySize * 0.35 : 0);
                  // Kotak align 'start' (hdr-object WS 2/WS 8 — blank sangat
                  // lebar): teks RATA KIRI kotak (padding B.6) agar tetap dekat
                  // labelnya, bukan melayang di tengah blank.
                  const startAligned = it.box.align === 'start';
                  const textX = startAligned ? it.box.x0 + FILL_PAD_LEFT : it.cx;
                  const textAnchor: 'start' | 'middle' = startAligned ? 'start' : 'middle';
                  return (
                    <g
                      key={it.key}
                      className={clickable ? 'cursor-pointer' : 'cursor-help'}
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        if (it.request) openRef(it.request);
                        else if (it.sourceNav) openSourceNav(it.sourceNav);
                        else if (it.circle && onCircleToggle) onCircleToggle(it.key);
                      }}
                    >
                      <title>{`${it.label}${it.text2 ? ` — entri 2: ${it.label2}` : ''}${it.request ? ' — klik untuk buka tabel/kurva di Manual SAR AUS' : it.sourceNav ? ` — klik untuk lihat vektor di ${it.sourceNav.label}` : ''}`}</title>
                      {it.circle ? (
                        // Lingkari opsi tercetak (fs / huruf hemisfer N-S, W-E) —
                        // LINGKARAN SEMPURNA (bukan elips pipih): radius = setengah
                        // diagonal bbox huruf + padding sehingga lintasan lingkaran
                        // TIDAK memotong glyph di sudut atas/bawah (keluhan operator
                        // "huruf ketutupan" — elips rx≠ry menjepit di ujung vertikal).
                        (() => {
                          const halfW = (it.box.x1 - it.box.x0) / 2;
                          const halfH = it.box.yt != null
                            ? (it.box.yt - it.box.y) / 2
                            : primarySize * 0.7;
                          const r = Math.hypot(halfW, halfH) + 1.2;
                          return (
                            <circle
                              cx={it.cx}
                              cy={it.centerSvgY ?? baselineY - primarySize / 2}
                              r={r}
                              fill="none"
                              stroke={FILL_COLOR}
                              strokeWidth={1.4}
                            />
                          );
                        })()
                      ) : (
                        <text
                          x={textX}
                          y={baselineY}
                          textAnchor={textAnchor}
                          fontSize={primarySize}
                          fontWeight={700}
                          fontFamily={FILL_FONT_STACK}
                          fill={it.request ? FILL_COLOR_DERIVED : FILL_COLOR}
                          style={clickable ? { pointerEvents: 'none' } : undefined}
                        >
                          {it.text}
                        </text>
                      )}
                      {/* Entri kedua (ADW: parachute) — lebih kecil, di bawah garis */}
                      {it.text2 && (
                        <text
                          x={it.cx}
                          y={baselineY + secondarySize * 1.15}
                          textAnchor="middle"
                          fontSize={secondarySize}
                          fontWeight={700}
                          fontFamily={FILL_FONT_STACK}
                          fill={NOTE_COLOR}
                        >
                          {it.text2}
                        </text>
                      )}
                      {/* Area klik selebar kotak — menutupi teks */}
                      <rect
                        x={it.box.x0}
                        y={baselineY - primarySize - 2}
                        width={Math.max(14, it.box.x1 - it.box.x0)}
                        height={primarySize + (it.text2 ? secondarySize * 1.9 : 6)}
                        fill="transparent"
                        className={clickable ? '' : 'pointer-events-none'}
                      />
                    </g>
                  );
                })}
              </svg>
            )}
          </div>
        </div>
      )}
      <p className="text-[10px] leading-relaxed text-slate-500 print:hidden">
        Lembar kerja asli (IMO/ICAO — Appendix K IAMSAR Vol II 2022; lembar EST Basarnas)
        dirender dari PDF sumber dengan overlay nilai hasil hitung aplikasi pada pusat kotak
        isian terkalibrasi — gaya IAMSAR: teks Helvetica-Bold rata tengah, tanpa border. Ukuran
        font overlay tiap tab <span className="font-bold">diseragamkan di dalam tab</span> dari
        ukuran fit terkecil seluruh nilai (kecuali header Worksheet 2/3/8 — tiap
        isian header fit maksimal pada kotaknya sendiri; header AWA/ADW/ASW —
        fit maksimal per kotak lalu diseragamkan pada fit terkecil ANTAR HEADER,
        terpisah dari ukuran isian tabel). Nilai{' '}
        <span className="font-bold text-indigo-700">biru</span> = bersumber tabel/kurva appendix —
        klik untuk membuka panel verifikasi di Manual SAR AUS (POD membuka Figure I-12 dengan
        titik pulse oranye); <span className="font-bold text-slate-700">biru tua</span> = input /
        hasil hitungan lain.
      </p>
    </section>
  );
}
