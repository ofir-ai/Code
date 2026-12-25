# Backyard Front

A 3D real-time strategy game for desktop browsers. Lead a company of miniature plastic soldiers, build a base out of household junk, and push an ant colony back across a 15-mission single-player campaign.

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
| Select all combat units / next idle Hauler | Ctrl+A / Tab |
| Control groups | Shift+1..9 to assign, 1..9 to recall, press twice to centre |
| Move, attack, gather, repair, follow, set rally point | Right click |
| Queue orders | Hold Shift |
| Attack-move, patrol, stop, hold ground | F, P, X, H |
| Build menu | B with a Hauler selected, then the letter on the button |
| Dismantle a structure | Delete, twice |
| Cancel, deselect, pause | Esc |

The full list is in the game under **How to play**. The first missions introduce the controls one at a time. The game has no sound.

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
| `npm test` | Unit tests, map validation, and scripted playthroughs of all 15 missions |
| `node tests/browser/controls.cjs` | Real mouse and keyboard run of missions 1 and 2 in Chromium, offline; also loads all 15 missions |
| `node tests/browser/campaign.cjs` | Wins all 15 missions in the production build through the menus, reopening the browser after each |

The browser checks need Playwright (`npm install --no-save playwright` and `npx playwright install chromium`) and a build in `release`. Add `?debug` to the page address to expose the app object as `window.__bf`; the checks rely on it.
