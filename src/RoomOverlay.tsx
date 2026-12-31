import {
  ArrowLeft,
  Award,
  BookOpenText,
  ChevronLeft,
  ChevronRight,
  Globe2,
  Images,
  History,
  PawPrint,
  UsersRound,
  ZoomIn,
  ZoomOut,
} from 'lucide-react'
import { groupSize, type Roster } from './useRoster'
import { stops, type Exhibit, type RoomVisit } from './room'
import './room.css'

const icons = {
  badges: Award,
  stamps: Globe2,
  album: Images,
  species: PawPrint,
  timeline: History,
  readme: BookOpenText,
  crew: UsersRound,
}
type Props = {
  room: RoomVisit
  w: number
  toggleView: () => void
  crew: Roster
  near?: Exhibit
  highlight: (login?: string) => void
  exit: () => void
}

export function RoomOverlay({ room, w, crew, near, highlight, exit, toggleView }: Props) {
  const { kind, members, onExhibit, onTravel } = room
  const count = Math.ceil(crew.seats.length / groupSize)
  return (
    <section
      className="room-overlay"
      data-close={room.closeUp}
      aria-label={kind === 'cabin' ? '收集小屋室内' : '档案馆室内'}
    >
      <div className="room-top">
        <button className="pill glass" onClick={exit} autoFocus>
          <ArrowLeft size={17} />
          {kind === 'cabin' ? '回到基地' : '回到星球'}
        </button>
        <h2>{kind === 'cabin' ? '基地收集小屋' : '星球档案馆'}</h2>
      </div>
      {!room.closeUp &&
        stops[kind].map(({ id, title }) => {
          const Icon = icons[id]
          return (
            <button
              key={id}
              className="room-stop"
              data-near={near === id}
              id={'room-' + id}
              onClick={() => onExhibit(id)}
            >
              <Icon size={15} />
              {title}
            </button>
          )
        })}
      {members.map(({ login, contributions, isHost }, i) => (
        <button
          key={login}
          className={isHost ? 'room-name room-host' : 'room-name'}
          id={'companion-' + i}
          aria-label={(isHost ? '星系主人 ' : '') + '@' + login}
          title={
            (isHost ? '星系主人 ' : '拜访 ') +
            '@' +
            login +
            (contributions != null ? ` · ${contributions} 次贡献` : '')
          }
          onMouseEnter={() => highlight(login)}
          onMouseLeave={() => highlight()}
          onFocus={() => highlight(login)}
          onBlur={() => highlight()}
          onClick={() => (isHost ? highlight(login) : onTravel(login))}
        >
          {isHost && <small>星系主人</small>}
          <span className="room-handle">
            <span>@{login.slice(0, -2)}</span>
            {login.slice(-2)}
          </span>
        </button>
      ))}
      <div className="room-help">
        {kind === 'archive' && crew.status && <small role="status">{crew.status}</small>}
        {members.length > 0 && (
          <button className="room-camera pill glass" onClick={toggleView}>
            {room.closeUp ? (
              <>
                <ZoomOut size={16} />
                回到全景
              </>
            ) : (
              <>
                <ZoomIn size={16} />
                近看同伴
              </>
            )}
          </button>
        )}
        {near ? (
          <button className="gold" onClick={() => onExhibit(near)}>
            {w >= 650 && 'E · '}查看{stops[kind].find((s) => s.id === near)?.title}
          </button>
        ) : (
          <span>
            {room.closeUp
              ? members.some((m) => !m.isHost)
                ? '拖动视角 · 点铭牌拜访'
                : '拖动视角 · 点主人打招呼'
              : w >= 650
                ? 'W A S D 或点地板走动　拖动视角　E 查看　Esc 出门'
                : '点地板走动 · 拖动视角 · 轻触展品查看'}
          </span>
        )}
      </div>
      {kind === 'archive' && (count > 1 || crew.more || crew.error) && (
        <div className="crew-switch" role="group" aria-label="室内贡献者分组">
          {count > 1 && (
            <>
              <button
                aria-label="上一组贡献者"
                disabled={!crew.group}
                onClick={() => crew.setGroup(crew.group - 1)}
              >
                <ChevronLeft size={16} />
              </button>
              <select
                aria-label="选择贡献者分组"
                value={crew.group}
                onChange={(e) => crew.setGroup(Number(e.target.value))}
              >
                {Array.from({ length: count }, (_, i) => (
                  <option key={i} value={i}>
                    第 {i + 1} / {count} 组
                  </option>
                ))}
              </select>
              <button
                aria-label="下一组贡献者"
                disabled={crew.group >= count - 1}
                onClick={() => crew.setGroup(crew.group + 1)}
              >
                <ChevronRight size={16} />
              </button>
            </>
          )}
          {(crew.more || crew.error) && (
            <button disabled={crew.busy} onClick={crew.fetchMore}>
              {crew.error ? '重试' : '加载更多'}
            </button>
          )}
          <button onClick={() => onExhibit('crew')}>
            名单 · {crew.all.length}
            {crew.more ? '+' : ''}
          </button>
        </div>
      )}
    </section>
  )
}
