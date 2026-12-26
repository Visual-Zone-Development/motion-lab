// Home Run Derby: ten pitches. Swing the phone like a bat as the ball reaches the plate:
// timing sets the direction (early pulls left, late goes right), swing strength sets the
// distance. Every swing shows how early or late it was read, after the measured phone delay.
import { C, H, W, clamp, easeOut, gloss, glossFill, groundShadow, lerp, paintBlueprint, panel, plastic, rand, rrect, shade, text } from '../gfx.js'

const easeInOut = (t) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2)
import { swingWord } from './common.js'

const RELEASE = { x: 640, y: 318 }
const PLATE = { x: 640, y: 655 }
/** Where the ball is as it crosses the plate (middle of the strike zone). */
const ZONE = { x: 640, y: 630 }
const SWING_TIME = 0.32 // seconds for the whole swing animation
const CONTACT_AT = 0.45 // fraction of it where the bat is level over the plate
const MAP = { x: 1060, y: 520, r: 210 }

export default {
  id: 'derby',
  name: 'Home Run Derby',
  blurb: 'Swing for the fences',
  phoneHint: 'Hold the phone like a bat. Swing hard as the ball reaches the plate.',
  // One swing per pitch: a long gap stops the follow-through counting as a second swing.
  // Timed at the moment the phone moves fastest (where a bat meets the ball), not at the
  // push's peak, which comes ~0.1 s earlier and made every swing need to start late.
  swing: { scale: 1, cd: 600, at: 'flip', gyro: true },
  music: { bpm: 120, root: 52, gain: 0.05, chords: [0, 5, 7, 5] },
  format: (v) => `${v} m`,
  medalLabel: (v) => `${v} m`,
  icon(ctx, x, y, s) {
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(-0.7)
    ctx.strokeStyle = C.dark
    ctx.lineWidth = s * 0.06
    ctx.beginPath()
    ctx.roundRect(-s * 0.08, -s * 0.5, s * 0.16, s * 0.8, s * 0.08)
    ctx.stroke()
    glossFill(ctx, C.orange, -s * 0.08, -s * 0.5, s * 0.16, s * 0.8)
    ctx.restore()
    gloss(ctx, x + s * 0.24, y - s * 0.22, s * 0.15, '#f4f6fb', { edge: s * 0.05 })
  },
  howTo: () => 'Swing as the ball arrives: early pulls left, late goes right',
  create(env) {
    const { motion, sfx, fx, input, TUNING } = env
    const T = TUNING.derby
    // The station's own clock stops while paused; swings arrive on the TV clock, so convert.
    let clock = 0
    let offset = performance.now() / 1000
    const now = () => clock
    let pitch = 0
    let phase = 'wait'
    let timer = T.waitTime
    let flight = 1
    let curve = 0
    let releasedAt = 0 // TV clock
    let pt = 0 // 0..1 along the pitch
    let swingAt = -99 // station clock time the last swing peaked (when the bat is over the plate)
    let lastErr = null // the last swing's timing error, for the meter
    // Learned from your swings: how late your swings read, so steady bias stops costing hits. Kept per
    // player with a phone (every phone and hand is different), or for the controller.
    let calib = (motion.phoneLive ? motion.calib('derby') : null) ?? env.save?.data.derbyCalib ?? 0
    let hit = null // { dist, angle, t, homer, foul }
    let lastRead = '' // how the last swing was read
    const errors = []
    const run = {
      score: 0,
      done: false,
      hits: 0,
      homers: 0,
      longest: 0,
      update,
      draw,
      /** The ballpark, baked once: game.js mirrors its edges past the stage on a wider or taller screen. */
      get backdrop() {
        return field
      },
      hudRight: () => `Pitch ${Math.min(pitch + 1, T.pitches)}/${T.pitches}`,
      stats: () => [
        ['Hits', `${run.hits} / ${T.pitches}`],
        ['Home runs', run.homers],
        ['Longest', `${run.longest} m`],
        ['Average timing', errors.length ? `${Math.round((errors.reduce((a, b) => a + Math.abs(b), 0) / errors.length) * 1000)} ms off` : '-']
      ],
      prompts: () => [
        ['a', 'Swing'],
        ['menu', 'Pause']
      ]
    }

    function nextPitch() {
      pitch++
      hit = null
      if (pitch >= T.pitches) {
        run.done = true
        return
      }
      phase = 'wait'
      timer = T.waitTime
    }

    function update(dt) {
      clock += dt
      offset = performance.now() / 1000 - clock
      if (hit) hit.t += dt
      timer -= dt
      const swing = motion.swings[0]
      if (swing) {
        swingAt = Math.min(clock, swing.t - offset - calib)
        sfx.whoosh(swing.power)
      }

      if (phase === 'wait' || phase === 'windup') {
        if (swing) {
          fx.float(640, 520, `Practice swing ${Math.round(swing.power * 100)}%`, C.quiet, 26)
          lastRead = ''
        }
        if (timer <= 0 && phase === 'wait') {
          phase = 'windup'
          timer = T.windup
        } else if (timer <= 0) {
          phase = 'pitch'
          const k = pitch / (T.pitches - 1)
          flight = lerp(T.flightStart, T.flightEnd, k) * rand(0.92, 1.08)
          if (pitch >= 4 && pitch % 3 === 1) flight *= 1.3 // changeup
          curve = pitch >= 2 ? rand(-1, 1) * Math.min(1, k + 0.3) : 0
          releasedAt = now()
          pt = 0
          sfx.click()
        }
        return
      }

      if (phase === 'pitch') {
        pt = (now() - releasedAt) / flight
        const arrive = releasedAt + flight
        if (swing) {
          const raw = swing.t - offset - arrive
          const err = raw - calib
          // Learn a steady bias slowly; a single early or late swing still pulls or goes the other way.
          if (Math.abs(raw) < 0.5) {
            calib = clamp(calib + err * T.learn, -T.learnMax, T.learnMax)
            if (swing.src === 'phone') motion.setCalib('derby', calib)
            else if (env.save) env.save.data.derbyCalib = calib // kept for the next round
          }
          errors.push(err)
          lastErr = err
          lastRead = err < 0 ? `${Math.round(-err * 1000)} ms early` : `${Math.round(err * 1000)} ms late`
          if (Math.abs(err) <= T.window) contact(err, swing.power)
          else {
            strike(err < 0 ? 'Too early!' : 'Too late!')
          }
          return
        }
        // Wait for a late phone message a little past the plate, then call it.
        if (now() > arrive + calib + T.window + motion.lag + 0.15) {
          lastRead = 'no swing'
          strike('Strike!')
        }
        return
      }

      if (phase === 'result' && timer <= 0) nextPitch()
    }

    function contact(err, power) {
      // Timing decides where it goes: early pulls to left field, on time goes up the middle,
      // late goes the other way. Only the very edges of the window go foul. Within the sweet
      // spot timing costs no distance.
      const off = Math.max(0, Math.abs(err) - T.sweet) / (T.window - T.sweet)
      const q = 1 - off
      const dist = Math.round(T.minDist + (T.maxDist - T.minDist) * power ** 0.8 * (0.4 + 0.6 * q))
      const side = clamp(err / T.window, -1, 1)
      const angle = (side / T.foulAt) * T.foulAngle
      const foul = Math.abs(side) > T.foulAt
      const where = foul ? '' : side < -0.3 ? 'Pulled to left field' : side > 0.3 ? 'Opposite field' : 'Up the middle'
      hit = { dist: foul ? 0 : dist, full: dist, angle, t: 0, homer: !foul && dist >= T.fence, foul, where }
      phase = 'result'
      timer = 2.4
      sfx.crack(power)
      motion.buzz(hit.homer ? 120 : 50)
      fx.hitstop(0.09)
      fx.kick(hit.homer ? 14 : 8)
      fx.blink(0.3)
      fx.burst(PLATE.x, PLATE.y - 20, C.ink, 18, 500, { life: 0.4, gravity: 0 })
      if (!foul) {
        run.hits++
        run.score += dist
        run.longest = Math.max(run.longest, dist)
        if (hit.homer) {
          run.homers++
          setTimeout(() => sfx.cheer(), 450)
        }
      } else sfx.miss()
    }
    function strike(label) {
      phase = 'result'
      timer = 1.4
      hit = null
      sfx.miss()
      sfx.thud()
      fx.float(640, 470, label, C.pink, 56)
      motion.buzz(30)
    }

    // The ballpark is a toy diorama on the lab bench, baked once: a blueprint back wall with plastic
    // clouds on strings, moulded stands full of peg people, a padded fence and a plastic field.
    let field = null
    function bakeField() {
      const c = document.createElement('canvas')
      c.width = W * 2
      c.height = H * 2
      const g = c.getContext('2d')
      g.scale(2, 2)
      paintBlueprint(g, W, 300, '#2c4796')
      for (const [cx, cy, s] of [[440, 142, 0.8], [880, 134, 1], [1130, 150, 0.7]]) drawCloud(g, cx, cy, s)
      drawStands(g)

      // the field: one sheet of green plastic, with mowing stripes converging on the mound
      const grass = g.createLinearGradient(0, 300, W * 0.3, H)
      grass.addColorStop(0, '#5fd68a')
      grass.addColorStop(0.45, '#37b06a')
      grass.addColorStop(1, '#1f7f52')
      g.fillStyle = grass
      g.fillRect(0, 300, W, H - 300)
      g.fillStyle = 'rgba(6,40,40,0.16)'
      for (let i = -12; i < 12; i += 2) {
        g.beginPath()
        g.moveTo(RELEASE.x + i * 60, 300)
        g.lineTo(RELEASE.x + (i + 1) * 60, 300)
        g.lineTo(RELEASE.x + (i + 1) * 260, H)
        g.lineTo(RELEASE.x + i * 260, H)
        g.fill()
      }
      // the fence: padded panels under a gold rail, with its shadow on the field
      g.fillStyle = 'rgba(4,6,20,0.3)'
      g.fillRect(0, 306, W, 12)
      for (let x = 0; x < W; x += 80) {
        rrect(g, x + 1, 274, 78, 32, 7)
        plastic(g, '#1f9a94', x, 274, 80, 32, { edge: 4 })
        g.fillStyle = 'rgba(255,255,255,0.22)'
        g.fillRect(x + 8, 282, 62, 3)
      }
      g.fillStyle = C.dark
      g.fillRect(0, 267, W, 11)
      g.fillStyle = C.gold
      g.fillRect(0, 269, W, 7)
      g.fillStyle = 'rgba(255,255,255,0.5)'
      g.fillRect(0, 269, W, 2)

      // foul lines: white strips let into the plastic
      for (const [lw, col] of [[11, C.dark], [6, '#f4f6fb']]) {
        g.strokeStyle = col
        g.lineWidth = lw
        for (const side of [-1, 1]) {
          g.beginPath()
          g.moveTo(PLATE.x + side * 40, PLATE.y + 60)
          g.lineTo(PLATE.x + side * 900, PLATE.y - 300)
          g.stroke()
        }
      }
      // the dirt: a clay-coloured tile laid on the field, its left edge catching the light
      g.beginPath()
      g.moveTo(PLATE.x - 520, H + 20)
      g.lineTo(RELEASE.x - 70, 336)
      g.lineTo(RELEASE.x + 70, 336)
      g.lineTo(PLATE.x + 520, H + 20)
      g.closePath()
      plastic(g, '#dd9f68', PLATE.x - 520, 336, 1040, H - 316, { edge: 7 })
      g.strokeStyle = 'rgba(255,247,234,0.45)'
      g.lineWidth = 4
      g.beginPath()
      g.moveTo(PLATE.x - 511, H + 20)
      g.lineTo(RELEASE.x - 64, 341)
      g.lineTo(RELEASE.x + 62, 341)
      g.stroke()
      // the mound: a raised disc
      groundShadow(g, RELEASE.x + 8, 360, 96, 18, 0.4)
      g.beginPath()
      g.ellipse(RELEASE.x, 351, 74, 17, 0, 0, Math.PI * 2)
      plastic(g, '#a86c3c', RELEASE.x - 74, 334, 148, 34, { edge: 5 })
      g.beginPath()
      g.ellipse(RELEASE.x, 345, 72, 15, 0, 0, Math.PI * 2)
      glossFill(g, '#eab07a', RELEASE.x - 72, 330, 144, 30)
      // home plate: a thick white tile
      const plate = (dy) => {
        g.beginPath()
        g.moveTo(PLATE.x - 40, PLATE.y + 50 + dy)
        g.lineTo(PLATE.x + 40, PLATE.y + 50 + dy)
        g.lineTo(PLATE.x + 40, PLATE.y + 64 + dy)
        g.lineTo(PLATE.x, PLATE.y + 80 + dy)
        g.lineTo(PLATE.x - 40, PLATE.y + 64 + dy)
        g.closePath()
      }
      plate(7)
      plastic(g, '#9aa6d6', PLATE.x - 40, PLATE.y + 57, 80, 30, { edge: 6 })
      plate(0)
      plastic(g, '#f4f6fb', PLATE.x - 40, PLATE.y + 50, 80, 30, { edge: 3 })
      field = c
    }

    /** A plastic cloud hanging from the top of the diorama on two strings. */
    function drawCloud(g, cx, cy, s) {
      const puffs = [[-46, 8, 30], [-6, -8, 42], [42, 4, 33], [8, 14, 30]]
      g.strokeStyle = 'rgba(238,242,255,0.55)'
      g.lineWidth = 2
      for (const dx of [-34, 34]) {
        g.beginPath()
        g.moveTo(cx + dx * s, 0)
        g.lineTo(cx + dx * s, cy)
        g.stroke()
      }
      const blob = (grow) => {
        g.beginPath()
        for (const [dx, dy, r] of puffs) {
          g.moveTo(cx + dx * s + r * s + grow, cy + dy * s)
          g.arc(cx + dx * s, cy + dy * s, r * s + grow, 0, Math.PI * 2)
        }
      }
      blob(4)
      g.fillStyle = C.dark
      g.fill()
      blob(0)
      const body = g.createLinearGradient(cx - 40 * s, cy - 50 * s, cx + 20 * s, cy + 45 * s)
      body.addColorStop(0, '#ffffff')
      body.addColorStop(0.5, '#dfe7fb')
      body.addColorStop(1, '#94a6dc')
      g.fillStyle = body
      g.fill()
      g.fillStyle = 'rgba(255,255,255,0.9)'
      g.beginPath()
      g.ellipse(cx - 20 * s, cy - 32 * s, 13 * s, 6 * s, -0.5, 0, Math.PI * 2)
      g.fill()
    }

    /** Three moulded tiers, each with a row of peg people behind its rail. */
    function drawStands(g) {
      let q = 11
      const rnd = () => ((q = (q * 16807) % 2147483647) / 2147483647)
      // Calm versions of the toy colours: the crowd sits behind the play. No orange: that's the bat.
      const shirts = [C.teal, C.violet, C.pink, C.lime, '#dfe6fa'].map((c) => shade(c, -0.22))
      const skins = ['#f4d3b8', '#d9a47c', '#9c6a4a', '#f0c49c']
      ;['#5a6cc4', '#4c5db2', '#3f4f9f'].forEach((tier, i) => {
        const y = 206 + i * 24
        g.fillStyle = shade('#3f4f9f', -0.5)
        g.fillRect(0, y - 14, W, 24)
        for (let x = 16 + (i % 2) * 16; x < W; x += 32) {
          const lift = rnd() * 4
          const shirt = shirts[Math.floor(rnd() * shirts.length)]
          rrect(g, x - 9, y - 8 - lift, 18, 24, 8)
          plastic(g, shirt, x - 9, y - 8 - lift, 18, 24, { edge: 3 })
          gloss(g, x, y - 14 - lift, 7.5, skins[Math.floor(rnd() * skins.length)], { edge: 2.5, shine: 0.7 })
        }
        g.beginPath()
        g.rect(-10, y + 4, W + 20, 24)
        plastic(g, tier, 0, y + 4, W, 24, { edge: 4 })
        g.fillStyle = 'rgba(255,255,255,0.3)'
        g.fillRect(0, y + 6, W, 3)
      })
    }

    function draw(ctx) {
      if (!field) bakeField()
      ctx.drawImage(field, 0, 0, W, H)
      // Strike zone.
      ctx.strokeStyle = 'rgba(255,255,255,0.45)'
      ctx.lineWidth = 4
      ctx.setLineDash([10, 8])
      ctx.strokeRect(PLATE.x - 70, PLATE.y - 90, 140, 130)
      ctx.setLineDash([])

      drawPitcher(ctx)
      // The ball passes the batter, so it's drawn over them once it's at the plate.
      const late = phase === 'pitch' && pt > 0.85
      if (phase === 'pitch' && !late) drawBall(ctx)
      drawBatter(ctx)
      if (late) drawBall(ctx)
      if (hit) drawHit(ctx)

      if (lastRead) {
        text(ctx, `Last swing: ${lastRead}`, 40, 130, { size: 24, weight: 800, align: 'left', outline: 6 })
        drawMeter(ctx, 40, 160)
        if (Math.abs(calib) >= 0.02) text(ctx, `Timing auto-adjust ${calib > 0 ? '+' : ''}${Math.round(calib * 1000)} ms`, 40, 222, { size: 18, weight: 700, align: 'left', color: C.ink, outline: 5 })
      }
      if (phase === 'wait' && !hit) text(ctx, swingWord(motion, input), 640, 470, { size: 30, weight: 800, outline: 8 })
    }

    /** A tube of plastic through the points: an ink edge, the colour, and a lit line along its top left. */
    function limb(ctx, pts, w, color) {
      ctx.lineCap = 'round'
      ctx.lineJoin = 'round'
      const path = (o) => {
        ctx.beginPath()
        pts.forEach(([x, y], i) => (i ? ctx.lineTo(x + o, y + o) : ctx.moveTo(x + o, y + o)))
      }
      for (const [o, lw, col] of [[0, w + Math.max(4, w * 0.4), C.dark], [0, w, shade(color, -0.2)], [-w * 0.1, w * 0.66, color], [-w * 0.2, w * 0.2, shade(color, 0.45)]]) {
        path(o)
        ctx.lineWidth = lw
        ctx.strokeStyle = col
        ctx.stroke()
      }
    }

    /** The other team's peg player: winds up with a high knee, then snaps the arm over. */
    function drawPitcher(ctx) {
      const wind = phase === 'windup' ? clamp(1 - timer / T.windup, 0, 1) : 0
      const thrown = phase === 'pitch' ? 1 - clamp(pt / 0.35, 0, 1) : 0 // 1 at release, settling back
      const x = RELEASE.x
      const y = 300
      const lean = wind * -5 + thrown * 5
      const knee = Math.sin(Math.min(1, wind * 1.15) * Math.PI) * 14
      groundShadow(ctx, x + 8, 347, 40, 9, 0.45)
      // legs: the far one plants, the near one lifts in the windup and strides at release
      limb(ctx, [[x - 8, y + 24], [x - 9, y + 42]], 11, '#e9edf7')
      limb(ctx, [[x + 8, y + 24], [x + 9 + knee * 0.3, y + 42 - knee + thrown * 2]], 11, '#e9edf7')
      rrect(ctx, x - 18 + lean, y - 14, 36, 44, 14)
      plastic(ctx, C.pink, x - 18 + lean, y - 14, 36, 44, { edge: 5 })
      // glove arm
      limb(ctx, [[x - 15 + lean, y - 2], [x - 25 + lean, y + 10 - wind * 8]], 9, C.pink)
      gloss(ctx, x - 26 + lean, y + 12 - wind * 8, 7, '#8a5a34', { edge: 3 })
      // head and cap
      const hy = y - 27
      gloss(ctx, x + lean * 1.4, hy, 16, '#f4d3b8', { edge: 5, shine: 0.6 })
      ctx.beginPath()
      ctx.arc(x + lean * 1.4, hy - 2, 16, Math.PI, 0)
      ctx.closePath()
      plastic(ctx, C.pink, x + lean * 1.4 - 16, hy - 18, 32, 17, { edge: 4 })
      rrect(ctx, x + lean * 1.4 - 13, hy - 5, 26, 6, 3)
      plastic(ctx, shade(C.pink, -0.25), x - 13, hy - 5, 26, 6, { edge: 3 })
      // throwing arm: back and over the shoulder, then down through the throw
      const a = phase === 'windup' ? 0.4 - easeInOut(wind) * 2.9 : phase === 'pitch' ? lerp(0.4, 1.1, thrown) : 0.4
      const sx = x + 15 + lean
      const ex = sx + Math.cos(a) * 24
      const ey = y - 2 + Math.sin(a) * 24
      limb(ctx, [[sx, y - 2], [ex, ey]], 9, C.pink)
      gloss(ctx, ex, ey, 5.5, phase === 'windup' ? '#f6f7fb' : '#f4d3b8', { edge: 3 })
    }

    /** 0 at the pitcher, 1 over the plate: true perspective, so it grows fast at the end. */
    function depth(t) {
      const z = (u) => 1 / (T.camera + T.distance * (1 - u))
      return (z(t) - z(0)) / (z(1) - z(0))
    }

    function drawBall(ctx) {
      const t = clamp(pt, 0, 1.25)
      const k = depth(t)
      const x = lerp(RELEASE.x, ZONE.x, k) + Math.sin(Math.PI * Math.min(t, 1)) * curve * 70
      const y = lerp(RELEASE.y, ZONE.y, k)
      const r = lerp(5, 24, k)
      // Its shadow runs down the dirt and sits on the plate as the ball crosses it.
      groundShadow(ctx, x, lerp(345, PLATE.y + 62, k), r * 1.3, r * 0.45, 0.4)
      gloss(ctx, x, y, r, '#f6f7fb', { edge: Math.max(2, r * 0.15), shine: 0.9 })
      ctx.strokeStyle = C.red
      ctx.lineWidth = Math.max(1.5, r * 0.1)
      ctx.beginPath()
      ctx.arc(x - r * 0.9, y, r * 0.7, -0.9, 0.9)
      ctx.stroke()
    }

    /**
     * A right-handed batter, seen from behind the catcher: a chunky plastic figure left of the
     * plate, bat up over the right shoulder, who sweeps it across the plate. The swing is drawn
     * from the moment it peaked, so the bat is level over the plate at the instant it counted.
     */
    function drawBatter(ctx) {
      const bx = 470
      const by = 772
      const p = (clock - swingAt) / SWING_TIME + CONTACT_AT
      const swinging = p < 1
      const held = !swinging && clock - swingAt < 0.8 // holding the follow-through
      const turn = swinging ? clamp((p - 0.2) / 0.6, 0, 1) : held ? 1 : 0
      // Waiting: he sways on his feet and waggles the bat. It fades in, so nothing snaps.
      const idle = clamp((clock - swingAt - 0.8) * 2, 0, 1)
      const sway = Math.sin(clock * 3.2) * 3 * idle
      ctx.save()
      ctx.lineJoin = 'round'
      ctx.lineCap = 'round'
      groundShadow(ctx, bx + 30, by + 4, 160, 30, 0.5)
      // Legs and shoes; the front foot steps toward the pitcher with the swing.
      for (const [lx, step] of [[-52, 0], [12, turn * 10]]) {
        rrect(ctx, bx + lx + step, by - 158, 44, 146, 18)
        plastic(ctx, '#e9edf7', bx + lx + step, by - 158, 44, 146, { edge: 7 })
        rrect(ctx, bx + lx + step - 5, by - 26, 58, 30, 14)
        plastic(ctx, shade(C.teal, -0.4), bx + lx + step - 5, by - 26, 58, 30, { edge: 7 })
      }
      // Torso turns toward the pitcher as the swing comes through.
      const tx = bx - 64 + turn * 10 + sway
      const tw = 122 - turn * 18
      rrect(ctx, tx, by - 306, tw, 176, 40)
      plastic(ctx, C.teal, tx, by - 306, tw, 176, { edge: 7 })
      ctx.save()
      ctx.clip()
      ctx.fillStyle = 'rgba(255,255,255,0.25)'
      ctx.fillRect(tx, by - 306, 11, 176)
      ctx.fillStyle = 'rgba(8,10,40,0.18)'
      ctx.fillRect(tx + tw - 18, by - 306, 18, 176)
      ctx.fillStyle = C.dark
      ctx.fillRect(tx, by - 156, tw, 13) // belt
      ctx.restore()

      // Hands and bat. Angle 0 points straight up; the swing turns it clockwise, level over
      // the plate (pointing right) at contact, then on into the follow-through.
      const hx = bx + 40 + turn * 30 + sway
      const hy = by - 190 + turn * 15
      // The far arm, behind the helmet.
      limb(ctx, [[bx + 30 + sway, by - 270], [bx + 66 + turn * 8 + sway, by - 232], [hx + 2, hy - 8]], 26, C.teal)
      // Helmet with its brim toward the plate.
      const helmet = shade(C.teal, -0.15)
      ctx.beginPath()
      ctx.ellipse(bx + 46 + sway, by - 332, 28, 11, 0.2, 0, Math.PI * 2)
      plastic(ctx, shade(helmet, -0.2), bx + 18, by - 343, 56, 22, { edge: 7 })
      gloss(ctx, bx + 4 + sway, by - 342, 46, helmet, { edge: 7 })
      ctx.beginPath()
      ctx.ellipse(bx + 4 + sway, by - 342, 13, 45, 0.12, -Math.PI * 0.5, Math.PI * 0.5)
      ctx.lineWidth = 7
      ctx.strokeStyle = 'rgba(244,246,251,0.85)'
      ctx.stroke()

      // The barrel comes down from over the back shoulder, level across the plate at contact,
      // then wraps up and away over the front shoulder (shorter: it's swinging into the scene).
      let a = -0.45 + Math.sin(clock * 3.2 + 0.8) * 0.06 * idle
      let len = 1
      const finish = { a: 0.55, len: 0.62 }
      if (swinging && p < CONTACT_AT) a = lerp(-0.45, Math.PI / 2, easeInOut(clamp(p / CONTACT_AT, 0, 1)))
      else if (swinging) {
        const e = easeOut((p - CONTACT_AT) / (1 - CONTACT_AT))
        a = lerp(Math.PI / 2, finish.a, e)
        len = lerp(1, finish.len, e)
      } else if (held) ({ a, len } = finish)
      ctx.save()
      ctx.translate(hx, hy)
      ctx.rotate(a)
      ctx.scale(1, len)
      ctx.beginPath()
      ctx.moveTo(-9, 24)
      ctx.lineTo(9, 24)
      ctx.lineTo(20, -228)
      ctx.arc(0, -228, 20, 0, Math.PI, true)
      ctx.closePath()
      ctx.lineWidth = 7
      ctx.strokeStyle = C.dark
      ctx.stroke()
      const bat = ctx.createLinearGradient(-20, 0, 20, 0)
      bat.addColorStop(0, shade(C.orange, 0.3))
      bat.addColorStop(0.55, C.orange)
      bat.addColorStop(1, shade(C.orange, -0.35))
      ctx.fillStyle = bat
      ctx.fill()
      ctx.fillStyle = 'rgba(255,255,255,0.65)'
      rrect(ctx, -12, -226, 6, 92, 3)
      ctx.fill()
      ctx.restore()
      // The near arm and both gloves, over the handle.
      limb(ctx, [[bx - 38 + turn * 12 + sway, by - 262], [bx - 12 + turn * 16 + sway, by - 196], [hx - 4, hy + 8]], 26, C.teal)
      gloss(ctx, hx + 3, hy - 9, 15, '#f4f6fb', { edge: 6, shine: 0.5 })
      gloss(ctx, hx - 2, hy + 10, 15, '#f4f6fb', { edge: 6, shine: 0.8 })
      ctx.restore()
    }

    /** Where the last swing landed: early pulls left, late goes right. */
    function drawMeter(ctx, x, y) {
      const w = 300
      panel(ctx, x, y, w, 40, { r: 12, lw: 4 })
      const sweet = (T.sweet / T.window) * (w / 2)
      ctx.fillStyle = 'rgba(182,240,74,0.45)'
      ctx.fillRect(x + w / 2 - sweet, y + 4, sweet * 2, 32)
      text(ctx, 'early', x + 12, y + 20, { size: 16, weight: 800, align: 'left', color: C.quiet })
      text(ctx, 'late', x + w - 12, y + 20, { size: 16, weight: 800, align: 'right', color: C.quiet })
      if (lastErr === null) return
      const mx = x + w / 2 + clamp(lastErr / T.window, -1.1, 1.1) * (w / 2 - 8)
      ctx.fillStyle = Math.abs(lastErr) <= T.window ? C.gold : C.pink
      ctx.fillRect(mx - 4, y - 4, 8, 48)
    }

    function drawHit(ctx) {
      const k = clamp(hit.t / 1.5, 0, 1)
      // The ball climbs and shrinks into the sky in its direction.
      const bx = PLATE.x + Math.sin(hit.angle) * 700 * easeOut(k)
      const by = PLATE.y - 60 - Math.sin(Math.PI * k * 0.8) * 520 - k * 80
      const r = lerp(22, 4, easeOut(k))
      gloss(ctx, bx, by, r, '#f6f7fb', { edge: 3 })

      // Field map with the landing spot.
      panel(ctx, MAP.x - MAP.r - 20, MAP.y - MAP.r - 30, MAP.r * 2 + 40, MAP.r + 70, { r: 18 })
      ctx.beginPath()
      ctx.moveTo(MAP.x, MAP.y)
      ctx.arc(MAP.x, MAP.y, MAP.r, -Math.PI / 2 - T.foulAngle, -Math.PI / 2 + T.foulAngle)
      ctx.closePath()
      plastic(ctx, '#37b06a', MAP.x - MAP.r, MAP.y - MAP.r, MAP.r * 2, MAP.r)
      const fr = (T.fence / T.maxDist) * MAP.r
      ctx.strokeStyle = C.gold
      ctx.lineWidth = 4
      ctx.beginPath()
      ctx.arc(MAP.x, MAP.y, fr, -Math.PI / 2 - T.foulAngle, -Math.PI / 2 + T.foulAngle)
      ctx.stroke()
      const d = (hit.full / T.maxDist) * MAP.r * easeOut(k)
      const lx = MAP.x + Math.sin(hit.angle) * d
      const ly = MAP.y - Math.cos(hit.angle) * d
      ctx.strokeStyle = 'rgba(255,255,255,0.6)'
      ctx.setLineDash([6, 6])
      ctx.beginPath()
      ctx.moveTo(MAP.x, MAP.y)
      ctx.lineTo(lx, ly)
      ctx.stroke()
      ctx.setLineDash([])
      gloss(ctx, lx, ly, 9, '#f6f7fb', { edge: 4 })
      const shown = Math.round(hit.full * easeOut(k))
      const label = hit.foul ? 'FOUL' : k >= 1 && hit.homer ? 'HOME RUN!' : `${shown} m`
      text(ctx, label, 640, 200, { size: hit.homer && k >= 1 ? 90 : 72, weight: 900, color: hit.foul ? C.pink : hit.homer && k >= 1 ? C.gold : C.ink, outline: 14 })
      if (hit.where) text(ctx, hit.where, 640, 262, { size: 30, weight: 800, outline: 8 })
      if (k >= 1 && hit.homer && !hit.burst) {
        hit.burst = true
        fx.burst(640, 200, C.gold, 40, 600)
        fx.burst(640, 200, C.pink, 30, 500)
      }
    }

    return run
  }
}
