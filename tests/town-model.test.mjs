import test from 'node:test';
import assert from 'node:assert/strict';
import {townLamps,townLayout,litHouses,lampWhen,waterStreaks,streakAt,brightestStretch,WATER,LIGHT_HOURS} from '../apps/reader/src/experiences/town/model.js';

const now=Date.parse('2026-12-26T10:00:00Z'),ago=hours=>new Date(now-hours*3600000).toISOString();
const history=[
  {end:ago(100),changes:[{id:'old',delta:5},{id:'twice',delta:1}]},
  {end:ago(60),changes:[{id:'third',delta:1},{id:'twice',delta:2}]},
  {end:ago(30),changes:[{id:'second',delta:1}]},
  {end:ago(5),changes:[{id:'first',delta:1},{id:'twice',delta:1},{id:'none',delta:0}]},
  {end:ago(-2),changes:[{id:'future',delta:1}]}
];
test('a page is lit for three days after its last counted opening, and dims by the day',()=>{
  const lamps=townLamps(history,now);
  assert.deepEqual([...lamps.keys()].sort(),['first','second','third','twice']);
  assert.equal(lamps.get('first').level,1);assert.equal(lamps.get('second').level,.62);assert.equal(lamps.get('third').level,.36);
  // The count is of the three days only, and the light follows the latest opening.
  assert.equal(lamps.get('twice').count,3);assert.equal(lamps.get('twice').level,1);
  assert.equal(lampWhen(lamps.get('first')),'この1日に');assert.equal(lampWhen(lamps.get('third')),'3日前ごろに');
  assert.equal(townLamps(history.slice(0,4),now+LIGHT_HOURS*3600000).size,0);
  for(const bad of [null,undefined,{},[{}],[{end:'x',changes:[]}]])assert.equal(townLamps(bad,now).size,0);
});
const pages=Array.from({length:60},(_,i)=>({id:'p'+i,title:'page '+i}));
const landscape={pages,tags:[{name:'a',ids:[0,1,2,3,4,5,6,7,8,9]},{name:'b',ids:[5,10,11,12,13,99]}]};
test('every page is one house, inside the frame, on the slope between the ridge and the water',()=>{
  {
    const L=townLayout(landscape),{W,water,step}=L.frame;
    assert.equal(L.houses.length,60);assert.equal(new Set(L.houses.map(h=>h.id)).size,60);
    // A page named by two topics stands in the first; a page in no topic stands with no topic.
    assert.equal(L.houses.find(h=>h.id==='p5').topic,'a');assert.equal(L.houses.find(h=>h.id==='p20').topic,null);
    assert.deepEqual(L.topics,[{name:'a',pages:10},{name:'b',pages:4}]);
    for(const h of L.houses){
      assert.ok(h.x>=12&&h.x<=W-12&&h.y<=water,'inside');
      assert.ok(h.y>L.near[Math.round(h.x/step)]+8,'below the ridge');
    }
    assert.ok(L.items.every((item,i,all)=>!i||all[i-1].y<=item.y),'far to near');
  }
});
test('the same data gives the same town, and only opened pages are lit',()=>{
  assert.deepEqual(townLayout(landscape),townLayout(landscape));
  const L=townLayout(landscape),lamps=new Map([['p3',{count:2,hours:3,level:1}],['gone',{count:1,hours:3,level:1}]]);
  const lit=litHouses(L,lamps);
  assert.equal(lit.length,1);assert.equal(lit[0].house.id,'p3');
  assert.ok(lit[0].power>0&&lit[0].power<=1);
  assert.ok(Math.abs(lit[0].x-lit[0].house.x)<=lit[0].house.w/2&&lit[0].y<lit[0].house.y);
  assert.deepEqual(townLayout(null).houses,[]);
});
test('a light lies on the water as dashes that only sway sideways, and a narrow view begins at the most light',()=>{
  const L=townLayout(landscape),{W,H,water}=L.frame;
  const lit=litHouses(L,new Map(L.houses.slice(0,6).map(h=>[h.id,{count:1,hours:3,level:1}])));
  const dashes=waterStreaks(L,lit);
  assert.ok(dashes.length>lit.length);
  assert.deepEqual(dashes,waterStreaks(L,lit));
  for(const d of dashes){assert.ok(d.y>=water&&d.y<H&&d.alpha>0&&d.alpha<=1&&d.w>0&&d.h>0);assert.ok(d.sway>=0&&d.sway<8)}
  assert.deepEqual(waterStreaks(L,[]),[]);
  const span=400,start=brightestStretch(L,lit,span);
  assert.ok(start>=0&&start<=W-span);
  const inside=x=>lit.filter(one=>one.x>=x&&one.x<=x+span).length;
  assert.ok(inside(start)>=1);
  assert.equal(brightestStretch(L,lit,W),0);assert.equal(brightestStretch(L,[],span),(W-span)/2);
});
test('the water sways, swells and catches the light for a moment; at rest it does none of these',()=>{
  const L=townLayout(landscape);
  const lit=litHouses(L,new Map(L.houses.slice(0,12).map(h=>[h.id,{count:1,hours:3,level:1}])));
  const dashes=waterStreaks(L,lit);
  for(const d of dashes){
    assert.deepEqual(streakAt(d,null),{x:d.x,w:d.w,alpha:d.alpha});
    assert.ok(d.every>=3&&d.every<=10&&d.spark>0&&d.spark<=1);
  }
  // Over a minute: never brighter than full, never gone, and no dash is caught by the light for long.
  let glints=0,samples=0,least=1;
  for(const d of dashes)for(let t=.05;t<60;t+=.05){
    const now=streakAt(d,t);samples++;
    assert.ok(now.alpha>0&&now.alpha<=1&&now.w>=d.w&&now.w<=d.w*(1+WATER.glintWide)+1e-9);
    assert.ok(Math.abs(now.x+now.w/2-(d.x+d.w/2))<=d.sway+1e-9,'the middle of a dash only sways');
    least=Math.min(least,now.alpha/d.alpha);
    if(now.w>d.w*(1+WATER.glintWide*.5))glints++;
  }
  assert.ok(least>=WATER.dim-1e-9,'a dash dims but does not go out');
  assert.ok(glints>0&&glints/samples<.06,'glints are rare: '+glints/samples);
  assert.deepEqual(streakAt(dashes[0],7.3),streakAt(dashes[0],7.3));
});
