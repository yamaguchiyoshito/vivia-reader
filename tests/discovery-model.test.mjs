import test from 'node:test';
import assert from 'node:assert/strict';
import {ARRIVAL,PARTING_MS,FRAGMENT_CHARS,HISTORY_LIMIT,PHRASE_LIMIT,arrival,collisionPrompt,drawPair,fragment,restoreHistory,stepHistory,titlePhrases,titleSimilarity,unjoined}
  from '../apps/reader/src/experiences/discovery/model.js';

const page=(id,title,links=[])=>({id,title,links});
const sequence=values=>{let i=0;return()=>values[i++%values.length]};

test('a pair is two pages the author did not join and whose titles do not share their wording',()=>{
  const a=page('a','分類学の歴史'),b=page('b','ラセターとは友人です');
  assert.equal(unjoined(a,b),true);
  assert.equal(unjoined(page('a','分類学の歴史',['ラセターとは友人です']),b),false);
  assert.equal(unjoined(a,page('b','ラセターとは友人です',['分類学の歴史'])),false);
  assert.equal(unjoined(a,page('c','分類学の歴史の続き')),false);
  assert.equal(unjoined(a,page('d','分類学の歴史')),false);
  assert.equal(titleSimilarity('abc','abc'),1);assert.equal(titleSimilarity('abc','xyz'),0);
});
test('the draw is by chance alone, never repeats a page inside a pair and avoids the pair just shown',()=>{
  const pages=[page('a','あさ'),page('b','ひる'),page('c','よる'),page('d','ゆめ')];
  assert.deepEqual(drawPair(pages,sequence([0,0])),['a','b']);
  assert.deepEqual(drawPair(pages,sequence([0,0]),['a','b']),['c','d']);
  for(let seed=0;seed<50;seed++){
    let state=seed+1;const random=()=>(state=(state*48271)%2147483647)/2147483647;
    const pair=drawPair(pages,random);assert.notEqual(pair[0],pair[1]);
  }
  assert.equal(drawPair([page('a','あさ')]),null);
  assert.equal(drawPair([page('a','あさ',['ひる']),page('b','ひる')]),null);
  // Two pages only: the pair comes back rather than nothing.
  assert.deepEqual(drawPair([page('a','あさ'),page('b','ひる')],sequence([0]),['a','b']),['a','b']);
});
test('history returns to pairs already met and never offers a choice',()=>{
  let count=0;const draw=()=>['p'+count++,'q'+count];
  let history=stepHistory({pairs:[],at:-1},1,draw);
  assert.deepEqual(history,{pairs:[['p0','q1']],at:0});
  assert.equal(stepHistory(history,-1,draw),history);
  history=stepHistory(history,1,draw);history=stepHistory(history,-1,draw);
  assert.equal(history.at,0);
  const forward=stepHistory(history,1,()=>{throw Error('a met pair must not be drawn again')});
  assert.deepEqual(forward.pairs[forward.at],['p1','q2']);
  for(let i=0;i<HISTORY_LIMIT+5;i++)history=stepHistory({...history,at:history.pairs.length-1},1,draw);
  assert.equal(history.pairs.length,HISTORY_LIMIT);assert.equal(history.at,HISTORY_LIMIT-1);
  assert.equal(stepHistory(history,1,()=>null),history);
});
test('saved history keeps only pairs whose pages still exist; the earlier saved shape is ignored',()=>{
  const has=id=>id!=='gone';
  assert.deepEqual(restoreHistory({pairs:[['a','b'],['a','gone'],['c','c'],['c','d'],'x'],at:9},has),{pairs:[['a','b'],['c','d']],at:1});
  assert.deepEqual(restoreHistory({pairs:[['a','b'],['c','d']],at:0},has),{pairs:[['a','b'],['c','d']],at:0});
  assert.deepEqual(restoreHistory({seed:'a',items:['b'],at:0,past:[]},has),{pairs:[],at:-1});
  assert.deepEqual(restoreHistory(null,has),{pairs:[],at:-1});
});
test('a title breaks between phrases and never inside a word',()=>{
  const join=title=>titlePhrases(title).join('|');
  assert.equal(join('野生の世界では、手遅れになって命を落とすくらいならば、早とちりした方がはるかにマシ'),
    '野生の|世界では、|手遅れになって|命を|落とすくらいならば、|早とちりした|方がはるかに|マシ');
  assert.equal(join('ラセターとは友人です'),'ラセターとは|友人です');
  assert.equal(join('確信度が校正されていても、誤りを選別できるとは限らない'),'確信度が|校正されていても、|誤りを|選別できるとは|限らない');
  assert.equal(join('アンドレイ・タルコフスキー『惑星ソラリス』'),'アンドレイ・|タルコフスキー|『惑星|ソラリス』');
  assert.equal(join('Dance for Two'),'Dance |for |Two');
  for(const title of ['分類学の歴史','あなた自身がファンタージエンで経験する変化だけを持ち出すことができるのです','KID FRESINO “TWO TONE feat. piz”',''])
    assert.equal(titlePhrases(title).join(''),title);
  assert.ok(PHRASE_LIMIT>=6);
  // Without a segmenter the title is left whole and the browser breaks it as usual.
  assert.deepEqual(titlePhrases('分類学の歴史',null),['分類学の歴史']);
});
test('the fragment is the opening of the body, cut before it concludes',()=>{
  const long='分類学の歴史は、人間が世界の差異を認識し、秩序を発見し、まだ知らないものの存在を予測できるようになるまでの歴史である。';
  const cut=fragment(long);
  assert.equal(Array.from(cut).length,FRAGMENT_CHARS+1);assert.ok(cut.endsWith('…'));assert.ok(long.startsWith(cut.slice(0,-1)));
  assert.equal(fragment('>私はピクサーのラセターとは友人です。'),'私はピクサーのラセターとは友人です。');
  assert.equal(fragment('#家族語'),'');assert.equal(fragment('#家族語 うちだけの言葉'),'うちだけの言葉');
  assert.equal(fragment(''),'');assert.equal(fragment(null),'');
});
test('the first pair takes its time, later pairs do not, and reduced motion starts at rest',()=>{
  assert.ok(ARRIVAL.first.settleMs>ARRIVAL.later.settleMs);
  assert.ok(ARRIVAL.first.wordDelayMs>=ARRIVAL.first.settleMs);assert.ok(ARRIVAL.later.wordDelayMs>=ARRIVAL.later.settleMs);
  assert.equal(arrival('first',false),ARRIVAL.first);assert.equal(arrival('later',false),ARRIVAL.later);
  assert.deepEqual(arrival('first',true),{settleMs:0,wordDelayMs:0});assert.deepEqual(arrival('still',true),{settleMs:0,wordDelayMs:0});
  assert.deepEqual(arrival('still',false),{settleMs:0,wordDelayMs:0});assert.deepEqual(arrival('unknown',false),{settleMs:0,wordDelayMs:0});
});
test('a pair met before returns sooner and from nearer, and parting is shorter than any approach',()=>{
  assert.equal(arrival('again',false),ARRIVAL.again);assert.equal(ARRIVAL.again.near,true);assert.ok(!ARRIVAL.later.near);
  assert.ok(ARRIVAL.again.settleMs<ARRIVAL.later.settleMs);assert.ok(ARRIVAL.again.wordDelayMs<ARRIVAL.later.wordDelayMs);
  assert.ok(PARTING_MS<ARRIVAL.again.settleMs);
});
test('reduced motion changes pairs with a fade and without movement',()=>{
  for(const kind of ['later','again','fade']){const pace=arrival(kind,true);assert.equal(pace.settleMs,0);assert.ok(pace.fadeMs>0&&pace.fadeMs<=200);}
  assert.equal(arrival('still',true).fadeMs,undefined);assert.equal(arrival('first',true).fadeMs,undefined);
});
test('the copied text asks for a collision in both directions, not for a bridge',()=>{
  const text=collisionPrompt({title:'A題',url:'https://example.test/a',body:'Aの抜粋'},{title:'B題',url:'https://example.test/b',body:''});
  assert.match(text,/^次の二つの記事は、書いた本人がつないでいない、偶然に選ばれた組です。/);
  assert.match(text,/橋を架けるのではなく、二つをぶつけてください/);
  assert.match(text,/記事A「A題」\nhttps:\/\/example\.test\/a\nAの抜粋/);
  assert.match(text,/記事B「B題」\nhttps:\/\/example\.test\/b\n（本文抜粋なし）/);
  assert.match(text,/記事Aの見方で記事Bを読み替える/);assert.match(text,/記事Bの見方で記事Aを読み替える/);
  assert.match(text,/噛み合わないまま残してください/);assert.match(text,/問いを一つだけ/);
  assert.doesNotMatch(text,/間に、もう1本/);
  assert.match(text,/記事から読み取れることと、あなたの仮説を区別してください。抜粋がない箇所は資料不足として扱ってください。$/);
});
