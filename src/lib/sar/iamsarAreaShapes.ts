/**
 * GEOMETRI ADJUSTED SEARCH AREA — IAMSAR 2022 Vol II App. L (prompt §5).
 *
 * Sumber rumus (VERIFIED, prompt §5.2–§5.5 + Appendix L-9..L-13):
 *  - Single point datum : R = √(At)/2 (baris 13); Length = 2R; Width = 2R.
 *    Lingkaran konstruksi R pada datum; persegi membatasi lingkaran; persegi
 *    diputar agar legs sejajar arah gerak search object (orientasi =
 *    keputusan operator, kunci `ea.orientation`).
 *  - Leeway divergence  : R = [√(DD² + 4·At) − DD] / 4; Length = 2R + DD;
 *    Width = 2R. Lingkaran R pada masing-masing datum. Pilihan bentuk:
 *    "single rectangle" (teks/caption Fig L-2, DD < 4E) atau "two squares"
 *    (Fig L-3, DD > 4E). Teks/caption vs gambar pada salinan manual yang
 *    diperiksa TERTUKAR (prompt §5.3) — karenanya bentuk TIDAK pernah
 *    di-generate diam-diam: pilihan (`ea.areaShape`) + konfirmasi
 *    (`ea.areaShapeConfirmed`) wajib; hanya saran default mengikuti
 *    uraian teks/caption.
 *  - Line datum         : R = At / (2·Lb); Width = 2R; Length bergantung
 *    extension (tanpa = Lb; satu = R + Lb; dua = 2R + Lb). Lingkaran R
 *    berpusat pada UJUNG BASE LINE yang diperpanjang (satu) atau keduanya
 *    (dua) — BUKAN ujung datum line hasil ekstensi E (beda base line vs
 *    datum line, prompt §5.4 catatan). Tanpa extension → tanpa lingkaran.
 *  - Generalized distribution: TIDAK memakai bentuk lingkaran R — return
 *    poligon kosong + pesan (penanganan lewat worksheet L-18/L-19, prompt
 *    §5.5; jangan memaksakan kotak radius datum titik tunggal).
 *
 * Semua geometri WGS-84 via upsDirect (elipsoid) — tanpa koordinat rekaan.
 * Tanpa input sah → return poligon kosong + warnings (fail-closed, prompt
 * §8.5), geometri final hanya digambar bila keputusan lengkap.
 */
import { upsDirect } from '@/lib/sar/upsGeodesic';
import { distanceNm, normalizeAngle, type LatLng } from '@/lib/sar/geo';
import { computeIamsarSapCorners } from '@/methods/iamsar/engine/sapL23';

export type IamsarAreaDatumKind = 'point' | 'leeway' | 'line' | '';
export type IamsarAreaShapeChoice = '' | 'rectangle' | 'squares';
export type IamsarAreaExtension = '' | 'none' | 'one' | 'two';
export type IamsarAreaExtEnd = '' | 'a' | 'b';

export interface IamsarAreaShapesInput {
  /** Jenis distribusi datum — keputusan operator (`ea.datumKind`). */
  datumKind: IamsarAreaDatumKind;
  /** Endpoint datum (line datum = ujung base line; leeway = datum kiri/kanan). */
  datumLeft: LatLng | null;
  datumRight: LatLng | null;
  /** Separation DD (Datum G.3, NM). */
  ddNm: number | null;
  /** Total probable error E (Datum H.2, NM). */
  eNm: number | null;
  /** Radius R hasil engine EA baris 13 (NM). */
  rNm: number | null;
  /** Panjang/lebar engine L-8 (NM) — dipakai bila terisi, validasi dengan R. */
  lengthNm: number | null;
  widthNm: number | null;
  /** Orientasi area °T — keputusan operator (`ea.orientation`). */
  orientationDegT: number | null;
  /** Extension base line (`ea.extension`). */
  extension: IamsarAreaExtension;
  /** Ujung yang diperpanjang bila extension 'one' (`ea.extEnd`). */
  extEnd: IamsarAreaExtEnd;
  /** Pilihan bentuk leeway (`ea.areaShape`). */
  shapeChoice: IamsarAreaShapeChoice;
  /** Konfirmasi perencana/SMC atas pilihan bentuk (`ea.areaShapeConfirmed`). */
  shapeConfirmed: boolean;
}

