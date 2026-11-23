/**
 * PROVENANCE TIPS FORM ASLI IAMSAR — spesifikasi tooltip hover per field
 * (permintaan operator kedua profil): angka = asal angka; rumus = proses
 * substitusi; tabel/kurva = nama + nomor; teks = keterangan isian.
 *
 * Kunci override computed TIDAK ditebak dari konvensi (asw memakai field.id,
 * twc/wc/k13/... memakai '<prefix>.<field.id>') — kunci ditemukan dengan
 * MEMPROBE resolver: override sentinel '##IAMSAR-OVR##' di pasang pada
 * kandidat kunci, lalu resolve dipanggil; kunci yang menghasilkan sentinel
 * adalah kunci resolver yang sesungguhnya (aturan: override tercatat >
 * engine, types.ts). Probe dimemoize per formId+fieldId.
 *
 * Fungsi murni (dipakai UI & test) — tanpa import React.
 */

import type { ProvenanceSpec } from '@/components/sar/provenance/ProvenanceTip';
import type {
  IamsarEngineResults,
  IamsarFormField,
  IamsarFormResolver,
} from './types';
import { formStoreFromValues, lookupValue, type IamsarFormStore } from '@/lib/sar/iamsarFormState';

const OVR_SENTINEL = '##IAMSAR-OVR##';

/** Prefix kunci override per formId (konvensi resolver — lihat probe). */
export const FORM_KEY_PREFIX: Record<string, string> = {
  'iamsar-awa': 'awa',
  'iamsar-asw': '', // asw memakai field.id langsung (tanpa prefix)
  'iamsar-adw': 'adw',
  'iamsar-twc': 'twc',
  'iamsar-wc': 'wc',
  'iamsar-lw': 'lw',
  'iamsar-k13-datum': 'k13',
  'iamsar-totalE': 'te',
  'iamsar-zta': 'zta',
  'iamsar-wdd': 'wdd',
  'iamsar-ea': 'ea',
  'iamsar-ea-gen': 'eg',
  'iamsar-eval': 'ev',
  'iamsar-mpm-point': 'mpm',
  'iamsar-mpm-line': 'mpm',
  'iamsar-mpm-areaU': 'mpm',
};

const probeMemo = new Map<string, string>();

/**
 * Kunci override computed field = kunci yang DIPAKAI resolver (terbukti lewat
 * probe sentinel). Kandidat: field.id lalu '<prefix>.<field.id>'.
 */
export function computedOverrideKey(
  formId: string,
  field: IamsarFormField,
  resolve: IamsarFormResolver,
  results: IamsarEngineResults,
): string {
  const memoKey = `${formId}::${field.id}`;
  const cached = probeMemo.get(memoKey);
  if (cached) return cached;
  const prefix = FORM_KEY_PREFIX[formId];
  const candidates = [field.id];
  if (prefix) candidates.unshift(`${prefix}.${field.id}`);
  for (const key of candidates) {
    const probeStore: IamsarFormStore = {
      values: {},
      overrides: [{ key, value: OVR_SENTINEL, reason: 'probe', at: 0 }],
      snapshots: {},
    };
    try {
      if (resolve(field, { store: probeStore, results }) === OVR_SENTINEL) {
        probeMemo.set(memoKey, key);
        return key;
      }
    } catch {
      /* resolver melempar untuk input kosong — lanjut kandidat berikutnya */
    }
  }
  return candidates[candidates.length - 1];
}

/** Ekstrak rujukan tabel/kurva dari teks note (mis. "Table N-12", "Figure N-5"). */
export function extractTableRefs(note: string): Array<{ name: string; no?: string }> {
  const re = /((?:Table|Tabel|Figure|Graf|Kurva|Appendix|App\.)\s+[A-Z]?-?\d+[a-zA-Z]?)/g;
  const found: Array<{ name: string; no?: string }> = [];
  for (const m of note.matchAll(re)) {
    const raw = m[1].replace(/\s+/g, ' ').trim();
    const [name, ...rest] = raw.split(' ');
    found.push({ name, no: rest.join(' ') || undefined });
  }
  return found;
}

/** Rumus terkurasi untuk computed key yang paling sering dipakai operator —
 *  key = `${formId}::${field.id}` (A.1-D ASW ≠ A.1-D AWA). */
