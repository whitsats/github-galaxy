import { useMemo, useEffect, useRef, type MutableRefObject } from 'react'
import { useFrame } from '@react-three/fiber'
import * as T from 'three'
import { glowTexture, v } from './galaxy'
import { createCritter } from './critters'
import type { Resident } from './sites'

const UP = v(0, 1, 0)
const STAR_GEO = new T.OctahedronGeometry(0.11, 0)
const STAR_MAT_GOLD = new T.MeshBasicMaterial({ color: '#ffe585', transparent: true, opacity: 1 })
const STAR_MAT_CYAN = new T.MeshBasicMaterial({ color: '#8ff6ff', transparent: true, opacity: 1 })
const BURST_DIRS = Array.from({ length: 8 }, (_, i) => {
  const a = (i * Math.PI * 2) / 8 + 0.25
  return [Math.cos(a), Math.sin(a)] as const
})

function Friend({
  data,
  template,
  reduce,
  focus,
  interactive,
  reactTimes,
  onInteract,
}: {
  data: Resident
  template: T.Group
  reduce: boolean
  focus: boolean
  interactive: boolean
  reactTimes?: MutableRefObject<Record<string, number>>
  onInteract?: (resident: Resident) => void
}) {
  // Share geometry and materials across siblings of the same language.
  const model = useMemo(() => template.clone(), [template])
  const base = useRef<T.Group>(null!)
  const shadow = useRef<T.MeshBasicMaterial>(null!)
  const burst = useRef<T.Group>(null!)
  const frame = useMemo(
    () => ({
      q: new T.Quaternion(),
      inv: new T.Quaternion(),
      n: v(),
      x: v(),
      z: v(),
      cam: v(),
      basis: new T.Matrix4(),
      spin: new T.Quaternion(),
    }),
    [],
  )
  const shadowSize = Math.max(1.05, Math.min(2.1, (data.radius / data.scale) * 2.15))

  useFrame(({ clock }) => {
    const t = reduce ? 0 : clock.elapsedTime + data.phase
    const { n, q, inv, x, z, cam, basis, spin } = frame
    n.copy(data.dir)
    base.current.position.copy(n).multiplyScalar(data.floor)

    // Stand strictly upright along the surface normal and turn around the local Y axis
    // to face the viewer, avoiding any forward/backward pitch that sinks feet into terrain.
    q.copy(base.current.parent!.quaternion)
    inv.copy(q).invert()
    cam.set(0, 0, 1).applyQuaternion(inv)
    z.copy(cam).addScaledVector(n, -cam.dot(n))
    if (z.lengthSq() < 1e-6) {
      z.set(1, 0, 0).cross(n)
    }
    z.normalize()
    x.crossVectors(n, z).normalize()
    base.current.quaternion.setFromRotationMatrix(basis.makeBasis(x, n, z))

    // Interaction reaction: joyful jump + 360° celebratory twirl + star burst over 1.05s.
    const started = reactTimes?.current[data.id] ?? 0
    const reactElapsed = started > 0 ? (performance.now() - started) / 1050 : 2
    const reacting = !reduce && reactElapsed >= 0 && reactElapsed < 1

    const glance = reduce ? 0 : Math.sin(t * 0.92) * 0.18
    const twirl = reacting ? (1 - (1 - reactElapsed) ** 3) * Math.PI * 2 : 0
    const sway = reduce ? 0 : Math.sin(t * 1.75) * 0.032
    spin.setFromAxisAngle(UP, glance + twirl)
    base.current.quaternion.multiply(spin)
    model.rotation.set(0, 0, sway)

    const hop = reduce ? 0 : Math.max(0, Math.sin(t * 2.7)) ** 2
    const joyJump = reacting ? Math.sin(reactElapsed * Math.PI) * 0.56 : 0
    const tiltLift = Math.abs(sway) * (data.radius / data.scale) * 0.45
    model.position.y = tiltLift + hop * 0.048 + joyJump
    shadow.current.opacity = 0.48 / (1 + 3 * model.position.y)
    const squash = reduce ? 0 : Math.sin(t * 2.1) * 0.022
    const pop = reacting ? 1 + Math.sin(reactElapsed * Math.PI) * 0.16 : 1
    model.scale.set((1 - squash * 0.5) * pop, (1 + squash) * pop, (1 - squash * 0.5) * pop)

    if (burst.current) {
      burst.current.visible = reacting
      if (reacting) {
        const u = reactElapsed
        const spread = 0.25 + u * 1.35
        const rise = 0.55 + Math.sin(u * Math.PI) * 1.15
        const sc = Math.max(0.001, (1 - u) * 1.15)
        burst.current.children.forEach((child, i) => {
          const [dx, dz] = BURST_DIRS[i]
          child.position.set(dx * spread, rise + (i % 2) * 0.22 * (1 - u), dz * spread)
          child.rotation.set(u * 5 + i, u * 7, i)
          child.scale.setScalar(sc)
        })
      }
    }
  })

  return (
    <group
      ref={base}
      scale={data.scale * (focus ? 1 : 1.04)}
      onClick={
        interactive && onInteract
          ? (e) => {
              e.stopPropagation()
              onInteract(data)
            }
          : undefined
      }
      onPointerOver={
        interactive
          ? (e) => {
              e.stopPropagation()
              document.body.style.cursor = 'pointer'
            }
          : undefined
      }
      onPointerOut={
        interactive
          ? () => {
              document.body.style.cursor = ''
            }
          : undefined
      }
    >
      <Contact size={shadowSize} materialRef={shadow} />
      <primitive object={model} />
      {interactive && (
        <group ref={burst} visible={false}>
          {BURST_DIRS.map((_, i) => (
            <mesh
              key={i}
              geometry={STAR_GEO}
              material={i % 2 === 0 ? STAR_MAT_GOLD : STAR_MAT_CYAN}
            />
          ))}
        </group>
      )}
    </group>
  )
}

