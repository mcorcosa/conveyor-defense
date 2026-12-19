import * as THREE from './three.module.js'
import { classes, match, maxEnemies, reach, splash, slotPosition, TAU, radius } from './battle.js'

// One draw per primitive, including the moving army and its debris.
const shapes = {
  box: new THREE.BoxGeometry(),
  disk: new THREE.CylinderGeometry(.5, .5, 1, 16),
  horn: new THREE.ConeGeometry(.5, 1, 4),
  ring: new THREE.RingGeometry(.946, 1, 48),
  crown: new THREE.CylinderGeometry(.16, .5, 1, 7),
  rock: new THREE.DodecahedronGeometry(.57, 0)
}
const material = new THREE.MeshStandardMaterial({ roughness: .94, flatShading: true })
const flash = new THREE.MeshBasicMaterial({ transparent: true, opacity: .57, depthWrite: false })
const teamBlue = 0x1265ef
const teamNavy = 0x092e85
const teamWhite = 0xf2fbff
const pivot = new THREE.Object3D()
const local = new THREE.Object3D()
const matrix = new THREE.Matrix4()
const paint = new THREE.Color()

function batch(scene, limits, dynamic = false) {
  const pools = {}
  for (const [key, count] of Object.entries(limits)) {
    const mesh = new THREE.InstancedMesh(shapes[key], key === 'ring' ? flash : material, count)
    mesh.castShadow = mesh.receiveShadow = key !== 'ring'
    mesh.frustumCulled = false
    mesh.count = 0
    if (dynamic) mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    scene.add(mesh)
    pools[key] = mesh
  }
  function origin(x = 0, y = 0, z = 0, yaw = 0, size = 1, tilt = 0) {
    pivot.position.set(x, y, z)
    pivot.rotation.set(0, yaw, tilt, 'YXZ')
    pivot.scale.setScalar(size)
    pivot.updateMatrix()
  }
  function put(color, x, y, z, w, h, d, tilt = 0, pitch = 0, yaw = 0, shape = 'box') {
    const mesh = pools[shape]
    local.position.set(x, y, z)
    local.scale.set(w, h, d)
    local.rotation.set(pitch, yaw, tilt, 'YXZ')
    local.updateMatrix()
    mesh.setMatrixAt(mesh.count, matrix.multiplyMatrices(pivot.matrix, local.matrix))
    mesh.setColorAt(mesh.count++, paint.set(color))
  }
  function flush() {
    for (const mesh of Object.values(pools)) {
      for (const data of [mesh.instanceMatrix, mesh.instanceColor]) {
        if (!data || !mesh.count) continue
        data.clearUpdateRanges()
        data.addUpdateRange(0, mesh.count * data.itemSize)
        data.needsUpdate = true
      }
    }
  }
  function clear() {
    for (const mesh of Object.values(pools)) mesh.count = 0
  }
  return { origin, put, flush, clear }
}

