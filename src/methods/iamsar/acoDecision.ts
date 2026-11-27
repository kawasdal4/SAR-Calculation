/**
 * ACO DECISION STATUS — keputusan eksplisit penunjukan Aircraft Coordinator.
 *
 * Koreksi terarah (master prompt §6): keputusan ACO sebelumnya hanya tersirat
 * dari field teks `aco` + audit trail — field kosong bisa tertafsir "tidak
 * perlu ACO". Modul ini menyediakan status keputusan EKSPLISIT:
 *
 *   pending-assessment : penilaian kebutuhan ACO belum dilakukan / data kurang.
 *   required           : sistem mendeteksi beberapa aircraft beroperasi
 *                        berdekatan → ACO should be assigned (IAMSAR Ch 5
 *                        §5.10.11) — wajib ditindaklanjuti SMC.
 *   appointed          : ACO ditunjuk dengan identitas + saluran komunikasi.
 *   not-appointed      : keputusan eksplisit TIDAK menunjuk ACO — wajib alasan,
 *                        dasar pertimbangan, pihak pengambil keputusan, waktu;
 *                        bila proximity terdeteksi → Needs SMC Review.
 *
 * DETEKSI (tanpa threshold dikarang): jumlah aircraft, adjacency sub-area
 * (True Shared Boundary / Near Adjacent ≤ toleransi kandidat aplikasi),
 * overlap area (potensi konflik lintasan), waktu operasi yang tumpang tindih
 * (commenceTime identik). Semua bukti dicatat sebagai detectionReasons.
 *
 * AUDIT TRAIL: append-only — setiap perubahan status mencatat status sebelum,
 * status sesudah, pengguna, timestamp, dan alasan. Riwayat tidak pernah dihapus.
 */

import type { IamsarMultiUnit } from './multiUnit';
import { assetSearchAreaPolygon } from './multiUnit';
import { classifySharedBoundary } from './sharedBoundary';

export type IamsarAcoDecisionStatus = 'pending-assessment' | 'required' | 'appointed' | 'not-appointed';

export const IAMSAR_ACO_DECISION_LABELS: Record<IamsarAcoDecisionStatus, string> = {
  'pending-assessment': 'Pending Assessment',
  required: 'ACO Required',
  appointed: 'ACO Appointed',
  'not-appointed': 'ACO Not Appointed — Justification Required',
};

export interface IamsarAcoAppointment {
  /** Nama/identitas ACO — TIDAK boleh fiktif (diisi planner dari data riil). */
  name: string;
  /** SRU/fasilitas tempat ACO bertugas, jika relevan. */
  facility: string;
  primaryChannel: string;
  secondaryChannel: string;
  /** Catatan tugas / instruksi koordinasi. */
  notes: string;
}

export interface IamsarAcoNotAppointed {
  reason: string;
  /** Dasar pertimbangan keputusan. */
  basis: string;
  /** Nama/identitas pihak yang membuat keputusan. */
  decidedBy: string;
  decidedAt: string;
  /** Catatan pengaturan keselamatan alternatif, jika ada. */
  alternativeSafetyNotes: string;
}

export interface IamsarAcoDecision {
  status: IamsarAcoDecisionStatus;
  assessedAt: string;
  /** Bukti deteksi sistem (tanpa threshold dikarang). */
  detectionReasons: string[];
  appointed: IamsarAcoAppointment;
  notAppointed: IamsarAcoNotAppointed;
  /**
   * true = keputusan not-appointed TETAPI sistem mendeteksi close proximity →
   * wajib Needs SMC Review; konfigurasi tidak boleh dianggap siap diterapkan.
   */
  needsSmcReview: boolean;
}

export interface IamsarAcoAuditEntry {
  id: string;
  at: string;
  user: string;
  from: IamsarAcoDecisionStatus | '';
  to: IamsarAcoDecisionStatus;
  reason: string;
}

export interface IamsarAcoAssessment {
  required: boolean;
  aircraftCount: number;
  reasons: string[];
}

