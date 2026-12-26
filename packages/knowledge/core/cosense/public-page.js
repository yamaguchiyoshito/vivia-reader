// Portable path builder and the public library's detail contract. No transport or storage here.
export function projectSegment(project) {
  if (typeof project !== 'string' || !/^[a-zA-Z0-9_-]+$/.test(project)) throw Error('Invalid public project')
  return project
}

export function publicPagePath(project, title) {
  if (typeof title !== 'string' || !title.trim() || title === '.' || title === '..') throw Error('Invalid public page title')
  return '/api/pages/v2/' + projectSegment(project) + '/' + encodeURIComponent(title)
}

// Library citations require line IDs. The seed consumer has its own commit check.
export async function fetchLines(page, {project, get}) {
  const {data: detail} = await get(publicPagePath(project, page.title))
  if (detail?.id !== page.id || detail.title !== page.title || detail.updated !== page.updated ||
      !Array.isArray(detail.lines) || !detail.lines.length ||
      detail.lines.some(line => typeof line?.id !== 'string' || typeof line.text !== 'string')) {
    throw Error('Changed or inconsistent source ' + page.id)
  }
  return detail.lines
}