function landscape(scene) {
  const { put, origin, flush } = batch(scene, { box: 2400, disk: 500, crown: 800, rock: 400 })
  let seed = 124
  function random() {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }
  function choose(list) {
    return list[Math.floor(random() * list.length)]
  }
  origin()
  put(0x6ab670, 0, -.26, 0, 100, .45, 100)
  put(0x92c66b, 0, -.09, 0, 17.8, .14, 17.8, 0, 0, 0, 'disk')
  put(0xa2cf71, 0, -.05, 0, 14.5, .09, 14.5, 0, 0, 0, 'disk')
  // Fine patches make the clearing read at both phone and landscape scales.
  for (let i = 0; i < 540; i++) {
    const a = random() * TAU
    const r = 1.6 + Math.sqrt(random()) * 12
    if (r > 3.65 && r < 5.7) continue
    origin(Math.cos(a) * r, -.01, Math.sin(a) * r, a)
    const size = .1 + random() * .52
    put(choose([0x99c769, 0xafd77c, 0x89c062, 0x91c468]), 0, 0, 0, size, .03, size * .5)
    if (i % 5 === 0) {
      put(0x56aa31, 0, .09, 0, .07, .23, .07, -.25)
      put(0x64b93a, -.1, .06, 0, .07, .17, .08, .45)
      if (i % 10 === 0) put(choose([0xffdd85, 0xfffbee, 0xffedac]), 0, .21, 0, .15, .12, .15)
    }
  }
  // Faceted pines, boulders and mushroom clusters around the forest clearing.
  for (let i = 0; i < 205; i++) {
    const a = i * 2.4
    const r = 10.36 + random() ** 1.2 * 11
    const x = Math.cos(a) * r, z = Math.sin(a) * r
    origin(x, 0, z, a, .65 + random() * .9)
    if (i % 4 === 0) {
      put(0x72828c, 0, .37, 0, 1.4, 1, 1.26, .2, 0, 0, 'rock')
      put(0xa1b6ba, .55, .21, .5, .76, .63, .76, .5, 0, 0, 'rock')
    } else {
      put(0x824c2e, 0, .5, 0, .48, 1.1, .48)
      const palette = choose([[0x087450, 0x109761, 0x4abf53], [0x16634e, 0x258f58, 0x70ba37], [0x13846b, 0x17a878, 0x52cf7c]])
      palette.forEach((c, j) => put(c, 0, .96 + j * .67, 0, 2.1 - j * .4, 1.42, 2.1 - j * .4, 0, 0, j, 'crown'))
    }
  }
  for (let i = 0; i < 75; i++) {
    const a = random() * TAU
    const r = 9.17 + random() * 2.6
    origin(Math.sin(a) * r, 0, Math.cos(a) * r, a, .5 + random())
    put(0x3aa043, 0, .24, 0, .94, .68, 1, .3, 0, 0, 'rock')
    put(0x7fcb39, .36, .34, 0, .77, .77, .78, .3, 0, 0, 'rock')
    if (i % 3 === 0) {
      put(0xffefcf, -.37, .22, .39, .18, .4, .18)
      put(0xd0a868, -.37, .46, .39, .52, .28, .52, 0, 0, 0, 'crown')
    }
  }
  for (let i = 0; i < 72; i++) {
    const a = i * TAU / 72
    origin(Math.sin(a) * radius, 0, Math.cos(a) * radius, a)
    put(0x69766f, 0, .155, 0, .51, .31, 1.89)
    for (const edge of [-.89, .89]) {
      put(0x79867b, 0, .32, edge, .5, .075, .12)
    }
  }
  // Repeat the squad's white trim and blue armor across the fort.
  origin(0, 0, 0, -.13)
  put(0x745044, 0, .12, 0, 3.42, .24, 3.42, 0, 0, 0, 'disk')
  put(0xc3ddf2, 0, .57, 0, 2.32, .91, 2.2)
  put(teamNavy, 0, .98, 0, 2.45, .22, 2.33)
  put(teamWhite, 0, 1.48, -.1, 1.42, 1.12, 1.27)
  for (let i = 0; i < 3; i++) put([teamNavy, teamBlue, 0x299aff][i], 0, 2 + i * .24, -.1, 1.95 - i * .47, .28, 1.83 - i * .45)
  put(0x492c2a, 0, .59, 1.13, .86, 1, .18)
  for (let i = -1; i <= 1; i++) put(0xa85525, i * .22, .49, 1.25, .19, .85, .11)
  for (const side of [-1, 1]) {
    put(0x402c2c, side * .31, 1.48, .55, .19, .42, .05)
    for (const back of [-1, 1]) {
      const x = side, z = back * .95
      put(0xc3ddf2, x, .79, z, .71, 1.45, .7)
      put(teamNavy, x, .36, z, .78, .49, .76)
      put(teamWhite, x, 1.46, z, .81, .23, .79)
      put(teamBlue, x, 1.76, z, .94, .56, .94, 0, 0, 0, 'crown')
      put(0x313a50, x, 1, z + .36, .14, .35, .02)
    }
  }
  put(0x63342a, 0, 2.9, -.1, .085, 1.2, .085)
  put(0xffc833, 0, 3.55, -.1, .18, .2, .18, 0, 0, 0, 'rock')
  put(teamBlue, .5, 3.17, -.1, 1, .55, .08)
  put(teamWhite, .46, 3.17, -.045, .28, .28, .08, .78)
  flush()
}

