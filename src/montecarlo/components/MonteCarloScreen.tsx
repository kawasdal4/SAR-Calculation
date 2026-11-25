'use client';

/**
 * MONTE CARLO — layar penuh profil Monte Carlo (mandiri, §4).
 *
 * Pintu masuk: tombol "Monte Carlo" TERPISAH dari toggle AusSAR/IAMSAR
 * (di page.tsx); komponen ini layar penuh dengan tombol "Kembali" yang
 * memulihkan tampilan awal app tanpa mengubah state profil lain.
 * Semua kelas UI dari CSS module mc-* (ter-scope); UI bahasa Indonesia.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import CoordinateInput from '@/components/sar/CoordinateInput';
import { toast } from 'sonner';

import MCMap from './MCMap';
import McCaseManager from './McCaseManager';
import { createRunner } from '../client';
import { exportSchemaPng, buildCsv, buildGeoJson, buildReport } from '../exports';
import { fmtBasarnas, fmtBasarnasZ, fmtDms, fmtTw } from '../geo';
import { LEEWAY_DATA, listLeewayCategories } from '../leeway';
import { clearBmkgCache, fetchBmkgSeries, isProxyConfigured, mergeSeries } from '../providers/bmkg';
import { fetchOpenEnvSeries } from '../providers/openenv';
import { fetchWindAloft, manualWindAloft } from '../providers/aloft';
import { listParachutes } from '../aviation';
import { computeCoverage, computeTimeWindow, toUtcMs } from '../timewindow';
import type { AloftResult, EnvSeries, McParams, McResult, TzId } from '../types';
import styles from '../styles/montecarlo.module.css';

interface Props {
  onClose: () => void;
}

const TZ_OPTIONS: TzId[] = ['WIB', 'WITA', 'WIT', 'UTC'];

/** Anotasi confidence Figure N-2/N-3 — mengikuti bahasa asli IAMSAR
 *  ("low confidence" pada garis putus-putus), TIDAK diterjemahkan. */
const CONFIDENCE_LABEL: Record<string, string> = {
  tinggi: 'high confidence',
  sedang: 'medium confidence',
  rendah: 'low confidence',
};

