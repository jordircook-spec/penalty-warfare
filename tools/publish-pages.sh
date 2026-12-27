#!/usr/bin/env bash
# Puts the built web game (dist/) on the gh-pages branch, which GitHub Pages serves as the game's playable link.
# From the repository root:  npm run build && tools/publish-pages.sh && git push origin gh-pages
# An optional first argument is used as the commit message.
set -euo pipefail
[ -f dist/index.html ] || { echo "dist/ is missing: run npm run build first" >&2; exit 1; }
touch dist/.nojekyll   # tells GitHub Pages to serve the files as they are (no Jekyll)
if git remote get-url origin >/dev/null 2>&1; then
  git fetch -q --no-tags origin +refs/heads/gh-pages:refs/remotes/origin/gh-pages 2>/dev/null || true
fi
parent=$(git rev-parse -q --verify refs/remotes/origin/gh-pages || git rev-parse -q --verify refs/heads/gh-pages || true)
index="$(git rev-parse --absolute-git-dir)/gh-pages-index"
rm -f "$index"
GIT_INDEX_FILE="$index" git --work-tree=dist add -A .
tree=$(GIT_INDEX_FILE="$index" git write-tree)
rm -f "$index"
message=${1:-"Web game built from $(git rev-parse --short HEAD)"}
commit=$(git commit-tree "$tree" ${parent:+-p "$parent"} -m "$message")
git update-ref refs/heads/gh-pages "$commit"
echo "gh-pages now holds the game built from $(git rev-parse --short HEAD) ($(git ls-tree -r --name-only gh-pages | wc -l) files). Publish it with: git push origin gh-pages"
