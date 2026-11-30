#!/bin/bash
# REPRO penuh "partikel hilang" pada build PRODUKSI (standalone) — satu sesi:
# server → login → panel Monte Carlo → simulasi manual → diagnosa canvas peta.
set +e
cd /home/z/my-project

echo "=== [1] agent-browser ==="
command -v agent-browser >/dev/null 2>&1 || npm install -g agent-browser >/tmp/ab-install.log 2>&1
[ -z "$(ls ~/.cache/ms-playwright 2>/dev/null)" ] && agent-browser install >/tmp/ab-browser.log 2>&1

echo "=== [2] Server produksi ==="
setsid nohup bun run start > /tmp/mcprod-server.log 2>&1 < /dev/null &
UP=0
for i in $(seq 1 60); do
  curl -s --max-time 2 -o /dev/null http://localhost:3000/ && { UP=1; echo "UP t+$i s"; break; }
  sleep 1
done
[ "$UP" != "1" ] && { echo "SERVER GAGAL:"; tail -15 /tmp/mcprod-server.log; exit 1; }

echo "=== [3] Login ==="
agent-browser set viewport 1380 900
agent-browser open http://localhost:3000/login --timeout 60000 >/dev/null
agent-browser wait --load networkidle --timeout 45000 >/dev/null
agent-browser find nth 0 "input" fill "developer"
NF=$(agent-browser eval "document.querySelectorAll('input').length")
if [ "${NF:-0}" -ge 3 ] 2>/dev/null; then
  agent-browser find nth 1 "input" fill "developer@sar.local"
  agent-browser find nth 2 "input" fill "SAR115"
else
  agent-browser find nth 1 "input" fill "SAR115"
fi
agent-browser find first "button[type=submit]" click >/dev/null
sleep 4

echo "=== [4] Buka Monte Carlo + sumber MANUAL ==="
agent-browser find text "Monte Carlo" click >/dev/null 2>&1
sleep 2
agent-browser eval "(() => { const sel = Array.from(document.querySelectorAll('select')).find(s => Array.from(s.options).some(o => o.value === 'manual')); if (!sel) return 'NO SELECT'; const set = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value').set; set.call(sel, 'manual'); sel.dispatchEvent(new Event('change', { bubbles: true })); return 'OK manual'; })()"
sleep 1

echo "=== [5] Jalankan simulasi (Hitung & gambar di peta) ==="
agent-browser eval "(() => { const b = Array.from(document.querySelectorAll('button')).find(b => /Hitung & gambar di peta/i.test(b.textContent || '')); if (!b) return 'NO BUTTON'; b.click(); return 'CLICKED'; })()"
sleep 3

echo "=== [6] Tunggu hasil (legenda muncul = result ada) ==="
GOT=0
for i in $(seq 1 45); do
  R=$(agent-browser eval "document.querySelectorAll('[class*=mcColorLegendRow]').length")
  if [ "${R:-0}" -ge 7 ] 2>/dev/null; then echo "hasil siap (t+$((i*3)) s, baris legenda=$R)"; GOT=1; break; fi
  sleep 3
done
[ "$GOT" != "1" ] && { echo "HASIL TIDAK MUNCUL — error console:"; agent-browser errors 2>/dev/null | head -12; agent-browser screenshot /tmp/mcprod-nostate.png; }

echo "=== [7] Diagnosa canvas + error JS ==="
agent-browser eval "(() => { const pane = document.querySelector('[class*=mcParticles-pane]'); const c = pane ? pane.querySelector('canvas') : null; return JSON.stringify({pane: !!pane, canvas: !!c, w: c ? c.width : 0, h: c ? c.height : 0}); })()"
agent-browser eval "(() => { const c = document.querySelector('[class*=mcParticles-pane] canvas'); window.__s1 = c ? c.toDataURL() : ''; return window.__s1.length; })()"
sleep 3
agent-browser eval "(() => { const c = document.querySelector('[class*=mcParticles-pane] canvas'); const n = c ? c.toDataURL() : ''; return JSON.stringify({changed: n !== window.__s1, len: n.length}); })()"
agent-browser eval "(() => { const c = document.querySelector('[class*=mcParticles-pane] canvas'); if (!c) return 'NO CANVAS'; const d = c.getContext('2d').getImageData(0,0,c.width,c.height).data; const bands = [[37,99,235],[14,165,233],[16,185,129],[163,230,53],[250,204,21],[251,146,60],[239,68,68]]; const hit = bands.map(() => 0); let opaque = 0; for (let i = 0; i < d.length; i += 16) { if (d[i+3] < 60) continue; opaque++; const r = d[i], g = d[i+1], b = d[i+2]; for (let k = 0; k < 7; k++) { const dr = r-bands[k][0], dg = g-bands[k][1], db = b-bands[k][2]; if (dr*dr+dg*dg+db*db < 3600) { hit[k]++; break; } } } return JSON.stringify({opaque, hit, colorsFound: hit.filter(h => h>0).length}); })()"
agent-browser eval "(() => { const rows = Array.from(document.querySelectorAll('[class*=mcColorLegendRow] > span:last-child')); return JSON.stringify(rows.map(s => s.textContent.trim())); })()"
echo "--- error JS konsol:"
agent-browser errors 2>/dev/null | head -15

echo "=== [8] Screenshot bukti ==="
agent-browser screenshot /tmp/mcprod-bukti.png && echo screenshot-ok
agent-browser close >/dev/null 2>&1
PID=$(ss -tlnp 2>/dev/null | grep -oP 'pid=\K[0-9]+' | head -1)
[ -n "$PID" ] && kill "$PID" 2>/dev/null
tail -5 /tmp/mcprod-server.log
echo "SELESAI"
