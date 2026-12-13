import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,readFileSync,statSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomBytes} from 'node:crypto';
import {PrivateStore} from '../pie/core/private-store.mjs';
import {normalize} from '../pie/core/evidence.mjs';
import {buildFormationSignals} from '../pie/core/formation-signals.mjs';
import {buildFormationTemporalLinks,emptyTemporalLinkHistory,appendTemporalLinkHistory} from '../pie/core/formation-temporal-linking.mjs';
import {emptyLinkReviewLedger,applyLinkReview,projectLinkReview,acceptedLinkComponents,validateLinkReviewLedger} from '../pie/core/formation-link-review.mjs';
import {experienceLinkCatalog,experienceLinkView,currentTrackLinkOverlay} from '../pie/core/formation-link-experience.mjs';
import {experienceCatalog,experienceView} from '../pie/core/formation-experience-model.mjs';
import {populateFormationExperience,populateSemanticLinks,addUnprocessedFixture,source,at,later} from './pie-formation-experience-fixture.mjs';

const day=d=>d+'T00:00:00.000Z',third='2026-03-01T00:00:00.000Z';
const rec=(id,d,body)=>normalize({external_id:id,title:'Synthetic note',item_type:'document',text:body,created_at:day(d),origin:'human',authorship:{kind:'self_authored',author_ref:source.person_id,ai_contribution:'none'}},source,at);
const data=[rec('a','2020-01-01','garden topic'),rec('b','2020-02-01','create habitats'),rec('c','2020-03-01','compare plots'),rec('d','2020-04-01','built a plot')];
const rules={schema_version:1,rules:[['object','garden','garden topic'],['objective','create','create habitats'],['method','compare','compare plots'],['commitment','build','built a plot']].map(([axis,key,alias])=>({axis,key,label:'Synthetic '+key,aliases:[alias]}))};
const bridges={schema_version:1,scopes:[{key:'garden',label:'Synthetic scope',bridges:[['purpose','object:garden','objective:create'],['approach','objective:create','method:compare'],['execution','method:compare','commitment:build']].map(([kind,from_key,to_key])=>({key:kind,kind,from_key,to_key,max_gap_days:365,rationale:'Synthetic relation'}))}]};
const build=(asOf,config=bridges)=>{
 const {snapshot}=buildFormationSignals({evidence:data,sources:[source],rules,asOf});
 return buildFormationTemporalLinks({snapshot,evidence:data,sources:[source],rules:config});
};
const choose=(s,kind)=>s.profile.views.retrospective.links.find(e=>e.kind===kind);
function request(s,e,id,decision='accept',when=at,correction=null){
 return {schema_version:1,snapshot_ref:s.snapshot_id,submission_id:id,reviewed_at:when,actor:'self',link_ref:e.link_ref,revision_ref:e.revision_ref,decision,note:null,correction};
}
test('exact accepted links connect components; rejection, hold and corrections do not enter paths',()=>{
 const h=appendTemporalLinkHistory(emptyTemporalLinkHistory(),build(at),at),s=h.snapshots[0];
 let l=emptyLinkReviewLedger();
 const a=request(s,choose(s,'purpose'),'a'),b=request(s,choose(s,'approach'),'b');
 l=applyLinkReview(l,h,a,at);assert.equal(applyLinkReview(l,h,a,later),l);
 l=applyLinkReview(l,h,b,at);
 l=applyLinkReview(l,h,request(s,choose(s,'execution'),'c','revise',at,'Different interpretation'),at);
 const p=projectLinkReview(l,h,s.snapshot_id),c=acceptedLinkComponents(p);
 assert.equal(c.length,1);assert.equal(c[0].link_refs.length,2);assert.equal(c[0].independent_units,3);
 assert.equal(p.counts.revision_requested,1);assert.equal(p.counts.accepted_by_self,2);
 assert.equal(acceptedLinkComponents(projectLinkReview(l,h,s.snapshot_id,{through:'2025-01-01T00:00:00.000Z'})).length,0);
 assert.throws(()=>applyLinkReview(l,h,{...a,decision:'reject'},later));
 assert.throws(()=>applyLinkReview(l,h,{...a,submission_id:'fake',actor:'assistant'},later));
 assert.throws(()=>applyLinkReview(l,h,{...a,submission_id:'forged',revision_ref:'ftlr_'+'0'.repeat(64)},later));
 const bad=structuredClone(l);bad.events[0].submission.decision='reject';assert.throws(()=>validateLinkReviewLedger(bad,h));
});
test('changed interpretation requires revalidation; historical views cannot receive future feedback',()=>{
 const one=appendTemporalLinkHistory(emptyTemporalLinkHistory(),build(at),at),first=one.snapshots[0];
 let l=applyLinkReview(emptyLinkReviewLedger(),one,request(first,choose(first,'purpose'),'a','reject'),at);
 l=applyLinkReview(l,one,request(first,choose(first,'approach'),'b'),at);
 const changed=structuredClone(bridges);changed.scopes[0].bridges[1].rationale='Synthetic changed interpretation';
 const two=appendTemporalLinkHistory(one,build(later,changed),later),second=two.snapshots.at(-1);
 const p=projectLinkReview(l,two,second.snapshot_id);
 assert.equal(p.counts.rejected,1);assert.equal(p.counts.needs_revalidation,1);assert.equal(acceptedLinkComponents(p).length,0);
 l=applyLinkReview(l,two,request(second,choose(second,'approach'),'c','accept',later),later);
 assert.equal(acceptedLinkComponents(projectLinkReview(l,two,second.snapshot_id)).length,1);
 assert.equal(projectLinkReview(l,two,first.snapshot_id).review_through,at);
 assert.throws(()=>applyLinkReview(l,two,request(first,choose(first,'execution'),'late','accept',later),later));
 assert.equal(projectLinkReview(l,two,second.snapshot_id,{mode:'known_at_cutoff',through:'2025-01-01T00:00:00.000Z'}).counts.accepted_by_self,undefined);
});
test('accepted shared support remains shared, never independent recurrence',()=>{
 const p=build(at),e=p.views.retrospective.links[0];
 const shared={...e,independence:'shared_or_unresolved_unit',to:{...e.to,support_unit_ref:e.from.support_unit_ref}};
 const c=acceptedLinkComponents({entries:[{status:'accepted_by_self',link:shared}]})[0];
 assert.equal(c.independent_units,1);assert.equal(c.distinct_unit_links,0);assert.equal(c.shared_or_unresolved_links,1);
});
test('private link review, fresh-only writes, exact anchor integration and no M8 mutation',t=>{
 const dir=mkdtempSync(join(tmpdir(),'pie-semantic-review-fixture-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const key=randomBytes(32);populateFormationExperience(dir,key);populateSemanticLinks(dir,key,at);
 let store=new PrivateStore(dir,key);
 try{
  const linkCatalog=experienceLinkCatalog(store),current=linkCatalog.latest_ref;
  const r=experienceLinkView(store,{snapshot_ref:current});assert.ok(r.writable&&r.rows.total>0);
  const row=r.rows.items.find(x=>x.from.signal_key==='object:garden');assert.ok(row);
  const history=store.readFormationLinkHistory(),s=history.snapshots[0],e=s.profile.views.retrospective.links.find(e=>e.link_ref===row.link_ref);
  const before=store.readFormationHistory(),m8=store.readFormationReviewLedger();
  const req=request(s,e,'fixture-accept','accept',later);
  assert.equal(store.applyFormationLinkReview(req,later).inserted,true);
  assert.equal(store.applyFormationLinkReview(req,later).inserted,false);
  assert.deepEqual(store.readFormationHistory(),before);assert.deepEqual(store.readFormationReviewLedger(),m8);
  const cat=experienceCatalog(store),v=experienceView(store,{snapshot_ref:cat.latest_ref,mode:'retrospective',cutoff:at});
  const track=v.tracks.items.find(x=>x.object_key==='object:garden');
  const detail=experienceView(store,{snapshot_ref:cat.latest_ref,mode:'retrospective',cutoff:at,track_ref:track.track_ref}).detail;
  assert.equal(detail.semantic_overlay.accepted_links,1);
  assert.ok(detail.semantic_overlay.items[0].from.anchor.quote.length);
  assert.equal(experienceView(store,{snapshot_ref:cat.latest_ref,mode:'retrospective',cutoff:'2020-01-01T00:00:00.000Z',track_ref:track.track_ref}).detail.semantic_overlay,null);
 }finally{store.close()}
 const file=join(dir,'formation-link-review.enc.json');assert.equal(statSync(file).mode&0o777,0o600);assert.ok(!readFileSync(file,'utf8').includes('fixture-accept'));
 addUnprocessedFixture(dir,key);
 store=new PrivateStore(dir,key);try{
  const c=experienceLinkCatalog(store);assert.equal(c.fresh,false);assert.equal(experienceLinkView(store,{snapshot_ref:c.latest_ref,filter:'accepted_by_self'}).writable,false);
  const s=store.readFormationLinkHistory({allowStale:true}).snapshots.at(-1);
  assert.throws(()=>store.applyFormationLinkReview(request(s,s.profile.views.retrospective.links[0],'stale','accept',third),third));
  assert.equal(store.readFormationLinkReviewLedger().events.length,1);
 }finally{store.close()}
});
