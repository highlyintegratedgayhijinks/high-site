#!/bin/sh
# Encodes work/loop.mkv (from composite.mjs) to the deliverables.
set -e
cd "$(dirname "$0")"
ffmpeg -loglevel error -y -i work/loop.mkv -c:v libvpx-vp9 -pix_fmt yuv420p -crf 22 -b:v 0 -row-mt 1 -deadline good -cpu-used 1 -g 240 -an -pass 1 -passlogfile work/vp9 -f null /dev/null
ffmpeg -loglevel error -y -i work/loop.mkv -c:v libvpx-vp9 -pix_fmt yuv420p -crf 22 -b:v 0 -row-mt 1 -deadline good -cpu-used 1 -g 240 -an -pass 2 -passlogfile work/vp9 voidjunker.webm
ffmpeg -loglevel error -y -i work/loop.mkv -c:v libx264 -preset slower -crf 21 -pix_fmt yuv420p -g 240 -profile:v high -movflags +faststart -an voidjunker.mp4
ffmpeg -loglevel error -y -i work/loop.mkv -frames:v 1 poster.png
rm -f work/vp9*
