'use client';

/**
 * PANEL PETA AREA (Batch 3) — mode "area" berlabel Application rule.
 *
 * Merender scene geometri terhitung (datum + area disesuaikan L-8 + corner
 * points) via IamsarSceneSvg. Sumber nilai: hasil engine EA (panjang/lebar —
 * rumus tercetak), koordinat worksheet store, dan orientasi = KEPUTUSAN
 * OPERATOR (kunci `ea.orientation`) — tanpa keputusan, panel menampilkan
 * penolakan jujur (tanpa default diam-diam). Atribusi media wajib tampil
 * (plotMediaDomain — keputusan tercatat 'vector-computed').
 */

import { useMemo } from 'react';
import { buildIamsarAreaScene, AREA_APPLICATION_RULE_LABEL } from '@/methods/iamsar/areaSceneL';
import { plotMediaAttribution } from '@/methods/iamsar/plotMediaDomain';
import { parseDegText } from '@/lib/sar/iamsarWs1State';
import type { IamsarFormStore } from '@/lib/sar/iamsarFormState';
import type { IamsarEngineResults } from '@/methods/iamsar/forms/types';
import IamsarSceneSvg from '../IamsarSceneSvg';

export interface IamsarAreaMapPanelProps {
  store: IamsarFormStore;
  results: IamsarEngineResults;
  setStore: (s: IamsarFormStore) => void;
  /** Kunci koordinat datum: 'ea' (ea.left/rightLat/Lng) | 'eg' (eg.lat/lng). */
  datumSource: 'ea' | 'eg';
  /** Kunci keputusan orientasi (default 'ea.orientation'). */
  orientationKey?: string;
  /** true = tampilkan input keputusan orientasi (area mode). */
  allowOrientationInput?: boolean;
  /** true = render area dari hasil engine; false = datum points saja. */
  withArea?: boolean;
}

export default function IamsarAreaMapPanel({
  store,
  results,
  setStore,
  datumSource,
  orientationKey = 'ea.orientation',
  allowOrientationInput = true,
  withArea = true,
}: IamsarAreaMapPanelProps) {
  const media = plotMediaAttribution();
  const orientationRaw = store.values[orientationKey] ?? '';
  const orientation = parseFloat(orientationRaw);

  const scene = useMemo(() => {
    const v = store.values;
    try {
      const leftLat = parseDegText(v[`${datumSource}.leftLat`] ?? '');
      const leftLng = parseDegText(v[`${datumSource}.leftLng`] ?? '');
      const rightLat = parseDegText(v[`${datumSource}.rightLat`] ?? '');
      const rightLng = parseDegText(v[`${datumSource}.rightLng`] ?? '');
      const egLat = parseDegText(v['eg.lat'] ?? '');
      const egLng = parseDegText(v['eg.lng'] ?? '');
      let datumLeft = null as null | { lat: number; lng: number };
      let datumRight = null as null | { lat: number; lng: number };
      if (datumSource === 'ea') {
        datumLeft = leftLat !== null && leftLng !== null ? { lat: leftLat, lng: leftLng } : null;
        datumRight = rightLat !== null && rightLng !== null ? { lat: rightLat, lng: rightLng } : null;
        if (!datumLeft && !datumRight) return { error: 'Isi koordinat datum pada worksheet (tanpa koordinat rekaan).' };
      } else {
        datumLeft = egLat !== null && egLng !== null ? { lat: egLat, lng: egLng } : null;
        if (!datumLeft) return { error: 'Isi koordinat datum pada worksheet L-18 (tanpa koordinat rekaan).' };
      }
      const area = withArea
        ? {
            lengthNm: results.ea?.lengthNm ?? 0,
            widthNm: results.ea?.widthNm ?? 0,
            orientationDegT: orientation,
          }
        : null;
      return {
        scene: buildIamsarAreaScene({
          datumLeft,
          datumRight,
          area: area && area.lengthNm > 0 && area.widthNm > 0 ? area : null,
        }),
        error: null as string | null,
      };
    } catch (e) {
      return { scene: null, error: e instanceof Error ? e.message : 'Scene gagal dibangun.' };
    }
  }, [store, results, datumSource, orientation, withArea]);

  return (
    <div className="space-y-2">
      {allowOrientationInput && (
        <label className="flex flex-wrap items-center gap-2 text-[11px] font-semibold text-slate-600">
          Orientasi area (°T — keputusan operator; arah legs/creep):
          <input
            type="text"
            value={orientationRaw}
            onChange={(e) =>
              setStore({ ...store, values: { ...store.values, [orientationKey]: e.target.value } })
            }
            className="w-16 rounded border border-slate-300 px-1.5 py-1 font-mono text-xs font-bold text-slate-800 focus:border-emerald-500 focus:outline-none"
          />
          <span className="text-[9px] font-normal text-slate-400">
            tidak ada di form asli — wajib diisi untuk mode area (tanpa default)
          </span>
        </label>
      )}
      {scene.error ? (
        <div className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-[11px] font-semibold text-amber-900">
          {scene.error}
        </div>
      ) : scene.scene ? (
        <div className="rounded-lg border border-slate-200 bg-white p-2">
          <IamsarSceneSvg scene={scene.scene} />
        </div>
      ) : null}
      <div className="space-y-0.5 text-[10px] leading-relaxed text-slate-500">
        <div>
          Layer area: <b>{AREA_APPLICATION_RULE_LABEL}</b> (panjang/lebar dari engine L-8; sudut
          CP-1…CP-4 geometri WGS-84 engine corner-point).
        </div>
        <div className="italic">{media.label}</div>
      </div>
    </div>
  );
}
