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
 * Bangun rencana pemilihan peta dari keputusan domain. MURNI — tanpa
 * membaca store langsung; pemanggil mengambil `values['map.domain']`.
 */
export function resolveIamsarMapDomainPlan(domainRaw: string | undefined | null): IamsarMapDomainPlan {
  const domain: IamsarMapDomain | '' =
    domainRaw === 'laut' || domainRaw === 'darat' ? domainRaw : '';
  if (domain === 'laut') {
    return {
      domain,
      mediaOrder: ORDER_LAUT,
      primary: 'laut',
      ruleText:
        'LKP di LAUT → Peta laut adalah peta utama operasi — tetap dipakai meski SRU yang ' +
        'ditugaskan pesawat/helikopter (lokasi pencarian di laut; jenis SRU tidak mengubah peta).',
      sourceNote: SOURCE_NOTE,
      warning: null,
    };
  }
  if (domain === 'darat') {
    return {
      domain,
      mediaOrder: ORDER_DARAT,
      primary: 'darat',
      ruleText:
        'LKP di DARAT → Peta darat/topografi utama (batas medan, landmark, kontur, regu darat; ' +
        'skala besar 1:50.000/1:100.000) + ONC untuk orientasi operasi udara (SRU udara) atau ' +
        'konteks tambahan. Peta laut tersedia untuk konteks pantai/laut terdekat.',
      sourceNote: SOURCE_NOTE,
      warning: null,
    };
  }
  return {
    domain: '',
    mediaOrder: ORDER_UNDECIDED,
    primary: null,
    ruleText:
      'Domain LKP belum diputuskan — aturan pemilihan peta menuntut keputusan perencana ' +
      '(letak LKP: laut atau darat). Pemilihan TIDAK boleh ditentukan dari jenis SRU. ' +
      'Isi keputusan di panel Keputusan rantai worksheet EA (kunci map.domain).',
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
