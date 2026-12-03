// Ember Ridge GP — the race simulation: player physics, rival drivers,
// laps, timing, boost pads, slipstream, collisions and the finish.
// Everything here is pure numbers: the renderer draws what this decides.

import { SEG_LEN, buildTrack, segmentAt } from './tracks.js';

export const LAPS = 3;
export const MAX_SPEED = 9500; // world units / s; shown as speed / 50 km/h
export const STEP = 1 / 60;

const ACCEL = 4600;
const BRAKE = 9800;
const COAST = 2600;
const OFFROAD_DRAG = 6200;
const CENTRIFUGAL = 0.31;
const STEER_RATE = 2.3;

const RIVAL_NAMES = [
  ['VEX', '#ff5a5a'], ['NOVA', '#ffb03a'], ['ORBIT', '#7ec8ff'],
  ['JUNO', '#c99aff'], ['KAI', '#7dff9a'], ['MIRA', '#ff7ad9'], ['DASH', '#e8e8e8'],
];

export const DIFFICULTY = [
  { name: 'Rookie', skill: [0.84, 0.92], blurb: 'Gentle rivals, learn the lines' },
  { name: 'Pro', skill: [0.92, 0.99], blurb: 'The intended fight' },
  { name: 'Apex', skill: [0.97, 1.04], blurb: 'Rivals as fast as you — no mercy' },
];

/** Speed shown on the dial, km/h. */
export const kmh = (speed) => Math.max(0, Math.round(speed / 50));
/** Gear 1..6 from how much of top speed the car is using. */
export const gearOf = (speed) => Math.min(6, 1 + Math.floor((speed / MAX_SPEED) * 5.99));

