// 歩成: the mass not yet dug, and the rooms dug out of it. No outline is drawn: a room is seen by
// the light on its floor, the shade along its walls and the light that leaks into the mass.
import {SIDES,doorPoint} from './model.js?v=maze2';

export const CORRIDOR=30,OPEN=40,SCAR=17;
export const PALETTES=Object.freeze({
  dark:{mass:[14,23,19],grain:[34,48,40],floor:[20,31,26],light:[238,231,208],shade:'rgba(6,12,9,.62)',halo:.26,ink:'#18201b',pale:'rgba(232,228,208,.86)',door:'#eee7d0',scar:'#63736a'},
  light:{mass:[160,174,158],grain:[142,157,141],floor:[178,190,174],light:[247,246,238],shade:'rgba(70,97,76,.34)',halo:.5,ink:'#263d30',pale:'rgba(38,61,48,.78)',door:'#192822',scar:'#5d7262'}
});
// How lit a room is: the room one stands in, then less with every step since.
export function lit(age){
  if(age<=0)return 1;
  if(age<1)return 1-.4*age;
  return Math.max(.2,.6*.72**(age-1));
}
const mix=(a,b,t)=>'rgb('+a.map((v,i)=>Math.round(v+(b[i]-v)*t)).join(',')+')';
export const ease=(a,b,x)=>{const t=Math.min(1,Math.max(0,(x-a)/(b-a)));return t*t*(3-2*t)};

// The mass is one tile of grain, made once for each face.
export function createGrain(doc,palette,seed=3){
  const size=512,tile=doc.createElement('canvas');tile.width=tile.height=size;
  const ctx=tile.getContext('2d'),image=ctx.createImageData(size,size);let s=seed>>>0||1;
  const rand=()=>{s^=s<<13;s>>>=0;s^=s>>>17;s^=s<<5;s>>>=0;return s/4294967296};
  // Coarse and fine together, wrapped so the tile repeats without a seam.
  const coarse=Array.from({length:256},rand),at=(x,y)=>coarse[(y&15)*16+(x&15)],wide=Array.from({length:16},rand),far=(x,y)=>wide[(y&3)*4+(x&3)];
  const blend=(f,u,v)=>{const x0=Math.floor(u),y0=Math.floor(v),fx=u-x0,fy=v-y0,sx=fx*fx*(3-2*fx),sy=fy*fy*(3-2*fy);return (f(x0,y0)*(1-sx)+f(x0+1,y0)*sx)*(1-sy)+(f(x0,y0+1)*(1-sx)+f(x0+1,y0+1)*sx)*sy};
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const t=Math.min(1,Math.max(0,.2+blend(at,x/32,y/32)*.3+blend(far,x/128,y/128)*.3+(rand()-.5)*.2)),i=(y*size+x)*4;
    for(let c=0;c<3;c++)image.data[i+c]=palette.mass[c]+(palette.grain[c]-palette.mass[c])*t;
    image.data[i+3]=255;
  }
  ctx.putImageData(image,0,0);
  return tile;
}

function shapeOf(kind,room,slot,depth){
  if(kind==='room')return {x:room.x-room.w/2,y:room.y-room.h/2,w:room.w,h:room.h,r:8};
  const p=doorPoint(room,slot),half=CORRIDOR/2;
  return p.dx?{x:Math.min(p.x,p.x+p.dx*depth)-1,y:p.y-half,w:depth+2,h:CORRIDOR,r:0}:{x:p.x-half,y:Math.min(p.y,p.y+p.dy*depth)-1,w:CORRIDOR,h:depth+2,r:0};
}
const wayShape=way=>({x:way.box.x0-(way.side%2?0:1),y:way.box.y0-(way.side%2?1:0),w:way.box.x1-way.box.x0+(way.side%2?0:2),h:way.box.y1-way.box.y0+(way.side%2?2:0),r:0});

// One canvas each for what is dug, for what is not, and for the shade; kept with the canvas drawn on.
const layers=new WeakMap();
function layersFor(canvas){
  let set=layers.get(canvas);
  if(!set){const make=()=>canvas.ownerDocument.createElement('canvas');set={dug:make(),mass:make(),shade:make()};layers.set(canvas,set)}
  for(const layer of Object.values(set))if(layer.width!==canvas.width||layer.height!==canvas.height){layer.width=canvas.width;layer.height=canvas.height}
  return set;
}

