// Keep shelf order, source link order and explicit linked IDs. The caller owns article access.
export function buildRelations(books, connections) {
  const pages = books.map(book => ({...book, links: []}));
  const byId = new Map(pages.map(page => [page.id, page]));
  const outgoing = new Map(), incoming = new Set(connections.linked);
  for (const [from, targets] of Object.entries(connections.edges)) {
    const source = byId.get(from);
    if (!source) continue;
    const refs = new Map();
    for (const [to, citation] of Object.entries(targets)) {
      const target = byId.get(to);
      if (!target) continue;
      source.links.push(target.title);
      incoming.add(to);
      refs.set(to, citation);
    }
    outgoing.set(from, refs);
  }
  return {pages, byId, incoming, outgoing};
}
