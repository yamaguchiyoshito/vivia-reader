// 壁: a slab is a page, its area is the page's length, and the lamp's circle is one minute of reading.
import test from 'node:test';
import assert from 'node:assert/strict';
import {buildVolumes,validVolumes,squarify,wallModel,heightField,lightMap,pick,lampOn,firstLamp,camera,rayThrough,circleText,circleRows,readingTime,headline,READ,AREA,HEIGHT,LAMP_RADIUS,LIT_DAYS} from '../apps/reader/src/experiences/wall/model.js';

const id=n=>n.toString(16).padStart(24,'0'),DAY=86400,T0=1796000000;
const shelf=[...Array(40)].map((_,i)=>({id:id(i+1),title:'page '+i,created:T0+Math.floor(i/8)*DAY+i*60,excerpt:'書き出し '+i}));
const chars=Object.fromEntries(shelf.map((book,i)=>[book.id,i===0?48000:i<4?6000:30+i*40]));
const volumes={schemaVersion:1,chars};
const strata={schemaVersion:1,facts:{[id(2)]:[T0+12*DAY+3000,0,0],[id(3)]:[T0+2*DAY,0,0]}};
const figures={schemaVersion:1,images:{[id(2)]:'https://scrapbox.io/files/a.png'}};
const model=wallModel(shelf,volumes,strata,figures,new Set([id(3)]));

test('the stored lengths list only shelf pages that have characters',()=>{
  const list=new Map([[id(1),{charsCount:120}],[id(2),{charsCount:0}],[id(99),{charsCount:5}]]);
  const built=buildVolumes([{id:id(2)},{id:id(1)},{id:id(3)}],list);
  assert.deepEqual(built,{schemaVersion:1,chars:{[id(1)]:120}});
  assert.ok(validVolumes(built));
  assert.equal(validVolumes({schemaVersion:1,chars:{x:1}}),false);
  assert.equal(validVolumes({schemaVersion:1,chars:{[id(1)]:0}}),false);
  assert.equal(validVolumes(null),false);
});

test('a treemap keeps every area and stays inside its frame',()=>{
  const items=[[60,'a'],[30,'b'],[20,'c'],[6,'d'],[4,'e']],out=squarify(items,10,0,12,10);
  assert.equal(out.length,5);
  for(const [name,x,y,w,h] of out){
    assert.ok(Math.abs(w*h-items.find(item=>item[1]===name)[0])<1e-9);
    assert.ok(x>=10-1e-9&&y>=-1e-9&&x+w<=22+1e-9&&y+h<=10+1e-9)}
});

test('area is characters, and the wall is counted in one-minute circles',()=>{
  assert.equal(model.pages,40);
  const total=Object.values(chars).reduce((a,b)=>a+b,0);
  assert.equal(model.total,total);assert.equal(model.lamps,total/READ);
  for(const slab of model.slabs)assert.ok(Math.abs(slab.w*slab.h-slab.chars*AREA)<1e-6,slab.title);
  assert.ok(Math.abs(model.length*HEIGHT-total*AREA)<1e-6);
  assert.ok(Math.abs(Math.PI*LAMP_RADIUS**2-READ*AREA)<1,'the circle is one minute of reading');
  assert.match(headline(model),/^灯りの輪は、一分で読めるぶん。壁は、その [\d,]+ 倍。$/);
  assert.equal(headline(wallModel(shelf,null,strata,figures)),'文字数の記録を読めないため、壁は描いていません');
});

test('near is new and far is old; slabs do not overlap',()=>{
  const day=slab=>Math.floor((slab.created+9*3600)/DAY);
  const order=[...model.slabs].sort((a,b)=>a.x-b.x);
  for(let i=1;i<order.length;i++)assert.ok(day(order[i]).valueOf()<=day(order[i-1]),'older pages are further along');
  for(const a of model.slabs)for(const b of model.slabs){
    if(a===b)continue;
    const overlap=Math.min(a.x+a.w,b.x+b.w)-Math.max(a.x,b.x)>1e-6&&Math.min(a.y+a.h,b.y+b.h)-Math.max(a.y,b.y)>1e-6;
    assert.equal(overlap,false)}
});

