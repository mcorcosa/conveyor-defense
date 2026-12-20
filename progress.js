const SAVE_KEY = 'conveyor-campaign-v1'
export { SAVE_KEY }
export const SAVE_VERSION = 1
export const warriorNames = ['Shooter', 'Bruiser', 'Ice', 'Sniper', 'Poison', 'Lightning', 'Trapper', 'Commander']
export const gradeRewards = { D: 4, C: 5, B: 6, A: 7, S: 8 }

const unlock = (type, base, requires = []) => ({ id: `warrior-${type}`, name: warriorNames[type], type, base, requires, cost: 4 })
const passive = (id, name, detail, stat, amount, cost, requires) => ({ id, name, detail, stat, amount, cost, requires })
export const warriorUpgrades = [unlock(1, 1), unlock(3, 2, ['warrior-1']), unlock(4, 3, ['warrior-3']), unlock(5, 4, ['warrior-4']), unlock(6, 5, ['warrior-5']), unlock(7, 6, ['warrior-6'])]
export const passiveBranches = [
  [passive('supply', 'Supply crate', '+0.5 starting charge', 'bonusCoins', 10, 2, ['warrior-1']), passive('stockpile', 'Stockpile', '+0.75 starting charge', 'bonusCoins', 15, 3, ['supply']), passive('arsenal', 'Arsenal', '+0.75 starting charge', 'bonusCoins', 15, 8, ['stockpile'])],
  [passive('walls', 'Reinforced walls', '+15 base HP', 'bonusHP', 15, 2, ['warrior-1']), passive('bastion', 'Bastion', '+20 base HP', 'bonusHP', 20, 3, ['walls']), passive('fortress', 'Fortress', '+20 base HP', 'bonusHP', 20, 9, ['bastion'])],
  [passive('drill', 'Battle drill', '+8% attack damage', 'damageBonus', .08, 2, ['warrior-1']), passive('veterans', 'Veterans', '+12% attack damage', 'damageBonus', .12, 4, ['drill']), passive('elite', 'Elite guard', '+10% attack damage', 'damageBonus', .10, 10, ['veterans'])]
]
export const upgrades = [...warriorUpgrades, ...passiveBranches.flat()]
export const achievements = [
  { id: 'first', name: 'First stand', detail: 'Clear your first base', reward: 1, earned: (game, progress) => clearedBases(progress) >= 1 },
  { id: 'perfect', name: 'Untouchable', detail: 'Finish with full base health', reward: 2, earned: game => game.hp >= game.maxHP && !game.damageTaken },
  { id: 'fusion', name: 'Merge master', detail: 'Make 5 merges or reach warrior level 3', reward: 1, earned: game => game.merges >= 5 || game.peakLevel >= 3 },
  { id: 'overdrive', name: 'Overdrive!', detail: 'Trigger an Overdrive in a victory', reward: 1, earned: game => game.overdrives >= 1 },
  { id: 'all', name: 'World defender', detail: 'Clear all eight bases', reward: 3, earned: (game, progress) => clearedBases(progress) === 8 }
]

export function newProgress() {
  return { version: SAVE_VERSION, records: Array(8).fill(null), owned: [], achievements: [], loadout: [0, 2] }
}

const bounded = (value, min, max) => Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : min
export const gradeThresholds = { D: 200, C: 450, B: 600, A: 850, S: 970 }
export function gradeFor(score) {
  if (score >= gradeThresholds.S) return 'S'
  if (score >= gradeThresholds.A) return 'A'
  if (score >= gradeThresholds.B) return 'B'
  if (score >= gradeThresholds.C) return 'C'
  return 'D'
}
export const scoreTargets = [
  { merges: 16, overdrives: 2 }, { merges: 19, overdrives: 3 },
  { merges: 21, overdrives: 3 }, { merges: 24, overdrives: 4 },
  { merges: 26, overdrives: 4 }, { merges: 28, overdrives: 4 },
  { merges: 30, overdrives: 5 }, { merges: 32, overdrives: 5 }
]

export function scoreVictory(game) {
  const maxHP = Math.max(1, game.maxHP || 100)
  const targets = scoreTargets[game.base - 1] ?? scoreTargets[0]
  const protection = Math.round(250 * bounded(game.hp / maxHP, 0, 1) + 100 * (1 - bounded((game.damageTaken ?? 0) / maxHP, 0, 1)))
  const merge = Math.round(bounded(190 * (game.merges ?? 0) / targets.merges + 60 * bounded(((game.peakLevel ?? 1) - 1) / 3, 0, 1), 0, 250))
  const style = Math.round(bounded(200 * ((game.overdrives ?? 0) + (game.style ?? 0) / 100) / targets.overdrives, 0, 200))
  const breakdown = { victory: 200, protection, merge, style }
  const score = Object.values(breakdown).reduce((sum, part) => sum + part, 0)
  return { score, grade: gradeFor(score), breakdown }
}

export function clearedBases(progress) {
  const next = progress.records.findIndex(record => !record)
  return next < 0 ? 8 : next
}

export function unlockedWarriors(progress) {
  return [0, 2, ...warriorUpgrades.filter(node => progress.owned.includes(node.id)).map(node => node.type)]
}

