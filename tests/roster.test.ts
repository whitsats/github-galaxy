import { test } from 'node:test'
import assert from 'node:assert/strict'
import { crewTrim, ownsGalaxy, rosterFor } from '../src/roster.ts'

test('guest and other visitors have one host even without contributor data', () => {
  for (const visitor of [undefined, 'third-person']) {
    const self = ownsGalaxy(visitor, 'Nova')
    const roster = rosterFor([], 'Nova', '/avatar.jpg', self)
    assert.deepEqual(roster.all, [{ login: 'Nova', avatarUrl: '/avatar.jpg', isHost: true }])
    assert.equal(crewTrim(roster.seats[0], 0), '#ff9135')
    assert.equal(roster.seats[0].contributions, undefined)
  }
})

test('a matching contribution upgrades the host in place, including their avatar and count', () => {
  const data = [{ login: 'guest' }, { login: 'nOVA', contributions: 34, avatarUrl: '/profile' }]
  const { all, seats } = rosterFor(data, 'Nova', '/avatar', false)
  assert.deepEqual(all, [
    { login: 'Nova', avatarUrl: '/profile', contributions: 34, isHost: true },
    data[0],
  ])
  assert.equal(seats[0], all[0])
  assert.equal(crewTrim(seats[1], 1), '#56acff')
})

test('a signed-in host keeps their real credit but never has a second suit in the room', () => {
  const self = ownsGalaxy('nova', 'NOVA')
  assert.equal(self, true)
  const others = [{ login: 'a' }, { login: 'b' }, { login: 'c' }]
  const { all, seats } = rosterFor(
    [...others, { login: 'nova', contributions: 6 }],
    'Nova',
    '/avatar',
    self,
  )
  assert.equal(all[0].contributions, 6)
  assert.deepEqual(seats, others)
  assert.deepEqual(rosterFor([], 'Nova', '/avatar', self), { all: [], seats: [] })
})
