// Ember Ridge GP — the boot: screens, the fixed-step loop and the staged
// screenshot mode. ?shot=start|play|night|finish&track=0|1|2 renders one
// frozen frame of a real race; without it the title screen opens.

import { STEP, newRace, stepRace } from './physics.js';
import { render } from './render.js';
import { drawHUD, drawTitle, drawPause, drawResults } from './interface.js';
import { createInput, bindInput, keyboardSteering, hitRegion } from './controls.js';
import { createAudio, ensureAudio, updateSound, playCountdown, playBoost, playThud, playFanfare } from './sound.js';
import { stageShot } from './scenes.js';

const W = 1280;
const H = 720;

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

const params = new URLSearchParams(location.search);
const shot = params.get('shot');
const shotTrack = Math.max(0, Math.min(2, Number(params.get('track') || 0)));
const seed = Number(params.get('seed') || 1);

const input = createInput();
const audio = createAudio();
bindInput(input, canvas, () => ensureAudio(audio));

let screen = 'title'; // title | race | paused | results
let sel = { track: 0, difficulty: 1 };
let race = null;
let regions = [];
let accumulator = 0;
let last = performance.now();
let steerVis = 0;
let lastBoost = 0;
let lastThud = 0;

function startRace() {
  race = newRace(sel.track, sel.difficulty, seed);
  screen = 'race';
  ensureAudio(audio);
  playCountdown(audio);
}

function readInput() {
  const steer = keyboardSteering(input) ? null : input.steer;
  return {
    up: input.up, down: input.down, left: input.left, right: input.right,
    nitro: input.nitro, drift: input.drift,
    steer, mouseThrottle: input.mouseThrottle, mouseBrake: input.mouseBrake,
  };
}

function frame(now) {
  requestAnimationFrame(frame);
  let dt = (now - last) / 1000;
  last = now;
  if (dt > 0.25) dt = 0.25;

  if (screen === 'title') {
    regions = drawTitle(ctx, sel);
    const click = input.click; input.click = null;
    const hit = hitRegion(regions, click);
    if (hit) {
      ensureAudio(audio);
      if (hit.kind === 'track') sel.track = hit.index;
      if (hit.kind === 'difficulty') sel.difficulty = hit.index;
      if (hit.kind === 'start') startRace();
    }
    if (input.pressed.ArrowLeft) { sel.track = (sel.track + 2) % 3; input.pressed.ArrowLeft = false; }
    if (input.pressed.ArrowRight) { sel.track = (sel.track + 1) % 3; input.pressed.ArrowRight = false; }
    if (input.pressed.Enter) { startRace(); input.pressed.Enter = false; }
    return;
  }

  if (screen === 'race' || screen === 'paused') {
    // One-shot keys.
    if (input.pressed.KeyP || input.pressed.Escape) {
      screen = screen === 'race' ? 'paused' : 'race';
      input.pressed.KeyP = false; input.pressed.Escape = false;
    }
    if (input.pressed.KeyR) { startRace(); input.pressed.KeyR = false; }
    if (input.pressed.KeyT) { screen = 'title'; race = null; input.pressed.KeyT = false; }
    if (input.pressed.KeyM) { audio.muted = !audio.muted; input.pressed.KeyM = false; }
    const click = input.click; input.click = null;
    if (screen === 'paused') {
      if (race) { render(ctx, race, { width: W, height: H }, steerVis); drawHUD(ctx, race); }
      drawPause(ctx);
      if (click) screen = 'race';
      return;
    }

    accumulator += dt;
    while (accumulator >= STEP) {
      stepRace(race, readInput(), STEP);
      accumulator -= STEP;
      if (race.state === 'results' && screen === 'race') {
        screen = 'results';
        playFanfare(audio);
        break;
      }
    }
    // Steering lean for the car sprite, eased toward the live input.
    const live = readInput();
    const targetSteer = live.steer ?? ((live.left ? -1 : 0) + (live.right ? 1 : 0));
    steerVis += (targetSteer - steerVis) * Math.min(1, dt * 8);
    render(ctx, race, { width: W, height: H }, steerVis);
    if (race.state !== 'results') drawHUD(ctx, race);
    // Sounds from the race state.
    const speedRatio = race.player.speed / 12000;
    updateSound(audio, speedRatio, race.player.drifting, race.player.offroad, race.state === 'racing');
    if (race.player.boost > 0 && now - lastBoost > 900) { playBoost(audio); lastBoost = now; }
    if (race.player.shake > 0.6 && now - lastThud > 400) { playThud(audio); lastThud = now; }
    return;
  }

  if (screen === 'results') {
    render(ctx, race, { width: W, height: H }, 0);
    regions = drawResults(ctx, race);
    const click = input.click; input.click = null;
    const hit = hitRegion(regions, click);
    if (hit && hit.kind === 'again') startRace();
    if (input.pressed.KeyR) { startRace(); input.pressed.KeyR = false; }
    if (input.pressed.KeyT) { screen = 'title'; race = null; input.pressed.KeyT = false; }
    updateSound(audio, 0, false, false, false);
  }
}

// --- staged screenshot mode: one frozen frame, no loop, no interaction ---
if (shot) {
  const staged = stageShot(shot, shotTrack, 1, seed);
  render(ctx, staged, { width: W, height: H }, 0.12);
  if (shot === 'finish' || staged.state === 'results') {
    drawResults(ctx, staged);
  } else {
    drawHUD(ctx, staged);
  }
  document.title = `Ember Ridge GP — shot ${shot}`;
} else {
  requestAnimationFrame(frame);
}
