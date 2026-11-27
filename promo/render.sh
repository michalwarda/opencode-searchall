#!/bin/sh
# Renders the promo videos and the README images.
#
#   promo/render.sh            # everything
#   promo/render.sh launch     # only cuts whose name contains "launch"
#
# Needs macOS with OpenCode Desktop installed (its stylesheet is read from the app), plus bun, node, ffmpeg and
# Google Chrome. Output goes to promo/out and assets/.
set -e

HERE=$(cd "$(dirname "$0")" && pwd)
ROOT=$(cd "$HERE/.." && pwd)
WORK="$HERE/.work"
ONLY="${1:-}"
export PORT="${PORT:-4517}"

cd "$ROOT"
mkdir -p "$WORK" "$HERE/out" "$ROOT/assets"

[ -f "$HERE/stage/public/app/assets/main.css" ] || bun promo/extract-app-assets.ts
bunx vite build -c promo/stage/vite.config.ts >/dev/null
bun test/fixture.ts "$WORK/demo.db" >/dev/null
rm -f "$WORK"/demo.index.db*

SOURCE="$WORK/demo.db" INDEX="$WORK/demo.index.db" bun promo/serve.ts >"$WORK/serve.log" 2>&1 &
SERVER=$!
trap 'kill $SERVER 2>/dev/null' EXIT
for _ in 1 2 3 4 5 6 7 8 9 10; do
  curl -s -o /dev/null "http://127.0.0.1:$PORT/" && break
  sleep 0.5
done

# cut  format  output
render() {
  case "$1-$2" in *"$ONLY"*) ;; *) return 0 ;; esac
  frames="$WORK/frames-$1-$2"
  node promo/record.mjs "$1" "$2" "$frames"
  ffmpeg -y -loglevel error -framerate 30 -i "$frames/f%05d.jpg" \
    -c:v libx264 -preset slow -crf 16 -pix_fmt yuv420p \
    -color_primaries bt709 -color_trc bt709 -colorspace bt709 -movflags +faststart -an "$3"
}

render launch 16x9 "$HERE/out/launch-16x9.mp4"
render launch 4x5 "$HERE/out/launch-4x5.mp4"
render loop 16x9 "$HERE/out/loop-16x9.mp4"

# The README's hero is the loop as a GIF; its screenshot is the frame where the result is on screen.
if [ -f "$HERE/out/loop-16x9.mp4" ]; then
  ffmpeg -y -loglevel error -i "$HERE/out/loop-16x9.mp4" \
    -vf "fps=12,scale=900:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=128:stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=5:diff_mode=rectangle" \
    "$ROOT/assets/demo.gif"
  ffmpeg -y -loglevel error -ss 2.9 -i "$HERE/out/loop-16x9.mp4" -frames:v 1 "$ROOT/assets/search.png"
fi

ls -lh "$HERE/out" "$ROOT/assets" | awk 'NF > 8 { print $5, $9 }'
