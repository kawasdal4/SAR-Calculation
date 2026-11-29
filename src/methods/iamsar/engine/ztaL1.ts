/**
 * ENGINE Zta (L-1) IAMSAR — total available search effort, 5 sub-area.
 *
 * Rumus PERSIS form (hlm 387) & instruksi L-2, memakai engine podEffort yang
 * sudah terevaluasi (uji tests/methods/iamsarPodEffort.test.ts):
 *  - baris 6: T = 85% × lesser(endurance, daylight) — computeSearchEnduranceH;
 *  - baris 12: W = Wu × fw × fv × ff (fv pesawat saja — kolom tanpa fv = 1),
 *    DIBULATKAN 1 desimal SEBELUM dipakai menghitung Z (aturan pembulatan
 *    contoh kerja Appendix Q: P-3 W 5.1×0.9 = 4.59 → 4.6; Z = 200×3.4×4.6 =
 *    3128; Zta = 2065.5 + 3128 = 5193.5 NM²);
 *  - baris 13: Z = V × T × W;
 *  - baris 14: Zta = ΣZ seluruh kolom terisi (GLOBAL — termasuk kolom 6+ pada
 *    continuation sheet; addendum §1.1 — subtotal per lembar hanya informatif);
 *  - baris 15: SR baca-balik dari H.3 Datum worksheet (null bila datum kosong).
 *  - baris 16: SR > 4 → Widely diverging datums worksheet (peringatan/arah).
 * Kolom jumlah bebas (lembar L-1 = 5 kolom per halaman; assembler mengirim
 * seluruh kolom terisi dari semua lembar); kolom tanpa isian diabaikan dari Zta.
 *
 * INTEGRASI ETA ON-SCENE & DAYLIGHT HOURS REMAINING (master prompt §7/§8 +
 * ADDENDUM ZTA §2/§3/§4):
 *  - ETA on-scene per fasilitat = waktu keberangkatan + transit SATU ARAH
 *    (input transitGoHours; BUKAN total transit pergi+kembali) — atau input
 *    langsung etaH (jam desimal; nilai ≥ 24 berarti kedatangan hari berikut).
 *  - Sunset = modul sunset.ts (NOAA) dihitung per fasilitas untuk TANGGAL
 *    KEDATANGAN LOKAL (addendum §3.1: bila ETA jatuh pada tanggal kalender
 *    yang berbeda dari Datum Time, sunset memakai tanggal kedatangan) —
 *    engine menerima hasil jadi (sunsetH tanggal kedatangan) agar fungsi
 *    murni dan sumber sunset tetap satu (worksheet hulu).
 *  - Daylight hours remaining = Sunset(tanggal kedatangan) − ETA (jam hari
 *    itu, etaH % 24), dibatasi ≥ 0; bila ETA ≥ sunset → daylight 0,
 *    T untuk daylight visual search = 0, Z = 0, dan peringatan muncul —
 *    KEPUTUSAN Night Search tetap pada planner (addendum §4.1 — sistem
 *    TIDAK pernah otomatis memakai formula daylight untuk pencarian malam).
 *  - Nilai manual pada baris 5 (daylight) SELALU menang atas derivasi (b.2).
 */
import {
  computeCorrectedSweepWidthZta,
  computeSearchEffortNm2,
  computeSearchEnduranceH,
  computeTotalAvailableEffortNm2,
} from '@/methods/iamsar/podEffort';
import { resolveZtaFactors, type ZtaLookupRequest } from '@/methods/iamsar/ztaLookup';
import { parseHmToMinutes } from '@/methods/iamsar/sunset';

