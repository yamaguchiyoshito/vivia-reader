// Pure queue policy. No browser APIs.
const origin='https://scrapbox.io', raw='https://raw.githubusercontent.com';
export const manifestURL=raw+'/yamaguchiyoshito/vivia-reader/main/publication/approved.json';
export const knownAliases=Object.freeze({'2026-12-13-S01':['知識には光源が必要']});
const norm=s=>s.normalize('NFKC').replace(/_/g,' ').trim();
export function compile(m){
 if(m?.schemaVersion!==1||!Array.isArray(m.entries)||m.entries.length>1000)throw Error('Invalid manifest');
 const ids=new Set(),titles=new Set();
 return m.entries.map(e=>{
  if(e?.decision!=='accepted'||!/^\d{4}-\d{2}-\d{2}-[GS]\d{2}$/.test(e.id)||ids.has(e.id)||!['create','append'].includes(e.mode)||typeof e.title!=='string'||!e.title.trim()||/[\r\n]/.test(e.title)||titles.has(norm(e.title))||typeof e.body!=='string'||!e.body.trim()||e.body.length>12000||e.body.includes('Observatory-ID:'))throw Error('Invalid approved entry');
  ids.add(e.id);titles.add(norm(e.title));
  const fig=new URL(e.figure);
  const expected='/assets/observatory/'+e.id.slice(0,10)+'/'+e.id.slice(11)+'.svg';
  if(fig.origin!==raw||fig.search||fig.hash||!/^\/yamaguchiyoshito\/vivia-reader\/[a-f0-9]{40}\//.test(fig.pathname)||!fig.pathname.endsWith(expected))throw Error('Invalid figure');
  const marker='Observatory-ID: '+e.id;
  const body=e.body.replace(/\r\n/g,'\n').trimEnd()+'\n ['+fig.href+']\n '+marker;
  return {...e,body,marker,url:origin+'/vivia/'+encodeURIComponent(e.title)+'?body='+encodeURIComponent(body)};
 });
}
export function classify(e,page){
 if(page===null)return e.mode==='create'?'READY':'MISSING_TARGET';
 if(!page||norm(page.title)!==norm(e.title)||!Array.isArray(page.lines)||page.lines.some(x=>typeof x?.text!=='string'))throw Error('Invalid page');
 const actual=page.lines.slice(1).map(x=>x.text.trim()),expected=e.body.split('\n').map(x=>x.trim());
 const markers=actual.filter(x=>x===e.marker).length;
 if(markers)return markers===1&&actual.some((_,i)=>expected.every((x,j)=>actual[i+j]===x))?'VERIFIED':'CONFLICT';
 if(actual.join('\n').includes(e.figure)||actual.includes(expected[0]))return 'POSSIBLE_PRIOR';
 return e.mode==='create'?'TITLE_EXISTS':'READY';
}
export function aliasStatus(e,pages){
 return pages.some(p=>p!==null)?'POSSIBLE_PRIOR':null;
}
export function nextEntry(entries,completed){
 return entries.find(e=>!completed[e.id]&&!knownAliases[e.id])??null;
}
export function isVivia(url){try{const u=new URL(url);return u.origin===origin&&u.pathname.split('/')[1]==='vivia'&&!u.searchParams.has('body')}catch{return false}}
