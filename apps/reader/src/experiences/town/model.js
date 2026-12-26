// 町 (prototype): a hillside town across the water at night (DESIGN.md, 町). A house is a
// page, a neighbourhood is a map topic, and a lit window is a page somebody opened in the
// last three days. The hills, the trees, the lanes and the water are scenery, not data.
// Pure: the same input gives the same town, and nothing here touches the document.

export const LIGHT_HOURS=72;
const HOUR=3600000;

export function rng(seed){
  let a=seed>>>0;
  return ()=>{a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296};
}
const hash=text=>{let h=2166136261;for(let i=0;i<text.length;i++){h^=text.charCodeAt(i);h=Math.imul(h,16777619)}return h>>>0};
const gauss=r=>Math.sqrt(-2*Math.log(1-r()))*Math.cos(6.283185307*r());
function valueNoise(seed){
  const cache=new Map();
  const at=i=>{let v=cache.get(i);if(v===undefined){v=rng(seed+i*7919)();cache.set(i,v)}return v};
  return x=>{const i=Math.floor(x),f=x-i,u=f*f*(3-2*f);return at(i)*(1-u)+at(i+1)*u};
}

// history: analytics/history.json — intervals {end, changes:[{id,delta}]} of the public view
// counters. A page is lit while its last counted opening is at most three days old; the
// light is full for a day, lower for the second, lowest for the third, then out. The counters
// do not say who opened a page, and an interval can be many hours long.
export function townLamps(history,now){
  const lamps=new Map();
  if(!Array.isArray(history))return lamps;
  for(const row of history){
    const end=Date.parse(row?.end);if(!(end<=now)||!Array.isArray(row.changes))continue;
    const hours=(now-end)/HOUR;if(hours>LIGHT_HOURS)continue;
    for(const change of row.changes){
      if(!(change?.delta>0)||typeof change.id!=='string')continue;
      const lamp=lamps.get(change.id);
      if(lamp){lamp.count+=change.delta;lamp.hours=Math.min(lamp.hours,hours)}
      else lamps.set(change.id,{count:change.delta,hours});
    }
  }
  for(const lamp of lamps.values())lamp.level=lamp.hours<=24?1:lamp.hours<=48?.62:.36;
  return lamps;
}
export const lampWhen=lamp=>lamp.hours<=24?'この1日に':lamp.hours<=48?'2日前ごろに':'3日前ごろに';

