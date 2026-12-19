// 島の変遷: how the map's islands changed between recorded classifications.
// The model is pure; mountHistory is the only part that touches the DOM.

export const HISTORY_WINDOW=24;
const COLUMN_PX=120,GUTTER_PX=72,PLOT_PX=420,MIN_BLOCK_PX=30,BLOCK_GAP_PX=2,RIBBON_PX=4;

// An island is named by its first topic, as on the map itself.
export function timeline(history){
  if(history?.schemaVersion!==1||!Array.isArray(history.entries))throw Error('Invalid landscape history');
  const steps=history.entries.map(entry=>({asOf:entry.asOf,pages:entry.pages,mapped:entry.mapped,
    islands:entry.islands.map(island=>({name:island.topics[0].name,articles:island.articles,topics:island.topics,lineage:-1}))}));
  const links=steps.map(()=>[]),changes=steps.map(()=>null);
  const home=islands=>new Map(islands.flatMap((island,i)=>island.topics.map(topic=>[topic.name,i])));
  for(let k=1;k<steps.length;k++){
    const was=home(steps[k-1].islands),shared=new Map();
    for(const [topic,to] of home(steps[k].islands)){
      if(!was.has(topic))continue;
      const from=was.get(topic),key=from+' '+to;
      if(!shared.has(key))shared.set(key,{from,to,topics:[]});
      shared.get(key).topics.push(topic);
    }
    links[k]=[...shared.values()].sort((a,b)=>a.from-b.from||a.to-b.to);
  }
  // Colour follows the island, not its rank: lineage is traced back from the newest
  // record, whose islands keep the map's own order. An older island inherits from the
  // newer island that kept its name, otherwise from the one it shares the most topics with.
  let fresh=steps.at(-1)?.islands.length??0;
  steps.at(-1)?.islands.forEach((island,i)=>{island.lineage=i});
  for(let k=steps.length-1;k>0;k--){
    const used=new Set();
    const named=link=>steps[k-1].islands[link.from].name===steps[k].islands[link.to].name?1:0;
    for(const link of [...links[k]].sort((a,b)=>named(b)-named(a)||b.topics.length-a.topics.length||a.to-b.to||a.from-b.from)){
      const older=steps[k-1].islands[link.from],lineage=steps[k].islands[link.to].lineage;
      if(older.lineage<0&&!used.has(lineage)){older.lineage=lineage;used.add(lineage)}
    }
    for(const island of steps[k-1].islands)if(island.lineage<0)island.lineage=fresh++;
  }
  // A topic has moved when it left the island that its former island continued as.
  for(let k=1;k<steps.length;k++){
    const before=steps[k-1].islands,after=steps[k].islands,was=home(before),now=home(after);
    const change={moved:[],appeared:[],vanished:[]};
    for(const [topic,to] of now){
      if(!was.has(topic))change.appeared.push({topic,island:after[to].name});
      else if(before[was.get(topic)].lineage!==after[to].lineage)change.moved.push({topic,from:before[was.get(topic)].name,to:after[to].name});
    }
    for(const [topic,from] of was)if(!now.has(topic))change.vanished.push({topic,island:before[from].name});
    changes[k]=change;
  }
  return {steps,links,changes,current:steps.at(-1)?.islands.length??0};
}

// Block height is proportional to the island's article count on one scale for all
// records, with a floor that keeps the label readable. Columns share a baseline.
export function arrange(steps){
  const total=step=>step.islands.reduce((sum,island)=>sum+island.articles,0);
  const scale=PLOT_PX/Math.max(1,...steps.map(total));
  const columns=steps.map(step=>step.islands.map(island=>Math.max(MIN_BLOCK_PX,island.articles*scale)));
  const span=heights=>heights.reduce((sum,h)=>sum+h,0)+BLOCK_GAP_PX*Math.max(0,heights.length-1);
  const height=Math.max(MIN_BLOCK_PX,...columns.map(span));
  return {height,width:steps.length*COLUMN_PX+Math.max(0,steps.length-1)*GUTTER_PX,
    columns:columns.map((heights,k)=>{
      let y=height-span(heights);
      return heights.map(h=>{const block={x:k*(COLUMN_PX+GUTTER_PX),y,width:COLUMN_PX,height:h};y+=h+BLOCK_GAP_PX;return block});
    })};
}

