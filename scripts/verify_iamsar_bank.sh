#!/bin/bash
# Verifikasi end-to-end 3 permintaan operator (profil IAMSAR):
#  (1) kartu search object = tabel IAMSAR Manual (via unit test + komponen),
#  (2) bank data alut udara & laut AusSAR → worksheet alokasi + generator,
#  (3) bank bandara/pelabuhan/dermaga → preset pangkalan + layer peta.
# Semua dalam SATU sesi shell (sandbox membunuh proses background antar tool-call).
set +e
cd /home/z/my-project

echo "=== [1] agent-browser ==="
command -v agent-browser >/dev/null 2>&1 || npm install -g agent-browser >/tmp/ab-install.log 2>&1
agent-browser --version 2>/dev/null || true

echo ""
echo "=== [2] Start dev server ==="
setsid nohup bun run dev > dev.log 2>&1 < /dev/null &
sleep 3
UP=0
for i in $(seq 1 60); do
  curl -s --max-time 2 -o /dev/null http://localhost:3000/ && { echo "server UP (ke-$i)"; UP=1; break; }
  sleep 1
done
[ "$UP" != "1" ] && { echo "SERVER GAGAL"; tail -25 dev.log; exit 1; }

# Klik REAL pada TabsTrigger Radix (onPointerDown).
real_click_tab() {
  agent-browser eval "
(function(){
  var el = document.querySelector('[data-tab-value=\"$1\"]');
  if (!el) return 'not-found';
  ['pointerdown','mousedown','pointerup','mouseup','click'].forEach(function(t){
    var Ev = t.indexOf('pointer') === 0 ? window.PointerEvent : window.MouseEvent;
    el.dispatchEvent(new Ev(t, { bubbles: true, cancelable: true, view: window }));
  });
  return 'clicked';
})()"
}

echo ""
echo "=== [3] API generator soal IAMSAR — SRU dari bank alut + pangkalan bank ==="
# Login API dulu (endpoint generator dilindungi auth) → simpan cookie.
curl -s -c /tmp/sar-cookie.txt -X POST http://localhost:3000/api/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"identifier":"developer@sar.local","password":"SAR115"}' -o /tmp/login-api.json
python3 -c "import json; d=json.load(open('/tmp/login-api.json')); print('login api:', {k: ('***' if 'token' in k else v) for k,v in d.items()} if isinstance(d,dict) else d)" || head -c 200 /tmp/login-api.json
curl -s -b /tmp/sar-cookie.txt -X POST http://localhost:3000/api/iamsar-case-generator -H 'Content-Type: application/json' \
  -d '{"seed":"iamsar-2026","scenarioType":"marine","difficulty":"sedang","datumIntervalH":15,"style":"ujian"}' \
  -o /tmp/gen-marine.json
python3 - <<'PY'
import json
try:
    d = json.load(open('/tmp/gen-marine.json'))
except Exception as e:
    print('parse gagal:', e); raise SystemExit
if 'error' in d:
    print('ERROR:', d['error']); raise SystemExit
c = d.get('case', {})
print('SRU marine:', json.dumps([{ 'type': s.get('type'), 'sruType': s.get('sruType'), 'pangkalan': s.get('baseName'), 'lat': s.get('baseLat'), 'lng': s.get('baseLng'), 'verif': s.get('verification') } for s in c.get('sru', [])], ensure_ascii=False, indent=1))
naskah = d.get('naskah', {}).get('text', '')
sru_lines = [l for l in naskah.split('\n') if 'SRU:' in l]
print('Naskah SRU line:', sru_lines[0][:240] if sru_lines else '(TIDAK ADA)')
PY
curl -s -b /tmp/sar-cookie.txt -X POST http://localhost:3000/api/iamsar-case-generator -H 'Content-Type: application/json' \
  -d '{"seed":"iamsar-aero-2","scenarioType":"aeronautical","difficulty":"sedang","datumIntervalH":15,"style":"resmi"}' \
  -o /tmp/gen-aero.json
