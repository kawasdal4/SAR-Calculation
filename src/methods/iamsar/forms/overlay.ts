/**
 * MESIN OVERLAY WORKSHEET IAMSAR — fungsi MURNI yang mengubah registry +
 * store terpusat + hasil engine menjadi daftar item overlay (teks isian &
 * lingkaran "circle one") dalam KOORDINAT HALAMAN PDF (pt, y-naik).
 *
 * Dipakai identik oleh:
 *  - layar (SVG overlay — pt dikali faktor skala px/pt saat render), dan
 *  - ekspor PDF (overlayFormItems — pdf-lib menggambar di pt langsung),
 * sehingga posisi/ukuran/warna keduanya identik di semua zoom (aturan B.10).
 * Ukuran teks isian dihitung dari lebar masing-masing kotak, lalu semua
 * overlay teks pada satu form memakai ukuran terkecil yang diperlukan form
 * itu agar besar huruf/angka tetap seragam di setiap worksheet.
 *
 * Precedensi nilai (aturan b.2): input = override tercatat > nilai mentah
 * store; computed = override tercatat > engine (lewat resolver per form).
 * Field kosong tidak menghasilkan item apa pun (aturan B.8). Nilai yang
 * tidak muat pada ukuran minimum TIDAK dipotong — field dilewati dan
 * dilaporkan sebagai peringatan "perlu kalibrasi" (aturan B.5).
 */
import type { IamsarFormStore } from '@/lib/sar/iamsarFormState';
import { lookupValue } from '@/lib/sar/iamsarFormState';
import { parseDegText } from '@/lib/sar/iamsarWs1State';
import type {
  IamsarEngineResults,
  IamsarFormField,
  IamsarFormDef,
  IamsarFormResolver,
} from './types';
import {
  circleGeometry,
  fillMaxWidth,
  fillTextPlacement,
  fitFillText,
  helveticaBoldTextWidth,
  FILL_BASELINE_OFFSET,
  FILL_FONT_MIN,
  FILL_PAD_LEFT,
} from './styleGuide';
import { activeAdwPassOf, buildAdwB7NoteSeed, fitNoteParts, type AdwNotePart } from './adwNotes';
import { deriveDatumStartPos } from './datumAutoFill';
import { deriveIamsarIdentityHeader } from './identityHeader';

/**
 * Kunci identitas bersama → id field header seragamnya — sumber fallback
 * derivasi lingkaran decision (kotak Search plan/ketentuan header yang sama).
 */
const IAMSAR_IDENTITY_FIELD_BY_KEY: Readonly<Record<string, string>> = {
  'id.searchPlan': 'header-search-plan',
  'id.caseNumber': 'header-case-number',
  'id.date': 'header-date',
  'id.datumNumber': 'header-datum-number',
};

export type OverlayColorKey = 'fill' | 'derived';

export type OverlayItem =
  | {
      kind: 'text';
      role: 'input' | 'derived';
      fieldId: string;
      storeKey?: string;
      page: number;
      cx: number;
      baselineY: number;
      text: string;
      size: number;
      width: number;
      color: OverlayColorKey;
    }
  | {
      kind: 'circle';
      fieldId: string;
      page: number;
      cx: number;
      cy: number;
      rx: number;
      ry: number;
      color: OverlayColorKey;
    }
  | {
      /**
       * CATATAN PENJABARAN — permintaan operator: penjabaran pembulatan
       * B.7 worksheet ADW tampil juga pada template asli (layar = ekspor),
       * PERSIS gaya worksheet ADW AusSAR: teks lurus slate, hasil
       * pembulatan TEBAL, panah → digambar VEKTOR (segmen {kind:'arrow'})
       * karena glyph U+2192 tidak ada di WinAnsi.
       */
      kind: 'note';
      fieldId: string;
      page: number;
      /** Teks polos tersanitasi WinAnsi (panah '->') — provenance/test. */
      text: string;
      /** Segmen render gaya AusSAR — SUMBER GAMBAR layar & ekspor. */
      parts: readonly AdwNotePart[];
      /** Jangkar KIRI teks (pt, x). */
      x: number;
      /** Baseline (pt, y-naik). */
      baselineY: number;
      size: number;
      width: number;
    };

export interface CalibrationWarning {
  fieldId: string;
  kind: 'overflow' | 'invalid-input';
  message: string;
}

