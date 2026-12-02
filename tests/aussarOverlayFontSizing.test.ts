/**
 * UJI PENGELOMPOKAN UKURAN FONT OVERLAY (overlayFontSizing.ts).
 *
 * Permintaan operator:
 *  - AWA/ADW/ASW: isian HEADER fit maksimal per kotak, lalu DISERAGAMKAN
 *    pada fit terkecil ANTAR HEADER — tidak boleh tersedot ukuran terkecil
 *    isian tabel di bawah header.
 *  - Header AWA/ADW/ASW yang hanya muat di bawah FILL_FONT_MIN (sub-min)
 *    dirender pada fit-nya sendiri dan tidak menyeret seragam header.
 *  - Kotak header rata kiri (align 'start'): WS2 platform/TAS/object,
 *    WS8 platform/object, dan ADW hdr-object yang DIPERLUAS ke space kosong
 *    kanan (sampai tepi kanan tabel header 553.6) walau tanpa garis bawah.
 */
import { describe, expect, test } from 'bun:test';
import {
  overlayUniformSizes,
  overlayItemFontSize,
  isHeaderUniformSheet,
  isHeaderPerBoxSheet,
} from '../src/methods/aussar/overlayFontSizing';
import { AUS_SAR_BOXES } from '../src/methods/aussar/ausSarBoxes';

const CAP = 11.5;

const item = (fitSize: number, extra: Partial<{ empty: boolean; subMin: boolean; maxFit: boolean; headerGroup: boolean }> = {}) => ({
  empty: false,
  fitSize,
  subMin: false,
  maxFit: false,
  headerGroup: false,
  ...extra,
});

describe('overlayUniformSizes — header AWA/ADW/ASW grup terpisah', () => {
  test('header fit 11.5 tidak tersedot isian tabel yang hanya muat 7', () => {
    const items = [
      item(CAP, { headerGroup: true }),   // header pendek (mis. nomor kasus)
      item(CAP, { headerGroup: true }),   // header lain
      item(7),                            // isian tabel panjang (fit kecil)
      item(10),                           // isian tabel lain
    ];
    const { uniformSize, headerUniformSize } = overlayUniformSizes(items, { capSize: CAP, headerUniform: true, includeSubMin: false });
    expect(headerUniformSize).toBe(CAP);      // header tetap BESAR
    expect(uniformSize).toBe(7);              // tabel mengikuti fit terkecilnya
  });

  test('header diseragamkan pada fit terkecil ANTAR HEADER', () => {
    const items = [
      item(CAP, { headerGroup: true }),
      item(9.5, { headerGroup: true }),   // header terpanjang — penentu
      item(CAP),
    ];
    const { uniformSize, headerUniformSize } = overlayUniformSizes(items, { capSize: CAP, headerUniform: true, includeSubMin: false });
    expect(headerUniformSize).toBe(9.5);
    expect(uniformSize).toBe(CAP);
  });

  test('header sub-min tidak menyeret seragam header (dirender sendiri)', () => {
    const items = [
      item(CAP, { headerGroup: true }),
      item(6, { headerGroup: true, subMin: true }), // case title sangat panjang
      item(CAP),
    ];
    const { headerUniformSize } = overlayUniformSizes(items, { capSize: CAP, headerUniform: true, includeSubMin: false });
    expect(headerUniformSize).toBe(CAP);
    // sub-min dirender pada fit-nya sendiri:
    expect(overlayItemFontSize({ fitSize: 6, subMin: true, maxFit: false, headerGroup: true }, { uniformSize: CAP, headerUniformSize: CAP }, { isWs1: false })).toBe(6);
  });

  test('semantik sheet lain: satu ukuran seragam termasuk header', () => {
    const items = [
      item(CAP, { headerGroup: false }),
      item(8),
    ];
    const { uniformSize } = overlayUniformSizes(items, { capSize: CAP, headerUniform: false, includeSubMin: false });
    expect(uniformSize).toBe(8);
  });

  test('klasifikasi sheet', () => {
    expect(isHeaderUniformSheet('adw')).toBe(true);
    expect(isHeaderUniformSheet('awa')).toBe(true);
    expect(isHeaderUniformSheet('asw')).toBe(true);
    expect(isHeaderUniformSheet('ws2')).toBe(false);
    expect(isHeaderPerBoxSheet('ws8')).toBe(true);
    expect(isHeaderPerBoxSheet('adw')).toBe(false);
  });
});

describe('Kotak header rata kiri (nilai menempel labelnya)', () => {
  test('WS2: platform + TAS + object align start', () => {
    expect(AUS_SAR_BOXES.ws2['hdr-platform']?.align).toBe('start');
    expect(AUS_SAR_BOXES.ws2['hdr-tas']?.align).toBe('start');
    expect(AUS_SAR_BOXES.ws2['hdr-object']?.align).toBe('start');
  });

  test('WS8: platform + object align start', () => {
    expect(AUS_SAR_BOXES.ws8['hdr-platform']?.align).toBe('start');
    expect(AUS_SAR_BOXES.ws8['hdr-object']?.align).toBe('start');
  });

  test('ADW: hdr-object diperluas ke space kosong kanan + align start', () => {
    const box = AUS_SAR_BOXES.adw['hdr-object'];
    expect(box?.align).toBe('start');
    // diperluas dari garis bawah asli (x1 323.7) ke tepi kanan tabel header:
    expect(box?.x1).toBe(553.6);
    expect(box!.x1 - box!.x0).toBeGreaterThan(400); // lebar > 4× lipat semula
  });
});
