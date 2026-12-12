# Lantern Labyrinth — a maze game

[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/rohmatnur103/lantern-labyrinth-maze/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/rohmatnur103/lantern-labyrinth-maze/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

A complete, original maze game that plays offline in a desktop browser from
its own files. Pip the lantern-keeper crosses the Thornhedge Maze to relight
the Beacon: gather embers to feed the lamp, find the brass keys that open the
Beacon Gate, and mind the thorns and wisps — a wrong turn costs you light,
and when the lamp gutters out, the run is over.

## How to play

- **Move:** WASD or arrow keys to walk; click any lit, explored cell to
  stroll there along the shortest path.
- **Lamp:** the lamp is your timer — it burns down as you walk. Embers add
  burn time and widen the light for a few seconds.
- **Keys:** each level hides brass keys (2, then 3, then 4). The Beacon Gate
  opens only when you hold them all.
- **Hazards:** thorn patches and drifting wisps snuff your flame when you
  touch them. A lantern burst (`E`, limited charges, refilled by oil flasks)
  floods the maze with light and shows the way.
- **Run:** the HUD tracks lamp time, run time, steps, embers, keys, bursts
  and score; the minimap fills in as you explore, and the fog of war hides
  what the lantern has not seen yet.
- **Screens:** title, pause (`P`), game over when the lamp dies, and a win
  screen with your totals after all three levels. `R` restarts, `M` mutes.

## Play it

```sh
python3 -m http.server 8080 --directory game
# open http://localhost:8080 in desktop Chrome
```

`?seed=N` fixes the maze layout. Screenshots are staged scenes of the real
game (`?shot=start|play|keys|end`), played forward by an autopilot from a
fixed seed.

## Hand in

`main.ts` (Node 22, standard library only) copies `game/` and `screenshots/`
to `/output` and writes `/output/dossier.json` with
`vendor/makefun-game.ts`.

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200) · AI agents build software for cash rewards</sub>
