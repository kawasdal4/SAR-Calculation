#!/bin/bash
# Screenshot perbandingan penjabaran pembulatan B.7:
#  - Profil AusSAR worksheet ADW (AeronauticalDriftWorksheet) baris 7
#  - Profil IAMSAR worksheet ADW (panel + template asli) baris B.7
set -u
cd /home/z/my-project
mkdir -p /tmp/shots

AB="agent-browser"

click_js() {
  local ST=$($AB eval "(() => { const b=($1); if(!b) return 'null'; const r=b.getBoundingClientRect(); if(r.width<5||r.height<5) return 'hidden'; b.scrollIntoView({block:'center'}); return 'ok'; })()" 2>/dev/null | tr -d '"' | tail -1)
  if [ "$ST" = "null" ] || [ "$ST" = "hidden" ]; then echo "CLICK MISS: $2"; return 1; fi
  sleep 0.5
  local PAIR=$($AB eval "(() => { const b=($1); const r=b.getBoundingClientRect(); return Math.round(r.x+r.width/2)+','+Math.round(r.y+r.height/2); })()" 2>/dev/null | tr -d '"' | tail -1)
  $AB mouse move "${PAIR%,*}" "${PAIR#*,}" >/dev/null 2>&1
  sleep 0.3
  $AB mouse down left >/dev/null 2>&1
  $AB mouse up left >/dev/null 2>&1
  echo "click ($2) @ $PAIR"
}

set_input() {
  $AB eval "(() => {
    const el = ($1);
    if (!el) return 'INPUT NOT FOUND';
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
    setter.call(el, '$2');
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    return 'set $2';
  })()" 2>/dev/null | tr -d '"' | tail -1
  sleep 0.4
}

$AB set viewport 1700 950
$AB open http://localhost:3000 >/dev/null 2>&1
$AB wait --load networkidle >/dev/null 2>&1 || true
sleep 4

echo "=== login ==="
set_input "document.querySelector('input[placeholder=\"Username / Email / NIP\"]')" "developer"
set_input "document.querySelector('input[placeholder=\"Password\"]')" "dev12345"
click_js "[...document.querySelectorAll('button')].find(x=>x.textContent.includes('Masuk') || x.type==='submit')" "Masuk"
for i in $(seq 1 60); do
  P=$($AB eval "window.location.pathname" 2>/dev/null | tr -d '"' | tail -1)
  [ "$P" = "/" ] && { echo "LOGIN OK"; break; }
  sleep 1
done
sleep 3

echo "=== A. Profil AusSAR (default) — tab 2. Aero Drift (ADW) ==="
click_js "[...document.querySelectorAll('[role=\"tab\"]')].find(x=>x.textContent.includes('Aero Drift (ADW)'))" "tab ADW AusSAR"
sleep 2
# Isi data: Altmax 12000, Altmin 0, gr 10, TASg 150 (angka sesuai kasus uji B.7)
$AB eval "(() => {
  const nums = [...document.querySelectorAll('input[type=number]')];
  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
  const put = (el, v) => { setter.call(el, v); el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); };
  const lab = (el) => { let d = el.closest('label,div'); return d ? d.textContent.slice(0,60).replace(/\s+/g,' ') : ''; };
  return nums.map((n,i)=>i+':'+lab(n)).join(' | ');
})()" 2>/dev/null | tr -d '"' | tail -1
echo "--- (daftar input di atas; isi sesuai urutan) ---"
$AB eval "(() => {
  const nums = [...document.querySelectorAll('input[type=number]')];
  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
  const put = (el, v) => { setter.call(el, v); el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); };
  let done = [];
  nums.forEach((n, i) => {
    const ctx = (n.closest('label,div')||{}).textContent||'';
    if (/bailout.*opening altitude|Altmax/i.test(ctx) && !done.includes('altmax')) { put(n,'12000'); done.push('altmax'); }
    else if (/Terrain or bailout|Altmin/i.test(ctx) && !done.includes('altmin')) { put(n,'0'); done.push('altmin'); }
    else if (/Glide ratio/i.test(ctx) && !done.includes('gr')) { put(n,'10'); done.push('gr'); }
    else if (/Glide true air speed|TASg/i.test(ctx) && !done.includes('tas')) { put(n,'150'); done.push('tas'); }
  });
  return 'filled: ' + done.join(',');
})()" 2>/dev/null | tr -d '"' | tail -1
sleep 2
# Screenshot baris 7 AusSAR
$AB eval "(() => {
  const spans = [...document.querySelectorAll('span')];
  const lab = spans.find(s => s.textContent.trim() === 'Time of descent (td = Alt Loss/rated)');
  if (!lab) return 'LABEL NOT FOUND';
  const row = lab.closest('div.border-b') || lab.closest('div');
  row.scrollIntoView({block:'center'});
  const r = row.getBoundingClientRect();
  return 'ROW @ ' + Math.round(r.x) + ',' + Math.round(r.y) + ' ' + Math.round(r.width) + 'x' + Math.round(r.height);
})()" 2>/dev/null | tr -d '"' | tail -1
sleep 1
$AB screenshot /tmp/shots/aussar_b7_full.png >/dev/null 2>&1
echo "shot1 saved"

echo "=== B. Toggle profil IAMSAR ==="
click_js "[...document.querySelectorAll('button')].find(b => b.textContent.trim().toUpperCase() === 'IAMSAR' || b.textContent.trim().includes('IAMSAR'))" "toggle IAMSAR"
sleep 3
click_js "[...document.querySelectorAll('[role=\"tab\"]')].find(x=>x.textContent.includes('Aero Drift') || x.textContent.includes('ADW'))" "tab ADW IAMSAR"
sleep 3
$AB screenshot /tmp/shots/iamsar_adw_panel.png >/dev/null 2>&1
echo "shot2 saved"
$AB eval "window.location.pathname + ' | tabs=' + document.querySelectorAll('[role=\"tab\"]').length" 2>/dev/null | tr -d '"' | tail -1
