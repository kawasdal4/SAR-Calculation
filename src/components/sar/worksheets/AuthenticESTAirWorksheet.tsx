'use client';

import { type SruAssetInput } from '@/lib/sar/assetAllocation';
import { type LatLng, distanceNm } from '@/lib/sar/sarCalculations';

interface AuthenticESTAirWorksheetProps {
  asset: SruAssetInput;
  csp: LatLng;
  exitPoint: LatLng;
  onUpdateAsset?: <K extends keyof SruAssetInput>(field: K, val: SruAssetInput[K]) => void;
  readOnly?: boolean;
}

export default function AuthenticESTAirWorksheet({
  asset,
  csp,
  exitPoint,
  onUpdateAsset,
  readOnly = false,
}: AuthenticESTAirWorksheetProps) {
  const isHelicopter = asset.type === 'helicopter';
  const engineType = isHelicopter ? 'helicopter' : asset.airEngineType ?? '';
  const tafCondition = asset.tafCondition ?? '';

  // Transit distances
  const sGoNm = distanceNm(asset.homeBasePos, csp);
  const sBackNm = distanceNm(exitPoint, asset.homeBasePos);

  const enduranceMins = asset.enduranceHours * 60;
  const vTas = asset.transitSpeedKts;
  const vSearch = asset.searchSpeedKts;
  const spacingS = asset.sweepWidthNm;

  // Transit calculations
  const trGoMins = vTas > 0 ? (sGoNm / vTas) * 60 : 0;
  const trBackMins = vTas > 0 ? (sBackNm / vTas) * 60 : 0;
  const totalTrMins = trGoMins + trBackMins;

  // Variable Transit: Piston = 15%, Turbine/Helicopter = 10%
  const varRate = engineType === 'piston' ? 0.15 : 0.10;
  const varTransitMins = engineType ? varRate * totalTrMins : null;

  // Reserve: Piston = 45 mins, Turbine = 30 mins, Helicopter = 30 mins
  const reserveMins = engineType === 'piston' ? 45 : engineType ? 30 : null;

  // TAF: Cerah = 0 mins, Inter = 30 mins, Tempo = 60 mins
  const tafMins = tafCondition === 'cerah' ? 0 : tafCondition === 'inter' ? 30 : tafCondition === 'tempo' ? 60 : null;

  // Total Safety Fuel (TSF)
  const tsfMins = varTransitMins !== null && reserveMins !== null && tafMins !== null && vTas > 0
    ? totalTrMins + varTransitMins + reserveMins + tafMins
    : null;

  // On Scene Endurance (OSE)
  const oseMins = tsfMins === null ? null : enduranceMins - tsfMins;
  const oseHrs = oseMins !== null && oseMins > 0 ? oseMins / 60 : null;

  // Effective Search Time (EST) = 0.85 x OSE
  const estHrs = oseHrs !== null ? 0.85 * oseHrs : null;

  // Sweep Width Area (A) = EST x V search x S
  const inputsReady = enduranceMins > 0 && vTas > 0 && vSearch > 0 && spacingS > 0 && tsfMins !== null;
  const validCalculation = inputsReady && estHrs !== null;
  const areaA = validCalculation && estHrs !== null ? estHrs * vSearch * spacingS : null;

  return (
    <div className="border-2 border-slate-800 rounded bg-white shadow-2xs font-sans text-[11px] overflow-x-auto ">
      {/* Header Banner */}
      <div className="bg-[#0f284e] text-white p-3 text-center border-b-2 border-slate-800">
        <div className="text-[11px] font-black tracking-wider uppercase">
          ON SCENE ENDURANCE (OSE) & EFFECTIVE SEARCH TIME (EST)
        </div>
        <div className="text-[11px] font-bold text-sky-300 uppercase mt-0.5">
          WORKSHEET FOR AIR ASSET (FIXED-WING PATROL AIRCRAFT / SAR HELICOPTER)
        </div>
        <div className="text-[11px] text-slate-300 font-mono mt-1">
          Berdasarkan Kurikulum Diklat SAR Spesialis SAR Planning Basarnas (EST Air Asset / EST Formula_s.xlsx)
        </div>
      </div>

      {/* Asset Identification & Aircraft Configuration */}
      <div className="p-3 bg-slate-50 border-b-2 border-slate-700 grid grid-cols-2 md:grid-cols-4 gap-3 text-[11px] font-mono">
        <div>
          <span className="text-slate-600 font-sans font-semibold block">SRU NAME:</span>
          <span className="font-bold text-blue-900 bg-white border border-slate-300 rounded px-2 py-0.5 block mt-0.5">
            {asset.name}
          </span>
        </div>
        <div>
          <span className="text-slate-600 font-sans font-semibold block">CAPTAIN / PIC:</span>
          <span className="font-bold text-blue-900 bg-white border border-slate-300 rounded px-2 py-0.5 block mt-0.5">
            PILOT {asset.name}
          </span>
        </div>
        <div>
          <span className="text-slate-600 font-sans font-semibold block">TIPE MESIN PESAWAT:</span>
          <select
            value={engineType}
            disabled={readOnly || isHelicopter}
            onChange={(e) => onUpdateAsset?.('airEngineType', e.target.value === 'piston' || e.target.value === 'turbine' ? e.target.value : undefined)}
            className="w-full font-bold text-blue-900 bg-white border border-slate-300 rounded px-2 py-0.5 mt-0.5 text-[11px]"
          >
            {!isHelicopter && <option value="">Pilih tipe mesin</option>}
            {!isHelicopter && <option value="piston">Piston (Var 15%, Res 45&apos;)</option>}
            {!isHelicopter && <option value="turbine">Turbin (Var 10%, Res 30&apos;)</option>}
            {isHelicopter && <option value="helicopter">Helikopter (Var 10%, Res 30&apos;)</option>}
          </select>
        </div>
        <div>
          <span className="text-slate-600 font-sans font-semibold block">PRAKIRAAN CUACA (TAF):</span>
          <select
            value={tafCondition}
            disabled={readOnly}
            onChange={(e) => onUpdateAsset?.('tafCondition', e.target.value === 'cerah' || e.target.value === 'inter' || e.target.value === 'tempo' ? e.target.value : undefined)}
            className="w-full font-bold text-blue-900 bg-white border border-slate-300 rounded px-2 py-0.5 mt-0.5 text-[11px]"
          >
            <option value="">Pilih kondisi TAF</option>
            <option value="cerah">Cerah (0&apos;)</option>
            <option value="inter">INTER / Intermittent (30&apos;)</option>
            <option value="tempo">TEMPO / Temporary (60&apos;)</option>
          </select>
        </div>
      </div>
      {!inputsReady && <div className="mx-3 mt-3 rounded border border-amber-300 bg-amber-50 p-2 text-[11px] text-amber-900">Lengkapi Endurance (E), V_TAS, V_search, Spacing (S), dan TAF; Fixed Wing juga memerlukan pilihan tipe mesin. Perhitungan kapasitas belum tersedia hingga data wajib terisi.</div>}
      {inputsReady && oseMins !== null && oseMins <= 0 && <div className="mx-3 mt-3 rounded border border-rose-300 bg-rose-50 p-2 text-[11px] font-semibold text-rose-900">OSE = {oseMins.toFixed(2)} menit. OSE harus positif; Sweep Width Area tidak dihitung.</div>}

      {/* Base Parameters */}
      <table className="w-full border-collapse">
        <tbody>
          <tr className="border-b border-slate-300 bg-white font-mono">
            <td className="py-2 px-3 font-sans font-semibold text-slate-700 w-1/3 border-r border-slate-300">
              ENDURANCE (E)
            </td>
            <td className="py-2 px-3" colSpan={3}>
              <span className="font-bold text-blue-900 bg-blue-50/80 px-2 py-0.5 rounded border border-blue-200">
                {enduranceMins}
              </span>{' '}
              <span className="text-slate-600 font-sans font-medium">Mins</span>{' '}
              <span className="text-slate-400 font-sans text-[11px] ml-2">
                ({asset.enduranceHours} Jam)
              </span>
            </td>
          </tr>
          <tr className="border-b border-slate-300 bg-white font-mono">
            <td className="py-2 px-3 font-sans font-semibold text-slate-700 border-r border-slate-300">
              SPEED (V TAS)
            </td>
            <td className="py-2 px-3" colSpan={3}>
              <span className="font-bold text-blue-900 bg-blue-50/80 px-2 py-0.5 rounded border border-blue-200">
                {vTas}
              </span>{' '}
              <span className="text-slate-600 font-sans font-medium">Kts</span>
            </td>
          </tr>
          <tr className="border-b-2 border-slate-700 bg-white font-mono">
            <td className="py-2 px-3 font-sans font-semibold text-slate-700 border-r border-slate-300">
              SEARCH SPEED (V search) & SPACING (S)
            </td>
            <td className="py-2 px-3" colSpan={3}>
              <span className="text-slate-600 font-sans">V search =</span>{' '}
              <span className="font-bold text-blue-900 bg-blue-50/80 px-2 py-0.5 rounded border border-blue-200 ml-1">
                {vSearch}
              </span>{' '}
              <span className="text-slate-600 font-sans font-medium">Kts |</span>{' '}
              <span className="text-slate-600 font-sans ml-3">SPACING (S) =</span>{' '}
              <span className="font-bold text-blue-900 bg-blue-50/80 px-2 py-0.5 rounded border border-blue-200 ml-1">
                {spacingS}
              </span>{' '}
              <span className="text-slate-600 font-sans font-medium">Nm</span>
            </td>
          </tr>

          {/* SECTION A: TOTAL SAFETY FUEL (TSF) */}
          <tr className="bg-slate-200 border-b-2 border-slate-700">
            <td colSpan={4} className="py-1.5 px-3 font-bold text-slate-900 uppercase">
              A. TOTAL SAFETY FUEL (TSF)
            </td>
          </tr>
          <tr className="border-b border-slate-300 font-mono">
            <td className="py-2 px-3 font-sans font-medium text-slate-700 border-r border-slate-300">
              Transit Go (Tr Go) = S go / V TAS × 60
            </td>
            <td className="py-2 px-3" colSpan={3}>
              <span className="text-slate-600 font-sans">Distance to CSP:</span>{' '}
              <span className="font-bold text-slate-900">{sGoNm} Nm</span>{' '}
              <span className="text-slate-600 font-sans">/ {vTas} kts × 60 =</span>{' '}
              <span className="font-bold text-blue-900 bg-blue-50/80 px-2 py-0.5 rounded border border-blue-200 ml-1">
                {trGoMins.toFixed(2)}
              </span>{' '}
              <span className="text-slate-600 font-sans font-medium">Mins</span>
            </td>
          </tr>
          <tr className="border-b border-slate-300 font-mono">
            <td className="py-2 px-3 font-sans font-medium text-slate-700 border-r border-slate-300">
              Transit Back (Tr Back) = S back / V TAS × 60
            </td>
            <td className="py-2 px-3" colSpan={3}>
              <span className="text-slate-600 font-sans">Exit distance to base:</span>{' '}
              <span className="font-bold text-slate-900">{sBackNm} Nm</span>{' '}
              <span className="text-slate-600 font-sans">/ {vTas} kts × 60 =</span>{' '}
              <span className="font-bold text-blue-900 bg-blue-50/80 px-2 py-0.5 rounded border border-blue-200 ml-1">
                {trBackMins.toFixed(2)}
              </span>{' '}
              <span className="text-slate-600 font-sans font-medium">Mins</span>
            </td>
          </tr>
          <tr className="border-b border-slate-300 font-mono">
            <td className="py-2 px-3 font-sans font-medium text-slate-700 border-r border-slate-300">
              1. Total Transit (Total Tr)
            </td>
            <td className="py-2 px-3" colSpan={3}>
              <span className="text-slate-600 font-sans">Tr Go + Tr Back = {trGoMins.toFixed(2)} + {trBackMins.toFixed(2)} =</span>{' '}
              <span className="font-bold text-blue-900 bg-blue-50/80 px-2 py-0.5 rounded border border-blue-200 ml-1">
                {totalTrMins.toFixed(2)}
              </span>{' '}
              <span className="text-slate-600 font-sans font-medium">Mins</span>
            </td>
          </tr>
          <tr className="border-b border-slate-300 font-mono">
            <td className="py-2 px-3 font-sans font-medium text-slate-700 border-r border-slate-300">
              2. Variable Transit ({engineType === 'piston' ? 'Piston 15%' : engineType ? 'Turbin/Heli 10%' : 'Pilih engine type'})
            </td>
            <td className="py-2 px-3" colSpan={3}>
                <span className="text-slate-600 font-sans">{engineType ? `${varRate} × ${totalTrMins.toFixed(2)} =` : '—'}</span>{' '}
              <span className="font-bold text-blue-900 bg-blue-50/80 px-2 py-0.5 rounded border border-blue-200 ml-1">
                {varTransitMins?.toFixed(2) ?? '—'}
              </span>{' '}
              <span className="text-slate-600 font-sans font-medium">Mins</span>
            </td>
          </tr>
          <tr className="border-b border-slate-300 font-mono">
            <td className="py-2 px-3 font-sans font-medium text-slate-700 border-r border-slate-300">
              3. Reserve ({engineType === 'piston' ? "Piston 45'" : engineType ? "Turbin/Heli 30'" : 'Pilih engine type'})
            </td>
            <td className="py-2 px-3" colSpan={3}>
              <span className="font-bold text-blue-900 bg-blue-50/80 px-2 py-0.5 rounded border border-blue-200">
                {reserveMins ?? '—'}
              </span>{' '}
              <span className="text-slate-600 font-sans font-medium">Mins</span>
            </td>
          </tr>
          <tr className="border-b border-slate-300 font-mono">
            <td className="py-2 px-3 font-sans font-medium text-slate-700 border-r border-slate-300">
              4. Terminal Aerodrome Forecast (TAF)
            </td>
            <td className="py-2 px-3" colSpan={3}>
              <span className="text-slate-600 font-sans font-medium capitalize">{tafCondition || 'Pilih TAF'} =</span>{' '}
              <span className="font-bold text-blue-900 bg-blue-50/80 px-2 py-0.5 rounded border border-blue-200 ml-1">
                {tafMins ?? '—'}
              </span>{' '}
              <span className="text-slate-600 font-sans font-medium">Mins</span>
            </td>
          </tr>
          <tr className="border-b-2 border-slate-700 bg-slate-50 font-mono">
            <td className="py-2 px-3 font-sans font-bold text-slate-800 border-r border-slate-300">
              TOTAL SAFETY FUEL (TSF) [1 + 2 + 3 + 4]
            </td>
            <td className="py-2 px-3" colSpan={3}>
              <span className="text-slate-600 font-sans text-[11px]">
                {tsfMins === null ? 'Lengkapi V_TAS, engine type, dan TAF' : `${totalTrMins.toFixed(2)} + ${varTransitMins?.toFixed(2)} + ${reserveMins} + ${tafMins} =`}
              </span>{' '}
              <span className="font-bold text-indigo-950 bg-indigo-50 px-2.5 py-0.5 rounded border border-indigo-200 ml-1">
                {tsfMins?.toFixed(2) ?? '—'} Mins
              </span>{' '}
              <span className="text-slate-500 font-sans text-[11px] ml-2">
                ({tsfMins !== null ? (tsfMins / 60).toFixed(4) : '—'} jam)
              </span>
            </td>
          </tr>

          {/* SECTION B: ON SCENE ENDURANCE (OSE) */}
          <tr className="bg-slate-200 border-b-2 border-slate-700">
            <td colSpan={4} className="py-1.5 px-3 font-bold text-slate-900 uppercase">
              B. ON SCENE ENDURANCE (OSE)
            </td>
          </tr>
          <tr className="border-b border-slate-300 font-mono">
            <td className="py-2 px-3 font-sans font-medium text-slate-700 border-r border-slate-300">
              1. Endurance (E)
            </td>
            <td className="py-2 px-3" colSpan={3}>
              <span className="font-bold text-slate-900">{enduranceMins}</span>{' '}
              <span className="text-slate-600 font-sans font-medium">Mins</span>
            </td>
          </tr>
          <tr className="border-b-2 border-slate-700 font-mono bg-blue-50/30">
            <td className="py-2.5 px-3 font-sans font-bold text-slate-800 border-r border-slate-300">
              On Scene Endurance (OSE) = E - TSF
            </td>
            <td className="py-2.5 px-3" colSpan={3}>
              <span className="text-slate-600 font-sans font-mono">{enduranceMins} - {tsfMins?.toFixed(2) ?? '—'} =</span>{' '}
              <span className="font-bold text-blue-950 bg-blue-100 px-2.5 py-0.5 rounded border border-blue-300 ml-1">
                {oseMins?.toFixed(2) ?? '—'} Mins
              </span>{' '}
              <span className="text-slate-600 font-sans font-bold ml-3">=</span>{' '}
              <span className="font-black text-blue-900 bg-blue-100 px-2.5 py-0.5 rounded border border-blue-300 ml-1">
                {oseHrs?.toFixed(4) ?? '—'} Jam (Hrs)
              </span>
            </td>
          </tr>

          {/* SECTION C: EFFECTIVE SEARCH TIME (EST) */}
          <tr className="bg-slate-200 border-b-2 border-slate-700">
            <td colSpan={4} className="py-1.5 px-3 font-bold text-slate-900 uppercase">
              C. EFFECTIVE SEARCH TIME (EST)
            </td>
          </tr>
          <tr className="border-b-2 border-slate-700 font-mono bg-amber-50/40">
            <td className="py-2.5 px-3 font-sans font-bold text-slate-800 border-r border-slate-300">
              EFFECTIVE SEARCH TIME (EST) = 0.85 × OSE
            </td>
            <td className="py-2.5 px-3" colSpan={3}>
              <span className="text-slate-600 font-sans font-mono">0.85 × {oseHrs?.toFixed(4) ?? '—'} Jam =</span>{' '}
              <span className="font-black text-amber-950 bg-amber-100 text-[11px] px-3 py-1 rounded border-2 border-amber-400 ml-2">
                {estHrs?.toFixed(4) ?? '—'} Jam (Hours)
              </span>
              <span className="text-slate-500 font-sans text-[11px] ml-3 italic">
                (85% waktu produktif pencarian, 15% manuver & pencarian tanda korban)
              </span>
            </td>
          </tr>

          {/* SECTION D: SWEEP WIDTH AREA (A) OR SEARCH EFFORT (Z) */}
          <tr className="bg-slate-200 border-b-2 border-slate-700">
            <td colSpan={4} className="py-1.5 px-3 font-bold text-slate-900 uppercase">
              D. SWEEP WIDTH AREA (A) or SEARCH EFFORT (Z)
            </td>
          </tr>
          <tr className="border-b border-slate-300 font-mono">
            <td className="py-2 px-3 font-sans font-medium text-slate-700 border-r border-slate-300">
              1. Search Speed (V search)
            </td>
            <td className="py-2 px-3" colSpan={3}>
              <span className="font-bold text-slate-900">{vSearch}</span>{' '}
              <span className="text-slate-600 font-sans font-medium">Kts</span>
            </td>
          </tr>
          <tr className="border-b border-slate-300 font-mono">
            <td className="py-2 px-3 font-sans font-medium text-slate-700 border-r border-slate-300">
              2. Spacing (S)
            </td>
            <td className="py-2 px-3" colSpan={3}>
              <span className="font-bold text-slate-900">{spacingS}</span>{' '}
              <span className="text-slate-600 font-sans font-medium">Nm</span>
            </td>
          </tr>
          <tr className="bg-emerald-50/60 font-mono">
            <td className="py-3 px-3 font-sans font-bold text-emerald-950 border-r border-slate-300 text-[11px]">
              Sweep Width Area (A) = EST × V search × S
            </td>
            <td className="py-3 px-3" colSpan={3}>
              <span className="text-slate-700 font-sans">{estHrs?.toFixed(4) ?? '—'} × {vSearch} × {spacingS} =</span>{' '}
              <span className="font-black text-emerald-950 bg-emerald-100 text-[11px] px-3.5 py-1 rounded border-2 border-emerald-500 shadow-2xs ml-2">
                {areaA?.toFixed(2) ?? '—'} Nm²
              </span>
              <span className="text-slate-600 font-sans text-[11px] ml-3 italic">
                (Sweep coverage capacity of unit {asset.name})
              </span>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}
