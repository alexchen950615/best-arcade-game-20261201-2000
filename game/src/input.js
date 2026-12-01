// Keyboard and mouse, read every frame. Movement is WASD or arrows; the ship aims at the
// mouse and fires while the button (or Space) is held. Actions are edge-triggered: takeActions
// returns what was pressed since the last call, then clears it.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_RESTART = 4;
export const ACTION_MUTE = 8;

const KEYMAP = {
  KeyW: 'up',
  ArrowUp: 'up',
  KeyS: 'down',
  ArrowDown: 'down',
  KeyA: 'left',
  ArrowLeft: 'left',
  KeyD: 'right',
  ArrowRight: 'right',
};

export function createInput(canvas, toLogical) {
  const held = { up: false, down: false, left: false, right: false };
  let firing = false;
  let spaceHeld = false;
  let mouse = { x: 640, y: 360 };
  let mouseSeen = false;
  let actions = 0;

  function onKeyDown(event) {
    const direction = KEYMAP[event.code];
    if (direction) {
      held[direction] = true;
      event.preventDefault();
      return;
    }
    if (event.repeat) return;
    if (event.code === 'Space' || event.code === 'Enter') {
      spaceHeld = true;
      actions |= ACTION_CONFIRM;
      event.preventDefault();
    } else if (event.code === 'KeyP' || event.code === 'Escape') {
      actions |= ACTION_PAUSE;
    } else if (event.code === 'KeyR') {
      actions |= ACTION_RESTART;
    } else if (event.code === 'KeyM') {
      actions |= ACTION_MUTE;
    }
  }

  function onKeyUp(event) {
    const direction = KEYMAP[event.code];
    if (direction) held[direction] = false;
    if (event.code === 'Space' || event.code === 'Enter') spaceHeld = false;
  }

  function onMouseMove(event) {
    mouse = toLogical(event.clientX, event.clientY);
    mouseSeen = true;
  }

  function onMouseDown(event) {
    if (event.button !== 0) return;
    firing = true;
    mouse = toLogical(event.clientX, event.clientY);
    mouseSeen = true;
    actions |= ACTION_CONFIRM;
  }

  function onMouseUp(event) {
    if (event.button === 0) firing = false;
  }

  function onBlur() {
    held.up = held.down = held.left = held.right = false;
    firing = false;
    spaceHeld = false;
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);
  canvas.addEventListener('mousemove', onMouseMove);
  canvas.addEventListener('mousedown', onMouseDown);
  window.addEventListener('mouseup', onMouseUp);
  // Touch: drag to move, the ship auto-fires at the nearest enemy while touching.
  canvas.addEventListener(
    'touchstart',
    (event) => {
      const touch = event.touches[0];
      mouse = toLogical(touch.clientX, touch.clientY);
      mouseSeen = true;
      firing = true;
      actions |= ACTION_CONFIRM;
      event.preventDefault();
    },
    { passive: false },
  );
  canvas.addEventListener(
    'touchmove',
    (event) => {
      const touch = event.touches[0];
      mouse = toLogical(touch.clientX, touch.clientY);
      event.preventDefault();
    },
    { passive: false },
  );
  canvas.addEventListener('touchend', () => {
    firing = false;
  });

  return {
    /** Normalised movement vector, -1..1 on each axis. */
    moveVector() {
      const x = (held.right ? 1 : 0) - (held.left ? 1 : 0);
      const y = (held.down ? 1 : 0) - (held.up ? 1 : 0);
      if (x === 0 || y === 0) return { x, y };
      const scale = Math.SQRT1_2;
      return { x: x * scale, y: y * scale };
    },
    aim() {
      return { x: mouse.x, y: mouse.y, seen: mouseSeen };
    },
    isFiring() {
      return firing || spaceHeld;
    },
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
