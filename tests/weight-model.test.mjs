import test from 'node:test';
import assert from 'node:assert/strict';
import {weightModel,layoutCity,headline,sentence,normalize,restPose,streetPose,openingPose,OPENING,STREET,RISE,DRIFT} from '../apps/reader/src/experiences/weight/model.js';
import {buildCity} from '../apps/reader/src/experiences/weight/city.js';

const DAY=86400,T0=1796000000;
const page=(id,title,links=[])=>({id,title,links});
const book=(id,title,day,excerpt='')=>({id,title,created:T0+day*DAY,excerpt});
// a is pointed at by b, c and d; b is pointed at by a; c points at a and b; d points at a; e, f stand alone.
const railway=[page('a','Alpha One',['beta']),page('b','Beta',['alpha_one','Beta','nowhere']),page('c','Gamma',['ALPHA ONE','Beta','alpha one']),
  page('d','Delta',['Alpha One']),page('e','Epsilon'),page('f','Zeta'),page('x','Not on the shelf',['Epsilon'])];
const shelf=[book('a','Alpha One',0,'first'),book('b','Beta',1),book('c','Gamma',2,'  some words  '),book('d','Delta',9),book('e','Epsilon',4),book('f','Zeta',10)];
const figures={schemaVersion:1,images:{c:'https://scrapbox.io/files/x.png'}};
const city=()=>{const model=weightModel(railway,shelf,figures);return {model,layout:layoutCity(model)}};

test('weight is the number of other pages that point at a page; titles are compared as Cosense compares them',()=>{
  const model=weightModel(railway,shelf,figures);
  assert.equal(normalize('Alpha_One  x'),'alphaonex');
  assert.deepEqual(model.ground.map(h=>[h.id,h.w]),[['a',3],['b',2]]);
  assert.deepEqual(model.moored.map(h=>[h.id,h.to]),[['c',[0,1]],['d',[0]]]);
  assert.deepEqual(model.drift.map(h=>h.id),['e','f']);
  // A link to itself, a repeated link and a link to a page nobody wrote do not count; a page not on the shelf is left out.
  assert.deepEqual(model.ground[1].to,[0]);
  assert.equal(model.hidden,1);
  assert.deepEqual(model.ground.map(h=>h.by),[2,1]);
  assert.equal(model.moored[0].img,1);assert.equal(model.moored[0].ex,10);assert.deepEqual(model.moored[0].td,[0,1]);
  assert.equal(model.drift[0].age,6);assert.equal(model.drift[1].age,0);
});
test('the head and the sheet say only what the records hold',()=>{
  const model=weightModel(railway,shelf,figures);
  assert.equal(headline(model),'地に着いた 2。繋がれている 2。離れていく 2。');
  assert.equal(headline(weightModel([],[],null)),'まだ、家がありません。');
  assert.equal(sentence(model,model.ground[0]),'3 のページから指されています。そのうち 2 軒が、ここに繋がれて浮いています。');
  assert.equal(sentence(model,model.moored[0]),'「Alpha One」と、ほか 1 に繋がれています。まだ、どこからも指されていません。');
  assert.equal(sentence(model,model.moored[1]),'「Alpha One」に繋がれています。まだ、どこからも指されていません。');
  assert.equal(sentence(model,model.drift[0]),'作ってから 6 日。どこも指さず、どこからも指されていません。');
});
test('a house leaving goes up and downwind by its days; a rope is as long as its days; the street stays open',()=>{
  const {model,layout}=city(),[old,fresh]=model.drift;
  assert.ok(old.pos[1]>fresh.pos[1]+RISE*3,'older is higher');
  assert.ok(old.pos[0]>fresh.pos[0]+DRIFT*3,'older is further downwind');
  const [aged,young]=model.moored;
  assert.ok(aged.length>young.length+8,'the older rope is longer');
  for(const house of model.moored)assert.ok(Math.abs(Math.hypot(...house.dir)-1)<1e-9&&house.dir[1]>.8,'a roped house is almost over its page');
  for(const house of model.ground)assert.ok(Math.abs(house.z-layout.street.z)>=STREET-1e-9,'no house stands in the street');
  // The same records give the same town.
  assert.deepEqual(city().model.ground.map(h=>[h.x,h.z]),model.ground.map(h=>[h.x,h.z]));
});
test('the shapes are built once: every house has a part to draw and a place to be chosen',()=>{
  const {model}=city(),built=buildCity(model);
  assert.equal(built.houses.length,6);
  for(const one of built.houses){
    assert.ok(one.part.count>0&&one.radius>0&&one.centre.every(Number.isFinite));
    const mesh=built.meshes[one.part.mesh];
    assert.ok(one.part.first+one.part.count<=mesh.first,'walls come before windows');
  }
  for(const mesh of Object.values(built.meshes)){
    assert.equal(mesh.position.length,mesh.count*3);assert.equal(mesh.uv.length,mesh.count*2);
    assert.ok(mesh.position.every(Number.isFinite));
  }
  // One rope a house until it is chosen: c shows its rope to a; chosen, it has its rope to b too.
  const strand=n=>n/(26*5*6);
  assert.equal(strand(built.ropes.index.length),2);
  const chosen=built.chosen(built.houses.find(one=>one.house.id==='c'));
  assert.equal(strand(chosen.ropes.index.length),2);assert.equal(chosen.parts.length,3);
  // Choosing a page on the ground shows every house roped to it.
  const ground=built.chosen(built.houses.find(one=>one.house.id==='a'));
  assert.equal(ground.parts.length,3);assert.equal(strand(ground.ropes.index.length),2);
  assert.equal(built.shadows.position.length/18,4);
  // Only the roped houses carry a drift: the roof, how far above it the rope ends, and the rope's length
  // (a longer rope drifts more slowly) with the house's own number, which no two share.
  assert.equal(built.meshes.moored.sway.length,built.meshes.moored.count*3);
  assert.equal(built.meshes.town.sway,undefined);assert.equal(built.meshes.drift.sway,undefined);
  const [aged,young]=model.moored;
  assert.ok(Math.floor(aged.sway[2])>Math.floor(young.sway[2])&&aged.sway[1]>young.sway[1]&&young.sway[1]>=1);
  assert.notEqual(aged.sway[2]%1,young.sway[2]%1);
  assert.equal(built.ropes.sway.length,built.ropes.position.length);
});
test('a house too far to show more is built as less, and stays a house to choose',()=>{
  const whole=buildCity(city().model,{far:99,tiny:99}),less=buildCity(city().model,{far:5,tiny:99}),least=buildCity(city().model,{far:5,tiny:5});
  const drift=built=>built.meshes.drift.count;
  assert.ok(drift(whole)>drift(less)&&drift(less)>drift(least));
  assert.equal(least.houses.length,whole.houses.length);
  assert.equal(whole.meshes.town.count,least.meshes.town.count);assert.equal(whole.meshes.moored.count,least.meshes.moored.count);
});
test('the viewer starts on empty sky and ends at the standing place',()=>{
  const {layout}=city();
  for(const portrait of [false,true]){
    const first=openingPose(0,portrait),last=openingPose(OPENING,portrait);
    assert.ok(first.at[0]<-500,'the opening looks upwind first, where nothing is');
    assert.deepEqual(last,restPose(portrait));
  }
  const stand=streetPose(layout.street);
  assert.equal(stand.eye[2],layout.street.z);assert.ok(stand.at[1]>stand.eye[1]+20,'in the street the viewer looks up');
});

