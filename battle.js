import { bases, advanceWave, onDefeat, maxEnemies } from './levels.js'

export { maxEnemies }
export const TAU = Math.PI * 2
export const radius = 4.65
export const price = 20
export const queueLimit = 3
export const maxLevel = 7
export const totalWaves = 5
export const classes = [
  { name: 'Shooter', color: '#ffcd20', dark: '#b57207', rate: .48, damage: 10, range: 8.74 },
  { name: 'Bruiser', color: '#b465ff', dark: '#6934ba', rate: 1.15, damage: 24, range: 3.5 },
  { name: 'Ice', color: '#13d6ee', dark: '#007db6', rate: .78, damage: 10, range: 8.36 },
  { name: 'Sniper', color: '#fd7762', dark: '#a6392c', rate: 1.45, damage: 38, range: 11.4 },
  { name: 'Poison', color: '#a1e352', dark: '#467425', rate: .86, damage: 6, range: 8.2 },
  { name: 'Lightning', color: '#78a3ff', dark: '#435fba', rate: .98, damage: 14, range: 8.2 },
  { name: 'Trapper', color: '#ff963e', dark: '#a35120', rate: 1.35, damage: 26, range: 8.1 },
  { name: 'Commander', color: '#ffd9a1', dark: '#8f6936', rate: Infinity, damage: 0, range: 0 }
]
export const slowDuration = 1.8
export const slowedSpeed = .75
export const splashDamageMultiplier = .8
export const criticalChance = .1
export const criticalMultiplier = 2
const damageGrowth = 1.36
const shooterPatterns = [[1, 1], [1, 2], [3, 1], [1, 5], [3, 2], [1, 10], [3, 5]]
const shooterIntervals = [.48, .75, .65, 1.1, .8, 1.45, 1.28]
const coneHalfAngle = Math.PI / 7
const overdriveDuration = 8
const overdriveDamage = .25
const overdriveSpeed = .45
const station = { x: 0, z: radius, angle: Math.PI / 2 }
const maxSpinSpeed = 7
const extremeSpeed = 3.5
const normalSpeed = game => game.phase === 'prep' ? .85 : .46
const clampSpeed = speed => Math.max(-maxSpinSpeed, Math.min(maxSpinSpeed, speed))
const wrap = angle => ((angle % TAU) + TAU) % TAU
const noEffects = () => {}
const levelBand = level => Math.floor((level - 1) / 2)
const shown = n => String(Math.round(n * 100) / 100)