export interface IamsarZtaColumnInput {
  /** baris 1 — designation (teks). */
  designation: string;
  /** baris 2 — search facility (teks). */
  facility: string;
  /** baris 3 — V (kts). */
  v: string;
  /** baris 4 — on-scene endurance (jam). */
  endurance: string;
  /** baris 5 — daylight hours remaining (jam; manual — menang atas derivasi). */
  daylight: string;
  /** baris 7 — search altitude. */
  altitude: string;
  /** baris 8 — Wu (NM). */
  wu: string;
  /** baris 9 — fw atau ft. */
  fw: string;
  /** baris 10 — fv (pesawat saja; kosong = 1). */
  fv: string;
  /** baris 11 — ff (kosong = 1; 0.9 bila signifikan). */
  ff: string;
  /** W final dari worksheet pemilik environment per assignment (maritime WS2 atau Land N-9/N-10). */
  authoritativeSweepWidthNm?: string;
  /** Calculation ID of the single authoritative W source (maritime or land). */
  sweepWidthCalculationId?: string;
  /**
   * LOOKUP OPSIONAL Appendix N (spesifikasi §5.2/§9): isi baris 8/9/10 yang
   * KOSONG dari Table N-4/N-5/N-6/N-9 + N-7/N-10/N-8. Nilai manual pada kolom
   * SELALU menang (tidak ada overwrite diam-diam); sumber tercatat untuk
   * provenance.
   */
  lookup?: ZtaLookupRequest;
  /** Waktu keberangkatan menuju area pencarian "HH:MM" (opsional). */
  depTime?: string;
  /** Transit SATU ARAH menuju area (jam desimal; opsional — bukan total transit). */
  transitGoHours?: string;
  /** ETA on-scene manual (jam desimal; opsional — menang atas dep+transit; ≥ 24 = kedatangan hari berikut). */
  etaH?: string;
  /**
   * Sunset lokal di lokasi pencarian pada TANGGAL KEDATANGAN fasilitas
   * (jam desimal; assembler menghitung per fasilitas via modul sunset NOAA —
   * addendum §3.1 pergantian tanggal kedatangan).
   */
  sunsetH?: string;
  /**
   * Derivasi dari lembar Alokasi Aset (OSE/V/transit/dep) untuk kolom ini —
   * dipakai HANYA untuk baris yang kosong (manual menang, aturan b.2).
   */
  allocation?: IamsarZtaAllocationDerivation;
}

export interface IamsarZtaInput {
  columns: IamsarZtaColumnInput[];
  /** Satuan ketinggian baris 7 (keputusan operator). */
  unit: 'metres' | 'feet' | '';
}

/**
 * Derivasi SATU lembar Alokasi Aset (Air/Sea Asset Allocation) untuk kolom
 * fasilitas ini — single source of truth OSE (master prompt §6/§33):
 * OSE = endurance − TSF (TSF = total transit), V = kecepatan cari, transit
 * satu arah (Tr Go) untuk ETA. Diteruskan per Case ID + Asset ID (pencocokan
 * nama fasilitas/sub-area di store assembly); nilai manual pada L-1 SELALU
 * menang (aturan b.2).
 */
export interface IamsarZtaAllocationDerivation {
  /** ID alut pada lembar alokasi — identitas stabil (addendum §1.2). */
  assetId: string;
  /** Nama alut pada lembar alokasi (identity — Asset ID). */
  assetName: string;
  /** Domain lembar alokasi sumber. */
  domain: 'udara' | 'laut';
  /** On-scene endurance (jam) = endurance − TSF; null bila tidak positif. */
  oseH: number | null;
  /** Kecepatan cari (kts) dari lembar alokasi; null bila belum diisi. */
  vKts: number | null;
  /** Transit SATU ARAH menuju area (jam) — Tr Go; null bila belum dihitung. */
  transitGoH: number | null;
  /** Waktu keberangkatan dari lembar alokasi ("HH:MM"; kosong = belum diisi). */
  depTime: string;
  /** Sub-area yang ditugaskan pada lembar alokasi (identitas kedua). */
  assignedSubArea: string;
  /** Tipe alut (SruType) — pemilih platform tabel Appendix N (N-4/N-5/N-6). */
  assetType: string;
  /** S (NM) rencana pencarian alut — fallback kolom S worksheet EA. */
  sweepWidthNm: number | null;
}

