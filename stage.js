import * as THREE from './three.module.js'
import { classes, maxEnemies, reach, splash, slotPosition, TAU, radius } from './battle.js'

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
const skinTones = [0xffb467, 0xd98955, 0xffcd93, 0xbd7148, 0xefa56d, 0x934c30, 0xffd4a2, 0xb96b45]
const hairTones = [0x733125, 0x3e234d, 0x1d3e60, 0x412d3a, 0x62403c, 0x382935, 0x633f32, 0x472e36]
const hostileColors = { grunt: 0xf31323, runner: 0xff7426, brute: 0xb51d3a, shield: 0xcc484e, splitter: 0xbc393c, healer: 0xc24665, boss: 0xb40026 }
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
  function origin(x = 0, y = 0, z = 0, yaw = 0, size = 1, tilt = 0, pitch = 0) {
    pivot.position.set(x, y, z)
    pivot.rotation.set(pitch, yaw, tilt, 'YXZ')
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

const themes = [
  { ground: 0x6ab670, clearing: 0x92c66b, center: 0xa2cf71, patch: [0x99c769, 0xafd77c, 0x89c062], rock: 0x72828c, sun: 0xffefd7, sky: 0xfffaff, shade: 0xb9ccf9, fort: 0xc3ddf2, trim: 0x824c2e },
  { ground: 0x8c8576, clearing: 0xa9a08c, center: 0xb8ae96, patch: [0xb7af97, 0x9b9587, 0xc3b49a], rock: 0x6c7079, sun: 0xffe6be, sky: 0xffefdd, shade: 0xb5b9c9, fort: 0xc6c7d2, trim: 0x907648 },
  { ground: 0x88afba, clearing: 0xc0d5d9, center: 0xcddfdf, patch: [0xdce9e8, 0xaac7cf, 0xb4cfd3], rock: 0x6a9da9, sun: 0xe7f7ff, sky: 0xffffff, shade: 0x92adda, fort: 0xe4f2f5, trim: 0x799bae },
  { ground: 0x576d59, clearing: 0x829779, center: 0x99ab88, patch: [0x879374, 0x71866c, 0xa2ae8b], rock: 0x51736c, sun: 0xe7f0c2, sky: 0xe4f2dc, shade: 0x99b0c7, fort: 0xc0d7d2, trim: 0x746150 },
  { ground: 0x606d7a, clearing: 0x86929e, center: 0x9da6ac, patch: [0x919ba4, 0x778490, 0xa6b0b6], rock: 0x444c64, sun: 0xe4eaff, sky: 0xdce9ff, shade: 0x8da1bf, fort: 0xc3d0de, trim: 0x737f92 },
  { ground: 0xb99c6b, clearing: 0xd2bd90, center: 0xe0cea4, patch: [0xcfbb90, 0xe9d5a5, 0xc5ac80], rock: 0x9a775e, sun: 0xffdaae, sky: 0xffeac7, shade: 0xc2aac6, fort: 0xe8dec9, trim: 0xb28651 },
  { ground: 0x71646b, clearing: 0x96858a, center: 0xa89896, patch: [0xa99698, 0x887b7c, 0xb0a09c], rock: 0x454451, sun: 0xffcfaf, sky: 0xffe4d1, shade: 0xababc9, fort: 0xd5cbd0, trim: 0x93685f },
  { ground: 0x666682, clearing: 0x9192ab, center: 0xa6a7b9, patch: [0x9898ae, 0x8384a0, 0xb1b1c3], rock: 0x4a466b, sun: 0xe7d9ff, sky: 0xe5e8ff, shade: 0x9295c8, fort: 0xd9d8ea, trim: 0x8176a2 }
]

function scenery(b, base, t, i) {
  const { put } = b
  const side = i % 2 ? 1 : -1
  if (base === 0) {
    put(t.trim, 0, .45, 0, .35, .9, .35)
    for (let j = 0; j < 3; j++) put([0x397950, 0x4c9f55, 0x76b95e][j], 0, .85 + j * .58, 0, 1.8 - j * .35, 1.18, 1.8 - j * .35, 0, 0, j, 'crown')
  } else if (base === 1) {
    // Layered quarry walls and wooden mining trestles.
    put(t.rock, 0, .62, 0, 1.54, 1.3, 1.1, side * .14)
    put(0x9a958c, -.25, 1.21, 0, 1.08, .53, 1, -.1)
    put(0xb9b09b, -.36, 1.53, .05, .72, .29, .72)
    if (i % 7 === 0) {
      for (const x of [-.65, .65]) put(0x72583d, x, 1, .53, .17, 2, .17)
      put(0xa7885d, 0, 1.79, .53, 1.7, .18, .24)
      put(0x847055, 0, 1.17, .53, 1.7, .12, .12, .55)
    }
  } else if (base === 2) {
    put(0x95c6d6, 0, .61, 0, .94, 1.5, .76, .12, .03, 0, 'rock')
    put(0xd0edf2, -.36, .86, -.1, .72, 1.89, .64, -.32, 0, 0, 'horn')
    put(0xe4fbff, .41, .67, .1, .61, 1.39, .55, .4, 0, 0, 'horn')
    put(0xe9f3f5, 0, .13, 0, 1.75, .36, 1.55, .08, 0, 0, 'rock')
  } else if (base === 3) {
    // Crooked living mangroves and capped fungi.
    put(0x594d42, 0, .82, 0, .32, 1.91, .35, .25)
    for (const x of [-1, 1]) {
      put(0x6d5e43, x * .37, .36, .05, .22, .82, .25, -x * .62)
      put(0x748e55, x * .51, 1.68, -.1, 1.07, .8, 1, x * .22, 0, 0, 'rock')
    }
    put(0x85a359, 0, 2, 0, 1.56, .8, 1.3, 0, 0, 0, 'rock')
    put(0xc5ab80, .62, .24, .45, .15, .55, .15)
    put(0xa38766, .62, .52, .45, .67, .3, .67, 0, 0, 0, 'crown')
  } else if (base === 4) {
    // Shale and broken lightning pylons.
    put(t.rock, 0, .6, 0, 1.31, 1.48, .85, side * .35, 0, .2, 'rock')
    put(0x737d92, -.48, .73, -.13, .59, 1.63, .67, -.27, 0, 0, 'rock')
    if (i % 5 === 0) {
      put(0x5c6780, .5, 1.25, .1, .25, 2.45, .26)
      put(0xbdc7ce, .5, 2.14, .1, 1.25, .13, .19)
      put(0x9bc7dc, .5, 2.45, .1, .46, .42, .46, 0, 0, 0, 'rock')
      for (const x of [-.1, 1.1]) put(0xb0b9c4, x, 2.38, .1, .13, .5, .14)
    }
  } else if (base === 5) {
    // Eroded sandstone columns, ruins and scrub.
    put(0xa7815b, 0, .64, 0, .98, 1.32, .94, side * .08)
    put(0xd4b478, 0, 1.32, 0, 1.21, .22, 1.18)
    if (i % 3 === 0) {
      put(0xe0c386, 0, 1.58, 0, 1.76, .32, 1.13)
      put(0xb28e60, 0, 1.85, 0, .92, .23, .91)
    } else {
      put(0x8c9a63, .57, .41, .3, .33, .85, .3)
      put(0x9dab71, .86, .34, .3, .35, .21, .21)
      put(0x8c9a63, .98, .51, .3, .19, .46, .21)
    }
  } else if (base === 6) {
    // Basalt chimneys with narrow ember seams.
    put(t.rock, 0, .61, 0, 1.01, 1.27, .99, side * .11, 0, .2)
    put(0x60616a, .37, 1.05, -.13, .73, 2.1, .68, -.26, 0, .47)
    put(0x414653, -.6, .59, .08, .62, 1.34, .69, .2)
    put(0xc88958, .38, 1.2, .22, .09, 1.31, .035, -.26)
    put(0xd69e65, .11, .13, .58, .82, .08, .11, 0, 0, .8)
  } else {
    // An astronomical ruin with broken obelisks and lavender crystals.
    put(t.rock, 0, .95, 0, .68, 1.9, .68, side * .14)
    put(0xb2a5c9, 0, 1.94, 0, .7, .68, .68, 0, 0, 0, 'horn')
    put(0xaaa1c1, 0, .33, 0, .95, .17, .95)
    put(0xa6a8c9, .55, .65, .25, .48, 1.34, .48, -.35, 0, 0, 'rock')
    if (i % 4 === 0) {
      put(0x9b91b6, 0, 2.64, 0, 1.18, .19, 1.18, 0, 0, 0, 'disk')
      put(0xd8c6a9, 0, 2.76, 0, .59, .59, .19, .35, 0, 0, 'rock')
    }
  }
}

function fort(b, base, t) {
  const { origin, put } = b
  origin(0, 0, 0, -.13)
  put(t.trim, 0, .12, 0, 3.42, .24, 3.42, 0, 0, 0, 'disk')
  put(t.fort, 0, .57, 0, 2.32, .91, 2.2)
  put(teamNavy, 0, .98, 0, 2.45, .22, 2.33)
  put(teamWhite, 0, 1.48, -.1, 1.42, 1.12, 1.27)
  for (let i = 0; i < 3; i++) put([teamNavy, teamBlue, 0x299aff][i], 0, 2 + i * .24, -.1, 1.95 - i * .47, .28, 1.83 - i * .45)
  put(0x492c2a, 0, .59, 1.13, .86, 1, .18)
  for (let i = -1; i <= 1; i++) put(t.trim, i * .22, .49, 1.25, .19, .85, .11)
  for (const side of [-1, 1]) {
    put(0x402c2c, side * .31, 1.48, .55, .19, .42, .05)
    for (const back of [-1, 1]) {
      const x = side, z = back * .95
      put(t.fort, x, .79, z, .71, 1.45, .7)
      put(teamNavy, x, .36, z, .78, .49, .76)
      put(teamWhite, x, 1.46, z, .81, .23, .79)
      put(teamBlue, x, 1.76, z, .94, .56, .94, 0, 0, 0, 'crown')
      put(0x313a50, x, 1, z + .36, .14, .35, .02)
      if (base === 1 || base === 5) {
        for (const dx of [-.28, .28]) put(t.trim, x + dx, 1.67, z, .17, .47, .83)
      } else if (base === 2) {
        put(0xcaefff, x, 2.13, z, .39, .8, .39, 0, 0, 0, 'horn')
      } else if (base === 3) {
        put(t.trim, x + side * .22, .65, z, .13, 1.36, .79, -side * .19)
        put(0x91cf73, x, 1.96, z, .48, .32, .48, 0, 0, 0, 'rock')
      } else if (base === 4) {
        put(0xb6d0df, x, 2.09, z, .11, .63, .11)
        put(0xfaf0b3, x, 2.39, z, .28, .28, .28, 0, 0, 0, 'rock')
      } else if (base === 6) {
        put(0xeeb26c, x, 1.94, z, .53, .21, .53, 0, 0, 0, 'disk')
        put(0xf5c987, x, 2.15, z, .31, .39, .31, 0, 0, 0, 'horn')
      } else if (base === 7) {
        put(0xe7d9ff, x, 2.12, z, .48, .69, .48, .18 * side, 0, 0, 'rock')
      }
    }
  }
  put(t.trim, 0, 2.9, -.1, .085, 1.2, .085)
  put(0xffc833, 0, 3.55, -.1, .18, .2, .18, 0, 0, 0, 'rock')
  put(teamBlue, .5, 3.17, -.1, 1, .55, .08)
  put(teamWhite, .46, 3.17, -.045, .28, .28, .08, .78)
}

function landscape(b, base) {
  const { put, origin, flush, clear } = b
  const t = themes[base]
  clear()
  let seed = 124 + 77 * base
  function random() {
    seed = seed * 16807 % 2147483647
    return seed / 2147483647
  }
  function choose(list) {
    return list[Math.floor(random() * list.length)]
  }
  origin()
  put(t.ground, 0, -.26, 0, 240, .45, 240)
  put(t.clearing, 0, -.09, 0, 22.8, .14, 22.8, 0, 0, 0, 'disk')
  put(t.center, 0, -.05, 0, 14.5, .09, 14.5, 0, 0, 0, 'disk')
  for (let i = 0; i < 460; i++) {
    const a = random() * TAU
    const r = 1.7 + Math.sqrt(random()) * 12
    if (r > 3.55 && r < 5.85) continue
    origin(Math.cos(a) * r, -.01, Math.sin(a) * r, a)
    const size = .14 + random() * .55
    put(choose(t.patch), 0, 0, 0, size, .03, size * (.38 + random() * .4))
    if (r > 6 && i % 9 === 0) {
      if (base === 0 || base === 3 || base === 5) {
        const c = base === 0 ? 0x64a44c : base === 3 ? 0x687d53 : 0x9c9867
        put(c, 0, .085, 0, .065, .18, .065, -.4)
        put(c, -.1, .08, 0, .06, .17, .06, .38)
        if (base === 0 && i % 18 === 0) put(0xffdd85, 0, .2, 0, .13, .11, .13)
      } else {
        put(t.rock, 0, .09, .04, .31, .19, .26, .2, 0, 0, 'rock')
      }
    }
  }
  for (let i = 0; i < 130; i++) {
    const a = i * 2.4
    const r = 12.8 + random() ** 1.1 * 8.5
    if (Math.sin(a) > .84) continue
    origin(Math.cos(a) * r, 0, Math.sin(a) * r, a, .65 + random() * .75)
    if (i % 4 === 0) {
      put(t.rock, 0, .35, 0, 1.45, .92, 1.26, .2, 0, 0, 'rock')
      put(choose(t.patch), .52, .19, .45, .65, .5, .62, .4, 0, 0, 'rock')
    } else scenery(b, base, t, i)
  }
  // Low peripheral props give each arena its own approach without masking the swarm.
  for (let i = 0; i < 35; i++) {
    const a = i * TAU / 35 + .5 * random()
    const r = 11.6 + random() * 1.6
    if (Math.cos(a) > .84) continue
    origin(Math.sin(a) * r, 0, Math.cos(a) * r, a, .5 + random() * .5)
    put(t.rock, 0, .15, 0, 1.21, .35, .66, .11, 0, 0, 'rock')
    if (base === 3) put(0x9a9b70, .29, .15, .23, .73, .32, .63, 0, 0, 0, 'disk')
    if (base === 6) put(0xd59f70, -.15, .205, .2, .58, .04, .12, 0, 0, .42)
    if (base === 2 || base === 7) put(t.patch[0], .37, .23, .23, .39, .53, .39, -.13, 0, 0, 'horn')
  }
  // The track stays the same subdued neutral construction in every biome.
  for (let i = 0; i < 72; i++) {
    const a = i * TAU / 72
    origin(Math.sin(a) * radius, 0, Math.cos(a) * radius, a)
    put(0x69766f, 0, .155, 0, .51, .31, 1.89)
    for (const edge of [-.89, .89]) put(0x79867b, 0, .32, edge, .5, .075, .12)
  }
  fort(b, base, t)
  flush()
}

function warrior(b, unit, pos, time, lift, size = 1, floor = .39, posePitch = 0) {
  const { put, origin } = b
  const { type, level } = unit
  const kick = unit.kick || 0
  const { color } = classes[type]
  const skin = skinTones[type]
  const hair = hairTones[type]
  const steel = level >= 7 ? 0xffe8a4 : level >= 5 ? 0xffcb49 : level >= 3 ? 0xcce3f2 : 0xb9c7d9
  const tier = level >= 7 ? 3 : level >= 5 ? 2 : level >= 3 ? 1 : 0
  const yaw = unit.aim ?? Math.sin(pos.angle) * .34 + .14
  const bounce = .04 * Math.sin(time * 4 + pos.angle * 4)
  origin(pos.x, floor + bounce * size + lift, pos.z, yaw, (.93 + level * .064) * size, kick * .10, posePitch)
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
  for (const side of [-1, 1]) {
    put(0x282036, side * .202, 1.29, .43, .112, .178, .04)
    put(hair, side * .21, 1.44, .44, .229, .061, .041, side * .18)
  }
  put(0x693438, 0, 1.104, .431, .17, .045, .04)
  // The left arm always carries a small white-faced team shield.
  put(teamNavy, -.60, .81, .29, .41, .58, .16, -.08)
  put(teamWhite, -.60, .81, .39, .30, .44, .07, -.08)
  put(color, -.60, .81, .44, .14, .22, .035, -.08)

  if (type === 0) {
    put(color, 0, 2.006, 0, .32, .15, 1.07)
    if (tier === 0) {
      put(0x885631, .7, 1.22, .23, .15, 1.8, .15, -.17, -.32 + kick)
      put(0xca9757, .85, 1.8, .49, .19, .49, .18, -.17, -.32 + kick)
      if (level === 2) put(0x9c673d, .72, 1, -.28, .13, 1.3, .13, -.30, -.28)
    } else {
      put(0x734522, .68, .92, .29, .3, .28, 1.36)
      for (let i = -tier; i <= tier; i++) {
        put(steel, .68 + i * .12, .97, .72 - Math.abs(i) * .09, .12, .19, .81, 0, 0, i * .06)
      }
      put(color, .68, 1.1, .67, .39 + tier * .15, .13, .34)
      put(0x875223, .65, .99, -.46, .32, .36, .51)
    }
  } else if (type === 1) {
    for (const side of [-1, 1]) {
      put(steel, side * .50, 1.98, 0, .30, .69 + tier * .10, .35, -side * .66, -.12, 0, 'horn')
      put(color, side * .4, 1.88, 0, .27, .24, .42)
    }
    put(0x76513a, .68, .98, .42, .17, .23, 1.54, kick * .22)
    put(color, .68, 1.12 + kick * .22, .98, .93 + tier * .10, .58 + tier * .1, .62)
    for (const side of [-1, 1]) put(steel, .68 + side * (.47 + tier * .05), 1.12 + kick * .22, .98, .17, .70 + tier * .1, .69)
    if (tier) put(0xeee2ff, .68, 1.46 + kick * .22, .98, .38, .12, .48)
  } else if (type === 2) {
    put(color, 0, 2.15, 0, .67, .67, .56, .78)
    put(0xc9f9ff, 0, 2.15, .27, .34, .34, .07, .78)
    put(0x815b3b, .7, 1.14, .25, .14, 1.82, .14, -.13)
    put(color, .82, 2.19, .25, .58, .75 + tier * .12, .47, .78)
    put(0xe7ffff, .83, 2.16, .53, .29, .34, .07, .78)
    for (let i = 0; i < tier; i++) put(steel, .75 + (i % 2 ? -.38 : .38), 1.78 + i * .18, .27, .13, .56, .14, i % 2 ? .4 : -.4)
  } else if (type === 3) {
    put(color, 0, 2.035, .04, .66, .16, .66, 0, 0, 0, 'disk')
    put(teamNavy, 0, 2.14, .04, .41, .12, .41, 0, 0, 0, 'disk')
    put(0xffe6bf, 0, 2.22, .04, .21, .08, .21, 0, 0, 0, 'disk')
    put(color, 0, 1.75, .54, .69, .27, .12)
    put(0x242d43, 0, 1.78, .63, .37, .29, .12)
    put(0xfff3cf, 0, 1.79, .7, .21, .19, .035)
    put(0x4a3e34, .73, .84, -.32, .29, .36, 1)
    put(steel, .73, .99, .61, .24, .23, 1.88 + tier * .18)
    put(color, .73, 1.13, .32, .33, .22, .63)
    put(teamNavy, .73, 1.32, .25, .19, .2, .52)
    put(steel, .73, .99, 1.62 + tier * .09, .38 + tier * .07, .35, .40)
  } else if (type === 4) {
    put(teamNavy, 0, 1.9, -.03, 1.1, .48, 1.1, 0, 0, 0, 'crown')
    for (const side of [-1, 1]) put(color, side * .17, 2.18, -.03, .29, .20, .70, 0, 0, side * .62)
    for (const side of [-1, 1]) put(teamNavy, side * .47, 1.39, .04, .27, .71, .65)
    put(0x6a4e38, .7, 1.12, .46, .23, .25, .23)
    put(color, .79, .97, .67, .69 + tier * .1, .65, .65, 0, 0, 0, 'rock')
    put(0xcbe996, .79, 1.34, .67, .26, .25, .26, 0, 0, 0, 'disk')
    put(steel, .79, 1.52, .67, .32, .11, .32, 0, 0, 0, 'disk')
    if (tier) put(teamNavy, .35, 1.04, -.46, .63, .69, .23)
  } else if (type === 5) {
    put(color, -.11, 2.08, 0, .24, .55, .59, -.49)
    put(color, .13, 2.34, 0, .21, .54, .59, .68)
    put(0x5d6576, .67, 1.1, .17, .15, 1.77, .15, -.12)
    put(steel, .79, 2.01, .17, .75, .18, .22)
    for (const side of [-1, 1]) {
      put(color, .79 + side * .3, 2.3, .17, .16, .59 + tier * .12, .24, side * .22)
      put(0xffffd6, .79 + side * .39, 2.63 + tier * .06, .17, .18, .23, .28, side * .22)
    }
    if (tier >= 2) put(color, .79, 2.40, .17, .16, .81, .23)
  } else if (type === 6) {
    put(0x774827, 0, 2.00, 0, .93, .12, .45)
    for (const side of [-1, 1]) {
      put(color, side * .25, 2.11, .13, .42, .16, .49, 0, 0, 0, 'disk')
      put(teamNavy, side * .25, 2.21, .13, .24, .10, .28, 0, 0, 0, 'disk')
      put(teamNavy, side * .25, 1.48, .54, .52, .39, .18)
      put(color, side * .25, 1.48, .65, .34, .29, .09)
      put(steel, side * .25, 1.48, .71, .19, .17, .035)
    }
    put(teamNavy, .75, .99, .63, .84, .64, .79, 0, 0, 0, 'rock')
    put(color, .75, 1.24, .62, .57, .17, .57, 0, 0, 0, 'disk')
    for (let i = 0; i < 5; i++) {
      const a = i * TAU / 5
      put(steel, .75 + .39 * Math.sin(a), 1, .63 + .39 * Math.cos(a), .23, .4 + tier * .07, .22, 0, Math.PI / 2, a, 'horn')
    }
  } else {
    put(steel, 0, 2.03, 0, 1.03, .17, .93)
    for (const side of [-1, 0, 1]) put(color, side * .36, 2.21, 0, .19, .4 + (side === 0 ? .19 : 0), .26)
    put(0xf7edd7, 0, 2.44, -.14, .22, .61 + tier * .14, .69, -.24, -.19)
    put(0x7d6953, .77, 1.46, .12, .11, 2.54, .11)
    put(color, 1.08, 2.52, .12, .65 + tier * .08, .46, .12)
    put(teamWhite, 1.1, 2.54, .2, .27, .21, .07, .78)
    put(steel, .77, 2.81, .12, .24, .25, .24, 0, 0, 0, 'rock')
  }
  // Rank studs fill the helmet continuously; the 3/5/7 tiers broaden the armor silhouette.
  for (let rank = 1; rank < level; rank++) {
    put(0xffef66, (rank - level / 2) * .145, 1.82, .515, .10, .10, .05, .78)
  }
  if (tier) {
    for (const side of [-1, 1]) {
      put(steel, side * .53, 1, -.05, .41 + tier * .055, .27 + tier * .04, .57)
      if (tier >= 2) put(color, side * .59, 1.18, -.05, .24, .18, .43)
      if (tier === 3) put(steel, side * .66, 1.38, -.08, .18, .37, .27, -side * .29, 0, 0, 'horn')
      if (tier === 3) put(0xffd66c, side * .39, 2.04, -.39, .24, .17, .40, 0, 0, side * .25)
    }
  }
}

function monster(b, unit, time, active, death) {
  const { put, origin } = b
  const kind = unit.kind || (unit.size > 1.6 ? 'boss' : unit.size > .95 ? 'brute' : unit.size < .68 ? 'runner' : 'grunt')
  const marching = active && unit.charging !== false
  const stride = unit.freeze > 0 ? 0 : Math.sin(time * (marching ? unit.charging ? 18 : unit.slow ? 5 : 12 : 3) + unit.angle * 4) * (marching ? 1 : .22)
  const color = unit.hit ? 0xffa05b : hostileColors[kind]
  const horn = 0x492033
  const step = Math.max(0, Math.min(.34, 1.3 - Math.abs(unit.dist - radius)))
  const t = death ? Math.min(1, death.age / .36) : 0
  const hasReserveScale = !death && kind !== 'boss' && unit.group !== 0 &&
    typeof unit.charging === 'boolean' && Number.isFinite(unit.age)
  const growth = hasReserveScale && unit.charging ? Math.max(0, Math.min(1, unit.age / .20)) : 0
  const reserveScale = hasReserveScale ? .73 + .27 * (1 - (1 - growth) ** 2) : 1
  const jump = Math.sin(t * Math.PI) * .92
  const hop = death ? t * (1.1 + (unit.size || .77) * .35) : 0
  origin(unit.x + Math.cos(unit.angle) * hop, .06 + step + Math.abs(stride) * .11 + jump,
    unit.z + Math.sin(unit.angle) * hop, -Math.PI / 2 - unit.angle,
    (unit.size || .77) * reserveScale * (death ? 1 - .38 * t : 1), stride * .11 + t * 2.8, unit.charging && !death ? -.18 : jump * -.35)
  const runner = kind === 'runner'
  const heavy = kind === 'brute' || kind === 'boss'
  const width = runner ? .61 : heavy ? 1.12 : .91
  const height = runner ? .94 : heavy ? .88 : .71
  put(horn, 0, .33, 0, width * .96, .44, .81)
  put(color, 0, .67, 0, width, height, .81)
  for (const side of [-1, 1]) {
    put(horn, side * width * .25, .11, stride * side * .25, runner ? .22 : .33, .24, runner ? .46 : .34)
    put(color, side * width * .58, .58 + stride * side * .08, .2, heavy ? .43 : .23, heavy ? .47 : .28, .37)
  }
  if (runner) {
    for (const side of [-1, 1]) put(horn, side * .19, .98, -.22, .27, 1.04, .31, -side * .26, -.78, 0, 'horn')
    put(0xe9b16c, 0, .34, -.42, .22, .36, .79, 0, .24)
  } else if (kind === 'brute') {
    for (const side of [-1, 1]) {
      put(horn, side * .5, .92, -.06, .48, .62, .56, -side * .52, 0, 0, 'horn')
      put(0x91746b, side * .65, .62, .22, .52, .37, .47)
    }
    put(0x5c3947, 0, .9, -.24, 1.07, .31, .57)
    put(horn, 0, 1.23, -.15, .42, .31, .91, 0, -.17)
  } else if (kind === 'shield') {
    put(0x9b8270, 0, .78, .65, 1.17, .95, .28, 0, -.15)
    put(0x50283b, 0, .78, .82, .91, .68, .13, 0, -.15)
    put(0xe7ab69, 0, .78, .91, .37, .38, .12, .78, -.15)
    for (const side of [-1, 1]) put(horn, side * .43, 1.04, -.17, .38, .63, .42, -side * .55, -.3, 0, 'horn')
  } else if (kind === 'splitter') {
    for (const side of [-1, 1]) {
      put(color, side * .39, .89, -.03, .78, .72, .85, -side * .22, 0, 0, 'rock')
      put(horn, side * .41, 1.14, -.19, .24, .51, .29, -side * .32, 0, 0, 'horn')
      put(0xffe69b, side * .4, .94, .41, .18, .19, .06)
      put(0xa6a45f, side * .43, 1.22, -.17, .18, .23, .19, 0, 0, 0, 'rock')
    }
    put(0x4e293e, 0, .88, .37, .105, .52, .11)
  } else if (kind === 'healer') {
    put(0xb49b7b, 0, .72, -.48, .79, .79, .45)
    put(0x704760, 0, 1.13, -.08, .69, .7, .70, 0, 0, 0, 'crown')
    put(0xf6d8a5, 0, 1.43, -.08, .27, .27, .27, 0, 0, 0, 'rock')
    put(horn, .6, .96, .4, .14, 1.79, .14, -.18)
    put(0xffe4bc, .72, 1.89, .4, .59, .18, .2)
    put(0xffe4bc, .72, 1.89, .4, .20, .18, .58)
  } else if (kind === 'boss') {
    for (const side of [-1, 1]) {
      put(horn, side * .52, 1.15, -.1, .51, .97, .53, -side * .53, -.27, 0, 'horn')
      put(0xf5a964, side * .72, 1.42, -.14, .23, .38, .28, -side * .53, -.27, 0, 'horn')
      put(0x71394a, side * .68, .65, .13, .68, .35, .60)
      put(0xf4b969, side * .7, .68, .52, .25, .25, .16, .78)
      put(0xeee2c2, side * .23, .49, .48, .14, .30, .12, side * .16, Math.PI, 0, 'horn')
    }
    put(horn, 0, 1.14, -.32, .42, .72, .44, 0, -.73, 0, 'horn')
    put(0xe3aa6a, 0, 1.07, .23, .63, .22, .45)
  } else {
    put(horn, 0, 1.14, -.24, .39, .63, .42, 0, -.71, 0, 'horn')
    for (const side of [-1, 1]) put(horn, side * .36, 1.14, -.09, .32, .58, .36, -side * .61, -.24, 0, 'horn')
    for (const side of [-1, 1]) put(0xf4b67c, side * .29, .43, .42, .13, .18, .07)
  }
  if (kind !== 'shield' && kind !== 'splitter') {
    put(0xffe2a5, 0, .78, .4, runner ? .34 : .47, .27, .14)
    put(0x291e34, 0, .78, .48, .14, .21, .07)
  }
  // Status particles sit at head and shoulders, leaving the enemy's team silhouette intact.
  if (unit.poison > 0) {
    put(0xa6e96e, -.42, 1.12 + Math.sin(time * 6 + unit.angle) * .15, .13, .22, .22, .22, .4, 0, 0, 'rock')
    put(0xb8f795, .39, .92 + Math.cos(time * 5 + unit.angle) * .13, .04, .17, .17, .17, .7, 0, 0, 'rock')
  }
  if (unit.freeze > 0 || unit.slow > 0) {
    for (const side of [-1, 1]) put(0xc9f2ff, side * .42, .24, -.05, .26, unit.freeze > 0 ? .72 : .34, .28, side * .3, 0, 0, 'horn')
    if (unit.freeze > 0) put(0x95d7ee, 0, .43, .39, .69, .28, .19, -.15)
  }
  if (unit.charging && !death) {
    const glow = Math.sin(time * 17 + unit.angle) > 0 ? 0xffe6a3 : 0xffa35a
    for (const side of [-1, 1]) {
      put(0x56303a, side * .53, 1.53, -.13, .22, .45, .22, -side * .46)
      put(glow, side * .53, 1.58, -.13, .15, .31, .26, -side * .46)
    }
  }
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
  const sky = new THREE.HemisphereLight(0xfffaff, 0xb9ccf9, 1.85)
  scene.add(sun, sky)
  const terrain = batch(scene, { box: 1800, disk: 240, crown: 420, rock: 660, horn: 360 })
  let base = -1
  function setBase(next) {
    if (next === base) return
    base = next
    const theme = themes[base]
    landscape(terrain, base)
    scene.background.set(theme.ground)
    sun.color.set(theme.sun)
    sky.color.set(theme.sky)
    sky.groundColor.set(theme.shade)
  }
  setBase(0)
  // Budget against bosses with both statuses, twelve upgraded warriors, forty-eight mines
  // and a saturated effect queue (up to eight lightning primitives per shot).
  // Reuse these pools throughout the campaign.
  const moving = batch(scene, { box: maxEnemies * 18 + 6150, horn: maxEnemies * 10 + 630, ring: 80,
    rock: maxEnemies * 6 + 700, crown: maxEnemies + 62, disk: 690 }, true)
  // The recruitment area uses the same warrior geometry and a separate, screen-space camera.
  const shopScene = new THREE.Scene()
  const shopCamera = new THREE.OrthographicCamera(0, 1, 1, 0, .1, 2000)
  shopCamera.position.set(0, 0, 1000)
  shopCamera.lookAt(0, 0, 0)
  const shopSun = new THREE.DirectionalLight(0xffefd7, 2.45)
  shopSun.position.set(-120, 200, 260)
  shopScene.add(shopSun, new THREE.HemisphereLight(0xf4f8ff, 0xb9ccf9, 2.05))
  const shop = batch(shopScene, { box: 1100, horn: 120, rock: 100, crown: 45, disk: 160 }, true)
  const { put, origin } = moving
  let scale, centerX, centerY, baseScale, midline
  const phi = .92
  const sin = Math.sin(phi), cos = Math.cos(phi)
  const project = (x, y, z) => ({ x: centerX + x * scale, y: centerY + (z * sin - y * cos) * scale })
  function frame() {
    const w = canvas.clientWidth, h = canvas.clientHeight
    scale = baseScale
    centerX = w / 2
    centerY = midline + scale * 1.80
    Object.assign(camera, { left: -w / (2 * scale), right: w / (2 * scale), top: centerY / scale, bottom: (centerY - h) / scale })
    camera.updateProjectionMatrix()
  }
  function resize(top, bottom) {
    const w = canvas.clientWidth, h = canvas.clientHeight
    // Keep the entire radius-ten formation and tall rear bosses inside play bounds from frame one.
    baseScale = Math.max(.1, Math.min(w / 22.8, (bottom - top) / 18.6))
    midline = (top + bottom) / 2
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75))
    renderer.setSize(w, h, false)
    camera.position.set(0, sin * 38, cos * 38)
    camera.lookAt(0, 0, 0)
    Object.assign(shopCamera, { right: w, top: h })
    shopCamera.updateProjectionMatrix()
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
  const transfers = []
  const recruits = []
  const laneAdvances = [-Infinity, -Infinity, -Infinity]
  const deaths = []
  let visualTime = 0
  let nextLanding = 0
  let effectSeed = 14392
  let activeMines = new Set()
  function pulse(pos, unit, size, merge, height = .47) {
    if (pulses.length >= 16) pulses.shift()
    pulses.push({ x: pos.x, z: pos.z, color: classes[unit.type].color, size, merge, height, age: 0, ttl: merge ? .52 : .28 })
  }
  function leap(unit) {
    if (leaps.size >= 32) leaps.delete(leaps.keys().next().value)
    leaps.set(unit, .52)
  }
  function bindRecruit(flight, recruit) {
    flight.recruit = recruit
    recruit.boarded = true
    const delay = Math.max(0, recruit.end - flight.start)
    if (!delay) return
    const index = transfers.indexOf(flight)
    for (let i = index; i < transfers.length; i++) {
      transfers[i].start += delay
      transfers[i].end += delay
    }
    nextLanding += delay
  }
  function impact(event, pos, unit, target) {
    if (event === 'hit') return
    if (event === 'recruit') {
      if (!Number.isInteger(target) || target < 0 || target > 2 || !classes[unit?.type]) return
      if (recruits.length >= 12) recruits.shift()
      const previous = recruits.at(-1)
      const start = previous?.card === target ? Math.min(visualTime + .32, Math.max(visualTime, previous.start + .055)) : visualTime
      const recruit = { card: target, type: unit.type, src: { x: pos.x, y: pos.y }, start, end: start + .28, boarded: false }
      recruits.push(recruit)
      laneAdvances[target] = visualTime
      const alreadyBoarded = transfers.find(flight => flight.event === 'board' && !flight.recruit &&
        flight.issued === visualTime && flight.unit.type === recruit.type)
      if (alreadyBoarded) bindRecruit(alreadyBoarded, recruit)
      return
    }
    if (event === 'kill' && deaths.length < 20 && Number.isFinite(pos.angle)) {
      deaths.push({ unit: { ...pos, hit: 0, charging: false }, age: 0 })
      return
    }
    if (event === 'board' || event === 'link') {
      const source = event === 'board' ? queuePosition(0) : pos
      const destination = event === 'board' ? pos : target
      const duration = event === 'board' ? .31 : .39
      nextLanding = Math.max(visualTime + duration, Math.min(nextLanding + .12, visualTime + 1.04))
      if (transfers.length >= 16) transfers.shift()
      const flight = { event, source: { x: source.x, z: source.z }, destination: { x: destination.x, z: destination.z },
        unit, issued: visualTime, start: nextLanding - duration, end: nextLanding }
      transfers.push(flight)
      if (event === 'board') {
        const recruit = recruits.find(recruit => !recruit.boarded && recruit.type === unit.type && recruit.end > visualTime)
        if (recruit) bindRecruit(flight, recruit)
      }
      return
    }
    if (event === 'shot') {
      if (unit.type === 1) {
        pulse(pos, unit, reach(unit), false)
        if (unit.level >= 5) pulse(pos, unit, reach(unit) + .7 + .3 * Math.floor((unit.level - 1) / 2), false, .6)
        return
      }
      if (particles.length >= 420) particles.shift()
      const ttl = unit.type === 3 ? .13 : unit.type === 5 ? .19 : unit.type === 6 ? .24 : .17
      particles.push({ event, pos: { x: pos.x, z: pos.z }, unit, target: { x: target.x, z: target.z }, age: 0, ttl })
      return
    }
    if (event === 'merge') {
      const arrival = transfers.at(-1)
      if (arrival && arrival.issued === visualTime && !arrival.merge &&
          Math.hypot(pos.x - arrival.destination.x, pos.z - arrival.destination.z) < .1) {
        arrival.merge = unit
        return
      }
      leap(unit)
      pulse(pos, unit, reach(unit), true)
    }
    debris(event, pos, unit)
  }
  function debris(event, pos, unit) {
    const count = event === 'merge' ? 18 : event === 'kill' ? 3 : 5
    for (let i = 0; i < count; i++) {
      let color = 0xffed36
      if (event === 'kill') color = [pos.color, 0xffbd3d, 0x751533][i]
      if (event === 'hurt') color = 0xf64e39
      if (event === 'merge' && i % 3) color = classes[unit.type].color
      const speed = event === 'merge' ? 13 : 7
      particles.push({ event, pos: { x: pos.x, z: pos.z }, color, age: 0, ttl: .35 + effectRandom() * .22,
        vx: (effectRandom() - .5) * speed, vz: (effectRandom() - .5) * speed, vy: 3 + effectRandom() * 5 })
    }
    if (particles.length > 420) particles.splice(0, particles.length - 420)
  }
  function effectRandom() {
    // Delayed visual effects never consume gameplay's random stream.
    effectSeed = Math.imul(effectSeed, 1664525) + 1013904223 >>> 0
    return effectSeed / 4294967296
  }
  function queuePosition(i) {
    return { x: i * 1.43 + (i ? .12 : 0), z: radius + 1.20 + i * .36, angle: Math.PI / 2 }
  }
  function drawDock(game, time, lanes) {
    origin()
    const active = Boolean(game.queue?.length || transfers.length)
    // The ramp begins beyond the outer track edge and bridges the two fixed supports.
    put(0x515e55, 0, .08, radius + 1.30, 2.04, .16, .64)
    put(0x848f80, 0, .19, radius + 1.30, 1.70, .09, .55)
    for (const z of [-.20, .03, .24]) put(0x626e64, 0, .245, radius + 1.30 + z, 1.60, .025, .04)
    for (const side of [-1, 1]) {
      beam(0x624b32, side * .47, radius + 1.53, 0, radius + 1.16, .263, .17)
      beam(0xffc465, side * .47, radius + 1.53, 0, radius + 1.16, .30, .11)
    }
    for (const side of [-1, 1]) {
      const x = side * 1.01
      put(0x46534d, x, .19, radius + .98, .46, .38, 1.28)
      put(0x88928a, x, .45, radius + .88, .33, .24, 1.16)
      put(0x505c56, x, .31, radius + 1.49, .63, .35, .29, side * .25)
      put(0x3e4945, x, .76, radius + .76, .46, .49, .51)
      put(active ? 0xffd686 : 0xe9a954, x, 1.00, radius + .76, .39, .13, .39)
      put(active ? 0xffe6a8 : 0xd5a45e, x, .78, radius + 1.03, .31, .23, .06)
      put(0xc49354, x, .61, radius + 1.27, .29, .10, .41, 0, 0, -side * .42)
      if (active && Math.sin(time * 8 + side * .8) > 0) put(0xffe1a1, x, .67, radius + 1.27, .26, .07, .35, 0, 0, -side * .42)
    }
    const arriving = new Set(queuedRecruits(game, lanes).values())
    for (let i = 0; i < Math.min(3, game.queue?.length || 0); i++) {
      const type = game.queue[i]
      if (!classes[type] || arriving.has(i)) continue
      const pos = queuePosition(i)
      warrior(moving, { type, level: 1, aim: Math.PI + .35 }, pos, time, 0, .56, i === 0 ? .27 : .09)
    }
  }
  function queuedRecruits(game, lanes) {
    const result = new Map()
    const taken = new Set()
    for (const recruit of recruits.slice().reverse()) {
      if (recruit.boarded || recruit.end <= visualTime || !validLane(lanes?.[recruit.card])) continue
      for (let i = (game.queue?.length || 0) - 1; i >= 0; i--) {
        if (game.queue[i] !== recruit.type || taken.has(i)) continue
        result.set(recruit, i)
        taken.add(i)
        break
      }
    }
    return result
  }
  const validLane = lane => lane && [lane.x, lane.y, lane.width, lane.height].every(Number.isFinite) && lane.width > 0 && lane.height > 0
  const modelHeights = [2.30, 2.46, 2.60, 2.34, 2.40, 2.94, 2.40, 3.04]
  function lanePose(lane, type, row) {
    const height = lane.height * [.43, .29, .26][row]
    return { x: lane.x + lane.width * .5, y: lane.y + lane.height * [.43, .72, .985][row],
      size: Math.min(lane.width / 2.48, height / (modelHeights[type] || 2.7)) * .90 }
  }
  function drawShop(game, time, lanes) {
    shop.clear()
    const height = canvas.clientHeight
    for (let card = 0; card < 3; card++) {
      const lane = lanes?.[card]
      const column = game.columns?.[card]
      if (!validLane(lane) || !Array.isArray(column)) continue
      const t = Math.min(1, Math.max(0, (visualTime - laneAdvances[card]) / .20))
      const p = 1 - (1 - t) ** 2
      for (let row = 0; row < Math.min(column.length, 3); row++) {
        const type = column[row]
        if (!classes[type]) continue
        const end = lanePose(lane, type, row)
        const begin = row < 2 ? lanePose(lane, type, row + 1) : { ...end, size: end.size * .18 }
        const size = begin.size + (end.size - begin.size) * p
        const y = begin.y + (end.y - begin.y) * p
        warrior(shop, { type, level: 1, aim: .12 }, { x: end.x - size * .14, z: 0, angle: card + row },
          time, 0, size, height - y, .20)
      }
    }
    const queueIndices = queuedRecruits(game, lanes)
    for (let i = recruits.length - 1; i >= 0; i--) {
      const recruit = recruits[i]
      const t = (visualTime - recruit.start) / (recruit.end - recruit.start)
      if (t >= 1 || (!recruit.boarded && !queueIndices.has(recruit))) {
        recruits.splice(i, 1)
        continue
      }
      if (t < 0 || !validLane(lanes?.[recruit.card])) continue
      const start = lanePose(lanes[recruit.card], recruit.type, 0)
      const index = queueIndices.get(recruit) || 0
      const queue = queuePosition(index)
      const gate = project(queue.x, index === 0 ? .27 : .09, queue.z)
      const p = t * t * (3 - 2 * t)
      const size = start.size + (.56 * scale - start.size) * p
      const x = start.x + (gate.x - start.x) * p
      const y = start.y + (gate.y - start.y) * p
      const hop = Math.sin(t * Math.PI) * Math.min(36, 12 + Math.abs(start.y - gate.y) * .17)
      warrior(shop, { type: recruit.type, level: 1, aim: .12 + Math.max(0, (t - .55) / .45) * Math.PI },
        { x: x - size * .14 * (1 - p), z: 100, angle: recruit.card }, time, hop, size, height - y, .20)
    }
    shop.flush()
    if (!Array.isArray(lanes) || !lanes.some(validLane)) return
    renderer.autoClear = false
    renderer.clearDepth()
    renderer.render(shopScene, shopCamera)
    renderer.autoClear = true
  }
  function drawTransfers(game, time) {
    const hidden = new Set()
    const pending = new Map()
    for (let i = 0; i < transfers.length;) {
      const flight = transfers[i]
      const { unit, merge, event, source, destination, start, end } = flight
      const t = (visualTime - start) / (end - start)
      if (t >= 1) {
        if (merge) {
          leap(merge)
          pulse(destination, merge, reach(merge), true)
          debris('merge', destination, merge)
        } else {
          pulse(destination, unit, .85, false)
          debris('board', destination, unit)
        }
        transfers.splice(i, 1)
        continue
      }
      if (merge && game.slots.includes(merge)) {
        const earlier = transfers.find(other => other.merge && other.merge.type === merge.type && other.issued === flight.issued)
        pending.set(merge, Math.max(1, (earlier?.merge.level || merge.level) - 1))
      }
      const slot = game.slots.indexOf(unit)
      const direct = event === 'board' && !merge && slot >= 0
      if (direct) hidden.add(unit)
      if (t >= 0) {
        const boarding = direct && t >= .62
        const progress = direct ? Math.min(1, t / .62) : t
        const p = 1 - (1 - progress) ** 2
        const pos = { x: source.x + (destination.x - source.x) * p, z: source.z + (destination.z - source.z) * p, angle: Math.PI / 2 }
        let yaw = Math.atan2(destination.x - source.x, destination.z - source.z)
        if (boarding) {
          const dest = slotPosition(game, slot)
          const delta = Math.atan2(Math.sin(dest.angle - Math.PI / 2), Math.cos(dest.angle - Math.PI / 2))
          const a = Math.PI / 2 + delta * ((t - .62) / .38)
          pos.x = radius * Math.cos(a)
          pos.z = radius * Math.sin(a)
          pos.angle = a
          yaw = unit.aim ?? .14
        }
        const lift = Math.sin(Math.PI * progress) * (event === 'board' ? 1.12 : 1.8)
        const size = event === 'board' ? .56 + t * .44 : .90
        warrior(moving, { ...unit, aim: yaw, kick: 0 }, pos, time, lift, size, event === 'board' ? .27 + t * .12 : .39)
      }
      i++
    }
    return { hidden, pending }
  }
  function beam(color, ax, az, bx, bz, height, width) {
    put(color, (ax + bx) / 2, height, (az + bz) / 2, width, width,
      Math.hypot(bx - ax, bz - az) + .03, 0, 0, Math.atan2(bx - ax, bz - az))
  }
  function mineModel(mine, time) {
    origin(mine.x, .13, mine.z, time * .24, .65 + (mine.level || 1) * .045)
    put(0x443746, 0, .15, 0, .88, .3, .88, 0, 0, 0, 'disk')
    put(0xff963e, 0, .31, 0, .62, .14, .62, 0, 0, 0, 'disk')
    for (let i = 0; i < 4; i++) {
      const a = i * TAU / 4
      put(0xdbc7ad, .4 * Math.sin(a), .15, .4 * Math.cos(a), .22, .39, .24, 0, Math.PI / 2, a, 'horn')
    }
    const armed = mine.arm <= 0
    put(armed ? 0xffe6a1 : 0x8e6953, 0, .44, 0, .16 + (armed ? .06 * Math.sin(time * 10) : 0), .13, .16, 0, 0, 0, 'rock')
  }
  function commanderMark(a) {
    const r = radius - 1.55
    const height = .36
    const half = .17
    const ax = r * Math.cos(a - half), az = r * Math.sin(a - half)
    const bx = r * Math.cos(a + half), bz = r * Math.sin(a + half)
    beam(0x543b32, ax, az, bx, bz, height, .26)
    beam(0xffcb53, ax, az, bx, bz, height + .07, .16)
    for (const side of [-1, 1]) {
      const end = a + side * half
      const x = r * Math.cos(end), z = r * Math.sin(end)
      const capX = (r + .22) * Math.cos(end), capZ = (r + .22) * Math.sin(end)
      beam(0x543b32, x, z, capX, capZ, height, .25)
      beam(0xffe396, x, z, capX, capZ, height + .07, .14)
    }
    put(0x543b32, r * Math.cos(a), height + .06, r * Math.sin(a), .37, .16, .37, 0, 0, a + .78)
    put(0xffefb5, r * Math.cos(a), height + .15, r * Math.sin(a), .23, .11, .23, 0, 0, a + .78)
  }
  function overdriveFort(time) {
    origin()
    // Keep the energy orbit around the protected fort, clear of the rotating warriors.
    const r = 2.24 + Math.sin(time * 6) * .07
    put(0xffd66c, 0, .42, 0, r, r, 1, 0, -Math.PI / 2, 0, 'ring')
    for (let i = 0; i < 4; i++) {
      const a = i * TAU / 4 + time * 2.8
      for (let j = 0; j < 3; j++) {
        const from = a - j * .13, to = from - .14
        const y = .56 + Math.sin(time * 5 + i) * .11
        const ax = r * Math.cos(from), az = r * Math.sin(from)
        const bx = r * Math.cos(to), bz = r * Math.sin(to)
        beam(0xc78638, ax, az, bx, bz, y, .21 - j * .04)
        beam(0xffe69b, ax, az, bx, bz, y + .07, .13 - j * .025)
      }
      put(0xfff0b5, r * Math.cos(a), .85 + Math.sin(time * 7 + i) * .25, r * Math.sin(a),
        .26, .26, .26, time * 3, 0, a, 'rock')
    }
  }
  function beltMotion(game) {
    const direction = game.direction || 1
    for (let i = 0; i < 24; i++) {
      const a = game.angle + (i + .5) * TAU / 24
      const outer = radius + .74
      origin(outer * Math.cos(a), .35, outer * Math.sin(a), -a)
      put(0x89968a, 0, 0, 0, .13, .025, .24)
    }
    for (let i = 0; i < 12; i++) {
      const a = game.angle + (i + .5) * TAU / 12
      origin(radius * Math.cos(a), .34, radius * Math.sin(a), Math.PI / 2 - a)
      for (const sign of [-1, 1]) {
        put(0x929e8f, 0, .018, sign * .19, .075, .035, .44,
          0, 0, sign * direction * .48)
      }
    }
  }
  function draw(game, time, dt, drag, offer, selectedUnit, lanes) {
    setBase(Math.max(0, Math.min(themes.length - 1, (game.base || 1) - 1)))
    moving.clear()
    visualTime += dt
    for (const [unit, remaining] of leaps) {
      if (remaining <= dt) leaps.delete(unit)
      else leaps.set(unit, remaining - dt)
    }
    const { hidden, pending } = drawTransfers(game, time)
    drawDock(game, time, lanes)
    beltMotion(game)
    game.slots.forEach((unit, i) => {
      const pos = slotPosition(game, i)
      const selected = unit && unit === selectedUnit
      if (selected) {
        origin(pos.x, 0, pos.z, Math.PI / 2 - pos.angle)
        for (const x of [-1, 1]) {
          for (const z of [-1, 1]) {
            put(0xffed90, x * .735, .37, z * .68, .29, .045, .10)
            put(0xffed90, x * .83, .37, z * .535, .10, .045, .29)
          }
        }
      }
      if (unit && !hidden.has(unit)) {
        const jump = Math.sin(Math.PI * (leaps.get(unit) || 0) / .52) * .81
        const model = pending.has(unit) ? { ...unit, level: pending.get(unit) } : unit
        warrior(moving, model, pos, time, jump, 1, .39)
        const armorHeight = 1.48 + unit.level * .055 + jump
        if (unit.commanderBuff > 0) {
          origin(pos.x, armorHeight, pos.z, time * .5)
          for (const side of [-1, 1]) put(0xffe0a1, side * .88, .14, 0, .17, .28, .17, side * .3)
        }
        if (game.overdrive > 0) {
          origin(pos.x, armorHeight, pos.z, time * 5)
          for (const side of [-1, 1]) put(0xfff3a5, side * 1.08, .3 + Math.sin(time * 8 + side) * .14, 0, .18, .34, .18, .5)
        }
        if (selected) {
          if (unit.type === 7) {
            // Show exactly the belt neighbors reached by a selected Commander, even if a slot is empty.
            origin()
            const count = 1 + Math.floor((unit.level - 1) / 2)
            for (const side of [-1, 1]) {
              for (let n = 1; n <= count; n++) {
                const linked = slotPosition(game, (i + side * n + game.slots.length) % game.slots.length)
                commanderMark(linked.angle)
              }
            }
          }
          // A camera-facing arrow stays visible above the warrior during inspection.
          origin(pos.x, 3.45 + unit.level * .18, pos.z - .1)
          for (const side of [-1, 1]) {
            const tilt = side * .65
            put(0x513b16, side * .17, 0, 0, .48, .26, .12, tilt, -phi)
            put(0xffe064, side * .17, .03, .04, .40, .15, .12, tilt, -phi)
          }
        }
      }
    })
    if (game.overdrive > 0) overdriveFort(time)
    for (const foe of game.enemies) monster(moving, foe, time, game.phase === 'battle')
    for (let i = deaths.length - 1; i >= 0; i--) {
      const death = deaths[i]
      death.age += dt
      if (death.age >= .36) {
        debris('kill', death.unit)
        deaths.splice(i, 1)
      } else {
        monster(moving, death.unit, time, true, death)
      }
    }
    const mines = new Set(game.mines || [])
    for (const mine of mines) mineModel(mine, time)
    if (game.phase === 'battle' && mines.size < 48) {
      for (const mine of activeMines) {
        if (!mines.has(mine) && mine.arm <= 0 && mine.life > 0) pulse(mine, { type: 6 }, mine.radius, false)
      }
    }
    activeMines = mines
    origin()
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i]
      p.age += dt
      const t = p.age / p.ttl
      if (t >= 1) {
        if (p.event === 'shot' && (p.unit.type === 2 || p.unit.type === 4) && splash(p.unit)) {
          pulse(p.target, p.unit, splash(p.unit), false, .6)
        }
        particles.splice(i, 1)
        continue
      }
      if (p.event === 'shot') {
        const dx = p.target.x - p.pos.x, dz = p.target.z - p.pos.z
        const height = 1.51 - .88 * t + Math.sin(Math.PI * t) * .68
        const x = p.pos.x + dx * t, z = p.pos.z + dz * t
        const yaw = Math.atan2(dx, dz)
        const type = p.unit.type
        const color = classes[type].color
        const upgraded = p.unit.level >= 3
        if (type === 3) {
          // A single, narrow line reaches the farthest pierced target.
          const endX = p.target.x, endZ = p.target.z
          beam(color, p.pos.x, p.pos.z, endX, endZ, 1.0, .2 * (1 - t))
          beam(0xffe8c1, p.pos.x, p.pos.z, endX, endZ, 1.04, .09)
        } else if (type === 5) {
          // Each event is one actual link of the chain. The arc stays elevated and thin.
          const distance = Math.hypot(dx, dz) || 1
          const nx = -dz / distance, nz = dx / distance
          let ax = p.pos.x, az = p.pos.z
          for (let j = 1; j <= 4; j++) {
            const frac = j / 4
            const shift = j === 4 ? 0 : (j % 2 ? .16 : -.16) * Math.sin(t * 15 + j * 2)
            const bx = p.pos.x + dx * frac + nx * shift
            const bz = p.pos.z + dz * frac + nz * shift
            beam(0xbdeaff, ax, az, bx, bz, 1.09, .11 + .045 * (1 - t))
            beam(0xecfdff, ax, az, bx, bz, 1.14, .045)
            ax = bx
            az = bz
          }
        } else if (type === 0) {
          const width = upgraded ? .15 : .10
          put(upgraded ? 0xffdb51 : 0xa5723f, x, height, z, width, width, upgraded ? .82 : 1.06, 0, .3, yaw)
          if (!upgraded) put(0xd9a96f, x + Math.sin(yaw) * .44, height - .1, z + Math.cos(yaw) * .44, .12, .13, .24, 0, .3, yaw)
        } else if (type === 2 || type === 4) {
          put(type === 2 ? 0x9bf4ff : color, x, height, z, .40, .40, .40, t * 5, .2, yaw, 'rock')
          put(type === 2 ? 0xe7fbff : 0xe5f8ba, x, height + .15, z, .15, .27, .15, t * 4)
        } else if (type === 6) {
          put(color, x, height, z, .52, .31, .52, t * 4, .2, yaw, 'disk')
        }
        if (upgraded && type !== 3 && type !== 5) {
          const trail = Math.min(.38, t)
          const length = Math.hypot(dx, dz) * trail
          put(color, x - dx * trail * .5, height, z - dz * trail * .5, .1, .1, length + .04, 0, 0, yaw)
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
      put(p.color, p.x, p.height, p.z, r, r, 1, 0, -Math.PI / 2, 0, 'ring')
      if (p.merge) {
        put(0xffffaf, p.x, .52, p.z, r * .93, r * .93, 1, 0, -Math.PI / 2, 0, 'ring')
        put(p.color, p.x, .56, p.z, r * .66, r * .66, 1, 0, -Math.PI / 2, 0, 'ring')
      }
    }
    moving.flush()
    renderer.render(scene, camera)
    drawShop(game, time, lanes)
  }
  function reset() {
    particles.length = pulses.length = 0
    transfers.length = recruits.length = deaths.length = 0
    laneAdvances.fill(-Infinity)
    visualTime = nextLanding = 0
    effectSeed = 14392
    leaps.clear()
    activeMines.clear()
  }
  return { resize, draw, impact, project, slotAt, reset }
}
