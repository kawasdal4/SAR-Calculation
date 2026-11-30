'use client';

/**
 * KOTAK KOORDINAT PETA (kiri-atas) — LKP, titik A–D, Datum (L/R), CSP &
 * Exit Point tiap SRU.
 *
 * Permintaan operator (profil IAMSAR): layar penuh peta menampilkan HANYA
 * peta + vektor/label/kotak search area/search pattern dan SATU text box
 * kiri-atas berisi koordinat kunci; hasil cetak peta memakai tampilan yang
 * sama. Komponen ini dipakai: layar penuh kontainer Media Plot Worksheet,
 * layar penuh kartu Peta Laut utama, dan MediaPrintDialog (kotak tercetak).
 *
 * Isi = struktur ScanPrintBoxData yang sama dengan cetakan peta hasil scan
 * (satu sumber format koordinat: formatScanCoord → formatDMS).
 */
import { formatScanCoord, type ScanPrintBoxData } from '@/lib/sar/scanPrint';

export default function SarMapCoordBox({
  box,
  title = 'KOORDINAT OPERASI PENCARIAN',
}: {
  box: ScanPrintBoxData;
  title?: string;
}) {
  const rows: Array<{ key: string; k: string; v: string }> = [];
  if (box.lkp) rows.push({ key: 'lkp', k: 'LKP', v: formatScanCoord(box.lkp) });
  if (box.datumLeft) rows.push({ key: 'datL', k: 'Datum L', v: formatScanCoord(box.datumLeft) });
  else if (box.datum) rows.push({ key: 'datum', k: 'Datum', v: formatScanCoord(box.datum) });
  if (box.datumRight) rows.push({ key: 'datR', k: 'Datum R', v: formatScanCoord(box.datumRight) });
  (box.corners ?? []).forEach((corner, i) =>
    rows.push({ key: `c${i}-${corner.label}`, k: corner.label, v: formatScanCoord(corner.pos) }),
  );
  (box.sruCsp ?? []).forEach((entry, i) =>
    rows.push({
      key: `csp${i}-${entry.sru}`,
      k: `CSP ${entry.sru}`,
      v: entry.pos ? formatScanCoord(entry.pos) : '—',
    }),
  );
  (box.sruExit ?? []).forEach((entry, i) =>
    rows.push({
      key: `exit${i}-${entry.sru}`,
      k: `Exit ${entry.sru}`,
      v: entry.pos ? formatScanCoord(entry.pos) : '—',
    }),
  );
  if (rows.length === 0) return null;
  return (
    <div className="sar-map-coord-box" role="region" aria-label="Koordinat operasi pencarian (LKP, A-D, Datum, CSP & Exit tiap SRU)">
      <div className="sar-map-coord-box-title">{title}</div>
      <table>
        <tbody>
          {rows.map((row) => (
            <tr key={row.key}>
              <td className="k">{row.k}</td>
              <td className="v">{row.v}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
