# 角 (#corner): 描いたコマ（線形の光）を画面の色にして WebP にし、壁の位置と合わせて Reader の置き場へ書く。
# 明るさは、目が慣れるように、コマごとの値を道すじに沿ってならす。
# 使い方: python3 pack.py <vivia-reader> --set w=<コマdir>,<vis.json> [--set n=<コマdir>,<vis.json>] [--quality 76 --cap 9]
import sys,glob,os,json,argparse,numpy as np
from PIL import Image
ap=argparse.ArgumentParser(); ap.add_argument('repo'); ap.add_argument('--set',action='append',required=True); ap.add_argument('--quality',type=int,default=76); ap.add_argument('--cap',type=float,default=9)
A=ap.parse_args(); out=os.path.join(A.repo,'apps/reader/media/corner'); plan={'version':1,'sets':{},'frames':{}}
def load(f):
    img=np.load(f).astype(np.float32); w=f.replace('.h.npy','-wire.npy')
    return img*(1-.9*np.load(w)[...,None]) if os.path.exists(w) else img
for spec in A.set:
    name,rest=spec.split('='); src,vis=rest.split(','); fs=sorted(glob.glob(src+'/f*.h.npy')); records=json.load(open(vis))
    assert len(fs)==len(records),(len(fs),len(records))
    le=np.log([min(A.cap,.55/np.percentile(load(f),99.5)) for f in fs])
    g=np.exp(-.5*(np.arange(-12,13)/6.)**2); g/=g.sum(); ex=np.exp(np.convolve(np.pad(le,12,mode='edge'),g,'valid'))
    os.makedirs(os.path.join(out,name),exist_ok=True); total=0
    for i,f in enumerate(fs):
        x=load(f)*ex[i]; H,W,_=x.shape
        x=x*(1+x*.18); x=(x*(2.51*x+.03))/(x*(2.43*x+.59)+.14); x=np.clip(x,0,1)**(1/2.2)
        dark=np.array([16,28,22],np.float32)/255; l=x.mean(2,keepdims=True); x=x+dark*.55*(1-np.clip(l/.35,0,1))**2   # 暗がりは vivia の夜の地色へ
        yy,xx=np.mgrid[0:H,0:W]; x=x*(1-.22*(((xx/W-.5)*1.25)**2+((yy/H-.5)*1.25)**2))[...,None]
        p=os.path.join(out,name,f'f{i:03d}.webp'); Image.fromarray((np.clip(x,0,1)*255+.5).astype(np.uint8)).save(p,'WEBP',quality=A.quality,method=6); total+=os.path.getsize(p)
    plan['sets'][name]={'w':W,'h':H,'count':len(fs)}; plan['frames'][name]=records
    print(name,len(fs),'frames',round(total/1e6,2),'MB')
json.dump(plan,open(os.path.join(out,'walk.json'),'w'),separators=(',',':'))
