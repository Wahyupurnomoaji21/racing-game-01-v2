// Ember Ridge GP — the pseudo-3D renderer: sky, hills, road, props, cars,
// particles and weather. All art is drawn in code; nothing is loaded.

import { SEG_LEN, ROAD_HALF, RUMBLE, segmentAt, segmentT } from './tracks.js';
import { MAX_SPEED, kmh } from './physics.js';

const CAM_DEPTH = 0.84;
const CAM_HEIGHT = 1150;
const DRAW = 200;

const particles = [];
let skyShift = 0;

/** Project a world point to the screen. */
function project(p, camX, camY, camZ, width, height) {
  const dz = p.z - camZ;
  const scale = dz <= 0.01 ? 0.0001 : CAM_DEPTH / dz;
  return {
    x: Math.round(width / 2 + scale * (p.x - camX) * (width / 2)),
    y: Math.round(height / 2 - scale * (p.y - camY) * (height / 2)),
    w: Math.round(scale * ROAD_HALF * (width / 2)),
    scale,
  };
}

function poly(ctx, x1, y1, x2, y2, x3, y3, x4, y4, fill) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.lineTo(x3, y3); ctx.lineTo(x4, y4);
  ctx.closePath(); ctx.fill();
}

function shade(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, Math.max(0, Math.round(((n >> 16) & 255) * f)));
  const g = Math.min(255, Math.max(0, Math.round(((n >> 8) & 255) * f)));
  const b = Math.min(255, Math.max(0, Math.round((n & 255) * f)));
  return `rgb(${r},${g},${b})`;
}

