'use client';

import { useEffect, useMemo, useState } from 'react';
import { Bell, Check, MapPinned } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { emitIamsarAiFieldUpdate } from '@/lib/sar/iamsarAiBridge';
import { buildIamsarMapOverlay } from '@/lib/sar/iamsarMapOverlay';
import {
  buildIamsarResults,
  type IamsarFormStore,
} from '@/lib/sar/iamsarFormState';
import { useIamsarFormStoreLive } from '@/lib/sar/useIamsarFormStoreLive';
import { useIamsarAssetAllocSnapshot } from '@/lib/sar/useIamsarAssetAllocSnapshot';
import {
  applyIamsarPatternInputPatch,
  IAMSAR_PATTERN_CLEAN_INPUTS,
  type GeometricCode,
  type IamsarPatternInputs,
} from '@/lib/sar/iamsarPatternState';
import { IAMSAR_LEEWAY_ENTRIES } from '@/methods/iamsar/leewayN';
import type { SruAssetInput } from '@/lib/sar/assetAllocation';
import { toast } from 'sonner';

const FIELD_LABELS: Record<string, string> = {
  'wc.hemi': 'Pilih belahan bumi untuk koreksi angin',
  'twc.path': 'Pakai arus terhitung atau pengamatan langsung?',
  'lw.entry': 'Objek apa yang sedang dicari?',
  'lw.errSub': 'Pilih kondisi objek yang paling sesuai',
  'ea.datumKind': 'Jenis sebaran posisi korban',
  'ea.fsMode': 'Kondisi pencarian yang diperkirakan',
  'ea.c1.s': 'Jarak antar lintasan pencarian (NM)',
  'ea.orientation': 'Arah kotak area pencarian (°T)',
  'ea.areaShape': 'Bentuk kotak untuk posisi yang menyebar',
  'ea.ext': 'Perpanjangan garis datum',
  'ea.extEnd': 'Ujung garis yang diperpanjang',
  'map.domain': 'Peta utama yang ingin digunakan',
  'pattern-code': 'Pilih bentuk pola pencarian',
};

const WORKSHEET_DECISION_KEYS = [
  'wc.hemi', 'twc.path', 'lw.entry', 'lw.errSub', 'ea.datumKind', 'ea.fsMode',
  'ea.c1.s', 'ea.orientation', 'ea.areaShape', 'ea.ext', 'ea.extEnd', 'map.domain',
];

const INPUT_CLASS = 'mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-100';

function readPatternInputs(): IamsarPatternInputs {
  try {
    const parsed = JSON.parse(window.localStorage.getItem('sar.iamsar.pattern.v1') ?? '{}') as {
      inputs?: Partial<IamsarPatternInputs>;
    };
    return { ...IAMSAR_PATTERN_CLEAN_INPUTS, ...(parsed.inputs ?? {}) };
  } catch {
    return { ...IAMSAR_PATTERN_CLEAN_INPUTS };
  }
}

