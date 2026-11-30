#!/bin/bash
# Verifikasi RUNTIME (headless) partikel warna kontur + legenda persentase
# survivor di MCMap — SATU sesi shell (proses background dibunuh antar call):
#   [1] siapkan agent-browser + browser binary
#   [2] bundle harness sungguhan (engine MonteCarlo + komponen MCMap ASLI)
#   [3] sajikan statis + buka di Chromium headless
#   [4] ukur: pane/canvas ada, legenda 7 baris persentase, toDataURL berubah
#       (partikel bergerak), dan piksel canvas memuat WARNA PITA KONTUR
#       (biru/cyan/hijau/lime/kuning/oranye/merah) — bukan satu warna gelap.
set +e
cd /home/z/my-project

echo "=== [1] agent-browser ==="
if ! command -v agent-browser >/dev/null 2>&1; then
  npm install -g agent-browser >/tmp/ab-install.log 2>&1
  echo "npm install exit: $?"
fi
if [ -z "$(ls ~/.cache/ms-playwright 2>/dev/null)" ]; then
  agent-browser install >/tmp/ab-browser.log 2>&1
  echo "browser install exit: $?"
fi
agent-browser --version 2>/dev/null | head -1

echo ""
echo "=== [2] Bundle harness (bun build) ==="
rm -rf /tmp/mcverify && mkdir -p /tmp/mcverify
bun build scripts/mcmap_harness.tsx --outdir /tmp/mcverify --minify 2>&1 | tail -3
ls /tmp/mcverify/
JS=$(ls /tmp/mcverify/*.js | head -1)
CSS=$(ls /tmp/mcverify/*.css 2>/dev/null | head -1)
[ -z "$JS" ] && { echo "BUNDLE GAGAL"; exit 1; }
cat > /tmp/mcverify/index.html <<EOF
<!doctype html><html><head><meta charset="utf-8">
$( [ -n "$CSS" ] && echo "<link rel=\"stylesheet\" href=\"./$(basename "$CSS")\">" )
<style>html,body{margin:0;padding:0}#root{width:1100px;height:640px}</style>
</head><body><div id="root"></div><script src="./$(basename "$JS")"></script></body></html>
EOF
echo "index.html siap (js=$(basename "$JS") css=$(basename "$CSS" 2>/dev/null))"

echo ""
echo "=== [3] Server statis + buka browser ==="
python3 -m http.server 8123 --directory /tmp/mcverify >/tmp/mcserve.log 2>&1 &
sleep 1
curl -s -o /dev/null -w "GET index.html -> HTTP %{http_code}\n" http://localhost:8123/index.html
agent-browser set viewport 1280 860
agent-browser open http://localhost:8123/index.html --timeout 60000
sleep 6
agent-browser errors 2>/dev/null | head -4

echo ""
echo "=== [4] Cek struktur: pane, canvas, legenda, 7 baris persentase ==="
agent-browser eval "(() => { const pane = document.querySelector('[class*=mcParticles-pane]'); const canvas = pane ? pane.querySelector('canvas') : null; const legend = document.querySelector('[class*=mcColorLegend]'); const rows = document.querySelectorAll('[class*=mcColorLegendRow]'); return JSON.stringify({pane: !!pane, canvas: !!canvas, legend: !!legend, rows: rows.length, rowTexts: Array.from(rows).map(r => r.textContent.trim())}); })()"

echo ""
echo "=== [5] Cek GERAK: simpan dataURL, tunggu 2,5 d, bandingkan ==="
agent-browser eval "(() => { const c = document.querySelector('[class*=mcParticles-pane] canvas'); window.__snap1 = c ? c.toDataURL() : ''; return window.__snap1.length; })()"
sleep 3
agent-browser eval "(() => { const c = document.querySelector('[class*=mcParticles-pane] canvas'); const now = c ? c.toDataURL() : ''; return JSON.stringify({before: window.__snap1.length, changed: now !== window.__snap1 && now.length > 0}); })()"

echo ""
echo "=== [6] Cek WARNA PITA KONTUR di piksel canvas ==="
agent-browser eval "(() => { const c = document.querySelector('[class*=mcParticles-pane] canvas'); if (!c) return 'NO CANVAS'; const ctx = c.getContext('2d'); const d = ctx.getImageData(0,0,c.width,c.height).data; const bands = [[37,99,235],[14,165,233],[16,185,129],[163,230,53],[250,204,21],[251,146,60],[239,68,68]]; const hit = bands.map(() => 0); let opaque = 0; for (let i = 0; i < d.length; i += 16) { const a = d[i+3]; if (a < 60) continue; opaque++; const r = d[i], g = d[i+1], b = d[i+2]; for (let k = 0; k < bands.length; k++) { const dr = r - bands[k][0], dg = g - bands[k][1], db = b - bands[k][2]; if (dr*dr + dg*dg + db*db < 3600) { hit[k]++; break; } } } return JSON.stringify({opaque, hits: hit, colorsFound: hit.filter(h => h > 0).length}); })()"

echo ""
echo "=== [7] Nilai persentase legenda (non-zero, menjumlah ~100) ==="
agent-browser eval "(() => { const rows = Array.from(document.querySelectorAll('[class*=mcColorLegendRow] span:last-child')); const vals = rows.map(s => s.textContent.trim()); const nums = vals.map(v => v === '<1%' ? 0.5 : parseFloat(v)); const sum = nums.reduce((a,v) => a+v, 0); return JSON.stringify({vals, sum: Math.round(sum)}); })()"

echo ""
echo "=== [8] Screenshot bukti ==="
agent-browser screenshot /tmp/mcverify/bukti_mcmap_warna.png && echo "screenshot ok"
agent-browser close 2>/dev/null
PID=$(ss -tlnp 2>/dev/null | grep -oP 'pid=\K[0-9]+' | head -1)
[ -n "$PID" ] && kill "$PID" 2>/dev/null
echo "SELESAI"
