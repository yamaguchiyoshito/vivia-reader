# 角 (#corner) の路地を、光を計算して一コマ描く。vivia-reader の公開物には含まれない、手元で回す道具。
# 場面は箱（塀、家、屋根、小物）と、最後の角の戸口にある灯り一つ。灯りそのものはどのコマにも映らない。
# 描くもの: 半影つきの直接光、壁や路面で照り返した光（三度まで）、空の薄明かり、濡れた路面の映り込み、
# 空気ににじむ光、電線。壁の一文は --notext で外す（Reader は一文をページから選んで重ねる）。
# 使い方:
#   python3 render.py <出力.npy> --w 960 --h 600 --eye=x,y,z --look=x,y,z --notext    線形の光を .npy に
#   python3 render.py x --w 960 --h 600 --eye=... --look=... --vis                      壁の枠の位置と、見えている升目を JSON で
# 必要なもの: Python 3.11 以上、numpy、Pillow。
import sys,argparse,numpy as np
ap=argparse.ArgumentParser(); ap.add_argument('out'); ap.add_argument('--w',type=int,default=1440); ap.add_argument('--h',type=int,default=900)
ap.add_argument('--fov',type=float,default=74); ap.add_argument('--notext',action='store_true'); ap.add_argument('--font',default='/tmp/fonts/NotoSerifJP-Regular.otf'); ap.add_argument('--vis',action='store_true'); ap.add_argument('--eye',default='-0.15,1.55,-1.6'); ap.add_argument('--look',default='0.25,1.55,9')
A=ap.parse_args(); W,H=A.w,A.h; f32=np.float32
rng=np.random.default_rng(7)
# ---- 場面（m）。箱: xmin,ymin,zmin,xmax,ymax,zmax,素材
M_GROUND,M_MORTAR,M_BOARD,M_BLOCK,M_ROOF,M_POLE,M_CLAD,M_TIN,M_PLASTER,M_CLOTH,M_POT,M_LEAF,M_AC=range(13)
B=[
 # 路地 A（x -0.9〜0.9）。左の並び: 平屋、暗い細い口（z 1.0〜1.7）、二階家
 (-8,0,-8,-0.9,3.3,1.0,M_CLAD),(-8,3.2,-8.2,-0.5,3.4,1.2,M_ROOF),
 (-8,0,1.7,-0.9,5.8,4.6,M_MORTAR),(-8,5.7,1.5,-0.55,5.9,4.8,M_ROOF),(-4.0,0,1.0,-3.7,5,1.7,M_BLOCK),
 # 右の並び: 板塀の奥の家、低い波板の小屋、その先は庭の板塀（低いので、二つ先の壁の上が見える）
 (0.9,0,-8,1.0,2.0,-2.6,M_BOARD),(1.6,0,-8,8,5.6,-2.8,M_MORTAR),(1.2,5.5,-8.2,8,5.7,-2.5,M_ROOF),
 (0.9,0,-2.6,5,2.9,1.5,M_TIN),(0.55,2.8,-2.7,5.2,2.95,1.7,M_ROOF),
 (0.9,0,1.5,0.98,1.9,4.6,M_BOARD),(0.9,0,4.52,5.0,1.9,4.6,M_BOARD),
 # 頭上の渡り（A の上）と物干し
 (-0.9,2.7,-0.9,0.9,3.5,-0.2,M_BOARD),
 (-0.9,2.5,2.6,0.9,2.53,2.63,M_POLE),(-0.5,1.9,2.6,-0.12,2.5,2.615,M_CLOTH),(0.0,1.75,2.6,0.3,2.5,2.615,M_CLOTH),(0.42,2.05,2.6,0.72,2.5,2.615,M_CLOTH),
 # A の突き当たり（平屋）。右へ折れる通り P（z 4.6〜6.0）。左は階段の枝道（曲がらない道）
 (-0.9,0,6.0,3.5,1.3,6.1,M_BLOCK),(3.4,0,6.1,3.5,1.46,8.5,M_BLOCK),           # 突き当たりは低い塀。向こうは庭
 (-0.9,0,8.5,3.5,2.3,11.5,M_CLAD),(-1.1,2.28,8.25,3.7,2.4,11.5,M_ROOF),      # 庭の奥の低い小屋（灯りを隠す）
 (1.0,0,6.5,1.8,.85,7.3,M_LEAF),(1.2,.85,6.7,1.65,1.2,7.15,M_LEAF),(-0.5,0,7.4,0.0,.5,7.9,M_LEAF),            # 庭の植え込み
 # 遠くの屋根の重なり（暗い影として空に立つ）
 (-7,0,16,0.5,6.6,20,M_MORTAR),(-7.3,6.6,15.7,0.8,6.78,20,M_ROOF),(-7.3,6.78,16.3,0.8,6.98,20,M_ROOF),(-7.3,6.98,16.9,0.8,7.18,20,M_ROOF),(-7.3,7.18,17.5,0.8,7.38,20,M_ROOF),
 (1.5,0,17,9,4.4,21,M_CLAD),(1.2,4.4,16.7,9,4.58,21,M_ROOF),(1.2,4.58,17.3,9,4.78,21,M_ROOF),(1.2,4.78,17.9,9,4.98,21,M_ROOF),
 (-8.3,4.0,5.8,-0.6,4.16,14.7,M_ROOF),(-8.3,4.16,5.8,-1.3,4.34,14.7,M_ROOF),(-8.3,4.34,5.8,-2.0,4.52,14.7,M_ROOF),(-8.3,4.52,5.8,-2.7,4.7,14.7,M_ROOF),
 # 近い所の室外機と計器
 (0.6,0,-0.7,0.9,.62,0.15,M_AC),(-0.9,2.25,2.9,-0.4,2.32,4.1,M_ROOF),
 (-8,0,6.0,-0.9,4.0,14.5,M_TIN),(-2.0,0,4.6,-1.6,.18,6.0,M_BLOCK),(-2.6,0,4.6,-2.0,.36,6.0,M_BLOCK),(-3.2,0,4.6,-2.6,.54,6.0,M_BLOCK),(-8,0,4.6,-3.2,.72,6.0,M_BLOCK),(-5.2,0,4.6,-5.0,5,6.0,M_MORTAR),
 # P の先で左へ折れる路地 C（x 3.5〜5.0）。右の並びに暗い細い口（z 8.3〜9.0）
 (5.0,0,1.5,5.1,1.96,8.3,M_BOARD),(6.6,0,1.5,8,5.6,8.3,M_MORTAR),(6.2,5.5,1.3,8,5.7,8.5,M_ROOF),(5.0,0,9.0,8,4.2,14.5,M_TIN),(7.2,0,8.3,7.5,6,9.0,M_BLOCK),
 # C の突き当たりの壁（ここに一文）。その手前で左へ折れる Q に戸口の灯り
 (3.5,0,13.0,8,4.4,14.5,M_PLASTER),(-2,0,13.0,3.5,4.4,14.5,M_CLAD),(-2,0,11.5,0,4.4,13.0,M_MORTAR),(-2.3,4.3,12.6,8.2,4.46,14.7,M_ROOF),(-2.3,4.46,12.9,8.2,4.62,14.7,M_ROOF),(-2.3,4.62,13.2,8.2,4.78,14.7,M_ROOF),(4.7,4.1,8.8,8,4.26,14.5,M_ROOF),
 (-0.5,3.1,-8,-0.42,3.2,1.2,M_POLE),(0.5,2.7,-2.7,0.57,2.8,1.7,M_POLE),(-1.15,2.2,8.2,3.72,2.28,8.27,M_POLE),
 # 段（P から先は一段高い）
 (0.9,0,4.6,5.0,.16,6.0,M_BLOCK),(3.5,0,6.0,5.0,.16,13.0,M_BLOCK),(0,0,11.5,3.5,.16,13.0,M_BLOCK),
 # 生活の跡: 鉢と葉、雨どい、瓶の箱、伏せた桶
 (-0.9,0,3.0,-0.62,.3,4.2,M_BLOCK),(-0.86,.3,3.1,-0.66,.5,3.3,M_POT),(-0.9,.5,3.02,-0.6,.82,3.38,M_LEAF),(-0.86,.3,3.55,-0.68,.46,3.72,M_POT),(-0.9,.46,3.5,-0.62,.7,3.8,M_LEAF),(-0.85,.3,3.92,-0.67,.48,4.1,M_POT),
 (0.6,0,-1.6,0.9,.3,-1.2,M_POT),(0.55,.3,-1.66,0.9,.62,-1.14,M_LEAF),(0.82,0,0.6,0.9,2.9,0.68,M_POLE),(-0.9,0,1.72,-0.82,5.8,1.8,M_POLE),
 (4.62,.16,6.9,5.0,.46,7.3,M_CLAD),(3.5,.16,7.6,3.76,.42,8.4,M_BLOCK),(3.52,.42,7.68,3.74,.6,7.9,M_POT),(3.5,.6,7.62,3.78,.9,7.96,M_LEAF),(4.74,.16,10.2,5.0,.42,11.0,M_BLOCK),
 # 見えない側をふさぐ
 (-9,0,-9,-8,8,15,M_MORTAR),(8,0,-9,9,8,15,M_MORTAR),(-9,0,-9,9,8,-8,M_MORTAR),
]
B=np.array(B,f32); bmin=B[:,0:3]; bmax=B[:,3:6]; bmat=B[:,6].astype(int)
# 灯り: 位置、強さ（その先からさらに行ける通りの数に比例。4→60、2→30）
LAMPS=[((2.1,1.9,12.1),3.2)]
LCOL=np.array([0.956,0.871,0.672],f32)**2.2*np.array([1.0,0.93,0.80],f32)
AMB=np.array([0.0105,0.0165,0.0150],f32)*1.9; SKY=AMB*.95*np.array([.85,1.05,1.08],f32)

