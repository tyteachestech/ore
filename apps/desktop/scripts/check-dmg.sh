#!/bin/sh
# Check exactly what would be downloaded. No Finder window and no install.
set -eu
image=$1
app=$2
hdiutil verify "$image"
mount=$(mktemp -d "${TMPDIR:-/tmp}/ore-check.XXXXXX")
hdiutil attach -readonly -nobrowse -noautoopen -mountpoint "$mount" "$image"
trap 'hdiutil detach "$mount" && rmdir "$mount"' EXIT
copy="$mount/Ore.app"
test "$(readlink "$mount/Applications")" = /Applications
codesign --verify --deep --strict -R '=identifier "com.tylerpoelking.ore"' "$copy"
for executable in ore ore-cli; do
  cmp "$app/Contents/MacOS/$executable" "$copy/Contents/MacOS/$executable"
done
bun apps/desktop/scripts/check-bundle.ts "$copy"
