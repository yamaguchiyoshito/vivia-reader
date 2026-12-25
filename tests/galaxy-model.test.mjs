import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {galaxyModel,validGalaxyData,skyAt,lastEpoch,clampEpoch,summary,dayLabel,searchStars,describeStar,chronicle,tween,fitView,zoomView,nearestStar}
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
  assert.deepEqual(m.stars[0],{index:0,id:id(1),title:'時間',epoch:0,key:'時間',excerpt:'時は流れる',reviewed:false});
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
