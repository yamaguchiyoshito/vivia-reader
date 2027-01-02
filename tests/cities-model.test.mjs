import test from 'node:test';
import assert from 'node:assert/strict';
import {cityModel,citySays,plainSentence,journey,cityScene,plain,folds,facePages,passage,plainDepth,sheetLeaving,sheetArriving,rng,FRAME,FACE,VAST,cityPrompt} from '../apps/reader/src/experiences/cities/model.js';

const page=(id,title,...links)=>({id,title,links});
const chain=(prefix,count)=>Array.from({length:count},(_,i)=>page(prefix+i,prefix+' '+i,...(i+1<count?[prefix+' '+(i+1)]:[])));
const railway=[
  page('a1','Pair One','pair_two'),page('a2','pair two'),                                   // titles compare as Cosense compares them
  page('m1','Mutual A','Mutual B'),page('m2','Mutual B','Mutual A'),
  page('h0','Hub'),...[1,2,3,4].map(i=>page('h'+i,'Spoke '+i,'Hub')),                        // four pages point at one
  page('o0','Giver','Taken 1','Taken 2','Taken 3'),...[1,2,3].map(i=>page('o'+i,'Taken '+i)), // one page points at three
  ...chain('road',5),
  page('f0','Fork 0','Fork 1'),page('f1','Fork 1','Fork 2','Fork 3'),page('f2','Fork 2','Fork 4'),page('f3','Fork 3'),page('f4','Fork 4'),
  page('r0','Ring 0','Ring 1'),page('r1','Ring 1','Ring 2'),page('r2','Ring 2','Ring 0'),
  page('u0','Unbuilt 0','Unbuilt 1','not yet','Nor This','nor_this','or that'),page('u1','Unbuilt 1','not yet'),
  ...chain('vast',VAST+11),
  page('l1','Alone'),page('l2','Also alone','Also alone'),page('bad'),null,{id:'x'}
];
const shelf=[{id:'road0',excerpt:'>引用の行\n#tag\nこれは道の最初のページの文です。続きの文。'},{id:'h1',excerpt:'短い'},{id:'u0',excerpt:'句点のない一行だけの書き出し'}];
const model=cityModel(railway,shelf),by=kind=>model.cities.filter(city=>city.kind===kind);

