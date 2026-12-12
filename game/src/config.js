// Every tuning number and colour in one place. The playfield is a fixed 1280x720 logical
// area; the renderer scales it to the window, so no rule below depends on screen size.
// "Lantern Labyrinth": Pip the lantern-keeper crosses the Thornhedge Maze to relight the
// Beacon. The lantern's light is the timer: it gutters out unless embers feed it.
export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** Pixels per maze cell on the main view. */
export const CELL = 46;

/** How far the lantern lights, in cells (radius). Embers and bursts widen it briefly. */
export const LIGHT = { base: 4.0, emberBonus: 0.6, emberBonusSeconds: 4, burst: 8, burstSeconds: 3 };

/** The lantern's light, in seconds of burn, per level. Embers add burn time. */
export const LAMP = { start: 95, emberAdd: 7, thornCost: 6, wispCost: 10, drainPerSecond: 1 };

/** Player movement: cells per second while a key is held / auto-walking. */
export const PLAYER = { speed: 6.2, radius: 13 };

/** Levels: maze size in cells, keys needed to open the Beacon Gate, wisps and thorns. */
export const LEVELS = [
  { cols: 15, rows: 11, keys: 2, embers: 10, thorns: 6, wisps: 1, braid: 0.10, name: 'Hedge Row' },
  { cols: 19, rows: 13, keys: 3, embers: 13, thorns: 10, wisps: 2, braid: 0.14, name: 'Thorn Deep' },
  { cols: 23, rows: 15, keys: 4, embers: 16, thorns: 14, wisps: 3, braid: 0.18, name: 'The Old Dark' },
];

/** Lantern bursts per level; an oil flask pickup adds one. */
export const BURST = { start: 3, flaskAdd: 1 };

/** Points. */
export const SCORE = { ember: 25, key: 150, level: 500, timeBonusPerSecond: 10 };

/** Wisp drift speed, cells per second. */
export const WISP = { speed: 1.1, speedPerLevel: 0.25 };

export const PALETTE = {
  backdrop: '#0b0f14',
  hedgeDark: '#16301f',
  hedge: '#2a6b3d',
  hedgeLight: '#43a35c',
  hedgeEdge: '#79cf92',
  floor: '#252b26',
  floorLit: '#4b5644',
  floorTile: '#3e483c',
  path: '#57452a',
  player: '#ffd76a',
  playerGlow: '#ff9d2e',
  ember: '#ffb347',
  emberCore: '#fff3c4',
  key: '#ffd94d',
  gate: '#7fe7ff',
  gateOpen: '#9dffb0',
  thorn: '#8a3b5c',
  thornTip: '#d66a8f',
  wisp: '#b78cff',
  wispCore: '#efe6ff',
  fog: '#05070a',
  explored: '#10160f',
  panel: '#141a16',
  panelEdge: '#2c3a2e',
  text: '#f2ead8',
  muted: '#9aa78f',
  danger: '#ff6b5e',
  beacon: '#ffe9a3',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'lantern-labyrinth.best';
