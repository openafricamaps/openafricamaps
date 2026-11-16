#!/bin/sh
# Serves the current OSRM dataset of one profile, and switches to a new one
# when the importer publishes it.
#
#   /data/<profile>/current            the version to serve (written last)
#   /data/<profile>/<version>/<profile>.osrm.*
#
# Every 15 s the script compares `current` with the version it serves; on a
# change it restarts osrm-routed on the new files (a few seconds without
# routing). Without data yet, it waits instead of crash-looping.
set -u

PROFILE="$1"
DIR="/data/$PROFILE"
PID=""
SERVED=""

stop() {
  if [ -n "$PID" ]; then
    kill "$PID" 2>/dev/null
    wait "$PID" 2>/dev/null
  fi
  PID=""
}
trap 'stop; exit 0' TERM INT

echo "osrm[$PROFILE]: waiting for $DIR/current"
while true; do
  VERSION=$(cat "$DIR/current" 2>/dev/null | tr -d '[:space:]')
  if [ -n "$VERSION" ] && [ "$VERSION" != "$SERVED" ] \
     && [ -f "$DIR/$VERSION/$PROFILE.osrm.cell_metrics" ]; then
    stop
    echo "osrm[$PROFILE]: serving version $VERSION"
    osrm-routed --algorithm mld --port 5000 "$DIR/$VERSION/$PROFILE.osrm" &
    PID=$!
    SERVED="$VERSION"
  fi
  if [ -n "$PID" ] && ! kill -0 "$PID" 2>/dev/null; then
    echo "osrm[$PROFILE]: osrm-routed exited, restarting"
    PID=""
    SERVED=""
  fi
  sleep 15 &
  wait $!
done
