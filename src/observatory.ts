import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { random } from './planetKit'
import { brass, egg, joint, matte, part, satin, shine } from './mascotGeometry'

// The three apertures share the same horizon. Moving across the room changes
// the sightline through the frame without moving the glass or its highlights.
function panorama(archive: boolean) {
  const canvas = document.createElement('canvas')
  canvas.width = 1536
  canvas.height = 512
  const c = canvas.getContext('2d')!
  const rng = random(archive ? 1995 : 1977)
  const sky = c.createLinearGradient(0, 0, 0, 510)
  sky.addColorStop(0, '#030e30')
  sky.addColorStop(0.45, archive ? '#0d3264' : '#303172')
  sky.addColorStop(0.91, archive ? '#169baf' : '#e7969b')
  c.fillStyle = sky
  c.fillRect(0, 0, 1536, 512)
  function glow(x: number, y: number, r: number, color: string) {
    const beam = c.createRadialGradient(x, y, 0, x, y, r)
    beam.addColorStop(0, color)
    beam.addColorStop(1, color.slice(0, 7) + '00')
    c.fillStyle = beam
    c.fillRect(x - r, y - r, r * 2, r * 2)
  }
  c.globalCompositeOperation = 'lighter'
  for (let i = 0; i < 150; i++) {
    const x = rng() * 1536
    glow(
      x,
      200 + 85 * Math.sin(x / 190) + (rng() - 0.5) * 112,
      20 + rng() * 134,
      i % 2 ? '#527ed829' : archive ? '#3ef3dd18' : '#c25fee25',
    )
  }
  for (let i = 0; i < 1080; i++) {
    const x = rng() * 1536,
      y = rng() * 490
    const size = 0.5 + rng() ** 4 * 2.8
    const tint = i % 4 ? '#b7e4ff' : '#ffe59b'
    c.fillStyle = tint
    c.fillRect(x, y, size, size)
    if (i % 37) continue
    glow(x, y, 20, tint + '88')
    c.fillStyle = '#fffde3'
    c.beginPath()
    c.moveTo(x - 8, y)
    for (const s of [-1, 1]) {
      c.quadraticCurveTo(x, y + s, x, y + 12 * s)
      c.quadraticCurveTo(x, y + s, x - 8 * s, y)
    }
    c.fill()
  }
  c.globalCompositeOperation = 'source-over'

  function moon(x: number, y: number, radius: number, ringed: boolean) {
    c.save()
    c.translate(x, y)
    c.rotate(-0.29)
    c.scale(radius, radius)
    const rings = (front: boolean) => {
      if (!ringed) return
      for (const [r, w, color] of [
        [1.27, 0.075, '#d996979c'],
        [1.47, 0.21, '#ffcb85'],
        [1.65, 0.04, '#fff1c3'],
        [1.79, 0.06, '#ffdeb595'],
      ] as const) {
        c.beginPath()
        c.ellipse(0, 0, r, r * 0.233, 0, front ? 0 : Math.PI, front ? Math.PI : 2 * Math.PI)
        c.strokeStyle = color
        c.lineWidth = w
        c.stroke()
      }
    }
    rings(false)
    c.save()
    c.beginPath()
    c.arc(0, 0, 1, 0, Math.PI * 2)
    c.clip()
    const face = c.createRadialGradient(-0.59, -0.65, 0.06, -0.47, -0.58, 1.69)
    const colors = ringed
      ? archive
        ? ['#ecffff', '#6cd7ed', '#4365c9', '#1e2f66']
        : ['#fff7c9', '#ffbf70', '#cb6170', '#592f68']
      : ['#e5f6ff', '#92c4e6', '#4f68aa', '#21214c']
    colors.forEach((color, i) => face.addColorStop([0, 0.43, 0.78, 1][i], color))
    c.fillStyle = face
    c.fill()
    for (let i = 0; i < 25; i++) {
      c.beginPath()
      c.ellipse(0, rng() * 2 - 1.3, 1.44, 0.22, 0, 0, Math.PI)
      c.lineWidth = 0.008 + rng() * 0.07
      c.strokeStyle = i % 2 ? '#ffffff26' : '#33295616'
      c.stroke()
    }
    c.restore()
    rings(true)
    c.restore()
  }
  moon(archive ? 892 : 707, 217, 91, true)
  moon(archive ? 614 : 945, 161, 30, false)
  moon(215, 195, 45, false)
  // A crescent on the far side of the room, lit from the horizon.
  moon(1334, 211, 48, false)
  const shadow = c.createRadialGradient(1352, 194, 12, 1352, 194, 50)
  shadow.addColorStop(0, '#181641')
  shadow.addColorStop(0.86, '#272456ea')
  shadow.addColorStop(1, '#25224c00')
  c.fillStyle = shadow
  c.beginPath()
  c.arc(1334, 211, 48, 0, 2 * Math.PI)
  c.fill()
  moon(1260, 234, 14, false)
  const horizon = c.createRadialGradient(720, 2890, 2430, 720, 2890, 2610)
  const haze = archive ? '#8bfff6' : '#ffdcae'
  for (const [at, tint] of [
    [0, '#12265b'],
    [0.34, '#3550a5'],
    [0.51, '#60c5f4'],
    [0.56, '#fffdea'],
    [0.6, haze],
    [0.71, haze + '65'],
    [1, haze + '00'],
  ] as const)
    horizon.addColorStop(at, tint)
  c.fillStyle = horizon
  c.fillRect(0, 0, 1536, 512)
  glow(919, 365, 135, '#fff5bcce')
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  return map
}