test('the view moves by hand within the air of the town',async()=>{
  const m=await import('../apps/reader/src/experiences/weight/model.js');
  const whole=m.restPose(false),far=v=>Math.hypot(...v);
  // Beside a house: on the viewer's side, below a floating house, at eye height by a house on the ground.
  const up=m.nearPose([-21,49.5,12.5],4.3,whole.eye),low=m.nearPose([10,3,5],6,whole.eye,{floating:false});
  assert.ok(up.eye[2]>12.5&&up.eye[1]<49.5&&up.eye[1]>=1.7);assert.equal(low.eye[1],2.4);
  assert.ok(far(up.eye.map((e,i)=>e-[-21,49.5,12.5][i]))<70);
  assert.ok(far(m.nearPose([0,400,0],1,whole.eye,{coarse:true}).eye.map((e,i)=>e-[0,400,0][i]))>=46);
  // The foot of a rope looks up along it.
  const foot=m.footPose([0,3,0],[-21,49,12],whole.eye);assert.equal(foot.eye[1],2.4);assert.ok(foot.at[1]>3);
  // Looking round keeps the distance and what is looked at, and stays over the ground and short of overhead.
  const reach=p=>far(p.eye.map((e,i)=>e-p.at[i]));
  const round=m.orbitPose(whole,.4,.1);assert.ok(Math.abs(reach(round)-reach(whole))<1e-6);assert.deepEqual(round.at,whole.at);
  assert.ok(m.orbitPose(whole,0,-9).eye[1]>=1.2-1e-9);
  const over=m.orbitPose(whole,0,9);assert.ok(Math.asin((over.eye[1]-over.at[1])/reach(over))<=1.05+1e-9);
  // Coming nearer keeps the point where it is seen, and stops before the point and at the edge of the air.
  const point=m.rayPoint(whole,.3,-.2,1.6),nearer=m.dollyPose(whole,point,.5);
  assert.ok(Math.abs(far(nearer.eye.map((e,i)=>e-point[i]))-far(whole.eye.map((e,i)=>e-point[i]))/2)<1e-6);
  assert.deepEqual(m.rayPoint(whole,0,0,1.6).map(v=>+v.toFixed(6)),whole.at);
  assert.equal(m.dollyPose(whole,point,.001),null);assert.equal(m.dollyPose(whole,[0,0,0],9),null);
  assert.ok(m.dollyPose({...whole,eye:[0,1.3,50],at:[0,20,0]},[0,0,0],.5).eye[1]>=1.2);
  // Going somewhere: longer for a longer way, never long; quick while far and slow on arriving.
  const lee=m.leePose(false);
  assert.ok(m.travelTime(whole,up)<=m.travelTime(whole,lee)&&m.travelTime(whole,lee)<=2600&&m.travelTime(whole,whole)===600);
  const gone=u=>far(m.approachPose(whole,lee,u).eye.map((e,i)=>e-whole.eye[i]))/far(lee.eye.map((e,i)=>e-whole.eye[i]));
  assert.ok(gone(.5)>.7&&gone(.5)<1);assert.equal(gone(0),0);assert.ok(Math.abs(gone(1)-1)<1e-9);
});

test('the wind bows a rope, a longer one more, and the rope keeps its length',async()=>{
  const {bowOf,reachOf}=await import('../apps/reader/src/experiences/weight/city.js');
  assert.ok(bowOf(45,'a')>bowOf(6,'a')&&bowOf(6,'a')>=.09&&bowOf(45,'a')<=.17);
  // The belly of the curve the rope is drawn with, measured: its length times the nearer reach is the straight way.
  for(const bow of [.1,.15]){
    let arc=0,px=0,py=0;
    for(let i=1;i<=2000;i++){const u=i/2000,x=6.75*u*(1-u)*(1-u)*bow;arc+=Math.hypot(x-px,u-py);px=x;py=u}
    assert.ok(Math.abs(arc*reachOf(bow)-1)<.004);
  }
});
