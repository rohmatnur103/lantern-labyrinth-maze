// The game state and its rules: one lantern-keeper, a seeded maze per level, embers that
// feed the lamp, keys that open the Beacon Gate, thorns and wisps that cost light, and a
// lantern burst that shows the way. Everything here runs on fixed steps from a seeded
// random, so the same inputs always replay the same run.
import { BURST, CELL, LAMP, LEVELS, LIGHT, PLAYER, SCORE, WISP } from './config.js';
import { bfs, braidMaze, farCells, generateMaze, pathFromBfs } from './maze.js';
import { randInt, shuffle } from './random.js';

export const EVENT_NONE = 0;
export const EVENT_PICKUP = 1;
export const EVENT_KEY = 2;
export const EVENT_HURT = 4;
export const EVENT_BURST = 8;
export const EVENT_LEVEL = 16;
export const EVENT_WIN = 32;
export const EVENT_OVER = 64;

function cellKey(x, y) {
  return `${x},${y}`;
}

/** Scatter `count` things on cells far enough from the start and not on each other. */
function scatter(random, maze, dist, count, minDist, taken) {
  const spots = farCells(maze, dist, minDist);
  shuffle(random, spots);
  const placed = [];
  for (const spot of spots) {
    if (placed.length >= count) break;
    const key = cellKey(spot.x, spot.y);
    if (taken.has(key)) continue;
    taken.add(key);
    placed.push({ x: spot.x, y: spot.y });
  }
  return placed;
}

