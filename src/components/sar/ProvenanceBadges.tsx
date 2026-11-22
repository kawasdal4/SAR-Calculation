'use client';

/**
 * 6B — Komponen label provenance & badge stale (dasar generik bersama,
 * hanya IAMSAR). Logika/meta ada di src/lib/sar/iamsarProvenance.ts (murni,
 * teruji bun test); komponen ini hanya merender + gerbang profil.
 *
 * Pemakaian pada panel worksheet IAMSAR (wiring UI menyusul):
 *   <ProvenanceBadge profileId={profile.id} status="VERIFIED" source="Tabel N-4" />
 *   <StaleBadge profileId={profile.id} state={snapshot ? 'snapshot' : staleness} />
 */

import { BadgeCheck, RefreshCw, ShieldCheck, TriangleAlert } from 'lucide-react';
import type { ProfileId } from '@/methods/profile';
import {
  IAMSAR_EDITION_LABEL,
  provenanceBadgeMeta,
  showIamsarProvenance,
  staleBadgeMeta,
  type ProvenanceStatus,
  type StaleState,
} from '@/lib/sar/iamsarProvenance';
import { cn } from '@/lib/utils';

interface ProvenanceBadgeProps {
  /** Gerbang profil: hanya 'iamsar' yang merender; aussar → null. */
  profileId?: ProfileId;
  status: ProvenanceStatus;
  /** Nama sumber kecil (mis. 'Tabel N-4', 'Figure N-10', 'App. K-13'). */
  source?: string;
  className?: string;
}

export function ProvenanceBadge({ profileId, status, source, className }: ProvenanceBadgeProps) {
  if (profileId !== undefined && !showIamsarProvenance(profileId)) return null;
  const meta = provenanceBadgeMeta(status);
  return (
    <span
      title={meta.tooltip}
      className={cn(
        'inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide',
        meta.className,
        className,
      )}
    >
      {status === 'VERIFIED' ? <BadgeCheck className="h-3 w-3" /> : <TriangleAlert className="h-3 w-3" />}
      {meta.label}
      {source && <span className="font-medium normal-case tracking-normal opacity-80">· {source}</span>}
    </span>
  );
}

interface StaleBadgeProps {
  profileId?: ProfileId;
  state: StaleState;
  className?: string;
}

export function StaleBadge({ profileId, state, className }: StaleBadgeProps) {
  if (profileId !== undefined && !showIamsarProvenance(profileId)) return null;
  const meta = staleBadgeMeta(state);
  if (!meta) return null; // fresh → worksheet bersih, tanpa badge
  return (
    <span
      title={meta.tooltip}
      className={cn(
        'inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide',
        meta.className,
        className,
      )}
    >
      {state === 'stale' ? <RefreshCw className="h-3 w-3" /> : <ShieldCheck className="h-3 w-3" />}
      {meta.label}
    </span>
  );
}

/** Baris provenance statis untuk header/keluaran (edisi + legenda status). */
export function IamsarEditionLine({ source, className }: { source: string; className?: string }) {
  return (
    <span className={cn('inline-flex flex-wrap items-center gap-1.5 text-[11px] text-slate-600', className)}>
      <ProvenanceBadge status="VERIFIED" source={source} />
      <span className="text-slate-400">·</span>
      <span>{IAMSAR_EDITION_LABEL}</span>
    </span>
  );
}

export default ProvenanceBadge;
