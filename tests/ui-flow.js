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
      hidden: false, children: [], dataset: {}, clientWidth: 390,
      style: { setProperty() {} }, classList: {
        toggle(name, enabled) { enabled ? classes.add(name) : classes.delete(name) },
        add(name) { classes.add(name) }, remove(name) { classes.delete(name) }, contains(name) { return classes.has(name) }
      },
      setAttribute() {}, append(...children) { this.children.push(...children) },
      after() {}, remove() {}, getBoundingClientRect() { return { top: 620, bottom: 60 } },
      get firstElementChild() { return this.children[0] ??= node() },
      get lastElementChild() { return this.children[1] ??= node() }
    }
  }
  const elements = new Map()
  function getElementById(id) {
    if (!elements.has(id)) elements.set(id, node())
    return elements.get(id)
  }
  const callbacks = { victory: 0, map: 0, active: false, forceWin: false }
  const stage = {
    reset() {}, resize() {}, impact() {}, draw() {}, project: () => ({ x: 195, y: 300 })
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
  run('beginAttempt({base: 2, loadout: [0,2,1], bonusCoins: 20, bonusHP: 10}); buy(game, 0, 0)')
  const before = run('JSON.stringify(game)')
  el('start').onclick()
  assert.equal(run('game.phase'), 'battle')
  run('game.hp = 0; game.phase = "lost"; game.coins += 999; game.slots[0] = null; refresh()')
  assert.equal(el('retry').hidden, false)
  el('retry').onclick()
  assert.equal(run('JSON.stringify(game)'), before)
  assert.equal(run('retryUsed'), true)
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
  run('buy(game, 0, 0)')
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
  run('purchase(1, 0); purchase(0, 1); refresh()')
  assert.equal(run('canSell(0)'), false)
  assert.equal(run('canSell(1)'), true)
  assert.equal(el('start').disabled, false)
  run('selectedUnit = game.slots[0]; refreshInspection(); selectedUnit.commanderBuff = .4; refreshInspection()')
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
