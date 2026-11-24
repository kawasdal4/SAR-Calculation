/**
 * ENGINE TWC (K-22) IAMSAR — total water current, dua jalur yang TIDAK boleh
 * dijumlahkan bersamaan (instruksi K-23..K-25):
 *  - Jalur OBSERVED (part A): set/drift pengamatan (A.2) + TWCe (A.3).
 *  - Jalur COMPUTED (part B): jumlah vektor komponen TC (B.1b), SC (B.2b),
 *    WC (B.3a — dari worksheet WC), OWC (B.4b) → B.5; TWCe = √Σe² → B.6
 *    (rumus tercetak pada form: TWCe = √(TCe²+SCe²+WCe²+OWCe²)).
 *  - Pemilihan jalur = KEPUTUSAN OPERATOR ('twc.path'), bukan pilihan diam-
 *    diam; hasil jalur terpilih menuang ke D.1/D.2 Datum worksheet.
 *
 * Vektor dijumlahkan PER KOMPONEN (addVectors); tanpa pembulatan rantai.
 * Komponen tanpa vektor lengkap (dir+spd) diabaikan dari jumlah; error
 * komponen yang kosong dihitung 0 pada TWCe (dicatat di note form).
 */
import { addVectors, normalizeAngle, type Vector } from '@/lib/sar/geo';

export type IamsarTwcPath = 'observed' | 'computed';

export interface IamsarTwcVectorInput {
  /** arah set/drift (°T) — kosong bila komponen tidak dipakai. */
  dir: string;
  /** laju (kts). */
  spd: string;
  /** probable error komponen (kts) — kosong = 0 pada TWCe. */
  err: string;
}

export interface IamsarTwcInput {
  /** Keputusan operator: jalur menuang ke Datum D. */
  path: IamsarTwcPath | '';
  /** A.2/A.3 — jalur observed. */
  observed: IamsarTwcVectorInput;
  /** Komponen computed: B.1b (TC), B.2b (SC), B.3a (WC), B.4b (OWC). */
  components: IamsarTwcVectorInput[];
  /**
   * GUARD COASTAL (instruksi K-23/K-24, spesifikasi klasifikasi §4.1):
   * sea current dari atlas seasonal/pilot chart tidak otomatis layak di
   * perairan pesisir — daratan besar < 25 NM dan kedalaman < 300 ft
   * (100 m / 50 fathoms) wajib data lokal/regional/model tervalidasi;
   * bila tidak ada, kosongkan komponen sea current dan gunakan TC + WC.
   */
  coastal?: {
    distanceFromLandNm?: number | null;
    depthFt?: number | null;
    seaCurrentSource?: 'model_atlas_seasonal' | 'local_validated' | '';
  };
}

export interface IamsarTwcVectorValue {
  dirDegT: number;
  speedKts: number;
  errorKts: number;
}

export interface IamsarTwcResult {
  observed: IamsarTwcVectorValue | null;
  /** B.5/B.6 — hasil jalur computed (null bila tidak ada komponen lengkap). */
  computed: IamsarTwcVectorValue | null;
  /** Jalur terpilih sesuai keputusan operator (fallback otomatis terdokumentasi). */
  selectedPath: IamsarTwcPath | null;
  /** Nilai yang menuang ke Datum D.1/D.2 (null bila belum ada). */
  selected: IamsarTwcVectorValue | null;
  /** Guard/warning (coastal waters, dst.) — tidak pernah kosong diam-diam. */
  warnings: string[];
  /** Aksi yang disarankan guard: 'exclude-sc-or-use-local-validated' | null. */
  seaCurrentAdvisory: 'exclude-sc-or-use-local-validated' | null;
}

const num = (raw: string): number | null => {
  const v = parseFloat(raw.trim());
  return Number.isFinite(v) ? v : null;
};

function vectorOf(v: IamsarTwcVectorInput): IamsarTwcVectorValue | null {
  const dir = num(v.dir);
  const spd = num(v.spd);
  if (dir === null || spd === null) return null;
  const err = num(v.err) ?? 0;
  return { dirDegT: dir, speedKts: spd, errorKts: err < 0 ? 0 : err };
}

/** Engine TWC — fungsi murni. */
export function computeIamsarTwc(input: IamsarTwcInput): IamsarTwcResult {
  const observed = vectorOf(input.observed);
  const vectors: Vector[] = [];
  let errSq = 0;
  let anyComponent = false;
  for (const comp of input.components) {
    const value = vectorOf(comp);
    if (!value) continue;
    anyComponent = true;
    vectors.push({ dir: value.dirDegT, mag: value.speedKts });
    errSq += value.errorKts * value.errorKts;
  }
  const sum = anyComponent ? addVectors(...vectors) : null;
  const computed = sum
    ? {
        dirDegT: normalizeAngle(sum.dir),
        speedKts: sum.mag,
        errorKts: Math.sqrt(errSq),
      }
    : null;

  let selectedPath: IamsarTwcPath | null = null;
  if (input.path === 'observed' || input.path === 'computed') {
    selectedPath = input.path;
  } else if (computed) {
    selectedPath = 'computed'; // fallback terdokumentasi: jalur computed bila ada
  } else if (observed) {
    selectedPath = 'observed';
  }
  const selected =
    selectedPath === 'computed' ? computed : selectedPath === 'observed' ? observed : null;

  // GUARD COASTAL (K-23/K-24): komponen sea current (indeks 1) di perairan
  // pesisir hanya bila sumber data lokal tervalidasi; selain itu disarankan
  // kosongkan SC dan gunakan TC + WC.
  const warnings: string[] = [];
  let seaCurrentAdvisory: IamsarTwcResult['seaCurrentAdvisory'] = null;
  const coastal = input.coastal;
  const hasSeaCurrent = Boolean(vectorOf(input.components[1] ?? { dir: '', spd: '', err: '' }));
  if (coastal && hasSeaCurrent) {
    const dist = coastal.distanceFromLandNm ?? null;
    const depth = coastal.depthFt ?? null;
    const nearCoast = dist !== null && dist < 25;
    const shallow = depth !== null && depth < 300;
    if (nearCoast && shallow) {
      if (coastal.seaCurrentSource === 'local_validated') {
        warnings.push(
          'Coastal waters (<25 NM daratan, <300 ft kedalaman): sea current bersumber data lokal tervalidasi — pastikan referensi sesuai posisi & waktu (K-23/K-24).',
        );
      } else {
        warnings.push(
          'GUARD COASTAL: sea current dari atlas seasonal/pilot chart tidak otomatis layak di perairan pesisir (daratan < 25 NM dan kedalaman < 300 ft) — gunakan data lokal/regional/model tervalidasi; bila tidak ada, KOSONGKAN komponen sea current (SC) dan gunakan TC + WC (instruksi K-23/K-24).',
        );
        seaCurrentAdvisory = 'exclude-sc-or-use-local-validated';
      }
    }
  }
  return { observed, computed, selectedPath, selected, warnings, seaCurrentAdvisory };
}
