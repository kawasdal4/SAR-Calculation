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

import { useEffect, useMemo, useState } from 'react';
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
import { iamsarLandWStoreKey } from '@/lib/sar/iamsarWs2State';
import { iamsarWs2MetaStoreKey, iamsarWs2WStoreKey } from '@/lib/sar/iamsarWs2State';
import { readIamsarAssetAllocPersist } from '@/lib/sar/iamsarAssetAllocStore';
import { loadIamsarFormStore, saveIamsarFormStore, withIamsarStoreEdited } from '@/lib/sar/iamsarFormState';
import { useIamsarFormStoreLive } from '@/lib/sar/useIamsarFormStoreLive';

// Label memakai ISTILAH ASLI IAMSAR Manual (Table N-9 & N-10, tidak diterjemahkan).
const N9_OBJECTS: Array<{ id: LandObjectN9; label: string; n10: LandObjectN10 }> = [
  { id: 'person', label: 'Person (missing person / hiker)', n10: 'person' },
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
  const { store } = useIamsarFormStoreLive();
  const [ztaColumn, setZtaColumn] = useState(() => Number(store.values['land.ztaColumn']) || 1);
  const [object, setObject] = useState<LandObjectN9>(() => (N9_OBJECTS.some((o) => o.id === store.values['land.searchObject']) ? store.values['land.searchObject'] : 'person') as LandObjectN9);
  const [altitude, setAltitude] = useState<string>(() => store.values['land.heightFt'] || '1000');
  const [visBand, setVisBand] = useState<string>(() => VIS_BANDS.includes(Number(store.values['land.visibilityNm'])) ? store.values['land.visibilityNm']! : '5');
  const [terrain, setTerrain] = useState<TerrainBandN10>(() => (['light', 'moderate', 'heavy'].includes(store.values['land.terrainBandN10'] ?? '') ? store.values['land.terrainBandN10'] : 'moderate') as TerrainBandN10);
  const fatigue = (store.values[`land.c${ztaColumn}.fatigue`] || store.values['land.fatigueAssessment'] || 'not-assessed') as 'significant' | 'not-significant' | 'not-assessed';
  const actualVisibilityRaw = store.values['land.visibilityNm'] ?? '';
  const actualVisibilityNm = Number(actualVisibilityRaw);
  const actualVisibilityIsExact = actualVisibilityRaw !== '' && VIS_BANDS.includes(actualVisibilityNm);
  const approvedVisibilityRaw = store.values[`land.c${ztaColumn}.visibilityApprovalActual`] ?? '';
  const approvedVisibilityBand = store.values[`land.c${ztaColumn}.visibilityApprovalBand`] ?? '';
  const visibilityNeedsReview = actualVisibilityRaw !== '' && !actualVisibilityIsExact && (approvedVisibilityRaw !== actualVisibilityRaw || !VIS_BANDS.includes(Number(approvedVisibilityBand)));
  const lookupVisibilityBand = actualVisibilityIsExact ? String(actualVisibilityNm) : !visibilityNeedsReview && approvedVisibilityBand ? approvedVisibilityBand : visBand;

  const n10Object = N9_OBJECTS.find((o) => o.id === object)!.n10;
  const wuNm = useMemo(
    () => lookupWuN9(object, Number(altitude) as LandAltitudeFt, Number(lookupVisibilityBand) as MarineVisibilityBandNm),
    [object, altitude, lookupVisibilityBand],
  );
  const ft = lookupFtN10(n10Object, terrain);
  const ff = fatigue === 'significant' ? 0.9 : 1;
  const wNm = wuNm !== null && fatigue !== 'not-assessed' && !visibilityNeedsReview ? computeCorrectedSweepWidthNm(wuNm, ft, ff) : null;
  const facilityDesignation = store.values[`zta.c${ztaColumn}.r1`] ?? '';
  const facilityName = store.values[`zta.c${ztaColumn}.r2`] ?? '';
  const assignmentEnvironment = store.values[`zta.c${ztaColumn}.searchEnvironment`] || store.values['zta.searchEnvironment'] || '';
  const availableAltitudes = ALTITUDES.filter((height) => lookupWuN9(object, height, Number(lookupVisibilityBand) as MarineVisibilityBandNm) !== null);

  const writeLandSource = (field: string, value: string) => {
    const current = loadIamsarFormStore();
    if (current.values[field] === value) return;
    saveIamsarFormStore(withIamsarStoreEdited({ ...current, values: { ...current.values, [field]: value } }));
  };

  const setAssignmentEnvironment = (environment: string) => {
    const current = loadIamsarFormStore();
    const values = { ...current.values };
    const key = `zta.c${ztaColumn}.searchEnvironment`;
    const previous = values[key] || values['zta.searchEnvironment'];
    if (previous !== environment) {
      delete values[iamsarLandWStoreKey(ztaColumn)];
      delete values[`land.meta.zta.c${ztaColumn}`];
      const labels = [values[`zta.c${ztaColumn}.r1`], values[`zta.c${ztaColumn}.r2`]].map((value) => (value ?? '').trim().toLowerCase());
      for (const domain of ['udara', 'laut'] as const) {
        for (const asset of readIamsarAssetAllocPersist(domain).assets) {
          if (!labels.includes(asset.name.trim().toLowerCase())) continue;
          delete values[iamsarWs2WStoreKey(asset.id, asset.assignedSubArea ?? '')];
          delete values[iamsarWs2MetaStoreKey(asset.id, asset.assignedSubArea ?? '')];
        }
      }
    }
    if (environment) values[key] = environment;
    else delete values[key];
    saveIamsarFormStore(withIamsarStoreEdited({ ...current, values }));
  };

  // Publish the existing N-9/N-10 calculation to this facility's Zta column.
  useEffect(() => {
    const key = iamsarLandWStoreKey(ztaColumn);
    const current = loadIamsarFormStore();
    const values = { ...current.values };
    const assignmentExists = !!(facilityDesignation.trim() || facilityName.trim());
    const environment = values[`zta.c${ztaColumn}.searchEnvironment`] || values['zta.searchEnvironment'];
    const nextW = assignmentExists && environment === 'land' && wNm !== null && Number.isFinite(wNm) && wNm > 0 ? String(wNm) : '';
    const metaKey = `land.meta.zta.c${ztaColumn}`;
    const calculationId = `land:${ztaColumn}:${object}:${altitude}:${lookupVisibilityBand}:${terrain}:${ff}:${nextW}`;
    const meta = nextW ? JSON.stringify({ calculationId, source: 'LAND_SWEEP_WIDTH', assignmentId: `zta.c${ztaColumn}`, tableWu: 'N-9', tableTerrain: 'N-10', object, heightFt: altitude, visibilityNm: actualVisibilityRaw || lookupVisibilityBand, tableVisibilityColumnNm: lookupVisibilityBand, wuNm, ft, fv: 1, terrainBand: terrain, fatigue, ff, correctedWNm: wNm, assignment: { designation: facilityDesignation, facility: facilityName }, version: 1 }) : '';
    if ((values[key] ?? '') === nextW && (values[metaKey] ?? '') === meta) return;
    if (nextW) values[key] = nextW;
    else delete values[key];
    if (meta) values[metaKey] = meta; else delete values[metaKey];
    saveIamsarFormStore(withIamsarStoreEdited({ ...current, values }));
  }, [ztaColumn, wNm, facilityDesignation, facilityName, store.values, object, altitude, lookupVisibilityBand, actualVisibilityRaw, wuNm, terrain, ft, fatigue, ff, visibilityNeedsReview]);

  // AI extracted case values are linked into the existing land selectors.
  useEffect(() => {
    const rawObject = `${store.values['id.searchObject'] ?? ''} ${store.values['lw.entry'] ?? ''}`.toLowerCase();
    if (/aircraft|pesawat/.test(rawObject)) {
      if (/under|less than|<\s*5[,.]?7|di bawah|kurang dari/.test(rawObject)) setObject('aircraft-lt5700kg');
      else if (/over|more than|>\s*5[,.]?7|di atas|lebih dari/.test(rawObject)) setObject('aircraft-gt5700kg');
    } else if (/vehicle|kendaraan|mobil|car|motor/.test(rawObject)) setObject('vehicle');
    else if (/person|people|pob|hiker|human|orang|korban/.test(rawObject)) setObject('person');

    const actualVisibilityNm = Number(store.values['zta.visNm']);
    if (Number.isFinite(actualVisibilityNm) && VIS_BANDS.includes(actualVisibilityNm)) setVisBand(String(actualVisibilityNm));
    const height = store.values[`zta.c${ztaColumn}.r7`];
    if (ALTITUDES.includes(Number(height) as LandAltitudeFt)) setAltitude(height!);
    const terrainSource = store.values['land.terrainBandN10'];
    if (['light', 'moderate', 'heavy'].includes(terrainSource ?? '')) setTerrain(terrainSource as TerrainBandN10);
    const aiObject = store.values['land.searchObject'];
    if (N9_OBJECTS.some((entry) => entry.id === aiObject)) setObject(aiObject as LandObjectN9);
    if (store.values['land.heightFt']) setAltitude(store.values['land.heightFt']);
    if (store.values['land.visibilityNm'] && VIS_BANDS.includes(Number(store.values['land.visibilityNm']))) setVisBand(store.values['land.visibilityNm']);
    const aiColumn = Number(store.values['land.ztaColumn']);
    if (Number.isInteger(aiColumn) && aiColumn >= 1 && aiColumn <= 20) setZtaColumn(aiColumn);
  }, [store.values, ztaColumn]);

  useEffect(() => {
    if (availableAltitudes.length && !availableAltitudes.includes(Number(altitude) as LandAltitudeFt)) setAltitude(String(availableAltitudes[0]));
  }, [availableAltitudes, altitude]);

  const reviewVisibility = () => {
    const choices = VIS_BANDS.map((band, index) => `${index + 1} = ${band} NM`).join('\n');
    const choice = window.prompt(`Actual visibility ${actualVisibilityRaw} NM tidak sama dengan kolom Table N-9. Pilih kolom referensi (tanpa interpolasi):\n${choices}`)?.trim();
    const selected = VIS_BANDS[Number(choice) - 1];
    if (!selected) return;
    const rationale = window.prompt('Catat alasan pemilihan kolom N-9 (wajib):')?.trim();
    if (!rationale) { window.alert('Pilihan tidak disimpan karena alasan planner wajib dicatat.'); return; }
    const current = loadIamsarFormStore();
    const values = { ...current.values,
      [`land.c${ztaColumn}.visibilityApprovalActual`]: actualVisibilityRaw,
      [`land.c${ztaColumn}.visibilityApprovalBand`]: String(selected),
      [`land.c${ztaColumn}.visibilityApprovalRationale`]: rationale,
    };
    saveIamsarFormStore(withIamsarStoreEdited({ ...current, values }));
  };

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

        <div className="flex flex-wrap items-center gap-2 rounded-md border border-slate-200 bg-slate-50 p-2 text-xs">
          <Label htmlFor="land-zta-column">Zta facility / SRU assignment</Label>
          <select id="land-zta-column" className="h-8 rounded border border-slate-300 bg-white px-2" value={ztaColumn}
            onChange={(event) => { const value = Number(event.target.value); setZtaColumn(value); writeLandSource('land.ztaColumn', String(value)); }}>
            {Array.from({ length: 20 }, (_, index) => index + 1).map((column) => {
              const designation = store.values[`zta.c${column}.r1`] || `Facility ${column}`;
              const facility = store.values[`zta.c${column}.r2`] || 'Not assigned';
              return <option key={column} value={column}>Zta {column}: {designation} · {facility}</option>;
            })}
          </select>
          <span className="text-slate-600">W dikirim hanya ke kolom ini: {facilityDesignation || '—'} · {facilityName || '—'}</span>
          <Label htmlFor="land-assignment-environment">Environment</Label>
          <select id="land-assignment-environment" className="h-8 rounded border border-slate-300 bg-white px-2" value={assignmentEnvironment}
            onChange={(event) => setAssignmentEnvironment(event.target.value)}>
            <option value="">Choose environment</option>
            <option value="land">Land search</option>
            <option value="maritime">Maritime search</option>
          </select>
        </div>

        <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
          <p className="font-semibold">Bukan worksheet marine drift — alur resmi pencarian darat IAMSAR:</p>
          <ol className="mt-1 list-decimal space-y-0.5 pl-4">
            <li>Wu darat dari <b>Table N-9</b> (visual land search, flat/open terrain) per objek × ketinggian × visibilitas.</li>
            <li>Koreksi vegetasi/terrain <b>ft dari Table N-10</b> — di darat ft berperan sebagai fw: <b>W = Wu × ft</b> (rantai §4.6.7).</li>
            <li>W tiap facility darat masuk worksheet <b>Zta (L-1)</b> → Effort Allocation <b>App. L (EA)</b>; peta probabilitas awal <b>App. M</b>; POD dibaca <b>Figure N-10</b> saat Evaluation (L-28).</li>
          </ol>
        </div>

        {/* Lookup N-9 + N-10 */}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-1">
            <Label className="text-xs">Search object (N-9)</Label>
            <Select value={object} onValueChange={(v) => { setObject(v as LandObjectN9); writeLandSource('land.searchObject', v); }}>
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
            <Select value={altitude} onValueChange={(v) => { setAltitude(v); writeLandSource('land.heightFt', v); }}>
              <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>
                {availableAltitudes.map((a) => (
                  <SelectItem key={a} value={String(a)} className="text-xs">{a} ft</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Visibility (NM)</Label>
            <Select value={visBand} onValueChange={(v) => { setVisBand(v); writeLandSource('land.visibilityNm', v); }}>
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
            <Select value={terrain} onValueChange={(v) => { setTerrain(v as TerrainBandN10); writeLandSource('land.terrainBandN10', v); }}>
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
          <div className="mt-2 flex flex-wrap items-center gap-2 border-t border-slate-200 pt-2 text-xs">
            <Label htmlFor="land-fatigue">Fatigue correction (Appendix L-3)</Label>
            <select id="land-fatigue" className="h-8 rounded border border-slate-300 bg-white px-2" value={fatigue}
              onChange={(event) => { const value = event.target.value as typeof fatigue; writeLandSource(`land.c${ztaColumn}.fatigue`, value); }}>
              <option value="not-assessed">Not assessed — W belum disahkan</option>
              <option value="not-significant">Fatigue not significant (ff = 1.0)</option>
              <option value="significant">Significant fatigue (ff = 0.9)</option>
            </select>
            <span>ff = {fatigue === 'significant' ? '0.9' : fatigue === 'not-significant' ? '1.0' : 'pending'}</span>
          </div>
          <div className="grid gap-1 text-xs sm:grid-cols-2">
            <div className="flex justify-between rounded border border-slate-200 bg-white px-2 py-1">
              <span className="text-slate-600">Wu (N-9) — {objectLabel(object)} @ {altitude} ft, {actualVisibilityRaw || visBand} NM (table: {lookupVisibilityBand} NM)</span>
              <span className="font-semibold text-slate-900">{wuNm === null ? '— (manual tidak memberi nilai)' : `${wuNm.toFixed(2)} NM`}</span>
            </div>
            <div className="flex justify-between rounded border border-slate-200 bg-white px-2 py-1">
              <span className="text-slate-600">ft (N-10) — {TERRAINS.find((t) => t.id === terrain)?.label}</span>
              <span className="font-semibold text-slate-900">{ft.toFixed(1)}</span>
            </div>
            <div className="flex justify-between rounded border border-emerald-200 bg-emerald-50 px-2 py-1 sm:col-span-2">
              <span className="font-medium text-emerald-800">W = Wu × ft × fv × ff (fv darat = 1.0)</span>
              <span className="font-bold text-emerald-900">{wNm === null ? '— isi Wu lain yang manual beri nilai' : `${wNm.toFixed(2)} NM`}</span>
            </div>
          </div>
          {visibilityNeedsReview && <div role="alert" className="mt-2 flex flex-wrap items-center gap-2 rounded border border-amber-300 bg-amber-50 p-2 text-xs text-amber-900">
            Actual visibility {actualVisibilityRaw} NM is between N-9 columns. No interpolation/rounding applied; select a reference column and record planner rationale.
            <button type="button" onClick={reviewVisibility} className="rounded bg-amber-700 px-2 py-1 font-semibold text-white">Review N-9 visibility</button>
          </div>}
          {fatigue === 'not-assessed' && <p role="alert" className="mt-2 text-xs font-semibold text-amber-800">Fatigue belum dinilai; W belum dikirim ke Zta.</p>}
          <p className="mt-1.5 text-[10px] text-slate-500">
            Sel &ldquo;—&rdquo; (mis. orang pada 1500/2000 ft) memang tidak diberikan manual — tidak diinterpolasi
            (aturan anti-mengarang repo). Lanjutkan: masukkan W ke worksheet Zta (L-1) sebagai facility darat.
          </p>
        </div>
      </CardContent>
    </Card>
  );
}
