// 断面 (prototype): the ground cut open and looked into (DESIGN.md, 断面). The model sets the shafts
// and the boxes; this module draws them from one camera, near or far, with the same geometry.
// Far, a box is only light and dark. Near, its back wall carries the page's first words or its picture.
import {sourceURL} from '../../data/articles.js?v=r04c1';
import {frameScheduler} from '../../runtime/animation/frames.js?v=r04e2a';
import {FRAME,DAY,LIGHT_DAYS,dayOf,rng,openness,liveWords,mended,firstWords,camera,ageWords,smallPicture,nearPoint} from './model.js?v=section1';
import {attachFullscreen} from '../../runtime/fullscreen/view.js?v=full1';

const PAPER=[245,245,237],INK=[38,61,48],RULE=[70,90,75],MID=[132,152,137],PALE=[185,200,174];
// Cream for a lit box. Gold is kept for candidates and is not used.
const WARM=[250,242,220],SOIL=[22,37,30],DEEP=[5,10,8],VOID=[2,4,3];
const mix=(a,b,k)=>[a[0]+(b[0]-a[0])*k,a[1]+(b[1]-a[1])*k,a[2]+(b[2]-a[2])*k];
const css3=(c,a=1)=>'rgba('+Math.round(c[0])+','+Math.round(c[1])+','+Math.round(c[2])+','+a+')';
const ease=t=>t*t*(3-2*t),clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
// Depth runs up and to the left: the view is from a little above, and parallel, so near and far agree.
const DIR=[-.42/Math.hypot(.42,.9),-.9/Math.hypot(.42,.9)],NEAR_ZOOM=6.5;
const hash=n=>(Math.imul(n,2654435761)>>>0)%1000/1000;

function texture(doc,seed,nw,nh){   // the dug wall: marks that run down, and the bounds of layers
  const c=doc.createElement('canvas');c.width=nw;c.height=nh;
  const g=c.getContext('2d'),data=g.createImageData(nw,nh),r=rng(seed),col=Float32Array.from({length:nw},()=>r()),row=new Float32Array(nh);
  for(let y=0,level=0,left=0;y<nh;y++){if(left<=0){level=r()*.6-.3;left=3+Math.floor(r()*6);row[y]=level-.35}else row[y]=level;left--}
  for(let y=0;y<nh;y++)for(let x=0;x<nw;x++){
    const v=clamp(.5+(r()-.5)*.5+(col[x]-.5)*.45+row[y]),i=(y*nw+x)*4;
    data.data[i+3]=Math.round((1-v)*110);
  }
  g.putImageData(data,0,0);return c;
}

