// The screenshot scenes behind ?shot=start|play|keys|end. Each one plays the real rules
// forward from a fresh world for a fixed number of steps, steered by a simple autopilot
// (shortest path to the nearest key, then to the Beacon Gate, picking up embers on the
// way), so each frame is what real play looks like and the same seed always gives the
// same frame.
import { STEP } from './config.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './render.js';

const START_SECONDS = 6;
const PLAY_SECONDS = 8;
const KEYS_LIMIT_SECONDS = 300;
const END_LIMIT_SECONDS = 900;

/** Steer the player: if idle, queue the shortest path to the current objective. */
function autopilot(world) {
  const state = world.state;
  if (!state || state.won || state.over || state.levelDone) return;
  if (state.cx !== state.tx || state.cy !== state.ty || state.path.length > 0) return;
  const built = world.built;
  const maze = world.maze;
  // Nearest uncollected key first; then the Beacon Gate.
  let target = null;
  let bestDist = Infinity;
  const consider = (x, y) => {
    const path = world.pathTo(x, y);
    if (path.length > 1 && path.length - 1 < bestDist) {
      bestDist = path.length - 1;
      target = path;
    }
  };
  for (const key of built.keys) {
    if (!key.taken) consider(key.x, key.y);
  }
  if (target === null) {
    // No keys left: walk to the gate. If it is not open yet, this never happens.
    consider(maze.exit.x, maze.exit.y);
  }
  if (target !== null) state.path = target.slice(1);
}

/** Run the world forward for `seconds`, steering with the autopilot. */
function simulate(world, seconds) {
  const steps = Math.floor(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    autopilot(world);
    world.step(STEP);
    if (world.state.won || world.state.over) break;
  }
}

/**
 * Set `world` to the named scene and return the screen to draw over it and the best
 * score to show. Scenes: start (title over the fresh maze), play (mid-level, fog and
 * minimap half filled), keys (all keys found, Beacon Gate open), end (the beacon lit).
 */
export function stageShot(name, world) {
  world.reset();
  if (name !== 'play' && name !== 'keys' && name !== 'end') {
    simulate(world, START_SECONDS);
    return { screen: SCREEN_TITLE, best: 0 };
  }
  if (name === 'play') {
    simulate(world, PLAY_SECONDS);
    return { screen: world.state.over ? SCREEN_OVER : SCREEN_PLAY, best: world.state.score };
  }
  if (name === 'keys') {
    // Play until every key of level 1 is found, then stop one cell short of the gate
    // so the open beacon shows in the frame.
    const limit = Math.floor(KEYS_LIMIT_SECONDS / STEP);
    for (let i = 0; i < limit; i += 1) {
      autopilot(world);
      world.step(STEP);
      const state = world.state;
      if (state.over || state.won) break;
      if (state.gateOpen && !state.levelDone) {
        const d = Math.abs(state.cx - world.maze.exit.x) + Math.abs(state.cy - world.maze.exit.y);
        if (d <= 2) break;
      }
      if (state.levelDone) break;
    }
    return { screen: SCREEN_PLAY, best: world.state.score };
  }
  // end: play all three levels to the win.
  simulate(world, END_LIMIT_SECONDS);
  return {
    screen: world.state.won ? SCREEN_WIN : world.state.over ? SCREEN_OVER : SCREEN_PLAY,
    best: world.state.score,
  };
}
