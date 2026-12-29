import {figureURL, thumbURL, tidyExcerpt} from '../zukan/model.js?v=zukan2';

// These are locators, not replacement excerpts. Only print words still in the shelf.
const samples = new Map([
  ['6b0bb0d3c12e51d0d44f5f1a', 'ある場所、誰かの表情、奇妙な空間'],
  ['6b0bb10982bd5d2984a3e8fd', '10年前のある一日の表情'],
  ['6b1df676b6a4d4a08fa7cf37', '世界と接触した履歴'],
  ['6b1c446cce7b74fef9156596', '青年は、海を見たことがなかった。'],
  ['6b1de97c5b472aaccb295be3', '問いは知識を照らす光源']
]);

function slip(page, passage = '') {
  const text = passage || page.excerpt;
  const phrase = samples.get(page.id);
  const chars = Array.from((text || page.title).replace(/\s+/g, ' ').trim());
  const line = phrase && text.includes(phrase) ? phrase :
    chars.slice(0, 16).join('') + (chars.length > 16 ? '…' : '');
  return {...page, text, line, opened: !!passage};
}

export function seamModel({shelf, figures, connections}) {
  const books = new Map();
  for (const {id, title, excerpt} of shelf) {
    const image = figureURL(figures?.images?.[id]);
    const crop = .1 + .8 * ((parseInt(id.slice(-6), 16) || 0) % 997) / 996;
    books.set(id, {id, title, excerpt: tidyExcerpt(title, excerpt).text,
      image: image && thumbURL(image), crop});
  }
  const all = Array.from(books.values());
  const chosen = [...samples.keys()].map(id => books.get(id)).filter(Boolean);
  for (const book of all) {
    if (chosen.length >= 5) break;
    if (book.excerpt && !chosen.includes(book)) chosen.push(book);
  }
  const a = chosen.map((page, i) => slip({...page, crop: (i + .5) / chosen.length}));
  const order = picks => picks.map(i => a[i]).filter(Boolean);
  const b = order([3, 0, 2, 4, 1]);
  // C keeps the two pairs that neither A nor B puts side by side (1-3 and 0-4).
  const c = order([1, 3, 0, 4, 2]);
  return {
    a, b, c,
    // The same papers by chance. Never hand back the order that is already on the table.
    shuffle(shown = [], random = Math.random) {
      const same = list => list.length === shown.length && list.every((page, i) => page.id === shown[i]?.id);
      let next = a.slice();
      for (let tries = 0; tries < 24; tries++) {
        next = a.slice();
        for (let i = next.length - 1; i > 0; i--) {
          const j = Math.min(i, Math.floor(random() * (i + 1)));
          [next[i], next[j]] = [next[j], next[i]];
        }
        if (!same(next)) return next;
      }
      return same(next) && next.length > 1 ? next.reverse() : next;
    },
    // Keep the paper at `pos` and bring another one beside it; the one that was there takes its place.
    swapNeighbour(shown, pos, random = Math.random) {
      const others = shown.map((_, i) => i).filter(i => i !== pos && i !== pos + 1);
      if (!others.length || !shown[pos + 1]) return shown.slice();
      const k = others[Math.min(others.length - 1, Math.floor(random() * others.length))];
      const next = shown.slice();
      [next[pos + 1], next[k]] = [next[k], next[pos + 1]];
      return next;
    },
    personal(entries) {
      return entries.filter(e => books.has(e.id)).map(e => slip(books.get(e.id), e.text));
    },
    search(input) {
      const query = input.normalize('NFKC').trim().toLowerCase();
      return all.filter(p => !query || (p.title + '\n' + p.excerpt).normalize('NFKC').toLowerCase().includes(query));
    },
    direct(first, second) {
      const edges = connections?.edges;
      if (!edges) return null;
      // A link with no line citation has a null value, but the edge exists.
      return Object.hasOwn(edges[first] ?? {}, second) || Object.hasOwn(edges[second] ?? {}, first);
    }
  };
}

// What the copy icon carries out. It asks what the order did, not for a bridge between the two.
export function seamPrompt(first, second, {direct = null, url = () => ''} = {}) {
  const passage = (label, page) => [label + '「' + page.title + '」', url(page.title), page.text || '（本文抜粋なし）']
    .filter(Boolean).join('\n');
  const link = direct === null ? '' : direct ? '元の記事どうしには、書いた本人のリンクがあります。' :
    '元の記事どうしに、書いた本人のリンクはありません。';
  return [
    '次の二つの一節は、別々の記事から取られ、この順に続けて読まれました。隣り合わせたのは読んだ人です。' + link,
    passage('一つめ', first), passage('二つめ', second),
    '1. 一つめを読んだ直後に二つめを読むと、二つめのどの言葉が、単独で読むときと違って読めますか。本文の言葉を挙げて示してください。',
    '2. 順番を逆にして、二つめのあとに一つめを読むと、何が消え、何が現れますか。',
    '3. この継ぎ目から初めて出てくる問いを一つだけ示してください。どちらか一方の一節だけでは出てこない問いにしてください。',
    '一節から読み取れることと、あなたの仮説を区別してください。共通点を探してなじませる必要はありません。'
  ].join('\n\n');
}

// Scroll the paper itself. A pair should fit together even on a phone.
export function stripLayout(viewport, h, count) {
  const cell = Math.max(Math.min(viewport / 2, viewport < 540 ? Math.round(viewport * .47) : 158), viewport / Math.max(5, count));
  const w = Math.round(Math.max(viewport, cell * count));
  return {w, h, u: count >= 5 ? w / count : cell, offset: count < 5 ? (w - cell * count) / 2 : 0};
}