function speedMultiplier(unit) {
  return (1 + (unit.commanderBuff || 0)) * (1 + (unit.overdrive ? overdriveSpeed : 0))
}
export function attackDamage(unit) {
  return classes[unit.type].damage * damageGrowth ** (unit.level - 1) *
    (1 + (unit.damageBonus || 0)) * (1 + (unit.commanderBuff || 0)) * (1 + (unit.overdrive ? overdriveDamage : 0))
}
export function damageRange(unit) {
  const damage = attackDamage(unit)
  return [Math.round(damage * .8), Math.round(damage * 1.2)]
}
export function rollDamage(unit, random = Math.random) {
  const [min, max] = damageRange(unit)
  const rolled = min + Math.floor(random() * (max - min + 1))
  const critical = random() < criticalChance
  return { damage: rolled * (critical ? criticalMultiplier : 1), critical }
}
export function attackInterval(unit) {
  const interval = unit.type === 0 ? shooterIntervals[unit.level - 1] :
    classes[unit.type].rate / (1 + (unit.level - 1) * .045)
  return interval / speedMultiplier(unit)
}
export function volleyTargets(unit) {
  return shooterPatterns[unit.level - 1][0]
}
export function mergeDamage(unit) {
  return 45 * unit.level
}
function commanderNeighbors(unit) {
  return 1 + levelBand(unit.level)
}
function commanderBoost(unit) {
  return .16 + .045 * (unit.level - 1) + .035 * levelBand(unit.level)
}
export function reach(unit) {
  if (unit.type === 7) return 2 * radius * Math.sin(commanderNeighbors(unit) * Math.PI / 12)
  return classes[unit.type].range + (unit.level - 1) * (unit.type === 1 ? .35 : .3)
}
function iceChill(unit) {
  return [.25, .28, .34, .38, .5, .55, .65][unit.level - 1]
}
function iceFreeze(unit) {
  return .9 + .35 * levelBand(unit.level)
}
function poisonDuration(unit) {
  return [2.5, 2.75, 3, 3.25, 4.5, 4.75, 5.5][unit.level - 1]
}
function poisonDps(unit) {
  return attackDamage(unit) * (.85 + .15 * levelBand(unit.level))
}
function chainCount(unit) {
  return [2, 3, 4, 5, 6, 7, 9][unit.level - 1]
}
function chainReach(unit) {
  return 2.7 + .25 * (unit.level - 1)
}
function sniperWidth(unit) {
  return .24 + .12 * levelBand(unit.level)
}
function knockback(unit) {
  return .35 + .17 * (unit.level - 1) + .18 * levelBand(unit.level)
}
function mineTrigger(unit) {
  return .7 + .16 * levelBand(unit.level)
}
export function splash(unit) {
  if (unit.type === 1) return reach(unit)
  if (unit.type === 2 && unit.level >= 3) return 1.55 + .3 * (unit.level - 3)
  if (unit.type === 4 && unit.level >= 3) return 1.3 + .32 * (unit.level - 3)
  if (unit.type === 6) return 1.55 + .2 * (unit.level - 1) + .18 * levelBand(unit.level)
  return 0
}
export function abilityText(unit) {
  const { type, level } = unit
  const band = levelBand(level)
  const next = [3, 5, 7].find(milestone => milestone > level)
  const milestone = [
    ['3-way cone', 'double cone burst', 'five-shot cone barrage'],
    ['slam knockback', 'stronger slam shockwave', 'heavy slam and wide shockwave'],
    ['area chill', 'freeze in two hits', 'wide, lasting freeze'],
    ['wider piercing line', 'wider line and heavier knockback', 'widest line and strongest knockback'],
    ['poison cloud', 'longer stronger poison', 'wide potent cloud'],
    ['4-target chain', '6-target chain', '9-target chain'],
    ['larger mine blast', 'wider blast and trigger', 'huge mine blast'],
    ['buff 2 slots each way', 'buff 3 slots each way', 'buff 4 slots each way']
  ]
  let ability
  if (type === 0) {
    const [directions, shots] = shooterPatterns[level - 1]
    ability = directions === 1 ? `${shots}-shot focused burst; retargets on defeat.` :
      `3-way cone (${shown(coneHalfAngle * 360 / Math.PI)}°); ${shots} shot${shots === 1 ? '' : 's'} per direction.`
  } else if (type === 1) {
    ability = `360° slam centered on warrior; nearby enemies take ${shown(splashDamageMultiplier * 100)}% damage.`
    if (level >= 3) ability += ` Knocks enemies back ${shown(.24 * band)}.`
    if (level >= 5) ability += ` Shockwave extends ${shown(.7 + .3 * band)} beyond slam for 40% damage.`
  } else if (type === 2) {
    ability = `Each hit adds ${shown(iceChill(unit) * 100)}% chill for ${slowDuration}s; freezes for ${shown(iceFreeze(unit))}s at full chill.`
    if (level >= 3) ability += ` Area ${shown(splash(unit))}.`
  } else if (type === 3) {
    ability = `Pierces along the busiest line (width ${shown(sniperWidth(unit) * 2)}); pushes enemies back ${shown(knockback(unit))}.`
  } else if (type === 4) {
    ability = `Poison ${shown(poisonDps(unit))}/s for ${poisonDuration(unit)}s; refreshes without stacking, favors clean targets.`
    if (level >= 3) ability += ` Cloud radius ${shown(splash(unit))}.`
  } else if (type === 5) {
    ability = `Chains to ${chainCount(unit)} enemies; nearest new target within ${shown(chainReach(unit))}, 85% damage per jump.`
  } else if (type === 6) {
    ability = `Predicts movement, places mines; trigger radius ${shown(mineTrigger(unit))}, blast radius ${shown(splash(unit))}.`
  } else {
    ability = `Buffs ${commanderNeighbors(unit)} slot${commanderNeighbors(unit) === 1 ? '' : 's'} each way: +${shown(commanderBoost(unit) * 100)}% damage and fire rate. Overlaps 100/50/25%.`
  }
  return next ? `${ability} Lv ${next}: ${milestone[type][levelBand(next) - 1]}.` : ability
}
export function slotPosition(game, index) {
  const angle = game.angle + index * TAU / game.slots.length
  return { x: radius * Math.cos(angle), z: radius * Math.sin(angle), angle }
}
function hero(game, type, level = 1) {
  return { type, level, reload: .1, aim: null, kick: 0, damageBonus: game.damageBonus,
    commanderBuff: 0, overdrive: false, burstRemaining: 0, burstDelay: 0, burstTarget: null }
}
function updateBonuses(game) {
  const { slots } = game
  const commanders = []
  slots.forEach((unit, index) => {
    if (unit?.type === 7) commanders.push({ unit, index })
  })
  slots.forEach((unit, index) => {
    if (!unit) return
    unit.overdrive = game.overdrive > 0
    const nearby = commanders.filter(commander => {
      const separation = Math.abs(commander.index - index)
      return separation > 0 && Math.min(separation, slots.length - separation) <= commanderNeighbors(commander.unit)
    }).map(commander => commanderBoost(commander.unit)).sort((a, b) => b - a)
    unit.commanderBuff = (nearby[0] || 0) + (nearby[1] || 0) * .5 + (nearby[2] || 0) * .25
  })
}
export function newGame({ base = 1, loadout = [0, 2, 1], bonusCoins = 0, damageBonus = 0, bonusHP = 0 } = {}) {
  const deck = base === 1 ? [0] : [...new Set(loadout.filter(type => Number.isInteger(type) && type in classes))].slice(0, 3)
  if (!deck.some(type => type !== 7)) deck.unshift(0)
  const maxHP = 100 + bonusHP
  return {
    base, phase: 'prep', wave: 0, hp: maxHP, maxHP, coins: 60 + bonusCoins, kills: 0,
    slots: Array(12).fill(null), offers: [...deck], loadout: deck, enemies: [], mines: [], angle: 0,
    direction: 1, queue: [], spinSpeed: .85, draggingBelt: false, spinning: false, spinArmed: true,
    spawned: 0, cooldown: 0, damageBonus, style: 0, overdrive: 0, overdrives: 0,
    merges: 0, peakLevel: 0, damageTaken: 0, inactivity: 0, combo: 0, comboTime: 0
  }
}
export function startWave(game) {
  if (game.phase !== 'prep' || (!game.slots.some(unit => unit && unit.type !== 7) && !game.queue.some(type => type !== 7))) return
  game.wave++
  game.spawned = 0
  game.cooldown = 0
  game.inactivity = 0
  game.phase = 'battle'
  if (!game.draggingBelt && Math.abs(game.spinSpeed) <= .85) game.spinSpeed = game.direction * normalSpeed(game)
  for (const unit of game.slots) {
    if (!unit) continue
    unit.reload = .1
    unit.burstRemaining = 0
    unit.burstDelay = 0
    unit.burstTarget = null
  }
}
export function match(a, b) {
  return a && b && a.type === b.type && a.level === b.level && a.level < maxLevel
}
function distanceSq(a, b) {
  return (a.x - b.x) ** 2 + (a.z - b.z) ** 2
}
function addStyle(game, amount) {
  game.inactivity = 0
  if (game.overdrive > 0) return
  game.style = Math.min(100, game.style + amount)
  if (game.style < 100) return
  game.style = 0
  game.overdrive = overdriveDuration
  game.overdrives++
  updateBonuses(game)
}
function combatStyleGain(game, amount) {
  const scale = game.base === 1 ? 1 : 1 - Math.min(.45, .05 * (game.base - 1) + .035 * (game.wave - 1))
  addStyle(game, amount * scale)
}
function mergeAt(game, target, effects, pos = slotPosition(game, target)) {
  const unit = hero(game, game.slots[target].type, game.slots[target].level + 1)
  game.slots[target] = unit
  game.merges++
  game.peakLevel = Math.max(game.peakLevel, unit.level)
  updateBonuses(game)
  if (game.phase === 'battle') addStyle(game, 12 + unit.level * 2)
  for (let i = 0, count = game.enemies.length; i < count; i++) {
    const foe = game.enemies[i]
    if (distanceSq(pos, foe) <= reach(unit) ** 2) {
      hit(game, foe, mergeDamage(unit), unit.type, effects, false, true)
    }
  }
  game.enemies = game.enemies.filter(foe => foe.hp > 0)
  effects('merge', pos, unit)
}