export interface OverlayResult {
  items: OverlayItem[];
  warnings: CalibrationWarning[];
}

/**
 * Derajat desimal → teks DMS (derajat-menit-detik) DENGAN SIMBOL, TANPA
 * huruf belahan — format seragam seluruh worksheet profil IAMSAR (permintaan
 * operator, contoh "06° 30' 50\" S"): `06° 30' 50"`. Huruf N/S/E/W TIDAK
 * diketik pada kotak worksheet — belahan dilingkari pada template (aturan
 * C.1). Lintang 2 digit derajat, bujur 3 digit; menit & detik 2 digit bulat.
 */
export function formatDmsDisplay(
  deg: number,
  axis: 'lat' | 'lng',
): { text: string; hemi: 'N' | 'S' | 'W' | 'E' } {
  const hemi = axis === 'lat' ? (deg < 0 ? 'S' : 'N') : deg < 0 ? 'W' : 'E';
  const abs = Math.abs(deg);
  const d = Math.floor(abs);
  const minFull = (abs - d) * 60;
  const m = Math.floor(minFull);
  let s = Math.round((minFull - m) * 60);
  let dm = m;
  let dd = d;
  if (s >= 60) { s = 0; dm += 1; }
  if (dm >= 60) { dm = 0; dd += 1; }
  // Lintang 2 digit derajat ("06°"), bujur 3 digit ("105°") — persis contoh
  // operator "06° 30' 50\" S - 105° 03' 45\" E".
  const degTxt = String(dd).padStart(axis === 'lng' ? 3 : 2, '0');
  return {
    text: `${degTxt}° ${String(dm).padStart(2, '0')}' ${String(s).padStart(2, '0')}"`,
    hemi,
  };
}

/** Label DMS PENUH dengan huruf belahan — di luar kotak template (peta/UPS/
 *  panel readout), contoh "06° 30' 50\" S". */
export function formatDmsFull(deg: number, axis: 'lat' | 'lng'): string {
  const fmt = formatDmsDisplay(deg, axis);
  return `${fmt.text} ${fmt.hemi}`;
}

/** Pasangan lat-lng lengkap, contoh "06° 30' 50\" S - 105° 03' 45\" E". */
export function formatDmsPair(lat: number, lng: number): string {
  return `${formatDmsFull(lat, 'lat')} - ${formatDmsFull(lng, 'lng')}`;
}

/**
 * Tampilan koordinat dari teks store (aturan C.1): seragam DMS
 * (derajat-menit-detik) TANPA huruf N/S/W/E diketik — belahan jadi lingkaran.
 * Bila teks belum dapat diurai (sedang diketik) → tampilkan apa adanya
 * tanpa huruf belahan di ujung; lingkaran tidak digambar.
 */
export function formatCoordDisplay(
  raw: string,
  axis: 'lat' | 'lng',
): { text: string; hemi: 'N' | 'S' | 'W' | 'E' | null } {
  const text = raw.trim();
  if (!text) return { text: '', hemi: null };
  const deg = parseDegText(text);
  if (deg === null) {
    return { text: text.replace(/\s*[NSEWnsew]$/, ''), hemi: null };
  }
  const fmt = formatDmsDisplay(deg, axis);
  return { text: fmt.text, hemi: fmt.hemi };
}

/** Field koordinat (belahan dicirikan lingkaran, bukan huruf diketik). */
export function isCoordinateField(field: IamsarFormField): boolean {
  if (field.kind === 'input') {
    return field.storeKey === 'lat' || field.storeKey === 'lng' || /-(lat|lng)$/.test(field.id);
  }
  return /-(lat|lng)$/.test(field.id);
}

/** Axis koordinat field. */
export function coordinateAxis(field: IamsarFormField): 'lat' | 'lng' {
  if (field.kind === 'input' && (field.storeKey === 'lat' || field.storeKey === 'lng')) {
    return field.storeKey === 'lat' ? 'lat' : 'lng';
  }
  return field.id.endsWith('-lat') ? 'lat' : 'lng';
}

/** Teks pengeditan mentah untuk <input> (hemisfer dibuang — lingkaran yang menandai). */
export function rawEditText(field: IamsarFormField, store: IamsarFormStore): string {
  if (field.kind !== 'input' || !field.storeKey) return '';
  const raw = lookupValue(store, field.storeKey);
  if (isCoordinateField(field)) return raw.replace(/\s*[NSEWnsew]$/, '');
  return raw;
}

