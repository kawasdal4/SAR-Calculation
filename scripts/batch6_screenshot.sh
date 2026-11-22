#!/bin/bash
# E2E BUKTI B6 (v2) — login → profil IAMSAR → tab "13. Peta Awal".
# Perbaikan v1: tunggu redirect login tuntas (pathname '/'), selektor
# IAMSAR mencari span/div juga, verifikasi tab13 aktif sebelum screenshot.
set -u
cd /home/z/my-project/SAR-Calculation

PW=$(cat /tmp/bukti_pw)
OUT=/home/z/my-project/download/bukti-batch6
mkdir -p "$OUT"

READY=0
for i in $(seq 1 60); do
  if curl -s -o /dev/null -m 3 http://localhost:3000/login; then READY=1; echo "SERVER READY (${i}s)"; break; fi
  sleep 1
done
[ "$READY" = "1" ] || { echo "SERVER FAILED"; exit 1; }
sleep 3

AB="agent-browser"
$AB set viewport 1600 900
$AB open http://localhost:3000/login
$AB wait --load networkidle 2>/dev/null || true
sleep 3

$AB eval "(() => { const i=[...document.querySelectorAll('input')]; const id=i.find(x=>x.getAttribute('type')!=='password'); if(!id) return 'no-id'; const s=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set; s.call(id,'bukti-iamsar@local.test'); id.dispatchEvent(new Event('input',{bubbles:true})); return 'id-ok'; })()"
$AB eval "(() => { const i=[...document.querySelectorAll('input')]; const pw=i.find(x=>x.getAttribute('type')==='password'||x.getAttribute('autocomplete')==='current-password'); if(!pw) return 'no-pw'; const s=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set; s.call(pw,'$PW'); pw.dispatchEvent(new Event('input',{bubbles:true})); return 'pw-ok'; })()"
sleep 0.5
$AB eval "(() => { const f=document.querySelector('form'); const b=f?[...f.querySelectorAll('button')].find(x=>x.getAttribute('type')==='submit'):[...document.querySelectorAll('button')].find(x=>x.textContent.toLowerCase().includes('masuk')); if(!b) return 'no-btn'; b.click(); return 'submit-ok'; })()"

# Tunggu redirect ke '/' (maks 20s).
OK=0
for i in $(seq 1 10); do
  sleep 2
  P=$($AB eval "location.pathname" 2>/dev/null | tr -d '"' | tail -1)
  echo "pathname=${P}"
  [ "$P" = "/" ] && { OK=1; break; }
done
[ "$OK" = "1" ] || { echo "LOGIN REDIRECT FAILED"; exit 1; }
sleep 4

# Klik profil IAMSAR (chip di header) — cari elemen dengan teks IAMSAR.
$AB eval "(() => { const el=[...document.querySelectorAll('button,[role=tab],a,div,span')].filter(x=>x.childElementCount===0 && /IAMSAR/i.test(x.textContent||'')).pop()?.closest('button,[role=tab],a') || [...document.querySelectorAll('button')].find(x=>/IAMSAR/i.test(x.textContent||'')); if(!el) return 'no-iamsar'; el.scrollIntoView({block:'center'}); el.click(); return 'iamsar-click'; })()"
sleep 5

# Klik tab 13.
$AB eval "(() => { const t=[...document.querySelectorAll('[role=tab],button,a')].find(x=>(x.textContent||'').includes('13. Peta Awal')); if(!t) return 'no-tab13'; t.scrollIntoView({block:'center'}); t.click(); return 'tab13-click'; })()"
sleep 7
$AB eval "(() => ({ tab: document.querySelector('[role=tab][data-state=active],button[aria-selected=true]')?.textContent?.trim().slice(0,40) || 'unknown', hasPanel: !!document.querySelector('[data-testid=\"iamsar-map-prep-panel\"]') }))()"
$AB screenshot "$OUT/tab13-peta-awal-M1.png" && echo "shot M1 OK"

# Form kedua: M-4 garis (switcher dalam tab).
$AB eval "(() => { const s=[...document.querySelectorAll('button')].find(x=>(x.textContent||'').includes('Peta Awal Garis (M-4)')); if(!s) return 'no-m4'; s.scrollIntoView({block:'center'}); s.click(); return 'm4-click'; })()"
sleep 6
$AB screenshot "$OUT/tab13-peta-awal-M4.png" && echo "shot M4 OK"

# Panel penyiapan peta (scroll ke extraPanel) — isi divisions dulu.
$AB eval "(() => { const inp=[...document.querySelectorAll('input')].find(x=>(x.getAttribute('value')??'')===''); const wrap=[...document.querySelectorAll('[data-testid=\"iamsar-map-prep-panel\"] input')]; const d=wrap[0]; if(!d) return 'no-division-input'; const s=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set; s.call(d,'8'); d.dispatchEvent(new Event('input',{bubbles:true})); return 'div-ok'; })()"
sleep 3
$AB eval "(() => { const p=document.querySelector('[data-testid=\"iamsar-map-prep-panel\"]'); if(!p) return 'no-panel'; p.scrollIntoView({block:'start'}); return 'panel-ok'; })()"
sleep 2
$AB screenshot "$OUT/tab13-panel-peta-awal.png" && echo "shot panel OK"

ls -la "$OUT"/tab13-*.png
