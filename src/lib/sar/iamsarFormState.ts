/**
 * STORE TERPUSAT FORM IAMSAR (v2, Batch 1) — satu sumber kebenaran nilai
 * untuk rantai worksheet App. K (kunci legacy W1 + kunci baris per form),
 * log override operator TERECATAT, snapshot/staleness hulu→hilir, dan
 * perakitan hasil engine dalam urutan dependency:
 *   ASW → (WC, LW) → TWC → Datum;  AWA → ADW → (TPE A.5);  TPE → Datum H.
 *
 * Pemisahan profil §5b: state IAMSAR mandiri (localStorage
 * `sar.iamsar.forms.v2`) — tidak membaca/mengubah state AusSAR apa pun.
 * File bebas React (diuji bun test); komponen memakai helper load/save.
 *
 * Precedensi nilai (aturan b.2): override operator TERECATAT > hasil engine
 * (field turunan read-only) > input manual. Field turunan TIDAK bisa diubah
 * langsung — hanya lewat worksheet hulu atau override tercatat.
 */
import {
  buildMarineDatumInput,
  IAMSAR_WS1_DEFAULTS,
  parseDegText,
  ws1Staleness,
  type IamsarWs1Inputs,
  type Ws1StaleState,
} from '@/lib/sar/iamsarWs1State';
import { computeMarineDatum, type MarineDatumResult } from '@/methods/iamsar/datum';
import { computeIamsarAsw, type IamsarAswInput, type IamsarAswResult } from '@/methods/iamsar/engine/aswK19';
import { computeIamsarAwa, type IamsarAwaInput, type IamsarAwaResult } from '@/methods/iamsar/engine/awaK10';
import { computeIamsarTwc, type IamsarTwcInput, type IamsarTwcResult } from '@/methods/iamsar/engine/twcK22';
import { computeIamsarWc, iamsarAutoDivergenceDeg, iamsarHemisphereFromLatitude, type IamsarWcResult } from '@/methods/iamsar/engine/wcK26';
import { computeIamsarAdwC, computeIamsarAdwPass, type IamsarAdwCResult, type IamsarAdwPassResult } from '@/methods/iamsar/engine/adwK6';
import { computeIamsarLw, type IamsarLwResult } from '@/methods/iamsar/engine/lwK28';
import { computeIamsarZta, type IamsarZtaAllocationDerivation, type IamsarZtaInput, type IamsarZtaResult } from '@/methods/iamsar/engine/ztaL1';
import { classifyZtaLookupRequest } from '@/methods/iamsar/ztaLookup';
import { formatBasarnasDateMmdd } from '@/methods/aussar/aswTime';
import { computeIamsarWdd, type IamsarWddResult } from '@/methods/iamsar/engine/wddL4';
import { computeIamsarEa, type IamsarEaInput, type IamsarEaResult, type IamsarEaDatumKind } from '@/methods/iamsar/engine/eaL7';
import { computeIamsarEaGeneralized, type IamsarEgInput, type IamsarEgResult } from '@/methods/iamsar/engine/eaL18';
import { computeIamsarEvaluation, type IamsarEvInput, type IamsarEvResult } from '@/methods/iamsar/engine/evL28';
import {
  computeIamsarPoscChain,
  type IamsarChainSearchInput,
  type IamsarPoscChainResult,
} from '@/methods/iamsar/engine/evPoscChain';
import {
  computeIamsarProbMapChain,
  type IamsarProbMapChainInput,
  type IamsarProbMapChainResult,
} from '@/methods/iamsar/engine/probMapChain';
import { computeIamsarMapPrep, type IamsarMapPrepResult } from '@/methods/iamsar/engine/mapPrepM';
import { iamsarProbMapGrid } from '@/methods/iamsar/forms/probMap';
import {
  datumIntervalHoursFromAsw,
  deriveDatumStartPos,
  parseBasarnasDistressText,
} from '@/methods/iamsar/forms/datumAutoFill';
import {
  normalizeZtaSunsetRef,
  resolveZtaFacilityDatum,
  type ZtaDatumPair,
  type ZtaSunsetOverride,
  type ZtaSunsetRef,
} from '@/lib/sar/iamsarZtaDatumRef';
import { resolveZtaColumnEta } from '@/methods/iamsar/engine/ztaL1';
import {
  calculateIamsarSruAsset,
  type IamsarAssetRoute,
} from '@/methods/iamsar/assetAllocation';
import {
  computeAssetPatternGeometry,
  effectivePlanPoints,
  resolveEffectiveTrackSpacing,
  sanitizeAssetPatternPlan,
} from '@/methods/iamsar/assetPattern';
import { type SruAssetInput } from '@/lib/sar/assetAllocation';
import {
  iamsarAssetAllocStorageKey,
  readIamsarAssetAllocPersist,
  type IamsarAssetAllocDomain,
  type IamsarAssetAllocPersist,
} from '@/lib/sar/iamsarAssetAllocStore';
import { iamsarLandWStoreKey, iamsarWs2MetaStoreKey, iamsarWs2WStoreKey } from '@/lib/sar/iamsarWs2State';

// ============================================================================
// State & persistensi
// ============================================================================

export interface IamsarOverrideRecord {
  /** Kunci nilai (input) atau id field (computed) yang dioverride. */
  key: string;
  value: string;
  reason: string;
  at: number;
}

export interface IamsarFormStore {
  /** Nilai mentah: kunci legacy W1 + kunci baris per form (lihat konstanta). */
  values: Record<string, string>;
  /** Override operator TERECATAT (aturan b.2) — dibaca oleh semua resolver. */
  overrides: IamsarOverrideRecord[];
  /** Snapshot per form: kunci proyeksi saat disahkan (staleness). */
  snapshots: Record<string, string>;
  /**
   * PROVENANCE ISIAN (spesifikasi panduan §13 — setiap nilai punya sumber):
   * storeKey → ISO waktu field diisi AI asisten dari analisis soal kasus.
   * Kosong/tidak ada = isian manual user. Suntingan manual MENGHAPUS tanda
   * ini (manual menang, tanpa overwrite diam-diam).
   */
  aiFilled?: Record<string, string>;
  /**
   * KONDISI AWAL BERSIH (permintaan operator): true HANYA pada store baru
   * yang belum disentuh siapa pun (login baru / "Bersihkan Semua"). Saat
   * pristine, overlay worksheet asli TIDAK menggambar derivasi resolver,
   * hasil engine, maupun lingkaran "circle one" — kotak berisi apa yang
   * ada di store saja ('0' angka / '-' teks). SUNTINGAN PERTAMA (manual,
   * AI, atau Load Case) membalik flag ini ke false → perilaku normal.
   */
  pristine?: boolean;
}

export const IAMSAR_FORMS_STORAGE_KEY = 'sar.iamsar.forms.v2';

/** Kunci legacy W1 (worksheet Datum K-13/K-14) — tidak berubah dari R1. */
export const IAMSAR_W1_KEYS = Object.keys(IAMSAR_WS1_DEFAULTS) as Array<keyof IamsarWs1Inputs>;

/**
 * Kunci DATA KASUS legacy W1 yang TIDAK boleh di-seed dengan contoh kerja
 * App. Q (37-10N / 065-45W / 18.75 jam — nilai IAMSAR_WS1_DEFAULTS): posisi
 * awal, drift interval, TWC/LW (data terukur), dan TPE (punya default
 * panduan K-31 terpisah di buildDatumEngineInput). Contoh kerja hanya untuk
 * tampilan panel legacy (IamsarDatumWorksheet v1) & fixture uji — store
 * terpusat mulai KOSONG supaya guard anti-rekaan berlaku dan derivasi
 * otomatis Datum (permintaan operator: A.3 = hasil ADW B.14, B.2 = Total
 * hours ASW) tidak tertimpa nilai rekaan (MAP-02).
 * aswdVeKts TETAP 0.3 — default instruksi K-20 (0.3/0.5 kt), bukan contoh kasus.
 */
const IAMSAR_STORE_DATA_CASE_EMPTY_KEYS: ReadonlyArray<keyof IamsarWs1Inputs> = [
  'lat',
  'lng',
  'intervalHours',
  'twcDir',
  'twcSpeed',
  'twcError',
  'lwLeftDir',
  'lwLeftSpeed',
  'lwRightDir',
  'lwRightSpeed',
  'lwError',
  'fixErrorNm',
  'drRatePct',
  'drDistanceNm',
  'facilityFixErrorNm',
];

/**
 * KETENTUAN LAMA DIPULIHKAN (permintaan operator: "jangan di-'-' kan —
 * nilai default muncul saat soal kasus di ekstraksi, jangan statis"):
 * kunci identitas id.* TIDAK di-seed apa pun — store kondisi bersih kosong.
 * Overlay kondisi bersih (store pristine) menyembunyikan derivasi resolver
 * ('01', tanggal hari ini, "Search plan A", seed planner) sehingga worksheet
 * pasca-login tetap bersih; begitu kasus diekstraksi/disentuh (pristine
 * false) ketentuan derivasi lama kembali berlaku. Aturan b.2 tetap: ketikan
 * operator/AI menimpa; kotak yang DIKOSONGKAN kembali memicu derivasi.
 */

/** Nilai store awal: bentuk kunci legacy W1 dengan data kasus KOSONG. */
function storeValuesFromDefaults(): Record<string, string> {
  const values: Record<string, string> = { ...IAMSAR_WS1_DEFAULTS };
  for (const key of IAMSAR_STORE_DATA_CASE_EMPTY_KEYS) values[key] = '';
  // ASWDVe bukan data kasus — kondisi bersih = '0' (permintaan operator:
  // angka kosong ditampilkan 0, bukan contoh instruksi 0.3).
  values.aswdVeKts = '0';
  // Worksheet Datum A.1 — Type of position: default "LKP" TERLINGKARI
  // (permintaan operator "lingkari point A.1 Last Known Position Estimated
  // secara default (editable)"). Ketikan/keputusan operator (dt.a1 = EIP/PD)
  // selalu menang — lingkaran pindah mengikuti nilai store; aturan b.2.
  values['dt.a1'] = 'LKP';
  return values;
}

/**
 * Kunci identitas yang pernah di-seed '-' oleh kondisi bersih versi lama
 * (sudah dicabut — ketentuan derivasi dipulihkan): nilai tersimpan yang
 * PERSIS '-' dianggap seed, BUKAN ketikan operator → dibuang saat memuat
 * supaya store lama otomatis kembali ke ketentuan derivasi.
 */
const IAMSAR_LEGACY_DASH_SEED_KEYS: ReadonlySet<string> = new Set([
  'id.caseTitle',
  'id.caseNumber',
  'id.date',
  'id.planner',
  'id.searchObject',
  'id.dateTime',
  'id.datumNumber',
  'id.searchPlan',
]);

/**
 * Gabungkan nilai tersimpan (v2 / migrasi v1) di atas seed kosong — kunci
 * data kasus yang nilainya PERSIS contoh kerja App. Q dianggap BELUM diisi
 * (store lama ter-seed defaults, bukan ketikan operator) → dibuang supaya
 * guard anti-rekaan + derivasi otomatis Datum berlaku pada kasus lama.
 */
function mergeStoredValues(stored: Record<string, string> | undefined): Record<string, string> {
  const values = storeValuesFromDefaults();
  if (!stored) return values;
  const emptyKeys = IAMSAR_STORE_DATA_CASE_EMPTY_KEYS as ReadonlyArray<string>;
  for (const [key, val] of Object.entries(stored)) {
    if (val === undefined) continue;
    // Seed '-' versi lama pada kunci identitas = belum diisi → kembali kosong
    // (ketentuan derivasi '01'/tanggal/planner berlaku lagi).
    if (IAMSAR_LEGACY_DASH_SEED_KEYS.has(key) && val === '-') continue;
    const untouchedExample =
      emptyKeys.includes(key) && val === String(IAMSAR_WS1_DEFAULTS[key as keyof IamsarWs1Inputs] ?? '');
    if (!untouchedExample) values[key] = val;
  }
  return values;
}

/** Nilai default store: legacy W1 (data kasus kosong) + kunci baris kosong. */
export function defaultIamsarFormStore(): IamsarFormStore {
  return { values: storeValuesFromDefaults(), overrides: [], snapshots: {}, aiFilled: {}, pristine: true };
}

/**
 * Suntingan pertama (manual, AI, atau Load Case) membalik kondisi bersih →
 * perilaku normal: derivasi resolver, hasil engine, dan lingkaran kembali
 * digambar overlay. Panggil di SETIAP jalur penulisan nilai ke store.
 */
export function withIamsarStoreEdited(store: IamsarFormStore): IamsarFormStore {
  return store.pristine === false ? store : { ...store, pristine: false };
}

/** Nilai terhitung "belum diisi" pada store bersih: kosong, '-', atau nol murni. */
function isCleanSeedValue(val: string): boolean {
  const t = val.trim();
  return t === '' || t === '-' || /^0(\.0+)?$/.test(t);
}

