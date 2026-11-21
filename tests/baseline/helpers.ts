/**
 * TAHAP 2 — Uji baseline perilaku AusSAR (golden).
 * Golden dihasilkan dari implementasi SAAT INI oleh scripts/baselineCapture.ts.
 * Setelah refactor Tahap 3, semua uji ini HARUS tetap hijau tanpa perubahan
 * golden = bukti perilaku AusSAR identik. Golden menangkap perilaku,
 * BUKAN kebenaran menurut manual.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Kanonikalisasi untuk perbandingan persis:
 * JSON.stringify mengubah NaN/Infinity menjadi null dan menghilangkan nilai
 * undefined — keduanya adalah PERILAKU yang harus dibekukan. Ganti dengan
 * penanda eksplisit agar NaN vs null vs undefined tetap terbedakan.
 */
export function canonical(value: unknown): unknown {
  return JSON.parse(JSON.stringify(value, (_k, v: unknown) => {
    if (typeof v === 'number' && Number.isNaN(v)) return '__NaN__';
    if (v === Infinity) return '__Infinity__';
    if (v === -Infinity) return '__-Infinity__';
    if (v === undefined) return '__undefined__';
    return v;
  }));
}

export function loadGolden(name: string): unknown {
  return JSON.parse(readFileSync(join(process.cwd(), 'tests/baseline/golden', name), 'utf8'));
}
