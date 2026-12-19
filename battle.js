export const TAU = Math.PI * 2
export const radius = 4.65
export const price = 20
export const maxLevel = 5
export const classes = [
  { name: 'Spear', color: '#ffcd20', dark: '#b57207', rate: .48, damage: 10, range: 6.75 },
  { name: 'Rock', color: '#b465ff', dark: '#6934ba', rate: 1.1, damage: 14, range: 6.15 },
  { name: 'Frost', color: '#13d6ee', dark: '#007db6', rate: .78, damage: 10, range: 6.45 }
]
export const slowDuration = 1.8
export const slowedSpeed = .4
export const splashDamageMultiplier = .8
export function attackDamage(unit) {
  return classes[unit.type].damage * 2.2 ** (unit.level - 1)
}
export function attackInterval(unit) {
  return classes[unit.type].rate / (1 + (unit.level - 1) * .12)
}
export function volleyTargets(unit) {
  return unit.level === 1 ? 1 : unit.level + 1
}
export function mergeDamage(unit) {
  return 45 * unit.level
}
const waves = [
  { count: 15, hp: 26, speed: .4, gap: 3.25, pack: 3 },
  { count: 30, hp: 34, speed: .48, gap: 3.1, pack: 5 },
  { count: 48, hp: 46, speed: .55, gap: 2.95, pack: 8 },
  { count: 72, hp: 68, speed: .62, gap: 2.8, pack: 12 },
  { count: 108, hp: 110, speed: .69, gap: 2.65, pack: 18 }
]
export const maxEnemies = Math.max(...waves.map(wave => wave.count))
export const totalWaves = waves.length
export function slotPosition(game, index) {
  const angle = game.angle + index * TAU / game.slots.length
  return { x: radius * Math.cos(angle), z: radius * Math.sin(angle), angle }
}
function hero(type, level = 1) {
  return { type, level, reload: .1, aim: null, kick: 0 }
}
export function newGame() {
  return {
    phase: 'prep', wave: 0, hp: 100, coins: 60, kills: 0, slots: Array(12).fill(null),
    offers: [0], enemies: [], angle: 0, direction: 1, spawned: 0, cooldown: 0
  }
}
export function startWave(game) {
  if (game.phase !== 'prep' || !game.slots.some(Boolean)) return
  game.wave++
  game.spawned = 0
  game.cooldown = 0
  game.phase = 'battle'
}
export function match(a, b) {
  return a && b && a.type === b.type && a.level === b.level && a.level < maxLevel
}
export function move(game, from, to, effects = () => {}) {
  const { slots } = game
  if (from === to || !slots[from] || !(to in slots)) return
  if (match(slots[from], slots[to])) {
    const unit = hero(slots[to].type, slots[to].level + 1)
    slots[to] = unit
    slots[from] = null
    const pos = slotPosition(game, to)
    for (const foe of game.enemies) {
      if (distanceSq(pos, foe) <= reach(unit) ** 2) {
        hit(game, foe, mergeDamage(unit), unit.type, effects)
      }
    }
    game.enemies = game.enemies.filter(foe => foe.hp > 0)
    effects('merge', pos, unit)
    return 'merge'
  }
  const other = slots[to]
  slots[to] = slots[from]
  slots[from] = other
  return 'move'
}
export function sellValue(unit) {
  return price / 2 * 2 ** (unit.level - 1)
}
export function sell(game, index) {
  const unit = game.slots[index]
  if (!unit || game.slots.filter(Boolean).length < 2) return
  game.coins += sellValue(unit)
  game.slots[index] = null
}
export function buy(game, card, target) {
  const { slots, offers } = game
  if (game.coins < price || !Number.isInteger(card) || !(card in offers)) return -1
  if (!Number.isInteger(target) || !(target in slots) || slots[target]) return -1
  game.coins -= price
  slots[target] = hero(offers[card])
  offers[card] = Math.floor(Math.random() * offers.length)
  return target
}
function spawn(game, wave) {
  const firstPack = game.wave === 1 && game.spawned === 0
  const side = firstPack ? slotPosition(game, game.slots.findIndex(Boolean)).angle : Math.random() * TAU
  const fronts = Math.ceil(wave.pack / 14)
  for (let i = 0; i < wave.pack && game.spawned < wave.count; i++) {
    game.spawned++
    const boss = game.wave === totalWaves && game.spawned === wave.count
    const brute = game.wave > 1 && game.spawned % 9 === 0
    const runner = game.spawned % 4 === 0
    const hp = boss ? 730 : wave.hp * (brute ? 2.2 : runner ? .7 : 1)
    const rank = Math.floor(i / fronts)
    const angle = side + i % fronts * TAU / fronts + rank * (game.wave < 3 ? .21 : .155)
    const dist = 8.77 + (rank % 3) * .31 + Math.random() * .18
    game.enemies.push({
      x: Math.cos(angle) * dist, z: Math.sin(angle) * dist, dist, angle,
      hp, total: hp, size: boss ? 2.4 : brute ? 1.04 : runner ? .57 : .77,
      speed: wave.speed * (boss ? .56 : brute ? .75 : runner ? 1.48 : 1),
      color: boss ? 0xb40026 : brute ? 0xc3102b : runner ? 0xff3d0c : 0xf31323,
      slow: 0, hit: 0, attack: .32, damage: boss ? 18 : brute ? 4 : 1
    })
  }
}
function distanceSq(a, b) {
  return (a.x - b.x) ** 2 + (a.z - b.z) ** 2
}
export function reach(unit) {
  return (classes[unit.type].range + unit.level * .24) * 1.25
}
export function splash(unit) {
  if (unit.type === 1) return unit.level === 1 ? 1.33 : 1.92 + .28 * unit.level
  if (unit.type === 2 && unit.level >= 2) return 1.29 + .32 * unit.level
  return 0
}
function sector(foe) {
  return Math.floor(foe.x / 2.2) + 32 * Math.floor(foe.z / 2.2)
}
function pickTarget(game, unit, pos, exclude) {
  const range = reach(unit)
  // Approximate crowd density in one scan, even when hundreds reach the gate.
  let density
  if (unit.type === 1) {
    density = new Map()
    for (const foe of game.enemies) {
      if (foe.hp <= 0) continue
      const cell = sector(foe)
      density.set(cell, (density.get(cell) || 0) + 1)
    }
  }
  let best = Infinity
  let choice = null
  for (const foe of game.enemies) {
    if (foe.hp <= 0 || exclude?.has(foe) || distanceSq(pos, foe) > range * range) continue
    let score = foe.dist
    if (unit.type === 1) {
      score -= density.get(sector(foe)) * 1.1
    } else if (unit.type === 2) {
      score += foe.slow * 5 - foe.speed * 3
    }
    if (score < best) {
      best = score
      choice = foe
    }
  }
  return choice
}
function hit(game, foe, damage, type, effects) {
  foe.hp -= damage
  if (type === 2) foe.slow = slowDuration
  foe.hit = .12
  effects('hit', foe, damage)
  if (foe.hp <= 0) {
    game.kills++
    game.coins += 4
    effects('kill', foe)
  }
}
function fire(game, unit, pos, target, effects) {
  const damage = attackDamage(unit)
  unit.reload = attackInterval(unit)
  unit.aim = Math.atan2(target.x - pos.x, target.z - pos.z)
  unit.kick = 1
  effects('shot', pos, unit, target)
  hit(game, target, damage, unit.type, effects)
  if (unit.type === 0) {
    if (unit.level === 1) return
    const volley = new Set([target])
    for (let i = 1; i < volleyTargets(unit); i++) {
      const next = pickTarget(game, unit, pos, volley)
      if (!next) break
      volley.add(next)
      effects('shot', pos, unit, next)
      hit(game, next, damage, unit.type, effects)
    }
    return
  }
  const area = splash(unit)
  if (!area) return
  for (const foe of game.enemies) {
    if (foe === target || foe.hp <= 0 || distanceSq(target, foe) > area ** 2) continue
    hit(game, foe, damage * splashDamageMultiplier, unit.type, effects)
  }
}
export function tick(game, dt, effects) {
  if (game.wave === 0 || game.phase === 'won' || game.phase === 'lost') return
  game.angle = (game.angle + game.direction * dt * (game.phase === 'prep' ? .19 : .46)) % TAU
  if (game.phase === 'prep') return
  const wave = waves[game.wave - 1]
  game.cooldown -= dt
  if (game.cooldown <= 0 && game.spawned < wave.count) {
    spawn(game, wave)
    game.cooldown += wave.gap
  }
  for (const foe of game.enemies) {
    foe.hit = Math.max(0, foe.hit - dt)
    foe.slow = Math.max(0, foe.slow - dt)
    const stop = 1.32 + foe.size * .28
    foe.dist = Math.max(stop, foe.dist - dt * foe.speed * (foe.slow ? slowedSpeed : 1))
    foe.x = Math.cos(foe.angle) * foe.dist
    foe.z = Math.sin(foe.angle) * foe.dist
    if (foe.dist === stop) {
      foe.attack -= dt
      if (foe.attack <= 0) {
        foe.attack += 1.15
        game.hp = Math.max(0, game.hp - foe.damage)
        effects('hurt', foe)
        if (!game.hp) {
          game.phase = 'lost'
          return
        }
      }
    }
  }
  game.slots.forEach((unit, i) => {
    if (!unit) return
    unit.reload -= dt
    unit.kick = Math.max(0, unit.kick - dt * 5)
    if (unit.reload > 0) return
    const pos = slotPosition(game, i)
    const target = pickTarget(game, unit, pos)
    if (target) fire(game, unit, pos, target, effects)
    else unit.aim = null
  })
  game.enemies = game.enemies.filter(foe => foe.hp > 0)
  if (game.spawned === wave.count && !game.enemies.length) {
    game.phase = game.wave === totalWaves ? 'won' : 'prep'
    if (game.wave < classes.length) game.offers.push(game.wave)
    for (const unit of game.slots) {
      if (unit) {
        unit.aim = null
        unit.kick = 0
      }
    }
  }
}
