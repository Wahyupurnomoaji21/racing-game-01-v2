// Ember Ridge GP — the controls: keyboard driving, mouse steering and
// mouse clicks on the menus. One shared state object; the loop reads it,
// the menus read the clicks. All coordinates are logical 1280x720.

/** The live input state. */
export function createInput() {
  return {
    up: false, down: false, left: false, right: false,
    nitro: false, drift: false,
    // Mouse steering: -1..1 from the pointer's distance to screen centre,
    // or null when the mouse has not steered recently.
    steer: null,
    mouseThrottle: false,
    mouseBrake: false,
    mouseX: 0,
    mouseY: 0,
    mouseDown: false,
    // The last click in logical coordinates, consumed by the screens.
    click: null,
    // One-shot actions, set on keydown and cleared by the loop.
    pressed: {},
  };
}

const KEYMAP = {
  ArrowUp: 'up', KeyW: 'up',
  ArrowDown: 'down', KeyS: 'down',
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
  ShiftLeft: 'nitro', ShiftRight: 'nitro',
  Space: 'drift',
};

/** Wire the keyboard and mouse to `input`, on the canvas's window. */
export function bindInput(input, canvas, onFirstGesture) {
  let gestured = false;
  const gesture = () => {
    if (!gestured) { gestured = true; onFirstGesture(); }
  };
  window.addEventListener('keydown', (e) => {
    gesture();
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    const key = KEYMAP[e.code];
    if (key) input[key] = true;
    if (['KeyP', 'KeyR', 'KeyT', 'KeyM', 'Enter', 'Escape'].includes(e.code) && !e.repeat) {
      input.pressed[e.code] = true;
    }
  });
  window.addEventListener('keyup', (e) => {
    const key = KEYMAP[e.code];
    if (key) input[key] = false;
  });
  window.addEventListener('blur', () => {
    input.up = input.down = input.left = input.right = false;
    input.nitro = input.drift = false;
    input.mouseThrottle = input.mouseBrake = false;
  });

  const toLogical = (e) => {
    const r = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - r.left) / r.width) * 1280,
      y: ((e.clientY - r.top) / r.height) * 720,
    };
  };
  canvas.addEventListener('mousemove', (e) => {
    const p = toLogical(e);
    input.mouseX = p.x; input.mouseY = p.y;
    // Steering follows the pointer: centre is straight, edges are full lock.
    const rel = (p.x - 640) / 640;
    input.steer = Math.abs(rel) < 0.06 ? 0 : Math.max(-1, Math.min(1, rel * 1.4));
  });
  canvas.addEventListener('mousedown', (e) => {
    gesture();
    const p = toLogical(e);
    input.mouseX = p.x; input.mouseY = p.y;
    input.mouseDown = true;
    input.click = { x: p.x, y: p.y };
    if (e.button === 0) input.mouseThrottle = true;
    if (e.button === 2) input.mouseBrake = true;
  });
  window.addEventListener('mouseup', (e) => {
    input.mouseDown = false;
    if (e.button === 0) input.mouseThrottle = false;
    if (e.button === 2) input.mouseBrake = false;
  });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
}

/** True when the keyboard is steering right now (it beats the mouse). */
export function keyboardSteering(input) {
  return input.left || input.right;
}

/** Find the region a click landed in, or null. */
export function hitRegion(regions, click) {
  if (!click || !regions) return null;
  for (const r of regions) {
    if (click.x >= r.x && click.x <= r.x + r.w && click.y >= r.y && click.y <= r.y + r.h) return r;
  }
  return null;
}