def trace(o,d,tmax=None,anyhit=False):
    """o,d:(N,3)。anyhit なら遮られているか、でなければ t, 箱番号, 軸"""
    N=o.shape[0]; out_t=np.full(N,1e9,f32); out_b=np.full(N,-1,np.int32); out_ax=np.zeros(N,np.int8); occ=np.zeros(N,bool)
    inv=1/np.where(np.abs(d)<1e-7,1e-7,d)
    CH=120000
    for s in range(0,N,CH):
        e=slice(s,s+CH); oo=o[e][:,None,:]; ii=inv[e][:,None,:]
        t1=(bmin[None]-oo)*ii; t2=(bmax[None]-oo)*ii
        lo=np.minimum(t1,t2); hi=np.maximum(t1,t2)
        tn=lo.max(2); tf=hi.min(2)
        hit=(tn<tf)&(tf>1e-3)
        if anyhit:
            lim=tmax[e][:,None] if tmax is not None else 1e9
            occ[e]=(hit&(np.maximum(tn,0)<lim-1e-3)&(tn>1e-3)).any(1); continue
        tt=np.where(hit&(tn>1e-4),tn,1e9); j=tt.argmin(1); r=np.arange(tt.shape[0])
        out_t[e]=tt[r,j]; out_b[e]=np.where(tt[r,j]<1e8,j,-1); out_ax[e]=lo[r,j].argmax(1)
    return occ if anyhit else (out_t,out_b,out_ax)

