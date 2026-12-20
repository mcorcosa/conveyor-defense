import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  SAVE_KEY, achievements, awardVictory, battleOptions, buyUpgrade, canBuyUpgrade,
  canLaunch, clearedBases, gradeFor, loadProgress, newProgress, passiveBranches, pendingBruiser,
  reservedStars, saveProgress, scoreTargets, scoreVictory, setLoadout, stars, unlockedWarriors,
  upgrades, validateProgress, warriorUpgrades
} from '../progress.js'

const battle = (base, fields = {}) => ({ base, hp: 1, maxHP: 100, damageTaken: 100, style: 0, overdrives: 0, merges: 0, peakLevel: 1, ...fields })
const perfect = base => battle(base, { hp: 100, damageTaken: 0, merges: scoreTargets[base - 1].merges, peakLevel: 7, overdrives: scoreTargets[base - 1].overdrives })
const store = () => {
  const data = new Map()
  return { getItem: key => data.get(key), setItem: (key, value) => data.set(key, value) }
}

test('tutorial D victory locks base two until Bruiser, with no possible earlier paid purchases', () => {
  const progress = newProgress()
  assert.deepEqual(battleOptions(progress, 1).loadout, [0, 2])
  assert.equal(canLaunch(progress, 2), false)
  assert.equal(awardVictory(progress, battle(2)), null)
  const result = awardVictory(progress, battle(1))
  assert.equal(result.grade, 'D')
  assert.equal(result.rankDelta, 4)
  assert.equal(pendingBruiser(progress), true)
  assert.equal(canLaunch(progress, 2), false)
  assert.ok(upgrades.every(node => canBuyUpgrade(progress, node.id) === (node.id === 'warrior-1')))
  assert.equal(buyUpgrade(progress, 'warrior-1'), true)
  assert.deepEqual(battleOptions(progress, 2).loadout, [0, 2, 1])
})

test('all D results fund ordered recruits even when every available passive is attempted first', () => {
  const progress = newProgress()
  for (let base = 1; base <= 8; base++) {
    assert.ok(awardVictory(progress, battle(base)))
    for (const node of passiveBranches.flat()) buyUpgrade(progress, node.id)
    assert.ok(stars(progress) >= reservedStars(progress))
    const recruit = warriorUpgrades[base - 1]
    if (recruit) {
      assert.ok(buyUpgrade(progress, recruit.id))
      assert.ok(progress.loadout.includes(recruit.type))
    }
    assert.ok(stars(progress) >= 0)
    assert.deepEqual(validateProgress(progress), progress)
  }
  assert.equal(clearedBases(progress), 8)
  assert.equal(unlockedWarriors(progress).length, 8)
})

test('replay pays only improved grade delta and one-time achievements', () => {
  const progress = newProgress()
  assert.equal(awardVictory(progress, battle(1)).starsEarned, 5)
  buyUpgrade(progress, 'warrior-1')
  assert.equal(awardVictory(progress, battle(1)).starsEarned, 0)
  const top = awardVictory(progress, perfect(1))
  assert.equal(top.grade, 'S')
  assert.equal(top.score, 1000)
  assert.equal(top.rankDelta, 4)
  assert.equal(top.earned.length, 3)
  assert.equal(awardVictory(progress, perfect(1)).starsEarned, 0)
  assert.equal(awardVictory(progress, battle(1)).best.grade, 'S')
})

test('67-star full workshop remains affordable with perfect campaign; tiers apply their exact bonuses', () => {
  const progress = newProgress()
  assert.equal(upgrades.reduce((sum, node) => sum + node.cost, 0), 67)
  for (let base = 1; base <= 8; base++) {
    awardVictory(progress, perfect(base))
    if (warriorUpgrades[base - 1]) assert.ok(buyUpgrade(progress, warriorUpgrades[base - 1].id))
  }
  assert.equal(achievements.every(item => progress.achievements.includes(item.id)), true)
  assert.equal(buyUpgrade(progress, 'arsenal'), false)
  for (const node of passiveBranches.flat()) assert.equal(buyUpgrade(progress, node.id), true)
  assert.equal(stars(progress), 5)
  const options = battleOptions(progress, 8)
  assert.equal(options.bonusCoins, 40)
  assert.equal(options.bonusHP, 55)
  assert.ok(Math.abs(options.damageBonus - .30) < 1e-10)
  assert.equal(setLoadout(progress, [0, 0, 3]), false)
  assert.ok(setLoadout(progress, [3, 5, 7]))
  assert.deepEqual(battleOptions(progress, 8).loadout, [3, 5, 7])
  assert.deepEqual(battleOptions(progress, 2).loadout, [0, 2, 1])
  assert.deepEqual(validateProgress(progress), progress)
})

