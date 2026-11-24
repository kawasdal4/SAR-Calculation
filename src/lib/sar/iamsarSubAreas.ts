/**
 * PEMBAGIAN SEARCH SUB-AREA PER FASILITAS — IAMSAR 2022 Vol II App. L
 * (prompt §6.1, §7; instruksi L-9..L-13).
 *
 * Aturan worksheet (VERIFIED):
 *  - A = V × T × S per fasilitas — V = speed (Total available search effort
 *    baris 3), T = endurance (baris 6), S = nearest assignable track spacing
 *    (Effort Allocation baris 10; line 24 generalized).
 *  - Lebar setiap search sub-area harus BILANGAN BULAT dari track spacing;
 *    penyesuaian S tetap di dalam batas kemampuan navigasi fasilitas.
 *  - Search legs sejajar arah gerak search object yang diprediksi
 *    (orientasi = keputusan operator `ea.orientation`).
 *  - CSP parallel sweep: ½S di dalam rectangle dari DUA sisi pembentuk
 *    sudut; leg pertama ½S dari sisi panjang terdekat (Vol II 5.5.8–5.5.10).
 *
 * FAIL-CLOSED (prompt §8.5): tanpa S nearest assignable yang disahkan,
 * sub-area FINAL tidak digambar (hanya pesan); tanpa area induk sah →
 * kosong. Tidak ada nilai default S yang dikarang.
 *
 * CATATAN REGU DARAT (prompt §7.3): jarak 5–8 m antar-personel adalah
 * pedoman normal Vol II 5.8.4 yang diputuskan team leader di lapangan —
 * BUKAN hasil rumus W/Co dan TIDAK diterapkan pada pesawat/kapal; UI harus
 * menampilkannya sebagai field terpisah.
 */
import { upsDirect } from '@/lib/sar/upsGeodesic';
import { normalizeAngle, type LatLng } from '@/lib/sar/geo';
import { computeIamsarSapCorners } from '@/methods/iamsar/engine/sapL23';

export interface IamsarSubAreaFacility {
  /** Identitas fasilitas (nama SRU — input operator). */
  name: string;
  /** Speed V (kts — Total available search effort baris 3). */
  vKts: number;
  /** Endurance T (jam — baris 6). */
  tHours: number;
  /** Nearest assignable track spacing S (NM — EA baris 10); null = belum disahkan. */
  sNm: number | null;
  /** So optimal (NM — EA baris 9) — disimpan terpisah, TIDAK menimpa S (§7.1.6). */
  soNm?: number | null;
}

export interface IamsarSubAreaSplitInput {
  /** Pusat adjusted area (WGS-84). */
  center: LatLng;
  /** Panjang area (NM — sumbu orientasi / arah legs). */
  lengthNm: number;
  /** Lebar area (NM — tegak lurus orientasi). */
  widthNm: number;
  /** Orientasi °T (arah legs — keputusan operator). */
  orientationDegT: number;
  facilities: IamsarSubAreaFacility[];
  /** Designation induk (default 'A'). */
  parentDesignation?: string;
}

export interface IamsarSubAreaGeom {
  designation: string;
  facilityName: string;
  center: LatLng;
  corners: LatLng[];
  /** CSP parallel sweep — ½S di dalam dari dua sisi pembentuk sudut. */
  csp: LatLng | null;
  lengthNm: number;
  /** Lebar strip (kelipatan bulat S — instruksi L-13). */
  widthNm: number;
  /** Jarak antar-leg (S, NM) dalam sub-area ini. */
  trackSpacingNm: number;
  orientationDegT: number;
}

export interface IamsarSubAreaSplitResult {
  subAreas: IamsarSubAreaGeom[];
  perFacility: Array<{
    name: string;
    /** A = V × T × S (NM²). */
    aNm2: number | null;
    sNm: number | null;
    soNm: number | null;
    /** Lebar strip terpakai (kelipatan S). */
    stripWidthNm: number | null;
    /** Jumlah sub-area yang ditugaskan. */
    nSub: number;
  }>;
  warnings: string[];
  /** true bila seluruh lebar area terbagi habis ke fasilitas. */
  complete: boolean;
}

/**
 * Bagi adjusted area menjadi sub-area per fasilitas. Strip disusun di sepanjang
 * sumbu LEBAR (tiap strip = panjang penuh × lebar kelipatan S); fasilitas
 * diproses berurutan sesuai daftar. Fungsi murni (WGS-84 via upsDirect).
 */
