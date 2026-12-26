import test from 'node:test';
import assert from 'node:assert/strict';
import {DIVE_SPEC as S,mulberry,diveArticles,chooseTitles,batches,fitCount,wrapText,readEnds,releaseAt,riseSpeed,createWaves,focusAt,
  depthAt,exposureAt,zenithAt,veilAt,pitchFor,velocityAt,recede,relativeLuminance,contrastRatio,WAVE_COUNT,WEED,createTuft,stepBlade,swellAt,faceAt,leafWidth} from '../apps/reader/src/experiences/dive/model.js';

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
test('a leaf stands in quiet water, leans with a push from root to tip, and comes back',()=>{
  const [blade]=createTuft(mulberry(3),{x:100,y:900,leaves:1,length:700,width:12,spread:.1,curl:0}),quiet=(x,y,o)=>{o[0]=0;o[1]=0;return o},push=(x,y,o)=>{o[0]=40;o[1]=0;return o};
  for(let i=0;i<900;i++)stepBlade(blade,quiet,1/60);
  assert.ok(Math.abs(blade.th.at(-1))<.12,'air in the leaf holds it up');assert.ok(Math.abs(blade.xs[0]-blade.x)<1e-3);assert.equal(blade.ys[0],900);
  for(let i=0;i<30;i++)stepBlade(blade,push,1/60);
  const early=[...blade.th];for(let i=0;i<600;i++)stepBlade(blade,push,1/60);
  assert.ok(blade.th.at(-1)>early.at(-1)&&blade.th.at(-1)>.25&&blade.th.at(-1)<1.5);assert.ok(blade.th.at(-1)>blade.th[1],'the tip gives way more than the root');assert.ok(blade.xs.at(-1)>blade.x);
  for(let i=0;i<1200;i++)stepBlade(blade,quiet,1/60);assert.ok(Math.abs(blade.th.at(-1))<.12);
  const wild=(x,y,o)=>{o[0]=900*Math.sin(y*.05);o[1]=-600;return o};for(let i=0;i<200;i++)stepBlade(blade,wild,.05);
  assert.ok([...blade.th].every(Number.isFinite));
});
test('a leaf keeps the arc it grew with, and the leaves of one tuft differ',()=>{
  const tuft=createTuft(mulberry(9),{x:0,y:0,leaves:8,length:800,width:8,spread:.3}),quiet=(x,y,o)=>{o[0]=0;o[1]=0;return o};
  for(let i=0;i<900;i++)for(const b of tuft)stepBlade(b,quiet,1/60);
  assert.ok(tuft.some(b=>Math.abs(b.th.at(-1)-b.th[0])>.2),'not a stake');
  assert.ok(new Set(tuft.map(b=>b.th.at(-1).toFixed(2))).size>4);
  assert.equal(leafWidth(1),0);assert.ok(leafWidth(.5)>leafWidth(0)&&leafWidth(.5)>.8&&leafWidth(.97)>.25,'one width, then a blunt round tip');
});
test('the lake drifts and pushes neighbours one after another, harder away from the bed, and a leaf shows both faces',()=>{
  const at=(x,t)=>swellAt(x,t,1000,.5),P=WEED.swell.period;let sum=0,lo=1e9,hi=-1e9;
  for(let i=0;i<400;i++){const v=at(0,i/400*P*20);sum+=v;lo=Math.min(lo,v);hi=Math.max(hi,v)}
  assert.ok(sum>0&&hi-lo>WEED.swell.speed);
  assert.ok(Math.abs(swellAt(100,1,1000,1))>Math.abs(swellAt(100,1,1000,0)));assert.notEqual(at(0,1),at(300,1));
  const [blade]=createTuft(mulberry(5),{x:0,y:0,leaves:1,length:400,width:10,spread:.2}),faces=Array.from({length:40},(_,i)=>faceAt(blade,i/40,0));
  assert.ok(faces.every(f=>f>=-1&&f<=1));assert.ok(Math.max(...faces)-Math.min(...faces)>.3);
});
