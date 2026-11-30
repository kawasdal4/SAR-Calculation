/**
 * EKSPOR LEMBAR EST (AIR & MARITIME) — PATCH FILE TEMPLATE EXCEL ASLI.
 *
 * Template Formula_IAMSAR.xlsx (public/templates/iamsar/) TIDAK di-generate
 * ulang: file ASLI dimuat sebagai byte, lalu nilai lembar alokasi aset
 * (header dari ekstraksi soal Kasus AI Asisten, jarak transit 1 menit peta =
 * 1 NM, wiring piston/turbin/TAF, dan baris NOTES) di-INPUT langsung ke sel
 * input milik template lewat edit XML OOXML (overlay sel — pola bytes-in/
 * bytes-out seperti exportDatumWorksheet). Formula bawaan template (Tr Go,
 * Total Transit, TSF, OSE) tidak disentuh dan dihitung ulang Excel saat file
 * dibuka (fullCalcOnLoad); gaya sel, merge, hidden sheet master, dan print
 * settings asli tetap utuh.
 *
 * detail teknis:
 *  - Sheet "EST Air"/"EST Mar" pertama dipatch in-place; SRU ke-2 dst
 *    menggandakan sheet dasar (XML + rels printer settings ikut disalin) —
 *    1 alut = 1 lembar, nama sheet "EST Air 2", "EST Mar 2", dst.
 *  - xl/calcChain.xml dihapus (cache dependensi formula tidak valid setelah
 *    nilai diubah) dan workbook.xml diberi <calcPr fullCalcOnLoad="1"/>.
 *  - Nilai teks ditulis sebagai inline string (tidak menambah sharedStrings).
 */
import JSZip from 'jszip';
import {
  type EstCellPatch,
  type EstSheetPatch,
  buildEstAirSheetPatches,
  buildEstMarSheetPatches,
} from '../estWorksheet';
import { type LatLng } from '@/lib/sar/sarCalculations';
import { type SruAssetInput, assetDomain } from '@/lib/sar/assetAllocation';

const WORKSHEET_CONTENT_TYPE =
  'application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml';

const escapeXml = (value: string): string =>
  value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');

/** Kolom huruf ("A", "AB") → nomor kolom (1, 28) untuk urutan sel dalam row. */
function colIndexOf(ref: string): number {
  const letters = ref.replace(/\d+$/, '');
  let n = 0;
  for (const ch of letters) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n;
}

const rowOf = (ref: string): number => Number(ref.replace(/[A-Z]/gi, ''));

/** Ambil atribut gaya `s="N"` dari string atribut sel (kosong bila tidak ada). */
const styleOf = (attrs: string): string => {
  const m = /(?:^|\s)s="(\d+)"/.exec(attrs);
  return m ? ` s="${m[1]}"` : '';
};

/** Gaya sel donor (mis. "C5") untuk sel yang perlu disisipkan baru. */
function donorStyle(xml: string, donorRef: string | undefined): string {
  if (!donorRef) return '';
  const m = new RegExp(`<c r="${donorRef}"([^>]*?)(/>|>)`).exec(xml);
  return m ? styleOf(m[1]) : '';
}

/** Sisipkan sel baru ke dalam row XML pada posisi kolom yang benar. */
function insertCellIntoRow(xml: string, ref: string, cellXml: string): string {
  const row = rowOf(ref);
  const col = colIndexOf(ref);
  const rowOpenRe = new RegExp(`<row r="${row}"[^>]*>`);
  const m = rowOpenRe.exec(xml);
  if (!m) {
    // Row tidak ada (defensif) — tambahkan row baru di akhir sheetData.
    const sheetDataEnd = xml.indexOf('</sheetData>');
    if (sheetDataEnd === -1) return xml;
    const newRow = `<row r="${row}">${cellXml}</row>`;
    return xml.slice(0, sheetDataEnd) + newRow + xml.slice(sheetDataEnd);
  }
  const innerStart = m.index + m[0].length;
  const innerEnd = xml.indexOf('</row>', innerStart);
  const inner = xml.slice(innerStart, innerEnd);
  const cellRe = /<c r="([A-Z]+)\d+"/g;
  let insertPos = -1;
  let cm: RegExpExecArray | null;
  while ((cm = cellRe.exec(inner)) !== null) {
    if (colIndexOf(cm[1]) > col) {
      insertPos = innerStart + cm.index;
      break;
    }
  }
  if (insertPos === -1) insertPos = innerEnd;
  return xml.slice(0, insertPos) + cellXml + xml.slice(insertPos);
}

/** Bangun XML sel hasil patch (gaya sel lama dipertahankan bila ada). */
function buildCellXml(patch: EstCellPatch, style: string): string {
  switch (patch.kind) {
    case 'number':
      return `<c r="${patch.ref}"${style}><v>${Number(patch.value.toFixed(6))}</v></c>`;
    case 'text':
      return `<c r="${patch.ref}"${style} t="inlineStr"><is><t xml:space="preserve">${escapeXml(patch.value)}</t></is></c>`;
    case 'formula':
      return `<c r="${patch.ref}"${style}><f>${escapeXml(patch.value)}</f></c>`;
    case 'blank':
      return `<c r="${patch.ref}"${style}/>`;
  }
}

