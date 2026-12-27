#!/usr/bin/env bash
# Les applications contre un vrai serveur, sur une base à part remplie à neuf.
#   scripts/live.sh android [dossier des images] [filtre de tests]
#   scripts/live.sh ios
# Demande : docker compose up -d db, OpenAfricaMaps joignable, et le SDK Android ou Swift 6.2 (à défaut, Docker).
set -euo pipefail
cd "$(dirname "$0")/.."

side=${1:?android ou ios}
shots=${2:-android/app/build/shots}
filter=${3:-*LiveJourneyTest*}
export DATABASE_URL=${E2E_DATABASE_URL:-jdbc:postgresql://127.0.0.1:5545/oam_estate_e2e}
export PORT=4510 FILES_DIR=build/e2e-files SMS_MODE=screen
export MSYS_NO_PATHCONV=1

(cd server && sh ./gradlew installDist -q --console=plain)
cd server
java -Xmx300m -cp 'build/install/oam-estate-server/lib/*' org.openafricamaps.estate.MainKt demo --fresh
java -Xmx300m -cp 'build/install/oam-estate-server/lib/*' org.openafricamaps.estate.MainKt &
server=$!
trap 'kill $server' EXIT
for _ in $(seq 60); do curl -fs -o /dev/null http://127.0.0.1:$PORT/health && break; sleep 0.5; done

case $side in
  android)
    cd ../android
    sh ./gradlew :app:testDebugUnitTest --console=plain --tests "$filter" --rerun -Plive=http://127.0.0.1:$PORT -Pshots="$shots" ;;
  ios)
    cd ../ios/EstateKit
    if command -v swift >/dev/null; then
      ESTATE_LIVE=http://127.0.0.1:$PORT swift test
    else
      # Windows : Docker veut un chemin comme C:/…
      root=$(cd ../.. && (pwd -W 2>/dev/null || pwd))
      docker run --rm --add-host host.docker.internal:host-gateway -e ESTATE_LIVE=http://host.docker.internal:$PORT \
        -v "$root:/src" -v oam-estate-swift:/build -w /src/ios/EstateKit swift:latest swift test --build-path /build
    fi ;;
  *) echo "android ou ios" >&2; exit 2 ;;
esac
