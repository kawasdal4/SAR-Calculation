/**
 * PENGGAMBAR OVERLAY PETA IAMSAR — TIRUAN PENUH CARA PETA LAUT (SeaMap)
 * PROFIL AusSAR (permintaan operator: "cara pelabelan vektor di peta ONC,
 * LAUT, DARAT tiru pada profile AusSAR").
 *
 * Sebelum modul ini, IamsarOncMap/IamsarLandMap menggambar overlay dengan
 * circleMarker + tooltip biasa — label vektor tidak terlihat. Modul ini
 * menyalin cara SeaMap (profil AusSAR) menampilkan overlay:
 *  - Marker: ikon bulat berwarna (◆ titik awal, ✕ datum) + label permanen
 *    kelas `sar-point-label` dengan PENEMPATAN ANTI-TABRAK (8 kandidat arah,
 *    skor tumpang tindih — algoritma yang sama dengan SeaMap) + popup
 *    koordinat DMS saat marker diklik.
 *  - Garis vektor: label DIROTASI mengikuti arah segmen (kelas
 *    `sar-line-label-rot`, dipinggiri warna garis) via placeAlongLineLabels,
 *    plus PANAH arah di 68% garis (pola SeaMap) — label "NAMA - ddd°/d.d nm"
 *    dibangun oleh iamsarMapOverlay (format label halaman AusSAR).
 *  - Poligon: label permanen di pusat (kelas `sar-area-label`).
 *  - Lingkaran: tooltip saat hover (kelas `sar-circle-label`).
 *
 * Dipakai IamsarOncMap & IamsarLandMap (instance Leaflet terpisah, tetap
 * tanpa wiring state — data overlay datang sebagai props dari store/engine
 * worksheet IAMSAR yang sama). Fungsi murni per panggilan: mengembalikan
 * dispose() untuk melepas listener dan label titik.
 */
import L from 'leaflet';
import {
  placeAlongLineLabels,
  type LabelPlacement,
} from '@/lib/sar/labelPlacement';
import type {
  IamsarMapCircle,
  IamsarMapLine,
  IamsarMapMarker,
  IamsarMapPolygon,
} from '@/lib/sar/iamsarMapOverlay';

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[char] ?? char);
}

