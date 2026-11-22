/**
 * MESIN OVERLAY WORKSHEET AusSAR — fungsi MURNI, logika identik dengan
 * overlay IAMSAR (src/methods/iamsar/forms/overlay.ts) tetapi TANPA impor
 * store/engine IAMSAR: store view = snapshot adapter AusSAR
 * (Record<string,string>) dan resolver per form membaca snapshot itu.
 *
 * Dipakai identik oleh layar (SVG overlay) dan ekspor PDF (overlay pt
 * langsung) sehingga posisi/ukuran/warna identik di semua zoom.
 *
 * Aturan nilai (sama dengan IAMSAR): input = snapshot; computed = resolver;
 * field kosong tidak menghasilkan item; teks yang tidak muat pada ukuran
 * minimum TIDAK dipotong — dilaporkan "perlu kalibrasi" (B.5).
 */
import type {
  AusSarFormField,
  AusSarFormDef,
  AusSarFormResolver,
  AusSarStoreView,
} from './types';
import {
  circleGeometry,
  fillMaxWidth,
  fillTextPlacement,
  fitFillText,
  FILL_COLOR,
  FILL_COLOR_DERIVED,
} from '@/methods/iamsar/forms/styleGuide';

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

/** Baca kunci snapshot — adapter AusSAR tanpa store IAMSAR. */
export function lookupSnapshot(store: AusSarStoreView, key: string): string {
  return Object.prototype.hasOwnProperty.call(store, key) ? store[key] : '';
}

/** Derajat desimal → teks derajat-menit TANPA huruf belahan (aturan C.1). */
export function formatDmDisplay(
  deg: number,
  axis: 'lat' | 'lng',
): { text: string; hemi: 'N' | 'S' | 'W' | 'E' } {
  const hemi = axis === 'lat' ? (deg < 0 ? 'S' : 'N') : deg < 0 ? 'W' : 'E';
  const abs = Math.abs(deg);
  const d = Math.floor(abs);
  const m = (abs - d) * 60;
  const degTxt = axis === 'lng' ? String(d).padStart(3, '0') : String(d);
  return { text: `${degTxt}-${m.toFixed(1).padStart(4, '0')}`, hemi };
}

/**
 * Tampilan koordinat dari teks snapshot: terima "6-07.8", "6.13", atau
 * derajat desimal — seragamkan ke derajat-menit 1 desimal tanpa huruf
 * belahan (belahan jadi lingkaran bila kotaknya tercetak).
 */
export function formatCoordDisplay(
  raw: string,
  axis: 'lat' | 'lng',
): { text: string; hemi: 'N' | 'S' | 'W' | 'E' | null } {
  const text = raw.trim();
  if (!text) return { text: '', hemi: null };
  const deg = parseCoordinateText(text);
  if (deg === null) {
    return { text: text.replace(/\s*[NSEWnsew]$/, ''), hemi: null };
  }
  const fmt = formatDmDisplay(deg, axis);
  return { text: fmt.text, hemi: fmt.hemi };
}

/**
 * Urai teks koordinat → derajat desimal (null bila gagal). Bentuk diterima:
 * "6-07.8", "6°07.8′", "6 07.8", "6.13", "06-07.8 S" (belahan dibuang).
 * Fungsi lokal murni — TIDAK mengimpor modul state IAMSAR.
 */
