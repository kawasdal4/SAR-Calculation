/**
 * REGISTRY TEMPLATE FORM ASLI — Aeronautical drift worksheet
 * (App. K-6/K-7, hlm fisik 348/349, Vol II 2022) — BATCH 1.
 *
 * Koordinat dari path vektor halaman asli (r2cal2, terevalidasi 165/165).
 *
 * Part B "use this part twice" (instruksi tercetak): pass 1 = glide
 * PESAWAT, pass 2 = glide PARASUT — pass dipilih operator ('adw.pass' =
 * 'p1'|'p2'); kotak yang sama menyimpan kunci store terpisah
 * ('adw.p1.*' / 'adw.p2.*'). Posisi awal pass 2 = hasil B.14 pass 1
 * (glide position). Part C = parasut zero-glide (halaman 349).
 *
 * Rumus tercetak: B.3=Altmax−Altmin; B.6 pesawat=(TASg×101)/gr, parasut =
 * tabel N-13 (input); B.7=Alt loss/rated; B.8=(TASg×td)/60; B.11=td×AWA/60
 * (arah downwind); B.12=vektor dg⊕dd; B.14 = proyeksi WGS-84 — BILA
 * HEADING TIDAK DIKETAHUI: kosongkan (tanpa bearing rekaan) dan masukkan
 * jumlah jarak glide ke TPE A.5 (MAP-04). C.6=Altmax−Altmin;
 * C.10=dp1−dp2 (arah downwind); C.12=proyeksi WGS-84 dari C.3.
 *
 * Pembulatan B.7 mengikuti worksheet AusSAR (permintaan operator): nilai
 * kotak tampil MAKSIMAL 4 DESIMAL (koma panjang dibulatkan ke 4, nol akhir
 * dipangkas — formatNum4); turunannya B.13 memakai pembulatan B.7
 * SETENGAH-KE-ATAS ke menit utuh (roundHalfUpToMinute — aturan yang sama
 * dengan worksheet ADW AusSAR).
 *
 * IDENTITAS HEADER (permintaan operator — tidak lagi menunggu store v2):
 * Case title/number, Date, Planner's name, Datum number dan Search plan
 * SAMAKAN ISINYA dengan worksheet AWA — terikat kunci `id.*` YANG SAMA
 * (input dua arah + derivasi bersama ./identityHeader), sehingga setiap
 * perubahan data editable di worksheet AWA otomatis mengikuti di sini:
 *  - id.caseTitle — judul kasus (analisis AI asisten dari soal, mis.
 *    "PK-TAL Lost Contact"); isian operator/AI selalu menang;
 *  - id.caseNumber / id.datumNumber — default "01" (editable);
 *  - id.date — TANGGAL SAAT INPUT (hari ini) format Basarnas MMDD
 *    (instruksi operator "tanggal di-input nilainya"); ketikan operator/AI
 *    menang (aturan b.2);
 *  - id.planner — nama perencana mengikuti akun login (seed chain tab);
 *  - id.searchPlan — huruf search plan (default "A"); lingkaran A/B/C
 *    tergambar mengikuti nilai (source decision, aturan C.2).
 */
import type { IamsarFormField, IamsarFormDef, IamsarResolveContext } from './types';
import { lookupComputed, lookupValue } from '@/lib/sar/iamsarFormState';
import { deriveIamsarIdentityHeader } from './identityHeader';
import { formatDmsDisplay } from './overlay';
import { addMinutesToHhmm } from '@/methods/iamsar/engine/adwK6';

