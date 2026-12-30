import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { type XYZ, matte, satin, shine, joint, part, egg, line, surface } from './mascotGeometry'

const tau = Math.PI * 2

// Light streaks on the domed glass are functions of the reflected view ray.
// The clear centre reveals the face below even on mobile without a refraction pass.
function glassDome() {
  const geometry = new T.SphereGeometry(1, 72, 36, 0, tau, 0, Math.PI / 2)
  geometry.rotateX(Math.PI / 2)
  geometry.scale(0.514, 0.467, 0.33)
  geometry.translate(0, 0, 0.358)
  const material = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    vertexShader: `
      varying vec3 vNormalView;
      void main(){
        vNormalView=normalMatrix*normal;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }
    `,
    fragmentShader: `
      varying vec3 vNormalView;
      float oval(vec2 p,vec2 size,float angle){
        float c=cos(angle),s=sin(angle);
        return length(mat2(c,-s,s,c)*p/size);
      }
      void main(){
        vec3 n=normalize(vNormalView);
        float rim=pow(1.-clamp(n.z,0.,1.),1.46);
        vec3 ray=reflect(vec3(0.,0.,-1.),n);
        float sky=smoothstep(.43,1.,ray.y);
        vec3 tint=mix(vec3(.024,.12,.28),vec3(.21,.54,.85),sky);
        float opacity=.105+.176*sky+.68*rim;
        tint=mix(tint,vec3(.45,.84,1.),rim);
        float panel=1.-smoothstep(.83,1.,oval(n.xy-vec2(-.363,.479),vec2(.15,.061),.66));
        panel+=1.-smoothstep(.67,1.,oval(n.xy-vec2(-.166,.592),vec2(.042,.033),.5));
        float arc=1.-smoothstep(.69,1.,oval(n.xy-vec2(.57,-.44),vec2(.22,.026),.94));
        float strip=1.-smoothstep(.1,1.,oval(n.xy-vec2(-.30,.39),vec2(.36,.105),.67));
        float horizon=smoothstep(.83,.99,-ray.y)*smoothstep(.15,.68,n.z);
        float gleam=.87*panel+.44*arc+.21*strip;
        tint=mix(tint,vec3(.04,.49,.81),.6*horizon);
        opacity+=.13*horizon;
        tint=mix(tint,vec3(.88,.975,1.),gleam);
        gl_FragColor=vec4(tint,clamp(opacity+gleam,0.,.95));
        #include <colorspace_fragment>
      }
    `,
  })
  const dome = new T.Mesh(geometry, material)
  dome.name = 'visor-glass'
  dome.renderOrder = 4
  return dome
}

