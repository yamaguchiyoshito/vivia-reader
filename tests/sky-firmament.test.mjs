import test from 'node:test';
import assert from 'node:assert/strict';
import {FIRMAMENT,cellOf,cellStars,milkyWay,groundAt,bandCentre,altitudeAt,airmassAt,transmissionAt,twinkleAmplitude,scintillation} from '../apps/reader/src/experiences/sky/firmament.js';

test('the same sky is there for every observer, and six turns bring it back',()=>{
  assert.deepEqual(cellStars(2),cellStars(2));assert.deepEqual(milkyWay(4),milkyWay(4));
  assert.equal(cellOf(6),0);assert.equal(cellOf(-1),5);assert.equal(cellOf(13),1);
  assert.deepEqual(cellStars(-4),cellStars(2));
  assert.notDeepEqual(cellStars(0).slice(0,5),cellStars(1).slice(0,5));
});
test('each magnitude fainter holds about three times as many stars',()=>{
  const all=Array.from({length:FIRMAMENT.cells},(_,cell)=>cellStars(cell)).flat();
  const count=m=>all.filter(star=>star.m>=m&&star.m<m+1).length;
  for(const m of [2,3,4]){
    const ratio=count(m+1)/count(m);
    assert.ok(ratio>2.3&&ratio<3.9,'ratio from magnitude '+m+' is '+ratio);
  }
  assert.ok(all.every(star=>star.m>=FIRMAMENT.magnitude.brightest&&star.m<=FIRMAMENT.magnitude.brightest+FIRMAMENT.magnitude.range+1e-9));
});
test('air dims and thins the stars toward the ground',()=>{
  assert.ok(altitudeAt(0)>altitudeAt(.5)&&altitudeAt(.5)>altitudeAt(FIRMAMENT.horizon));
  assert.equal(altitudeAt(1),FIRMAMENT.altitude.ground);
  assert.ok(airmassAt(.9)>airmassAt(.1));
  assert.ok(transmissionAt(0)>.95&&transmissionAt(0)<=1);
  assert.ok(transmissionAt(FIRMAMENT.horizon)<.02,'almost nothing comes through at the ground line');
  for(let v=.05;v<FIRMAMENT.horizon;v+=.05)assert.ok(transmissionAt(v)<transmissionAt(v-.05));
  // A star of one magnitude is dimmer and smaller low in the sky than high in it.
  const stars=Array.from({length:FIRMAMENT.cells},(_,cell)=>cellStars(cell)).flat();
  const mean=list=>list.reduce((sum,star)=>sum+star.alpha,0)/list.length;
  assert.ok(mean(stars.filter(star=>star.v<.3))>mean(stars.filter(star=>star.v>.75)));
});
test('every background star stands in the sky, smaller than an article star',()=>{
  for(let cell=0;cell<FIRMAMENT.cells;cell++)for(const star of cellStars(cell)){
    assert.ok(star.u>=0&&star.u<1&&star.v>=0&&star.v<groundAt(cell+star.u));
    assert.ok(star.radius>=FIRMAMENT.star.minRadius&&star.radius<=FIRMAMENT.star.maxRadius);
    assert.ok(star.alpha>0&&star.alpha<=1&&star.rank>0&&star.rank<1);
  }
  // An article star is 4.6 px across (sky.css); no scenery star reaches it.
  assert.ok(2*FIRMAMENT.star.maxRadius<4.6);
});
test('rank follows light, so the eye reaches bright stars first',()=>{
  const stars=cellStars(0),byRank=[...stars].sort((a,b)=>a.rank-b.rank);
  for(let i=1;i<byRank.length;i++)assert.ok(byRank[i-1].flux>=byRank[i].flux);
});
test('the Milky Way is one band round the horizon and stars gather to it',()=>{
  assert.ok(Math.abs(bandCentre(0)-bandCentre(FIRMAMENT.cells))<1e-9);
  // It rises across the first field, is overhead two fields on and below the ground behind.
  assert.ok(bandCentre(0)>.9&&bandCentre(1)<.1);
  assert.ok(bandCentre(2)<0&&bandCentre(5)>1);
  const near=cellStars(0).filter(star=>Math.abs(star.v-bandCentre(star.u))<FIRMAMENT.milkyWay.width).length;
  const far=cellStars(0).filter(star=>Math.abs(star.v-bandCentre(star.u))>=2*FIRMAMENT.milkyWay.width).length;
  // The band covers less of the field than the rest, and still holds a comparable number of stars.
  assert.ok(near>far*.6,near+' near, '+far+' far');
  for(const patch of milkyWay(0))assert.ok(patch.alpha>=0&&patch.alpha<.1&&patch.v<=FIRMAMENT.horizon);
  assert.equal(milkyWay(1).filter(patch=>patch.v>.3).length,0,'overhead, the band has left the field');
});
test('the ground closes on itself and stays at the foot of the field',()=>{
  assert.ok(Math.abs(groundAt(0)-groundAt(FIRMAMENT.cells))<1e-9);
  for(let w=0;w<FIRMAMENT.cells;w+=.013){
    const v=groundAt(w);
    assert.ok(v>FIRMAMENT.articleSpan&&v<.97,'ground at '+w+' is '+v);
  }
});
test('twinkling is bounded, stronger near the ground and different for each star',()=>{
  assert.ok(twinkleAmplitude(.85)>twinkleAmplitude(.1));
  assert.ok(twinkleAmplitude(FIRMAMENT.horizon)<=FIRMAMENT.twinkle.max);
  let differs=false;
  for(let t=0;t<30;t+=.11)for(const v of [.1,.5,.9]){
    const value=scintillation(t,3,v);
    assert.ok(Math.abs(value-1)<=twinkleAmplitude(v)+1e-9);
    if(Math.abs(value-scintillation(t,4,v))>.01)differs=true;
  }
  assert.ok(differs);
  assert.equal(scintillation(NaN,1,.5),scintillation(0,1,.5));
});
