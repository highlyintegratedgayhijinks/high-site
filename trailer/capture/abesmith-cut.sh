#!/bin/sh
# Abe Smith's shot: four beats of the teaser's logo (the wordmark lighting
# up, rays and embers rising: teaser 10.4 to 12.0 s), then the gameplay
# capture (capture/abesmith.mjs) from 1.0 s, the beam going out and BURN.
#   sh trailer/capture/abesmith-cut.sh  -> out/captures/abesmith-cut.mp4 (in-point 0)
set -eu
here=$(cd "$(dirname "$0")" && pwd)
out="$here/../out/captures"
teaser="$HOME/Documents/PROJECTS/HIGHLY INTEGRATED GAY HIJINKS/ABE SMITH/TEASER/abe_smith_teaser_high.mp4"
ffmpeg -loglevel error -y -ss 10.4 -t 1.6 -i "$teaser" -ss 1.0 -i "$out/abesmith.mp4" -filter_complex "
 [0:v]fps=30,scale=3840:2160:flags=lanczos,setsar=1,format=yuv420p,trim=end_frame=48,setpts=PTS-STARTPTS[a];
 [1:v]fps=30,scale=3840:2160,setsar=1,format=yuv420p,setpts=PTS-STARTPTS[b];
 [a][b]concat=n=2:v=1:a=0[v]" -map "[v]" -an -c:v libx264 -preset slow -crf 12 -pix_fmt yuv420p -movflags +faststart "$out/abesmith-cut.mp4"
ffprobe -v error -show_entries format=duration:stream=width,height -of compact "$out/abesmith-cut.mp4"
