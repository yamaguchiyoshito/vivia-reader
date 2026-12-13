import test from 'node:test';
import assert from 'node:assert/strict';
import {compile,classify,reconcile} from '../scripts/publication-manager.mjs';
const raw={id:'2026-12-13-S01',decision:'accepted',title:'知識には光源が必要である',mode:'create',body:'問いは光源である。',figure:'https://raw.githubusercontent.com/yamaguchiyoshito/vivia-reader/d890758a20cf497b2201caca46b686d21077d450/assets/observatory/2026-12-13/S01.svg'};
const e=compile(raw);
const page=(lines)=>({title:e.title,lines:[e.title,...lines].map(text=>({text}))});
test('approval and origin validation',()=>{
 assert.throws(()=>compile({...raw,decision:'held'}));
 assert.throws(()=>compile({...raw,figure:'https://example.com/image.svg'}));
 assert.equal(compile(raw).bodyHash,e.bodyHash);
});
test('new page, prior content, duplicate and exact verification',()=>{
 assert.equal(classify(e,null),'READY');
 assert.equal(classify(e,page(['別の本文'])),'TITLE_EXISTS');
 assert.equal(classify(e,page([raw.body])),'POSSIBLE_PRIOR');
 assert.equal(classify(e,page(e.body.split('\n'))),'VERIFIED');
 assert.equal(classify(e,page([...e.body.split('\n'),e.marker])),'CONFLICT');
 assert.equal(classify(e,page([e.marker])),'CONFLICT');
});
test('append must have a target, uncertain reads fail closed',async()=>{
 assert.equal(classify(compile({...raw,mode:'append'}),null),'MISSING_TARGET');
 const records=await reconcile([raw],{},{fetcher:async()=>{throw Error('network unavailable')}});
 assert.equal(records[e.id].status,'UNKNOWN');
});
test('previous approval cannot be silently altered',async()=>{
 await assert.rejects(reconcile([{...raw,body:'edited'}],{[e.id]:{bodyHash:e.bodyHash}}));
});
