import test from 'node:test';
import assert from 'node:assert/strict';
import {createWaveClock} from '../apps/reader/src/experiences/shoreline/model/waves.js';
import {createSurfaceFields} from '../apps/reader/src/experiences/shoreline/model/residue.js';
import {createShoreRenderer,packedSurfacePigment,surfacePigment} from '../apps/reader/src/experiences/shoreline/rendering/renderer.js';
import {createShoreRenderer as reference} from './fixtures/shoreline-renderer-a1-reference.mjs';
import {installRasterCapture} from './fixtures/shoreline-canvas.mjs';
const channel=v=>Math.max(0,Math.min(255,Math.round(v)));
const pack=([r,g,b])=>(0xff000000|(channel(b)<<16)|(channel(g)<<8)|channel(r))>>>0;
test('packed dry, deep and general pigment match the unrounded reference at boundaries and random valid field values',()=>{
 const out=[0,0,0],check=(d,w,f,t,h,film)=>assert.equal(packedSurfacePigment(d,w,f,t,h,film,out),pack(surfacePigment(d,w,f,t,h,[0,0,0],film)),JSON.stringify([d,w,f,t,h,film]));
 for(const d of [0,1e-8,.006,.027,.11,.339999,.34,.349999,.35,.350001,.7,1])
 for(const w of [0,1e-8,.4,1])
 for(const h of [.085,.175,.265,.355,.445,.535])
 for(const f of [0,h-1e-8,h,h+1e-8,.9,1])
 for(const t of [0,.19,.5,.87,1])
 for(const film of [0,.00039999,.0004,.00040001,.0015,.012])check(d,w,f,t,h,film);
 let seed=42;const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};
 for(let i=0;i<10000;i++){
  const d=i%3===0?0:random(),w=i%4===0?0:random(),h=.085+(i%6)*.09;
  check(d,w,i%2===0?random()*h:random(),random(),h,random()*.012);
 }
});
test('A1 and A2 complete raster match across saturation, retreat and projection resize',()=>{
 const capture=installRasterCapture();
 try{
  for(const [seed,cols,rows,W,H] of [[42,512,240,1440,700],[27,384,160,390,680],[11,96,48,800,400]]){
   const a=createShoreRenderer(),b=reference(),clock=createWaveClock(seed),field=createSurfaceFields(clock,seed,cols,rows);
   for(const [t,w,h] of [[0,W,H],[.04,W,H],[.5,W,H],[1,W,H],[2,W,H],[3,W,H+100],[3,W,H+100],[5,W,H],[9,W,H]]){
    a.render(capture.context,w,h,t,clock,field);const first=capture.read(),bytes=first.data.slice();
    b.render(capture.context,w,h,t,clock,field);const second=capture.read();
    assert.equal(first.width,second.width);assert.equal(first.height,second.height);
    assert.deepEqual(bytes,second.data,'seed '+seed+' at '+t+' '+w+'x'+h);
    assert.equal(a.whiteAreaRatio,b.whiteAreaRatio);
   }
  }
 }finally{capture.restore()}
});