export interface IamsarAreaShapePolygon {
  points: LatLng[];
  /** Label pada poligon (dimensi NM). */
  label: string;
  designation: string;
}

export interface IamsarAreaShapeCircle {
  center: LatLng;
  radiusNm: number;
  /** Label lingkaran konstruksi (sumber baris 13 EA). */
  label: string;
}

export interface IamsarAreaShapesResult {
  polygons: IamsarAreaShapePolygon[];
  /** Lingkaran konstruksi R (bukan batas akhir area). */
  circles: IamsarAreaShapeCircle[];
  /** Corner points geometri final (urut; untuk SAP corner-point L-23). */
  corners: LatLng[];
  /** Bentuk final yang digambar (null = belum sah untuk digambar). */
  shape: 'rectangle' | 'squares' | null;
  /** Saran mengikuti uraian teks/caption (DD<4E rect, DD>4E squares). */
  suggestedShape: 'rectangle' | 'squares' | null;
  ddNm: number | null;
  eNm: number | null;
  /** Separation ratio SR = DD/E (null bila salah satu kurang). */
  sr: number | null;
  warnings: string[];
  /** Catatan konflik Fig L-2/L-3 (tampil bila kind leeway & DD+E ada). */
  note: string | null;
}

const RAD = 'R - baris 13 Effort Allocation worksheet (L-7)';
const cornerRect = (
  center: LatLng,
  lengthNm: number,
  widthNm: number,
  orientationDegT: number,
): LatLng[] => computeIamsarSapCorners({ designation: 'A', center, lengthNm, widthNm, orientationDegT }).corners.map((c) => c.pos);

/**
 * Bangun geometri adjusted search area. Fungsi murni — fail-closed:
 * tanpa data sah, polygons/circles/corners kosong + warnings menjelaskan
 * worksheet/field yang kurang (TIDAK ada angka rekaan).
 */
