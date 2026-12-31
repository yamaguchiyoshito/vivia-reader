// Document-scoped public JSON resources. No persistent storage or speculative prefetch.
const abortError=()=>new DOMException('Aborted','AbortError');
const reason=signal=>signal?.reason??abortError();
const object=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const utf8=new TextEncoder();

// Completed values are LRU-bounded by entry count and UTF-8 JSON bytes.
// In-flight work is separate: one caller's cancellation must not cancel another.
export function createResourceCache({maxEntries,maxBytes}){
  if(!Number.isSafeInteger(maxEntries)||maxEntries<0||!Number.isSafeInteger(maxBytes)||maxBytes<0)throw Error('Invalid resource cache limits');
  const ready=new Map(),pending=new Map();
  const counts={started:0,hits:0,joined:0,aborted:0,failed:0,evicted:0};
  let bytes=0;
  function forget(key){
    const entry=ready.get(key);
    if(entry){bytes-=entry.bytes;ready.delete(key)}
  }
  function remember(key,result){
    if(!Number.isSafeInteger(result.bytes)||result.bytes<0)throw Error('Invalid resource size');
    if(maxEntries===0||result.bytes>maxBytes)return;
    forget(key);ready.set(key,result);bytes+=result.bytes;
    while(ready.size>maxEntries||bytes>maxBytes){forget(ready.keys().next().value);counts.evicted++}
  }
  function subscribe(key,entry,signal){
    entry.users++;
    return new Promise((resolve,reject)=>{
      let done=false;
      function finish(callback,value,cancel=false){
        if(done)return;
        done=true;signal?.removeEventListener('abort',onAbort);entry.users--;
        if(cancel&&entry.users===0&&pending.get(key)===entry){
          pending.delete(key);counts.aborted++;entry.controller.abort();
        }
        callback(value);
      }
      function onAbort(){finish(reject,reason(signal),true)}
      signal?.addEventListener('abort',onAbort,{once:true});
      entry.promise.then(v=>finish(resolve,v),e=>finish(reject,e));
      if(signal?.aborted)onAbort();
    });
  }
  function get(key,load,signal){
    if(signal?.aborted)return Promise.reject(reason(signal));
    if(ready.has(key)){
      const result=ready.get(key);ready.delete(key);ready.set(key,result);counts.hits++;
      return Promise.resolve(result.value);
    }
    let entry=pending.get(key);
    if(entry){counts.joined++;return subscribe(key,entry,signal)}
    entry={controller:new AbortController(),users:0,promise:null};
    pending.set(key,entry);counts.started++;
    entry.promise=Promise.resolve().then(()=>{
      entry.controller.signal.throwIfAborted();
      return load(entry.controller.signal);
    }).then(result=>{
      if(pending.get(key)===entry){
        pending.delete(key);
        if(!entry.controller.signal.aborted)remember(key,result);
      }
      return result.value;
    }).catch(error=>{
      if(pending.get(key)===entry){pending.delete(key);counts.failed++}
      throw error;
    });
    return subscribe(key,entry,signal);
  }
  return {get,stats:()=>({...counts,entries:ready.size,bytes,pending:pending.size})};
}

