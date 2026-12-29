import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {mazeIndex,doorsFor,carried,createMaze,walk,goBack,ages,replay,recordOf,startFor,walksOf,openWalk,mazePrompt,KEPT,THIN,DOORS,corridorBox,doorPoint} from '../apps/reader/src/experiences/maze/model.js';

const read=name=>JSON.parse(readFileSync(new URL('../data/'+name+'.json',import.meta.url),'utf8'));
const index=mazeIndex({unnamed:read('unnamed-words'),named:read('named-words'),books:read('shelf'),book:read('record-book')});
const rich=[...index.pages.values()].filter(page=>page.terms.length>=3).map(page=>page.id).sort();

test('only pages that hold a word are rooms, and thin words are no doors',()=>{
  assert.ok(index.pages.size>300&&index.pages.size<index.total);
  for(const word of THIN)assert.equal(index.holders.has(word),false,word);
  for(const page of index.pages.values()){assert.ok(page.terms.length>=1);assert.equal(typeof page.title,'string')}
});

test('a small index: carried words open first, and what is behind a door is not yet walked',()=>{
  const small=mazeIndex({unnamed:{words:[{term:'水',pages:['a','b','c']},{term:'火',pages:['a','d']},{term:'風',pages:['b','d','e']}]},named:{words:[]},
    books:['a','b','c','d','e'].map(id=>({id,title:id}))});
  assert.deepEqual([...carried(small,['b'])],[['水',3],['風',3]]);
  // In a after b: 水 is carried, 火 is not.
  const doors=doorsFor(small,'a',['b'],new Set(['a','b']));
  assert.deepEqual(doors.map(d=>[d.word,d.to,d.carried]),[['水','c',true],['火','d',false]]);
  // In a after nothing: the rarer word first.
  assert.deepEqual(doorsFor(small,'a',[],new Set(['a'])).map(d=>d.word),['火','水']);
});

test('the same walk makes the same maze, and another order of the same rooms opens other doors',()=>{
  const start=rich[0],first=createMaze(index,start),again=createMaze(index,start);
  assert.deepEqual(first.rooms[0].doors.map(d=>d.word),again.rooms[0].doors.map(d=>d.word));
  let differ=0,tried=0;
  for(let i=0;i+2<rich.length&&tried<200;i+=3){
    const [a,b,c]=rich.slice(i,i+3),walked=new Set([a,b,c]);
    const one=doorsFor(index,c,[a,b],walked).map(d=>d.to).join(),other=doorsFor(index,c,[b,a],walked).map(d=>d.to).join();
    if(!one||!other)continue;
    tried++;if(one!==other)differ++;
  }
  assert.ok(tried>50);assert.ok(differ/tried>.5,'order matters in most cases: '+differ+'/'+tried);
});

test('walking digs one room, closes the doors not taken, and never overlaps what is there',()=>{
  for(const start of rich.slice(0,40)){
    const maze=createMaze(index,start);
    for(let step=0;step<25;step++){
      const room=maze.rooms[maze.current],doors=room.doors;
      if(!doors.length)break;
      assert.ok(doors.length<=DOORS);assert.equal(new Set(doors.map(d=>d.slot)).size,doors.length);
      const pick=doors[(step*7+start.length)%doors.length],others=doors.filter(d=>d!==pick).map(d=>d.word);
      const before=maze.rooms.length;assert.equal(walk(maze,pick.word),true);
      assert.equal(maze.rooms.length,before+1);assert.equal(maze.rooms.at(-1).id,pick.to);
      assert.deepEqual(room.scars.map(s=>s.word),others);assert.equal(room.doors.length,0);
      assert.equal(new Set(maze.rooms.map(r=>r.id)).size,maze.rooms.length,'no page is two rooms');
    }
    const box=r=>[r.x-r.w/2,r.x+r.w/2,r.y-r.h/2,r.y+r.h/2];
    for(let i=0;i<maze.rooms.length;i++)for(let j=i+1;j<maze.rooms.length;j++){
      const [a0,a1,a2,a3]=box(maze.rooms[i]),[b0,b1,b2,b3]=box(maze.rooms[j]);
      assert.ok(a0>b1+20||a1<b0-20||a2>b3+20||a3<b2-20,'rooms apart');
    }
    // A corridor is straight and ends on the two rooms it joins.
    for(const way of maze.ways){
      assert.ok(way.a.x===way.b.x||way.a.y===way.b.y,'straight');
      for(const [room,point] of [[maze.rooms[way.from],way.a],[maze.rooms[way.to],way.b]])
        assert.ok(Math.abs(Math.abs(point.x-room.x)-room.w/2)<1e-6||Math.abs(Math.abs(point.y-room.y)-room.h/2)<1e-6,'on the wall');
    }
  }
});

