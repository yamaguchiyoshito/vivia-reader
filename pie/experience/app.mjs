import {renderCoverage,renderTracks,renderDetail,renderEvidence,renderReviews,renderLinkReviews,el} from './views.mjs';
const $=id=>document.getElementById(id);
const token=location.hash.slice(1);
history.replaceState(null,'',location.pathname);
const state={catalog:null,snapshot:null,cutoff:null,mode:'retrospective',track:null,query:'',offset:0,edgeOffset:0,tab:'explore',reviewFilter:'priority',reviewOffset:0,linkSnapshot:null,linkMode:'retrospective',linkFilter:'pending',linkScope:null,linkOffset:0,evidenceRefs:[],epoch:0,evidenceEpoch:0};
async function api(path,body={}){
 const response=await fetch(path,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:JSON.stringify(body),cache:'no-store',credentials:'omit',redirect:'error'});
 if(!response.ok)throw Error('ローカル操作に失敗しました。最新のURL、保存済み履歴、設定、排他ロックを確認してください。');
 return response.json();
}
function status(text,error=false){$('status').textContent=text;$('status').classList.toggle('error',error)}
function options(select,values,selected){
 select.replaceChildren(...values.map(([v,t])=>{const o=el('option',t);o.value=v;return o}));select.value=selected??'';
}
function clearEvidence(){state.evidenceEpoch++;$('evidence').hidden=true;$('evidence-body').replaceChildren();state.evidenceRefs=[]}
async function openEvidence(refs,offset=0){
 const epoch=++state.evidenceEpoch,snapshot=state.snapshot;state.evidenceRefs=refs;
 try{
  const data=await api('/api/evidence',{snapshot_ref:snapshot,signal_refs:refs,offset});
  if(epoch!==state.evidenceEpoch||snapshot!==state.snapshot)return;
  $('evidence').hidden=false;renderEvidence($('evidence-body'),data,next=>openEvidence(refs,next));$('evidence').scrollIntoView({block:'nearest'});
 }catch(e){if(epoch===state.evidenceEpoch)status(e.message,true)}
}
function resetSelection(){state.track=null;state.offset=0;state.edgeOffset=0;state.reviewOffset=0;clearEvidence()}
function selectSnapshot(id){
 const s=state.catalog.snapshots.find(x=>x.snapshot_ref===id);
 if(!s)return;
 state.snapshot=id;state.cutoff=s.as_of;options($('cutoff'),s.cutoffs.map(t=>[t,t.slice(0,10)+' '+t.slice(11,19)+' UTC']),state.cutoff);resetSelection();
}
async function loadCatalog(){
 const epoch=++state.epoch;status('履歴を読み込んでいます。');
 try{
  const c=await api('/api/catalog');if(epoch!==state.epoch)return;state.catalog=c;
  if(!c.snapshots.length){status('形成史がまだありません。ローカルでM8.6のバックフィルを完了してください。');$('coverage').replaceChildren();$('tracks').replaceChildren();$('detail').replaceChildren();$('review').replaceChildren();return}
  const id=c.snapshots.some(s=>s.snapshot_ref===state.snapshot)?state.snapshot:c.latest_ref;
  options($('snapshot'),c.snapshots.map(s=>[s.snapshot_ref,s.recorded_at.replace('T',' ').slice(0,19)+' UTC']),id);selectSnapshot(id);await render();
 }catch(e){if(epoch===state.epoch)status(e.message,true)}
}
async function renderLinks(){
 const epoch=++state.epoch;status('意味的接続を読み込んでいます。');
 try{
  const c=await api('/api/link-catalog');if(epoch!==state.epoch)return;
  if(!c.snapshots.some(s=>s.snapshot_ref===state.linkSnapshot)){state.linkSnapshot=c.latest_ref;state.linkScope=null;state.linkOffset=0}
  if(!state.linkSnapshot){renderLinkReviews($('links'),c,null,{});status('意味的接続は未生成です。');return}
  const snapshot=state.linkSnapshot,mode=state.linkMode;
  const r=await api('/api/links',{snapshot_ref:snapshot,mode,filter:state.linkFilter,scope_key:state.linkScope,offset:state.linkOffset});if(epoch!==state.epoch)return;
  const change=(key,value)=>{state[key]=value;state.linkOffset=0;render()};
  renderLinkReviews($('links'),c,r,{snapshot,mode,filter:state.linkFilter,scope:state.linkScope,setSnapshot:id=>{state.linkScope=null;change('linkSnapshot',id)},setMode:m=>change('linkMode',m),setFilter:f=>change('linkFilter',f),setScope:k=>change('linkScope',k),move:n=>{state.linkOffset=n;render()},submit:async decision=>{
   if(epoch!==state.epoch)return;
   const request={schema_version:1,snapshot_ref:snapshot,submission_id:crypto.randomUUID(),reviewed_at:new Date().toISOString(),actor:'self',...decision};
   try{await api('/api/link-review',request);if(epoch===state.epoch){state.linkOffset=0;await render();status('接続に対する本人の判断を保存しました。')}}catch(e){if(epoch===state.epoch)status(e.message,true)}
  }});
  status(r.writable?'現在の意味的接続':'過去の接続・古い解析（閲覧専用）');
 }catch(e){if(epoch===state.epoch){$('links').replaceChildren();status(e.message,true)}}
}
async function render(){
 $('time-controls').hidden=state.tab==='links';$('coverage').hidden=state.tab==='links';
 $('links').hidden=state.tab!=='links';$('explore').hidden=state.tab!=='explore';$('review').hidden=state.tab!=='review';
 if(state.tab==='links')return renderLinks();
 if(!state.snapshot){status('形成史がまだありません。');return;}
 const epoch=++state.epoch,selected=state.snapshot,cutoff=state.cutoff,mode=state.mode;
 status('読み込み中…');
 try{
  let v=await api('/api/view',{snapshot_ref:selected,mode,cutoff,track_ref:state.track,offset:state.offset,query:state.query,edge_offset:state.edgeOffset});
  if(epoch!==state.epoch)return;
  if(state.tab==='explore'&&!state.track&&v.tracks.items.length){state.track=v.tracks.items[0].track_ref;v=await api('/api/view',{snapshot_ref:selected,mode,cutoff,track_ref:state.track,offset:state.offset,query:state.query,edge_offset:0});if(epoch!==state.epoch)return}
  renderCoverage($('coverage'),v);
  $('explore').hidden=state.tab!=='explore';$('review').hidden=state.tab!=='review';
  if(state.tab==='explore'){
   renderTracks($('tracks'),v,id=>{state.track=id;state.edgeOffset=0;clearEvidence();render()},n=>{state.offset=n;state.track=null;state.edgeOffset=0;clearEvidence();render()});
   renderDetail($('detail'),v.detail,{openEvidence,moveEdges:n=>{state.edgeOffset=n;render()}});
  }else{
   const r=await api('/api/reviews',{snapshot_ref:selected,filter:state.reviewFilter,offset:state.reviewOffset});if(epoch!==state.epoch)return;
   r.writable=r.writable&&v.writable;
   renderReviews($('review'),r,{filter:state.reviewFilter,setFilter:f=>{state.reviewFilter=f;state.reviewOffset=0;render()},move:n=>{state.reviewOffset=n;render()},openEvidence,prepare:async()=>{try{await api('/api/prepare',{snapshot_ref:selected});if(epoch===state.epoch)await render()}catch(e){status(e.message,true)}},submit:async decision=>{
    if(epoch!==state.epoch)return;
    const request={schema_version:1,batch_id:r.batch_id,submission_id:crypto.randomUUID(),reviewed_at:new Date().toISOString(),actor:'self',decisions:[decision]};
    try{await api('/api/review',{snapshot_ref:selected,request});if(epoch===state.epoch){state.reviewOffset=0;clearEvidence();await render();status('本人の判断を暗号化履歴に保存しました。')}}catch(e){status(e.message,true)}
   }});
  }
  status((v.writable?'現在の保存時点':'過去の時点・履歴（閲覧専用）')+(state.catalog.fresh?'':' · 最新の解析は未完了または古い状態です。'));
 }catch(e){if(epoch===state.epoch){$('detail').replaceChildren();$('review').replaceChildren();status(e.message,true)}}
}
$('snapshot').addEventListener('change',()=>{selectSnapshot($('snapshot').value);render()});
$('cutoff').addEventListener('change',()=>{state.cutoff=$('cutoff').value;resetSelection();render()});
$('clock').addEventListener('change',()=>{state.mode=$('clock').value;resetSelection();render()});
$('search').addEventListener('change',()=>{state.query=$('search').value;resetSelection();render()});
$('reload').addEventListener('click',loadCatalog);
$('close-evidence').addEventListener('click',clearEvidence);
for(const tab of ['explore','review','links'])$('nav-'+tab).addEventListener('click',()=>{state.tab=tab;clearEvidence();for(const t of ['explore','review','links'])$('nav-'+t).setAttribute('aria-pressed',String(t===tab));render()});
if(!/^[a-f0-9]{64}$/.test(token)){status('認証URLがありません。起動時に表示されたローカルURLを開き直してください。',true)}
else loadCatalog();
