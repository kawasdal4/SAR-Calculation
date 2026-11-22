'use client';

/**
 * WorksheetMindMap — REL ALUR DATA antar worksheet di navigasi terpadu.
 *
 * Navigasi Worksheet kini SATU container (tanpa card per kategori); dekorasi
 * mengikuti desain baru sebagai rel vertikal tunggal di gutter kiri:
 * - REL (rail)     : garis vertikal di gutter kiri container, menyambung
 *   heading keempat kategori (badge `data-mm-badge`) dari atas ke bawah.
 *   Aliran dash berjalan bergerak sepanjang rel.
 * - STUB HEADING   : percabangan rel → tepi kiri badge tiap kategori
 *   (gradien indigo → warna domain), dash berjalan menuju heading.
 * - DROP GRUP      : sambungan vertikal kecil di rel dari heading turun ke
 *   bus baris pertama tabnya.
 * - BUS GRUP       : tiap BARIS tab dalam satu kategori (tab bisa wrap
 *   beberapa baris) mendapat bus sendiri yang dipasang tepat di gap di
 *   bawah baris itu, lalu menancup ke setiap tab (`data-tab-value`) barisnya
 *   — sehingga TIDAK ADA garis yang melintasi atau menimpa tab lain.
 *   Antarpbaris tersambung rel vertikal di margin kanan grup (di kanan semua
 *   tab); bus baris terakhir berada di gap antar kategori.
 * - PULSA DATA     : setiap alur WORKSHEET_DATA_FLOWS digambar sebagai
 *   kometa bercahaya yang melaju DI ATAS rel/bus: tab produsen → bus baris →
 *   rel kanan → bus baris-0 → rel kiri → rel → bus tujuan → tab konsumen.
 * - PORT TAB       : titik kecil di tepi bawah tab yang dilalui alur data.
 *
 * Catatan teknis:
 * - Semua kawat memakai poliline siku bersudut membulat (roundedElbow).
 * - pathLength=1 menormalisasi panjang jalur sehingga kecepatan dash/kometa
 *   seragam untuk semua panjang; dashoffset negatif = maju ke ujung path.
 * - Badge kategori diberi z-30 (di atas SVG z-20) sehingga kometa tampak
 *   "terserap" ke dalam badge saat menyeberang, bukan menimpa teksnya.
 * - Overlay pointer-events-none (klik tab tidak terganggu), print:hidden,
 *   dan menghormati prefers-reduced-motion.
 *
 * Komponen MURNI presentasi — tidak mengubah state worksheet.
 */

import { useCallback, useEffect, useRef, useState } from 'react';

export type MindTone = 'slate' | 'sky' | 'blue' | 'amber' | 'violet' | 'emerald' | 'rose';

export interface WorksheetDataFlow {
  /** Nilai tab sumber (produsen data). */
  from: string;
  /** Nilai tab penerima (konsumen data). */
  to: string;
  /** Palet warna pulsa data. */
  tone: MindTone;
  /** Keterangan aliran data (tooltip aksesibel). */
  note?: string;
}

interface Pt {
  x: number;
  y: number;
}

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

const TONES: Record<MindTone, { base: string; pulse: string }> = {
  slate: { base: '#475569', pulse: '#a8b6c8' },
  sky: { base: '#0284c7', pulse: '#7dd3fc' },
  blue: { base: '#1d4ed8', pulse: '#93c5fd' },
  amber: { base: '#d97706', pulse: '#fcd34d' },
  violet: { base: '#7c3aed', pulse: '#c4b5fd' },
  emerald: { base: '#059669', pulse: '#6ee7b7' },
  rose: { base: '#e11d48', pulse: '#fda4af' },
};

/** Warna rel utama (indigo — satu warna komando di atas semua domain). */
const RAIL_COLOR = '#6366f1';
/** Warna dash berjalan pada rel (indigo-300). */
const RAIL_PULSE = '#a5b4fc';

/** Warna kawat per kategori — mengikuti warna badge headingnya. */
const GROUP_TONES: Record<string, MindTone> = {
  umum: 'slate',
  udara: 'sky',
  laut: 'blue',
  darat: 'amber',
  applan: 'emerald',
};

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const r1 = (v: number) => Math.round(v * 10) / 10;
const center = (b: Box): Pt => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 });
const dist = (a: Pt, b: Pt) => Math.hypot(b.x - a.x, b.y - a.y);

