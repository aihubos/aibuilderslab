#!/usr/bin/env bash
# AI빌더스랩 기수 커리큘럼 -> aibuilderslab.kr/curriculum/ sync (Hostinger VPS, cron).
#
# Read-only: clones the PUBLIC GitHub repos over https (no credentials) and copies the site files
# into the folders nginx serves. The repos are NOT modified, so GitHub Pages keeps working as-is.
#   aihubos/builderslab-batch1 (1기)  -> /opt/curriculum/www/batch1  -> https://aibuilderslab.kr/curriculum/
#   aihubos/builderslab-batch2 (2기)  -> /opt/curriculum/www/batch2  -> https://aibuilderslab.kr/curriculum/cohort2/
#   aihubos/builderslab-batch3 (3기)  -> /opt/curriculum/www/batch3  -> https://aibuilderslab.kr/curriculum/cohort3/
#   aihubos/builderslab-batch4 (4기)  -> /opt/curriculum/www/batch4  -> https://aibuilderslab.kr/curriculum/cohort4/
# Rewrites (served copy only): GitHub Pages base URLs -> aibuilderslab.kr, and the
# "빌더스 라운지" nav link (https://lounge.ai-hub-os.com/) -> /lounge/.
#
# Usage: curriculum-sync.sh [--full]
set -euo pipefail

BASE=${CURRICULUM_BASE:-/opt/curriculum}
LOG="$BASE/logs/sync.log"
FULL=0; [ "${1:-}" = "--full" ] && FULL=1
mkdir -p "$BASE/logs" "$BASE/repos" "$BASE/stage" "$BASE/www" "$BASE/state"
exec 9>"$BASE/.lock"
flock -n 9 || { echo "$(date -Is) another sync is running, skip" >> "$LOG"; exit 0; }
log() { echo "$(date -Is) $*" >> "$LOG"; }
if [ -f "$LOG" ] && [ "$(stat -c %s "$LOG")" -gt 2000000 ]; then tail -n 2000 "$LOG" > "$LOG.tmp" && mv "$LOG.tmp" "$LOG"; fi

sync_one() {
  local name="$1" repo="$2" new_base="$3"
  local src="$BASE/repos/$name" stage="$BASE/stage/$name" dest="$BASE/www/$name" state="$BASE/state/$name.commit"
  if [ ! -d "$src/.git" ]; then
    log "$name: initial shallow clone"
    git clone --depth 1 --quiet "https://github.com/aihubos/$repo.git" "$src"
  fi
  git -C "$src" fetch --depth 1 --quiet origin main
  local new old
  new=$(git -C "$src" rev-parse --verify -q 'FETCH_HEAD^{commit}')
  old=$(cat "$state" 2>/dev/null || true)
  if [ "$FULL" = 0 ] && [ -n "$old" ] && [ "$old" = "$new" ] && [ -d "$dest" ]; then return 0; fi
  git -C "$src" reset --hard --quiet "$new"
  mkdir -p "$stage" "$dest"
  rsync -a --delete --delete-excluded --exclude='.*' --exclude='/README.md' "$src/" "$stage/"
  grep -rIlE "aihubos\.github\.io/$repo|lounge\.ai-hub-os\.com/\"" "$stage" 2>/dev/null | while IFS= read -r f; do
    case "$f" in *.html|*.js|*.css|*.json|*.xml|*.txt|*.svg) ;; *) continue ;; esac
    perl -0pi -e '
      s{https://aihubos\.github\.io/'"$repo"'/}{'"$new_base"'}g;
      s{https://aihubos\.github\.io/'"$repo"'(?![A-Za-z0-9_./-])}{'"$new_base"'}g;
      s{href="https://lounge\.ai-hub-os\.com/"}{href="/lounge/"}g;
    ' "$f"
  done
  # copy into the served folder; --delay-updates keeps half-written files out of view
  rsync -a --delete --delay-updates "$stage/" "$dest/"
  echo "$new" > "$state"
  log "$name: synced $repo $new"
}

sync_one batch1 builderslab-batch1 "https://aibuilderslab.kr/curriculum/"
sync_one batch2 builderslab-batch2 "https://aibuilderslab.kr/curriculum/cohort2/"
sync_one batch3 builderslab-batch3 "https://aibuilderslab.kr/curriculum/cohort3/"
sync_one batch4 builderslab-batch4 "https://aibuilderslab.kr/curriculum/cohort4/"
