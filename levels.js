// A finite army is visible from the start. Inner ranks charge first; outer
// ranks rush in when the current attackers are thinned, independently of time.
const g = 'grunt', r = 'runner', b = 'brute', s = 'shield', p = 'splitter', h = 'healer'

export const bases = [
  { name: 'Sprout Outpost', theme: 'meadow', tip: 'Tap the Shooter and keep recruiting as the ranks rush in. Match warriors to grow stronger.',
    count: 100, rankGrowth: 2.6, hp: 34, speed: .62, roster: [g, g, g, r, g], rows: 7, layout: 'arc', boss: 'Captain Thistle', bossHP: 1900 },
  { name: 'Rumble Quarry', theme: 'quarry', tip: 'Bruiser slams through packed tunnel troops. Watch both flanks.',
    count: 128, rankGrowth: 3.2, hp: 72, speed: .72, roster: [g, r, g, b, g, s], rows: 7, layout: 'pincer', boss: 'Mallet Maw', bossHP: 4100 },
  { name: 'Shiver Ridge', theme: 'frost', tip: 'Sniper pierces the straight columns. Ice slows incoming packs.',
    count: 142, rankGrowth: 3.2, hp: 98, speed: .76, roster: [g, r, s, g, b, g], rows: 7, layout: 'columns', terrain: 'ice', boss: 'King Coldfang', bossHP: 4100 },
  { name: 'Gloop Gulch', theme: 'swamp', tip: 'Poison keeps pressure on the recovering mob. Wounded green blobs speed up.',
    count: 152, rankGrowth: 2.2, hp: 92, speed: .78, roster: [g, p, g, h, r, b, s], rows: 8, layout: 'clusters', terrain: 'mire', boss: 'Queen Gloop', bossHP: 3400 },
  { name: 'Thunder Crags', theme: 'storm', tip: 'Lightning hops through the tight storm squads. Gusts speed up advancing enemies.',
    count: 166, rankGrowth: 1.95, hp: 112, speed: .81, roster: [g, r, s, p, g, h, b], rows: 8, layout: 'zigzag', terrain: 'gusts', boss: 'Thunder Tusk', bossHP: 3900 },
  { name: 'Mirage Flats', theme: 'dunes', tip: 'Trapper mines suit the split dune routes. Runners rush over the inner sand.',
    count: 176, hp: 121, speed: .84, roster: [g, r, g, s, b, p, h], rows: 8, layout: 'columns', terrain: 'downhill', boss: 'Glass Burrower', bossHP: 4100 },
  { name: 'Ember Crucible', theme: 'ember', tip: 'Link powerful warriors with Commander. Fast fire fronts reward unusual combinations.',
    count: 182, hp: 134, speed: .88, roster: [g, r, b, g, h, p, s], rows: 9, layout: 'pincer', terrain: 'heat', boss: 'Furno', bossHP: 4900 },
  { name: 'Eclipse Citadel', theme: 'eclipse', tip: 'Every threat returns. Merge toward breakthroughs and keep the pressure high to trigger Overdrive.',
    count: 200, hp: 132, speed: .72, roster: [g, r, b, s, g, h, p], rows: 10, layout: 'arc', terrain: 'gusts', boss: 'Eclipse Behemoth', bossHP: 4900 }
]

export const maxEnemies = Math.max(...bases.map(base => base.count))
const TAU = Math.PI * 2
const enemyTypes = {
  grunt:    { health: 1, speed: 1, size: .77, color: 0xf31323, damage: 1, reward: 1, armor: 0 },
  runner:   { health: .64, speed: 1.42, size: .57, color: 0xff7426, damage: 1, reward: 1, armor: 0 },
  brute:    { health: 2.2, speed: .68, size: 1.13, color: 0xb51d3a, damage: 4, reward: 1.7, armor: .06 },
  shield:   { health: 1.3, speed: .82, size: .88, color: 0x637bba, damage: 2, reward: 1.45, armor: .25 },
  splitter: { health: 1.05, speed: .94, size: .92, color: 0x96a83f, damage: 2, reward: 1.25, armor: 0 },
  healer:   { health: .8, speed: .83, size: .83, color: 0xd951c5, damage: 1, reward: 1.6, armor: 0 },
  boss:     { health: 10, speed: .58, size: 2.05, color: 0xb40026, damage: 8, reward: 10, armor: .08 }
}

// +z is the recruiting entrance; all ranks leave that wedge clear.
const arcStart = Math.PI / 2 + .76
const arcWidth = TAU - 1.52
function formationAngle(layout, index, length, row) {
  let t = (index + .5 + (row % 2 ? .24 : -.24)) / length
  if (layout === 'pincer') t = t < .5 ? t * .70 : .65 + (t - .5) * .70
  if (layout === 'clusters') {
    const cluster = Math.floor(t * 3)
    t = cluster / 3 + (t * 3 - cluster) * .235 + .05
  }
  if (layout === 'zigzag') t = .05 + t * .9 + Math.sin(row * Math.PI / 2) * .035
  return arcStart + arcWidth * t
}