export const IAMSAR_ADW_FORM = {
  id: 'iamsar-adw',
  title: 'Aeronautical drift worksheet',
  docId: 'iamsar-vol-ii',
  pages: [348, 349] as const,
  pageSize: { w: 651.968, h: 898.583 },
  printedPageLabels: { 348: 'K-6', 349: 'K-7' },
  fields: [
    // ---- halaman 348 (K-6): header + part A ----
    // Identitas header — SAMAKAN worksheet AWA (K-10): kunci store `id.*`
    // yang sama (input dua arah) + derivasi bersama (./identityHeader).
    // Suntingan di AWA otomatis tampil di sini dan sebaliknya (satu store).
    { id: 'header-case-title', page: 348, kind: 'input', storeKey: 'id.caseTitle', line: { x0: 114.80, x1: 322.87, y: 741.39 }, note: 'Header — Case title: samakan worksheet AWA (kunci id.caseTitle; input operator/AI)' },
    { id: 'header-case-number', page: 348, kind: 'input', storeKey: 'id.caseNumber', line: { x0: 387.87, x1: 466.87, y: 741.39 }, note: 'Header — Case number: samakan worksheet AWA (default "01", editable; input)' },
    { id: 'header-date', page: 348, kind: 'input', storeKey: 'id.date', line: { x0: 493.76, x1: 552.76, y: 741.39 }, note: 'Header — Date: samakan worksheet AWA, tanggal SAAT INPUT (hari ini) format Basarnas MMDD (ketikan operator/AI menang; input)' },
    { id: 'header-planner', page: 348, kind: 'input', storeKey: 'id.planner', line: { x0: 141.24, x1: 322.87, y: 720.89 }, note: 'Header — Planner\'s name: samakan worksheet AWA (otomatis nama akun login sampai disunting manual; input)' },
    { id: 'header-datum-number', page: 348, kind: 'input', storeKey: 'id.datumNumber', line: { x0: 396.52, x1: 430.87, y: 720.89 }, note: 'Header — Datum number: samakan worksheet AWA (default "01", editable; input)' },
    { id: 'header-search-plan', page: 348, kind: 'input', storeKey: 'id.searchPlan', line: { x0: 517.87, x1: 552.76, y: 720.89 }, note: 'Header — Search plan A/B/C: samakan worksheet AWA (default "A" — dilingkari otomatis; input)' },
    { id: 'search-object', page: 348, kind: 'input', storeKey: 'id.searchObject', line: { x0: 134.33, x1: 322.87, y: 687.89 }, note: 'Header — Search object (analisis AI asisten; diterapkan setelah operator konfirmasi pilihan di kartu kolom chat; kunci bersama seluruh worksheet ber-header; input)' },
    { id: 'A.1-time', page: 348, kind: 'input', storeKey: 'adw.A.1-time', line: { x0: 340.87, x1: 410.87, y: 636.39 }, note: 'A.1 — JAM HHMM pada kotak PERTAMA (huruf Z tercetak tepat sesudah kotak ini — nilai TIDAK menambah Z lagi; zona lain dikonversi ke UTC seperti tab Hitung Dasar; input)' },
    { id: 'A.1-date', page: 348, kind: 'input', storeKey: 'adw.A.1-date', line: { x0: 450.87, x1: 520.87, y: 636.39 }, note: 'A.1 — TANGGAL pada kotak KEDUA, format Basarnas MMDD tanpa jam (mis. 27 Maret → "0327"); input' },
    { id: 'A.2-lat', page: 348, kind: 'input', storeKey: 'adw.A.2-lat', line: { x0: 340.87, x1: 410.87, y: 613.89 }, note: 'A.2 — Latitude insiden/bailout (DMS derajat-menit-detik, seragam seluruh worksheet IAMSAR; format lain dikonversi seperti tab Hitung Dasar; belahan dilingkari template — input)' },
    { id: 'A.2-lng', page: 348, kind: 'input', storeKey: 'adw.A.2-lng', line: { x0: 450.87, x1: 520.87, y: 613.89 }, note: 'A.2 — Longitude insiden/bailout (DMS; belahan dilingkari template — input)' },
    // ---- halaman 348: part B (dipakai 2×: p1 pesawat, p2 parasut) ----
    { id: 'B.1', page: 348, kind: 'input', storeKey: 'adw.pass.B.1', line: { x0: 450.87, x1: 520.87, y: 529.39 }, note: 'B.1 — Altmax (ft, input pass aktif)' },
    { id: 'B.2', page: 348, kind: 'input', storeKey: 'adw.pass.B.2', line: { x0: 450.87, x1: 520.87, y: 506.89 }, note: 'B.2 — Altmin (ft, input pass aktif)' },
    { id: 'B.3', page: 348, kind: 'computed', line: { x0: 450.87, x1: 520.87, y: 484.39 }, note: 'B.3 — Alt loss = Altmax − Altmin (ft, engine)' },
    { id: 'B.4', page: 348, kind: 'input', storeKey: 'adw.pass.B.4', line: { x0: 450.87, x1: 520.87, y: 449.39 }, note: 'B.4 — Glide ratio gr (flight manual / tabel N-13, input)' },
    { id: 'B.5', page: 348, kind: 'input', storeKey: 'adw.pass.B.5', line: { x0: 450.87, x1: 520.87, y: 426.89 }, note: 'B.5 — Glide TASg (kts, input)' },
    { id: 'B.6', page: 348, kind: 'computed', line: { x0: 450.87, x1: 520.87, y: 391.89 }, note: 'B.6 — Rate of descent: pesawat = (TASg×101)/gr (engine); parasut = tabel N-13 (input pass aktif)' },
    { id: 'B.7', page: 348, kind: 'computed', line: { x0: 450.87, x1: 520.87, y: 369.39 }, note: 'B.7 — Time of descent td = Alt loss / rated (min, engine; tampil maks 4 desimal — B.13 memakai pembulatan setengah-ke-atas ke menit, sama dengan AusSAR)' },
    { id: 'B.8', page: 348, kind: 'computed', line: { x0: 450.87, x1: 520.87, y: 346.89 }, note: 'B.8 — Glide distance dg = (TASg × td)/60 (NM, engine)' },
    { id: 'B.9', page: 348, kind: 'input', storeKey: 'adw.pass.B.9', line: { x0: 450.87, x1: 520.87, y: 324.39 }, note: 'B.9 — Descent heading (°T, input; KOSONG = tidak diketahui → B.14 kosong, dg → TPE A.5)' },
    { id: 'B.10-dir', page: 348, kind: 'computed', line: { x0: 340.87, x1: 410.87, y: 289.39 }, note: 'B.10 — AWAg arah (°T, readback worksheet AWA, read-only)' },
    { id: 'B.10-spd', page: 348, kind: 'computed', line: { x0: 450.87, x1: 520.87, y: 289.39 }, note: 'B.10 — AWAg laju (kts, readback worksheet AWA, read-only)' },
    { id: 'B.11-dir', page: 348, kind: 'computed', line: { x0: 340.87, x1: 410.87, y: 254.39 }, note: 'B.11 — dd arah = downwind (AWA+180, °T, engine)' },
    { id: 'B.11-dist', page: 348, kind: 'computed', line: { x0: 450.87, x1: 520.87, y: 254.39 }, note: 'B.11 — dd = td × AWA/60 (NM, engine)' },
    { id: 'B.12-dir', page: 348, kind: 'computed', line: { x0: 340.87, x1: 410.87, y: 219.39 }, note: 'B.12 — da arah = vektor dg⊕dd (°T, engine)' },
    { id: 'B.12-dist', page: 348, kind: 'computed', line: { x0: 450.87, x1: 520.87, y: 219.39 }, note: 'B.12 — da magnitudo (NM, engine)' },
    { id: 'B.13-time', page: 348, kind: 'computed', line: { x0: 340.87, x1: 410.87, y: 184.39 }, note: 'B.13 — kotak PERTAMA (dengan Z tercetak): jam = incident time + td (HHMM, engine)' },
    { id: 'B.13-date', page: 348, kind: 'computed', line: { x0: 450.87, x1: 520.87, y: 184.39 }, note: 'B.13 — kotak KEDUA: tanggal akhir glide format Basarnas MMDD (passthrough A.1-date, engine)' },
    { id: 'B.14-lat', page: 348, kind: 'computed', line: { x0: 340.87, x1: 410.87, y: 111.89 }, note: 'B.14 — Latitude akhir glide (WGS-84, DMS seragam; engine; KOSONG bila heading tak diketahui)' },
    { id: 'B.14-lng', page: 348, kind: 'computed', line: { x0: 450.87, x1: 520.87, y: 111.89 }, note: 'B.14 — Longitude akhir glide (WGS-84, DMS seragam; engine; KOSONG bila heading tak diketahui)' },
    // ---- halaman 349 (K-7): part C parasut zero-glide ----
    { id: 'C.2-time', page: 349, kind: 'input', storeKey: 'adw.C.2-time', line: { x0: 369.21, x1: 439.21, y: 682.48 }, note: 'C.2 — kotak PERTAMA (Z tercetak sesudahnya): jam HHMM (input)' },
    { id: 'C.2-date', page: 349, kind: 'input', storeKey: 'adw.C.2-date', line: { x0: 479.21, x1: 549.21, y: 682.48 }, note: 'C.2 — kotak KEDUA: tanggal format Basarnas MMDD (mis. 0327; input)' },
    { id: 'C.3-lat', page: 349, kind: 'input', storeKey: 'adw.C.3-lat', line: { x0: 369.21, x1: 439.21, y: 659.98 }, note: 'C.3 — Latitude (DMS seragam; belahan dilingkari; posisi = LKP/EIP/GP dilingkari di C.1; input)' },
    { id: 'C.3-lng', page: 349, kind: 'input', storeKey: 'adw.C.3-lng', line: { x0: 479.21, x1: 549.21, y: 659.98 }, note: 'C.3 — Longitude (DMS seragam; belahan dilingkari; input)' },
    { id: 'C.4', page: 349, kind: 'input', storeKey: 'adw.C.4', line: { x0: 479.21, x1: 549.21, y: 637.48 }, note: 'C.4 — Parachute opening altitude Altmax (ft, input)' },
    { id: 'C.5', page: 349, kind: 'input', storeKey: 'adw.C.5', line: { x0: 479.21, x1: 549.21, y: 614.98 }, note: 'C.5 — Terrain altitude Altmin (ft, input)' },
    { id: 'C.6', page: 349, kind: 'computed', line: { x0: 479.21, x1: 549.21, y: 592.48 }, note: 'C.6 — Alt loss = Altmax − Altmin (ft, engine)' },
    { id: 'C.7-dir', page: 349, kind: 'computed', line: { x0: 369.21, x1: 439.21, y: 544.98 }, note: 'C.7 — AWAp arah (°T, readback worksheet AWA, read-only)' },
    { id: 'C.7-spd', page: 349, kind: 'computed', line: { x0: 479.21, x1: 549.21, y: 544.98 }, note: 'C.7 — AWAp laju (kts, readback worksheet AWA, read-only)' },
    { id: 'C.8', page: 349, kind: 'input', storeKey: 'adw.C.8', line: { x0: 479.21, x1: 549.21, y: 509.98 }, note: 'C.8 — dp1 dari opening altitude (NM, tabel N-14, input)' },
    { id: 'C.9', page: 349, kind: 'input', storeKey: 'adw.C.9', line: { x0: 479.21, x1: 549.21, y: 474.98 }, note: 'C.9 — dp2 dari terrain altitude (NM, tabel N-14, input)' },
    { id: 'C.10-dir', page: 349, kind: 'computed', line: { x0: 369.21, x1: 439.21, y: 439.98 }, note: 'C.10 — dp arah = downwind (AWAp+180, °T, engine)' },
    { id: 'C.10-dist', page: 349, kind: 'computed', line: { x0: 479.21, x1: 549.21, y: 439.98 }, note: 'C.10 — dp = dp1 − dp2 (NM, engine)' },
    { id: 'C.11-time', page: 349, kind: 'input', storeKey: 'adw.C.11-time', line: { x0: 369.21, x1: 439.21, y: 404.98 }, note: 'C.11 — Time of arrival at surface: kotak PERTAMA (Z tercetak sesudahnya): jam HHMM (input)' },
    { id: 'C.11-date', page: 349, kind: 'input', storeKey: 'adw.C.11-date', line: { x0: 479.21, x1: 549.21, y: 404.98 }, note: 'C.11 — kotak KEDUA: tanggal format Basarnas MMDD (input)' },
    { id: 'C.12-lat', page: 349, kind: 'computed', line: { x0: 369.21, x1: 439.21, y: 382.48 }, note: 'C.12 — Latitude akhir (WGS-84, DMS seragam; engine)' },
    { id: 'C.12-lng', page: 349, kind: 'computed', line: { x0: 479.21, x1: 549.21, y: 382.48 }, note: 'C.12 — Longitude akhir (WGS-84, DMS seragam; engine)' },
  ],
  circles: [
    // hlm 348 — A.2 (belahan dari input pengguna)
    { id: 'A.2-lat-N', page: 348, option: 'N', source: { kind: 'coord', fieldId: 'A.2-lat' }, box: { x0: 416.14, x1: 424.31, y0: 612.09, y1: 624.58 }, note: 'A.2 — belahan latitude (N tercetak)' },
    { id: 'A.2-lat-S', page: 348, option: 'S', source: { kind: 'coord', fieldId: 'A.2-lat' }, box: { x0: 427.33, x1: 432.58, y0: 612.09, y1: 624.58 }, note: 'A.2 — belahan latitude (S tercetak)' },
    { id: 'A.2-lng-W', page: 348, option: 'W', source: { kind: 'coord', fieldId: 'A.2-lng' }, box: { x0: 523.82, x1: 534.32, y0: 612.09, y1: 624.58 }, note: 'A.2 — belahan longitude (W tercetak)' },
    { id: 'A.2-lng-E', page: 348, option: 'E', source: { kind: 'coord', fieldId: 'A.2-lng' }, box: { x0: 537.00, x1: 542.25, y0: 612.09, y1: 624.58 }, note: 'A.2 — belahan longitude (E tercetak)' },
    // hlm 348 — B.14 (belahan dari hasil engine; kosong bila heading tak diketahui)
    { id: 'B.14-lat-N', page: 348, option: 'N', source: { kind: 'coord', fieldId: 'B.14-lat' }, box: { x0: 421.41, x1: 429.58, y0: 110.11, y1: 122.61 }, note: 'B.14 — belahan latitude (N tercetak)' },
    { id: 'B.14-lat-S', page: 348, option: 'S', source: { kind: 'coord', fieldId: 'B.14-lat' }, box: { x0: 432.61, x1: 437.86, y0: 110.11, y1: 122.61 }, note: 'B.14 — belahan latitude (S tercetak)' },
    { id: 'B.14-lng-W', page: 348, option: 'W', source: { kind: 'coord', fieldId: 'B.14-lng' }, box: { x0: 526.17, x1: 536.67, y0: 110.11, y1: 122.61 }, note: 'B.14 — belahan longitude (W tercetak)' },
    { id: 'B.14-lng-E', page: 348, option: 'E', source: { kind: 'coord', fieldId: 'B.14-lng' }, box: { x0: 539.35, x1: 544.60, y0: 110.11, y1: 122.61 }, note: 'B.14 — belahan longitude (E tercetak)' },
    // hlm 348 — lingkaran header Search plan mengikuti kunci id.searchPlan
    // (sama dengan worksheet AWA — default "A" seed store; aturan C.2
    // decision: tergambar bila nilai kunci = opsi).
    { id: 'header-plan-A', page: 348, option: 'A', source: { kind: 'decision', storeKey: 'id.searchPlan' }, box: { x0: 488.69, x1: 495.70, y0: 719.09, y1: 731.59 }, note: 'Header — Search plan A (tergambar bila id.searchPlan = "A")' },
    { id: 'header-plan-B', page: 348, option: 'B', source: { kind: 'decision', storeKey: 'id.searchPlan' }, box: { x0: 498.62, x1: 505.03, y0: 719.09, y1: 731.59 }, note: 'Header — Search plan B (tergambar bila id.searchPlan = "B")' },
    { id: 'header-plan-C', page: 348, option: 'C', source: { kind: 'decision', storeKey: 'id.searchPlan' }, box: { x0: 507.95, x1: 514.95, y0: 719.09, y1: 731.59 }, note: 'Header — Search plan C (tergambar bila id.searchPlan = "C")' },
    // hlm 349 — C.1 Bailout position LKP/EIP/GP (identitas, menunggu store v2)
    { id: 'C.1-LKP', page: 349, option: 'LKP', source: { kind: 'identity', field: 'bailout-position' }, box: { x0: 459.22, x1: 476.51, y0: 740.69, y1: 753.18 }, note: 'C.1 — Last known position (menunggu store v2)' },
    { id: 'C.1-EIP', page: 349, option: 'EIP', source: { kind: 'identity', field: 'bailout-position' }, box: { x0: 459.22, x1: 472.88, y0: 728.19, y1: 740.69 }, note: 'C.1 — Estimated incident position (menunggu store v2)' },
    { id: 'C.1-GP', page: 349, option: 'GP', source: { kind: 'identity', field: 'bailout-position' }, box: { x0: 459.22, x1: 473.12, y0: 715.70, y1: 728.19 }, note: 'C.1 — Glide position (menunggu store v2)' },
    // hlm 349 — C.3 (belahan dari input pengguna)
    { id: 'C.3-lat-N', page: 349, option: 'N', source: { kind: 'coord', fieldId: 'C.3-lat' }, box: { x0: 444.48, x1: 452.65, y0: 658.19, y1: 670.68 }, note: 'C.3 — belahan latitude (N tercetak)' },
    { id: 'C.3-lat-S', page: 349, option: 'S', source: { kind: 'coord', fieldId: 'C.3-lat' }, box: { x0: 455.68, x1: 460.93, y0: 658.19, y1: 670.68 }, note: 'C.3 — belahan latitude (S tercetak)' },
    { id: 'C.3-lng-W', page: 349, option: 'W', source: { kind: 'coord', fieldId: 'C.3-lng' }, box: { x0: 554.49, x1: 564.99, y0: 658.19, y1: 670.68 }, note: 'C.3 — belahan longitude (W tercetak)' },
    { id: 'C.3-lng-E', page: 349, option: 'E', source: { kind: 'coord', fieldId: 'C.3-lng' }, box: { x0: 567.68, x1: 572.93, y0: 658.19, y1: 670.68 }, note: 'C.3 — belahan longitude (E tercetak)' },
    // hlm 349 — C.12 (belahan dari hasil engine)
    { id: 'C.12-lat-N', page: 349, option: 'N', source: { kind: 'coord', fieldId: 'C.12-lat' }, box: { x0: 444.51, x1: 452.68, y0: 380.69, y1: 393.19 }, note: 'C.12 — belahan latitude (N tercetak)' },
    { id: 'C.12-lat-S', page: 349, option: 'S', source: { kind: 'coord', fieldId: 'C.12-lat' }, box: { x0: 455.71, x1: 460.96, y0: 380.69, y1: 393.19 }, note: 'C.12 — belahan latitude (S tercetak)' },
    { id: 'C.12-lng-W', page: 349, option: 'W', source: { kind: 'coord', fieldId: 'C.12-lng' }, box: { x0: 554.52, x1: 565.02, y0: 380.69, y1: 393.19 }, note: 'C.12 — belahan longitude (W tercetak)' },
    { id: 'C.12-lng-E', page: 349, option: 'E', source: { kind: 'coord', fieldId: 'C.12-lng' }, box: { x0: 567.70, x1: 572.95, y0: 380.69, y1: 393.19 }, note: 'C.12 — belahan longitude (E tercetak)' },
  ],
} as const satisfies IamsarFormDef;

