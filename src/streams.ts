import { seedOf, type Repo, type Entry } from './model.ts'

export type Channel = {
  slot: number
  index: number
  count: number
  totals: Record<Channel['state'], number>
  state: 'open' | 'merged' | 'closed'
  connects: boolean
}

type History = Pick<Repo, 'events' | 'defaultBranch'>
export const gateStates = { open: '闸门半开', merged: '已合流', closed: '干河道' }
export const slotForPull = (url: string) => seedOf(url) % 4

export function gateState(e: Entry) {
  return e.state === '已合并' ? 'merged' : e.state === '已关闭' ? 'closed' : 'open'
}

// Replay only the observed prefix. A PR occupies the same stretch at creation,
// at its final event and after loading older commits. The last event in each
// cluster controls its gate, so the current PR always has a legible state.
export function riverSegments(repo: History, time: number) {
  const { events, defaultBranch } = repo
  const seen = new Set<string>()
  const channels = new Map<number, Channel>()
  const end = time < 0 ? events.length - 1 : Math.min(time, events.length - 1)
  for (let i = end; i >= 0; i--) {
    const e = events[i]
    if (e.kind !== 'pr' || seen.has(e.url)) continue
    seen.add(e.url)
    const slot = slotForPull(e.url)
    const state = gateState(e)
    const channel = channels.get(slot) ?? {
      slot,
      index: i,
      count: 0,
      state,
      totals: { open: 0, merged: 0, closed: 0 },
      connects: !!defaultBranch && e.base === defaultBranch,
    }
    channel.totals[state]++
    channel.count++
    channels.set(slot, channel)
  }
  return [...channels.values()].sort((a, b) => a.slot - b.slot)
}

// Milestone creation and closure share a peak. Other records are grouped by
// period. Leave space on the riverbanks when there are several active gates.
export function sitesAt(events: Entry[], time: number, channels: number) {
  const count = events.length
  const end = Math.min(time, count - 1)
  const slots = channels ? [0, 2, 4] : [0, 1, 2, 3, 4, 5]
  const sites = new Map<number, number>()
  for (let i = 0; i <= end; i++) {
    const e = events[i]
    if (e.kind === 'pr') continue
    const bin =
      count === 1 ? Math.floor(slots.length / 2) : Math.round((i * (slots.length - 1)) / (count - 1))
    sites.set(e.kind === 'milestone' ? (seedOf(e.url) % 3) * 2 : slots[bin], i)
  }
  return [...sites].map(([slot, index]) => ({ slot, index }))
}
