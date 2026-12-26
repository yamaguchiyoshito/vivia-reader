import test from 'node:test';
import assert from 'node:assert/strict';
import {sectionModel,sectionWords,openness,liveWords,mended,firstWords,camera,ageWords,smallPicture,linkKey,dayOf,FRAME,DAY,CLOSE_DAYS} from '../apps/reader/src/experiences/section/model.js';

const base=Date.parse('2026-12-01T03:00:00Z')/1000;
const pages=Array.from({length:80},(_,i)=>({id:'p'+i,title:'Page '+i,excerpt:i%3?'[* 書き出し] '+i:'',image:i%5?null:'https://scrapbox.io/files/'+i+'.png'}));
const books=pages.map((page,i)=>({id:page.id,title:page.title,created:base+(i%20)*DAY+i*60}));
const landscape={pages,tags:[
  {name:'長い',ids:Array.from({length:30},(_,i)=>i)},          // used on 20 days
  {name:'短い',ids:[20,40,41,42,43]},                          // used on few days
  {name:'古い',ids:[0,1,999,-1]}                               // only at the beginning; bad indexes are dropped
]};
const railway=pages.map((page,i)=>({id:page.id,title:page.title,links:i===3?['page_4','まだ ない','まだ_ない','まだない']:i===5?['Page 3']:[]}));
const facts={p2:[base+2*DAY+5*DAY,0,0],p6:[base+6*DAY+600,0,0]};
const now=base+19*DAY+3600;

test('a word is counted by the days on which a page that carries it was written',()=>{
  const created=books.map(book=>book.created),words=sectionWords(landscape,created);
  assert.deepEqual(words.map(word=>word.days),[20,4,2]);
  assert.deepEqual(words[2].ids,[0,1]);
  assert.equal([...words[0].perDay.values()].reduce((a,b)=>a+b,0),30);
  // The mouth is open on the day of the last use and shut seven days later.
  assert.equal(openness(words[2],base-1),0);
  assert.ok(openness(words[0],now)>.9);
  assert.equal(openness(words[2],words[2].times.at(-1)+CLOSE_DAYS*DAY),0);
  assert.equal(liveWords(words,now),1);assert.equal(liveWords(words,now+30*DAY),0);
  assert.equal(dayOf(Date.parse('2026-12-01T14:59:59Z')/1000)+1,dayOf(Date.parse('2026-12-01T15:00:00Z')/1000));
});
test('every page that carries a word is one box beside the shaft of its most used word; boxes do not overlap',()=>{
  const M=sectionModel(landscape,books,railway,facts),{W,H,ground}=FRAME;
  assert.equal(M.wells.length,3);
  assert.equal(M.rooms.length,34);assert.equal(new Set(M.rooms.map(room=>room.page)).size,34);
  assert.equal(M.rooms.find(room=>room.page===20).word,0);assert.equal(M.rooms.find(room=>room.page===40).word,1);
  // Pages with no word are unlit rooms; none is a box.
  assert.equal(M.loose.length,46);assert.ok(M.loose.every(room=>room.page>=30&&![40,41,42,43].includes(room.page)));
  const all=[...M.rooms,...M.loose,...M.holes];
  for(const room of all){assert.ok(room.x1>room.x0&&room.y1>room.y0);assert.ok(room.y0>ground-12&&room.y1<H+40&&room.x1>0&&room.x0<W)}
  for(let i=0;i<all.length;i++)for(let j=i+1;j<all.length;j++){
    const a=all[i],b=all[j];
    assert.ok(a.x1<=b.x0+.01||b.x1<=a.x0+.01||a.y1<=b.y0+.01||b.y1<=a.y0+.01,'rooms '+i+' and '+j+' overlap');
  }
  // No box stands in a shaft.
  for(const room of all){
    const well=M.wells.find(w=>room.y1>w.y0&&room.y0<w.y1&&(()=>{const s=M.segAt(w,(room.y0+room.y1)/2);return room.x1>s[1]&&room.x0<s[2]})());
    assert.equal(well,undefined);
  }
  // The more days a word was used, the wider and deeper its shaft.
  assert.ok(M.wells[0].w>M.wells[1].w&&M.wells[1].w>M.wells[2].w);
  assert.ok(M.wells[0].y1-M.wells[0].y0>M.wells[1].y1-M.wells[1].y0);
  assert.equal(M.rooms[M.newest].page,19);
  assert.deepEqual(sectionModel(landscape,books,railway,facts).rooms,M.rooms);
});
test('an empty place stands beside the page that links to a page nobody has written',()=>{
  const M=sectionModel(landscape,books,railway,facts);
  // Links are compared as Cosense does: "page_4" is Page 4, and the three spellings are one unwritten page.
  assert.equal(linkKey('Page 4'),linkKey('page_4'));
  assert.deepEqual(M.holes.map(hole=>hole.page),[3]);
  const room=M.rooms.find(r=>r.page===3),hole=M.holes[0];
  assert.ok(Math.abs((hole.x0+hole.x1)/2-(room.x0+room.x1)/2)<=(room.x1-room.x0)+(hole.x1-hole.x0));
  assert.equal(M.inbound.get(linkKey('Page 3')),1);
  // Without links or update times the shafts and the boxes are still set.
  const bare=sectionModel(landscape,books,null,null);
  assert.equal(bare.rooms.length,34);assert.equal(bare.holes.length,0);assert.equal(mended(bare,2,now),false);
});
test('a page is mended when it was changed on a later day; the words on its wall lose the notation',()=>{
  const M=sectionModel(landscape,books,railway,facts);
  assert.equal(mended(M,2,now),true);assert.equal(mended(M,6,now),false);assert.equal(mended(M,2,base+3*DAY),false);
  assert.equal(firstWords(pages[1]),'書き出し] 1');assert.equal(firstWords(pages[0]),'');assert.equal(firstWords(null),'');
  assert.equal(ageWords(3600),'きょう');assert.equal(ageWords(DAY+5),'きのう');assert.equal(ageWords(4*DAY+5),'4日前');
  assert.equal(smallPicture('https://scrapbox.io/files/a.png'),'https://scrapbox.io/files/a.png?type=thumbnail');
  assert.equal(smallPicture('https://i.gyazo.com/a.png'),'https://i.gyazo.com/a.png');
});
test('the view draws back in a straight pull: the near point leaves the middle evenly with the scale',()=>{
  const near={x:900,y:400},far={x:720,y:450};
  const a=camera(0,near,far,6.5),b=camera(1,near,far,6.5);
  const close=(x,y)=>Math.abs(x-y)<1e-6;
  assert.ok(close(a.z,6.5)&&close(a.cx,900)&&close(a.cy,400));assert.ok(close(b.z,1)&&close(b.cx,720)&&close(b.cy,450));
  for(const s of [0,.25,.5,.75,1]){const c=camera(s,near,far,6.5);assert.ok(close((near.x-c.cx)*c.z,180*(6.5-c.z)/5.5))}
  for(const empty of [null,{},{pages:[],tags:[]}]){const M=sectionModel(empty,[],null,null);assert.equal(M.rooms.length,0);assert.equal(M.wells.length,0);assert.equal(M.newest,-1)}
});