export const DATA_LIMITS=Object.freeze({
  articles:Object.freeze({maxEntries:64,maxBytes:2*1024*1024}),
  snapshots:Object.freeze({maxEntries:8,maxBytes:16*1024*1024})
});
const snapshots=Object.freeze({
  catalog:{check:Array.isArray},shelf:{check:Array.isArray},
  railway:{check:x=>Array.isArray(x)&&x.every(page=>object(page)&&Array.isArray(page.links))},
  figures:{check:x=>object(x)&&x.schemaVersion===1&&object(x.images)},
  volumes:{check:x=>object(x)&&x.schemaVersion===1&&object(x.chars)},
  strata:{check:x=>object(x)&&x.schemaVersion===1&&object(x.facts)},
  galaxy:{check:x=>object(x)&&x.schemaVersion===1&&[x.days,x.stars,x.lines,x.frames].every(Array.isArray)},
  'unnamed-words':{check:x=>object(x)&&x.schemaVersion===1&&Number.isFinite(x.asOf)&&Array.isArray(x.words)},
  'record-book':{check:x=>object(x)&&x.schemaVersion===1&&Number.isFinite(x.asOf)&&Array.isArray(x.words)&&Array.isArray(x.pages)&&x.pages.every(page=>object(page)&&typeof page.words==='string')},
  'ship-plates':{check:x=>object(x)&&(x.schemaVersion===1||x.schemaVersion===2)&&Number.isFinite(x.asOf)&&Array.isArray(x.ships)},
  'named-words':{check:x=>object(x)&&x.schemaVersion===1&&Number.isFinite(x.asOf)&&Array.isArray(x.words)},
  'branch-shapes':{check:x=>object(x)&&x.version===2&&[x.grove,x.sky].every(shape=>object(shape)&&typeof shape.nodes==='string'&&Array.isArray(shape.roots)&&Array.isArray(shape.bases))},
  'railway-history':{check:x=>object(x)&&x.schemaVersion===1&&Array.isArray(x.entries)},
  landscape:{check:x=>object(x)&&Array.isArray(x.pages)},
  'landscape-history':{check:x=>object(x)&&x.schemaVersion===1&&Array.isArray(x.entries)},
  connections:{check:object},
  fragments:{version:'vds080-recovery1',check:x=>object(x)&&object(x.entries)},
  seeds:{version:'vds0140',check:x=>object(x)&&Array.isArray(x.pages)&&Array.isArray(x.seeds)},
  'seeds-fallback':{version:'vds0140',check:x=>object(x)&&Array.isArray(x.pages)&&Array.isArray(x.seeds)}
});
const articleShape=x=>object(x)&&typeof x.title==='string'&&Array.isArray(x.lines)&&x.lines.every(s=>typeof s==='string');

export function createReaderData({baseURL=import.meta.url,fetcher=(...args)=>fetch(...args),limits=DATA_LIMITS}={}){
  const bodyCache=createResourceCache(limits.articles),snapshotCache=createResourceCache(limits.snapshots);
  function request(cache,path,options,check,signal,errorMessage){
    const url=new URL(path,baseURL);
    return cache.get(url.href,async sharedSignal=>{
      const response=await fetcher(url,{...options,signal:sharedSignal});
      if(!response.ok)throw Error(errorMessage(response.status));
      const text=await response.text(),value=JSON.parse(text);
      if(!check(value))throw Error('Invalid public JSON: '+url.pathname);
      return {value,bytes:utf8.encode(text).byteLength};
    },signal);
  }
  async function snapshot(name,signal){
    if(!Object.hasOwn(snapshots,name))throw Error('Unknown snapshot: '+name);
    const spec=snapshots[name],path='./data/'+name+'.json'+(spec.version?'?v='+spec.version:'');
    const value=await request(snapshotCache,path,spec.version?{cache:'no-cache'}:{},spec.check,signal,status=>name+'.json: HTTP '+status);
    signal?.throwIfAborted();
    return value; // Same document snapshot identity as before; treat as read-only.
  }
  async function readArticle(id,signal){
    if(typeof id!=='string'||!/^[a-f0-9]{24}$/.test(id))throw Error('Invalid article ID');
    const raw=await request(bodyCache,'./data/'+id+'.json',{},articleShape,signal,()=> '記事を読み込めませんでした。');
    signal?.throwIfAborted();
    // Preserve the previous fresh-object contract and isolate caller mutation.
    const page=structuredClone(raw);
    return {...page,lines:page.lines.map(text=>({text}))};
  }
  return {snapshot,readArticle,stats:()=>({articles:bodyCache.stats(),snapshots:snapshotCache.stats()})};
}

export const readerData=createReaderData();