export function buildIamsarAreaShapes(input: IamsarAreaShapesInput): IamsarAreaShapesResult {
  const warnings: string[] = [];
  const polygons: IamsarAreaShapePolygon[] = [];
  const circles: IamsarAreaShapeCircle[] = [];
  const kind = input.datumKind;

  const sr = input.ddNm !== null && input.eNm !== null && input.eNm > 0 ? input.ddNm / input.eNm : null;

  // Generalized distribution — bukan bentuk radius R (prompt §5.5).
  if (kind === '') {
    if (input.ddNm !== null || input.eNm !== null || input.rNm !== null) {
      warnings.push('ea.datumKind belum dipilih — jenis distribusi datum wajib diputuskan sebelum geometri area digambar.');
    }
    return { polygons, circles, corners: [], shape: null, suggestedShape: null, ddNm: input.ddNm, eNm: input.eNm, sr, warnings, note: null };
  }
  if (kind === 'leeway') {
    let note: string | null = null;
    let suggested: 'rectangle' | 'squares' | null = null;
    if (input.ddNm !== null && input.eNm !== null) {
      // Default mengikuti uraian teks/caption (bukan keputusan otomatis):
      // DD < 4E → single rectangle (Fig L-2); DD > 4E → two squares (Fig L-3).
      suggested = input.ddNm < 4 * input.eNm ? 'rectangle' : input.ddNm > 4 * input.eNm ? 'squares' : null;
      note =
        `DD ${input.ddNm.toFixed(1)} NM vs 4×E ${(4 * input.eNm).toFixed(1)} NM — teks/caption: DD<4E → single rectangle (Fig L-2), ` +
        'DD>4E → two squares (Fig L-3). Gambar pada salinan manual tampak TERTUKAR terhadap teks — pilihan bentuk wajib ' +
        'disimpan & dikonfirmasi perencana/SMC (tidak ada generate otomatis).';
    }
    // Lingkaran konstruksi R pada tiap datum — instruksi worksheet L-12
    // (konstruksi pembentuk kotak, bukan batas akhir).
    if (input.rNm !== null && input.rNm > 0) {
      for (const [idx, d] of [input.datumLeft, input.datumRight].entries()) {
        if (d) circles.push({ center: d, radiusNm: input.rNm, label: `R ${input.rNm.toFixed(1)} nm — ${RAD} (datum ${idx === 0 ? 'kiri' : 'kanan'})` });
      }
    }
    if (input.ddNm === null) warnings.push('DD belum terhitung (Datum G.3) — pilihan bentuk leeway divergence tidak dapat dinilai.');
    if (input.eNm === null) warnings.push('E belum terhitung (Datum H.2 / Total probable error D.2) — SR & pembanding 4E tidak tersedia.');
    if (input.rNm === null) warnings.push(`${RAD} belum terisi — lingkaran konstruksi & dimensi area tidak digambar.`);
    if (suggested !== null && input.shapeChoice === '') {
      warnings.push(`Pilih bentuk (sarannya ${suggested === 'rectangle' ? 'single rectangle' : 'two squares'}) pada panel Keputusan — area final tidak digambar tanpa pilihan + konfirmasi.`);
    }
    if (input.shapeChoice !== '' && !input.shapeConfirmed) {
      warnings.push('Pilihan bentuk belum dikonfirmasi perencana/SMC — area final ditahan (konfirmasi pada panel Keputusan).');
    }
    const drawable =
      input.shapeChoice !== '' &&
      input.shapeConfirmed &&
      input.rNm !== null &&
      input.rNm > 0 &&
      input.orientationDegT !== null;
    if (drawable) {
      const r = input.rNm!;
      const orient = input.orientationDegT!;
      if (input.shapeChoice === 'rectangle') {
        const dims = {
          lengthNm: input.lengthNm ?? (input.ddNm !== null ? 2 * r + input.ddNm : null),
          widthNm: input.widthNm ?? 2 * r,
        };
        if (dims.lengthNm !== null && dims.lengthNm > 0) {
          const center = input.datumLeft && input.datumRight
            ? { lat: (input.datumLeft.lat + input.datumRight.lat) / 2, lng: (input.datumLeft.lng + input.datumRight.lng) / 2 }
            : input.datumLeft ?? input.datumRight;
          if (center) {
            const pts = cornerRect(center, dims.lengthNm, dims.widthNm, orient);
            polygons.push({ points: pts, designation: 'A', label: `Rectangle ${dims.lengthNm.toFixed(1)} × ${dims.widthNm.toFixed(1)} NM (2R + DD) — pilihan perencana` });
            warnings.length = 0; // sah — bersihkan warning penahan
            warnings.push(...postDrawNotes(input, suggested, sr));
            return { polygons, circles, corners: pts, shape: 'rectangle', suggestedShape: suggested, ddNm: input.ddNm, eNm: input.eNm, sr, warnings, note };
          }
        }
      } else {
        const size = 2 * r;
        let ok = false;
        for (const [i, d] of [input.datumLeft, input.datumRight].entries()) {
          if (!d) continue;
          const des = i === 0 ? 'A-1' : 'A-2';
          const pts = cornerRect(d, size, size, orient);
          polygons.push({ points: pts, designation: des, label: `Square ${size.toFixed(1)} × ${size.toFixed(1)} NM (2R) — datum ${i === 0 ? 'kiri' : 'kanan'}` });
          ok = true;
        }
        if (ok) {
          warnings.length = 0;
          warnings.push(...postDrawNotes(input, suggested, sr));
          return {
            polygons,
            circles,
            corners: polygons.flatMap((p) => p.points),
            shape: 'squares',
            suggestedShape: suggested,
            ddNm: input.ddNm,
            eNm: input.eNm,
            sr,
            warnings,
            note,
          };
        }
        warnings.push('Koordinat datum kiri/kanan belum lengkap — squares tidak dapat digambar (tanpa angka asumsi).');
      }
    }
    return { polygons, circles, corners: [], shape: null, suggestedShape: suggested, ddNm: input.ddNm, eNm: input.eNm, sr, warnings, note };
  }

  // ---- Single point datum (prompt §5.2) ----
  if (kind === 'point') {
    const center = input.datumLeft ?? input.datumRight;
    if (!center) {
      warnings.push('Koordinat datum belum ada — isi worksheet Datum (tanpa koordinat rekaan).');
      return { polygons, circles, corners: [], shape: null, suggestedShape: null, ddNm: input.ddNm, eNm: input.eNm, sr, warnings, note: null };
    }
    if (input.rNm !== null && input.rNm > 0) {
      circles.push({ center, radiusNm: input.rNm, label: `R ${input.rNm.toFixed(1)} nm — ${RAD}` });
    } else {
      warnings.push(`${RAD} belum terisi — lingkaran konstruksi & persegi adjusted area tidak digambar.`);
    }
    if (input.orientationDegT === null) {
      warnings.push('Orientasi area (ea.orientation) belum diisi — persegi tidak dapat diputar mengikuti arah gerak search object.');
      return { polygons, circles, corners: [], shape: null, suggestedShape: null, ddNm: input.ddNm, eNm: input.eNm, sr, warnings, note: null };
    }
    if (input.rNm === null || input.rNm <= 0) {
      return { polygons, circles, corners: [], shape: null, suggestedShape: null, ddNm: input.ddNm, eNm: input.eNm, sr, warnings, note: null };
    }
    const size = input.lengthNm && input.widthNm ? Math.min(input.lengthNm, input.widthNm) : 2 * input.rNm;
    const pts = cornerRect(center, size, size, input.orientationDegT);
    polygons.push({ points: pts, designation: 'A', label: `Persegi adjusted area ${size.toFixed(1)} × ${size.toFixed(1)} NM (2R × 2R)` });
    return { polygons, circles, corners: pts, shape: 'rectangle', suggestedShape: null, ddNm: input.ddNm, eNm: input.eNm, sr, warnings, note: null };
  }

  // ---- Line datum (prompt §5.4, Appendix L-12/L-13) ----
  if (!input.datumLeft || !input.datumRight) {
    warnings.push('Endpoint base line belum lengkap (ea.left/right Lat-Lng) — geometri line datum tidak digambar.');
    return { polygons, circles, corners: [], shape: null, suggestedShape: null, ddNm: input.ddNm, eNm: input.eNm, sr, warnings, note: null };
  }
  if (input.rNm === null || input.rNm <= 0) {
    warnings.push(`${RAD} belum terisi — geometri line datum tidak digambar.`);
    return { polygons, circles, corners: [], shape: null, suggestedShape: null, ddNm: input.ddNm, eNm: input.eNm, sr, warnings, note: null };
  }
  const r = input.rNm;
  const a = input.datumLeft;
  const b = input.datumRight;
  const lb = distanceNm(a, b);
  const axis = normalizeAngle(bearingDegT(a, b));
  const back = normalizeAngle(axis + 180);
  const left = normalizeAngle(axis - 90);
  const right = normalizeAngle(axis + 90);
  const ext = input.extension === 'one' || input.extension === 'two' ? input.extension : 'none';
  if (input.extension === 'one' && input.extEnd === '') {
    warnings.push('Extension satu ujung dipilih tetapi ujungnya belum ditentukan (ea.extEnd: a/b) — geometri ditahan.');
    return { polygons, circles, corners: [], shape: null, suggestedShape: null, ddNm: input.ddNm, eNm: input.eNm, sr, warnings, note: null };
  }
  // Ujung awal & akhir rectangle sepanjang sumbu base line:
  //  - none        : A → B
  //  - one (a)     : A−R → B   (rectangle memanjang mundur melewati A sejauh R)
  //  - one (b)     : A → B+R
  //  - two         : A−R → B+R
  const lineStart =
    ext === 'two' || (ext === 'one' && input.extEnd === 'a') ? upsDirect(a, back, r) : a;
  const endLine =
    ext === 'two' || (ext === 'one' && input.extEnd === 'b') ? upsDirect(b, axis, r) : b;
  // Lingkaran konstruksi: berpusat pada ujung BASE LINE yang diperpanjang —
  // bukan ujung datum line hasil ekstensi E (prompt §5.4 catatan).
  if (ext === 'one') {
    circles.push({ center: input.extEnd === 'a' ? a : b, radiusNm: r, label: `R ${r.toFixed(1)} nm — ${RAD} (ujung base line diperpanjang)` });
  }
  if (ext === 'two') {
    circles.push({ center: a, radiusNm: r, label: `R ${r.toFixed(1)} nm — ${RAD} (ujung base line A)` });
    circles.push({ center: b, radiusNm: r, label: `R ${r.toFixed(1)} nm — ${RAD} (ujung base line B)` });
  }
  const p1 = upsDirect(lineStart, left, r);
  const p2 = upsDirect(lineStart, right, r);
  const p3 = upsDirect(endLine, right, r);
  const p4 = upsDirect(endLine, left, r);
  const pts = [p1, p2, p3, p4];
  const lengthNm = ext === 'two' ? 2 * r + lb : ext === 'one' ? r + lb : lb;
  const extLabel = ext === 'none' ? 'tanpa extension' : ext === 'one' ? `satu extension (${input.extEnd === 'a' ? 'A' : 'B'})` : 'dua extension';
  polygons.push({
    points: pts,
    designation: 'A',
    label: `Line datum — ${extLabel}: ${lengthNm.toFixed(1)} × ${(2 * r).toFixed(1)} NM (L=${lengthNm.toFixed(1)}, W=2R)`,
  });
  return { polygons, circles, corners: pts, shape: 'rectangle', suggestedShape: null, ddNm: input.ddNm, eNm: input.eNm, sr, warnings, note: null };
}

