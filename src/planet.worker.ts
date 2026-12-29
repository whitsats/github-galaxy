import * as T from 'three'
import { buildPlanet } from './galaxy'
import { groundCover } from './finishes'
import { themeOf, seedOf, type Repo } from './model'

type BuildJob = { repo: Repo; low: boolean }

// Only the flat, static mesh batches go through the worker. Send the actual
// typed arrays without duplicating hundreds of thousands of vertices as JSON.
function bake({ repo, low }: BuildJob) {
  const world = buildPlanet(repo)
  const plants = repo.isEmpty
    ? new T.Group()
    : groundCover(themeOf(repo), seedOf(repo.url), !low, world.userData.regions)
  const transfer: ArrayBuffer[] = []
  function pack(group: T.Group) {
    return group.children.map((node) => {
      const m = node as T.Mesh<T.BufferGeometry, T.MeshStandardMaterial | T.MeshBasicMaterial>
      const g = m.geometry,
        mat = m.material
      const attributes = Object.entries(g.attributes).map(([name, attr]) => {
        transfer.push(attr.array.buffer as ArrayBuffer)
        return { name, size: attr.itemSize, array: attr.array }
      })
      if (g.index) transfer.push(g.index.array.buffer as ArrayBuffer)
      g.computeBoundingSphere()
      m.updateMatrix()
      return {
        attributes,
        index: g.index?.array,
        columns: g.userData.columns as number | undefined,
        sphere: [...g.boundingSphere!.center.toArray(), g.boundingSphere!.radius],
        matrix: m.matrix.toArray(),
        roughness: 'roughness' in mat ? mat.roughness : null,
        textured: !!mat.map,
        bump: 'bumpScale' in mat && mat.bumpMap ? mat.bumpScale : 0,
        color: mat.color.getHex(),
        side: mat.side,
        transparent: mat.transparent,
        vertexColors: mat.vertexColors,
        depthWrite: mat.depthWrite,
      }
    })
  }
  const obstacles = world.userData.obstacles as { center: T.Vector3; radius: number }[] | undefined
  return {
    data: {
      terrain: pack(world),
      plants: pack(plants),
      obstacles: obstacles?.map((b) => ({ center: b.center.toArray(), radius: b.radius })),
    },
    transfer,
  }
}

export type BakedWorld = ReturnType<typeof bake>['data']
self.onmessage = ({ data }: MessageEvent<BuildJob>) => {
  const result = bake(data)
  self.postMessage(result.data, { transfer: result.transfer })
}
