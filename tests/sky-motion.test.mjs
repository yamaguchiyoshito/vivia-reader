import test from 'node:test';
import assert from 'node:assert/strict';
import {SKY_MOTION,skyState,STILL_SKY,adaptationReach,adaptationSpan,speckVisibility,nightDepth,nightTint,observerEnd,factSegment,sequenceMs,createSkyClock} from '../apps/reader/src/experiences/sky/motion.js';

const close=(a,b,e=1e-9)=>Math.abs(a-b)<=e;
test('the environment stays inside its ranges and changes without jumps',()=>{
  const {twinkle,haze}=SKY_MOTION;
  let previous=skyState(0);
  for(let t=.25;t<=1800;t+=.25){
    const s=skyState(t);
    assert.equal(s.twinkle.length,4);
    for(let i=0;i<4;i++){
      assert.ok(s.twinkle[i]>=1-twinkle.amplitude-1e-9&&s.twinkle[i]<=1+twinkle.amplitude+1e-9);
      // One 250 ms step changes a group's light by well under one percent.
      assert.ok(Math.abs(s.twinkle[i]-previous.twinkle[i])<.004,'twinkle step at '+t);
    }
    assert.ok(s.haze.alpha>=haze.alpha.min&&s.haze.alpha<=haze.alpha.max);
    assert.ok(Math.abs(s.haze.alpha-previous.haze.alpha)<.004,'haze step at '+t);
    assert.ok(Math.abs(s.haze.x-previous.haze.x)<.01);
    assert.ok(s.reach>=previous.reach);
    previous=s;
  }
  assert.deepEqual(skyState(42),skyState(42));
  assert.deepEqual(skyState(-5),skyState(0));
  assert.deepEqual(skyState(NaN),skyState(0));
});
test('five seconds are hard to notice and three minutes are not',()=>{
  // VDS-MOT-105: these bound the numbers only; what is perceived is reviewed separately.
  for(let t=0;t<600;t+=1){
    const a=skyState(t),b=skyState(t+5);
    for(let i=0;i<4;i++)assert.ok(Math.abs(a.twinkle[i]-b.twinkle[i])<.05);
    assert.ok(Math.abs(a.haze.alpha-b.haze.alpha)<.06);
  }
  assert.ok(skyState(180).reach-skyState(0).reach>.6);
});
test('dark adaptation reveals dust only, in rank order, and ends with all of it',()=>{
  const {from,seconds}=SKY_MOTION.adaptation;
  assert.ok(close(adaptationReach(0),from));
  assert.ok(close(adaptationReach(seconds),1+adaptationSpan()));
  assert.ok(close(adaptationReach(seconds*10),1+adaptationSpan()));
  assert.equal(speckVisibility(.1,adaptationReach(0)),1);
  assert.equal(speckVisibility(.9,adaptationReach(0)),0);
  for(const rank of [0,.2,.5,.8,.999])assert.equal(speckVisibility(rank,adaptationReach(seconds)),1);
  assert.equal(speckVisibility(.999,STILL_SKY.reach),1);
  assert.deepEqual(STILL_SKY.twinkle,[1,1,1,1]);
  assert.equal(STILL_SKY.haze.alpha,0);
});
test('the night is deepest at one in the morning in Japan and only lightens the field slightly',()=>{
  const jst=(h,m=0)=>new Date(Date.UTC(2026,11,20,h-9,m));
  assert.ok(close(nightDepth(jst(1)),1));
  assert.ok(nightDepth(jst(19))<nightDepth(jst(22))&&nightDepth(jst(22))<nightDepth(jst(1)));
  assert.ok(close(nightDepth(jst(21)),nightDepth(jst(5)),1e-9));
  assert.equal(nightDepth(jst(12)),0);
  for(let h=0;h<24;h+=.5){const tint=nightTint(jst(Math.floor(h),h%1*60));assert.ok(tint>=0&&tint<=SKY_MOTION.depth.tintMax)}
  assert.ok(close(nightTint(jst(1)),0));
});
test('the observer line grows from the earlier star and ends exactly on the later one',()=>{
  const a={x:10,y:20},b={x:70,y:60};
  assert.deepEqual(observerEnd(a,b,0),a);
  assert.deepEqual(observerEnd(a,b,SKY_MOTION.line.observerMs),b);
  assert.deepEqual(observerEnd(a,b,5000),b);
  const mid=observerEnd(a,b,100);
  assert.ok(mid.x>a.x&&mid.x<b.x&&mid.y>a.y&&mid.y<b.y);
});
test('the catalog link waits for the observer line and is drawn in the stated direction',()=>{
  const a={x:10,y:20},b={x:70,y:60},{observerMs,factMs}=SKY_MOTION.line,end=observerMs+factMs,half=observerMs+factMs/3;
  for(const direction of ['forward','backward','both']){
    assert.equal(factSegment(a,b,direction,observerMs-1),null);
    assert.deepEqual(factSegment(a,b,direction,end),[a,b]);
    assert.equal(sequenceMs(direction),end);
  }
  assert.equal(sequenceMs(null),observerMs);
  const forward=factSegment(a,b,'forward',half),backward=factSegment(a,b,'backward',half),both=factSegment(a,b,'both',half);
  assert.deepEqual(forward[0],a);assert.ok(forward[1].x<b.x);
  assert.deepEqual(backward[1],b);assert.ok(backward[0].x>a.x);
  assert.ok(both[0].x>a.x&&both[1].x<b.x);
  assert.ok(close(both[0].x+both[1].x,a.x+b.x)&&close(both[0].y+both[1].y,a.y+b.y));
});
test('the sky clock counts visible time only and never jumps after a pause',()=>{
  const clock=createSkyClock();
  clock.tick(1000);clock.tick(1250);
  assert.ok(close(clock.seconds,.25));
  clock.pause();clock.tick(601250);
  assert.ok(close(clock.seconds,.25));
  clock.tick(601500);
  assert.ok(close(clock.seconds,.5));
});
import {meteorAt,meteorPath,meteorTrail} from '../apps/reader/src/experiences/sky/motion.js';
test('meteors are rare, irregular, never overlap and leave the first minute quiet',()=>{
  const m=SKY_MOTION.meteor;
  for(const seed of [1,77,4242,99999]){
    const seen=[];let last=-1;
    for(let t=0;t<7200;t+=.1){
      const now=meteorAt(t,seed);
      if(now&&now.index!==last){seen.push(now);last=now.index}
      if(now)assert.ok(now.progress>=0&&now.progress<1);
    }
    assert.ok(seen.length>=10&&seen.length<=30,'between about four and nine minutes apart: '+seen.length);
    assert.ok(seen[0].start>=m.initialQuietSeconds&&seen[0].start<=m.initialQuietSeconds+m.firstWithinSeconds);
    const gaps=seen.slice(1).map((s,i)=>s.start-(seen[i].start+seen[i].duration));
    for(const gap of gaps)assert.ok(gap>=m.intervalSeconds[0]-1e-9&&gap<=m.intervalSeconds[1]+1e-9);
    assert.ok(new Set(gaps.map(g=>Math.round(g))).size>gaps.length/2,'not periodic');
    for(const s of seen)assert.ok(s.duration>=m.durationSeconds[0]&&s.duration<=m.durationSeconds[1]);
  }
  assert.equal(meteorAt(0,1),null);assert.equal(meteorAt(NaN,1),null);
  const first=seed=>{for(let t=60;t<301;t+=.1){const now=meteorAt(t,seed);if(now)return now.start}};
  assert.notEqual(first(1),first(2),'another page load, another time');
});
test('a meteor path stays inside the field and clear of every article star, or is skipped',()=>{
  const m=SKY_MOTION.meteor,near=(p,a,b)=>{const dx=b.x-a.x,dy=b.y-a.y,u=Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.y-a.y)*dy)/(dx*dx+dy*dy)));return Math.hypot(p.x-a.x-u*dx,p.y-a.y-u*dy)};
  for(const [width,height] of [[1440,560],[390,420]]){
    const cols=width<610?4:6,rows=width<610?6:4;
    const stars=Array.from({length:18},(_,i)=>({x:(i%cols+.5)/cols*width,y:(Math.floor(i/cols)+.5)/rows*height}));
    let found=0;
    for(let index=0;index<60;index++){
      const compact=width<610,path=meteorPath(index,5,width,height,stars,compact);
      if(!path)continue;
      found++;
      for(const p of [path.from,path.to])assert.ok(p.x>=0&&p.x<=width&&p.y>=0&&p.y<=height);
      assert.ok(path.to.y>path.from.y,'descends');
      for(const star of stars)assert.ok(near(star,path.from,path.to)>=(compact?m.compactClearancePx:m.clearancePx));
      assert.deepEqual(meteorPath(index,5,width,height,stars,compact),path);
    }
    assert.ok(found>=20,'most occurrences find a path at '+width+': '+found);
  }
  const crowded=Array.from({length:400},(_,i)=>({x:i%20*20,y:Math.floor(i/20)*20}));
  assert.equal(meteorPath(0,5,400,400,crowded),null);
});
test('a meteor appears and fades without a jump and never exceeds its light',()=>{
  const path={from:{x:0,y:0},to:{x:100,y:50}};
  assert.ok(meteorTrail(path,0).alpha<1e-9&&meteorTrail(path,1).alpha<1e-9);
  let previous=0;
  for(let p=0;p<=1;p+=.01){
    const {tail,head,alpha}=meteorTrail(path,p);
    assert.ok(alpha<=SKY_MOTION.meteor.alpha+1e-9&&Math.abs(alpha-previous)<.02);previous=alpha;
    assert.ok(tail.x<=head.x&&head.x<=100);
  }
});
