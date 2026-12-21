#!/bin/sh
# Encodes frames/ (1520 x 440, 30 fps) to $NAME.webm and $NAME.mp4 (NAME=lonearrow-v3 by default), and
# the poster (frame 0, lossless; POSTER=poster-v3.png). CRF=14 (both), WCRF= (the webm alone)
set -e
cd "$(dirname "$0")/.."
NAME=${NAME:-lonearrow-v3}
CRF=${CRF:-14}
WCRF=${WCRF:-$CRF}
ffmpeg -loglevel error -y -framerate 30 -i frames/%04d.png -c:v libvpx-vp9 -pix_fmt yuv420p -vf "scale=out_color_matrix=bt709:flags=neighbor" \
  -crf "$WCRF" -b:v 0 -deadline good -cpu-used 1 -row-mt 1 -tile-columns 2 \
  -colorspace bt709 -color_primaries bt709 -color_trc bt709 -color_range tv -an $NAME.webm
ffmpeg -loglevel error -y -framerate 30 -i frames/%04d.png -c:v libx264 -preset veryslow -tune animation \
  -crf "$CRF" -pix_fmt yuv420p -vf "scale=out_color_matrix=bt709:flags=neighbor" \
  -colorspace bt709 -color_primaries bt709 -color_trc bt709 -color_range tv -movflags +faststart -an $NAME.mp4
cp frames/0000.png "${POSTER:-poster-v3.png}"
ls -l $NAME.webm $NAME.mp4 "${POSTER:-poster-v3.png}"
