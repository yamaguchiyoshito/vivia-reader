// 船 (prototype): the pages that were mended on a later day, as ships in a sky that carries them
// like a sea (DESIGN.md, 船). One law is changed: the air floats a hull. Everything else is kept:
// a hull has planks, a wing has spars, a rudder steers, cloth sags and things cast shadows.
// A plank is one line of the page; a pale plank is a line written or changed on a later day than
// the page. This module is pure: the stored index, the fleet, the planking and the shapes.

export const SCHEMA=1,LEAD=5;
const JST=9*3600;
export const dayOf=seconds=>Math.floor((seconds+JST)/86400);
export function rng(seed){let s=seed|0;return()=>{s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
export const hash=text=>{let h=2166136261;for(const c of String(text))h=Math.imul(h^c.codePointAt(0),16777619);return h>>>0};
export const sm=(a,b,x)=>{x=Math.min(1,Math.max(0,(x-a)/(b-a)));return x*x*(3-2*x)};
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));

/* ---------- the stored index ---------- */
const IMAGE=/^\[(?:https?:\/\/\S+\.(?:png|jpe?g|gif|webp|svg)(?:\?\S*)?|https?:\/\/(?:i\.)?gyazo\.com\/\S+)\]$/i;
// One line of a page as a plank: how deep it is indented, what kind it is and its plain words.
// kind: 0 a line of text, 1 a heading, 2 a picture. A quoted line is cargo, not a plank.
export function lineOf(text){
  const raw=String(text),body=raw.trim(),indent=Math.min(9,raw.length-raw.trimStart().length);
  if(!body)return null;
  if(body.startsWith('>'))return {quote:true};
  const kind=IMAGE.test(body)?2:/^\[\*+ [^\]]+\]$/.test(body)?1:0;
  const plain=kind===2?'':body.replace(/\[\*+ ([^\]]+)\]/g,'$1').replace(/\[https?:\/\/\S+ ([^\]]+)\]/g,'$1')
    .replace(/\[([^\]]+?) https?:\/\/\S+\]/g,'$1').replace(/\[https?:\/\/[^\]]+\]/g,'').replace(/\[([^\]]+)\]/g,'$1').replace(/`/g,'').trim();
  return {quote:false,indent,kind,chars:kind===2?0:[...plain].length,plain};
}
// pages: [{id,created,lines:[{text,created,updated}]}], the first line being the title.
// A page is a ship when a plank of it was laid or changed on a later day (Japan time) than the
// page was made. Only the words of those planks are kept (at most 90 characters), never a body.
export function buildShipPlates(pages,asOf){
  const ships=[];
  for(const page of pages){
    const born=dayOf(page.created),plates=[],words=[];let quotes=0;
    for(const line of page.lines.slice(1)){
      const one=lineOf(line.text);
      if(!one)continue;
      if(one.quote){quotes++;continue}
      const later=dayOf(line.created)>born||dayOf(line.updated)>born;
      plates.push([dayOf(line.updated),later?1:0,one.chars,one.indent,one.kind]);
      if(later)words.push([...one.plain].slice(0,90).join(''));
    }
    if(words.length)ships.push({id:page.id,plates,words,quotes});
  }
  return {schemaVersion:SCHEMA,asOf,ships};
}
const whole=n=>Number.isInteger(n)&&n>=0;
export function validShipPlates(data){
  return !!data&&data.schemaVersion===SCHEMA&&Number.isFinite(data.asOf)&&Array.isArray(data.ships)&&data.ships.every(ship=>
    /^[a-f0-9]{24}$/.test(ship?.id)&&whole(ship.quotes)&&Array.isArray(ship.plates)&&Array.isArray(ship.words)&&
    ship.plates.every(p=>Array.isArray(p)&&p.length===5&&p.every(whole)&&p[1]<=1&&p[4]<=2)&&
    ship.words.every(w=>typeof w==='string'&&[...w].length<=90)&&ship.words.length===ship.plates.filter(p=>p[1]).length&&ship.words.length>0);
}

/* ---------- the fleet ---------- */
const same=title=>String(title).toLowerCase().replace(/[\s_]/g,'');
// data: the stored index. shelf: [{id,title,created}]. railway: [{id,title,links}] or null.
// now: seconds. A page that left the shelf is not drawn. The first ship is the one mended last.
export function fleetModel(data,shelf,railway,now){
  const books=new Map((shelf??[]).map(book=>[book.id,book])),today=dayOf(now);
  const pointed=new Map();
  if(Array.isArray(railway)){
    const ids=new Map(railway.map(page=>[same(page.title),page.id]));
    for(const page of railway)for(const id of new Set((page.links??[]).map(link=>ids.get(same(link))).filter(id=>id&&id!==page.id)))pointed.set(id,(pointed.get(id)??0)+1);
  }
  const ships=[];
  for(const stored of data?.ships??[]){
    const book=books.get(stored.id);if(!book)continue;
    let w=0;
    const plates=stored.plates.map(p=>({days:Math.max(0,today-p[0]),later:p[1]===1,chars:p[2],indent:p[3],kind:p[4],text:p[1]?stored.words[w++]:''}));
    const later=plates.filter(p=>p.later),text=plates.filter(p=>p.kind===0),ago=[...new Set(later.map(p=>p.days))].sort((a,b)=>a-b);
    ships.push({id:stored.id,title:book.title,created:book.created,age:Math.max(0,today-dayOf(book.created)),plates,later:later.length,
      mended:ago,last:ago[0],fresh:ago[ago.length-1]<=1,lit:ago[0]<=1,
      heads:plates.filter(p=>p.kind===1).length,pictures:plates.filter(p=>p.kind===2).length,depth:Math.max(0,...plates.map(p=>p.indent)),
      quotes:stored.quotes,pointed:pointed.get(stored.id)??0,chars:plates.reduce((a,p)=>a+p.chars,0),
      mean:text.reduce((a,p)=>a+p.chars,0)/Math.max(1,text.length),lines:later.filter(p=>p.text).slice(0,2).map(p=>p.text)});
  }
  ships.sort((a,b)=>a.last-b.last||b.later-a.later||(a.id<b.id?-1:1));
  // The ship that flies near is the one mended last among those with five or more later planks,
  // so that the first picture shows what the view is about. The rest keep their order.
  const lead=ships.findIndex(ship=>ship.later>=LEAD);
  if(lead>0)ships.unshift(...ships.splice(lead,1));
  return {asOf:data?.asOf??null,ships,planks:ships.reduce((a,s)=>a+s.later,0),town:Math.max(0,books.size-ships.length)};
}
export const headline=model=>model.ships.length?model.ships.length+'隻の船。あとの日に張り替えた板は '+model.planks+'枚。':'あとの日に直したページは、まだありません。';
export const daysAgo=d=>d===0?'今日':d===1?'昨日':d+'日前';

/* ---------- planking: which line lies where on the side of the hull ---------- */
const weight=p=>p.kind===2?5:Math.min(90,Math.max(p.kind===1?8:4,p.chars))*(p.later?2.2:1);
// Rows from the sheer down to the keel; within a row the lines follow one another from stern to bow
// in the order of the page. A plank is as long as its line; a mended plank is a little longer.
export function planking(ship){
  const total=ship.plates.reduce((a,p)=>a+weight(p),0),count=clamp(Math.round(Math.sqrt(total/9)),3,14);
  const rows=Array.from({length:count},()=>[]);let c=0;
  for(const plate of ship.plates){const w=weight(plate);rows[Math.min(count-1,Math.floor((c+w/2)/total*count))].push({plate,w});c+=w}
  for(const row of rows){
    if(!row.length)row.push({plate:null,w:1});
    const t=row.reduce((a,x)=>a+x.w,0);let x=0;
    for(const q of row){q.u0=x/t;x+=q.w;q.u1=x/t}
  }
  return rows;
}

/* ---------- the shape of a ship ---------- */
// The size follows the page: the length its characters, the wing the length of its lines.
export function shipShape(ship){
  const r=rng(hash(ship.id)),L=7+6.2*Math.log10(1+ship.chars/100),br=sm(8,42,ship.mean),heads=Math.min(7,ship.heads),bag=heads>=2;
  const paint=Math.floor(r()*6),S={L,B:L*(.2+.1*br),D:L*(.15+.06*br)};
  return {...S,br,heads,bag,paint,span:L*(.55+1.25*br)*(bag?.85:1),chord:L*(.25+.05*br),
    struts:2+Math.min(3,ship.depth),wires:Math.min(8,ship.pointed),engines:ship.pictures>0?1+Math.min(2,ship.pictures-1):0,cargo:Math.min(8,ship.quotes)};
}
// A flying-boat hull: a V bottom with a chine, a step under the wing and an afterbody that rises.
export function section(S,u){
  const {B,D}=S,uu=clamp(u,.001,.999),hb=B/2*Math.pow(Math.sin(Math.PI*Math.pow(uu,.78)),.62);
  const sheer=D*(.42+.24*Math.pow(sm(.72,1,u),2)+.14*(1-sm(0,.4,u))),kf=-D*(.58-.72*sm(.78,1,u));
  const ka=D*.22+(-D*.46-D*.22)*Math.pow(Math.min(1,u/.48),.8),keel=ka+(kf-ka)*sm(.45,.5,u),dead=D*.24*sm(0,.2,u)*(1-.5*sm(.85,1,u));
  return {hb,sheer,keel,dead};
}
export function hullPoint(S,u,v){
  const {hb,sheer,keel,dead}=section(S,u);
  return [(u-.5)*S.L,keel+dead+v*(sheer-keel-dead),hb*(.74+.26*Math.sin(v*Math.PI*.7))];
}

/* ---------- meshes: position 3, normal 3, uv 2, colour 3, surface 1, glow 1 ---------- */
export const STRIDE=13;
// surface: 0 plain, 1 hull side (port picture), 2 cloth over ribs, 3 lapped planks, 4 hull side (starboard), 5 its own light
const hex=h=>[parseInt(h.slice(1,3),16)/255,parseInt(h.slice(3,5),16)/255,parseInt(h.slice(5,7),16)/255];
const mix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
export const INK={forest:hex('#192822'),panel:hex('#263D30'),active:hex('#354C3D'),line:hex('#465A4B'),muted:hex('#46614C'),aline:hex('#849889'),
  sage:hex('#B9C8AE'),ivory:hex('#F1EEE5'),cloth:hex('#ECE7D8'),dark:hex('#1B241F'),iron:hex('#2B352F'),spar:hex('#5D6F60'),rope:hex('#A9B49F')};
export const PAINTS=[INK.panel,INK.active,INK.muted,INK.line,hex('#2F4A44'),hex('#3D4F43')];
const add=(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]],sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],scale=(a,k)=>[a[0]*k,a[1]*k,a[2]*k];
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const unit=a=>{const l=Math.hypot(a[0],a[1],a[2])||1;return [a[0]/l,a[1]/l,a[2]/l]};
const lerp=(a,b,t)=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t];

export function meshBuilder(lean=false){
  const v=[],ix=[];
  // A sheet of (nu+1)×(nv+1) points; at(s,t) gives [x,y,z] or [x,y,z,u,v]. wrap joins t=0 and t=1.
  function sheet(nu,nv,at,{col=[.5,.5,.5],surface=0,glow=0,wrap=false}={}){
    const base=v.length/STRIDE,row=nv+1;
    for(let i=0;i<=nu;i++)for(let j=0;j<=nv;j++){
      const p=at(i/nu,j/nv);
      v.push(p[0],p[1],p[2],0,0,0,p[3]??i/nu,p[4]??j/nv,col[0],col[1],col[2],surface,glow);
    }
    const P=k=>{const o=(base+k)*STRIDE;return [v[o],v[o+1],v[o+2]]};
    for(let i=0;i<nu;i++)for(let j=0;j<nv;j++){
      const a=i*row+j,b=a+row;
      for(const [p,q,s] of [[a,b,a+1],[b,b+1,a+1]]){
        ix.push(base+p,base+q,base+s);
        const n=cross(sub(P(q),P(p)),sub(P(s),P(p)));
        for(const k of [p,q,s]){const o=(base+k)*STRIDE;v[o+3]+=n[0];v[o+4]+=n[1];v[o+5]+=n[2]}
      }
    }
    if(wrap)for(let i=0;i<=nu;i++){const a=(base+i*row)*STRIDE,b=(base+i*row+nv)*STRIDE;for(let k=3;k<6;k++)v[a+k]=v[b+k]=v[a+k]+v[b+k]}
    for(let k=base;k<v.length/STRIDE;k++){const o=k*STRIDE,n=unit([v[o+3],v[o+4],v[o+5]]);v[o+3]=n[0];v[o+4]=n[1];v[o+5]=n[2]}
  }
  const frame=(A,B)=>{const d=unit(sub(B,A)),e1=unit(cross(d,Math.abs(d[1])<.9?[0,1,0]:[1,0,0]));return [e1,cross(d,e1)]};
  function rod(A,B,rad=.05,col=INK.spar,sides=5,o={}){
    const [e1,e2]=frame(A,B);if(lean)sides=3;
    sheet(1,sides,(s,t)=>{const a=t*Math.PI*2;return add(lerp(A,B,s),add(scale(e1,Math.cos(a)*rad),scale(e2,Math.sin(a)*rad)))},{col,wrap:true,...o});
  }
  const path=(points,rad,col,sides=4)=>{for(let i=1;i<points.length;i++)rod(points[i-1],points[i],rad,col,sides)};
  // A line that hangs under its own weight between two points.
  function sag(A,B,drop,rad=.025,col=INK.iron){
    const mid=lerp(A,B,.5);mid[1]-=drop;
    path(Array.from({length:9},(_,i)=>{const t=i/8;return add(add(scale(A,(1-t)*(1-t)),scale(mid,2*t*(1-t))),scale(B,t*t))}),rad,col);
  }
  // A body turned about an axis from A to B; radius(q) along it.
  function turned(A,B,radius,col,{nu=8,nv=8,squash=[1,1],...o}={}){
    const [e1,e2]=frame(A,B);if(lean){nu=Math.min(nu,4);nv=Math.min(nv,5)}
    sheet(nu,nv,(s,t)=>{const a=t*Math.PI*2,r=radius(s);return [...add(lerp(A,B,s),add(scale(e1,Math.cos(a)*r*squash[0]),scale(e2,Math.sin(a)*r*squash[1]))),s,t]},{col,wrap:true,...o});
  }
  const pod=(C,len,rad,col,o)=>turned(add(C,[-len/2-rad,0,0]),add(C,[len/2+rad,0,0]),q=>rad*Math.pow(Math.sin(Math.PI*clamp(q,.02,.98)),.5),col,o);
  const ball=(C,rad,col,o)=>turned(add(C,[0,-rad,0]),add(C,[0,rad,0]),q=>rad*Math.sin(Math.PI*clamp(q,.02,.98)),col,{nu:6,nv:8,...o});
  // A box about C; turn is a function on a point about the centre (or nothing).
  function box(C,[w,h,d],col,turn=p=>p,o={}){
    const corner=(x,y,z)=>add(C,turn([x*w/2,y*h/2,z*d/2]));
    for(const [a,b,c] of [[0,1,2],[1,2,0],[2,0,1]])for(const side of [-1,1]){
      const at=(s,t)=>{const p=[0,0,0];p[a]=side;p[b]=s*2-1;p[c]=t*2-1;return corner(...p)};
      sheet(1,1,at,{col,...o});
    }
  }
  return {sheet,rod,path,sag,turned,pod,ball,box,
    done:()=>({vertices:new Float32Array(v),indices:new Uint32Array(ix)})};
}
const rotZ=a=>p=>[p[0]*Math.cos(a)-p[1]*Math.sin(a),p[0]*Math.sin(a)+p[1]*Math.cos(a),p[2]];
const rotY=a=>p=>[p[0]*Math.cos(a)+p[2]*Math.sin(a),p[1],-p[0]*Math.sin(a)+p[2]*Math.cos(a)];
const rotX=a=>p=>[p[0],p[1]*Math.cos(a)-p[2]*Math.sin(a),p[1]*Math.sin(a)+p[2]*Math.cos(a)];

// One ship in its own space: the bow toward +x, up +y. detail: 0 far, 1 near (wires, the crew).
// Returns the mesh, where the propellers turn, where the lamp hangs and how far the ship reaches.
export function shipMesh(ship,detail=1){
  const S=shipShape(ship),{L,B,D,span,chord,heads,bag}=S,r=rng(hash(ship.id)+3),hi=detail>0,m=meshBuilder(!hi),NU=hi?64:18;
  const paint=PAINTS[S.paint],old=Math.log(1+ship.age)/Math.log(31),body=mix(paint,INK.aline,.06+.2*old);
  // The two sides carry the planks; the bottom and the deck close the hull.
  for(const side of [1,-1]){
    m.sheet(NU,hi?10:4,(s,t)=>{const u=.002+s*.996,p=hullPoint(S,u,t);return [p[0],p[1],side*p[2],u,t]},{col:body,surface:side>0?1:4});
    m.sheet(NU,1,(s,t)=>{const u=.002+s*.996,h=section(S,u),x=(u-.5)*L;return t?[x,h.keel+h.dead,side*h.hb*.74]:[x,h.keel,0]},{col:mix(paint,INK.forest,.45)});
    m.sheet(NU,1,(s,t)=>{const u=.002+s*.996,h=section(S,u),x=(u-.5)*L,w=h.hb*(.74+.26*Math.sin(Math.PI*.7));return t?[x,h.sheer+h.hb*.22,0]:[x,h.sheer,side*w]},{col:hex('#8D9686')});
  }
  {const h=section(S,.48);m.box([(.48-.5)*L,h.keel+h.dead*.5+D*.03,0],[.1,D*.1,h.hb*1.3],mix(paint,INK.forest,.6))}
  const at=(u,zf,dy=0)=>{const h=section(S,u);return [(u-.5)*L,h.sheer+h.hb*.22*(1-Math.abs(zf))+dy,h.hb*zf]};
  const cloth={col:INK.cloth,surface:2,glow:.42};
  // The wing: cloth over ribs, longer where the lines of the page are longer.
  const wy=D*.42+1.25+L*.03,uw=.6,wc=at(uw,0,wy);
  const wingY=(x,z)=>{const k=Math.abs(z)/span;return .13*chord*(1-Math.pow(2*x/chord,2))*(1-.5*k)+k*k*span*.075};
  const wingX=(x,z)=>{const k=Math.abs(z)/span;return x*(1-.5*k*k*k)-k*k*chord*.35};
  const onWing=(x,z,dy=0)=>add(wc,[wingX(x,z),wingY(x,z)+dy,z]);
  const ribs=Math.max(7,Math.round(span/.9))*2;
  m.sheet(hi?36:12,hi?10:3,(s,t)=>{const z=(s*2-1)*span,x=(t-.5)*chord;return [...onWing(x,z),s*ribs,1-t]},cloth);
  for(const side of [1,-1])m.path(Array.from({length:hi?13:5},(_,k)=>onWing(chord*.5,side*span*k/(hi?12:4),-.02)),.07,INK.spar,5);
  // Struts stop at a fitting under the wing; a deeper indent means more of them.
  for(let k=0;k<S.struts;k++)for(const side of [1,-1]){
    const z=span*(.16+.5*k/Math.max(1,S.struts-1)),top=onWing((k%2?-.3:.3)*chord,side*z,-.1);
    const foot=at(uw+.06-.12*(k%2),side*.9);m.rod(foot,top,.055);if(hi){m.ball(top,.11,INK.iron);m.ball(foot,.12,INK.iron)}
  }
  // Bracing wires: one for each page that points at this one (at most eight).
  if(detail)for(let k=0;k<S.wires;k++){
    const side=k%2?-1:1,z=span*(.35+.55*((k>>1)+1)/Math.ceil(S.wires/2+.5));
    m.sag(at(uw+(k%4<2?.24:-.28),side*.9),onWing(0,side*z),.1,.016);
  }
  for(const side of [1,-1]){const z=span*.86,f=add(wc,[-chord*.3,wingY(0,z)-1,side*z]);m.pod(f,L*.06,.2+L*.008,paint);m.rod(f,add(f,[.15,1,0]),.035)}
  // The envelope: one long body of cloth over hoops, a bay for each heading.
  let top=wc[1]+.6;
  if(bag){
    const bl=L*(.74+.035*heads),R=L*.115,by=wc[1]+wingY(0,0)+R*.9,prof=q=>Math.pow(q,.55)*Math.pow(1-q,.42)/.563;
    m.sheet(hi?44:14,hi?18:7,(s,t)=>{const fr=(s*heads)%1,pinch=1-.045*Math.exp(-Math.pow(Math.min(fr,1-fr)/.09,2)),rad=R*prof(clamp(s,.003,.997))*pinch,a=t*Math.PI*2;
      return [(s-.42)*bl+L*.02,by+Math.cos(a)*rad*.92,Math.sin(a)*rad*1.12,s*heads,t*3]},{...cloth,glow:.4,wrap:true});
    m.rod([L*.05-bl*.4,by-R*.9,0],[L*.05+bl*.4,by-R*.9,0],.07);top=by+R;
    if(detail)for(let k=0;k<heads;k+=2)for(const side of [1,-1]){
      const q=(k+.5)/heads;m.sag([(q-.42)*bl+L*.02,by-R*prof(q)*.6,side*R*prof(q)*.85],at(clamp(.5+(q-.42)*.75,.1,.93),side*.96),.04,.013,INK.rope);
    }
  }
  // Engines: one for a page with a picture, set under the root of the wing; two small ones in the
  // leading edge when there are more pictures.
  const props=[];
  if(S.engines){
    const k=.8+L*.02,P=add(wc,[chord*.62,wingY(chord*.4,0)-.5*k,0]);
    for(const sx of [-1,1])for(const sz of [-1,1])m.rod(add(P,[sx*.45*k,.2*k,sz*.2*k]),add(wc,[chord*.3+sx*.3,wingY(chord*.3,0),sz*.5*k]),.045);
    for(const side of [1,-1])m.rod(at(.7,side*.5),add(P,[0,-.3*k,side*.3*k]),.05);
    m.pod(add(P,[-.15*k,-.05*k,0]),1.1*k,.36*k,mix(paint,INK.forest,.2),{nu:10,nv:10});
    m.box(P,[1.3*k,.5*k,.45*k],hex('#33443A'));
    if(hi)for(let c=0;c<6;c++)for(const side of [-1,1]){
      const base=add(P,[(-.5+c*.2)*k,.14*k,side*.12*k]);
      m.rod(base,add(base,[0,.3*k,side*.14*k]),.09*k,INK.iron,6);
      m.rod(add(P,[(-.5+c*.2)*k,.3*k,side*.3*k]),add(P,[(-.75+c*.2)*k,.36*k,side*.42*k]),.03,INK.dark,4);
    }
    m.box(add(P,[.5*k,-.02,0]),[.12*k,.8*k,.75*k],hex('#586A5C'));
    props.push({at:add(P,[.86*k,0,0]),size:k,phase:r()*6});
    for(let q=0;q<S.engines-1;q++){
      const z=(q%2?1:-1)*span*.24,N=add(onWing(chord*.5,z,.02),[.1,0,0]);
      m.pod(N,.7,.2,hex('#47584C'));props.push({at:add(N,[.62,0,0]),size:.52,phase:r()*6});
    }
  }
  // A tall fin and a tailplane: the rudder is one of the laws that were not changed.
  {const tp=at(.035,0,0),fh=D*.95+1.1,fl=L*.15,q2=(a,b,c,t)=>add(add(scale(a,(1-t)*(1-t)),scale(b,2*t*(1-t))),scale(c,t*t));
    const lead=t=>q2([fl*.55,0,0],[fl*.1,fh*.75,0],[-fl*.35,fh,0],t),trail=t=>t<.5?q2([-fl*.3,0,0],[-fl*.42,fh*.2,0],[-fl*.6,fh*.55,0],t*2):q2([-fl*.6,fh*.55,0],[-fl*.75,fh*.98,0],[-fl*.35,fh,0],t*2-1);
    m.sheet(hi?10:5,1,(s,t)=>{const p=add(tp,add(t?trail(s):lead(s),[0,-.1,0]));return [...p,s*5,t]},{...cloth,glow:.4});
    m.box(add(tp,[-fl*.3,fh*.62,0]),[L*.085,.05,B*1.25],hex('#E4DFCF'),p=>p,{glow:.3});
    m.rod(add(tp,[fl*.55,0,0]),add(tp,[-fl*.35,fh,0]),.05);
  }
  // The cabin is the side planking carried up and turned over into a roof, abaft the wing.
  let chimney=null;
  if(L>9){
    const u0=.1,u1=.4,hh=1.55,wall=mix(paint,INK.aline,.14);
    const rise=u=>Math.pow(Math.sin(Math.PI*clamp((u-u0)/(u1-u0),0,1)),.42);
    for(const side of [1,-1])m.sheet(hi?24:8,hi?8:4,(s,t)=>{
      const u=u0+s*(u1-u0),h=section(S,u),w=h.hb*(.74+.26*Math.sin(Math.PI*.7)),k=rise(u),up=Math.min(1,t/.6),over=Math.max(0,(t-.6)/.4);
      const y=h.sheer+hh*k*(up*.86+.14*Math.sin(over*Math.PI/2)),z=w*(1-.1*up*k)*(1-over*over*.999);
      return [(u-.5)*L,Math.max(y,h.sheer+h.hb*.22*(1-z/Math.max(.01,w))*(1-k)),side*z,s*3,t*8];
    },{col:wall,surface:3});
    // Round windows: lit when the page was mended today or yesterday.
    if(hi||ship.lit)for(const side of [1,-1])for(const u of [.2,.25,.3]){
      const h=section(S,u),w=h.hb*(.74+.26*Math.sin(Math.PI*.7)),C=[(u-.5)*L,h.sheer+hh*rise(u)*.5,side*(w*(1-.05*rise(u))+.06)];
      m.turned(add(C,[0,0,-side*.08]),add(C,[0,0,side*.03]),q=>.23,mix(wall,INK.forest,.45),{nu:1,nv:12});
      m.turned(add(C,[0,0,-side*.08]),add(C,[0,0,side*.045]),q=>.15*(1-q*.2),ship.lit?[.6,.585,.5]:INK.forest,{nu:2,nv:12,surface:ship.lit?5:0});
    }
    chimney=at(.2,.4,hh+.75);m.rod(at(.2,.4,hh*.2),chimney,.075,mix(paint,INK.forest,.5),6);
    if(hi)for(const side of [1,-1]){
      const rail=Array.from({length:7},(_,q)=>at(.42+.14*q/6,side*.97,.7));
      m.path(rail,.04,INK.spar);for(let q=0;q<7;q+=2)m.rod(at(.42+.14*q/6,side*.97,0),rail[q],.035);
    }
  }
  if(L>12){const x=at(.5,0,0)[0]-L*.04,mast=[x,top+1.6,0];
    m.rod([x,bag?top-.4:wc[1]+wingY(0,0),0],mast,.05);m.turned([x,top+.85,0],[x,top+1.35,0],q=>.32+.1*q,INK.spar,{nu:1,nv:8});
    m.sheet(1,1,(s,t)=>[x-.05-s*1.4,top+1.4+t*.3,0],{col:INK.sage});
  }
  // An open cockpit forward and its screen.
  {const cp=at(.8,0,.02),rad=Math.min(.55,B*.2);
    m.turned(add(cp,[0,-.06,0]),add(cp,[0,.1,0]),()=>rad,INK.dark,{nu:1,nv:12});
    m.box(add(cp,[.5,.25,0]),[.05,.5,Math.min(1,B*.4)],INK.sage,rotZ(-.5));
  }
  // Cargo on the deck: one case for each quoted line (at most eight).
  const cases=[INK.sage,INK.aline,hex('#D9D4C3'),INK.muted,hex('#9AA890'),hex('#6F8273')];
  for(let i=0;i<S.cargo;i++){
    const s=.32+.22*r(),turn=rotY((r()-.5)*.5);
    m.box(at(.58+.1*((i%4)/3),(i%2?-.35:.35)*(1-.3*r()),s/2-.05+(i>3?.42:0)),[s*(1+.6*r()),s,s*(1+.3*r())],cases[Math.floor(r()*6)],turn);
  }
  // Somebody was aboard today or yesterday: a lamp, a figure at the rail and washing on a line.
  let lamp=null;
  if(ship.lit&&detail){
    const foot=at(.47,.72,-.25);
    // A small rounded shadow of a person, not a likeness.
    m.turned(add(foot,[0,.05,0]),add(foot,[0,1.05,0]),q=>.13*Math.pow(Math.sin(Math.PI*clamp(q,.04,.96)),.45),INK.panel,{nu:8,nv:10,squash:[1,1.4]});
    m.turned(add(foot,[.01,1.02,0]),add(foot,[.01,1.2,0]),q=>.09*Math.sin(Math.PI*clamp(q,.05,.95)),INK.panel,{nu:8,nv:10});
    lamp=at(.45,0,1.2);m.ball(lamp,.13,[1,.965,.86],{surface:5});
    const a=at(.44,.5,.4),b=add(a,[L*.12,1.1,0]);m.sag(a,b,.35,.018);
    const linen=[INK.ivory,INK.sage,hex('#D9D4C3'),INK.aline];
    for(let i=1;i<6;i++){const p=lerp(a,b,i/6.5),w=.35+.3*r(),h=.5+.4*r(),y=p[1]-.33*Math.sin(i/6.5*Math.PI);
      m.sheet(1,1,(s,t)=>[p[0]+(s-.5)*w,y-t*h,p[2]+(s-.5)*w*.4],{col:linen[i%4]})}
  }
  return {...m.done(),shape:S,props,lamp,chimney,reach:Math.max(L/2,span)};
}
// One propeller of unit size, turning about x.
export function propellerMesh(){
  const m=meshBuilder();
  for(const side of [1,-1])m.box([0,side*.62,0],[.06,1.25,.2],hex('#C9C2AD'),rotY(side*.5));
  m.ball([0,0,0],.13,INK.dark);
  return m.done();
}

/* ---------- the places of the ships ---------- */
// The first ship flies near; the rest keep a lane that bends away to the horizon in two files.
// The order along the lane is the order of the fleet: the ship mended last is nearest.
export function stations(count,narrow){
  const R=rng(11),out=[narrow?[0,0,0,-1.25]:[4,1,0,-1.02]];
  for(let i=0;i<count-1;i++){
    const t=(i+.5)/Math.max(1,count-1),z=-300-t*620,x=(narrow?60:40)-t*(narrow?300:760)+Math.sin(t*3.3)*(-z*.04),y=(narrow?10:-14)+t*(narrow?90:50);
    out.push([x+(R()-.5)*26,y+(i%2?14-z*.03:-4)+(R()-.5)*9,z+(i%2?-150:0)+(R()-.5)*40,.9+(R()-.5)*.5]);
  }
  return out;
}
export const VIEW={wide:{eye:[-15,-1,44],look:[1,1.5,0],fov:36},narrow:{eye:[-6,-10,64],look:[0,5,0],fov:46}};
// Standing beside a chosen ship: its whole side, read from stern to bow.
export function besidePose(place,L,narrow){
  const h=place[3],side=[Math.sin(h),0,Math.cos(h)],fw=[Math.cos(h),0,-Math.sin(h)],P=place.slice(0,3);
  return {eye:add(add(add(P,scale(side,L*(narrow?3.4:1))),scale(fw,L*.12)),[0,L*.1,0]),
    look:add(add(P,scale(fw,narrow?0:L*.1)),[0,narrow?-L*.35:.3,0]),fov:narrow?46:36};
}

/* ---------- scenery: the land below, the harbour town and the clouds ---------- */
const HILLS=[[-10,-170,34,7000],[120,-300,26,9000],[-160,-330,22,8000]];
export const ground=(x,z)=>-92+HILLS.reduce((a,c)=>a+c[2]*Math.exp(-((x-c[0])**2+(z-c[1])**2)/c[3]),0)+2.5*Math.sin(x*.05)*Math.cos(z*.04);
export const PIERS=[[-2,-150,-.5,62],[-34,-158,-2.4,48],[18,-186,.35,54],[128,-282,-.9,50],[-150,-312,-1.9,44]];
// A house for each page that was never mended, gathered on the hills round the harbour.
export function landMesh(houses){
  const m=meshBuilder(),r=rng(9);
  m.sheet(120,90,(s,t)=>{const x=(s-.5)*2600,z=-700+(t-.5)*1900;return [x,ground(x,z),z]},{col:hex('#86977F')});
  const walls=[INK.ivory,INK.sage,hex('#D9D4C3'),hex('#CDD6C4')],roofs=[INK.muted,INK.panel,INK.line,INK.aline,INK.spar];
  let i=0,row=0;
  while(i<houses){
    const hill=HILLS[r()<.72?0:r()<.5?1:2],rad=9+4.2*Math.floor(row/2)*(.6+.8*r()),a0=r()*6.28,arc=.8+2.2*r(),step=2.6/rad;let a=a0;
    while(a<a0+arc&&i<houses){
      if(r()<.2){a+=step*(4+9*r());continue}
      const x=hill[0]+Math.cos(a)*rad*1.35,z=hill[1]+Math.sin(a)*rad,s=1.4+1.1*r(),hh=s*(.8+.8*r()),w=s*(.9+.7*r()),y=ground(x,z)-.2,turn=rotY(-a+(r()-.5)*.25);
      const wall=scale(walls[Math.floor(r()*4)],.86+.14*r()),roof=roofs[Math.floor(r()*5)],C=[x,y+hh/2,z];
      m.box(C,[s,hh,w],wall,turn);
      // A hipped roof: four slopes to one point.
      const eave=(sx,sz)=>add([x,y+hh,z],turn([sx*s*.56,0,sz*w*.56])),peak=[x,y+hh+s*.45,z];
      for(const [p,q] of [[[1,1],[1,-1]],[[1,-1],[-1,-1]],[[-1,-1],[-1,1]],[[-1,1],[1,1]]])m.sheet(1,1,(u,t)=>t?peak:u?eave(...q):eave(...p),{col:roof});
      i++;a+=step*(w/1.6+.25+.5*r());
    }
    row++;
  }
  for(const [x,z,ang,len] of PIERS){
    const y=ground(x,z)+1.2,turn=rotY(ang),wood=hex('#6F7F6C'),dark=hex('#33443A');
    m.box(add([x,y,z],turn([len/2,0,0])),[len,.5,4.2],wood,turn);
    for(let k=4;k<len;k+=7)for(const side of [1,-1]){
      const p=add([x,y,z],turn([k,0,side*1.7])),drop=Math.min(60,y-ground(p[0],p[2])+2);
      m.box([p[0],y-drop/2,p[2]],[.5,drop,.5],dark);
    }
  }
  {const x=26,z=-150,y=ground(x,z),dark=hex('#33443A');m.box([x,y+11,z],[1.4,22,1.4],dark);m.box([x+6,y+21.5,z],[20,.8,.8],dark,rotZ(.12))}
  return m.done();
}
// Clouds are soft discs that face the viewer: a floor under the ships, a few high ones, and banks
// that hide most of the town. Each: [x,y,z,width,height,r,g,b,picture].
export function cloudField(){
  const r=rng(5),out=[];
  const bank=(x,y,z,s,n)=>{
    const far=sm(100,900,-z);
    for(let i=0;i<n;i++){
      const dy=(r()-.35)*s*.36,up=sm(-.25,.25,dy/s),picture=Math.floor(r()*5);
      const col=mix(mix([128,146,134],[250,248,240],up),[226,234,226],far*.75).map(c=>c/255),k=s*(.45+.6*r())*(1-.5*up*r());
      out.push([x+(r()-.5)*s*1.7*(1-.5*up),y+dy,z+(r()-.5)*s*.5,k*1.5,k,...col,picture]);
    }
  };
  for(let i=0;i<34;i++){const z=-90-r()*900;bank((r()-.5)*(-z*1.6+200),-34-r()*30-(-z)*.03,z,40+90*r(),16)}
  for(let i=0;i<9;i++){const z=-200-r()*700;bank((r()-.5)*(-z*1.5),30+r()*90,z,50+70*r(),10)}
  for(const [x,y,z,s,n] of [[-80,-30,-60,50,18],[70,-36,-50,44,16],[-70,-48,-170,60,22],[95,-52,-200,70,24],[10,-58,-260,80,24],[-150,-50,-260,70,20],[60,-44,-120,36,14]])bank(x,y,z,s,n);
  return out;
}

/* ---------- small matrices (column major) ---------- */
export function perspective(fovDeg,aspect,near,far){
  const f=1/Math.tan(fovDeg*Math.PI/360),n=1/(near-far);
  return [f/aspect,0,0,0,0,f,0,0,0,0,(far+near)*n,-1,0,0,2*far*near*n,0];
}
export function ortho(l,r,b,t,n,f){return [2/(r-l),0,0,0,0,2/(t-b),0,0,0,0,-2/(f-n),0,-(r+l)/(r-l),-(t+b)/(t-b),-(f+n)/(f-n),1]}
export function lookAt(eye,target,up=[0,1,0]){
  const z=unit(sub(eye,target)),x=unit(cross(up,z)),y=cross(z,x);
  return [x[0],y[0],z[0],0,x[1],y[1],z[1],0,x[2],y[2],z[2],0,-(x[0]*eye[0]+x[1]*eye[1]+x[2]*eye[2]),-(y[0]*eye[0]+y[1]*eye[1]+y[2]*eye[2]),-(z[0]*eye[0]+z[1]*eye[1]+z[2]*eye[2]),1];
}
export function multiply(a,b){
  const o=new Array(16);
  for(let c=0;c<4;c++)for(let r=0;r<4;r++)o[c*4+r]=a[r]*b[c*4]+a[4+r]*b[c*4+1]+a[8+r]*b[c*4+2]+a[12+r]*b[c*4+3];
  return o;
}
// Where a ship stands: a turn about y (heading), then a pitch and a roll, then its place.
export function pose([x,y,z],heading,pitch=0,roll=0){
  const cy=Math.cos(heading),sy=Math.sin(heading),cx=Math.cos(pitch),sx=Math.sin(pitch),cz=Math.cos(roll),sz=Math.sin(roll);
  // R = Ry · Rx · Rz
  return [cy*cz+sy*sx*sz,cx*sz,-sy*cz+cy*sx*sz,0, -cy*sz+sy*sx*cz,cx*cz,sy*sz+cy*sx*cz,0, sy*cx,-sx,cy*cx,0, x,y,z,1];
}
export function project(m,p){
  const w=m[3]*p[0]+m[7]*p[1]+m[11]*p[2]+m[15];
  return [(m[0]*p[0]+m[4]*p[1]+m[8]*p[2]+m[12])/w,(m[1]*p[0]+m[5]*p[1]+m[9]*p[2]+m[13])/w,w];
}
