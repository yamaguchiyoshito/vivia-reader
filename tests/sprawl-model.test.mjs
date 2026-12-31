import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {validUnnamedWords,cityModel,cityLayout,widePose,midPose,nearPlan,haze,headline,saysWord,ageOf,namingPrompt,CELL} from '../apps/reader/src/experiences/sprawl/model.js';

const id=n=>n.toString(16).padStart(24,'0'),DAY=86400;
const shelf=Array.from({length:40},(_,i)=>({id:id(i+1),title:'page '+(i+1),created:1000000+i*DAY/4,excerpt:''}));
const data={schemaVersion:1,asOf:999,words:[
  {term:'構造',pages:[1,2,3,4,5,6,7,8,9,10,11,12].map(id)},
  {term:'空間',pages:[2,3,4,20,21,22].map(id)},
  {term:'変化',pages:[4,5,6,30].map(id)},
  {term:'消えた',pages:[1,99].map(id)},          // one page left the shelf: no tower
  {term:'片方',pages:[id(13)]}]};

test('the stored index is checked before it is used',()=>{
  assert.ok(validUnnamedWords(data));
  for(const bad of [null,[],{},{schemaVersion:2,asOf:1,words:[]},{schemaVersion:1,asOf:1,words:[{term:'',pages:[]}]},{schemaVersion:1,asOf:1,words:[{term:'a',pages:[1]}]}])assert.equal(validUnnamedWords(bad),false);
  assert.deepEqual(cityModel(null,shelf).words,[]);assert.equal(headline(cityModel(null,shelf)),'名づけないまま増えた言葉は、まだありません。');
});
test('a word is a tower of its pages, oldest first; pages with no word are the low houses',()=>{
  const model=cityModel(data,shelf);
  assert.deepEqual(model.words.map(w=>w.term),['構造','空間','変化']);
  assert.deepEqual(model.words[1].pages.map(p=>p.id),[2,3,4,20,21,22].map(id));
  assert.equal(model.loose.length,40-new Set([...data.words[0].pages,...data.words[1].pages,...data.words[2].pages]).size);
  assert.equal(headline(model),'名づけないまま増えた言葉 3。');assert.equal(saysWord(model.words[0]),'12 ページに出てきます。この題のページはありません。');
  assert.equal(ageOf(model,model.now),0);assert.equal(ageOf(model,model.now-model.span),1);
});
test('the same library gives the same city, and every page has one floor in each of its towers',()=>{
  const model=cityModel(data,shelf),a=cityLayout(model),b=cityLayout(model);
  assert.deepEqual(a,b);
  a.towers.forEach((tower,i)=>{
    const floors=tower.boxes.filter(x=>x.kind==='f');
    assert.deepEqual(floors.map(x=>x.page),model.words[i].pages.map((_,k)=>k));
    assert.ok(tower.h>0&&floors.every(x=>x.z1>x.z0&&x.z0>=0));
  });
  assert.equal(a.houses.length,model.loose.length);
  // Later pages are never below the first floor of their own clump, and towers stand apart.
  for(let i=0;i<a.towers.length;i++)for(let j=i+1;j<a.towers.length;j++)assert.ok(Math.hypot(a.towers[i].x-a.towers[j].x,a.towers[i].y-a.towers[j].y)>CELL*.5);
});
test('wires join the two floors of a shared page, and only words that share three pages',()=>{
  const model=cityModel(data,shelf),layout=cityLayout(model);
  // 構造 and 空間 share three pages, 構造 and 変化 share three, 空間 and 変化 share one.
  assert.equal(layout.pairs,2);assert.ok(layout.wires.some(w=>w.floor));
  assert.ok(layout.wires.length>0&&layout.wires.every(w=>w.pair[0]===0&&[1,2].includes(w.pair[1])));
  assert.ok(layout.wires.every(w=>w.sag>=0&&w.sag<=Math.min(w.a[2],w.b[2])*.34+1e-9&&w.width>0));
  assert.ok(layout.poles.length>=4&&layout.poles.every(p=>p.h>0));
});
test('the places to stand look at the tower, and a window opens on another word of the same page',()=>{
  const model=cityModel(data,shelf),layout=cityLayout(model),tower=layout.towers[0];
  for(const pose of [widePose(tower),midPose(tower)]){
    assert.ok(pose.eye.every(Number.isFinite)&&pose.look.every(Number.isFinite)&&pose.fov>30&&pose.fov<90);
    assert.ok(Math.hypot(pose.eye[0]-tower.x,pose.eye[1]-tower.y)>8);
  }
  const plan=nearPlan(model,layout,0);
  assert.ok(plan);assert.ok([1,2].includes(plan.target));
  assert.ok(model.words[plan.target].pages.some(p=>p.id===plan.page.id)&&model.words[0].pages.some(p=>p.id===plan.page.id));
  // A word already walked through is not opened again; with none left there is no window.
  const other=nearPlan(model,layout,0,[plan.target]);
  if(other)assert.notEqual(other.target,plan.target);
  assert.equal(nearPlan(model,layout,0,[1,2]),null);
});
test('the haze grows with distance and never closes completely',()=>{
  assert.equal(haze(0,40,100),0);assert.ok(haze(60,40,100)>haze(30,40,100));assert.ok(haze(1e6,40,100)<1);
});
test('the stored index of this library builds a city',()=>{
  const stored=JSON.parse(readFileSync(new URL('../data/unnamed-words.json',import.meta.url),'utf8')),books=JSON.parse(readFileSync(new URL('../data/shelf.json',import.meta.url),'utf8'));
  assert.ok(validUnnamedWords(stored));
  const model=cityModel(stored,books),layout=cityLayout(model);
  assert.ok(model.words.length>50&&layout.towers.length===model.words.length&&layout.wires.length>0);
});

