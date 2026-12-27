// The twelve day views open with the same quiet row: the tab already names the view,
// so the heading stays for assistive technology and is not painted.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const ROW='display:flex;align-items:center;flex-wrap:nowrap;justify-content:flex-start;gap:0 12px;min-height:var(--vv-head-row,44px);margin:0 0 var(--vv-head-gap,8px);padding:0;border:0;background:none';
const HIDDEN='position:absolute;width:1px;height:1px;margin:-1px;padding:0;border:0;overflow:hidden;clip-path:inset(50%);white-space:nowrap';
const SUMMARY='flex:1 1 0;min-width:0;margin:0;font:var(--vv-head-text,12px/1.5 system-ui);font-variant-numeric:tabular-nums;color:var(--vv-head-ink,currentColor);text-align:left';
const views={rail:'路線',map:'地図',strata:'堆層',zukan:'図鑑',garden:'石庭',branches:'冬梢',section:'断面',cities:'群街',wall:'巨壁',shelf:'書架',trail:'道筋',islands:'浮島',discovery:'発見'};
const source=name=>readFileSync(new URL(`../apps/reader/src/experiences/${name}/index.js`,import.meta.url),'utf8');

test('the twelve day views share one head row and do not paint their name',()=>{
  for(const [name,title] of Object.entries(views)){
    const text=source(name);
    for(const [part,rule] of Object.entries({ROW,HIDDEN,SUMMARY}))assert.equal(text.split(rule).length,2,`${name}: ${part} appears once`);
    assert.ok(text.includes(`'${title}'`)||text.includes(`<h2>${title}</h2>`),`${name}: the heading stays in the document`);
  }
});

test('the shared values are declared once on the page',()=>{
  const base=readFileSync(new URL('../apps/reader/src/styles/base.css',import.meta.url),'utf8');
  assert.match(base,/:root\{--vv-head-inset:8px;--vv-head-row:44px;--vv-head-gap:8px;--vv-head-text:12px\/1\.5 var\(--vv-sans\);--vv-head-ink:var\(--vv-muted\)\}/);
});