// Cache normalized critter templates across world switches to avoid rebuilding identical meshes.
const critterTemplates = new Map<string, T.Group>()
function getCritterTemplate(name: string) {
  let obj = critterTemplates.get(name)
  if (!obj) {
    obj = createCritter(name)
    obj.traverse((m) => {
      if (m instanceof T.Mesh) {
        m.castShadow = true
        m.receiveShadow = true
      }
    })
    critterTemplates.set(name, obj)
  }
  return obj
}

export function Friends({
  cluster,
  reduce,
  focus,
  interactive = false,
  reactTimes,
  onInteract,
}: {
  cluster: Resident[]
  reduce: boolean
  focus: boolean
  interactive?: boolean
  reactTimes?: MutableRefObject<Record<string, number>>
  onInteract?: (resident: Resident) => void
}) {
  const shown = focus ? cluster : cluster.slice(0, 5)
  return (
    <>
      {shown.map((d) => (
        <Friend
          key={d.id}
          data={d}
          template={getCritterTemplate(d.name)}
          reduce={reduce}
          focus={focus}
          interactive={interactive}
          reactTimes={reactTimes}
          onInteract={onInteract}
        />
      ))}
    </>
  )
}

const contactPlane = new T.PlaneGeometry(1, 1)

export function Contact({
  size,
  materialRef,
}: {
  size: number
  materialRef: MutableRefObject<T.MeshBasicMaterial>
}) {
  const map = useMemo(glowTexture, [])
  return (
    <mesh
      geometry={contactPlane}
      rotation-x={-Math.PI / 2}
      position-y={0.01}
      scale={[size, size * 0.93, 1]}
      raycast={() => {}}
    >
      <meshBasicMaterial ref={materialRef} transparent map={map} color="#241231" depthWrite={false} />
    </mesh>
  )
}

export { Records } from './TimelineLandmarks'
