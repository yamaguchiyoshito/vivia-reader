import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../publication/cosense-publisher.user.js',import.meta.url),'utf8');
const raw={id:'2026-12-13-S01',decision:'accepted',title:'知識には光源が必要である',mode:'create',body:'問いは光源である。',figure:'https://raw.githubusercontent.com/yamaguchiyoshito/vivia-reader/d890758a20cf497b2201caca46b686d21077d450/assets/observatory/2026-12-13/S01.svg'};
function fixture({entries=[raw],page=null,confirm=true,path='/vivia/',network=false,store=new Map(),locked=true}={}){
 const navigations=[],alerts=[],calls=[];let button;
 const ctx={URL,AbortSignal,location:{origin:'https://scrapbox.io',pathname:path,assign:u=>navigations.push(u)},document:{body:{append:b=>button=b},querySelector:()=>null,createElement:()=>({style:{},addEventListener:(n,fn)=>{if(n==='click')ctx.click=fn}})},navigator:{locks:{request:async(n,o,f)=>f(locked?{}:null)}},localStorage:{getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)},setTimeout:()=>0,alert:m=>alerts.push(m),confirm:()=>confirm,fetch:async(u,o)=>{calls.push([u,o]);if(network)throw Error('network');if(u.includes('approved.json'))return {ok:true,json:async()=>({schemaVersion:1,entries})};if(u.endsWith('.svg'))return {ok:true,text:async()=>'<svg></svg>'};return page?{ok:true,status:200,json:async()=>page}:{ok:false,status:404}}};
 vm.runInNewContext(source,ctx);
 return {ctx,navigations,alerts,calls,store,button};
}
test('approved new page navigates once and stores pending before navigation',async()=>{
 const f=fixture();await f.ctx.click();assert.equal(f.navigations.length,1);assert.equal(f.store.size,1);
 const u=new URL(f.navigations[0],'https://scrapbox.io');assert.equal(u.searchParams.get('body'),raw.body+'\n ['+raw.figure+']\n Observatory-ID: '+raw.id);
 assert.ok(f.calls.filter(([u])=>u.startsWith('https://')).every(([,o])=>o.credentials==='omit'));
});
test('declined, network error, invalid figure and lock failure never navigate',async()=>{
 for(const options of [{confirm:false},{network:true},{entries:[{...raw,figure:'https://example.org/x.svg'}]},{locked:false}]){
 const f=fixture(options);await f.ctx.click();assert.equal(f.navigations.length,0);assert.equal(f.store.size,0)}
});
test('existing title and prior manual transfer never navigate',async()=>{
 for(const text of ['別の本文',raw.body]){
 const f=fixture({page:{title:raw.title,lines:[{text:raw.title},{text}]}});await f.ctx.click();assert.equal(f.navigations.length,0)}
});
test('outside vivia never mounts',()=>assert.equal(fixture({path:'/other/'}).button,undefined));
test('verified pending is cleared without a second write',async()=>{
 const first=fixture();await first.ctx.click();
 const body=JSON.parse([...first.store.values()][0]).body;
 const next=fixture({store:first.store,page:{title:raw.title,lines:[{text:raw.title},...body.split('\n').map(text=>({text}))]}});
 await next.ctx.click();assert.equal(next.store.size,0);assert.equal(next.navigations.length,0);
});

test('GitHub API fallback decodes UTF-8 and cancel never posts',async()=>{
 const f=fixture({confirm:false});
 const get=f.ctx.fetch;
 const calls=[];
 Object.assign(f.ctx,{TextDecoder,atob,fetch:async(u,o)=>{
   calls.push(u);
   if(u.includes('/main/publication/'))throw Error('Failed to fetch');
   if(u.startsWith('https://api.github.com/')){
     assert.equal(o.credentials,'omit');
     const content=Buffer.from(JSON.stringify({schemaVersion:1,entries:[raw]})).toString('base64');
     return {ok:true,json:async()=>({encoding:'base64',content})};
   }
   return get(u,o);
 }});
 await f.ctx.click();
 assert.ok(calls.some(u=>u.endsWith(encodeURIComponent(raw.title))));
 assert.equal(f.navigations.length,0);
 assert.equal(f.store.size,0);
});
test('SVG image fallback must decode successfully',async()=>{
 for(const fail of [true,false]){
   const f=fixture(),get=f.ctx.fetch;
   f.ctx.Image=class {naturalWidth=100;async decode(){if(fail)throw Error('decode')}};
   f.ctx.fetch=async(u,o)=>{if(u.endsWith('.svg'))throw Error('Failed to fetch');return get(u,o)};
   await f.ctx.click();
   assert.equal(f.navigations.length,fail?0:1);
 }
});
test('manual JSON preview does not ask for confirmation or navigate',async()=>{
 const f=fixture(),nodes=[],doc=f.ctx.document;
 doc.body.appendChild=()=>{};
 doc.createElement=()=>{const n={style:{},append(){}};nodes.push(n);return n};
 doc.body.append=()=>{};
 f.ctx.setTimeout=cb=>cb();
 const get=f.ctx.fetch;
 f.ctx.fetch=async(u,o)=>{if(u.includes('approved.json'))throw Error('blocked');return get(u,o)};
 let confirmations=0;f.ctx.confirm=()=>{confirmations++;return true};
 await f.ctx.click();
 nodes.find(n=>n.placeholder).value=JSON.stringify({schemaVersion:1,entries:[raw]});
 await nodes.find(n=>n.textContent==='投稿せず検査').onclick();
 assert.ok(nodes.some(n=>n.textContent?.includes('SVG OK')));
 assert.equal(confirmations,0);assert.equal(f.navigations.length,0);assert.equal(f.store.size,0);
});
