// Ember Ridge GP — the circuit.
//
// A closed Catmull-Rom spline through the control points, resampled to
// even 6-pixel spacing, with a distance along the track on each sample.
// The nearest-sample search uses a window around a hint and never scans
// the whole track when a hint exists: where the circuit nearly touches
// itself, a full scan can jump to a parallel leg and teleport a car.

import {
  CONTROL_POINTS,
  SAMPLE_SPACING,
  TRACK_HALF_WIDTH,
  SECTORS,
  BOOST_FRACTIONS,
  DECOR_SEED,
  WORLD_W,
  WORLD_H,
} from './config.js';
import { mulberry32, range, pick } from './random.js';

// Wrap an angle into [-PI, PI].
export function normAngle(a) {
  while (a > Math.PI) a -= 2 * Math.PI;
  while (a < -Math.PI) a += 2 * Math.PI;
  return a;
}

// One Catmull-Rom segment between p1 and p2, guided by p0 and p3.
function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

export class Track {
  constructor(points = CONTROL_POINTS) {
    this.points = points;
    // Dense polyline first: 32 subdivisions per segment is far finer
    // than the 6-pixel resample, so the resample loses nothing.
    const dense = [];
    const n = points.length;
    for (let i = 0; i < n; i++) {
      const p0 = points[(i - 1 + n) % n];
      const p1 = points[i];
      const p2 = points[(i + 1) % n];
      const p3 = points[(i + 2) % n];
      for (let k = 0; k < 32; k++) dense.push(catmullRom(p0, p1, p2, p3, k / 32));
    }
    // Resample to even spacing by walking the dense polyline, emitting
    // a sample every 6 pixels of arc length.
    const samples = [];
    let distSince = 0;
    for (let i = 0; i < dense.length; i++) {
      const a = dense[i];
      const b = dense[(i + 1) % dense.length];
      const seg = Math.hypot(b[0] - a[0], b[1] - a[1]);
      let used = 0;
      while (distSince + (seg - used) >= SAMPLE_SPACING) {
        const need = SAMPLE_SPACING - distSince;
        const t = (used + need) / seg;
        samples.push({ x: a[0] + (b[0] - a[0]) * t, y: a[1] + (b[1] - a[1]) * t });
        used += need;
        distSince = 0;
      }
      distSince += seg - used;
    }
    // Angles from neighbours, distances along the loop.
    const m = samples.length;
    for (let i = 0; i < m; i++) {
      const prev = samples[(i - 1 + m) % m];
      const next = samples[(i + 1) % m];
      samples[i].angle = Math.atan2(next.y - prev.y, next.x - prev.x);
      samples[i].dist = i * SAMPLE_SPACING;
      samples[i].index = i;
    }
    this.samples = samples;
    this.length = m * SAMPLE_SPACING;
    this.halfWidth = TRACK_HALF_WIDTH;

    // Boost pads on the straights, at fixed fractions of the lap.
    this.boostPads = BOOST_FRACTIONS.map((frac) => {
      const s = this.sampleAt(frac * this.length);
      return { frac, dist: s.dist, x: s.x, y: s.y, angle: s.angle };
    });

    this.decorations = this.scatterDecorations();
  }

  // The sample at a distance along the track, wrapping around the loop.
  sampleAt(d) {
    const n = this.samples.length;
    const wrapped = ((d % this.length) + this.length) % this.length;
    const idx = Math.round(wrapped / SAMPLE_SPACING) % n;
    return this.samples[idx];
  }

  // The nearest sample to a point. With a hint (a previous sample index)
  // only a window of 60 samples either side is searched — never the whole
  // track, so a car can never teleport to a parallel leg. A full scan
  // happens only when there is no hint at all, such as at setup time.
  nearest(x, y, hint) {
    const n = this.samples.length;
    let best = null;
    let bestD = Infinity;
    const consider = (i) => {
      const s = this.samples[((i % n) + n) % n];
      const d = Math.hypot(s.x - x, s.y - y);
      if (d < bestD) {
        bestD = d;
        best = s;
      }
    };
    if (hint === undefined || hint === null) {
      for (let i = 0; i < n; i++) consider(i);
    } else {
      for (let i = hint - 60; i <= hint + 60; i++) consider(i);
    }
    return { index: best.index, dist: best.dist, x: best.x, y: best.y, angle: best.angle, d: bestD };
  }

  // How much the track turns over the next `look` pixels: the bend the
  // rival brain brakes for. Absolute value, in radians.
  bendAhead(d, look = 260) {
    const a0 = this.sampleAt(d).angle;
    const a1 = this.sampleAt(d + look).angle;
    return Math.abs(normAngle(a1 - a0));
  }

  // Which of the 8 sectors a distance along the track falls in.
  sectorOf(d) {
    const wrapped = ((d % this.length) + this.length) % this.length;
    return Math.min(SECTORS - 1, Math.floor((wrapped / this.length) * SECTORS));
  }

  // Scenery outside the asphalt, scattered by the seeded generator so it
  // is identical every run: trees, bushes, tyre stacks and grandstands,
  // plus soft mowed patches on the grass.
  scatterDecorations() {
    const rng = mulberry32(DECOR_SEED);
    const trees = [];
    const bushes = [];
    const tyres = [];
    const stands = [];
    const patches = [];
    for (let i = 0; i < 36; i++) {
      patches.push({
        x: range(rng, 0, WORLD_W - 320),
        y: range(rng, 0, WORLD_H - 200),
        w: range(rng, 180, 420),
        h: range(rng, 120, 260),
        light: rng() > 0.5,
      });
    }
    const farEnough = (x, y, margin) => this.nearest(x, y, null).d > this.halfWidth + margin;
    let guard = 0;
    while ((trees.length < 90 || bushes.length < 40 || tyres.length < 24 || stands.length < 6) && guard < 4000) {
      guard++;
      const x = range(rng, 70, WORLD_W - 70);
      const y = range(rng, 70, WORLD_H - 70);
      if (!farEnough(x, y, 42)) continue;
      const roll = rng();
      if (roll < 0.55 && trees.length < 90) trees.push({ x, y, r: range(rng, 13, 20) });
      else if (roll < 0.75 && bushes.length < 40) bushes.push({ x, y, r: range(rng, 7, 12) });
      else if (roll < 0.9 && tyres.length < 24) tyres.push({ x, y, r: range(rng, 9, 13) });
      else if (stands.length < 6) stands.push({ x, y, angle: range(rng, 0, Math.PI) });
    }
    return { trees, bushes, tyres, stands, patches };
  }
}
