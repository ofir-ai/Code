# Backyard Front: architecture and ownership

Stack: TypeScript, three.js (WebGL 2), Vite, Vitest. No UI framework, no runtime downloads.
The production build is one `release/index.html` with everything inlined.

```
            Command                         SimState (read-only)
 input ───────────────►  src/sim  ───────────────────────────────►  src/present
 (src/present)           rules, AI, fog   SimEvent[]                3D view, HUD
                            ▲   │                                      ▲
                 ScriptApi  │   ▼ SimState + SimEvent[]                │ ObjectiveView, TipView,
                         src/campaign (runtime) ───────────────────────┘ MissionEvent[]
                            ▲
                            │ MissionDef (data)
                         src/campaign/missions/mNN.ts
```

| Folder | Owner | Contents |
| --- | --- | --- |
| `src/shared` | lead | Contracts: types, commands, events, mission format, terrain rasteriser, balance catalog, save format, UI interfaces |
| `src/app` | lead | State machine, frame loop, session glue |
| `src/styles` | lead | Fonts and theme tokens |
| `src/sim`, `tests/sim` | agent 1 | Deterministic 20 Hz simulation, no DOM, no three.js |
| `src/present`, `tests/present` | agent 2 | Renderer, models, camera, input, HUD, minimap, fog |
| `src/campaign`, `src/screens`, `tests/campaign` | agent 3 | Missions, objectives, triggers, progress, menus, playthrough bots |

## Mechanics worth knowing before you change something

- **Upgrades** (`UPGRADE_DEFS`) are fitted to one building and may unlock things for the whole side (`requires` on units and structures). `excludes` makes two refits of the same building a choice.
- **Air units** (`UnitDef.air`) ignore terrain, other units and barricades. A weapon hits them only if `canReach` says so. They cannot hold zones.
- **Resource nodes** are finite. Haulers and Scrap Haulers look for the next one of the same kind near the last.
- **Tunnels** run through `SimState.digs`: soil heaves for a few seconds, then a `tunnel` building opens for at most `TUNNEL_GROUP` ants.
- **Hazards** (`MissionDef.hazards`) are machines on a fixed path. A plain one flattens everything in its lane; one with `escort` spares the player, moves only beside soldiers and stops when ants cling to it.
- **Hollow Ants** fall instead of dying (`UnitState.fallen`) and rise after `rises.after` seconds unless light or a `cleans` weapon reaches them. "Light" is a finished Light Post, a Flare Kite, a lantern on the map or the headlight of an escorted machine; lamps on helmets are for show.
- **Ambient** (`SimState.ambient`) lets a mission change lighting and sight on the way. `Stage.setLighting(kind, seconds)` blends the picture to match.
- **`rules.eerie`** is presentation only: soldiers carry small lamps, and eyes open in the dark where nobody can see.

## Rules

1. `src/shared` changes go through the lead. Exception: the simulation owner may tune *numeric values* in `catalog.ts`.
2. Gameplay rules live in `src/sim`. Mission-specific data lives in `src/campaign/missions`. Rendering and input live in `src/present`.
3. The simulation is deterministic: seeded `Rng` only, no `Math.random`, no clock, iteration in insertion order.
4. `SimState` is read-only outside `src/sim`. The player acts only through `Command`; missions act only through `ScriptApi`.
5. Everything the player can read is English. Use names from `catalog.ts`, never type ids.
6. Keep `npx tsc --noEmit` clean for your own folders at all times; other people run the app from the same checkout.
7. World axes: +x east, +y south. three.js position is `(x, elevation, y)`.
