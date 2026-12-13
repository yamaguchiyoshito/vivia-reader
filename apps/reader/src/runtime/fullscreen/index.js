// Preserve the mounted scene; prefer native fullscreen and fall back to a viewport dialog.
export function bindFullscreen({scene,root,expanded,button,signal,lifecycle,onChange=()=>{},onError=()=>{},blocked=()=>false,doc=document}){
 const home=scene.parentNode;
 let switching=false,disposed=false,wasBig=false,activeSignal=signal;
 const native=()=>root.fullscreenElement===scene||doc.fullscreenElement===scene;
 const big=()=>native()||expanded.open;
 const active=()=>!disposed&&!signal.aborted&&!activeSignal.aborted;
 function restore(){
  if(!expanded.open&&scene.parentNode===expanded)home.append(scene);
 }
 function sync(){
  if(disposed)return;
  const isBig=big();
  scene.classList.toggle('big',isBig);
  const label=isBig?'全画面を解除':'全画面表示';
  button.title=label;button.setAttribute('aria-label',label);button.setAttribute('aria-pressed',String(isBig));
  button.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+(isBig?
   'M4 9h5V4M15 4v5h5M20 15h-5v5M9 20v-5H4':
   'M9 4H4v5M15 4h5v5M20 15v5h-5M4 15v5h5')+'"/></svg>';
  if(wasBig!==isBig){
   wasBig=isBig;
   if(active()){onChange(isBig);if(!blocked())button.focus({preventScroll:true})}
  }
 }
 function closeFallback(){
  if(expanded.open)expanded.close();
  restore();sync();
 }
 function close(){
  closeFallback();
  if(native())Promise.resolve(doc.exitFullscreen()).then(sync,()=>{});
 }
 async function toggle(){
  if(switching||!active()||blocked())return;
  const requestSignal=activeSignal;
  switching=true;
  try{
   if(expanded.open){closeFallback();return}
   if(native()){await doc.exitFullscreen();return}
   if(doc.fullscreenEnabled!==false&&typeof scene.requestFullscreen==='function'){
    try{
     await scene.requestFullscreen();
     if(disposed||signal.aborted||requestSignal.aborted){if(native())await doc.exitFullscreen();return}
     if(native()){sync();return}
    }catch{}
   }
   if(disposed||signal.aborted||requestSignal.aborted)return;
   expanded.append(scene);
   try{expanded.showModal()}catch(err){restore();throw err}
   sync();
  }catch{
   if(!expanded.open)restore();
   if(active()&&!requestSignal.aborted)onError();
  }finally{switching=false;sync()}
 }
 const onClose=()=>{restore();sync()};
 const onKey=e=>{
  if(e.key==='Escape'&&big()&&!blocked()){
   e.preventDefault();e.stopPropagation();toggle();
  }
 };
 button.addEventListener('click',toggle,{signal});
 expanded.addEventListener('close',onClose,{signal});
 const onActivate=lifecycle?.onActivate??(start=>start(signal));
 onActivate(next=>{
  activeSignal=next;
  doc.addEventListener('fullscreenchange',sync,{signal:next});
  root.addEventListener('keydown',onKey,{signal:next});
  next.addEventListener('abort',close,{once:true});sync();
 });
 signal.addEventListener('abort',()=>{disposed=true;close()},{once:true});
 return {isExpanded:big,toggle,close};
}