/** Ikon marker bulat berwarna — salinan makeColoredIcon SeaMap (AusSAR). */
function makeIamsarMarkerIcon(
  color: string,
  isStart?: boolean,
  isDatum?: boolean,
  sequence?: number,
  cross?: boolean,
) {
  const shape = sequence !== undefined
    ? String(sequence)
    : cross
      ? '✕'
      : isStart
        ? '◆'
        : isDatum
          ? '◉'
          : '●';
  const size = cross ? 26 : isStart ? 22 : 18;
  return L.divIcon({
    className: 'sar-marker',
    html: `<div style="
      background:${color};
      width:${size}px;
      height:${size}px;
      border-radius:50%;
      border: ${cross ? 3 : 2}px solid #fff;
      box-shadow: 0 0 ${cross ? 7 : 4}px rgba(0,0,0,${cross ? 0.75 : 0.6});
      display:flex;align-items:center;justify-content:center;
      color:#fff;font-size:${cross ? 14 : sequence !== undefined ? 9 : 11}px;font-weight:bold;
    ">${shape}</div>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    popupAnchor: [0, -10],
  });
}

/** Format DMS — salinan formatDMS SeaMap (AusSAR). */
function formatDMS(value: number, isLat: boolean): string {
  const hemi = isLat ? (value >= 0 ? 'N' : 'S') : value >= 0 ? 'E' : 'W';
  const abs = Math.abs(value);
  const deg = Math.floor(abs);
  const minFull = (abs - deg) * 60;
  const min = Math.floor(minFull);
  const sec = ((minFull - min) * 60).toFixed(1);
  const dStr = deg.toString().padStart(isLat ? 2 : 3, '0');
  return `${dStr}°${min.toString().padStart(2, '0')}'${sec}"${hemi}`;
}

export interface IamsarOverlayInput {
  markers?: IamsarMapMarker[];
  lines?: IamsarMapLine[];
  polygons?: IamsarMapPolygon[];
  circles?: IamsarMapCircle[];
}

/**
 * Gambar overlay ke `layer` (LayerGroup milik komponen peta) dengan gaya
 * SeaMap AusSAR. Label titik (permanent tooltip) ditambahkan ke `map`
 * langsung (pola SeaMap) agar bisa digeser per kandidat posisi. Menggambar
 * ulang saat zoom/move/resize agar rotasi label garis tetap akurat.
 * Mengembalikan dispose() — WAJIB dipanggil saat data berganti/unmount.
 */
export function drawIamsarOverlayLayers(
  map: L.Map,
  layer: L.LayerGroup,
  input: IamsarOverlayInput,
): () => void {
  const markers = input.markers ?? [];
  const lines = input.lines ?? [];
  const polygons = input.polygons ?? [];
  const circles = input.circles ?? [];
  let pointLabels: L.Tooltip[] = [];

  const draw = () => {
    // Bersihkan render lama (label titik menempel di map, bukan layer).
    for (const label of pointLabels) map.removeLayer(label);
    pointLabels = [];
    layer.clearLayers();

    // ---- Marker + label permanen anti-tabrak + popup DMS (cara SeaMap) ----
    const labelCandidates: Array<{
      marker: L.Marker;
      tooltip: L.Tooltip;
      text: string;
      preferred?: IamsarMapMarker['labelDirection'];
    }> = [];
    markers.forEach((m) => {
      if (!m.position || !Number.isFinite(m.position.lat) || !Number.isFinite(m.position.lng)) return;
      const color = m.color ?? '#ef4444';
      const marker = L.marker([m.position.lat, m.position.lng], {
        icon: makeIamsarMarkerIcon(color, m.isStart, m.isDatum, m.sequence, m.cross),
      }).addTo(layer);
      if (m.showLabel) {
        const tooltip = L.tooltip({
          permanent: true,
          direction: 'center',
          className: 'sar-point-label',
          opacity: 1,
          interactive: false,
        })
          .setLatLng(m.position)
          .setContent(escapeHtml(m.label));
        tooltip.addTo(map);
        pointLabels.push(tooltip);
        labelCandidates.push({ marker, tooltip, text: m.label, preferred: m.labelDirection });
      }
      marker.bindPopup(
        `<b>${escapeHtml(m.label)}</b><br/>${formatDMS(m.position.lat, true)}, ${formatDMS(m.position.lng, false)}` +
          (m.source ? `<br/><span style="font-size:10px;color:#475569">Sumber: ${escapeHtml(m.source)}</span>` : ''),
      );
    });

    const placeLabels = () => {
      if (!map.getContainer().isConnected || labelCandidates.length === 0) return;
      const size = map.getSize();
      const placed: Array<{ left: number; top: number; right: number; bottom: number }> = [];
      for (const item of labelCandidates) {
        const point = map.latLngToContainerPoint(item.marker.getLatLng());
        const width = Math.min(size.x - 12, Math.max(44, item.text.length * 6.5 + 18));
        const height = 24;
        const margin = 12;
        const candidates = [
          { direction: 'top' as const, left: point.x - width / 2, top: point.y - height - margin },
          { direction: 'right' as const, left: point.x + margin, top: point.y - height / 2 },
          { direction: 'bottom' as const, left: point.x - width / 2, top: point.y + margin },
          { direction: 'left' as const, left: point.x - width - margin, top: point.y - height / 2 },
          { direction: 'top' as const, left: point.x + 14, top: point.y - height - margin },
          { direction: 'top' as const, left: point.x - width - 14, top: point.y - height - margin },
          { direction: 'bottom' as const, left: point.x + 14, top: point.y + margin },
          { direction: 'bottom' as const, left: point.x - width - 14, top: point.y + margin },
        ];
        let best: typeof candidates[number] | undefined;
        let bestScore = Number.POSITIVE_INFINITY;
        for (const candidate of candidates) {
          const rect = { left: candidate.left, top: candidate.top, right: candidate.left + width, bottom: candidate.top + height };
          let score = candidate.direction === item.preferred ? 0 : 28;
          const overflow = Math.max(0, 6 - rect.left) + Math.max(0, rect.right - (size.x - 6))
            + Math.max(0, 6 - rect.top) + Math.max(0, rect.bottom - (size.y - 6));
          score += overflow * 80;
          for (const other of placed) {
            const overlapWidth = Math.max(0, Math.min(rect.right, other.right) - Math.max(rect.left, other.left));
            const overlapHeight = Math.max(0, Math.min(rect.bottom, other.bottom) - Math.max(rect.top, other.top));
            score += overlapWidth * overlapHeight * 4;
          }
          if (score < bestScore) { best = candidate; bestScore = score; }
        }
        if (!best) continue;
        const rect = { left: best.left, top: best.top, right: best.left + width, bottom: best.top + height };
        placed.push(rect);
        item.tooltip.setLatLng(map.containerPointToLatLng(L.point(rect.left + width / 2, rect.top + height / 2)));
      }
    };

    // ---- Garis + panah + label dirotasi (cara SeaMap) ----
    const pxSegs = lines
      .filter((l) => Number.isFinite(l.from?.lat) && Number.isFinite(l.from?.lng) && Number.isFinite(l.to?.lat) && Number.isFinite(l.to?.lng))
      .map((l) => ({
        line: l,
        a: map.latLngToLayerPoint([l.from.lat, l.from.lng]),
        b: map.latLngToLayerPoint([l.to.lat, l.to.lng]),
      }));

    const fontSizeOf = (l: IamsarMapLine) => (l.labelClassName === 'sar-pattern-label' ? 10 : 11);
    const placements = new Map<number, LabelPlacement>();
    const labeled = pxSegs
      .map((s, idx) => ({ s, idx }))
      .filter(({ s }) => !!s.line.label);
    if (labeled.length > 0) {
      const items = labeled.map(({ s, idx }) => ({
        id: String(idx),
        x1: s.a.x,
        y1: s.a.y,
        x2: s.b.x,
        y2: s.b.y,
        label: s.line.label as string,
      }));
      const obstacleSegments = pxSegs.map((s, idx) => ({
        id: String(idx),
        x1: s.a.x,
        y1: s.a.y,
        x2: s.b.x,
        y2: s.b.y,
      }));
      const centerPx = map.latLngToLayerPoint(map.getCenter());
      for (const pl of placeAlongLineLabels(items, {
        fontSize: 11,
        minPad: 3,
        padX: 6,
        obstacleSegments,
        sceneCenter: { x: centerPx.x, y: centerPx.y },
      })) {
        placements.set(Number(pl.id), pl);
      }
    }

    pxSegs.forEach((s, idx) => {
      const l = s.line;
      const polyline = L.polyline(
        [
          [l.from.lat, l.from.lng],
          [l.to.lat, l.to.lng],
        ],
        {
          color: l.color,
          weight: l.weight ?? 2.5,
          opacity: l.opacity ?? 0.85,
          dashArray: l.dashed ? '6 6' : undefined,
        },
      ).addTo(layer);
      if (l.arrow) {
        const startPx = s.a;
        const endPx = s.b;
        const dx = endPx.x - startPx.x;
        const dy = endPx.y - startPx.y;
        const anchorX = startPx.x + dx * 0.68;
        const anchorY = startPx.y + dy * 0.68;
        const angle = Math.atan2(dy, dx);
        const arrowLength = 8;
        const spread = 0.55;
        const left = map.layerPointToLatLng([
          anchorX + arrowLength * Math.cos(angle + Math.PI - spread),
          anchorY + arrowLength * Math.sin(angle + Math.PI - spread),
        ]);
        const anchor = map.layerPointToLatLng([anchorX, anchorY]);
        const right = map.layerPointToLatLng([
          anchorX + arrowLength * Math.cos(angle + Math.PI + spread),
          anchorY + arrowLength * Math.sin(angle + Math.PI + spread),
        ]);
        L.polyline([[left.lat, left.lng], [anchor.lat, anchor.lng], [right.lat, right.lng]], {
          color: l.color,
          weight: l.weight ?? 2.5,
          opacity: l.opacity ?? 0.85,
          interactive: false,
        }).addTo(layer);
      }
      // Hover pada garis menampilkan label (backup bila label rotasi tak muat).
      if (l.label) {
        polyline.bindTooltip(
          l.label + (l.source ? `<br/><span style="font-size:10px;color:#475569">Sumber: ${l.source.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</span>` : ''),
          { direction: 'top', className: 'sar-circle-label' },
        );
      }
      const pl = placements.get(idx);
      if (l.label && pl) {
        const fontSize = fontSizeOf(l);
        const isPattern = l.labelClassName === 'sar-pattern-label';
        const escaped = l.label.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
        const centerLL = map.layerPointToLatLng([pl.x, pl.y]);
        const icon = L.divIcon({
          className: 'sar-line-label-rot',
          iconSize: undefined,
          iconAnchor: [0, 0],
          html:
            `<div class="sar-line-label-inner">` +
            `<span class="sar-line-label-text${isPattern ? ' pattern' : ''}" ` +
            `style="transform:rotate(${pl.angleDeg}deg);border-left:3px solid ${l.color};font-size:${fontSize}px">` +
            `${escaped}</span></div>`,
        });
        L.marker(centerLL, { icon, interactive: false, keyboard: false }).addTo(layer);
      }
    });

    // ---- Poligon: garis solid + label permanen pusat (cara SeaMap) ----
    polygons.forEach((p) => {
      if (!p.points?.length || p.points.some((pt) => !Number.isFinite(pt?.lat) || !Number.isFinite(pt?.lng))) return;
      const latlngs = p.points.map((pt) => [pt.lat, pt.lng] as [number, number]);
      const poly = L.polygon(latlngs, {
        color: p.color,
        weight: 2,
        fillColor: p.fillColor ?? p.color,
        fillOpacity: p.fillOpacity ?? 0.15,
      }).addTo(layer);
      if (p.label) {
        // Label PERMANEN pendek (ukuran/posisi identik SeaMap AusSAR) —
        // lineage sumber hanya di popup klik, bukan menempel di peta.
        poly.bindTooltip(p.label, { permanent: true, direction: 'center', className: 'sar-area-label' });
      }
      if (p.source) {
        poly.bindPopup(
          `<b>${escapeHtml(p.designation ?? 'Area')}</b><br/>${escapeHtml(p.label ?? '')}` +
            `<br/><span style="font-size:10px;color:#475569">Sumber: ${p.source.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</span>`,
        );
      }
    });

    // ---- Lingkaran + tooltip (cara SeaMap) ----
    circles.forEach((c) => {
      if (!Number.isFinite(c.center?.lat) || !Number.isFinite(c.center?.lng) || !Number.isFinite(c.radiusNm)) return;
      const radiusMeters = c.radiusNm * 1852;
      const circle = L.circle([c.center.lat, c.center.lng], {
        radius: radiusMeters,
        color: c.color,
        weight: c.weight ?? 1.5,
        fillColor: c.fillColor ?? c.color,
        fillOpacity: c.fillOpacity ?? 0.08,
        dashArray: c.dashArray === null ? undefined : (c.dashArray ?? '3 3'),
      }).addTo(layer);
      if (c.label) {
        circle.bindTooltip(
          c.label + (c.source ? `<br/><span style="font-size:10px;color:#475569">Sumber: ${c.source.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</span>` : ''),
          { direction: 'top', className: 'sar-circle-label' },
        );
      }
    });

    // Penempatan label titik harus berjalan SETELAH layer terpasang supaya
    // posisi layar marker terkini (pola requestAnimationFrame SeaMap).
    requestAnimationFrame(placeLabels);
  };

  const redraw = () => draw();
  map.on('zoomend moveend resize', redraw);
  draw();

  return () => {
    map.off('zoomend moveend resize', redraw);
    for (const label of pointLabels) map.removeLayer(label);
    pointLabels = [];
    layer.clearLayers();
  };
}
