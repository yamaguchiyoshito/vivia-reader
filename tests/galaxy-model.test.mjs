import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {galaxyModel,validGalaxyData,skyAt,lastEpoch,clampEpoch,summary,dayLabel,searchStars,describeStar,chronicle,tween,fitView,zoomView,nearestStar,SEIZA,ringRadius,titleSimilarity,similarStars,spreadAngles,constellationFrom,ORBIT,orbits,orbitAt,reachAt,flattening,ages,ownDepths,momentAt,placesAt,appeared,TIME,constellationView,lineage,streamOf,streamsAt,LIGHT,luminosity,brightest,fromOutside,joinedEpoch,arrivals,DEPTH,depths,placer,project,clampTilt,crowding,leanView,leanBounds,openView,OPEN,constellationDepths,timeShape}
  from '../apps/reader/src/experiences/galaxy/model.js';

const id=n=>n.toString(16).padStart(24,'0');
// Day 0: 時間–認識 and 音楽–歴史. Day 1: 体験 joins 時間. Day 2: 認識–歴史 joins the two galaxies; 余白 is born alone.
const data=()=>({schemaVersion:1,days:['2026-12-01','2026-12-02','2026-12-03'],width:200,height:100,
  stars:[[id(1),'時間',0],[id(2),'認識',0],[id(3),'音楽',0],[id(4),'歴史',0],[id(5),'体験',1],[id(6),'余白',2]],
  lines:[[0,1,0,1],[2,3,0,1],[0,4,1,1],[1,3,2,0]],
  frames:[[10,10,40,10,150,80,180,80],[12,10,40,12,150,80,180,80,20,40],[30,20,60,24,120,60,100,40,30,50,190,90]]});
const model=()=>galaxyModel(data(),[{id:id(1),excerpt:'>時は流れる'}],new Set([id(2)]),(title,excerpt)=>({text:excerpt.replace(/^>/,''),quote:true}));

test('the model joins excerpts and reviewed articles, and refuses other shapes',()=>{
  const m=model();
  assert.deepEqual(m.stars[0],{index:0,id:id(1),title:'時間',epoch:0,turned:0,key:'時間',excerpt:'時は流れる',reviewed:false});
  assert.equal(m.stars[1].reviewed,true);assert.equal(m.stars[1].excerpt,'');
  assert.deepEqual([m.starCount,m.lineCount],[[4,5,6],[2,3,4]]);
  assert.equal(lastEpoch(m),2);assert.deepEqual([clampEpoch(m,-3),clampEpoch(m,'1'),clampEpoch(m,9),clampEpoch(m,'x')],[0,1,2,0]);
  assert.equal(validGalaxyData({...data(),schemaVersion:2}),false);
  assert.throws(()=>galaxyModel({...data(),frames:[]}),/Invalid galaxy/);
});

test('each day has its own galaxies, called by the star with the most lines',()=>{
  const m=model(),first=skyAt(m,0),last=skyAt(m,2);
  assert.deepEqual(first.galaxies.map(g=>[m.stars[g.hub].title,g.members.length,g.lines]),[['音楽',2,1],['時間',2,1]].sort((a,b)=>a[0].localeCompare(b[0],'ja')));
  assert.deepEqual([first.stars,first.lines,first.single,first.newStars,first.newLines],[4,2,0,4,2]);
  assert.deepEqual(skyAt(m,1).galaxies.map(g=>[m.stars[g.hub].title,g.members.length]),[['時間',3],['音楽',2]]);
  assert.deepEqual(last.galaxies.map(g=>[g.members.length,g.lines]),[[5,4]]);
  assert.deepEqual([last.single,last.newStars,last.newLines,last.group[5]],[1,1,1,-1]);
  assert.equal(skyAt(m,2),last,'a sky is computed once');
  assert.equal(summary(last),'2026年12月3日　星 6 · 線 4 · 銀河 1 · 結ばれていない星 1');
  assert.equal(dayLabel('2026-01-09'),'2026年1月9日');
});

