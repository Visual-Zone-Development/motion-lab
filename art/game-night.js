// Game night: the phone in your hand is the controller, the TV runs the game. The TV shows the real
// Marble Maze (its own create/update/draw, fed a tilt), and the phone shows the controller screen the
// game sends it while you tilt (the hint card and the big BRAKE button).
import { C, drawGrid, groundShadow, glossFill, panel, phoneGlyph, rrect, rgba, text } from '../gfx.js'
import maze from '../stations/maze.js'
import { TUNING } from '../tuning.js'

const TAU = Math.PI * 2
/** The tilt the scene shows: the phone leans right and away, and the marble rolls the same way. */
const TILT = { x: 0.75, y: 0.35 }
const PHONE_LEAN = 0.32

/** A frame of the game as the TV shows it: the backdrop and Marble Maze after a second of tilting. */
function tvFrame() {
  const c = document.createElement('canvas')
  c.width = 1280
  c.height = 800
  const g = c.getContext('2d')
  const noop = () => {}
  const quiet = new Proxy({}, { get: () => noop })
  const env = {
    motion: { tilt: { ...TILT }, source: 'phone', fireHeld: false },
    sfx: quiet,
    fx: quiet,
    input: { pointer: { down: false, x: 0, y: 0 }, mode: 'phone' },
    TUNING
  }
  const run = maze.create(env)
  for (let i = 0; i < 40; i++) run.update(1 / 60)
  drawGrid(g)
  run.draw(g)
  // the bar the game draws over every station (drawHud in game.js), a little way into a round
  panel(g, 16, 16, 1280 - 120, 72, { fill: 'rgba(10,15,34,0.82)', r: 20, lw: 0 })
  maze.icon(g, 54, 52, 44)
  text(g, maze.name, 88, 52, { size: 30, weight: 800, align: 'left' })
  text(g, '225', 640, 52, { size: 42, weight: 900, color: C.gold, outline: 8 })
  text(g, 'phone motion', 640 + 110, 52, { size: 18, weight: 700, align: 'left', color: C.quiet })
  text(g, '64s', 1280 - 130, 52, { size: 32, weight: 800, align: 'right', color: C.ink })
  return c
}

/** The phone's controller screen, drawn into the phone's screen rectangle (in the phone's own frame). */
function controllerScreen(ctx, x, y, w, h) {
  ctx.save()
  rrect(ctx, x, y, w, h, w * 0.08)
  ctx.clip()
  const bg = ctx.createLinearGradient(0, y, 0, y + h)
  bg.addColorStop(0, '#1b2556')
  bg.addColorStop(1, '#0e1534')
  ctx.fillStyle = bg
  ctx.fillRect(x, y, w, h)
  // the hint card
  const cx = x + w / 2
  rrect(ctx, x + w * 0.08, y + h * 0.06, w * 0.84, h * 0.17, w * 0.07)
  ctx.fillStyle = '#2a3670'
  ctx.fill()
  text(ctx, 'Tilt to roll', cx, y + h * 0.145, { size: w * 0.13, weight: 800, color: C.ink })
  // a tilt arrow, the way the phone is leaning
  ctx.save()
  ctx.translate(cx, y + h * 0.36)
  ctx.strokeStyle = C.teal
  ctx.lineCap = ctx.lineJoin = 'round'
  ctx.lineWidth = w * 0.06
  ctx.beginPath()
  ctx.arc(0, w * 0.5, w * 0.48, -Math.PI / 2 - 0.5, -Math.PI / 2 + 0.5)
  ctx.stroke()
  const tip = -Math.PI / 2 + 0.5
  const tx = Math.cos(tip) * w * 0.48
  const ty = w * 0.5 + Math.sin(tip) * w * 0.48
  ctx.beginPath()
  ctx.moveTo(tx - w * 0.1, ty - w * 0.06)
  ctx.lineTo(tx + w * 0.02, ty + w * 0.02)
  ctx.lineTo(tx - w * 0.1, ty + w * 0.1)
  ctx.stroke()
  ctx.restore()
  // the big button
  const by = y + h * 0.7
  const r = w * 0.3
  ctx.beginPath()
  ctx.arc(cx, by, r, 0, TAU)
  ctx.lineWidth = w * 0.035
  ctx.strokeStyle = C.dark
  ctx.stroke()
  glossFill(ctx, C.orange, cx - r, by - r, r * 2, r * 2)
  text(ctx, 'BRAKE', cx, by + r * 0.04, { size: w * 0.13, weight: 900, color: C.ink, outline: w * 0.03 })
  ctx.restore()
}

/** A turning arrow over the top of the phone: it's being tilted clockwise. */
function tiltMark(ctx, x, y, h, lean, u) {
  const r = h * 0.62
  const up = -Math.PI / 2 + lean
  const a0 = up - 0.62
  const a1 = up + 0.3
  const hx = x + Math.cos(a1) * r
  const hy = y + Math.sin(a1) * r
  const t = a1 + Math.PI / 2
  ctx.save()
  ctx.lineCap = ctx.lineJoin = 'round'
  for (const [w, col] of [[18, C.dark], [10, C.ink]]) {
    ctx.lineWidth = w * u
    ctx.strokeStyle = col
    ctx.beginPath()
    ctx.arc(x, y, r, a0, a1)
    ctx.stroke()
    ctx.beginPath()
    ctx.moveTo(hx - Math.cos(t - 0.65) * 30 * u, hy - Math.sin(t - 0.65) * 30 * u)
    ctx.lineTo(hx, hy)
    ctx.lineTo(hx - Math.cos(t + 0.65) * 30 * u, hy - Math.sin(t + 0.65) * 30 * u)
    ctx.stroke()
  }
  ctx.restore()
}

