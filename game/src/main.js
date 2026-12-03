// Ember Ridge GP — the loop.
//
// Builds the track and the race, wires input, audio and the renderer,
// steps at a fixed sixtieth of a second, and handles the screenshot and
// self-test URL modes: one frame, then stop, so a screenshot catches a
// stable image. ?shot=start|play|end renders one scene; ?selftest=1
// drives a whole race and writes a JSON report into the hidden div and
// the page title. With no query flag, the game runs interactively.

import { Track } from './track.js';
import { Race } from './race.js';
import { Renderer } from './render.js';
import { AudioEngine } from './audio.js';
import { Input } from './input.js';
import { runShot, runSelfTest } from './shots.js';
import { PLAYER_DEF, RIVAL_DEFS, FIXED_DT } from './config.js';

const params = new URLSearchParams(window.location.search);
const canvas = document.getElementById('game');
const errors = [];
window.addEventListener('error', (e) => {
  errors.push(String((e && e.message) || e));
});

const track = new Track();
const race = new Race(track, [PLAYER_DEF, ...RIVAL_DEFS]);
const renderer = new Renderer(canvas, track);
const audio = new AudioEngine();
const input = new Input();
input.attach(canvas);

function reportSelfTest(report) {
  report.errors = errors;
  const json = JSON.stringify(report);
  const div = document.getElementById('selftest');
  if (div) div.textContent = json;
  document.title = 'SELFTEST ' + json;
}

try {
  if (params.has('selftest')) {
    // One whole race on autopilot, then one frame and stop.
    const report = runSelfTest(race);
    reportSelfTest(report);
    renderer.render(race);
  } else if (params.has('shot')) {
    // One deterministic scene, one frame, then stop.
    runShot(race, params.get('shot') || 'start');
    renderer.render(race);
  } else {
    // Interactive play.
    let paused = false;
    let last = performance.now();
    let acc = 0;
    let prevState = race.state;
    let prevLight = -1;

    function frame(now) {
      requestAnimationFrame(frame);
      const dtMs = Math.min(100, now - last);
      last = now;
      if (input.consume('Enter') || input.consumeClick()) {
        if (race.state === 'title') {
          audio.ensure();
          audio.startEngine();
          race.startRace();
          input.clearPressed();
        }
      }
      if (input.consume('KeyR')) {
        if (race.state !== 'title') {
          audio.ensure();
          audio.startEngine();
          race.startRace();
          input.clearPressed();
        }
      }
      if (input.consume('KeyP')) paused = !paused;
      if (input.consume('KeyM')) audio.toggleMute();

      if (!paused && race.state !== 'title') {
        acc += dtMs / 1000;
        let guard = 0;
        while (acc >= FIXED_DT && guard < 5) {
          race.update(FIXED_DT, input.controls());
          acc -= FIXED_DT;
          guard++;
        }
        if (guard >= 5) acc = 0;
      }
      // Countdown beeps: one per light, a higher one for GO.
      if (race.state === 'countdown') {
        const light = Math.floor(3 - race.countdownT);
        if (light !== prevLight && light >= 0 && light < 3) {
          audio.beep(660, 0.12);
          prevLight = light;
        }
      }
      if (prevState === 'countdown' && race.state === 'racing') audio.beep(990, 0.25);
      prevState = race.state;
      // Engine pitch follows speed; a skid burst while drifting.
      const racing = race.state === 'racing' || race.state === 'grace';
      audio.setEngine(race.player.speed / race.player.topSpeed, racing);
      if (racing && race.player.drifting && Math.random() < 0.1) audio.skid();
      renderer.render(race);
    }
    requestAnimationFrame(frame);
  }
} catch (err) {
  errors.push(String((err && err.message) || err));
  const div = document.getElementById('selftest');
  if (div) div.textContent = JSON.stringify({ phase: 'error', errors });
  document.title = 'SELFTEST ' + JSON.stringify({ phase: 'error', errors });
}
