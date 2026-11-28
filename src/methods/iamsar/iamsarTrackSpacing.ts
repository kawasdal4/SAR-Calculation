/**
 * SOLUSI TRACK SPACING (S) DARI REFERENSI IAMSAR MANUAL — tanpa isian manual
 * (permintaan operator: nilai S tidak boleh menyusahkan user; harus dari
 * tabel/kurva/ketentuan IAMSAR, karena worksheet Alokasi Aset membutuhkan S
 * dan jarak transit S go/S back (lembar EST H11/H12) untuk menghitung TSF →
 * OSE, dan hasil OSE diteruskan ke worksheet Zta).
 *
 * RANTAI IAMSAR (Vol II App. N + App. L-7/L-8, rumus worksheet persis):
 *  Wu (Tabel N-4 kapal / N-5 helikopter / N-6 fixed wing — band visibilitas +
 *      baris altitude tabel) × fw (Tabel N-7 — band cuaca) × fv (Tabel N-8
 *      aircraft; kapal = 1.0 per App. L-3 AT-18) = W (Zta baris 12)
 *  So = W / Co  (EA baris 9; Co = Za/Ao — EA baris 8)
 *  S  = nearest assignable  (EA baris 10 — keputusan planner; sistem
 *      MENYEDIAKAN pilihan terhitung, planner cukup memilih).
 *
 * PILIHAN S (semua hasil tabel/kurva — tanpa angka rekaan; fail-closed):
 *  - So → dibulatkan 0,5 NM  : nearest assignable (rekomendasi sistem);
 *  - So → dibulatkan 1 NM    : nearest assignable alternatif;
 *  - So persis               : optimum rantai usaha;
 *  - W                       : S = W ⇔ coverage factor C = W/S = 1,0
 *    (definisi coverage App. L-7 baris 8 / App. N) — bila Co belum dapat
 *    dihitung.
 * Untuk alut udara tanpa altitude: alternatif per baris altitude Tabel
 * N-5/N-6 (500/1000/2000 ft) — satu pilihan memilih altitude + S sekaligus.
 */

import { computeCorrectedSweepWidthNm } from './sweepWidthN';
import {
  classifyZtaLookupRequest,
  resolveZtaFactors,
  type ZtaLookupPlatform,
} from './ztaLookup';

/** Band cuaca N-7 sah dari kunci keputusan zta.weather (paritas iamsarFormState). */
export function parseWeatherBandN7(raw: string | undefined | null): 'calm' | 'moderate' | 'severe' | null {
  const s = (raw ?? '').trim().toLowerCase();
  return s === 'calm' || s === 'moderate' || s === 'severe' ? s : null;
}

/** 1 ft = 0.3048 m — konversi altitude baris tabel N-5/N-6 (ft) ↔ rencana (m). */
export const metersFromFt = (ft: number): number => Math.round(ft * 0.3048);
export const ftFromMeters = (m: number): number => m / 0.3048;

/** Platform tabel App. N dari tipe alut Alokasi Aset — null = fail-closed. */
export function platformOfIamsarAsset(assetType: string): ZtaLookupPlatform | null {
  const t = (assetType ?? '').toLowerCase();
  if (t === 'fixed-wing-aircraft') return 'fixed_wing';
  if (t === 'helicopter') return 'helicopter';
  if (['rescue-vessel', 'patrol-boat', 'rib', 'sea-rider', 'merchant-vessel', 'fishing-vessel'].includes(t)) {
    return 'merchant_vessel';
  }
  return null;
}

const round2 = (v: number): number => Math.round(v * 100) / 100;
const fmtNm = (v: number): string => String(round2(v)).replace('.', ',');

export type IamsarSpacingChoiceKind =
  | 'nearest-assignable-05'
  | 'nearest-assignable-1'
  | 'so-optimal'
  | 'w-coverage-one';

/** Satu pilihan S terhitung — value store numerik, label siap tampil. */
export interface IamsarSpacingChoice {
  valueNm: number;
  kind: IamsarSpacingChoiceKind;
  label: string;
  reason: string;
  reference: string;
}

