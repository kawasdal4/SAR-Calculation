#!/bin/bash
# SESSI SCREENSHOT v2 — dengan autentikasi (kredensial developer dari .env,
# tidak pernah dicetak). Aplikasi berjalan aktual di localhost:3100.
set -e
OUT=/home/z/my-project/download/screenshots
mkdir -p "$OUT"
AB="agent-browser"

echo "== login via API (kredensial .env, tidak dicetak) =="
set -a; source /home/z/my-project/SAR-Calculation/.env; set +a
LOGIN_JSON=$(curl -s -c /tmp/sar-cookie.txt -X POST http://localhost:3100/api/auth/login \
  -H 'Content-Type: application/json' \
  -d "{\"identifier\":\"${SAR_AUTH_EMAIL:-$SAR_AUTH_USER}\",\"password\":\"$SAR_AUTH_PASSWORD\",\"ttlHours\":8}")
rm -f /tmp/seed-cred
echo "$LOGIN_JSON" | grep -o '"ok":[a-z]*' | head -1
SESSION=$(grep sar_session /tmp/sar-cookie.txt | awk '{print $7}')
test -n "$SESSION" && echo "cookie ok (len ${#SESSION})"

echo "== buka halaman + set cookie =="
$AB set viewport 1440 1000
$AB open http://localhost:3100/ >/dev/null
$AB cookies set sar_session "$SESSION" >/dev/null
$AB open http://localhost:3100/ >/dev/null
sleep 3
$AB wait --load networkidle >/dev/null 2>&1 || true

SEED=$(cat /tmp/seed.json)
echo "== seed localStorage =="
$AB eval "
(() => {
  const seed = $SEED;
  localStorage.setItem(seed.keys.udara, JSON.stringify(seed.udara));
  localStorage.setItem(seed.keys.laut, JSON.stringify(seed.laut));
  localStorage.setItem(seed.keys.group, JSON.stringify(seed.operationGroup));
  localStorage.setItem(seed.keys.forms, JSON.stringify(seed.formsStore));
  return 'seeded';
})()
"
$AB reload >/dev/null
sleep 3

echo "== buka planner (aktifkan profil IAMSAR dulu) =="
$AB eval "
(() => {
  const btn = [...document.querySelectorAll('button')].find(b => b.textContent.trim() === 'IAMSAR');
  btn?.click();
  return 'profile: ' + (btn ? 'clicked' : 'not-found');
})()
"
sleep 2
$AB eval "window.dispatchEvent(new Event('sar:iamsar-open-multi-unit-planner')); 'opened'"
sleep 2
$AB eval "document.querySelectorAll('[role=\"dialog\"]').length + ' dialog(s)'"

echo "== shot 1: tampilan utama =="
$AB screenshot "$OUT/01-tampilan-utama-planner.png"

echo "== shot 2: dua aircraft + satu vessel (Bagian B) =="
$AB eval "document.getElementById('bagian-b')?.scrollIntoView({block:'start'}); 'ok'"
sleep 1
$AB screenshot "$OUT/02-dua-aircraft-satu-vessel.png"

echo "== shot 3: empat kartu deconfliction (Bagian D) =="
$AB eval "document.getElementById('bagian-d')?.scrollIntoView({block:'start'}); 'ok'"
sleep 1
$AB screenshot "$OUT/03-empat-kartu-deconfliction.png"

echo "== shot 4: Visual Methods preview =="
$AB eval "
(() => {
  const buttons = [...document.querySelectorAll('button')];
  buttons.filter(b => b.textContent.includes('Preview di peta'))[0]?.click();
  return 'ok';
})()
"
sleep 1
$AB eval "document.getElementById('bagian-e')?.scrollIntoView({block:'start'}); 'ok'"
sleep 1.5
$AB screenshot "$OUT/04-visual-methods-preview.png"

echo "== shot 5: Flow Methods preview =="
$AB eval "
(() => {
  const buttons = [...document.querySelectorAll('button')];
  buttons.filter(b => b.textContent.includes('Preview di peta'))[1]?.click();
  return 'ok';
})()
"
sleep 1.5
$AB screenshot "$OUT/05-flow-methods-preview.png"

echo "== shot 6: Coordination Zones polygon =="
$AB eval "
(() => {
  const buttons = [...document.querySelectorAll('button')];
  buttons.filter(b => b.textContent.includes('Preview di peta'))[2]?.click();
  return 'ok';
})()
"
sleep 1.5
$AB screenshot "$OUT/06-coordination-zones-polygon.png"

