import test from 'node:test';
import assert from 'node:assert/strict';
import {foamModel,norm,radiusOf,massOf,countAt,summaryAt,headline,layout,createLayout,createMotion,closingSpeed,neighbourInTime,PHASES,SHARE,POOL,BURST} from '../apps/reader/src/experiences/foam/model.js';

const page=(id,title,created,chars)=>({id,title,created,updated:created,chars,lines:1});
// a ← b ← c are linked in a row; d and e are written in one burst and link to nothing; f links to a title nobody wrote.
const book={asOf:2000000,pages:[page('c','Gamma',1000900,2000),page('a','Alpha One',1000000,100),page('b','beta',1000300,800),page('d','Delta',1200000,10),page('e','Epsilon',1200100,10),page('f','Zeta',1300000,0)]};
const railway=[{id:'a',title:'Alpha One',links:[]},{id:'b',title:'beta',links:['alpha_one','Beta']},{id:'c',title:'Gamma',links:['BETA','alpha one','Beta']},{id:'d',title:'Delta',links:[]},{id:'e',title:'Epsilon',links:[]},{id:'f',title:'Zeta',links:['Nobody wrote this']},{id:'gone',title:'Gone',links:['Alpha One']}];

test('titles are compared the way Cosense compares them',()=>{
  assert.equal(norm('Alpha One'),norm('alpha_one'));assert.equal(norm(' A　B\t'),'ab');assert.notEqual(norm('Alpha'),norm('Alpha One'));
});

test('a page is a bubble and a link is one film, whichever way and however often it is written',()=>{
  const m=foamModel(railway,book);
  assert.deepEqual(m.pages.map(p=>p.id),['a','b','c','d','e','f']);
  assert.deepEqual(m.edges,[[0,1],[0,2],[1,2]]);
  assert.equal(m.linked,3);assert.equal(m.lumps,1);assert.deepEqual([...m.size],[3]);assert.deepEqual([...m.comp],[0,0,0,-1,-1,-1]);
  // A bubble goes toward the oldest page it links with that was already there.
  assert.deepEqual([...m.anchor],[-1,0,0,-1,-1,-1]);
  // Size is the page's length and nothing else: longer is larger, by its cube root.
  assert.ok(m.r[2]>m.r[1]&&m.r[1]>m.r[0]&&m.r[0]>m.r[5]);
  assert.ok(Math.abs(radiusOf(1000)-(.9+4.2))<1e-9);assert.equal(massOf(.1),.4);assert.equal(massOf(100),8);
  // The clock of the playing never goes back, and ends at one.
  for(let i=1;i<m.n;i++)assert.ok(m.u[i]>m.u[i-1]);assert.equal(m.u[m.n-1],1);
  assert.deepEqual(foamModel([],{pages:[]}).n,0);
});

test('what is said is counted from the pages made so far',()=>{
  const m=foamModel(railway,book);
  assert.equal(countAt(m,-1),0);assert.equal(countAt(m,m.u[1]),2);assert.equal(countAt(m,1),6);
  assert.deepEqual(summaryAt(m,m.u[1]),{count:2,films:1,sharing:2,day:'1970-01-12'});
  assert.equal(headline(m),'6ページ · 膜を分けあう 3 · 膜 3');
  assert.match(headline(m,m.u[1]),/^2ページ · 膜を分けあう 2 · 膜 1 · 01\/12 まで$/);
  assert.equal(headline(foamModel([],{pages:[]})),'まだページがありません。');
  assert.equal(m.days.at(-1).u,1);assert.equal(m.days.at(-1).count,6);
  assert.equal(neighbourInTime(m,-1,1,6),0);assert.equal(neighbourInTime(m,0,-1,6),0);assert.equal(neighbourInTime(m,5,1,6),5);assert.equal(neighbourInTime(m,2,1,6),3);
});

