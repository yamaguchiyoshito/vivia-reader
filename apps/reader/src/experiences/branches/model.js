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
// Each node is seven bytes: its step from its parent (three signed bytes, 1/32 of a unit), how
// many places back its parent is (two bytes; the nodes of a tree are stored depth first), its
// radius on a logarithmic scale (one byte) and its flags (one byte). Roots carry their place.
const STEP=32,R_MIN=.02,R_SPAN=Math.log(6/.02),AXIS=1,STUB=2,ROOT=4;
const bytesToText=bytes=>{let text='';for(let i=0;i<bytes.length;i+=0x8000)text+=String.fromCharCode(...bytes.subarray(i,i+0x8000));return btoa(text)};
const textToBytes=text=>{const raw=atob(text),bytes=new Uint8Array(raw.length);for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);return bytes};
// Keeps the living wood of a grown world (tools/branches/grow.mjs). keep(i): leave a node (and what hangs from it) out.
export function encodeShape(world,extra={}){
  const N=world.x.length,kids=Array.from({length:N},()=>[]),roots=[];
  const alive=i=>world.dead[i]!==1&&(!extra.keep||extra.keep(i));
  for(let i=0;i<N;i++){if(!alive(i))continue;const parent=world.p[i];if(parent<0)roots.push(i);else kids[parent].push(i)}
  const order=[],index=new Int32Array(N).fill(-1);
  for(const root of roots){const stack=[root];while(stack.length){const i=stack.pop();index[i]=order.length;order.push(i);for(let k=kids[i].length-1;k>=0;k--)stack.push(kids[i][k])}}
  const n=order.length,bytes=new Uint8Array(n*7),at=new Float64Array(n*3),view=new DataView(bytes.buffer),rootsOut=[];
  for(let k=0;k<n;k++){
    const i=order[k],parent=world.p[i],q=parent<0?-1:index[parent],o=k*7;let flags=world.dead[i]===2?STUB:0;
    if(q<0){flags|=ROOT;at[k*3]=world.x[i];at[k*3+1]=world.y[i];at[k*3+2]=world.z[i];rootsOut.push([world.t[i],...[world.x[i],world.y[i],world.z[i]].map(v=>Math.round(v*100)/100)]);
      for(let c=0;c<3;c++)at[k*3+c]=rootsOut[rootsOut.length-1][c+1]}
    else{
      if(k-q>65535)throw new Error('branch shape: a parent is too far back to store');
      const here=[world.x[i],world.y[i],world.z[i]];
      for(let c=0;c<3;c++){const step=Math.round((here[c]-at[q*3+c])*STEP);if(step<-127||step>127)throw new Error('branch shape: a step is too long to store');view.setInt8(o+c,step);at[k*3+c]=at[q*3+c]+step/STEP}
      view.setUint16(o+3,k-q,true);if(world.main[parent]===i)flags|=AXIS}
    bytes[o+5]=Math.max(0,Math.min(255,Math.round(Math.log(Math.max(R_MIN,world.r[i])/R_MIN)/R_SPAN*255)));bytes[o+6]=flags}
  const out={n,nodes:bytesToText(bytes),roots:rootsOut,bases:world.trees.map(tree=>Math.round(tree.base*100)/100)};
  if(extra.near!==undefined)out.near=extra.near;
  if(extra.tips)out.tips=extra.tips.map(i=>index[i]);
  return out;
}
export function decodeShape(stored){
  const n=stored.n,bytes=textToBytes(stored.nodes),view=new DataView(bytes.buffer);
  const x=new Float32Array(n),y=new Float32Array(n),z=new Float32Array(n),r=new Float32Array(n),t=new Uint8Array(n),p=new Int32Array(n).fill(-1),main=new Int32Array(n).fill(-1),leaf=new Uint8Array(n).fill(1);
  let root=-1;
  for(let i=0;i<n;i++){
    const o=i*7,flags=bytes[o+6];r[i]=R_MIN*Math.exp(bytes[o+5]/255*R_SPAN);
    if(flags&ROOT){const [tree,rx,ry,rz]=stored.roots[++root];t[i]=tree;x[i]=rx;y[i]=ry;z[i]=rz}
    else{const q=i-view.getUint16(o+3,true);p[i]=q;t[i]=t[q];x[i]=x[q]+view.getInt8(o)/STEP;y[i]=y[q]+view.getInt8(o+1)/STEP;z[i]=z[q]+view.getInt8(o+2)/STEP;leaf[q]=0;if(flags&AXIS)main[q]=i}
    if(flags&STUB)leaf[i]=0}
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

// How far a tree that carries no page draws back in the sky. One page: the rest is a faint mist
// and the sky is wide. Thirteen: every tree is there and the opening is closed in. So the sky is
// as crowded as the word has been reached for.
export const emptiness=(pages,ring)=>ring<=1?0:.86*(1-Math.max(0,Math.min(1,(pages-1)/(ring-1))));

// ---- time -----------------------------------------------------------------------------------
// Choosing: the rest draws back toward the mist while one limb stays, from the root to the tip;
// then the word. Looking up: one move of the gaze. Reduced motion shows the end state at once.
export const TIMING=Object.freeze({recede:700,reveal:1100,tag:300,lookUp:1300,reduced:140});
export const ease=u=>u<=0?0:u>=1?1:u*u*(3-2*u);
export const RECEDE=.42;