function outline(w: number, h: number, r: number) {
  const path = new T.Shape()
  const x = w / 2 - r,
    y = h / 2 - r
  const half = Math.PI / 2
  path.absarc(x, -y, r, -half, 0, false)
  path.absarc(x, y, r, 0, half, false)
  path.absarc(-x, y, r, half, Math.PI, false)
  path.absarc(-x, -y, r, Math.PI, 3 * half, false)
  path.closePath()
  return path
}

export function observatory(g: T.Group, archive: boolean) {
  const metal = archive ? '#68bcd4' : '#efad5c'
  const panes: T.BufferGeometry[] = []
  for (const s of [0, -1, 1]) {
    const x = s * 2.78,
      y = s ? 2.23 : 1.955
    const frame = joint(g, x, y, -2.37)
    const width = s ? 1.42 : 3.69,
      height = s ? 1.42 : 2.11
    const shape = (d: number) => outline(width - 2 * d, height - 2 * d, (s ? 0.71 : 0.48) - d)
    for (const [outside, inside, depth, tint, finish] of [
      [0, 0.125, 0.105, '#202e50', satin],
      [0.047, 0.132, 0.156, metal, brass],
      [0.132, 0.181, 0.1, '#0c1939', matte],
      [0.163, 0.184, 0.065, archive ? '#83f9ff' : '#ffdf9c', shine],
    ] as const) {
      const rim = shape(outside)
      rim.holes.push(shape(inside))
      const geo = new T.ExtrudeGeometry(rim, {
        depth,
        bevelThickness: 0.012,
        bevelSize: 0.009,
        bevelSegments: 2,
        curveSegments: 8,
      })
      part(frame, geo, tint, [0, 0, 0], finish)
    }
    // Countersunk screw heads sit on the face of the outer metal flange.
    for (let i = 0; i < 8; i++) {
      const angle = (i * Math.PI) / 4
      const dx = s ? 0.62 * Math.cos(angle) : ((i % 4) - 1.5) * 1.01
      const dy = s ? 0.62 * Math.sin(angle) : (i < 4 ? 1 : -1) * 0.955
      egg(frame, '#4b4050', [dx, dy, 0.16], [0.028, 0.028, 0.013], matte)
      egg(frame, '#ffecd0', [dx, dy + 0.004, 0.169], [0.017, 0.017, 0.011], brass)
    }
    const pane = new T.ShapeGeometry(shape(0.15), 16).translate(x, y, -2.348)
    const { position, uv } = pane.attributes
    for (let i = 0; i < position.count; i++) {
      uv.setXY(i, position.getX(i) / 7.68 + 0.5, (position.getY(i) - 0.72) / 2.56)
    }
    panes.push(pane)
  }
  const glass = new T.MeshBasicMaterial({ map: panorama(archive) })
  const sightline = { value: new T.Vector2() }
  g.userData.sightline = sightline.value
  glass.onBeforeCompile = (shader) => {
    shader.uniforms.uSightline = sightline
    shader.fragmentShader =
      'uniform vec2 uSightline;\n' +
      shader.fragmentShader.replace(
        '#include <map_fragment>',
        `
      vec2 p = vMapUv;
      diffuseColor *= texture2D(map, p + uSightline);
      float center = p.x < .23 ? .138 : p.x > .77 ? .862 : .5;
      vec2 local = vec2((p.x - center) * 7.68, p.y * 2.56 - (center == .5 ? 1.235 : 1.51));
      vec2 q = abs(local) - vec2(1.365, .57);
      float edge = center == .5 ? length(max(q,0.)) + min(max(q.x,q.y),0.) - .30 : length(local) - .53;
      diffuseColor.rgb *= 1. - .72 * smoothstep(-.115, .0, edge);
      float stripe = (local.x - local.y * .51) / (center == .5 ? 1.66 : .54);
      float flash = smoothstep(-.75, -.74, stripe) - smoothstep(-.44, -.43, stripe)
                  + smoothstep(-.37, -.36, stripe) - smoothstep(-.30, -.29, stripe);
      diffuseColor.rgb += vec3(.57,.86,1.) * (.024 + .095 * flash) * smoothstep(-.48,.52,local.y);
    `,
      )
  }
  const view = new T.Mesh(mergeGeometries(panes), glass)
  view.name = 'observatory-view'
  g.add(view)
  for (const geo of panes) geo.dispose()
}
