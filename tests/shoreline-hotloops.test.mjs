import test from 'node:test';
import assert from 'node:assert/strict';
import {createWaveClock} from '../apps/reader/src/experiences/shoreline/model/waves.js';
import {createSurfaceFields} from '../apps/reader/src/experiences/shoreline/model/residue.js';
import {createSurfaceFields as referenceFields} from './fixtures/shoreline-residue-reference.mjs';
import {createShoreRenderer,surfacePigment} from '../apps/reader/src/experiences/shoreline/rendering/renderer.js';
import {createShoreRenderer as referenceRenderer,surfacePigment as referencePigment} from './fixtures/shoreline-renderer-reference.mjs';
import {installRasterCapture} from './fixtures/shoreline-canvas.mjs';

const arrays=['foam','film','depth','wet','everWet','front','velocity','along','breakage','height','drainage','texture','pattern'];
function exact(a,b,t){
 for(const key of arrays)assert.deepEqual(a[key],b[key],key+' at '+t);
 assert.equal(a.revision,b.revision);assert.equal(a.time,b.time);
 assert.deepEqual(a.visibleMarks(t),b.visibleMarks(t));assert.deepEqual(a.stats(),b.stats());
}
test('fixed-step water, wetness, film, foam and detached marks are exactly equal to frozen original',()=>{
 for(const [seed,cols,rows,times] of [
  [42,96,48,[0,.02,.034,.1,1,3,7,14,25]],
  [27,80,64,[0,.04,.3,1,3,9,18]],
  [1,512,240,[0,.04,.25,.5,1,2]],
  [7,384,160,[0,.04,.25,.5,1,2]]
 ]){
  const a=createSurfaceFields(createWaveClock(seed),seed,cols,rows),b=referenceFields(createWaveClock(seed),seed,cols,rows);
  for(const t of times){a.advance(t);b.advance(t);exact(a,b,t)}
 }
});
test('column transport also preserves dry boundary interpolation and prescribed drawdown',()=>{
 const fake={sample(s,t){return {front:t<=1?.14:t<=3?.14-(t-1)*.10:-.06,flow:t>1&&t<3?-.018:0,breaking:.3,height:.1}},eventsThrough(){return []}};
 const a=createSurfaceFields(fake,7,48,120),b=referenceFields(fake,7,48,120);
 for(const t of [0,.0334,1,2,3,5,9,14]){a.advance(t);b.advance(t);exact(a,b,t)}
});
test('pigments are exactly equal including thresholds and residual film',()=>{
 for(const d of [0,.0004,.006,.027,.11,.34,1])
 for(const w of [0,.4,1])for(const f of [0,.085,.3,.7,1])
 for(const texture of [.19,.5,.87])for(const threshold of [.085,.175,.445])
 for(const film of [0,.0004,.0015,.006,.012]){
  const args=[d,w,f,texture,threshold];
  assert.deepEqual(surfacePigment(...args,[0,0,0],film),referencePigment(...args,[0,0,0],film));
 }
});
test('actual RGBA raster is byte identical at desktop and mobile dimensions, including resize',()=>{
 const capture=installRasterCapture();
 try{
  for(const [seed,cols,rows,W,H] of [[42,512,240,1440,700],[27,384,160,390,680]]){
   const a=createShoreRenderer(),b=referenceRenderer(),ca=createWaveClock(seed),cb=createWaveClock(seed);
   const fa=createSurfaceFields(ca,seed,cols,rows),fb=referenceFields(cb,seed,cols,rows);
   for(const [t,w,h] of [[0,W,H],[.04,W,H],[.5,W,H],[1,W,H],[1,W,H+100],[1.5,W,H+100],[2,W,H]]){
    a.render(capture.context,w,h,t,ca,fa);const first=capture.read(),bytes=first.data.slice();
    b.render(capture.context,w,h,t,cb,fb);const second=capture.read();
    assert.equal(first.width,second.width);assert.equal(first.height,second.height);
    assert.deepEqual(bytes,second.data,'raster '+seed+' '+t+' '+w+'x'+h);
    assert.deepEqual(a.resolution,b.resolution);assert.equal(a.whiteAreaRatio,b.whiteAreaRatio);
   }
  }
 }finally{capture.restore()}
});
