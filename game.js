import { newGame, startWave, tick, classes, buy, canBuy, move, sell, sellValue, price, totalWaves, slotPosition, match, maxLevel, radius, reach, damageRange, criticalChance, criticalMultiplier, attackInterval, mergeDamage, abilityText } from './battle.js'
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
const campaign = createCampaign(options => beginAttempt(options))
const stage = createStage(world)
let paused = false
let drag = null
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
  return game.slots.some(unit => unit && unit.type !== 7)
}
function canPlaceOffer(card, target) {
  return (game.offers[card] !== 7 || hasAttacker()) && canBuy(game, card, target)
}
function canPurchase(card) {
  return game.slots.some((_, i) => canPlaceOffer(card, i))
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
  selectedCard = selectedCard === index ? -1 : index
}
const number = value => String(Math.round(value * 100) / 100)
function refreshInspection() {
  if (!ready() || paused) clearSelection()
  if (selectedUnit && !game.slots.includes(selectedUnit)) selectedUnit = null
  if (!(selectedCard in game.offers)) selectedCard = -1
  const unit = selectedCard >= 0 ? { type: game.offers[selectedCard], level: 1, damageBonus: game.damageBonus, overdrive: game.overdrive > 0 } : selectedUnit
  const key = unit ? `${unit.type}/${unit.level}/${unit.damageBonus}/${unit.commanderBuff}/${unit.overdrive}` : ''
  if (key === inspectionKey) return
  inspectionKey = key
  const panel = el('inspection')
  const wasHidden = panel.hidden
  const oldHeight = panel.getBoundingClientRect().height
  panel.hidden = !unit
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
function offerHint(card, moving) {
  if (game.offers[card] === 7 && !hasAttacker()) return 'Recruit an attacker first. Commander buffs your squad.'
  if (game.coins < price) return 'Need ' + price + ' coins to recruit'
  const name = classes[game.offers[card]].name
  const hasSpace = game.slots.some(unit => !unit)
  const hasMatch = game.slots.some(unit => match({ type: game.offers[card], level: 1 }, unit))
  if (moving && game.slots[drag.to] && canPlaceOffer(card, drag.to)) return 'Release to merge!'
  if (hasSpace && hasMatch) return moving ? 'Drop on + or Lv 1 ' + name : 'Tap + to place or Lv 1 ' + name + ' to merge'
  if (hasMatch) return (moving ? 'Drop on' : 'Tap') + ' a Lv 1 ' + name + ' to merge'
  if (hasSpace) return moving ? 'Drop on an empty slot' : 'Tap a glowing + to place ' + name
  return 'Belt full • Merge or sell to make room'
}
function tutorialOffer() {
  if (game.base === 2 && !game.slots.some(Boolean)) return game.offers.indexOf(1)
  if (game.base !== 1) return -1
  if (!game.slots.some(Boolean)) return game.offers.indexOf(0)
  if (game.wave >= 1 && !game.slots.some(unit => unit?.type === 2)) return game.offers.indexOf(2)
  if (!game.merges && game.slots.filter(unit => unit?.type === 0 && unit.level === 1).length === 1) return game.offers.indexOf(0)
  return -1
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
function guideSlot(card, preferred) {
  const slots = game.slots
  for (let offset = 0; offset < slots.length; offset++) {
    const index = (preferred + offset) % slots.length
    if (!slots[index] && canPlaceOffer(card, index)) return index
  }
  return -1
}
function tutorialStep() {
  if (game.base !== 1 || game.phase !== 'prep' || paused || campaign.active() || selectedUnit || drag || activePointers.size || document.hidden) return null
  const { slots, offers } = game
  if (game.wave === 1) {
    if (slots.some(unit => unit?.type === 2)) return null
    const ice = offers.indexOf(2)
    if (ice < 0 || !canPurchase(ice)) return null
    if (selectedCard >= 0) {
      const target = selectedCard === ice ? guideSlot(ice, 0) : -1
      return target >= 0 ? { kind: 'slot', target, text: 'Tap a glowing + to place Ice.' } : null
    }
    return { kind: 'offer', card: ice, text: 'Ice unlocked! Tap Ice.' }
  }
  if (game.wave !== 0) return null
  const first = slots.findIndex(Boolean)
  const shooter = offers.indexOf(0)
  const canRecruit = shooter >= 0 && canPurchase(shooter)
  if (selectedCard >= 0) {
    if (game.merges || slots.filter(unit => unit?.type === 0).length >= 2) return null
    const target = canRecruit && selectedCard === shooter ? guideSlot(shooter, first < 0 ? 0 : (first + 3) % slots.length) : -1
    return target >= 0 ? { kind: 'slot', target, text: first < 0 ? 'Tap a glowing + to place Shooter.' : 'Tap another glowing + to recruit a second Shooter.' } : null
  }
  if (first < 0) return canRecruit ? { kind: 'offer', card: shooter, text: 'Tap Shooter to recruit your first warrior.' } : null
  if (!game.merges) {
    const from = slots.findIndex(unit => unit?.type === 0 && slots.some(other => other !== unit && match(unit, other)))
    if (from >= 0) {
      const target = slots.findIndex((unit, i) => i !== from && match(slots[from], unit))
      return { kind: 'merge', from, target }
    }
    if (canRecruit && guideSlot(shooter, (first + 3) % slots.length) >= 0) return { kind: 'offer', card: shooter, text: 'Tap Shooter again to recruit a second warrior.' }
  }
  return hasAttacker() ? { kind: 'start', text: 'Tap Start wave to defend your base!' } : null
}
function updateTutorial(now = performance.now()) {
  const step = tutorialStep()
  if (!step) {
    if (!guideHand.hidden) guideHand.hidden = true
    guideText = guideKey = ''
    return
  }
  const key = `${step.kind}/${step.card}/${step.from}/${step.target}`
  if (key !== guideKey) {
    guideKey = key
    guideSince = now
  }
  let point, action = 'tap', text = step.text
  if (step.kind === 'offer') point = guideControls[step.card]
  else if (step.kind === 'start') point = guideStart
  else if (step.kind === 'slot') {
    const pos = slotPosition(game, step.target)
    point = stage.project(pos.x, .3, pos.z)
  } else {
    const reduceGuideMotion = guideMotionPreference?.matches ?? false
    const from = slotPosition(game, step.from)
    const to = slotPosition(game, step.target)
    const start = stage.project(from.x, 1.22, from.z)
    const end = stage.project(to.x, 1.22, to.z)
    const elapsed = (now - guideSince) % 2600
    const progress = reduceGuideMotion ? 0 : Math.max(0, Math.min(1, (elapsed - 520) / 980))
    point = { x: start.x + (end.x - start.x) * progress, y: start.y + (end.y - start.y) * progress }
    action = reduceGuideMotion ? 'press' : elapsed < 520 ? 'press' : elapsed < 1500 ? 'drag' : 'release'
    text = reduceGuideMotion ? 'Drag one Shooter to its match to merge.' : action === 'press' ? 'Hold one Shooter.' : action === 'drag' ? 'Drag onto the matching Shooter.' : 'Release to merge!'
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
  if (performance.now() < messageUntil) return
  let text = 'Tap warriors for stats • Drag matching warriors to merge'
  const tutorial = tutorialOffer()
  if (drag?.moving) {
    text = drag.card >= 0 ? offerHint(drag.card, true) : 'Drop to move or swap'
    if (drag.from >= 0 && match(game.slots[drag.from], game.slots[drag.to])) text = 'Release to merge!'
  } else if (guideText) {
    text = guideText
  } else if (selectedCard >= 0) {
    text = offerHint(selectedCard, false)
  } else if (!game.slots.some(Boolean)) {
    text = game.base === 2 && tutorial >= 0 && canPurchase(tutorial)
      ? 'Try Bruiser! Tap him, then a + to slam groups.'
      : `Tap ${classes[game.offers.find(type => type !== 7)].name}, then tap a + on the belt`
  } else if (tutorial >= 0 && canPurchase(tutorial)) {
    text = game.offers[tutorial] === 2 ? 'Ice unlocked! Place Ice to slow enemies.' : 'Tap Shooter again, then a matching warrior to merge!'
  } else if (game.slots.every(Boolean)) {
    text = 'Belt full • Merge a pair or drag a warrior here to sell'
  } else if (game.phase === 'battle') {
    text = 'Tap warriors for stats • Drag to merge or recruit'
  } else if (game.wave > 0) text = 'Wave cleared! Tap warriors to inspect'
  else if (game.slots.filter(Boolean).length === 1) text = 'Tap warrior for stats • Recruit or start the wave'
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
      card.setAttribute('aria-label', 'Inspect or recruit ' + name + ' for ' + price + ' coins')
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
function pop(pos, text, type) {
  const label = document.createElement('div')
  label.className = 'label pop upgrade'
  label.style.background = classes[type].dark
  label.textContent = text
  place(label, pos, 2.8)
  el('labels').append(label)
  label.onanimationend = () => label.remove()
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
  if (event === 'kill') {
    if (audio && audio.currentTime >= nextPop) {
      cue(200 + Math.random() * 110, 53, .125, .045)
      nextPop = audio.currentTime + .07
    }
  } else if (event === 'merge') {
    const power = ['Volley', 'Slam', 'Freeze', 'Pierce', 'Venom', 'Chain', 'Mine', 'Rally'][unit.type]
    pop(pos, power + ' ' + unit.level + '!', unit.type)
    cue(170, 35, .43, .14)
    cue(420, 670, .18, .07)
    cue(670, 930, .22, .08, .085)
    cue(960, 1380, .34, .06, .16)
  } else if (event === 'hurt' && time >= nextDamage) {
    nextDamage = time + .19
    el('damage').classList.add('hit')
    cue(110, 40, .21)
  }
}
el('damage').onanimationend = () => el('damage').classList.remove('hit')

function purchase(card, to) {
  if (!canPlaceOffer(card, to)) {
    message(game.offers[card] === 7 && !hasAttacker() ? 'Recruit an attacker before Commander' : !canPurchase(card) ? 'Recruitment unavailable' : 'Choose + or a matching Lv 1 warrior')
    return
  }
  const merging = Boolean(game.slots[to])
  const index = buy(game, card, to, effects)
  if (index >= 0) {
    clearSelection()
    if (!merging) {
      cue(480, 900)
      stage.impact('buy', slotPosition(game, index))
    }
  } else message(!canPurchase(card) ? 'Recruitment unavailable' : 'Choose + or a matching Lv 1 warrior')
}
function endDrag() {
  drag = null
  el('ghost').hidden = true
  el('sell').hidden = true
}
function dragging(e) {
  if (drag?.id !== e.pointerId) return
  drag.x = e.clientX
  drag.y = e.clientY
  if (Math.hypot(drag.x - drag.startX, drag.y - drag.startY) >= 6) drag.moving = true
  if (!drag.moving) return
  if (drag.card >= 0 && !canPurchase(drag.card)) return
  const ghost = el('ghost')
  ghost.hidden = false
  ghost.style.left = drag.x + 'px'
  ghost.style.top = drag.y + 'px'
  drag.to = stage.slotAt(game, drag.x, drag.y)
  if (drag.from >= 0 && canSell(drag.from)) {
    const zone = el('sell')
    if (zone.hidden) {
      zone.textContent = 'Sell for ' + sellValue(game.slots[drag.from]) + ' coins'
      zone.hidden = false
    }
    const rect = zone.getBoundingClientRect()
    drag.selling = drag.x >= rect.left && drag.x <= rect.right && drag.y >= rect.top && drag.y <= rect.bottom
    zone.classList.toggle('over', drag.selling)
  }
}
function grab(e) {
  if (!ready() || paused || drag || e.button !== 0 || !e.isPrimary) return
  const button = e.target.closest('.card')
  if (e.target !== world && !button) return
  const x = e.clientX, y = e.clientY
  const target = button ? -1 : stage.slotAt(game, x, y, selectedCard < 0)
  const from = target >= 0 && game.slots[target] ? target : -1
  const card = button ? Number(button.dataset.card) : from < 0 ? selectedCard : -1
  if (card < 0 && from < 0) {
    clearSelection()
    refresh()
    return
  }
  e.preventDefault()
  const type = card >= 0 ? game.offers[card] : game.slots[from].type
  el('ghost').replaceChildren(portrait(type))
  drag = { id: e.pointerId, card, from, fromShop: Boolean(button), startX: x, startY: y, moving: false, to: -1 }
  const handle = button || world
  handle.setPointerCapture(e.pointerId)
  messageUntil = 0
}
function release(e) {
  if (drag?.id !== e.pointerId) return
  dragging(e)
  const { card, from, to, moving, selling, fromShop } = drag
  endDrag()
  if (card >= 0) {
    if (fromShop && (!moving || !canPurchase(card))) selectOffer(card)
    else {
      const target = moving ? to : stage.slotAt(game, e.clientX, e.clientY)
      if (target >= 0) purchase(card, target)
      else clearSelection()
    }
  } else if (selling) {
    if (canSell(from)) {
      sell(game, from)
      clearSelection()
      cue(740, 410)
    } else message('Keep at least one attacker on the belt')
  } else if (moving && to >= 0 && to !== from) {
    if (move(game, from, to, effects) === 'move') cue(370, 255)
    clearSelection()
  } else if (!moving) {
    if (selectedCard >= 0 && canPlaceOffer(selectedCard, from)) purchase(selectedCard, from)
    else {
      selectedCard = -1
      selectedUnit = selectedUnit === game.slots[from] ? null : game.slots[from]
    }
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
    if (drag?.id === e.pointerId) endDrag()
  })
}
cards.forEach((card, i) => {
  card.onclick = e => {
    if (e.detail === 0 && !drag && ready() && !paused) {
      selectOffer(i)
      refresh()
    }
  }
})
el('inspect-close').onclick = () => {
  clearSelection()
  refresh()
}
el('start').onclick = () => {
  if (!ready() || paused || game.phase !== 'prep' || !hasAttacker()) return
  clearSelection()
  messageUntil = 0
  if (!retryUsed) waveSnapshot = structuredClone(game)
  startWave(game)
  cue(250, 550, .23)
  refresh()
}
el('reverse').onclick = () => {
  if (!ready() || paused) return
  game.direction *= -1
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
  document.querySelectorAll('.pop').forEach(label => label.remove())
  el('damage').classList.remove('hit')
  messageUntil = 0
  guideKey = guideText = ''
  layoutKey = ''
  refresh()
}
function beginAttempt(options = {}) {
  attemptOptions = structuredClone(options)
  game = newGame(attemptOptions)
  waveSnapshot = null
  retryUsed = false
  resetPresentation()
}
el('restart').onclick = () => beginAttempt(attemptOptions)
el('retry').onclick = () => {
  if (campaign.active() || retryUsed || !waveSnapshot || !(game.phase === 'battle' || game.phase === 'lost')) return
  game = waveSnapshot
  waveSnapshot = null
  retryUsed = true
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
  hitBottom = el('controls').getBoundingClientRect().top - 6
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
  const dt = Math.min(.09, (now - last) * .001) * (paused ? 0 : drag ? .25 : 1)
  last = now
  const { hp, phase, coins } = game
  time += dt
  if (!paused) tick(game, dt, effects)
  if (game.phase !== phase || game.hp !== hp || game.coins !== coins) {
    if (game.phase !== phase) {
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
  if (drag?.moving) drag.to = stage.slotAt(game, drag.x, drag.y)
  const card = drag?.moving ? drag.card : selectedCard
  const offer = card >= 0 && canPurchase(card) ? { type: game.offers[card], level: 1 } : null
  stage.draw(game, time, dt, drag?.moving ? drag : null, offer, selectedUnit)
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
    badge.classList.toggle('match', Boolean(match(offer, unit) || drag?.moving && drag.from !== i && match(game.slots[drag.from], unit)))
    place(badge, slotPosition(game, i), .06)
  })
  requestAnimationFrame(frame)
}
requestAnimationFrame(frame)