export function createWorld(random, baseSeed) {
  const world = {
    random,
    baseSeed,
    levelIndex: 0,
    state: null,
    /** The level's maze, for the renderer and the autopilot. */
    maze: null,
  };

  function buildLevel(levelIndex) {
    const level = LEVELS[levelIndex];
    // A fresh seeded random per level, derived from the run's seed, so each level is
    // fixed for a seed and different levels differ.
    const levelRandom = makeLevelRandom(baseSeed, levelIndex);
    const maze = generateMaze(levelRandom, level.cols, level.rows);
    braidMaze(levelRandom, maze, Math.floor(level.cols * level.rows * level.braid));
    const dist = bfs(maze, maze.start.x, maze.start.y);
    const taken = new Set([cellKey(maze.start.x, maze.start.y), cellKey(maze.exit.x, maze.exit.y)]);
    const minFar = Math.floor(dist.dist[maze.exit.y * maze.cols + maze.exit.x] * 0.45);
    const embers = scatter(levelRandom, maze, dist, level.embers, Math.max(3, minFar / 2), taken)
      .map((c) => ({ ...c, taken: false, bob: levelRandom() * Math.PI * 2 }));
    const keys = scatter(levelRandom, maze, dist, level.keys, Math.max(4, minFar), taken)
      .map((c) => ({ ...c, taken: false }));
    const flasks = scatter(levelRandom, maze, dist, 2, Math.max(3, minFar / 2), taken)
      .map((c) => ({ ...c, taken: false }));
    const thornCells = scatter(levelRandom, maze, dist, level.thorns, 2, taken);
    const thorns = new Map(thornCells.map((c) => [cellKey(c.x, c.y), { ...c, cooldown: 0 }]));
    const wisps = [];
    const wispSpots = scatter(levelRandom, maze, dist, level.wisps, Math.max(4, minFar / 2), taken);
    for (const spot of wispSpots) {
      wisps.push({
        x: spot.x, y: spot.y,
        px: spot.x * CELL + CELL / 2, py: spot.y * CELL + CELL / 2,
        tx: spot.x, ty: spot.y, dir: { x: 0, y: 0 },
        speed: (WISP.speed + WISP.speedPerLevel * levelIndex) * CELL,
      });
    }
    return { level, maze, dist, embers, keys, flasks, thorns, wisps };
  }

  function reset() {
    world.levelIndex = 0;
    const built = buildLevel(0);
    world.maze = built.maze;
    world.state = freshState(built, 0);
    world.built = built;
  }

  function freshState(built, levelIndex) {
    const { level, maze } = built;
    const prev = world.state;
    return {
      levelIndex,
      level,
      lamp: LAMP.start,
      // The run's totals carry across levels; the per-level counts restart.
      elapsed: prev ? prev.elapsed : 0,
      steps: prev ? prev.steps : 0,
      score: prev ? prev.score : 0,
      embersGot: prev ? prev.embersGot : 0,
      keysGot: prev ? prev.keysGot : 0,
      levelEmbers: 0,
      levelKeys: 0,
      embersTotal: built.embers.length,
      keysTotal: built.keys.length,
      bursts: BURST.start,
      burstTimer: 0,
      emberGlowTimer: 0,
      invulnerable: 0,
      hurtFlash: 0,
      gateOpen: false,
      won: false,
      over: false,
      levelDone: false,
      levelDoneTimer: 0,
      winTimer: 0,
      // Player position in maze pixels; starts at the maze entrance.
      px: maze.start.x * CELL + CELL / 2,
      py: maze.start.y * CELL + CELL / 2,
      cx: maze.start.x,
      cy: maze.start.y,
      tx: maze.start.x,
      ty: maze.start.y,
      face: { x: 1, y: 0 },
      moving: false,
      wantDir: { x: 0, y: 0 },
      path: [],
      explored: new Uint8Array(maze.cols * maze.rows),
      litRadius: LIGHT.base,
      message: '',
      messageTimer: 0,
    };
  }

  /** Reveal cells within the lantern's light around the player. */
  function reveal(state) {
    const maze = world.maze;
    const r = Math.ceil(state.litRadius) + 1;
    for (let dy = -r; dy <= r; dy += 1) {
      for (let dx = -r; dx <= r; dx += 1) {
        const x = state.cx + dx;
        const y = state.cy + dy;
        if (x < 0 || x >= maze.cols || y < 0 || y >= maze.rows) continue;
        if (Math.hypot(dx, dy) <= state.litRadius + 0.6) state.explored[y * maze.cols + x] = 1;
      }
    }
    // The exit is always marked once seen: the beacon glows through the hedge.
    state.explored[maze.exit.y * maze.cols + maze.exit.x] = state.explored[maze.exit.y * maze.cols + maze.exit.x];
  }

  function nextLevel() {
    const state = world.state;
    const timeBonus = Math.max(0, Math.floor((LAMP.start - state.elapsed) * SCORE.timeBonusPerSecond / 10));
    state.score += SCORE.level + timeBonus;
    if (world.levelIndex + 1 >= LEVELS.length) {
      state.won = true;
      state.winTimer = 0;
      return EVENT_WIN;
    }
    world.levelIndex += 1;
    const built = buildLevel(world.levelIndex);
    world.maze = built.maze;
    world.built = built;
    // freshState carries the run's totals from the finished level's state.
    world.state = freshState(built, world.levelIndex);
    world.state.message = `Level ${world.levelIndex + 1} — ${LEVELS[world.levelIndex].name}`;
    world.state.messageTimer = 2.5;
    reveal(world.state);
    return EVENT_LEVEL;
  }

  /** Step the world by dt seconds. Returns an event bitmask. */
  function step(dt) {
    const state = world.state;
    if (!state || state.won || state.over) return EVENT_NONE;
    if (state.levelDone) {
      state.levelDoneTimer += dt;
      if (state.levelDoneTimer > 1.2) return nextLevel();
      return EVENT_NONE;
    }
    let events = EVENT_NONE;
    state.elapsed += dt;
    state.lamp -= dt * LAMP.drainPerSecond;
    if (state.lamp <= 0) {
      state.lamp = 0;
      state.over = true;
      return EVENT_OVER;
    }
    if (state.invulnerable > 0) state.invulnerable -= dt;
    if (state.hurtFlash > 0) state.hurtFlash -= dt;
    if (state.messageTimer > 0) state.messageTimer -= dt;
    if (state.burstTimer > 0) state.burstTimer -= dt;
    if (state.emberGlowTimer > 0) state.emberGlowTimer -= dt;
    state.litRadius = LIGHT.base
      + (state.burstTimer > 0 ? LIGHT.burst - LIGHT.base : 0)
      + (state.emberGlowTimer > 0 ? LIGHT.emberBonus : 0);

    movePlayer(state, dt);
    reveal(state);
    events |= collect(state);
    events |= moveWisps(state, dt);
    for (const thorn of world.built.thorns.values()) {
      if (thorn.cooldown > 0) thorn.cooldown -= dt;
    }
    return events;
  }

  /** Advance the player one smooth cell-step toward its target cell. */
  function movePlayer(state, dt) {
    const maze = world.maze;
    const speed = PLAYER.speed * CELL;
    const targetX = state.tx * CELL + CELL / 2;
    const targetY = state.ty * CELL + CELL / 2;
    const dx = targetX - state.px;
    const dy = targetY - state.py;
    const dist = Math.hypot(dx, dy);
    const stepLen = speed * dt;
    state.moving = dist > 0.5;
    if (dist <= stepLen) {
      state.px = targetX;
      state.py = targetY;
      const arrived = state.cx !== state.tx || state.cy !== state.ty;
      state.cx = state.tx;
      state.cy = state.ty;
      if (arrived) {
        state.steps += 1;
        const thorn = world.built.thorns.get(cellKey(state.cx, state.cy));
        if (thorn && thorn.cooldown <= 0 && state.invulnerable <= 0) {
          thorn.cooldown = 3;
          state.lamp = Math.max(0, state.lamp - LAMP.thornCost);
          state.invulnerable = 1.2;
          state.hurtFlash = 0.6;
          state.message = 'Thorns! The lantern gutters…';
          state.messageTimer = 1.6;
        }
      }
      pickNextTarget(state, maze);
    } else {
      state.px += (dx / dist) * stepLen;
      state.py += (dy / dist) * stepLen;
      if (Math.abs(dx) > Math.abs(dy)) state.face = { x: Math.sign(dx), y: 0 };
      else if (Math.abs(dy) > 0.5) state.face = { x: 0, y: Math.sign(dy) };
    }
  }

  /** Choose the player's next target cell: queued path first, then the held direction. */
  function pickNextTarget(state, maze) {
    // A queued click-path wins while it lasts.
    while (state.path.length > 0) {
      const next = state.path[0];
      if (next.x === state.cx && next.y === state.cy) {
        state.path.shift();
        continue;
      }
      const d = directionTo(state, next);
      if (d && canStep(maze, state.cx, state.cy, d)) {
        state.tx = state.cx + d.x;
        state.ty = state.cy + d.y;
        state.path.shift();
        return;
      }
      state.path = [];
      break;
    }
    const want = state.wantDir;
    if ((want.x !== 0 || want.y !== 0) && canStep(maze, state.cx, state.cy, want)) {
      state.tx = state.cx + want.x;
      state.ty = state.cy + want.y;
    }
  }

  function directionTo(state, cell) {
    const dx = cell.x - state.cx;
    const dy = cell.y - state.cy;
    if (dx === 1 && dy === 0) return { x: 1, y: 0 };
    if (dx === -1 && dy === 0) return { x: -1, y: 0 };
    if (dx === 0 && dy === 1) return { x: 0, y: 1 };
    if (dx === 0 && dy === -1) return { x: 0, y: -1 };
    return null;
  }

  function canStep(maze, x, y, d) {
    const walls = maze.walls[y * maze.cols + x];
    if (d.x === 1) return (walls & 2) === 0;
    if (d.x === -1) return (walls & 8) === 0;
    if (d.y === 1) return (walls & 4) === 0;
    if (d.y === -1) return (walls & 1) === 0;
    return false;
  }

  /** Pick up whatever shares the player's cell; open the gate; finish the level. */
  function collect(state) {
    const built = world.built;
    const maze = world.maze;
    let events = EVENT_NONE;
    for (const ember of built.embers) {
      if (!ember.taken && ember.x === state.cx && ember.y === state.cy) {
        ember.taken = true;
        state.embersGot += 1;
        state.levelEmbers += 1;
        state.score += SCORE.ember;
        state.lamp = Math.min(LAMP.start + 30, state.lamp + LAMP.emberAdd);
        state.emberGlowTimer = LIGHT.emberBonusSeconds;
        events |= EVENT_PICKUP;
      }
    }
    for (const key of built.keys) {
      if (!key.taken && key.x === state.cx && key.y === state.cy) {
        key.taken = true;
        state.keysGot += 1;
        state.levelKeys += 1;
        state.score += SCORE.key;
        events |= EVENT_KEY;
        if (state.levelKeys >= state.keysTotal) {
          state.gateOpen = true;
          state.message = 'The Beacon Gate is open — run for the light!';
          state.messageTimer = 2.5;
        } else {
          state.message = `Key ${state.levelKeys} of ${state.keysTotal} — ${state.keysTotal - state.levelKeys} more to open the gate`;
          state.messageTimer = 1.8;
        }
      }
    }
    for (const flask of built.flasks) {
      if (!flask.taken && flask.x === state.cx && flask.y === state.cy) {
        flask.taken = true;
        state.bursts += BURST.flaskAdd;
        state.score += SCORE.ember;
        events |= EVENT_PICKUP;
        state.message = 'Lamp oil! +1 lantern burst';
        state.messageTimer = 1.6;
      }
    }
    if (state.cx === maze.exit.x && state.cy === maze.exit.y && state.gateOpen && !state.levelDone) {
      state.levelDone = true;
      state.levelDoneTimer = 0;
      events |= EVENT_LEVEL;
    }
    return events;
  }

  /** Drift each wisp to a neighbouring cell; a touch costs lamp light. */
  function moveWisps(state, dt) {
    let events = EVENT_NONE;
    for (const wisp of world.built.wisps) {
      const targetX = wisp.tx * CELL + CELL / 2;
      const targetY = wisp.ty * CELL + CELL / 2;
      const dx = targetX - wisp.px;
      const dy = targetY - wisp.py;
      const dist = Math.hypot(dx, dy);
      const stepLen = wisp.speed * dt;
      if (dist <= stepLen) {
        wisp.px = targetX;
        wisp.py = targetY;
        wisp.x = wisp.tx;
        wisp.y = wisp.ty;
        const options = [];
        const maze = world.maze;
        const dirs = [{ x: 1, y: 0 }, { x: -1, y: 0 }, { x: 0, y: 1 }, { x: 0, y: -1 }];
        for (const d of dirs) {
          if (canStep(maze, wisp.x, wisp.y, d)) options.push(d);
        }
        if (options.length > 0) {
          const d = options[randInt(world.random, options.length)];
          wisp.tx = wisp.x + d.x;
          wisp.ty = wisp.y + d.y;
          wisp.dir = d;
        }
      } else {
        wisp.px += (dx / dist) * stepLen;
        wisp.py += (dy / dist) * stepLen;
      }
      if (wisp.x === state.cx && wisp.y === state.cy && state.invulnerable <= 0) {
        state.lamp = Math.max(0, state.lamp - LAMP.wispCost);
        state.invulnerable = 1.5;
        state.hurtFlash = 0.6;
        state.message = 'A wisp snuffs at your flame!';
        state.messageTimer = 1.6;
        events |= EVENT_HURT;
        if (state.lamp <= 0) {
          state.over = true;
          events |= EVENT_OVER;
        }
      }
    }
    return events;
  }

  /** Spend a burst: a wide flash of light that reveals the maze around you. */
  function burst(state) {
    if (!state || state.bursts <= 0 || state.won || state.over) return EVENT_NONE;
    state.bursts -= 1;
    state.burstTimer = LIGHT.burstSeconds;
    state.litRadius = LIGHT.burst;
    reveal(state);
    return EVENT_BURST;
  }

  /** Shortest path from the player to a cell, as a list of cells to walk. */
  function pathTo(tx, ty) {
    const state = world.state;
    const result = bfs(world.maze, state.cx, state.cy);
    return pathFromBfs(result, world.maze.cols, tx, ty);
  }

  return { reset, step, burst, pathTo, get state() { return world.state; }, get maze() { return world.maze; }, get built() { return world.built; }, get levelIndex() { return world.levelIndex; } };
}

/** A level's random stream: seeded from the run seed plus the level, via mulberry32. */
function makeLevelRandom(baseSeed, levelIndex) {
  let a = (baseSeed ^ Math.imul(levelIndex + 1, 0x9e3779b9)) | 0;
  return function random() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
