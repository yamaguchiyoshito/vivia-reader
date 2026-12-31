import test from 'node:test';
import assert from 'node:assert/strict';
import {EXPERIENCES,PACKS} from '../apps/reader/src/app/experiences.js';
import * as towers from '../apps/reader/src/experiences/towers/model.js';
import * as traces from '../apps/reader/src/experiences/traces/model.js';
import * as kakkoku from '../apps/reader/src/experiences/kakkoku/model.js';

// The shelf speaks only of what a screen itself says it cannot draw yet.
test('only screens of packs that are added from the shelf name an amount',()=>{
  const named=EXPERIENCES.filter(screen=>screen.amount);
  assert.deepEqual(named.map(screen=>screen.id),['towers','traces','kakkoku']);
  for(const screen of named){
    assert.equal(typeof screen.amount,'function',screen.id);
    assert.equal(PACKS.find(pack=>pack.id===screen.pack).included,false,screen.id);
  }
});

const shelf=[{id:'a',title:'A',created:1700000000},{id:'b',title:'B',created:1700090000}];
test('言塔: no named word is nothing to build; one is enough',()=>{
  const none=towers.cityModel({schemaVersion:towers.NAMED_VERSION,asOf:1700100000,words:[]},shelf);
  assert.deepEqual(towers.amount(none),{state:'none',text:towers.headline(none)});
  assert.match(towers.headline(none),/まだ見つかっていません/);
  assert.equal(towers.amount({words:[{uses:[]}],used:0}),null);
});

const writing=total=>({total,page:new Array(total).fill(0),pages:[{day:0}]});
test('覆字: thin until the smallest face is covered once',()=>{
  assert.equal(traces.amount(writing(0)).state,'none');
  const place=traces.layout(writing(1),...traces.SMALLEST_FACE),holds=Math.floor(place.width/(place.fs*2.06))*place.rows;
  assert.equal(traces.amount(writing(Math.floor(holds/3))).state,'thin');
  assert.equal(traces.amount(writing(holds*2)),null);
});

const page=(id,created,days)=>({id,title:id,created,chars:10,days});
test('各刻: a page needs two moments; under ten lit pages the picture is thin',()=>{
  const now=1700000000+86400*10;
  const once=kakkoku.kakkokuModel({book:{asOf:now,pages:[page('a',now-86400*5,[[0,3]])]},railway:[],history:null});
  assert.equal(kakkoku.amount(once).state,'none');
  const lit=n=>kakkoku.kakkokuModel({book:{asOf:now,pages:Array.from({length:n},(_,i)=>page('p'+i,now-86400*4,[[0,3],[3,1]]))},railway:[],history:null});
  assert.equal(lit(3).lit.length,3);
  assert.deepEqual(kakkoku.amount(lit(3)),{state:'thin',text:kakkoku.headline(lit(3))+'。'});
  assert.equal(kakkoku.amount(lit(10)),null);
});
