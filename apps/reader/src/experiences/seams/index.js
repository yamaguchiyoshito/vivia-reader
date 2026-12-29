import {SEAM_LIMIT} from '../../data/seams.js?v=seams3';
import {attachFullscreen} from '../../runtime/fullscreen/view.js?v=full1';
import {seamModel, seamPrompt, stripLayout} from './model.js?v=seams3';
import {drawPanorama, seamX, knotY} from './render.js?v=seams3';
import {sheet} from './style.js?v=seams3';

const css = sheet + `
.head{display:flex;align-items:center;flex-wrap:nowrap;justify-content:flex-start;gap:0 12px;min-height:var(--vv-head-row,44px);margin:0 0 var(--vv-head-gap,8px);padding:0;border:0;background:none}
.head h2{position:absolute;width:1px;height:1px;margin:-1px;padding:0;border:0;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.head p{flex:1 1 0;min-width:0;margin:0;font:var(--vv-head-text,12px/1.5 system-ui);font-variant-numeric:tabular-nums;color:var(--vv-head-ink,currentColor);text-align:left}
`;

const paths = {
  close:'M6 6L18 18M6 18L18 6',
  info:'M12 8V8.2 M12 11V17 M21.5 12A9.5 9.5 0 1 1 2.5 12 A9.5 9.5 0 1 1 21.5 12',
  prev:'M15 5L8 12L15 19',
  next:'M9 5L16 12L9 19',
  external:'M14 4H20V10M20 4L10 14 M10 6H5V19H18V14',
  plus:'M12 4V20 M4 12H20',
  undo:'M8 5L3 10L8 15 M3 10H15A5 5 0 0 1 15 20H12',
  carry:'M9 9V5H19V16H15 M5 9H15V20H5Z',
  swap:'M4 8H17M13 4L17 8L13 12 M20 16H7M11 12L7 16L11 20',
  shuffle:'M3 7H7L15 17H21 M3 17H7L9.5 13.9 M12.5 10.1L15 7H21 M18 4L21 7L18 10 M18 14L21 17L18 20'
};
function icon(name){return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+paths[name]+'"/></svg>'}

const markup = `
<header class="head">
  <h2>継目</h2><p id="help"></p>
  <button id="info" class="icon" aria-label="読み方" title="読み方"></button>
</header>
<div id="scroll">
  <div id="strip" role="group" aria-label="左から順に並ぶ紙片と継ぎ目">
    <canvas id="land" aria-hidden="true"></canvas>
    <div id="hands"></div>
    <div id="meet" aria-hidden="true"><p class="meet tail" id="tail"></p><p class="meet lead" id="lead"></p></div>
    <div id="mist" hidden>
      <p>まだ、紙片がありません。</p>
      <button id="begin" class="cta">最初の一節を選ぶ</button>
    </div>
  </div>
</div>
<div id="bar">
  <div class="ctl">
    <div role="group" aria-label="紙片の並び" class="segment">
      <button data-mode="a">見本 A</button><button data-mode="b">見本 B</button><button data-mode="c">見本 C</button><button data-mode="random" id="shuffle" class="icon" aria-label="ランダムな並び" title="ランダムな並び"></button><button data-mode="self">自分の順</button>
    </div>
    <span class="caption" id="guide"></span>
  </div>
  <div class="actions">
    <button id="undo" class="icon" title="最後の一枚を外す" aria-label="最後の一枚を外す" hidden></button>
    <button id="pick" class="cta"></button>
  </div>
</div>
<div id="read">
  <div class="pairhead">
    <button class="icon" id="prev"></button><div id="kind"></div><button class="icon" id="next"></button>
  </div>
  <div id="lines" aria-live="polite" aria-atomic="true"></div>
  <p id="said" class="caption" role="status"></p>
</div>
<div class="foot">
  <span id="note" class="caption"></span>
  <button id="erase" hidden>自分の並びを消す</button>
</div>
<dialog aria-labelledby="dtitle" id="dialog">
  <div class="dialogbar">
    <h2 id="dtitle"></h2><button class="icon" id="close" aria-label="閉じる"></button>
  </div>
  <div class="modalbody" id="dbody"></div>
</dialog>`;

