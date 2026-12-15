#!/usr/bin/env bash
# Rebuild the storefront's WebP textures after running rig.py in beauty and layers modes.
set -euo pipefail
cd "$(dirname "$0")"
out=../project/public/rig
mkdir -p "$out"
src=${RIG_OUT:-/tmp/rig}
convert "$src/beauty.png" -resize 992x -strip -quality 85 "$out/assembled.webp"
convert "$src/beauty.png" -resize 660x -strip -quality 85 "$out/compact.webp"
file=../project/src/components/rigBounds.json
bounds=$(mktemp)
trap 'rm -f "$bounds"' EXIT
echo '{' > "$bounds"
sep=''
for layer in frame board ram0 ram1 cooler gpu roof intake glass; do
  read -r w h x y <<<"$(convert "$src/$layer.png" -alpha extract -format '%@' info: | tr 'x+' '  ')"
  [[ $layer == glass ]] || convert "$src/$layer.png" -crop "${w}x${h}+${x}+${y}" +repage -resize 82% -strip -quality 84 -define webp:alpha-quality=80 "$out/$layer.webp"
  printf '%b  "%s": [%d, %d, %d, %d]' "$sep" "$layer" "$x" "$y" "$w" "$h" >> "$bounds"
  sep=',\n'
done
printf '\n}\n' >> "$bounds"
cp "$bounds" "$file"
