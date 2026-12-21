#!/bin/sh
# The Quattro hover clip, start to finish: layers from the quattro repo's art
# code through pdpreview, the 240 frames composed at 500 x 220 (one pixel a
# game pixel), then doubled nearest-neighbour to 1000 x 440 and encoded.
set -e
cd "$(dirname "$0")/.."
mkdir -p scratch
node tools/layers.mjs
node tools/frames.mjs --raw scratch/frames.rgb
IN="-f rawvideo -pix_fmt rgb24 -s 500x220 -r 30 -i scratch/frames.rgb"
VF="scale=1000:440:flags=neighbor+full_chroma_inp+full_chroma_int:out_color_matrix=bt709:out_range=tv,format=yuv420p"
TAGS="-colorspace bt709 -color_primaries bt709 -color_trc bt709 -color_range tv"
ffmpeg -v error -y $IN -vf "$VF" -c:v libvpx-vp9 -crf 8 -b:v 0 -row-mt 1 -deadline good -cpu-used 1 -g 240 -an $TAGS quattro.webm
ffmpeg -v error -y $IN -vf "$VF" -c:v libx264 -preset veryslow -crf 8 -tune animation -g 240 -an -movflags +faststart $TAGS quattro.mp4
# the poster: frame 0, exactly (it is also pixel-identical to the card's still)
ffmpeg -v error -y $IN -vf "select=eq(n\,0),scale=1000:440:flags=neighbor" -frames:v 1 poster.png
rm -f scratch/frames.rgb
ls -la quattro.webm quattro.mp4 poster.png
