import { bases } from './levels.js'
import { portrait } from './portraits.js'
import {
  achievements, awardVictory, battleOptions, buyUpgrade, canBuyUpgrade, canLaunch,
  clearedBases, gradeThresholds, loadProgress, passiveBranches, pendingBruiser, reservedStars, saveProgress, scoreTargets,
  setLoadout, stars, unlockedWarriors, warriorNames, warriorUpgrades
} from './progress.js'

const warriorDetails = [
  'Rapid ranged attacks', 'Wide ground slam', 'Slows and freezes', 'Piercing long-range shots',
  'Lingering poison', 'Chaining lightning', 'Explosive traps', 'Boosts nearby allies'
]
const scoreParts = [
  ['victory', 'Base secured', 200], ['protection', 'Base protection', 350],
  ['merge', 'Merge prowess', 250], ['style', 'Combat Style', 200]
]

function element(tag, classes, text) {
  const node = document.createElement(tag)
  if (classes) node.className = classes
  if (text !== undefined) node.textContent = text
  return node
}

function button(text, action, classes = '') {
  const node = element('button', `campaign-button ${classes}`, text)
  node.type = 'button'
  node.addEventListener('click', action)
  return node
}

function subheading(text) { return element('h2', 'campaign-subheading', text) }
function gradeBadge(grade) { return element('span', `campaign-grade grade-${grade || 'none'}`, grade || '—') }
function starTag(amount) { return element('span', 'campaign-star-tag', `★ ${amount}`) }

