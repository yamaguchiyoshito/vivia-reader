import test from 'node:test';
import assert from 'node:assert/strict';
import {createWordField,worldPose,projectPoint,transmittance,visibilityState,advanceVisibility,bounds,inside,selectVisible} from '../apps/reader/src/experiences/fog/entity-field.js';
import {createNoiseVolume} from '../apps/reader/src/experiences/fog/volume-model.js';
const pool=Array.from({length:6},(_,i)=>({id:String(i),title:'Article '+i,fragment:'A fragment of a sentence.'}));
test('world anchors and drift are independent of article identity and viewport',()=>{
  const a=createWordField(pool,123),b=createWordField(pool.map(p=>({...p,id:p.id+'b'})),123);
  for(let i=0;i<6;i++){
    assert.deepEqual(a[i].anchor,b[i].anchor);
    assert.ok(a[i].anchor[1]>=.9&&a[i].anchor[1]<=2.5);
    const [min,max]=[[6,12],[14,24],[28,42]][Math.floor(i/2)];assert.ok(a[i].anchor[2]>=min&&a[i].anchor[2]<=max);
    for(const t of [0,5,30,120,600]){
      const p=worldPose(a[i],t);assert.deepEqual(p,worldPose(b[i],t));assert.ok(p.every((v,j)=>Math.abs(v-a[i].anchor[j])<=[.65,.18,.4][j]));
      assert.ok(Math.hypot(...p.map((v,j)=>v-worldPose(a[i],t+.001)[j]))<.0001);
    }
    assert.notDeepEqual(worldPose(a[i],0),worldPose(a[i],600));
  }
  const near=projectPoint([1,1.6,6],1440,800),far=projectPoint([1,1.6,30],1440,800);
  assert.ok(Math.abs((near.x-720)/(far.x-720)-5)<1e-10);
});
test('12 midpoint rays reproduce analytic uniform extinction and shared medium',()=>{
  for(const z of [6,12,24,42])assert.ok(Math.abs(transmittance(null,[0,1.6,z],0,()=>.06)-Math.exp(-.06*z))<1e-6);
  const v=createNoiseVolume(42);assert.ok(transmittance(v,[1,1.6,6],0)>transmittance(v,[5,1.6,30],0));
});
test('visibility hysteresis requires continuous active time and retains middle state',()=>{
  const s=visibilityState();
  assert.equal(advanceVisibility(s,.5,0),false);assert.equal(advanceVisibility(s,.47,1000),false);
  assert.equal(advanceVisibility(s,.5,1500),false);assert.equal(advanceVisibility(s,.5,2999),false);
  assert.equal(advanceVisibility(s,.5,3000),true);assert.equal(advanceVisibility(s,.42,6000),true);
  assert.equal(advanceVisibility(s,.35,7000),true);assert.equal(advanceVisibility(s,.35,8999),true);
  assert.equal(advanceVisibility(s,.35,9000),false);
});
test('visibility cap, collision and protected focus while allowing genuinely empty scene',()=>{
  const size={w:80,h:44,tail:68};
  const c=(slot,x,y,protectedEntry=false,previous=false,eligible=true)=>({slot,rect:bounds({x,y},size),protected:protectedEntry,previous,eligible});
  const cs=[c(0,120,130),c(1,128,130,true),c(2,370,130),c(3,600,130),c(4,850,130),c(5,10,130)];
  assert.deepEqual(selectVisible(cs,1000,500).map(v=>v.slot),[1,2,3]);
  assert.deepEqual(selectVisible([c(0,120,130,false,false,false)],1000,500),[]);
  assert.equal(inside(bounds({x:50,y:130},size),1000,500,16),false);
  assert.equal(inside(bounds({x:50,y:130},size),1000,500,8),true);
});