function canEventuallyBoard(game, type) {
  if (game.slots.some(unit => !unit || match(unit, { type, level: 1 }))) return true
  return game.slots.some((unit, index) => game.slots.some((other, otherIndex) => index !== otherIndex && match(unit, other)))
}
function refundImpossibleHeads(game) {
  while (game.queue.length && !canEventuallyBoard(game, game.queue[0])) {
    game.queue.shift()
    game.coins += price
  }
}
export function canQueue(game, cardIndex) {
  if (game.phase === 'won' || game.phase === 'lost' || game.coins < price || game.queue.length >= queueLimit) return false
  if (!Number.isInteger(cardIndex) || !(cardIndex in game.offers)) return false
  const type = game.offers[cardIndex]
  if (type === 7 && !game.slots.some(unit => unit && unit.type !== 7) && !game.queue.some(queued => queued !== 7)) return false
  return game.queue.length > 0 || canEventuallyBoard(game, type)
}
export function enqueue(game, cardIndex) {
  if (!canQueue(game, cardIndex)) return false
  game.coins -= price
  game.queue.push(game.offers[cardIndex])
  game.offers[cardIndex] = game.loadout[Math.floor(Math.random() * game.loadout.length)]
  return true
}
function boardAndMerge(game, index, effects) {
  refundImpossibleHeads(game)
  const type = game.queue[0]
  const unit = game.slots[index]
  if (type !== undefined && (!unit || match(unit, { type, level: 1 }))) {
    game.queue.shift()
    const arriving = hero(game, type)
    effects('board', station, arriving)
    if (unit) mergeAt(game, index, effects, station)
    else {
      game.slots[index] = arriving
      game.peakLevel = Math.max(game.peakLevel, 1)
      updateBonuses(game)
    }
  }
  while (game.slots[index]) {
    const donor = game.slots.findIndex((other, otherIndex) => otherIndex !== index && match(game.slots[index], other))
    if (donor < 0) break
    effects('link', slotPosition(game, donor), game.slots[donor], station)
    game.slots[donor] = null
    mergeAt(game, index, effects, station)
  }
  refundImpossibleHeads(game)
}
function rotateBelt(game, delta, effects) {
  if (!delta || !Number.isFinite(delta)) return
  const initial = game.angle
  const spacing = TAU / game.slots.length
  const finish = initial + delta
  const direction = Math.sign(delta)
  const quotient = (initial - station.angle) / spacing
  let step = direction > 0 ? Math.floor(quotient + 1e-9) + 1 : Math.ceil(quotient - 1e-9) - 1
  while (direction * (station.angle + step * spacing - finish) <= 1e-9) {
    game.angle = wrap(station.angle + step * spacing)
    const index = ((-step % game.slots.length) + game.slots.length) % game.slots.length
    boardAndMerge(game, index, effects)
    step += direction
  }
  game.angle = wrap(finish)
}