function warrior(b, unit, pos, time, lift) {
  const { put, origin } = b
  const { type, level, kick } = unit
  const { color } = classes[type]
  const skin = [0xffb467, 0xd98955, 0xffcd93][type]
  const hair = [0x733125, 0x3e234d, 0x1d3e60][type]
  const steel = level > 2 ? 0xffca2f : 0xb9c7d9
  const yaw = unit.aim ?? Math.sin(pos.angle) * .34 + .14
  const bounce = .04 * Math.sin(time * 4 + pos.angle * 4)
  origin(pos.x, .39 + bounce + lift, pos.z, yaw, .93 + level * .097 + lift * .3, kick * .14)
  for (const side of [-1, 1]) {
    put(teamNavy, side * .2, .16, 0, .34, .35, .44)
    put(teamWhite, side * .46, .76, .07, .29, .45, .4)
    put(skin, side * .46, .59, .2, .26, .29, .29)
  }
  put(teamBlue, 0, .69, 0, .72, .68, .52)
  put(teamNavy, 0, .45, 0, .76, .14, .56)
  put(0xffd133, 0, .45, .29, .18, .15, .04)
  put(skin, 0, 1.33, 0, .91, .81, .84)
  put(teamNavy, 0, 1.49, -.21, 1, .74, .6)
  put(teamBlue, 0, 1.78, 0, 1.07, .39, 1.01)
  put(teamWhite, 0, 1.594, 0, 1.09, .12, 1.04)
  put(color, -.57, 1.56, -.38, .46, .19, .23, .32)
  for (const side of [-1, 1]) {
    put(0x282036, side * .202, 1.29, .43, .112, .178, .04)
    put(hair, side * .21, 1.44, .44, .229, .061, .041, side * .18)
  }
  put(0x693438, 0, 1.104, .431, .17, .045, .04)
  if (type === 0) {
    put(color, 0, 2.1, 0, .32, .44, 1.11, -.1)
    if (level >= 3) {
      put(0x592f21, .62, .92 + kick * .2, .4, .21, .25, 1.55)
      put(steel, .62, .96 + kick * .2, .87, 1.17, .14, .16)
      put(color, .62, 1.08 + kick * .2, .82, .15, .12, 1.08)
    } else {
      put(0x79431e, .67, 1.01, .16, .14, 2.04, .14, -.14, kick * 1.37)
      put(color, .82, 2.12 - kick, .17 + kick, .36, .58, .34, -.14, kick, 0, 'crown')
      if (level === 2) put(teamBlue, .93, 1.87 - kick, .18 + kick, .45, .17, .16, -.25)
    }
  } else if (type === 1) {
    put(color, 0, 2.04, .01, .73, .23, .73)
    if (level >= 3) {
      put(0x5e3496, .67, 1.12 + kick * .25, .23, .62, .62, 1.53)
      put(steel, .67, 1.12 + kick * .25, .92, .74, .74, .28)
      put(0x241e29, .67, 1.12 + kick * .25, 1.08, .5, .5, .1)
    } else {
      put(0x8647bc, .72, .95 + kick, .3, .8, .83, .8, .32, 0, 0, 'rock')
      if (level >= 2) put(0xf1cafb, .74, 1.34 + kick, .33, .18, .17, .18)
    }
  } else {
    put(0x78fbff, 0, 2.19, 0, .79, .64, .79, 0, 0, 0, 'crown')
    put(0x613524, .69, .95, .14, .14, 1.65, .14, -.18)
    put(0x06cefa, .84, 1.81, .14, .42, .45, .39, .76)
    put(0xd0ffff, .83, 1.82, .35, .21, .21, .06, .76)
    if (level >= 2) {
      for (const side of [-1,1]) put(steel, .84 + .31 * side, 1.73, .14, .12, .62, .14, -side * .39)
    }
  }
  for (let rank = 1; rank < level; rank++) {
    put(0xffef66, (rank - level / 2) * .24, 1.74, .508, .134, .134, .04, .78)
  }
  if (level >= 3) {
    for (const side of [-1, 1]) put(steel, side * .53, 1, 0, .4, .27, .62)
  }
}

