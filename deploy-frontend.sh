#!/usr/bin/env bash
# Deploy a frontend build tarball produced locally with:
#   npm run build && tar -czf frontend-build.tgz .next public
#   scp frontend-build.tgz root@172.105.52.43:/tmp/frontend-build.tgz
# Then on the server:  /var/www/laptopex/deploy-frontend.sh
set -euo pipefail

APP_DIR=/var/www/laptopex/apps/frontend
TGZ=${1:-/tmp/frontend-build.tgz}
STAGE=/tmp/frontend-build
KEEP=2                       # how many old .next/public backups to retain

cd "$APP_DIR"

[ -f "$TGZ" ] || { echo "ERROR: tarball not found: $TGZ" >&2; exit 1; }

# --- free space guard: a build needs ~1.5G, refuse if we'd run the disk dry ---
AVAIL_MB=$(df -Pm . | awk 'NR==2{print $4}')
if [ "$AVAIL_MB" -lt 3000 ]; then
  echo "ERROR: only ${AVAIL_MB}MB free on $(df -Ph . | awk 'NR==2{print $6}'); need >=3000MB." >&2
  echo "       Remove old .next-old-*/public-old-* backups and retry." >&2
  exit 1
fi

# --- stage & validate the incoming build before touching the live one ---
rm -rf "$STAGE"
mkdir -p "$STAGE"
tar -xzf "$TGZ" -C "$STAGE"

[ -f "$STAGE/.next/BUILD_ID" ] || { echo "ERROR: $STAGE/.next/BUILD_ID missing - bad or nested tarball." >&2; exit 1; }
[ -d "$STAGE/public" ]         || { echo "ERROR: $STAGE/public missing from tarball." >&2; exit 1; }
# guard against the nested-.next mistake that produced .next-bad-nested-*
[ ! -d "$STAGE/.next/.next" ]  || { echo "ERROR: nested .next/.next in tarball - re-tar from the frontend dir." >&2; exit 1; }

NEW_ID=$(cat "$STAGE/.next/BUILD_ID")
OLD_ID=$(cat .next/BUILD_ID 2>/dev/null || echo "none")
echo "Deploying BUILD_ID $NEW_ID (replacing $OLD_ID)"

# --- swap ---
TS=$(date +%Y%m%d%H%M%S)
[ -d .next ]  && mv .next  ".next-old-$TS"
[ -d public ] && mv public "public-old-$TS"
mv "$STAGE/.next"  .next
mv "$STAGE/public" public

pm2 restart laptopex-frontend --update-env
pm2 save

# --- health check: roll back if the new build does not come up ---
OK=0
for i in $(seq 1 20); do
  sleep 2
  if curl -fsS -o /dev/null --max-time 5 http://127.0.0.1:3006/; then OK=1; break; fi
done

if [ "$OK" -ne 1 ]; then
  echo "HEALTH CHECK FAILED - rolling back to $OLD_ID" >&2
  rm -rf .next public
  [ -d ".next-old-$TS" ]  && mv ".next-old-$TS"  .next
  [ -d "public-old-$TS" ] && mv "public-old-$TS" public
  pm2 restart laptopex-frontend --update-env
  exit 1
fi
echo "Health check OK on 127.0.0.1:3006"

# --- retention: keep only the newest $KEEP backups of each ---
for prefix in .next-old- public-old-; do
  # shellcheck disable=SC2012
  ls -1dt "$prefix"* 2>/dev/null | tail -n "+$((KEEP + 1))" | while read -r old; do
    echo "pruning $old"
    rm -rf -- "$old"
  done
done

rm -rf "$STAGE" "$TGZ"
echo "Done. Free space: $(df -Ph . | awk 'NR==2{print $4}')"