/** Nilai derajat engine untuk field koordinat COMPUTED yang dikenal —
 *  sumber belahan bila teks resolver tidak memuat huruf (format DMS kotak
 *  tidak mengetik huruf; belahan ditandai lingkaran). B.14 mengikuti pass
 *  aktif part B ('adw.pass' = p1/p2) — konsisten dengan resolver adw. */
function computedCoordDeg(
  fieldId: string,
  store: IamsarFormStore,
  results: IamsarEngineResults,
): number | null {
  const passResult = store.values['adw.pass'] === 'p2' ? results.adwPass2 : results.adwPass1;
  switch (fieldId) {
    // A.3 Datum kosong → kotak menampilkan derivasi worksheet hulu (B.14
    // pass aktif > posisi insiden A.2 ADW — datumAutoFill) → belahan
    // lingkaran mengikuti nilai yang benar-benar tampil (aturan C.2).
    case 'A.3-lat':
    case 'A.3-lng': {
      const pos = deriveDatumStartPos((k) => lookupValue(store, k), results.adwPass1, results.adwPass2);
      if (!pos) return null;
      return fieldId === 'A.3-lat' ? pos.lat : pos.lng;
    }
    case 'B.14-lat':
      return passResult?.endPos?.lat ?? null;
    case 'B.14-lng':
      return passResult?.endPos?.lng ?? null;
    case 'C.12-lat':
      return results.adwC?.endPos?.lat ?? null;
    case 'C.12-lng':
      return results.adwC?.endPos?.lng ?? null;
    case 'G.1-lat':
      return results.datum?.datumLeft.lat ?? null;
    case 'G.1-lng':
      return results.datum?.datumLeft.lng ?? null;
    case 'G.2-lat':
      return results.datum?.datumRight.lat ?? null;
    case 'G.2-lng':
      return results.datum?.datumRight.lng ?? null;
    default:
      return null;
  }
}

function hemiOfAxis(
  field: IamsarFormField,
  store: IamsarFormStore,
  results: IamsarEngineResults,
  resolve: IamsarFormResolver,
): 'N' | 'S' | 'W' | 'E' | null {
  const axis = coordinateAxis(field);
  if (field.kind === 'input' && field.storeKey) {
    const hemi = formatCoordDisplay(lookupValue(store, field.storeKey), axis).hemi;
    if (hemi) return hemi;
    // Store kosong → kotak A.3 menampilkan derivasi worksheet hulu (hasil
    // ADW B.14/insiden — datumAutoFill) → belahan mengikuti nilai tampil.
    const deg = computedCoordDeg(field.id, store, results);
    if (deg !== null && Number.isFinite(deg)) return formatDmsDisplay(deg, axis).hemi;
    return null;
  }
  // 1) Teks resolver memuat huruf belahan tercetak (override store yang
  //    menyertakan huruf, mis. "06° 30' 50\" S") → hormati apa adanya.
  const resolved = resolve(field, { store, results }).trim();
  const letter = resolved.match(/([NSEW])\s*$/)?.[1];
  if (letter === 'N' || letter === 'S' || letter === 'W' || letter === 'E') return letter;
  // 2) Data engine field koordinat computed yang dikenal (B.14/C.12/G.1/G.2)
  //    — belahan mengikuti nilai yang benar-benar ditampilkan di kotak.
  const deg = computedCoordDeg(field.id, store, results);
  if (deg !== null && Number.isFinite(deg)) return formatDmsDisplay(deg, axis).hemi;
  return null;
}

/**
 * Hitung seluruh item overlay untuk satu form — SATU sumber kebenaran
 * geometri & nilai (layar = ekspor = panel bawah).
 */
/**
 * Sanitasi WinAnsi untuk teks overlay — sumber tunggal (layar = ekspor).
 * Font standar ekspor (Helvetica-Bold) hanya meng-encode WinAnsi; simbol
 * isian umum ✓/✔/☑ (field check) dipetakan ke 'v', karakter lain di luar
 * WinAnsi → '?' — ekspor tidak pernah crash karena karakter isian.
 */
