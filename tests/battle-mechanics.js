import assert from 'node:assert/strict'
import { abilityText, attackDamage, attackInterval, canQueue, classes, dragBelt, enqueue, match, maxLevel, maxBeltSpeed, maxCharges, newGame, radius, releaseBelt, reverseBelt, TAU, tick, volleyTargets } from '../battle.js'


const options = { base: 1, loadout: [0, 2], bonusCoins: 0, damageBonus: 0, bonusHP: 0, seed: 179 }
const shooter = level => ({ type: 0, level })

{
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
  assert.equal(game.phase, 'prep')
  assert.equal(game.charges, 3)
  assert.equal(game.enemies.length, game.totalEnemies)
  assert.ok(game.totalEnemies >= 100 && game.totalEnemies <= 200)
  assert.deepEqual(game.offers, [0, 0, 0])
  assert.ok(game.columns.every(column => column.length === 3 && column.slice(1).includes(2)), 'Ice follows Shooter in each starting lane')
  const before = JSON.stringify(game)
  tick(game, 2)
  for (const card of [-1, 99, 1.5]) {
    assert.equal(canQueue(game, card), false)
    assert.equal(enqueue(game, card), false)
  }
  assert.equal(JSON.stringify(game), before, 'Preview army and failed purchases are static')
  const initialColumns = structuredClone(game.columns)
  assert.equal(enqueue(game, 1), true)
  assert.equal(game.phase, 'battle')
  assert.equal(game.charges, 2)
  assert.deepEqual(game.queue, [0])
  assert.deepEqual(game.columns[0], initialColumns[0])
  assert.deepEqual(game.columns[2], initialColumns[2])
  assert.deepEqual(game.columns[1].slice(0, 2), initialColumns[1].slice(1))
  assert.deepEqual(game.offers, game.columns.map(column => column[0]))
  assert.equal(game.slots.filter(Boolean).length, 0)
  tick(game, .1, record)
  assert.equal(game.queue.length, 0, 'First recruit boards promptly')
  assert.equal(game.slots.filter(Boolean).length, 1)
  assert.equal(events.filter(event => event[0] === 'board').length, 1)
  assert.ok(game.charges >= 2.036 - 1e-8)
  const prep = newGame({ ...options, bonusCoins: 100 })
  assert.equal(prep.charges, maxCharges)
  for (let i = 0; i < 3; i++) assert.equal(enqueue(prep, i), true)
  assert.equal(enqueue(prep, 0), false)
  assert.equal(prep.charges, 2)
  tick(prep, .1, record)
  assert.equal(prep.queue.length, 2)
  const insufficient = newGame(options)
  insufficient.charges = .9
  const rejected = structuredClone(insufficient)
  assert.equal(enqueue(insufficient, 0), false)
  assert.deepEqual(insufficient, rejected)

  // Explicit seeds give independent column streams; each full bag contains every class.
  const seedOptions = { base: 3, loadout: [0, 1, 2], seed: 0 }
  const first = newGame(seedOptions), second = newGame(seedOptions)
  assert.deepEqual(first, second)
  const sampled = []
  const buyAndReset = (g, column) => { g.charges = maxCharges; g.queue.length = 0; assert.equal(enqueue(g, column), true) }
  for (let i = 0; i < 90; i++) {
    sampled.push(first.offers[0])
    assert.equal(first.offers[0], second.offers[0])
    buyAndReset(first, 0)
    buyAndReset(second, 1)
    buyAndReset(second, 0)
  }
  for (const type of seedOptions.loadout) assert.ok(Math.abs(sampled.filter(value => value === type).length - 30) <= 1)
  for (const loadout of [[0, 2, 7], [7, 0, 2], [7]]) {
    const support = newGame({ base: 8, loadout, seed: 0 })
    assert.ok(support.offers[0] !== 7)
    for (let i = 0; i < 60; i++) {
      assert.ok(support.columns[0].every(type => type !== 7))
      buyAndReset(support, 0)
    }
  }
  const support = newGame({ base: 8, loadout: [0, 5, 7], seed: 179 })
  assert.equal(enqueue(support, 2), false, 'Commander cannot be first')
  assert.equal(enqueue(support, 0), true)
  assert.equal(enqueue(support, 2), true, 'Commander can wait behind a paid attacker')

  const crossed = newGame({ ...options, loadout: [0], base: 2, bonusCoins: 100 })
  crossed.enemies = []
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
  dragBelt(crossed, -.01, .01, record)
  assert.equal(crossed.queue.length, 0, 'Reverse crossing boards matching passing Lv 1')
  assert.equal(crossed.slots[0].level, 2)
  assert.equal(crossed.merges, 1)
  enqueue(crossed, 0)
  crossed.angle = TAU - .01
  assert.ok(Math.abs(dragBelt(crossed, TAU + spacing, .05, record) - .12) < 1e-10)
  assert.equal(crossed.queue.length, 0, 'Capped forward crossing includes wrap')
  assert.equal(crossed.beltSpeed, maxBeltSpeed)
  enqueue(crossed, 0)
  assert.ok(Math.abs(dragBelt(crossed, -TAU - spacing, .05, record) + .12) < 1e-10)
  assert.equal(crossed.queue.length, 0, 'Capped reverse crossing includes wrap')
  assert.equal(crossed.beltSpeed, -maxBeltSpeed)
  const makeFoe = (kind = 'grunt', hp = 200, charging = true) => ({ kind, x: radius, z: 0, dist: radius, angle: 0, hp, total: hp,
    speed: 0, size: .7, age: 0, charging, reward: 4, armor: 0, damage: 1, attack: 100, slow: 0, freeze: 0, poison: 0 })
  crossed.enemies = [makeFoe('grunt', 1e6)]
  const heldAngle = crossed.angle
  tick(crossed, .5, record)
  assert.equal(crossed.angle, heldAngle, 'Held drag does not auto-rotate')
  releaseBelt(crossed, -20, record)
  reverseBelt(crossed)
  assert.equal(crossed.beltSpeed, maxBeltSpeed)
  const coastStart = crossed.angle
  tick(crossed, .45, record)
  assert.ok(Math.abs(crossed.beltSpeed - .46) < 1e-8, 'Coast settles in 450ms')
  const coastTravel = (crossed.angle - coastStart + TAU) % TAU
  assert.ok(coastTravel - .46 * .45 < spacing, 'Only one slot of extra coasting travel')
  const burst = newGame(options), burstStart = burst.angle
  for (let i = 0; i < 100; i++) dragBelt(burst, 1, .001, record)
  assert.ok(Math.abs(burst.angle - burstStart - .24) < 1e-8, 'Rapid samples never bypass the elapsed-time cap')
  assert.equal(dragBelt(burst, 2, 0, record), 0)
  assert.ok(Math.abs(dragBelt(burst, -.01, .02, record) + .01) < 1e-8, 'Small signed movement is exact')
  assert.ok(Math.abs(dragBelt(burst, .8, 2, record) - .24) < 1e-8, 'Idle event gaps do not bank motion')

  const chain = newGame({ ...options, bonusCoins: 100 })
  chain.enemies = []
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

  const full = newGame({ base: 2, loadout: [0, 1, 2], bonusCoins: 400, seed: 179 })
  full.enemies = []
  full.slots = Array.from({ length: 12 }, (_, i) => ({ type: Math.floor(i / 4), level: 3 + i % 4 }))
  assert.equal(enqueue(full, 0), false, 'Full unmergeable board cannot charge a new head')
  assert.equal(full.charges, maxCharges)
  full.slots[0] = shooter(1)
  full.slots[1] = shooter(4)
  assert.equal(enqueue(full, 0), true)
  assert.equal(enqueue(full, 1), true)
  const paidCharges = full.charges
  nearStation(full)
  dragBelt(full, .02, 1, record)
  assert.equal(full.slots[0].level, 2, 'Full board can merge directly into matching Lv 1')
  assert.equal(full.queue.length, 0, 'Impossible FIFO head is refunded once')
  assert.equal(full.charges, paidCharges + 1)
  const blocked = newGame({ base: 2, loadout: [0, 1, 2], seed: 179 })
  blocked.slots = structuredClone(full.slots)
  blocked.slots[0] = shooter(1)
  blocked.columns = [[1, 0, 2], [1, 2, 0], [2, 0, 1]]
  blocked.offers = [1, 1, 2]
  assert.equal(enqueue(blocked, 0), true, 'A blocked front can advance to an eligible recruit')
  assert.equal(blocked.charges, 3, 'Blocked front advances for a full refund')
  assert.equal(blocked.queue.length, 0)
  assert.equal(blocked.offers[0], 0)
  assert.equal(enqueue(blocked, 0), true)

  const saturated = newGame({ base: 2, loadout: [0, 1, 2], bonusCoins: 40, seed: 179 })
  saturated.enemies = []
  saturated.slots = Array.from({ length: 12 }, (_, i) => ({ type: Math.floor(i / 4), level: 2 + i % 4 }))
  saturated.columns = [[0, 1, 0], [1, 0, 2], [2, 0, 1]]
  saturated.offers = [0, 1, 2]
  const invested = () => saturated.slots.reduce((sum, unit) => sum + (unit ? 2 ** (unit.level - 1) : 0), 0)
  const initialInvestment = invested()
  assert.equal(enqueue(saturated, 0), true, 'Full level-two-or-higher belt accepts a pair precursor')
  assert.equal(saturated.queue.length, 1)
  assert.equal(enqueue(saturated, 0), true, 'Blocked next front advances toward the pair')
  assert.deepEqual(saturated.queue, [0])
  assert.equal(saturated.charges, 4, 'Cycling did not spend a charge')
  assert.equal(enqueue(saturated, 0), true)
  assert.deepEqual(saturated.queue, [0, 0])
  nearStation(saturated)
  dragBelt(saturated, .02, 1, record)
  assert.equal(saturated.queue.length, 0)
  assert.equal(saturated.slots.filter(Boolean).length < 12, true, 'Pair chain frees a slot without removing invested warriors')
  assert.equal(invested(), initialInvestment + 2)
  assert.equal(saturated.charges, 3)

  const combat = newGame(options)
  enqueue(combat, 0)
  combat.queue.length = 0
  combat.enemies = [makeFoe('boss'), makeFoe('grunt', 1)]
  const beforeMotion = JSON.stringify(combat.enemies)
  const motionEvents = []
  const motionRecord = (...args) => motionEvents.push(args)
  dragBelt(combat, 2, .025, motionRecord)
  reverseBelt(combat)
  dragBelt(combat, -2, .025, motionRecord)
  releaseBelt(combat, -20)
  assert.equal(JSON.stringify(combat.enemies), beforeMotion, 'Belt manipulation does not alter enemies')
  assert.equal(combat.kills, 0)
  assert.equal(combat.charges, 2)
  assert.equal(combat.style, 0)
  assert.deepEqual(motionEvents, [])

  const attackCount = speed => {
    const g = newGame(options)
    g.enemies = [{ ...makeFoe('grunt', 1e5), dist: 2, x: 0, z: 2, angle: Math.PI / 2 }]
    enqueue(g, 0)
    nearStation(g)
    dragBelt(g, .02, 1)
    releaseBelt(g, 0)
    let shots = 0
    for (let frame = 0; frame < 60; frame++) {
      dragBelt(g, speed * .05, .05)
      tick(g, .05, event => { if (event === 'shot') shots++ })
    }
    return shots
  }
  const slowShots = attackCount(.46)
  assert.ok(slowShots > 0)
  assert.equal(attackCount(maxBeltSpeed), slowShots, 'Fast positioning preserves firing cadence')
  assert.equal(attackCount(-maxBeltSpeed), slowShots)
  assert.equal(attackCount(0), slowShots, 'Held belt preserves firing cadence')

  // Combat and terminal state are single-encounter. A queued recruit left at the end is refunded.
  const win = newGame(options)
  win.enemies = [makeFoe('grunt', 1)]
  enqueue(win, 0)
  enqueue(win, 1)
  for (let frame = 0; frame < 60 && win.phase === 'battle'; frame++) tick(win, .01)
  assert.equal(win.phase, 'won')
  assert.equal(win.kills, 1)
  assert.equal(win.queue.length, 0)
  assert.ok(Math.abs(win.charges - (2 + win.elapsed * .36 + .12)) < 1e-8, 'Unused charge refunded and kill credited once')
  const won = structuredClone(win)
  tick(win, 1)
  assert.equal(enqueue(win, 0), false)
  assert.deepEqual(win, won)
  const loss = newGame(options)
  const stop = 1.32 + .7 * .28
  loss.enemies = [{ ...makeFoe('boss'), dist: stop, x: stop, damage: 100, attack: 0 }]
  enqueue(loss, 0)
  enqueue(loss, 1)
  tick(loss, .01)
  assert.equal(loss.phase, 'lost')
  assert.equal(loss.queue.length, 0)
  assert.ok(Math.abs(loss.charges - (3 + .01 * .36)) < 1e-8, 'Loss refunds both unboarded charges exactly once')
  const lost = structuredClone(loss)
  tick(loss, 1)
  assert.deepEqual(loss, lost)
  const cap = newGame(options)
  cap.enemies = [makeFoe('grunt', 1e6)]
  enqueue(cap, 0)
  cap.charges = 4.99
  tick(cap, .1)
  assert.equal(cap.charges, maxCharges)
  const fresh = newGame(options)
  assert.deepEqual(fresh, newGame(options), 'Restart reconstructs army and offer streams')
  assert.equal(fresh.charges, 3)
  assert.equal(fresh.elapsed, 0)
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
  console.log('PASS eight classes, Lv 1–7 merge eligibility, static army, FIFO charges, seeded independent lanes, attacker lane, station crossing, full-belt refund, capped positioning, firing invariants, immediate combat, terminal refund and restart, and Sniper/Poison/Lightning milestones.')
  console.log(`Shooter projectiles ${projectiles.join('/')} | predicted all-hit crowd DPS ${dps.map(value => value.toFixed(1)).join('/')}`)
}
