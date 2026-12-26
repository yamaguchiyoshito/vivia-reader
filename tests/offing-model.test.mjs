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
test('offing sea is a surface of waves: longer waves run faster and the water moves with the clock',async()=>{
  const {createSea,SEA_WAVES}=await import('../apps/reader/src/experiences/offing/sea.js');
  const byLength=[...SEA_WAVES].sort((a,b)=>a.length-b.length);
  for(let i=1;i<byLength.length;i++)assert.ok(byLength[i].speed>byLength[i-1].speed,'Deep water: a longer wave is faster');
  const sea=createSea(80,40),first=Uint8ClampedArray.from(sea.draw(0)),again=Uint8ClampedArray.from(sea.draw(0)),later=Uint8ClampedArray.from(sea.draw(1.5));
  assert.equal(first.length,80*40*4);assert.deepEqual(first,again,'The same clock gives the same sea');
  let changed=0,opaque=0;for(let i=0;i<first.length;i+=4){if(first[i]!==later[i])changed++;if(first[i+3]===255)opaque++}
  assert.equal(opaque,80*40);assert.ok(changed>80*40*.2);
  // Toward the horizon the water takes the tone of the haze; near the viewer it is darker.
  const tone=(data,row)=>{let sum=0;for(let x=0;x<80;x++)sum+=data[(row*80+x)*4+1];return sum/80};
  assert.ok(tone(first,0)>tone(first,39)+15);
  // A town standing in the water is mirrored under its shore and nowhere else.
  const town={width:80,height:90,horizon:50,data:new Uint8ClampedArray(80*90*4)},shore=new Float32Array(80).fill(-1);
  for(let y=20;y<60;y++)for(let x=30;x<50;x++){const o=(y*80+x)*4;town.data[o]=20;town.data[o+1]=30;town.data[o+2]=25;town.data[o+3]=255}
  for(let x=30;x<50;x++)shore[x]=60;
  const mirrored=Uint8ClampedArray.from(sea.draw(0,town,shore));
  const at=(data,x,row)=>data[(row*80+x)*4+1];
  assert.ok(at(mirrored,40,16)<at(first,40,16)-20,'Under the town the water is darker');
  assert.equal(at(mirrored,5,16),at(first,5,16),'Away from the town the water is as it was');
  // A town that moves stirs the water round it; one that stands still leaves it as it was.
  const place={centre:40,half:10,foot:60},diff=(a,b)=>{let n=0;for(let i=0;i<a.length;i+=4)if(a[i+1]!==b[i+1])n++;return n};
  const still=Uint8ClampedArray.from(sea.draw(0,{...town,...place,stir:0,heading:1},shore));
  const moving=Uint8ClampedArray.from(sea.draw(0,{...town,...place,stir:1,heading:1},shore));
  assert.equal(diff(still,mirrored),0);assert.ok(diff(moving,still)>60,'The water answers the town');
});
