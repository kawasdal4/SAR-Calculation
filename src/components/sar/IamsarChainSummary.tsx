'use client';

/**
 * W5 — PANEL RINGKASAN RANTAI IAMSAR (tab `all-worksheets`): gate
 * applicability per-kasus (6J) + status integrasi lintas-panel hulu→hilir
 * WS 1 → WS 2 → Pola, dibaca READ-ONLY dari snapshot masing-masing panel.
 */

import { useMemo, useState } from 'react';
import { RefreshCw, ShieldCheck, ShieldX, Link2, CircleDashed } from 'lucide-react';
import {
  checkChainConsistency,
  evaluateChainGate,
  extractPatternValues,
  extractWs1Values,
  extractWs2Values,
  summarizePanel,
  type EnvScenario,
  type MovementPhase,
  type Platform,
  type SensorType,
  type TargetEnvironment,
} from '@/lib/sar/iamsarChainState';
import { IamsarEditionLine, ProvenanceBadge } from './ProvenanceBadges';
import { cn } from '@/lib/utils';

const WS1_KEY = 'sar.iamsar.ws1.v1';
const WS2_KEY = 'sar.iamsar.ws2.v1';
const PATTERN_KEY = 'sar.iamsar.pattern.v1';

const ENV_LABELS: Record<TargetEnvironment, string> = {
  sea: 'Laut',
  land: 'Darat',
  airborne: 'Udara',
};
const PLATFORM_LABELS: Record<Platform, string> = {
  'fixed-wing': 'Pesawat sayap tetap',
  'helicopter': 'Helikopter',
  'vessel': 'Kapal',
  'none': 'Tidak ditentukan',
};
const SENSOR_LABELS: Record<SensorType, string> = {
  visual: 'Visual',
  radar: 'Radar',
  ir: 'IR/Elektro-optik',
};
const PHASE_LABELS: Record<MovementPhase, string> = {
  drifting: 'Hanyut (drifting)',
  underway: 'Bergerak (underway)',
  'parachute-descent': 'Turun parasut',
  'stationary-on-land': 'Diam di darat',
  'in-flight': 'Terbang',
};

const VERDICT_STYLE: Record<string, string> = {
  yes: 'bg-emerald-600',
  conditional: 'bg-amber-500',
  no: 'bg-red-600',
};

function selectCls() {
  return 'w-full rounded-md border border-slate-300 bg-white px-2 py-1 text-xs focus:border-emerald-500 focus:outline-none';
}