function drawSection(g,M,view,T,phase,pictures,serif){
  const {W,H,ground}=FRAME,{k,cx,cy,SW,SH,z}=view;
  const tx=x=>(x-cx)*k+SW/2,ty=y=>(y-cy)*k+SH/2;
  const seen=(x0,y0,x1,y1)=>tx(x1)>-80&&tx(x0)<SW+80&&ty(y1)>-80&&ty(y0)<SH+80;
  const rect=(x0,y0,x1,y1,c,a)=>{g.fillStyle=css3(c,a);g.fillRect(Math.min(x0,x1),Math.min(y0,y1),Math.abs(x1-x0),Math.abs(y1-y0))};
  const poly=(points,c)=>{g.fillStyle=css3(c);g.beginPath();points.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));g.closePath();g.fill()};
  const depthOf=y=>clamp((y-ground)/(H-ground));
  const hits=[];
  // Soil, darker with depth, and the sky above the ground line.
  const soil=g.createLinearGradient(0,ty(ground),0,ty(H));
  soil.addColorStop(0,css3(mix(SOIL,MID,.3)));soil.addColorStop(.5,css3(mix(SOIL,MID,.14)));soil.addColorStop(1,css3(mix(SOIL,DEEP,.12)));
  g.fillStyle=soil;g.fillRect(0,0,SW,SH);
  g.imageSmoothingEnabled=true;g.drawImage(M.mottle,tx(0),ty(0),W*k,H*k);
  const sky=mix(PAPER,mix(MID,PAPER,.5),.1);
  for(const [a,b,y] of M.surface)if(ty(y)>0)rect(tx(a),-5,tx(b)+1,ty(y),sky);

  // ---- Shafts: cut to the shape of the mouth; inside, the back wall, the lit wall, the steps, the floor.
  const open=new Map(),today=dayOf(T),span=Math.max(28,today-dayOf(M.first)+1);
  for(const well of M.wells){
    const word=well.word,o=openness(word,T),of=o>.02?.35+.65*o:0;open.set(word.i,o);
    const segs=well.seg,ys=[...segs.map(s=>s[0]),well.y1];
    const xl=Math.min(...segs.map(s=>s[1])),xr=Math.max(...segs.map(s=>s[2]));
    if(!seen(xl-80,well.y0,xr,well.y1))continue;
    const dep=Math.min(well.w*.55+4,30),ddx=DIR[0]*dep*k,ddy=DIR[1]*dep*k;
    const light=y=>(Math.max(0,1-(.02+Math.pow(Math.max(0,y-well.y0)/(well.y1-well.y0),.7)*1.0))+.07)*of;
    const wall=(li,f=1)=>mix(mix(DEEP,SOIL,.5),mix(PALE,WARM,.4),(.08+li*.8)*f);
    g.save();g.beginPath();
    segs.forEach(([sy,l,r],i)=>g.rect(tx(l),ty(sy),tx(r)-tx(l),ty(ys[i+1])-ty(sy)+1));
    g.clip();
    rect(tx(xl)-2,ty(well.y0)-2,tx(xr)+2,ty(well.y1)+2,DEEP);
    const bands=(i,each)=>{const ya=ys[i],yb=ys[i+1],n=Math.max(1,Math.floor((yb-ya)*k/14));for(let j=0;j<n;j++)each(ya+(yb-ya)*j/n,ya+(yb-ya)*(j+1)/n)};
    segs.forEach(([,l,r],i)=>bands(i,(y0,y1)=>rect(tx(l)+ddx-2,ty(y0)+ddy,tx(r)+ddx,ty(y1)+ddy+1,mix(mix(DEEP,SOIL,.4),PAPER,light((y0+y1)/2)*.46))));
    segs.forEach(([,,r],i)=>{
      bands(i,(y0,y1)=>{
        const li=light((y0+y1)/2),X=tx(r),A=ty(y0),B=ty(y1)+1;
        poly([[X,A],[X+ddx,A+ddy],[X+ddx,B+ddy],[X,B]],wall(li));
        for(const [fa,ff] of [[.45,.8],[.75,.62]])poly([[X+ddx*fa,A+ddy*fa],[X+ddx,A+ddy],[X+ddx,B+ddy],[X+ddx*fa,B+ddy*fa]],wall(li,ff));   // darker toward the back
      });
      if(i+1<segs.length){
        const r2=segs[i+1][2],yb=ty(ys[i+1]),li=light(ys[i+1]);
        if(r2>r)poly([[tx(r),yb],[tx(r2),yb],[tx(r2)+ddx,yb+ddy],[tx(r)+ddx,yb+ddy]],mix(DEEP,PAPER,.04+li*.12));        // under an overhang
        else if(r2<r)poly([[tx(r2),yb],[tx(r),yb],[tx(r)+ddx,yb+ddy],[tx(r2)+ddx,yb+ddy]],mix(DEEP,PAPER,.08+li*.62));  // the top of a step
      }
    });
    {const [,l,r]=segs[segs.length-1],yb=ty(well.y1),li=light(well.y1);poly([[tx(l),yb],[tx(r),yb],[tx(r)+ddx,yb+ddy],[tx(l)+ddx,yb+ddy]],mix(DEEP,PAPER,.12+li*.4))}
    g.drawImage(well.texture,tx(xl-85),ty(well.y0-8),(xr-xl+90)*k,(well.y1-well.y0+16)*k);
    // The word, cut into the back wall. Far away it is not there; it comes up as the view nears.
    const wide=(segs[0][2]-segs[0][1])*k,fade=clamp((z-1.5)/2);
    if(word.i===view.word&&fade>0){
      // The chosen word is read whole: it is cut where the view stands, on the part of the back wall that shows.
      const s=M.segAt(well,clamp(cy,well.y0,well.y1-1)),xa=Math.max(0,tx(s[1])),xb=Math.min(SW,tx(s[2])+ddx),n=[...word.name].length;
      const size=Math.min((xb-xa)*.6,120*view.ratio,SH*.7/n/1.12),x=(xa+xb)/2,top=clamp(SH/2-n*size*1.12/2,ty(well.y0)+size*.3,Math.max(ty(well.y0)+size*.3,ty(well.y1)-n*size*1.12)),li=light(cy),off=Math.max(1,size*.04);
      g.font='500 '+size+'px '+serif;g.textAlign='center';g.textBaseline='top';
      [...word.name].forEach((ch,m)=>{
        g.fillStyle=css3(li>.3?mix(DEEP,PAPER,li*.3+.12*fade):DEEP);g.fillText(ch,x+off,top+m*size*1.12+off);
        g.fillStyle=css3(li>.3?mix(DEEP,PAPER,li*.3*(1-.7*fade)):mix(DEEP,PALE,.2+.4*fade));g.fillText(ch,x,top+m*size*1.12);
      });
    }else if(wide>=30*view.ratio&&fade>0&&view.word<0){
      const size=Math.min(wide*.5,110*view.ratio);
      g.font='500 '+size+'px '+serif;g.textAlign='center';g.textBaseline='top';
      for(let yy=well.y0+16;yy+word.name.length*size*1.1/k<well.y1-20;yy+=300){
        const s=M.segAt(well,yy),x=(tx(s[1])+tx(s[2])+ddx)/2,li=light(yy),off=Math.max(1,size*.04);
        [...word.name].forEach((ch,n)=>{
          const y=ty(yy)+n*size*1.12;
          g.fillStyle=css3(mix(DEEP,PAPER,li*.3+.09*fade));g.fillText(ch,x+off,y+off);
          g.fillStyle=css3(mix(DEEP,PAPER,li*.3*(1-.65*fade)));g.fillText(ch,x,y);
        });
      }
    }
    // Each day the word was used: rooms that stand out into the shaft. The newest day is at the top;
    // how many, and how far out, is the number of pages of that day.
    for(const [day,count] of [...word.perDay].sort((a,b)=>a[0]-b[0])){
      if(day>today)continue;
      const y=well.y0+12+(today-day)/span*(well.y1-well.y0-20);if(y>well.y1-6)continue;
      const rb=rng(word.i*131+day),s=M.segAt(well,y),R=s[2],max=(s[2]-s[1])*.55,li=light(y),fresh=clamp(1-(today-day)/LIGHT_DAYS);
      const boxes=[];
      for(let n=0,total=Math.min(5,1+Math.floor(Math.sqrt(count)));n<total;n++){
        const e=Math.min(max,1.6+1.6*rb()+(.6+rb())*Math.sqrt(count)),hh=[4,4.5,8.5,9,13][Math.floor(rb()*5)],fa=.05+.55*rb(),fb=Math.min(.97,fa+.18+.22*rb());
        boxes.push({fa,fb,e,y:y+(n?rb()*8-3:0),hh,h:rb()});
      }
      for(const b of boxes.sort((p,q)=>q.fb-p.fb)){
        const ax=ddx*b.fa,ay=ddy*b.fa,bx=ddx*b.fb,by=ddy*b.fb,xa=tx(R-b.e),xb=tx(R),ya=ty(b.y),yb=ty(b.y+b.hh),base=mix(wall(li,.75),SOIL,.3+.2*b.h);
        poly([[xb+ax,yb+ay],[xb+bx,yb+by],[xb+bx,yb+by+b.hh*k*1.6],[xb+ax,yb+ay+b.hh*k*2.4]],mix(wall(li,.7),DEEP,.5));       // its shadow, down the wall
        poly([[xa+ax,ya+ay],[xa+bx,ya+by],[xa+bx,yb+by],[xa+ax,yb+ay]],mix(base,DEEP,.35));
        poly([[xa+ax,ya+ay],[xb+ax,ya+ay],[xb+bx,ya+by],[xa+bx,ya+by]],mix(base,mix(PAPER,WARM,.4),.06+.2*li));
        rect(xa+ax,ya+ay,xb+ax,yb+ay,mix(base,DEEP,.15));
        poly([[xb+ax,yb+ay],[xb+ax-b.e*k*.7,yb+ay],[xb+ax,yb+ay+b.e*k*.8]],mix(base,DEEP,.55));                                // the bracket under it
        rect(xa+ax,yb+ay-Math.max(1,.35*k),xb+ax,yb+ay,mix(base,DEEP,.5));
        const floors=Math.max(1,Math.round(b.hh/4.3)),rw=rng(Math.floor(b.h*1e6));
        for(let f=0;f<floors;f++){
          const fy=ya+ay+(yb-ya)*f/floors,fh=(yb-ya)/floors;
          if(f)rect(xa+ax,fy,xb+ax,fy+Math.max(1,.2*k),mix(base,DEEP,.4));
          if(b.e*k>9&&fh>7){
            const v=rw(),wx=xa+ax+b.e*k*(.14+.2*rw()),ww=b.e*k*(.3+.3*rw());
            rect(wx,fy+fh*.3,wx+ww,fy+fh*(v<.7?.72:.92),mix(mix(base,DEEP,.78),WARM,v>.35?fresh*.8:0));
            rect(wx-.15*k,fy+fh*.72,wx+ww+.15*k,fy+fh*.72+Math.max(1,.18*k),mix(base,PAPER,.18));
          }
        }
      }
    }
    // The backs of the rooms that open onto the shaft.
    for(const room of well.backs){
      const made=M.created[room.page];if(made>T)continue;
      const ym=(room.y0+room.y1)/2,R=M.segAt(well,ym)[2],hh=Math.min(room.y1-room.y0,9)*.55,ya=ty(room.y1-1.2-hh),yb=ty(room.y1-1.2);
      const li=light(ym),lit=clamp(1-(T-made)/DAY/LIGHT_DAYS),fa=.2+.35*hash(room.page),fb=fa+.25,X=tx(R);
      poly([[X+ddx*fa,ya+ddy*fa],[X+ddx*fb,ya+ddy*fb],[X+ddx*fb,yb+ddy*fb],[X+ddx*fa,yb+ddy*fa]],mix(mix(wall(li),DEEP,.8),WARM,lit*.85));
    }
    if(o<.98){   // a mouth that is closing
      const c=(segs[0][1]+segs[0][2])/2,hw=(segs[0][2]-segs[0][1])/2,cl=hw*(1-o)+(o<=.02?1:0);
      rect(tx(c-hw)-1,ty(well.y0)-2,tx(c-hw+cl),ty(well.y0+11),SOIL);rect(tx(c+hw-cl),ty(well.y0)-2,tx(c+hw)+1,ty(well.y0+11),SOIL);
    }
    g.restore();
  }

  // ---- The places of pages not yet written: no floor, only the fittings that wait for a box.
  const hole=(x0,y0,x1,y1)=>{
    rect(tx(x0-.5),ty(y0-.5),tx(x1+.5),ty(y1+.5),mix(SOIL,DEEP,.5));rect(tx(x0),ty(y0),tx(x1),ty(y1),VOID);
    if(k<2.2*view.ratio)return;
    for(const fx of [.2,.8]){const lx=tx(x0+(x1-x0)*fx);for(const yy of [ty(y1)-.5*k,ty(y0)])rect(lx-.8*k,yy,lx+.8*k,yy+.5*k,mix(SOIL,PALE,.45))}
  };
  // ---- A box. Near enough, it has an edge, seams, fittings, and the page on its back wall.
  const unit=(x0,y0,x1,y1,j,far,own,{lit=null,hang=false,dark=false}={})=>{
    const X0=tx(x0),Y0=ty(y0),X1=tx(x1),Y1=ty(y1),sw=X1-X0,sh=Y1-Y0,h=hash(j),kd=depthOf(y0),age=(T-M.created[j])/DAY;
    const glowing=lit??Math.pow(clamp(1-age/LIGHT_DAYS),.6),worn=Math.pow(clamp(age/20),.8),well=M.wellOf.get(own);
    const yy=clamp((y0+y1)/2,well.y0,well.y1-1);
    const reach=Math.pow(1-far,2.2)*(Math.max(0,1-(.03+Math.pow((yy-well.y0)/(well.y1-well.y0),.55)*1.02))+.06)*(open.get(own)??1);
    const fresh=mix(PALE,PAPER,.4),old=mix(SOIL,RULE,.6);
    let shell=mix(mix(fresh,old,.1+.82*worn),SOIL,.4*far+.2*kd);
    let back=mix(mix(mix(MID,PALE,.35+.25*h),SOIL,.3+.34*worn+.16*kd),SOIL,.45*far);
    back=mix(mix(back,PALE,.45*reach),WARM,dark?0:glowing*(.9-.3*far));
    if(dark){shell=mix(shell,SOIL,.6);back=mix(mix(back,SOIL,.5),DEEP,.12)}
    const u=k/7,detail=sw>=44*view.ratio,gap=detail?(4.5-3.2*worn)*u:Math.max(1,.18*k);
    if(glowing>.05&&!dark&&!hang){g.save();g.shadowColor=css3(WARM,.5*glowing);g.shadowBlur=1.6*k;rect(X0,Y0,X1,Y1,WARM,.25*glowing);g.restore()}
    if(!hang)rect(X0-.12*k,Y0-.12*k,X1+.12*k,Y1+.12*k,DEEP);
    const sx0=detail?X0+gap:X0,sy0=detail?Y0+gap+3*u:Y0,sx1=detail?X1-gap:X1,sy1=detail?Y1-gap*.4:Y1;
    rect(sx0,sy0,sx1,sy1,shell);
    const t=detail?5.5*u:Math.max(1,Math.min(.32*k,sw*.1)),ix0=sx0+t,iy0=sy0+t,lw=sx1-t-ix0,lh=sy1-t-iy0;
    if(lw<2||lh<2)return;
    const dep=.3*Math.min(x1-x0,y1-y0),ddx=DIR[0]*dep*k,ddy=DIR[1]*dep*k,bw=lw+ddx,bh=lh+ddy;
    g.save();g.beginPath();g.rect(ix0,iy0,lw,lh);g.clip();
    rect(ix0,iy0,ix0+lw,iy0+lh,mix(back,DEEP,.12));
    for(let i=0;i<3;i++)rect(ix0,iy0,ix0+bw,iy0+bh*(.4-i*.12),mix(back,DEEP,.16+i*.05));
    const page=M.pages[j],words=firstWords(page);
    if(detail&&bw>30&&bh>24){
      const picture=page.image?pictures.get(page.image):null;
      if(picture){   // the page's own picture, drawn toward green by keeping only its light and dark
        const pw=bw-3*u,ph=bh-3*u,sc=Math.max(pw/picture.naturalWidth,ph/picture.naturalHeight),dw=picture.naturalWidth*sc,dh=picture.naturalHeight*sc;
        g.save();g.beginPath();g.rect(ix0+1.5*u,iy0+1.5*u,pw,ph);g.clip();
        rect(ix0+1.5*u,iy0+1.5*u,ix0+1.5*u+pw,iy0+1.5*u+ph,mix(back,PAPER,.3));
        g.globalCompositeOperation='luminosity';g.globalAlpha=dark?.35:.8;
        g.drawImage(picture,ix0+1.5*u+(pw-dw)/2,iy0+1.5*u+(ph-dh)/2,dw,dh);
        g.restore();
      }else if(words){
        const size=Math.max(6*view.ratio,Math.min(bh*.2,12*u)),per=Math.max(4,Math.floor((bw-5*u)/size)),lines=Math.min(3,Math.max(1,Math.floor((bh-4*u)/(size*1.55))));
        g.font=size+'px '+serif;g.textAlign='left';g.textBaseline='top';g.fillStyle=css3(mix(back,dark?PALE:DEEP,dark?.42:.68));
        for(let n=0;n<Math.min(lines,Math.ceil(words.length/per));n++){
          let line=words.slice(n*per,(n+1)*per);
          if(n===lines-1&&words.length>(n+1)*per)line=line.slice(0,-1)+'…';
          g.fillText(line,ix0+3*u,iy0+3*u+n*size*1.55);
        }
      }
    }else if(!detail&&sw>=16*view.ratio&&(page.image||words)&&!dark){   // far away: only an unevenness of light
      for(let i=0,n=sh>14*view.ratio?2:1;i<n;i++)rect(ix0+.36*k+1,iy0+bh*(.3+.28*i),ix0+bw*(.8-.25*i),iy0+bh*(.3+.28*i)+Math.max(1,.16*k),mix(back,DEEP,.3));
    }
    poly([[ix0+lw+ddx,iy0],[ix0+lw,iy0],[ix0+lw,iy0+lh],[ix0+lw+ddx,iy0+lh+ddy]],mix(back,PAPER,.12));
    poly([[ix0,iy0+lh],[ix0+lw,iy0+lh],[ix0+lw+ddx,iy0+lh+ddy],[ix0,iy0+lh+ddy]],mix(back,PAPER,.3));
    g.restore();
    if(!detail)return;
    const rr=rng(j+1);
    rect(sx0,sy1-t*.45,sx1,sy1,mix(shell,DEEP,.3));rect(sx0,sy0,sx1,sy0+.6*u,mix(shell,PAPER,.5*(1-worn)));
    for(const fx of sw<150*u?[.5]:[.36,.7]){   // seams, wider with age
      const lx=sx0+(sx1-sx0)*fx+(rr()*16-8)*u,w=(.8+1.2*worn)*u;
      rect(lx,sy0,lx+w,sy0+t,mix(shell,DEEP,.5));rect(lx,sy1-t,lx+w,sy1,mix(shell,DEEP,.5));
    }
    for(const fx of [.2,.8]){                  // the fittings it hangs by, and their stains
      const lx=sx0+(sx1-sx0)*fx;
      rect(lx-5*u,sy0-4*u,lx+5*u,sy0,mix(mix(fresh,DEEP,.35),DEEP,.5*worn));rect(lx-1.8*u,sy0-2.8*u,lx+1.8*u,sy0-1.2*u,DEEP);
      if(worn>.3)for(let i=0;i<5;i++)rect(lx-(3-i*.5)*u,sy0+i*1.1*u,lx+(3-i*.5)*u,sy0+(i+1)*1.1*u,mix(shell,DEEP,.45*worn*(1-i/5)));
    }
    if(mended(M,j,T)){                         // changed on a later day: a patch of another age, and an eave
      const pc=mix(fresh,old,Math.max(0,.1+.82*worn-.5)),pw=(sx1-sx0)*(.28+.14*rr()),left=rr()<.5,px=left?sx0:sx1-pw;
      rect(px,sy0,px+pw,sy0+t,pc);rect(left?sx0:sx1-t,sy0,left?sx0+t:sx1,sy0+(sy1-sy0)*.6,pc);
      poly([[sx0-2*u,sy0-u],[sx1+2*u,sy0-u],[sx1+5*u,sy0+3*u],[sx0-5*u,sy0+3*u]],pc);rect(sx0-5*u,sy0+3*u,sx1+5*u,sy0+4.4*u,mix(pc,DEEP,.55));
    }
    if(worn>.25&&!hang)for(let n=Math.floor(20*worn);n>0;n--){   // soil over the edges
      const e=Math.floor(rr()*4),ww=(10+30*rr())*u,hh=(2+(3+7*worn)*rr())*u,c=mix(SOIL,DEEP,.2*rr());
      if(e===0){const px=X0+rr()*Math.max(1,sw-ww);rect(px,Y0,px+ww,Y0+hh+3*u,c)}
      else if(e===1){const px=X0+rr()*Math.max(1,sw-ww);rect(px,Y1-hh,px+ww,Y1,c)}
      else if(e===2){const py=Y0+rr()*Math.max(1,sh-ww);rect(X0,py,X0+hh,py+ww,c)}
      else{const py=Y0+rr()*Math.max(1,sh-ww);rect(X1-hh,py,X1,py+ww,c)}
    }
  };
  // Between the boxes is not soil: the frame that holds them.
  const frame=(x0,y0,x1,y1,j,far)=>{
    const c=mix(mix(SOIL,RULE,.42+.16*((j*40503)%100/100)),DEEP,.18*depthOf(y0)+.2*far);
    rect(tx(x0-2.6),ty(y0-2.2),tx(x1+2.6),ty(y1+2.4),c);rect(tx(x0-2.6),ty(y1+1.6),tx(x1+2.6),ty(y1+2.4),mix(c,DEEP,.45));
  };
  const shown=room=>M.created[room.page]<=T&&seen(room.x0-4,room.y0-4,room.x1+4,room.y1+4);
  for(const room of M.loose)if(shown(room))frame(room.x0+1.4,room.y0+1,room.x1-1.4,room.y1-1.2,room.page,.6);
  for(const room of M.rooms)if(shown(room))frame(room.x0,room.y0,room.x1,room.y1,room.page,room.far);
  for(const room of M.holes)if(shown(room))hole(room.x0,room.y0,room.x1,room.y1);
  for(const room of M.loose)if(shown(room)){unit(room.x0,room.y0,room.x1,room.y1,room.page,1,M.big[0],{lit:0,dark:true});hits.push(room)}
  // The newest box comes down the shaft, goes into its place, and lights.
  const hangs=phase<1?M.newest:-1;
  M.rooms.forEach((room,n)=>{if(n!==hangs&&shown(room)){unit(room.x0,room.y0,room.x1,room.y1,room.page,room.far,room.word);hits.push(room)}});
  if(hangs>=0){
    const room=M.rooms[hangs],well=M.wellOf.get(room.word),w=room.x1-room.x0,h=room.y1-room.y0;
    const p1=ease(clamp(phase/.55)),p2=ease(clamp((phase-.55)/.3)),p3=clamp((phase-.87)/.13);
    if(p2<1){
      hole(room.x0,room.y0,room.x1,room.y1);
      const c=M.centreAt(well,room.y0+h/2),hx=(c-w/2)*(1-p2)+room.x0*p2,hy=(well.y0-h-8)*(1-p1)+room.y0*p1;
      for(const fx of [.2,.8]){const lx=tx(hx+w*fx),half=Math.max(.5,.1*k);rect(lx-half,ty(well.y0-40),lx+half,ty(hy)+.5*k,mix(DEEP,PAPER,.5))}
      unit(hx,hy,hx+w,hy+h,room.page,0,room.word,{lit:0,hang:true});
    }else unit(room.x0,room.y0,room.x1,room.y1,room.page,room.far,room.word,{lit:p3});
  }
  return hits;
}

