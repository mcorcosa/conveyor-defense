import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createCampaign } from '../campaign.js'
import { newGame } from '../battle.js'
import { awardVictory, battleOptions, buyUpgrade, loadProgress, newProgress, pendingBruiser, saveProgress } from '../progress.js'

function node(tag) {
  const result = {
    tag, children: [], style: {}, dataset: {}, attributes: {}, className: '', ownText: '', hidden: false, disabled: false,
    get textContent() { return this.ownText + this.children.map(child => child.textContent).join('') },
    set textContent(value) { this.ownText = String(value); this.children = [] },
    append(...children) { this.children.push(...children) },
    replaceChildren(...children) { this.children = children },
    setAttribute(key, value) { this.attributes[key] = value },
    addEventListener(name, callback) { this[name] = callback },
    getContext() { return new Proxy({}, { get: () => () => {} }) }
  }
  result.classList = {
    add(name) { if (!result.className.split(' ').includes(name)) result.className += ` ${name}` },
    remove(name) { result.className = result.className.split(' ').filter(part => part !== name).join(' ') },
    toggle(name, force) { if (force) this.add(name); else this.remove(name) }
  }
  return result
}

function harness(storage) {
  const data = new Map()
  const root = node('div')
  root.hidden = true
  globalThis.document = { documentElement: node('html'), getElementById: () => root, createElement: node }
  globalThis.localStorage = storage ?? { getItem: key => data.get(key), setItem: (key, value) => data.set(key, value) }
  const launches = []
  function boot() {
    const campaign = createCampaign(options => launches.push(options))
    campaign.boot()
    return campaign
  }
  return { root, launches, boot }
}

function find(node, condition) {
  if (condition(node)) return node
  for (const child of node.children) {
    const found = find(child, condition)
    if (found) return found
  }
}

function click(root, text) {
  const button = find(root, item => item.tag === 'button' && item.textContent.includes(text))
  assert.ok(button, `Expected button containing ${text}`)
  assert.equal(button.disabled, false)
  button.click()
}

const win = base => ({ base, hp: 1, maxHP: 100, damageTaken: 100, style: 0, overdrives: 0, merges: 0, peakLevel: 1 })

test('controller launches fresh tutorial, resumes pending Bruiser, and deploys him in base two', () => {
  const { root, launches, boot } = harness()
  let campaign = boot()
  assert.equal(campaign.active(), false)
  assert.equal(launches[0].base, 1)
  campaign.victory(win(1))
  assert.equal(campaign.active(), true)
  assert.ok(root.textContent.includes('Victory!'))
  assert.ok(root.textContent.includes('Unlock Bruiser'))
  assert.ok(find(root, item => item.tag === 'details'))
  assert.ok(pendingBruiser(loadProgress()))
  // Simulate reload without clicking through the victory screen first.
  campaign = boot()
  assert.ok(root.textContent.includes('Your first permanent upgrade'))
  click(root, 'Bruiser')
  assert.ok(root.textContent.includes('Play Base 2'))
  assert.equal(pendingBruiser(loadProgress()), false)
  click(root, 'Play Base 2')
  assert.equal(campaign.active(), false)
  assert.deepEqual(launches.at(-1).loadout, [0, 2, 1])
  campaign.victory(win(2))
  assert.ok(root.textContent.includes('Play Base 3'))
  click(root, 'Workshop')
  click(root, 'Sniper')
  click(root, 'Squad')
  assert.ok(root.textContent.includes('3 / 3 selected'))
  assert.ok(find(root, item => item.dataset.type === 3 && item.attributes['aria-pressed'] === 'true'))
  click(root, 'Ice')
  assert.ok(root.textContent.includes('2 / 3 selected'))
  click(root, 'Bruiser')
  click(root, 'Save squad')
  click(root, 'Play Base 3')
  assert.deepEqual(launches.at(-1).loadout, [0, 3, 1])
  campaign.map()
  assert.ok(root.textContent.includes('Campaign map'))
  click(root, 'Sprout Outpost')
  assert.equal(launches.at(-1).base, 1)
})

test('campaign remains playable and communicates session-only state when storage denies access', () => {
  const denied = { getItem() { throw Error('denied') }, setItem() { throw Error('denied') } }
  const { root, launches, boot } = harness(denied)
  const campaign = boot()
  campaign.victory(win(1))
  assert.ok(root.textContent.includes('Device storage is unavailable'))
  click(root, 'Unlock Bruiser')
  click(root, 'Bruiser')
  click(root, 'Play Base 2')
  assert.equal(launches.at(-1).base, 2)
})

test('existing cleared campaign launches the frontier and replays Base 1 directly from map', () => {
  const { root, launches, boot } = harness()
  const progress = newProgress()
  awardVictory(progress, win(1))
  buyUpgrade(progress, 'warrior-1')
  awardVictory(progress, win(2))
  buyUpgrade(progress, 'warrior-3')
  saveProgress(progress)
  const campaign = boot()
  click(root, 'Sprout Outpost')
  assert.equal(launches.at(-1).base, 1)
  campaign.map()
  click(root, 'Shiver Ridge')
  assert.equal(launches.at(-1).base, 3)
  assert.deepEqual(launches.at(-1).loadout, [0, 2, 3])
  campaign.victory(win(3))
  click(root, 'Play Base 4')
  assert.equal(launches.at(-1).base, 4)
})

test('legacy supply bonus is starting charge progress in the arcade battle', () => {
  const progress = newProgress()
  awardVictory(progress, { ...win(1), hp: 100, damageTaken: 0, merges: 12, peakLevel: 4, overdrives: 2 })
  buyUpgrade(progress, 'warrior-1')
  assert.ok(buyUpgrade(progress, 'supply'))
  const game = newGame(battleOptions(progress, 2))
  assert.equal(game.charges, 3.5)
  assert.deepEqual(game.loadout, [0, 2, 1])
  assert.ok(game.enemies.length > 0)
})

test('final campaign victory celebrates all secured bases and shows S-rank replay progress', () => {
  const { root, boot } = harness()
  const progress = newProgress()
  awardVictory(progress, win(1))
  buyUpgrade(progress, 'warrior-1')
  for (let base = 2; base <= 7; base++) awardVictory(progress, win(base))
  saveProgress(progress)
  const campaign = boot()
  campaign.victory(win(8))
  assert.ok(root.textContent.includes('All 8 bases secured!'))
  assert.ok(root.textContent.includes('S ranks · 0 / 8. Replay bases to reach S everywhere!'))
})
