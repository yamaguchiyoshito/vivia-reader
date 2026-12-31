import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {copyLine,pagePrompt,lineOf,buildShipPlates,validShipPlates,fleetModel,headline,planking,shipShape,yardForm,shipLetters,LETTERS,shipMesh,landMesh,cloudField,stations,besidePose,pose,project,multiply,perspective,lookAt,dayOf,STRIDE} from '../apps/reader/src/experiences/airships/model.js';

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
  // The whole page is kept for the copy icon, every line with its mark: as written, changed, added, quoted.
  assert.deepEqual(data.ships[0].page.map(l=>[l[0],l[3]]),[[0,'はじめの行'],[1,'直した行'],[2,'足した行'],[3,'引用']]);
  assert.equal(data.ships[0].page[1][2],dayOf(T0+2*DAY));
  assert.equal(validShipPlates({...data,ships:[{...data.ships[0],page:undefined}]}),false);
  assert.equal(validShipPlates({schemaVersion:1,asOf:1,ships:[{...data.ships[0],page:undefined}]}),true,'A file of schema 1 still flies');
  // Only the words of later lines are kept for the hull, cut at 90 characters.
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
test('the build of a ship follows what the page is mostly made of',()=>{
  const plate=(o={})=>({days:3,later:false,chars:40,indent:0,kind:0,text:'',...o});
  const ship=(plates,extra={})=>({id:id(7),title:'t',created:T0,age:9,plates,later:plates.filter(p=>p.later).length,mended:[3],last:3,fresh:false,lit:false,
    heads:0,pictures:0,depth:0,quotes:0,pointed:0,points:0,chars:plates.reduce((a,p)=>a+p.chars,0),mean:plates.reduce((a,p)=>a+p.chars,0)/plates.length,lines:[],...extra});
  const long=Array.from({length:40},()=>plate()),short=Array.from({length:40},()=>plate({chars:14})),deep=long.map((p,i)=>i%3?{...p,indent:2}:p);
  const kind=(plates,extra)=>shipShape(ship(plates,extra)).kind;
  // Six builds, in this order of precedence.
  assert.equal(kind(long.slice(0,4),{quotes:3}),'barge');assert.equal(kind(long.slice(0,3)),'skiff');assert.equal(kind(long.slice(0,3),{pictures:1}),'boat');
  assert.equal(kind(long,{heads:9,pictures:2}),'airship');assert.equal(kind(deep,{depth:2,pictures:1}),'tower');assert.equal(kind(deep,{depth:1}),'tall');
  assert.equal(kind(long),'tall');assert.equal(kind(long,{pictures:1}),'boat');assert.equal(kind(long,{heads:3}),'boat');const few=Array.from({length:6},()=>plate({chars:20}));assert.equal(kind(few),'boat');
  // A flying boat: short lines stack the wings; the indent raises the house; links out hang boats.
  const boat=extra=>shipShape(ship(long,{pictures:1,...extra}));
  assert.equal(boat().wing,true);assert.equal(boat().planes,1);assert.equal(boat().awning,true);assert.equal(shipShape(ship(short,{pictures:1})).planes,3);
  assert.equal(shipShape(ship(Array.from({length:6},()=>plate({chars:20})),{pictures:1})).planes,2);
  assert.deepEqual([1,2,3,5].map(depth=>boat({depth}).house),[1,2,3,3]);
  assert.equal(boat({heads:8}).twin,false);assert.equal(boat({heads:8}).bag,true);assert.deepEqual([0,3,9].map(points=>boat({points}).boats),[0,3,4]);
  assert.equal(boat().engines,1);assert.equal(boat().sails,0);
  // Without a picture a flying boat has no engine and sets sails; with headings it stays a flying boat.
  const sailing=shipShape(ship(long,{heads:3}));assert.equal(sailing.engines,0);assert.equal(sailing.sails,2);assert.equal(shipShape(ship(few)).sails,1);
  // An airship: no wing, a car smaller than the page is long, a bay for each heading up to twelve.
  const air=shipShape(ship(long,{heads:20,pictures:2}));assert.equal(air.wing,false);assert.equal(air.heads,12);assert.equal(air.twin,false);assert.ok(air.L<air.env*.7);
  // A tall ship: three masts, a long keel, no wing. A skiff: one mast and nothing else.
  const tall=shipShape(ship(long));assert.equal(tall.sails,3);assert.equal(tall.wing,false);assert.equal(tall.form.bottom,1);
  const skiff=shipShape(ship(long.slice(0,2),{points:3}));assert.equal(skiff.sails,1);assert.equal(skiff.wing,false);assert.equal(skiff.house,0);assert.equal(skiff.boats,0);
  // A tower: a level for each step of the indent over two, five at most.
  assert.deepEqual([2,3,7].map(depth=>shipShape(ship(deep,{depth})).levels),[4,5,5]);
  // Written on at the end: a gallery. Written into the middle: none.
  const at=(from,to)=>long.map((p,i)=>i>=from&&i<to?{...p,later:true}:p);
  assert.equal(shipShape(ship(at(36,40))).tail,true);assert.equal(shipShape(ship(at(10,14))).tail,false);
  // Mostly quoted: a barge, wide, with stub wings and no engine, house or sail.
  const barge=shipShape(ship(long.slice(0,4),{quotes:3,pictures:2,depth:2})),plain=shipShape(ship(long.slice(0,4),{pictures:2,depth:2}));
  assert.equal(barge.engines,0);assert.equal(barge.house,0);assert.equal(barge.sails,0);assert.ok(barge.span<plain.span);assert.equal(plain.barge,false);
  // A hull for each day of mending, three at most; a second hull adds to the mesh.
  assert.deepEqual([[3],[3,5],[3,5,6],[1,2,3,4]].map(mended=>boat({mended}).hulls),[1,2,3,3]);
  assert.ok(shipMesh(ship(long,{pictures:1,mended:[3,5]}),0).indices.length>shipMesh(ship(long,{pictures:1}),0).indices.length);
  // The same day, the same hull; the yards differ in the stern, the bottom, the tail and the rig.
  assert.deepEqual(yardForm(20786),yardForm(20786));
  for(const key of ['stern','bottom','tail','rig'])assert.equal(new Set(Array.from({length:40},(_,d)=>yardForm(20786+d)[key])).size,3);
  // Every build on every yard of a week makes a finite mesh, near and far.
  const all=[ship(long.slice(0,4),{quotes:3}),ship(long.slice(0,2)),ship(long,{heads:20,pictures:2,lit:true,points:4}),ship(deep,{depth:3,pictures:1}),ship(long),ship(short,{pictures:3,depth:3,heads:4,mended:[3,5,6]}),ship(at(36,40),{pictures:1})];
  for(const one of all)for(let d=0;d<7;d++)for(const detail of [0,1]){
    const mesh=shipMesh({...one,created:T0+d*DAY},detail);
    assert.equal(mesh.vertices.length%STRIDE,0);assert.ok(mesh.vertices.every(Number.isFinite));assert.ok(mesh.indices.every(i=>i<mesh.vertices.length/STRIDE));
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

test('the letters a ship carries are its name and the lines written on a later day', () => {
  const plate=(text,later=false)=>({text,later,days:later?1:9,head:false,picture:false,indent:0});
  const ship={id:'p',title:'  長い　名前の ページを 縦に 書く ための 題名  ',heads:0,plates:[plate('はじめの行'),plate('# あとから足した一行です',true),plate('https://example.com/a',true),plate('短い',true),plate('$ x^2 $ の式の行です',true),plate('もう一つ、あとの日に書き直した行',true)]};
  const word=shipLetters(ship);
  assert.deepEqual(word.lines.map(l=>l.join('')),['あとから足した一行です','もう一つ、あとの日に書き直した行']);
  assert.deepEqual(shipLetters({...ship,plates:[plate('a')]}),{lines:[]});
  assert.ok(LETTERS.sail(0)[1]<=LETTERS.sail(1)[0]&&LETTERS.sail(2)[1]<=1);
});

test('a sail is cloth: it keeps its length, stays on its spars, fills in a wind and hangs in a lull', async () => {
  const {createCloth,windAt}=await import('../apps/reader/src/experiences/airships/sails.js');
  const nu=8,nv=8,flat=(q,t)=>[2-4*q,1+5*t,.07],held=[...Array.from({length:nu+1},(_,k)=>[k,nv]),[0,0],[nu,0]];
  const cloth=createCloth({nu,nv,flat,uv:(q,t)=>[t,q],surface:6,col:[-1,1,1],held,slack:1.08},1);
  cloth.settle(4);
  assert.ok([...cloth.vertices].every(Number.isFinite));
  assert.equal(cloth.vertices.length,(nu+1)*(nv+1)*13);assert.equal(cloth.indices.length,nu*nv*6);
  // Held points do not move; the middle has left the plane on the side the wind blows to.
  for(const [i,j] of held)assert.deepEqual(cloth.point(i,j).map(v=>+v.toFixed(6)),flat(i/nu,j/nv).map(v=>+v.toFixed(6)));
  const mid=cloth.point(4,4);assert.ok(mid[2]>.2&&mid[2]<1.6,String(mid[2]));
  // Cloth does not stretch: no step along the sail is much longer than it was cut.
  for(let j=0;j<=nv;j++)for(let i=0;i<nu;i++){const a=cloth.point(i,j),b=cloth.point(i+1,j);assert.ok(Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2])<.5*1.08*1.06)}
  // It moves: over a minute the belly is not one depth, and the wind has known a lull.
  let lo=9,hi=-9,calm=9;for(let k=0;k<60*90;k++){cloth.advance(1/90);if(k%45===0){const z=cloth.point(4,4)[2];lo=Math.min(lo,z);hi=Math.max(hi,z);calm=Math.min(calm,Math.hypot(...windAt(0,3,0,cloth.time,1)))}}
  assert.ok(hi-lo>.15,String(hi-lo));assert.ok(calm<1.5,String(calm));
  // A slow frame is not made up for all at once.
  assert.ok(cloth.advance(10)<=4);
  // Every sail of a ship says how it is bent to its spars, and its cloth holds together.
  const plates=Array.from({length:40},()=>({days:3,later:false,chars:40,indent:0,kind:0,text:''}));
  let rigged=0;
  for(const day of [0,1,2,3,4,5,6,7,8,9,10,11]){const ship={id:id(7),title:'t',created:T0+day*DAY,age:9,plates,later:0,mended:[3],last:3,fresh:false,lit:false,heads:0,pictures:0,depth:0,quotes:0,pointed:0,points:0,chars:1600,mean:40,lines:[]};
    const form=shipMesh(ship,1,{loose:true});rigged+=form.rig.length;
    for(const r of form.rig){const c=createCloth(r,2);c.settle(1);assert.ok([...c.vertices].every(Number.isFinite))}
    assert.equal(shipMesh(ship,1).rig.length,0)}
  assert.ok(rigged>0);
});

test('a ship rides the air as a mass under its lift: bounded, slower when long, steadier under sail', async () => {
  const {createRide}=await import('../apps/reader/src/experiences/airships/sails.js');
  const span=o=>{const r=createRide(o);r.settle();const m={heel:[9,-9],trim:[9,-9],heave:[9,-9],yaw:[9,-9]};let turns=0,was=0;
    for(let k=0;k<180*30;k++){r.advance(1/30);for(const q in m){m[q][0]=Math.min(m[q][0],r[q]);m[q][1]=Math.max(m[q][1],r[q])}const d=Math.sign(r.heave-was);was=r.heave;if(d!==0&&d!==turns%2*2-1)turns++}
    return {m,r}};
  const small=span({L:6,sails:1}),large=span({L:26,sails:2}),bare=span({L:6});
  for(const {m} of [small,large,bare]){assert.ok(m.heel[1]<.16&&m.heel[0]>-.1);assert.ok(Math.abs(m.trim[0])<.08&&m.trim[1]<.08);assert.ok(m.heave[1]<1.5&&m.heave[0]>-1.5);assert.ok(m.heave[1]-m.heave[0]>.2)}
  assert.ok(large.r.periods.heel>small.r.periods.heel&&large.r.periods.heave>large.r.periods.trim);
  // Sails catch more wind than a bare hull: the ship under sail heels further to leeward.
  assert.ok(small.m.heel[1]>bare.m.heel[1]*1.5);
  // A slow frame is not made up for all at once, and no time means no motion.
  const r=createRide({L:10,sails:1});assert.ok(r.advance(10)<=6);const h=r.heel;assert.equal(r.advance(0),0);assert.equal(r.heel,h);
});

test('the copy icon gives the whole page with the later hand marked, and asks which line to mend, not for the mended line',()=>{
  assert.equal(copyLine('[** 見出し]'),'■ 見出し');assert.equal(copyLine('\t[https://gyazo.com/abc]'),'（画像）');
  assert.equal(copyLine(' > 引いた文'),'引いた文');assert.equal(copyLine(' \t行\t列'),'行 | 列');
  assert.equal(copyLine(' [変化と反復]は[* 強い]、[https://example.com 話]'),'[変化と反復]は強い、[話]');
  assert.equal([...copyLine('あ'.repeat(500))].length,400);
  const data=buildShipPlates([page(2,T0,[line(' はじめの行',T0),line('[* 見出し]',T0),line(' \t直した行',T0,T0+2*DAY),line(' 足した行',T0+2*DAY),line('> 引用',T0)]),
    page(3,T0,[line('a',T0,T0+DAY),line('b',T0+3*DAY)])],T0+3*DAY);
  const model=fleetModel(data,[{id:id(2),title:'二',created:T0},{id:id(3),title:'三',created:T0}],null,T0+3*DAY);
  const two=model.ships.find(s=>s.title==='二'),three=model.ships.find(s=>s.title==='三');
  const text=pagePrompt(two,'https://scrapbox.io/vivia/x'),born=new Date((T0+9*3600)*1000).toISOString().slice(0,10);
  assert.ok(text.startsWith('次は、一人の書き手が書いた一ページです。題は「二」。書いた日は '+born+' で、2 日後の '));
  assert.ok(text.includes('5 行のうち 2 行に、あとの日の手が入っています（直した行 1、足した行 1）。'));
  // The lines in the order of the page; the indent is counted from the page's own margin.
  assert.ok(text.includes('元｜はじめの行\n元｜■ 見出し\n直｜　直した行\n足｜足した行\n引｜引用'));
  assert.ok(text.includes('引｜ほかの人の文を引いた行')&&text.includes('https://scrapbox.io/vivia/x'));
  assert.ok(text.includes('直す前の文は残っていません。')&&text.includes('直した文は書かないでください。直すのは書き手です。')&&text.endsWith('直す前の文を推測で復元しないでください。'));
  // Mended on more than one day: each later line carries its own day.
  const days=pagePrompt(three);
  assert.ok(days.includes('あとの 2 日に手が戻りました。最後は 3 日後の ')&&/直 \d\d-\d\d｜a\n足 \d\d-\d\d｜b/.test(days)&&!days.includes('引｜'));
  // Nothing to copy from a ship without its page (a file of schema 1).
  assert.equal(pagePrompt({...two,page:null}),'');assert.equal(pagePrompt(null),'');
});
