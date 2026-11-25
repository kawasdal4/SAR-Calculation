'use client';

/**
 * MC CASE MANAGER — jalur Save/Load Case khusus layar Monte Carlo.
 *
 * Paritas perilaku dengan CaseManager (profil AusSAR/IAMSAR), dengan
 * penambahan PEMISAHAN AKUN: setiap akun hanya melihat & memuat kasus
 * miliknya sendiri (difilter server-side berdasarkan sesi; profil kasus
 * 'montecarlo'). Muatan kasus = snapshot seluruh input layar MC + data
 * lingkungan (env) + angin lapisan atas (aloft) yang sudah diambil —
 * dibangun/dipulihkan oleh MonteCarloScreen lewat prop buildState/applyState.
 */

import { useState, useEffect, useCallback } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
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
import { Save, FolderOpen, Trash2, Download, Loader2, Search } from 'lucide-react';
import { toast } from 'sonner';
import { filterSarCases } from '@/lib/sar/stateSync';

import styles from '../styles/montecarlo.module.css';

export interface McCaseSummary {
  id: string;
  title: string;
  caseNumber: string | null;
  searchObject: string | null;
  phase: string;
  notes?: string | null;
  /** PEMISAHAN AKUN: kosong = kasus arsip lama (sebelum fitur per-akun). */
  owner?: string | null;
  createdAt: string;
  updatedAt: string;
}

/** Ambil pesan error server dari respons non-OK: body {error} bila JSON,
 *  selain itu status HTTP — supaya toast menampilkan PENYEBAB bukan cuma
 *  "HTTP 500". */
async function responseError(res: Response): Promise<string> {
  try {
    const data = await res.json();
    if (data?.error) return String(data.error);
  } catch {
    /* body bukan JSON — pakai status */
  }
  return `HTTP ${res.status}`;
}

interface McStatePayload {
  title?: string;
  caseNumber?: string;
  searchObject?: string;
  phase?: string;
  notes?: string;
  state: Record<string, unknown>;
}

interface McCaseManagerProps {
  /** Bangun snapshot state Monte Carlo saat ini (input + env + aloft). */
  buildState: () => McStatePayload | null;
  /** Pulihkan snapshot ke layar Monte Carlo. False = ditolak (toast sendiri). */
  applyState: (state: Record<string, unknown>) => boolean;
}

