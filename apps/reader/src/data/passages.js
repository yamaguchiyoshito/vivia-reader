// One saved trial-reading passage per article in this browser.
const prefix = 'vivia-reader:passage:';
export const passageChange = 'vivia-reader:passage-change';
const memory = new Map();

export function savedPassage(id) {
  if (memory.has(id)) return memory.get(id);
  try {
    const record = JSON.parse(localStorage.getItem(prefix + id));
    if (record && typeof record.text === 'string' && typeof record.seed === 'string') return record;
  } catch {}
  return null;
}

export function rememberPassage(id, seed, lines) {
  const record = {seed, text: lines.join('\n')};
  try {
    localStorage.setItem(prefix + id, JSON.stringify(record));
    memory.delete(id);
  } catch { memory.set(id, record); }
  window.dispatchEvent(new CustomEvent(passageChange, {detail: id}));
}

export function isPassageKey(key, id) {
  return key === null || key === prefix + id;
}