function pool(ctx, x, y, r, col, a) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r)
  g.addColorStop(0, rgba(col, a))
  g.addColorStop(1, rgba(col, 0))
  ctx.fillStyle = g
  ctx.fillRect(x - r, y - r, r * 2, r * 2)
}

/** Draw the scene on a W×H canvas. On a cover the top quarter is left for the title. */
export function drawGameNight(ctx, W, H, cover) {
  const tall = W / H < 2.2
  const u = cover ? H / 560 : Math.min(H / 470, W / (tall ? 1250 : 1500))
  const cx = cover ? W * 0.5 : W * (tall ? 0.58 : 0.5)
  const cy = cover ? H * 0.63 : H * 0.5
  // the room: dark, lit by the TV
  const room = ctx.createLinearGradient(0, 0, 0, H)
  room.addColorStop(0, '#141c44')
  room.addColorStop(1, '#060a1c')
  ctx.fillStyle = room
  ctx.fillRect(0, 0, W, H)
  // the TV, right of centre: thin bezel, two feet, its screen lighting the wall
  const tw = (cover ? 520 : 600) * u
  const th = tw * 9 / 16
  const tx = cx + (cover ? 95 : 120) * u
  const ty = cy - (cover ? 40 : 30) * u
  ctx.save()
  ctx.globalCompositeOperation = 'lighter'
  pool(ctx, tx, ty, tw * 1.05, '#3a6dff', 0.28)
  pool(ctx, tx, ty, tw * 0.6, C.teal, 0.12)
  ctx.restore()
  // the floor the TV stands on
  const floorY = ty + th / 2 + 34 * u
  ctx.fillStyle = 'rgba(2,4,14,0.55)'
  ctx.fillRect(0, floorY, W, H - floorY)
  ctx.fillStyle = 'rgba(80,120,255,0.12)'
  ctx.fillRect(0, floorY, W, 2 * u)
  for (const side of [-1, 1]) {
    ctx.fillStyle = '#05070f'
    ctx.beginPath()
    ctx.moveTo(tx + side * tw * 0.36, ty + th / 2)
    ctx.lineTo(tx + side * tw * 0.42, floorY)
    ctx.lineTo(tx + side * tw * 0.36 + side * 10 * u, floorY)
    ctx.lineTo(tx + side * tw * 0.33, ty + th / 2)
    ctx.fill()
  }
  groundShadow(ctx, tx, floorY, tw * 0.5, 10 * u, 0.6)
  rrect(ctx, tx - tw / 2 - 10 * u, ty - th / 2 - 10 * u, tw + 20 * u, th + 20 * u, 12 * u)
  ctx.fillStyle = '#05070f'
  ctx.fill()
  ctx.lineWidth = 3 * u
  ctx.strokeStyle = '#2a3366'
  ctx.stroke()
  // the game on the screen
  const frame = tvFrame()
  ctx.save()
  ctx.beginPath()
  ctx.rect(tx - tw / 2, ty - th / 2, tw, th)
  ctx.clip()
  const fw = tw
  const fh = tw * 800 / 1280
  ctx.drawImage(frame, tx - fw / 2, ty - fh / 2, fw, fh)
  // glass
  ctx.fillStyle = 'rgba(255,255,255,0.06)'
  ctx.beginPath()
  ctx.moveTo(tx - tw / 2, ty + th * 0.2)
  ctx.lineTo(tx - tw * 0.05, ty - th / 2)
  ctx.lineTo(tx + tw * 0.15, ty - th / 2)
  ctx.lineTo(tx - tw / 2, ty + th / 2)
  ctx.fill()
  ctx.restore()
  // the phone, big in front and left, leaning the way the marble rolls
  const pw = 200 * u
  const ph = 380 * u
  const px = cx - (cover ? 235 : 360) * u
  const py = cy + (cover ? 70 : 60) * u
  // its signal to the TV: sensor waves from the phone's side (on the cover the TV sits too close)
  const wx = px + pw * 0.62
  const wy = py - ph * 0.08
  for (let i = 0; i < (cover ? 0 : 3); i++) {
    ctx.save()
    ctx.lineCap = 'round'
    ctx.beginPath()
    ctx.arc(wx, wy, (34 + i * 30) * u, -0.55, 0.55)
    ctx.lineWidth = 10 * u
    ctx.strokeStyle = rgba(C.teal, 0.95 - i * 0.25)
    ctx.shadowColor = C.teal
    ctx.shadowBlur = 16 * u
    ctx.stroke()
    ctx.restore()
  }
  groundShadow(ctx, px + 30 * u, py + ph * 0.6, pw * 0.8, 20 * u, 0.5)
  phoneGlyph(ctx, px, py, pw, ph, { rot: PHONE_LEAN, screen: '#1b2556' })
  ctx.save()
  ctx.translate(px, py)
  ctx.rotate(PHONE_LEAN)
  controllerScreen(ctx, -pw / 2 + pw * 0.12, -ph / 2 + ph * 0.1, pw * 0.76, ph * 0.76)
  ctx.restore()
  tiltMark(ctx, px, py, ph, PHONE_LEAN, u)
}
