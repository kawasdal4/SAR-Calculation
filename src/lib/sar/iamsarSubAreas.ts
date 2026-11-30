/**
 * PEMBAGIAN SEARCH SUB-AREA PER FASILITAS — IAMSAR 2022 Vol II App. L
 * (prompt §6.1, §7; instruksi L-9..L-13).
 *
 * Aturan worksheet (VERIFIED):
 *  - A = V × T × S per fasilitas — V = speed (Total available search effort
 *    baris 3), T = endurance (baris 6), S = nearest assignable track spacing
 *    (Effort Allocation baris 10; line 24 generalized).
 *  - Lebar setiap search sub-area harus BILANGAN BULAT dari track spacing;
 *    penyesuaian S tetap di dalam batas kemampuan navigasi fasilitas
 *    (L-13: "sesuaikan S dalam batas navigasi" — S boleh DIPERHALUS agar
 *    lebar area terbagi habis; otomatisasi menyerap sisa lebar ke strip
 *    fasilitas terakhir yang masih punya kapasitas, BUKAN membiarkan sisa
 *    tak tercari).
 *  - Search legs sejajar arah gerak search object yang diprediksi
 *    (orientasi = keputusan operator `ea.orientation`).
 *  - CSP parallel sweep: ½S di dalam rectangle dari DUA sisi pembentuk
 *    sudut; leg pertama ½S dari sisi panjang terdekat (Vol II 5.5.8–5.5.10).
 *
 * KANONIK (perbaikan sliver geodesi, laporan operator "overlap/luas belum
 * dialokasikan padahal strip berdampingan"): SEMUA polygon strip diturunkan
 * dari SATU ring overall — koordinat batas antar strip BERBAGI OBJEK bitwise
 * (identik), strip tepi memakai koordinat POJOK overall itu sendiri. Validasi
 * lintas strip (overlap/gap) kini nol by construction, bukan toleransi.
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
import { bearingDeg, distanceNm, normalizeAngle, type LatLng } from '@/lib/sar/geo';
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
  /** Ring pojok overall yang SUDAH digambar worksheet (urutan sama
   *  computeIamsarSapCorners: depan-kiri, kiri-belakang, belakang-kanan,
   *  kanan-depan). Bila disertakan, rail batas strip diturunkan dari ring
   *  INI — strip tepi memakai pojok overall yang persis sama (identitas
   *  bitwise) dengan poligon yang divalidasi/digambar.
   *  Tanpa ini, ring dihitung ulang dari center/L/W/orientasi. */
  overallCorners?: ReadonlyArray<LatLng>;
}

export interface IamsarSubAreaGeom {
  designation: string;
  facilityName: string;
  center: LatLng;
  corners: LatLng[];
  /** CSP parallel sweep — ½S di dalam dari dua sisi pembentuk sudut. */
  csp: LatLng | null;
  lengthNm: number;
  /** Lebar strip (kelipatan bulat S — instruksi L-13; bila sisa diserap, kelipatan S disesuaikan). */
  widthNm: number;
  /** Jarak antar-leg (S, NM) dalam sub-area ini — S final efektif (bisa disesuaikan otomatis L-13). */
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
  /** Catatan informasi otomatisasi (bukan kekurangan data) — mis. penyerapan sisa lebar. */
  notes: string[];
  /** true bila seluruh lebar area terbagi habis ke fasilitas. */
  complete: boolean;
}

/**
 * Bagi adjusted area menjadi sub-area per fasilitas. Strip disusun di sepanjang
 * sumbu LEBAR (tiap strip = panjang penuh × lebar kelipatan S); fasilitas
 * diproses berurutan sesuai daftar. Fungsi murni (WGS-84 via upsDirect).
 *
 * Sisa lebar (leftover) < kemampuan fasilitas terakhir DISERAP otomatis:
 * lebar strip diperluas dengan jumlah track yang sama/lebih dan spacing
 * diperhalus (S' = lebar/nomor track ≤ S — masih dalam batas navigasi,
 * L-13), hanya bila endurance V×T masih memadai untuk n' kaki track;
 * bila tidak cukup → warning kapasitas asli tetap tampil (fail-closed,
 * tidak ada coverage yang dikarang).
 */
