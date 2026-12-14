#!/bin/bash
# Refresh TVA generation data and publish to GitHub Pages (deploy-from-branch).
# Commits when the schedule changes, or when the published snapshot is >= 90 min old
# so the site's freshness stamp never goes stale.
set -u
R="$(cd "$(dirname "$0")/.." && pwd)"
export GIT_ASKPASS=/home/thinx-003/.config/soho-watauga/askpass.sh GIT_TERMINAL_PROMPT=0
git -C "$R" pull -q --ff-only origin main || exit 1
python3 "$R/scripts/fetch_generation.py" >/dev/null || { echo "TVA fetch failed"; exit 1; }
changed=0
git -C "$R" diff --quiet -- data/schedule-signature.txt || changed=1
last=$(git -C "$R" log -1 --format=%ct -- data/generation.json 2>/dev/null || echo 0)
age=$(( $(date +%s) - ${last:-0} ))
if [ $changed -eq 1 ] || [ $age -ge 5000 ] || [ "${FORCE:-0}" = 1 ]; then
  git -C "$R" add data/generation.json data/schedule-signature.txt assets/generation.js
  git -C "$R" -c user.name="soho-watauga-bot" -c user.email="soho-watauga-bot@users.noreply.github.com" \
    commit -q -m "Update TVA generation snapshot$([ $changed -eq 1 ] && echo ' (schedule changed)')

Human-Curated, AI-Enabled (HCAE)" && git -C "$R" push -q origin main && echo "published (changed=$changed age=${age}s)"
else
  git -C "$R" checkout -q -- data/generation.json assets/generation.js
  echo "no change (age=${age}s)"
fi
