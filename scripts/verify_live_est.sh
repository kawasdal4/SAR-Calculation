#!/bin/bash
# Verifikasi live worksheet Alokasi Aset IAMSAR: font seragam, Nilai S, tombol pindah lembar.
set -u
cd /home/z/my-project
mkdir -p /tmp/render

# 1) Server dev (mati antar-call — jalankan & pakai dalam call ini)
setsid nohup bun run dev > dev.log 2>&1 < /dev/null &
CODE=000
for i in $(seq 1 60); do
  CODE=$(curl -s -o /dev/null -w "%{http_code}" http://localhost:3000/login || echo 000)
  [ "$CODE" = "200" ] && break
  sleep 2
done
echo "server: $CODE"
[ "$CODE" = "200" ] || { tail -20 dev.log; exit 1; }

set -a; source /home/z/my-project/.env; set +a

agent-browser close >/dev/null 2>&1 || true
agent-browser set viewport 1500 1050 >/dev/null 2>&1
agent-browser open http://localhost:3000/login >/dev/null 2>&1
sleep 4
agent-browser wait --load networkidle >/dev/null 2>&1

SNAP=$(agent-browser snapshot -i -c 2>/dev/null)
UREF=$(echo "$SNAP" | rg -o 'textbox "Username[^"]*"\s+\[required, ref=(e\d+)\]' -r '$1' | head -1)
PREF=$(echo "$SNAP" | rg -o 'textbox "Password"\s+\[required, ref=(e\d+)\]' -r '$1' | head -1)
BREF=$(echo "$SNAP" | rg -o 'button "Masuk"\s+\[ref=(e\d+)\]' -r '$1' | head -1)
echo "login refs: $UREF $PREF $BREF"
agent-browser fill @$UREF "$SAR_AUTH_USER" >/dev/null
agent-browser fill @$PREF "$SAR_AUTH_PASSWORD" >/dev/null
agent-browser click @$BREF >/dev/null
sleep 5
agent-browser wait --load networkidle >/dev/null 2>&1
sleep 2
echo "url: $(agent-browser get url)"

# 2) Profil IAMSAR
SNAP=$(agent-browser snapshot -i -c 2>/dev/null)
IREF=$(echo "$SNAP" | rg -o 'button "IAMSAR"\s+\[ref=(e\d+)\]' -r '$1' | head -1)
echo "iamsar ref: $IREF"
[ -n "$IREF" ] && agent-browser click @$IREF >/dev/null
sleep 3

# 3) Seed persist alokasi aset IAMSAR (2 SRU udara + 1 kapal laut; CSP/Exit hanya di udara)
agent-browser eval "
(() => {
  const udara = {
    assets: [
      { id: 'sru-hr3604', name: 'HR-3604', type: 'helicopter', homeBaseName: 'Latati', homeBasePos: { lat: -6.1257, lng: 106.6558 }, transitSpeedKts: 150, searchSpeedKts: 90, enduranceHours: 2.75, sweepWidthNm: 10, assignedSubArea: '-', airEngineType: 'turbine', tafCondition: 'inter', pic: 'Joko' },
      { id: 'sru-hr3601', name: 'HR-3601', type: 'fixed-wing-aircraft', homeBaseName: 'Halim', homeBasePos: { lat: -6.2665, lng: 106.8909 }, transitSpeedKts: 210, searchSpeedKts: 120, enduranceHours: 5, sweepWidthNm: 15, assignedSubArea: '-', airEngineType: 'turbine', tafCondition: 'cerah', pic: 'Budi' }
    ],
    csp: { lat: -6.35, lng: 106.9 },
    exitPoint: { lat: -6.42, lng: 106.95 },
    ao: 1200,
    depTimeByAsset: {}, plansByAsset: {}
  };
  const laut = {
    assets: [
      { id: 'sru-kn1', name: 'KN Drupada', type: 'rescue-vessel', homeBaseName: 'Tanjung Priok', homeBasePos: { lat: -6.1, lng: 106.88 }, transitSpeedKts: 18, searchSpeedKts: 12, enduranceHours: 10, sweepWidthNm: 2.5, assignedSubArea: '-' }
    ],
    csp: { lat: 0, lng: 0 },
    exitPoint: { lat: 0, lng: 0 },
    ao: 0,
    depTimeByAsset: {}, plansByAsset: {}
  };
  localStorage.setItem('sar.iamsar.assetAlloc.udara', JSON.stringify(udara));
  localStorage.setItem('sar.iamsar.assetAlloc.laut', JSON.stringify(laut));
  return 'seeded';
})()"

# 4) Buka tab Alokasi Aset (udara) — klik mouse asli pada koordinat trigger
CORDS=$(agent-browser eval "(() => { const el = document.querySelector('[data-tab-value=\"asset-allocation-udara\"]'); if (!el) return ''; el.scrollIntoView({ block: 'center' }); const r = el.getBoundingClientRect(); return JSON.stringify({ x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2) }); })()" | tr -d '"')
echo "coords udara: $CORDS"
[ -n "$CORDS" ] && {
  X=$(echo "$CORDS" | rg -o '[0-9]+' | head -1)
  Y=$(echo "$CORDS" | rg -o '[0-9]+' | tail -1)
  agent-browser mouse move "$X" "$Y" >/dev/null
  agent-browser mouse down left >/dev/null
  agent-browser mouse up left >/dev/null
}
sleep 15

agent-browser screenshot /tmp/render/udara_top.png >/dev/null 2>&1
echo "--- svg font sizes (udara):"
agent-browser eval "JSON.stringify([...new Set(Array.from(document.querySelectorAll('svg text[font-size]')).map(t => t.getAttribute('font-size')))])"
echo "--- svg texts (udara):"
agent-browser eval "Array.from(document.querySelectorAll('svg text')).map(t => t.textContent).join(' | ')"
echo "--- chips lembar:"
agent-browser eval "Array.from(document.querySelectorAll('button')).filter(b => b.textContent.trim().startsWith('HR-')).map(b => b.textContent.trim()).join(' | ')"

# 5) Klik chip HR-3601 → lembar pindah
agent-browser find text "HR-3601" click >/dev/null 2>&1
sleep 3
agent-browser screenshot /tmp/render/udara_sheet2.png >/dev/null 2>&1
echo "--- SRU label setelah klik chip:"
agent-browser eval "(document.querySelector('svg text') ? 'sheet ok' : 'no sheet') + ' | ' + (Array.from(document.querySelectorAll('span')).find(s => s.textContent.includes('SRU:') && s.textContent.includes('HR-3601'))?.textContent ?? 'LABEL TIDAK DITEMUKAN')"

# 6) Tab laut → CSP/Exit otomatis terisi dari udara (sinkron lintas domain → S muncul)
CORDS=$(agent-browser eval "(() => { const el = document.querySelector('[data-tab-value=\"asset-allocation-laut\"]'); if (!el) return ''; el.scrollIntoView({ block: 'center' }); const r = el.getBoundingClientRect(); return JSON.stringify({ x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2) }); })()" | tr -d '"')
echo "coords laut: $CORDS"
[ -n "$CORDS" ] && {
  X=$(echo "$CORDS" | rg -o '[0-9]+' | head -1)
  Y=$(echo "$CORDS" | rg -o '[0-9]+' | tail -1)
  agent-browser mouse move "$X" "$Y" >/dev/null
  agent-browser mouse down left >/dev/null
  agent-browser mouse up left >/dev/null
}
sleep 12
agent-browser screenshot /tmp/render/laut_top.png >/dev/null 2>&1
echo "--- svg texts (laut):"
agent-browser eval "Array.from(document.querySelectorAll('svg text')).map(t => t.textContent).join(' | ')"
echo "--- svg font sizes (laut):"
agent-browser eval "JSON.stringify([...new Set(Array.from(document.querySelectorAll('svg text[font-size]')).map(t => t.getAttribute('font-size')))])"

echo "SELESAI"
