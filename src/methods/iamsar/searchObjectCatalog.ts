/**
 * KATALOG SEARCH OBJECT — IAMSAR Manual 2022, Vol. II App. N.
 *
 * Daftar objek pencarian SESUAI TABEL RESMI IAMSAR Manual (bukan daftar
 * generik) yang WAJIB menjadi pilihan pada kartu konfirmasi Search object
 * kolom chat AI asisten (IamsarSearchObjectCard) — permintaan operator:
 * "isi pilihan tersebut harus sesuai dengan search object yang ada di table
 * search object IAMSAR Manual".
 *
 * Sumber (digitisasi sama dengan src/methods/iamsar/sweepWidthN.ts — PDF resmi
 * IAMSAR Manual 2022 Vol. II, hal. N-5…N-8; label baris = TEKS CETAK MANUAL):
 *  - Table N-4 — merchant vessel (fasilitas permukaan laut): Person in water,
 *    liferaft 4/6/15/25-person, Boat <5 m/7 m/12 m/24 m.
 *  - Table N-5/N-6 — fasilitas udara (helikopter/pesawat fixed-wing): Person
 *    in water, Raft 1/4/6/8/10/15/20/25-person, Power boat < 5/6/10/16/24,
 *    Sail boat 5/8/12/15/21/25, Ship 27–46/46–91/> 91 (metres (feet)).
 *  - Table N-9 — visual land search: Person, Vehicle, Aircraft less than
 *    5,700 kg, Aircraft over 5,700 kg.
 *
 * Label memakai ISTILAH ASLI manual (Inggris) — teks cetak baris tabel,
 * bukan parafrasa.
 */

export type IamsarSearchObjectTable = 'N-4' | 'N-5/N-6' | 'N-9';

export interface IamsarSearchObjectOption {
  /** Label istilah asli IAMSAR Manual — nilai yang ditulis ke id.searchObject. */
  label: string;
  /** Tabel manual sumber baris objek. */
  table: IamsarSearchObjectTable;
  /** Domain media pencarian baris tabel itu. */
  facility: 'marine' | 'air' | 'land';
}

/** Kelompok per tabel manual — urutan baris mengikuti manual. */
export const IAMSAR_SEARCH_OBJECT_GROUPS: ReadonlyArray<{
  table: IamsarSearchObjectTable;
  title: string;
  options: ReadonlyArray<IamsarSearchObjectOption>;
}> = [
  {
    table: 'N-4',
    title: 'Table N-4 — Sweep widths for merchant vessels (permukaan laut)',
    options: [
      { label: 'Person in water', table: 'N-4', facility: 'marine' },
      { label: '4-person liferaft', table: 'N-4', facility: 'marine' },
      { label: '6-person liferaft', table: 'N-4', facility: 'marine' },
      { label: '15-person liferaft', table: 'N-4', facility: 'marine' },
      { label: '25-person liferaft', table: 'N-4', facility: 'marine' },
      { label: 'Boat <5 m (17 ft)', table: 'N-4', facility: 'marine' },
      { label: 'Boat 7 m (23 ft)', table: 'N-4', facility: 'marine' },
      { label: 'Boat 12 m (40 ft)', table: 'N-4', facility: 'marine' },
      { label: 'Boat 24 m (79 ft)', table: 'N-4', facility: 'marine' },
    ],
  },
  {
    table: 'N-5/N-6',
    title: 'Table N-5/N-6 — fasilitas udara (helikopter / fixed-wing) — metres (feet)',
    options: [
      { label: 'Person in water', table: 'N-5/N-6', facility: 'air' },
      { label: 'Raft 1-person', table: 'N-5/N-6', facility: 'air' },
      { label: 'Raft 4-person', table: 'N-5/N-6', facility: 'air' },
      { label: 'Raft 6-person', table: 'N-5/N-6', facility: 'air' },
      { label: 'Raft 8-person', table: 'N-5/N-6', facility: 'air' },
      { label: 'Raft 10-person', table: 'N-5/N-6', facility: 'air' },
      { label: 'Raft 15-person', table: 'N-5/N-6', facility: 'air' },
      { label: 'Raft 20-person', table: 'N-5/N-6', facility: 'air' },
      { label: 'Raft 25-person', table: 'N-5/N-6', facility: 'air' },
      { label: 'Power boat < 5 (15)', table: 'N-5/N-6', facility: 'air' },
      { label: 'Power boat 6 (20)', table: 'N-5/N-6', facility: 'air' },
      { label: 'Power boat 10 (33)', table: 'N-5/N-6', facility: 'air' },
      { label: 'Power boat 16 (53)', table: 'N-5/N-6', facility: 'air' },
      { label: 'Power boat 24 (78)', table: 'N-5/N-6', facility: 'air' },
      { label: 'Sail boat 5 (15)', table: 'N-5/N-6', facility: 'air' },
      { label: 'Sail boat 8 (26)', table: 'N-5/N-6', facility: 'air' },
      { label: 'Sail boat 12 (39)', table: 'N-5/N-6', facility: 'air' },
      { label: 'Sail boat 15 (49)', table: 'N-5/N-6', facility: 'air' },
      { label: 'Sail boat 21 (69)', table: 'N-5/N-6', facility: 'air' },
      { label: 'Sail boat 25 (83)', table: 'N-5/N-6', facility: 'air' },
      { label: 'Ship 27–46 (90–150)', table: 'N-5/N-6', facility: 'air' },
      { label: 'Ship 46–91 (150–300)', table: 'N-5/N-6', facility: 'air' },
      { label: 'Ship > 91 (300)', table: 'N-5/N-6', facility: 'air' },
    ],
  },
  {
    table: 'N-9',
    title: 'Table N-9 — Sweep widths for visual land search (darat)',
    options: [
      { label: 'Person', table: 'N-9', facility: 'land' },
      { label: 'Vehicle', table: 'N-9', facility: 'land' },
      { label: 'Aircraft less than 5,700 kg', table: 'N-9', facility: 'land' },
      { label: 'Aircraft over 5,700 kg', table: 'N-9', facility: 'land' },
    ],
  },
];