function monster(b, unit, time) {
  const { put, origin } = b
  const stride = Math.sin(time * (unit.slow ? 5 : 12) + unit.angle * 4)
  const color = unit.hit ? 0xff5532 : unit.color
  const horn = 0x371329
  const step = Math.max(0, Math.min(.34, 1.3 - Math.abs(unit.dist - radius)))
  origin(unit.x, .06 + step + Math.abs(stride) * .13, unit.z, -Math.PI / 2 - unit.angle, unit.size, stride * .11)
  put(0x6a1023, 0, .31, 0, .89, .41, .81)
  put(color, 0, .64, 0, .91, .61, .81)
  put(horn, 0, .92, -.48, .4, .69, .43, 0, -1.02, 0, 'horn')
  if (unit.slow) put(0x92f3ff, 0, .14, 0, 1.06, .16, 1.04)
  for (const side of [-1, 1]) {
    put(horn, side * .22, .11, stride * side * .16, .27, .24, .3)
    put(horn, side * .43, 1.08, -.14, .43, .81, .47, -side * .61, -.52, 0, 'horn')
    put(0xffe6be, side * .15, .36, .415, .113, .16, .06)
    put(color, side * .5, .51 + stride * side * .08, .19, .19, .23, .32)
  }
  put(0xffe25a, 0, .72, .4, .48, .35, .12)
  put(0x1c1730, 0, .72, .47, .16, .27, .05)
}

