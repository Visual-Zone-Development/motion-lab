// Kart Dash: hold the phone like a steering wheel and drive a toy kart round a top-down track.
// The gas is automatic; hold BRAKE (the phone's button) for the tight corners. 75 s: laps score
// 100, coins 10, and your best lap drives beside you as a ghost.
// Steering is motion.wheel (gravity across the phone's face), which is absolute and drift-free,
// so it suits a phone over the network far better than pointing does.
import { C, H, W, clamp, gloss, glossFill, groundShadow, paintBlueprint, plastic, rrect, shade, star, text } from '../gfx.js'

/** The track's centre line, as control points (a closed Catmull-Rom loop). */
const POINTS = [
  [250, 640], [180, 470], [230, 260], [410, 170], [600, 230], [700, 380], [860, 410], [960, 240],
  [1110, 200], [1185, 340], [1135, 500], [1150, 640], [970, 705], [720, 660], [520, 700], [380, 700]
]
const SAMPLES = 480

function buildTrack() {
  const pts = []
  const n = POINTS.length
  for (let i = 0; i < n; i++) {
    const [p0, p1, p2, p3] = [POINTS[(i - 1 + n) % n], POINTS[i], POINTS[(i + 1) % n], POINTS[(i + 2) % n]]
    for (let k = 0; k < SAMPLES / n; k++) {
      const t = k / (SAMPLES / n)
      const t2 = t * t
      const t3 = t2 * t
      const f = (a, b, c, d) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3)
      pts.push({ x: f(p0[0], p1[0], p2[0], p3[0]), y: f(p0[1], p1[1], p2[1], p3[1]) })
    }
  }
  pts.forEach((p, i) => {
    const q = pts[(i + 1) % pts.length]
    const l = Math.hypot(q.x - p.x, q.y - p.y) || 1
    p.tx = (q.x - p.x) / l
    p.ty = (q.y - p.y) / l
  })
  return pts
}
const TRACK = buildTrack()

const FLOOR = '#16225a'

/** Toys left on the floor, all clear of the track: [kind, x, y, colour, columns, rows]. */
const TOYS = [
  ['brick', 415, 410, C.teal, 3, 2], ['brick', 545, 545, C.violet, 2, 2], ['cone', 340, 560], ['cone', 385, 575],
  ['cog', 650, 500, C.violet], ['brick', 850, 540, C.lime, 4, 2], ['brick', 985, 450, C.pink, 2, 2], ['cone', 760, 262],
  ['brick', 805, 215, C.teal, 3, 2], ['cone', 1040, 340], ['brick', 85, 280, C.lime, 2, 2], ['cone', 78, 640], ['cog', 48, 450, C.teal], ['cone', 545, 420]
]

