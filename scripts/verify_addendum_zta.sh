#!/bin/bash
# Verifikasi end-to-end ADDENDUM ZTA (IAMSAR L-1) — SATU sesi shell.
#  - Continuation sheet otomatis (6 fasilitas → switcher lembar 2 + marker Page)
#  - Zta GLOBAL semua lembar
#  - Keputusan Night Search muncul saat ETA ≥ sunset
#  - Panel per-lembar (subtotal informatif) + Asset ID + Datum Time
set +e
cd /home/z/my-project

echo "=== [1] agent-browser tersedia ==="
command -v agent-browser >/dev/null 2>&1 || { npm install -g agent-browser >/tmp/ab-install.log 2>&1; echo "install exit: $?"; }
[ -z "$(ls ~/.cache/ms-playwright 2>/dev/null)" ] && agent-browser install >/tmp/ab-browser.log 2>&1
agent-browser --version 2>/dev/null

echo ""
echo "=== [2] Start dev server ==="
setsid nohup bun run dev > dev.log 2>&1 < /dev/null &
UP=0
for i in $(seq 1 60); do
  if curl -s --max-time 2 -o /dev/null http://localhost:3000/; then UP=1; echo "server UP (ke-$i)"; break; fi
  sleep 1
done
[ "$UP" != "1" ] && { echo "SERVER GAGAL:"; tail -25 dev.log; exit 1; }

echo ""
echo "=== [3] Browser + login ==="
agent-browser set viewport 1440 900
agent-browser open http://localhost:3000/ --timeout 90000
agent-browser wait --load networkidle --timeout 60000
agent-browser find nth 0 "input" fill "developer"
NF=$(agent-browser eval "document.querySelectorAll('input').length")
echo "inputs: $NF"
if [ "$NF" -ge 3 ] 2>/dev/null; then
  agent-browser find nth 1 "input" fill "developer@sar.local"
  agent-browser find nth 2 "input" fill "SAR115"
else
  agent-browser find nth 1 "input" fill "SAR115"
fi
agent-browser find first "button[type=submit]" click
for i in $(seq 1 60); do
  U=$(agent-browser get url)
  case "$U" in *"/login"*) sleep 2 ;; *) echo "login OK → $U"; break ;; esac
done
agent-browser wait --load networkidle --timeout 45000

echo ""
echo "=== [4] Buka profil IAMSAR ==="
agent-browser eval "document.querySelectorAll('button,[role=tab],a').length"
agent-browser eval "(function(){var els=Array.from(document.querySelectorAll('button,[role=tab],a'));var b=els.find(function(e){return /IAMSAR/i.test(e.textContent||'');});if(b){b.click();return 'clicked: '+b.textContent.trim().slice(0,40);}return 'NOT FOUND';})()"
sleep 4
agent-browser wait --load networkidle --timeout 45000
agent-browser eval "(function(){var els=Array.from(document.querySelectorAll('button,[role=tab],a'));return els.filter(function(e){return /IAMSAR|AusSAR|Monte/i.test(e.textContent||'');}).map(function(e){return e.textContent.trim().slice(0,30);}).slice(0,12).join(' | ');})()"

echo ""
echo "=== [5] Tab Zta (data-tab-value) ==="
agent-browser eval "(function(){var b=document.querySelector('[data-tab-value=\"zta\"]');if(!b)return 'MISSING';['pointerdown','mousedown','pointerup','mouseup'].forEach(function(t){b.dispatchEvent(new MouseEvent(t,{bubbles:true,cancelable:true,button:0}));});b.click();return 'clicked zta';})()"
for i in $(seq 1 10); do
  ST=$(agent-browser eval "(function(){var b=document.querySelector('[data-tab-value=\"zta\"]');return b?(b.getAttribute('data-state')||'?'):'missing';})()")
  if [ "$ST" = "active" ]; then echo "tab zta ACTIVE (ke-$i)"; break; fi
  agent-browser eval "(function(){var b=document.querySelector('[data-tab-value=\"zta\"]');if(!b)return 'MISSING';['pointerdown','mousedown','pointerup','mouseup'].forEach(function(t){b.dispatchEvent(new MouseEvent(t,{bubbles:true,cancelable:true,button:0}));});b.click();return 'ok';})()" >/dev/null
  sleep 2
done
echo "tab state: $ST"
sleep 3
agent-browser wait --load networkidle --timeout 45000
agent-browser screenshot /tmp/shot-zta-before.png
agent-browser eval "(function(){var t=document.body.innerText;return {chainSwitcher:(t.match(/Zta \(L-1\) · lbr \d/g)||[]).length,hasApplicability:/total available search effort/i.test(t),hasStatusBar:/terisi|Sahkan snapshot/.test(t)};})()"

