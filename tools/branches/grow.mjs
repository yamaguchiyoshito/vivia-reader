// 冬の枝: trees that grow year by year in three dimensions and organise themselves.
// Buds compete for free space, light decides which buds extend, the main axis and the side
// branches share resources unevenly, and branches that stay in the dark are shed
// (after Palubicki et al. 2009: space colonisation with the extended Borchert-Honda model).
// finish() then gives each limb its width (pipe model), lets the thickest continuation be the
// axis, spreads bends that are too sharp for their thickness, and lets slender wood sag.
// Used only to build data/branch-shapes.json (scripts/build-branch-shapes.mjs); the reader
// draws the stored shapes and never grows a tree.
function rng(seed){return()=>{seed|=0;seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
function World(seed){this.R=rng(seed);this.x=[];this.y=[];this.z=[];this.p=[];this.t=[];this.ord=[];this.born=[];this.dead=[];this.main=[];this.kids=[];this.dark=[];this.scar=[];
  this.buds=[];this.mx=[];this.my=[];this.mz=[];this.mAlive=[];this.trees=[];this.year=0;this.cell=5;this.mgrid=new Map();this.ngrid=new Map()}
function noise3(seed){const h=(i,j,k)=>{let n=(i*374761393+j*668265263+k*2147483647+seed*1274126177)|0;n=(n^(n>>>13))*1274126177|0;return((n^(n>>>16))>>>0)/4294967296},sm=t=>t*t*(3-2*t);
  return(x,y,z)=>{const i=Math.floor(x),j=Math.floor(y),k=Math.floor(z),u=sm(x-i),v=sm(y-j),w=sm(z-k),L=(a,b,t)=>a+(b-a)*t;
    return L(L(L(h(i,j,k),h(i+1,j,k),u),L(h(i,j+1,k),h(i+1,j+1,k),u),v),L(L(h(i,j,k+1),h(i+1,j,k+1),u),L(h(i,j+1,k+1),h(i+1,j+1,k+1),u),v),w)}}
const key=(i,j,k)=>(i+512)+(j+512)*1024+(k+512)*1048576;
World.prototype.marker=function(x,y,z,own=-1){const i=this.mx.length;this.mOwn=this.mOwn||[];this.mOwn.push(own);this.mx.push(x);this.my.push(y);this.mz.push(z);this.mAlive.push(1);const c=this.cell,k=key(Math.floor(x/c),Math.floor(y/c),Math.floor(z/c));let a=this.mgrid.get(k);if(!a)this.mgrid.set(k,a=[]);a.push(i)};
World.prototype.node=function(x,y,z,p,t,ord){const i=this.x.length;this.x.push(x);this.y.push(y);this.z.push(z);this.p.push(p);this.t.push(t);this.ord.push(ord);this.born.push(this.year);this.dead.push(0);this.main.push(-1);this.kids.push([]);this.dark.push(0);this.scar.push(0);
  if(p>=0)this.kids[p].push(i);const k=key(Math.floor(x/3),Math.floor(y/3),Math.floor(z/3));let a=this.ngrid.get(k);if(!a)this.ngrid.set(k,a=[]);a.push(i);return i};
// crown: markers of free space inside an envelope, plus a thin column so the leader can climb to it
World.prototype.tree=function(o){const R=this.R,id=this.trees.length;o.id=id;this.trees.push(o);
  o.root=this.node(o.x,0,o.z,-1,id,0);const ln=Math.hypot(o.lean[0],1,o.lean[1]);this.buds.push({n:o.root,d:[o.lean[0]/ln,1/ln,o.lean[1]/ln],term:1,age:0,az:R()*6.28});
  for(let y=0;y<o.base+5;y+=.7){const u=y/o.base;this.marker(o.x+o.lean[0]*y+(R()-.5)*1.6,y+1,o.z+o.lean[1]*y+(R()-.5)*1.6,id)}
  const vol=o.rx*o.rz*o.h*2.2,n=Math.round(vol*o.density),nz=noise3(id*7+1),cl=o.clump||0,rag=o.ragged||0;
  for(let i=0;i<n;i++){const u=R(),a=R()*6.2832,y=o.base+u*o.h,prof=o.shape(u)*(1+rag*2*(nz(Math.cos(a)*1.3+5,Math.sin(a)*1.3+5,u*2.2)-.5)),rad=Math.sqrt(R())*prof;const x=o.x+o.lean[0]*y+o.off[0]*u+Math.cos(a)*rad*o.rx,z=o.z+o.lean[1]*y+o.off[1]*u+Math.sin(a)*rad*o.rz;
    if(o.keep&&!o.keep(x,y,z,id))continue;if(cl&&nz(x*.11,y*.11,z*.11)*.6+nz(x*.3+9,y*.3,z*.3)*.4<cl*.62)continue;this.marker(x,y,z,o.own?id:-1)}};
const norm=v=>{const m=Math.hypot(v[0],v[1],v[2])||1;v[0]/=m;v[1]/=m;v[2]/=m;return v};
World.prototype.grow=function(years){for(let yr=0;yr<years;yr++)this.step()};
World.prototype.step=function(){const W=this,R=W.R,c=W.cell,B=W.buds;W.year++;
  // 1. every bud looks into a cone of free space; a marker belongs to the nearest bud that sees it
  const best=new Map();
  for(let b=0;b<B.length;b++){const bud=B[b];bud.cnt=0;bud.v=[0,0,0];const o=W.trees[W.t[bud.n]],r=o.reach,px=W.x[bud.n],py=W.y[bud.n],pz=W.z[bud.n],ci=Math.floor(px/c),cj=Math.floor(py/c),ck=Math.floor(pz/c),rc=Math.ceil(r/c);
    for(let i=-rc;i<=rc;i++)for(let j=-rc;j<=rc;j++)for(let k=-rc;k<=rc;k++){const cellm=W.mgrid.get(key(ci+i,cj+j,ck+k));if(!cellm)continue;for(const m of cellm){if(!W.mAlive[m]||(W.mOwn[m]>=0&&W.mOwn[m]!==o.id))continue;const dx=W.mx[m]-px,dy=W.my[m]-py,dz=W.mz[m]-pz,d=Math.hypot(dx,dy,dz);if(d>r||d<1e-6)continue;
      if((dx*bud.d[0]+dy*bud.d[1]+dz*bud.d[2])/d<.64)continue;const cur=best.get(m);if(!cur||d<cur[1])best.set(m,[b,d])}}}
  for(const [m,[b,d]] of best){const bud=B[b],n=bud.n;bud.v[0]+=(W.mx[m]-W.x[n])/d;bud.v[1]+=(W.my[m]-W.y[n])/d;bud.v[2]+=(W.mz[m]-W.z[n])/d;bud.cnt++}
  // 2. light gathered flows down to the base ...
  const N=W.x.length,Q=new Float32Array(N),budsAt=new Map();
  for(const bud of B){bud.q=bud.cnt>0?1:0;Q[bud.n]+=bud.q;let a=budsAt.get(bud.n);if(!a)budsAt.set(bud.n,a=[]);a.push(bud)}
  for(let i=N-1;i>=0;i--)if(W.p[i]>=0&&!W.dead[i])Q[W.p[i]]+=Q[i];
  // 3. ... and resources flow back up, split between the main axis and the side branches
  const V=new Float32Array(N),give=new Map();
  for(const o of W.trees){const q=Q[o.root];o.peak=Math.max(o.peak||0,q);if(!o.frozen&&W.year>8&&q<o.peak*.5)o.frozen=W.year;V[o.root]=o.frozen?0:o.alpha*q}
  for(let i=0;i<N;i++){if(W.dead[i]||V[i]<=0)continue;const o=W.trees[W.t[i]],age=Math.min(1,W.year/o.mature),lam=o.lambda+(o.lambdaOld-o.lambda)*age,lamHere=W.ord[i]===0?lam:Math.min(lam,.5)+o.sideBias;
    const m=W.main[i],bs=budsAt.get(i)||[];let Qm=m>=0&&!W.dead[m]?Q[m]:0,Ql=0;const lats=[];let tb=null;
    for(const b of bs){if(b.term){tb=b;Qm+=b.q}else{Ql+=b.q;lats.push([b,b.q,1])}}
    for(const k of W.kids[i])if(k!==m&&!W.dead[k]){Ql+=Q[k];lats.push([k,Q[k],0])}
    const den=lamHere*Qm+(1-lamHere)*Ql;if(den<=0)continue;const vm=V[i]*lamHere*Qm/den,vl=V[i]-vm;
    if(m>=0&&!W.dead[m])V[m]+=vm;else if(tb)give.set(tb,vm);
    for(const [k,q,isBud] of lats){if(q<=0)continue;const v=vl*q/Ql;if(isBud)give.set(k,v);else V[k]+=v}}
  // 4. buds with enough resource extend; each new node carries a side bud
  const fresh=[],keepB=[];
  for(const bud of B){const o=W.trees[W.t[bud.n]];const v=give.get(bud)||0;let n=Math.min(o.maxShoot,Math.floor(v));
    if(n<1||bud.q===0){bud.age++;if(bud.q===0)bud.starve=(bud.starve||0)+1;if(bud.age<(bud.term?4:o.budLife)&&(bud.starve||0)<3)keepB.push(bud);continue}
    const len=o.l*Math.min(1.5,Math.max(.75,v/n))*(bud.term?1:.9);let d=bud.d.slice(),vv=norm(bud.v.slice()),ord=W.ord[bud.n]+(bud.term?0:1),p=bud.n,az=bud.az,stopped=false;
    const trop=ord===0?o.etaTrunk:o.eta;
    d=norm([d[0]+o.xi*vv[0],d[1]+o.xi*vv[1]+trop,d[2]+o.xi*vv[2]]);if(o.maxTurn){const b=bud.d,c=d[0]*b[0]+d[1]*b[1]+d[2]*b[2],cm=Math.cos(o.maxTurn);if(c<cm){let px=d[0]-c*b[0],py=d[1]-c*b[1],pz=d[2]-c*b[2];const pm=Math.hypot(px,py,pz)||1,sm=Math.sin(o.maxTurn);d=norm([cm*b[0]+sm*px/pm,cm*b[1]+sm*py/pm,cm*b[2]+sm*pz/pm])}}
    for(let s=0;s<n;s++){const g=o.gnarl;d=norm([d[0]+(R()-.5)*g,d[1]+(R()-.5)*g+trop*.25+(ord>0&&(o.tipGuard===0||d[1]<.45)?(o.tipUp||0)*(s+1)/n:0),d[2]+(R()-.5)*g]);const x=W.x[p]+d[0]*len,y=W.y[p]+d[1]*len,z=W.z[p]+d[2]*len;if(y<.5){stopped=true;break}
      if(W.shy&&y>o.base*.85){let hit=false;const gi=Math.floor(x/3),gj=Math.floor(y/3),gk=Math.floor(z/3);for(let i=-1;i<=1&&!hit;i++)for(let j=-1;j<=1&&!hit;j++)for(let k=-1;k<=1&&!hit;k++){const cn=W.ngrid.get(key(gi+i,gj+j,gk+k));if(cn)for(const q of cn)if(W.t[q]!==o.id&&!W.dead[q]&&Math.hypot(W.x[q]-x,W.y[q]-y,W.z[q]-z)<W.shy){hit=true;break}}if(hit){stopped=true;break}}
      const q=W.node(x,y,z,p,o.id,ord);if(s===0&&bud.term||(s>0))W.main[p]=q;if(s===0&&!bud.term){/* a side branch starts here */}fresh.push(q);
      // side bud: spiral on upright axes, two-ranked on spreading ones
      let u=norm([d[2],0,-d[0]]);if(Math.abs(d[1])>.97)u=[1,0,0];const w=[d[1]*u[2]-d[2]*u[1],d[2]*u[0]-d[0]*u[2],d[0]*u[1]-d[1]*u[0]];
      let ca,sa;if(o.ranked&&ord>0){az+=Math.PI;ca=Math.cos(az)*.96;sa=.28*(R()-.3)}else{az+=2.39996;ca=Math.cos(az);sa=Math.sin(az)}
      const ph=o.angle*(.8+.4*R()),cp=Math.cos(ph),sp=Math.sin(ph);
      keepB.push({n:q,d:norm([cp*d[0]+sp*(ca*u[0]+sa*w[0]),cp*d[1]+sp*(ca*u[1]+sa*w[1]),cp*d[2]+sp*(ca*u[2]+sa*w[2])]),term:0,age:0,az:R()*6.28});if(o.zig&&ord>0){const L=keepB[keepB.length-1].d;d=norm([d[0]-o.zig*L[0],d[1]-o.zig*L[1],d[2]-o.zig*L[2]])}p=q}
    if(!stopped&&p!==bud.n)keepB.push({n:p,d,term:1,age:0,az})}
  W.buds=keepB;
  // 5. new wood occupies the space around it
  for(const q of fresh){const o=W.trees[W.t[q]],r=o.occupy,px=W.x[q],py=W.y[q],pz=W.z[q],ci=Math.floor(px/c),cj=Math.floor(py/c),ck=Math.floor(pz/c);
    for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)for(let k=-1;k<=1;k++){const cm=W.mgrid.get(key(ci+i,cj+j,ck+k));if(cm)for(const m of cm)if(W.mAlive[m]&&Math.hypot(W.mx[m]-px,W.my[m]-py,W.mz[m]-pz)<r)W.mAlive[m]=0}}
  // 6. side branches that gathered no light for several years are shed, leaving a stub
  for(let i=1;i<N;i++){if(W.dead[i]||W.p[i]<0||W.trees[W.t[i]].frozen)continue;const pa=W.p[i];if(W.main[pa]===i)continue;if(Q[i]>0){W.dark[i]=0;continue}W.dark[i]++;const o=W.trees[W.t[i]];
    if(W.dark[i]>=o.shed&&W.year-W.born[i]>=o.shed){W.scar[pa]=1;const st=[...W.kids[i]];while(st.length){const k=st.pop();W.dead[k]=1;for(const q of W.kids[k])st.push(q)}if(R()<1-(W.stubP===undefined?.12:W.stubP))W.dead[i]=1;else W.dead[i]=2}}
  W.buds=W.buds.filter(b=>!W.dead[b.n]);
};
// width from the wood beyond each point (pipe model), then the irregularities of real limbs
World.prototype.finish=function(e,r0){const W=this,N=W.x.length,r=new Float32Array(N),acc=new Float32Array(N),R=W.R;
  if(W.prune){for(let round=0;round<1;round++){const live=new Int32Array(N);for(let i=0;i<N;i++)if(W.dead[i]!==1&&W.p[i]>=0)live[W.p[i]]++;const leaves=[],sh=[];
    for(let i=0;i<N;i++){if(W.dead[i]||live[i]||W.ord[i]===0)continue;const gi=Math.floor(W.x[i]/3),gj=Math.floor(W.y[i]/3),gk=Math.floor(W.z[i]/3);let c=0;
      for(let a=-1;a<=1;a++)for(let b=0;b<=2;b++)for(let k=-1;k<=1;k++){const cn=W.ngrid.get(key(gi+a,gj+b,gk+k));if(cn)for(const q of cn)if(!W.dead[q]&&W.y[q]>W.y[i]+.5)c++}leaves.push(i);sh.push(c)}
    const srt=[...sh].sort((a,b)=>a-b),thr=srt[Math.floor(srt.length*(1-W.prune))]||1e9;
    for(let k=0;k<leaves.length;k++){if(sh[k]<=thr)continue;let i=leaves[k],st=0;while(i>=0&&st<6&&live[i]===0&&W.ord[i]>0){W.dead[i]=1;const p=W.p[i];if(p>=0)live[p]--;i=p;st++}}}}
  for(let i=N-1;i>=0;i--){if(W.dead[i]===1)continue;r[i]=acc[i]>0?Math.pow(acc[i],1/e):r0;if(W.dead[i]===2)r[i]=r0*1.6;if(W.p[i]>=0)acc[W.p[i]]+=Math.pow(r[i],e)}
  for(let i=0;i<N;i++){if(W.dead[i]===1)continue;let b=-1,br=0;for(const k of W.kids[i])if(W.dead[k]===0&&r[k]>br){br=r[k];b=k}if(b>=0)W.main[i]=b}
  W.sharp=0;{const lim=Math.cos(W.maxBend||.9);for(let i=0;i<N;i++){if(W.dead[i]===1)continue;const p=W.p[i],m=W.main[i];if(p<0||m<0)continue;const ax=W.x[i]-W.x[p],ay=W.y[i]-W.y[p],az=W.z[i]-W.z[p],bx=W.x[m]-W.x[i],by=W.y[m]-W.y[i],bz=W.z[m]-W.z[i],c=(ax*bx+ay*by+az*bz)/((Math.hypot(ax,ay,az)||1)*(Math.hypot(bx,by,bz)||1));
    if(c<lim){let best=-1,bc=lim;for(const k of W.kids[i]){if(W.dead[k]!==0||r[k]<r[m]*.55)continue;const kx=W.x[k]-W.x[i],ky=W.y[k]-W.y[i],kz=W.z[k]-W.z[i],ck=(ax*kx+ay*ky+az*kz)/((Math.hypot(ax,ay,az)||1)*(Math.hypot(kx,ky,kz)||1));if(ck>bc){bc=ck;best=k}}W.main[i]=best;W.sharp++}}}
  for(let i=0;i<N;i++){if(W.dead[i]===1)continue;const p=W.p[i];
    if(p>=0&&W.main[p]!==i&&r[i]<r[p]*.8)r[i]=Math.min(r[p]*.8,r[i]*1.35); // collar where a side branch leaves
    if(W.scar[i]&&r[i]<.6)r[i]*=1.1+R()*.1;r[i]*=.97+R()*.06}
  for(let k=0;k<2;k++)for(let i=0;i<N;i++){const m=W.main[i],p=W.p[i];if(m>=0&&p>=0&&W.main[p]===i&&!W.dead[m])r[i]=.5*r[i]+.25*(r[p]+r[m])}
  for(let k=0;k<5;k++)for(let i=0;i<N;i++){const m=W.main[i],p=W.p[i];if(m<0||p<0||W.dead[i]||W.dead[m]||(k>0&&r[i]<.06))continue;W.x[i]=.5*W.x[i]+.25*(W.x[p]+W.x[m]);W.y[i]=.5*W.y[i]+.25*(W.y[p]+W.y[m]);W.z[i]=.5*W.z[i]+.25*(W.z[p]+W.z[m])}
  W.bendLeft=0;for(let pass=0;pass<40;pass++){let bad=0;for(let i=0;i<N;i++){if(W.dead[i]===1||r[i]<.1)continue;const p=W.p[i],m=W.main[i];if(p<0||m<0||W.dead[m])continue;const ax=W.x[i]-W.x[p],ay=W.y[i]-W.y[p],az=W.z[i]-W.z[p],bx=W.x[m]-W.x[i],by=W.y[m]-W.y[i],bz=W.z[m]-W.z[i],c=(ax*bx+ay*by+az*bz)/((Math.hypot(ax,ay,az)||1)*(Math.hypot(bx,by,bz)||1));
      const lim=Math.cos(Math.max(.22,.55-r[i]*.5));if(c<lim){bad++;W.x[i]=.5*W.x[i]+.25*(W.x[p]+W.x[m]);W.y[i]=.5*W.y[i]+.25*(W.y[p]+W.y[m]);W.z[i]=.5*W.z[i]+.25*(W.z[p]+W.z[m])}}W.bendLeft=bad;if(!bad)break}
  for(const WN of [8,16])for(let pass=0;pass<120;pass++){let bad=0;for(let i=0;i<N;i++){if(W.dead[i]===1||r[i]<.045)continue;const p=W.p[i];if(p<0)continue;const ch=[i];let m=i;while(ch.length<WN+1&&W.main[m]>=0&&W.dead[W.main[m]]===0){m=W.main[m];ch.push(m)}if(ch.length<WN+1)continue;const q=W.p[m],ax=W.x[i]-W.x[p],ay=W.y[i]-W.y[p],az=W.z[i]-W.z[p],bx=W.x[m]-W.x[q],by=W.y[m]-W.y[q],bz=W.z[m]-W.z[q];
      if((ax*bx+ay*by+az*bz)/((Math.hypot(ax,ay,az)||1)*(Math.hypot(bx,by,bz)||1))<(WN===8?.05:-.1)){bad++;for(let k=0;k<WN;k++){const c=ch[k],a=W.p[c],b=ch[k+1];W.x[c]=.5*W.x[c]+.25*(W.x[a]+W.x[b]);W.y[c]=.5*W.y[c]+.25*(W.y[a]+W.y[b]);W.z[c]=.5*W.z[c]+.25*(W.z[a]+W.z[b])}}}if(!bad)break}
  {const ox=Float32Array.from(W.x),oy=Float32Array.from(W.y),oz=Float32Array.from(W.z),Ld=new Float32Array(N),A=new Float32Array(N);
    for(let i=N-1;i>0;i--){if(W.dead[i]===1)continue;const p=W.p[i];if(p<0)continue;Ld[p]=Math.max(Ld[p],Ld[i]+Math.hypot(ox[i]-ox[p],oy[i]-oy[p],oz[i]-oz[p]))}
    for(let i=1;i<N;i++){if(W.dead[i]===1)continue;const p=W.p[i];if(p<0)continue;const o=W.trees[W.t[i]],sag=o.sag||0;if(!sag)continue;const vx=ox[i]-ox[p],vy=oy[i]-oy[p],vz=oz[i]-oz[p],hl=Math.hypot(vx,vz),len=Math.hypot(hl,vy)||1e-6;
      const sl=(Ld[i]+len)/r[i],th=Math.min(.08,sag*(hl/len)*Math.pow(Math.max(0,(sl-40)/110),1.5)*Math.max(0,Math.min(1,(.16-r[i])/.1)));A[i]=Math.min(o.sagMax||.3,A[p]+th);
      if(hl<1e-4){W.x[i]=W.x[p]+vx;W.y[i]=W.y[p]+vy;W.z[i]=W.z[p]+vz;continue}const ph=Math.max(Math.atan2(vy,hl)-A[i],-1.1),c=Math.cos(ph)*len/hl;W.x[i]=W.x[p]+vx*c;W.y[i]=Math.max(.3,W.y[p]+Math.sin(ph)*len);W.z[i]=W.z[p]+vz*c}}
  W.hooks=0;for(let i=0;i<N;i++){if(W.dead[i]===1||r[i]<.045)continue;const p=W.p[i];if(p<0)continue;let m=i,k=0;while(k<16&&W.main[m]>=0&&W.dead[W.main[m]]===0){m=W.main[m];k++}if(k<16)continue;const q=W.p[m],ax=W.x[i]-W.x[p],ay=W.y[i]-W.y[p],az=W.z[i]-W.z[p],bx=W.x[m]-W.x[q],by=W.y[m]-W.y[q],bz=W.z[m]-W.z[q];if((ax*bx+ay*by+az*bz)/((Math.hypot(ax,ay,az)||1)*(Math.hypot(bx,by,bz)||1))<-.17)W.hooks++}
  for(const o of W.trees){let n=o.root,k=0;while(n>=0&&k<8){r[n]*=1+.55*Math.pow(1-k/8,2);n=W.main[n];k++}} // root flare
  const cnt=new Int32Array(W.trees.length);for(let i=0;i<N;i++)if(!W.dead[i])cnt[W.t[i]]++;for(let i=0;i<N;i++)if(cnt[W.t[i]]<(W.minTree||0))W.dead[i]=1;
  W.r=r;return W};
export {World,rng};
