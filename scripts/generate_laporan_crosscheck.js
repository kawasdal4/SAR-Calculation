/**
 * Generator laporan crosscheck (docx): Panduan Coding Agent SAR IAMSAR 2022
 * vs implementasi repo SAR-Calculation. Cover R1 + palet DS-1 (design-system),
 * 3 seksi (cover / daftar isi / isi arabic), tabel horizontal-only.
 * Jalankan dengan bun dari direktori yang memiliki node_modules/docx.
 */
const {
  Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell,
  Header, Footer, PageNumber, NumberFormat, AlignmentType, HeadingLevel,
  WidthType, BorderStyle, ShadingType, TableOfContents, PageBreak,
  SectionType, TableLayoutType,
} = require("docx");
const fs = require("fs");
const D = require("./laporan_crosscheck_data.js");

// ── Palet DS-1 (Deep Sea) — design-system.md ──────────────────────────────
const P = {
  bg: "0B1C2C", accent: "529286",
  titleColor: "FFFFFF", subtitleColor: "B0B8C0", metaColor: "90989F", footerColor: "687078",
  headerBg: "529286", headerText: "FFFFFF", innerLine: "BECFCC", surface: "E8ECEB",
  primary: "0B1C2C",
};
const STATUS_COLOR = { SESUAI: "1B6B45", SEBAGIAN: "8A6D1F", "TIDAK ADA": "8A2F2F" };

const NB = { style: BorderStyle.NONE, size: 0, color: "FFFFFF" };
const noBorders = { top: NB, bottom: NB, left: NB, right: NB };
const allNoBorders = { top: NB, bottom: NB, left: NB, right: NB, insideHorizontal: NB, insideVertical: NB };

// ── calcTitleLayout / splitTitleLines / calcCoverSpacing (design-system) ──
function splitTitleLines(title, charsPerLine) {
  if (title.length <= charsPerLine) return [title];
  const breakAfter = new Set([..."，。、；：！？", ..."-_—–·/", ..." \t"]);
  const lines = [];
  let remaining = title;
  while (remaining.length > charsPerLine) {
    let breakAt = -1;
    for (let i = charsPerLine; i >= Math.floor(charsPerLine * 0.6); i--) {
      if (i < remaining.length && breakAfter.has(remaining[i - 1])) { breakAt = i; break; }
    }
    if (breakAt === -1) {
      const limit = Math.min(remaining.length, Math.ceil(charsPerLine * 1.3));
      for (let i = charsPerLine + 1; i < limit; i++) {
        if (breakAfter.has(remaining[i - 1])) { breakAt = i; break; }
      }
    }
    if (breakAt === -1) breakAt = charsPerLine;
    lines.push(remaining.slice(0, breakAt).trim());
    remaining = remaining.slice(breakAt).trim();
  }
  if (remaining) lines.push(remaining);
  if (lines.length > 1 && lines[lines.length - 1].length <= 2) {
    const last = lines.pop();
    lines[lines.length - 1] += last;
  }
  return lines;
}
function calcTitleLayout(title, maxWidthTwips, preferredPt = 40, minPt = 24) {
  const charWidth = (pt) => pt * 20;
  const charsPerLine = (pt) => Math.floor(maxWidthTwips / charWidth(pt));
  let titlePt = preferredPt, lines;
  while (titlePt >= minPt) {
    const cpl = charsPerLine(titlePt);
    if (cpl < 2) { titlePt -= 2; continue; }
    lines = splitTitleLines(title, cpl);
    if (lines.length <= 3) break;
    titlePt -= 2;
  }
  if (!lines || lines.length > 3) {
    lines = splitTitleLines(title, charsPerLine(minPt));
    titlePt = minPt;
  }
  return { titlePt, titleLines: lines };
}
function calcCoverSpacing(params) {
  const { titleLineCount = 1, titlePt = 36, hasSubtitle = false, hasEnglishLabel = false,
    metaLineCount = 0, fixedHeight = 800, pageHeight = 16838, marginTop = 0, marginBottom = 0 } = params;
  const SAFETY = 1200;
  const usableHeight = pageHeight - marginTop - marginBottom - SAFETY;
  const titleHeight = titleLineCount * (titlePt * 23 + 200);
  const subtitleHeight = hasSubtitle ? (12 * 23 + 600) : 0;
  const englishLabelHeight = hasEnglishLabel ? (9 * 23 + 600) : 0;
  const metaHeight = metaLineCount * (10 * 23 + 100);
  const implicitParaHeight = 3 * 300;
  const contentHeight = titleHeight + subtitleHeight + englishLabelHeight + metaHeight + fixedHeight + implicitParaHeight;
  const remainingSpace = usableHeight - contentHeight;
  const safeRemaining = Math.max(remainingSpace, 400);
  const FOOTER_MIN = 800;
  const rawTop = Math.floor(safeRemaining * 0.45);
  const rawBottom = Math.floor(safeRemaining * 0.45);
  const bottomSpacing = Math.max(rawBottom, FOOTER_MIN);
  const topSpacing = Math.max(rawTop - Math.max(0, FOOTER_MIN - rawBottom), 400);
  const midSpacing = Math.max(safeRemaining - topSpacing - bottomSpacing, 0);
  return { topSpacing, midSpacing, bottomSpacing };
}

