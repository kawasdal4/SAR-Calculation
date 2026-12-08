'use client';

/**
 * SHEET FORM ASLI — latar halaman PDF asli (pdf.js, tajam 2–3× perangkat)
 * + overlay nilai dalam SATU sistem koordinat pt (viewBox SVG = pt halaman).
 *
 * ATURAN KERAS (style guide R2-2):
 *  - Label/judul/nomor baris/instruksi datang DARI HALAMAN ASLI (canvas) —
 *    komponen ini hanya menempatkan NILAI + lingkaran "circle one".
 *  - Overlay = SVG (viewBox pt): teks isian Helvetica-Bold rata TENGAH pada
 *    pusat kotak, baseline 2.5 pt di atas garis, tanpa garis bawah/border —
 *    geometri dari computeOverlayItems (sama dengan ekspor, aturan B.10).
 *  - Field input dirender <input> transparan rata tengah (dapat disunting);
 *    saat fokus menampilkan teks mentah tanpa huruf belahan.
 *  - Gagal memuat → panel error (nama form, halaman, penyebab) — TIDAK ada
 *    tampilan pengganti (aturan 3). Dokumen runtime dari R2 (aturan 4).
 */

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AlertTriangle } from 'lucide-react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import {
  isRenderCancelledException,
  loadOriginalPdf,
  peekOriginalPdf,
  PdfPageError,
  renderOriginalPage,
} from '@/lib/pdf/originalPageLoader';
import type { IamsarFormDef } from '@/methods/iamsar/forms/types';
import {
  FILL_COLOR,
  FILL_COLOR_DERIVED,
  FILL_FONT_STACK,
  CIRCLE_STROKE,
  NOTE_COLOR,
  NOTE_ARROW_HEAD_FRAC,
  NOTE_ARROW_HALF_FRAC,
  NOTE_ARROW_RISE_FRAC,
  NOTE_ARROW_STROKE,
  NOTE_ARROW_W,
  fillInputBoxCss,
  fillInputBoxPt,
  fitScale,
  noteSegmentWidth,
} from '@/methods/iamsar/forms/styleGuide';
import {
  coordinateAxis,
  isCoordinateField,
  formatDmsDisplay,
  type OverlayItem,
} from '@/methods/iamsar/forms/overlay';
import { parseDegText } from '@/lib/sar/iamsarWs1State';
import CoordinateFieldPopup from '../CoordinateFieldPopup';
import { CURATED_FORMULA } from '@/methods/iamsar/forms/provenanceTips';

export interface IamsarFormSheetProps {
  /** Judul ASLI form (verbatim dari halaman) — untuk identitas & error. */
  title: string;
  docUrl: string | null;
  form: IamsarFormDef;
  /** Item overlay dari computeOverlayItems (koordinat pt — layar = ekspor). */
  items: readonly OverlayItem[];
  /** 'fit' = lebar kontainer; angka = px per pt (100% = 1). */
  zoom: 'fit' | number;
  /** Laporkan skala aktif (px/pt) untuk indikator zoom. */
  onScaleChange?: (scale: number) => void;
  /** Commit input pengguna (fieldId → store, tulis mentah apa adanya). */
  onFieldInput: (fieldId: string, value: string) => void;
  /** Teks pengeditan mentah saat fokus (hemisfer dibuang — C.1). */
  getEditText: (fieldId: string) => string;
  /** Provenance isian AI: storeKey -> ISO timestamp (untuk badge 'Dari Soal'). */
  aiFilled?: Record<string, string>;
}

type SheetError = { title: string; pages: string; phase: string; cause: string };