test('pages that link to each other are one city; pages that link to nothing are the plain',()=>{
  assert.equal(model.cities.length,9);
  assert.deepEqual(model.lone.map(p=>p.id),['l1','l2']);
  assert.equal(model.cities.reduce((sum,city)=>sum+city.n,0)+model.lone.length,model.pages);
  assert.ok(model.cities.every((city,i,all)=>!i||all[i-1].n>=city.n),'largest first');
  assert.deepEqual(cityModel(null,null),{cities:[],lone:[],pages:0});
});
test('the shape of the links decides the kind of city, and every cluster has a kind',()=>{
  assert.deepEqual(by('pair').map(c=>[c.pages.map(p=>p.id),c.mutual]),[[['a1','a2'],0],[['m1','m2'],1]]);
  assert.deepEqual(by('gather').map(c=>[c.pages[0].id,c.n,c.inward]),[['h0',5,true],['o0',4,false]]);
  const [fork,road]=by('line');
  assert.deepEqual([road.n,road.steps,road.forks],[5,4,0]);assert.deepEqual(road.pages.map(p=>p.id),['road0','road1','road2','road3','road4']);
  assert.deepEqual([fork.n,fork.steps,fork.forks],[5,3,1]);assert.equal(fork.aside.filter(Boolean).length,1);
  assert.deepEqual(by('ring').map(c=>c.n),[3]);
  const [unbuilt]=by('unbuilt');
  assert.deepEqual(unbuilt.unwritten,[{word:'not yet',pages:2},{word:'Nor This',pages:1},{word:'or that',pages:1}]);
  const [vast]=by('vast');assert.equal(vast.n,VAST+11);assert.equal(vast.steps,VAST+10);
});
test('a city says what it is in counts, and one plain sentence of its own pages',()=>{
  assert.equal(citySays(by('pair')[0]),'二軒だけの街。片方だけが、もう片方を指しています。');
  assert.equal(citySays(by('pair')[1]),'二軒だけの街。互いを指しています。');
  assert.equal(citySays(by('gather')[0]),'みなが一つを指す街。5ページ。真ん中の一枚は題名だけ。');
  assert.equal(citySays(by('gather')[1]),'一つがみなを指す街。4ページ。真ん中の一枚は題名だけ。');
  assert.equal(citySays(by('line')[1]),'道が一本だけの街。5ページ、端から端まで4歩。');
  assert.equal(citySays(by('line')[0]),'道が分かれる街。5ページ、いちばん長い道は3歩。');
  assert.equal(citySays(by('ring')[0]),'互いを指し合う街。3ページ。');
  assert.equal(citySays(by('unbuilt')[0]),'建っていない家のほうが多い街。2ページ、まだ書かれていない言葉3。');
  assert.equal(citySays(by('vast')[0]),'端の見えない街。51ページ、端から端まで50歩。');
  assert.deepEqual(by('line')[1].sentence,{text:'これは道の最初のページの文です。',id:'road0',title:'road 0'});
  assert.equal(by('unbuilt')[0].sentence.text,'句点のない一行だけの書き出し');
  assert.equal(by('gather')[0].sentence,null);   // too short to be a sentence
  for(const none of [null,'','>引用だけの書き出しです。','#tag','短い','https://example.com/ の説明がここに書かれている。','列\t列\t列の表がここにある'])assert.equal(plainSentence(none),null);
});
test('the journey reaches every city once, and does not repeat a kind while another waits',()=>{
  const order=journey(model.cities,rng(3));
  assert.deepEqual([...order].sort((a,b)=>a-b),model.cities.map((_,i)=>i));
  assert.notDeepEqual(order,journey(model.cities,rng(4)));
  const kinds=order.map(i=>model.cities[i].kind);
  for(let i=1;i<kinds.length-2;i++)assert.notEqual(kinds[i],kinds[i-1],'kinds take turns: '+kinds.join(' '));
  assert.deepEqual(journey([],rng(1)),[]);
});
test('every page of a city stands in its picture, and the picture is inside finite bounds',()=>{
  for(const narrow of [false,true])for(const city of model.cities){
    const scene=cityScene(city,narrow),{W,H}=FRAME[narrow?'narrow':'wide'];
    assert.equal(scene.W,W);assert.equal(scene.H,H);assert.ok(scene.layers.length>0,city.kind);
    for(const layer of scene.layers){
      assert.ok(layer.box.every(Number.isFinite),city.kind+' box');
      for(const shape of layer.shapes)assert.ok(shape.points.length>=6&&shape.points.every(Number.isFinite),city.kind+' shape');
    }
    const stand=scene.anchors.filter(a=>a.id).map(a=>a.id).sort();
    if(city.kind==='vast')assert.deepEqual(stand,facePages(city,Math.floor(folds(city)/2))[0].map(p=>p.id).sort());
    else assert.deepEqual(stand,city.pages.map(p=>p.id).sort(),city.kind);
    for(const a of scene.anchors)assert.ok(a.x>-W*.2&&a.x<W*1.2&&a.y>-H*.2&&a.y<H*1.2,city.kind+' anchor inside');
    assert.deepEqual(cityScene(city,narrow),scene,'the same city is the same picture');
  }
});
test('a city of one road has one sheet a page; an unbuilt city presses its unwritten words; a pair shows who points',()=>{
  const road=cityScene(by('line')[1]);assert.equal(road.layers.length,5);assert.ok(road.layers.every(l=>!l.press));
  const unbuilt=cityScene(by('unbuilt')[0]);
  assert.equal(unbuilt.layers.filter(l=>l.press).length,1);assert.equal(unbuilt.anchors.filter(a=>a.word).length,3);
  const windows=scene=>scene.layers.map(l=>l.shapes.filter(s=>s.hole).length>0);
  assert.deepEqual(windows(cityScene(by('pair')[0])),[false,true]);   // the pointed-at sheet is laid first and has no window
  assert.deepEqual(windows(cityScene(by('pair')[1])),[true,true]);
  const ring=cityScene(by('ring')[0]);assert.equal(ring.layers.length,4);assert.ok(ring.layers[3].again);   // the first sheet closes the ring
  const bowl=cityScene(by('gather')[0]);assert.ok(bowl.layers.every(l=>l.around));assert.equal(bowl.text.middle,true);
});
test('the long sheet is read one fold at a time and holds every page once',()=>{
  const [vast]=by('vast'),count=folds(vast);
  assert.equal(count,Math.ceil(vast.n/(FACE[0]+FACE[1])));
  const all=Array.from({length:count},(_,f)=>facePages(vast,f)).flat(2);
  assert.deepEqual(all.map(p=>p.id),vast.pages.map(p=>p.id));
  assert.deepEqual(facePages(vast,-1),[[],[]]);assert.deepEqual(facePages(vast,count),[[],[]]);
  const first=cityScene(vast,false,0),second=cityScene(vast,false,1);
  assert.deepEqual(first.anchors.map(a=>a.id),facePages(vast,0)[0].map(p=>p.id));
  assert.deepEqual(second.anchors.map(a=>a.id),facePages(vast,1)[0].map(p=>p.id));
  assert.equal(cityScene(vast,false,.5).anchors.length>=0,true);
});
test('the plain presses a few near pages with their titles and never more pages than there are',()=>{
  const lone=Array.from({length:200},(_,i)=>({id:'p'+i,title:i%3?'短い題名 '+i:'これはとても長くて隣の題名に重なってしまう題名です '+i}));
  for(const narrow of [false,true]){
    const field=plain(lone,narrow,5),near=narrow?3:5;
    assert.equal(field.titles.length,near);assert.equal(new Set(field.titles.map(t=>t.id)).size,near);
    assert.ok(field.titles.every(t=>t.title.length<=16),'short titles stand near');
    assert.ok(field.layers.every(l=>l.press));
    assert.equal(field.layers.filter(l=>l.title).length,near);
    assert.notDeepEqual(plain(lone,narrow,6).titles.map(t=>t.id),field.titles.map(t=>t.id));
  }
  const few=plain(lone.slice(0,4),false,1);
  assert.equal(few.titles.length,4);assert.equal(few.layers.length,4);
  assert.deepEqual(plain([],false).layers,[]);
});
test('leaving, the nearest sheet goes first; arriving, the farthest comes first; the plain shows between',()=>{
  const plan=passage(7,3);
  assert.ok(plan.out>0&&plan.begin>0&&plan.total>plan.begin);
  assert.deepEqual(sheetLeaving(6,7,0),[0,true]);
  assert.ok(sheetLeaving(6,7,.6)[0]>sheetLeaving(0,7,.6)[0],'the nearest sheet is further gone');
  assert.deepEqual(sheetLeaving(0,7,plan.out+.01),[1,false]);
  assert.deepEqual(sheetArriving(2,3,plan.begin,plan.begin),[1,false]);
  assert.ok(sheetArriving(0,3,plan.begin+.5,plan.begin)[0]<sheetArriving(2,3,plan.begin+.5,plan.begin)[0],'the farthest sheet is nearer its place');
  assert.deepEqual(sheetArriving(2,3,plan.total,plan.begin),[0,true]);
  assert.equal(plainDepth(0,plan,true,true),0);assert.equal(plainDepth(plan.total,plan,true,true),0);
  assert.ok(plainDepth(plan.begin,plan,true,true)>.9);
  // stopping at the plain: it stays; leaving it: it is there from the start
  const stay=passage(7,0);assert.equal(plainDepth(stay.total,stay,true,false),1);
  const leave=passage(0,3);assert.equal(plainDepth(0,leave,false,true),1);assert.equal(leave.out,0);
});

