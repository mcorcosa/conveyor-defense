import assert from 'node:assert/strict'
import { abilityText, attackDamage, attackInterval, buy, canBuy, classes, match, maxLevel, move, newGame, price, sell, startWave, volleyTargets } from '../battle.js'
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
  assert.equal(game.phase, 'prep')
  assert.equal(game.wave, 0)
  assert.equal(game.slots.filter(Boolean).length, 0)
  assert.ok(game.offers.length && game.offers.every(type => type === 0), 'Ice is gated before wave one')
  startWave(game)
  assert.equal(game.phase, 'prep', 'Cannot start without a warrior')
  const before = JSON.stringify(game)
  for (const [card, target] of [[-1, 0], [99, 0], [0, -1], [0, 99], [0, 1.5]]) {
    assert.equal(canBuy(game, card, target), false)
    assert.equal(buy(game, card, target), -1)
  }
  assert.equal(JSON.stringify(game), before, 'Rejected purchases are atomic')

  const startCoins = game.coins
  const card = game.offers.indexOf(0)
  assert.ok(canBuy(game, card, 0))
  assert.equal(buy(game, card, 0), 0)
  assert.equal(game.coins, startCoins - price)
  assert.equal(game.slots[0].level, 1)
  assert.equal(move(game, 0, 4), 'move')
  assert.equal(game.slots[0], null)
  assert.equal(game.slots[4].level, 1)
  const events = []
  assert.equal(buy(game, game.offers.indexOf(0), 4, (...args) => events.push(args)), 4)
  assert.equal(game.coins, startCoins - price * 2)
  assert.equal(game.slots.filter(Boolean).length, 1)
  assert.equal(game.slots[4].level, 2)
  assert.equal(events.filter(event => event[0] === 'merge').length, 1)
  const upgraded = JSON.stringify(game)
  assert.equal(canBuy(game, game.offers.indexOf(0), 4), false)
  assert.equal(buy(game, game.offers.indexOf(0), 4), -1)
  assert.equal(JSON.stringify(game), upgraded, 'Shop cannot merge directly into Lv 2')
  startWave(game)
  assert.equal(game.phase, 'battle')
  assert.equal(game.wave, 1)

  const legacy = newGame(options)
  assert.equal(buy(legacy, 0, 0), 0)
  assert.equal(buy(legacy, 0, 1), 1)
  assert.equal(move(legacy, 0, 1), 'merge')
  assert.equal(legacy.slots[0], null)
  assert.equal(legacy.slots[1].level, 2)
  if (canBuy(legacy, 0, 2)) {
    assert.equal(buy(legacy, 0, 2), 2)
    assert.equal(move(legacy, 1, 2), 'move')
    assert.equal(legacy.slots[1].level, 1)
    assert.equal(legacy.slots[2].level, 2)
  }

  // Keep the Commander offer stable while exercising both reserve boundaries.
  const random = Math.random
  Math.random = () => .999
  try {
    const support = newGame({ base: 8, loadout: [0, 5, 7] })
    const commander = support.offers.indexOf(7)
    assert.equal(buy(support, commander, 0), 0)
    assert.equal(buy(support, commander, 1), 1)
    assert.equal(support.coins, price)
    const reserved = JSON.stringify(support)
    for (const target of [0, 2]) {
      assert.equal(canBuy(support, commander, target), false, 'Reserve last recruit price for an attacker')
      assert.equal(buy(support, commander, target), -1)
    }
    assert.equal(JSON.stringify(support), reserved)
    startWave(support)
    assert.equal(support.phase, 'prep', 'Support alone cannot start a wave')
    assert.equal(buy(support, support.offers.indexOf(0), 2), 2)
    sell(support, 2)
    assert.equal(support.slots[2].type, 0, 'Cannot sell the last attacker')
    startWave(support)
    assert.equal(support.phase, 'battle')

    // Controlled high-budget mechanics fixture only: use enough starting
    // coins to reach the slot boundary that normal campaigns cannot reach.
    const crowded = newGame({ base: 8, loadout: [0, 5, 7], bonusCoins: price * 12 })
    const card = crowded.offers.indexOf(7)
    for (let i = 0; i < crowded.slots.length - 1; i++) assert.equal(buy(crowded, card, i), i)
    const last = crowded.slots.length - 1
    assert.ok(crowded.coins >= price * 2)
    assert.equal(canBuy(crowded, card, last), false, 'Reserve final empty slot for an attacker')
    assert.equal(buy(crowded, card, last), -1)
    assert.equal(crowded.slots[last], null)
    assert.equal(buy(crowded, crowded.offers.indexOf(0), last), last)
  } finally { Math.random = random }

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
  console.log('PASS eight classes, Lv 1–7 merge eligibility, tutorial unlock gate, rejected purchases, placement, direct merge, belt merge, move/swap, wave start, Commander reserve, and Sniper/Poison/Lightning milestones.')
  console.log(`Shooter projectiles ${projectiles.join('/')} | predicted all-hit crowd DPS ${dps.map(value => value.toFixed(1)).join('/')}`)
})
