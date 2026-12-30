// Same URL form as data/articles.js sourceURL; kept local so this module stays import-free.
const sourceURL=title=>'https://scrapbox.io/vivia/'+encodeURIComponent(title.replace(/ /g,'_'));
// Project-maintenance pages are not articles; keep them out of every aggregate and report their delta separately.
const hidden=/^(?:custom-scripts|ymgc)$/i;
export async function mount(panel,signal) {
  signal?.throwIfAborted();
  const root=document.createElement('div');
  root.style.cssText='padding:clamp(16px,4vw,42px);max-width:1000px;margin:auto;line-height:1.5;font-variant-numeric:tabular-nums';
  panel.replaceChildren(root);
  function el(tag,text,parent=root){const n=document.createElement(tag);n.textContent=text;parent.append(n);return n;}
  el('h1','観測 — vivia. 本体');
  el('p','Scrapboxの閲覧カウンターの増分。個人・流入元は識別しません。');
  const response=await fetch('./analytics/latest.json',{cache:'no-store',signal});
  signal?.throwIfAborted();
  if(response.status===404){el('p','初回の観測データを収集中です。');return;}
  if(!response.ok)throw Error('snapshot');
  const latest=await response.json();
  signal?.throwIfAborted();
  const h=await fetch('./analytics/history.json',{cache:'no-store',signal});
  if(!h.ok)throw Error('history');
  const history=await h.json();
  signal?.throwIfAborted();
  el('p','最終取得：'+new Date(latest.at).toLocaleString('ja-JP',{timeZone:'Asia/Tokyo'})+' JST ／ '+Object.keys(latest.pages).length+' 記事');
  const controls=el('div',''); const select=el('select','',controls);select.setAttribute('aria-label','集計期間');
  for(const d of [7,30,90]){const o=el('option',d+'日間',select);o.value=d;}
  const report=el('div','');
  const dateKey=t=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(t));
  function draw(){
    report.replaceChildren();
    const cutoff=Date.parse(latest.at)-Number(select.value)*86400000;
    const rows=history.filter(r=>Date.parse(r.start)>=cutoff);
    if(!rows.length){el('p','差分は次回取得以降に表示されます。',report);return;}
    const days=new Map(),articles=new Map(),hours=Array.from({length:24},()=>({sum:0,n:0}));
    let total=0,old=0,resets=0,gaps=0,excluded=0;
    for(const r of rows){
      const d=dateKey(r.end);let sum=0;
      for(const c of r.changes){
        const title=latest.pages[c.id]?.title||c.title;
        if(hidden.test(title)){excluded+=c.delta;continue;}
        sum+=c.delta;if(c.ageDays>=90)old+=c.delta;
        const prev=articles.get(c.id);articles.set(c.id,{title,delta:(prev?.delta||0)+c.delta});
      }
      total+=sum;resets+=r.resets;days.set(d,(days.get(d)||0)+sum);
      const duration=Date.parse(r.end)-Date.parse(r.start);
      if(duration<=90*60000 && duration>=30*60000){
        const hour=(new Date(r.end).getUTCHours()+9)%24;hours[hour].sum+=sum;hours[hour].n++;
      }else gaps++;
    }
    el('p','閲覧増分 '+total.toLocaleString()+' ／ 閲覧増加記事 '+articles.size+' ／ 90日以上の旧記事の増分 '+old,report);
    el('p','観測区間 '+rows.length+' ／ 時間帯集計から除外した区間 '+gaps+' ／ カウンター減少 '+resets,report);
    el('p','集計対象外（custom-scripts・ymgc）の増分 '+excluded,report);
    function bars(title,items){
      el('h2',title,report);const max=Math.max(1,...items.map(x=>x[1]));
      for(const [label,value,display,href] of items){
        const row=el('div','',report);row.style.cssText='display:grid;grid-template-columns:minmax(0,2fr) minmax(0,3fr) 48px;gap:12px;align-items:center;margin:8px 0;overflow-wrap:anywhere';
        if(href){const link=el('a',label,row);link.href=href;link.target='_blank';link.rel='noopener noreferrer';link.style.color='inherit';}
        else el('span',label,row);
        const track=el('div','',row);track.style.cssText='background:var(--vv-sage);height:8px;border-radius:999px;overflow:hidden';
        const bar=el('div','',track);bar.style.cssText='background:var(--vv-control);height:100%;border-radius:999px;width:'+100*value/max+'%';
        el('span',display??String(value),row);
      }
    }
    bars('日別閲覧増分（取得時点の日付）',[...days.entries()].sort());
    bars('時間帯別・1観測区間平均（JST・取得終了時刻）',hours.filter(x=>x.n).length?hours.flatMap((x,i)=>x.n?[[i+'時',x.sum/x.n,(x.sum/x.n).toFixed(1)]]:[]):[]);
    bars('閲覧増加ランキング',[...articles.values()].sort((a,b)=>b.delta-a.delta).slice(0,30).map(a=>[a.title,a.delta,undefined,sourceURL(a.title)]));
    el('p','欠測区間・新規記事の初回カウンター・減少カウンターは正確な増分を推定できません。時刻は実際の閲覧時刻ではありません。',report);
  }
  select.onchange=draw;draw();
}
