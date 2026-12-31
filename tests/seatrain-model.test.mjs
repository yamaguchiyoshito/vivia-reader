import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {SEATRAIN_SPEC as S,norm,kan,stationName,trainIndex,boardingPages,reaches,startFor,rideFrom,ridersShown,sectionAt,wordsAt,runAt,pictureOf,chainPrompt} from '../apps/reader/src/experiences/seatrain/model.js';

const read=name=>JSON.parse(readFileSync(new URL('../data/'+name+'.json',import.meta.url),'utf8'));
const page=(id,title,created,excerpt='x')=>({id,title,created,excerpt});
// a → b → c → d, with a side link from a to x, a link back from c to a, a word with no page, and two pages joined to nothing.
const books=[page('a','A page',1000),page('b','B',2000),page('c','C',3000),page('d','D',4000),page('x','X',5000),page('p','Pointer',6000),
  page('h1','House one',2600,''),page('h2','House two',3900),page('far','Far away',900000)];
const railway=[{id:'a',links:['b','X','a_page','Not written']},{id:'b',links:['C']},{id:'c',links:['A  PAGE','d']},{id:'d',links:[]},{id:'p',links:['c','c']},{id:'x',links:[]}];
const index=trainIndex(books,railway);

test('titles compare as Cosense does, and a page does not link to itself',()=>{
  assert.equal(norm('A_Page'),norm('a page'));
  assert.deepEqual(index.out.get('a'),[{title:'B',id:'b'},{title:'X',id:'x'},{title:'Not written',id:null}]);
  assert.deepEqual([...index.into.get('c')].sort(),['b','p']);
  assert.deepEqual(index.lonely.map(p=>p.id),['h1','h2','far']);
});
test('the ride takes the first link, never to a station passed, and stops where the track ends',()=>{
  const ride=rideFrom(index,'a');
  assert.deepEqual(ride.stations.map(s=>s.id),['a','b','c','d']);
  assert.equal(ride.last,3);assert.equal(ride.ends,true);assert.equal(ride.canGoOn,false);
  const [a,b,c,d]=ride.stations;
  assert.equal(a.others,1,'c points back at a');assert.equal(b.others,0);assert.equal(c.others,1,'the pointer, not the station come from');assert.equal(d.others,0);
  assert.deepEqual(a.away,[{id:'x',title:'X'}]);assert.deepEqual(a.unwritten,['Not written']);
  assert.deepEqual(c.back,[0]);assert.deepEqual(c.away,[]);
  // c links back to a first; the train does not take it.
  assert.equal(rideFrom(index,'c').stations[1].id,'a');assert.deepEqual(rideFrom(index,'c').stations.map(s=>s.id),['c','a','b']);
  assert.equal(rideFrom(index,'nope'),null);
  assert.equal(rideFrom(index,'a',2).last,2);assert.equal(rideFrom(index,'a',2).ends,false);assert.equal(rideFrom(index,'a',2).canGoOn,true,'from c a new ride runs a, b');
  assert.equal(rideFrom(index,'a',1).canGoOn,true,'from b one more station is reached');
});
test('a house stands once, by the station written nearest in time, and only within half an hour',()=>{
  const ride=rideFrom(index,'a'),by=id=>ride.stations.findIndex(s=>s.houses.some(h=>h.id===id));
  assert.equal(by('h1'),2,'400 seconds from c, 600 from b');assert.equal(by('h2'),3);assert.equal(by('far'),-1);
  assert.deepEqual(ride.stations[2].houses,[{id:'h1',title:'House one',lit:false,minutes:7}]);
  assert.equal(ride.stations.reduce((n,s)=>n+s.houses.length,0),2);
});
test('few riders are seen, and sometimes none',()=>{
  assert.deepEqual([0,1,2,3,4,40].map(ridersShown),[0,1,2,2,3,3]);
  const ride=rideFrom(index,'a');
  assert.equal(sectionAt(ride,0).off.length,0);assert.match(sectionAt(ride,0).head,/次の駅で降りる影は、いません/);
  assert.equal(sectionAt(ride,1).off.length,1);
  assert.equal(sectionAt(ride,3),null);assert.equal(sectionAt(ride,-1),null);
});
test('the window shows what was not joined: houses, the links not taken, words with no page, the track back',()=>{
  const ride=rideFrom(index,'a'),first=sectionAt(ride,0),second=sectionAt(ride,1),third=sectionAt(ride,2);
  assert.deepEqual(first.signs,['Not written']);assert.equal(first.branches,1);assert.equal(first.back,1,'the track from c back to a runs beside the first two sections');
  assert.equal(second.back,1);assert.equal(third.back,0);
  assert.deepEqual(second.houses,[['House one',7,0,'h1',2]]);assert.deepEqual(third.houses,[['House two',2,1,'h2',3]]);
  assert.match(first.head,/名前だけの駅が一つ。線路が一本、分かれていきます。戻る線路が並んで走っています/);
  assert.equal(first.from,'乗った駅');assert.equal(first.to,'一つ目の駅');assert.equal(first.title,'A page');
});
test('the words say only a number for where the train is going',()=>{
  const ride=rideFrom(index,'a');
  assert.equal(wordsAt(ride,0).name,'三つ目の駅に届くページのうち、いちばん最近書いたページから乗ります');assert.equal(wordsAt(ride,0).boarding,true);
  assert.equal(wordsAt(ride,1.2).head,'戻りの電車はありません。線路は、あと二駅で尽きます。');assert.equal(wordsAt(ride,1.2).name,'一つ目の駅を出ました');
  assert.equal(wordsAt(ride,1.95).name,'まもなく二つ目の駅');assert.equal(wordsAt(ride,1.95).title,'B','the station ahead is not named before it is reached');
  assert.equal(wordsAt(ride,2.1).sub,'ほかに一つのページが、この駅を指しています。');
  const end=wordsAt(ride,3);assert.equal(end.arrived,true);assert.equal(end.head,'線路はここまでです。三つ目の駅が終点でした。');assert.equal(end.title,'D');
  const six=wordsAt(rideFrom(index,'a',2),2);assert.equal(six.head,'二つ目の駅です。この先へ行く電車だけがあります。');
  assert.equal(kan(6),'六');assert.equal(kan(81),'81');assert.equal(stationName(0),'乗った駅');
});
test('the train gathers way and slows, and never runs back',()=>{
  assert.equal(runAt(0),0);assert.equal(runAt(1),1);assert.equal(runAt(2),1);
  for(let i=1;i<=50;i++)assert.ok(runAt(i/50)>runAt((i-1)/50));
});
test('the picture is given numbers only',()=>{
  const picture=pictureOf(rideFrom(index,'a'));
  assert.deepEqual(picture.ride,[['A page',1],['B',0],['C',1],['D',0]]);
  assert.deepEqual(picture.houses,[[2,7,0,0],[3,2,1,0]]);assert.deepEqual(picture.branches,{0:1});assert.deepEqual(picture.back,[[2,0]]);
});
test('one boards only where the ride reaches the last station',()=>{
  assert.deepEqual(boardingPages(index,3).map(p=>p.id),['p','b','a'],'the most lately written first; from c the track ends after a, b');assert.deepEqual(boardingPages(index,2).map(p=>p.id).sort(),['a','b','c','p']);assert.deepEqual(boardingPages(index,4),[]);
  assert.equal(reaches(index,'a',3),true);assert.equal(reaches(index,'a',4),false);assert.equal(reaches(index,'d',1),false);
  assert.equal(startFor(index,0,3),'p');assert.equal(startFor(index,1,3),'b');assert.equal(startFor(index,0,4),null);
});
test('on the library: one boards at the page written most lately whose ride reaches the sixth station',()=>{
  const real=trainIndex(read('shelf'),read('railway')),all=boardingPages(real);
  assert.ok(all.length>=5,'rides that reach the sixth station: '+all.length);assert.equal(startFor(real,0),all[0].id);assert.equal(startFor(real,all.length),all[0].id);assert.equal(startFor(real,-1),all.at(-1).id);
  for(let i=1;i<all.length;i++)assert.ok(all[i-1].created>=all[i].created);
  for(const start of all){
    const ride=rideFrom(real,start.id);
    assert.equal(ride.last,S.stations);assert.equal(ride.ends,false);assert.equal(new Set(ride.stations.map(s=>s.id)).size,ride.stations.length);
    for(const station of ride.stations){assert.ok(station.houses.length<=S.houses);assert.ok(station.others>=0);for(const house of station.houses)assert.ok(house.minutes<=30)}
    for(let k=0;k<ride.last;k++){const part=sectionAt(ride,k);assert.ok(part.off.length<=S.riders);assert.ok(part.houses.length<=S.houses);assert.ok(part.head.length>0)}
  }
});
test('the prompt gives the stations in the order taken, as one succession nobody meant',()=>{
  const ride=rideFrom(index,'p',3),text=chainPrompt(ride,station=>'u:'+station.id),parts=text.split('\n\n');
  assert.deepEqual(ride.stations.map(s=>s.id),['p','c','a','b']);
  assert.match(parts[0],/^次の四つの記事は/);assert.match(parts[0],/乗った駅から三つ目の駅までの連なり全体は、だれも意図していません/);
  assert.equal(parts[1],'乗った駅「Pointer」\nu:p\n書いた日 1970-01-01\nx');assert.equal(parts[4],'三つ目の駅「B」\nu:b\n書いた日 1970-01-01\nx');
  assert.equal(parts.length,1+4+5+1);assert.match(parts.at(-1),/資料不足として扱ってください/);
  const bare=chainPrompt({stations:[{title:'T',created:0,excerpt:''},{title:'U',created:0,excerpt:''}]});
  assert.match(bare,/乗った駅「T」\n（本文抜粋なし）/);assert.equal(chainPrompt(null),'');assert.equal(chainPrompt({stations:[{title:'T'}]}),'');
});
