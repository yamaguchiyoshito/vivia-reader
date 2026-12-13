// Epistemic Resonance — VDS 0.14.0 7d1225c6d513d8d73550e8b0243d52d01ce62d7c. No network, AI or inferred semantic edges.
export const SEED_SPEC={
  "scope": "interface.contemplative.pond-gaze.seed",
  "selection": {
    "minChars": 12,
    "maxChars": 80,
    "explicitPage": "波紋の種子",
    "origins": [
      "extraction",
      "seeding"
    ],
    "avoidRecent": 7,
    "nearDuplicateJaccard": 0.85,
    "ngram": 3,
    "kinds": [
      "inquiry",
      "inversion",
      "hypothesis",
      "analogy",
      "definition",
      "unclassified"
    ]
  },
  "encounter": {
    "link": 25,
    "tag": 25,
    "time": 25,
    "random": 25,
    "minAgeGapDays": 14
  },
  "age": {
    "seeded": 20,
    "recent": 20,
    "middle": 20,
    "old": 40,
    "recentDays": 7,
    "middleDays": 30
  },
  "generation": "none",
  "identity": "seed-id-source-text",
  "provenance": "source-location-and-version",
  "fallback": "validated-previous-or-explicit-bootstrap",
  "scopeOfSync": "public-project",
  "display": "epistemicFragment"
};
const S=SEED_SPEC,DAY=86400;
export const normalizeWord=s=>s.normalize('NFKC').toLowerCase().replace(/[\p{P}\p{Z}\s]/gu,'');
export const countChars=s=>Array.from(s).length;
export function classifySeed(s){
 if(/[？?]|(?:なのか|だろうか|でしょうか|何なのか)[。！!]?$/u.test(s)||/^なぜ/u.test(s))return 'inquiry';
 if(/ではなく|とは限らない|だけではない|むしろ/u.test(s))return 'inversion';
 if(/かもしれない|ではないか|と仮定/u.test(s))return 'hypothesis';
 if(/に似ている|に相当する|として捉え|のようなもの/u.test(s))return 'analogy';
 if(/とは[、，]|と定義する/u.test(s))return 'definition';
 return 'unclassified';
}
export function ageBand(seed,page,now){
 if(seed.origin==='seeding')return 'seeded';
 if(!Number.isFinite(page?.created)||page.created<=0)return 'unknown';
 const days=Math.max(0,Math.floor((now-page.created)/DAY));
 return days<=S.age.recentDays?'recent':days<=S.age.middleDays?'middle':'old';
}
export function validateSeedLibrary(data){
 if(data?.version!==1||!['synced','bootstrap'].includes(data.mode)||!Number.isFinite(data.asOf)||!Array.isArray(data.pages)||!Array.isArray(data.seeds)||!data.seeds.length)throw Error('無効な種子データです。');
 const pages=new Map(),ids=new Set(),texts=new Set();
 for(const p of data.pages){
  if(!p||!/^\w{24}$/.test(p.id)||typeof p.title!=='string'||!p.title.trim()||pages.has(p.id)||!Array.isArray(p.tags)||!p.tags.every(x=>typeof x==='string')||!Array.isArray(p.terms)||!p.terms.every(x=>typeof x==='string'))throw Error('種子の出典が不正です。');
  pages.set(p.id,p);
 }
 for(const s of data.seeds){
  if(!s||typeof s.id!=='string'||ids.has(s.id)||typeof s.text!=='string'||!pages.has(s.articleId)||!S.selection.origins.includes(s.origin)||!S.selection.kinds.includes(s.kind)||!['synced-body','stored-body','stored-excerpt'].includes(s.source)||
     countChars(s.text)<S.selection.minChars||countChars(s.text)>S.selection.maxChars||!Number.isInteger(s.start)||!Number.isInteger(s.end)||s.start<0||s.end-s.start!==s.text.length||!(s.source==='stored-excerpt'?s.line===null:Number.isInteger(s.line)&&s.line>0)||
     typeof s.sourceHash!=='string'||!/^[a-f0-9]{64}$/.test(s.sourceHash)||texts.has(normalizeWord(s.text)))throw Error('種子の本文・来歴・識別子が不正です。');
  if(data.mode==='synced'&&s.source!=='synced-body')throw Error('同期データに旧抜粋が混在しています。');
  ids.add(s.id);texts.add(normalizeWord(s.text));
 }
 for(const [from,targets] of Object.entries(data.connections?.edges??{})){
  if(!pages.has(from)||!targets||typeof targets!=='object'||Array.isArray(targets))throw Error('接続の起点が不正です。');
  for(const to of Object.keys(targets))if(!pages.has(to)||to===from)throw Error('接続先が不正です。');
 }
 return data;
}
// Read the same validated release from either filename. No resurrection of older source text.
export async function loadSeedLibrary(load,mirror,signal){
 try{const d=validateSeedLibrary(await load());signal?.throwIfAborted?.();return d}
 catch(error){
  if(signal?.aborted)throw error;
  const d=validateSeedLibrary(await mirror());signal?.throwIfAborted?.();
  return {...d,mirror:true};
 }
}
function weighted(items,weight,rng){
 const sum=items.reduce((n,x)=>n+weight(x),0);
 if(!sum)return null;
 let r=rng()*sum;
 for(const x of items){r-=weight(x);if(r<0)return x}
 return items.at(-1)??null;
}
export function createSeedSelector(data,graph,random=Math.random){
 const seeds=data.seeds,byId=new Map(seeds.map(s=>[s.id,s])),pages=graph.byId;
 const now=data.asOf;
 function available(blocked,recent,articleRecent=[]){
  const excluded=new Set(blocked),seen=new Set(recent),seenArticles=new Set(articleRecent);
  const valid=seeds.filter(s=>!excluded.has(s.id));
  const fresh=valid.filter(s=>!seen.has(s.id));
  const pool=fresh.length?fresh:valid,diverse=pool.filter(s=>!seenArticles.has(s.articleId));
  return diverse.length?diverse:pool;
 }
 function choose(pool,kinds=[]){
  if(!pool.length)return null;
  // Select a band, not an article count. Empty bands are omitted.
  const groups=new Map();
  for(const s of pool){
   const band=ageBand(s,pages.get(s.articleId),now);
   if(!groups.has(band))groups.set(band,[]);
   groups.get(band).push(s);
  }
  const keys=[...groups.keys()].filter(k=>k!=='unknown');
  const band=weighted(keys,k=>S.age[k],random)??'unknown';
  const group=groups.get(band)??pool;
  const recentKinds=new Set(kinds),different=group.filter(s=>!recentKinds.has(s.kind));
  const options=different.length?different:group;
  return options[Math.min(options.length-1,Math.floor(random()*options.length))];
 }
 function origin(blocked=[],recent=[],articleRecent=[],kinds=[]){
  return choose(available(blocked,recent,articleRecent),kinds);
 }
 function companion(anchor,blocked=[],recent=[],articleRecent=[],kinds=[]){
  const pool=available([...blocked,anchor.id],recent,articleRecent);
  // When possible, use another article. Article links are one mode, not a requirement.
  const others=pool.filter(s=>s.articleId!==anchor.articleId),base=others.length?others:pool;
  if(!base.length)return null;
  const a=pages.get(anchor.articleId),tags=new Set(a?.tags??[]),terms=new Set(a?.terms??[]);
  const direct=base.filter(s=>graph.adjacent.get(anchor.articleId)?.has(s.articleId));
  const shared=s=>{
   const p=pages.get(s.articleId);
   return [...new Set([...(p?.tags??[]).filter(x=>tags.has(x)),...(p?.terms??[]).filter(x=>terms.has(x))])].sort();
  };
  const common=base.filter(s=>shared(s).length>0);
  const gap=s=>Number.isFinite(a?.created)&&a.created>0&&Number.isFinite(pages.get(s.articleId)?.created)&&pages.get(s.articleId).created>0?Math.floor(Math.abs(a.created-pages.get(s.articleId).created)/DAY):null;
  const distant=base.filter(s=>(gap(s)??0)>=S.encounter.minAgeGapDays);
  const pools={link:direct,tag:common,time:distant,random:base};
  const mode=weighted(Object.keys(pools).filter(k=>pools[k].length),k=>S.encounter[k],random);
  const seed=choose(pools[mode],kinds);
  if(!seed)return null;
  return {seed,reason:{mode,anchorId:anchor.id,anchorArticleId:anchor.articleId,shared:mode==='tag'?shared(seed).slice(0,8):[],gapDays:mode==='time'?gap(seed):null},paths:mode==='link'?[[anchor.articleId,seed.articleId]]:[]};
 }
 return {byId,origin,companion};
}
