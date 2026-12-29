import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PHASE_SPEC,norm,dayOf,dayLabel,phaseIndex,graphOn,islands,steps,rings,phaseDays,sentence,phaseLayout,layoutBox,phaseDay,reachOf,flash,flake,hash01} from '../apps/reader/src/experiences/phase/model.js';

// Days in Japan: 2026-12-18 00:00 JST is 1797519600.
const D=1797519600,at=(day,hour=12)=>String(D+day*86400+hour*3600);
const page=(id,title,links=[])=>({id,title,links});
// Two chains a-b-c and d-e-f, joined on day 1 by g; a triangle x-y-z closed on day 2 and hung on c.
const rail=[page('a','A',['B']),page('b','B',['c']),page('c','C'),page('d','D',['E']),page('e','E',['F']),page('f','F'),
  page('g','G g',['C','d','Nowhere','g_g']),page('x','X',['C','Y']),page('y','Y',['Z']),page('z','Z',['X']),page('lone','Lone'),page('gone','Gone',['A'])];
const shelf=[['a',0],['b',0],['c',0],['d',0],['e',0],['f',0],['g',1],['x',2,1],['y',2,2],['z',2,3],['lone',0]].map(([id,day,hour=12])=>({id,created:at(day,hour)}));
const index=phaseIndex(rail,shelf),id=i=>index.pages[i].id,of=name=>index.pages.findIndex(p=>p.id===name);

