import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {timeline,arrange,ribbons,describe,dayLabel,momentLabel,HISTORY_WINDOW} from '../apps/reader/src/experiences/map/history.js';

const island=(...topics)=>({articles:topics.reduce((n,[,count])=>n+count,0),topics:topics.map(([name,articles])=>({name,articles}))});
const history=()=>({schemaVersion:1,entries:[
  {asOf:1796788821,pages:10,mapped:6,islands:[island(['認識',5],['知識',2]),island(['空間',3],['演算',2]),island(['表現',4],['詩学',2],['計算',1])]},
  {asOf:1797676964,pages:20,mapped:12,islands:[island(['認識',9],['空間',4],['演算',3]),island(['表現',6],['地図',2]),island(['構造',5],['詩学',3],['知識',2])]}
]});

test('islands keep their identity by name first, then by shared topics',()=>{
  const model=timeline(history());
  assert.deepEqual(model.steps[1].islands.map(i=>[i.name,i.lineage]),[['認識',0],['表現',1],['構造',2]]);
  // The merged island cannot share the surviving island's identity, so it gets its own.
  assert.deepEqual(model.steps[0].islands.map(i=>[i.name,i.lineage]),[['認識',0],['空間',3],['表現',1]]);
  assert.equal(model.current,3);
  assert.deepEqual(model.links[0],[]);
  assert.deepEqual(model.links[1],[{from:0,to:0,topics:['認識']},{from:0,to:2,topics:['知識']},{from:1,to:0,topics:['空間','演算']},{from:2,to:1,topics:['表現']},{from:2,to:2,topics:['詩学']}]);
});

test('changes name moved, new and vanished topics with their islands',()=>{
  const {changes}=timeline(history());
  assert.equal(changes[0],null);
  assert.deepEqual(changes[1].moved,[{topic:'空間',from:'空間',to:'認識'},{topic:'演算',from:'空間',to:'認識'},{topic:'詩学',from:'表現',to:'構造'},{topic:'知識',from:'認識',to:'構造'}]);
  assert.deepEqual(changes[1].appeared,[{topic:'地図',island:'表現'},{topic:'構造',island:'構造'}]);
  assert.deepEqual(changes[1].vanished,[{topic:'計算',island:'表現'}]);
  assert.deepEqual(describe(changes[1]).map(([label])=>label),['島を移った話題','新しく現れた話題','見えなくなった話題']);
  assert.equal(describe(changes[1])[0][1].split('、')[0],'空間（空間 → 認識）');
  assert.deepEqual(describe(null),[]);assert.deepEqual(describe({moved:[],appeared:[],vanished:[]}),[]);
});

test('a renamed island with the same topics is not reported as movement',()=>{
  const renamed={schemaVersion:1,entries:[
    {asOf:1,pages:4,mapped:4,islands:[island(['時間',3],['体験',2])]},
    {asOf:2,pages:5,mapped:5,islands:[island(['体験',4],['時間',3])]}]};
  const model=timeline(renamed);
  assert.deepEqual(model.changes[1],{moved:[],appeared:[],vanished:[]});
  assert.equal(model.steps[0].islands[0].lineage,0);
});

test('blocks share one scale and a baseline; ribbons join adjacent records',()=>{
  const model=timeline(history()),plan=arrange(model.steps);
  assert.equal(plan.columns.length,2);assert.equal(plan.width,120*2+72);
  for(const column of plan.columns){
    const last=column.at(-1);assert.ok(Math.abs(last.y+last.height-plan.height)<1e-9);
    column.forEach((block,i)=>{assert.ok(block.height>=30);if(i)assert.ok(block.y>=column[i-1].y+column[i-1].height)});
  }
  // The larger record is taller, and within it more articles means a taller block.
  assert.ok(plan.columns[1][0].height>plan.columns[0][0].height);
  assert.ok(plan.columns[1][0].height>plan.columns[1][1].height);
  const drawn=ribbons(model.links,plan.columns);
  assert.equal(drawn.length,5);
  assert.ok(drawn.every(r=>r.step===1&&/^M120 [\d.]+C/.test(r.d)&&!/NaN|undefined/.test(r.d)));
  assert.deepEqual(arrange([]),{height:30,width:0,columns:[]});
});

test('dates are shown in Japan time; malformed history is refused',()=>{
  assert.equal(dayLabel(1797676964),'12月19日');
  assert.match(momentLabel(1797676964),/^2026年12月19日 \d\d:\d\d$/);
  assert.throws(()=>timeline({entries:[]}),/Invalid landscape history/);
  assert.deepEqual(timeline({schemaVersion:1,entries:[]}),{steps:[],links:[],changes:[],current:0});
  assert.equal(HISTORY_WINDOW,24);
});

test('the recorded public history is accepted and every current island has a colour slot',()=>{
  const model=timeline(JSON.parse(readFileSync(new URL('../editorial/landscape-history.json',import.meta.url),'utf8')));
  assert.ok(model.steps.length>=2);
  assert.deepEqual(model.steps.at(-1).islands.map(i=>i.lineage),model.steps.at(-1).islands.map((_,i)=>i));
  for(const step of model.steps)assert.equal(new Set(step.islands.map(i=>i.lineage)).size,step.islands.length);
  const plan=arrange(model.steps);
  assert.ok(ribbons(model.links,plan.columns).every(r=>!/NaN/.test(r.d)));
});
