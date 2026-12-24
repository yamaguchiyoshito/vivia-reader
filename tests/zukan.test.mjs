import test from 'node:test';
import assert from 'node:assert/strict';
import {figureURL,validFigures,buildFigures,thumbURL,zukanRecords,sortRecords,naturalOrder,gridSettings,gridStyle,GRID_DEFAULTS,tidyExcerpt}
  from '../apps/reader/src/experiences/zukan/model.js';

const id=n=>n.toString(16).padStart(24,'0');
const file='https://scrapbox.io/files/0123456789abcdef01234567.png';

test('only https images on the known figure hosts are published, in id order',()=>{
  assert.equal(figureURL(file),file);
  for(const bad of ['https://example.com/a.png','https://scrapbox.io/vivia/page','https://scrapbox.io:8443/files/a.png','http://scrapbox.io/files/a.png','/files/a.png','https://user:pw@scrapbox.io/files/a.png','javascript:alert(1)',null,7])assert.equal(figureURL(bad),null);
  const shelf=[{id:id(2)},{id:id(1)},{id:id(3)}],list=new Map([[id(1),{image:file}],[id(2),{image:'https://gyazo.com/0123456789abcdef0123456789abcdef/raw'}],[id(3),{image:null}]]);
  const figures=buildFigures(shelf,list);
  assert.deepEqual(Object.keys(figures.images),[id(1),id(2)]);assert.equal(validFigures(figures),true);
  assert.equal(validFigures({schemaVersion:1,images:{[id(1)]:'https://example.com/a.png'}}),false);
  assert.equal(figureURL('https://i.ytimg.com/vi/abc/hqdefault.jpg'),'https://i.ytimg.com/vi/abc/hqdefault.jpg');
  assert.equal(validFigures({schemaVersion:2,images:{}}),false);
  assert.equal(thumbURL(file),file+'?type=thumbnail');assert.equal(thumbURL('https://gyazo.com/x/raw'),'https://gyazo.com/x/raw');
});
test('records join the shelf with links, update times and images; missing sources leave defaults',()=>{
  const shelf=[{id:id(1),title:'A',created:10,excerpt:'a'},{id:id(2),title:'B',created:null,excerpt:''}];
  const rail=[{id:id(1),title:'A',links:['B']},{id:id(2),title:'B',links:['A','b']}];
  const records=zukanRecords(shelf,rail,{schemaVersion:1,facts:{[id(1)]:[50,1,0]}},{schemaVersion:1,images:{[id(1)]:file}});
  assert.deepEqual(records,[{id:id(1),title:'A',excerpt:'a',created:10,updated:50,linked:1,image:file},
    {id:id(2),title:'B',excerpt:'',created:null,updated:null,linked:1,image:null}]);
  assert.deepEqual(zukanRecords(shelf,null,null,null).map(r=>[r.updated,r.linked,r.image]),[[null,0,null],[null,0,null]]);
});
test('sorting is by key with the title as tie-break and unknown values last',()=>{
  const r=(title,created,linked=0)=>({title,created,updated:created,linked});
  const records=[r('い',20),r('あ',20),r('う',null),r('え',5,3)];
  assert.deepEqual(sortRecords(records,'created','desc').map(x=>x.title),['あ','い','え','う']);
  assert.deepEqual(sortRecords(records,'created','asc').map(x=>x.title),['え','あ','い','う']);
  assert.deepEqual(sortRecords(records,'linked','desc').map(x=>x.title),['え','あ','い','う']);
  assert.deepEqual(sortRecords(records,'title','desc').map(x=>x.title),['え','う','い','あ']);
  assert.equal(naturalOrder('title'),'asc');assert.equal(naturalOrder('created'),'desc');
  assert.throws(()=>sortRecords(records,'views','asc'),/Unknown sort/);
  assert.equal(records[0].title,'い','The input is not reordered');
});
test('stored settings are reduced to what the controls can produce',()=>{
  assert.deepEqual(gridSettings(null),{...GRID_DEFAULTS});
  assert.deepEqual(gridSettings({columns:'5',size:'9999',ratio:'2',gap:1,sort:'title',order:'desc'}),{columns:'5',size:400,ratio:'2',gap:2,sort:'title',order:'desc'});
  assert.deepEqual(gridSettings({columns:'99',size:'x',ratio:'7',gap:null,sort:'views',order:'up'}),{...GRID_DEFAULTS,gap:2});
  assert.deepEqual(gridStyle(gridSettings(null)),{columns:'repeat(auto-fill, minmax(147px, 1fr))',ratio:'1 / 1.1',gap:'12px'});
  assert.equal(gridStyle(gridSettings({columns:4})).columns,'repeat(4, minmax(0, 1fr))');
});

test('an excerpt is read without its notation',()=>{
  assert.deepEqual(tidyExcerpt('題','`# 見出し` `## 1. 節`'),{text:'見出し 1. 節',quote:false});
  assert.deepEqual(tidyExcerpt('題','>引いた言葉。 >続き'),{text:'引いた言葉。 続き',quote:true});
  assert.deepEqual(tidyExcerpt('題','前置き。 >引いた言葉'),{text:'前置き。 引いた言葉',quote:false});
  assert.deepEqual(tidyExcerpt('題','矛盾ではなく、[* 構造をつくる]こと。'),{text:'矛盾ではなく、構造をつくること。',quote:false});
  assert.deepEqual(tidyExcerpt('題','`https://example.com/watch?v=1` `- 第1章 導入`'),{text:'第1章 導入',quote:false});
  assert.deepEqual(tidyExcerpt('題','```markdown choose a job'),{text:'choose a job',quote:false});
  assert.deepEqual(tidyExcerpt('A - B','C# と F# - の話'),{text:'C# と F# - の話',quote:false});
});

test('a repeated title is dropped only when it stands alone as the first line',()=>{
  assert.equal(tidyExcerpt('桜木花道効果','桜木花道効果 初学者が急成長する現象。').text,'初学者が急成長する現象。');
  assert.equal(tidyExcerpt('畦道サッカー','畦道サッカーとは、例えである。').text,'畦道サッカーとは、例えである。');
  assert.deepEqual(tidyExcerpt('同じ言葉','>同じ言葉'),{text:'',quote:false});
  assert.deepEqual(tidyExcerpt('題',''),{text:'',quote:false});
  assert.deepEqual(tidyExcerpt('題',undefined),{text:'',quote:false});
});
