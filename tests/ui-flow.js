import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import vm from 'node:vm'
import * as battle from '../battle.js'
import { bases } from '../levels.js'

const source = (await readFile(new URL('../game.js', import.meta.url), 'utf8'))
  .replace(/^import .*$/gm, '')

// Exercise the live button and frame handlers against real battle state without
// requiring WebGL. The stage and campaign screen have separate browser checks.
function harness() {
  function node() {
    const classes = new Set()
    return {
      hidden: false, children: [], dataset: {}, clientWidth: 390, clientHeight: 844,
      style: { setProperty() {} }, classList: {
        toggle(name, enabled) { enabled ? classes.add(name) : classes.delete(name) },
        add(name) { classes.add(name) }, remove(name) { classes.delete(name) }, contains(name) { return classes.has(name) }
      },
      setAttribute() {}, setPointerCapture() {}, closest(selector) { return selector === '.card' && this.className === 'card' ? this : null }, append(...children) { this.children.push(...children) },
      after() {}, remove() {}, getBoundingClientRect() { return { top: 620, bottom: 60, left: 100, right: 180, width: 80, height: 80 } },
      get firstElementChild() { return this.children[0] ??= node() },
      get lastElementChild() { return this.children[1] ??= node() }
    }
  }
  const elements = new Map()
  function getElementById(id) {
    if (!elements.has(id)) elements.set(id, node())
    return elements.get(id)
  }
  const callbacks = { victory: 0, map: 0, active: false, forceWin: false, slot: -1 }
  const stage = {
    reset() {}, resize() {}, impact() {}, draw() {}, slotAt: () => callbacks.slot,
    project: (x, y, z) => ({ x: 195 + x * 22, y: 300 + z * 14 - y * 10 })
  }
  const context = vm.createContext({ ...battle, bases, structuredClone, performance, innerWidth: 390,
    document: { getElementById, createElement: node, querySelectorAll: () => [], addEventListener() {} },
    window: { addEventListener() {} }, localStorage: {}, requestAnimationFrame() {},
    createStage: () => stage, portrait: node,
    tick(game, dt, effects) {
      if (callbacks.forceWin) game.phase = 'won'
      else battle.tick(game, dt, effects)
    },
    createCampaign(launch) {
      return {
        boot: () => launch({ base: 1 }), active: () => callbacks.active,
        map() { callbacks.active = true; callbacks.map++ },
        victory() { callbacks.active = true; callbacks.victory++ }
      }
    }
  })
  getElementById('inspection').hidden = true
  vm.runInContext(source, context)
  const run = script => vm.runInContext(script, context)
  run(`var pointer = (target, x, y, timeStamp) => ({ target, clientX: x, clientY: y, timeStamp, pointerId: 1, button: 0, isPrimary: true, preventDefault() {} })`)
  return { run, callbacks, el: getElementById }
}

test('repair is limited to prep after wave one and caps HP', () => {
  const { run, el } = harness()
  run('game.hp = game.maxHP - 6; game.coins = 45')
  el('repair').onclick()
  assert.equal(run('game.coins'), 45)
  run('game.wave = 1')
  el('repair').onclick()
  assert.equal(run('game.hp'), run('game.maxHP'))
  assert.equal(run('game.coins'), 25)
  el('repair').onclick()
  assert.equal(run('game.coins'), 25)
  run('game.phase = "battle"; game.hp -= 10')
  el('repair').onclick()
  assert.equal(run('game.hp'), run('game.maxHP - 10'))
  assert.equal(run('game.coins'), 25)
})

test('retry restores exact prep state once; restart retains base and perks', () => {
  const { run, el } = harness()
  run('beginAttempt({base: 2, loadout: [0,2,1], bonusCoins: 20, bonusHP: 10}); purchase(0)')
  const before = run('JSON.stringify(game)')
  el('start').onclick()
  assert.equal(run('game.phase'), 'battle')
  run('game.hp = 0; game.phase = "lost"; game.coins += 999; game.slots[0] = null; tutorialPositioned = true; firstMergeAt = 8; refresh()')
  assert.equal(el('retry').hidden, false)
  el('retry').onclick()
  assert.equal(run('JSON.stringify(game)'), before)
  assert.equal(run('retryUsed'), true)
  assert.equal(run('tutorialPositioned'), false)
  assert.equal(run('firstMergeAt'), null)
  el('start').onclick()
  run('game.hp = 0; game.phase = "lost"; refresh()')
  assert.equal(el('retry').hidden, true)
  el('retry').onclick()
  assert.equal(run('game.phase'), 'lost')
  el('restart').onclick()
  assert.equal(run('game.base'), 2)
  assert.equal(run('game.maxHP'), 110)
  assert.equal(run('retryUsed'), false)
})

