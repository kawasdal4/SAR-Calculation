'use client';

/**
 * W1 — TAB DATUM WORKSHEET IAMSAR (K-13/K-14) — LAYOUT BARU (R2-2).
 *
 * Prinsip form asli tetap (halaman PDF ASLI sebagai latar, nilai overlay,
 * tanpa replika, error tanpa fallback, dokumen runtime dari R2). Layout
 * memakai IamsarWorksheetLayout (satu kolom: bilah status sticky →
 * worksheet penuh + zoom → panel accordion di bawah). Style guide overlay
 * (bold rata tengah #1a2a6c, lingkaran "circle one", tanpa garis bawah)
 * berasal dari computeOverlayItems — layar = ekspor = panel bawah.
 *
 * State store & engine TIDAK berubah (sar.iamsar.ws1.v1) — uji golden
 * App. Q tetap berlaku. HANYA tampilan yang berubah di tab ini.
 */

import { useMemo, useState } from 'react';
import {
  BookOpen,
  ClipboardCheck,
  Download,
  Layers,
  MapPin,
  RotateCcw,
} from 'lucide-react';
import { computeMarineDatum } from '@/methods/iamsar/datum';
import {
  buildMarineDatumInput,
  formatDm,
  IAMSAR_WS1_DEFAULTS,
  ws1Staleness,
  type IamsarWs1Inputs,
  type Ws1Snapshot,
} from '@/lib/sar/iamsarWs1State';
import { IamsarEditionLine, ProvenanceBadge, StaleBadge } from '../ProvenanceBadges';
import IamsarOriginalFormSheet from './IamsarOriginalFormSheet';
import IamsarWorksheetLayout, { type AccordionSection } from './IamsarWorksheetLayout';
import { IAMSAR_DATUM_CHAIN, IAMSAR_FORM_REGISTRY } from '@/methods/iamsar/forms/registry';
import { computeOverlayItems, rawEditText } from '@/methods/iamsar/forms/overlay';
import { overlayFormItems } from '@/methods/iamsar/forms/exportDatumWorksheet';
import { iamsarDocUrl, iamsarReferenceBaseUrl, iamsarReferenceDocs } from '@/methods/iamsar/reference';
import IamsarManualDialog from '../IamsarManualDialog';

const STORAGE_KEY = 'sar.iamsar.ws1.v1';
const DEFAULT_FORM_ID = 'iamsar-k13-datum';

function loadState(): { inputs: IamsarWs1Inputs; snapshot: Ws1Snapshot | null } {
  if (typeof window === 'undefined') return { inputs: IAMSAR_WS1_DEFAULTS, snapshot: null };
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as { inputs?: IamsarWs1Inputs; snapshot?: Ws1Snapshot | null };
      if (parsed.inputs) return { inputs: { ...IAMSAR_WS1_DEFAULTS, ...parsed.inputs }, snapshot: parsed.snapshot ?? null };
    }
  } catch {
    /* state korup → default */
  }
  return { inputs: IAMSAR_WS1_DEFAULTS, snapshot: null };
}

/** Field angka kecil untuk accordion (store dua arah). */
function NumField({
  label,
  value,
  onChange,
  hint,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  hint?: string;
}) {
  return (
    <label className="block">
      <span className="text-[10px] font-semibold text-slate-500">{label}</span>
      <input
        type="text"
        inputMode="decimal"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="mt-0.5 w-full rounded border border-slate-300 px-1.5 py-1 text-xs font-bold text-slate-800 focus:border-emerald-500 focus:outline-none"
      />
      {hint && <span className="mt-0.5 block text-[9px] text-slate-400">{hint}</span>}
    </label>
  );
}

function NumRow({ cells }: { cells: Array<[string, string, string | undefined]> }) {
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
      {cells.map(([label, value, hint]) => (
        <NumRow2 key={label} label={label} value={value} hint={hint} />
      ))}
    </div>
  );
}

