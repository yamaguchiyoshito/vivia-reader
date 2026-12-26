# 角 (#corner) の歩く道すじに沿って render.py をコマごとに呼ぶ。
# 使い方:
#   python3 frames.py <出力dir> <並列の番号 0..n-1> <並列数> [--w 960 --h 600 --fov 74 --fps 12]   コマ（線形の光）を描く
#   python3 frames.py <出力dir> 0 1 --vis <出力.json> [--w --h --fov]                              壁の枠の位置だけを出す
import sys,os,subprocess,argparse,numpy as np
ap=argparse.ArgumentParser(); ap.add_argument('dir'); ap.add_argument('k',type=int); ap.add_argument('n',type=int)
ap.add_argument('--w',type=int,default=960); ap.add_argument('--h',type=int,default=600); ap.add_argument('--fps',type=int,default=12); ap.add_argument('--start',type=int,default=0); ap.add_argument('--fov',type=float,default=74); ap.add_argument('--vis',default='')
A=ap.parse_args(); here=os.path.dirname(os.path.abspath(__file__))
KEY=[(0,-.15,-2.2,0),(2.8,-.1,2.2,6),(4.2,0,4.0,24),(5.2,.2,4.9,40),(6.4,.9,5.25,62),(8.0,3.1,5.35,48),(9.4,4.15,6.1,8),(10.0,4.25,6.7,0),(12.4,4.25,9.3,0),(13,4.25,9.4,0)]   # 秒, x, z, 向き（0=奥、90=右）
T=np.arange(0,13,1/A.fps); tt=np.linspace(-1.5,14.5,1601); K=np.array(KEY,float)
def sm(col):
    v=np.interp(tt,K[:,0],K[:,col]); g=np.exp(-.5*(np.arange(-150,151)*.01/.5)**2); g/=g.sum()
    return np.interp(T,tt,np.convolve(np.pad(v,150,mode='edge'),g,'valid'))
X,Z,Y=sm(1),sm(2),np.radians(sm(3))
records=[]
for i,t in enumerate(T):
    if i%A.n!=A.k or i<A.start: continue
    out=f'{A.dir}/f{i:03d}.npy'
    if not A.vis and os.path.exists(out.replace('.npy','.h.npy')): continue
    ey=1.45+.16*np.clip((X[i]-.75)/.5,0,1)+.012*np.sin(2*np.pi*1.7*t)
    eye=f'{X[i]:.3f},{ey:.3f},{Z[i]:.3f}'; look=f'{X[i]+np.sin(Y[i]):.3f},{ey-.11+.14*np.exp(-((t-5.6)/1.6)**2):.3f},{Z[i]+np.cos(Y[i]):.3f}'
    cam=['--w',str(A.w),'--h',str(A.h),'--fov',str(A.fov),'--eye='+eye,'--look='+look]
    if A.vis:
        import json
        records.append(json.loads(subprocess.run([sys.executable,here+'/render.py','x',*cam,'--vis'],check=True,capture_output=True,text=True).stdout)); continue
    subprocess.run([sys.executable,here+'/render.py',out,*cam,'--notext'],check=True,stdout=subprocess.DEVNULL)
    np.save(out.replace('.npy','.h.npy'),np.load(out).astype(np.float16)); os.remove(out); os.remove(out.replace('.npy','-t.npy'))
if A.vis:
    import json; json.dump(records,open(A.vis,'w'),separators=(',',':'))
