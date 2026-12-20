import assert from 'node:assert/strict'
import { parseArgs } from 'node:util'
import { pathToFileURL } from 'node:url'
import { canQueue, classes, enqueue, maxLevel, newGame, tick } from '../battle.js'
import { bases, maxEnemies } from '../levels.js'
import { awardVictory, battleOptions, buyUpgrade, canBuyUpgrade, newProgress, setLoadout, stars, warriorUpgrades } from '../progress.js'

const step = 1 / 30
const campaignLoadouts = [
  [0, 2], [0, 2, 1], [0, 2, 3], [0, 2, 4],
  [0, 2, 5], [0, 2, 6], [0, 2, 7], [0, 5, 7]
]

export function withSeed(seed, run) {
  const original = Math.random
  let state = seed >>> 0
  Math.random = () => {
    state = (state + 0x6d2b79f5) >>> 0
    let value = state
    value = Math.imul(value ^ (value >>> 15), value | 1)
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61)
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296
  }
  try { return run() } finally { Math.random = original }
}

// Human-rate taps: favor immediate merges, grow the main damage class, and
// keep a secondary class on the belt. The belt rotates at its ordinary speed.
function selectCard(game, focus) {
  let best = null
  const attacking = game.slots.filter(unit => unit && unit.type !== 7).length + game.queue.filter(type => type !== 7).length
  for (let card = 0; card < game.offers.length; card++) {
    if (!canQueue(game, card)) continue
    const type = game.offers[card]
    const matching = game.slots.some(unit => unit?.type === type && unit.level === 1) || game.queue.includes(type)
    const missing = !game.slots.some(unit => unit?.type === type) && !game.queue.includes(type)
    let score = (type === focus ? 14 : 0) + (matching ? 12 : 0) + (missing ? 8 : 0)
    if (type === 7 && attacking < 2) score -= 50
    if (!best || score > best.score) best = { card, score }
  }
  return best?.card
}

const rounded = value => Number(value.toFixed(2))

export function playBase({ base, loadout = campaignLoadouts[base - 1], seed = 179, cadence = 1.2, bonuses = {}, onVictory, afk = false }) {
  return withSeed(seed, () => {
    const game = newGame({ base, loadout, seed, ...bonuses })
    const startArmy = game.enemies.length
    assert.equal(startArmy, bases[base - 1].count, 'The entire finite army is visible in prep')
    assert.ok(startArmy <= maxEnemies)
    assert.equal(game.enemies.filter(foe => foe.kind === 'boss').length, 1)
    assert.equal(new Set(game.enemies.map(foe => foe.id)).size, startArmy)
    assert.ok(game.enemies.every(foe => foe.dist >= 7 && foe.dist <= 10 && foe.z / foe.dist <= Math.cos(.76) + 1e-8), 'The staging ring leaves the recruiting wedge clear')
    assert.equal(game.phase, 'prep')
    assert.equal(game.slots.filter(Boolean).length, 0)
    const startHP = game.hp, startCharges = game.charges
    const layout = game.enemies.map(foe => [foe.x, foe.z, foe.hp])
    tick(game, step)
    assert.deepEqual(game.enemies.map(foe => [foe.x, foe.z, foe.hp]), layout, 'Prep formation stays static')
    assert.equal(game.columns.length, 3)
    assert.ok(game.columns.every(column => column.length === 3))
    let taps = 0, boardings = 0, damage = 0, critHits = 0, merges = 0, kills = 0
    const effects = (event, _pos, amount, critical) => {
      if (event === 'hit' && Number.isFinite(amount)) { damage += amount; if (critical) critHits++ }
      if (event === 'kill') kills++
      if (event === 'merge') merges++
      if (event === 'board') boardings++
    }
    const act = () => {
      const card = selectCard(game, loadout[0])
      if (card === undefined) return
      const before = game.columns.map(column => [...column])
      assert.equal(enqueue(game, card), true)
      taps++
      assert.equal(game.columns[card][0], before[card][1], 'Only the chosen column advances')
      for (let i = 0; i < before.length; i++) if (i !== card) assert.deepEqual(game.columns[i], before[i])
    }
    act()
    assert.equal(taps, 1)
    assert.equal(game.phase, 'battle', 'First tap starts combat')
    const reserves = game.enemies.filter(foe => !foe.charging).map(foe => ({ foe, dist: foe.dist, hp: foe.hp }))
    tick(game, step, effects)
    assert.ok(reserves.length > 0 && reserves.every(({ foe, dist, hp }) => foe.dist < dist && foe.hp === hp), 'Reserve ranks advance from first tap without taking early damage')
    let elapsed = step, nextTap = cadence, remaining = startArmy, peak = 0
    while (game.phase === 'battle' && elapsed < 180) {
      tick(game, step, effects)
      elapsed += step
      if (!afk && elapsed >= nextTap) { act(); nextTap += cadence }
      assert.ok(Number.isFinite(game.charges) && game.charges >= -1e-8, 'Valid charge balance')
      assert.ok(game.queue.length <= 3)
      assert.ok(game.slots.length === 12)
      assert.ok(game.enemies.length <= remaining, 'No additional enemy spawns')
      remaining = game.enemies.length
      for (const foe of game.enemies) if (foe.charging === false) assert.equal(foe.hp, foe.total, 'Reserve ranks cannot be destroyed early')
      peak = Math.max(peak, ...game.slots.filter(Boolean).map(unit => unit.level))
      assert.ok(peak <= maxLevel)
    }
    if (game.phase === 'won') {
      assert.equal(game.enemies.length, 0)
      assert.equal(kills, startArmy, 'Win defeats the entire original formation')
    }
    return {
      base, seed, loadout, classes: loadout.map(type => classes[type].name), phase: game.phase,
      startHP, startCharges, duration: rounded(elapsed), hp: game.hp, taps, boardings, merges,
      overdrives: game.overdrives, style: rounded(game.style), peak, kills, army: startArmy,
      damageDealt: rounded(damage), critHits, charges: rounded(game.charges),
      reward: game.phase === 'won' && onVictory ? onVictory(game) : null
    }
  })
}

