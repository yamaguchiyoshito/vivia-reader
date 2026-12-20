// 路線の変遷: how the rail's stations, sections and networks changed between
// recorded syncs. The model is pure; mountHistory is the only part that touches the DOM.

export const HISTORY_WINDOW=24,LIST_LIMIT=12;

const zone={timeZone:'Asia/Tokyo'};
const moment=new Intl.DateTimeFormat('ja-JP',{...zone,year:'numeric',month:'long',day:'numeric',hour:'2-digit',minute:'2-digit'});
export const momentLabel=asOf=>moment.format(new Date(asOf*1000));
const count=new Intl.NumberFormat('ja-JP'),signed=n=>(n>0?'+':n<0?'−':'±')+count.format(Math.abs(n));

// Titles contain commas themselves, so every item is kept apart instead of joined into a sentence.
const listed=(items,text,unit)=>[...items.slice(0,LIST_LIMIT).map(text),...(items.length>LIST_LIMIT?[`ほか${items.length-LIST_LIMIT}${unit}`]:[])];
// One labelled list per kind of change from the record before.
export function describe(change,resized=[]){
  if(!change)return [];
  const lines=[];
  if(change.opened.length)lines.push(['開通した区間',listed(change.opened,([a,b])=>`${a} — ${b}`,'区間')]);
  if(change.closed.length)lines.push(['なくなった区間',listed(change.closed,([a,b])=>`${a} — ${b}`,'区間')]);
  if(change.merged.length)lines.push(['つながった路線網',listed(change.merged,m=>`${m.from.join(' と ')} → ${m.into}`,'件')]);
  if(change.split.length)lines.push(['分かれた路線網',listed(change.split,s=>`${s.from} → ${s.into.join(' と ')}`,'件')]);
  if(change.founded.length)lines.push(['新しい路線網',listed(change.founded,name=>name,'路線網')]);
  if(change.dissolved.length)lines.push(['なくなった路線網',listed(change.dissolved,name=>name,'路線網')]);
  if(resized.length)lines.push(['駅の数が変わった路線網',listed(resized,r=>`${r.name}（${r.from}駅 → ${r.to}駅）`,'路線網')]);
  return lines;
}

// Records newest first. A network is compared with the network of the same name in the record before.
export function chronicle(history){
  if(history?.schemaVersion!==1||!Array.isArray(history.entries))throw Error('Invalid rail history');
  const records=history.entries.map((entry,k)=>{
    const before=history.entries[k-1],largest=entry.networks[0]??null;
    const sizes=new Map((before?.networks??[]).map(([name,stations])=>[name,stations]));
    const resized=before?entry.networks.filter(([name,stations])=>sizes.has(name)&&sizes.get(name)!==stations)
      .map(([name,stations])=>({name,from:sizes.get(name),to:stations})):[];
    return {asOf:entry.asOf,stations:entry.stations,connected:entry.connected,singles:entry.stations-entry.connected,sections:entry.sections,
      networks:entry.networks.length,largest:largest&&{name:largest[0],stations:largest[1]},
      delta:before?{stations:entry.stations-before.stations,sections:entry.sections-before.sections,networks:entry.networks.length-before.networks.length}:null,
      compared:Boolean(before&&entry.change),lines:before?describe(entry.change,resized):[]};
  });
  return {total:records.length,records:records.slice(-HISTORY_WINDOW).reverse()};
}