export default function IamsarChainSummary() {
  const [scenario, setScenario] = useState<EnvScenario>({
    id: 'ui-case',
    targetEnvironment: 'sea',
    platform: 'vessel',
    sensor: 'visual',
    movementPhase: 'drifting',
  });
  const [refresh, setRefresh] = useState(0);

  const gate = useMemo(() => evaluateChainGate(scenario), [scenario]);
  const chain = useMemo(
    () => {
      // Guard SSR: localStorage hanya ada di klien (pola loadPersisted W1–W4).
      const storage: Pick<Storage, 'getItem'> | null =
        typeof window === 'undefined' ? null : window.localStorage;
      const absent = { state: 'none' as const, at: null, values: null };
      return {
        nodes: {
          ws1: storage
            ? summarizePanel(storage, WS1_KEY, (r) => {
                const v = extractWs1Values(r);
                return v ? `E ${v.eNm.toFixed(2)} NM · DD ${v.ddNm.toFixed(2)} NM` : null;
              })
            : absent,
          ws2: storage
            ? summarizePanel(storage, WS2_KEY, (r) => {
                const v = extractWs2Values(r);
                return v
                  ? `W ${v.wNm.toFixed(2)} NM${v.soOptimalNm ? ` · So ${v.soOptimalNm.toFixed(2)} NM` : ''}`
                  : null;
              })
            : absent,
          pattern: storage
            ? summarizePanel(storage, PATTERN_KEY, (r) => {
                const v = extractPatternValues(r);
                return v ? `${v.code} · jalur ${v.totalDistanceNm.toFixed(1)} NM` : null;
              })
            : absent,
        },
        consistency: storage
          ? checkChainConsistency(storage)
          : { ws2CarriesWs1: null, patternMatchesSo: null },
      };
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps -- refresh dipicu tombol
    [refresh],
  );

  const set = (patch: Partial<EnvScenario>) => setScenario((prev) => ({ ...prev, ...patch }));

  const nodeRow = (title: string, node: { state: string; at: number | null; values: string | null }) => (
    <div className="flex items-start gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2">
      {node.state === 'snapshot' ? (
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
      ) : (
        <CircleDashed className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
      )}
      <div className="min-w-0">
        <div className="text-[11px] font-bold text-slate-800">{title}</div>
        {node.state === 'snapshot' ? (
          <>
            <div className="font-mono text-[11px] text-slate-700">{node.values ?? '—'}</div>
            <div className="text-[10px] text-emerald-700">
              disahkan {node.at !== null ? new Date(node.at).toLocaleString() : ''}
            </div>
          </>
        ) : (
          <div className="text-[10px] text-slate-500">
            belum ada snapshot — sahkan di panelnya terlebih dahulu.
          </div>
        )}
      </div>
    </div>
  );

  const consistencyBadge = (ok: boolean | null, labelYes: string, labelNo: string) => (
    <span
      className={cn(
        'rounded px-1.5 py-0.5 text-[10px] font-bold',
        ok === null ? 'bg-slate-200 text-slate-600' : ok ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-700',
      )}
    >
      {ok === null ? '—' : ok ? labelYes : labelNo}
    </span>
  );

  return (
    <div className="rounded-xl border border-slate-300 bg-white shadow-sm overflow-hidden" key="iamsar-chain">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-3">
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-2.5 py-1 text-xs font-bold text-white">
            IAMSAR · RANTAI
          </span>
          <span className="text-xs font-bold text-slate-800">
            Gate Applicability per-Kasus + Integrasi Lintas-Panel (angin → datum → upaya → pola)
          </span>
        </div>
        <IamsarEditionLine source="Vol II App. K/N + App. L, §5.5/§5.6" />
      </div>

      <div className="grid gap-3 p-4 lg:grid-cols-2">
        {/* GATE PER-KASUS */}
        <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50/60 px-3 py-2.5">
          <div className="flex items-center gap-1.5">
            <h3 className="text-[11px] font-extrabold uppercase tracking-wide text-slate-700">
              Gate applicability kasus
            </h3>
            <ProvenanceBadge status="VERIFIED" source="matriks 6J" />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <label className="block">
              <span className="text-[10px] font-semibold text-slate-500">Lingkungan target</span>
              <select
                value={scenario.targetEnvironment}
                onChange={(e) => set({ targetEnvironment: e.target.value as TargetEnvironment })}
                className={selectCls()}
              >
                {(Object.keys(ENV_LABELS) as TargetEnvironment[]).map((k) => (
                  <option key={k} value={k}>
                    {ENV_LABELS[k]}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="text-[10px] font-semibold text-slate-500">Platform fasilitas</span>
              <select
                value={scenario.platform}
                onChange={(e) => set({ platform: e.target.value as Platform })}
                className={selectCls()}
              >
                {(Object.keys(PLATFORM_LABELS) as Platform[]).map((k) => (
                  <option key={k} value={k}>
                    {PLATFORM_LABELS[k]}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="text-[10px] font-semibold text-slate-500">Sensor</span>
              <select
                value={scenario.sensor}
                onChange={(e) => set({ sensor: e.target.value as SensorType })}
                className={selectCls()}
              >
                {(Object.keys(SENSOR_LABELS) as SensorType[]).map((k) => (
                  <option key={k} value={k}>
                    {SENSOR_LABELS[k]}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="text-[10px] font-semibold text-slate-500">Fase gerak target</span>
              <select
                value={scenario.movementPhase}
                onChange={(e) => set({ movementPhase: e.target.value as MovementPhase })}
                className={selectCls()}
              >
                {(Object.keys(PHASE_LABELS) as MovementPhase[]).map((k) => (
                  <option key={k} value={k}>
                    {PHASE_LABELS[k]}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="space-y-1.5 pt-1">
            {(
              [
                ['marineDatumWorksheet', 'Worksheet datum marine (App. K-13)'],
                ['visualSweepWidthTables', 'Sweep width visual (N-4/N-5/N-6)'],
                ['podGraphN10', 'Graf POD Figure N-10'],
              ] as Array<[keyof typeof gate.verdict, string]>
            ).map(([key, label]) => {
              const v = gate.verdict[key];
              if (typeof v !== 'string') return null;
              return (
                <div key={key} className="flex items-center gap-1.5">
                  <span className={cn('rounded px-1.5 py-0.5 text-[10px] font-bold text-white', VERDICT_STYLE[v])}>
                    {v.toUpperCase()}
                  </span>
                  <span className="text-[11px] text-slate-700">{label}</span>
                </div>
              );
            })}
          </div>
          <ul className="mt-1 space-y-0.5">
            {gate.verdict.reasons.map((r) => (
              <li key={r} className="text-[10px] text-slate-600">
                • {r}
              </li>
            ))}
          </ul>
          <div
            className={cn(
              'flex items-center gap-1.5 rounded-md px-2 py-1.5 text-[11px] font-bold',
              gate.allowed ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-800',
            )}
          >
            {gate.allowed ? <ShieldCheck className="h-3.5 w-3.5" /> : <ShieldX className="h-3.5 w-3.5" />}
            {gate.allowed
              ? 'Rantai marine worksheet boleh dilanjutkan untuk kasus ini.'
              : `Rantai marine ditolak: ${gate.error ?? ''}`}
          </div>
        </div>

        {/* INTEGRASI LINTAS-PANEL */}
        <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50/60 px-3 py-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <h3 className="text-[11px] font-extrabold uppercase tracking-wide text-slate-700">
                Rantai panel hulu → hilir
              </h3>
              <ProvenanceBadge status="DERIVED" source="snapshot" />
            </div>
            <button
              type="button"
              onClick={() => setRefresh((r) => r + 1)}
              className="flex items-center gap-1 text-[10px] font-bold bg-slate-600 hover:bg-slate-500 text-white px-2 py-1 rounded transition-colors"
            >
              <RefreshCw className="h-3 w-3" /> Segarkan
            </button>
          </div>
          <div className="space-y-1.5">
            {nodeRow('WS 1 — Datum marine (App. K-13)', chain.nodes.ws1)}
            <div className="flex items-center gap-1 pl-3 text-slate-400">
              <Link2 className="h-3 w-3" />
              <span className="text-[10px]">E &amp; DD dibawa ke WS 2</span>
            </div>
            {nodeRow('WS 2 — Sweep width & upaya (App. L)', chain.nodes.ws2)}
            <div className="flex items-center gap-1 pl-3 text-slate-400">
              <Link2 className="h-3 w-3" />
              <span className="text-[10px]">S/So dipakai pola</span>
            </div>
            {nodeRow('Pola & Plotting (§5.5/§5.6)', chain.nodes.pattern)}
          </div>
          <div className="flex flex-wrap items-center gap-1.5 pt-1">
            <span className="text-[10px] font-semibold text-slate-600">Konsistensi:</span>
            {consistencyBadge(chain.consistency.ws2CarriesWs1, 'WS 2 membawa E WS 1', 'WS 2 ≠ E WS 1')}
            {consistencyBadge(chain.consistency.patternMatchesSo, 'S pola = So WS 2', 'S pola ≠ So WS 2')}
          </div>
          <div className="rounded-lg border border-sky-200 bg-sky-50/70 px-3 py-2 text-[10px] leading-relaxed text-slate-600">
            Panel ini <b>read-only</b>: membaca snapshot panel lain tanpa menulisnya
            (pemisahan §5b). Sahkan snapshot di setiap panel untuk memutakhirkan rantai.
          </div>
        </div>
      </div>
    </div>
  );
}
