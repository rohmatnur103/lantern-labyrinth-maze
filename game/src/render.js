// All drawing: the maze, the lantern light and fog-of-war, the minimap that fills as you
// explore, the HUD (lamp, timer, steps, embers, keys, bursts) and the title / pause /
// win / game-over screens. The canvas is a fixed 1280x720 logical area scaled to the
// window; a camera follows the lantern-keeper through mazes bigger than the screen.
import { CELL, FIELD, FONT, LEVELS, PALETTE } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';
export const SCREEN_WIN = 'win';

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function fmtTime(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  canvas.width = FIELD.width;
  canvas.height = FIELD.height;

  function cameraFor(state, maze) {
    const mazeW = maze.cols * CELL;
    const mazeH = maze.rows * CELL;
    const vw = FIELD.width;
    const vh = FIELD.height - 64; // room for the HUD bar on top
    let x = state.px - vw / 2;
    let y = state.py - vh / 2 + 32;
    x = mazeW <= vw ? (mazeW - vw) / 2 : clamp(x, 0, mazeW - vw);
    y = mazeH <= vh ? (mazeH - vh) / 2 : clamp(y, 0, mazeH - vh);
    return { x, y, vw, vh };
  }

  function drawMaze(state, maze, built, cam, now) {
    ctx.save();
    ctx.translate(-cam.x, -cam.y + 64);
    const x0 = Math.max(0, Math.floor(cam.x / CELL) - 1);
    const x1 = Math.min(maze.cols - 1, Math.ceil((cam.x + cam.vw) / CELL) + 1);
    const y0 = Math.max(0, Math.floor(cam.y / CELL) - 1);
    const y1 = Math.min(maze.rows - 1, Math.ceil((cam.y + cam.vh) / CELL) + 1);

    // Floors: a checker of mossy tiles, brighter where the lamp has been.
    for (let y = y0; y <= y1; y += 1) {
      for (let x = x0; x <= x1; x += 1) {
        const px = x * CELL;
        const py = y * CELL;
        const explored = state.explored[y * maze.cols + x] === 1;
        ctx.fillStyle = explored ? ((x + y) % 2 === 0 ? PALETTE.floorLit : PALETTE.floorTile) : PALETTE.floor;
        ctx.fillRect(px, py, CELL, CELL);
        if (explored && (x * 7 + y * 13) % 5 === 0) {
          ctx.fillStyle = 'rgba(120, 150, 90, 0.25)';
          ctx.beginPath();
          ctx.arc(px + ((x * 31 + y * 17) % 30) + 8, py + ((x * 11 + y * 23) % 30) + 8, 2, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    // Thorns: spiky bramble patches on the floor.
    for (const thorn of built.thorns.values()) {
      if (thorn.x < x0 || thorn.x > x1 || thorn.y < y0 || thorn.y > y1) continue;
      const px = thorn.x * CELL;
      const py = thorn.y * CELL;
      ctx.fillStyle = 'rgba(60, 20, 35, 0.5)';
      ctx.fillRect(px + 4, py + 4, CELL - 8, CELL - 8);
      ctx.strokeStyle = PALETTE.thornTip;
      ctx.lineWidth = 2;
      for (let i = 0; i < 5; i += 1) {
        const bx = px + 8 + i * 7;
        ctx.beginPath();
        ctx.moveTo(bx, py + CELL - 8);
        ctx.lineTo(bx + 3, py + 12 + ((i * 7) % 10));
        ctx.lineTo(bx + 6, py + CELL - 8);
        ctx.stroke();
      }
    }

    // Hedges: a wall is a thick green block with a lit top edge.
    ctx.lineWidth = 2;
    for (let y = y0; y <= y1; y += 1) {
      for (let x = x0; x <= x1; x += 1) {
        const w = maze.walls[y * maze.cols + x];
        const px = x * CELL;
        const py = y * CELL;
        ctx.fillStyle = PALETTE.hedge;
        if (w & 1) ctx.fillRect(px, py, CELL, 7);
        if (w & 2) ctx.fillRect(px + CELL - 7, py, 7, CELL);
        if (w & 4) ctx.fillRect(px, py + CELL - 7, CELL, 7);
        if (w & 8) ctx.fillRect(px, py, 7, CELL);
        ctx.strokeStyle = PALETTE.hedgeEdge;
        if (w & 1) { ctx.beginPath(); ctx.moveTo(px, py + 7); ctx.lineTo(px + CELL, py + 7); ctx.stroke(); }
        if (w & 8) { ctx.beginPath(); ctx.moveTo(px + 7, py); ctx.lineTo(px + 7, py + CELL); ctx.stroke(); }
        // Leafy tufts on the wall tops.
        if (w & 1) {
          ctx.fillStyle = PALETTE.hedgeLight;
          for (let i = 0; i < 3; i += 1) {
            ctx.beginPath();
            ctx.arc(px + 8 + i * 15, py + 3, 4, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
    }

    // Embers: warm glowing coals that feed the lamp.
    for (const ember of built.embers) {
      if (ember.taken) continue;
      const cx = ember.x * CELL + CELL / 2;
      const cy = ember.y * CELL + CELL / 2 + Math.sin(now / 300 + ember.bob) * 3;
      const glow = ctx.createRadialGradient(cx, cy, 2, cx, cy, 20);
      glow.addColorStop(0, 'rgba(255, 179, 71, 0.85)');
      glow.addColorStop(1, 'rgba(255, 179, 71, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(cx, cy, 20, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = PALETTE.emberCore;
      ctx.beginPath();
      ctx.arc(cx, cy, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = PALETTE.ember;
      ctx.beginPath();
      ctx.arc(cx, cy, 9, 0, Math.PI * 2);
      ctx.globalAlpha = 0.5;
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    // Keys: brass keys that open the Beacon Gate.
    for (const key of built.keys) {
      if (key.taken) continue;
      const cx = key.x * CELL + CELL / 2;
      const cy = key.y * CELL + CELL / 2 + Math.sin(now / 350 + key.x) * 2;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(Math.sin(now / 500 + key.y) * 0.2);
      ctx.fillStyle = PALETTE.key;
      ctx.beginPath();
      ctx.arc(-6, 0, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(0, -2.5, 18, 5);
      ctx.fillRect(12, 2, 3, 7);
      ctx.fillRect(17, 2, 3, 5);
      ctx.fillStyle = '#7a5c00';
      ctx.beginPath();
      ctx.arc(-6, 0, 3.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Oil flasks: refill a lantern burst.
    for (const flask of built.flasks) {
      if (flask.taken) continue;
      const cx = flask.x * CELL + CELL / 2;
      const cy = flask.y * CELL + CELL / 2;
      ctx.fillStyle = '#7fe7ff';
      ctx.beginPath();
      ctx.moveTo(cx - 6, cy - 2);
      ctx.lineTo(cx - 6, cy + 8);
      ctx.lineTo(cx + 6, cy + 8);
      ctx.lineTo(cx + 6, cy - 2);
      ctx.lineTo(cx + 2, cy - 8);
      ctx.lineTo(cx - 2, cy - 8);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.7)';
      ctx.fillRect(cx - 4, cy + 1, 2, 5);
    }

    drawGate(state, maze, now);
    drawWisps(built, now);
    drawPlayer(state, now);

    // Fog-of-war: unexplored cells are black; explored cells outside the light are dim;
    // a soft radial glow follows the lantern.
    for (let y = y0; y <= y1; y += 1) {
      for (let x = x0; x <= x1; x += 1) {
        const explored = state.explored[y * maze.cols + x] === 1;
        if (!explored) {
          ctx.fillStyle = PALETTE.fog;
          ctx.fillRect(x * CELL, y * CELL, CELL, CELL);
        }
      }
    }
    const lightR = state.litRadius * CELL;
    const grad = ctx.createRadialGradient(state.px, state.py, lightR * 0.45, state.px, state.py, lightR);
    grad.addColorStop(0, 'rgba(5, 7, 10, 0)');
    grad.addColorStop(0.7, 'rgba(5, 7, 10, 0.35)');
    grad.addColorStop(1, 'rgba(5, 7, 10, 0.78)');
    ctx.fillStyle = grad;
    ctx.fillRect(cam.x, cam.y - 64, cam.vw, cam.vh + 64);
    ctx.restore();
  }

  function drawGate(state, maze, now) {
    const gx = maze.exit.x * CELL;
    const gy = maze.exit.y * CELL;
    const cx = gx + CELL / 2;
    const cy = gy + CELL / 2;
    if (state.gateOpen) {
      const beam = ctx.createLinearGradient(cx, gy - 30, cx, gy + CELL);
      beam.addColorStop(0, 'rgba(255, 233, 163, 0.9)');
      beam.addColorStop(1, 'rgba(255, 233, 163, 0.05)');
      ctx.fillStyle = beam;
      ctx.fillRect(cx - 14, gy - 30, 28, CELL + 30);
      ctx.fillStyle = PALETTE.beacon;
      ctx.beginPath();
      ctx.arc(cx, cy, 12 + Math.sin(now / 200) * 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fffbe8';
      ctx.beginPath();
      ctx.arc(cx, cy, 6, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = '#1a2b33';
      ctx.fillRect(gx + 6, gy + 4, CELL - 12, CELL - 8);
      ctx.strokeStyle = PALETTE.gate;
      ctx.lineWidth = 3;
      for (let i = 0; i < 4; i += 1) {
        ctx.beginPath();
        ctx.moveTo(gx + 12 + i * 9, gy + 6);
        ctx.lineTo(gx + 12 + i * 9, gy + CELL - 6);
        ctx.stroke();
      }
      ctx.fillStyle = PALETTE.gate;
      ctx.font = `bold 11px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText(`LOCKED - ${state.keysTotal - state.levelKeys} KEYS`, cx, gy + CELL - 10);
    }
    // A soft beacon glow marks the exit even through the fog, once you have seen it.
    if (state.explored[maze.exit.y * maze.cols + maze.exit.x] === 1) {
      ctx.fillStyle = 'rgba(127, 231, 255, 0.12)';
      ctx.beginPath();
      ctx.arc(cx, cy, 30 + Math.sin(now / 400) * 4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawWisps(built, now) {
    for (const wisp of built.wisps) {
      const flicker = 0.7 + Math.sin(now / 120 + wisp.x * 3) * 0.3;
      const glow = ctx.createRadialGradient(wisp.px, wisp.py, 2, wisp.px, wisp.py, 26);
      glow.addColorStop(0, `rgba(183, 140, 255, ${0.7 * flicker})`);
      glow.addColorStop(1, 'rgba(183, 140, 255, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(wisp.px, wisp.py, 26, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = PALETTE.wispCore;
      ctx.beginPath();
      ctx.arc(wisp.px, wisp.py - 4, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = PALETTE.wisp;
      ctx.beginPath();
      ctx.arc(wisp.px, wisp.py + 5, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#2a1a4a';
      ctx.beginPath();
      ctx.arc(wisp.px - 3, wisp.py - 5, 1.6, 0, Math.PI * 2);
      ctx.arc(wisp.px + 3, wisp.py - 5, 1.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawPlayer(state, now) {
    const bob = state.moving ? Math.sin(now / 90) * 2 : Math.sin(now / 600) * 1;
    const px = state.px;
    const py = state.py + bob;
    // Warm lantern glow.
    const glow = ctx.createRadialGradient(px, py, 4, px, py, 54);
    glow.addColorStop(0, 'rgba(255, 190, 80, 0.5)');
    glow.addColorStop(1, 'rgba(255, 190, 80, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(px, py, 54, 0, Math.PI * 2);
    ctx.fill();
    const blink = state.invulnerable > 0 && Math.floor(now / 120) % 2 === 0;
    if (!blink) {
      // Hooded keeper: cloak, hood and a swinging lantern.
      ctx.fillStyle = '#3d6b4f';
      ctx.beginPath();
      ctx.moveTo(px, py - 14);
      ctx.quadraticCurveTo(px + 13, py - 6, px + 11, py + 12);
      ctx.lineTo(px - 11, py + 12);
      ctx.quadraticCurveTo(px - 13, py - 6, px, py - 14);
      ctx.fill();
      ctx.fillStyle = '#2c5238';
      ctx.beginPath();
      ctx.arc(px, py - 8, 9, Math.PI, 0);
      ctx.fill();
      ctx.fillStyle = '#f2d8a0';
      ctx.beginPath();
      ctx.arc(px, py - 6, 5, 0, Math.PI * 2);
      ctx.fill();
      // Lantern held out in the facing direction.
      const lx = px + state.face.x * 20;
      const ly = py + 2 + state.face.y * 14;
      ctx.strokeStyle = '#8a6a2f';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(px + state.face.x * 8, py + 2);
      ctx.lineTo(lx, ly);
      ctx.stroke();
      ctx.fillStyle = PALETTE.playerGlow;
      ctx.beginPath();
      ctx.arc(lx, ly, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff3c4';
      ctx.beginPath();
      ctx.arc(lx, ly, 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawHud(state, maze) {
    ctx.fillStyle = PALETTE.panel;
    ctx.fillRect(0, 0, FIELD.width, 64);
    ctx.fillStyle = PALETTE.panelEdge;
    ctx.fillRect(0, 64, FIELD.width, 2);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 20px ${FONT}`;
    ctx.fillText(`Level ${state.levelIndex + 1} · ${state.level.name}`, 18, 24);
    ctx.font = `13px ${FONT}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('WASD / arrows to walk · click a lit cell to stroll · E lantern burst · P pause', 18, 48);

    // Lamp: a flame bar plus seconds left.
    const lampW = 190;
    const lampX = 470;
    ctx.fillStyle = '#0a0d0b';
    ctx.fillRect(lampX, 14, lampW, 18);
    const lampFrac = clamp(state.lamp / 95, 0, 1);
    ctx.fillStyle = lampFrac > 0.35 ? '#ffb347' : PALETTE.danger;
    ctx.fillRect(lampX + 2, 16, (lampW - 4) * lampFrac, 14);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 14px ${FONT}`;
    ctx.fillText(`LAMP ${fmtTime(state.lamp)}`, lampX + lampW + 10, 23);
    ctx.font = `13px ${FONT}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('lamp', lampX, 48);

    // Timer, steps, embers, keys, bursts, score.
    const stats = [
      [fmtTime(state.elapsed), 'time'],
      [String(state.steps), 'steps'],
      [`${state.levelEmbers}/${state.embersTotal}`, 'embers'],
      [`${state.levelKeys}/${state.keysTotal}`, 'keys'],
      [String(state.bursts), 'bursts'],
      [String(state.score), 'score'],
    ];
    let sx = 760;
    for (const [text, label] of stats) {
      ctx.fillStyle = PALETTE.text;
      ctx.font = `bold 15px ${FONT}`;
      ctx.fillText(text, sx, 23);
      ctx.fillStyle = PALETTE.muted;
      ctx.font = `12px ${FONT}`;
      ctx.fillText(label, sx, 48);
      sx += 86;
    }

    if (state.hurtFlash > 0) {
      ctx.fillStyle = `rgba(255, 60, 40, ${Math.min(0.25, state.hurtFlash * 0.4)})`;
      ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    }
    if (state.messageTimer > 0 && state.message) {
      ctx.fillStyle = 'rgba(10, 14, 11, 0.85)';
      ctx.font = `bold 16px ${FONT}`;
      const w = ctx.measureText(state.message).width + 28;
      ctx.fillRect((FIELD.width - w) / 2, 78, w, 34);
      ctx.fillStyle = PALETTE.beacon;
      ctx.textAlign = 'center';
      ctx.fillText(state.message, FIELD.width / 2, 96);
      ctx.textAlign = 'left';
    }
  }

  function drawMinimap(state, maze, built) {
    const mapW = 208;
    const mapH = 150;
    const x0 = FIELD.width - mapW - 16;
    const y0 = FIELD.height - mapH - 16;
    const cell = Math.min(mapW / maze.cols, mapH / maze.rows);
    const w = cell * maze.cols;
    const h = cell * maze.rows;
    ctx.fillStyle = 'rgba(10, 14, 11, 0.88)';
    ctx.fillRect(x0 - 8, y0 - 26, w + 16, h + 34);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `bold 12px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText('MAP — fills as you explore', x0 - 4, y0 - 12);
    for (let y = 0; y < maze.rows; y += 1) {
      for (let x = 0; x < maze.cols; x += 1) {
        if (state.explored[y * maze.cols + x] !== 1) continue;
        ctx.fillStyle = '#4a5a44';
        ctx.fillRect(x0 + x * cell, y0 + y * cell, Math.max(1, cell - 0.5), Math.max(1, cell - 0.5));
      }
    }
    for (const ember of built.embers) {
      if (ember.taken || state.explored[ember.y * maze.cols + ember.x] !== 1) continue;
      ctx.fillStyle = PALETTE.ember;
      ctx.fillRect(x0 + ember.x * cell + 1, y0 + ember.y * cell + 1, Math.max(2, cell - 2), Math.max(2, cell - 2));
    }
    for (const key of built.keys) {
      if (key.taken || state.explored[key.y * maze.cols + key.x] !== 1) continue;
      ctx.fillStyle = PALETTE.key;
      ctx.beginPath();
      ctx.arc(x0 + (key.x + 0.5) * cell, y0 + (key.y + 0.5) * cell, Math.max(2.5, cell / 2), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = state.gateOpen ? PALETTE.gateOpen : PALETTE.gate;
    ctx.beginPath();
    ctx.arc(x0 + (maze.exit.x + 0.5) * cell, y0 + (maze.exit.y + 0.5) * cell, Math.max(3, cell / 2), 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.player;
    ctx.beginPath();
    ctx.arc(x0 + (state.cx + 0.5) * cell, y0 + (state.cy + 0.5) * cell, Math.max(3.5, cell / 2 + 1), 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 215, 106, 0.9)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }

  function panel(title, lines, accent) {
    const w = 640;
    const h = 120 + lines.length * 30;
    const x = (FIELD.width - w) / 2;
    const y = (FIELD.height - h) / 2;
    ctx.fillStyle = 'rgba(8, 11, 9, 0.82)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.fillStyle = PALETTE.panel;
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.fill();
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillStyle = accent;
    ctx.font = `bold 34px ${FONT}`;
    ctx.fillText(title, FIELD.width / 2, y + 58);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `17px ${FONT}`;
    lines.forEach((line, i) => {
      ctx.fillText(line, FIELD.width / 2, y + 104 + i * 30);
    });
    ctx.textAlign = 'left';
  }

  /** Which maze cell sits under logical canvas point (x, y), or null (HUD, off-maze). */
  function cellAt(world, x, y) {
    const state = world.state;
    const maze = world.maze;
    if (y < 64) return null;
    const cam = cameraFor(state, maze);
    const mx = cam.x + x;
    const my = cam.y + (y - 64);
    const cx = Math.floor(mx / CELL);
    const cy = Math.floor(my / CELL);
    if (cx < 0 || cx >= maze.cols || cy < 0 || cy >= maze.rows) return null;
    return { x: cx, y: cy };
  }

  function draw(world, screen, best, now) {
    const state = world.state;
    const maze = world.maze;
    const built = world.built;
    ctx.fillStyle = PALETTE.backdrop;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    if (!state) return;
    const cam = cameraFor(state, maze);
    drawMaze(state, maze, built, cam, now);
    drawHud(state, maze);
    drawMinimap(state, maze, built);

    if (screen === SCREEN_TITLE) {
      panel('LANTERN LABYRINTH', [
        'Pip carries the last ember-lantern through the Thornhedge Maze.',
        'Gather embers to feed the flame, find the keys, and relight the Beacon.',
        'Thorns and wisps snuff your light — a wrong turn costs you dearly.',
        `Best score: ${best}   ·   Click or press Enter to begin`,
      ], PALETTE.playerGlow);
    } else if (screen === SCREEN_PAUSED) {
      panel('Paused', ['The lantern waits, patient as moss.', 'Press P or click to keep walking.'], PALETTE.muted);
    } else if (screen === SCREEN_OVER) {
      panel('The Lamp Goes Out…', [
        `Level ${state.levelIndex + 1} · ${fmtTime(state.elapsed)} · ${state.steps} steps · ${state.embersGot} embers`,
        `Score ${state.score}   ·   Best ${Math.max(best, state.score)}`,
        'Press R or click to try the maze again.',
      ], PALETTE.danger);
    } else if (screen === SCREEN_WIN) {
      panel('THE BEACON BURNS AGAIN', [
        'Every gate opened. Every hedge crossed. Emberwick is lit.',
        `Total time ${fmtTime(state.elapsed)} · ${state.steps} steps · ${state.embersGot} embers · ${state.keysGot} keys`,
        `Score ${state.score}   ·   Best ${Math.max(best, state.score)}`,
        'Press R or click to wander the maze once more.',
      ], PALETTE.beacon);
    }
  }

  return { draw, cellAt };
}