// One ribbon per pair of islands that share topics; its thickness counts the shared topics.
export function ribbons(links,columns){
  return links.flatMap((step,k)=>{
    if(!k)return [];
    const cursor=(blocks,side)=>blocks.map((block,i)=>{
      const thickness=step.filter(link=>link[side]===i).reduce((sum,link)=>sum+link.topics.length*RIBBON_PX,0);
      return block.y+Math.max(0,(block.height-thickness)/2);
    });
    const left=cursor(columns[k-1],'from'),right=cursor(columns[k],'to');
    return step.map(link=>{
      const t=link.topics.length*RIBBON_PX,a=columns[k-1][link.from],b=columns[k][link.to];
      const x0=a.x+a.width,x1=b.x,y0=left[link.from],y1=right[link.to],mid=(x0+x1)/2;
      left[link.from]+=t;right[link.to]+=t;
      return {...link,step:k,d:`M${x0} ${y0}C${mid} ${y0} ${mid} ${y1} ${x1} ${y1}V${y1+t}C${mid} ${y1+t} ${mid} ${y0+t} ${x0} ${y0+t}Z`};
    });
  });
}

const zone={timeZone:'Asia/Tokyo'};
const day=new Intl.DateTimeFormat('ja-JP',{...zone,month:'long',day:'numeric'});
const moment=new Intl.DateTimeFormat('ja-JP',{...zone,year:'numeric',month:'long',day:'numeric',hour:'2-digit',minute:'2-digit'});
export const dayLabel=asOf=>day.format(new Date(asOf*1000));
export const momentLabel=asOf=>moment.format(new Date(asOf*1000));

// Sentences for one record's change from the record before it.
export function describe(change){
  if(!change)return [];
  const list=(items,text)=>items.map(text).join('、');
  const lines=[];
  if(change.moved.length)lines.push(['島を移った話題',list(change.moved,m=>`${m.topic}（${m.from} → ${m.to}）`)]);
  if(change.appeared.length)lines.push(['新しく現れた話題',list(change.appeared,a=>`${a.topic}（${a.island}）`)]);
  if(change.vanished.length)lines.push(['見えなくなった話題',list(change.vanished,v=>`${v.topic}（${v.island}）`)]);
  return lines;
}

