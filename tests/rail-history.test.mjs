import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {chronicle,describe,momentLabel,HISTORY_WINDOW,LIST_LIMIT} from '../apps/reader/src/experiences/rail/history.js';

const none={opened:[],closed:[],founded:[],merged:[],split:[],dissolved:[]};
const history=()=>({schemaVersion:1,entries:[
  {asOf:1797721147,stations:10,connected:5,sections:3,networks:[['時間',3,2],['音楽',2,1]],change:null},
  {asOf:1797722024,stations:12,connected:8,sections:6,networks:[['時間',6,5],['余白',2,1]],
    change:{...none,opened:[['体験','歴史'],['余韻','余白']],founded:['余白'],merged:[{into:'時間',from:['音楽','時間']}]}},
  {asOf:1797808424,stations:13,connected:8,sections:6,networks:[['時間',6,5],['余白',2,1]],change:none}]});

test('records are listed newest first with their change from the record before',()=>{
  const {total,records}=chronicle(history());
  assert.equal(total,3);assert.deepEqual(records.map(r=>r.asOf),[1797808424,1797722024,1797721147]);
  assert.deepEqual(records[1].delta,{stations:2,sections:3,networks:0});
  assert.deepEqual([records[1].singles,records[1].networks,records[1].largest],[4,2,{name:'時間',stations:6}]);
  assert.deepEqual(records[1].lines,[['開通した区間',['体験 — 歴史','余韻 — 余白']],['つながった路線網',['音楽 と 時間 → 時間']],
    ['新しい路線網',['余白']],['駅の数が変わった路線網',['時間（3駅 → 6駅）']]]);
  // Stations alone changed: nothing to list, and the first record has nothing to compare with.
  assert.deepEqual([records[0].lines,records[0].compared,records[0].delta.stations],[[],true,1]);
  assert.deepEqual([records[2].lines,records[2].compared,records[2].delta],[[],false,null]);
});

test('every kind of change has its sentence; long lists are cut with a count',()=>{
  const all={opened:[['a','b']],closed:[['c','d']],merged:[{into:'x',from:['x','y']}],split:[{from:'p',into:['p','q']}],founded:['n'],dissolved:['m']};
  assert.deepEqual(describe(all).map(([label,items])=>label+'：'+items.join('|')),['開通した区間：a — b','なくなった区間：c — d','つながった路線網：x と y → x',
    '分かれた路線網：p → p と q','新しい路線網：n','なくなった路線網：m']);
  const many={...none,opened:Array.from({length:LIST_LIMIT+3},(_,i)=>['a'+i,'b'+i])};
  assert.deepEqual(describe(many)[0][1].slice(-2),['a11 — b11','ほか3区間']);assert.equal(describe(many)[0][1].length,LIST_LIMIT+1);
  assert.deepEqual(describe(null),[]);assert.deepEqual(describe(none),[]);
});

test('only the latest records are shown; malformed history is refused',()=>{
  const long={schemaVersion:1,entries:Array.from({length:HISTORY_WINDOW+5},(_,i)=>({asOf:i+1,stations:i+2,connected:2,sections:1,networks:[['a',2,1]],change:none}))};
  const model=chronicle(long);
  assert.equal(model.total,HISTORY_WINDOW+5);assert.equal(model.records.length,HISTORY_WINDOW);
  assert.equal(model.records[0].asOf,HISTORY_WINDOW+5);assert.equal(model.records.at(-1).delta.stations,1);
  assert.throws(()=>chronicle({entries:[]}),/Invalid rail history/);
  assert.deepEqual(chronicle({schemaVersion:1,entries:[]}),{total:0,records:[]});
  assert.match(momentLabel(1797722024),/^2026年12月20日 \d\d:\d\d$/);
});

test('the recorded public history is accepted',()=>{
  const model=chronicle(JSON.parse(readFileSync(new URL('../editorial/railway-history.json',import.meta.url),'utf8')));
  assert.ok(model.records.length>=2);
  assert.ok(model.records.every(r=>r.stations>=r.connected&&r.largest&&r.lines.every(([label,items])=>label&&items.length&&items.every(Boolean))));
});
