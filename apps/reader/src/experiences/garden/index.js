// 庭: the map topics as stones in a dry garden, seen from the veranda (DESIGN.md, GDN-001–017).
// The sand lies deep and clear round the stones the hand came back to; elsewhere it is nearly still.
// No line is drawn in the sand: the furrows show as light on the relief and as gathered grains.
import {bindFullscreen} from '../../runtime/fullscreen/index.js?v=r04d2b2';
import {sourceURL} from '../../data/articles.js?v=r04c1';
import {gardenTopics,returnedPages,layout,sandFieldSteps,noise,rng} from './model.js?v=garden2';

// One family: the vivia greens with paper and ink (GDN-012). No colour stands for a material.
const PALETTE={
  dark:{paper:'#16231E',sky0:'#101b17',sky1:'#243631',haze:'#263a33',hill:'#1c2c27',wood:'#15221c',wall:'#46534a',wallLo:'#313c35',tile:'#0d1512',gravel0:'#3b4a43',gravel1:'#2a3832',moss0:'#2f4537',moss1:'#243629',leafNew:'#6a8a6f',leafOld:'#172a1f',bark:'#121c17',earth:'#31443a',stone0:'#66746c',stone1:'#39453f',floor0:'#1d2a24',floor1:'#101813',ink:'#e6eadf',shade:'#040806',room:'#060a08',light:'#b6c6bb',rim:'#cfdcd2'},
  light:{paper:'#F5F5ED',sky0:'#E2EAE5',sky1:'#F7F5EC',haze:'#F0F1E9',hill:'#B9C8C0',wood:'#8EA291',wall:'#F3F0E3',wallLo:'#DEDAC8',tile:'#48594F',gravel0:'#F4F2E6',gravel1:'#E0DDCB',moss0:'#B7C4A8',moss1:'#93A688',leafNew:'#B2C4A2',leafOld:'#375040',bark:'#465A4B',earth:'#B9C8C0',stone0:'#D5D8CE',stone1:'#A2A99F',floor0:'#E6E4D4',floor1:'#CECCB9',ink:'#263D30',shade:'#22362B',room:'#262C25',light:'#FFFEF6',rim:'#FFFFFA'}
};
const hex=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16));
const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
const mix=(a,b,f)=>{const x=hex(a),y=hex(b);f=clamp(f);return '#'+x.map((v,i)=>Math.round(v+(y[i]-v)*f).toString(16).padStart(2,'0')).join('')};
const rgba=(h,a)=>{const x=hex(h);return 'rgba('+x[0]+','+x[1]+','+x[2]+','+clamp(a)+')'};