export function loadIamsarFormStore(): IamsarFormStore {
  if (typeof window === 'undefined') return defaultIamsarFormStore();
  try {
    const raw = window.localStorage.getItem(IAMSAR_FORMS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<IamsarFormStore>;
      return {
        values: mergeStoredValues(parsed.values ?? {}),
        overrides: Array.isArray(parsed.overrides) ? parsed.overrides : [],
        snapshots: parsed.snapshots ?? {},
        aiFilled: parsed.aiFilled ?? {},
        pristine: parsed.pristine === true,
      };
    }
    // migrasi satu arah dari store W1 lama (nilai hulu tetap ada) — kunci
    // data kasus yang masih contoh kerja App. Q dibuang (belum diisi).
    const old = window.localStorage.getItem('sar.iamsar.ws1.v1');
    if (old) {
      const legacy = JSON.parse(old) as { inputs?: IamsarWs1Inputs };
      if (legacy.inputs) {
        // Panel legacy kondisi bersih menulis '0'/'-' (bukan ketikan operator)
        // — jangan diimpor sebagai data kasus.
        const emptyKeys = IAMSAR_STORE_DATA_CASE_EMPTY_KEYS as ReadonlyArray<keyof IamsarWs1Inputs>;
        const inputs = { ...legacy.inputs };
        for (const key of emptyKeys) {
          if (isCleanSeedValue(String(inputs[key] ?? ''))) delete inputs[key];
        }
        return {
          ...defaultIamsarFormStore(),
          values: mergeStoredValues(inputs as unknown as Record<string, string>),
        };
      }
    }
  } catch {
    /* state korup → default */
  }
  return defaultIamsarFormStore();
}

export function saveIamsarFormStore(store: IamsarFormStore): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(IAMSAR_FORMS_STORAGE_KEY, JSON.stringify(store));
    // Beri tahu konsumen lintas-tab (media peta/UPS) bahwa store berubah —
    // tanpa ini peta di tab non-form tetap menampilkan overlay lama.
    window.dispatchEvent(new CustomEvent('sar:iamsar-store-changed'));
  } catch {
    /* kuota penuh → biarkan (state tetap di memori) */
  }
}

// ============================================================================
// Kondisi bersih — setelah login & tombol "Bersihkan Semua" (permintaan
// operator): SELURUH worksheet profil IAMSAR kembali bersih, angka = '0',
// teks = '-', tanpa lingkaran/derivasi default. SATU fungsi untuk kedua
// pemicu supaya perilakunya dijamin identik.
// ============================================================================

/** Seluruh kunci localStorage instansi worksheet profil IAMSAR. */
export const IAMSAR_WORKSPACE_KEYS: readonly string[] = [
  IAMSAR_FORMS_STORAGE_KEY, // sar.iamsar.forms.v2 — worksheet asli (L-1..L-28, K-13 dkk.)
  'sar.iamsar.ws1.v1', // panel legacy Datum WS 1
  'sar.iamsar.ws2.v1', // worksheet Sweep Width
  'sar.iamsar.ws2.roster.v1', // daftar SRU WS2 yang berasal dari AI kasus
  'sar.iamsar.pattern.v1', // worksheet pola pencarian (peta)
  'sar.iamsar.forms.v1', // SITREP/briefing legacy
  'sar.iamsar.escort.v1', // Escort & Intercept
  iamsarAssetAllocStorageKey('udara'), // lembar Alokasi Aset Udara
  iamsarAssetAllocStorageKey('laut'), // lembar Alokasi Aset Laut
];

/**
 * Kosongkan seluruh data worksheet profil IAMSAR (kembali ke kondisi bersih
 * = persis kondisi setelah login). Menghapus semua kunci instansi lalu
 * memberi tahu komponen yang sedang ter-mount (live store media/UPS, lembar
 * alokasi aset, overlay pola peta); panel lain memuat ulang store bersih
 * saat remount (key `profileVersion` pada IamsarTabPanel di page.tsx).
 * DIPAKAI DUA TEMPAT: halaman login (sukses login) dan tombol
 * "Bersihkan Semua" (page.tsx) — perilaku sama persis.
 */
export function clearIamsarWorkspaceData(): void {
  if (typeof window === 'undefined') return;
  for (const key of IAMSAR_WORKSPACE_KEYS) {
    try {
      window.localStorage.removeItem(key);
    } catch {
      /* storage diblokir — biarkan (kondisi bersih tetap berlaku di memori) */
    }
  }
  const ws2SruKeys: string[] = [];
  for (let index = 0; index < window.localStorage.length; index += 1) {
    const key = window.localStorage.key(index);
    if (key?.startsWith('sar.iamsar.ws2.v1.sru.') || key?.startsWith('sar.iamsar.ws2.v1.case.')) ws2SruKeys.push(key);
  }
  for (const key of ws2SruKeys) window.localStorage.removeItem(key);
  window.dispatchEvent(new CustomEvent('sar:iamsar-store-changed'));
  window.dispatchEvent(new CustomEvent('sar:iamsar-assets-clear'));
  window.dispatchEvent(new CustomEvent('sar:iamsar-pattern-changed'));
}

/** Kunci store yang milik TAB tertentu (tombol "Bersihkan Tab Ini" profil IAMSAR). */
const IAMSAR_TAB_PREFIX_KEYS: Readonly<Record<string, readonly string[]>> = {
  awa: ['awa.'],
  aero: ['adw.'], // tab aero = worksheet ADW (K-6/K-7)
  asw: ['asw.'],
  zta: ['zta.'],
  wdd: ['wdd.'],
  ea: ['ea.'],
  'ea-gen': ['eg.'], // L-18/L-19 generalized
  eval: ['ev.'], // L-28 evaluation
  mpm: ['mpm.'],
};

/** Tab dengan persist mandiri (bukan di dalam forms.v2). */
const IAMSAR_TAB_STORAGE_KEYS: Readonly<Record<string, readonly string[]>> = {
  ws2: ['sar.iamsar.ws2.v1', 'sar.iamsar.ws2.roster.v1'],
  'search-pattern': ['sar.iamsar.pattern.v1'],
  escort: ['sar.iamsar.escort.v1'],
  'briefing-debrief': ['sar.iamsar.forms.v1'],
  'asset-allocation-udara': [iamsarAssetAllocStorageKey('udara')],
  'asset-allocation-laut': [iamsarAssetAllocStorageKey('laut')],
};

/**
 * Bersihkan worksheet TAB AKTIF SAJA — tombol "Bersihkan Tab Ini" pada
 * header profil IAMSAR (permintaan operator: pembersihan ter-scope profil
 * aktif; id tab IAMSAR 'awa'/'asw'/'aero'/'ws1'/'ws2' BERNAMA SAMA dengan
 * tab AusSAR — tanpa cabang ini tombol itu menghapus state AusSAR dari
 * profil IAMSAR). Return true bila tab dikenal (termasuk tab tanpa persist
 * sendiri — 'sap' — yang cukup di-remount). Kunci identitas bersama id.*
 * TIDAK dihapus (milik semua worksheet ber-header).
 */
export function clearIamsarTabData(tabId: string): boolean {
  if (typeof window === 'undefined') return false;
  const prefixes = IAMSAR_TAB_PREFIX_KEYS[tabId];
  const storageKeys = IAMSAR_TAB_STORAGE_KEYS[tabId];
  if (!prefixes && !storageKeys && tabId !== 'ws1' && tabId !== 'sap') return false;

  if (tabId === 'ws1') {
    // WS 1 = rantai Datum: panel legacy (ws1.v1) + kunci legacy W1 + baris
    // TWC/WC/LW/Datum di store forms.v2.
    try {
      window.localStorage.removeItem('sar.iamsar.ws1.v1');
    } catch {
      /* storage diblokir — abaikan */
    }
    const store = loadIamsarFormStore();
    const isTabKey = (k: string) =>
      (IAMSAR_W1_KEYS as string[]).includes(k) || /^(twc\.|lw\.|wc\.|datum\.)/.test(k);
    saveIamsarFormStore({
      ...store,
      values: Object.fromEntries(Object.entries(store.values).filter(([k]) => !isTabKey(k))),
      aiFilled: Object.fromEntries(Object.entries(store.aiFilled ?? {}).filter(([k]) => !isTabKey(k))),
    });
    return true;
  }
  if (prefixes) {
    const isTabKey = (k: string) => prefixes.some((p) => k.startsWith(p));
    const store = loadIamsarFormStore();
    saveIamsarFormStore({
      ...store,
      values: Object.fromEntries(Object.entries(store.values).filter(([k]) => !isTabKey(k))),
      aiFilled: Object.fromEntries(Object.entries(store.aiFilled ?? {}).filter(([k]) => !isTabKey(k))),
    });
    return true;
  }
  if (storageKeys) {
    for (const key of storageKeys) {
      try {
        window.localStorage.removeItem(key);
      } catch {
        /* storage diblokir — abaikan */
      }
    }
    if (tabId === 'ws2') {
      const ws2SruKeys: string[] = [];
      for (let index = 0; index < window.localStorage.length; index += 1) {
        const key = window.localStorage.key(index);
        if (key?.startsWith('sar.iamsar.ws2.v1.sru.') || key?.startsWith('sar.iamsar.ws2.v1.case.')) ws2SruKeys.push(key);
      }
      for (const key of ws2SruKeys) window.localStorage.removeItem(key);
    }
    if (tabId === 'search-pattern') window.dispatchEvent(new CustomEvent('sar:iamsar-pattern-changed'));
    if (tabId.startsWith('asset-allocation')) window.dispatchEvent(new CustomEvent('sar:iamsar-assets-clear'));
    return true;
  }
  return true; // 'sap' — state lokal, cukup di-remount
}

// ============================================================================
// Identitas header — Planner's name dari akun login (permintaan operator)
// ============================================================================

/**
 * Seed kotak "Planner's name" (id.planner, header worksheet L-7) dengan nama
 * akun login. ATURAN supaya suntingan manual selalu dihormati:
 *  1. kotak kosong → isi nama akun + catat pelacak auto (id.plannerAuto);
 *  2. nilai masih PERSIS seed auto sebelumnya dan akun berganti → ikuti akun
 *     baru (planner otomatis mengikuti login);
 *  3. nilai sudah disunting operator/AI (≠ pelacak auto) → JANGAN disentuh.
 * Fungsi MURNI; mengembalikan null bila tidak ada perubahan (pemanggil
 * mempertahankan store lama — tanpa persist/push state sia-sia).
 */
export function seedIamsarIdentityPlanner(
  store: IamsarFormStore,
  account: string,
): IamsarFormStore | null {
  const acc = account.trim();
  if (!acc) return null;
  const cur = (store.values['id.planner'] ?? '').trim();
  const auto = (store.values['id.plannerAuto'] ?? '').trim();
  if (cur !== '' && !(auto !== '' && cur === auto && auto !== acc)) return null;
  if (cur === auto && auto === acc) return null;
  return {
    ...store,
    values: { ...store.values, 'id.planner': acc, 'id.plannerAuto': acc },
  };
}

// ============================================================================
// Lookup & override
// ============================================================================

/** Nilai input: override tercatat > nilai mentah. */
export function lookupValue(store: IamsarFormStore, key: string): string {
  const ovr = store.overrides.find((o) => o.key === key);
  if (ovr) return ovr.value;
  return store.values[key] ?? '';
}

/** Nilai field turunan (computed): override tercatat > engine. */
export function lookupComputed(
  store: IamsarFormStore,
  fieldId: string,
  engineValue: string,
): string {
  const ovr = store.overrides.find((o) => o.key === fieldId);
  return ovr ? ovr.value : engineValue;
}

export function addOverride(
  store: IamsarFormStore,
  rec: { key: string; value: string; reason: string },
): IamsarFormStore {
  const others = store.overrides.filter((o) => o.key !== rec.key);
  return {
    ...store,
    overrides: [...others, { ...rec, at: Date.now() }],
  };
}

export function removeOverride(store: IamsarFormStore, key: string): IamsarFormStore {
  return { ...store, overrides: store.overrides.filter((o) => o.key !== key) };
}

/** Helper adapter (uji & pemanggil lama): store dari nilai mentah, tanpa override. */
export function formStoreFromValues(values: Record<string, string>): IamsarFormStore {
  return { values, overrides: [], snapshots: {} };
}

/** Helper adapter: hasil engine dengan hanya datum terisi (kontrak R1/R2-1). */
export function resultsWithDatum(datum: MarineDatumResult | null): IamsarEngineResults {
  return {
    datum,
    datumInput: null,
    asw: null,
    awa: null,
    twc: null,
    wc: null,
    lw: null,
    adwPass1: null,
    adwPass2: null,
    adwC: null,
    zta: null,
    wdd: null,
    ea: null,
    eg: null,
    ev: null,
    evChain: null,
    evGrid: null,
    mpm: null,
  };
}