// ── Cover R1 (Pure Paragraph Left) ─────────────────────────────────────────
function buildCoverR1(config) {
  const padL = 1200, padR = 800;
  const availableWidth = 11906 - padL - padR - 300;
  const { titlePt, titleLines } = calcTitleLayout(config.title, availableWidth, 40, 24);
  const titleSize = titlePt * 2;
  const spacing = calcCoverSpacing({
    titleLineCount: titleLines.length, titlePt,
    hasSubtitle: !!config.subtitle, hasEnglishLabel: !!config.englishLabel,
    metaLineCount: (config.metaLines || []).length, fixedHeight: 400,
  });
  const accentLeft = { style: BorderStyle.SINGLE, size: 8, color: P.accent, space: 12 };
  const children = [];
  children.push(new Paragraph({ spacing: { before: spacing.topSpacing } }));
  if (config.englishLabel) {
    children.push(new Paragraph({
      indent: { left: padL, right: padR }, spacing: { after: 500 },
      border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: P.accent, space: 8 } },
      children: [new TextRun({ text: config.englishLabel.split("").join("  "), size: 18, color: P.accent,
        font: { ascii: "Calibri", eastAsia: "SimHei" }, characterSpacing: 40 })],
    }));
  }
  for (let i = 0; i < titleLines.length; i++) {
    children.push(new Paragraph({
      indent: { left: padL },
      spacing: { after: i < titleLines.length - 1 ? 100 : 300, line: Math.ceil(titlePt * 23), lineRule: "atLeast" },
      children: [new TextRun({ text: titleLines[i], size: titleSize, bold: true, color: P.titleColor,
        font: { eastAsia: "SimHei", ascii: "Arial" } })],
    }));
  }
  if (config.subtitle) {
    children.push(new Paragraph({
      indent: { left: padL }, spacing: { after: 800 },
      children: [new TextRun({ text: config.subtitle, size: 24, color: P.subtitleColor,
        font: { eastAsia: "Microsoft YaHei", ascii: "Arial" } })],
    }));
  }
  for (const line of (config.metaLines || [])) {
    children.push(new Paragraph({
      indent: { left: padL + 200, right: padR }, spacing: { after: 80 },
      border: { left: accentLeft },
      children: [new TextRun({ text: line, size: 22, color: P.metaColor,
        font: { eastAsia: "Microsoft YaHei", ascii: "Arial" } })],
    }));
  }
  children.push(new Paragraph({ spacing: { before: spacing.bottomSpacing } }));
  children.push(new Paragraph({
    indent: { left: padL, right: padR },
    border: { top: { style: BorderStyle.SINGLE, size: 2, color: P.accent, space: 8 } },
    spacing: { before: 200 },
    children: [
      new TextRun({ text: config.footerLeft || "", size: 16, color: P.footerColor, font: { ascii: "Arial" } }),
      new TextRun({ text: "                                        " }),
      new TextRun({ text: config.footerRight || "", size: 16, color: P.footerColor, font: { ascii: "Arial" } }),
    ],
  }));
  return [new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    layout: TableLayoutType.FIXED,
    borders: allNoBorders,
    rows: [new TableRow({
      height: { value: 16838, rule: "exact" },
      children: [new TableCell({
        shading: { type: ShadingType.CLEAR, fill: P.bg }, borders: noBorders, verticalAlign: "top",
        children,
      })],
    })],
  })];
}