export type IamsarAdwFieldId = (typeof IAMSAR_ADW_FORM.fields)[number]['id'];

const fmt = (v: number | null | undefined, d = 1): string =>
  v === null || v === undefined || !Number.isFinite(v) ? '' : v.toFixed(d);

/**
 * Angka hasil hitung dengan maksimal 4 desimal — SAMA dengan worksheet ADW
 * AusSAR (AeronauticalDriftWorksheet.formatNum4): koma pendek tampil apa
 * adanya, koma panjang dibulatkan ke 4 desimal dan nol di akhir dipangkas
 * (4797.5 → "4797.5"; 8.128999… → "8.129"; 25.743333… → "25.7433").
 * Dipakai kotak B.7 worksheet K-6 agar layar = ekspor = AusSAR.
 */
const formatNum4 = (v: number | null | undefined): string => {
  if (v === null || v === undefined || !Number.isFinite(v)) return '';
  return v
    .toFixed(4)
    .replace(/(\.\d*?)0+$/, '$1')
    .replace(/\.$/, '');
};

/** Pass aktif part B (keputusan tampilan; kunci 'adw.pass' = 'p1'|'p2'). */
export function adwActivePass(store: { values: Record<string, string> }): 'p1' | 'p2' {
  return store.values['adw.pass'] === 'p2' ? 'p2' : 'p1';
}

