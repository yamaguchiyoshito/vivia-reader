import test from 'node:test';
import assert from 'node:assert/strict';
import {buildTown,offingFar,offingState,sinceText,lastWritten,FAR_HOURS} from '../apps/reader/src/experiences/offing/model.js';
import {renderTown,reflectTown} from '../apps/reader/src/experiences/offing/render.js';

const HOUR=3600000,T0=1798268049;
const books=Array.from({length:60},(_,i)=>({id:'p'+i,title:'Page '+i,created:T0-i*4000}));
const rail=[{id:'p0',title:'Page 0',links:['page_1','PAGE 2','Nowhere']},{id:'p3',title:'Page 3',links:['Page 4','Page 3']},{id:'x',title:'gone',links:['Page 5']}];

test('offing distance is the time since the newest page',()=>{
  assert.equal(lastWritten(books),T0*1000);assert.equal(lastWritten([]),null);assert.equal(lastWritten(null),null);
  assert.equal(offingFar(0),0);assert.equal(offingFar(FAR_HOURS),1);assert.equal(offingFar(FAR_HOURS*4),1);assert.equal(offingFar(NaN),1);
  let before=-1;for(const h of [0,1,7,24,72,240]){const f=offingFar(h);assert.ok(f>before);before=f}
  assert.ok(offingFar(24)>.3,'A day away is already seen');
  const state=offingState(books,T0*1000+7.4*HOUR);
  assert.equal(state.text,'最後に書いてから 7時間24分。');assert.ok(Math.abs(state.far-offingFar(7.4))<1e-9);
  assert.equal(offingState(books,T0*1000-HOUR).hours,0,'A clock behind the data does not go below zero');
  assert.deepEqual(offingState([],0),{last:null,hours:NaN,far:1,text:'書いた記録がありません。'});
});
test('offing sentence keeps to minutes, hours and days',()=>{
  assert.equal(sinceText(.2),'最後に書いてから 12分。');assert.equal(sinceText(3),'最後に書いてから 3時間。');
  assert.equal(sinceText(47.99),'最後に書いてから 47時間59分。');assert.equal(sinceText(48),'最後に書いてから 2日。');assert.equal(sinceText(24*31),'最後に書いてから 31日。');
});
test('offing town has one room for each page and stairs only between linked pages',()=>{
  const town=buildTown(books,rail,{pages:books.slice(0,20).map(b=>({id:b.id})),tags:[{ids:[0,1,2,3]},{ids:[4,5,6]}]});
  assert.equal(town.pages,60);assert.equal(town.rooms,60);
  // Titles match as Cosense does (case, spaces, underscores); a link to itself or to no page adds nothing.
  assert.equal(town.linked,5);assert.ok(town.stairs<=3);
  assert.deepEqual(buildTown(books,rail,null).quads,buildTown(books,rail,null).quads,'The same input gives the same town');
  const bare=buildTown(books,null,null);assert.equal(bare.rooms,60);assert.equal(bare.linked,0);assert.equal(bare.stairs,0);
  for(const q of town.quads)for(const v of [...q.p,...q.a,...q.b,...q.n,...q.c])assert.ok(Number.isFinite(v));
  assert.equal(buildTown([],null,null).rooms,0);assert.equal(buildTown(null,null,null).rooms,0);
});
test('offing picture is painted from the faces and turned over at the shore',()=>{
  const picture=renderTown(buildTown(books,rail,null).quads,240,{shadowSize:256});
  assert.ok(picture.width>150&&picture.width<=240);assert.equal(picture.data.length,picture.width*picture.height*4);
  let painted=0;for(let i=3;i<picture.data.length;i+=4){assert.ok(picture.data[i]===0||picture.data[i]===255);if(picture.data[i])painted++}
  assert.ok(painted>picture.width*picture.height*.1);
  const row=y=>{let n=0;for(let x=0;x<picture.width;x++)if(picture.data[(y*picture.width+x)*4+3])n++;return n};
  assert.ok(row(0)>0&&row(picture.height-1)>0,'The picture is cut to what is painted');
  const turned=reflectTown(picture);
  assert.equal(turned.width,picture.width);assert.ok(turned.height>0);
  let mirrored=0;for(let i=3;i<turned.data.length;i+=4)if(turned.data[i])mirrored++;
  assert.ok(mirrored>painted*.3);
  assert.deepEqual(renderTown([],240),{width:0,height:0,data:new Uint8ClampedArray(0)});
});
