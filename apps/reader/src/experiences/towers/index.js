// 塔 (prototype): the words this library named, as stepped towers along a void (DESIGN.md, 塔).
// The model finds the words and places the towers; this module draws them and moves the viewer.
// Nothing moves until a tower is chosen. Walls have no drawn line: a pier is a lighter and a
// darker band, and the mist is a colour laid over each wall by its height and distance.
import {sourceURL} from '../../data/articles.js?v=r04c1';
import {frameScheduler} from '../../runtime/animation/frames.js?v=r04e2a';
import {cityLayout,viewOf,nearPose,mist,rng,namedOn,usedSince,headline} from './model.js?v=towers3';
import {attachFullscreen} from '../../runtime/fullscreen/view.js?v=full1';

// vivia greens. The lit room is cream; gold is kept for candidates and is not used.
const FOREST=[25,40,34],PANEL=[38,61,48],MOSS=[70,97,76],SAGE=[132,152,137],FOG=[221,229,216],IVORY=[248,241,224];
const SKY=[84,110,96],DEPTH=[176,193,180],NEAR=10,FLOOR=-1700;
const css3=c=>'rgb('+(c[0]|0)+','+(c[1]|0)+','+(c[2]|0)+')';
const mix=(a,b,k)=>[a[0]+(b[0]-a[0])*k,a[1]+(b[1]-a[1])*k,a[2]+(b[2]-a[2])*k];
const times=(c,f)=>[Math.min(255,c[0]*f),Math.min(255,c[1]*f),Math.min(255,c[2]*f)];
const ease=t=>{t=Math.max(0,Math.min(1,t));return t*t*t*(t*(6*t-15)+10)};
const INFO='<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M12 11v5.5"/><circle cx="12" cy="7.8" r=".6" fill="currentColor"/></svg>';
const CLOSE='<svg viewBox="0 0 14 14" aria-hidden="true"><path d="M2 2l10 10M12 2L2 12"/></svg>';

