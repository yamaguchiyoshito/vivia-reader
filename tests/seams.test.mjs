import test from 'node:test';
import assert from 'node:assert/strict';
import {createSeamHistory, seamStore, SEAM_KEY, SEAM_LIMIT} from '../apps/reader/src/data/seams.js';
import {seamModel, seamPrompt, stripLayout} from '../apps/reader/src/experiences/seams/model.js';
import {EXPERIENCES} from '../apps/reader/src/app/experiences.js';

const shelf = [
  {id:'6b0bb0d3c12e51d0d44f5f1a', title:'夢の断片記憶', excerpt:'新しい本文。'},
  {id:'b', title:'Ｂ面', excerpt:'ある日の一節。'},
  {id:'c', title:'C', excerpt:'窓から見る。'},
  {id:'d', title:'D', excerpt:'海の向こう。'},
  {id:'e', title:'E', excerpt:'水曜日。'},
  {id:'f', title:'空のページ', excerpt:''}
];
const ids = pages => pages.map(p => p.id);

test('the trail keeps each opened wording, updates only the last consecutive visit, and is document-local', () => {
  const h = createSeamHistory();
  h.append('b', '一行目\n二行目');
  const before = h.snapshot();
  h.append('b', '一行目\n二行目');
  assert.equal(h.revision, 1);
  h.append('b', '次の一節');
  h.append('c');
  h.append('b', '再訪');
  assert.deepEqual(ids(h.snapshot()), ['b','c','b']);
  assert.equal(before[0].text, '一行目\n二行目');
  assert.deepEqual(seamModel({shelf}).personal(h.snapshot()).map(p => p.text), ['次の一節','窓から見る。','再訪']);
  assert.deepEqual(createSeamHistory().snapshot(), []);
  h.undo();
  assert.deepEqual(ids(h.snapshot()), ['b','c']);
  h.clear();
  assert.deepEqual(h.snapshot(), []);
});

test('only the last twelve entries remain, and unavailable pages do not become fabricated excerpts', () => {
  const h = createSeamHistory();
  for (let i = 0; i < 13; i++) h.append(String(i));
  assert.equal(SEAM_LIMIT, 12);
  assert.equal(h.snapshot().length, SEAM_LIMIT);
  assert.equal(h.snapshot()[0].id, '1');
  h.append('f');
  const current = seamModel({shelf}).personal(h.snapshot());
  assert.deepEqual(ids(current), ['f']);
  assert.equal(current[0].line, '空のページ');
  assert.equal(current[0].text, '');
});

test('the same sample papers acquire different neighbours without quoting a removed phrase', () => {
  const {a, b, search} = seamModel({shelf});
  assert.equal(a.length, 5);
  assert.deepEqual(ids(b), [a[3].id,a[0].id,a[2].id,a[4].id,a[1].id]);
  for (const page of a) assert.ok(b.includes(page));
  assert.equal(a[0].line, '新しい本文。');
  const {c, shuffle} = seamModel({shelf});
  assert.deepEqual(ids(c), [a[1].id,a[3].id,a[0].id,a[4].id,a[2].id]);
  const pairs = list => list.slice(1).map((page, i) => [list[i].id, page.id].sort().join());
  const fresh = pairs(c).filter(pair => !pairs(a).includes(pair) && !pairs(b).includes(pair));
  assert.equal(fresh.length, 2, 'C shows the two pairs that A and B never join');
  assert.deepEqual(ids(search(' b面 ')), ['b']);
  assert.deepEqual(ids(search('向こう')), ['d']);
  assert.deepEqual(ids(search('存在しない')), []);
});

test('a shuffle keeps the same papers, changes the order on the table, and leaves the samples alone', () => {
  const m = seamModel({shelf});
  const before = ids(m.a);
  let shown = m.a;
  for (let i = 0; i < 40; i++) {
    const next = m.shuffle(shown);
    assert.deepEqual(ids(next).sort(), before.slice().sort());
    assert.notDeepEqual(ids(next), ids(shown));
    shown = next;
  }
  assert.deepEqual(ids(m.a), before);
  // A generator that would return the same order every time still moves the papers.
  assert.notDeepEqual(ids(m.shuffle(m.a, () => .999)), before);
  assert.equal(seamModel({shelf: shelf.slice(0, 1)}).shuffle().length, 1);
});

