import test from 'node:test';
import assert from 'node:assert/strict';
import {bindFullscreen} from '../apps/reader/src/runtime/fullscreen/index.js';

function fixture(mode='native'){
 const signal=new AbortController(),root=new EventTarget(),doc=new EventTarget(),home={append(n){n.parentNode=this}};
 const expanded=new EventTarget();expanded.open=false;expanded.append=n=>{n.parentNode=expanded};
 expanded.showModal=()=>{expanded.open=true};expanded.close=()=>{expanded.open=false;expanded.dispatchEvent(new Event('close'))};
 const attrs={};const button=new EventTarget();button.setAttribute=(k,v)=>attrs[k]=v;button.focus=()=>{};
 const scene={parentNode:home,big:false,classList:{toggle(_k,v){scene.big=v}}};
 let errors=0,blocked=false,changes=[];
 doc.fullscreenEnabled=mode!=='fallback';
 doc.exitFullscreen=async()=>{root.fullscreenElement=null;doc.dispatchEvent(new Event('fullscreenchange'))};
 scene.requestFullscreen=async()=>{
  if(mode==='reject')throw Error('not supported');
  root.fullscreenElement=scene;doc.dispatchEvent(new Event('fullscreenchange'));
 };
 const control=bindFullscreen({scene,root,expanded,button,signal:signal.signal,doc,
   blocked:()=>blocked,onError:()=>errors++,onChange:v=>changes.push(v)});
 return {signal,root,doc,home,expanded,button,attrs,scene,control,changes,errors:()=>errors,block:v=>{blocked=v}};
}
test('native fullscreen and exit preserve the scene and update the icon state',async()=>{
 const f=fixture();assert.equal(f.attrs['aria-pressed'],'false');
 await f.control.toggle();assert.equal(f.root.fullscreenElement,f.scene);assert.equal(f.scene.parentNode,f.home);
 assert.equal(f.attrs['aria-label'],'全画面を解除');assert.equal(f.scene.big,true);
 await f.doc.exitFullscreen();assert.equal(f.scene.big,false);assert.deepEqual(f.changes,[true,false]);
});
for(const mode of ['fallback','reject'])test(mode+' moves the same scene into a viewport dialog and restores on close',async()=>{
 const f=fixture(mode);
 await f.control.toggle();assert.equal(f.expanded.open,true);assert.equal(f.scene.parentNode,f.expanded);
 assert.equal(f.control.isExpanded(),true);
 f.expanded.close();assert.equal(f.scene.parentNode,f.home);assert.equal(f.attrs['aria-pressed'],'false');
 await f.control.toggle();await f.control.toggle();assert.equal(f.scene.parentNode,f.home);assert.equal(f.errors(),0);
});
test('history modal blocks fullscreen switching; abort closes expanded dialog and restores scene',async()=>{
 const f=fixture('fallback');f.block(true);await f.control.toggle();assert.equal(f.expanded.open,false);
 f.block(false);await f.control.toggle();f.block(true);await f.control.toggle();assert.equal(f.expanded.open,true);
 f.signal.abort();assert.equal(f.expanded.open,false);assert.equal(f.scene.parentNode,f.home);
});
test('failed fallback restores scene and reports failure',async()=>{
 const f=fixture('fallback');f.expanded.showModal=()=>{throw Error('no dialog')};
 await f.control.toggle();assert.equal(f.scene.parentNode,f.home);assert.equal(f.control.isExpanded(),false);assert.equal(f.errors(),1);
});
