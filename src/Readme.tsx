import { useEffect, useMemo, useRef, useState } from 'react'
import Markdown from 'react-markdown'
import gfm from 'remark-gfm'
import GithubSlugger from 'github-slugger'
import { toString } from 'mdast-util-to-string'
import type { Root } from 'mdast'
import { ExternalLink, ListTree, Rocket } from 'lucide-react'
import { authSession, loadReadme, type ReadmeFile } from './api'
import { repositoryTarget, type Repo } from './model'
import { readmeUrl } from './readmeLinks'
import './readme.css'

type Props = { login: string; repo: Repo; onOpenRepo: (login: string, name: string) => void }
const external = { target: '_blank', rel: 'noopener noreferrer' }

function Book({ file, repo, onOpenRepo }: Props & { file: ReadmeFile }) {
  const article = useRef<HTMLElement>(null)
  const [contents, setContents] = useState<{ label: string; id: string }[]>([])
  function jump(hash: string) {
    let id = hash.slice(1)
    try {
      id = decodeURIComponent(id)
    } catch {
      return
    }
    const target = document.getElementById('book-' + id)
    if (target && article.current?.contains(target)) target.scrollIntoView({ block: 'start' })
    else article.current?.scrollIntoView({ block: 'start' })
  }
  // Keep the document stable while the rest of the archive updates.
  const body = useMemo(() => {
    function headings() {
      return (tree: Root) => {
        const slugger = new GithubSlugger()
        for (const entry of tree.children) {
          if (entry.type !== 'heading') continue
          entry.data = { hProperties: { id: 'book-' + slugger.slug(toString(entry)) } }
        }
      }
    }
    return (
      <Markdown
        skipHtml
        remarkPlugins={[gfm, headings]}
        urlTransform={(value, key) => readmeUrl(value, key === 'src', repo.url, file)}
        components={{
          img({ src, alt, title }) {
            if (!src || typeof src !== 'string') return <span>{alt}</span>
            return (
              <img
                src={src}
                alt={alt ?? ''}
                title={title}
                loading="lazy"
                referrerPolicy="no-referrer"
                onError={(e) => {
                  e.currentTarget.hidden = true
                }}
              />
            )
          },
          a({ href, children, title }) {
            if (!href) return <>{children}</>
            if (href.startsWith('#'))
              return (
                <a
                  href={href}
                  onClick={(e) => {
                    e.preventDefault()
                    jump(href)
                  }}
                >
                  {children}
                </a>
              )
            const target = repositoryTarget(href)
            return (
              <>
                <a href={href} title={title} {...external}>
                  {children}
                </a>
                {target && href.toLowerCase() !== repo.url.toLowerCase() && (
                  <button
                    className="book-fly"
                    onClick={() => onOpenRepo(target.login, target.name)}
                    title={'飞往 ' + target.login + '/' + target.name}
                    aria-label={'飞往 ' + target.login + '/' + target.name}
                  >
                    <Rocket size={13} />
                    飞往
                  </button>
                )}
              </>
            )
          },
          table({ children }) {
            return (
              <div className="book-table">
                <table>{children}</table>
              </div>
            )
          },
        }}
      >
        {file.text}
      </Markdown>
    )
  }, [repo.url, file, onOpenRepo])
  useEffect(() => {
    const nodes = article.current?.querySelectorAll('h1[id],h2[id],h3[id]') ?? []
    setContents(Array.from(nodes, (el) => ({ id: '#' + el.id.slice(5), label: el.textContent ?? '' })))
  }, [file])
  return (
    <>
      <div className="book-tools">
        {contents.length > 0 && (
          <label>
            <ListTree size={15} />
            <select aria-label="README 目录" value="" onChange={(e) => jump(e.target.value)}>
              <option disabled value="">
                目录
              </option>
              {contents.map(({ label, id }) => (
                <option key={id} value={id}>
                  {label}
                </option>
              ))}
            </select>
          </label>
        )}
        <a {...external} href={file.htmlUrl}>
          查看原文 <ExternalLink size={14} />
        </a>
      </div>
      <article className="book-body" ref={article}>
        {/\.(md|mdown|markdown|mkd|mdx)$/i.test(file.path) ? body : <pre>{file.text}</pre>}
      </article>
    </>
  )
}

export default function Readme(props: Props) {
  const [file, setFile] = useState<ReadmeFile | null>()
  const [error, setError] = useState('')
  const [retry, setRetry] = useState(0)
  const session = authSession()
  useEffect(() => {
    const ctrl = new AbortController()
    setFile(undefined)
    setError('')
    loadReadme(props.login, props.repo, ctrl.signal)
      .then((data) => {
        if (!ctrl.signal.aborted) setFile(data)
      })
      .catch((e) => {
        if (!ctrl.signal.aborted)
          setError(
            e instanceof Error && /[\u4e00-\u9fff]/.test(e.message) ? e.message : '暂时无法读取 README。',
          )
      })
    return () => ctrl.abort()
  }, [props.repo.url, props.login, session, retry])
  if (error || file === null || file?.text.trim() === '')
    return (
      <div className="book-empty">
        <p role={error ? 'alert' : 'status'}>{error || '这颗星球还没有 README。'}</p>
        <div className="archive-actions">
          {error && <button onClick={() => setRetry((v) => v + 1)}>重试</button>}
          <a href={props.repo.url + '#readme'} {...external}>
            在 GitHub 查看 <ExternalLink size={14} />
          </a>
        </div>
      </div>
    )
  if (!file)
    return (
      <p className="archive-muted" role="status">
        正在读取 README…
      </p>
    )
  return <Book {...props} file={file} />
}
