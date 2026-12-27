import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {validRecordBook,writingParts} from '../apps/reader/src/data/record-book.js';
import {chooseWords,buildWordWrites,validWordWrites,writingModel,weekly,trends,layout,front,coverOf,pick,yOf,freshness,dayLabel,countAt,posOf,rowStarts,rowCentre,WORD_COUNT} from '../apps/reader/src/experiences/traces/model.js';

const t=s=>Date.parse(s+'T12:00:00+09:00')/1000;
const pages=[
  {id:'a',text:'認識の構造\n認識は時間の中で起こる。再認識も認識。'},
  {id:'b',text:'時間\n時間と認識'},
  {id:'c',text:'ひらがなだけの頁'},
  {id:'d',text:'構造\n構造、構造。時間'}
];
const shelf=[{id:'a',title:'認識の構造',created:t('2026-11-01')},{id:'b',title:'時間',created:t('2026-11-03')},
  {id:'c',title:'ひらがな',created:t('2026-11-04')},{id:'d',title:'構造',created:t('2026-11-20')}];

test('words are chosen by count alone, counted inside longer words, and never listed by hand',()=>{
  const words=chooseWords(pages.map(p=>p.text),3);
  // 認識 5 (one inside 再認識), 構造 4, 時間 4: ties fall in a fixed order.
  assert.deepEqual(words,['認識','時間','構造'].sort((a,b)=>({認識:0,構造:1,時間:1})[a]-({認識:0,構造:1,時間:1})[b]||a.localeCompare(b)));
  assert.deepEqual(chooseWords(['かな'],3),[]);
});
test('the index keeps the order of writing and nothing of the sentences',()=>{
  const data=buildWordWrites(pages,100,3);
  assert.equal(validWordWrites(data),true);
  assert.deepEqual(data.pages.map(p=>p[0]),['a','b','d']);
  const at=w=>String(data.words.indexOf(w));
  assert.equal(data.pages[0][1],[at('認識'),at('構造'),at('認識'),at('時間'),at('認識'),at('認識')].join(''));
  assert.equal(JSON.stringify(data).includes('起こる'),false);
  assert.equal(validWordWrites({...data,pages:[['a','9']]}),false);
  assert.equal(validWordWrites({...data,pages:[['a','0'],['a','1']]}),false);
  assert.equal(validWordWrites({...data,schemaVersion:2}),false);
  assert.equal(validWordWrites(buildWordWrites([{id:'x',text:'かな'}],1)),true);
});
test('the model orders pages by the day they were made and leaves out pages off the shelf',()=>{
  const data=buildWordWrites(pages,100,3),model=writingModel(data,shelf.filter(b=>b.id!=='b'),[{id:'a'}]);
  assert.deepEqual(model.pages.map(p=>p.id),['a','d']);
  assert.equal(model.total,10);assert.equal(model.days,20);assert.equal(model.ends[0],6);assert.equal(model.ends[5],6);assert.equal(model.ends[19],10);
  assert.equal(dayLabel(model.first),'2026-11-01');assert.equal(model.reviewed.has('a'),true);
  const k=model.words.indexOf('構造');
  assert.deepEqual(weekly(model,k),[1,0,3]);assert.deepEqual(weekly(model,k,3),[1]);
});
test('a trend has three values and is read only up to the day shown',()=>{
  const data=buildWordWrites(pages,100,3),model=writingModel(data,shelf),now=trends(model);
  assert.equal(now[model.words.indexOf('構造')],1);assert.equal(now[model.words.indexOf('認識')],-1);
  for(const value of now)assert.ok([1,0,-1].includes(value));
  assert.deepEqual(trends(model,0),[0,0,0]);
});
test('every write keeps its place; a later day only writes further and covers what is under it',()=>{
  const many=[],books=[];
  for(let i=0;i<60;i++){many.push({id:'p'+String(i).padStart(2,'0'),text:'認識 '.repeat(20)+'時間 '.repeat(10)});books.push({id:many[i].id,title:'t'+i,created:t('2026-11-01')+i*86400})}
  const model=writingModel(buildWordWrites(many,1,2),books),place=layout(model,400,120);
  assert.equal(model.total,1800);
  assert.deepEqual([...layout(model,400,120).x],[...place.x]);
  const all=front(place,model.total),half=front(place,900);
  assert.ok(all.passes>2&&half.passes<all.passes);
  assert.equal(coverOf(place,front(place,1),0),0);
  // The first write lies under every later pass that has reached its row.
  assert.equal(coverOf(place,all,0),all.wrap);
  assert.equal(coverOf(place,all,model.total-1),0);
  for(let i=0;i<model.total;i++){assert.ok(place.x[i]>0&&place.x[i]<400);assert.ok(place.row[i]<place.rows);assert.ok(coverOf(place,all,i)>=0)}
  assert.ok(freshness(place,model.total,model.total-1)>freshness(place,model.total,model.total-300));
  const last=model.total-1;
  assert.equal(pick(place,model.total,place.x[last],yOf(place,last)),last);
  assert.equal(pick(place,0,10,10),-1);
});
test('the stored record book alone gives the writing: its words, its pages and their days',()=>{
  const book=JSON.parse(readFileSync(new URL('../data/record-book.json',import.meta.url),'utf8'));
  assert.equal(validRecordBook(book),true);assert.equal(book.words.length,WORD_COUNT);
  for(const word of book.words)assert.match(word,/^\p{Script=Han}{2}$/u);
  const {writes,shelf}=writingParts(book),model=writingModel(writes,shelf);
  assert.equal(validWordWrites(writes),true);
  assert.ok(model.total>5000);assert.ok(model.pages.length>300);
  assert.equal(model.pages.length,writes.pages.length,'every page that writes a word is in the book itself');
});

