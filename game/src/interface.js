// Ember Ridge GP — the interface: title screen, HUD, position tower,
// minimap, countdown lights, pause card and the results table.
// Everything is drawn on the same canvas the race renders to.

import { TRACKS } from './tracks.js';
import { LAPS, kmh, gearOf, formatTime, gapText } from './physics.js';

const W = 1280;
const H = 720;

function panel(ctx, x, y, w, h, alpha = 0.78) {
  ctx.fillStyle = `rgba(8,10,20,${alpha})`;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 12); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.14)';
  ctx.lineWidth = 1; ctx.stroke();
}

function text(ctx, s, x, y, size, color, align = 'left', weight = 700) {
  ctx.fillStyle = color;
  ctx.font = `${weight} ${size}px system-ui, sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(s, x, y);
}

/** The live HUD: lap, time, position, speed, nitro, tower and minimap. */
export function drawHUD(ctx, race) {
  const p = race.player;
  const def = race.track.def;
  const pad = 16;
  // Top-left: lap + track.
  panel(ctx, pad, pad, 208, 78);
  text(ctx, `LAP ${Math.min(p.lap, LAPS)}/${LAPS}`, pad + 16, pad + 34, 30, '#fff');
  text(ctx, def.name, pad + 16, pad + 62, 15, def.accent);
  // Top-centre: race clock, best and last lap.
  panel(ctx, W / 2 - 140, pad, 280, 78);
  text(ctx, formatTime(race.time), W / 2, pad + 34, 28, '#fff', 'center');
  text(ctx, `BEST ${formatTime(p.bestLap)}   LAST ${formatTime(p.lastLap)}`, W / 2, pad + 62, 13, '#c9cede', 'center', 600);
  // Top-right: position.
  panel(ctx, W - pad - 132, pad, 132, 78);
  text(ctx, `P${race.position}`, W - pad - 66, pad + 44, 34, race.position <= 3 ? def.accent : '#fff', 'center');
  text(ctx, `OF ${race.tower.length}`, W - pad - 66, pad + 66, 13, '#c9cede', 'center', 600);

  // Right: the position tower, every car with its gap.
  const tw = 168, th = 26, tx = W - pad - tw, ty = pad + 92;
  panel(ctx, tx, ty, tw, th * 8 + 48, 0.66);
  text(ctx, 'STANDINGS', tx + 12, ty + 20, 12, '#c9cede', 'left', 600);
  race.tower.forEach((car, i) => {
    const y = ty + 44 + i * th;
    if (car.you) { ctx.fillStyle = 'rgba(255,210,62,0.18)'; ctx.fillRect(tx + 4, y - 15, tw - 8, 22); }
    ctx.fillStyle = car.color; ctx.fillRect(tx + 12, y - 11, 10, 10);
    text(ctx, `${i + 1}. ${car.name}`, tx + 28, y, 14, car.you ? '#ffd23e' : '#fff');
    const gap = i === 0 ? '—' : gapText(race, car);
    text(ctx, gap, tx + tw - 10, y, 12, '#c9cede', 'right', 600);
  });

  // Bottom-right: the speedometer, gear, nitro and status line.
  const sw = 250, sh = 112, sx = W - pad - sw, sy = H - pad - sh;
  panel(ctx, sx, sy, sw, sh, 0.72);
  const speedText = `${kmh(p.speed)}`;
  ctx.font = '700 52px system-ui, sans-serif';
  const numW = ctx.measureText(speedText).width;
  text(ctx, speedText, sx + 20, sy + 58, 52, '#fff');
  text(ctx, 'km/h', sx + 28 + numW, sy + 58, 16, '#c9cede', 'left', 600);
  text(ctx, `GEAR ${gearOf(p.speed)}`, sx + 20, sy + 90, 14, def.accent);
  // Nitro bar, right side.
  text(ctx, 'NITRO', sx + sw - 116, sy + 80, 11, '#c9cede', 'left', 600);
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.beginPath(); ctx.roundRect(sx + sw - 116, sy + 86, 96, 10, 5); ctx.fill();
  ctx.fillStyle = p.boost > 0 ? '#7ee6ff' : '#37b6ff';
  ctx.beginPath(); ctx.roundRect(sx + sw - 116, sy + 86, 96 * (p.nitro / 100), 10, 5); ctx.fill();
  const status = p.offroad ? 'OFF TRACK — SLOWING' : p.drifting ? 'DRIFT!' : p.boost > 0 ? 'BOOST!' : p.slip ? 'SLIPSTREAM' : 'SHIFT — NITRO';
  text(ctx, status, sx + sw / 2, sy + 107, 12, p.offroad ? '#ff7a6a' : '#fff', 'center', 700);

  // Bottom-left: the minimap — the whole loop, every car a dot.
  const mw = 218, mh = 132, mx = pad, my = H - pad - mh;
  panel(ctx, mx, my, mw, mh, 0.66);
  drawMinimap(ctx, race, mx + 10, my + 8, mw - 20, mh - 16);

  // Centre flash: GO, FINAL LAP, WRONG WAY, BOOST. Dark underlay first
  // so it reads over a bright sky as well as over the night.
  if (race.flashTimer > 0 && race.finalFlash) {
    const a = Math.min(1, race.flashTimer * 2);
    ctx.globalAlpha = a;
    text(ctx, race.finalFlash, W / 2 + 2, 192, 44, 'rgba(0,0,0,0.55)', 'center', 800);
    text(ctx, race.finalFlash, W / 2, 190, 44, race.finalFlash.includes('WRONG') ? '#ff5a5a' : '#fff', 'center', 800);
    ctx.globalAlpha = 1;
  }
  // Countdown lights, below the start gantry so they never sit on its text.
  if (race.state === 'countdown') {
    const lit = Math.min(3, Math.floor(race.countdown / 0.8) + 1);
    const cx = W / 2 - 90;
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = 'rgba(8,10,20,0.8)';
      ctx.beginPath(); ctx.arc(cx + i * 90, 320, 34, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = i < lit ? '#ff3b30' : 'rgba(255,255,255,0.2)';
      ctx.beginPath(); ctx.arc(cx + i * 90, 320, 26, 0, Math.PI * 2); ctx.fill();
    }
    text(ctx, 'GET READY', W / 2, 400, 22, '#fff', 'center');
  }
}

/**
 * The circuit outline with a dot per car. The loop is drawn as an ellipse
 * whose radius bulges at the corners (from the smoothed curve profile),
 * so the shape reads as a circuit and the dots show the running order.
 */
function drawMinimap(ctx, race, x, y, w, h) {
  const segs = race.track.segments;
  const n = segs.length;
  const smooth = segs.map((s, i) => {
    let sum = 0;
    for (let k = -4; k <= 4; k++) sum += segs[(i + k + n) % n].curve;
    return sum / 9;
  });
  const cx = x + w / 2, cy = y + h / 2;
  const rx = w / 2 - 12, ry = h / 2 - 12;
  const point = (progress) => {
    const f = (((progress % 1) + 1) % 1);
    const idx = Math.floor(f * n) % n;
    const ang = f * Math.PI * 2 - Math.PI / 2;
    const r = 1 + Math.min(0.3, Math.abs(smooth[idx]) * 0.06);
    return { x: cx + Math.cos(ang) * rx * r, y: cy + Math.sin(ang) * ry * r };
  };
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  for (let i = 0; i <= 72; i++) {
    const pt = point(i / 72);
    if (i === 0) ctx.moveTo(pt.x, pt.y); else ctx.lineTo(pt.x, pt.y);
  }
  ctx.closePath(); ctx.stroke();
  const dot = (z, color, r, ring) => {
    const pt = point(z / race.track.length);
    if (ring) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(pt.x, pt.y, r + 2.5, 0, Math.PI * 2); ctx.stroke(); }
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.arc(pt.x, pt.y, r, 0, Math.PI * 2); ctx.fill();
  };
  for (const r of race.rivals) dot(r.z, r.color, 3.5, false);
  dot(race.player.z, '#ffd23e', 5, true);
}

/**
 * The title screen: the game name, three track cards, difficulty and the
 * start button. Returns the clickable regions for the mouse handler.
 */
export function drawTitle(ctx, sel) {
  const def = TRACKS[sel.track];
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, '#120e26'); grad.addColorStop(1, '#3d1530');
  ctx.fillStyle = grad; ctx.fillRect(0, 0, W, H);
  text(ctx, 'EMBER RIDGE GP', W / 2, 92, 64, '#fff', 'center', 800);
  text(ctx, 'Three circuits. Seven rivals. One finish line.', W / 2, 128, 19, def.accent, 'center', 600);
  const cw = 300, ch = 210, gap = 28, x0 = (W - (cw * 3 + gap * 2)) / 2, y0 = 168;
  const regions = [];
  TRACKS.forEach((t, i) => {
    const x = x0 + i * (cw + gap);
    const chosen = i === sel.track;
    ctx.fillStyle = chosen ? 'rgba(255,255,255,0.14)' : 'rgba(8,10,20,0.7)';
    ctx.beginPath(); ctx.roundRect(x, y0, cw, ch, 14); ctx.fill();
    ctx.strokeStyle = chosen ? t.accent : 'rgba(255,255,255,0.16)';
    ctx.lineWidth = chosen ? 3 : 1; ctx.stroke();
    // A tiny sky strip per card so each track reads at a glance.
    const sg = ctx.createLinearGradient(x, y0 + 14, x, y0 + 84);
    sg.addColorStop(0, t.sky.top); sg.addColorStop(0.6, t.sky.mid); sg.addColorStop(1, t.sky.low);
    ctx.fillStyle = sg;
    ctx.beginPath(); ctx.roundRect(x + 14, y0 + 14, cw - 28, 70, 8); ctx.fill();
    ctx.fillStyle = t.sky.sun;
    ctx.beginPath(); ctx.arc(x + cw - 52, y0 + 46, 13, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = t.ground.dark;
    ctx.fillRect(x + 14, y0 + 84, cw - 28, 10);
    ctx.fillStyle = t.road.light;
    ctx.beginPath(); ctx.moveTo(x + cw / 2 - 26, y0 + 94); ctx.lineTo(x + cw / 2 + 26, y0 + 94); ctx.lineTo(x + cw / 2 + 44, y0 + 150); ctx.lineTo(x + cw / 2 - 44, y0 + 150); ctx.closePath(); ctx.fill();
    text(ctx, t.name, x + cw / 2, y0 + 178, 22, '#fff', 'center');
    text(ctx, t.tag, x + cw / 2, y0 + 200, 12, '#c9cede', 'center', 600);
    regions.push({ kind: 'track', index: i, x, y: y0, w: cw, h: ch });
  });
  // Difficulty row.
  const dy = y0 + ch + 30;
  text(ctx, 'DIFFICULTY', W / 2, dy, 13, '#c9cede', 'center', 600);
  const bw = 150, bh = 40;
  ['Rookie', 'Pro', 'Apex'].forEach((name, i) => {
    const x = W / 2 - (bw * 3 + 20 * 2) / 2 + i * (bw + 20);
    const chosen = i === sel.difficulty;
    ctx.fillStyle = chosen ? def.accent : 'rgba(255,255,255,0.1)';
    ctx.beginPath(); ctx.roundRect(x, dy + 12, bw, bh, 10); ctx.fill();
    text(ctx, name, x + bw / 2, dy + 38, 16, chosen ? '#14101e' : '#fff', 'center');
    regions.push({ kind: 'difficulty', index: i, x, y: dy + 12, w: bw, h: bh });
  });
  // Start button.
  const bx = W / 2 - 140, by = dy + 84, bw2 = 280, bh2 = 56;
  ctx.fillStyle = '#ffd23e';
  ctx.beginPath(); ctx.roundRect(bx, by, bw2, bh2, 12); ctx.fill();
  text(ctx, 'START RACE  ▶', W / 2, by + 37, 22, '#14101e', 'center', 800);
  regions.push({ kind: 'start', x: bx, y: by, w: bw2, h: bh2 });
  text(ctx, 'Up/W accelerate · Down/S brake · Left/Right steer · SPACE drift · SHIFT nitro · mouse steers too', W / 2, by + 88, 13, '#c9cede', 'center', 600);
  text(ctx, 'P pause · R restart · T change track · M mute', W / 2, by + 110, 13, '#c9cede', 'center', 600);
  return regions;
}

/** The pause card over a frozen race. */
export function drawPause(ctx) {
  ctx.fillStyle = 'rgba(5,6,14,0.6)'; ctx.fillRect(0, 0, W, H);
  panel(ctx, W / 2 - 230, H / 2 - 110, 460, 220, 0.92);
  text(ctx, 'PAUSED', W / 2, H / 2 - 48, 40, '#fff', 'center', 800);
  text(ctx, 'P or click to resume · R to restart · T to change track', W / 2, H / 2 + 4, 15, '#c9cede', 'center', 600);
  text(ctx, 'RESUME', W / 2, H / 2 + 62, 20, '#ffd23e', 'center', 800);
}

/** The results table: every car, laps, best lap and the winner's crown. */
export function drawResults(ctx, race) {
  ctx.fillStyle = 'rgba(5,6,14,0.55)'; ctx.fillRect(0, 0, W, H);
  const bw = 640, bx = (W - bw) / 2, by = 92, bh = 520;
  panel(ctx, bx, by, bw, bh, 0.94);
  const win = race.position === 1;
  text(ctx, win ? '🏆 YOU WIN!' : `FINISH — P${race.position}`, W / 2, by + 52, 38, win ? '#ffd23e' : '#fff', 'center', 800);
  text(ctx, `${race.track.def.name} · ${formatTime(race.player.finishTime)}`, W / 2, by + 84, 16, '#c9cede', 'center', 600);
  text(ctx, `BEST LAP ${formatTime(race.player.bestLap)}`, W / 2, by + 108, 14, race.track.def.accent, 'center', 700);
  const rows = race.tower;
  rows.forEach((car, i) => {
    const y = by + 140 + i * 34;
    if (car.you) { ctx.fillStyle = 'rgba(255,210,62,0.16)'; ctx.fillRect(bx + 16, y - 22, bw - 32, 30); }
    ctx.fillStyle = car.color; ctx.fillRect(bx + 34, y - 15, 12, 12);
    text(ctx, `${i + 1}`, bx + 66, y, 16, '#c9cede', 'right', 700);
    text(ctx, car.name, bx + 82, y, 17, car.you ? '#ffd23e' : '#fff');
    const done = car.you ? race.player.finished : car.z >= race.track.length * LAPS;
    text(ctx, done ? formatTime(car.you ? race.player.finishTime : race.time) : `LAP ${Math.min(LAPS, Math.floor(car.z / race.track.length) + 1)}/${LAPS}`, bx + bw - 34, y, 15, '#c9cede', 'right', 600);
  });
  text(ctx, 'RACE AGAIN (R)  ·  CHANGE TRACK (T)  ·  or click below', W / 2, by + bh - 66, 14, '#c9cede', 'center', 600);
  ctx.fillStyle = '#ffd23e';
  ctx.beginPath(); ctx.roundRect(W / 2 - 130, by + bh - 48, 260, 44, 10); ctx.fill();
  text(ctx, 'RACE AGAIN  ▶', W / 2, by + bh - 19, 18, '#14101e', 'center', 800);
  return [{ kind: 'again', x: W / 2 - 130, y: by + bh - 48, w: 260, h: 44 }];
}
