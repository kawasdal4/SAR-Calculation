/**
 * PEMILIHAN PETA BERDASARKAN LKP — IAMSAR 2022 (prompt §2, acceptance T01/T02).
 *
 * ATURAN (prompt "Aturan pemilihan peta berdasarkan LKP"):
 *  - Penentuan jenis peta = letak LKP / area kejadian (laut atau darat),
 *    BUKAN jenis SRU — berlaku global termasuk SRU udara (T01: LKP laut +
 *    SRU pesawat → peta laut; T02: LKP darat + SRU pesawat → peta udara
 *    (ONC) + peta darat/topografi).
 *  - Letak LKP tidak dapat ditebak dari koordinat tanpa data garis pantai;
 *    karena itu domain adalah KEPUTUSAN OPERATOR/PERENCANA (kunci store
 *    `map.domain`: 'laut' | 'darat') — tanpa default diam-diam, sesuai
 *    aturan provenance aplikasi (keputusan tercatat, bukan nilai engine).
 *  - LKP laut → Peta laut sebagai peta utama operasi, meski SRU pesawat.
 *  - LKP darat → Peta darat/topografi utama + ONC konteks udara; LKP darat
 *    + SRU darat → peta darat sebagai tampilan kerja utama.
 *
 * CATATAN SUMBER (wajib tampil, prompt §2): IAMSAR Vol II 2022 menyebut
 * "suitable chart/map", topographical maps skala besar (preferably 1:50,000;
 * bila tidak tersedia 1:100,000), dan contour maps untuk contour search
 * (5.4.7 hlm 5-6; 5.5.15 hlm 5-13; 5.8.2–5.8.5 hlm 5-19–5-20; Vol III §12
 * hlm 12-18–12-20). Nama produk ONC TIDAK disebut eksplisit pada bagian
 * tersebut — ONC dipakai sebagai pilihan layer peta udara sesuai kebijakan
 * aplikasi (MAP-17/18), bukan klaim standar IAMSAR.
 */

export type IamsarMapDomain = 'laut' | 'darat';

/** Kunci keputusan store untuk domain LKP. */
export const IAMSAR_MAP_DOMAIN_KEY = 'map.domain';

export type IamsarMediaKind = 'mobo' | 'laut' | 'darat' | 'onc' | 'ups';

export interface IamsarMapDomainPlan {
  /** Keputusan operator ('' = belum diputuskan). */
  domain: IamsarMapDomain | '';
  /** Perkiraan deteksi garis pantai (null = belum terdeteksi/tidak valid). */
  detected: IamsarMapDomain | null;
  /** Domain efektif: keputusan operator > deteksi perkiraan > ''. */
  effective: IamsarMapDomain | '';
  /** Urutan tab media — media utama (sesuai domain) pertama. */
  mediaOrder: IamsarMediaKind[];
  /** Media utama operasi (null bila keputusan belum ada). */
  primary: IamsarMediaKind | null;
  /** Teks aturan yang wajib ditampilkan (sumber + kebijakan). */
  ruleText: string;
  /** Catatan sumber IAMSAR vs kebijakan aplikasi (wajib ditampilkan). */
  sourceNote: string;
  /** Peringatan bila keputusan belum diambil. */
  warning: string | null;
}

const ORDER_LAUT: IamsarMediaKind[] = ['laut', 'darat', 'onc', 'ups'];
const ORDER_DARAT: IamsarMediaKind[] = ['darat', 'onc', 'laut', 'ups'];
const ORDER_UNDECIDED: IamsarMediaKind[] = ['laut', 'darat', 'onc', 'ups'];

const SOURCE_NOTE =
  'Sumber: IAMSAR Vol II 2022 — "suitable chart/map" (L-8 baris 15), topografi skala besar ' +
  '1:50.000 atau 1:100.000 & contour map (5.5.15, 5.8.2–5.8.5; Vol III §12 hlm 12-18–12-20). ' +
  'ONC = kebijakan layer peta udara aplikasi (MAP-17/18), bukan ketentuan IAMSAR.';

