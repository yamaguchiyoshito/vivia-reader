// 増 (prototype): a city that grows by itself out of the words nobody named (DESIGN.md, 増).
// The model builds the city and the places to stand; this module draws it and moves the viewer.
// Nothing moves until the viewer chooses. One projection and one order of drawing (far to near)
// serve every distance. Walls are one painted sheet of windows used again and again; the haze
// is a colour mixed into each face by its distance.
import {sourceURL} from '../../data/articles.js?v=r04c1';
import {frameScheduler} from '../../runtime/animation/frames.js?v=r04e2a';
import {cityLayout,widePose,midPose,nearPlan,introPoses,haze,rng,headline,saysWord,ageOf} from './model.js?v=sprawl1';
import {attachFullscreen} from '../../runtime/fullscreen/view.js?v=full1';

// vivia greens. No gold (kept for candidates) and no lit window: this is a day view.
const DARK=[27,40,34],WALL=[150,170,152],ROOF=[166,184,166],MIST=[226,231,221],SKY=[241,239,231],PAPER=[238,236,224],WIRE=[40,54,46];
const mix=(a,b,k)=>[a[0]+(b[0]-a[0])*k,a[1]+(b[1]-a[1])*k,a[2]+(b[2]-a[2])*k];
const css3=c=>'rgb('+(c[0]|0)+','+(c[1]|0)+','+(c[2]|0)+')';
const ease=t=>{t=Math.max(0,Math.min(1,t));return t*t*t*(t*(6*t-15)+10)};
const lerp=(a,b,k)=>a+(b-a)*k;
const INFO='<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M12 11v5.5"/><circle cx="12" cy="7.8" r=".6" fill="currentColor"/></svg>';
const CLOSE='<svg viewBox="0 0 14 14" aria-hidden="true"><path d="M2 2l10 10M12 2L2 12"/></svg>';
const LIGHT=[.52,.85],CELLS=4.6*1.2;   // where the day comes from, on the ground plane

// One sheet of walls, painted once: 16 x 16 bays of 32px. A row is an age: the lower the row,
// the longer the wall has stood in the rain. Only darkness and a little light are painted, so
// the sheet lies over a wall of any tone.
function wallSheet(doc){
  const sheet=doc.createElement('canvas');sheet.width=sheet.height=1024;   // painted at twice the size, so that a near wall stays sharp
  const g=sheet.getContext('2d'),random=rng(11);g.scale(2,2);
  for(let row=0;row<16;row++)for(let col=0;col<16;col++){
    const x=col*32,y=row*32,old=row/15,kind=Math.floor(random()*12);
    const dark=a=>'rgba(12,22,18,'+a.toFixed(3)+')',pale=a=>'rgba(232,238,226,'+a.toFixed(3)+')';
    g.fillStyle=dark(.05+.1*random()*old);g.fillRect(x,y,32,32);                       // each bay its own tone
    g.fillStyle=dark(.3);g.fillRect(x,y,32,2.5);g.fillStyle=pale(.16);g.fillRect(x,y+29.5,32,1.5);   // the eave above, the slab below
    const pane=(px,py,w,h)=>{g.fillStyle=dark(.5+.25*random());g.fillRect(x+px,y+py,w,h);g.fillStyle=pale(.2);g.fillRect(x+px,y+py+h,w,1.2);g.fillStyle=dark(.28);g.fillRect(x+px,y+py-1.5,w,1.5)};
    if(kind<3)pane(6,9,20,13);
    else if(kind<5){pane(4,9,10,13);pane(18,9,10,13)}
    else if(kind<6)pane(9,6,14,20);
    else if(kind<8){pane(5,10,7,11);pane(13,10,7,11);pane(21,10,7,11)}
    else if(kind<9){pane(4,8,24,9);g.fillStyle=pale(.22);for(let i=0;i<5;i++)g.fillRect(x+5+i*4.6,y+19,3,6+random()*4)}   // washing under a window
    else if(kind<10){pane(18,9,9,14);g.fillStyle=dark(.3);g.fillRect(x+6,y+3,2,27)}                                          // a pipe down the wall
    else if(kind<11){g.fillStyle=dark(.24);g.fillRect(x+8,y+7,16,19);g.fillStyle=pale(.14);for(let i=0;i<5;i++)g.fillRect(x+9,y+9+i*3.5,14,1)}   // a shutter
    // Rain has run down from the eave, more on the old rows.
    for(let i=0,n=Math.floor(old*4+random()*2);i<n;i++){
      const sx=x+random()*30,run=6+random()*22*old,fall=g.createLinearGradient(0,y+2,0,y+2+run);
      fall.addColorStop(0,dark(.1+.2*old));fall.addColorStop(1,dark(0));g.fillStyle=fall;g.fillRect(sx,y+2,.8+random()*1.6,run);
    }
  }
  return sheet;
}

