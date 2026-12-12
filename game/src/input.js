// Keyboard and mouse input. Arrows/WASD steer, E spends a lantern burst, P pauses,
// R restarts, M mutes. Clicking a lit, explored cell walks there along the shortest
// path; clicking a HUD button does that button's job.
export const ACTION_CONFIRM = 'confirm';
export const ACTION_PAUSE = 'pause';
export const ACTION_RESTART = 'restart';
export const ACTION_BURST = 'burst';
export const ACTION_MUTE = 'mute';

const KEY_DIRS = {
  ArrowUp: { x: 0, y: -1 },
  ArrowDown: { x: 0, y: 1 },
  ArrowLeft: { x: -1, y: 0 },
  ArrowRight: { x: 1, y: 0 },
  KeyW: { x: 0, y: -1 },
  KeyS: { x: 0, y: 1 },
  KeyA: { x: -1, y: 0 },
  KeyD: { x: 1, y: 0 },
};

export function createInput(canvas, hooks) {
  const held = new Set();
  let lastDir = { x: 0, y: 0 };

  function dirFromHeld() {
    // The most recently pressed direction wins; opposite keys cancel.
    for (let i = held.size - 1; i >= 0; i -= 1) {
      const code = [...held][i];
      if (KEY_DIRS[code]) return KEY_DIRS[code];
    }
    return { x: 0, y: 0 };
  }

  function onKeyDown(event) {
    if (event.repeat) return;
    if (KEY_DIRS[event.code]) {
      held.add(event.code);
      lastDir = dirFromHeld();
      hooks.onDirection(lastDir);
      event.preventDefault();
      return;
    }
    if (event.code === 'KeyE') hooks.onAction(ACTION_BURST);
    else if (event.code === 'KeyP' || event.code === 'Escape') hooks.onAction(ACTION_PAUSE);
    else if (event.code === 'KeyR') hooks.onAction(ACTION_RESTART);
    else if (event.code === 'KeyM') hooks.onAction(ACTION_MUTE);
    else if (event.code === 'Enter' || event.code === 'Space') hooks.onAction(ACTION_CONFIRM);
  }

  function onKeyUp(event) {
    if (KEY_DIRS[event.code]) {
      held.delete(event.code);
      lastDir = dirFromHeld();
      hooks.onDirection(lastDir);
    }
  }

  function onClick(event) {
    const rect = canvas.getBoundingClientRect();
    const x = (event.clientX - rect.left) * (canvas.width / rect.width);
    const y = (event.clientY - rect.top) * (canvas.height / rect.height);
    hooks.onClick(x, y);
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('click', onClick);

  return {
    get direction() {
      return lastDir;
    },
    destroy() {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      canvas.removeEventListener('click', onClick);
    },
  };
}
