import { useEffect, useState } from 'react'
import { ArrowUpRight, LoaderCircle, RefreshCw, Star } from 'lucide-react'
import {
  authSession,
  checkStar,
  loadStarCount,
  loggedIn,
  setRepositoryStar,
  starPermission,
  starState,
} from './api'
import { repositoryTarget, type Repo } from './model'

const guidance = '请在右上角「旅行设置」中更换有 Starring 读写权限的 Token。'
export default function StarAction({
  repo,
  tell,
  reduce,
}: {
  repo: Repo
  tell: (s: string) => void
  reduce: boolean
}) {
  const session = authSession()
  const [retry, tryAgain] = useState(0)
  const [error, setError] = useState('')
  const { starred, pending, count = repo.stargazerCount, litAt } = starState(repo)
  const needsCheck = loggedIn() && starPermission() !== 'read' && starred == null
  useEffect(() => {
    const ctrl = new AbortController()
    setError('')
    if (needsCheck)
      checkStar(repo, ctrl.signal).catch((e) => {
        if (!ctrl.signal.aborted && !session.aborted) {
          setError(
            e instanceof Error && /[\u4e00-\u9fff]/.test(e.message)
              ? e.message
              : '暂时无法查询 Star 状态。',
          )
        }
      })
    return () => ctrl.abort()
  }, [repo.url, needsCheck, session, retry])
  useEffect(() => {
    const ctrl = new AbortController()
    void loadStarCount(repo, ctrl.signal).catch(() => {})
    return () => ctrl.abort()
  }, [repo.url, session])
  const target = repositoryTarget(repo.url)
  if (!target) return null
  const amount = count == null ? '' : count.toLocaleString('zh-CN')
  const identity = target.login + '/' + repo.name
  const staticLink = !loggedIn() || starPermission() === 'read'
  const label = starred ? '取消 GitHub Star' : 'GitHub Star'
  const icon = <Star size={16} fill={starred ? 'currentColor' : 'none'} />
  async function toggle() {
    if (pending || starred == null || session.aborted) return
    try {
      await setRepositoryStar(repo, !starred)
      if (!session.aborted) tell(starred ? '已取消 Star · ' + identity : '已点亮 ' + identity + ' 的星星')
    } catch (e) {
      if (session.aborted) return
      tell(
        starPermission() === 'read'
          ? guidance
          : e instanceof Error && /[\u4e00-\u9fff]/.test(e.message)
            ? e.message
            : 'GitHub 未确认操作，请检查网络后重试。',
      )
    }
  }
  return (
    <span className="repo-star" data-lit={!!starred}>
      {staticLink ? (
        <a
          href={repo.url}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={'去 GitHub 查看 ' + identity + ' 的 Star'}
          title={(loggedIn() ? guidance : '去 GitHub 点 Star') + ' ' + amount}
        >
          {icon}
          {starred ? '已 Star' : 'Star'} {amount}
          <ArrowUpRight size={13} />
        </a>
      ) : needsCheck && error ? (
        <button
          onClick={() => {
            tell(error)
            tryAgain((v) => v + 1)
          }}
          title={error}
          aria-label="重新查询 Star 状态"
        >
          <RefreshCw size={14} />
          Star {amount}
        </button>
      ) : (
        <button
          onClick={toggle}
          disabled={pending || needsCheck}
          aria-label={label + ' ' + identity}
          aria-pressed={!!starred}
          title={label + ' · ' + identity}
        >
          {pending || needsCheck ? <LoaderCircle size={15} /> : icon}
          {starred ? '已 Star' : 'Star'} {amount}
          {!reduce && litAt != null && performance.now() - litAt < 1000 && (
            <i key={litAt} aria-hidden="true">
              <Star size={23} fill="currentColor" />
            </i>
          )}
        </button>
      )}
    </span>
  )
}