export interface IamsarZtaColumnResult {
  /** baris 6 — T. */
  tH: number | null;
  /** baris 12 — W (DIBULATKAN 1 desimal — aturan App. Q — nilai dipakai Z). */
  wNm: number | null;
  /** W sebelum pembulatan (transparansi §36). */
  wRawNm: number | null;
  sweepWidthCalculationId: string | null;
  /** baris 13 — Z. */
  zNm2: number | null;
  /**
   * baris 8/9/10 — Wu/fw/fv EFEKTIF (manual ?? lookup Appendix N) — wiring
   * tabel yang tampil di kotak worksheet L-1 (manual tetap menang; null bila
   * keduanya tidak ada — fail-closed, tanpa angka rekaan).
   */
  wuNm: number | null;
  fwNm: number | null;
  fvNm: number | null;
  valid: boolean;
  /** Provenance lookup Appendix N (kosong bila murni manual). */
  lookupSources: string[];
  /** Kegagalan lookup fail-closed (kolom kosong dibiarkan kosong, bukan nol). */
  lookupErrors: string[];
  /** ETA on-scene efektif (jam desimal, bisa ≥ 24 bila lintas hari) — manual atau dep + transit satu arah. */
  etaH: number | null;
  /** ETA berasal dari input manual etaH (bukan dep+transit)? */
  etaManual: boolean;
  /** Jam pada hari kedatangan (etaH % 24) — acuan perbandingan dengan sunset tanggal kedatangan. */
  etaHod: number | null;
  /** Offset hari kedatangan dari tanggal operasi (floor(etaH / 24); 0 = hari sama). */
  etaDayOffset: number | null;
  /** Sunset lokal efektif (jam desimal) — pada tanggal kedatangan fasilitas. */
  sunsetH: number | null;
  /** Daylight hours remaining terpakai (manual menang; else sunset − ETA hari kedatangan ≥ 0). */
  daylightUsedH: number | null;
  /** Daylight hasil derivasi (null bila tidak bisa dihitung / manual menang). */
  daylightDerivedH: number | null;
  /** ETA ≥ sunset — daylight visual search habis (T = 0, Z = 0; keputusan night search pada planner). */
  afterSunset: boolean;
  /** Kedatangan melewati tengah malam (ETA ≥ 24 jam) — sunset dihitung untuk tanggal kedatangan (informasi). */
  crossesMidnight: boolean;
  /** Peringatan validasi kolom ini (master prompt §37 — tanpa angka rekaan). */
  warnings: string[];
  /** Derivasi lembar Alokasi Aset yang tercatat untuk kolom ini (null = tidak ada match). */
  allocation: IamsarZtaAllocationDerivation | null;
  /** Sumber nilai OSE efektif kolom ini (transparansi §36). */
  oseSource: 'manual' | 'allocation' | null;
  /** Sumber nilai V efektif kolom ini. */
  vSource: 'manual' | 'allocation' | null;
  /** Sumber transit satu arah efektif (untuk ETA). */
  transitGoSource: 'manual' | 'allocation' | null;
}

export interface IamsarZtaResult {
  columns: IamsarZtaColumnResult[];
  /** baris 14 — Zta. */
  ztaNm2: number | null;
  /** baris 15 — SR baca-balik Datum H.3. */
  sr: number | null;
  /** baris 16 — true bila SR > 4 (arah ke worksheet Widely diverging). */
  srOver4: boolean;
  /** true bila kolom terisi tetapi V/T/W belum lengkap. */
  incomplete: boolean;
  /** Peringatan global rantai (SR, kelengkapan — bukan per kolom). */
  warnings: string[];
}

/** Pembulatan W sebelum Z — aturan contoh kerja Appendix Q (1 desimal). */
export const ZTA_W_ROUND_DECIMALS = 1;

function roundTo(value: number, decimals: number): number {
  const f = 10 ** decimals;
  return Math.round(value * f) / f;
}

const num = (raw: string): number | null => {
  const v = parseFloat(raw.trim());
  return Number.isFinite(v) && v >= 0 ? v : null;
};

/**
 * ETA dari depTime + transit satu arah (jam desimal, tanpa wrap — kedatangan
 * ≥ 24 jam berarti lintas tengah malam; tanggal kedatangan = +floor(eta/24)).
 */
