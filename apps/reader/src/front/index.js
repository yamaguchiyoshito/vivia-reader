// The front page, in the browser. See ./model.js for what it is. It draws into #front, which
// stands outside the header and the screens; ../app/index.js shows it for the address with no #.
import {FRONT,clamp,smooth,mix,moment,shade,wrap,passageOf,shuffled,lightsOf,fieldView} from './model.js';
import {readArticle} from '../experiences/reading/index.js';
import {rememberPassage} from '../data/passages.js';
import {luminosity} from '../experiences/galaxy/model.js';

const el=(doc,tag,cls,text)=>{const node=doc.createElement(tag);if(cls)node.className=cls;if(text!=null)node.textContent=text;return node};
const rgb=c=>'rgb('+c.join(',')+')';

// Two pages that open in 試読, each with the one sentence 試読 would show for it.
async function passages(catalog,{readPage,routeExcerpt,signal}){
  const found=[];let tried=0;
  for(const page of shuffled(catalog)){
    if(found.length===2||tried++>=FRONT.tries)break;
    try{
      const seed=String(Math.random()),article=readArticle(await readPage(page.id,signal),routeExcerpt,seed);
      const text=passageOf(article);
      if(text)found.push({id:page.id,title:article.title,text,seed,quote:article.quote});
    }catch(error){if(signal.aborted)throw error}
  }
  return found;
}