/** A car's rear view, drawn at (x, y) with width w. */
export function drawCar(ctx, x, y, w, color, opts = {}) {
  const h = w * 0.52;
  const dark = shade(color, 0.55);
  const lite = shade(color, 1.25);
  ctx.save();
  ctx.translate(x, y);
  if (opts.tilt) ctx.rotate(opts.tilt);
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  ctx.beginPath(); ctx.ellipse(0, 2, w * 0.52, h * 0.1, 0, 0, Math.PI * 2); ctx.fill();
  // Wheels.
  ctx.fillStyle = '#101014';
  ctx.fillRect(-w * 0.46, -h * 0.28, w * 0.14, h * 0.34);
  ctx.fillRect(w * 0.32, -h * 0.28, w * 0.14, h * 0.34);
  // Body: lower skirt, cabin, roof.
  const grad = ctx.createLinearGradient(0, -h * 0.6, 0, h * 0.1);
  grad.addColorStop(0, lite); grad.addColorStop(0.45, color); grad.addColorStop(1, dark);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(-w * 0.5, h * 0.08); ctx.lineTo(-w * 0.44, -h * 0.3);
  ctx.lineTo(-w * 0.3, -h * 0.42); ctx.lineTo(w * 0.3, -h * 0.42);
  ctx.lineTo(w * 0.44, -h * 0.3); ctx.lineTo(w * 0.5, h * 0.08);
  ctx.closePath(); ctx.fill();
  // Rear window + roof.
  ctx.fillStyle = opts.night ? '#0e1626' : '#182238';
  ctx.beginPath();
  ctx.moveTo(-w * 0.28, -h * 0.4); ctx.lineTo(-w * 0.22, -h * 0.62);
  ctx.lineTo(w * 0.22, -h * 0.62); ctx.lineTo(w * 0.28, -h * 0.4);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = shade(color, 0.8);
  ctx.fillRect(-w * 0.24, -h * 0.66, w * 0.48, h * 0.07);
  // Spoiler.
  ctx.fillStyle = dark;
  ctx.fillRect(-w * 0.52, -h * 0.52, w * 1.04, h * 0.05);
  ctx.fillRect(-w * 0.5, -h * 0.52, w * 0.05, h * 0.16);
  ctx.fillRect(w * 0.45, -h * 0.52, w * 0.05, h * 0.16);
  // Tail lights: bright when braking or at night.
  const glow = opts.brake ? 1 : opts.night ? 0.85 : 0.45;
  ctx.fillStyle = `rgba(255,40,40,${glow})`;
  ctx.fillRect(-w * 0.42, -h * 0.3, w * 0.2, h * 0.08);
  ctx.fillRect(w * 0.22, -h * 0.3, w * 0.2, h * 0.08);
  if (opts.nitro) {
    ctx.fillStyle = 'rgba(120,200,255,0.9)';
    ctx.beginPath(); ctx.ellipse(0, h * 0.06, w * 0.1, h * 0.16, 0, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

/** Roadside props, drawn with the sun/moon on the correct side. */
function drawProp(ctx, kind, x, y, s, def, night) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  if (kind === 'cactus') {
    ctx.fillStyle = '#2e7d46';
    ctx.fillRect(-6, -90, 12, 90);
    ctx.fillRect(-26, -62, 12, 34); ctx.fillRect(-26, -62, 26, 12);
    ctx.fillRect(14, -72, 12, 40); ctx.fillRect(2, -72, 24, 12);
    ctx.fillStyle = 'rgba(255,255,255,0.18)'; ctx.fillRect(-6, -90, 4, 90);
  } else if (kind === 'mesa') {
    ctx.fillStyle = '#8a4a34';
    ctx.beginPath(); ctx.moveTo(-90, 0); ctx.lineTo(-70, -150); ctx.lineTo(70, -150); ctx.lineTo(90, 0); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#a85a40'; ctx.fillRect(-70, -150, 140, 26);
    ctx.fillStyle = '#6e3828'; ctx.fillRect(-90, -40, 180, 14);
  } else if (kind === 'arch') {
    ctx.strokeStyle = '#b0613f'; ctx.lineWidth = 16;
    ctx.beginPath(); ctx.arc(0, -10, 62, Math.PI, 0); ctx.stroke();
    ctx.fillStyle = '#8a4a34'; ctx.fillRect(-70, -10, 14, 10); ctx.fillRect(56, -10, 14, 10);
  } else if (kind === 'rock') {
    ctx.fillStyle = '#7a6a62';
    ctx.beginPath(); ctx.moveTo(-34, 0); ctx.lineTo(-18, -34); ctx.lineTo(12, -40); ctx.lineTo(36, 0); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.15)';
    ctx.beginPath(); ctx.moveTo(-18, -34); ctx.lineTo(12, -40); ctx.lineTo(4, -12); ctx.closePath(); ctx.fill();
  } else if (kind === 'pine') {
    ctx.fillStyle = '#4a2c1c'; ctx.fillRect(-5, -26, 10, 26);
    const snow = def.weather === 'snow';
    for (let i = 0; i < 3; i++) {
      const w = 62 - i * 16, yy = -26 - i * 30;
      ctx.fillStyle = snow ? '#1e4d3a' : '#1f5c33';
      ctx.beginPath(); ctx.moveTo(-w / 2, yy); ctx.lineTo(0, yy - 34); ctx.lineTo(w / 2, yy); ctx.closePath(); ctx.fill();
      if (snow) { ctx.fillStyle = '#eef4ff'; ctx.fillRect(-w / 2 + 4, yy - 4, w - 8, 5); }
    }
  } else if (kind === 'chalet') {
    ctx.fillStyle = '#6b4a2f'; ctx.fillRect(-46, -52, 92, 52);
    ctx.fillStyle = '#3a2a1c';
    ctx.beginPath(); ctx.moveTo(-56, -52); ctx.lineTo(0, -92); ctx.lineTo(56, -52); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffd76a'; ctx.fillRect(-28, -34, 16, 16); ctx.fillRect(12, -34, 16, 16);
    if (def.weather === 'snow') { ctx.fillStyle = '#eef4ff'; ctx.fillRect(-56, -56, 112, 8); }
  } else if (kind === 'tower') {
    const h = 210 + (s % 1) * 90;
    const g = ctx.createLinearGradient(0, -h, 0, 0);
    g.addColorStop(0, '#232344'); g.addColorStop(1, '#0e0e1e');
    ctx.fillStyle = g; ctx.fillRect(-22, -h, 44, h);
    ctx.fillStyle = 'rgba(255,220,120,0.85)';
    for (let yy = -h + 12; yy < -14; yy += 22) {
      ctx.fillRect(-16, yy, 8, 10); ctx.fillRect(8, yy, 8, 10);
    }
    ctx.fillStyle = '#ff4fd8'; ctx.fillRect(-24, -h - 6, 48, 6);
  } else if (kind === 'billboard') {
    ctx.fillStyle = '#151528'; ctx.fillRect(-58, -110, 116, 64);
    ctx.fillStyle = '#1c1c38'; ctx.fillRect(-6, -46, 12, 46);
    ctx.fillStyle = def.accent; ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.fillText('GP', 0, -66);
    ctx.fillStyle = '#fff'; ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.fillText('EMBER RIDGE', 0, -52);
  } else if (kind === 'lamp') {
    ctx.strokeStyle = '#2a2a44'; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -120); ctx.lineTo(26, -120); ctx.stroke();
    ctx.fillStyle = 'rgba(255,230,160,0.95)';
    ctx.beginPath(); ctx.arc(28, -116, 7, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,230,160,0.12)';
    ctx.beginPath(); ctx.arc(28, -116, 34, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

function spawn(kind, x, y, vx, vy, life, size, color) {
  particles.push({ kind, x, y, vx, vy, life, max: life, size, color });
  if (particles.length > 420) particles.splice(0, particles.length - 420);
}

function stepParticles(ctx, dt, width, height, def) {
  // Ambient weather: rain on the city, snow on the pass, dust on the dunes.
  if (def.weather === 'rain' && Math.random() < 0.85) {
    spawn('rain', Math.random() * width, -12, -90, 620 + Math.random() * 220, 1.1, 1.5, 'rgba(170,200,255,0.5)');
  } else if (def.weather === 'snow' && Math.random() < 0.5) {
    spawn('snow', Math.random() * width, -8, -14 + Math.random() * 28, 34 + Math.random() * 40, 4, 2.4, 'rgba(255,255,255,0.85)');
  } else if (def.weather === 'dust' && Math.random() < 0.12) {
    spawn('mote', Math.random() * width, Math.random() * height * 0.7, 12, 6, 5, 1.6, 'rgba(255,200,140,0.25)');
  }
  for (let i = particles.length - 1; i >= 0; i--) {
    const pt = particles[i];
    pt.life -= dt;
    if (pt.life <= 0) { particles.splice(i, 1); continue; }
    pt.x += pt.vx * dt; pt.y += pt.vy * dt;
    if (pt.kind === 'smoke' || pt.kind === 'dust') { pt.size += 26 * dt; pt.vy -= 12 * dt; }
    if (pt.kind === 'spark') pt.vy += 300 * dt;
    if (pt.kind === 'confetti') { pt.vy += 60 * dt; pt.vx *= 0.99; }
    const a = Math.max(0, pt.life / pt.max);
    ctx.globalAlpha = pt.kind === 'rain' ? 0.55 : a;
    ctx.fillStyle = pt.color;
    if (pt.kind === 'rain') {
      ctx.fillRect(pt.x, pt.y, 1.6, 13);
    } else if (pt.kind === 'confetti') {
      ctx.save(); ctx.translate(pt.x, pt.y); ctx.rotate(pt.life * 6);
      ctx.fillRect(-pt.size / 2, -pt.size / 4, pt.size, pt.size / 2); ctx.restore();
    } else {
      ctx.beginPath(); ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
}

/**
 * Draw one frame. `view` carries the canvas size; `race` is the simulation.
 * `steerVis` is the player's visible steering lean (-1..1).
 */
export function render(ctx, race, view, steerVis) {
  const { width, height } = view;
  const def = race.track.def;
  const p = race.player;
  const night = def.weather === 'rain';
  const speedRatio = p.speed / MAX_SPEED;

  // --- camera ---
  const baseSeg = segmentAt(race.track, p.z);
  const baseT = segmentT(p.z);
  const playerY = baseSeg.p1.y + (baseSeg.p2.y - baseSeg.p1.y) * baseT;
  const shakeX = p.shake > 0 ? (Math.random() - 0.5) * p.shake * 26 : 0;
  const shakeY = p.shake > 0 ? (Math.random() - 0.5) * p.shake * 16 : 0;
  const camX = p.x * ROAD_HALF + shakeX;
  const camY = playerY + CAM_HEIGHT + shakeY;
  const camZ = p.z;
  skyShift += baseSeg.curve * 0.00012 + p.x * 0.00002;

  // --- sky ---
  const sky = ctx.createLinearGradient(0, 0, 0, height * 0.62);
  sky.addColorStop(0, def.sky.top); sky.addColorStop(0.55, def.sky.mid); sky.addColorStop(1, def.sky.low);
  ctx.fillStyle = sky; ctx.fillRect(0, 0, width, height * 0.62);
  // Sun / moon.
  const sunX = width * 0.72 - skyShift * width * 0.4;
  const sunY = height * (night ? 0.12 : 0.3);
  const glow = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, 120);
  glow.addColorStop(0, night ? 'rgba(230,245,255,0.9)' : 'rgba(255,220,120,0.95)');
  glow.addColorStop(0.25, night ? 'rgba(200,225,255,0.35)' : 'rgba(255,170,80,0.4)');
  glow.addColorStop(1, 'rgba(255,170,80,0)');
  ctx.fillStyle = glow; ctx.fillRect(sunX - 130, sunY - 130, 260, 260);
  ctx.fillStyle = def.sky.sun;
  ctx.beginPath(); ctx.arc(sunX, sunY, night ? 26 : 40, 0, Math.PI * 2); ctx.fill();
  if (night) { // a few stars
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    for (let i = 0; i < 40; i++) {
      const sx = (i * 173 + skyShift * 900) % width;
      const sy = (i * 97) % (height * 0.3);
      ctx.fillRect(sx, sy, 1.6, 1.6);
    }
  }
  // Clouds: two drifting bands.
  ctx.fillStyle = 'rgba(255,255,255,0.13)';
  for (let i = 0; i < 6; i++) {
    const cx = ((i * 260 - race.time * 6 - skyShift * 500) % (width + 320) + width + 320) % (width + 320) - 160;
    const cy = 40 + (i % 3) * 46;
    ctx.beginPath(); ctx.ellipse(cx, cy, 90, 16, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(cx + 50, cy + 8, 60, 12, 0, 0, Math.PI * 2); ctx.fill();
  }

  // --- distant hills / skyline, two parallax layers ---
  const horizon = height * 0.58;
  for (let layer = 0; layer < 2; layer++) {
    ctx.fillStyle = def.hills[layer];
    ctx.beginPath(); ctx.moveTo(0, horizon);
    const off = skyShift * width * (0.25 + layer * 0.35);
    for (let x = 0; x <= width; x += 32) {
      const h = Math.sin((x + off) * 0.008 + layer * 2.1) * (26 + layer * 22)
        + Math.sin((x + off) * 0.021 + layer) * 12;
      ctx.lineTo(x, horizon - h - layer * 8);
    }
    ctx.lineTo(width, horizon); ctx.closePath(); ctx.fill();
  }
  // --- ground ---
  ctx.fillStyle = def.ground.dark; ctx.fillRect(0, horizon, width, height - horizon);

  // --- road segments, far to near, with hill clipping ---
  let maxY = height;
  let xOffset = 0;
  let dxAcc = -(baseSeg.curve * baseT);
  const gantry = { seen: false, x: 0, y: 0, w: 0 };
  const drawables = [];
  for (let n = 0; n < DRAW; n++) {
    const seg = race.track.segments[(baseSeg.index + n) % race.track.segments.length];
    // The segment's position in the camera's unwrapped frame: n segments
    // ahead, whatever the loop index wrapped to.
    const segZ = camZ + n * SEG_LEN;
    const p1 = project({ x: xOffset, y: seg.p1.y, z: segZ }, camX, camY, camZ, width, height);
    const p2 = project({ x: xOffset + seg.curve, y: seg.p2.y, z: segZ + SEG_LEN }, camX, camY, camZ, width, height);
    xOffset += dxAcc;
    dxAcc += seg.curve;
    // Hidden behind a hill crest, or running backwards: skip the segment.
    // The near end may hang below the screen — the canvas clips that.
    if (p2.y >= maxY || p2.y >= p1.y) continue;
    // Clip against the hill crest.
    const y1 = Math.min(p1.y, maxY);
    const y2 = Math.min(p2.y, maxY);
    const fog = Math.pow(n / DRAW, 2) * 0.85;
    const alt = Math.floor(seg.index / RUMBLE) % 2 === 0;
    // Ground strip.
    ctx.fillStyle = alt ? def.ground.light : def.ground.dark;
    ctx.fillRect(0, y2, width, y1 - y2);
    // Road body with rumble edges.
    const r1 = p1.w / 5, r2 = p2.w / 5;
    poly(ctx, p1.x - p1.w - r1, y1, p1.x - p1.w, y1, p2.x - p2.w, y2, p2.x - p2.w - r2, y2, alt ? def.rumble.a : def.rumble.b);
    poly(ctx, p1.x + p1.w + r1, y1, p1.x + p1.w, y1, p2.x + p2.w, y2, p2.x + p2.w + r2, y2, alt ? def.rumble.a : def.rumble.b);
    poly(ctx, p1.x - p1.w, y1, p1.x + p1.w, y1, p2.x + p2.w, y2, p2.x - p2.w, y2, seg.boost ? '#3ec6ff' : alt ? def.road.light : def.road.dark);
    if (seg.boost) {
      ctx.fillStyle = 'rgba(120,220,255,0.85)';
      poly(ctx, p1.x - p1.w * 0.7, y1, p1.x + p1.w * 0.7, y1, p2.x + p2.w * 0.7, y2, p2.x - p2.w * 0.7, y2, 'rgba(120,220,255,0.85)');
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      poly(ctx, p1.x - p1.w * 0.14, y1, p1.x + p1.w * 0.14, y1, p2.x + p2.w * 0.14, y2, p2.x - p2.w * 0.14, y2, 'rgba(255,255,255,0.9)');
    }
    // Lane markers.
    if (alt) {
      const lw1 = Math.max(1, p1.w / 42), lw2 = Math.max(1, p2.w / 42);
      poly(ctx, p1.x - p1.w / 3 - lw1, y1, p1.x - p1.w / 3 + lw1, y1, p2.x - p2.w / 3 + lw2, y2, p2.x - p2.w / 3 - lw2, y2, def.line);
      poly(ctx, p1.x + p1.w / 3 - lw1, y1, p1.x + p1.w / 3 + lw1, y1, p2.x + p2.w / 3 + lw2, y2, p2.x + p2.w / 3 - lw2, y2, def.line);
    }
    // Start / finish checker strip.
    if (seg.start) {
      gantry.seen = true; gantry.x = p1.x; gantry.y = y1; gantry.w = p1.w;
      for (let c = 0; c < 8; c++) {
        const cx1 = p1.x - p1.w + (c * 2 * p1.w) / 8;
        const cx2 = p1.x - p1.w + ((c + 1) * 2 * p1.w) / 8;
        const cy1 = p2.x - p2.w + (c * 2 * p2.w) / 8;
        const cy2 = p2.x - p2.w + ((c + 1) * 2 * p2.w) / 8;
        poly(ctx, cx1, y1, cx2, y1, cy2, y2, cy1, y2, c % 2 ? '#111' : '#f5f5f5');
      }
    }
    // Fog wash over the far road.
    if (fog > 0.02) {
      ctx.fillStyle = night ? `rgba(8,8,20,${fog})` : `rgba(30,16,40,${fog * 0.7})`;
      poly(ctx, p1.x - p1.w - r1, y1, p1.x + p1.w + r1, y1, p2.x + p2.w + r2, y2, p2.x - p2.w - r2, y2, ctx.fillStyle);
    }
    // Props and rivals on this segment, drawn far-to-near later.
    // Segments right at the camera are skipped: a prop there would be
    // enormous and mostly off-screen.
    if (n >= 3) {
      for (const pr of seg.props) {
        const worldH = { cactus: 2600, mesa: 4500, rock: 1600, arch: 3800, pine: 3000, chalet: 4200, tower: 11000, billboard: 4200, lamp: 5200 }[pr.kind] ?? 3000;
        drawables.push({ kind: 'prop', pr, x: p1.x + p1.w * pr.offset * 1.15, y: y1, s: p1.scale * 3.6 * worldH * pr.scale, n });
      }
    }
    maxY = y2;
  }
  // Rivals visible ahead: project each onto the road.
  for (const r of race.rivals) {
    const dz = r.z - camZ;
    if (dz < 300 || dz > DRAW * SEG_LEN) continue;
    const seg = segmentAt(race.track, r.z);
    const t = segmentT(r.z);
    const ry = seg.p1.y + (seg.p2.y - seg.p1.y) * t;
    // Lateral world x of the rival, accounting for road curvature so far.
    let rx = 0; let acc = 0;
    for (let n = 0; n < Math.min(DRAW, Math.floor(dz / SEG_LEN) + 1); n++) {
      const s2 = race.track.segments[(baseSeg.index + n) % race.track.segments.length];
      rx += acc; acc += s2.curve;
    }
    const proj = project({ x: rx + r.x * ROAD_HALF, y: ry, z: r.z }, camX, camY, camZ, width, height);
    if (proj.y > height || proj.y < horizon) continue;
    drawables.push({ kind: 'car', color: r.color, x: proj.x, y: proj.y, w: proj.w * 0.2, n: dz / SEG_LEN, night });
  }
  drawables.sort((a, b) => b.n - a.n);
  for (const d of drawables) {
    if (d.kind === 'prop') drawProp(ctx, d.pr.kind, d.x, d.y, Math.max(0.4, d.s), def, night);
    else drawCar(ctx, d.x, d.y, Math.max(8, d.w), d.color, { night });
  }
  // Start gantry: two posts and a checkered banner over the line.
  if (gantry.seen && gantry.w > 30) {
    const gy = gantry.y - gantry.w * 0.42;
    ctx.fillStyle = '#20202e';
    ctx.fillRect(gantry.x - gantry.w - 14, gy, 14, gantry.w * 0.42 + 8);
    ctx.fillRect(gantry.x + gantry.w, gy, 14, gantry.w * 0.42 + 8);
    for (let c = 0; c < 10; c++) {
      ctx.fillStyle = c % 2 ? '#111' : '#f5f5f5';
      ctx.fillRect(gantry.x - gantry.w + (c * 2 * gantry.w) / 10, gy, (2 * gantry.w) / 10, 22);
    }
    ctx.fillStyle = def.accent;
    ctx.font = `bold ${Math.max(12, gantry.w * 0.09)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText(def.name.toUpperCase(), gantry.x, gy - 10);
  }

  // --- race events become particles ---
  for (const ev of race.events) {
    const px = width / 2 + (ev.x - p.x) * 120 + (Math.random() - 0.5) * 40;
    const py = height - 108;
    if (ev.type === 'dust') spawn('dust', px, py, (Math.random() - 0.5) * 40, -30 - Math.random() * 30, 1.1, 9, 'rgba(210,170,120,0.5)');
    if (ev.type === 'smoke') spawn('smoke', px, py, (Math.random() - 0.5) * 30, -50 - Math.random() * 30, 0.9, 8, 'rgba(230,230,230,0.55)');
    if (ev.type === 'spark') {
      for (let i = 0; i < 10; i++) spawn('spark', px, py - 10, (Math.random() - 0.5) * 260, -80 - Math.random() * 160, 0.5, 2.2, '#ffd23e');
    }
    if (ev.type === 'flame') spawn('flame', px, py + 4, 0, 60, 0.25, 7, 'rgba(120,200,255,0.85)');
    if (ev.type === 'boost') {
      for (let i = 0; i < 14; i++) spawn('spark', px, py, (Math.random() - 0.5) * 200, 40 + Math.random() * 120, 0.6, 2.4, '#7ee6ff');
    }
    if (ev.type === 'confetti') {
      const colors = ['#ffd23e', '#ff5a5a', '#7ec8ff', '#7dff9a', '#ff7ad9'];
      for (let i = 0; i < 160; i++) {
        // Spread over the top half so the burst is visible in the first frame.
        spawn('confetti', Math.random() * width, Math.random() * height * 0.5 - 40, (Math.random() - 0.5) * 60, 60 + Math.random() * 90, 3 + Math.random() * 2, 7 + Math.random() * 6, colors[i % colors.length]);
      }
    }
  }
  race.events.length = 0;

  // --- the player's car, centre-bottom, leaning into the steering ---
  const carW = width * 0.17;
  const carX = width / 2 + steerVis * 26 + shakeX * 0.5;
  const carY = height - 78 + Math.sin(race.time * 31) * speedRatio * 2.4;
  // Skid streaks while drifting.
  if (p.drifting) {
    ctx.strokeStyle = 'rgba(20,20,20,0.5)';
    ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(carX - carW * 0.34, carY + 8); ctx.lineTo(carX - carW * 0.3, carY + 60); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(carX + carW * 0.34, carY + 8); ctx.lineTo(carX + carW * 0.3, carY + 60); ctx.stroke();
  }
  drawCar(ctx, carX, carY, carW, '#ffd23e', { night, brake: false, nitro: p.boost > 0, tilt: steerVis * 0.05 });

  // --- speed streaks at full tilt: faint, short, at the frame's edges ---
  if (speedRatio > 0.72 && race.state === 'racing') {
    ctx.strokeStyle = 'rgba(255,255,255,0.16)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 7; i++) {
      const edge = Math.random() < 0.5 ? Math.random() * width * 0.16 : width - Math.random() * width * 0.16;
      const sy = Math.random() * height * 0.5;
      const len = 18 + speedRatio * 42;
      ctx.beginPath(); ctx.moveTo(edge, sy); ctx.lineTo(edge - len * 0.15, sy + len); ctx.stroke();
    }
  }

  stepParticles(ctx, 1 / 60, width, height, def);

  // Night vignette so the headlights and neon read as night.
  if (night) {
    const vg = ctx.createRadialGradient(width / 2, height / 2, height * 0.35, width / 2, height / 2, height * 0.95);
    vg.addColorStop(0, 'rgba(5,5,15,0)'); vg.addColorStop(1, 'rgba(5,5,15,0.42)');
    ctx.fillStyle = vg; ctx.fillRect(0, 0, width, height);
  }
}
