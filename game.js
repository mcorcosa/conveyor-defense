import { newGame, startWave, tick, classes, buy, move, sell, sellValue, price, totalWaves, slotPosition, match, maxLevel, radius, reach, splash, attackDamage, attackInterval, volleyTargets, mergeDamage, slowDuration, slowedSpeed, splashDamageMultiplier } from './battle.js'
import { createStage } from './stage.js'

const el = id => document.getElementById(id)
const world = el('world')
let game = newGame()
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

// Matching block portraits keep the shop readable while the belt is moving.
function portrait(type) {
  const icon = document.createElement('canvas')
  icon.width = 120
  icon.height = 100
  const ctx = icon.getContext('2d')
  function rect(color, x, y, w, h) {
    ctx.fillStyle = color
    ctx.fillRect(x, y, w, h)
  }
  const { color, dark } = classes[type]
  const skin = ['#ffb467','#d98955','#ffcd93'][type]
  const hair = ['#733125','#3e234d','#1d3e60'][type]
  ctx.translate(54, 56)
  ctx.rotate(-.08)
  rect('#19233a', -35, 18, 75, 28)
  rect('#eff9ff', -31, 21, 67, 25)
  rect('#1360ed', -19, 21, 42, 25)
  rect('#202035', -36, -36, 76, 67)
  rect('#123983', -32, -32, 68, 59)
  rect(skin, -32, -14, 58, 41)
  rect('#1a1830', -21, -2, 8, 14)
  rect('#1a1830', 8, -2, 8, 14)
  rect(hair, -25, -7, 17, 4)
  rect(hair, 4, -7, 17, 4)
  rect('#692e38', -10, 17, 13, 3)
  rect('#1265ef', -36, -34, 73, 19)
  rect('#eff9ff', -37, -18, 77, 6)
  rect(dark, -13, -46, 22, 19)
  rect(color, -11, -46, 17, 15)
  if (type === 1) {
    rect('#223049', 17, -2, 43, 40)
    rect(dark, 21, 2, 35, 32)
    rect(color, 21, 2, 29, 11)
    rect('#eedbff', 24, 5, 12, 4)
  } else {
    ctx.rotate(.17)
    rect('#462531', 38, -41, 12, 76)
    rect('#be7139', 41, -41, 6, 76)
    ctx.translate(44, -41)
    ctx.rotate(.79)
    rect('#222944', -13, -13, 26, 26)
    rect(color, -10, -10, 20, 20)
    rect('#fff', -7, -7, 9, 6)
  }
  return icon
}
const cards = classes.map((_, i) => {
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
  return game.phase === 'prep' || game.phase === 'battle'
}
function canPurchase() {
  return game.coins >= price && game.slots.some(unit => !unit)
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
  const unit = selectedCard >= 0 ? { type: game.offers[selectedCard], level: 1 } : selectedUnit
  const key = unit ? `${unit.type}/${unit.level}` : ''
  if (key === inspectionKey) return
  inspectionKey = key
  const panel = el('inspection')
  panel.hidden = !unit
  if (unit) {
    const level = unit.level
    panel.style.setProperty('--inspect-color', classes[unit.type].color)
    el('inspect-name').textContent = classes[unit.type].name
    el('inspect-level').textContent = 'Lv ' + level
    el('inspect-damage').textContent = number(attackDamage(unit))
    el('inspect-range').textContent = number(reach(unit))
    el('inspect-rate').textContent = number(1 / attackInterval(unit))
    const area = splash(unit)
    const splashText = `Splash: ${number(100 * splashDamageMultiplier)}% damage within ${number(area)} of target.`
    const slowText = `Slows movement ${number(100 * (1 - slowedSpeed))}% for ${slowDuration}s.`
    const abilities = [
      level === 1 ? `Lv 2 unlock: volley up to ${volleyTargets({ ...unit, level: 2 })} targets.` : `Volley: up to ${volleyTargets(unit)} targets per attack.`,
      splashText,
      area ? `${slowText} ${splashText}` : `${slowText} Lv 2 unlock: area hit.`
    ]
    el('inspect-ability').textContent = abilities[unit.type]
    const result = { ...unit, level: level + 1 }
    el('inspect-merge').textContent = level < maxLevel
      ? `Lv ${result.level} merge blast • ${mergeDamage(result)} damage within ${number(reach(result))}.`
      : 'Max level • No further merges.'
  }
  layoutStage()
}
let messageUntil = 0
function message(text) {
  el('hint').textContent = text
  messageUntil = performance.now() + 1800
}
function hint() {
  if (performance.now() < messageUntil) return
  let text = 'Tap warriors for stats • Drag matching warriors to merge'
  if (drag?.moving) {
    text = drag.card >= 0 ? 'Drop on an empty slot' : 'Drop to move or swap'
    if (drag.from >= 0 && match(game.slots[drag.from], game.slots[drag.to])) text = 'Release to merge!'
  } else if (selectedCard >= 0) {
    text = !game.slots.some(unit => !unit) ? 'Belt full • Merge or sell to make room' : !canPurchase() ? 'Need ' + price + ' coins to recruit' : 'Tap a glowing + to place ' + classes[game.offers[selectedCard]].name
  } else if (!game.slots.some(Boolean)) {
    text = 'Tap Spear, then tap a + on the belt'
  } else if (game.slots.every(Boolean)) {
    text = 'Belt full • Merge a pair or drag a warrior here to sell'
  } else if (game.phase === 'battle') {
    text = 'Tap warriors for stats • Drag to merge or recruit'
  } else if (game.wave > 0 && game.wave < classes.length && !game.slots.some(unit => unit?.type === game.wave)) {
    text = classes[game.wave].name + ' unlocked! Place one before the next wave'
  } else if (game.wave > 0) text = 'Wave cleared! Tap warriors to inspect'
  else if (game.slots.filter(Boolean).length === 1) text = 'Tap warrior for stats • Recruit or start the wave'
  if (el('hint').textContent !== text) el('hint').textContent = text
}
function refresh() {
  refreshInspection()
  el('hp').style.width = game.hp + '%'
  el('health').textContent = game.hp + ' / 100'
  el('coins').textContent = game.coins
  const wave = game.phase === 'prep' ? game.wave + 1 : game.wave
  el('wave').textContent = 'WAVE ' + wave + ' / ' + totalWaves
  steps.forEach((step, i) => { step.className = i + 1 === wave ? 'current' : i < wave ? 'done' : '' })
  const fighting = game.phase === 'battle'
  const launch = el('start')
  launch.disabled = fighting || !game.slots.some(Boolean)
  launch.classList.toggle('fighting', fighting)
  launch.firstElementChild.hidden = fighting
  launch.lastElementChild.textContent = fighting ? 'In battle' : game.wave ? 'Next wave' : 'Start wave'
  el('arrow').style.transform = 'scaleX(' + game.direction + ')'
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
    card.classList.toggle('unavailable', !canPurchase())
  })
  if (!ready() || paused) {
    endDrag()
    el('title').textContent = paused ? 'Paused' : game.phase === 'won' ? 'Base defended!' : 'Base overrun'
    el('subtitle').textContent = 'Wave ' + wave + ' / ' + totalWaves + '  •  ' + game.kills + ' defeated'
    el('resume').hidden = !paused
    el('restart').textContent = paused ? 'Restart' : 'Play again'
  }
  el('overlay').hidden = ready() && !paused
  el('controls').inert = el('hud').inert = !el('overlay').hidden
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
function showHit(foe, damage) {
  let entry = hits.get(foe)
  if (!entry) {
    const root = document.createElement('div')
    root.className = 'enemy-hit'
    const number = document.createElement('strong')
    const bar = document.createElement('i')
    root.append(number, bar)
    el('labels').append(root)
    entry = { root, number, bar, damage: 0, at: time }
    hits.set(foe, entry)
  }
  entry.damage = time - entry.at < .14 ? entry.damage + damage : damage
  entry.at = time
  const head = stage.project(foe.x, foe.size * 1.5 + .32, foe.z)
  entry.below = head.y < hitTop + 43
  entry.root.classList.toggle('below', entry.below)
  entry.number.textContent = Math.round(entry.damage)
  entry.bar.hidden = foe.hp <= 0
  entry.bar.style.setProperty('--remaining', Math.max(0, foe.hp / foe.total) * 100 + '%')
}
function updateHits() {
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
    entry.root.style.left = Math.max(19, Math.min(point.x, innerWidth - 19)) + 'px'
    entry.root.style.top = y + 'px'
    entry.number.style.transform = 'translateY(' + (entry.below ? 1 : -1) * 1.7 * age + 'em)'
    entry.number.style.opacity = Math.max(0, Math.min(1, (.7 - age) * 5))
    entry.bar.style.opacity = Math.min(1, (duration - age) * 4)
  }
}
function effects(event, pos, unit, target) {
  if (event === 'hit') {
    showHit(pos, unit)
    return
  }
  stage.impact(event, pos, unit, target)
  if (event === 'kill') {
    if (audio && audio.currentTime >= nextPop) {
      cue(200 + Math.random() * 110, 53, .125, .045)
      nextPop = audio.currentTime + .07
    }
  } else if (event === 'merge') {
    const power = ['Volley', 'Blast', 'Freeze'][unit.type]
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
  const index = buy(game, card, to)
  if (index >= 0) {
    clearSelection()
    cue(480, 900)
    stage.impact('buy', slotPosition(game, index))
  } else message(!canPurchase() ? 'Recruitment unavailable' : 'Choose an empty slot')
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
  if (drag.card >= 0 && !canPurchase()) return
  const ghost = el('ghost')
  ghost.hidden = false
  ghost.style.left = drag.x + 'px'
  ghost.style.top = drag.y + 'px'
  drag.to = stage.slotAt(game, drag.x, drag.y)
  if (drag.from >= 0 && game.slots.filter(Boolean).length > 1) {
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
    if (fromShop && (!moving || !canPurchase())) selectOffer(card)
    else {
      const target = moving ? to : stage.slotAt(game, e.clientX, e.clientY)
      if (target >= 0) purchase(card, target)
      else clearSelection()
    }
  } else if (selling) {
    sell(game, from)
    clearSelection()
    cue(740, 410)
  } else if (moving && to >= 0 && to !== from) {
    if (move(game, from, to, effects) === 'move') cue(370, 255)
    clearSelection()
  } else if (!moving) {
    selectedCard = -1
    selectedUnit = selectedUnit === game.slots[from] ? null : game.slots[from]
  }
  refresh()
}
document.addEventListener('pointerdown', grab)
document.addEventListener('pointermove', dragging)
document.addEventListener('pointerup', release)
for (const event of ['pointercancel','lostpointercapture']) {
  document.addEventListener(event, e => {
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
  clearSelection()
  messageUntil = 0
  startWave(game)
  cue(250, 550, .23)
  refresh()
}
el('reverse').onclick = () => {
  game.direction *= -1
  cue(600, 220, .16)
  refresh()
}
function pause() {
  if (!ready()) return
  paused = !paused
  clearSelection()
  refresh()
}
el('pause').onclick = el('resume').onclick = pause
el('restart').onclick = () => {
  game = newGame()
  clearSelection()
  paused = false
  stage.reset()
  for (const entry of hits.values()) entry.root.remove()
  hits.clear()
  document.querySelectorAll('.pop').forEach(label => label.remove())
  messageUntil = 0
  refresh()
}
window.addEventListener('keydown', e => {
  if (e.key === 'Escape') pause()
})
document.addEventListener('visibilitychange', () => {
  endDrag()
  if (document.hidden && !paused && game.phase === 'battle') pause()
})
function layoutStage() {
  const top = el('hud').getBoundingClientRect().bottom + 8
  hitTop = Math.max(top, el('teams').getBoundingClientRect().bottom + 6)
  hitBottom = el('controls').getBoundingClientRect().top - 6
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
  if (overlap) stage.resize(Math.min(panelBottom, top + 2 * overlap), hitBottom)
}
function resize() {
  endDrag()
  layoutStage()
}
window.addEventListener('resize', resize)
refresh()
resize()
let last = performance.now()
function frame(now) {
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
    refresh()
  }
  if (drag?.moving) drag.to = stage.slotAt(game, drag.x, drag.y)
  hint()
  stage.draw(game, time, dt, drag?.moving ? drag : null, canPurchase() && (selectedCard >= 0 || drag?.card >= 0), selectedUnit)
  updateHits()
  badges.forEach((badge, i) => {
    const unit = game.slots[i]
    badge.hidden = !unit
    if (badge.hidden) return
    const text = String(unit.level)
    if (badge.textContent !== text) badge.textContent = text
    badge.classList.toggle('max', unit.level === maxLevel)
    badge.classList.toggle('match', Boolean(drag?.moving && drag.from !== i && match(game.slots[drag.from], unit)))
    place(badge, slotPosition(game, i), .06)
  })
  requestAnimationFrame(frame)
}
requestAnimationFrame(frame)