export async function mountFront(host,{snapshot,readPage,routeExcerpt,signal,enter}){
  const doc=host.ownerDocument,win=doc.defaultView;
  const [catalog,galaxy]=await Promise.all([snapshot('catalog',signal),snapshot('galaxy',signal).catch(()=>null)]);
  const found=await passages(catalog,{readPage,routeExcerpt,signal});
  if(signal.aborted||!found.length)return null;
  const [one,two=one]=found,field=lightsOf(galaxy,luminosity);
  const still=win.matchMedia('(prefers-reduced-motion: reduce)').matches||!field||found.length<2;

  const name=el(doc,'h1','front-name','vivia.');
  const mark=tone=>{
    const p=el(doc,'p','front-mark front-'+tone),img=el(doc,'img');
    img.src='./assets/logo-icon-'+(tone==='night'?'ivory':'light')+'.svg';img.alt='';img.width=30;img.height=30;
    p.append(img,el(doc,'span',null,'vivia.'));p.setAttribute('aria-hidden','true');
    return p;
  };
  // A passage is a link to itself in 試読. Pressing it keeps the sentence, so 試読 opens on it.
  const passage=(entry,tone)=>{
    const link=el(doc,'a','front-passage front-'+tone);
    link.href='#shidoku/'+entry.id;
    link.append(el(doc,'span','front-words',entry.text),el(doc,'cite',null,'— '+entry.title));
    link.addEventListener('click',event=>{
      if(event.metaKey||event.ctrlKey||event.shiftKey||event.altKey||event.button)return;
      event.preventDefault();
      rememberPassage(entry.id,entry.seed,entry.quote);
      enter(link.getAttribute('href'),tone);
    });
    return link;
  };
  const first=passage(one,'day'),second=passage(two,'night');
  host.classList.toggle('is-still',still);

  // Without motion (or without the lights) the two passages stand one under the other.
  if(still){
    const day=el(doc,'section','front-sheet front-day'),night=el(doc,'section','front-sheet front-night');
    day.append(first,mark('day'));
    if(found.length>1){night.append(second,mark('night'));host.replaceChildren(name,day,night)}
    else host.replaceChildren(name,day);
    return {rest(){},resume(y=0){win.scrollTo(0,y)},dispose(){host.replaceChildren()}};
  }

  const canvas=el(doc,'canvas','front-canvas'),g=canvas.getContext('2d');
  canvas.setAttribute('aria-hidden','true');
  const markDay=mark('day'),markNight=mark('night');
  host.replaceChildren(name,canvas,first,second,markDay,markNight);
  host.style.setProperty('--front-screens',FRONT.screens);

  let W=0,H=0,D=1,grains=[],view=null,resting=false,queued=0;
  // Lay a passage out as lines, in the page and (for the grains) in a hidden canvas.
  function setLines(link,entry,cx,top,size,maxWidth){
    const words=link.querySelector('.front-words'),cite=link.querySelector('cite');
    words.style.fontSize=size+'px';
    const family=win.getComputedStyle(words).fontFamily,spacing=size*.04;
    const ink=doc.createElement('canvas').getContext('2d');ink.font=size+'px '+family;
    const widthOf=ch=>ink.measureText(ch).width+spacing;
    const lines=wrap(entry.text,widthOf,maxWidth),lineHeight=Math.round(size*2.1);
    const block=Math.max(...lines.map(line=>[...line].reduce((sum,ch)=>sum+widthOf(ch),0)));
    const left=Math.round(cx-block/2);
    words.replaceChildren(...lines.map(line=>{const span=el(doc,'span',null,line);span.style.cssText='height:'+lineHeight+'px;line-height:'+lineHeight+'px;letter-spacing:'+spacing+'px';return span}));
    link.style.cssText='left:'+left+'px;top:'+Math.round(top)+'px;width:'+Math.ceil(block)+'px';
    cite.style.marginTop=Math.round(size*1.1)+'px';
    // The same lines, drawn where the page draws them, and read back as points.
    const plate=doc.createElement('canvas');plate.width=W;plate.height=H;
    const p=plate.getContext('2d');p.font=size+'px '+family;p.textBaseline='middle';
    lines.forEach((line,i)=>{let x=left;for(const ch of line){p.fillText(ch,x,top+lineHeight*(i+.5));x+=widthOf(ch)}});
    const data=p.getImageData(0,0,W,H).data,step=W<600?1.5:2,points=[];
    for(let y=0;y<H;y+=step)for(let x=0;x<W;x+=step)if(data[((y|0)*W+(x|0))*4+3]>110)points.push([x,y]);
    return shuffled(points);
  }
  function build(){
    W=win.innerWidth;H=win.innerHeight;D=Math.min(win.devicePixelRatio||1,2);
    canvas.width=Math.round(W*D);canvas.height=Math.round(H*D);
    const narrow=W<600,size=Math.round(clamp(W*.052,20,30)),maxWidth=Math.min(W*.78,size*19);
    const a=setLines(first,one,W*(narrow?.5:.56),H*.30,size,maxWidth);
    const b=setLines(second,two,W*(narrow?.5:.44),H*.40,size,maxWidth);
    view=fieldView(field,W,H);
    const lights=field.lights,count=Math.max(a.length,b.length,lights.length);
    // Every page has one grain that becomes its light. The grains beyond that number join a
    // light that is already there and are not seen while the lights are: a light's brightness
    // stays the number of links.
    grains=Array.from({length:count},(_,i)=>{
      const own=i<lights.length,light=lights[own?i:Math.floor(Math.random()*lights.length)];
      return {a:a[i]??null,b:b[i]??null,light,own,leave:Math.random()*FRONT.stagger,arrive:Math.random()*FRONT.stagger};
    });
  }
  function draw(){
    queued=0;
    if(resting)return;
    const span=doc.documentElement.scrollHeight-H,t=span>0?clamp(win.scrollY/span):0,m=moment(t);
    const paper=shade(m.night,'paper'),ink=shade(m.night,'ink');
    doc.body.style.background=rgb(paper);
    doc.querySelector('meta[name="theme-color"]')?.setAttribute('content',rgb(paper));
    first.style.opacity=m.first;second.style.opacity=m.second;
    first.style.pointerEvents=m.first>.5?'auto':'none';second.style.pointerEvents=m.second>.5?'auto':'none';
    markDay.style.opacity=m.markDay;markNight.style.opacity=m.markNight;
    host.dataset.frontAt=m.first>.5?'first':m.second>.5?'second':m.night>.5?'lights':'between';
    g.setTransform(D,0,0,D,0,0);g.fillStyle=rgb(paper);g.fillRect(0,0,W,H);
    if(m.grains<=0)return;
    const slide=(t-.5)*H*FRONT.drift,small=W<600?.8:1.05,room=1-FRONT.stagger;
    g.fillStyle=rgb(ink);
    for(const grain of grains){
      const out=smooth((m.leave-grain.leave)/room),back=smooth((m.arrive-grain.arrive)/room);
      const light=grain.light;
      // Newer pages are nearer and slide further as the reader scrolls; older ones hardly move.
      const fx=view.x+light.x*view.scale,fy=view.y+light.y*view.scale-slide*(.25+light.near*.75);
      let x,y;
      if(back<=0){
        const sx=grain.a?grain.a[0]:fx,sy=grain.a?grain.a[1]:fy;
        x=mix(sx,fx,out);y=mix(sy,fy,out);
      }else{
        const tx=grain.b?grain.b[0]:fx,ty=grain.b?grain.b[1]:fy;
        x=mix(fx,tx,back);y=mix(fy,ty,back);
      }
      const letters=Math.max(grain.a?1-out:0,grain.b?back:0);
      const shining=grain.own?(grain.a?out:smooth(m.leave*1.4))*(grain.b?1-back:1-smooth(m.arrive*1.6)):0;
      const alpha=letters*.95+shining*(FRONT.dim+light.light*(1-FRONT.dim));
      if(alpha<.02||x<-20||x>W+20||y<-20||y>H+20)continue;
      const radius=mix(small,FRONT.dust+light.light*FRONT.swell,shining);
      g.globalAlpha=alpha*m.grains;
      g.beginPath();g.arc(x,y,radius,0,6.2832);g.fill();
      // The pages with the most links carry a soft light, not a ring.
      if(light.light>.55&&shining>.3){
        const reach=radius*9,glow=g.createRadialGradient(x,y,0,x,y,reach),c=ink.join(',');
        glow.addColorStop(0,'rgba('+c+',.22)');glow.addColorStop(.35,'rgba('+c+',.06)');glow.addColorStop(1,'rgba('+c+',0)');
        g.globalAlpha=m.grains*shining;g.fillStyle=glow;
        g.beginPath();g.arc(x,y,reach,0,6.2832);g.fill();g.fillStyle=rgb(ink);
      }
    }
    g.globalAlpha=1;
  }
  const ask=()=>{if(!queued)queued=win.requestAnimationFrame(draw)};
  const resize=()=>{if(resting)return;build();draw()};
  // A passage reached by the keyboard is brought to where it can be read.
  first.addEventListener('focus',()=>win.scrollTo(0,0));
  second.addEventListener('focus',()=>win.scrollTo(0,doc.documentElement.scrollHeight));
  win.addEventListener('scroll',ask,{passive:true,signal});
  win.addEventListener('resize',resize,{signal});
  build();draw();
  host.dataset.frontReady='true';
  return {
    rest(){resting=true;doc.body.style.background=''},
    resume(y=0){resting=false;if(win.innerWidth!==W||win.innerHeight!==H)build();win.scrollTo(0,y);draw()},
    dispose(){resting=true;doc.body.style.background='';host.replaceChildren();delete host.dataset.frontReady}
  };
}
