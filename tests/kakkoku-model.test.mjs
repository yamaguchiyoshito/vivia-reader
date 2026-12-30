import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {kakkokuModel,KAKKOKU_SPEC,beats,level,tempo,shard,motion,pose,sheetLine,headline,hash01} from '../apps/reader/src/experiences/kakkoku/model.js';

const DAY=86400,T0=1_800_000_000-1_800_000_000%DAY;
const page=(id,title,madeDay,days=[[0,3]],chars=200)=>({id,title,created:T0+madeDay*DAY+3600,updated:T0+madeDay*DAY+3600,chars,lines:3,words:'',days});
function small(){
  const book={asOf:T0+30*DAY,pages:[
    page('a','Alpha',0),                         // written once: no interval
    page('b','Beta',0,[[0,3],[10,1],[20,1]]),    // moved every ten days, ten days ago
    page('c','Gamma',2),                         // linked on day 28
    page('d','Delta',28),
    page('e','Epsilon',1)]};                     // opened twice within hours, long ago
  const railway=[{id:'d',title:'Delta',links:['gamma','Nowhere']},{id:'a',title:'Alpha',links:[]}];
  const history=[{end:new Date((T0+1*DAY+5*3600)*1000).toISOString(),changes:[{id:'e',delta:2}]},
    {end:new Date((T0+1*DAY+5.5*3600)*1000).toISOString(),changes:[{id:'e',delta:1},{id:'a',delta:0}]},
    {end:new Date((T0+1*DAY+9*3600)*1000).toISOString(),changes:[{id:'e',delta:1},{id:'zz',delta:1}]}];
  return kakkokuModel({book,railway,history});
}

test('a page has an interval only when it was moved more than once',()=>{
  const m=small(),[a,b,c,d,e]=m.pages;
  assert.equal(a.period,null);assert.equal(a.moments.length,1);assert.equal(d.period,null);
  assert.equal(b.moments.length,3);assert.ok(Math.abs(b.period-10.21)<.05);assert.ok(Math.abs(b.rest-9.5)<.01);
  // A link counts at the making of the page that links; titles compare without case, spaces, underscores.
  assert.deepEqual(c.moments.map(x=>x.kind),['made','linked']);assert.equal(c.moments[1].from,'Delta');assert.equal(c.moments[1].t,T0+28*DAY+3600);
  // Moments within an hour are one; a change of zero and an unknown page are nothing.
  assert.deepEqual(e.moments.map(x=>x.kind),['made','opened','opened']);
  assert.equal(m.once,2);
});

test('the same age is a different state: awake inside its interval, dark after two of them',()=>{
  const m=small(),[,b,c,,e]=m.pages;
  assert.ok(b.turn<1&&c.turn<1);assert.ok(e.turn>KAKKOKU_SPEC.asleep);
  assert.deepEqual(m.lit.map(x=>x.id),['c','b']);assert.equal(m.within,2);assert.equal(m.slept,1);
  assert.equal(headline(m),'2 のページが、それぞれの周期のなかにいる');
  // The longest interval stands near; nothing dark has a layer.
  assert.equal(m.lit[0].layer,0);assert.equal(e.layer,-1);
});

test('without the history of openings the record still gives intervals',()=>{
  const book={asOf:T0+30*DAY,pages:[page('b','Beta',0,[[0,3],[10,1]])]};
  const m=kakkokuModel({book,railway:[],history:null});
  assert.equal(m.pages[0].moments.length,2);assert.equal(m.lit.length,1);
});

