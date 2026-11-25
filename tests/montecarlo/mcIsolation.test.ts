/**
 * MONTE CARLO — uji isolasi (aturan mutlak §1 no.1–3):
 *  1. Tidak ada file Monte Carlo yang mengimpor modul AusSAR/IAMSAR.
 *  2. Seluruh kode Monte Carlo hanya menambah file baru + registrasi tombol
 *     yang dilaporkan di page.tsx (cek pola suntingan page.tsx minimal).
 * Jalankan: bun test tests/montecarlo/mcIsolation.test.ts
 */
import { describe, expect, test } from 'bun:test';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = join(import.meta.dir, '..', '..');

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
}

const FORBIDDEN = ['methods/aussar', 'methods/iamsar', "@/methods/aussar", "@/methods/iamsar"];

describe('Isolasi modul Monte Carlo', () => {
  test('tidak ada impor ke modul AusSAR/IAMSAR dari folder Monte Carlo', () => {
    const files = [
      ...walk(join(ROOT, 'src/montecarlo')),
      ...walk(join(ROOT, 'src/app/montecarlo')),
    ].filter((f) => /\.(ts|tsx)$/.test(f));
    expect(files.length).toBeGreaterThan(5);
    const violations: string[] = [];
    // hanya impor AKTIF (statement import/require) — komentar dokumen dikecualikan
    const importRe = /(?:from\s+|require\(\s*|import\s*\(\s*)['"][^'"]*methods\/(aussar|iamsar)[^'"]*['"]/;
    for (const f of files) {
      const src = readFileSync(f, 'utf8');
      const noComments = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
      if (importRe.test(noComments)) violations.push(f);
    }
    expect(violations).toEqual([]);
  });

  test('page.tsx hanya ditambah (blok Monte Carlo), tidak mengubah baris toggle', () => {
    const page = readFileSync(join(ROOT, 'src/app/page.tsx'), 'utf8');
    // toggle tetap hanya dua tombol dari listProfiles() — tanpa opsi ketiga
    expect((page.match(/listProfiles\(\)/g) ?? []).length).toBe(1);
    expect(page.includes("aria-label=\"Pilih profil metode SAR\"")).toBe(true);
    // blok Monte Carlo = penambahan murni dengan penanda jelas
    expect(page.includes('MONTE CARLO')).toBe(true);
    expect(page.includes('MonteCarloScreen')).toBe(true);
  });

  test('CSS Monte Carlo ter-scope (CSS module, tanpa aturan global baru)', () => {
    const files = walk(join(ROOT, 'src/montecarlo')).filter((f) => f.endsWith('.module.css'));
    expect(files.length).toBeGreaterThan(0);
    for (const f of files) {
      const src = readFileSync(f, 'utf8');
      // tidak menimpa selektor global (body, html, :root, .leaflet-*)
      expect(/(^|\n)(body|html|:root)\s*\{/.test(src)).toBe(false);
      expect(/\.leaflet-/.test(src)).toBe(false);
      // semua kelas pakai prefix mc- atau selektor &: di dalam module scope
      const classDefs = [...src.matchAll(/\.([A-Za-z][\w-]*)\s*[,{]/g)].map((m) => m[1]);
      for (const c of classDefs) {
        expect(c.startsWith('mc')).toBe(true);
      }
    }
  });
});