// Draws the city for one standing place. state: {cam:{x,y,z}, chosen, back (how far the other
// towers have drawn back: 1 as built, 0 gone), light (0..1, the light on the chosen front)}.
// Returns, nearest last, the faces of each tower that can be touched and where its name is.
function drawCity(g,view,layout,words,state,serif){
  const {W,H,F,CX,CY}=view,{cam}=state;
  // The sky at a screen height: deep above, pale at eye level, a little darker in the void.
  const sky=sy=>{const d=(sy-CY)/H;return d<0?mix(SKY,FOG,Math.exp(-((d/.42)**2))):mix(DEPTH,FOG,Math.exp(-((d/.5)**2)))};
  const air=g.createLinearGradient(0,0,0,H);
  for(let i=0;i<=12;i++)air.addColorStop(i/12,css3(sky(H*i/12)));
  g.fillStyle=air;g.fillRect(0,0,W,H);
  const px=(x,z)=>CX+F*x/z,py=(y,z)=>CY-F*y/z;
  // The other towers draw back into the mist; the one a corridor joins to the chosen word stays in sight.
  const joined=new Set(layout.corridors.filter(c=>c.pair.includes(state.chosen)).flatMap(c=>c.pair));
  // A tower the viewer has walked up beside is not drawn: nobody stands inside a wall.
  const mine=state.chosen===null?null:layout.towers[state.chosen],walked=mine?Math.max(0,Math.min(1,cam.z/Math.max(1,mine.z0-230)*1.5)):0;
  // Nor is a tower that stands between the viewer and the chosen word, once the viewer walks to it.
  const passed=t=>t.index===state.chosen?1:Math.max(0,Math.min(1,(t.z0-cam.z-30)/140))*(mine&&t.z0<mine.z0&&!joined.has(t.index)?1-walked:1);
  const drawnBack=t=>(state.chosen===null||t.index===state.chosen?1:joined.has(t.index)?Math.max(state.back,.82):state.back)*passed(t);
  // One flat face with vertical sides, filled with its tone going into the mist by height.
  function face(xa,za,xb,zb,top,bottom,tone,keep){
    za=Math.max(za,NEAR);zb=Math.max(zb,NEAR);
    const ax=px(xa,za),bx=px(xb,zb);
    if(Math.max(ax,bx)<0||Math.min(ax,bx)>W)return null;
    const at=py(top,za),ab=py(bottom,za),bt=py(top,zb),bb=py(bottom,zb);
    const from=Math.max(-4,Math.min(at,bt)),to=Math.min(H+4,Math.max(ab,bb));
    if(to<=from)return null;
    const z=(za+zb)/2,fill=g.createLinearGradient(0,from,0,to);
    for(let i=0;i<=6;i++){
      const sy=from+(to-from)*i/6,y=(CY-sy)*z/F+cam.y,k=1-(1-mist(y,z))*keep;
      fill.addColorStop(i/6,css3(mix(tone,sky(Math.max(0,Math.min(H,sy))),k)));
    }
    g.fillStyle=fill;g.beginPath();g.moveTo(ax,at);g.lineTo(bx,bt);g.lineTo(bx,bb);g.lineTo(ax,ab);g.closePath();g.fill();
    return [[ax,at],[bx,bt],[bx,bb],[ax,ab]];
  }
  // A wall: the whole face, then the piers as bands of tone. Far walls keep only the face.
  function wall(xa,za,xb,zb,top,bottom,tone,keep,seed=1){
    if(Math.max(za,zb)<NEAR||(za===zb&&za<NEAR))return null;
    bottom=Math.max(bottom,FLOOR-cam.y);
    const at=(u0,u1,f)=>face(xa+(xb-xa)*u0,za+(zb-za)*u0,xa+(xb-xa)*u1,za+(zb-za)*u1,top,bottom,f===1?tone:times(tone,f),keep);
    const z=(Math.max(za,NEAR)+Math.max(zb,NEAR))/2;
    let outline=null;
    if(za===zb)outline=at(0,1,1);
    else{   // a wall running away from the viewer is laid in pieces, each with its own distance
      const pieces=Math.max(2,Math.min(14,Math.round(Math.abs(px(xa,Math.max(za,NEAR))-px(xb,Math.max(zb,NEAR)))/10)));
      for(let i=0;i<pieces;i++){const part=at(i/pieces,(i+1)/pieces+(i<pieces-1?.004:0),1);if(part&&!outline)outline=part}
      outline=[[px(xa,Math.max(za,NEAR)),py(top,Math.max(za,NEAR))],[px(xb,Math.max(zb,NEAR)),py(top,Math.max(zb,NEAR))],[px(xb,Math.max(zb,NEAR)),py(bottom,Math.max(zb,NEAR))],[px(xa,Math.max(za,NEAR)),py(bottom,Math.max(za,NEAR))]];
    }
    const strength=Math.max(0,Math.min(1,(1300-z)/800));
    if(strength>.02){
      // Piers of uneven width and depth: a wall built by hand over a long time, not a ruled pattern.
      const random=rng(seed),length=Math.hypot(xb-xa,zb-za),corner=.1+.06*random(),inner=1-2*corner;
      const count=Math.max(1,Math.floor(length*inner/(12+9*random()))),widths=Array.from({length:count},()=>.55+1.2*random()),sum=widths.reduce((a,b)=>a+b,0);
      const f=k=>1+(k-1)*strength;
      at(0,.012,f(1.2));at(corner-.02,corner,f(.8));at(1-corner,1-corner+.012,f(1.2));
      let u=corner;
      widths.forEach((w,i)=>{
        const bay=w/sum*inner,deep=random(),open=.48+.26*random();
        if(deep>.16){at(u,u+bay*open,f(.6+.24*deep));at(u+bay*open,u+bay*(open+.05),f(1.12+.12*random()))}
        if(i<count-1&&random()<.7)at(u+bay*.93,u+bay,f(.8));
        u+=bay;
      });
    }
    return outline;
  }
  // Long standing: rain has run down from the top of each step. Near walls only.
  function weather(xa,za,xb,zb,top,seed,keep){
    if(Math.min(za,zb)<NEAR)return;
    const z=(za+zb)/2,length=Math.hypot(xb-xa,zb-za);
    const point=(u,y)=>{const zu=za+(zb-za)*u;return [px(xa+(xb-xa)*u,zu),py(y,zu)]};
    const quad=(u0,u1,y0,y1)=>{const a=point(u0,y0),b=point(u1,y0),c=point(u1,y1),d=point(u0,y1);g.beginPath();g.moveTo(a[0],a[1]);g.lineTo(b[0],b[1]);g.lineTo(c[0],c[1]);g.lineTo(d[0],d[1]);g.closePath();g.fill();return [a,b,c,d]};
    // Under the edge of each step the wall is in shadow, and the edge itself catches the sky.
    const clear=(1-mist(top+cam.y,z))*keep;
    if(clear>.04){
      const a=point(0,top),b=point(1,top),c=point(.5,top-26);
      if(Math.max(a[0],b[0])>0&&Math.min(a[0],b[0])<W&&c[1]>0&&Math.min(a[1],b[1])<H){
        const shade=g.createLinearGradient(0,Math.min(a[1],b[1]),0,c[1]);
        shade.addColorStop(0,'rgba(12,22,18,'+(.34*clear).toFixed(3)+')');shade.addColorStop(1,'rgba(12,22,18,0)');
        g.fillStyle=shade;quad(0,1,top,top-26);
        g.fillStyle='rgba(206,218,204,'+(.2*clear).toFixed(3)+')';quad(0,1,top,top-1.6);
      }
    }
    const near=Math.max(0,Math.min(1,(620-z)/260))*keep;
    if(near<.03)return;
    const random=rng(seed),close=Math.max(0,Math.min(1,(380-z)/150))*keep;
    // Stone by stone: each block a little lighter or darker than its neighbours.
    const course=8,scale=F/z;
    for(let row=0;close>.03&&row<46;row++){
      const y=top-row*course,sy=py(y,z);
      if(sy>H+course*scale)break;
      let u=-random()*14/length;
      while(u<1){
        const next=u+(9+12*random())/length,tone=random()-.5;
        if(sy>-course*scale&&Math.abs(tone)>.12){
          g.fillStyle=(tone>0?'rgba(214,226,210,':'rgba(10,20,16,')+(Math.abs(tone)*.075*close).toFixed(3)+')';
          quad(Math.max(0,u),Math.min(1,next),y,y-course);
        }
        u=next;
      }
    }
    // Pieces have come off the edge of a step.
    for(let i=0,count=close>.03?Math.floor(length/30):0;i<count;i++){
      const u=random(),wide=(1.2+2.4*random())/length,drop=.8+1.6*random();
      g.fillStyle='rgba(10,20,16,'+(.3*close).toFixed(3)+')';
      const a=point(u,top),b=point(Math.min(1,u+wide),top),c=point(Math.min(1,u+wide*.6),top-drop);
      g.beginPath();g.moveTo(a[0],a[1]);g.lineTo(b[0],b[1]);g.lineTo(c[0],c[1]);g.closePath();g.fill();
    }
    for(let i=0,count=Math.floor(length/9);i<count;i++){
      const u=random(),wide=(.5+1.1*random())/length,run=30+120*random(),dark=(.06+.1*random())*near;
      const x0=px(xa+(xb-xa)*u,za+(zb-za)*u),x1=px(xa+(xb-xa)*Math.min(1,u+wide),za+(zb-za)*Math.min(1,u+wide)),zu=za+(zb-za)*u;
      const y0=py(top,zu),y1=py(top-run,zu);
      if(y1<0||y0>H||Math.max(x0,x1)<0||Math.min(x0,x1)>W)continue;
      const fall=g.createLinearGradient(0,y0,0,y1);
      fall.addColorStop(0,'rgba(14,24,20,'+dark+')');fall.addColorStop(1,'rgba(14,24,20,0)');
      g.fillStyle=fall;g.fillRect(Math.min(x0,x1),y0,Math.max(.6,Math.abs(x1-x0)),y1-y0);
    }
  }
  function ledge(x0,x1,z0,z1,y,keep){
    if(z1<NEAR)return;
    z0=Math.max(z0,NEAR);
    const z=(z0+z1)/2,k=1-(1-mist(y+cam.y,z))*keep;
    g.fillStyle=css3(mix(times(SAGE,.95),sky(Math.max(0,Math.min(H,py(y,z)))),k));
    g.beginPath();g.moveTo(px(x0,z0),py(y,z0));g.lineTo(px(x1,z0),py(y,z0));g.lineTo(px(x1,z1),py(y,z1));g.lineTo(px(x0,z1),py(y,z1));g.closePath();g.fill();
  }
  // The name, cut into the front of the shaft from its top down. It can be read from near.
  function name(tower,word,x0,x1,z,top,keep){
    if(z<NEAR)return null;
    const width=x1-x0,letters=[...word.term].filter(letter=>letter.trim());
    const size=Math.min(width*.115,(top+300)/Math.max(1,letters.length)*.8)*F/z;
    const x=px((x0+x1)/2,z),y0=py(top-16,z),spot={x,y:y0+Math.min(letters.length*size*1.12,H*.5)/2,size};
    if(size<7||x<-size||x>W+size)return spot;
    const mine=tower.index===state.chosen,light=mine?state.light:.3;
    if(mine&&light>.31){   // the light comes round to the front
      const lit=g.createLinearGradient(0,py(top,z),0,py(top-480,z));
      lit.addColorStop(0,'rgba(176,196,178,'+.24*(light-.3)/.7+')');lit.addColorStop(1,'rgba(176,196,178,0)');
      g.fillStyle=lit;g.fillRect(px(x0,z),py(top,z),px(x1,z)-px(x0,z),py(top-480,z)-py(top,z));
    }
    const base=times(PANEL,.92*tower.tone),clear=(1-mist(top-40+cam.y,z))*keep,cut=Math.max(.6,size*(.012+.03*light));
    g.font='500 '+(size*.86).toFixed(2)+'px '+serif;g.textAlign='center';g.textBaseline='top';
    let y=y0;
    for(const letter of letters){
      if(y>-size&&y<H+size){
        g.fillStyle='rgba('+times(base,1.6).map(Math.round).join(',')+','+(.78*clear*(.2+.8*light)).toFixed(3)+')';g.fillText(letter,x+cut,y+cut);
        g.fillStyle='rgba('+times(base,.5).map(Math.round).join(',')+','+(.82*clear*(.2+.8*light)).toFixed(3)+')';g.fillText(letter,x-cut,y-cut);
        g.fillStyle='rgba('+times(base,.6).map(Math.round).join(',')+','+(.94*clear*(.15+.85*light)).toFixed(3)+')';g.fillText(letter,x,y);
      }
      y+=size*1.12;
    }
    return spot;
  }
  // One lit room for each later page that used the word, on the wall that faces the void:
  // two tall windows side by side, and their light on the air.
  function rooms(tower,word,top,keep){
    const count=word.uses.length;if(!count)return;
    // A tall, narrow stage sees the wall toward the void almost edge-on. There the rooms are on the
    // front of the shaft, in one column on its void side, beside the name.
    if(view.tall){
      const x0=tower.x0-cam.x,x1=tower.x1-cam.x,z=tower.z0-cam.z,w=x1-x0;
      if(z<NEAR)return;
      const lit=tower.index===state.chosen||joined.has(tower.index),middle=tower.side<0?x1-w*.2:x0+w*.2,half=w*.105;
      const box=(xa,xb,ya,yb)=>g.fillRect(px(xa,z),py(ya,z),px(xb,z)-px(xa,z),py(yb,z)-py(ya,z));
      for(let i=0;i<count;i++){
        const yc=top-30-half-i*half*2.55,k=1-(1-mist(yc+cam.y,z))*keep;if(k>.94)continue;
        const on=lit&&i===count-1?state.lit:1,here=sky(Math.max(0,Math.min(H,py(yc,z)))),dark=times(FOREST,.62);
        g.fillStyle=css3(mix(dark,here,k));box(middle-w*.125,middle+w*.125,yc+half*1.14,yc-half*1.1);
        g.fillStyle=css3(mix(times(SAGE,1.02),here,k));box(middle-w*.14,middle+w*.14,yc-half*1.1,yc-half*1.22);
        for(const pane of [-1,1]){
          const xa=middle+pane*w*.06-w*.045;
          g.fillStyle=css3(mix(mix(dark,IVORY,on),here,k));box(xa,xa+w*.09,yc+half,yc-half*.3);
          g.fillStyle=css3(mix(mix(dark,times(IVORY,.84),on),here,k));box(xa,xa+w*.09,yc-half*.3,yc-half);
        }
      }
      return;
    }
    const x=tower.side<0?tower.x1-cam.x:tower.x0-cam.x,za=tower.z0-cam.z,deep=tower.z1-tower.z0;
    if(za<NEAR||(tower.side<0?x>0:x<0))return;
    const random=rng(tower.seed),slots=[];
    for(let row=0;slots.length<count;row++)slots.push([0,row],[1,row]);
    for(let i=slots.length-1;i>0&&slots.length>count;i--){const j=Math.floor(random()*(i+1));[slots[i],slots[j]]=[slots[j],slots[i]]}
    // The room of the newest page lights last, when the viewer has walked up to the word.
    const arriving=tower.index===state.chosen||joined.has(tower.index);
    slots.slice(0,count).forEach(([column,row],i)=>{
      const middle=column?.7:.3,half=deep*.2,yc=top-36-half-row*half*2.9-(column?half*.9:0);
      const k=1-(1-mist(yc+cam.y,za+deep*middle))*keep;if(k>.94)return;
      const on=arriving&&i===count-1?state.lit:1,here=sky(Math.max(0,Math.min(H,py(yc,za+deep*middle))));
      const quad=(u0,u1,a,b)=>{const z0=za+deep*u0,z1=za+deep*u1;g.beginPath();g.moveTo(px(x,z0),py(a,z0));g.lineTo(px(x,z1),py(a,z1));g.lineTo(px(x,z1),py(b,z1));g.lineTo(px(x,z0),py(b,z0));g.closePath();g.fill()};
      // The opening cut into the wall, its lintel in shadow and its sill catching light.
      const dark=times(FOREST,.62);
      g.fillStyle=css3(mix(dark,here,k));quad(middle-.142,middle+.142,yc+half*1.14,yc-half*1.1);
      g.fillStyle=css3(mix(times(SAGE,1.02),here,k));quad(middle-.16,middle+.16,yc-half*1.1,yc-half*1.22);
      for(const pane of [-1,1]){
        const u0=middle+pane*.068-.052,u1=u0+.104;
        g.fillStyle=css3(mix(mix(dark,IVORY,on),here,k));quad(u0,u1,yc+half,yc-half*.3);
        g.fillStyle=css3(mix(mix(dark,times(IVORY,.84),on),here,k));quad(u0,u1,yc-half*.3,yc-half);
      }
      if(on<.02)return;
      const zc=za+deep*middle,cx=px(x,zc),cy=py(yc,zc),radius=half*F/zc*1.7;
      const halo=g.createRadialGradient(cx,cy,0,cx,cy,radius);
      halo.addColorStop(0,'rgba(248,241,224,'+(.13*on*(1-k)).toFixed(3)+')');halo.addColorStop(1,'rgba(248,241,224,0)');
      g.globalCompositeOperation='lighter';g.fillStyle=halo;g.fillRect(cx-radius,cy-radius,radius*2,radius*2);g.globalCompositeOperation='source-over';
    });
  }
  function tower(t){
    const keep=drawnBack(t);
    if(keep<.02||t.z1-cam.z<NEAR)return null;
    const word=words[t.index],faces=[];let spot=null;
    const step=(k,x0,x1,z0,z1,base)=>{
      const top=t.shape[k][0]-cam.y;
      if(top<0)ledge(x0,x1,z0,z1,top,keep);
      if(k+1<t.shape.length){const inset=t.shape[k+1][1],w=x1-x0,d=z1-z0;step(k+1,x0+w*inset,x1-w*inset,z0+d*inset,z1-d*inset,top)}
      const seed=t.seed+k*7;
      if(x0>0){const f=wall(x0,z1,x0,z0,top,base,times(MOSS,1.06*t.tone),keep,seed+11);if(f)faces.push(f);weather(x0,z1,x0,z0,top,seed+1,keep)}
      if(x1<0){const f=wall(x1,z0,x1,z1,top,base,times(FOREST,1.05*t.tone),keep,seed+12);if(f)faces.push(f);weather(x1,z0,x1,z1,top,seed+2,keep)}
      if(z0>=NEAR){const f=wall(x0,z0,x1,z0,top,base,times(PANEL,.92*t.tone),keep,seed+13);if(f)faces.push(f);weather(x0,z0,x1,z0,top,seed+3,keep)}
      if(k===0){spot=name(t,word,x0,x1,z0,top,keep);rooms(t,word,top,keep)}
    };
    step(0,t.x0-cam.x,t.x1-cam.x,t.z0-cam.z,t.z1-cam.z,-Infinity);
    return {index:t.index,faces,spot};
  }
  // The corridor: a deck with depth, stepped brackets at both ends, a rail lit from above.
  function corridor(c){
    const keep=state.chosen===null||c.pair.includes(state.chosen)?1:state.back;
    const xa=c.x0-cam.x,xb=c.x1-cam.x,za=c.z0-cam.z,zb=c.z1-cam.z,y=c.y-cam.y;
    if(keep<.02||Math.min(za,zb)<NEAR+5)return;
    const part=(u0,u1,top,bottom,tone)=>face(xa+(xb-xa)*u0,za+(zb-za)*u0,xa+(xb-xa)*u1,za+(zb-za)*u1,top,bottom,tone,keep);
    if(y>0){   // seen from below
      const z=(za+zb)/2,k=1-(1-mist(y+cam.y,z))*keep;
      g.fillStyle=css3(mix(times(FOREST,.8),sky(Math.max(0,Math.min(H,py(y,z)))),k));
      g.beginPath();g.moveTo(px(xa,za),py(y,za));g.lineTo(px(xb,zb),py(y,zb));g.lineTo(px(xb,zb+22),py(y,zb+22));g.lineTo(px(xa,za+22),py(y,za+22));g.closePath();g.fill();
    }
    [[.16,12],[.105,24],[.05,38]].forEach(([reach,drop],i)=>{part(0,reach,y,y-drop,times(PANEL,.95-i*.09));part(1-reach,1,y,y-drop,times(PANEL,.95-i*.09))});
    part(0,1,y+16,y,PANEL);
    for(let i=0;i<18;i++)part((i+.55)/18,(i+1)/18,y+13,y+3,times(PANEL,.86));
    part(0,1,y+3.2,y,times(PANEL,.7));
    part(0,1,y+25,y+16,times(PANEL,1.08));part(0,1,y+25,y+23.2,times(MOSS,1.25));part(0,1,y+17.6,y+16,times(PANEL,.72));
  }
  const things=[...layout.towers.map(t=>({z:t.z0,t})),...layout.corridors.map(c=>({z:Math.max(c.z0,c.z1),c}))].sort((a,b)=>b.z-a.z);
  const seen=[];
  for(const thing of things){
    if(thing.c)corridor(thing.c);
    else{const one=tower(thing.t);if(one)seen.push(one)}
  }
  return seen;
}
const inside=(points,x,y)=>{
  let hit=false;
  for(let i=0,j=points.length-1;i<points.length;j=i++){
    const [xi,yi]=points[i],[xj,yj]=points[j];
    if((yi>y)!==(yj>y)&&x<(xj-xi)*(y-yi)/(yj-yi)+xi)hit=!hit;
  }
  return hit;
};