export function splitIamsarSubAreas(input: IamsarSubAreaSplitInput): IamsarSubAreaSplitResult {
  const warnings: string[] = [];
  const notes: string[] = [];
  const subAreas: IamsarSubAreaGeom[] = [];
  const perFacility: IamsarSubAreaSplitResult['perFacility'] = [];

  if (!input.facilities.length) {
    warnings.push('Belum ada fasilitas pencarian (V/T/S) — isi pada panel Sub-area (tanpa nilai default).');
    return { subAreas, perFacility, warnings, notes, complete: false };
  }
  if (input.lengthNm <= 0 || input.widthNm <= 0) {
    warnings.push('Dimensi adjusted area belum sah (length/width engine L-8) — sub-area tidak dibagi.');
    return { subAreas, perFacility, warnings, notes, complete: false };
  }

  const parent = input.parentDesignation ?? 'A';
  const fwd = normalizeAngle(input.orientationDegT);
  const left = normalizeAngle(fwd - 90);

  // ── Tahap 1: lebar strip per fasilitas (sekuensial dari tepi kiri) ────
  // Rencana lebar (NM) per strip; kemudian batas kanonik dibangun dari
  // kumulatif lebar agar strip bertetangga BERBAGI KOORDINAT batas.
  interface StripPlan { facilityIdx: number; widthNm: number; spacingNm: number; adjusted: boolean }
  const stripPlan: StripPlan[] = [];
  let consumed = 0; // jarak tepi kiri terpakai (NM) dari tepi kiri area

  for (const [fi, f] of input.facilities.entries()) {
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
      if (w < s) break;
      stripPlan.push({ facilityIdx: fi, widthNm: w, spacingNm: s, adjusted: false });
      consumed += w;
      assigned += 1;
    }
    perFacility.push({ name: f.name, aNm2: a, sNm: f.sNm, soNm: f.soNm ?? null, stripWidthNm: stripW, nSub: assigned });
  }

  // ── Tahap 2: penyerapan sisa lebar (otomatisasi L-13) ────────────────
  // Sisa lebar dicoba diserap strip TERAKHIR (lalu sebelumnya, mundur):
  // lebar baru w' = w + leftover dengan n' = ceil(w'/S) kaki track → S' =
  // w'/n' ≤ S (spacing DIPERHALUS — tetap dalam batas navigasi). Syarat
  // kapasitas jujur: panjang track n'×L ≤ V×T. Tanpa syarat → warning asli.
  let leftover = input.widthNm - consumed;
  if (leftover > 0.01 && stripPlan.length > 0) {
    for (let i = stripPlan.length - 1; i >= 0 && leftover > 0.01; i -= 1) {
      const plan = stripPlan[i];
      const f = input.facilities[plan.facilityIdx];
      if (!f || f.vKts <= 0 || f.tHours <= 0) break;
      const absorbed = leftover;
      const wPrime = plan.widthNm + absorbed;
      const nPrime = Math.max(1, Math.ceil(wPrime / plan.spacingNm));
      const sPrime = wPrime / nPrime;
      if (sPrime > plan.spacingNm + 1e-9) continue; // tidak boleh memperkasar
      // Kapasitas total fasilitas (semua strip miliknya): jumlah kaki track
      // sepanjang L (kaki track = lebar/spacing per strip) ≤ V×T.
      const legsTotal = stripPlan
        .filter((p) => p.facilityIdx === plan.facilityIdx)
        .reduce((sum, p) => sum + (p === plan ? nPrime : p.widthNm / p.spacingNm), 0);
      if (legsTotal * input.lengthNm > f.vKts * f.tHours + 1e-9) continue;
      plan.widthNm = wPrime;
      plan.spacingNm = sPrime;
      plan.adjusted = true;
      consumed = input.widthNm;
      leftover = 0;
      notes.push(
        `Sisa lebar ${absorbed.toFixed(1)} NM diserap sub-area fasilitas ${f.name}: lebar ${wPrime.toFixed(1)} NM = ${nPrime} kaki track × S' ${sPrime.toFixed(2)} NM (S diperhalus dari ${f.sNm} NM — tetap ≤ S, L-13 "sesuaikan S dalam batas navigasi"); seluruh lebar area terbagi habis tanpa sisa tak tercari.`,
      );
      const fRow = perFacility.find((p) => p.name === f.name);
      if (fRow) {
        fRow.stripWidthNm = wPrime;
      }
      break;
    }
  }
  leftover = input.widthNm - consumed;
  if (leftover > 0.01) {
    warnings.push(
      `Sisa lebar area ${leftover.toFixed(1)} NM belum terbagi — kapasitas fasilitas (A = V×T×S) kurang; tambah fasilitas, perbesar endurance, atau sesuaikan S dalam batas navigasi (L-13).`,
    );
  }

  // ── Tahap 3: batas kanonik dari ring overall ─────────────────────────
  // Pojok overall: ring yang SUDAH digambar worksheet bila diberikan
  // (identitas bitwise dengan poligon yang divalidasi — menghapus offset
  // frame dari pusat diagonal), atau konstruksi sama (computeIamsarSapCorners):
  // c1 depan-kiri, c2 kiri-belakang, c3 belakang-kanan, c4 kanan-depan.
  // Sisi lebar = c4→c1 (depan) dan c2→c3 (belakang). Batas strip pada offset
  // d berjalan sepanjang geodesik sisi itu — strip tepi memakai pojok overall
  // ASLI, batas antar strip BERBAGI objek koordinat (identitas bitwise →
  // gap/overlap antar strip = 0 by construction).
  const overallCorners = input.overallCorners && input.overallCorners.length === 4
    ? [...input.overallCorners]
    : computeIamsarSapCorners({
        designation: parent,
        center: input.center,
        lengthNm: input.lengthNm,
        widthNm: input.widthNm,
        orientationDegT: fwd,
      }).corners.map((cp) => cp.pos);
  const [c1, c2, c3, c4] = overallCorners;
  // Geodesik sisi depan (c4 → c1) dan belakang (c2 → c3): panjang ≈ W.
  const frontLen = distanceNm(c4, c1);
  const backLen = distanceNm(c2, c3);
  const frontBrg = bearingDeg(c4, c1);
  const backBrg = bearingDeg(c2, c3);
  /** Titik batas pada offset d dari tepi KIRI (fraksi d/W sepanjang sisi) —
   * depan & belakang. Fraksi (bukan jarak absolut) menjamin offset d = W
   * jatuh TEPAT pada pojok kanan overall (c4/c3). */
  const boundaryAt = (d: number): { front: LatLng; back: LatLng } => {
    const t = Math.max(0, Math.min(1, d / input.widthNm));
    return {
      front: t <= 0 ? c1 : t >= 1 ? c4 : upsDirect(c1, normalizeAngle(frontBrg + 180), t * frontLen),
      back: t <= 0 ? c2 : t >= 1 ? c3 : upsDirect(c2, backBrg, t * backLen),
    };
  };
  // kumpulan offset batas: 0, kumulatif lebar strip, W.
  const offsets: number[] = [0];
  for (const plan of stripPlan) offsets.push(offsets[offsets.length - 1] + plan.widthNm);
  const bounds = offsets.map(boundaryAt);

  for (const [i, plan] of stripPlan.entries()) {
    const d0 = bounds[i];
    const d1 = bounds[i + 1];
    const f = input.facilities[plan.facilityIdx];
    const des = `${parent}-${i + 1}`;
    // Polygon: pojok depan-kiri → depan-kanan → belakang-kanan → belakang-kiri
    // (urutan keliling sama dengan corner-point method L-23).
    const corners = [d0.front, d1.front, d1.back, d0.back];
    // Pusat strip = titik tengah geodesik antar batas (untuk pusat pola/CSP).
    const midFront = upsDirect(d0.front, bearingDeg(d0.front, d1.front), distanceNm(d0.front, d1.front) / 2);
    const midBack = upsDirect(d0.back, bearingDeg(d0.back, d1.back), distanceNm(d0.back, d1.back) / 2);
    const center = upsDirect(midFront, bearingDeg(midFront, midBack), distanceNm(midFront, midBack) / 2);
    // CSP = pojok awal (depan-kiri) inset ½S dari DUA sisi pembentuk sudut
    // (sama seperti konstruksi lama — ½S sepanjang fwd + ½S ke dalam lebar).
    const csp = upsDirect(upsDirect(corners[0], fwd, plan.spacingNm / 2), normalizeAngle(fwd + 90), plan.spacingNm / 2);
    subAreas.push({
      designation: des,
      facilityName: f?.name ?? `SRU ${plan.facilityIdx + 1}`,
      center,
      corners,
      csp,
      lengthNm: input.lengthNm,
      widthNm: plan.widthNm,
      trackSpacingNm: plan.spacingNm,
      orientationDegT: fwd,
    });
    if (plan.adjusted) {
      notes.push(`Sub-area ${des} (${f?.name ?? 'SRU'}): S efektif ${plan.spacingNm.toFixed(1)} NM — penyesuaian otomatis agar lebar terbagi habis (L-13).`);
    }
  }

  return { subAreas, perFacility, warnings, notes, complete: leftover <= 0.01 && subAreas.length > 0 };
}
