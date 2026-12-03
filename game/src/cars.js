// Ember Ridge GP — car physics and the rival brain.
//
// Each car carries a velocity vector. The engine pushes along the heading,
// grip damps the sideways part, and quadratic drag balances the engine at
// top speed. Progress is an odometer: each step adds the car's movement
// projected onto the track direction at its nearest centreline sample,
// clamped per step — never a change in the nearest sample's distance, so
// cutting a corner cannot under-count a car's progress.

import { PHYS, BRAIN, GRID_ROW_GAP, GRID_COL_GAP, TRACK_HALF_WIDTH } from './config.js';
import { normAngle } from './track.js';

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

// Wrap a distance difference into [-len/2, len/2].
function wrapDelta(a, len) {
  return ((((a + len / 2) % len) + len) % len) - len / 2;
}

export function makeCar(def, index) {
  return {
    index,
    name: def.name,
    color: def.color,
    shape: def.shape,
    topSpeed: def.topSpeed,
    skill: def.skill,
    driftHabit: def.driftHabit,
    racingOffset: def.racingOffset || 0,
    isPlayer: !!def.player,
    x: 0,
    y: 0,
    heading: 0,
    vx: 0,
    vy: 0,
    speed: 0,
    progress: 0, // odometer along the track, in pixels
    dist: 0, // distance of the nearest centreline sample
    sampleIndex: 0,
    nearestD: 0,
    offTrack: false,
    lap: 0, // laps banked so far
    lapTimes: [],
    lapStart: 0,
    visitedSector7: false,
    finished: false,
    finishTime: null,
    boostUntil: -1,
    padReady: [0, 0],
    drifting: false,
  };
}

// The grid: two cars a row, rows behind the start line, each car facing
// the track direction at its OWN spot — never the start line's direction,
// which would point a car on the corner exit the wrong way.
export function placeOnGrid(cars, track) {
  cars.forEach((car, i) => {
    const row = Math.floor(i / 2);
    const col = i % 2;
    const dist = -(row + 1) * GRID_ROW_GAP;
    const s = track.sampleAt(dist);
    const px = -Math.sin(s.angle);
    const py = Math.cos(s.angle);
    const lat = (col === 0 ? -1 : 1) * (GRID_COL_GAP / 2);
    car.x = s.x + px * lat;
    car.y = s.y + py * lat;
    car.heading = s.angle;
    car.vx = 0;
    car.vy = 0;
    car.speed = 0;
    car.progress = dist;
    car.dist = dist;
    car.sampleIndex = s.index;
    car.nearestD = 0;
    car.offTrack = false;
    car.lap = 0;
    car.lapTimes = [];
    car.lapStart = 0;
    car.visitedSector7 = false;
    car.finished = false;
    car.finishTime = null;
    car.boostUntil = -1;
    car.padReady = [0, 0];
    car.drifting = false;
  });
}

// One physics step. `input` is { throttle: -1..1, steer: -1..1, drift }.
// `now` is the race clock, used for boost timing.
export function stepCar(car, input, dt, track, now) {
  const dirX = Math.cos(car.heading);
  const dirY = Math.sin(car.heading);
  const perpX = -dirY;
  const perpY = dirX;
  let fwd = car.vx * dirX + car.vy * dirY;
  let lat = car.vx * perpX + car.vy * perpY;
  const speed = Math.hypot(car.vx, car.vy);

  // Steering turns the heading, weaker as speed rises, stronger while
  // drifting; it flips when reversing so the car still goes where it
  // points.
  const steerRate = (PHYS.steerRate / (1 + speed / PHYS.steerSpeedScale)) * (input.drift ? PHYS.driftSteerMul : 1);
  car.heading += input.steer * steerRate * (fwd >= 0 ? 1 : -1) * dt;

  // Engine and brake. Braking pushes back at 900; once stopped, the same
  // pedal reverses at 300 up to a top reverse speed of 160.
  if (input.throttle > 0) {
    fwd += PHYS.accel * dt;
  } else if (input.throttle < 0) {
    fwd -= (fwd > 0 ? PHYS.brake : PHYS.reverseAccel) * dt;
  }
  if (fwd < -PHYS.reverseTop) fwd = -PHYS.reverseTop;
  const maxFwd = car.topSpeed * (now < car.boostUntil ? PHYS.boostTopMul : 1);
  if (input.throttle > 0 && fwd > maxFwd) fwd = maxFwd;

  // Grip damps the sideways part: strong on asphalt, loose while
  // drifting, and multiplied down on grass.
  const grip = (input.drift ? PHYS.gripDrift : PHYS.gripOn) * (car.offTrack ? PHYS.grassGripMul : 1);
  lat *= Math.exp(-grip * dt);

  // Quadratic drag opposes motion, about 3.2x on grass. At top speed it
  // balances the engine, which is what sets the top speed.
  const s2 = Math.hypot(fwd, lat);
  if (s2 > 0) {
    const dragDecel = PHYS.drag * s2 * s2 * (car.offTrack ? PHYS.grassDragMul : 1);
    const k = Math.max(0, 1 - (dragDecel / s2) * dt);
    fwd *= k;
    lat *= k;
  }

  // Recompose the velocity from the (possibly new) heading.
  const ndx = Math.cos(car.heading);
  const ndy = Math.sin(car.heading);
  const npx = -ndy;
  const npy = ndx;
  const prevX = car.x;
  const prevY = car.y;
  car.vx = ndx * fwd + npx * lat;
  car.vy = ndy * fwd + npy * lat;
  car.x += car.vx * dt;
  car.y += car.vy * dt;
  car.speed = Math.hypot(car.vx, car.vy);

  // Nearest centreline sample, windowed around the last one.
  const near = track.nearest(car.x, car.y, car.sampleIndex);
  car.sampleIndex = near.index;
  car.dist = near.dist;
  car.nearestD = near.d;
  car.offTrack = near.d > TRACK_HALF_WIDTH;

  // Progress is the movement projected onto the track direction,
  // clamped to 15 pixels a step (a step at top speed moves about 10).
  const proj = (car.x - prevX) * Math.cos(near.angle) + (car.y - prevY) * Math.sin(near.angle);
  car.progress += clamp(proj, -PHYS.progressClamp, PHYS.progressClamp);

  // Boost pads: crossing one adds 40% of 620 px/s along the heading and
  // raises top speed 35% for 0.9 seconds. A pad cannot fire twice within
  // 3 seconds for the same car.
  track.boostPads.forEach((pad, pi) => {
    const diff = wrapDelta(car.dist - pad.dist, track.length);
    if (Math.abs(diff) < 25 && near.d < 70 && now >= car.padReady[pi]) {
      car.vx += ndx * PHYS.boostPush;
      car.vy += ndy * PHYS.boostPush;
      car.boostUntil = now + PHYS.boostTime;
      car.padReady[pi] = now + 3;
    }
  });

  // Drifting: the drift key held, speed over 200, steering over 0.4.
  car.drifting = !!input.drift && car.speed > PHYS.driftMinSpeed && Math.abs(input.steer) > PHYS.driftMinSteer;
}

