#!/bin/bash
# Integrasikan repo SAR-Calculation ke root workspace sandbox /home/z/my-project
# agar auto dev server (.zscripts/dev.sh, port 3000) menjalankan project ini.
# Strategi: file project => versi repo yang menang; artefak sandbox (.env, db/,
# .zscripts, Caddyfile, skills/, download/) dipertahankan.
set -euo pipefail

ROOT=/home/z/my-project
REPO=$ROOT/SAR-Calculation

echo "=== 1. Hentikan dev server lama ==="
if [ -f "$ROOT/.zscripts/dev.pid" ]; then
  OLD_PID=$(cat "$ROOT/.zscripts/dev.pid" || true)
  [ -n "${OLD_PID:-}" ] && kill "$OLD_PID" 2>/dev/null || true
fi
pkill -f "next dev" 2>/dev/null || true
pkill -f "next-server" 2>/dev/null || true
pkill -f "bun run dev" 2>/dev/null || true
sleep 1
echo "Dev server lama dihentikan."

cd "$ROOT"

echo "=== 2. Ganti .git scaffold dengan .git repo (history utama) ==="
rm -rf "$ROOT/.git"
mv "$REPO/.git" "$ROOT/.git"

echo "=== 3. Pindahkan isi repo ke root (repo menang konflik) ==="
shopt -s dotglob nullglob
for item in "$REPO"/*; do
  base=$(basename "$item")
  case "$base" in
    .git) continue ;;
    upload|download|scripts)
      echo "  [merge] $base/ -> root/$base/"
      mkdir -p "$ROOT/$base"
      cp -a "$item"/. "$ROOT/$base"/
      ;;
    *)
      if [ -e "$ROOT/$base" ]; then
        echo "  [overwrite] $base"
        rm -rf "$ROOT/$base"
      else
        echo "  [move] $base"
      fi
      mv "$item" "$ROOT/"
      ;;
  esac
done
shopt -u dotglob nullglob

echo "=== 4. Bersihkan direktori repo sisa ==="
rm -rf "$REPO"

echo "=== 5. Hapus cache build scaffold (.next) ==="
rm -rf "$ROOT/.next"

echo "=== 6. Lengkapi .env (auth fallback developer) ==="
if ! grep -q "SAR_AUTH_SECRET" "$ROOT/.env"; then
  SECRET=$(openssl rand -hex 32)
  cat >> "$ROOT/.env" << EOF

# === Login portal (sandbox dev) ===
SAR_AUTH_SECRET=$SECRET
SAR_AUTH_USER=developer
SAR_AUTH_EMAIL=developer@sar.local
SAR_AUTH_PASSWORD=SAR115
SAR_ACCOUNT_DEFAULT_PASSWORD=SAR115
EOF
  echo "  .env ditambah SAR_AUTH_*"
else
  echo "  SAR_AUTH_* sudah ada di .env"
fi

echo "=== Selesai. Isi root: ==="
ls -a "$ROOT"
