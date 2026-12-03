# Ember Ridge GP

[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/Zhoya0077/best-racing-game-20261202-2000/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/Zhoya0077/best-racing-game-20261202-2000/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

A top-down 2D canvas racer for the make.fun bounty
[**Make the best racing game**](https://make.fun/competitions/best-racing-game-20261202-2000)
(`best-racing-game-20261202-2000`, $100 shared by the 50 highest-ranked entries).

One 1280×800 canvas, no network requests, no libraries, no assets: every
sound is synthesised with WebAudio, and the scenery is scattered by a
seeded generator, so it is the same on every run.

## The race

3 laps, 5 cars, standing start under three red lights on the Ember Ridge
circuit — a long start straight, a 100-degree western corner, an S-bend
across the top, a kinked back straight and a sweeping final corner. You
drive the yellow **Comet** against four rivals with their own
personalities: **Vortex** (red wedge), **Heron** (teal long nose),
**Badger** (purple hatchback) and **Moss** (green wide body). The slowest
rival is only ~4% slower than the fastest, and a mild rubber band keeps
the field close for the whole race.

Two glowing boost pads sit on the straights. Brake early for the corners,
drift the big bends, and do not cut across the grass — there are no walls,
but going wide costs time.

## Controls

| Key | Action |
| --- | --- |
| Arrows / WASD | Drive |
| SPACE | Drift (speed over 200, steering over 0.4) |
| ENTER / click | Start from the title screen |
| R | Restart |
| P | Pause |
| M | Mute |

## Files

| File | Job |
| --- | --- |
| `main.ts` | The hand-in program: copies `game/` + `screenshots/`, checks the gate caps, writes `dossier.json` |
| `vendor/makefun-game.ts` | The kit's dossier library, copied byte for byte, never edited |
| `game/index.html` | The page: one 1280×800 canvas, one module script, dark background |
| `game/src/config.js` | Every tuning number: track, cars, physics, brain, shots |
| `game/src/random.js` | Seeded generator (mulberry32) for the scenery |
| `game/src/track.js` | The circuit: closed Catmull-Rom spline, 6 px resample, sectors, boost pads |
| `game/src/cars.js` | Car physics (velocity vector, grip, drag, boost) and the rival brain |
| `game/src/race.js` | Race state machine, lap banking, standings, smoke and skids |
| `game/src/render.js` | All canvas drawing: track, cars, HUD, minimap, countdown, results |
| `game/src/audio.js` | Synthesised sound only: engine, beeps, skid, mute |
| `game/src/input.js` | Keyboard and mouse |
| `game/src/shots.js` | Deterministic screenshot scenes and the headless self-test |
| `game/src/main.js` | The loop: fixed 1/60 s steps, shot and self-test URL modes |
| `screenshots/` | Three renders of the game's own code: grid, mid-race, results |

## Hand in

```sh
MAKEFUN_OUTPUT_DIR=/output node main.ts
```

That copies `game/` and `screenshots/` into the output directory, checks
every gate cap, and writes `dossier.json`. Run it twice into two folders
and compare: the outputs are byte-identical.

## Play-test

Serve the repository and open the game in a browser:

```sh
python3 -m http.server 8931
# open http://localhost:8931/game/index.html
```

Self-test (drives a whole race on autopilot and reports it):

```sh
# open http://localhost:8931/game/index.html?selftest=1
```

Screenshots, one scene each:

```sh
# ?shot=start  ?shot=play  ?shot=end
```

## License

MIT — see [LICENSE](LICENSE).

## Why it plays the way it does

- **Progress is an odometer.** Each step adds the car's movement projected
  onto the track direction, clamped per step. A lap banks only when that
  odometer passes the next multiple of the circuit length *and* the car
  has visited sector 7 — so phantom laps and corner-cutting cannot bank.
- **The nearest-sample search is windowed.** With a hint it searches 60
  samples either side and never scans the whole track, so where the
  circuit nearly touches itself a car cannot teleport to a parallel leg.
- **Every grid car faces its own spot.** Cars behind the start line sit
  on the corner exit, so each one faces the track direction where it
  stands, not the start line's direction.
- **The top speed is set by drag.** Quadratic drag balances the engine
  at each car's top speed; the boost pad adds speed on top for 0.9 s.
