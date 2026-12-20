#!/usr/bin/env bash
# Needs: python3, playwright-cli, ffmpeg (FFMPEG env var or ffmpeg-static under ~/.local).
# Env overrides: FPS, QUALITY, SCALE (1.28 renders 1200x800 at the art's native 1536x1024), PORT.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
FFMPEG="${FFMPEG:-$HOME/.local/lib/node_modules/ffmpeg-static/ffmpeg}"
PORT="${PORT:-8765}"
FPS="${FPS:-20}"
SCALE="${SCALE:-1.28}"
QUALITY="${QUALITY:-80}"
WORK="$(mktemp -d)"
SESSION="pft-record"

python3 -m http.server "$PORT" --bind 127.0.0.1 --directory "$ROOT/scene" >/dev/null 2>&1 &
SERVER=$!
cleanup() { kill "$SERVER" 2>/dev/null || true; playwright-cli -s="$SESSION" close >/dev/null 2>&1 || true; rm -rf "$WORK"; }
trap cleanup EXIT
sleep 1
kill -0 "$SERVER" 2>/dev/null || { echo "http server failed to start on port $PORT" >&2; exit 1; }
playwright-cli -s="$SESSION" open >/dev/null

render() {
  local mode="$1" theme="$2" seconds="$3" loops="$4" out="$5" job="$1-$2"
  mkdir -p "$WORK/$job"
  sed -e "s|__MODE__|$mode|" -e "s|__SECONDS__|$seconds|" -e "s|__FPS__|$FPS|" -e "s|__SCALE__|$SCALE|" \
      -e "s|__OUT__|$WORK/$job|" -e "s|__URL__|http://127.0.0.1:$PORT/index.html?theme=$theme|" \
      "$ROOT/scripts/record.js" > "$WORK/$job.js"
  local log
  log="$(playwright-cli -s="$SESSION" run-code --filename="$WORK/$job.js" 2>&1)" || { echo "$log" >&2; exit 1; }
  grep -qE "$mode: [0-9]+ frames" <<<"$log" || { echo "$log" >&2; echo "recording $mode failed" >&2; exit 1; }
  "$FFMPEG" -hide_banner -loglevel error -y -framerate "$FPS" -i "$WORK/$job/f%04d.png" \
    -c:v libwebp_anim -lossless 0 -q:v "$QUALITY" \
    -compression_level 6 -loop "$loops" "$out"
  echo "$(du -h "$out" | cut -f1) $out"
}

render wish light 10 0 "$ROOT/assets/wish.webp"
render wish dark 10 0 "$ROOT/assets/wish-dark.webp"