// The sand as an image, with no stroke in it. The rake is a phase field (model.js). It is
// shown twice over: as one low light from the back left falling on the relief, and as grains
// that gather in the furrows and thin on the crests. Furrows waver and fade in places; they
// are deep and whole only where the hand came back. It is worked out in small steps (each
// `yield` is a place to stop), so that the page is never held while the sand is laid.
function* sandSteps(L,night,q,key,doc){
  const P=night?PALETTE.dark:PALETTE.light,fine=Math.min(3,Math.max(1,q*2));
  // The stones first, nearest last, one at a time.
  for(const s of L.stones){if(s.image?.key!==key)stoneImage(s,P,night,fine,key,doc);yield}
  if(L.field?.q!==q)L.field=yield* sandFieldSteps(L,q);
  const {cw,ch,phase,fresh,edge,depthAt}=L.field,{yFar}=L.frame;
  const canvas=doc.createElement('canvas');canvas.width=cw;canvas.height=ch;
  const c=canvas.getContext('2d'),image=c.createImageData(cw,ch),D=image.data;
  const lo=hex(P.shade),hi=hex(P.rim),lx=-.5,ly=-.866,r=rng(771),still=.2,aL=night?.16:.6,aS=night?.6:.3;
  for(let y=1;y<ch-1;y++){
    if(y%8===0)yield;
    const z=depthAt(y/q+yFar),far=.4+.6*Math.min(1,z/.7),gz=.3+.7*Math.min(1,z/.6);let carry=0;
    for(let x=1;x<cw-1;x++){
      const i=y*cw+x,p=phase[i],w=phase[i-1],e=phase[i+1],n=phase[i-cw],s=phase[i+cw];let v=0,m=0;
      if(p===p&&w===w&&e===e&&n===n&&s===s){
        const gx=(e-w)/2,gy=(s-n)/2,gl=Math.hypot(gx,gy)||1e-6,k=fresh[i],X=x/q;
        const pp=p+.16*(noise(X*.012,p*.9)-.5)+.5*(noise(X*.0035,p*.21)-.5);
        let patch=Math.min(1,Math.max(0,(noise(X*.007+40,p*.33)-.2)*1.9));patch+=(1-patch)*Math.min(1,k*1.3);
        const amp=(still+(1-still)*k)*far*edge[i]*patch*Math.max(0,Math.min(1,(.42-gl)/.22)),ang=6.2832*pp;
        v=-Math.sin(ang)*(gx*lx+gy*ly)/gl*amp*.6;if(v<0)v*=1.15;
        m=Math.max(-1,Math.min(1,amp*2.4*Math.cos(ang)))*.6;
      }
      if(carry){v+=carry;carry=0}
      else{const u=r();
        if(u<.085*(1-m)*(1-m*.5)*gz){const t=-(.3+.7*r())*.85;v+=t;if(r()<.45*gz)carry=t*.8}
        else if(u>1-.075*(1+m)*gz){const t=(.3+.7*r())*.95;v+=t;if(r()<.45*gz)carry=t*.8}}
      const col=v>0?hi:lo,j=i*4;D[j]=col[0];D[j+1]=col[1];D[j+2]=col[2];D[j+3]=Math.min(1,Math.abs(v))*(v>0?aL:aS)*255;
    }
  }
  c.putImageData(image,0,0);
  return canvas;
}

// A stone as an image, with no line on it. Its faces are flat tones; a ridge is only a quick
// turn of tone between two of them, a few hundredths of the stone wide. The matter is slow
// mottling and a grain finer and fainter than the sand's. The foot darkens where it meets
// the ground, and the outline is the stone's own edge against the sand: nothing traces it.
function stoneImage(s,P,night,k,key,doc){
  const {A,B,C,D,E,F,M,M2,N}=s.shape,{x,y,w,h}=s,pad=w*.12,x0=x-w*.8,y0=y-h-pad,bw=w*1.6,bh=h+pad*1.5;
  const cw=Math.ceil(bw*k),ch=Math.ceil(bh*k),canvas=doc.createElement('canvas');canvas.width=cw;canvas.height=ch;
  const t=canvas.getContext('2d',{willReadFrequently:true}),path=points=>{t.beginPath();points.forEach((p,i)=>i?t.lineTo(p[0],p[1]):t.moveTo(p[0],p[1]));t.closePath()};
  t.setTransform(k,0,0,k,-x0*k,-y0*k);
  // By night the lit face is lifted and the shaded face dropped, so the stone stands off the sand.
  // A small stone has little room for a turn of tone, so its two sides are set further apart.
  const small=Math.max(0,Math.min(1,(46-w)/30));
  const lit=night?mix(P.stone0,P.rim,.22+.2*small):mix(P.stone0,P.paper,.25+.3*small),dark=night?mix(P.stone1,P.shade,.55+.2*small):mix(P.stone1,P.shade,.3+.25*small);
  path([A,B,C,D,E,F]);t.fillStyle=dark;t.strokeStyle=dark;t.lineWidth=w*.12;t.lineJoin='round';t.stroke();t.fill();
  path([A,B,C,M,N]);{const l=t.createLinearGradient(0,y-h,0,y);l.addColorStop(0,lit);l.addColorStop(1,mix(lit,P.stone1,night?.45:.6));t.fillStyle=l;t.fill()}
  path([C,D,M2,M]);t.fillStyle=mix(P.stone0,P.stone1,night?.42:.38);t.fill();
  const image=t.getImageData(0,0,cw,ch),d=image.data;
  // The turn of tone at a ridge: three passes of a short mean, along rows and then columns.
  const radius=Math.round(w*.014*k),line=new Float32Array(Math.max(cw,ch));
  const smooth=(start,step,count,c)=>{
    for(let pass=0;pass<3;pass++){
      for(let i=0;i<count;i++)line[i]=d[start+i*step+c];
      let sum=0,n=0;
      for(let i=0;i<=Math.min(radius,count-1);i++){sum+=line[i];n++}
      for(let i=0;i<count;i++){
        d[start+i*step+c]=sum/n;
        const add=i+radius+1,drop=i-radius;
        if(add<count){sum+=line[add];n++}
        if(drop>=0){sum-=line[drop];n--}
      }
    }
  };
  if(radius)for(let c=0;c<3;c++){for(let j=0;j<ch;j++)smooth(j*cw*4,4,cw,c);for(let i=0;i<cw;i++)smooth(i*4,cw*4,ch,c)}
  const r=rng(s.seed+91),sh=hex(P.shade),rm=hex(P.rim),yb=(y-y0)*k,foot=h*.2*k;
  for(let j=0;j<ch;j++){
    const ft=Math.max(0,Math.min(1,(j-(yb-foot))/foot)),weigh=ft*ft*(night?.5:.4),Y2=j/k+y0;
    for(let i=0;i<cw;i++){
      const q=(j*cw+i)*4,X=i/k+x0;
      let v=(noise(X*.07+s.seed%97,Y2*.12)-.5)*.2+(noise(X*.3,Y2*.45+s.seed%13)-.5)*.1-weigh;
      const u=r();if(u<.05)v-=.1+.16*r();else if(u>.965)v+=.08+.14*r();
      const c=v>0?rm:sh,a=Math.min(1,Math.abs(v))*(v>0?(night?.3:.6):(night?.75:.55));
      d[q]+=(c[0]-d[q])*a;d[q+1]+=(c[1]-d[q+1])*a;d[q+2]+=(c[2]-d[q+2])*a;d[q+3]=255}
  }
  t.putImageData(image,0,0);
  t.globalCompositeOperation='destination-in';path([A,B,C,D,E,F]);t.fillStyle='#000';t.fill();
  return s.image={key,canvas,x:x0,y:y0,w:bw,h:bh};
}