function mulberry(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeRival(i, difficulty, seed) {
  const rand = mulberry(seed + i * 131);
  const [lo, hi] = DIFFICULTY[difficulty].skill;
  return {
    name: RIVAL_NAMES[i][0],
    color: RIVAL_NAMES[i][1],
    // The grid: the player starts 1200 behind the line, the rivals
    // staggered ahead of them, so the race opens from P8.
    z: -1200 + (i + 1) * 170,
    x: (i % 2 === 0 ? -0.45 : 0.45) + (rand() - 0.5) * 0.2,
    speed: 0,
    top: MAX_SPEED * (lo + rand() * (hi - lo)),
    lane: 0,
    laneTimer: 1 + rand() * 3,
    skill: 0.9 + rand() * 0.2,
    wobble: rand() * Math.PI * 2,
  };
}

/** A fresh race on track `trackIndex` at `difficulty` (0/1/2), seeded. */
export function newRace(trackIndex, difficulty, seed = 1) {
  const track = buildTrack(trackIndex);
  const race = {
    track,
    difficulty,
    state: 'countdown',
    time: 0,
    countdown: 0,
    player: {
      z: -1200, x: 0, speed: 0, lap: 1, lapStart: 0,
      lapTimes: [], bestLap: null, lastLap: null,
      nitro: 100, drifting: false, offroad: false,
      boost: 0, slip: false, wrongWay: 0, finished: false,
      finishTime: null, shake: 0,
    },
    rivals: RIVAL_NAMES.map((_, i) => makeRival(i, difficulty, seed * 31 + trackIndex)),
    position: 8,
    tower: [],
    events: [],
    finalFlash: null,
    flashTimer: 0,
  };
  return race;
}

/** Total progress of a car, used for the running order. */
const progress = (car, track) => car.z;

/** Recompute the running order and the position tower. */
function orderRace(race) {
  const all = [{ name: 'YOU', color: '#ffd23e', you: true, z: race.player.z, lap: race.player.lap }, ...race.rivals.map((r) => ({ name: r.name, color: r.color, z: r.z, lap: Math.floor(r.z / race.track.length) + 1 }))];
  all.sort((a, b) => progress(b, race.track) - progress(a, race.track));
  race.tower = all;
  race.position = all.findIndex((c) => c.you) + 1;
}

function flash(race, text, seconds = 1.4) {
  race.finalFlash = text;
  race.flashTimer = seconds;
}

/** One fixed step of the race. `input` is the live control state. */
export function stepRace(race, input, dt) {
  const p = race.player;
  const track = race.track;
  if (race.state === 'countdown') {
    race.countdown += dt;
    if (race.countdown >= 2.4) {
      race.state = 'racing';
      race.time = 0;
      p.lapStart = 0;
      flash(race, 'GO!', 0.9);
    }
    orderRace(race);
    return;
  }
  if (race.state !== 'racing') return;

  race.time += dt;
  race.flashTimer = Math.max(0, race.flashTimer - dt);
  p.shake = Math.max(0, p.shake - dt * 3);

  const seg = segmentAt(track, p.z);
  const speedRatio = p.speed / MAX_SPEED;
  const steer = input.steer ?? ((input.left ? -1 : 0) + (input.right ? 1 : 0));
  const throttle = input.up || input.mouseThrottle;
  const braking = input.down || input.mouseBrake;

  // --- steering: sharper at speed, wilder on the handbrake ---
  const drift = !!input.drift && p.speed > 1500;
  p.drifting = drift;
  const steerPower = STEER_RATE * speedRatio * (drift ? 1.9 : 1) * (braking ? 1.25 : 1);
  p.x += steer * steerPower * dt;
  // Centrifugal push: the road throws the car outward in a corner.
  p.x -= dt * CENTRIFUGAL * speedRatio * speedRatio * seg.curve * 0.55;

  // --- longitudinal: throttle, brake, coast, nitro, boost pads ---
  const wantNitro = !!input.nitro && p.nitro > 0 && p.speed > 1200;
  const boosting = p.boost > 0;
  if (boosting) p.boost -= dt;
  let top = MAX_SPEED;
  if (wantNitro) top *= 1.28;
  if (boosting) top *= 1.15;
  if (throttle) p.speed += ACCEL * (wantNitro ? 1.6 : 1) * (boosting ? 1.2 : 1) * dt;
  if (braking) p.speed -= BRAKE * dt;
  if (!throttle && !braking) p.speed -= COAST * dt;
  if (drift) p.speed -= 900 * dt;
  if (wantNitro) p.nitro = Math.max(0, p.nitro - 30 * dt);
  else p.nitro = Math.min(100, p.nitro + (drift ? 9 : 5) * dt);
  if (p.speed > top) p.speed = Math.max(top, p.speed - 9000 * dt);
  if (p.speed < -2600) p.speed = -2600;

  // --- off the road: drag, dust, rumble ---
  p.offroad = Math.abs(p.x) > 1;
  if (p.offroad && p.speed > 0) {
    p.speed -= OFFROAD_DRAG * dt;
    p.shake = Math.max(p.shake, 0.25);
    if (Math.random() < 0.6) race.events.push({ type: 'dust', x: p.x, z: p.z });
  }
  if (Math.abs(p.x) > 2.3) { p.x = Math.sign(p.x) * 2.3; p.speed *= 0.985; }
  if (drift && Math.random() < 0.7) race.events.push({ type: 'smoke', x: p.x, z: p.z });
  if (wantNitro && Math.random() < 0.5) race.events.push({ type: 'flame', x: p.x, z: p.z });

  // --- wrong way: reversing for more than a second ---
  if (p.speed < -50) {
    p.wrongWay += dt;
    if (p.wrongWay > 1) flash(race, 'WRONG WAY — TURN AROUND', 0.6);
  } else p.wrongWay = 0;

  // --- boost pads: glowing strips on the straights ---
  if (seg.boost && Math.abs(p.x) < 1 && p.boost <= 0 && p.speed > 0) {
    p.boost = 0.9;
    p.nitro = Math.min(100, p.nitro + 10);
    race.events.push({ type: 'boost', x: p.x, z: p.z });
    flash(race, 'BOOST!', 0.8);
  }

  // --- advance, wrap laps, time them ---
  const prevZ = p.z;
  p.z += p.speed * dt;
  const lapLen = track.length;
  if (p.z >= lapLen * p.lap) {
    const lapTime = race.time - p.lapStart;
    p.lapTimes.push(lapTime);
    p.lastLap = lapTime;
    if (p.bestLap === null || lapTime < p.bestLap) p.bestLap = lapTime;
    p.lap += 1;
    p.lapStart = race.time;
    if (p.lap > LAPS) {
      p.finished = true;
      p.finishTime = race.time;
      race.state = 'results';
      race.events.push({ type: 'confetti' });
      flash(race, race.position === 1 ? 'YOU WIN!' : `P${race.position} — FINISH`, 2.5);
    } else if (p.lap === LAPS) {
      flash(race, 'FINAL LAP', 1.6);
    } else {
      flash(race, `LAP ${p.lap}`, 1.1);
    }
  }
  if (p.z < -1200) p.z = -1200;

  // --- slipstream: tucked behind a rival, the air pulls you along ---
  p.slip = false;
  for (const r of race.rivals) {
    const dz = r.z - p.z;
    if (dz > 60 && dz < 750 && Math.abs(r.x - p.x) < 0.2) {
      p.slip = true;
      p.speed = Math.min(p.speed + 500 * dt, MAX_SPEED * 1.06);
      if (Math.random() < 0.2) flash(race, 'SLIPSTREAM', 0.5);
      break;
    }
  }

  // --- rivals: chase their top speed, hold a lane, rubber-band gently ---
  for (const r of race.rivals) {
    const rSeg = segmentAt(track, r.z);
    const gap = p.z - r.z;
    let target = r.top;
    if (gap > 9000) target *= 1.04; // far behind: catch up a touch
    if (gap < -9000) target *= 0.96; // far ahead: ease off a touch
    if (r.speed < target) r.speed += 3800 * dt;
    else r.speed -= 5200 * dt;
    r.speed = Math.max(0, r.speed);
    // Lane changes: drift toward the inside of corners, wander on straights.
    r.laneTimer -= dt;
    if (r.laneTimer <= 0) {
      r.laneTimer = 2 + Math.random() * 3;
      const inside = -Math.sign(rSeg.curve || 1) * 0.45;
      r.lane = Math.abs(rSeg.curve) > 1 ? inside : (Math.random() - 0.5) * 1.1;
    }
    r.x += (r.lane - r.x) * Math.min(1, dt * 1.4);
    r.x -= dt * CENTRIFUGAL * (r.speed / MAX_SPEED) ** 2 * rSeg.curve * 0.4;
    r.x = Math.max(-1.6, Math.min(1.6, r.x));
    r.z += r.speed * dt;
  }

  // --- collisions: a bump costs speed and throws sparks ---
  for (const r of race.rivals) {
    const dz = Math.abs(r.z - p.z);
    const dx = Math.abs(r.x - p.x);
    if (dz < 170 && dx < 0.3 && p.speed > 500) {
      p.speed *= 0.8;
      r.speed *= 0.92;
      p.x += (p.x < r.x ? -0.22 : 0.22);
      p.shake = 0.7;
      race.events.push({ type: 'spark', x: p.x, z: p.z });
    }
  }

  orderRace(race);
}

/** Format a lap time as M:SS.mmm. */
export function formatTime(t) {
  if (t === null || t === undefined || !isFinite(t)) return '--:--.---';
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${m}:${s.toFixed(3).padStart(6, '0')}`;
}

/** The gap text for the tower: seconds behind the car ahead. */
export function gapText(race, car) {
  if (car.you) return '';
  const dz = race.tower[0].z - car.z;
  return dz <= 0 ? 'LEADER' : `+${(dz / 3800).toFixed(1)}s`;
}
