#!/bin/bash
# Lanjutan integrasi: sinkron sisa upload/scripts, pindah vercel.json,
# hapus repo dir, bersihkan .next, lengkapi .env
set -uo pipefail

ROOT=/home/z/my-project
REPO=$ROOT/SAR-Calculation
MISSING=0

# 1. Sinkron upload (cp -r tanpa -a; utime diabaikan)
for f in "$REPO/upload"/*; do
  base=$(basename "$f")
  if [ ! -e "$ROOT/upload/$base" ]; then
    cp -r "$f" "$ROOT/upload/" && echo "  [upload] ditambah: $base"
    MISSING=1
  fi
done
[ "$MISSING" -eq 0 ] && echo "upload: semua file sudah tersalin"

# 2. Sinkron scripts
for f in "$REPO/scripts"/*; do
  base=$(basename "$f")
  if [ ! -e "$ROOT/scripts/$base" ]; then
    cp -r "$f" "$ROOT/scripts/" && echo "  [scripts] ditambah: $base"
  fi
done
echo "scripts: sinkron"

# 3. Sisa file lain di repo (vercel.json dll)
shopt -s dotglob nullglob
for item in "$REPO"/*; do
  base=$(basename "$item")
  if [ "$base" = "upload" ] || [ "$base" = "scripts" ]; then continue; fi
  if [ -e "$ROOT/$base" ]; then
    echo "  [overwrite] $base"
    rm -rf "$ROOT/$base"
  fi
  mv "$item" "$ROOT/"
  echo "  [move] $base"
done
shopt -u dotglob nullglob

# 4. Hapus repo dir & cache build lama
rm -rf "$REPO"
rm -rf "$ROOT/.next"

# 5. Lengkapi .env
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
  echo ".env: SAR_AUTH_* ditambahkan"
else
  echo ".env: SAR_AUTH_* sudah ada"
fi

echo "=== Cek sisa repo ==="
[ -d "$REPO" ] && echo "MASIH ADA: $REPO" || echo "repo dir bersih"
echo "=== Root sekarang ==="
ls -a "$ROOT"
