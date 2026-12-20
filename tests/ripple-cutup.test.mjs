import test from 'node:test';
import assert from 'node:assert/strict';
import {cutupFragments,cutupPrompt} from '../apps/reader/src/experiences/ripple/model/cutup.js';

const seeded=seed=>()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};
const texts=['一つ目の断片。','二つ目の\n断片。','三つ目の断片。','四つ目の断片。','五つ目の断片。'];
test('fragments are cleaned, deduplicated and reordered by chance without loss',()=>{
  const list=cutupFragments([...texts,'一つ目の断片。','  ',null,'二つ目の 断片。'],seeded(7));
  assert.equal(list.length,5);
  assert.deepEqual([...list].sort(),['一つ目の断片。','二つ目の 断片。','三つ目の断片。','四つ目の断片。','五つ目の断片。'].sort());
  const orders=new Set(Array.from({length:20},(_,i)=>cutupFragments(texts,seeded(i+1)).join('|')));
  assert.ok(orders.size>5,'the order differs from copy to copy');
  assert.deepEqual(cutupFragments(texts,seeded(3)),cutupFragments(texts,seeded(3)));
  assert.deepEqual(cutupFragments([],seeded(1)),[]);
});
test('the prompt carries only fragments and asks for a cut-up, not an interpretation',()=>{
  const prompt=cutupPrompt(texts,seeded(11));
  for(const text of cutupFragments(texts,seeded(11)))assert.ok(prompt.includes('- '+text));
  assert.ok(prompt.includes('# 断片（5片）'));
  assert.ok(prompt.includes('カットアップ')&&prompt.includes('無作為')&&prompt.includes('素材にない語句を足さない'));
  assert.ok(prompt.includes('元の文を復元しない'));
  assert.ok(!/https?:\/\//.test(prompt),'no source URL leaves with the fragments');
  assert.ok(prompt.endsWith('- '+cutupFragments(texts,seeded(11)).at(-1)));
});
