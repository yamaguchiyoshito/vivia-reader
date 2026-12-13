// One selected Experience. Mounted instances retain their state until explicitly disposed.
// Unfinished mounts never outlive their route; every activation has its own abort scope.
export function createExperienceLifecycle({mount,onError}){
  const records=new Map();
  let current=null;

  function suspend(record){
    record.state='suspended';
    record.activation.abort();
  }
  function activate(record){
    record.activation=new AbortController();
    record.state='active';
    current=record;
  }
  function discard(record){
    if(current===record)current=null;
    if(records.get(record.id)===record)records.delete(record.id);
    record.state='disposed';
    record.activation.abort();
    record.lifetime.abort();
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
    if(record){activate(record);return record.pending}
    record={id,panel,resumeId,state:'mounting',lifetime:new AbortController(),activation:new AbortController()};
    record.scope=Object.freeze({
      signal:record.lifetime.signal,
      get activationSignal(){return record.activation.signal},
      get active(){return record.state==='mounting'||record.state==='active'}
    });
    records.set(id,record);current=record;
    record.pending=run(record,entry);
    return record.pending;
  }
  function dispose(id){
    const record=records.get(id);
    if(record)discard(record);
  }
  function disposeAll(){
    for(const record of records.values())discard(record);
  }
  function state(id){return records.get(id)?.state??'unmounted'}
  return {select,dispose,disposeAll,state};
}
