#!/bin/bash
# Start SAR-Calculation dev server (Next.js 16) detached from this shell session.
# Usage: bash /home/z/my-project/scripts/start-dev.sh
cd /home/z/my-project || exit 1

# Stop any leftover dev server on port 3000
pkill -f "next dev" 2>/dev/null
pkill -f "next-server" 2>/dev/null
sleep 1

setsid nohup bun run dev > /home/z/my-project/dev.log 2>&1 < /dev/null &
echo "dev server starting (pid $!)"

# Wait until it answers on port 3000 (max 120s)
for i in $(seq 1 120); do
  code=$(curl -s -o /dev/null -w "%{http_code}" --max-time 3 http://localhost:3000/login 2>/dev/null)
  if [ "$code" != "000" ]; then
    echo "UP after ${i}s (HTTP $code)"
    exit 0
  fi
  sleep 1
done
echo "FAILED to start within 120s — cek /home/z/my-project/dev.log"
exit 1
