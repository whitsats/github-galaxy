import { link } from './model.ts'
import type { ReadmeFile } from './api.ts'

// Resolve against the README's directory (including docs/ and .github/).
// Normalizing on a separate URL keeps ../ from escaping the repository root.
export function readmeUrl(input: string, image: boolean, repoUrl: string, file: ReadmeFile) {
  const value = input.trim()
  if (!value || /[\x00-\x1f\\]/.test(value)) return ''
  if (!image && value.startsWith('#')) return value
  if (/^[a-z][a-z0-9+.-]*:/i.test(value) || value.startsWith('//')) {
    const url = link(value.startsWith('//') ? 'https:' + value : value)
    if (!url) return ''
    const parsed = new URL(url)
    if (parsed.username || parsed.password || (image && parsed.protocol !== 'https:')) return ''
    if (
      image &&
      parsed.origin === 'https://github.com' &&
      /^\/[\w.-]+\/[\w.-]+\/blob\//.test(parsed.pathname)
    ) {
      return 'https://raw.githubusercontent.com' + parsed.pathname.replace('/blob/', '/') + parsed.search
    }
    return url
  }
  const path = new URL(
    value,
    'https://files.invalid/' + file.path.split('/').map(encodeURIComponent).join('/'),
  )
  const base = image
    ? repoUrl.replace('https://github.com/', 'https://raw.githubusercontent.com/')
    : repoUrl + '/blob'
  return base + '/' + file.branch + path.pathname + path.search + path.hash
}