test('the chronicle names mergers, changed centres and new galaxies, newest first',()=>{
  const m=model(),events=chronicle(m);
  // Day 2 only adds a star to a galaxy that keeps its centre: nothing happened to a galaxy, so the day is absent.
  assert.deepEqual(events.map(e=>[e.day,e.epoch]),[['2026-12-03',2]]);
  // Day 3: the galaxy of three takes in the galaxy of two. Three stars now have two lines each; the title decides the centre.
  const centre=m.stars[skyAt(m,2).galaxies[0].hub].title;
  assert.deepEqual(events[0].merged,[{into:centre,stars:5,from:[{name:'時間',stars:3},{name:'音楽',stars:2}]}]);
  assert.deepEqual(events[0].founded,[]);
  assert.deepEqual(events[0].recentred,centre==='時間'?[]:[{from:'時間',to:centre,stars:5}]);
  // Among fewer than five stars a new centre is a tie broken by title, and is not told.
  const small=galaxyModel({schemaVersion:1,days:['2026-12-01','2026-12-02'],width:1,height:1,
    stars:[[id(1),'乙',0],[id(2),'丙',0],[id(3),'甲',1]],lines:[[0,1,0,1],[1,2,1,1]],frames:[[0,0,0,0],[0,0,0,0,0,0]]});
  assert.equal(small.stars[skyAt(small,0).galaxies[0].hub].title,'乙');assert.equal(small.stars[skyAt(small,1).galaxies[0].hub].title,'丙');
  assert.deepEqual(chronicle(small),[]);
  const young=galaxyModel({schemaVersion:1,days:['2026-12-01','2026-12-02'],width:1,height:1,
    stars:[[id(1),'甲',0],[id(2),'乙',1],[id(3),'丙',1]],lines:[[1,2,1,1]],frames:[[0,0],[0,0,0,0,0,0]]});
  assert.deepEqual(chronicle(young).map(e=>[e.merged.length,e.recentred.length,e.founded.map(f=>f.stars)]),[[0,0,[2]]]);
});

test('a star is described and found only once it has appeared',()=>{
  const m=model();
  assert.equal(describeStar(m,skyAt(m,0),4),null);
  const late=describeStar(m,skyAt(m,2),4);
  assert.deepEqual([late.born,late.neighbours.map(s=>s.title),late.galaxy.stars,late.galaxy.isHub],['2026年12月2日',['時間'],5,false]);
  assert.equal(describeStar(m,skyAt(m,2),5).galaxy,null);
  assert.deepEqual(searchStars(m,skyAt(m,0),'体').matches,[]);
  assert.deepEqual(searchStars(m,skyAt(m,2),'体').matches.map(s=>s.title),['体験']);
  assert.deepEqual(searchStars(m,skyAt(m,2),' ').matches,[]);
  const many=galaxyModel({schemaVersion:1,days:['2026-12-01'],width:1,height:1,stars:Array.from({length:14},(_,i)=>[id(i+1),'星'+i,0]),lines:[],frames:[Array(28).fill(0)]});
  const found=searchStars(many,skyAt(many,0),'星1');
  assert.deepEqual([found.matches[0].title,found.matches.length,found.more],['星1',5,0]);
  assert.equal(searchStars(many,skyAt(many,0),'星').more,4);
});

test('positions ease between days; a newborn star stands at its place',()=>{
  assert.deepEqual([...tween([0,0],[10,20,5,5],0)],[0,0,5,5]);
  assert.deepEqual([...tween([0,0],[10,20,5,5],.5)],[5,10,5,5]);
  assert.deepEqual([...tween([0,0],[10,20,5,5],2)],[10,20,5,5]);
  assert.deepEqual([...tween([0,0,9,9],[10,20],1)],[10,20]);
});