/** Buang titik berurutan yang terlalu rapat (segmen nol → sudut rusak). */
function dedupe(pts: Pt[]): Pt[] {
  const out: Pt[] = [];
  for (const p of pts) {
    const last = out[out.length - 1];
    if (!last || dist(last, p) > 0.6) out.push(p);
  }
  return out;
}

/**
 * Poliline siku khas bagan organisasi dengan sudut membulat: setiap titik
 * tengah dilunakkan kuadratik radius `radius` (mengecil otomatis bila
 * segmen pendek). Menghasilkan path SVG lengkap dengan "M" di depan.
 */
function roundedElbow(points: Pt[], radius = 7): string {
  const pts = dedupe(points);
  if (pts.length < 2) return '';
  let d = `M ${r1(pts[0].x)} ${r1(pts[0].y)}`;
  for (let i = 1; i < pts.length - 1; i++) {
    const a = pts[i - 1];
    const p = pts[i];
    const b = pts[i + 1];
    const dx1 = p.x - a.x;
    const dy1 = p.y - a.y;
    const dx2 = b.x - p.x;
    const dy2 = b.y - p.y;
    const l1 = Math.hypot(dx1, dy1);
    const l2 = Math.hypot(dx2, dy2);
    const rr = Math.min(radius, l1 / 2, l2 / 2);
    const t1x = p.x - (dx1 / l1) * rr;
    const t1y = p.y - (dy1 / l1) * rr;
    const t2x = p.x + (dx2 / l2) * rr;
    const t2y = p.y + (dy2 / l2) * rr;
    d += ` L ${r1(t1x)} ${r1(t1y)} Q ${r1(p.x)} ${r1(p.y)} ${r1(t2x)} ${r1(t2y)}`;
  }
  const last = pts[pts.length - 1];
  d += ` L ${r1(last.x)} ${r1(last.y)}`;
  return d;
}

/** Titik sambung di tepi bawah tab — bus naik dari bawah. */
function tabBottomAnchor(tab: Box): Pt {
  return { x: tab.x + tab.w / 2, y: tab.y + tab.h };
}

/** Baris tab di dalam satu grup (kontainer flex-wrap): tab dalam satu
 * flex line segaris (items-center), cukup dikluster menurut tengah
 * vertikal. Tiap baris diurutkan kiri → kanan. */
function clusterRows(tabs: Box[]): Box[][] {
  const sorted = [...tabs].sort((a, b) => a.y + a.h / 2 - (b.y + b.h / 2));
  const rows: Box[][] = [];
  for (const t of sorted) {
    const cur = rows[rows.length - 1];
    if (!cur || Math.abs(t.y + t.h / 2 - (cur[0].y + cur[0].h / 2)) > 7) rows.push([t]);
    else cur.push(t);
  }
  rows.forEach((row) => row.sort((a, b) => a.x - b.x));
  return rows;
}

/** Rute kawat satu kategori: bus per baris tab + rel vertikal kanan. */
interface GroupRoute {
  id: string;
  badge: Box;
  /** Tab per baris visual, urut kiri → kanan. */
  rows: Box[][];
  /** Level bus tiap baris — di gap tepat di bawah baris itu. */
  busY: number[];
  /** X rel vertikal penyambung bus antar baris (di kanan semua tab). */
  railX: number;
}

/**
 * Rangkai geometri bus kategori yang DIJAMIN tidak melintasi/menimpa tab.
 * Badge heading kini duduk DI ATAS baris pertama (section heading), jadi
 * tidak ada lagi syarat segaris — bus tetap per baris di gap bawahnya:
 * - bus baris terakhir: di bawah kotak kontainer kategori (gap antar grup);
 * - rel kanan menyambung bus antar baris di margin kanan semua tab.
 */
function buildGroupRoute(
  id: string,
  badge: Box,
  groupBox: Box | undefined,
  tabs: Box[],
  hostH: number,
): GroupRoute | null {
  if (tabs.length === 0) return null;
  const rows = clusterRows(tabs);

  const busY = rows.map((row, r) => {
    const bottom = Math.max(...row.map((t) => t.y + t.h));
    if (r < rows.length - 1) {
      const nextTop = Math.min(...rows[r + 1].map((t) => t.y));
      const gap = nextTop - bottom;
      return bottom + Math.max(1.3, Math.min(gap / 2, 5));
    }
    const base = Math.max(bottom, groupBox ? groupBox.y + groupBox.h : 0);
    return clamp(base + 3.2, base + 2, hostH - 2);
  });

  const maxRight = Math.max(...tabs.map((t) => t.x + t.w), badge.x + badge.w);
  const railCeil = groupBox ? groupBox.x + groupBox.w - 10 : maxRight + 5;
  const railX = Math.max(maxRight + 2, Math.min(maxRight + 5, railCeil));
  return { id, badge, rows, busY, railX };
}

