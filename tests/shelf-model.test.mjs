import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {spineOf,coverOf,flatOf,arrange,tonesOf,FAMILIES,typeset,splitSubtitle,chunksOf,unitsOf,SESSION_GAP,ROW} from '../apps/reader/src/experiences/shelf/model.js';

const shelf=JSON.parse(readFileSync(new URL('../data/shelf.json',import.meta.url),'utf8'));
const spineText=s=>s.columns.map(c=>c.text).join('');
const bare=t=>t.replace(/[\s:：―—–-]/gu,'');

test('a spine keeps the whole title unless even the smallest setting overflows',()=>{
  let truncated=0;
  for(const {title} of shelf){
    const s=spineOf(title);
    assert.ok(s.columns.length>=1&&s.columns.length<=4,title);
    assert.ok(s.height+16<=ROW,title);
    if(s.truncated){truncated++;assert.ok(spineText(s).endsWith('…'),title);assert.equal(s.format,'kiku');}
    else assert.equal(bare(spineText(s)),bare(title),title);
  }
  assert.ok(truncated/shelf.length<.04,'truncated '+truncated+' of '+shelf.length);
});

test('every column fits the room it was set for',()=>{
  for(const {title} of shelf){
    const s=spineOf(title),boxed=s.pattern==='label'||s.pattern==='frame';
    const room=s.height-(s.format==='thin'?34:boxed?61:55);
    for(const c of s.columns)assert.ok(unitsOf(c.text)*(c.sub?s.subFont:s.font)<=room+.01,title+' / '+c.text);
    const inner=s.columns.reduce((w,c)=>w+(c.sub?s.subFont:s.font)*1.22,0)+s.columns.length-1;
    assert.ok(s.width>=inner+(boxed?23:17)-1,title);
  }
});

test('a book always takes the same form',()=>{
  for(const {title} of shelf.slice(0,200)){
    assert.deepEqual(spineOf(title),spineOf(title));
    assert.deepEqual(coverOf(title),coverOf(title));
    assert.deepEqual(flatOf(title),flatOf(title));
  }
  const formats=new Set(shelf.map(b=>spineOf(b.title).format)),patterns=new Set(shelf.map(b=>spineOf(b.title).pattern));
  assert.equal(formats.size,5);assert.equal(patterns.size,6);
});

test('lines break between words, not inside them',()=>{
  const latin=spineOf('Clap Your Hands Say Yeah');
  for(const c of latin.columns)for(const word of c.text.split(' '))assert.ok('Clap Your Hands Say Yeah'.split(' ').includes(word),c.text);
  assert.ok(chunksOf('学習成果には、新たな').every(c=>!/^[、。]/u.test(c)));
  assert.ok(chunksOf('役割（要素）の内部').every(c=>!/[（]$/u.test(c)&&!/^[）]/u.test(c)));
  const long=typeset('あ'.repeat(200),150);
  assert.equal(long.truncated,true);assert.ok(long.columns.at(-1).text.endsWith('…'));
});

test('a trailing parenthesis or the part after a colon is a subtitle',()=>{
  assert.deepEqual(splitSubtitle('T2D2（Time to Double Density）'),['T2D2','（Time to Double Density）']);
  assert.deepEqual(splitSubtitle('Detroit: Become Human'),['Detroit','Become Human']);
  assert.equal(splitSubtitle('Dumbperson / JAWS'),null);
  assert.equal(splitSubtitle('認識合わせのコスト'),null);
  const s=spineOf('Detroit: Become Human');
  assert.deepEqual(s.columns.map(c=>c.sub),[false,true]);assert.ok(s.subFont<s.font);
});

test('a cover shows a long title as type and a short one with art',()=>{
  const long=coverOf('学習成果には、新たな学習機会を与えるまで観測できないものがある');
  assert.equal(long.layout,'type');assert.ok(long.lines>=6);
  assert.ok(shelf.some(b=>coverOf(b.title).layout==='art'));
});

test('a day splits into clusters at a 90 minute silence and keeps every book once',()=>{
  const at=m=>m*60000,list=[0,5,10,95,96,300,301,302,303,304].map((m,i)=>({title:'本'+i,at:at(m)}));
  const clusters=arrange(list);
  assert.equal(SESSION_GAP,at(90));
  assert.equal(clusters.length,2);
  assert.ok(clusters.every(c=>c[0].kind==='cover'));
  const seen=clusters.flat().flatMap(i=>i.kind==='pile'?i.members:[i.index]);
  assert.deepEqual(seen,list.map((_,i)=>i));
  assert.equal(arrange([{title:'a',at:null},{title:'b',at:null}]).length,1);
  for(const pile of clusters.flat().filter(i=>i.kind==='pile'))assert.ok(pile.members.length>=2&&pile.members.length<=3);
});

test('a cluster is bound in one colour family and its cover takes the deep tone',()=>{
  const at=m=>m*60000,list=[0,5,10,110,111,300,301,302,303,304].map((m,i)=>({title:'本'+i,at:at(m)}));
  const tones=tonesOf(list),family=t=>FAMILIES.findIndex(f=>f.includes(t));
  assert.equal(tones.length,list.length);
  const groups=[[0,1,2],[3,4],[5,6,7,8,9]].map(g=>g.map(i=>family(tones[i])));
  for(const g of groups)assert.equal(new Set(g).size,1);
  assert.notEqual(groups[0][0],groups[1][0]);assert.notEqual(groups[1][0],groups[2][0]);
  for(const i of [0,3,5])assert.equal(tones[i],FAMILIES[family(tones[i])][0]);
  assert.deepEqual(tonesOf(list.slice(0,4)),tones.slice(0,4));
  assert.deepEqual(tonesOf([]),[]);
});

test('every tone keeps 4.5:1 between print and cover',()=>{
  const lum=h=>{const c=[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)/255).map(v=>v<=.03928?v/12.92:((v+.055)/1.055)**2.4);return .2126*c[0]+.7152*c[1]+.0722*c[2];};
  for(const [cover,print] of FAMILIES.flat()){
    const a=lum(cover),b=lum(print);
    assert.ok((Math.max(a,b)+.05)/(Math.min(a,b)+.05)>=4.5,cover+' '+print);
  }
});
