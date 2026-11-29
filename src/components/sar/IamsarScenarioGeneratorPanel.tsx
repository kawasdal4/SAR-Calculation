'use client';

/**
 * GENERATOR SOAL PANEL (profil IAMSAR) — UI generator soal versi IAMSAR,
 * deterministik ber-seed (tanpa LLM), TRIGGER oleh toggle profil: hanya
 * dirender di dispatcher IamsarTabPanel (bar tab IAMSAR, grup Komando).
 *
 * Alur:
 *  1. Parameter (seed, skenario marine/aero/ground, kesulitan, interval
 *     datum, gaya naskah) → POST /api/iamsar-case-generator.
 *  2. Pratinjau naskah soal + kelengkapan data (ok / lookup buku / engine)
 *     + peringatan.
 *  3. "Terapkan ke Worksheet IAMSAR" — rencana isian per form (storeKey
 *     registry) divalidasi parseIamsarFieldsArgs lalu dialirkan lewat BRIDGE
 *     IAMSAR (emitIamsarAiFieldUpdate) ke form asli; nilai bertanda
 *     provenance 'diisi asisten' — suntingan manual di sheet menggantinya.
 *
 * Pemisahan profil §5b: panel ini TIDAK menyentuh state/route AusSAR.
 */

import { useCallback, useMemo, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { CheckCircle2, ClipboardCopy, Cog, Loader2, AlertTriangle, Sparkles, Table2 } from 'lucide-react';
import { parseIamsarFieldsArgs } from '@/lib/ai/tools/iamsarFields';
import { emitIamsarAiFieldUpdate } from '@/lib/sar/iamsarAiBridge';
import {
  mergeIamsarAssetAllocCase,
  writeIamsarAssetAllocPersist,
  type IamsarAssetAllocDomain,
} from '@/lib/sar/iamsarAssetAllocStore';
import {
  IAMSAR_SCENARIO_TYPES,
  IAMSAR_SCENARIO_LABELS,
  IAMSAR_GEN_STYLES,
  IAMSAR_GEN_STYLE_LABELS,
  IAMSAR_GEN_DIFFICULTIES,
  type IamsarCompletenessRow,
  type IamsarGeneratedCase,
  type IamsarGenStyle,
  type IamsarPlanEntry,
} from '@/lib/sar/iamsarCaseGenerator';

interface GenResponse {
  case: IamsarGeneratedCase;
  naskah: { style: IamsarGenStyle; text: string };
  applyPlan: IamsarPlanEntry[];
  completeness: IamsarCompletenessRow[];
  warnings: string[];
  resolvedKnobs: Record<string, unknown>;
  params: Record<string, unknown>;
}

const STATUS_META: Record<IamsarCompletenessRow['status'], { label: string; cls: string }> = {
  ok: { label: 'data soal', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  lookup: { label: 'baca tabel/figure', cls: 'bg-amber-50 text-amber-700 border-amber-200' },
  engine: { label: 'hitung engine', cls: 'bg-sky-50 text-sky-700 border-sky-200' },
  na: { label: 'tidak berlaku', cls: 'bg-slate-100 text-slate-600 border-slate-200' },
};

export default function IamsarScenarioGeneratorPanel() {
  const [seed, setSeed] = useState('iamsar-2026');
  const [scenarioType, setScenarioType] = useState<string>('marine');
  const [difficulty, setDifficulty] = useState<string>('sedang');
  const [datumIntervalH, setDatumIntervalH] = useState<string>('15');
  const [style, setStyle] = useState<string>('ujian');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<GenResponse | null>(null);
  const [copied, setCopied] = useState(false);
  const [applyMsg, setApplyMsg] = useState<string | null>(null);
  const [openForm, setOpenForm] = useState<string | null>(null);

  const generate = useCallback(async () => {
    setLoading(true);
    setError(null);
    setApplyMsg(null);
    try {
      const res = await fetch('/api/iamsar-case-generator', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          seed,
          scenarioType,
          difficulty,
          datumIntervalH: Number(datumIntervalH),
          style,
        }),
      });
      const json = (await res.json()) as GenResponse & { error?: string };
      if (!res.ok || json.error) throw new Error(json.error || `HTTP ${res.status}`);
      setResult(json);
    } catch (e) {
      setError((e as Error).message);
      setResult(null);
    } finally {
      setLoading(false);
    }
  }, [seed, scenarioType, difficulty, datumIntervalH, style]);

  const randomSeed = useCallback(() => {
    setSeed(`iamsar-${Math.random().toString(36).slice(2, 8)}`);
  }, []);

  const copyNaskah = useCallback(() => {
    if (!result) return;
    void navigator.clipboard?.writeText(result.naskah.text);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  }, [result]);

  const planTotalFields = useMemo(
    () => (result ? result.applyPlan.reduce((s, p) => s + Object.keys(p.values).length, 0) : 0),
    [result],
  );

  /** Terapkan plan → form asli IAMSAR via bridge (validasi registry per form). */
  const applyPlan = useCallback(() => {
    if (!result) return;
    const failed: string[] = [];
    let appliedForms = 0;
    let appliedFields = 0;
    for (const entry of result.applyPlan) {
      const parsed = parseIamsarFieldsArgs({ formId: entry.formId, values: entry.values });
      if (!parsed.ok) {
        failed.push(`${entry.formId}: ${parsed.errors[0] ?? 'argumen tidak valid'}`);
        continue;
      }
      emitIamsarAiFieldUpdate({ formId: parsed.applied.formId, values: parsed.applied.values });
      appliedForms += 1;
      appliedFields += Object.keys(parsed.applied.values).length;
    }
    // KOMPOSISI SRU SOAL → ALOKASI ASET (permintaan operator "semua harus
    // berjalan otomatis"): setiap SRU di soal menjadi lembar Alokasi Aset
    // (1 alut = 1 lembar) DENGAN data bank — kecepatan cari, endurance, dan
    // pangkalan asal — sehingga kartu WS2 tidak macet "search speed not
    // available" dan rantai WS2 → Zta → EA jalan tanpa ketikan operator.
    // Lembar dicocokkan per nama (upsert, tanpa duplikat); kecepatan transit
    // kosong tidak menimpa nilai lembar yang sudah ada.
    let appliedSru = 0;
    for (const sru of result.case.sru) {
      try {
        const domain = sru.domain as IamsarAssetAllocDomain;
        const { persist } = mergeIamsarAssetAllocCase(domain, {
          sruName: sru.type,
          sruType: sru.sruType,
          homeBaseName: sru.baseName,
          homeBaseLat: sru.baseLat,
          homeBaseLng: sru.baseLng,
          searchSpeedKts: sru.speedKts,
          // Soal IAMSAR umumnya menyebut SATU kecepatan alut — dipakai juga
          // sebagai V transit awal (seed sistem, planner menimpa di lembar);
          // tanpa ini Tr Go/ETA/OSE tidak dapat dihitung (V transit kosong).
          transitSpeedKts: sru.speedKts,
          enduranceHours: sru.enduranceH,
        }, { lat: sru.baseLat ?? 0, lng: sru.baseLng ?? 0 });
        writeIamsarAssetAllocPersist(domain, persist);
        appliedSru += 1;
      } catch (e) {
        failed.push(`alokasi aset (${sru.type}): ${(e as Error).message}`);
      }
    }
    setApplyMsg(
      failed.length === 0
        ? `Plan diterapkan: ${appliedForms} form, ${appliedFields} field${appliedSru > 0 ? `, ${appliedSru} lembar Alokasi Aset` : ''} — nilai bertanda "diisi asisten" di toolbar form; sunting manual menggantinya.`
        : `Sebagian gagal: ${failed.join(' · ')}`,
    );
  }, [result]);

  return (
    <Card data-sar-component="iamsar-scenario-generator">
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-base">
          <Sparkles className="h-4 w-4 text-violet-500" /> Generator Soal — Profil IAMSAR
          <Badge variant="outline" className="text-[10px]">deterministik ber-seed · tanpa LLM</Badge>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Parameter */}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div className="space-y-1">
            <Label className="text-xs">Seed</Label>
            <div className="flex gap-1.5">
              <Input value={seed} onChange={(e) => setSeed(e.target.value)} className="h-8 text-xs font-mono" />
              <Button type="button" variant="outline" size="sm" className="h-8 px-2 text-xs" onClick={randomSeed} title="Seed acak">
                <Cog className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Skenario</Label>
            <Select value={scenarioType} onValueChange={setScenarioType}>
              <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>
                {IAMSAR_SCENARIO_TYPES.map((s) => (
                  <SelectItem key={s} value={s} className="text-xs">{IAMSAR_SCENARIO_LABELS[s]}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Kesulitan</Label>
            <Select value={difficulty} onValueChange={setDifficulty}>
              <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>
                {IAMSAR_GEN_DIFFICULTIES.map((d) => (
                  <SelectItem key={d} value={d} className="text-xs capitalize">{d}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Drift interval</Label>
            <Select value={datumIntervalH} onValueChange={setDatumIntervalH}>
              <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>
                {['6', '12', '15', '18', '24'].map((h) => (
                  <SelectItem key={h} value={h} className="text-xs">{h} jam</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Gaya naskah</Label>
            <Select value={style} onValueChange={setStyle}>
              <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>
                {IAMSAR_GEN_STYLES.map((s) => (
                  <SelectItem key={s} value={s} className="text-xs">{IAMSAR_GEN_STYLE_LABELS[s]}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" onClick={generate} disabled={loading} className="h-8 text-xs bg-violet-700 hover:bg-violet-600">
            {loading ? <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" /> : <Sparkles className="h-3.5 w-3.5 mr-1" />}
            Generate Soal
          </Button>
          {result && (
            <>
              <Button type="button" variant="outline" className="h-8 text-xs" onClick={copyNaskah}>
                {copied ? <CheckCircle2 className="h-3.5 w-3.5 mr-1 text-emerald-600" /> : <ClipboardCopy className="h-3.5 w-3.5 mr-1" />}
                Salin soal
              </Button>
              {result.applyPlan.length > 0 && (
                <Button type="button" onClick={applyPlan} className="h-8 text-xs bg-sky-700 hover:bg-sky-600">
                  <Table2 className="h-3.5 w-3.5 mr-1" /> Terapkan ke Worksheet IAMSAR ({planTotalFields} field)
                </Button>
              )}
            </>
          )}
        </div>

        {error && (
          <div className="flex items-center gap-1.5 rounded-md border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs text-red-700">
            <AlertTriangle className="h-3.5 w-3.5" /> {error}
          </div>
        )}
        {applyMsg && (
          <div className="rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs text-emerald-800">{applyMsg}</div>
        )}
        {result?.warnings.map((w, i) => (
          <div key={i} className="flex items-start gap-1.5 rounded-md border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-xs text-amber-800">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {w}
          </div>
        ))}

        {result && (
          <>
            {/* Naskah */}
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
              <div className="mb-1.5 flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Naskah soal — gaya {IAMSAR_GEN_STYLE_LABELS[result.naskah.style]}
                </span>
                <span className="text-[10px] text-slate-400">
                  {result.case.params.scenarioType} · seed {result.case.params.seed} · kasus {result.case.params.incidentDateISO}
                </span>
              </div>
              <pre className="max-h-72 overflow-auto whitespace-pre-wrap font-mono text-[11px] leading-relaxed text-slate-800">{result.naskah.text}</pre>
            </div>

            {/* Kelengkapan data */}
            <div className="rounded-lg border border-slate-200">
              <div className="border-b border-slate-200 px-3 py-2 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Kelengkapan data untuk dihitung versi IAMSAR
              </div>
              <ul className="divide-y divide-slate-100">
                {result.completeness.map((row, i) => {
                  const meta = STATUS_META[row.status];
                  return (
                    <li key={i} className="flex flex-wrap items-center gap-2 px-3 py-1.5 text-xs">
                      <span className={`inline-flex rounded border px-1.5 py-0.5 text-[10px] font-semibold ${meta.cls}`}>{meta.label}</span>
                      <span className="font-medium text-slate-800">{row.label}</span>
                      <span className="text-slate-500">— {row.detail}</span>
                    </li>
                  );
                })}
              </ul>
            </div>

            {/* Rencana isian worksheet */}
            {result.applyPlan.length > 0 && (
              <div className="rounded-lg border border-slate-200">
                <div className="border-b border-slate-200 px-3 py-2 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Rencana isian worksheet (storeKey registry — form asli)
                </div>
                <ul className="divide-y divide-slate-100">
                  {result.applyPlan.map((p) => (
                    <li key={p.formId} className="px-3 py-2 text-xs">
                      <button
                        type="button"
                        onClick={() => setOpenForm(openForm === p.formId ? null : p.formId)}
                        className="flex w-full items-center justify-between text-left"
                      >
                        <span className="font-semibold text-slate-800">{p.formId}</span>
                        <span className="text-slate-500">{Object.keys(p.values).length} field {openForm === p.formId ? '▾' : '▸'}</span>
                      </button>
                      {p.note && <p className="mt-1 text-[10px] text-amber-700">{p.note}</p>}
                      {openForm === p.formId && (
                        <div className="mt-1.5 max-h-48 overflow-auto rounded border border-slate-100 bg-white">
                          <table className="w-full text-left font-mono text-[10px]">
                            <tbody>
                              {Object.entries(p.values).map(([k, v]) => (
                                <tr key={k} className="border-b border-slate-50">
                                  <td className="px-2 py-0.5 text-slate-500">{k}</td>
                                  <td className="px-2 py-0.5 font-semibold text-slate-800">{v || '(kosong)'}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}
