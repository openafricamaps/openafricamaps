#!/bin/sh
# Serves the current OSRM dataset of one profile, and switches to a new one
# with pre-flight standby validation before swapping.
#
#   /data/<profile>/current            the version to serve (written last)
#   /data/<profile>/<version>/<profile>.osrm.*
#
# Before tearing down the active osrm-routed instance, the script boots the
# candidate version on a standby port (5010), and only swaps if the new dataset
# loads cleanly — avoiding outages from damaged builds.
set -u

PROFILE="$1"
DIR="/data/$PROFILE"
PID=""
SERVED=""

stop_pid() {
  local target="$1"
  if [ -n "$target" ]; then
    kill "$target" 2>/dev/null
    wait "$target" 2>/dev/null
  fi
}

cleanup() {
  stop_pid "$PID"
  PID=""
  exit 0
}
trap 'cleanup' TERM INT

# Waits for the port as long as the process lives: several countries can take
# minutes to load, and a damaged dataset makes osrm-routed exit at once.
probe_port() {
  local port="$1" pid="$2"
  local tries=0
  while [ "$tries" -lt 1800 ] && kill -0 "$pid" 2>/dev/null; do
    if bash -c "exec 3<>/dev/tcp/127.0.0.1/$port" 2>/dev/null; then
      return 0
    fi
    tries=$((tries + 1))
    sleep 1
  done
  return 1
}

echo "osrm[$PROFILE]: waiting for $DIR/current"
while true; do
  VERSION=$(cat "$DIR/current" 2>/dev/null | tr -d '[:space:]')
  case "$VERSION" in
    ""|*/*|*..*|*[!A-Za-z0-9._-]*)
      VERSION=""
      ;;
  esac
  if [ -n "$VERSION" ] && [ "$VERSION" != "$SERVED" ] \
     && [ -f "$DIR/$VERSION/$PROFILE.osrm.cell_metrics" ]; then
    DATASET="$DIR/$VERSION/$PROFILE.osrm"

    if [ -n "$PID" ]; then
      echo "osrm[$PROFILE]: verifying candidate version $VERSION on standby port 5010"
      osrm-routed --algorithm mld --port 5010 "$DATASET" &
      CANDIDATE_PID=$!
      if probe_port 5010 "$CANDIDATE_PID"; then
        stop_pid "$CANDIDATE_PID"
        stop_pid "$PID"
        echo "osrm[$PROFILE]: switching to verified version $VERSION"
        osrm-routed --algorithm mld --port 5000 "$DATASET" &
        PID=$!
        SERVED="$VERSION"
      else
        echo "osrm[$PROFILE]: candidate $VERSION failed health probe; keeping $SERVED" >&2
        stop_pid "$CANDIDATE_PID"
      fi
    else
      echo "osrm[$PROFILE]: serving version $VERSION"
      osrm-routed --algorithm mld --port 5000 "$DATASET" &
      PID=$!
      SERVED="$VERSION"
    fi
  fi

  if [ -n "$PID" ] && ! kill -0 "$PID" 2>/dev/null; then
    echo "osrm[$PROFILE]: osrm-routed exited, restarting"
    PID=""
    SERVED=""
  fi
  sleep 15 &
  wait $!
done
