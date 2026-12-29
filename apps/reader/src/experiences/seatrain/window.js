// 海線: the view from inside the car, through the window on the far side. What passes is what
// stands off the track. Nothing here is outlined where it is a thing of nature or a person: the
// riders are soft bodies where the lamp does not reach, and they melt into the seat.
// Ported from the approved sample (proposal-sea-train-8); the numbers are the sample's.
export function createWindow({width:W,height:H,doc}){
const narrow=W<620;
let seed=3;const R=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296};
const hash=x=>{const s=Math.sin(x*127.1+3.7)*43758.5453;return s-Math.floor(s)};
const mix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t),rgb=(a,o=1)=>`rgba(${a.map(v=>v|0)},${o})`,lamp=[250,240,214];
const hits=[],PC={},FARS=new Map();let g=null;
const RIP=[];for(let i=0;i<2800;i++)RIP.push([R(),Math.pow(R(),1.6),R(),R()]);
const CL=[];for(let i=0;i<18;i++)CL.push([R(),R(),R(),R()]);
const wx=narrow?16:108,wy=narrow?74:84,ww=W-wx*2,wh=narrow?H*.52:H*.6,hz=wy+wh*.44,by=wy+wh;
function rr(x,y,w,h,r){g.beginPath();g.moveTo(x+r,y);g.arcTo(x+w,y,x+w,y+h,r);g.arcTo(x+w,y+h,x,y+h,r);g.arcTo(x,y+h,x,y,r);g.arcTo(x,y,x+w,y,r);g.closePath()}
function draw(ctx,S,t){g=ctx;seed=9;hits.length=0;const OFFL=S.off;
 let FAR=FARS.get(S.k);if(!FAR){let s=S.k*97+5;const r=()=>{s=(s*1664525+1013904223)>>>0;return s/4294967296};FAR=[];for(let i=0;i<Math.min(90,S.more);i++)FAR.push([.5+(r()+r()+r()-1.5)*.5,r(),r()]);FARS.set(S.k,FAR)}
 const dusk=Math.min(1,S.pos/6)*.92,sign=S.signs;
 const skyTop=mix([52,78,74],[9,15,15],dusk),mid=mix([126,150,138],[24,38,37],dusk),low=mix([222,226,206],[70,92,84],dusk);
 const seaA=mix(low,mid,.25),seaB=mix(mid,skyTop,.2),seaC=mix(skyTop,[8,14,13],.3);
 const seaCol=y=>{const u=(y-hz)/(by-hz);return u<.35?mix(seaA,seaB,u/.35):mix(seaB,seaC,(u-.35)/.65)};
 const wall=mix([24,37,32],[11,17,16],dusk*.6);g.fillStyle=rgb(wall);g.fillRect(0,0,W,H);
 const wl=g.createLinearGradient(0,0,0,H);wl.addColorStop(0,rgb(lamp,.12));wl.addColorStop(.35,rgb(lamp,.03));wl.addColorStop(1,'rgba(0,0,0,.3)');g.fillStyle=wl;g.fillRect(0,0,W,H);
 g.save();rr(wx,wy,ww,wh,24);g.clip();
 let sk=g.createLinearGradient(0,wy,0,hz);sk.addColorStop(0,rgb(skyTop));sk.addColorStop(.6,rgb(mid));sk.addColorStop(1,rgb(low));g.fillStyle=sk;g.fillRect(wx,wy,ww,hz-wy);
 for(const[a,b,cw,ca]of CL){const span=W*1.6,x=(((a*span-t*4)%span)+span)%span-W*.3,y=wy+(hz-wy)*(.15+b*.8),w=W*(.1+cw*.25),h=3+10*b;
  const gr=g.createRadialGradient(x,y,0,x,y,w),cc=mix(low,mid,.3+ca*.5);gr.addColorStop(0,rgb(cc,.2));gr.addColorStop(1,rgb(cc,0));g.save();g.translate(x,y);g.scale(1,h/w);g.translate(-x,-y);g.fillStyle=gr;g.beginPath();g.arc(x,y,w,0,7);g.fill();g.restore()}
 for(let i=0;i<50;i++){const a=R(),b=R(),o=R();if(dusk>.5){g.fillStyle=rgb([240,244,236],(dusk-.5)*o);g.fillRect(wx+a*ww,wy+b*(hz-wy)*.7,1.1,1.1)}}
 for(const[x0,w,h]of[[.1,.22,.03],[.62,.14,.018],[1.15,.3,.026]]){const span=W*1.7,x=(((x0*W-t*7)%span)+span)%span-W*.3;g.fillStyle=rgb(mix(mid,skyTop,.35),.6);g.beginPath();g.moveTo(x,hz+1);
  for(let i=0;i<=20;i++){const u=i/20;g.lineTo(x+w*W*u,hz-h*H*Math.pow(Math.sin(Math.PI*u),.8)*(.7+.3*Math.sin(u*9+x0*20)))}g.lineTo(x+w*W,hz+1);g.fill()}
 let se=g.createLinearGradient(0,hz,0,by);se.addColorStop(0,rgb(seaA));se.addColorStop(.35,rgb(seaB));se.addColorStop(1,rgb(seaC));g.fillStyle=se;g.fillRect(wx,hz,ww,by-hz);
 for(const[a,v,b,cc]of RIP){const y=hz+1+(by-hz)*v,sp=18+900*v*v,span=W*1.5,x=(((a*span-t*sp)%span)+span)%span-W*.25,w=(4+b*16)*(.3+v*1.4)*(1+v*2.5),h=.5+v*1.6;
  g.fillStyle=cc<.5?rgb(mix(low,[255,255,250],.2),.05+.08*b):rgb([6,12,11],.06+.08*b);g.beginPath();g.ellipse(x,y,w,h,0,0,7);g.fill()}

 const presence=(x,fy,s,seed,a,back)=>{const h=n=>hash(seed*31+n),lean=(h(1)-.5)*.12,tilt=(h(2)-.5)*.1,sh=.31+.06*h(3),drop=(h(4)-.5)*.05,tall=.8+.13*h(5),bow=h(6)>.55?.03+.07*h(7):0,hr=.128+.016*h(8),hat=back?0:(seed%3==1?1:seed%5==0?2:0);
  const key=[seed,Math.round(s),back].join();let o=PC[key];
  if(!o){const pad=s*.25,cw=Math.ceil(s*1.1+pad*2),ch=Math.ceil(s*1.15+pad*2);o=doc.createElement('canvas');o.width=cw;o.height=ch;const q=o.getContext('2d'),soft=typeof q.filter==='string',X=u=>cw/2+u*s,Y=v=>ch-pad-v*s*tall;
   const body=q2=>{q2.beginPath();const sy=.6,hx=lean+tilt,hy=.8-bow;
    q2.moveTo(X(-sh-.1),Y(-.05));q2.bezierCurveTo(X(-sh-.08),Y(.25),X(lean-sh-.02),Y(sy-.16-drop),X(lean-sh+.04),Y(sy-.05-drop));
    q2.bezierCurveTo(X(lean-sh*.6),Y(sy+.05-drop),X(lean-.1),Y(sy+.03),X(hx-.075),Y(sy+.07));
    q2.bezierCurveTo(X(hx-hr*1.4),Y(hy-.07),X(hx-hr*1.3),Y(hy+hr*1.1),X(hx),Y(hy+hr*1.1));
    q2.bezierCurveTo(X(hx+hr*1.3),Y(hy+hr*1.1),X(hx+hr*1.4),Y(hy-.07),X(hx+.075),Y(sy+.07));
    q2.bezierCurveTo(X(lean+.1),Y(sy+.03),X(lean+sh*.6),Y(sy+.05+drop),X(lean+sh-.04),Y(sy-.05+drop));
    q2.bezierCurveTo(X(lean+sh+.02),Y(sy-.16+drop),X(sh+.08),Y(.25),X(sh+.1),Y(-.05));q2.closePath()};
   const hatP=q2=>{const sy=.6,hx=lean+tilt,hy=.8-bow;q2.beginPath();
    // 帽子: つばのある帽子（山とつば）、つばのない帽子（頭にかぶさる丸み）。頭の傾きについていく
    {const ty=hy+hr*.62,rot=-tilt*1.6+(h(10)-.5)*.16;q2.save();q2.translate(X(hx),Y(ty));q2.rotate(rot);const U=s;
     if(hat==1){const bw=hr*(2.0+.4*h(11)),ch=hr*(1.0+.3*h(12));q2.ellipse(0,0,bw*U,hr*.36*U,0,0,7);
      q2.moveTo(-hr*1.02*U,0);q2.bezierCurveTo(-hr*1.0*U,-ch*.9*U,-hr*.7*U,-ch*U,-hr*.1*U,-ch*.92*U);q2.bezierCurveTo(hr*.3*U,-ch*1.02*U,hr*.95*U,-ch*.95*U,hr*1.02*U,0);q2.closePath()}
     else{q2.moveTo(-hr*1.2*U,hr*.12*U);q2.bezierCurveTo(-hr*1.35*U,-hr*.9*U,hr*.9*U,-hr*1.15*U,hr*1.3*U,-hr*.1*U);q2.bezierCurveTo(hr*1.2*U,hr*.3*U,-hr*.8*U,hr*.3*U,-hr*1.2*U,hr*.12*U);q2.closePath()}
     q2.restore()}};const both=q2=>{body(q2);q2.fill();if(hat){hatP(q2);q2.fill()}};
   // 芯は濃く、縁へ向かって二段でほどける
   if(soft)q.filter=`blur(${s*.032}px)`;else{q.shadowColor='rgba(7,12,11,.5)';q.shadowBlur=s*.06}q.fillStyle='rgba(7,12,11,.55)';both(q);
   if(soft)q.filter=`blur(${s*.012}px)`;else q.shadowBlur=s*.025;q.fillStyle='rgba(7,12,11,.62)';q.save();q.translate(cw/2,ch-pad);q.scale(.93,.96);q.translate(-cw/2,-(ch-pad));both(q);q.restore();if(soft)q.filter='none';else{q.shadowBlur=0;q.shadowColor='transparent'}
   // 上の灯りが、頭と肩の上の面にだけ薄くのる
   q.globalCompositeOperation='source-atop';const lg=q.createLinearGradient(0,Y(1.0),0,Y(.42));lg.addColorStop(0,`rgba(232,236,222,${back?.2:.13})`);lg.addColorStop(.35,'rgba(232,236,222,.03)');lg.addColorStop(1,'rgba(232,236,222,0)');q.fillStyle=lg;q.fillRect(0,0,cw,ch);
   const sl=q.createLinearGradient(0,Y(.62),0,Y(.5));sl.addColorStop(0,`rgba(232,236,222,${back?.1:.06})`);sl.addColorStop(1,'rgba(232,236,222,0)');q.fillStyle=sl;q.fillRect(0,Y(.62),cw,s*.14);
   // 裾は座席に溶ける
   q.globalCompositeOperation='destination-out';const fg=q.createLinearGradient(0,Y(.3),0,Y(-.04));fg.addColorStop(0,'rgba(0,0,0,0)');fg.addColorStop(1,'rgba(0,0,0,.9)');q.fillStyle=fg;q.fillRect(0,Y(.3),cw,ch);
   o.pad=pad;PC[key]=o}
  g.globalAlpha=Math.min(1,a);const br=1+.01*Math.sin(t*1.1+seed);g.drawImage(o,x-o.width/2,fy+o.pad-o.height*br+ (o.height*(br-1))*.0,o.width,o.height*br);g.globalAlpha=1};
 const streak=(x,y,len,w,col,o)=>{for(let i=0;i<len;i+=1.6){const u=i/len;g.fillStyle=rgb(col,o*(1-u)*(1-u)*(.5+R()*.5));g.beginPath();g.ellipse(x+(Math.sin(i*1.7+t*2+x*.01)*.5)*w*(1+u*2.5),y+i,w*(.5+R()*.9),.9+u*1.4,0,0,7);g.fill()}};
 const glow=(x,y,r,o)=>{const gr=g.createRadialGradient(x,y,0,x,y,r);gr.addColorStop(0,rgb(lamp,o));gr.addColorStop(.25,rgb(lamp,o*.35));gr.addColorStop(1,rgb(lamp,0));g.fillStyle=gr;g.beginPath();g.arc(x,y,r,0,7);g.fill()};
 // 沖の灯り: 流しきれないページ。数だけ
 for(const[a,b,o]of FAR){const x=wx+ww*a-t*9,y=hz+2+b*b*9;glow(x,y,5+3*o,.5+.4*o);g.fillStyle=rgb(lamp,.9);g.fillRect(x-.7,y-.7,1.4,1.4);streak(x,y+2,10+10*o,.8,lamp,.35)}
 // 分かれていく線路: 波の立たない帯と、照り返すレール
 for(let b=0;b<S.branches;b++){const bx=W*(b?1.5:1.0)-t*150,cur=b?.55:.8;
  for(let u=0;u<1;u+=.003){const x=bx-Math.pow(u,1.5)*W*cur-u*W*.08,y=by+26-(by+26-hz-5)*(1-Math.pow(1-u,2.3)),k=Math.pow(1-u,1.45);
   g.fillStyle=rgb(mix(seaCol(y),low,.12),.5);g.beginPath();g.ellipse(x,y,96*k+1,8*k+.7,-.12,0,7);g.fill()}
  for(let u=0;u<.75;u+=.012){const x=bx-Math.pow(u,1.5)*W*cur-u*W*.08,y=by+26-(by+26-hz-5)*(1-Math.pow(1-u,2.3)),k=Math.pow(1-u,1.45);
   g.fillStyle=rgb([8,14,13],.22*k);g.beginPath();g.ellipse(x,y,58*k,3.4*k+.3,-.12,0,7);g.fill()}
  for(const s of[-1,1])for(let u=0;u<1;u+=.0012){const n=Math.sin(u*310+s+b)*Math.sin(u*97);const x=bx-Math.pow(u,1.5)*W*cur-u*W*.08,y=by+26-(by+26-hz-5)*(1-Math.pow(1-u,2.3)),k=Math.pow(1-u,1.45);
   g.fillStyle=rgb(mix(low,[255,255,248],.45),(.07+.1*(n*.5+.5))*(k*.6+.4));g.beginPath();g.ellipse(x+s*38*k,y-1.5*k,5*k+.7,1.1*k+.35,-.14,0,7);g.fill()}}
 // 戻る線路: すぐ外を並んで走る。枕木は速さで溶けて暗い帯になり、レールは照り返さない
 if(S.back){const y0=by-70;for(let y=y0-30;y<y0+34;y+=2){g.fillStyle=rgb(mix(seaCol(y),low,.1),.55);g.fillRect(wx,y,ww,2.2)}
  const bd=g.createLinearGradient(0,y0-16,0,y0+22);bd.addColorStop(0,rgb([8,14,13],0));bd.addColorStop(.2,rgb([8,14,13],.2));bd.addColorStop(.8,rgb([8,14,13],.24));bd.addColorStop(1,rgb([8,14,13],0));g.fillStyle=bd;g.fillRect(wx,y0-16,ww,38);
  for(let i=0;i<60;i++){const x=((hash(i)*W*1.4-t*900)%(W*1.4)+W*1.4)%(W*1.4)+wx-100;g.fillStyle=rgb([8,14,13],.05+.06*hash(i*3));g.beginPath();g.ellipse(x,y0+3,90+80*hash(i*5),9,0,0,7);g.fill()}
  for(const dy of[-11,17]){const gr=g.createLinearGradient(0,y0+dy-2.5,0,y0+dy+2.5);gr.addColorStop(0,rgb([10,16,15],0));gr.addColorStop(.5,rgb([10,16,15],.42));gr.addColorStop(1,rgb([10,16,15],0));g.fillStyle=gr;g.fillRect(wx,y0+dy-2.5,ww,5)}}
 // 海に建つ家。線路に近いほど、駅のページと近い時刻に書いた。灯りは文のあるページだけ
 const N=S.houses.length,order=S.houses.map((h,i)=>i).sort((a,b)=>S.houses[b][1]-S.houses[a][1]);
 for(const i of order){const[name,minutes,lit]=S.houses[i],z=.56-.36*Math.min(1,minutes/30),k=(.5+z*2.9)*(narrow?.62:1),form=(i*2+S.k*2+1+(i>2?1:0))%3;
  const x=W*(.16+1.25*(i+.4)/N)-t*(14+330*z*z),y=hz+(by-hz)*z,dark=mix([10,16,15],mid,Math.max(0,.4-z*.6)),roofA=mix(dark,low,.34),roofB=mix(dark,low,.14),wallA=mix(dark,[4,7,7],.1),wallB=mix(dark,[4,7,7],.45);
  const w=[66,104,44][form]*k,h=[40,30,70][form]*k,fl=y-18*k,R0=(x0,y0,w0,h0,col)=>{g.fillStyle=col;g.fillRect(x0,y0,w0,h0)};
  // 脚と筋交い、水の映り
  const legs=[4,6,3][form];for(let j=0;j<legs;j++){const lx=x+w*(.05+.9*j/(legs-1));R0(lx-1.3*k,fl,2.6*k,20*k,rgb(dark))}
  g.strokeStyle=rgb(dark,.8);g.lineWidth=Math.max(.6,1.2*k);g.beginPath();g.moveTo(x+w*.05,fl+2*k);g.lineTo(x+w*.95,fl+16*k);g.moveTo(x+w*.95,fl+2*k);g.lineTo(x+w*.05,fl+16*k);g.stroke();
  streak(x+w*.5,y+3,(40+h*.5)*1,w*.42,[6,11,10],.24);
  R0(x-8*k,fl-4*k,w+16*k,4*k,rgb(mix(dark,low,.12)));
  // 壁（正面と、影になる側面）
  R0(x,fl-4*k-h,w,h,rgb(wallA));R0(x+w*.72,fl-4*k-h,w*.28,h,rgb(wallB));
  const top=fl-4*k-h;
  if(form===0){g.fillStyle=rgb(roofA);g.beginPath();g.moveTo(x-6*k,top);g.lineTo(x+w*.4,top-22*k);g.lineTo(x+w*.72,top);g.fill();g.fillStyle=rgb(roofB);g.beginPath();g.moveTo(x+w*.72,top);g.lineTo(x+w*.4,top-22*k);g.lineTo(x+w*.68,top-22*k);g.lineTo(x+w+6*k,top);g.fill();
   R0(x+w*.56,top-30*k,5*k,14*k,rgb(dark))}
  if(form===1){g.fillStyle=rgb(roofA);g.beginPath();g.moveTo(x-6*k,top+3*k);g.lineTo(x+4*k,top-12*k);g.lineTo(x+w-4*k,top-12*k);g.lineTo(x+w+6*k,top+3*k);g.fill();
   g.fillStyle=rgb([4,7,7],.85);g.beginPath();g.moveTo(x+w*.08,fl-4*k);g.lineTo(x+w*.08,fl-4*k-h*.55);g.quadraticCurveTo(x+w*.2,fl-4*k-h*.85,x+w*.32,fl-4*k-h*.55);g.lineTo(x+w*.32,fl-4*k);g.fill();
   R0(x+w,fl-4*k-h*.6,18*k,2.4*k,rgb(roofB));R0(x+w+16*k,fl-4*k-h*.6,2*k,h*.6,rgb(dark))}
  if(form===2){g.fillStyle=rgb(roofA);g.beginPath();g.moveTo(x-5*k,top);g.lineTo(x+w*.5,top-16*k);g.lineTo(x+w+5*k,top);g.fill();
   R0(x-10*k,fl-4*k-h*.48,w+14*k,2.4*k,rgb(mix(dark,low,.12)));for(let j=0;j<4;j++)R0(x-9*k+j*5*k,fl-4*k-h*.48-9*k,1.2*k,9*k,rgb(dark));R0(x-10*k,fl-4*k-h*.48-9*k,17*k,1.2*k,rgb(dark))}
  // 窓: 文のあるページは灯る。ないページは暗い硝子に空が映るだけ
  const wxs=form===1?[.52]:form===2?[.38]:[.3],wyv=form===2?.72:.5,lx=x+w*wxs[0],ly=fl-4*k-h*wyv,pw=[13,15,11][form]*k,phh=[15,12,14][form]*k;
  if(lit){R0(lx-pw/2,ly-phh/2,pw,phh,rgb(lamp,.96));R0(lx-.6*k,ly-phh/2,1.2*k,phh,rgb(mix(lamp,[60,60,50],.6)));glow(lx,ly,52*k,.42);streak(lx,y+5,(60+30*z)*k,3*k,lamp,.5)}
  else{R0(lx-pw/2,ly-phh/2,pw,phh,rgb(mix(dark,low,.22)));R0(lx-.6*k,ly-phh/2,1.2*k,phh,rgb(dark))}
  if(form===2&&lit){R0(lx-pw*.4,fl-4*k-h*.3,pw*.8,phh*.8,rgb(lamp,.5))}
  // 桟橋、舟、梯子
  if(form!==1){R0(x+w+8*k,fl-3*k,30*k,2.4*k,rgb(dark));R0(x+w+34*k,fl-3*k,2*k,16*k,rgb(dark));g.fillStyle=rgb(dark);g.beginPath();g.ellipse(x+w+52*k,y-1*k,15*k,2.8*k,0,0,7);g.fill()}
  else{g.fillStyle=rgb(dark);g.beginPath();g.ellipse(x+w*.2,y-1*k,13*k,2.6*k,0,0,7);g.fill()}
  for(let j=0;j<3;j++)R0(x+w*.86,fl+j*5*k,7*k,1*k,rgb(dark));
  hits.push({i,x:x-10*k,y:top-34*k,width:w+20*k,height:fl+22*k-(top-34*k)})}
 // 名前だけの駅: まだ書かれていない言葉。板が一枚、水に立つ
 S.signs.forEach((name,i)=>{const z=.66,x=W*(.3+i*.62)-t*230,y=hz+(by-hz)*z,dark=mix([10,16,15],mid,.12),bw=Math.max(110,name.length*17+30);
  g.fillStyle=rgb(dark);g.fillRect(x-bw*.5-22,y-8,bw+60,6);for(const u of[-bw*.5-12,0,bw*.5+26])g.fillRect(x+u-2,y-4,4,28);g.fillRect(x-bw*.5+10,y-76,4,70);g.fillRect(x+bw*.5-14,y-76,4,70);
  streak(x,y+24,60,bw*.45,[6,11,10],.2);
  g.fillStyle=rgb(mix(lamp,mid,.28));g.fillRect(x-bw*.5,y-80,bw,40);g.fillStyle=rgb(mix(dark,[4,7,7],.3));g.fillRect(x-bw*.5,y-48,bw,3);
  g.fillStyle=rgb([24,36,31]);g.font='15px "Noto Serif JP","Hiragino Mincho ProN","Yu Mincho",serif';g.textAlign='center';g.fillText(name,x,y-57);g.textAlign='left'});
 // 自分の電車の窓あかりが、すぐ下の水に落ちる
 for(let i=0;i<5;i++){const x=wx+ww*(.1+i*.2),gr=g.createRadialGradient(x,by+14,0,x,by+14,150);gr.addColorStop(0,rgb(lamp,.2));gr.addColorStop(1,rgb(lamp,0));g.save();g.translate(x,by+14);g.scale(1,.4);g.translate(-x,-by-14);g.fillStyle=gr;g.beginPath();g.arc(x,by+14,150,0,7);g.fill();g.restore()}
 const hg=g.createLinearGradient(0,hz-18,0,hz+26);hg.addColorStop(0,rgb(low,0));hg.addColorStop(.5,rgb(low,.28));hg.addColorStop(1,rgb(low,0));g.fillStyle=hg;g.fillRect(wx,hz-18,ww,44);
 // ガラスに映る車内: 暮れるほど濃い。向こう側の窓と、まだ乗っている影（低く、小さく）
 const rf=Math.max(0,dusk-.2)*.5;if(rf>0){for(let i=0;i<4;i++){const x=wx+ww*(.05+i*.245),y=wy+wh*.3,w=ww*.165,h=wh*.4;g.fillStyle=rgb(lamp,rf*.26);rr(x,y,w,h,10);g.fill()}
  for(let i=0;i<Math.min(1,OFFL.length);i++)presence(wx+ww*.4,wy+wh*.98,wh*.34,50,rf*1.5,0);
  for(let i=0;i<5;i++){const x=wx+ww*(.1+i*.2);g.fillStyle=rgb(lamp,rf*.45);g.beginPath();g.ellipse(x,wy+wh*.06,ww*.045,4,0,0,7);g.fill()}}
 g.restore();
 // 窓枠、中桟、框
 g.lineWidth=12;g.strokeStyle=rgb(mix(wall,[0,0,0],.4));rr(wx-7,wy-7,ww+14,wh+14,29);g.stroke();
 g.lineWidth=2.5;g.strokeStyle=rgb(mix(wall,lamp,.24));rr(wx,wy,ww,wh,24);g.stroke();
 g.fillStyle=rgb(mix(wall,[0,0,0],.3));g.fillRect(wx+ww*.5-4,wy,8,wh);g.fillStyle=rgb(mix(wall,lamp,.2));g.fillRect(wx+ww*.5-1,wy,1.5,wh);
 g.fillStyle=rgb(mix(wall,lamp,.18));g.fillRect(wx-26,by+13,ww+52,4);g.fillStyle=rgb(mix(wall,[0,0,0],.35));g.fillRect(wx-26,by+17,ww+52,7);
 // 向こう側の長椅子。乗っている影は、窓を背にして座る。間は均等にしない
 {const y0=by+30,y1=by+96;const bg=g.createLinearGradient(0,y0,0,y1+16);bg.addColorStop(0,rgb(mix([53,76,61],lamp,.06)));bg.addColorStop(1,rgb([22,33,28]));g.fillStyle=bg;rr(wx-12,y0,ww+24,y1-y0,10);g.fill();
  g.fillStyle=rgb([14,22,19]);rr(wx-18,y1-4,ww+36,18,8);g.fill();
  const n=OFFL.length,slots=({1:[.7],2:[.2,.72],3:[.15,.27,.76]})[n]||[],fs=narrow?wh*.46:wh*.5;
  for(let i=0;i<n;i++){const x=wx+ww*slots[i];
   // 座面の沈み
   g.fillStyle=rgb([8,13,12],.3);g.beginPath();g.ellipse(x,y1+3,fs*.36,6,0,0,7);g.fill();
   presence(x,y1+8,fs,OFFL[i],.9,0)}}
 // 壁の継ぎ目
 g.fillStyle=rgb([0,0,0],.16);for(const x of[wx-46,wx+ww+44])g.fillRect(x,0,2,H);
 // 網棚と吊り革
 g.fillStyle=rgb(mix(wall,[0,0,0],.5));g.fillRect(0,wy-52,W,6);g.fillStyle=rgb(mix(wall,lamp,.2));g.fillRect(0,wy-53,W,1.2);
 for(const fx of narrow?[.3,.76]:[.2,.47,.78]){const x=W*fx,y0=wy-46;g.fillStyle=rgb([6,10,10],.92);g.fillRect(x-2.5,y0,5,46);g.lineWidth=5;g.strokeStyle=rgb([6,10,10],.92);g.beginPath();g.moveTo(x-17,y0+50);g.lineTo(x+17,y0+50);g.lineTo(x+13,y0+80);g.lineTo(x-13,y0+80);g.closePath();g.stroke()}
 // 座席（vivia の緑）と白い枕カバー、となりの影（背中）
 const sy=H-(narrow?74:58),sx=W*(narrow?.64:.6);const sg=g.createLinearGradient(0,sy-40,0,H);sg.addColorStop(0,rgb(mix([53,76,61],lamp,.12)));sg.addColorStop(1,rgb([20,30,26]));g.fillStyle=sg;
 g.beginPath();g.moveTo(sx,H);g.lineTo(sx,sy+10);g.quadraticCurveTo(sx,sy-36,sx+44,sy-38);g.lineTo(W+10,sy-38);g.lineTo(W+10,H);g.fill();
 g.fillStyle=rgb(mix(lamp,wall,.6),.7);g.beginPath();g.moveTo(sx+6,sy-6);g.quadraticCurveTo(sx+6,sy-37,sx+44,sy-38.5);g.lineTo(sx+(narrow?120:230),sy-38.5);g.lineTo(sx+(narrow?120:230),sy-6);g.fill();

}
// The house under a point of the picture, the nearest one first.
function houseAt(x,y){
 for(let n=hits.length-1;n>=0;n--){const h=hits[n];if(x>=h.x&&x<=h.x+h.width&&y>=h.y&&y<=h.y+h.height)return h}
 return null;
}
return {draw,houseAt,houses:()=>hits.slice(),width:W,height:H,narrow,window:{x:wx,y:wy,width:ww,height:wh}};
}
