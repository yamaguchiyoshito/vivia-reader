import test from 'node:test';
import assert from 'node:assert/strict';
import {sampleSky,thirdStar,linkDirection,seededRandom,skyNight,analysisPrompt,createConstellation,starPosition,skySlots} from '../apps/reader/src/experiences/sky/model.js';
const page=(n,title,links=[])=>({id:n.toString(16).padStart(24,'0'),title,links});
const a=page(1,'A',['C']),b=page(2,'B'),c=page(3,'C',['B']),d=page(4,'D',['A']),e=page(5,'E');
test('sky samples only distinct routable articles without changing the catalog',()=>{
  const pages=[a,b,c,d,e,{id:'invalid',title:'invalid'},a];
  const before=JSON.stringify(pages),sample=sampleSky(pages,()=>.2,3);
  assert.equal(sample.length,3);assert.equal(new Set(sample.map(p=>p.id)).size,3);
  assert.equal(JSON.stringify(pages),before);
  assert.deepEqual(sampleSky(pages,()=>.2,3),sample);
});
test('third star privileges actual links to both endpoints, then one, then chance',()=>{
  const pick=(excluded=[])=>thirdStar([a,b,c,d,e],a,b,new Set(excluded),()=>.8);
  assert.equal(pick().page,c);assert.equal(pick().evidence,2);
  assert.equal(pick([c.id]).page,d);assert.equal(pick([c.id]).evidence,1);
  assert.equal(pick([c.id,d.id]).page,e);assert.equal(pick([c.id,d.id]).evidence,0);
  assert.equal(thirdStar([a,b],a,b),null);
});
test('candidate evidence keeps which endpoint is linked and in which direction',()=>{
  const pick=(excluded=[])=>thirdStar([a,b,c,d,e],a,b,new Set(excluded),()=>.8);
  // A links to C, C links to B: one relation per endpoint, read from the endpoint's side.
  assert.deepEqual(pick().relations,[{endpoint:a,direction:'forward'},{endpoint:b,direction:'backward'}]);
  // D links to A only; B contributes no relation.
  assert.deepEqual(pick([c.id]).relations,[{endpoint:a,direction:'backward'}]);
  assert.deepEqual(pick([c.id,d.id]).relations,[]);
  const x=page(6,'X_Y',['Z']),z=page(7,'Z',['X Y']);
  assert.equal(linkDirection(x,z),'both');assert.equal(linkDirection(a,e),null);
});
test('constellation contains only user-selected lines, reset erases all',()=>{
  const state=createConstellation();
  state.select(a.id);state.select(b.id);state.select(a.id);state.select(a.id);
  assert.equal(state.current,a.id);assert.equal(state.previous,b.id);
  assert.deepEqual(state.lines,[[a.id,b.id]]);
  state.select(c.id);assert.deepEqual(state.lines,[[a.id,b.id],[a.id,c.id]]);
  state.clear();assert.equal(state.current,null);assert.equal(state.previous,null);
  assert.equal(state.selected.size,0);assert.equal(state.lines.length,0);
});
test('responsive sky has 24 distinct bounded cells including reserved hollow star',()=>{
  for(const compact of [true,false]){
    const points=Array.from({length:24},(_,i)=>starPosition(i,compact));
    assert.equal(new Set(points.map(p=>JSON.stringify(p))).size,24);
    assert.ok(points.every(p=>p.x>0&&p.x<100&&p.y>0&&p.y<100));
  }
});

test('random occupancy includes every cell exactly once',()=>{
  const slots=skySlots(()=>.5);
  assert.deepEqual([...slots].sort((a,b)=>a-b),Array.from({length:24},(_,i)=>i));
  assert.notDeepEqual(slots,Array.from({length:24},(_,i)=>i));
});

test('the same night gives the same sky and another night a different one',()=>{
  const pages=Array.from({length:40},(_,i)=>page(i+10,'P'+i));
  const sky=seed=>{const random=seededRandom(seed);return {slots:skySlots(random),ids:sampleSky(pages,random).map(p=>p.id)}};
  assert.deepEqual(sky('2026-12-19'),sky('2026-12-19'));
  assert.notDeepEqual(sky('2026-12-19').ids,sky('2026-12-20').ids);
  const random=seededRandom('x');
  for(let i=0;i<1000;i++){const value=random();assert.ok(value>=0&&value<1)}
});
test('a night keeps one date from noon to the next noon in Japan',()=>{
  assert.equal(skyNight(new Date('2026-12-19T03:00:00Z')),'2026-12-19'); // 12:00 JST
  assert.equal(skyNight(new Date('2026-12-19T15:30:00Z')),'2026-12-19'); // 00:30 JST on the 20th
  assert.equal(skyNight(new Date('2026-12-20T02:59:00Z')),'2026-12-19'); // 11:59 JST on the 20th
  assert.equal(skyNight(new Date('2026-12-20T03:00:00Z')),'2026-12-20');
});

test('analysis prompt keeps the observer\'s lines apart from catalog links',()=>{
  const articles=[{title:'A',url:'https://example.test/A',text:'aの本文'},{title:'B',url:'https://example.test/B',text:'bの本文'},{title:'C',url:'https://example.test/C',text:'cの本文'}];
  const prompt=analysisPrompt({articles,lines:[{from:'A',to:'B',direction:'forward'},{from:'B',to:'C',direction:null}],hollow:['B','C']});
  assert.match(prompt,/1\. 記事1「A」 — 記事2「B」（既存リンク：前者から後者へ）/);
  assert.match(prompt,/2\. 記事2「B」 — 記事3「C」（既存リンクなし）/);
  assert.match(prompt,/3\. 記事2「B」 と 記事3「C」 のあいだに、まだ名前のない認識/);
  assert.match(prompt,/線は私（観察者）が引いた暫定的な見立て/);
  assert.match(prompt,/名前のない認識について/);
  for(const a of articles){assert.ok(prompt.includes(a.url));assert.ok(prompt.includes('<本文>\n'+a.text+'\n</本文>'))}
  const plain=analysisPrompt({articles:articles.slice(0,2),lines:[{from:'A',to:'B',direction:'both'}]});
  assert.match(plain,/既存リンク：相互/);assert.doesNotMatch(plain,/名前のない認識/);
});
test('galaxy distance counts the links between two joined stars and says it in words',async()=>{
  const {galaxyDistances,galaxyNote}=await import('../apps/reader/src/experiences/sky/model.js');
  // p - q - r - s is one galaxy, t - u another, v has no link. Lines carry [a,b,epoch,cited].
  const data={stars:['p','q','r','s','t','u','v'].map(id=>[id,id.toUpperCase(),0]),lines:[[0,1,0,0],[1,2,0,1],[2,3,0,0],[4,5,0,0]]};
  const between=galaxyDistances(data);
  assert.equal(between('p','q'),1);assert.equal(between('s','p'),3);assert.equal(between('p','p'),0);
  assert.equal(between('p','t'),null);assert.equal(between('v','p'),null);
  assert.equal(between('p','missing'),undefined);
  assert.equal(galaxyNote(1),'銀河では、この二つは直接リンクでつながっています。');
  assert.equal(galaxyNote(3),'銀河では、この二つはリンク3本ぶん離れています。');
  assert.equal(galaxyNote(null),'銀河では、この二つを結ぶリンクの道はありません。');
  // Nothing is said of a star the galaxy data does not hold, or of a star and itself.
  assert.equal(galaxyNote(undefined),'');assert.equal(galaxyNote(0),'');
});