function NumRow2({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-lg border border-slate-100 bg-slate-50/60 px-2.5 py-2">
      <div className="text-[10px] font-semibold text-slate-500">{label}</div>
      <div className="font-mono text-xs font-bold text-slate-800">{value}</div>
      {hint && <div className="text-[9px] text-slate-400">{hint}</div>}
    </div>
  );
}

export default function IamsarWs1FormTab() {
  const [state, setState] = useState(loadState);
  const { inputs, snapshot } = state;
  const [activeFormId, setActiveFormId] = useState<string>(DEFAULT_FORM_ID);
  const [exportStatus, setExportStatus] = useState<string | null>(null);
  const [manualOpen, setManualOpen] = useState(false);

  const inputsKey = useMemo(() => JSON.stringify(inputs), [inputs]);
  const engineInput = useMemo(() => buildMarineDatumInput(inputs), [inputs]);
  const result = useMemo(() => (engineInput ? computeMarineDatum(engineInput) : null), [engineInput]);
  const staleness = ws1Staleness(snapshot, inputsKey);
  const invalid = !result;

  const docUrl = useMemo(() => {
    const base = iamsarReferenceBaseUrl();
    const file = iamsarReferenceDocs().find((d) => d.id === 'iamsar-vol-ii')?.file;
    return base && file ? iamsarDocUrl(base, file) : null;
  }, []);

  const registered = IAMSAR_FORM_REGISTRY[activeFormId] ?? IAMSAR_FORM_REGISTRY[DEFAULT_FORM_ID];
  const form = registered.def;

  const { items, warnings } = useMemo(
    () => computeOverlayItems(form, inputs, result, registered.resolve),
    [form, inputs, result, registered],
  );

  const set = (key: keyof IamsarWs1Inputs) => (value: string) =>
    setState((prev) => ({ ...prev, inputs: { ...prev.inputs, [key]: value } }));

  const getEditText = (fieldId: string) => {
    const field = form.fields.find((f) => f.id === fieldId);
    return field ? rawEditText(field, inputs) : '';
  };

  const runExport = async (mode: 'form' | 'chain') => {
    if (!docUrl || !result) return;
    setExportStatus('Mengunduh halaman asli…');
    try {
      const res = await fetch(docUrl);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const bytes = new Uint8Array(await res.arrayBuffer());
      setExportStatus('Menimpa isian di halaman asli…');
      let outBytes: Uint8Array;
      let filename: string;
      if (mode === 'form') {
        const r = await overlayFormItems(bytes, items);
        outBytes = r.bytes;
        filename = registered.exportFile;
        setExportStatus(`Ekspor selesai — ${r.drawn} isian, ${r.circled} lingkaran.`);
      } else {
        const all = IAMSAR_DATUM_CHAIN.flatMap((id) => {
          const reg = IAMSAR_FORM_REGISTRY[id];
          return computeOverlayItems(reg.def, inputs, result, reg.resolve).items;
        });
        const r = await overlayFormItems(bytes, all);
        outBytes = r.bytes;
        filename = 'iamsar-rantai-datum-terisi.pdf';
        setExportStatus(`Ekspor paket selesai — ${r.drawn} isian, ${r.circled} lingkaran, 7 halaman.`);
      }
      const blob = new Blob([outBytes as BlobPart], { type: 'application/pdf' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setExportStatus(`Ekspor gagal: ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  const pageLabels = form.pages.map((p) => form.printedPageLabels[p] ?? String(p));

  const statusBar = (
    <>
      <span className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-2.5 py-1 text-xs font-bold text-white">
        IAMSAR · WS 1
      </span>
      <ProvenanceBadge status="VERIFIED" source="engine 6C (golden App. Q)" />
      <ProvenanceBadge status="APPROX" source="Figure N-2/N-3" />
      <StaleBadge state={staleness} />
      <span className="mx-1 h-4 w-px bg-slate-200" />
      {IAMSAR_DATUM_CHAIN.map((id) => {
        const reg = IAMSAR_FORM_REGISTRY[id];
        const active = id === activeFormId;
        return (
          <button
            key={id}
            type="button"
            onClick={() => setActiveFormId(id)}
            className={
              'rounded-md px-2 py-1 text-[11px] font-bold transition-colors ' +
              (active
                ? 'bg-slate-800 text-white'
                : 'border border-slate-300 bg-white text-slate-700 hover:border-slate-400 hover:bg-slate-50')
            }
          >
            {reg.shortLabel}
          </button>
        );
      })}
      <span className="mx-1 hidden h-4 w-px bg-slate-200 sm:block" />
      <button
        type="button"
        disabled={!result}
        onClick={() =>
          setState((prev) => ({
            ...prev,
            snapshot: { inputsKey, result: JSON.stringify(result), at: Date.now() },
          }))
        }
        className="flex items-center gap-1 text-[11px] font-bold bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white px-2.5 py-1 rounded-md transition-colors"
      >
        <ClipboardCheck className="h-3.5 w-3.5" /> Sahkan snapshot
      </button>
      <button
        type="button"
        disabled={!snapshot}
        onClick={() => setState((prev) => ({ ...prev, snapshot: null }))}
        className="flex items-center gap-1 text-[11px] font-bold bg-slate-600 hover:bg-slate-500 disabled:opacity-40 text-white px-2.5 py-1 rounded-md transition-colors"
      >
        <RotateCcw className="h-3.5 w-3.5" /> Hitung ulang
      </button>
      <button
        type="button"
        disabled={!result || !docUrl}
        onClick={() => runExport('form')}
        className="flex items-center gap-1 text-[11px] font-bold bg-sky-700 hover:bg-sky-600 disabled:opacity-40 text-white px-2.5 py-1 rounded-md transition-colors"
      >
        <Download className="h-3.5 w-3.5" /> Ekspor PDF
      </button>
      <a
        href="#panel-hasil"
        className="flex items-center gap-1 text-[11px] font-bold text-violet-700 border border-violet-300 bg-violet-50 hover:bg-violet-100 px-2.5 py-1 rounded-md transition-colors"
      >
        <MapPin className="h-3.5 w-3.5" /> Tampilkan di peta/UPS
      </a>
      <button
        type="button"
        onClick={() => setManualOpen(true)}
        className="flex items-center gap-1 text-[11px] font-bold text-slate-700 border border-slate-300 bg-white hover:bg-slate-50 px-2.5 py-1 rounded-md transition-colors"
      >
        <BookOpen className="h-3.5 w-3.5" /> Lihat sumber
      </button>
      {exportStatus && (
        <span className="w-full text-[10px] text-slate-500 sm:hidden lg:inline">{exportStatus}</span>
      )}
    </>
  );

  const sections: AccordionSection[] = [
    {
      id: 'panel-hulu',
      title: 'Nilai hulu — dari worksheet E (K-31/K-32)',
      open: true,
      badge: '4 nilai',
      content: (
        <div className="space-y-2">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <NumField label="Fix error (NM) — E-A.1" value={inputs.fixErrorNm} onChange={set('fixErrorNm')} />
            <NumField label="DR rate (%) — E-A.2" value={inputs.drRatePct} onChange={set('drRatePct')} />
            <NumField label="Jarak DR (NM) — E-A.3" value={inputs.drDistanceNm} onChange={set('drDistanceNm')} />
            <NumField label="Fix error unit pencari (NM) — E-C.1" value={inputs.facilityFixErrorNm} onChange={set('facilityFixErrorNm')} />
          </div>
          <p className="text-[10px] leading-relaxed text-slate-500">
            Kotak asli nilai-nilai ini ada di worksheet E (K-31/K-32) — dipetakan
            sebagai form asli pada R2-1. Mengisi di sini atau di form E menulis
            store yang sama.
          </p>
          <button
            type="button"
            onClick={() => setActiveFormId('iamsar-total-e')}
            className="text-[11px] font-bold text-sky-700 hover:bg-sky-50 px-2 py-1 rounded-md"
          >
            Buka worksheet E (K-31/K-32) →
          </button>
        </div>
      ),
    },
    {
      id: 'panel-input',
      title: 'Input worksheet datum (disunting di form asli atau di sini)',
      open: true,
      content: (
        <div className="space-y-3">
          <div>
            <div className="mb-1.5 text-[10px] font-bold uppercase tracking-wide text-slate-500">Posisi & interval</div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <NumField label="A.3 Latitude" value={inputs.lat} onChange={set('lat')} hint="cth. 37-10" />
              <NumField label="A.3 Longitude" value={inputs.lng} onChange={set('lng')} hint="cth. 065-45W" />
              <NumField label="B.2 Interval (jam)" value={inputs.intervalHours} onChange={set('intervalHours')} />
            </div>
          </div>
          <div>
            <div className="mb-1.5 text-[10px] font-bold uppercase tracking-wide text-slate-500">Angin & arus (hasil worksheet terlampir)</div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <NumField label="C.2 ASWDVe (kts)" value={inputs.aswdVeKts} onChange={set('aswdVeKts')} />
              <NumField label="D.1 TWC arah (°T)" value={inputs.twcDir} onChange={set('twcDir')} />
              <NumField label="D.1 TWC laju (kts)" value={inputs.twcSpeed} onChange={set('twcSpeed')} />
              <NumField label="D.2 TWCe (kts)" value={inputs.twcError} onChange={set('twcError')} />
            </div>
          </div>
          <div>
            <div className="mb-1.5 text-[10px] font-bold uppercase tracking-wide text-slate-500">Leeway</div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
              <NumField label="E.1 LW kiri arah (°T)" value={inputs.lwLeftDir} onChange={set('lwLeftDir')} />
              <NumField label="E.1 LW kiri laju (kts)" value={inputs.lwLeftSpeed} onChange={set('lwLeftSpeed')} />
              <NumField label="E.2 LW kanan arah (°T)" value={inputs.lwRightDir} onChange={set('lwRightDir')} />
              <NumField label="E.2 LW kanan laju (kts)" value={inputs.lwRightSpeed} onChange={set('lwRightSpeed')} />
              <NumField label="E.3 LWe (kts)" value={inputs.lwError} onChange={set('lwError')} />
            </div>
          </div>
        </div>
      ),
    },
    {
      id: 'panel-hasil',
      title: 'Hasil antara & koordinat datum (identik form/ekspor/peta)',
      open: true,
      content: (
        <div className="space-y-3">
          <NumRow
            cells={[
              ['X — E-A.6 (NM)', result ? result.xNm.toFixed(2) : '—', 'kotak di form E'],
              ['De — E-B.3 (NM)', result ? result.deNm.toFixed(2) : '—', 'kotak di form E'],
              ['Y — E-C.5 (NM)', result ? result.yNm.toFixed(2) : '—', 'kotak di form E'],
              ['F.4 DVe (kts)', result ? result.dveKts.toFixed(2) : '—', 'K-14'],
              ['G.3 DD (NM)', result ? result.ddNm.toFixed(2) : '—', 'K-14'],
              ['H.2 E (NM)', result ? result.e.E.toFixed(2) : '—', 'K-14 / form E'],
              ['H.3 SR', result?.sr != null ? result.sr.toFixed(2) : '—', 'K-14'],
            ]}
          />
          <div>
            <div className="mb-1.5 text-[10px] font-bold uppercase tracking-wide text-slate-500">Koordinat datum (peta/UPS)</div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <NumRow2 label="G.1 Datum kiri" value={result ? `${formatDm(result.datumLeft.lat, 'lat')} / ${formatDm(result.datumLeft.lng, 'lng')}` : '—'} hint="WGS-84" />
              <NumRow2 label="G.2 Datum kanan" value={result ? `${formatDm(result.datumRight.lat, 'lat')} / ${formatDm(result.datumRight.lng, 'lng')}` : '—'} hint="WGS-84" />
            </div>
          </div>
          <p className="text-[10px] leading-relaxed text-slate-500">
            Nilai identik dengan overlay form dan ekspor PDF — semuanya dari satu
            hasil engine yang sama (tanpa pembulatan rantai; X/De/Y punya kotak
            asli di form E).
          </p>
        </div>
      ),
    },
    {
      id: 'panel-rumus',
      title: 'Rumus & langkah (bagian F–H)',
      content: (
        <div className="space-y-1.5 font-mono text-[11px] text-slate-700">
          <div>F.3 = F.2 × B.2 → {result ? `${result.drift.left.speedKts.toFixed(3)} × ${inputs.intervalHours} = ${result.drift.left.distNm.toFixed(3)} NM (kiri); ${result.drift.right.speedKts.toFixed(3)} × ${inputs.intervalHours} = ${result.drift.right.distNm.toFixed(3)} NM (kanan)` : '—'}</div>
          <div>F.4 = √(C.2² + D.2² + E.3²) → {result ? `${result.dveKts.toFixed(2)} kts` : '—'}</div>
          <div>G.1/G.2 = proyeksi A.3 sepanjang F (Vincenty WGS-84) → lihat koordinat datum di atas</div>
          <div>G.3 = DD(G.1, G.2) → {result ? `${result.ddNm.toFixed(2)} NM` : '—'}</div>
          <div>H.1 = X² + De² + Y² → {result ? `${(result.e.E * result.e.E).toFixed(2)} NM²` : '—'}</div>
          <div>H.2 = E = √H.1 → {result ? `${result.e.E.toFixed(2)} NM` : '—'}</div>
          <div>H.3 = SR = DD/E → {result?.sr != null ? result.sr.toFixed(2) : '—'}</div>
        </div>
      ),
    },
    {
      id: 'panel-peringatan',
      title: 'Peringatan & status',
      open: warnings.length > 0 || invalid || staleness === 'stale',
      badge: warnings.length > 0 ? `${warnings.length} perlu kalibrasi` : undefined,
      content: (
        <div className="space-y-1.5 text-[11px] leading-relaxed">
          {invalid && (
            <div className="rounded-lg border border-red-300 bg-red-50 px-2.5 py-2 text-red-700">
              Ada input yang tidak valid — perbaiki nilai pada form/panel input
              (koordinat/angka). Hasil engine tidak dapat dihitung sehingga kotak
              F–H kosong.
            </div>
          )}
          {staleness === 'stale' && (
            <div className="rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-2 text-amber-800">
              Input berubah setelah snapshot disahkan — sahkan ulang setelah
              verifikasi (badge SNAPSHOT → STALE).
            </div>
          )}
          {warnings.length === 0 && !invalid && staleness !== 'stale' && (
            <div className="text-slate-500">Tidak ada peringatan — semua isian muat pada kotaknya.</div>
          )}
          {warnings.map((w) => (
            <div key={w.fieldId} className="rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-2 text-amber-800">
              <b>{w.fieldId}</b> — {w.message}
            </div>
          ))}
        </div>
      ),
    },
    {
      id: 'panel-provenance',
      title: 'Provenance & snapshot',
      content: (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <ProvenanceBadge status="VERIFIED" source="engine 6C (golden App. Q)" />
            <ProvenanceBadge status="APPROX" source="Figure N-2/N-3" />
            <StaleBadge state={staleness} />
          </div>
          <IamsarEditionLine source="Vol II 2022 · App. K (hlm 355–356 · 361 · 364 · 370 · 373–374)" />
          <div className="text-[10px] leading-relaxed text-slate-500">
            {snapshot
              ? `Snapshot disahkan pada ${new Date(snapshot.at).toLocaleString('id-ID')} — hash input ${snapshot.inputsKey.slice(0, 12)}…; hasil berubah otomatis bila input berubah (badge STALE).`
              : 'Belum ada snapshot — badge tanpa status (fresh). Sahkan setelah verifikasi manual hasil.'}
          </div>
        </div>
      ),
    },
    {
      id: 'panel-sumber',
      title: 'Sumber tabel/figure & ekspor paket',
      content: (
        <div className="space-y-2">
          <div className="text-[11px] leading-relaxed text-slate-600">
            Sumber angka: engine datum App. K (uji golden App. Q); fix error &
            DR rate mengikuti tabel N-1/N-2/N-3 (diisi pengguna dari worksheet
            E); koordinat datum WGS-84 Vincenty. Halaman asli: K-13/K-14 (PDF
            355–356), worksheet E K-31/K-32 (373–374).
          </div>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setManualOpen(true)}
              className="flex items-center gap-1 text-[11px] font-bold text-slate-700 border border-slate-300 bg-white hover:bg-slate-50 px-2.5 py-1 rounded-md"
            >
              <BookOpen className="h-3.5 w-3.5" /> Lihat sumber (manual)
            </button>
            <button
              type="button"
              disabled={!result || !docUrl}
              onClick={() => runExport('chain')}
              className="flex items-center gap-1 text-[11px] font-bold bg-slate-700 hover:bg-slate-600 disabled:opacity-40 text-white px-2.5 py-1 rounded-md"
            >
              <Layers className="h-3.5 w-3.5" /> Ekspor paket rantai datum (5 form)
            </button>
          </div>
          <p className="text-[10px] leading-relaxed text-slate-500">
            Ekspor menyalin halaman ASLI sebagai vektor lalu menimpa isian pada
            koordinat pt yang sama dengan layar (Helvetica-Bold rata tengah +
            lingkaran belahan). Dokumen diunduh runtime — tidak tersimpan di
            aplikasi. {exportStatus}
          </p>
        </div>
      ),
    },
    {
      id: 'panel-persetujuan',
      title: 'Catatan persetujuan (bukan pekerjaan tampilan)',
      content: (
        <div className="text-[10px] leading-relaxed text-slate-600">
          <b>Identitas kasus</b> (Case title/number, planner, Datum number, Search
          plan A/B/C, Search object, A.1 type of position, A.2, B.1, C.1) sudah
          TERKALIBRASI — termasuk target lingkaran LKP/EIP/PD &amp; Search plan —
          tetapi sengaja kosong: ikatan menunggu store v2 disetujui (tanpa teks
          palsu, tanpa input hantu). Engine worksheet ASW/TWC/WC/LW juga menunggu
          persetujuan (catatan 6C) — nilai C.1/D/E saat ini diisi pengguna.
        </div>
      ),
    },
  ];

  return (
    <>
      <IamsarWorksheetLayout
        statusBar={statusBar}
        pageLabels={pageLabels}
        jumpLinks={[
          { id: 'panel-hulu', label: 'Nilai hulu' },
          { id: 'panel-input', label: 'Input' },
          { id: 'panel-hasil', label: 'Hasil antara' },
          { id: 'panel-rumus', label: 'Rumus' },
          { id: 'panel-peringatan', label: 'Peringatan' },
          { id: 'panel-sumber', label: 'Sumber' },
        ]}
        renderWorksheet={({ zoom, onScaleChange }) => (
          <IamsarOriginalFormSheet
            title={form.title}
            docUrl={docUrl}
            form={form}
            items={items}
            zoom={zoom}
            onScaleChange={onScaleChange}
            onFieldInput={(fieldId, value) => {
              const field = form.fields.find((f) => f.id === fieldId);
              if (field?.storeKey) set(field.storeKey)(value);
            }}
            getEditText={getEditText}
          />
        )}
        sections={sections}
      />
      <IamsarManualDialog open={manualOpen} onOpenChange={setManualOpen} />
    </>
  );
}