// ── Pembangun isi ──────────────────────────────────────────────────────────
const FONT = { ascii: "Times New Roman", eastAsia: "SimSun" };
function h1(text) {
  return new Paragraph({
    heading: HeadingLevel.HEADING_1, spacing: { before: 360, after: 160, line: 312 },
    children: [new TextRun({ text, bold: true, size: 30, color: P.primary, font: FONT })],
  });
}
function h2(text) {
  return new Paragraph({
    heading: HeadingLevel.HEADING_2, spacing: { before: 240, after: 120, line: 312 },
    children: [new TextRun({ text, bold: true, size: 26, color: P.primary, font: FONT })],
  });
}
function body(text, opts = {}) {
  return new Paragraph({
    alignment: AlignmentType.JUSTIFIED, spacing: { line: 312, after: opts.after ?? 120 },
    children: [new TextRun({ text, size: 24, color: "000000", font: FONT })],
  });
}
function tableTitle(text) {
  return new Paragraph({
    keepNext: true, spacing: { before: 160, after: 80, line: 312 },
    children: [new TextRun({ text, bold: true, size: 21, color: P.primary, font: FONT })],
  });
}
function cellPara(text, opts = {}) {
  return new Paragraph({
    alignment: opts.center ? AlignmentType.CENTER : AlignmentType.LEFT,
    spacing: { line: 276 },
    children: [new TextRun({ text, size: 21, bold: !!opts.bold, color: opts.color || "000000", font: FONT })],
  });
}
function mkTable(headers, rows, widths, opts = {}) {
  const headerRow = new TableRow({
    tableHeader: true, cantSplit: true,
    children: headers.map((text, i) => new TableCell({
      children: [cellPara(text, { bold: true, color: P.headerText, center: !!opts.centerCols?.includes(i) })],
      shading: { type: ShadingType.CLEAR, fill: P.headerBg },
      margins: { top: 60, bottom: 60, left: 120, right: 120 },
      width: { size: widths[i], type: WidthType.PERCENTAGE },
    })),
  });
  const dataRows = rows.map((cells, ri) => new TableRow({
    cantSplit: true,
    children: cells.map((text, i) => new TableCell({
      children: [cellPara(text, {
        bold: opts.boldCols?.includes(i),
        color: opts.statusCol === i ? (STATUS_COLOR[text] || "000000") : "000000",
        center: !!opts.centerCols?.includes(i),
      })],
      shading: ri % 2 === 0 ? { type: ShadingType.CLEAR, fill: P.surface } : { type: ShadingType.CLEAR, fill: "FFFFFF" },
      margins: { top: 60, bottom: 60, left: 120, right: 120 },
      width: { size: widths[i], type: WidthType.PERCENTAGE },
    })),
  }));
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: {
      top: { style: BorderStyle.SINGLE, size: 2, color: P.accent },
      bottom: { style: BorderStyle.SINGLE, size: 2, color: P.accent },
      left: NB, right: NB,
      insideHorizontal: { style: BorderStyle.SINGLE, size: 1, color: P.innerLine },
      insideVertical: NB,
    },
    rows: [headerRow, ...dataRows],
  });
}
// Tabel crosscheck standar: butir | status | bukti
function crosscheckTable(spec) {
  const out = [tableTitle(spec.title), body(spec.intro)];
  out.push(mkTable(
    ["Butir panduan", "Status", "Bukti di repo"],
    spec.rows.map((r) => [r[0], r[1], r[2]]),
    [42, 12, 46], { statusCol: 1 }
  ));
  out.push(body(spec.outro, { after: 200 }));
  return out;
}

