import * as T from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { locals } from '../src/sites'
import { marks, lang, graphUser, type Repo } from '../src/model'
import { createCritter } from '../src/critters'
import { createBird, createShip } from '../src/mascots'
import { BASE_PAD_X, createBasePort } from '../src/spaceport'
import { panorama } from './panorama'
import { buildPlanet, release } from '../src/galaxy'
import { groundCover } from '../src/finishes'
import { portraitName, stampName } from '../src/portrait'
import sample from '../public/whitsats.json'

export function portraits() {
  const output: Record<string, string> = {}
  const renderer = new T.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true })
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFSoftShadowMap
  const scene = new T.Scene()
  const room = new RoomEnvironment(),
    pmrem = new T.PMREMGenerator(renderer)
  const texture = pmrem.fromScene(room, 0.04)
  scene.environment = texture.texture
  scene.environmentIntensity = 0.4
  const light = new T.DirectionalLight('#fff0d8', 2.3)
  light.position.set(-4, 6, 5)
  light.castShadow = true
  light.shadow.mapSize.set(1024, 1024)
  light.shadow.normalBias = 0.002
  light.shadow.bias = -0.00012
  Object.assign(light.shadow.camera, { left: -1.8, right: 1.8, top: 1.8, bottom: -1.8, near: 0.1, far: 20 })
  light.shadow.camera.updateProjectionMatrix()
  const rim = new T.DirectionalLight('#b6ceff', 2.6)
  rim.position.set(3, 1.6, -3)
  scene.add(light, rim, new T.HemisphereLight('#fff7f2', '#d1bfea', 1.4))
  function shoot(name: string, prop: T.Group, planet = false, size = planet ? 576 : 192) {
    prop.rotation.set(planet ? 0.13 : 0.18, planet ? -0.09 : -0.29, 0)
    const box = new T.Box3().setFromObject(prop, true)
    const dim = box.getSize(new T.Vector3())
    const center = box.getCenter(new T.Vector3())
    const side = Math.max(dim.x, dim.y) * 0.535
    const eye = new T.OrthographicCamera(-side, side, side, -side, 0.01, 40)
    eye.position.copy(center)
    eye.position.z += 8
    renderer.setSize(size, size)
    prop.traverse((m) => {
      if (m instanceof T.Mesh && m.material.isMeshStandardMaterial) {
        m.receiveShadow = true
        m.castShadow = true
      }
    })
    scene.add(prop)
    renderer.render(scene, eye)
    output[name] = renderer.domElement.toDataURL('image/webp', 0.94)
    scene.remove(prop)
    release(prop)
  }
  // Bake the same base and docked rocket as the cover into an atlas sprite.
  const port = createBasePort()
  const ship = createShip()
  ship.userData.flame.visible = false
  ship.position.set(BASE_PAD_X, 0.018 + 0.375 * 0.91, -0.02)
  ship.rotation.z = Math.PI / 2
  ship.scale.setScalar(0.375)
  port.root.rotation.x = 0.22
  port.root.add(ship)
  const dock = new T.Group()
  dock.add(port.root)
  shoot('base', dock, false, 256)
  output['cabin-window'] = panorama(false)
  output['archive-window'] = panorama(true)
  for (const name of [...Object.keys(marks), 'other']) shoot(portraitName(name), createCritter(name))
  for (const theme of ['forest', 'peach', 'ice', 'empty'] as const) {
    const languages =
      theme === 'empty' ? [] : [lang({ forest: 'Python', ice: 'TypeScript', peach: 'Ruby' }[theme], 100)]
    const model = buildPlanet({
      name: theme,
      url: theme,
      createdAt: '',
      description: '',
      isArchived: false,
      isFork: false,
      history: false,
      events: [],
      bytes: 100,
      languages,
      isEmpty: theme === 'empty',
    })
    if (theme !== 'empty') model.add(groundCover(theme, 941, true))
    shoot(theme, model, true)
  }
  function miniature(repo: Repo, key: string) {
    const world = buildPlanet(repo)
    for (const site of locals(repo, world).slice(0, 3)) {
      const character = createCritter(site.name)
      character.position.copy(site.dir).multiplyScalar(site.floor)
      character.rotation.set(0.16, -site.dir.x * 0.57, -site.dir.x * 0.44)
      character.scale.setScalar(site.scale)
      world.add(character)
    }
    shoot(key, world, true, 176)
  }
  for (const r of graphUser(sample).repos) miniature(r, stampName(r))
  for (const name of Object.keys(marks)) {
    const repo = {
      name,
      url: name,
      createdAt: '',
      description: '',
      isArchived: false,
      isFork: false,
      history: false,
      events: [],
      bytes: 100,
      languages: [lang(name, 100)],
    }
    miniature(repo, 'mini-' + portraitName(name))
  }
  // Render a crisp 512x512 studio-lit 3D W-cap bird portrait to replace the legacy 2D pixel sprite.
  const bird = createBird()
  bird.update(0.6, 'wave')
  bird.root.rotation.set(0.05, 0.34, -0.04)
  const bBox = new T.Box3().setFromObject(bird.root, true)
  const bDim = bBox.getSize(new T.Vector3())
  const bCenter = bBox.getCenter(new T.Vector3())
  const bSide = Math.max(bDim.x, bDim.y) * 0.56
  const bEye = new T.OrthographicCamera(-bSide, bSide, bSide, -bSide, 0.01, 40)
  bEye.position.copy(bCenter)
  bEye.position.z += 8
  renderer.setSize(512, 512)
  bird.root.traverse((m) => {
    if (m instanceof T.Mesh && m.material.isMeshStandardMaterial) {
      m.receiveShadow = true
      m.castShadow = true
    }
  })
  scene.add(bird.root)
  renderer.render(scene, bEye)
  output['__bird_png__'] = renderer.domElement.toDataURL('image/png')
  scene.remove(bird.root)
  release(bird.root)

  texture.dispose()
  pmrem.dispose()
  room.dispose()
  renderer.dispose()
  return output
}
