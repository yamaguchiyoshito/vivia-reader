import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {FRONT,moment,shade,wrap,passageOf,shuffled,lightsOf,fieldView} from '../apps/reader/src/front/model.js';
import {luminosity} from '../apps/reader/src/experiences/galaxy/model.js';
import {createExperienceLifecycle} from '../apps/reader/src/app/lifecycle.js';
import {EXPERIENCES,resolveRoute} from '../apps/reader/src/app/experiences.js';

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');

test('the page begins as letters on paper and ends as letters at night',()=>{
  const start=moment(0),end=moment(1),middle=moment(.5);
  assert.deepEqual([start.first,start.second,start.grains,start.night],[1,0,0,0]);
  assert.deepEqual([end.first,end.second,end.grains,end.night],[0,1,0,1]);
  assert.deepEqual([middle.first,middle.second,middle.grains,middle.night],[0,0,1,1]);
  assert.deepEqual(shade(0,'paper'),FRONT.day.paper);assert.deepEqual(shade(1,'ink'),FRONT.night.ink);
  assert.deepEqual([start.markDay,start.markNight,end.markDay,end.markNight],[1,0,0,1]);
});
test('only the scroll decides what is shown, and it never goes back on the way down',()=>{
  let before=moment(0);
  for(let i=1;i<=200;i++){
    const now=moment(i/200);
    assert.ok(now.night>=before.night&&now.first<=before.first&&now.second>=before.second,'step '+i);
    assert.deepEqual(now,moment(i/200));
    before=now;
  }
  assert.deepEqual(moment(-1),moment(0));assert.deepEqual(moment(2),moment(1));
});
test('a passage is broken into lines that never begin with closing punctuation',()=>{
  const lines=wrap('人に気づかせるために説明するのではなく、気づけるだけの差分を作る。',()=>10,190);
  assert.equal(lines.join(''),'人に気づかせるために説明するのではなく、気づけるだけの差分を作る。');
  for(const line of lines)assert.ok(!'。、'.includes(line[0]),line);
  assert.deepEqual(wrap('あいう。',()=>10,30),['あいう。']);
  assert.deepEqual(wrap('',()=>10,30),[]);
});
test('a passage is one sentence that fits, or nothing',()=>{
  assert.equal(passageOf({quote:['欲求が先にあり、それを満たすために能力を獲得するとは限らない。']}),'欲求が先にあり、それを満たすために能力を獲得するとは限らない。');
  assert.equal(passageOf({quote:['短い。']}),null);
  assert.equal(passageOf({quote:['あ'.repeat(FRONT.longest+1)]}),null);
  assert.equal(passageOf({quote:['一行目である。','二行目である。']}),null);
  assert.equal(passageOf(null),null);
});
test('shuffling keeps every page and leaves the list as it was',()=>{
  const list=[1,2,3,4,5],out=shuffled(list,()=>.3);
  assert.deepEqual(list,[1,2,3,4,5]);assert.deepEqual([...out].sort(),list);
});
test('there is one light for every page, and its brightness is its links',()=>{
  const galaxy=JSON.parse(read('data/galaxy.json')),field=lightsOf(galaxy,luminosity);
  assert.equal(field.lights.length,galaxy.stars.length);
  const links=new Array(galaxy.stars.length).fill(0);
  for(const [a,b] of galaxy.lines){links[a]++;links[b]++}
  const most=Math.max(...links);
  field.lights.forEach((light,i)=>{
    assert.equal(light.links,links[i]);
    assert.ok(Math.abs(light.light-luminosity(links[i])/luminosity(most))<1e-9);
    assert.ok(light.near>=0&&light.near<=1);
    if(!links[i])assert.equal(light.light,0);
  });
  assert.equal(lightsOf(null),null);assert.equal(lightsOf({stars:[['a','A',0,0]],frames:[[1]]}),null);
});
test('the lights are seen from inside: they reach past every edge of the screen',()=>{
  const field=lightsOf(JSON.parse(read('data/galaxy.json')),luminosity);
  for(const [width,height] of [[1440,900],[390,844],[768,1024]]){
    const view=fieldView(field,width,height);
    const xs=field.lights.map(l=>view.x+l.x*view.scale),ys=field.lights.map(l=>view.y+l.y*view.scale);
    assert.ok(Math.min(...xs)<0&&Math.max(...xs)>width&&Math.min(...ys)<0&&Math.max(...ys)>height,width+'x'+height);
    const inside=xs.filter((x,i)=>x>=0&&x<=width&&ys[i]>=0&&ys[i]<=height).length;
    assert.ok(inside>field.lights.length*.2,'enough lights are on the screen at '+width);
  }
});
test('the front page is not a screen: it has no tab, and an unknown address still opens 試読',()=>{
  assert.ok(!EXPERIENCES.some(entry=>entry.id==='front'||entry.id===''));
  assert.equal(resolveRoute('').entry.id,'shidoku');
  const html=read('apps/reader/index.html');
  assert.match(html,/<div id="front" hidden><\/div>/);
  assert.match(html,/<a class="wordmark" href="#" aria-label="vivia\.">/);
  assert.match(read('apps/reader/src/app/shell.js'),/className:'wordmark',href:'#','aria-label':'vivia\.'/);
});
test('the front page says nothing about the Reader and lists none of its screens',()=>{
  const source=read('apps/reader/src/front/index.js')+read('apps/reader/src/front/model.js');
  const written=[...source.matchAll(/el\(doc,'[a-z0-9]+',[^,)]+,'([^']*)'\)/g)].map(match=>match[1]);
  assert.deepEqual(written,['vivia.','vivia.']);
  assert.ok(!/EXPERIENCES|PACKS/.test(source));
});
test('resting the screens suspends the selected one and keeps it for the next selection',async()=>{
  const mounted=[],lifecycle=createExperienceLifecycle({mount:async entry=>{mounted.push(entry.id)},onError(){}});
  const panel={replaceChildren(){}};
  await lifecycle.select({id:'a'},panel);
  assert.equal(lifecycle.state('a'),'active');
  lifecycle.rest();assert.equal(lifecycle.state('a'),'suspended');
  lifecycle.rest();
  await lifecycle.select({id:'a'},panel);
  assert.equal(lifecycle.state('a'),'active');assert.deepEqual(mounted,['a']);
  const pending=lifecycle.select({id:'b'},panel);lifecycle.rest();await pending;
  assert.equal(lifecycle.state('b'),'unmounted');
});
