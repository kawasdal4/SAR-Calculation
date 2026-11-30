/**
 * RESOLVER NILAI OVERLAY FORM APPENDIX L (Batch 2) — fungsi MURNI per form;
 * input: override tercatat > nilai mentah store; computed: override tercatat
 * > engine. Dipakai identik layar & ekspor (aturan B.10).
 *
 * IDENTITAS HEADER L-7 (permintaan operator): kotak input yang kosong diisi
 * DERIVASI OTOMATIS bersama (./identityHeader — Case number/Datum number
 * "01", Date = TANGGAL SAAT INPUT (hari ini) MMDD Basarnas — instruksi
 * operator "tanggal di-input nilainya" —, Search plan "A"; Datum
 * left/right = koordinat G.1/G.2 hasil engine Datum, DMS tanpa huruf
 * belahan; Date/time = Datum Time ASW format Basarnas "MMDD.HHMM Z").
 * Ketikan operator/AI SELALU menang (aturan b.2 — pola identik kotak
 * A.2/B.1/A.3/B.2 worksheet Datum K-13).
 *
 * Pola derivasi yang sama berlaku header L-1/L-4 (6 kotak id.* + Datum
 * left/right G.1/G.2 + Date/time) dan L-18 (3 kotak id.*) — registry
 * Batch 2 terikat kunci yang sama.
 */
import type { IamsarFormField, IamsarResolveContext } from './types';
import {
  iamsarChainFeed,
  iamsarZtaFilledColumnMax,
  iamsarZtaSheetCount,
  iamsarEgCellAreaEffective,
  iamsarEgTrialAreaEffective,
  iamsarEgTrialPocEffective,
  lookupComputed,
  lookupValue,
} from '@/lib/sar/iamsarFormState';
import { formatDmsDisplay } from './overlay';
import { deriveIamsarIdentityHeader, deriveIamsarDatumTimeDtg, deriveIamsarHeaderDateMmdd } from './identityHeader';

// Kompatibilitas ekspor (uji header identitas) — implementasi di identityHeader.
export { deriveIamsarHeaderDateMmdd };

const fmt = (v: number | null | undefined, d = 1): string =>
  v === null || v === undefined || !Number.isFinite(v) ? '' : v.toFixed(d);

// ============================================================================
// L-1 — Zta
// ============================================================================

