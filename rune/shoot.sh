#!/bin/sh
# Renders the Rune palette in the real app, headlessly, against the demo database: no window opens, and the app
# talks to no OpenCode server. Writes PNGs to rune/.shots (not committed) and the README's assets/rune.png.
#
#   rune/shoot.sh
#
# Needs macOS with OpenCode (Rune) installed, and bun.
set -e

HERE=$(cd "$(dirname "$0")" && pwd)
ROOT=$(cd "$HERE/.." && pwd)
APP="${RUNE_APP:-/Applications/OpenCode (Rune).app/Contents/MacOS/opencode-desktop}"
OUT="$HERE/.shots"
PORT="${PORT:-4519}"
mkdir -p "$OUT"
cd "$ROOT"

bun test/fixture.ts "$OUT/demo.db" >/dev/null
rm -f "$OUT"/demo.index.db*
SOURCE="$OUT/demo.db" INDEX="$OUT/demo.index.db" PORT="$PORT" bun promo/serve.ts >"$OUT/serve.log" 2>&1 &
SERVER=$!
trap 'kill $SERVER 2>/dev/null' EXIT
for _ in 1 2 3 4 5 6 7 8 9 10; do
  curl -s -o /dev/null -X POST "http://127.0.0.1:$PORT/rpc/search" -d '{"query":""}' && break
  sleep 0.5
done

# name  seconds  theme  events
shoot() {
  printf '{"events":[{"t":0.3,"type":"key","name":"f","cmd":true,"alt":true}%s]}' "$4" >"$OUT/$1.json"
  "$APP" --plugin-dir "$HERE" --searchall-endpoint "http://127.0.0.1:$PORT/rpc" \
    --script "$OUT/$1.json" --realtime --snap "$OUT/$1.png" --size 1280x800 --at "$2" --theme "$3" >/dev/null 2>&1
  echo "$OUT/$1.png"
}

TYPE=',{"t":0.8,"type":"type","text":"lock timeout migration","every":0.02}'
shoot results 3.2 dark "$TYPE"
shoot results-light 3.2 light "$TYPE"
shoot navigate 4.0 dark "$TYPE"',{"t":2.4,"type":"key","name":"Down"},{"t":2.7,"type":"key","name":"Down"}'
shoot empty 1.6 dark ''
shoot none 3.0 dark ',{"t":0.8,"type":"type","text":"zzqqxxnotthere","every":0.02}'

cp "$OUT/results.png" "$ROOT/assets/rune.png"
echo "$ROOT/assets/rune.png"