test('the view fits the field, zooms about a point and finds the nearest star',()=>{
  const m=model(),view=fitView(m,432,232);
  assert.deepEqual([view.scale,view.x,view.y,view.fit],[1.6,56,36,1.6]);
  const closer=zoomView(view,2,100,100);
  assert.equal(closer.scale,3.2);
  assert.ok(Math.abs((100-closer.x)/closer.scale-(100-view.x)/view.scale)<1e-9);
  assert.equal(zoomView(view,.01,0,0).scale,.8);assert.equal(zoomView(view,100,0,0).scale,6);
  const frame=m.frames[2],unit={scale:1,x:0,y:0};
  assert.equal(nearestStar(frame,6,unit,31,21,13),0);
  assert.equal(nearestStar(frame,6,unit,150,10,13),-1);
  assert.equal(nearestStar(frame,5,unit,190,90,13),-1,'a star not yet born cannot be chosen');
});

test('the published galaxy reads as a model whose last day holds every star and line',()=>{
  const raw=JSON.parse(readFileSync(new URL('../data/galaxy.json',import.meta.url),'utf8')),m=galaxyModel(raw),sky=skyAt(m,lastEpoch(m));
  assert.equal(sky.stars,raw.stars.length);assert.equal(sky.lines,raw.lines.length);
  assert.equal(sky.single+sky.galaxies.reduce((sum,g)=>sum+g.members.length,0),sky.stars);
  assert.ok(chronicle(m).every(event=>event.merged.length||event.recentred.length||event.founded.length));
});

test('titles resemble each other by shared two-character sequences; a link is never a candidate',()=>{
  assert.equal(titleSimilarity('時間の認識','時間の認識'),1);
  assert.equal(titleSimilarity('時間','空間'),0);
  assert.equal(titleSimilarity('時間の認識','時間の体験'),2/6);
  const titles=['時間の認識','時間の体験','時間の認識と体験','音楽','時間の地図'];
  const m=galaxyModel({schemaVersion:1,days:['2026-12-01'],width:400,height:400,stars:titles.map((title,i)=>[id(i+1),title,0]),
    lines:[[0,1,0,1]],frames:[[0,0,10,0,0,10,20,20,30,30]]});
  // 時間の体験 is linked, so it is no candidate; 音楽 shares nothing.
  assert.deepEqual(similarStars(m,skyAt(m,0),0).map(i=>titles[i]),['時間の認識と体験','時間の地図']);
});

test('angles keep their order and a gap; a full circle is set evenly',()=>{
  const near=spreadAngles([0,.01,.02,2],.5);
  assert.ok(near.every((a,i)=>!i||a-near[i-1]>=.5-1e-6));assert.ok(near[0]+Math.PI*2-near[3]>=.5-1e-6);
  assert.deepEqual(spreadAngles([1],.5),[1]);
  const full=spreadAngles([0,.1,.2,.3],2);
  assert.ok(full.every((a,i)=>Math.abs(a-i*Math.PI/2)<1e-9));
  assert.deepEqual(spreadAngles([0,2,4],1),[0,2,4]);
});

