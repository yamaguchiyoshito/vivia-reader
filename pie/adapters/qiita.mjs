// Public Qiita articles. Full scan with explicit pagination coverage; no credentials.
import {normalize} from '../core/evidence.mjs';
export class QiitaAdapter{
 constructor({handle,maxPages=100,fetcher=fetch}){
  if(!/^[A-Za-z0-9_-]{1,80}$/.test(handle??'')||!Number.isInteger(maxPages)||maxPages<1||maxPages>100)throw Error('Invalid Qiita scope');
  this.handle=handle;this.maxPages=maxPages;this.fetcher=fetcher;this.coverage=null;
 }
 async capabilities(){return {delta:false,deletion:false}}
 async discover(){
  this.coverage=null;
  const items=[],seen=new Set();let expected=null,complete=false;
  for(let page=1;page<=this.maxPages;page++){
   const r=await this.fetcher('https://qiita.com/api/v2/users/'+encodeURIComponent(this.handle)+'/items?per_page=100&page='+page,{credentials:'omit',redirect:'error',headers:{Accept:'application/json'},signal:AbortSignal.timeout(20000)});
   if(!r.ok)throw Error('Qiita HTTP '+r.status);
   const total=r.headers.get('Total-Count');
   if(total!==null){
    if(!/^\d+$/.test(total)||!Number.isSafeInteger(Number(total))||(expected!==null&&expected!==Number(total)))throw Error('Inconsistent article count');
    expected=Number(total);
   }
   const data=await r.json();
   if(!Array.isArray(data)||data.length>100)throw Error('Invalid Qiita page');
   for(const a of data){
    if(typeof a?.id!=='string'||!/^[a-zA-Z0-9_-]+$/.test(a.id)||seen.has(a.id)||a.private!==false||a.team_only===true||a.group?.private===true||a.user?.id?.toLowerCase()!==this.handle.toLowerCase()||typeof a.title!=='string'||!a.title.trim()||typeof a.body!=='string'||!a.body.trim()||a.body.length>1000000)throw Error('Invalid or non-public Qiita item');
    const u=new URL(a.url);
    if(u.origin!=='https://qiita.com'||u.username||u.password||u.search||u.hash||u.pathname.toLowerCase()!==('/'+this.handle+'/items/'+a.id).toLowerCase())throw Error('Unexpected article URL');
    if(!Array.isArray(a.tags)||a.tags.some(t=>typeof t?.name!=='string'))throw Error('Invalid tags');
    seen.add(a.id);
    items.push({external_id:'article:'+a.id,title:a.title,item_type:'qiita_article',canonical_url:u.href,created_at:a.created_at??null,modified_at:a.updated_at??null,text:JSON.stringify({body:a.body,tags:a.tags.map(t=>t.name).sort()}),origin:'unknown',authorship:{kind:a.coediting?'coauthored':'unknown',author_ref:null,ai_contribution:'unknown'}});
   }
   if(expected!==null&&items.length>expected)throw Error('Article count mismatch');
   if(data.length<100||(expected!==null&&items.length===expected)){
    if(expected!==null&&items.length!==expected)throw Error('Incomplete article count');
    complete=true;break;
   }
  }
  this.coverage={scope:'public_articles',articles:items.length,reported_total:expected,complete_inventory:complete,point_in_time_consistent:false};
  return {items,complete,next_cursor:null};
 }
 async fetchDelta(){return this.discover()}
 async fetch(item){return item}
 async normalize(raw,source,now){if(source.scope!=='public'||source.provider!=='qiita')throw Error('Public Qiita source required');return [normalize(raw,source,now)]}
 async healthCheck(){return {status:'configured',network_verified:false}}
}
