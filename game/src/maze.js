// Maze generation: a recursive-backtracker maze over a grid of cells, with extra loops
// ("braiding") so a wrong turn is a detour, not a dead trap. Walls are stored per cell as
// bit flags; the same seed always builds the same maze.
import { randInt, shuffle } from './random.js';

export const WALL_N = 1;
export const WALL_E = 2;
export const WALL_S = 4;
export const WALL_W = 8;

const DIRS = [
  { dx: 0, dy: -1, wall: WALL_N, opposite: WALL_S },
  { dx: 1, dy: 0, wall: WALL_E, opposite: WALL_W },
  { dx: 0, dy: 1, wall: WALL_S, opposite: WALL_N },
  { dx: -1, dy: 0, wall: WALL_W, opposite: WALL_E },
];

/** Build a maze of cols x rows cells. Returns { cols, rows, walls, start, exit }. */
export function generateMaze(random, cols, rows) {
  const walls = new Uint8Array(cols * rows).fill(WALL_N | WALL_E | WALL_S | WALL_W);
  const visited = new Uint8Array(cols * rows);
  const at = (x, y) => y * cols + x;

  // Recursive backtracker, iterative so deep mazes never blow the stack.
  const stack = [{ x: 0, y: 0 }];
  visited[0] = 1;
  while (stack.length > 0) {
    const cell = stack[stack.length - 1];
    const neighbours = [];
    for (const d of DIRS) {
      const nx = cell.x + d.dx;
      const ny = cell.y + d.dy;
      if (nx >= 0 && nx < cols && ny >= 0 && ny < rows && !visited[at(nx, ny)]) {
        neighbours.push(d);
      }
    }
    if (neighbours.length === 0) {
      stack.pop();
      continue;
    }
    const d = neighbours[randInt(random, neighbours.length)];
    const nx = cell.x + d.dx;
    const ny = cell.y + d.dy;
    walls[at(cell.x, cell.y)] &= ~d.wall;
    walls[at(nx, ny)] &= ~d.opposite;
    visited[at(nx, ny)] = 1;
    stack.push({ x: nx, y: ny });
  }

  // Braid: knock out some interior walls so loops exist and dead ends are rarer.
  return { cols, rows, walls, start: { x: 0, y: 0 }, exit: { x: cols - 1, y: rows - 1 } };
}

/** Knock out `count` extra interior walls, picked by the seeded random. */
export function braidMaze(random, maze, count) {
  const { cols, rows, walls } = maze;
  const at = (x, y) => y * cols + x;
  const candidates = [];
  for (let y = 0; y < rows; y += 1) {
    for (let x = 0; x < cols; x += 1) {
      if (x + 1 < cols && (walls[at(x, y)] & WALL_E)) candidates.push({ x, y, wall: WALL_E, opposite: WALL_W, nx: x + 1, ny: y });
      if (y + 1 < rows && (walls[at(x, y)] & WALL_S)) candidates.push({ x, y, wall: WALL_S, opposite: WALL_N, nx: x, ny: y + 1 });
    }
  }
  shuffle(random, candidates);
  for (let i = 0; i < Math.min(count, candidates.length); i += 1) {
    const c = candidates[i];
    walls[at(c.x, c.y)] &= ~c.wall;
    walls[at(c.nx, c.ny)] &= ~c.opposite;
  }
}

/** Can you walk from (x, y) in direction d? */
export function canGo(maze, x, y, d) {
  if (x < 0 || x >= maze.cols || y < 0 || y >= maze.rows) return false;
  return (maze.walls[y * maze.cols + x] & d.wall) === 0;
}

export { DIRS };

/**
 * Breadth-first search from (sx, sy). Returns a map from cell index to { dist, prev }
 * so callers can rebuild a shortest path or measure distances. Deterministic.
 */
export function bfs(maze, sx, sy) {
  const { cols, rows } = maze;
  const dist = new Int32Array(cols * rows).fill(-1);
  const prev = new Int32Array(cols * rows).fill(-1);
  const queue = [sy * cols + sx];
  dist[sy * cols + sx] = 0;
  for (let head = 0; head < queue.length; head += 1) {
    const cur = queue[head];
    const cx = cur % cols;
    const cy = Math.floor(cur / cols);
    for (const d of DIRS) {
      if (!canGo(maze, cx, cy, d)) continue;
      const nx = cx + d.dx;
      const ny = cy + d.dy;
      const ni = ny * cols + nx;
      if (dist[ni] !== -1) continue;
      dist[ni] = dist[cur] + 1;
      prev[ni] = cur;
      queue.push(ni);
    }
  }
  return { dist, prev };
}

/** Rebuild the shortest path from the bfs result: list of {x, y} from start to target. */
export function pathFromBfs(bfsResult, cols, tx, ty) {
  const target = ty * cols + tx;
  if (bfsResult.dist[target] === -1) return [];
  const path = [];
  let cur = target;
  while (cur !== -1) {
    path.push({ x: cur % cols, y: Math.floor(cur / cols) });
    cur = bfsResult.prev[cur];
  }
  path.reverse();
  return path;
}

/** All cells at a shortest-path distance of at least `minDist` from the start. */
export function farCells(maze, bfsResult, minDist) {
  const cells = [];
  for (let i = 0; i < bfsResult.dist.length; i += 1) {
    if (bfsResult.dist[i] >= minDist) cells.push({ x: i % maze.cols, y: Math.floor(i / maze.cols), d: bfsResult.dist[i] });
  }
  return cells;
}
