// Synthetic only: shared model/HTTP/browser fixture. No user data or credentials.
import {normalize} from '../pie/core/evidence.mjs';
import {PrivateStore} from '../pie/core/private-store.mjs';
export const at='2026-01-01T00:00:00.000Z',later='2026-02-01T00:00:00.000Z';
export const source={source_id:'fixture-source',provider:'cosense',account_id:'fixture-account',person_id:'fixture-person',adapter_id:'fixture',scope:'restricted',enabled:true,capabilities:{delta:false,deletion:false}};
const date=d=>d+'T00:00:00.000Z';
export const cutoffs=['2020-01-01','2020-02-01','2020-03-01','2020-04-01','2020-05-01','2020-06-15','2020-07-01','2020-08-01'].map(date);
const rules={schema_version:1,rules:[
 ['object','garden','garden topic','庭の探究'],['object','water','water topic','水の探究'],['context','workshop','in workshop','制作環境'],['context','studio','in studio','別の環境'],['method','compare','compare plots','比較'],['objective','collect','collect seeds','種の収集'],['objective','create','create habitats','環境の生成'],['commitment','build','built a plot','制作']
].map(([axis,key,alias,label])=>({axis,key,label,aliases:[alias]}))};
const rec=(id,d,text,observed=at)=>normalize({external_id:id,title:'Synthetic note',item_type:'document',text,created_at:d?date(d):null,origin:'human',authorship:{kind:'self_authored',author_ref:source.person_id,ai_contribution:'none'}},source,observed);
export function populateFormationExperience(dir,key,{second=false}={}){
 const store=new PrivateStore(dir,key),when=second?later:at;
 const evidence=second?[rec('earlier','2018-01-01','garden topic earlier <img src=x onerror=alert(1)>',later)]:[
  rec('seed','2020-01-01','garden topic'),
  ...['2020-02-01','2020-03-01','2020-04-01','2020-05-01','2020-06-01'].map((d,i)=>rec('practice-'+i,d,'garden topic in workshop compare plots '+(i<2?'collect seeds':'create habitats')+' built a plot synthetic '+i)),
  rec('water','2020-07-01','water topic in studio compare plots create habitats built a plot water'),
  rec('undated',null,'garden topic undated')
 ];
 try{
  for(const e of evidence)store.put(e);
  store.commit({source_id:source.source_id,status:'partial',complete:false,cursor:null,count:evidence.length,inserted:evidence.length,observed_at:when,coverage:{fixture:true}});
  store.buildFormationSignals({sources:[source],rules,asOf:when});
  store.buildFormationReconstruction({sources:[source],recordedAt:when,cutoffs:second?[date('2018-01-01'),...cutoffs]:cutoffs});
  store.buildFormationGenealogy({sources:[source],recordedAt:when});
  return store.prepareFormationReview();
 }finally{store.close()}
}
export function addUnprocessedFixture(dir,key){
 const store=new PrivateStore(dir,key);
 try{store.put(rec('pending','2017-01-01','garden topic pending',later));store.commit({source_id:source.source_id,status:'partial',complete:false,cursor:null,count:1,inserted:1,observed_at:later})}finally{store.close()}
}

export function populateSemanticLinks(dir,key,recordedAt){
 const store=new PrivateStore(dir,key);
 const rules={schema_version:1,scopes:[{key:'garden',label:'合成の探究経路',bridges:[{key:'purpose',kind:'purpose',from_key:'object:garden',to_key:'objective:collect',max_gap_days:3650,rationale:'Synthetic association'},{key:'execution',kind:'execution',from_key:'method:compare',to_key:'commitment:build',max_gap_days:365,rationale:'Synthetic association'}]}]};
 try{return store.buildFormationLinks({sources:[source],rules,recordedAt})}finally{store.close()}
}
