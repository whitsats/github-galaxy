import test from 'node:test'
import assert from 'node:assert/strict'
import { Color, Matrix4, Vector3 } from 'three'
import { lang, seedOf, themeOf, type Repo } from '../src/model.ts'
import { Regions } from '../src/regions.ts'

function regions(sizes: Record<string, number>, bytes?: number, name = 'sample') {
  const repo: Repo = {
    name,
    url: 'https://github.com/example/' + name,
    description: '',
    createdAt: '2026-01-01',
    isArchived: false,
    isFork: false,
    history: false,
    events: [],
    bytes,
    languages: Object.entries(sizes).map(([key, size]) => lang(key, size)),
  }
  return new Regions(repo, themeOf(repo), seedOf(repo.url))
}

// A Fibonacci lattice samples equal areas without favoring the poles.
function* sphere(n: number) {
  const step = Math.PI * (3 - Math.sqrt(5))
  for (let i = 0; i < n; i++) {
    const y = 1 - (2 * i + 1) / n
    const r = Math.sqrt(1 - y * y)
    yield new Vector3(r * Math.cos(i * step), y, r * Math.sin(i * step))
  }
}

function checkCoverage(world: Regions, expected: Record<string, number>) {
  const samples = 16384
  const counts = new Map<string, number>()
  for (const p of sphere(samples)) {
    const { name } = world.zone(p)
    counts.set(name, (counts.get(name) ?? 0) + 1)
  }
  assert.deepEqual([...counts.keys()].sort(), Object.keys(expected).sort())
  for (const [name, share] of Object.entries(expected)) {
    const area = counts.get(name)! / samples
    assert.ok(Math.abs(area - share) < 0.003, `${name}: measured ${area}, expected ${share}`)
  }
}

function paint(world: Regions, p: Vector3) {
  const color = new Color('#bcbebe')
  world.tint(p, color, 1, 0)
  return color
}

test('a repository reproduces the same terrain colors and prop zones at any elevation', () => {
  const sizes = { JavaScript: 34, Python: 33, HTML: 33 }
  const first = regions(sizes, 100)
  const again = regions(sizes, 100)
  const other = regions(sizes, 100, 'another')
  const frame = new Matrix4()
  let distinct = false
  for (const p of sphere(512)) {
    frame.setPosition(p.clone().multiplyScalar(1.24))
    assert.equal(first.at(frame).name, again.zone(p).name)
    assert.deepEqual(paint(first, p), paint(again, p))
    if (!paint(first, p).equals(paint(other, p))) distinct = true
  }
  assert.ok(distinct)
})

test('twisted regions preserve the byte shares of dominant and secondary languages', () => {
  checkCoverage(regions({ JavaScript: 34, Python: 33, HTML: 33 }, 100), {
    JavaScript: 0.34,
    Python: 0.33,
    HTML: 0.33,
  })
  checkCoverage(regions({ TypeScript: 780, PHP: 145, Ruby: 70, C: 5 }, 1000, 'ice'), {
    TypeScript: 0.78,
    PHP: 0.145,
    Ruby: 0.07,
    C: 0.005,
  })
})

test('a narrow third region contributes pigment alongside the two neighboring languages', () => {
  const world = regions({ Python: 500, JavaScript: 499, Ruby: 1 }, 1000)
  const middle = [...sphere(8192)].find((p) => world.zone(p).name === 'Ruby')
  assert.ok(middle)
  const tint = paint(world, middle)
  // Swap each pigment separately, keeping the biome, boundaries and seed fixed.
  for (const alternative of [
    regions({ PHP: 500, JavaScript: 499, Ruby: 1 }, 1000),
    regions({ Python: 500, Java: 499, Ruby: 1 }, 1000),
    regions({ Python: 500, JavaScript: 499, HTML: 1 }, 1000),
  ]) {
    assert.ok(!tint.equals(paint(alternative, middle)))
  }
})

test('partial and missing language data leave unassigned terrain neutral', () => {
  const partial = regions({ Java: 55, PHP: 25, C: 0 }, 100)
  checkCoverage(partial, { Java: 0.55, PHP: 0.25, '': 0.2 })
  const empty = regions({}, 0)
  for (const p of sphere(32)) {
    assert.equal(empty.zone(p).name, '')
    assert.deepEqual(paint(empty, p), new Color('#bcbebe'))
  }
  checkCoverage(regions({ Python: 0 }), { Python: 1 })
})