function etaFromDep(depTime: string, transitGoHours: string): { etaH: number | null; crossesMidnight: boolean } {
  const depMin = parseHmToMinutes(depTime ?? '');
  const go = num(transitGoHours ?? '');
  if (depMin === null || go === null) return { etaH: null, crossesMidnight: false };
  const etaMinutes = depMin + go * 60;
  return { etaH: etaMinutes / 60, crossesMidnight: etaMinutes >= 24 * 60 };
}

/** Jam pada hari kedatangan (etaH % 24) — 24.0 tepat → 00:00 hari berikutnya. */
export function etaHourOfDay(etaH: number): number {
  const hod = etaH % 24;
  return hod < 0 ? hod + 24 : hod;
}

/** Offset hari kedatangan dari tanggal operasi/acuan (floor(etaH / 24)). */
export function etaDayOffsetOf(etaH: number): number {
  return Math.floor(etaH / 24);
}

export interface ZtaColumnEtaResolved {
  /** ETA efektif (jam desimal; bisa ≥ 24 = lintas hari). */
  etaH: number | null;
  /** ETA manual (bukan dep + transit)? */
  etaManual: boolean;
  /** Sumber transit satu arah. */
  transitGoSource: 'manual' | 'allocation' | null;
}

/**
 * Resolusi ETA SATU kolom (sumber tunggal dipakai identik assembler store
 * — untuk memilih tanggal sunset kedatangan — dan engine, sehingga nilai
 * tidak bisa berbeda antara panel/sunset dan perhitungan T — addendum §2.2).
 * Precedensi: input manual etaH > depTime + transitGo (manual > derivasi
 * lembar Alokasi Aset).
 */
export function resolveZtaColumnEta(
  col: Pick<IamsarZtaColumnInput, 'etaH' | 'depTime' | 'transitGoHours' | 'allocation'>,
): ZtaColumnEtaResolved {
  const etaManual = num(col.etaH ?? '');
  const alloc = col.allocation ?? null;
  const depTime = (col.depTime ?? '').trim() || (alloc?.depTime ?? '');
  const transitGoRaw = (col.transitGoHours ?? '').trim();
  const transitGoSource: 'manual' | 'allocation' | null =
    transitGoRaw !== '' ? 'manual' : alloc?.transitGoH != null ? 'allocation' : null;
  const fromDep = etaFromDep(
    depTime,
    transitGoRaw !== '' ? transitGoRaw : alloc?.transitGoH != null ? String(alloc.transitGoH) : '',
  );
  return { etaH: etaManual ?? fromDep.etaH, etaManual: etaManual !== null, transitGoSource };
}