test('victory routes once and pauses the battle while the campaign is active', () => {
  const { run, callbacks, el } = harness()
  run('purchase(0)')
  el('start').onclick()
  callbacks.forceWin = true
  run('frame(last + 50); frame(last + 50)')
  assert.equal(callbacks.victory, 1)
  assert.equal(el('overlay').hidden, true)
  assert.equal(el('controls').inert, true)
  const direction = run('game.direction')
  el('reverse').onclick()
  assert.equal(run('game.direction'), direction)
})

test('support cannot consume the opening budget or leave the belt without an attacker', () => {
  const { run, el } = harness()
  run('beginAttempt({base: 8, loadout: [7,0,2], damageBonus: .2}); selectOffer(0); refreshInspection()')
  assert.equal(el('inspect-name').textContent, 'Commander')
  assert.equal(el('inspect-rate').textContent, '—')
  assert.equal(run('canPurchase(0)'), false)
  run('purchase(0, 0)')
  assert.equal(run('game.coins'), 60)
  assert.equal(el('start').disabled, true)
  run('selectOffer(1); refreshInspection()')
  assert.equal(el('inspect-damage').textContent, battle.damageRange({ type: 0, level: 1, damageBonus: .2 }).join('–'))
  run('purchase(1); purchase(0); tick(game, 4); refresh()')
  assert.equal(run('canSell(game.slots.findIndex(unit => unit?.type === 0))'), false)
  assert.equal(run('canSell(game.slots.findIndex(unit => unit?.type === 7))'), true)
  assert.equal(el('start').disabled, false)
  run('selectedUnit = game.slots.find(unit => unit?.type === 0); refreshInspection(); selectedUnit.commanderBuff = .4; refreshInspection()')
  assert.equal(el('inspect-damage').textContent, battle.damageRange({ type: 0, level: 1, damageBonus: .2, commanderBuff: .4 }).join('–'))
})

test('Base 2 opening highlights the newly unlocked Bruiser and permits other recruits', () => {
  const { run, el } = harness()
  run('beginAttempt({base: 2, loadout: [0,2,1]})')
  assert.match(el('hint').textContent, /Try Bruiser/)
  assert.equal(run('cards[2].classList.contains("tutorial")'), true)
  assert.equal(run('cards[0].classList.contains("tutorial")'), false)
  assert.equal(run('canPurchase(0)'), true)
  run('purchase(0, 0); refresh()')
  assert.equal(run('cards[2].classList.contains("tutorial")'), false)
  assert.equal(el('start').disabled, false)
})

test('damage display rounds without losing internal precision and displaces coincident foes', () => {
  const { run } = harness()
  run(`var a = {x: 0, z: 0, dist: 0, size: 1, hp: 100, total: 100}; var b = {...a};
    showHit(a, 67.45, false); showHit(a, 0.04, true); showHit(b, 81, false); updateHits()`)
  assert.equal(run('hits.get(a).normal.textContent'), '67')
  assert.equal(run('hits.get(a).normalDamage'), 67.45)
  assert.equal(run('hits.get(a).crit.textContent'), 'CRIT 0.1')
  assert.equal(run('hits.get(b).normal.textContent'), '81')
  assert.equal(run('hits.get(a).root.style.top'), run('hits.get(b).root.style.top'))
  assert.notEqual(run('hits.get(a).numbers.style.transform'), run('hits.get(b).numbers.style.transform'))
  const lane = run('hits.get(b).numbers.style.transform')
  run('updateHits()')
  assert.equal(run('hits.get(b).numbers.style.transform'), lane)
  assert.equal(run('damageLabel(8.29)'), '8.3')
})

test('tutorial teaches queue, station merge then positioning, and Ice before wave two', () => {
  const { run, el } = harness()
  const step = () => run('tutorialStep()?.kind')
  assert.equal(step(), 'offer')
  assert.match(el('hint').textContent, /Defend your base/)
  run('activePointers.add(1); updateTutorial()')
  assert.equal(el('tutorial-hand').hidden, true)
  run('activePointers.clear(); updateTutorial()')
  assert.equal(el('tutorial-hand').hidden, false)
  run('purchase(0)')
  assert.equal(step(), 'start')
  assert.equal(el('tutorial-hand').dataset.side, 'above')
  el('world').clientWidth = 844
  el('world').clientHeight = 390
  el('start').getBoundingClientRect = () => ({ top: 300, right: 600, width: 80, height: 60 })
  run('resize()')
  assert.equal(el('tutorial-hand').style.transform, 'translate3d(596px, 330px, 0)')
  assert.equal(el('tutorial-hand').dataset.side, 'right')
  run('selectOffer(0); refresh()')
  assert.equal(el('tutorial-hand').hidden, true)
  run('clearSelection(); refresh()')
  el('start').onclick()
  assert.equal(run('game.phase'), 'battle')
  assert.equal(step(), 'offer')
  run('purchase(0)')
  assert.equal(step(), 'wait')
  assert.equal(el('tutorial-hand').hidden, true)
  run('for (let i=0;i<14;i++) dragBelt(game,.24,.1,effects); releaseBelt(game,0); refresh()')
  assert.ok(run('game.merges > 0'))
  assert.equal(step(), 'wait')
  run('time += 1.11; updateTutorial(); hint()')
  assert.equal(step(), 'position')
  run('updateTutorial(guideSince + 600); hint()')
  assert.equal(el('tutorial-hand').dataset.action, 'drag')
  run('tutorialPositioned = true; updateTutorial()')
  assert.equal(el('tutorial-hand').hidden, true)
  run('game.phase = "prep"; game.loadout.push(2); game.offers.push(2); refresh()')
  assert.equal(step(), 'offer')
  run('purchase(1)')
  assert.equal(el('tutorial-hand').hidden, true)
  run('el("restart").onclick()')
  assert.equal(run('tutorialPositioned'), false)
  assert.equal(run('firstMergeAt'), null)
  run('beginAttempt({base: 2, loadout: [0,2,1]})')
  assert.equal(el('tutorial-hand').hidden, true)
})