// Draws the whole scene. Everything is derived from the layout: the same input gives the same picture.
export function drawGarden(g,L,{night=false,selected=null,sand=null}={}){
  const P=night?PALETTE.dark:PALETTE.light,{W,H,yWall,yFar,yFloor,eave,Y,narrow}=L.frame;
  g.lineCap='round';g.lineJoin='round';
  const soft=(x,y,rx,ry,col,a)=>{g.save();g.translate(x,y);g.scale(1,ry/rx);const w=g.createRadialGradient(0,0,0,0,0,rx);w.addColorStop(0,rgba(col,a));w.addColorStop(.55,rgba(col,a*.55));w.addColorStop(1,rgba(col,0));g.fillStyle=w;g.beginPath();g.arc(0,0,rx,0,7);g.fill();g.restore()};
  const poly=q=>{g.beginPath();q.forEach((p,i)=>i?g.lineTo(p[0],p[1]):g.moveTo(p[0],p[1]));g.closePath()};
  const ell=(x,y,rx,ry)=>{g.beginPath();g.ellipse(x,y,rx,ry,0,0,6.2832)};
  // Beyond the wall: the borrowed ridge lines.
  {const s=g.createLinearGradient(0,0,0,yWall);s.addColorStop(0,P.sky0);s.addColorStop(1,P.sky1);g.fillStyle=s;g.fillRect(0,0,W,yWall)}
  const ridge=(base,amp,col,seed,a)=>{const r=rng(seed),ph=[r()*6,r()*6,r()*6];g.fillStyle=rgba(col,a);g.beginPath();g.moveTo(0,yWall);
    for(let x=0;x<=W+8;x+=8)g.lineTo(x,base-amp*(.55*Math.sin(x/310+ph[0])+.3*Math.sin(x/140+ph[1])+.15*Math.sin(x/61+ph[2])));
    g.lineTo(W,yWall);g.closePath();g.fill()};
  const rise=yWall*.38;
  ridge(yWall-rise,rise*.48,P.hill,5,.55);ridge(yWall-rise*.48,rise*.31,mix(P.hill,P.wood,.5),9,.7);ridge(yWall-rise*.14,rise*.18,P.wood,14,night?.9:.75);
  // The earthen wall: level, weathered from the top down (GDN-010).
  {const w=g.createLinearGradient(0,yWall,0,yFar);w.addColorStop(0,mix(P.wall,P.wallLo,.55));w.addColorStop(.5,P.wall);w.addColorStop(1,P.wallLo);g.fillStyle=w;g.fillRect(0,yWall,W,yFar-yWall);
    const r=rng(31);
    for(let i=0;i<26;i++){const x=r()*W,wd=40+r()*150,d=(.25+r()*.6)*(yFar-yWall),st=g.createLinearGradient(0,yWall,0,yWall+d);
      st.addColorStop(0,rgba(night?P.shade:P.bark,night?.3:.1));st.addColorStop(1,rgba(P.bark,0));g.fillStyle=st;g.fillRect(x,yWall,wd,d)}
    for(let i=0;i<9;i++)soft(r()*W,yFar-2,70+r()*120,9+r()*10,P.earth,night?.1:.22);
    g.fillStyle=P.tile;g.fillRect(0,yWall-11,W,12);g.fillStyle=rgba(P.paper,night?.08:.25);g.fillRect(0,yWall-11,W,1.5);g.fillStyle=rgba(P.shade,night?.5:.22);g.fillRect(0,yWall+1,W,5)}
  // The court.
  const ground=g.createLinearGradient(0,yFar,0,yFloor);ground.addColorStop(0,mix(P.gravel0,P.haze,.4));ground.addColorStop(.35,P.gravel0);ground.addColorStop(1,P.gravel1);
  g.fillStyle=ground;g.fillRect(0,yFar,W,yFloor-yFar);
  {const ws=g.createLinearGradient(0,yFar,0,yFar+22);ws.addColorStop(0,rgba(P.shade,night?.45:.16));ws.addColorStop(1,rgba(P.shade,0));g.fillStyle=ws;g.fillRect(0,yFar,W,22)}
  soft(W*.47,Y(.36),W*.33,narrow?120:84,P.light,night?.08:.6);
  // The sand (GDN-005), once it is laid. Until then the court is bare.
  if(sand)g.drawImage(sand.canvas,0,yFar,W,yFloor-yFar);
  // Moss: a collar of the same width at every foot. It says nothing about the pages (GDN-004).
  const mossFill=[0,1].map(d=>{const m=g.createLinearGradient(0,yFar,0,yFloor);m.addColorStop(0,mix(mix(P.moss0,P.haze,.35),P.leafOld,d*.12));m.addColorStop(.4,mix(P.moss0,P.moss1,d*.6));m.addColorStop(1,mix(P.moss1,P.leafOld,d*.45));return m});
  const blobs=[];
  const moss=(x,y,rx,ry,seed,dark)=>{y=Math.min(y,yFloor-14-ry*1.25);const r=rng(seed),n=17,pts=[];
    for(let i=0;i<n;i++){const t=i/n*6.2832,k=.7+r()*.5;pts.push([x+Math.cos(t)*rx*k,y+Math.sin(t)*ry*k])}blobs.push({pts,dark,x,y,rx,ry})};
  const mpath=pts=>{const n=pts.length;g.beginPath();g.moveTo((pts[0][0]+pts[n-1][0])/2,(pts[0][1]+pts[n-1][1])/2);
    for(let i=0;i<n;i++){const p=pts[i],q=pts[(i+1)%n];g.quadraticCurveTo(p[0],p[1],(p[0]+q[0])/2,(p[1]+q[1])/2)}g.closePath()};
  const byDepth=[...L.stones].sort((a,b)=>a.z-b.z);
  for(const s of byDepth){
    moss(s.x,s.y+s.w*.03,s.w*.78,s.w*(.13+.07*s.z),s.seed+1,0);
  }
  blobs.sort((a,b)=>a.dark-b.dark);
  g.fillStyle=rgba(P.shade,night?.4:.17);for(const b of blobs){g.save();g.translate(1.5,2.6);mpath(b.pts);g.fill();g.restore()}
  for(const b of blobs){mpath(b.pts);g.fillStyle=mossFill[b.dark];g.fill()}
  for(const b of blobs)if(b.rx>60){g.save();mpath(b.pts);g.clip();soft(b.x-b.rx*.3,b.y-b.ry*.5,b.rx*.7,b.ry*.45,night?P.leafNew:mix(P.moss0,P.paper,.45),night?.12:.32);g.restore()}
  // Stones: one light for all of them, the foot sunk into moss (GDN-013). Each is an image
  // kept for a size and a light; no edge is drawn on it (GDN-017).
  for(const s of byDepth){
    soft(s.x+s.w*.55,s.y+1,s.w*1.25,s.w*.2,P.shade,night?.55:.3);
    const image=sand&&s.image?.key===sand.key?s.image:null;
    if(image)g.drawImage(image.canvas,image.x,image.y,image.w,image.h);
  }
  // Air between here and the wall.
  {const a=g.createLinearGradient(0,yWall,0,Y(.3));a.addColorStop(0,rgba(P.haze,night?.3:.34));a.addColorStop(1,rgba(P.haze,0));g.fillStyle=a;g.fillRect(0,yWall-11,W,Y(.3)-yWall+11)}
  // The chosen stone says its name (GDN-014).
  if(selected){const [tx,ty]=selected.top,ly=Math.max(eave+34,ty-34),size=narrow?22:14;
    g.strokeStyle=rgba(P.ink,.7);g.lineWidth=1;g.beginPath();g.moveTo(tx,ty-5);g.lineTo(tx,ly+size*.9);g.stroke();
    g.font='500 '+size+'px "Noto Sans JP","Hiragino Sans",system-ui,sans-serif';
    const tw=g.measureText(selected.topic.name).width+size*1.6,bx=clamp(tx-tw/2,6,W-tw-6);
    g.fillStyle=rgba(P.paper,.94);g.beginPath();g.roundRect(bx,ly-size*.85,tw,size*1.7,size*.85);g.fill();g.strokeStyle=rgba(P.ink,.3);g.stroke();
    g.fillStyle=P.ink;g.textAlign='center';g.textBaseline='middle';g.fillText(selected.topic.name,bx+tw/2,ly+1)}
  // The veranda: eave above, boards below.
  {const e=g.createLinearGradient(0,0,0,eave+26);e.addColorStop(0,P.room);e.addColorStop(eave/(eave+26),P.room);e.addColorStop(1,rgba(P.room,0));g.fillStyle=e;g.fillRect(0,0,W,eave+26)}
  {const f=g.createLinearGradient(0,yFloor,0,H);f.addColorStop(0,P.floor0);f.addColorStop(1,P.floor1);g.fillStyle=f;g.fillRect(0,yFloor,W,H-yFloor);
    g.fillStyle=rgba(P.shade,night?.6:.3);g.fillRect(0,yFloor-5,W,5);g.fillStyle=rgba(P.rim,night?.1:.35);g.fillRect(0,yFloor,W,1.2);
    g.strokeStyle=rgba(P.shade,night?.5:.2);g.lineWidth=1;for(let i=1;i<3;i++){const y=yFloor+(H-yFloor)*i/3*1.05;g.beginPath();g.moveTo(0,y);g.lineTo(W,y);g.stroke()}}
}