/** Engine Zta — fungsi murni; pembulatan W 1 desimal terdokumentasi (App. Q). */
export function computeIamsarZta(input: IamsarZtaInput, srFromDatum: number | null): IamsarZtaResult {
  const columns: IamsarZtaColumnResult[] = [];
  const efforts: number[] = [];
  let incomplete = false;
  for (const col of input.columns) {
    const alloc = col.allocation ?? null;
    // OSE (§6): manual baris 4 > derivasi lembar Alokasi Aset.
    const vManual = num(col.v);
    const enduranceManual = num(col.endurance);
    const v = vManual ?? (alloc?.vKts ?? null);
    const endurance = enduranceManual ?? (alloc?.oseH ?? null);
    const oseSource: 'manual' | 'allocation' | null =
      enduranceManual !== null ? 'manual' : alloc?.oseH != null ? 'allocation' : null;
    const vSource: 'manual' | 'allocation' | null =
      vManual !== null ? 'manual' : alloc?.vKts != null ? 'allocation' : null;
    const daylightManual = num(col.daylight);
    // Nilai manual PRE-lookup (wu/fw ketikan operator baris 8/9 L-1) — dasar
    // keputusan blok faktor stale (blockLegacy di bawah).
    const wuManual = num(col.wu);
    const fwManual = num(col.fw);
    let wu = num(col.wu);
    let fw = num(col.fw);
    let fv = num(col.fv);
    const ff = num(col.ff);
    // Lookup Appendix N hanya mengisi kolom yang KOSONG (manual selalu menang).
    let lookupSources: string[] = [];
    let lookupErrors: string[] = [];
    if (col.lookup) {
      const res = resolveZtaFactors(col.lookup);
      if (wu === null && res.wuNm !== null) wu = res.wuNm;
      if (fw === null && res.fwNm !== null) fw = res.fwNm;
      if (fv === null && res.fvNm !== null) fv = res.fvNm;
      lookupSources = res.sources;
      lookupErrors = res.errors;
    }
    // ETA on-scene (§7 + addendum §2.2): satu fungsi resolusi bersama dengan
    // assembler store (tanggal sunset kedatangan) — manual etaH > dep +
    // transit satu arah (manual > derivasi lembar alokasi).
    const eta = resolveZtaColumnEta(col);
    const etaH = eta.etaH;
    const etaManual = eta.etaManual;
    const transitGoSource = eta.transitGoSource;
    const crossesMidnight = etaH !== null && etaH >= 24;
    // Jam pada hari kedatangan + offset hari (addendum §3.1 — pergantian
    // tanggal kedatangan dipakai memilih tanggal sunset oleh assembler).
    const etaHod = etaH !== null ? etaHourOfDay(etaH) : null;
    const etaDayOffset = etaH !== null ? etaDayOffsetOf(etaH) : null;
    // Sunset (§8.1): nilai dari modul sunset (worksheet hulu — TANGGAL
    // KEDATANGAN per fasilitas) atau override.
    const sunsetH = num(col.sunsetH ?? '');
    // Daylight (§8 + addendum §3.1/§4): manual baris 5 menang; else Sunset
    // (tanggal kedatangan) − ETA jam hari itu (dibatasi ≥ 0). ETA ≥ sunset →
    // daylight 0, T 0, Z 0 — night search TIDAK otomatis (§4.1 planner).
    let daylightDerivedH: number | null = null;
    const afterSunset = etaHod !== null && sunsetH !== null && etaHod >= sunsetH;
    if (etaHod !== null && sunsetH !== null) {
      daylightDerivedH = Math.max(0, sunsetH - etaHod);
    }
    const daylightUsedH = daylightManual ?? daylightDerivedH;

    // W eksternal HANYA bila benar-benar ada nilainya (ws2.w/land.w ter-
    // publish). String kosong ('') TIDAK dianggap sumber. Aturan dua arah:
    // - kolom TANPA faktor manual r8/r9 → jalur lookup Appendix N jalan
    //   otomatis (permintaan operator: user tidak mencari nilai tabel;
    //   test wiring iamsarZtaLookupWiring);
    // - kolom slot authoritative TERDEFINISI (konteks environment maritime/
    //   land + alokasi) tetapi W belum ter-publish DAN faktor manual r8/r9
    //   masih ada → faktor itu STALE (bisa bawaan environment lama) dan
    //   DIBLOK fail-closed (test lineage iamsarSweepWidthLineage).
    const authRaw = col.authoritativeSweepWidthNm;
    const hasExternalWSource = authRaw !== undefined && (authRaw ?? '').trim() !== '';
    const authSlotPresent = authRaw !== undefined;
    const blockLegacy = authSlotPresent && !hasExternalWSource && (wuManual !== null || fwManual !== null);
    const externalW = num(authRaw ?? '');
    const hasAny = [v, endurance, daylightManual, wu, fw, etaH, sunsetH, externalW].some((x) => x !== null) || hasExternalWSource;
    let t: number | null = null;
    let w: number | null = null;
    let wRaw: number | null = null;
    let z: number | null = null;
    const warnings: string[] = [];
    if (endurance !== null && daylightUsedH !== null) {
      t = computeSearchEnduranceH(endurance, daylightUsedH);
    }
    if (hasExternalWSource && externalW !== null) {
      // A maritime/Land sweep-width worksheet owns all W factors. L-1 only
      // consumes that W and applies the established one-decimal convention.
      wRaw = externalW;
      w = roundTo(externalW, ZTA_W_ROUND_DECIMALS);
    } else if (!blockLegacy && wu !== null && fw !== null) {
      try {
        wRaw = computeCorrectedSweepWidthZta(wu, { fw, fv: fv ?? undefined, ff: ff ?? undefined });
        w = roundTo(wRaw, ZTA_W_ROUND_DECIMALS);
      } catch {
        w = null;
        wRaw = null;
      }
    }
    if (v !== null && t !== null && w !== null) {
      z = computeSearchEffortNm2(v, t, w);
      efforts.push(z);
    } else if (hasAny) {
      incomplete = true;
    }

    // Peringatan validasi (§37/§8.3) — fail-closed, tanpa angka rekaan.
    if (hasAny) {
      if (endurance === null) warnings.push('On-scene endurance (OSE) belum tersedia — dari Air/Sea Asset Allocation worksheet.');
      if (etaH === null) warnings.push('ETA on-scene belum tersedia — waktu keberangkatan + transit satu arah atau input ETA.');
      if (sunsetH === null) warnings.push('Sunset belum dapat dihitung — tanggal operasi, koordinat lokasi pencarian, dan zona waktu diperlukan.');
      else if (daylightManual === null && daylightDerivedH === null) warnings.push('Daylight hours remaining belum tersedia.');
      if (daylightUsedH === null && endurance !== null) warnings.push('Search endurance (T) tidak dapat dihitung tanpa daylight hours remaining.');
      if (crossesMidnight && etaDayOffset !== null) {
        warnings.push(
          `Kedatangan melewati tengah malam (+${etaDayOffset} hari) — sunset dihitung untuk tanggal kedatangan lokal (addendum §3.1); keputusan Night Search tetap pada planner.`,
        );
      }
      if (afterSunset) warnings.push('ETA on-scene sama dengan atau lebih lambat dari sunset — daylight hours remaining = 0; search endurance daylight visual search = 0, Z = 0. Tentukan rencana Night Search (keputusan planner — formula daylight tidak dipakai untuk pencarian malam).');
      if (v === null && (endurance !== null || wu !== null)) warnings.push('Search facility speed (V) belum tersedia.');
      if (!hasExternalWSource && wu === null && (v !== null || endurance !== null)) warnings.push('Corrected Sweep Width source belum dipilih untuk assignment ini.');
      if (hasExternalWSource && w === null) warnings.push('Corrected Sweep Width W belum diterima dari worksheet pemilik environment assignment ini.');
      if (blockLegacy) warnings.push('Faktor W lama (baris 8-11) diblok — environment assignment berubah dan worksheet pemilik W belum mem-publish hasil baru; lengkapi worksheet itu atau hapus faktor manual.');
      if (!hasExternalWSource && fw === null && wu !== null) warnings.push('Correction factor belum dapat ditentukan pada worksheet sweep width yang berwenang.');
    }
    for (const err of lookupErrors) warnings.push(err);

    columns.push({
      tH: t,
      wNm: w,
      wRawNm: wRaw,
      sweepWidthCalculationId: col.sweepWidthCalculationId || null,
      zNm2: z,
      // Baris 8/9/10 efektif (manual ?? lookup) — tampil di kotak worksheet.
      wuNm: wu,
      fwNm: fw,
      fvNm: fv,
      valid: z !== null,
      lookupSources,
      lookupErrors,
      etaH,
      etaManual,
      etaHod,
      etaDayOffset,
      sunsetH,
      daylightUsedH,
      daylightDerivedH,
      afterSunset,
      crossesMidnight,
      warnings,
      allocation: alloc,
      oseSource,
      vSource,
      transitGoSource,
    });
  }
  const zta = efforts.length ? computeTotalAvailableEffortNm2(efforts) : null;

  // Peringatan global.
  const warnings: string[] = [];
  if (srFromDatum !== null && srFromDatum > 4) {
    warnings.push('Separation ratio (SR) > 4 — arahkan planner ke Widely diverging datums worksheet (L-4); keputusan jalur a/b tetap pada planner.');
  }
  if (incomplete) {
    warnings.push('Ada kolom fasilitas yang terisi tetapi V/T/W belum lengkap — Z belum masuk Zta.');
  }

  return {
    columns,
    ztaNm2: zta,
    sr: srFromDatum,
    srOver4: srFromDatum !== null && srFromDatum > 4,
    incomplete,
    warnings,
  };
}
