'use client';

/**
 * TAB "Search Action Plan (L-23/L-24)" — Batch 2.
 *
 * Form asli (hlm 409/410) adalah TEMPLATE PESAN tanpa kotak isian (0 segmen
 * garis — terverifikasi kalibrasi) → halaman asli ditampilkan utuh tanpa
 * overlay nilai; pesan + tabel AREA/CORNER POINTS DISUSUN di panel bawah
 * dari worksheet hulu (engine sapL23: geometri sudut WGS-84) — format
 * sudut persis contoh tercetak L-24 (mis. 38-52.0N 077-14.0W). Orientasi &
 * pusat area = keputusan operator; ekspor = halaman asli apa adanya.
 */

import { useMemo, useState } from 'react';
import { BookOpen, Copy, Download, FileText, Wand2 } from 'lucide-react';
import type { LatLng } from '@/lib/sar/geo';
import { parseDegText } from '@/lib/sar/iamsarWs1State';
import { computeIamsarSapCorners, formatSapCorner } from '@/methods/iamsar/engine/sapL23';
import { buildIamsarSapMessage } from '@/methods/iamsar/engine/sapMessage';
import { buildIamsarAreaScene } from '@/methods/iamsar/areaSceneL';
import IamsarSceneSvg from '../IamsarSceneSvg';
import { IAMSAR_L23_FORM } from '@/methods/iamsar/forms/l23';
import { IAMSAR_WS_SOURCE_FILE, iamsarWorksheetDocUrl } from '@/methods/iamsar/reference';
import IamsarOriginalFormSheet from './IamsarOriginalFormSheet';
import IamsarWorksheetLayout, { type AccordionSection } from './IamsarWorksheetLayout';
import IamsarManualDialog from '../IamsarManualDialog';
import IamsarTabLink from '../iamsar/IamsarTabLink';
import { useIamsarFormStoreLive } from '@/lib/sar/useIamsarFormStoreLive';
import { buildIamsarMapOverlay } from '@/lib/sar/iamsarMapOverlay';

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
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="mt-0.5 w-full rounded border border-slate-300 px-1.5 py-1 text-xs font-bold text-slate-800 focus:border-emerald-500 focus:outline-none"
      />
      {hint && <span className="mt-0.5 block text-[9px] text-slate-400">{hint}</span>}
    </label>
  );
}

