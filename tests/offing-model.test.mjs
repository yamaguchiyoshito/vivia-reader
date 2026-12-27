import test from 'node:test';
import assert from 'node:assert/strict';
import {buildTown,offingFar,offingState,sinceText,lastWritten,FAR_HOURS,offingIslands,islandAt,islandGrid,offingDays,offingText,dayOf,dayEnd,dayText,GRID,offingLinks,linkAt,reefRocks,voyage} from '../apps/reader/src/experiences/offing/model.js';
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
test('offing islands are those of the map, and a small rock for each day the map does not hold',()=>{
  const ids=books.map(b=>({id:b.id}));
  // Two islands that share pages 10 to 14, a third that shares nothing, and pages 40 to 59 on no island.
  const land={pages:ids,tags:[{name:'甲',key:'甲',ids:[...Array(15).keys()]},{name:'乙',key:'乙',ids:[...Array(15).keys()].map(i=>i+10)},{name:'丙',key:'丙',ids:[30,31,32]},{name:'丁',key:'丁',ids:[33,34]}],groups:[[0],[1],[2,3]]};
  const islands=offingIslands(books,land),map=islands.filter(x=>x.kind==='map'),rocks=islands.filter(x=>x.kind==='day');
  assert.deepEqual(map.map(x=>x.name).sort(),['丙','乙','甲']);assert.equal(map.find(x=>x.name==='丙').books.length,5,'An island holds the pages of all its topics');
  const bearing=name=>map.find(x=>x.name===name).bearing;
  assert.ok(Math.abs(bearing('甲')-bearing('乙'))<Math.abs(bearing('丙')-bearing('乙'))||Math.abs(bearing('甲')-bearing('乙'))<Math.abs(bearing('丙')-bearing('甲')),'Islands that share pages lie nearer each other');
  assert.equal(Math.min(...map.map(x=>x.bearing)),-1);assert.equal(Math.max(...map.map(x=>x.bearing)),1);
  const loose=books.filter(b=>!map.some(x=>x.books.some(o=>o.id===b.id)));
  assert.equal(rocks.reduce((n,x)=>n+x.books.length,0),loose.length,'Every page the map does not hold is on a rock');
  for(const rock of rocks){assert.equal(new Set(rock.books.map(b=>dayOf(b.created*1000))).size,1);assert.match(rock.name,/^\d+月\d+日の小島$/);assert.ok(rock.grid.x<GRID.x)}
  assert.deepEqual(offingIslands(books,land),islands,'The same input gives the same islands');
  const one=offingIslands(books,null);assert.equal(one.length,1);assert.equal(one[0].kind,'all');assert.equal(one[0].books.length,60);
  assert.deepEqual(offingIslands([],land),[]);assert.deepEqual(offingIslands(null,null),[]);
});
test('offing island is as far as the time since its own last page, at the time looked at',()=>{
  const island=offingIslands(books,null)[0],first=island.books[0].created*1000,last=island.books.at(-1).created*1000;
  assert.equal(islandAt(island,first-1),null,'Before its first page the island is not there');
  assert.deepEqual(islandAt(island,first),{count:1,last:first,hours:0,far:0,deep:0,over:0});
  assert.equal(islandAt(island,last+FAR_HOURS*HOUR).over,0);const past=islandAt(island,last+FAR_HOURS*2.5*HOUR);assert.equal(past.far,1);assert.ok(past.deep>1.4&&past.deep<1.5,'It lies farther out than an island ten days unwritten');assert.equal(islandAt(island,last+FAR_HOURS*900*HOUR).deep,2.4);assert.ok(Math.abs(past.over-.5)<1e-9,'Past the horizon it goes on, lower');assert.equal(islandAt(island,last+FAR_HOURS*40*HOUR).over,1);
  const now=islandAt(island,last+7.4*HOUR);assert.equal(now.count,60);assert.ok(Math.abs(now.far-offingFar(7.4))<1e-9);
  const mid=island.books[29].created*1000,then=islandAt(island,mid+HOUR/2);assert.ok(then.count>=30&&then.count<60);
  const days=offingDays(books,last+3*24*HOUR);
  assert.equal(days[0].day,dayOf(first));assert.equal(days.at(-1).day,dayOf(last+3*24*HOUR));assert.equal(days.reduce((n,d)=>n+d.count,0),60);
  assert.ok(dayEnd(days[0].day)>=first&&dayEnd(days[0].day)-first<=24*HOUR);
  assert.deepEqual(offingDays([],0),[]);
});
test('offing town of an earlier day is the same town with fewer rooms',()=>{
  const sorted=[...books].sort((a,b)=>a.created-b.created),until=sorted[24].created*1000;
  const whole=buildTown(books,rail,null),early=buildTown(books,rail,null,3,{until});
  assert.ok(early.rooms<whole.rooms&&early.rooms>=25);
  const faces=town=>{const by=new Map();for(const q of town.quads)if(q.page>=0){if(!by.has(q.page))by.set(q.page,[]);by.get(q.page).push([q.p,q.a,q.b,q.c])}return by};
  const a=faces(whole),b=faces(early);
  // A room stands where it stood; what was built on its roof later may be gone, so its walls are compared.
  for(const [page,list] of b)assert.deepEqual(list.slice(0,3),a.get(page).slice(0,3),'A room built by then stands where it stands in the whole town');
  assert.deepEqual(whole.ids,early.ids);assert.equal(whole.ids.length,60);
  const small=buildTown(books.slice(0,6),rail,null,5,{grid:islandGrid(6)});assert.equal(small.rooms,6);assert.ok(islandGrid(6).x<islandGrid(600).x);
  const picture=renderTown(small.quads,0,{per:6,owners:true,shadowSize:256});
  assert.equal(picture.owner.length,picture.width*picture.height);
  const seen=new Set(picture.owner);seen.delete(-1);assert.ok(seen.size>=3,'Rooms can be told apart in the picture');for(const page of seen)assert.ok(page>=0&&page<6);
  assert.ok(Math.abs(picture.per-6)<.2,'The picture is painted at about the size asked for');
});
test('offing sentence names the nearest island, the island come to, and the day looked back to',()=>{
  const island=(name,kind='map')=>({name,kind}),states=[{island:island('甲'),state:{hours:30,count:12}},{island:island('乙'),state:{hours:3,count:5}}];
  assert.equal(offingText(states,null,null),'いちばん近いのは「乙」。最後に書いてから 3時間。');
  assert.equal(offingText(states,states[0].island,null),'「甲」。最後に書いてから 30時間。12ページ。');
  assert.equal(offingText(states,null,20800),dayText(20800)+'の終わり。いちばん近いのは「乙」。最後に書いてから 3時間。');
  assert.equal(offingText([{island:island('','all'),state:{hours:7.4,count:60}}],null,null),'最後に書いてから 7時間24分。');
  assert.equal(offingText([],null,null),'書いた記録がありません。');assert.match(offingText([],null,20800),/の終わり。まだ何も書かれていません。$/);
  assert.match(dayText(dayOf(Date.UTC(2026,11,26,16,0))),/^12月27日$/,'Days are days in Japan');
});
test('offing sea passes by as the reader moves over it',async()=>{
  const {createSea}=await import('../apps/reader/src/experiences/offing/sea.js');
  const sea=createSea(64,28),still=Uint8ClampedArray.from(sea.draw(3)),same=Uint8ClampedArray.from(sea.draw(3,null,null,{x:0,z:0})),moved=sea.draw(3,null,null,{x:40,z:-25});
  assert.deepEqual(same,still);let differ=0;for(let i=0;i<still.length;i++)if(still[i]!==moved[i])differ++;assert.ok(differ>still.length*.1);
});

