#!/bin/sh
# Encodes out/frames-<S>x + out/audio.wav into the deliverables.
#   sh trailer/encode.sh 1   → out/high-trailer-draft.mp4 (1080p)
#   sh trailer/encode.sh 2   → out/high-trailer-2160p.mp4 and out/high-trailer-1080p.mp4
#   CUT=v2 sh trailer/encode.sh 2   → out/v2/high-trailer-v2-2160p.mp4 and -1080p.mp4
set -e
if [ "${CUT:-v1}" = v2 ]; then cd "$(dirname "$0")/out/v2"; T=-v2; else cd "$(dirname "$0")/out"; T=; fi
S=${1:-2}
enc() { # in-scale out-height file
  ffmpeg -loglevel error -y -framerate 30 -i frames-${S}x/%05d.jpg -i audio.wav \
    -vf "scale=-2:$2:flags=lanczos,format=yuv420p" -c:v libx264 -preset slow -crf $4 -profile:v high \
    -colorspace bt709 -color_primaries bt709 -color_trc bt709 \
    -c:a aac -b:a 320k -shortest -movflags +faststart "$3"
  ls -l "$3"
}
if [ "$S" = 1 ]; then enc 1 1080 high-trailer$T-draft.mp4 20; else enc 2 2160 high-trailer$T-2160p.mp4 16; enc 2 1080 high-trailer$T-1080p.mp4 17; fi
