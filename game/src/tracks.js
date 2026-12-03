// Ember Ridge GP — the three circuits: layout, palette, weather and props.
// A track is a list of sections; each section is [segments, curve, hill].
// curve bends the road (positive = right), hill lifts it (positive = up).
// The builder turns sections into road segments with world coordinates,
// roadside props, boost pads on the straights and a checkered start line.

export const SEG_LEN = 200;
export const ROAD_HALF = 2200;
export const RUMBLE = 3;

/** Deterministic random in [0,1) from an integer seed. */
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const easeIn = (a, b, t) => a + (b - a) * t * t;
const easeInOut = (a, b, t) => a + (b - a) * (-Math.cos(t * Math.PI) / 2 + 0.5);

/**
 * A prop placed beside the road: kind, lateral offset in road-widths
 * (negative = left), and a size scale. Props are drawn by the renderer.
 */
function prop(kind, offset, scale) {
  return { kind, offset, scale };
}

export const TRACKS = [
  {
    name: 'Ember Dunes',
    tag: 'Desert sunset · long sweepers',
    weather: 'dust',
    sky: { top: '#2b1a4e', mid: '#b83a4b', low: '#ff7a3c', sun: '#ffd76a' },
    hills: ['#7a2d4d', '#54204a'],
    ground: { light: '#c96b3a', dark: '#bd5f33' },
    road: { light: '#5a5a66', dark: '#54545f' },
    line: '#f5f0e6',
    rumble: { a: '#e8e2d2', b: '#c22a2a' },
    accent: '#ffb03a',
    props: ['cactus', 'mesa', 'rock', 'arch'],
    sections: [
      [54, 0, 0], [40, 2, 12], [36, 0, -6], [44, -3, 0], [34, 0, 18],
      [40, 4, -10], [52, 0, 0], [36, -2, 8], [42, 3, -14], [46, 0, -10],
      [40, -4, 0], [50, 0, -8], [34, 2, 10], [44, 0, 0],
    ],
  },
  {
    name: 'Frostpine Pass',
    tag: 'Alpine dusk · snow, tight hairpins',
    weather: 'snow',
    sky: { top: '#101a33', mid: '#4a4a7d', low: '#c98a8a', sun: '#ffe9c9' },
    hills: ['#2c2f55', '#1d2340'],
    ground: { light: '#dfe6f2', dark: '#d2dcee' },
    road: { light: '#4c4f5e', dark: '#474a57' },
    line: '#eef2ff',
    rumble: { a: '#f2f2f2', b: '#2456c2' },
    accent: '#7ec8ff',
    props: ['pine', 'chalet', 'rock', 'pine'],
    sections: [
      [40, 0, 10], [30, 3, 16], [26, 0, -12], [32, -4, 6], [24, 0, -24],
      [34, 5, -8], [28, 0, 0], [26, -3, 14], [32, 2, -16], [24, 0, 8],
      [34, -5, 0], [40, 0, -6], [26, 4, 12], [36, 0, 0],
    ],
  },
  {
    name: 'Neon Harbor',
    tag: 'Night city · rain, glowing streets',
    weather: 'rain',
    sky: { top: '#05060f', mid: '#141232', low: '#3d1a5e', sun: '#e8f6ff' },
    hills: ['#0d0d24', '#090918'],
    ground: { light: '#1c1c30', dark: '#181828' },
    road: { light: '#3a3a4d', dark: '#353548' },
    line: '#ffe9a8',
    rumble: { a: '#f2f2f2', b: '#ff2e88' },
    accent: '#ff4fd8',
    props: ['tower', 'billboard', 'lamp', 'tower'],
    sections: [
      [46, 0, 0], [34, -2, 8], [32, 0, -4], [40, 3, 0], [28, 0, 2],
      [36, -4, -8], [44, 0, 0], [32, 2, 6], [36, -3, -10], [42, 0, 4],
      [32, 4, 0], [46, 0, -6], [28, -2, 8], [40, 0, 0],
    ],
  },
];

/**
 * Build the segment list for track `index`. Returns the segments, the total
 * length, and the start/finish segment. Props and boost pads are seeded so
 * every run of the same track looks the same.
 */
export function buildTrack(index) {
  const def = TRACKS[index % TRACKS.length];
  const rand = rng(1000 + index * 77);
  const segments = [];
  let y = 0;
  let z = 0;
  for (const [count, curve, hill] of def.sections) {
    const startY = y;
    for (let n = 0; n < count; n++) {
      const t = count === 1 ? 1 : n / (count - 1);
      const y0 = easeInOut(startY, startY + hill * SEG_LEN, t);
      const y1 = easeInOut(startY, startY + hill * SEG_LEN, Math.min(1, t + 1 / count));
      const seg = {
        index: segments.length,
        curve,
        p1: { x: 0, y: y0, z },
        p2: { x: 0, y: y1, z: z + SEG_LEN },
        props: [],
        boost: false,
        start: segments.length === 0,
      };
      segments.push(seg);
      z += SEG_LEN;
    }
    y = startY + hill * SEG_LEN;
  }
  // Close the loop: the last segment's height eases back to the start's.
  const first = segments[0];
  const last = segments[segments.length - 1];
  last.p2.y = first.p1.y;

  // Boost pads: one short glowing strip in the middle of each long
  // straight, never in a corner and never near the start line.
  let straight = 0;
  for (let i = 12; i < segments.length - 12; i++) {
    if (segments[i].curve === 0) straight += 1;
    else straight = 0;
    if (straight === 24) {
      segments[i].boost = true;
      segments[i + 1].boost = true;
      straight = -40; // one pad per straight, however long it is
    }
  }
  // Roadside props: denser near the road, sparser far out; nothing on the
  // start straight so the grid shot stays clean. The big kinds (mesa, arch,
  // tower) stand far off the road and rarely, or they would swallow the sky.
  const BIG = new Set(['mesa', 'arch', 'tower', 'billboard']);
  for (let i = 12; i < segments.length; i++) {
    const s = segments[i];
    const roll = rand();
    if (roll < 0.42) {
      const side = rand() < 0.5 ? -1 : 1;
      const kind = def.props[Math.floor(rand() * def.props.length)];
      if (BIG.has(kind) && rand() < 0.6) continue;
      const offset = BIG.has(kind) ? side * (2.7 + rand() * 2.2) : side * (1.35 + rand() * 2.6);
      s.props.push(prop(kind, offset, 0.7 + rand() * 0.9));
    }
    if (roll > 0.93) {
      const side = rand() < 0.5 ? -1 : 1;
      s.props.push(prop(def.props[0], side * (1.3 + rand() * 0.5), 0.8 + rand() * 0.5));
    }
  }
  return { def, segments, length: segments.length * SEG_LEN, index };
}

/** The segment `distance` ahead of the camera, wrapping around the loop. */
export function segmentAt(track, z) {
  const n = track.segments.length;
  const i = Math.floor(z / SEG_LEN) % n;
  return track.segments[(i + n) % n];
}

/** Fraction of the way through the segment `z` sits in. */
export function segmentT(z) {
  return (z % SEG_LEN) / SEG_LEN;
}
