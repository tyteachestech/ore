#!/usr/bin/env bash
# Puts Playwright's WebKit into a cloud container, for `bun run e2e` there. Run once per container, from the repo:
#   bash apps/desktop/scripts/cloud-webkit.sh
# The container's image carries Chromium only, so threads thought WebKit couldn't run in the cloud and judged
# Mac-only bugs in Chromium, or waited on CI to see them (2026-12-21, 2026-12-22). These steps lived in a memory note.
set -euo pipefail
repo="$(cd "$(dirname "$0")/../../.." && pwd)"
dest=/tmp/pwwk
# The repo's own Playwright, so the browser build matches the one the journeys drive.
(cd /tmp && PLAYWRIGHT_BROWSERS_PATH="$dest" "$repo/node_modules/.bin/playwright" install webkit)
sudo apt-get update -qq
sudo apt-get install -y -qq libgtk-4-1 libgraphene-1.0-0 libevent-2.1-7 libgstreamer-gl1.0-0 libgstreamer-plugins-bad1.0-0 \
  libavif16 libwayland-server0 libmanette-0.2-0 libenchant-2-2 libsecret-1-0 libgles2 >/dev/null
for build in "$dest"/webkit-*; do
  [ -e "/opt/pw-browsers/$(basename "$build")" ] || ln -s "$build" /opt/pw-browsers/
done
node -e "require('$repo/node_modules/playwright').webkit.launch().then(b => b.close()).then(() => console.log('WebKit runs.'))"
