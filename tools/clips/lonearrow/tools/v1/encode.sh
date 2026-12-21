#!/bin/sh
# Encodes frames/ (1520 x 440, 30 fps) to lonearrow.webm and lonearrow.mp4, and
# poster.png (frame 0, lossless). CRF can be given: CRF=12 sh tools/encode.sh
set -e
cd "$(dirname "$0")/.."
CRF=${CRF:-14}
WCRF=${WCRF:-$CRF}
ffmpeg -loglevel error -y -framerate 30 -i frames/%04d.png -c:v libvpx-vp9 -pix_fmt yuv420p -vf "scale=out_color_matrix=bt709:flags=neighbor" \
  -crf "$WCRF" -b:v 0 -deadline good -cpu-used 1 -row-mt 1 -tile-columns 2 \
  -colorspace bt709 -color_primaries bt709 -color_trc bt709 -color_range tv -an lonearrow.webm
ffmpeg -loglevel error -y -framerate 30 -i frames/%04d.png -c:v libx264 -preset veryslow -tune animation \
  -crf "$CRF" -pix_fmt yuv420p -vf "scale=out_color_matrix=bt709:flags=neighbor" \
  -colorspace bt709 -color_primaries bt709 -color_trc bt709 -color_range tv -movflags +faststart -an lonearrow.mp4
cp frames/0000.png poster.png
ls -l lonearrow.webm lonearrow.mp4 poster.png
