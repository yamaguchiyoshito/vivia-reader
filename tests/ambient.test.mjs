import test from 'node:test';
import assert from 'node:assert/strict';
import {AMBIENT_SPEC as spec,atmosphericState,paintAtmosphere} from '../apps/reader/src/runtime/animation/ambient.js';
import {createExperienceLifecycle} from '../apps/reader/src/app/lifecycle.js';
import {makeSurface} from '../apps/reader/src/runtime/world/surface.js';

test('the world surface freezes its ambient clock while hidden or suspended, then resumes without a jump', async t => {
  class Element extends EventTarget {
    dataset = {};
    open = false;
    focus() {}
    classList = {toggle() {}};
    setAttribute() {}
    append(...nodes) { for (const node of nodes) node.parentNode = this; }
    replaceChildren(...nodes) { this.append(...nodes); }
    getBoundingClientRect() { return {width:390, height:500}; }
    getContext() { return {setTransform() {}}; }
  }
  const document = Object.assign(new EventTarget(), {createElement:() => new Element(), hidden:false});
  const frames = new Map();
  let visible, seq = 0, surface;
  const env = {
    document, window:new EventTarget(), devicePixelRatio:1, matchMedia:() => new EventTarget(),
    requestAnimationFrame(fn) { frames.set(++seq, fn); return seq; },
    cancelAnimationFrame(id) { frames.delete(id); },
    IntersectionObserver:class {
      constructor(fn) { visible = () => fn([{isIntersecting:true}]); }
      observe() {}
      disconnect() {}
    },
    ResizeObserver:class { observe() {} disconnect() {} }
  };
  for (const [key,value] of Object.entries(env)) {
    const old = Object.getOwnPropertyDescriptor(globalThis,key);
    Object.defineProperty(globalThis,key,{value,configurable:true});
    t.after(() => old ? Object.defineProperty(globalThis,key,old) : delete globalThis[key]);
  }
  const manager = createExperienceLifecycle({
    mount({id}, panel, lifecycle) {
      if (id !== 'shoreline') return;
      surface = makeSurface(panel,id,{},lifecycle.signal,lifecycle);
      surface.start({render() {}});
    },
    onError(_entry,_panel,error) { throw error; }
  });
  function tick(ms) {
    assert.equal(frames.size, 1);
    const [render] = frames.values();
    frames.clear();
    render(ms);
    return surface.clock.seconds;
  }
  const panel = new Element();
  await manager.select({id:'shoreline'},panel);
  visible();
  assert.equal(tick(0),0);
  assert.equal(tick(1000),1);
  document.hidden = true;
  document.dispatchEvent(new Event('visibilitychange'));
  assert.equal(frames.size,0);
  document.hidden = false;
  document.dispatchEvent(new Event('visibilitychange'));
  assert.equal(tick(90000),1);
  assert.equal(tick(91000),2);
  await manager.select({id:'map'},new Element());
  assert.equal(frames.size,0);
  await manager.select({id:'shoreline'},panel);
  visible();
  assert.equal(tick(200000),2);
  assert.equal(tick(200500),2.5);
  manager.disposeAll();
  assert.equal(frames.size,0);
});

test('state is deterministic, bounded, continuous and coupled',()=>{
 for(let t=0;t<=3600;t+=.25){
  const m=atmosphericState(t);
  for(const [key,p] of [['x',spec.lightPosition],['light',spec.lightStrength],['fog',spec.fog],['tone',spec.skyTone],['reflect',spec.reflection]]){
   assert.ok(m[key]>=p.min-1e-12&&m[key]<=p.max+1e-12,key);
   assert.ok(Math.abs(m[key]-atmosphericState(t+.001)[key])<.0001,key);
  }
  const expected=spec.reflection.min+(spec.reflection.max-spec.reflection.min)*(
   spec.reflection.lightWeight*(m.light-spec.lightStrength.min)/(spec.lightStrength.max-spec.lightStrength.min)+
   spec.reflection.fogWeight*(spec.fog.max-m.fog)/(spec.fog.max-spec.fog.min));
  assert.ok(Math.abs(m.reflect-expected)<1e-12);
 }
 assert.deepEqual(atmosphericState(180),atmosphericState(180));
 assert.notDeepEqual(atmosphericState(0),atmosphericState(180));
 const dist=t=>Object.keys(atmosphericState(0)).reduce((sum,k)=>sum+Math.abs(atmosphericState(t)[k]-atmosphericState(0)[k]),0);
 assert.ok(dist(5)<dist(180));assert.ok(dist(30)<dist(600));
});
test('atmosphere renderer uses separate canvas, bounds and fixed horizon',()=>{
 const calls=[],gradient=()=>({addColorStop:(...a)=>calls.push(['stop',...a])});
 const canvas={clearRect:(...a)=>calls.push(['clear',...a]),fillRect:(...a)=>calls.push(['fill',...a]),createLinearGradient:gradient,createRadialGradient:gradient,save(){},restore(){},beginPath(){},rect:(...a)=>calls.push(['clip',...a]),clip(){}};
 const state=paintAtmosphere(canvas,1000,600,180);
 assert.deepEqual(state,atmosphericState(180));
 assert.deepEqual(calls[0],['clear',0,0,1000,600]);
 assert.ok(calls.some(c=>c[0]==='clip'&&c[2]===600*spec.horizonRatio));
 assert.ok(calls.filter(c=>c[0]==='fill').length>=4);
});
