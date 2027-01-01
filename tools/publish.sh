#!/bin/sh
# Builds the app and puts the result on the gh-pages branch. Phones pick it up from Settings > Check for a new version.
set -e
cd "$(dirname "$0")/.."
npm test && npm run build
touch dist/.nojekyll
export GIT_INDEX_FILE="$(mktemp -u)"
git --work-tree=dist add -A -f .
tree=$(git write-tree)
git fetch -q origin gh-pages 2>/dev/null && parent="-p $(git rev-parse FETCH_HEAD)" || parent=""
commit=$(git commit-tree $tree $parent -m "${1:-Publish the app}")
git push origin "$commit:refs/heads/gh-pages"
rm -f "$GIT_INDEX_FILE"
