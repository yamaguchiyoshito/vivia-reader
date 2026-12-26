// 重 (#weight): the shapes of the houses. Scenery, except where a line says which record it reads.
// Plain arrays only: no drawing library and no DOM, so the shapes can be built and counted in a test.
//   size = length of the excerpt (a house on the ground: how many pages point at it)
//   number of added masses = how many pages it points at, each built in the hand of the day
//     the pointed page was made; roof, wall colour and window kind = the day it was made
//   lean = days since it was made
export const hash=(s,k=0)=>{let h=2166136261^k;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619)}h^=h>>>13;h=Math.imul(h,0x5bd1e995);return((h^(h>>>15))>>>0)/4294967296};
export const gauss=(s,k)=>Math.sqrt(-2*Math.log(hash(s,k)+1e-9))*Math.cos(6.2832*hash(s,k+1));
// The few vector and matrix operations the shapes need (column-major, as WebGL reads them).
export class Vec3{
  constructor(x=0,y=0,z=0){this.x=x;this.y=y;this.z=z}
  set(x,y,z){this.x=x;this.y=y;this.z=z;return this}
  clone(){return new Vec3(this.x,this.y,this.z)}
  copy(v){this.x=v.x;this.y=v.y;this.z=v.z;return this}
  add(v){this.x+=v.x;this.y+=v.y;this.z+=v.z;return this}
  sub(v){this.x-=v.x;this.y-=v.y;this.z-=v.z;return this}
  subVectors(a,b){this.x=a.x-b.x;this.y=a.y-b.y;this.z=a.z-b.z;return this}
  multiplyScalar(k){this.x*=k;this.y*=k;this.z*=k;return this}
  addScaledVector(v,k){this.x+=v.x*k;this.y+=v.y*k;this.z+=v.z*k;return this}
  dot(v){return this.x*v.x+this.y*v.y+this.z*v.z}
  cross(v){const {x,y,z}=this;this.x=y*v.z-z*v.y;this.y=z*v.x-x*v.z;this.z=x*v.y-y*v.x;return this}
  crossVectors(a,b){return this.copy(a).cross(b)}
  lengthSq(){return this.dot(this)}
  length(){return Math.sqrt(this.dot(this))}
  normalize(){const l=this.length()||1;return this.multiplyScalar(1/l)}
  lerp(v,k){this.x+=(v.x-this.x)*k;this.y+=(v.y-this.y)*k;this.z+=(v.z-this.z)*k;return this}
  distanceTo(v){return Math.hypot(this.x-v.x,this.y-v.y,this.z-v.z)}
  applyMatrix4(m){const e=m.e,{x,y,z}=this;this.x=e[0]*x+e[4]*y+e[8]*z+e[12];this.y=e[1]*x+e[5]*y+e[9]*z+e[13];this.z=e[2]*x+e[6]*y+e[10]*z+e[14];return this}
}
export class Mat4{
  constructor(){this.e=[1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1]}
  // Rows as written, like a matrix on paper.
  set(a,b,c,d, e,f,g,h, i,j,k,l, m,n,o,p){this.e=[a,e,i,m, b,f,j,n, c,g,k,o, d,h,l,p];return this}
  clone(){const m=new Mat4();m.e=this.e.slice();return m}
  multiply(m){const a=this.e,b=m.e,o=new Array(16);
    for(let c=0;c<4;c++)for(let r=0;r<4;r++)o[c*4+r]=a[r]*b[c*4]+a[4+r]*b[c*4+1]+a[8+r]*b[c*4+2]+a[12+r]*b[c*4+3];
    this.e=o;return this}
  makeRotationY(t){const c=Math.cos(t),s=Math.sin(t);return this.set(c,0,s,0, 0,1,0,0, -s,0,c,0, 0,0,0,1)}
  makeRotationFromEuler(x,y,z){const a=Math.cos(x),b=Math.sin(x),c=Math.cos(y),d=Math.sin(y),e=Math.cos(z),f=Math.sin(z);
    return this.set(c*e,-c*f,d,0, a*f+b*e*d,a*e-b*f*d,-b*c,0, b*f-a*e*d,b*e+a*f*d,a*c,0, 0,0,0,1)}
  setPosition(x,y,z){if(typeof x==='object'){z=x.z;y=x.y;x=x.x}this.e[12]=x;this.e[13]=y;this.e[14]=z;return this}
}
const THREE={Vector3:Vec3,Matrix4:Mat4};
export const V=(x,y,z)=>new Vec3(x,y,z);
// Colours are given as the eye reads them and kept as light (linear), which is what the shading adds up.
const lin=v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4;
export const C=h=>({r:lin(parseInt(h.slice(1,3),16)/255),g:lin(parseInt(h.slice(3,5),16)/255),b:lin(parseInt(h.slice(5,7),16)/255)});
// One family of vivia greens and cream. The earth is from the deep side of the same family.
export const WALL=[C('#EEF0E4'),C('#E3E9DA'),C('#D6E0CE'),C('#F3F1E6'),C('#C9D6C4')],ROOF=[C('#7FA08C'),C('#6B917C'),C('#93B09D'),C('#5C8470'),C('#A9C0AE')],WIN=C('#3F5E51'),BASE=C('#C2CDBA'),EARTH=[C('#6F8275'),C('#5E7165'),C('#7C8E80')];
export class Soup{constructor(){this.p=[];this.n=[];this.c=[];this.u=[];this.wq=[]}
  win(a,b,c,d,key){const m=/^r(\d)c(\d)$/.exec(key); this.wq.push(m?[a,b,c,d,+m[2],+m[1]]:[a,b,c,d,Math.floor(hash(key,1)*8),Math.floor(hash(key,2)*8)])}
  quad(a,b,c,d,col,k=0){const e1=new THREE.Vector3().subVectors(b,a),e2=new THREE.Vector3().subVectors(d,a),n=e1.clone().cross(e2).normalize(),l1=e1.length()/7,l2=e2.length()/7,o=(this.p.length*.0137)%1,o2=(this.p.length*.0071+k)%1;
    const uv=[[o,o2],[o+l1,o2],[o+l1,o2+l2],[o,o2],[o+l1,o2+l2],[o,o2+l2]];
    [a,b,c,a,c,d].forEach((v,i)=>{this.p.push(v.x,v.y,v.z);this.n.push(n.x,n.y,n.z);this.c.push(col.r,col.g,col.b);this.u.push(uv[i][0],uv[i][1])})}
  tri(a,b,c,col){const n=new THREE.Vector3().subVectors(b,a).cross(new THREE.Vector3().subVectors(c,a)).normalize(),o=(this.p.length*.0137)%1;
    [a,b,c].forEach((v,i)=>{this.p.push(v.x,v.y,v.z);this.n.push(n.x,n.y,n.z);this.c.push(col.r,col.g,col.b);this.u.push(o+(i==1?.2:0),o+(i==2?.2:0))})}
  geo(){const n0=this.p.length/3; for(const [a,b,c,d,cx,cy] of this.wq){const n=new THREE.Vector3().subVectors(b,a).cross(new THREE.Vector3().subVectors(d,a)).normalize(),uv=[[0,0],[1,0],[1,1],[0,0],[1,1],[0,1]];
    [a,b,c,a,c,d].forEach((v,i)=>{this.p.push(v.x,v.y,v.z);this.n.push(n.x,n.y,n.z);this.c.push(1,1,1);this.u.push((cx+.02+uv[i][0]*.96)/8,1-(cy+.98-uv[i][1]*.96)/8)})} this.wq=[];
    return {first:n0,count:this.p.length/3,position:new Float32Array(this.p),normal:new Float32Array(this.n),color:new Float32Array(this.c),uv:new Float32Array(this.u)}}}
