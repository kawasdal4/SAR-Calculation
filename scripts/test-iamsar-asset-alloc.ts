/**
 * UNIT TEST — merge payload tool AI set_iamsar_asset_allocation_case ke
 * penyimpanan lembar Alokasi Aset SRU profil IAMSAR (per domain).
 *
 * Skenario permintaan operator: soal kasus hasil ekstraksi AI berisi 3 SRU
 * (1 fixed wing + 1 helikopter + 1 kapal) → worksheet alokasi harus punya
 * 3 lembar: 2 lembar tab udara (fixed wing, helikopter) + 1 lembar tab laut
 * (kapal). "Begitu seterusnya" sesuai jumlah SRU di soal.
 *
 * Jalankan: bun scripts/test-iamsar-asset-alloc.ts
 */

// Shim window.localStorage SEBELUM modul store dibaca (modul memakai
// window.localStorage saat runtime).
const backing = new Map<string, string>();
(globalThis as { window?: unknown }).window = {
  localStorage: {
    getItem: (key: string) => backing.get(key) ?? null,
    setItem: (key: string, value: string) => void backing.set(key, value),
    removeItem: (key: string) => void backing.delete(key),
  },
};

import {
  IAMSAR_ASSET_ALLOC_EMPTY_PERSIST,
  iamsarAssetAllocStorageKey,
  mergeIamsarAssetAllocCase,
  readIamsarAssetAllocPersist,
  writeIamsarAssetAllocPersist,
} from '../src/lib/sar/iamsarAssetAllocStore';
import type { AssetAllocationCaseInput } from '../src/lib/sar/assetAllocation';

let failures = 0;
const check = (label: string, ok: boolean, detail?: string) => {
  if (!ok) failures += 1;
  console.log(`${ok ? 'PASS' : 'FAIL'} — ${label}${detail && !ok ? ` :: ${detail}` : ''}`);
};

// Kasus soal: 3 SRU — 1 fixed wing, 1 helikopter, 1 kapal (tool AI dipanggil
// SEKALI PER SRU, seperti yang diinstruksikan ke model).
const calls: AssetAllocationCaseInput[] = [
  {
    caseTitle: 'Latihan SAR Gabungan',
    sruName: 'BASAIR 301',
    sruType: 'fixed-wing-aircraft',
    homeBaseName: 'Bandara Hang Nadim',
    homeBaseLat: 1.1204,
    homeBaseLng: 104.1193,
    transitSpeedKts: 160,
    searchSpeedKts: 140,
    enduranceHours: 5,
    sweepWidthNm: 4,
  },
  {
    caseTitle: 'Latihan SAR Gabungan',
    sruName: 'Heli SAR 401',
    sruType: 'helicopter',
    homeBaseName: 'Bandara Hang Nadim',
    homeBaseLat: 1.1204,
    homeBaseLng: 104.1193,
    transitSpeedKts: 120,
    searchSpeedKts: 90,
    enduranceHours: 3,
    sweepWidthNm: 2,
  },
  {
    caseTitle: 'Latihan SAR Gabungan',
    sruName: 'KN SAR Beta',
    sruType: 'rescue-vessel',
    homeBaseName: 'Dermaga Batu Ampar',
    homeBaseLat: 1.1321,
    homeBaseLng: 104.1321,
    transitSpeedKts: 14,
    searchSpeedKts: 10,
    enduranceHours: 24,
    sweepWidthNm: 1.5,
  },
];

const resolveBase = (data: AssetAllocationCaseInput) =>
  data.homeBaseLat !== undefined && data.homeBaseLng !== undefined
    ? { lat: data.homeBaseLat ?? 0, lng: data.homeBaseLng ?? 0 }
    : { lat: 0, lng: 0 };

// 1) Kondisi awal kosong.
check('kondisi awal persist kosong', readIamsarAssetAllocPersist('udara').assets.length === 0
  && readIamsarAssetAllocPersist('laut').assets.length === 0);

// 2) Tiga panggilan tool → 3 lembar terdistribusi per domain alut.
for (const call of calls) {
  const domain = call.sruType === 'fixed-wing-aircraft' || call.sruType === 'helicopter' ? 'udara' : 'laut';
  const { persist, asset } = mergeIamsarAssetAllocCase(domain, call, resolveBase(call));
  writeIamsarAssetAllocPersist(domain, persist);
  console.log(`  apply ${call.sruName} (${call.sruType}) → domain ${domain}, lembar #${persist.assets.length}, id ${asset.id}`);
}