/**
 * Deteksi kebutuhan ACO (IAMSAR Ch 5 §5.10.11 — "ACO should be assigned
 * whenever multiple aircraft are operating in close proximity"). Tanpa
 * threshold jarak yang dikarang: kedekatan dinilai dari adjacency geometri
 * sub-area (True Shared Boundary / Near Adjacent ≤ toleransi kandidat
 * aplikasi 0,5 NM yang dilaporkan eksplisit), overlap area, dan waktu operasi
 * identik — setiap bukti dicatat sebagai reason.
 */
export function assessAcoRequirement(units: ReadonlyArray<IamsarMultiUnit>): IamsarAcoAssessment {
  const aircraft = units.filter((u) => u.type === 'fixed-wing-aircraft' || u.type === 'helicopter');
  const reasons: string[] = [`${aircraft.length} aircraft terdaftar pada rencana (IAMSAR Ch 5 §5.10.11: ACO should be assigned whenever multiple aircraft are operating in close proximity).`];
  if (aircraft.length < 2) {
    return { required: false, aircraftCount: aircraft.length, reasons };
  }
  let required = false;
  for (let i = 0; i < aircraft.length; i++) {
    for (let j = i + 1; j < aircraft.length; j++) {
      const a = aircraft[i];
      const b = aircraft[j];
      const pa = assetSearchAreaPolygon(a.plan);
      const pb = assetSearchAreaPolygon(b.plan);
      if (!pa || !pb) {
        reasons.push(`Geometri sub-area ${a.plan.callSign || a.id}/${b.plan.callSign || b.id} belum lengkap — kedekatan belum dapat dinilai; penilaian tetap Pending.`);
        continue;
      }
      const classification = classifySharedBoundary(pa, pb);
      // Kedekatan SPASIAL adalah dasar "close proximity" (bukan threshold jarak
      // yang dikarang): shared boundary, near-adjacent (gap dilaporkan), atau
      // overlap. Waktu operasi yang tumpang tindih MEMPERKUAT bukti ketika
      // kedekatan spasial ada — bukan pemicu mandiri tanpa kedekatan.
      let spatialFinding = '';
      if (classification.relation === 'true-shared-boundary') {
        spatialFinding = `Sub-area ${a.plan.subAreaId}/${b.plan.subAreaId} berbagi batas (True Shared Boundary ${classification.sharedBoundaryLengthNm.toFixed(2)} NM) — aircraft beroperasi pada area berdekatan.`;
      } else if (classification.relation === 'near-adjacent') {
        spatialFinding = `Sub-area ${a.plan.subAreaId}/${b.plan.subAreaId} near-adjacent (jarak antarbatas ${classification.minGapNm?.toFixed(3)} NM ≤ toleransi kandidat aplikasi 0,5 NM) — kedekatan perlu penilaian ACO.`;
      } else if (classification.relation === 'overlapping-areas') {
        spatialFinding = `Sub-area ${a.plan.subAreaId}/${b.plan.subAreaId} overlap ${classification.overlapAreaNm2.toFixed(2)} NM² — potensi konflik lintasan; koordinasi ACO diperlukan.`;
      }
      if (spatialFinding) {
        required = true;
        reasons.push(spatialFinding);
        if (a.plan.commenceTime && a.plan.commenceTime === b.plan.commenceTime) {
          reasons.push(`Waktu mulai operasi identik (${a.plan.commenceTime}) untuk ${a.plan.callSign || a.id} dan ${b.plan.callSign || b.id} — operasi tumpang tindih secara waktu pada area yang berdekatan.`);
        }
      }
    }
  }
  return { required, aircraftCount: aircraft.length, reasons };
}

/** Keputusan awal hasil deteksi — field kosong TIDAK pernah berarti "tidak perlu". */
export function buildInitialAcoDecision(units: ReadonlyArray<IamsarMultiUnit>, assessedAt: string): IamsarAcoDecision {
  const assessment = assessAcoRequirement(units);
  return {
    status: assessment.required ? 'required' : 'pending-assessment',
    assessedAt,
    detectionReasons: assessment.reasons,
    appointed: { name: '', facility: '', primaryChannel: '', secondaryChannel: '', notes: '' },
    notAppointed: { reason: '', basis: '', decidedBy: '', decidedAt: '', alternativeSafetyNotes: '' },
    needsSmcReview: false,
  };
}