export function box(s,M,x0,y0,z0,x1,y1,z1,col,top=col,bottom=true){const P=(x,y,z)=>V(x,y,z).applyMatrix4(M);
  s.quad(P(x0,y0,z1),P(x1,y0,z1),P(x1,y1,z1),P(x0,y1,z1),col); s.quad(P(x1,y0,z0),P(x0,y0,z0),P(x0,y1,z0),P(x1,y1,z0),col);
  s.quad(P(x1,y0,z1),P(x1,y0,z0),P(x1,y1,z0),P(x1,y1,z1),col); s.quad(P(x0,y0,z0),P(x0,y0,z1),P(x0,y1,z1),P(x0,y1,z0),col);
  s.quad(P(x0,y1,z1),P(x1,y1,z1),P(x1,y1,z0),P(x0,y1,z0),top); if(bottom)s.quad(P(x0,y0,z0),P(x1,y0,z0),P(x1,y0,z1),P(x0,y0,z1),col)}
// 一棟。style: 0 切妻 1 陸屋根 2 片流れ 3 寄棟。jet=二階の張り出し。wrow=窓の絵の段（同じ日の家は同じ段）
function wing(s,M,cx,cz,w,d,y0,h,r,wall,roof,key,style=0,jet=0,wrow=-1){const P=(x,y,z)=>V(x,y,z).applyMatrix4(M);
  const x0=cx-w/2,x1=cx+w/2,z0=cz-d/2,z1=cz+d/2,ye=y0+h,yr=ye+r,o=.27; let top=ye;
  const floors=Math.max(1,Math.floor(h/1.15)), h1=h/floors, J=(jet&&floors>1)?jet:0;
  if(J){ box(s,M,x0+J,y0,z0+J,x1-J,y0+h1,z1-J,wall,wall,true); box(s,M,x0,y0+h1,z0,x1,ye,z1,wall,style==1?BASE:wall,true);
    for(let i=0;i<Math.max(2,Math.floor(w/.9));i++){const bx=x0+.15+i*(w-.3)/Math.max(1,Math.floor(w/.9)-1); box(s,M,bx-.05,y0+h1-.12,z1-J,bx+.05,y0+h1,z1+.1,BASE,BASE,true)} }  // 張り出しを受ける梁の端
  else box(s,M,x0,y0,z0,x1,ye,z1,wall,style==1?BASE:wall,true);
  if(style==0){ top=yr;
    s.tri(P(x0,ye,z1),P(x0,yr,cz),P(x0,ye,z0),wall); s.tri(P(x1,ye,z0),P(x1,yr,cz),P(x1,ye,z1),wall);
    s.quad(P(x0-o,ye-o*r/(d/2),z1+o),P(x1+o,ye-o*r/(d/2),z1+o),P(x1+o,yr,cz),P(x0-o,yr,cz),roof);
    s.quad(P(x1+o,ye-o*r/(d/2),z0-o),P(x0-o,ye-o*r/(d/2),z0-o),P(x0-o,yr,cz),P(x1+o,yr,cz),roof) }
  else if(style==1){ const t=.09,ph=.22; top=ye+ph;
    box(s,M,x0,ye,z1-t,x1,ye+ph,z1,wall,BASE,false); box(s,M,x0,ye,z0,x1,ye+ph,z0+t,wall,BASE,false); box(s,M,x0,ye,z0,x0+t,ye+ph,z1,wall,BASE,false); box(s,M,x1-t,ye,z0,x1,ye+ph,z1,wall,BASE,false) }
  else if(style==2){ const rr=r*.8; top=ye+rr;
    s.quad(P(x0-o,ye-.05,z1+o),P(x1+o,ye-.05,z1+o),P(x1+o,ye+rr,z0-o),P(x0-o,ye+rr,z0-o),roof);
    s.tri(P(x0,ye,z1),P(x0,ye+rr,z0),P(x0,ye,z0),wall); s.tri(P(x1,ye,z0),P(x1,ye+rr,z0),P(x1,ye,z1),wall);
    s.quad(P(x1,ye,z0),P(x0,ye,z0),P(x0,ye+rr,z0),P(x1,ye+rr,z0),wall) }
  else { top=yr; const k=Math.min(d/2,w/2-.05), ya=ye-.06;   // 寄棟: 棟を両端から奥行きの半分だけ縮める
    s.quad(P(x0-o,ya,z1+o),P(x1+o,ya,z1+o),P(x1-k,yr,cz),P(x0+k,yr,cz),roof); s.quad(P(x1+o,ya,z0-o),P(x0-o,ya,z0-o),P(x0+k,yr,cz),P(x1-k,yr,cz),roof);
    s.tri(P(x0-o,ya,z0-o),P(x0-o,ya,z1+o),P(x0+k,yr,cz),roof); s.tri(P(x1+o,ya,z1+o),P(x1+o,ya,z0-o),P(x1-k,yr,cz),roof) }
  const e=.012, nf=Math.max(1,Math.floor(w/1.25)), wk=(k2)=>wrow<0?k2:'r'+wrow+'c'+Math.floor(hash(k2,5)*3);
  for(let f=0;f<floors;f++)for(let i=0;i<nf;i++){ if(hash(key,90+f*7+i)<.3)continue; const zf=(J&&f==0)?z1-J:z1, zb=(J&&f==0)?z0+J:z0;
    const wx=x0+(i+.5)*w/nf+(hash(key,61+i*3+f)-.5)*.2, wy=y0+(f+.52)*h/floors, tall=hash(key,65+i+f*3)<.2, ww=.15+.12*hash(key,60+i), wh=tall?.46:.22+.14*hash(key,70+f+i), fw=ww+.07, fh=wh+.07;
    s.win(P(wx-fw,wy-fh,zf+e),P(wx+fw,wy-fh,zf+e),P(wx+fw,wy+fh,zf+e),P(wx-fw,wy+fh,zf+e),wk(key+'f'+f+i)); if(hash(key,97+f*3+i)<.55)box(s,M,wx-fw-.03,wy-fh-.05,zf,wx+fw+.03,wy-fh,zf+.09,BASE,BASE,true);
    if(hash(key,95+f*5+i)<.6)s.win(P(wx+fw,wy-fh,zb-e),P(wx-fw,wy-fh,zb-e),P(wx-fw,wy+fh,zb-e),P(wx+fw,wy+fh,zb-e),wk(key+'b'+f+i))}
  for(let f=J?1:0;f<floors;f++){ if(hash(key,40+f)<.45)continue; const wy=y0+(f+.52)*h/floors,ww=.17,wh=.28,zz=cz+(hash(key,44+f)-.5)*d*.4;
    s.win(P(x1+e,wy-wh-.07,zz+ww+.07),P(x1+e,wy-wh-.07,zz-ww-.07),P(x1+e,wy+wh+.07,zz-ww-.07),P(x1+e,wy+wh+.07,zz+ww+.07),wk(key+'r'+f));
    if(hash(key,47+f)<.5)s.win(P(x0-e,wy-wh-.07,zz-ww-.07),P(x0-e,wy-wh-.07,zz+ww+.07),P(x0-e,wy+wh+.07,zz+ww+.07),P(x0-e,wy+wh+.07,zz-ww-.07),wk(key+'l'+f))}
  return top }
