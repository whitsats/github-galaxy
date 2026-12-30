import * as T from 'three'
import type { Theme } from './model'
import type { Regions } from './regions'
import { ecoTag, Kit } from './planetKit'
import { edge, surface } from './planets'
const { sin, cos, PI } = Math

// A static occlusion field lives in planet space. Sample away from the normal to
// darken seams and the undersides of foliage without a full-screen postpass.
export function shadeCreases(group: T.Group) {
  const S = 84,
    scale = S / 3.6,
    stride = S * S
  const grid = new Float32Array(S * S * S)
  const meshes = group.children.filter(
    (c): c is T.Mesh<T.BufferGeometry, T.MeshStandardMaterial> =>
      c instanceof T.Mesh && c.material.isMeshStandardMaterial,
  )
  const offset = (x: number, y: number, z: number) =>
    Math.floor(x * scale) + 42 + S * (Math.floor(y * scale) + 42) + stride * (Math.floor(z * scale) + 42)
  for (const m of meshes) {
    const p = m.geometry.attributes.position
    for (let i = 0; i < p.count; i++) grid[offset(p.getX(i), p.getY(i), p.getZ(i))] = 1
  }
  const work = new Float32Array(grid.length)
  for (const step of [1, S, stride]) {
    for (let i = step; i < grid.length - step; i++)
      work[i] = (grid[i - step] + 2 * grid[i] + grid[i + step]) * 0.25
    grid.set(work)
  }
  for (const m of meshes) {
    const { position: p, normal: n, color } = m.geometry.attributes
    if (!color) continue
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        y = p.getY(i),
        z = p.getZ(i),
        nx = n.getX(i),
        ny = n.getY(i),
        nz = n.getZ(i)
      const sample = (a: number) => grid[offset(x + a * nx, y + a * ny, z + a * nz)] || 0
      const occ = Math.min(0.55, 0.33 * sample(0.061) + 0.26 * sample(0.107) + 0.15 * sample(0.185))
      color.setXYZ(
        i,
        color.getX(i) * (1 - occ),
        color.getY(i) * (1 - occ * 0.95),
        color.getZ(i) * (1 - occ * 0.68),
      )
    }
  }
}

// Positions already include each prop's placement on the globe. A continuous
// wind field keeps leaves, snow and fruit together even across finish batches.
const ecoVertex = `
  #include <begin_vertex>
  if (ecoTag == ${ecoTag.door}.0) {
    transformed = (uDoor * vec4(position, 1.)).xyz;
  } else if (uEcoMotion > 0. && ecoTag > 0.) {
    if (ecoTag == ${ecoTag.canopy}.0) {
      vec3 up = normalize(position);
      vec3 wind = vec3(.95, .0, .3);
      float wave = sin(1.55 * uStoryTime + dot(up, vec3(3., 1., 4.)));
      float bend = .0045 * smoothstep(1.07, 1.43, length(position));
      transformed += (wind - up * dot(wind, up)) * (wave * bend * uEcoMotion);
    } else if (ecoTag == ${ecoTag.crystal}.0) {
      float phase = dot(normal, vec3(4., 7., 3.)) + dot(position, vec3(2., 1., 3.));
      float sheen = smoothstep(.90, 1., sin(1.34 * uStoryTime + phase));
      vColor.rgb += vec3(.07, .10, .12) * (sheen * uEcoMotion);
    } else {
      float puff = ecoTag - ${ecoTag.smoke}.0;
      float phase = 1.57 * uStoryTime - puff * .96;
      float lift = .5 + .5 * sin(phase);
      float drift = (.002 + .0035 * puff) * (1. + sin(phase - .72));
      vec3 rise = normalize(position) * ((.010 + .008 * puff) * lift);
      transformed += (rise - vec3(drift, 0., 0.) + normal * (.003 * lift)) * uEcoMotion;
    }
  }
`

