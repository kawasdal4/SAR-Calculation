'use client';

/**
 * PANEL PENCARIAN DARAT IAMSAR (tab `land`) — pengisi tab darat profil
 * IAMSAR sesuai worksheet/tabel IAMSAR Manual 2022 (pengganti tab AusSAR
 * "WS 3 (Land)" / "WS 4 (Radius)" yang TIDAK ada di IAMSAR).
 *
 * Dasar referensi (docs/IAMSAR_INVENTORY.md §3/§5 — VERIFIED terhadap PDF
 * Vol II 2022): IAMSAR inti = laut/udara; pencarian darat memakai
 *  - Table N-9 — Sweep widths for visual land search (flat, open terrain;
 *    sel "—" = manual tidak memberi nilai — TIDAK diinterpolasi),
 *  - Table N-10 — Correction factors vegetation & high terrain (ft),
 *  - W = Wu × ft (ft darat berperan sebagai fw; rantai §4.6.7),
 *  - hasil W masuk worksheet App. L (Zta L-1 → EA) sebagai facility darat;
 *    peta probabilitas awal App. M; POD baca Figure N-10 (Evaluation).
 *
 * Sumber angka 100% dari modul terdigitasi src/methods/iamsar/sweepWidthN.ts
 * (lookupWuN9) & podEffort.ts (lookupFtN10) — tanpa nilai baru.
 */

import { useMemo, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Mountain, Calculator } from 'lucide-react';
import { IamsarEditionLine, ProvenanceBadge } from './ProvenanceBadges';
import {
  lookupWuN9,
  computeCorrectedSweepWidthNm,
  type LandObjectN9,
  type LandAltitudeFt,
  type MarineVisibilityBandNm,
} from '@/methods/iamsar/sweepWidthN';
import { lookupFtN10, type LandObjectN10, type TerrainBandN10 } from '@/methods/iamsar/podEffort';

// Label memakai ISTILAH ASLI IAMSAR Manual (Table N-9 & N-10, tidak diterjemahkan).
const N9_OBJECTS: Array<{ id: LandObjectN9; label: string; n10: LandObjectN10 }> = [
  { id: 'person', label: 'Person (PIW/hiker)', n10: 'person' },
  { id: 'vehicle', label: 'Vehicle', n10: 'vehicle' },
  { id: 'aircraft-lt5700kg', label: 'Aircraft less than 5,700 kg', n10: 'aircraft-lt5700kg' },
  { id: 'aircraft-gt5700kg', label: 'Aircraft over 5,700 kg', n10: 'aircraft-gt5700kg' },
];

const ALTITUDES: LandAltitudeFt[] = [500, 1000, 1500, 2000];
const VIS_BANDS = [3, 5, 10, 15, 20];
const TERRAINS: Array<{ id: TerrainBandN10; label: string }> = [
  { id: 'light', label: '15–60% vegetation or hilly' },
  { id: 'moderate', label: '60–85% vegetation or mountainous' },
  { id: 'heavy', label: 'Over 85% vegetation' },
];

const objectLabel = (id: LandObjectN9): string => N9_OBJECTS.find((o) => o.id === id)?.label ?? id;