/**
 * Patch sel-sel satu sheet XML: sel yang sudah ada diganti isinya (gaya sel
 * asli dipertahankan), sel yang belum ada disisipkan ke row-nya dengan gaya
 * sel donor (`styleFrom`).
 */
export function patchSheetXml(xml: string, patches: EstCellPatch[]): string {
  let out = xml;
  for (const patch of patches) {
    const cellRe = new RegExp(`<c r="${patch.ref}"([^>]*?)(/>|>.*?</c>)`, 's');
    const existing = cellRe.exec(out);
    if (patch.kind === 'blank') {
      if (existing) {
        const style = styleOf(existing[1]);
        out = out.replace(cellRe, () => `<c r="${patch.ref}"${style}/>`);
      }
      continue;
    }
    if (existing) {
      const style = styleOf(existing[1]);
      out = out.replace(cellRe, () => buildCellXml(patch, style));
    } else {
      const style = donorStyle(out, patch.styleFrom);
      out = insertCellIntoRow(out, patch.ref, buildCellXml(patch, style));
    }
  }
  return out;
}

/** Nama part sheet baru (unik terhadap file yang sudah ada di zip). */
function newSheetPart(zip: JSZip, base: string): string {
  let candidate = `xl/worksheets/${base}.xml`;
  let i = 1;
  while (zip.file(candidate)) {
    i += 1;
    candidate = `xl/worksheets/${base}${i}.xml`;
  }
  return candidate;
}

/** Max sheetId di workbook.xml (untuk sheetId sheet baru). */
function maxSheetId(workbookXml: string): number {
  let max = 0;
  for (const m of workbookXml.matchAll(/<sheet [^>]*sheetId="(\d+)"/g)) {
    max = Math.max(max, Number(m[1]));
  }
  return max;
}

/** Max nomor rId di workbook.xml.rels (untuk relationship baru). */
function maxRelId(relsXml: string): number {
  let max = 0;
  for (const m of relsXml.matchAll(/Id="rId(\d+)"/g)) {
    max = Math.max(max, Number(m[1]));
  }
  return max;
}

/**
 * Patch workbook template: patch/klon sheet EST sesuai rencana, hapus
 * calcChain, set fullCalcOnLoad. Fungsi murni (bytes-in/bytes-out).
 */