// ============================================================================
// Perakitan hasil engine (urutan dependency rantai App. K)
// ============================================================================

export interface IamsarEngineResults {
  datum: MarineDatumResult | null;
  /** Input engine datum efektif (untuk MB Datum bagian F & panel hasil). */
  datumInput: ReturnType<typeof buildMarineDatumInput>;
  asw: IamsarAswResult | null;
  awa: IamsarAwaResult | null;
  twc: IamsarTwcResult | null;
  wc: IamsarWcResult | null;
  lw: IamsarLwResult | null;
  adwPass1: IamsarAdwPassResult | null;
  adwPass2: IamsarAdwPassResult | null;
  adwC: IamsarAdwCResult | null;
  zta: IamsarZtaResult | null;
  wdd: IamsarWddResult | null;
  ea: IamsarEaResult | null;
  eg: IamsarEgResult | null;
  ev: IamsarEvResult | null;
  /** Batch 4 — chain POSc kumulatif multi-pencarian (L-28 berantai). */
  evChain: IamsarPoscChainResult | null;
  /** Batch 5 — peta standar A–J per sel (App. M; baris 13 L-28 per sel). */
  evGrid: IamsarProbMapChainResult | null;
  /** Batch 6 — penyiapan peta awal App. M (M-1/M-4/M-7; mapPrepM). */
  mpm: IamsarMapPrepResult | null;
}

const num = (raw: string): number | null => {
  const v = parseFloat(raw.trim());
  return Number.isFinite(v) ? v : null;
};

const ASW_ROWS = 8;
const AWA_ROWS = 8;

/** Kunci baris ASW per pass — urutan & nomor PERSIS registry (A.1-r1..r8). */
function aswRowInputs(store: IamsarFormStore): IamsarAswInput['rows'] {
  const rows: IamsarAswInput['rows'] = [];
  for (let r = 1; r <= ASW_ROWS; r++) {
    rows.push({
      time: lookupValue(store, `asw.A.1-r${r}-time`),
      intFrom: lookupValue(store, `asw.A.1-r${r}-intFrom`),
      intTo: lookupValue(store, `asw.A.1-r${r}-intTo`),
      hours: lookupValue(store, `asw.A.1-r${r}-hours`),
      dir: lookupValue(store, `asw.A.1-r${r}-dir`),
      spd: lookupValue(store, `asw.A.1-r${r}-spd`),
    });
  }
  return rows;
}

function awaRowInputs(store: IamsarFormStore): IamsarAwaInput['rows'] {
  const rows: IamsarAwaInput['rows'] = [];
  for (let r = 1; r <= AWA_ROWS; r++) {
    rows.push({
      alt: lookupValue(store, `awa.A.1-r${r}-alt`),
      intFrom: lookupValue(store, `awa.A.1-r${r}-intFrom`),
      intTo: lookupValue(store, `awa.A.1-r${r}-intTo`),
      kft: lookupValue(store, `awa.A.1-r${r}-kft`),
      dir: lookupValue(store, `awa.A.1-r${r}-dir`),
      spd: lookupValue(store, `awa.A.1-r${r}-spd`),
    });
  }
  return rows;
}

function twcComponent(store: IamsarFormStore, dirKey: string, spdKey: string, errKey: string) {
  return {
    dir: lookupValue(store, dirKey),
    spd: lookupValue(store, spdKey),
    err: lookupValue(store, errKey),
  };
}

/** Kolom tabel EA/EG/EV (form L-7/L-18/L-28 masing-masing 5 kolom tercetak). */
const ZTA_COLS = 5;

/**
 * Kolom fasilitas maksimum L-1 GLOBAL (addendum §1): satu lembar L-1 hanya
 * 5 kolom tercetak — fasilitas ke-6 dst otomatis masuk continuation sheet
 * (maks 6 lembar = 30 fasilitas; identitas per kolom global tetap satu
 * kumpulan data — Zta dihitung dari SELURUH kolom, bukan lembar pertama).
 */
export const IAMSAR_ZTA_MAX_COLS = 30;

/**
 * Snapshot instansi Alokasi Aset IAMSAR (kedua domain) — dibaca pemanggil UI
 * dari localStorage (fungsi reader di bawah); tests menyuntikkan fixture.
 * buildIamsarResults TETAP MURNI (tidak menyentuh window) — snapshot dilewat
 * sebagai argumen opsional.
 */
export interface IamsarAssetAllocSnapshot {
  udara: IamsarAssetAllocPersist | null;
  laut: IamsarAssetAllocPersist | null;
}

/** Baca kedua instansi alokasi aset dari localStorage (client-side saja). */
export function readIamsarAssetAllocSnapshot(): IamsarAssetAllocSnapshot {
  const read = (domain: IamsarAssetAllocDomain): IamsarAssetAllocPersist | null => {
    try {
      const persist = readIamsarAssetAllocPersist(domain);
      return persist.assets.length || persist.csp.lat || persist.csp.lng ? persist : null;
    } catch {
      return null;
    }
  };
  return { udara: read('udara'), laut: read('laut') };
}

/**
 * Pencocokan identitas fasilitas L-1 (baris 2) ↔ lembar Alokasi Aset
 * (Asset ID stabil — master prompt §3: BUKAN indeks baris):
 *  1. nama fasilitas = nama alut (case-insensitive, persis);
 *  2. nama fasilitas memuat / dimuat nama alut;
 *  3. sub-area designation (baris 1) = assignedSubArea lembar alokasi.
 * Tanpa match → null (tanpa derivasi — fail-closed).
 */
/**
 * Rute transit per-SRU dari rencana Search Pattern lembar itu (master prompt
 * §7/§8/§12 + §18.1 fail-closed): CSP/Exit Point hasil geometri pattern (atau
 * Planner Override), departure/return yang bisa berbeda dari pangkalan, dan
 * kecepatan transit go/back terpisah.
 *  - `undefined` = tanpa plan → fallback CSP/Exit global persist (legacy).
 *  - `null` = rencana AKTIF (code ≠ '') tetapi CSP/Exit belum lengkap (mis.
 *    Contour Search OS tanpa Planner Override) → PEMANGGIL WAJIB berhenti
 *    (fail-closed): JANGAN jatuh ke CSP/Exit global — tanpa perkiraan
 *    geometri, tanpa koordinat rekaan (§18.1.1-§18.1.2).
 */
function assetRouteForPlan(
  persist: IamsarAssetAllocPersist,
  assetId: string,
  eaColumnSnmFor?: (eaColumn: number) => number | null,
): IamsarAssetRoute | null | undefined {
  const raw = persist.plansByAsset?.[assetId];
  if (!raw) return undefined;
  const plan = sanitizeAssetPatternPlan(raw, assetId);
  if (plan.code === '') return undefined;
  const eaS = plan.eaColumn >= 1 && eaColumnSnmFor ? eaColumnSnmFor(plan.eaColumn) : null;
  const eff = resolveEffectiveTrackSpacing(plan, eaS);
  const geom = computeAssetPatternGeometry(plan, eff.sNm);
  const pts = effectivePlanPoints(plan, geom, eff.sNm);
  if (!pts.csp || !pts.exit) return null; // fail-closed §18.1 — bukan fallback global
  return {
    csp: pts.csp,
    exitPoint: pts.exit,
    goFrom: plan.departurePos ?? undefined,
    backTo: plan.returnPos ?? undefined,
    goSpeedKts: plan.transitSpeedGoKts > 0 ? plan.transitSpeedGoKts : undefined,
    backSpeedKts: plan.transitSpeedBackKts > 0 ? plan.transitSpeedBackKts : undefined,
  };
}

/** S final (baris 10 kolom EA) dari store — input planner, bukan hasil engine. */
function eaColumnSnmResolver(store: IamsarFormStore): (eaColumn: number) => number | null {
  return (eaColumn: number) => {
    const v = parseFloat(lookupValue(store, `ea.c${eaColumn}.s`).trim());
    return Number.isFinite(v) && v > 0 ? v : null;
  };
}

/**
 * Derivasi alokasi Zta untuk SATU aset yang sudah cocok — dipakai pencocokan
 * identitas (r1/r2) maupun pencocokan posisi kolom (fallback — di bawah).
 * route null = fail-closed §18.1 (rencana aktif belum lengkap → tanpa derivasi).
 */
function deriveZtaAllocation(
  matched: SruAssetInput,
  persist: NonNullable<IamsarAssetAllocSnapshot['udara']>,
  domain: 'udara' | 'laut',
  eaColumnSnmFor?: (eaColumn: number) => number | null,
): IamsarZtaAllocationDerivation | null {
  const depTime = (persist.depTimeByAsset?.[matched.id] ?? '').trim();
  // Rute per-SRU (CSP/Exit/departure/return dari geometri pattern lembar)
  // — tanpa plan → fallback CSP/Exit global persist (perilaku lama);
  // rencana AKTIF yang titiknya belum lengkap → null = fail-closed §18.1
  // (tidak ada derivasi — kolom Zta memakai input manual, tanpa global).
  const route = eaColumnSnmFor
    ? assetRouteForPlan(persist, matched.id, eaColumnSnmFor)
    : assetRouteForPlan(persist, matched.id);
  if (route === null) return null;
  const calc = calculateIamsarSruAsset(matched, persist.csp, persist.exitPoint, 0, route);
  return {
    assetId: matched.id,
    assetName: matched.name,
    domain,
    oseH: calc.oseMinutes !== null && calc.oseMinutes > 0 ? calc.oseMinutes / 60 : null,
    vKts: matched.searchSpeedKts > 0 ? matched.searchSpeedKts : null,
    transitGoH: calc.transitGoHours > 0 ? calc.transitGoHours : null,
    depTime,
    assignedSubArea: matched.assignedSubArea ?? '',
    // Tipe alut + S rencana — wiring tabel Appendix N (platform lookup)
    // dan fallback kolom S worksheet EA (aturan b.2: manual menang).
    assetType: matched.type,
    sweepWidthNm: matched.sweepWidthNm > 0 ? matched.sweepWidthNm : null,
  };
}

/**
 * DAFTAR ASET TERURUT PER KOLOM ZTA — fallback pencocokan POSISI (keystone
 * wiring hilir, permintaan operator: Zta/EA otomatis terisi tanpa ketikan
 * r1/r2). Urutan meniru Pusat Keputusan: aset dengan `eaColumn` rencana eksplisit
 * lebih dulu (urut angka), sisanya urut domain (udara → laut) lalu urutan lembar
 * Alokasi Aset. Deterministik — kolom ke-N memakai entri ke-N bila identitas
 * kolom (r1/r2) KOSONG SEMUA dan aset belum dipakai kolom lain (tidak ada
 * aset dobel antar kolom). Ketikan operator/AI (r1/r2 terisi) TIDAK pernah
 * ditimpa oleh fallback ini.
 */
function iamsarAllocColumnOrder(
  snapshot: IamsarAssetAllocSnapshot | null,
): ReadonlyArray<{
  asset: SruAssetInput;
  persist: NonNullable<IamsarAssetAllocSnapshot['udara']>;
  domain: 'udara' | 'laut';
}> {
  if (!snapshot) return [];
  const entries: Array<{
    asset: SruAssetInput;
    persist: NonNullable<IamsarAssetAllocSnapshot['udara']>;
    domain: 'udara' | 'laut';
    ea: number;
    order: number;
  }> = [];
  (['udara', 'laut'] as const).forEach((domain, domainIdx) => {
    const persist = snapshot[domain];
    if (!persist?.assets?.length) return;
    persist.assets.forEach((asset, idx) => {
      const ea = persist.plansByAsset?.[asset.id]?.eaColumn ?? 0;
      entries.push({ asset, persist, domain, ea, order: domainIdx * 1000 + idx });
    });
  });
  entries.sort((a, b) =>
    (a.ea > 0 ? a.ea : 10000 + a.order) - (b.ea > 0 ? b.ea : 10000 + b.order));
  return entries.map(({ asset, persist, domain }) => ({ asset, persist, domain }));
}

function matchAssetAllocation(
  snapshot: IamsarAssetAllocSnapshot | null,
  facility: string,
  designation: string,
  eaColumnSnmFor?: (eaColumn: number) => number | null,
): IamsarZtaAllocationDerivation | null {  if (!snapshot) return null;
  const fac = facility.trim().toLowerCase();
  const desig = designation.trim().toLowerCase();
  for (const domain of ['udara', 'laut'] as const) {
    const persist = snapshot[domain];
    if (!persist?.assets?.length) continue;
    let matched: SruAssetInput | undefined;
    if (fac !== '') {
      matched = persist.assets.find((a) => a.name.trim().toLowerCase() === fac);
      if (!matched) {
        matched = persist.assets.find(
          (a) =>
            a.name.trim().length > 2 &&
            (fac.includes(a.name.trim().toLowerCase()) || a.name.trim().toLowerCase().includes(fac)),
        );
      }
    }
    if (!matched && desig !== '') {
      matched = persist.assets.find((a) => (a.assignedSubArea ?? '').trim().toLowerCase() === desig);
    }
    if (!matched) continue;
    return deriveZtaAllocation(matched, persist, domain, eaColumnSnmFor);
  }
  return null;
}

