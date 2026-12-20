import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import vm from 'node:vm'
import * as battle from '../battle.js'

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
      setAttribute(name, value) { this[name] = String(value) }, setPointerCapture() {}, closest(selector) { return selector === '.card' && this.className === 'card' ? this : null }, append(...children) { this.children.push(...children) },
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
  const callbacks = { victory: 0, map: 0, active: false, forceWin: false, slot: -1, impacts: [], lanes: [] }
  const stage = {
    reset() {}, resize() {}, impact(...args) { callbacks.impacts.push(args) }, draw(...args) { callbacks.lanes = args[6] }, slotAt: () => callbacks.slot,
    project: (x, y, z) => ({ x: 195 + x * 22, y: 300 + z * 14 - y * 10 })
  }
  const context = vm.createContext({ ...battle, structuredClone, performance, innerWidth: 390,
    document: { getElementById, createElement: node, querySelectorAll: () => [], addEventListener() {} },
    window: { addEventListener() {} }, localStorage: {}, requestAnimationFrame() {},
    createStage: () => stage,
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

test('opening has a visible stationary army and fractional charge pips', () => {
  const { run, el } = harness()
  assert.equal(run('game.phase'), 'prep')
  assert.ok(run('game.enemies.length') > 0)
  assert.equal(el('enemies').textContent, run('game.enemies.length'))
  assert.equal(run('game.columns.length'), 3)
  assert.equal(run('game.columns.every(column => column.length === 3)'), true)
  run('game.charges = 2.375; refreshBattery()')
  assert.deepEqual(JSON.parse(run('JSON.stringify(batteryPips.map(pip => pip.style.width))')), ['100%','100%','37.5%','0%','0%'])
  assert.equal(el('battery')['aria-valuenow'], '2.37')
})

test('retry starts a fresh base with the same permanent perks', () => {
  const { run, el } = harness()
  run('beginAttempt({base: 2, loadout: [0,2,1], bonusCoins: 20, bonusHP: 10, seed: 725})')
  const before = run('JSON.stringify(game)')
  run('purchase(0)')
  assert.equal(run('game.phase'), 'battle')
  run('game.hp = 0; game.phase = "lost"; tutorialPositioned = true; refresh()')
  el('restart').onclick()
  assert.equal(run('JSON.stringify(game)'), before)
  assert.equal(run('tutorialPositioned'), false)
  assert.equal(run('game.base'), 2)
  assert.equal(run('game.maxHP'), 110)
})

test('victory routes once and pauses the battle while the campaign is active', () => {
  const { run, callbacks, el } = harness()
  run('purchase(0)')
  callbacks.forceWin = true
  run('frame(last + 50); frame(last + 50)')
  assert.equal(callbacks.victory, 1)
  assert.equal(el('overlay').hidden, true)
  assert.equal(el('controls').inert, true)
  const charges = run('game.charges')
  run('cards[0].onclick({detail:0})')
  assert.equal(run('game.charges'), charges)
})

test('support inspection is free and the first recruit must attack', () => {
  const { run, el } = harness()
  run('beginAttempt({base: 8, loadout: [7,0,2], damageBonus: .2}); var supportCard=game.offers.indexOf(7); selectOffer(supportCard); refreshInspection()')
  assert.equal(el('inspect-name').textContent, 'Commander')
  assert.equal(el('inspect-rate').textContent, '—')
  assert.equal(run('canPurchase(supportCard)'), false)
  run('purchase(supportCard)')
  assert.equal(run('game.charges'), 3)
  assert.equal(run('game.phase'), 'prep')
  run('selectOffer(0); refreshInspection()')
  assert.equal(el('inspect-damage').textContent, battle.damageRange({ type: 0, level: 1, damageBonus: .2 }).join('–'))
  run('purchase(0); purchase(supportCard); for(let i=0;i<8;i++) dragBelt(game,.24,.1,effects); releaseBelt(game,0); refresh()')
  run('selectedUnit = game.slots.find(unit => unit?.type === 0); refreshInspection(); selectedUnit.commanderBuff = .4; refreshInspection()')
  assert.equal(el('inspect-damage').textContent, battle.damageRange({ type: 0, level: 1, damageBonus: .2, commanderBuff: .4 }).join('–'))
})

test('every base has three lanes, including Bruiser in base two', () => {
  const { run } = harness()
  run('beginAttempt({base: 2, loadout: [0,2,1]})')
  assert.equal(run('game.offers.includes(1)'), true)
  assert.equal(run('lanes.length'), 3)
  assert.equal(run('canPurchase(0)'), true)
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

test('tutorial teaches one-tap recruitment then optional positioning using battle elapsed time', () => {
  const { run, el, callbacks } = harness()
  const step = () => run('tutorialStep()?.kind')
  assert.equal(step(), 'offer')
  assert.match(el('hint').textContent, /Defend your base/)
  assert.equal(el('tutorial-hand').dataset.side, 'below')
  run('activePointers.add(1); updateTutorial()')
  assert.equal(el('tutorial-hand').hidden, true)
  run('activePointers.clear(); updateTutorial()')
  assert.equal(el('tutorial-hand').hidden, false)
  el('world').clientWidth = 844
  el('world').clientHeight = 390
  run('laneModels[0].getBoundingClientRect = () => ({left:200,top:272,width:140,height:90}); resize()')
  assert.equal(el('tutorial-hand').style.transform, 'translate3d(305px, 290px, 0)')
  assert.equal(el('tutorial-hand').dataset.side, 'below')
  run('selectOffer(0); refresh()')
  assert.equal(el('tutorial-hand').hidden, true)
  run('clearSelection(); refresh()')
  run('time = 120; purchase(0)')
  assert.equal(run('game.phase'), 'battle')
  const recruit = callbacks.impacts.find(event => event[0] === 'recruit')
  assert.equal(recruit[1].x, 270)
  assert.equal(recruit[1].y, 290)
  assert.equal(recruit[2].type, 0)
  assert.equal(recruit[3], 0)
  assert.equal(step(), 'offer')
  assert.match(el('hint').textContent, /Tap another Shooter to merge/)
  run('game.offers[0]=2; game.offers[1]=2; game.offers[2]=0; laneModels[2].getBoundingClientRect=()=>({left:260,top:272,width:112,height:90}); el("world").clientWidth=390; resize()')
  assert.equal(el('tutorial-hand').dataset.side, 'left')
  run('purchase(2)')
  assert.equal(step(), undefined)
  run('for(let i=0;i<5;i++) dragBelt(game,.24,.1,effects); releaseBelt(game,0); refresh()')
  assert.ok(run('game.merges > 0'))
  assert.equal(step(), undefined)
  run('game.elapsed = firstMergeElapsed + 1.2; updateTutorial(); hint()')
  assert.equal(step(), 'position')
  run('updateTutorial(guideSince + 600); hint()')
  assert.equal(el('tutorial-hand').dataset.action, 'drag')
  run('tutorialPositioned = true; updateTutorial()')
  assert.equal(el('tutorial-hand').hidden, true)
  run('el("restart").onclick()')
  assert.equal(run('tutorialPositioned'), false)
  assert.equal(run('tutorialShootersPaid'), 0)
  run('beginAttempt({base: 2, loadout: [0,2,1]})')
  assert.equal(el('tutorial-hand').hidden, true)
  run('frame(last + 30)')
  assert.equal(callbacks.lanes.length, 3)
})

test('offer tap buys once, hold previews free, queue full refuses payment', () => {
  const { run, el } = harness()
  run('grab(pointer(cards[0], 100, 100, 0)); release(pointer(cards[0], 100, 100, 100))')
  assert.equal(run('game.charges'), 2)
  assert.equal(run('game.queue.length'), 1)
  assert.equal(run('game.phase'), 'battle')
  run('grab(pointer(cards[0], 100, 100, 200)); showHold(700); release(pointer(cards[0], 100, 100, 750))')
  assert.equal(el('inspection').hidden, false)
  assert.equal(run('game.charges'), 2)
  run('game.charges = 5; purchase(0); purchase(0); purchase(0)')
  assert.equal(run('game.queue.length'), 3)
  assert.equal(run('game.charges'), 3)
  assert.match(el('hint').textContent, /Wait for warriors to board/)
  run('game.queue.length=0; game.charges=.99; purchase(0)')
  assert.equal(run('game.charges'), .99)
  assert.match(el('hint').textContent, /recharge/)
})

test('belt caps input displacement both ways, coasts briefly, and pause cancels a held belt', () => {
  const { run, el } = harness()
  run(`var initial = game.angle, right = stage.project(radius,.25,0), front = stage.project(0,.25,radius);
    grab(pointer(world,right.x,right.y,1000)); dragging(pointer(world,front.x,front.y,1200))`)
  assert.equal(run('game.draggingBelt'), true)
  assert.equal(run('game.direction'), 1)
  assert.equal(run('game.beltSpeed'), 2.4)
  assert.ok(Math.abs(run('game.angle-initial') - .24) < 1e-8)
  run('dragging(pointer(world,right.x,right.y,1200))')
  assert.ok(Math.abs(run('game.angle-initial') - .24) < 1e-8, 'Same-timestamp input cannot add motion')
  run('dragging(pointer(world,front.x,front.y,1201))')
  assert.ok(Math.abs(run('game.angle-initial') - .2424) < 1e-8)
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