test('versioned storage restores guided purchase and rejects corrupted economy and unknown versions', () => {
  const storage = store()
  const progress = newProgress()
  awardVictory(progress, battle(1))
  assert.equal(saveProgress(progress, storage), true)
  assert.deepEqual(loadProgress(storage), progress)
  assert.equal(pendingBruiser(loadProgress(storage)), true)
  const corrupted = { version: 1, records: [{ score: 200 }, { score: 200 }], owned: ['warrior-1', 'supply', 'walls', 'drill', 'warrior-5'], achievements: ['fake'], loadout: [7, 7, 7] }
  storage.setItem(SAVE_KEY, JSON.stringify(corrupted))
  const repaired = loadProgress(storage)
  assert.deepEqual(repaired.owned, ['warrior-1'])
  assert.ok(canBuyUpgrade(repaired, 'warrior-3'))
  assert.deepEqual(repaired.loadout, [0, 2, 1])
  storage.setItem(SAVE_KEY, '{')
  assert.deepEqual(loadProgress(storage), newProgress())
  storage.setItem(SAVE_KEY, JSON.stringify({ ...progress, version: 12 }))
  assert.deepEqual(loadProgress(storage), newProgress())
  const denied = { getItem() { throw Error('denied') }, setItem() { throw Error('denied') } }
  assert.deepEqual(loadProgress(denied), newProgress())
  assert.equal(saveProgress(progress, denied), false)
  assert.equal(pendingBruiser(progress), true)
})

test('scores span D through S, scale to short battles, and count damage taken', () => {
  assert.deepEqual([200, 450, 600, 850, 970].map(gradeFor), ['D', 'C', 'B', 'A', 'S'])
  assert.deepEqual([449, 599, 849, 969].map(gradeFor), ['D', 'C', 'B', 'A'])
  const first = scoreVictory(perfect(1))
  const repaired = scoreVictory({ ...perfect(1), damageTaken: 70 })
  const late = scoreVictory({ ...perfect(1), base: 8 })
  assert.equal(first.score, 1000)
  assert.ok(repaired.breakdown.protection < first.breakdown.protection)
  assert.ok(late.breakdown.merge < first.breakdown.merge)
  assert.ok(late.breakdown.style < first.breakdown.style)
  assert.ok(scoreTargets.every((_, index) => scoreVictory(perfect(index + 1)).grade === 'S'))
  assert.equal(scoreVictory({ ...perfect(1), peakLevel: 4 }).grade, 'S')
  assert.ok(scoreVictory({ ...perfect(1), style: undefined, overdrives: undefined }).score > 0)
  // Healthy arcade playtest counts: quicker recruitment outperforms slower recruitment in all three bases.
  for (const [base, fastMerges, slowMerges, overdrives] of [[1, 19, 11, 2], [2, 22, 14, 3], [4, 28, 19, 4]]) {
    const healthy = { ...battle(base), hp: 100, damageTaken: 0, peakLevel: 4, overdrives }
    assert.equal(scoreVictory({ ...healthy, merges: fastMerges }).grade, 'S')
    assert.equal(scoreVictory({ ...healthy, merges: slowMerges }).grade, 'A')
  }
})

test('legacy v1 grades, recruits, achievements and supply passives survive arcade update', () => {
  const storage = store()
  const legacy = { version: 1, records: [{ score: 980, grade: 'S' }, { score: 850, grade: 'A' }, { score: 700, grade: 'B' }, null, null, null, null, null], owned: ['warrior-1', 'supply', 'warrior-3'], achievements: ['first', 'fusion', 'overdrive'], loadout: [0, 2, 3] }
  storage.setItem(SAVE_KEY, JSON.stringify(legacy))
  const restored = loadProgress(storage)
  assert.deepEqual(restored, legacy)
  assert.equal(battleOptions(restored, 1).bonusCoins, 10)
  assert.equal(battleOptions(restored, 3).bonusCoins / 20, .5)
  assert.match(passiveBranches[0][0].detail, /0\.5 starting charge/)
  assert.equal(awardVictory(restored, battle(1)).starsEarned, 0)
})
