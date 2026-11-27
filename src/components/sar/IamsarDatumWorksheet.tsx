'use client';

/**
 * W1 — PANEL WORKSHEET DATUM MARINE IAMSAR (App. K-13) pada tab `ws1`
 * profil IAMSAR. Memasang engine 6C (computeMarineDatum, WGS-84 Vincenty)
 * ke UI — panel mandiri dengan state sendiri (pemisahan §5b: tidak membaca
 * atau mengubah state AusSAR apa pun; persist di localStorage namespace
 * `sar.iamsar.ws1.v1`).
 *
 * Provenance (6B): input terverifikasi memakai badge VERIFIED/APPROX per
 * kelompok, hasil engine = DERIVED; aturan hulu→hilir: pengesahan membuat
 * snapshot (tidak dimutasi), perubahan input sesudahnya → STALE.
 */

import { useEffect, useMemo, useState } from 'react';
import { ClipboardCheck, RotateCcw } from 'lucide-react';
import { computeMarineDatum } from '@/methods/iamsar/datum';
import {
  buildMarineDatumInput,
  formatDm,
  IAMSAR_WS1_CLEAN_INPUTS,
  ws1Staleness,
  type IamsarWs1Inputs,
  type Ws1Snapshot,
} from '@/lib/sar/iamsarWs1State';
import { IamsarEditionLine, ProvenanceBadge, StaleBadge } from './ProvenanceBadges';
import IamsarOriginalFormPanel from './IamsarOriginalFormPanel';
import { cn } from '@/lib/utils';

const STORAGE_KEY = 'sar.iamsar.ws1.v1';

interface PersistedState {
  inputs: IamsarWs1Inputs;
  snapshot: Ws1Snapshot | null;
}

// Fallback kondisi BERSIH (permintaan operator): angka '0', koordinat '-' —
// bukan lagi contoh kerja App. Q (IAMSAR_WS1_DEFAULTS khusus fixture uji).
function loadPersisted(): PersistedState {
  if (typeof window === 'undefined') return { inputs: IAMSAR_WS1_CLEAN_INPUTS, snapshot: null };
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { inputs: IAMSAR_WS1_CLEAN_INPUTS, snapshot: null };
    const parsed = JSON.parse(raw) as Partial<PersistedState>;
    if (!parsed || typeof parsed !== 'object' || !parsed.inputs) {
      return { inputs: IAMSAR_WS1_CLEAN_INPUTS, snapshot: null };
    }
    return { inputs: parsed.inputs, snapshot: parsed.snapshot ?? null };
  } catch {
    return { inputs: IAMSAR_WS1_CLEAN_INPUTS, snapshot: null };
  }
}

