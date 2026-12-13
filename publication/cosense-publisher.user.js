/* Review before installing as your personal Cosense UserScript.
 * No credentials exported, no remote executable code, no delete/update.
 * Start from the floating button on the vivia project top page.
 */
(() => {
  'use strict';
  if (location.origin !== 'https://scrapbox.io' || location.pathname.split('/')[1] !== 'vivia') return;
  const manifestURL = 'https://raw.githubusercontent.com/yamaguchiyoshito/vivia-reader/main/publication/approved.json';
  const storageKey = 'vivia-observatory-pending-v1';
  const lockName = 'vivia-observatory-publication-v1';
  const root = '/vivia/';
  const pause = ms => new Promise(r => setTimeout(r, ms));
  const api = title => '/api/pages/v2/vivia/' + encodeURIComponent(title);
  const trim = s => s.trim();
  function compile(e) {
    if (e?.decision !== 'accepted' || !/^\d{4}-\d{2}-\d{2}-[GS]\d{2}$/.test(e.id) ||
        !['create','append'].includes(e.mode) || typeof e.title !== 'string' || !e.title.trim() ||
        /[\r\n]/.test(e.title) || typeof e.body !== 'string' || !e.body.trim() || e.body.length > 12000) throw Error('Invalid approved entry');
    const fig = new URL(e.figure);
    const date = e.id.slice(0,10), id = e.id.slice(11);
    if (fig.origin !== 'https://raw.githubusercontent.com' || fig.search || fig.hash ||
        !new RegExp('^/yamaguchiyoshito/vivia-reader/[a-f0-9]{40}/assets/observatory/'+date+'/'+id+'\\.svg$').test(fig.pathname)) throw Error('Invalid figure');
    const marker = 'Observatory-ID: ' + e.id;
    if (e.body.includes('Observatory-ID:')) throw Error('Unexpected marker');
    return {...e, marker, body:e.body.replace(/\r\n/g,'\n').trimEnd()+'\n ['+fig.href+']\n '+marker};
  }
  async function get(url, external=false) {
    return fetch(url,{credentials:external?'omit':'same-origin',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(15000)});
  }
  async function read(e) {
    const r = await get(api(e.title));
    if (r.status===404) return null;
    if (!r.ok) throw Error('Cosense HTTP '+r.status);
    const p=await r.json();
    if(p.title!==e.title || !Array.isArray(p.lines) || p.lines.some(l=>typeof l?.text!=='string')) throw Error('Unexpected page');
    return p.lines.slice(1).map(l=>l.text);
  }
  function status(e, lines) {
    if(lines===null) return e.mode==='create'?'READY':'MISSING_TARGET';
    const actual=lines.map(trim), expected=e.body.split('\n').map(trim);
    const markers=actual.filter(s=>s===e.marker).length;
    if(markers) return markers===1&&actual.some((_,i)=>expected.every((s,j)=>actual[i+j]===s))?'VERIFIED':'CONFLICT';
    if(lines.join('\n').includes(e.figure)||actual.includes(expected[0])) return 'POSSIBLE_PRIOR';
    return e.mode==='create'?'TITLE_EXISTS':'READY';
  }
  async function load() {
    const r=await get(manifestURL,true);
    if(!r.ok)throw Error('Manifest HTTP '+r.status);
    const m=await r.json();
    if(m.schemaVersion!==1||!Array.isArray(m.entries)||m.entries.length>1000)throw Error('Invalid manifest');
    const entries=m.entries.map(compile);
    if(new Set(entries.map(e=>e.id)).size!==entries.length)throw Error('Duplicate ID');
    return entries;
  }
  function pending() {const s=localStorage.getItem(storageKey);return s?JSON.parse(s):null;}
  async function verify(e) {
    for(let i=0;i<10;i++){
      const s=status(e,await read(e));
      if(s==='VERIFIED'||s==='CONFLICT') return s;
      await pause(1000);
    }
    return 'UNKNOWN';
  }
  const button=document.createElement('button');
  button.textContent='Observatory 転記';
  button.style.cssText='position:fixed;bottom:16px;right:16px;z-index:10000;padding:10px 16px;border:1px solid #537f78;border-radius:8px;background:#fafaf7;color:#34434a;cursor:pointer';
  async function execute(){
    if(!navigator.locks)throw Error('Web Locks unavailable; no write');
    await navigator.locks.request(lockName,{ifAvailable:true},async lock=>{
      if(!lock)throw Error('Another publisher is active');
      const entries=await load(), old=pending();
      if(old){
        const e=entries.find(x=>x.id===old.id);
        if(!e||e.body!==old.body||e.title!==old.title)throw Error('Pending payload changed; manual review required');
        const s=await verify(e);
        if(s!=='VERIFIED')throw Error('Prior attempt: '+s+'; no automatic retry');
        localStorage.removeItem(storageKey);
        alert(e.id+' 保存内容の照合完了。次の転記はボタンから開始。');
        return;
      }
      const report=[];
      for(const e of entries){
        const s=status(e,await read(e));report.push(e.id+': '+s);
        if(s!=='READY')continue;
        const img=await get(e.figure,true);
        if(!img.ok||!/^\s*<svg[\s>]/.test(await img.text()))throw Error('Figure unavailable');
        if(!confirm('承認済み記事を転記しますか？\n'+e.title+'\n'+e.mode+'\n'+e.id))return;
        // Recheck immediately before the write. URL is Cosense's documented append/create route.
        if(status(e,await read(e))!=='READY')throw Error('Page changed; stopped');
        localStorage.setItem(storageKey,JSON.stringify({id:e.id,title:e.title,body:e.body}));
        location.assign(root+encodeURIComponent(e.title)+'?body='+encodeURIComponent(e.body));
        return;
      }
      alert('転記可能な記事なし\n'+report.join('\n'));
    });
  }
  button.addEventListener('click',async()=>{button.disabled=true;try{await execute()}catch(e){alert('Observatory: '+e.message)}finally{button.disabled=false}});
  function mount(){if(!document.body)return setTimeout(mount,200);if(!document.querySelector('#vivia-observatory-publisher')){button.id='vivia-observatory-publisher';document.body.append(button)}}
  mount();
  // Read-only automatic reconciliation after navigation; uncertain writes remain blocked.
  if(pending())setTimeout(async()=>{
    try{const entries=await load(),p=pending(),e=entries.find(x=>x.id===p?.id);
      if(e&&e.title===p.title&&e.body===p.body&&await verify(e)==='VERIFIED')button.textContent='Observatory 照合済み・次へ';
    }catch(e){button.textContent='Observatory 要確認'}
  },1500);
})();
