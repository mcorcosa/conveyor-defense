import assert from 'node:assert/strict'
import { abilityText, attackDamage, attackInterval, canQueue, classes, dragBelt, enqueue, match, maxLevel, newGame, price, radius, releaseBelt, reverseBelt, startWave, TAU, tick, volleyTargets } from '../battle.js'
import { withSeed } from './battle-campaign.js'

const options = { base: 1, loadout: [0, 2], bonusCoins: 0, damageBonus: 0, bonusHP: 0 }
const shooter = level => ({ type: 0, level })

withSeed(179, () => {
  assert.equal(classes.length, 8)
  assert.equal(maxLevel, 7)
  assert.deepEqual(classes.map(tower => tower.name), ['Shooter', 'Bruiser', 'Ice', 'Sniper', 'Poison', 'Lightning', 'Trapper', 'Commander'])
  for (let level = 1; level < maxLevel; level++) {
    assert.ok(match(shooter(level), shooter(level)), `Lv ${level} can merge to Lv ${level + 1}`)
  }
  assert.ok(!match(shooter(7), shooter(7)), 'Maximum-level merges are forbidden')
  assert.ok(!match(shooter(4), shooter(5)), 'Different levels cannot merge')
  assert.ok(!match(shooter(3), { type: 2, level: 3 }), 'Different classes cannot merge')

  const game = newGame(options)
  const events = []
  const record = (...args) => events.push(args)
  const spacing = TAU / game.slots.length
  const station = Math.PI / 2
  const nearStation = (g, offset = -.01) => { g.angle = station + offset }
  assert.equal(game.wave, 0)
  assert.deepEqual(game.offers, [0])
  startWave(game)
  assert.equal(game.phase, 'prep')
  const before = JSON.stringify(game)
  for (const card of [-1, 99, 1.5]) {
    assert.equal(canQueue(game, card), false)
    assert.equal(enqueue(game, card), false)
  }
  assert.equal(JSON.stringify(game), before)
  assert.equal(enqueue(game, 0), true)
  assert.equal(game.coins, 40)
  assert.equal(game.queue[0], 0)
  assert.equal(game.slots.filter(Boolean).length, 0)
  startWave(game)
  assert.equal(game.phase, 'battle', 'Queued attacker allows immediate launch')
  const prep = newGame(options)
  for (let i = 0; i < 3; i++) assert.equal(enqueue(prep, 0), true)
  assert.equal(enqueue(prep, 0), false)
  assert.equal(prep.coins, 0)
  tick(prep, .7, record)
  assert.equal(prep.queue.length, 2, 'The belt boards before wave zero')
  assert.ok(prep.slots.some(Boolean))
  assert.equal(events.filter(event => event[0] === 'board').length, 1)

  const crossed = newGame({ ...options, bonusCoins: 100 })
  enqueue(crossed, 0)
  nearStation(crossed)
  dragBelt(crossed, .005, 1, record)
  assert.equal(crossed.queue.length, 1)
  dragBelt(crossed, .005, 1, record)
  assert.equal(crossed.queue.length, 0, 'Exact station endpoint boards')
  assert.equal(crossed.slots[0].level, 1)
  enqueue(crossed, 0)
  dragBelt(crossed, 0, 0, record)
  dragBelt(crossed, .001, 1, record)
  assert.equal(crossed.queue.length, 1, 'No phantom crossing from station or held input')
  dragBelt(crossed, -.01, -1, record)
  assert.equal(crossed.queue.length, 0, 'Reverse crossing boards matching passing Lv 1')
  assert.equal(crossed.slots[0].level, 2)
  assert.equal(crossed.merges, 1)
  enqueue(crossed, 0)
  crossed.angle = TAU - .01
  dragBelt(crossed, TAU + spacing, 20, record)
  assert.equal(crossed.queue.length, 0, 'Multiple forward crossings include wrap')
  assert.equal(crossed.spinSpeed, 7)
  enqueue(crossed, 0)
  dragBelt(crossed, -TAU - spacing, -20, record)
  assert.equal(crossed.queue.length, 0, 'Multiple reverse crossings include wrap')
  assert.equal(crossed.spinSpeed, -7)
  const heldAngle = crossed.angle
  tick(crossed, .5, record)
  assert.equal(crossed.angle, heldAngle, 'Held drag does not auto-rotate')
  releaseBelt(crossed, -20, record)
  reverseBelt(crossed)
  assert.equal(crossed.spinSpeed, 7)
  tick(crossed, 2.1, record)
  assert.ok(Math.abs(crossed.spinSpeed) <= .85 + 1e-8, 'Fling settles in roughly two seconds')
  assert.equal(crossed.spinning, false)

  const chain = newGame({ ...options, bonusCoins: 100 })
  chain.slots[0] = shooter(1)
  for (let level = 1; level < 7; level++) chain.slots[level] = shooter(level)
  nearStation(chain)
  const chainEvents = []
  dragBelt(chain, .02, 1, (...args) => chainEvents.push(args))
  assert.equal(chain.slots[0].level, 7)
  assert.equal(chain.slots.filter(Boolean).length, 1)
  assert.equal(chain.merges, 6)
  assert.equal(chainEvents.filter(e => e[0] === 'link').length, 6)
  assert.equal(chainEvents.filter(e => e[0] === 'merge').length, 6)
  assert.ok(chainEvents.filter(e => e[0] === 'merge').every(e => e[1].x === 0 && e[1].z === radius))
  assert.deepEqual(structuredClone(chain), chain)

  const full = newGame({ base: 2, loadout: [0, 1, 2], bonusCoins: 400 })
  full.slots = Array.from({ length: 12 }, (_, i) => ({ type: Math.floor(i / 4), level: 2 + i % 4 }))
  assert.equal(enqueue(full, 0), false, 'Full unmergeable board cannot charge a new head')
  full.slots[0] = shooter(1)
  full.slots[1] = shooter(3)
  full.offers = [0, 1, 2]
  assert.equal(enqueue(full, 0), true)
  assert.equal(enqueue(full, 1), true)
  const paidCoins = full.coins
  nearStation(full)
  dragBelt(full, .02, 1, record)
  assert.equal(full.slots[0].level, 2, 'Full board can merge directly into matching Lv 1')
  assert.equal(full.queue.length, 0, 'Impossible FIFO head is refunded once')
  assert.equal(full.coins, paidCoins + price)
  tick(full, 1, record)
  assert.equal(full.coins, paidCoins + price)
  const support = newGame({ base: 8, loadout: [0, 5, 7] })
  assert.equal(enqueue(support, 2), false, 'Commander cannot be first')
  assert.equal(enqueue(support, 0), true)
  assert.equal(enqueue(support, 2), true, 'Commander can wait behind a paid attacker')
  assert.equal(enqueue(support, 2), true)
  assert.equal(enqueue(support, 2), false, 'Paid queue is capped at three')

  const makeFoe = (kind = 'grunt', hp = 200) => ({ kind, x: radius, z: 0, dist: radius, angle: 0, hp, total: hp,
    speed: 0, size: .7, age: 0, reward: 4, armor: 0, damage: 1, attack: 100, slow: 0, freeze: 0, poison: 0 })
  const combat = newGame(options)
  const spinEvents = []
  const spinRecord = (...args) => spinEvents.push(args)
  enqueue(combat, 0)
  startWave(combat)
  combat.spawned = 12
  combat.queue.length = 0
  const boss = makeFoe('boss')
  const weak = makeFoe('grunt', 1)
  combat.enemies = [boss, weak]
  dragBelt(combat, .1, 7, spinRecord)
  assert.equal(combat.spinning, true)
  assert.equal(combat.kills, 1)
  assert.equal(combat.coins, 44)
  const bossHP = boss.hp
  assert.ok(bossHP < 200 && boss.dist > radius)
  const late = makeFoe()
  combat.enemies.push(late)
  reverseBelt(combat)
  tick(combat, .1, spinRecord)
  assert.equal(late.hp, 200, 'Late targets do not receive a held-spin pulse')
  dragBelt(combat, 0, 0, spinRecord)
  assert.equal(combat.spinning, false, 'Stationary held input is no longer extreme')
  dragBelt(combat, .1, 7, spinRecord)
  assert.equal(late.hp, 200, 'A pause and acceleration within one contact cannot rearm the pulse')
  releaseBelt(combat, 0, spinRecord)
  dragBelt(combat, .1, 7, spinRecord)
  assert.equal(boss.hp, bossHP, 'Each enemy receives at most one repel over its life')
  assert.ok(late.hp < 200, 'A new armed fling repels fresh enemies')
  assert.equal(combat.kills, 1)
  assert.equal(spinEvents.filter(e => e[0] === 'spin').length, 2)
  assert.equal(spinEvents.filter(e => e[0] === 'repel').length, 3)
  const inherited = newGame(options)
  enqueue(inherited, 0)
  dragBelt(inherited, 0, 7, spinRecord)
  startWave(inherited)
  inherited.spawned = 12
  inherited.queue.length = 0
  const safe = makeFoe()
  inherited.enemies = [safe]
  tick(inherited, .1, spinRecord)
  assert.equal(safe.hp, 200, 'Prep spin does not pulse merely because combat starts')
  assert.equal(spinEvents.filter(e => e[0] === 'spin').length, 2)

  const attackCount = speed => {
    const g = newGame(options)
    enqueue(g, 0)
    nearStation(g)
    dragBelt(g, .02, 1)
    releaseBelt(g, 0)
    startWave(g)
    g.spawned = 12
    g.enemies = [{ ...makeFoe('grunt', 1e5), dist: 8, x: 0, z: 8, angle: Math.PI / 2 }]
    let shots = 0
    dragBelt(g, 0, speed)
    for (let frame = 0; frame < 60; frame++) tick(g, .05, event => { if (event === 'shot') shots++ })
    return shots
  }
  const slowShots = attackCount(.46)
  const fastShots = attackCount(2.5)
  assert.ok(slowShots > fastShots && fastShots > 0, 'Attack cadence decreases with belt speed')
  assert.equal(attackCount(7), 0, 'Extreme held spin suppresses attacks')
  assert.equal(attackCount(0), slowShots, 'Stationary held input restores normal attack cadence')
  const milestoneText = [
    { type: 3, next: ['wider piercing line', 'wider line and heavier knockback', 'widest line and strongest knockback'], current: [/width 0\.48/, /width 0\.72/, /width 0\.96/, /width 1\.2/] },
    { type: 4, next: ['poison cloud', 'longer stronger poison', 'wide potent cloud'], current: [/for 2\.5s; refreshes without stacking, favors clean targets/, /for 3s;.*Cloud radius 1\.3/, /for 4\.5s;.*Cloud radius 1\.94/, /for 5\.5s;.*Cloud radius 2\.58/] },
    { type: 5, next: ['4-target chain', '6-target chain', '9-target chain'], current: [/Chains to 2 enemies/, /Chains to 4 enemies/, /Chains to 6 enemies/, /Chains to 9 enemies/] }
  ]
  for (const { type, next, current } of milestoneText) {
    for (const [index, level] of [1, 3, 5, 7].entries()) {
      const text = abilityText({ type, level })
      assert.match(text, current[index], `${classes[type].name} Lv ${level} current ability`)
      if (level < 7) assert.ok(text.includes(`Lv ${level + 2}: ${next[index]}.`), `${classes[type].name} next milestone at Lv ${level + 2}`)
      else assert.doesNotMatch(text, /Lv \d+:/, `${classes[type].name} has no future milestone at max level`)
    }
  }

  const projectiles = []
  const dps = []
  for (let level = 1; level <= maxLevel; level++) {
    const unit = shooter(level)
    const directions = volleyTargets(unit)
    const text = abilityText(unit)
    const shotsText = directions === 1 ? text.match(/^(\d+)-shot focused burst/) : text.match(/; (\d+) shots? per direction/)
    assert.ok(shotsText, `Shooter Lv ${level} describes its burst size`)
    const shots = directions * Number(shotsText[1])
    projectiles.push(shots)
    dps.push(attackDamage(unit) * shots / attackInterval(unit))
    if (level > 1) {
      const ratio = dps[level - 1] / dps[level - 2]
      assert.ok(level % 2 ? ratio > 2 : ratio < 2, `Shooter Lv ${level} crowd DPS ratio ${ratio.toFixed(2)}`)
    }
  }
  assert.deepEqual(projectiles, [1, 2, 3, 5, 6, 10, 15])
  console.log('PASS eight classes, Lv 1–7 merge eligibility, tutorial gate, FIFO payment, station crossing, full-belt refund, fast spin, per-life repel, queued launch, Commander first protection, and Sniper/Poison/Lightning milestones.')
  console.log(`Shooter projectiles ${projectiles.join('/')} | predicted all-hit crowd DPS ${dps.map(value => value.toFixed(1)).join('/')}`)
})
