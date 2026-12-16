import {project,windowRect,seeded} from './model.js?v=lamp1';
const sky='#111C20',night='#141C1D';
const rgb=(r,g,b)=>'rgb('+[r,g,b].map(Math.round).join(',')+')';
function rect(ctx,x,y,w,h,fill){ctx.fillStyle=fill;ctx.fillRect(x,y,w,h)}
function poly(ctx,points,fill){ctx.fillStyle=fill;ctx.beginPath();for(const [i,p] of points.entries())i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y);ctx.closePath();ctx.fill()}
function line(ctx,a,b,color,width=1){ctx.strokeStyle=color;ctx.lineWidth=width;ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke()}
function gradient(ctx,x,y,x2,y2,stops){const g=ctx.createLinearGradient(x,y,x2,y2);for(const [v,c] of stops)g.addColorStop(v,c);return g}
function drawCity(ctx,world,w,h){
  const P=(x,y,z)=>project([x,y,z],w,h);
  rect(ctx,0,0,w,h,gradient(ctx,0,0,0,h,[[0,'#10191E'],[.55,'#28322F'],[1,'#131C1B']]));
  // Layered distant rooflines; not mapped to articles and never interactive.
  for(let depth=0;depth<2;depth++){
    const z=54-depth*17,base=depth? '#242D2E':'#222C2E';
    for(let i=-10;i<=10;i++){
      const k=i+12+depth*30,x=i*4.8+(seeded(world.seed,k,31)-.5)*2,ww=3.8+seeded(world.seed,k,32)*2.8,hh=9+seeded(world.seed,k,33)*8;
      const a=P(x-ww/2,hh,z),b=P(x+ww/2,0,z);
      rect(ctx,a.x,a.y,b.x-a.x,b.y-a.y,base);
      rect(ctx,a.x,a.y,b.x-a.x,1,'#303A38');
      if(seeded(world.seed,k,34)>.55)rect(ctx,a.x+(b.x-a.x)*.73,a.y-3,2,3,'#37403E');
    }
  }
  // Street and sidewalk lie below the observer, not a walkable camera plane.
  const corners=[P(-70,0,9),P(70,0,9),P(70,0,31),P(-70,0,31)];
  poly(ctx,corners,'#1C2423');
  for(const z of [18.4,19.2,28.8])line(ctx,P(-50,0,z),P(50,0,z),'#414540',1.3);
  // Rearward surfaces first; a building's material and perspective are not controlled by lights.
  for(const b of [...world.buildings].sort((a,b)=>b.z-a.z)){
    const left=b.x-b.w/2,right=b.x+b.w/2,a=P(left,b.h,b.z),d=P(right,0,b.z),side=b.x>0?left:right;
    poly(ctx,[P(side,b.h,b.z),P(side,b.h,b.z+b.depth),P(side,0,b.z+b.depth),P(side,0,b.z)],'#202829');
    poly(ctx,[P(left,b.h,b.z),P(right,b.h,b.z),P(right,b.h,b.z+b.depth),P(left,b.h,b.z+b.depth)],'#2B3432');
    rect(ctx,a.x,a.y,d.x-a.x,d.y-a.y,gradient(ctx,a.x,a.y,d.x,d.y,[[0,b.shade],[.65,b.shade],[1,'#272E2E']]));
    const edge=Math.max(2,(d.x-a.x)*.018);
    rect(ctx,a.x,a.y,edge,d.y-a.y,'#48504B');rect(ctx,d.x-edge,a.y,edge,d.y-a.y,'#232B2C');
    rect(ctx,a.x,a.y,d.x-a.x,Math.max(2,edge*.8),'#454D48');
    // Visible articulation of floors, spandrels, edge joints and inset bays.
    for(let row=0;row<b.rows;row++){
      const y=P(b.x,b.base+row*3.02-1.12,b.z).y;
      rect(ctx,a.x,y,d.x-a.x,Math.max(2,edge*.7),'rgba(10,17,18,.34)');
      rect(ctx,a.x,y-1,d.x-a.x,1,'rgba(115,122,109,.23)');
    }
    for(let c=1;c<3;c++){
      const x=P(left+b.w*c/3,0,b.z).x;
      rect(ctx,x-.5,a.y+edge,1,d.y-a.y-edge,'rgba(12,19,20,.21)');
    }
    // Restrained, deterministic facade texture (small architectural variation, not animation).
    ctx.save();ctx.beginPath();ctx.rect(a.x,a.y,d.x-a.x,d.y-a.y);ctx.clip();
    for(let i=0;i<480;i++){
      const t=seeded(world.seed,i+b.rows*120,b.id==='center'?41:b.id==='left'?42:43);
      const x=a.x+(d.x-a.x)*seeded(world.seed,i,44),y=a.y+(d.y-a.y)*seeded(world.seed,i,45);
      rect(ctx,x,y,1+2*t,1,t>.5?'rgba(152,153,130,.045)':'rgba(4,10,14,.08)');
    }
    ctx.restore();
    // A subdued ground-floor entrance gives the scene a human scale without drawing people.
    const door=P(b.x-.67,1.9,b.z),bottom=P(b.x+.67,0,b.z);
    rect(ctx,door.x,door.y,bottom.x-door.x,bottom.y-door.y,'#151E20');
    rect(ctx,door.x+2,door.y+2,bottom.x-door.x-4,Math.max(1,bottom.y-door.y-4),'#2A3331');
  }
  // Distant street lamp: local, stationary light. The lamp never responds to attention.
  const lamp=P(-4.6,3.0,18.8),base=P(-4.6,0,18.8);
  if(lamp.x>=0&&lamp.x<=w){line(ctx,lamp,base,'#51554C',2);const r=Math.max(8,h*.048);const halo=ctx.createRadialGradient(lamp.x,lamp.y,1,lamp.x,lamp.y,r);halo.addColorStop(0,'rgba(174,159,112,.17)');halo.addColorStop(1,'rgba(174,159,112,0)');rect(ctx,lamp.x-r,lamp.y-r,r*2,r*2,halo);rect(ctx,lamp.x-5,lamp.y-2,10,3,'#AA9C79')}
}
function drawWindow(ctx,room,r,levels){
  const {x,y,w,h}=r,f=Math.max(1.7,w*.064),glow=Math.min(1,levels.ceiling*.88+levels.desk*.68)*room.strength;
  // Surrounding jamb and projecting sill receive only local spill from the same two sources.
  rect(ctx,x-f*1.6,y-f*1.4,w+f*3.2,h+f*2.5,'#202727');
  rect(ctx,x-f,y-f,w+2*f,h+2*f,rgb(54+glow*40,58+glow*25,54+glow*13));
  rect(ctx,x,y,w,h,'#141D20');
  ctx.save();ctx.beginPath();ctx.rect(x,y,w,h);ctx.clip();
  const strength=room.strength;
  if(levels.ceiling>0){
    const warm=room.warm,top=rgb(216+18*warm,204-11*warm,175-39*warm),bottom=rgb(118+24*warm,115+8*warm,103-9*warm);
    ctx.globalAlpha=levels.ceiling*strength;
    rect(ctx,x,y,w,h,gradient(ctx,x+w*.14,y,x+w*.72,y+h,[[0,top],[.48,rgb(183+22*warm,173-7*warm,146-27*warm)],[1,bottom]]));
  }
  if(levels.desk>0){
    const cx=x+w*(room.warm<.5?.20:.8),cy=y+h*.89,g=ctx.createRadialGradient(cx,cy,0,cx,cy,Math.hypot(w,h)*.87);
    g.addColorStop(0,'#E4BD80');g.addColorStop(.33,'#AC8052');g.addColorStop(.72,'#493F30');g.addColorStop(1,'#151E20');
    ctx.globalAlpha=levels.desk*strength;ctx.globalCompositeOperation=levels.ceiling>.01?'screen':'source-over';rect(ctx,x,y,w,h,g);
  }
  ctx.globalAlpha=1;ctx.globalCompositeOperation='source-over';
  // Static frosted curtains and frame only, never occupants or silhouettes.
  if(room.curtain>.60){const cw=w*(.19+.16*room.curtain),s=room.curtain>.83?x+w-cw:x;
    rect(ctx,s,y,cw,h,glow>.02?'rgba(65,58,49,.35)':'rgba(12,20,22,.48)');
    for(let i=1;i<4;i++)rect(ctx,s+cw*i/4,y,Math.max(.6,cw*.025),h,'rgba(14,18,18,.14)');
  }else if(room.curtain<.15)rect(ctx,x,y+h*.66,w,h*.34,'rgba(28,34,32,.27)');
  rect(ctx,x,y,w,f*.6,'rgba(18,23,25,.32)');
  rect(ctx,x+w*.5-f*.35,y,f*.7,h,rgb(41+glow*35,47+glow*22,46+glow*9));
  if(room.row%2===0)rect(ctx,x,y+h*.72,w,Math.max(1,f*.52),'rgba(29,35,35,.55)');
  ctx.restore();
  rect(ctx,x-f*1.4,y+h+f*.35,w+f*2.8,f*.8,rgb(52+glow*42,58+glow*25,55+glow*10));
  rect(ctx,x-f*1.4,y+h+f*1.15,w+f*2.8,f*.45,'#192324');
}
function foreground(ctx,w,h){
  // Fixed geometry at the observer's own glass; the sill remains in view on narrow screens.
  const P=(x,y,z)=>project([x,y,z],w,h);
  const a=P(-.72,8.31,1),b=P(.98,8.31,1);
  const y=a.y;
  poly(ctx,[{x:0,y},{x:w,y},{x:w,y:h},{x:0,y:h}],gradient(ctx,0,y,0,h,[[0,'#303531'],[.17,'#212825'],[1,'#101918']]));
  line(ctx,{x:0,y},{x:w,y},'#55594C',1.2);
  if(a.x>0)rect(ctx,0,0,a.x,h,'#121B1C');
  if(b.x<w)rect(ctx,b.x,0,w-b.x,h,'#121B1C');
  if(a.x>0)rect(ctx,a.x-4,0,4,h,'#39403A');
  if(b.x<w)rect(ctx,b.x,0,4,h,'#39403A');
  const rim=ctx.createRadialGradient(w*.5,h*.48,h*.24,w*.5,h*.48,Math.hypot(w,h)*.65);
  rim.addColorStop(0,'rgba(8,15,18,0)');rim.addColorStop(1,'rgba(8,15,18,.32)');rect(ctx,0,0,w,h,rim);
}
export function createLampRenderer(canvas,world){
  const ctx=canvas.getContext('2d',{alpha:false}),back=canvas.ownerDocument.createElement('canvas'),bg=back.getContext('2d',{alpha:false});
  let width=0,height=0,scale=1;
  function resize(w,h){
    if(w===width&&h===height)return;
    width=w;height=h;scale=Math.min(devicePixelRatio||1,2,Math.sqrt(1600000/(w*h)));
    canvas.width=back.width=Math.max(1,Math.round(w*scale));canvas.height=back.height=Math.max(1,Math.round(h*scale));
    bg.setTransform(scale,0,0,scale,0,0);drawCity(bg,world,w,h);
  }
  function draw(w,h,states){
    if(!w||!h)return;resize(w,h);ctx.setTransform(1,0,0,1,0,0);ctx.drawImage(back,0,0);
    ctx.setTransform(scale,0,0,scale,0,0);
    for(const room of world.rooms){const r=windowRect(room,w,h);if(r.x+r.w>=0&&r.x<=w&&r.y+r.h>=0&&r.y<=h)drawWindow(ctx,room,r,states.get(room.id))}
    foreground(ctx,w,h);
  }
  return {draw,dispose(){back.width=back.height=1;canvas.width=canvas.height=1}};
}
