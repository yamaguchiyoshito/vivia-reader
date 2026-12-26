import test from 'node:test';
import assert from 'node:assert/strict';
import {PLATFORM_SPEC as S,sittings,timetable,nextDeparture,formation,slotOf,darkWindows,arrivalSeconds,timeline,headAt,doorAt,settleAt,movingAt,stopAt,wordsFor,clockLabel} from '../apps/reader/src/experiences/platform/model.js';
import {fragmentSource} from '../apps/reader/src/experiences/platform/shader.js';

// Clock times below are Asia/Tokyo; the model is given the zone so the test does not depend on the machine.
const zone=()=>540,at=(day,hm)=>Date.parse('2026-12-'+String(day).padStart(2,'0')+'T'+hm+':00+09:00')/1000;
const page=(id,day,hm,excerpt='文がある。')=>({id,title:'題 '+id,created:at(day,hm),excerpt});
const books=[
  page('a1',20,'19:14',''),page('a2',20,'19:20'),page('a3',20,'19:43'),   // 23 minutes: the same sitting
  page('b1',20,'20:13'),                                                 // 30 minutes: the next train
  page('c1',21,'07:05'),page('c2',21,'07:06',' '),
  page('d1',22,'01:32'),
  page('e1',23,'19:14')
];
test('a sitting ends when thirty minutes pass without a new page',()=>{
  const list=sittings(books,{zone});
  assert.deepEqual(list.map(s=>s.pages.map(p=>p.id)),[['a1','a2','a3'],['b1'],['c1','c2'],['d1'],['e1']]);
  const a=list[0];
  assert.equal(clockLabel(a.clock),'19:14');assert.equal(clockLabel(a.endClock),'19:43');assert.equal(a.month,12);assert.equal(a.date,20);
  assert.equal(a.from,'題 a1');assert.equal(a.to,'題 a3');
  // An empty excerpt is a page with no sentence yet: its window stays dark.
  assert.deepEqual(a.pages.map(p=>p.lit),[false,true,true]);assert.deepEqual(list[2].pages.map(p=>p.lit),[true,false]);
  // The pace is the middle gap between pages, in minutes; one page has none.
  assert.equal(a.pace,14.5);assert.equal(list[1].pace,0);
  // The oldest sitting is the most weathered, the newest the least.
  assert.equal(a.age,S.age.floor+S.age.span);assert.equal(list.at(-1).age,S.age.floor);
  for(const bad of [null,undefined,{},[],[{}],[{title:'x'}]])assert.deepEqual(sittings(bad,{zone}),[]);
});
test('a day that took in a hundred pages at once is left out of the timetable',()=>{
  const bulk=Array.from({length:100},(_,i)=>page('x'+i,24,'10:'+String(i%60).padStart(2,'0')));
  const list=sittings([...books,...bulk],{zone});
  assert.equal(list.length,5);assert.ok(list.every(s=>s.pages.every(p=>!p.id.startsWith('x'))));
  assert.equal(sittings([...books,...bulk.slice(1)],{zone}).length,6);
});
test('the timetable runs by the clock, whatever the day, and the longest silence makes a last and a first train',()=>{
  const rows=timetable(sittings(books,{zone}));
  assert.deepEqual(rows.map(r=>clockLabel(r.clock)),['01:32','07:05','19:14','19:14','20:13']);
  // Two sittings that began at the same minute keep the order of their days.
  assert.deepEqual(rows.filter(r=>clockLabel(r.clock)==='19:14').map(r=>r.date),[20,23]);
  // 07:05 to 19:14 is the longest silence here, so 07:05 is the last train and the first 19:14 the first.
  assert.deepEqual(rows.map(r=>r.tag),['','終電','始発','','']);
  assert.equal(nextDeparture(rows,19*60+14),2);assert.equal(nextDeparture(rows,19*60+15),4);
  assert.equal(nextDeparture(rows,23*60),0);assert.equal(nextDeparture([],0),-1);
  assert.deepEqual(timetable([]),[]);assert.equal(timetable(sittings([books[0]],{zone}))[0].tag,'');
});
test('one window is one page: a car is two doors and seven windows, the last car holds the rest',()=>{
  assert.deepEqual(formation(1),{windows:1,cars:1,slots:2,length:2*1.55+2});
  assert.deepEqual(formation(3),{windows:3,cars:1,slots:4,length:4*1.55+2});
  assert.deepEqual(formation(7),{windows:7,cars:1,slots:9,length:9*1.55+2});
  assert.deepEqual(formation(12),{windows:12,cars:2,slots:16,length:16*1.55+2});
  assert.equal(formation(26).cars,4);
  // The picture holds sixty-four windows; a longer sitting is drawn that long and counted in words.
  assert.equal(formation(200).windows,S.maxWindows);
  assert.deepEqual([0,1,2,3,6,7,11].map(slotOf),[1,2,3,5,8,10,15]);
  const dark=darkWindows(Array.from({length:70},(_,i)=>({lit:![0,6,16,63,69].includes(i)})));
  assert.deepEqual(dark,[1+64,1,0,2**15]);
});
test('a sitting written slowly comes in slowly; the train is drawn only while it moves',()=>{
  assert.equal(arrivalSeconds(0),7);assert.equal(arrivalSeconds(8.5),7+8.5*.6);assert.equal(arrivalSeconds(60),16);
  const line=timeline(12);
  assert.deepEqual(line,{a0:5,a1:17,s1:37,end:47});
  assert.equal(headAt(0,line,1.4),null);assert.equal(headAt(47,line,1.4),null);
  assert.ok(headAt(5,line,1.4)<-200);assert.equal(headAt(17,line,1.4),1.4);assert.equal(headAt(30,line,1.4),1.4);assert.ok(headAt(40,line,1.4)>1.4);
  // It never passes its stopping place on the way in.
  for(let t=5;t<17;t+=.1)assert.ok(headAt(t,line,1.4)<=1.4+1e-9);
  // A one-door train stops further in on a narrow view, so that its open door is in sight.
  assert.equal(stopAt(false,2),1.4);assert.equal(stopAt(false,16),1.4);assert.equal(stopAt(true,16),.6);assert.equal(stopAt(true,6),.6);
  for(const n of [1,2,3])assert.equal(stopAt(true,formation(n).slots),.6-S.narrowShort);
  assert.equal(doorAt(17,line),0);assert.equal(doorAt(20,line),1);assert.equal(doorAt(36.5,line),0);
  assert.ok(Math.abs(settleAt(16,line))<1e-12);assert.ok(settleAt(17.4,line)<-.029);assert.ok(Math.abs(settleAt(19,line))<1e-12);
  assert.equal(movingAt(2,line),false);assert.equal(movingAt(10,line),true);assert.equal(movingAt(18,line),true);
  assert.equal(movingAt(25,line),false);assert.equal(movingAt(36,line),true);assert.equal(movingAt(44,line),true);
});
test('the words name the time, the day and the count, and nothing else',()=>{
  const rows=timetable(sittings(books,{zone}));
  assert.deepEqual(wordsFor(rows[2]),{time:'19:14',next:'つぎは 19:14　始発',here:'19:14　12月20日、ここから 3 ページを続けて書いた',
    when:'19:14 から 19:43 まで',from:'題 a1',to:'「題 a3」まで、3 ページ'});
  assert.deepEqual(wordsFor(rows[0]),{time:'01:32',next:'つぎは 01:32',here:'01:32　12月22日、1 ページだけ書いた',when:'01:32',from:'題 d1',to:'この 1 ページだけ'});
  assert.equal(wordsFor(rows[1]).next,'つぎは 07:05　終電');
});
test('the shader carries a copy of the scene without the mirror, so that it never calls itself',()=>{
  const source=fragmentSource();
  assert.equal(source.match(/vec3 traceR\(/g).length,1);assert.equal(source.match(/vec3 trace\(/g).length,1);
  const copy=source.slice(source.indexOf('vec3 traceR('),source.indexOf('vec3 trace('));
  assert.equal(copy.includes('traceR(p'),false);assert.equal(copy.includes('//REFL'),false);
  assert.ok(source.slice(source.indexOf('vec3 trace(')).includes('traceR('));
});