function defaultLocal(hoursAgo: number): string {
  const d = new Date(Date.now() - 3600_000 * hoursAgo);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

function download(name: string, content: string | Blob, mime = 'text/plain'): void {
  const blob = content instanceof Blob ? content : new Blob([content], { type: mime });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
}

export default function MonteCarloScreen({ onClose }: Props) {
  // ---- input state ---------------------------------------------------------
  const [datumLat, setDatumLat] = useState(-6.1);
  const [datumLon, setDatumLon] = useState(112.3);
  const [tDistressLocal, setTDistressLocal] = useState(() => defaultLocal(12));
  const [tDistressTz, setTDistressTz] = useState<TzId>('WIB');
  const [tDatumLocal, setTDatumLocal] = useState(() => defaultLocal(2));
  const [tDatumTz, setTDatumTz] = useState<TzId>('WIB');
  const [objectCategoryId, setObjectCategoryId] = useState('n3-fv-debris');
  const [skenario, setSkenario] = useState<McParams['skenario']>('maritim');
  const [altitudeFt, setAltitudeFt] = useState('10000');
  const [aircraft, setAircraft] = useState<'helikopter' | 'sayap-tetap'>('sayap-tetap');
  const [parachuteTypeId, setParachuteTypeId] = useState('c9-escape');
  const [glideRatio, setGlideRatio] = useState('8');
  const [glideSpeedKts, setGlideSpeedKts] = useState('100');
  const [positionErrorNm, setPositionErrorNm] = useState('2');
  const [timeErrorHours, setTimeErrorHours] = useState('0.5');
  const [windForecastErrorKts, setWindForecastErrorKts] = useState('8');
  const [currentErrorKts, setCurrentErrorKts] = useState('0.5');
  const [particles, setParticles] = useState('5000');
  const [dtMinutes, setDtMinutes] = useState('15');
  const [seed, setSeed] = useState('2026');
  const [confidencePct, setConfidencePct] = useState('95');
  const [gridCellDeg, setGridCellDeg] = useState('0.05');
  const [sumber, setSumber] = useState<'bmkg' | 'manual'>('bmkg');
  const [manualWindSpeed, setManualWindSpeed] = useState('15');
  const [manualWindDir, setManualWindDir] = useState('90');
  const [manualCurSpeed, setManualCurSpeed] = useState('1.0');
  const [manualCurDir, setManualCurDir] = useState('90');
  // keputusan §8 no.2: default MATI untuk InaFlows, MENYALA untuk manual
  const [addWindCurrent, setAddWindCurrent] = useState(false);
  const [errorConversion, setErrorConversion] = useState<'iamsar_radial' | '1d_median'>('iamsar_radial');
  const [ar1Enabled, setAr1Enabled] = useState(false);
  const [ar1Phi, setAr1Phi] = useState('0.7');
  const [hz24, setHz24] = useState(true);
  const [hz48, setHz48] = useState(true);
  const [hz72, setHz72] = useState(true);

  // ---- data & hasil ---------------------------------------------------------
  const [env, setEnv] = useState<EnvSeries | null>(null);
  const [envStatus, setEnvStatus] = useState<string[]>([]);
  const [envBusy, setEnvBusy] = useState(false);
  const [aloft, setAloft] = useState<AloftResult | null>(null);
  const [aloftBusy, setAloftBusy] = useState(false);
  const [aloftErr, setAloftErr] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);
  const [progressStage, setProgressStage] = useState('');
  const [running, setRunning] = useState(false);
  const [runError, setRunError] = useState<string | null>(null);
  const [result, setResult] = useState<McResult | null>(null);
  const runnerRef = useRef<ReturnType<typeof createRunner> | null>(null);
  useEffect(() => {
    const r = createRunner();
    runnerRef.current = r;
    return () => r.dispose();
  }, []);

  // wind current default mengikuti sumber (§3.4 / §8 no.2). Saat memuat
  // kasus tersimpan, nilai addWindCurrent dari kasus dikonsumsi SEKALI lewat
  // ref agar tidak ditimpa default ketika sumber berubah (Save/Load Case).
  const addWindRestoreRef = useRef<boolean | null>(null);
  useEffect(() => {
    if (addWindRestoreRef.current !== null) {
      setAddWindCurrent(addWindRestoreRef.current);
      addWindRestoreRef.current = null;
      return;
    }
    setAddWindCurrent(sumber !== 'bmkg');
  }, [sumber]);

  const horizonsHours = useMemo(
    () => [hz24 ? 24 : null, hz48 ? 48 : null, hz72 ? 72 : null].filter((x): x is number => x !== null),
    [hz24, hz48, hz72],
  );

  const tDistressMs = toUtcMs({ local: tDistressLocal, tz: tDistressTz });
  const tDatumMs = toUtcMs({ local: tDatumLocal, tz: tDatumTz });
  const timeWindow = useMemo(() => {
    if (!Number.isFinite(tDistressMs) || !Number.isFinite(tDatumMs) || horizonsHours.length === 0) return null;
    return computeTimeWindow({
      datumLat,
      datumLon,
      tDistress: { local: tDistressLocal, tz: tDistressTz },
      tDatum: { local: tDatumLocal, tz: tDatumTz },
      horizonsHours,
      skenario,
      incidentAltitudeFt: Number(altitudeFt) || 0,
      aircraft,
      objectCategoryId,
      positionErrorNm: Number(positionErrorNm) || 0,
      timeErrorHours: Number(timeErrorHours) || 0,
      windForecastErrorKts: Number(windForecastErrorKts) || 8,
      currentErrorKts: Number(currentErrorKts) || 0.5,
      particles: Number(particles) || 5000,
      dtMinutes: Number(dtMinutes) || 15,
      seed: Number(seed) || 1,
      confidencePct: Number(confidencePct) || 95,
      gridCellDeg: Number(gridCellDeg) || 0.05,
      sumber,
      manual: {
        windSpeedKts: Number(manualWindSpeed) || 0,
        windDirDeg: Number(manualWindDir) || 0,
        currentSpeedKts: Number(manualCurSpeed) || 0,
        currentDirDeg: Number(manualCurDir) || 0,
      },
      addWindCurrent,
      errorConversion,
      ar1Enabled,
      ar1Phi: Number(ar1Phi) || 0.7,
    });
  }, [
    tDistressMs, tDatumMs, horizonsHours, datumLat, datumLon, tDistressLocal, tDistressTz,
    tDatumLocal, tDatumTz, skenario, altitudeFt, aircraft, objectCategoryId, positionErrorNm,
    timeErrorHours, windForecastErrorKts, currentErrorKts, particles, dtMinutes, seed,
    confidencePct, gridCellDeg, sumber, manualWindSpeed, manualWindDir, manualCurSpeed,
    manualCurDir, addWindCurrent, errorConversion, ar1Enabled, ar1Phi,
  ]);

  const coverage = useMemo(() => {
    if (!env || !timeWindow || env.samples.length === 0) return null;
    return computeCoverage(timeWindow.tDistressMs, timeWindow.tEndMs, env.samples);
  }, [env, timeWindow]);

  const cats = listLeewayCategories();
  const catsN2 = cats.filter((c) => c.figure === 'N-2');
  const catsN3 = cats.filter((c) => c.figure === 'N-3');

  // ---- ambil data lingkungan (angin BMKG API terbuka → pengisi GFS; arus model) ----
  const fetchBmkg = useCallback(async () => {
    setEnvBusy(true);
    setEnvStatus([]);
    setEnv(null);
    const lat = datumLat;
    const lon = datumLon;
    const tStart = timeWindow?.tDistressMs ?? Date.now() - 12 * 3600_000;
    const tEnd = timeWindow?.tEndMs ?? Date.now() + 24 * 3600_000;

    const fetchLive = async (): Promise<void> => {
      setEnvStatus((s) => [...s, 'Mengambil angin BMKG (API terbuka) + arus model global via server…']);
      const fb = await fetchOpenEnvSeries({ lat, lon, tStart, tEnd });
      const m = fb.series.meta;
      setEnv(fb.series);
      setEnvStatus((s) => [
        ...s,
        `OK: ${fb.series.samples.length} jam data angin+arus.`,
        String(m.sumber_ringkas ?? ''),
        ...fb.warnings.slice(0, 3),
      ].filter(Boolean));
    };

    const fetchMaritimDirect = async (): Promise<void> => {
      setEnvStatus((s) => [...s, 'Mengambil daftar modelrun BMKG Maritim (via proxy)…']);
      const cur = await fetchBmkgSeries({ lat, lon, tStart, tEnd, model: 'inaflows', param: 'cur', depth: 0 });
      setEnvStatus((s) => [...s, `Arus InaFlows (depth 0 m): ${cur.series.samples.length} dtime OK.`]);
      const wind = await fetchBmkgSeries({ lat, lon, tStart, tEnd, model: 'inawaves', param: 'wind' });
      setEnvStatus((s) => [...s, `Angin inawaves: ${wind.series.samples.length} dtime OK.`]);
      const merged = mergeSeries(cur.series, wind.series);
      setEnv(merged);
      setEnvStatus((s) => [...s, ...cur.warnings.slice(0, 3), ...wind.warnings.slice(0, 3)]);
    };

    try {
      if (isProxyConfigured()) {
        // Proxy resmi BMKG Maritim terkonfigurasi — InaFlows/inawaves asli dulu,
        // bila gagal baru jalur API terbuka.
        try {
          await fetchMaritimDirect();
        } catch (marErr) {
          const msg = marErr instanceof Error ? marErr.message : 'gagal';
          setEnvStatus((s) => [...s, `BMKG Maritim gagal: ${msg} — mencoba angin API terbuka BMKG + arus model…`]);
          await fetchLive();
        }
      } else {
        await fetchLive();
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'gagal';
      setEnvStatus((s) => [
        ...s,
        `Gagal: ${msg}.`,
        isProxyConfigured()
          ? 'Proxy terkonfigurasi — periksa log proxy.'
          : 'Gunakan input manual (Sumber: Manual), atau coba lagi nanti (BMKG membatasi laju permintaan sementara).',
      ]);
    } finally {
      setEnvBusy(false);
    }
  }, [datumLat, datumLon, timeWindow]);

  // ---- auto-ambil data lingkungan (setara tombol live worksheet ASW) ----------
  // Sumber = BMKG tapi belum ada data (atau datum pindah jauh) → ambil otomatis
  // begitu jendela waktu sah, tanpa menunggu klik "Ambil data cuaca". Guard
  // key mencegah loop retry saat upstream gagal (tombol manual tetap bisa).
  const autoEnvKeyRef = useRef<string | null>(null);
  useEffect(() => {
    if (sumber !== 'bmkg' || envBusy || !timeWindow || timeWindow.fatal) return;
    const belumAda = !env;
    const datumPindah =
      !!env && (Math.abs(env.lat - datumLat) > 0.005 || Math.abs(env.lon - datumLon) > 0.005);
    if (!belumAda && !datumPindah) return;
    const key = `${datumLat.toFixed(3)},${datumLon.toFixed(3)},${timeWindow.tDistressMs},${timeWindow.tEndMs}`;
    if (autoEnvKeyRef.current === key) return;
    autoEnvKeyRef.current = key;
    void fetchBmkg();
  }, [sumber, env, envBusy, timeWindow, datumLat, datumLon, fetchBmkg]);

  // ---- angin lapisan atas -----------------------------------------------------
  const fetchAloft = useCallback(async () => {
    setAloftBusy(true);
    setAloftErr(null);
    try {
      const r = await fetchWindAloft({
        lat: datumLat,
        lon: datumLon,
        aircraft,
        incidentAltitudeFt: Number(altitudeFt) || 0,
        timeMs: Number.isFinite(tDatumMs) ? tDatumMs : Date.now(),
      });
      setAloft(r);
    } catch (err) {
      setAloftErr(err instanceof Error ? err.message : 'gagal mengambil angin lapisan atas');
      setAloft(null);
    } finally {
      setAloftBusy(false);
    }
  }, [datumLat, datumLon, aircraft, altitudeFt, tDatumMs]);

  const useManualAloft = useCallback(() => {
    setAloft(
      manualWindAloft(
        [
          { heightM: 10, speedKts: Number(manualWindSpeed) || 0, dirDeg: Number(manualWindDir) || 0 },
          { heightM: 1000, speedKts: (Number(manualWindSpeed) || 0) * 1.3, dirDeg: Number(manualWindDir) || 0 },
          { heightM: 3000, speedKts: (Number(manualWindSpeed) || 0) * 1.7, dirDeg: Number(manualWindDir) || 0 },
        ],
        Number(altitudeFt) || 0,
      ),
    );
  }, [manualWindSpeed, manualWindDir, altitudeFt]);

  // ---- Save/Load Case (per akun, profil 'montecarlo') -------------------------
  // Jalur simpan/muat layar MC — setara Save/Open Case profil AusSAR/IAMSAR.
  // Server (/api/sar-cases) menandai owner = akun sesi & memfilter daftar per
  // akun, jadi setiap akun punya jalur kasus sendiri. Snapshot = seluruh input
  // + data lingkungan (env) + angin lapisan atas (aloft) yang sudah diambil;
  // hasil simulasi TIDAK disimpan (dihitung ulang deterministik dari seed).

  /** Bangun payload kasus dari state layar saat ini (null = tidak ada). */
  const buildMcCaseState = useCallback(() => {
    return {
      state: {
        profile: 'montecarlo' as const,
        savedAt: new Date().toISOString(),
        mcInputs: {
          datumLat,
          datumLon,
          tDistressLocal,
          tDistressTz,
          tDatumLocal,
          tDatumTz,
          objectCategoryId,
          skenario,
          altitudeFt,
          aircraft,
          parachuteTypeId,
          glideRatio,
          glideSpeedKts,
          positionErrorNm,
          timeErrorHours,
          windForecastErrorKts,
          currentErrorKts,
          particles,
          dtMinutes,
          seed,
          confidencePct,
          gridCellDeg,
          sumber,
          manualWindSpeed,
          manualWindDir,
          manualCurSpeed,
          manualCurDir,
          addWindCurrent,
          errorConversion,
          ar1Enabled,
          ar1Phi,
          hz24,
          hz48,
          hz72,
        },
        env,
        aloft,
      },
    };
  }, [
    datumLat, datumLon, tDistressLocal, tDistressTz, tDatumLocal, tDatumTz,
    objectCategoryId, skenario, altitudeFt, aircraft, parachuteTypeId,
    glideRatio, glideSpeedKts, positionErrorNm, timeErrorHours,
    windForecastErrorKts, currentErrorKts, particles, dtMinutes, seed,
    confidencePct, gridCellDeg, sumber, manualWindSpeed, manualWindDir,
    manualCurSpeed, manualCurDir, addWindCurrent, errorConversion,
    ar1Enabled, ar1Phi, hz24, hz48, hz72, env, aloft,
  ]);

  /** Pulihkan payload kasus ke layar. Return false bila payload ditolak. */
  const applyMcCaseState = useCallback((state: Record<string, unknown>): boolean => {
    if (!state || typeof state !== 'object' || state['profile'] !== 'montecarlo') {
      toast.error('Bukan kasus Monte Carlo — muat lewat profil yang sesuai.');
      return false;
    }
    const inp = state['mcInputs'];
    if (!inp || typeof inp !== 'object' || Array.isArray(inp)) {
      toast.error('Data input kasus tidak terbaca (mcInputs tidak valid).');
      return false;
    }
    const v = inp as Record<string, unknown>;
    const str = (key: string, dflt: string): string =>
      typeof v[key] === 'string' ? (v[key] as string) : dflt;
    const numStr = (key: string, dflt: string): string =>
      typeof v[key] === 'number' && Number.isFinite(v[key] as number)
        ? String(v[key])
        : str(key, dflt);
    const bool = (key: string, dflt: boolean): boolean =>
      typeof v[key] === 'boolean' ? (v[key] as boolean) : dflt;
    const num = (key: string, dflt: number): number =>
      typeof v[key] === 'number' && Number.isFinite(v[key] as number)
        ? (v[key] as number)
        : dflt;

    setDatumLat(num('datumLat', datumLat));
    setDatumLon(num('datumLon', datumLon));
    setTDistressLocal(str('tDistressLocal', tDistressLocal));
    setTDistressTz(TZ_OPTIONS.includes(v['tDistressTz'] as TzId) ? (v['tDistressTz'] as TzId) : 'WIB');
    setTDatumLocal(str('tDatumLocal', tDatumLocal));
    setTDatumTz(TZ_OPTIONS.includes(v['tDatumTz'] as TzId) ? (v['tDatumTz'] as TzId) : 'WIB');
    setObjectCategoryId(str('objectCategoryId', ''));
    const sk = v['skenario'];
    setSkenario(
      sk === 'maritim' || sk === 'parasut' || sk === 'glide' || sk === 'jatuh-lurus'
        ? sk
        : 'maritim',
    );
    setAltitudeFt(numStr('altitudeFt', '10000'));
    setAircraft(v['aircraft'] === 'helikopter' ? 'helikopter' : 'sayap-tetap');
    setParachuteTypeId(str('parachuteTypeId', 'c9-escape'));
    setGlideRatio(numStr('glideRatio', '8'));
    setGlideSpeedKts(numStr('glideSpeedKts', '100'));
    setPositionErrorNm(numStr('positionErrorNm', '2'));
    setTimeErrorHours(numStr('timeErrorHours', '0.5'));
    setWindForecastErrorKts(numStr('windForecastErrorKts', '8'));
    setCurrentErrorKts(numStr('currentErrorKts', '0.5'));
    setParticles(numStr('particles', '5000'));
    setDtMinutes(numStr('dtMinutes', '15'));
    setSeed(numStr('seed', '2026'));
    setConfidencePct(numStr('confidencePct', '95'));
    setGridCellDeg(numStr('gridCellDeg', '0.05'));
    const savedSumber = v['sumber'] === 'manual' ? 'manual' as const : 'bmkg' as const;
    setSumber(savedSumber);
    setManualWindSpeed(numStr('manualWindSpeed', '15'));
    setManualWindDir(numStr('manualWindDir', '90'));
    setManualCurSpeed(numStr('manualCurSpeed', '1.0'));
    setManualCurDir(numStr('manualCurDir', '90'));
    // Nilai addWindCurrent tersimpan dikonsumsi sekali oleh efek sumber agar
    // tidak ditimpa default ketika sumber berganti (addWindRestoreRef).
    const savedAdd = bool('addWindCurrent', savedSumber === 'manual');
    addWindRestoreRef.current = savedAdd;
    setAddWindCurrent(savedAdd);
    setErrorConversion(v['errorConversion'] === '1d_median' ? '1d_median' : 'iamsar_radial');
    setAr1Enabled(bool('ar1Enabled', false));
    setAr1Phi(numStr('ar1Phi', '0.7'));
    setHz24(bool('hz24', true));
    setHz48(bool('hz48', true));
    setHz72(bool('hz72', true));

    // Data lingkungan & angin lapisan atas (opsional — kasus tanpa data ini
    // kembali ke perilaku normal: auto-ambil saat sumber bmkg).
    const savedEnv = state['env'];
    if (
      savedEnv && typeof savedEnv === 'object' && !Array.isArray(savedEnv) &&
      Array.isArray((savedEnv as EnvSeries).samples)
    ) {
      setEnv(savedEnv as EnvSeries);
      setEnvStatus([
        `Data lingkungan dimuat dari kasus (${(savedEnv as EnvSeries).samples.length} sampel) — tidak diambil ulang.`,
      ]);
    } else {
      setEnv(null);
      setEnvStatus([]);
    }
    const savedAloft = state['aloft'];
    setAloft(
      savedAloft && typeof savedAloft === 'object' && !Array.isArray(savedAloft) &&
      Array.isArray((savedAloft as AloftResult).profile)
        ? (savedAloft as AloftResult)
        : null,
    );
    // Hasil simulasi lama tidak lagi cocok dengan input yang dimuat.
    setResult(null);
    setRunError(null);
    autoEnvKeyRef.current = null;
    return true;
  }, [datumLat, datumLon, tDistressLocal, tDatumLocal]);

  // ---- jalankan simulasi -------------------------------------------------------
  const runSim = useCallback(async () => {
    setRunError(null);
    setResult(null);
    setProgress(0);
    setRunning(true);
    try {
      const params: McParams = {
        datumLat,
        datumLon,
        tDistress: { local: tDistressLocal, tz: tDistressTz },
        tDatum: { local: tDatumLocal, tz: tDatumTz },
        horizonsHours: horizonsHours.length ? horizonsHours : [24],
        skenario,
        incidentAltitudeFt: Number(altitudeFt) || 0,
        aircraft,
        objectCategoryId: skenario === 'maritim' ? objectCategoryId : objectCategoryId || 'n2-piw-survival-suit',
        positionErrorNm: Number(positionErrorNm) || 0,
        timeErrorHours: Number(timeErrorHours) || 0,
        windForecastErrorKts: Number(windForecastErrorKts) || 8,
        currentErrorKts: Number(currentErrorKts) || 0.5,
        particles: Math.max(1000, Math.min(20000, Number(particles) || 5000)),
        dtMinutes: Math.max(5, Math.min(60, Number(dtMinutes) || 15)),
        seed: Number(seed) || 1,
        confidencePct: Number(confidencePct) || 95,
        gridCellDeg: Number(gridCellDeg) || 0.05,
        sumber,
        manual: {
          windSpeedKts: Number(manualWindSpeed) || 0,
          windDirDeg: Number(manualWindDir) || 0,
          currentSpeedKts: Number(manualCurSpeed) || 0,
          currentDirDeg: Number(manualCurDir) || 0,
        },
        addWindCurrent,
        errorConversion,
        ar1Enabled,
        ar1Phi: Number(ar1Phi) || 0.7,
        parachuteTypeId: skenario === 'parasut' ? parachuteTypeId : undefined,
        glideRatio: skenario === 'glide' ? Number(glideRatio) || 8 : undefined,
        glideSpeedKts: skenario === 'glide' ? Number(glideSpeedKts) || 100 : undefined,
        aloftMean: aloft ? { speedKts: aloft.meanSpeedKts, dirDeg: aloft.meanDirDeg, source: aloft.provider } : undefined,
      };
      const r = runnerRef.current;
      if (!r) throw new Error('Runner belum siap');
      const res = await r.run(params, sumber === 'bmkg' ? env : null, (frac, stage) => {
        setProgress(frac);
        setProgressStage(stage);
      });
      setResult(res);
      setProgress(1);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'kesalahan simulasi';
      setRunError(msg === 'DIBATALKAN' ? 'Simulasi dibatalkan.' : `Gagal: ${msg}`);
    } finally {
      setRunning(false);
    }
  }, [
    datumLat, datumLon, tDistressLocal, tDistressTz, tDatumLocal, tDatumTz, horizonsHours,
    skenario, altitudeFt, aircraft, objectCategoryId, positionErrorNm, timeErrorHours,
    windForecastErrorKts, currentErrorKts, particles, dtMinutes, seed, confidencePct,
    gridCellDeg, sumber, manualWindSpeed, manualWindDir, manualCurSpeed, manualCurDir,
    addWindCurrent, errorConversion, ar1Enabled, ar1Phi, parachuteTypeId, glideRatio,
    glideSpeedKts, aloft, env,
  ]);

  // ---- panel layer peta --------------------------------------------------------
  // Layer statis "Heatmap POC", "Area snapshot", "Area envelope" DIHAPUS
  // (permintaan 2026-11-25): ring/blob biru-orange-merah itu tidak bergerak
  // saat animasi — dianggap bayangan partikel yang membingungkan. Peta kini
  // hanya menampilkan partikel + kotak search area yang mengikuti partikel +
  // vektor drift + referensi ringan (lintasan, kantor SAR, KANSAR).
  const [layers, setLayers] = useState({
    showParticles: true,
    showLevels: false,
    showTrack: true,
    showOffices: false,
    showKansar: false,
    showVectors: true,
    showSearchBox: true,
    particleCount: 2000,
  });
  const toggleLayer = (k: keyof typeof layers): void =>
    setLayers((l) => ({ ...l, [k]: !l[k] }));

  // ---- bilah waktu --------------------------------------------------------------
  const timeline = useMemo(() => {
    if (!timeWindow) return null;
    const { tDistressMs: t0, tDatumMs: t1, tEndMs: t2 } = timeWindow;
    const total = Math.max(1, t2 - t0);
    const pct = (t: number): number => ((t - t0) / total) * 100;
    const segs: { label: string; left: number; width: number; color: string }[] = [
      { label: 'Drift ke datum', left: 0, width: pct(t1), color: '#64748b' },
    ];
    const hariColors: Record<number, string> = { 24: '#2563eb', 48: '#f59e0b', 72: '#dc2626' };
    let prev = t1;
    for (const H of horizonsHours) {
      const t = t1 + H * 3600_000;
      segs.push({ label: `Hari ${H / 24}`, left: pct(prev), width: pct(t) - pct(prev), color: hariColors[H] ?? '#7c3aed' });
      prev = t;
    }
    return { segs, pct, t0, t1, t2 };
  }, [timeWindow, horizonsHours]);

  const envAgeHours = env && env.samples.length > 0
    ? (Date.now() - env.samples[env.samples.length - 1].t) / 3600_000
    : null;

  return (
    <div className={styles.mcScreen}>
      {/* Header */}
      <div className={styles.mcHeader}>
        <div>
          <div className={styles.mcHeaderTitle}>Profil Monte Carlo — Simulasi Drift Partikel (Maritim &amp; Udara)</div>
          <div className={styles.mcHeaderSub}>
            Mandiri dari profil AusSAR/IAMSAR · deterministik per seed · hasil = prediksi untuk perencanaan pencarian, bukan jaminan lokasi
          </div>
        </div>
        <div className={styles.mcHeaderRight}>
          {/* Save/Open Case milik akun ini (profil 'montecarlo') — jalur
              kasus terpisah per akun, setara profil AusSAR/IAMSAR. */}
          <McCaseManager buildState={buildMcCaseState} applyState={applyMcCaseState} />
          <a
            href="/montecarlo/verifikasi-leeway"
            target="_blank"
            rel="noreferrer"
            className={`${styles.mcBtn} ${styles.mcBtnSecondary}`}
            title="Halaman verifikasi data leeway terhadap Figure N-2/N-3"
          >
            Verifikasi Leeway
          </a>
          <button type="button" className={`${styles.mcBtn} ${styles.mcBtnSecondary}`} onClick={onClose}>
            Kembali
          </button>
        </div>
      </div>

      <div className={styles.mcBody}>
        {/* ================= PANEL INPUT ================= */}
        <div className={styles.mcPanel}>
          <div className={styles.mcSectionTitle}>Datum &amp; waktu</div>
          {/* Input koordinat: default DMS (derajat° menit′ detik″) + tombol
              pengganti format (DMS → DM → desimal) — komponen bersama aplikasi. */}
          <div className={styles.mcField}>
            <label className={styles.mcLabel}>Datum lat</label>
            <CoordinateInput axis="lat" value={datumLat} onChange={setDatumLat} aria-label="Lintang datum" />
          </div>
          <div className={styles.mcField}>
            <label className={styles.mcLabel}>Datum lon</label>
            <CoordinateInput axis="lng" value={datumLon} onChange={setDatumLon} aria-label="Bujur datum" />
          </div>
          <div className={styles.mcNote}>
            Format input koordinat default DMS (derajat° menit′ detik″, belahan lewat tombol N/S · E/W).
            Tombol <b>⟳ DMS</b> mengganti format: DMS → DM (menit desimal) → desimal — pilihan berlaku di seluruh aplikasi.
          </div>
          <div className={styles.mcGrid2}>
            <div className={styles.mcField}>
              <label className={styles.mcLabel}>Jam distress (T_distress)</label>
              <input className={styles.mcInput} type="datetime-local" value={tDistressLocal} onChange={(e) => setTDistressLocal(e.target.value)} />
            </div>
            <div className={styles.mcField}>
              <label className={styles.mcLabel}>Zona</label>
              <select className={styles.mcSelect} value={tDistressTz} onChange={(e) => setTDistressTz(e.target.value as TzId)}>
                {TZ_OPTIONS.map((tz) => <option key={tz}>{tz}</option>)}
              </select>
            </div>
          </div>
          <div className={styles.mcGrid2}>
            <div className={styles.mcField}>
              <label className={styles.mcLabel}>Datum time (T_datum)</label>
              <input className={styles.mcInput} type="datetime-local" value={tDatumLocal} onChange={(e) => setTDatumLocal(e.target.value)} />
            </div>
            <div className={styles.mcField}>
              <label className={styles.mcLabel}>Zona</label>
              <select className={styles.mcSelect} value={tDatumTz} onChange={(e) => setTDatumTz(e.target.value as TzId)}>
                {TZ_OPTIONS.map((tz) => <option key={tz}>{tz}</option>)}
              </select>
            </div>
          </div>
          {Number.isFinite(tDistressMs) && Number.isFinite(tDatumMs) && (
            <div className={styles.mcNote}>
              Basarnas: distress {fmtBasarnas(tDistressMs)} · datum {fmtBasarnas(tDatumMs)}
              <br />
              UTC: {fmtBasarnasZ(tDistressMs)} · {fmtBasarnasZ(tDatumMs)}
            </div>
          )}
          {timeWindow?.fatal && <div className={styles.mcErr}>{timeWindow.fatal}</div>}
          {timeWindow?.warnings.map((w, i) => <div key={i} className={styles.mcWarn}>{w}</div>)}

          <div className={styles.mcSectionTitle}>Horizon prediksi</div>
          <div className={styles.mcRow}>
            <label className={styles.mcCheckbox}><input type="checkbox" checked={hz24} onChange={(e) => setHz24(e.target.checked)} /> Hari 1 (+24 j)</label>
            <label className={styles.mcCheckbox}><input type="checkbox" checked={hz48} onChange={(e) => setHz48(e.target.checked)} /> Hari 2 (+48 j)</label>
            <label className={styles.mcCheckbox}><input type="checkbox" checked={hz72} onChange={(e) => setHz72(e.target.checked)} /> Hari 3 (+72 j)</label>
          </div>
          <div className={styles.mcNote}>
            Simulasi &amp; data BMKG otomatis sampai horizon terbesar terpilih (maks 72 jam). T_distress → T_datum = drift ke datum; T_datum → T_end = prediksi sebaran.
          </div>

          <div className={styles.mcSectionTitle}>Skenario &amp; objek</div>
          <div className={styles.mcField}>
            <label className={styles.mcLabel}>Skenario</label>
            <select className={styles.mcSelect} value={skenario} onChange={(e) => setSkenario(e.target.value as McParams['skenario'])}>
              <option value="maritim">Maritime (life raft / PIW / debris)</option>
              <option value="parasut">Aircraft — parachute (Table N-13)</option>
              <option value="glide">Aircraft — glide</option>
              <option value="jatuh-lurus">Aircraft — crash/ditching langsung</option>
            </select>
          </div>
          {skenario !== 'maritim' && (
            <div className={styles.mcGrid2}>
              <div className={styles.mcField}>
                <label className={styles.mcLabel}>Ketinggian insiden (ft)</label>
                <input className={styles.mcInput} value={altitudeFt} onChange={(e) => setAltitudeFt(e.target.value)} />
              </div>
              <div className={styles.mcField}>
                <label className={styles.mcLabel}>Unit</label>
                <select className={styles.mcSelect} value={aircraft} onChange={(e) => setAircraft(e.target.value as 'helikopter' | 'sayap-tetap')}>
                  <option value="helikopter">Helicopter (≤700 hPa)</option>
                  <option value="sayap-tetap">Fixed-wing (≤250/200 hPa)</option>
                </select>
              </div>
              {skenario === 'parasut' && (
                <div className={styles.mcField}>
                  <label className={styles.mcLabel}>Parachute type (Table N-13)</label>
                  <select className={styles.mcSelect} value={parachuteTypeId} onChange={(e) => setParachuteTypeId(e.target.value)}>
                    {listParachutes().map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.label}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              {skenario === 'glide' && (
                <>
                  <div className={styles.mcField}>
                    <label className={styles.mcLabel}>Glide ratio</label>
                    <input className={styles.mcInput} value={glideRatio} onChange={(e) => setGlideRatio(e.target.value)} />
                  </div>
                  <div className={styles.mcField}>
                    <label className={styles.mcLabel}>Glide speed (kt)</label>
                    <input className={styles.mcInput} value={glideSpeedKts} onChange={(e) => setGlideSpeedKts(e.target.value)} />
                  </div>
                </>
              )}
            </div>
          )}
          <div className={styles.mcField}>
            <label className={styles.mcLabel}>Jenis objek (leeway Fig N-2/N-3)</label>
            <select className={styles.mcSelect} value={objectCategoryId} onChange={(e) => setObjectCategoryId(e.target.value)}>
              <option value="">— tanpa leeway (arus saja) —</option>
              <optgroup label="Life raft / PIW / Aviation (Fig N-2)">
                {catsN2.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label} (±{c.divergenceDeg}°, err {c.probableLeewayErrorKts} kt{c.confidence !== 'tinggi' ? `, ${CONFIDENCE_LABEL[c.confidence] ?? c.confidence}` : ''})
                  </option>
                ))}
              </optgroup>
              <optgroup label="Vessel / boat / debris (Fig N-3)">
                {catsN3.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label} (±{c.divergenceDeg}°, err {c.probableLeewayErrorKts} kt)
                  </option>
                ))}
              </optgroup>
            </select>
          </div>

          <div className={styles.mcSectionTitle}>Error &amp; parameter</div>
          <div className={styles.mcGrid2}>
            <div className={styles.mcField}>
              <label className={styles.mcLabel}>Error posisi X (NM)</label>
              <input className={styles.mcInput} value={positionErrorNm} onChange={(e) => setPositionErrorNm(e.target.value)} />
            </div>
            <div className={styles.mcField}>
              <label className={styles.mcLabel}>Error waktu (jam)</label>
              <input className={styles.mcInput} value={timeErrorHours} onChange={(e) => setTimeErrorHours(e.target.value)} />
            </div>
            <div className={styles.mcField}>
              <label className={styles.mcLabel}>Error angin prakiraan (kt)</label>
              <input className={styles.mcInput} value={windForecastErrorKts} onChange={(e) => setWindForecastErrorKts(e.target.value)} />
            </div>
            <div className={styles.mcField}>
              <label className={styles.mcLabel}>Total error arus (kt)</label>
              <input className={styles.mcInput} value={currentErrorKts} onChange={(e) => setCurrentErrorKts(e.target.value)} />
            </div>
            <div className={styles.mcField}>
              <label className={styles.mcLabel}>Partikel N (1rb–20rb)</label>
              <input className={styles.mcInput} value={particles} onChange={(e) => setParticles(e.target.value)} />
            </div>
            <div className={styles.mcField}>
              <label className={styles.mcLabel}>dt (menit)</label>
              <input className={styles.mcInput} value={dtMinutes} onChange={(e) => setDtMinutes(e.target.value)} />
            </div>
            <div className={styles.mcField}>
              <label className={styles.mcLabel}>Seed (reproduksi)</label>
              <input className={styles.mcInput} value={seed} onChange={(e) => setSeed(e.target.value)} />
            </div>
            <div className={styles.mcField}>
              <label className={styles.mcLabel}>Confidence area (%)</label>
              <select className={styles.mcSelect} value={confidencePct} onChange={(e) => setConfidencePct(e.target.value)}>
                <option>50</option><option>80</option><option>90</option><option>95</option><option>99</option>
              </select>
            </div>
            <div className={styles.mcField}>
              <label className={styles.mcLabel}>Sel grid POC (°)</label>
              <input className={styles.mcInput} value={gridCellDeg} onChange={(e) => setGridCellDeg(e.target.value)} />
            </div>
            <div className={styles.mcField}>
              <label className={styles.mcLabel}>Mode konversi error</label>
              <select className={styles.mcSelect} value={errorConversion} onChange={(e) => setErrorConversion(e.target.value as 'iamsar_radial' | '1d_median')}>
                <option value="iamsar_radial">iamsar_radial (X/1,1774)</option>
                <option value="1d_median">1d_median (X/0,6745)</option>
              </select>
            </div>
          </div>
          <label className={styles.mcCheckbox}>
            <input type="checkbox" checked={ar1Enabled} onChange={(e) => setAr1Enabled(e.target.checked)} />
            AR(1) angin &amp; arus (opsi lanjutan)
          </label>
          {ar1Enabled && (
            <div className={styles.mcField}>
              <label className={styles.mcLabel}>phi AR(1) (0–1)</label>
              <input className={styles.mcInput} value={ar1Phi} onChange={(e) => setAr1Phi(e.target.value)} />
            </div>
          )}

          <div className={styles.mcSectionTitle}>Cuaca &amp; arus</div>
          <div className={styles.mcField}>
            <label className={styles.mcLabel}>Sumber</label>
            <select className={styles.mcSelect} value={sumber} onChange={(e) => setSumber(e.target.value as 'bmkg' | 'manual')}>
              <option value="bmkg">BMKG (angin API terbuka bila tercakup; arus model global)</option>
              <option value="manual">Manual (tanpa internet)</option>
            </select>
          </div>
          {!isProxyConfigured() && sumber === 'bmkg' && (
            <details className={styles.mcWarn}>
              <summary className={styles.mcWarnSummary}>
                Catatan: API BMKG Maritim tertutup Cloudflare &amp; status sumber data — klik untuk rincian
              </summary>
              <div style={{ marginTop: 4 }}>
                API BMKG Maritim (arus InaFlows &amp; angin maritim inawaves) tertutup Cloudflare managed
                challenge — terverifikasi 2026-11-25 (<code>cf-mitigated: challenge</code>; UA browser, impersonasi TLS,
                egress Cloudflare Worker sama-sama 403). Tombol ambil data mengambil <b>angin resmi BMKG lewat API
                terbuka BMKG</b> (api.bmkg.go.id) bila titik tercakup — jarak titiknya dicantumkan; jam di luar cakupan
                diisi GFS 10 m. <b>Arus</b> tetap dari model global Open-Meteo Marine dengan label sumber jujur. Worker
                proxy tetap tersedia di <code>cloudflare/bmkg-proxy</code> untuk bila BMKG memberi whitelist/akses resmi.
                {LEEWAY_DATA.meta.verification_page && <span>Data yang lebih tua dari 6 jam / simulasi melewati ujung prakiraan ditandai di bilah waktu.</span>}
              </div>
            </details>
          )}
          <div className={styles.mcRow}>
            <button type="button" className={`${styles.mcBtn} ${styles.mcBtnSecondary}`} onClick={fetchBmkg} disabled={envBusy || !timeWindow || !!timeWindow.fatal}>
              {envBusy ? 'Mengambil…' : 'Ambil data cuaca (angin BMKG + arus model)'}
            </button>
          </div>
          {envStatus.length > 0 && (
            <div className={styles.mcInfo}>
              {envStatus.map((s, i) => <div key={i}>{s}</div>)}
              {env && (
                <div style={{ marginTop: 4 }}>
                  sumber data: {env.meta.baserun_dipakai || '-'} · sampel OK: {env.meta.jumlah_ok ?? env.samples.length} · umur ujung data:{' '}
                  {envAgeHours === null ? '-' : `${envAgeHours.toFixed(1)} jam`}
                </div>
              )}
            </div>
          )}
          {coverage?.hasGap && (
            <div className={styles.mcWarn}>
              Bilah cakupan: {coverage.gaps.length} segmen jendela TANPA data (merah di bawah) — isi manual bagian kosong atau pilih horizon lebih kecil. Nilai ujung TIDAK dipakai diam-diam.
            </div>
          )}
          {sumber === 'manual' && (
            <div className={styles.mcGrid2}>
              <div className={styles.mcField}>
                <label className={styles.mcLabel}>Angin kecepatan (kt)</label>
                <input className={styles.mcInput} value={manualWindSpeed} onChange={(e) => setManualWindSpeed(e.target.value)} />
              </div>
              <div className={styles.mcField}>
                <label className={styles.mcLabel}>Angin arah dari (°)</label>
                <input className={styles.mcInput} value={manualWindDir} onChange={(e) => setManualWindDir(e.target.value)} />
              </div>
              <div className={styles.mcField}>
                <label className={styles.mcLabel}>Arus kecepatan (kt)</label>
                <input className={styles.mcInput} value={manualCurSpeed} onChange={(e) => setManualCurSpeed(e.target.value)} />
              </div>
              <div className={styles.mcField}>
                <label className={styles.mcLabel}>Arus arah menuju (°)</label>
                <input className={styles.mcInput} value={manualCurDir} onChange={(e) => setManualCurDir(e.target.value)} />
              </div>
            </div>
          )}
          <label className={styles.mcCheckbox} title="Keputusan §8 no.2: InaFlows sudah memuat efek angin → default MATI; manual/atlas → default MENYALA">
            <input type="checkbox" checked={addWindCurrent} onChange={(e) => setAddWindCurrent(e.target.checked)} />
            Tambahkan wind current IAMSAR (Fig N-1) —{' '}
            {sumber === 'bmkg'
              ? 'MATI untuk arus model (memuat efek angin model)'
              : 'MENYALA untuk arus manual/atlas'}
          </label>

          <div className={styles.mcSectionTitle}>Angin lapisan atas (fase udara)</div>
          {skenario !== 'maritim' ? (
            <>
              <div className={styles.mcRow}>
                <button type="button" className={`${styles.mcBtn} ${styles.mcBtnSecondary}`} onClick={fetchAloft} disabled={aloftBusy}>
                  {aloftBusy ? 'Mengambil…' : 'Ambil Open-Meteo'}
                </button>
                <button type="button" className={`${styles.mcBtn} ${styles.mcBtnSecondary}`} onClick={useManualAloft}>
                  Profil manual
                </button>
              </div>
              {aloft && (
                <div className={styles.mcInfo}>
                  {aloft.provider === 'open-meteo' ? 'Weather data by Open-Meteo.com (CC BY 4.0) — ECMWF IFS 0,25°' : 'Profil manual pengguna'}
                  <br />
                  Rata-rata berbobot: <b>{aloft.meanSpeedKts.toFixed(1)} kt</b> dari {aloft.meanDirDeg.toFixed(0)}°
                  <br />
                  {aloft.notes.map((n, i) => <div key={i} style={{ fontSize: 10 }}>{n}</div>)}
                </div>
              )}
              {aloftErr && <div className={styles.mcErr}>Open-Meteo gagal: {aloftErr} — gunakan profil manual.</div>}
            </>
          ) : (
            <div className={styles.mcNote}>Hanya dipakai skenario udara (parachute/glide/crash). Peta angin lapisan atas BMKG (WRF/IFS/InaNWP) = tautan pembanding visual, bukan sumber hitungan.</div>
          )}

          <div className={styles.mcSectionTitle}>Jalankan</div>
          <div className={styles.mcRow}>
            <button type="button" className={styles.mcBtn} onClick={runSim} disabled={running || !timeWindow || !!timeWindow.fatal}>
              Hitung &amp; gambar di peta
            </button>
            {running && (
              <button type="button" className={`${styles.mcBtn} ${styles.mcBtnDanger}`} onClick={() => runnerRef.current?.cancel()}>
                Batal
              </button>
            )}
          </div>
          {running && (
            <>
              <div className={styles.mcProgressOuter}>
                <div className={styles.mcProgressInner} style={{ width: `${Math.round(progress * 100)}%` }} />
              </div>
              <div className={styles.mcNote}>{progressStage} {Math.round(progress * 100)}%</div>
            </>
          )}
          {runError && <div className={styles.mcErr}>{runError}</div>}
          <div className={styles.mcNote} style={{ marginTop: 8 }}>
            Atribusi: OpenStreetMap (peta) · {`Weather data by Open-Meteo.com`} (angin lapisan atas) · garis pantai Natural Earth 50 m — <b>perkiraan, TIDAK untuk navigasi/pelayaran</b> (sumber utama produksi: BIG geoservices.big.go.id). Halaman verifikasi leeway: <code>/montecarlo/verifikasi-leeway</code>.
          </div>
        </div>

        {/* ================= AREA UTAMA ================= */}
        <div className={styles.mcMain}>
          {/* Bilah waktu */}
          <div className={styles.mcTimeline}>
            {timeline && (
              <>
                <div className={styles.mcTimelineBar}>
                  {timeline.segs.map((s, i) => (
                    <div
                      key={i}
                      className={styles.mcTimelineSeg}
                      style={{ position: 'absolute', left: `${s.left}%`, width: `${s.width}%`, top: 0, bottom: 0, background: s.color }}
                    >
                      {s.label}
                    </div>
                  ))}
                  {coverage && coverage.gaps.map((g, i) => (
                    <div
                      key={`gap${i}`}
                      style={{
                        position: 'absolute',
                        left: `${timeline.pct(g[0])}%`,
                        width: `${Math.max(0.5, timeline.pct(g[1]) - timeline.pct(g[0]))}%`,
                        top: 0,
                        bottom: 0,
                        background:
                          'repeating-linear-gradient(45deg, rgba(220,38,38,0.85), rgba(220,38,38,0.85) 4px, rgba(252,165,165,0.85) 4px, rgba(252,165,165,0.85) 8px)',
                      }}
                      title="Bagian jendela TANPA cakupan data"
                    />
                  ))}
                </div>
                <div className={styles.mcTimelineLabels}>
                  <span>T_distress {fmtTw(timeline.t0)}</span>
                  <span>T_datum {fmtTw(timeline.t1)}</span>
                  <span>T_end {fmtTw(timeline.t2)}</span>
                </div>
              </>
            )}
          </div>

          {/* Peta */}
          <div className={styles.mcTimeline}>
            <div className={styles.mcRow}>
              <label className={styles.mcCheckbox}><input type="checkbox" checked={layers.showParticles} onChange={() => toggleLayer('showParticles')} /> Partikel ({layers.particleCount})</label>
              <input className={styles.mcInput} style={{ width: 70 }} value={layers.particleCount} onChange={(e) => setLayers((l) => ({ ...l, particleCount: Math.max(100, Math.min(20000, Number(e.target.value) || 2000)) }))} />
              <label className={styles.mcCheckbox}><input type="checkbox" checked={layers.showLevels} onChange={() => toggleLayer('showLevels')} /> Kontur 50/90/95</label>
              <label className={styles.mcCheckbox}><input type="checkbox" checked={layers.showTrack} onChange={() => toggleLayer('showTrack')} /> Lintasan pusat</label>
              <label className={styles.mcCheckbox} title="Vektor drift LKP → pusat sebaran (T_datum & per horizon) — hanya bila simulasi menghasilkan pergeseran; saat animasi Putar, vektor merah bergerak mengikuti waktu aktif">
                <input type="checkbox" checked={layers.showVectors} onChange={() => toggleLayer('showVectors')} /> Vektor drift
              </label>
              <label
                className={styles.mcCheckbox}
                title="Kotak search area: persegi bersekat terkecil yang memuat SEMUA partikel tiap saat (margin kecil) — pusat & orientasi mengikuti awan partikel (searah drift), sudut A→B→C→D searah jarum jam (A depan-kiri)"
              >
                <input type="checkbox" checked={layers.showSearchBox} onChange={() => toggleLayer('showSearchBox')} /> Kotak search area (A-D)
              </label>
              <label className={styles.mcCheckbox} title="Lokasi seluruh Kantor SAR (KANSAR) + Kantor Pusat Basarnas — data profil AusSAR (audit koordinat 44 lokasi)">
                <input type="checkbox" checked={layers.showOffices} onChange={() => toggleLayer('showOffices')} /> Kantor SAR ({'44'})
              </label>
              <label className={styles.mcCheckbox} title="Batas wilayah kerja 43 KANSAR — KMZ batas wilayah 9 Okt 2021 (referensi latihan)">
                <input type="checkbox" checked={layers.showKansar} onChange={() => toggleLayer('showKansar')} /> Batas wilayah KANSAR
              </label>
            </div>
          </div>
          <MCMap result={result} layers={layers} />

          {/* Hasil */}
          <div className={`${styles.mcPanel} ${styles.mcPanelResult}`}>
            {result ? (
              <>
                <div className={styles.mcSectionTitle}>Hasil (prediksi — bukan jaminan lokasi)</div>
                <table className={styles.mcTable}>
                  <thead>
                    <tr>
                      <th>Horizon</th>
                      <th>Waktu</th>
                      <th>Area snapshot (akhir horizon)</th>
                      <th>Area envelope (gabungan)</th>
                      <th>Pusat sebaran</th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.horizons.map((h) => (
                      <tr key={h.hours}>
                        <td>Hari {h.hours / 24} (+{h.hours} j)</td>
                        <td style={{ fontFamily: 'monospace', fontSize: 10 }}>{fmtBasarnas(h.t)}</td>
                        <td>
                          {h.snapshotAreaNm2.toFixed(0)} NM² / {h.snapshotAreaKm2.toFixed(0)} km²
                        </td>
                        <td>
                          {h.envelopeAreaNm2.toFixed(0)} NM² / {h.envelopeAreaKm2.toFixed(0)} km²
                        </td>
                        <td style={{ fontFamily: 'monospace', fontSize: 10 }}>
                          {fmtDms(h.centerLat, true)} {fmtDms(h.centerLon, false)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <div className={styles.mcLegend}>
                  <span><span className={styles.mcLegendSwatch} style={{ background: '#2563eb' }} />Hari 1</span>
                  <span><span className={styles.mcLegendSwatch} style={{ background: '#f59e0b' }} />Hari 2</span>
                  <span><span className={styles.mcLegendSwatch} style={{ background: '#dc2626' }} />Hari 3</span>
                  <span>garis penuh = snapshot · putus-putus = envelope · kontur abu = 50/90/95%</span>
                </div>
                <div className={styles.mcRow} style={{ marginTop: 8 }}>
                  <span className={styles.mcBadge}>Partikel: {result.params.particles}</span>
                  <span className={styles.mcBadge}>POC maks: {Math.max(...Array.from(result.pocGrid.poc)).toFixed(3)}</span>
                  <span className={`${result.strandedTotal > 0 ? styles.mcBadgeWarn : styles.mcBadgeOk}`}>
                    Stranded: {result.strandedTotal}
                  </span>
                  <span className={styles.mcBadge}>Seed: {result.params.seed} (reproduksibel)</span>
                  <span className={styles.mcBadge}>
                    Sumber: {result.params.sumber === 'manual' ? 'manual' : String(env?.meta.sumber_ringkas ?? 'BMKG')}
                  </span>
                </div>
                {result.warnings.length > 0 && (
                  <div className={styles.mcWarn}>
                    <b>Peringatan:</b>
                    <ul style={{ margin: '4px 0 0 16px' }}>
                      {result.warnings.map((w, i) => <li key={i}>{w}</li>)}
                    </ul>
                  </div>
                )}
                <details style={{ marginTop: 8 }}>
                  <summary className={styles.mcNote}>Asumsi &amp; rujukan IAMSAR yang dipakai ({result.assumptions.length})</summary>
                  <ul className={styles.mcNote} style={{ margin: '4px 0 0 16px' }}>
                    {result.assumptions.map((a, i) => <li key={i}>{a}</li>)}
                  </ul>
                </details>
                <div className={styles.mcRow} style={{ marginTop: 8 }}>
                  <button type="button" className={`${styles.mcBtn} ${styles.mcBtnSmall}`} onClick={() => download('montecarlo_area.geojson', buildGeoJson(result), 'application/geo+json')}>
                    Ekspor GeoJSON
                  </button>
                  <button type="button" className={`${styles.mcBtn} ${styles.mcBtnSmall}`} onClick={() => download('montecarlo_ringkasan.csv', buildCsv(result), 'text/csv')}>
                    Ekspor CSV
                  </button>
                  <button type="button" className={`${styles.mcBtn} ${styles.mcBtnSmall}`} onClick={() => download('montecarlo_laporan.txt', buildReport(result))}>
                    Laporan teks
                  </button>
                  {result.horizons.map((h) => h.hours).includes(24) && (
                    <button type="button" className={`${styles.mcBtn} ${styles.mcBtnSmall}`} onClick={() => exportSchemaPng(result, 24)}>
                      PNG Hari 1
                    </button>
                  )}
                  {result.horizons.map((h) => h.hours).includes(72) && (
                    <button type="button" className={`${styles.mcBtn} ${styles.mcBtnSmall}`} onClick={() => exportSchemaPng(result, 72)}>
                      PNG Hari 3
                    </button>
                  )}
                </div>
                <div className={styles.mcNote} style={{ marginTop: 6 }}>
                  PNG = skema proyeksi sendiri (garis pantai + kontur + legenda), bukan tangkapan peta Leaflet — dicatat di laporan.
                </div>
              </>
            ) : (
              <div className={styles.mcNote}>
                Isi datum, jam distress &amp; datum time (zona), jenis objek, dan horizon — lalu tekan <b>Hitung &amp; gambar di peta</b>. Data BMKG mengikuti jendela [T_distress, T_end] dengan baserun terbaru per dtime (lead terpendek); bagian tanpa cakupan ditandai merah dan tidak diisi diam-diam.
                <br />
                <br />
                Mode peta: partikel (subset default 2.000), heatmap POC, kontur 50/90/95%, lintasan pusat sebaran, animasi per jam dengan trail, rekam WebM, dan PNG per jam. Deterministik: seed sama → hasil &amp; animasi identik.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