/** Daftar datar seluruh opsi (urut tabel — untuk pencocokan usulan AI). */
export const IAMSAR_MANUAL_SEARCH_OBJECTS: ReadonlyArray<IamsarSearchObjectOption> =
  IAMSAR_SEARCH_OBJECT_GROUPS.flatMap((group) => group.options);

const normalize = (value: string): string =>
  value
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\(.*?\)/g, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/** Alias kata-kata dari naskah soal → token katalog (mis. "raft" → liferaft). */
const SYNONYMS: ReadonlyArray<readonly [RegExp, string]> = [
  [/\brafts?\b/g, 'liferaft'],
  [/\bpersons?\b|\borang\b|\bpax\b/g, 'person'],
  [/\bperahu\b|\bkaretn?\b|\brubber\b/g, 'boat'],
  [/\bkapal\b|\bvessels?\b/g, 'ship'],
  [/\bman\b|\bmeter\b|\bmetres?\b|\bmeters?\b/g, 'm'],
  [/\bgreater than\b|\blebih dari\b|\bdi atas\b/g, 'gt'],
  [/\bless than\b|\bkurang dari\b|\bdi bawah\b|\bunder\b/g, 'lt'],
];

interface IndexedOption {
  option: IamsarSearchObjectOption;
  norm: string;
  tokens: Set<string>;
}

let catalogIndex: IndexedOption[] | null = null;

function getCatalogIndex(): IndexedOption[] {
  if (catalogIndex) return catalogIndex;
  catalogIndex = IAMSAR_MANUAL_SEARCH_OBJECTS.map((option) => {
    const norm = normalize(option.label);
    return { option, norm, tokens: new Set(norm.split(' ').filter((t) => t !== '')) };
  });
  return catalogIndex;
}

/**
 * Cocokkan usulan bebas dari analisis AI ke objek Tabel N-4/N-5/N-6/N-9 —
 * pertandingan EXACT dulu, lalu skor token (dengan alias raft/kapal/perahu,
 * person/orang, gt/lt). Tanpa kecocokan meyakinkan → null (usulan tetap
 * dipakai sebagai mode "Lainnya" — tidak dipaksakan ke tabel).
 */
export function matchIamsarSearchObjectOption(proposal: string): IamsarSearchObjectOption | null {
  const raw = (proposal ?? '').trim();
  if (raw === '') return null;
  const index = getCatalogIndex();
  const norm = normalize(raw);
  // 1) Kecocokan persis (setelah normalisasi).
  const exact = index.find((item) => item.norm === norm);
  if (exact) return exact.option;
  // 2) Terapkan alias pada query lalu cocokkan persis lagi.
  let aliased = norm;
  for (const [pattern, replacement] of SYNONYMS) aliased = aliased.replace(pattern, replacement);
  aliased = aliased.replace(/\s+/g, ' ').trim();
  const exactAliased = index.find((item) => item.norm === aliased);
  if (exactAliased) return exactAliased.option;
  // 3) Skor token: fraksi token query yang ada di opsi + bonus subset penuh.
  const queryTokens = aliased.split(' ').filter((t) => t.length >= 2);
  if (queryTokens.length === 0) return null;
  let best: IndexedOption | null = null;
  let bestScore = 0;
  for (const item of index) {
    let hits = 0;
    for (const token of queryTokens) {
      if (item.tokens.has(token)) hits += 1;
    }
    if (hits === 0) continue;
    let score = hits / queryTokens.length;
    if (item.norm.includes(aliased) || aliased.includes(item.norm)) score = Math.max(score, 0.8);
    // "person in water" tanpa kelas = PIW (muncul di 2 tabel) — ambil N-4.
    if (score > bestScore + 1e-9) {
      best = item;
      bestScore = score;
    }
  }
  return best && bestScore >= 0.5 ? best.option : null;
}
