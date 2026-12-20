// Waves are packets rather than a steady stream: players have time to exploit
// each formation and queue recruits before the next front arrives.
const g = 'grunt', r = 'runner', b = 'brute', s = 'shield', p = 'splitter', h = 'healer'

function wave(preview, count, hp, speed, gap, pack, fronts, roster, reward, options = {}) {
  return { preview, count, hp, speed, gap, pack, fronts, roster, reward, ...options }
}

export const bases = [
  {
    name: 'Sprout Outpost', theme: 'meadow', tip: 'Recruit a Shooter and wait for it to board. Matching warriors merge at the front station; add Ice after wave one.',
    waves: [
      wave('First training squad', 12, 18, .38, 2.8, 3, 1, [g], 6, { formation: 'fixed' }),
      wave('Swift scouts and grunts', 24, 23, .48, 2.6, 4, 1, [g, g, g, r], 6),
      wave('Two fronts, tough bodies', 36, 28, .53, 2.6, 6, 2, [g, r, g, g, b, g], 5),
      wave('Packed enemy squads', 48, 35, .58, 2.5, 8, 2, [g, r, g, b, g, g, r, g], 5),
      wave('Captain Thistle and escorts', 60, 42, .62, 2.5, 10, 2, [g, r, b, g, g], 5, { boss: 'Captain Thistle', bossHP: 310 })
    ]
  },
  {
    name: 'Rumble Quarry', theme: 'quarry', tip: 'Bruiser slams are strongest against clusters. Ancient tunnel mouths alternate attacks from opposite sides.',
    waves: [
      wave('Opposite tunnel mouths', 60, 35, .62, 3.8, 6, 1, [g, g, r, g, b, g], 4, { formation: 'alternate' }),
      wave('Tight armored squads', 77, 47, .66, 3.8, 7, 1, [g, b, g, s, g, r, g], 4, { formation: 'alternate' }),
      wave('Split-pincer formations', 88, 55, .70, 3.8, 8, 2, [g, s, r, b, g, g], 4),
      wave('Rush down the quarry slope', 108, 65, .74, 3.9, 9, 2, [r, r, g, b, s, g], 4, { terrain: 'downhill' }),
      wave('Mallet Maw and bodyguards', 120, 82, .78, 4.0, 10, 2, [g, b, s, r, g, s], 4, { boss: 'Mallet Maw', bossHP: 1250 })
    ]
  },
  {
    name: 'Shiver Ridge', theme: 'frost', tip: 'Use Sniper to pierce the columns. Enemies slide faster on the icy outer approach.',
    waves: [
      wave('Scouts on icy lanes', 60, 47, .67, 1.9, 3, 2, [g, r, g, r, b, g], 4, { formation: 'lanes', terrain: 'ice' }),
      wave('Long shield columns', 80, 58, .70, 2.0, 4, 2, [s, g, r, s, g, b], 4, { formation: 'lanes' }),
      wave('Three flanks, sprinting scouts', 90, 68, .75, 2.1, 5, 3, [g, r, r, g, b, s], 4, { terrain: 'ice' }),
      wave('Healers hide behind guards', 100, 83, .78, 2.0, 5, 2, [g, s, b, g, h, r], 4, { formation: 'lanes' }),
      wave('King Coldfang and shield guard', 120, 97, .81, 2.1, 6, 3, [g, r, s, b, h], 4, { boss: 'King Coldfang', bossHP: 1900, terrain: 'ice' })
    ]
  },
  {
    name: 'Gloop Gulch', theme: 'swamp', tip: 'Poison cuts through the recovering mob. Stomp the splitters and their offspring before the gate.',
    waves: [
      wave('Rotating bog trails', 70, 58, .73, 4.1, 7, 2, [g, g, r, p, b], 4, { formation: 'sweep', terrain: 'mire' }),
      wave('Runners and splitters', 90, 72, .78, 4.1, 9, 2, [r, p, g, r, p, b], 4, { formation: 'sweep' }),
      wave('Healing convoys', 100, 82, .81, 4.1, 10, 2, [s, g, h, r, g, p], 4, { formation: 'lanes' }),
      wave('Three swamp routes', 110, 102, .85, 4.1, 11, 3, [p, b, h, g, r, s], 4, { terrain: 'mire' }),
      wave('Queen Gloop with budding blobs', 130, 120, .88, 4.0, 13, 3, [g, p, r, s, h, b], 4, { boss: 'Queen Gloop', bossHP: 5000 })
    ]
  },
  {
    name: 'Thunder Crags', theme: 'storm', tip: 'Lightning hops through close groups. Storm gusts drive enemies inward in pulses.',
    waves: [
      wave('Clumped storm scouts', 80, 70, .79, 4.2, 8, 2, [g, r, g, b, p], 4, { terrain: 'gusts' }),
      wave('Alternating shield trains', 100, 88, .83, 4.2, 10, 1, [g, s, r, b, s, h], 4, { formation: 'alternate', terrain: 'gusts' }),
      wave('Dense lightning targets', 120, 102, .87, 4.2, 12, 2, [g, g, r, p, s, h], 4),
      wave('Attack from four directions', 132, 122, .91, 4.2, 12, 4, [g, r, b, s, h, p], 4, { terrain: 'gusts' }),
      wave('Thunder Tusk and storm guards', 140, 142, .94, 4.2, 14, 3, [r, b, s, p, h, g], 4, { boss: 'Thunder Tusk', bossHP: 6800 })
    ]
  },
  {
    name: 'Mirage Flats', theme: 'dunes', tip: 'Predictable enemy lanes suit Trapper mines. Runners rush once they cross the outer dunes.',
    waves: [
      wave('Two fast dune lanes', 90, 82, .85, 4.3, 9, 2, [g, r, g, r, b, p], 4, { formation: 'lanes', terrain: 'downhill' }),
      wave('False flank and rear attack', 110, 100, .89, 4.3, 11, 1, [g, r, s, p, b, h], 4, { formation: 'alternate' }),
      wave('Deep columns of shields', 120, 120, .92, 4.3, 12, 2, [s, b, r, h, g, p], 4, { formation: 'lanes', terrain: 'downhill' }),
      wave('Spiral rush around the fort', 140, 142, .97, 4.3, 14, 3, [r, g, p, s, r, h], 4, { formation: 'sweep', terrain: 'downhill' }),
      wave('The Glass Burrower', 150, 166, 1, 4.3, 15, 3, [r, s, p, h, b, g], 4, { boss: 'Glass Burrower', bossHP: 9000 })
    ]
  },
  {
    name: 'Ember Crucible', theme: 'ember', tip: 'Link powerful warriors with Commander. Fast fire fronts reward unusual combinations and merges.',
    waves: [
      wave('Fire scouts build into a crossfire', 110, 75, .76, 2.2, 5, 2, [g, r, g, s, g, b, p], 4, { terrain: 'heat', ramp: true }),
      wave('Fast escorts, heavy cores', 120, 115, .95, 4.4, 12, 2, [r, b, r, s, h, b, g], 4, { terrain: 'heat' }),
      wave('Rush of regenerating mobs', 132, 140, 1, 4.4, 12, 3, [h, g, p, r, s, b], 4, { formation: 'sweep' }),
      wave('Hungry splitters on four fronts', 150, 166, 1.04, 4.4, 15, 4, [p, g, r, p, s, h, b], 4, { terrain: 'heat' }),
      wave('Furno and his furnace mob', 160, 190, 1.07, 4.4, 16, 4, [r, b, s, p, h, g], 4, { boss: 'Furno', bossHP: 11500, terrain: 'heat' })
    ]
  },
  {
    name: 'Eclipse Citadel', theme: 'eclipse', tip: 'Every threat returns. Merge toward breakthroughs and keep the pressure high to trigger Overdrive.',
    waves: [
      wave('Old enemies and eclipse scouts', 120, 83, .78, 2.2, 6, 2, [g, g, r, g, s, b, p, h], 4, { formation: 'sweep', ramp: true }),
      wave('Pincer of shield champions', 130, 132, 1, 4.4, 13, 2, [s, r, b, s, p, h, g], 4, { formation: 'lanes', terrain: 'gusts' }),
      wave('Every route under attack', 150, 158, 1.05, 4.4, 15, 4, [g, r, b, s, p, h], 4),
      wave('Champion squads encircle the gate', 165, 184, 1.09, 4.4, 15, 3, [h, s, p, b, r, g], 4, { formation: 'sweep', terrain: 'gusts' }),
      wave('The Eclipse Behemoth', 180, 218, 1.12, 4.4, 18, 4, [g, r, s, b, h, p], 4, { boss: 'Eclipse Behemoth', bossHP: 14800, terrain: 'heat' })
    ]
  }
]

