// Grows the trees of 冬の枝 once and stores their shapes in data/branch-shapes.json.
// The reader draws these shapes; it never grows a tree (growing takes seconds).
// The trees are scenery: no tree, limb or twig stands for an article. Run:
//   node scripts/build-branch-shapes.mjs
import {writeFileSync} from 'node:fs';
import {World} from '../tools/branches/grow.mjs';
import {encodeShape} from '../apps/reader/src/experiences/branches/model.js';

// Sparse crowns: the sky between the twigs is part of the picture.
const DN={density:.34,occupy:1.6,clump:.8,ragged:.42};
// The composition is laid out for a 1440 x 900 view; the reader fits it to the screen.
const W=1440,H=900,small=false;
// A limb that turns back on itself reads as a vine. Such limbs are found on the finished tree,
// and the same tree is grown again with them cut where they begin to turn; the wood is then
// finished afresh, so the cut ends taper like any other tip. Growth is deterministic, so the
// node numbers of one run name the same wood in the next.
function turnsBack(world){
  const cuts=[];
  for(let i=0;i<world.x.length;i++){
    if(world.dead[i]===1||world.r[i]<.045||world.p[i]<0)continue;const run=[i];let m=i;
    while(run.length<17&&world.main[m]>=0&&world.dead[world.main[m]]===0){m=world.main[m];run.push(m)}
    if(run.length<17)continue;const p=world.p[i],q=world.p[m];
    const ax=world.x[i]-world.x[p],ay=world.y[i]-world.y[p],az=world.z[i]-world.z[p],bx=world.x[m]-world.x[q],by=world.y[m]-world.y[q],bz=world.z[m]-world.z[q];
    if((ax*bx+ay*by+az*bz)/((Math.hypot(ax,ay,az)||1)*(Math.hypot(bx,by,bz)||1))<-.17)cuts.push(run[6])}
  return cuts;
}
function grow(seed,scene){
  const cuts=new Set();let result;
  for(let pass=0;pass<4;pass++){result=growOnce(seed,scene,cuts);const more=turnsBack(result.world).filter(i=>!cuts.has(i));if(!more.length)break;for(const i of more)cuts.add(i)}
  result.cut=cuts.size;result.left=turnsBack(result.world).length;return result;
}
function growOnce(seed,scene,cuts){
  const world=new World(seed),R=world.R,rr=(a,b)=>a+(b-a)*R();
  // ---- kinds of tree: the same growth rules, different temperaments
const vase=u=>(.22+.78*Math.pow(u,.75))*Math.sqrt(Math.max(0,1-Math.pow(u,7)));
const dome=u=>Math.pow(Math.sin(Math.PI*Math.min(1,u*.7+.12)),.6);
const flat=u=>Math.pow(Math.sin(Math.PI*Math.min(1,u*.55+.25)),.5);
const spire=u=>Math.sin(Math.PI*Math.min(1,u*.85+.08));
const K={
  keyaki:{base:13,h:38,rx:21,rz:21,shape:vase,lambda:.53,lambdaOld:.46,angle:.62,ranked:1,eta:.15,etaTrunk:.32,gnarl:.1,xi:1.1},
  konara:{base:9,h:30,rx:21,rz:21,shape:dome,lambda:.5,lambdaOld:.43,angle:1.0,ranked:0,eta:.03,etaTrunk:.25,gnarl:.2,xi:1.5},
  sakura:{base:6,h:20,rx:25,rz:25,shape:flat,lambda:.47,lambdaOld:.42,angle:1.1,ranked:0,eta:-.03,etaTrunk:.2,gnarl:.24,xi:1.3},
  young:{base:5,h:17,rx:7,rz:7,shape:spire,lambda:.6,lambdaOld:.55,angle:.8,ranked:1,eta:.1,etaTrunk:.35,gnarl:.2,xi:1},
  forest:{reach:6.5,base:24,h:22,rx:10.5,rz:10.5,shape:dome,lambda:.57,lambdaOld:.48,angle:.8,ranked:1,eta:.1,etaTrunk:.35,gnarl:.16,xi:1.2}};
function plant(kind,x,z,o={}){const k=K[kind],s=o.size||rr(.85,1.1),fine=o.fine!==undefined?o.fine:1;
  world.tree(Object.assign({x,z,lean:o.lean||[rr(-.06,.06),rr(-.06,.06)],off:o.off||[rr(-4,4),rr(-4,4)],alpha:2,mature:16,sideBias:0,maxShoot:5,budLife:3,shed:4,
    l:fine?.9:1.5,reach:fine?4.4:6,occupy:fine?DN.occupy:2.1,density:fine?DN.density:.16,clump:DN.clump,ragged:DN.ragged,maxTurn:.7,tipUp:.14,zig:.13,sag:.07},k,{base:k.base*s,h:k.h*s,rx:k.rx*s*(o.wide||1),rz:k.rz*s*(o.wide||1),keep:o.keep,own:o.own},o.set||{}))}
  const growAll=maxYears=>{for(let y=0;y<maxYears;y++){world.step();if(world.trees.every(o=>o.frozen))break}world.minTree=250;world.prune=.25;for(const i of cuts){const st=[i];while(st.length){const k=st.pop();world.dead[k]=1;for(const c of world.kids[k])st.push(c)}}world.finish(2.5,.032)};
  return scene({world,rr,plant,growAll});
}
const leaf=(world,i)=>world.dead[i]===0&&world.kids[i].every(k=>world.dead[k]);

