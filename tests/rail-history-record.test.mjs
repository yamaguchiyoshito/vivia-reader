import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {railGraph,railChange,railSummary,appendRailHistory} from '../scripts/build-rail-history.mjs';

const id=n=>String(n).padStart(24,'0');
const page=(n,title,...links)=>({id:id(n),title,links});
const before=()=>[page(1,'時間','認識','体験'),page(2,'認識'),page(3,'体験'),page(4,'音楽','歴史'),page(5,'歴史'),page(6,'地図','測量'),page(7,'測量'),page(8,'余白'),page(9,'settings','時間')];

test('networks follow resolved links; system titles are no stations',()=>{
  const graph=railGraph(before());
  assert.equal(graph.stations.size,8);
  assert.deepEqual(graph.networks.map(n=>[n.hub,n.ids.size,n.sections]),[['時間',3,2],['音楽',2,1],['測量',2,1]]);
  // A link matches the exact title first, else the only title that normalizes to it;
  // two titles that normalize alike are reached only by their exact titles.
  const folded=railGraph([page(1,'Open World'),page(2,'a','open_world'),page(3,'B'),page(4,'b'),page(5,'c','ｂ','C'),page(6,'d','B')]);
  assert.deepEqual(folded.networks.map(n=>[n.hub,n.ids.size]),[['a',2],['B',2]]);
});

test('a summary counts stations, connected stations, sections and networks',()=>{
  assert.deepEqual(railSummary(before(),10),{asOf:10,stations:8,connected:7,sections:4,
    networks:[['時間',3,2],['音楽',2,1],['測量',2,1]],change:null});
});

test('change names opened and closed sections and what became of each network',()=>{
  // A two-station network is called by the title that sorts first.
  // 体験 now reaches 歴史 (two networks join), 地図 loses its only section, 余白 founds a network.
  const after=[page(1,'時間','認識','体験'),page(2,'認識'),page(3,'体験','歴史'),page(4,'音楽','歴史'),page(5,'歴史'),page(6,'地図'),page(7,'測量'),page(8,'余白','余韻'),page(10,'余韻')];
  assert.deepEqual(railChange(before(),after),{opened:[['余韻','余白'],['体験','歴史']].sort((a,b)=>a[0].localeCompare(b[0],'ja')),closed:[['測量','地図']],
    founded:['余韻'],merged:[{into:'時間',from:['音楽','時間'].sort((a,b)=>a.localeCompare(b,'ja'))}],split:[],dissolved:['測量']});
  const apart=railChange(after,before());
  assert.deepEqual(apart.split,[{from:'時間',into:['音楽','時間'].sort((a,b)=>a.localeCompare(b,'ja'))}]);
  assert.deepEqual(apart.founded,['測量']);assert.deepEqual(apart.dissolved,['余韻']);
  assert.deepEqual(railChange(before(),before()),{opened:[],closed:[],founded:[],merged:[],split:[],dissolved:[]});
});

test('history records only change and never moves backwards',()=>{
  const first=railSummary(before(),10),history=appendRailHistory({schemaVersion:1,entries:[]},first);
  assert.equal(history.entries.length,1);
  assert.equal(appendRailHistory(history,railSummary(before(),20,before())),history);
  const grown=[...before(),page(10,'余韻')],added=appendRailHistory(history,railSummary(grown,20,before()));
  assert.equal(added.entries.length,2);assert.equal(added.entries[1].stations,9);
  // A section that moved is recorded even when every total stays the same.
  const moved=before().map(p=>p.title==='音楽'?page(4,'音楽'):p.title==='余白'?page(8,'余白','歴史'):p);
  const swapped=railSummary(moved,20,before());
  assert.equal(JSON.stringify([swapped.stations,swapped.sections]),JSON.stringify([first.stations,first.sections]));
  assert.equal(appendRailHistory(history,swapped).entries.length,2);
  assert.throws(()=>appendRailHistory(history,railSummary(grown,10,before())),/advance in time/);
  assert.throws(()=>appendRailHistory({entries:[]},first),/Invalid rail history/);
});

test('the recorded history ends at the published rail index',()=>{
  const history=JSON.parse(readFileSync(new URL('../editorial/railway-history.json',import.meta.url),'utf8'));
  const rail=JSON.parse(readFileSync(new URL('../data/railway.json',import.meta.url),'utf8'));
  const {asOf,change,...last}=history.entries.at(-1),{asOf:_,change:__,...now}=railSummary(rail,0);
  assert.deepEqual(last,now);
});
