/**
 * KOTAK ISIAN WORKSHEET ASLI AusSAR v3 — kalibrasi presisi dari GEOMETRI
 * PDF asli (pdfplumber). Kolom = sel penuh; baris ber-band tinggi (WS1/2/3/4/8)
 * membawa `yt` (batas atas band) agar overlay digambar di TENGAH vertikal
 * band baris. Koordinat PT halaman, y-NAIK; y = H − ytop GARIS ISIAN.
 * DIHASILKAN scripts/aussar_boxes_gen.py — jangan edit manual.
 *
 * `align: 'start'` (pengecualian manual, bukan hasil generator): teks isian
 * digambar RATA KIRI kotak (padding B.6) alih-alih rata tengah — dipakai
 * kotak header yang blank-nya sangat lebar (hdr-object WS 2/WS 8) agar
 * nilai tetap dekat labelnya, bukan "melayang" di tengah blank (keluhan
 * operator: Search Object WS8 jadi jauh setelah kotak dilebarkan).
 */
export interface AusSarBox { x0: number; x1: number; y: number; yt?: number; align?: 'start' }

export const AUS_SAR_PAGE_SIZE: Record<string, { w: number; h: number }> = {
  'awa': { w: 653.622, h: 900.236 },
  'adw': { w: 653.622, h: 900.236 },
  'asw': { w: 651.968, h: 898.583 },
  'ws1': { w: 595, h: 842 },
  'ws2': { w: 595, h: 842 },
  'ws3': { w: 595, h: 842 },
  'ws4': { w: 842, h: 595 },
  'ws8': { w: 595, h: 842 },
  'est-air': { w: 595.2, h: 841.68 },
  'est-mar': { w: 595.2, h: 841.68 },
};