test('titles compare as Cosense compares them, and a day is a day in Japan',()=>{
  assert.equal(norm('Foo_Bar  baz'),'foobarbaz');
  assert.equal(dayOf(D)-dayOf(D-1),1);assert.equal(dayLabel(dayOf(D)),'12月18日');
});
test('only linked pages are flakes; a link comes to be on the day its later page was made',()=>{
  assert.deepEqual(index.pages.map(p=>p.id),['a','b','c','d','e','f','g','x','y','z']);   // no lone page, no page without a day
  assert.equal(index.total,11);assert.equal(index.links.length,10);                       // a link to oneself or to nothing is no link
  assert.equal(index.first,dayOf(D));assert.equal(index.last,dayOf(D)+2);
  assert.deepEqual(index.links.filter(l=>l.day===index.first+1).map(l=>id(l.a)+id(l.b)),['cg','dg']);
});
test('islands, steps and rings on a day',()=>{
  const near=graphOn(index,index.first),land=islands(near);
  assert.deepEqual(land.list.map(m=>m.map(id).join('')),['abc','def']);assert.equal(land.of[of('g')],-1);
  const reach=steps(graphOn(index,index.last),of('a'));
  assert.equal(reach.reached,10);assert.equal(reach.most,6);assert.equal(reach.far[of('f')],6);assert.equal(id(reach.from[of('g')]),'c');
  assert.deepEqual(rings(near).list,[]);
  const ring=rings(graphOn(index,index.last));
  assert.deepEqual(ring.list.map(m=>m.map(id).join('')),['xyz']);assert.equal(ring.of[of('c')],-1);assert.equal(ring.of[of('y')],0);
});
test('the two days are found in the record: the largest island grows, then the largest ring',()=>{
  const found=phaseDays(index);
  assert.deepEqual(found.days.map(d=>[d.pages,d.largest,d.ring]),[[6,3,0],[7,7,0],[10,10,3]]);
  assert.equal(found.crossing,1);assert.equal(found.circling,2);
  assert.deepEqual([0,1,2].map(i=>sentence(found,i)),['光は、島の岸で止まる。','一枚が書かれて、光が向こう岸へ渡る。','輪ができて、光が消えずにめぐる。']);
  assert.equal(sentence({crossing:1,circling:3},2),'光は、向こう岸まで渡る。');assert.equal(sentence({crossing:1,circling:3},5),'光は、輪の中を消えずにめぐる。');
  assert.equal(sentence({crossing:-1,circling:-1},0),'光は、島の岸で止まる。');
});
test('a day gives each island a wave from its oldest page, and a held page lets no wave through',()=>{
  const day=phaseDay(index,index.last);
  assert.equal(day.waves.length,1);assert.equal(id(day.waves[0].source),'a');assert.equal(day.waves[0].most,6);
  assert.ok(day.waves[0].period>=5);assert.deepEqual(day.lost,[]);
  assert.equal(phaseDay(index,index.first).waves.length,0,'an island of fewer than '+PHASE_SPEC.island+' pages is not lit');
  // g is the only way between the two chains: held, the smaller side is cut off.
  const held=phaseDay(index,index.last,of('g'));
  assert.deepEqual(held.lost.map(id),['d','e','f']);assert.equal(held.waves[0].far[of('d')],-1);assert.equal(held.waves[0].far[of('g')],-1);
  // A page of the ring: light goes round.
  assert.deepEqual(phaseDay(index,index.last,of('y')).lost,[]);
  // The source itself held: the wave leaves the next oldest page.
  assert.equal(id(phaseDay(index,index.last,of('a')).waves[0].source),'b');
  assert.deepEqual(reachOf(index,index.last,of('g')),{reached:10,most:3,lost:3});
  assert.deepEqual(reachOf(index,index.first,of('g')),{reached:0,most:0,lost:0});
});
test('places are found without chance, in pieces, and keep the islands of the day before apart',()=>{
  const found=phaseDays(index),one=phaseLayout(index,found),two=phaseLayout(index,found);
  one.turns();
  let calls=0;while(!two.turns(50))calls++;
  assert.ok(calls>10);assert.deepEqual([...two.X],[...one.X]);assert.deepEqual([...two.Y],[...one.Y]);
  assert.ok([...one.X,...one.Y].every(Number.isFinite));
  const d=(p,q)=>Math.hypot(one.X[of(p)]-one.X[of(q)],one.Y[of(p)]-one.Y[of(q)]);
  assert.ok(d('a','b')<1.6&&d('a','b')>.6,'linked flakes sit about 1 apart: '+d('a','b'));
  // g joined the island of c; d, e and f were another island the day before.
  assert.equal(one.group[of('g')],one.group[of('c')]);assert.notEqual(one.group[of('d')],one.group[of('a')]);
  for(const p of 'abc')for(const q of 'ef')assert.ok(d(p,q)>PHASE_SPEC.strait*.8,p+q+' '+d(p,q));
  const box=layoutBox(one.X,one.Y,1);assert.equal(box.x0,Math.min(...one.X));assert.equal(box.y1,Math.max(...one.Y));
});
test('a flash rises fast and falls slowly; a flake is the page\'s own shape',()=>{
  assert.equal(flash(0),0);assert.ok(flash(PHASE_SPEC.rise)>.99);
  assert.ok(Math.abs(flash(PHASE_SPEC.rise+PHASE_SPEC.fall)-1/Math.E)<1e-9);
  const a=flake('a',10),again=flake('a',10),b=flake('b',10),turned=flake('a',10,.5);
  assert.deepEqual(a,again);assert.notDeepEqual(a.corners,b.corners);assert.equal(a.corners.length,4);
  assert.ok(a.face>0&&a.face<=1&&turned.face>=a.face);
  assert.ok(hash01('x')>=0&&hash01('x')<1&&hash01('x')!==hash01('y'));
});
test('the public record has a day of crossing and, on or after it, a day of circling',()=>{
  const json=name=>JSON.parse(readFileSync(new URL('../data/'+name+'.json',import.meta.url),'utf8'));
  const real=phaseIndex(json('railway'),json('shelf')),found=phaseDays(real);
  assert.ok(real.pages.length>400&&real.links.length>=real.pages.length);
  // The days themselves move as the record grows, so only their order is held here.
  assert.ok(found.crossing>0&&found.circling>=found.crossing);
  assert.ok(found.days[found.crossing].largest>found.days[found.crossing-1].largest);
});