function SelectField({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: Array<{ value: string; label: string }>;
}) {
  return (
    <label className="block text-xs font-semibold text-slate-700">
      {label}
      <select className={INPUT_CLASS} value={value} onChange={(event) => onChange(event.target.value)}>
        <option value="">Pilih salah satu…</option>
        {options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
      </select>
    </label>
  );
}

function NumberField({
  label,
  value,
  onChange,
  step = 'any',
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  step?: string;
}) {
  return (
    <label className="block text-xs font-semibold text-slate-700">
      {label}
      <input className={INPUT_CLASS} type="number" min="0" step={step} value={value} onChange={(event) => onChange(event.target.value)} />
    </label>
  );
}

function assetKey(domain: 'udara' | 'laut', asset: SruAssetInput) {
  return `${domain}:${asset.id}`;
}

export default function IamsarDecisionCenter({ onShowTab }: { onShowTab: (tab: 'search-pattern' | 'ea' | 'zta' | 'ws1') => void }) {
  const [open, setOpen] = useState(false);
  const { store, results } = useIamsarFormStoreLive();
  const assetAlloc = useIamsarAssetAllocSnapshot();
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [patternDraft, setPatternDraft] = useState<IamsarPatternInputs>(IAMSAR_PATTERN_CLEAN_INPUTS);
  const [assetSelection, setAssetSelection] = useState('');
  const [status, setStatus] = useState('');

  const sruOptions = useMemo(() => ([
    ...(assetAlloc.udara?.assets ?? []).map((asset) => ({ domain: 'udara' as const, asset })),
    ...(assetAlloc.laut?.assets ?? []).map((asset) => ({ domain: 'laut' as const, asset })),
  ]), [assetAlloc]);

  useEffect(() => {
    const refreshPattern = () => setPatternDraft(readPatternInputs());
    refreshPattern();
    window.addEventListener('sar:iamsar-pattern-changed', refreshPattern);
    return () => window.removeEventListener('sar:iamsar-pattern-changed', refreshPattern);
  }, []);

  useEffect(() => {
    const savedAssetRef = readPatternInputs().assetRef ?? '';
    if (sruOptions.some(({ domain, asset }) => assetKey(domain, asset) === savedAssetRef)) {
      setAssetSelection(savedAssetRef);
    }
  }, [sruOptions]);

  const openDialog = () => {
    const currentPattern = readPatternInputs();
    const values: Record<string, string> = {};
    for (const key of WORKSHEET_DECISION_KEYS) values[key] = store.values[key] ?? '';
    values['ea.areaShapeConfirmed'] = store.values['ea.areaShapeConfirmed'] ?? '';
    values['ea.c1.s'] ||= '';
    if (currentPattern.trackSpacingNm === '0' && values['ea.c1.s']) currentPattern.trackSpacingNm = values['ea.c1.s'];
    if (currentPattern.orientationDeg === '0' && values['ea.orientation']) currentPattern.orientationDeg = values['ea.orientation'];
    setDraft(values);
    setPatternDraft(currentPattern);
    setAssetSelection(sruOptions.some(({ domain, asset }) => assetKey(domain, asset) === currentPattern.assetRef)
      ? currentPattern.assetRef ?? ''
      : '');
    setStatus('');
    setOpen(true);
  };

  const updateDraft = (key: string, value: string) => setDraft((prev) => ({ ...prev, [key]: value }));
  const updatePattern = <K extends keyof IamsarPatternInputs>(key: K, value: IamsarPatternInputs[K]) =>
    setPatternDraft((prev) => ({ ...prev, [key]: value }));

  const datumKind = draft['ea.datumKind'] ?? '';
  const selectedLeeway = IAMSAR_LEEWAY_ENTRIES.find((entry) => entry.id === draft['lw.entry']);
  const leewaySubcases = Array.isArray(selectedLeeway?.leewayErrorKts) ? selectedLeeway.leewayErrorKts : [];
  const orientationDeg = Number(draft['ea.orientation']);
  const areaRequiredMissing = !datumKind
    || !draft['ea.fsMode']
    || !(Number(draft['ea.c1.s']) > 0)
    || !Number.isFinite(orientationDeg) || orientationDeg < 0 || orientationDeg >= 360
    || (datumKind === 'leeway' && (!draft['ea.areaShape'] || draft['ea.areaShapeConfirmed'] !== 'ya'))
    || (datumKind === 'line' && !draft['ea.ext']);
  const patternMissing = !patternDraft.code
    || !(Number(Number(patternDraft.trackSpacingNm) > 0 ? patternDraft.trackSpacingNm : draft['ea.c1.s']) > 0)
    || !(Number(patternDraft.speedKts) > 0)
    || !assetSelection
    || !Number.isFinite(Number(patternDraft.orientationDeg)) || Number(patternDraft.orientationDeg) < 0 || Number(patternDraft.orientationDeg) >= 360
    || (['SS', 'VS'].includes(patternDraft.code) && !patternDraft.turnDirection)
    || (patternDraft.code === 'VS'
      ? !(Number(patternDraft.sectorAngleDeg) > 0) || Number(patternDraft.sectorAngleDeg) > 360 || !(Number(patternDraft.sectorLegLengthNm) > 0) || Number(patternDraft.sectorLegCount) < 3
      : false);
  const pendingCount = useMemo(() => {
    const values = open ? draft : store.values;
    const selectedDatumKind = values['ea.datumKind'] ?? '';
    const requiredKeys = ['wc.hemi', 'twc.path', 'lw.entry', 'ea.datumKind', 'ea.fsMode', 'ea.c1.s', 'ea.orientation', 'map.domain'];
    if (leewaySubcases.length > 0) requiredKeys.push('lw.errSub');
    if (selectedDatumKind === 'leeway') requiredKeys.push('ea.areaShape');
    if (selectedDatumKind === 'line') requiredKeys.push('ea.ext');
    if (selectedDatumKind === 'line' && values['ea.ext'] === 'one') requiredKeys.push('ea.extEnd');
    let count = requiredKeys.filter((key) => !values[key]).length;
    if (selectedDatumKind === 'leeway' && values['ea.areaShapeConfirmed'] !== 'ya') count += 1;
    count += Number(!patternDraft.code)
      + Number(!(Number(patternDraft.trackSpacingNm) > 0) && !(Number(values['ea.c1.s']) > 0))
      + Number(!(Number(patternDraft.speedKts) > 0))
      + Number(!assetSelection)
      + Number(!Number.isFinite(Number(patternDraft.orientationDeg)) || Number(patternDraft.orientationDeg) < 0 || Number(patternDraft.orientationDeg) >= 360)
      + Number(['SS', 'VS'].includes(patternDraft.code) && !patternDraft.turnDirection)
      + Number(patternDraft.code === 'VS' && (!(Number(patternDraft.sectorAngleDeg) > 0) || Number(patternDraft.sectorAngleDeg) > 360 || !(Number(patternDraft.sectorLegLengthNm) > 0) || Number(patternDraft.sectorLegCount) < 3));
    return count;
  }, [open, draft, store.values, patternDraft, assetSelection, leewaySubcases.length]);

  const selectAsset = (key: string) => {
    setAssetSelection(key);
    const selected = sruOptions.find(({ domain, asset }) => assetKey(domain, asset) === key)?.asset;
    if (selected?.searchSpeedKts && selected.searchSpeedKts > 0) {
      updatePattern('speedKts', String(selected.searchSpeedKts));
    }
  };

  const applyDecisions = () => {
    const values = { ...draft };
    if (datumKind === 'line' && values['ea.ext'] === 'one' && !values['ea.extEnd']) {
      setStatus('Pilih ujung A atau B untuk satu perpanjangan garis.');
      return;
    }

    emitIamsarAiFieldUpdate({ formId: 'iamsar-ea', values });
    const nextStore: IamsarFormStore = { ...store, values: { ...store.values, ...values } };
    const nextResults = buildIamsarResults(nextStore, assetAlloc);
    const overlay = buildIamsarMapOverlay(nextStore, nextResults);
    const area = overlay.searchArea;
    if (area && !areaRequiredMissing) {
      const nextPattern: Partial<IamsarPatternInputs> = {
        mode: 'pattern',
        code: patternDraft.code as GeometricCode,
        lat: String(area.center.lat),
        lng: String(area.center.lng),
        trackSpacingNm: Number(patternDraft.trackSpacingNm) > 0 ? patternDraft.trackSpacingNm : values['ea.c1.s'] || '',
        speedKts: patternDraft.speedKts,
        orientationDeg: patternDraft.orientationDeg || values['ea.orientation'] || '',
        lengthNm: String(area.lengthNm),
        widthNm: String(area.widthNm),
        turnDirection: patternDraft.turnDirection || 'right',
      };
      nextPattern.assetRef = assetSelection;
      if (patternDraft.code === 'VS') {
        nextPattern.sectorAngleDeg = patternDraft.sectorAngleDeg;
        nextPattern.sectorLegLengthNm = patternDraft.sectorLegLengthNm;
        nextPattern.sectorLegCount = patternDraft.sectorLegCount;
      }
      if (patternDraft.code === 'SS') nextPattern.lengthNm = String(Math.min(area.lengthNm, area.widthNm));
      applyIamsarPatternInputPatch({ ...patternDraft, ...nextPattern });
      if (patternMissing) {
        toast.warning('Kotak area sudah diperbarui. Lengkapi pilihan pola yang masih kurang pada worksheet Search Pattern.');
      } else {
        toast.success('Pilihan tersimpan. Kotak area dan pola sudah diperbarui pada peta.');
      }
      setOpen(false);
      onShowTab('search-pattern');
      return;
    }

    if (!areaRequiredMissing && !area) {
      toast.warning('Pilihan tersimpan. Kotak belum dapat dihitung; lengkapi Zta, datum, dan usaha pencarian pada worksheet.');
    } else {
      toast.warning('Pilihan tersimpan. Lengkapi keputusan yang masih kosong agar area dan pola dapat digambar.');
    }
    setOpen(false);
    onShowTab(nextResults.datum ? nextResults.zta ? 'ea' : 'zta' : 'ws1');
  };

  const fieldRow = (key: string, options: Array<{ value: string; label: string }>, help?: string) => (
    <div className="rounded-lg border border-slate-200 bg-white p-3" key={key}>
      <SelectField label={FIELD_LABELS[key] ?? key} value={draft[key] ?? ''} onChange={(value) => {
        updateDraft(key, value);
        if (key === 'lw.entry') updateDraft('lw.errSub', '');
      }} options={options} />
      {help && <p className="mt-1 text-[11px] text-slate-500">{help}</p>}
    </div>
  );

  return (
    <>
      <button
        type="button"
        onClick={openDialog}
        className="relative inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-500 px-3 py-1.5 text-xs font-bold text-slate-950 shadow transition hover:bg-amber-400 focus:outline-none focus:ring-2 focus:ring-amber-200"
        aria-label={`Buka keputusan IAMSAR, ${pendingCount} belum dipilih`}
        title="Kumpulkan keputusan worksheet dan peta IAMSAR"
      >
        <Bell className="h-3.5 w-3.5" aria-hidden="true" /> Keputusan IAMSAR
        {pendingCount > 0 && <span className="rounded-full bg-white px-1.5 py-0.5 text-[10px] leading-none">{pendingCount}</span>}
      </button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90vh] max-w-3xl overflow-hidden p-0">
          <DialogHeader className="border-b border-slate-200 bg-slate-50 px-5 py-4 pr-12">
            <DialogTitle className="flex items-center gap-2 text-base text-slate-900">
              <MapPinned className="h-5 w-5 text-emerald-700" /> Keputusan pencarian IAMSAR
            </DialogTitle>
            <DialogDescription className="text-xs leading-relaxed">
              Lengkapi pilihan yang masih diperlukan. Hasilnya masuk ke worksheet dan dipakai untuk menggambar area serta pola pada peta.
            </DialogDescription>
          </DialogHeader>
          <div className="max-h-[calc(90vh-150px)] space-y-5 overflow-y-auto px-5 py-4">
            <section className="space-y-2">
              <div>
                <h3 className="text-sm font-bold text-slate-900">A. Data dan area pencarian</h3>
                <p className="text-[11px] text-slate-500">Pilihan ini melengkapi perhitungan datum dan kotak search area.</p>
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                {fieldRow('lw.entry', IAMSAR_LEEWAY_ENTRIES.map((entry) => ({ value: entry.id, label: `${entry.figure} · ${entry.label}` })))}
                {leewaySubcases.length > 0 && fieldRow('lw.errSub', leewaySubcases.map((subcase) => ({ value: subcase.label, label: `${subcase.label} · ${subcase.leewayErrorKts} kt` })))}
                {fieldRow('wc.hemi', [{ value: 'north', label: 'Utara' }, { value: 'south', label: 'Selatan' }])}
                {fieldRow('twc.path', [{ value: 'computed', label: 'Gunakan hasil hitung (disarankan bila data tersedia)' }, { value: 'observed', label: 'Gunakan arus/vektor pengamatan langsung' }])}
                {fieldRow('ea.datumKind', [{ value: 'point', label: 'Titik — satu perkiraan posisi' }, { value: 'leeway', label: 'Menyebar — dipengaruhi arah angin (leeway)' }, { value: 'line', label: 'Garis — posisi menyebar sepanjang garis' }])}
                {fieldRow('ea.fsMode', [{ value: 'ideal', label: 'Kondisi ideal' }, { value: 'normal', label: 'Kondisi normal' }], 'Pilih kondisi pencarian yang paling sesuai dengan keadaan operasi.')}
                {fieldRow('map.domain', [{ value: 'laut', label: 'Peta laut' }, { value: 'darat', label: 'Peta darat' }])}
                <div className="rounded-lg border border-slate-200 bg-white p-3">
                  <NumberField label={FIELD_LABELS['ea.c1.s']} value={draft['ea.c1.s'] ?? ''} onChange={(value) => {
                    updateDraft('ea.c1.s', value);
                    if (Number(patternDraft.trackSpacingNm) <= 0) updatePattern('trackSpacingNm', value);
                  }} />
                  <p className="mt-1 text-[11px] text-slate-500">Masukkan nilai S yang dipilih dari worksheet alokasi usaha/track spacing.</p>
                </div>
                <div className="rounded-lg border border-slate-200 bg-white p-3">
                  <NumberField label={FIELD_LABELS['ea.orientation']} value={draft['ea.orientation'] ?? ''} onChange={(value) => {
                    updateDraft('ea.orientation', value);
                    if (patternDraft.orientationDeg === '0') updatePattern('orientationDeg', value);
                  }} />
                  <p className="mt-1 text-[11px] text-slate-500">Arah utara sejati (°T). Bisa memakai arah LKP ke datum dari worksheet Datum.</p>
                </div>
                {datumKind === 'leeway' && <>
                  {fieldRow('ea.areaShape', [{ value: 'rectangle', label: 'Satu kotak panjang' }, { value: 'squares', label: 'Dua kotak' }], 'Pilih bentuk area berdasarkan perbandingan DD dan 4×E yang ditampilkan di worksheet EA.')}
                  <label className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-950 sm:col-span-2">
                    <input type="checkbox" className="mt-0.5" checked={draft['ea.areaShapeConfirmed'] === 'ya'} onChange={(event) => updateDraft('ea.areaShapeConfirmed', event.target.checked ? 'ya' : '')} />
                    Saya mengonfirmasi bentuk area yang dipilih untuk rencana latihan/operasi ini.
                  </label>
                </>}
                {datumKind === 'line' && <>
                  {fieldRow('ea.ext', [{ value: 'none', label: 'Tanpa perpanjangan' }, { value: 'one', label: 'Perpanjang satu ujung' }, { value: 'two', label: 'Perpanjang kedua ujung' }])}
                  {draft['ea.ext'] === 'one' && fieldRow('ea.extEnd', [{ value: 'a', label: 'Ujung A' }, { value: 'b', label: 'Ujung B' }])}
                </>}
              </div>
            </section>

            <section className="space-y-2 border-t border-slate-200 pt-4">
              <div>
                <h3 className="text-sm font-bold text-slate-900">B. Search pattern</h3>
                <p className="text-[11px] text-slate-500">Pusat dan ukuran pola mengikuti hasil area. Kecepatan diambil dari SRU yang dipilih.</p>
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                <SelectField label={FIELD_LABELS['pattern-code']} value={patternDraft.code} onChange={(value) => updatePattern('code', value as GeometricCode)} options={[
                  { value: 'PS', label: 'PS — sapuan sejajar' },
                  { value: 'CS', label: 'CS — sapuan merayap' },
                  { value: 'SS', label: 'SS — kotak membesar' },
                  { value: 'VS', label: 'VS — pola sektor' },
                  { value: 'CSC', label: 'CSC — sapuan merayap terkoordinasi' },
                ]} />
                <label className="block rounded-lg border border-slate-200 bg-white p-3 text-xs font-semibold text-slate-700">
                  SRU pencari
                  <select className={INPUT_CLASS} value={assetSelection} onChange={(event) => selectAsset(event.target.value)}>
                    <option value="">Pilih SRU…</option>
                    {sruOptions.map(({ domain, asset }) => <option key={assetKey(domain, asset)} value={assetKey(domain, asset)}>{asset.name} · {domain} · {asset.searchSpeedKts || 'kecepatan belum ada'} kt</option>)}
                  </select>
                  {sruOptions.length === 0 && <span className="mt-1 block font-normal text-amber-800">Tambahkan SRU pada worksheet Alokasi Aset terlebih dahulu.</span>}
                </label>
                <div className="rounded-lg border border-slate-200 bg-white p-3">
                  <NumberField label="Jarak antar lintasan (NM)" value={patternDraft.trackSpacingNm} onChange={(value) => updatePattern('trackSpacingNm', value)} />
                  <p className="mt-1 text-[11px] text-slate-500">Gunakan S yang sudah dipilih pada worksheet EA.</p>
                </div>
                <div className="rounded-lg border border-slate-200 bg-white p-3">
                  <NumberField label="Kecepatan mencari (kt)" value={patternDraft.speedKts} onChange={(value) => updatePattern('speedKts', value)} />
                  <p className="mt-1 text-[11px] text-slate-500">Terisi otomatis saat SRU dipilih, atau masukkan nilai dari worksheet alokasi.</p>
                </div>
                <div className="rounded-lg border border-slate-200 bg-white p-3">
                  <NumberField label="Arah pola (°T)" value={patternDraft.orientationDeg} onChange={(value) => updatePattern('orientationDeg', value)} />
                  <p className="mt-1 text-[11px] text-slate-500">Boleh sama dengan arah kotak area jika pola mengikuti orientasi area.</p>
                </div>
                {(patternDraft.code === 'SS' || patternDraft.code === 'VS') && (
                  <SelectField label="Arah putaran pola" value={patternDraft.turnDirection} onChange={(value) => updatePattern('turnDirection', value as 'right' | 'left')} options={[{ value: 'right', label: 'Ke kanan' }, { value: 'left', label: 'Ke kiri' }]} />
                )}
                {patternDraft.code === 'VS' && <>
                  <NumberField label="Sudut sektor (°)" value={patternDraft.sectorAngleDeg} onChange={(value) => updatePattern('sectorAngleDeg', value)} />
                  <NumberField label="Panjang tiap kaki (NM)" value={patternDraft.sectorLegLengthNm} onChange={(value) => updatePattern('sectorLegLengthNm', value)} />
                  <NumberField label="Jumlah kaki (minimal 3)" value={patternDraft.sectorLegCount} onChange={(value) => updatePattern('sectorLegCount', value)} />
                </>}
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] text-slate-700">
                Area hasil engine saat ini: {results.ea?.lengthNm && results.ea.widthNm ? `${results.ea.lengthNm.toFixed(1)} × ${results.ea.widthNm.toFixed(1)} NM` : 'belum tersedia'}; datum: {results.datum?.datumLeft ? `${results.datum.datumLeft.lat.toFixed(4)}, ${results.datum.datumLeft.lng.toFixed(4)}` : 'belum tersedia'}.
              </div>
            </section>

            {status && <p role="status" className="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-900">{status}</p>}
          </div>
          <DialogFooter className="border-t border-slate-200 bg-white px-5 py-3">
            <button type="button" onClick={() => setOpen(false)} className="rounded-md border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50">Tutup</button>
            <button type="button" onClick={applyDecisions} className="inline-flex items-center gap-1.5 rounded-md bg-emerald-700 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-600">
              <Check className="h-3.5 w-3.5" /> Simpan pilihan &amp; buka peta
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