const css=`
:host{display:block}
.garden{box-sizing:border-box;width:100%;max-width:1184px;margin:0 auto 2rem;padding:var(--vv-head-inset,8px) var(--vv-padding,clamp(12px,2vw,26px)) 22px;color:var(--vv-ink);font:15px/1.6 var(--vv-sans,system-ui)}
.garden *{box-sizing:border-box}
/* View head: the tab names the view; the view shows one quiet row. */
.garden-head{display:flex;align-items:center;flex-wrap:nowrap;justify-content:flex-start;gap:0 12px;min-height:var(--vv-head-row,44px);margin:0 0 var(--vv-head-gap,8px);padding:0;border:0;background:none}
.garden-head h2{position:absolute;width:1px;height:1px;margin:-1px;padding:0;border:0;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.garden-head p{flex:1 1 0;min-width:0;margin:0;font:var(--vv-head-text,12px/1.5 system-ui);font-variant-numeric:tabular-nums;color:var(--vv-head-ink,currentColor);text-align:left}
.garden .garden-full{margin-left:auto;width:44px;min-width:44px;height:44px;padding:0;display:grid;place-items:center;border:0;border-radius:50%;background:none;color:var(--vv-subtle);align-self:center;cursor:pointer}
.garden .garden-full:hover{background:var(--vv-field)}
.garden-full svg{width:17px;height:17px;stroke:currentColor;stroke-width:1.35;fill:none;stroke-linecap:round;stroke-linejoin:round}
.garden-stage{position:relative;width:100%;margin:0 auto;aspect-ratio:var(--aspect,1316/740);border-radius:6px;overflow:hidden;background:var(--vv-field)}
.garden-stage{background:var(--garden-ground,var(--vv-field))}
/* The picture is shown only when it is whole: it comes up once out of the colour of the sand. */
.garden-stage canvas{position:absolute;inset:0;width:100%;height:100%;display:block;opacity:0;transition:opacity .7s ease}
.garden-stage.laid canvas{opacity:1}
@media (prefers-reduced-motion:reduce){.garden-stage canvas{transition:none}}
.garden-stones{position:absolute;inset:0;margin:0;padding:0;list-style:none}
.garden-stones button{position:absolute;min-width:24px;min-height:24px;padding:0;border:0;border-radius:6px;background:none;color:transparent;font-size:1px;overflow:hidden;cursor:pointer;transform:translate(-50%,-100%)}
.garden-stones button:focus-visible,.garden .garden-full:focus-visible{outline:2px solid var(--vv-focus,var(--vv-accent));outline-offset:2px}
.garden-note{margin:10px 0 0;min-height:1.6em;font-size:13px;color:var(--vv-subtle);font-variant-numeric:tabular-nums}
.garden-note b{margin-right:8px;color:var(--vv-ink);font-weight:600}
.garden-returned{list-style:none;margin:6px 0 0;padding:0;display:grid;gap:2px}
.garden-returned li{display:flex;gap:14px;align-items:baseline;min-height:28px}
.garden-returned a{color:var(--vv-ink);font:15px/1.6 var(--vv-serif,serif);text-decoration:underline;text-decoration-color:var(--vv-rule,currentColor);text-decoration-thickness:1px;text-underline-offset:4px}
.garden-returned a:focus-visible{outline:2px solid var(--vv-focus,var(--vv-accent));outline-offset:2px}
.garden-returned span{white-space:nowrap;font-size:12px;color:var(--vv-subtle);font-variant-numeric:tabular-nums}
.garden-key{margin:4px 0 0;font-size:12px;color:var(--vv-subtle)}
.garden-expanded{position:fixed;inset:0;width:100vw;height:100dvh;max-width:none;max-height:none;margin:0;padding:0;border:0;border-radius:0;background:var(--vv-paper);overflow:hidden;overscroll-behavior:contain}
.garden-expanded::backdrop{background:var(--vv-paper)}
/* Enlarged, the garden is the whole screen, edge to edge: no paper round it, no rounded corner.
   The eave above carries the one sentence and the boards below carry the words about a stone.
   On a screen taller than the picture the eave and the boards run on; on a wider one the
   picture keeps its boards at the bottom and loses sky under the eave. */
.garden.big{position:relative;max-width:none;height:100dvh;margin:0;padding:0;overflow:hidden;background:var(--garden-ground,var(--vv-paper));--garden-eave:calc(52px + env(safe-area-inset-top))}
.garden.big .garden-head{position:absolute;z-index:2;top:0;left:0;right:0;box-sizing:border-box;display:flex;align-items:center;height:var(--garden-eave);margin:0;padding:env(safe-area-inset-top) max(8px,env(safe-area-inset-right)) 0 max(18px,env(safe-area-inset-left));background:var(--garden-room,#262C25);--vv-head-ink:#e6eadf;color:#e6eadf}
.garden.big .garden-head::after{content:"";position:absolute;left:0;right:0;top:100%;height:22px;background:linear-gradient(var(--garden-room,#262C25),transparent);pointer-events:none}
.garden.big .garden-full{color:#e6eadf}
.garden.big .garden-full:hover{background:rgba(230,234,223,.12)}
.garden.big .garden-stage{position:absolute;left:0;top:min(var(--garden-eave),calc(100dvh - 100vw / var(--ratio,1.778)));width:100%;border-radius:0}
.garden.big .garden-foot{position:absolute;z-index:2;left:0;right:0;bottom:0;box-sizing:border-box;min-height:calc(100dvh - var(--garden-eave) - 100vw / var(--ratio,1.778));max-height:60dvh;overflow:auto;padding:8px max(18px,env(safe-area-inset-right)) max(10px,env(safe-area-inset-bottom)) max(18px,env(safe-area-inset-left));background:repeating-linear-gradient(transparent 0 calc(var(--garden-board,2.3vw) - 1px),var(--garden-seam,transparent) calc(var(--garden-board,2.3vw) - 1px) var(--garden-board,2.3vw)),linear-gradient(var(--garden-floor0,var(--vv-paper)),var(--garden-floor1,var(--vv-paper)))}
.garden.big .garden-note{margin-top:0}
@media(forced-colors:active){.garden-stones button:focus-visible{outline-color:Highlight}}
`;

