// Keyboard + mouse for Mothwing.
// Arrows / WASD fly her, W/S or Shift/Ctrl work the throttle,
// the mouse steers while held (or always, gently, when moved),
// SPACE drops a parcel, P pauses, R restarts, M mutes.

import { clamp } from './config.js';

export function createInput(canvas) {
  const keys = new Set();
  const pressed = new Set();   // edge-triggered, cleared each frame
  const mouse = { x: 0.5, y: 0.5, down: false, active: false };

  window.addEventListener('keydown', (e) => {
    const k = e.key.toLowerCase();
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
    if (!keys.has(k)) pressed.add(k);
    keys.add(k);
  });
  window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
  window.addEventListener('blur', () => { keys.clear(); mouse.down = false; });

  canvas.addEventListener('mousemove', (e) => {
    const r = canvas.getBoundingClientRect();
    mouse.x = clamp((e.clientX - r.left) / r.width, 0, 1);
    mouse.y = clamp((e.clientY - r.top) / r.height, 0, 1);
    mouse.active = true;
  });
  canvas.addEventListener('mousedown', () => { mouse.down = true; pressed.add('mouse'); });
  window.addEventListener('mouseup', () => { mouse.down = false; });

  return {
    mouse,
    wasPressed: (k) => pressed.has(k),
    endFrame: () => pressed.clear(),
    // Smoothed control axes for the flight model.
    axes() {
      let pitch = 0, roll = 0, throttleDelta = 0;
      if (keys.has('arrowup')) pitch += 1;
      if (keys.has('arrowdown')) pitch -= 1;
      if (keys.has('arrowleft') || keys.has('a')) roll -= 1;
      if (keys.has('arrowright') || keys.has('d')) roll += 1;
      if (keys.has('w') || keys.has('shift')) throttleDelta += 1;
      if (keys.has('s') || keys.has('control')) throttleDelta -= 1;
      // Mouse steering: hold the button and point where she should go.
      if (mouse.down && mouse.active) {
        roll += clamp((mouse.x - 0.5) * 2.6, -1, 1);
        pitch += clamp((0.52 - mouse.y) * 2.6, -1, 1);
      }
      return {
        pitch: clamp(pitch, -1, 1),
        roll: clamp(roll, -1, 1),
        throttleDelta: clamp(throttleDelta, -1, 1),
      };
    },
  };
}