export function resolveL1FieldValue(field: IamsarFormField, ctx: IamsarResolveContext): string {
  const { store, results } = ctx;
  if (field.kind === 'unbound') return '';
  if (field.kind === 'input') {
    const manual = field.storeKey ? lookupValue(store, field.storeKey) : '';
    if (manual.trim() !== '') return manual;
    // DERIVASI OTOMATIS kotak header yang kosong (./identityHeader —
    // Case/Datum number "01", Date MMDD, Search plan "A", Date/time dari
    // Datum Time ASW); baris tabel Zta tak punya derivasi → tetap kosong
    // tanpa rekaan.
    const identity = deriveIamsarIdentityHeader(field.id, (k) => lookupValue(store, k));
    if (identity !== '') return identity;
    // INTEGRASI ALOKASI ASET → Zta (master prompt §6): baris 3 (V cari) &
    // baris 4 (OSE) diisi dari lembar Alokasi Aset Udara/Laut yang cocok
    // (pencocokan nama fasilitas/sub-area di buildIamsarResults) KOTAK KOSONG
    // SAJA — ketikan operator/AI selalu menang (aturan b.2).
    // Baris 5 (daylight hours remaining) = Sunset − ETA on-scene (§8) bila
    // keduanya tersedia — nilai manual baris 5 selalu menang.
    // Baris 8/9/10 (Wu/fw/fv) — WIRING TABEL APPENDIX N (permintaan operator
    // "wiring untuk mengambil nilai pada table atau kurva"): kotak kosong
    // menampilkan hasil lookup tabel N-4/N-5/N-6 + N-7/N-8 yang sudah
    // dijalankan engine per kolom (provenance lookupSources). Nilai efektif
    // = manual ?? lookup — kotak kosong berarti lookup yang tampil; ketikan
    // operator/AI tetap menang (aturan b.2, dicek manual di atas).
    // Baris 1/2 (designation & facility) — wiring hilir otomatis (permintaan
    // operator "user tidak perlu ketik ulang di Zta"): kolom tanpa ketikan
    // menampilkan alokasi yang dicocokkan engine (posisi kolom ← Alokasi Aset,
    // designation AUTO/L-23). Ketikan operator/AI menang (dicek manual di atas).
    const colMatch = field.storeKey?.match(/^zta\.c(\d+)\.r([12345]|8|9|10)$/);
    if (colMatch && results.zta) {
      const col = results.zta.columns[parseInt(colMatch[1], 10) - 1];
      if (col) {
        if ((colMatch[2] === '1' || colMatch[2] === '2') && col.allocation) {
          return colMatch[2] === '1' ? col.allocation.assignedSubArea : col.allocation.assetName;
        }
        if (colMatch[2] === '3' && col.vSource === 'allocation' && col.allocation) {
          return fmt(col.allocation.vKts, 1);
        }
        if (colMatch[2] === '4' && col.oseSource === 'allocation' && col.allocation) {
          return fmt(col.allocation.oseH, 2);
        }
        if (colMatch[2] === '5' && col.daylightDerivedH !== null) {
          return fmt(col.daylightDerivedH, 2);
        }
        // Tabel Appendix N — hanya bila ada lookup yang berhasil (fail-closed:
        // tanpa visibilitas/platform/objek yang jelas, kotak tetap kosong).
        if (colMatch[2] === '8' && col.wuNm !== null && col.lookupSources.some((s) => s.includes('N-4') || s.includes('N-5') || s.includes('N-6') || s.includes('N-9'))) {
          return fmt(col.wuNm, 1);
        }
        if (colMatch[2] === '9' && col.fwNm !== null && col.lookupSources.some((s) => s.includes('N-7') || s.includes('N-10'))) {
          return fmt(col.fwNm, 2);
        }
        if (colMatch[2] === '10' && col.fvNm !== null && col.lookupSources.length > 0) {
          return fmt(col.fvNm, 2);
        }
      }
    }
    // Datum left/right (L-1) = koordinat G.1/G.2 worksheet Datum K-13
    // (hasil engine) — DMS tanpa huruf belahan (belahan dilingkari template).
    switch (field.id) {
      case 'datum-left-lat':
        return results.datum ? formatDmsDisplay(results.datum.datumLeft.lat, 'lat').text : '';
      case 'datum-left-lng':
        return results.datum ? formatDmsDisplay(results.datum.datumLeft.lng, 'lng').text : '';
      case 'datum-right-lat':
        return results.datum ? formatDmsDisplay(results.datum.datumRight.lat, 'lat').text : '';
      case 'datum-right-lng':
        return results.datum ? formatDmsDisplay(results.datum.datumRight.lng, 'lng').text : '';
    }
    return manual;
  }
  const zta = results.zta;
  if (!zta) return '';
  // CONTINUATION SHEET marker (addendum §1.5) — identitas kasus + "Page X of
  // Y" di margin kosong; HANYA digambar bila kasus memakai > 1 lembar (kasus
  // satu lembar = formulir asli tanpa tambahan apa pun).
  const markerM = field.id.match(/^sheet-marker-s(\d+)$/);
  if (markerM) {
    const total = iamsarZtaSheetCount(store, results);
    if (total <= 1) return '';
    const s = parseInt(markerM[1], 10);
    const maxC = iamsarZtaFilledColumnMax(store, results);
    const first = (s - 1) * 5 + 1;
    const last = Math.min(s * 5, Math.max(maxC, s * 5));
    const caseTitle = lookupValue(store, 'id.caseTitle').trim();
    const caseNumber = lookupValue(store, 'id.caseNumber').trim() || '01';
    return `L-1 Page ${s} of ${total} - continuation sheet - Case ${caseNumber}${caseTitle ? `: ${caseTitle}` : ''} - Facility ${first}-${last}`;
  }
  const m = field.id.match(/^(r\d+)-c(\d+)$/);
  if (m) {
    const row = m[1];
    const col = parseInt(m[2], 10) - 1;
    const c = zta.columns[col];
    if (!c) return '';
    const engine =
      row === 'r6' ? fmt(c.tH) : row === 'r12' ? fmt(c.wNm, 1) : row === 'r13' ? fmt(c.zNm2) : '';
    return lookupComputed(store, `zta.${field.id}`, engine);
  }
  if (field.id === '14-zta') return lookupComputed(store, 'zta.14', fmt(zta.ztaNm2));
  if (field.id === '15-sr') return lookupComputed(store, 'zta.15', fmt(zta.sr, 2));
  return '';
}

