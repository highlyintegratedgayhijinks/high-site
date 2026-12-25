#!/bin/sh
# Mind Valley: the real app (iPhone build running on this Mac,
# /Applications/MindValley2.app), filmed by capture/mindvalley-film.py on a
# demo credential ("Blue Fox", bluefox.example, deleted afterwards). The take
# is the "Choose a memorable variant" screen at Low (5-6 letters, so no word
# wraps) with Next variant pressed every 0.45 s:
#   inlace, froze 0.67, opted 1.03, ursid 1.43, taunt 1.80, yorkie 2.17 (take time)
# The take is cut at 2.5 s, before the next word ("bakra", 2.53), and that frame holds, so
# the end grid (which runs ~7.6 s past the in-point) never shows more.
# Composite: title bar cropped, screen masked to a rounded outline, scaled
# 1.85x and centred on the soft backdrop, 3840 x 2160, 30 fps.
#   python3 capture/mindvalley-film.py out/captures/raw/mindvalley-take.mov  (drives the GUI!)
#   sh trailer/capture/mindvalley-app.sh [take.mov]
# -> trailer/out/captures/mindvalley.mp4 and mindvalley-preview.mp4. In-point 0.1.
set -eu
here=$(cd "$(dirname "$0")" && pwd)
out="$here/../out/captures"
src=${1:-"$out/raw/mindvalley-take.mov"}
work=/tmp/high-trailer/mv
mkdir -p "$work"
[ -f "$src" ] || { echo "no source: $src" >&2; exit 1; }
CUT=2.5 HOLD=5.9 DUR=8.4
TB=64 SW=576 SH=1026          # Retina pixels: title bar, then the phone screen
S=1.85 R=124                   # scale, corner radius after scaling
pw=1066 ph=1898
x0=$(( (3840 - pw) / 2 )) y0=$(( (2160 - ph) / 2 ))
magick -size ${pw}x${ph} xc:black -fill white -draw "roundrectangle 1,1 $((pw-2)),$((ph-2)) $R $R" "$work/mask-app.png"
bg="gradients=s=3840x2160:c0=0xf1ecfb:c1=0xfbe6f2:c2=0xe4eefb:x0=0:y0=0:x1=3840:y1=2160:nb_colors=3:speed=0:d=$DUR,format=rgba"
ffmpeg -loglevel error -y -i "$src" -loop 1 -i "$work/mask-app.png" -f lavfi -i "$bg" -filter_complex "
 [0:v]trim=end=$CUT,setpts=PTS-STARTPTS,fps=30,tpad=stop_mode=clone:stop_duration=$HOLD,crop=$SW:$SH:0:$TB,scale=$pw:$ph:flags=lanczos,format=rgba[c];
 [1:v]format=gray[m];[c][m]alphamerge,split[p][q];
 [q]geq=r=0:g=0:b=0:a='0.30*alpha(X,Y)',pad=iw+240:ih+240:120:120:color=black@0,boxblur=60:2[sh];
 [2:v][sh]overlay=$((x0-120)):$((y0-120+36)):shortest=1[b];[b][p]overlay=$x0:$y0,format=yuv420p[v]" \
 -map "[v]" -t $DUR -an -c:v libx264 -preset slow -crf 12 -pix_fmt yuv420p -color_range tv -movflags +faststart "$out/mindvalley.mp4"
ffmpeg -loglevel error -y -i "$out/mindvalley.mp4" -an -c:v libx264 -preset medium -crf 20 -vf scale=1920:-2 -pix_fmt yuv420p -movflags +faststart "$out/mindvalley-preview.mp4"
ffprobe -v error -show_entries format=duration:stream=width,height -of compact "$out/mindvalley.mp4"