export function pendingBruiser(progress) {
  return clearedBases(progress) >= 1 && !progress.owned.includes('warrior-1')
}

export function canLaunch(progress, base) {
  return Number.isInteger(base) && base >= 1 && base <= 8 && base <= clearedBases(progress) + 1 && (base === 1 || !pendingBruiser(progress))
}

export function stars(progress) {
  const rankStars = progress.records.reduce((sum, record) => sum + (record ? gradeRewards[record.grade] : 0), 0)
  const achievementStars = achievements.reduce((sum, achievement) => sum + (progress.achievements.includes(achievement.id) ? achievement.reward : 0), 0)
  const spent = upgrades.reduce((sum, node) => sum + (progress.owned.includes(node.id) ? node.cost : 0), 0)
  return rankStars + achievementStars - spent
}

export function reservedStars(progress) {
  // Each completed base earns at least one full warrior purchase. Passive purchases preserve all currently available warriors.
  return warriorUpgrades.filter(node => node.base <= clearedBases(progress) && !progress.owned.includes(node.id)).reduce((sum, node) => sum + node.cost, 0)
}

export function canBuyUpgrade(progress, id) {
  const node = upgrades.find(item => item.id === id)
  if (!node || progress.owned.includes(id) || !node.requires.every(required => progress.owned.includes(required))) return false
  if (node.type !== undefined) return clearedBases(progress) >= node.base && stars(progress) >= node.cost
  return stars(progress) >= node.cost + reservedStars(progress)
}

export function buyUpgrade(progress, id) {
  if (!canBuyUpgrade(progress, id)) return false
  const node = upgrades.find(item => item.id === id)
  progress.owned.push(id)
  if (node.type !== undefined) {
    // Keep two existing selections by default when introducing a new class.
    const keep = progress.loadout.filter(type => type !== node.type).slice(0, 2)
    progress.loadout = [...keep, node.type]
  }
  return true
}

export function setLoadout(progress, selected) {
  const available = unlockedWarriors(progress)
  const size = Math.min(3, available.length)
  if (!Array.isArray(selected) || selected.length !== size || new Set(selected).size !== size || !selected.every(type => available.includes(type))) return false
  progress.loadout = [...selected]
  return true
}

export function battleOptions(progress, base) {
  if (!canLaunch(progress, base)) return null
  const loadout = base === 1 ? [0, 2] : base === 2 ? [0, 2, 1] : [...progress.loadout]
  const options = { base, loadout, bonusCoins: 0, damageBonus: 0, bonusHP: 0 }
  for (const node of passiveBranches.flat()) {
    if (progress.owned.includes(node.id)) options[node.stat] += node.amount
  }
  return options
}

export function awardVictory(progress, game) {
  if (!canLaunch(progress, game.base)) return null
  const result = scoreVictory(game)
  const previous = progress.records[game.base - 1]
  const rankDelta = Math.max(0, gradeRewards[result.grade] - (previous ? gradeRewards[previous.grade] : 0))
  if (!previous || result.score > previous.score) progress.records[game.base - 1] = { score: result.score, grade: result.grade }
  const earned = []
  for (const achievement of achievements) {
    if (!progress.achievements.includes(achievement.id) && achievement.earned(game, progress)) {
      progress.achievements.push(achievement.id)
      earned.push(achievement)
    }
  }
  const achievementStars = earned.reduce((sum, achievement) => sum + achievement.reward, 0)
  return { ...result, previous, best: progress.records[game.base - 1], rankDelta, earned, starsEarned: rankDelta + achievementStars }
}

export function validateProgress(data) {
  const progress = newProgress()
  if (!data || data.version !== SAVE_VERSION || !Array.isArray(data.records)) return progress
  for (let i = 0; i < progress.records.length; i++) {
    const score = data.records[i]?.score
    if (!Number.isInteger(score) || score < 200 || score > 1000) break
    progress.records[i] = { score, grade: gradeFor(score) }
  }
  if (!clearedBases(progress)) return progress
  progress.achievements = achievements.filter(item => {
    if (item.id === 'first') return true
    if (item.id === 'all') return clearedBases(progress) === 8
    return Array.isArray(data.achievements) && data.achievements.includes(item.id)
  }).map(item => item.id)
  if (Array.isArray(data.owned)) {
    for (const id of data.owned) {
      buyUpgrade(progress, id)
    }
  }
  // Clearing later bases implies the guided Bruiser purchase occurred. Repair an impossible saved suffix safely.
  if (clearedBases(progress) > 1 && !progress.owned.includes('warrior-1')) {
    progress.records.fill(null, 1)
    progress.achievements = progress.achievements.filter(id => id !== 'all')
  }
  setLoadout(progress, data.loadout)
  return progress
}

export function loadProgress(storage) {
  try {
    const target = storage ?? globalThis.localStorage
    return validateProgress(JSON.parse(target?.getItem(SAVE_KEY) ?? 'null'))
  } catch {
    return newProgress()
  }
}

export function saveProgress(progress, storage) {
  try {
    const target = storage ?? globalThis.localStorage
    if (!target) return false
    target.setItem(SAVE_KEY, JSON.stringify(progress))
    return true
  } catch {
    return false
  }
}
