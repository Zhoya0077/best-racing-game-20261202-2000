// Ember Ridge GP — every tuning number lives here.
//
// One file, one job: if a number controls how the game feels, it is in
// this file and nowhere else, so a balance pass touches exactly one place.
// Units are pixels, seconds and radians; speeds are pixels per second.

export const VIEW_W = 1280;
export const VIEW_H = 800;
export const WORLD_W = 2600;
export const WORLD_H = 1700;

// The circuit: a closed loop with a long start straight, a western corner
// of about 100 degrees, an S-bend across the top, a kinked back straight
// and a sweeping final corner. The first point is the start line, on the
// start straight. The sharpest bend anywhere is about 1.9 radians over a
// 260-pixel lookahead, at the western corner.
export const CONTROL_POINTS = [
  [700, 1420],
  [1300, 1450],
  [1780, 1380],
  [2100, 1150],
  [2280, 900],
  [2220, 620],
  [1980, 420],
  [1620, 330],
  [1300, 380],
  [1080, 560],
  [900, 820],
  [700, 1050],
  [480, 1250],
];

export const TRACK_HALF_WIDTH = 92;
export const SAMPLE_SPACING = 6;
export const SECTORS = 8;
export const LAPS = 3;
export const CAR_COUNT = 5;

// Grid: 58 pixels between rows, 52 between the two cars in a row.
export const GRID_ROW_GAP = 58;
export const GRID_COL_GAP = 52;

// Boost pads sit on the straights, at about 16% and 62% of the lap.
export const BOOST_FRACTIONS = [0.16, 0.62];

// Fixed simulation step: one sixtieth of a second, always.
export const FIXED_DT = 1 / 60;

// How fast the speed readout converts: 560 px/s reads as ~196 km/h.
export const KMH_PER_PXS = 0.35;

// Physics: each car carries a velocity vector. The engine pushes along the
// heading, grip damps the sideways part, and quadratic drag balances the
// engine at top speed — the drag is what sets the top speed.
export const PHYS = {
  accel: 560, // engine push, px/s^2
  brake: 900, // braking push, px/s^2
  reverseAccel: 300, // reversing push, px/s^2
  reverseTop: 160, // fastest reverse speed, px/s
  steerRate: 2.9, // heading turn, rad/s at standstill
  steerSpeedScale: 260, // steering fades as speed rises: / (1 + speed/260)
  driftSteerMul: 1.5, // drifting turns the car faster
  gripOn: 8.5, // sideways damping on asphalt, per second
  gripDrift: 2.2, // sideways damping while drifting
  grassGripMul: 0.35, // grip multiplier off the track
  drag: 0.0016, // quadratic drag coefficient
  grassDragMul: 3.2, // drag multiplier off the track (0.55 * 4 + 1)
  driftMinSpeed: 200, // drifting needs this speed...
  driftMinSteer: 0.4, // ...and this much steering
  boostPush: 0.4 * 620, // a pad adds 40% of 620 px/s along the heading
  boostTopMul: 1.35, // ...and raises top speed 35% for boostTime
  boostTime: 0.9,
  separation: 34, // cars closer than this push apart
  progressClamp: 15, // progress gained per step, at most (top speed ~10)
  rubberBandGap: 500, // rubber band acts past this many pixels
  rubberBandBehind: 1.08, // a rival this far behind hurries
  rubberBandAhead: 0.94, // a rival this far ahead eases off
  lostDistance: 140, // a rival this far off the track rejoins directly
  rejoinSpeed: 220, // target speed while rejoining
};

// Rival brain: aim ahead, brake for bends, drift the big ones.
export const BRAIN = {
  lookAheadBase: 90, // aim point ahead of the car, pixels
  lookAheadSpeed: 0.55, // ...plus this times the car's speed
  steerGain: 2.4, // steering toward the aim point
  bendLookAhead: 260, // bend measured over this many pixels
  bendHard: 0.5, // over this: target speed x 0.35
  bendHardMul: 0.35,
  bendSoft: 0.25, // over this: target speed x 0.65
  bendSoftMul: 0.65,
  driftBend: 0.6, // drift when the bend is over this...
  driftSteer: 0.55, // ...and steering is over this...
  driftSpeed: 240, // ...and speed is over this
  maxOffset: 35, // racing-line offset either side, pixels
};

// The field stays close: the slowest rival is only ~4% slower than the
// fastest, so a race is decided in the last corners, not the first.
export const PLAYER_DEF = {
  name: 'Comet',
  color: '#ffd21f',
  shape: 'wedge',
  topSpeed: 560,
  skill: 1.0,
  driftHabit: 0.5,
  racingOffset: 0,
  player: true,
};

export const RIVAL_DEFS = [
  { name: 'Vortex', color: '#e23b3b', shape: 'wedge', topSpeed: 548, skill: 0.97, driftHabit: 0.35, racingOffset: -28, player: false },
  { name: 'Heron', color: '#2fb8a6', shape: 'longnose', topSpeed: 556, skill: 0.99, driftHabit: 0.55, racingOffset: 24, player: false },
  { name: 'Badger', color: '#9b59d0', shape: 'hatch', topSpeed: 540, skill: 0.95, driftHabit: 0.25, racingOffset: -14, player: false },
  { name: 'Moss', color: '#4caf50', shape: 'wide', topSpeed: 552, skill: 0.98, driftHabit: 0.45, racingOffset: 30, player: false },
];

// Body sizes per silhouette, length by width in pixels.
export const SILHOUETTES = {
  wedge: { length: 44, width: 22 },
  longnose: { length: 50, width: 20 },
  hatch: { length: 40, width: 24 },
  wide: { length: 46, width: 26 },
};

// Screenshot scenes and the headless self-test share these timings.
export const SHOT = {
  startCountdownHold: 0.4, // start scene: countdown held, last red light
  playMinTime: 20, // play scene: drive at least this long...
  playDrive: 24, // ...and at most this long, stopping in lap 2
  endDrive: 150, // end scene: drive up to this long...
  endExtra: 60, // ...plus this much more if the results are not up yet
  selfTestMax: 200, // self-test gives up after this many seconds
};

export const DECOR_SEED = 20261202;

// Derived, for the record: the finished circuit is about 4,608 pixels
// long, so a 13-second lap averages ~354 px/s and the five cars cover a
// lap in 39–41 seconds of racing. Nothing below is tuned per car beyond
// the personalities above; the close field comes from those numbers.
export const EXPECTED_LAP_SECONDS = 13;