test('offer tap buys once, hold previews free, queue full refuses payment', () => {
  const { run, el } = harness()
  run('grab(pointer(cards[0], 100, 100, 0)); release(pointer(cards[0], 100, 100, 100))')
  assert.equal(run('game.coins'), 40)
  assert.equal(run('game.queue.length'), 1)
  run('grab(pointer(cards[0], 100, 100, 200)); showHold(700); release(pointer(cards[0], 100, 100, 750))')
  assert.equal(el('inspection').hidden, false)
  assert.equal(run('game.coins'), 40)
  run('game.coins = 100; purchase(0); purchase(0); purchase(0)')
  assert.equal(run('game.queue.length'), 3)
  assert.equal(run('game.coins'), 60)
  assert.match(el('hint').textContent, /Queue full/)
})

test('belt caps input displacement both ways, coasts briefly, and pause cancels a held belt', () => {
  const { run, el } = harness()
  run(`var right = stage.project(radius,.25,0), front = stage.project(0,.25,radius);
    grab(pointer(world,right.x,right.y,1000)); dragging(pointer(world,front.x,front.y,1200))`)
  assert.equal(run('game.draggingBelt'), true)
  assert.equal(run('game.direction'), 1)
  assert.equal(run('game.beltSpeed'), 2.4)
  assert.ok(Math.abs(run('game.angle') - .24) < 1e-8)
  run('dragging(pointer(world,right.x,right.y,1200))')
  assert.ok(Math.abs(run('game.angle') - .24) < 1e-8, 'Same-timestamp input cannot add motion')
  run('dragging(pointer(world,front.x,front.y,1201))')
  assert.ok(Math.abs(run('game.angle') - .2424) < 1e-8)
  run('gesture.lastReceived -= 200; frame(last + 50)')
  assert.equal(run('game.beltSpeed'), 0)
  run('release(pointer(world, front.x + .1, front.y, 1285))')
  assert.equal(run('game.beltSpeed'), 2.4)
  assert.equal(run('game.draggingBelt'), false)
  run('grab(pointer(world,front.x,front.y,2000)); dragging(pointer(world,right.x,right.y,2200))')
  assert.equal(run('game.direction'), -1)
  el('pause').onclick()
  assert.equal(run('gesture'), null)
  assert.equal(run('game.draggingBelt'), false)
  assert.equal(run('game.beltSpeed'), -.85)
})

test('same-station chain uses one final popup', () => {
  const { run, el } = harness()
  run('effects("merge", {x: 0, z: radius}, {type: 0, level: 2}); effects("merge", {x: 0, z: radius}, {type: 0, level: 3})')
  assert.equal(run('mergeFeedback.label.textContent'), 'Volley 3! · 2× chain')
  assert.equal(run('mergeFeedback.count'), 2)
  assert.equal(run('mergeFeedback.label.style.left'), '50%')
  assert.equal(run('mergeFeedback.label.classList.contains("compact")'), false)
  el('world').clientWidth = 844
  el('world').clientHeight = 390
  run('resize()')
  assert.equal(run('mergeFeedback.label.classList.contains("compact")'), true)
  assert.equal(el('hint').classList.contains('merge-notice'), true)
  run('var previous = mergeFeedback.label; time += .2; effects("merge", {x:0,z:radius}, {type:0,level:4}); previous.onanimationend()')
  assert.equal(run('mergeFeedback.label.textContent'), 'Volley 4!')
  run('mergeFeedback.label.onanimationend()')
  assert.equal(run('mergeFeedback'), null)
  assert.equal(el('hint').classList.contains('merge-notice'), false)
})