test('a constellation sets the same stars by links from the observer, in the direction they have in the galaxy',()=>{
  const m=model(),sky=skyAt(m,2),frame=m.frames[2];
  // From 時間 (0): 認識 (1) and 体験 (4) are one link away, 歴史 (3) two, 音楽 (2) three; 余白 (5) is out of reach.
  const seen=constellationFrom(m,sky,0,frame);
  assert.deepEqual([...seen.hops],[0,1,3,2,1,-1]);assert.deepEqual([...seen.parent],[-1,0,3,1,0,-1]);
  assert.deepEqual([seen.rings,seen.reach,seen.similar,seen.centre,seen.radius],[3,4,[],[100,50],ringRadius(3)]);
  const at=i=>[seen.positions[2*i],seen.positions[2*i+1]],far=i=>Math.hypot(at(i)[0]-100,at(i)[1]-50);
  assert.deepEqual(at(0),[100,50]);assert.ok(Number.isNaN(at(5)[0]));
  for(const [i,hop] of [[1,1],[4,1],[3,2],[2,3]])assert.ok(Math.abs(far(i)-ringRadius(hop))<1e-3);
  assert.equal(ringRadius(1),SEIZA.ringStep);assert.ok(ringRadius(3)-ringRadius(2)<ringRadius(2)-ringRadius(1));
  // 体験 lies straight below 時間 in the galaxy (30,20 → 30,50), and so it does here.
  assert.ok(Math.abs(at(4)[0]-100)<1e-3&&at(4)[1]>50);
  // Seen from 音楽 the same five stars make another figure.
  const other=constellationFrom(m,sky,2,frame);
  assert.deepEqual([...other.hops],[3,2,0,1,4,-1]);assert.equal(other.rings,4);
  // An observer not yet born sees nothing; on the first day 時間 sees one star.
  assert.equal(constellationFrom(m,skyAt(m,0),4,m.frames[0]),null);
  assert.deepEqual([...constellationFrom(m,skyAt(m,0),0,m.frames[0]).hops],[0,1,-1,-1]);
  const view=constellationView(seen,640,640);
  assert.ok(Math.abs(view.scale-Math.min(1.6,560/(2*ringRadius(3))))<1e-9&&Math.abs(view.x+100*view.scale-320)<1e-9&&view.fit===view.scale);
  // Easing towards a constellation: a star that loses its place is no longer drawn.
  const eased=tween(Float32Array.from(frame),seen.positions,1);
  assert.ok(Number.isNaN(eased[10]));assert.equal(eased[0],100);
  assert.equal(tween(seen.positions,Float32Array.from(frame),.5)[10],190);
});

test('a star keeps the galaxy it came from: the larger body goes on and the smaller is a stream of it',()=>{
  const m=model(),{origin,bodies}=lineage(m);
  // 時間–認識 (with 体験 since day 1) is the larger body on the day of the merger; 音楽–歴史 is taken in.
  const main=origin[0],taken=origin[2];
  assert.deepEqual([...origin],[main,main,taken,taken,main,-1]);assert.notEqual(main,taken);
  assert.deepEqual(bodies[taken],{founded:0,absorbed:2,into:main,name:'音楽',stars:2});
  assert.equal(bodies[main].absorbed,null);assert.equal(lineage(m),m.lineage);
  const last=skyAt(m,2),streams=streamsAt(m,last,0);
  assert.deepEqual(streams.map(s=>[s.own,s.stars,s.name,s.joined,s.size]),[[true,3,m.stars[last.galaxies[0].hub].title,null,null],[false,2,'音楽','2026-12-03',2]]);
  assert.equal(streamOf(m,last,2),taken);assert.equal(streamOf(m,last,4),main);assert.equal(streamOf(m,last,5),-1,'A star with no line has no galaxy to come from');
  // The day before the merger each galaxy is only its own body, and a star not yet born has none.
  const before=skyAt(m,1);
  assert.deepEqual(before.galaxies.map((_,g)=>streamsAt(m,before,g).map(s=>[s.own,s.stars])),[[[true,3]],[[true,2]]]);
  assert.equal(streamOf(m,skyAt(m,0),4),-1);
});
test('the published galaxy accounts for every linked star by one stream',()=>{
  const m=galaxyModel(JSON.parse(readFileSync(new URL('../data/galaxy.json',import.meta.url),'utf8')),[],new Set(),()=>({text:'',quote:false})),sky=skyAt(m,lastEpoch(m));
  sky.galaxies.forEach((galaxy,g)=>{
    const streams=streamsAt(m,sky,g);
    assert.equal(streams.reduce((n,s)=>n+s.stars,0),galaxy.members.length);
    assert.equal(streams.filter(s=>s.own).length,1);assert.equal(streams[0].own,true);
  });
});

