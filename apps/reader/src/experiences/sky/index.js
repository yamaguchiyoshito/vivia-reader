import {bindFullscreen} from '../../runtime/fullscreen/index.js?v=r04d2b2';
import {frameScheduler} from '../../runtime/animation/frames.js?v=r04e2a';
import {skyState,STILL_SKY,adaptationSpan,nightTint,observerEnd,factSegment,sequenceMs,createSkyClock,meteorAt,meteorPath,meteorTrail,SKY_MOTION} from './motion.js?v=sky8';
import {sampleSky,thirdStar,linkDirection,createConstellation,starPosition,skySlots,seededRandom,skyNight,analysisPrompt,galaxyDistances,galaxyNote,MAX_ARTICLE_STARS} from './model.js?v=sky6';

const svgNS='http://www.w3.org/2000/svg';
const candidateReason=['偶然に出会う星・関係は未確定','既存リンクのある候補（片方）','既存リンクのある候補（両方）'];
// The catalog link is stated with its direction; it is evidence, not an interpretation.
const relationText=({endpoint,direction},candidate)=>direction==='both'
  ?'「'+endpoint.title+'」と「'+candidate.title+'」が相互にリンク'
  :direction==='forward'
    ?'「'+endpoint.title+'」から「'+candidate.title+'」へ既存リンク'
    :'「'+candidate.title+'」から「'+endpoint.title+'」へ既存リンク';
const append=(parent,tag,className,text)=>{
  const element=parent.ownerDocument.createElement(tag);
  if(className)element.className=className;
  if(text)element.textContent=text;
  parent.append(element);return element;
};
function button(parent,text,action){
  const el=append(parent,'button','sky-action',text);el.type='button';el.addEventListener('click',action);return el;
}
const lineDirection={forward:'前者から後者へ既存リンク',backward:'後者から前者へ既存リンク',both:'相互に既存リンク'};
const FACT_OFFSET_PX=4;
// A turning control is 44 px wide at the edge; a star's 44 px target must not reach under it.
const TURN_GUTTER_PX=70,TURN_BAND_PX=48;
const NOT_A_MEASURE='星の位置・大きさ・明るさは、記事の近さや価値を表しません。';
function line(svg,a,b,className){
  const el=svg.ownerDocument.createElementNS(svgNS,'line');
  if(className)el.classList.add(className);
  span(el,a,b);
  el.setAttribute('vector-effect','non-scaling-stroke');svg.append(el);return el;
}
function span(el,a,b){for(const [key,value] of Object.entries({x1:a.x,y1:a.y,x2:b.x,y2:b.y}))el.setAttribute(key,value)}

