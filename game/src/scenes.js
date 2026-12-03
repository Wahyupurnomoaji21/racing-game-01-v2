// Ember Ridge GP — the staged screenshot scenes behind ?shot=.
// Each scene plays the real rules forward from a fresh race for a fixed
// number of seconds, steered by an autopilot that holds the racing line,
// brakes for nothing and uses nitro on the straights, so the frame is what
// a real race looks like and the same seed always gives the same frame.

import { STEP, newRace, stepRace } from './physics.js';
import { segmentAt } from './tracks.js';

const START_SECONDS = 2.2;
const PLAY_SECONDS = 26;
const NIGHT_SECONDS = 30;
const FINISH_SECONDS = 118;

/** Steer toward the inside of the corner ahead, foot flat down. */
function autopilot(race) {
  const ahead = segmentAt(race.track, race.player.z + 200 * 9);
  const target = Math.max(-0.62, Math.min(0.62, -ahead.curve * 0.24));
  const diff = target - race.player.x;
  const hard = Math.abs(ahead.curve) > 3.5 && race.player.speed > 8200;
  return {
    up: true,
    down: hard,
    left: diff < -0.04,
    right: diff > 0.04,
    nitro: Math.abs(ahead.curve) < 0.6 && race.player.speed > 6200,
    drift: false,
    steer: null,
    mouseThrottle: false,
    mouseBrake: false,
  };
}

function runFor(race, seconds, drive) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i++) {
    stepRace(race, race.state === 'countdown' ? { up: false, down: false, left: false, right: false, nitro: false, drift: false, steer: null, mouseThrottle: false, mouseBrake: false } : drive(race), STEP);
    if (race.state === 'results') break;
  }
  return race;
}

/**
 * Set up the named scene and return the race to draw.
 * start: the grid under the lights. play: mid-race on the dunes, nitro on.
 * night: the rain city at speed. finish: the results table with confetti.
 */
export function stageShot(name, trackIndex, difficulty = 1, seed = 1) {
  const track = name === 'night' ? 2 : trackIndex;
  if (name === 'start') {
    const race = newRace(track, difficulty, seed);
    runFor(race, 2.4 - 0.4, () => autopilot(race));
    return race;
  }
  if (name === 'finish') {
    const race = newRace(track, difficulty, seed);
    runFor(race, FINISH_SECONDS, () => autopilot(race));
    return race;
  }
  const race = newRace(track, difficulty, seed);
  runFor(race, name === 'night' ? NIGHT_SECONDS : PLAY_SECONDS, () => autopilot(race));
  // The play shot wants the nitro lit: hold it for the last stretch.
  if (name === 'play') {
    race.player.nitro = 100;
    for (let i = 0; i < 90; i++) {
      stepRace(race, { up: true, down: false, left: false, right: false, nitro: true, drift: false, steer: null, mouseThrottle: false, mouseBrake: false }, STEP);
    }
  }
  return race;
}