// Draws the city from one standing place. state: {pose, chosen (tower index or null), back (0..1,
// how far the other things have gone into the haze), plan (the near plan, or null), inset (a
// canvas for the window, or null), depth (how many windows deep)}.
// Returns {towers:[{index,box:[x0,y0,x1,y1],spot:{x,y}}], window:[4 points]|null}.
function drawCity(g,W,H,layout,model,state,sheet,titleOf,wornWall){
  const {pose,chosen,back,plan,depth}=state,{eye,look,fov}=pose;
  let fz=[look[0]-eye[0],look[1]-eye[1],look[2]-eye[2]];const reach=Math.hypot(...fz);fz=fz.map(v=>v/reach);
  let fx=[fz[1],-fz[0],0];const fl=Math.hypot(fx[0],fx[1])||1;fx=[fx[0]/fl,fx[1]/fl,0];
  const fy=[fx[1]*fz[2]-fx[2]*fz[1],fx[2]*fz[0]-fx[0]*fz[2],fx[0]*fz[1]-fx[1]*fz[0]];
  const focal=H/2/Math.tan(fov*Math.PI/360)*(W>=H?1:W/H*1.3);
  const proj=(x,y,z)=>{const dx=x-eye[0],dy=y-eye[1],dz=z-eye[2],d=dx*fz[0]+dy*fz[1]+dz*fz[2];
    return d<.4?null:[W/2+focal*(dx*fx[0]+dy*fx[1])/d,H/2-focal*(dx*fy[0]+dy*fy[1]+dz*fy[2])/d]};
  // A window deeper, the day is a step darker.
  const deep=Math.max(.62,1-.085*depth),mist=mix(MIST,DARK,.1*Math.min(depth,4)),sky=mix(SKY,DARK,.09*Math.min(depth,4));
  const tone=(colour,distance,keep)=>{const k=haze(distance,reach,layout.radius),c=mix(colour,mist,k);return css3(mix(c,mist,1-keep).map(v=>v*deep+ (1-deep)*0))};
  const horizon=H/2+focal*fz[2]/Math.max(1e-6,Math.hypot(fz[0],fz[1]));
  const air=g.createLinearGradient(0,0,0,H),at=y=>y<horizon?mix(sky,mist,Math.max(0,1-(horizon-y)/(H*.45))**2):mix(mist,mix(DARK,MIST,.22),(t=>t*t*(3-2*t))(Math.min(1,(y-horizon)/(H*.3)))*(chosen===null?1:back));   // the ground between the houses is in shadow
  for(let i=0;i<=10;i++)air.addColorStop(i/10,css3(at(H*i/10).map(v=>v*deep)));
  g.fillStyle=air;g.fillRect(0,0,W,H);

  // A picture laid on a wall: tl, tr, br, bl on the screen. Laid in strips, so that a wall that
  // runs away from the eye still narrows.
  const lay=(image,sx,sy,sw,sh,tl,tr,br,bl,alpha)=>{
    const strips=Math.max(1,Math.min(10,Math.round(Math.abs((bl[1]-tl[1])-(br[1]-tr[1]))/6)));
    g.globalAlpha=alpha;
    for(let i=0;i<strips;i++){
      const u0=i/strips,u1=(i+1)/strips,a=[lerp(tl[0],tr[0],u0),lerp(tl[1],tr[1],u0)],b=[lerp(tl[0],tr[0],u1),lerp(tl[1],tr[1],u1)],c=[lerp(bl[0],br[0],u0),lerp(bl[1],br[1],u0)];
      const w=sw/strips;
      g.setTransform((b[0]-a[0])/w,(b[1]-a[1])/w,(c[0]-a[0])/sh,(c[1]-a[1])/sh,a[0],a[1]);
      g.drawImage(image,sx+w*i,sy,w+(i<strips-1?.5:0),sh,0,0,w+(i<strips-1?.5:0),sh);
    }
    g.setTransform(1,0,0,1,0,0);g.globalAlpha=1;
  };
  const fill=(points,style)=>{g.fillStyle=style;g.beginPath();g.moveTo(points[0][0],points[0][1]);for(let i=1;i<points.length;i++)g.lineTo(points[i][0],points[i][1]);g.closePath();g.fill()};

  const seen=[];let windowAt=null;
  const front=plan?.front??null;
  function drawBox(b,distance,keep,owner){
    // What stands between the eye and the floor it has come to is not drawn.
    if(front&&b!==plan.box&&b.z1>front.floor-9&&b.z0<front.top-.1){
      let out=-Infinity,left=Infinity,right=-Infinity;
      for(const q of b.q){const dx=q[0]-front.x,dy=q[1]-front.y,side=dx*front.ny-dy*front.nx;out=Math.max(out,dx*front.nx+dy*front.ny);left=Math.min(left,side);right=Math.max(right,side)}
      if(out>.35&&out<plan.far+front.wide+4&&left<front.wide*.75&&right>-front.wide*.75)return null;
    }
    const sunk=chosen===null?.55*Math.max(0,1-distance/30):0;
    const random=rng(b.seed),shade=.55+.45*Math.min(1,b.z1/12);   // dark near the ground, where no sky reaches
    let hit=null;
    for(let e=0;e<4;e++){
      const p0=b.q[e],p1=b.q[(e+1)%4],ex=p1[0]-p0[0],ey=p1[1]-p0[1],wide=Math.hypot(ex,ey),nx=ey/wide,ny=-ex/wide;
      const own=random();   // one number per wall, drawn or not, so that a wall keeps its tone as the eye moves
      if(nx*(eye[0]-p0[0])+ny*(eye[1]-p0[1])<=0)continue;
      const a=proj(p0[0],p0[1],b.z1),c=proj(p1[0],p1[1],b.z1),d=proj(p1[0],p1[1],b.z0),f=proj(p0[0],p0[1],b.z0);
      if(!a||!c||!d||!f)continue;
      if(Math.max(a[0],c[0])<0||Math.min(a[0],c[0])>W||Math.max(d[1],f[1])<0||Math.min(a[1],c[1])>H)continue;
      const lit=Math.max(0,nx*LIGHT[0]+ny*LIGHT[1]);
      let base=mix(DARK,WALL,(.2+.8*lit)*(.82+.26*own)).map(v=>v*shade);
      if(b.kind==='s')base=mix(WALL,PAPER,.5);
      if(owner&&(owner.index===chosen||(chosen===null&&owner.index===state.base)))base=mix(base,DARK,.66);   // the word looked at stands dark against the haze
      else if(owner)base=mix(base,DARK,.3);   // the other words stand out of the haze too: there are many
      else base=mix(base,DARK,sunk);          // a roof right under the eye does not take the eye
      const points=[a,c,d,f];fill(points,tone(base,owner?distance*.6:distance,keep));
      if(owner){hit=hit??[Infinity,Infinity,-Infinity,-Infinity];for(const p of points){hit[0]=Math.min(hit[0],p[0]);hit[1]=Math.min(hit[1],p[1]);hit[2]=Math.max(hit[2],p[0]);hit[3]=Math.max(hit[3],p[1])}}
      const pw=Math.hypot(c[0]-a[0],c[1]-a[1]),ph=Math.hypot(f[0]-a[0],f[1]-a[1]);
      if(b.kind!=='f'&&b.kind!=='h')continue;
      const clear=(1-haze(distance,reach,layout.radius))*keep;
      const isPlan=plan&&plan.box===b&&plan.edge===e;
      // The title of the page, cut into the wall of the chosen word. Drawn at the size it is seen.
      const titled=owner&&owner.index===chosen&&b.kind==='f'&&ph>11&&pw>ph*2.2;
      if(!isPlan&&pw>(state.moving?34:14)&&ph>8&&clear>.08){   // while the eye moves, only the near walls keep their windows
        const bays=Math.max(1,Math.min(8,Math.round(wide/1.15))),rows=b.kind==='h'?Math.max(1,Math.min(3,Math.round((b.z1-b.z0)/1.1))):1;
        const page=owner?model.words[owner.index].pages[b.page]:model.loose[b.page];
        const row=Math.min(16-rows,Math.floor(ageOf(model,page.created)*15.99)),col=Math.floor(own*(17-bays));
        lay(sheet,col*64,row*64,bays*64,rows*64,a,c,d,f,clear);
      }
      if(titled&&plan){   // come to a floor: its title is cut straight into the wall, a little paler than the wall; the floors around it fade
        const at2=(u,v)=>[lerp(lerp(a[0],c[0],u),lerp(f[0],d[0],u),v),lerp(lerp(a[1],c[1],u),lerp(f[1],d[1],u),v)];
        if(isPlan){const worn=wornWall(b,pw,ph,ageOf(model,model.words[owner.index].pages[b.page].created));lay(worn,0,0,worn.width,worn.height,a,c,d,f,1)}
        const [t0,t1]=isPlan?plan.title:[.05,.6],title=titleOf(model.words[owner.index].pages[b.page],pw*(t1-t0),ph*.17);
        if(title)lay(title,0,0,title.width,title.height,at2(t0,.2),at2(t1,.2),at2(t1,.37),at2(t0,.37),isPlan?.5:.16);
      }else if(titled){   // the title is cut into the band above the windows, as a name over a shop
        const at2=(u,v)=>[lerp(lerp(a[0],c[0],u),lerp(f[0],d[0],u),v),lerp(lerp(a[1],c[1],u),lerp(f[1],d[1],u),v)];
        fill([at2(0,.03),at2(1,.03),at2(1,.37),at2(0,.37)],tone(mix(DARK,WALL,.1),distance,keep));
        fill([at2(0,.37),at2(1,.37),at2(1,.4),at2(0,.4)],tone(mix(DARK,[0,0,0],.3),distance,keep));
        const title=titleOf(model.words[owner.index].pages[b.page],pw*.92,ph*.26);
        if(title)lay(title,0,0,title.width,title.height,at2(.04,.07),at2(.96,.07),at2(.96,.33),at2(.04,.33),.9*clear+.1);
      }
      if(isPlan){   // the window: a hole in the wall, and through it another part of the same city
        const [u0,u1,v0,v1]=plan.window,at2=(u,v)=>[lerp(lerp(a[0],c[0],u),lerp(f[0],d[0],u),v),lerp(lerp(a[1],c[1],u),lerp(f[1],d[1],u),v)];
        const quad=(a0,a1,b0,b1)=>[at2(a0,b0),at2(a1,b0),at2(a1,b1),at2(a0,b1)],du=(u1-u0)*.04,dv=(v1-v0)*.045;
        windowAt=quad(u0,u1,v0,v1);
        fill(quad(u0-du*.8,u1+du*.8,v0-dv*.8,v1+dv*.6),css3(mix(DARK,WALL,.4)));       // the frame stands out from the wall
        fill(windowAt,css3(mix(DARK,[0,0,0],.35)));                                       // the thickness of the wall
        const inner=quad(u0+du*1.6,u1-du*.5,v0+dv*1.5,v1-dv*.4);                          // the opening, set back up and to the left
        if(state.inset)lay(state.inset,0,0,state.inset.width,state.inset.height,...inner,1);
        fill(inner,'rgba(236,240,230,.14)');                                             // the air between here and there
        fill(quad(u0+du*1.6,u1-du*.5,v0+dv*1.5,v0+dv*2.6),'rgba(10,18,14,.38)');          // the lintel's shadow on what is seen
        fill(quad(u1-du*.5,u1,v0+dv*1.5,v1-dv*.4),css3(mix(DARK,WALL,.75)));              // the day on the far side of the opening
        fill(quad(u0+du*1.6,u1,v1-dv*.4,v1),css3(mix(WALL,PAPER,.25)));                  // and on its floor
        fill(quad(u0-du*1.4,u1+du*1.4,v1+dv*.6,v1+dv*1.5),css3(mix(DARK,WALL,.55)));      // the sill
      }
    }
    if(eye[2]>b.z1){   // a roof is seen only from above
      const top=b.q.map(p=>proj(p[0],p[1],b.z1));
      // Come to a floor, the roofs under it lie as dark as its wall: the wall and its window are what is looked at.
      if(front&&b.z1<=front.floor+.05&&Math.hypot(b.x-front.x,b.y-front.y)<plan.far+front.wide+6){if(top.every(Boolean))fill(top,tone(mix(DARK,WALL,.16),distance,keep))}
      else if(top.every(Boolean))fill(top,tone((b.kind==='s'?PAPER:mix(ROOF,DARK,owner&&(owner.index===chosen||(chosen===null&&owner.index===state.base))?.45:owner?.2:sunk)).map(v=>v*(.75+.25*shade)),owner?distance*.6:distance,keep));
    }else{   // from below, the underside: dark
      const under=b.q.map(p=>proj(p[0],p[1],b.z0));
      if(b.z0>eye[2]&&under.every(Boolean))fill(under,tone(mix(DARK,WALL,.12),distance,keep));
    }
    return hit;
  }
  function drawWire(w,keep){
    const points=[[]],dmid=Math.hypot((w.a[0]+w.b[0])/2-eye[0],(w.a[1]+w.b[1])/2-eye[1]);
    for(let i=0;i<=12;i++){
      const u=i/12,x=lerp(w.a[0],w.b[0],u),y=lerp(w.a[1],w.b[1],u),z=lerp(w.a[2],w.b[2],u)-w.sag*4*u*(1-u);
      // Right beside the eye the projection runs wild: the wire is cut there.
      if((x-eye[0])*fz[0]+(y-eye[1])*fz[1]+(z-eye[2])*fz[2]<1.2){points.push([]);continue}
      points[points.length-1].push(proj(x,y,z));
    }
    const width=w.width*Math.min(2.4,Math.max(.55,22/Math.max(dmid,1)))*H/700;
    g.strokeStyle=tone(WIRE,dmid,keep);g.lineWidth=width;g.lineJoin='round';g.lineCap='round';
    for(const run of points){if(run.length<2)continue;g.beginPath();g.moveTo(run[0][0],run[0][1]);for(let i=1;i<run.length;i++)g.lineTo(run[i][0],run[i][1]);g.stroke()}
  }
  function drawPole(p,distance,keep){
    const foot=proj(p.x,p.y,0),head=proj(p.x,p.y,p.h);if(!foot||!head)return;
    const scale=Math.hypot(head[0]-foot[0],head[1]-foot[1])/p.h;if(scale*p.h<6)return;
    g.strokeStyle=tone(mix(WIRE,WALL,.18),distance,keep);g.lineCap='butt';
    const mid=proj(p.x,p.y,p.h*.55);
    const cap=5*H/700;   // a pole near the eye stays a pole, not a plank
    g.lineWidth=Math.min(cap,Math.max(.8,scale*.2));g.beginPath();g.moveTo(foot[0],foot[1]);g.lineTo(mid[0],mid[1]);g.stroke();   // thick at the foot, thin at the head
    g.lineWidth=Math.min(cap,Math.max(.7,scale*.14));g.beginPath();g.moveTo(mid[0],mid[1]);g.lineTo(head[0],head[1]);g.stroke();
    const arm=(half,down,turn=0)=>{const c=Math.cos(p.arm+turn)*half,s=Math.sin(p.arm+turn)*half,a=proj(p.x-c,p.y-s,p.h-down),b=proj(p.x+c,p.y+s,p.h-down);
      if(a&&b){g.lineWidth=Math.min(cap,Math.max(.7,scale*.11));g.beginPath();g.moveTo(a[0],a[1]);g.lineTo(b[0],b[1]);g.stroke()}};
    arm(2.1,1.15);arm(1.7,3);arm(1.1,4.9,Math.PI/2);   // high voltage, low voltage, the thick lines below
    if(p.transformer&&scale>2.2){   // between the two arms, as it hangs on a real pole
      const c=Math.cos(p.arm+Math.PI/2)*.5,s=Math.sin(p.arm+Math.PI/2)*.5,a=proj(p.x+c,p.y+s,p.h-1.6),b=proj(p.x+c,p.y+s,p.h-2.7);
      if(a&&b){g.lineWidth=Math.min(cap*2.5,Math.max(1.5,scale*.6));g.beginPath();g.moveTo(a[0],a[1]);g.lineTo(b[0],b[1]);g.stroke()}
    }
    if(p.guy){const a=proj(p.x,p.y,p.h*.8),b=proj(p.guy[0],p.guy[1],0);if(a&&b){g.lineWidth=Math.max(.5,scale*.05);g.beginPath();g.moveTo(a[0],a[1]);g.lineTo(b[0],b[1]);g.stroke()}}
  }
  // Far to near. A wire goes by its far end, so that it never lies over a nearer wall.
  const d2=(x,y)=>(x-eye[0])**2+(y-eye[1])**2,things=[];
  for(const t of layout.towers)things.push([d2(t.x,t.y),0,t]);
  for(const h of layout.houses)things.push([d2(h.x,h.y),1,h]);
  for(const p of layout.poles)things.push([d2(p.x,p.y),2,p]);
  for(const w of layout.wires)things.push([Math.max(d2(w.a[0],w.a[1]),d2(w.b[0],w.b[1])),3,w]);
  things.sort((a,b)=>b[0]-a[0]);
  const others=chosen===null?1:back,mineAt=chosen===null?null:layout.towers[chosen];
  const between=t=>{if(!mineAt)return false;const ax=mineAt.x-eye[0],ay=mineAt.y-eye[1],l=Math.hypot(ax,ay),tx=t.x-eye[0],ty=t.y-eye[1],along=(tx*ax+ty*ay)/l,off=Math.abs(tx*ay-ty*ax)/l;return along>0&&along<l-2&&off<CELLS+along*.22};
  const foot=layout.towers[state.base],inFront=t=>{if(!foot)return false;const ax=foot.x-eye[0],ay=foot.y-eye[1],l=Math.hypot(ax,ay)||1,tx=t.x-eye[0],ty=t.y-eye[1],along=(tx*ax+ty*ay)/l;return along>0&&along<l&&Math.abs(tx*ay-ty*ax)/l<CELLS*.9};
  for(const [far,kind,thing] of things){
    const distance=Math.sqrt(far+(eye[2]*.6)**2);
    if(kind===3){drawWire(thing,chosen!==null&&thing.floor&&thing.pair.includes(chosen)?Math.max(others,.8):others);continue}   // the wires from the chosen word's own floors stay
    if(kind===2){if(distance>15)drawPole(thing,distance,others);continue}   // a pole right at the eye is not drawn
    const mine=kind===0&&thing.index===chosen,keep=mine?1:others;
    if(kind===0&&!mine&&between(thing))continue;
    if(kind===1&&far<(chosen!==null&&back<.6?18*18:13*13))continue;
    if((kind===1||(kind===0&&thing!==foot))&&chosen===null&&far<30*30&&inFront(thing))continue;   // nor the few houses that stand before the foot of the tower looked at   // nor the roofs right under the eye   // a tower standing between the eye and the chosen word is not drawn
    let order=thing.boxes.length>1?[...thing.boxes].sort((a,b)=>d2(b.x,b.y)-d2(a.x,a.y)||a.z0-b.z0):thing.boxes;
    // The floor the eye has come to goes last: the roof of the floor under it must not lie over its wall.
    if(plan&&order.includes(plan.box)){const i=order.indexOf(plan.box);if(order===thing.boxes)order=[...order];order.push(...order.splice(i,1))}
    let hit=null;
    for(const b of order){const one=drawBox(b,distance,keep,kind===0?thing:null);if(one)hit=hit?[Math.min(hit[0],one[0]),Math.min(hit[1],one[1]),Math.max(hit[2],one[2]),Math.max(hit[3],one[3])]:one}
    if(kind===0&&hit){const top=proj(thing.x,thing.y,thing.h*.8);seen.push({index:thing.index,box:hit,spot:top?{x:top[0],y:top[1]}:{x:(hit[0]+hit[2])/2,y:(hit[1]+hit[3])/2}})}
  }
  return {towers:seen,window:windowAt};
}
const inside=(points,x,y)=>{
  let hit=false;
  for(let i=0,j=points.length-1;i<points.length;j=i++){const [xi,yi]=points[i],[xj,yj]=points[j];if((yi>y)!==(yj>y)&&x<(xj-xi)*(y-yi)/(yj-yi)+xi)hit=!hit}
  return hit;
};

