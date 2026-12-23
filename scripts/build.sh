#!/usr/bin/env bash
# Needs: python3, playwright-cli, ffmpeg (FFMPEG env var or ffmpeg-static under ~/.local).
# Usage: build.sh [all|animations|panels]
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

python3 -m http.server "$PORT" --bind 127.0.0.1 --directory "$ROOT" >/dev/null 2>&1 &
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
      -e "s|__OUT__|$WORK/$job|" -e "s|__URL__|http://127.0.0.1:$PORT/scene/index.html?theme=$theme|" \
      "$ROOT/scripts/record.js" > "$WORK/$job.js"
  local log
  log="$(playwright-cli -s="$SESSION" run-code --filename="$WORK/$job.js" 2>&1)" || { echo "$log" >&2; exit 1; }
  grep -qE "$mode: [0-9]+ frames" <<<"$log" || { echo "$log" >&2; echo "recording $mode failed" >&2; exit 1; }
  "$FFMPEG" -hide_banner -loglevel error -y -framerate "$FPS" -i "$WORK/$job/f%04d.png" \
    -c:v libwebp_anim -lossless 0 -q:v "$QUALITY" \
    -compression_level 6 -loop "$loops" "$out"
  echo "$(du -h "$out" | cut -f1) $out"
}

panels() {
  mkdir -p "$WORK/panels" "$ROOT/assets/panels"
  sed -e "s|__BASE__|http://127.0.0.1:$PORT|" -e "s|__OUT__|$WORK/panels|" "$ROOT/scripts/panels.js" > "$WORK/panels.js"
  local log
  log="$(playwright-cli -s="$SESSION" run-code --filename="$WORK/panels.js" 2>&1)" || { echo "$log" >&2; exit 1; }
  grep -q "panels: 6" <<<"$log" || { echo "$log" >&2; echo "rendering panels failed" >&2; exit 1; }
  for name in story story-m talents talents-m constellation constellation-m; do
    "$FFMPEG" -hide_banner -loglevel error -y -i "$WORK/panels/$name.png" -c:v libwebp -q:v 88 "$ROOT/assets/panels/$name.webp"
    echo "$(du -h "$ROOT/assets/panels/$name.webp" | cut -f1) $ROOT/assets/panels/$name.webp"
  done
}

case "${1:-all}" in
  animations) render wish light 10 0 "$ROOT/assets/wish.webp"; render wish dark 10 0 "$ROOT/assets/wish-dark.webp" ;;
  panels) panels ;;
  all) render wish light 10 0 "$ROOT/assets/wish.webp"; render wish dark 10 0 "$ROOT/assets/wish-dark.webp"; panels ;;
  *) echo "usage: $0 [all|animations|panels]" >&2; exit 2 ;;
esac
