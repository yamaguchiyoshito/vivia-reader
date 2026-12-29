import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {surfaceModel,gridFor,toneAt,TONE,poured,pagesMade,writtenAt,pageAt,createSea,createRun,pitches,NOTES,shapeOf,rootAt,beatAt,BAR,BUSY,LINE,SAID,SILENCE,ROOTS,POUR,LONE,PUSH} from '../apps/reader/src/experiences/zenji/model.js';

const page=(id,created,chars,lines,days,title='題名')=>({id,title,created,updated:created,chars,lines,words:'',days});
const book={schemaVersion:1,asOf:2000000,source:{kind:'cosense',project:'x'},words:[],pages:[
  page('b',1000200,300,10,[[0,10]]),page('a',1000000,100,5,[[0,4],[2,1]]),page('empty',1000100,0,1,[[0,1]]),page('c',1100000,50,2,[[0,2]],'とても長い題名とても長い題名とても長い題名とても長い題名とても長い題名とても長い題名とても長い題名')]};

test('pages stand in the order they were made, one pixel a character',()=>{
  const m=surfaceModel(book);
  assert.deepEqual(m.pages.map(p=>p.id),['a','b','c']);assert.equal(m.total,450);assert.deepEqual([...m.start],[0,100,400,450]);
  assert.equal(m.first,1000000);assert.equal(m.last,1100000);assert.equal(m.days,3);assert.equal(m.laterPages,1);
  assert.equal(pageAt(m,0),0);assert.equal(pageAt(m,99),0);assert.equal(pageAt(m,100),1);assert.equal(pageAt(m,449),2);assert.equal(pageAt(m,450),-1);assert.equal(pageAt(m,-1),-1);
});

test('a character is its title, its body, or a line of a later day',()=>{
  const m=surfaceModel(book),a=m.pages[0],c=m.pages[2];
  assert.equal(a.head,2);assert.equal(a.later,20);
  assert.equal(toneAt(a,0),TONE.title);assert.equal(toneAt(a,2),TONE.body);assert.equal(toneAt(a,79),TONE.body);assert.equal(toneAt(a,80),TONE.later);
  // A title is never longer than its page.
  assert.equal(surfaceModel({...book,pages:[page('s',1,3,1,[[0,1]],'長い題名')]}).pages[0].head,3);
  assert.equal(c.head,49);assert.equal(toneAt(c,48),TONE.title);assert.equal(toneAt(c,49),TONE.body);
});

test('the surface holds every character in the proportions of the stage',()=>{
  for(const [total,w,h] of [[1281942,1296,640],[1281942,386,500],[450,800,400]]){
    const g=gridFor(total,w,h);
    assert.ok(g.cols*g.rows>=total);assert.ok(g.cols*(g.rows-1)<total);assert.ok(Math.abs(g.rows*g.scale-h)<=Math.max(g.scale*2,h*.02),'fills the stage');
  }
});

test('a page comes out fast and settles: all of it after the pour, none before',()=>{
  const m=surfaceModel(book),a=m.pages[0],speed=1500;
  assert.equal(poured(a,a.created,speed),0);assert.equal(poured(a,a.created+POUR*speed,speed),100);
  const half=poured(a,a.created+POUR*speed/2,speed);assert.ok(half>80&&half<100,'most of it is out by half the time');
  let last=0;for(let t=0;t<=POUR*speed;t+=10){const n=poured(a,a.created+t,speed);assert.ok(n>=last);last=n}
  assert.equal(pagesMade(m,999999),0);assert.equal(pagesMade(m,1000000),1);assert.equal(pagesMade(m,1000200),2);assert.equal(pagesMade(m,3e6),3);
  assert.equal(writtenAt(m,999999,speed),0);assert.equal(writtenAt(m,3e6,speed),450);assert.equal(writtenAt(m,1000200+POUR*speed,speed),400);
  // At rest (a speed of almost nothing) everything made is out.
  assert.equal(writtenAt(m,1000201,1e-9),400);
});

test('one strike makes one slow swell that travels and dies; many keep the edge moving',()=>{
  const sea=createSea(360,{speed:75,spread:9,decay:3});
  assert.ok(sea.still());
  sea.strike(180);let peak=0,far=0,when=0;
  for(let i=0;i<240;i++){sea.step(1/60);const here=Math.abs(sea.h[180]);if(here>peak){peak=here;when=i/60}far=Math.max(far,Math.abs(sea.h[300]))}
  assert.ok(Math.abs(peak-LONE)<.15,'a lone strike peaks near LONE: '+peak);
  assert.ok(when>=PUSH*.5&&when<1.2,'it rises over the push, not at once: '+when);
  assert.ok(far>.05,'the swell reaches along the edge');
  for(let i=0;i<60*14;i++)sea.step(1/60);
  assert.ok(sea.still(),'it comes to rest');
  // Nothing moves faster than a few heights a second: no shake.
  const fast=createSea(360,{speed:75,spread:9,decay:3});fast.strike(100);let most=0,before=0;
  for(let i=0;i<180;i++){fast.step(1/60);most=Math.max(most,Math.abs(fast.h[100]-before)*60);before=fast.h[100]}
  assert.ok(most<LONE*8,'slow: '+most);
  for(const h of fast.h)assert.ok(Number.isFinite(h));
  // A long frame does not break it.
  const slow=createSea(360,{speed:75,spread:9,decay:3});slow.strike(10);for(let i=0;i<100;i++)slow.step(.05);
  for(const h of slow.h)assert.ok(Number.isFinite(h)&&Math.abs(h)<5);
});