// ── Hitung rekap ───────────────────────────────────────────────────────────
const allTables = [D.tableA, D.tableB, D.tableC, D.tableD, D.tableE, D.tableF, D.tableG];
// Indeks kolom status: semua tabel status di kolom 1, kecuali tableF (ENV) di kolom 2.
const statusIdx = { tableF: 2 };
const count = { SESUAI: 0, SEBAGIAN: 0, "TIDAK ADA": 0 };
const perTable = allTables.map((t) => {
  const si = statusIdx[Object.keys(D).find((k) => D[k] === t)] || 1;
  const c = { SESUAI: 0, SEBAGIAN: 0, "TIDAK ADA": 0 };
  t.rows.forEach((r) => { c[r[si]] += 1; count[r[si]] += 1; });
  return { title: t.title, n: t.rows.length, ...c };
});
const total = count.SESUAI + count.SEBAGIAN + count["TIDAK ADA"];
const pct = (n) => (Math.round((n / total) * 1000) / 10).toFixed(1);

const rekapRows = perTable.map((t) => {
  const label = t.title.replace(/^Tabel \d+\. /, "").replace(/^(Crosscheck )/, "");
  return [label, String(t.n), String(t.SESUAI), String(t.SEBAGIAN), String(t["TIDAK ADA"])];
});
rekapRows.push(["TOTAL", String(total), String(count.SESUAI), String(count.SEBAGIAN), String(count["TIDAK ADA"])]);

// ── Isi dokumen ────────────────────────────────────────────────────────────
const bodyChildren = [];

bodyChildren.push(h1("1. Ringkasan Eksekutif"));
bodyChildren.push(body("Laporan ini mengcrosscheck dokumen Panduan Coding Agent SAR IAMSAR 2022 - Revisi Environment Asset Worksheet Matrix (100 halaman, terdiri atas panduan utama 12 bagian, tambahan Worksheet Dependency & Data Lineage, addendum Search Pattern Geometry, dan addendum Environment & Asset Worksheet Matrix) terhadap implementasi aktual di repositori SAR-Calculation pada commit cdd49fd (cabang main, 21 November 2026). Verifikasi dilakukan terhadap kode engine, komponen UI, test suite, dan dokumentasi proyek."));
bodyChildren.push(body("Dari " + total + " butir yang diperiksa: " + count.SESUAI + " butir (" + pct(count.SESUAI) + " persen) SESUAI penuh, " + count.SEBAGIAN + " butir (" + pct(count.SEBAGIAN) + " persen) SEBAGIAN, dan " + count["TIDAK ADA"] + " butir (" + pct(count["TIDAK ADA"]) + " persen) TIDAK ADA. Inti perencanaan pencarian laut sudah terimplementasi penuh dan teruji: datum marine WGS-84 dengan leeway dua sisi, TPE, sweep width Tabel N-4 sampai N-10, upaya dan alokasi optimal, delapan pola pencarian dengan aturan CSP yang benar, form Vol III, gerbang applicability, dan rantai snapshot antar-panel. Keadaan kualitas: 528 uji 0 gagal, tsc 0 temuan, build produksi sukses."));
bodyChildren.push(body("Empat kelompok kesenjangan teridentifikasi. Pertama, siklus evaluasi: Appendix M (peta probabilitas ber-grid), generalized distribution tiga trial, dan Search Evaluation sebagai worksheet mandiri dengan actual coverage belum dibangun. Kedua, perluasan lingkungan: kelas fasilitas ground team, shoreline, dan inland water serta sumbu facilityOperatingEnvironment belum ada, sehingga tiga skenario ENV panduan (ENV-04, ENV-09, ENV-12) belum tercakup. Ketiga, kontrak data: kosakata lingkungan/fase/sensor lebih sempit dari addendum, dan field manualDecision serta movementPhaseLink belum ada. Keempat, proses keputusan: wizard lima langkah, guardrail eksplisit (blokir DD <= 4E, validasi ZaL+ZaR = Zta, cek grid 100 persen), dan versi dataset (methodId/algorithmVersion) belum diimplementasi. Rekomendasi prioritas diberikan pada Bab 9."));

