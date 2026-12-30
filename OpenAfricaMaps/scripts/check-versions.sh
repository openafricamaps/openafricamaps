#!/usr/bin/env bash
# Fails when a package does not have the version of the release.
# A published version can never be replaced: better to stop before.
#   ./scripts/check-versions.sh 1.0.0
set -euo pipefail
cd "$(dirname "$0")/.."

wanted="${1:?Give the version, for example 1.0.0}"
status=0

check() {
  if [ "$2" = "$wanted" ]; then
    echo "ok     $1 $2"
  else
    echo "wrong  $1 ${2:-(none)}, expected $wanted"
    status=1
  fi
}

json_version() { sed -nE 's/^  "version": "([^"]+)".*/\1/p' "$1"; }

check service "$(json_version package.json)"
check sdks/sdk "$(json_version sdks/sdk/package.json)"
check sdks/react-native "$(json_version sdks/react-native/package.json)"
check sdks/flutter "$(sed -nE 's/^version: ([^[:space:]]+).*/\1/p' sdks/flutter/pubspec.yaml)"
check sdks/kotlin "$(sed -nE 's/^VERSION_NAME=([^[:space:]]+).*/\1/p' sdks/kotlin/gradle.properties)"
# Swift and Laravel have no version of their own: they take the one of the tag.

exit "$status"
