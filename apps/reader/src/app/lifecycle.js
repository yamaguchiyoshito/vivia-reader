// One selected Experience. Mounted instances retain their state until explicitly disposed.
// Unfinished mounts never outlive their route; every activation has its own abort scope.
export function createExperienceLifecycle({mount,onError}){
  const records=new Map();
  let current=null;

  function suspend(record){
    record.state='suspended';
    record.activation.abort();
  }
  function activate(record,entry){
    record.activation=new AbortController();
    record.state='active';
    current=record;
    try{
      for(const start of record.starts)start(record.activation.signal);
    }catch(error){discard(record);onError(entry,record.panel,error)}
  }
  function discard(record){
    if(current===record)current=null;
    if(records.get(record.id)===record)records.delete(record.id);
    record.state='disposed';
    record.activation.abort();
    record.lifetime.abort();
    record.starts.clear();
    record.panel.replaceChildren();
  }
  async function run(record,entry){
    try{
      await mount(entry,record.panel,record.scope,record.resumeId);
      if(records.get(record.id)!==record||current!==record||record.lifetime.signal.aborted)return;
      record.state='active';
    }catch(error){
      if(records.get(record.id)!==record||current!==record||record.lifetime.signal.aborted)return;
      discard(record);
      onError(entry,record.panel,error);
    }
  }
  function select(entry,panel,resumeId){
    const id=entry.id;
    // Duplicate hash events and normal navigation within a selected instance are no-ops.
    if(current?.id===id&&(!resumeId||current.resumeId===resumeId)){
      // Leaving the direct passage hash makes a later direct passage request fresh again.
      current.resumeId=resumeId;
      return current.pending;
    }
    if(current){
      if(current.state==='mounting')discard(current);
      else suspend(current);
    }
    let record=records.get(id);
    // A direct passage requests a fresh reader instance, not the previously displayed deck.
    if(record&&resumeId){discard(record);record=null}
    if(record){activate(record,entry);return record.pending}
    record={id,panel,resumeId,state:'mounting',starts:new Set(),lifetime:new AbortController(),activation:new AbortController()};
    record.scope=Object.freeze({
      signal:record.lifetime.signal,
      get activationSignal(){return record.activation.signal},
      get active(){return record.state==='mounting'||record.state==='active'},
      // Register once per mounted instance; each setup owns the supplied activation signal.
      onActivate(start){
        if(record.lifetime.signal.aborted)return;
        record.starts.add(start);
        if(!record.activation.signal.aborted)start(record.activation.signal);
      }
    });
    records.set(id,record);current=record;
    record.pending=run(record,entry);
    return record.pending;
  }
  // Nothing is selected: the front page is shown in place of every screen. The screen that was
  // selected keeps its state and is activated again when it is selected next.
  function rest(){
    if(!current)return;
    if(current.state==='mounting')discard(current);
    else{suspend(current);current=null}
  }
  function dispose(id){
    const record=records.get(id);
    if(record)discard(record);
  }
  function disposeAll(){
    for(const record of records.values())discard(record);
  }
  function state(id){return records.get(id)?.state??'unmounted'}
  return {select,rest,dispose,disposeAll,state};
}