bodyChildren.push(h1("2. Sumber dan Metodologi Crosscheck"));
bodyChildren.push(body("Dokumen sumber adalah file Panduan_Coding_Agent_SAR_IAMSAR_2022_Revisi_Environment_Asset_Worksheet_Matrix.pdf (A4, 100 halaman) yang diunggah pengguna pada 21 November 2026. Teksnya diekstraksi penuh dengan pdftotext dan seluruh bagian normatif dibaca: panduan utama (Bagian 1-12 plus urutan implementasi 8 tahap), tambahan Worksheet Dependency & Data Lineage Specification, addendum Search Pattern Geometry & Parameter Source Matrix, dan addendum revisi Worksheet Applicability by Environment & Search Asset yang memuat matriks worksheet, tabel fasilitas, matriks pola, skenario kerja, alur keputusan lima langkah, kontrak data 10 field, serta 12 skenario uji ENV-01 s.d. ENV-12."));
bodyChildren.push(body("Sisi implementasi diverifikasi langsung di repositori: inventaris modul di src/methods/iamsar/ (13 modul), ekspor fungsi tiap modul, isi tests/ (14 suite, 528 uji), dokumentasi proyek (IAMSAR_INVENTORY.md, PROGRESS.md, TAHAP7_REPORT.md, VERIFIKASI_IAMSAR_2022.md, PANDUAN_IAMSAR.md), serta capabilityRegistry yang mencatat keterbatasan yang diakui sendiri oleh aplikasi. Setiap butir diberi status SESUAI (terimplementasi dan teruji), SEBAGIAN (ada sebagian atau tanpa keterpaduan), atau TIDAK ADA, disertai bukti berupa jalur berkas atau uji."));
bodyChildren.push(body("Batasan metode: verifikasi dilakukan statis terhadap kode dan uji yang ada pada satu commit; tidak ada pengujian fungsional baru yang dijalankan khusus untuk laporan ini selain membaca hasil gerbang uji terakhir. Ketika panduan dan repo berbeda penomoran tabel IAMSAR (misalnya makna Tabel N-9), status mengikuti hasil digitisasi repo yang terverifikasi silang, dan perbedaannya dicatat pada Bab 9."));

bodyChildren.push(h1("3. Rekapitulasi Status"));
bodyChildren.push(body("Tabel 1 merangkum hasil per bagian dokumen. Nilai TOTAL dihitung dari seluruh baris tabel crosscheck pada Bab 4 sampai Bab 7."));
bodyChildren.push(tableTitle("Tabel 1. Rekapitulasi status crosscheck per bagian panduan"));
bodyChildren.push(mkTable(
  ["Bagian panduan", "Butir", "SESUAI", "SEBAGIAN", "TIDAK ADA"],
  rekapRows, [44, 12, 14, 15, 15], { centerCols: [1, 2, 3, 4], boldCols: [0], statusCol: undefined, lastRowBold: false }
));
bodyChildren.push(body("Pola umumnya konsisten: bagian yang berkaitan dengan perhitungan inti laut (Appendix K dan L) dan katalog Appendix N berstatus baik, sedangkan butir yang menuntut infrastruktur peta probabilitas, evaluasi pasca-pencarian, dan lingkungan non-marine menyumbang hampir seluruh status SEBAGIAN dan TIDAK ADA.", { after: 200 }));

bodyChildren.push(h1("4. Crosscheck Panduan Utama, Bagian 1-8"));
bodyChildren.push(...crosscheckTable(D.tableA));

bodyChildren.push(h1("5. Crosscheck Panduan Utama, Bagian 9-12 dan Urutan Implementasi"));
bodyChildren.push(...crosscheckTable(D.tableB));

bodyChildren.push(h1("6. Crosscheck Tambahan: Worksheet Dependency & Data Lineage"));
bodyChildren.push(...crosscheckTable(D.tableC));

bodyChildren.push(h1("7. Crosscheck Addendum: Search Pattern Geometry"));
bodyChildren.push(...crosscheckTable(D.tableD));

