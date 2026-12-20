import { newGame, startWave, tick, classes, canQueue, enqueue, dragBelt, releaseBelt, reverseBelt, sell, sellValue, price, totalWaves, slotPosition, maxLevel, radius, reach, damageRange, criticalChance, criticalMultiplier, attackInterval, mergeDamage, abilityText } from './battle.js'
import { createStage } from './stage.js'
import { bases } from './levels.js'
import { portrait } from './portraits.js'
import { createCampaign } from './campaign.js'

const el = id => document.getElementById(id)
const world = el('world')
let game = newGame()
let attemptOptions = { base: 1 }
let waveSnapshot = null
let retryUsed = false
let snapshotTutorialFlicked = false
let snapshotMergeDelay = null
const campaign = createCampaign(options => beginAttempt(options))
const stage = createStage(world)
let paused = false
let gesture = null
let selectedCard = -1
let selectedUnit = null
let inspectionKey = ''
let time = 0
let muted = false
try { muted = localStorage.getItem('conveyor-muted') === 'yes' } catch {}
let audio
let nextPop = 0
let nextDamage = 0
function unlock() {
  if (!window.AudioContext || muted) return
  audio ??= new AudioContext()
  if (audio.state === 'suspended') audio.resume().catch(() => {})
}
function cue(start, end, length = .1, volume = .055, delay = 0) {
  if (!audio || muted || audio.state !== 'running') return
  const oscillator = audio.createOscillator()
  const envelope = audio.createGain()
  const at = audio.currentTime + delay
  oscillator.type = 'triangle'
  oscillator.frequency.setValueAtTime(start, at)
  oscillator.frequency.exponentialRampToValueAtTime(end, at + length)
  envelope.gain.setValueAtTime(volume, at)
  envelope.gain.exponentialRampToValueAtTime(.0001, at + length)
  oscillator.connect(envelope).connect(audio.destination)
  oscillator.start(at)
  oscillator.stop(at + length)
}
function updateMute() {
  el('mute').textContent = muted ? 'Sound off' : 'Sound on'
}
el('mute').onclick = () => {
  muted = !muted
  try { localStorage.setItem('conveyor-muted', muted ? 'yes' : 'no') } catch {}
  updateMute()
  unlock()
}
updateMute()
document.addEventListener('pointerdown', unlock)

