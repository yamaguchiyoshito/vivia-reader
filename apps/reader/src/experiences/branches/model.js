// 冬の枝 — pure model. The words that are linked to but not yet written sit at the tips of
// bare branches; the pages that point at one word are limbs round the open sky above it.
// The trees themselves are scenery (data/branch-shapes.json, grown once by
// scripts/build-branch-shapes.mjs): no tree, limb or twig stands for an article.

// ---- the words ------------------------------------------------------------------------------
// A word is unwritten when a page links to a title that no page has. railway: [{id,title,links}].
// Returns the words with the pages that point at them, most pointed-at first.
// Titles are compared as Cosense compares them: letter case, spaces and underscores do not count.
const titleKey=title=>title.toLowerCase().replace(/[ _]/g,'');
export function unwrittenWords(railway){
  const pages=Array.isArray(railway)?railway.filter(page=>page&&typeof page.title==='string'):[];
  const written=new Set(pages.map(page=>titleKey(page.title))),byWord=new Map();
  for(const page of pages){
    const seen=new Set();
    for(const link of Array.isArray(page.links)?page.links:[]){
      if(typeof link!=='string'||!link)continue;const key=titleKey(link);
      if(!key||written.has(key)||seen.has(key))continue;seen.add(key);
      let entry=byWord.get(key);if(!entry)byWord.set(key,entry={word:link,pages:[]});
      entry.pages.push({id:page.id,title:page.title});
    }
  }
  return [...byWord.values()].sort((a,b)=>b.pages.length-a.pages.length||(a.word<b.word?-1:a.word>b.word?1:0));
}
export const pointingPages=words=>new Set(words.flatMap(entry=>entry.pages.map(page=>page.id))).size;

// ---- the stored shapes ----------------------------------------------------------------------
const Q=64,RQ=2000; // positions in 1/64 of a unit, radii in 1/2000
const bytesToText=bytes=>{let text='';for(let i=0;i<bytes.length;i+=0x8000)text+=String.fromCharCode(...bytes.subarray(i,i+0x8000));return btoa(text)};
const textToBytes=text=>{const raw=atob(text),bytes=new Uint8Array(raw.length);for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);return bytes};
const pack=array=>bytesToText(new Uint8Array(array.buffer,array.byteOffset,array.byteLength));
// Keeps the living wood of a grown world (tools/branches/grow.mjs). Parents come before children.
export function encodeShape(world,extra={}){
  const N=world.x.length,index=new Int32Array(N).fill(-1);let n=0;
  for(let i=0;i<N;i++)if(world.dead[i]!==1&&(world.p[i]<0||index[world.p[i]]>=0))index[i]=n++;
  const xyz=new Int16Array(n*3),p=new Int32Array(n),r=new Uint16Array(n),t=new Uint8Array(n);
  for(let i=0;i<N;i++){const k=index[i];if(k<0)continue;const parent=world.p[i];
    xyz[k*3]=Math.round(world.x[i]*Q);xyz[k*3+1]=Math.round(world.y[i]*Q);xyz[k*3+2]=Math.round(world.z[i]*Q);
    p[k]=parent<0?-1:index[parent];r[k]=Math.min(65535,Math.round(world.r[i]*RQ));
    // bit 7: this node continues its parent's axis; bit 6: a dead stub, which carries no word
    t[k]=world.t[i]|(parent>=0&&world.main[parent]===i?128:0)|(world.dead[i]===2?64:0)}
  const out={n,xyz:pack(xyz),p:pack(p),r:pack(r),t:pack(t),bases:world.trees.map(tree=>Math.round(tree.base*100)/100)};
  if(extra.near!==undefined)out.near=extra.near;
  if(extra.tips)out.tips=extra.tips.map(i=>index[i]);
  return out;
}
export function decodeShape(stored){
  const n=stored.n,raw=textToBytes(stored.xyz),xyz=new Int16Array(raw.buffer,0,n*3);
  const p=new Int32Array(textToBytes(stored.p).buffer,0,n),rq=new Uint16Array(textToBytes(stored.r).buffer,0,n),tq=textToBytes(stored.t);
  const x=new Float32Array(n),y=new Float32Array(n),z=new Float32Array(n),r=new Float32Array(n),t=new Uint8Array(n),main=new Int32Array(n).fill(-1),leaf=new Uint8Array(n).fill(1);
  for(let i=0;i<n;i++){x[i]=xyz[i*3]/Q;y[i]=xyz[i*3+1]/Q;z[i]=xyz[i*3+2]/Q;r[i]=rq[i]/RQ;t[i]=tq[i]&63;
    if(p[i]>=0){leaf[p[i]]=0;if(tq[i]&128)main[p[i]]=i}if(tq[i]&64)leaf[i]=0}
  return {n,x,y,z,p,r,t,main,leaf,bases:stored.bases,near:stored.near??0,tips:stored.tips??[],trees:stored.bases.length};
}
export function pathFromRoot(shape,tip){const path=[];for(let k=tip;k>=0;k=shape.p[k])path.push(k);return path.reverse()}