const udara = readIamsarAssetAllocPersist('udara');
const laut = readIamsarAssetAllocPersist('laut');
check('tab udara punya 2 lembar (fixed wing + helikopter)', udara.assets.length === 2,
  `dapat ${udara.assets.length}: ${udara.assets.map((a) => a.name).join(', ')}`);
check('tab laut punya 1 lembar (kapal)', laut.assets.length === 1,
  `dapat ${laut.assets.length}: ${laut.assets.map((a) => a.name).join(', ')}`);
check('lembar udara #1 = BASAIR 301 (fixed-wing-aircraft)',
  udara.assets[0]?.name === 'BASAIR 301' && udara.assets[0]?.type === 'fixed-wing-aircraft');
check('lembar udara #2 = Heli SAR 401 (helicopter)',
  udara.assets[1]?.name === 'Heli SAR 401' && udara.assets[1]?.type === 'helicopter');
check('lembar laut = KN SAR Beta (rescue-vessel)',
  laut.assets[0]?.name === 'KN SAR Beta' && laut.assets[0]?.type === 'rescue-vessel');
check('koordinat pangkalan soal dipakai apa adanya',
  udara.assets[0]?.homeBasePos.lat === 1.1204 && udara.assets[0]?.homeBasePos.lng === 104.1193
  && laut.assets[0]?.homeBasePos.lat === 1.1321);
check('CSP/Exit/Ao tidak tersentuh oleh merge lembar',
  udara.csp.lat === 0 && udara.ao === 0 && laut.exitPoint.lng === 0);

// 3) Re-apply nama sama → memperbarui lembar, BUKAN menambah lembar baru.
const update: AssetAllocationCaseInput = {
  sruName: 'basair 301', // beda kapitalisasi — match harus case-insensitive
  sruType: 'fixed-wing-aircraft',
  homeBaseName: 'Bandara Hang Nadim',
  homeBaseLat: 1.1204,
  homeBaseLng: 104.1193,
  transitSpeedKts: 165,
};
const reMerge = mergeIamsarAssetAllocCase('udara', update, resolveBase(update));
check('re-apply nama sama TIDAK menambah lembar', reMerge.persist.assets.length === 2,
  `dapat ${reMerge.persist.assets.length}`);
check('re-apply memperbarui nilai transit & id lembar tetap',
  reMerge.asset.transitSpeedKts === 165 && reMerge.persist.assets[0].id === udara.assets[0].id);
check('nilai lama dipertahankan bila payload tidak mengirim (searchSpeed tetap 140)',
  reMerge.persist.assets[0].searchSpeedKts === 140,
  `dapat ${reMerge.persist.assets[0].searchSpeedKts}`);

// 4) Kasus 4 SRU (begitu seterusnya sesuai jumlah SRU) — tambah 1 kapal lagi.
const extraVessel: AssetAllocationCaseInput = {
  sruName: 'RB Kansar 203',
  sruType: 'patrol-boat',
  homeBaseName: 'Pelabuhan Tanjung Priok',
};
const lautMerge4 = mergeIamsarAssetAllocCase('laut', extraVessel, { lat: -6.1047, lng: 106.8859 });
check('kasus 4 SRU → tab laut menjadi 2 lembar (kapal + RB)', lautMerge4.persist.assets.length === 2,
  `dapat ${lautMerge4.persist.assets.length}`);
check('SRU tanpa koordinat pangkalan → homeBasePos 0,0 (diresolusi pemanggil)',
  lautMerge4.asset.homeBasePos.lat === -6.1047);

// 5) Bentuk persist yang ditulis == bentuk yang dibaca komponen.
const raw = backing.get(iamsarAssetAllocStorageKey('laut'));
const parsed = raw ? (JSON.parse(raw) as { assets: unknown[]; csp: unknown; exitPoint: unknown; ao: unknown }) : null;
check('bentuk JSON persist lengkap (assets/csp/exitPoint/ao)',
  !!parsed && Array.isArray(parsed.assets) && typeof parsed.csp === 'object'
  && typeof parsed.exitPoint === 'object' && typeof parsed.ao === 'number');

// 6) Data rusak → mulai bersih, tidak crash.
backing.set(iamsarAssetAllocStorageKey('udara'), '{{{bukan-json');
check('persist rusak → kembali ke kondisi awal (tidak crash)',
  readIamsarAssetAllocPersist('udara').assets.length === 0
  && readIamsarAssetAllocPersist('udara').ao === IAMSAR_ASSET_ALLOC_EMPTY_PERSIST.ao);

console.log(failures === 0 ? '\nSEMUA TES LULUS' : `\n${failures} TES GAGAL`);
process.exit(failures === 0 ? 0 : 1);