export async function patchFormulaIamsarWorkbook(
  source: Uint8Array,
  sheetPatches: EstSheetPatch[],
): Promise<Uint8Array> {
  const zip = await JSZip.loadAsync(source);

  const workbookPath = 'xl/workbook.xml';
  const relsPath = 'xl/_rels/workbook.xml.rels';
  const contentTypesPath = '[Content_Types].xml';
  const workbookXml = await zip.file(workbookPath)?.async('text');
  const relsXml = await zip.file(relsPath)?.async('text');
  const contentTypesXml = await zip.file(contentTypesPath)?.async('text');
  if (!workbookXml || !relsXml || !contentTypesXml) {
    throw new Error('Template Formula_IAMSAR.xlsx tidak memiliki struktur workbook OOXML yang lengkap.');
  }

  // Resolusi nama sheet → part path (r:id → Target di workbook rels).
  const relTargets = new Map<string, string>();
  for (const m of relsXml.matchAll(/<Relationship [^>]*Id="([^"]+)"[^>]*Target="([^"]+)"[^>]*\/>/g)) {
    const target = m[2].startsWith('/') ? m[2].slice(1) : `xl/${m[2]}`;
    relTargets.set(m[1], target);
  }
  const sheetEntries = new Map<string, string>(); // nama → atribut lengkap
  for (const m of workbookXml.matchAll(/<sheet [^>]*\/>/g)) {
    const name = /name="([^"]+)"/.exec(m[0])?.[1];
    if (name) sheetEntries.set(name, m[0]);
  }

  const baseCache = new Map<string, string>();
  const readBaseSheetXml = async (baseName: string): Promise<string> => {
    const cached = baseCache.get(baseName);
    if (cached) return cached;
    const entry = sheetEntries.get(baseName);
    if (!entry) throw new Error(`Sheet dasar "${baseName}" tidak ditemukan pada template.`);
    const rid = /r:id="([^"]+)"/.exec(entry)?.[1];
    const path = rid ? relTargets.get(rid) : undefined;
    const xml = path ? await zip.file(path)?.async('text') : undefined;
    if (!xml) throw new Error(`XML sheet "${baseName}" tidak dapat dibaca dari template.`);
    baseCache.set(baseName, xml);
    return xml;
  };

  let nextSheetId = maxSheetId(workbookXml) + 1;
  let nextRelId = maxRelId(relsXml) + 1;
  let workbookOut = workbookXml;
  let relsOut = relsXml;
  let contentTypesOut = contentTypesXml;

  for (const plan of sheetPatches) {
    const baseXml = await readBaseSheetXml(plan.baseSheet);
    const baseEntry = sheetEntries.get(plan.baseSheet) ?? '';
    const baseRid = /r:id="([^"]+)"/.exec(baseEntry)?.[1];
    const basePath = baseRid ? relTargets.get(baseRid) : undefined;

    if (plan.sheetName === plan.baseSheet) {
      // Sheet pertama domain — patch in-place pada part asli.
      if (basePath) zip.file(basePath, patchSheetXml(baseXml, plan.patches));
      continue;
    }

    // SRU ke-2 dst — gandakan sheet dasar (XML dasar TANPA patch lembar
    // pertama), patch, lalu daftarkan ke workbook/rels/[Content_Types].
    const part = newSheetPart(zip, `sheet${plan.sheetName.replace(/\s+/g, '')}`);
    zip.file(part, patchSheetXml(baseXml, plan.patches));

    // Rels printer settings milik sheet dasar ikut digandakan (pageSetup
    // pada XML sheet merujuk r:id rels-nya sendiri).
    if (basePath) {
      const baseRelsPath = basePath.replace('xl/worksheets/', 'xl/worksheets/_rels/') + '.rels';
      const baseRels = await zip.file(baseRelsPath)?.async('text');
      if (baseRels) {
        zip.file(part.replace('xl/worksheets/', 'xl/worksheets/_rels/') + '.rels', baseRels);
      }
    }

    const rid = `rId${nextRelId}`;
    nextRelId += 1;
    const sheetId = nextSheetId;
    nextSheetId += 1;

    // workbook.xml — sheet baru tepat setelah entri sheet dasarnya.
    const newEntry = `<sheet name="${escapeXml(plan.sheetName)}" sheetId="${sheetId}" r:id="${rid}"/>`;
    if (!workbookOut.includes(baseEntry)) {
      throw new Error(`Entri sheet dasar "${plan.baseSheet}" tidak ditemukan di workbook.xml.`);
    }
    workbookOut = workbookOut.replace(baseEntry, `${baseEntry}${newEntry}`);

    // workbook.xml.rels — relationship worksheet baru.
    const target = part.replace('xl/', '');
    relsOut = relsOut.replace(
      '</Relationships>',
      `<Relationship Id="${rid}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="${target}"/></Relationships>`,
    );

    // [Content_Types].xml — override part worksheet baru.
    contentTypesOut = contentTypesOut.replace(
      '</Types>',
      `<Override PartName="/${part}" ContentType="${WORKSHEET_CONTENT_TYPE}"/></Types>`,
    );
  }

  // calcChain: cache urutan dependensi formula — setelah nilai diubah cache
  // ini tidak valid; Excel membangun ulang bila file dihapus.
  if (zip.file('xl/calcChain.xml')) zip.remove('xl/calcChain.xml');
  contentTypesOut = contentTypesOut.replace(
    /<Override PartName="\/xl\/calcChain\.xml"[^>]*\/>/,
    '',
  );

  // Paksa Excel menghitung ulang SEMUA formula saat file dibuka.
  if (/<calcPr[^>]*\/>/.test(workbookOut)) {
    workbookOut = workbookOut.replace(/<calcPr([^>]*)\/>/, (m0, attrs: string) =>
      attrs.includes('fullCalcOnLoad') ? m0 : `<calcPr${attrs} fullCalcOnLoad="1"/>`);
  } else {
    workbookOut = workbookOut.replace('</workbook>', '<calcPr calcId="0" fullCalcOnLoad="1"/></workbook>');
  }

  zip.file(workbookPath, workbookOut);
  zip.file(relsPath, relsOut);
  zip.file(contentTypesPath, contentTypesOut);

  return zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
}

/** Input ekspor lembar EST kedua domain dalam SATU workbook template. */
export interface EstWorkbookExportInput {
  airAssets: SruAssetInput[];
  marAssets: SruAssetInput[];
  csp: LatLng;
  exitPoint: LatLng;
  aoNm2: number;
}

/**
 * Susun rencana patch kedua domain lalu patch template: alut udara → sheet
 * "EST Air" (klon "EST Air 2", dst), alut laut → sheet "EST Mar" (klon
 * "EST Mar 2", dst). 1 alut = 1 lembar; worksheet berhenti di OSE.
 */
export async function buildEstWorkbookBytes(
  source: Uint8Array,
  input: EstWorkbookExportInput,
): Promise<Uint8Array> {
  const airSheets = input.airAssets
    .filter((asset) => assetDomain(asset.type) === 'udara')
    .map((asset, index) => buildEstAirSheetPatches(asset, input.csp, input.exitPoint, input.aoNm2, index));
  const marSheets = input.marAssets
    .filter((asset) => assetDomain(asset.type) !== 'udara')
    .map((asset, index) => buildEstMarSheetPatches(asset, input.csp, input.exitPoint, input.aoNm2, index));
  return patchFormulaIamsarWorkbook(source, [...airSheets, ...marSheets]);
}
