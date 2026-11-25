#!/usr/bin/env bash
# Update SAR auth environment variables on Vercel project sarcalculation (scope: foe-station).
# Token diterima lewat env VERCEL_TOKEN (tidak pernah ditulis ke disk / .vercel).
set -euo pipefail
cd /home/z/my-project
: "${VERCEL_TOKEN:?VERCEL_TOKEN not set}"

# Muat nilai dari .env lokal (sumber kebenaran)
set -a; . ./.env; set +a

upsert() {
  local key="$1" val="$2"
  printf '%s' "$val" | vercel env add "$key" production --force --yes --sensitive --token="$VERCEL_TOKEN"
}

upsert SAR_AUTH_SECRET "$SAR_AUTH_SECRET"
upsert SAR_AUTH_USER "$SAR_AUTH_USER"
upsert SAR_AUTH_EMAIL "$SAR_AUTH_EMAIL"
upsert SAR_AUTH_PASSWORD "$SAR_AUTH_PASSWORD"
upsert SAR_ACCOUNT_DEFAULT_PASSWORD "$SAR_ACCOUNT_DEFAULT_PASSWORD"

echo "=== VERIFY (production) ==="
vercel env ls --environment production --token="$VERCEL_TOKEN"
