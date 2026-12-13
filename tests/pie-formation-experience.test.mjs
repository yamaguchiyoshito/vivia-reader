import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,readFileSync,readdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomBytes} from 'node:crypto';
import {PrivateStore} from '../pie/core/private-store.mjs';
import {startFormationExperience} from '../pie/core/formation-experience-server.mjs';
import {experienceCatalog,experienceView,experienceEvidence,experienceReviews,experienceSubmitReview} from '../pie/core/formation-experience-model.mjs';
import {populateFormationExperience,addUnprocessedFixture,at,later,cutoffs} from './pie-formation-experience-fixture.mjs';
const temp=t=>{const dir=mkdtempSync(join(tmpdir(),'pie-experience-fixture-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));return dir};
test('two clocks, temporal bounds, anchors and historical review isolation',t=>{
 const dir=temp(t),key=randomBytes(32);populateFormationExperience(dir,key);populateFormationExperience(dir,key,{second:true});
 const store=new PrivateStore(dir,key);
 try{
  const cat=experienceCatalog(store);assert.equal(cat.snapshots.length,2);assert.equal(cat.fresh,true);
  const current=cat.latest_ref,old=cat.snapshots[1].snapshot_ref;
  const first=experienceView(store,{snapshot_ref:current,mode:'retrospective',cutoff:cutoffs[0]});
  assert.equal(first.counts.tracks,1);assert.equal(first.writable,false);
  const known=experienceView(store,{snapshot_ref:current,mode:'known_at_cutoff',cutoff:cutoffs[0]});assert.equal(known.counts.tracks,0);
  const v=experienceView(store,{snapshot_ref:current,mode:'retrospective',cutoff:later});
  const garden=v.tracks.items.find(x=>x.object_key==='object:garden');
  const d=experienceView(store,{snapshot_ref:current,mode:'retrospective',cutoff:later,track_ref:garden.track_ref}).detail;
  assert.equal(d.formed,1);assert.ok(d.timeline.length>=2);assert.equal(d.first_version_at,'2018-01-01T00:00:00.000Z');
  assert.ok(d.genealogy.edges.items.length>0);
  const historical=experienceView(store,{snapshot_ref:current,mode:'retrospective',cutoff:cutoffs[1],track_ref:garden.track_ref});
  assert.equal(historical.detail.genealogy.groups,null);assert.ok(historical.detail.genealogy.edges.items.every(e=>e.to.cutoff<=cutoffs[1]));
  assert.equal(experienceEvidence(store,{snapshot_ref:current,signal_refs:d.signal_refs}).items[0].anchor.quote.length>0,true);
  assert.throws(()=>experienceEvidence(store,{snapshot_ref:current,signal_refs:['fs_'+'0'.repeat(64)]}));
  const review=experienceReviews(store,{snapshot_ref:current});const c=review.claims.items[0];
  const request={schema_version:1,batch_id:review.batch_id,submission_id:'fixture-review',reviewed_at:later,actor:'self',decisions:[{claim_id:c.claim_id,revision_id:c.revision_id,decision:'accept',note:null,correction:null}]};
  assert.throws(()=>experienceSubmitReview(store,{snapshot_ref:old,request},later));
  assert.equal(experienceSubmitReview(store,{snapshot_ref:current,request},later).inserted,true);
  assert.equal(experienceReviews(store,{snapshot_ref:current,filter:'accepted_by_self'}).claims.total,1);
 }finally{store.close()}
 addUnprocessedFixture(dir,key);
 const next=new PrivateStore(dir,key);try{const cat=experienceCatalog(next);assert.equal(cat.fresh,false);assert.equal(experienceReviews(next,{snapshot_ref:cat.latest_ref}).writable,false)}finally{next.close()}
});
test('loopback server rejects unauthenticated, foreign origin, host and traversal; no plaintext export',async t=>{
 const dir=temp(t),key=randomBytes(32);populateFormationExperience(dir,key);
 const app=await startFormationExperience(dir,key);t.after(()=>app.close());
 const token=app.url.split('#')[1],headers={'Content-Type':'application/json',Origin:app.origin,Authorization:'Bearer '+token};
 const req=(path,extra={},body={})=>fetch(app.origin+path,{method:'POST',headers:{...headers,...extra},body:JSON.stringify(body)});
 assert.match(app.origin,/^http:\/\/127\.0\.0\.1:\d+$/);
 const shell=await fetch(app.origin+'/');assert.equal(shell.status,200);assert.equal(shell.headers.get('cache-control'),'no-store');assert.match(shell.headers.get('content-security-policy'),/frame-ancestors 'none'/);assert.ok(!(await shell.text()).includes('庭の探究'));
 assert.equal((await req('/api/catalog',{Authorization:'Bearer invalid'})).status,403);
 assert.equal((await req('/api/catalog',{Origin:'https://example.invalid'})).status,403);
 assert.equal((await req('/api/catalog',{'Sec-Fetch-Site':'cross-site'})).status,403);
 const {request}=await import('node:http');
 const hostStatus=await new Promise((ok,fail)=>{const q=request(app.origin+'/api/catalog',{method:'POST',headers:{...headers,Host:'example.invalid'}},r=>{r.resume();ok(r.statusCode)});q.on('error',fail);q.end('{}')});
 assert.equal(hostStatus,403);
 assert.equal((await fetch(app.origin+'/formation-review.enc.json')).status,404);
 const catalog=await req('/api/catalog');assert.equal(catalog.status,200);assert.equal(catalog.headers.get('access-control-allow-origin'),null);
 const data=await catalog.json();assert.equal(data.snapshots.length,1);
 assert.equal((await req('/api/view',{}, {snapshot_ref:data.latest_ref,mode:'retrospective',cutoff:at})).status,200);
 assert.equal((await req('/api/view',{}, {snapshot_ref:data.latest_ref,mode:'bad',cutoff:at})).status,400);
 assert.ok(readdirSync(dir).every(name=>name.endsWith('.enc.json')));
});
test('experience assets cannot be included by public site allowlist',()=>{
 const layout=JSON.parse(readFileSync(new URL('../config/public-site-layout.json',import.meta.url),'utf8'));
 for(const path of [...Object.keys(layout.files),...Object.keys(layout.optionalFiles??{}),...layout.trees.map(t=>t.source)])assert.ok(!/^pie(?:\/|$)/.test(path));
 const html=readFileSync(new URL('../pie/experience/index.html',import.meta.url),'utf8');assert.ok(!/https?:\/\//.test(html));
});
