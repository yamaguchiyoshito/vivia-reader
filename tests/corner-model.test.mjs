import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {CORNER_SPEC as S,sentences,voices,columns,setting,rng,nextMeeting,frameAt,cover,wallTransform,wallShown} from '../apps/reader/src/experiences/corner/model.js';

const book=(id,title,excerpt)=>({id,title,excerpt});
test('only sentences said to someone, in the page\'s own words, can wait on the wall',()=>{
  const list=voices([
    book('a','一','未来は変えられない。あなたに何を告げたい？ただの説明文である。'),
    book('b','二','>あなたの行いで全員を喜ばせることができない？'),             // a quoted page
    book('c','三','いつか君が言った言葉をまた 僕は思い出して涙に暮れる'),          // a song line, broken by spaces
    book('d','四','「どうして入学したの？'),                                      // someone else's speech
    book('e','五','君の意味は自給自足だ。Claudeは暗黒物質を発見できるのか？'),      // Latin words do not stand in a column
    book('f','六','面白い1話はなぜ難しいのか？'),
    book('g','七','あなた。'),                                                     // too short to say anything
    book('h','八','あなたに何を告げたい？'),                                        // the same sentence is kept once
    book('i','九',''),{id:'j'},null,
  ]);
  assert.deepEqual(list.map(v=>v.text),['あなたに何を告げたい？','君の意味は自給自足だ。','面白い1話はなぜ難しいのか？']);
  assert.deepEqual(list[0],{id:'a',title:'一',text:'あなたに何を告げたい？'});
  assert.deepEqual(sentences('一つ。二つ？ 三つ'),['一つ。','二つ？','三つ']);
  assert.deepEqual(voices(null),[]);
});
test('the public shelf has sentences to meet, and every one of them fits the wall',()=>{
  const list=voices(JSON.parse(readFileSync(new URL('../data/shelf.json',import.meta.url),'utf8')));
  assert.ok(list.length>=5,'voices: '+list.length);
  for(const voice of list){
    assert.ok(setting(voice.text),voice.text);
    assert.ok(!/[>\s]/.test(voice.text));
  }
});
test('a sentence is set in columns from the right and stays inside the lit wall',()=>{
  assert.deepEqual(columns('あなたに何を告げたい？').map(c=>c.join('')),['あなたに何を告げたい？']);
  assert.deepEqual(columns('これは君の唯一の強みだ。').map(c=>c.join('')),['これは君の唯一の強みだ。']);   // the full stop stays with its column
  assert.deepEqual(columns('まさかそれで全てが済むと思っているの？').map(c=>c.join('')),['まさかそれで全てが済む','と思っているの？']);
  const one=setting('あなたに何を告げたい？'),two=setting('まさかそれで全てが済むと思っているの？');
  assert.equal(one.length,11);assert.ok(one.every(m=>m.x===S.type.first));
  assert.ok(two[0].x>two[two.length-1].x,'the first column is the right one');
  for(const marks of [one,two,setting('これは君の唯一の強みだ。')])for(const m of marks){
    assert.ok(m.x-S.type.size/2>=S.wall.left&&m.x+S.type.size/2<=S.wall.right);
    assert.ok(m.y<=S.wall.top&&m.y-S.type.size>=S.wall.bottom);
  }
  assert.equal(setting('あ'.repeat(34)),null);assert.equal(setting(''),null);
});
test('most alleys end at a bare wall, and a sentence is not met twice before the others',()=>{
  const list=['あなたに何を告げたい？','君の意味は自給自足だ。','面白い1話はなぜ難しいのか？'].map((text,i)=>({id:String(i),title:'t'+i,text}));
  const random=rng(7),met=new Set();let nobody=0;const seen=[];
  for(let i=0;i<400;i++){const v=nextMeeting(list,met,random);if(v)seen.push(v.text);else nobody++}
  assert.ok(nobody>200&&nobody<280,'nobody: '+nobody);
  for(let i=0;i+3<=seen.length;i+=3)assert.equal(new Set(seen.slice(i,i+3)).size,3);
  assert.ok(nextMeeting(list,new Set(),()=>.99,S,{certain:true}));
  assert.equal(nextMeeting([],new Set(),()=>0),null);
  assert.equal(nextMeeting([{id:'x',title:'x',text:'あ'.repeat(40)}],new Set(),()=>0),null);
  const a=rng(3),b=rng(3);assert.equal(a(),b());
});
test('a step shows a frame that has arrived, and the picture covers the stage',()=>{
  assert.equal(frameAt(0,156),0);assert.equal(frameAt(1,156),155);assert.equal(frameAt(.5,156),78);
  assert.equal(frameAt(1,156,40),39);assert.equal(frameAt(-1,156),0);assert.equal(frameAt(2,156,0),0);
  const wide=cover(960,600,1440,600),tall=cover(960,600,390,700);
  assert.ok(Math.abs(wide.dw-1440)<1e-9&&wide.dh>=600&&Math.abs(wide.dy-(600-wide.dh)/2)<1e-9);
  assert.ok(Math.abs(tall.dh-700)<1e-9&&tall.dw>=390&&tall.dx<=0);
});
test('the wall of a frame becomes a transform that puts the wall\'s corners where the frame has them',()=>{
  const fit=cover(960,600,960,600),record={o:[.4,.1],x:[.6,.1],y:[.41,.7],v:['10','00']};
  const t=wallTransform(record,fit,240),w=(S.wall.right-S.wall.left)*240,h=(S.wall.top-S.wall.bottom)*240;
  const at=(x,y)=>[t[0]*x+t[2]*y+t[4],t[1]*x+t[3]*y+t[5]];
  const near=(a,b)=>assert.ok(Math.abs(a[0]-b[0])<1e-6&&Math.abs(a[1]-b[1])<1e-6,a+' / '+b);
  near(at(0,0),[384,60]);near(at(w,0),[576,60]);near(at(0,h),[393.6,420]);
  assert.equal(wallTransform({o:null,x:null,y:null},fit,240),null);
  assert.equal(wallShown(record),.25);assert.equal(wallShown({v:[]}),0);
});
test('the rendered walk, when it is in the tree, matches what the view reads',()=>{
  const url=new URL('../apps/reader/media/corner/walk.json',import.meta.url);
  if(!existsSync(url))return;
  const plan=JSON.parse(readFileSync(url,'utf8'));
  for(const [name,set] of Object.entries(plan.sets)){
    const records=plan.frames[name];
    assert.equal(records.length,set.count);
    for(let i=0;i<set.count;i++)assert.ok(existsSync(new URL('../apps/reader/media/corner/'+name+'/f'+String(i).padStart(3,'0')+'.webp',import.meta.url)),name+' '+i);
    // The wall is out of sight at the start and whole at the end.
    assert.equal(wallShown(records[0]),0);assert.equal(wallShown(records[set.count-1]),1);
    assert.ok(wallTransform(records[set.count-1],cover(set.w,set.h,set.w,set.h),240));
  }
});
