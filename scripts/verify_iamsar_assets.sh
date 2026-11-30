#!/bin/bash
# Verifikasi end-to-end fitur Alokasi Aset SRU IAMSAR dari ekstraksi soal kasus
# (3 SRU → 3 lembar: 2 udara + 1 laut) dalam SATU sesi shell.
# Sandbox membunuh proses background antar tool-call, jadi semua di sini sekali jalan.
set +e
cd /home/z/my-project

echo "=== [1] agent-browser tersedia ==="
if ! command -v agent-browser >/dev/null 2>&1; then
  npm install -g agent-browser >/tmp/ab-install.log 2>&1
fi
agent-browser --version 2>/dev/null || true

echo ""
echo "=== [2] Start dev server ==="
setsid nohup bun run dev > dev.log 2>&1 < /dev/null &
sleep 3
UP=0
for i in $(seq 1 60); do
  if curl -s --max-time 2 -o /dev/null http://localhost:3000/; then
    echo "server UP (percobaan ke-$i)"
    UP=1
    break
  fi
  sleep 1
done
if [ "$UP" != "1" ]; then
  echo "SERVER GAGAL START:"
  tail -25 dev.log
  exit 1
fi

# Klik REAL pada TabsTrigger Radix (trigger memakai onPointerDown —
# HTMLElement.click() sintetis tidak cukup; kirim rangkaian event lengkap).
real_click_tab() {
  local TABVALUE="$1"
  agent-browser eval "
(function(){
  var el = document.querySelector('[data-tab-value=\"$TABVALUE\"]');
  if (!el) return 'not-found';
  ['pointerdown','mousedown','pointerup','mouseup','click'].forEach(function(t){
    var Ev = t.indexOf('pointer') === 0 ? window.PointerEvent : window.MouseEvent;
    el.dispatchEvent(new Ev(t, { bubbles: true, cancelable: true, view: window }));
  });
  return 'clicked';
})()"
}

echo ""
echo "=== [3] Browser: buka + login (developer / SAR115) ==="
agent-browser set viewport 1360 900
agent-browser open http://localhost:3000/ --timeout 60000
agent-browser wait --load networkidle --timeout 45000 || true
echo "URL awal: $(agent-browser get url)"
NFIELDS=$(agent-browser eval "document.querySelectorAll('input').length")
echo "jumlah input: $NFIELDS"
agent-browser find nth 0 "input" fill "developer"
if [ "$NFIELDS" -ge 3 ] 2>/dev/null; then
  agent-browser find nth 1 "input" fill "developer@sar.local"
  agent-browser find nth 2 "input" fill "SAR115"
else
  agent-browser find nth 1 "input" fill "SAR115"
fi
agent-browser find first "button[type=submit]" click
sleep 5
LOGGED=0
for i in $(seq 1 90); do
  U=$(agent-browser get url)
  case "$U" in
    *login*) sleep 1 ;;
    *) LOGGED=1; echo "login OK setelah $i detik: $U"; break ;;
  esac
done
if [ "$LOGGED" != "1" ]; then
  echo "LOGIN GAGAL"; agent-browser screenshot /tmp/iamsar-fail-login.png; exit 1
fi
sleep 4
agent-browser screenshot /tmp/iamsar-01-home.png

echo ""
echo "=== [4] Pindah ke profil IAMSAR ==="
agent-browser eval "Array.from(document.querySelectorAll('button')).find(function(b){return /IAMSAR/.test(b.textContent)}).click()"
sleep 3
echo "data-sar-profile: $(agent-browser eval "document.querySelector('[data-sar-profile]') && document.querySelector('[data-sar-profile]').getAttribute('data-sar-profile')")"

echo ""
echo "=== [5] Buka tab Alokasi Aset (udara) ==="
real_click_tab 'asset-allocation-udara'
sleep 5
echo "— cek konten tab udara (kosong):"
agent-browser eval "
var bar = document.body.innerText;
JSON.stringify({
  judul: bar.indexOf('PENGHITUNGAN ALOKASI ASET SRU — IAMSAR') >= 0,
  domainUdaraBadge: bar.indexOf('Domain Udara') >= 0,
  petunjukSatuLembar: bar.indexOf('1 alut/SRU di soal kasus = 1 lembar') >= 0
})"
agent-browser screenshot /tmp/iamsar-02-alokasi-udara-empty.png