export const AUS_SAR_BOXES: Record<string, Record<string, AusSarBox>> = {
  'awa': {
    'hdr-title': { x0: 115.6, x1: 323.7, y: 754.2 },
    'hdr-number': { x0: 391.6, x1: 431.7, y: 754.2 },
    'hdr-date': { x0: 458.6, x1: 553.6, y: 754.2 },
    'hdr-planner': { x0: 142.1, x1: 323.7, y: 733.7 },
    'hdr-datum': { x0: 400.3, x1: 431.7, y: 733.7 },
    'hdr-plan': { x0: 518.7, x1: 553.6, y: 733.7 },
    'obs-alt-0': { x0: 71.7, x1: 128.0, y: 632.8 },
    'obs-low-0': { x0: 152.0, x1: 176.9, y: 632.8 },
    'obs-high-0': { x0: 188.0, x1: 208.3, y: 632.8 },
    'obs-kft-0': { x0: 232.3, x1: 288.6, y: 632.8 },
    'obs-dir-0': { x0: 312.6, x1: 352.0, y: 632.8 },
    'obs-spd-0': { x0: 393.0, x1: 431.0, y: 632.8 },
    'obs-con-0': { x0: 473.3, x1: 524.0, y: 632.8 },
    'obs-alt-1': { x0: 71.7, x1: 128.0, y: 614.1 },
    'obs-low-1': { x0: 152.0, x1: 176.9, y: 614.1 },
    'obs-high-1': { x0: 188.0, x1: 208.3, y: 614.1 },
    'obs-kft-1': { x0: 232.3, x1: 288.6, y: 614.1 },
    'obs-dir-1': { x0: 312.6, x1: 352.0, y: 614.1 },
    'obs-spd-1': { x0: 393.0, x1: 431.0, y: 614.1 },
    'obs-con-1': { x0: 473.3, x1: 524.0, y: 614.1 },
    'obs-alt-2': { x0: 71.7, x1: 128.0, y: 595.4 },
    'obs-low-2': { x0: 152.0, x1: 176.9, y: 595.4 },
    'obs-high-2': { x0: 188.0, x1: 208.3, y: 595.4 },
    'obs-kft-2': { x0: 232.3, x1: 288.6, y: 595.4 },
    'obs-dir-2': { x0: 312.6, x1: 352.0, y: 595.4 },
    'obs-spd-2': { x0: 393.0, x1: 431.0, y: 595.4 },
    'obs-con-2': { x0: 473.3, x1: 524.0, y: 595.4 },
    'obs-alt-3': { x0: 71.7, x1: 128.0, y: 576.7 },
    'obs-low-3': { x0: 152.0, x1: 176.9, y: 576.7 },
    'obs-high-3': { x0: 188.0, x1: 208.3, y: 576.7 },
    'obs-kft-3': { x0: 232.3, x1: 288.6, y: 576.7 },
    'obs-dir-3': { x0: 312.6, x1: 352.0, y: 576.7 },
    'obs-spd-3': { x0: 393.0, x1: 431.0, y: 576.7 },
    'obs-con-3': { x0: 473.3, x1: 524.0, y: 576.7 },
    'obs-alt-4': { x0: 71.7, x1: 128.0, y: 558.0 },
    'obs-low-4': { x0: 152.0, x1: 176.9, y: 558.0 },
    'obs-high-4': { x0: 188.0, x1: 208.3, y: 558.0 },
    'obs-kft-4': { x0: 232.3, x1: 288.6, y: 558.0 },
    'obs-dir-4': { x0: 312.6, x1: 352.0, y: 558.0 },
    'obs-spd-4': { x0: 393.0, x1: 431.0, y: 558.0 },
    'obs-con-4': { x0: 473.3, x1: 524.0, y: 558.0 },
    'obs-alt-5': { x0: 71.7, x1: 128.0, y: 539.3 },
    'obs-low-5': { x0: 152.0, x1: 176.9, y: 539.3 },
    'obs-high-5': { x0: 188.0, x1: 208.3, y: 539.3 },
    'obs-kft-5': { x0: 232.3, x1: 288.6, y: 539.3 },
    'obs-dir-5': { x0: 312.6, x1: 352.0, y: 539.3 },
    'obs-spd-5': { x0: 393.0, x1: 431.0, y: 539.3 },
    'obs-con-5': { x0: 473.3, x1: 524.0, y: 539.3 },
    'obs-alt-6': { x0: 71.7, x1: 128.0, y: 520.6 },
    'obs-low-6': { x0: 152.0, x1: 176.9, y: 520.6 },
    'obs-high-6': { x0: 188.0, x1: 208.3, y: 520.6 },
    'obs-kft-6': { x0: 232.3, x1: 288.6, y: 520.6 },
    'obs-dir-6': { x0: 312.6, x1: 352.0, y: 520.6 },
    'obs-spd-6': { x0: 393.0, x1: 431.0, y: 520.6 },
    'obs-con-6': { x0: 473.3, x1: 524.0, y: 520.6 },
    'obs-alt-7': { x0: 71.7, x1: 128.0, y: 501.9 },
    'obs-low-7': { x0: 152.0, x1: 176.9, y: 501.9 },
    'obs-high-7': { x0: 188.0, x1: 208.3, y: 501.9 },
    'obs-kft-7': { x0: 232.3, x1: 288.6, y: 501.9 },
    'obs-dir-7': { x0: 312.6, x1: 352.0, y: 501.9 },
    'obs-spd-7': { x0: 393.0, x1: 431.0, y: 501.9 },
    'obs-con-7': { x0: 473.3, x1: 524.0, y: 501.9 },
    'total-alt-loss': { x0: 232.3, x1: 300.6, y: 458.2 },
    'vector-sum-dir': { x0: 393.0, x1: 452.0, y: 458.0 },
    'vector-sum-spd': { x0: 473.3, x1: 526.0, y: 458.2 },
    'awa-dir': { x0: 312.6, x1: 368.6, y: 418.7 },
    'awa-spd': { x0: 393.0, x1: 445.1, y: 418.8 },
  },
  'asw': {
    'hdr-title': { x0: 147.2, x1: 351.2, y: 741.4 },
    'hdr-number': { x0: 419.1, x1: 498.1, y: 741.4 },
    'hdr-date': { x0: 525.0, x1: 581.1, y: 741.4 },
    'hdr-planner': { x0: 169.6, x1: 351.2, y: 720.9 },
    'hdr-datum': { x0: 427.8, x1: 459.2, y: 720.9 },
    'hdr-plan': { x0: 549.1, x1: 581.1, y: 720.9 },
    'obs-hours-0': { x0: 259.8, x1: 312.0, y: 604.0 },
    'obs-time-0': { x0: 99.2, x1: 155.5, y: 604.0 },
    'obs-from-0': { x0: 179.5, x1: 204.4, y: 604.0 },
    'obs-to-0': { x0: 215.5, x1: 235.8, y: 604.0 },
    'obs-dir-0': { x0: 340.2, x1: 379.0, y: 604.0 },
    'obs-spd-0': { x0: 420.5, x1: 459.0, y: 604.0 },
    'obs-con-0': { x0: 500.8, x1: 547.0, y: 604.0 },
    'obs-hours-1': { x0: 259.8, x1: 312.0, y: 585.3 },
    'obs-time-1': { x0: 99.2, x1: 155.5, y: 585.3 },
    'obs-from-1': { x0: 179.5, x1: 204.4, y: 585.3 },
    'obs-to-1': { x0: 215.5, x1: 235.8, y: 585.3 },
    'obs-dir-1': { x0: 340.2, x1: 379.0, y: 585.3 },
    'obs-spd-1': { x0: 420.5, x1: 459.0, y: 585.3 },
    'obs-con-1': { x0: 500.8, x1: 547.0, y: 585.3 },
    'obs-hours-2': { x0: 259.8, x1: 312.0, y: 566.6 },
    'obs-time-2': { x0: 99.2, x1: 155.5, y: 566.6 },
    'obs-from-2': { x0: 179.5, x1: 204.4, y: 566.6 },
    'obs-to-2': { x0: 215.5, x1: 235.8, y: 566.6 },
    'obs-dir-2': { x0: 340.2, x1: 379.0, y: 566.6 },
    'obs-spd-2': { x0: 420.5, x1: 459.0, y: 566.6 },
    'obs-con-2': { x0: 500.8, x1: 547.0, y: 566.6 },
    'obs-hours-3': { x0: 259.8, x1: 312.0, y: 547.9 },
    'obs-time-3': { x0: 99.2, x1: 155.5, y: 547.9 },
    'obs-from-3': { x0: 179.5, x1: 204.4, y: 547.9 },
    'obs-to-3': { x0: 215.5, x1: 235.8, y: 547.9 },
    'obs-dir-3': { x0: 340.2, x1: 379.0, y: 547.9 },
    'obs-spd-3': { x0: 420.5, x1: 459.0, y: 547.9 },
    'obs-con-3': { x0: 500.8, x1: 547.0, y: 547.9 },
    'obs-hours-4': { x0: 259.8, x1: 312.0, y: 529.2 },
    'obs-time-4': { x0: 99.2, x1: 155.5, y: 529.2 },
    'obs-from-4': { x0: 179.5, x1: 204.4, y: 529.2 },
    'obs-to-4': { x0: 215.5, x1: 235.8, y: 529.2 },
    'obs-dir-4': { x0: 340.2, x1: 379.0, y: 529.2 },
    'obs-spd-4': { x0: 420.5, x1: 459.0, y: 529.2 },
    'obs-con-4': { x0: 500.8, x1: 547.0, y: 529.2 },
    'obs-hours-5': { x0: 259.8, x1: 312.0, y: 510.5 },
    'obs-time-5': { x0: 99.2, x1: 155.5, y: 510.5 },
    'obs-from-5': { x0: 179.5, x1: 204.4, y: 510.5 },
    'obs-to-5': { x0: 215.5, x1: 235.8, y: 510.5 },
    'obs-dir-5': { x0: 340.2, x1: 379.0, y: 510.5 },
    'obs-spd-5': { x0: 420.5, x1: 459.0, y: 510.5 },
    'obs-con-5': { x0: 500.8, x1: 547.0, y: 510.5 },
    'obs-hours-6': { x0: 259.8, x1: 312.0, y: 491.8 },
    'obs-time-6': { x0: 99.2, x1: 155.5, y: 491.8 },
    'obs-from-6': { x0: 179.5, x1: 204.4, y: 491.8 },
    'obs-to-6': { x0: 215.5, x1: 235.8, y: 491.8 },
    'obs-dir-6': { x0: 340.2, x1: 379.0, y: 491.8 },
    'obs-spd-6': { x0: 420.5, x1: 459.0, y: 491.8 },
    'obs-con-6': { x0: 500.8, x1: 547.0, y: 491.8 },
    'obs-hours-7': { x0: 259.8, x1: 312.0, y: 473.1 },
    'obs-time-7': { x0: 99.2, x1: 155.5, y: 473.1 },
    'obs-from-7': { x0: 179.5, x1: 204.4, y: 473.1 },
    'obs-to-7': { x0: 215.5, x1: 235.8, y: 473.1 },
    'obs-dir-7': { x0: 340.2, x1: 379.0, y: 473.1 },
    'obs-spd-7': { x0: 420.5, x1: 459.0, y: 473.1 },
    'obs-con-7': { x0: 500.8, x1: 547.0, y: 473.1 },
    'total-hours': { x0: 259.8, x1: 324.0, y: 429.4 },
    'vector-dir': { x0: 420.5, x1: 475.0, y: 429.3 },
    'vector-nm': { x0: 500.8, x1: 547.0, y: 429.4 },
    'asw-dir': { x0: 420.5, x1: 476.0, y: 389.9 },
    'asw-spd': { x0: 500.8, x1: 553.0, y: 390.1 },
    'aswv': { x0: 500.8, x1: 553.0, y: 328.2 },
    'aswdve': { x0: 500.8, x1: 553.0, y: 309.5 },
  },
  'adw': {
    'hdr-title': { x0: 115.6, x1: 323.7, y: 742.2 },
    'hdr-number': { x0: 388.7, x1: 467.7, y: 742.2 },
    'hdr-date': { x0: 494.6, x1: 553.6, y: 742.2 },
    'hdr-planner': { x0: 142.1, x1: 323.7, y: 721.7 },
    'hdr-datum': { x0: 397.3, x1: 431.7, y: 721.7 },
    'hdr-plan': { x0: 518.7, x1: 553.6, y: 721.7 },
    // Permintaan operator: blank garis bawah Search object cuma sampai 323.7,
    // tapi space di kanannya kosong (pdfplumber: label 'Search object'
    // 71.7–132.2, TIDAK ada teks/garis lain di band y=688) — kotak DIPERLUAS
    // sampai tepi kanan tabel header (553.6, sejajar hdr-date) walau tanpa
    // garis bawah, supaya font Search object tidak terlalu kecil. RATA KIRI
    // (align 'start') agar nilai tetap menempel labelnya, bukan melayang
    // di tengah blank lebar.
    'hdr-object': { x0: 135.2, x1: 553.6, y: 688.7, align: 'start' },
    'A-datetime': { x0: 341.7, x1: 411.7, y: 637.2 },
    'incident-ll': { x0: 341.7, x1: 411.7, y: 614.7 },
    'incident-ll-lng': { x0: 451.7, x1: 521.7, y: 614.7 },
    'B-altmax': { x0: 451.7, x1: 521.7, y: 530.2 },
    'B-altmin': { x0: 451.7, x1: 521.7, y: 507.7 },
    'B-altloss': { x0: 451.7, x1: 521.7, y: 485.2 },
    'B-gr': { x0: 451.7, x1: 521.7, y: 450.2 },
    'B-tas': { x0: 451.7, x1: 521.7, y: 427.7 },
    'B-rod': { x0: 451.7, x1: 521.7, y: 392.7 },
    'B-td': { x0: 451.7, x1: 521.7, y: 370.2 },
    'B-dg': { x0: 451.7, x1: 521.7, y: 347.7 },
    'B-hdg': { x0: 451.7, x1: 521.7, y: 325.2 },
    'B-awa-dir': { x0: 341.7, x1: 411.7, y: 290.2 },
    'B-awa-spd': { x0: 451.7, x1: 521.7, y: 290.2 },
    'B-dw-dir': { x0: 341.7, x1: 411.7, y: 255.2 },
    'B-dw-nm': { x0: 451.7, x1: 521.7, y: 255.2 },
    'B-ag-dir': { x0: 341.7, x1: 411.7, y: 220.2 },
    'B-ag-nm': { x0: 451.7, x1: 521.7, y: 220.2 },
    'B-endll': { x0: 341.7, x1: 411.7, y: 112.7 },
    'B-endll-lng': { x0: 451.7, x1: 521.7, y: 112.7 },
    'B-endtime': { x0: 341.7, x1: 411.7, y: 185.2 },
  },
  'ws1': {
    // Kalibrasi X = sel nilai ASLI WORKSHEET.pdf hal. 1 (identik registry
    // forms/ws1.ts hasil ekstraksi path vektor) — sebelumnya x0 memakai batas
    // label sehingga teks bergeser ke kiri dan sisi kanan sel tampak kosong.
    // Y tetap dari kalibrasi baseline lama (sudah sejajar baris).
    'target': { x0: 228.8, x1: 571.6, y: 726.3, yt: 752.3 },
    'lkp': { x0: 228.8, x1: 571.6, y: 700.3, yt: 726.3 },
    'a-time': { x0: 228.8, x1: 571.6, y: 674.3, yt: 700.3 },
    'hours': { x0: 228.8, x1: 571.6, y: 648.3, yt: 674.3 },
    'sc-dir': { x0: 228.8, x1: 323.8, y: 608.6, yt: 634.6 },
    'sc-spd': { x0: 348.1, x1: 446.9, y: 608.6, yt: 634.6 },
    'sc-dist': { x0: 474.7, x1: 553.4, y: 582.6, yt: 608.6 },
    'sw-dir': { x0: 228.8, x1: 264.1, y: 538.9, yt: 564.9 },
    'sw-spd': { x0: 288.5, x1: 320.6, y: 538.9, yt: 564.9 },
    'wc': { x0: 496.4, x1: 555.2, y: 486.9, yt: 512.9 },
    'lw-l': { x0: 267.4, x1: 372.7, y: 420.9, yt: 445.4 },
    'lw-r': { x0: 448.7, x1: 527.4, y: 420.9, yt: 445.4 },
    'lw-spd': { x0: 393.0, x1: 432.0, y: 388.3, yt: 420.9 },
    'lw-dist': { x0: 440.2, x1: 503.3, y: 363.8, yt: 388.3 },
    'dl': { x0: 219.3, x1: 285.1, y: 321.9, yt: 346.3 },
    'dr': { x0: 480.5, x1: 555.4, y: 321.9, yt: 346.3 },
    'del': { x0: 219.3, x1: 285.1, y: 297.3, yt: 321.9 },
    'der': { x0: 480.5, x1: 555.4, y: 297.3, yt: 321.9 },
    'de': { x0: 422.5, x1: 571.6, y: 271.3, yt: 297.3 },
    'x-err': { x0: 309.3, x1: 409.6, y: 227.7, yt: 251.2 },
    'y-err': { x0: 309.3, x1: 409.6, y: 204.3, yt: 227.7 },
    'e': { x0: 300.3, x1: 571.6, y: 163.0, yt: 186.4 },
    'fs': { x0: 166.0, x1: 253.0, y: 125.7, yt: 149.2 },
    'r': { x0: 246.3, x1: 343.6, y: 102.3, yt: 125.7 },
    'r-round': { x0: 246.3, x1: 343.6, y: 78.7, yt: 102.3 },
    'ao': { x0: 246.3, x1: 343.6, y: 55.2, yt: 78.7 },
    // Baris Sea current vector/distance (X = registry forms/ws1.ts)
    'scv-dir': { x0: 228.8, x1: 268.2, y: 582.6, yt: 608.6 },
    'scv-spd': { x0: 292.5, x1: 333.5, y: 582.6, yt: 608.6 },
    'scv-hours': { x0: 373.5, x1: 438.9, y: 582.6, yt: 608.6 },
    // Baris Reciprocal of Surface Winds (b) & Reciprocal −30°T
    'recip-dir': { x0: 228.8, x1: 264.9, y: 512.4, yt: 538.4 },
    // Slot asli antara '(T)' (berakhir 285.2) dan 'knots' (mulai 325.3)
    'recip-spd': { x0: 287.0, x1: 323.5, y: 512.4, yt: 538.4 },
    'recip30-dir': { x0: 392.3, x1: 446.6, y: 512.4, yt: 538.4 },
    'recip30-spd': { x0: 470.9, x1: 534.1, y: 512.4, yt: 538.4 },
    // Baris Wind current vector (a hours × knots, Figure I-1)
    'wc-hours': { x0: 228.8, x1: 270.5, y: 486.9, yt: 512.9 },
    'wc-spd': { x0: 319.0, x1: 357.8, y: 486.9, yt: 512.9 },
    'wc-dir': { x0: 433.5, x1: 472.1, y: 486.9, yt: 512.9 },
    // Baris Leeway angles (divergence): Reciprocal SW (b) & ± divergensi
    'lw-recip-dir': { x0: 346.4, x1: 380.5, y: 445.4, yt: 469.9 },
    'lw-div': { x0: 420.8, x1: 528.1, y: 445.4, yt: 469.9 },
    // Baris Leeway speed: Multiplier × Wind Speed ± Modifier = LW
    'lw-mult': { x0: 236.0, x1: 270.0, y: 388.3, yt: 420.9 },
    'lw-windspd': { x0: 312.8, x1: 338.2, y: 388.3, yt: 420.9 },
    'lw-mod': { x0: 455.0, x1: 486.0, y: 388.3, yt: 420.9 },
    // Hasil LW di KANAN teks tercetak 'Modifier=' (x 487.3–520.4) — jangan
    // melewati 523 agar tidak nempel '=' (umpan balik operator).
    'lw-speed': { x0: 523.0, x1: 571.0, y: 388.3, yt: 420.9 },
    // Distance Left/Right (jarak L–R)
    'distLR': { x0: 147.5, x1: 195.1, y: 271.3, yt: 297.3 },
    // Baris Leeway distance: slot Leeway speed & (a) hrs (kalibrasi teks PDF)
    'lw-spd2': { x0: 286.0, x1: 345.0, y: 363.8, yt: 388.3 },
    'lw-hours': { x0: 364.0, x1: 417.0, y: 363.8, yt: 388.3 },
    // Safety factor — kotak opsi tercetak (1.1/1.6/2.0/2.3/2.5) untuk dilingkari
    'fs-1.1': { x0: 256.4, x1: 269.9, y: 132.5, yt: 145.0 },
    'fs-1.6': { x0: 293.5, x1: 307.0, y: 132.5, yt: 145.0 },
    'fs-2.0': { x0: 330.6, x1: 344.1, y: 132.5, yt: 145.0 },
    'fs-2.3': { x0: 367.7, x1: 381.2, y: 132.5, yt: 145.0 },
    'fs-2.5': { x0: 405.4, x1: 418.9, y: 132.5, yt: 145.0 },
  },
  'ws2': {
    'wu-0': { x0: 165.0, x1: 249.3, y: 629.7, yt: 665.0 },
    'wu-1': { x0: 250.0, x1: 334.4, y: 629.7, yt: 665.0 },
    'wu-2': { x0: 335.2, x1: 419.5, y: 629.7, yt: 665.0 },
    'wu-3': { x0: 421.0, x1: 503.8, y: 629.7, yt: 665.0 },
    'fw-0': { x0: 165.0, x1: 249.3, y: 606.5, yt: 629.7 },
    'fw-1': { x0: 250.0, x1: 334.4, y: 606.5, yt: 629.7 },
    'fw-2': { x0: 335.2, x1: 419.5, y: 606.5, yt: 629.7 },
    'fw-3': { x0: 421.0, x1: 503.8, y: 606.5, yt: 629.7 },
    'fs-0': { x0: 165.0, x1: 249.3, y: 559.0, yt: 606.5 },
    'fs-1': { x0: 250.0, x1: 334.4, y: 559.0, yt: 606.5 },
    'fs-2': { x0: 335.2, x1: 419.5, y: 559.0, yt: 606.5 },
    'fs-3': { x0: 421.0, x1: 503.8, y: 559.0, yt: 606.5 },
    'ff-0': { x0: 165.0, x1: 249.3, y: 526.6, yt: 559.0 },
    'ff-1': { x0: 250.0, x1: 334.4, y: 526.6, yt: 559.0 },
    'ff-2': { x0: 335.2, x1: 419.5, y: 526.6, yt: 559.0 },
    'ff-3': { x0: 421.0, x1: 503.8, y: 526.6, yt: 559.0 },
    'w-0': { x0: 165.0, x1: 249.3, y: 500.4, yt: 526.6 },
    'w-1': { x0: 250.0, x1: 334.4, y: 500.4, yt: 526.6 },
    'w-2': { x0: 335.2, x1: 419.5, y: 500.4, yt: 526.6 },
    'w-3': { x0: 421.0, x1: 503.8, y: 500.4, yt: 526.6 },
    's-0': { x0: 165.0, x1: 249.3, y: 474.1, yt: 500.4 },
    's-1': { x0: 250.0, x1: 334.4, y: 474.1, yt: 500.4 },
    's-2': { x0: 335.2, x1: 419.5, y: 474.1, yt: 500.4 },
    's-3': { x0: 421.0, x1: 503.8, y: 474.1, yt: 500.4 },
    'c-0': { x0: 165.0, x1: 249.3, y: 447.9, yt: 474.1 },
    'c-1': { x0: 250.0, x1: 334.4, y: 447.9, yt: 474.1 },
    'c-2': { x0: 335.2, x1: 419.5, y: 447.9, yt: 474.1 },
    'c-3': { x0: 421.0, x1: 503.8, y: 447.9, yt: 474.1 },
    'pod-0': { x0: 165.0, x1: 249.3, y: 421.6, yt: 447.9 },
    'pod-1': { x0: 250.0, x1: 334.4, y: 421.6, yt: 447.9 },
    'pod-2': { x0: 335.2, x1: 419.5, y: 421.6, yt: 447.9 },
    'pod-3': { x0: 421.0, x1: 503.8, y: 421.6, yt: 447.9 },
    'a-0': { x0: 165.0, x1: 249.3, y: 395.4, yt: 421.6 },
    'a-1': { x0: 250.0, x1: 334.4, y: 395.4, yt: 421.6 },
    'a-2': { x0: 335.2, x1: 419.5, y: 395.4, yt: 421.6 },
    'a-3': { x0: 421.0, x1: 503.8, y: 395.4, yt: 421.6 },
    't-0': { x0: 165.0, x1: 249.3, y: 360.0, yt: 395.4 },
    't-1': { x0: 250.0, x1: 334.4, y: 360.0, yt: 395.4 },
    't-2': { x0: 335.2, x1: 419.5, y: 360.0, yt: 395.4 },
    't-3': { x0: 421.0, x1: 503.8, y: 360.0, yt: 395.4 },
    // Header baris 1 — KALIBRASI ULANG pdfplumber WORKSHEET.pdf hal. 2 (row
    // ytop 122 / ybot 131): label 'Search Platform' 17.5–82.0, titik 84.6–161.6,
    // label 'Search Platform TAS' 181.7–266.1, titik TAS 268.6–298.1, label
    // 'Search Object' 358.2–415.4, titik 417.9–500.1. Kotak overlay = area
    // KOSONG antara ujung label dan label berikutnya (gap ±3 pt) — isi tak
    // lagi menabrak teks template (keluhan operator: overlay nabrak label).
    // RATA KIRI (align 'start'): nilai mulai tepat setelah labelnya — platform
    // (blank 84.6–161.6) & TAS (blank 268.6–298.1) sehingga isian pendek
    // (mis. '90 knots') tetap menempel label, bukan melayang di tengah blank.
    'hdr-platform': { x0: 85.0, x1: 177.0, y: 711.0, align: 'start' },
    'hdr-tas': { x0: 270.0, x1: 353.0, y: 711.0, align: 'start' },
    // RATA KIRI (align 'start'): nilai mulai tepat setelah label 'Search
    // Object' (berakhir 415.4) — bukan di tengah blank 419–545 yang jauh.
    'hdr-object': { x0: 419.0, x1: 545.0, y: 711.0, align: 'start' },
    'hdr-visibility': { x0: 76.0, x1: 114.0, y: 690.3 },
    // Angin: blank ganda "Wind ..... / ..... Kts" (hal. 2: arah titik 205.4–233.0,
    // laju titik 235.6–263.0, 'Kts' mulai 265.5). Dilebarkan sedikit agar
    // '055°' (dengan simbol derajat) tetap muat pada ukuran font penuh.
    'hdr-wind-dir': { x0: 204.0, x1: 233.5, y: 690.3 },
    'hdr-wind': { x0: 237.0, x1: 264.0, y: 690.3 },
    'hdr-hours': { x0: 194.0, x1: 262.0, y: 338.7 },
    // Header Compiled By / Date — dari geometri WORKSHEET.pdf hal. 2
    'hdr-planner': { x0: 370.0, x1: 488.0, y: 780.1, yt: 790.5 },
    'hdr-date': { x0: 330.0, x1: 418.0, y: 748.1, yt: 758.5 },
    // Header Fatigue Factor "Yes or No" — kalibrasi posisi kata tercetak
    // WORKSHEET.pdf hal. 2 (Fitur 'Yes' 426.6–442.1, 'No' 460.2–471.7,
    // ytop 141.7 / ybot 151.8; sistem kotak = origin bawah-kiri).
    'fatigue-yes': { x0: 425.6, x1: 443.1, y: 689.2, yt: 701.3 },
    'fatigue-no': { x0: 459.2, x1: 472.7, y: 689.2, yt: 701.3 },
  },
  'ws3': {
    'wu-0': { x0: 225.1, x1: 309.5, y: 631.9, yt: 662.7 },
    'wu-1': { x0: 310.2, x1: 394.5, y: 631.9, yt: 662.7 },
    'wu-2': { x0: 395.2, x1: 479.8, y: 631.9, yt: 662.7 },
    'wu-3': { x0: 480.3, x1: 581.5, y: 631.9, yt: 662.7 },
    'fv-0': { x0: 225.1, x1: 309.5, y: 601.2, yt: 631.9 },
    'fv-1': { x0: 310.2, x1: 394.5, y: 601.2, yt: 631.9 },
    'fv-2': { x0: 395.2, x1: 479.8, y: 601.2, yt: 631.9 },
    'fv-3': { x0: 480.3, x1: 581.5, y: 601.2, yt: 631.9 },
    'ff-0': { x0: 225.1, x1: 309.5, y: 565.9, yt: 601.2 },
    'ff-1': { x0: 310.2, x1: 394.5, y: 565.9, yt: 601.2 },
    'ff-2': { x0: 395.2, x1: 479.8, y: 565.9, yt: 601.2 },
    'ff-3': { x0: 480.3, x1: 581.5, y: 565.9, yt: 601.2 },
    'w-0': { x0: 225.1, x1: 309.5, y: 539.6, yt: 565.9 },
    'w-1': { x0: 310.2, x1: 394.5, y: 539.6, yt: 565.9 },
    'w-2': { x0: 395.2, x1: 479.8, y: 539.6, yt: 565.9 },
    'w-3': { x0: 480.3, x1: 581.5, y: 539.6, yt: 565.9 },
    's-0': { x0: 225.1, x1: 309.5, y: 513.4, yt: 539.6 },
    's-1': { x0: 310.2, x1: 394.5, y: 513.4, yt: 539.6 },
    's-2': { x0: 395.2, x1: 479.8, y: 513.4, yt: 539.6 },
    's-3': { x0: 480.3, x1: 581.5, y: 513.4, yt: 539.6 },
    'c-0': { x0: 225.1, x1: 309.5, y: 487.1, yt: 513.4 },
    'c-1': { x0: 310.2, x1: 394.5, y: 487.1, yt: 513.4 },
    'c-2': { x0: 395.2, x1: 479.8, y: 487.1, yt: 513.4 },
    'c-3': { x0: 480.3, x1: 581.5, y: 487.1, yt: 513.4 },
    'pod-0': { x0: 225.1, x1: 309.5, y: 460.9, yt: 487.1 },
    'pod-1': { x0: 310.2, x1: 394.5, y: 460.9, yt: 487.1 },
    'pod-2': { x0: 395.2, x1: 479.8, y: 460.9, yt: 487.1 },
    'pod-3': { x0: 480.3, x1: 581.5, y: 460.9, yt: 487.1 },
    'a-0': { x0: 225.1, x1: 309.5, y: 434.6, yt: 460.9 },
    'a-1': { x0: 310.2, x1: 394.5, y: 434.6, yt: 460.9 },
    'a-2': { x0: 395.2, x1: 479.8, y: 434.6, yt: 460.9 },
    'a-3': { x0: 480.3, x1: 581.5, y: 434.6, yt: 460.9 },
    't-0': { x0: 225.1, x1: 309.5, y: 408.4, yt: 434.6 },
    't-1': { x0: 310.2, x1: 394.5, y: 408.4, yt: 434.6 },
    't-2': { x0: 395.2, x1: 479.8, y: 408.4, yt: 434.6 },
    't-3': { x0: 480.3, x1: 581.5, y: 408.4, yt: 434.6 },
    'hdr-object': { x0: 86.0, x1: 172.0, y: 719.3 },
    'hdr-vis': { x0: 83.0, x1: 124.0, y: 701.7 },
    'hdr-spd': { x0: 211.0, x1: 288.0, y: 384.9 },
    // Header Compiled By / Date — dari geometri WORKSHEET.pdf hal. 3
    'hdr-planner': { x0: 364.0, x1: 482.0, y: 780.1, yt: 790.5 },
    'hdr-date': { x0: 324.0, x1: 412.0, y: 754.1, yt: 764.5 },
    // Header Fatigue Factor "Yes or No" — kalibrasi kata tercetak WORKSHEET.pdf
    // hal. 3 ('Yes' 413.5–430.8, 'No' 450.7–463.5, ytop 111.6 / ybot 122.8).
    'fatigue-yes': { x0: 412.5, x1: 431.8, y: 718.2, yt: 731.4 },
    'fatigue-no': { x0: 449.7, x1: 464.5, y: 718.2, yt: 731.4 },
  },
  'ws8': {
    // Kalibrasi ulang dari garis baris WORKSHEET.pdf hal. 5 — grid digeser NAIK
    // satu baris (sebelumnya turun satu baris: baris Wu kosong).
    'wu-0': { x0: 161.6, x1: 245.6, y: 623.5, yt: 654.3 },
    'wu-1': { x0: 246.4, x1: 330.4, y: 623.5, yt: 654.3 },
    'wu-2': { x0: 331.1, x1: 415.2, y: 623.5, yt: 654.3 },
    'fw-0': { x0: 161.6, x1: 245.6, y: 600.4, yt: 623.5 },
    'fw-1': { x0: 246.4, x1: 330.4, y: 600.4, yt: 623.5 },
    'fw-2': { x0: 331.1, x1: 415.2, y: 600.4, yt: 623.5 },
    'ff-0': { x0: 161.6, x1: 245.6, y: 568.0, yt: 600.4 },
    'ff-1': { x0: 246.4, x1: 330.4, y: 568.0, yt: 600.4 },
    'ff-2': { x0: 331.1, x1: 415.2, y: 568.0, yt: 600.4 },
    'w-0': { x0: 161.6, x1: 245.6, y: 541.8, yt: 568.0 },
    'w-1': { x0: 246.4, x1: 330.4, y: 541.8, yt: 568.0 },
    'w-2': { x0: 331.1, x1: 415.2, y: 541.8, yt: 568.0 },
    's-0': { x0: 161.6, x1: 245.6, y: 515.5, yt: 541.8 },
    's-1': { x0: 246.4, x1: 330.4, y: 515.5, yt: 541.8 },
    's-2': { x0: 331.1, x1: 415.2, y: 515.5, yt: 541.8 },
    'c-0': { x0: 161.6, x1: 245.6, y: 489.3, yt: 515.5 },
    'c-1': { x0: 246.4, x1: 330.4, y: 489.3, yt: 515.5 },
    'c-2': { x0: 331.1, x1: 415.2, y: 489.3, yt: 515.5 },
    'pod-0': { x0: 161.6, x1: 245.6, y: 463.0, yt: 489.3 },
    'pod-1': { x0: 246.4, x1: 330.4, y: 463.0, yt: 489.3 },
    'pod-2': { x0: 331.1, x1: 415.2, y: 463.0, yt: 489.3 },
    'a-0': { x0: 161.6, x1: 245.6, y: 436.8, yt: 463.0 },
    'a-1': { x0: 246.4, x1: 330.4, y: 436.8, yt: 463.0 },
    'a-2': { x0: 331.1, x1: 415.2, y: 436.8, yt: 463.0 },
    't-0': { x0: 161.6, x1: 245.6, y: 405.9, yt: 436.8 },
    't-1': { x0: 246.4, x1: 330.4, y: 405.9, yt: 436.8 },
    't-2': { x0: 331.1, x1: 415.2, y: 405.9, yt: 436.8 },
    // Header baris 1 — KALIBRASI ULANG pdfplumber WORKSHEET.pdf hal. 5 (row
    // ytop 132 / ybot 141): label 'Search Platform' 14.2–78.9, titik 81.4–158.4,
    // label 'Search Object' 233.3–290.5, titik 293.0–375.5. Kotak DILEBARKAN
    // ke blank penuh di kanannya (keluhan operator: font platform kecil
    // padahal ruang kosong) — 'Kapal SAR KN SAR Drupada' kini muat utuh.
    // RATA KIRI (align 'start'): nilai Search Object mulai tepat setelah
    // labelnya (berakhir 290.5) — sebelumnya rata tengah blank 294–510
    // sehingga nilai 'melayang' jauh di kanan (keluhan operator).
    'hdr-object': { x0: 294.0, x1: 510.0, y: 701.2, yt: 709.5, align: 'start' },
    // Platform juga rata kiri: blank titik-titik 81.4–158.4 — nilai pendek
    // (mis. 'SRU 1') tetap menempel label, bukan melayang di kanan blank.
    'hdr-platform': { x0: 82.0, x1: 228.0, y: 701.2, yt: 709.5, align: 'start' },
    'hdr-visibility': { x0: 73.0, x1: 111.0, y: 680.3 },
    // Angin: blank ganda "Wind ..... / ..... Kts" (hal. 5: arah titik 202.2–229.8,
    // laju titik 232.3–259.8, 'Kts' mulai 262.3) — dilebarkan agar '055°' muat.
    'hdr-wind-dir': { x0: 201.0, x1: 231.0, y: 680.3 },
    'hdr-wind': { x0: 234.0, x1: 261.0, y: 680.3 },
    'hdr-hours': { x0: 129.0, x1: 190.0, y: 386.4 },
    // Header Compiled By / Date — dari geometri WORKSHEET.pdf hal. 5
    'hdr-planner': { x0: 367.0, x1: 484.0, y: 770.1, yt: 780.5 },
    'hdr-date': { x0: 327.0, x1: 414.0, y: 738.2, yt: 748.6 },
    // Header Fatigue Factor "Yes or No" — kalibrasi kata tercetak WORKSHEET.pdf
    // hal. 5 ('Yes' 423.3–438.8, 'No' 456.9–468.4, ytop 151.7 / ybot 161.7).
    'fatigue-yes': { x0: 422.3, x1: 439.8, y: 679.3, yt: 691.3 },
    'fatigue-no': { x0: 455.9, x1: 469.4, y: 679.3, yt: 691.3 },
  },
  'ws4': {
    'tr-0': { x0: 296, x1: 355, y: 295.7, yt: 333.6 },
    'tr-1': { x0: 410, x1: 468, y: 295.7, yt: 333.6 },
    'tr-2': { x0: 526, x1: 584, y: 295.7, yt: 333.6 },
    'x-0': { x0: 296, x1: 355, y: 265.6, yt: 295.7 },
    'x-1': { x0: 410, x1: 468, y: 265.6, yt: 295.7 },
    'x-2': { x0: 526, x1: 584, y: 265.6, yt: 295.7 },
    'y-0': { x0: 296, x1: 355, y: 235.4, yt: 265.6 },
    'y-1': { x0: 410, x1: 468, y: 235.4, yt: 265.6 },
    'y-2': { x0: 526, x1: 584, y: 235.4, yt: 265.6 },
    'e-0': { x0: 296, x1: 355, y: 210.0, yt: 235.4 },
    'e-1': { x0: 410, x1: 468, y: 210.0, yt: 235.4 },
    'e-2': { x0: 526, x1: 584, y: 210.0, yt: 235.4 },
    'fs-0': { x0: 296, x1: 355, y: 137.3, yt: 167.4 },
    'r-0': { x0: 296, x1: 355, y: 112.2, yt: 137.3 },
    'r-1': { x0: 410, x1: 468, y: 112.2, yt: 137.3 },
    'r-2': { x0: 526, x1: 584, y: 112.2, yt: 137.3 },
    'rr-0': { x0: 294.5, x1: 353.5, y: 89.5, yt: 112.2 },
    'rr-1': { x0: 408.5, x1: 466.5, y: 89.5, yt: 112.2 },
    'rr-2': { x0: 524.5, x1: 582.5, y: 89.5, yt: 112.2 },
  },
  'est-air': {
    'sru-name': { x0: 200.0, x1: 335.0, y: 726.9 },
    'pic': { x0: 425.0, x1: 524.7, y: 726.9 },
    'e': { x0: 200.0, x1: 234.0, y: 715.0 },
    'v': { x0: 200.0, x1: 234.0, y: 702.8 },
    'vsearch': { x0: 200.0, x1: 234.0, y: 691.0 },
    'trgo': { x0: 433.0, x1: 464.0, y: 647.3 },
    'trback': { x0: 433.0, x1: 464.0, y: 629.3 },
    'trtot': { x0: 492.0, x1: 522.0, y: 611.5 },
    'tsf': { x0: 492.0, x1: 522.0, y: 354.2 },
    'ose': { x0: 431.0, x1: 522.0, y: 285.6 },
    'est': { x0: 431.0, x1: 522.0, y: 231.0 },
    'vsearch-d': { x0: 200.0, x1: 234.0, y: 183.0 },
    's': { x0: 200.0, x1: 234.0, y: 164.8 },
    'a': { x0: 431.0, x1: 522.0, y: 142.7 },
  },
  'est-mar': {
    'sru-name': { x0: 195.0, x1: 329.0, y: 726.9 },
    'pic': { x0: 418.0, x1: 530.6, y: 726.9 },
    'e': { x0: 195.0, x1: 228.0, y: 715.0 },
    'v': { x0: 195.0, x1: 228.0, y: 703.1 },
    'vsearch': { x0: 195.0, x1: 228.0, y: 691.0 },
    'trgo': { x0: 425.0, x1: 458.0, y: 647.3 },
    'trback': { x0: 425.0, x1: 458.0, y: 629.3 },
    'trtot': { x0: 487.0, x1: 528.0, y: 611.5 },
    'tsf': { x0: 487.0, x1: 528.0, y: 583.2 },
    'ose': { x0: 425.0, x1: 528.0, y: 514.5 },
    'est': { x0: 425.0, x1: 528.0, y: 460.1 },
    'vsearch-d': { x0: 195.0, x1: 228.0, y: 412.1 },
    's': { x0: 195.0, x1: 228.0, y: 393.8 },
    'a': { x0: 425.0, x1: 528.0, y: 371.7 },
  },
};

