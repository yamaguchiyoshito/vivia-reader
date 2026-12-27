import test from 'node:test';
import assert from 'node:assert/strict';
import {traceModel,getHits,shape,MODES} from '../apps/reader/src/experiences/traces/model.js';
const t=s=>Date.parse(s+'T12:00:00+09:00')/1000;
const books=[{id:'a',title:'認識の構造',excerpt:'認識と時間',created:t('2026-11-01')},{id:'b',title:'時間',excerpt:'認識認識',created:t('2026-11-15')},{id:'c',title:'空間',created:t('2026-12-01')},{id:'bad',title:'認識',created:null}];
test('one trace per article, normalized title and excerpt evidence, no fake dates',()=>{
 const m=traceModel([...books,books[0]],{words:[{term:'認識'}]},null,[{id:'a'}]);
 assert.equal(m.books.length,3);assert.equal(m.excluded,2);assert.equal(m.reviewed.has('a'),true);
 assert.deepEqual(m.dates,['2026-11-01','2026-11-15','2026-12-01']);
 const hits=getHits(m.books,'認識');assert.deepEqual(hits.map(h=>[h.id,h.occ,h.source,h.both]),[['a',2,'title',true],['b',2,'excerpt',false]]);
 assert.deepEqual(getHits(m.books,'存在しない語'),[]);assert.deepEqual(getHits(m.books,' '),[]);
});
test('four compositions use stable seeded geometry; erosion changes age but never shape',()=>{
 const m=traceModel(books,null,null,[]),b=getHits(m.books,'認識')[0];
 const dims=x=>[x.x,x.y,x.rot,x.fs,x.stretch,x.squash,x.slant,x.bow,x.seed];
 const a=shape(b,'layers','認識',0,m.dates);assert.deepEqual(dims(a),dims(shape(b,'layers','認識',2,m.dates)));
 const e=shape(b,'erosion','認識',2,m.dates);assert.deepEqual(dims(e),dims(a));assert.ok(e.erosion>0&&e.alpha<a.alpha);
 assert.notDeepEqual(dims(shape(b,'flow','認識',2,m.dates)),dims(a));assert.ok(shape(b,'veil','認識',2,m.dates).plate);
 for(const mode of MODES){const s=shape(b,mode.id,'認識',2,m.dates);assert.deepEqual(s,shape(b,mode.id,'認識',2,m.dates))}
 const extra=traceModel([{id:'early',title:'無関係',created:t('2026-10-01')},...books],null,null,[]);
 assert.deepEqual(dims(shape(b,'veil','認識',2,m.dates)),dims(shape({...b,di:1},'veil','認識',3,extra.dates)));
});
