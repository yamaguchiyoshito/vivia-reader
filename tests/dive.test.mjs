import test from 'node:test';
import assert from 'node:assert/strict';
import {DIVE_SPEC as S,mulberry,diveArticles,chooseTitles,batches,fitCount,wrapText,readEnds,releaseAt,riseSpeed,createWaves,focusAt,
  depthAt,exposureAt,zenithAt,veilAt,pitchFor,velocityAt,recede,relativeLuminance,contrastRatio,WAVE_COUNT} from '../apps/reader/src/experiences/dive/model.js';

const library={pages:[{id:'a',title:'深い'},{id:'b',title:'浅い'}],seeds:[
  ...[5,1,3,2,4,6,7].map(line=>({articleId:'a',text:'文'+line,line})),{articleId:'a',text:'文3',line:9},
  {articleId:'b',text:'一文だけ',line:1},{articleId:'missing',text:'題名のない記事',line:1}]};

test('only articles with enough sentences can be fallen into, in the order they were written',()=>{
  const articles=diveArticles(library,6);
  assert.deepEqual(articles.map(a=>a.id),['a']);
  assert.deepEqual(articles[0].sentences,['文1','文2','文3','文4','文5','文6','文7']);
  assert.equal(articles[0].title,'深い');
});
test('titles are offered without repeats and avoid the ones just visited when they can',()=>{
  const articles=Array.from({length:12},(_,i)=>({id:'p'+i,title:'t'+i,sentences:[]})),picks=chooseTitles(articles,mulberry(3),5,new Set(['p0','p1']));
  assert.equal(new Set(picks.map(p=>p.id)).size,5);assert.ok(picks.every(p=>p.id!=='p0'&&p.id!=='p1'));
  assert.equal(chooseTitles(articles.slice(0,3),mulberry(3),5).length,3);
});
test('a thin last batch joins the one before; sentences fit the room they are given',()=>{
  assert.deepEqual(batches([1,2,3,4,5,6,7,8],3).map(b=>b.length),[3,5]);
  assert.deepEqual(batches([1,2,3,4,5,6],3).map(b=>b.length),[3,3]);
  assert.equal(fitCount([1,2,1,3],30,20,270,9),4);
  assert.equal(fitCount([1,2,1,3],30,20,200,9),3);
  assert.equal(fitCount([9],30,20,100,9),1);
  assert.equal(fitCount([1,1,1,1],30,20,1000,2),2);
});
test('lines break at the width and keep closing punctuation on the line it closes',()=>{
  const measure=s=>[...s].length*10;
  assert.deepEqual(wrapText('あいうえお、かきくけこ。',measure,50),['あいうえお、','かきくけこ。']);
  assert.deepEqual(wrapText('短い',measure,50),['短い']);
});
test('each sentence is left for its reading time, then light strokes let go before heavy ones',()=>{
  const ends=readEnds([16,8],S.letter.formed);
  assert.ok(Math.abs(ends[0]-(S.letter.formed+16/S.letter.readCps+S.letter.readPad))<1e-9);assert.ok(ends[1]>ends[0]);
  assert.ok(releaseAt(ends[0],0,.5)>ends[0]);
  assert.ok(releaseAt(ends[0],1,.5)>releaseAt(ends[0],.1,.5));
  assert.ok(riseSpeed(0)>riseSpeed(1));
});
test('the surface is the same table for the shader and the model, and its focusing stays bounded',()=>{
  const a=createWaves(),b=createWaves();
  assert.equal(a.table.length,WAVE_COUNT*4);assert.deepEqual([...a.table],[...b.table]);
  assert.ok(Math.abs(Math.hypot(...a.sunWater)-1)<1e-9);assert.ok(a.sunWater[1]<0&&a.sunAir[1]>0);
  for(let i=0;i<200;i++){const f=focusAt(a,i*.37-20,i*.11,.2+i*.02,i*.3);assert.ok(f>0&&f<=6)}
});
test('the eye sinks, the light draws away and dims, and the clouded water clears',()=>{
  assert.ok(depthAt(0)<depthAt(2)&&depthAt(2)<depthAt(20));
  assert.ok(zenithAt(0)>zenithAt(10));assert.ok(zenithAt(60)<0,'the point overhead leaves the frame');
  assert.equal(veilAt(0),1);assert.equal(veilAt(5),0);
  assert.ok(exposureAt(30)>0);
  const tanV=Math.tan(40*Math.PI/180);assert.ok(Math.abs(pitchFor(.5,tanV)-Math.PI/2)<1e-9);assert.ok(pitchFor(.1,tanV)<Math.PI/2);
});
test('nothing flows through the surface, and a vortex fades',()=>{
  const out=[0,0,0],vortices=[{x:100,y:180,g:2e5,born:0,rc0:20},{x:260,y:240,g:-1e5,born:0,rc0:20}];
  velocityAt(vortices,170,100,.5,100,out);assert.ok(Math.abs(out[1])<1e-6);
  const early=Math.hypot(...velocityAt(vortices,170,200,.5,100,[0,0,0]).slice(0,2)),late=Math.hypot(...velocityAt(vortices,170,200,6,100,[0,0,0]).slice(0,2));
  assert.ok(late<early*.1);
});
test('what has not let go stays where it is read; what rises grows smaller and nears the light',()=>{
  assert.deepEqual(recede(300,400,0,1000,800,80,-100),[300,400,1]);
  const far=recede(300,200,1,1000,800,80,-100);
  assert.ok(far[2]<1&&far[0]>300&&far[1]<200);
});
test('contrast follows WCAG',()=>{
  assert.ok(Math.abs(contrastRatio(relativeLuminance(255,255,255),relativeLuminance(0,0,0))-21)<1e-9);
  assert.ok(contrastRatio(relativeLuminance(246,249,243),relativeLuminance(40,70,58))>4.5);
});
