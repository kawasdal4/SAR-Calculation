'use client';

/**
 * HALAMAN KERANGKA PROFIL (TAHAP 4).
 *
 * Dirender sebagai satu-satunya TabsContent ketika profil aktif `notPopulated`
 * (IAMSAR s/d Tahap 6): struktur grup tab tetap tampil di navigasi, tetapi
 * SETIAP tab membuka halaman kerangka ini — bukan konten AusSAR. Halaman
 * sengaja TIDAK menerima state halaman AusSAR apa pun (pemisahan state §5b
 * docs/AUDIT_TAHAP1.md): hanya identitas profil + tab aktif.
 *
 * Peta tab→grup di bawah adalah cermin statis dari TabsList di page.tsx;
 * bila struktur tab berubah, sesuaikan kedua tempat (uji kontrak menjaga
 * daftar nilai tab profil tidak bocor ke kerangka).
 */

import {
  Anchor,
  Calculator,
  ClipboardList,
  FileCheck,
  FileText,
  Flag,
  Layers,
  Mountain,
  Navigation,
  Plane,
  Ship,
  Sparkles,
  Split,
  Target,
  Wind,
} from 'lucide-react';
import { TabsContent } from '@/components/ui/tabs';
import type { SarProfile } from '@/methods/profile';
import { IamsarEditionLine, ProvenanceBadge, StaleBadge } from '@/components/sar/ProvenanceBadges';

interface SkeletonGroup {
  id: string;
  label: string;
  tabs: Array<{ value: string; label: string }>;
}

const SKELETON_GROUPS: SkeletonGroup[] = [
  {
    id: 'umum',
    label: 'Komando',
    tabs: [
      { value: 'all-worksheets', label: 'Semua Worksheet' },
      { value: 'search-pattern', label: 'Pola & Rute' },
      { value: 'briefing-debrief', label: 'Briefing & De-briefing' },
      { value: 'generator', label: 'Generator Soal' },
    ],
  },
  {
    id: 'udara',
    label: 'Udara',
    tabs: [
      { value: 'awa', label: '1. AWA + MoBo' },
      { value: 'aero', label: '2. Aero Drift (ADW)' },
      { value: 'ups', label: 'UPS Plotter' },
      { value: 'intercept-udara', label: 'Intercept' },
      { value: 'asset-allocation-udara', label: 'Alokasi Aset' },
      { value: 'basic-calc-udara', label: 'Hitung Dasar' },
      { value: 'renops-udara', label: 'Renops' },
    ],
  },
  {
    id: 'laut',
    label: 'Laut',
    tabs: [
      { value: 'asw', label: '3. ASW + MoBo' },
      { value: 'ws1', label: '4. WS 1 (Datum)' },
      { value: 'datum-chain', label: 'Datum Lanjutan (TWC/WC/LW/E)' },
      { value: 'ws2', label: '5. WS 2 (Maritime)' },
      { value: 'ws8', label: '6. WS 8 (Kapal)' },
      { value: 'zta', label: '7. Zta (L-1)' },
      { value: 'wdd', label: '8. Datums Diverging (L-4)' },
      { value: 'ea', label: '9. Effort Allocation (L-7/L-8)' },
      { value: 'ea-gen', label: '10. EA Generalized (L-18/L-19)' },
      { value: 'sap', label: '11. Action Plan (L-23/24)' },
      { value: 'eval', label: '12. Evaluation (L-28)' },
      { value: 'mpm', label: '13. Initial Prob. Maps (M-1..M-21)' },
      { value: 'intercept-laut', label: 'Intercept' },
      { value: 'asset-allocation-laut', label: 'Alokasi Aset' },
      { value: 'basic-calc-laut', label: 'Hitung Dasar' },
      { value: 'renops-laut', label: 'Renops' },
    ],
  },
  {
    id: 'darat',
    label: 'Darat',
    tabs: [
      { value: 'ws3', label: 'WS 3 (Land)' },
      { value: 'ws4', label: 'WS 4 (Radius)' },
      { value: 'intercept-darat', label: 'Intercept' },
      { value: 'asset-allocation-darat', label: 'Alokasi Aset' },
      { value: 'basic-calc-darat', label: 'Hitung Dasar' },
      { value: 'renops-darat', label: 'Renops' },
    ],
  },
];

const GROUP_ICONS: Record<string, typeof Flag> = {
  umum: Flag,
  udara: Plane,
  laut: Ship,
  darat: Mountain,
};

