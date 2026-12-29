import test from 'node:test'
import assert from 'node:assert/strict'
import { historyOf, type Entry } from '../src/model.ts'
import { riverSegments, sitesAt } from '../src/streams.ts'
import { FLIGHT_MS, flightAt } from '../src/layout.ts'

const sample = {
  url: 'https://github.com/yt-dlp/yt-dlp/pull/18315',
  title: 'Bump deno',
  createdAt: '2026-12-22T19:32:00Z',
  mergedAt: '2026-12-22T19:42:47Z',
  headRefName: 'deps/deno-2.9.10',
  baseRefName: 'master',
}
const history = (rows: Partial<typeof sample>[]) => ({
  events: historyOf({ pullRequests: { nodes: rows } }),
  defaultBranch: 'master',
})

test('replay a real PR at the same gate, without revealing a future merge', () => {
  const repo = history([sample])
  const [before] = riverSegments(repo, 0)
  assert.equal(before.state, 'open')
  assert.equal(repo.events[0].head, 'deps/deno-2.9.10')
  assert.equal(repo.events[1].base, 'master')
  assert.deepEqual(riverSegments(repo, 1), [
    {
      ...before,
      index: 1,
      count: 1,
      state: 'merged',
      connects: true,
      totals: { open: 0, merged: 1, closed: 0 },
    },
  ])
  assert.deepEqual(riverSegments(repo, 0), [before])
  assert.deepEqual(riverSegments(repo, -1), riverSegments(repo, 1))
  assert.deepEqual(riverSegments(history([]), 0), [])
})

test('no main channel join is inferred for another target or missing refs', () => {
  const other = history([{ ...sample, baseRefName: 'next' }])
  assert.equal(riverSegments(other, 1)[0].connects, false)
  const legacy = history([{ ...sample, baseRefName: undefined, headRefName: undefined }])
  assert.equal(riverSegments(legacy, 1)[0].connects, false)
  assert.equal(riverSegments({ events: history([sample]).events }, 1)[0].connects, false)
})

test('closed PRs dry out, repeated records do not produce extra tributaries', () => {
  const closed = { ...sample, closedAt: sample.mergedAt, mergedAt: undefined }
  const repo = history([closed, closed])
  assert.equal(riverSegments(repo, 0)[0].state, 'open')
  assert.equal(riverSegments(repo, -1)[0].state, 'closed')
  assert.equal(riverSegments(repo, -1)[0].count, 1)
})

test('dense history caps the gate count and the selected PR represents its stretch', () => {
  const repo = history(Array.from({ length: 100 }, (_, i) => ({ ...sample, url: sample.url + i })))
  const result = riverSegments(repo, -1)
  assert.equal(result.length, 4)
  assert.equal(
    result.reduce((n, c) => n + c.count, 0),
    100,
  )
  assert.equal(
    result.reduce((n, c) => n + c.totals.merged, 0),
    100,
  )
  assert.deepEqual(sitesAt(repo.events, 199, 4), [])
  for (let i = 0; i < repo.events.length; i++) {
    const active = riverSegments(repo, i).find((c) => c.index === i)!
    assert.equal(active.state, i < 100 ? 'open' : 'merged')
  }
})

test('ten thousand PRs still occupy four stretches, with correct subtotals', () => {
  const events = Array.from(
    { length: 10000 },
    (_, i): Entry => ({
      kind: 'pr',
      url: sample.url + i,
      title: sample.title,
      date: sample.createdAt,
      state: ['已合并', '已关闭', '已创建'][i % 3],
    }),
  )
  const result = riverSegments({ events }, -1)
  assert.equal(result.length, 4)
  assert.equal(
    result.reduce((n, c) => n + c.totals.open, 0),
    3333,
  )
  assert.equal(
    result.reduce((n, c) => n + c.totals.merged, 0),
    3334,
  )
  assert.equal(
    result.reduce((n, c) => n + c.totals.closed, 0),
    3333,
  )
})

test('a milestone keeps its peak as it closes and as the timeline rewinds', () => {
  const events: Entry[] = historyOf({
    milestones: { nodes: [{ ...sample, mergedAt: null, closedAt: sample.mergedAt }] },
  })
  const [cloud] = sitesAt(events, 0, 0)
  const [flag] = sitesAt(events, 1, 4)
  assert.equal(cloud.slot, flag.slot)
  assert.equal(events[cloud.index].state, '已创建')
  assert.equal(events[flag.index].state, '已关闭')
  assert.deepEqual(sitesAt(events, 0, 0), [cloud])
})

test('the flight uses one monotonic clock with overlapping craft and crew', () => {
  const start = flightAt(-1)
  assert.deepEqual(start, { t: 0, travel: 0, approach: 0, craft: 1, crew: 0, orbit: 1 })
  let last = start
  let overlap = false
  for (let ms = 0; ms <= FLIGHT_MS; ms += 5) {
    const now = flightAt(ms)
    assert.ok(now.approach >= last.approach && now.travel >= last.travel && now.crew >= last.crew)
    assert.ok(now.orbit <= last.orbit && now.craft <= last.craft)
    if (now.crew > 0 && now.craft > 0) overlap = true
    last = now
  }
  assert.equal(overlap, true)
  assert.deepEqual(flightAt(FLIGHT_MS + 1), { t: 1, travel: 1, approach: 1, craft: 0, crew: 1, orbit: 0 })
})