// landscape: the map snapshot ({pages:[{id,title}], tags:[{name,ids:[page index]}]}).
// A page stands in the first topic that names it; pages in no topic stand along the water.
export function townLayout(landscape){
  const pages=Array.isArray(landscape?.pages)?landscape.pages:[],tags=Array.isArray(landscape?.tags)?landscape.tags:[];
  // One town for every width: a narrow screen looks at a part of it and moves along the shore.
  // The slope fills the frame; the sky is the strip that is left above the ridge.
  const W=1440,H=680,water=Math.round(H*.74),k=1.5;
  const r=rng(11),n1=valueNoise(21),n2=valueNoise(22),n3=valueNoise(23),f1=valueNoise(3),f2=valueNoise(4),tn=valueNoise(5);
  const lift=x=>Math.max(0,1-x/(W*.6))*H*.1;
  const nearAt=x=>Math.max(H*.09,Math.min(water-H*.06,water-H*.14-H*.6*(n1(x/330)*.62+n2(x/112)*.27+n3(x/34)*.11)-lift(x)));
  const farAt=x=>water-H*.3-H*.3*(f1(x/360+9)*.65+f2(x/120+9)*.35);
  const STEP=4,near=[],far=[];
  for(let x=0;x<=W;x+=STEP){near.push(nearAt(x)-tn(x/5)*4-tn(x/17+50)*5);far.push(farAt(x))}
  // Lanes: bands with no house, which climb the slope and leave dark gaps.
  const lanes=Array.from({length:5},()=>({x:(.08+.84*r())*W,lean:(r()-.5)*.9*W}));
  const onLane=(x,t)=>lanes.some(l=>Math.abs(x-(l.x+l.lean*t+Math.sin(t*9+l.x)*7))<7+5*(1-t));
  const span=x=>Math.max(30,water-nearAt(Math.min(W,Math.max(0,x)))-34);
  const seen=new Set(),topics=[];
  for(const tag of tags){
    const own=[];
    for(const index of Array.isArray(tag?.ids)?tag.ids:[]){const page=pages[index];if(page&&!seen.has(page.id)){seen.add(page.id);own.push(page)}}
    if(own.length)topics.push({name:String(tag.name??''),pages:own});
  }
  const order=topics.map((_,i)=>i);
  for(let i=order.length-1;i>0;i--){const j=Math.floor(r()*(i+1));[order[i],order[j]]=[order[j],order[i]]}
  const spots=[];
  const stand=(page,topic,pick)=>{
    // A few tries to keep off the lanes and off the bare upper slope; the last try stands.
    let x=0,t=0;
    for(let i=0;i<40;i++){[x,t]=pick();if(x>12&&x<W-12&&t<.88&&!onLane(x,t))break}
    spots.push({page,topic,x:Math.min(W-12,Math.max(12,x)),t:Math.min(.88,t)});
  };
  order.forEach((index,slot)=>{
    const topic=topics[index],count=topic.pages.length;
    const cx=W*.04+W*.92*(slot+.5)/order.length+(r()-.5)*.04*W,ct=.1+.62*r();
    const sx=(30+count*.62),st=.09+count*.0009;
    // Two standard deviations at most: no house stands alone far up the hill.
    const bound=v=>Math.max(-2,Math.min(2,v));
    for(const page of topic.pages)stand(page,topic.name,()=>[cx+bound(gauss(r))*sx,Math.abs(ct+bound(gauss(r))*st)]);
  });
  for(const page of pages)if(!seen.has(page.id))stand(page,null,()=>[12+r()*(W-24),Math.abs(gauss(r))*.06]);
  const TER=20*k,items=[],houses=[];
  for(const spot of spots){
    const {x,page}=spot,q=rng(hash(String(page.id)));
    const y=Math.max(nearAt(x)+22,water-3-Math.round(spot.t*span(x)/TER)*TER+(q()-.5)*5);
    const depth=Math.min(1,(water-y)/(H*.42)),s=(1-.52*depth)*k,kind=q();
    const house={kind:'house',id:page.id,title:String(page.title??''),topic:spot.topic,x,y,s,depth,tone:.82+.36*q(),
      w:(20+18*q())*s,h:(11+7*q())*s*(kind<.18?1.7:1),form:kind<.5?'side':kind<.82?'gable':'lean',
      roof:(6+6*q())*s,skew:(q()-.5)*7*s,deep:(6+7*q())*s*(q()<.5?-1:1),wing:.35+.25*q(),wingSide:q()<.5?-1:1,
      // The window, fixed for the page: its width, its place, whether a curtain softens it.
      window:{wide:q()>.7,w:q(),h:q(),dx:(q()-.5)*.6,dy:q(),soft:q()<.4,warm:q(),strength:.6+.4*q(),spill:q()<.5}};
    items.push(house);houses.push(house);
  }
  // Tree shadows in the gaps: low, uneven crowns, wider than tall.
  for(let i=0,count=150;i<count;i++){
    const x=r()*W,t=.05+.85*r(),y=Math.max(nearAt(x)+18,water-3-t*span(x)),depth=Math.min(1,(water-y)/(H*.42)),s=(1-.52*depth)*k;
    const crown=[],lobes=9+Math.floor(r()*5),rx=(12+14*r())*s,ry=(7+7*r())*s;
    for(let j=0;j<lobes;j++){const a=Math.PI*(j/(lobes-1)),wob=.72+.5*r();crown.push([-Math.cos(a)*rx*wob,-Math.sin(a)*ry*wob*(1+.5*r())])}
    items.push({kind:'tree',x,y,s,depth,crown,foot:rx});
  }
  items.sort((a,b)=>a.y-b.y);
  return {frame:{W,H,water,step:STEP},near,far,items,houses,topics:topics.map(t=>({name:t.name,pages:t.pages.length}))};
}