test('going back makes the doors anew from what is carried now',()=>{
  let seen=false;
  for(const start of rich.slice(0,60)){
    const maze=createMaze(index,start),first=maze.rooms[0].doors.map(d=>d.word+'>'+d.to);
    for(let i=0;i<3&&maze.rooms[maze.current].doors.length;i++)walk(maze,maze.rooms[maze.current].doors[0].word);
    if(maze.rooms.length<4)continue;
    const left=maze.current,open=maze.rooms[left].doors.map(d=>d.word);
    assert.equal(goBack(maze,0),true);assert.equal(maze.current,0);assert.equal(goBack(maze,0),false);
    assert.deepEqual(maze.rooms[left].scars.map(s=>s.word),open);assert.equal(maze.rooms[left].doors.length,0);
    assert.deepEqual(ages(maze)[0],0);assert.equal(ages(maze)[left],1);
    const now=maze.rooms[0].doors.map(d=>d.word+'>'+d.to);
    for(const door of maze.rooms[0].doors)assert.ok(!maze.rooms.some(r=>r.id===door.to));
    if(now.join()!==first.join())seen=true;
  }
  assert.ok(seen,'a room entered again opens differently');
});

test('a record replays to the same maze, and stops where it no longer fits',()=>{
  const maze=createMaze(index,rich[5]),acts=[];
  for(let i=0;i<6&&maze.rooms[maze.current].doors.length;i++){const word=maze.rooms[maze.current].doors.at(-1).word;walk(maze,word);acts.push(word)}
  goBack(maze,1);acts.push(1);
  if(maze.rooms[1].doors.length){const word=maze.rooms[1].doors[0].word;walk(maze,word);acts.push(word)}
  const again=replay(index,JSON.parse(JSON.stringify(recordOf(maze,acts))));
  assert.deepEqual(again.acts,acts);
  assert.deepEqual(again.maze.rooms.map(r=>[r.id,r.x,r.y]),maze.rooms.map(r=>[r.id,r.x,r.y]));
  assert.equal(again.maze.current,maze.current);
  const cut=replay(index,{start:rich[5],acts:[acts[0],'この言葉は無い',acts[1]]});
  assert.deepEqual(cut.acts,[acts[0]]);
  assert.equal(replay(index,{start:'no such page',acts:[]}),null);assert.equal(replay(index,null),null);
});

test('a day begins in one room, the same all day',()=>{
  const a=startFor(index,'2026-12-29');
  assert.equal(a,startFor(index,'2026-12-29'));assert.ok(index.pages.get(a).terms.length>=3);
  assert.notEqual(new Set(['2026-12-29','2026-12-30','2026-12-31','2027-01-01'].map(day=>startFor(index,day))).size,1);
  const way=corridorBox({x:0,y:0,dx:1,dy:0},{x:50,y:0});assert.deepEqual(way,{x0:0,x1:50,y0:-15,y1:15});
  assert.deepEqual(doorPoint({x:0,y:0,w:200,h:100},0),{x:100,y:-27,dx:1,dy:0});
});

test('another first room is fixed by the day and the turn, with no random number',()=>{
  const day='2026-12-29';
  assert.equal(startFor(index,day,0),startFor(index,day));assert.equal(startFor(index,day,3),startFor(index,day,3));
  assert.ok(new Set([0,1,2,3,4,5].map(turn=>startFor(index,day,turn))).size>=4);
});
test('walks are kept behind the one being walked, the unwalked ones dropped, six at most',()=>{
  assert.deepEqual(walksOf(null),{walks:[],turn:0});
  assert.deepEqual(walksOf({start:'a',acts:['x']}),{walks:[{start:'a',acts:['x']}],turn:0});   // the record of the first release
  let store=walksOf({walks:[{start:'a',acts:['x']}],turn:2});
  store=openWalk(store,{start:'b',acts:[]});assert.deepEqual(store.walks.map(w=>w.start),['b','a']);assert.equal(store.turn,2);
  store=openWalk(store,{start:'c',acts:[]});assert.deepEqual(store.walks.map(w=>w.start),['c','a']);
  store=openWalk(store,store.walks[1]);assert.deepEqual(store.walks.map(w=>w.start),['a']);
  for(let i=0;i<9;i++){store.walks[0].acts=['x'];store=openWalk(store,{start:'n'+i,acts:[]})}
  assert.equal(store.walks.length,KEPT);
});
test('the prompt carries the way in the order it was walked, with the doors not taken',()=>{
  const start=startFor(index,'2026-12-29'),maze=createMaze(index,start);
  for(let i=0;i<3&&maze.rooms[maze.current].doors.length;i++)walk(maze,maze.rooms[maze.current].doors[0].word);
  const text=mazePrompt(maze,room=>({url:'https://example.invalid/'+room.id,excerpt:'抜粋'}));
  const at=maze.rooms.map((room,i)=>text.indexOf((i+1)+'. 「'+room.title+'」'));
  assert.ok(at.every((n,i)=>n>=0&&(!i||n>at[i-1])));
  for(const room of maze.rooms.slice(1))assert.ok(text.includes('の部屋の扉「'+room.word+'」から'));
  for(const room of maze.rooms)for(const scar of room.scars)assert.ok(text.includes(scar.word));
  assert.match(text,/統合してください/);assert.ok(!text.includes('undefined'));
  assert.equal(mazePrompt(maze),mazePrompt(maze));
});