/** Catatan pasca-gambar (bukan penahan) untuk leeway yang sah. */
function postDrawNotes(
  input: IamsarAreaShapesInput,
  suggested: 'rectangle' | 'squares' | null,
  sr: number | null,
): string[] {
  const notes: string[] = [];
  if (suggested !== null && input.shapeChoice !== suggested) {
    notes.push(
      `Pilihan (${input.shapeChoice === 'rectangle' ? 'single rectangle' : 'two squares'}) BERBEDA dari saran teks/caption (${suggested === 'rectangle' ? 'rectangle' : 'squares'}) — keputusan perencana tercatat (override beralasan).`,
    );
  }
  if (sr !== null) notes.push(`SR = DD/E = ${sr.toFixed(2)} — acuan pemilihan bentuk (DD vs 4E).`);
  return notes;
}

/** Bearing derajat True A→B (lokal — hindari import berat; elipsoid via geo). */
function bearingDegT(a: LatLng, b: LatLng): number {
  // Perkiraan lokal cukup untuk orientasi sumbu base line pada skala area
  // (beberapa puluh NM); jarak/posisi corner tetap dihitung upsDirect WGS-84.
  const φ = (x: number) => (x * Math.PI) / 180;
  const Δλ = φ(b.lng - a.lng);
  const y = Math.sin(Δλ) * Math.cos(φ(b.lat));
  const x = Math.cos(φ(a.lat)) * Math.sin(φ(b.lat)) - Math.sin(φ(a.lat)) * Math.cos(φ(b.lat)) * Math.cos(Δλ);
  return normalizeAngle((Math.atan2(y, x) * 180) / Math.PI);
}