test('direct links in either direction count even without a citation, while missing data is unknown', () => {
  const m = seamModel({shelf, connections:{edges:{c:{b:null}}}, figures:{images:{
    b:'https://example.com/image.png', c:'https://scrapbox.io/files/photo.png'
  }}});
  assert.equal(m.direct('b','c'), true);
  assert.equal(m.direct('c','b'), true);
  assert.equal(m.direct('b','d'), false);
  assert.equal(seamModel({shelf}).direct('b','c'), null);
  assert.equal(m.a[1].image, null);
  assert.equal(m.a[2].image, 'https://scrapbox.io/files/photo.png?type=thumbnail');
});

test('the trail is kept on the device, read back, and a broken or refused store is an empty one', () => {
  const map = new Map();
  const storage = {getItem: k => map.get(k) ?? null, setItem: (k, v) => map.set(k, v), removeItem: k => map.delete(k)};
  const first = createSeamHistory(seamStore(storage));
  first.append('b', '窓の一節');
  first.append('c');
  assert.deepEqual(createSeamHistory(seamStore(storage)).snapshot(), [{id:'b', text:'窓の一節'}, {id:'c', text:''}]);
  first.undo();
  assert.deepEqual(ids(createSeamHistory(seamStore(storage)).snapshot()), ['b']);
  first.clear();
  assert.equal(map.has(SEAM_KEY), false);
  map.set(SEAM_KEY, JSON.stringify({entries: [{id:'b', text:'x'}, {id:7}, null, {id:'c', text:'y'.repeat(5000)},
    ...Array.from({length: SEAM_LIMIT + 3}, (_, i) => ({id:'p' + i, text:''}))]}));
  const restored = createSeamHistory(seamStore(storage)).snapshot();
  assert.equal(restored.length, SEAM_LIMIT);
  assert.equal(restored.at(-1).id, 'p' + (SEAM_LIMIT + 2));
  map.set(SEAM_KEY, '{broken');
  assert.deepEqual(createSeamHistory(seamStore(storage)).snapshot(), []);
  const refused = {getItem() { throw new Error('denied'); }, setItem() { throw new Error('denied'); }, removeItem() {}};
  const h = createSeamHistory(seamStore(refused));
  h.append('b');
  assert.deepEqual(ids(h.snapshot()), ['b']);
});

test('the text carried out names both passages in order, says whether the author linked them, and asks no bridge', () => {
  const a = {title:'一', text:'はじめの一節。'}, b = {title:'二', text:''};
  const text = seamPrompt(a, b, {direct: false, url: t => 'https://example.test/' + t});
  assert.ok(text.indexOf('一つめ「一」') < text.indexOf('二つめ「二」'));
  assert.ok(text.includes('https://example.test/一') && text.includes('はじめの一節。') && text.includes('（本文抜粋なし）'));
  assert.ok(text.includes('リンクはありません'));
  assert.ok(seamPrompt(a, b, {direct: true}).includes('リンクがあります'));
  assert.ok(!/リンク/.test(seamPrompt(a, b).split('\n\n')[0]));
  assert.ok(!text.includes('橋'));
});

test('swapping the neighbour keeps the paper that is being read and loses none', () => {
  const m = seamModel({shelf});
  for (const pos of [0, 1, 2, 3]) {
    for (const r of [0, .5, .999, 1]) {
      const next = m.swapNeighbour(m.a, pos, () => r);
      assert.equal(next[pos].id, m.a[pos].id);
      assert.notEqual(next[pos + 1].id, m.a[pos + 1].id);
      assert.deepEqual(next.map(p => p.id).sort(), m.a.map(p => p.id).sort());
    }
  }
  assert.deepEqual(m.swapNeighbour(m.a.slice(0, 2), 0).map(p => p.id), m.a.slice(0, 2).map(p => p.id));
});

test('a pair fits on a narrow screen and all papers stay inside the scrollable strip', () => {
  for (const width of [264, 343, 540, 1200]) {
    for (let count = 0; count <= SEAM_LIMIT; count++) {
      const {u, w, offset} = stripLayout(width, 360, count);
      assert.ok(u * 2 <= width && w >= width && offset >= 0);
      assert.ok(offset + count * u <= w + 1e-6);
    }
  }
});

test('the shelf suffices without optional indices, but aborted or missing shelf loads do not mount', async () => {
  const plan = EXPERIENCES.find(e => e.id === 'seams').data;
  const offline = new Error('offline');
  const ctx = {async snapshot(name) { if (name === 'shelf') return shelf; throw offline; }};
  assert.deepEqual(await plan.load(ctx), {shelf, connections:null, figures:null});
  await assert.rejects(plan.load(ctx, AbortSignal.abort()), offline);
  await assert.rejects(plan.load({async snapshot() { throw offline; }}), offline);
});
