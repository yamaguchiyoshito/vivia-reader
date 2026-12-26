// 船: the picture of one side of a hull. Every line of the page is one plank; a line written or
// changed on a later day is a pale plank laid proud over the old ones, paler the more recent.
// A plank is a face with a lighter upper edge and a darker lap below: no outline is drawn.
import {planking,shipShape,rng,hash,PAINTS} from './model.js?v=airships1';

const IVORY=[241,238,229],SAGE=[185,200,174],FOREST=[25,40,34],ALINE=[132,152,137],STAIN=[26,38,31];
const mix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
const css=(c,a=1)=>'rgba('+(c[0]|0)+','+(c[1]|0)+','+(c[2]|0)+','+a+')';

// g: a 2D context. The side is painted into (x,y,w,h). side 1 reads stern to bow from the left.
// words: draw the words of the mended planks (they are legible only on a large picture).
export function paintSide(g,ship,side,x,y,w,h,{words=false,serif='serif'}={}){
  const rows=ship.rows??(ship.rows=planking(ship)),shape=ship.shape??(ship.shape=shipShape(ship));
  const r=rng(hash(ship.id)+side*7),base=PAINTS[shape.paint].map(v=>v*255),old=Math.log(1+ship.age)/Math.log(31);
  const X=u=>x+(side?u:1-u)*w,band=h*.11,count=rows.length,rh=(h-band)/count,e=Math.max(1,h/520),body=mix(base,ALINE,.06+.2*old);
  g.save();g.beginPath();g.rect(x,y,w,h);g.clip();
  g.fillStyle=css(body);g.fillRect(x,y,w,h);
  const drawn=[],later=[];
  const plank=(q,s,proud)=>{
    const p=q.plate;if(!p)return;
    const x0=Math.min(X(q.u0),X(q.u1)),x1=Math.max(X(q.u0),X(q.u1)),y0=y+band+s*rh,pw=x1-x0;
    let col;
    if(p.later){const t=1-Math.min(1,Math.log(1+p.days)/Math.log(40));col=mix(mix(SAGE,IVORY,t),base,.5*(1-t)*(1-t))}else col=body.slice();
    if(p.kind===1&&!p.later)col=mix(col,FOREST,.4);
    const deep=Math.min(3,p.indent);col=col.map(v=>v*(1+(r()-.5)*.08)*(1-.07*deep));
    g.save();
    if(proud){g.shadowColor='rgba(8,14,10,.6)';g.shadowBlur=h/110;g.shadowOffsetY=h/210}
    const face=g.createLinearGradient(0,y0,0,y0+rh);face.addColorStop(0,css(col.map(v=>v*1.06)));face.addColorStop(1,css(col.map(v=>v*.9)));g.fillStyle=face;
    const o=proud?rh*.07:0;g.fillRect(x0-o*1.6,y0-o,pw+3.2*o,rh+2*o);g.restore();
    // A deeper indent is a plank set further in.
    if(deep){const shade=g.createLinearGradient(0,y0,0,y0+rh*.5);shade.addColorStop(0,'rgba(0,0,0,'+.2*deep+')');shade.addColorStop(1,'rgba(0,0,0,0)');g.fillStyle=shade;g.fillRect(x0,y0,pw,rh*.5)}
    g.fillStyle='rgba(255,255,255,'+(p.later?.25:.09)+')';g.fillRect(x0,y0,pw,e);g.fillStyle='rgba(0,0,0,.3)';g.fillRect(x1-e,y0,e,rh);
    g.fillStyle='rgba(0,0,0,.22)';for(const fx of [x0+2.5*e,x1-4*e])for(let fy=y0+rh*.2;fy<y0+rh*.9;fy+=rh*.3)g.fillRect(fx,fy,e*1.2,e*1.2);
    if(p.kind===2){
      // A picture is a round port in the side.
      const rad=Math.min(rh*.34,pw*.4),cx=(x0+x1)/2,cy=y0+rh/2;
      g.fillStyle='rgba(0,0,0,.4)';g.beginPath();g.arc(cx,cy,rad*1.25,0,7);g.fill();
      g.fillStyle=ship.lit?'#f6f1e2':css(FOREST);g.beginPath();g.arc(cx,cy,rad,0,7);g.fill();
      g.fillStyle='rgba(185,200,174,.3)';g.beginPath();g.arc(cx,cy-rad*.3,rad*.6,3.3,6.1);g.fill();
    }else if(words&&p.text){
      let size=Math.min(rh*.52,h/16);g.font=size+'px '+serif;
      const wide=g.measureText(p.text).width,room=pw-10*e;
      if(wide>room){size*=room/wide;g.font=size+'px '+serif}
      if(size>4){g.textBaseline='middle';g.fillStyle='rgba(25,40,34,.72)';g.fillText(p.text,x0+5*e,y0+rh*.54)}
    }
    drawn.push({x0,x1,y0,days:p.days});
  };
  rows.forEach((row,s)=>row.forEach(q=>{if(q.plate?.later)later.push([q,s]);else plank(q,s,false)}));
  // Lapped planking: each row lays a shadow on the row below.
  for(let s=1;s<count;s++){
    const ly=y+band+s*rh,lap=g.createLinearGradient(0,ly,0,ly+rh*.3);lap.addColorStop(0,'rgba(0,0,0,.34)');lap.addColorStop(1,'rgba(0,0,0,0)');
    g.fillStyle=lap;g.fillRect(x,ly,w,rh*.3);g.fillStyle='rgba(255,255,255,.07)';g.fillRect(x,ly-e,w,e);
  }
  later.forEach(([q,s])=>plank(q,s,true));
  // The sheer strake carries the name of the page.
  g.fillStyle=css(mix(base,FOREST,.35));g.fillRect(x,y,w,band);g.fillStyle='rgba(0,0,0,.35)';g.fillRect(x,y+band-2*e,w,3*e);
  if(w>=1024){
    g.font='600 '+band*.6+'px '+serif;let name=ship.title;
    while(g.measureText(name).width>w*.36&&name.length>3)name=name.slice(0,-1);
    if(name!==ship.title)name+='…';
    const wide=g.measureText(name).width;g.textBaseline='middle';g.fillStyle=css(IVORY,.85);g.fillText(name,side?x+w*.86-wide:x+w*.14,y+band*.5);
  }
  // Rain marks run down from a plank by the days since it was laid; the oldest hull is the most marked.
  for(const p of drawn){
    const a=Math.log(1+p.days)/Math.log(31),n=Math.floor((p.x1-p.x0)/(h/10)*a*r()*1.4);
    for(let i=0;i<n;i++){
      const sx=p.x0+r()*(p.x1-p.x0),len=rh*(.4+2.2*r())*a,run=g.createLinearGradient(0,p.y0,0,p.y0+len);
      run.addColorStop(0,css(STAIN,.42*a));run.addColorStop(1,css(STAIN,0));g.fillStyle=run;g.fillRect(sx,p.y0,h/300*(1+3*r()),len);
    }
  }
  for(let i=0;i<(w>=1024?60:14);i++){
    const sx=x+r()*w,sy=y+r()*h,rad=h*(.08+.3*r()),blot=g.createRadialGradient(sx,sy,0,sx,sy,rad);
    blot.addColorStop(0,r()<.6?css(STAIN,.09*(.4+old)):'rgba(255,255,255,.05)');blot.addColorStop(1,'rgba(0,0,0,0)');g.fillStyle=blot;g.fillRect(sx-rad,sy-rad,2*rad,2*rad);
  }
  g.restore();
}
// Five soft cloud pictures side by side, white with their own alpha.
export function paintClouds(g,size){
  for(let k=0;k<5;k++){
    const r=rng(k+1),f=size/256;
    g.save();g.beginPath();g.rect(k*size,0,size,size);g.clip();
    for(let i=0;i<46;i++){
      const a=r()*6.28,d=Math.pow(r(),.7)*78,cx=k*size+(128+Math.cos(a)*d*1.15)*f,cy=(128+Math.sin(a)*d*.8)*f,rad=(18+48*r())*f,blob=g.createRadialGradient(cx,cy,0,cx,cy,rad);
      blob.addColorStop(0,'rgba(255,255,255,.26)');blob.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=blob;g.fillRect(k*size,0,size,size);
    }
    g.restore();
  }
}