test('traces come from records: a lit doorway, a cloth, a clean patch',()=>{
  const by=n=>model.slabs.find(slab=>slab.id===id(n));
  assert.ok(by(1).door&&!by(1).door.lit&&!by(1).cloth&&!by(1).patch);
  assert.ok(by(2).door.lit,'edited within '+LIT_DAYS+' days');assert.ok(by(2).cloth,'a page with a picture');assert.ok(by(2).patch,'edited on a later day');
  assert.ok(!by(3).door.lit&&by(3).patch&&by(3).body);
  assert.equal(model.lit,1);assert.equal(model.cloths,1);assert.equal(model.patches,2);
  for(const slab of model.slabs){
    const d=slab.door;if(!d)continue;
    assert.ok(d.x>=slab.x-1e-9&&d.x+d.w<=slab.x+slab.w+1e-9&&d.y>=slab.y&&d.y+d.h<=slab.y+slab.h,'a doorway stays on its own page');
    assert.ok(d.w<=1.3+1e-9&&d.h<=2.4+1e-9,'a doorway is the size of a person')}
  // a page's own records do not move another page
  const other=wallModel(shelf,volumes,{schemaVersion:1,facts:{}},{schemaVersion:1,images:{}});
  assert.deepEqual(other.slabs.map(s=>[s.x,s.y,s.w,s.h,s.r]),model.slabs.map(s=>[s.x,s.y,s.w,s.h,s.r]));
  assert.equal(JSON.stringify(wallModel(shelf,volumes,strata,figures,new Set([id(3)]))),JSON.stringify(model));
});

test('the pointer finds the slab it sees, and shade falls under what stands out',()=>{
  const field=heightField(model),light=lightMap(field);
  assert.equal(field.height.length,field.nu*field.nv);
  assert.ok(light.some(value=>value===255)&&light.some(value=>value<255));
  const index=firstLamp(model),slab=model.slabs[index],lamp=lampOn(slab);
  assert.ok(lamp.u>=slab.x&&lamp.u<=slab.x+slab.w&&lamp.v>=slab.y&&lamp.v<=slab.y+slab.h);
  const eye=[slab.r+20,lamp.v,lamp.u];
  assert.equal(pick(field,eye,[-1,0,0]),index);
  assert.equal(pick(field,eye,[1,0,0]),-1);
  // close: the lamp is in front of the eye. far: the eye has stepped back many circles.
  const near=camera(model,lamp,slab,0),far=camera(model,lamp,slab,1),mid=camera(model,lamp,slab,.5);
  const dist=view=>Math.hypot(view.eye[0]-lamp.x,view.eye[1]-lamp.v,view.eye[2]-lamp.u);
  assert.ok(dist(near)<12&&dist(far)>80&&dist(mid)>dist(near)&&dist(mid)<dist(far));
  assert.equal(pick(field,near.eye,rayThrough(near,0,0,1.6)),index,'the close view looks at the lamp\'s page');
  assert.ok(camera(model,lamp,slab,1,true).focal>far.focal);
});

test('the circle holds the page\'s own words, without notation, up to one minute',()=>{
  const text=circleText('題',['題','[** 見出し]','[https://scrapbox.io/files/a.png]','table:表',' 本文の一行。','[リンク]の先',{text:' 物の行'}]);
  assert.equal(text,'見出し　本文の一行。　リンクの先　物の行');
  assert.equal([...circleText('t',['あ'.repeat(900)])].length,READ);
  assert.equal(circleText('t',['あいう'],2),'あい');
  const cells=circleRows().reduce((sum,[,n])=>sum+n,0);
  assert.ok(cells>400&&cells<=READ,'about one minute of characters fits the circle: '+cells);
  assert.equal(readingTime(120),'一分かからずに読めます');
  assert.equal(readingTime(24412),'読み通すのに 49分');
  assert.equal(readingTime(47508),'読み通すのに 1時間35分');
  assert.equal(readingTime(60000),'読み通すのに 2時間');
});