test('the copy icon carries the city: its pages oldest first, what points at what, and the unwritten words',()=>{
  const rail=[page('p1','Later','Earlier','Not Yet','not_yet','Other word'),page('p2','Earlier','not yet'),page('p3','Third','Later')];
  const books=[{id:'p1',created:1767000000,excerpt:'あとのページの書き出し。\n二行目。'},{id:'p2',created:1766000000,excerpt:'>写した文'},{id:'p3',created:1768000000,excerpt:''}];
  const [city]=cityModel(rail,books).cities;
  const text=cityPrompt(city,one=>'https://example.test/'+encodeURIComponent(one.title));
  assert.ok(text.startsWith('次の 3 ページは、一人の書き手が別々の日に書いたものです。この 3 ページは、互いへのリンクをたどると一つにつながり'));
  assert.ok(text.includes('街を区切ったのは本人ではなく、リンクをたどった結果です。'));
  const at=part=>text.indexOf(part);
  assert.ok(at('1. 「Earlier」')>0&&at('1. 「Earlier」')<at('2. 「Later」')&&at('2. 「Later」')<at('3. 「Third」'),'oldest first');
  assert.ok(text.includes('2. 「Later」\nhttps://example.test/Later\n書いた日 2025-12-29\n指しているページ 1\n指している、まだ書かれていない言葉 ［Not Yet］［Other word］\nあとのページの書き出し。 二行目。'));
  assert.ok(text.includes('1. 「Earlier」\nhttps://example.test/Earlier\n書いた日 2025-12-18\n指しているページ なし\n指している、まだ書かれていない言葉 ［not yet］\n>写した文'));
  assert.ok(text.includes('3. 「Third」\nhttps://example.test/Third\n書いた日 2026-01-10\n指しているページ 2\n（本文抜粋なし）'));
  assert.ok(text.includes('まだ書かれていない言葉が 2 あります。リンクだけがあり、ページはありません。\n［not yet］ 指しているページ 1、2\n［Other word］ 指しているページ 2'),'a word is counted once, as Cosense compares titles');
  assert.ok(text.includes('5. この街に欠けている一ページを、一つだけ選んでください。3 の言葉の一つでも、4 の前提でも'));
  assert.ok(text.includes('新しく作らずに、その番号を挙げてください。'));
  assert.ok(!/欠けているのは|答えは/.test(text),'the text does not say what is missing');
});
test('a city with no unwritten word asks where the links do not hold; a long city carries one fold and says so',()=>{
  const pair=by('pair')[0],text=cityPrompt(pair);
  assert.ok(text.includes('この街には、指しているのにまだ書かれていない言葉はありません。'));
  assert.ok(text.includes('3. リンクがあるのに、指す側と指される側で話がつながっていない所を挙げてください。'));
  assert.ok(text.includes('5. この街に欠けている一ページを、一つだけ選んでください。4 の前提でも'));
  assert.ok(!text.includes('書いた日'),'no shelf, no day');
  const [vast]=by('vast'),count=FACE[0]+FACE[1],part=cityPrompt(vast,()=>'',0);
  assert.ok(part.startsWith('次の '+count+' ページは、一人の書き手が別々の日に書いたものです。この書き手のページのうち '+vast.n+' ページは'));
  assert.ok(part.includes('ここに載せるのは、その中で隣り合う '+count+' ページだけです。'));
  assert.equal((part.match(/^\d+\. 「/gm)||[]).length,count);
  assert.ok(part.includes('指している、ここに載せていない街のページ 「'),'a link that leaves the fold is named, not numbered');
  assert.ok(part.includes('5. 街のこの一角に欠けている一ページ'));
  assert.notEqual(cityPrompt(vast,()=>'',1),part);
  assert.equal(cityPrompt(null),'');assert.equal(cityPrompt({book:[{}]}),'');
});
