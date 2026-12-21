#!/bin/sh
# Builds the loop from dn-capture.mjs's frames (work/walk): the 2560x1440 shots
# cut exactly as the still was (crop 2560x563+0+500, resize to 2000x440), the
# walk's first 8 s as they are, and its last second crossfaded into the second
# of standing that came before frame 0, so the end flows into the start.
# 270 frames = 9.0 s at 30 fps. Then the deliverables.
set -e
cd "$(dirname "$0")"
CUT="crop=2560:563:0:500,scale=2000:440:flags=lanczos,format=gbrp"
ffmpeg -loglevel error -y -framerate 30 -start_number 0 -i work/walk/%04d.png -framerate 30 -i work/walk/pre-%04d.png -filter_complex "
[0]$CUT,split[a][b];
[a]trim=start_frame=0:end_frame=240,setpts=PTS-STARTPTS[head];
[b]trim=start_frame=240:end_frame=270,setpts=PTS-STARTPTS[tail];
[1]$CUT,trim=start_frame=0:end_frame=30,setpts=PTS-STARTPTS[pre];
[tail][pre]xfade=transition=fade:duration=1:offset=0,trim=end_frame=30[mix];
[head][mix]concat=n=2:v=1[out]" -map "[out]" -c:v ffv1 -pix_fmt bgr0 work/loop.mkv
ffmpeg -loglevel error -y -i work/loop.mkv -c:v libvpx-vp9 -pix_fmt yuv420p -crf 34 -b:v 0 -row-mt 1 -deadline good -cpu-used 1 -g 270 -an -pass 1 -passlogfile work/vp9 -f null /dev/null
ffmpeg -loglevel error -y -i work/loop.mkv -c:v libvpx-vp9 -pix_fmt yuv420p -crf 34 -b:v 0 -row-mt 1 -deadline good -cpu-used 1 -g 270 -an -pass 2 -passlogfile work/vp9 dejanuit.webm
ffmpeg -loglevel error -y -i work/loop.mkv -c:v libx264 -preset slower -crf 25 -pix_fmt yuv420p -g 270 -profile:v high -movflags +faststart -an dejanuit.mp4
ffmpeg -loglevel error -y -i work/loop.mkv -frames:v 1 poster.png
rm -f work/vp9*
ls -l dejanuit.webm dejanuit.mp4 poster.png
