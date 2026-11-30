#!/usr/bin/env bash
# KIRA-chan card news -> https://aibuilderslab.kr/kirachan/ (Hostinger VPS, cron).
#
# Read-only: shallow-clones the PUBLIC repo https://github.com/aihubos/kira-chan (main)
# and copies it to a directory nginx serves. The repo is not modified, and nothing is
# fetched from aihubos.github.io (that host will redirect here; proxying it would loop).
#
#   aihubos/kira-chan main -> /opt/kirachan/www -> https://aibuilderslab.kr/kirachan/
#
# The tree is outside /opt/aibuilderslab/public. deploy.sh `rsync -a --delete` does not see it.
# Daily publish stays a git push of the new date folder to aihubos/kira-chan main.
#
# Served copy only: https://aihubos.github.io/kira-chan -> https://aibuilderslab.kr/kirachan
# Relative image and CSS paths are left as they are, so /kirachan/YYYY-MM-DD/ and
# /kirachan/YYYY-MM-DD/economy/ keep working.
#
# Usage: kirachan-sync.sh [--full]
set -euo pipefail

BASE=${KIRACHAN_BASE:-/opt/kirachan}
REPO_URL=${KIRACHAN_REPO:-https://github.com/aihubos/kira-chan.git}
case "$BASE" in
  /opt/aibuilderslab|/opt/aibuilderslab/*)
    echo "refusing to sync kirachan into /opt/aibuilderslab (deploy.sh rsync --delete would remove it)" >&2
    exit 1
    ;;
esac

LOG="$BASE/logs/sync.log"
FULL=0
[ "${1:-}" = "--full" ] && FULL=1
mkdir -p "$BASE/logs" "$BASE/repo" "$BASE/stage" "$BASE/www" "$BASE/state"
exec 9>"$BASE/.lock"
flock -n 9 || { echo "$(date -Is) another sync is running, skip" >> "$LOG"; exit 0; }
log() { echo "$(date -Is) $*" >> "$LOG"; }
if [ -f "$LOG" ] && [ "$(stat -c %s "$LOG")" -gt 2000000 ]; then
  tail -n 2000 "$LOG" > "$LOG.tmp" && mv "$LOG.tmp" "$LOG"
fi

src="$BASE/repo"
stage="$BASE/stage"
dest="$BASE/www"
state="$BASE/state/kira-chan.commit"
gitc=(git -c "safe.directory=$src")

if [ ! -d "$src/.git" ]; then
  rm -rf "$src"
  log "initial shallow clone"
  # A local path ignores --depth unless it is a file:// URL.
  case "$REPO_URL" in
    /*|./*|../*) clone_url="file://${REPO_URL}" ;;
    *) clone_url="$REPO_URL" ;;
  esac
  git clone --depth 1 --quiet "$clone_url" "$src"
fi

"${gitc[@]}" -C "$src" fetch --depth 1 --quiet origin main
new=$("${gitc[@]}" -C "$src" rev-parse --verify -q 'FETCH_HEAD^{commit}')
old=$(cat "$state" 2>/dev/null || true)
if [ "$FULL" = 0 ] && [ -n "$old" ] && [ "$old" = "$new" ] && [ -d "$dest" ]; then
  exit 0
fi
"${gitc[@]}" -C "$src" reset --hard --quiet "$new"

mkdir -p "$stage" "$dest"
rsync -a --delete --delete-excluded \
  --exclude='.git/' \
  --exclude='.github/' \
  --exclude='/enable-pages-redirect' \
  "$src/" "$stage/"

# No match is fine: newer pages may already use the aibuilderslab.kr URL.
while IFS= read -r -d '' f; do
  case "$f" in
    *.html|*.css|*.js|*.svg|*.json|*.xml|*.txt|*.md) ;;
    *) continue ;;
  esac
  perl -0pi -e 's{https://aihubos\.github\.io/kira-chan}{https://aibuilderslab.kr/kirachan}g' "$f"
done < <(grep -rIlZ 'aihubos\.github\.io/kira-chan' "$stage" || true)

# --delay-updates keeps a half-copied morning edition out of the served tree.
rsync -a --delete --delay-updates "$stage/" "$dest/"
echo "$new" > "$state"
log "synced kira-chan $new"
