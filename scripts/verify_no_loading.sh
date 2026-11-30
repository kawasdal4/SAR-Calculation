#!/bin/bash
# Verifikasi: template worksheet asli muncul TANPA loading di semua tab IAMSAR.
# Ukur waktu klik-tab → canvas tergambar (bitmap cache = seketika).
set +e
cd /home/z/my-project

echo "=== [1] dev server ==="
setsid nohup bun run dev > dev.log 2>&1 < /dev/null &
UP=0
for i in $(seq 1 60); do
  if curl -s --max-time 2 -o /dev/null http://localhost:3000/; then UP=1; echo "server UP (ke-$i)"; break; fi
  sleep 1
done
[ "$UP" != "1" ] && { tail -20 dev.log; exit 1; }

agent-browser set viewport 1440 900
agent-browser open http://localhost:3000/ --timeout 90000
agent-browser wait --load networkidle --timeout 60000
agent-browser find nth 0 "input" fill "developer"
agent-browser find nth 1 "input" fill "SAR115"
agent-browser find first "button[type=submit]" click
for i in $(seq 1 60); do
  U=$(agent-browser get url)
  case "$U" in *"/login"*) sleep 2 ;; *) echo "login OK"; break ;; esac
done
agent-browser wait --load networkidle --timeout 45000

echo "=== [2] profil IAMSAR (prefetch mulai di sini) ==="
agent-browser eval "(function(){var els=Array.from(document.querySelectorAll('button,[role=tab],a'));var b=els.find(function(e){return /IAMSAR/i.test(e.textContent||'')&&!/Manual/.test(e.textContent||'');});b&&b.click();return 'profile iamsar';})()"
sleep 5

echo "=== [3] definisikan alat ukur ==="
agent-browser eval "window.__measure=function(tv){return new Promise(function(res){var t0=performance.now();var b=document.querySelector('[data-tab-value='+tv+']');if(!b){res({ms:-1,painted:false,note:'missing'});return;}['pointerdown','mousedown','pointerup','mouseup'].forEach(function(t){b.dispatchEvent(new MouseEvent(t,{bubbles:true,cancelable:true,button:0}));});b.click();var all=document.querySelectorAll('canvas');for(var k=0;k<all.length;k++){var c0=all[k];if(c0.width>0&&window.__painted(c0)){c0.dataset.oldPaint='1';}}var tries=0;(function poll(){tries++;var panel=document.querySelector('[data-slot=tabs-content][data-state=active]')||document.querySelector('[role=tabpanel][data-state=active]');var cv=panel?panel.querySelector('canvas'):null;if(cv&&cv.width>0&&!cv.dataset.oldPaint&&window.__painted(cv)){res({ms:Math.round(performance.now()-t0),painted:true,tries:tries});return;}if(tries>250){res({ms:Math.round(performance.now()-t0),painted:false,note:'timeout 5s',panelFound:!!panel,cvFound:!!cv});return;}setTimeout(poll,20);})();});};'ok'"
agent-browser eval "window.__painted=function(cv){try{var ctx=cv.getContext('2d');var w=cv.width,h=cv.height;if(!w||!h)return false;var d=ctx.getImageData(Math.max(0,Math.floor(w/2)-60),Math.max(0,Math.floor(h/2)-60),120,120).data;var n=0;for(var i=0;i<d.length;i+=4){if(d[i]<235||d[i+1]<235||d[i+2]<235)n++;}return n>10;}catch(e){return false;}};'ok'"

echo "=== [4] buka tab Zta PERTAMA (dokumen sudah di-prefetch) ==="
agent-browser eval "window.__measure('zta').then(function(r){window.__r1=r;});'measuring'"
sleep 8
agent-browser eval "JSON.stringify(window.__r1)"
agent-browser screenshot /tmp/shot-1-zta-first.png

echo "=== [5] pindah ke Datum K-13 → langsung ukur (pindah tab 1) ==="
agent-browser eval "window.__measure('ws1').then(function(r){window.__r2=r;});'measuring'"
sleep 5
agent-browser eval "JSON.stringify(window.__r2)"
agent-browser screenshot /tmp/shot-2-ws1.png

echo "=== [6] kembali ke Zta → langsung ukur (bitmap cache hit) ==="
agent-browser eval "window.__measure('zta').then(function(r){window.__r3=r;});'measuring'"
sleep 4
agent-browser eval "JSON.stringify(window.__r3)"
agent-browser screenshot /tmp/shot-3-zta-again.png

echo "=== [7] pindah ke AWA → langsung ukur (pindah tab 2) ==="
agent-browser eval "window.__measure('awa').then(function(r){window.__r4=r;});'measuring'"
sleep 5
agent-browser eval "JSON.stringify(window.__r4)"
agent-browser screenshot /tmp/shot-4-awa.png

echo "=== [8] console errors ==="
agent-browser errors | head -8

echo "=== [9] dev.log (Range 206 = load sekali; tidak boleh bertubi-tubi per tab) ==="
rg -c "iamsar-doc" dev.log 2>/dev/null || true
agent-browser close 2>/dev/null
PID=$(ss -tlnp 2>/dev/null | grep -oP 'pid=\K[0-9]+' | head -1); [ -n "$PID" ] && kill "$PID" 2>/dev/null && echo "dev server dimatikan"
echo SELESAI