// ============================================================================
// L-4 — Widely diverging datums
// ============================================================================

export function resolveL4FieldValue(field: IamsarFormField, ctx: IamsarResolveContext): string {
  const { store, results } = ctx;
  if (field.kind === 'unbound') return '';
  if (field.kind === 'input') {
    const manual = field.storeKey ? lookupValue(store, field.storeKey) : '';
    if (manual.trim() !== '') return manual;
    // DERIVASI OTOMATIS kotak header yang kosong (./identityHeader — termasuk
    // Date/time dari Datum Time ASW).
    const identity = deriveIamsarIdentityHeader(field.id, (k) => lookupValue(store, k));
    if (identity !== '') return identity;
    // Datum left/right (L-4) = koordinat G.1/G.2 worksheet Datum K-13 —
    // pola identik L-7/L-1 (aturan b.2: ketikan operator/AI menang).
    switch (field.id) {
      case 'datum-left-lat':
        return results.datum ? formatDmsDisplay(results.datum.datumLeft.lat, 'lat').text : '';
      case 'datum-left-lng':
        return results.datum ? formatDmsDisplay(results.datum.datumLeft.lng, 'lng').text : '';
      case 'datum-right-lat':
        return results.datum ? formatDmsDisplay(results.datum.datumRight.lat, 'lat').text : '';
      case 'datum-right-lng':
        return results.datum ? formatDmsDisplay(results.datum.datumRight.lng, 'lng').text : '';
    }
    return manual;
  }
  const wdd = results.wdd;
  if (!wdd) return '';
  switch (field.id) {
    case '1-zta':
      return lookupComputed(store, 'wdd.1', fmt(wdd.ztaReadback));
    case '2-dd':
      return lookupComputed(store, 'wdd.2', fmt(wdd.ddReadback, 2));
    case '3-e':
      return lookupComputed(store, 'wdd.3', fmt(wdd.eReadback, 2));
    case '5c':
      return lookupComputed(store, 'wdd.5c', fmt(wdd.zaSplitTotal));
    case '6a':
      return lookupComputed(store, 'wdd.6a', fmt(wdd.lineLengthNm, 2));
    default:
      return '';
  }
}

// ============================================================================
// L-7/L-8 — Effort allocation (single point / leeway divergence / line)
// ============================================================================

