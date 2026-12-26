import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {EXPERIENCES} from '../apps/reader/src/app/experiences.js';

// DESIGN.md is one long record that every tab adds a section to, at its end. Taking main into a
// branch therefore conflicts there, and twice the conflict was settled by writing the file again
// with one section only (PR 122, PR 129): 700 lines went and no check noticed. This is that check.
const text=readFileSync(new URL('../DESIGN.md',import.meta.url),'utf8');
const headings=text.split('\n').filter(line=>/^## /.test(line));
// Tabs that were never given a section of their own name: they are written of under other headings.
// The list only shrinks. A new tab comes with its section; no section is written to satisfy this test.
const unsectioned=['wandering','rain','trail','islands','observe'];
const sectionOf=entry=>headings.find(line=>line.includes(entry.label)||line.includes('#'+entry.id));

test('the design record still begins where it began',()=>{
  assert.equal(text.split('\n')[0],'# Reader design adoption — Quiet Instruments');
  for(const kept of ['## Ambient Temporality','## Diurnal Environment','## P02A · CSS delivery contract','## View head'])
    assert.ok(headings.some(line=>line.startsWith(kept)),'Missing from DESIGN.md: '+kept);
});
test('every registered tab keeps its section in the design record',()=>{
  const missing=EXPERIENCES.filter(entry=>!unsectioned.includes(entry.id)&&!sectionOf(entry)).map(entry=>entry.id+' '+entry.label);
  assert.deepEqual(missing,[],'DESIGN.md has no "## " heading naming these tabs. If a merge was just settled, take main\'s whole file and add your section to it.');
});
test('the list of tabs without a section holds only such tabs',()=>{
  const ids=new Set(EXPERIENCES.map(entry=>entry.id));
  for(const id of unsectioned){
    assert.ok(ids.has(id),'Not a registered tab: '+id);
    assert.equal(sectionOf(EXPERIENCES.find(entry=>entry.id===id)),undefined,id+' has a section now: take it off the list');
  }
});