const css=`
:host{display:block}
.sprawl{max-width:1440px;margin:0 auto;padding:var(--vv-head-inset,8px) var(--vv-padding,clamp(12px,2vw,26px)) 22px;color:var(--vv-ink)}
.sprawl *{box-sizing:border-box}
/* View head: the tab names the view; the view shows one quiet row, a sentence and an icon. */
.sprawl-head{display:flex;align-items:center;gap:0 12px;min-height:var(--vv-head-row,44px);margin:0 0 var(--vv-head-gap,8px);padding:0}
.sprawl-head h2{position:absolute;width:1px;height:1px;margin:-1px;padding:0;border:0;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.sprawl-head p{flex:1 1 0;min-width:0;margin:0;font:var(--vv-head-text,12px/1.5 system-ui);font-variant-numeric:tabular-nums;color:var(--vv-head-ink,currentColor)}
.sprawl-info{flex:none;display:grid;place-items:center;width:44px;height:44px;margin-right:-10px;padding:0;border:0;border-radius:50%;background:none;color:var(--vv-head-ink,currentColor);cursor:pointer}
.sprawl-info svg{width:22px;height:22px;stroke:currentColor;stroke-width:1.35;fill:none;stroke-linecap:round}
.sprawl-stage{position:relative;width:100%;aspect-ratio:16/10;border-radius:6px;overflow:hidden;background:#e2e7dd;touch-action:pan-y;cursor:default}
.sprawl-stage:focus{outline:none}
.sprawl.narrow .sprawl-stage{aspect-ratio:3/4}
.sprawl-stage canvas{position:absolute;inset:0;width:100%;height:100%;display:block}
/* Every word is a button for a keyboard and a screen reader. The stage itself takes the pointer. */
.sprawl-words{position:absolute;inset:0;margin:0;padding:0;list-style:none;pointer-events:none}
.sprawl-words button,.sprawl-window{position:absolute;width:44px;height:44px;padding:0;border:0;border-radius:50%;background:none;color:transparent;font-size:1px;overflow:hidden;transform:translate(-50%,-50%);pointer-events:none}
.sprawl-window[hidden]{display:none}
.sprawl-words button:focus-visible,.sprawl-window:focus-visible,.sprawl-card a:focus-visible,.sprawl-card button:focus-visible,.sprawl-info:focus-visible{outline:2px solid var(--vv-focus,#C6AC73);outline-offset:2px}
.sprawl-card{position:absolute;z-index:2;left:24px;bottom:24px;width:min(340px,calc(100% - 24px));max-height:calc(100% - 24px);overflow:auto;padding:12px 44px 12px 14px;border-radius:8px;background:rgba(244,243,235,.96);color:#192822}
.sprawl.narrow .sprawl-card{left:8px;right:8px;bottom:8px;width:auto;max-height:46%;padding:8px 44px 8px 12px}
.sprawl.narrow .sprawl-card small,.sprawl.narrow .sprawl-card p{margin-top:2px;font-size:11px;line-height:1.55}
.sprawl-card[hidden],.sprawl-legend[hidden]{display:none}
.sprawl-card b{display:block;margin:0 0 2px;font:500 19px/1.5 var(--vv-serif,serif);overflow-wrap:anywhere}
.sprawl-card small,.sprawl-card p{display:block;margin:4px 0 0;font-size:12px;line-height:1.7;color:#263D30;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}
.sprawl-card a{display:inline-block;min-height:24px;font-size:12px;line-height:24px;color:#46614C;text-decoration:underline;text-decoration-thickness:1px;text-underline-offset:4px;overflow-wrap:anywhere}
.sprawl-card .sprawl-close{position:absolute;top:0;right:0;width:44px;height:44px;padding:0;border:0;border-radius:50%;background:none;color:#46614C;cursor:pointer}
.sprawl-card svg{width:14px;height:14px;stroke:currentColor;stroke-width:1.35;fill:none;stroke-linecap:round}
.sprawl-legend{position:absolute;z-index:3;top:12px;right:12px;display:grid;grid-template-columns:auto minmax(0,1fr);gap:6px 12px;width:min(400px,calc(100% - 24px));max-height:calc(100% - 24px);overflow:auto;margin:0;padding:12px 14px;border-radius:8px;background:rgba(25,40,34,.94);color:#F1EEE5;font-size:12px;line-height:1.6}
.sprawl-legend dt{font-weight:600;white-space:nowrap}
.sprawl-legend dd{margin:0;color:#B9C8AE}
@media(forced-colors:active){.sprawl-words button:focus-visible,.sprawl-info:focus-visible{outline-color:Highlight}}
`;
const MOVE=2000,BACK=450,ENTER=1700,INTRO=6500;

