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
| `src/audio` | presentation | Web Audio mixer, music, speech, effects and camera-relative sound |
| `src/styles` | lead | Fonts and theme tokens |
| `src/sim`, `tests/sim` | agent 1 | Deterministic 20 Hz simulation, no DOM, no three.js |
| `src/present`, `tests/present` | agent 2 | Renderer, models, camera, input, HUD, minimap, fog |
| `src/campaign`, `src/screens`, `tests/campaign` | agent 3 | Missions, battlefields, objectives, triggers, progress, menus, playthrough bots |
| `src/net`, `relay.mjs`, `tests/net` | lead | Two players: lockstep over a small WebSocket relay |

## Audio

`installAudio` opens one audio context on the first user gesture. For a finger that is the moment it is lifted. `FieldAudio` receives the same events as the view and reads the camera and visible actors. It never draws from the simulation's random number generator. Audio timing uses the audio context clock so game speed does not alter pitch. A short scan picks the strongest source for each continuous sound. Incoming radio calls take priority over routine acknowledgements and temporarily lower music and ambience.

The four scores are individual Ogg Vorbis loops. `assets/cues.ogg` contains the shorter clips and loops. Each entry in `cues.json` is a start time and a duration in seconds. Keep the silence between clips outside those intervals. The production build embeds all five audio files. They are decoded straight from the page, without `fetch`, because some web hosts forbid a page to fetch anything.

## Mouse and fingers

`src/shared/device.ts` knows which of the two is in use. Phones and tablets start and stay in touch mode; a laptop with a touch screen follows the last thing used. The class `touch` on `<html>` tells the style sheets.

- `Controls` (mouse, keyboard) and `Touch` (fingers) both end in the same `Actions`, so a rule for orders is written once. `Controls` listens to mouse events only, and a browser imitates those after every tap on a button: state that a finger started must not be finished there.
- `Touch` has no DOM of its own and takes times as arguments, which is how `tests/present/touch.test.ts` drives it. How long a finger rested is counted in drawn frames, so that a slow phone does not turn a drag into a box.
- The HUD has one set of elements. `touchLayout` picks `compact` (a phone) and `tall` (a phone held upright), `hud.ts` moves the few nodes that change places, and `touch.css` and `phone.css` do the rest. `clear()` is the part of the screen that no panel covers; the camera and the placing of structures use it. On a phone it does not depend on which panels are open, or the view would hop with every tap.
- A phone shows as little as possible. `atHand` in `card.ts` picks the few orders that stay in the row; the others, with Add, Group and Rally, are in the drawer behind More. `touch.cjs` fails when panels cover more than 30% of a phone in any state, so something new on the HUD needs something else to give way.
- Mission data is written for mouse and keyboard. `TOUCH_TEXT` in `src/shared/touch-text.ts` holds the wording for fingers, and a test fails when a text that names a key or the mouse has none.
- `Stage.adapt` lowers the resolution while a touch device draws too slowly, and puts it back if that did not help.

## The Android app

`android/` holds one activity with a `WebView` that fills the screen. `android/build.mjs` puts `release/index.html` into its assets and packs, aligns and signs `release/backyard-front.apk` without Gradle. The page is served under `https://appassets.androidplatform.net`, an address that Android reserves for this and that leads nowhere, so `localStorage` belongs to the app; keep that address, or saved games are lost. The app has no permission to use the network. The version comes from `package.json`: raise it with every release. The app may stay behind the page, as it does since 1.3.0: `android.cjs` then judges it by its own version.

`android/test-key.p12` is a public test key (password `android`), like the debug key of any Android project. All it does is let a new build install over an old one. Anybody can sign with it, so an app for a store needs a key of its own. `android/icon.cjs` draws the icon from the Trooper model.

## Mechanics worth knowing before you change something