echo ""
echo "=== [6] Event live-sync 2 SRU udara (payload bentuk tool AI) ==="
# Catatan: di sandbox GEMINI_API_KEY kosong sehingga panggilan /api/chat nyata
# tidak bisa dijalankan; unit test scripts/test-iamsar-asset-alloc.ts sudah
# membuktikan fungsi store (merge) yang dipanggil handler page.tsx. Di sini
# diverifikasi REAKSI UI REAL: listener komponen + WorksheetSheetBar + render.
agent-browser eval "
function mkAsset(id, name, type, baseName, lat, lng, vt, vs, te, s) {
  return { id: id, name: name, type: type, homeBaseName: baseName, homeBasePos: { lat: lat, lng: lng },
    transitSpeedKts: vt, searchSpeedKts: vs, enduranceHours: te, sweepWidthNm: s, assignedSubArea: '-' };
}
window.dispatchEvent(new CustomEvent('sar:iamsar-assets-case', { detail: { domain: 'udara',
  asset: mkAsset('sru-e2e-1', 'BASAIR 301', 'fixed-wing-aircraft', 'Bandara Hang Nadim', 1.1204, 104.1193, 160, 140, 5, 4) } }));
window.dispatchEvent(new CustomEvent('sar:iamsar-assets-case', { detail: { domain: 'udara',
  asset: mkAsset('sru-e2e-2', 'Heli SAR 401', 'helicopter', 'Bandara Hang Nadim', 1.1204, 104.1193, 120, 90, 3, 2) } }));
'selesai'"
sleep 2
echo "— sheet bar tab udara:"
agent-browser eval "
var bar = document.body.innerText;
JSON.stringify({
  judul: bar.indexOf('PENGHITUNGAN ALOKASI ASET SRU — IAMSAR') >= 0,
  domainUdaraBadge: bar.indexOf('Domain Udara') >= 0,
  lembarBASAIR: bar.indexOf('BASAIR 301') >= 0,
  lembarHeli: bar.indexOf('Heli SAR 401') >= 0,
  alutUdaraBadge: bar.indexOf('ALUT UDARA') >= 0,
  lembarKapalTidakDiUdara: bar.indexOf('KN SAR Beta') < 0
})"
agent-browser screenshot /tmp/iamsar-03-alokasi-udara-2lembar.png

echo ""
echo "=== [7] Tulis persist laut (bentuk identik output mergeIamsarAssetAllocCase
     yang diuji unit test) lalu buka tab Alokasi Aset (laut) ==="
agent-browser eval "
var persist = { assets: [ { id: 'sru-e2e-3', name: 'KN SAR Beta', type: 'rescue-vessel',
  homeBaseName: 'Dermaga Batu Ampar', homeBasePos: { lat: 1.1321, lng: 104.1321 },
  transitSpeedKts: 14, searchSpeedKts: 10, enduranceHours: 24, sweepWidthNm: 1.5, assignedSubArea: '-' } ],
  csp: { lat: 0, lng: 0 }, exitPoint: { lat: 0, lng: 0 }, ao: 0 };
localStorage.setItem('sar.iamsar.assetAlloc.laut', JSON.stringify(persist));
'ok'"
real_click_tab 'asset-allocation-laut'
sleep 5
agent-browser eval "
var bar = document.body.innerText;
JSON.stringify({
  domainLautBadge: bar.indexOf('Domain Laut') >= 0,
  lembarKapal: bar.indexOf('KN SAR Beta') >= 0,
  alutLautBadge: bar.indexOf('ALUT LAUT') >= 0,
  lembarUdaraTidakDiLaut: bar.indexOf('BASAIR 301') < 0
})"
agent-browser screenshot /tmp/iamsar-04-alokasi-laut-1lembar.png

echo ""
echo "=== [8] Kembali ke tab udara → 2 lembar masih ada (persist utuh) ==="
real_click_tab 'asset-allocation-udara'
sleep 3
agent-browser eval "
var bar = document.body.innerText;
JSON.stringify({ BASAIR: bar.indexOf('BASAIR 301') >= 0, HELI: bar.indexOf('Heli SAR 401') >= 0 })"

echo ""
echo "=== [9] Console errors ==="
agent-browser errors

echo ""
echo "=== [10] Bersihkan: reset state & matikan server ==="
agent-browser eval "localStorage.removeItem('sar.iamsar.assetAlloc.udara'); localStorage.removeItem('sar.iamsar.assetAlloc.laut'); 'ok'" >/dev/null
agent-browser close 2>/dev/null
PID3000=$(ss -tlnp 2>/dev/null | grep -oP 'pid=\K[0-9]+' | head -1)
[ -n "$PID3000" ] && kill "$PID3000" 2>/dev/null && echo "dev server dimatikan rapi (pid $PID3000)"
echo "selesai"