echo ""
echo "=== [6] Seed 6 fasilitas + kasus via localStorage lalu reload ==="
agent-browser eval "(function(){var KEY='sar.iamsar.forms.v2';var s={};try{s=JSON.parse(localStorage.getItem(KEY)||'{}');}catch(e){}s.values=Object.assign({},s.values,{'id.caseTitle':'ADDENDUM ZTA TEST','id.dateTime':'1126.0900 Z','zta.opDate':'2026-11-26','zta.sunsetLat':'-6.2','zta.sunsetLng':'106.8167','zta.tzOffset':'7'});for(var c=1;c<=6;c++){s.values['zta.c'+c+'.r1']='SA-'+c;s.values['zta.c'+c+'.r2']='Fasilitas '+c;s.values['zta.c'+c+'.r3']=String(100+c*10);s.values['zta.c'+c+'.r4']='4';s.values['zta.c'+c+'.r8']='5';s.values['zta.c'+c+'.r9']='0.9';s.values['zta.c'+c+'.r11']='1';s.values['zta.c'+c+'.dep']='10:0'+c;s.values['zta.c'+c+'.transitGo']='1.5';}localStorage.setItem(KEY,JSON.stringify(s));return 'seeded 6 fasilitas';})()"
agent-browser open http://localhost:3000/ --timeout 60000
agent-browser wait --load networkidle --timeout 60000
sleep 2
agent-browser eval "(function(){var els=Array.from(document.querySelectorAll('button,[role=tab],a'));var b=els.find(function(e){return /IAMSAR/i.test(e.textContent||'')&&!/Manual/.test(e.textContent||'');});if(b){b.click();return 'profile';}return 'NO PROFILE';})()"
sleep 3
for i in $(seq 1 10); do
  agent-browser eval "(function(){var b=document.querySelector('[data-tab-value=\"zta\"]');if(!b)return 'MISSING';['pointerdown','mousedown','pointerup','mouseup'].forEach(function(t){b.dispatchEvent(new MouseEvent(t,{bubbles:true,cancelable:true,button:0}));});b.click();return 'ok';})()" >/dev/null
  sleep 2
  ST=$(agent-browser eval "(function(){var b=document.querySelector('[data-tab-value=\"zta\"]');return b?(b.getAttribute('data-state')||'?'):'missing';})()")
  if [ "$ST" = "active" ]; then echo "tab zta ACTIVE (ke-$i)"; break; fi
done
echo "tab state: $ST"
sleep 3
agent-browser wait --load networkidle --timeout 45000

echo ""
echo "=== [7] Verifikasi switcher lembar + marker + Zta global ==="
agent-browser eval "(function(){var t=document.body.innerText;var sw=(t.match(/Zta \(L-1\)[^\n]*/g)||[]);return {switchers:sw.slice(0,4),hasPage2:/Page 2 of 2|Lembar 2/.test(t),hasZtaGlobal:/Zta GLOBAL/.test(t),hasSubtotal:/Subtotal lembar/.test(t),hasAssetId:/Asset ID/.test(t)};})()"
agent-browser screenshot /tmp/shot-zta-2sheets.png

echo ""
echo "=== [8] Buka lembar 2 (switcher) — marker Page 2 of 2 tergambar ==="
agent-browser eval "(function(){var els=Array.from(document.querySelectorAll('button'));var b=els.find(function(e){return /lbr 2/.test(e.textContent||'');});if(b){b.click();return 'clicked lbr2';}return 'NO LBR2 BUTTON';})()"
sleep 4
agent-browser wait --load networkidle --timeout 45000
agent-browser screenshot /tmp/shot-zta-sheet2.png
agent-browser eval "(function(){var t=document.body.innerText;return {hasLbr2:/lbr 2/.test(t)};})()"

echo ""
echo "=== [9] Night search: fasilitas 1 ETA setelah sunset ==="
agent-browser eval "(function(){var els=Array.from(document.querySelectorAll('button'));var b=els.find(function(e){return /Zta \(L-1\)/.test(e.textContent||'')&&!/lbr/.test(e.textContent||'');});if(b){b.click();return 'back to sheet1';}return 'NO';})()"
sleep 3
agent-browser eval "(function(){var KEY='sar.iamsar.forms.v2';var s=JSON.parse(localStorage.getItem(KEY)||'{}');s.values=Object.assign({},s.values,{'zta.c1.dep':'17:30','zta.c1.transitGo':'1.5'});localStorage.setItem(KEY,JSON.stringify(s));return 'eta 19:00 > sunset set';})()"
agent-browser open http://localhost:3000/ --timeout 60000
agent-browser wait --load networkidle --timeout 60000
sleep 2
agent-browser eval "(function(){var els=Array.from(document.querySelectorAll('button,[role=tab],a'));var b=els.find(function(e){return /IAMSAR/i.test(e.textContent||'')&&!/Manual/.test(e.textContent||'');});b&&b.click();return 'p';})()"
sleep 3
for i in $(seq 1 10); do
  agent-browser eval "(function(){var b=document.querySelector('[data-tab-value=\"zta\"]');if(!b)return 'MISSING';['pointerdown','mousedown','pointerup','mouseup'].forEach(function(t){b.dispatchEvent(new MouseEvent(t,{bubbles:true,cancelable:true,button:0}));});b.click();return 'ok';})()" >/dev/null
  sleep 2
  ST=$(agent-browser eval "(function(){var b=document.querySelector('[data-tab-value=\"zta\"]');return b?(b.getAttribute('data-state')||'?'):'missing';})()")
  if [ "$ST" = "active" ]; then echo "tab zta ACTIVE (ke-$i)"; break; fi
done
sleep 3
agent-browser wait --load networkidle --timeout 45000
agent-browser eval "(function(){var t=document.body.innerText;return {hasNightPrompt:/keputusan planner|Night Search/i.test(t),hasAfterSunsetWarning:/sama dengan atau lebih lambat dari sunset|Daylight hours remaining = 0/.test(t),nightSelectCount:(t.match(/Keputusan Night Search/g)||[]).length};})()"
agent-browser screenshot /tmp/shot-zta-night.png

echo ""
echo "=== [10] Console errors ==="
agent-browser errors | head -8

echo ""
echo "=== [11] dev.log tail ==="
tail -8 dev.log
agent-browser close 2>/dev/null
PID3000=$(ss -tlnp 2>/dev/null | grep -oP 'pid=\K[0-9]+' | head -1)
[ -n "$PID3000" ] && kill "$PID3000" 2>/dev/null && echo "dev server dimatikan (pid $PID3000)"
echo "SELESAI"
