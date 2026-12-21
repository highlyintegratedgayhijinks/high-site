# usage: sheet.py out.png cols x y w h frame1.png frame2.png ...   (crops each, tiles them)
import sys, subprocess
out, cols, x, y, w, h = sys.argv[1], *map(int, sys.argv[2:7]); files = sys.argv[7:]
args, fc = [], ''
for k, f in enumerate(files):
    args += ['-i', f]; fc += f'[{k}:v]crop={w}:{h}:{x}:{y},pad={w+4}:{h+4}:2:2:white[c{k}];'
rows = []
for r in range(0, len(files), cols):
    n = min(cols, len(files) - r)
    fc += ''.join(f'[c{k}]' for k in range(r, r + n)) + (f'hstack=inputs={n}[r{r}];' if n > 1 else f'null[r{r}];')
    rows.append(f'[r{r}]')
fc += ''.join(rows) + (f'vstack=inputs={len(rows)}[out]' if len(rows) > 1 else 'null[out]')
subprocess.run(['ffmpeg', '-v', 'error', '-y', *args, '-filter_complex', fc, '-map', '[out]', '-frames:v', '1', out], check=True)