python3 - <<'PY'
import json
d = json.load(open('/tmp/gen-aero.json'))
if 'error' in d:
    print('ERROR:', d['error']); raise SystemExit
c = d.get('case', {})
print('SRU aero:', json.dumps([{ 'type': s.get('type'), 'sruType': s.get('sruType'), 'pangkalan': s.get('baseName'), 'verif': s.get('verification') } for s in c.get('sru', [])], ensure_ascii=False, indent=1))
PY

echo ""
echo "=== [4] Browser: login ==="
agent-browser set viewport 1360 900
agent-browser open http://localhost:3000/ --timeout 60000
agent-browser wait --load networkidle --timeout 45000 || true
U=$(agent-browser get url)
if [[ "$U" == *login* ]]; then
  NFIELDS=$(agent-browser eval "document.querySelectorAll('input').length")
  agent-browser find nth 0 "input" fill "developer"
  [ "$NFIELDS" -ge 3 ] 2>/dev/null && agent-browser find nth 1 "input" fill "developer@sar.local" && agent-browser find nth 2 "input" fill "SAR115" || agent-browser find nth 1 "input" fill "SAR115"
  agent-browser find first "button[type=submit]" click
  LOGGED=0
  for i in $(seq 1 90); do
    U=$(agent-browser get url)
    case "$U" in
      *login*) sleep 1 ;;
      *) LOGGED=1; echo "login OK setelah $i detik"; break ;;
    esac
  done
  [ "$LOGGED" != "1" ] && { echo "LOGIN GAGAL"; agent-browser screenshot /tmp/iamsar2-fail-login.png; exit 1; }
fi
sleep 3
echo "URL: $(agent-browser get url)"

echo ""
echo "=== [5] Profil IAMSAR → tab Alokasi Aset (laut) ==="
agent-browser eval "Array.from(document.querySelectorAll('button')).find(function(b){return /IAMSAR/.test(b.textContent)}).click()"
sleep 3
real_click_tab 'asset-allocation-laut'
sleep 4
echo "— bank picker + preset pangkalan:"
agent-browser eval "
(function(){
  var bar = document.body.innerText;
  var sel = Array.from(document.querySelectorAll('select')).find(function(s){
    return Array.from(s.options).some(function(o){ return o.textContent.indexOf('Dari Bank') >= 0; });
  });
  var presetSel = Array.from(document.querySelectorAll('select')).find(function(s){
    return Array.from(s.options).some(function(o){ return o.textContent.indexOf('Pilih pangkalan dari bank') >= 0; });
  });
  return JSON.stringify({
    bankPickerAda: !!sel,
    bankLautJumlah: sel ? sel.options.length - 1 : 0,
    presetAda: !!presetSel,
    presetJumlah: presetSel ? presetSel.options.length - presetSel.querySelectorAll('optgroup').length : 0,
    presetOptgroup: presetSel ? Array.from(presetSel.querySelectorAll('optgroup')).map(function(g){ return g.label + '=' + g.children.length; }).join(', ') : ''
  });
})()"
agent-browser screenshot /tmp/iamsar2-01-laut-bank.png