export default function IamsarOriginalFormSheet({
  title,
  docUrl,
  form,
  items,
  zoom,
  onScaleChange,
  onFieldInput,
  getEditText,
  aiFilled,
}: IamsarFormSheetProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [width, setWidth] = useState<number>(0);
  // DOKUMEN SINKRON DARI CACHE (permintaan operator — template langsung
  // muncul tanpa loading): bila dokumen untuk URL ini sudah pernah dimuat
  // (cache modul), state awal TIDAK null — canvas langsung digambar bitmap
  // cache pada render pertama, tanpa frame kosong.
  const initialDoc = docUrl ? peekOriginalPdf(docUrl) : null;
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(initialDoc);
  const loadedUrlRef = useRef<string | null>(initialDoc ? docUrl : null);
  const [error, setError] = useState<SheetError | null>(null);
  const [focusedId, setFocusedId] = useState<string | null>(null);
  // Popup input koordinat (permintaan operator): klik field koordinat pada
  // form asli → popup kotak Derajat/Menit/Detik + N-S/E-W (bukan ketik bebas).
  const [coordPopupFieldId, setCoordPopupFieldId] = useState<string | null>(null);
  const coordPopupField = useMemo(
    () => form.fields.find((f) => f.id === coordPopupFieldId) ?? null,
    [form, coordPopupFieldId],
  );
  const canvasRefs = useRef(new Map<number, HTMLCanvasElement>());
  const { pageSize: pageSizeDef, printedPageLabels } = form;
  const pagesLabel = form.pages.map((p) => printedPageLabels[p] ?? String(p)).join('/');

  // ukuran kontainer → skala fit: pengukuran PERTAMA langsung (tanpa delay —
  // render mulai pada frame yang sama), pengukuran lanjutan (resize) debounced
  // 150 ms agar render ulang halus
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    let measured = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const apply = (w: number) => {
      if (w <= 0) return;
      if (!measured) {
        measured = true;
        setWidth(w); // pengukuran pertama — tanpa debounce (template langsung)
        return;
      }
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => setWidth(w), 150);
    };
    // ukur sinkron di layout pertama (ResizeObserver butuh satu frame)
    apply(el.getBoundingClientRect().width);
    const ro = new ResizeObserver((entries) => {
      apply(entries[0]?.contentRect.width ?? 0);
    });
    ro.observe(el);
    return () => {
      ro.disconnect();
      if (timer) clearTimeout(timer);
    };
  }, []);

  // muat dokumen — CACHE DIBAGI SEMUA TAB: bila dokumen untuk URL ini sudah
  // termuat (state awal sinkron dari cache modul), effect TIDAK men-reset doc
  // ke null (tanpa frame kosong/loading) dan TIDAK memuat ulang apa pun.
  // Dokumen TIDAK dihancurkan saat unmount — dipakai ulang tab berikutnya.
  useEffect(() => {
    if (!docUrl) return;
    if (doc && loadedUrlRef.current === docUrl) return;
    let cancelled = false;
    setError(null);
    loadOriginalPdf(docUrl)
      .then((d) => {
        if (!cancelled) {
          loadedUrlRef.current = docUrl;
          setDoc(d);
        }
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        const pe =
          err instanceof PdfPageError
            ? err
            : new PdfPageError('parse', err instanceof Error ? err.message : String(err));
        setError({ title, pages: pagesLabel, phase: pe.phase, cause: pe.message });
      });
    return () => {
      cancelled = true;
    };
  }, [docUrl, doc, title, pagesLabel]);

  const scale = useMemo(() => {
    if (zoom !== 'fit') return zoom;
    return fitScale(width, pageSizeDef.w);
  }, [zoom, width, pageSizeDef.w]);

  useEffect(() => {
    if (scale > 0) onScaleChange?.(scale);
  }, [scale, onScaleChange]);

  // render semua halaman ketika doc/scale berubah (canvas × dpr 2–3 — tajam;
  // cacheKey = docUrl → mount ulang/pindah tab menggambar bitmap cache).
  // Sinkronisasi canvas dijaga loader: render pdf.js lama pada canvas yang
  // sama dibatalkan saat render baru dimulai — pembatalan BUKAN kegagalan
  // (RenderingCancelledException diabaikan, bukan panel error).
  useEffect(() => {
    if (!doc || scale <= 0) return;
    let cancelled = false;
    (async () => {
      for (const p of form.pages) {
        if (cancelled) return; // loop usang — jangan sentuh halaman berikut
        const canvas = canvasRefs.current.get(p);
        if (!canvas) continue;
        try {
          await renderOriginalPage(doc, p, canvas, scale, docUrl ?? undefined);
        } catch (err) {
          if (cancelled || isRenderCancelledException(err)) return;
          const pe =
            err instanceof PdfPageError
              ? err
              : new PdfPageError('page', err instanceof Error ? err.message : String(err));
          setError({ title, pages: pagesLabel, phase: pe.phase, cause: pe.message });
          return;
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [doc, scale, form.pages, title, pagesLabel, docUrl]);

  const setCanvas = useCallback(
    (page: number) => (el: HTMLCanvasElement | null) => {
      if (el) canvasRefs.current.set(page, el);
      else canvasRefs.current.delete(page);
    },
    [],
  );

  // ATURAN 3 — error panel tanpa fallback
  if (!docUrl) {
    return (
      <div className="flex flex-col items-center justify-center gap-2 rounded-lg border border-red-300 bg-red-50 px-6 py-10 text-center">
        <AlertTriangle className="h-7 w-7 text-red-600" />
        <div className="text-sm font-bold text-slate-900">
          Form asli tidak dapat dimuat — {title}
        </div>
        <p className="max-w-lg text-xs leading-relaxed text-slate-700">
          Form: {title} · Halaman: {pagesLabel} · Penyebab: dokumen sumber belum
          dikonfigurasi (env sumber kosong di lingkungan ini). Tidak ada tampilan
          pengganti sesuai kebijakan worksheet asli — perbaiki konfigurasi lalu muat
          ulang.
        </p>
      </div>
    );
  }
  if (error) {
    return (
      <div className="flex flex-col items-center justify-center gap-2 rounded-lg border border-red-300 bg-red-50 px-6 py-10 text-center">
        <AlertTriangle className="h-7 w-7 text-red-600" />
        <div className="text-sm font-bold text-slate-900">
          Form asli gagal dimuat — {error.title}
        </div>
        <p className="max-w-lg text-xs leading-relaxed text-slate-700">
          Form: {error.title} · Halaman: {error.pages} · Fase: {error.phase} · Penyebab:{' '}
          {error.cause}. Tidak ada tampilan pengganti sesuai kebijakan worksheet
          asli — muat ulang setelah masalah jaringan/konfigurasi atasi.
        </p>
      </div>
    );
  }

  const pxW = pageSizeDef.w * scale;
  const pxH = pageSizeDef.h * scale;

  return (
    <div ref={containerRef} className="w-full space-y-6">
      {form.pages.map((p) => {
        const label = printedPageLabels[p] ?? String(p);
        const pageItems = items.filter((it) => it.page === p);
        const fieldById = new Map(form.fields.map((f) => [f.id, f] as const));
        return (
          <div key={p} id={`hlm-${label}`} className="scroll-mt-32">
            <div className="mb-1.5 flex items-center justify-between px-0.5 print:hidden">
              <span className="rounded-md bg-slate-900 px-2 py-0.5 text-[10px] font-bold text-white">
                Halaman asli {label} · PDF hlm {p}
              </span>
              <span className="text-[10px] text-slate-400">
                {pageItems.filter((it) => it.kind === 'text').length} isian ·{' '}
                {pageItems.filter((it) => it.kind === 'circle').length} lingkaran
                {pageItems.some((it) => it.kind === 'note') &&
                  ` · ${pageItems.filter((it) => it.kind === 'note').length} catatan`}
              </span>
            </div>
            {/* pembungkus scroll horizontal untuk zoom besar — halaman tidak terpotong */}
            <div className="overflow-x-auto overflow-y-hidden rounded-lg">
              <div
                className="relative bg-white"
                style={{
                  width: pxW || undefined,
                  height: pxH || undefined,
                  minWidth: pxW || undefined,
                }}
              >
                <canvas
                  ref={setCanvas(p)}
                  className="absolute left-0 top-0 h-full w-full rounded border border-slate-300 bg-white"
                />
                {/* Overlay SVG — viewBox pt halaman; satu transformasi skala */}
                {scale > 0 && (
                  <svg
                    className="pointer-events-none absolute left-0 top-0"
                    width={pxW}
                    height={pxH}
                    viewBox={`0 0 ${pageSizeDef.w} ${pageSizeDef.h}`}
                    aria-hidden="true"
                  >
                    {/* Item terhitung yang sudah bernilai */}
                    {pageItems.map((it) => {
                      if (it.kind === 'text' && it.role === 'derived') {
                        // Kotak sedang disunting (input fokus) → sembunyikan
                        // teks derivasi agar tidak menumpuk teks ketikan.
                        if (focusedId === it.fieldId) return null;
                        const field = fieldById.get(it.fieldId);
                        const curated = CURATED_FORMULA[`${form.id}::${it.fieldId}`];
                        const derivedTooltip = curated
                          ? `Hasil perhitungan: ${curated.expr}\nSubstitusi langkah demi langkah:\n${curated.steps.map((s) => `• ${s}`).join('\n')}\nNilai yang didapat: ${it.text}`
                          : field?.note
                            ? `Hasil perhitungan: ${field.note}\nNilai yang didapat: ${it.text}`
                            : `Hasil perhitungan: ${it.fieldId} = ${it.text}`;
                        return (
                          <text
                            key={it.fieldId}
                            x={it.cx}
                            y={pageSizeDef.h - it.baselineY}
                            textAnchor="middle"
                            fontSize={it.size}
                            fontWeight={700}
                            fontFamily={FILL_FONT_STACK}
                            fill={it.color === 'fill' ? FILL_COLOR : FILL_COLOR_DERIVED}
                            className="pointer-events-auto cursor-help"
                          >
                            <title>{derivedTooltip}</title>
                            {it.text}
                          </text>
                        );
                      }
                      if (it.kind === 'note') {
                        // CATATAN PENJABARAN PEMBULATAN (B.7 ADW) — permintaan
                        // operator: PERSIS gaya worksheet ADW AusSAR — teks
                        // LURUS reguler, hasil pembulatan TEBAL, panah →
                        // VEKTOR (garis batang + kepala, BUKAN glyph — WinAnsi
                        // tak punya U+2192). Geometri pt identik dengan
                        // ekspor: jangkar kiri it.x, baseline y-naik → SVG
                        // y-turun, lebar maju pakai metrik AFM yang sama
                        // (noteSegmentWidth) sehingga layar = ekspor (B.1:
                        // tanpa garis/border/background).
                        const noteY = pageSizeDef.h - it.baselineY;
                        const arrowMidY = noteY - it.size * NOTE_ARROW_RISE_FRAC;
                        const arrowHead = it.size * NOTE_ARROW_HEAD_FRAC;
                        const arrowHalf = it.size * NOTE_ARROW_HALF_FRAC;
                        const nodes: ReactNode[] = [];
                        let cx = it.x;
                        it.parts.forEach((part, idx) => {
                          if (part.kind === 'text') {
                            const w = noteSegmentWidth(part.text, part.bold, it.size);
                            nodes.push(
                              <text
                                key={`np${idx}`}
                                x={cx}
                                y={noteY}
                                textAnchor="start"
                                fontSize={it.size}
                                fontWeight={part.bold ? 700 : 400}
                                fontFamily={FILL_FONT_STACK}
                                fill={NOTE_COLOR}
                              >
                                {part.text}
                              </text>,
                            );
                            cx += w;
                          } else {
                            const tipX = cx + NOTE_ARROW_W;
                            const shaftEnd = tipX - arrowHead;
                            nodes.push(
                              <g key={`na${idx}`} stroke={NOTE_COLOR} strokeWidth={NOTE_ARROW_STROKE}>
                                <line x1={cx + 0.4} y1={arrowMidY} x2={shaftEnd} y2={arrowMidY} />
                                <line x1={shaftEnd} y1={arrowMidY + arrowHalf} x2={tipX} y2={arrowMidY} />
                                <line x1={shaftEnd} y1={arrowMidY - arrowHalf} x2={tipX} y2={arrowMidY} />
                              </g>,
                            );
                            cx += NOTE_ARROW_W;
                          }
                        });
                        return <g key={`note-${it.fieldId}`}>{nodes}</g>;
                      }
                      if (it.kind === 'circle') {
                        return (
                          <ellipse
                            key={it.fieldId}
                            cx={it.cx}
                            cy={pageSizeDef.h - it.cy}
                            rx={it.rx}
                            ry={it.ry}
                            fill="none"
                            stroke={FILL_COLOR}
                            strokeWidth={CIRCLE_STROKE}
                          />
                        );
                      }
                      return null;
                    })}

                    {/* GARIS BAWAH PENGHUBUNG (bug laporan operator "angka
                        kolom kedua tidak pas di tengah garis"): kotak yang
                        diperlebar ke gap cetak kosong (underlineExtend — mis.
                        kolom interval bawah AWA) tidak diakhiri garis cetak,
                        sehingga angka rata tengah kotak melewati ujung garis.
                        Gambar garis pada baseline y selebar kotak — angka
                        kini tepat di tengah garis kontinu. */}
                    {form.fields
                      .filter((f) => f.page === p && f.kind === 'input' && f.underlineExtend)
                      .map((field) => (
                        <line
                          key={`underline-${field.id}`}
                          x1={field.line.x0}
                          x2={field.line.x1}
                          y1={pageSizeDef.h - field.line.y}
                          y2={pageSizeDef.h - field.line.y}
                          stroke="#475569"
                          strokeWidth={0.7}
                        />
                      ))}

                    {/* Area hover untuk field computed yang BELUM terisi/belum dapat dihitung */}
                    {form.fields
                      .filter((f) => f.page === p && f.kind === 'computed')
                      .filter((f) => !pageItems.some((it) => it.kind === 'text' && it.fieldId === f.id))
                      .map((field) => {
                        const boxW = Math.max(16, field.line.x1 - field.line.x0);
                        const boxH = 14;
                        const curated = CURATED_FORMULA[`${form.id}::${field.id}`];
                        const emptyTooltip = `⚠️ Belum Terisi — Nilai hasil perhitungan ini belum dapat dihitung.\nKeterangan: ${field.note}\n${
                          curated
                            ? `Rumus: ${curated.expr}\nLangkah: ${curated.steps.join(' · ')}\n`
                            : ''
                        }Harus diisi dahulu: masukkan parameter input terkait pada worksheet ini agar angka hasil perhitungan dapat muncul.`;
                        return (
                          <rect
                            key={`empty-computed-${field.id}`}
                            x={field.line.x0}
                            y={pageSizeDef.h - (field.line.y + 12)}
                            width={boxW}
                            height={boxH}
                            fill="transparent"
                            className="pointer-events-auto cursor-help"
                          >
                            <title>{emptyTooltip}</title>
                          </rect>
                        );
                      })}
                  </svg>
                )}
                {/* Input transparan rata tengah untuk SEMUA input field pada halaman ini (berisi maupun kosong).
                    FIELD KOORDINAT (permintaan operator): klik → POPUP input koordinat terstruktur
                    (kotak Derajat°/Menit'/Detik" + N-S/E-W + switch format DMS/DM/derajat) — bukan
                    ketik bebas; belahan N/S/E/W pada template cukup dilingkari. */}
                {scale > 0 &&
                  form.fields
                    .filter((f) => f.page === p && f.kind === 'input')
                    .map((field) => {
                      const it = pageItems.find((item) => item.kind === 'text' && item.fieldId === field.id);
                      const size = it && it.kind === 'text' ? it.size : 10;
                      const css = fillInputBoxCss(pageSizeDef.h, fillInputBoxPt(field.line, size), scale);
                      // Item role 'derived' JANGAN ditampilkan di dalam input —
                      // SVG overlay sudah menggambarnya; menampilkan dua-duanya
                      // membuat teks berbayang (kasus nyata: pasca ekstraksi AI
                      // kotak derivasi '01'/tanggal/Search plan tergambar
                      // ganda). Input hanya menampilkan nilai store sungguhan.
                      const derivedItem =
                        it && it.kind === 'text' && it.role === 'derived' ? it : null;
                      const value = focusedId === field.id
                        ? getEditText(field.id)
                        : (it && it.kind === 'text' && !derivedItem ? it.text : getEditText(field.id));
                      const isAiFilled = field.storeKey ? Boolean(aiFilled?.[field.storeKey]) : false;
                      const isEmpty = !value || value.trim() === '' || value === '-';
                      const isCoord = isCoordinateField(field);
                      const inputTooltip = derivedItem
                        ? `⚙️ Hasil Derivasi — ${field.note} · Nilai: ${derivedItem.text}\n(Store masih kosong — ketik di sini untuk menimpa derivasi)`
                        : isEmpty
                        ? `⚠️ Belum Terisi — Apa yang harus diisi: ${field.note}${field.storeKey ? ` (kunci: ${field.storeKey})` : ''}\n(Klik di sini untuk mengisi nilai${isCoord ? ' — popup Derajat/Menit/Detik' : ' langsung'})`
                        : isAiFilled
                          ? `📋 Dari Soal — ${field.note} · Nilai: ${value}`
                          : `Asal nilai: Input Operator — ${field.note} · Nilai: ${value}`;
                      if (isCoord) {
                        const axis = coordinateAxis(field);
                        return (
                          <button
                            key={field.id}
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setFocusedId(field.id);
                              setCoordPopupFieldId(field.id);
                            }}
                            aria-label={`${field.note} — klik untuk buka popup input koordinat`}
                            title={`${inputTooltip}\n(Klik → popup input koordinat Derajat°/Menit'/Detik" + ${axis === 'lat' ? 'N/S' : 'E/W'})`}
                            className="absolute border-0 bg-transparent p-0 text-center outline-none cursor-pointer"
                            style={{
                              left: css.left,
                              top: css.top,
                              width: css.width,
                              height: css.height,
                              fontSize: size * scale,
                              lineHeight: `${css.height}px`,
                              fontFamily: FILL_FONT_STACK,
                              fontWeight: 700,
                              color: FILL_COLOR,
                            }}
                          >
                            {value}
                          </button>
                        );
                      }
                      return (
                        <input
                          key={field.id}
                          type="text"
                          value={value}
                          onChange={(e) => onFieldInput(field.id, e.target.value)}
                          onFocus={() => setFocusedId(field.id)}
                          onBlur={() => setFocusedId(null)}
                          aria-label={field.note}
                          title={inputTooltip}
                          className="absolute border-0 bg-transparent p-0 text-center outline-none cursor-help"
                          style={{
                            left: css.left,
                            top: css.top,
                            width: css.width,
                            height: css.height,
                            fontSize: size * scale,
                            lineHeight: `${css.height}px`,
                            fontFamily: FILL_FONT_STACK,
                            fontWeight: 700,
                            color: FILL_COLOR,
                            caretColor: FILL_COLOR,
                          }}
                        />
                      );
                    })}
              </div>
            </div>
          </div>
        );
      })}

      {/* Popup input koordinat form asli — menulis nilai kanonik DMS + belahan
          (overlay worksheet menampilkan tanpa huruf — belahan dilingkari). */}
      {coordPopupField && coordPopupField.kind === 'input' && (
        <CoordinateFieldPopup
          axis={coordinateAxis(coordPopupField)}
          value={parseDegText(getEditText(coordPopupField.id)) ?? 0}
          onChange={(deg) => {
            const dms = formatDmsDisplay(deg, coordinateAxis(coordPopupField));
            onFieldInput(coordPopupField.id, `${dms.text} ${dms.hemi}`);
            setFocusedId(null);
          }}
          label={`${coordPopupField.id} — ${coordPopupField.note}`}
          aria-label={`${coordPopupField.id} popup input koordinat`}
        />
      )}
    </div>
  );
}
