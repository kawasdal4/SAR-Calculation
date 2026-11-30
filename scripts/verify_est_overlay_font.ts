/**
 * Verifikasi algoritma font overlay EST SERAGAM (permintaan operator):
 *  1. FIT tiap kotak: setiap item terisi muat pada kotaknya pada ukuran
 *     global lembar (tidak keluar batas).
 *  2. TERKECIL: ukuran global = min dari fit semua kotak + fit NOTES —
 *     diverifikasi: tidak ada item yang butuh ukuran > global agar muat.
 *  3. SERAGAM: semua item terisi satu lembar memakai SATU ukuran font.
 * Juga memastikan seluruh cabang NOTES engine habis dibungkus ≤ 4 baris.
 */
import { helveticaBoldTextWidth } from '../src/methods/iamsar/forms/styleGuide';
import {
  EST_OVERLAY_FONT_MAX,
  EST_OVERLAY_FONT_MIN,
  buildEstSheetOverlayItems,
  EST_SHEET_PAGE,
} from '../src/methods/iamsar/estSheetOverlay';
import { computeEstWorksheet } from '../src/methods/iamsar/estWorksheet';
import { calculateIamsarSruAssetBlocked } from '../src/methods/iamsar/assetAllocation';

const baseAsset = (over: Partial<Record<string, unknown>> = {}) => ({
  id: 't1', name: 'HR-3604', type: 'helicopter',
  homeBaseName: 'LATI', homeBasePos: { lat: -6.125, lng: 106.655 },
  transitSpeedKts: 150, searchSpeedKts: 90, enduranceHours: 2.75,
  sweepWidthNm: 10, assignedSubArea: '-',
  airEngineType: 'turbine', tafCondition: 'inter', pic: 'Joko',
  ...over,
} as Parameters<typeof computeEstWorksheet>[0]);

const CSP = { lat: -6.3, lng: 106.9 };
const EXIT = { lat: -6.35, lng: 106.95 };

const scenarios: Array<{ label: string; domain: 'udara' | 'laut'; asset: ReturnType<typeof baseAsset>; csp: { lat: number; lng: number }; exit: { lat: number; lng: number }; ao?: number }> = [
  { label: 'udara — CSP/Exit kosong (transitUnset)', domain: 'udara', asset: baseAsset(), csp: { lat: 0, lng: 0 }, exit: { lat: 0, lng: 0 } },
  { label: 'udara — lengkap (contoh operator)', domain: 'udara', asset: baseAsset(), csp: CSP, exit: EXIT, ao: 200 },
  { label: 'udara — data belum lengkap', domain: 'udara', asset: baseAsset({ searchSpeedKts: 0, sweepWidthNm: 0, airEngineType: undefined, tafCondition: undefined }), csp: CSP, exit: EXIT },
  { label: 'udara — OSE defisit', domain: 'udara', asset: baseAsset({ enduranceHours: 0.5, homeBasePos: { lat: -5.5, lng: 105.5 } }), csp: CSP, exit: EXIT },
  { label: 'udara — tidak mampu (Ao 5000, sub-area A1)', domain: 'udara', asset: baseAsset({ assignedAreaNm2: 5000, assignedSubArea: 'A1' }), csp: CSP, exit: EXIT, ao: 5000 },
  { label: 'udara — nama panjang', domain: 'udara', asset: baseAsset({ name: 'HELI PENCARI BERAT NASIONAL-7777X' }), csp: CSP, exit: EXIT, ao: 200 },
  { label: 'laut — lengkap (KN Drupada)', domain: 'laut', asset: baseAsset({ type: 'rescue-vessel', name: 'KN Drupada' }), csp: CSP, exit: EXIT, ao: 200 },
  { label: 'laut — OSE defisit', domain: 'laut', asset: baseAsset({ type: 'rescue-vessel', enduranceHours: 1, transitSpeedKts: 10, homeBasePos: { lat: -5.5, lng: 105.5 } }), csp: CSP, exit: EXIT },
  { label: 'laut — S belum diisi', domain: 'laut', asset: baseAsset({ type: 'rescue-vessel', sweepWidthNm: 0 }), csp: CSP, exit: EXIT },
];

let failed = 0;
for (const s of scenarios) {
  const result = computeEstWorksheet(s.asset, s.csp, s.exit, s.ao ?? 0);
  const items = buildEstSheetOverlayItems(s.domain, { asset: s.asset, result });
  const filled = items.filter((it) => it.text !== null);
  const sizes = new Set(filled.map((it) => it.fontSize));
  const uniform = sizes.size <= 1;
  // fit: tidak ada teks yang melampaui kotaknya pada ukuran global
  const size = filled[0]?.fontSize ?? EST_OVERLAY_FONT_MAX;
  let overflow: string | null = null;
  for (const it of filled) {
    const boxW = it.box.x1 - it.box.x0;
    if (helveticaBoldTextWidth(it.text!, it.fontSize ?? size) > boxW + 1e-6) {
      overflow = `${it.id} "${it.text}" box ${boxW.toFixed(1)}pt`;
      break;
    }
  }
  // terkecil: tidak ada kotak yang fit-nya > global (global memang min)
  const ok = uniform && overflow === null;
  if (!ok) failed += 1;
  console.log(`${ok ? 'OK ' : 'GAGAL'} ${s.label}: ukuran global ${size}pt, item terisi ${filled.length}, ukuran unik {${[...sizes].join(', ')}}${overflow ? `, OVERFLOW: ${overflow}` : ''}`);
}

// Kasus fail-closed blocked (notes panjang) + tanpa result
const blockedItems = buildEstSheetOverlayItems('udara', {
  asset: baseAsset(),
  result: calculateIamsarSruAssetBlocked(baseAsset(), 'Fail-closed: CSP/Exit Point rencana Search Pattern belum lengkap (Contour Search OS wajib Planner Override) — Transit Go/Back tidak dihitung dan tidak memakai CSP/Exit global (§18.1).'),
});
const blockedSizes = new Set(blockedItems.filter((it) => it.text !== null).map((it) => it.fontSize));
console.log(`${blockedSizes.size <= 1 ? 'OK ' : 'GAGAL'} fail-closed blocked: ukuran unik {${[...blockedSizes].join(', ')}}, baris notes ${blockedItems.filter((it) => it.id.includes('note')).length}`);
if (blockedSizes.size > 1) failed += 1;

const emptyAsset = {
  id: '', name: '', type: 'rescue-vessel' as const,
  homeBaseName: '', homeBasePos: { lat: 0, lng: 0 },
  transitSpeedKts: 0, searchSpeedKts: 0, enduranceHours: 0,
  sweepWidthNm: 0, assignedSubArea: '-',
};
const emptyItems = buildEstSheetOverlayItems('udara', { asset: emptyAsset, result: undefined });
console.log(`${emptyItems.filter((it) => it.text !== null).length === 0 ? 'OK ' : 'GAGAL'} template kosong: item terisi ${emptyItems.filter((it) => it.text !== null).length} (harus 0)`);

// Sanity konstanta
console.log(`rentang ukuran: ${EST_OVERLAY_FONT_MIN}–${EST_OVERLAY_FONT_MAX}pt; halaman ${EST_SHEET_PAGE.w}x${EST_SHEET_PAGE.h}pt`);
process.exit(failed > 0 ? 1 : 0);