// The ceramic shell returns into a recessed navy liner. There is no solid
// sphere between the open rim and the portrait, including at oblique angles.
export function fitHelmet(helmet: T.Group, trim: string, portrait: boolean) {
  const ivory = '#fff3db',
    navy = '#34496c'
  function section(profile: number[][], color: string, material: T.Material = satin) {
    const path = new T.CatmullRomCurve3(profile.map(([rx, ry, z]) => new T.Vector3(rx, ry, z)))
    const rows = profile.length * 3
    const rings = path.getPoints(rows)
    const geo = surface(72, rows, (u, v) => {
      const p = rings[Math.round(v * rows)]
      return [-Math.sin(u * tau) * p.x, Math.cos(u * tau) * p.y, p.z]
    })
    part(helmet, geo, color, [0, 0, 0], material)
    return path
  }
  const shell = section(
    [
      [0, 0, -0.563],
      [0.25, 0.233, -0.521],
      [0.459, 0.431, -0.377],
      [0.58, 0.552, -0.196],
      [0.62, 0.59, -0.02],
      [0.603, 0.56, 0.145],
      [0.566, 0.53, 0.275],
      [0.548, 0.505, 0.32],
      [0.53, 0.491, 0.341],
      [0.49, 0.455, 0.311],
    ],
    ivory,
  )
  // Match the shell's longitudinal samples from the rear seam to the visor.
  for (const [offset, width] of [
    [0.115, 0.15],
    [0.32, 0.058],
  ]) {
    const stripe = surface(4, 16, (u, v) => {
      const p = shell.getPoint((11 + 16 * v) / 30)
      const a = offset + width * u
      return [-(p.x + 0.004) * Math.sin(a), (p.y + 0.004) * Math.cos(a), p.z]
    })
    part(helmet, stripe, trim, [0, 0, 0], satin)
  }
  // Shallow vents just ahead of each earpiece, tangent to the shell.
  const vent = shell.getPoint(0.61)
  for (const s of [-1, 1]) {
    for (let j = 0; j < 3; j++) {
      const a = 0.59 - j * 0.085
      const slot = new T.CircleGeometry(1, 16).scale(0.035, 0.012, 1)
      const center: XYZ = [s * (vent.x + 0.003) * Math.cos(a), (vent.y + 0.003) * Math.sin(a), vent.z]
      part(helmet, slot, navy, center, satin).rotation.set(0, s * 1.29, s * a, 'ZYX')
    }
  }
  section(
    [
      [0.565, 0.515, 0.297],
      [0.556, 0.51, 0.34],
      [0.532, 0.487, 0.38],
      [0.514, 0.467, 0.389],
      [0.5, 0.453, 0.359],
      [0.476, 0.434, 0.293],
    ],
    navy,
  )
  section(
    [
      [0.502, 0.455, 0.36],
      [0.493, 0.45, 0.273],
      [0.478, 0.438, 0.154],
      [0.429, 0.409, 0.054],
      [0.334, 0.342, -0.003],
      [0, 0, -0.045],
    ],
    '#101c35',
    matte,
  )
  const ring = (rx: number, ry: number, z: number): XYZ[] =>
    Array.from({ length: 65 }, (_, i) => [rx * Math.cos((i * tau) / 64), ry * Math.sin((i * tau) / 64), z])
  line(helmet, '#a4c8e2', 0.009, ring(0.519, 0.474, 0.387), satin, false)
  line(helmet, '#41678d', 0.015, ring(0.468, 0.429, 0.144), satin, false)
  for (const s of [-1, 1]) {
    egg(helmet, '#293857', [s * 0.392, -0.068, 0.122], [0.071, 0.15, 0.094])
    egg(helmet, '#74d3fc', [s * 0.425, -0.068, 0.191], [0.011, 0.071, 0.015], shine)
  }
  const screen = joint(helmet, 0, 0, 0.224)
  egg(screen, '#132742', [0, 0, -0.153], [0.431, 0.392, 0.153], matte)
  // Keep only the two eye LEDs inside `eyes` (pivoted at eye level y=0.024) so blinking closes
  // strictly the eyes without squashing the smile or dark face screen ("blinking the whole face").
  const eyes = joint(screen, 0, 0.024, 0)
  for (const s of [-1, 1])
    part(eyes, new RoundedBoxGeometry(0.061, 0.152, 0.047, 3, 0.023), '#86ffff', [0.156 * s, 0, 0], shine)
  line(
    screen,
    '#86ffff',
    0.014,
    [
      [-0.065, -0.085, 0.016],
      [0, -0.115, 0.016],
      [0.065, -0.085, 0.016],
    ],
    shine,
  )
  let face: T.Mesh<T.RingGeometry, T.MeshBasicMaterial> | undefined
  if (portrait && typeof document !== 'undefined') {
    const geo = new T.RingGeometry(0, 1, 72, 22)
    const positions = geo.getAttribute('position')
    const colors = []
    for (let i = 0; i < positions.count; i++) {
      const x = positions.getX(i),
        y = positions.getY(i),
        r = Math.hypot(x, y)
      // A small convex display, set well behind the lip at z=.36. The soft
      // edge falls into the shadow from the brow and ear pads.
      positions.setXYZ(i, x * 0.378, y * 0.39 - 0.001, 0.229 - 0.108 * r * r)
      const light = 1 - 0.98 * T.MathUtils.smoothstep(r, 0.61, 0.995)
      colors.push(light, light, 0.97 * light + 0.03)
    }
    geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
    face = new T.Mesh(geo, new T.MeshBasicMaterial({ vertexColors: true, alphaTest: 0.05 }))
    face.name = 'helmet-portrait'
    face.visible = false
    helmet.add(face)
  }
  helmet.add(glassDome())
  // Seats share the same visor between groups. A late image must never
  // replace a new occupant's portrait or hide their fallback display.
  function setPortrait(source?: string | T.Texture) {
    const visor = face
    if (!visor || !source) return
    const reveal = (loaded: T.Texture) => {
      if (visor.material.map !== loaded) return
      visor.visible = true
      screen.visible = false
    }
    // A URL belongs to this helmet. The archive studio lends it a ready
    // texture for one frame and retains ownership across subsequent draws.
    const texture = typeof source === 'string' ? new T.TextureLoader().load(source, reveal) : source
    texture.colorSpace = T.SRGBColorSpace
    visor.material.map = texture
    visor.material.needsUpdate = true
    if (typeof source !== 'string') reveal(texture)
    return () => {
      if (visor.material.map === texture) {
        visor.visible = false
        screen.visible = true
        visor.material.map = null
      }
      if (typeof source === 'string') texture.dispose()
    }
  }
  return { eyes, setPortrait }
}