bodyChildren.push(h1("8. Crosscheck Addendum: Environment & Asset Worksheet Matrix"));
bodyChildren.push(...crosscheckTable(D.tableE));
bodyChildren.push(h2("8.1 Pemetaan skenario ENV-01 s.d. ENV-12"));
bodyChildren.push(body("Nomor skenario ENV pada repo tidak identik dengan nomor pada panduan; tabel berikut memetakan tema tiap skenario panduan ke bukti terdekat di repo."));
bodyChildren.push(tableTitle(D.tableF.title));
bodyChildren.push(mkTable(
  ["ENV", "Skenario dan ekspektasi panduan", "Status", "Bukti di repo"],
  D.tableF.rows, [8, 40, 12, 40], { statusCol: 2 }
));
bodyChildren.push(body(D.tableF.outro, { after: 200 }));
bodyChildren.push(h2("8.2 Kontrak data 10 field"));
bodyChildren.push(body("Sepuluh field kontrak data addendum diperiksa satu per satu terhadap tipe EnvScenario, snapshot panel, dan badge provenance."));
bodyChildren.push(tableTitle(D.tableG.title));
bodyChildren.push(mkTable(
  ["Field", "Status", "Catatan"],
  D.tableG.rows, [24, 12, 64], { statusCol: 1 }
));
bodyChildren.push(body(D.tableG.outro, { after: 200 }));

bodyChildren.push(h1("9. Kesimpulan dan Rekomendasi Prioritas"));
bodyChildren.push(body("Kesimpulan umum: implementasi mengikuti panduan dengan setia pada bagian perhitungan inti laut dan disiplin provenance yang justru lebih ketat daripada yang diminta panduan (314 pasangan nilai sweep width diverifikasi silang, golden Appendix Q, 12 skenario anti-salah-pakai). Kesenjangan tidak berada di kualitas angka, melainkan di cakupan fitur: siklus evaluasi pasca-pencarian, lingkungan non-marine, dan infrastruktur keputusan. Ketidaksesuaian nomor ENV antara repo dan panduan adalah masalah penamaan, bukan masalah substansi; pemetaan pada Tabel 7 menunjukkan enam dari dua belas skenario sudah tercakup penuh."));
bodyChildren.push(body("Rekomendasi disusun dalam tiga prioritas. Prioritas 1 melengkapi siklus IAMSAR yang belum tertutup dan paling bernilai operasional: Search Evaluation worksheet (App. L-28 s.d. L-30) dengan actual sweep width dan track spacing dari debrief, pembagian sub-area per upaya fasilitas dengan corner points P1-P4, lalu paket generalized distribution tiga trial bersama Appendix M (peta POC ber-grid, Table M-1/M-2, Figures M-3 s.d. M-13) karena keduanya saling membutuhkan. Prioritas 2 memperluas lingkungan: alur land aerial utuh (N-9 + N-10 + TPE land) sebagai skenario integrasi happy-path, kelas fasilitas ground team dengan panduan spacing 5-8 m, kebijakan inland water dan shoreline, sumbu facilityOperatingEnvironment, serta perluasan kosakata kontrak data. Prioritas 3 memperkuat proses dan audit: guardrail eksplisit pada UI (blokir jalur WDD saat DD <= 4E, validasi ZaL+ZaR = Zta, cek jumlah POC grid 100 persen, warning otorisasi untuk nilai di luar rentang), field manualDecision dan movementPhaseLink, ID versi metode/dataset (methodId, algorithmVersion), wizard keputusan lima langkah, dan format koordinat pertukaran DD derajat MM.mm pada ekspor."));
bodyChildren.push(body("Dua inkonsistensi kecil perlu direkonsiliasi. Pertama, di dalam repo sendiri: applicability.ts menyebut Tabel N-9 sebagai tabel radar sementara sweepWidthN.ts dan VERIFIKASI_IAMSAR_2022.md menyebut N-9 sebagai sweep width visual land search; judul resmi tabel pada PDF manual (Vol II di R2) perlu dicek dan label diselaraskan, termasuk judul uji ENV-04 repo yang menyebut radar dengan Tabel N-9. Kedua, terhadap panduan: penomoran tabel pada panduan (misalnya graf angin-arus disebut N-1) berpotensi bergeser terhadap digitisasi repo; setiap penambahan fitur yang menyentuh tabel baru sebaiknya selalu memverifikasi judul tabel persis di halaman tercetak manual, mengikuti praktik yang sudah dipakai pada tahap 6D dan 6F."));
bodyChildren.push(body("Dengan menyelesaikan Prioritas 1, cakupan SESUAI penuh diperkirakan naik dari 48,1 persen ke sekitar 60 persen dan seluruh butir TIDAK ADA pada siklus evaluasi tertutup; Prioritas 2 menutup ketiga skenario ENV yang belum ada; Prioritas 3 bersifat penguatan audit yang dapat berjalan bertahap tanpa mengubah angka perhitungan."));