/**
 * Band cuaca N-7 sah dari kunci keputusan `zta.weather` (keputusan operator/
 * AI — pakai yang lebih buruk dari angin/laut). Null bila tidak sah → modul
 * lookup memakai konvensi 'calm' yang terdokumentasi.
 */
function weatherBandOf(raw: string): 'calm' | 'moderate' | 'severe' | null {
  const s = raw.trim().toLowerCase();
  return s === 'calm' || s === 'moderate' || s === 'severe' ? s : null;
}

/**
 * Normalisasi waktu keberangkatan kolom L-1 ke "HH:MM" (kanonik parser ETA):
 * "0100" padat Basarnas / "1.00" / "01:00" → "01:00". Parser ETA
 * (parseHmToMinutes) hanya menerima HH:MM/HH.MM — tanpa ini format padat
 * "0100" membuat ETA/Sunset/daylight/T/Z seluruhnya kosong.
 */
function normalizeHmInput(raw: string): string {
  const s = raw.trim();
  if (/^\d{4}$/.test(s)) return `${s.slice(0, 2)}:${s.slice(2)}`;
  if (/^\d{1,2}[.:]\d{2}$/.test(s)) return s.replace('.', ':');
  return s;
}

/** Tanggal hari ini (lokal) ISO YYYY-MM-DD — fallback tanggal operasi sunset
 *  (konvensi aplikasi "Date = tanggal saat input" — tampil di panel Zta). */