export const CURATED_FORMULA: Record<string, { expr: string; steps: string[] }> = {
  // ASW (K-19) — kontribusi per interval & resultan
  'iamsar-asw::A.1-D': { expr: 'A.1 (D) = Σ jam per baris (interval perataan ASW)', steps: ['Setiap baris A.1: jam × kecepatan angin → kontribusi (NM)', 'D = jumlah seluruh jam interval'] },
  'iamsar-asw::A.1-E': { expr: 'A.1 (E) = arah resultan Σ vektor kontribusi (°T)', steps: ['Vektor kontribusi per baris dijumlahkan per komponen (E/N)', 'E = atan2(ΣE, ΣN) dinormalisasi 0–360°T'] },
  'iamsar-asw::A.1-F': { expr: 'A.1 (F) = magnitudo resultan Σ vektor kontribusi', steps: ['F = √(ΣE² + ΣN²)'] },
  'iamsar-asw::A.2-dir': { expr: 'A.2 (arah ASW) = E (°T)', steps: ['Hasil engine → input Datum C.1, WC baris 1, LW baris 1 (sinkron)'] },
  'iamsar-asw::A.2-spd': { expr: 'A.2 (laju ASW) = F / D (kts)', steps: ['ASW = total magnitudo kontribusi / total jam'] },
  // AWA (K-10)
  'iamsar-awa::A.1-D': { expr: 'A.1 (D) = Σ kft (total kehilangan altitude, ribuan kaki)', steps: ['Kontribusi per lapisan = kft × kecepatan', 'D = Σ kft seluruh lapisan'] },
  'iamsar-awa::A.1-E': { expr: 'A.1 (E) = arah resultan Σ vektor (°T)', steps: ['Vektor per lapisan dijumlahkan per komponen', 'E = atan2(ΣE, ΣN)'] },
  'iamsar-awa::A.1-F': { expr: 'A.1 (F) = magnitudo resultan Σ vektor (kts·kft)', steps: ['F = √(ΣE² + ΣN²)'] },
  'iamsar-awa::A.2-dir': { expr: 'A.2 (arah AWA) = E (°T)', steps: ['Hasil engine → ADW B.10/C.7 (instruksi K-11)'] },
  'iamsar-awa::A.2-spd': { expr: 'A.2 (laju AWA) = F / D', steps: ['AWA laju = magnitudo total / total kft'] },
  // TWC (K-22)
  'iamsar-twc::B.5-dir': { expr: 'B.5 (TWC arah) = TC ⊕ SC (°T)', steps: ['B.3a WC dari engine WC (K-26) — sinkron worksheet WC', 'B.4 OWC koreksi operator (input)', 'TWC = penjumlahan vektor komponen B.1–B.4'] },
  'iamsar-twc::B.5-spd': { expr: 'B.5 (TWC laju) = |Σ vektor| (kts)', steps: ['TWC = √(ΣE² + ΣN²) dari komponen TC/SC/WC/OWC'] },
  // Datum K-13/K-14
  'iamsar-k13-datum::C.1-dir': { expr: 'C.1 (arah ASW) = hasil ASW K-19 (°T)', steps: ['Sinkron dari worksheet ASW — override di sini hanya koreksi tercatat'] },
  'iamsar-k13-datum::C.1-spd': { expr: 'C.1 (laju ASW) = hasil ASW K-19 (kts)', steps: ['Sinkron dari worksheet ASW'] },
};

/**
 * Tip computed field — formula (proses substitusi) + asal angka + catatan
 * override manual. `override` ditampilkan bila operator sudah mengganti.
 */
export function iamsarComputedTip(
  formId: string,
  field: IamsarFormField,
  engineValue: string,
  provenanceSource: string | undefined,
  override: { value: string; reason: string; at: number } | null,
): ProvenanceSpec {
  const curated = CURATED_FORMULA[`${formId}::${field.id}`];
  const tables = extractTableRefs(field.note);
  const spec: ProvenanceSpec = {
    kind: 'formula',
    title: `${field.id} — hasil engine`,
    text:
      `Asal angka: engine ${provenanceSource ?? 'IAMSAR App. K'} dari input worksheet hulu yang sama (layar = MB = ekspor). ` +
      'Nilai ini DAPAT diinput manual (tombol pensil) — override tercatat dengan alasan wajib (aturan b.2) dan langsung sinkron ke seluruh worksheet, MoBo, peta/UPS, dan ekspor PDF.',
    formula: curated
      ? { expr: `${curated.expr} → nilai engine: ${engineValue || '—'}`, steps: [...curated.steps, ...(provenanceSource ? [`Provenance: ${provenanceSource}`] : [])] }
      : { expr: field.note, steps: provenanceSource ? [provenanceSource] : undefined },
    tableRef: tables[0],
    override,
  };
  return spec;
}

/**
 * Tip input field — keterangan apa yang harus diisi (kind teks) + rujukan
 * tabel bila note menyebutnya.
 */
export function iamsarInputTip(formId: string, field: IamsarFormField, store?: IamsarFormStore): ProvenanceSpec {
  const tables = extractTableRefs(field.note);
  const filledBy = store && field.storeKey && (store.aiFilled?.[field.storeKey]) ? ' — terakhir diisi asisten AI (suntingan manual mengganti sumbernya)' : '';
  return {
    kind: 'text',
    title: `${field.id} — isian worksheet`,
    text:
      `${field.note}. ` +
      'Isi manual di sheet (klik kotak pada halaman asli) atau via AI asisten/Generator Soal. Nilai langsung dipakai engine dan disinkronkan ke worksheet hilir, MoBo, peta/UPS, dan ekspor.' +
      filledBy,
    tableRef: tables[0],
  };
}

/** Tip generik nilai tabel (Appendix) — untuk wiring komponen lain. */
export function tableValueTip(tableName: string, tableNo: string, asal: string): ProvenanceSpec {
  return {
    kind: 'table',
    title: tableName,
    tableRef: { name: tableName, no: tableNo },
    text: `${asal} — klik nilai untuk membuka tabel referensi di Appendix dan mengubahnya (TableValue).`,
  };
}

/** Nilai efektif input (override > manual) untuk tampilan ringkas. */
export function effectiveInputValue(store: IamsarFormStore, key: string): string {
  return lookupValue(store, key);
}
