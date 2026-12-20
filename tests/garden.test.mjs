import test from 'node:test';
import assert from 'node:assert/strict';
import {THRESHOLDS,daysSince,stageOf,gardenTopics,stageTotals,groupSizes,layout} from '../apps/reader/src/experiences/garden/model.js';

const DAY=86400,now=Date.UTC(2026,11,20,12),at=days=>now/1000-days*DAY;
test('a stage is the absolute number of days since the last update',()=>{
  assert.deepEqual([...THRESHOLDS],[3,21,90]);
  assert.deepEqual([0,3,3.01,21,21.01,90,90.01,4000].map(stageOf),[0,0,1,1,2,2,3,3]);
  assert.equal(daysSince(at(5),now),5);
  // An update in the future is today; a missing time is unknown, not old.
  assert.equal(daysSince(at(-2),now),0);
  for(const bad of [undefined,null,0,NaN,'x'])assert.equal(stageOf(daysSince(bad,now)),-1);
});
const landscape={pages:['a','b','c','d','e'].map(id=>({id})),tags:[{name:'甲',ids:[0,1,2]},{name:'乙',ids:[2,3,4]},{name:'空',ids:[]}]};
const facts={a:[at(1),0,0],b:[at(10),0,0],c:[at(50),0,0],d:[at(200),0,0]};
test('topics count their pages by stage and keep unknown times apart',()=>{
  const topics=gardenTopics(landscape,facts,now);
  assert.deepEqual(topics,[{name:'甲',pages:3,c:[1,1,1,0],unknown:0},{name:'乙',pages:3,c:[0,0,1,1],unknown:1}]);
  assert.deepEqual(stageTotals(topics),[1,1,2,1]);
  // Without the facts every page is unknown and no stage is claimed.
  assert.deepEqual(gardenTopics(landscape,null,now).map(t=>[t.c.join(),t.unknown]),[['0,0,0,0',3],['0,0,0,0',3]]);
  // Rank plays no part: the same page gives the same stage whatever else is in the garden.
  const alone=gardenTopics({pages:landscape.pages,tags:[landscape.tags[0]]},facts,now);
  assert.deepEqual(alone[0],topics[0]);
});
test('stones are grouped in sevens, fives and threes',()=>{
  assert.deepEqual(groupSizes(36),[7,5,3,5,3,7,3,3]);
  for(let n=1;n<=90;n++){
    const sizes=groupSizes(n);assert.equal(sizes.reduce((a,b)=>a+b,0),n);
    if(n>=3)assert.ok(sizes.filter(size=>size%2===0).length<=1,'at most one even group for '+n);
  }
});
const many=(seed=0)=>Array.from({length:36},(_,i)=>({name:'題'+i,pages:150-i*4,c:[seed,0,0,150-i*4-seed],unknown:0}));
test('the composition is fixed and does not depend on recency',()=>{
  const a=layout(many()),b=layout(many(5)),again=layout(many());
  const place=L=>L.stones.map(s=>[s.topic.name,s.x,s.y,s.w,s.h,JSON.stringify(s.shape)]);
  assert.deepEqual(place(a),place(again));
  // GDN-003: changing how recent the pages are moves and reshapes nothing.
  assert.deepEqual(place(a),place(b));
  assert.notDeepEqual(a.stones.map(s=>s.f),b.stones.map(s=>s.f));
  assert.equal(a.stones.length,36);assert.equal(a.rings.length,8);
  // The topic with most pages leads its group and stands tallest in it.
  for(let i=0;i<a.rings.length;i++){
    const own=a.stones.filter(s=>s.group===i),lead=own.find(s=>s.lead);
    assert.equal(lead.topic.pages,Math.max(...own.map(s=>s.topic.pages)));
    assert.equal(lead.h,Math.max(...own.map(s=>s.h)));
  }
});
test('every stone stands on the court, in both width classes',()=>{
  for(const narrow of [false,true]){
    const L=layout(many(),narrow),{W,yFar,yFloor}=L.frame;
    for(const s of L.stones){
      assert.ok(s.x-s.w*.6>=0&&s.x+s.w*.6<=W,'inside the width');
      assert.ok(s.y>yFar&&s.y<yFloor,'between the wall and the veranda');
      assert.ok(s.f.every(v=>v>=0&&v<=1));
    }
  }
});
test('the middle of the court is left empty',()=>{
  const L=layout(many()),{W,Y}=L.frame;
  // GDN-008: no stone stands in the ground running from the middle of the veranda to the back.
  for(const s of L.stones)assert.ok(!(Math.abs(s.x-W*.45)<W*.05&&s.y>Y(.2)),s.topic.name+' stands in the empty ground');
});
test('a group with no known update time claims no tending',()=>{
  const L=layout(many().map(t=>({...t,c:[0,0,0,0],unknown:t.pages})));
  assert.equal(L.known,false);assert.ok(L.rings.every(ring=>!ring.known&&ring.fresh===0));
  assert.ok(L.stones.every(s=>s.f.every(v=>v===0)));
});