if A.vis:
    import json
    eye=np.array([float(v) for v in A.eye.split(',')],f32); look=np.array([float(v) for v in A.look.split(',')],f32)
    fw=look-eye; fw/=np.linalg.norm(fw); rt=np.cross([0,1,0],fw); rt/=np.linalg.norm(rt); up=np.cross(fw,rt); th=np.tan(np.radians(A.fov)/2)
    def pj(p):
        v=np.array(p,f32)-eye; zc=float(v@fw); return [round(float((v@rt)/zc/th*.5+.5),5),round(float(.5-(v@up)/zc/(th*H/W)*.5),5)] if zc>.05 else None
    GX,GY=14,22; xs=np.linspace(3.6,4.9,GX); ys=np.linspace(2.5,.4,GY); pts=np.array([(x,y,12.995) for y in ys for x in xs],f32)
    v=pts-eye; r=np.linalg.norm(v,axis=1); d=v/r[:,None]; vis=~trace(np.tile(eye,(len(pts),1)),d,r-.02,True)
    inview=np.array([(q:=pj(p)) is not None and 0<=q[0]<=1 and 0<=q[1]<=1 for p in pts])
    rows=[''.join('1' if b else '0' for b in (vis&inview)[i*GX:(i+1)*GX]) for i in range(GY)]
    print(json.dumps({'o':pj((3.6,2.5,13)),'x':pj((4.9,2.5,13)),'y':pj((3.6,.4,13)),'v':rows})); sys.exit(0)

def hsh(ix,iy,iz=0):
    n=(ix.astype(np.int64)*374761393+iy.astype(np.int64)*668265263+np.asarray(iz).astype(np.int64)*1274126177)&0xffffffff
    n=((n^(n>>13))*1274126177)&0xffffffff; n=n^(n>>16)
    return (n&0xffff).astype(f32)/65535
