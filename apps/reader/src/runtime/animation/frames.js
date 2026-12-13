// Shared one-shot frame queue. Simulation clocks and rendering policy stay with each scene.
export function createFrameScheduler({
  requestFrame=callback=>globalThis.requestAnimationFrame(callback),
  cancelFrame=id=>globalThis.cancelAnimationFrame(id),
  now=()=>globalThis.performance.now(),
  onError=error=>{if(typeof globalThis.reportError==='function')globalThis.reportError(error);else queueMicrotask(()=>{throw error})}
}={}){
  const queue=new Map(), owners=new Map();
  let measurement=null;
  let nextId=1,native=null,flushing=false,nativeRequests=0,nativeFrames=0,maxBatch=0;
  function schedule(){
    if(native!==null||flushing||!queue.size)return;
    native=requestFrame(flush);nativeRequests++;
  }
  function cancelIdle(){
    if(native!==null&&!queue.size){cancelFrame(native);native=null}
  }
  function remove(id){
    const job=queue.get(id);
    if(!job)return null;
    queue.delete(id);job.ids.delete(id);job.stats.pending--;
    return job;
  }
  function flush(timestamp){
    native=null;nativeFrames++;flushing=true;
    const batch=[...queue.keys()];
    maxBatch=Math.max(maxBatch,batch.length);
    const session=measurement;
    let measuredCallbacks=0,callbackMs=0;
    try{
      // A callback requested during dispatch belongs to the next browser frame.
      for(const id of batch){
        const job=remove(id);
        if(!job)continue; // Another callback canceled it before dispatch.
        if(!job.active()){job.stats.skipped++;continue}
        job.stats.executed++;
        const measuring=session&&measurement===session&&job.owner===session.owner;
        if(!measuring){try{job.callback(timestamp)}catch(error){onError(error)};continue}
        const start=now();
        try{job.callback(timestamp)}catch(error){onError(error)}finally{
          measuredCallbacks++;callbackMs+=Math.max(0,now()-start);
        }
      }
    }finally{
      if(session&&measurement===session&&measuredCallbacks)session.record(timestamp,callbackMs,measuredCallbacks);
      flushing=false;schedule();
    }
  }
  function client(owner,signal,isActive=()=>true){
    if(typeof owner!=='string'||!owner)throw TypeError('Frame owner is required');
    if(!owners.has(owner))owners.set(owner,{requested:0,executed:0,cancelled:0,skipped:0,pending:0});
    const stats=owners.get(owner),ids=new Set();
    const active=()=>!signal?.aborted&&isActive();
    function request(callback){
      if(typeof callback!=='function')throw TypeError('Frame callback is required');
      if(!active()){stats.skipped++;return 0}
      const id=nextId++;
      ids.add(id);stats.requested++;stats.pending++;
      queue.set(id,{owner,ids,stats,active,callback});schedule();
      return id;
    }
    function cancel(id){
      if(!ids.has(id))return;
      if(remove(id))stats.cancelled++;
      cancelIdle();
    }
    function cancelAll(){for(const id of ids)cancel(id)}
    signal?.addEventListener('abort',cancelAll,{once:true});
    return {request,cancel,cancelAll};
  }
  function stats(){
    return {nativeRequests,nativeFrames,maxBatch,pending:queue.size,nativePending:native!==null,
      owners:Object.fromEntries([...owners].map(([owner,counters])=>[owner,{...counters}]))};
  }
  // Profiling is opt-in: no timing reads or sample allocation outside a session.
  function startMeasurement({owner,capacity=8192,budgetMs=16.7}={}){
    if(measurement)throw Error('Frame measurement already active');
    if(typeof owner!=='string'||!owner||!Number.isInteger(capacity)||capacity<1||capacity>16384||!Number.isFinite(budgetMs)||budgetMs<=0)throw TypeError('Invalid frame measurement options');
    const samples=[];let frameCount=0,callbackCount=0,overBudgetFrames=0,multiCallbackFrames=0,lastTimestamp=null,totalCallbackMs=0,result=null;
    const session={owner,record(timestamp,callbackMs,callbacks){
      const intervalMs=lastTimestamp===null?null:timestamp-lastTimestamp;
      lastTimestamp=timestamp;
      samples[frameCount%capacity]={timestamp,intervalMs,callbackMs,callbacks};
      frameCount++;callbackCount+=callbacks;totalCallbackMs+=callbackMs;
      if(callbackMs>budgetMs)overBudgetFrames++;
      if(callbacks>1)multiCallbackFrames++;
    }};
    measurement=session;
    return {stop(){
      if(!result){
        if(measurement===session)measurement=null;
        const start=frameCount>capacity?frameCount%capacity:0;
        result={owner,budgetMs,frameCount,callbackCount,totalCallbackMs,overBudgetFrames,multiCallbackFrames,
          droppedSamples:Math.max(0,frameCount-capacity),samples:[...samples.slice(start),...samples.slice(0,start)]};
      }
      return {...result,samples:result.samples.map(sample=>({...sample}))};
    }};
  }
  return {client,stats,startMeasurement};
}
// All shipped scene modules import this exact versioned singleton.
export const frameScheduler=createFrameScheduler();
