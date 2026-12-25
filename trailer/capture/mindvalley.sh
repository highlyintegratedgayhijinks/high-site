#!/bin/sh
# Mind Valley: the app itself, as the studio's promo film shows it. The
# promo (landscape cut, 1920 x 1080, 30 fps) is marketing slides with the app
# running on an iPhone beside them; this lifts out just the phones, three of
# its screens at once, each playing:
#   - a saved credential ("gossamer", its proposed new composition), from
#     4.6 s, where the phone drifts right at 64 px/s: the crop follows it
#   - choosing a memorable word variant ("wanters"), from 9.1 s (after the promo's crossfade); at 10.85 s a
#     marketing card flies over the phone, so its last clean frame holds
#   - customising a card's appearance (symbol, colour, taps), from 16.8 s
# Each phone is masked to its rounded outline and set side by side on a soft
# backdrop. No iPhone build or source exists to film instead (measured: the
# phone is 484 x 1030 at y 18).
#   sh trailer/capture/mindvalley.sh [source.mp4]
# -> trailer/out/captures/mindvalley.mp4 and mindvalley-preview.mp4
set -eu
here=$(cd "$(dirname "$0")" && pwd)
src=${1:-"$HOME/Downloads/MindValley-v2-en-landscape.mp4"}
out="$here/../out/captures"
work=/tmp/high-trailer/mv
mkdir -p "$out" "$work"
[ -f "$src" ] || { echo "no source: $src" >&2; exit 1; }
DUR=2.8
# the phone in the promo's frame: x by section, then y, w, h (source pixels)
PY=19 PW=482 PH=1028 R=60
# its rounded outline, as an alpha mask
magick -size ${PW}x${PH} xc:black -fill white -draw "roundrectangle 1,1 $((PW-2)),$((PH-2)) $R $R" "$work/mask.png"
S=0.84                       # phones at 84%: 410 x 875 in the 1920 x 1080 frame
pw=$(printf '%.0f' "$(echo "$PW*$S" | bc)"); ph=$(printf '%.0f' "$(echo "$PH*$S" | bc)")
gap=92; x0=$(( (1920 - 3*pw - 2*gap) / 2 )); y0=$(( (1080 - ph) / 2 ))
bg="gradients=s=1920x1080:c0=0xf1ecfb:c1=0xfbe6f2:c2=0xe4eefb:x0=0:y0=0:x1=1920:y1=1080:nb_colors=3:speed=0:d=$DUR,format=rgba"
ffmpeg -loglevel error -y -i "$src" -loop 1 -i "$work/mask.png" -f lavfi -i "$bg" -filter_complex "
 [1:v]format=gray,split=3[ma][mb][mc];
 [0:v]split=3[sa][sb][sc];
 [sa]trim=start=4.6:duration=$DUR,setpts=PTS-STARTPTS,fps=30,crop=$PW:$PH:'1114+64*t':$PY,format=rgba[ca];[ca][ma]alphamerge,scale=$pw:$ph:flags=lanczos,split[pa][qa];
 [sb]trim=start=9.1:end=10.85,setpts=PTS-STARTPTS,fps=30,tpad=stop_mode=clone:stop_duration=1.2,crop=$PW:$PH:1368:$PY,format=rgba[cb];[cb][mb]alphamerge,scale=$pw:$ph:flags=lanczos,split[pb][qb];
 [sc]trim=start=16.8:duration=$DUR,setpts=PTS-STARTPTS,fps=30,crop=$PW:$PH:1369:$PY,format=rgba[cc];[cc][mc]alphamerge,scale=$pw:$ph:flags=lanczos,split[pc][qc];
 [qa]geq=r=0:g=0:b=0:a='0.30*alpha(X,Y)',pad=iw+120:ih+120:60:60:color=black@0,boxblur=30:2[sha];
 [qb]geq=r=0:g=0:b=0:a='0.30*alpha(X,Y)',pad=iw+120:ih+120:60:60:color=black@0,boxblur=30:2[shb];
 [qc]geq=r=0:g=0:b=0:a='0.30*alpha(X,Y)',pad=iw+120:ih+120:60:60:color=black@0,boxblur=30:2[shc];
 [2:v][sha]overlay=$((x0-60)):$((y0-60+18)):shortest=1[b1];[b1][pa]overlay=$x0:$y0[b2];
 [b2][shb]overlay=$((x0+pw+gap-60)):$((y0-60+18))[b3];[b3][pb]overlay=$((x0+pw+gap)):$y0[b4];
 [b4][shc]overlay=$((x0+2*(pw+gap)-60)):$((y0-60+18))[b5];[b5][pc]overlay=$((x0+2*(pw+gap))):$y0,format=yuv420p[v]" \
 -map "[v]" -t $DUR -an -c:v libx264 -preset slow -crf 12 -pix_fmt yuv420p -color_range tv -movflags +faststart "$out/mindvalley.mp4"
ffmpeg -loglevel error -y -i "$out/mindvalley.mp4" -an -c:v libx264 -preset medium -crf 20 -pix_fmt yuv420p -movflags +faststart "$out/mindvalley-preview.mp4"
ffprobe -v error -show_entries format=duration:stream=width,height -of compact "$out/mindvalley.mp4"
