// 銀河: every page as a star and every link as a line, with the day as a control (DESIGN.md, 銀河).
// Positions come from data/galaxy.json; this file only draws them and answers the observer.
import {skyAt,lastEpoch,clampEpoch,summary,dayLabel,searchStars,describeStar,chronicle,tween,fitView,zoomView,nearestStar} from './model.js?v=galaxy1';

// The night material of 星空: field, ink, muted and rule. No gold: nothing here is provisional.
const COLOR={field:'#101C16',ink:'#F1EEE5',muted:'#B9C8AE',rule:'#465A4B'};
export const GALAXY_MOTION=Object.freeze({tweenMs:700,stepMs:1100});
const NAMED_GALAXIES=8,NAMED_MIN_STARS=6,LISTED=8;

const css=`
:host{display:block;color:var(--vv-ink);font:14px/1.6 var(--vv-sans)}
*{box-sizing:border-box}
.galaxy{display:grid;gap:14px}
.galaxy-head{display:flex;flex-wrap:wrap;align-items:baseline;gap:4px 16px}
h2{margin:0;font:600 22px/1.4 var(--vv-serif)}
h3{margin:0;font:600 18px/1.45 var(--vv-serif)}
.galaxy-head p{margin:0;color:var(--vv-muted);font-variant-numeric:tabular-nums}
button,input{font:inherit;color:inherit}
button{min-height:44px;padding:0 14px;border:1px solid var(--vv-control);border-radius:6px;background:var(--vv-paper);cursor:pointer}
button:hover{background:var(--vv-raised)}
:focus-visible{outline:2px solid var(--vv-focus);outline-offset:2px}
.galaxy-time{display:grid;grid-template-columns:auto minmax(0,1fr) auto;gap:12px;align-items:center}
.galaxy-time input{width:100%;min-height:44px;accent-color:var(--vv-action)}
.galaxy-time output{min-width:9.5em;text-align:end;font-variant-numeric:tabular-nums}
.galaxy-workspace{display:grid;grid-template-columns:minmax(0,1fr) clamp(220px,26%,320px);gap:clamp(16px,2vw,28px);align-items:start}
.galaxy-map{position:relative;min-width:0}
.galaxy-tools{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:10px}
.galaxy-tools input{flex:1 1 150px;min-width:0;min-height:44px;padding:0 10px;border:1px solid var(--vv-control);border-radius:6px;background:var(--vv-paper)}
.galaxy-results{position:absolute;left:0;right:0;z-index:1;margin:-6px 0 0;padding:4px;list-style:none;max-height:260px;overflow:auto;border:1px solid var(--vv-rule);background:var(--vv-paper)}
.galaxy-results button{width:100%;text-align:start;border:0;background:transparent}
.galaxy-results li:not(:has(button)){padding:8px 14px;color:var(--vv-muted)}
canvas{display:block;width:100%;height:clamp(320px,64dvh,780px);background:${COLOR.field};outline:1px solid var(--vv-rule);border-radius:3px;touch-action:none;cursor:grab}
canvas.dragging{cursor:grabbing}
.galaxy-detail{display:grid;align-content:start;gap:12px;min-width:0;padding-inline-start:20px;border-inline-start:1px solid var(--vv-rule);overflow-wrap:anywhere}
.galaxy-detail p{margin:0}
.galaxy-detail small,.galaxy-key,.galaxy-chronicle small{color:var(--vv-muted);font-size:13px;font-variant-numeric:tabular-nums}
.galaxy-detail a{color:inherit;text-underline-offset:.18em}
.galaxy-excerpt{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:8;overflow:hidden;font:15px/1.9 var(--vv-serif)}
.galaxy-near{display:flex;flex-wrap:wrap;gap:6px;margin:0;padding:0;list-style:none}
.galaxy-near button{min-height:44px;text-align:start}
.galaxy-key{margin:0}
.galaxy-chronicle{display:grid;gap:10px;padding-top:14px;border-top:1px solid var(--vv-rule)}
.galaxy-chronicle ol{display:grid;gap:14px;margin:0;padding:0;list-style:none}
.galaxy-chronicle li{display:grid;grid-template-columns:auto minmax(0,1fr);gap:4px 16px;align-items:start}
.galaxy-chronicle ul{display:grid;gap:4px;margin:0;padding:0;list-style:none}
.galaxy-chronicle b{font-weight:600}
@media(max-width:700px){
  .galaxy-workspace{grid-template-columns:minmax(0,1fr)}
  .galaxy-detail{padding:12px 0 0;border-inline-start:0;border-top:1px solid var(--vv-rule)}
  .galaxy-time{grid-template-columns:auto minmax(0,1fr)}.galaxy-time output{grid-column:1/-1;text-align:start}
  .galaxy-chronicle li{grid-template-columns:minmax(0,1fr)}
  canvas{height:max(280px,56svh)}
}
`;