// 駅と区間の増え方: both series count additions since the first record, so they share
// one axis and the distance between the lines is the stations not yet joined by sections.
export const SERIES=Object.freeze([['stations','駅'],['sections','区間']]);
export function growth(history){
  if(history?.schemaVersion!==1||!Array.isArray(history.entries))throw Error('Invalid rail history');
  const first=history.entries[0];
  if(history.entries.length<2)return null;
  return history.entries.map(entry=>({asOf:entry.asOf,stations:entry.stations-first.stations,sections:entry.sections-first.sections,
    connected:entry.connected-first.connected,totals:{stations:entry.stations,sections:entry.sections}}));
}
const PLOT={height:200,left:40,right:92,top:14,bottom:30,labelGap:18,markerLimit:40};
const step=span=>{const raw=span/3,power=10**Math.floor(Math.log10(raw)),unit=raw/power;return Math.max(1,(unit<=1?1:unit<=2?2:unit<=5?5:10)*power)};
// Geometry for one width. Time runs on a real scale; the value axis always includes zero.
export function plot(points,width){
  const {height,left,right,top,bottom,labelGap}=PLOT,values=points.flatMap(p=>SERIES.map(([key])=>p[key]));
  const unit=step(Math.max(1,Math.max(0,...values)-Math.min(0,...values)));
  const low=Math.floor(Math.min(0,...values)/unit)*unit,high=Math.max(unit,Math.ceil(Math.max(0,...values)/unit)*unit);
  const from=points[0].asOf,span=Math.max(1,points.at(-1).asOf-from),inner=Math.max(1,width-left-right);
  const x=asOf=>left+(asOf-from)/span*inner,y=value=>top+(high-value)/(high-low)*(height-top-bottom);
  const ticks=[];for(let value=low;value<=high;value+=unit)ticks.push({value,y:y(value)});
  const last=points.at(-1),ends=SERIES.map(([key,name])=>({key,text:name+' '+signed(last[key]),at:y(last[key]),y:y(last[key])})).sort((a,b)=>a.y-b.y);
  // End labels keep a readable distance and stay inside the plot.
  if(ends[1].y-ends[0].y<labelGap){const middle=(ends[0].y+ends[1].y)/2;ends[0].y=middle-labelGap/2;ends[1].y=middle+labelGap/2}
  const shift=Math.max(0,top-ends[0].y)-Math.max(0,ends[1].y-(height-bottom));for(const end of ends)end.y+=shift;
  return {width,height,left,right:width-right,base:height-bottom,zero:y(0),ticks,ends,
    lines:Object.fromEntries(SERIES.map(([key])=>[key,points.map((p,i)=>(i?'L':'M')+x(p.asOf).toFixed(1)+' '+y(p[key]).toFixed(1)).join('')])),
    marks:points.map(p=>({x:x(p.asOf),...Object.fromEntries(SERIES.map(([key])=>[key,y(p[key])]))}))};
}
export const nearest=(marks,x)=>marks.reduce((best,mark,i)=>Math.abs(mark.x-x)<Math.abs(marks[best].x-x)?i:best,0);

const styles=`
.history{margin-top:24px;border-top:1px solid var(--vv-rule);font:15px/1.6 var(--vv-sans);color:var(--vv-ink)}
.history .subhead{display:flex;align-items:baseline;justify-content:space-between;gap:10px;min-height:49px}
.history h3{margin:0;font:600 19px/1.35 var(--vv-sans)}
.history h4{margin:0;font:600 16px/1.5 var(--vv-sans)}
.history p{margin:0}
.history .note,.history small{color:var(--vv-muted);font-size:13px}
.history ol{list-style:none;margin:12px 0 0;padding:0}
.history li{display:grid;gap:4px 32px;padding:12px 0;border-top:1px solid color-mix(in srgb,var(--vv-rule) 45%,transparent)}
@media(min-width:900px){.history li{grid-template-columns:minmax(260px,1fr) minmax(0,2fr);align-items:start}}
.history .counts{display:flex;flex-wrap:wrap;gap:2px 16px;margin-top:2px;font-size:14px;font-variant-numeric:tabular-nums}
.history .counts span{white-space:nowrap}
.history .counts i{font-style:normal;font-size:13px;color:var(--vv-muted)}
.history .growth{--stations:light-dark(#386ca3,#5b9fe3);--sections:light-dark(#ad760d,#bf8a22);margin:12px 0 4px}
.history .growth .plot{position:relative;margin-top:8px;outline-offset:2px}
.history .growth .plot:focus-visible{outline:2px solid var(--vv-ink)}
.history .growth svg{display:block;overflow:visible}
.history .growth text{font:12px/1 var(--vv-sans);fill:var(--vv-muted);font-variant-numeric:tabular-nums}
.history .growth .end{font-size:13px;fill:var(--vv-ink)}
.history .growth .grid{stroke:color-mix(in srgb,var(--vv-rule) 40%,transparent);stroke-width:1}
.history .growth .zero{stroke:var(--vv-rule)}
.history .growth .line{fill:none;stroke-width:2;stroke-linejoin:round;stroke-linecap:round}
.history .growth .stations{stroke:var(--stations)}.history .growth .sections{stroke:var(--sections)}
.history .growth circle{stroke:var(--vv-paper);stroke-width:2}
.history .growth circle.stations,.history .growth i.stations{fill:var(--stations);background:var(--stations)}
.history .growth circle.sections,.history .growth i.sections{fill:var(--sections);background:var(--sections)}
.history .growth .cursor{stroke:var(--vv-ink);stroke-width:1;opacity:.45}
.history .growth .tip{position:absolute;top:0;z-index:1;min-width:150px;padding:6px 10px;border:1px solid var(--vv-rule);border-radius:4px;
background:var(--vv-paper);font-size:13px;line-height:1.5;pointer-events:none;font-variant-numeric:tabular-nums}
.history .growth .tip b{display:block;font-weight:600}
.history .growth .tip span{display:flex;align-items:center;gap:6px;white-space:nowrap}
.history .growth .tip i{width:10px;height:2px;flex:none}
.history dl{margin:0}
.history dt{font-size:13px;color:var(--vv-muted)}
.history dd+dt{margin-top:8px}
.history dd{margin:0;overflow-wrap:anywhere}
`;