const cards = Array.from({ length: 3 }, (_, i) => {
  const button = document.createElement('button')
  button.className = 'card'
  button.dataset.card = i
  el('shop').append(button)
  return button
})
const badges = game.slots.map(() => {
  const badge = document.createElement('div')
  badge.className = 'label level shield'
  el('labels').append(badge)
  return badge
})
const steps = Array.from({ length: totalWaves }, () => {
  const step = document.createElement('i')
  el('track').append(step)
  return step
})
function ready() {
  return !campaign.active() && (game.phase === 'prep' || game.phase === 'battle')
}
function hasAttacker() {
  return game.slots.some(unit => unit && unit.type !== 7) || game.queue.some(type => type !== 7)
}
function canPurchase(card) {
  return (game.offers[card] !== 7 || hasAttacker()) && canQueue(game, card)
}
function canSell(index) {
  const unit = game.slots[index]
  return Boolean(unit && game.slots.some((other, i) => i !== index && other && (unit.type === 7 || other.type !== 7)))
}
function clearSelection() {
  selectedCard = -1
  selectedUnit = null
}
function selectOffer(index) {
  selectedUnit = null
  selectedCard = index
}
const number = value => String(Math.round(value * 100) / 100)
function refreshInspection() {
  if (!ready() || paused) clearSelection()
  if (selectedUnit && !game.slots.includes(selectedUnit)) selectedUnit = null
  if (!(selectedCard in game.offers)) selectedCard = -1
  const unit = selectedCard >= 0 ? { type: game.offers[selectedCard], level: 1, damageBonus: game.damageBonus, overdrive: game.overdrive > 0 } : selectedUnit
  const sellIndex = game.slots.indexOf(selectedUnit)
  const sellable = selectedUnit && canSell(sellIndex)
  const key = unit ? `${unit.type}/${unit.level}/${unit.damageBonus}/${unit.commanderBuff}/${unit.overdrive}/${selectedCard}/${Boolean(sellable)}` : ''
  if (key === inspectionKey) return
  inspectionKey = key
  const panel = el('inspection')
  const wasHidden = panel.hidden
  const oldHeight = panel.getBoundingClientRect().height
  panel.hidden = !unit
  el('inspect-sell').hidden = !selectedUnit
  el('inspect-sell').disabled = !sellable
  if (selectedUnit) el('inspect-sell').textContent = sellable ? `Sell for ${sellValue(selectedUnit)} coins` : 'Keep at least one attacker'
  if (unit) {
    const level = unit.level
    const support = unit.type === 7
    panel.style.setProperty('--inspect-color', classes[unit.type].color)
    el('inspect-name').textContent = classes[unit.type].name
    el('inspect-level').textContent = 'Lv ' + level
    el('inspect-damage').textContent = support ? '—' : damageRange(unit).join('–')
    el('inspect-range').textContent = number(reach(unit))
    el('inspect-rate').textContent = support ? '—' : number(1 / attackInterval(unit))
    el('inspect-crit').textContent = support ? 'Support class' : `Crit ${number(100 * criticalChance)}% • ×${criticalMultiplier} damage`
    el('inspect-ability').textContent = abilityText(unit)
    const result = { ...unit, level: level + 1 }
    el('inspect-merge').textContent = level < maxLevel
      ? `Lv ${result.level} merge blast • ${mergeDamage(result)} damage within ${number(reach(result))}.`
      : 'Max level • No further merges.'
  }
  if (wasHidden !== panel.hidden || panel.getBoundingClientRect().height !== oldHeight) layoutStage()
}
let messageUntil = 0
function message(text) {
  el('hint').textContent = text
  messageUntil = performance.now() + 1800
}
function offerHint(card) {
  if (game.offers[card] === 7 && !hasAttacker()) return 'Recruit an attacker first. Commander buffs your squad.'
  if (game.coins < price) return 'Need ' + price + ' coins to recruit'
  if (game.queue.length >= 3) return 'Queue full • Wait for the next warrior to board'
  if (!canQueue(game, card)) return 'Belt full · Wait for a merge or sell a warrior'
  return `Tap to recruit ${classes[game.offers[card]].name} · Hold for stats`
}
function tutorialOffer() {
  if (game.base === 2 && !hasAttacker()) return game.offers.indexOf(1)
  const step = tutorialStep()
  return step?.kind === 'offer' ? step.card : -1
}
const guideHand = el('tutorial-hand')
const activePointers = new Set()
const guideMotionPreference = window.matchMedia?.('(prefers-reduced-motion: reduce)')
let guideControls = []
let guideStart
let guideHeight = 0
let guideKey = ''
let guideSince = 0
let guideText = ''
let tutorialFlicked = false
let firstMergeAt = null
function tutorialStep() {
  if (game.base !== 1 || !ready() || paused || selectedUnit || selectedCard >= 0 || gesture || activePointers.size || document.hidden) return null
  const { slots, offers, queue } = game
  if (game.wave === 1 && game.phase === 'prep') {
    if (slots.some(unit => unit?.type === 2) || queue.includes(2)) return null
    const ice = offers.indexOf(2)
    return ice >= 0 && canPurchase(ice) ? { kind: 'offer', card: ice, text: 'Ice unlocked! Tap Ice to slow enemies.' } : null
  }
  const shooter = offers.indexOf(0)
  const canRecruit = shooter >= 0 && canPurchase(shooter)
  if (game.wave === 0) {
    if (!hasAttacker()) return canRecruit ? { kind: 'offer', card: shooter, text: 'Defend your base! Tap Shooter to recruit.' } : null
    return { kind: 'start', text: 'Tap Start wave to defend your base!' }
  }
  if (game.wave === 1 && game.phase === 'battle') {
    const shooters = slots.filter(unit => unit?.type === 0).length + queue.filter(type => type === 0).length
    if (game.merges === 0 && shooters < 2 && canRecruit) return { kind: 'offer', card: shooter, text: 'Tap Shooter again. Matches merge at the gate!' }
    if (game.merges === 0) return { kind: 'wait', text: 'Matching warriors merge at the gate automatically.' }
    if (firstMergeAt === null || time - firstMergeAt < 1.1) return { kind: 'wait', text: 'Merge complete! Your warrior grew stronger.' }
    if (!tutorialFlicked && !game.spinning) return { kind: 'flick' }
  }
  return null
}
function updateTutorial(now = performance.now()) {
  if (game.base === 1 && game.merges > 0 && firstMergeAt === null) firstMergeAt = time
  const step = tutorialStep()
  if (!step) {
    if (!guideHand.hidden) guideHand.hidden = true
    guideText = guideKey = ''
    return
  }
  const key = `${step.kind}/${step.card}`
  if (key !== guideKey) {
    guideKey = key
    guideSince = now
  }
  if (step.kind === 'wait') {
    guideText = step.text
    if (!guideHand.hidden) guideHand.hidden = true
    return
  }
  let point, action = 'tap', text = step.text
  if (step.kind === 'offer') point = guideControls[step.card]
  else if (step.kind === 'start') point = guideStart
  else {
    const reduceGuideMotion = guideMotionPreference?.matches ?? false
    const elapsed = (now - guideSince) % 2100
    const progress = reduceGuideMotion ? 0 : Math.max(0, Math.min(1, (elapsed - 450) / 350))
    const angle = .35 + progress * 1.5
    point = stage.project(Math.cos(angle) * radius, .25, Math.sin(angle) * radius)
    action = reduceGuideMotion ? 'press' : elapsed < 450 ? 'press' : elapsed < 800 ? 'drag' : 'release'
    text = reduceGuideMotion ? 'Flick the belt to bring warriors around.' : action === 'press' ? 'Hold the belt.' : action === 'drag' ? 'Swipe around the ring.' : 'Flick to bring your warriors around!'
  }
  guideText = text
  if (!point) { guideHand.hidden = true; return }
  const above = step.kind === 'start' || point.x > hitWidth - 68 || point.y > hitBottom - 64
  const rightward = (step.kind === 'offer' && point.x <= hitWidth - 68) || (step.kind === 'start' && guideStart.away)
  const side = rightward
    ? point.y > guideHeight - 76 ? 'right' : 'below'
    : above ? 'above' : 'below'
  if (guideHand.dataset.side !== side) guideHand.dataset.side = side
  if (guideHand.dataset.action !== action) guideHand.dataset.action = action
  if (guideHand.dataset.step !== step.kind) guideHand.dataset.step = step.kind
  const transform = `translate3d(${Math.round(point.x)}px, ${Math.round(point.y)}px, 0)`
  if (guideHand.style.transform !== transform) guideHand.style.transform = transform
  if (guideHand.hidden) guideHand.hidden = false
}
function hint() {
  el('hint').classList.toggle('spinning', game.spinning)
  if (performance.now() < messageUntil) return
  if (game.spinning) {
    const text = game.phase === 'battle' ? 'SPIN ATTACK! Repel nearby foes once · Firing paused' : 'FAST SPIN · Bring warriors to the gate'
    if (el('hint').textContent !== text) el('hint').textContent = text
    return
  }
  let text = 'Tap to buy · Hold for stats · Same type + level merge'
  const tutorial = tutorialOffer()
  if (gesture?.moving && gesture.card < 0) {
    text = 'Release to flick · Fast spins pause firing'
  } else if (guideText) {
    text = guideText
  } else if (selectedCard >= 0) {
    text = offerHint(selectedCard)
  } else if (!hasAttacker()) {
    text = game.base === 2 && tutorial >= 0 && canPurchase(tutorial)
      ? 'Try Bruiser! Tap to recruit a group-slam warrior.'
      : 'Defend your base! Tap an attacking warrior to recruit.'
  } else if (game.queue.length >= 3) text = 'Queue full · Warriors board automatically'
  if (el('hint').textContent !== text) el('hint').textContent = text
}
let layoutKey = ''
let styleKey = ''
function refreshStyle() {
  const value = Math.max(0, Math.min(100, Math.round(game.style)))
  const active = game.overdrive > 0
  const label = active ? `OVERDRIVE ${Math.ceil(game.overdrive)}s` : `STYLE ${value}%`
  if (styleKey === label) return
  styleKey = label
  if (el('style-label').textContent !== label) el('style-label').textContent = label
  el('style-meter').classList.toggle('overdrive', active)
  el('style-meter').setAttribute('aria-valuenow', active ? 100 : value)
  el('style-meter').setAttribute('aria-valuetext', label)
  el('style-fill').style.width = (active ? 100 : value) + '%'
}
function refreshQueue() {
  const status = el('queue-status')
  const text = `QUEUE ${game.queue.length} / 3`
  if (status.textContent !== text) status.textContent = text
  status.classList.toggle('full', game.queue.length >= 3)
}
function refresh() {
  refreshInspection()
  el('hp').style.width = Math.max(0, 100 * game.hp / game.maxHP) + '%'
  el('health').textContent = `${Math.ceil(game.hp)} / ${game.maxHP}`
  el('coins').textContent = game.coins
  const base = bases[game.base - 1]
  el('base-name').textContent = `${game.base}. ${base.name}`
  const wave = game.phase === 'prep' ? game.wave + 1 : game.wave
  el('wave').textContent = 'WAVE ' + wave + ' / ' + totalWaves
  steps.forEach((step, i) => { step.className = i + 1 === wave ? 'current' : i < wave ? 'done' : '' })
  const fighting = game.phase === 'battle'
  const launch = el('start')
  launch.disabled = game.phase !== 'prep' || !hasAttacker()
  launch.classList.toggle('fighting', fighting)
  launch.firstElementChild.hidden = fighting
  launch.lastElementChild.textContent = fighting ? 'In battle' : game.wave ? 'Next wave' : 'Start wave'
  const upcoming = base.waves[fighting ? game.wave : game.wave + (game.phase === 'prep' ? 0 : -1)]
  el('preview').hidden = !upcoming
  el('preview-title').textContent = fighting ? 'Next' : 'Incoming'
  el('preview-text').textContent = upcoming ? `${upcoming.count} foes · ${upcoming.preview}` : ''
  const repair = el('repair')
  repair.hidden = game.phase !== 'prep' || game.wave === 0
  repair.disabled = game.coins < 20 || game.hp >= game.maxHP
  el('intel').hidden = el('preview').hidden && repair.hidden
  el('arrow').style.transform = 'scaleX(' + game.direction + ')'
  refreshQueue()
  const tutorial = tutorialOffer()
  cards.forEach((card, i) => {
    const type = game.offers[i]
    card.hidden = type === undefined
    card.setAttribute('aria-pressed', String(i === selectedCard))
    if (card.hidden) return
    if (card.dataset.type !== String(type)) {
      card.dataset.type = type
      const { name, color, dark } = classes[type]
      card.style.setProperty('--color', color)
      card.style.setProperty('--dark', dark)
      card.innerHTML = '<strong>' + name + '</strong><div class="cost"><i class="coin"></i>' + price + '</div>'
      card.firstElementChild.after(portrait(type))
      card.setAttribute('aria-label', 'Recruit ' + name + ' for ' + price + ' coins. Hold to inspect.')
    }
    card.classList.toggle('unavailable', !canPurchase(i))
    card.classList.toggle('tutorial', i === tutorial && selectedCard < 0 && canPurchase(i))
  })
  refreshStyle()
  if (!ready() || paused) {
    endDrag()
    el('title').textContent = paused ? 'Paused' : game.phase === 'won' ? 'Base defended!' : 'Base overrun'
    el('subtitle').textContent = 'Wave ' + wave + ' / ' + totalWaves + '  •  ' + game.kills + ' defeated'
    el('resume').hidden = !paused
    el('retry').hidden = retryUsed || !waveSnapshot || !(game.phase === 'battle' || game.phase === 'lost')
    el('restart').textContent = 'Restart base'
  }
  const inCampaign = campaign.active()
  el('overlay').hidden = inCampaign || ready() && !paused
  el('controls').inert = el('hud').inert = inCampaign || !el('overlay').hidden
  const key = `${game.base}/${game.phase}/${game.wave}/${el('intel').hidden}/${repair.hidden}`
  if (layoutKey !== key) {
    layoutKey = key
    layoutStage()
  }
  updateTutorial()
  hint()
}
function place(label, pos, height) {
  const point = stage.project(pos.x, height, pos.z)
  label.style.left = point.x + 'px'
  label.style.top = point.y + 'px'
}
let mergeFeedback = null
let mergeCalloutLayout = { compact: false, top: 100 }
function positionMergeCallout(label) {
  const { compact, top } = mergeCalloutLayout
  const parent = el(compact ? 'controls' : 'labels')
  if (label.parentNode !== parent) parent.append(label)
  label.classList.toggle('compact', compact)
  label.style.left = '50%'
  label.style.top = `${top}px`
  el('hint').classList.toggle('merge-notice', compact)
}
function clearMergeCallout() {
  if (mergeFeedback) mergeFeedback.label.remove()
  mergeFeedback = null
  el('hint').classList.remove('merge-notice')
}
function pop(text, type) {
  clearMergeCallout()
  const label = document.createElement('div')
  label.className = 'label pop upgrade'
  label.style.background = classes[type].dark
  label.textContent = text
  positionMergeCallout(label)
  label.onanimationend = () => {
    if (mergeFeedback?.label === label) clearMergeCallout()
    else label.remove()
  }
  return label
}
// Keep one readout per struck monster. Simultaneous hits add up instead of
// drawing several numbers over the same target.
const hits = new Map()
let hitTop = 0
let hitBottom = Infinity
let hitWidth = 0
function damageLabel(value) {
  return String(value >= 10 ? Math.round(value) : value > 0 ? Math.max(.1, Math.round(value * 10) / 10) : 0)
}
function showHit(foe, damage, critical) {
  let entry = hits.get(foe)
  if (!entry) {
    const root = document.createElement('div')
    root.className = 'enemy-hit'
    const numbers = document.createElement('strong')
    const normal = document.createElement('span')
    const crit = document.createElement('span')
    crit.className = 'critical'
    numbers.append(normal, crit)
    const bar = document.createElement('i')
    root.append(numbers, bar)
    el('labels').append(root)
    entry = { root, numbers, normal, crit, bar, normalDamage: 0, criticalDamage: 0, at: time, offsetX: 0, offsetY: 0 }
    hits.set(foe, entry)
  }
  if (time - entry.at >= .14) {
    entry.normalDamage = 0
    entry.criticalDamage = 0
    entry.offsetX = entry.offsetY = 0
  }
  if (critical) entry.criticalDamage += damage
  else entry.normalDamage += damage
  entry.at = time
  const head = stage.project(foe.x, foe.size * 1.5 + .32, foe.z)
  entry.below = head.y < hitTop + 43
  entry.root.classList.toggle('below', entry.below)
  entry.normal.hidden = !entry.normalDamage
  entry.normal.textContent = damageLabel(entry.normalDamage)
  entry.crit.hidden = !entry.criticalDamage
  entry.crit.textContent = `CRIT ${damageLabel(entry.criticalDamage)}`
  // Upper-bound Arial digit widths at the CSS maximum size, including stroke and gap.
  entry.numberWidth = 6 + (entry.normalDamage ? 10 * entry.normal.textContent.length : 0) +
    (entry.criticalDamage ? 12 * entry.crit.textContent.length : 0) + (entry.normalDamage && entry.criticalDamage ? 6 : 0)
  entry.bar.hidden = foe.hp <= 0
  entry.bar.style.setProperty('--remaining', Math.max(0, foe.hp / foe.total) * 100 + '%')
}
const hitLanes = [[0, 0], [0, -22], [0, 22], [-38, 0], [38, 0], [-38, -22], [38, -22], [-38, 22], [38, 22], [0, -44], [0, 44], [-76, 0], [76, 0]]
function fitHit(entry, x, y, occupied) {
  const halfWidth = entry.numberWidth / 2
  const margin = Math.min(hitWidth / 2, halfWidth + 4)
  const halfHeight = 11
  let best
  // Keep the previous offset while it still fits, so moving targets do not flicker between lanes.
  for (let lane = -1; lane < hitLanes.length; lane++) {
    const dx = lane < 0 ? entry.offsetX : hitLanes[lane][0]
    const dy = lane < 0 ? entry.offsetY : hitLanes[lane][1]
    const centerX = Math.max(margin, Math.min(x + dx, hitWidth - margin))
    const centerY = Math.max(hitTop + halfHeight, Math.min(y + dy, hitBottom - halfHeight))
    let overlap = 0
    for (const other of occupied) {
      const height = halfHeight + other.halfHeight - Math.abs(centerY - other.centerY)
      if (height <= 0) continue
      const width = halfWidth + other.halfWidth - Math.abs(centerX - other.centerX)
      if (width > 0) overlap += width * height
    }
    if (!best || overlap < best.overlap) best = { centerX, centerY, dx, dy, halfWidth, halfHeight, overlap }
    if (!overlap) break
  }
  entry.offsetX = best.dx
  entry.offsetY = best.dy
  occupied.push(best)
  return best
}
function updateHits() {
  const occupied = []
  for (const [foe, entry] of hits) {
    const age = time - entry.at
    const duration = foe.hp > 0 ? 1.65 : .7
    if (age >= duration) {
      entry.root.remove()
      hits.delete(foe)
      continue
    }
    const onBelt = Math.abs(foe.dist - radius) < 1.3
    const height = entry.below ? -.28 : foe.size * 1.5 + (onBelt ? 1 : .32)
    const point = stage.project(foe.x, height, foe.z)
    const y = entry.below ? Math.max(point.y, hitTop) : Math.min(point.y, hitBottom)
    const x = Math.max(19, Math.min(point.x, hitWidth - 19))
    entry.root.style.left = x + 'px'
    entry.root.style.top = y + 'px'
    if (age < .7) {
      const sign = entry.below ? 1 : -1
      const floatY = sign * 27 * age
      const anchorY = y + sign * 16
      const placement = fitHit(entry, x, anchorY + floatY, occupied)
      entry.numbers.style.left = `calc(50% + ${placement.centerX - x}px)`
      entry.numbers.style.transform = `translate(-50%, ${placement.centerY - anchorY}px)`
    }
    entry.numbers.style.opacity = Math.max(0, Math.min(1, (.7 - age) * 5))
    entry.bar.style.opacity = Math.min(1, (duration - age) * 4)
  }
}
function effects(event, pos, unit, target) {
  if (event === 'hit') {
    showHit(pos, unit, target)
    return
  }
  stage.impact(event, pos, unit, target)
  if (event === 'board') cue(440, 780, .14)
  if (event === 'spin') cue(235, 680, .27, .07)
  if (event === 'kill') {
    if (audio && audio.currentTime >= nextPop) {
      cue(200 + Math.random() * 110, 53, .125, .045)
      nextPop = audio.currentTime + .07
    }
  } else if (event === 'merge') {
    if (game.base === 1 && firstMergeAt === null) firstMergeAt = time
    const power = ['Volley', 'Slam', 'Freeze', 'Pierce', 'Venom', 'Chain', 'Mine', 'Rally'][unit.type]
    const text = `${power} ${unit.level}!`
    if (mergeFeedback && time - mergeFeedback.at < .12 && Math.hypot(pos.x - mergeFeedback.x, pos.z - mergeFeedback.z) < .1) {
      mergeFeedback.count++
      mergeFeedback.at = time
      mergeFeedback.label.textContent = `${text} · ${mergeFeedback.count}× chain`
      mergeFeedback.label.style.background = classes[unit.type].dark
    } else {
      mergeFeedback = { at: time, x: pos.x, z: pos.z, count: 1, label: pop(text, unit.type) }
      cue(170, 35, .43, .14)
      cue(420, 670, .18, .07)
      cue(670, 930, .22, .08, .085)
      cue(960, 1380, .34, .06, .16)
    }
  } else if (event === 'hurt' && time >= nextDamage) {
    nextDamage = time + .19
    el('damage').classList.add('hit')
    cue(110, 40, .21)
  }
}
el('damage').onanimationend = () => el('damage').classList.remove('hit')

