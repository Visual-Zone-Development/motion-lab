/** Every gameplay number. Stations read their own section. */
export const TUNING = {
  readyTime: 2, // the countdown; stations with centerOnReady also take their centre during it
  safetyMin: 2.5, // seconds the safety screen stays up before this machine can skip it
  motion: {
    tiltRange: 25, // degrees from neutral for full tilt (divided by the sensitivity setting)
    defaultBeta: 35,
    swingThresholds: [8, 12, 17], // m/s² for Low / Medium / High
    padPower: 0.8, // swing power for a button press
    swipeMin: 70, // px a mouse/touch drag needs to count as a swipe
    swipeFull: 2600, // px/s for a full-power swipe
    pingEvery: 1.0,
    filterMin: 1.6, // Hz: smoothing for slow, small movement (lower = steadier, but laggier)
    filterBeta: 0.6, // how quickly fast movement cuts through the smoothing
    wheelRange: 70, // degrees of wheel turn for full lock
    wheelFilter: 2.2, // Hz: the wheel is smoothed less than tilt, so steering stays quick
    gyroSpread: 0.03, // s over which a burst of gyro readings is played out (smooths network bursts)
    centerWait: 1.5, // s to wait for a still phone before re-centering anyway
    clockSamples: 8, // clock checks kept; the fastest round trip of these sets the clock difference
    fullSwing: 32, // m/s² for a full-power swing
    dirDeadzone: 2, // m/s² of sideways push a swing needs to have a direction
    peakMs: 110, // longest a flick or shake can last
    flipWindowMs: 260, // longest a bat swing waits for its push-to-stop turn
    gyroSwingK: 1 / 30, // stations that count turning: 30 deg/s of turn = 1 m/s² of swing
    gyroTighten: 1.5, // deg/s: slower turns are scaled down (tremor, drift)
    gyroSmooth: [4, 12] // deg/s: turns slower than the first are smoothed, faster than the second are not
  },
  maze: { time: 90, accel: 1500, friction: 1.1, steer: 3.2, reverse: 2.5, brake: 7, maxSpeed: 720, radius: 15, bounce: 0.35, holeRadius: 17, levelScore: 100, gemScore: 25, medals: [250, 450, 650] },
  derby: { pitches: 10, waitTime: 1.1, windup: 0.55, flightStart: 1.15, flightEnd: 0.72, camera: 7, distance: 18, window: 0.24, sweet: 0.05, learn: 0.3, learnMax: 0.25, minDist: 30, maxDist: 165, fence: 110, foulAngle: 0.8, foulAt: 0.9, medals: [350, 700, 1000] },
  slash: { time: 60, spawnStart: 1.5, spawnEnd: 0.55, gravity: 620, doubleAfter: 22, goldChance: 0.08, points: 10, comboStep: 5, medals: [250, 550, 900] },
  rhythm: { bpm: 104, bars: 30, countIn: 8, speed: 430, perfect: 0.09, good: 0.18, bigPower: 0.5, learn: 0.25, medals: [0.55, 0.75, 0.9] },
  // blaster: pxX/pxY are sight pixels per degree the phone turns (±13° spans the screen across);
  // sticky slows the sight over a target; slack (px) and bullseye (share of the radius) judge hits;
  // rewindMax (s) is the most a shot is judged in the past, to make up for network lag
  blaster: { time: 60, spawn: 1.0, spawnEnd: 0.55, maxUp: 4, stay: 2.2, stayEnd: 1.3, slide: 110, slideEnd: 230, radius: 46, goldChance: 0.12, botAfter: 12, botChance: 0.14, botPenalty: 150, points: 100, bullseye: 0.3, bullseyeBonus: 50, comboStep: 0.1, comboCap: 10, slack: 16, sticky: 0.6, pxX: 50, pxY: 55, stickSpeed: 950, pointerHold: 0.8, cooldown: 0.12, rewindMax: 0.3, medals: [5000, 12500, 16000] },
  kart: { time: 75, maxSpeed: 330, minSpeed: 90, accel: 260, brake: 480, grassSpeed: 0.45, grassDrag: 3, turn: 3.1, turnFull: 190, brakeTurn: 1.35, steerEase: 12, grip: 7, gripGrass: 2.5, width: 110, coinGroups: 6, coinRadius: 26, coinScore: 10, lapScore: 100, medals: [500, 800, 1100] }
}