export function createCampaign(beginAttempt) {
  const root = document.getElementById('campaign')
  const progress = loadProgress()
  let storageWarning = false

  function persist() { storageWarning = !saveProgress(progress) }

  function screen(title, subtitle, kind) {
    root.hidden = false
    document.documentElement.classList.add('campaign-open')
    root.className = `campaign-screen campaign-${kind}`
    const shell = element('section', 'campaign-shell')
    const heading = element('header', 'campaign-header')
    const copy = element('div', 'campaign-heading-copy')
    copy.append(element('h1', '', title), element('p', '', subtitle))
    heading.append(copy, starTag(stars(progress)))
    shell.append(heading)
    if (storageWarning) shell.append(element('p', 'campaign-storage-note', 'Progress is available for this session. Device storage is unavailable.'))
    root.replaceChildren(shell)
    root.scrollTop = 0
    return shell
  }

  function launch(base) {
    const options = battleOptions(progress, base)
    if (!options) return
    root.hidden = true
    document.documentElement.classList.remove('campaign-open')
    beginAttempt(options)
  }

  function map() {
    if (pendingBruiser(progress)) { workshop(2); return }
    const done = clearedBases(progress)
    const shell = screen('Campaign map', `${done} / 8 bases secured`, 'map')
    const layout = element('div', 'campaign-map-grid')
    for (let i = 1; i <= 8; i++) {
      const base = bases[i - 1]
      const record = progress.records[i - 1]
      const available = canLaunch(progress, i)
      const node = button('', () => chooseBase(i), `campaign-map-node map-position-${i} ${record ? 'secured' : available ? 'next-base' : 'locked-base'}`)
      node.disabled = !available
      node.setAttribute('aria-label', `Base ${i}, ${base.name}, ${record ? `best grade ${record.grade}, score ${record.score}, replay` : available ? 'deploy' : 'locked'}`)
      const terrain = element('div', `campaign-terrain terrain-${base.theme}`)
      const fortress = element('span', 'campaign-fortress')
      fortress.append(element('i', 'tower left'), element('i', 'campaign-gate'), element('i', 'tower right'), element('i', 'campaign-standard'))
      terrain.append(element('span', 'campaign-map-number', `${i}`), fortress, gradeBadge(record?.grade))
      const caption = element('span', 'campaign-map-caption')
      caption.append(element('strong', '', base.name), element('small', '', record ? `Replay · ${record.score}` : available ? i === 2 ? 'Bruiser joins you' : 'Deploy' : 'Locked'))
      node.append(terrain, caption)
      layout.append(node)
    }
    shell.append(layout)
    const actions = element('div', 'campaign-actions')
    if (done) actions.append(button('Workshop', () => workshop(Math.min(done + 1, 8)), 'campaign-primary'))
    actions.append(button('Achievements', showAchievements, 'campaign-secondary'))
    shell.append(actions)
  }

  function chooseBase(base) {
    if (!canLaunch(progress, base)) return
    if (base <= 2) { launch(base); return }
    const available = unlockedWarriors(progress)
    const selected = [...progress.loadout]
    const shell = screen(bases[base - 1].name, `Base ${base} · Choose 3 warriors for this attempt`, 'loadout')
    shell.append(element('p', 'campaign-base-tip', bases[base - 1].tip))
    const grid = element('div', 'campaign-loadout-grid')
    const counter = element('p', 'campaign-loadout-count')
    let deploy
    function update() {
      counter.textContent = `${selected.length} / 3 selected${selected.length === 3 ? ' – Ready!' : ''}`
      for (const card of grid.children) {
        const picked = selected.includes(Number(card.dataset.type))
        card.setAttribute('aria-pressed', String(picked))
        card.classList.toggle('picked', picked)
        card.disabled = !picked && selected.length === 3
      }
      deploy.disabled = selected.length !== 3
    }
    for (const type of available) {
      const card = button('', () => {
        const index = selected.indexOf(type)
        if (index >= 0) selected.splice(index, 1)
        else if (selected.length < 3) selected.push(type)
        update()
      }, 'campaign-loadout-card')
      card.dataset.type = type
      card.append(portrait(type), element('strong', '', warriorNames[type]), element('small', '', warriorDetails[type]))
      grid.append(card)
    }
    const actions = element('div', 'campaign-actions')
    deploy = button('Deploy squad', () => {
      if (!setLoadout(progress, selected)) return
      persist()
      launch(base)
    }, 'campaign-primary')
    actions.append(button('Back to map', map, 'campaign-secondary'), deploy)
    shell.append(counter, grid, actions)
    update()
  }

  function achievementList() {
    const list = element('div', 'campaign-achievement-list')
    for (const entry of achievements) {
      const earned = progress.achievements.includes(entry.id)
      const item = element('article', `campaign-achievement ${earned ? 'achievement-earned' : ''}`)
      item.append(element('span', 'campaign-achievement-icon', earned ? '★' : '☆'))
      const copy = element('div', 'campaign-achievement-copy')
      copy.append(element('strong', '', entry.name), element('small', '', entry.detail))
      item.append(copy, element('span', 'campaign-achievement-reward', earned ? 'Earned' : `+${entry.reward} ★`))
      list.append(item)
    }
    return list
  }

  function showAchievements() {
    const shell = screen('Achievements', `${progress.achievements.length} / ${achievements.length} earned`, 'achievements')
    shell.append(achievementList())
    const actions = element('div', 'campaign-actions')
    actions.append(button('Back to map', map, 'campaign-secondary'))
    shell.append(actions)
  }

  function upgradeCard(node, nextBase, guided = false) {
    const owned = progress.owned.includes(node.id)
    const available = canBuyUpgrade(progress, node.id)
    const type = node.type
    const card = button('', () => {
      if (!buyUpgrade(progress, node.id)) return
      persist()
      workshop(nextBase, !guided)
    }, `campaign-upgrade-card ${owned ? 'upgrade-owned' : available ? 'upgrade-ready' : 'upgrade-locked'}${guided ? ' guided-upgrade' : ''}`)
    card.disabled = !available
    if (type !== undefined) card.append(portrait(type))
    else card.append(element('span', 'campaign-passive-icon', { bonusHP: '♥', bonusCoins: '●', damageBonus: '⚔' }[node.stat]))
    card.append(element('strong', '', node.name), element('small', '', type === undefined ? node.detail : warriorDetails[type]))
    let label = owned ? 'Unlocked' : `${node.cost} ★`
    if (!owned && node.base && clearedBases(progress) < node.base) label = `Clear Base ${node.base}`
    else if (!owned && !node.requires.every(required => progress.owned.includes(required))) label = 'Requires prior upgrade'
    card.append(element('span', 'campaign-upgrade-cost', label))
    return card
  }

  function workshop(nextBase, preserveScroll = false) {
    const guided = pendingBruiser(progress)
    const offset = preserveScroll ? root.scrollTop : 0
    const shell = screen('Workshop', guided ? 'Your first permanent upgrade is ready!' : 'Permanent upgrades for every base', 'workshop')
    if (guided) {
      const focus = element('div', 'campaign-guided-focus')
      const copy = element('div', 'campaign-guided-copy')
      copy.append(subheading('Unlock the Bruiser'), element('p', '', 'A ground-slam warrior joins your squad. Spend your victory stars to try him in Base 2.'), element('p', '', 'Tap his card to recruit him.'))
      focus.append(copy, upgradeCard(warriorUpgrades[0], 2, true))
      shell.append(focus)
      return
    }
    const actions = element('div', 'campaign-actions campaign-workshop-actions')
    actions.append(button('Campaign map', map, 'campaign-secondary'))
    if (canLaunch(progress, nextBase) && nextBase > clearedBases(progress)) actions.append(button(`Deploy to Base ${nextBase}`, () => chooseBase(nextBase), 'campaign-primary'))
    shell.append(actions)
    const warriorPath = element('div', 'campaign-warrior-path')
    const first = element('article', 'campaign-passive-start')
    first.append(element('strong', '', 'Squad'), element('small', '', 'Shooter + Ice'))
    warriorPath.append(first)
    for (const node of warriorUpgrades) warriorPath.append(upgradeCard(node, nextBase))
    shell.append(subheading('Recruit warriors'), warriorPath, subheading('Train your squad'))
    const branches = element('div', 'campaign-passive-branches')
    for (const upgrades of passiveBranches) {
      const branch = element('div', 'campaign-passive-branch')
      branch.append(...upgrades.map(node => upgradeCard(node, nextBase)))
      branches.append(branch)
    }
    shell.append(branches)
    const reserve = reservedStars(progress)
    if (reserve) shell.append(element('p', 'campaign-reserve-note', `★ ${reserve} reserved for available warrior recruits.`))
    root.scrollTop = offset
  }

  function victory(game) {
    const result = awardVictory(progress, game)
    if (!result) { map(); return }
    persist()
    const finalClear = game.base === 8
    const shell = screen(finalClear ? 'All 8 bases secured!' : 'Victory!', `${bases[game.base - 1].name} secured`, 'victory')
    const score = element('div', 'campaign-victory-score')
    const medal = gradeBadge(result.grade)
    medal.classList.add('victory-medal')
    const total = element('div', 'campaign-score-total')
    total.append(element('small', '', 'Battle score'), element('strong', '', result.score), element('span', '', `Best ${result.best.grade} · ${result.best.score}`))
    score.append(medal, total)
    shell.append(score)
    const breakdown = element('div', 'campaign-breakdown')
    for (const [id, label, maximum] of scoreParts) {
      const row = element('div', 'campaign-score-row')
      const meter = element('div', 'campaign-score-meter')
      const fill = element('i', `score-${id}`)
      fill.style.width = `${100 * result.breakdown[id] / maximum}%`
      meter.append(fill)
      row.append(element('span', '', label), meter, element('strong', '', `${result.breakdown[id]} / ${maximum}`))
      breakdown.append(row)
    }
    shell.append(breakdown)
    const reward = element('div', 'campaign-reward')
    reward.append(element('strong', '', `+${result.starsEarned} ★`))
    const rewardCopy = element('div', 'campaign-reward-copy')
    let improvement = `First grade reward +${result.rankDelta} ★`
    if (result.previous) {
      if (result.rankDelta) improvement = `${result.previous.grade} → ${result.grade}! Grade upgrade +${result.rankDelta} ★`
      else if (result.score > result.previous.score) improvement = `New best! +${result.score - result.previous.score} score`
      else improvement = result.best.grade === 'S' ? 'Top rank retained.' : 'Best grade retained.'
    }
    rewardCopy.append(element('strong', '', improvement))
    for (const entry of result.earned) rewardCopy.append(element('small', '', `${entry.name} unlocked · +${entry.reward} ★`))
    reward.append(rewardCopy)
    shell.append(reward)
    if (result.best.grade !== 'S') {
      const higherGrade = Object.keys(gradeThresholds).find(grade => gradeThresholds[grade] > result.best.score)
      const targets = scoreTargets[game.base - 1]
      shell.append(element('p', 'campaign-improve-tip', `Reach ${higherGrade} at ${gradeThresholds[higherGrade]} score to earn +1 ★. Protect HP, merge toward ${targets.merges}+ and trigger ${targets.overdrives} Overdrives.`))
    }
    if (finalClear) {
      const topRanks = progress.records.filter(record => record?.grade === 'S').length
      shell.append(element('p', 'campaign-improve-tip', topRanks === 8 ? 'S ranks · 8 / 8! Every base has the top rank.' : `S ranks · ${topRanks} / 8. Replay bases to reach S everywhere!`))
    }
    const actions = element('div', 'campaign-actions')
    if (pendingBruiser(progress)) actions.append(button('Unlock Bruiser', () => workshop(2), 'campaign-primary'))
    else {
      actions.append(button('Campaign map', map, 'campaign-secondary'))
      actions.append(button('Workshop', () => workshop(Math.min(clearedBases(progress) + 1, 8)), 'campaign-primary'))
    }
    shell.append(actions, subheading('Achievements'), achievementList())
  }

  function boot() {
    if (pendingBruiser(progress)) workshop(2)
    else if (clearedBases(progress)) map()
    else launch(1)
  }

  return { boot, map, victory, active: () => !root.hidden }
}