const css=`
:host{display:block}
.towers{max-width:1440px;margin:0 auto;padding:var(--vv-head-inset,8px) var(--vv-padding,clamp(12px,2vw,26px)) 22px;color:var(--vv-ink)}
.towers *{box-sizing:border-box}
/* View head: the tab names the view; the view shows one quiet row, a sentence and an icon. */
.towers-head{display:flex;align-items:center;gap:0 12px;min-height:var(--vv-head-row,44px);margin:0 0 var(--vv-head-gap,8px);padding:0}
.towers-head h2{position:absolute;width:1px;height:1px;margin:-1px;padding:0;border:0;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.towers-head p{flex:1 1 0;min-width:0;margin:0;font:var(--vv-head-text,12px/1.5 system-ui);font-variant-numeric:tabular-nums;color:var(--vv-head-ink,currentColor)}
.towers-info{flex:none;display:grid;place-items:center;width:44px;height:44px;margin-right:-10px;padding:0;border:0;border-radius:50%;background:none;color:var(--vv-head-ink,currentColor);cursor:pointer}
.towers-info svg{width:22px;height:22px;stroke:currentColor;stroke-width:1.35;fill:none;stroke-linecap:round}
.towers-stage:focus{outline:none}
.towers-stage{position:relative;width:100%;aspect-ratio:16/10;border-radius:6px;overflow:hidden;background:#54705f;touch-action:pan-y;cursor:default}
.towers.narrow .towers-stage{aspect-ratio:3/4}
.towers-stage canvas{position:absolute;inset:0;width:100%;height:100%;display:block}
/* Every word is a button for a keyboard and a screen reader. The stage itself takes the pointer. */
.towers-words{position:absolute;inset:0;margin:0;padding:0;list-style:none;pointer-events:none}
.towers-words button{position:absolute;width:44px;height:44px;padding:0;border:0;border-radius:50%;background:none;color:transparent;font-size:1px;overflow:hidden;transform:translate(-50%,-50%);pointer-events:none}
.towers-words button:focus-visible,.towers-card a:focus-visible,.towers-card button:focus-visible,.towers-info:focus-visible{outline:2px solid var(--vv-focus,#C6AC73);outline-offset:2px}
.towers-card{position:absolute;z-index:2;width:min(340px,calc(100% - 24px));max-height:calc(100% - 24px);overflow:auto;padding:12px 44px 12px 14px;border-radius:8px;background:rgba(244,243,235,.96);color:#192822}
.towers-card[hidden],.towers-legend[hidden]{display:none}
.towers-card time,.towers-card i,.towers-card small{display:block;font-size:12px;line-height:1.6;font-style:normal;color:#46614C;font-variant-numeric:tabular-nums}
.towers-card b{display:block;margin:2px 0;font:500 19px/1.5 var(--vv-serif,serif);overflow-wrap:anywhere}
.towers-card i{font-family:var(--vv-serif,serif)}
.towers-card p{margin:6px 0;font:400 13px/1.7 var(--vv-serif,serif);color:#263D30;overflow-wrap:anywhere}
.towers-card small{color:#192822}
.towers-card ul{margin:4px 0 0;padding:0;list-style:none}
.towers-card a{display:inline-block;min-height:24px;font-size:12px;line-height:24px;color:#46614C;text-decoration:underline;text-decoration-thickness:1px;text-underline-offset:4px;overflow-wrap:anywhere}
.towers-card button{position:absolute;top:0;right:0;width:44px;height:44px;padding:0;border:0;border-radius:50%;background:none;color:#46614C;cursor:pointer}
.towers-card svg{width:14px;height:14px;stroke:currentColor;stroke-width:1.35;fill:none;stroke-linecap:round}
.towers-legend{position:absolute;z-index:3;top:12px;right:12px;display:grid;grid-template-columns:auto minmax(0,1fr);gap:6px 12px;width:min(380px,calc(100% - 24px));max-height:calc(100% - 24px);overflow:auto;margin:0;padding:12px 14px;border-radius:8px;background:rgba(25,40,34,.94);color:#F1EEE5;font-size:12px;line-height:1.6}
.towers-legend dt{font-weight:600;white-space:nowrap}
.towers-legend dd{margin:0;color:#B9C8AE}
@media(forced-colors:active){.towers-words button:focus-visible,.towers-info:focus-visible{outline-color:Highlight}}
`;
const REST={x:0,y:0,z:0},MOVE=2200,DRAW_BACK=450,LIGHT_UP=700;

