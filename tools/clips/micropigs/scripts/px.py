import sys, subprocess, collections
# usage: px.py img x y w h  -> most common RGB values in the box
img,x,y,w,h=sys.argv[1],*map(int,sys.argv[2:6])
raw=subprocess.run(['ffmpeg','-v','error','-i',img,'-vf',f'crop={w}:{h}:{x}:{y},format=rgb24','-f','rawvideo','-'],capture_output=True).stdout
c=collections.Counter(raw[i:i+3] for i in range(0,len(raw),3))
print([(tuple(k),n) for k,n in c.most_common(3)])