// model: cityModel(unnamed words, shelf). With no word the head says so and only houses stand.
export function mountSprawl(panel,model,{signal,lifecycle}={}){
  const doc=panel.ownerDocument,view=doc.defaultView;
  const host=doc.createElement('section');host.id='vivia-sprawl';host.setAttribute('aria-label','増殖');
  const root=host.attachShadow({mode:'open'});
  panel.replaceChildren(host);
  const el=(tag,cls,text)=>{const n=doc.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n};
  const style=el('style','',css),wrap=el('section','sprawl'),head=el('header','sprawl-head'),total=el('p','',headline(model)),info=el('button','sprawl-info');
  const stage=el('div','sprawl-stage'),canvas=el('canvas'),list=el('ul','sprawl-words'),through=el('button','sprawl-window'),card=el('div','sprawl-card'),legend=el('dl','sprawl-legend');
  stage.tabIndex=-1;canvas.setAttribute('aria-hidden','true');card.hidden=true;card.setAttribute('role','status');through.type='button';through.hidden=true;
  info.type='button';info.innerHTML=INFO;info.setAttribute('aria-label','凡例');info.setAttribute('aria-expanded','false');
  legend.hidden=true;legend.setAttribute('aria-label','凡例');
  stage.append(canvas,list,through,card,legend);head.append(el('h2','','増殖'),total,info);wrap.append(head,stage);root.replaceChildren(style,wrap);
  attachFullscreen({scene:wrap,head,stage,fill:true,root,signal,lifecycle,label:'増殖',doc});

  const {words}=model,layout=cityLayout(model),sheet=wallSheet(doc);
  const reduce=view.matchMedia('(prefers-reduced-motion:reduce)');
  const frames=frameScheduler.client('sprawl',signal,()=>lifecycle?.active!==false);
  const asOf=model.asOf?new Intl.DateTimeFormat('ja-JP',{year:'numeric',month:'numeric',day:'numeric',timeZone:'Asia/Tokyo'}).format(new Date(model.asOf*1000)):null;
  legend.replaceChildren(...[
    ['塔','名づけていないのに、くり返し出てくる言葉です。題名と書き出しから拾っています。その言葉を題にしたページも、そこへのリンクもありません。'],
    ['階','その言葉が出てくるページです。古いページほど下にあり、壁が古びています。二時間のうちに書いたページは一つの塊になります。'],
    ['窓','その階のページにある、もう一つの言葉の塔が見えます。入ると、その塔の前に立ちます。'],
    ['電線','同じページは二つの言葉の塔の両方に階を持ちます。その二つの階を結ぶ線と、電柱づたいの束です。束の本数は、そろって出たページの数（六本まで）。早くからそろって出ていた組ほど、黒く太くたるみます。'],
    ['低い家','どの言葉も持たないページです。'],
    ['景色','塔の並び、家と柱の形、霞は景色で、データではありません。'],
    ...(asOf?[['時点',asOf+' に拾った言葉です。同期では更新されません。']]:[])
  ].flatMap(([mark,says])=>[el('dt','',mark),el('dd','',says)]));
  list.replaceChildren(...words.map((word,i)=>{
    const item=el('li'),button=el('button','',word.term+'、'+saysWord(word));
    button.type='button';button.dataset.index=String(i);button.setAttribute('aria-pressed','false');
    item.append(button);return item}));
  const buttons=[...list.querySelectorAll('button')];

  // base: the word whose valley the viewer stands in (the largest at first; after a window, the
  // word the window opened on). chosen: the word looked at. near: standing before one of its floors.
  // trail: the words walked through, oldest first.
  let base=0,chosen=null,near=false,plan=null,inset=null,trail=[],narrow=null,now=null,from=null,goal=null,began=0,span=0,raf=0,seen={towers:[],window:null},entering=null;
  const titles=new Map();
  // A title as a small picture, made at the size it will be seen, so that near letters stay sharp.
  function titleOf(page,width,height){
    const w=Math.round(Math.min(1400,Math.max(60,width))),h=Math.round(Math.min(220,Math.max(12,height))),key=page.id;
    const had=titles.get(key);
    if(had&&Math.abs(had.width-w)<=w*.25)return had;
    const c=had??doc.createElement('canvas');c.width=w;c.height=h;
    const g=c.getContext('2d'),serif=view.getComputedStyle(host).getPropertyValue('--vv-serif').trim()||'serif';
    const lines=h>w*.16?2:1,size=Math.min(h/lines*.74,w/5);
    g.font='500 '+size.toFixed(1)+'px '+serif;g.textBaseline='middle';g.fillStyle=css3(PAPER);
    const letters=[...page.title];let row=0,text='';
    const put=()=>{g.fillText(text,0,h*(row+.5)/lines);row++;text=''};
    for(const letter of letters){
      if(g.measureText(text+letter).width>w){if(row===lines-1){text=text.slice(0,-1)+'…';break}put()}
      text+=letter;
    }
    if(text&&row<lines)put();
    titles.set(key,c);return c;
  }
  // On a narrow screen the card lies below: the eye looks lower, so that the wall and its window stand above it.
  const nearPose=()=>narrow?{fov:82,eye:[plan.pose.eye[0]+plan.shift[0],plan.pose.eye[1]+plan.shift[1],plan.pose.eye[2]],look:[plan.pose.look[0]+plan.shift[0],plan.pose.look[1]+plan.shift[1],plan.pose.look[2]-plan.far*.55]}:plan.pose;
  const poseOf=()=>near&&plan?nearPose():chosen!==null?midPose(layout.towers[chosen]):words.length?widePose(layout.towers[base]):{eye:[0,-60,30],look:[0,0,4],fov:60};
  const target=()=>({pose:poseOf(),back:chosen===null?1:near?.26:.32});
  const size=()=>{const box=stage.getBoundingClientRect(),ratio=Math.min(2,view.devicePixelRatio||1);return {box,ratio,W:Math.round(box.width*ratio),H:Math.round(box.height*ratio)}};
  // The wall of the floor the eye has come to, painted at the size it is seen: what the far sheet
  // only hints at. Rain, patches, pipes and what people hung out; the older the page, the more.
  const wornWalls=new Map();
  function wornWall(box,width,height,old){
    const w=Math.round(Math.min(2200,Math.max(200,width))),h=Math.round(Math.min(560,Math.max(60,height)));
    const had=wornWalls.get(box);if(had&&Math.abs(had.width-w)<=w*.2)return had;
    const c=had??doc.createElement('canvas');c.width=w;c.height=h;wornWalls.clear();wornWalls.set(box,c);
    const g=c.getContext('2d'),random=rng(box.seed+3),R=(a,b)=>a+(b-a)*random(),u=h/100;
    const dark=a=>'rgba(12,22,18,'+Math.max(0,a).toFixed(3)+')',pale=a=>'rgba(232,238,226,'+Math.max(0,a).toFixed(3)+')';
    // Uneven tone: the wall was painted in parts, at different times.
    for(let i=0,n=5+Math.floor(old*6);i<n;i++){g.fillStyle=random()<.6?dark(R(.03,.1)):pale(R(.02,.06));const x=R(0,w),pw=R(.08,.3)*w;g.fillRect(x-pw/2,0,pw,h)}
    // Patches, squarer and newer than the wall around them.
    for(let i=0,n=2+Math.floor(old*5);i<n;i++){g.fillStyle=random()<.5?pale(R(.05,.11)):dark(R(.06,.14));g.fillRect(R(0,w),R(.3,.8)*h,R(8,26)*u,R(6,18)*u)}
    // The shadow under the eave of the floor above, and the damp at the foot.
    let fall=g.createLinearGradient(0,0,0,h*.2);fall.addColorStop(0,dark(.5));fall.addColorStop(1,dark(0));g.fillStyle=fall;g.fillRect(0,0,w,h*.2);
    fall=g.createLinearGradient(0,h*.8,0,h);fall.addColorStop(0,dark(0));fall.addColorStop(1,dark(.12+.25*old));g.fillStyle=fall;g.fillRect(0,h*.8,w,h*.2);
    g.fillStyle=pale(.14);g.fillRect(0,h-2.2*u,w,2.2*u);
    // Rain has run down from the eave: long on an old wall.
    for(let i=0,n=Math.floor(w/(u*9)*(.35+old));i<n;i++){
      const x=R(0,w),run=R(.12,.3+.6*old)*h,wd=R(.5,2.4)*u;fall=g.createLinearGradient(0,0,0,run);
      fall.addColorStop(0,dark(R(.1,.2)+.2*old));fall.addColorStop(1,dark(0));g.fillStyle=fall;g.fillRect(x,0,wd,run);
    }
    // Small windows with their sills, a pipe with its brackets, a unit on its shelf, washing on a pole.
    const pane=(x,y,pw,ph)=>{g.fillStyle=dark(.62);g.fillRect(x,y,pw,ph);g.fillStyle=dark(.3);g.fillRect(x-u,y-2.5*u,pw+2*u,2.5*u);g.fillStyle=pale(.2);g.fillRect(x-1.5*u,y+ph,pw+3*u,1.6*u);
      g.fillStyle=pale(.1);g.fillRect(x+pw/2-.4*u,y,.8*u,ph);fall=g.createLinearGradient(0,y+ph,0,y+ph+16*u);fall.addColorStop(0,dark(.12+.2*old));fall.addColorStop(1,dark(0));g.fillStyle=fall;g.fillRect(x+R(0,pw*.6),y+ph+1.6*u,R(2,5)*u,16*u)};
    const unit=(x,y)=>{g.fillStyle=dark(.3);g.fillRect(x-1.5*u,y+9*u,17*u,1.6*u);g.fillStyle=pale(.16);g.fillRect(x,y,14*u,9*u);g.fillStyle=dark(.34);g.beginPath();g.arc(x+4.6*u,y+4.5*u,3*u,0,7);g.fill();
      g.fillStyle=dark(.2);for(let k=0;k<4;k++)g.fillRect(x+9*u,y+1.6*u+k*1.8*u,4*u,.7*u);g.fillStyle=dark(.3);g.fillRect(x+13*u,y-30*u,.9*u,32*u)};
    const pipe=x=>{g.fillStyle=dark(.36);g.fillRect(x,0,1.7*u,h);g.fillStyle=pale(.1);g.fillRect(x,0,.5*u,h);g.fillStyle=dark(.42);for(const y of [.18,.52,.86])g.fillRect(x-1.2*u,y*h,4.1*u,1.3*u)};
    const washing=(x,y,len)=>{g.fillStyle=dark(.4);g.fillRect(x,y,len,.7*u);for(let k=x+2*u;k<x+len-6*u;k+=R(6,10)*u){const cw=R(4,7)*u,ch=R(7,15)*u;g.fillStyle=random()<.65?pale(R(.2,.4)):dark(R(.2,.35));g.fillRect(k,y+.7*u,cw,ch)}};
    const [u0,u1]=plan?.box===box?[plan.window[0]-.03,plan.window[1]+.03]:[2,2];
    for(let x=R(4,14)*u;x<w-20*u;){
      const kind=random(),inWindow=x/w>u0-.08&&x/w<u1;
      if(inWindow){x=u1*w+R(2,6)*u;continue}
      if(kind<.34){const pw=R(13,24)*u;pane(x,46*u,pw,R(26,34)*u);if(random()<.4)washing(x-3*u,84*u,pw+8*u);x+=pw+R(10,26)*u}
      else if(kind<.5){pipe(x);x+=R(8,16)*u}
      else if(kind<.72){unit(x,R(62,74)*u);x+=R(22,34)*u}
      else if(kind<.86){washing(x,R(50,62)*u,R(26,44)*u);x+=R(34,52)*u}
      else x+=R(14,30)*u;
    }
    // A line of cable stapled along the wall.
    g.strokeStyle=dark(.4);g.lineWidth=.8*u;g.beginPath();let cy=R(40,44)*u;g.moveTo(0,cy);for(let x=0;x<=w;x+=30*u){cy+=R(-1,1)*u;g.lineTo(x,cy)}g.stroke();
    return c;
  }
  const render=(g,W,H,state)=>drawCity(g,W,H,layout,model,state,sheet,titleOf,wornWall);
  function paint(){
    const {box,ratio,W,H}=size();if(!W||!H)return;
    if(canvas.width!==W||canvas.height!==H){canvas.width=W;canvas.height=H}
    const g=canvas.getContext('2d');g.setTransform(1,0,0,1,0,0);
    const began2=view.performance.now();
    seen=render(g,W,H,{...now,chosen,base,moving:!!raf,plan:near?plan:null,inset:near?inset:null,depth:trail.length});
    canvas.dataset.ms=(view.performance.now()-began2).toFixed(0);
    canvas.dataset.cam=[...now.pose.eye,...now.pose.look].map(v=>v.toFixed(1)).join(',');canvas.dataset.depth=String(trail.length);
    const spots=new Map(seen.towers.map(one=>[one.index,one.spot]));
    buttons.forEach((button,i)=>{
      const spot=spots.get(i),on=spot&&spot.x>=0&&spot.x<=W&&spot.y>=0&&spot.y<=H;
      button.style.cssText=on?'left:'+(spot.x/ratio).toFixed(1)+'px;top:'+Math.max(22,Math.min(box.height-22,spot.y/ratio)).toFixed(1)+'px':'left:50%;top:50%';
      button.setAttribute('aria-pressed',String(i===chosen));
    });
    through.hidden=!(near&&plan&&seen.window&&!raf);
    if(!through.hidden){
      const cx=seen.window.reduce((s,p)=>s+p[0],0)/4/ratio,cy=seen.window.reduce((s,p)=>s+p[1],0)/4/ratio;
      through.style.cssText='left:'+cx.toFixed(1)+'px;top:'+cy.toFixed(1)+'px';through.textContent='窓へ。「'+words[plan.target].term+'」の塔が見えます。';
    }
  }
  const blend=(a,b,k)=>({eye:a.eye.map((v,i)=>lerp(v,b.eye[i],k)),look:a.look.map((v,i)=>lerp(v,b.look[i],k)),fov:lerp(a.fov,b.fov,k)});
  function frame(time){
    const passed=time-began,t=span?Math.min(1,passed/span):1;
    now={pose:blend(from.pose,goal.pose,ease(t)),back:lerp(from.back,goal.back,ease(Math.min(1,passed/BACK)))};
    paint();
    if(t<1&&!signal?.aborted)raf=frames.request(frame);else{raf=0;delete canvas.dataset.intro;now=goal;paint();say()}
  }
  const still=()=>reduce.matches||lifecycle?.active===false||doc.hidden;
  // Go to what is chosen. With reduced motion, or while the view is not shown, at once.
  function go(){
    frames.cancel(raf);raf=0;entering=null;delete canvas.dataset.intro;
    goal=target();
    const moves=goal.pose.eye.some((v,i)=>Math.abs(v-now.pose.eye[i])>.05);
    if(still()){now=goal;paint();say();return}
    from=now;span=moves?MOVE:BACK;began=view.performance.now();card.hidden=true;raf=frames.request(frame);
  }
  // What is seen through the window: the valley of the other word, drawn small, one step darker.
  function lookThrough(){
    if(!plan){inset=null;return}
    inset=doc.createElement('canvas');inset.width=960;inset.height=640;   // the shape of the window, at the size it is seen
    render(inset.getContext('2d'),960,640,{pose:widePose(layout.towers[plan.target]),back:1,chosen:null,base:plan.target,plan:null,inset:null,depth:trail.length+1});
  }
  const showLegend=open=>{legend.hidden=!open;info.setAttribute('aria-expanded',String(open));if(open&&chosen!==null)choose(null)};
  function choose(index,closer=false){
    if(index===null){chosen=null;near=false}
    else if(index===chosen){if(closer&&!near){plan=nearPlan(model,layout,chosen,[...trail,base]);near=!!plan;lookThrough()}}
    else{chosen=index;near=false}
    if(chosen!==null)showLegend(false);
    go();
  }
  // Through the window: the wall falls away around it and the other valley fills the view.
  function enter(){
    if(!near||!plan||!seen.window||raf)return;
    const next=plan.target,{W,H}=size(),before=doc.createElement('canvas'),after=doc.createElement('canvas');
    before.width=after.width=W;before.height=after.height=H;before.getContext('2d').drawImage(canvas,0,0);
    const hole=seen.window,x0=Math.min(...hole.map(p=>p[0])),x1=Math.max(...hole.map(p=>p[0])),y0=Math.min(...hole.map(p=>p[1])),y1=Math.max(...hole.map(p=>p[1]));
    trail.push(base);base=next;chosen=null;near=false;plan=null;inset=null;card.hidden=true;through.hidden=true;
    now=target();
    render(after.getContext('2d'),W,H,{...now,chosen:null,base,plan:null,inset:null,depth:trail.length});
    total.textContent=headline(model)+' 窓を '+trail.length+' 回くぐりました。';
    if(still()){paint();return}
    began=view.performance.now();entering={before,after,x0,x1,y0,y1};
    const step=time=>{
      const t=Math.min(1,(time-began)/ENTER),k=ease(t),g=canvas.getContext('2d');
      // The window's rectangle grows until it is the whole view.
      const ax=lerp(x0,0,k),ay=lerp(y0,0,k),bx=lerp(x1,W,k),by=lerp(y1,H,k),sx=(bx-ax)/(x1-x0),sy=(by-ay)/(y1-y0);
      g.setTransform(sx,0,0,sy,ax-x0*sx,ay-y0*sy);g.drawImage(before,0,0);
      g.setTransform(1,0,0,1,0,0);g.drawImage(after,ax,ay,bx-ax,by-ay);
      if(t<1&&!signal?.aborted)raf=frames.request(step);else{raf=0;entering=null;paint();say()}
    };
    raf=frames.request(step);
  }
  // One step back: from a floor to the word, from the word to the valley, from a valley out of the window.
  function stepBack(){
    if(!legend.hidden){showLegend(false);info.focus();return}
    if(near){near=false;go()}
    else if(chosen!==null)choose(null);
    else if(trail.length){base=trail.pop();total.textContent=headline(model)+(trail.length?' 窓を '+trail.length+' 回くぐりました。':'');go()}
  }
  function say(){
    if(chosen===null){card.hidden=true;return}
    const word=words[chosen],close=el('button','sprawl-close');
    close.type='button';close.setAttribute('aria-label','閉じる');close.innerHTML=CLOSE;
    close.addEventListener('click',()=>{const back=buttons[chosen];choose(null);back?.focus({preventScroll:true})});
    const parts=[el('b','','「'+word.term+'」'),el('small','',trail.length&&chosen===base?'ひとつ前の窓のページにあった言葉。'+word.pages.length+' ページ。':saysWord(word))];
    if(near&&plan){
      const link=el('a','',plan.page.title);link.href=sourceURL(plan.page.title);link.target='_blank';link.rel='noopener';
      parts.push(el('p','','この階のページ'),link,el('p','','窓の先は「'+words[plan.target].term+'」。このページにある、もう一つの名づけていない言葉です。'));
    }else if(!near)parts.push(el('p','','もう一度選ぶと、階の前まで寄ります。'));
    card.replaceChildren(...parts,close);card.hidden=false;
  }
  // The stage is the control: the nearest tower under the pointer; the chosen tower again goes
  // near; the window goes through; anywhere else steps back.
  stage.addEventListener('click',event=>{
    if(event.target.closest('.sprawl-card,.sprawl-legend'))return;
    if(raf&&canvas.dataset.intro){frames.cancel(raf);raf=0;delete canvas.dataset.intro;now=target();paint();return}
    if(raf)return;
    const {box,ratio}=size(),x=(event.clientX-box.left)*ratio,y=(event.clientY-box.top)*ratio;
    if(!legend.hidden){showLegend(false);return}
    if(near&&seen.window&&inside(seen.window,x,y)){enter();stage.focus({preventScroll:true});return}
    let hit=null;
    for(let i=seen.towers.length-1;i>=0&&hit===null;i--){const b=seen.towers[i].box;if(x>=b[0]&&x<=b[2]&&y>=b[1]&&y<=b[3])hit=seen.towers[i].index}
    if(hit===null||(near&&hit!==chosen)){stepBack();return}
    choose(hit,true);stage.focus({preventScroll:true});
  },{signal});
  list.addEventListener('click',event=>{
    const button=event.target.closest('button');if(!button)return;
    event.stopPropagation();if(!raf)choose(Number(button.dataset.index),true);
  },{signal});
  through.addEventListener('click',event=>{event.stopPropagation();enter()},{signal});
  info.addEventListener('click',()=>showLegend(legend.hidden),{signal});
  wrap.addEventListener('keydown',event=>{
    if(raf&&canvas.dataset.intro){frames.cancel(raf);raf=0;delete canvas.dataset.intro;now=target();paint();return}
    if(event.key==='Escape'&&!raf)stepBack();
  },{signal});
  function compose(){
    const next=wrap.getBoundingClientRect().width<620;
    if(next!==narrow){narrow=next;wrap.classList.toggle('narrow',narrow)}
    if(raf&&canvas.dataset.intro){goal=target();return}   // the opening goes on to the new place
    // A new size is a new standing place: no move is shown for it.
    frames.cancel(raf);raf=0;entering=null;now=target();paint();say();
  }
  const observer=new view.ResizeObserver(compose);observer.observe(wrap);
  reduce.addEventListener('change',()=>{if(raf){frames.cancel(raf);raf=0;entering=null;now=target();paint();say()}},{signal});
  signal?.addEventListener('abort',()=>{observer.disconnect();frames.cancel(raf)},{once:true});
  // The first showing opens low, among the wires of the largest word, and rises to its valley.
  // Any touch ends it. With reduced motion the view opens on the valley.
  function open(){
    if(still()||!words.length||chosen!==null||trail.length||raf){paint();return}
    const {W,H}=size(),small=doc.createElement('canvas');small.width=160;small.height=100;
    const g=small.getContext('2d',{willReadFrequently:true});let best=null,most=.45;
    for(const pose of introPoses(layout,base)){
      render(g,160,100,{pose,back:1,chosen:null,base,plan:null,inset:null,depth:0,moving:true});
      const d=g.getImageData(0,0,160,60).data;let sky=0;
      for(let i=0;i<d.length;i+=4)if(d[i]+d[i+1]+d[i+2]>222*3)sky++;
      const share=sky/(160*60);if(share>most&&share<.9){most=share;best=pose}
    }
    if(!best||!W||!H){paint();return}
    from={pose:best,back:1};goal=target();now=from;span=INTRO;began=view.performance.now();canvas.dataset.intro='1';
    raf=frames.request(frame);
  }
  const start=lifecycle?.onActivate??(begin=>begin(signal));
  now=target();compose();start(()=>open());
}