echo ""
echo "=== [6] Tambah lembar dari bank (entri pertama) + preset pangkalan ==="
agent-browser eval "
(function(){
  var sel = Array.from(document.querySelectorAll('select')).find(function(s){
    return Array.from(s.options).some(function(o){ return o.textContent.indexOf('Dari Bank') >= 0; });
  });
  if (!sel || sel.options.length < 2) return 'kosong';
  var opt = sel.options[1];
  sel.value = opt.value;
  sel.dispatchEvent(new Event('change', { bubbles: true }));
  return 'pilih: ' + opt.textContent;
})()"
sleep 1
agent-browser eval "
(function(){
  var bar = document.body.innerText;
  var presetSel = Array.from(document.querySelectorAll('select')).find(function(s){
    return Array.from(s.options).some(function(o){ return o.textContent.indexOf('Pilih pangkalan dari bank') >= 0; });
  });
  var h3 = Array.from(document.querySelectorAll('h3')).find(function(el){ return el.textContent.indexOf('Lembar SRU:') >= 0; });
  return JSON.stringify({
    headerLembar: h3 ? h3.textContent.trim().slice(0, 80) : '(tidak ada)',
    presetAda: !!presetSel,
    presetJumlah: presetSel ? presetSel.options.length - presetSel.querySelectorAll('optgroup').length : 0,
    presetOptgroup: presetSel ? Array.from(presetSel.querySelectorAll('optgroup')).map(function(g){ return g.label + '=' + g.children.length; }).join(', ') : '',
    alutLautBadge: bar.indexOf('ALUT LAUT') >= 0,
    pangkalanNama: (bar.match(/Pangkalan Asal[\s\S]{0,120}/) || [''])[0].replace(/\s+/g, ' ').slice(0, 120)
  });
})()"
agent-browser screenshot /tmp/iamsar2-02-lembar-dari-bank.png


echo ""
echo "=== [6b] Generator soal via UI — naskah memuat pangkalan bank ==="
real_click_tab 'generator'
sleep 4
agent-browser eval "
(function(){
  var btn = Array.from(document.querySelectorAll('button')).find(function(b){ return /Generate Soal/.test(b.textContent); });
  if (!btn) return 'tombol tidak ada';
  btn.click();
  return 'generate diklik';
})()"
GENOK=0
for i in $(seq 1 30); do
  HAS=$(agent-browser eval "document.body.innerText.indexOf('pangkalan') >= 0 && document.body.innerText.indexOf('Naskah soal') >= 0")
  if [ "$HAS" = "true" ]; then GENOK=1; echo "naskah + pangkalan muncul (ke-$i)"; break; fi
  sleep 1
done
agent-browser eval "
(function(){
  var pre = document.querySelector('pre');
  if (!pre) return 'pre tidak ada';
  var lines = pre.textContent.split('\n').filter(function(l){ return l.indexOf('SRU:') >= 0; });
  return JSON.stringify({ sruLine: lines[0] ? lines[0].slice(0, 300) : '(tidak ada)' });
})()"
agent-browser screenshot /tmp/iamsar2-04-generator.png

echo ""
echo "=== [7] Peta laut IAMSAR — layer 'Aset SRU — bank data' ==="
real_click_tab 'ws1'
sleep 4
agent-browser eval "
(function(){
  var tabs = Array.from(document.querySelectorAll('button, [role=tab], a')).filter(function(el){ return /Peta Laut/.test(el.textContent) && el.offsetParent !== null; });
  if (tabs.length === 0) return 'sub-tab tidak ditemukan';
  ['pointerdown','mousedown','pointerup','mouseup','click'].forEach(function(t){
    var Ev = t.indexOf('pointer') === 0 ? window.PointerEvent : window.MouseEvent;
    tabs[0].dispatchEvent(new Ev(t, { bubbles: true, cancelable: true, view: window }));
  });
  return 'klik: ' + tabs[0].textContent.trim();
})()"
sleep 5
agent-browser eval "
(function(){
  var cb = document.querySelector('[id\$=\"_asset-bank\"], [id*=\"asset-bank\"]');
  return JSON.stringify({
    layerCheckboxAda: !!cb,
    checked: cb ? cb.checked : null,
    label: cb ? cb.parentElement.textContent.trim() : ''
  });
})()"
agent-browser screenshot /tmp/iamsar2-03-layer-aset-bank.png

echo ""
echo "=== [8] Console errors ==="
agent-browser errors

echo ""
echo "=== [9] Cleanup ==="
agent-browser close 2>/dev/null
PID3000=$(ss -tlnp 2>/dev/null | grep -oP 'pid=\K[0-9]+' | head -1)
[ -n "$PID3000" ] && kill "$PID3000" 2>/dev/null && echo "dev server dimatikan (pid $PID3000)"
echo "selesai"