export default function IamsarSapTab() {
  // Kondisi bersih (permintaan operator): designation '-' bukan contoh 'A-1'.
  const [designation, setDesignation] = useState('-');
  const [centerLat, setCenterLat] = useState('');
  const [centerLng, setCenterLng] = useState('');
  const [lengthNm, setLengthNm] = useState('');
  const [widthNm, setWidthNm] = useState('');
  const [orientation, setOrientation] = useState('');
  const [manualOpen, setManualOpen] = useState(false);

  // HASIL HULU (permintaan operator: hasil penghitungan harus tergambar —
  // sudut SAP berasal dari engine, bukan ketikan ulang): pusat dari search
  // area/datum overlay, panjang & lebar dari EA (L-8 baris 14), orientasi
  // dari keputusan operator di EA. Tombol "Ambil dari EA & peta" mengisi
  // komposer dari sumber yang sama (tanpa nilai rekaan).
  const { store, results } = useIamsarFormStoreLive();
  const overlay = useMemo(() => buildIamsarMapOverlay(store, results), [store, results]);
  const eaLength = results.ea?.lengthNm ?? null;
  const eaWidth = results.ea?.widthNm ?? null;
  const eaOrientation = parseFloat(store.values['ea.orientation'] ?? '');
  const eaCenter = overlay.searchArea?.center ?? overlay.datumLeft ?? overlay.datumRight ?? null;
  const sapWarnings = useMemo(() => {
    const list: Array<{ text: string; tab: string; label: string; formId?: string; panel?: string }> = [];
    if (eaLength === null || eaWidth === null) {
      list.push({
        text: 'Dimensi area (L-8 baris 14 length/width) belum ada — sudut SAP tidak dapat dihitung dari engine.',
        tab: 'ea',
        label: 'Hitung dimensi pada Effort Allocation (baris 14)',
        formId: 'iamsar-ea',
        panel: 'panel-calc',
      });
    }
    if (!Number.isFinite(eaOrientation)) {
      list.push({
        text: 'Orientasi legs (°T) belum ditetapkan — keputusan operator pada worksheet EA.',
        tab: 'ea',
        label: 'Tetapkan orientasi pada Keputusan rantai EA',
        formId: 'iamsar-ea',
        panel: 'panel-decisions',
      });
    }
    if (!eaCenter) {
      list.push({
        text: 'Pusat area belum tersedia — butuh search area (EA) atau datum/LKP dari worksheet Datum.',
        tab: 'ws1',
        label: 'Hitung Datum / isi LKP pada Worksheet Datum WS 1',
        formId: 'iamsar-k13-datum',
        panel: 'panel-calc',
      });
    }
    return list;
  }, [eaLength, eaWidth, eaOrientation, eaCenter]);

  const fillFromEa = () => {
    if (eaCenter) {
      setCenterLat(eaCenter.lat.toFixed(4));
      setCenterLng(eaCenter.lng.toFixed(4));
    }
    if (eaLength !== null) setLengthNm(String(Number(eaLength.toFixed(2))));
    if (eaWidth !== null) setWidthNm(String(Number(eaWidth.toFixed(2))));
    if (Number.isFinite(eaOrientation)) setOrientation(String(Math.round(eaOrientation * 10) / 10));
  };

  // PESAN SAP OTOMATIS (permintaan operator: isi action plan digenerate dari
  // data yang ada — struktur bagian 1-7 tetap sesuai template IAMSAR L-23).
  // Field yang memang keputusan operator (frekuensi khusus, OSC/ACO, POB)
  // ditandai "— (isi manual)" dan direkap di manualGaps — tanpa nilai rekaan.
  const sapMessage = useMemo(
    () => buildIamsarSapMessage({ values: store.values, results, overlay }),
    [store.values, results, overlay],
  );
  const [copied, setCopied] = useState(false);
  const copySapMessage = async () => {
    try {
      await navigator.clipboard.writeText(sapMessage.text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch { /* clipboard tidak tersedia — pakai tombol unduh */ }
  };
  const downloadSapMessage = () => {
    const blob = new Blob([sapMessage.text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `search-action-plan-${(store.values['id.caseNumber'] || '01').replace(/[^\w-]+/g, '_')}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // docUrl SELALU lewat proxy same-origin /api/iamsar-doc — bucket r2.dev
  // tidak mengirim header CORS sehingga fetch bytes pdf.js dari browser
  // langsung ke R2 selalu gagal "Failed to fetch" (panel error di semua
  // worksheet asli). Route meneruskan Range/206 ke upstream.
  const docUrl = useMemo(() => iamsarWorksheetDocUrl(IAMSAR_WS_SOURCE_FILE), []);

  const corners = useMemo(() => {    const lat = parseDegText(centerLat);
    const lng = parseDegText(centerLng);
    const len = parseFloat(lengthNm);
    const wid = parseFloat(widthNm);
    const ori = parseFloat(orientation);
    if (lat === null || lng === null || !Number.isFinite(len) || !Number.isFinite(wid) || !Number.isFinite(ori)) {
      return null;
    }
    const center: LatLng = { lat, lng };
    return computeIamsarSapCorners({ designation, center, lengthNm: len, widthNm: wid, orientationDegT: ori });
  }, [designation, centerLat, centerLng, lengthNm, widthNm, orientation]);

  // Scene mode area (Batch 3) — geometri yang sama dengan tabel di atas
  const scene = useMemo(() => {
    if (!corners) return null;
    const lat = parseDegText(centerLat);
    const lng = parseDegText(centerLng);
    const len = parseFloat(lengthNm);
    const wid = parseFloat(widthNm);
    const ori = parseFloat(orientation);
    if (lat === null || lng === null || !Number.isFinite(len) || !Number.isFinite(wid) || !Number.isFinite(ori)) {
      return null;
    }
    try {
      return buildIamsarAreaScene({
        area: { lengthNm: len, widthNm: wid, orientationDegT: ori, center: { lat, lng } },
        designation,
      });
    } catch {
      return null;
    }
  }, [corners, centerLat, centerLng, lengthNm, widthNm, orientation, designation]);

  const statusBar = (
    <>
      <span className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-2.5 py-1 text-xs font-bold text-white">
        IAMSAR · SAP
      </span>
      <span className="rounded-md bg-slate-100 px-2 py-1 text-[11px] font-bold text-slate-700">
        L-23/L-24 · template pesan (tanpa kotak isian — kalibrasi 0 segmen)
      </span>
      <button
        type="button"
        onClick={() => setManualOpen(true)}
        className="flex items-center gap-1 text-[11px] font-bold text-slate-700 border border-slate-300 bg-white hover:bg-slate-50 px-2.5 py-1 rounded-md"
      >
        <BookOpen className="h-3.5 w-3.5" /> Lihat sumber
      </button>
    </>
  );

  const sections: AccordionSection[] = [
    {
      id: 'panel-composer',
      title: 'Corner-point method — susun area (geometri WGS-84, format sudut contoh L-24)',
      open: true,
      content: (
        <div className="space-y-3">
          {sapWarnings.length > 0 && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs text-amber-900">
              <p className="font-bold">SAP menunggu worksheet hulu:</p>
              <div className="mt-1 space-y-1">
                {sapWarnings.map((w, i) => (
                  <div key={i}>
                    {w.text}{' '}
                    <IamsarTabLink tab={w.tab} label={w.label} formId={w.formId} panel={w.panel} />
                  </div>
                ))}
              </div>
            </div>
          )}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={fillFromEa}
              disabled={!eaCenter && eaLength === null && eaWidth === null && !Number.isFinite(eaOrientation)}
              className="flex items-center gap-1.5 rounded-md bg-slate-800 px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-slate-700 disabled:opacity-40"
              title="Isi pusat/panjang/lebar/orientasi dari hasil EA & peta (store yang sama)"
            >
              <Wand2 className="h-3.5 w-3.5" /> Ambil dari EA &amp; peta
            </button>
            <span className="text-[10px] text-slate-500">
              Pusat: {eaCenter ? 'tersedia dari kasus' : 'belum ada'} · Dimensi EA:{' '}
              {eaLength !== null && eaWidth !== null ? `${eaLength.toFixed(1)} × ${eaWidth.toFixed(1)} NM` : 'belum ada'} · Orientasi:{' '}
              {Number.isFinite(eaOrientation) ? `${eaOrientation}°T` : 'belum ditetapkan'}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
            <NumField label="Area designation" value={designation} onChange={setDesignation} hint="mis. A-1" />
            <NumField label="Pusat — Latitude" value={centerLat} onChange={setCenterLat} hint="mis. 37-10 atau 37.1667" />
            <NumField label="Pusat — Longitude" value={centerLng} onChange={setCenterLng} hint="mis. 065-45W" />
            <NumField label="Panjang (NM)" value={lengthNm} onChange={setLengthNm} hint="L-8 baris 14.a" />
            <NumField label="Lebar (NM)" value={widthNm} onChange={setWidthNm} hint="L-8 baris 14.b = 2R" />
            <NumField label="Orientasi (°T)" value={orientation} onChange={setOrientation} hint="arah legs/creep — keputusan operator" />
          </div>
          {corners ? (
            <div className="overflow-x-auto rounded-lg border border-slate-200">
              <table className="min-w-full text-left text-[11px]">
                <thead className="bg-slate-50 text-slate-500">
                  <tr>
                    <th className="px-3 py-1.5 font-semibold">AREA</th>
                    <th className="px-3 py-1.5 font-semibold">CORNER POINTS (1 → 4, ° derajat-menit)</th>
                  </tr>
                </thead>
                <tbody className="font-mono font-bold text-slate-800">
                  <tr className="border-t border-slate-100">
                    <td className="px-3 py-1.5">{corners.designation}</td>
                    <td className="px-3 py-1.5">
                      {corners.corners.map((c) => formatSapCorner(c.pos)).join('  ·  ')}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          ) : (
            <div className="text-[11px] text-slate-500">
              Isi pusat/panjang/lebar/orientasi — sudut dihitung dari worksheet hulu (L-8 baris 14).
            </div>
          )}
          {scene && (
            <div className="rounded-lg border border-slate-200 bg-white p-2">
              <IamsarSceneSvg scene={scene} />
            </div>
          )}
        </div>
      ),
    },
    {
      id: 'panel-auto',
      title: 'Pesan SAP — generate otomatis dari data worksheet (bagian 1–7 sesuai IAMSAR L-23)',
      open: true,
      content: (
        <div className="space-y-2">
          <p className="text-[11px] leading-relaxed text-slate-600">
            Pesan lengkap disusun otomatis: 1 SITUATION (A–E) dari kasus/datum/cuaca, 2 ACTION, 3 SEARCH
            AREAS dari corner points engine, 4 EXECUTION per SRU (facility, sub-area, pattern, creep, CSP,
            Exit, altitude/speed), 5 COORDINATION, 6 COMMUNICATIONS, 7 REPORTS — mengikuti urutan template
            IAMSAR Manual Vol II App. L-23. Nilai yang memang keputusan operator ditandai “— (isi manual)”.
          </p>
          {sapMessage.manualGaps.length > 0 && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-900">
              <p className="font-bold">Perlu dilengkapi planner ({sapMessage.manualGaps.length}):</p>
              <ul className="mt-1 list-disc pl-4">
                {sapMessage.manualGaps.map((gap, i) => <li key={i}>{gap}</li>)}
              </ul>
            </div>
          )}
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={copySapMessage}
              className="flex items-center gap-1.5 rounded-md bg-slate-800 px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-slate-700">
              <Copy className="h-3.5 w-3.5" /> {copied ? 'Tersalin' : 'Salin pesan'}
            </button>
            <button type="button" onClick={downloadSapMessage}
              className="flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-bold text-slate-700 hover:bg-slate-50">
              <FileText className="h-3.5 w-3.5" /> Unduh .txt
            </button>
          </div>
          <pre className="max-h-96 overflow-auto rounded-lg border border-slate-200 bg-slate-50 p-3 font-mono text-[10px] leading-relaxed text-slate-800 whitespace-pre-wrap">
            {sapMessage.text}
          </pre>
        </div>
      ),
    },
    {
      id: 'panel-message',
      title: 'Kerangka pesan SAP (aturan L-23/L-24 — teks mengikuti template asli)',
      content: (
        <div className="space-y-1.5 text-[11px] leading-relaxed text-slate-600">
          <p>
            Susunan pesan mengikuti template halaman asli: (precedence &amp; DTG) FROM/TO/INFO, BT,
            baris identifikasi (fase darurat, objek, bendera, sebab SAR, deskripsi lokasi), SEARCH
            ACTION PLAN FOR (tanggal), 1 SITUATION (A summary, B description, C persons on board,
            D search objects, E weather), 2 ACTION, 3 SEARCH AREAS (READ IN FIVE COLUMNS — AREA/
            CORNER POINTS, sudut derajat-menit seperti tabel di atas), 4 EXECUTION (READ IN SEVEN
            COLUMNS — SAR/facility/location/pattern/creep/commence search point/alt), 5
            COORDINATION INSTRUCTIONS, 6 COMMUNICATIONS, 7 REPORTS, BT.
          </p>
          <p className="text-slate-500">
            Nilai sudut &amp; area dihasilkan engine dari worksheet hulu (Zta → EA) — tanpa bearing
            rekaan; orientasi adalah keputusan operator.
          </p>
        </div>
      ),
    },
    {
      id: 'panel-sumber',
      title: 'Sumber & ekspor',
      content: (
        <div className="space-y-2">
          <div className="text-[11px] leading-relaxed text-slate-600">
            Halaman asli: L-23 (PDF 409), L-24 (PDF 410) — diekspor apa adanya (tanpa overlay nilai;
            template pesan tercetak penuh).
          </div>
          <button
            type="button"
            onClick={() => setManualOpen(true)}
            className="flex items-center gap-1 text-[11px] font-bold text-slate-700 border border-slate-300 bg-white hover:bg-slate-50 px-2.5 py-1 rounded-md"
          >
            <Download className="h-3.5 w-3.5" /> Lihat sumber (manual)
          </button>
        </div>
      ),
    },
  ];

  return (
    <>
      <IamsarWorksheetLayout
        statusBar={statusBar}
        pageLabels={['L-23', 'L-24']}
        jumpLinks={[
          { id: 'panel-auto', label: 'Pesan otomatis' },
          { id: 'panel-composer', label: 'Corner points' },
          { id: 'panel-message', label: 'Kerangka pesan' },
          { id: 'panel-sumber', label: 'Sumber' },
        ]}
        renderWorksheet={({ zoom, onScaleChange }) => (
          <IamsarOriginalFormSheet
            title={IAMSAR_L23_FORM.title}
            docUrl={docUrl}
            form={IAMSAR_L23_FORM}
            items={[]}
            zoom={zoom}
            onScaleChange={onScaleChange}
            onFieldInput={() => undefined}
            getEditText={() => ''}
          />
        )}
        sections={sections}
      />
      <IamsarManualDialog open={manualOpen} onOpenChange={setManualOpen} />
    </>
  );
}