export default {
  id: 'kart',
  name: 'Kart Dash',
  blurb: 'Steer like a wheel',
  phoneHint: 'Hold the phone sideways like a steering wheel, screen facing you, and turn it to steer. The gas is automatic; hold BRAKE for tight corners.',
  centerOnReady: 'Hold the phone like a wheel, straight ahead',
  btn: 'BRAKE',
  music: { bpm: 128, root: 50, gain: 0.045, chords: [0, 7, 5, 3] },
  icon(ctx, x, y, s) {
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(-0.35)
    ctx.fillStyle = C.dark
    for (const [wx, wy] of [[-0.3, -0.26], [0.22, -0.26], [-0.3, 0.26], [0.22, 0.26]]) {
      rrect(ctx, (wx - 0.08) * s, (wy - 0.07) * s, 0.2 * s, 0.14 * s, 0.04 * s)
      ctx.fill()
    }
    rrect(ctx, -0.36 * s, -0.2 * s, 0.72 * s, 0.4 * s, 0.14 * s)
    ctx.lineWidth = s * 0.06
    ctx.strokeStyle = C.dark
    ctx.stroke()
    glossFill(ctx, C.orange, -0.36 * s, -0.2 * s, 0.72 * s, 0.4 * s)
    ctx.restore()
  },
  howTo: (input) => (input.mode === 'touch' || input.mode === 'mouse' ? 'Hold the pointer left or right to steer' : `${input.stickLabel()} to steer · ${input.label('a')} to brake`),
  create(env) {
    const { motion, sfx, fx, input, save, TUNING } = env
    const T = TUNING.kart
    const start = TRACK[0]
    const kart = { x: start.x, y: start.y, h: Math.atan2(start.ty, start.tx), v: 0, vx: 0, vy: 0, steer: 0, grass: false }
    let idx = 0 // nearest track sample
    let passedHalf = false
    let lapStart = 0
    let clock = 0
    let rumble = 0
    let engine = 0
    let coins = []
    let ghost = null // best lap: [{ x, y, h }] at 1/15 s
    let rec = []
    let recAt = 0
    const trail = []
    const run = {
      score: 0,
      done: false,
      timeLeft: T.time,
      laps: 0,
      coins: 0,
      bestLap: save.data.kartBestLap ?? null,
      update,
      draw,
      /** The bare floor: game.js mirrors it past the stage on a wider or taller screen (not the track). */
      get backdrop() {
        return floor
      },
      stats: () => [
        ['Laps', run.laps],
        ['Coins', run.coins],
        ['Best lap', run.bestLap ? `${run.bestLap.toFixed(2)} s` : '-']
      ],
      prompts: () => [
        ['a', 'Brake'],
        ['y', 'Re-center'],
        ['menu', 'Pause']
      ],
      hudRight: () => `Lap ${run.laps + 1} · ${Math.ceil(Math.max(0, run.timeLeft))}s`,
      kart, // for ?debug and playtest bots
      track: TRACK
    }
    placeCoins()

    /** Coins in short lines across the track, so taking them means choosing a line. */
    function placeCoins() {
      coins = []
      for (let g = 0; g < T.coinGroups; g++) {
        const at = Math.floor(((g + 0.5) / T.coinGroups) * TRACK.length)
        const side = ((g * 7) % 5) / 2 - 1 // -1..1, spread round the lap
        for (let k = 0; k < 3; k++) {
          const p = TRACK[(at + k * 6) % TRACK.length]
          const off = side * T.width * 0.32
          coins.push({ x: p.x - p.ty * off, y: p.y + p.tx * off, taken: false, spin: Math.random() * 6 })
        }
      }
    }

    /** The nearest centre-line sample, searched near the last one (the kart can't jump far). */
    function nearest() {
      let best = idx
      let bd = Infinity
      for (let k = -24; k <= 24; k++) {
        const i = (idx + k + TRACK.length) % TRACK.length
        const p = TRACK[i]
        const d = (p.x - kart.x) ** 2 + (p.y - kart.y) ** 2
        if (d < bd) {
          bd = d
          best = i
        }
      }
      // Far off the track (cut across the grass): look along the whole lap instead.
      if (Math.sqrt(bd) > T.width * 1.5)
        TRACK.forEach((p, i) => {
          const d = (p.x - kart.x) ** 2 + (p.y - kart.y) ** 2
          if (d < bd) {
            bd = d
            best = i
          }
        })
      return { i: best, d: Math.sqrt(bd) }
    }

    function steering() {
      const p = input.pointer
      if (motion.source === 'phone' && motion.wheel !== null) return motion.wheel
      if (p.down && motion.source !== 'phone') {
        // Mouse / touch: steer toward where you hold the pointer.
        let d = Math.atan2(p.y - kart.y, p.x - kart.x) - kart.h
        d = Math.atan2(Math.sin(d), Math.cos(d))
        return clamp(d / 0.7, -1, 1)
      }
      return motion.tilt.x
    }

    function update(dt) {
      run.timeLeft -= dt
      clock += dt
      if (run.timeLeft <= 0) {
        run.done = true
        return
      }
      // Steering eases toward the wheel a little (a real kart's steering has some weight).
      kart.steer += (steering() - kart.steer) * (1 - Math.exp(-T.steerEase * dt))
      const braking = motion.fireHeld
      const top = kart.grass ? T.maxSpeed * T.grassSpeed : T.maxSpeed
      if (braking) kart.v = Math.max(T.minSpeed, kart.v - T.brake * dt)
      else if (kart.v < top) kart.v = Math.min(top, kart.v + T.accel * dt)
      else kart.v += (top - kart.v) * (1 - Math.exp(-T.grassDrag * dt))
      // Turn rate grows with speed up to a point; braking tightens it.
      const turn = T.turn * Math.min(1, kart.v / T.turnFull) * (braking ? T.brakeTurn : 1)
      kart.h += kart.steer * turn * dt
      // Velocity swings toward the heading by the grip: a little slide on track, a lot on grass.
      const fx0 = Math.cos(kart.h) * kart.v
      const fy0 = Math.sin(kart.h) * kart.v
      const grip = 1 - Math.exp(-(kart.grass ? T.gripGrass : T.grip) * dt)
      kart.vx += (fx0 - kart.vx) * grip
      kart.vy += (fy0 - kart.vy) * grip
      kart.x = clamp(kart.x + kart.vx * dt, 20, 1260)
      kart.y = clamp(kart.y + kart.vy * dt, 110, 780)

      const near = nearest()
      const prev = idx
      idx = near.i
      const wasGrass = kart.grass
      kart.grass = near.d > T.width / 2
      if (kart.grass && !wasGrass) motion.buzz(20)
      if (kart.grass && (rumble -= dt) <= 0) {
        rumble = 0.12
        sfx.roll(kart.v * 2)
        motion.buzz(12)
      }
      if ((engine -= dt) <= 0) {
        engine = 0.09
        sfx.note(36 + Math.round((kart.v / T.maxSpeed) * 12), { dur: 0.08, type: 'sawtooth', gain: 0.03 })
      }
      // Laps: the start line crossed going forwards, after passing halfway (no shortcuts).
      if (idx > TRACK.length * 0.4 && idx < TRACK.length * 0.6) passedHalf = true
      if (passedHalf && prev > TRACK.length * 0.9 && idx < TRACK.length * 0.1) lap()

      for (const c of coins) {
        c.spin += dt * 5
        if (!c.taken && Math.hypot(c.x - kart.x, c.y - kart.y) < T.coinRadius) {
          c.taken = true
          run.coins++
          run.score += T.coinScore
          sfx.gem()
          motion.buzz(10)
          fx.burst(c.x, c.y, C.gold, 8, 200, { size: 5, life: 0.4, gravity: 0 })
        }
      }
      if ((recAt -= dt) <= 0) {
        recAt = 1 / 15
        rec.push({ x: kart.x, y: kart.y, h: kart.h })
        trail.push({ x: kart.x, y: kart.y })
        if (trail.length > 24) trail.shift()
      }
    }

    function lap() {
      passedHalf = false
      const time = clock - lapStart
      lapStart = clock
      run.laps++
      run.score += T.lapScore
      const best = !run.bestLap || time < run.bestLap
      if (best) {
        run.bestLap = time
        save.data.kartBestLap = Math.round(time * 100) / 100
        ghost = rec
        fx.float(640, 300, `Best lap ${time.toFixed(2)} s!`, C.lime, 40)
        sfx.cheer()
      } else {
        fx.float(640, 300, `Lap ${time.toFixed(2)} s`, C.ink, 34)
        sfx.goal()
      }
      rec = []
      motion.buzz(40)
      placeCoins()
    }

    // The track is baked once: snap-together plastic pieces on the lab's blueprint floor, with
    // red and white kerbs, a start line and a few toys left lying about.
    let baked = null
    let floor = null
    function bakeFloor() {
      const c = document.createElement('canvas')
      c.width = W
      c.height = H
      paintBlueprint(c.getContext('2d'), W, H, FLOOR)
      floor = c
    }
    function bake() {
      const c = document.createElement('canvas')
      c.width = W * 2
      c.height = H * 2
      const g = c.getContext('2d')
      g.scale(2, 2)
      paintBlueprint(g, W, H, FLOOR)
      const line = (color, width, dx = 0, dy = 0, dash = []) => {
        g.beginPath()
        TRACK.forEach((p, i) => (i ? g.lineTo(p.x + dx, p.y + dy) : g.moveTo(p.x + dx, p.y + dy)))
        g.closePath()
        g.lineJoin = 'round'
        g.setLineDash(dash)
        g.strokeStyle = color
        g.lineWidth = width
        g.stroke()
        g.setLineDash([])
      }
      const lit = (color, up, down) => {
        const l = g.createLinearGradient(0, 100, W * 0.5, H)
        l.addColorStop(0, shade(color, up))
        l.addColorStop(1, shade(color, down))
        return l
      }
      // a soft shadow, then the slab's side, its ink edge and the kerb blocks on top
      line('rgba(3,5,18,0.22)', T.width + 34, 10, 18)
      line('rgba(3,5,18,0.3)', T.width + 26, 7, 13)
      line(C.dark, T.width + 28, 0, 9)
      line('#26336f', T.width + 19, 0, 8)
      line(C.dark, T.width + 28)
      line(lit('#f4f6fb', 0, -0.18), T.width + 20)
      line(lit(C.red, 0.08, -0.18), T.width + 20, 0, 0, [24, 24])
      line(C.dark, T.width + 4)
      // the road: a bright lip on the edges that face the light, then the surface
      line('#8c9be0', T.width)
      line(lit('#5a6bb8', 0.06, -0.22), T.width - 5, 1.5, 2)
      line('rgba(238,242,255,0.38)', 5, 0, 0, [18, 22])
      // the joints between track pieces
      for (let i = 20; i < TRACK.length; i += 40) {
        const p = TRACK[i]
        for (const [o, col, lw] of [[0, 'rgba(10,15,34,0.6)', 3], [2.5, 'rgba(255,255,255,0.22)', 2]]) {
          g.strokeStyle = col
          g.lineWidth = lw
          g.beginPath()
          g.moveTo(p.x + p.tx * o - p.ty * (T.width / 2 - 3), p.y + p.ty * o + p.tx * (T.width / 2 - 3))
          g.lineTo(p.x + p.tx * o + p.ty * (T.width / 2 - 3), p.y + p.ty * o - p.tx * (T.width / 2 - 3))
          g.stroke()
        }
      }
      // start line: a checkered tile across the track
      const s = TRACK[0]
      g.save()
      g.translate(s.x, s.y)
      g.rotate(Math.atan2(s.ty, s.tx))
      g.fillStyle = C.dark
      g.fillRect(-16, -T.width / 2, 32, T.width)
      for (let k = 0; k < 8; k++)
        for (let j = 0; j < 2; j++) {
          if (!((k + j) % 2)) continue
          g.fillStyle = '#f4f6fb'
          g.fillRect(-13 + j * 13, -T.width / 2 + (k * T.width) / 8, 13, T.width / 8)
        }
      g.restore()
      for (const [kind, x, y, color, cols, rows] of TOYS) {
        if (kind === 'brick') drawBrick(g, x, y, shade(color, -0.12), cols, rows)
        else if (kind === 'cog') drawCog(g, x, y, shade(color, -0.12))
        else drawCone(g, x, y)
      }
      baked = c
    }

    /** A building brick lying on the floor: its front side, then the top with its studs. */
    function drawBrick(g, x, y, color, cols, rows) {
      const u = 22
      const w = cols * u + 6
      const h = rows * u + 6
      const l = x - w / 2
      const t = y - h / 2
      rrect(g, l + 7, t + 15, w, h, 8)
      g.fillStyle = 'rgba(3,5,18,0.42)'
      g.fill()
      rrect(g, l, t + 10, w, h, 7)
      plastic(g, shade(color, -0.45), l, t + 10, w, h)
      rrect(g, l, t, w, h, 7)
      plastic(g, color, l, t, w, h, { edge: 4 })
      for (let i = 0; i < cols; i++)
        for (let j = 0; j < rows; j++) {
          const sx = l + 3 + (i + 0.5) * u
          const sy = t + 3 + (j + 0.5) * u
          g.fillStyle = 'rgba(3,5,18,0.35)'
          g.beginPath()
          g.arc(sx + 2, sy + 3, 7, 0, Math.PI * 2)
          g.fill()
          gloss(g, sx, sy, 6.5, shade(color, 0.12), { edge: 1.5, shine: 0.7 })
        }
    }

    /** A little marker cone, seen from above and a touch in front. Pink and white: orange is the kart. */
    function drawCone(g, x, y) {
      groundShadow(g, x + 8, y + 12, 24, 13, 0.55)
      rrect(g, x - 15, y - 3, 30, 17, 5)
      plastic(g, shade(C.pink, -0.25), x - 15, y - 3, 30, 17)
      g.beginPath()
      g.moveTo(x - 10, y + 6)
      g.lineTo(x - 3.5, y - 24)
      g.quadraticCurveTo(x, y - 28, x + 3.5, y - 24)
      g.lineTo(x + 10, y + 6)
      g.quadraticCurveTo(x, y + 11, x - 10, y + 6)
      g.closePath()
      plastic(g, C.pink, x - 10, y - 26, 20, 36, { edge: 4 })
      g.save()
      g.clip()
      g.fillStyle = '#f4f6fb'
      g.fillRect(x - 12, y - 13, 24, 8)
      g.restore()
    }

    /** A plastic gear wheel lying flat. */
    function drawCog(g, x, y, color) {
      groundShadow(g, x + 8, y + 13, 44, 34, 0.55)
      const teeth = (dy) => {
        g.beginPath()
        for (let i = 0; i < 40; i++) {
          const a = (i / 40) * Math.PI * 2
          const r = i % 4 < 2 ? 32 : 24
          g.lineTo(x + Math.cos(a) * r, y + dy + Math.sin(a) * r)
        }
        g.closePath()
      }
      teeth(7)
      plastic(g, shade(color, -0.45), x - 32, y - 25, 64, 64)
      teeth(0)
      plastic(g, color, x - 32, y - 32, 64, 64, { edge: 4 })
      gloss(g, x, y, 9, FLOOR, { edge: 4, shine: 0 })
    }

    /** The kart from above: axles, wheels that turn with the steering, a body and its driver. */
    function drawKart(ctx, x, y, h, color, { alpha = 1, steer = 0 } = {}) {
      ctx.save()
      ctx.globalAlpha = alpha
      ctx.translate(x, y)
      ctx.scale(1.3, 1.3)
      if (alpha === 1) groundShadow(ctx, 5, 8, 28, 17, 0.55)
      ctx.rotate(h)
      for (const [wx, wy, front] of [[-13, -12, 0], [11, -12, 1], [-13, 12, 0], [11, 12, 1]]) {
        ctx.save()
        ctx.translate(wx, wy)
        ctx.rotate(front * steer * 0.45)
        rrect(ctx, -6.5, -4.5, 13, 9, 3)
        plastic(ctx, '#3a4468', -6.5, -4.5, 13, 9, { edge: 2.5, rot: h + front * steer * 0.45 })
        ctx.restore()
      }
      // bumper, body with a tapered nose, then the seat well
      rrect(ctx, 15, -9, 6, 18, 3)
      plastic(ctx, '#f4f6fb', 15, -9, 6, 18, { edge: 3, rot: h })
      ctx.beginPath()
      ctx.moveTo(-13, -10)
      ctx.lineTo(4, -9)
      ctx.lineTo(16, -5.5)
      ctx.quadraticCurveTo(20, 0, 16, 5.5)
      ctx.lineTo(4, 9)
      ctx.lineTo(-13, 10)
      ctx.quadraticCurveTo(-19, 0, -13, -10)
      ctx.closePath()
      plastic(ctx, color, -17, -10, 36, 20, { edge: 3.5, rot: h })
      ctx.fillStyle = C.dark
      rrect(ctx, -11, -7, 13, 14, 5)
      ctx.fill()
      // The driver's helmet keeps its light at the world's upper left; the visor turns.
      ctx.save()
      ctx.translate(-4.5, 0)
      ctx.rotate(-h)
      gloss(ctx, 0, 0, 6.5, '#f4f6fb', { edge: 2 })
      ctx.restore()
      ctx.strokeStyle = C.dark
      ctx.lineWidth = 2.5
      ctx.beginPath()
      ctx.arc(-4.5, 0, 4.5, -0.8, 0.8)
      ctx.stroke()
      ctx.restore()
    }

    /** A thick gold coin turning on its edge. */
    function drawCoin(ctx, c) {
      const turn = Math.cos(c.spin)
      const w = Math.abs(turn) * 12 + 1.5
      const thick = Math.abs(Math.sin(c.spin)) * 4 + 1
      groundShadow(ctx, c.x + 5, c.y + 13, 14, 6, 0.5)
      ctx.beginPath()
      ctx.ellipse(c.x + thick, c.y, w, 13, 0, 0, Math.PI * 2)
      plastic(ctx, shade(C.gold, -0.4), c.x + thick - w, c.y - 13, w * 2, 26)
      ctx.beginPath()
      ctx.ellipse(c.x, c.y, w, 13, 0, 0, Math.PI * 2)
      plastic(ctx, C.gold, c.x - w, c.y - 13, w * 2, 26, { edge: 3 })
      if (w < 5) return
      ctx.save()
      ctx.translate(c.x, c.y)
      ctx.scale(w / 13, 1)
      star(ctx, 0, 0, 7.5, 3.4, 5)
      ctx.fillStyle = shade(C.gold, -0.35)
      ctx.fill()
      ctx.restore()
      ctx.fillStyle = 'rgba(255,255,255,0.8)'
      ctx.beginPath()
      ctx.ellipse(c.x - w * 0.42, c.y - 7, w * 0.22, 2.4, -0.6, 0, Math.PI * 2)
      ctx.fill()
    }

    function draw(ctx) {
      if (!baked) {
        bake()
        bakeFloor()
      }
      ctx.drawImage(baked, 0, 0, W, H)
      for (const c of coins) {
        if (c.taken) continue
        drawCoin(ctx, c)
      }
      // the ghost of your best lap, driving the same moment of its lap
      if (ghost?.length) {
        const g = ghost[Math.min(ghost.length - 1, Math.floor((clock - lapStart) * 15))]
        drawKart(ctx, g.x, g.y, g.h, C.violet, { alpha: 0.45 })
      }
      // tyre marks while sliding
      ctx.strokeStyle = 'rgba(10,15,34,0.25)'
      ctx.lineWidth = 6
      ctx.beginPath()
      trail.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)))
      ctx.stroke()
      drawKart(ctx, kart.x, kart.y, kart.h, C.orange, { steer: kart.steer })
      // the wheel: how far you're turning (so the input is visible)
      const wx = 1180
      const wy = 700
      ctx.save()
      ctx.translate(wx, wy)
      ctx.rotate(kart.steer * 1.2)
      const turned = kart.steer * 1.2
      // a chunky rim with three spokes, orange at the top so the turn reads at a glance
      ctx.lineCap = 'round'
      for (const [lw, col] of [[15, C.dark], [8, '#c9d3ea']]) {
        ctx.lineWidth = lw
        ctx.strokeStyle = col
        ctx.beginPath()
        for (const a of [Math.PI / 2, Math.PI, 0]) {
          ctx.moveTo(0, 0)
          ctx.lineTo(Math.cos(a) * 38, Math.sin(a) * 38)
        }
        ctx.stroke()
      }
      ctx.lineWidth = 19
      ctx.strokeStyle = C.dark
      ctx.beginPath()
      ctx.arc(0, 0, 40, 0, Math.PI * 2)
      ctx.stroke()
      ctx.rotate(-turned)
      const rim = ctx.createLinearGradient(-40, -40, 20, 40)
      rim.addColorStop(0, '#ffffff')
      rim.addColorStop(0.5, '#c9d3ea')
      rim.addColorStop(1, '#6a77a8')
      ctx.lineWidth = 12
      ctx.strokeStyle = rim
      ctx.stroke()
      ctx.rotate(turned)
      ctx.lineCap = 'butt'
      ctx.strokeStyle = C.orange
      ctx.beginPath()
      ctx.arc(0, 0, 40, -Math.PI / 2 - 0.3, -Math.PI / 2 + 0.3)
      ctx.stroke()
      ctx.rotate(-turned)
      gloss(ctx, 0, 0, 12, C.teal, { edge: 5 })
      ctx.restore()
      if (run.bestLap) text(ctx, `Best ${run.bestLap.toFixed(2)} s`, 40, 128, { size: 22, weight: 800, align: 'left', outline: 6 })
      text(ctx, `This lap ${(clock - lapStart).toFixed(1)} s`, 40, 158, { size: 22, weight: 700, align: 'left', outline: 6 })
    }

    return run
  }
}