const INFO='<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M12 11v5.5"/><circle cx="12" cy="7.8" r=".6" fill="currentColor"/></svg>';
const BACK='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5H5v4M15 19h4v-4M5 5l5.5 5.5M19 19l-5.5-5.5"/></svg>';
const CLOSE='<svg viewBox="0 0 14 14" aria-hidden="true"><path d="M2 2l10 10M12 2L2 12"/></svg>';
const css=`
:host{display:block}
.section{max-width:1440px;margin:0 auto;padding:var(--vv-head-inset,8px) var(--vv-padding,clamp(12px,2vw,26px)) 22px;color:var(--vv-ink)}
.section *{box-sizing:border-box}
/* View head: the tab names the view; the view shows one quiet row, a sentence and an icon. */
.section-head{display:flex;align-items:center;flex-wrap:nowrap;justify-content:flex-start;gap:0 12px;min-height:var(--vv-head-row,44px);margin:0 0 var(--vv-head-gap,8px);padding:0;border:0;background:none}
.section-head h2{position:absolute;width:1px;height:1px;margin:-1px;padding:0;border:0;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.section-head p{flex:1 1 0;min-width:0;margin:0;font:var(--vv-head-text,12px/1.5 system-ui);font-variant-numeric:tabular-nums;color:var(--vv-head-ink,currentColor);text-align:left}
.section-info,.section-back{flex:none;display:grid;place-items:center;width:44px;height:44px;padding:0;border:0;border-radius:50%;background:none;color:var(--vv-head-ink,currentColor);cursor:pointer}
.section-info{margin-right:-10px}
.section-info svg,.section-back svg{width:22px;height:22px;stroke:currentColor;stroke-width:1.35;fill:none;stroke-linecap:round;stroke-linejoin:round}
.section-back[hidden],.section-card[hidden],.section-legend[hidden]{display:none}
.section-stage{position:relative;width:100%;aspect-ratio:1440/900;border-radius:6px;overflow:hidden;background:#16251e}
.section.narrow .section-stage{aspect-ratio:3/4}
.section-stage canvas{position:absolute;inset:0;width:100%;height:100%;display:block}
.section-marks{position:absolute;inset:0;margin:0;padding:0;list-style:none}
.section-marks button{position:absolute;min-width:44px;min-height:44px;padding:0;border:0;border-radius:6px;background:none;color:transparent;font-size:1px;overflow:hidden;cursor:pointer;transform:translate(-50%,-50%)}
.section-marks button:focus-visible,.section-card a:focus-visible,.section-card button:focus-visible,.section-info:focus-visible,.section-back:focus-visible{outline:2px solid var(--vv-focus,#C6AC73);outline-offset:2px}
.section-card{position:absolute;z-index:2;bottom:12px;width:max-content;max-width:min(340px,calc(100% - 24px));padding:12px 44px 12px 14px;border-radius:8px;background:rgba(25,40,34,.94);color:#F1EEE5}
.section-card b{display:block;font:500 16px/1.5 var(--vv-serif,serif);overflow-wrap:anywhere}
.section-card span{display:block;margin-top:2px;font-size:12px;line-height:1.5;color:#B9C8AE;font-variant-numeric:tabular-nums}
.section-card a{display:inline-block;margin-top:6px;min-height:24px;font-size:12px;line-height:24px;color:#B9C8AE;text-decoration:underline;text-decoration-thickness:1px;text-underline-offset:4px}
.section-card button{position:absolute;top:0;right:0;width:44px;height:44px;padding:0;border:0;border-radius:50%;background:none;color:#B9C8AE;cursor:pointer}
.section-card svg{width:14px;height:14px;stroke:currentColor;stroke-width:1.35;fill:none;stroke-linecap:round}
.section-legend{position:absolute;z-index:3;top:12px;right:12px;display:grid;grid-template-columns:auto minmax(0,1fr);gap:6px 12px;width:min(380px,calc(100% - 24px));max-height:calc(100% - 24px);overflow:auto;margin:0;padding:12px 14px;border-radius:8px;background:rgba(25,40,34,.94);color:#F1EEE5;font-size:12px;line-height:1.6}
.section-legend dt{font-weight:600;white-space:nowrap}
.section-legend dd{margin:0;color:#B9C8AE}
@media(forced-colors:active){.section-marks button:focus-visible,.section-info:focus-visible,.section-back:focus-visible{outline-color:Highlight}}
`;

