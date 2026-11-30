/**
 * UNIT TEST — bank data IAMSAR (copy dari AusSAR) & katalog search object.
 *
 * Jalankan: bun scripts/test-iamsar-bank.ts
 */

import {
  IAMSAR_ALUT_BANK,
  IAMSAR_BASE_FACILITIES,
  IAMSAR_TRANSPORT_BASES,
  iamsarAssetBankMapPoints,
  matchIamsarBaseLocation,
} from '../src/lib/sar/iamsarAssetBank';
import {
  IAMSAR_MANUAL_SEARCH_OBJECTS,
  IAMSAR_SEARCH_OBJECT_GROUPS,
  matchIamsarSearchObjectOption,
} from '../src/methods/iamsar/searchObjectCatalog';

let failures = 0;
const check = (label: string, ok: boolean, detail?: string) => {
  if (!ok) failures += 1;
  console.log(`${ok ? 'PASS' : 'FAIL'} — ${label}${detail && !ok ? ` :: ${detail}` : ''}`);
};

// ── Bank ALUT ──
const udara = IAMSAR_ALUT_BANK.filter((e) => e.domain === 'udara');
const laut = IAMSAR_ALUT_BANK.filter((e) => e.domain === 'laut');
console.log(`Bank ALUT: total ${IAMSAR_ALUT_BANK.length} (udara ${udara.length}, laut ${laut.length})`);
check('bank alut berisi alut udara (helikopter + fixed-wing)', udara.length >= 8);
check('bank alut berisi armada kapal dari AusSAR (≥80)', laut.length >= 80);
check('klasifikasi sruType udara/laut benar',
  udara.every((e) => e.sruType === 'helicopter' || e.sruType === 'fixed-wing-aircraft')
  && laut.every((e) => ['rescue-vessel', 'patrol-boat', 'rib', 'sea-rider'].includes(e.sruType)));
check('hullNo armada ikut tersalin (mis. KN SAR 235 ABIMANYU AMBON)',
  IAMSAR_ALUT_BANK.some((e) => e.hullNo?.includes('ABIMANYU')));

const resolved = IAMSAR_ALUT_BANK.filter((e) => e.homeBasePos);
console.log(`Pangkalan terresolusi: ${resolved.length}/${IAMSAR_ALUT_BANK.length}`);
check('pangkalan terresolusi secara KONSERVATIF dari bank lokasi (tanpa mengarang)', resolved.length >= 30,
  `hanya ${resolved.length}`);
check('entri terresolusi punya provenance homeBaseResolvedFrom',
  resolved.every((e) => (e.homeBaseResolvedFrom ?? '').length > 0));

// ── Bank bandara/pelabuhan/dermaga ──
console.log(`IAMSAR_BASE_FACILITIES: ${IAMSAR_BASE_FACILITIES.length} (transport ${IAMSAR_TRANSPORT_BASES.length})`);
const bandara = IAMSAR_TRANSPORT_BASES.filter((e) => e.category === 'bandara');
const pelabuhan = IAMSAR_TRANSPORT_BASES.filter((e) => e.category === 'pelabuhan');
const dermaga = IAMSAR_TRANSPORT_BASES.filter((e) => e.category === 'terminal-dermaga');
console.log(` bandara ${bandara.length}, pelabuhan ${pelabuhan.length}, terminal/dermaga ${dermaga.length}`);
check('seluruh data bandara CSV ikut (≥132)', bandara.length >= 132, `${bandara.length}`);
check('seluruh data pelabuhan CSV ikut (≥19)', pelabuhan.length >= 19, `${pelabuhan.length}`);
check('seluruh data terminal/dermaga CSV ikut (≥19)', dermaga.length >= 19, `${dermaga.length}`);
check('semua entri base berkoordinat & provenance terisi',
  IAMSAR_BASE_FACILITIES.every((e) => Number.isFinite(e.lat) && Number.isFinite(e.lng) && e.source.length > 0));

// ── Matcher pangkalan ──
const m1 = matchIamsarBaseLocation('Bandara Juanda');
const m2 = matchIamsarBaseLocation('DERMAGA BRIN AMBON');
const m3 = matchIamsarBaseLocation('Balikpapan');
const m4 = matchIamsarBaseLocation('PELABUHAN ULEE LHEU');
console.log(` match: Juanda→${m1?.name ?? '-'} | BRIN AMBON→${m2?.name ?? '-'} | Balikpapan→${m3?.name ?? '-'} | Ulee Lheu→${m4?.name ?? '-'}`);
check('nama bandara diresolusi', !!m1 && /juanda/i.test(m1.name));
check('teks dermaga bebas diresolusi ke titik kota', !!m2 && !!m3);
check('nama tidak dikenal → null (tidak mengarang)', matchIamsarBaseLocation('Pangkalan Zqxv Nonsens 123') === null);

// ── Layer peta ──
const points = iamsarAssetBankMapPoints();
console.log(`Titik layer peta alut: ${points.length}`);
check('layer peta punya titik untuk alut terresolusi', points.length === resolved.length);
check('tooltip layer memuat nama alut & pangkalan', points.every((p) => p.tooltip.includes(p.name)));

// ── Katalog search object IAMSAR Manual ──
console.log(`Katalog: ${IAMSAR_MANUAL_SEARCH_OBJECTS.length} objek dalam ${IAMSAR_SEARCH_OBJECT_GROUPS.length} tabel`);
check('kelompok tabel lengkap (N-4, N-5/N-6, N-9)',
  IAMSAR_SEARCH_OBJECT_GROUPS.map((g) => g.table).join(',') === 'N-4,N-5/N-6,N-9');
const labels = new Set(IAMSAR_MANUAL_SEARCH_OBJECTS.map((o) => o.label));
check('baris manual N-4 ada: Person in water / 6-person liferaft / Boat 12 m',
  labels.has('Person in water') && labels.has('6-person liferaft') && labels.has('Boat 12 m (40 ft)'));
check('baris manual N-5/N-6 ada: Raft 6-person / Power boat < 5 (15) / Ship > 91 (300)',
  labels.has('Raft 6-person') && labels.has('Power boat < 5 (15)') && labels.has('Ship > 91 (300)'));
check('baris manual N-9 ada: Aircraft over 5,700 kg',
  labels.has('Aircraft over 5,700 kg'));

// Matcher usulan AI → kategori tabel
const c1 = matchIamsarSearchObjectOption('6-person liferaft');
const c2 = matchIamsarSearchObjectOption('life raft 6 orang');
const c3 = matchIamsarSearchObjectOption('kapal penumpang besar');
const c4 = matchIamsarSearchObjectOption('orang di dalam air');
const c5 = matchIamsarSearchObjectOption('B737-500 PK-TAL + 3 PIW');
console.log(` matcher: "life raft 6 orang"→${c2?.label ?? '-'} | "kapal penumpang besar"→${c3?.label ?? '-'} | "orang di dalam air"→${c4?.label ?? '-'} | "B737-500 PK-TAL"→${c5?.label ?? 'null (manual)'}`);
check('exact match ke baris tabel', c1?.label === '6-person liferaft');
check('alias bahasa soal ("life raft 6 orang") terpetakan ke baris raft',
  c2?.label === '6-person liferaft' || c2?.label === 'Raft 6-person', c2?.label ?? 'null');
check('usulan bebas yang tak cocok → null (mode Lainnya)', c5 === null);

console.log(failures === 0 ? '\nSEMUA TES LULUS' : `\n${failures} TES GAGAL`);
process.exit(failures === 0 ? 0 : 1);
