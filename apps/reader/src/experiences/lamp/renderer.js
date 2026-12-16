import {project,windowRect,facadeWindows,seeded,LAMP} from './model.js?v=lamp2';
const clamp=(n,a=0,b=255)=>Math.max(a,Math.min(b,n));
const rgb=(r,g,b)=>'rgb('+[r,g,b].map(n=>Math.round(clamp(n))).join(',')+')';
function rect(ctx,x,y,w,h,fill){if(w<=0||h<=0)return;ctx.fillStyle=fill;ctx.fillRect(x,y,w,h)}
function poly(ctx,points,fill){ctx.fillStyle=fill;ctx.beginPath();for(const [i,p] of points.entries())i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y);ctx.closePath();ctx.fill()}
function line(ctx,a,b,color,width=1){ctx.strokeStyle=color;ctx.lineWidth=width;ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke()}
function gradient(ctx,x,y,x2,y2,stops){const g=ctx.createLinearGradient(x,y,x2,y2);for(const [v,c] of stops)g.addColorStop(v,c);return g}
const GEO=0x6c697479;
const noise=(i,j)=>seeded(GEO,i,j);
const haze=(ctx,w,h)=>gradient(ctx,0,h*.17,0,h*.90,[[0,'rgba(90,105,105,0)'],[.46,'rgba(90,105,105,.085)'],[1,'rgba(19,32,34,.20)']]);
function sky(ctx,w,h){
  rect(ctx,0,0,w,h,gradient(ctx,0,0,0,h,[[0,'#0E171D'],[.28,'#14242A'],[.58,'#283B3D'],[.76,'#202C30'],[1,'#111C20']]));
  // Urban skyglow has broad, extremely soft structure. It is not a moving light.
  for(const [x,y,r,a] of [[.24,.59,.68,.12],[.75,.57,.59,.08],[.53,.68,.44,.08]]){
    const g=ctx.createRadialGradient(w*x,h*y,0,w*x,h*y,h*r);
    g.addColorStop(0,'rgba(113,121,101,'+a+')');g.addColorStop(1,'rgba(113,121,101,0)');
    rect(ctx,0,0,w,h,g);
  }
  // Sparse, low-contrast static atmospheric grain prevents a flat vector sky.
  for(let i=0;i<1900;i++){const x=noise(i,50)*w,y=noise(i,51)*h*.72;rect(ctx,x,y,.7,.7,noise(i,52)>.5?'rgba(199,212,204,.025)':'rgba(0,0,0,.035)')}
}
function buildingPalette(b){
  const d=Math.max(0,(b.z-220)/940),base=15+24*d+b.shade*8;
  return {front:rgb(base,base+8,base+11),frontEnd:rgb(base-4,base+3,base+7),side:rgb(base-7,base,base+4),
    roof:rgb(base+3,base+10,base+12),joint:rgb(base+4,base+11,base+14),dark:rgb(base-4,base+3,base+7)};
}
function drawBuilding(ctx,b,w,h,activeKeys){
  const P=(x,y,z)=>project([x,y,z],w,h),left=b.x-b.w/2,right=b.x+b.w/2;
  const a=P(left,b.h,b.z),d=P(right,0,b.z),farL=P(left,b.h,b.z+b.depth),farR=P(right,b.h,b.z+b.depth);
  if(Math.max(d.x,farR.x)<-8||Math.min(a.x,farL.x)>w+8||a.y>h||d.y<0)return;
  const palette=buildingPalette(b),bw=d.x-a.x,bh=d.y-a.y;
  // Each volume has a receding face. The viewer is above some roofs and below others.
  const side=b.x>0?left:right;
  poly(ctx,[P(side,b.h,b.z),P(side,b.h,b.z+b.depth),P(side,0,b.z+b.depth),P(side,0,b.z)],palette.side);
  if(b.h<LAMP.eye)poly(ctx,[a,P(right,b.h,b.z),farR,farL],palette.roof);
  rect(ctx,a.x,a.y,bw,bh,gradient(ctx,a.x,a.y,d.x,d.y,[[0,palette.front],[1,palette.frontEnd]]));
  const edge=Math.max(.5,Math.min(2,bw*.018));
  rect(ctx,a.x,a.y,bw,edge,palette.joint);
  rect(ctx,a.x,a.y,edge,bh,palette.joint);
  rect(ctx,d.x-edge,a.y,edge,bh,palette.dark);
  // A change of facade typology, not copied identical house shapes.
  const grid=facadeWindows(b);
  if(b.style===1||b.style===2){
    for(let row=0;row<b.rows;row++){
      const y=P(b.x,3.3+b.floor*(row+.5),b.z).y,gap=Math.max(.6,h/b.z*b.floor*.30);
      rect(ctx,a.x+edge,y-gap/2,bw-2*edge,gap,'rgba(5,12,16,.25)');
    }
  }else{
    for(let col=1;col<b.cols;col++){
      const x=P(left+1.5+(b.w-3)*col/b.cols,0,b.z).x;
      rect(ctx,x,a.y+edge,edge*.55,bh-edge,'rgba(108,137,138,.065)');
    }
  }
  const near=clamp(1-(b.z-220)/1050,0,1);
  for(const q of grid){
    const r=windowRect(q,w,h);if(r.w<.25||r.h<.25)continue;
    if(activeKeys.has(q.key)){rect(ctx,r.x,r.y,r.w,r.h,'rgba(5,12,17,.25)');continue;}
    // The distant ambient city is not an interaction layer. Its very dim windows
    // offer depth/context while article-bearing rays have the only strong glow.
    const n=q.row*b.cols+q.col,key=b.id*10000+n;
    const band=b.style===1&&noise(b.id*100+q.row,62)>.72;
    const on=noise(key,61)<(band?.46:.18);
    if(on){
      const warm=noise(key,63),energy=(.35+.65*noise(key,64))*(.62+.38*near),base=25+energy*42;
      rect(ctx,r.x,r.y,r.w,r.h,rgb(base+warm*18,base+energy*6,base+10-warm*12));
    }else if(near>.35)rect(ctx,r.x,r.y,r.w,r.h,'rgba(5,12,17,.20)');
  }
  // Tiny roof mechanical volume, occasional antenna or obstruction light.
  if(b.roof>.34){
    const rw=b.w*(.16+.14*b.accent),rx=b.x+(b.accent-.5)*b.w*.35,rh=1.2+3*b.roof;
    const ra=P(rx-rw/2,b.h+rh,b.z+b.depth*.26),rd=P(rx+rw/2,b.h,b.z+b.depth*.26);
    rect(ctx,ra.x,ra.y,rd.x-ra.x,rd.y-ra.y,palette.side);
    line(ctx,ra,{x:rd.x,y:ra.y},palette.joint,.7);
  }
  if(b.layer<=1&&b.style===2&&b.roof>.62){
    const q=b.w*.17,z=b.z+b.depth*.24,ra=P(b.x-q,b.h+4+b.accent*10,z),rd=P(b.x+q,b.h,z);
    rect(ctx,ra.x,ra.y,rd.x-ra.x,rd.y-ra.y,palette.frontEnd);line(ctx,ra,{x:rd.x,y:ra.y},palette.joint,.75);
  }
  if(b.roof>.88&&b.h>95){
    const tip=P(b.x,b.h+9,b.z+b.depth*.44),base=P(b.x,b.h,b.z+b.depth*.44);
    line(ctx,tip,base,palette.joint,.7);
    rect(ctx,tip.x-.65,tip.y-.65,1.3,1.3,'rgba(177,105,94,.48)');
  }
}
function ground(ctx,w,h){
  const P=(x,y,z)=>project([x,y,z],w,h),y=h*LAMP.horizon;
  rect(ctx,0,y,w,h-y,gradient(ctx,0,y,0,h,[[0,'#273838'],[.38,'#1B2A2D'],[1,'#111D21']]));
  // Roads lie on the ground plane. Their vanishing direction provides depth even
  // where the city forms uninterrupted blocks; nothing on them moves.
  for(const z of [212,352,632,1030]){
    poly(ctx,[P(-1200,0,z-3),P(1200,0,z-3),P(1200,0,z+3),P(-1200,0,z+3)],'rgba(8,16,20,.34)');
    line(ctx,P(-1200,0,z+3.5),P(1200,0,z+3.5),'rgba(91,102,91,.17)',.7);
    for(let i=-40;i<=40;i++){
      const p=P(i*14+noise(i+40,z)*4,.4,z+4);
      if(p.x>=0&&p.x<=w)rect(ctx,p.x,p.y,.9,.9,'rgba(157,143,108,.22)');
    }
  }
  for(const x of [-320,-146,-40,72,185,316]){
    poly(ctx,[P(x-3,0,165),P(x+3,0,165),P(x+3,0,1160),P(x-3,0,1160)],'rgba(8,16,20,.25)');
    line(ctx,P(x+4,0,165),P(x+4,0,1160),'rgba(89,104,99,.12)',.65);
  }
}
function drawCity(ctx,world,w,h){
  sky(ctx,w,h);ground(ctx,w,h);
  const activeKeys=new Set(world.rooms.map(r=>r.key));
  for(const layer of [0,1,2,3]){
    for(const b of world.buildings.filter(b=>b.layer===layer).sort((a,b)=>b.z-a.z))drawBuilding(ctx,b,w,h,activeKeys);
    if(layer<2)rect(ctx,0,0,w,h,haze(ctx,w,h));
  }
  rect(ctx,0,h*.70,w,h*.30,gradient(ctx,0,h*.70,0,h,[[0,'rgba(12,22,26,0)'],[1,'rgba(12,22,26,.35)']]));
}
function drawWindow(ctx,room,r,levels){
  if(!levels||!levels.lit&&Math.max(levels.ceiling,levels.desk)<.015)return;
  const {x,y,w,h,cx,cy}=r,ceiling=levels.ceiling,desk=levels.desk,distance=Math.max(.6,1-(room.z-220)/950);
  const strength=room.strength*distance,mix=Math.min(1,(ceiling*.83+desk*.64)*strength);
  const radius=Math.max(w,h)*1.42;
  // Small local glow: no global bloom, pulse, cursor-dependent illumination, or volumetric beam.
  if(radius>.2){
    const g=ctx.createRadialGradient(cx,cy,0,cx,cy,radius);
    g.addColorStop(0,'rgba(222,185,121,'+(mix*.24)+')');g.addColorStop(1,'rgba(222,185,121,0)');
    rect(ctx,cx-radius,cy-radius,radius*2,radius*2,g);
  }
  if(ceiling>0){
    const k=room.warm,tone=rgb(207+25*k,197-2*k,164-26*k);
    ctx.globalAlpha=ceiling*strength;
    rect(ctx,x,y,w,h,gradient(ctx,x,y,x+w*.75,y+h,[[0,tone],[1,rgb(126+24*k,125+8*k,105-12*k)]]));
  }
  if(desk>0){
    ctx.globalAlpha=desk*strength;ctx.globalCompositeOperation=ceiling>.01?'screen':'source-over';
    const dx=x+w*(room.warm<.5?.26:.74),dy=y+h*.79,g=ctx.createRadialGradient(dx,dy,0,dx,dy,Math.hypot(w,h)*.9);
    g.addColorStop(0,'#E4BD80');g.addColorStop(.34,'#B58C58');g.addColorStop(1,'#293333');
    rect(ctx,x,y,w,h,g);
  }
  ctx.globalAlpha=1;ctx.globalCompositeOperation='source-over';
  // A distant mullion is visible only at sufficient angular resolution.
  if(w>4.0)rect(ctx,cx-.22,y,.44,h,'rgba(26,35,36,.46)');
}
function foreground(ctx,w,h){
  const P=(x,y,z)=>project([x,y,z],w,h);
  const a=P(-.82,LAMP.eye-.35,1),b=P(.92,LAMP.eye-.35,1),y=a.y;
  // Near-field evidence is deliberately a narrow, unlit sill, never a thick frame around a picture.
  poly(ctx,[{x:0,y},{x:w,y},{x:w,y:h},{x:0,y:h}],gradient(ctx,0,y,0,h,[[0,'#242E2E'],[.045,'#222B2B'],[.23,'#161F21'],[1,'#10191D']]));
  line(ctx,{x:0,y},{x:w,y},'rgba(111,123,117,.37)',.9);
  if(a.x>0){rect(ctx,0,0,a.x,h,'#10191D');rect(ctx,a.x-2,0,2,h,'#283332')}
  if(b.x<w){rect(ctx,b.x,0,w-b.x,h,'#10191D');rect(ctx,b.x,0,2,h,'#283332')}
  const rim=ctx.createRadialGradient(w*.5,h*.49,h*.15,w*.5,h*.49,Math.hypot(w,h)*.67);
  rim.addColorStop(0,'rgba(6,12,16,0)');rim.addColorStop(1,'rgba(6,12,16,.27)');rect(ctx,0,0,w,h,rim);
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
