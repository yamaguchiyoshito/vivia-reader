// Static paper collage. All geometry (including HTML hit targets) is in CSS px.
const noise = seed => {
  const x = Math.sin(seed * 17.443 + 3.117) * 16238.124;
  return x - Math.floor(x);
};
const key = page => parseInt(page.id.slice(-6), 16) || 0;

// The first inner seam is 1. Reversing the pair changes its torn edge.
export function seamX(i, y, {u, h, offset}, pages) {
  const x = offset + u * i;
  if (i === 0 || i === pages.length || !h) return x;
  const seed = key(pages[i - 1]) % 278 + key(pages[i]) % 83;
  const t = y / h;
  return x + Math.sin(t * 7 + seed) * u * .027
    + (noise(seed + Math.floor(y / 5)) - .5) * 4
    + (noise(seed + Math.floor(t * 9)) - .5) * 8
    + (t - .5) * (noise(seed + 4) - .5) * u * .22;
}

const knotHeights = [.63, .37, .61, .35, .55];
export function knotY(i, h) {
  return h * knotHeights[(i - 1) % knotHeights.length];
}

// Reuse the very same polyline for both sides of each cut and its stitches.
function trace(ctx, edge, reverse = false) {
  for (let j = 0; j < edge.length; j++) {
    const [x, y] = edge[reverse ? edge.length - 1 - j : j];
    ctx.lineTo(x, y);
  }
}

function drawSeam(ctx, edge, active) {
  ctx.save();
  ctx.beginPath();
  trace(ctx, edge);
  ctx.strokeStyle = '#29221c55';
  ctx.lineWidth = active ? 9 : 6;
  ctx.stroke();
  ctx.strokeStyle = '#fff8e7';
  ctx.lineWidth = active ? 6 : 3.5;
  ctx.stroke();
  if (active) {
    ctx.lineCap = 'round';
    ctx.lineWidth = 1.8;
    ctx.setLineDash([5, 5]);
    ctx.strokeStyle = '#9e3e2b';
    ctx.stroke();
  }
  ctx.restore();
}

function drawHarbor(ctx, harbor, {u, h}, x, seed, crop) {
  const zoom = 1.03 + .05 * noise(seed);
  const width = u * 5 * zoom, height = h * zoom;
  const left = x + u / 2 - width * crop, top = (h - height) / 2;
  ctx.drawImage(harbor, left, top, width, height);
  const sx = harbor.naturalWidth / width, sy = harbor.naturalHeight / height;
  // Sample only the small portion needed by each slightly displaced print.
  for (let j = 0; j < 25; j++) {
    const q = seed + j * 13 + 3;
    const px = x + (noise(q) - .09) * u, py = noise(q + 1) * h;
    const pw = u * (.1 + .42 * noise(q + 2)), ph = h * (.055 + .16 * noise(q + 3));
    const srcX = (px - left - u * (noise(q + 6) - .5) * .14) * sx;
    const srcY = (py - top - h * (noise(q + 7) - .5) * .067) * sy;
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate((noise(q + 5) - .5) * .119);
    ctx.drawImage(harbor, srcX, srcY, pw * sx, ph * sy, 0, 0, pw, ph);
    ctx.fillStyle = noise(q + 8) > .55 ? 'rgba(241,236,215,.14)' : 'rgba(29,38,33,.12)';
    ctx.fillRect(0, 0, pw, ph);
    ctx.strokeStyle = 'rgba(255,250,233,.53)';
    ctx.lineWidth = 1.1;
    ctx.strokeRect(0, 0, pw, ph);
    ctx.restore();
  }
}

// A paper ground remains visible before the plate loads, or if it is unavailable.
function drawPaper(ctx, {u, h}, x, seed) {
  ctx.fillStyle = noise(seed) < .5 ? '#a4ad9d' : '#b3b19f';
  ctx.fillRect(x - u * .2, 0, u * 1.4, h);
  for (let j = 0; j < 25; j++) {
    const q = seed + j * 13;
    ctx.fillStyle = j % 2 ? '#faf4db30' : '#354c3d24';
    ctx.fillRect(x + (noise(q) - .2) * u, noise(q + 1) * h,
      (.15 + .6 * noise(q + 2)) * u, (.08 + .32 * noise(q + 3)) * h);
  }
}

// Place a small contact print away from the vertical text. Never read pixels.
function drawFigure(ctx, image, {u, h}, x, seed) {
  const scale = Math.min(u * .30 / image.naturalWidth, h * .21 / image.naturalHeight);
  const width = image.naturalWidth * scale, height = image.naturalHeight * scale;
  ctx.save();
  ctx.translate(x + u * (noise(seed + 7) < .5 ? .24 : .76), h * (.18 + noise(seed + 8) * .64));
  ctx.rotate((noise(seed + 9) - .5) * .19);
  ctx.globalAlpha = .85;
  ctx.fillStyle = '#fff8e7';
  ctx.fillRect(-width / 2 - 2, -height / 2 - 2, width + 4, height + 4);
  ctx.drawImage(image, -width / 2, -height / 2, width, height);
  ctx.restore();
}

const ready = image => image?.naturalWidth > 0 && image.naturalHeight > 0 && image.complete !== false;

/** Pass decoded images only. The caller owns their lifetime and all repaint requests. */
export function drawPanorama(canvas, layout, pages, pos, single, harbor, images) {
  const {w, h, u, offset} = layout;
  if (!(w > 0 && h > 0)) return;
  const dpr = canvas.ownerDocument?.defaultView?.devicePixelRatio || 1;
  const scale = Math.min(2, dpr, 4096 / Math.max(w, h), Math.sqrt(6_000_000 / (w * h)));
  const width = Math.max(1, Math.floor(w * scale)), height = Math.max(1, Math.floor(h * scale));
  if (canvas.width !== width) canvas.width = width;
  if (canvas.height !== height) canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.setTransform(width / w, 0, 0, height / h, 0, 0);
  ctx.fillStyle = '#e3e3d4';
  ctx.fillRect(0, 0, w, h);
  if (ready(harbor) && (offset > 0 || !pages.length)) {
    ctx.save();
    ctx.globalAlpha = .17;
    ctx.drawImage(harbor, 0, 0, w, h);
    ctx.restore();
  }
  const edges = Array.from({length: pages.length + 1}, (_, i) => {
    const points = [];
    for (let y = 0; y < h; y += 4) points.push([seamX(i, y, layout, pages), y]);
    points.push([seamX(i, h, layout, pages), h]);
    return points;
  });
  pages.forEach((page, i) => {
    const x = offset + u * i, seed = key(page), image = images?.get(page.id);
    ctx.save();
    ctx.beginPath();
    trace(ctx, edges[i]);
    trace(ctx, edges[i + 1], true);
    ctx.closePath();
    ctx.clip();
    if (ready(harbor)) drawHarbor(ctx, harbor, layout, x, seed, page.crop);
    else drawPaper(ctx, layout, x, seed);
    if (ready(image)) drawFigure(ctx, image, layout, x, seed);
    const selected = pos === i || (!single && pos + 1 === i);
    ctx.fillStyle = selected ? (single ? 'rgba(252,248,233,.02)' : 'rgba(250,247,236,.9)') : 'rgba(219,216,192,.14)';
    ctx.fillRect(x - u * .25, 0, u * 1.5, h);
    ctx.restore();
  });
  for (let i = 1; i < pages.length; i++) drawSeam(ctx, edges[i], !single && i === pos + 1);
}