def vnoise(x,y,seed=0):
    ix=np.floor(x); iy=np.floor(y); fx=(x-ix).astype(f32); fy=(y-iy).astype(f32); fx=fx*fx*(3-2*fx); fy=fy*fy*(3-2*fy)
    a=hsh(ix,iy,seed); b=hsh(ix+1,iy,seed); c=hsh(ix,iy+1,seed); d=hsh(ix+1,iy+1,seed)
    return (a*(1-fx)+b*fx)*(1-fy)+(c*(1-fx)+d*fx)*fy
def fbm(x,y,seed=0,oct=4):
    s=0; a=.5
    for i in range(oct): s=s+a*vnoise(x*2**i,y*2**i,seed+i); a*=.5
    return s/(1-.5**oct)

def windows(c,u,y,k):
    """暗い窓（灯りはつけない。この画面の光は角の向こうだけ）"""
    c=c.copy(); per=2.9; ui=np.floor((u+k)/per); fu=(u+k)-ui*per
    for (y0,y1,sd) in((3.05,4.15,13),(.95,1.95,17)):
        on=hsh(ui,k,sd)<.62; w=.9+.7*hsh(ui,k,sd+1); u0=.5+.6*hsh(ui,k,sd+2)
        ins=on&(fu>u0)&(fu<u0+w)&(y>y0)&(y<y1)
        fr=ins&((fu<u0+.05)|(fu>u0+w-.05)|(y<y0+.05)|(y>y1-.05)|(np.abs(fu-u0-w/2)<.022))
        c[ins]=np.array([.022,.027,.027],f32); c[fr]=np.array([.2,.2,.19],f32)
        sill=on&(fu>u0-.04)&(fu<u0+w+.04)&(y>y0-.07)&(y<=y0); c[sill]*=.55
    return c

from PIL import Image as _I,ImageDraw as _D,ImageFont as _F
TXT='あなたに何を告げたい？'; PPM=500; _tw,_th=int(1.5*PPM),int(2.4*PPM); _im=_I.new('L',(_tw,_th),0); _d=_D.Draw(_im)
_y=.22*PPM
try: _f=_F.truetype(A.font,int(.135*PPM))
except Exception: _f=None; A.notext=True
for _c in (TXT if _f else ''):
    _w=_d.textlength(_c,font=_f); _d.text((_tw*.3-_w/2,_y),_c,font=_f,fill=255); _y+=.165*PPM
TMASK=np.asarray(_im,f32)/255          # 壁の x 3.5〜5.0、y 2.56（上）〜0.16（下）

