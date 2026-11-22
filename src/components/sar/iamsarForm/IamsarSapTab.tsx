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
import { BookOpen, Download } from 'lucide-react';
import type { LatLng } from '@/lib/sar/geo';
import { parseDegText } from '@/lib/sar/iamsarWs1State';
import { computeIamsarSapCorners, formatSapCorner } from '@/methods/iamsar/engine/sapL23';
import { buildIamsarAreaScene } from '@/methods/iamsar/areaSceneL';
import IamsarSceneSvg from '../IamsarSceneSvg';
import { IAMSAR_L23_FORM } from '@/methods/iamsar/forms/l23';
import { iamsarDocUrl, iamsarReferenceBaseUrl, iamsarReferenceDocs } from '@/methods/iamsar/reference';
import IamsarOriginalFormSheet from './IamsarOriginalFormSheet';
import IamsarWorksheetLayout, { type AccordionSection } from './IamsarWorksheetLayout';
import IamsarManualDialog from '../IamsarManualDialog';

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
  const [designation, setDesignation] = useState('A-1');
  const [centerLat, setCenterLat] = useState('');
  const [centerLng, setCenterLng] = useState('');
  const [lengthNm, setLengthNm] = useState('');
  const [widthNm, setWidthNm] = useState('');
  const [orientation, setOrientation] = useState('');
  const [manualOpen, setManualOpen] = useState(false);

  const docUrl = useMemo(() => {
    const base = iamsarReferenceBaseUrl();
    const file = iamsarReferenceDocs().find((d) => d.id === 'iamsar-vol-ii')?.file;
    return base && file ? iamsarDocUrl(base, file) : null;
  }, []);

  const corners = useMemo(() => {
    const lat = parseDegText(centerLat);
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
