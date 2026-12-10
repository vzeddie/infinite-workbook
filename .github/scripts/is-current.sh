#!/usr/bin/env bash
set -euo pipefail

git fetch --quiet --tags origin main
if ! git merge-base --is-ancestor "$GITHUB_SHA" FETCH_HEAD; then
  echo 'This revision is outside the current main history.'
  exit 1
fi
if ! git diff --quiet "$GITHUB_SHA" FETCH_HEAD -- src tools test build.js package.json package-lock.json LICENSE.md release-notes .github; then
  echo 'Main contains newer game or release changes.'
  exit 1
fi
# A newer manually released commit may have an identical game tree.
while IFS= read -r tag; do
  if [[ "$tag" =~ ^v(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)$ ]] &&
      [[ "$(git rev-list -n 1 "$tag")" != "$GITHUB_SHA" ]]; then
    echo "This revision is superseded by $tag."
    exit 1
  fi
done < <(git tag --contains "$GITHUB_SHA")