function prepareProgression(progress, loadout) {
  for (const { id } of warriorUpgrades) if (canBuyUpgrade(progress, id)) assert.ok(buyUpgrade(progress, id))
  for (const id of ['supply', 'stockpile', 'drill', 'veterans', 'walls', 'bastion']) {
    if (canBuyUpgrade(progress, id)) assert.ok(buyUpgrade(progress, id))
  }
  assert.ok(setLoadout(progress, loadout), 'Loadout must be earned and legal')
}

function main() {
  const { values } = parseArgs({ options: {
    seed: { type: 'string', default: '179' }, base: { type: 'string' }, cadence: { type: 'string' },
    json: { type: 'boolean' }, strict: { type: 'boolean' }, progression: { type: 'boolean' }, afk: { type: 'boolean' }
  } })
  const seed = Number(values.seed), cadence = Number(values.cadence ?? '1.2')
  assert.ok(Number.isInteger(seed) && seed >= 0 && seed <= 0xffffffff)
  assert.ok(Number.isFinite(cadence) && cadence >= .5)
  const lastBase = Number(values.base ?? '8')
  assert.ok(Number.isInteger(lastBase) && lastBase >= 1 && lastBase <= 8)
  const sequence = values.base && !values.progression ? [lastBase] : Array.from({ length: lastBase }, (_, i) => i + 1)
  const progress = values.progression ? newProgress() : null
  const results = []
  for (const base of sequence) {
    const loadout = campaignLoadouts[base - 1]
    const scenario = { base, seed, loadout, cadence, afk: Boolean(values.afk) }
    if (progress) {
      prepareProgression(progress, loadout)
      scenario.bonuses = battleOptions(progress, base)
      assert.ok(scenario.bonuses, 'Each next battle must be unlocked')
      scenario.onVictory = game => awardVictory(progress, game)
    }
    const report = playBase(scenario)
    if (progress) report.stars = stars(progress)
    results.push(report)
    if (progress && report.phase !== 'won') break
  }
  if (values.json) console.log(JSON.stringify({ seed, cadence, progression: Boolean(progress), afk: Boolean(values.afk), results }, null, 2))
  else for (const result of results) console.log(`Base ${result.base} ${result.classes.join('/')} | ${result.phase} ${result.duration}s | HP ${result.hp}/${result.startHP} | taps ${result.taps} | merges ${result.merges} | OD ${result.overdrives} | peak ${result.peak} | kills ${result.kills}/${result.army}${result.reward ? ` | rank ${result.reward.grade} ${result.reward.score}, stars ${result.stars}` : ''}`)
  if (results.some(result => result.phase === 'battle') || values.strict && results.some(result => result.phase !== (values.afk ? 'lost' : 'won'))) process.exitCode = 1
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main()
