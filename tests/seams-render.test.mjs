import test from 'node:test';
import assert from 'node:assert/strict';
import {drawPanorama, knotY, seamX} from '../apps/reader/src/experiences/seams/render.js';

const pages = ['0103ab', '09be72', '003ca4'].map(id => ({id, crop: .5}));
const layout = {w: 501, h: 337, u: 147, offset: 30};

test('cuts follow ordered neighbours and stay between the two paper centres', () => {
  const {u, h, offset} = layout;
  for (let i = 1; i < pages.length; i++) {
    assert.ok(knotY(i, h) > 0 && knotY(i, h) < h);
    for (let y = 0; y <= h; y++) {
      const x = seamX(i, y, layout, pages);
      assert.ok(Math.abs(x - (offset + u * i)) < u / 2);
    }
  }
  const [a, b, c] = pages;
  const cut = order => [0, 150, h].map(y => seamX(1, y, layout, order));
  assert.deepEqual(cut([a, b, c]), cut([a, b]));
  assert.notDeepEqual(cut([a, b]), cut([b, a]));
  assert.notDeepEqual(cut([a, b]), cut([a, c]));
});

test('paper and the selected seam remain aligned when the scenery and figures are unavailable', () => {
  const stitches = [];
  let path, papers = 0;
  const ctx = {
    save() {}, restore() {}, setTransform() {}, fillRect() {}, closePath() {}, stroke() {},
    beginPath() { path = []; },
    lineTo(x, y) { path.push([x, y]); },
    clip() { papers++; },
    setLineDash() { stitches.push(path); },
    drawImage() { assert.fail('unloaded image'); }
  };
  const canvas = {getContext: () => ctx, ownerDocument: {defaultView: {devicePixelRatio: 4}}};
  const pending = {complete: false, naturalWidth: 640, naturalHeight: 480};
  drawPanorama(canvas, layout, pages, 1, false, null, new Map([[pages[0].id, pending]]));
  assert.equal(papers, pages.length);
  assert.equal(stitches.length, 1);
  assert.equal(stitches[0][0][1], 0);
  assert.equal(stitches[0].at(-1)[1], layout.h);
  for (const [x, y] of stitches[0]) assert.equal(x, seamX(2, y, layout, pages));
  assert.ok(canvas.width <= 2 * layout.w);
  drawPanorama(canvas, {w: 4800, h: 2400, u: 1600, offset: 0}, pages, 1, true, pending);
  assert.equal(stitches.length, 1, 'selecting one page adds no stitched pair');
  assert.ok(canvas.width <= 4096 && canvas.width * canvas.height <= 6_000_000);
});
