#!/usr/bin/env bash
# Puts the built game (dist/) on the gh-pages branch, which GitHub Pages serves as the play link.
#   npm run build && tools/publish-pages.sh && git push origin gh-pages
set -euo pipefail
[ -f dist/index.html ] || { echo "dist/ is missing: run npm run build first" >&2; exit 1; }
[ "$(git rev-parse --show-toplevel)" = "$PWD" ] || { echo "Run this from the top of the game's own repository." >&2; exit 1; }
touch dist/.nojekyll
if [ -f promo/mythara-trailer-phone.mp4 ] && [ -f promo/mythara-trailer-pc.mp4 ]; then   # the page that plays the trailers
  mkdir -p dist/trailer
  cp tools/trailer/watch.html dist/trailer/index.html
  cp promo/mythara-trailer-*.mp4 dist/trailer/
  cp docs/readme/trailer-phone.jpg dist/trailer/phone.jpg; cp docs/readme/trailer-pc.jpg dist/trailer/pc.jpg
fi
if git remote get-url origin >/dev/null 2>&1; then
  git fetch -q --no-tags origin +refs/heads/gh-pages:refs/remotes/origin/gh-pages 2>/dev/null || true
fi
parent=$(git rev-parse -q --verify refs/remotes/origin/gh-pages || git rev-parse -q --verify refs/heads/gh-pages || true)
index="$(git rev-parse --absolute-git-dir)/gh-pages-index"; rm -f "$index"
GIT_INDEX_FILE="$index" git --work-tree=dist add -f -A .
tree=$(GIT_INDEX_FILE="$index" git write-tree); rm -f "$index"
commit=$(git commit-tree "$tree" ${parent:+-p "$parent"} -m "${1:-Game built from $(git rev-parse --short HEAD)}")
git update-ref refs/heads/gh-pages "$commit"
echo "gh-pages holds the game built from $(git rev-parse --short HEAD). Publish it with: git push origin gh-pages"