export function resolveL7FieldValue(field: IamsarFormField, ctx: IamsarResolveContext): string {
  const { store, results } = ctx;
  if (field.kind === 'unbound') return '';
  if (field.kind === 'input') {
    const manual = field.storeKey ? lookupValue(store, field.storeKey) : '';
    if (manual.trim() !== '') return manual;
    // DERIVASI OTOMATIS kotak kosong (permintaan operator; precedensi b.2 —
    // isian operator/AI selalu menang, derivasi hanya mengisi yang kosong):
    const getVal = (key: string): string => lookupValue(store, key);
    const identity = deriveIamsarIdentityHeader(field.id, getVal);
    if (identity !== '') return identity;
    switch (field.id) {
      case 'datum-left-lat':
        return results.datum ? formatDmsDisplay(results.datum.datumLeft.lat, 'lat').text : '';
      case 'datum-left-lng':
        return results.datum ? formatDmsDisplay(results.datum.datumLeft.lng, 'lng').text : '';
      case 'datum-right-lat':
        return results.datum ? formatDmsDisplay(results.datum.datumRight.lat, 'lat').text : '';
      case 'datum-right-lng':
        return results.datum ? formatDmsDisplay(results.datum.datumRight.lng, 'lng').text : '';
      // 14.a.iii — Length of the Base Line (L_b): HANYA berlaku untuk line
      // datum (IAMSAR Vol II App. L-7/L-13 — Length = L_b ± ekstensi R).
      // Bila jenis datum point / leeway divergence (keputusan ea.datumKind)
      // dan kotak kosong → tampil "N/A" (bukan angka rekaan) karena baris
      // itu tidak dipakai; untuk line datum tetap isian operator.
      case '14-lb': {
        const kind = lookupValue(store, 'ea.datumKind').trim().toLowerCase();
        if ((kind === 'point' || kind === 'leeway') && results.ea) return 'N/A';
        return '';
      }
    }
    // BARIS 10 — S (laporan operator "worksheet Zta belum ada nilai S"): kotak
    // kosong menampilkan S EFEKTIF kolom itu dari engine (manual ea.cN.s ?? S
    // rencana lembar Alokasi Aset yang cocok — wiring hilir otomatis, pola
    // b.2 sama dengan baris 1-5 L-1). Ketikan operator/AI tetap menang
    // (dicek manual di atas).
    const sColM = field.id.match(/^10-s-c(\d)$/);
    if (sColM && results.ea) {
      const col = results.ea.columns[parseInt(sColM[1], 10) - 1];
      if (col?.sNm != null && col.sNm > 0) return fmt(col.sNm, 2);
    }
    return manual;
  }
  const ea = results.ea;
  if (!ea) return '';
  const colM = field.id.match(/^(9-so|10-s|11-a)-c(\d)$/);
  if (colM) {
    const col = parseInt(colM[2], 10) - 1;
    const engine =
      colM[1] === '9-so'
        ? fmt(ea.soByColumn[col] ?? null, 2)
        : colM[1] === '11-a'
          ? fmt(ea.columns[col]?.aNm2 ?? null)
          : '';
    return lookupComputed(store, `ea.${field.id}`, engine);
  }
  switch (field.id) {
    case '1-za':
      return lookupComputed(store, 'ea.1', fmt(ea.zaNm2));
    case '2a-e':
      return lookupComputed(store, 'ea.2a', fmt(ea.eNm, 2));
    case '2b-l':
      return lookupComputed(store, 'ea.2b', fmt(ea.lineLengthNm, 2));
    case '2c-fz':
      return lookupComputed(store, 'ea.2c', fmt(ea.fZNm2));
    case '3-zr':
      return lookupComputed(store, 'ea.3', fmt(ea.zr, 2));
    case '4-zrc':
      return lookupComputed(store, 'ea.4', fmt(ea.zrc, 2));
    case '5-ideal':
      return lookupComputed(store, 'ea.5-ideal', fmt(ea.fsIdeal, 2));
    case '5-normal':
      return lookupComputed(store, 'ea.5-normal', fmt(ea.fsNormal, 2));
    case '5-fs':
      return lookupComputed(store, 'ea.5-fs', fmt(ea.fsChosen, 2));
    case '6-ro':
      return lookupComputed(store, 'ea.6', fmt(ea.roNm, 2));
    case '7-ao':
      return lookupComputed(store, 'ea.7', fmt(ea.aoNm2));
    case '8-co':
      return lookupComputed(store, 'ea.8', fmt(ea.co, 2));
    case '12-at':
      return lookupComputed(store, 'ea.12', fmt(ea.atNm2));
    case '13-r':
      return lookupComputed(store, 'ea.13', fmt(ea.rNm, 2));
    case '14-length':
      return lookupComputed(store, 'ea.14-length', fmt(ea.lengthNm, 2));
    case '14-width':
      return lookupComputed(store, 'ea.14-width', fmt(ea.widthNm, 2));
    default:
      return '';
  }
}

