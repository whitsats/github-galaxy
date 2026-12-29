import * as T from 'three'
import { finishTerrain, groundCover } from './finishes'
import { buildPlanet } from './galaxy'
import { seedOf, themeOf, type Repo } from './model'
import { surfaceGrain } from './planets'
import { random } from './planetKit'
import { Regions } from './regions'
import type { BakedWorld } from './planet.worker'

function restore(r: Repo, packed: BakedWorld) {
  const theme = themeOf(r),
    seed = seedOf(r.url)
  const grain = r.isEmpty ? null : surfaceGrain(random(seed))
  function unpack(parts: BakedWorld['terrain']) {
    const group = new T.Group()
    for (const p of parts) {
      const geom = new T.BufferGeometry()
      for (const a of p.attributes) geom.setAttribute(a.name, new T.BufferAttribute(a.array, a.size))
      if (p.index) geom.setIndex(new T.BufferAttribute(p.index, 1))
      geom.userData.columns = p.columns
      geom.boundingSphere = new T.Sphere(new T.Vector3().fromArray(p.sphere), p.sphere[3])
      const opts = {
        color: p.color,
        side: p.side,
        vertexColors: p.vertexColors,
        transparent: p.transparent,
        depthWrite: p.depthWrite,
      }
      const mat =
        p.roughness == null
          ? new T.MeshBasicMaterial(opts)
          : new T.MeshStandardMaterial({
              ...opts,
              roughness: p.roughness,
              map: p.textured ? grain : null,
              bumpMap: p.bump ? grain : null,
              bumpScale: p.bump,
            })
      const mesh = new T.Mesh(geom, mat)
      new T.Matrix4().fromArray(p.matrix).decompose(mesh.position, mesh.quaternion, mesh.scale)
      group.add(mesh)
    }
    return group
  }
  const planet = unpack(packed.terrain)
  planet.userData.obstacles = packed.obstacles?.map((b) => ({
    center: new T.Vector3().fromArray(b.center),
    radius: b.radius,
  }))
  if (r.languages.length) planet.userData.regions = new Regions(r, theme, seed)
  if (!r.isEmpty) finishTerrain(planet, theme)
  return { planet, undergrowth: unpack(packed.plants) }
}
export type WorldModel = ReturnType<typeof restore>
type Job = { repo: Repo; low: boolean; ready: (model: WorldModel) => void; cancelled: boolean }
const queue: Job[] = []
let worker: Worker | null = null,
  busy = false,
  unavailable = false

// Never queue a long chain of obsolete builds when someone spins the carousel.
function run() {
  if (busy) return
  const job = queue.shift()
  if (!job) return
  if (job.cancelled) return run()
  busy = true
  const { repo, low } = job
  const done = (result?: BakedWorld) => {
    if (!job.cancelled) {
      const model = result ? restore(repo, result) : fallback(repo, low)
      for (const group of [model.planet, model.undergrowth])
        group.traverse((m) => {
          if (m instanceof T.Mesh && m.material.isMeshStandardMaterial)
            m.castShadow = m.receiveShadow = true
        })
      job.ready(model)
    }
    busy = false
    run()
  }
  function failed() {
    worker?.terminate()
    worker = null
    unavailable = true
    done()
  }
  if (unavailable) return done()
  try {
    worker ??= new Worker(new URL('./planet.worker.ts', import.meta.url), { type: 'module' })
    worker.onmessage = (e) => done(e.data)
    worker.onerror = failed
    worker.onmessageerror = failed
    worker.postMessage({ repo: { ...repo, events: [] }, low })
  } catch {
    failed()
  }
}

function fallback(r: Repo, low: boolean) {
  const planet = buildPlanet(r)
  const undergrowth = r.isEmpty
    ? new T.Group()
    : groundCover(themeOf(r), seedOf(r.url), !low, planet.userData.regions)
  return { planet, undergrowth }
}

export function prepareWorld(repo: Repo, low: boolean, main: boolean, ready: Job['ready']) {
  const job = { repo, low, ready, cancelled: false }
  if (main) queue.unshift(job)
  else queue.push(job)
  queueMicrotask(run)
  return () => {
    job.cancelled = true
  }
}
