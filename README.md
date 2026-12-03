# Ember Ridge GP

[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/Wahyupurnomoaji21/racing-game-01-v2/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/Wahyupurnomoaji21/racing-game-01-v2/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

A pseudo-3D arcade racing game: three laps against seven named rivals on three original circuits — Ember Dunes at sunset, Frostpine Pass in the snow, and Neon Harbor in the rain — rendered on a single canvas with no libraries and no network requests. Steer with the keyboard or the mouse, drift the hairpins, ride the slipstream, hit the glowing boost pads, and watch the lap counter, speedometer, position tower and minimap on the HUD.

## About

Ember Ridge GP was built from scratch for the make.fun bounty "Make the best racing game". Every line of the game, every track, every car and every sound is original work: the road is a hand-built pseudo-3D projection, the circuits are laid out section by section, and the rivals are seven drivers with their own colours, skill and racing lines. The finish line is a real checkered strip under a gantry, and crossing it after three laps ends the race with a full results table. The game runs entirely from static files — no build step, no network request, no library — and plays in desktop Chrome with keyboard and mouse.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080 in desktop Chrome.

## How to play

- **↑ / W** accelerate, **↓ / S** brake, **← → / A D** steer
- **Mouse**: move to steer, hold left button to accelerate, right button to brake
- **SPACE** handbrake drift (smoke, tighter turns, refills nitro)
- **SHIFT** nitro (limited tank, refills slowly — faster while drifting)
- **Glowing blue strips** are boost pads: drive over them for a speed burst
- **Slipstream**: tuck in behind a rival to gain speed
- **P** pause, **R** restart, **T** change track, **M** mute
- Click a track card or press **Enter** to start; pick a difficulty — Rookie, Pro or Apex — and finish 3 laps ahead of the seven rivals. Position, lap times, best lap and the live standings tower are shown throughout, and the results table ranks all eight cars at the end.

## What is inside

- `game/index.html` — the page and the canvas
- `game/src/tracks.js` — the three circuits: sections, palettes, weather and props
- `game/src/physics.js` — the simulation: player physics, rival drivers, laps, timing, boost pads, slipstream and collisions
- `game/src/render.js` — the pseudo-3D renderer: sky, hills, road, props, cars, particles and weather
- `game/src/interface.js` — the HUD, title screen, position tower, minimap, pause card and results table
- `game/src/sound.js` — synthesized engine, skid, beeps and fanfare (WebAudio, no files)
- `game/src/controls.js` — keyboard driving, mouse steering and menu clicks
- `game/src/scenes.js` — the staged screenshot scenes behind `?shot=`
- `game/src/boot.js` — the game loop, screens and boot
- `main.ts` — the hand-in program: copies `game/` and `screenshots/` to `/output` and writes `dossier.json`

Screenshots in `screenshots/` are real renders of the game's own code, staged with `?shot=` and taken in headless Chrome at 1280×720.