// M: the model (sectionModel). now is in milliseconds.
export function mountSection(panel,M,{signal,lifecycle,now=Date.now()}={}){
  const doc=panel.ownerDocument,view=doc.defaultView,{W,H}=FRAME;
  const host=doc.createElement('section');host.id='vivia-section';host.setAttribute('aria-label','断面');
  const root=host.attachShadow({mode:'open'});panel.replaceChildren(host);
  const el=(tag,cls,text)=>{const n=doc.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n};
  const wrap=el('section','section'),head=el('header','section-head'),say=el('p'),info=el('button','section-info'),back=el('button','section-back');
  const stage=el('div','section-stage'),canvas=el('canvas'),marks=el('ul','section-marks'),card=el('div','section-card'),legend=el('dl','section-legend');
  canvas.setAttribute('aria-hidden','true');card.hidden=true;card.setAttribute('role','status');legend.hidden=true;legend.setAttribute('aria-label','凡例');back.hidden=true;
  info.type=back.type='button';info.innerHTML=INFO;back.innerHTML=BACK;
  info.setAttribute('aria-label','凡例');info.setAttribute('aria-expanded','false');back.setAttribute('aria-label','全体にもどる');
  stage.append(canvas,marks,card,legend);head.append(el('h2','','断面'),say,back,info);wrap.append(head,stage);root.replaceChildren(el('style','',css),wrap);
  attachFullscreen({scene:wrap,head,stage,fill:true,root,signal,lifecycle,label:'断面',doc});
  legend.replaceChildren(...[
    ['井戸','地図の話題の言葉です。幅と深さは、その言葉を使った日の数。最後に使ってから7日で口が閉じます。'],
    ['井戸に出た部屋','言葉を使った日ごとの束です。上が新しい日で、数と張り出しはその日のページの数。'],
    ['箱','その言葉を持つページ。書いて'+LIGHT_DAYS+'日は灯り、日がたつと縁が土の色に寄ります。奥の壁は、書き出しか画像です。'],
    ['継ぎ板と庇','書いた日より後の日に直したページ。'],
    ['灯らない部屋','どの言葉も持たないページ。'],
    ['黒い穴','リンクはあるのに、まだ書かれていないページの場所。'],
    ['景色','土、綱、金具、岩肌は景色で、データではありません。置き場所が見つからなかったページは描いていません。']
  ].flatMap(([mark,says])=>[el('dt','',mark),el('dd','',says)]));

  const T=Math.max(now/1000,M.last),reduce=view.matchMedia('(prefers-reduced-motion:reduce)');
  const frames=frameScheduler.client('section',signal,()=>lifecycle?.active!==false);
  const serif=view.getComputedStyle(host).getPropertyValue('--vv-serif').trim()||'serif';
  M.wellOf=new Map(M.wells.map(well=>[well.word.i,well]));
  M.mottle=texture(doc,5,64,40);
  for(const well of M.wells)well.texture=texture(doc,well.word.i+11,Math.max(8,Math.min(400,Math.round((well.w+110)/.7))),Math.max(4,Math.round((well.y1-well.y0+16)/6)));
  const pictures=new Map(),asked=new Set();
  const newest=M.rooms[M.newest];
  // s: 1 is the whole section, 0 is near. phase: the newest box on its way down (1 is in place).
  let narrow=null,near={x:W/2,y:H/2},s=1,phase=1,motion=null,raf=0,chosen=null,word=null,hits=[],geometry=null;
  const settled=()=>!motion;
  // The near view in the units of the frame: the whole height over the zoom, and as wide as the stage.
  const nearSize=()=>{const box=stage.getBoundingClientRect(),vh=H/NEAR_ZOOM;return [box.height?Math.min(W,vh*box.width/box.height):W/NEAR_ZOOM,vh]};
  function geometryNow(){
    const box=stage.getBoundingClientRect(),ratio=Math.min(2,view.devicePixelRatio||1),SW=Math.round(box.width*ratio),SH=Math.round(box.height*ratio);
    // The whole height is always in view when far; a narrow screen sees a part of the width, round the most used word.
    const span=W*SH/H>SW?SW/(SH/H):W,far={x:clamp(M.wells.length?M.wellOf.get(M.big[0]).cx:W/2,span/2,W-span/2),y:H/2};
    const {z,cx,cy}=camera(s,near,far,NEAR_ZOOM);
    return {box,ratio,SW,SH,z,cx,cy,k:z*SH/H,word:word?.i??-1};
  }
  function paint(){
    const G=geometryNow();if(!G.box.width)return;
    if(canvas.width!==G.SW||canvas.height!==G.SH){canvas.width=G.SW;canvas.height=G.SH}
    const g=canvas.getContext('2d');g.setTransform(1,0,0,1,0,0);g.globalAlpha=1;g.globalCompositeOperation='source-over';
    hits=drawSection(g,M,G,T,phase,pictures,serif);geometry=G;
    stage.dataset.view=!settled()?'moving':s>.5?'far':'near';
    // Near, ask for the pictures of the boxes in view; each is drawn when it has come.
    if(G.z>3)for(const room of hits){
      const url=M.pages[room.page].image;
      if(!url||asked.has(url)||(room.x1-room.x0)*G.k<44*G.ratio)continue;
      asked.add(url);const image=new view.Image();image.decoding='async';image.referrerPolicy='no-referrer';
      image.addEventListener('load',()=>{pictures.set(url,image);if(settled()&&!signal?.aborted)paint()},{once:true});
      image.addEventListener('error',()=>pictures.set(url,null),{once:true});
      image.src=smallPicture(url);
    }
    if(settled())mark();
  }
  // Buttons: far, one on each shaft; near, one on each box in view.
  function mark(){
    const G=geometry,px=x=>((x-G.cx)*G.k+G.SW/2)/G.SW*100,py=y=>((y-G.cy)*G.k+G.SH/2)/G.SH*100,items=[];
    if(s>.5){
      for(const well of [...M.wells].sort((a,b)=>b.word.days-a.word.days)){
        const button=el('button','',well.word.name+'、'+well.word.days+'日使った言葉、'+well.word.ids.length+'ページ');
        button.dataset.word=well.word.i;button.style.cssText='left:'+px(well.cx)+'%;top:'+py(well.y0+Math.min(40,(well.y1-well.y0)/2))+'%;width:'+well.w*G.k/G.ratio+'px;height:'+Math.min(140,(well.y1-well.y0))*G.k/G.ratio+'px';
        if(px(well.cx)>=0&&px(well.cx)<=100)items.push(button);
      }
    }else for(const room of hits){
      const w=(room.x1-room.x0)*G.k/G.ratio,x=px((room.x0+room.x1)/2),y=py((room.y0+room.y1)/2);
      if(w<30||x<0||x>100||y<0||y>100)continue;
      const button=el('button','',M.pages[room.page].title);
      button.dataset.page=room.page;button.setAttribute('aria-pressed',String(chosen===room.page));
      button.style.cssText='left:'+x+'%;top:'+y+'%;width:'+w+'px;height:'+(room.y1-room.y0)*G.k/G.ratio+'px';
      items.push(button);
    }
    marks.replaceChildren(...items.map(button=>{button.type='button';const li=el('li');li.append(button);return li}));
    back.hidden=s>.5;
    const live=liveWords(M.words,T);
    say.textContent=!M.wells.length?'地図の話題がありません。':s>.5||!word?'いまも使っている言葉 '+live+' · 書くものは替わっても、替わらずに使っている言葉'
      :word.name+' · '+word.days+'日使った言葉 · '+word.ids.length+'ページ';
    tell();
  }
  function tell(){
    const room=chosen===null?null:hits.find(r=>r.page===chosen);
    if(!room||s>.5){card.hidden=true;return}
    const page=M.pages[room.page],link=el('a','','原文を開く'),close=el('button'),names=M.words.filter(w=>w.ids.includes(room.page)).map(w=>w.name);
    link.href=sourceURL(page.title);link.target='_blank';link.rel='noopener';
    close.type='button';close.setAttribute('aria-label','閉じる');close.innerHTML=CLOSE;
    close.addEventListener('click',()=>{chosen=null;mark();marks.querySelector('button[data-page="'+room.page+'"]')?.focus({preventScroll:true})});
    const made=M.created[room.page],lines=[made>0?ageWords(T-made)+'に書いたページ':'',names.length?'言葉: '+names.join('、'):'どの言葉も持たないページ',mended(M,room.page,T)?'あとの日に直した':''].filter(Boolean);
    card.replaceChildren(el('b','',page.title),el('span','',lines.join(' · ')),link,close);
    const right=((room.x0+room.x1)/2-geometry.cx)*geometry.k<0;
    card.style.cssText=narrow?'left:12px;right:12px;width:auto;max-width:none':right?'right:12px':'left:12px';
    card.hidden=false;
  }
  const canMove=()=>!signal?.aborted&&lifecycle?.active!==false&&!reduce.matches&&!doc.hidden&&!host.closest('[hidden]');
  // motion: a function of the seconds since it began, which sets s and phase and says when it is over.
  function frame(time){
    raf=0;if(!motion)return;
    if(!canMove()){motion.step(Infinity);motion=null;paint();return}
    motion.start??=time;
    if(motion.step((time-motion.start)/1000))motion=null;
    paint();
    if(motion)raf=frames.request(frame);
  }
  function move(step){
    frames.cancel(raf);raf=0;motion={step,start:null};marks.replaceChildren();card.hidden=true;
    if(canMove())raf=frames.request(frame);else{step(Infinity);motion=null;paint()}
  }
  const travel=(to,seconds)=>{const from=s;move(t=>{const p=clamp(t/seconds);s=from+(to-from)*ease(p);return p>=1})};
  function enter(well){
    // Stand where that shaft is alone at one edge and the rooms fill the rest.
    near=nearPoint(M,well,...nearSize());
    word=well.word;chosen=null;showLegend(false);travel(0,1.4);
  }
  const leave=()=>{chosen=null;const from=s;move(t=>{const p=clamp(t/1.4);s=from+(1-from)*ease(p);if(p>=1)word=null;return p>=1})};
  // The first time, with motion allowed: the newest box comes down and lights, and the view draws back to the whole.
  function arrive(){
    if(!newest||!canMove())return;
    const well=M.wellOf.get(newest.word);near=nearPoint(M,well,...nearSize(),newest);word=well.word;
    s=0;phase=0;
    move(t=>{phase=clamp(t/4.5);s=ease(clamp((t-5.3)/5));if(t>=10.3)word=null;return t>=10.3});
  }
  const showLegend=open=>{legend.hidden=!open;info.setAttribute('aria-expanded',String(open));if(open&&chosen!==null){chosen=null;mark()}};
  marks.addEventListener('click',event=>{
    const button=event.target.closest('button');if(!button)return;
    if(button.dataset.word!==undefined){enter(M.wellOf.get(Number(button.dataset.word)));return}
    const page=Number(button.dataset.page);chosen=chosen===page?null:page;if(chosen!==null)showLegend(false);mark();
    marks.querySelector('button[data-page="'+page+'"]')?.focus({preventScroll:true});
  },{signal});
  // Any touch during the first scene ends it at the whole view.
  stage.addEventListener('pointerdown',()=>{if(motion&&phase<1||motion&&s<1&&!word){frames.cancel(raf);raf=0;motion=null;s=1;phase=1;paint()}},{signal});
  info.addEventListener('click',()=>showLegend(legend.hidden),{signal});
  back.addEventListener('click',()=>{leave();info.focus({preventScroll:true})},{signal});
  wrap.addEventListener('keydown',event=>{
    if(event.key!=='Escape')return;
    if(!legend.hidden){showLegend(false);info.focus()}else if(chosen!==null){chosen=null;mark()}else if(s<.5&&settled())leave();
  },{signal});
  function compose(){
    const next=wrap.getBoundingClientRect().width<620;
    if(next!==narrow){narrow=next;wrap.classList.toggle('narrow',narrow)}
    paint();
  }
  const settle=()=>{if(motion&&!canMove()){frames.cancel(raf);raf=0;motion.step(Infinity);motion=null;paint()}};
  const observer=new view.ResizeObserver(compose);observer.observe(wrap);
  reduce.addEventListener('change',settle,{signal});
  doc.addEventListener('visibilitychange',settle,{signal});
  signal?.addEventListener('abort',()=>{observer.disconnect();frames.cancel(raf)},{once:true});
  const start=lifecycle?.onActivate??(begin=>begin(signal));
  compose();let arrived=false;start(()=>{if(!arrived){arrived=true;arrive()}});
}