/** Alternatif baris altitude Tabel N-5/N-6 untuk alut udara tanpa altitude. */
export interface IamsarAltitudeSpacingOption {
  altitudeFt: 500 | 1000 | 2000;
  altitudeM: number;
  wNm: number | null;
  soNm: number | null;
  recommendedNm: number | null;
  sources: string[];
}

export interface IamsarTrackSpacingFacilityInput {
  facilityId: string;
  name: string;
  domain: 'udara' | 'laut';
  /** SruType lembar Alokasi Aset ('helicopter', 'fixed-wing-aircraft', …). */
  assetType: string;
  /** V cari (kt) — memilih band kecepatan Tabel N-8 (aircraft). */
  searchSpeedKts: number;
  /** Altitude cari (ft) — plan.searchAltitudeM→ft atau Zta baris 7. */
  altitudeFt: number | null;
  /** Co = Za/Ao (EA baris 8) — null bila EA belum lengkap. */
  coNm: number | null;
  /** W authoritative (Zta baris 12 kolom fasilitas — pembulatan App. Q). */
  authoritativeWNm: number | null;
  /** Kolom EA fasilitas (1..5) — tujuan penulisan ea.cN.s. */
  eaColumn: number;
  currentSNm: number | null;
}

export interface IamsarTrackSpacingEnv {
  /** Teks objek pencarian gabungan (id.searchObject + lw.entry). */
  objectText: string;
  /** Visibilitas aktual NM (zta.visNm) — null → fail-closed tanpa lookup. */
  visibilityNm: number | null;
  /** Band cuaca N-7 (zta.weather) — null → konvensi 'calm' terdokumentasi. */
  weatherBand: 'calm' | 'moderate' | 'severe' | null;
}

export interface IamsarTrackSpacingFacility {
  facilityId: string;
  name: string;
  domain: 'udara' | 'laut';
  eaColumn: number;
  currentSNm: number | null;
  wuNm: number | null;
  fwNm: number | null;
  fvNm: number | null;
  wNm: number | null;
  /** true = W memakai Zta baris 12 (authoritative), bukan lookup lokal. */
  wFromZta: boolean;
  soNm: number | null;
  coNm: number | null;
  /** Alut udara tanpa altitude & tanpa W authoritative — perlu pilihan altitude. */
  needsAltitude: boolean;
  altitudeAlternatives: IamsarAltitudeSpacingOption[];
  choices: IamsarSpacingChoice[];
  recommendedNm: number | null;
  sources: string[];
  errors: string[];
}

const AIR_ALTITUDE_BANDS_FT = [500, 1000, 2000] as const;

interface WLookupOutcome {
  wuNm: number | null;
  fwNm: number | null;
  fvNm: number | null;
  wNm: number | null;
  sources: string[];
  errors: string[];
}

/** Lookup satu kombinasi (App. N) → W = Wu × fw × fv — fail-closed. */
function lookupWOnce(
  env: IamsarTrackSpacingEnv,
  input: IamsarTrackSpacingFacilityInput,
  altitudeFt: number | null,
): WLookupOutcome {
  const platform = platformOfIamsarAsset(input.assetType);
  if (platform === null) {
    return {
      wuNm: null, fwNm: null, fvNm: null, wNm: null, sources: [],
      errors: [`Platform tabel App. N tidak dikenal dari tipe alut "${input.assetType}" — S tidak dikarang (fail-closed).`],
    };
  }
  const request = classifyZtaLookupRequest({
    facilityText: input.name,
    designationText: '',
    assetType: input.assetType,
    objectText: env.objectText,
    visibilityNm: env.visibilityNm,
    altitudeFt,
    weatherBand: env.weatherBand,
    searchSpeedKts: input.searchSpeedKts > 0 ? input.searchSpeedKts : null,
  });
  if (request === null) {
    return {
      wuNm: null, fwNm: null, fvNm: null, wNm: null, sources: [],
      errors: [
        'Lookup Tabel App. N belum dapat dijalankan — visibilitas (zta.visNm), objek pencarian (id.searchObject / Search Object pada card AI Asisten), atau platform belum dapat ditentukan. S dibiarkan kosong (fail-closed, tanpa angka rekaan).',
      ],
    };
  }
  const factors = resolveZtaFactors(request);
  const wNm = factors.wuNm !== null && factors.fwNm !== null
    ? computeCorrectedSweepWidthNm(factors.wuNm, factors.fwNm, factors.fvNm ?? undefined)
    : null;
  return { ...factors, wNm };
}