test('strikes that run together sound softer each, and the held tone swells',()=>{
  const run=createRun();
  assert.equal(run.strike(),.5);assert.equal(run.held(),0);
  for(let i=0;i<50;i++)run.add();
  assert.ok(run.strike()<.05);assert.ok(run.held()>.99);
  for(let i=0;i<600;i++)run.step(1/60);
  assert.ok(run.strike()>.49);assert.ok(run.held()<.01);
});

test('a longer page sounds lower, and no two notes are close enough to sound rough together',()=>{
  const m=surfaceModel(book),pitch=pitches(m);
  assert.ok(pitch(300)<pitch(50));assert.equal(pitch(1e9),220);assert.equal(pitch(0),NOTES[NOTES.length-1]);
  for(const hz of NOTES){const steps=12*Math.log2(hz/220);assert.ok(Math.abs(steps-Math.round(steps))<1e-9);assert.equal(Math.round(steps)%5,0)}
  // Zwicker's critical bandwidth; the roughest pair is a quarter of it apart. Every pair of notes
  // is at least 0.45 of a band apart.
  const band=f=>25+75*(1+1.4*(f/1000)**2)**.69;
  for(let i=0;i<NOTES.length;i++)for(let j=i+1;j<NOTES.length;j++){const part=(NOTES[j]-NOTES[i])/band((NOTES[i]+NOTES[j])/2);assert.ok(part>=.45,NOTES[i]+' and '+NOTES[j]+': '+part.toFixed(2))}
  assert.ok(NOTES[NOTES.length-1]<1000);
});

test('the stored record book lays the whole surface',()=>{
  const m=surfaceModel(JSON.parse(readFileSync(new URL('../data/record-book.json',import.meta.url),'utf8')));
  assert.ok(m.pages.length>1000);assert.equal(m.total,m.pages.reduce((n,p)=>n+p.chars,0));assert.ok(m.days>=2);
  assert.equal(writtenAt(m,m.last+1,1e-9),m.total);
});

test('a note carries the line length, the words, the silence before it and the later hand, each from its own column',()=>{
  const page={line:LINE[0],said:0,later:0};
  assert.deepEqual(shapeOf(page,10),{back:false,length:.4,thick:1,far:0});
  assert.ok(Math.abs(shapeOf({...page,line:LINE[1]*3},10).length-1.8)<1e-9);
  const mid=shapeOf({...page,line:Math.sqrt(LINE[0]*LINE[1])},10).length;assert.ok(mid>.4&&mid<1.8);
  assert.equal(shapeOf({...page,said:SAID[0]},10).thick,2);assert.equal(shapeOf({...page,said:SAID[1]},10).thick,3);
  assert.equal(shapeOf(page,SILENCE[0]).far,0);assert.equal(shapeOf(page,SILENCE[1]*5).far,1);
  const half=shapeOf(page,Math.sqrt(SILENCE[0]*SILENCE[1])).far;assert.ok(Math.abs(half-.5)<1e-9);
  assert.equal(shapeOf({...page,later:3},10).back,true);
  const m=surfaceModel(book);assert.ok(m.pages.every(one=>one.line>0&&Number.isInteger(one.said)));
});

test('the held tone takes its root from the quarter of the day in Japan, a fourth apart',()=>{
  const midnight=-9*3600;
  assert.deepEqual([0,6,12,18].map(hour=>rootAt(midnight+hour*3600)),ROOTS);
  assert.equal(rootAt(midnight+5.99*3600),ROOTS[0]);assert.equal(rootAt(midnight-1),ROOTS[3]);
});

test('the beat is the clock of the record: even in time, its place in the bar fixed, its colour the pages made',()=>{
  const m=surfaceModel(book),slot=900,at=m.pages[0].created;
  const one=beatAt(m,at,slot),next=beatAt(m,at+slot,slot);
  assert.equal(next.index,one.index+1);assert.equal(beatAt(m,at+slot-1e-6,slot).index>=one.index,true);
  assert.equal(one.weight,BAR[((one.index%4)+4)%4]);assert.ok(one.bright>0&&one.bright<=1);
  assert.equal(beatAt(m,m.first-10*86400,slot).bright,0);
  // On the hour in Japan the bar begins.
  assert.equal(beatAt(m,-9*3600,slot).weight,BAR[0]);
  assert.equal(beatAt({...m,made:Float64Array.from({length:BUSY*2},()=>5),pages:Array(BUSY*2).fill(0)},0,slot).bright,1);
});
