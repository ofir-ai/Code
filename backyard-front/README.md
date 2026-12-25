# Backyard Front

A 3D real-time strategy game for desktop browsers. Lead a company of miniature plastic soldiers, build a base out of household junk, and push an ant colony back across a 20-mission single-player campaign. The last five missions go somewhere darker.

## Play it

You need a desktop computer with a current version of Chrome, Edge or Firefox. The ready-to-play build is in the `release` folder. It is a single file with everything inside, so it works without an internet connection.

**Option A: open the file.** Double-click `release/index.html`.

**Option B: run the local server** (needs [Node.js](https://nodejs.org) 20 or newer, nothing to install):

```bash
node serve.mjs
```

The game opens at `http://localhost:4173`. Stop it with Ctrl+C. If the port is busy, pass another one: `node serve.mjs 5000`.

Progress is saved in the browser you play in. The two options keep separate saves, so stick to one.

## Build from source

Internet access is needed once, for `npm install`.

```bash
npm install
```

```bash
npm run build
```

The build is written to `release/index.html`. For development with live reload, use `npm run dev`.

## Controls

| Action | Input |
| --- | --- |
| Move the camera | W A S D, arrow keys, screen edge, middle-button drag, or click the minimap |
| Zoom | Mouse wheel, + and -, or Page Up and Page Down |
| Go to the last alert / Command Post | Space / Home |
| Select | Left click, drag a box, double-click for all of one type, Shift to add |
| Select all combat units / next idle Hauler or work vehicle | Ctrl+A / Tab |
| Control groups | Shift+1..9 to assign, 1..9 to recall, press twice to centre |
| Move, attack, gather, repair, follow, set rally point | Right click |
| Queue orders | Hold Shift |
| Attack-move, patrol, stop, hold ground | F, P, X, H |
| Build menu | B with a Hauler or Toy Dozer selected, then the letter on the button |
| Upgrade a structure | U with it selected (Y for the Sky Zapper refit) |
| Support calls | T (Airmail Crate) or F (Flare Kite) with the Command Post selected, then click the ground |
| Special vehicles | C clears dirt (Toy Dozer), T lays a sticker pad (Sticker-Layer), R bursts (Pop-Up Bot) |
| Dismantle a structure | Delete, twice |
| Cancel, deselect, pause | Esc |

The full list is in the game under **How to play**. The first missions introduce the controls one at a time. The game has no sound.

## What is in the box

**Structures.** Command Post, Depot, Barracks, Battery Station, Workshop, Barricade, Lookout Tower, Cap Gun Nest, Snap-Lid Bunker, Zapper and Light Post. A Lookout Tower joins a row of Barricades, so one line can see, shoot and block.

**Upgrades, fitted in place with U.**

| Upgrade | Where | Unlocks |
| --- | --- | --- |
| Toolbox Annex | Command Post | Snap-Lid Bunker, Gearworks |
| Signal Mast | Command Post, after the Annex | Arc Coil and Sky Zapper refits, Airmail Crate and Flare Kite |
| Specialist Locker | Barracks | Lobbers and Sprayers |
| Gearworks | Workshop | Windup Helicopter, Sticker-Layer, Pop-Up Bot, Foam Mortar Cart |
| Arc Coil or Sky Zapper | Zapper | Stronger ground defense, or anti-air. Each Zapper takes only one |

**Ants and their counters.** The full list is under **How to play > Know your ants**.

| Ant | What to do |
| --- | --- |
| Winged Raider | Spring Half-Track, Sky Zapper |
| Tunneler | Watch for heaving soil, then shoot the Tunnel Exit or fill it with a Toy Dozer |
| Nest Guard | Attack from the side or behind, or lob foam over the head plate |
| Ant Queen | Take the ground at the nest gate |
| Hollow Ant | Beat it in the light, or finish it with water, sparks or foam. In the dark it gets up again |

**Where things first matter.**

| Mission | New |
| --- | --- |
| 3 Stepping Stones, 5 Block Fort | Lookout Tower, Specialist Locker |
| 6 Under the Bench, 7 Tall Grass | Toy Dozer, Scrap Hauler |
| 8 Sprinkler Surge | Toolbox Annex, Snap-Lid Bunker |
| 9 Compost Corner | A neutral ant colony that helps those who protect its foragers |
| 10 The Rescue Run, 11 Planter Pass | Spring Half-Track, first Winged Raiders, Patch-Up Buggy |
| 12 Backyard After Dark | Signal Mast, Sky Zapper, Flare Kite, first big flight |
| 13 The Anthill | Gearworks, Windup Helicopter, Foam Mortar Cart, Nest Guards, Airmail Crate |
| 14 The Long Siege, 15 The Nest Gate | Tunnelers, Sticker-Layer, Pop-Up Bot, the Ant Queen |
| 16 Do Not Wake Them | Stealth: a dark shed full of sleeping ants |
| 17 Mowing Day | Timing: get everyone off the lawn before the mower takes the next lane |
| 18 The Dark Below | Descent: lanterns, tunnels, and ants that do not stay down |
| 19 The Quiet Colony | Light: Spore Caps in the mist that open only under a lamp |
| 20 The Last Light | Finale: walk an old lawn mower across the garden until sunrise |

## Good to know

- Winning a mission unlocks the next one. Unlocked missions can be replayed at any time.
- Progress, best times, medals and settings are saved automatically after each mission. A mission in progress is not saved.
- If the game runs slowly, set **Settings > Graphics** to Low, and check that hardware acceleration is on in the browser.
- To delete all progress, use **Reset progress** in the main menu.

## For developers

`docs/ARCHITECTURE.md` describes the modules and the contracts between them.

| Command | What it does |
| --- | --- |
| `npm run typecheck` | TypeScript check |
| `npm test` | Unit tests, map validation, and scripted playthroughs of all 20 missions |
| `node tests/browser/controls.cjs` | Real mouse and keyboard run of missions 1 and 2 and of the late-game kit in mission 20, in Chromium, offline; also loads all 20 missions |
| `node tests/browser/campaign.cjs` | Wins all 20 missions in the production build through the menus, reopening the browser after each |

The browser checks need Playwright (`npm install --no-save playwright` and `npx playwright install chromium`) and a build in `release`. Add `?debug` to the page address to expose the app object as `window.__bf`; the checks rely on it.