- **Upgrades** (`UPGRADE_DEFS`) are fitted to one building and may unlock things for the whole side (`requires` on units and structures). `excludes` makes two refits of the same building a choice.
- **Air units** (`UnitDef.air`) ignore terrain, other units and barricades. A weapon hits them only if `canReach` says so. They cannot hold zones.
- **Resource nodes** are finite. Haulers and Scrap Haulers look for the next one of the same kind near the last.
- **Tunnels** run through `SimState.digs`: soil heaves for a few seconds, then a `tunnel` building opens for at most `TUNNEL_GROUP` ants.
- **Hazards** (`MissionDef.hazards`) are machines on a fixed path. A plain one flattens everything in its lane; one with `escort` spares the player, moves only beside soldiers and stops when ants cling to it. `kind: 'vacuum'` is round, stands solid in its dock, and may drive a second path (`again`) when a script starts it once more.
- **Hollow Ants** fall instead of dying (`UnitState.fallen`) and rise after `rises.after` seconds unless light or a `cleans` weapon reaches them. "Light" is a finished Light Post, a Flare Kite, a lantern on the map or the headlight of an escorted machine; lamps on helmets are for show.
- **Ambient** (`SimState.ambient`) lets a mission change lighting and sight on the way. `Stage.setLighting(kind, seconds)` blends the picture to match.
- **Sides.** `player`, `tan`, `blue` and `red` are toy sides with their own economy, fog and upgrades (`SideId`). The last three are the `RIVALS`: a mission brings each of them in with a `RivalDef` under its own name (`MissionDef.tan`, `.blue`, `.red`), and `src/sim/commander.ts` plays them through the same `issue` a person uses. Factions `ants` and `ally` belong to nobody.
- **Several rival armies** at once fight each other as well as the player; so far that is only the Million Battle (`src/campaign/battles/million.ts`, id 201). They are set up, think and are hashed in the order of `RIVALS`. What an army has seen or found is one bit per army (`eyesOf`), and each attack of a commander goes against one army that it picks. An army whose last finished Command Post falls is out: `RivalView.out` says when and by whom, `armyOut` goes to the view, and `updateRuins` takes the rest of its base apart. With a single rival nobody is ever `out`: there the mission decides what counts as beaten.
- **Heroes** (`UnitDef.hero`) exist once per side. Losing one frees the place in the Command Post.
- **Mines** (`SimState.mines`) are hidden from the other side until a unit that detects them comes near. `MineState.known` says whether that has happened; rendering, bots and tests must respect it.
- **Convoys** move only with an escort nearby. With `column`, trucks follow each other, stay behind their escort and stop for known mines and for gun positions in reach.
- **Saved games** are the mission, the seed and the list of commands with their ticks. Loading replays them at full speed, so a change to the rules makes old saves invalid. `src/app/saves.ts` compares a hash of the state at the end.
- **Two players** run the same simulation on both computers and exchange only commands and a hash of the state. Anything that is not deterministic shows up as "out of step".
- **Two campaigns** share one list of missions. `src/shared/campaign.ts` says which ids belong to which: 1 to 25 are the Ant War, 31 to 42 the Tan Front. Ids are internal, in saves and file names; the player reads `missionNumber(id)`. In the save, `unlocked` and `campaignComplete` still mean the Ant War, so that old progress stays valid; `tanUnlocked` and `tanComplete` are the other one.
- **Ants in the background.** In the Tan Front, ants belong to `neutral`: they carry, wander and defend themselves. `anthill()` in `missions/kit.ts` sets up a hill with its road. Butterflies, ladybirds, fireflies and moths (`src/present/gfx/critters.ts`) are decoration only: the simulation does not know them, and `population()` decides who lives under which sky.
- **`rules.eerie`** is presentation only: soldiers carry small lamps, and eyes open in the dark where nobody can see.

## Rules

1. `src/shared` changes go through the lead. Exception: the simulation owner may tune *numeric values* in `catalog.ts`.
2. Gameplay rules live in `src/sim`. Mission-specific data lives in `src/campaign/missions`. Rendering and input live in `src/present`.
3. The simulation is deterministic: seeded `Rng` only, no `Math.random`, no clock, iteration in insertion order.
4. `SimState` is read-only outside `src/sim`. The player acts only through `Command`; missions act only through `ScriptApi`.
5. Everything the player can read is English. Use names from `catalog.ts`, never type ids.
6. Keep `npx tsc --noEmit` clean for your own folders at all times; other people run the app from the same checkout.
7. World axes: +x east, +y south. three.js position is `(x, elevation, y)`.