export const maxEnemies = 110
const TAU = Math.PI * 2
const enemyTypes = {
  grunt:    { health: 1, speed: 1, size: .77, color: 0xf31323, damage: 1, reward: 1, armor: 0 },
  runner:   { health: .64, speed: 1.42, size: .57, color: 0xff7426, damage: 1, reward: 1, armor: 0 },
  brute:    { health: 2.2, speed: .68, size: 1.13, color: 0xb51d3a, damage: 4, reward: 1.7, armor: .06 },
  shield:   { health: 1.3, speed: .82, size: .88, color: 0x637bba, damage: 2, reward: 1.45, armor: .25 },
  splitter: { health: 1.05, speed: .94, size: .92, color: 0x96a83f, damage: 2, reward: 1.25, armor: 0 },
  healer:   { health: .8, speed: .83, size: .83, color: 0xd951c5, damage: 1, reward: 1.6, armor: 0 },
  boss:     { health: 10, speed: .58, size: 2.05, color: 0xb40026, damage: 18, reward: 10, armor: .08 }
}

function enemy(wave, kind, angle, dist, veteran = true) {
  const type = enemyTypes[kind]
  // The weakest returning grunts remain recognizable in later battles.
  const returning = kind === g && !veteran
  const total = kind === 'boss' ? wave.bossHP : Math.round((returning ? 24 : wave.hp) * type.health)
  return {
    kind, x: Math.cos(angle) * dist, z: Math.sin(angle) * dist, dist, angle,
    hp: total, total, size: type.size, color: type.color,
    speed: (returning ? .5 : wave.speed) * type.speed, damage: type.damage,
    reward: Math.round(wave.reward * type.reward), armor: type.armor,
    age: 0, slow: 0, slowFactor: .4, freeze: 0, poison: 0, hit: 0,
    attack: .32, heal: .9, terrain: wave.terrain,
    ...(kind === 'boss' ? { name: wave.boss } : {})
  }
}