def albedo(p,n,mat,bid):
    """位置と素材から色。u は壁に沿う向き"""
    mat=np.where((n[:,1]>.5)&(mat==M_BLOCK),M_GROUND,mat)   # 段の上は路面
    x,y,z=p[:,0],p[:,1],p[:,2]; u=np.where(np.abs(n[:,0])>.5,z,x); N=len(x); c=np.zeros((N,3),f32)
    k=bid.astype(f32)*7.3
    m=mat==M_GROUND
    if m.any():
        xx,zz=x[m],z[m]; a=.075+.05*fbm(xx*1.3,zz*1.3,3)+.03*fbm(xx*9,zz*9,5,3)+.02*hsh(np.floor(xx*90),np.floor(zz*90),1)
        a=a*(.82+.18*np.clip((.9-np.abs(xx))/.5,0,1))           # 壁ぎわは暗い
        gut=(xx>.62)&(xx<.88)&(zz<4.6)                      # 側溝のふた
        j=np.minimum(np.abs((zz/.6)%1-.5)*-1+.5,np.minimum(np.abs(xx-.62),np.abs(xx-.88))/.6)
        ga=(.2+.06*hsh(np.floor(zz/.6),np.sign(xx),9)+.05*fbm(xx*6,zz*6,11))*np.clip(j/.012,.35,1)
        a=np.where(gut,ga,a); c[m]=a[:,None]*np.array([.98,1,1.03],f32)
    m=mat==M_MORTAR
    if m.any():
        uu,yy,kk=u[m],y[m],k[m]; a=.40*(.78+.34*fbm(uu*.7+kk,yy*.7,21))
        st=fbm(uu*5+kk,yy*.35,23,3); a=a*(1-.38*np.clip((st-.5)*4,0,1)*np.clip(yy/5,0.2,1))   # 上から垂れた汚れ
        a=a*(.55+.45*np.clip(yy/.5,0,1))*(.93+.07*hsh(np.floor(uu*140),np.floor(yy*140),2))   # 足もとの汚れ、粒
        c[m]=a[:,None]*np.array([1.05,1.0,.92],f32)
        c[m]=windows(c[m],uu,yy,kk)
    m=mat==M_PLASTER
    if m.any():
        uu,yy=x[m],y[m]; a=.50*(.84+.24*fbm(uu*.9,yy*.9,91))*(1-.25*np.clip((fbm(uu*5,yy*.35,93,3)-.55)*4,0,1))*(.6+.4*np.clip((yy-.16)/.5,0,1))
        px=np.clip(((uu-3.5)*PPM).astype(int),0,_tw-1); py=np.clip(((2.56-yy)*PPM).astype(int),0,_th-1)
        ink=np.where((uu>3.5)&(uu<5.0)&(yy>.16)&(yy<2.56)&(np.abs(n[m][:,2])>.5),TMASK[py,px],0)
        ink=ink*(1-.3*np.clip((fbm(uu*5,yy*.35,93,3)-.5)*4,0,1))*(.72+.28*fbm(uu*14,yy*14,95,2)); c[m]=(a*(1-.88*ink*(0 if A.notext else 1)))[:,None]*np.array([1.04,1.0,.93],f32)
    for mm,wd,col,base in((M_BOARD,.115,(1.0,.80,.62),.19),(M_TIN,.076,(.86,.96,1.0),.20)):
        m=mat==mm
        if m.any():
            uu,yy,kk=u[m],y[m],k[m]; bi=np.floor(uu/wd); fr=uu/wd-bi
            a=base*(.62+.6*hsh(bi,kk,4))*(.8+.3*fbm(uu*30,yy*1.2+bi*3.1,31,3))
            if mm==M_BOARD: a=a*np.clip(np.minimum(fr,1-fr)/.07,.18,1)*(.6+.4*np.clip(yy/.4,0,1))
            else: a=a*(.72+.28*np.sin(fr*np.pi)**.6)*(1-.3*np.clip((fbm(uu*3,yy*.3,33,3)-.5)*5,0,1))   # 波板と錆の筋
            c[m]=a[:,None]*np.array(col,f32)
    m=mat==M_BLOCK
    if m.any():
        uu,yy=u[m],y[m]; row=np.floor(yy/.2); us=uu+.2*(row%2); bi=np.floor(us/.4)
        jt=np.minimum(np.minimum((us/.4)%1,1-(us/.4)%1)*.4,np.minimum((yy/.2)%1,1-(yy/.2)%1)*.2)
        a=.33*(.82+.25*hsh(bi,row,6))*(.8+.3*fbm(uu*3,yy*3,41))*np.clip(jt/.012,.5,1)*(.6+.4*np.clip(yy/.35,0,1))
        c[m]=a[:,None]*np.array([1,1,.98],f32)
    m=mat==M_CLAD
    if m.any():
        uu,yy,kk=u[m],y[m],k[m]; row=np.floor(yy/.17); fr=yy/.17-row
        a=.115*(.7+.5*hsh(row,kk,8))*(.75+.4*fbm(uu*1.5,yy*26,51,3))*(.45+.55*np.clip((1-fr)/.25,0,1))   # 板の重なりの下は暗い
        c[m]=a[:,None]*np.array([1.0,.86,.72],f32)
        c[m]=windows(c[m],uu,yy,kk)
    m=mat==M_CLOTH; c[m]=(.5*(.85+.3*fbm(x[m]*9,y[m]*9,101,2)))[:,None]*np.array([1,1,.97],f32)
    m=mat==M_POT; c[m]=np.array([.20,.12,.085],f32)
    m=mat==M_LEAF
    if m.any(): c[m]=(.05+.09*fbm(x[m]*23+z[m]*17,y[m]*23,103,3)**2*2)[:,None]*np.array([.75,1,.7],f32)
    m=mat==M_AC
    if m.any():
        uu,yy=u[m],y[m]; sl=(np.sin(yy*160)>.2); c[m]=(.26*np.where((yy>.06)&(yy<.56)&(np.abs(n[m][:,1])<.5),.45+.55*sl,1.0)*(.85+.3*fbm(uu*4,yy*4,111,2)))[:,None]*np.array([1,1,.98],f32)
    m=mat==M_ROOF
    if m.any(): c[m]=(.05*(.7+.5*np.sin(u[m]*52)**2)*(.8+.4*fbm(u[m]*2,(x[m]+z[m])*2,121,2)))[:,None]*np.array([1,1.02,1.06],f32)   # 波板の凹凸
    m=mat==M_POLE
    if m.any(): c[m]=(.27*(.8+.3*fbm(u[m]*8,y[m]*.6,61)))[:,None]*np.array([1,1,.97],f32)
    return c