// ── Dokumen ────────────────────────────────────────────────────────────────
const pgSize = { width: 11906, height: 16838 };
const pgMargin = { top: 1440, bottom: 1440, left: 1701, right: 1417 };
const bodyHeader = new Header({
  children: [new Paragraph({
    alignment: AlignmentType.RIGHT,
    children: [new TextRun({ text: "Laporan Crosscheck Panduan SAR IAMSAR 2022", size: 18, color: "808080", font: FONT })],
  })],
});
const bodyFooter = new Footer({
  children: [new Paragraph({
    alignment: AlignmentType.CENTER,
    children: [new TextRun({ children: [PageNumber.CURRENT], size: 18, color: "808080", font: FONT })],
  })],
});

const doc = new Document({
  styles: {
    default: {
      document: {
        run: { font: FONT, size: 24, color: "000000" },
        paragraph: { spacing: { line: 312 } },
      },
      heading1: {
        run: { font: FONT, size: 30, bold: true, color: P.primary },
        paragraph: { spacing: { before: 360, after: 160, line: 312 }, outlineLevel: 0 },
      },
      heading2: {
        run: { font: FONT, size: 26, bold: true, color: P.primary },
        paragraph: { spacing: { before: 240, after: 120, line: 312 }, outlineLevel: 1 },
      },
    },
  },
  sections: [
    { // Seksi 1: Cover — tanpa nomor halaman
      properties: { page: { size: pgSize, margin: { top: 0, bottom: 0, left: 0, right: 0 } } },
      children: buildCoverR1({
        title: "Laporan Crosscheck Panduan Coding Agent SAR IAMSAR 2022",
        subtitle: "Verifikasi kesesuaian panduan implementasi dengan aplikasi SAR-Calculation",
        englishLabel: "CROSSCHECK REPORT",
        metaLines: [
          "Dokumen sumber: Panduan_Coding_Agent_SAR_IAMSAR_2022_Revisi_Environment_Asset_Worksheet_Matrix.pdf (100 halaman)",
          "Basis implementasi: repo SAR-Calculation, commit cdd49fd (cabang main)",
          "Metode: verifikasi statis kode, uji, dan dokumentasi; 528 uji 0 gagal",
          "Tanggal: 21 November 2026",
        ],
        footerLeft: "SAR-Calculation", footerRight: "IAMSAR Manual Vol II - 2022",
      }),
    },
    { // Seksi 2: Daftar isi — tanpa footer
      properties: { type: SectionType.NEXT_PAGE, page: { size: pgSize, margin: pgMargin } },
      children: [
        new Paragraph({
          alignment: AlignmentType.CENTER, spacing: { before: 480, after: 360 },
          children: [new TextRun({ text: "DAFTAR ISI", bold: true, size: 32, font: { ascii: "Times New Roman", eastAsia: "SimHei" } })],
        }),
        new TableOfContents("Daftar Isi", { hyperlink: true, headingStyleRange: "1-2" }),
        new Paragraph({
          spacing: { before: 200 },
          children: [new TextRun({
            text: "Catatan: Daftar isi dibuat dengan field code. Setelah dokumen diedit, klik kanan daftar isi lalu pilih Update Field agar nomor halaman akurat.",
            italics: true, size: 18, color: "888888", font: FONT,
          })],
        }),
        new Paragraph({ children: [new PageBreak()] }),
      ],
    },
    { // Seksi 3: Isi — arabic mulai 1
      properties: {
        type: SectionType.NEXT_PAGE,
        page: { size: pgSize, margin: pgMargin, pageNumbers: { start: 1, formatType: NumberFormat.DECIMAL } },
      },
      headers: { default: bodyHeader },
      footers: { default: bodyFooter },
      children: bodyChildren,
    },
  ],
});

const OUT = "/home/z/my-project/download/Laporan_Crosscheck_Panduan_IAMSAR_vs_Implementasi.docx";
Packer.toBuffer(doc).then((buf) => {
  fs.writeFileSync(OUT, buf);
  console.log("OK ->", OUT, buf.length, "bytes; rekap:", JSON.stringify(count), "total", total);
});
