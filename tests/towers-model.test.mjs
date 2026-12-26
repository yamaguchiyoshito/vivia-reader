import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {namedIn,buildNamedWords,validNamedWords,cityModel,cityLayout,viewOf,nearPose,mist,namedOn,usedSince,headline,termKey} from '../apps/reader/src/experiences/towers/model.js';

const id=n=>n.toString(16).padStart(24,'0');
test('a word is named by the writer\'s own wish, or by a plain naming that points at its thing',()=>{
  const terms=lines=>namedIn(['title',...lines]).map(word=>word.term);
  assert.deepEqual(terms(['この状態を「静かな余白の力」と呼びたい。']),['静かな余白の力']);
  assert.deepEqual(terms(['[* 遅れて届く理解]と名づけたい']),['遅れて届く理解']);
  assert.deepEqual(terms(['これを「省かれた手間の蓄え（Saved Effort）」と呼ぶことを提案したい。']),['省かれた手間の蓄え']);
  assert.deepEqual(terms(['これを、仮に「先回りの懐かしさ」と呼ぶ。']),['先回りの懐かしさ']);
  // A plain "is called" with nothing pointing at its thing is a general statement.
  assert.deepEqual(terms(['一般に、この現象は「先回りの懐かしさ」と呼ぶ。']),[]);
  // Somebody else's name, a passive, an example, a quotation, code and tables are not this library's naming.
  for(const line of ['著者はこれを「持続の厚み」と呼びたいと述べる。','これは「持続の厚み」と呼ばれている。と呼びたい','例えばこれを「持続の厚み」と呼びたい。','> これを「持続の厚み」と呼びたい。','code:これを「持続の厚み」と呼びたい。'])
    assert.deepEqual(terms([line]),[],line);
  // The title line is not read, a word is taken once, and the English reading is kept apart.
  assert.deepEqual(namedIn(['これを「題の言葉たち」と呼びたい']),[]);
  const [word,...rest]=namedIn(['t','これを「省かれた手間の蓄え（Saved Effort）」と呼びたい。次の文。','これを「省かれた手間の蓄え」と呼びたい。']);
  assert.equal(rest.length,0);assert.equal(word.en,'Saved Effort');assert.equal(word.sentence,'これを「省かれた手間の蓄え（Saved Effort）」と呼びたい。');
  for(const bad of [null,undefined,'x',{}])assert.deepEqual(namedIn(bad),[]);
});
const pages=[
  {id:id(1),title:'a',created:100,lines:['a','これを「静かな余白の力」と呼びたい。']},
  {id:id(2),title:'b',created:200,lines:['b','静かな 余白の力 がここでも働く。これを「遅れて届く理解」と呼びたい。']},
  {id:id(3),title:'c',created:50,lines:['c','静かな余白の力という語は、名づける前からあった。']},
  {id:id(4),title:'d',created:300,lines:['d','これを「静かな余白の力」と呼びたい。これを「間」と呼びたい。「間」は大事。']},
  {id:id(5),title:'e',created:400,lines:['e','これを「余白感」と呼びたい。']},
  {id:id(6),title:'f',created:500,lines:['f','余白感がある。']}
];
test('a word belongs to the page that named it first, and only later pages count as uses',()=>{
  const data=buildNamedWords(pages,999);
  assert.ok(validNamedWords(data));assert.equal(data.asOf,999);
  assert.deepEqual(data.words.map(word=>word.term),['静かな余白の力','遅れて届く理解','余白感']);
  // The earlier page is not a use; spaces are ignored as Cosense ignores them; the naming page is not its own use.
  assert.deepEqual(data.words[0].uses,[id(2),id(4)]);assert.equal(data.words[0].page,id(1));
  assert.deepEqual(data.words[1].uses,[]);
  // Two characters are no name (「間」); a word too short to look for is kept as a tower and never counted as used.
  assert.deepEqual(data.words[2].uses,[]);
  for(const bad of [null,{},{schemaVersion:2,asOf:1,words:[]},{schemaVersion:1,asOf:1,words:[{term:'x',en:'',sentence:'',page:'nope',uses:[]}]}])assert.equal(validNamedWords(bad),false);
});
const shelf=pages.map(({id,title,created})=>({id,title,created}));
test('the city joins words to the shelf, newest first, and bridges a naming page that uses another word',()=>{
  const model=cityModel(buildNamedWords(pages,999),shelf);
  assert.deepEqual(model.words.map(word=>word.term),['余白感','遅れて届く理解','静かな余白の力']);
  assert.equal(model.used,1);assert.deepEqual(model.bridges,[[2,1]]);
  assert.deepEqual(model.words[2].uses.map(use=>use.title),['b','d']);
  assert.equal(headline(model),'名づけた言葉は 3。そのあと使われたのは 1。');
  assert.equal(usedSince(model.words[2]),'そのあと 2 ページがこの言葉を使った');assert.equal(usedSince(model.words[0]),'そのあと、この言葉を使ったページはない');
  // A page that is gone takes its word, or its use, with it; bad data is an empty city, not an error.
  const fewer=cityModel(buildNamedWords(pages,999),shelf.filter(book=>book.id!==id(1)&&book.id!==id(4)));
  assert.deepEqual(fewer.words.map(word=>word.term),['余白感','遅れて届く理解']);
  for(const bad of [null,{},[]]){const empty=cityModel(bad,shelf);assert.equal(empty.words.length,0);assert.equal(headline(empty),'名づけた言葉は、まだ見つかっていません。');assert.deepEqual(cityLayout(empty),{towers:[],corridors:[]})}
  assert.equal(namedOn(Date.UTC(2026,11,21,16)/1000),'12月22日に名づけた');
});
test('every word is one tower; the stored index gives the same city each time',()=>{
  const data=JSON.parse(readFileSync(new URL('../data/named-words.json',import.meta.url),'utf8')),books=JSON.parse(readFileSync(new URL('../data/shelf.json',import.meta.url),'utf8'));
  assert.ok(validNamedWords(data));
  const model=cityModel(data,books.books??books),layout=cityLayout(model);
  assert.ok(model.words.length>0);assert.equal(layout.towers.length,model.words.length);
  assert.deepEqual(cityLayout(model),layout);
  assert.equal(new Set(model.words.map(word=>termKey(word.term))).size,model.words.length);
  layout.towers.forEach((tower,i)=>{
    assert.equal(tower.index,i);assert.ok(tower.x1>tower.x0&&tower.z1>tower.z0&&tower.x0*tower.side>0);
    for(let k=1;k<tower.shape.length;k++)assert.ok(tower.shape[k][0]>tower.shape[k-1][0]);
    // A word that later pages used stands on the rows beside the void, where its rooms can be seen.
    if(model.words[i].uses.length)assert.equal(tower.row,0);
  });
  // Towers on one row do not stand inside one another.
  for(const a of layout.towers)for(const b of layout.towers)if(a.index<b.index&&a.side===b.side&&a.row===b.row)assert.ok(a.z1<=b.z0||b.z1<=a.z0);
  // A corridor joins exactly the pairs the record gives, between two towers that face each other.
  assert.equal(layout.corridors.length,model.bridges.length);
  for(const c of layout.corridors){assert.ok(c.x0<0&&c.x1>0);assert.ok(model.bridges.some(([a,b])=>c.pair.includes(a)&&c.pair.includes(b)))}
  // No private line reaches the stored sentences.
  for(const word of data.words)assert.doesNotMatch(word.sentence,/元のChatGPT会話|chatgpt\.com\/c\//i);
});
test('the view keeps verticals vertical, stands in front of a chosen tower, and mist grows with distance and depth',()=>{
  const wide=viewOf(1440,900),tall=viewOf(390,520);
  assert.equal(wide.tall,false);assert.equal(tall.tall,true);
  const tower={x0:-180,x1:-100,z0:600,z1:680,side:-1,shape:[[100,0],[170,.15]]};
  for(const view of [wide,tall]){
    const pose=nearPose(tower,view),d=tower.z0-pose.z,sx=view.CX+(-140-pose.x)*view.F/d,sy=view.CY-(100-pose.y)*view.F/d;
    assert.ok(d>=200&&d<=260);assert.ok(sx>0&&sx<view.W/2,'a left tower stays left of the middle');assert.ok(sy>0&&sy<view.H/2,'the top of the shaft is in the upper half');
  }
  assert.equal(mist(0,0),0);assert.ok(mist(0,3000)>mist(0,500));assert.ok(mist(-500,300)>mist(0,300));assert.ok(mist(-5000,1e6)<=1);
});