def lamp_pts(n):
    v=rng.normal(size=(n,3)).astype(f32); return v/np.linalg.norm(v,axis=1,keepdims=True)*.22

def direct(p,n,S):
    """灯りからの直接の光（半影つき）。p,n:(N,3)→(N,3)"""
    E=np.zeros(len(p),f32); ps=p+n*2e-3
    for (lp,I) in LAMPS:
        lp=np.array(lp,f32); acc=np.zeros(len(p),f32)
        for s in range(S):
            q=lp+lamp_pts(1)[0]*np.array([1.6,3.4,.8],f32)   # 少し広がった灯り（半影を柔らかく）
            v=q-ps; r=np.linalg.norm(v,axis=1); d=v/r[:,None]; cs=np.clip((d*n).sum(1),0,None)
            m=(cs>0)&(r<70); vis=np.zeros(len(p),f32)
            if m.any(): vis[m]=~trace(ps[m],d[m],r[m],True)
            acc+=vis*cs/np.maximum(r*r,.3)
        E+=I*acc/S
    return E

# ---- 間接光のための仮の光源（灯りが最初に当たった壁や路面）
VPL=[]
for (lp,I) in LAMPS:
    K=56; d=rng.normal(size=(K,3)).astype(f32); d/=np.linalg.norm(d,axis=1,keepdims=True); o=np.tile(np.array(lp,f32),(K,1))
    t,b,ax=trace(o,d); tg=np.where(d[:,1]<0,-o[:,1]/np.minimum(d[:,1],-1e-6),1e9); g=tg<t; t=np.minimum(t,tg)
    ok=t<60; p=o+d*t[:,None]; n=np.zeros((K,3),f32)
    n[np.arange(K),ax]=-np.sign(d[np.arange(K),ax]); n[g]=(0,1,0)
    mat=np.where(g,M_GROUND,bmat[np.maximum(b,0)]); al=albedo(p,n,mat,np.where(g,99,b))
    for i in range(K):
        if ok[i]: VPL.append((p[i]+n[i]*.02,n[i],al[i]*LCOL*I*4*np.pi/K/np.pi))