// landscape: the map snapshot (pages and topic tags). facts: update times by page id.
// created: creation times by page id. Either may be null when its snapshot could not be
// read — the stones are still drawn, on still sand.
export function mountGarden(panel,{landscape,facts,created},{signal,lifecycle,now=Date.now()}={}){
  const doc=panel.ownerDocument,view=doc.defaultView;
  const host=doc.createElement('section');host.id='vivia-garden';host.setAttribute('aria-label','石庭');
  const root=host.attachShadow({mode:'open'});
  panel.replaceChildren(host);
  const el=(tag,cls,text)=>{const n=doc.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n};
  const style=el('style','',css),wrap=el('section','garden'),head=el('header','garden-head'),total=el('p'),full=el('button','garden-full');
  const stage=el('div','garden-stage'),canvas=el('canvas'),list=el('ul','garden-stones'),note=el('p','garden-note'),key=el('p','garden-key');
  const expanded=el('dialog','garden-expanded');expanded.setAttribute('aria-label','庭の全画面表示');
  full.type='button';canvas.setAttribute('aria-hidden','true');note.setAttribute('aria-live','polite');
  head.append(el('h2','','石庭'),total,full);stage.append(canvas,list);const foot=el('div','garden-foot');foot.append(note,key);wrap.append(head,stage,foot);root.replaceChildren(style,wrap,expanded);

  const topics=gardenTopics(landscape,facts,created,now),known=topics.some(topic=>topic.known>0),SHOWN=3;
  total.textContent=topics.length+'の石 · '+(known?returnedPages(topics)+'ページに、書いたあとで手が戻っています':'書いた日時か更新日時を読めないため、戻った手は描いていません');
  key.textContent=known?'石は地図の話題、大きさはページ数。砂が石の際で深く波立っているのは、書いたあとで、よく手が戻っている話題です。':'石は地図の話題、大きさはページ数。';
  if(!topics.length){stage.remove();note.textContent='地図のトピックがありません。';return}
  const prompt=known?'石を選ぶと、手が戻ったページを表示します。':'石を選ぶと、話題とページ数を表示します。';
  let L=null,narrow=null,chosen=null;
  const describe=topic=>!topic.known?topic.pages+'ページ':topic.returned.length?topic.pages+'ページのうち '+topic.returned.length+'ページに手が戻っています':topic.pages+'ページ。書いたあとで手が戻ったページは、まだありません';
  function say(){
    const stone=L.stones.find(s=>s.topic.name===chosen);
    if(stone){
      const {returned}=stone.topic,parts=[el('b','',stone.topic.name),describe(stone.topic)];
      if(returned.length){
        const listed=el('ul','garden-returned');
        for(const page of returned.slice(0,SHOWN)){
          const item=el('li'),link=el('a','',page.title);link.href=sourceURL(page.title);link.target='_blank';link.rel='noopener';
          item.append(link,el('span','','書いて'+page.after+'日後'));listed.append(item)}
        if(returned.length>SHOWN){const more=el('li');more.append(el('span','','ほか '+(returned.length-SHOWN)));listed.append(more)}
        parts.push(listed)}
      note.replaceChildren(...parts);
    }else note.textContent=prompt;
    for(const button of list.querySelectorAll('button'))button.setAttribute('aria-pressed',String(button.dataset.topic===chosen));
    return stone;
  }
  // The sand and the stones are worked out a few milliseconds at a time, so the page is never
  // held, and are kept for a size and a light (in quarter steps of size, so a resize does not
  // lay them at every width). Nothing half-made is shown: until the picture is whole the stage
  // is the colour of the sand, and the picture then comes up once (GDN-018).
  let laying=null;
  function laid(night,q){
    const key=(night?'n':'d')+q,at=L;
    if(at.sand?.key===key)return at.sand;
    if(laying?.key!==key||laying.at!==at){
      const job=laying={key,at,steps:sandSteps(at,night,q,key,doc)};
      const work=()=>{
        if(laying!==job||signal?.aborted)return;
        const start=view.performance.now();let step;
        do step=job.steps.next();while(!step.done&&view.performance.now()-start<10);
        if(!step.done){view.setTimeout(work,0);return}
        at.sand={key,canvas:step.value};laying=null;if(L===at)paint();
      };
      view.setTimeout(work,0);
    }
    return null;
  }
  let shown=null;
  function paint(){
    const box=stage.getBoundingClientRect();if(!box.width||!L)return;
    const {W,H}=L.frame,ratio=Math.min(2,view.devicePixelRatio||1),width=Math.round(box.width*ratio),height=Math.round(width*H/W);
    const night=doc.documentElement.dataset.appearance==='dark',selected=say()??null;
    const sand=laid(night,Math.min(1.5,Math.max(.5,Math.round(width/W*4)/4)));
    stage.style.setProperty('--garden-ground',(night?PALETTE.dark:PALETTE.light).gravel0);
    // Enlarged, the eave and the boards of the veranda run on past the picture, in its own colours.
    {const P=night?PALETTE.dark:PALETTE.light,set=(name,value)=>wrap.style.setProperty(name,value);
      set('--garden-room',P.room);set('--garden-floor0',P.floor0);set('--garden-floor1',P.floor1);set('--garden-seam',rgba(P.shade,night?.5:.2));
      set('--garden-board',((H-L.frame.yFloor)/3*1.05/W*100).toFixed(3)+'vw')}
    if(!sand){
      // The picture for this size is on its way: the one on show stays, stretched, unless it
      // is of another light or another composition, in which case it sinks into the sand.
      if(shown&&(shown.night!==night||shown.at!==L)){stage.classList.remove('laid');shown=null}
      return;
    }
    if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height}
    const g=canvas.getContext('2d');g.setTransform(width/W,0,0,width/W,0,0);g.clearRect(0,0,W,H);
    drawGarden(g,L,{night,selected,sand});
    shown={night,at:L};stage.dataset.light=night?'night':'day';stage.classList.add('laid');
  }
  // The composition is fixed for a width class; only a change of class lays the stones again.
  function compose(){
    // Enlarged, a tall screen takes the tall composition; a wide one takes the wide one.
    const next=wrap.getBoundingClientRect().width<620&&(!wrap.classList.contains('big')||view.innerHeight>view.innerWidth);
    if(next!==narrow||!L){
      narrow=next;L=layout(topics,narrow);const {W,H}=L.frame;
      stage.style.setProperty('--aspect',W+'/'+H);wrap.style.setProperty('--ratio',String(W/H));
      // Larger topics first for reading order; nearer stones on top for pointing.
      list.replaceChildren(...[...L.stones].sort((a,b)=>b.topic.pages-a.topic.pages).map(s=>{
        const item=el('li'),button=el('button','',s.topic.name+'、'+describe(s.topic));
        button.type='button';button.dataset.topic=s.topic.name;button.title=s.topic.name;
        button.style.cssText='left:'+(s.x/W*100)+'%;top:'+(s.y/H*100)+'%;width:'+(s.w*1.2/W*100)+'%;height:'+(s.h/H*100)+'%;z-index:'+Math.round(s.z*100);
        item.append(button);return item}));
    }
    paint();
  }
  list.addEventListener('click',event=>{
    const button=event.target.closest('button');if(!button)return;
    chosen=chosen===button.dataset.topic?null:button.dataset.topic;paint();
  },{signal});
  const observer=new view.ResizeObserver(compose);observer.observe(wrap);
  signal?.addEventListener('abort',()=>observer.disconnect(),{once:true});
  view.addEventListener('vivia-appearance-change',paint,{signal});
  bindFullscreen({scene:wrap,root,expanded,button:full,signal,lifecycle,doc,onChange:compose});
  compose();
}
