import {project,windowRect,facadeWindows,seeded,LAMP} from './model.js?v=lamp3';
import {mastFor,ROAD_X,ROAD_Z} from './lightscape.js?v=lamp3';
const clamp=(n,a=0,b=255)=>Math.max(a,Math.min(b,n));
const rgb=(r,g,b)=>'rgb('+[r,g,b].map(n=>Math.round(clamp(n))).join(',')+')';
function rect(ctx,x,y,w,h,fill){if(w<=0||h<=0)return;ctx.fillStyle=fill;ctx.fillRect(x,y,w,h)}
function poly(ctx,points,fill){ctx.fillStyle=fill;ctx.beginPath();for(const [i,p] of points.entries())i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y);ctx.closePath();ctx.fill()}
function line(ctx,a,b,color,width=1){ctx.strokeStyle=color;ctx.lineWidth=width;ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke()}
function gradient(ctx,x,y,x2,y2,stops){const g=ctx.createLinearGradient(x,y,x2,y2);for(const [v,c] of stops)g.addColorStop(v,c);return g}
const GEO=0x6c697479;
const noise=(i,j)=>seeded(GEO,i,j);
const haze=(ctx,w,h)=>gradient(ctx,0,h*.12,0,h*.91,[[0,'rgba(40,54,67,.02)'],[.48,'rgba(88,110,117,.11)'],[.78,'rgba(89,100,99,.14)'],[1,'rgba(16,27,34,.16)']]);
function sky(ctx,w,h){
  rect(ctx,0,0,w,h,gradient(ctx,0,0,0,h,[[0,'#0A141E'],[.21,'#142331'],[.44,'#283A42'],[.66,'#374448'],[.80,'#1E292F'],[1,'#111A21']]));
  // Broad skyglow from separate districts, never a visible spotlight or sun.
  for(const [x,y,r,a,color] of [[.13,.52,.61,.19,'141,119,87'],[.69,.54,.63,.15,'111,128,146'],[.48,.62,.38,.12,'151,129,95']]){
    const g=ctx.createRadialGradient(w*x,h*y,0,w*x,h*y,h*r);
    g.addColorStop(0,'rgba('+color+','+a+')');g.addColorStop(.55,'rgba('+color+','+(a*.28)+')');g.addColorStop(1,'rgba('+color+',0)');
    rect(ctx,0,0,w,h,g);
  }
  // Low-amplitude grain makes a smooth dark gradient feel like air rather than a flat panel.
  for(let i=0;i<2800;i++){const x=noise(i,50)*w,y=noise(i,51)*h*.74;rect(ctx,x,y,.8,.8,noise(i,52)>.5?'rgba(196,212,223,.026)':'rgba(0,0,0,.038)')}
}
const mix=(a,b,u)=>a+(b-a)*u;
function buildingPalette(b){
  const d=clamp((b.z-180)/1000,0,1)*.72,t=b.shade*8;
  const material=b.style===2?[21,36,46]:b.style===1?[24,35,41]:b.style===3?[30,33,35]:[24,31,35];
  const v=material.map((n,i)=>mix(n+t,[67,80,85][i],d));
  const color=(r,g,b)=>rgb(v[0]+r,v[1]+g,v[2]+b);
  return {front:color(0,0,0),frontEnd:color(-7,-5,-3),side:color(-10,-9,-7),roof:color(4,5,6),joint:color(8,9,10),dark:color(-10,-9,-8)};
}
function glow(ctx,x,y,r,color,a){
  if(r<=.25||a<=0)return;
  const g=ctx.createRadialGradient(x,y,0,x,y,r);
  g.addColorStop(0,'rgba('+color+','+a+')');g.addColorStop(.32,'rgba('+color+','+(a*.36)+')');g.addColorStop(1,'rgba('+color+',0)');
  rect(ctx,x-r,y-r,2*r,2*r,g);
}
function ambientColor(b,key,energy){
  const f=clamp((b.z-220)/1000,0,1),warm=noise(key,63);
  let light;
  if(b.style===1||b.style===2)light=warm>.76?[169,150,115]:warm>.42?[133,166,174]:[156,176,176];
  else light=warm>.82?[156,163,155]:warm>.32?[189,148,93]:[171,123,79];
  const strength=energy*(1-.46*f);
  return rgb(...light.map((v,i)=>mix([26,34,38][i],v,strength)));
}
function sideWindows(ctx,b,P,palette){
  const side=b.x>0?b.x-b.w/2:b.x+b.w/2,direction=b.x>0?-.017:.017;
  const cols=Math.max(2,Math.floor(b.depth/5)),step=(b.depth-3)/cols;
  for(let row=0;row<b.rows;row++){
    const y=3.3+b.floor*(row+.5),hh=b.floor*.44;
    if((b.style===1||b.style===2)&&row%2===0){
      line(ctx,P(side+direction,y-hh*.7,b.z+.1),P(side+direction,y-hh*.7,b.z+b.depth-.1),palette.dark,.45);
    }
    for(let col=0;col<cols;col++){
      const key=b.id*20000+row*100+col,z=b.z+1.5+(col+.5)*step,ww=step*(b.style===1?.64:.43);
      const on=noise(key,130)<(b.style===2?.22:.12);
      if(!on&&b.layer===0)continue;
      const pts=[P(side+direction,y+hh/2,z-ww/2),P(side+direction,y+hh/2,z+ww/2),P(side+direction,y-hh/2,z+ww/2),P(side+direction,y-hh/2,z-ww/2)];
      poly(ctx,pts,on?ambientColor(b,key,.29+.18*noise(key,131)):'rgba(7,14,20,.26)');
    }
  }
}
function drawBuilding(ctx,b,w,h,activeKeys,masts){
  const P=(x,y,z)=>project([x,y,z],w,h),left=b.x-b.w/2,right=b.x+b.w/2;
  const a=P(left,b.h,b.z),d=P(right,0,b.z),farL=P(left,b.h,b.z+b.depth),farR=P(right,b.h,b.z+b.depth);
  if(Math.max(d.x,farR.x)<-8||Math.min(a.x,farL.x)>w+8||a.y>h||d.y<0)return;
  const palette=buildingPalette(b),bw=d.x-a.x,bh=d.y-a.y;
  // Each volume has a receding face. The viewer is above some roofs and below others.
  const side=b.x>0?left:right;
  poly(ctx,[P(side,b.h,b.z),P(side,b.h,b.z+b.depth),P(side,0,b.z+b.depth),P(side,0,b.z)],palette.side);
  if(Math.abs(b.x/b.z)>.06)sideWindows(ctx,b,P,palette);
  if(b.h<LAMP.eye)poly(ctx,[a,P(right,b.h,b.z),farR,farL],palette.roof);
  rect(ctx,a.x,a.y,bw,bh,gradient(ctx,a.x,a.y,d.x,d.y,[[0,palette.front],[1,palette.frontEnd]]));
  const edge=Math.max(.5,Math.min(2,bw*.018));
  rect(ctx,a.x,a.y,bw,edge,palette.joint);
  rect(ctx,a.x,a.y,edge,bh,palette.joint);
  rect(ctx,d.x-edge,a.y,edge,bh,palette.dark);
  // Material streaks and neighbouring light reflections follow the facade, never screen-space cards.
  if(b.style===2){
    for(let j=0;j<3;j++){
      const x=a.x+bw*(.09+j*.29+noise(b.id,j+140)*.10),sw=bw*(.045+.045*noise(b.id,j+147));
      rect(ctx,x,a.y+edge,sw,bh-edge,gradient(ctx,x,a.y,x+sw,a.y+bh,[[0,'rgba(132,167,191,.075)'],[.48,'rgba(101,146,171,.02)'],[1,'rgba(127,150,159,.06)']]));
    }
    // A faint illuminated facade edge, like neighbouring glass reflecting the district.
    rect(ctx,a.x+bw*.68,a.y+edge,bw*.16,bh*.98,gradient(ctx,a.x+bw*.68,a.y,a.x+bw*.84,a.y+bh,[[0,'rgba(116,147,164,0)'],[.57,'rgba(115,147,169,.07)'],[1,'rgba(116,147,164,0)']]));
  }else if(b.style===0||b.style===3){
    for(let row=2;row<b.rows;row+=3){const y=P(b.x,3.3+b.floor*row,b.z).y;rect(ctx,a.x+edge,y,bw-edge*2,.7,'rgba(145,143,129,.07)')}
  }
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
    const office=b.style===1||b.style===2,band=office&&noise(b.id*100+q.row,62)>.72;
    const occupied=noise(b.id*100+q.row,134)>(office?.30:.05);
    const on=occupied&&noise(key,61)<(band?.79:office?.20:.23);
    if(on){
      const energy=(.37+.36*noise(key,64))*(.76+.24*near);
      const shade=noise(key,139);
      const heightFraction=!office&&shade>.78?.64:1;
      const widthFraction=!office&&shade<.18?.62:1;
      const lx=r.x+(1-widthFraction)*r.w/2,ly=r.y+(1-heightFraction)*r.h;
      if(r.w>3&&energy>.55)glow(ctx,r.cx,r.cy,Math.max(r.w,r.h)*.92,'156,139,106',.045*near);
      rect(ctx,lx,ly,r.w*widthFraction,r.h*heightFraction,ambientColor(b,key,energy));
      if(r.w>3.5&&office)rect(ctx,r.cx-.21,r.y,.42,r.h,'rgba(12,22,29,.66)');
      if(r.w>4&&!office&&shade>.48)rect(ctx,r.x+r.w*.68,r.y,r.w*.32,r.h,'rgba(17,27,31,.33)');
    }else rect(ctx,r.x,r.y,r.w,r.h,near>.35?'rgba(6,14,21,.30)':'rgba(9,17,24,.17)');
  }
  // A handful of low-energy facade accents and entrance recesses. Never text or advertisements.
  if(b.layer>=1&&b.accent>.75){
    const wx=bw*.12,y=P(b.x,Math.min(b.h-3,3.8),b.z).y;
    rect(ctx,a.x+bw*.17,y,wx,Math.min(d.y-y,bw*.065),ambientColor(b,b.id*20000+81,.70));
    if(b.style===2){
      const x=d.x-bw*.075,top=a.y+bh*.10,hh=bh*.31;
      rect(ctx,x,top,Math.max(.5,bw*.009),hh,gradient(ctx,x,top,x,top+hh,[[0,'rgba(175,183,181,0)'],[.15,'rgba(175,183,181,.20)'],[.75,'rgba(175,183,181,.16)'],[1,'rgba(175,183,181,0)']]));
    }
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
  if(b.h<LAMP.eye&&b.roof>.36){
    const roofX=b.x-b.w*.25,roofZ=b.z+b.depth*.57;
    const roofP=[P(roofX,b.h+.8,roofZ),P(roofX+b.w*.17,b.h+.8,roofZ),P(roofX+b.w*.17,b.h+.8,roofZ+b.depth*.2),P(roofX,b.h+.8,roofZ+b.depth*.2)];
    poly(ctx,roofP,palette.dark);
    if(b.accent>.6)line(ctx,P(left,b.h+.55,b.z+.5),P(right,b.h+.55,b.z+.5),palette.joint,.9);
  }
  if(masts.has(b.id)||b.roof>.88&&b.h>95){
    const p=mastFor(b),tip=P(p.x,p.y,p.z),base=P(p.x,p.baseY,p.z);
    line(ctx,tip,base,palette.joint,.7);
    if(b.z<600)line(ctx,P(p.x-1.2,p.y-2.1,p.z),P(p.x+1.2,p.y-2.1,p.z),palette.joint,.55);
  }

}
function ground(ctx,w,h,lightscape){
  const P=(x,y,z)=>project([x,y,z],w,h),y=h*LAMP.horizon;
  rect(ctx,0,y,w,h-y,gradient(ctx,0,y,0,h,[[0,'#26363D'],[.38,'#172930'],[1,'#101D25']]));
  // Roads lie on the ground plane. Their vanishing direction provides depth even
  // where the city forms uninterrupted blocks; nothing on them moves.
  for(const z of ROAD_Z){
    poly(ctx,[P(-1200,0,z-3),P(1200,0,z-3),P(1200,0,z+3),P(-1200,0,z+3)],'rgba(8,16,20,.34)');
    line(ctx,P(-1200,0,z+3.5),P(1200,0,z+3.5),'rgba(91,102,91,.17)',.7);
  }
  for(const x of ROAD_X){
    poly(ctx,[P(x-3,0,165),P(x+3,0,165),P(x+3,0,1160),P(x-3,0,1160)],'rgba(8,16,20,.25)');
    line(ctx,P(x+4,0,165),P(x+4,0,1160),'rgba(89,104,99,.12)',.65);
  }
  // Warm, stationary street lamps and small ground pools reveal the road network.
  for(const l of lightscape.streetLights){
    const p=P(l.x,l.y,l.z),base=P(l.x,0,l.z),r=clamp(h/l.z*1.65,1.1,7.0),a=.13+(1-l.z/1300)*.12;
    if(p.x<-12||p.x>w+12||p.y>h)continue;
    glow(ctx,base.x,base.y,r*1.55,'172,131,76',a*.56);
    line(ctx,base,p,'rgba(89,94,87,.37)',.65);
    glow(ctx,p.x,p.y,r,'232,178,100',a*.66);
    rect(ctx,p.x-.55,p.y-.45,1.1,.9,'rgba(208,172,109,.70)');
  }
}
function drawCity(ctx,world,lightscape,w,h){
  sky(ctx,w,h);ground(ctx,w,h,lightscape);
  const activeKeys=lightscape.reserved,masts=new Set(lightscape.beacons.map(p=>p.building));
  for(const layer of [0,1,2,3]){
    for(const b of world.buildings.filter(b=>b.layer===layer).sort((a,b)=>b.z-a.z))drawBuilding(ctx,b,w,h,activeKeys,masts);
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
    g.addColorStop(0,'rgba(222,185,121,'+(mix*.30)+')');g.addColorStop(1,'rgba(222,185,121,0)');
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
function drawAmbient(ctx,ambient,w,h){
  if(!ambient)return;
  for(const floor of ambient.office){
    if(floor.level<.02)continue;
    for(const q of floor.windows){
      const r=windowRect(q,w,h),d=clamp(1-(q.z-220)/800,.42,1);
      const v=(.73+.27*noise(q.building*10000+q.col+q.row*100,152))*floor.level*d;
      const tone=floor.warm>.5?rgb(29+112*v,38+101*v,43+74*v):rgb(23+87*v,37+115*v,45+124*v);
      rect(ctx,r.x,r.y,r.w,r.h,tone);
      if(r.w>3.5)rect(ctx,r.cx-.2,r.y,.4,r.h,'rgba(11,23,30,.62)');
    }
  }
  for(const q of ambient.residential){
    const v=Math.max(q.ceiling*.78,q.desk*.58),r=windowRect(q,w,h);if(v<.02)continue;
    const k=v*clamp(1-(q.z-220)/720,.35,1);
    rect(ctx,r.x,r.y,r.w,r.h,rgb(32+103*k,34+(88-18*q.warm)*k,37+(51-15*q.warm)*k));
  }
  for(const t of ambient.traffic){
    if(!t.visible)continue;
    const z=t.z,p=project([t.x,t.y,z],w,h),distance=clamp(h/z*.36,.55,1.4),level=t.level;
    // Vehicle lights stay on the road plane. The far transits are legible only as lights, not cars.
    glow(ctx,p.x,p.y,Math.max(2.2,distance*2.1),'227,189,119',level*.12);
    if(t.axis==='z'){
      const toward=t.reverse,color=toward?'rgba(229,218,179,':'rgba(219,90,71,';
      const a=project([t.x-.64,t.y,z],w,h),b=project([t.x+.64,t.y,z],w,h);
      rect(ctx,a.x-distance*.43,a.y-distance*.33,distance*.86,distance*.66,color+(level*.84)+')');
      rect(ctx,b.x-distance*.43,b.y-distance*.33,distance*.86,distance*.66,color+(level*.84)+')');
    }else{
      const a=project([t.x+(t.reverse?-1.3:1.3),t.y,z],w,h),b=project([t.x+(t.reverse?1.3:-1.3),t.y,z],w,h);
      rect(ctx,a.x-distance*.48,a.y-distance*.35,distance*.96,distance*.7,'rgba(235,224,191,'+(level*.85)+')');
      rect(ctx,b.x-distance*.42,b.y-distance*.32,distance*.84,distance*.64,'rgba(209,75,62,'+(level*.72)+')');
    }
  }
  for(const b of ambient.beacons){
    const p=project([b.x,b.y,b.z],w,h),level=b.level,dd=clamp(1-(b.z-240)/1900,.65,1),r=clamp(h/850*b.size, .76,1.3);
    if(p.x<-8||p.x>w+8||p.y<0||p.y>h)continue;
    glow(ctx,p.x,p.y,r*(3.5+dd*2.5),'241,60,46',level*dd*.50);
    ctx.fillStyle='rgba(250,91,75,'+(level*dd*.94)+')';ctx.beginPath();ctx.arc(p.x,p.y,r*1.12,0,Math.PI*2);ctx.fill();
  }
}
function foreground(ctx,w,h){
  const P=(x,y,z)=>project([x,y,z],w,h);
  const a=P(-.82,LAMP.eye-.35,1),b=P(.92,LAMP.eye-.35,1),y=a.y;
  // Near-field evidence is deliberately a narrow, unlit sill, never a thick frame around a picture.
  poly(ctx,[{x:0,y},{x:w,y},{x:w,y:h},{x:0,y:h}],gradient(ctx,0,y,0,h,[[0,'#242E2E'],[.045,'#222B2B'],[.23,'#161F21'],[1,'#10191D']]));
  line(ctx,{x:0,y},{x:w,y},'rgba(111,123,117,.37)',.9);
  if(a.x>0){rect(ctx,0,0,a.x,h,'#10191D');rect(ctx,a.x-2,0,2,h,'#283332')}
  if(b.x<w){rect(ctx,b.x,0,w-b.x,h,'#10191D');rect(ctx,b.x,0,2,h,'#283332')}
  // A weak double reflection of the dark window frame, not an overlay UI.
  const reflection=gradient(ctx,w*.08,0,w*.23,h*.74,[[0,'rgba(137,161,166,0)'],[.5,'rgba(137,161,166,.022)'],[1,'rgba(137,161,166,0)']]);
  poly(ctx,[{x:w*.06,y:0},{x:w*.079,y:0},{x:w*.31,y:y},{x:w*.287,y:y}],reflection);
  const rim=ctx.createRadialGradient(w*.5,h*.49,h*.15,w*.5,h*.49,Math.hypot(w,h)*.67);
  rim.addColorStop(0,'rgba(6,12,16,0)');rim.addColorStop(1,'rgba(6,12,16,.27)');rect(ctx,0,0,w,h,rim);
}
export function createLampRenderer(canvas,world,lightscape){
  const ctx=canvas.getContext('2d',{alpha:false}),back=canvas.ownerDocument.createElement('canvas'),bg=back.getContext('2d',{alpha:false});
  let width=0,height=0,scale=1;
  function resize(w,h){
    if(w===width&&h===height)return;
    width=w;height=h;scale=Math.min(devicePixelRatio||1,2,Math.sqrt(1600000/(w*h)));
    canvas.width=back.width=Math.max(1,Math.round(w*scale));canvas.height=back.height=Math.max(1,Math.round(h*scale));
    bg.setTransform(scale,0,0,scale,0,0);drawCity(bg,world,lightscape,w,h);
  }
  function draw(w,h,states,ambient){
    if(!w||!h)return;resize(w,h);ctx.setTransform(1,0,0,1,0,0);ctx.drawImage(back,0,0);
    ctx.setTransform(scale,0,0,scale,0,0);
    drawAmbient(ctx,ambient,w,h);
    for(const room of world.rooms){const r=windowRect(room,w,h);if(r.x+r.w>=0&&r.x<=w&&r.y+r.h>=0&&r.y<=h)drawWindow(ctx,room,r,states.get(room.id))}
    foreground(ctx,w,h);
  }
  return {draw,dispose(){back.width=back.height=1;canvas.width=canvas.height=1}};
}