# 照り返しの照り返し（角を二つ越えて届く、ごく淡い明るさ）
for gen in range(2):
    src=VPL[-len(VPL)//(gen+1):] if gen else list(VPL); new=[]
    for (vp,vn,vc) in src:
        d=rng.normal(size=3).astype(f32); d/=np.linalg.norm(d); d=d+vn*1.001; d/=np.linalg.norm(d)   # 面の向きに寄せた向き
        t,b,ax=trace(vp[None],d[None]); tg=-vp[1]/d[1] if d[1]<0 else 1e9; g=tg<t[0]; tt=min(t[0],tg)
        if tt>60: continue
        p=vp+d*tt; n=np.zeros(3,f32)
        if g: n[1]=1
        else: n[ax[0]]=-np.sign(d[ax[0]])
        al=albedo(p[None],n[None],np.array([M_GROUND if g else bmat[b[0]]]),np.array([99 if g else b[0]]))[0]
        new.append((p+n*.02,n,vc*al))
    VPL+=new
rng.shuffle(VPL)
print('vpl',len(VPL))

def indirect(p,n,idx):
    """idx: 画素ごとの組（0..3）。四つに分けた仮の光源の一組だけを見て4倍する"""
    E=np.zeros((len(p),3),f32); ps=p+n*2e-3
    for gi in range(4):
        m0=idx==gi
        if not m0.any(): continue
        pp=ps[m0]; nn=n[m0]; acc=np.zeros((len(pp),3),f32)
        for (vp,vn,vc) in VPL[gi::4]:
            v=vp-pp; r=np.linalg.norm(v,axis=1); d=v/r[:,None]; c1=np.clip((d*nn).sum(1),0,None); c2=np.clip(-(d*vn).sum(1),0,None)
            w=c1*c2/np.maximum(r*r,1.2); m=w>1e-5
            if m.any():
                vis=~trace(pp[m],d[m],r[m],True); acc[m]+=(w[m]*vis)[:,None]*vc
        E[m0]=acc*4
    return E

# ---- カメラ
eye=np.array([float(v) for v in A.eye.split(',')],f32); look=np.array([float(v) for v in A.look.split(',')],f32)
fw=look-eye; fw/=np.linalg.norm(fw); rt=np.cross([0,1,0],fw); rt/=np.linalg.norm(rt); up=np.cross(fw,rt)
th=np.tan(np.radians(A.fov)/2); px=(np.arange(W)+.5)/W*2-1; py=1-(np.arange(H)+.5)/H*2
PX,PY=np.meshgrid(px*th,py*th*H/W); D=(fw[None,None]+PX[...,None]*rt+PY[...,None]*up).reshape(-1,3).astype(f32); D/=np.linalg.norm(D,axis=1,keepdims=True)
O=np.tile(eye,(W*H,1)).astype(f32)

def shade(O,D,S,ind=True,pix=None):
    """見えている面の光。返り値: 色, 距離, 当たった面の情報"""
    N=len(O); t,b,ax=trace(O,D); tg=np.where(D[:,1]<0,-O[:,1]/np.minimum(D[:,1],-1e-6),1e9); g=tg<t; t=np.minimum(t,tg); hit=t<200
    col=np.zeros((N,3),f32); P=O+D*t[:,None]; n=np.zeros((N,3),f32); r=np.arange(N)
    n[r,ax]=-np.sign(D[r,ax]); n[g]=(0,1,0); mat=np.where(g,M_GROUND,bmat[np.maximum(b,0)])
    h=np.where(hit)[0]
    al=albedo(P[h],n[h],mat[h],np.where(g[h],99,b[h]))
    Ed=direct(P[h],n[h],S)
    amb=AMB*np.where(n[h,1:2]>.5,.75,.16+.5*np.clip((P[h,1:2]-1.2)/4.2,0,1)**1.5)   # 空からの淡い明るさ。下ほど届かない
    if ind:
        Ei=np.zeros((N,3),f32); Ei[h]=indirect(P[h],n[h],pix[h]); key=(np.where(g,99,b)*4+ax).astype(np.int32); key[~hit]=-5
        Ei=Ei.reshape(H,W,3); key=key.reshape(H,W); acc=np.zeros_like(Ei); ws=np.zeros((H,W,1),f32)
        for dy in(-1,0,1):
            for dx in(-1,0,1):
                w=(2-abs(dy))*(2-abs(dx)); sh=np.roll(np.roll(Ei,dy,0),dx,1); ks=np.roll(np.roll(key,dy,0),dx,1)
                m=(ks==key)[...,None]*w; acc+=sh*m; ws+=m
        Ei=(acc/np.maximum(ws,1e-6)).reshape(-1,3)[h]
    else: Ei=0
    col[h]=al*(Ed[:,None]*LCOL+amb+Ei)
    # 空
    s=~hit
    if s.any():
        el=np.clip(D[s,1],0,1); az=D[s,0]
        col[s]=SKY*(1.0+2.6*np.exp(-el*5)[:,None]+.5*np.exp(-((az-.35)/.5)**2)[:,None]*np.exp(-el*3)[:,None])*np.array([1.05,1,.92],f32)
    return col,t,P,n,mat,hit,g

pix=((np.arange(W*H)%W)%2+2*((np.arange(W*H)//W)%2)).astype(np.int8)
col,t,P,n,mat,hit,g=shade(O,D,12,True,pix)
# 間接光の市松のむらを、同じ面のなかだけでならす（3x3）
# （直接光は別に持っていないので、ここでは全体を軽くならす代わりに、路面の映り込みを足したあと粒で整える）
# ---- 濡れた路面の映り込み
gi=np.where(g&hit)[0]
if len(gi):
    Pg=P[gi]; wet=np.clip((fbm(Pg[:,0]*.55,Pg[:,2]*.33,71)-.38)*1.9,0,1)*.5+.18
    rough=.035+.05*(1-wet)
    nx=(fbm(Pg[:,0]*7,Pg[:,2]*7,73,3)-.5)*rough*4+(fbm(Pg[:,0]*31,Pg[:,2]*31,77,2)-.5)*rough*1.4
    nz=(fbm(Pg[:,0]*7+9,Pg[:,2]*7,75,3)-.5)*rough*9+(fbm(Pg[:,0]*31+5,Pg[:,2]*23,79,2)-.5)*rough*4.5
    nn=np.stack([nx,np.ones_like(nx),nz],1); nn/=np.linalg.norm(nn,axis=1,keepdims=True)
    d=D[gi]; rd=d-2*(d*nn).sum(1,keepdims=True)*nn; rd[:,1]=np.abs(rd[:,1]); rd/=np.linalg.norm(rd,axis=1,keepdims=True)
    rc,_,_,_,_,_,_=shade(Pg+np.array([0,2e-3,0],f32),rd,3,False)
    F=.03+.97*(1-np.clip(-(d*nn).sum(1),0,1))**5
    col[gi]=col[gi]*(1-.5*F[:,None]*wet[:,None])+rc*(F*wet*.85)[:,None]
img=col.reshape(H,W,3)
# ---- 空気のなかの光（湿った夜の空気に灯りがにじむ）。1/4 で計算
q=4; Hq,Wq=H//q,W//q; sel=(np.arange(Hq)[:,None]*q+q//2)*W+(np.arange(Wq)[None,:]*q+q//2); sel=sel.ravel()
Oq,Dq,tq=O[sel],D[sel],np.minimum(t[sel],60); fog=np.zeros(len(sel),f32); STEPS=22
for i in range(STEPS):
    s=(i+rng.random(len(sel)).astype(f32))/STEPS; pp=Oq+Dq*(tq*s)[:,None]
    for (lp,I) in LAMPS:
        v=np.array(lp,f32)-pp; r=np.linalg.norm(v,axis=1); d=v/r[:,None]; vis=~trace(pp,d,r,True)
        fog+=I*vis/np.maximum(r*r,1.0)*tq/STEPS
fog=fog.reshape(Hq,Wq)
from PIL import Image,ImageFilter
for _ in range(3):
    fp=np.pad(fog,1,mode='edge'); fog=sum(fp[i:i+Hq,j:j+Wq] for i in range(3) for j in range(3))/9
fog=np.asarray(Image.fromarray(fog.astype(f32)).resize((W,H),Image.BICUBIC),f32)
img=img+fog[...,None]*LCOL*0.0042
from PIL import ImageDraw
SS=3; wm=Image.new('L',(W*SS,H*SS),0); wd=ImageDraw.Draw(wm); tb=t.reshape(H,W)
def proj(p):
    v=p-eye; zc=v@fw
    return (v@rt)/zc/th*W/2+W/2, H/2-(v@up)/zc/(th*H/W)*H/2, zc
def wire(a,b,sag,wid=1.0):
    a=np.array(a,f32); b=np.array(b,f32); pts=[]
    for i in range(121):
        s=i/120; p=a+(b-a)*s; p[1]-=sag*4*s*(1-s); x,y,zc=proj(p)
        ok=zc>.3 and 0<=x<W and 0<=y<H and np.linalg.norm(p-eye)<tb[int(y),int(x)]
        if ok: pts.append((x*SS,y*SS))
        else:
            if len(pts)>1: wd.line(pts,fill=255,width=max(1,int(round(wid*SS*min(1.6,9/max(zc,1))))))
            pts=[]
    if len(pts)>1: wd.line(pts,fill=255,width=max(1,int(round(wid*SS*.8))))
wire((0.86,2.85,0.64),(-0.86,5.3,1.76),.18,.6); wire((1.0,4.9,-5),(-0.9,3.2,-3.5),.22,.6)
for dy in(0,-.35,-.8): wire((6.6,5.4+dy,6.54),(-0.86,5.6+dy,1.76),.45,.6); wire((6.6,5.4+dy,6.54),(-1.0,7.0+dy,16.5),.7,.6)
wire((6.6,5.0,6.54),(3.6,2.4,9.4),.3,.5); wire((-0.86,5.2,1.76),(-1.1,3.5,9.0),.5,.5)
np.save(A.out.replace('.npy','-wire.npy'),np.asarray(wm.resize((W,H),Image.LANCZOS),f32)/255)
np.save(A.out,img.astype(f32)); np.save(A.out.replace('.npy','-t.npy'),t.reshape(H,W))
print('done',img.mean(),np.percentile(img,[50,90,99,99.9]))