test('light follows the lines by their logarithm, and only the brightest few are singled out',()=>{
  assert.equal(luminosity(0),0);assert.equal(luminosity(1),1);assert.equal(luminosity(7),3);
  assert.ok(luminosity(18)/luminosity(1)<5,'Eighteen lines do not drown one');
  const m=model(),last=skyAt(m,2);
  // 時間, 認識 and 歴史 have two lines each on the last day; ties keep the order of birth, and 余白 has no light.
  assert.deepEqual(brightest(last,3),[0,1,3]);assert.equal(brightest(last).length,LIGHT.spikes);
  assert.ok(!brightest(last,9).includes(5));
});
test('the stars of a galaxy that joins arrive on that day only, and stay marked as from outside',()=>{
  const m=model(),day=e=>skyAt(m,e),taken=streamOf(m,day(2),2);
  assert.equal(joinedEpoch(m,taken),2);assert.equal(joinedEpoch(m,streamOf(m,day(2),0)),null);
  assert.deepEqual(arrivals(m,day(2)),[2,3]);assert.deepEqual(arrivals(m,day(1)),[]);assert.deepEqual(arrivals(m,day(0)),[]);
  assert.equal(fromOutside(m,day(2),3),true);assert.equal(fromOutside(m,day(1),3),false);
  assert.equal(fromOutside(m,day(2),0),false);assert.equal(fromOutside(m,day(2),5),false);
});

test('depth is the age of a page: face-on nothing moves, tilted the old stand back and smaller',()=>{
  const m=model(),depth=ownDepths(m),span=DEPTH.thickness*m.height;
  // Born on the first, second and last day of three.
  assert.deepEqual([...depth].map(z=>Math.round(z*100)/100),[.5,.5,.5,.5,0,-.5].map(v=>v*span));
  const positions=Float32Array.from(m.frames[2]),flat=project(positions,depth,0,m.width,m.height,undefined,undefined,span);
  assert.deepEqual([...flat.place],[...positions]);assert.ok(flat.size.every(v=>v===1));assert.ok(flat.far.every(v=>v===0));
  const tilted=project(positions,depth,DEPTH.soft,m.width,m.height,flat,undefined,span);
  assert.equal(tilted,flat,'The arrays are reused');
  assert.equal(tilted.far[0],1);assert.equal(tilted.far[5],0);assert.equal(tilted.far[4],.5);
  // Two stars at one place, one old and one new: the old one is drawn higher, the new one lower.
  const place=placer(DEPTH.max,200,100),old=place(100,50,10),young=place(100,50,-10);
  assert.ok(old[1]<50&&young[1]>50);assert.ok(old[2]<1&&young[2]>1);assert.equal(old[0],100);
  assert.deepEqual(placer(0,200,100)(30,40,10),[30,40,1]);
  assert.equal(clampTilt(-5),0);assert.equal(clampTilt(90),DEPTH.max);assert.ok(DEPTH.initial>0&&DEPTH.initial<DEPTH.soft&&DEPTH.soft<DEPTH.max&&DEPTH.max<90);
  // Past the soft limit the far stars are softened no further, and the faint light thins as the disc narrows.
  assert.equal(project(positions,depth,DEPTH.max,m.width,m.height,undefined,undefined,span).far[0],1);
  assert.equal(crowding(0),1);assert.equal(crowding(DEPTH.soft),1);assert.ok(crowding(DEPTH.max)>0&&crowding(DEPTH.max)<crowding(75)&&crowding(75)<1);
  // Nearly edge-on the old still stand above the new, and the disc is a thin band.
  const edge=placer(DEPTH.max,200,100);assert.ok(edge(100,50,10)[1]<edge(100,50,-10)[1]);assert.ok(Math.abs(edge(100,90,0)[1]-50)<Math.abs(placer(DEPTH.soft,200,100)(100,90,0)[1]-50));
});

