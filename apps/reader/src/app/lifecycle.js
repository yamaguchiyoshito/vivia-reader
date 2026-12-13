// Reader lifecycle: cancel incomplete mounts, retain completed view state.
export function createExperienceLifecycle({mount,onStart=()=>{},onState=()=>{},onClear=()=>{},onError=()=>{}}){
  const records=new Map();
  let selected=null,generation=0;
  function state(record,next){record.state=next;onState(record,next)}
  function current(record){return records.get(record.entry.id)===record&&!record.lifetime.signal.aborted}
  function remove(id){
    const record=records.get(id);
    if(!record)return;
    records.delete(id);record.activity.abort();record.lifetime.abort();
    state(record,'disposed');onClear(record);
  }
  function deactivate(id){
    const record=records.get(id);
    if(!record)return;
    if(record.state==='loading'){remove(id);return;}
    if(record.state==='active'){record.activity.abort();state(record,'inactive')}
  }
  function select(entry,panel,resumeId){
    const id=entry.id;
    if(selected!==id){
      if(selected!==null)deactivate(selected);
      selected=id;
    }
    // Explicit passage links retain the existing remount/restore semantics.
    if(resumeId)remove(id);
    const previous=records.get(id);
    if(previous){
      if(previous.state==='inactive'){previous.activity=new AbortController();state(previous,'active')}
      return previous.task;
    }
    const record={entry,panel,resumeId,generation:++generation,lifetime:new AbortController(),activity:new AbortController(),state:'loading',task:null};
    record.scope=Object.freeze({
      signal:record.lifetime.signal,
      get activeSignal(){return record.activity.signal},
      get active(){return current(record)&&selected===id&&!record.activity.signal.aborted}
    });
    records.set(id,record);
    state(record,'loading');onStart(record);
    record.task=Promise.resolve().then(()=>{
      if(!current(record))return;
      return mount(entry,panel,record.scope,resumeId);
    }).then(()=>{
      if(current(record)&&selected===id)state(record,'active');
    }).catch(error=>{
      if(!current(record))return;
      records.delete(id);record.activity.abort();record.lifetime.abort();
      state(record,'error');onError(record,error);
    });
    return record.task;
  }
  function disposeAll(){
    selected=null;
    for(const id of [...records.keys()])remove(id);
  }
  return {select,disposeAll,getState:id=>records.get(id)?.state??'idle',get selected(){return selected}};
}