const SVG='http://www.w3.org/2000/svg';
// The chart is drawn for its container's width and returns its redraw function: the rail
// calls it from its own size handling, so this view adds no observer of its own.
// The list below the chart is its table view.
function mountGrowth(figure,points,signal){
  const make=(tag,text='',cls='')=>Object.assign(document.createElement(tag),{textContent:text,className:cls});
  const draw=(tag,attrs,cls='')=>{const node=document.createElementNS(SVG,tag);for(const [k,v] of Object.entries(attrs))node.setAttribute(k,v);if(cls)node.setAttribute('class',cls);return node};
  const last=points.at(-1),box=make('div','','plot'),tip=make('div','','tip');
  figure.className='growth';
  figure.append(make('h4','駅と区間の増え方'),
    make('p',`記録の始まり（${momentLabel(points[0].asOf)}）から、駅は${signed(last.stations)}、区間は${signed(last.sections)}。路線につながる駅は${signed(last.connected)}。`),
    make('p','2本の線の開きが、まだ区間で結ばれていない駅の増加。','note'),box);
  box.tabIndex=0;box.setAttribute('role','group');box.setAttribute('aria-label','駅と区間の増え方の図。左右の矢印キーで記録を選ぶと数値を表示します。数値は下の一覧にもあります');
  tip.hidden=true;tip.setAttribute('aria-live','polite');
  let geometry=null,cursor=null,chosen=-1;
  function render(){
    const width=Math.floor(box.clientWidth);if(!width||geometry?.width===width)return;
    geometry=plot(points,width);
    const svg=draw('svg',{width,height:geometry.height,viewBox:`0 0 ${width} ${geometry.height}`,'aria-hidden':'true'});
    for(const tick of geometry.ticks){
      svg.append(draw('line',{x1:geometry.left,x2:geometry.right,y1:tick.y,y2:tick.y},tick.value?'grid':'grid zero'));
      const label=draw('text',{x:geometry.left-8,y:tick.y+4,'text-anchor':'end'});label.textContent=tick.value?signed(tick.value):'0';svg.append(label);
    }
    [[points[0],geometry.left,'start'],[last,geometry.right,'end']].forEach(([point,x,anchor])=>{
      // The closing label repeats the date only when the records span more than one day.
      const text=momentLabel(point.asOf).replace(/^\d+年/,''),day=text.split(' ')[0];
      const label=draw('text',{x,y:geometry.base+20,'text-anchor':anchor});
      label.textContent=point===last&&momentLabel(points[0].asOf).includes(day+' ')?text.slice(day.length+1):text;svg.append(label)});
    cursor=draw('line',{y1:PLOT.top,y2:geometry.base,visibility:'hidden'},'cursor');svg.append(cursor);
    for(const [key] of SERIES)svg.append(draw('path',{d:geometry.lines[key]},'line '+key));
    if(points.length<=PLOT.markerLimit)for(const mark of geometry.marks)for(const [key] of SERIES)svg.append(draw('circle',{cx:mark.x,cy:mark[key],r:4},key));
    for(const end of geometry.ends){
      svg.append(draw('line',{x1:geometry.right+6,x2:geometry.right+12,y1:end.at,y2:end.y},'line '+end.key));
      const label=draw('text',{x:geometry.right+16,y:end.y+4},'end');label.textContent=end.text;svg.append(label);
    }
    box.replaceChildren(svg,tip);show(chosen);
  }
  function show(i){
    chosen=i;if(!geometry||!cursor)return;
    if(i<0){tip.hidden=true;cursor.setAttribute('visibility','hidden');return}
    const point=points[i],mark=geometry.marks[i];
    cursor.setAttribute('x1',mark.x);cursor.setAttribute('x2',mark.x);cursor.setAttribute('visibility','visible');
    tip.replaceChildren(make('b',momentLabel(point.asOf)),...SERIES.map(([key,name])=>{
      const row=make('span');row.append(make('i','',key),`${name} ${signed(point[key])}（${count.format(point.totals[key])}）`);return row}));
    tip.hidden=false;
    // Beside the chosen record, on the side with more room, so the record itself stays visible.
    const wide=tip.offsetWidth,side=mark.x>geometry.width/2?mark.x-wide-12:mark.x+12;
    tip.style.left=Math.max(0,Math.min(geometry.width-wide,side))+'px';
  }
  box.addEventListener('pointermove',e=>{if(geometry)show(nearest(geometry.marks,e.clientX-box.getBoundingClientRect().left))},{signal});
  box.addEventListener('pointerleave',()=>{if(box!==box.getRootNode().activeElement)show(-1)},{signal});
  box.addEventListener('focus',()=>{if(chosen<0)show(points.length-1)},{signal});
  box.addEventListener('blur',()=>show(-1),{signal});
  box.addEventListener('keydown',e=>{
    const move={ArrowLeft:-1,ArrowRight:1}[e.key];if(!move)return;
    e.preventDefault();show(Math.max(0,Math.min(points.length-1,(chosen<0?points.length-1:chosen)+move)));
  },{signal});
  render();
  return render;
}