test('the shape of time: births, joinings and the light of each day',()=>{
  const shape=timeShape(model());
  assert.deepEqual(shape.born,[4,1,1]);assert.deepEqual(shape.joined,[0,0,1]);
  // The fullest day is the brightest; a day's light is the logarithm of its births.
  assert.equal(shape.light[0],1);assert.equal(shape.light[1],Math.log2(2)/Math.log2(5));assert.equal(shape.light[2],shape.light[1]);
});

test('the whole view of a leaning field is fitted as it stands: face-on as before, larger the lower it lies',()=>{
  const m={width:400,height:400};
  assert.deepEqual(leanView(m,0,1200,500),fitView(m,1200,500));
  const flat=leanView(m,0,1200,500),initial=leanView(m,DEPTH.initial,1200,500),soft=leanView(m,DEPTH.soft,1200,500),edge=leanView(m,DEPTH.max,1200,500);
  assert.ok(flat.scale<initial.scale&&initial.scale<=soft.scale&&soft.scale<=edge.scale);
  for(const [view,degrees] of [[initial,DEPTH.initial],[soft,DEPTH.soft],[edge,DEPTH.max]]){
    assert.equal(view.fit,view.scale);
    // Every point of the field's ellipse, old or new, stays inside the frame with its margin.
    const place=placer(degrees,m.width,m.height);
    for(let i=0;i<360;i+=15)for(const z of [-20,20]){
      const [x,y]=place(200+200*Math.cos(i*Math.PI/180),200+200*Math.sin(i*Math.PI/180),z),sx=x*view.scale+view.x,sy=y*view.scale+view.y;
      assert.ok(sx>=15.9&&sx<=1184.1&&sy>=15.9&&sy<=484.1,degrees+'° '+i);
    }
  }
});

test('a constellation leans about its observer, with depth the age of a page in the measure of the figure',()=>{
  const m={width:400,height:400},figure={centre:[120,90],radius:100},depth=Float32Array.from([20,-20,0]);
  // From the newest page as observer the others stand behind it; the figure is 200 wide and the field 400 high.
  assert.deepEqual([...constellationDepths(m,depth,figure,1)],[20,0,10]);
  assert.deepEqual(leanView(m,0,900,500,40,figure),constellationView(figure,900,500,40));
  const place=placer(DEPTH.soft,m.width,m.height,figure.centre);
  assert.deepEqual(place(120,90,0).map(v=>Math.round(v*1e6)/1e6),[120,90,1],'The observer stays where it is');
  assert.ok(place(150,90,10)[1]<90&&place(150,90,-10)[1]>90);
  const leaning=leanView(m,DEPTH.soft,900,500,40,figure);assert.ok(leaning.scale>=constellationView(figure,900,500,40).scale);
  for(let i=0;i<360;i+=30)for(const z of [-10,10]){
    const [x,y]=place(120+100*Math.cos(i*Math.PI/180),90+100*Math.sin(i*Math.PI/180),z),sx=x*leaning.scale+leaning.x,sy=y*leaning.scale+leaning.y;
    assert.ok(sx>=39.9&&sx<=860.1&&sy>=39.9&&sy<=460.1);
  }
});

test('the galaxy opens from inside: wider than the frame, with the whole view one step away',()=>{
  const m={width:2400,height:2400};
  for(const [width,height] of [[1296,560],[390,480]])for(const degrees of [0,DEPTH.initial,55]){
    const open=openView(m,degrees,width,height),whole=leanView(m,degrees,width,height),{left,right}=leanBounds(m,degrees);
    assert.equal(open.fit,whole.scale);assert.ok(open.scale>=whole.scale*OPEN.least-1e-9||open.scale===1.6);
    // The disc reaches past both sides of the frame.
    assert.ok(left*open.scale+open.x<0&&right*open.scale+open.x>width,width+' '+degrees);
  }
  // A given point of the field is set in the middle of the frame.
  const aside=openView(m,DEPTH.initial,1296,560,[900,1300]);
  assert.ok(Math.abs(900*aside.scale+aside.x-648)<1e-6&&Math.abs(1300*aside.scale+aside.y-280)<1e-6);
});