export function parseCoordinateText(raw: string): number | null {
  const cleaned = raw.trim().replace(/\s*[NSEWnsew]\s*$/, '').replace(/[°′'"]/g, ' ').trim();
  if (!cleaned) return null;
  const dm = cleaned.match(/^(-?\d+(?:\.\d+)?)\s*[-\s]\s*(\d+(?:\.\d+)?)$/);
  if (dm) {
    const d = Math.abs(parseFloat(dm[1]));
    const m = parseFloat(dm[2]);
    if (!Number.isFinite(d) || !Number.isFinite(m) || m >= 60) return null;
    const sign = cleaned.trim().startsWith('-') ? -1 : 1;
    return sign * (d + m / 60);
  }
  const dec = parseFloat(cleaned);
  return Number.isFinite(dec) ? dec : null;
}

/** Field koordinat (belahan dicirikan lingkaran, bukan huruf diketik). */
export function isCoordinateField(field: AusSarFormField): boolean {
  return /-(lat|lng)$/.test(field.id);
}

/** Axis koordinat field. */
export function coordinateAxis(field: AusSarFormField): 'lat' | 'lng' {
  return field.id.endsWith('-lat') ? 'lat' : 'lng';
}

/** Teks pengeditan mentah untuk <input> (hemisfer dibuang — C.1). */
export function rawEditText(field: AusSarFormField, store: AusSarStoreView): string {
  if (field.kind !== 'input' || !field.storeKey) return '';
  const raw = lookupSnapshot(store, field.storeKey);
  if (isCoordinateField(field)) return raw.replace(/\s*[NSEWnsew]$/, '');
  return raw;
}

/**
 * Sanitasi WinAnsi untuk teks overlay — sumber tunggal (layar = ekspor).
 * Identik dengan overlay IAMSAR: ✓/✔/☑ → 'v', di luar WinAnsi → '?'.
 */
export function sanitizeWinAnsiText(text: string): string {
  const checked = text.replace(/[✓✔☑]/g, 'v');
  // eslint-disable-next-line no-control-regex
  return checked.replace(/[^\x20-\x7E\u00A0-\u00FF\u2018\u2019\u201C\u201D\u2013\u2014\u2026\u20AC]/g, '?');
}

/**
 * Hitung seluruh item overlay untuk satu form — SATU sumber kebenaran
 * geometri & nilai (layar = ekspor). Logika sama dengan computeOverlayItems
 * IAMSAR; lingkaran kind 'identity' tidak ada di AusSAR (tidak didefinisikan).
 */
export function computeOverlayItems(
  form: AusSarFormDef,
  store: AusSarStoreView,
  resolve: AusSarFormResolver,
): OverlayResult {
  const items: OverlayItem[] = [];
  const warnings: CalibrationWarning[] = [];
  const fieldById = new Map(form.fields.map((f) => [f.id, f]));

  for (const field of form.fields) {
    if (field.kind === 'unbound') continue;
    let text = '';
    if (field.kind === 'input') {
      if (!field.storeKey) continue;
      const raw = lookupSnapshot(store, field.storeKey);
      if (!raw.trim()) continue; // aturan B.8 — kosong tidak menggambar
      text = isCoordinateField(field)
        ? formatCoordDisplay(raw, coordinateAxis(field)).text
        : raw;
    } else {
      text = resolve(field, { store });
      if (!text) continue;
    }
    text = sanitizeWinAnsiText(text);

    const boxW = field.line.x1 - field.line.x0;
    const fit = fitFillText(text, fillMaxWidth(boxW, field.noUnit === true));
    if (!fit.fits) {
      warnings.push({
        fieldId: field.id,
        kind: 'overflow',
        message: `Isian "${text}" tidak muat pada kotak ${field.id} (${boxW.toFixed(
          1,
        )} pt) bahkan pada ${fit.size} pt — perlu kalibrasi/kolom lebih lebar.`,
      });
      continue;
    }
    const place = fillTextPlacement(field.line);
    items.push({
      kind: 'text',
      role: field.kind === 'input' ? 'input' : 'derived',
      fieldId: field.id,
      storeKey: field.storeKey,
      page: field.page,
      cx: place.cx,
      baselineY: place.baselineY,
      text,
      size: fit.size,
      width: fit.width,
      color: field.kind === 'input' ? 'fill' : 'derived',
    });
  }

  // Lingkaran "circle one" (aturan C.2) — hanya bila nilai sumber cocok.
  for (const circle of form.circles ?? []) {
    if (circle.source.kind === 'decision') {
      if (lookupSnapshot(store, circle.source.storeKey) !== circle.option) continue;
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
    const axis = coordinateAxis(coordField);
    const hemi = coordField.kind === 'input' && coordField.storeKey
      ? formatCoordDisplay(lookupSnapshot(store, coordField.storeKey), axis).hemi
      : (() => {
          const deg = parseFloat(resolve(coordField, { store }));
          return Number.isFinite(deg) ? formatDmDisplay(deg, axis).hemi : null;
        })();
    if (hemi !== circle.option) continue;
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