function purchase(card) {
  if (!ready() || paused || !canPurchase(card) || !enqueue(game, card)) {
    message(offerHint(card))
    return false
  }
  clearSelection()
  cue(480, 900)
  refresh()
  return true
}
const holdMs = 450
const flickLimit = 7
const flickThreshold = 3.5
const eventTime = e => Number.isFinite(e.timeStamp) ? e.timeStamp : performance.now()
const clampFlick = speed => Math.max(-flickLimit, Math.min(flickLimit, speed))
function angleAt(x, y) {
  const center = stage.project(0, .25, 0)
  const right = stage.project(radius, .25, 0)
  const front = stage.project(0, .25, radius)
  const dx = (x - center.x) / (right.x - center.x)
  const dy = (y - center.y) / (front.y - center.y)
  return Number.isFinite(dx + dy) && Math.hypot(dx, dy) >= .16 ? Math.atan2(dy, dx) : null
}
function endDrag() {
  if (gesture?.card < 0 && gesture.moving || game.draggingBelt) releaseBelt(game, 0, effects)
  gesture = null
}
function showHold(now) {
  if (!gesture || gesture.card < 0 || gesture.moving || gesture.previewed || now - gesture.started < holdMs) return
  gesture.previewed = true
  selectOffer(gesture.card)
  refresh()
}
function dragging(e) {
  if (gesture?.id !== e.pointerId) return
  const now = eventTime(e)
  const { clientX: x, clientY: y } = e
  const startedMoving = !gesture.moving && Math.hypot(x - gesture.startX, y - gesture.startY) >= 7
  if (startedMoving) gesture.moving = true
  if (gesture.card >= 0 || !gesture.moving) return
  if (!startedMoving && Math.hypot(x - gesture.x, y - gesture.y) < 1.5) return
  if (startedMoving) {
    clearSelection()
    refreshInspection()
    gesture.angle = angleAt(gesture.startX, gesture.startY)
  }
  const angle = angleAt(x, y)
  const delta = angle === null || gesture.angle === null ? 0 : Math.atan2(Math.sin(angle - gesture.angle), Math.cos(angle - gesture.angle))
  const elapsed = Math.max(.008, (now - gesture.lastMove) / 1000)
  gesture.velocity = clampFlick(delta / elapsed)
  gesture.settled = false
  gesture.angle = angle
  gesture.lastMove = now
  gesture.lastReceived = performance.now()
  gesture.x = x
  gesture.y = y
  const { direction, coins, merges } = game
  const queued = game.queue.length
  dragBelt(game, delta, gesture.velocity, effects)
  if (Math.abs(gesture.velocity) >= flickThreshold) tutorialFlicked = true
  if (game.direction !== direction || game.coins !== coins || game.merges !== merges || game.queue.length !== queued) refresh()
}
function grab(e) {
  if (!ready() || paused || gesture || e.button !== 0 || !e.isPrimary) return
  const button = e.target.closest('.card')
  if (e.target !== world && !button) return
  const x = e.clientX, y = e.clientY, now = eventTime(e)
  const card = button ? Number(button.dataset.card) : -1
  const slot = button ? -1 : stage.slotAt(game, x, y, true)
  e.preventDefault()
  gesture = { id: e.pointerId, card, unit: game.slots[slot], startX: x, startY: y, x, y, started: now,
    startedReceived: performance.now(), lastMove: now, lastReceived: performance.now(), angle: card < 0 ? angleAt(x, y) : null, velocity: 0, moving: false, previewed: false }
  const handle = button || world
  handle.setPointerCapture(e.pointerId)
  messageUntil = 0
}
function release(e) {
  if (gesture?.id !== e.pointerId) return
  const now = eventTime(e)
  dragging(e)
  if (gesture.card >= 0) showHold(now)
  const finished = gesture
  gesture = null
  if (finished.card >= 0) {
    if (!finished.moving && !finished.previewed) purchase(finished.card)
  } else if (finished.moving) {
    const speed = now - finished.lastMove > 125 ? 0 : finished.velocity
    releaseBelt(game, speed, effects)
    if (Math.abs(speed) >= flickThreshold) tutorialFlicked = true
  } else {
    selectedCard = -1
    const unit = game.slots.includes(finished.unit) ? finished.unit : null
    selectedUnit = selectedUnit === unit ? null : unit
  }
  refresh()
}
document.addEventListener('pointerdown', grab)
document.addEventListener('pointerdown', e => {
  activePointers.add(e.pointerId)
  updateTutorial()
})
document.addEventListener('pointermove', dragging)
document.addEventListener('pointerup', release)
document.addEventListener('pointerup', e => activePointers.delete(e.pointerId))
for (const event of ['pointercancel','lostpointercapture']) {
  document.addEventListener(event, e => {
    activePointers.delete(e.pointerId)
    if (gesture?.id === e.pointerId) endDrag()
  })
}
cards.forEach((card, i) => {
  card.onclick = e => {
    if (e.detail === 0 && !gesture && ready() && !paused) purchase(i)
  }
})
el('inspect-close').onclick = () => {
  clearSelection()
  refresh()
}
el('inspect-sell').onclick = () => {
  if (!ready() || paused || !selectedUnit) return
  const index = game.slots.indexOf(selectedUnit)
  if (!canSell(index)) return
  sell(game, index)
  if (game.slots.includes(selectedUnit)) return
  clearSelection()
  cue(740, 410)
  refresh()
}
el('start').onclick = () => {
  if (!ready() || paused || game.phase !== 'prep' || !hasAttacker()) return
  endDrag()
  clearSelection()
  messageUntil = 0
  const snapshot = !retryUsed ? structuredClone(game) : null
  startWave(game)
  if (game.phase !== 'battle') { refresh(); return }
  if (!retryUsed) {
    waveSnapshot = snapshot
    snapshotTutorialFlicked = tutorialFlicked
    snapshotMergeDelay = firstMergeAt === null ? null : Math.max(0, 1.1 - (time - firstMergeAt))
  }
  cue(250, 550, .23)
  refresh()
}
el('reverse').onclick = () => {
  if (!ready() || paused) return
  endDrag()
  reverseBelt(game)
  cue(600, 220, .16)
  refresh()
}
el('repair').onclick = () => {
  if (!ready() || paused || game.phase !== 'prep' || game.wave === 0 || game.coins < 20 || game.hp >= game.maxHP) return
  const restored = Math.min(25, game.maxHP - game.hp)
  game.coins -= 20
  game.hp += restored
  cue(380, 880, .22)
  message(`Repaired +${restored} HP!`)
  refresh()
}
function pause() {
  if (!ready()) return
  endDrag()
  paused = !paused
  clearSelection()
  refresh()
}
el('pause').onclick = el('resume').onclick = pause
function resetPresentation() {
  endDrag()
  clearSelection()
  paused = false
  time = 0
  nextDamage = 0
  stage.reset()
  for (const entry of hits.values()) entry.root.remove()
  hits.clear()
  clearMergeCallout()
  document.querySelectorAll('.pop').forEach(label => label.remove())
  el('damage').classList.remove('hit')
  messageUntil = 0
  guideKey = guideText = ''
  layoutKey = ''
  refresh()
}
function beginAttempt(options = {}) {
  endDrag()
  attemptOptions = structuredClone(options)
  game = newGame(attemptOptions)
  waveSnapshot = null
  retryUsed = false
  snapshotTutorialFlicked = false
  snapshotMergeDelay = null
  firstMergeAt = null
  tutorialFlicked = false
  resetPresentation()
}
el('restart').onclick = () => beginAttempt(attemptOptions)
el('retry').onclick = () => {
  if (campaign.active() || retryUsed || !waveSnapshot || !(game.phase === 'battle' || game.phase === 'lost')) return
  game = waveSnapshot
  waveSnapshot = null
  retryUsed = true
  tutorialFlicked = snapshotTutorialFlicked
  firstMergeAt = snapshotMergeDelay === null ? null : snapshotMergeDelay - 1.1
  resetPresentation()
  message('Wave reset. Retry used for this base.')
}
el('map').onclick = () => {
  if (campaign.active()) return
  endDrag()
  clearSelection()
  paused = false
  campaign.map()
  refresh()
}
window.addEventListener('keydown', e => {
  if (e.key === 'Escape') pause()
})
document.addEventListener('visibilitychange', () => {
  activePointers.clear()
  endDrag()
  if (document.hidden && !paused && game.phase === 'battle') pause()
})
function layoutStage() {
  hitWidth = world.clientWidth
  guideHeight = world.clientHeight
  const top = el('status-row').getBoundingClientRect().bottom + 8
  hitTop = top
  const controls = el('controls').getBoundingClientRect()
  hitBottom = controls.top - 6
  const compact = hitWidth > guideHeight || hitBottom - top < 280 || !el('inspection').hidden
  const hintRect = el('hint').getBoundingClientRect()
  mergeCalloutLayout = { compact, top: compact ? hintRect.top - controls.top + hintRect.height / 2 : top + 5 }
  if (mergeFeedback) positionMergeCallout(mergeFeedback.label)
  const controlPoint = node => {
    const rect = node.getBoundingClientRect()
    return { x: rect.right - 4, y: rect.top + rect.height * .5 }
  }
  guideControls = cards.map(controlPoint)
  const startRect = el('start').getBoundingClientRect()
  guideStart = hitWidth > guideHeight && startRect.right + 68 < hitWidth
    ? { x: startRect.right - 4, y: startRect.top + startRect.height * .5, away: true }
    : { x: startRect.right - Math.min(12, startRect.width * .25), y: startRect.top + 10, away: false }
  stage.resize(top, hitBottom)
  const panel = el('inspection')
  panel.style.setProperty('--inspect-top', hitTop + 3 + 'px')
  if (panel.hidden) return

  // Keep the normal camera whenever the panel fits outside the belt's touch targets.
  const scale = stage.project(1, 0, 0).x - stage.project(0, 0, 0).x
  const touchRadius = Math.max(22, scale * 1.25)
  const leftEdge = stage.project(-radius, 1.22, 0).x - touchRadius
  const sideWidth = Math.floor(leftEdge - world.clientWidth * .02 - 8)
  panel.classList.toggle('beside', sideWidth >= 150)
  if (sideWidth >= 150) {
    panel.style.setProperty('--inspect-width', Math.min(260, sideWidth) + 'px')
    return
  }
  const panelBottom = panel.getBoundingClientRect().bottom + 6
  const beltTop = stage.project(0, 1.22, -radius).y - touchRadius
  const overlap = Math.max(0, panelBottom - beltTop)
  hitTop = Math.max(hitTop, panelBottom)
  if (overlap) {
    const minimumField = Math.min(160, (hitBottom - top) * .68)
    stage.resize(Math.min(panelBottom, top + 2 * overlap, hitBottom - minimumField), hitBottom)
  }
}
function resize() {
  endDrag()
  activePointers.clear()
  layoutStage()
  updateTutorial()
}
window.addEventListener('resize', resize)
campaign.boot()
refresh()
resize()
let last = performance.now()
function frame(now) {
  if (campaign.active()) {
    last = now
    requestAnimationFrame(frame)
    return
  }
  const dt = Math.min(.09, (now - last) * .001) * (paused ? 0 : 1)
  last = now
  const { hp, phase, coins, direction } = game
  const queued = game.queue.length
  time += dt
  if (!paused) {
    if (gesture && performance.now() - gesture.startedReceived >= holdMs) showHold(gesture.started + holdMs)
    if (gesture?.card < 0 && gesture.moving && !gesture.settled && performance.now() - gesture.lastReceived > 150) {
      gesture.settled = true
      dragBelt(game, 0, 0, effects)
    }
  }
  if (!paused) tick(game, dt, effects)
  if (game.phase !== phase || game.hp !== hp || game.coins !== coins || game.queue.length !== queued || game.direction !== direction) {
    if (game.phase !== phase) {
      endDrag()
      clearSelection()
      cue(290, game.phase === 'lost' ? 45 : 990, .44)
    }
    if (game.phase === 'won' && phase !== 'won') {
      campaign.victory(game)
      refresh()
      requestAnimationFrame(frame)
      return
    }
    refresh()
  }
  if (!paused) {
    refreshStyle()
    if (selectedUnit || selectedCard >= 0) refreshInspection()
  }
  stage.draw(game, time, dt, null, null, selectedUnit)
  updateTutorial(now)
  hint()
  updateHits()
  badges.forEach((badge, i) => {
    const unit = game.slots[i]
    badge.hidden = !unit
    if (badge.hidden) return
    const text = String(unit.level)
    if (badge.textContent !== text) badge.textContent = text
    badge.classList.toggle('max', unit.level === maxLevel)
    place(badge, slotPosition(game, i), .06)
  })
  requestAnimationFrame(frame)
}
requestAnimationFrame(frame)