function todayIsoLocal(): string {
  const d = new Date();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${mm}-${dd}`;
}

/** Geser tanggal ISO n hari (UTC-safe — tanpa efek zona waktu lokal). */
export function addDaysIso(iso: string, days: number): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  if (!m) return iso;
  const t = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) + days * 86400000;
  const d = new Date(t);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
}

/**
 * Tanggal operasi acuan (addendum §5C): `zta.opDate` manual (panel — ketikan
 * operator SELALU menang, aturan b.2) > tanggal Datum Time worksheet Datum
 * (id.dateTime / asw.datumTime — format Basarnas MMDD; tahun = tahun saat
 * ini, transparan di panel) > tanggal saat input. Datum Time adalah acuan
 * waktu utama kasus — BUKAN input tanggal berdiri sendiri.
 */
export function deriveZtaOpDate(store: IamsarFormStore): {
  opDate: string;
  source: 'manual' | 'datum-time' | 'today';
  datumTimeText: string;
} {
  const manual = lookupValue(store, 'zta.opDate').trim();
  if (manual !== '') {
    // Tanggal operasi manual dinormalkan ke ISO YYYY-MM-DD — format apa pun
    // dari AI/operator ("19 November 2026", "19/11/2026", ISO) diterima;
    // tanpa ini sunset gagal (addDaysIso/computeSunsetLocal butuh ISO).
    const iso = opDateToIso(manual);
    if (iso) return { opDate: iso, source: 'manual', datumTimeText: '' };
  }
  for (const key of ['id.dateTime', 'asw.datumTime']) {
    const raw = lookupValue(store, key).trim();
    if (!raw) continue;
    const parsed = parseBasarnasDistressText(raw);
    if (!parsed?.dateMmdd) continue;
    const mm = parsed.dateMmdd.slice(0, 2);
    const dd = parsed.dateMmdd.slice(2, 4);
    const iso = `${new Date().getFullYear()}-${mm}-${dd}`;
    if (parseIsoDateSafe(iso)) return { opDate: iso, source: 'datum-time', datumTimeText: raw };
  }
  return { opDate: todayIsoLocal(), source: 'today', datumTimeText: '' };
}

/**
 * Tanggal operasi format apa pun → ISO YYYY-MM-DD (null bila tak terparse):
 * ISO lewat, "19 November 2026"/"19/11/2026" lewat parser Basarnas MMDD
 * (tahun dari teks bila disebut, bila tidak = tahun berjalan).
 */
function opDateToIso(raw: string): string | null {
  const s = raw.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return parseIsoDateSafe(s);
  const mmdd = formatBasarnasDateMmdd(s);
  if (!mmdd) return null;
  const ym = /(\d{4})/.exec(s);
  const year = ym ? Number(ym[1]) : new Date().getFullYear();
  const iso = `${year}-${mmdd.slice(0, 2)}-${mmdd.slice(2, 4)}`;
  return parseIsoDateSafe(iso);
}

/** Validasi ringan tanggal ISO hasil derivasi (YYYY-MM-DD nyata). */
function parseIsoDateSafe(iso: string): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return null;
  const dt = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return dt.getUTCMonth() === Number(m[2]) - 1 && dt.getUTCDate() === Number(m[3]) ? iso : null;
}

/**
 * Zona waktu lokal lokasi pencarian (`zta.tzOffset`; default +7 WIB) —
 * dipakai bersama assembler & panel (satu sumber, addendum §2.2).
 */
export function ztaTzOffsetHours(store: IamsarFormStore): number {
  const tzRaw = parseFloat(lookupValue(store, 'zta.tzOffset').trim());
  return Number.isFinite(tzRaw) && tzRaw >= -12 && tzRaw <= 14 ? tzRaw : 7;
}

/**
 * Kunci global lama `zta.sunsetLat/Lng` (input area pencarian / ekstraksi AI)
 * — dipetakan TRANSPARAN sebagai Planner Override global (spec §3.6
 * "koordinat representatif lain"): status & sumber selalu ditampilkan panel;
 * G.1/G.2 Datum Worksheet tidak pernah ditimpa. Null bila tidak valid.
 */
export function ztaGlobalSunsetOverride(store: IamsarFormStore): { lat: number; lng: number } | null {
  const lat = parseFloat(lookupValue(store, 'zta.sunsetLat').trim());
  const lng = parseFloat(lookupValue(store, 'zta.sunsetLng').trim());
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  if (Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
  return { lat, lng };
}

/**
 * Sunset Reference kolom L-1 `c` — keputusan planner per Search Facility
 * (G.1 / G.2 / Both; '' = belum ditentukan → status "Sunset Reference
 * Required", TIDAK ada pilihan otomatis — spec §3.4).
 */
export function readZtaSunsetRef(store: IamsarFormStore, c: number): ZtaSunsetRef {
  return normalizeZtaSunsetRef(lookupValue(store, `zta.c${c}.sunsetRef`));
}

/**
 * Planner Override per fasilitas kolom `c` — disimpan TERPISAH dari G.1/G.2
 * (`zta.c{c}.ovLat/ovLng` signed derajat desimal + `ovFmt` format saat
 * dikonfirmasi; spec §8). Null bila tidak ada/valid.
 */
export function readZtaSunsetOverride(store: IamsarFormStore, c: number): ZtaSunsetOverride | null {
  const lat = parseFloat(lookupValue(store, `zta.c${c}.ovLat`).trim());
  const lng = parseFloat(lookupValue(store, `zta.c${c}.ovLng`).trim());
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  if (Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
  return { lat, lng, fmt: lookupValue(store, `zta.c${c}.ovFmt`).trim() };
}

/** Pasangan koordinat Datum Worksheet bagian G untuk resolver datum sunset. */
export function ztaDatumPairOf(
  datumLeft: { lat: number; lng: number } | null,
  datumRight: { lat: number; lng: number } | null,
): ZtaDatumPair {
  return { g1: datumLeft, g2: datumRight };
}

/**
 * W baca-balik baris 12 worksheet Zta untuk baris 23 L-18/L-19 (EA
 * generalized) — SATU W global: ketikan manual `eg.w` menang (aturan b.2);
 * kosong → W kolom Zta pertama yang terhitung (deterministik). Tanpa keduanya
 * → '' (fail-closed, tanpa angka rekaan).
 */
export function iamsarEgWReadback(store: IamsarFormStore, zta: IamsarZtaResult): string {
  const manual = lookupValue(store, 'eg.w').trim();
  if (manual !== '') return manual;
  const w = zta.columns.find((c) => c.wNm != null && c.wNm > 0)?.wNm;
  return w != null ? String(w) : '';
}

/* ============================================================================
 * DERIVASI OTOMATIS L-18/L-19 (laporan operator "worksheet Ea masih ada
 * nilai yang kosong") — nilai efektif trial 1/2/3 dengan precedensi b.2:
 * ketikan operator/AI SELALU menang; derivasi hanya mengisi kotak kosong.
 * Sumber rumus = instruksi TERCETAK form (hlm 404):
 *  - baris 4 — area satu sel ac = lebar × tinggi (baris 3);
 *  - baris 5 — A1t ≈ Zt × jumlah sel (target C1 = Zt/A1t ≈ 1.0 → A1t ≈ Zt);
 *  - baris 10 — A2t = 2 × Zt (target C2 ≈ 0.5);
 *  - baris 15 — A3t = 0.67 × Zt (target C3 ≈ 1.5);
 *  - baris 8/13/18 — POC trial: dari PETA PROBABILITAS standar App. M yang
 *    AKTIF (keputusan operator `ev.chain.map.grid`) — trial mencakup k =
 *    A_t/ac sel; POC = Σ POC awal k sel ber-POC TERtinggi (praktik standar
 *    SAR: pencarian berangkat dari sel probabilitas tertinggi). Tanpa peta
 *    aktif → '' (fail-closed, tanpa angka rekaan — POC adalah data peta).
 * Nilai efektif DIPAKAI SAMA oleh engine (buildIamsarResults) dan resolver
 * tampilan (lResolvers) — aturan B.10 (tampilan = engine).
 * ========================================================================== */

/** Faktor target coverage tercetak L-18 per trial (1/2/3): Zt, 2×Zt, 0.67×Zt. */
const IAMSAR_EG_TRIAL_AREA_FACTOR: Record<1 | 2 | 3, number> = { 1: 1, 2: 2, 3: 0.67 };

/** Nilai efektif baris 4 L-18 — area satu sel (ac, NM²): manual `eg.cellArea` > lebar × tinggi. */
export function iamsarEgCellAreaEffective(store: IamsarFormStore): string {
  const manual = lookupValue(store, 'eg.cellArea').trim();
  if (manual !== '') return manual;
  const w = parseFloat(lookupValue(store, 'eg.cellW').trim());
  const h = parseFloat(lookupValue(store, 'eg.cellH').trim());
  if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) return '';
  return (Math.round(w * h * 100) / 100).toFixed(2);
}

/**
 * Nilai efektif area trial ke-n L-18 (NM²): manual `eg.t{n}.area` > target
 * tercetak (Zt × {1, 2, 0.67}; 2 desimal). ztaVal null/≤ 0 → ''.
 */
export function iamsarEgTrialAreaEffective(
  store: IamsarFormStore,
  ztaVal: number | null,
  trial: 1 | 2 | 3,
): string {
  const manual = lookupValue(store, `eg.t${trial}.area`).trim();
  if (manual !== '') return manual;
  if (ztaVal === null || !Number.isFinite(ztaVal) || ztaVal <= 0) return '';
  const area = ztaVal * IAMSAR_EG_TRIAL_AREA_FACTOR[trial];
  return (Math.round(area * 100) / 100).toFixed(2);
}

/**
 * Nilai efektif POC trial ke-n L-18: manual `eg.t{n}.poc` > peta standar
 * App. M aktif (Σ POC awal k sel teratas, k = round(A_t/ac), clamp 1..n_sel).
 * Tanpa peta/area sel → '' (fail-closed).
 */
export function iamsarEgTrialPocEffective(
  store: IamsarFormStore,
  ztaVal: number | null,
  trial: 1 | 2 | 3,
): string {
  const manual = lookupValue(store, `eg.t${trial}.poc`).trim();
  if (manual !== '') return manual;
  const letter = lookupValue(store, 'ev.chain.map.grid').trim().toUpperCase();
  if (!letter || ztaVal === null || !Number.isFinite(ztaVal) || ztaVal <= 0) return '';
  const areaStr = iamsarEgTrialAreaEffective(store, ztaVal, trial);
  const cellStr = iamsarEgCellAreaEffective(store);
  const area = parseFloat(areaStr);
  const ac = parseFloat(cellStr);
  if (!Number.isFinite(area) || !Number.isFinite(ac) || ac <= 0) return '';
  const grid = iamsarProbMapGrid(letter);
  if (!grid || grid.cells.length === 0) return '';
  const k = Math.min(grid.cells.length, Math.max(1, Math.round(area / ac)));
  const topPct = grid.cells
    .map((c) => c.pct)
    .sort((a, b) => b - a)
    .slice(0, k)
    .reduce((s, p) => s + p, 0);
  const poc = topPct / 100;
  return (Math.round(poc * 1000) / 1000).toFixed(3);
}

/**
 * Keputusan kurva POD trial ke-n L-18 (lingkaran I/P): manual `eg.t{n}.mode`
 * > default 'P' (Normal — 1−e^(−C), rumus tercetak pada form; kondisi kasus
 * latihan umumnya bukan ideal). Ketikan/lingkaran operator tetap menang.
 */
export function iamsarEgTrialModeEffective(store: IamsarFormStore, trial: 1 | 2 | 3): 'I' | 'P' {
  const manual = lookupValue(store, `eg.t${trial}.mode`).trim().toUpperCase();
  return manual === 'I' ? 'I' : 'P';
}

function ztaColumnInputs(
  store: IamsarFormStore,
  ctx: {
    datumLeft: { lat: number; lng: number } | null;
    datumRight: { lat: number; lng: number } | null;
    assetAlloc: IamsarAssetAllocSnapshot | null;
  },
): IamsarZtaInput['columns'] {
  // Tanggal operasi acuan (addendum §5C). Koordinat sunset TIDAK lagi global:
  // per Search Facility memakai Sunset Reference (G.1/G.2/Both — keputusan
  // planner, spec §3) + Planner Override per fasilitas bila ada (§8); kunci
  // global lama zta.sunsetLat/Lng dipetakan transparan sebagai override
  // global (§3.6). Resolver YANG SAMA dipakai panel tampilan (satu sumber).
  const op = deriveZtaOpDate(store);
  const tz = ztaTzOffsetHours(store);
  const pair = ztaDatumPairOf(ctx.datumLeft, ctx.datumRight);
  const globalOverride = ztaGlobalSunsetOverride(store);
  // FALLBACK POSISI (lihat iamsarAllocColumnOrder) — sekali dibangun per render
  // results; kolom tanpa identitas (r1/r2 kosong) memakai entri terurut yang
  // belum dipakai kolom lain.
  const positionalAlloc = iamsarAllocColumnOrder(ctx.assetAlloc);
  const consumedAssetIds = new Set<string>();
  const cols: IamsarZtaInput['columns'] = [];
  for (let c = 1; c <= IAMSAR_ZTA_MAX_COLS; c++) {
    const designation = lookupValue(store, `zta.c${c}.r1`);
    const facility = lookupValue(store, `zta.c${c}.r2`);
    let allocation = matchAssetAllocation(ctx.assetAlloc, facility, designation, eaColumnSnmResolver(store));
    if (!allocation && !designation.trim() && !facility.trim()) {
      const cand = positionalAlloc[c - 1];
      if (cand && !consumedAssetIds.has(cand.asset.id)) {
        allocation = deriveZtaAllocation(cand.asset, cand.persist, cand.domain, eaColumnSnmResolver(store));
      }
    }
    if (allocation?.assetId) consumedAssetIds.add(allocation.assetId);
    const altitude = lookupValue(store, `zta.c${c}.r7`);
    const vCol = lookupValue(store, `zta.c${c}.r3`);
    // LOOKUP OPSIONAL Appendix N (§5.2/§9 — wiring tabel/kurva yang kosong, permintaan
    // operator): request disusun dari data worksheet — visibilitas aktual
    // (zta.visNm), band cuaca N-7 (zta.weather), objek pencarian
    // (id.searchObject + lw.entry), platform dari lembar Alokasi Aset atau
    // kata kunci fasilitas. FAIL-CLOSED: parameter kunci tidak ada → tanpa
    // lookup (kotak tetap isian manual); baris 8/9/10 yang sudah diisi
    // manual TETAP menang (aturan b.2 — engine hanya mengisi yang kosong).
    const lookup = classifyZtaLookupRequest({
      facilityText: facility,
      designationText: designation,
      assetType: allocation?.assetType,
      objectText: `${lookupValue(store, 'id.searchObject')} ${lookupValue(store, 'lw.entry')}`,
      visibilityNm: num(lookupValue(store, 'zta.visNm')),
      altitudeFt: num(altitude),
      weatherBand: weatherBandOf(lookupValue(store, 'zta.weather')),
      // Kecepatan search kolom: ketikan manual baris 3; bila kosong pakai
      // kecepatan fasilitas dari lembar Alokasi Aset (wiring vKts) — tanpa
      // ini band kecepatan N-8 untuk pesawat tidak terbentuk dan baris 10
      // (f_v, "aircraft only") fail-closed kosong (laporan operator).
      searchSpeedKts: num(vCol) ?? allocation?.vKts ?? null,
    });
    // ETA per kolom dengan FUNGSI RESOLUSI YANG SAMA dengan engine (addendum
    // §2.2) — tanggal kedatangan = opDate + floor(eta/24) (addendum §3.1:
    // sunset dihitung untuk tanggal kalender lokal saat fasilitas TIBA,
    // bukan selalu tanggal Datum Time).
    const eta = resolveZtaColumnEta({
      etaH: lookupValue(store, `zta.c${c}.eta`),
      depTime: normalizeHmInput(lookupValue(store, `zta.c${c}.dep`)),
      transitGoHours: lookupValue(store, `zta.c${c}.transitGo`),
      allocation: allocation ?? undefined,
    });
    // Sunset per fasilitas (spec §3/§4): referensi datum keputusan planner →
    // koordinat efektif (override per fasilitas > global transparan > G.1/
    // G.2/Both) → NOAA pada TANGGAL KEDATANGAN LOKAL. Referensi kosong →
    // "Sunset Reference Required" — sunset TIDAK dihasilkan (fail-closed;
    // tidak ada pemilihan otomatis G.1/G.2/Both). Both → kedua titik dihitung
    // terpisah, yang lebih awal jadi batas daylight (kebijakan aplikasi).
    let sunsetRaw = '';
    if (eta.etaH !== null) {
      const arrivalIso = addDaysIso(op.opDate, Math.floor(eta.etaH / 24));
      const resolution = resolveZtaFacilityDatum(
        readZtaSunsetRef(store, c),
        pair,
        readZtaSunsetOverride(store, c),
        globalOverride,
        arrivalIso,
        tz,
      );
      if (resolution.selectedSunsetH !== null) {
        sunsetRaw = String(Number(resolution.selectedSunsetH.toFixed(5)));
      }
    }
    const searchEnvironment = lookupValue(store, `zta.c${c}.searchEnvironment`) || lookupValue(store, 'zta.searchEnvironment');
    const correctedW = searchEnvironment === 'land'
      ? lookupValue(store, iamsarLandWStoreKey(c))
      : searchEnvironment === 'maritime' && allocation
        ? lookupValue(store, iamsarWs2WStoreKey(allocation.assetId, allocation.assignedSubArea))
        : undefined;
    const wMetaKey = searchEnvironment === 'land'
      ? `land.meta.zta.c${c}`
      : allocation ? iamsarWs2MetaStoreKey(allocation.assetId, allocation.assignedSubArea) : '';
    let sweepWidthCalculationId = '';
    if (wMetaKey) {
      try { sweepWidthCalculationId = String((JSON.parse(lookupValue(store, wMetaKey)) as { calculationId?: unknown }).calculationId ?? ''); }
      catch { sweepWidthCalculationId = ''; }
    }
    cols.push({
      designation,
      facility,
      v: vCol,
      endurance: lookupValue(store, `zta.c${c}.r4`),
      daylight: lookupValue(store, `zta.c${c}.r5`),
      altitude,
      wu: lookupValue(store, `zta.c${c}.r8`),
      fw: lookupValue(store, `zta.c${c}.r9`),
      fv: lookupValue(store, `zta.c${c}.r10`),
      ff: lookupValue(store, `zta.c${c}.r11`),
      // Environment selection is assignment-scoped when explicitly set.
      // '' = konteks environment/maritime+alokasi ada tetapi W otoritatif
      // belum ter-publish; undefined = tanpa konteks (faktor manual baris
      // 8-11 tetap dipakai engine). Semantik lengkap di blockLegacy ztaL1.
      // UNDEFINED (bukan '') saat kolom TIDAK punya konteks environment —
      // pembeda penting bagi engine ztaL1: slot terdefinisi ('' = konteks
      // maritime/land ada tapi W belum ter-publish → faktor manual r8/r9
      // dianggap stale dan diblok) vs tanpa konteks (faktor manual golden/
      // planner pada baris 8-11 tetap dipakai). Lihat blockLegacy ztaL1.
      authoritativeSweepWidthNm: correctedW,
      sweepWidthCalculationId,
      depTime: normalizeHmInput(lookupValue(store, `zta.c${c}.dep`)),
      transitGoHours: lookupValue(store, `zta.c${c}.transitGo`),
      etaH: lookupValue(store, `zta.c${c}.eta`),
      sunsetH: sunsetRaw,
      allocation: allocation ?? undefined,
      lookup: lookup ?? undefined,
    });  }
  return cols;
}

/**
 * Jumlah lembar L-1 yang dibutuhkan (addendum §1/§1.3): 5 fasilitas per
 * lembar — fasilitas ke-6 dst otomatis continuation sheet. Fasilitas dihitung
 * dari kumpulan data kasus yang sama dengan engine: kolom global yang berisi
 * isian apa pun (baris 1-5/7-11, dep/transit/ETA) ATAU cocok lembar Alokasi
 * Aset. Min 1 lembar (formulir asli selalu ada; lembar kosong tidak dibuat).
 * Identitas kasus TIDAK terikat nomor lembar/kolom — Asset ID dari pencocokan
 * Alokasi Aset tetap satu kumpulan data untuk semua lembar (§1.2).
 */
export function iamsarZtaSheetCount(
  store: IamsarFormStore,
  results: IamsarEngineResults,
): number {
  return Math.max(1, Math.ceil(iamsarZtaFilledColumnMax(store, results) / 5));
}

/**
 * Kolom global L-1 terakhir yang berisi data (0 = kasus kosong) — sumber
 * penanda halaman continuation sheet ("Facility 6-8" — addendum contoh §1.1).
 */
export function iamsarZtaFilledColumnMax(
  store: IamsarFormStore,
  results: IamsarEngineResults,
): number {
  let maxC = 0;
  for (let c = 1; c <= IAMSAR_ZTA_MAX_COLS; c++) {
    const hasManual = [
      'r1', 'r2', 'r3', 'r4', 'r5', 'r7', 'r8', 'r9', 'r10', 'r11', 'dep', 'transitGo', 'eta',
    ].some((k) => lookupValue(store, `zta.c${c}.${k}`).trim() !== '');
    const hasAllocation = results.zta?.columns[c - 1]?.allocation != null;
    if (hasManual || hasAllocation) maxC = c;
  }
  return maxC;
}

// ============================================================================
// Chain POSc multi-pencarian (Batch 4) — kunci store `ev.chain.*`
// ============================================================================

/** Batas proteksi jumlah pencarian tercatat dalam chain. */
export const IAMSAR_CHAIN_MAX = 20;

/**
 * Baca daftar pencarian dari store — `ev.chain.count` EKSPLISIT (keputusan
 * operator via panel kumulatif; tanpa default diam-diam). POD per kolom:
 * input operator `ev.chain.nK.pod.cJ`; bila kosong dan K = pencarian aktif
 * (`ev.chain.active`) → POD dari hasil L-28 aktif (results.ev).
 */
function readIamsarChainSearches(
  store: IamsarFormStore,
  ev: IamsarEvResult | null,
): IamsarChainSearchInput[] {
  const count = parseInt(lookupValue(store, 'ev.chain.count').trim(), 10);
  if (!Number.isFinite(count) || count < 1) return [];
  const active = parseInt(lookupValue(store, 'ev.chain.active').trim(), 10);
  const activeOk = Number.isFinite(active) && active >= 1;
  const out: IamsarChainSearchInput[] = [];
  for (let k = 1; k <= Math.min(count, IAMSAR_CHAIN_MAX); k++) {
    out.push({
      label: lookupValue(store, `ev.chain.n${k}.label`),
      pocOld: lookupValue(store, `ev.chain.n${k}.pocOld`),
      pocNew: lookupValue(store, `ev.chain.n${k}.pocNew`),
      podByColumn: Array.from({ length: 5 }, (_, j) => {
        const raw = num(lookupValue(store, `ev.chain.n${k}.pod.c${j + 1}`));
        if (raw !== null) return raw;
        if (activeOk && active === k) return ev?.columns[j]?.pod ?? null;
        return null;
      }),
    });
  }
  return out;
}

/** Distribusi POC awal per sub-area (%, hari 1) — keputusan operator. */
function readIamsarChainDist(store: IamsarFormStore): string[] {
  return Array.from({ length: 5 }, (_, j) => lookupValue(store, `ev.chain.dist.c${j + 1}`));
}

/**
 * Input peta standar A–J (Batch 5) dari store — huruf peta
 * `ev.chain.map.grid` EKSPLISIT (kosong = fitur tidak aktif; pola keputusan
 * tercatat Batch 4). Penugasan sel → kolom `ev.chain.map.assign.rRcC`
 * ('c1'..'c5') dan fraksi parsial sel `ev.chain.map.frac.rRcC` (0..1,
 * kosong = 1 — catatan parsial L-30) = keputusan operator. POD per hari
 * SAMA dengan chain sub-area (readIamsarChainSearches).
 */
function buildIamsarProbMapInput(
  store: IamsarFormStore,
  searches: IamsarChainSearchInput[],
): IamsarProbMapChainInput {
  const letter = lookupValue(store, 'ev.chain.map.grid').trim().toUpperCase();
  const grid = letter ? iamsarProbMapGrid(letter) : null;
  const podByDay = searches.map((s) => s.podByColumn ?? []);
  const pocNewByDay = searches.map((s) => num(s.pocNew));
  if (!grid) {
    return { grid: null, podByDay, pocNewByDay, assigns: [], fracs: [] };
  }
  const assigns = grid.cells.map((cell) => {
    const raw = lookupValue(store, `ev.chain.map.assign.r${cell.r + 1}c${cell.c + 1}`).trim();
    if (raw === '') return null;
    const m = /^c([1-5])$/.exec(raw);
    return m ? parseInt(m[1], 10) : -1; // -1 → defect engine (tanpa nilai karangan)
  });
  const fracs = grid.cells.map((cell) => {
    const raw = lookupValue(store, `ev.chain.map.frac.r${cell.r + 1}c${cell.c + 1}`).trim();
    return raw === '' ? null : num(raw);
  });
  return { grid, podByDay, pocNewByDay, assigns, fracs };
}

export interface IamsarChainFeed {
  /** Baris 6 L-28 — POCt-old dari chain (string mentah operator). */
  pocOld: string | null;
  /** Baris 16 — POSc pencarian sebelum aktif (engine; 0 bila pencarian pertama). */
  prevPosc: number | null;
}

/**
 * Feed-forward L-28 dari chain — AKTIF hanya bila keputusan operator
 * `ev.chain.feed = 'ya'` (tercatat) DAN pencarian aktif valid; precedensi
 * override tercatat > feed > manual tetap berlaku (aturan b.2).
 */
export function iamsarChainFeed(
  store: IamsarFormStore,
  chain: IamsarPoscChainResult | null,
): IamsarChainFeed {
  if (lookupValue(store, 'ev.chain.feed') !== 'ya' || !chain) {
    return { pocOld: null, prevPosc: null };
  }
  const active = parseInt(lookupValue(store, 'ev.chain.active').trim(), 10);
  if (!Number.isFinite(active) || active < 1 || active > chain.searches.length) {
    return { pocOld: null, prevPosc: null };
  }
  const cur = chain.searches[active - 1];
  const pocOld = cur.pocOld !== null ? lookupValue(store, `ev.chain.n${active}.pocOld`) : null;
  const prevPosc = active > 1 ? (chain.searches[active - 2].posc ?? null) : 0;
  return { pocOld, prevPosc };
}

/**
 * Teks lintang Search Object (posisi awal worksheet Datum A.3, fallback
 * posisi insiden ADW A.2) — sumber belahan bumi otomatis Figure N-1.
 * Kosong bila kedua sumber belum diisi (jangan pakai koordinat SRU/perangkat).
 */
export function iamsarSearchObjectLatText(store: IamsarFormStore): string {
  const lat = lookupValue(store, 'lat').trim();
  if (lat !== '') return lat;
  return lookupValue(store, 'adw.A.2-lat').trim();
}

/** Hasil engine lengkap — panggilan murni, tanpa state global. */
export function buildIamsarResults(
  store: IamsarFormStore,
  /**
   * Snapshot instansi Alokasi Aset (udara/laut) — opsional. UI membaca
   * localStorage via readIamsarAssetAllocSnapshot() dan meneruskannya ke sini;
   * bila null/undefined → tanpa derivasi OSE/V/ETA (fail-closed — perilaku
   * lama). Sumber OSE tetap Air/Sea Asset Allocation (master prompt §6).
   */
  assetAlloc?: IamsarAssetAllocSnapshot | null,
): IamsarEngineResults {  // 1) ASW (K-19)
  const asw = computeIamsarAsw({
    rows: aswRowInputs(store),
    asweKts: lookupValue(store, 'asw.B.1'),
    justifyOver24h: lookupValue(store, 'asw.justify'),
  });

  // 2) AWA (K-10)
  const awa = computeIamsarAwa({ rows: awaRowInputs(store) });

  // 3) WC (K-26) — readback ASW (override > engine). Hemisfer OTOMATIS dari
  //    lintang Search Object (Datum worksheet A.3, fallback ADW A.2) per
  //    Figure N-1 — bukan keputusan operator; 'wc.hemi' manual hanya fallback
  //    bila koordinat belum ada. Divergence: nilai terisi operator menang
  //    (readback Figure N-1), kosong → default otomatis 30°/0° pita ekuator.
  const wcAswDirRaw = lookupComputed(store, 'wc.1-dir', asw.aswDirDegT !== null ? String(asw.aswDirDegT) : '');
  const wcAswSpdRaw = lookupComputed(store, 'wc.1-spd', asw.aswSpeedKts !== null ? String(asw.aswSpeedKts) : '');
  const wcSoLat = parseDegText(lookupValue(store, 'lat')) ?? parseDegText(lookupValue(store, 'adw.A.2-lat'));
  const wcAutoHemi = iamsarHemisphereFromLatitude(wcSoLat);
  const wcDivergenceRaw = lookupValue(store, 'wc.4');
  const wc = computeIamsarWc({
    aswDirDegT: num(wcAswDirRaw),
    aswSpeedKts: num(wcAswSpdRaw),
    driftKts: lookupValue(store, 'wc.3'),
    divergenceDeg: wcDivergenceRaw.trim() !== '' ? wcDivergenceRaw : iamsarAutoDivergenceDeg(wcAutoHemi),
    // Pita ekuator (10°N–10°S): divergence otomatis 0° → tanda hemisfer tak
    // berpengaruh; kirim 'north' agar engine tidak menandai hemisfer hilang.
    hemisphere: wcAutoHemi === 'equator' ? 'north' : wcAutoHemi ?? ((lookupValue(store, 'wc.hemi') as 'north' | 'south' | '') || ''),
  });

  // 4) TWC (K-22) — komponen B.3a dari hasil WC (override > engine)
  const b3aDirRaw = lookupComputed(store, 'twc.B.3a-dir', wc.wcDirDegT !== null ? String(wc.wcDirDegT) : '');
  const b3aSpdRaw = lookupComputed(store, 'twc.B.3a-spd', wc.wcSpeedKts !== null ? String(wc.wcSpeedKts) : '');
  const b3bRaw = lookupComputed(store, 'twc.B.3b', wc.wcSpeedKts !== null ? lookupValue(store, 'wc.7') : '');
  const twc = computeIamsarTwc({
    path: lookupValue(store, 'twc.path') as IamsarTwcInput['path'],
    observed: twcComponent(store, 'twc.A.2-dir', 'twc.A.2-spd', 'twc.A.3'),
    components: [
      twcComponent(store, 'twc.B.1b-dir', 'twc.B.1b-spd', 'twc.B.1c'),
      twcComponent(store, 'twc.B.2b-dir', 'twc.B.2b-spd', 'twc.B.2c'),
      { dir: b3aDirRaw, spd: b3aSpdRaw, err: b3bRaw },
      twcComponent(store, 'twc.B.4b-dir', 'twc.B.4b-spd', 'twc.B.4c'),
    ],
  });

  // 5) LW (K-28) — readback ASW
  const lw = computeIamsarLw({
    entryId: lookupValue(store, 'lw.entry'),
    aswDirDegT: num(lookupComputed(store, 'lw.1-dir', asw.aswDirDegT !== null ? String(asw.aswDirDegT) : '')),
    aswSpeedKts: num(lookupComputed(store, 'lw.1-spd', asw.aswSpeedKts !== null ? String(asw.aswSpeedKts) : '')),
    errSubLabel: lookupValue(store, 'lw.errSub'),
  });

  // 6) ADW (K-6/K-7) — pass 1 pesawat, pass 2 parasut-glide, part C
  const startPosA = {
    lat: parseDegText(lookupValue(store, 'adw.A.2-lat')),
    lng: parseDegText(lookupValue(store, 'adw.A.2-lng')),
  };
  const startPosAValid =
    startPosA.lat !== null && startPosA.lng !== null
      ? { lat: startPosA.lat, lng: startPosA.lng }
      : null;
  const incidentDateTime = {
    date: lookupValue(store, 'adw.A.1-date'),
    time: lookupValue(store, 'adw.A.1-time'),
  };
  const awaDir = awa.awaDirDegT;
  const awaSpd = awa.awaSpeedKts;
  const passInput = (pass: 'p1' | 'p2', startPos: { lat: number; lng: number } | null) => ({
    altMaxFt: lookupValue(store, `adw.${pass}.B.1`),
    altMinFt: lookupValue(store, `adw.${pass}.B.2`),
    glideRatio: lookupValue(store, `adw.${pass}.B.4`),
    tasKts: lookupValue(store, `adw.${pass}.B.5`),
    // B.6 — pass 1 (pesawat) dihitung (TASg×101/gr); pass 2 (parasut) dari
    // tabel N-13 (input manual) — sesuai teks form.
    ratedMode: (pass === 'p1' ? 'computed' : 'table') as 'computed' | 'table',
    ratedManual: lookupValue(store, `adw.${pass}.B.6`),
    descentHeadingDegT: lookupValue(store, `adw.${pass}.B.9`),
    awaDirDegT: awaDir,
    awaSpeedKts: awaSpd,
    startPos,
    incidentDateTime,
  });
  const adwPass1 = computeIamsarAdwPass(passInput('p1', startPosAValid));
  const adwPass2 = computeIamsarAdwPass(passInput('p2', adwPass1.endPos));
  const startPosC = {
    lat: parseDegText(lookupValue(store, 'adw.C.3-lat')),
    lng: parseDegText(lookupValue(store, 'adw.C.3-lng')),
  };
  const adwC = computeIamsarAdwC({
    altMaxFt: lookupValue(store, 'adw.C.4'),
    altMinFt: lookupValue(store, 'adw.C.5'),
    awaDirDegT: awaDir,
    awaSpeedKts: awaSpd,
    dp1Nm: lookupValue(store, 'adw.C.8'),
    dp2Nm: lookupValue(store, 'adw.C.9'),
    startPos: startPosC.lat !== null && startPosC.lng !== null ? { lat: startPosC.lat, lng: startPosC.lng } : null,
  });

  // 7) Datum (K-13/K-14) — nilai efektif: override > engine > manual
  const datumInput = buildDatumEngineInput(store, { asw, twc, lw, adwPass1, adwPass2, adwC });
  const datum = datumInput ? computeMarineDatum(datumInput) : null;

  // 8) Zta (L-1) — SR baca-balik Datum H.3; OSE/V/transit/ETA/sunset dari
  //    Alokasi Aset + modul sunset bila snapshot disediakan (master prompt
  //    §6/§7/§8); ketikan manual pada baris L-1 selalu menang (b.2).
  const zta = computeIamsarZta(
    {
      columns: ztaColumnInputs(store, {
        datumLeft: datum ? datum.datumLeft : null,
        datumRight: datum ? datum.datumRight : null,
        assetAlloc: assetAlloc ?? null,
      }),
      unit: (lookupValue(store, 'zta.unit') as 'metres' | 'feet' | '') || '',
    },
    datum ? datum.sr : null,
  );

  // 9) Widely diverging datums (L-4) — readback Zta/DD/E
  const wdd = computeIamsarWdd(
    {
      path: (lookupValue(store, 'wdd.path') as 'a' | 'b' | '') || '',
      zaLeft: lookupValue(store, 'wdd.5a'),
      zaRight: lookupValue(store, 'wdd.5b'),
    },
    { zta: zta.ztaNm2, dd: datum ? datum.ddNm : null, e: datum ? datum.e.E : null },
  );

  // 10) Effort allocation (L-7/L-8) — sumber Za = keputusan operator
  const eaSourceRaw = lookupValue(store, 'ea.source');
  const za =
    eaSourceRaw === 'wdd-left' ? (wdd.zaSplitTotal !== null ? lookupValue(store, 'wdd.5a') : '') :
    eaSourceRaw === 'wdd-right' ? (wdd.zaSplitTotal !== null ? lookupValue(store, 'wdd.5b') : '') :
    zta.ztaNm2 !== null ? String(zta.ztaNm2) : lookupValue(store, 'ea.1');
  const eaW = zta.columns.map((c) => c.wNm);
  const eaV = zta.columns.map((c) => (c.valid ? parseFloat(lookupValue(store, `ea.v${ZTA_COLS === 5 ? '' : ''}`)) ?? null : null));
  // V/T kolom EA = kolom Zta (baris 3/6) — baca dari hasil zta via input mentah.
  // V kosong di baris 3 L-1 → fallback V alokasi aset kolom itu (aturan b.2 —
  // derivasi §6 yang sama dengan tampilan baris 3), sehingga A = V×T×S dan
  // area 14.a/14.b mengalir otomatis tanpa ketikan V manual (permintaan
  // operator: worksheet hilir terisi dari data worksheet sebelumnya).
  const eaVCol: (number | null)[] = [];
  const eaTCol: (number | null)[] = [];
  for (let c = 1; c <= ZTA_COLS; c++) {
    const v = parseFloat(lookupValue(store, `zta.c${c}.r3`));
    const vFallback = zta.columns[c - 1]?.allocation?.vKts ?? null;
    eaVCol.push(Number.isFinite(v) && v >= 0 ? v : vFallback);
    eaTCol.push(zta.columns[c - 1]?.tH ?? null);
  }
  void eaV;
  const ea = computeIamsarEa({
    za,
    eNm: datum ? String(datum.e.E) : lookupValue(store, 'ea.2a'),
    lineLengthNm: wdd.lineLengthNm !== null ? String(wdd.lineLengthNm) : lookupValue(store, 'ea.lineL'),
    ddNm: datum ? String(datum.ddNm) : lookupValue(store, 'ea.dd'),
    datumKind: (lookupValue(store, 'ea.datumKind') as IamsarEaDatumKind | '') || '',
    fsMode: (lookupValue(store, 'ea.fsMode') as IamsarEaInput['fsMode']) || '',
    columns: Array.from({ length: ZTA_COLS }, (_, i) => {
      const sRaw = lookupValue(store, `ea.c${i + 1}.s`).trim();
      if (sRaw !== '') return { s: sRaw };
      // Fallback kolom S worksheet EA (aturan b.2 — manual menang): S rencana
      // pencarian alut pada lembar Alokasi Aset (sweepWidthNm) yang cocok
      // dengan kolom Zta tersebut.
      // PERBAIKAN "Zta belum ada nilai S" (laporan operator): kolom Zta yang
      // ter-alokasi lewat FALLBACK POSISI (r1/r2 kosong — iamsarAllocColumn-
      // Order) tidak pernah ditemukan matchAssetAllocation (identitas saja) →
      // S aset tidak pernah sampai kolom EA. Pakai alokasi yang SAMA dengan
      // kolom Zta (satu sumber — ztaColumnInputs) dulu; pencocokan identitas
      // tetap sebagai fallback kasus lama. Keduanya fail-closed §18.1 (route
      // rencana aktif belum lengkap → tanpa derivasi).
      const colAlloc = zta.columns[i]?.allocation
        ?? matchAssetAllocation(
          assetAlloc ?? null,
          lookupValue(store, `zta.c${i + 1}.r2`),
          lookupValue(store, `zta.c${i + 1}.r1`),
          eaColumnSnmResolver(store),
        );
      return { s: colAlloc?.sweepWidthNm != null ? String(colAlloc.sweepWidthNm) : '' };
    }),
    wByColumn: eaW,
    vByColumn: eaVCol,
    tByColumn: eaTCol,
    previousZrc: lookupValue(store, 'ea.prevZrc'),
    lbNm: lookupValue(store, 'ea.lb'),
    extension: (lookupValue(store, 'ea.ext') as IamsarEaInput['extension']) || '',
  });

  // 11) EA generalized (L-18/L-19)
  // DERIVASI trial 1/2/3 (laporan operator "worksheet Ea masih ada nilai yang
  // kosong") — nilai efektif b.2 (manual menang) dari helper di atas: baris 4
  // area sel = W×H; baris 5/10/15 area trial = target tercetak (Zt, 2×Zt,
  // 0.67×Zt); baris 8/13/18 POC dari peta standar App. M aktif; kurva POD
  // default 'P' bila operator belum melingkari. Tampilan resolver memakai
  // helper YANG SAMA (aturan B.10 — tampilan = engine).
  const egZtaVal = zta.ztaNm2 ?? (() => {
    const v = parseFloat(lookupValue(store, 'eg.zta').trim());
    return Number.isFinite(v) && v > 0 ? v : null;
  })();
  const eg = computeIamsarEaGeneralized({
    ztaNm2: zta.ztaNm2 !== null ? String(zta.ztaNm2) : lookupValue(store, 'eg.zta'),
    cellW: lookupValue(store, 'eg.cellW'),
    cellH: lookupValue(store, 'eg.cellH'),
    cellArea: iamsarEgCellAreaEffective(store),
    trials: ([1, 2, 3] as const).map((n) => ({
      area: iamsarEgTrialAreaEffective(store, egZtaVal, n),
      poc: iamsarEgTrialPocEffective(store, egZtaVal, n),
      mode: iamsarEgTrialModeEffective(store, n),
    })),
    bestChosen: lookupValue(store, 'eg.best'),
    // Baris 23 — W baca-balik baris 12 worksheet Zta (wiring antar worksheet,
    // permintaan operator "user tidak perlu cari-cari nilai di table"):
    // ketikan manual eg.w menang (aturan b.2); kotak kosong → W kolom Zta
    // pertama yang terhitung (L-18/L-19 memakai SATU W global — L-1
    // multi-kolom → kolom pertama yang sah, deterministik). Tanpa W di Zta
    // maupun eg.w → fail-closed (baris 23 So tetap kosong, tanpa angka rekaan).
    wNm: iamsarEgWReadback(store, zta),
    // Baris 24 — S per kolom: ketikan manual eg.cN.s menang (aturan b.2);
    // kotak kosong = S EFEKTIF kolom Zta/EA itu (manual ea.cN.s ?? S rencana
    // lembar Alokasi Aset yang cocok — wiring antar worksheet, permintaan
    // operator "user tidak perlu cari-cari nilai di table": A = V×S×T baris 25
    // mengalir tanpa ketikan ulang S di L-18/L-19).
    sByColumn: Array.from({ length: ZTA_COLS }, (_, i) => {
      const manual = lookupValue(store, `eg.c${i + 1}.s`).trim();
      if (manual !== '') return manual;
      const sNm = ea.columns[i]?.sNm ?? null;
      return sNm != null && sNm > 0 ? String(sNm) : '';
    }),
    vByColumn: eaVCol,
    tByColumn: eaTCol,
  } as IamsarEgInput);

  // 12) Search evaluation (L-28) — feed POSc/pocOld dari chain (keputusan
  //     operator `ev.chain.feed = 'ya'`) dengan precedensi override > feed >
  //     manual; pass 1 chain tanpa POD hari aktif → feed, pass 2 peta penuh.
  const chainPass1 = computeIamsarPoscChain({
    searches: readIamsarChainSearches(store, null),
    initialDistPercent: readIamsarChainDist(store),
  });
  const feed = iamsarChainFeed(store, chainPass1);
  // 12) Evaluation (L-28) — kolom W/S MIRROR worksheet hulu (aturan b.2,
  // permintaan operator "wiring antar worksheet"): kotak W kolom evaluasi
  // mengikuti W kolom Zta dengan fasilitas yang sama (nama cocok, atau indeks
  // sama bila identitas kolom kosong); kotak S mengikuti So hasil EA. Kotak
  // yang sudah diisi manual TIDAK disentuh.
  const evColumns = Array.from({ length: ZTA_COLS }, (_, i) => {
    const desig = lookupValue(store, `ev.c${i + 1}.desig`).trim();
    const fac = lookupValue(store, `ev.c${i + 1}.fac`).trim();
    const wManual = lookupValue(store, `ev.c${i + 1}.w`).trim();
    const sManual = lookupValue(store, `ev.c${i + 1}.s`).trim();
    const ztaIdx = zta.columns.findIndex((_, zi) => {
      const zd = lookupValue(store, `zta.c${zi + 1}.r1`).trim().toLowerCase();
      const zf = lookupValue(store, `zta.c${zi + 1}.r2`).trim().toLowerCase();
      if (desig !== '' && zd === desig.toLowerCase()) return true;
      if (fac !== '' && zf === fac.toLowerCase()) return true;
      return desig === '' && fac === '' && zi === i;
    });
    const w =
      wManual !== '' || ztaIdx < 0 || zta.columns[ztaIdx].wNm === null
        ? wManual
        : String(zta.columns[ztaIdx].wNm);
    const so = ztaIdx >= 0 ? ea.soByColumn[ztaIdx] ?? null : null;
    const s = sManual !== '' || so === null ? sManual : String(so);
    // Baris 1/2 — mirror identitas kolom Zta (laporan operator "baris 1/2
    // Evaluation kosong"): designation/facility mengikuti kolom Zta yang
    // cocok bila kotak evaluasi kosong (aturan b.2 — manual menang).
    const desigEff =
      desig !== '' || ztaIdx < 0 ? desig : lookupValue(store, `zta.c${ztaIdx + 1}.r1`).trim();
    const facEff =
      fac !== '' || ztaIdx < 0 ? fac : lookupValue(store, `zta.c${ztaIdx + 1}.r2`).trim();
    return {
      designation: desigEff,
      facility: facEff,
      w,
      s,
      podMode: (lookupValue(store, `ev.c${i + 1}.mode`) as 'I' | 'P' | '') || '',
    };
  });
  // Peta standar aktif (ev.chain.map.grid) — Σ POC awal tercetak (baris 6
  // L-28 fallback); POCT-new hari-1 membutuhkan POD kolom (dari ev sendiri)
  // → ev dihitung dua pass di bawah.
  const evMapGrid = iamsarProbMapGrid(lookupValue(store, 'ev.chain.map.grid').trim().toUpperCase());
  const evGridSumInitial =
    evMapGrid && evMapGrid.cells.length > 0 ? evMapGrid.printedTotalPct / 100 : null;
  const evPocOldEff =
    feed.pocOld !== null
      ? lookupComputed(store, 'ev.pocOld', feed.pocOld)
      : lookupValue(store, 'ev.pocOld').trim() !== ''
        ? lookupValue(store, 'ev.pocOld')
        // Fallback peta standar aktif: POCt-old = Σ POC awal sel peta
        // (Batch 5 — baris 6 L-28; feed/ketikan operator tetap menang).
        : evGridSumInitial !== null
          ? String(evGridSumInitial)
          : '';
  const evPocNewManual = lookupValue(store, 'ev.pocNew').trim();
  const buildEvInput = (pocNewEff: string): IamsarEvInput =>
    ({
      columns: evColumns,
      mapId: lookupValue(store, 'ev.mapId'),
      cellW: lookupValue(store, 'ev.cellW'),
      cellH: lookupValue(store, 'ev.cellH'),
      scaleFrom: lookupValue(store, 'ev.scaleFrom'),
      scaleTo: lookupValue(store, 'ev.scaleTo'),
      pocOld: evPocOldEff,
      // Baris 14 — POCt-new: manual > Σ POC sel hari-1 hasil pembaruan peta
      // (wiring peta — permintaan operator).
      pocNew: evPocNewManual !== '' ? evPocNewManual : pocNewEff,
      previousPosc:
        feed.prevPosc !== null
          ? lookupComputed(store, 'ev.prevPosc', String(feed.prevPosc))
          : lookupValue(store, 'ev.prevPosc'),
    }) as IamsarEvInput;
  // Pass 1 — POD kolom (baris 10/11/12) tanpa peta.
  let ev = computeIamsarEvaluation(buildEvInput(''));

  // 13) POSc chain multi-pencarian (Batch 4) — pass 2 dengan POD hari aktif
  //     dari hasil L-28 (peta probabilitas per sub-area antar hari).
  const chainSearches = readIamsarChainSearches(store, ev);
  const evChain = computeIamsarPoscChain({
    searches: chainSearches,
    initialDistPercent: readIamsarChainDist(store),
  });

  // 14) Peta standar A–J per sel (Batch 5) — baris 13 L-28 pada grid standar
  //     Appendix M (registry probMap); penugasan sel → kolom & fraksi parsial
  //     = keputusan operator tercatat; POD per hari sama dengan chain B4.
  const evGrid = computeIamsarProbMapChain(buildIamsarProbMapInput(store, chainSearches));
  // Pass 2 — POCt-new (baris 14) dari Σ POC sel hari-1 peta; POS/POSc
  // (baris 15/16) terhitung penuh. Hanya bila operator belum mengetik
  // manual dan peta menghasilkan total yang sah.
  const evGridPocNew = evGrid.days?.[0]?.totalOut ?? null;
  if (evPocNewManual === '' && evGridPocNew !== null) {
    ev = computeIamsarEvaluation(buildEvInput(String(evGridPocNew)));
  }

  // 15) Penyiapan peta awal App. M (Batch 6) — E dari Datum H.2, width/length
  //     dari EA 14.a/14.b (readback ea hasil), huruf alternatif & divisions &
  //     cells = keputusan operator (kunci mpm.*).
  const mpm = computeIamsarMapPrep({
    eNm: datum ? datum.e.E : null,
    widthNm: ea.widthNm,
    lengthNm: ea.lengthNm,
    divisions: num(lookupValue(store, 'mpm.line.divisions')),
    letterChoice: lookupValue(store, 'mpm.letter'),
    areaCells: num(lookupValue(store, 'mpm.areaU.cells')),
  });

  return { datum, datumInput, asw, awa, twc, wc, lw, adwPass1, adwPass2, adwC, zta, wdd, ea, eg, ev, evChain, evGrid, mpm };
}

interface DatumFeedResults {
  /** Feed worksheet hulu App. K untuk nilai efektif Datum (Batch 1+2). */
  asw: IamsarAswResult | null;
  twc: IamsarTwcResult | null;
  lw: IamsarLwResult | null;
  adwPass1: IamsarAdwPassResult | null;
  adwPass2: IamsarAdwPassResult | null;
  adwC: IamsarAdwCResult | null;
}

/** Jumlah jarak glide ADW → TPE A.5 (heading tidak diketahui — MAP-04). */
export function adwGlideUncertaintyNm(results: DatumFeedResults): number | null {
  const parts: number[] = [];
  for (const pass of [results.adwPass1, results.adwPass2]) {
    if (pass && !pass.headingKnown && pass.glideUncertaintyNm !== null) {
      parts.push(pass.glideUncertaintyNm);
    }
  }
  return parts.length ? parts.reduce((a, b) => a + b, 0) : null;
}

/**
 * Input engine datum dari store — nilai efektif dengan precedensi
 * override > engine > manual (aturan b.2; perilaku manual R1 dipertahankan
 * bila worksheet hulu belum lengkap).
 */
/**
 * DEFAULT PANDUAN IAMSAR input TPE (Total probable error of position
 * worksheet, K-31) bila operator/AI belum mengisi — instruksi A.1/C.1:
 * "Tables N-1 and N-2 provide estimates of probable navigational fix error…
 * These values may be used when more accurate information is not available"
 * (GPS 0.1 NM), A.2/C.2 DR error rate Tabel N-3 (15% tipikal), A.3/C.3
 * jarak DR 0 — posisi awal FIX GPS (tanpa DR sejak fix; isi bila posisi
 * hasil dead reckoning). Tanpa fallback ini rantai Datum → peta mati
 * diam-diam (semua field TPE wajib terisi di buildMarineDatumInput).
 */
const IAMSAR_TPE_GUIDE_DEFAULTS = {
  fixErrorNm: '0.1',
  drRatePct: '15',
  drDistanceNm: '0',
  facilityFixErrorNm: '0.1',
} as const;

export function buildDatumEngineInput(
  store: IamsarFormStore,
  results: DatumFeedResults,
): ReturnType<typeof buildMarineDatumInput> {
  const legacy: IamsarWs1Inputs = { ...IAMSAR_WS1_DEFAULTS, ...store.values } as unknown as IamsarWs1Inputs;

  // GUARD ANTI-REKAAN + DERIVASI HULU (permintaan operator): posisi awal
  // (A.3) & drift interval (B.2) adalah DATA KASUS. Bila operator/AI belum
  // mengisi, turunkan dari worksheet hulu — A.3 = hasil ADW point B.14
  // (LKP Datum kasus Pesawat/Helikopter; fallback posisi insiden A.2 ADW),
  // B.2 = Total hours (D) worksheet ASW. Contoh kerja App. Q di
  // IAMSAR_WS1_DEFAULTS TETAP tidak boleh menggambar datum bila keduanya
  // tidak ada (MAP-02: "plot satu hasil datum sesuai input"). TPE tetap
  // boleh default panduan (diizinkan instruksi K-31 — Tabel N-1/N-2/N-3).
  const getVal = (key: string): string => lookupValue(store, key);
  const storedLat = getVal('lat').trim();
  const storedLng = getVal('lng').trim();
  const derivedPos = storedLat === '' || storedLng === ''
    ? deriveDatumStartPos(getVal, results.adwPass1, results.adwPass2)
    : null;
  const storedInterval = getVal('intervalHours').trim();
  const aswIntervalH = storedInterval === '' ? datumIntervalHoursFromAsw(results.asw) : null;
  if (
    ((storedLat === '' || storedLng === '') && derivedPos === null) ||
    (storedInterval === '' && aswIntervalH === null)
  ) {
    return null;
  }

  // Nilai efektif operator: override > store tercatat; kosong → fallback.
  // (lookupValue mengembalikan '' untuk kunci yang belum pernah ditulis —
  // tanpa fallback rantai Datum gagal diam-diam meski panduan memberi default.)
  const storedOr = (key: string, fallback: string): string => {
    const raw = lookupValue(store, key).trim();
    return raw !== '' ? raw : fallback;
  };

  // D — TWC efektif: override > jalur terpilih TWC > manual D.1/D.2.
  // Manual fallback TANPA contoh kerja (tidak ada arus rekaan pada kasus
  // nyata — TWC adalah data terukur; engine/ operator yang menyediakan).
  let twcDir = storedOr('twcDir', '');
  let twcSpeed = storedOr('twcSpeed', '');
  let twcError = storedOr('twcError', '');
  if (results.twc?.selected) {
    twcDir = lookupComputed(store, 'twcDir', String(results.twc.selected.dirDegT));
    twcSpeed = lookupComputed(store, 'twcSpeed', String(results.twc.selected.speedKts));
    twcError = lookupComputed(store, 'twcError', String(results.twc.selected.errorKts));
  }

  // E — LW efektif: override > engine LW > manual E.1/E.2/E.3
  let lwLeftDir = storedOr('lwLeftDir', '');
  let lwLeftSpeed = storedOr('lwLeftSpeed', '');
  let lwRightDir = storedOr('lwRightDir', '');
  let lwRightSpeed = storedOr('lwRightSpeed', '');
  let lwError = storedOr('lwError', '');
  if (results.lw?.left && results.lw.right) {
    lwLeftDir = lookupComputed(store, 'lwLeftDir', String(results.lw.left.dirDegT));
    lwLeftSpeed = lookupComputed(store, 'lwLeftSpeed', String(results.lw.left.speedKts));
    lwRightDir = lookupComputed(store, 'lwRightDir', String(results.lw.right.dirDegT));
    lwRightSpeed = lookupComputed(store, 'lwRightSpeed', String(results.lw.right.speedKts));
    if (results.lw.lwErrorKts !== null) {
      lwError = lookupComputed(store, 'lwError', String(results.lw.lwErrorKts));
    }
  }

  // E-A.5 — glide distance: ADW (heading tak diketahui) > manual te.A.5
  const glideFromAdw = adwGlideUncertaintyNm(results);
  const glideRaw = glideFromAdw !== null
    ? lookupComputed(store, 'te.A.5', String(glideFromAdw))
    : lookupValue(store, 'te.A.5');

  const merged: IamsarWs1Inputs = {
    ...legacy,
    // A.3 posisi awal Datum: isian operator/AI > derivasi worksheet hulu
    // (ADW B.14 pass aktif > posisi insiden A.2 ADW) — LKP Datum kasus
    // pesawat = hasil ADW B.14, BUKAN koordinat mentah soal.
    lat: storedLat !== '' ? storedLat : derivedPos ? String(Number(derivedPos.lat.toFixed(6))) : '',
    lng: storedLng !== '' ? storedLng : derivedPos ? String(Number(derivedPos.lng.toFixed(6))) : '',
    // B.2 drift interval: isian operator/AI > Total hours (D) worksheet ASW
    // (Σ jam jendela distress→datum — angka yang sama dengan kolom A.1-D).
    intervalHours: storedInterval !== '' ? storedInterval : aswIntervalH !== null ? aswIntervalH.toFixed(2) : '',
    twcDir,
    twcSpeed,
    twcError,
    lwLeftDir,
    lwLeftSpeed,
    lwRightDir,
    lwRightSpeed,
    lwError,
    fixErrorNm: storedOr('fixErrorNm', IAMSAR_TPE_GUIDE_DEFAULTS.fixErrorNm),
    drRatePct: storedOr('drRatePct', IAMSAR_TPE_GUIDE_DEFAULTS.drRatePct),
    drDistanceNm: storedOr('drDistanceNm', IAMSAR_TPE_GUIDE_DEFAULTS.drDistanceNm),
    facilityFixErrorNm: storedOr('facilityFixErrorNm', IAMSAR_TPE_GUIDE_DEFAULTS.facilityFixErrorNm),
  };
  const built = buildMarineDatumInput(merged);
  if (!built) return null;
  return {
    ...built,
    initial: {
      ...built.initial,
      glideDistanceNm: num(glideRaw) ?? undefined,
    },
    searchFacility: {
      ...built.searchFacility,
      drRatePct: num(lookupValue(store, 'te.C.2')) ?? undefined,
      drDistanceNm: num(lookupValue(store, 'te.C.3')) ?? undefined,
    },
  };
}

// ============================================================================
// Staleness per form (hulu → hilir)
// ============================================================================

/** Proyeksi kunci per form (termasuk kunci hulu) — dasar snapshot/stale. */
export const IAMSAR_FORM_KEY_PROJECTION: Record<string, string[]> = {
  'iamsar-asw': ['asw.'],
  'iamsar-awa': ['awa.'],
  'iamsar-wc': ['wc.', 'asw.'],
  'iamsar-twc': ['twc.', 'wc.', 'asw.'],
  'iamsar-lw': ['lw.', 'asw.'],
  'iamsar-adw': ['adw.', 'awa.'],
  'iamsar-total-e': ['fixErrorNm', 'drRatePct', 'drDistanceNm', 'facilityFixErrorNm', 'te.', 'aswdVeKts', 'intervalHours', 'adw.'],
  'iamsar-zta': ['zta.'],
  'iamsar-wdd': ['wdd.', 'zta.'],
  'iamsar-ea': ['ea.', 'zta.', 'wdd.'],
  'iamsar-ea-gen': ['eg.', 'zta.'],
  'iamsar-eval': ['ev.'],
  'iamsar-sap': ['sap.'],
  // CONTINUATION SHEET L-1 (addendum §1) — proyeksi kunci sama dengan lembar 1
  // (seluruh kolom global zta.* + header id.* terikat bersama).
  'iamsar-zta-s2': ['zta.'],
  'iamsar-zta-s3': ['zta.'],
  'iamsar-zta-s4': ['zta.'],
  'iamsar-zta-s5': ['zta.'],
  'iamsar-zta-s6': ['zta.'],
  // Batch 6 — penyiapan peta awal App. M; huruf alternatif (mpm.letter)
  // dipakai bersama M-1/M-4 → keduanya stale bila berganti.
  'iamsar-mpm-point': ['mpm.point.', 'mpm.letter'],
  'iamsar-mpm-line': ['mpm.line.', 'mpm.letter'],
  'iamsar-mpm-area-uniform': ['mpm.areaU.'],
  'iamsar-mpm-area-generalized': [],
  'iamsar-k13-datum': [
    'lat', 'lng', 'intervalHours', 'aswdVeKts', 'twcDir', 'twcSpeed', 'twcError',
    'lwLeftDir', 'lwLeftSpeed', 'lwRightDir', 'lwRightSpeed', 'lwError',
    'fixErrorNm', 'drRatePct', 'drDistanceNm', 'facilityFixErrorNm',
    'twc.', 'wc.', 'lw.', 'asw.', 'te.', 'adw.',
  ],
};

function projectedKey(store: IamsarFormStore, formId: string): string {
  const prefixes = IAMSAR_FORM_KEY_PROJECTION[formId] ?? [];
  const values: Record<string, string> = {};
  for (const [k, v] of Object.entries(store.values)) {
    if (prefixes.some((p) => k === p || k.startsWith(p))) values[k] = v;
  }
  const ovr = store.overrides.filter((o) => prefixes.some((p) => o.key === p || o.key.startsWith(p)));
  return JSON.stringify({ values, ovr });
}

/** Status stale per form: snapshot disahkan vs kunci proyeksi kini. */
export function iamsarFormStaleness(store: IamsarFormStore, formId: string): Ws1StaleState {
  const snap = store.snapshots[formId];
  if (!snap) return 'fresh';
  return ws1Staleness({ inputsKey: snap, result: '', at: 0 }, projectedKey(store, formId));
}

/** Sahkan snapshot form (kunci proyeksi saat ini). */
export function approveIamsarFormSnapshot(store: IamsarFormStore, formId: string): IamsarFormStore {
  return {
    ...store,
    snapshots: { ...store.snapshots, [formId]: projectedKey(store, formId) },
  };
}

/** Tarik snapshot form (hitung ulang). */
export function clearIamsarFormSnapshot(store: IamsarFormStore, formId: string): IamsarFormStore {
  const next = { ...store.snapshots };
  delete next[formId];
  return { ...store, snapshots: next };
}