export function mountSky(panel,pages,{lifecycle,signal,readPage,routeExcerpt,sourceURL,skyMotion,snapshot,galaxyFocus}){
  // The sky and its constellation live in this page's memory only: leaving the tab keeps them,
  // a reload or closing the page erases them. Nothing is stored or sent.
  let sky=null;
  // Visible, active time of this sky's environment. It continues across leaving and returning,
  // changing sky and full screen, and starts again only with the page (VDS-MOT-106).
  const clock=createSkyClock();
  // The meteor's times differ with every page load and are unrelated to the sky or to any article.
  const meteorSeed=Date.now()%100000;
  const excerpts=new Map(),bodies=new Map();
  // The saved text as it is, without the title line, for the observer to carry elsewhere.
  const bodyText=body=>body.lines.slice(1).map(l=>l.text).join('\n').trim();
  // Turning the head: each direction looked in has its own sky, kept with its lines while the page
  // stays open, so looking back finds what was left there. Nothing is stored or sent.
  const views=new Map();let heading=0,shared=null;
  // 銀河's links, read once and only after the observer has drawn a line. A failed read is asked again.
  let galaxy=null;
  const galaxyWay=()=>galaxy??=snapshot('galaxy').then(galaxyDistances).catch(error=>{galaxy=null;throw error});
  window.addEventListener('pagehide',()=>{sky=null;views.clear();shared=null},signal?{signal}:undefined);
  function enlist(target,page){
    const random=target.random;
    const star={page,point:3.4+random()*2,glimmer:.82+random()*.18,jx:random()-.5,jy:random()-.5,element:null};
    target.stars.push(star);return star;
  }
  function createSky(random,night){
    const created={night,random,slots:skySlots(random),stars:[],constellation:createConstellation(),candidate:null,hollowEndpoints:null,peek:null};
    sampleSky(pages,random).forEach(page=>enlist(created,page));
    return created;
  }
  const tonight=()=>{const night=skyNight();if(shared?.night!==night)shared=createSky(seededRandom('vivia-sky:'+night),night);return shared};
  const viewAt=at=>{if(!views.has(at))views.set(at,createSky(Math.random,null));return views.get(at)};

  const activate=active=>{
    // The whole scene (field, passages and controls) can fill the screen, as in 波紋 and 波際.
    const expanded=panel.ownerDocument.createElement('dialog');expanded.className='sky-expanded';expanded.setAttribute('aria-label','星空の全画面表示');
    const scene=panel.ownerDocument.createElement('div');scene.className='sky-scene';panel.replaceChildren(scene,expanded);
    const header=append(scene,'div','sky-header');
    append(header,'p','sky-hint','星に触れて一節を読み、もう一度触れて線をつなぐ。');
    const tools=append(header,'div','sky-tools');
    const field=append(scene,'div','sky-field');field.setAttribute('role','group');field.setAttribute('aria-label','星空');
    const dust=append(field,'div','sky-dust');dust.setAttribute('aria-hidden','true');
    const haze=append(field,'div','sky-haze');haze.setAttribute('aria-hidden','true');
    // A meteor is drawn above the dust and below lines and stars, and never receives input (VDS-MOT-114).
    const meteorLayer=field.ownerDocument.createElementNS(svgNS,'svg');
    meteorLayer.setAttribute('aria-hidden','true');meteorLayer.classList.add('sky-meteor');field.append(meteorLayer);
    const meteor=line(meteorLayer,{x:0,y:0},{x:0,y:0});meteor.style.visibility='hidden';
    const connections=field.ownerDocument.createElementNS(svgNS,'svg');
    connections.setAttribute('viewBox','0 0 100 100');connections.setAttribute('preserveAspectRatio','none');
    connections.setAttribute('aria-hidden','true');connections.classList.add('sky-lines');field.append(connections);
    const starLayer=append(field,'div','sky-stars');
    const hollow=append(field,'div','sky-hollow');hollow.hidden=true;hollow.setAttribute('aria-hidden','true');
    // The drawn lines are a picture; the same relations are always available as text.
    const described=append(scene,'p','sky-described');described.id='sky-lines-described';
    field.setAttribute('aria-describedby',described.id);
    const dock=append(scene,'div','sky-dock');
    const detail=append(dock,'div','sky-detail');
    const detailTitle=append(detail,'p','sky-title','');
    const actions=append(detail,'div','sky-detail-actions');
    // Looking at a star and drawing a line to it are separate acts.
    const connectButton=button(actions,'',()=>sky.peek&&connect(sky.peek));connectButton.hidden=true;
    const read=append(actions,'a','sky-action sky-read','試読する');read.hidden=true;
    const right=append(dock,'div','sky-next');
    const candidateBox=append(right,'div','sky-candidate-note');candidateBox.setAttribute('role','status');
    const candidateText=append(candidateBox,'p','sky-candidate-text','');
    const candidateEvidence=append(candidateBox,'ul','sky-evidence');
    const candidateButton=button(right,'第三の星を選ぶ',()=>sky.candidate&&connect(sky.candidate.page.id));
    candidateButton.hidden=true;
    const hollowButton=button(right,'余白に星を置く',()=>placeHollow());
    hollowButton.hidden=true;
    const hollowText=append(right,'p','sky-hollow-text','まだ名前のない認識');hollowText.hidden=true;
    // Past lines open on request; they are not a permanent panel.
    const drawn=append(right,'details','sky-drawn');drawn.hidden=true;
    append(drawn,'summary','sky-action','結んだ線を見る');
    const drawnList=append(drawn,'ol','sky-drawn-list');
    // The Reader interprets nothing and sends nothing. On request it hands the observer the words to ask elsewhere.
    const copyButton=button(right,'分析用プロンプトをコピー',()=>copyPrompt());copyButton.hidden=true;
    const copyStatus=append(right,'p','sky-copy-status','');copyStatus.setAttribute('role','status');
    const manual=append(right,'textarea','sky-prompt');manual.readOnly=true;manual.hidden=true;
    manual.setAttribute('aria-label','分析用プロンプト');
    const reading=append(dock,'div','sky-reading');reading.setAttribute('aria-live','polite');
    const pairNote=append(reading,'p','sky-pair-note','');pairNote.hidden=true;
    // What 銀河 knows of the two joined stars, in words, and the way over to see it there.
    const galaxyLine=append(reading,'p','sky-galaxy-note');galaxyLine.hidden=true;
    const galaxyText=append(galaxyLine,'span','','');
    const galaxyLink=append(galaxyLine,'a','sky-action','銀河で見る');galaxyLink.href='#galaxy';
    let galaxyPair=null;
    galaxyLink.addEventListener('click',()=>{if(galaxyFocus&&galaxyPair)galaxyFocus.pair=galaxyPair});
    const passages=append(reading,'div','sky-passages');
    const caption=append(scene,'p','sky-caption','');
    let bodyRequest=null;
    const positions=new Map();
    let compact=false;
    const pageOf=id=>sky.stars.find(s=>s.page.id===id)?.page;

    // Decoration is not data. It is never interactive or a measure of article quality.
    for(let i=0;i<250;i++){
      const speck=append(dust,'span','sky-speck');
      speck.style.cssText='left:'+Math.random()*100+'%;top:'+Math.random()*100+'%;--o:'+(0.09+Math.random()*.34)+';--s:'+(0.6+Math.random()*1.4)+'px;--r:'+(i+.5)/250;
      speck.classList.add('g'+i%4);
    }
    // Environment (VDS-MOT-101–108): only the dust and a veil change. Stars, titles and lines do not.
    const reduced=window.matchMedia('(prefers-reduced-motion: reduce)');
    const moving=()=>!reduced.matches&&(skyMotion?.state.enabled??true);
    field.style.setProperty('--span',String(1/adaptationSpan()));
    function paint(state){
      field.style.setProperty('--reach',state.reach.toFixed(4));
      state.twinkle.forEach((value,i)=>field.style.setProperty('--tw'+i,value.toFixed(4)));
      field.style.setProperty('--ha',state.haze.alpha.toFixed(4));
      field.style.setProperty('--hx',(state.haze.x*100).toFixed(2)+'%');
      field.style.setProperty('--hy',(state.haze.y*100).toFixed(2)+'%');
      // The hour of the night in Japan, not an animation: it is also set when nothing moves.
      field.style.setProperty('--tint',nightTint().toFixed(4));
    }
    // Reduced motion shows the settled sky. A sky stopped by the setting keeps the state it had.
    let crossing=null,crossingFrame=0;
    function endMeteor(){
      if(crossingFrame){frames.cancel(crossingFrame);crossingFrame=0}
      crossing=null;meteor.style.visibility='hidden';
    }
    // The schedule is read from the environment's clock; only the crossing itself runs per frame.
    function watchMeteor(){
      const now=meteorAt(clock.seconds,meteorSeed);
      if(!now||crossing?.index===now.index)return;
      const width=field.clientWidth,height=field.clientHeight;
      const stars=[...positions].filter(([id])=>id!=='hollow').map(([,p])=>({x:p.x*width/100,y:p.y*height/100}));
      crossing={index:now.index,path:meteorPath(now.index,meteorSeed,width,height,stars,compact)};
      if(!crossing.path)return;
      field.dataset.meteors=String(Number(field.dataset.meteors??0)+1);
      const step=()=>{
        clock.tick(performance.now());
        const at=meteorAt(clock.seconds,meteorSeed);
        if(!at||at.index!==crossing.index||!moving()){crossingFrame=0;meteor.style.visibility='hidden';return}
        const {tail,head,alpha}=meteorTrail(crossing.path,at.progress);
        span(meteor,tail,head);meteor.style.opacity=alpha.toFixed(3);meteor.style.visibility='';
        crossingFrame=frames.request(step);
      };
      crossingFrame=frames.request(step);
    }
    const held=()=>reduced.matches||!clock.seconds&&!moving()?STILL_SKY:skyState(clock.seconds);
    let timer=null,inView=true;
    function run(){
      const on=moving()&&!panel.ownerDocument.hidden&&inView;
      if(on&&timer===null){
        clock.pause();clock.tick(performance.now());
        // Each tick checks the conditions itself, so stopping never depends on a change event arriving.
        timer=setInterval(()=>{if(!moving()){run();return}clock.tick(performance.now());paint(skyState(clock.seconds));watchMeteor()},SKY_MOTION.updateIntervalMs);
      }else if(!on&&timer!==null){clearInterval(timer);timer=null;clock.pause();endMeteor()}
      paint(held());
    }
    // Response and recognition (VDS-MOT-001): the observer's line, the catalog's fact, the candidate.
    // The state is already complete when this starts; any input or redraw ends it at once.
    const frames=frameScheduler.client('sky',active);
    let latest=null,unfolding=0;
    function settle(){
      if(unfolding){frames.cancel(unfolding);unfolding=0}
      for(const star of starLayer.querySelectorAll('.sky-emerging'))star.classList.remove('sky-emerging','sky-new');
    }
    function unfold(arrived){
      if(!latest||!moving())return;
      const {observer,fact,from,to,factFrom,factTo,direction}=latest;
      let start=null;
      span(observer,from,from);if(fact)fact.style.visibility='hidden';
      const candidate=sky.candidate&&sky.stars.find(s=>s.page.id===sky.candidate.page.id)?.element;
      if(candidate){candidate.classList.add('sky-emerging');if(arrived)candidate.classList.add('sky-new')}
      const step=now=>{
        start??=now;
        const ms=now-start,segment=fact&&factSegment(factFrom,factTo,direction,ms);
        span(observer,from,observerEnd(from,to,ms));
        if(segment){fact.style.visibility='';span(fact,...segment)}
        unfolding=ms<sequenceMs(direction)?frames.request(step):0;
      };
      unfolding=frames.request(step);
    }
    function show(star){
      const element=append(starLayer,'button','sky-star');element.type='button';
      const page=star.page;
      element.setAttribute('aria-label',page.title);element.setAttribute('aria-pressed','false');element.dataset.starId=page.id;
      element.style.setProperty('--point',String(star.point)+'px');
      element.style.setProperty('--glimmer',String(star.glimmer));
      append(element,'span','sky-dot').setAttribute('aria-hidden','true');
      const label=append(element,'span','sky-star-label',page.title);label.setAttribute('aria-hidden','true');
      element.addEventListener('click',()=>touch(page.id));
      star.element=element;
    }
    // The two turning controls stand at mid-height on the edges; no star's target may lie under them.
    function clear(p){
      const width=field.clientWidth||1,height=field.clientHeight||1;
      if(Math.abs(p.y/100*height-height/2)>=TURN_BAND_PX)return p;
      const edge=TURN_GUTTER_PX/width*100;
      return {x:Math.min(100-edge,Math.max(edge,p.x)),y:p.y};
    }
    function layout(){
      compact=field.clientWidth<610;
      positions.clear();
      const cellWidth=field.clientWidth/(compact?4:6),cellHeight=field.clientHeight/(compact?6:4);
      const jitter=size=>Math.min(.86,Math.max(0,1-52/Math.max(1,size)));
      sky.stars.forEach((star,i)=>{
        const p=clear(starPosition(sky.slots[i],compact,star.jx*jitter(cellWidth),star.jy*jitter(cellHeight)));
        positions.set(star.page.id,p);
        star.element.style.left=p.x+'%';star.element.style.top=p.y+'%';
        star.element.classList.toggle('label-left',p.x>65);
      });
      const p=clear(starPosition(sky.slots[23],compact));
      hollow.style.left=p.x+'%';hollow.style.top=p.y+'%';positions.set('hollow',p);
      draw();
    }
    function draw(){
      const {constellation,candidate,hollowEndpoints,peek}=sky;
      settle();latest=null;
      connections.replaceChildren();
      const rows=[];
      for(const [a,b] of constellation.lines){
        if(!positions.has(a)||!positions.has(b))continue;
        // A catalog link is a fact and is shown only under a line the observer already drew.
        const direction=linkDirection(pageOf(a),pageOf(b));
        if(direction){
          // Set beside the observer's line, not over it, so both remain readable.
          const from=positions.get(a),to=positions.get(b),width=field.clientWidth||1,height=field.clientHeight||1;
          const dx=(to.x-from.x)*width/100,dy=(to.y-from.y)*height/100,length=Math.hypot(dx,dy)||1;
          const ox=-dy/length*FACT_OFFSET_PX*100/width,oy=dx/length*FACT_OFFSET_PX*100/height;
          latest={fact:line(connections,{x:from.x+ox,y:from.y+oy},{x:to.x+ox,y:to.y+oy},'sky-fact'),
            factFrom:{x:from.x+ox,y:from.y+oy},factTo:{x:to.x+ox,y:to.y+oy},direction};
        }else latest={fact:null,direction:null};
        // The last line in this loop is the one drawn most recently.
        Object.assign(latest,{observer:line(connections,positions.get(a),positions.get(b)),from:positions.get(a),to:positions.get(b)});
        rows.push(['「'+pageOf(a).title+'」と「'+pageOf(b).title+'」',direction?lineDirection[direction]:'']);
      }
      if(hollowEndpoints)for(const id of hollowEndpoints){
        if(!positions.has(id))continue;
        line(connections,positions.get(id),positions.get('hollow'));
        rows.push(['「'+pageOf(id).title+'」と余白の星','']);
      }
      for(const star of sky.stars){
        const id=star.page.id,isSelected=constellation.selected.has(id);
        star.element.setAttribute('aria-pressed',String(isSelected));
        star.element.classList.toggle('sky-current',id===constellation.current);
        star.element.classList.toggle('sky-peek',id===peek);
        star.element.classList.toggle('sky-candidate',candidate?.page.id===id&&!isSelected);
      }
      hollow.hidden=!hollowEndpoints;hollowText.hidden=!hollowEndpoints;
      drawnList.replaceChildren();
      for(const [pair,fact] of rows){const item=append(drawnList,'li','',pair);if(fact)append(item,'span','sky-drawn-fact',fact)}
      drawn.hidden=!rows.length;if(!rows.length)drawn.open=false;
      copyButton.hidden=!rows.length;copyStatus.textContent='';manual.hidden=true;
      described.textContent=rows.length?'結んだ線：'+rows.map(([pair,fact])=>pair+(fact?'（'+fact+'）':'')).join('、'):'';
      const looked=peek&&pageOf(peek);
      detailTitle.textContent=looked?looked.title:pages.length?'星に触れると、記事の一節が現れます。':'表示できる星がありません。';
      read.hidden=!looked;if(looked)read.href='#shidoku/'+looked.id;
      connectButton.hidden=!peek||peek===constellation.current;
      connectButton.textContent=constellation.current?'この星へ線をつなぐ':'この星から始める';
      candidateButton.hidden=!candidate;
      if(candidate)candidateButton.setAttribute('aria-label','第三の星を選ぶ：'+candidate.page.title);
      candidateText.textContent=candidate?candidateReason[candidate.evidence]+'：'+candidate.page.title:'';
      candidateEvidence.replaceChildren();
      for(const relation of candidate?.relations??[])append(candidateEvidence,'li','',relationText(relation,candidate.page));
      hollowButton.hidden=!constellation.previous;
      const [,month,day]=(sky.night??'').split('-');
      caption.textContent=(sky.night?'今夜の空（'+Number(month)+'月'+Number(day)+'日）。':'偶然に現れた空。')+NOT_A_MEASURE;
      tonightButton.hidden=Boolean(sky.night);
    }
    // After a line is drawn its two ends are read side by side; otherwise only the star being looked at.
    function shown(){
      const {constellation,peek}=sky;
      if(!peek)return [];
      if(peek===constellation.current&&constellation.previous)return [pageOf(constellation.previous),pageOf(peek)];
      return [pageOf(peek)];
    }
    async function fill(page,cell,text,work){
      const note=message=>{text.textContent=message;text.classList.add('sky-note')};
      if(excerpts.has(page.id)){text.textContent=excerpts.get(page.id);return}
      note('一節を読み込み中…');
      try{
        const body=await readPage(page.id,work);
        if(work.aborted)return;
        const value=routeExcerpt(body.lines,100,3)||'';
        excerpts.set(page.id,value);bodies.set(page.id,bodyText(body));text.classList.remove('sky-note');text.textContent=value;
      }catch{
        if(work.aborted)return;
        note('一節を読み込めませんでした。');
        const retry=button(cell,'もう一度読み込む',()=>{retry.remove();fill(page,cell,text,work)});
      }
    }
    function readPassages(){
      bodyRequest?.abort();
      const request=new AbortController();bodyRequest=request;
      const work=AbortSignal.any([active,request.signal]);
      const list=shown(),pair=list.length===2;
      passages.replaceChildren();passages.classList.toggle('sky-pair',pair);
      pairNote.hidden=!pair;
      galaxyLine.hidden=true;galaxyPair=null;
      if(pair&&snapshot)tellGalaxy(list,work);
      if(pair){
        // Juxtaposition is the observer's act. Only a catalog link is stated as a relation.
        const direction=linkDirection(list[0],list[1]);
        pairNote.textContent='観察者が結んだ二つの一節。'+(direction
          ?relationText({endpoint:list[0],direction},list[1])+'があります。'
          :'試読カタログ上に、二つを結ぶ既存リンクはありません。');
      }
      for(const page of list){
        const cell=append(passages,'div','sky-passage');
        if(pair)append(cell,'p','sky-source',page.title);
        fill(page,cell,append(cell,'p','sky-excerpt'),work);
      }
    }
    // Only a line the observer drew is looked up, and only its length in links is said.
    async function tellGalaxy([earlier,later],work){
      const say=(text,way)=>{galaxyText.textContent=text;galaxyLink.hidden=!way;galaxyLine.hidden=false};
      try{
        const text=galaxyNote((await galaxyWay())(earlier.id,later.id));
        if(work.aborted||!text)return;
        // In 銀河 the observer stands on the star stood on here and the other star is the chosen one.
        galaxyPair=[later.id,earlier.id];say(text,true);
      }catch{
        if(!work.aborted)say('銀河での距離を読み込めませんでした。',false);
      }
    }
    function promptParts(){
      const {constellation,hollowEndpoints}=sky,ids=[];
      for(const id of [...constellation.lines.flat(),...(hollowEndpoints??[])])if(!ids.includes(id))ids.push(id);
      return {ids,
        lines:constellation.lines.map(([a,b])=>({from:pageOf(a).title,to:pageOf(b).title,direction:linkDirection(pageOf(a),pageOf(b))})),
        hollow:(hollowEndpoints??[]).map(id=>pageOf(id).title)};
    }
    function composePrompt({ids,lines,hollow}){
      return analysisPrompt({lines,hollow,articles:ids.map(id=>({title:pageOf(id).title,url:sourceURL(pageOf(id).title),text:bodies.get(id)}))});
    }
    async function copyPrompt(){
      const parts=promptParts();if(!parts.lines.length)return;
      const done=text=>{copyStatus.textContent='コピーしました（記事'+parts.ids.length+'本、約'+text.length+'字）。ChatGPTに貼り付けてください。';manual.hidden=true};
      // If the clipboard is refused, the same words are shown for the observer to copy by hand.
      const byHand=text=>{copyStatus.textContent='コピーできませんでした。下の文面を選択してコピーしてください。';manual.value=text;manual.hidden=false;manual.focus();manual.select()};
      try{
        // Bodies of connected stars are normally already read; writing at once keeps the user's gesture.
        if(parts.ids.some(id=>!bodies.has(id))){
          copyStatus.textContent='記事を読み込み中…';
          await Promise.all(parts.ids.filter(id=>!bodies.has(id)).map(async id=>bodies.set(id,bodyText(await readPage(id,active)))));
        }
      }catch{
        if(!active.aborted)copyStatus.textContent='記事を読み込めませんでした。もう一度お試しください。';
        return;
      }
      const text=composePrompt(parts);
      try{await navigator.clipboard.writeText(text);done(text)}catch{byHand(text)}
    }
    function reset(){
      sky.constellation.clear();sky.candidate=null;sky.hollowEndpoints=null;sky.peek=null;
      draw();readPassages();
    }
    function mount(next){
      sky=next;starLayer.replaceChildren();sky.stars.forEach(show);layout();readPassages();
    }
    function propose(){
      const {constellation}=sky;
      if(!constellation.previous)return;
      const pool=sky.stars.length<MAX_ARTICLE_STARS?pages:sky.stars.map(s=>s.page);
      sky.candidate=thirdStar(pool,pageOf(constellation.previous),pageOf(constellation.current),constellation.selected);
      if(sky.candidate&&!pageOf(sky.candidate.page.id))show(enlist(sky,sky.candidate.page));
      layout();
    }
    // First touch only reveals the star; no line is drawn until the observer asks for one.
    function look(id){
      if(!pageOf(id))return;
      sky.peek=id;draw();readPassages();
    }
    function connect(id){
      if(!pageOf(id))return;
      const fromButton=connectButton.contains(panel.ownerDocument.activeElement);
      const lines=sky.constellation.lines.length,stars=sky.stars.length;
      if(sky.constellation.select(id))propose();
      look(id);
      if(sky.constellation.lines.length>lines)unfold(sky.stars.length>stars);
      // The button that was pressed is now hidden; keep focus on what it acted upon.
      if(fromButton)sky.stars.find(s=>s.page.id===id).element.focus();
    }
    function touch(id){
      if(sky.peek===id&&id!==sky.constellation.current)connect(id);
      else if(sky.peek!==id)look(id);
    }
    function placeHollow(){
      const {constellation}=sky;
      if(!constellation.previous)return;
      sky.hollowEndpoints=[constellation.previous,constellation.current];draw();
    }
    button(tools,'線をほどく',reset);
    // Another sky is there at once; only its appearance takes a moment.
    const arrive=next=>{
      mount(next);
      if(!moving())return;
      field.classList.remove('sky-arriving','sky-from-left','sky-from-right');void field.offsetWidth;field.classList.add('sky-arriving');
    };
    // Looking left or right from where the observer stands replaces the earlier "another sky" link.
    // The sky looked at is there at once and enters from the side the head turns to.
    function turn(step){
      heading+=step;mount(viewAt(heading));
      field.classList.remove('sky-arriving','sky-from-left','sky-from-right');
      if(!moving())return;
      void field.offsetWidth;field.classList.add(step<0?'sky-from-left':'sky-from-right');
    }
    for(const [step,label,path] of [[-1,'左を見る','M14.5 5 8 12l6.5 7'],[1,'右を見る','M9.5 5 16 12l-6.5 7']]){
      const control=panel.ownerDocument.createElement('button');control.type='button';
      control.className='sky-turn '+(step<0?'sky-turn-left':'sky-turn-right');control.setAttribute('aria-label',label);control.title=label;
      control.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+path+'"/></svg>';
      control.addEventListener('click',()=>turn(step));
      if(step<0)field.insertBefore(control,starLayer);else field.append(control);
    }
    const tonightButton=button(tools,'今夜の空',()=>arrive(tonight()));
    const full=append(tools,'button','sky-action sky-fullscreen');full.type='button';
    // The scene is moved, never rebuilt, so the sky and its lines stay as they are; the field's
    // observer redraws the stars for the new size.
    bindFullscreen({scene,root:panel,expanded,button:full,signal:active,
  // The scene stays the panel's first child, where the route readiness check looks for it.
  onChange:big=>{if(!big)panel.prepend(scene)},
      onError:()=>{copyStatus.textContent='全画面表示を切り替えられませんでした。'}});
    // Registered after the fullscreen binding: leaving the tab first restores the scene, then clears it.
    active.addEventListener('abort',()=>panel.replaceChildren(),{once:true});
    // A visit opens on a sky drawn by chance; tonight's shared sky is one press away.
    mount(sky??viewAt(heading));
    const observer=new ResizeObserver(layout);observer.observe(field);
    // The environment's time stops when the page is hidden, the field is out of view, motion is
    // reduced or switched off, and when the tab is left; it resumes without a jump (VDS-MOT-108).
    const view=new IntersectionObserver(entries=>{inView=entries.at(-1).isIntersecting;run()});view.observe(field);
    panel.ownerDocument.addEventListener('visibilitychange',run,{signal:active});
    reduced.addEventListener('change',()=>{if(reduced.matches)settle();run()},{signal:active});
    const unsubscribe=skyMotion?.subscribe(run);
    run();
    active.addEventListener('abort',()=>{
      observer.disconnect();view.disconnect();unsubscribe?.();bodyRequest?.abort();
      if(timer!==null){clearInterval(timer);timer=null}clock.pause();
    },{once:true});
  };
  if(lifecycle)lifecycle.onActivate(activate);else activate(signal);
}