// view: {width,height,ratio,x,y,z}. light: lit value for each room. stubs: {room,slot,depth,lit}.
// dig: the room being dug, {room:index,way,u,from:{x,y}} — it and its corridor are seen only
// inside a front that spreads from the door.
// Rooms, corridors and doors are one dug space: the floor's light runs from room to room without
// a step, and the shade follows the wall of the whole space, so no line parts a room from its way.
export function drawMaze(ctx,maze,{view,light,stubs,dig=null,palette,grain}){
  const {width,height,ratio,z}=view,X=x=>(x-view.x)*z+width/2,Y=y=>(y-view.y)*z+height/2;
  ctx.setTransform(ratio,0,0,ratio,0,0);
  ctx.fillStyle=ctx.createPattern(grain,'repeat');ctx.fillRect(0,0,width,height);
  const path=(c,s)=>{c.beginPath();if(s.r)c.roundRect(X(s.x),Y(s.y),s.w*z,s.h*z,s.r*z);else c.rect(X(s.x),Y(s.y),s.w*z,s.h*z)};
  const floor=l=>mix(palette.floor,palette.light,l*.94);
  const run=(ax,ay,al,bx,by,bl)=>{const g=ctx.createLinearGradient(X(ax),Y(ay),X(bx),Y(by));g.addColorStop(0,floor(al));g.addColorStop(1,floor(bl));return g};
  const fresh=dig?new Set([dig.room]):new Set(),old=[],young=[];
  maze.ways.forEach(way=>{
    const a=light[way.from],b=light[way.to];
    (dig&&way===dig.way?young:old).push({shape:wayShape(way),lit:Math.min(a,b),fill:run(way.a.x,way.a.y,a,way.b.x,way.b.y,b)});
  });
  for(const stub of stubs){
    const room=maze.rooms[stub.room],p=doorPoint(room,stub.slot),at=light[stub.room];
    (fresh.has(stub.room)?young:old).push({shape:shapeOf('stub',room,stub.slot,stub.depth),lit:stub.lit,fill:run(p.x,p.y,at,p.x+p.dx*Math.max(1,stub.depth),p.y+p.dy*Math.max(1,stub.depth),stub.lit)});
  }
  maze.rooms.forEach((room,i)=>(fresh.has(i)?young:old).push({shape:shapeOf('room',room),lit:light[i],fill:floor(light[i])}));
  let front=null;
  if(dig&&young.length){
    const room=maze.rooms[dig.room],cx=X(dig.from.x),cy=Y(dig.from.y);
    let far=0;for(const dx of [-1,1])for(const dy of [-1,1])far=Math.max(far,Math.hypot(X(room.x+dx*room.w/2)-cx,Y(room.y+dy*room.h/2)-cy));
    const reach=ease(0,.78,dig.u)*(far+40);
    // The front is uneven, as ground gives way unevenly.
    front=c=>{
      c.beginPath();
      for(let i=0;i<=72;i++){
        const a=i/72*Math.PI*2,r=reach*(1+.16*Math.sin(3*a+dig.room)+.09*Math.sin(7*a+2.1*dig.room)+.05*Math.sin(13*a));
        c[i?'lineTo':'moveTo'](cx+Math.cos(a)*r,cy+Math.sin(a)*r);
      }
      c.closePath();c.clip();
    };
  }
  const each=(c,draw)=>{for(const item of old)draw(item);if(front){c.save();front(c);for(const item of young)draw(item);c.restore()}};
  // Light leaking into the mass, then the floors over it.
  each(ctx,item=>{
    ctx.save();ctx.shadowColor='rgba('+palette.light.join(',')+','+(palette.halo*item.lit).toFixed(3)+')';ctx.shadowBlur=30*z*ratio;
    ctx.fillStyle=item.fill;path(ctx,item.shape);ctx.fill();ctx.restore();
  });
  each(ctx,item=>{ctx.fillStyle=item.fill;path(ctx,item.shape);ctx.fill()});
  // Shade along the wall of the whole dug space, falling inward: the wall has a thickness
  // without a line, and there is no wall where a room opens into its way.
  const {dug,mass,shade}=layersFor(ctx.canvas),d=dug.getContext('2d'),m=mass.getContext('2d'),h=shade.getContext('2d'),w=dug.width,t=dug.height;
  d.setTransform(1,0,0,1,0,0);d.clearRect(0,0,w,t);d.setTransform(ratio,0,0,ratio,0,0);d.fillStyle='#000';
  each(d,item=>{path(d,item.shape);d.fill()});
  m.setTransform(1,0,0,1,0,0);m.globalCompositeOperation='source-over';m.fillStyle='#000';m.fillRect(0,0,w,t);m.globalCompositeOperation='destination-out';m.drawImage(dug,0,0);
  h.setTransform(1,0,0,1,0,0);h.globalCompositeOperation='source-over';h.clearRect(0,0,w,t);
  h.save();h.shadowColor=palette.shade;h.shadowBlur=20*z*ratio;h.drawImage(mass,0,0);h.restore();
  h.globalCompositeOperation='destination-in';h.drawImage(dug,0,0);
  ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.drawImage(shade,0,0);ctx.restore();
  // Grain over the floors too, so they are of the same ground.
  ctx.save();ctx.globalAlpha=palette===PALETTES.dark?.16:.1;ctx.globalCompositeOperation='soft-light';ctx.fillStyle=ctx.createPattern(grain,'repeat');ctx.fillRect(0,0,width,height);ctx.restore();
  return {X,Y};
}
