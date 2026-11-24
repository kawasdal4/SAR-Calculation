'use client';

/**
 * WsTip — tooltip provenance ringan untuk SEMUA angka, teks, dan hasil
 * perhitungan di dalam worksheet (profil AusSAR maupun IAMSAR).
 *
 * Aturan tampil (permintaan operator):
 *  - Angka               → asal angka dari mana (hulu / engine / input manual)
 *  - Hasil perhitungan   → tampilkan rumus + substitusi sampai dapat angka itu
 *  - Teks                → keterangan didapat dari mana / apa yang harus diisi
 *  - Kosong / belum ada  → ⚠️ Belum Terisi + penjelasan field apa yang perlu
 *                          diisi dahulu agar nilai ini muncul
 *  - Dari soal kasus AI  → badge "Dari Soal" di atas keterangan
 *
 * Deteksi "kosong" otomatis — nilai dianggap kosong bila:
 *   • prop `isEmpty` di-set true secara eksplisit, ATAU
 *   • children berupa string/number yang cocok dengan salah satu pola:
 *     '-', '', '0', '—', '...' (default placeholder worksheet)
 *     DAN prop `emptyHint` atau `text` juga disediakan.
 *
 * API sengaja dibuat sesederhana mungkin sehingga bisa disisipkan ke mana saja
 * di dalam JSX worksheet tanpa mengubah struktur:
 *
 *   <WsTip
 *     kind="number"
 *     title="Leeway Speed (LW)"
 *     text="Dihitung dari: laju leeway objek × kecepatan angin (Table I-1/I-2)"
 *     emptyHint="Isi Worksheet Datum → pilih jenis objek & kecepatan angin di ASW dahulu."
 *     formula={{ expr: 'LW = rate × v_angin', steps: ['rate = 0.03', 'v_angin = 15 kts', 'LW = 0.03 × 15 = 0,45 kn'] }}
 *     fromCase        ← tambahkan bila nilai berasal dari soal kasus AI Asisten
 *   >
 *     {children}
 *   </WsTip>
 */

import { type ReactNode } from 'react';
import { ProvenanceTip, type ProvenanceSpec } from './provenance/ProvenanceTip';

/** Nilai yang dianggap "kosong/belum terisi" di worksheet. */
const EMPTY_PATTERNS = new Set([
  '-',
  '',
  '0',
  '—',
  '...',
  '--',
  '- -',
  '0.0',
  '0.00',
  '0.000',
  '0.0000',
  'NaN',
  'undefined',
  'null',
]);

const EMPTY_REGEX = /^(0+(\.0+)?\s*(kts?|kn|nm|nm²|sq\s*nm|hrs?|jam|%|°|°\(t\)|°t)?|-|—|\.\.\.|--|- -)$/i;

function extractText(node: ReactNode): string {
  if (node === null || node === undefined || typeof node === 'boolean') return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node).trim();
  if (Array.isArray(node)) return node.map(extractText).join(' ').trim();
  if (typeof node === 'object' && 'props' in node && node.props) {
    const p = node.props as { children?: ReactNode; value?: unknown; placeholder?: string };
    if ('value' in p && p.value !== undefined && p.value !== null) {
      return String(p.value).trim();
    }
    if (p.children !== undefined) return extractText(p.children);
  }
  return '';
}

function isEmptyValue(children: ReactNode): boolean {
  if (children === null || children === undefined) return true;
  if (typeof children === 'number') return children === 0;
  const text = extractText(children);
  if (!text) return true;
  return EMPTY_PATTERNS.has(text) || EMPTY_REGEX.test(text);
}

export interface WsTipProps {
  /** Jenis konten — menentukan ikon & judul kategori di tooltip. */
  kind: 'number' | 'formula' | 'table' | 'text';
  /** Judul singkat nilai (mis. "Leeway Speed", "Total Error E"). */
  title: string;
  /**
   * Keterangan asal / petunjuk isian (teks bebas). Untuk 'number':
   * jelaskan hulu (input, tabel, engine). Untuk 'text': apa yang harus diisi.
   */
  text?: string;
  /**
   * Rumus matematis + langkah substitusi (opsional, untuk kind 'formula').
   * expr = ekspresi rumus (mis. "E = √(De² + x² + y²)"),
   * steps = langkah substitusi berurutan hingga angka final.
   */
  formula?: { expr: string; steps?: string[] };
  /**
   * Referensi tabel/kurva (opsional, untuk kind 'table').
   * name = nama tabel, no = nomor (mis. "Table I-1/I-2").
   */
  tableRef?: { name: string; no?: string };
  /**
   * Tambahkan badge "Dari Soal" bila nilai berasal dari soal kasus yang
   * dianalisis AI Asisten (set_fields / parse_case / iamsar_case_generator).
   */
  fromCase?: boolean;
  /**
   * Tandai nilai ini secara eksplisit sebagai belum terisi (opsional).
   * Bila tidak di-set, WsTip mendeteksi otomatis dari children ('-', '', 0, dll).
   */
  isEmpty?: boolean;
  /**
   * Petunjuk yang muncul di tooltip saat nilai kosong/belum terisi.
   * Jelaskan: field/worksheet apa yang perlu diisi terlebih dahulu agar
   * nilai ini bisa muncul.
   * Contoh: "Isi Worksheet ASW → kecepatan & arah angin dahulu."
   */
  emptyHint?: string;
  /** Kelas CSS tambahan wrapper span. */
  className?: string;
  children: ReactNode;
}

function buildSpec(props: Omit<WsTipProps, 'children' | 'className'>, autoEmpty: boolean): ProvenanceSpec {
  const empty = props.isEmpty ?? autoEmpty;
  const prefix = props.fromCase ? '📋 Dari Soal — ' : '';

  // Generate fallback emptyHint jika belum diberikan spesifik
  let hint = props.emptyHint;
  if (empty && !hint) {
    if (props.text) {
      hint = props.text.startsWith('Harus diisi:')
        ? props.text
        : `Nilai ini belum terisi. ${props.text}`;
    } else if (props.formula?.expr) {
      hint = `Nilai hasil perhitungan ini belum dapat dihitung (masih 0 / kosong). Rumus: ${props.formula.expr}. Masukkan parameter input terkait pada worksheet ini terlebih dahulu agar angka ini muncul.`;
    } else {
      hint = 'Masukkan parameter input yang diperlukan pada worksheet ini terlebih dahulu agar nilai ini dapat muncul.';
    }
  }

  return {
    kind: props.kind,
    title: props.title,
    text: props.text ? `${prefix}${props.text}` : props.fromCase ? '📋 Dari Soal' : undefined,
    formula: props.formula, // Tetap kirimkan formula agar ProvenanceTip bisa tampilkan rumus saat kosong
    tableRef: empty ? undefined : props.tableRef,
    override: null,
    isEmpty: empty,
    emptyHint: hint,
  };
}

export function WsTip({
  className = '',
  children,
  ...rest
}: WsTipProps) {
  // Deteksi otomatis nilai kosong dari children
  const autoEmpty = isEmptyValue(children);
  return (
    <ProvenanceTip spec={buildSpec(rest, autoEmpty)} className={className}>
      {children}
    </ProvenanceTip>
  );
}

export default WsTip;