/** Susun pilihan S terhitung dari W dan So — tanpa angka rekaan. */
function buildSpacingChoices(
  wNm: number | null,
  soNm: number | null,
  chainReason: string,
): IamsarSpacingChoice[] {
  const reference = 'IAMSAR Vol II — App. N (Tabel Wu/fw/fv) + App. L-7/L-8 baris 8-10 (Co; So = W/Co; S = nearest assignable)';
  const choices: IamsarSpacingChoice[] = [];
  if (soNm !== null && soNm > 0) {
    const half = Math.round(soNm * 2) / 2;
    const one = Math.round(soNm);
    if (half > 0) {
      choices.push({
        valueNm: round2(half), kind: 'nearest-assignable-05',
        label: `${fmtNm(half)} NM — nearest assignable (So dibulatkan 0,5 NM) ★`,
        reason: `${chainReason} So ${fmtNm(soNm)} NM dibulatkan ke 0,5 NM terdekat = ${fmtNm(half)} NM (baris 10 "nearest assignable").`,
        reference,
      });
    }
    if (one > 0 && one !== half) {
      choices.push({
        valueNm: one, kind: 'nearest-assignable-1',
        label: `${fmtNm(one)} NM — nearest assignable (So dibulatkan 1 NM)`,
        reason: `${chainReason} So ${fmtNm(soNm)} NM dibulatkan ke 1 NM terdekat = ${fmtNm(one)} NM (baris 10 "nearest assignable").`,
        reference,
      });
    }
    const soExact = round2(soNm);
    if (soExact !== half && soExact !== one) {
      choices.push({
        valueNm: soExact, kind: 'so-optimal',
        label: `${fmtNm(soExact)} NM — So optimum (persis)`,
        reason: `${chainReason} So = W/Co persis = ${fmtNm(soExact)} NM (baris 9).`,
        reference,
      });
    }
  } else if (wNm !== null && wNm > 0) {
    choices.push({
      valueNm: round2(wNm), kind: 'w-coverage-one',
      label: `${fmtNm(wNm)} NM — S = W (coverage factor 1,0)`,
      reason: `${chainReason} Co belum dapat dihitung (EA baris 8 belum lengkap) — pilihan konservatif S = W ⇔ coverage factor C = W/S = 1,0.`,
      reference,
    });
  }
  return choices;
}

function recommendOf(choices: IamsarSpacingChoice[]): number | null {
  const preferred = choices.find((c) => c.kind === 'nearest-assignable-05')
    ?? choices.find((c) => c.kind === 'so-optimal')
    ?? choices.find((c) => c.kind === 'w-coverage-one');
  return preferred?.valueNm ?? null;
}

/**
 * Rantai S satu fasilitas — MURNI (tanpa efek samping). W authoritative Zta
 * baris 12 menang atas lookup lokal (paritas engine: manual/authoritative
 * menang, engine hanya mengisi kekosongan); So butuh Co dari EA baris 8.
 */