// ---- the two views --------------------------------------------------------------------------
// Both are laid out for 1440 x 900 and fitted to the stage. A narrow stage looks at the tall tree.
export const VIEW=Object.freeze({
  grove:{fog:380,deep:.34,mix:[232,236,225]},
  sky:{fog:170,deep:.34,mix:[236,238,228]}
});
function look(pos,at,f,fish){
  const F=[at[0]-pos[0],at[1]-pos[1],at[2]-pos[2]],m=Math.hypot(...F);F[0]/=m;F[1]/=m;F[2]/=m;
  const up=Math.abs(F[1])>.99?[0,0,1]:[0,1,0];
  const R=[up[1]*F[2]-up[2]*F[1],up[2]*F[0]-up[0]*F[2],up[0]*F[1]-up[1]*F[0]],rm=Math.hypot(...R);R[0]/=rm;R[1]/=rm;R[2]/=rm;
  const U=[F[1]*R[2]-F[2]*R[1],F[2]*R[0]-F[0]*R[2],F[0]*R[1]-F[1]*R[0]];
  return {pos,F,R,U,f,fish};
}
export function camera(view,W,H){
  const narrow=W<H;
  if(view==='sky')return look([0,1.5,0],[0,100,.001],narrow?W*.9:W/2.4,true); // 見上げる: equidistant, so the trunks run to the middle
  return narrow?look([-10,1.7,4],[-12,50,90],W*1.35,false):look([0,1.7,8],[4,42,90],W/1.6,false);
}
// Screen position and distance of every node. out: {sx,sy,sz} of length shape.n.
export function project(shape,cam,W,H,out={}){
  const n=shape.n,sx=out.sx?.length===n?out.sx:new Float32Array(n),sy=out.sy?.length===n?out.sy:new Float32Array(n),sz=out.sz?.length===n?out.sz:new Float32Array(n);
  const {pos,F,R,U,f,fish}=cam;
  for(let i=0;i<n;i++){
    const x=shape.x[i]-pos[0],y=shape.y[i]-pos[1],z=shape.z[i]-pos[2],d=x*F[0]+y*F[1]+z*F[2],a=x*R[0]+y*R[1]+z*R[2],b=x*U[0]+y*U[1]+z*U[2];
    if(fish){const dist=Math.hypot(x,y,z)||1e-6,h=Math.hypot(a,b)||1e-9,th=Math.acos(Math.max(-1,Math.min(1,d/dist)));sz[i]=Math.max(.6,dist);sx[i]=W/2+f*th*a/h;sy[i]=H/2-f*th*b/h}
    else{sz[i]=d;if(d>=.5){sx[i]=W/2+f*a/d;sy[i]=H/2-f*b/d}}
  }
  return {sx,sy,sz,f};
}

// ---- words on tips --------------------------------------------------------------------------
// The words sit on twig tips of the near trees, spread as far apart as the trees allow, so that
// each can be touched. The more pages point at a word, the higher its tip. Returns tip nodes,
// highest first; words (most pointed-at first) take them in order.
export function wordTips(shape,proj,W,H,count){
  const {sx,sy,sz}=proj,found=[];
  for(let i=0;i<shape.n;i++)if(shape.leaf[i]&&shape.t[i]<shape.near&&sz[i]>=.5&&sx[i]>20&&sx[i]<W-20&&sy[i]>56&&sy[i]<H*.8&&shape.y[i]>shape.bases[shape.t[i]]*.8)found.push(i);
  if(!found.length)return [];
  const chosen=[],dist=new Float32Array(found.length).fill(Infinity);
  let next=0;for(let k=1;k<found.length;k++)if(sy[found[k]]<sy[found[next]])next=k;
  while(chosen.length<Math.min(count,found.length)){
    const i=found[next];chosen.push(i);dist[next]=-1;let far=-1;
    for(let k=0;k<found.length;k++){if(dist[k]<0)continue;const d=Math.hypot(sx[found[k]]-sx[i],sy[found[k]]-sy[i]);if(d<dist[k])dist[k]=d;if(far<0||dist[k]>dist[far])far=k}
    if(far<0)break;next=far;
  }
  return chosen.sort((a,b)=>sy[a]-sy[b]||a-b);
}
// The nearest of the given nodes to a point, within reach (the touch target is wider than the twig).
export function nearest(nodes,proj,x,y,reach){
  let best=-1,bd=reach;
  for(let k=0;k<nodes.length;k++){const d=Math.hypot(proj.sx[nodes[k]]-x,proj.sy[nodes[k]]-y);if(d<bd){bd=d;best=k}}
  return best;
}
// Which of the ring's limbs the pages of one word stand on: spread evenly round the opening.
export function ringLimbs(pages,ring){
  const n=Math.min(pages,ring),out=[];
  for(let k=0;k<n;k++)out.push(Math.floor((k+.5)*ring/n)%ring);
  return out;
}

// ---- time -----------------------------------------------------------------------------------
// Choosing: the rest draws back toward the mist while one limb stays, from the root to the tip;
// then the word. Looking up: one move of the gaze. Reduced motion shows the end state at once.
export const TIMING=Object.freeze({recede:700,reveal:1100,tag:300,lookUp:1300,reduced:140});
export const ease=u=>u<=0?0:u>=1?1:u*u*(3-2*u);
export const RECEDE=.42;
