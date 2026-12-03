// Ember Ridge GP — deterministic screenshot scenes and the headless
// self-test.
//
// The start scene holds the countdown at 0.4 seconds (last red light).
// The play scene drives 24 seconds on autopilot and stops once the player
// is into lap 2 past 20 seconds. The end scene drives up to 150 seconds
// (plus 60 more if needed) until the results table shows. The self-test
// drives a whole race on autopilot and reports steps, phase, times, lap
// times and any errors. Everything here is deterministic: the same code
// takes the same screenshots every time.

import { FIXED_DT, SHOT, LAPS } from './config.js';
import { rivalInput } from './cars.js';

// Drive the race on autopilot for up to maxSeconds, stopping early when
// stopWhen(race) is true or the race finishes. Returns the step count.
// The player is driven by the same rival brain, at full skill.
export function driveAutopilot(race, maxSeconds, stopWhen) {
  const maxSteps = Math.floor(maxSeconds / FIXED_DT);
  let steps = 0;
  while (steps < maxSteps) {
    if (race.state === 'title') race.startRace();
    const input = rivalInput(race.player, { playerProgress: race.player.progress }, race.track);
    race.update(FIXED_DT, input);
    steps++;
    if (stopWhen && stopWhen(race)) break;
    if (race.state === 'finished') break;
  }
  return steps;
}

// Set the race up for one screenshot scene.
export function runShot(race, scene) {
  if (scene === 'start') {
    race.startRace();
    race.countdownT = SHOT.startCountdownHold;
    race.state = 'countdown';
  } else if (scene === 'play') {
    driveAutopilot(race, SHOT.playDrive, (r) => r.raceClock >= SHOT.playMinTime && r.player.lap >= 1);
  } else if (scene === 'end') {
    driveAutopilot(race, SHOT.endDrive, (r) => r.state === 'finished');
    if (race.state !== 'finished') {
      driveAutopilot(race, SHOT.endExtra, (r) => r.state === 'finished');
    }
  } else {
    race.startRace();
  }
}

// Drive a whole race on autopilot and report what happened.
export function runSelfTest(race) {
  const steps = driveAutopilot(race, SHOT.selfTestMax, (r) => r.state === 'finished');
  const player = race.player;
  const round2 = (v) => (v === null || v === undefined ? null : Math.round(v * 100) / 100);
  return {
    steps,
    phase: race.state,
    raceTime: round2(race.raceClock),
    playerFinish: round2(player.finishTime),
    playerLapTimes: player.lapTimes.map(round2),
    bestLap: round2(race.bestLap),
    finishedCount: race.cars.filter((c) => c.finished).length,
    laps: LAPS,
    standings: race.standings().map((car, i) => ({
      pos: i + 1,
      name: car.name,
      total: round2(car.finishTime),
      best: car.lapTimes.length ? round2(Math.min(...car.lapTimes)) : null,
    })),
    errors: [],
  };
}

// The three scene names the screenshot runs use, in the order the
// dossier lists them: the cover first, then play, then the results.
export const SHOT_SCENES = ['start', 'play', 'end'];
