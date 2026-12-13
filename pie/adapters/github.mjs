// Public GitHub repository inventory and selected README contents. No authentication.
import {normalize} from '../core/evidence.mjs';
const base='https://api.github.com',ownerPattern=/^[a-zA-Z0-9-]{1,39}$/,repoPattern=/^[a-zA-Z0-9_.-]{1,100}$/;
export class GitHubAdapter{
 constructor({owner,readmeRepos=[],maxPages=10,fetcher=fetch}){
  if(!ownerPattern.test(owner??'')||!Array.isArray(readmeRepos)||readmeRepos.some(x=>!repoPattern.test(x)||x==='.'||x==='..')||new Set(readmeRepos).size!==readmeRepos.length||!Number.isInteger(maxPages)||maxPages<1||maxPages>100)throw Error('Invalid GitHub scope');
  this.owner=owner;this.readmeRepos=new Set(readmeRepos);this.maxPages=maxPages;this.fetcher=fetcher;this.coverage=null;
 }
 async capabilities(){return {delta:false,deletion:false}}
 async get(path,{allow404=false}={}){
  const r=await this.fetcher(base+path,{credentials:'omit',redirect:'error',headers:{Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28'},signal:AbortSignal.timeout(20000)});
  if(allow404&&r.status===404)return null;
  if(!r.ok)throw Error('GitHub HTTP '+r.status);
  return r.json();
 }
 async discover(){
  const repos=[],seen=new Set();let complete=false;
  for(let page=1;page<=this.maxPages;page++){
   const data=await this.get('/users/'+encodeURIComponent(this.owner)+'/repos?type=owner&sort=full_name&direction=asc&per_page=100&page='+page);
   if(!Array.isArray(data)||data.length>100)throw Error('Invalid repository list');
   for(const r of data){
    if(!Number.isSafeInteger(r?.id)||!repoPattern.test(r.name??'')||r.name==='.'||r.name==='..'||r.owner?.login?.toLowerCase()!==this.owner.toLowerCase()||r.private!==false||(r.visibility!==undefined&&r.visibility!=='public')||seen.has(r.id))throw Error('Unsafe or inconsistent repository list');
    seen.add(r.id);repos.push(r);
   }
   if(data.length<100){complete=true;break}
  }
  const items=[],readmes={requested:this.readmeRepos.size,found:0,missing:0,not_listed:0};
  for(const r of repos){
   const root='https://github.com/'+this.owner+'/'+r.name;
   const metadata={name:r.name,description:r.description??null,language:r.language??null,topics:Array.isArray(r.topics)?[...r.topics].sort():[],default_branch:r.default_branch??null,fork:r.fork===true,archived:r.archived===true,created_at:r.created_at??null,updated_at:r.updated_at??null};
   items.push({external_id:'repo:'+r.id,title:r.name,item_type:'repository_metadata',canonical_url:root,text:JSON.stringify(metadata),created_at:r.created_at??null,modified_at:r.updated_at??null,origin:'unknown'});
   if(!this.readmeRepos.has(r.name))continue;
   if(typeof r.default_branch!=='string'||!r.default_branch.trim())throw Error('Missing default branch');
   const doc=await this.get('/repos/'+encodeURIComponent(this.owner)+'/'+encodeURIComponent(r.name)+'/readme',{allow404:true});
   if(doc===null){readmes.missing++;continue}
   if(doc.encoding!=='base64'||typeof doc.content!=='string'||!/^([a-f0-9]{40}|[a-f0-9]{64})$/.test(doc.sha??'')||typeof doc.path!=='string'||!doc.path||doc.path.split('/').some(p=>p==='.'||p==='..'||!p))throw Error('Unsupported README response');
   const b64=doc.content.replace(/\s/g,'');
   if(!/^[A-Za-z0-9+/]+={0,2}$/.test(b64)||b64.length%4!==0||b64.length>700000)throw Error('Invalid or oversized README');
   const bytes=Buffer.from(b64,'base64');
   if(bytes.toString('base64')!==b64||bytes.length>512000)throw Error('Invalid README bytes');
   const body=new TextDecoder('utf-8',{fatal:true}).decode(bytes);
   if(!body.trim())throw Error('Empty README');
   items.push({external_id:'repo:'+r.id+':readme',title:r.name+' README',item_type:'repository_document',canonical_url:root+'/blob/'+encodeURIComponent(r.default_branch)+'/'+doc.path.split('/').map(encodeURIComponent).join('/'),revision:doc.sha,text:body,origin:'unknown'});
   readmes.found++;
  }
  readmes.not_listed=[...this.readmeRepos].filter(n=>!repos.some(r=>r.name===n)).length;
  this.coverage={scope:'public_owned_repository_metadata_and_selected_readmes',repositories:repos.length,readmes,complete_inventory:complete,history_included:false};
  return {items,complete,next_cursor:null};
 }
 async fetchDelta(){return this.discover()}
 async fetch(item){return item}
 async normalize(raw,source,now){if(source.scope!=='public'||source.provider!=='github')throw Error('Public GitHub source required');return [normalize(raw,source,now)]}
 async healthCheck(){return {status:'configured',network_verified:false}}
}
