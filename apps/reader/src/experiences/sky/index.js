import {sampleSky,thirdStar,createConstellation,starPosition,skySlots,MAX_ARTICLE_STARS} from './model.js?v=sky2';

const svgNS='http://www.w3.org/2000/svg';
const candidateReason=['偶然に出会う星・関係は未確定','片方と既存リンクがある星','両方と既存リンクがある星'];
const append=(parent,tag,className,text)=>{
  const element=parent.ownerDocument.createElement(tag);
  if(className)element.className=className;
  if(text)element.textContent=text;
  parent.append(element);return element;
};
function button(parent,text,action){
  const el=append(parent,'button','sky-action',text);el.type='button';el.addEventListener('click',action);return el;
}
function line(svg,a,b){
  const el=svg.ownerDocument.createElementNS(svgNS,'line');
  for(const [key,value] of Object.entries({x1:a.x,y1:a.y,x2:b.x,y2:b.y}))el.setAttribute(key,value);
  el.setAttribute('vector-effect','non-scaling-stroke');svg.append(el);
}

export function mountSky(panel,pages,{lifecycle,signal,readPage,routeExcerpt}){
  const activate=active=>{
    active.addEventListener('abort',()=>panel.replaceChildren(),{once:true});
    const scene=panel.ownerDocument.createElement('div');scene.className='sky-scene';panel.replaceChildren(scene);
    const header=append(scene,'div','sky-header');
    append(header,'p','sky-hint','星を選び、次の星へ線をつなぐ。');
    const tools=append(header,'div','sky-tools');
    const field=append(scene,'div','sky-field');field.setAttribute('aria-label','星空');
    const dust=append(field,'div','sky-dust');dust.setAttribute('aria-hidden','true');
    const connections=field.ownerDocument.createElementNS(svgNS,'svg');
    connections.setAttribute('viewBox','0 0 100 100');connections.setAttribute('preserveAspectRatio','none');
    connections.setAttribute('aria-hidden','true');connections.classList.add('sky-lines');field.append(connections);
    const starLayer=append(field,'div','sky-stars');
    const hollow=append(field,'div','sky-hollow');hollow.hidden=true;hollow.setAttribute('aria-hidden','true');
    const dock=append(scene,'div','sky-dock');
    const detail=append(dock,'div','sky-detail');
    const detailTitle=append(detail,'p','sky-title','気になる星を選ぶ');
    const excerpt=append(detail,'p','sky-excerpt','');
    excerpt.setAttribute('aria-live','polite');
    const read=append(detail,'a','sky-action sky-read','試読する');read.hidden=true;
    const right=append(dock,'div','sky-next');
    const candidateText=append(right,'p','sky-candidate-text','');
    candidateText.setAttribute('role','status');
    const candidateButton=button(right,'第三の星を選ぶ',()=>candidate&&select(candidate.page.id));
    candidateButton.hidden=true;
    const hollowButton=button(right,'余白に星を置く',()=>placeHollow());
    hollowButton.hidden=true;
    const hollowText=append(right,'p','sky-hollow-text','まだ名前のない認識');hollowText.hidden=true;
    const constellation=createConstellation();
    let slots=skySlots(),stars=[],candidate=null,hollowEndpoints=null,bodyRequest=null;
    const positions=new Map();
    let compact=false;

    // Decoration is not data. It is never interactive or a measure of article quality.
    for(let i=0;i<250;i++){
      const speck=append(dust,'span','sky-speck');
      speck.style.cssText='left:'+Math.random()*100+'%;top:'+Math.random()*100+'%;opacity:'+(0.09+Math.random()*.34)+';--s:'+(0.6+Math.random()*1.4)+'px';
    }
    function addStar(page){
      const element=append(starLayer,'button','sky-star');element.type='button';
      element.setAttribute('aria-label',page.title);element.setAttribute('aria-pressed','false');element.dataset.starId=page.id;
      element.style.setProperty('--point',String(3.4+Math.random()*2)+'px');
      element.style.setProperty('--glimmer',String(.82+Math.random()*.18));
      append(element,'span','sky-dot').setAttribute('aria-hidden','true');
      const label=append(element,'span','sky-star-label',page.title);label.setAttribute('aria-hidden','true');
      element.addEventListener('click',()=>select(page.id));
      const star={page,element,jx:Math.random()-.5,jy:Math.random()-.5};
      stars.push(star);return star;
    }
    function layout(){
      compact=field.clientWidth<610;
      positions.clear();
      const cellWidth=field.clientWidth/(compact?4:6),cellHeight=field.clientHeight/(compact?6:4);
      const jitter=size=>Math.min(.86,Math.max(0,1-52/Math.max(1,size)));
      stars.forEach((star,i)=>{
        const p=starPosition(slots[i],compact,star.jx*jitter(cellWidth),star.jy*jitter(cellHeight));
        positions.set(star.page.id,p);
        star.element.style.left=p.x+'%';star.element.style.top=p.y+'%';
        star.element.classList.toggle('label-left',p.x>65);
      });
      const p=starPosition(slots[23],compact);
      hollow.style.left=p.x+'%';hollow.style.top=p.y+'%';positions.set('hollow',p);
      draw();
    }
    function draw(){
      connections.replaceChildren();
      for(const [a,b] of constellation.lines){if(positions.has(a)&&positions.has(b))line(connections,positions.get(a),positions.get(b))}
      if(hollowEndpoints)for(const id of hollowEndpoints){if(positions.has(id))line(connections,positions.get(id),positions.get('hollow'))}
      for(const star of stars){
        const id=star.page.id,isSelected=constellation.selected.has(id);
        star.element.setAttribute('aria-pressed',String(isSelected));
        star.element.classList.toggle('sky-current',id===constellation.current);
        star.element.classList.toggle('sky-candidate',candidate?.page.id===id&&!isSelected);
      }
      hollow.hidden=!hollowEndpoints;hollowText.hidden=!hollowEndpoints;
    }
    function reset(){
      bodyRequest?.abort();bodyRequest=null;constellation.clear();candidate=null;hollowEndpoints=null;
      detailTitle.textContent=pages.length?'星に触れると、記事の一節が現れます。':'表示できる星がありません。';
      excerpt.textContent='';read.hidden=true;candidateButton.hidden=true;hollowButton.hidden=true;
      candidateText.textContent='';draw();
    }
    function newSky(){
      reset();starLayer.replaceChildren();stars=[];slots=skySlots();sampleSky(pages).forEach(addStar);layout();
    }
    function propose(){
      if(!constellation.previous)return;
      const a=stars.find(s=>s.page.id===constellation.previous).page;
      const b=stars.find(s=>s.page.id===constellation.current).page;
      let pool=stars.length<MAX_ARTICLE_STARS?pages:stars.map(s=>s.page);
      candidate=thirdStar(pool,a,b,constellation.selected);
      if(candidate&&!stars.some(s=>s.page.id===candidate.page.id))addStar(candidate.page);
      candidateButton.hidden=!candidate;
      if(candidate)candidateButton.setAttribute('aria-label','第三の星を選ぶ：'+candidate.page.title);
      candidateText.textContent=candidate?candidateReason[candidate.evidence]+'：'+candidate.page.title:'';
      hollowButton.hidden=false;layout();
    }
    async function preview(page){
      bodyRequest?.abort();
      const request=new AbortController();bodyRequest=request;
      const work=AbortSignal.any([active,request.signal]);
      detailTitle.textContent=page.title;excerpt.textContent='一節を読み込み中…';
      read.href='#shidoku/'+page.id;read.hidden=false;
      try{
        const body=await readPage(page.id,work);
        if(!work.aborted)excerpt.textContent=routeExcerpt(body.lines,100,3)||'';
      }catch{
        if(!work.aborted)excerpt.textContent='一節を読み込めませんでした。';
      }
    }
    function select(id){
      const star=stars.find(s=>s.page.id===id);if(!star)return;
      if(constellation.select(id))propose();
      draw();preview(star.page);
    }
    function placeHollow(){
      if(!constellation.previous)return;
      hollowEndpoints=[constellation.previous,constellation.current];draw();
    }
    button(tools,'線をほどく',reset);button(tools,'別の空',newSky);
    newSky();
    window.addEventListener('pagehide',reset,{signal:active});
    const observer=new ResizeObserver(layout);observer.observe(field);
    active.addEventListener('abort',()=>{observer.disconnect();bodyRequest?.abort()},{once:true});
  };
  if(lifecycle)lifecycle.onActivate(activate);else activate(signal);
}