export default function IamsarDatumWorksheet() {
  const [{ inputs, snapshot }, setState] = useState<PersistedState>(loadPersisted);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ inputs, snapshot }));
      window.dispatchEvent(new CustomEvent('sar:iamsar-ws1-state-changed'));
    } catch {
      /* storage penuh / diblokir — panel tetap berjalan tanpa persist */
    }
  }, [inputs, snapshot]);

  const inputsKey = useMemo(() => JSON.stringify(inputs), [inputs]);
  const engineInput = useMemo(() => buildMarineDatumInput(inputs), [inputs]);
  const result = useMemo(
    () => (engineInput ? computeMarineDatum(engineInput) : null),
    [engineInput],
  );
  const staleness = ws1Staleness(snapshot, inputsKey);

  const set = (field: keyof IamsarWs1Inputs) => (value: string) =>
    setState((prev) => ({ ...prev, inputs: { ...prev.inputs, [field]: value } }));

  const inputCls = 'w-full rounded-md border border-slate-300 bg-white px-2 py-1 text-[10px] font-mono focus:border-emerald-500 focus:outline-none';

  const field = (label: string, key: keyof IamsarWs1Inputs, step = 'any') => (
    <label className="block">
      <span className="text-[10px] font-semibold text-slate-500">{label}</span>
      <input
        type="text"
        inputMode="decimal"
        step={step}
        value={inputs[key]}
        onChange={(e) => set(key)(e.target.value)}
        className={inputCls}
      />
    </label>
  );

  return (
    <div className="rounded-xl border border-slate-300 bg-white shadow-sm overflow-hidden" key="iamsar-ws1">
      {/* Banner identitas */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-3">
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-2.5 py-1 text-[10px] font-bold text-white">
            IAMSAR · WS 1
          </span>
          <span className="text-[10px] font-bold text-slate-800">
            Worksheet Datum Marine — App. K-13 (ASW/WC/TWC/LW → drift → datum)
          </span>
        </div>
        <IamsarEditionLine source="Vol II App. K-13" />
      </div>

      <div className="grid gap-3 p-4 lg:grid-cols-2">
        {/* INPUT */}
        <div className="space-y-3">
          <div className="rounded-lg border border-slate-200 bg-slate-50/60 px-3 py-2.5">
            <div className="flex items-center gap-1.5">
              <h3 className="text-[10px] font-extrabold uppercase tracking-wide text-slate-700">
                A–B — Posisi awal &amp; interval
              </h3>
              <ProvenanceBadge status="VERIFIED" source="App. K-13" />
            </div>
            <div className="mt-2 grid grid-cols-2 gap-2">
              {field('A.3 — LKP/EIP/PD lat', 'lat')}
              {field('A.3 — LKP/EIP/PD lng', 'lng')}
              {field('B.2 — interval drift (jam)', 'intervalHours')}
            </div>
            <p className="mt-1.5 text-[10px] text-slate-500">
              Koordinat WGS-84: terima desimal ("37.1667") atau derajat-menit ("37-10",
              "065-45W").
            </p>
          </div>

          <div className="rounded-lg border border-slate-200 bg-slate-50/60 px-3 py-2.5">
            <div className="flex items-center gap-1.5">
              <h3 className="text-[10px] font-extrabold uppercase tracking-wide text-slate-700">
                C–D — Sarana permukaan
              </h3>
              <ProvenanceBadge status="VERIFIED" source="ASW/TWC" />
            </div>
            <div className="mt-2 grid grid-cols-3 gap-2">
              {field('C.2 — ASWDVe (kts)', 'aswdVeKts')}
              {field('D.1 — TWC arah (°T)', 'twcDir')}
              {field('D.2 — TWC laju (kts)', 'twcSpeed')}
              {field('D.3 — TWCe (kts)', 'twcError')}
            </div>
          </div>

          <div className="rounded-lg border border-slate-200 bg-slate-50/60 px-3 py-2.5">
            <div className="flex items-center gap-1.5">
              <h3 className="text-[10px] font-extrabold uppercase tracking-wide text-slate-700">
                E — Leeway (kiri/kanan wajib eksplisit)
              </h3>
              <ProvenanceBadge status="APPROX" source="Figure N-2/N-3" />
            </div>
            <div className="mt-2 grid grid-cols-3 gap-2">
              {field('LW kiri arah (°T)', 'lwLeftDir')}
              {field('LW kiri laju (kts)', 'lwLeftSpeed')}
              {field('LW kanan arah (°T)', 'lwRightDir')}
              {field('LW kanan laju (kts)', 'lwRightSpeed')}
              {field('LWe (kts)', 'lwError')}
            </div>
            <p className="mt-1.5 text-[10px] text-slate-500">
              Sisi divergensi tidak ada default — SMC memilih arah kiri/kanan
              dari arah angin (Figure N-2/N-3, APPROX).
            </p>
          </div>

          <div className="rounded-lg border border-slate-200 bg-slate-50/60 px-3 py-2.5">
            <div className="flex items-center gap-1.5">
              <h3 className="text-[10px] font-extrabold uppercase tracking-wide text-slate-700">
                E-A/E-C — Fix error (X, Y)
              </h3>
              <ProvenanceBadge status="VERIFIED" source="N-1/N-2/N-3" />
            </div>
            <div className="mt-2 grid grid-cols-3 gap-2">
              {field('A.1 — fix error (NM)', 'fixErrorNm')}
              {field('A.4 — DR rate (%)', 'drRatePct')}
              {field('A.5 — jarak DR (NM)', 'drDistanceNm')}
              {field('C.1 — fix error unit (NM)', 'facilityFixErrorNm')}
            </div>
          </div>
        </div>

        {/* HASIL */}
        <div className="space-y-3">
          <div
            className={cn(
              'rounded-lg border px-3 py-2.5',
              staleness === 'stale' ? 'border-red-300 bg-red-50/60' : 'border-emerald-300 bg-emerald-50/60',
            )}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <h3 className="text-[10px] font-extrabold uppercase tracking-wide text-slate-700">
                  F–H — Hasil (live)
                </h3>
                <ProvenanceBadge status="DERIVED" source="engine 6C" />
                <StaleBadge state={staleness} />
              </div>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  disabled={!result}
                  onClick={() =>
                    result &&
                    setState((prev) => ({
                      ...prev,
                      snapshot: { inputsKey, result: JSON.stringify(result), at: Date.now() },
                    }))
                  }
                  title="Sahkan hasil saat ini sebagai snapshot — perubahan input sesudahnya menandai STALE"
                  className="flex items-center gap-1 text-[10px] font-bold bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white px-2 py-1 rounded transition-colors"
                >
                  <ClipboardCheck className="h-3 w-3" /> Sahkan snapshot
                </button>
                {snapshot && (
                  <button
                    type="button"
                    onClick={() => setState((prev) => ({ ...prev, snapshot: null }))}
                    title="Buang snapshot — kembali ke status fresh (hitung ulang live)"
                    className="flex items-center gap-1 text-[10px] font-bold bg-slate-600 hover:bg-slate-500 text-white px-2 py-1 rounded transition-colors"
                  >
                    <RotateCcw className="h-3 w-3" /> Hitung ulang
                  </button>
                )}
              </div>
            </div>

            {result ? (
              <div className="mt-2 space-y-1.5 text-[10px] text-slate-800">
                <div className="grid grid-cols-2 gap-1.5 font-mono">
                  <span>DVe (F.4)</span><span className="text-right">{result.dveKts.toFixed(3)} kts</span>
                  <span>Drift kiri (F.1–F.3)</span>
                  <span className="text-right">
                    {result.drift.left.dirDegT.toFixed(1)}°T · {result.drift.left.speedKts.toFixed(2)} kts · {result.drift.left.distNm.toFixed(2)} NM
                  </span>
                  <span>Drift kanan (F.1–F.3)</span>
                  <span className="text-right">
                    {result.drift.right.dirDegT.toFixed(1)}°T · {result.drift.right.speedKts.toFixed(2)} kts · {result.drift.right.distNm.toFixed(2)} NM
                  </span>
                  <span>X / Y (E-A.6 / E-C.5)</span>
                  <span className="text-right">{result.xNm.toFixed(2)} / {result.yNm.toFixed(2)} NM</span>
                  <span>De (E-B.3)</span><span className="text-right">{result.deNm.toFixed(2)} NM</span>
                  <span>E (worksheet E)</span><span className="text-right">{result.e.E.toFixed(2)} NM</span>
                  <span className="font-bold">Datum kiri (G.1)</span>
                  <span className="text-right font-bold">{formatDm(result.datumLeft.lat, 'lat')} {formatDm(result.datumLeft.lng, 'lng')}</span>
                  <span className="font-bold">Datum kanan (G.2)</span>
                  <span className="text-right font-bold">{formatDm(result.datumRight.lat, 'lat')} {formatDm(result.datumRight.lng, 'lng')}</span>
                  <span>DD (G.3)</span><span className="text-right">{result.ddNm.toFixed(2)} NM</span>
                  <span>SR = DD/E (H.3)</span>
                  <span className="text-right">{result.sr === null ? '—' : result.sr.toFixed(2)}</span>
                </div>
                <p className="text-[10px] text-slate-500">
                  Geodesi WGS-84 (Vincenty) — beda kecil vs kertas App. Q adalah perilaku
                  yang disengaja (engine presisi penuh, tanpa pembulatan antar-langkah;
                  contoh default = golden App. Q-2 → datum kiri 37-48.7N 065-26.3W).
                </p>
                {snapshot && staleness === 'snapshot' && (
                  <p className="text-[10px] text-emerald-700">
                    Snapshot disahkan {new Date(snapshot.at).toLocaleString()} — tersimpan
                    sebagai salinan, tidak dimutasi oleh perubahan input.
                  </p>
                )}
                {staleness === 'stale' && (
                  <p className="text-[10px] text-red-700">
                    Input hulu berubah setelah snapshot — hasil di atas live, snapshot
                    lama tidak dimutasi; sahkan ulang setelah verifikasi.
                  </p>
                )}
              </div>
            ) : (
              <p className="mt-2 text-[10px] text-red-700">
                Ada input yang tidak valid — perbaiki nilai pada kartu kiri (koordinat,
                angka negatif tak diharapkan pada interval/kecepatan).
              </p>
            )}
          </div>

          <div className="rounded-lg border border-sky-200 bg-sky-50/70 px-3 py-2.5 text-[10px] leading-relaxed text-slate-600">
            <b className="text-slate-800">Catatan penggunaan:</b> panel ini memasang engine
            6C penuh (X = A.1+A.4×A.5, DVe = √(ASWDVe²+TWCe²+LWe²), De = interval×DVe,
            E = √(X²+De²+Y²), drift kiri/kanan → datum WGS-84, DD, SR). Lanjutan rantai
            (sweep width, alokasi, pola) menyusul pada sub-wiring berikutnya (W2+).
            State panel mandiri (localStorage <code className="font-mono">sar.iamsar.ws1.v1</code>) —
            tidak menyentuh lembar kerja AusSAR.
          </div>
        </div>
      </div>

      {/* FORM ASLI IAMSAR — halaman PDF asli App. K-13/K-14 dari R2 (bukan replika),
          pemetaan lewat iamsarProfile.reference.worksheetRefs → registry (pdf:a-b) */}
      <div className="border-t border-slate-200 p-4">
        <IamsarOriginalFormPanel wsId="ws1" />
      </div>
    </div>
  );
}
