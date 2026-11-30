#!/bin/bash
# Start server produksi (next start) yang selamat antar-panggilan tool:
# spawn background + disown, meniru pola .zscripts/dev.sh.
exec 2>&1
cd /home/z/my-project || exit 1
(fuser -k 3000/tcp 2>/dev/null; sleep 2; true)
node_modules/.bin/next start -p 3000 > .zscripts/prod.log 2>&1 &
PID=$!
disown "$PID" 2>/dev/null || true
sleep 3
if kill -0 "$PID" 2>/dev/null; then
  echo "prod server pid=$PID"
else
  echo "prod server failed"; tail -5 .zscripts/prod.log; exit 1
fi
