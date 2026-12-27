import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {buildRecordBook,validRecordBook,writingParts,recordBookUntil} from '../apps/reader/src/data/record-book.js';
import {writingModel,layout,front} from '../apps/reader/src/experiences/traces/model.js';

const t=s=>Date.parse(s+'T12:00:00+09:00')/1000;
const line=(text,day)=>({text,created:day?t(day):undefined});
const source={kind:'cosense',project:'someone'};
const pages=[
  {id:'a',title:'認識の構造',created:t('2026-11-01'),updated:t('2026-11-05'),
    lines:[line('認識の構造','2026-11-01'),line('認識は時間の中で起こる。','2026-11-01'),line('再認識も認識。','2026-11-05')]},
  {id:'b',title:'ひらがな',created:t('2026-11-03'),updated:t('2026-11-03'),lines:[line('ひらがなだけの頁')]},
  {id:'c',title:'構造',created:t('2026-11-20'),updated:t('2026-11-20'),lines:[line('構造、構造。時間','2026-11-20')]}
];

test('the book keeps times, sizes, the order of the words and the days of the lines, and no sentence',()=>{
  const book=buildRecordBook(pages,{asOf:100,source,count:3});
  assert.equal(validRecordBook(book),true);
  assert.deepEqual(book.pages.map(p=>[p.id,p.chars,p.lines,p.days]),[['a',24,3,[[0,2],[4,1]]],['b',8,1,[[0,1]]],['c',8,1,[[0,1]]]]);
  assert.equal(book.pages[1].words,'');assert.equal(book.pages[0].words.length,6);
  const stored=JSON.stringify(book);
  for(const sentence of ['起こる','ひらがなだけ','再認識も'])assert.equal(stored.includes(sentence),false);
  assert.deepEqual(Object.keys(book.pages[0]),['id','title','created','updated','chars','lines','words','days']);
});
test('a book that is not whole is refused',()=>{
  const book=buildRecordBook(pages,{asOf:100,source,count:3}),page=book.pages[0];
  const withPage=change=>({...book,pages:[{...page,...change},...book.pages.slice(1)]});
  assert.equal(validRecordBook({...book,schemaVersion:2}),false);
  assert.equal(validRecordBook({...book,source:null}),false);
  assert.equal(validRecordBook(withPage({updated:page.created-1})),false);
  assert.equal(validRecordBook(withPage({days:[[0,1]]})),false,'the days must hold every line');
  assert.equal(validRecordBook(withPage({days:[[4,1],[0,2]]})),false);
  assert.equal(validRecordBook(withPage({words:'9'})),false);
  assert.equal(validRecordBook({...book,pages:[page,page]}),false);
});
test('覆字 is drawn from the book alone, and from another person\'s smaller book too',()=>{
  const book=buildRecordBook(pages,{asOf:100,source,count:3}),{writes,shelf}=writingParts(book);
  const model=writingModel(writes,shelf);
  assert.deepEqual(model.pages.map(p=>p.id),['a','c']);assert.equal(model.total,9);assert.equal(model.days,20);
  const place=layout(model,400,120);assert.ok(front(place,model.total).passes>0);
  // No writing at all is still a book, and the screen has nothing to write.
  const empty=buildRecordBook([pages[1]],{asOf:1,source});
  assert.equal(validRecordBook(empty),true);assert.equal(writingModel(...Object.values(writingParts(empty))).total,0);
});
test('a book cut at an earlier day is a smaller valid book of the same person',()=>{
  const stored=JSON.parse(readFileSync(new URL('../data/record-book.json',import.meta.url),'utf8'));
  assert.equal(validRecordBook(stored),true);assert.equal(stored.source.kind,'cosense');
  const first=Math.min(...stored.pages.map(p=>p.created)),week=recordBookUntil(stored,first+7*86400);
  assert.equal(validRecordBook(week),true);
  assert.ok(week.pages.length>0&&week.pages.length<stored.pages.length);
  const whole=writingModel(...Object.values(writingParts(stored))),part=writingModel(...Object.values(writingParts(week)));
  assert.ok(part.total>0&&part.total<whole.total);
  // The file holds counts only: no line of a page is longer than its title and its numbers.
  for(const page of stored.pages)assert.deepEqual(Object.keys(page),['id','title','created','updated','chars','lines','words','days']);
});
