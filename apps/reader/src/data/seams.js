// A trail keeps the words as they were read, including earlier visits to the same article.
// Given a store it is kept on this device and read back on the next visit; without one it
// belongs to one open document. The scene is not needed here.
export const SEAM_LIMIT = 12;
export const SEAM_KEY = 'vivia-reader:seams';
const TEXT_LIMIT = 4000;

/** `storage` is a Storage (localStorage). A refused or broken store behaves as an empty one. */
export function seamStore(storage, key = SEAM_KEY) {
  return {
    load() {
      try {
        const saved = JSON.parse(storage.getItem(key));
        return Array.isArray(saved?.entries) ? saved.entries : [];
      } catch { return []; }
    },
    save(entries) {
      try {
        if (entries.length) storage.setItem(key, JSON.stringify({version: 1, entries}));
        else storage.removeItem(key);
      } catch {}
    }
  };
}

export function createSeamHistory(store) {
  const entries = [];
  for (const e of store?.load() ?? []) {
    if (!e || typeof e.id !== 'string' || !e.id || typeof e.text !== 'string' || e.text.length > TEXT_LIMIT) continue;
    entries.push(Object.freeze({id: e.id, text: e.text}));
  }
  entries.splice(0, Math.max(0, entries.length - SEAM_LIMIT));
  let revision = 0;
  const keep = () => { revision++; store?.save(entries); };
  return {
    get revision() { return revision; },
    snapshot() { return entries.slice(); },
    append(id, text = '') {
      if (!id || typeof id !== 'string' || typeof text !== 'string' || text.length > TEXT_LIMIT) return;
      const previous = entries.at(-1);
      if (previous?.id === id) {
        if (!text || text === previous.text) return;
        entries.pop();
      }
      entries.push(Object.freeze({id, text}));
      if (entries.length > SEAM_LIMIT) entries.shift();
      keep();
    },
    undo() { if (entries.pop()) keep(); },
    clear() { if (entries.length) { entries.length = 0; keep(); } }
  };
}
