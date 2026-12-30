import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { brass, egg, joint, matte, part, satin, shine } from './mascotGeometry'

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
  // All three panes look out over the same baked sky. Walking still moves
  // the sightline independently of the glass and its reflected highlights.
  const sky = new T.TextureLoader().load(
    archive ? './portraits/archive-window.webp' : './portraits/cabin-window.webp',
  )
  sky.colorSpace = T.SRGBColorSpace
  const glass = new T.MeshBasicMaterial({ map: sky })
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