test('the disc sags: the sheet bends by the age of the pages around a place, and no day is a layer',()=>{
  // An old middle and a new rim: 40 pages of the first day about the centre, 40 of the last day far out.
  const stars=[],frame=[];
  for(let i=0;i<80;i++){const turn=i*Math.PI/20,r=i<40?40+i:900;stars.push([id(i+1),'p'+i,i<40?0:1]);frame.push(Math.round(1000+r*Math.cos(turn)),Math.round(1000+r*Math.sin(turn)))}
  const m=galaxyModel({schemaVersion:1,days:['2026-12-01','2026-12-02'],width:2000,height:2000,stars,lines:[],frames:[frame.slice(0,80),frame]});
  const age=ages(m);assert.equal(age[0],1);assert.ok(age[40]<1&&age[40]>age[41]&&age[79]===0,'The pages of a day keep the order in which they were made');
  const depth=depths(m),own=ownDepths(m),sag=DEPTH.sag*m.height;
  // The middle stands back (old) and the rim hangs toward the reader (new), by more than a page's own age alone gives.
  assert.ok(depth[0]>0&&depth[60]<0);assert.ok(depth[0]-depth[60]>own[0]-own[60]);assert.ok(Math.abs(depth[0]-.5*sag)<1);
  // Among old pages a page stands on the sheet of its neighbourhood: neighbours of one age lie at one depth.
  assert.equal(depth[0],depth[39]);
  const face=project(Float32Array.from(frame),depth,0,m.width,m.height);assert.deepEqual([...face.place],frame,'Face-on nothing moves');
});

test('time runs between the days: places on the way, and the stars and lines of a day appearing in order',()=>{
  const m=model();
  assert.deepEqual(momentAt(m,2),{at:2,epoch:2,part:1});assert.deepEqual(momentAt(m,0),{at:0,epoch:0,part:1});
  assert.deepEqual(momentAt(m,1.25),{at:1.25,epoch:2,part:.25});assert.deepEqual(momentAt(m,9),{at:2,epoch:2,part:1});assert.equal(momentAt(m,-1).at,0);
  // Halfway into the second day the stars of the first are halfway to their places; the one born that day stands at its own.
  const half=placesAt(m,1,.5);assert.deepEqual([...half],[11,10,40,11,150,80,180,80,20,40]);
  assert.deepEqual([...placesAt(m,1,1)],m.frames[1]);assert.deepEqual([...placesAt(m,0,.3)],m.frames[0]);
  assert.equal(placesAt(m,1,.2,half),half,'The array is reused');
  // The first of a day appears at once, the last toward its end, and on the whole day all have appeared.
  assert.equal(appeared(0,4,0),0);assert.ok(appeared(0,4,TIME.appear)===1);assert.equal(appeared(3,4,.4),0);assert.ok(appeared(3,4,.9)>0);
  for(const order of [0,1,2,3])assert.equal(appeared(order,4,1),1);
  assert.ok(appeared(1,4,.5)>=appeared(2,4,.5));assert.equal(appeared(0,1,TIME.appear/2),.5);
});