function spawnPack(game, wave) {
  const packet = Math.floor(game.spawned / wave.pack)
  let side = Math.random() * TAU
  if (wave.formation === 'fixed') {
    const unit = game.slots.findIndex(Boolean)
    side = game.angle + Math.max(0, unit) * TAU / game.slots.length
  } else if (wave.formation === 'alternate') {
    side = (packet % 2) * Math.PI
  } else if (wave.formation === 'lanes') {
    side = Math.PI / 3
  } else if (wave.formation === 'sweep') {
    side = packet * .62
  }
  const count = Math.min(wave.pack, wave.count - game.spawned, maxEnemies - game.enemies.length)
  for (let i = 0; i < count; i++) {
    const index = game.spawned++
    const boss = wave.boss && game.spawned === wave.count
    const kind = boss ? 'boss' : wave.roster[index % wave.roster.length]
    const rank = Math.floor(i / wave.fronts)
    const angle = side + (i % wave.fronts) * TAU / wave.fronts + rank * (wave.formation === 'lanes' ? .025 : .15)
    const dist = 8.77 + (rank % 4) * .31 + Math.random() * .16
    const foe = enemy(wave, kind, angle, dist, game.base === 1 || index % 5 !== 0)
    if (wave.ramp && index < 35) {
      const strength = .4 + .6 * index / 35
      foe.hp = foe.total = Math.max(12, Math.round(foe.total * strength))
      foe.speed *= .7 + .3 * index / 35
    }
    game.enemies.push(foe)
  }
}

export function onDefeat(game, foe) {
  if (foe.kind !== p) return
  for (const offset of [-.09, .09]) {
    if (game.enemies.length >= maxEnemies) break
    const angle = foe.angle + offset
    const dist = Math.max(2, foe.dist + .16)
    const total = Math.max(6, Math.round(foe.total * .28))
    game.enemies.push({
      ...foe, kind: g, x: Math.cos(angle) * dist, z: Math.sin(angle) * dist, angle, dist,
      hp: total, total, size: .43, speed: foe.speed * 1.25, damage: 1, reward: 2,
      armor: 0, slow: 0, slowFactor: .4, freeze: 0, poison: 0, hit: 0, age: 0, attack: .65,
      chill: 0, poisonTick: 0, poisonDps: 0, lastType: undefined, repelled: false
    })
  }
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
    if (other === healer || other.hp <= 0 || other.hp >= other.total) continue
    if ((other.x - healer.x) ** 2 + (other.z - healer.z) ** 2 <= 2.25) {
      other.hp = Math.min(other.total, other.hp + healer.total * .12)
    }
  }
}

export function advanceWave(game, dt, effects = () => {}) {
  const wave = bases[game.base - 1].waves[game.wave - 1]
  game.cooldown -= dt
  if (game.cooldown <= 0 && game.spawned < wave.count && game.enemies.length < maxEnemies) {
    spawnPack(game, wave)
    game.cooldown = Math.max(0, game.cooldown + wave.gap)
  }
  for (const foe of game.enemies) {
    if (foe.hp <= 0) continue
    foe.age += dt
    const stop = 1.32 + foe.size * .28
    const slow = foe.freeze > 0 ? 0 : foe.slow > 0 ? foe.slowFactor : 1
    const speed = terrainSpeed(foe) * (foe.kind === r && foe.age % 3 < .65 ? 1.35 : 1)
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
        if (!game.hp) {
          game.phase = 'lost'
          return
        }
      }
    }
  }
}