export function sanitizeWinAnsiText(text: string): string {
  const checked = text
    // Panah → tidak ada di WinAnsi — dipakai penjabaran B.7 gaya AusSAR
    // ("4797 ÷ 186.4 → 26 min"); layar memakai bentuk ekspor ('->') agar
    // identik di semua media.
    .replace(/→/g, '->')
    .replace(/[✓✔☑]/g, 'v');
  // ASCII tercetak + Latin-1 + tanda baca/ quotation WinAnsi umum.
  return checked.replace(/[^\x20-\x7E\u00A0-\u00FF\u2018\u2019\u201C\u201D\u2013\u2014\u2026\u20AC]/g, '?');
}

export function computeOverlayItems(
  form: IamsarFormDef,
  store: IamsarFormStore,
  results: IamsarEngineResults,
  resolve: IamsarFormResolver,
): OverlayResult {
  const items: OverlayItem[] = [];
  const warnings: CalibrationWarning[] = [];
  const fillCandidates: Array<{
    field: IamsarFormField;
    text: string;
    derivedOnInput: boolean;
    size: number;
    /** Kotak efektif (kotak asli + spill ke sel tetangga kosong sebaris). */
    line: { x0: number; x1: number; y: number };
    /** true bila kotak efektif lebih lebar dari kotak asli (teks rata kiri). */
    spilled: boolean;
  }> = [];
  // PASS 1 — teks efektif SEMUA field (juga yang kosong): dasar keputusan
  // spill PASS 2 (kalibrasi B5-rev — laporan operator "warning perlu
  // kalibrasi" pada nama sub-area/fasilitas L-1 yang lebih panjang dari
  // kolom tercetak): isian input TANPA satuan boleh melebar ke kotak
  // tetangga SEBARIS yang KOSONG (gap cetak ≤ 4 pt — hanya kolom tabel
  // L-1; teks rata kiri agar tetap berangkat dari kotaknya). Teks tetangga
  // yang terisi TIDAK pernah ditimpa; kotak ber-satuan tidak spill.
  type PreCandidate = { field: IamsarFormField; text: string; derivedOnInput: boolean } | null;
  const pres: PreCandidate[] = [];
  const fieldById = new Map(form.fields.map((f) => [f.id, f]));
  // KONDISI BERSIH (permintaan operator — setelah login / "Bersihkan Semua"):
  // store yang belum disentuh siapa pun → TANPA derivasi resolver, TANPA
  // hasil engine, TANPA lingkaran "circle one". Worksheet asli hanya berisi
  // isian store itu sendiri ('0' angka / '-' teks). Suntingan pertama
  // (withIamsarStoreEdited) membalik flag → perilaku normal kembali.
  const pristine = store.pristine === true;

  for (const field of form.fields) {
    if (field.kind === 'unbound') {
      pres.push(null);
      continue;
    }
    let text = '';
    let derivedOnInput = false;
    if (field.kind === 'input') {
      if (!field.storeKey) {
        pres.push(null);
        continue;
      }
      const raw = lookupValue(store, field.storeKey);
      // Nilai efektif = RESOLVER form (manual > fallback engine kolom tertentu)
      // — layar = template asli = ekspor satu sumber dengan resolver. Kasus
      // yang diperbaiki: kolom "Number of hours" (A) worksheet ASW K-19
      // dihitung engine dari interval bila store kosong (contoh pengisian
      // profil AusSAR), tetapi overlay template asli hanya membaca nilai
      // mentah store sehingga kolom itu kosong di template/PDF. Nilai mentah
      // store tetap jadi cadangan bila resolver mengembalikan kosong.
      // Permintaan operator (Datum K-13): kotak A.2/B.1/A.3/B.2 yang kosong
      // menampilkan derivasi worksheet hulu (Distress Time ASW/ADW B.13,
      // posisi ADW B.14, Total hours ASW) — warna DERIVED supaya operator
      // tahu nilainya otomatis; ketikan manual tetap menimpa.
      const resolved = pristine ? '' : resolve(field, { store, results }).trim();
      const effective = resolved || raw.trim();
      derivedOnInput = raw.trim() === '' && resolved !== '';
      if (!effective) {
        // aturan B.8 — kosong tidak menggambar (tetap tercatat kosong untuk spill)
        pres.push(null);
        continue;
      }
      text = isCoordinateField(field)
        ? formatCoordDisplay(raw, coordinateAxis(field)).text || effective
        : effective;
    } else {
      text = pristine ? '' : resolve(field, { store, results });
      if (!text) {
        pres.push(null);
        continue;
      }
    }
    text = sanitizeWinAnsiText(text);
    pres.push({ field, text, derivedOnInput });
  }

  // PASS 2 — kotak efektif (spill B5-rev) + fit + kandidat gambar.
  const spillLineOf = (field: IamsarFormField, own: PreCandidate): { x0: number; x1: number; y: number } => {
    if (!own || field.kind !== 'input' || field.noUnit !== true || !field.line) return field.line;
    const row = form.fields.filter(
      (f) => f.id !== field.id && f.page === field.page && f.line && Math.abs(f.line.y - field.line.y) < 0.5,
    );
    const filled = (f: IamsarFormField): boolean => pres.some((p) => p !== null && p.field === f);
    let { x0, x1 } = field.line;
    const right = row
      .filter((f) => f.line.x0 >= field.line.x1 - 0.5 && f.line.x0 - field.line.x1 <= 4)
      .sort((a, b) => a.line.x0 - b.line.x0);
    let edge = x1;
    for (const f of right) {
      if (f.line.x0 - edge > 4 || filled(f)) break;
      edge = Math.max(edge, f.line.x1);
    }
    x1 = Math.max(x1, edge);
    const left = row
      .filter((f) => f.line.x1 <= field.line.x0 + 0.5 && field.line.x0 - f.line.x1 <= 4)
      .sort((a, b) => b.line.x1 - a.line.x1);
    let edgeL = x0;
    for (const f of left) {
      if (edgeL - f.line.x1 > 4 || filled(f)) break;
      edgeL = Math.min(edgeL, f.line.x1);
    }
    x0 = Math.min(x0, edgeL);
    return x0 === field.line.x0 && x1 === field.line.x1 ? field.line : { x0, x1, y: field.line.y };
  };

  for (const own of pres) {
    if (!own) continue;
    const { field, text, derivedOnInput } = own;
    const effLine = spillLineOf(field, own);
    const boxW = effLine.x1 - effLine.x0;
    const fit = fitFillText(text, fillMaxWidth(boxW, field.noUnit === true));
    if (!fit.fits) {
      // aturan B.5 — jangan potong: tandai & lewati (peringatan di panel bawah)
      warnings.push({
        fieldId: field.id,
        kind: 'overflow',
        message: `Isian "${text}" tidak muat pada kotak ${field.id} (${boxW.toFixed(
          1,
        )} pt) bahkan pada ${fit.size} pt — perlu kalibrasi/kolom lebih lebar.`,
      });
      continue;
    }
    fillCandidates.push({
      field,
      text,
      derivedOnInput,
      size: fit.size,
      line: effLine,
      spilled: effLine !== field.line,
    });
  }

  // Seragamkan besar semua huruf/angka di worksheet aktif mengikuti nilai
  // terkecil yang diperlukan salah satu isian. Ukur ulang lebar pada ukuran
  // bersama agar pemusatan layar dan ekspor tetap memakai geometri yang sama.
  // Kalibrasi B5-rev: field yang mengecil DI BAWAH floor normal
  // (FILL_FONT_MIN — teks lebih panjang dari kolom tercetak) TIDAK diseret
  // ke ukuran bersama dan TIDAK menyeret field lain — dirender pada ukuran
  // floor-nya sendiri (teks panjang tetap tampil tanpa memperkecil seluruh
  // worksheet).
  const normalCandidates = fillCandidates.filter((c) => c.size >= FILL_FONT_MIN);
  const worksheetFontSize = normalCandidates.length
    ? Math.min(...normalCandidates.map((candidate) => candidate.size))
    : fillCandidates.length
      ? Math.min(...fillCandidates.map((candidate) => candidate.size))
      : null;
  if (worksheetFontSize !== null) {
    for (const candidate of fillCandidates) {
      const { field, text, derivedOnInput } = candidate;
      const size = candidate.size < FILL_FONT_MIN ? candidate.size : worksheetFontSize;
      const width = helveticaBoldTextWidth(text, size);
      // Kalibrasi B5-rev: teks yang SPILL ke sel tetangga kosong rata KIRI
      // (berangkat dari kotak aslinnya — tidak melayang di kotak tetangga);
      // teks lain tetap rata tengah kotak (aturan B.3/B.4).
      const place = candidate.spilled
        ? {
            cx: candidate.line.x0 + FILL_PAD_LEFT + width / 2,
            baselineY: candidate.line.y + FILL_BASELINE_OFFSET,
          }
        : fillTextPlacement(candidate.line, width);
      items.push({
        kind: 'text',
        role: field.kind === 'input' && !derivedOnInput ? 'input' : 'derived',
        fieldId: field.id,
        storeKey: field.storeKey,
        page: field.page,
        cx: place.cx,
        baselineY: place.baselineY,
        text,
        size,
        width,
        color: field.kind === 'input' && !derivedOnInput ? 'fill' : 'derived',
      });
    }
  }

  // CATATAN PENJABARAN PEMBULATAN B.7 (worksheet ADW, permintaan operator):
  // penjabaran gaya worksheet ADW AusSAR tampil juga pada template asli —
  // hanya bila kotak B.7 benar-benar bernilai (aturan B.8: kosong tidak
  // menggambar apa pun) dan hasil engine pass AKTIF (adw.pass) lengkap.
  const b7Field = fieldById.get('B.7');
  if (b7Field) {
    const b7Shown = items.some((it) => it.kind === 'text' && it.fieldId === 'B.7');
    const pass = activeAdwPassOf(store.values);
    const passResult = pass === 'p1' ? results.adwPass1 : results.adwPass2;
    const seed = b7Shown ? buildAdwB7NoteSeed(b7Field, form.pageSize.w, passResult) : null;
    if (seed) {
      const fit = fitNoteParts(seed.parts, seed.maxW);
      if (!fit) {
        warnings.push({
          fieldId: 'B.7',
          kind: 'overflow',
          message: `Penjabaran B.7 "${seed.plainText}" tidak muat pada ruang kanan satuan (${seed.maxW.toFixed(
            1,
          )} pt) — perlu kalibrasi.`,
        });
      } else {
        items.push({
          kind: 'note',
          fieldId: 'B.7',
          page: b7Field.page,
          text: sanitizeWinAnsiText(seed.plainText),
          parts: seed.parts.map((p) =>
            p.kind === 'text'
              ? { kind: 'text' as const, text: sanitizeWinAnsiText(p.text), bold: p.bold }
              : p,
          ),
          x: seed.x,
          baselineY: seed.baselineY,
          size: fit.size,
          width: fit.width,
        });
      }
    }
  }

  // Lingkaran "circle one" (aturan C.2) — hanya bila nilai sumber cocok.
  // Kondisi bersih: tidak ada keputusan operator → tidak ada lingkaran.
  for (const circle of form.circles ?? []) {
    if (pristine) continue;
    if (circle.source.kind === 'identity') continue; // menunggu store v2
    if (circle.source.kind === 'decision') {
      // Keputusan operator: lingkaran pada huruf tercetak bila nilai kunci =
      // opsi. Ketentuan SAMA dengan kotaknya (aturan b.2): nilai store
      // menang; bila KOSONG dan kuncinya identitas header, ikuti derivasi
      // resolver (kasus nyata: default Search plan "A" baru dilingkari
      // begitu kasus diekstraksi — meski AI tidak mengirim id.searchPlan).
      const raw = lookupValue(store, circle.source.storeKey);
      const eff = raw.trim()
        ? raw
        : deriveIamsarIdentityHeader(
            IAMSAR_IDENTITY_FIELD_BY_KEY[circle.source.storeKey] ?? '',
            (k) => lookupValue(store, k),
          );
      if (eff !== circle.option) continue;
      const g = circleGeometry(circle.box);
      items.push({
        kind: 'circle',
        fieldId: circle.id,
        page: circle.page,
        cx: g.cx,
        cy: g.cy,
        rx: g.rx,
        ry: g.ry,
        color: 'fill',
      });
      continue;
    }
    const coordField = fieldById.get(circle.source.fieldId);
    if (!coordField) continue;
    if (hemiOfAxis(coordField, store, results, resolve) !== circle.option) continue;
    const g = circleGeometry(circle.box);
    items.push({
      kind: 'circle',
      fieldId: circle.id,
      page: circle.page,
      cx: g.cx,
      cy: g.cy,
      rx: g.rx,
      ry: g.ry,
      color: 'fill',
    });
  }

  return { items, warnings };
}
