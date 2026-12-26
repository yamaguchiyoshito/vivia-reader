// 壁: everything written so far as one wall that is too large to read through.
// One slab is one page and its area is the page's length in characters. The lamp lights
// what can be read in one minute, so the wall is counted in lamps, not in numbers.
// Meaning (one each): area = characters; depth along the wall = the day the page was made
// (near is new); a doorway = one page; a lit doorway = a page edited in the last seven days;
// a hung cloth = a page with a picture; rain marks = days since the page was made; a clean
// patch = a page edited on a later day. How far a slab stands out is scenery.
export const VOLUMES_VERSION=1;
export const READ=500;            // characters read in one minute (an assumption, stated in the legend)
export const AREA=.1;             // square metres of wall for one character
export const HEIGHT=200;          // metres
export const LAMP_RADIUS=4;       // the circle of READ characters: pi * 4 * 4 = 50 square metres
export const LIT_DAYS=7;
export const SUN=norm3([.4,.89,-.2]);
const DAY=86400,ID=/^[a-f0-9]{24}$/;

function norm3(v){const m=Math.hypot(v[0],v[1],v[2])||1;return [v[0]/m,v[1]/m,v[2]/m]}
export function rng(seed){return()=>{seed|=0;seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}

// data/volumes.json: the length of every shelf page in characters, from the public page list.
export function buildVolumes(shelf,list){
  const chars={};
  for(const book of shelf){const n=list.get(book.id)?.charsCount;if(Number.isInteger(n)&&n>0)chars[book.id]=n}
  return {schemaVersion:VOLUMES_VERSION,chars:Object.fromEntries(Object.entries(chars).sort(([a],[b])=>a.localeCompare(b)))};
}
export function validVolumes(index){
  return index?.schemaVersion===VOLUMES_VERSION&&index.chars!==null&&typeof index.chars==='object'&&!Array.isArray(index.chars)&&
    Object.entries(index.chars).every(([id,n])=>ID.test(id)&&Number.isInteger(n)&&n>0);
}

// Squarified treemap (Bruls, Huizing, van Wijk): items are [area, value], largest first.
export function squarify(items,x,y,w,h){
  const out=[];let i=0;
  while(i<items.length){
    const short=Math.min(w,h);let sum=0,best=Infinity,max=0,min=Infinity,j=i;
    while(j<items.length){
      const a=items[j][0],s=sum+a,mx=Math.max(max,a),mn=Math.min(min,a),worst=Math.max(short*short*mx/(s*s),s*s/(short*short*mn));
      if(j>i&&worst>best)break;
      sum=s;max=mx;min=mn;best=worst;j++}
    const t=sum/short;
    if(w>=h){let yy=y;for(let k=i;k<j;k++){const hh=items[k][0]/t;out.push([items[k][1],x,yy,t,hh]);yy+=hh}x+=t;w-=t}
    else{let xx=x;for(let k=i;k<j;k++){const ww=items[k][0]/t;out.push([items[k][1],xx,y,ww,t]);xx+=ww}y+=t;h-=t}
    i=j}
  return out;
}

const jstDay=seconds=>Math.floor((seconds+9*3600)/DAY);
// shelf: data/shelf.json. volumes: data/volumes.json. strata: facts[id][0] is the last edit.
// figures: the pages with a picture. bodies: ids whose whole text the reader holds.
export function wallModel(shelf,volumes,strata,figures,bodies=new Set()){
  const chars=validVolumes(volumes)?volumes.chars:{},facts=strata?.facts??{},images=figures?.images??{};
  const pages=shelf.filter(book=>Object.hasOwn(chars,book.id)&&Number.isFinite(book.created)).map(book=>{
    const updated=Number.isFinite(facts[book.id]?.[0])?facts[book.id][0]:book.created;
    return {id:book.id,title:book.title,excerpt:book.excerpt??'',chars:chars[book.id],created:book.created,updated:Math.max(updated,book.created),image:Object.hasOwn(images,book.id),body:bodies.has(book.id)}});
  const total=pages.reduce((sum,page)=>sum+page.chars,0);
  if(!pages.length)return {slabs:[],length:0,height:HEIGHT,total:0,pages:0,lamps:0,now:0,lit:0,cloths:0,patches:0};
  const now=pages.reduce((latest,page)=>Math.max(latest,page.updated),0),first=pages.reduce((a,page)=>Math.min(a,page.created),Infinity),span=Math.max(DAY,now-first);
  const days=new Map();
  for(const page of pages){const d=jstDay(page.created);if(!days.has(d))days.set(d,[]);days.get(d).push(page)}
  const R=rng(7),slabs=[];let u=0,lit=0,cloths=0,patches=0;
  for(const day of [...days.keys()].sort((a,b)=>b-a)){   // near is new, far is old
    const group=days.get(day).sort((a,b)=>b.chars-a.chars||a.id.localeCompare(b.id)),width=group.reduce((s,p)=>s+p.chars,0)*AREA/HEIGHT;
    for(const [page,x,y,w,h] of squarify(group.map(p=>[p.chars*AREA,p]),u,0,width,HEIGHT)){
      const side=Math.sqrt(w*h),r=14+.24*side*(R()*1.7-.7),seed=R();
      const slab={...page,x,y,w,h,r,seed,age:Math.min(1,(now-page.created)/span),door:null,cloth:null,patch:null};
      // every draw below is made whether or not it is used, so that one page never moves another
      const d=[R(),R(),R(),R(),R(),R(),R(),R(),R(),R(),R(),R(),R()];
      if(w>1.7&&h>3.2){
        const dw=.8+.5*d[0],dh=1.9+.5*d[1],cx=x+.9+(w-1.8)*d[2],by=y+.6+(h-3.4)*d[3]*(h>8?.6:.2);
        const on=now-page.updated<LIT_DAYS*DAY&&page.updated-page.created>3600;
        slab.door={x:cx-dw/2,y:by,w:dw,h:dh,lit:on,ledge:[.2+.7*d[4],.2+.7*d[5],.5+.5*d[6]],awning:d[7]<.35};
        if(on)lit++;
        if(page.image&&w>3.2){
          const cw=.7+.6*d[8],ch=.6+.7*d[9],left=cx>=x+w/2;
          slab.cloth={x:left?cx-dw/2-.4-cw:cx+dw/2+.4,y:by+.9+.6*d[10],w:cw,h:ch};cloths++}
      }
      if(page.updated-page.created>DAY&&w>3&&h>3){
        const pw=w*(.3+.3*d[11]),ph=h*(.25+.3*d[12]);
        slab.patch={x:x+(w-pw)*d[4],y:y+(h-ph)*d[5],w:pw,h:ph,fresh:1-.5*Math.min(1,(now-page.updated)/span)};patches++}
      slabs.push(slab)}
    u+=width}
  return {slabs,length:u,height:HEIGHT,total,pages:pages.length,lamps:total/READ,now,lit,cloths,patches};
}

// The wall as heights on a grid, for shadows and for finding the slab under a pointer.
export function heightField(model,res=.5){
  const nu=Math.max(1,Math.ceil(model.length/res)),nv=Math.max(1,Math.ceil(model.height/res)),height=new Float32Array(nu*nv),ids=new Int32Array(nu*nv).fill(-1);
  model.slabs.forEach((s,i)=>{
    const u0=Math.round(s.x/res),u1=Math.max(u0+1,Math.round((s.x+s.w)/res)),v0=Math.round(s.y/res),v1=Math.max(v0+1,Math.round((s.y+s.h)/res));
    for(let v=v0;v<Math.min(nv,v1);v++)for(let u=u0;u<Math.min(nu,u1);u++){height[v*nu+u]=s.r;ids[v*nu+u]=i}});
  let top=0;for(let i=0;i<height.length;i++)if(height[i]>top)top=height[i];
  return {height,ids,nu,nv,res,top};
}
// How much of the light from above reaches each cell: 255 is open, lower is under something.
export function lightMap(field,sun=SUN){
  const {height,nu,nv,res,top}=field,out=new Uint8Array(nu*nv);
  for(let v=0;v<nv;v++)for(let u=0;u<nu;u++){
    const h=height[v*nu+u]+.05;let shade=1;
    for(let s=1,t=res*.8;s<=26;s++,t*=1.17){
      const x=h+sun[0]*t;if(x>top)break;
      const qu=Math.floor(u+.5+sun[2]*t/res),qv=Math.floor(v+.5+sun[1]*t/res);
      if(qu<0||qu>=nu||qv<0||qv>=nv)break;
      if(height[qv*nu+qu]>x){shade=Math.min(shade,Math.min(1,t/60)*.6);if(t<12)break}}
    out[v*nu+u]=Math.round(shade*255)}
  return out;
}
// The slab a ray meets first. The wall is the plane x=0 with heights toward +x; u runs along z, v along y.
export function pick(field,eye,dir){
  if(dir[0]>=-1e-5)return -1;
  const {height,ids,nu,nv,res,top}=field,t0=Math.max(0,(top-eye[0])/dir[0]),t1=-eye[0]/dir[0],steps=400;
  for(let s=0;s<=steps;s++){
    const t=t0+(t1-t0)*s/steps,x=eye[0]+dir[0]*t,u=Math.floor((eye[2]+dir[2]*t)/res),v=Math.floor((eye[1]+dir[1]*t)/res);
    if(u<0||u>=nu||v<0||v>=nv)continue;
    if(x<=height[v*nu+u])return ids[v*nu+u]}
  return -1;
}

// Where the lamp stands on a slab: on its face, a little below the middle, with the circle kept on the slab when it fits.
export function lampOn(slab){
  const R=LAMP_RADIUS,fit=(lo,size,at)=>size>2*R?Math.min(lo+size-R,Math.max(lo+R,at)):lo+size/2;
  let u=fit(slab.x,slab.w,slab.x+slab.w/2);const v=fit(slab.y,slab.h,slab.y+slab.h*.42);
  // where the slab is wide enough, the circle stands clear of the doorway, so that the words are not broken
  const d=slab.door;
  if(d&&slab.w>2*R){const c=d.x+d.w/2,lo=slab.x+R,hi=slab.x+slab.w-R;u=Math.abs(lo-c)>=Math.abs(hi-c)?lo:hi}
  return {u,v,x:slab.r+.9,eye:0};
}
// The first lamp: a page whose whole text the reader holds, in the part of the wall the light from above does not reach, as new as possible.
export function firstLamp(model){
  // a slab too large for the frame, standing between the eye and the lamp, gives the wall its measure
  const giants=model.slabs.filter(g=>g.w*g.h>1200);
  let best=-1,score=-Infinity;
  model.slabs.forEach((s,i)=>{
    const lamp=lampOn(s),d=model.length-lamp.u>=lamp.u?1:-1,dim=lamp.v>42&&lamp.v<82,wide=s.w>9&&s.h>9;
    const near=giants.some(g=>g!==s&&g.y<lamp.v+30&&g.y+g.h>lamp.v-10&&(d>0?g.x+g.w<=s.x+4&&g.x+g.w>lamp.u-70:g.x>=s.x+s.w-4&&g.x<lamp.u+70));
    // not in a recess: no neighbour within a few metres stands far out in front of it
    const open=!model.slabs.some(g=>g!==s&&g.r>s.r+3&&g.x<s.x+s.w+10&&g.x+g.w>s.x-10&&g.y<s.y+s.h+10&&g.y+g.h>s.y-10);
    const band=lamp.v>28&&lamp.v<120;
    // room to step back along the wall and to see it run on
    const room=s.x>100&&s.x+s.w<model.length-150,words=Math.min(1,[...(s.excerpt??'')].length/180);
    const value=(s.body?8:0)+(room?3:0)+6*words+(band?10:0)+(open?6:0)+(dim?2:0)+(wide?6:0)+(near?3:0)-(s.door?.lit?1.5:0)-s.age*.05-(s.x<8||s.x+s.w>model.length-8?5:0);
    if(value>score){score=value;best=i}});
  return best;
}
// The view: t=0 stands close enough to read the lamp's circle, t=1 is far enough that the wall leaves the frame.
export function camera(model,lamp,slab,t,narrow=false){
  const L=[lamp.x,lamp.v+lamp.eye,lamp.u];
  const d=model.length-lamp.u>=lamp.u?1:-1;   // look along the longer part of the wall
  // Stepping back never leaves the wall's ends: near an end the eye stays beside the wall and looks down its whole length.
  const stay=u=>u;
  // Far: the eye never rises to where the top would show; the wall fills one side and the haze the other.
  const high=v=>Math.min(v,150);
  const far=narrow?[slab.r+60,high(lamp.v+20),stay(lamp.u-70*d)]:[slab.r+56,high(lamp.v+14),stay(lamp.u-95*d)],look1=narrow?[slab.r-13,high(lamp.v+10),lamp.u+45*d]:[slab.r-6,high(lamp.v+6),lamp.u+58*d];
  // Near an end there is no room to step straight back along the wall. The eye then goes out past the end and
  // away from the wall, and looks down the wall's length at a shallow angle, placed so that the edge of the frame
  // cuts the wall a little inside its end: the end is never in the picture, and the lamp is small near that edge.
  const behind=lamp.u-(narrow?70:95)*d;
  if(model.length>160&&(behind<3||behind>model.length-3)){
    const half=Math.atan(1/(2*(narrow?1.2:.95))),gaze=.44,out=narrow?80:92,cut=(d>0?0:model.length)+d*14;
    far[0]=slab.r+out;far[1]=high(lamp.v+(narrow?4:12));far[2]=cut-d*out/Math.tan(gaze+half);
    look1[0]=far[0]-Math.sin(gaze)*100;look1[1]=high(lamp.v+(narrow?-12:4));look1[2]=far[2]+d*Math.cos(gaze)*100;
  }
  // Near: facing the circle, far enough that the whole circle and its words fit the frame.
  const near=[L[0]+(narrow?11:12.6),L[1]+.2,L[2]-1.2*d],look0=[L[0]-2,L[1],L[2]+.2*d];
  const e=1-Math.pow(1-Math.min(1,Math.max(0,t)),2.2),g=(Math.exp(3.4*e)-1)/(Math.exp(3.4)-1),k=.3*e+.7*g;
  const mix=(a,b,m)=>a.map((value,i)=>value+(b[i]-value)*m);
  return {eye:mix(near,far,g),look:mix(look0,look1,k),focal:narrow?1.2:.95};
}
export function basis(eye,look){
  const f=norm3([look[0]-eye[0],look[1]-eye[1],look[2]-eye[2]]),r=norm3([f[2],0,-f[0]]),u=[f[1]*r[2]-f[2]*r[1],f[2]*r[0]-f[0]*r[2],f[0]*r[1]-f[1]*r[0]];
  return {f,r,u};
}
// The ray through a point of the picture; px and py run from -1 to 1 across the width, y up.
export function rayThrough(view,px,py,aspect){
  const {f,r,u}=basis(view.eye,view.look),sx=px/(2*view.focal),sy=py/(2*view.focal*aspect);
  return norm3([f[0]+r[0]*sx+u[0]*sy,f[1]+r[1]*sx+u[1]*sy,f[2]+r[2]*sx+u[2]*sy]);
}

// The words inside the lamp's circle: the page's own text, without its notation, as far as one minute reads.
export function circleText(title,lines,limit=READ){
  let text='';
  for(const raw of lines){
    let line=String((typeof raw==='string'?raw:raw?.text)??'').trim();
    if(!line||line===title||/^\[?https?:\/\//.test(line)||/^(?:table|code):/.test(line)||/[$\\]/.test(line))continue;   // formulas are not set in the circle
    line=line.replace(/\[\*+\s+([^\]]*)\]/g,'$1').replace(/\[[^\]\s]+\.icon\]/g,'').replace(/\[https?:\/\/[^\]]*\]/g,'').replace(/\[([^\]]*)\]/g,'$1').replace(/[\t ]+/g,' ').trim();
    if(line)text+=(text?'　':'')+line;
    if([...text].length>=limit)break}
  return [...text].slice(0,limit).join('');
}
// Rows of square cells that fill a circle, top to bottom: [y of the row, cells in the row].
export function circleRows(radius=LAMP_RADIUS,cell=.318){
  const rows=[];
  for(let y=radius-cell/2;y>-radius;y-=cell){
    const half=Math.sqrt(Math.max(0,radius*radius-(Math.abs(y)+cell/2)**2)),n=Math.floor(2*half/cell);
    if(n>0)rows.push([y,n])}
  return rows;
}
export function readingTime(chars){
  const minutes=Math.round(chars/READ);
  if(chars<READ)return '一分かからずに読めます';
  return '読み通すのに '+(minutes<60?minutes+'分':Math.floor(minutes/60)+'時間'+(minutes%60?minutes%60+'分':''));
}
export function headline(model){
  if(!model.pages)return '文字数の記録を読めないため、壁は描いていません';
  const lamps=Math.round(model.lamps);
  return lamps<2?'灯りの輪は、一分で読めるぶん。':'灯りの輪は、一分で読めるぶん。壁は、その '+lamps.toLocaleString('ja-JP')+' 倍。';
}