test('the copy icon gives the word and its pages, oldest first, and asks for a name that is not the word',()=>{
  const DAY0=1796000000;
  const books=[
    {id:id(1),title:'蓄積する時間',created:DAY0,excerpt:'経験された時間は記憶として残り続ける。'},
    {id:id(2),title:'認識の複利',created:DAY0+3*DAY,excerpt:'知識の蓄積が加算的であるのに対し、接続可能性は組み合わせ的に増加する'},
    {id:id(3),title:'a b',created:DAY0+5*DAY,excerpt:''}];
  const word=cityModel({schemaVersion:1,asOf:1,words:[{term:'蓄積',pages:[id(3),id(1),id(2)]}]},books).words[0];
  const text=namingPrompt(word,page=>'https://example.test/'+encodeURIComponent(page.title.replace(/ /g,'_')));
  const parts=text.split('\n\n');
  assert.match(parts[0],/^次の 3 ページは、/);assert.match(parts[0],/この言葉を選んだのは本人ではなく、数えた結果です。/);
  assert.equal(parts[1],['1. 「蓄積する時間」（題名に出る）','https://example.test/'+encodeURIComponent('蓄積する時間'),'書いた日 '+new Date((DAY0+9*3600)*1000).toISOString().slice(0,10),'経験された時間は記憶として残り続ける。'].join('\n'));
  assert.match(parts[2],/^2\. 「認識の複利」（書き出しに出る）\n/);
  assert.match(parts[3],/^3\. 「a b」（書き出しに出る）\nhttps:\/\/example\.test\/a_b\n書いた日 \d{4}-\d\d-\d\d\n（本文抜粋なし）$/);
  assert.equal(parts.length,1+3+1+5+1);
  // The word as it stands is not to be the name, and a title that already is the name is given instead of a new one.
  assert.match(parts[9],/「蓄積」という語そのままは名前にしないでください。/);assert.match(parts[9],/新しい名前を作らずに、その題名を挙げてください。/);
  // The text says nothing of what the word means: that is for the reader and the model.
  assert.doesNotMatch(parts.slice(4).join(''),/資本|記憶|時間/);
  assert.equal(namingPrompt(null),'');assert.equal(namingPrompt({term:'x',pages:[{title:'a',created:0,excerpt:''}]}),'');
});