// 地面から離れた跡: 床の下に残った基礎の束と、土の塊
function clod(s,M,key,w,d){const P=(x,y,z)=>V(x,y,z).applyMatrix4(M); const n=9, dep=.55+hash(key,200)*.9, ring=[],mid=[], ox=(hash(key,201)-.5)*w*.3, oz=(hash(key,202)-.5)*d*.3;
  for(let i=0;i<n;i++){const a=i/n*6.2832, r1=.5+.22*hash(key,210+i), r2=.22+.2*hash(key,230+i);
    ring.push(P(ox+Math.cos(a)*w/2*r1,-.27,oz+Math.sin(a)*d/2*r1)); mid.push(P(ox+Math.cos(a)*w/2*r2,-.27-dep*(.35+.3*hash(key,250+i)),oz+Math.sin(a)*d/2*r2))}
  const tip=P(ox+(hash(key,270)-.5)*w*.2,-.27-dep,oz+(hash(key,271)-.5)*d*.2);
  for(let i=0;i<n;i++){const j=(i+1)%n, c=EARTH[Math.floor(hash(key,280+i)*3)]; s.quad(ring[j],ring[i],mid[i],mid[j],c); s.tri(mid[j],mid[i],tip,EARTH[Math.floor(hash(key,290+i)*3)])}
  for(let i=0;i<4;i++){ if(hash(key,300+i)<.35)continue; const x=(i%2?1:-1)*w*.36,z=(i<2?1:-1)*d*.34,l=.25+.5*hash(key,305+i); box(s,M,x-.09,-.14-l-dep*.3,z-.09,x+.09,-.14,z+.09,BASE,BASE,true)}
  return dep }
