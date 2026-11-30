/**
 * TEST — perbaikan label peta & kotak koordinat (permintaan operator:
 * label vektor rapih tidak bertumpuk; layar penuh/cetak peta + kotak
 * koordinat LKP/A-D/Datum/CSP/Exit).
 */
import { describe, expect, test } from 'bun:test';
import { splitPointLabelLines } from '@/lib/sar/labelPlacement';
import {
  buildIamsarCoordBoxData,
  labelSearchAreaCorners,
  type IamsarMapOverlay,
} from '@/lib/sar/iamsarMapOverlay';

describe('splitPointLabelLines — label titik panjang jadi maks 2 baris', () => {
  test('label pendek tetap satu baris', () => {
    expect(splitPointLabelLines('LKP')).toEqual(['LKP']);
    expect(splitPointLabelLines('A-1 · CSP')).toEqual(['A-1 · CSP']);
  });

  test('label 4 segmen dipecah di pemisah terdekat tengah (contoh multi-unit)', () => {
    const label = 'KN SAR Drupada · A-1 · PS · CSP';
    const lines = splitPointLabelLines(label);
    expect(lines.length).toBe(2);
    expect(lines.join(' · ')).toBe(label);
    // baris terpanjang memendek signifikan dari label penuh
    expect(Math.max(...lines.map((l) => l.length))).toBeLessThan(label.length - 4);
  });

  test('tanpa pemisah " · " → tidak dipecah (fallback aman)', () => {
    expect(splitPointLabelLines('Departure KN SAR Drupada menuju CSP area barat')).toEqual([
      'Departure KN SAR Drupada menuju CSP area barat',
    ]);
  });
});

describe('labelSearchAreaCorners — sudut A-D searah jarum jam mulai barat laut', () => {
  test('persegi: A=NW, B=NE, C=SE, D=SW', () => {
    const corners = [
      { lat: -7.0, lng: 105.0 }, // SW
      { lat: -7.0, lng: 106.0 }, // SE
      { lat: -6.0, lng: 106.0 }, // NE
      { lat: -6.0, lng: 105.0 }, // NW
    ];
    const labeled = labelSearchAreaCorners(corners);
    expect(labeled.map((c) => c.label)).toEqual(['A', 'B', 'C', 'D']);
    expect(labeled[0].pos).toEqual({ lat: -6.0, lng: 105.0 });
    expect(labeled[2].pos).toEqual({ lat: -7.0, lng: 106.0 });
  });

  test('kotak kosong → hasil kosong', () => {
    expect(labelSearchAreaCorners([])).toEqual([]);
  });
});

describe('buildIamsarCoordBoxData — isi kotak koordinat peta', () => {
  const overlay = {
    lkp: { lat: -7.0, lng: 105.5 },
    datumLeft: { lat: -7.1, lng: 105.4 },
    datumRight: null,
    searchArea: {
      center: { lat: -7.0, lng: 105.5 },
      lengthNm: 60,
      widthNm: 40,
      orientationDegT: 90,
      corners: [
        { lat: -7.2, lng: 105.2 },
        { lat: -7.2, lng: 105.8 },
        { lat: -6.8, lng: 105.8 },
        { lat: -6.8, lng: 105.2 },
      ],
    },
    srus: [
      { name: 'KN SAR Drupada', subAreaId: 'A-1', code: 'PS', csp: { lat: -7.05, lng: 105.3 }, exit: { lat: -6.95, lng: 105.7 } },
      { name: 'HR-3604', subAreaId: 'B.14', code: 'CS', csp: { lat: -7.15, lng: 105.35 }, exit: null },
    ],
  } as unknown as IamsarMapOverlay;

  test('baris memuat LKP, Datum L, sudut A-D, CSP & Exit per SRU', () => {
    const box = buildIamsarCoordBoxData(overlay);
    expect(box.lkp).toEqual({ lat: -7.0, lng: 105.5 });
    expect(box.datumLeft).toEqual({ lat: -7.1, lng: 105.4 });
    expect(box.datumRight).toBeNull();
    expect(box.corners?.map((c) => c.label)).toEqual(['A', 'B', 'C', 'D']);
    expect(box.sruCsp?.map((e) => e.sru)).toEqual(['KN SAR Drupada (A-1)', 'HR-3604 (B.14)']);
    expect(box.sruCsp?.every((e) => e.pos !== null)).toBe(true);
    // SRU tanpa exit tidak menghasilkan baris exit rekaan
    expect(box.sruExit?.map((e) => e.sru)).toEqual(['KN SAR Drupada (A-1)']);
    expect(box.sruExit?.[0].pos).toEqual({ lat: -6.95, lng: 105.7 });
  });
});
