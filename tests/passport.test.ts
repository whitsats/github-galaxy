import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { computePassport } from '../src/critterTalk.ts'
import { graphUser, marks } from '../src/model.ts'

const empty = { species: [], seen: [], stars: [], visitedLogins: [] }

test('a new passport has no visits or badges and shows the built-in language catalog', () => {
  const passport = computePassport(empty)
  assert.equal(passport.universes, 0)
  assert.equal(passport.unlockedCount, 0)
  assert.equal(passport.speciesCount, 0)
  assert.equal(passport.speciesTotal, Object.keys(marks).length)
})

test('arrival badges count distinct owners even before the first planet landing', () => {
  const visits = ['whitsats', 'Whitsats', ' WHITSATS ', '', '  ']
  for (const count of [1, 2, 3, 4, 5, 6]) {
    const passport = computePassport({ ...empty, visitedLogins: visits })
    assert.equal(passport.universes, count)
    assert.equal(passport.planets, 0)
    for (const [id, goal] of [
      ['first-stamp', 1],
      ['hopper', 2],
      ['diplomat', 5],
    ] as const) {
      const badge = passport.badges.find((b) => b.id === id)
      assert.ok(badge)
      assert.equal(badge.unlocked, count >= goal)
      assert.equal(badge.progress, `${Math.min(count, goal)}/${goal}`)
    }
    visits.push(`owner-${count}`)
  }
})

test('each additional language expands the catalog once even if multiple languages share a model', () => {
  const species = [...Object.keys(marks), 'Dockerfile', 'Makefile', 'Dockerfile', 'Python']
  const passport = computePassport({ ...empty, species })
  assert.equal(passport.speciesCount, Object.keys(marks).length + 2)
  assert.equal(passport.speciesTotal, passport.speciesCount)
})

test('discovering all languages in the bundled galaxy matches the collection grid', () => {
  const snapshot = readFileSync(new URL('../public/whitsats.json', import.meta.url), 'utf8')
  const { repos } = graphUser(JSON.parse(snapshot))
  const species = repos.flatMap((repo) => repo.languages.map((language) => language.name))
  const passport = computePassport({ ...empty, species })
  assert.equal(passport.speciesCount, new Set(species).size)
  assert.equal(passport.speciesTotal, new Set([...species, ...Object.keys(marks)]).size)
  assert.ok(passport.speciesCount <= passport.speciesTotal)
})