export function resolveIamsarTrackSpacingFacility(
  env: IamsarTrackSpacingEnv,
  input: IamsarTrackSpacingFacilityInput,
): IamsarTrackSpacingFacility {
  const sources: string[] = [];
  const errors: string[] = [];
  let wuNm: number | null = null;
  let fwNm: number | null = null;
  let fvNm: number | null = null;
  let wNm: number | null = null;
  let wFromZta = false;
  let needsAltitude = false;
  const altitudeAlternatives: IamsarAltitudeSpacingOption[] = [];

  if (input.authoritativeWNm !== null && input.authoritativeWNm > 0) {
    wNm = input.authoritativeWNm;
    wFromZta = true;
    sources.push(`W = ${fmtNm(wNm)} NM — worksheet Zta baris 12 kolom ${input.eaColumn} (authoritative).`);
  } else {
    const lookup = lookupWOnce(env, input, input.altitudeFt);
    wuNm = lookup.wuNm;
    fwNm = lookup.fwNm;
    fvNm = lookup.fvNm;
    wNm = lookup.wNm;
    sources.push(...lookup.sources);
    errors.push(...lookup.errors);
    if (input.domain === 'udara' && input.altitudeFt === null && lookup.errors.some((e) => e.includes('Altitude'))) {
      needsAltitude = true;
      // Alternatif per baris altitude Tabel N-5/N-6 (500/1000/2000 ft) —
      // satu pilihan memilih altitude + S sekaligus (tanpa tebak-tebakan).
      for (const band of AIR_ALTITUDE_BANDS_FT) {
        const alt = lookupWOnce(env, input, band);
        const soAlt = alt.wNm !== null && input.coNm !== null && input.coNm > 0 ? alt.wNm / input.coNm : null;
        altitudeAlternatives.push({
          altitudeFt: band,
          altitudeM: metersFromFt(band),
          wNm: alt.wNm,
          soNm: soAlt,
          recommendedNm: recommendOf(buildSpacingChoices(alt.wNm, soAlt, describeChain(alt))),
          sources: alt.sources,
        });
      }
    }
  }

  const coNm = input.coNm !== null && input.coNm > 0 ? input.coNm : null;
  const soNm = wNm !== null && wNm > 0 && coNm !== null ? wNm / coNm : null;
  const chain = describeChain({ wuNm, fwNm, fvNm, wNm, sources: wFromZta ? sources : [] });
  const choices = wNm !== null && wNm > 0 ? buildSpacingChoices(wNm, soNm, chain) : [];
  if (wFromZta && soNm === null && coNm === null) {
    errors.push('Co (EA baris 8) belum lengkap — So belum dapat dihitung; pilihan S = W (coverage 1,0) disediakan bila W ada.');
  }
  return {
    facilityId: input.facilityId,
    name: input.name,
    domain: input.domain,
    eaColumn: input.eaColumn,
    currentSNm: input.currentSNm,
    wuNm,
    fwNm,
    fvNm,
    wNm,
    wFromZta,
    soNm,
    coNm,
    needsAltitude,
    altitudeAlternatives,
    choices,
    recommendedNm: recommendOf(choices),
    sources,
    errors,
  };
}

/** Teks rantai W untuk alasan/referensi chip — dari sumber yang benar-benar ada. */
function describeChain(o: { wuNm: number | null; fwNm: number | null; fvNm: number | null; wNm: number | null; sources: string[] }): string {
  const parts: string[] = [];
  if (o.wNm === null) return 'Rantai App. N belum lengkap';
  if (o.sources.length > 0) parts.push(o.sources.join(' ; '));
  if (o.wuNm !== null) {
    parts.push(`W = Wu ${fmtNm(o.wuNm)} × fw ${fmtNm(o.fwNm ?? 1)}${o.fvNm !== null ? ` × fv ${fmtNm(o.fvNm)}` : ''} = ${fmtNm(o.wNm)} NM (Zta baris 12)`);
  } else {
    parts.push(`W = ${fmtNm(o.wNm)} NM (Zta baris 12)`);
  }
  return parts.join(' — ');
}

/** Rantai S SEMUA fasilitas — murni; pemanggil yang menulis state. */
export function resolveIamsarTrackSpacing(
  env: IamsarTrackSpacingEnv,
  facilities: IamsarTrackSpacingFacilityInput[],
): IamsarTrackSpacingFacility[] {
  return facilities.map((input) => resolveIamsarTrackSpacingFacility(env, input));
}
