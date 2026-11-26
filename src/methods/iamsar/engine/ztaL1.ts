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
 *  - baris 14: Zta = ΣZ (kolom terisi);
 *  - baris 15: SR baca-balik dari H.3 Datum worksheet (null bila datum kosong).
 *  - baris 16: SR > 4 → Widely diverging datums worksheet (peringatan/arah).
 * Tabel 5 kolom; kolom tanpa isian V diabaikan dari Zta.
 *
 * INTEGRASI ETA ON-SCENE & DAYLIGHT HOURS REMAINING (master prompt §7/§8):
 *  - ETA on-scene per fasilitat = waktu keberangkatan + transit SATU ARAH
 *    (input transitGoHours; BUKAN total transit pergi+kembali) — atau input
 *    langsung etaH (jam desimal).
 *  - Sunset = modul sunset.ts (NOAA) dari tanggal operasi + koordinat lokasi
 *    pencarian + zona waktu — engine menerima hasil jadi (sunsetH) agar fungsi
 *    murni dan sumber sunset tetap satu (worksheet hulu).
 *  - Daylight hours remaining = Sunset − ETA on-scene (dibatasi ≥ 0); bila
 *    ETA ≥ sunset → daylight 0, T untuk daylight visual search = 0, dan
 *    peringatan "kedatangan melewati batas daylight" muncul (fail-closed —
 *    search malam TIDAK otomatis diperlakukan daylight search).
 *  - Nilai manual pada baris 5 (daylight) SELALU menang atas derivasi (b.2).
 *  - Zona waktu/pergantian hari: ETA ≥ 24 jam (melewati tengah malam)
 *    ditandai crossesMidnight — daylight hari yang sama tidak berlaku tanpa
 *    keputusan operator.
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
  /** ETA on-scene manual (jam desimal; opsional — menang atas dep+transit). */
  etaH?: string;
  /** Sunset lokal di lokasi pencarian (jam desimal; dari modul sunset/override). */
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
}

export interface IamsarZtaColumnResult {
  /** baris 6 — T. */
  tH: number | null;
  /** baris 12 — W (DIBULATKAN 1 desimal — aturan App. Q — nilai dipakai Z). */
  wNm: number | null;
  /** W sebelum pembulatan (transparansi §36). */
  wRawNm: number | null;
  /** baris 13 — Z. */
  zNm2: number | null;
  valid: boolean;
  /** Provenance lookup Appendix N (kosong bila murni manual). */
  lookupSources: string[];
  /** Kegagalan lookup fail-closed (kolom kosong dibiarkan kosong, bukan nol). */
  lookupErrors: string[];
  /** ETA on-scene efektif (jam desimal) — manual atau dep + transit satu arah. */
  etaH: number | null;
  /** ETA berasal dari input manual etaH (bukan dep+transit)? */
  etaManual: boolean;
  /** Sunset lokal efektif (jam desimal). */
  sunsetH: number | null;
  /** Daylight hours remaining terpakai (manual menang; else sunset − ETA ≥ 0). */
  daylightUsedH: number | null;
  /** Daylight hasil derivasi (null bila tidak bisa dihitung / manual menang). */
  daylightDerivedH: number | null;
  /** ETA ≥ sunset — daylight visual search habis (T = 0, Z = 0). */
  afterSunset: boolean;
  /** Dep + transit melewati tengah malam (ETA ≥ 24 jam) — daylight hari sama tidak berlaku. */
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

/** ETA dari depTime + transit satu arah (jam desimal, tanpa wrap — deteksi midnight). */
function etaFromDep(depTime: string, transitGoHours: string): { etaH: number | null; crossesMidnight: boolean } {
  const depMin = parseHmToMinutes(depTime ?? '');
  const go = num(transitGoHours ?? '');
  if (depMin === null || go === null) return { etaH: null, crossesMidnight: false };
  const etaMinutes = depMin + go * 60;
  return { etaH: etaMinutes / 60, crossesMidnight: etaMinutes >= 24 * 60 };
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
    // ETA on-scene (§7): manual etaH > dep (panel/manual alokasi) + transit
    // satu arah (manual > derivasi lembar alokasi).
    const etaManual = num(col.etaH ?? '');
    const depTime = (col.depTime ?? '').trim() || (alloc?.depTime ?? '');
    const transitGoRaw = (col.transitGoHours ?? '').trim();
    const transitGoSource: 'manual' | 'allocation' | null =
      transitGoRaw !== '' ? 'manual' : alloc?.transitGoH != null ? 'allocation' : null;
    const fromDep = etaFromDep(
      depTime,
      transitGoRaw !== '' ? transitGoRaw : alloc?.transitGoH != null ? String(alloc.transitGoH) : '',
    );
    const etaH = etaManual ?? fromDep.etaH;
    const crossesMidnight = etaManual === null && fromDep.crossesMidnight;
    // Sunset (§8.1): nilai dari modul sunset (worksheet hulu) atau override.
    const sunsetH = num(col.sunsetH ?? '');
    // Daylight (§8): manual baris 5 menang; else Sunset − ETA (dibatasi ≥ 0).
    // ETA melewati tengah malam → perbandingan dengan sunset hari yang sama
    // tidak sah — daylight TIDAK diturunkan (fail-closed, keputusan operator).
    let daylightDerivedH: number | null = null;
    const afterSunset =
      !crossesMidnight && etaH !== null && sunsetH !== null && etaH >= sunsetH;
    if (etaH !== null && sunsetH !== null && !crossesMidnight) {
      daylightDerivedH = Math.max(0, sunsetH - etaH);
    }
    const daylightUsedH = daylightManual ?? daylightDerivedH;

    const hasAny = [v, endurance, daylightManual, wu, fw, etaH, sunsetH].some((x) => x !== null);
    let t: number | null = null;
    let w: number | null = null;
    let wRaw: number | null = null;
    let z: number | null = null;
    const warnings: string[] = [];
    if (endurance !== null && daylightUsedH !== null) {
      t = computeSearchEnduranceH(endurance, daylightUsedH);
    }
    if (wu !== null && fw !== null) {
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
      if (crossesMidnight) warnings.push('Keberangkatan + transit melewati tengah malam — daylight hari yang sama tidak berlaku (butuh keputusan operator).');
      if (afterSunset) warnings.push('ETA on-scene sama dengan atau lebih lambat dari sunset — daylight hours remaining = 0; search endurance daylight visual search = 0 (search malam tidak otomatis dipakai).');
      if (v === null && (endurance !== null || wu !== null)) warnings.push('Search facility speed (V) belum tersedia.');
      if (wu === null && (v !== null || endurance !== null)) warnings.push('Uncorrected sweep width (Wu) belum dipilih — Table N-4/N-5/N-6 (laut) atau N-9 (darat).');
      if (fw === null && wu !== null) warnings.push('Weather/terrain correction factor belum dapat ditentukan (Table N-7 laut / N-10 darat).');
    }
    for (const err of lookupErrors) warnings.push(err);

    columns.push({
      tH: t,
      wNm: w,
      wRawNm: wRaw,
      zNm2: z,
      valid: z !== null,
      lookupSources,
      lookupErrors,
      etaH,
      etaManual: etaManual !== null,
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