export function mountSeams(panel, data, {signal, lifecycle, seamHistory, sourceURL}) {
  const doc = panel.ownerDocument, view = doc.defaultView;
  const node = (tag, cls, text) => {
    const el = doc.createElement(tag);
    if (cls) el.className = cls;
    if (text !== undefined) el.textContent = text;
    return el;
  };
  const host = node('section'), root = host.attachShadow({mode: 'open'});
  const scene = node('div', 'seams');
  scene.innerHTML = markup;
  root.append(node('style', '', css), scene);
  panel.replaceChildren(host);
  const $ = id => root.getElementById(id);
  const dialog = $('dialog'), strip = $('strip'), scroll = $('scroll');
  attachFullscreen({scene, head: scene.querySelector('.head'), root, signal, lifecycle, sheet: true,
    label: '継目', blocked: () => dialog.open, doc});
  for (const key of ['close', 'info', 'prev', 'next', 'undo', 'shuffle']) $(key).innerHTML = icon(key);

  const model = seamModel(data), images = new Map();
  const modes = scene.querySelectorAll('[data-mode]');
  let mode = 'a', pages = [], personal = [], revision = -1, pos = 0, single = false;
  let pieces = [], joints = [], layout, plate;

  function paint() {
    if (layout && lifecycle.active) drawPanorama($('land'), layout, pages, pos, single, plate, images);
  }
  function image(src) {
    const img = new view.Image();
    img.decoding = 'async';
    img.referrerPolicy = 'no-referrer';
    img.addEventListener('load', paint, {once: true, signal});
    img.src = src;
    return img;
  }
  // A, B and 自分の順 are cut from the harbour, C from the walled town. Fetch the second only when asked for.
  const plates = new Map();
  function plateFor(name) {
    if (!plates.has(name)) plates.set(name, image(new URL('./assets/seams/' + name + '.webp', doc.baseURI).href));
    return plates.get(name);
  }
  plate = plateFor('harbor');
  function syncImages() {
    const shown = new Set(pages.map(p => p.id));
    for (const [id, img] of images) {
      if (shown.has(id)) continue;
      img.removeEventListener('load', paint);
      images.delete(id);
    }
    for (const p of pages) if (p.image && !images.has(p.id)) images.set(p.id, image(p.image));
  }

  function buildStrip() {
    $('hands').replaceChildren();
    pieces = [];
    joints = [];
    pages.forEach((p, i) => {
      const piece = node('button', 'seam-piece');
      piece.setAttribute('aria-label', '紙片 ' + (i + 1) + '　' + p.title + 'を読む');
      const leaf = node('span', 'leaf', p.line);
      leaf.style.setProperty('--angle', ((p.crop - .5) * 5) + 'deg');
      piece.append(leaf);
      piece.onclick = () => select(i, true);
      pieces.push(piece);
      $('hands').append(piece);
      if (i + 1 === pages.length) return;
      const joint = node('button', 'seam-joint');
      joint.setAttribute('aria-label', '継ぎ目 ' + (i + 1) + '　' + p.title + ' と ' + pages[i + 1].title + ' を読む');
      joint.onclick = () => select(i, false);
      joints.push(joint);
      $('hands').append(joint);
    });
    syncImages();
  }

  function resize() {
    if (!lifecycle.active || !scroll.clientWidth) return;
    layout = stripLayout(scroll.clientWidth, strip.clientHeight, pages.length);
    const {w, h, u, offset} = layout;
    strip.style.width = w + 'px';
    pieces.forEach((piece, i) => {
      piece.style.left = (offset + i * u) + 'px';
      piece.style.width = u + 'px';
      const leaf = piece.firstElementChild;
      leaf.style.fontSize = Math.max(14, Math.min(19, (h - 54) / (Array.from(pages[i].line).length * 1.07))) + 'px';
      leaf.style.top = (i % 2 ? '70%' : '30%');
      leaf.style.transform = 'translate(-50%, ' + (i % 2 ? '-70%' : '-30%') + ') rotate(var(--angle))';
    });
    joints.forEach((joint, i) => {
      const y = knotY(i + 1, h);
      joint.style.left = seamX(i + 1, y, layout, pages) + 'px';
    });
    // The end of one passage and the start of the next share a line across the tear.
    const open = !single && pages.length > 1;
    $('meet').hidden = !open;
    pieces.forEach((piece, i) => piece.classList.toggle('open', open && (i === pos || i === pos + 1)));
    if (open) {
      const tail = $('tail'), lead = $('lead'), row = parseFloat(view.getComputedStyle(tail).lineHeight) || 28;
      const left = offset + pos * u, pad = Math.min(22, u * .09), edge = 14;
      const lean = Math.abs(seamX(pos + 1, edge, layout, pages) - seamX(pos + 1, h - edge, layout, pages)) / 2 + 12;
      const place = y0 => {
        const x = seamX(pos + 1, y0, layout, pages);
        tail.style.left = (left + pad) + 'px';
        tail.style.width = Math.max(40, x - lean - left - pad) + 'px';
        tail.style.bottom = (h - y0 - row / 2) + 'px';
        tail.style.maxHeight = (Math.floor((y0 + row / 2 - edge) / row) * row) + 'px';
        lead.style.left = (x + lean) + 'px';
        lead.style.width = Math.max(40, left + 2 * u - pad - x - lean) + 'px';
        lead.style.top = (y0 - row / 2) + 'px';
        lead.style.maxHeight = (Math.floor((h - y0 + row / 2 - edge) / row) * row) + 'px';
      };
      // Start a little under the middle; move the shared line only as far as both passages need.
      place(Math.round(h * .56));
      const above = tail.firstElementChild.offsetHeight, below = lead.scrollHeight;
      const low = above - row / 2 + edge, high = h - below + row / 2 - edge;
      const y0 = low <= high ? Math.min(high, Math.max(low, h * .56)) :
        Math.min(h * .66, Math.max(h * .34, h * above / (above + below)));
      place(Math.round(y0));
      const cutTail = tail.firstElementChild.offsetHeight > tail.clientHeight + 2;
      const cutLead = lead.scrollHeight > lead.clientHeight + 2;
      tail.classList.toggle('cut', cutTail);
      lead.classList.toggle('cut', cutLead);
      // What does not fit on the papers is printed whole under them.
      $('lines').classList.toggle('whole', !cutTail && !cutLead);
    } else $('lines').classList.remove('whole');
    scroll.scrollLeft = offset + u * (pos + (single ? .5 : 1)) - scroll.clientWidth / 2;
    paint();
  }

  function print(page, bare) {
    const article = node('article', 'textpiece');
    const link = node('a', 'src', page.title);
    link.href = sourceURL(page.title);
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.insertAdjacentHTML('beforeend', icon('external'));
    const row = node('div', 'srcrow');
    row.append(link);
    if (bare) article.classList.add('bare');
    article.append(node('p', 'seam-text', page.text || '抜粋がありません。題名から元記事を開けます。'), row);
    return article;
  }
  function select(index, one) {
    const n = pages.length;
    pos = index;
    single = one;
    $('mist').hidden = !!n;
    $('read').hidden = !n;
    $('lines').replaceChildren();
    $('said').textContent = '';
    if (!n) {
      $('help').textContent = '試読で本文を開くか、ここで一節を選びます。';
      resize();
      return;
    }
    $('help').textContent = n === 1 ? '次の一節を選ぶと、継ぎ目ができます。' :
      '破れ目を押すと、そこで出会う二つの一節を続けて読めます。紙片を押すと一節だけを読めます。';
    const count = single ? n : n - 1, name = single ? '紙片' : '継ぎ目';
    $('prev').disabled = pos === 0;
    $('next').disabled = pos === count - 1;
    for (const key of ['prev', 'next']) {
      $(key).title = (key === 'prev' ? '前の' : '次の') + name;
      $(key).setAttribute('aria-label', $(key).title);
    }
    const p = pages[pos], q = pages[pos + 1];
    let label = p.opened ? '試読で開いた一節' : p.text ? '記事の抜粋' : '題名のみ';
    if (!single) {
      const direct = model.direct(p.id, q.id);
      label = direct === null ? 'リンク情報なし' : direct ? '元記事に直接リンクあり' : '元記事に直接リンクなし';
    }
    $('kind').replaceChildren(node('b', '', name + '　' + (pos + 1) + ' / ' + count), node('i'), node('span', '', label));
    $('lines').className = single ? 'one' : 'two';
    $('lines').append(print(p, !single));
    if (!single) {
      const second = print(q, true);
      if (mode !== 'self' && pages.length > 2) {
        const swap = node('button', 'icon swap');
        swap.innerHTML = icon('swap');
        swap.title = '隣の一節だけを替える';
        swap.setAttribute('aria-label', swap.title);
        swap.onclick = () => {
          pages = model.swapNeighbour(pages, pos);
          mode = 'hand';
          for (const button of modes) button.setAttribute('aria-pressed', 'false');
          $('guide').textContent = '左の一節はそのまま、隣だけを替えました。';
          const at = pos;
          buildStrip();
          select(at, false);
          $('lead').classList.remove('fresh');
          void $('lead').offsetWidth;
          $('lead').classList.add('fresh');
          root.querySelector('.swap')?.focus({preventScroll: true});
        };
        second.querySelector('.srcrow').append(swap);
      }
      // The pair leaves only by the reader's hand: the words go to the clipboard on this press.
      const carry = node('button', 'icon carry');
      carry.innerHTML = icon('carry');
      carry.title = 'この二つの一節を ChatGPT に渡す文をコピーする';
      carry.setAttribute('aria-label', carry.title);
      carry.onclick = async () => {
        const text = seamPrompt(p, q, {direct: model.direct(p.id, q.id), url: sourceURL});
        try {
          await view.navigator.clipboard.writeText(text);
          $('said').textContent = 'コピーしました。ChatGPT に貼ってください。';
        } catch {
          const area = node('textarea', 'hand');
          area.readOnly = true;
          area.value = text;
          area.setAttribute('aria-label', 'ChatGPT に渡す文');
          showDialog('ChatGPT に渡す文', node('p', 'caption', '自動でコピーできませんでした。下の文を選んでコピーしてください。'), area);
          area.focus();
          area.select();
        }
      };
      second.querySelector('.srcrow').append(carry);
      $('lines').append(second);
      $('tail').replaceChildren(node('span', '', p.text || p.title));
      $('lead').textContent = q.text || q.title;
    }
    pieces.forEach((b, i) => b.setAttribute('aria-pressed', String(pos === i || (!single && i === pos + 1))));
    joints.forEach((b, i) => b.setAttribute('aria-pressed', String(!single && pos === i)));
    resize();
  }

  function showOrder(next) {
    const chance = next === 'random';
    // A shuffle rearranges the papers on the table, so it keeps the picture they were cut from.
    if (!chance) plate = plateFor(next === 'c' ? 'walls' : 'harbor');
    else if (mode === 'self') plate = plateFor('harbor');
    mode = next;
    revision = seamHistory.revision;
    personal = model.personal(seamHistory.snapshot());
    const own = mode === 'self', total = personal.length;
    pages = own ? personal : chance ? model.shuffle(pages) : model[mode];
    for (const button of modes) button.setAttribute('aria-pressed', String(button.dataset.mode === mode));
    $('guide').textContent = own ? total + '枚を選んだ順に表示' :
      chance ? '同じ' + pages.length + '枚を、偶然の順で。もう一度押すと並び直します。' : '同じ' + pages.length + '枚を、別の順で。';
    $('shuffle').title = chance ? 'もう一度、ランダムに並べる' : 'ランダムな並び';
    $('shuffle').setAttribute('aria-label', $('shuffle').title);
    $('note').textContent = own ? '自分の順は直近' + SEAM_LIMIT + '枚まで、この端末に残ります。' :
      '「自分の順」には、試読で開いた一節と、ここで選んだ記事が並びます。';
    $('undo').hidden = $('erase').hidden = !own || !total;
    $('pick').innerHTML = icon('plus') + (own ? (total ? '一節を足す' : '一節を選ぶ') : (total ? '続きを継ぐ' : '自分で継ぐ'));
    buildStrip();
    const last = Math.max(0, pages.length - 2);
    select(own ? last : Math.min(2, last), pages.length < 2);
  }

  function showDialog(title, ...content) {
    $('dtitle').textContent = title;
    $('dbody').replaceChildren(...content);
    dialog.showModal();
    dialog.scrollTop = 0;
  }
  function choose() {
    const query = node('input'), list = node('div'), status = node('p', 'caption');
    query.id = 'query';
    query.type = 'search';
    query.placeholder = '題名・抜粋で検索';
    query.setAttribute('aria-label', query.placeholder);
    list.id = 'list';
    status.setAttribute('role', 'status');
    const more = node('button', 'secondary', 'さらに表示');
    let results, shown;
    function appendResults() {
      for (const page of results.slice(shown, shown + 24)) {
        const choice = node('button', 'choice');
        const last = personal.at(-1)?.id === page.id;
        choice.append(node('span', 'frag', page.title), node('small', '',
          last ? '最後の紙片です' : page.excerpt.slice(0, 96) || '題名のみ'));
        choice.disabled = last;
        choice.onclick = () => {
          seamHistory.append(page.id);
          dialog.close();
          showOrder('self');
          $('pick').focus({preventScroll: true});
        };
        list.append(choice);
        shown++;
      }
      more.hidden = shown === results.length;
      status.textContent = results.length ? results.length + '件のうち' + shown + '件を表示' : '該当する記事がありません。';
    }
    query.oninput = () => {
      list.replaceChildren();
      results = model.search(query.value);
      shown = 0;
      appendResults();
    };
    more.onclick = () => {
      const first = shown;
      appendResults();
      list.children[first]?.focus();
    };
    query.oninput();
    const hint = personal.length === SEAM_LIMIT ? '次を足すと最初の一枚が外れます。' :
      '試読で本文を開いた一節も、自分の順に加わります。';
    showDialog('一節を選ぶ', node('p', 'caption', hint), query, status, list, more);
    query.focus();
  }
  $('info').onclick = () => showDialog('継目の読み方',
    node('p', '', '破れ目を押すと、両側の二枚が文の面に返ります。左の一節の終わりの行と、右の一節の始まりの行が、破れ目をはさんで同じ高さに並びます。一行として続けて読んでみてください。'),
    node('p', '', '題名の横の左右の矢印は、左の一節をそのままにして、隣の一節だけを替えます。同じ文が、隣で違って読めるかを確かめられます。'),
    node('p', '', '見本 A、B、C を切り替えると、同じ紙片の隣に違う言葉が来ます。'),
    node('p', '', '矢印が交わるボタンは、同じ紙片を偶然の順に並べます。押すたびに並びが変わります。'),
    node('p', '', '白い縫い目は読んだ順の印です。元記事どうしに直接リンクがあるかは、本文の上に表示します。'),
    node('p', '', '「自分の順」には、試読で本文を開いた一節とここで選んだ記事が、直近' + SEAM_LIMIT + '枚まで残ります。同じ記事を続けて開くと最後の一枚が更新されます。並びはこの端末のブラウザに残り、ほかへは送られません。「自分の並びを消す」で消せます。'),
    node('p', '', '紙が重なったアイコンは、いま読んでいる二つの一節を、ChatGPT に渡す文としてコピーします。'),
    node('p', 'caption', '背景は生成した架空の街です。A と B は港町、C はアドリア海の城壁の街。小さな挿絵は、それぞれの記事の画像です。'));
  $('close').onclick = () => dialog.close();
  $('pick').onclick = $('begin').onclick = choose;
  $('prev').onclick = () => select(pos - 1, single);
  $('next').onclick = () => select(pos + 1, single);
  $('undo').onclick = () => {
    seamHistory.undo();
    showOrder('self');
    if (!pages.length) $('begin').focus();
  };
  $('erase').onclick = () => {
    const clear = node('button', 'cta', '並びを消す');
    clear.onclick = () => {
      seamHistory.clear();
      dialog.close();
      showOrder('self');
      $('begin').focus();
    };
    showDialog('自分の並びを消しますか？', node('p', '', '試読で保存した一節は残ります。'), clear);
  };
  for (const button of modes) button.onclick = () => showOrder(button.dataset.mode);
  lifecycle.onActivate(active => {
    if (revision !== seamHistory.revision) {
      showOrder(model.personal(seamHistory.snapshot()).length ? 'self' : 'a');
    } else resize();
    const observer = new view.ResizeObserver(resize);
    observer.observe(scroll);
    active.addEventListener('abort', () => {
      observer.disconnect();
      if (dialog.open) dialog.close();
    }, {once: true});
  });
}