export default function IamsarLandSearchPanel() {
  const [object, setObject] = useState<LandObjectN9>('person');
  const [altitude, setAltitude] = useState<string>('1000');
  const [visBand, setVisBand] = useState<string>('5');
  const [terrain, setTerrain] = useState<TerrainBandN10>('moderate');

  const n10Object = N9_OBJECTS.find((o) => o.id === object)!.n10;
  const wuNm = useMemo(
    () => lookupWuN9(object, Number(altitude) as LandAltitudeFt, Number(visBand) as MarineVisibilityBandNm),
    [object, altitude, visBand],
  );
  const ft = lookupFtN10(n10Object, terrain);
  const wNm = wuNm !== null ? computeCorrectedSweepWidthNm(wuNm, ft) : null;

  return (
    <Card data-sar-component="iamsar-land-search">
      <CardHeader className="pb-2">
        <CardTitle className="flex flex-wrap items-center gap-2 text-base">
          <Mountain className="h-4 w-4 text-amber-600" /> IAMSAR Land Search — Sweep Width &amp; Vegetation/Terrain Correction
          <Badge variant="outline" className="text-[10px]">Vol II App. N — Tabel N-9 &amp; N-10</Badge>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <IamsarEditionLine source="Vol II App. N — Tabel N-9/N-10" />

        <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
          <p className="font-semibold">Bukan worksheet marine drift — alur resmi pencarian darat IAMSAR:</p>
          <ol className="mt-1 list-decimal space-y-0.5 pl-4">
            <li>Wu darat dari <b>Table N-9</b> (visual land search, flat/open terrain) per objek × ketinggian × visibilitas.</li>
            <li>Koreksi vegetasi/terrain <b>ft dari Table N-10</b> — di darat ft berperan sebagai fw: <b>W = Wu × ft</b> (rantai §4.6.7).</li>
            <li>W tiap facility darat masuk worksheet <b>Zta (L-1)</b> → alokasi usaha <b>App. L (EA)</b>; peta probabilitas awal <b>App. M</b>; POD dibaca <b>Figure N-10</b> saat Evaluation (L-28).</li>
          </ol>
        </div>

        {/* Lookup N-9 + N-10 */}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-1">
            <Label className="text-xs">Search object (N-9)</Label>
            <Select value={object} onValueChange={(v) => setObject(v as LandObjectN9)}>
              <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>
                {N9_OBJECTS.map((o) => (
                  <SelectItem key={o.id} value={o.id} className="text-xs">{o.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Height (N-9)</Label>
            <Select value={altitude} onValueChange={setAltitude}>
              <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>
                {ALTITUDES.map((a) => (
                  <SelectItem key={a} value={String(a)} className="text-xs">{a} ft</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Visibility (NM)</Label>
            <Select value={visBand} onValueChange={setVisBand}>
              <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>
                {VIS_BANDS.map((v) => (
                  <SelectItem key={v} value={String(v)} className="text-xs">{v} NM</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Vegetation / high terrain (N-10)</Label>
            <Select value={terrain} onValueChange={(v) => setTerrain(v as TerrainBandN10)}>
              <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>
                {TERRAINS.map((t) => (
                  <SelectItem key={t.id} value={t.id} className="text-xs">{t.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
          <div className="mb-1 flex items-center gap-2 text-[10px] font-bold uppercase tracking-wider text-slate-500">
            <Calculator className="h-3 w-3" /> Hasil lookup (angka langsung tabel terdigitasi)
            <ProvenanceBadge status="VERIFIED" source="N-9/N-10" />
          </div>
          <div className="grid gap-1 text-xs sm:grid-cols-2">
            <div className="flex justify-between rounded border border-slate-200 bg-white px-2 py-1">
              <span className="text-slate-600">Wu (N-9) — {objectLabel(object)} @ {altitude} ft, {visBand} NM</span>
              <span className="font-semibold text-slate-900">{wuNm === null ? '— (manual tidak memberi nilai)' : `${wuNm.toFixed(2)} NM`}</span>
            </div>
            <div className="flex justify-between rounded border border-slate-200 bg-white px-2 py-1">
              <span className="text-slate-600">ft (N-10) — {TERRAINS.find((t) => t.id === terrain)?.label}</span>
              <span className="font-semibold text-slate-900">{ft.toFixed(1)}</span>
            </div>
            <div className="flex justify-between rounded border border-emerald-200 bg-emerald-50 px-2 py-1 sm:col-span-2">
              <span className="font-medium text-emerald-800">W = Wu × ft (sweep width terkoreksi darat)</span>
              <span className="font-bold text-emerald-900">{wNm === null ? '— isi Wu lain yang manual beri nilai' : `${wNm.toFixed(2)} NM`}</span>
            </div>
          </div>
          <p className="mt-1.5 text-[10px] text-slate-500">
            Sel &ldquo;—&rdquo; (mis. orang pada 1500/2000 ft) memang tidak diberikan manual — tidak diinterpolasi
            (aturan anti-mengarang repo). Lanjutkan: masukkan W ke worksheet Zta (L-1) sebagai facility darat.
          </p>
        </div>
      </CardContent>
    </Card>
  );
}