function repelNearby(game, effects) {
  for (let i = 0, count = game.enemies.length; i < count; i++) {
    const foe = game.enemies[i]
    if (foe.hp <= 0 || foe.repelled || Math.abs(foe.dist - radius) > 1.65) continue
    foe.repelled = true
    const previous = { x: foe.x, z: foe.z }
    pushBack(foe, 2.25)
    effects('repel', previous, foe)
    hit(game, foe, 22 + game.base * 2, -1, effects)
  }
  game.enemies = game.enemies.filter(foe => foe.hp > 0)
}
function updateSpin(game, effects) {
  const speed = Math.abs(game.spinSpeed)
  game.spinning = speed >= extremeSpeed
  if (!game.draggingBelt && speed <= normalSpeed(game) + .35) game.spinArmed = true
  if (!game.spinning || !game.spinArmed) return
  game.spinArmed = false
  if (game.phase === 'battle') {
    effects('spin', { x: 0, z: 0 })
    repelNearby(game, effects)
  }
}
export function dragBelt(game, deltaRadians, signedRadiansPerSec, effects = noEffects) {
  if (game.phase !== 'prep' && game.phase !== 'battle') return
  game.draggingBelt = true
  game.spinSpeed = Number.isFinite(signedRadiansPerSec) ? clampSpeed(signedRadiansPerSec) : 0
  game.direction = Math.sign(game.spinSpeed || deltaRadians) || game.direction
  updateSpin(game, effects)
  rotateBelt(game, deltaRadians, effects)
}
export function releaseBelt(game, signedRadiansPerSec, effects = noEffects) {
  if (game.phase !== 'prep' && game.phase !== 'battle') return
  game.draggingBelt = false
  const speed = Number.isFinite(signedRadiansPerSec) ? clampSpeed(signedRadiansPerSec) : 0
  game.direction = Math.sign(speed) || game.direction
  game.spinSpeed = game.direction * Math.max(Math.abs(speed), normalSpeed(game))
  updateSpin(game, effects)
}
export function reverseBelt(game) {
  game.direction *= -1
  game.spinSpeed *= -1
}
export function move(game, from, to, effects = noEffects) {
  const { slots } = game
  if (from === to || !slots[from] || !(to in slots)) return
  if (match(slots[from], slots[to])) {
    slots[from] = null
    mergeAt(game, to, effects)
    return 'merge'
  }
  const other = slots[to]
  slots[to] = slots[from]
  slots[from] = other
  updateBonuses(game)
  return 'move'
}
export function sellValue(unit) {
  return price / 2 * 2 ** (unit.level - 1)
}
export function sell(game, index) {
  const unit = game.slots[index]
  if (!unit || game.slots.filter(Boolean).length < 2) return
  if (unit.type !== 7 && !game.slots.some((other, i) => i !== index && other && other.type !== 7)) return
  game.coins += sellValue(unit)
  game.slots[index] = null
  updateBonuses(game)
}
export function canBuy(game, card, target) {
  const { slots, offers } = game
  if (game.coins < price || !Number.isInteger(card) || !(card in offers)) return false
  if (!Number.isInteger(target) || !(target in slots)) return false
  if (offers[card] === 7 && !slots.some(unit => unit && unit.type !== 7)) {
    if (game.coins < price * 2 || (!slots[target] && slots.filter(unit => !unit).length < 2)) return false
  }
  return !slots[target] || Boolean(match({ type: offers[card], level: 1 }, slots[target]))
}
export function buy(game, card, target, effects = noEffects) {
  const { slots, offers, loadout } = game
  if (!canBuy(game, card, target)) return -1
  game.coins -= price
  if (slots[target]) mergeAt(game, target, effects)
  else {
    slots[target] = hero(game, offers[card])
    game.peakLevel = Math.max(game.peakLevel, 1)
    updateBonuses(game)
  }
  offers[card] = loadout[Math.floor(Math.random() * loadout.length)]
  return target
}