// ============================================================================
// L-18/L-19 — EA generalized distribution
// ============================================================================

export function resolveL18FieldValue(field: IamsarFormField, ctx: IamsarResolveContext): string {
  const { store, results } = ctx;
  if (field.kind === 'unbound') return '';
  if (field.kind === 'input') {
    const manual = field.storeKey ? lookupValue(store, field.storeKey) : '';
    if (manual.trim() !== '') return manual;
    // DERIVASI OTOMATIS kotak L-18 yang KOSONG (permintaan operator —
    // precedensi b.2, ketikan operator/AI selalu menang, derivasi hanya
    // mengisi kotak kosong):
    //  - header Case number "01" / Date TANGGAL SAAT INPUT MMDD Basarnas
    //    (./identityHeader — kunci bersama id.caseNumber/id.date);
    //  - baris Datum (worksheet terlampir L-18 — instruksi operator):
    //    · Latitude/Longitude = koordinat titik G.1 worksheet Datum K-13
    //      (hasil engine, DMS tanpa huruf belahan — belahan dilingkari
    //      template, pola kotak Datum left L-7). Halaman L-18 hanya memuat
    //      SATU pasang kotak Datum (satu titik datum) → dipakai titik G.1
    //      (datum kiri); G.2 tetap terbaca penuh di worksheet Datum K-13;
    //    · Time = waktu DATUM format DTG Basarnas "DDHHMM Z" (kotak sempit
    //      dikalibrasi B5 khusus 6 digit) — dari kunci bersama id.dateTime
    //      (kartu Datum time kolom chat) / Datum Time ASW hasil analisis AI;
    //    · Total probable error of position E = H.2 worksheet Datum K-13
    //      (NM, engine, 2 desimal — persis kotak H.2).
    const getVal = (k: string): string => lookupValue(store, k);
    const identity = deriveIamsarIdentityHeader(field.id, getVal);
    if (identity !== '') return identity;
    switch (field.id) {
      case 'datum-lat':
        return results.datum ? formatDmsDisplay(results.datum.datumLeft.lat, 'lat').text : '';
      case 'datum-lng':
        return results.datum ? formatDmsDisplay(results.datum.datumLeft.lng, 'lng').text : '';
      case 'datum-time':
        return deriveIamsarDatumTimeDtg(getVal);
      case 'datum-e':
        return results.datum ? results.datum.e.E.toFixed(2) : '';
    }
    // BARIS 24 — S (paritas L-7 baris 10, wiring antar worksheet): kotak kosong
    // menampilkan S efektif kolom Zta/EA itu (engine EG memakai nilai yang sama
    // untuk A = V×S×T baris 25 — tampilan = engine, aturan B.10).
    const sColM = field.id.match(/^24-s-c(\d)$/);
    if (sColM && results.eg) {
      const sNm = results.eg.sByColumn[parseInt(sColM[1], 10) - 1];
      if (sNm != null && sNm > 0) return fmt(sNm, 2);
    }
    // BARIS 4/5/10/15 & 8/13/18 L-18 — DERIVASI trial (laporan operator
    // "worksheet Ea masih ada nilai yang kosong"): nilai efektif DENGAN
    // HELPER YANG SAMA dengan input engine (iamsarFormState — aturan B.10,
    // tampilan = engine): baris 4 area sel = W×H; baris 5/10/15 area trial =
    // target tercetak (Zt, 2×Zt, 0.67×Zt); baris 8/13/18 POC dari peta
    // standar App. M aktif. Ketikan operator/AI selalu menang (b.2 —
    // precedensi sudah ditangani di dalam helper).
    const egZtaVal = results.eg?.ztaNm2 ?? null;
    if (field.id === '5-a1' || field.id === '10-a2' || field.id === '15-a3') {
      const trial: 1 | 2 | 3 = field.id === '5-a1' ? 1 : field.id === '10-a2' ? 2 : 3;
      const derived = iamsarEgTrialAreaEffective(store, egZtaVal, trial);
      if (derived !== '') return derived;
    }
    if (field.id === '8-poc1' || field.id === '13-poc2' || field.id === '18-poc3') {
      const trial: 1 | 2 | 3 = field.id === '8-poc1' ? 1 : field.id === '13-poc2' ? 2 : 3;
      const derived = iamsarEgTrialPocEffective(store, egZtaVal, trial);
      if (derived !== '') return derived;
    }
    // Trial/kolom L-18 lain tak punya derivasi → tetap kosong tanpa rekaan.
    return '';
  }
  const eg = results.eg;
  if (!eg) return '';
  const colM = field.id.match(/^(24-s|25-a)-c(\d)$/);
  if (colM) {
    const col = parseInt(colM[2], 10) - 1;
    const engine = colM[1] === '25-a' ? fmt(eg.aByColumn[col] ?? null) : '';
    return lookupComputed(store, `eg.${field.id}`, engine);
  }
  const trialM = field.id.match(/^(6-c|9-pos|11-c|14-pos|16-c|19-pos)(\d)$/);
  if (trialM) {
    const t = eg.trials[parseInt(trialM[2], 10) - 1];
    if (!t) return '';
    const kind = trialM[1];
    const engine =
      kind.endsWith('-c')
        ? fmt(t.coverage, 3)
        : fmt(t.pos, 3);
    return lookupComputed(store, `eg.${field.id}`, engine);
  }
  const podM = field.id.match(/^(7|12|17)-pod(\d)-(ideal|normal)$/);
  if (podM) {
    const t = eg.trials[parseInt(podM[2], 10) - 1];
    if (!t) return '';
    const engine = fmt(podM[3] === 'ideal' ? t.podIdeal : t.podNormal, 3);
    return lookupComputed(store, `eg.${field.id}`, engine);
  }
  switch (field.id) {
    case '1-zta':
      return lookupComputed(store, 'eg.1', fmt(eg.ztaNm2));
    case '4-cell':
      // Baris 4 — area satu sel = lebar × tinggi (baris 3); helper sama dengan
      // input engine (aturan B.10). Manual eg.cellArea menang.
      return lookupComputed(store, 'eg.4', iamsarEgCellAreaEffective(store));
    case '21-ao':
      return lookupComputed(store, 'eg.21', fmt(eg.aoNm2));
    case '22-co':
      return lookupComputed(store, 'eg.22', fmt(eg.co, 3));
    case '23-so':
      return lookupComputed(store, 'eg.23', fmt(eg.soNm, 2));
    default:
      return '';
  }
}

