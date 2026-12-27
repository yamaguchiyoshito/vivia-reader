// A trail belongs to one open document. Keep the words as they were read, including
// earlier visits to the same article. Neither storage nor the scene is needed here.
export const SEAM_LIMIT = 12;

export function createSeamHistory() {
  const entries = [];
  let revision = 0;
  return {
    get revision() { return revision; },
    snapshot() { return entries.slice(); },
    append(id, text = '') {
      if (!id || typeof id !== 'string' || typeof text !== 'string') return;
      const previous = entries.at(-1);
      if (previous?.id === id) {
        if (!text || text === previous.text) return;
        entries.pop();
      }
      entries.push(Object.freeze({id, text}));
      if (entries.length > SEAM_LIMIT) entries.shift();
      revision++;
    },
    undo() { if (entries.pop()) revision++; },
    clear() { if (entries.length) { entries.length = 0; revision++; } }
  };
}
