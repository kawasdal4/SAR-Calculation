#!/bin/bash
# E2E v4 — server PRODUKSI (next start, stabil) + verifikasi lengkap S otomatis
# di Alokasi Aset → L-7 baris 10 → L-18 baris 24. Semua dalam satu proses.
set -u
cd /home/z/my-project
S=iamsar
mkdir -p /tmp/render

pkill -f "next start" 2>/dev/null; sleep 1
echo "== start server produksi =="
(setsid nohup bunx next start -p 3000 > /tmp/e2e-next.log 2>&1 < /dev/null &)
for i in $(seq 1 30); do
  code=$(curl -s -o /dev/null -w "%{http_code}" http://localhost:3000/login 2>/dev/null)
  if [ "$code" = "200" ]; then echo "prod up after ~$((i*2))s"; break; fi
  sleep 2
done
code=$(curl -s -o /dev/null -w "%{http_code}" http://localhost:3000/login 2>/dev/null)
if [ "$code" != "200" ]; then echo "SERVER GAGAL"; tail -10 /tmp/e2e-next.log; exit 1; fi

echo "== buka app =="
agent-browser open http://localhost:3000/ --session $S 2>&1 | tail -1
sleep 5
agent-browser snapshot --session $S > /tmp/e2e-home.txt 2>&1 || true
if rg -q "Username / Email" /tmp/e2e-home.txt; then
  USER_REF=$(rg -o 'textbox "Username[^"]*" \[required, ref=([a-z0-9]+)\]' -r '$1' /tmp/e2e-home.txt | head -1)
  PASS_REF=$(rg -o 'textbox "Password" \[required, ref=([a-z0-9]+)\]' -r '$1' /tmp/e2e-home.txt | head -1)
  BTN_REF=$(rg -o 'button "Masuk" \[ref=([a-z0-9]+)\]' -r '$1' /tmp/e2e-home.txt | head -1)
  echo "-- login (refs: $USER_REF/$PASS_REF/$BTN_REF) --"
  agent-browser fill "$USER_REF" developer --session $S 2>&1 | tail -1
  agent-browser fill "$PASS_REF" sar-dev-123 --session $S 2>&1 | tail -1
  agent-browser click "$BTN_REF" --session $S 2>&1 | tail -1
  sleep 5
fi

echo "== seed localStorage =="
ALLOC_B64=$(base64 -w0 /tmp/e2e-alloc.json)
STORE_B64=$(base64 -w0 /tmp/e2e-store.json)
agent-browser eval "localStorage.setItem('sar.activeProfile','iamsar'); localStorage.setItem('sar.iamsar.assetAlloc.laut', decodeURIComponent(escape(atob('$ALLOC_B64')))); localStorage.setItem('sar.iamsar.forms.v2', decodeURIComponent(escape(atob('$STORE_B64')))); 'seeded'" --session $S 2>&1 | tail -1

echo "== reload + tab Alokasi Aset laut =="
agent-browser open http://localhost:3000/ --session $S 2>&1 | tail -1
sleep 6
agent-browser click '[data-tab-value="asset-allocation-laut"]' --session $S 2>&1 | tail -1
sleep 4
echo "-- nilai input S di DOM --"
agent-browser eval "(() => { const lab = Array.from(document.querySelectorAll('label')).find(l => l.textContent.includes('Track Spacing S')); if (!lab) return 'label tidak ada'; const inp = lab.parentElement.querySelector('input') || lab.querySelector('input'); return inp ? ('S input = ' + (inp.value || '(kosong)')) : 'input tidak ada'; })()" --session $S 2>&1 | tail -2
echo "-- S aset di localStorage (persist auto-adopt) --"
agent-browser eval "JSON.parse(localStorage.getItem('sar.iamsar.assetAlloc.laut')).assets.map(a => a.name + ': S=' + a.sweepWidthNm).join('; ')" --session $S 2>&1 | tail -2
agent-browser eval "(() => { const el = Array.from(document.querySelectorAll('label')).find(l => l.textContent.includes('Track Spacing S')); if (el) { el.scrollIntoView({block:'center'}); } return 'scrolled'; })()" --session $S 2>&1 | tail -1
sleep 2
agent-browser screenshot /tmp/render/e2e-1-allocasi-aset.png --session $S 2>&1 | tail -1

echo "== tab EA (L-7) baris 10 =="
agent-browser click '[data-tab-value="ea"]' --session $S 2>&1 | tail -1
sleep 5
agent-browser screenshot /tmp/render/e2e-2-ea-l7.png --session $S 2>&1 | tail -1

echo "== tab EA Gen (L-18) baris 24 =="
agent-browser click '[data-tab-value="ea-gen"]' --session $S 2>&1 | tail -1
sleep 5
agent-browser screenshot /tmp/render/e2e-3-eg-l18.png --session $S 2>&1 | tail -1

echo "== E2E selesai =="