// 木立: one tall tree with a leading axis, one low wide tree, and a few behind them in the mist.
const grove=grow(8,({world,plant,growAll})=>{
  const P=[['keyaki',-13,62,{size:1.12,lean:[.06,.02],set:{lambda:.6,lambdaOld:.52,etaTrunk:.4}}],['konara',36,76,{size:.9,wide:1.25,lean:[-.05,0],set:{gnarl:.09,zig:.04,base:6}}],['young',-52,96,{}],['keyaki',70,150,{}],['konara',-80,170,{fine:0}],['sakura',36,215,{fine:0}],
     ['keyaki',110,250,{fine:0}],['konara',-130,270,{fine:0}],['keyaki',-50,300,{fine:0}],['konara',10,330,{fine:0}],['keyaki',160,340,{fine:0}],['young',-10,250,{fine:0}],['keyaki',-110,380,{fine:0}]];
  for(const [k,x,z,o] of P)plant(k,x,z,o);growAll(44);
  return {world,near:4};
});

// 見上げる空: a ring of trees round an opening, seen from below. Each tree keeps to its own
// share of the canopy, so the crowns do not touch.
const RING=13;
const sky=grow(3,({world,rr,plant,growAll})=>{
  world.shy=1.8;world.stubP=.4;const n=13,gap=small?11:13.5,gapAt=(x,z)=>{const a=Math.atan2(z,x);return gap*(1+.22*Math.sin(a*3+1.3)+.14*Math.sin(a*5+.4))};
  const fS=small?345:600,keep=(x,y,z)=>{const hy=Math.hypot(x,z)||1e-6;if(hy<=gapAt(x,z))return false;const th=Math.atan2(hy,y-1.5),px=W/2-fS*th*x/hy,py=H/2-fS*th*z/hy;return !(py<66&&px<(small?210:330))&&!(py<50&&px>W-56)};const ring=[];
  const a0=Math.atan2(H/2-22,(W/2-16)),a1=Math.atan2(H/2-22,(W/2-(small?170:250))),lo=Math.min(a0,a1)-.12,hi=Math.max(a0,a1)+.12,arc=6.2832-(hi-lo),at=u=>hi+((u%1)+1)%1*arc;
  const sites=[],plan=[];
  for(let i=0;i<n;i++){const a=at((i+.5+rr(-.22,.22))/n),rad=(i%2?rr(28,32):rr(20,23))*(small?.9:1);plan.push([a,rad,1])}
  const m=small?8:12;for(let i=0;i<m;i++){const a=at((i+.5+rr(-.3,.3))/m),rad=rr(46,58);plan.push([a,rad,0])}
  if(!small)for(let i=0;i<9;i++){const a=at((i+.5+rr(-.25,.25))/9),rad=rr(78,96);plan.push([a,rad,0])}
  for(const [a,rad,inner] of plan)sites.push([Math.cos(a)*(rad-(inner?4:1)),Math.sin(a)*(rad-(inner?4:1))]);
  const mine=(x,y,z,id)=>{if(!keep(x,y,z))return false;let b=-1,bd=1e9;const wx=x+5*Math.sin(z*.21+y*.13),wz=z+5*Math.sin(x*.19+1.7+y*.11);for(let k=0;k<sites.length;k++){const d=Math.hypot(wx-sites[k][0],wz-sites[k][1]);if(d<bd){bd=d;b=k}}return b===id};
  plan.forEach(([a,rad,inner],i)=>plant('forest',Math.cos(a)*rad,Math.sin(a)*rad,{keep:mine,own:1,size:inner?rr(.9,1.1):rr(.95,1.2),wide:inner?1.5:1.7,lean:inner?[-Math.cos(a)*.1,-Math.sin(a)*.1]:undefined,off:inner?[-Math.cos(a)*7,-Math.sin(a)*7]:undefined,set:{tipUp:.2,tipGuard:0}}));
  growAll(46);
  // Nothing grows across the middle of the opening, where the word is set.
  const kill=i=>{const st=[i];while(st.length){const k=st.pop();world.dead[k]=1;for(const c of world.kids[k])st.push(c)}};
  for(let i=0;i<world.x.length;i++)if(!world.dead[i]&&world.y[i]>3&&Math.atan2(Math.hypot(world.x[i],world.z[i]),world.y[i]-1.5)<.2)kill(i);
  // The limb a page can stand on: in each ring tree, the living tip that reaches furthest into the opening.
  // A tree that has none lends its place to the next nearest tip of another tree. In order round the opening.
  const best=new Map();
  for(let i=0;i<world.x.length;i++)if(world.y[i]>20&&leaf(world,i)){const d=Math.hypot(world.x[i],world.z[i]),t=world.t[i],b=best.get(t);if(!b||d<b.d)best.set(t,{i,d,ring:t<RING})}
  const tips=[...best.values()].sort((a,b)=>(b.ring-a.ring)||a.d-b.d).slice(0,RING).sort((a,b)=>Math.atan2(world.z[a.i],world.x[a.i])-Math.atan2(world.z[b.i],world.x[b.i])).map(b=>b.i);
  return {world,tips};
});

// In the sky, a tree that carries no page is only ever a mist behind the others: its finest twigs are left out.
const carries=new Set(sky.tips.map(i=>sky.world.t[i]));
const out={version:2,grove:encodeShape(grove.world,{near:grove.near}),sky:encodeShape(sky.world,{tips:sky.tips,keep:i=>carries.has(sky.world.t[i])||sky.world.r[i]>=.05})};
const text=JSON.stringify(out)+'\n';
writeFileSync(new URL('../data/branch-shapes.json',import.meta.url),text);
console.log('branch-shapes',JSON.stringify({bytes:text.length,grove:out.grove.n,sky:out.sky.n,cut:[grove.cut,sky.cut],turningBack:[grove.left,sky.left]}));
