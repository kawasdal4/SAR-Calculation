'use client';

import React, { useMemo, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { FileText, Printer, Wand2 } from 'lucide-react';
import { type LatLng } from '@/lib/sar/sarCalculations';
import { formatDMS } from '@/lib/sar/coordFormat';
import type { DatumResults } from '@/components/sar/DatumWorksheet';
import type { SearchPlanResults } from '@/components/sar/SearchPlanWorksheet';
import { useIamsarFormStoreLive } from '@/lib/sar/useIamsarFormStoreLive';
import { useIamsarAssetAllocSnapshot } from '@/lib/sar/useIamsarAssetAllocSnapshot';
import { buildIamsarMapOverlay } from '@/lib/sar/iamsarMapOverlay';

interface BriefingFormProps {
  lkp?: LatLng;
  datumResults?: DatumResults | null;
  searchResults?: SearchPlanResults | null;
  aswDirFrom?: number;
  aswSpeed?: number;
  /** Data form tersimpan (load kasus) — diprioritaskan di atas default terhitung. */
  initialState?: Record<string, string> | null;
  /** Mirror seluruh isian form ke induk — ikut tersimpan pada save case. */
  onStateChange?: (data: Record<string, string>) => void;
  className?: string;
}

export default function BriefingForm({
  datumResults,
  searchResults,
  initialState,
  onStateChange,
  className = '',
}: BriefingFormProps) {
  // Auto-filled state
  const [formData, setFormData] = useState(() => ({
    opTitle: '-', date: '-', sruName: '-', captainPilot: '-', accidentDetails: '-',
    targetDetails: '-', pobCount: '0', targetFrequencies: '-',
    searchAreaDesc: initialState?.searchAreaDesc
      ?? (searchResults
        ? `Luas Area: ${searchResults.Ao.toFixed(0)} NM², Dimensi: ${searchResults.searchAreaLength.toFixed(1)} × ${searchResults.searchAreaWidth.toFixed(1)} NM`
        : '0'),
    searchAreaCoords: initialState?.searchAreaCoords
      ?? (datumResults
        ? `A: ${formatDMS(datumResults.datumLeft.lat + 0.1, false)} - ${formatDMS(datumResults.datumLeft.lng - 0.1, true)}\nB: ${formatDMS(datumResults.datumRight.lat + 0.1, false)} - ${formatDMS(datumResults.datumRight.lng + 0.1, true)}\nC: ${formatDMS(datumResults.datumRight.lat - 0.1, false)} - ${formatDMS(datumResults.datumRight.lng + 0.1, true)}\nD: ${formatDMS(datumResults.datumLeft.lat - 0.1, false)} - ${formatDMS(datumResults.datumLeft.lng - 0.1, true)}`
        : '-'),
    searchPattern: '-', aircraftAltitude: '-', weatherData: '-',
    cspCoords: initialState?.cspCoords
      ?? (searchResults
        ? `CSP: ${formatDMS(searchResults.searchAreaCenter.lat, false)}, ${formatDMS(searchResults.searchAreaCenter.lng, true)}`
        : '-'),
    commsFreqs: '-',

    // Debriefing Section
    pointOfDeparture: '-', pointOfLanding: '-', depTime: '-', arrTime: '-',
    fieldObstacles: '-', observerCount: '0', victimFoundStatus: '-', otherNotes: '-',
    ...(initialState ?? {}),
  }));

  const updateField = (key: string, val: string) => {
    setFormData((prev) => ({ ...prev, [key]: val }));
  };

  // AUTO-GENERATE dari data IAMSAR (permintaan operator: tab briefing &
  // de-briefing diisi otomatis dari data yang ada — acuan pengisian IAMSAR
  // Manual Vol II: briefing mencakup situasi, objek, area/pola, cuaca, CSP,
  // dan rencana komunikasi; de-briefing mencatat fakta sortie). Hanya field
  // yang MASIH placeholder ('-', '', '0') yang diisi — ketikan planner dan
  // catatan de-briefing hasil sortie TIDAK PERNAH ditimpa.
  const { store: iamsarStore, results: iamsarResults } = useIamsarFormStoreLive();
  const assetAlloc = useIamsarAssetAllocSnapshot();
  const iamsarOverlay = useMemo(() => buildIamsarMapOverlay(iamsarStore, iamsarResults), [iamsarStore, iamsarResults]);
  const buildIamsarBriefingDraft = (): Record<string, string> => {
    const v = iamsarStore.values;
    const str = (key: string): string => (v[key] ?? '').trim();
    const area = iamsarOverlay.searchArea;
    const datum = iamsarOverlay.datumLeft ?? iamsarOverlay.datumRight ?? area?.center ?? null;
    const srus = iamsarOverlay.srus;
    const sruNames = [...new Set(srus.map((s) => s.name).filter(Boolean))].join(', ');
    // Kapten/PIC per SRU dari lembar Alokasi Aset (field pic header EST) —
    // laporan operator "form briefing belum auto-fill": field 4 kosong padahal
    // data captain tersedia di alokasi.
    const pics = (['udara', 'laut'] as const).flatMap((domain) =>
      (assetAlloc[domain]?.assets ?? [])
        .filter((a) => (a.pic ?? '').trim() !== '')
        .map((a) => `${a.pic!.trim()} (${a.name || a.id})`),
    );
    const picJoined = [...new Set(pics)].join(', ');
    // Titik keberangkatan & waktu dep (de-briefing, kolom kiri) — home base +
    // depTimeByAsset lembar Alokasi Aset; fakta sortie lain (pendaratan,
    // waktu tiba, temuan) TIDAK diarang.
    const homeBases = (['udara', 'laut'] as const).flatMap((domain) =>
      (assetAlloc[domain]?.assets ?? [])
        .map((a) => (a.homeBaseName ?? '').trim())
        .filter(Boolean),
    );
    const depTimes = (['udara', 'laut'] as const).flatMap((domain) => {
      const persist = assetAlloc[domain];
      return (persist?.assets ?? [])
        .map((a) => (persist?.depTimeByAsset?.[a.id] ?? '').trim())
        .filter(Boolean);
    });
    const patterns = [...new Set(srus.map((s) => s.code).filter((c): c is string => !!c))]
      .map((code) => `${code}${srus.find((s) => s.code === code)?.subAreaId ? ` (${srus.find((s) => s.code === code)!.subAreaId})` : ''}`)
      .join(', ');
    const altitudes = [...new Set(Object.keys(v).filter((k) => /^zta\.c\d+\.r7$/.test(k)).map((k) => `${v[k]} ft`))];
    const trackSpacings = [...new Set(Object.keys(v).filter((k) => /^ea\.c\d+\.s$/.test(k)).map((k) => `${v[k]} NM`))];
    const weatherBits = [
      str('zta.weather') && `weather ${str('zta.weather')}`,
      str('zta.windSpeedKts') && `angin ${str('zta.windSpeedKts')} kt`,
      str('zta.seaStateM') && `sea state ${str('zta.seaStateM')} m`,
      str('zta.visNm') && `visibilitas ${str('zta.visNm')} NM`,
    ].filter(Boolean).join(', ');
    const draft: Record<string, string> = {};
    const set = (key: string, value: string) => { if (value) draft[key] = value; };

    set('opTitle', str('id.caseTitle'));
    set('date', str('id.date') || new Date().toISOString().slice(0, 10));
    set('sruName', sruNames);
    set('captainPilot', picJoined);
    set('accidentDetails', [
      str('id.caseTitle') && `Kasus ${str('id.caseTitle')}`,
      str('id.searchObject') && `objek ${str('id.searchObject')}`,
      datum ? `LKP/datum ${formatDMS(datum.lat, false)}, ${formatDMS(datum.lng, true)}` : '',
      str('id.dateTime') && `datum time ${str('id.dateTime')}`,
    ].filter(Boolean).join(' — '));
    set('targetDetails', str('id.searchObject'));
    if (area) {
      set('searchAreaDesc', `Luas ± ${(area.lengthNm * area.widthNm).toFixed(0)} NM², dimensi ${area.lengthNm.toFixed(1)} × ${area.widthNm.toFixed(1)} NM, orientasi ${area.orientationDegT.toFixed(0)}°T (EA L-8 baris 14)`);
      set('searchAreaCoords', area.corners.map((c, i) => `${String.fromCharCode(65 + i)}: ${formatDMS(c.lat, false)} - ${formatDMS(c.lng, true)}`).join('\n'));
    }
    set('searchPattern', [
      patterns || null,
      trackSpacings.length ? `S = ${trackSpacings.join('/')}` : null,
    ].filter(Boolean).join(' — '));
    set('aircraftAltitude', altitudes.join(', '));
    set('weatherData', [weatherBits, str('zta.weatherSourceTime') && `sumber ${str('zta.weatherSourceTime')}`].filter(Boolean).join(' — '));
    const csps = srus.filter((s) => s.csp).map((s) => `${s.name || s.subAreaId || 'SRU'}: ${formatDMS(s.csp!.lat, false)}, ${formatDMS(s.csp!.lng, true)}`);
    if (csps.length) set('cspCoords', csps.join('\n'));
    // Rencana komunikasi standar on-scene IAMSAR (bukan nilai rekaan).
    set('commsFreqs', 'VHF ch 16 (on-scene primary) / 2182 kHz — watch terus-menerus');
    // DE-BRIEFING (kolom yang bisa disimpulkan dari data rencana): titik
    // keberangkatan = home base SRU, waktu berangkat = depTimeByAsset
    // Alokasi Aset. Titik pendaratan/waktu tiba/temuan korban = fakta sortie —
    // TIDAK diarang, tetap kosong untuk diisi crew.
    set('pointOfDeparture', [...new Set(homeBases)].join(', '));
    set('depTime', [...new Set(depTimes)].join(', '));
    return draft;
  };
  const applyIamsarAutoFill = () => {
    const draft = buildIamsarBriefingDraft();
    setFormData((prev) => {
      const next = { ...prev };
      for (const [key, value] of Object.entries(draft)) {
        const cur = (prev[key] ?? '').trim();
        // Timpa hanya placeholder ("-"/"") — isi planner tetap menang.
        if (cur === '' || cur === '-') next[key] = value;
      }
      return next;
    });
  };
  // Terapkan otomatis saat form masih placeholder (bukan load kasus). Karena
  // store IAMSAR & snapshot Alokasi Aset dihidupkan ASINKRON dari localStorage
  // (laporan operator "briefing belum auto-fill": effect sekali-jalan di mount
  // berjalan SEBELUM data siap → draft kosong), auto-fill dipicu ulang tiap
  // data berubah — aman karena hanya field placeholder yang diisi.
  React.useEffect(() => {
    if (initialState) return;
    applyIamsarAutoFill();
  }, [initialState, iamsarOverlay, assetAlloc]);

  // Mirror isian form ke induk tiap perubahan (formData object tunggal).
  React.useEffect(() => {
    onStateChange?.(formData);
  }, [onStateChange, formData]);

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className={`space-y-4 ${className}`}>
      <Card className="border-slate-300 shadow-sm bg-white print:border-none print:shadow-none">
        <CardHeader className="bg-slate-100 border-b border-slate-300 py-3 px-4 flex flex-row items-center justify-between print:hidden">
          <div className="flex items-center gap-2">
            <FileText className="h-5 w-5 text-slate-700" />
            <div>
              <CardTitle className="text-base font-bold text-slate-900">
                FORM BRIEFING & DEBRIEFING SRU
              </CardTitle>
              <p className="text-xs text-slate-500 font-mono">
                Peraturan Badan Nasional Pencarian dan Pertolongan (Perban No. 3 Tahun 2020)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={applyIamsarAutoFill}
            title="Isi field yang masih '-' dari data worksheet IAMSAR (kasus, datum, area, pola, cuaca, CSP, altitude)"
            className="flex items-center gap-1.5 text-xs bg-emerald-700 hover:bg-emerald-600 text-white font-semibold px-3 py-1.5 rounded transition-colors"
          >
            <Wand2 className="h-4 w-4" /> Generate otomatis (data IAMSAR)
          </button>
          <button
            type="button"
            onClick={handlePrint}
            className="flex items-center gap-1.5 text-xs bg-slate-900 hover:bg-slate-800 text-white font-semibold px-3 py-1.5 rounded transition-colors"
          >
            <Printer className="h-4 w-4" /> Cetak Form (Print)
          </button>
        </CardHeader>

        <CardContent className="p-6 space-y-6 text-slate-800">
          {/* Header Basarnas */}
          <div className="text-center border-b-2 border-slate-900 pb-3">
            <h2 className="text-base font-bold uppercase tracking-wider text-slate-900">
              BADAN NASIONAL PENCARIAN DAN PERTOLONGAN (BASARNAS)
            </h2>
            <h3 className="text-sm font-semibold uppercase text-slate-700 mt-0.5">
              BRIEFING UNIT PENCARIAN DAN PERTOLONGAN (SRU) OPERASI SAR
            </h3>
            <p className="text-xs text-slate-500 mt-1">Standar Formulir Perban 3/2020</p>
          </div>

          {/* Form Briefing Section */}
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="font-bold text-slate-700 block mb-1">
                  1. Nama Operasi SAR:
                </label>
                <input
                  type="text"
                  value={formData.opTitle}
                  suppressHydrationWarning onChange={(e) => updateField('opTitle', e.target.value)}
                  className="w-full bg-slate-50 border border-slate-300 rounded p-1.5 font-medium"
                />
              </div>
              <div>
                <label className="font-bold text-slate-700 block mb-1">2. Tanggal:</label>
                <input
                  type="text"
                  value={formData.date}
                  onChange={(e) => updateField('date', e.target.value)}
                  className="w-full bg-slate-50 border border-slate-300 rounded p-1.5 font-medium" suppressHydrationWarning
                />
              </div>
              <div>
                <label className="font-bold text-slate-700 block mb-1">
                  3. Nama Kapal / Pesawat Pencari (SRU):
                </label>
                <input
                  type="text"
                  value={formData.sruName}
                  onChange={(e) => updateField('sruName', e.target.value)}
                  className="w-full bg-slate-50 border border-slate-300 rounded p-1.5 font-medium" suppressHydrationWarning
                />
              </div>
              <div>
                <label className="font-bold text-slate-700 block mb-1">
                  4. Nama Nahkoda / Pilot in Command:
                </label>
                <input
                  type="text"
                  value={formData.captainPilot}
                  onChange={(e) => updateField('captainPilot', e.target.value)}
                  className="w-full bg-slate-50 border border-slate-300 rounded p-1.5 font-medium" suppressHydrationWarning
                />
              </div>
            </div>

            <div>
              <label className="font-bold text-slate-700 block mb-1">
                5. Informasi Detail Kecelakaan / KMM / Bencana:
              </label>
              <textarea
                rows={2}
                value={formData.accidentDetails}
                suppressHydrationWarning
                spellCheck={false}
                data-ms-editor="true"
                onChange={(e) => updateField('accidentDetails', e.target.value)}
                className="w-full bg-slate-50 border border-slate-300 rounded p-1.5 font-sans"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="font-bold text-slate-700 block mb-1">
                  6. Objek yang Dicari:
                </label>
                <input
                  type="text"
                  value={formData.targetDetails}
                  suppressHydrationWarning onChange={(e) => updateField('targetDetails', e.target.value)}
                  className="w-full bg-slate-50 border border-slate-300 rounded p-1.5 font-medium"
                />
              </div>
              <div>
                <label className="font-bold text-slate-700 block mb-1">
                  7. Jumlah POB (Person on Board):
                </label>
                <input
                  type="text"
                  value={formData.pobCount}
                  onChange={(e) => updateField('pobCount', e.target.value)}
                  className="w-full bg-slate-50 border border-slate-300 rounded p-1.5 font-medium" suppressHydrationWarning
                />
              </div>
              <div>
                <label className="font-bold text-slate-700 block mb-1">
                  8. Frekuensi Objek / EPIRB:
                </label>
                <input
                  type="text"
                  value={formData.targetFrequencies}
                  onChange={(e) => updateField('targetFrequencies', e.target.value)}
                  className="w-full bg-slate-50 border border-slate-300 rounded p-1.5 font-medium" suppressHydrationWarning
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="font-bold text-slate-700 block mb-1">
                  9. Area Pencarian (Luas & Dimensi):
                </label>
                <input
                  type="text"
                  value={formData.searchAreaDesc}
                  onChange={(e) => updateField('searchAreaDesc', e.target.value)}
                  className="w-full bg-slate-50 border border-slate-300 rounded p-1.5 font-medium" suppressHydrationWarning
                />
              </div>
              <div>
                <label className="font-bold text-slate-700 block mb-1">
                  10. Pola Pencarian & Track Spacing:
                </label>
                <input
                  type="text"
                  value={formData.searchPattern}
                  onChange={(e) => updateField('searchPattern', e.target.value)}
                  className="w-full bg-slate-50 border border-slate-300 rounded p-1.5 font-medium" suppressHydrationWarning
                />
              </div>
            </div>

            <div>
              <label className="font-bold text-slate-700 block mb-1">
                11. Koordinat Batas Area Pencarian:
              </label>
              <textarea
                rows={3}
                value={formData.searchAreaCoords}
                suppressHydrationWarning
                spellCheck={false}
                data-ms-editor="true"
                onChange={(e) => updateField('searchAreaCoords', e.target.value)}
                className="w-full bg-slate-50 border border-slate-300 rounded p-1.5 font-mono text-[11px]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="font-bold text-slate-700 block mb-1">
                  12. Kondisi Cuaca & Lingkungan:
                </label>
                <input
                  type="text"
                  value={formData.weatherData}
                  onChange={(e) => updateField('weatherData', e.target.value)}
                  className="w-full bg-slate-50 border border-slate-300 rounded p-1.5 font-medium" suppressHydrationWarning
                />
              </div>
              <div>
                <label className="font-bold text-slate-700 block mb-1">
                  13. Titik Mulai (CSP):
                </label>
                <input
                  type="text"
                  value={formData.cspCoords}
                  onChange={(e) => updateField('cspCoords', e.target.value)}
                  className="w-full bg-slate-50 border border-slate-300 rounded p-1.5 font-medium" suppressHydrationWarning
                />
              </div>
            </div>

            <div>
              <label className="font-bold text-slate-700 block mb-1">
                14. Rencana Komunikasi:
              </label>
              <input
                type="text"
                value={formData.commsFreqs}
                onChange={(e) => updateField('commsFreqs', e.target.value)}
                className="w-full bg-slate-50 border border-slate-300 rounded p-1.5 font-medium" suppressHydrationWarning
              />
            </div>
          </div>

          {/* Debriefing Section */}
          <div className="border-t-2 border-slate-300 pt-4 space-y-4 text-xs">
            <h3 className="text-sm font-bold uppercase text-slate-900 border-b border-slate-200 pb-1">
              DEBRIEFING UNIT PENCARIAN DAN PERTOLONGAN (SETELAH SORTIE)
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <label className="text-slate-600 block mb-1">Titik Keberangkatan:</label>
                <input
                  type="text"
                  value={formData.pointOfDeparture}
                  onChange={(e) => updateField('pointOfDeparture', e.target.value)}
                  className="w-full bg-slate-50 border border-slate-300 rounded p-1.5" suppressHydrationWarning
                />
              </div>
              <div>
                <label className="text-slate-600 block mb-1">Titik Pendaratan:</label>
                <input
                  type="text"
                  value={formData.pointOfLanding}
                  onChange={(e) => updateField('pointOfLanding', e.target.value)}
                  className="w-full bg-slate-50 border border-slate-300 rounded p-1.5" suppressHydrationWarning
                />
              </div>
              <div>
                <label className="text-slate-600 block mb-1">Waktu Berangkat:</label>
                <input
                  type="text"
                  value={formData.depTime}
                  onChange={(e) => updateField('depTime', e.target.value)}
                  className="w-full bg-slate-50 border border-slate-300 rounded p-1.5" suppressHydrationWarning
                />
              </div>
              <div>
                <label className="text-slate-600 block mb-1">Waktu Tiba:</label>
                <input
                  type="text"
                  value={formData.arrTime}
                  onChange={(e) => updateField('arrTime', e.target.value)}
                  className="w-full bg-slate-50 border border-slate-300 rounded p-1.5" suppressHydrationWarning
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-slate-600 block mb-1">Kendala di Lapangan:</label>
                <input
                  type="text"
                  value={formData.fieldObstacles}
                  onChange={(e) => updateField('fieldObstacles', e.target.value)}
                  className="w-full bg-slate-50 border border-slate-300 rounded p-1.5" suppressHydrationWarning
                />
              </div>
              <div>
                <label className="text-slate-600 block mb-1">Hasil & Temuan Korban:</label>
                <input
                  type="text"
                  value={formData.victimFoundStatus}
                  onChange={(e) => updateField('victimFoundStatus', e.target.value)}
                  className="w-full bg-slate-50 border border-slate-300 rounded p-1.5 font-bold" suppressHydrationWarning
                />
              </div>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