/** Poliline kawat baris-0 satu kategori: berangkat dari rel kiri, menyusuri
 * bus baris-0 kiri→kanan sambil menancup ke tiap tabnya, berakhir di puncak
 * rel kanan (grup multi-baris) atau di tab terakhir (grup satu baris). */
function groupRow0WirePath(g: GroupRoute, leftRailX: number): string {
  const nR = g.rows.length;
  const pts0: Pt[] = [{ x: leftRailX, y: g.busY[0] }];
  const row0 = g.rows[0];
  row0.forEach((tab, i) => {
    const cx = tab.x + tab.w / 2;
    pts0.push({ x: cx, y: g.busY[0] }, { x: cx, y: tab.y + tab.h });
    if (i < row0.length - 1 || nR > 1) pts0.push({ x: cx, y: g.busY[0] });
  });
  if (nR > 1) pts0.push({ x: g.railX, y: g.busY[0] });
  return roundedElbow(pts0);
}

/** Poliline bus baris kedua dst: dari rel kanan mengalir kanan→kiri
 * menancup ke tiap tab barisnya, berakhir di tab terkiri. */
function groupRowWirePath(g: GroupRoute, r: number): string {
  const pts: Pt[] = [{ x: g.railX, y: g.busY[r] }];
  const ordered = [...g.rows[r]].reverse();
  ordered.forEach((tab, i) => {
    const cx = tab.x + tab.w / 2;
    pts.push({ x: cx, y: g.busY[r] }, { x: cx, y: tab.y + tab.h });
    if (i < ordered.length - 1) pts.push({ x: cx, y: g.busY[r] });
  });
  return roundedElbow(pts);
}

/** Rute minimal di atas kawat kategori: tab → bus barisnya → (rel kanan
 * bila bukan baris pertama) → bus baris-0 → rel kiri. Dipakai kometa data;
 * tidak melintasi tab mana pun. */
function routeTabToRailPts(tab: Box, g: GroupRoute, leftRailX: number): Pt[] {
  const r = Math.max(0, g.rows.findIndex((row) => row.includes(tab)));
  const cx = tab.x + tab.w / 2;
  const pts: Pt[] = [tabBottomAnchor(tab), { x: cx, y: g.busY[r] }];
  if (r > 0) pts.push({ x: g.railX, y: g.busY[r] }, { x: g.railX, y: g.busY[0] });
  pts.push({ x: leftRailX, y: g.busY[0] });
  return pts;
}

interface Geo {
  w: number;
  h: number;
  badges: Array<{ id: string; box: Box }>;
  groups: Map<string, Box>;
  tabs: Map<string, { box: Box; group: string | null }>;
}

interface WorksheetMindMapProps {
  /** Id elemen host (posisi relative) yang memuat badge dan tab. */
  hostId: string;
  flows: WorksheetDataFlow[];
  /** Nilai tab aktif — cabang/urat/pulsa yang tersambung menyalah. */
  activeTab?: string;
  className?: string;
}