// ============================================================================
// L-28 — Search evaluation
// ============================================================================

export function resolveL28FieldValue(field: IamsarFormField, ctx: IamsarResolveContext): string {
  const { store, results } = ctx;
  if (field.kind === 'unbound') return '';
  if (field.kind === 'input') {
    // Batch 4 — baris 6 (pocOld) & POSc sebelumnya: precedensi override
    // tercatat > feed chain (keputusan `ev.chain.feed = 'ya'`, pencarian
    // aktif `ev.chain.active`) > manual (aturan b.2).
    if (field.storeKey === 'ev.pocOld' || field.storeKey === 'ev.prevPosc') {
      const ovr = store.overrides.find((o) => o.key === field.storeKey);
      if (ovr) return ovr.value;
      const feed = iamsarChainFeed(store, results.evChain);
      if (field.storeKey === 'ev.pocOld') {
        if (feed.pocOld !== null) return feed.pocOld;
        // Fallback peta standar aktif (Batch 5) — POCt-old = Σ POC awal sel
        // peta (nilai tercetak registry, ≈ 1.0). Ketikan/feed operator menang.
        const sumInit = results.evGrid?.sumInitial ?? null;
        if (sumInit !== null) return fmt(sumInit, 3);
      }
      if (field.storeKey === 'ev.prevPosc' && feed.prevPosc !== null) {
        return fmt(feed.prevPosc, 3);
      }
      return store.values[field.storeKey] ?? '';
    }
    // WIRING ANTAR WORKSHEET (laporan operator "worksheet Evaluation nilai
    // masih kosong, cek wiring antar worksheet, peta, table, kurva"):
    // kotak kosong diisi nilai efektif engine (aturan B.10 — tampilan =
    // engine; mirror Zta/EA dihitung di buildIamsarResults evColumns):
    //  - baris 1/2 (desig/fac) & 8/9 (W/S) = mirror kolom Zta/EA;
    //  - baris 3 = huruf peta standar App. M aktif (ev.chain.map.grid);
    //  - baris 4 = cell size readback worksheet EA generalized (eg.cellW/H);
    //  - baris 5 = "N/A" bila peta STANDAR aktif (grid tercetak — skala peta
    //    gambar tidak dipakai; IAMSAR baris 5 hanya untuk peta buatan sendiri);
    //  - baris 7 = ✓ bila sub-area sudah ditugaskan ke sel peta;
    //  - baris 13 = ✓ bila pembaruan peta (POCnew per sel) sudah dihitung;
    //  - baris 14 = Σ POC sel hari-1 hasil engine peta (POCt-new).
    // Ketikan operator/AI selalu menang (aturan b.2).
    const colMIn = field.id.match(/^(1-desig|2-fac|8-w|9-s)-c(\d)$/);
    if (colMIn) {
      const col = results.ev?.columns[parseInt(colMIn[2], 10) - 1];
      if (col) {
        const engine =
          colMIn[1] === '1-desig'
            ? col.designation
            : colMIn[1] === '2-fac'
              ? col.facility
              : colMIn[1] === '8-w'
                ? col.w
                : col.s;
        if (engine.trim() !== '') return lookupComputed(store, `ev.${field.id}`, engine);
      }
      return '';
    }
    if (field.id === '3-map') {
      const letter = results.evGrid?.grid?.letter ?? '';
      if (letter) return lookupComputed(store, 'ev.3-map', letter);
      return '';
    }
    if (field.id === '4-cw' || field.id === '4-ch') {
      const egKey = field.id === '4-cw' ? 'eg.cellW' : 'eg.cellH';
      const v = lookupValue(store, egKey).trim();
      if (v !== '') return lookupComputed(store, `ev.${field.id}`, v);
      return '';
    }
    if (field.id === '5-from' || field.id === '5-to') {
      // Peta standar aktif → skala gambar tidak berlaku (grid tercetak App. M).
      if (results.evGrid?.grid?.letter) return lookupComputed(store, `ev.${field.id}`, 'N/A');
      return '';
    }
    if (field.id === '7-check') {
      const plotted = (results.evGrid?.cells ?? []).some((c) => c.sub !== null);
      if (plotted) return lookupComputed(store, 'ev.7-check', '✓');
      return '';
    }
    if (field.id === '13-check') {
      const updated = (results.evGrid?.days ?? []).some((d) => d.updatedCells > 0);
      if (updated) return lookupComputed(store, 'ev.13-check', '✓');
      return '';
    }
    if (field.id === '14-poc-new') {
      const totalOut = results.evGrid?.days?.[0]?.totalOut ?? null;
      if (totalOut !== null) return lookupComputed(store, 'ev.14-poc-new', fmt(totalOut, 3));
      return '';
    }
    return field.storeKey ? lookupValue(store, field.storeKey) : '';
  }
  const ev = results.ev;
  if (!ev) return '';
  const colM = field.id.match(/^(10-c|11-pod|12-mpoc)-c(\d)$/);
  if (colM) {
    const col = parseInt(colM[2], 10) - 1;
    const c = ev.columns[col];
    if (!c) return '';
    const engine =
      colM[1] === '10-c'
        ? fmt(c.coverage, 3)
        : colM[1] === '11-pod'
          ? fmt(c.pod, 3)
          : fmt(c.mpoc, 3);
    return lookupComputed(store, `ev.${field.id}`, engine);
  }
  switch (field.id) {
    case '15-pos':
      return lookupComputed(store, 'ev.15', fmt(ev.pos, 3));
    case '16-posc':
      return lookupComputed(store, 'ev.16', fmt(ev.posc, 3));
    default:
      return '';
  }
}