// Cars push apart when closer than 34 pixels so they cannot stack.
export function separateCars(cars) {
  for (let i = 0; i < cars.length; i++) {
    for (let j = i + 1; j < cars.length; j++) {
      const a = cars[i];
      const b = cars[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      if (d > 0.001 && d < PHYS.separation) {
        const push = (PHYS.separation - d) / 2;
        const nx = dx / d;
        const ny = dy / d;
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;
        // Swap a little velocity along the line between them.
        const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
        if (rel < 0) {
          const imp = -rel * 0.5;
          a.vx -= nx * imp;
          a.vy -= ny * imp;
          b.vx += nx * imp;
          b.vy += ny * imp;
        }
      }
    }
  }
}

// The rival brain, continued from cars.js (same module scope: PHYS,
// BRAIN and normAngle are already imported above): aim at a point on the
// player drives on autopilot (screenshots, self-test) the player IS the
// car, so the gap is zero and the band does nothing.
export function rivalInput(car, ctx, track) {
  // Aim at a point ahead by 90 pixels plus 0.55 times speed, shifted
  // sideways by the car's own racing-line offset.
  const ahead = car.dist + BRAIN.lookAheadBase + BRAIN.lookAheadSpeed * car.speed;
  const aim = track.sampleAt(ahead);
  const px = -Math.sin(aim.angle);
  const py = Math.cos(aim.angle);
  const tx = aim.x + px * car.racingOffset;
  const ty = aim.y + py * car.racingOffset;
  const targetAngle = Math.atan2(ty - car.y, tx - car.x);
  let steer = clamp(normAngle(targetAngle - car.heading) * BRAIN.steerGain, -1, 1);

  // Brake for bends: the angle change over the next 260 pixels decides
  // the target speed — 0.35x past 0.5 radians, 0.65x past 0.25.
  const bend = track.bendAhead(car.dist, BRAIN.bendLookAhead);
  let target = car.topSpeed * car.skill;
  if (bend > BRAIN.bendHard) target *= BRAIN.bendHardMul;
  else if (bend > BRAIN.bendSoft) target *= BRAIN.bendSoftMul;

  // Rubber band: a rival more than 500 pixels behind the player hurries,
  // one more than 500 ahead eases off. The field stays close all race.
  const gap = ctx.playerProgress - car.progress;
  if (gap > PHYS.rubberBandGap) target *= PHYS.rubberBandBehind;
  else if (gap < -PHYS.rubberBandGap) target *= PHYS.rubberBandAhead;

  // A lost rival rejoins: steer straight at its nearest sample at a
  // target speed of 220 until it is back on the asphalt.
  if (car.offTrack && car.nearestD > PHYS.lostDistance) {
    const s = track.sampleAt(car.dist);
    const a = Math.atan2(s.y - car.y, s.x - car.x);
    steer = clamp(normAngle(a - car.heading) * BRAIN.steerGain, -1, 1);
    return { throttle: car.speed < PHYS.rejoinSpeed ? 1 : 0, steer, drift: false };
  }

  let throttle = 1;
  if (car.speed > target + 40 && bend > BRAIN.bendSoft) throttle = -0.6;
  else if (car.speed > target) throttle = 0;

  // Drift the big bends, if this car's personality drifts.
  const drift =
    bend > BRAIN.driftBend && Math.abs(steer) > BRAIN.driftSteer && car.speed > BRAIN.driftSpeed && car.driftHabit > 0.4;

  return { throttle, steer, drift };
}