/** Kunci store baris part B untuk pass aktif ('adw.p1.B.1' dst.). */
export function adwPassKey(pass: 'p1' | 'p2', fieldId: string): string {
  return `adw.${pass}.${fieldId}`;
}

/**
 * Nilai overlay per field — MURNI. Part B membaca pass AKTIF; hasil engine
 * pass aktif diambil dari results.adwPass1/adwPass2 sesuai 'adw.pass'.
 * Kotak input: override tercatat > ketikan operator/AI (kunci store) >
 * derivasi header kosong yang SAMAKAN worksheet AWA (aturan b.2).
 */
export function resolveAdwFieldValue(field: IamsarFormField, ctx: IamsarResolveContext): string {
  const { store, results } = ctx;
  if (field.kind === 'unbound') return '';
  const pass = adwActivePass(store);
  const passResult = pass === 'p1' ? results.adwPass1 : results.adwPass2;
  if (field.kind === 'input') {
    // Part B: kunci per pass ('adw.p1.B.1' dst.); kotak lain kunci langsung.
    if (['B.1', 'B.2', 'B.4', 'B.5', 'B.9'].includes(field.id)) {
      return lookupValue(store, adwPassKey(pass, field.id));
    }
    const manual = field.storeKey ? lookupValue(store, field.storeKey) : '';
    if (manual.trim() !== '') return manual;
    // DERIVASI OTOMATIS kotak header yang KOSONG — sumber derivasi sama
    // dengan worksheet AWA (./identityHeader), sehingga kedua worksheet
    // selalu menampilkan nilai identik: Case/Datum number "01", Date =
    // TANGGAL SAAT INPUT MMDD Basarnas (instruksi operator), Search plan "A".
    // Baris part B/C tak punya derivasi → tetap kosong tanpa rekaan.
    return deriveIamsarIdentityHeader(field.id, (k) => lookupValue(store, k));
  }
  // computed
  const awaDir = results.awa?.awaDirDegT ?? null;
  const awaSpd = results.awa?.awaSpeedKts ?? null;
  switch (field.id) {
    case 'B.3':
      return lookupComputed(store, 'adw.B.3', fmt(passResult?.altLossFt ?? null, 0));
    case 'B.6': {
      // pass 1: engine (TASg×101)/gr — maks 4 desimal, nol akhir dipangkas
      // (formatNum4) SAMA dengan worksheet AusSAR & catatan penjabaran B.7;
      // pass 2: tabel N-13 (input manual)
      const engine = pass === 'p1'
        ? formatNum4(passResult?.ratedFtMin)
        : lookupValue(store, adwPassKey(pass, 'B.6'));
      return lookupComputed(store, 'adw.B.6', engine);
    }
    case 'B.7':
      // Pembulatan gaya worksheet AusSAR: maks 4 desimal, nol akhir dipangkas.
      return lookupComputed(store, 'adw.B.7', formatNum4(passResult?.tdMin));
    case 'B.8':
      return lookupComputed(store, 'adw.B.8', fmt(passResult?.dgNm ?? null, 1));
    case 'B.10-dir':
      return lookupComputed(store, 'adw.B.10-dir', fmt(awaDir));
    case 'B.10-spd':
      return lookupComputed(store, 'adw.B.10-spd', fmt(awaSpd, 2));
    case 'B.11-dir':
      return lookupComputed(store, 'adw.B.11-dir', fmt(passResult?.ddDirDegT ?? null));
    case 'B.11-dist':
      return lookupComputed(store, 'adw.B.11-dist', fmt(passResult?.ddNm ?? null, 1));
    case 'B.12-dir':
      return lookupComputed(store, 'adw.B.12-dir', fmt(passResult?.daDirDegT ?? null));
    case 'B.12-dist':
      return lookupComputed(store, 'adw.B.12-dist', fmt(passResult?.daNm ?? null, 1));
    case 'B.13-date':
      return lookupComputed(store, 'adw.B.13-date', lookupValue(store, 'adw.A.1-date'));
    case 'B.13-time':
      return lookupComputed(
        store,
        'adw.B.13-time',
        passResult?.tdMin !== null && passResult
          ? addMinutesToHhmm(lookupValue(store, 'adw.A.1-time'), passResult.tdMin) ?? ''
          : '',
      );
    case 'B.14-lat': {
      const pos = passResult?.endPos ?? null;
      return lookupComputed(store, 'adw.B.14-lat', pos ? formatDmsDisplay(pos.lat, 'lat').text : '');
    }
    case 'B.14-lng': {
      const pos = passResult?.endPos ?? null;
      return lookupComputed(store, 'adw.B.14-lng', pos ? formatDmsDisplay(pos.lng, 'lng').text : '');
    }
    case 'C.6':
      return lookupComputed(store, 'adw.C.6', fmt(results.adwC?.altLossFt ?? null, 0));
    case 'C.7-dir':
      return lookupComputed(store, 'adw.C.7-dir', fmt(awaDir));
    case 'C.7-spd':
      return lookupComputed(store, 'adw.C.7-spd', fmt(awaSpd, 2));
    case 'C.10-dir':
      return lookupComputed(store, 'adw.C.10-dir', fmt(results.adwC?.dpDirDegT ?? null));
    case 'C.10-dist':
      return lookupComputed(store, 'adw.C.10-dist', fmt(results.adwC?.dpNm ?? null, 1));
    case 'C.12-lat': {
      const pos = results.adwC?.endPos ?? null;
      return lookupComputed(store, 'adw.C.12-lat', pos ? formatDmsDisplay(pos.lat, 'lat').text : '');
    }
    case 'C.12-lng': {
      const pos = results.adwC?.endPos ?? null;
      return lookupComputed(store, 'adw.C.12-lng', pos ? formatDmsDisplay(pos.lng, 'lng').text : '');
    }
    default:
      return '';
  }
}
