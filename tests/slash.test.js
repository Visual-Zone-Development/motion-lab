// Fruit Slash, through the station's public seam: create(env), then run.update(dt).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import './browser-stubs.js'

const { default: slash } = await import('../stations/slash.js')
const { W, H } = await import('../gfx.js')
const { TUNING } = await import('../tuning.js')

const noop = new Proxy({}, { get: () => () => {} })
const DT = 1 / 60
function setup() {
  const motion = { swings: [], buzz() {} }
  return { motion, run: slash.create({ motion, sfx: noop, fx: noop, TUNING }) }
}

test('a round opens with one whole fruit on screen, before any time has passed', () => {
  for (let i = 0; i < 40; i++) {
    const { run } = setup()
    assert.equal(run.fruits.length, 1)
    const [f] = run.fruits
    assert.ok(f.x - f.kind.r > 0 && f.x + f.kind.r < W && f.y - f.kind.r > 0 && f.y + f.kind.r < H, `at ${f.x}, ${f.y}`)
  }
})

test('the first fruit can be sliced straight away', () => {
  const { run, motion } = setup()
  motion.swings = [{ dir: run.fruits[0].dirs[0], src: 'stick' }]
  run.update(DT)
  assert.equal(run.sliced, 1)
  assert.equal(run.score, TUNING.slash.points)
})

test('the first fruit leaves over a second and a half to answer it, and the next is up before it drops', () => {
  const { run } = setup()
  const first = run.fruits[0]
  let t = 0
  while (run.fruits.includes(first) && t < 5) {
    run.update(DT)
    t += DT
  }
  assert.ok(t > 1.5 && t < 3, `dropped after ${t.toFixed(2)} s`)
  assert.ok(run.fruits.some((f) => f.y - f.kind.r < H), 'the board went empty')
})
