'use client';

/**
 * MONTE CARLO — halaman verifikasi leeway (/montecarlo/verifikasi-leeway).
 *
 * HANYA BACA (spesifikasi §5): plot kurva leeway per kategori dari
 * leeway_iamsar2022.json + tabel nilai pada 5/10/20/30 kt dengan kolom
 * "sesuai gambar IAMSAR? (ya/tidak)".
 *
 * Kolom ya/tidak PRA-DIISI hasil verifikasi otomatis (leeway_verifikasi.json,
 * dihasilkan scripts/verifyLeeway.ts): pencocokan rekonstruksi MC terhadap
 * digitisasi resmi manual (src/methods/iamsar/leewayN.ts — PDF IAMSAR 2022
 * Vol II, analisis piksel) + nilai uji spesifikasi §5. Pilihan manual
 * pengguna (localStorage) tetap MENIMPA isi awal; memilih "— auto —"
 * mengembalikan tampilan ke verdict otomatis.
 * Status verifikasi (confidence) wajib tampil.
 */

import { useEffect, useMemo, useState } from 'react';

import {
  LEEWAY_DATA,
  leewaySpeedKts,
  listLeewayCategories,
  type LeewayCategory,
} from '../leeway';
import verdictJson from '../data/leeway_verifikasi.json';
import styles from '../styles/montecarlo.module.css';

/** Anotasi confidence IAMSAR (Figure N-2/N-3) — bahasa asli manual,
 *  TIDAK diterjemahkan (lihat juga CONFIDENCE_LABEL di MonteCarloScreen). */
const CONFIDENCE_LABEL: Record<string, string> = {
  tinggi: 'high confidence',
  sedang: 'medium confidence',
  rendah: 'low confidence',
};

const CHECK_KEY = 'mc.leewayVerify.v1';
const WIND_POINTS = [5, 10, 20, 30];

interface VerdictRow {
  id: string;
  label: string;
  verdict: 'ya' | 'tidak';
  note: string;
}

const VERDICTS = verdictJson as unknown as {
  meta: { generated_at: string; ringkasan: string; metode: string };
  results: VerdictRow[];
};

/** Verdict otomatis per kategori (pra-isi kolom ya/tidak). */
const AUTO_VERDICT: Record<string, 'ya' | 'tidak'> = Object.fromEntries(
  VERDICTS.results.map((r) => [r.id, r.verdict]),
);
/** Catatan verifikasi otomatis (tooltip pada select). */
const AUTO_NOTE: Record<string, string> = Object.fromEntries(
  VERDICTS.results.map((r) => [r.id, r.note]),
);

function curvePoints(cat: LeewayCategory): string {
  const pts: string[] = [];
  for (let u = 0; u <= 35; u += 1) {
    const lw = leewaySpeedKts(cat.id, u).speedKts;
    pts.push(`${(u / 35) * 560},${100 - Math.min(100, (lw / 2.2) * 100)}`);
  }
  return pts.join(' ');
}