// ---------------------------------------------------------------------------
// TAMBAHAN MANUAL (di luar generator) — lembar EST Basarnas:
//  - Alias docId 'est-maritime' (registry originalWorksheets.ts) → kotak
//    'est-mar' yang sama (dulu docId tidak menemukan kotak → overlay laut
//    kosong seluruhnya).
//  - Kotak baru hasil kalibrasi pdftotext -bbox dari PDF asli (EST Air/Maritime
//    Asset _color.pdf, A4 595.2 × 841.68 pt, y-NAIK = 841.68 − ytop):
//    udara — baris Variable Transit / Reserve / TAF seksi A; kedua lembar —
//    baris NOTES (Kapasitas sapuan A; luas area tugas & mampu/tidak).
// ---------------------------------------------------------------------------
AUS_SAR_PAGE_SIZE['est-maritime'] = AUS_SAR_PAGE_SIZE['est-mar'];
AUS_SAR_BOXES['est-maritime'] = AUS_SAR_BOXES['est-mar'];

Object.assign(AUS_SAR_BOXES['est-air']!, {
  'tr-var': { x0: 490.0, x1: 524.0, y: 546.3 },
  'reserve': { x0: 490.0, x1: 524.0, y: 464.7 },
  'taf': { x0: 490.0, x1: 524.0, y: 382.5 },
  // Garis isian NOTES terukur dari PDF (pdftoppm 150dpi): air ytop 748.6 /
  // 766.4 / 784.6. Baseline overlay = garis − 3.5pt → teks RATA DI ATAS
  // garisnya (b.y = 841.68 − garis + 3.5 − 2.5), tidak menabrak garis lagi.
  'note-a': { x0: 180.0, x1: 565.0, y: 94.1 },
  'note-area': { x0: 180.0, x1: 565.0, y: 76.3 },
  // Sel-dalam baris (kalibrasi pdftotext -bbox EST Air Asset _color.pdf):
  //  - Transit Go/Back: "= S go / V TAS = [S NM] / [jam] x 60 = [Tr] Mins"
  'trgo-s': { x0: 296.0, x1: 328.0, y: 647.1 },
  'trgo-h': { x0: 337.0, x1: 383.0, y: 647.1 },
  'trback-s': { x0: 296.0, x1: 328.0, y: 629.1 },
  'trback-h': { x0: 337.0, x1: 383.0, y: 629.1 },
  //  - Total Transit: "= Tr Go [min] + Tr Back [min] = [total] Mins"
  'trtot-go': { x0: 296.0, x1: 382.0, y: 610.9 },
  'trtot-back': { x0: 392.0, x1: 482.0, y: 610.9 },
  //  - OSE: "= E [min] - TSF [min] = [OSE] Mins" + baris "= [OSE/60] Hrs"
  //    (kalibrasi pdftotext -bbox: token 'Hrs' baris OSE-hrs x526.42,
  //    ytop 569.71-579.31 → baseline bawah 262.4)
  'ose-e': { x0: 296.0, x1: 329.0, y: 286.1 },
  'ose-tsf': { x0: 336.0, x1: 422.0, y: 286.1 },
  'ose-hrs': { x0: 431.0, x1: 522.0, y: 262.4 },
  //  - EST: "= 85% x OSE [hrs] Hrs = [EST] Hrs"
  'est-ose': { x0: 337.0, x1: 381.0, y: 231.0 },
  //  - Sweep Width Area: "= EST [hrs] x V search [kts] x S [NM] = [A] Nm2"
  'a-est': { x0: 296.0, x1: 328.0, y: 143.1 },
  'a-v': { x0: 337.0, x1: 383.0, y: 143.1 },
  'a-s': { x0: 392.0, x1: 422.0, y: 143.1 },
  // PENJABARAN seksi A (kalibrasi pdftotext -bbox EST Air Asset _color.pdf —
  // y overlay = 841.68 − yMax token, x antara token operator tercetak):
  //  - Baris "Piston (15%) = 15% x Total Tr = 15% x [Total Tr] = [var] Mins"
  //    (yMax 258.5) & "Turbin (10%) = 10% x Total Tr = 10% x [Total Tr] = [var]"
  //    (yMax 276.5) — sel x antara 'x'(334.1) dan '='(424.4), hasil antara
  //    '='(429.2) dan 'Mins'(468.7).
  'trtot-piston': { x0: 338.0, x1: 420.0, y: 583.2 },
  'var-piston': { x0: 433.0, x1: 464.0, y: 583.2 },
  'trtot-turbin': { x0: 338.0, x1: 420.0, y: 565.2 },
  'var-turbin': { x0: 433.0, x1: 464.0, y: 565.2 },
  //  - Baris opsi Reserve: "Piston (45') = [45] Mins" (yMax 322.85),
  //    "Turbin (30')" (yMax 340.85), "Helicopter (30')" (yMax 358.85) —
  //    sel hasil antara '='(429.2) dan 'Mins'(468.7). Sel terisi HANYA pada
  //    baris mesin aset (pemilihan nilai reserve tercetak lengkap).
  'res-piston': { x0: 433.0, x1: 464.0, y: 518.8 },
  'res-turbin': { x0: 433.0, x1: 464.0, y: 500.8 },
  'res-heli': { x0: 433.0, x1: 464.0, y: 482.8 },
  //  - Baris opsi TAF: "Cerah (0')" (yMax 405.17), "Inter (30')" (yMax 423.17),
  //    "Tempo (60')" (yMax 441.19) — sel terisi HANYA pada kondisi TAF aset.
  'taf-cerah': { x0: 433.0, x1: 464.0, y: 436.5 },
  'taf-inter': { x0: 433.0, x1: 464.0, y: 418.5 },
  'taf-tempo': { x0: 433.0, x1: 464.0, y: 400.5 },
  //  - Baris "TOTAL SAFETY FUEL (TSF= 1+2+3+4) = [1: Total Tr] + [2: Variable]
  //    + [3: Reserve] + [4: TAF] = [tsf] Mins" (yMax 487.51; '=' 196–240–288–
  //    329.7–483.7, 'Mins' 526.4).
  'tsf-1': { x0: 200.0, x1: 236.0, y: 354.2 },
  'tsf-2': { x0: 246.0, x1: 284.0, y: 354.2 },
  'tsf-3': { x0: 296.0, x1: 326.0, y: 354.2 },
  'tsf-4': { x0: 338.0, x1: 478.0, y: 354.2 },
});
Object.assign(AUS_SAR_BOXES['est-mar']!, {
  // Garis isian NOTES lembar laut terukur: ytop 519.7 / 537.4 / 555.6.
  'note-a': { x0: 170.0, x1: 565.0, y: 323.0 },
  'note-area': { x0: 170.0, x1: 565.0, y: 305.3 },
  // Sel-dalam baris (kalibrasi EST Maritime Asset _color.pdf):
  'trgo-s': { x0: 291.0, x1: 322.0, y: 647.1 },
  'trgo-h': { x0: 331.0, x1: 377.0, y: 647.1 },
  'trback-s': { x0: 291.0, x1: 322.0, y: 629.1 },
  'trback-h': { x0: 331.0, x1: 377.0, y: 629.1 },
  'trtot-go': { x0: 291.0, x1: 377.0, y: 610.9 },
  'trtot-back': { x0: 386.0, x1: 476.0, y: 610.9 },
  'ose-e': { x0: 291.0, x1: 323.0, y: 515.1 },
  'ose-tsf': { x0: 328.0, x1: 417.0, y: 515.1 },
  // Baris "= [OSE/60] Hrs" di bawah OSE Mins ('Hrs' x532.3, ytop 340.73-350.33
  // → baseline bawah 491.4).
  'ose-hrs': { x0: 425.0, x1: 528.0, y: 491.4 },
  'est-ose': { x0: 331.0, x1: 375.0, y: 460.1 },
  'a-est': { x0: 291.0, x1: 322.0, y: 366.1 },
  'a-v': { x0: 331.0, x1: 377.0, y: 366.1 },
  'a-s': { x0: 386.0, x1: 421.0, y: 366.1 },
  // PENJABARAN baris "TOTAL SAFETY FUEL (TSF)" laut (kalibrasi pdftotext -bbox
  // EST Maritime Asset _color.pdf, yMax 258.5): satu blank lebar antara '='(196)
  // dan '='(477.9) — penjabaran TSF laut = Tr Go + Tr Back.
  'tsf-sum': { x0: 200.0, x1: 470.0, y: 583.2 },
});
// Koreksi y kotak hasil Sweep Width Area lembar laut (dulu 371.7 — 5.6pt di
// bawah garis baris "= EST x V search x S = [A] Nm2" tercetak).
AUS_SAR_BOXES['est-mar']!['a'] = { x0: 425.0, x1: 528.0, y: 366.1 };