const ACO_AUDIT_ID_PREFIX = 'ACO-AUD';

/** Entri audit append-only (id monoton berbasis timestamp + urutan). */
export function makeAcoAuditEntry(
  at: string,
  user: string,
  from: IamsarAcoDecisionStatus | '',
  to: IamsarAcoDecisionStatus,
  reason: string,
  existingCount: number,
): IamsarAcoAuditEntry {
  return { id: `${ACO_AUDIT_ID_PREFIX}-${at}-${existingCount + 1}`, at, user, from, to, reason };
}

/** Sanitasi keputusan ACO dari storage (backward-compatible, fail-safe). */
export function sanitizeAcoDecision(value: unknown): IamsarAcoDecision | null {
  if (!value || typeof value !== 'object') return null;
  const v = value as Partial<IamsarAcoDecision>;
  const status = ['pending-assessment', 'required', 'appointed', 'not-appointed'].includes(v.status ?? '')
    ? v.status as IamsarAcoDecisionStatus : 'pending-assessment';
  const str = (x: unknown) => (typeof x === 'string' ? x : '');
  return {
    status,
    assessedAt: str(v.assessedAt),
    detectionReasons: Array.isArray(v.detectionReasons) ? v.detectionReasons.filter((r): r is string => typeof r === 'string') : [],
    appointed: {
      name: str(v.appointed?.name), facility: str(v.appointed?.facility),
      primaryChannel: str(v.appointed?.primaryChannel), secondaryChannel: str(v.appointed?.secondaryChannel),
      notes: str(v.appointed?.notes),
    },
    notAppointed: {
      reason: str(v.notAppointed?.reason), basis: str(v.notAppointed?.basis),
      decidedBy: str(v.notAppointed?.decidedBy), decidedAt: str(v.notAppointed?.decidedAt),
      alternativeSafetyNotes: str(v.notAppointed?.alternativeSafetyNotes),
    },
    needsSmcReview: v.needsSmcReview === true,
  };
}

export function sanitizeAcoAudit(value: unknown): IamsarAcoAuditEntry[] {
  if (!Array.isArray(value)) return [];
  return value.filter((entry): entry is IamsarAcoAuditEntry => {
    const e = entry as Partial<IamsarAcoAuditEntry> | undefined;
    return Boolean(e && typeof e.id === 'string' && typeof e.at === 'string'
      && ['pending-assessment', 'required', 'appointed', 'not-appointed', ''].includes(e.from ?? '')
      && ['pending-assessment', 'required', 'appointed', 'not-appointed'].includes(e.to ?? ''));
  });
}

/** Validasi kelengkapan keputusan untuk readiness (master prompt §6.4–§6.5). */
export function evaluateAcoDecisionCompleteness(decision: IamsarAcoDecision): { complete: boolean; missing: string[] } {
  const missing: string[] = [];
  if (decision.status === 'appointed') {
    if (!decision.appointed.name.trim()) missing.push('Nama/identitas ACO belum diisi (tidak boleh fiktif).');
    if (!decision.appointed.primaryChannel.trim()) missing.push('Primary Communication Channel ACO belum diisi.');
  }
  if (decision.status === 'not-appointed') {
    if (!decision.notAppointed.reason.trim()) missing.push('Alasan tidak menunjuk ACO wajib diisi.');
    if (!decision.notAppointed.basis.trim()) missing.push('Dasar pertimbangan wajib dicatat.');
    if (!decision.notAppointed.decidedBy.trim()) missing.push('Nama pihak pengambil keputusan wajib dicatat.');
    if (!decision.notAppointed.decidedAt) missing.push('Waktu keputusan wajib dicatat.');
  }
  return { complete: missing.length === 0, missing };
}
