#!/bin/bash
# Uji langsung PRODUKSI https://sarcalculation.vercel.app — apakah deploy
# terbaru hidup dan partikel tampil di sana (login → MC → simulasi manual).
set +e
cd /home/z/my-project
command -v agent-browser >/dev/null 2>&1 || npm install -g agent-browser >/tmp/ab-install.log 2>&1

echo "=== [1] Buka produksi ==="
agent-browser set viewport 1380 900
agent-browser open https://sarcalculation.vercel.app/ --timeout 90000
agent-browser wait --load networkidle --timeout 60000
echo "URL: $(agent-browser get url)"

echo "=== [2] Login developer/SAR115 ==="
NF=$(agent-browser eval "document.querySelectorAll('input').length")
echo "input: $NF"
if [ "${NF:-0}" -ge 2 ]; then
  agent-browser find nth 0 "input" fill "developer"
  if [ "$NF" -ge 3 ] 2>/dev/null; then
    agent-browser find nth 1 "input" fill "developer@sar.local"
    agent-browser find nth 2 "input" fill "SAR115"
  else
    agent-browser find nth 1 "input" fill "SAR115"
  fi
  agent-browser find first "button[type=submit]" click
  sleep 5
  agent-browser wait --load networkidle --timeout 30000
  echo "URL setelah login: $(agent-browser get url)"
else
  echo "Form login tidak ditemukan"
fi

echo "=== [3] Buka Monte Carlo + manual + jalankan ==="
agent-browser find text "Monte Carlo" click >/dev/null 2>&1
sleep 2
agent-browser eval "(() => { const sel = Array.from(document.querySelectorAll('select')).find(s => Array.from(s.options).some(o => o.value === 'manual')); if (!sel) return 'NO SELECT'; const set = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value').set; set.call(sel, 'manual'); sel.dispatchEvent(new Event('change', { bubbles: true })); return 'OK'; })()"
sleep 1
agent-browser eval "(() => { const b = Array.from(document.querySelectorAll('button')).find(b => /Hitung & gambar di peta/i.test(b.textContent || '')); if (!b) return 'NO BUTTON'; b.click(); return 'CLICKED'; })()"

echo "=== [4] Tunggu hasil + diagnosa ==="
GOT=0
for i in $(seq 1 50); do
  R=$(agent-browser eval "document.querySelectorAll('[class*=mcColorLegendRow]').length")
  if [ "${R:-0}" -ge 7 ] 2>/dev/null; then echo "hasil siap t+$((i*3))s rows=$R"; GOT=1; break; fi
  sleep 3
done
[ "$GOT" != "1" ] && { echo "HASIL TIDAK MUNCUL"; agent-browser errors 2>/dev/null | head -10; }
agent-browser eval "(() => { const c = document.querySelector('[class*=mcParticles-pane] canvas'); if (!c) return 'NO CANVAS'; const d = c.getContext('2d').getImageData(0,0,c.width,c.height).data; const bands = [[37,99,235],[14,165,233],[16,185,129],[163,230,53],[250,204,21],[251,146,60],[239,68,68]]; const hit = bands.map(() => 0); let opaque = 0; for (let i = 0; i < d.length; i += 16) { if (d[i+3] < 60) continue; opaque++; const r = d[i], g = d[i+1], b = d[i+2]; for (let k = 0; k < 7; k++) { const dr = r-bands[k][0], dg = g-bands[k][1], db = b-bands[k][2]; if (dr*dr+dg*dg+db*db < 3600) { hit[k]++; break; } } } return JSON.stringify({opaque, hit, colorsFound: hit.filter(h => h>0).length}); })()"
agent-browser eval "(() => { const c = document.querySelector('[class*=mcParticles-pane] canvas'); window.__p1 = c ? c.toDataURL() : ''; return window.__p1.length; })()"
sleep 3
agent-browser eval "(() => { const c = document.querySelector('[class*=mcParticles-pane] canvas'); const n = c ? c.toDataURL() : ''; return JSON.stringify({changed: n !== window.__p1}); })()"
agent-browser screenshot /tmp/prod-bukti.png && echo shot-ok
agent-browser errors 2>/dev/null | head -8
agent-browser close >/dev/null 2>&1
echo "SELESAI"
