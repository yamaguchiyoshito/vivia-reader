// 海線: the view from outside. The train stays where it is in the picture and the sea comes to it.
// Everything is laid on one line of depth (P, G): d is how far ahead of the eye a thing lies.
// The rails are not drawn as lines: a band where no wave stands, and the light the rails throw back.
// Ported from the approved sample (proposal-sea-train-7); the numbers are the sample's.
export function createOutside({width:W,height:H,picture,gap:GAP=8}){
const narrow=W<620,ride=picture.ride,LAST=picture.last,ENDS=picture.ends,OFF=picture;
let g=null,Z=1,CX=0,STEP=1;
let seed=7;const R=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296};
const hash=x=>{const s=Math.sin(x*127.1+3.7)*43758.5453;return s-Math.floor(s)};
const mix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t),rgb=(a,o=1)=>`rgba(${a.map(v=>v|0)},${o})`;
const hz=H*(narrow?.5:.53),lamp=[250,240,214],DT=.97,LEN=narrow?.46:.62;
const N=narrow?[-W*.1,H*1.0]:[-W*.12,H*1.04],V=narrow?[W*.88,hz]:[W*.8,hz],KS=narrow?.62:1;
let NY=N[1];const P=d=>{const p=1/(1+Math.max(d,-.85));return[V[0]+(N[0]-V[0])*p,V[1]+(NY-V[1])*p,p]};
const G=(d,l,h)=>{const[x,y,p]=P(d);return[x+l*p*KS,y-h*p*KS,p]};
const poly=(col,...pts)=>{g.fillStyle=col;g.beginPath();g.moveTo(pts[0][0],pts[0][1]);for(let i=1;i<pts.length;i++)g.lineTo(pts[i][0],pts[i][1]);g.fill()};
seed=11;const RIP=[];for(let i=0;i<5200;i++)RIP.push([R()*13.4,(R()-.5)*5.2*W,R(),R(),R()]);
seed=5;const CLOUD=[];for(let i=0;i<26;i++)CLOUD.push([R(),R(),R(),R(),R(),R()]);
const sm=(a,b,x)=>{x=Math.min(1,Math.max(0,(x-a)/(b-a)));return x*x*(3-2*x)};