export default function McCaseManager({ buildState, applyState }: McCaseManagerProps) {
  const [saveOpen, setSaveOpen] = useState(false);
  const [loadOpen, setLoadOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [caseNumber, setCaseNumber] = useState('');
  const [searchObject, setSearchObject] = useState('');
  const [phase, setPhase] = useState('DISTRESS');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [cases, setCases] = useState<McCaseSummary[]>([]);
  const [loadingList, setLoadingList] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<McCaseSummary | null>(null);
  const [loadTarget, setLoadTarget] = useState<McCaseSummary | null>(null);
  // Pencarian kasus tersimpan (judul, nomor kasus, objek pencarian, notes, fase).
  const [caseSearch, setCaseSearch] = useState('');
  const filteredCases = filterSarCases(cases, caseSearch);

  const fetchCases = useCallback(async () => {
    setLoadingList(true);
    try {
      // Server sudah memfilter per akun sesi (PEMISAHAN AKUN) + profil
      // montecarlo — daftar ini murni kasus milik akun sendiri.
      const res = await fetch('/api/sar-cases?profile=montecarlo', { cache: 'no-store' });
      if (!res.ok) throw new Error(await responseError(res));
      const data = await res.json();
      setCases(data.cases ?? []);
    } catch (e) {
      toast.error('Gagal memuat daftar kasus', { description: (e as Error).message });
    } finally {
      setLoadingList(false);
    }
  }, []);

  // Refresh case list whenever load dialog opens
  useEffect(() => {
    if (loadOpen) void fetchCases();
  }, [loadOpen, fetchCases]);

  const handleSave = async () => {
    if (!title.trim()) {
      toast.error('Judul kasus wajib diisi');
      return;
    }
    setSaving(true);
    try {
      const payload = buildState();
      if (!payload) {
        toast.error('Tidak ada state untuk disimpan');
        return;
      }
      const res = await fetch('/api/sar-cases', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: title.trim(),
          caseNumber: caseNumber.trim() || null,
          searchObject: searchObject.trim() || null,
          phase,
          // Profil kasus = montecarlo — terpisah dari AusSAR/IAMSAR.
          profile: 'montecarlo',
          notes: notes.trim() || null,
          state: payload.state,
        }),
      });
      if (!res.ok) throw new Error(await responseError(res));
      toast.success(`Kasus "${title.trim()}" tersimpan`);
      setSaveOpen(false);
      setTitle('');
      setCaseNumber('');
      setSearchObject('');
      setNotes('');
    } catch (e) {
      toast.error('Simpan gagal', { description: (e as Error).message });
    } finally {
      setSaving(false);
    }
  };

  const handleLoad = async (id: string) => {
    try {
      const res = await fetch(`/api/sar-cases/${id}`, { cache: 'no-store' });
      if (!res.ok) throw new Error(await responseError(res));
      const data = await res.json();
      const state =
        typeof data.case.state === 'string'
          ? JSON.parse(data.case.state)
          : data.case.state;
      // Guard profil: kasus Monte Carlo hanya dimuat di layar Monte Carlo.
      if (data.case.profile && data.case.profile !== 'montecarlo') {
        toast.error(`Kasus "${data.case.title}" milik profil ${String(data.case.profile).toUpperCase()} — buka lewat profil tersebut.`);
        return;
      }
      if (!applyState(state)) return;
      toast.success(`Kasus "${data.case.title}" dimuat`);
      setLoadOpen(false);
      setLoadTarget(null);
    } catch (e) {
      toast.error('Buka kasus gagal', { description: (e as Error).message });
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      const res = await fetch(`/api/sar-cases/${deleteTarget.id}`, {
        method: 'DELETE',
      });
      if (!res.ok) throw new Error(await responseError(res));
      toast.success(`"${deleteTarget.title}" dihapus`);
      setCases((prev) => prev.filter((c) => c.id !== deleteTarget.id));
    } catch (e) {
      toast.error('Hapus gagal', { description: (e as Error).message });
    } finally {
      setDeleteTarget(null);
    }
  };

  return (
    <div className="flex items-center gap-2">
      {/* Save dialog */}
      <Dialog open={saveOpen} onOpenChange={setSaveOpen}>
        <DialogTrigger asChild>
          <button
            type="button"
            title="Simpan input Monte Carlo sebagai kasus milik akun ini"
            className={`${styles.mcBtn} ${styles.mcBtnSecondary}`}
          >
            Simpan Kasus
          </button>
        </DialogTrigger>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Simpan Kasus — Monte Carlo</DialogTitle>
            <DialogDescription>
              Snapshot seluruh input simulasi + data cuaca/arus yang sudah diambil disimpan
              sebagai kasus. Kasus hanya tampil pada <b>akun ini</b> dan hanya di layar
              Monte Carlo (terpisah dari profil AusSAR/IAMSAR).
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div>
              <Label htmlFor="mc-title" className="text-xs">Judul Kasus *</Label>
              <Input
                id="mc-title"
                value={title}
                suppressHydrationWarning onChange={(e) => setTitle(e.target.value)}
                placeholder="cth. Latihan M/V NEVERSEEN — Laut Jawa (MC)"
                className="mt-1"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label htmlFor="mc-case-number" className="text-xs">Nomor Kasus</Label>
                <Input
                  id="mc-case-number"
                  value={caseNumber}
                  suppressHydrationWarning onChange={(e) => setCaseNumber(e.target.value)}
                  placeholder="RCC-2026-0142"
                  className="mt-1"
                />
              </div>
              <div>
                <Label className="text-xs">Fase Darurat</Label>
                <Select value={phase} onValueChange={setPhase}>
                  <SelectTrigger className="mt-1 h-9">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="UNCERTAINTY">Uncertainty</SelectItem>
                    <SelectItem value="ALERT">Alert</SelectItem>
                    <SelectItem value="DISTRESS">Distress</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div>
              <Label htmlFor="mc-search-object" className="text-xs">Objek Pencarian</Label>
              <Input
                id="mc-search-object"
                value={searchObject}
                suppressHydrationWarning onChange={(e) => setSearchObject(e.target.value)}
                placeholder="cth. rakit penolong 6 orang warna oranye"
                className="mt-1"
              />
            </div>
            <div>
              <Label htmlFor="mc-notes" className="text-xs">Catatan (opsional)</Label>
              <textarea
                id="mc-notes"
                value={notes}
                suppressHydrationWarning
                spellCheck={false}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Komentar SMC, cuaca, pertimbangan lalu lintas kapal…"
                rows={3}
                className="mt-1 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setSaveOpen(false)} disabled={saving}>
              Batal
            </Button>
            <Button onClick={handleSave} disabled={saving || !title.trim()}>
              {saving ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : <Save className="h-4 w-4 mr-1" />}
              Simpan Kasus
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Load dialog */}
      <Dialog open={loadOpen} onOpenChange={setLoadOpen}>
        <DialogTrigger asChild>
          <button
            type="button"
            title="Buka kasus Monte Carlo milik akun ini"
            className={`${styles.mcBtn} ${styles.mcBtnSecondary}`}
          >
            Buka Kasus
          </button>
        </DialogTrigger>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Buka Kasus — Monte Carlo</DialogTitle>
            <DialogDescription>
              Pilih kasus Monte Carlo milik akun ini. Memuat kasus akan menimpa seluruh input
              layar saat ini.
            </DialogDescription>
          </DialogHeader>
          {/* Pencarian kasus */}
          <div className="relative">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
            <Input
              value={caseSearch}
              suppressHydrationWarning
              onChange={(e) => setCaseSearch(e.target.value)}
              placeholder="Cari kasus… (judul, nomor kasus, objek pencarian, catatan)"
              className="pl-8 h-9"
            />
          </div>
          {!loadingList && cases.length > 0 && (
            <div className="text-[11px] text-slate-500 -mt-1">
              {filteredCases.length} dari {cases.length} kasus
            </div>
          )}
          <div className="max-h-[60vh] overflow-y-auto -mx-1 px-1">
            {loadingList ? (
              <div className="flex items-center justify-center py-8 text-slate-500 text-sm">
                <Loader2 className="h-4 w-4 mr-2 animate-spin" /> Memuat…
              </div>
            ) : cases.length === 0 ? (
              <div className="text-center py-8 text-slate-500 text-sm">
                Belum ada kasus Monte Carlo tersimpan untuk akun ini. Klik{' '}
                <span className="font-semibold">Simpan Kasus</span> untuk membuat satu.
              </div>
            ) : filteredCases.length === 0 ? (
              <div className="text-center py-8 text-slate-500 text-sm">
                Tidak ada kasus yang cocok dengan <span className="font-semibold">&quot;{caseSearch.trim()}&quot;</span>.
              </div>
            ) : (
              <ul className="space-y-1.5">
                {filteredCases.map((c) => (
                  <li
                    key={c.id}
                    className="flex items-center justify-between gap-2 p-2 rounded-md border border-slate-200 bg-white hover:bg-slate-50"
                  >
                    <button
                      type="button"
                      onClick={() => setLoadTarget(c)}
                      className="flex-1 text-left min-w-0"
                    >
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-medium text-slate-800 truncate">{c.title}</span>
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                          {c.phase}
                        </span>
                        {!c.owner && (
                          <span
                            className="text-[10px] px-1.5 py-0.5 rounded bg-amber-100 text-amber-700"
                            title="Kasus arsip lama (sebelum pemisahan akun)"
                          >
                            arsip lama
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-500 truncate">
                        {c.caseNumber ? `${c.caseNumber} · ` : ''}
                        {c.searchObject ?? 'Tanpa objek pencarian'} ·{' '}
                        {new Date(c.updatedAt).toLocaleString('id-ID')}
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(c)}
                      className="text-slate-400 hover:text-red-500 p-1"
                      aria-label={`Hapus ${c.title}`}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* Load confirm */}
      <AlertDialog open={!!loadTarget} onOpenChange={(open) => !open && setLoadTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Muat kasus ini?</AlertDialogTitle>
            <AlertDialogDescription>
              Seluruh input Monte Carlo (datum, waktu, skenario, parameter, data cuaca/arus
              tersimpan) akan diganti dengan isi kasus{' '}
              <span className="font-semibold text-slate-700">{loadTarget?.title}</span>.
              Perubahan yang belum disimpan akan hilang.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Batal</AlertDialogCancel>
            <AlertDialogAction onClick={() => loadTarget && handleLoad(loadTarget.id)}>
              <Download className="h-4 w-4 mr-1" /> Muat Kasus
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Delete confirm */}
      <AlertDialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Hapus kasus ini?</AlertDialogTitle>
            <AlertDialogDescription>
              Hapus permanen <span className="font-semibold text-slate-700">{deleteTarget?.title}</span>?
              Tindakan ini tidak dapat dibatalkan.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Batal</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              className="bg-red-600 hover:bg-red-700 focus:ring-red-600"
            >
              <Trash2 className="h-4 w-4 mr-1" /> Hapus
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