// Standard materials still supply shadowing and specular highlights. Work in
// object coordinates so grain, wind ripples and the banks rotate as one surface.
export function finishTerrain(group: T.Group, theme: Theme) {
  const time = { value: 0 }
  group.userData.waterTime = time
  const motion = { value: 0 }
  group.userData.ecoMotion = motion
  const door = { value: new T.Matrix4() }
  group.userData.archiveDoor = door.value
  group.children.forEach((obj, i) => {
    if (!(obj instanceof T.Mesh)) return
    const mat = obj.material as T.MeshStandardMaterial
    if (obj.geometry.hasAttribute('ecoTag')) {
      mat.customProgramCacheKey = () => 'eco-motion-v2'
      mat.onBeforeCompile = (shader) => {
        shader.uniforms.uStoryTime = time
        shader.uniforms.uEcoMotion = motion
        shader.uniforms.uDoor = door
        shader.vertexShader =
          'attribute float ecoTag; uniform float uStoryTime, uEcoMotion; uniform mat4 uDoor;\n' +
          shader.vertexShader.replace('#include <begin_vertex>', ecoVertex)
            .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
              if (ecoTag == ${ecoTag.door}.0) objectNormal = mat3(uDoor) * objectNormal;`)
      }
      return
    }
    if (!mat.isMeshStandardMaterial) return
    const water = theme === 'forest' ? i === 4 : theme === 'ice' && i === 0
    const cap = i < 2 && !water
    if (!water && !cap) return
    mat.customProgramCacheKey = () => (water ? 'stream-v1' : 'felt-' + theme)
    mat.roughness = water ? 0.194 : theme === 'ice' ? 0.73 : 0.91
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uStoryTime = time
      shader.vertexShader =
        'varying vec3 vGlobe;\n' +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\nvGlobe = position;',
        )
      shader.fragmentShader =
        `
        uniform float uStoryTime;
        varying vec3 vGlobe;
        float salt(vec3 p){
          p=fract(p*.1031);
          p+=dot(p,p.yzx+33.33);
          return fract((p.x+p.y)*p.z);
        }
        float brushed(vec3 p) {
          vec3 ip=floor(p); vec3 f=fract(p); f=f*f*(3.-2.*f);
          return mix(mix(mix(salt(ip),salt(ip+vec3(1,0,0)),f.x),
                 mix(salt(ip+vec3(0,1,0)),salt(ip+vec3(1,1,0)),f.x),f.y),
                 mix(mix(salt(ip+vec3(0,0,1)),salt(ip+vec3(1,0,1)),f.x),
                 mix(salt(ip+vec3(0,1,1)),salt(ip+vec3(1,1,1)),f.x),f.y),f.z);
        }
      ` + shader.fragmentShader
      const paint = water
        ? `
        vec3 p=vGlobe;
        float t=uStoryTime;
        float b=brushed(p*vec3(26.,9.,11.)+vec3(t*.35,t*.57,-t*.4));
        float ripple=sin(68.*p.y+53.*p.z+17.*p.x+4.*b+t*.84)+sin(51.*p.y+31.*p.x+35.*p.z+2.*b-t*1.34);
        float glint=smoothstep(1.84,1.994,ripple);
        diffuseColor.rgb=mix(diffuseColor.rgb*.84,vec3(.18,.96,.95),b*.3);
        diffuseColor.rgb+=glint*vec3(.40,.43,.37)+.039*ripple;
      `
        : `
        vec3 p=vGlobe;
        float blotch=brushed(p*11.)-.5;
        float fleck=brushed(p*64.)-.5;
        float fiber=brushed(p*264.)-.5;
        diffuseColor.rgb*=1.+(.23*blotch+.12*fleck+.16*fiber);
        ${theme === 'forest' ? 'diffuseColor.rgb+=blotch*vec3(.046,.024,-.075);' : ''}
        ${theme === 'ice' ? 'diffuseColor.rgb+=vec3(.45)*smoothstep(.34,.46,fiber);' : ''}
      `
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <color_fragment>',
        '#include <color_fragment>\n' + paint,
      )
      if (water)
        shader.fragmentShader = shader.fragmentShader
          .replace(
            '#include <normal_fragment_maps>',
            `
         #include <normal_fragment_maps>
         normal=normalize(normal+vec3(.035*(b-.48),.021*ripple,.016*sin(t+17.*p.x)));
      `,
          )
          .replace(
            '#include <opaque_fragment>',
            `
        float edgeGloss=pow(1.0-clamp(dot(normal,normalize(vViewPosition)),0.0,1.0),3.);
        outgoingLight+=vec3(.16,.31,.38)*edgeGloss;
        #include <opaque_fragment>
      `,
          )
    }
  })
}

// Actual 3D ground cover, all shapes batched by finish. The seed changes the
// composition, not just the color. Gaps preserve open space around the paths.
export function groundCover(theme: Theme, seed: number, detail: boolean, regions?: Regions) {
  const k = new Kit(seed ^ 90071),
    rnd = k.rnd
  const forest = theme === 'forest',
    ice = theme === 'ice'
  const petals = ['#fffbe7', '#ffc33a', '#f287ba', '#ffece8', '#ffc865']
  const leaf = new T.SphereGeometry(1, 7, 5)
  const p = leaf.attributes.position
  for (let i = 0; i < p.count; i++) {
    const t = p.getY(i)
    p.setXYZ(i, p.getX(i) * (1 - t * 0.55), t, p.getZ(i) + 0.39 * t * t)
  }
  leaf.computeVertexNormals()
  function blades(n: number, bright = false) {
    for (let j = 0; j < n; j++) {
      const s = (j - n * 0.5 + 0.5) / n
      const length = 0.009 + rnd() * 0.014
      k.add(
        leaf,
        bright
          ? ['#83bc35', '#9fcd40', '#d9eb67'][j % 3]
          : ['#57aa45', '#93cd36', '#228e5c', '#c8e954'][j % 4],
        [s * 0.026, length * 0.58, 0.015 * rnd()],
        [0.005 + 0.004 * rnd(), length, 0.004],
        [-0.39 + 0.33 * rnd(), 0.26, -s * 1.72],
      )
    }
  }
  function floret(c: string) {
    for (let j = 0; j < 5; j++) {
      const a = (2 * PI * j) / 5
      k.add(leaf, c, [0.013 * sin(a), 0.026, 0.013 * cos(a)], [0.008, 0.007, 0.013], [0, a, 0.14])
    }
    k.ball('#ffb222', [0, 0.033, 0], 0.009, 0.008, 0.009, 'ceramic')
    k.drum('#6dad42', [0, 0.013, 0], 0.003, 0.004, 0.025, 'clay', 5)
  }
  function mushroom() {
    k.ball('#ffeaca', [0, 0.021, 0], 0.014, 0.032, 0.014)
    k.ball('#fa5340', [0, 0.047, 0], 0.034, 0.022, 0.034, 'ceramic')
    k.ball('#ffedc5', [0.014, 0.065, 0.005], 0.006)
    k.ball('#ffedc5', [-0.017, 0.058, 0.015], 0.005)
    k.ball('#ffedc5', [-0.009, 0.067, -0.01], 0.004)
  }
  function stones() {
    const tint = ice ? ['#92d2ff', '#c0ebff', '#ffffff'] : ['#ae967d', '#ecd6a6', '#dfb27e']
    for (let j = 0; j < 3; j++) {
      const r = 0.01 + rnd() * 0.017
      k.ball(
        tint[j],
        [(j - 1) * 0.032, 0.003, 0.016 * sin(j * 5)],
        r,
        r * 0.7,
        r * 1.22,
        'clay',
        rnd() * 0.44,
      )
    }
  }
  const count = detail ? (forest ? 428 : 235) : 98
  for (let i = 0; i < count; i++) {
    const a = rnd() * PI * 2,
      b = (rnd() - 0.5) * 2.61
    const dir = surface(theme, a, b)
    const shore = b - edge(theme, a)
    if (forest ? Math.abs(shore) < 0.174 : shore < 0.147) continue
    if (!detail && dir.z < 0) continue
    if (dir.z > 0 && dir.y > 0.85 && Math.abs(dir.x) < 0.35) continue
    const size = 0.48 + rnd() * 0.61
    k.at(dir.multiplyScalar(forest ? 1 : 1.016), size, 0, 6.28 * rnd())
    const zone = regions?.zone(dir)
    const field = zone?.biome || theme
    if (field === 'ice') {
      if (i % 4 === 0) stones()
      else {
        k.ball('#f6ffff', [0, 0, 0], 0.017, 0.017, 0.014)
        k.ball('#c2e6ff', [0.026, 0.003, 0.012], 0.009)
      }
    } else if (field === 'forest') {
      blades(3, dir.y > 0.4)
      if (i % 8 === 0) floret(petals[i % 5])
      if (i % 27 === 0) mushroom()
    } else if (i % 5 === 0) floret(petals[i % 5])
    else if (zone?.name === 'HTML') {
      k.box(i % 2 === 0 ? '#ffe1a1' : '#e47247', [0, 0.006, 0], [0.037, 0.016, 0.023], 0.006)
      k.box('#fcb583', [0.012, 0.005, 0.029], [0.026, 0.012, 0.019], 0.005)
    } else
      k.ball(
        i % 2 === 0 ? '#fff7d9' : zone?.fruit || '#ff6e8f',
        [0, 0.006, 0],
        0.012,
        0.011,
        0.027,
        'ceramic',
      )
  }
  if (forest) {
    // Riverbed stones, reed clumps and small lily pads along both banks.
    for (let i = 0; i < (detail ? 138 : 36); i++) {
      const a = rnd() * PI * 2
      if (Math.abs(a - 0.45) < 0.16) continue
      const width = 0.098 + 0.021 * sin(4 * a) + 0.018 * cos(3 * a + 0.45) ** 2
      const side = i % 2 ? 1 : -1
      const b = edge(theme, a) + side * width * (i % 7 === 0 ? 0.65 : 1.03 + 0.032 * rnd())
      const size = 0.47 + 0.46 * rnd()
      k.at(surface(theme, a, b).multiplyScalar(i % 7 === 0 ? 0.968 : 0.978), size, 0, 6.28 * rnd())
      if (i % 7 === 0) {
        k.ball('#63cc73', [0, 0.001, 0], 0.033, 0.004, 0.029)
        k.ball('#379f70', [0.025, 0, 0.033], 0.019, 0.005, 0.02)
        if (i % 3 === 0) floret('#ff95b2')
      } else if (i % 4 === 0) blades(5)
      else stones()
    }
  }
  return k.finish(new T.Group())
}