export default function ProfileSkeletonPage({
  profile,
  activeTab,
}: {
  profile: SarProfile;
  activeTab: string;
}) {
  const activeGroup = SKELETON_GROUPS.find((group) => group.tabs.some((tab) => tab.value === activeTab));
  const activeTabLabel = activeGroup?.tabs.find((tab) => tab.value === activeTab)?.label ?? activeTab;

  return (
    <TabsContent value={activeTab} className="mt-0" key={`skeleton-${profile.id}`}>
      <div className="rounded-xl border border-slate-300 bg-white shadow-sm overflow-hidden">
        {/* Banner identitas profil */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-3">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-2.5 py-1 text-xs font-bold text-white">
              <Flag className="h-3.5 w-3.5" /> {profile.label}
            </span>
            <span className="text-xs text-slate-600">{profile.edition}</span>
            {profile.notPopulated && (
              <span
                className="inline-flex items-center rounded-md bg-amber-50 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-amber-800 ring-1 ring-amber-300"
                title="Profil kerangka: struktur navigasi tersedia, konten metode/lembar kerja belum diisi"
              >
                Kerangka — belum diisi
              </span>
            )}
          </div>
          <span className="text-[11px] text-slate-500" title="Tab aktif dan grupnya pada struktur navigasi">
            Tab: <b className="text-slate-700">{activeTabLabel}</b>
            {activeGroup ? ` · Grup ${activeGroup.label}` : ''}
          </span>
        </div>

        {/* Isi kerangka */}
        <div className="px-4 py-6">
          <div className="mx-auto max-w-2xl text-center">
            <h3 className="text-sm font-bold text-slate-900">
              Lembar kerja profil {profile.label} belum tersedia
            </h3>
            <p className="mx-auto mt-2 max-w-xl text-xs leading-relaxed text-slate-600">
              Struktur navigasi profil ini mengikuti kerangka aplikasi, namun konten metode,
              lembar kerja, dan ekspor masih kosong dan diisi bertahap pada sub-tahap
              berikutnya. Profil AusSAR tetap tersedia penuh melalui toggle profil di header
              dan tidak terpengaruh oleh profil ini.
            </p>
            <p className="mt-2 text-[11px] text-slate-400">
              Hasil hitungan yang tersimpan tetap milik profil asalnya — profil kerangka tidak
              membaca maupun mengubahnya.
            </p>
          </div>

          {/* Struktur grup tab (cermin navigasi) */}
          <div className="mx-auto mt-6 grid max-w-3xl grid-cols-1 gap-3 sm:grid-cols-2">
            {SKELETON_GROUPS.map((group) => {
              const Icon = GROUP_ICONS[group.id] ?? Flag;
              const isActive = activeGroup?.id === group.id;
              return (
                <div
                  key={group.id}
                  className={`rounded-lg border px-3 py-2.5 ${isActive ? 'border-emerald-300 bg-emerald-50/60' : 'border-slate-200 bg-slate-50/60'}`}
                >
                  <div className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wide text-slate-700">
                    <Icon className="h-3.5 w-3.5" /> {group.label}
                    {isActive && <span className="ml-auto text-[10px] font-semibold normal-case tracking-normal text-emerald-700">tab aktif</span>}
                  </div>
                  <ul className="mt-1.5 flex flex-wrap gap-1">
                    {group.tabs.map((tab) => (
                      <li
                        key={tab.value}
                        className={`rounded border px-1.5 py-0.5 text-[10px] ${
                          tab.value === activeTab
                            ? 'border-emerald-400 bg-emerald-100 font-bold text-emerald-900'
                            : 'border-slate-200 bg-white text-slate-500'
                        }`}
                      >
                        {tab.label}
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </div>

          {/* Catatan penyusunan + dasar provenance (6B) */}
          <div className="mx-auto mt-5 max-w-3xl rounded-lg border border-sky-200 bg-sky-50/70 px-3 py-2.5 text-[11px] leading-relaxed text-slate-700">
            <div className="flex flex-wrap items-center gap-2">
              <b className="text-slate-900">Status pengisian:</b>
              <IamsarEditionLine source="Vol I–III" />
            </div>
            <p className="mt-1.5">
              Mesin hitung IAMSAR telah terisi dan diuji (sub-tahap 6C–6J: datum marine WGS-84,
              sweep width N-4…N-9, POD/effort/alokasi, leeway &amp; ADW B.1–B.13, pola §5.5/§5.6,
              form Vol III, ekspor berlabel edisi, matriks ENV-01…ENV-12). Penyusunan UI lembar
              kerja menyusul; setiap panel akan memakai dasar provenance generik berikut:
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              <ProvenanceBadge status="VERIFIED" source="teks tercetak" />
              <ProvenanceBadge status="APPROX" source="baca graf" />
              <ProvenanceBadge status="DERIVED" source="engine" />
              <StaleBadge state="stale" />
              <StaleBadge state="snapshot" />
            </div>
            <p className="mt-2 text-[10px] text-slate-500">
              Aturan: perubahan input hulu menandai hasil hilir STALE (wajib hitung ulang); hasil
              yang disahkan tersimpan sebagai snapshot yang tidak dimutasi. Badge hanya aktif pada
              profil IAMSAR — profil AusSAR dibekukan (tests/baseline).
            </p>
          </div>
        </div>
      </div>
    </TabsContent>
  );
}