test('neighbouring islands that hold pages in common are linked, and the reef grows with the pages',()=>{
  const b=(id,created)=>({id,title:id,created});
  const islands=[
    {key:'map:a',kind:'map',bearing:-1,books:[b('p1',100),b('p2',200),b('p3',300)]},
    {key:'map:b',kind:'map',bearing:0,books:[b('p2',200),b('p3',300),b('p4',400)]},
    {key:'map:c',kind:'map',bearing:1,books:[b('p5',500)]},
    {key:'day:1',kind:'day',bearing:.5,books:[b('p2',200)]}
  ];
  const links=offingLinks(islands);
  assert.deepEqual(links,[{a:'map:a',b:'map:b',shared:[200000,300000]}]);
  assert.equal(linkAt(links[0],150000),0);assert.equal(linkAt(links[0],200000),1);assert.equal(linkAt(links[0],1e9),2);
  assert.equal(reefRocks(0),0);assert.equal(reefRocks(1),1);assert.ok(reefRocks(40)>reefRocks(4));assert.equal(reefRocks(100000),7);
  assert.deepEqual(offingLinks([]),[]);
});

test('an island draws back, gathers way slowly, runs past its place and comes to rest on it',()=>{
  const way={pre:500,span:2000,post:1500,back:.05,over:.035};
  assert.equal(voyage(0,way),0);
  assert.ok(voyage(250,way)<-.04,'it draws back first');
  assert.ok(Math.abs(voyage(500,way))<1e-9);
  const early=voyage(500+400,way)-voyage(500,way),middle=voyage(500+1400,way)-voyage(500+1000,way);
  assert.ok(early<middle*.5,'it gathers way slowly');
  let top=0;for(let e=2500;e<=4000;e+=10)top=Math.max(top,voyage(e,way));
  assert.ok(top>1.02&&top<1.05,'it runs a little past');
  assert.ok(Math.abs(voyage(4000,way)-1)<1e-9);assert.equal(voyage(9000,way),1);
  let last=-1;for(let e=0;e<=900;e+=30){const v=voyage(e,{span:900});assert.ok(v>=last&&v<=1);last=v}   // played through: no drawing back, no running past
  assert.equal(voyage(900,{span:900}),1);
});