// load(signal) resolves to the published rail history. The section stays
// hidden until there is something to show; a failed load says so in place.
// Returns {resize}: call it when the section's width may have changed or it became visible.
export function mountHistory(section,load,signal){
  let redraw=null;
  const make=(tag,text='',cls='')=>Object.assign(document.createElement(tag),{textContent:text,className:cls});
  section.className='history';section.hidden=true;
  const style=make('style',styles);
  load(signal).then(history=>{
    if(signal.aborted)return;
    const model=chronicle(history);
    if(!model.records.length)return;
    const head=make('div','','subhead');
    head.append(make('h3','路線の変遷'),make('small',model.total+'回の記録'+(model.total>model.records.length?`（直近${HISTORY_WINDOW}回を表示）`:'')));
    const note=make('p','駅・区間・路線網のいずれかが変わった同期ごとの記録。路線網は、つながる駅が最も多い駅の名前で呼ぶ。','note');
    const list=make('ol');
    for(const record of model.records){
      const item=make('li'),summary=make('div'),counts=make('p','','counts');
      const figure=(text,delta)=>{const span=make('span',text);if(delta)span.append(' ',make('i',signed(delta)));counts.append(span)};
      figure(count.format(record.stations)+'駅',record.delta?.stations);
      figure(count.format(record.sections)+'区間',record.delta?.sections);
      figure(count.format(record.networks)+'路線網',record.delta?.networks);
      figure('単独'+count.format(record.singles)+'駅');
      summary.append(make('h4',momentLabel(record.asOf)),counts);
      if(record.largest)summary.append(make('p',`最大の路線網は ${record.largest.name}（${count.format(record.largest.stations)}駅）`,'note'));
      const detail=make('dl');
      if(!record.delta)detail.append(make('dd','記録の始まり。','note'));
      else if(!record.compared)detail.append(make('dd','この記録には前回との差分がありません。','note'));
      else if(!record.lines.length)detail.append(make('dd','区間と路線網は同じで、駅の数だけが変わりました。'));
      for(const [label,items] of record.lines)detail.append(make('dt',label),...items.map(text=>make('dd',text)));
      item.append(summary,detail);list.append(item);
    }
    const points=growth(history),figure=make('div');
    section.replaceChildren(style,head,note,...(points?[figure]:[]),list);section.hidden=false;
    if(points)redraw=mountGrowth(figure,points,signal);
  }).catch(error=>{
    if(signal.aborted||error?.name==='AbortError')return;
    section.replaceChildren(style,make('p','路線の変遷を読み込めませんでした。','note'));section.hidden=false;
  });
  return {resize:()=>redraw?.()};
}
