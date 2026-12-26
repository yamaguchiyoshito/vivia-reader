import test from 'node:test';
import assert from 'node:assert/strict';
import {MIN_RETURNED,DEEP,HOLD,returnAfter,gardenTopics,gardenRate,returnedPages,tending,groupSizes,layout,sandField,noise} from '../apps/reader/src/experiences/garden/model.js';

const DAY=86400,now=Date.UTC(2026,11,20,12),at=days=>now/1000-days*DAY;
test('a return is a later calendar day than the day the page was written',()=>{
  assert.equal(returnAfter(at(10),at(10)),0);
  assert.equal(returnAfter(at(10),at(4)),6);
  // The day turns at midnight in Japan, not after 24 hours: 23:50 and 00:10 JST are a day apart.
  const late=Date.UTC(2026,11,1,14,50)/1000,early=Date.UTC(2026,11,1,15,10)/1000;
  assert.equal(returnAfter(late,early),1);assert.equal(returnAfter(early,early+23*3600),0);
  // An update before the creation is no return; a missing time is unknown, not zero.
  assert.equal(returnAfter(at(4),at(10)),0);
  for(const bad of [undefined,null,0,NaN,'x']){assert.equal(returnAfter(bad,at(1)),null);assert.equal(returnAfter(at(1),bad),null)}
});
const landscape={pages:['a','b','c','d','e'].map(id=>({id,title:'題 '+id})),tags:[{name:'甲',ids:[0,1,2]},{name:'乙',ids:[2,3,4]},{name:'空',ids:[]}]};
const created={a:at(20),b:at(20),c:at(20),d:at(20)};
const facts={a:[at(20),0,0],b:[at(9),0,0],c:[at(2),0,0],d:[at(20),0,0]};
test('topics list the pages the hand came back to, latest first',()=>{
  const topics=gardenTopics(landscape,facts,created,now);
  assert.deepEqual(topics,[
    {name:'甲',pages:3,known:3,returned:[{id:'c',title:'題 c',after:18,ago:2},{id:'b',title:'題 b',after:11,ago:9}]},
    {name:'乙',pages:3,known:2,returned:[{id:'c',title:'題 c',after:18,ago:2}]}]);
  // A page in two topics is counted in each of them, and once for the garden.
  assert.equal(returnedPages(topics),2);
  assert.equal(gardenRate(topics),3/5);
  // Without either snapshot nothing is known and no return is claimed.
  for(const [f,c] of [[null,created],[facts,null],[null,null]]){
    const none=gardenTopics(landscape,f,c,now);
    assert.deepEqual(none.map(t=>[t.pages,t.known,t.returned.length]),[[3,0,0],[3,0,0]]);
    assert.equal(gardenRate(none),0);assert.equal(returnedPages(none),0);
  }
});
const topic=(pages,n,ago=0)=>({name:'t',pages,known:pages,returned:Array.from({length:n},(_,i)=>({id:'p'+i,title:'',after:5,ago}))});
test('sand is raised by the share of returned pages, not by their number',()=>{
  assert.deepEqual([MIN_RETURNED,DEEP,[...HOLD]],[5,4/3,[3,28]]);
  const rate=.2;
  // A large topic with many returns but a low share stays still.
  assert.equal(tending(topic(200,30),rate).level,0);
  assert.equal(tending(topic(50,10),rate).level,1);
  assert.equal(tending(topic(50,14),rate).level,2);
  // A few edits to a small topic do not raise the sand, whatever the share.
  assert.equal(tending(topic(8,4),rate).level,0);
  assert.equal(tending(topic(8,5),rate).level,2);
  // Nothing is tended when nothing is known.
  assert.equal(tending(topic(50,10),0).level,0);
  assert.equal(tending({name:'t',pages:9,known:0,returned:[]},rate).share,0);
  // A groove softens between 3 and 28 days after the last return and never vanishes.
  assert.deepEqual([0,3,15.5,28,400].map(ago=>+tending(topic(50,10,ago),rate).crisp.toFixed(2)),[1,1,.7,.4,.4]);
});
test('stones are grouped in sevens, fives and threes',()=>{
  assert.deepEqual(groupSizes(36),[7,5,3,5,3,7,3,3]);
  for(let n=1;n<=90;n++){
    const sizes=groupSizes(n);assert.equal(sizes.reduce((a,b)=>a+b,0),n);
    if(n>=3)assert.ok(sizes.filter(size=>size%2===0).length<=1,'at most one even group for '+n);
  }
});
const many=(returned=()=>0)=>Array.from({length:36},(_,i)=>topic(150-i*4,returned(i)).name&&{...topic(150-i*4,returned(i)),name:'題'+i});
const some=i=>i%6?0:Math.round((150-i*4)*.4);
test('the composition is fixed and does not depend on the returns',()=>{
  const a=layout(many()),b=layout(many(some)),again=layout(many());
  const place=L=>L.stones.map(s=>[s.topic.name,s.x,s.y,s.w,s.h,JSON.stringify(s.shape)]);
  assert.deepEqual(place(a),place(again));
  // GDN-003: where the hand came back moves and reshapes nothing.
  assert.deepEqual(place(a),place(b));
  assert.ok(a.stones.every(s=>s.level===0));assert.ok(b.stones.some(s=>s.level===2));
  assert.equal(a.stones.length,36);assert.deepEqual(a.sizes,[7,5,3,5,3,7,3,3]);
  // The topic with most pages leads its group and stands tallest in it.
  for(let i=0;i<a.sizes.length;i++){
    const own=a.stones.filter(s=>s.group===i),lead=own.find(s=>s.lead);
    assert.equal(lead.topic.pages,Math.max(...own.map(s=>s.topic.pages)));
    assert.equal(lead.h,Math.max(...own.map(s=>s.h)));
  }
});
test('every stone stands on the court, in both width classes',()=>{
  for(const narrow of [false,true]){
    const L=layout(many(some),narrow),{W,yFar,yFloor}=L.frame;
    for(const s of L.stones){
      assert.ok(s.x-s.w*.6>=0&&s.x+s.w*.6<=W,'inside the width');
      assert.ok(s.y>yFar&&s.y<yFloor,'between the wall and the veranda');
      assert.ok(s.crisp>=.4&&s.crisp<=1&&s.share>=0&&s.share<=1);
    }
  }
});
test('the middle of the court is left empty',()=>{
  const L=layout(many()),{W,Y}=L.frame;
  // GDN-008: no stone stands in the ground running from the middle of the veranda to the back.
  for(const s of L.stones)assert.ok(!(Math.abs(s.x-W*.45)<W*.05&&s.y>Y(.2)),s.topic.name+' stands in the empty ground');
});
test('the sand is still where the hand did not come back',()=>{
  const still=layout(many()),S=sandField(still,1);
  assert.equal(still.rate,0);assert.equal(still.known,true);
  assert.equal(S.cw,Math.round(still.frame.W));assert.equal(S.phase.length,S.cw*S.ch);
  assert.ok(S.fresh.every(v=>v===0),'no deep sand without a return');
  // With no return every furrow runs straight: the phase does not change along a row.
  for(const y of [Math.round(S.ch*.3),Math.round(S.ch*.7)]){
    const row=S.phase.subarray(y*S.cw,(y+1)*S.cw).filter(v=>v===v);
    assert.ok(row.length>S.cw/2);assert.ok(Math.max(...row)-Math.min(...row)<1e-6);
  }
  // Returns bend and deepen the sand, and only near the stones that have them.
  const L=layout(many(some)),T=sandField(L,1),tended=L.stones.filter(s=>s.level>0);
  assert.ok(tended.length>0&&tended.length<L.stones.length);
  assert.ok(T.fresh.some(v=>v>.5));
  const share=T.fresh.reduce((n,v)=>n+(v>.5),0)/T.fresh.length;
  assert.ok(share>0&&share<.4,'deep sand covers part of the court, not all of it: '+share);
  // The same garden gives the same sand; a redraw draws no new random numbers (GDN-009).
  assert.deepEqual(sandField(L,1).phase,T.phase);
  for(const [x,y] of [[0,0],[3.7,9.1],[120,-4]]){const v=noise(x,y);assert.ok(v>=0&&v<=1);assert.equal(noise(x,y),v)}
});
test('unknown times claim no tending',()=>{
  const L=layout(many().map(t=>({...t,known:0})));
  assert.equal(L.known,false);assert.ok(L.stones.every(s=>s.level===0&&s.share===0));
});