const styles=`
.history{--h0:light-dark(#27785d,#6bc8a0);--h1:light-dark(#ad760d,#e7bd69);--h2:light-dark(#b95d4b,#e89b8a);--h3:light-dark(#386ca3,#84b6e7);
--h4:light-dark(#966294,#e6a8cc);--h5:light-dark(#31797c,#addfe0);--hx:var(--vv-subtle);
margin-top:24px;border-top:1px solid var(--vv-rule);font:15px/1.6 var(--vv-sans);color:var(--vv-ink)}
.history .subhead{display:flex;align-items:baseline;justify-content:space-between;gap:10px;min-height:49px}
.history h3{margin:0;font:600 19px/1.35 var(--vv-sans)}
.history h4{margin:0 0 2px;font:600 16px/1.5 var(--vv-sans)}
.history p{margin:0}
.history .note,.history .counts{color:var(--vv-subtle);font-size:13px}
.history .body{display:grid;gap:16px 32px;margin-top:12px}
@media(min-width:900px){.history .body{grid-template-columns:minmax(0,auto) minmax(320px,1fr);align-items:start}}
.history .scroller{overflow-x:auto;max-width:100%;padding:2px 2px 10px;scrollbar-width:thin;scrollbar-color:var(--vv-rule) transparent}
.history .scroller:focus-visible{outline:2px solid var(--vv-accent);outline-offset:2px}
.history .plot{position:relative}
.history svg{position:absolute;left:0;overflow:visible}
.history path{fill:var(--vv-ink);opacity:.16}
.history path.on{opacity:.34}
.history .when{position:absolute;top:0;display:flex;flex-direction:column;align-items:flex-start;justify-content:center;min-height:44px;padding:2px 6px;
appearance:none;border:0;border-bottom:2px solid transparent;border-radius:0;background:transparent;font:inherit;font-size:13px;line-height:1.35;color:var(--vv-subtle);text-align:left;cursor:pointer}
.history .when:hover{color:var(--vv-ink)}
.history .when[aria-pressed=true]{color:var(--vv-ink);font-weight:600;border-bottom-color:var(--vv-accent)}
.history .when small{font-size:12px;font-weight:400;color:var(--vv-subtle);font-variant-numeric:tabular-nums}
.history .block{position:absolute;display:flex;flex-direction:column;justify-content:center;padding:0 8px;overflow:hidden;border-radius:4px;
border-inline-start:3px solid var(--tone);background:color-mix(in srgb,var(--tone) 20%,var(--vv-paper));font-size:13px;line-height:1.3}
.history .block b{font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.history .block small{font-size:12px;color:var(--vv-subtle);font-variant-numeric:tabular-nums}
.history .col:not(.on) .block{background:color-mix(in srgb,var(--tone) 11%,var(--vv-paper))}
.history dl{margin:12px 0 0;display:grid;gap:8px}
.history dt{font-size:13px;color:var(--vv-subtle)}
.history dd{margin:0;overflow-wrap:anywhere}
.history table{width:100%;margin-top:16px;border-collapse:collapse;font-size:14px}
.history caption{text-align:left;font-size:13px;color:var(--vv-subtle);padding-bottom:4px}
.history th,.history td{padding:6px 8px 6px 0;border-top:1px solid color-mix(in srgb,var(--vv-rule) 45%,transparent);text-align:left;vertical-align:top;font-weight:400}
.history thead th{font-size:12px;color:var(--vv-subtle);border-top:0}
.history tbody th{white-space:nowrap}
.history tbody th i{display:inline-block;width:10px;height:10px;margin-inline-end:6px;border-radius:2px;background:var(--tone)}
.history td.n{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}
.history td span{white-space:nowrap}
.history td span small{font-size:12px;color:var(--vv-subtle);font-variant-numeric:tabular-nums}
`;