// The lit houses, with the place and size of each window, nearest last.
export function litHouses(layout,lamps){
  const lit=[];
  for(const house of layout.houses){
    const lamp=lamps.get(house.id);if(!lamp)continue;
    const {s,window:win}=house,w=(win.wide?9+4*win.w:3.5+2.5*win.w)*s,h=(4.5+2.5*win.h)*s;
    lit.push({house,lamp,w,h,x:house.x+win.dx*(house.w-w)*.8,y:house.y-house.h+(1.5+1.5*win.dy)*s+h/2,power:lamp.level*win.strength});
  }
  return lit;
}

// Each light broken down the water, as short dashes fixed for the light. Only their sideways
// place moves when the view sways them (sway, phase); a dash never blinks.
export function waterStreaks(layout,lit){
  const {H,water}=layout.frame,depth=H-water,dashes=[];
  for(const one of lit){
    const q=rng(Math.round(one.x*13+one.y*7)),s=one.house.s,length=(85+180*one.power)*(.55+.45*s),phase=q()*6.283185307;
    for(let d=(water-one.house.y)*.14;d<length&&d<depth-2;d+=(1+2.5*q())*(1+d/length*2)){
      const f=d/length,alpha=one.power*Math.pow(1-f,1.5)*(.45+.55*s)*(.25+.75*q())*.85,w=(2+3*q())*(1+f*2.4)*s+1.5;
      // glint: when and how often this dash catches the light for a moment (a period of 3 to 10 seconds).
      dashes.push({x:one.x+(q()-.5)*(3+f*18)-w/2,y:water+d,w,h:.8+f*1.3,alpha,sway:(.6+4.4*f)*s,phase:phase+d*.045,
        far:f,glint:q()*6.283185307,every:3+7*q(),spark:Math.min(1,(.35+.65*q())*one.power*(.45+.55*s))});
    }
  }
  return dashes;
}
// One dash at the water's time t (seconds). Three things move, and none of them is data:
// the dash sways sideways (as before), its light swells and sinks as a slow wave crosses the
// water toward the shore, and now and then it catches the light for a fraction of a second
// (the glint). The glint is the only quick change, and it is short, small and never a flash
// of the whole streak. t === null is the resting water: no wave and no glint.
const TAU=6.283185307;
export const WATER={sway:TAU/8,wave:TAU/5.5,waveDown:.085,waveAcross:.011,dim:.42,glintPower:60,glintGain:.85,glintWide:.35};
export function streakAt(d,t){
  if(t===null)return {x:d.x,w:d.w,alpha:d.alpha};
  const wave=.5+.5*Math.sin(t*WATER.wave+d.y*WATER.waveDown+d.x*WATER.waveAcross+d.phase);
  const catchLight=Math.pow(Math.max(0,Math.sin(t*TAU/d.every+d.glint)),WATER.glintPower);
  const alpha=Math.min(1,d.alpha*(WATER.dim+(1-WATER.dim)*wave)+catchLight*d.spark*WATER.glintGain*(1-.5*d.far));
  const w=d.w*(1+WATER.glintWide*catchLight);
  return {x:d.x+d.sway*Math.sin(t*WATER.sway+d.phase)-(w-d.w)/2,w,alpha};
}
// Where a view narrower than the town begins: the stretch of shore with the most light.
export function brightestStretch(layout,lit,span){
  const {W}=layout.frame;if(span>=W)return 0;
  let best=(W-span)/2,most=-1;
  for(let x=0;x<=W-span;x+=20){
    let sum=0;for(const one of lit)if(one.x>=x+span*.08&&one.x<=x+span*.92)sum+=one.power;
    if(sum>most){most=sum;best=x}
  }
  return most>0?best:(W-span)/2;
}
