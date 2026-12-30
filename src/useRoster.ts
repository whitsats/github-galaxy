import { useEffect, useState } from 'react'
import { contributorPage, type Contributor } from './api'
import type { Repo } from './model'

export const groupSize = 3
export const sheetSize = 9

export function useRoster(
  active: boolean,
  login: string,
  repo: Repo | undefined,
  generation: number,
  signedIn: boolean,
) {
  const key = [repo?.url, generation, repo?.isEmpty, signedIn].join('|')
  const [list, setList] = useState({ key, members: [] as Contributor[], loaded: 0, more: false })
  const [request, setRequest] = useState(1)
  const [retry, setRetry] = useState(0)
  const [error, setError] = useState(false)
  const [group, setGroup] = useState(0)
  const [query, setQuery] = useState('')
  const [sheet, setSheet] = useState(0)
  useEffect(() => {
    setList({ key, members: [], loaded: 0, more: false })
    setGroup(0)
    setRequest(1)
    setQuery('')
    setSheet(0)
    setError(false)
  }, [key])
  useEffect(() => {
    if (!active || !repo || list.key !== key || list.loaded >= request) return
    const ctrl = new AbortController()
    setError(false)
    contributorPage(login, repo, request, ctrl.signal)
      .then((page) => {
        if (ctrl.signal.aborted) return
        setList((prev) => {
          if (prev.key !== key) return prev
          const known = new Set(prev.members.map((m) => m.login.toLowerCase()))
          const fresh = page.members.filter((m) => !known.has(m.login.toLowerCase()))
          return { key, members: [...prev.members, ...fresh], loaded: request, more: page.more }
        })
      })
      .catch(() => {
        if (!ctrl.signal.aborted) setError(true)
      })
    return () => ctrl.abort()
  }, [active, login, key, list.key, list.loaded, request, retry])
  const all = list.key === key ? list.members : []
  const members = all.slice(group * groupSize, (group + 1) * groupSize)
  const term = query.trim().replace(/^@/, '').toLowerCase()
  const matches = term ? all.filter((m) => m.login.toLowerCase().includes(term)) : all
  const searching = term.length > 0
  const busy = list.loaded < request && !error
  const status = busy
    ? '正在呼叫贡献者…'
    : error
      ? '暂时无法联络同行者，可重试'
      : !all.length && !list.more
        ? '还没有其他公开贡献者'
        : ''
  return {
    members,
    all,
    status,
    busy,
    error,
    more: list.more,
    query,
    sheet,
    matches,
    searching,
    group,
    setGroup,
    setSheet,
    filter: (text: string) => {
      setSheet(0)
      setQuery(text)
    },
    fetchMore: () => {
      if (error) setRetry((n) => n + 1)
      else if (list.more && !busy) setRequest(list.loaded + 1)
    },
  }
}

export type Roster = ReturnType<typeof useRoster>
