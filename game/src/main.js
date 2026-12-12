// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), and the renderer paints what is
// there. The game moves between five screens: title, play, paused, game over and win.
//
// ?seed=N fixes the maze layout. ?shot=start|play|keys|end (with &seed=N) stages that
// scene instead of running the loop, paints it twice and sets window.__shotReady for a
// screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_BURST, EVENT_HURT, EVENT_KEY, EVENT_LEVEL, EVENT_OVER, EVENT_PICKUP, EVENT_WIN } from './world.js';
import { ACTION_BURST, ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, ACTION_RESTART, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed), seed);
const renderer = createRenderer(canvas);
const audio = createAudio();
world.reset();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function announce(text) {
  status.textContent = text;
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world, scene.screen, scene.best, performance.now());
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas, {
    onDirection(dir) {
      if (screen !== SCREEN_PLAY) return;
      const state = world.state;
      state.wantDir = dir;
      // A fresh key press cancels a click-path: the player takes over.
      if (dir.x !== 0 || dir.y !== 0) state.path = [];
    },
    onAction(action) {
      audio.unlock();
      if (action === ACTION_MUTE) {
        audio.toggleMute();
        return;
      }
      if (action === ACTION_BURST && screen === SCREEN_PLAY) {
        const events = world.burst(world.state);
        if (events & EVENT_BURST) audio.burst();
        return;
      }
      if (action === ACTION_PAUSE) {
        if (screen === SCREEN_PLAY) screen = SCREEN_PAUSED;
        else if (screen === SCREEN_PAUSED) screen = SCREEN_PLAY;
        return;
      }
      if (action === ACTION_RESTART) {
        restart();
        return;
      }
      if (action === ACTION_CONFIRM) {
        if (screen === SCREEN_TITLE) screen = SCREEN_PLAY;
        else if (screen === SCREEN_OVER || screen === SCREEN_WIN) restart();
        else if (screen === SCREEN_PAUSED) screen = SCREEN_PLAY;
      }
    },
    onClick(x, y) {
      audio.unlock();
      if (screen === SCREEN_TITLE) {
        screen = SCREEN_PLAY;
        return;
      }
      if (screen === SCREEN_OVER || screen === SCREEN_WIN) {
        restart();
        return;
      }
      if (screen === SCREEN_PAUSED) {
        screen = SCREEN_PLAY;
        return;
      }
      if (screen !== SCREEN_PLAY) return;
      const cell = renderer.cellAt(world, x, y);
      if (!cell) return;
      const state = world.state;
      // Only walk where the lantern has already been: the map you have earned.
      if (state.explored[cell.y * world.maze.cols + cell.x] !== 1) return;
      if (cell.x === state.cx && cell.y === state.cy) return;
      const path = world.pathTo(cell.x, cell.y);
      if (path.length > 1) state.path = path.slice(1);
    },
  });

  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();

  function restart() {
    world.reset();
    best = Math.max(best, world.state.score);
    screen = SCREEN_PLAY;
    announce('A fresh maze. The lantern is lit.');
  }

  function handleEvents(events) {
    if (events & EVENT_PICKUP) audio.pickup();
    if (events & EVENT_KEY) audio.key();
    if (events & EVENT_HURT) audio.hurt();
    if (events & EVENT_LEVEL) audio.level();
    if (events & EVENT_WIN) {
      audio.win();
      screen = SCREEN_WIN;
      best = Math.max(best, world.state.score);
      saveBest(best);
      announce(`The beacon burns again! Score ${world.state.score}.`);
    }
    if (events & EVENT_OVER) {
      audio.over();
      screen = SCREEN_OVER;
      best = Math.max(best, world.state.score);
      saveBest(best);
      announce('The lamp goes out. Press R to try again.');
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    const elapsed = Math.min(MAX_FRAME, (now - last) / 1000);
    last = now;
    if (screen === SCREEN_PLAY) {
      accumulator += elapsed;
      while (accumulator >= STEP) {
        accumulator -= STEP;
        handleEvents(world.step(STEP));
        const state = world.state;
        if (state.won) screen = SCREEN_WIN;
        else if (state.over) screen = SCREEN_OVER;
        if (screen !== SCREEN_PLAY) break;
      }
    }
    renderer.draw(world, screen, best, now);
  }

  announce('Lantern Labyrinth. Press Enter or click to begin.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