export default function MCLeewayVerify() {
  const cats = useMemo(() => listLeewayCategories(), []);
  const [checks, setChecks] = useState<Record<string, 'ya' | 'tidak' | undefined>>({});

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(CHECK_KEY);
      if (raw) setChecks(JSON.parse(raw) as Record<string, 'ya' | 'tidak' | undefined>);
    } catch {
      /* storage diblokir — abaikan */
    }
  }, []);

  const setCheck = (id: string, v: 'ya' | 'tidak' | undefined): void => {
    const next = { ...checks, [id]: v };
    setChecks(next);
    try {
      window.localStorage.setItem(CHECK_KEY, JSON.stringify(next));
    } catch {
      /* abaikan */
    }
  };

  /** Nilai efektif kolom: pilihan manual pengguna → jika kosong, verdict otomatis. */
  const effective = (id: string): 'ya' | 'tidak' | undefined => checks[id] ?? AUTO_VERDICT[id];

  const flagged = VERDICTS.results.filter((r) => r.verdict === 'tidak');

  const [activeFig, setActiveFig] = useState<'N-2' | 'N-3'>('N-2');
  const figCats = cats.filter((c) => c.figure === activeFig);
  const linesFig = LEEWAY_DATA.lines.filter((l) => l.figure === activeFig);

  return (
    <div style={{ minHeight: '100vh', background: '#f1f5f9', padding: 16, color: '#0f172a', fontFamily: 'ui-sans-serif, system-ui, sans-serif' }}>
      <div style={{ maxWidth: 1100, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ background: '#1e1b4b', color: '#fff', borderRadius: 10, padding: '12px 16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
          <div>
            <div className={styles.mcHeaderTitle}>Verifikasi Data Leeway — Figure N-2 &amp; N-3 (IAMSAR 2022)</div>
            <div className={styles.mcHeaderSub}>Halaman HANYA BACA · bandingkan dengan graf manual · pemeriksaan disimpan lokal (localStorage)</div>
          </div>
          <a href="/" className={`${styles.mcBtn} ${styles.mcBtnSecondary}`} style={{ textDecoration: 'none' }}>Kembali ke app</a>
        </div>

        <div className={styles.mcPanel}>
          <div className={styles.mcWarn}>
            <b>Status verifikasi ekstraksi:</b> {LEEWAY_DATA.meta.status_verifikasi['N-2']} {LEEWAY_DATA.meta.status_verifikasi['N-3']}
            <br />
            {LEEWAY_DATA.meta.provenance}
          </div>
        </div>

        <div className={styles.mcPanel}>
          <div className={styles.mcRow}>
            <button type="button" className={activeFig === 'N-2' ? styles.mcBtn : `${styles.mcBtn} ${styles.mcBtnSecondary}`} onClick={() => setActiveFig('N-2')}>
              Fig N-2 — liferaft / PIW / aviation
            </button>
            <button type="button" className={activeFig === 'N-3' ? styles.mcBtn : `${styles.mcBtn} ${styles.mcBtnSecondary}`} onClick={() => setActiveFig('N-3')}>
              Fig N-3 — vessel / boat / debris
            </button>
          </div>
          <svg viewBox="0 0 620 130" style={{ width: '100%', maxWidth: 620, background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 8, marginTop: 10 }}>
            {[0.5, 1, 1.5, 2].map((lw) => (
              <g key={lw}>
                <line x1={40} x2={600} y1={100 - (lw / 2.2) * 100} y2={100 - (lw / 2.2) * 100} stroke="#e2e8f0" />
                <text x={4} y={104 - (lw / 2.2) * 100} fontSize={7} fill="#64748b">{lw.toFixed(1)} kt</text>
              </g>
            ))}
            {[0, 5, 10, 15, 20, 25, 30, 35].map((u) => (
              <text key={u} x={40 + (u / 35) * 560} y={112} fontSize={7} fill="#64748b" textAnchor="middle">{u}</text>
            ))}
            <text x={300} y={125} fontSize={7} fill="#475569" textAnchor="middle">angin (kt)</text>
            {linesFig.map((l, i) => {
              const cat = figCats.find((c) => c.lineId === l.id);
              if (!cat) return null;
              const color = `hsl(${(i * 47) % 360}, 70%, 40%)`;
              return (
                <polyline key={l.id} points={curvePoints(cat)} fill="none" stroke={color} strokeWidth={l.dashed ? 1 : 1.5} strokeDasharray={l.dashed ? '3 2' : undefined} />
              );
            })}
            <line x1={40 + (6 / 35) * 560} x2={40 + (6 / 35) * 560} y1={0} y2={100} stroke="#94a3b8" strokeDasharray="2 2" />
            <text x={44 + (6 / 35) * 560} y={12} fontSize={7} fill="#94a3b8">kink 6 kt</text>
          </svg>
          <div className={styles.mcNote} style={{ marginTop: 6 }}>
            Garis putus-putus = confidence rendah (dash sparse; di bawah 6 kt hanya interpolasi lurus ke nol). Garis N2-P2 memakai tabel titik per 2 kt (tidak lurus penuh).
          </div>
        </div>

        <div className={styles.mcPanel}>
          <table className={styles.mcTable}>
            <thead>
              <tr>
                <th>Kategori (label Fig)</th>
                <th>Div</th>
                <th>Err (kt)</th>
                <th>Line</th>
                <th>5 kt</th>
                <th>10 kt</th>
                <th>20 kt</th>
                <th>30 kt</th>
                <th>Confidence</th>
                <th>Sesuai gambar IAMSAR?</th>
              </tr>
            </thead>
            <tbody>
              {figCats.map((c) => (
                <tr key={c.id}>
                  <td>{c.label}</td>
                  <td>±{c.divergenceDeg}°</td>
                  <td>{c.probableLeewayErrorKts}</td>
                  <td>{c.lineId}</td>
                  {WIND_POINTS.map((u) => (
                    <td key={u} style={{ fontFamily: 'monospace' }}>{leewaySpeedKts(c.id, u).speedKts.toFixed(2)}</td>
                  ))}
                  <td>{CONFIDENCE_LABEL[c.confidence] ?? c.confidence}</td>
                  <td>
                    <select
                      value={effective(c.id) ?? ''}
                      onChange={(e) => setCheck(c.id, (e.target.value || undefined) as 'ya' | 'tidak' | undefined)}
                      title={`Verifikasi otomatis: ${AUTO_NOTE[c.id] ?? '-'} — pilihan manual menimpa isi awal.`}
                      className={`${styles.mcSelect} ${styles.mcSelectSmall}`}
                      style={
                        effective(c.id) === 'tidak'
                          ? { borderColor: '#dc2626', background: '#fef2f2', fontWeight: 700 }
                          : effective(c.id) === 'ya'
                            ? { background: '#f0fdf4' }
                            : undefined
                      }
                    >
                      <option value="">— auto ({AUTO_VERDICT[c.id] ?? '?'}) —</option>
                      <option value="ya">ya</option>
                      <option value="tidak">tidak</option>
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className={styles.mcNote} style={{ marginTop: 8 }}>
            Kolom ya/tidak PRA-DIISI hasil verifikasi otomatis ({VERDICTS.meta.ringkasan}, {VERDICTS.meta.generated_at})
            — rekonstruksi MC dicocokkan dengan digitisasi resmi manual <code>src/methods/iamsar/leewayN.ts</code>{' '}
            (divergensi &amp; error = angka tercetak legenda; garis: Δslope ≤ 0,002, Δintercept ≤ 0,03, ΔLW 10/20/30 kt &lt; 0,05 kt){' '}
            plus nilai uji spesifikasi §5. Detil per kategori: <code>src/montecarlo/data/leeway_verifikasi.json</code>{' '}
            (tooltip pada tiap select). Pilihan manual Anda (localStorage) menimpa isi awal; pilih "— auto —" untuk kembali.
          </div>
          {flagged.length > 0 && (
            <div className={styles.mcWarn} style={{ marginTop: 6 }}>
              <b>Perlu pembacaan ulang manual ({flagged.length}):</b>{' '}
              {flagged.map((f) => (
                <div key={f.id}>• {f.label} — {f.note}</div>
              ))}
            </div>
          )}
          <div className={styles.mcNote} style={{ marginTop: 8 }}>
            Nilai uji unit spesifikasi §5 (tersedia di <code>tests/montecarlo/mcLeeway.test.ts</code>): N3-D@20=0,60 · N3-J@20=1,41 · N3-A@34=0,58 · N2-P6@20=0,87 (0,042×20+0,03) · wind current 20 kt=0,715.
          </div>
        </div>
      </div>
    </div>
  );
}