/**
 * Media yang SESUAI KETENTUAN untuk menampilkan overlay vektor:
 *  - laut  → Peta Laut (MAP-16); Peta Darat/ONC TIDAK menampilkan overlay.
 *  - darat → Peta Darat + ONC konteks udara (MAP-17/18); Peta Laut TIDAK.
 *  - belum diputuskan → semua media (tahap plot LKP untuk menentukan letak).
 * UPS/MoBo bukan peta dasar — selalu menampilkan vektor plotnya.
 */
export function iamsarOverlayMediaForDomain(domain: IamsarMapDomain | ''): Set<IamsarMediaKind> {
  if (domain === 'laut') return new Set<IamsarMediaKind>(['laut']);
  if (domain === 'darat') return new Set<IamsarMediaKind>(['darat', 'onc']);
  return new Set<IamsarMediaKind>(['laut', 'darat', 'onc']);
}

/**
 * Bangun rencana pemilihan peta dari keputusan domain + perkiraan deteksi
 * garis pantai (fallback bila keputusan belum ada). MURNI — tanpa membaca
 * store langsung; pemanggil mengambil `values['map.domain']` + deteksi LKP.
 */
export function resolveIamsarMapDomainPlan(
  domainRaw: string | undefined | null,
  detected: IamsarMapDomain | null = null,
): IamsarMapDomainPlan {
  const domain: IamsarMapDomain | '' =
    domainRaw === 'laut' || domainRaw === 'darat' ? domainRaw : '';
  const effective: IamsarMapDomain | '' = domain !== '' ? domain : (detected ?? '');
  if (effective === 'laut') {
    return {
      domain,
      detected,
      effective,
      mediaOrder: ORDER_LAUT,
      primary: 'laut',
      ruleText:
        (domain === 'laut'
          ? 'LKP di LAUT (keputusan operator)'
          : 'LKP TERDETEKSI di LAUT (perkiraan garis pantai — lakukan keputusan operator pada panel Keputusan rantai worksheet EA)') +
        ' → Peta laut adalah peta utama operasi — tetap dipakai meski SRU yang ' +
        'ditugaskan pesawat/helikopter (lokasi pencarian di laut; jenis SRU tidak mengubah peta). ' +
        'Peta Darat & ONC tidak sesuai ketentuan — TIDAK menampilkan overlay vektor.',
      sourceNote: SOURCE_NOTE,
      warning: null,
    };
  }
  if (effective === 'darat') {
    return {
      domain,
      detected,
      effective,
      mediaOrder: ORDER_DARAT,
      primary: 'darat',
      ruleText:
        (domain === 'darat'
          ? 'LKP di DARAT (keputusan operator)'
          : 'LKP TERDETEKSI di DARAT (perkiraan garis pantai — lakukan keputusan operator pada panel Keputusan rantai worksheet EA)') +
        ' → Peta darat/topografi utama (batas medan, landmark, kontur, regu darat; ' +
        'skala besar 1:50.000/1:100.000) + ONC untuk orientasi operasi udara (SRU udara) atau ' +
        'konteks tambahan. Peta laut tidak sesuai ketentuan — TIDAK menampilkan overlay vektor.',
      sourceNote: SOURCE_NOTE,
      warning: null,
    };
  }
  return {
    domain: '',
    detected: null,
    effective: '',
    mediaOrder: ORDER_UNDECIDED,
    primary: null,
    ruleText:
      'Domain LKP belum diketahui — aturan pemilihan peta menuntut letak LKP (laut atau darat). ' +
      'Plot dulu LKP di peta; setelah terlihat letaknya (atau dari narasi soal), ambil keputusan ' +
      'di panel Keputusan rantai worksheet EA (kunci map.domain).',
    sourceNote: SOURCE_NOTE,
    warning:
      'map.domain belum diputuskan — urutan media belum mengikuti aturan LKP (laut/darat); ' +
      'geometri tetap digambar pada semua layer yang tersedia.',
  };
}

/** Parse nilai keputusan domain (defensif — apa pun yang bukan laut/darat → ''). */
export function parseIamsarMapDomain(value: unknown): IamsarMapDomain | '' {
  return value === 'laut' || value === 'darat' ? value : '';
}