// load(signal) resolves to the published landscape history. The section stays
// hidden until there is something to show; a failed load says so in place.
export function mountHistory(section,load,signal){
  const make=(tag,text='',cls='')=>Object.assign(document.createElement(tag),{textContent:text,className:cls});
  section.className='history';section.hidden=true;
  const style=make('style',styles),status=make('p','','note');
  load(signal).then(history=>{
    if(signal.aborted)return;
    const model=timeline(history);
    if(!model.steps.length)return;
    render(model);section.hidden=false;
  }).catch(error=>{
    if(signal.aborted||error?.name==='AbortError')return;
    status.textContent='島の変遷を読み込めませんでした。';
    section.replaceChildren(style,status);section.hidden=false;
  });

  function render(model){
    const all=model.steps,first=Math.max(0,all.length-HISTORY_WINDOW),steps=all.slice(first);
    const links=model.links.slice(first).map((step,k)=>k?step:[]);
    const plan=arrange(steps),tone=island=>`var(--h${island.lineage<model.current?island.lineage%6:'x'})`;
    const head=make('div','','subhead');
    head.append(make('h3','島の変遷'),make('small',all.length+'回の記録'+(first?`（直近${HISTORY_WINDOW}回を表示）`:'')));
    const note=make('p','ブロックの高さは島の記事数。帯は前後の記録で同じ話題を含む島を結び、太いほど共通の話題が多い。','note');
    const scroller=make('div','','scroller'),plot=make('div','','plot'),detail=make('div','','detail');
    scroller.tabIndex=0;scroller.setAttribute('role','group');scroller.setAttribute('aria-label','島の変遷の図。横に並ぶ記録を選ぶと内訳を表示します');
    detail.setAttribute('aria-live','polite');
    const top=48;
    plot.style.width=plan.width+'px';plot.style.height=top+plan.height+'px';
    const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
    svg.setAttribute('width',plan.width);svg.setAttribute('height',plan.height);svg.style.top=top+'px';svg.setAttribute('aria-hidden','true');
    const paths=ribbons(links,plan.columns).map(ribbon=>{
      const path=document.createElementNS('http://www.w3.org/2000/svg','path'),title=document.createElementNS('http://www.w3.org/2000/svg','title');
      const from=steps[ribbon.step-1].islands[ribbon.from].name,to=steps[ribbon.step].islands[ribbon.to].name;
      title.textContent=`${from} → ${to}：${ribbon.topics.join('、')}`;
      path.setAttribute('d',ribbon.d);path.append(title);svg.append(path);
      return {path,step:ribbon.step};
    });
    plot.append(svg);
    const columns=steps.map((step,k)=>{
      const col=make('div','','col'),when=make('button','','when');
      when.type='button';when.style.left=plan.columns[k][0]?.x+'px';when.style.width=COLUMN_PX+'px';
      when.append(make('span',dayLabel(step.asOf)),make('small',step.pages+'記事'));
      when.onclick=()=>select(k);
      col.append(when);
      step.islands.forEach((island,i)=>{
        const box=plan.columns[k][i],block=make('div','','block');
        Object.assign(block.style,{left:box.x+'px',top:top+box.y+'px',width:box.width+'px',height:box.height+'px'});
        block.style.setProperty('--tone',tone(island));
        block.title=`${island.name}（${island.articles}記事）：${island.topics.map(t=>t.name).join('、')}`;
        block.append(make('b',island.name),make('small',island.articles+'記事'));
        col.append(block);
      });
      plot.append(col);
      return {col,when};
    });
    scroller.append(plot);
    const body=make('div','','body');body.append(scroller,detail);
    section.replaceChildren(style,head,note,body);

    function select(k){
      columns.forEach(({col,when},i)=>{col.classList.toggle('on',i===k);when.setAttribute('aria-pressed',String(i===k))});
      paths.forEach(({path,step})=>path.classList.toggle('on',step===k));
      const step=steps[k],change=model.changes[first+k],previous=all[first+k-1];
      const title=make('h4',momentLabel(step.asOf)+' の地図');
      const counts=make('p',`${step.pages}記事のうち ${step.mapped}記事 · ${step.islands.length}島`,'counts');
      const parts=[title,counts];
      if(previous){
        const list=make('dl'),lines=describe(change);
        list.append(make('dt',`前の記録（${dayLabel(previous.asOf)}）から`),
          make('dd',`${previous.pages}記事 → ${step.pages}記事、${previous.islands.length}島 → ${step.islands.length}島`));
        if(!lines.length)list.append(make('dd','話題の構成は同じで、記事数だけが変わりました。'));
        for(const [label,text] of lines)list.append(make('dt',label),make('dd',text));
        parts.push(list);
      }
      const table=make('table'),thead=make('thead'),tbody=make('tbody'),row=make('tr');
      table.append(make('caption','島と話題'));
      for(const label of ['島','記事','話題（記事数）']){const th=make('th',label);th.scope='col';row.append(th)}
      row.children[1].style.textAlign='right';thead.append(row);
      for(const island of step.islands){
        const tr=make('tr'),th=make('th'),mark=make('i'),topics=make('td');
        th.scope='row';mark.style.setProperty('--tone',tone(island));th.append(mark,island.name);
        island.topics.forEach((topic,i)=>{
          const item=make('span',topic.name);item.append(make('small',' '+topic.articles));
          topics.append(item,i<island.topics.length-1?'、':'');
        });
        tr.append(th,make('td',String(island.articles),'n'),topics);tbody.append(tr);
      }
      table.append(thead,tbody);parts.push(table);
      detail.replaceChildren(...parts);
    }
    select(steps.length-1);
    // Newest record is at the right edge.
    queueMicrotask(()=>{scroller.scrollLeft=scroller.scrollWidth});
  }
}