export function splitIamsarSubAreas(input: IamsarSubAreaSplitInput): IamsarSubAreaSplitResult {
  const warnings: string[] = [];
  const subAreas: IamsarSubAreaGeom[] = [];
  const perFacility: IamsarSubAreaSplitResult['perFacility'] = [];

  if (!input.facilities.length) {
    warnings.push('Belum ada fasilitas pencarian (V/T/S) — isi pada panel Sub-area (tanpa nilai default).');
    return { subAreas, perFacility, warnings, complete: false };
  }
  if (input.lengthNm <= 0 || input.widthNm <= 0) {
    warnings.push('Dimensi adjusted area belum sah (length/width engine L-8) — sub-area tidak dibagi.');
    return { subAreas, perFacility, warnings, complete: false };
  }

  const parent = input.parentDesignation ?? 'A';
  const fwd = normalizeAngle(input.orientationDegT);
  const left = normalizeAngle(fwd - 90);
  // Lebar terbagi mulai dari sisi kiri (relatif arah legs) menuju kanan.
  let consumed = 0; // jarak tepi kiri terpakai (NM) dari tepi kiri area
  let seq = 0;

  for (const f of input.facilities) {
    if (f.sNm === null || f.sNm <= 0) {
      perFacility.push({ name: f.name, aNm2: null, sNm: f.sNm, soNm: f.soNm ?? null, stripWidthNm: null, nSub: 0 });
      warnings.push(
        `S nearest assignable untuk ${f.name} belum disahkan (EA baris 10) — sub-area final tidak digambar untuk fasilitas ini; So ${f.soNm != null ? f.soNm.toFixed(1) : '—'} NM tetap tersimpan sebagai optimal.`,
      );
      continue;
    }
    const s = f.sNm;
    const a = f.vKts * f.tHours * s;
    // Lebar strip = kelipatan bulat S yang muat dalam kapasitas A = V×T×S.
    const k = Math.max(1, Math.floor(a / (input.lengthNm * s)));
    const stripW = k * s;
    // Jumlah strip yang sanggup (kapasitas) & yang dibutuhkan sisa lebar.
    const nCap = Math.max(1, Math.floor(a / (input.lengthNm * stripW)));
    const rem = input.widthNm - consumed;
    if (rem <= 0.01) break;
    let n = Math.min(Math.ceil(rem / stripW), nCap);
    if (n < 1) n = 1;
    let assigned = 0;
    for (let j = 0; j < n; j += 1) {
      const w = Math.min(stripW, Math.floor(rem / s) * s);
      if (w < s) {
        if (j === 0 && rem < s) {
          warnings.push(
            `Sisa lebar ${rem.toFixed(1)} NM < S ${s} NM — lebar sub-area ${f.name} dijepit ke kelipatan S; sisa area tidak terbagi (atur lebar area/S ulang).`,
          );
        }
        break;
      }
      seq += 1;
      // Pusat strip: geser dari tepi kiri area (width/2) sejauh consumed + w/2.
      const centerOffset = input.widthNm / 2 - consumed - w / 2;
      const c = upsDirect(input.center, left, centerOffset);
      const corners = computeIamsarSapCorners({
        designation: `${parent}-${seq}`,
        center: c,
        lengthNm: input.lengthNm,
        widthNm: w,
        orientationDegT: fwd,
      }).corners.map((cp) => cp.pos);
      // CSP = pojok awal (depan-kiri) inset ½S dari DUA sisi pembentuk sudut:
      // ½S ke dalam sepanjang sumbu panjang (fwd) + ½S ke dalam sepanjang
      // sumbu lebar (dari tepi kiri → kanan = fwd+90).
      const cspCorner = corners[0];
      const csp = upsDirect(upsDirect(cspCorner, fwd, s / 2), normalizeAngle(fwd + 90), s / 2);
      subAreas.push({
        designation: `${parent}-${seq}`,
        facilityName: f.name,
        center: c,
        corners,
        csp,
        lengthNm: input.lengthNm,
        widthNm: w,
        trackSpacingNm: s,
        orientationDegT: fwd,
      });
      consumed += w;
      assigned += 1;
    }
    perFacility.push({ name: f.name, aNm2: a, sNm: s, soNm: f.soNm ?? null, stripWidthNm: stripW, nSub: assigned });
  }

  const leftover = input.widthNm - consumed;
  if (leftover > 0.01) {
    warnings.push(
      `Sisa lebar area ${leftover.toFixed(1)} NM belum terbagi — kapasitas fasilitas (A = V×T×S) kurang; tambah fasilitas, perbesar endurance, atau sesuaikan S dalam batas navigasi (L-13).`,
    );
  }
  return { subAreas, perFacility, warnings, complete: leftover <= 0.01 && subAreas.length > 0 };
}
