import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {bornSeconds,dayNumber,dayName,constellationGraph,epochDays,layoutEpochs,buildConstellation,validConstellation,LAYOUT,MAX_EPOCHS} from '../scripts/build-constellation.mjs';

// 2026-12-01T00:00:00+09:00, so that fixture day n is 2026-12-(n+1) in Japan.
const BASE=Date.UTC(2026,10,30,15)/1000,DAY=86400;
const id=(day,n,seconds=0)=>(BASE+day*DAY+seconds).toString(16).padStart(8,'0')+String(n).padStart(16,'0');
const page=(day,n,title,...links)=>({id:id(day,n),title,links});
const cite=(from,to,lineId)=>({edges:{[from]:{[to]:[lineId,'','x','']}}});
const distance=(frame,a,b)=>Math.hypot(frame[2*a]-frame[2*b],frame[2*a+1]-frame[2*b+1]);

test('an identifier dates its star, and days turn over at midnight in Japan',()=>{
  assert.equal(bornSeconds(id(0,1)),BASE);
  assert.equal(dayName(dayNumber(BASE)),'2026-12-01');
  assert.equal(dayName(dayNumber(BASE-1)),'2026-11-30');
  assert.equal(dayName(dayNumber(BASE+DAY-1)),'2026-12-01');
});

test('stars are in order of birth and lines follow the rail link rules',()=>{
  const rail=[page(2,3,'体験'),page(0,1,'時間','認識','体験','無い頁'),page(1,2,'認識','時間'),page(0,9,'settings','時間')];
  const {stars,lines}=constellationGraph(rail,null);
  assert.deepEqual(stars.map(star=>star.title),['時間','認識','体験']);
  // The mutual link is one line; the system title and the missing page draw none.
  assert.deepEqual(lines.map(line=>[line.a,line.b]),[[0,1],[0,2]]);
});

test('a line is dated by the line that carries it, never before both of its stars',()=>{
  const rail=[page(0,1,'時間','認識','体験'),page(1,2,'認識'),page(4,3,'体験')];
  const [a,b,c]=rail.map(entry=>entry.id);
  // Without a citation the line appears with its later star.
  assert.deepEqual(constellationGraph(rail,null).lines.map(line=>[dayNumber(line.born)-dayNumber(BASE),line.cited]),[[1,false],[4,false]]);
  // Written on day 3: the line to 認識 appears then, after both stars.
  const late=constellationGraph(rail,cite(a,b,id(3,7))).lines.find(line=>line.b===1);
  assert.deepEqual([dayNumber(late.born)-dayNumber(BASE),late.cited],[3,true]);
  // Written on day 2 towards a page that came on day 4: the line waits for its star.
  const early=constellationGraph(rail,cite(a,c,id(2,7))).lines.find(line=>line.b===2);
  assert.deepEqual([dayNumber(early.born)-dayNumber(BASE),early.cited],[4,true]);
  // A citation that is no identifier dates nothing.
  assert.equal(constellationGraph(rail,cite(a,b,'その知識')).lines.find(line=>line.b===1).cited,false);
  assert.throws(()=>constellationGraph([{id:'x',title:'時間',links:[]}],null),/Invalid star identifier/);
});

test('epochs are the days of change, thinned evenly with the newest day kept',()=>{
  const stars=Array.from({length:10},(_,i)=>({born:BASE+i*2*DAY}));
  const days=epochDays(stars,[{born:BASE+DAY}]);
  assert.deepEqual(days.map(day=>day-dayNumber(BASE)),[0,1,2,4,6,8,10,12,14,16,18]);
  const thinned=epochDays(stars,[{born:BASE+DAY}],4);
  assert.deepEqual(thinned.map(day=>day-dayNumber(BASE)),[1,6,12,18]);
  assert.ok(MAX_EPOCHS>=27);
});

test('linked stars gather, and a settled constellation barely moves when a distant star is born',()=>{
  const rail=[page(0,1,'時間','認識','体験'),page(0,2,'認識'),page(0,3,'体験'),page(0,4,'余白'),page(0,5,'音楽'),
    ...Array.from({length:30},(_,i)=>page(1,10+i,'遠い星'+i))];
  const data=buildConstellation(rail,null);
  assert.ok(validConstellation(data));
  assert.deepEqual(data.days,['2026-12-01','2026-12-02']);
  assert.deepEqual(data.frames.map(frame=>frame.length),[10,70]);
  const [first,second]=data.frames;
  for(const frame of data.frames){
    assert.ok(distance(frame,0,1)<LAYOUT.clearance*.8&&distance(frame,0,2)<LAYOUT.clearance*.8);
    assert.ok(distance(frame,0,3)>distance(frame,0,1)&&distance(frame,0,4)>distance(frame,0,2));
  }
  // Shape, not position on the page: the frame of reference grows with the field.
  for(const [a,b] of [[0,1],[0,2],[1,2]])assert.ok(Math.abs(distance(first,a,b)-distance(second,a,b))<LAYOUT.restLength*.2);
});

test('a new line draws two existing stars together: proper motion',()=>{
  const rail=[page(0,1,'時間','認識'),page(0,2,'認識'),...Array.from({length:40},(_,i)=>page(0,10+i,'星'+i)),page(0,90,'遠方','時間')];
  const [a]=rail.map(entry=>entry.id),far=rail.at(-1).id;
  const data=buildConstellation(rail,cite(far,a,id(3,1)));
  assert.deepEqual(data.days,['2026-12-01','2026-12-04']);
  const line=data.lines.find(entry=>entry[1]===data.stars.findIndex(star=>star[0]===far));
  assert.deepEqual(line.slice(2),[1,1]);
  const [before,after]=data.frames;
  assert.ok(distance(before,line[0],line[1])>LAYOUT.clearance*2);
  assert.ok(distance(after,line[0],line[1])<LAYOUT.clearance);
});

test('the layout is deterministic and invalid data is refused',()=>{
  const rail=[page(0,1,'時間','認識','体験'),page(1,2,'認識','体験'),page(2,3,'体験'),page(2,4,'余白')];
  const data=buildConstellation(rail,null);
  assert.deepEqual(buildConstellation(structuredClone(rail).reverse(),null),data);
  assert.ok(validConstellation(data));
  const broken=mutate=>{const copy=structuredClone(data);mutate(copy);return validConstellation(copy)};
  assert.equal(broken(copy=>copy.frames[0].push(1,1)),false);
  assert.equal(broken(copy=>{copy.lines[0][2]=0;copy.lines[0][1]=2}),false);
  assert.equal(broken(copy=>{copy.days[1]=copy.days[0]}),false);
  assert.equal(broken(copy=>{copy.stars[1][0]=copy.stars[0][0]}),false);
  assert.equal(broken(copy=>{copy.frames[0][0]=-1}),false);
  assert.equal(validConstellation(buildConstellation([],null)),true);
});

test('the published constellation is what the published rail and citations give',()=>{
  const read=path=>JSON.parse(readFileSync(new URL('../'+path,import.meta.url),'utf8'));
  const data=read('data/constellation.json');
  assert.ok(validConstellation(data));
  assert.deepEqual(buildConstellation(read('data/railway.json'),read('data/connections.json')),data);
});