test('the resting places: films are shared, strangers stand apart, a burst rises at one place',()=>{
  const m=foamModel(railway,book),pos=layout(m),again=layout(m);
  assert.deepEqual([...pos],[...again],'the same pages give the same foam');
  const dist=(a,b)=>Math.hypot(pos[a*3]-pos[b*3],pos[a*3+1]-pos[b*3+1],pos[a*3+2]-pos[b*3+2]);
  for(const [a,b] of m.edges){const ratio=dist(a,b)/(m.r[a]+m.r[b]);assert.ok(ratio<1&&ratio>.5,'a film is shared: '+ratio)}
  for(let a=0;a<m.n;a++)for(let b=a+1;b<m.n;b++)if(!m.edges.some(([x,y])=>x===a&&y===b))assert.ok(dist(a,b)>=(m.r[a]+m.r[b])*.98,'strangers do not overlap');
  // d and e were written within BURST of each other.
  assert.ok(book.pages[4].created-book.pages[3].created<=BURST);assert.ok(dist(3,4)<12);
  for(let i=0;i<m.n;i++){assert.ok(Math.hypot(pos[i*3],pos[i*3+1]/.8)<=POOL+20);assert.ok(pos[i*3+2]>=.12*m.r[i]-1e-4)}
  // A page that links to nothing lies on the water.
  for(const i of [3,4,5])assert.ok(Math.abs(pos[i*3+2]-.12*m.r[i])<1e-4);
  // The work can be done in parts.
  const parts=createLayout(m);let turns=0;while(!parts.step(50))turns++;assert.ok(turns>=12);assert.deepEqual([...parts.pos],[...pos]);
});

test('closing in: it creeps, hurries as it nears, and waits before the film breaks',()=>{
  const sum=6,far=closingSpeed(20,sum,5,20),near=closingSpeed(2,sum,5,20),start=closingSpeed(20,sum,.1,20),drain=closingSpeed(.5,sum,5,20);
  assert.ok(near>far*2,'faster near than far');assert.ok(start<far*.1,'it does not start at once');
  assert.equal(drain,.1*sum);assert.ok(drain<near/10,'the last gap closes slowly');
});

test('played, every page rises in the order made and comes to the place it rests',()=>{
  const m=foamModel(railway,book),rest=layout(m),motion=createMotion(m,rest);
  assert.equal(motion.born,6);assert.ok(motion.still());assert.deepEqual([...motion.joined],[1,1,1]);
  motion.jump(-1);assert.equal(motion.born,0);assert.deepEqual([...motion.shown],[0,0,0,0,0,0]);assert.deepEqual([...motion.joined],[0,0,0]);
  // The first two pages: the second swells flat, is let go, closes in, and the film becomes one.
  const seen=[];let u=m.u[1],time=0,films=0,least=Infinity,most=0;
  const gap=()=>Math.hypot(motion.at[3]-motion.at[0],motion.at[4]-motion.at[1],motion.at[5]-motion.at[2])/(m.r[0]+m.r[1]);
  for(let f=0;f<60*30&&(f<10||!motion.still());f++){
   const result=motion.advance(u,1/60,time+=1/60);films+=result.events.length;
   if(!seen.includes(motion.phase[1]))seen.push(motion.phase[1]);
   least=Math.min(least,gap());most=Math.max(most,motion.rz[1]/m.r[1]);
  }
  assert.deepEqual(seen,[PHASES.WAITING,PHASES.NEARING,PHASES.DRAINING,PHASES.JOINED,PHASES.REST]);
  assert.equal(films,1);assert.deepEqual([...motion.joined],[1,0,0]);assert.ok(motion.still());
  assert.ok(Math.abs(gap()*(m.r[0]+m.r[1])-Math.hypot(rest[3]-rest[0],rest[4]-rest[1],rest[5]-rest[2]))<1e-3,'it rests where the layout put it');
  assert.ok(most>1.02,'let go, it swells a little past its size');
  assert.equal(motion.rx[1],m.r[1]);assert.ok(Math.abs(motion.milk[1]-.035)<.01);
  // The rest of the record, then nothing moves and everything stands where it rests.
  for(let f=0;f<60*60&&(f<10||!motion.still());f++)motion.advance(1,1/60,time+=1/60);
  assert.ok(motion.still());assert.equal(motion.born,6);assert.deepEqual([...motion.joined],[1,1,1]);
  for(let i=0;i<m.n*3;i++)assert.ok(Math.abs(motion.at[i]-rest[i])<1e-3);
  // Moving the time lays the foam at rest.
  motion.jump(m.u[2]);assert.deepEqual([...motion.shown],[1,1,1,0,0,0]);assert.ok(motion.still());
  assert.ok(SHARE<1);
});