// model: cityModel(named words, shelf). With no word the void is drawn empty and the head says so.
export function mountTowers(panel,model,{signal,lifecycle}={}){
  const doc=panel.ownerDocument,view=doc.defaultView;
  const host=doc.createElement('section');host.id='vivia-towers';host.setAttribute('aria-label','言塔');
  const root=host.attachShadow({mode:'open'});
  panel.replaceChildren(host);
  const el=(tag,cls,text)=>{const n=doc.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n};
  const style=el('style','',css),wrap=el('section','towers'),head=el('header','towers-head'),total=el('p','',headline(model)),info=el('button','towers-info');
  const stage=el('div','towers-stage'),canvas=el('canvas'),list=el('ul','towers-words'),card=el('div','towers-card'),legend=el('dl','towers-legend');
  stage.tabIndex=-1;
  canvas.setAttribute('aria-hidden','true');card.hidden=true;card.setAttribute('role','status');
  info.type='button';info.innerHTML=INFO;info.setAttribute('aria-label','凡例');info.setAttribute('aria-expanded','false');
  legend.hidden=true;legend.setAttribute('aria-label','凡例');
  stage.append(canvas,list,card,legend);head.append(el('h2','','言塔'),total,info);wrap.append(head,stage);root.replaceChildren(style,wrap);
  attachFullscreen({scene:wrap,head,stage,fill:true,root,signal,lifecycle,label:'言塔',doc});

  const {words}=model,layout=cityLayout(model);
  const reduce=view.matchMedia('(prefers-reduced-motion:reduce)');
  const frames=frameScheduler.client('towers',signal,()=>lifecycle?.active!==false);
  // chosen: the word; near: standing in front of it. The numbers follow them over a short time.
  let chosen=null,near=false,narrow=null,now={cam:{...REST},back:1,light:.3,lit:1},from=null,goal=null,began=0,span=0,arrive=false,raf=0,seen=[],look=null;
  const asOf=model.asOf?new Intl.DateTimeFormat('ja-JP',{year:'numeric',month:'numeric',day:'numeric',timeZone:'Asia/Tokyo'}).format(new Date(model.asOf*1000)):null;
  legend.replaceChildren(...[
    ['塔','この場所で名づけた言葉です。「これを〜と呼びたい」のような文から拾っています。拾いこぼしがあります。'],
    ['灯る部屋','その言葉を、あとから書いたページが使った印です。ページ一つにつき部屋一つ。本文に言葉があるかで数えています。'],
    ['灯りのない塔','名づけたあと、ほかのページに出てこない言葉です。'],
    ['回廊','名づけたページが、もう一つの名づけた言葉を使っています。'],
    ['景色','塔の形、高さ、並び、霞は景色で、データではありません。'],
    ...(asOf?[['時点',asOf+' までに読んだページから拾っています。']]:[])
  ].flatMap(([mark,says])=>[el('dt','',mark),el('dd','',says)]));
  list.replaceChildren(...words.map((word,i)=>{
    const item=el('li'),button=el('button','',word.term+'、'+namedOn(word.created)+'。'+usedSince(word));
    button.type='button';button.dataset.index=String(i);button.setAttribute('aria-pressed','false');
    item.append(button);return item}));
  const buttons=[...list.querySelectorAll('button')];

  const target=()=>{
    const size=stage.getBoundingClientRect();
    return {cam:near&&chosen!==null?nearPose(layout.towers[chosen],viewOf(size.width,size.height)):{...REST},
      back:chosen===null?1:near?.44:.6,light:near?1:.3,lit:1};
  };
  function paint(){
    const box=stage.getBoundingClientRect();if(!box.width||!box.height)return;
    const ratio=Math.min(2,view.devicePixelRatio||1),width=Math.round(box.width*ratio),height=Math.round(box.height*ratio);
    if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height}
    const g=canvas.getContext('2d');g.setTransform(ratio,0,0,ratio,0,0);
    look=viewOf(box.width,box.height);
    const serif=view.getComputedStyle(host).getPropertyValue('--vv-serif').trim()||'serif';
    seen=drawCity(g,look,layout,words,{...now,chosen},serif);
    canvas.dataset.cam=[now.cam.x,now.cam.y,now.cam.z].map(v=>v.toFixed(1)).join(',');
    // Each word's button lies on its name, so that the focus ring shows where the word is.
    const spots=new Map(seen.map(one=>[one.index,one.spot]));
    buttons.forEach((button,i)=>{
      const spot=spots.get(i),on=spot&&spot.x>=0&&spot.x<=box.width;
      button.style.cssText=on?'left:'+spot.x.toFixed(1)+'px;top:'+Math.max(22,Math.min(box.height-22,spot.y)).toFixed(1)+'px':'left:50%;top:50%';
      button.setAttribute('aria-pressed',String(i===chosen));
    });
  }
  function frame(time){
    const passed=time-began,walk=arrive?MOVE:span,t=walk?Math.min(1,passed/walk):1,k=ease(t),b=Math.min(1,passed/DRAW_BACK);
    now={cam:{x:from.cam.x+(goal.cam.x-from.cam.x)*k,y:from.cam.y+(goal.cam.y-from.cam.y)*k,z:from.cam.z+(goal.cam.z-from.cam.z)*k},
      back:from.back+(goal.back-from.back)*ease(b),light:from.light+(goal.light-from.light)*ease(Math.max(0,(t-.55)/.45)),
      lit:arrive?ease((passed-MOVE)/LIGHT_UP):1};
    paint();
    if(passed<span&&!signal?.aborted)raf=frames.request(frame);else{raf=0;now=goal;paint();say()}
  }
  // Go to what is chosen. With reduced motion, or while the view is not shown, at once.
  function go(){
    frames.cancel(raf);raf=0;
    goal=target();
    const moves=['x','y','z'].some(axis=>Math.abs(goal.cam[axis]-now.cam[axis])>.5);
    if(reduce.matches||lifecycle?.active===false||doc.hidden){now=goal;paint();say();return}
    // Walking up to a word: the walk, the light coming round to its face, then the newest room.
    arrive=moves&&near;from=now;span=arrive?MOVE+LIGHT_UP:moves?MOVE:DRAW_BACK;began=view.performance.now();
    card.hidden=true;raf=frames.request(frame);
  }
  const showLegend=open=>{legend.hidden=!open;info.setAttribute('aria-expanded',String(open));if(open&&chosen!==null)choose(null)};
  function choose(index,closer=false){
    if(index===null){chosen=null;near=false}
    else if(index===chosen)near=closer?!near:near;
    else{chosen=index;near=false}
    if(chosen!==null)showLegend(false);
    go();
  }
  function say(){
    if(chosen===null){card.hidden=true;return}
    const word=words[chosen],close=el('button'),origin=el('a','','名づけたページ「'+word.title+'」');
    close.type='button';close.setAttribute('aria-label','閉じる');close.innerHTML=CLOSE;
    close.addEventListener('click',()=>{const back=buttons[chosen];choose(null);back?.focus({preventScroll:true})});
    origin.href=sourceURL(word.title);origin.target='_blank';origin.rel='noopener';
    const uses=el('ul');
    uses.append(...word.uses.map(use=>{const item=el('li'),link=el('a','',use.title);link.href=sourceURL(use.title);link.target='_blank';link.rel='noopener';item.append(link);return item}));
    card.replaceChildren(el('time','',namedOn(word.created)),el('b','',word.term),...(word.en?[el('i','',word.en)]:[]),
      ...(near?[el('p','',word.sentence)]:[]),el('small','',usedSince(word)+'。'),uses,origin,close);
    card.hidden=false;
    if(narrow){card.style.cssText='left:12px;right:12px;bottom:12px;width:auto;max-height:'+(near?44:34)+'%';return}
    // Beside the tower, on the side away from it; when near, on the side of the void.
    const box=stage.getBoundingClientRect(),spot=seen.find(one=>one.index===chosen)?.spot,side=layout.towers[chosen].side;
    const width=Math.min(340,box.width-24),x=spot?spot.x:box.width/2;
    const left=side<0?Math.min(box.width-width-12,x+Math.max(60,box.width*.09)):Math.max(12,x-Math.max(60,box.width*.09)-width);
    // Near, the sheet goes to the far lower corner, clear of the wall with the lit rooms.
    card.style.cssText=near?(side<0?'right:24px':'left:24px')+';bottom:24px':'left:'+left.toFixed(0)+'px;top:34%';
  }
  // The stage is the control: the nearest face under the pointer; the chosen tower again goes near;
  // the mist steps back.
  stage.addEventListener('click',event=>{
    if(event.target.closest('.towers-card,.towers-legend'))return;
    const box=stage.getBoundingClientRect(),x=event.clientX-box.left,y=event.clientY-box.top;
    let hit=null;
    for(let i=seen.length-1;i>=0&&hit===null;i--)if(seen[i].faces.some(points=>inside(points,x,y)))hit=seen[i].index;
    if(!legend.hidden){showLegend(false);return}
    if(hit===null){if(near){near=false;go()}else if(chosen!==null)choose(null);return}
    choose(hit,true);
    // A tap on a wall takes focus to the stage with no ring, so Esc steps back; the keyboard keeps its ring on the word.
    stage.focus({preventScroll:true});
  },{signal});
  list.addEventListener('click',event=>{
    const button=event.target.closest('button');if(!button)return;
    event.stopPropagation();choose(Number(button.dataset.index),true);
  },{signal});
  info.addEventListener('click',()=>showLegend(legend.hidden),{signal});
  wrap.addEventListener('keydown',event=>{
    if(event.key!=='Escape')return;
    // Esc steps back one thing at a time, and is passed on only when nothing is left to step back from.
    if(!legend.hidden){showLegend(false);info.focus()}else if(near){near=false;go()}else if(chosen!==null)choose(null);else return;
    event.stopPropagation();event.preventDefault();
  },{signal});
  function compose(){
    const next=wrap.getBoundingClientRect().width<620;
    if(next!==narrow){narrow=next;wrap.classList.toggle('narrow',narrow)}
    // A new size is a new standing place: no move is shown for it.
    frames.cancel(raf);raf=0;now=target();paint();say();
  }
  const observer=new view.ResizeObserver(compose);observer.observe(wrap);
  reduce.addEventListener('change',()=>{if(raf){frames.cancel(raf);raf=0;now=target();paint();say()}},{signal});
  signal?.addEventListener('abort',()=>{observer.disconnect();frames.cancel(raf)},{once:true});
  const start=lifecycle?.onActivate??(begin=>begin(signal));
  compose();start(()=>paint());
}
