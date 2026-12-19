import assert from 'node:assert/strict'
import { parseArgs } from 'node:util'
import { pathToFileURL } from 'node:url'
import { buy, canBuy, classes, match, maxLevel, move, newGame, sell, sellValue, startWave, tick } from '../battle.js'
import { awardVictory, battleOptions, buyUpgrade, canBuyUpgrade, newProgress, setLoadout, stars, warriorUpgrades } from '../progress.js'

const step = 1 / 30
const waveLimit = 180
const stallLimit = 45
const campaignLoadouts = [
  [0, 2],          // Shooter and Ice tutorial
  [0, 2, 1],       // Bruiser
  [0, 2, 3],       // Sniper
  [0, 2, 4],       // Poison
  [0, 2, 5],       // Lightning
  [0, 2, 6],       // Trapper
  [0, 2, 7],       // Commander
  [0, 5, 7]        // Final base: Shooter, Lightning and Commander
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

function population(game) {
  return game.slots.filter(Boolean).length
}

function highestLevel(game) {
  return Math.max(0, ...game.slots.filter(Boolean).map(unit => unit.level))
}

function countType(game, type) {
  return game.slots.filter(unit => unit?.type === type).length
}

function chooseEmpty(game) {
  let best = -1
  let distance = -1
  const size = game.slots.length
  for (let i = 0; i < size; i++) {
    if (game.slots[i]) continue
    const gap = Math.min(size, ...game.slots.map((unit, j) => unit ? Math.min(Math.abs(i - j), size - Math.abs(i - j)) : size))
    if (gap > distance) {
      best = i
      distance = gap
    }
  }
  return best
}

function mergeChoice(game, focus) {
  let best = null
  for (let from = 0; from < game.slots.length; from++) {
    for (let to = from + 1; to < game.slots.length; to++) {
      if (!match(game.slots[from], game.slots[to])) continue
      const { type, level } = game.slots[from]
      const result = level + 1
      const score = result * 10 + (result % 2 ? 3 : 0) + (type === focus ? 5 : 0)
      if (!best || score > best.score) best = { from, to, result, score }
    }
  }
  return best
}

function purchaseChoice(game, focus, desired, loadout, peakMode) {
  const empty = chooseEmpty(game)
  const attackers = game.slots.filter(unit => unit && unit.type !== 7).length
  let best = null
  game.offers.forEach((type, card) => {
    const existing = countType(game, type)
    const missing = loadout.includes(type) && !existing
    const same = game.slots.findIndex(unit => unit?.type === type && unit.level === 1)
    let typeScore = (type === focus ? peakMode ? 30 : 5 : 0) + (missing ? peakMode ? 10 : 20 : 0)
    if (type === 7 && attackers < 3) typeScore -= 45
    const choices = [
      { target: empty, score: typeScore + (population(game) < desired ? 12 : 1) },
      { target: same, score: typeScore + (population(game) < desired ? 2 : 12) }
    ]
    for (const choice of choices) {
      if (!canBuy(game, card, choice.target)) continue
      if (!best || choice.score > best.score) best = { card, ...choice }
    }
  })
  return best
}

function strategy(game, wave, loadout, effects, peakMode) {
  const focus = loadout[0]
  const desired = Math.min(game.slots.length, peakMode ? 5 : Math.min(8, wave + 3))
  const occupied = population(game)
  const merge = mergeChoice(game, focus)
  const purchase = purchaseChoice(game, focus, desired, loadout, peakMode)
  // Keep coverage while assembling higher-level towers. If space is scarce,
  // use the best merge to make room for the next recruit.
  if (merge && (occupied > desired || occupied >= desired && merge.result >= 3 || !purchase && occupied > 2)) {
    assert.equal(move(game, merge.from, merge.to, effects), 'merge')
    return 'merge'
  }
  if (purchase) {
    assert.equal(buy(game, purchase.card, purchase.target, effects), purchase.target)
    return 'buy'
  }
  if (peakMode && occupied === game.slots.length && !merge) {
    // A belt of different levels can lock up despite ample coins. Make one
    // normal partial-refund sale of the least valuable non-focus warrior.
    const candidates = game.slots.flatMap((unit, index) => unit?.type !== focus ? [{ unit, index }] : [])
    candidates.sort((a, b) => a.unit.level - b.unit.level || a.index - b.index)
    if (candidates.length) {
      const { unit, index } = candidates[0]
      const before = game.coins
      sell(game, index)
      if (!game.slots[index]) {
        assert.equal(game.coins, before + sellValue(unit))
        return 'sell'
      }
    }
  }
  return null
}

function buyType(game, type, target, effects) {
  const card = game.offers.findIndex(offer => offer === type)
  if (!canBuy(game, card, target)) return false
  assert.equal(buy(game, card, target, effects), target)
  return true
}

function formatNumber(value) {
  return Number.isFinite(value) ? Number(value.toFixed(2)) : null
}

export function playBase({ base, loadout = campaignLoadouts[base - 1], seed, cadence = 2.5, peakMode = false, bonuses = {}, onVictory }) {
  return withSeed(seed, () => {
    const options = { base, loadout, bonusCoins: 0, damageBonus: 0, bonusHP: 0, ...bonuses }
    const game = newGame(options)
    const initialCoins = game.coins
    const initialHP = game.hp
    const report = { base, seed, loadout, classes: loadout.map(type => classes[type].name), initialCoins, initialHP, bonuses: { bonusCoins: options.bonusCoins, damageBonus: options.damageBonus, bonusHP: options.bonusHP }, waves: [] }
    const counters = { recruits: 0, sales: 0, damage: 0, critHits: 0, mergeEvents: 0, killEvents: 0 }
    let peak = highestLevel(game)
    let duration = 0
    let tutorialMerge = false
    let tutorialIce = false
    const effects = (event, _pos, amount, critical) => {
      if (event === 'hit' && Number.isFinite(amount)) {
        counters.damage += amount
        if (critical === true) counters.critHits++
      } else if (event === 'kill') counters.killEvents++
      else if (event === 'merge') counters.mergeEvents++
    }
    const observe = () => {
      peak = Math.max(peak, highestLevel(game))
      assert.ok(Number.isFinite(game.coins) && game.coins >= 0, 'Nonnegative finite coins')
      assert.ok(Number.isFinite(game.hp) && game.hp >= 0, 'Nonnegative finite HP')
      assert.ok(peak >= 0 && peak <= maxLevel, 'Legal warrior level')
    }
    const advance = (dt = step) => {
      tick(game, dt, effects)
      duration += dt
      observe()
    }
    const prepareForInput = () => {
      for (let frame = 0; frame < 18; frame++) advance()
    }
    const act = wave => {
      const result = strategy(game, wave, loadout, effects, peakMode)
      if (result === 'buy') counters.recruits++
      if (result === 'sell') counters.sales++
      observe()
      return result
    }

    for (let wave = 1; wave <= 5 && game.phase === 'prep'; wave++) {
      const prior = { ...counters, kills: game.kills, hp: game.hp, overdrives: game.overdrives }
      const start = duration
      let prepActions = 0
      if (base === 1 && wave === 1 && !peakMode) {
        assert.equal(population(game), 0, 'Tutorial starts empty')
        assert.ok(buyType(game, 0, chooseEmpty(game), effects), 'Tutorial starts with affordable Shooter')
        counters.recruits++
        prepActions++
        assert.equal(population(game), 1)
      } else {
        if (base === 1 && wave === 2 && !peakMode) {
          const shooter = game.slots.findIndex(unit => unit?.type === 0 && unit.level === 1)
          tutorialMerge = buyType(game, 0, shooter, effects)
          if (tutorialMerge) { counters.recruits++; prepActions++; prepareForInput() }
          tutorialIce = buyType(game, 2, chooseEmpty(game), effects)
          if (tutorialIce) { counters.recruits++; prepActions++; prepareForInput() }
        }
        while (prepActions < (peakMode ? 100 : 24) && act(wave)) {
          prepActions++
          prepareForInput()
        }
      }
      assert.ok(population(game), `Base ${base} wave ${wave} needs a recruit`)
      const startUnits = population(game)
      const startPeak = highestLevel(game)
      startWave(game)
      assert.equal(game.phase, 'battle')
      assert.equal(game.wave, wave)
      let battleSeconds = 0
      let nextAction = cadence
      let lastProgress = 0
      let fingerprint = ''
      let reason = null
      while (game.phase === 'battle') {
        advance()
        battleSeconds += step
        if (!(base === 1 && wave === 1 && !peakMode) && battleSeconds >= nextAction) {
          act(wave)
          nextAction += cadence
        }
        if (duration - start >= waveLimit || battleSeconds > waveLimit) {
          reason = `wave exceeded ${waveLimit}s`
          break
        }
        // Check for new spawns, kills, base damage or enemy HP changes at 1 Hz.
        if (Math.floor(battleSeconds) > Math.floor(battleSeconds - step)) {
          const health = game.enemies.reduce((sum, enemy) => sum + enemy.hp, 0)
          const progress = `${game.spawned}/${game.kills}/${game.hp}/${health.toFixed(3)}`
          if (progress !== fingerprint) {
            fingerprint = progress
            lastProgress = battleSeconds
          } else if (battleSeconds - lastProgress >= stallLimit) {
            reason = `no combat progress for ${stallLimit}s`
            break
          }
        }
      }
      if (base === 1 && wave === 1 && !peakMode) {
        assert.equal(population(game), 1, 'First wave defended with exactly one Shooter')
        assert.equal(game.slots.find(Boolean).type, 0)
      }
      const result = {
        wave, phase: game.phase, reason, duration: formatNumber(duration - start), battleSeconds: formatNumber(battleSeconds),
        startUnits, startPeak, units: population(game), peak, hp: formatNumber(game.hp), coins: formatNumber(game.coins),
        damageTaken: formatNumber(prior.hp - game.hp), damageDealt: formatNumber(counters.damage - prior.damage),
        critHits: counters.critHits - prior.critHits, kills: game.kills - prior.kills, recruits: counters.recruits - prior.recruits,
        merges: counters.mergeEvents - prior.mergeEvents, sales: counters.sales - prior.sales, style: formatNumber(game.style),
        overdrives: Number.isFinite(game.overdrives) && Number.isFinite(prior.overdrives) ? game.overdrives - prior.overdrives : null,
        overdriveRemaining: formatNumber(game.overdrive)
      }
      report.waves.push(result)
      if (reason || game.phase === 'lost' || game.phase === 'won') break
    }
    assert.equal(game.merges, counters.mergeEvents, 'Merge counter matches observed merge events')
    assert.equal(game.kills, counters.killEvents, 'Kill counter matches observed kill events')
    assert.equal(game.peakLevel, peak, 'Peak progression matches observed levels')
    assert.equal(game.damageTaken, initialHP - game.hp, 'Damage counter matches base HP lost without repairs')
    assert.ok(Number.isFinite(game.style) && game.style >= 0 && game.style <= 100, 'Style meter stays bounded')
    assert.ok(Number.isFinite(game.overdrive) && game.overdrive >= 0, 'Overdrive duration stays bounded')
    const reward = game.phase === 'won' && onVictory ? onVictory(game) : null
    return Object.assign(report, {
      phase: game.phase, clearedWaves: report.waves.filter(wave => ['prep', 'won'].includes(wave.phase)).length,
      duration: formatNumber(duration), hp: formatNumber(game.hp), coins: formatNumber(game.coins),
      peak: Math.max(peak, game.peakLevel ?? 0), damageTaken: formatNumber(game.damageTaken ?? initialHP - game.hp),
      damageDealt: formatNumber(counters.damage), style: formatNumber(game.style), overdrives: game.overdrives ?? null,
      kills: game.kills, recruits: counters.recruits, sales: counters.sales, merges: game.merges ?? counters.mergeEvents,
      endArmy: game.slots.filter(Boolean).map(unit => `${classes[unit.type].name}:${unit.level}`).sort(),
      tutorialMerge: base === 1 && !peakMode ? tutorialMerge : null, tutorialIce: base === 1 && !peakMode ? tutorialIce : null, reward
    })
  })
}

function prepareProgression(progress, loadout) {
  const purchased = []
  // Unlock new classes on the same earned-star path available in campaign UI.
  for (const { id } of warriorUpgrades) {
    if (canBuyUpgrade(progress, id)) {
      assert.equal(buyUpgrade(progress, id), true)
      purchased.push(id)
    }
  }
  for (const id of ['supply', 'stockpile', 'drill', 'veterans', 'walls', 'bastion']) {
    if (canBuyUpgrade(progress, id)) {
      assert.equal(buyUpgrade(progress, id), true)
      purchased.push(id)
    }
  }
  assert.ok(setLoadout(progress, loadout), 'Loadout must be earned and legal')
  return purchased
}

function main() {
  const { values } = parseArgs({ options: {
    seed: { type: 'string', default: '179' }, base: { type: 'string' }, cadence: { type: 'string' },
    peak: { type: 'boolean' }, json: { type: 'boolean' }, strict: { type: 'boolean' }, progression: { type: 'boolean' }
  } })
  const seed = Number(values.seed)
  const cadence = Number(values.cadence ?? (values.peak ? '1.25' : '2.5'))
  assert.ok(Number.isInteger(seed) && seed >= 0 && seed <= 0xffffffff, 'Seed must be uint32')
  assert.ok(Number.isFinite(cadence) && cadence >= 1, 'Cadence must be at least one second')
  const lastBase = values.base ? Number(values.base) : 8
  assert.ok(Number.isInteger(lastBase) && lastBase >= 1 && lastBase <= 8, 'Base must be 1–8')
  const useProgression = Boolean(values.progression || values.peak)
  const bases = useProgression ? Array.from({ length: lastBase }, (_, i) => i + 1) : values.base ? [lastBase] : campaignLoadouts.map((_, i) => i + 1)
  const results = []
  const progress = useProgression ? newProgress() : null
  for (const base of bases) {
    const peakMode = Boolean(values.peak && base === lastBase)
    const scenario = { base, seed, cadence: peakMode ? cadence : values.peak ? 2.5 : cadence, peakMode, loadout: campaignLoadouts[base - 1] }
    try {
      let purchased = []
      if (progress) {
        purchased = prepareProgression(progress, scenario.loadout)
        const options = battleOptions(progress, base)
        assert.ok(options, `Base ${base} must be legitimately unlocked`)
        scenario.bonuses = options
        scenario.onVictory = game => awardVictory(progress, game)
      }
      const report = playBase(scenario)
      report.upgradesPurchased = purchased
      if (progress) report.stars = stars(progress)
      results.push(report)
      if (progress && report.phase !== 'won') break
    } catch (error) {
      results.push({ ...scenario, phase: 'error', error: error.message, stack: error.stack })
      if (progress) break
    }
  }
  if (values.json) console.log(JSON.stringify({ seed, cadence, peakMode: Boolean(values.peak), progression: useProgression, results }, null, 2))
  else {
    for (const result of results) {
      console.log(`Base ${result.base} | seed=${result.seed} | loadout=${result.classes?.join('/') ?? result.loadout} | ${result.phase}`)
      if (result.error) { console.error(result.stack ?? result.error); continue }
      console.log(`  Start coins ${result.initialCoins} | HP ${result.initialHP} | damage bonus ${result.bonuses.damageBonus}${result.upgradesPurchased.length ? ` | upgrades ${result.upgradesPurchased.join('/')}` : ''}`)
      for (const wave of result.waves) {
        console.log(`  W${wave.wave} ${wave.phase.padEnd(6)} ${wave.battleSeconds}s | HP ${wave.hp} | damage ${wave.damageDealt}/${wave.damageTaken} in | peak ${wave.peak} | kills ${wave.kills} | merges ${wave.merges} | buys ${wave.recruits} | sales ${wave.sales} | OD ${wave.overdrives} | coins ${wave.coins}${wave.reason ? ` | ${wave.reason}` : ''}`)
      }
      console.log(`  Total ${result.duration}s | ${result.clearedWaves}/5 | HP ${result.hp} | peak ${result.peak} | style ${result.style} | OD ${result.overdrives} | damage ${result.damageDealt}/${result.damageTaken} in | kills ${result.kills} | merges ${result.merges} | buys ${result.recruits} | sales ${result.sales} | coins ${result.coins} | ${result.endArmy.join(' ')}`)
      if (result.tutorialMerge !== null) console.log(`  Tutorial shop merge=${result.tutorialMerge} Ice=${result.tutorialIce}`)
      if (result.reward) console.log(`  Rank ${result.reward.grade} ${result.reward.score} | stars earned ${result.reward.starsEarned} | stars available ${result.stars}`)
    }
  }
  const blocked = results.some(result => result.phase === 'error' || result.waves?.some(wave => wave.reason) || result.phase === 'won' && result.clearedWaves !== 5)
  const lost = results.some(result => result.phase !== 'won' || result.clearedWaves !== 5)
  const missingPeak = values.peak && !results.some(result => result.base === lastBase && result.peak === 7)
  const missingTutorial = results.some(result => result.base === 1 && result.tutorialMerge !== null && !(result.tutorialMerge && result.tutorialIce))
  if (blocked || missingPeak || missingTutorial || values.strict && lost) process.exitCode = 1
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main()