// 家は少ない部品の掛け算で作る（平面5 × 屋根4 × 張り出し × 継ぎ足し5 × 輪郭の小物）。種は乱数でなく記録から取る:
//   大きさ=書き出しの長さ（地に着いた家は指された回数）、継ぎ足しの数=指しているページの数、大きな窓=画像のあるページ、
//   屋根と壁の色と窓の型=作った日（同じ日の家は同じ手）、傾き=作ってからの日数。平面の型と細かな寸法だけがページごとの景色
// records: id -> {day, ex, img, out, age, kind, td}. Returns house(soup, matrix, id, weight, floating).
export function houseBuilder(REC){
const ROT90=new THREE.Matrix4().makeRotationY(Math.PI/2);
function house(s,M0,key,w,floating){ const R=REC[key]||{day:0,ex:60,img:0,out:0,age:0}, fam='fam'+R.day;
  const k=Math.sqrt(Math.max(1,w)), wi=Math.floor(hash(fam,1)*5), ri=Math.floor(hash(fam,2)*5), wall=WALL[wi], roof=ROOF[ri], wrow=Math.floor(hash(fam,3)*8);
  const FAM=f=>{const fr=hash(f,4);return {wi:Math.floor(hash(f,1)*5),ri:Math.floor(hash(f,2)*5),wrow:Math.floor(hash(f,3)*8),rstyle:fr<.24?0:fr<.36?3:fr<.70?2:1,pitch:.3+hash(f,6)*.75}};
  const fr=hash(fam,4), rstyle=FAM(fam).rstyle, jet=hash(fam,5)<.4?.13:0, pitch=FAM(fam).pitch, near=R.kind!='drift'||R.age<5;
  const sz=floating?.62+.8*Math.min(1,R.ex/180):.9+.25*Math.min(1,R.ex/180);
  // 経年: 古い家ほどわずかに傾く（頂点側の変形。形のデータは増えない）
  const lean=Math.min(1,R.age/27)*.07, la=hash(key,16)*6.28, SH=new THREE.Matrix4().set(1,lean*Math.cos(la),0,0, 0,1,0,0, 0,lean*Math.sin(la),1,0, 0,0,0,1), M=M0.clone().multiply(SH);
  let bw=(1.7+hash(key,3)*1.3)*(.8+.34*k)*sz, bd=(1.5+hash(key,4)*.8)*(.8+.3*k)*sz, bh=(1.25+hash(key,5)*1.6)*(.9+.12*k)*sz, r=(.45+.35*pitch)*sz*(rstyle==3?1.15:1);
  const pl=hash(key,14), plan=pl<.34?0:pl<.58?1:pl<.72?2:pl<.86?3:4, mir=hash(key,15)<.5?1:-1;   // 0 一棟 1 L 2 T 3 U 4 段々
  if(plan==0&&hash(key,17)<.3){bw*=.7; bh*=1.6} else if(plan==0&&hash(key,17)<.55){bw*=1.5; bh*=.75}
  // A house that is a few pixels in every view: one mass with its roof's colour on top, and a wedge of earth.
  if(R.tiny){ const dep=.55+hash(key,200)*.9, P=(x,y,z)=>V(x,y,z).applyMatrix4(M), tip=P((hash(key,270)-.5)*bw*.2,-dep,(hash(key,271)-.5)*bd*.2), c=[P(-bw*.3,0,-bd*.3),P(bw*.3,0,-bd*.3),P(bw*.3,0,bd*.3),P(-bw*.3,0,bd*.3)];
    box(s,M,-bw/2,0,-bd/2,bw/2,bh+r*.5,bd/2,wall,roof,true); for(let i=0;i<4;i++)s.tri(c[(i+1)%4],c[i],tip,EARTH[i%3]);
    return {top:bh+r*.5, w:bw, d:bd, h:bh+r, dep} }
  let y0=0; if(!floating&&w>=3){const p=.25+.07*k; box(s,M,-bw/2-.5,0,-bd/2-.5,bw/2+.5,p,bd/2+.5,BASE,BASE,false); y0=p}
  let top, fw=bw, fd=bd;
  if(plan==4){ // 段々: 下を .4 か .6 で切り、上を .75〜.9 に縮めて載せる
    const cut=hash(key,18)<.5?.42:.58, sc=.75+.15*hash(key,19); wing(s,M,0,0,bw,bd,y0,bh*cut*1.5,0,wall,roof,key,1,jet,wrow);
    top=wing(s,M,(hash(key,21)-.5)*bw*(1-sc),(hash(key,22)-.5)*bd*(1-sc),bw*sc,bd*sc,y0+bh*cut*1.5,bh*(1-cut)*1.5,r,WALL[(wi+1)%5],roof,key+'u',rstyle,0,wrow) }
  else { top=wing(s,M,0,0,bw,bd,y0,bh,r,wall,roof,key,rstyle,jet,wrow);
    const MW=M.clone().multiply(ROT90), arms=plan==1?[mir]:plan==2?[0]:plan==3?[1,-1]:[];
    for(const a of arms){ const aw=bd*(.75+.5*hash(key,23+a)), ad=bw*(.3+.14*hash(key,25+a)), low=hash(key,27+a)<.25?.7:1, ax=-(bd/2+aw/2-.05)*(hash(key,29)<.5||plan==2?1:-1), az=a*(bw/2-ad/2);
      wing(s,MW,ax,az,aw,ad,y0,bh*low,r*.85*low,hash(key,31+a)<.3?WALL[(wi+2)%5]:wall,roof,key+'a'+a,rstyle,0,wrow); fd=Math.max(fd,bd+aw*2*.5) } }
  // 継ぎ足し: 指しているページの数だけ。差し掛け、出窓、外階段、張り出し、屋上の小屋のどれか
  const nadd=Math.min(4,R.out);
  for(let i=0;i<nadd;i++){ const t=Math.floor(hash(key,110+i)*5), side=i%2?1:-1;
    if(t==0||t==4&&!(rstyle==1||plan==4)){const F=FAM('fam'+(R.td&&R.td[i]!=null?R.td[i]:R.day)), turn=hash(key,132+i)<.5, MM=turn?M.clone().multiply(ROT90):M, ww=bw*(.45+.4*hash(key,120+i)), wd=bd*(.55+.4*hash(key,121+i)), hh=bh*(.55+.6*hash(key,123+i));
      const px=turn?(hash(key,122+i)-.5)*bd*.5:side*(bw/2+ww/2-.25*ww), pz=turn?side*(bw/2+wd/2-.3*wd):(hash(key,122+i)-.5)*bd*.6;
      top=Math.max(top,wing(s,MM,px,pz,ww,wd,y0+(floating?0:0),hh,(.45+.35*F.pitch)*sz*.8,WALL[F.wi],ROOF[F.ri],key+'w'+i,F.rstyle,hash(key,133+i)<.3?.12:0,F.wrow)); fw=Math.max(fw,bw+ww*1.6); fd=Math.max(fd,bd+wd*1.2)}
    else if(t==1){const bx=(hash(key,124+i)-.5)*bw*.5, by=y0+bh*(.35+.3*hash(key,125+i)), bwid=.5+.4*hash(key,126+i); box(s,M,bx-bwid/2,by,bd/2,bx+bwid/2,by+.62,bd/2+.34,WALL[(wi+2)%5],roof,true); s.win(V(bx-bwid/2+.06,by+.08,bd/2+.35).applyMatrix4(M),V(bx+bwid/2-.06,by+.08,bd/2+.35).applyMatrix4(M),V(bx+bwid/2-.06,by+.56,bd/2+.35).applyMatrix4(M),V(bx-bwid/2+.06,by+.56,bd/2+.35).applyMatrix4(M),'r'+wrow+'c1')}
    else if(t==2){const n=6, sx=side*(bw/2+.22), hh=Math.min(bh*.62,1.5); for(let j=0;j<n;j++)box(s,M,sx-.2,y0,-bd/2+.15+j*.27,sx+.2,y0+hh*(j+1)/n,-bd/2+.15+(j+1)*.27,BASE,BASE,false); box(s,M,sx-.22,y0+hh-.06,-bd/2+.15+n*.27,sx+.22,y0+hh,-bd/2+.15+n*.27+.5,BASE,BASE,true); fw=Math.max(fw,bw+.9)}
    else if(t==3){const bx=(hash(key,127+i)-.5)*bw*.3, by=y0+bh*(.5+.2*hash(key,128+i)); box(s,M,bx-.6,by,-bd/2-.42,bx+.6,by+.06,-bd/2,BASE,BASE,true); box(s,M,bx-.6,by+.06,-bd/2-.42,bx+.6,by+.36,-bd/2-.38,BASE,BASE,false)}
    else if(rstyle==1||plan==4){const cx=(hash(key,129+i)-.5)*bw*.4; top=Math.max(top,wing(s,M,cx,(hash(key,130+i)-.5)*bd*.3,bw*.34,bd*.4,y0+bh,.75*sz,.3*sz,WALL[(wi+3)%5],roof,key+'r'+i,2,0,wrow))}
    else {const dx=(hash(key,131+i)-.5)*bw*.5, dw=.5*sz; box(s,M,dx-dw/2,y0+bh+r*.15,bd/2*.2,dx+dw/2,y0+bh+r*.75,bd/2*.75,wall,roof,false); s.win(V(dx-dw/2+.05,y0+bh+r*.25,bd/2*.75+.012).applyMatrix4(M),V(dx+dw/2-.05,y0+bh+r*.25,bd/2*.75+.012).applyMatrix4(M),V(dx+dw/2-.05,y0+bh+r*.7,bd/2*.75+.012).applyMatrix4(M),V(dx-dw/2+.05,y0+bh+r*.7,bd/2*.75+.012).applyMatrix4(M),'r'+wrow+'c0')} }   // 屋根窓
  // 画像のあるページ: 一階に大きな窓
  if(R.img){const gw=Math.min(bw*.36,1.1), gx=(hash(key,140)-.5)*bw*.3, zf=bd/2-(jet&&Math.floor(bh/1.15)>1&&plan!=4?jet:0)+.02, gy=y0+.12, gh=Math.min(.95,bh*.5); s.win(V(gx-gw,gy,zf).applyMatrix4(M),V(gx+gw,gy,zf).applyMatrix4(M),V(gx+gw,gy+gh,zf).applyMatrix4(M),V(gx-gw,gy+gh,zf).applyMatrix4(M),'r'+wrow+'c2'); const P=(x,y,z)=>V(x,y,z).applyMatrix4(M); s.quad(P(gx-gw-.15,gy+gh+.05,zf+.5),P(gx+gw+.15,gy+gh+.05,zf+.5),P(gx+gw+.15,gy+gh+.28,zf),P(gx-gw-.15,gy+gh+.28,zf),roof); s.quad(P(gx+gw+.15,gy+gh+.05,zf+.5),P(gx-gw-.15,gy+gh+.05,zf+.5),P(gx-gw-.15,gy+gh+.28,zf),P(gx+gw+.15,gy+gh+.28,zf),roof)}
  // 輪郭の小物: 煙突は同じ日の家がそろって持つか持たないか
  if(rstyle!=1&&plan!=4&&hash(fam,7)<.6&&hash(key,8)<.75){const cx=(hash(key,9)-.5)*bw*.5; box(s,M,cx-.14,y0+bh+.1,-.14,cx+.14,y0+bh+r+.45,.14,BASE,BASE,false); top=Math.max(top,y0+bh+r+.45)}
  if(near){ const P=(x,y,z)=>V(x,y,z).applyMatrix4(M), two=(a,b,c,d,col)=>{s.quad(a,b,c,d,col);s.quad(b,a,d,c,col)};
    for(let i=0;i<3;i++){ if(hash(key,150+i)<.45)continue; const pw=.35+.5*hash(key,151+i), ph=.4+.6*hash(key,152+i), px=(hash(key,153+i)-.5)*(bw-pw), py=y0+.2+hash(key,154+i)*(bh-ph-.2), zf=(i%2?-1:1)*(bd/2+.025), col=WALL[(wi+2+i)%5];   // 継ぎ当ての板
      if(i%2)s.quad(P(px+pw/2,py,zf),P(px-pw/2,py,zf),P(px-pw/2,py+ph,zf),P(px+pw/2,py+ph,zf),col); else if(!jet)s.quad(P(px-pw/2,py,zf),P(px+pw/2,py,zf),P(px+pw/2,py+ph,zf),P(px-pw/2,py+ph,zf),col) }
    if(hash(key,160)<.55){ const px=bw/2+.05, pz=(hash(key,161)-.5)*bd*.7; box(s,M,px,y0,pz-.045,px+.09,y0+bh*(.6+.4*hash(key,162)),pz+.045,BASE,BASE,true); box(s,M,px,y0+bh*.3,pz-.045,px+.09,y0+bh*.3+.09,pz+.5,BASE,BASE,true) }   // 竪の管と横引き
    if(hash(key,163)<.4){ const py=y0+bh*(.5+.25*hash(key,164)), px=(hash(key,165)-.5)*bw*.3, dz=-bd/2, dw=.75, dd=.7;                                    // 台と斜めの支え
      box(s,M,px-dw,py,dz-dd,px+dw,py+.07,dz,BASE,BASE,true); for(const e of [-1,1]){ two(P(px+e*dw*.85-.04,py,dz-dd*.9),P(px+e*dw*.85+.04,py,dz-dd*.9),P(px+e*dw*.85+.04,py-.7,dz),P(px+e*dw*.85-.04,py-.7,dz),BASE); box(s,M,px+e*dw-.03,py+.07,dz-dd,px+e*dw+.03,py+.5,dz-dd+.06,BASE,BASE,false) }
      box(s,M,px-dw,py+.44,dz-dd,px+dw,py+.5,dz-dd+.05,BASE,BASE,false);
      for(let j=0;j<3;j++){ if(hash(key,170+j)<.3)continue; const lx=px-dw*.7+j*dw*.6, lw=.2+.15*hash(key,173+j), lh=.25+.2*hash(key,176+j); two(P(lx,py+.44-lh,dz-dd+.02),P(lx+lw,py+.44-lh,dz-dd+.02),P(lx+lw,py+.44,dz-dd+.02),P(lx,py+.44,dz-dd+.02),WALL[(wi+1+j)%5]) } }   // 物干し
    if(hash(key,180)<.3&&rstyle!=1){ const cx=(hash(key,181)-.5)*bw*.6; box(s,M,cx-.05,y0+bh,-bd*.2,cx+.05,y0+bh+r+.9,-bd*.2+.1,BASE,BASE,false) } }                 // 細い煙出し
  let dep=0;
  if(floating){ const P=(x,y,z)=>V(x,y,z).applyMatrix4(M); box(s,M,-bw/2-.12,-.14,-bd/2-.12,bw/2+.12,0,bd/2+.12,BASE,BASE,true);
    // 床下: 根太、大引、ちぎれた管、床の開口。浮いた家でいちばん見える面
    // A house too far to show its underside keeps the plate and the earth only.
    if(!R.far){
    const nj=Math.max(3,Math.floor(bw/.42)); for(let i=0;i<nj;i++){const jx=-bw/2+.1+i*(bw-.2)/(nj-1); box(s,M,jx-.035,-.27,-bd/2-.05,jx+.035,-.14,bd/2+.05,WALL[2],WALL[2],true)}
    for(const e of [-.3,.3])box(s,M,-bw/2-.08,-.36,e*bd-.05,bw/2+.08,-.27,e*bd+.05,BASE,BASE,true);
    for(let i=0;i<3;i++){ if(hash(key,190+i)<.4)continue; const px=(hash(key,191+i)-.5)*bw*.8, pz=(hash(key,192+i)-.5)*bd*.8, l=.3+.9*hash(key,193+i), sk=(hash(key,194+i)-.5)*.5; s.quad(P(px-.04,-.3,pz),P(px+.04,-.3,pz),P(px+.04+sk,-.3-l,pz+sk*.5),P(px-.04+sk,-.3-l,pz+sk*.5),EARTH[1]); s.quad(P(px+.04,-.3,pz),P(px-.04,-.3,pz),P(px-.04+sk,-.3-l,pz+sk*.5),P(px+.04+sk,-.3-l,pz+sk*.5),EARTH[1]); s.quad(P(px,-.3,pz-.04),P(px,-.3,pz+.04),P(px+sk,-.3-l,pz+.04+sk*.5),P(px+sk,-.3-l,pz-.04+sk*.5),EARTH[0]); s.quad(P(px,-.3,pz+.04),P(px,-.3,pz-.04),P(px+sk,-.3-l,pz-.04+sk*.5),P(px+sk,-.3-l,pz+.04+sk*.5),EARTH[0]) }
    if(hash(key,197)<.5){const ox=(hash(key,198)-.5)*bw*.5, oz=(hash(key,199)-.5)*bd*.5; s.quad(P(ox-.22,-.142,oz-.22),P(ox+.22,-.142,oz-.22),P(ox+.22,-.142,oz+.22),P(ox-.22,-.142,oz+.22),WIN)}
    }
    dep=clod(s,M,key,bw,bd) }
  else if(w>=2){ box(s,M,-.16,top-.2,-.16,.16,top+.35,.16,BASE,BASE,false); top+=.35 }
  return {top, w:fw, d:fd, h:bh+r, dep}; }
  return house}