export function createStage(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false })
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFShadowMap
  const scene = new THREE.Scene()
  scene.background = new THREE.Color(0x71b556)
  const camera = new THREE.OrthographicCamera(-10, 10, 10, -10, .1, 120)
  const sun = new THREE.DirectionalLight(0xffefd7, 2.21)
  sun.position.set(-6, 14, 5)
  sun.castShadow = true
  sun.shadow.mapSize.set(1536, 1536)
  Object.assign(sun.shadow.camera, { left: -13, right: 13, top: 13, bottom: -13, near: .1, far: 40 })
  sun.shadow.normalBias = .018
  sun.shadow.bias = -.00025
  scene.add(sun, new THREE.HemisphereLight(0xfffaff, 0xb9ccf9, 1.85))
  landscape(scene)
  // Up to 11 boxes and three horns per monster. Headroom covers the squad, belt and bursts.
  const moving = batch(scene, { box: maxEnemies * 11 + 2400, horn: maxEnemies * 3, ring: 48, rock: 160, crown: 60 }, true)
  const { put, origin } = moving
  let scale, centerX, centerY, baseScale, midline
  let zoom = 1
  const phi = .92
  const sin = Math.sin(phi), cos = Math.cos(phi)
  const project = (x, y, z) => ({ x: centerX + x * scale, y: centerY + (z * sin - y * cos) * scale })
  function frame() {
    const w = canvas.clientWidth, h = canvas.clientHeight
    scale = baseScale * zoom
    centerX = w / 2
    centerY = midline + scale * .64
    Object.assign(camera, { left: -w / (2 * scale), right: w / (2 * scale), top: centerY / scale, bottom: (centerY - h) / scale })
    camera.updateProjectionMatrix()
  }
  function resize(top, bottom) {
    const w = canvas.clientWidth, h = canvas.clientHeight
    baseScale = Math.min(w / 16.65, (bottom - top) / 12.85)
    midline = (top + bottom) / 2
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75))
    renderer.setSize(w, h, false)
    camera.position.set(0, sin * 38, cos * 38)
    camera.lookAt(0, 0, 0)
    frame()
  }
  function slotAt(game, x, y, grab) {
    let best = Infinity, found = -1
    game.slots.forEach((unit, i) => {
      if (grab && !unit) return
      const pos = slotPosition(game, i)
      const point = project(pos.x, unit ? 1.22 : .3, pos.z)
      const dx = x - point.x, dy = y - point.y
      const dist = Math.hypot(dx, dy * (unit ? .75 : 1))
      if (dist < Math.max(22, scale * 1.25) && dist < best) {
        best = dist
        found = i
      }
    })
    return found
  }
  const particles = []
  const pulses = []
  const leaps = new Map()
  function pulse(pos, unit, size, merge) {
    if (pulses.length >= 16) pulses.shift()
    pulses.push({ x: pos.x, z: pos.z, color: classes[unit.type].color, size, merge, age: 0, ttl: merge ? .52 : .28 })
  }
  function impact(event, pos, unit, target) {
    if (event === 'shot') {
      if (particles.length >= 420) particles.shift()
      particles.push({ event, pos, unit, target: { x: target.x, z: target.z }, age: 0, ttl: .17 })
      return
    }
    if (event === 'merge') {
      leaps.set(unit, .52)
      pulse(pos, unit, reach(unit), true)
    }
    const count = event === 'merge' ? 32 : event === 'kill' ? 3 : 5
    for (let i = 0; i < count; i++) {
      let color = 0xffed36
      if (event === 'kill') color = [pos.color, 0xffbd3d, 0x751533][i]
      if (event === 'hurt') color = 0xf64e39
      if (event === 'merge' && i % 3) color = classes[unit.type].color
      const speed = event === 'merge' ? 13 : 7
      particles.push({ event, pos: { x: pos.x, z: pos.z }, color, age: 0, ttl: .35 + Math.random() * .22,
        vx: (Math.random() - .5) * speed, vz: (Math.random() - .5) * speed, vy: 3 + Math.random() * 5 })
    }
    if (particles.length > 420) particles.splice(0, particles.length - 420)
  }
  function draw(game, time, dt, drag, placing, selectedUnit) {
    const targetZoom = game.phase === 'prep' ? 1 : .82
    if (Math.abs(zoom - targetZoom) > .001 && !drag) {
      zoom += (targetZoom - zoom) * Math.min(dt * 5, 1)
      frame()
    }
    moving.clear()
    for (const [unit, remaining] of leaps) {
      if (remaining <= dt) leaps.delete(unit)
      else leaps.set(unit, remaining - dt)
    }
    const active = drag?.from >= 0 ? game.slots[drag.from] : null
    game.slots.forEach((unit, i) => {
      const pos = slotPosition(game, i)
      const yaw = Math.PI / 2 - pos.angle
      origin(pos.x, 0, pos.z, yaw)
      const over = i === drag?.to
      const canMerge = active !== unit && match(active, unit)
      const open = !unit && placing
      const selected = unit && unit === selectedUnit
      // Mark interaction targets at their corners so the floor beneath the warrior stays neutral.
      if (over || canMerge || selected) {
        const cue = canMerge ? (over ? 0xe6ff80 : 0xaaff66) : over ? 0xffdb55 : 0xffed90
        const length = over ? .56 : .29
        const width = over ? .16 : .10
        const halfX = over ? 1.19 : .88
        const halfZ = over ? 1.02 : .68
        if (over) origin(pos.x, 0, pos.z)
        for (const x of [-1, 1]) {
          for (const z of [-1, 1]) {
            put(cue, x * (halfX - length / 2), .37, z * halfZ, length, .045, width)
            put(cue, x * (halfX - width / 2), .37, z * (halfZ - length / 2), width, .045, length)
          }
        }
      }
      if (!unit) {
        const size = open ? .82 + Math.sin(time * 5) * .12 : .52
        const plus = over ? 0xffed90 : open ? 0xcafff3 : 0x8e9b90
        const width = open || over ? .16 : .10
        put(plus, 0, .35, 0, size, .028, width)
        put(plus, 0, .35, 0, width, .028, size)
      } else {
        const jump = Math.sin(Math.PI * (leaps.get(unit) || 0) / .52) * .81
        warrior(moving, unit, pos, time, drag?.from === i ? .45 : jump)
        if (selected) {
          // A camera-facing arrow stays visible above the warrior during inspection.
          origin(pos.x, 3.32 + unit.level * .26, pos.z - .1)
          for (const side of [-1, 1]) {
            const tilt = side * .65
            put(0x513b16, side * .17, 0, 0, .48, .26, .12, tilt, -phi)
            put(0xffe064, side * .17, .03, .04, .40, .15, .12, tilt, -phi)
          }
        }
      }
      const a = pos.angle + Math.PI / 12
      origin(radius * Math.cos(a), .32, radius * Math.sin(a), Math.PI / 2 - a)
      for (const sign of [-1, 1]) {
        put(0x929e8f, 0, .035, sign * .19, .075, .035, .44, 0, 0, sign * game.direction * .48)
      }
    })
    for (const foe of game.enemies) monster(moving, foe, time)
    origin()
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i]
      p.age += dt
      const t = p.age / p.ttl
      if (t >= 1) {
        if (p.event === 'shot' && splash(p.unit)) pulse(p.target, p.unit, splash(p.unit), false)
        particles.splice(i, 1)
        continue
      }
      if (p.event === 'shot') {
        const dx = p.target.x - p.pos.x, dz = p.target.z - p.pos.z
        const height = 1.51 - .88 * t + Math.sin(Math.PI * t) * .68
        const x = p.pos.x + dx * t, z = p.pos.z + dz * t
        const yaw = Math.atan2(dx, dz)
        const upgraded = p.unit.level >= 2
        if (p.unit.type === 1) {
          const size = upgraded ? .82 : .47
          put(upgraded ? 0x8221ed : 0x474057, x, height, z, size, size, size, t * 5, 0, 0, 'rock')
        } else {
          const width = upgraded ? .2 : .129
          put(p.unit.type === 0 ? 0xffdb51 : 0x69fcff, x, height, z, width, width, 1.01, 0, .3, yaw)
        }
        if (upgraded) {
          const trail = Math.min(.38, t)
          const length = Math.hypot(dx, dz) * trail
          put(classes[p.unit.type].color, x - dx * trail * .5, height, z - dz * trail * .5, .11, .11, length + .04, 0, 0, yaw)
        }
      } else {
        const size = (p.event === 'kill' ? .23 : .32) * (1 - t)
        const height = .68 + p.age * (p.vy - 11 * p.age)
        put(p.color, p.pos.x + p.age * p.vx, height, p.pos.z + p.age * p.vz, size, size, size, t * 8, t * 3)
      }
    }
    for (let i = pulses.length - 1; i >= 0; i--) {
      const p = pulses[i]
      p.age += dt
      const t = p.age / p.ttl
      if (t >= 1) {
        pulses.splice(i, 1)
        continue
      }
      const r = p.size * (1 - (1 - t) ** 2)
      put(p.color, p.x, .48, p.z, r, r, 1, 0, -Math.PI / 2, 0, 'ring')
      if (p.merge) {
        put(0xffffaf, p.x, .52, p.z, r * .93, r * .93, 1, 0, -Math.PI / 2, 0, 'ring')
        put(p.color, p.x, .56, p.z, r * .66, r * .66, 1, 0, -Math.PI / 2, 0, 'ring')
      }
    }
    moving.flush()
    renderer.render(scene, camera)
  }
  function reset() {
    particles.length = pulses.length = 0
    leaps.clear()
  }
  return { resize, draw, impact, project, slotAt, reset }
}
