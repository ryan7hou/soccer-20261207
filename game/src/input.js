// Keyboard and mouse, read as a held set plus one-shot actions. The game loop asks for
// the movement direction every step and takes the queued actions once per frame, so a
// tap is never lost between frames.

import { FIELD } from './config.js';

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_SHOOT = 4;
export const ACTION_PASS = 8;
export const ACTION_SWITCH = 16;
export const ACTION_MUTE = 32;

const KEYMAP = {
  ArrowUp: 'up', KeyW: 'up',
  ArrowDown: 'down', KeyS: 'down',
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
  ShiftLeft: 'sprint', ShiftRight: 'sprint',
};

export function createInput(canvas) {
  const held = new Set();
  let queued = 0;
  let mouse = { x: FIELD.width / 2, y: FIELD.height / 2, clicked: false, clickX: 0, clickY: 0 };

  function toLogical(event) {
    const rect = canvas.getBoundingClientRect();
    const scale = Math.min(rect.width / FIELD.width, rect.height / FIELD.height);
    const ox = (rect.width - FIELD.width * scale) / 2;
    const oy = (rect.height - FIELD.height * scale) / 2;
    return {
      x: (event.clientX - rect.left - ox) / scale,
      y: (event.clientY - rect.top - oy) / scale,
    };
  }

  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    const mapped = KEYMAP[event.code];
    if (mapped) {
      held.add(mapped);
      event.preventDefault();
      return;
    }
    if (event.code === 'Space') { queued |= ACTION_CONFIRM | ACTION_SHOOT; event.preventDefault(); }
    else if (event.code === 'KeyX' || event.code === 'KeyK') { queued |= ACTION_PASS; }
    else if (event.code === 'KeyP' || event.code === 'Escape') { queued |= ACTION_PAUSE; }
    else if (event.code === 'KeyC') { queued |= ACTION_SWITCH; }
    else if (event.code === 'KeyM') { queued |= ACTION_MUTE; }
  });
  window.addEventListener('keyup', (event) => {
    const mapped = KEYMAP[event.code];
    if (mapped) held.delete(mapped);
  });
  canvas.addEventListener('mousemove', (event) => {
    const point = toLogical(event);
    mouse.x = point.x;
    mouse.y = point.y;
  });
  canvas.addEventListener('mousedown', (event) => {
    const point = toLogical(event);
    mouse.clicked = true;
    mouse.clickX = point.x;
    mouse.clickY = point.y;
    queued |= ACTION_CONFIRM;
  });
  // Losing the window drops held keys rather than leaving the player running.
  window.addEventListener('blur', () => held.clear());

  /** The movement direction this frame, as a unit-ish {mx, my}. */
  function direction() {
    const mx = (held.has('right') ? 1 : 0) - (held.has('left') ? 1 : 0);
    const my = (held.has('down') ? 1 : 0) - (held.has('up') ? 1 : 0);
    return { mx, my, sprint: held.has('sprint') };
  }

  /** The actions queued since the last call, then cleared. */
  function takeActions() {
    const actions = queued;
    queued = 0;
    return actions;
  }

  /** The mouse position in pitch coordinates, and whether it was just clicked. */
  function takeMouse() {
    const result = { x: mouse.x, y: mouse.y, clicked: mouse.clicked, clickX: mouse.clickX, clickY: mouse.clickY };
    mouse.clicked = false;
    return result;
  }

  return { direction, takeActions, takeMouse };
}
