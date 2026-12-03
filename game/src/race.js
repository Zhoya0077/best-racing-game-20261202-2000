// Ember Ridge GP — the race state machine.
//
// Title, then a 3-second countdown under three red lights, then racing,
// then a results screen once the player finishes. The other cars get 6
// seconds of grace after that, then the rest are placed by progress.
// A fixed step of one sixtieth of a second, always.

import { LAPS, FIXED_DT, KMH_PER_PXS, SECTORS } from './config.js';
import { makeCar, placeOnGrid, stepCar, separateCars, rivalInput } from './cars.js';

export function formatTime(t) {
  if (t === null || t === undefined || !Number.isFinite(t)) return '--:--.--';
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return m + ':' + s.toFixed(2).padStart(5, '0');
}

export function formatSpeed(pxPerSecond) {
  return Math.round(pxPerSecond * KMH_PER_PXS);
}

// Lap banking: a lap banks when accumulated progress passes the next
// multiple of the circuit length AND the car has visited sector 7, the
// last of the 8 sectors. Banking on progress — not on the track distance
// wrapping past the start line — stops phantom laps and corner-cutting.
export class Race {
  constructor(track, defs) {
    this.track = track;
    this.defs = defs;
    this.cars = defs.map((d, i) => makeCar(d, i));
    this.player = this.cars.find((c) => c.isPlayer) || this.cars[0];
    this.state = 'title'; // title | countdown | racing | finished
    this.countdownT = 3;
    this.raceClock = 0;
    this.bestLap = null;
    this.lapFlash = 0;
    this.lapFlashText = '';
    this.wrongWay = false;
    this.finishGrace = 0;
    this.results = null;
    this.smoke = [];
    this.skids = [];
    this.smokeTimer = 0;
    placeOnGrid(this.cars, track);
  }

  startRace() {
    placeOnGrid(this.cars, this.track);
    this.state = 'countdown';
    this.countdownT = 3;
    this.raceClock = 0;
    this.bestLap = null;
    this.lapFlash = 0;
    this.lapFlashText = '';
    this.wrongWay = false;
    this.finishGrace = 0;
    this.results = null;
    this.smoke = [];
    this.skids = [];
  }

  // Positions: finished cars by finish time first, then the rest by
  // progress. One list, used by the HUD and the results table alike.
  standings() {
    return [...this.cars].sort((a, b) => {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.progress - a.progress;
    });
  }

  positionOf(car) {
    return this.standings().indexOf(car) + 1;
  }

  // Current lap number for the HUD: 1-based, capped at the race length.
  lapOf(car) {
    return Math.min(car.lap + 1, LAPS);
  }

  sectorOf(car) {
    const mod = ((car.progress % this.track.length) + this.track.length) % this.track.length;
    return this.track.sectorOf(mod) + 1;
  }

  update(dt, playerInput) {
    if (this.state === 'title' || this.state === 'finished') return;
    if (this.state === 'countdown') {
      this.countdownT -= dt;
      if (this.countdownT <= 0) {
        this.countdownT = 0;
        this.state = 'racing';
      }
      return;
    }

    // Racing (or the finish grace after the player crossed the line).
    this.raceClock += dt;
    const now = this.raceClock;
    const ctx = { playerProgress: this.player.progress };
    for (const car of this.cars) {
      const input = car.isPlayer ? playerInput : rivalInput(car, ctx, this.track);
      stepCar(car, input, dt, this.track, now);
    }
    separateCars(this.cars);

    // Lap banking, per car.
    for (const car of this.cars) {
      if (car.finished) continue;
      const mod = ((car.progress % this.track.length) + this.track.length) % this.track.length;
      if (this.track.sectorOf(mod) === SECTORS - 1) car.visitedSector7 = true;
      const nextLapAt = (car.lap + 1) * this.track.length;
      if (car.progress >= nextLapAt && car.visitedSector7) {
        const lapTime = now - car.lapStart;
        car.lapTimes.push(lapTime);
        if (this.bestLap === null || lapTime < this.bestLap) this.bestLap = lapTime;
        car.lap++;
        car.lapStart = now;
        car.visitedSector7 = false;
        if (car === this.player && car.lap < LAPS) {
          this.lapFlash = 1.6;
          this.lapFlashText = 'LAP ' + (car.lap + 1);
        }
        if (car.lap >= LAPS) {
          car.finished = true;
          car.finishTime = now;
        }
      }
    }

    // Drift smoke and skid marks, from every car that is drifting.
    this.smokeTimer -= dt;
    for (const car of this.cars) {
      if (!car.drifting) continue;
      const bx = car.x - Math.cos(car.heading) * 20;
      const by = car.y - Math.sin(car.heading) * 20;
      if (this.smokeTimer <= 0) {
        this.smoke.push({ x: bx, y: by, r: 6, life: 0.7, max: 0.7 });
        this.smokeTimer = 0.05;
      }
      const px = -Math.sin(car.heading);
      const py = Math.cos(car.heading);
      this.skids.push({ x1: bx + px * 9, y1: by + py * 9, x2: bx - px * 9, y2: by - py * 9, life: 3 });
    }
    if (this.smoke.length > 220) this.smoke.splice(0, this.smoke.length - 220);
    if (this.skids.length > 700) this.skids.splice(0, this.skids.length - 700);
    for (const s of this.smoke) s.life -= dt;
    this.smoke = this.smoke.filter((s) => s.life > 0);
    for (const s of this.skids) s.life -= dt;
    this.skids = this.skids.filter((s) => s.life > 0);
    if (this.lapFlash > 0) this.lapFlash -= dt;

    // Wrong way: the player moving fast against the track direction.
    const p = this.player;
    const near = this.track.sampleAt(p.dist);
    const along = p.vx * Math.cos(near.angle) + p.vy * Math.sin(near.angle);
    this.wrongWay = p.speed > 80 && along < -0.3 * p.speed;

    // The player finished: 6 seconds of grace for the rest, then the
    // results screen. If everyone finished sooner, end at once.
    if (this.player.finished && this.state === 'racing') {
      this.finishGrace = 6;
      this.state = 'grace';
    }
    if (this.state === 'grace') {
      this.finishGrace -= dt;
      const allDone = this.cars.every((c) => c.finished);
      if (this.finishGrace <= 0 || allDone) {
        this.finishResults();
      }
    }
  }

  finishResults() {
    this.state = 'finished';
    this.results = this.standings().map((car) => ({
      name: car.name,
      color: car.color,
      total: car.finished ? car.finishTime : null,
      best: car.lapTimes.length ? Math.min(...car.lapTimes) : null,
      laps: car.lap,
    }));
  }
}

export { FIXED_DT };

// One line per car, for logs and the self-test: position, name, laps,
// total time or progress. Kept out of the class so the HUD never depends
// on it.
export function standingsText(race) {
  return race
    .standings()
    .map((car, i) => {
      const total = car.finished ? formatTime(car.finishTime) : Math.round(car.progress) + 'px';
      return (i + 1) + '. ' + car.name + ' ' + total;
    })
    .join(' | ');
}
