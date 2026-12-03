// Ember Ridge GP — synthesized sound: engine, skid, beeps, boost and the
// finish fanfare. WebAudio only, no audio files, starts on first input.

export function createAudio() {
  return { ctx: null, muted: false, engine: null, skid: null, started: false };
}

/** Create the AudioContext on the first user gesture. */
export function ensureAudio(audio) {
  if (audio.ctx) {
    if (audio.ctx.state === 'suspended') audio.ctx.resume();
    return;
  }
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    const ctx = new AC();
    audio.ctx = ctx;
    // Engine: a sawtooth through a low-pass, pitch follows the speed.
    const eng = ctx.createOscillator();
    eng.type = 'sawtooth';
    eng.frequency.value = 60;
    const engFilter = ctx.createBiquadFilter();
    engFilter.type = 'lowpass'; engFilter.frequency.value = 420;
    const engGain = ctx.createGain(); engGain.gain.value = 0;
    eng.connect(engFilter); engFilter.connect(engGain); engGain.connect(ctx.destination);
    eng.start();
    // Skid: looped noise through a band-pass, silent until a drift.
    const len = ctx.sampleRate;
    const buf = ctx.createBuffer(1, len, len);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource();
    noise.buffer = buf; noise.loop = true;
    const band = ctx.createBiquadFilter();
    band.type = 'bandpass'; band.frequency.value = 900; band.Q.value = 0.8;
    const skidGain = ctx.createGain(); skidGain.gain.value = 0;
    noise.connect(band); band.connect(skidGain); skidGain.connect(ctx.destination);
    noise.start();
    audio.engine = { osc: eng, gain: engGain, filter: engFilter };
    audio.skid = { gain: skidGain };
    audio.started = true;
  } catch {
    audio.ctx = null;
  }
}

function beep(audio, freq, seconds, when = 0, type = 'square', vol = 0.12) {
  if (!audio.ctx || audio.muted) return;
  const t = audio.ctx.currentTime + when;
  const o = audio.ctx.createOscillator();
  o.type = type; o.frequency.value = freq;
  const g = audio.ctx.createGain();
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + seconds);
  o.connect(g); g.connect(audio.ctx.destination);
  o.start(t); o.stop(t + seconds + 0.02);
}

/** Per-frame: engine pitch from speed, skid gain from drifting. */
export function updateSound(audio, speedRatio, drifting, offroad, racing) {
  if (!audio.ctx || !audio.engine) return;
  const target = audio.muted || !racing ? 0 : 0.05 + speedRatio * 0.075;
  audio.engine.gain.gain.setTargetAtTime(target, audio.ctx.currentTime, 0.08);
  audio.engine.osc.frequency.setTargetAtTime(58 + speedRatio * 235, audio.ctx.currentTime, 0.06);
  audio.engine.filter.frequency.setTargetAtTime(380 + speedRatio * 1400, audio.ctx.currentTime, 0.1);
  audio.skid.gain.gain.setTargetAtTime(audio.muted ? 0 : (drifting || offroad) && racing ? 0.045 : 0, audio.ctx.currentTime, 0.05);
}

export function playCountdown(audio) {
  beep(audio, 440, 0.14); beep(audio, 440, 0.14, 0.8); beep(audio, 440, 0.14, 1.6);
  beep(audio, 880, 0.4, 2.4, 'square', 0.16);
}

export function playBoost(audio) {
  if (!audio.ctx || audio.muted) return;
  const t = audio.ctx.currentTime;
  const o = audio.ctx.createOscillator();
  o.type = 'sine';
  o.frequency.setValueAtTime(220, t);
  o.frequency.exponentialRampToValueAtTime(880, t + 0.5);
  const g = audio.ctx.createGain();
  g.gain.setValueAtTime(0.1, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.55);
  o.connect(g); g.connect(audio.ctx.destination);
  o.start(t); o.stop(t + 0.6);
}

export function playThud(audio) {
  beep(audio, 90, 0.16, 0, 'triangle', 0.2);
}

export function playFanfare(audio) {
  [523, 659, 784, 1047].forEach((f, i) => beep(audio, f, 0.22, i * 0.13, 'triangle', 0.14));
}