test('the breath is the page\'s own intervals, and starts where the record stands',()=>{
  const b=small().pages[1],cycle=beats(b);
  assert.equal(cycle.length,2);assert.ok(cycle.every(x=>x>=KAKKOKU_SPEC.shortest));
  assert.ok(Math.abs(cycle[0]-(10*DAY+43200-3600)/DAY*KAKKOKU_SPEC.day)<1e-9);
  for(let t=0;t<60;t+=.37){const v=level(b,t,cycle);assert.ok(v>0&&v<=1)}
  // It repeats with the sum of its intervals and is not flat.
  const total=cycle[0]+cycle[1];assert.ok(Math.abs(level(b,3)-level(b,3+total))<1e-9);
  const seen=Array.from({length:80},(_,k)=>level(b,k*total/80));assert.ok(Math.max(...seen)-Math.min(...seen)>.3);
  // A page past its interval is dimmer than one inside it at their brightest.
  const late={...b,rest:b.period*1.6,turn:1.6};
  assert.ok(Math.max(...Array.from({length:80},(_,k)=>level(late,k*total/80)))<Math.max(...seen));
});

test('a short interval turns fast, within bounds; shapes and poses are the same every time',()=>{
  const m=small(),[,b,c]=m.pages;
  assert.ok(tempo(c)<tempo(b));
  assert.ok(Math.abs(tempo({period:.01})-2*Math.PI/2.4)<1e-9);assert.ok(Math.abs(tempo({period:400})-2*Math.PI/36)<1e-9);
  const s=shard(b);assert.deepEqual(s,shard(b));assert.ok(s.length>=40&&s.length%8===0);assert.ok(s.every(Number.isFinite));
  const move=motion(b),p=pose(move,12.5),q=pose(motion(b),12.5);
  assert.deepEqual(p,q);
  for(let t=0;t<40;t+=1.3){
    const x=pose(move,t);
    assert.ok(Math.abs(x.dx)<=1&&Math.abs(x.dy)<=.8+1e-9&&Math.abs(x.z)<=1);assert.ok(x.facing>=.4&&x.facing<=1+1e-9);
    // The two columns of a rotation stay unit length in three dimensions, so no corner leaves its radius.
    assert.ok(x.xx*x.xx+x.yx*x.yx<=1+1e-9&&x.xy*x.xy+x.yy*x.yy<=1+1e-9);
  }
  assert.notDeepEqual(pose(move,0),pose(move,3));
  assert.ok(hash01('a')>=0&&hash01('a')<1&&hash01('a')!==hash01('b'));
});

test('the sheet says the interval, where it stands, and what moved it last',()=>{
  const [a,b,c,,e]=small().pages;
  assert.match(sheetLine(a),/^書いたきり、動いていない · \d+月\d+日 書いた$/);
  assert.match(sheetLine(b),/^およそ 10日ごと · いまは周期の終わり · \d+月\d+日 書き直した$/);
  assert.match(sheetLine(c),/^およそ 26日ごと · いまは周期のはじめ · \d+月\d+日 「Delta」からつながった$/);
  assert.match(sheetLine(e),/^眠っている · およそ 4時間ごとだった · 最後は \d+月\d+日 開かれた$/);
});

test('the reader\'s own record: most pages are dark, and the lit ones are in three layers',()=>{
  const json=name=>JSON.parse(readFileSync(new URL('../'+name,import.meta.url),'utf8'));
  const m=kakkokuModel({book:json('data/record-book.json'),railway:json('data/railway.json'),history:json('analytics/history.json')});
  assert.equal(m.pages.length,m.once+m.slept+m.lit.length);
  assert.ok(m.lit.length>0&&m.lit.length<m.pages.length/2,'the dark is kept');
  assert.ok(m.within>0&&m.within<=m.lit.length);
  const layers=[0,1,2].map(k=>m.lit.filter(x=>x.layer===k).length);
  assert.ok(layers[0]>=1&&layers[0]<=Math.ceil(m.lit.length*.06)&&layers[1]>0&&layers[2]>0);
  assert.ok(Math.min(...m.lit.filter(x=>x.layer===0).map(x=>x.period))>=Math.max(...m.lit.filter(x=>x.layer===2).map(x=>x.period)));
  for(const x of m.lit){assert.ok(x.turn<=KAKKOKU_SPEC.asleep);assert.ok(beats(x).length===x.moments.length-1)}
});