echo "== shot 7: No Fly Zones polygon + status penanganan =="
$AB eval "
(() => {
  const buttons = [...document.querySelectorAll('button')];
  buttons.filter(b => b.textContent.includes('Preview di peta'))[3]?.click();
  return 'ok';
})()
"
sleep 1.5
$AB eval "
(() => {
  const el = [...document.querySelectorAll('div')].find(d => d.textContent.includes('VALIDASI RUTE'));
  return el ? 'route-panel-found' : 'route-panel-not-found';
})()
"
$AB screenshot "$OUT/07-no-fly-zones-polygon.png"

echo "== shot 9a: ACO Required =="
$AB eval "document.getElementById('bagian-a')?.scrollIntoView({block:'start'}); 'ok'"
sleep 1
$AB eval "
(() => {
  const btn = [...document.querySelectorAll('button')].find(b => b.textContent.includes('Nilai kebutuhan ACO'));
  btn?.click();
  return btn ? 'assessed' : 'not-found';
})()
"
sleep 1
$AB screenshot "$OUT/09a-aco-required.png"

echo "== shot 9b: ACO Not Appointed + alasan + Needs SMC Review =="
$AB eval "
(() => {
  const btn = [...document.querySelectorAll('button')].find(b => b.textContent.includes('Tidak menunjuk ACO'));
  btn?.click();
  return 'ok';
})()
"
sleep 1
$AB eval "
(() => {
  const setVal = (el, value) => { const s = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set; s.call(el, value); el.dispatchEvent(new Event('input', { bubbles: true })); };
  const inp = (text) => [...document.querySelectorAll('label')].find(l => l.textContent.includes(text))?.querySelector('input');
  const a = inp('Alasan tidak menunjuk ACO'); if (a) setVal(a, 'OSC kapal di lokasi mengambil alih koordinasi on-scene');
  const b = inp('Dasar pertimbangan'); if (b) setVal(b, 'Dua aircraft dengan komunikasi radio stabil dan pemisahan area eksplisit');
  const c = inp('Pihak pengambil keputusan'); if (c) setVal(c, 'SMC Andi Pratama');
  return 'filled';
})()
"
sleep 1
$AB screenshot "$OUT/09b-aco-not-appointed.png"

echo "== shot 10: rute dengan segmen keluar (Bagian B) =="
$AB eval "document.getElementById('bagian-b')?.scrollIntoView({block:'start'}); 'ok'"
sleep 1
$AB eval "
(() => {
  const el = [...document.querySelectorAll('p')].find(p => p.textContent.trim().startsWith('VALIDASI RUTE'));
  el?.scrollIntoView({block:'center'});
  return el ? 'found: ' + el.textContent.slice(0, 60) : 'not-found';
})()
"
sleep 1
$AB screenshot "$OUT/10-rute-validasi-segmen-keluar.png"

echo "== shot 11: panel validasi akhir (readiness) =="
$AB eval "
(() => {
  const el = [...document.querySelectorAll('p, span, h3')].find(x => /Kesiapan Operasi|Validasi Akhir|Panel Validasi|SEARCH ACTION PLAN/.test(x.textContent) && x.textContent.length < 200);
  (el?.closest('section') ?? el)?.scrollIntoView({block:'start'});
  return el ? 'found: ' + el.textContent.trim().slice(0, 60) : 'not-found';
})()
"
sleep 1
$AB screenshot "$OUT/11-panel-validasi-akhir.png"

echo "== shot 8: Near Adjacent (gap 0,3 NM) =="
SEED=$(cat /tmp/seed.json)
$AB eval "
(() => {
  const seed = $SEED;
  localStorage.setItem(seed.keys.udara, JSON.stringify(seed.udaraNear));
  return 'ok';
})()
"
$AB open http://localhost:3100/ >/dev/null
sleep 3
$AB eval "
(() => {
  const btn = [...document.querySelectorAll('button')].find(b => b.textContent.trim() === 'IAMSAR');
  btn?.click();
  return 'profile';
})()
"
sleep 2
$AB eval "window.dispatchEvent(new Event('sar:iamsar-open-multi-unit-planner')); 'opened'"
sleep 2
$AB eval "document.getElementById('bagian-d')?.scrollIntoView({block:'start'}); 'ok'"
sleep 1
$AB eval "
(() => {
  const el = [...document.querySelectorAll('p')].find(p => p.textContent.trim().startsWith('KLASIFIKASI BOUNDARY'));
  el?.scrollIntoView({block:'center'});
  return el ? 'found' : 'not-found';
})()
"
sleep 1
$AB screenshot "$OUT/08-near-adjacent-review.png"

echo "SELESAI"
ls -la "$OUT"