function pickTarget(game, unit, pos) {
  const rangeSq = reach(unit) ** 2
  let best = Infinity
  let choice = null
  for (const foe of game.enemies) {
    if (foe.hp <= 0 || distanceSq(pos, foe) > rangeSq) continue
    let score = foe.dist
    if (unit.type === 2) score += (foe.freeze || 0) * 4 - (foe.chill || 0) * 2 - foe.speed * 2
    if (unit.type === 4 && foe.poison > 0) score += 30
    if (unit.type === 6) {
      const covered = game.mines.some(mine => distanceSq(mine, foe) < 3)
      if (covered) score += 10
    }
    if (score < best) {
      best = score
      choice = foe
    }
  }
  return choice
}
function hit(game, foe, damage, type, effects, critical = false, ignoresArmor = false) {
  if (foe.hp <= 0) return
  const dealt = damage * (ignoresArmor ? 1 : 1 - (foe.armor || 0))
  foe.hp -= dealt
  foe.hit = .12
  effects('hit', foe, dealt, critical)
  if (game.phase === 'battle') {
    const diverse = foe.lastType !== undefined && foe.lastType !== type
    combatStyleGain(game, (diverse ? .65 : 0) + (critical ? .8 : 0))
    foe.lastType = type
  }
  if (foe.hp > 0) return
  game.kills++
  game.coins += foe.reward ?? 4
  if (game.phase === 'battle') {
    game.combo = game.comboTime > 0 ? game.combo + 1 : 1
    game.comboTime = 1.4
    combatStyleGain(game, 2 + Math.min(4, game.combo - 1))
  }
  effects('kill', foe)
  onDefeat(game, foe)
}
function pushBack(foe, distance) {
  if (foe.hp <= 0 || !distance) return
  // Heavier creatures resist displacement but still react to a hit.
  const resistance = foe.kind === 'boss' ? .16 : foe.kind === 'brute' ? .55 : 1
  const angle = foe.angle ?? Math.atan2(foe.z, foe.x)
  foe.dist += distance * resistance
  foe.x = Math.cos(angle) * foe.dist
  foe.z = Math.sin(angle) * foe.dist
}
function chill(foe, unit) {
  if (foe.hp <= 0 || foe.freeze > 0) return
  foe.chill = Math.min(1, (foe.chill || 0) + iceChill(unit))
  if (foe.chill >= 1 - 1e-8) {
    foe.chill = 0
    foe.freeze = iceFreeze(unit)
    foe.slow = foe.freeze
    foe.slowFactor = 0
  } else {
    foe.slow = slowDuration
    foe.slowFactor = Math.max(0, 1 - foe.chill)
  }
}
function poison(foe, unit) {
  if (foe.hp <= 0) return
  if (!(foe.poison > 0)) foe.poisonTick = 0
  foe.poison = Math.max(foe.poison || 0, poisonDuration(unit))
  foe.poisonDps = Math.max(foe.poisonDps || 0, poisonDps(unit))
}
function shot(game, unit, pos, target, effects) {
  const { damage, critical } = rollDamage(unit)
  effects('shot', pos, unit, target)
  hit(game, target, damage, unit.type, effects, critical)
}
function shooterGroup(game, unit, pos, effects) {
  let target = unit.burstTarget
  if (!target || target.hp <= 0 || distanceSq(pos, target) > reach(unit) ** 2) target = pickTarget(game, unit, pos)
  if (!target) {
    unit.burstTarget = null
    unit.aim = null
    return
  }
  unit.burstTarget = target
  unit.aim = Math.atan2(target.x - pos.x, target.z - pos.z)
  unit.kick = 1
  const [directions] = shooterPatterns[unit.level - 1]
  if (directions === 1) {
    shot(game, unit, pos, target, effects)
    return
  }
  // Three sectors of one actual cone. Each side picks one foe, while the central shot tracks the aim.
  const targets = [null, target, null]
  const scores = [Infinity, 0, Infinity]
  for (const foe of game.enemies) {
    if (foe === target || foe.hp <= 0 || distanceSq(pos, foe) > reach(unit) ** 2) continue
    const angle = Math.atan2(foe.x - pos.x, foe.z - pos.z) - unit.aim
    const delta = Math.atan2(Math.sin(angle), Math.cos(angle))
    if (Math.abs(delta) > coneHalfAngle || Math.abs(delta) < coneHalfAngle / 3) continue
    const side = delta < 0 ? 0 : 2
    const score = Math.abs(Math.abs(delta) - coneHalfAngle * .69)
    if (score < scores[side]) {
      targets[side] = foe
      scores[side] = score
    }
  }
  for (const enemy of targets) if (enemy) shot(game, unit, pos, enemy, effects)
}
function updateShooter(game, unit, pos, dt, effects) {
  if (unit.burstRemaining > 0) {
    unit.burstDelay -= dt
    while (unit.burstRemaining > 0 && unit.burstDelay <= 1e-8) {
      shooterGroup(game, unit, pos, effects)
      unit.burstRemaining--
      unit.burstDelay += .1 / speedMultiplier(unit)
    }
    if (unit.burstRemaining > 0) return
    unit.burstTarget = null
  }
  if (unit.reload > 0) return
  const target = pickTarget(game, unit, pos)
  if (!target) {
    unit.aim = null
    return
  }
  unit.reload = attackInterval(unit)
  unit.burstTarget = target
  unit.burstRemaining = shooterPatterns[unit.level - 1][1] - 1
  unit.burstDelay = .1 / speedMultiplier(unit)
  shooterGroup(game, unit, pos, effects)
  if (!unit.burstRemaining) unit.burstTarget = null
}
function slam(game, unit, pos, target, damage, critical, effects) {
  const range = reach(unit)
  const band = levelBand(unit.level)
  const shockwave = unit.level >= 5 ? .7 + .3 * band : 0
  effects('shot', pos, unit, pos)
  for (let i = 0, count = game.enemies.length; i < count; i++) {
    const foe = game.enemies[i]
    const distance = distanceSq(pos, foe)
    if (foe.hp <= 0 || distance > (range + shockwave) ** 2) continue
    const multiplier = distance > range ** 2 ? .4 : foe === target ? 1 : splashDamageMultiplier
    hit(game, foe, damage * multiplier, unit.type, effects, critical)
    pushBack(foe, .24 * band)
  }
}
function areaAttack(game, unit, pos, target, damage, critical, effects, applyStatus) {
  effects('shot', pos, unit, target)
  const area = splash(unit)
  for (let i = 0, count = game.enemies.length; i < count; i++) {
    const foe = game.enemies[i]
    if (foe.hp <= 0 || (foe !== target && (!area || distanceSq(target, foe) > area ** 2))) continue
    hit(game, foe, damage * (foe === target ? 1 : splashDamageMultiplier), unit.type, effects, critical)
    applyStatus(foe, unit)
  }
}
function sniperLine(game, unit, pos, target, damage, critical, effects) {
  const width = sniperWidth(unit)
  const range = reach(unit)
  const foes = game.enemies.filter(foe => foe.hp > 0 && distanceSq(pos, foe) <= range ** 2)
  let best = [], bestHp = -1, aim = target
  for (const candidate of foes) {
    const dx = candidate.x - pos.x, dz = candidate.z - pos.z
    const length = Math.hypot(dx, dz)
    const vx = length ? dx / length : Math.sin(unit.aim || 0)
    const vz = length ? dz / length : Math.cos(unit.aim || 0)
    const line = []
    let highest = 0
    for (const foe of foes) {
      const x = foe.x - pos.x, z = foe.z - pos.z
      const ahead = x * vx + z * vz
      if (ahead < 0 || Math.abs(x * vz - z * vx) > width + (foe.size || 0) * .12) continue
      line.push({ foe, ahead })
      highest = Math.max(highest, foe.hp)
    }
    if (line.length > best.length || (line.length === best.length && highest > bestHp)) {
      best = line
      bestHp = highest
      aim = candidate
    }
  }
  unit.aim = Math.atan2(aim.x - pos.x, aim.z - pos.z)
  best.sort((a, b) => a.ahead - b.ahead)
  effects('shot', pos, unit, best.at(-1)?.foe || aim)
  best.forEach(({ foe }, index) => {
    hit(game, foe, damage * (index ? .85 : 1), unit.type, effects, critical)
    pushBack(foe, knockback(unit))
  })
}
function lightning(game, unit, pos, target, damage, critical, effects) {
  const visited = new Set()
  const candidates = game.enemies.slice()
  let source = pos
  for (let i = 0; i < chainCount(unit) && target; i++) {
    visited.add(target)
    effects('shot', source, unit, target)
    hit(game, target, damage * .85 ** i, unit.type, effects, critical)
    source = target
    let closest = chainReach(unit) ** 2
    target = null
    for (const next of candidates) {
      if (next.hp <= 0 || visited.has(next)) continue
      const distance = distanceSq(source, next)
      if (distance > closest) continue
      target = next
      closest = distance
    }
  }
}
function deployMine(game, unit, pos, target, damage, critical, effects) {
  const movement = target.slow > 0 ? target.slowFactor ?? slowedSpeed : 1
  const predictedDistance = Math.max(1.32 + (target.size || .7) * .28, target.dist - target.speed * movement * 1.1)
  const angle = target.angle ?? Math.atan2(target.z, target.x)
  const mine = { x: Math.cos(angle) * predictedDistance, z: Math.sin(angle) * predictedDistance,
    arm: .3, life: 7, damage, critical, level: unit.level, trigger: mineTrigger(unit), radius: splash(unit) }
  if (game.mines.length >= 48) game.mines.shift()
  game.mines.push(mine)
  effects('shot', pos, unit, mine)
}
function updateMines(game, dt, effects) {
  for (let i = game.mines.length - 1; i >= 0; i--) {
    const mine = game.mines[i]
    mine.arm -= dt
    mine.life -= dt
    if (mine.life <= 0) {
      game.mines.splice(i, 1)
      continue
    }
    if (mine.arm > 0) continue
    const target = game.enemies.find(foe => foe.hp > 0 && distanceSq(mine, foe) <= mine.trigger ** 2)
    if (!target) continue
    game.mines.splice(i, 1)
    for (let j = 0, count = game.enemies.length; j < count; j++) {
      const foe = game.enemies[j]
      if (foe.hp <= 0 || distanceSq(mine, foe) > mine.radius ** 2) continue
      hit(game, foe, mine.damage * (foe === target ? 1 : splashDamageMultiplier), 6, effects, mine.critical)
    }
  }
}
function updateStatus(game, dt, effects) {
  for (let i = 0, count = game.enemies.length; i < count; i++) {
    const foe = game.enemies[i]
    if (foe.hp <= 0) continue
    foe.hit = Math.max(0, (foe.hit || 0) - dt)
    foe.freeze = Math.max(0, (foe.freeze || 0) - dt)
    foe.slow = Math.max(0, (foe.slow || 0) - dt)
    if (!foe.slow) {
      foe.chill = 0
      foe.slowFactor = 1
    }
    if (foe.poison > 0) {
      const elapsed = Math.min(dt, foe.poison)
      foe.poison -= elapsed
      foe.poisonTick = (foe.poisonTick || 0) + elapsed
      if (foe.poisonTick >= .5 - 1e-8 || foe.poison <= 1e-8) {
        hit(game, foe, foe.poisonDps * foe.poisonTick, 4, effects)
        foe.poisonTick = 0
      }
      if (foe.poison <= 1e-8) {
        foe.poison = 0
        foe.poisonDps = 0
      }
    }
  }
  game.enemies = game.enemies.filter(foe => foe.hp > 0)
}
function fire(game, unit, pos, target, effects) {
  const { damage, critical } = rollDamage(unit)
  unit.reload = attackInterval(unit)
  unit.aim = Math.atan2(target.x - pos.x, target.z - pos.z)
  unit.kick = 1
  if (unit.type === 1) slam(game, unit, pos, target, damage, critical, effects)
  else if (unit.type === 2) areaAttack(game, unit, pos, target, damage, critical, effects, chill)
  else if (unit.type === 3) sniperLine(game, unit, pos, target, damage, critical, effects)
  else if (unit.type === 4) areaAttack(game, unit, pos, target, damage, critical, effects, poison)
  else if (unit.type === 5) lightning(game, unit, pos, target, damage, critical, effects)
  else if (unit.type === 6) deployMine(game, unit, pos, target, damage, critical, effects)
}
export function tick(game, dt, effects = noEffects) {
  if (game.phase === 'won' || game.phase === 'lost') return
  refundImpossibleHeads(game)
  if (!game.draggingBelt) {
    const normal = normalSpeed(game)
    const previous = Math.abs(game.spinSpeed)
    const next = Math.max(normal, previous - (maxSpinSpeed - normal) * dt / 2)
    const traveled = Math.max(normal, (previous + next) / 2) * game.direction * dt
    game.spinSpeed = next * game.direction
    rotateBelt(game, traveled, effects)
  }
  updateSpin(game, effects)
  if (game.phase === 'prep') return
  if (game.overdrive > 0) {
    game.overdrive = Math.max(0, game.overdrive - dt)
    if (!game.overdrive) updateBonuses(game)
  }
  game.comboTime = Math.max(0, game.comboTime - dt)
  game.inactivity += dt
  if (game.inactivity > 3.5) game.style = Math.max(0, game.style - dt * 5)
  updateStatus(game, dt, effects)
  advanceWave(game, dt, effects)
  if (game.phase !== 'battle') {
    game.coins += game.queue.length * price
    game.queue.length = 0
    return
  }
  updateMines(game, dt, effects)
  const attackDt = dt * Math.max(0, Math.min(1, (extremeSpeed - Math.abs(game.spinSpeed)) / (extremeSpeed - normalSpeed(game))))
  game.slots.forEach((unit, i) => {
    if (!unit || unit.type === 7) return
    unit.kick = Math.max(0, unit.kick - dt * 5)
    if (!attackDt) return
    unit.reload -= attackDt
    const pos = slotPosition(game, i)
    if (unit.type === 0) {
      updateShooter(game, unit, pos, attackDt, effects)
      return
    }
    if (unit.reload > 0) return
    const target = pickTarget(game, unit, pos)
    if (target) fire(game, unit, pos, target, effects)
    else unit.aim = null
  })
  game.enemies = game.enemies.filter(foe => foe.hp > 0)
  const wave = bases[game.base - 1].waves[game.wave - 1]
  if (game.spawned >= wave.count && !game.enemies.length) {
    game.phase = game.wave === totalWaves ? 'won' : 'prep'
    if (game.phase === 'won') {
      game.coins += game.queue.length * price
      game.queue.length = 0
    }
    if (game.base === 1 && game.wave === 1) {
      game.loadout.push(2)
      game.offers.push(2)
    }
    game.mines.length = 0
    for (const unit of game.slots) {
      if (!unit) continue
      unit.aim = null
      unit.kick = 0
      unit.burstRemaining = 0
      unit.burstTarget = null
    }
  }
}
