import { lazy, Suspense, useEffect, useId, useRef, useState, type CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import {
  ArrowUpRight,
  BookOpen,
  BookOpenText,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleDot,
  ExternalLink,
  Flag,
  GitCommitHorizontal,
  GitFork,
  GitPullRequest,
  History,
  Orbit,
  Pause,
  Play,
  Rocket,
  SlidersHorizontal,
  UsersRound,
  X,
} from 'lucide-react'
import { loadOlderCommits } from './api'
import type { ArchiveTab } from './room'
import { crewTrim, sheetSize, groupSize, type Roster, type RosterMember } from './useRoster'
import { gateStates, gateState, riverSegments, sitesAt, slotForPull } from './streams'
import { kinds, link, percent, validName, type EventKind, type Repo } from './model'
import './archive.css'
const Readme = lazy(() => import('./Readme'))

type Props = {
  repo: Repo
  login: string
  time: number
  setTime: (t: number) => void
  onClose: () => void
  onTravel: (login: string) => void
  webgl: boolean
  reduce: boolean
  tab: ArchiveTab
  star: React.ReactNode
  onOpenRepo: (login: string, name: string) => void
  crew: Roster
  onTab: (tab: ArchiveTab) => void
  onMeetCrew?: (index: number) => void
  onVisitGate?: (slot: number) => void
  onExpand: (next: Repo, selected: number) => void
  loading: boolean
}

const icons = {
  created: Orbit,
  commit: GitCommitHorizontal,
  issue: CircleDot,
  pr: GitPullRequest,
  milestone: Flag,
  release: Rocket,
}
const external = { target: '_blank', rel: 'noopener noreferrer' }
const dateOf = (iso: string) => iso.slice(0, 10).replaceAll('-', '.')
const bytes = (size: number) => size.toLocaleString('zh-CN') + ' B'

function Languages({ repo }: { repo: Repo }) {
  const [expanded, setExpanded] = useState(false)
  const { languages, bytes: total } = repo
  if (!languages.length)
    return <p className="archive-muted">{repo.isEmpty ? '仓库还没有提交' : '暂无语言数据'}</p>
  if (!total) return <p className="archive-muted">主要语言 · {languages[0].name}</p>
  const rest = total - languages.reduce((sum, item) => sum + item.size, 0)
  const all = rest > 0 ? [...languages, { name: '其他', color: '#9ca6d1', size: rest }] : languages
  return (
    <section className="archive-languages">
      <button aria-expanded={expanded} onClick={() => setExpanded(!expanded)} title="查看各语言的字节数">
        <strong>语言组成</strong>
        <span>
          {bytes(total)}
          <ChevronDown size={15} />
        </span>
      </button>
      <div className="archive-strip" aria-hidden="true">
        {all.map((l) => (
          <i key={l.name} style={{ flexGrow: l.size, backgroundColor: l.color }} />
        ))}
      </div>
      <div className={'archive-legend' + (expanded ? ' archive-expanded' : '')}>
        {(expanded ? all : all.slice(0, 3)).map((l) => (
          <span key={l.name} title={bytes(l.size)}>
            <i style={{ backgroundColor: l.color }} />
            {l.name} <b>{percent(l.size / total)}</b>
            {expanded && <small>{bytes(l.size)}</small>}
          </span>
        ))}
        {!expanded && all.length > 3 && (
          <button onClick={() => setExpanded(true)}>+{all.length - 3} 种</button>
        )}
      </div>
    </section>
  )
}

// A flat archive should not have to download Three.js.
const CrewPortrait3D = lazy(() => import('./CrewPortrait3D'))

function CrewSuit({ avatarUrl }: { avatarUrl?: string }) {
  const id = useId()
  const [failed, setFailed] = useState(false)
  const suit = 'url(#' + id + '-suit)'
  return (
    <svg className="crew-suit" viewBox="0 0 104 100" aria-hidden="true">
      <defs>
        <linearGradient id={id + '-suit'} x2="35%" y2="100%">
          <stop stopColor="#fff" />
          <stop offset=".55" stopColor="#fff2d5" />
          <stop offset="1" stopColor="#b7bcdb" />
        </linearGradient>
        <clipPath id={id + '-visor'}>
          <circle cx="52" cy="33" r="21.5" />
        </clipPath>
      </defs>
      <ellipse cx="52" cy="94" rx="27" ry="4" fill="#080f30" opacity=".6" />
      <rect x="32" y="55" width="40" height="23" rx="7" fill="currentColor" />
      <path d="M43 75v13m18-13v13" stroke={suit} strokeWidth="14" />
      <path d="M43 82h-1m19 0h1" stroke="currentColor" strokeWidth="12" strokeLinecap="round" />
      <rect x="34" y="84" width="17" height="10" rx="4" fill="#43557b" />
      <rect x="53" y="84" width="17" height="10" rx="4" fill="#43557b" />
      <path d="M37 90h7m16 0h7" stroke="#cedcf7" strokeWidth="2" strokeLinecap="round" />
      <rect x="36" y="52" width="32" height="27" rx="10" fill={suit} />
      <rect x="42" y="63" width="20" height="11" rx="3" fill="#354263" />
      <path
        d="m48 66-3 2.5 3 2.5m8-5 3 2.5-3 2.5m-3-6-2 7"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
      />
      <g strokeLinecap="round">
        <path d="M36 62 25 76" stroke={suit} strokeWidth="12" />
        <path d="m29 71-2 3" stroke="currentColor" strokeWidth="13" />
        <circle cx="24" cy="79" r="6.5" fill="#536a93" />
        <g className="crew-arm">
          <path d="m68 62 13 11" stroke={suit} strokeWidth="12" />
          <path d="m76 69 3 2" stroke="currentColor" strokeWidth="13" />
          <path d="m84 75 2 1m-1-1 3-4" stroke="#536a93" strokeWidth="8" />
          <circle cx="85" cy="76" r="6.5" fill="#536a93" />
        </g>
      </g>
      <path d="m76 28 4-17" stroke="#89a0bd" strokeWidth="2" />
      <circle cx="80" cy="10" r="4" fill="#ffcb67" />
      <circle cx="79" cy="9" r="1.4" fill="white" />
      <rect x="16" y="24" width="72" height="18" rx="8" fill="currentColor" />
      <circle cx="52" cy="32" r="29" fill={suit} />
      <circle cx="52" cy="33" r="24" fill="#172747" stroke="currentColor" strokeWidth="3" />
      {avatarUrl && !failed ? (
        <image
          href={avatarUrl}
          x="30"
          y="11"
          width="44"
          height="44"
          preserveAspectRatio="xMidYMid slice"
          clipPath={'url(#' + id + '-visor)'}
          onError={() => setFailed(true)}
        />
      ) : (
        <path
          d="M44 28v5m16-5v5m-12 6q4 5 8 0"
          stroke="#80fff6"
          strokeWidth="3"
          strokeLinecap="round"
          fill="none"
        />
      )}
      <path
        d="M35 30q2-12 15-15"
        fill="none"
        stroke="#fff"
        strokeWidth="3"
        opacity=".4"
        strokeLinecap="round"
      />
    </svg>
  )
}

function CrewProfile({
  person,
  seat,
  webgl,
  reduce,
  onTravel,
}: Pick<Props, 'webgl' | 'reduce' | 'onTravel'> & {
  person: RosterMember
  seat: number
}) {
  const { login, avatarUrl, contributions, isHost } = person
  const [hover, setHover] = useState(false)
  const [focused, setFocused] = useState(false)
  const trim = crewTrim(person, seat)
  const Profile = isHost ? 'div' : 'button'
  const label = isHost ? '星系主人 @' + login : '@' + login
  const fallback = <CrewSuit avatarUrl={avatarUrl} />
  return (
    <Profile
      role={isHost ? 'group' : undefined}
      tabIndex={isHost ? 0 : undefined}
      className="crew-profile"
      style={{ '--trim': trim } as CSSProperties}
      aria-label={label}
      title={isHost ? label : '前往 @' + login + ' 的宇宙'}
      onClick={isHost ? undefined : () => onTravel(login)}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
    >
      {webgl ? (
        <Suspense fallback={<span className="crew-suit" />}>
          <CrewPortrait3D
            trim={trim}
            avatarUrl={avatarUrl}
            active={!reduce && (hover || focused)}
            fallback={fallback}
          />
        </Suspense>
      ) : (
        fallback
      )}
      <span className="crew-name">
        <b>@{login}</b>
        {!isHost && <ArrowUpRight size={13} />}
      </span>
      {(isHost || contributions != null) && (
        <small>
          {isHost && <strong>星系主人</strong>}
          {contributions != null && <span>{contributions.toLocaleString('zh-CN')} 次贡献</span>}
        </small>
      )}
    </Profile>
  )
}

function Story({ repo, onTravel }: Props) {
  const source = link(repo.url),
    demo = link(repo.homepageUrl)
  const parent = repo.parent?.split('/')[0]
  return (
    <div className="archive-story">
      {(repo.isArchived || repo.isFork) && (
        <div className="archive-badges">
          {repo.isArchived && <span>已归档</span>}
          {repo.isFork &&
            (parent && validName(parent) ? (
              <button onClick={() => onTravel(parent)}>
                <GitFork size={13} />
                源自 {repo.parent}
                <ArrowUpRight size={13} />
              </button>
            ) : (
              <span>分叉仓库</span>
            ))}
        </div>
      )}
      <p>{repo.description || '作者暂未填写仓库简介。'}</p>
      {(source || demo) && (
        <div className="archive-actions">
          {source && (
            <a href={source} {...external}>
              GitHub <ArrowUpRight size={16} />
            </a>
          )}
          {demo && (
            <a href={demo} {...external}>
              项目主页 <ExternalLink size={14} />
            </a>
          )}
        </div>
      )}
      <Languages repo={repo} />
    </div>
  )
}

function CrewPanel({ onTravel, webgl, reduce, crew, onMeetCrew }: Props) {
  const first = crew.sheet * sheetSize
  const people = crew.matches.slice(first, first + sheetSize)
  return (
    <div className="archive-people" aria-live="polite">
      {crew.status && <div role="status">{crew.status}</div>}
      {(crew.more || crew.error) && (
        <button className="crew-more" disabled={crew.busy} onClick={crew.fetchMore}>
          {crew.error ? '重试' : '加载更多贡献者'}
        </button>
      )}
      {crew.all.length > groupSize && (
        <div className="crew-directory">
          <input
            type="search"
            aria-label="查找贡献者"
            value={crew.query}
            onChange={(e) => crew.filter(e.target.value)}
            placeholder={crew.more ? '在已加载名单中搜索' : '查找 GitHub 用户名'}
          />
          <span>
            {crew.matches.length} 人{crew.more ? '+' : ''}
          </span>
          {crew.matches.length > sheetSize && (
            <>
              <button
                aria-label="上一页贡献者"
                disabled={!first}
                onClick={() => crew.setSheet(crew.sheet - 1)}
              >
                <ChevronLeft size={15} />
              </button>
              <span>
                {crew.sheet + 1} / {Math.ceil(crew.matches.length / sheetSize)}
              </span>
              <button
                aria-label="下一页贡献者"
                disabled={first + sheetSize >= crew.matches.length}
                onClick={() => crew.setSheet(crew.sheet + 1)}
              >
                <ChevronRight size={15} />
              </button>
            </>
          )}
        </div>
      )}
      {people.length ? (
        <>
          {people.some((person) => !person.isHost) && <span>点铭牌前往贡献者的宇宙</span>}
          <div className="crew-lineup">
            {people.map((person) => {
              const { login } = person
              const index = crew.seats.indexOf(person)
              return (
                <div key={login} className="crew-card">
                  <CrewProfile
                    person={person}
                    seat={index % groupSize}
                    webgl={webgl}
                    reduce={reduce}
                    onTravel={onTravel}
                  />
                  {onMeetCrew && index >= 0 && crew.seats.length > groupSize && (
                    <button
                      className="crew-meet"
                      aria-label={'在室内见 @' + login}
                      onClick={() => onMeetCrew(Math.floor(index / groupSize))}
                    >
                      在屋里见
                    </button>
                  )}
                </div>
              )
            })}
          </div>
        </>
      ) : crew.searching ? (
        <p className="archive-muted">已加载的名单中未找到该用户。</p>
      ) : !crew.status && !crew.error && !crew.more ? (
        <p className="archive-muted">暂无可展示的公开贡献者记录。</p>
      ) : null}
    </div>
  )
}

function Timeline({ repo, login, time, setTime, loading, onExpand, onVisitGate }: Props) {
  const [filter, setFilter] = useState<EventKind | 'all'>('all')
  const [reach, setReach] = useState<number>()
  const [playing, setPlaying] = useState(false)
  const [fetching, setFetching] = useState(false)
  const [error, setError] = useState('')
  const request = useRef<AbortController | null>(null)
  const selected = useRef(repo.events[time])
  useEffect(() => {
    selected.current = repo.events[time]
  }, [repo.events, time])
  useEffect(() => () => request.current?.abort(), [repo.url])
  const list = repo.events.map((entry, index) => ({ entry, index }))
  const commits = list.filter((e) => e.entry.kind === 'commit').length
  const choices = [...new Set(list.map((e) => e.entry.kind))]
  const visible = list.filter(({ entry }) =>
    reach != null
      ? entry.kind === 'pr' && slotForPull(entry.url) === reach
      : filter === 'all' || entry.kind === filter,
  )
  const last = visible.length - 1
  const position = Math.max(
    0,
    visible.findIndex((e) => e.index === time),
  )
  const current = visible[position]?.entry
  const channels = repo.isEmpty ? [] : riverSegments(repo, time)
  const landmarks = [
    ...channels.map((c) => ({ id: 'gate-' + c.slot, index: c.index, count: c.count })),
    ...sitesAt(repo.events, time, channels.length).map((c) => ({
      id: 'site-' + c.slot,
      index: c.index,
      count: 1,
    })),
  ]
  const channel = channels.find((c) => c.index === time)
  const pull = current?.kind === 'pr' ? current.url.split('/').pop() : undefined
  const next = visible[position + 1]?.index
  const seek = (step: number) => {
    setPlaying(false)
    if (visible[step]) setTime(visible[step].index)
  }

  useEffect(() => {
    if (!playing) return
    if (next == null) {
      setPlaying(false)
      return
    }
    const timer = window.setTimeout(() => setTime(next), 1700)
    return () => window.clearTimeout(timer)
  }, [playing, next, setTime])

  function toggle() {
    if (!playing && position === last) setTime(visible[0].index)
    setPlaying(!playing)
  }
  async function expand() {
    if (request.current) return
    const ctrl = new AbortController()
    request.current = ctrl
    setPlaying(false)
    setFetching(true)
    setError('')
    try {
      const next = await loadOlderCommits(login, repo, ctrl.signal)
      if (!ctrl.signal.aborted) {
        const index = next.events.indexOf(selected.current)
        if (index >= 0) onExpand(next, index)
      }
    } catch {
      if (!ctrl.signal.aborted) setError('暂时无法读取更早提交，请稍后重试。')
    } finally {
      request.current = null
      if (!ctrl.signal.aborted) setFetching(false)
    }
  }
  function changeFilter(kind: EventKind | 'all') {
    setPlaying(false)
    setFilter(kind)
    setReach(undefined)
    if (kind !== 'all' && current?.kind !== kind) {
      const first = list.find((e) => e.entry.kind === kind)
      if (first) setTime(first.index)
    }
  }

  function inspect(index: number) {
    setPlaying(false)
    setReach(undefined)
    if (filter !== 'all' && filter !== repo.events[index].kind) setFilter('all')
    setTime(index)
    requestAnimationFrame(() => {
      const scroll = document.querySelector('.archive-scroll')
      const row = scroll?.querySelector<HTMLElement>('[data-active="true"]')
      if (scroll && row)
        scroll.scrollTop +=
          row.getBoundingClientRect().top - scroll.getBoundingClientRect().top - scroll.clientHeight * 0.54
    })
  }

  return (
    <section className="archive-timeline" aria-label="地貌演化">
      {createPortal(
        landmarks.map(({ id, index, count }) => {
          const e = repo.events[index]
          const pr = e.kind === 'pr'
          const label = pr ? '#' + e.url.split('/').pop() + ' · ' + gateStates[gateState(e)] : kinds[e.kind]
          return (
            <button
              key={id}
              id={id}
              className="archive-hit"
              aria-label={'定位' + label + ' ' + e.title}
              aria-pressed={time === index}
              onClick={() => inspect(index)}
              title={e.title}
            >
              {pr && (
                <span>
                  {label}
                  {count > 1 && time !== index ? ' · 本段 ' + count + ' 条' : ''}
                </span>
              )}
            </button>
          )
        }),
        document.getElementById('root')!,
      )}
      <div className="archive-player">
        <div className="archive-heading">
          <strong>
            <History size={17} />
            演化记录
          </strong>
          {!!list.length && (
            <label>
              <SlidersHorizontal size={13} />
              {filter === 'all' ? '全部记录' : kinds[filter]}
              <ChevronDown size={13} />
              <select
                value={filter}
                aria-label="按记录类型筛选"
                onChange={(e) => changeFilter(e.target.value as typeof filter)}
              >
                <option value="all">全部记录</option>
                {choices.map((k) => (
                  <option key={k} value={k}>
                    {kinds[k]}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
        {current && (
          <div className="archive-controls">
            <button
              onClick={toggle}
              disabled={last <= 0}
              aria-label={playing ? '暂停回放' : '播放演化记录'}
            >
              {playing ? <Pause size={16} fill="currentColor" /> : <Play size={16} fill="currentColor" />}
            </button>
            <button disabled={position === 0} aria-label="上一条记录" onClick={() => seek(position - 1)}>
              <ChevronLeft size={19} />
            </button>
            <input
              type="range"
              aria-label="演化时间"
              min={0}
              max={Math.max(1, last)}
              value={position}
              disabled={last <= 0}
              aria-valuetext={dateOf(current.date) + ' ' + current.title}
              onChange={(e) => seek(Number(e.target.value))}
            />
            <button disabled={position === last} aria-label="下一条记录" onClick={() => seek(position + 1)}>
              <ChevronRight size={19} />
            </button>
            <span>
              {position + 1} / {visible.length}
            </span>
          </div>
        )}
        {current && (
          <div className="archive-current">
            <div>
              <time>{dateOf(current.date)}</time> · {kinds[current.kind]} {current.state}
              {link(current.url) && (
                <a href={link(current.url)} {...external}>
                  原始记录 <ExternalLink size={12} />
                </a>
              )}
            </div>
            <p>{current.title}</p>
            {pull && (
              <small className="archive-branch">
                <b>#{pull}</b>
                {channel?.state === 'merged' && channel.connects
                  ? '汇入主河'
                  : gateStates[gateState(current)]}
                {(current.head || current.base) && (
                  <span title={[current.head || '未知来源', current.base || '未知目标'].join(' → ')}>
                    {current.head || '未知来源'} → {current.base || '未知目标'}
                  </span>
                )}
              </small>
            )}
            {channel && (
              <div className="archive-reach">
                <button
                  aria-pressed={reach != null}
                  onClick={() => {
                    setPlaying(false)
                    setFilter('pr')
                    setReach(reach != null ? undefined : channel.slot)
                  }}
                >
                  {reach != null ? '查看全部河段' : '只看本段 · ' + channel.count + ' 条 PR'}
                </button>
                {onVisitGate && (
                  <button onClick={() => onVisitGate(channel.slot)}>
                    到河边 <ArrowUpRight size={13} />
                  </button>
                )}
              </div>
            )}
            {channel && reach != null && (
              <small className="reach-totals">
                本段截至此时 · 待处理 {channel.totals.open} · 已合并 {channel.totals.merged} · 关闭未合并{' '}
                {channel.totals.closed}
              </small>
            )}
          </div>
        )}
      </div>
      <div className="archive-window archive-muted">
        <span role="status">
          {loading ? (
            '正在读取公开记录…'
          ) : !repo.history ? (
            '部分公开记录暂不可用'
          ) : list.length <= 1 ? (
            '暂未发现更多公开记录'
          ) : (filter === 'all' || filter === 'commit') && commits > 0 ? (
            <>
              已载入默认分支 {commits}
              {repo.commits?.total != null ? ' / ' + repo.commits.total : ''} 条提交
            </>
          ) : filter === 'pr' && channels.length ? (
            <>
              截至此时 {channels.reduce((sum, c) => sum + c.count, 0)} 条 PR · {channels.length}{' '}
              段支流，闸门显示各段最近事件
            </>
          ) : (
            '近期公开记录，按时间排列'
          )}
        </span>
        {!loading && repo.history && repo.commits?.next && (filter === 'all' || filter === 'commit') && (
          <button onClick={expand} disabled={fetching}>
            <History size={14} />
            {fetching ? '正在读取…' : '加载更早提交'}
          </button>
        )}
        {error && <span role="alert">{error}</span>}
      </div>
      {visible.map(({ entry: e, index }) => {
        const Icon = icons[e.kind]
        return (
          <div key={index} className="archive-event" data-active={index === time}>
            <button
              aria-current={index === time ? 'step' : undefined}
              onClick={() => {
                setPlaying(false)
                setTime(index)
              }}
            >
              <Icon size={18} />
              <span>
                <small>
                  {dateOf(e.date)} · {kinds[e.kind]} {e.state}
                </small>
                <span title={e.title}>{e.title}</span>
              </span>
            </button>
            {link(e.url) && (
              <a href={link(e.url)} {...external} aria-label={'查看原始记录 ' + e.title}>
                <ArrowUpRight size={17} />
              </a>
            )}
          </div>
        )
      })}
    </section>
  )
}

export default function Archive(props: Props) {
  const closeRef = useRef<HTMLButtonElement>(null)
  const scrollRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const last = document.activeElement
    closeRef.current?.focus({ preventScroll: true })
    return () => {
      if (last instanceof HTMLElement && last.isConnected) last.focus({ preventScroll: true })
    }
  }, [])
  useEffect(() => {
    scrollRef.current?.scrollTo({ top: 0 })
  }, [props.tab, props.repo.url])
  return (
    <aside
      className="archive"
      data-tab={props.tab}
      role="dialog"
      aria-labelledby="archive-title"
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.stopPropagation()
          props.onClose()
        }
        if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', ' '].includes(e.key)) e.stopPropagation()
      }}
      onWheel={(e) => e.stopPropagation()}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div className="archive-top">
        <div>
          <span>
            <BookOpen size={16} />
            星球档案馆 <b>·</b> @{props.login}
          </span>
          <h2 id="archive-title" title={props.repo.name}>
            {props.repo.name}
          </h2>
        </div>
        {props.star}
        <button ref={closeRef} aria-label="关闭档案馆" onClick={props.onClose}>
          <X size={20} />
        </button>
      </div>
      <div className="archive-tabs" role="tablist" aria-label="星球档案馆分区">
        <button
          type="button"
          role="tab"
          aria-selected={props.tab === 'timeline'}
          className={'archive-tab' + (props.tab === 'timeline' ? ' active' : '')}
          onClick={() => props.onTab('timeline')}
        >
          <History size={15} />
          <span>仓库时间线</span>
          {props.repo.events.length > 0 && <small>{props.repo.events.length}</small>}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={props.tab === 'readme'}
          className={'archive-tab' + (props.tab === 'readme' ? ' active' : '')}
          onClick={() => props.onTab('readme')}
        >
          <BookOpenText size={15} />
          README
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={props.tab === 'crew'}
          className={'archive-tab' + (props.tab === 'crew' ? ' active' : '')}
          onClick={() => props.onTab('crew')}
        >
          <UsersRound size={15} />
          <span>贡献者</span>
          {props.crew.all.length > 0 && (
            <small>
              {props.crew.all.length}
              {props.crew.more ? '+' : ''}
            </small>
          )}
        </button>
      </div>
      <div ref={scrollRef} className="archive-scroll" key={props.repo.url}>
        {props.tab === 'readme' ? (
          <div role="tabpanel" aria-label="README">
            <Suspense
              fallback={
                <p role="status" className="archive-muted">
                  正在翻开 README…
                </p>
              }
            >
              <Readme login={props.login} repo={props.repo} onOpenRepo={props.onOpenRepo} />
            </Suspense>
          </div>
        ) : props.tab === 'crew' ? (
          <div role="tabpanel" aria-label="贡献者">
            <CrewPanel {...props} />
          </div>
        ) : (
          <div role="tabpanel" aria-label="仓库时间线">
            <Story {...props} />
            <Timeline {...props} />
          </div>
        )}
      </div>
    </aside>
  )
}