function draw(ctx,pos,time,speed=1){ // pos: 0 is the station boarded, LAST the station got off at
 g=ctx;seed=7;
 const arrived=pos>=LAST-1e-6,boarding=pos<.02,open=arrived||boarding,dusk=Math.min(1,pos/6)*.92,sT=pos*GAP,sEnd=ENDS?LAST*GAP+LEN+.16:1e9;
 const skyTop=mix([52,78,74],[9,15,15],dusk),mid=mix([126,150,138],[24,38,37],dusk),low=mix([222,226,206],[70,92,84],dusk);
 // 空
 let sk=g.createLinearGradient(0,0,0,hz);sk.addColorStop(0,rgb(skyTop));sk.addColorStop(.62,rgb(mid));sk.addColorStop(1,rgb(low));
 g.fillStyle=sk;g.fillRect(0,0,W,hz);
 for(const[a,b,cw,ch,cc0,ca]of CLOUD){const x=((a*1.2-.1)*W+time*1.2)%(W*1.2),y=hz*(.2+b*.75),w=W*(.12+cw*.3),h=4+ch*14*(y/hz);
  const gr=g.createRadialGradient(x,y,0,x,y,w),cc=mix(low,mid,.2+cc0*.6);gr.addColorStop(0,rgb(cc,.15+.1*ca));gr.addColorStop(1,rgb(cc,0));
  g.save();g.translate(x,y);g.scale(1,h/w);g.translate(-x,-y);g.fillStyle=gr;g.beginPath();g.arc(x,y,w,0,7);g.fill();g.restore()}
 for(let i=0;i<70;i++){const x=R()*W,y=R()*hz*.7,o=R();if(dusk>.5){g.fillStyle=rgb([240,244,236],(dusk-.5)*1.1*o*(1-y/hz));g.fillRect(x,y,1.1,1.1)}}
 const isle=(x0,w,h,o)=>{g.fillStyle=rgb(mix(mid,skyTop,.35),o);g.beginPath();g.moveTo(x0,hz+1);
  for(let i=0;i<=24;i++){const u=i/24;g.lineTo(x0+w*u,hz-h*Math.pow(Math.sin(Math.PI*u),.8)*(.7+.3*Math.sin(u*9+x0)))}g.lineTo(x0+w,hz+1);g.fill()};
 isle(W*.03,W*.2,H*.022,.55);isle(W*.52,W*.11,H*.012,.4);
 let se=g.createLinearGradient(0,hz,0,H);se.addColorStop(0,rgb(mix(low,mid,.25)));se.addColorStop(.3,rgb(mix(mid,skyTop,.15)));se.addColorStop(1,rgb(mix(skyTop,[8,14,13],.35)));
 g.fillStyle=se;g.fillRect(0,hz,W,H-hz);
 // 着くときに寄る（水平線は動かさない）
 const zoom=1+(narrow?.4:.6)*Math.max(sm(LAST-.55*1.35/GAP,LAST,pos),.5*(1-sm(0,.5*1.35/GAP,pos))),cx=P(DT+LEN*.5)[0]*(narrow?1:.9);NY=hz+(N[1]-hz)/zoom;Z=zoom;CX=cx;
 g.save();g.beginPath();g.rect(0,hz,W,H-hz+1);g.clip();g.translate(cx,hz);g.scale(zoom,zoom);g.translate(-cx,-hz);
 // さざ波。線路の上（浅い所）は波が立たない
 for(let n=0;n<RIP.length;n+=STEP){const[d0,l,a,b,cc]=RIP[n],d=((d0-sT)%13.4+13.4)%13.4-.6,[x0,y,p]=P(d),x=x0+l*p;if(x<-60||x>W+60||y>H+8)continue;
  const calm=d+sT-DT>sEnd?1:sm(70*KS,160*KS,Math.abs(l));if(calm<.05)continue;
  const w=(6+a*30)*p*1.6,h=Math.max(.5,1.7*p*(.5+b)),wob=.6+.4*Math.sin(time*1.3+cc*40);
  g.fillStyle=cc<.5?rgb(mix(low,[255,255,250],.2),(.05+.08*b)*calm*wob):rgb([6,12,11],(.06+.08*a)*calm);
  g.beginPath();g.ellipse(x,y,w,h,0,0,7);g.fill()}
 const dEnd=Math.min(40,sEnd-sT+DT);
 poly(rgb(low,.07),G(-.8,-95,0),G(dEnd,-95,0),G(dEnd,95,0),G(-.8,95,0));
 const s0=Math.ceil((sT-DT-.6)/.07)*.07;for(let s=s0;s<Math.min(sT+9,sEnd);s+=.07){const[x,y,p]=P(s-sT+DT);g.fillStyle=rgb([8,14,13],.3*Math.min(1,p*2.4));
  g.beginPath();g.ellipse(x,y,62*p*KS,Math.max(.5,3*p),-.06,0,7);g.fill()}
 for(const side of[-1,1]){for(let s=s0;s<Math.min(sT+16,sEnd);s+=.012){const d=s-sT+DT,[x,y,p]=P(d);const n=Math.sin(s*91.7+side)*Math.sin(s*37.1);if(n<-.55+p*.4)continue;
  g.fillStyle=rgb(mix(low,[255,255,248],.4),(.2+.3*(n*.5+.5))*Math.min(1,p*3));g.beginPath();g.ellipse(x+side*44*p*KS,y-1.5*p,Math.max(.8,(12*p*p+2*p)*KS),Math.max(.45,1.1*p),-.22,0,7);g.fill()}}
 // 車止め（線路が尽きる所）
 if(ENDS){const d=sEnd-sT+DT;if(d>-.7){const dk=rgb(mix([10,16,15],mid,.2));for(const l of[-44,44])poly(dk,G(d,l-3,0),G(d,l+3,0),G(d,l+3,40),G(d,l-3,40));
  poly(dk,G(d,-56,30),G(d,56,30),G(d,56,40),G(d,-56,40));for(const l of[-44,44])poly(dk,G(d,l-2,36),G(d+.08,l-2,0),G(d+.08,l+2,0),G(d,l+2,30))}}
 function streak(x,y,len,w,col,o){for(let i=0;i<len;i+=1.6){const u=i/len,j=Math.sin(i*1.7+time*2.2+x)*.5+(R()-.5)*.6;g.fillStyle=rgb(col,o*(1-u)*(1-u)*(.5+R()*.5));
  g.beginPath();g.ellipse(x+j*w*(1+u*2.5),y+i,w*(.5+R()*.9),.9+u*1.4,0,0,7);g.fill()}}
 function glow(x,y,r,o){const gr=g.createRadialGradient(x,y,0,x,y,r);gr.addColorStop(0,rgb(lamp,o));gr.addColorStop(.25,rgb(lamp,o*.35));gr.addColorStop(1,rgb(lamp,0));g.fillStyle=gr;g.beginPath();g.arc(x,y,r,0,7);g.fill()}
 function shade(b,sh,sw,o){const[sx,by]=b,gr=g.createLinearGradient(0,by-sh,0,by);gr.addColorStop(0,rgb([8,13,12],.7*o));gr.addColorStop(1,rgb([8,13,12],.32*o));g.fillStyle=gr;
  g.beginPath();g.ellipse(sx,by-sh+sw*.6,sw*.55,sw*.62,0,0,7);g.fill();
  g.beginPath();g.moveTo(sx-sw*.75,by);g.quadraticCurveTo(sx-sw*.9,by-sh*.72,sx,by-sh*.78);g.quadraticCurveTo(sx+sw*.9,by-sh*.72,sx+sw*.75,by);g.fill()}
 // 駅。ホームは線路に沿う。長さ=この駅を指すページの数。待合は二つ以上に指される駅だけ
 const NEAR=58,FAR=132,DOORS=[.109,.396,.609,.896];
 function station(i){const d=i*GAP-sT+DT;if(d<DT-1.0||d>70)return;const inn=ride[i][1]+1,HM=1+1.3*Math.max(0,.3-P(d)[2])/.3,TOP=15*HM,Lw=.2+.06*inn,d0=d+.02,d1=d0+Lw;
  const p=P(d)[2],k=p*KS,dark=mix([10,16,15],mid,Math.min(.7,(1-p)*.8)),here=(arrived&&i===LAST)||(boarding&&i===0),on=d<DT-.05?.5:1;
  const n=inn+1;for(let j=0;j<=n;j++){const dd=d0+Lw*j/n;for(const l of[NEAR+5,FAR-5]){const a=G(dd,l,TOP),b=G(dd,l,-5);g.fillStyle=rgb(dark,.9);g.fillRect(a[0]-1.4*a[2]*KS,a[1],Math.max(1,2.8*a[2]*KS),b[1]-a[1])}}
  const mdl=G((d0+d1)/2,FAR,0);streak(mdl[0],mdl[1]+2*k,54*k,(G(d0,FAR,0)[0]-G(d1,FAR,0)[0])*-.45,[6,11,10],.2);
  poly(rgb(mix(dark,[4,7,7],.4)),G(d0,FAR,TOP),G(d1,FAR,TOP),G(d1,FAR,TOP-9),G(d0,FAR,TOP-9));
  poly(rgb(mix(dark,[4,7,7],.2)),G(d0,NEAR,TOP),G(d0,FAR,TOP),G(d0,FAR,TOP-9),G(d0,NEAR,TOP-9));
  const top=[G(d0,NEAR,TOP),G(d1,NEAR,TOP),G(d1,FAR,TOP),G(d0,FAR,TOP)];poly(rgb(mix(dark,low,.16+.2*Math.min(1,HM-1))),...top);
  // 灯り一つ。床に光の輪
  const lb=G(d0+.035,FAR-12,TOP),lt=G(d0+.035,FAR-12,TOP+82*HM),lh=G(d0+.035,FAR-30,TOP+80*HM);
  g.save();g.beginPath();g.moveTo(...top[0]);for(const t of top.slice(1))g.lineTo(t[0],t[1]);g.clip();
  const fg=g.createRadialGradient(lb[0],lb[1],0,lb[0],lb[1],130*k);fg.addColorStop(0,rgb(lamp,.5*on));fg.addColorStop(1,rgb(lamp,0));g.fillStyle=fg;g.fillRect(lb[0]-140*k,lb[1]-60*k,280*k,120*k);
  // 着いた駅は、扉の光がホームに落ちる
  if(here)for(const u of DOORS){const dd=DT+LEN*u;if(dd<d0||dd>d1)continue;const a=G(dd,NEAR,TOP),gr=g.createRadialGradient(a[0],a[1],0,a[0],a[1],70*k);gr.addColorStop(0,rgb(lamp,.75));gr.addColorStop(1,rgb(lamp,0));
   g.save();g.translate(a[0],a[1]);g.scale(1,.42);g.translate(-a[0],-a[1]);g.fillStyle=gr;g.beginPath();g.arc(a[0],a[1],70*k,0,7);g.fill();g.restore()}
  g.restore();
  g.fillStyle=rgb(dark);g.fillRect(lb[0]-1*k,lt[1],Math.max(1,2.2*k),lb[1]-lt[1]);poly(rgb(dark),lt,lh,[lh[0],lh[1]+2*k],[lt[0],lt[1]+2*k]);
  glow(lh[0],lh[1]+3*k,Math.max(8,110*k),.5*on);glow(lh[0],lh[1]+3*k,Math.max(2.4,10*k),.95*on);
  const wl=G(d0+.035,FAR+4,0);streak(wl[0],wl[1]+6*k,Math.max(20,190*k),Math.max(1,5*k),lamp,.5*on);
  // 待合: 線路に背を向けない小屋。屋根が空を受ける
  if(inn>=2){const a0=d1-.11,a1=d1-.025,l0=FAR-40,l1=FAR-6,hh=TOP+56*HM;
   poly(rgb(mix(dark,[4,7,7],.35)),G(a0,l1,TOP),G(a1,l1,TOP),G(a1,l1,hh),G(a0,l1,hh));
   poly(rgb(mix(dark,[4,7,7],.15)),G(a0,l0,TOP),G(a0,l1,TOP),G(a0,l1,hh),G(a0,l0,hh));
   poly(rgb(lamp,.16*on),G(a0,l0+4,TOP+16),G(a0,l1-8,TOP+16),G(a0,l1-8,hh-12),G(a0,l0+4,hh-12));
   poly(rgb(mix(dark,low,.3)),G(a0-.012,l0-8,hh+3),G(a1+.012,l0-8,hh+3),G(a1+.012,l1+5,hh-2),G(a0-.012,l1+5,hh-2))}
  // 降りた影: 数は、この駅を指すほかのページ
  const off=boarding?0:here?1:sm(i-.02*1.35/GAP,i+.1*1.35/GAP,pos);if(off>0)for(let j=0;j<ride[i][1];j++){const u=(j+.5)/ride[i][1],b=G(d0+.07+(Lw-.2)*u+.02*hash(j+i),NEAR+18+34*hash(j*3+i),TOP);
   shade(b,(36+9*hash(j*7+i))*b[2]*KS,8.5*b[2]*KS,off)}
  if(here&&!ride[i][1]){} }
 // 電車
 function train(){const bob=Math.sin(time*5.1)*.5*(arrived?0:speed),h0=150,SL=50;
  const T=(u,v,l=SL)=>{const a=G(DT+LEN*u,l,h0*v);return[a[0],a[1]+bob,a[2]]};
  const q4=(u0,u1,v0,v1,col,l=SL)=>poly(col,T(u0,v0,l),T(u1,v0,l),T(u1,v1,l),T(u0,v1,l));
  const body=mix([34,54,45],mid,.08),k0=T(0,0)[2]*KS,k1=T(1,0)[2]*KS;
  // 水に映る車体と窓あかり
  for(let u=0;u<=1;u+=.03){const a=T(u,0),kk=a[2]*KS;streak(a[0],a[1]+2,110*kk,7*kk,[5,9,9],.3)}
  for(let u=.03;u<=1;u+=.05){const a=T(u,0),kk=a[2]*KS;streak(a[0]+4*kk,a[1]+34*kk,80*kk,7*kk,lamp,.2)}
  // 水を分けた跡
  if(!arrived&&speed>.02)for(let i=0;i<170;i++){const u=R(),side=R()<.5?-1:1,a=G(DT-u*1.2+.25*R(),side*(52+u*170)*(.8+.4*R()),0);
   g.fillStyle=rgb([238,242,232],(.22*(1-u)+.03)*R()*speed);g.beginPath();g.ellipse(a[0],a[1]+(R()-.5)*5*a[2],(8+u*30)*a[2]*KS,(1.2+u*2)*a[2]*KS,0,0,7);g.fill()}
  else for(let i=0;i<680;i++)R();
  // 前照灯が先の水を照らす
  {const a=T(1,.0,-40),b=T(1,.0,40),c1=G(DT+LEN+.75,150,0),c0=G(DT+LEN+.75,-150,0);const gr=g.createLinearGradient(a[0],a[1],c1[0],c1[1]);gr.addColorStop(0,rgb(lamp,.2));gr.addColorStop(1,rgb(lamp,0));poly(gr,a,b,c1,c0)}
  // 床下の機器と台車
  q4(.015,.985,.03,.17,rgb([7,11,10]));for(const[u0,u1]of[[.17,.3],[.33,.4],[.66,.8]])q4(u0,u1,.02,.15,rgb([12,18,16]));
  for(const u of[.055,.105,.395,.445,.555,.605,.895,.945]){const a=T(u,.05);g.fillStyle=rgb([3,6,6]);g.beginPath();g.ellipse(a[0],a[1],9.5*a[2]*KS,10*a[2]*KS,0,0,7);g.fill();
   if(!arrived&&speed>.05){g.fillStyle=rgb([238,242,232],.3*speed*(.5+.5*hash(u+Math.floor(time*12))));g.beginPath();g.ellipse(a[0]-6*a[2],a[1]+8*a[2]*KS,13*a[2]*KS,3*a[2]*KS,0,0,7);g.fill()}}
  // うしろの面（丸い屋根、貫通扉、窓二つ、尾灯）
  const rb=mix(body,[6,10,10],.42),A=(l,v)=>T(0,v,l);
  g.fillStyle=rgb(rb);g.beginPath();g.moveTo(...A(-SL,.13));g.lineTo(...A(SL,.13));g.lineTo(...A(SL,.97));g.quadraticCurveTo(A(0,1.16)[0],A(0,1.16)[1],A(-SL,.97)[0],A(-SL,.97)[1]);g.fill();
  for(const[l0,l1]of[[-42,-17],[17,42]]){poly(rgb(lamp,.5),A(l0,.5),A(l1,.5),A(l1,.8),A(l0,.8));poly(rgb(mix(lamp,[60,60,50],.6),.5),A(l0,.5),A(l1,.5),A(l1,.57),A(l0,.57))}
  poly(rgb([5,8,8],.92),A(-12,.15),A(12,.15),A(12,.86),A(-12,.86));poly(rgb(lamp,.3),A(-7,.52),A(7,.52),A(7,.78),A(-7,.78));
  poly(rgb(mix(rb,low,.2)),A(-SL,.425),A(SL,.425),A(SL,.445),A(-SL,.445));poly(rgb([5,8,8]),A(-30,.09),A(30,.09),A(30,.14),A(-30,.14));
  for(const l of[-36,36]){const a=A(l,.3);g.fillStyle='rgba(182,74,62,.95)';g.beginPath();g.arc(a[0],a[1],2.6*k0+.5,0,7);g.fill();const gr=g.createRadialGradient(a[0],a[1],0,a[0],a[1],12*k0);gr.addColorStop(0,'rgba(182,74,62,.35)');gr.addColorStop(1,'rgba(182,74,62,0)');g.fillStyle=gr;g.beginPath();g.arc(a[0],a[1],12*k0,0,7);g.fill()}
  // 屋根（丸み: 手前の肩が空を受ける）
  poly(rgb(mix(body,low,.2)),T(0,1.07,0),T(1,1.07,0),T(1,.97,-SL),T(0,.97,-SL));
  poly(rgb(mix(body,low,.42)),T(0,1.07,0),T(1,1.07,0),T(1,.97,SL),T(0,.97,SL));
  for(const u of[.1,.2,.3,.4,.6,.7,.8,.9])poly(rgb(mix(body,low,.25)),T(u-.016,1.075,8),T(u+.016,1.075,8),T(u+.016,1.115,8),T(u-.016,1.115,8));
  // 側面: 上ほど空を映す
  {const a=T(.5,.97),b=T(.5,.13),gr=g.createLinearGradient(a[0],a[1],b[0],b[1]);gr.addColorStop(0,rgb(mix(body,low,.2)));gr.addColorStop(.35,rgb(body));gr.addColorStop(1,rgb(mix(body,[6,10,10],.35)));q4(0,1,.13,.97,gr)}
  q4(0,1,.425,.445,rgb(mix(body,low,.3)));q4(0,1,.83,.845,rgb(mix(body,low,.22)));q4(0,1,.13,.16,rgb([6,10,10],.7));
  // 潮の跡（腰板に縦の筋）。飾りで、データではない
  for(let i=0;i<46;i++){const u=hash(i*1.7),w=.003+.006*hash(i*2.9),v1=.2+.2*hash(i*4.1);q4(u,u+w,.14,v1,rgb(mix(low,[255,255,250],.3),.05+.07*hash(i*5.3)))}
  for(let i=0;i<14;i++){const u=hash(i*9.1+2);q4(u,u+.004,.5+.3*hash(i),.83,rgb([5,8,8],.12))}
  // 窓と扉。一両に窓六つと扉二つ。影の乗る窓=これから降りる影の数
  const left=ride.slice(Math.min(LAST,Math.floor(pos+.9))+1).reduce((s,r)=>s+r[1],0);const WORD=[7,2,10,4,0,9,5,11,3,8,1,6];
  for(let car=0;car<2;car++){const c0=car*.5;for(let j=0;j<8;j++){const u0=c0+.03+j*.0575,u1=u0+.043,door=j===1||j===6;
   if(door){q4(u0-.002,u1+.002,.14,.86,rgb(mix(body,[6,10,10],.45)));q4(u0+.004,u0+.0195,.5,.78,rgb(lamp,.8));q4(u0+.0235,u1-.004,.5,.78,rgb(lamp,.8));q4(u0-.002,u1+.002,.1,.14,rgb([10,15,14]));
    if(open){const a=u0+.003,b=u1-.003;q4(a,b,.16,.84,rgb(mix(lamp,[150,140,112],.38)));q4(a,b,.16,.23,rgb(mix(lamp,[70,66,52],.6)));q4(a,b,.79,.84,rgb([255,253,240],.9));
     q4(a+.006,(a+b)/2-.002,.5,.76,rgb(mix(skyTop,mid,.5)));q4((a+b)/2+.002,b-.006,.5,.76,rgb(mix(skyTop,mid,.5)));q4((a+b)/2-.0012,(a+b)/2+.0012,.23,.79,rgb(mix(lamp,[60,60,50],.7)));
     q4(a,b,.44,.455,rgb(mix(lamp,[90,84,66],.55)));q4(u0-.002,a,.14,.86,rgb([5,8,8]));q4(b,u1+.002,.14,.86,rgb([5,8,8]))}continue}
   q4(u0-.003,u1+.003,.465,.805,rgb(mix(body,[6,10,10],.5)));const br=.86+.12*hash(j+car*11);q4(u0,u1,.48,.79,rgb(lamp,br));
   q4(u0,u1,.48,.555,rgb(mix(lamp,[58,74,58],.62),.9));q4(u0,u1,.755,.79,rgb([255,253,240],.55));q4(u0,u1,.655,.663,rgb(mix(body,[6,10,10],.3),.7));
   if(WORD.indexOf(car*6+(j>6?j-2:j>1?j-1:j))<left){const m=T((u0+u1)/2,.555),t2=T((u0+u1)/2,.69),w=(T(u1,0)[0]-T(u0,0)[0])*.3;
    g.fillStyle='rgba(20,28,26,.6)';g.beginPath();g.ellipse(t2[0],t2[1],w*.7,w*.8,0,0,7);g.fill();
    g.beginPath();g.moveTo(m[0]-w*1.25,m[1]);g.quadraticCurveTo(m[0]-w,t2[1]+w*.6,m[0],t2[1]+w*.5);g.quadraticCurveTo(m[0]+w,t2[1]+w*.6,m[0]+w*1.25,m[1]);g.fill()}}}
  q4(.492,.508,.12,1.0,rgb([5,8,8]));
  g.strokeStyle=rgb(low,.4);g.lineWidth=1;g.beginPath();g.moveTo(...T(0,.97));g.lineTo(...T(1,.97));g.stroke();
  const m=T(.5,.6);glow(m[0],m[1],h0*k0*1.5,.09);const f=T(1,.3);glow(f[0]+5,f[1],24*k1+8,.5)}
 // 線路の外にあるもの（車窓から見える側=向こう側の海）
 const seaTone=mix(mid,skyTop,.15);
 for(const st in OFF.branches)for(let b=0;b<OFF.branches[st];b++){const sA=st*GAP+.9+b*1.3,len=3.6+b*.5,sgn=b%2?1:-1,wide=sgn*(1700+b*300);
  for(let u=0;u<1;u+=.004){const d=sA+u*len-sT+DT;if(d<-.7)continue;const a=G(d,-Math.pow(u,1.7)*wide,0),k=a[2]*KS*(1-u*.35);
   g.fillStyle=rgb(mix(seaTone,low,.14),.4*(1-u*.7));g.beginPath();g.ellipse(a[0],a[1],88*k+.6,8*k+.5,-.1,0,7);g.fill()}
  for(const sd of[-1,1])for(let u=0;u<1;u+=.0016){const d=sA+u*len-sT+DT;if(d<-.7)continue;const a=G(d,-Math.pow(u,1.7)*wide+sd*40,0),k=a[2]*KS,n=Math.sin(u*300+sd+b)*.5+.5;
   g.fillStyle=rgb(mix(low,[255,255,248],.4),(.03+.06*n)*Math.min(1,a[2]*3)*(1-u*.8));g.beginPath();g.ellipse(a[0],a[1]-1.5*k,6*k+.6,1.1*k+.3,-.2,0,7);g.fill()}}
 // 戻る線路: 出てきた駅へ返っているリンク。来た区間に並んで走る。電車は通らないので、レールは照り返さない
 for(const[st,to]of OFF.back){const s0=to*GAP+.3,s1=st*GAP+.3,lat=x=>-190*Math.max(0,Math.min(1,(x-s0)/.7,(s1-x)/.7));
  for(let x=Math.max(s0,sT-DT-.8);x<s1;x+=.02){const a=G(x-sT+DT,lat(x),0),k=a[2]*KS;g.fillStyle=rgb(mix(seaTone,low,.1),.45);g.beginPath();g.ellipse(a[0],a[1],84*k+.6,8*k+.5,-.1,0,7);g.fill()}
  for(let x=Math.max(s0,sT-DT-.8);x<s1;x+=.07){const a=G(x-sT+DT,lat(x),0),k=a[2]*KS;g.fillStyle=rgb([8,14,13],.4*Math.min(1,a[2]*2.4));g.beginPath();g.ellipse(a[0],a[1],58*k,Math.max(.5,3*a[2]),-.06,0,7);g.fill()}
  for(const sd of[-1,1])for(let x=Math.max(s0,sT-DT-.8);x<s1;x+=.01){const a=G(x-sT+DT,lat(x)+sd*40,0),k=a[2]*KS;g.fillStyle=rgb([10,16,15],.34*Math.min(1,a[2]*3));g.beginPath();g.ellipse(a[0],a[1]-1.5*k,8*k+.6,1.2*k+.3,-.2,0,7);g.fill()}}
 OFF.houses.slice().sort((a,b)=>b[1]-a[1]).forEach(([st,m,lit,j])=>{const d=st*GAP+(st?-1.2-j*1.15:1.6+j*1.15)-sT+DT;if(d<-.6||d>40)return;
  const L=-(190+m/30*1500),L2=L-84,d2=d+.085,p=P(d)[2],k=p*KS,dark=mix([10,16,15],mid,Math.min(.7,(1-p)*.8)),fl=24,hh=fl+58;
  for(const dd of[d+.008,d2-.008])for(const l of[L-6,L2+6]){const a=G(dd,l,fl),b=G(dd,l,-4);g.fillStyle=rgb(dark,.9);g.fillRect(a[0]-1.2*a[2]*KS,a[1],Math.max(1,2.4*a[2]*KS),b[1]-a[1])}
  const w0=G(d+.04,L,0);streak(w0[0],w0[1]+2*k,60*k,34*k,[6,11,10],.22);
  poly(rgb(mix(dark,low,.12)),G(d-.01,L+8,fl),G(d2+.01,L+8,fl),G(d2+.01,L2-8,fl),G(d-.01,L2-8,fl));
  poly(rgb(mix(dark,[4,7,7],.45)),G(d,L,fl),G(d2,L,fl),G(d2,L,hh),G(d,L,hh));
  poly(rgb(mix(dark,[4,7,7],.15)),G(d,L,fl),G(d,L2,fl),G(d,L2,hh),G(d,(L+L2)/2,hh+26),G(d,L,hh));
  poly(rgb(mix(dark,low,.3)),G(d-.006,L+7,hh-3),G(d2+.006,L+7,hh-3),G(d2+.006,(L+L2)/2,hh+27),G(d-.006,(L+L2)/2,hh+27));
  if(lit){poly(rgb(lamp,.95),G(d,L-30,fl+22),G(d,L-52,fl+22),G(d,L-52,fl+44),G(d,L-30,fl+44));const c0=G(d,L-41,fl+33);glow(c0[0],c0[1],Math.max(6,60*k),.42);const wl2=G(d-.02,L-41,0);streak(wl2[0],wl2[1]+3*k,Math.max(14,120*k),Math.max(1,4*k),lamp,.45)}
  else poly(rgb(mix(dark,low,.22)),G(d,L-30,fl+22),G(d,L-52,fl+22),G(d,L-52,fl+44),G(d,L-30,fl+44))});
 const order=[];for(let i=0;i<=LAST;i++)order.push(i);
 for(const i of order.filter(i=>i*GAP-sT>LEN-.02).reverse())station(i);
 train();
 for(const i of order.filter(i=>i*GAP-sT<=LEN-.02).reverse())station(i);
 g.restore();
 const hzg=g.createLinearGradient(0,hz-H*.05,0,hz+H*.07);hzg.addColorStop(0,rgb(low,0));hzg.addColorStop(.5,rgb(low,.32));hzg.addColorStop(1,rgb(low,0));g.fillStyle=hzg;g.fillRect(0,hz-H*.05,W,H*.12);
 const vg=g.createLinearGradient(0,0,0,H);vg.addColorStop(0,'rgba(0,0,0,.28)');vg.addColorStop(.25,'rgba(0,0,0,0)');vg.addColorStop(.7,'rgba(0,0,0,0)');vg.addColorStop(1,'rgba(0,0,0,.55)');g.fillStyle=vg;g.fillRect(0,0,W,H);
}
// Where the train stands in the picture, for the button that lies over it.
function trainRect(){
 const pts=[[0,0],[1,0],[0,1.12],[1,1.12]].map(([u,v])=>G(DT+LEN*u,50,150*v)).map(([x,y])=>[CX+(x-CX)*Z,hz+(y-hz)*Z]);
 const xs=pts.map(p=>p[0]),ys=pts.map(p=>p[1]);return {x:Math.min(...xs),y:Math.min(...ys),width:Math.max(...xs)-Math.min(...xs),height:Math.max(...ys)-Math.min(...ys)};
}
// Fewer waves for a machine that cannot keep up: every second one, a little stronger.
function setDetail(d){STEP=d<1?2:1}
return {draw,trainRect,setDetail,width:W,height:H,narrow};
}
