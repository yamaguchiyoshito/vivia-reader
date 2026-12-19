// 路線の変遷: how the rail's stations, sections and networks changed between
// recorded syncs. The model is pure; mountHistory is the only part that touches the DOM.

export const HISTORY_WINDOW=24,LIST_LIMIT=12;

const zone={timeZone:'Asia/Tokyo'};
const moment=new Intl.DateTimeFormat('ja-JP',{...zone,year:'numeric',month:'long',day:'numeric',hour:'2-digit',minute:'2-digit'});
export const momentLabel=asOf=>moment.format(new Date(asOf*1000));
const count=new Intl.NumberFormat('ja-JP'),signed=n=>(n>0?'+':'−')+count.format(Math.abs(n));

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

const styles=`
.history{margin-top:24px;border-top:1px solid var(--vv-rule);font:15px/1.6 var(--vv-sans);color:var(--vv-ink)}
.history .subhead{display:flex;align-items:baseline;justify-content:space-between;gap:10px;min-height:49px}
.history h3{margin:0;font:600 19px/1.35 var(--vv-sans)}
.history h4{margin:0;font:600 16px/1.5 var(--vv-sans)}
.history p{margin:0}
.history .note,.history small{color:var(--vv-subtle);font-size:13px}
.history ol{list-style:none;margin:12px 0 0;padding:0}
.history li{display:grid;gap:4px 32px;padding:12px 0;border-top:1px solid color-mix(in srgb,var(--vv-rule) 45%,transparent)}
@media(min-width:900px){.history li{grid-template-columns:minmax(260px,1fr) minmax(0,2fr);align-items:start}}
.history .counts{display:flex;flex-wrap:wrap;gap:2px 16px;margin-top:2px;font-size:14px;font-variant-numeric:tabular-nums}
.history .counts span{white-space:nowrap}
.history .counts i{font-style:normal;font-size:13px;color:var(--vv-subtle)}
.history dl{margin:0}
.history dt{font-size:13px;color:var(--vv-subtle)}
.history dd+dt{margin-top:8px}
.history dd{margin:0;overflow-wrap:anywhere}
`;

// load(signal) resolves to the published rail history. The section stays
// hidden until there is something to show; a failed load says so in place.
export function mountHistory(section,load,signal){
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
    section.replaceChildren(style,head,note,list);section.hidden=false;
  }).catch(error=>{
    if(signal.aborted||error?.name==='AbortError')return;
    section.replaceChildren(style,make('p','路線の変遷を読み込めませんでした。','note'));section.hidden=false;
  });
}
