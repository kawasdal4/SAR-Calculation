/**
 * RESOLVER NILAI OVERLAY FORM APP. M (Batch 6) — fungsi MURNI per field;
 * input: override tercatat > nilai mentah store > derivasi header
 * (./identityHeader — kotak h-date kosong = tanggal saat input MMDD
 * Basarnas); computed: override tercatat > engine. Dipakai identik layar
 * & ekspor (aturan B.10).
 * Sumber engine: computeIamsarMapPrep (M-1/M-4, results.mpm) dan
 * cell POC area uniform = 100/cells (M-7).
 *
 * Kunci computed dinamespaced PER FORM dari halaman asal field (M-1 hlm
 * 419 = point, M-4 hlm 422 = line, M-7 hlm 425 = areaU) karena id field
 * (h-e, 1-e, 2-width, ...) sengaja sama di M-1/M-4 (baris worksheet asli
 * bernomor sama) — override satu form tidak boleh bocor ke form lain.
 */
import type { IamsarFormField, IamsarResolveContext } from './types';
import { lookupComputed, lookupValue } from '@/lib/sar/iamsarFormState';
import { deriveIamsarIdentityHeader, deriveIamsarDatumTimeDtg } from './identityHeader';
import { formatDmsDisplay } from './overlay';

const fmt = (v: number | null | undefined, d = 2): string =>
  v === null || v === undefined || !Number.isFinite(v) ? '' : v.toFixed(d);

/** Pemetaan id header M → id derivasi identityHeader (header-*) — kotak
 *  kosong diisi derivasi bersama (Case/Datum number "01" via seed store,
 *  Date = TANGGAL SAAT INPUT MMDD Basarnas — instruksi operator). */
const M_HEADER_DERIVE_ID: Record<string, string> = { 'h-date': 'header-date' };

export function resolveMpmFieldValue(field: IamsarFormField, ctx: IamsarResolveContext): string {
  const { store, results } = ctx;
  if (field.kind === 'unbound') return '';
  if (field.kind === 'input') {
    const manual = field.storeKey ? lookupValue(store, field.storeKey) : '';
    if (manual.trim() !== '') return manual;
    // DERIVASI OTOMATIS kotak header yang kosong (./identityHeader — id
    // h-* dipetakan ke id derivasi header-*; kotak lain tanpa derivasi).
    return deriveIamsarIdentityHeader(
      M_HEADER_DERIVE_ID[field.id] ?? field.id,
      (k) => lookupValue(store, k),
    );
  }
  const mpm = results.mpm;
  if (!mpm) return '';

  // M-7 baris 3 — Cell POC = 100% / number of cells (engine results.mpm).
  if (field.page === 425 && field.id === '3-poc') {
    const engine = mpm.areaCellPocPct !== null ? `${mpm.areaCellPocPct.toFixed(2)}%` : '';
    return lookupComputed(store, 'mpm.areaU.3-poc', engine);
  }

  const ns = field.page === 422 ? 'mpm.line' : 'mpm.point';
  switch (field.id) {
    // HEADER DATUM (permintaan operator "worksheet Initial Prob Map, datum
    // belum terisi — isikan datum dari worksheet datum point A.3"): titik
    // datum G.1 hasil engine worksheet Datum K-13 (posisi awal baris A.3)
    // dibaca-balik DMS tanpa huruf belahan (pola kotak datum-left L-7);
    // Datum Time = derivasi Datum Time worksheet Datum (sama dengan L-18).
    case 'h-lat':
      return lookupComputed(
        store,
        `${ns}.h-lat`,
        results.datum ? formatDmsDisplay(results.datum.datumLeft.lat, 'lat').text : '',
      );
    case 'h-lng':
      return lookupComputed(
        store,
        `${ns}.h-lng`,
        results.datum ? formatDmsDisplay(results.datum.datumLeft.lng, 'lng').text : '',
      );
    case 'h-time':
      return lookupComputed(
        store,
        `${ns}.h-time`,
        deriveIamsarDatumTimeDtg((k) => lookupValue(store, k)),
      );
    case 'h-e':
    case '1-e':
      return lookupComputed(store, `${ns}.${field.id}`, fmt(mpm.eNm));
    case '2-width':
      return lookupComputed(store, `${ns}.2-width`, fmt(mpm.widthNm));
    case '2-length':
      return lookupComputed(store, `${ns}.2-length`, fmt(mpm.lengthNm));
    case '3-ra':
      return lookupComputed(store, `${ns}.3-ra`, fmt(mpm.raNm));
    case '4-fsa':
      return lookupComputed(store, `${ns}.4-fsa`, fmt(mpm.fsa));
    case '5-map':
      return lookupComputed(store, `${ns}.5-map`, mpm.letter ?? '');
    case '6-cw':
      return lookupComputed(store, `${ns}.6-cw`, fmt(mpm.cellWidthNm));
    case '7-scale-left':
      return lookupComputed(store, `${ns}.7-scale-left`, mpm.scaleLeft);
    case '7-scale-right':
      return lookupComputed(
        store,
        `${ns}.7-scale-right`,
        mpm.scaleRightNm !== null ? `${fmt(mpm.scaleRightNm)} NM` : '',
      );
    case '8-cellL':
      return lookupComputed(store, `${ns}.8-cellL`, fmt(mpm.cellLengthNm));
    default:
      return '';
  }
}
