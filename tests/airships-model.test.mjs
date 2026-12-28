import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {lineOf,buildShipPlates,validShipPlates,fleetModel,headline,planking,shipShape,yardForm,shipMesh,landMesh,cloudField,stations,besidePose,pose,project,multiply,perspective,lookAt,dayOf,STRIDE} from '../apps/reader/src/experiences/airships/model.js';

const DAY=86400,T0=1796958000,id=n=>String(n).padStart(24,'a');
const line=(text,created,updated=created)=>({text,created,updated});
const page=(n,created,lines)=>({id:id(n),created,lines:[line('title',created),...lines]});

test('a line is a plank by its kind, indent and plain words; a quoted line is cargo; a blank is nothing',()=>{
  assert.equal(lineOf('   '),null);
  assert.deepEqual(lineOf(' > 引用'),{quote:true});
  assert.deepEqual(lineOf('[** 見出し]'),{quote:false,indent:0,kind:1,chars:3,plain:'見出し'});
  assert.deepEqual(lineOf('\t[https://gyazo.com/abc]'),{quote:false,indent:1,kind:2,chars:0,plain:''});
  assert.deepEqual(lineOf('  [時間]の[https://example.com 話]'),{quote:false,indent:2,kind:0,chars:4,plain:'時間の話'});
});
test('a page is a ship only when a line was written or changed on a later day in Japan',()=>{
  const data=buildShipPlates([
    page(1,T0,[line('同じ日',T0),line('同じ日の夜',T0+3600)]),
    page(2,T0,[line('はじめの行',T0),line('直した行',T0,T0+2*DAY),line('足した行',T0+DAY),line('> 引用',T0+DAY),line('',T0+DAY)])
  ],T0+3*DAY);
  assert.ok(validShipPlates(data));
  assert.deepEqual(data.ships.map(s=>s.id),[id(2)]);
  assert.deepEqual(data.ships[0].plates.map(p=>p[1]),[0,1,1]);
  assert.deepEqual(data.ships[0].words,['直した行','足した行']);
  assert.equal(data.ships[0].quotes,1);
  // Only the words of later lines are kept, cut at 90 characters.
  const long=buildShipPlates([page(3,T0,[line('あ'.repeat(200),T0+DAY)])],T0+DAY);
  assert.equal([...long.ships[0].words[0]].length,90);
  assert.equal(validShipPlates({...data,ships:[{...data.ships[0],words:[]}]}),false);
});
test('the fleet takes titles from the shelf, counts what points at a ship and puts the ship mended last first',()=>{
  const data=buildShipPlates([
    page(1,T0,[line('a',T0),line('b',T0+DAY)]),
    page(2,T0,[line('[* 見出し]',T0),line('c',T0+4*DAY),line('d',T0+2*DAY)]),
    page(3,T0,[line('e',T0+DAY)])
  ],T0+5*DAY);
  const shelf=[{id:id(1),title:'One Ship',created:T0},{id:id(2),title:'二',created:T0},{id:id(9),title:'町',created:T0}];
  const rail=[{id:id(1),title:'One Ship',links:['二']},{id:id(2),title:'二',links:['one_ship','One Ship']},{id:id(9),title:'町',links:['ONE SHIP']}];
  const model=fleetModel(data,shelf,rail,T0+5*DAY);
  assert.deepEqual(model.ships.map(s=>s.title),['二','One Ship']);
  assert.equal(model.town,1);assert.equal(model.planks,3);
  const [two,one]=model.ships;
  assert.deepEqual(two.mended,[1,3]);assert.equal(two.last,1);assert.equal(two.lit,true);assert.equal(two.fresh,false);assert.equal(two.heads,1);
  assert.equal(one.pointed,2);assert.equal(two.pointed,1);assert.equal(one.lit,false);
  assert.equal(headline(model),'2隻の船。あとの日に張り替えた板は 3枚。');
  assert.equal(headline(fleetModel({schemaVersion:1,asOf:1,ships:[]},shelf,null,T0)),'あとの日に直したページは、まだありません。');
  assert.equal(dayOf(T0+5*DAY)-dayOf(T0),5);
  // The ship that flies near has five or more later planks, even when another was mended after it.
  const many=buildShipPlates([page(1,T0,[line('a',T0+4*DAY)]),page(2,T0,Array.from({length:5},(_,i)=>line('b'+i,T0+2*DAY)))],T0+5*DAY);
  assert.deepEqual(fleetModel(many,shelf,null,T0+5*DAY).ships.map(s=>s.title),['二','One Ship']);
});
test('every line has one plank, in the order of the page, and each row is filled from end to end',()=>{
  const model=fleetModel(JSON.parse(readFileSync('data/ship-plates.json','utf8')),JSON.parse(readFileSync('data/shelf.json','utf8')),null,Date.now()/1000);
  assert.ok(model.ships.length>0);
  for(const ship of model.ships.slice(0,40)){
    const rows=planking(ship),laid=rows.flat().filter(q=>q.plate).map(q=>q.plate);
    assert.deepEqual(laid,ship.plates);assert.ok(rows.length>=3&&rows.length<=14);
    for(const row of rows){assert.equal(row[0].u0,0);assert.ok(Math.abs(row[row.length-1].u1-1)<1e-9)}
  }
});
test('the shape follows the page and the mesh is finite, lighter far away',()=>{
  const plates=n=>Array.from({length:n},(_,i)=>({days:3,later:i===0,chars:40,indent:i%3,kind:i%10===0?1:i%7===0?2:0,text:i===0?'x':''}));
  const ship=(n,extra={})=>({id:id(n),title:'t',age:9,plates:plates(n),later:1,mended:[3],last:3,fresh:false,lit:false,heads:Math.ceil(n/10),pictures:2,depth:2,quotes:3,pointed:5,chars:n*40,mean:40,lines:['x'],...extra});
  const small=shipShape(ship(8)),large=shipShape(ship(120));
  assert.ok(large.L>small.L);assert.equal(large.bag,true);assert.equal(small.bag,false);assert.equal(large.struts,4);assert.equal(large.wires,5);assert.equal(large.engines,2);assert.equal(large.cargo,3);
  const near=shipMesh(ship(120,{lit:true}),1),far=shipMesh(ship(120),0);
  for(const mesh of [near,far]){
    assert.equal(mesh.vertices.length%STRIDE,0);assert.ok(mesh.vertices.every(Number.isFinite));
    assert.ok(mesh.indices.every(i=>i<mesh.vertices.length/STRIDE));
  }
  assert.ok(far.indices.length<near.indices.length/3);
  assert.equal(near.props.length,2);assert.ok(near.lamp);assert.equal(far.lamp,null);
});
test('the kind of ship follows how the page was written',()=>{
  const plate=(o={})=>({days:3,later:false,chars:40,indent:0,kind:0,text:'',...o});
  const ship=(plates,extra={})=>({id:id(7),title:'t',created:T0,age:9,plates,later:plates.filter(p=>p.later).length,mended:[3],last:3,fresh:false,lit:false,
    heads:0,pictures:0,depth:0,quotes:0,pointed:0,points:0,chars:plates.reduce((a,p)=>a+p.chars,0),mean:plates.reduce((a,p)=>a+p.chars,0)/plates.length,lines:[],...extra});
  const long=Array.from({length:40},()=>plate()),short=Array.from({length:40},()=>plate({chars:14}));
  // Long lines: one wing and, with no indent, a cloth over the deck. Short lines: three wings.
  const one=shipShape(ship(long)),three=shipShape(ship(short));
  assert.equal(one.planes,1);assert.equal(one.awning,true);assert.equal(one.house,0);assert.equal(three.planes,3);
  assert.equal(shipShape(ship(Array.from({length:6},()=>plate({chars:20})))).planes,2);
  // The indent raises the house; nine headings make two envelopes; the links out hang boats (four at most).
  assert.deepEqual([1,2,3,5].map(depth=>shipShape(ship(long,{depth})).house),[1,2,3,3]);
  assert.equal(shipShape(ship(long,{heads:8})).twin,false);assert.equal(shipShape(ship(long,{heads:9})).twin,true);
  assert.deepEqual([0,3,9].map(points=>shipShape(ship(long,{points})).boats),[0,3,4]);
  // Written on at the end: a gallery. Written into the middle: none.
  const at=(from,to)=>long.map((p,i)=>i>=from&&i<to?{...p,later:true}:p);
  assert.equal(shipShape(ship(at(36,40))).tail,true);assert.equal(shipShape(ship(at(10,14))).tail,false);
  // Mostly quoted: a barge, wide, with stub wings and no engine or house.
  const barge=shipShape(ship(long.slice(0,4),{quotes:3,pictures:2,depth:2})),plain=shipShape(ship(long.slice(0,4),{pictures:2,depth:2}));
  assert.equal(barge.barge,true);assert.equal(barge.engines,0);assert.equal(barge.house,0);assert.ok(barge.span<plain.span);assert.equal(plain.barge,false);
  // No picture: no engine, and sails (two masts on a longer ship). A picture: an engine and no sail.
  const sail=shipShape(ship(long)),motor=shipShape(ship(long,{pictures:1}));
  assert.equal(sail.engines,0);assert.equal(sail.sails,2);assert.equal(shipShape(ship(long.slice(0,3))).sails,1);assert.equal(motor.engines,1);assert.equal(motor.sails,0);assert.equal(barge.sails,0);
  // A hull for each day of mending, three at most; a second hull adds to the mesh.
  assert.deepEqual([[3],[3,5],[3,5,6],[1,2,3,4]].map(mended=>shipShape(ship(long,{mended})).hulls),[1,2,3,3]);
  assert.ok(shipMesh(ship(long,{mended:[3,5]}),0).indices.length>shipMesh(ship(long),0).indices.length);
  // The yards differ in the bottom, the tail and the rig as well.
  for(const key of ['bottom','tail','rig'])assert.equal(new Set(Array.from({length:40},(_,d)=>yardForm(20786+d)[key])).size,3);
  for(const d of [0,1,2,3,4,5,6,7])for(const detail of [0,1]){const mesh=shipMesh(ship(long,{created:T0+d*DAY,mended:[3,5,6],depth:d%4}),detail);assert.ok(mesh.vertices.every(Number.isFinite))}
  // The same day, the same hull; and every kind makes a finite mesh, near and far.
  assert.deepEqual(yardForm(20786),yardForm(20786));
  const forms=new Set(Array.from({length:30},(_,d)=>{const f=yardForm(20786+d);return f.stern+'/'+f.rake}));assert.ok(forms.size>=5);
  for(const s of [ship(short,{depth:3,heads:12,points:4,pictures:3,lit:true}),ship(at(36,40),{depth:2,heads:4,points:2}),ship(long.slice(0,4),{quotes:3})])for(const detail of [0,1]){
    const mesh=shipMesh(s,detail);assert.equal(mesh.vertices.length%STRIDE,0);assert.ok(mesh.vertices.every(Number.isFinite));assert.ok(mesh.indices.every(i=>i<mesh.vertices.length/STRIDE));
  }
});
test('scenery and standing places are stable; the viewer beside a ship looks at it',()=>{
  assert.deepEqual(stations(5,false),stations(5,false));assert.equal(stations(137,true).length,137);
  assert.ok(landMesh(30).vertices.every(Number.isFinite));assert.ok(cloudField().length>500);
  const place=stations(3,false)[2],view=besidePose(place,12,false);
  const vp=multiply(perspective(view.fov,1.6,.5,3000),lookAt(view.eye,view.look)),s=project(vp,place.slice(0,3));
  assert.ok(s[2]>0&&Math.abs(s[0])<.5&&Math.abs(s[1])<.5);
  // A heading turns the bow from +x toward -z.
  const m=pose([0,0,0],Math.PI/2);assert.ok(Math.abs(m[0])<1e-9&&Math.abs(m[2]+1)<1e-9);
});