export function mountGalaxy(panel,model,{signal,sourceURL}={}){
  const doc=panel.ownerDocument,view=doc.defaultView;
  const host=doc.createElement('section');host.id='vivia-galaxy';host.setAttribute('aria-label','銀河');
  const root=host.attachShadow({mode:'open'});
  panel.replaceChildren(host);
  const el=(tag,cls,text)=>{const n=doc.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n};
  const button=(text,act,cls)=>{const b=el('button',cls,text);b.type='button';b.addEventListener('click',act,{signal});return b};
  const wrap=el('section','galaxy'),head=el('header','galaxy-head'),total=el('p');total.setAttribute('aria-live','polite');
  head.append(el('h2','','銀河'),total);
  if(!model.days.length){wrap.append(head,el('p','','表示できるページがありません。'));root.replaceChildren(el('style','',css),wrap);return}

  // Time.
  const time=el('div','galaxy-time'),slider=el('input'),shown=el('output');
  slider.type='range';slider.min='0';slider.max=String(lastEpoch(model));slider.step='1';slider.setAttribute('aria-label','日付');
  const play=button('再生',()=>playing?stop():start());
  time.append(play,slider,shown);

  // Field.
  const workspace=el('div','galaxy-workspace'),map=el('div','galaxy-map'),tools=el('div','galaxy-tools');
  const search=el('input');search.type='search';search.placeholder='ページ名で検索';search.setAttribute('aria-label','銀河のページ名検索');
  const results=el('ul','galaxy-results');results.hidden=true;
  const canvas=el('canvas');canvas.setAttribute('role','img');
  const detail=el('aside','galaxy-detail');detail.setAttribute('aria-live','polite');detail.setAttribute('aria-label','選んだ星');
  const context=canvas.getContext('2d');
  tools.append(search,button('−',()=>zoom(.8),''),button('＋',()=>zoom(1.25),''),button('全体表示',()=>{camera=fitView(model,width,height);draw()}));
  tools.children[1].setAttribute('aria-label','縮小');tools.children[2].setAttribute('aria-label','拡大');
  map.append(tools,results,canvas);workspace.append(map,detail);
  const key=el('p','galaxy-key','点はページ、線はページ間のリンク。リンクで結ばれたページの集まりを銀河と呼び、線が最も多いページの名で呼びます。位置はリンクの引き合いから決まり、日ごとに前日の位置から動きます。線は、そのリンクを含む行が書かれた日に現れます。削除されたページとリンクは過去にも現れません。');

  let epoch=lastEpoch(model),sky=skyAt(model,epoch),selected=-1;
  let width=0,height=0,ratio=1,camera=null,frame=0,timer=0,playing=false;
  let positions=Float32Array.from(model.frames[epoch]),origin=positions,started=0,moving=false;
  const reduced=view.matchMedia('(prefers-reduced-motion: reduce)');

  function draw(){
    frame=0;if(!width||!height||!camera)return;
    if(moving){
      const progress=(view.performance.now()-started)/GALAXY_MOTION.tweenMs;
      positions=tween(origin,model.frames[epoch],progress,positions.length===model.frames[epoch].length?positions:undefined);
      if(progress>=1)moving=false;else frame=view.requestAnimationFrame(draw);
    }
    const g=context,{scale,x:ox,y:oy}=camera,X=i=>positions[2*i]*scale+ox,Y=i=>positions[2*i+1]*scale+oy;
    g.setTransform(ratio,0,0,ratio,0,0);g.fillStyle=COLOR.field;g.fillRect(0,0,width,height);
    const stroke=(from,to,color,alpha,lineWidth,keep)=>{
      g.globalAlpha=alpha;g.strokeStyle=color;g.lineWidth=lineWidth;g.beginPath();
      for(let i=from;i<to;i++){const line=model.lines[i];if(keep&&!keep(line))continue;g.moveTo(X(line.a),Y(line.a));g.lineTo(X(line.b),Y(line.b))}
      g.stroke();
    };
    // Lines of earlier days, then the lines that appeared on the day shown, then those of the chosen star.
    const older=sky.lines-sky.newLines;
    stroke(0,older,COLOR.muted,.5,1);stroke(older,sky.lines,COLOR.ink,.95,1.6);
    if(selected>=0&&selected<sky.stars)stroke(0,sky.lines,COLOR.ink,1,2,line=>line.a===selected||line.b===selected);
    // Seen from afar the stars are drawn smaller, so that the lines between them stay visible.
    const near=Math.max(.4,Math.min(1,scale*1.5));
    for(let i=0;i<sky.stars;i++){
      const x=X(i),y=Y(i);if(x<-8||y<-8||x>width+8||y>height+8)continue;
      const degree=sky.near[i].length,r=degree?Math.max(.9,Math.min(5,1.5+Math.sqrt(degree)*.75)*near):Math.max(.7,1.2*near);
      g.globalAlpha=degree?1:.6;g.fillStyle=degree?COLOR.ink:COLOR.muted;g.beginPath();g.arc(x,y,i===selected?Math.max(r,3.5):r,0,6.2832);g.fill();
    }
    g.globalAlpha=1;g.font='12px system-ui, sans-serif';g.textBaseline='middle';
    // The larger galaxies carry their name beside their centre, largest first; a name that would
    // cover another, or leave the field, is not drawn.
    g.fillStyle=COLOR.muted;const taken=[];
    for(const galaxy of sky.galaxies.slice(0,NAMED_GALAXIES)){
      if(galaxy.members.length<NAMED_MIN_STARS||galaxy.hub===selected)continue;
      const text=model.stars[galaxy.hub].title+' · '+galaxy.members.length,w=g.measureText(text).width;
      const left=Math.min(X(galaxy.hub)+8,width-w-6),top=Y(galaxy.hub)-10;
      if(left<4||top<10||top>height-10||taken.some(box=>left<box.left+box.w+8&&box.left<left+w+8&&Math.abs(top-box.top)<16))continue;
      taken.push({left,top,w});
      g.globalAlpha=.78;g.fillStyle=COLOR.field;g.fillRect(left-3,top-9,w+6,18);g.globalAlpha=1;g.fillStyle=COLOR.muted;g.fillText(text,left,top);
    }
    if(selected>=0&&selected<sky.stars){
      const x=X(selected),y=Y(selected);
      g.strokeStyle=COLOR.ink;g.lineWidth=1.5;g.beginPath();g.arc(x,y,8,0,6.2832);g.stroke();
      g.fillStyle=COLOR.ink;g.font='600 13px system-ui, sans-serif';g.fillText(model.stars[selected].title,x+13,y);
    }
  }
  const drawSoon=()=>{if(!frame)frame=view.requestAnimationFrame(draw)};
  function zoom(factor,x=width/2,y=height/2){if(camera){camera=zoomView(camera,factor,x,y);drawSoon()}}

  function link(star){
    const a=el('a','',star.title+(star.reviewed?'':' ↗'));
    if(star.reviewed)a.href='#shidoku/'+star.id;else{a.href=sourceURL(star.title);a.target='_blank';a.rel='noopener'}
    return a;
  }
  function describe(){
    if(selected<0){detail.replaceChildren(el('small','','星を選ぶか、ページ名を検索してください。'));return}
    const star=model.stars[selected],heading=el('h3');heading.append(link(star));
    const facts=describeStar(model,sky,selected);
    if(!facts){detail.replaceChildren(heading,el('small','',dayLabel(sky.day)+'にはまだ現れていません。現れた日は'+dayLabel(model.days[star.epoch])+'です。'));return}
    const parts=[heading,el('small','',(facts.neighbours.length?facts.neighbours.length+'個の星と接続':'どの星とも結ばれていない')+' · 現れた日 '+facts.born)];
    if(facts.galaxy)parts.push(el('p','',facts.galaxy.isHub?'銀河「'+facts.galaxy.name+'」の中心（'+facts.galaxy.stars+'個の星）':'銀河「'+facts.galaxy.name+'」の星（'+facts.galaxy.stars+'個の星）'));
    if(star.excerpt)parts.push(el('p','galaxy-excerpt',star.excerpt));
    if(facts.neighbours.length){
      const list=el('ul','galaxy-near');list.setAttribute('aria-label','つながる星');
      for(const next of facts.neighbours){const item=el('li');item.append(button(next.title,()=>choose(next.index,true)));list.append(item)}
      parts.push(list);
    }
    detail.replaceChildren(...parts);
  }
  function choose(index,centre){
    selected=index;
    if(centre&&index>=0&&index<sky.stars&&camera){
      const scale=Math.max(camera.scale,Math.min(1.2,camera.fit*3));
      camera={...camera,scale,x:width/2-positions[2*index]*scale,y:height/2-positions[2*index+1]*scale};
    }
    describe();drawSoon();
  }
  function setEpoch(next,animate){
    const target=clampEpoch(model,next);if(target===epoch)return;
    origin=Float32Array.from(positions);epoch=target;sky=skyAt(model,epoch);
    moving=animate&&!reduced.matches;started=view.performance.now();
    if(!moving)positions=Float32Array.from(model.frames[epoch]);
    slider.value=String(epoch);shown.textContent=dayLabel(sky.day);slider.setAttribute('aria-valuetext',dayLabel(sky.day));
    total.textContent=summary(sky);canvas.setAttribute('aria-label',summary(sky)+'。星は検索から選べます。');
    if(!results.hidden)listMatches();
    describe();drawSoon();
  }
  function stop(){playing=false;view.clearTimeout(timer);play.textContent='再生';play.setAttribute('aria-pressed','false')}
  function start(){
    playing=true;play.textContent='停止';play.setAttribute('aria-pressed','true');
    if(epoch===lastEpoch(model))setEpoch(0,false);
    const step=()=>{if(!playing)return;if(epoch>=lastEpoch(model)){stop();return}setEpoch(epoch+1,true);timer=view.setTimeout(step,GALAXY_MOTION.stepMs)};
    timer=view.setTimeout(step,GALAXY_MOTION.stepMs);
  }
  slider.addEventListener('input',()=>{stop();setEpoch(slider.value,false)},{signal});

  function listMatches(){
    const {matches,more}=searchStars(model,sky,search.value);
    results.hidden=!search.value.trim();results.replaceChildren();
    for(const star of matches){const item=el('li');item.append(button(star.title,()=>{results.hidden=true;choose(star.index,true)}));results.append(item)}
    if(!matches.length)results.append(el('li','',dayLabel(sky.day)+'の時点で一致するページがありません。'));
    if(more)results.append(el('li','','ほか'+more+'件。ページ名を続けて入力してください。'));
  }
  search.addEventListener('input',listMatches,{signal});
  search.addEventListener('keydown',event=>{
    if(event.key==='Escape')results.hidden=true;
    if(event.key==='Enter'){const first=results.querySelector('button');if(first){event.preventDefault();first.click()}}
  },{signal});

  // Pointing: drag to move, two fingers to scale, a press without movement to choose.
  const pointers=new Map();let gesture=null;
  const at=event=>{const box=canvas.getBoundingClientRect();return [event.clientX-box.left,event.clientY-box.top]};
  const spread=()=>{const [p,q]=[...pointers.values()];return {d:Math.hypot(p[0]-q[0],p[1]-q[1])||1,x:(p[0]+q[0])/2,y:(p[1]+q[1])/2}};
  canvas.addEventListener('pointerdown',event=>{
    if(event.button!==0||!camera)return;
    const point=at(event);pointers.set(event.pointerId,point);canvas.setPointerCapture(event.pointerId);
    gesture=pointers.size===2?{pinch:spread(),moved:true}:{start:point,camera,moved:false};
    canvas.classList.add('dragging');
  },{signal});
  canvas.addEventListener('pointermove',event=>{
    if(!pointers.has(event.pointerId)||!gesture)return;
    const point=at(event);pointers.set(event.pointerId,point);
    if(pointers.size===2&&gesture.pinch){const now=spread();camera=zoomView(camera,now.d/gesture.pinch.d,now.x,now.y);gesture.pinch=now;drawSoon();return}
    if(pointers.size!==1||!gesture.start)return;
    const dx=point[0]-gesture.start[0],dy=point[1]-gesture.start[1];
    if(gesture.moved||Math.hypot(dx,dy)>5){gesture.moved=true;camera={...camera,x:gesture.camera.x+dx,y:gesture.camera.y+dy};drawSoon()}
  },{signal});
  const release=event=>{
    if(!pointers.delete(event.pointerId))return;
    const done=gesture;if(!pointers.size){gesture=null;canvas.classList.remove('dragging')}else gesture={start:[...pointers.values()][0],camera,moved:true};
    if(event.type!=='pointerup'||!done||done.moved)return;
    const [x,y]=at(event);choose(nearestStar(positions,sky.stars,camera,x,y,event.pointerType==='touch'?22:13),false);
  };
  canvas.addEventListener('pointerup',release,{signal});canvas.addEventListener('pointercancel',release,{signal});
  canvas.addEventListener('wheel',event=>{
    if(!event.ctrlKey&&!event.metaKey)return;
    event.preventDefault();zoom(event.deltaY<0?1.15:1/1.15,...at(event));
  },{passive:false,signal});

  // 銀河の変遷: what joined, what changed its centre and what began, newest first.
  const record=el('section','galaxy-chronicle');record.setAttribute('aria-label','銀河の変遷');
  const days=el('ol');record.append(el('h3','','銀河の変遷'),el('small','','銀河が合わさった日、中心が交代した日、新しい銀河が生まれた日。日付を選ぶと、その日の空に移ります。'),days);
  const listed=(items,say)=>{const lines=items.slice(0,LISTED).map(say);if(items.length>LISTED)lines.push('ほか'+(items.length-LISTED)+'件');return lines};
  for(const event of chronicle(model)){
    const item=el('li'),facts=el('ul');
    const add=(label,text)=>{const line=el('li');line.append(el('b','',label),' '+text);line.style.display='block';facts.append(line)};
    for(const text of listed(event.merged,m=>m.from.map(part=>'「'+part.name+'」（'+part.stars+'）').join('と')+'が合わさり、「'+m.into+'」（'+m.stars+'）になった'))add('合体',text);
    for(const text of listed(event.recentred,r=>'「'+r.from+'」から「'+r.to+'」へ（'+r.stars+'個の星）'))add('中心の交代',text);
    if(event.founded.length)add('新しい銀河',listed(event.founded,f=>'「'+f.name+'」（'+f.stars+'）').join('、'));
    item.append(button(dayLabel(event.day),()=>{stop();setEpoch(event.epoch,true);canvas.scrollIntoView({block:'nearest'})}),facts);days.append(item);
  }
  if(!days.children.length)days.append(el('li','','まだ変遷はありません。'));

  wrap.append(head,time,workspace,key,record);root.replaceChildren(el('style','',css),wrap);

  const observer=new view.ResizeObserver(()=>{
    const nextW=canvas.clientWidth,nextH=canvas.clientHeight;if(!nextW||!nextH||(nextW===width&&nextH===height))return;
    const fitted=!camera||Math.abs(camera.scale-camera.fit)<1e-4;
    width=nextW;height=nextH;ratio=Math.min(view.devicePixelRatio||1,2);
    canvas.width=Math.round(width*ratio);canvas.height=Math.round(height*ratio);
    const fit=fitView(model,width,height);camera=fitted?fit:{...camera,fit:fit.fit};
    draw();
  });
  observer.observe(canvas);
  doc.addEventListener('visibilitychange',()=>{if(doc.hidden)stop()},{signal});
  signal?.addEventListener('abort',()=>{observer.disconnect();stop();if(frame)view.cancelAnimationFrame(frame)},{once:true});

  slider.value=String(epoch);shown.textContent=dayLabel(sky.day);slider.setAttribute('aria-valuetext',dayLabel(sky.day));
  total.textContent=summary(sky);canvas.setAttribute('aria-label',summary(sky)+'。星は検索から選べます。');play.setAttribute('aria-pressed','false');
  describe();
}