export default function WorksheetMindMap({ hostId, flows, activeTab, className = '' }: WorksheetMindMapProps) {
  const [geo, setGeo] = useState<Geo | null>(null);
  const rafRef = useRef<number | null>(null);

  const measure = useCallback(() => {
    const host = document.getElementById(hostId);
    if (!host) return;
    const hostRect = host.getBoundingClientRect();
    if (hostRect.width < 2 || hostRect.height < 2) return;

    const rel = (el: Element): Box | null => {
      const r = el.getBoundingClientRect();
      if (r.width < 2 || r.height < 2) return null;
      return { x: r.left - hostRect.left, y: r.top - hostRect.top, w: r.width, h: r.height };
    };

    const badges: Array<{ id: string; box: Box }> = [];
    host.querySelectorAll<HTMLElement>('[data-mm-badge]').forEach((el) => {
      const id = el.dataset.mmBadge;
      const box = rel(el);
      if (id && box) badges.push({ id, box });
    });

    const groups = new Map<string, Box>();
    host.querySelectorAll<HTMLElement>('[data-mm-group]').forEach((el) => {
      const id = el.dataset.mmGroup;
      const box = rel(el);
      if (id && box) groups.set(id, box);
    });

    const tabs = new Map<string, { box: Box; group: string | null }>();
    host.querySelectorAll<HTMLElement>('[data-tab-value]').forEach((el) => {
      const value = el.dataset.tabValue;
      if (!value || tabs.has(value)) return;
      const box = rel(el);
      if (!box) return;
      const group = el.closest('[data-mm-group]')?.getAttribute('data-mm-group') ?? null;
      tabs.set(value, { box, group });
    });

    setGeo({ w: hostRect.width, h: hostRect.height, badges, groups, tabs });
  }, [hostId]);

  useEffect(() => {
    // Ukur setelah layout stabil (font + wrap selesai), lalu ikuti perubahan
    // ukuran. setState hanya dari callback asinkron (rAF / ResizeObserver /
    // fonts.ready) — bukan sinkron di badan effect.
    const raf = requestAnimationFrame(measure);
    rafRef.current = raf;

    const host = document.getElementById(hostId);
    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(() => measure());
      if (host) observer.observe(host);
      const list = host?.querySelector('[role="tablist"]');
      if (list) observer.observe(list);
    }
    window.addEventListener('resize', measure);
    if (typeof document !== 'undefined' && 'fonts' in document) {
      (document as Document & { fonts?: FontFaceSet }).fonts?.ready.then(() => measure()).catch(() => undefined);
    }

    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      observer?.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [measure, hostId]);

  // Belum terukur atau badge heading tidak ada → jangan render apa pun
  // (aman SSR, tanpa hydration mismatch).
  if (!geo || geo.badges.length < 2) return null;

  // === REL KIRI — gutter kiri container, sejajar kiri semua heading ===
  const minBadgeX = Math.min(...geo.badges.map((b) => b.box.x));
  const leftRailX = clamp(minBadgeX - 14, 6, minBadgeX - 4);
  const badgeCys = geo.badges.map((b) => b.box.y + b.box.h / 2);
  const railTopY = Math.min(...badgeCys);
  const railBottomY = Math.max(...badgeCys);
  const railD = roundedElbow([
    { x: leftRailX, y: railTopY },
    { x: leftRailX, y: railBottomY },
  ]);
  const badgeById = new Map(geo.badges.map((b) => [b.id, b.box]));
  const activeGroup = activeTab ? geo.tabs.get(activeTab)?.group ?? null : null;

  // Tab per kategori, urut kiri → kanan (arah laju bus).
  const tabsByGroup = new Map<string, Box[]>();
  geo.tabs.forEach((t) => {
    if (!t.group) return;
    const list = tabsByGroup.get(t.group) ?? [];
    list.push(t.box);
    tabsByGroup.set(t.group, list);
  });
  tabsByGroup.forEach((list) => list.sort((a, b) => a.x + a.w / 2 - (b.x + b.w / 2)));

  // Rute kawat per kategori: bus per baris tab + rel kanan — dijamin tidak
  // melintasi tab mana pun walau tab wrap beberapa baris.
  const routes = new Map<string, GroupRoute & { tone: MindTone; active: boolean; idx: number }>();
  geo.badges.forEach((b, idx) => {
    const route = buildGroupRoute(b.id, b.box, geo.groups.get(b.id), tabsByGroup.get(b.id) ?? [], geo.h);
    if (!route) return;
    routes.set(b.id, { ...route, tone: GROUP_TONES[b.id] ?? 'slate', active: activeGroup === b.id, idx });
  });

  // === STUB HEADING (rel → badge kategori) ===
  const stubs = geo.badges.map((b, idx) => {
    const badge = b.box;
    const bc = center(badge);
    return {
      id: b.id,
      d: roundedElbow([{ x: leftRailX, y: bc.y }, { x: badge.x - 1.5, y: bc.y }]),
      tone: GROUP_TONES[b.id] ?? 'slate',
      active: activeGroup === b.id,
      idx,
    };
  });

  // === DROP GRUP — sambungan vertikal rel → bus baris-0 tiap kategori ===
  const drops = [...routes.values()].map((g) => ({
    id: g.id,
    d: roundedElbow([
      { x: leftRailX, y: g.badge.y + g.badge.h / 2 },
      { x: leftRailX, y: g.busY[0] },
    ]),
    tone: g.tone,
    active: g.active,
    idx: g.idx,
  })).filter((d) => d.d);

  // === BUS GRUP — bus per baris + rel kanan; tak pernah menimpa tab ===
  const wires = [...routes.values()].flatMap((g) => {
    const ds = [groupRow0WirePath(g, leftRailX)];
    for (let r = 1; r < g.rows.length; r++) ds.push(groupRowWirePath(g, r));
    return ds.map((d, i) => ({
      key: `wire-${g.id}-${i}`,
      d,
      tone: g.tone,
      active: g.active,
      idx: g.idx,
    }));
  });

  // === TAB PESERTA ALUR DATA (untuk port ujung) ===
  const flowTabs = new Set<string>();
  flows.forEach((f) => {
    flowTabs.add(f.from);
    flowTabs.add(f.to);
  });

  // === PULSA DATA — kometa melaju di atas rel & bus:
  // tab sumber → bus barisnya → rel kanan → bus baris-0 → rel kiri →
  // rel → bus tujuan → tab konsumen.
  const STAGGER = 0.55;
  const cometFlows = flows
    .map((f, index) => {
      const fromTab = geo.tabs.get(f.from);
      const toTab = geo.tabs.get(f.to);
      const routeFrom = fromTab?.group ? routes.get(fromTab.group) : undefined;
      const routeTo = toTab?.group ? routes.get(toTab.group) : undefined;
      if (!fromTab || !toTab || !routeFrom || !routeTo) return null;
      const pts: Pt[] = [
        ...routeTabToRailPts(fromTab.box, routeFrom, leftRailX),
        ...routeTabToRailPts(toTab.box, routeTo, leftRailX).reverse(),
      ];
      return {
        key: `flow-${f.from}-${f.to}-${index}`,
        d: roundedElbow(pts),
        tone: f.tone,
        note: f.note,
        active: activeTab === f.from || activeTab === f.to,
        delay: `${((index % 6) * STAGGER).toFixed(2)}s`,
      };
    })
    .filter((f): f is NonNullable<typeof f> => f !== null);

  // === PORT TAB (titik ujung alur data berdenyut, di tepi bawah tab) ===
  const ports: Array<{ key: string; pt: Pt; tone: MindTone; active: boolean; delay: string }> = [];
  let portIdx = 0;
  geo.tabs.forEach((t, value) => {
    if (!flowTabs.has(value) || !t.group) return;
    ports.push({
      key: `port-${value}`,
      pt: tabBottomAnchor(t.box),
      tone: GROUP_TONES[t.group] ?? 'slate',
      active: value === activeTab,
      delay: `${((portIdx++ % 5) * 0.6).toFixed(2)}s`,
    });
  });

  return (
    <svg
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 z-20 print:hidden ${className}`}
      width={geo.w}
      height={geo.h}
      viewBox={`0 0 ${geo.w} ${geo.h}`}
    >
      <defs>
        {/* Gradien stub heading: indigo di rel → warna domain di badge. */}
        {stubs.map((s) => {
          const badge = badgeById.get(s.id);
          if (!badge) return null;
          const bc = center(badge);
          return (
            <linearGradient
              key={`stubgrad-${s.id}`}
              id={`mm-stubgrad-${s.id}`}
              gradientUnits="userSpaceOnUse"
              x1={r1(leftRailX)}
              y1={r1(bc.y)}
              x2={r1(badge.x)}
              y2={r1(bc.y)}
            >
              <stop offset="0%" stopColor={RAIL_COLOR} />
              <stop offset="100%" stopColor={TONES[s.tone].base} />
            </linearGradient>
          );
        })}
        <filter id="mm-glow" x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation="1.7" />
        </filter>
      </defs>

      {/* 1) REL UTAMA — garis inti vertikal + dash berjalan */}
      {railD && (
        <g>
          <path d={railD} fill="none" stroke={RAIL_COLOR} strokeWidth={2} strokeLinecap="round" opacity={0.85} />
          <path
            d={railD}
            fill="none"
            stroke={RAIL_PULSE}
            strokeWidth={2.4}
            strokeLinecap="round"
            pathLength={1}
            strokeDasharray="0.035 0.115"
            className="mm-wire-flow"
            style={{ animationDuration: '5.2s' }}
            opacity={0.6}
          />
        </g>
      )}

      {/* 2) STUB HEADING — percabangan rel → badge, dash berjalan keluar rel */}
      {stubs.map((s) => (
        <g key={`stub-${s.id}`}>
          {s.d && (
            <>
              <path
                d={s.d}
                fill="none"
                stroke={`url(#mm-stubgrad-${s.id})`}
                strokeWidth={1.9}
                strokeLinecap="round"
                strokeLinejoin="round"
                opacity={s.active ? 0.95 : 0.75}
              />
              <path
                d={s.d}
                fill="none"
                stroke={TONES[s.tone].pulse}
                strokeWidth={1.9}
                strokeLinecap="round"
                pathLength={1}
                strokeDasharray="0.035 0.115"
                className="mm-wire-flow"
                style={{ animationDelay: `${(s.idx * 0.4).toFixed(2)}s`, animationDuration: '2.6s' }}
                opacity={s.active ? 0.85 : 0.5}
              />
            </>
          )}
        </g>
      ))}

      {/* 3) DROP GRUP — sambungan rel → bus baris-0 tiap kategori */}
      {drops.map((c) => (
        <g key={`drop-${c.id}`}>
          <path
            d={c.d}
            fill="none"
            stroke={TONES[c.tone].base}
            strokeWidth={1.5}
            strokeLinecap="round"
            opacity={c.active ? 0.85 : 0.45}
          />
        </g>
      ))}

      {/* 4) BUS GRUP — bus per baris + rel kanan; tak pernah menimpa tab */}
      {wires.map((c) => (
        <g key={c.key}>
          {c.d && (
            <>
              <path
                d={c.d}
                fill="none"
                stroke={TONES[c.tone].base}
                strokeWidth={1.5}
                strokeLinecap="round"
                strokeLinejoin="round"
                opacity={c.active ? 0.85 : 0.45}
              />
              <path
                d={c.d}
                fill="none"
                stroke={TONES[c.tone].pulse}
                strokeWidth={1.5}
                strokeLinecap="round"
                pathLength={1}
                strokeDasharray="0.035 0.115"
                className="mm-wire-flow"
                style={{ animationDelay: `${(c.idx * 0.55).toFixed(2)}s`, animationDuration: '3.6s' }}
                opacity={c.active ? 0.8 : 0.45}
              />
            </>
          )}
        </g>
      ))}

      {/* 5) PULSA DATA — kometa bercahaya melaju di atas rel & bus */}
      {cometFlows.map((f) => (
        <g key={f.key}>
          <title>{f.note ?? f.key}</title>
          <path
            d={f.d}
            fill="none"
            stroke={TONES[f.tone].pulse}
            strokeWidth={5}
            strokeLinecap="round"
            pathLength={1}
            strokeDasharray="0.055 0.945"
            className={`mm-comet-glow${f.active ? ' mm-comet--active' : ''}`}
            style={{ animationDelay: f.delay }}
            opacity={f.active ? 0.55 : 0.3}
            filter="url(#mm-glow)"
          />
          <path
            d={f.d}
            fill="none"
            stroke={TONES[f.tone].pulse}
            strokeWidth={f.active ? 2.7 : 2.1}
            strokeLinecap="round"
            pathLength={1}
            strokeDasharray="0.055 0.945"
            className={`mm-comet${f.active ? ' mm-comet--active' : ''}`}
            style={{ animationDelay: f.delay }}
            opacity={0.95}
          />
        </g>
      ))}

      {/* 6) PORT TAB — titik ujung alur data berdenyut halus */}
      {ports.map((p) => (
        <g key={p.key}>
          <circle
            cx={r1(p.pt.x)}
            cy={r1(p.pt.y)}
            r={5.5}
            fill={TONES[p.tone].pulse}
            className="mm-port-halo"
            style={{ animationDelay: p.delay }}
            opacity={p.active ? 0.34 : 0.2}
          />
          <circle
            cx={r1(p.pt.x)}
            cy={r1(p.pt.y)}
            r={2.1}
            fill={TONES[p.tone].pulse}
            stroke={TONES[p.tone].base}
            strokeWidth={0.7}
            opacity={p.active ? 1 : 0.75}
          />
        </g>
      ))}
    </svg>
  );
}
