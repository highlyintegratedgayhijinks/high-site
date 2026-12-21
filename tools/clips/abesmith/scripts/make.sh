#!/bin/sh
# Rebuild the Abe Smith hover loop. Needs: the web build served on :5296
# (serve /tmp/layout-prop/clips/abesmith/src/web 5296), ffmpeg, the toolbox's playwright.
set -e
D=/tmp/layout-prop/clips/abesmith
export NODE_PATH=/Users/manfroze/htdocs/toolbox/node_modules
cd "$D"
node scripts/makeplan.cjs plan.json
rm -rf work/raw work/final
node scripts/capture.cjs 11 plan.json work/raw
node scripts/assemble.cjs work/raw work/final 15 15
ffmpeg -v error -y -framerate 30 -i work/final/g%04d.png -c:v libvpx-vp9 -pix_fmt yuv420p -crf 20 -b:v 0 -row-mt 1 -deadline good -cpu-used 1 -an abesmith.webm
ffmpeg -v error -y -framerate 30 -i work/final/g%04d.png -c:v libx264 -pix_fmt yuv420p -crf 14 -preset veryslow -tune animation -movflags +faststart -an abesmith.mp4
cp work/final/g0000.png poster.png