test('colour families: one for the whole surface, or the next one with every pass',async()=>{
  const {SERIES,PASS_ORDER,TONES,tonesFor,seriesOf}=await import('../apps/reader/src/experiences/traces/render.js');
  assert.deepEqual(TONES.map(([id])=>id),['layers','green','water','teal','sand','red','mono']);
  // By day no red family is offered or written; by night the families are as they were.
  assert.deepEqual(tonesFor('light').map(([id])=>id),['layers','green','water','teal','mono']);
  assert.deepEqual(tonesFor('dark').map(([id])=>id),['layers','green','water','sand','red','mono']);
  for(const name of PASS_ORDER.light)for(const depth of ['rise','steady','fall']){const [r,g,b]=SERIES[name].light[depth];assert.ok(r<=Math.max(g,b),name+' '+depth+' is not red')}
  assert.deepEqual(SERIES.mono.light.rise,[22,22,22]);assert.ok(!PASS_ORDER.light.includes('mono')&&!PASS_ORDER.dark.includes('mono'));
  for(const look of ['light','dark'])for(const depth of ['rise','steady','fall']){const [r,g,b]=SERIES.mono[look][depth];assert.ok(r===g&&g===b)}
  assert.ok(TONES.every(([,label])=>label.length<=2));
  assert.deepEqual([0,1,2,3,4].map(pass=>seriesOf('layers',pass,'dark')),['green','water','sand','red','green']);
  assert.deepEqual([0,1,2,3,4].map(pass=>seriesOf('layers',pass,'light')),['green','water','teal','green','water']);
  assert.deepEqual([0,3].map(pass=>seriesOf('water',pass)),['water','water']);
  assert.equal(seriesOf('unknown',2),'green');
  for(const name of PASS_ORDER.dark)for(const look of ['light','dark'])for(const depth of ['rise','steady','fall'])assert.equal(SERIES[name][look][depth].length,3);
  // Gold is kept for candidates: no family comes near the possibility accent (198,172,115).
  for(const name of PASS_ORDER.dark)for(const look of ['light','dark'])for(const depth of ['rise','steady','fall']){
    const [r,g,b]=SERIES[name][look][depth];assert.ok(Math.hypot(r-198,g-172,b-115)>30,name+' '+look+' '+depth);
  }
});
test('between two days the writing stands part of the way through the later one, and rows are found whole',()=>{
  const many=[],books=[];
  for(let i=0;i<40;i++){many.push({id:'q'+String(i).padStart(2,'0'),text:'認識 '.repeat(12+i%5)+'時間 '.repeat(6)});books.push({id:many[i].id,title:'t'+i,created:t('2026-11-01')+Math.floor(i/2)*86400})}
  const model=writingModel(buildWordWrites(many,1,2),books),place=layout(model,400,120);
  assert.equal(countAt(model,0),0);assert.equal(countAt(model,1),model.ends[0]);assert.equal(countAt(model,model.days),model.total);
  assert.equal(countAt(model,1.5),(model.ends[0]+model.ends[1])/2);
  let before=-1;
  for(let p=0;p<=model.days;p+=.05){const n=countAt(model,p);assert.ok(n>=before);before=n;assert.ok(Math.abs(posOf(model,n)-p)<1e-6,'position '+p)}
  // Every write lies in the row its start says, and the starts never go back.
  const starts=rowStarts(place,model.total);assert.equal(starts.at(-1),model.total);assert.equal(starts[0],0);
  for(let k=1;k<starts.length;k++)assert.ok(starts[k]>=starts[k-1]);
  for(let i=0;i<model.total;i++){const k=place.wrap[i]*place.rows+place.row[i];assert.ok(starts[k]<=i&&i<starts[k+1])}
  // A write stays within a third of a row of the centre of its row, so that a strip can hold it.
  for(let i=0;i<model.total;i++)assert.ok(Math.abs(yOf(place,i)-rowCentre(place,place.row[i],place.wrap[i]))<place.rowH*.3);
});