test('公転: over the days a star goes round the observer on its arc, and comes in when a link shortens the way',()=>{
  const m=model(),orbit=orbits(m,0),near=(a,b)=>Math.abs(a-b)<1e-4;
  // From 時間 (0): 認識 (1) is one link away from the first day; 歴史 (3) and 音楽 (2) are reached on day 2 only.
  assert.equal(orbit.observer,0);assert.equal(orbit.angle.length,3);
  assert.ok(near(orbit.radius[0][1],ringRadius(1))&&near(orbit.radius[2][1],ringRadius(1)));
  assert.ok(Number.isNaN(orbit.angle[1][3])&&near(orbit.radius[2][3],ringRadius(2))&&near(orbit.radius[2][2],ringRadius(3)));
  // The figure of a day is the constellation of that day.
  const seen=constellationFrom(m,skyAt(m,2),0,m.frames[2]);
  for(const i of [1,2,3,4]){const [turn,far,shown]=orbitAt(orbit,i,2,1);assert.ok(near(100+far*Math.cos(turn),seen.positions[2*i])&&near(50+far*Math.sin(turn),seen.positions[2*i+1]));assert.equal(shown,1)}
  // Between two days a star is on its way: the same distance, an angle between, the short way round.
  const from=orbit.angle[1][1],to=orbit.angle[2][1],[half,far,shown]=orbitAt(orbit,1,2,.5);
  assert.ok(Math.abs(to-from)<=Math.PI+1e-6&&near(half,(from+to)/2)&&near(far,ringRadius(1)));assert.equal(shown,1);
  // A star the links reach only on the day stands at its place and appears with the day; one out of reach has no place.
  assert.deepEqual(orbitAt(orbit,3,2,.25).map(v=>Math.round(v*1e4)/1e4),[Math.round(orbit.angle[2][3]*1e4)/1e4,Math.round(ringRadius(2)*1e4)/1e4,.25]);
  assert.equal(orbitAt(orbit,5,2,1),null);assert.equal(orbitAt(orbit,3,1,1),null);
  // An observer not yet born has no figure: from 体験 (4) nothing stands anywhere on day 0.
  assert.ok(orbits(m,4).angle[0].every(Number.isNaN));
  // A star whose way becomes shorter comes in: a–b and b–c on day 0, a–c on day 1. From a, c is two links away, then one, and crosses between.
  const short=galaxyModel({schemaVersion:1,days:['2026-12-01','2026-12-02'],width:200,height:100,stars:[[id(1),'a',0],[id(2),'b',0],[id(3),'c',0]],
    lines:[[0,1,0,1],[1,2,0,1],[0,2,1,1]],frames:[[10,10,40,10,70,30],[10,10,40,10,40,40]]}),coming=orbits(short,0);
  assert.ok(near(coming.radius[0][2],ringRadius(2))&&near(coming.radius[1][2],ringRadius(1))&&near(orbitAt(coming,2,1,.5)[1],(ringRadius(1)+ringRadius(2))/2));
  // The measure of the figure is that of the whole day's constellation, and lies between two days partway.
  assert.equal(reachAt(m,orbit,2,1),seen.radius);
  const before=constellationFrom(m,skyAt(m,1),0,m.frames[1]).radius;
  assert.ok(near(reachAt(m,orbit,2,.5),(before+seen.radius)/2));assert.equal(reachAt(m,orbit,0,.5),constellationFrom(m,skyAt(m,0),0,m.frames[0]).radius);
});
test('自転: a page touched on a later day has a flatter light, by the logarithm of the days',()=>{
  assert.equal(flattening(0),1);assert.equal(flattening(undefined),1);
  assert.ok(flattening(1)>1&&flattening(1)<flattening(9)&&flattening(9)<flattening(ORBIT.fullDays));
  assert.ok(Math.abs(flattening(ORBIT.fullDays)-(1+ORBIT.flatten))<1e-12);assert.equal(flattening(400),1+ORBIT.flatten);
  const turned=galaxyModel({...data(),stars:data().stars.map((star,i)=>[...star,i===1?9:0])});
  assert.deepEqual(turned.stars.map(star=>star.turned),[0,9,0,0,0,0]);
  // The published galaxy: a quarter of the linked pages were touched on a later day.
  const published=galaxyModel(JSON.parse(readFileSync(new URL('../data/galaxy.json',import.meta.url),'utf8'))),sky=skyAt(published,lastEpoch(published));
  const linked=published.stars.filter((star,i)=>sky.near[i].length);
  assert.ok(linked.some(star=>star.turned>0)&&linked.some(star=>!star.turned));
});