function enemy(base, kind, angle, dist, row, veteran, index) {
  const type = enemyTypes[kind]
  // Old grunts return at their original health alongside hardened troops.
  const returning = kind === g && !veteran
  // Reinforcements harden as the army advances; the first line is quick to
  // defeat, so even an initially weak shooter can earn more recruits.
  const growth = base.rankGrowth ?? 1.65
  const strength = .55 + growth * row / (base.rows - 1)
  const hp = kind === 'boss' ? base.bossHP : Math.round((returning ? 26 : base.hp * strength) * type.health)
  return {
    id: index, kind, x: Math.cos(angle) * dist, z: Math.sin(angle) * dist, dist, angle,
    hp, total: hp, size: type.size, color: type.color,
    speed: (returning ? .54 : base.speed) * type.speed * (.86 + .24 * row / (base.rows - 1)), damage: type.damage,
    reward: Math.round(4 * type.reward), armor: type.armor,
    charging: row === 0, group: row,
    age: 0, slow: 0, slowFactor: .4, freeze: 0, poison: 0, hit: 0,
    attack: .32, heal: .9, terrain: base.terrain,
    ...(kind === 'boss' ? { name: base.boss } : {})
  }
}

export function createArmy(baseNumber) {
  const base = bases[baseNumber - 1]
  const army = []
  const perRow = Math.ceil(base.count / base.rows)
  for (let row = 0; row < base.rows; row++) {
    const length = Math.min(perRow, base.count - army.length)
    for (let i = 0; i < length; i++) {
      const index = army.length
      const boss = row === base.rows - 1 && i === Math.floor(length / 2)
      const kind = boss ? 'boss' : row === 0 && i % 4 !== 3 ? g : base.roster[index % base.roster.length]
      const angle = formationAngle(base.layout, i, length, row)
      const dist = 7.1 + 2.72 * row / (base.rows - 1)
      army.push(enemy(base, kind, angle, dist, row, baseNumber === 1 || index % 5 !== 0, index))
    }
  }
  return army
}

function terrainSpeed(foe) {
  switch (foe.terrain) {
    case 'downhill': return foe.dist < 6.1 && foe.dist > 3.4 ? 1.3 : 1
    case 'ice': return foe.dist > 5.2 ? 1.22 : 1
    case 'mire': return foe.dist < 6.4 && foe.dist > 5 ? .72 : 1
    case 'gusts': return foe.age % 4 < 1.1 ? 1.48 : 1
    case 'heat': return foe.dist < 3.8 ? 1.23 : 1
    default: return 1
  }
}

function healNearby(game, healer, dt) {
  healer.heal -= dt
  if (healer.heal > 0) return
  healer.heal += 1.4
  for (const other of game.enemies) {
    if (!other.charging || other === healer || other.hp <= 0 || other.hp >= other.total) continue
    if ((other.x - healer.x) ** 2 + (other.z - healer.z) ** 2 <= 2.25) other.hp = Math.min(other.total, other.hp + healer.total * .12)
  }
}

function releaseNextGroup(army) {
  let charging = 0, nextGroup = Infinity, nextSize = 0
  for (const foe of army) {
    if (foe.hp <= 0) continue
    if (foe.charging) charging++
    else if (foe.group < nextGroup) { nextGroup = foe.group; nextSize = 1 }
    else if (foe.group === nextGroup) nextSize++
  }
  if (charging > Math.max(2, Math.floor(nextSize * .27)) || !nextSize) return
  for (const foe of army) if (foe.group === nextGroup) foe.charging = true
}

export function advanceWave(game, dt, effects = () => {}) {
  releaseNextGroup(game.enemies)
  // The reserve ranks march slowly behind the rushing fronts. A movable inner
  // boundary keeps waiting rows spaced apart as each group leaves the army.
  const frontGroup = game.enemies.reduce((lowest, foe) => foe.charging === false ? Math.min(lowest, foe.group) : lowest, Infinity) - 1
  for (const foe of game.enemies) {
    if (foe.hp <= 0) continue
    if (foe.charging === false) {
      const boundary = 5.8 + .42 * (foe.group - frontGroup)
      foe.dist = Math.max(boundary, foe.dist - dt * .12)
      foe.x = Math.cos(foe.angle) * foe.dist
      foe.z = Math.sin(foe.angle) * foe.dist
      continue
    }
    foe.age += dt
    const stop = 1.32 + foe.size * .28
    const slow = foe.freeze > 0 ? 0 : foe.slow > 0 ? foe.slowFactor : 1
    const surge = foe.kind === r && foe.age % 3 < .65 || foe.kind === p && foe.hp < foe.total / 2
    const speed = terrainSpeed(foe) * (surge ? 1.35 : 1)
    foe.dist = Math.max(stop, foe.dist - dt * foe.speed * slow * speed)
    foe.x = Math.cos(foe.angle) * foe.dist
    foe.z = Math.sin(foe.angle) * foe.dist
    if (foe.kind === h && foe.freeze <= 0) healNearby(game, foe, dt)
    if (foe.dist === stop && foe.freeze <= 0) {
      foe.attack -= dt
      if (foe.attack <= 0) {
        foe.attack += foe.kind === 'boss' ? 1.7 : 1.15
        const damage = Math.min(game.hp, foe.damage)
        game.hp -= damage
        game.damageTaken += damage
        effects('hurt', foe)
        if (!game.hp) { game.phase = 'lost'; return }
      }
    }
  }
}
