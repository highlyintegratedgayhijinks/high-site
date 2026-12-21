#!/bin/sh
# Rebuild everything: assets, checks, recording. Run from anywhere.
set -e
cd "$(dirname "$0")/.."
BELT=/Users/manfroze/htdocs/high/public/img/shipshape/belt@2x.png
FEAT="/Users/manfroze/Documents/PROJECTS/HIGHLY INTEGRATED GAY HIJINKS/SHIP SHAPE/Catalog/Website, feature size.png"
export NODE_PATH=/Users/manfroze/htdocs/toolbox/node_modules
mkdir -p assets site checks
cp /Users/manfroze/htdocs/high/public/img/shipshape/photo-wall.jpg /Users/manfroze/htdocs/high/public/img/shipshape/photo-wall@2x.jpg \
   /Users/manfroze/htdocs/high/public/img/shipshape/sign.png /Users/manfroze/htdocs/high/public/img/shipshape/sign@2x.png \
   /Users/manfroze/htdocs/high/public/img/shipshape/belt.png "$BELT" site/
node scripts/belt.js "$BELT" assets > assets/belt.json
node scripts/shapes.js "$BELT" "$FEAT" assets
node scripts/still.js .
node scripts/check.js checks
F=$(mktemp -d)
node scripts/record.js "$F" 24
ffmpeg -v error -y -framerate 24 -i "$F/f%04d.png" -c:v libvpx-vp9 -b:v 0 -crf 30 -pix_fmt yuv420p -an recording-525.webm
magick "$F/f0000.png" "$F/f0038.png" "$F/f0077.png" "$F/f0115.png" "$F/f0153.png" "$F/f0191.png" "$F/f0230.png" "$F/f0268.png" \
  -crop 400x440+620+0 +repage -bordercolor white -border 2 +append frame-strip.png
rm -rf "$F"
