/**
 * 6B — Uji dasar provenance & badge stale (hanya IAMSAR).
 *
 * VERIFIED aturan: docs/IAMSAR_INVENTORY.md §9 sub-tahap 6B + keputusan
 * TAHAP 3/6 (hulu→hilir STALE + recalculation; hasil disahkan = snapshot).
 * Komponen React (ProvenanceBadges.tsx) merender meta murni di bawah ini.
 */
import { describe, expect, test } from 'bun:test';
import {
  IAMSAR_EDITION_LABEL,
  iamsarProvenanceLine,
  provenanceBadgeMeta,
  showIamsarProvenance,
  staleBadgeMeta,
} from '../src/lib/sar/iamsarProvenance';

describe('ProvenanceBadge meta (VERIFIED/APPROX/DERIVED)', () => {
  test('VERIFIED — emerald, teks & tooltip transkripsi', () => {
    const m = provenanceBadgeMeta('VERIFIED');
    expect(m.label).toBe('VERIFIED');
    expect(m.className).toContain('bg-emerald-100');
    expect(m.className).toContain('text-emerald-800');
    expect(m.tooltip).toContain('terverifikasi');
  });

  test('APPROX — amber, tooltip menyebut analisis graf/piksel', () => {
    const m = provenanceBadgeMeta('APPROX');
    expect(m.label).toBe('APPROX');
    expect(m.className).toContain('bg-amber-100');
    expect(m.tooltip).toContain('APPROX');
  });

  test('DERIVED — sky, hasil engine', () => {
    const m = provenanceBadgeMeta('DERIVED');
    expect(m.label).toBe('DERIVED');
    expect(m.className).toContain('bg-sky-100');
    expect(m.tooltip).toContain('engine');
  });
});

describe('StaleBadge meta (aturan hulu→hilir)', () => {
  test('fresh → null (worksheet bersih, tanpa badge)', () => {
    expect(staleBadgeMeta('fresh')).toBeNull();
  });

  test('stale — merah, wajib hitung ulang', () => {
    const m = staleBadgeMeta('stale')!;
    expect(m.label).toBe('STALE — hitung ulang');
    expect(m.className).toContain('bg-red-100');
    expect(m.tooltip).toContain('perhitungan ulang');
  });

  test('snapshot — emerald, hasil disahkan tidak dimutasi', () => {
    const m = staleBadgeMeta('snapshot')!;
    expect(m.label).toBe('Snapshot disahkan');
    expect(m.className).toContain('bg-emerald-100');
    expect(m.tooltip).toContain('snapshot');
    expect(m.tooltip).toContain('STALE');
  });
});

describe('Gerbang "hanya IAMSAR"', () => {
  test('iamsar → tampil; aussar → tidak (dibekukan baseline)', () => {
    expect(showIamsarProvenance('iamsar')).toBe(true);
    expect(showIamsarProvenance('aussar')).toBe(false);
  });
});

describe('Label edisi siap-tempel', () => {
  test('iamsarProvenanceLine menyertakan sumber + edisi', () => {
    const line = iamsarProvenanceLine('Tabel N-4');
    expect(line).toBe(`Tabel N-4 — Sumber: ${IAMSAR_EDITION_LABEL}`);
    expect(IAMSAR_EDITION_LABEL).toBe('IAMSAR Manual 2022 (Vol I–III)');
  });
});