// ---------------------------------------------------------------------------
// TAMBAHAN MANUAL (2) — lembar AWA (K-10) / ADW (K-6) / ASW (K-19):
//  - Huruf Search plan A/B/C per lembar (dilingkari overlay, circle-only;
//    kalibrasi pdftotext -bbox; ASW huruf 'A' digabung kata 'plan' di PDF
//    → diperkirakan 7pt setelah x517 — diverifikasi visual).
//  - ADW: sel tanggal A.1 & B.13 (di KANAN huruf Z tercetak — sel waktu di
//    kiri Z, tanggal di kanan Z); pembulatan menit B.7 (ruang kosong kanan);
//    huruf hemisfer N/S & W/E baris A.2 dan B.14 (yang sesuai dilingkari).
// ---------------------------------------------------------------------------
Object.assign(AUS_SAR_BOXES['awa']!, {
  'plan-a': { x0: 487.0, x1: 499.0, y: 731.9 },
  'plan-b': { x0: 498.0, x1: 508.5, y: 731.9 },
  'plan-c': { x0: 507.0, x1: 518.5, y: 731.9 },
});
Object.assign(AUS_SAR_BOXES['asw']!, {
  'plan-a': { x0: 518.5, x1: 528.5, y: 719.1 },
  'plan-b': { x0: 528.5, x1: 538.0, y: 719.1 },
  'plan-c': { x0: 538.0, x1: 548.0, y: 719.1 },
});
Object.assign(AUS_SAR_BOXES['adw']!, {
  // Huruf Search plan tercetak (pdftotext -bbox, halaman 900.236pt):
  // A x489.5-496.5, B x499.4-505.9, C x508.8-515.8 — baris ytop 167.8-180.3.
  // Kotak membawa `yt` agar lingkaran PUSAT-nya terkunci ke huruf (band tengah,
  // cy & ry dihitung dari y/yt — tidak ikut bergeser saat ukuran font seragam
  // tab berubah; dulu lingkaran "belum rapih" karena cy = baseline − size/2).
  'plan-a': { x0: 488.5, x1: 497.5, y: 719.7, yt: 732.7 },
  'plan-b': { x0: 498.4, x1: 506.9, y: 719.7, yt: 732.7 },
  'plan-c': { x0: 507.8, x1: 516.8, y: 719.7, yt: 732.7 },
  // Sel tanggal — kanan huruf Z tercetak (A.1 Z x417-423; B.13 Z x422-429).
  'A-date': { x0: 430.0, x1: 550.0, y: 637.2 },
  'B-enddate': { x0: 435.0, x1: 550.0, y: 185.2 },
  // B.7 pembulatan menit — ruang kosong kanan unit 'min' (x527-544).
  'B-td-round': { x0: 548.0, x1: 615.0, y: 370.2 },
  // Hemisfer A.2 — kalibrasi ulang dari bbox glyph SANGATAN SVG lembar
  // (glyph-1-41/35/26 dan glyph-1-42/35/9, baseline h = 284.23): N/S
  // x417.64-432.65, W/E x524.43-542.21, band huruf y-up 616.01-623.32 —
  // kotak = bbox SATU huruf persis (bukan perkiraan pdftotext) agar
  // lingkaran TIDAK menutup huruf lagi.
  'hemi-lat-n': { x0: 417.64, x1: 423.92, y: 616.01, yt: 623.32 },
  'hemi-lat-s': { x0: 428.35, x1: 432.65, y: 616.01, yt: 623.32 },
  'hemi-lng-w': { x0: 524.43, x1: 534.63, y: 616.01, yt: 623.32 },
  'hemi-lng-e': { x0: 538.41, x1: 542.21, y: 616.01, yt: 623.32 },
  // Hemisfer B.14 — kalibrasi bbox glyph SVG (glyph-14-0/1/2 baseline
  // 786.04; glyph-1-42/35/9 baseline 785.79): N x416.27-422.24, S
  // x426.46-432.48, W x526.78-536.98, E x540.76-544.56; band huruf y-up
  // 114.20-121.97 (N/S) dan 114.45-121.64 (W/E).
  'hemi-lat-n2': { x0: 416.27, x1: 422.24, y: 114.2, yt: 121.97 },
  'hemi-lat-s2': { x0: 426.46, x1: 432.48, y: 114.2, yt: 121.97 },
  'hemi-lng-w2': { x0: 526.78, x1: 536.98, y: 114.45, yt: 121.64 },
  'hemi-lng-e2': { x0: 540.76, x1: 544.56, y: 114.45, yt: 121.64 },
});
