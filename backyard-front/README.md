# Backyard Front

A 3D real-time strategy game for browsers, on computers, tablets and phones. Lead a company of miniature plastic soldiers, build a base out of household junk, and take the backyard back from the Tan army, while ants, ladybirds and butterflies go about their day around you: two campaigns with 37 missions, one big stage against three rival armies with a million to spend, six battlefields for free play, and battles between two players over your own network.

## Play it

You need a current version of Chrome, Edge or Firefox. For a phone or tablet, see [below](#on-a-phone-or-tablet). The ready-to-play build is in the `release` folder. It is a single file with everything inside, so it works without an internet connection.

**Option A: open the file.** Double-click `release/index.html`.

**Option B: run the local server** (needs [Node.js](https://nodejs.org) 20 or newer, nothing to install):

```bash
node serve.mjs
```

The game opens at `http://localhost:4173`. Stop it with Ctrl+C. If the port is busy, pass another one: `node serve.mjs 5000`.

Progress is saved in the browser you play in. The two options keep separate saves, so stick to one. Battles between two players need option B.

Click, tap or press a key once to enable audio. Under **Settings → Audio**, you can mute the game or balance music, English voices, sound effects and ambience. The mix is saved in your browser. The score changes with combat and lighting, and softens while the radio is speaking.

## On a phone or tablet

It is the same game with the same missions. As soon as a finger touches the screen, the buttons grow, the keys disappear and the tips talk about tapping.

### Android: an app with its own icon

`release/backyard-front.apk` is the game as an app for Android 8 and newer. It fills the screen, needs no internet connection and asks for no permissions. The app is version 1.2.0: it has both campaigns and the battles, while the [Million Battle](#the-million-battle) is in the browser version only.

1. Get `backyard-front.apk` onto the phone, for example by opening it on GitHub in the browser of the phone and choosing **Download**.
2. Tap the downloaded file. Android asks once whether this browser or file manager may install apps: allow it, go back, and choose **Install**. Play Protect may add that it does not know the developer, because the app does not come from the store.
3. Start **Backyard Front** from its icon. If it is only in the list of all apps, drag it to the home screen.

A newer version installs over the old one and keeps the saved games. The app and the browser keep separate progress. If the app says that it needs a newer browser, update **Android System WebView** and **Chrome** in the Play Store: it draws with the browser engine of the phone. Battles between two players need the browser instead, as below.

The app is signed with a test key that lies in this repository (`android/test-key.p12`). That is fine for your own phone. Before giving the app to others, sign it with a key that only you have.

### In the browser of any phone or tablet

The phone gets the game from a computer on the same Wi-Fi:

1. On the computer, run

   ```bash
   node serve.mjs --lan
   ```

2. Open the address it prints, something like `http://192.168.1.20:4173`, in the browser of the phone.

Leave the server running while you play. `release/index.html` also works from any web host, because it is one file that loads nothing else.

### Playing with fingers

A phone shows only what you need at the moment: your supplies, the menu, a small map and two buttons. Select something, and its most useful orders appear, with **More** for the rest. Orders and hints fold away by themselves; tap the flag to read the whole list and the time.

| Do this | To |
| --- | --- |
| Drag with one finger, pinch with two | Move the view, zoom |
| Tap | Select. With units selected: move, attack, gather |
| Double-tap a unit | Select all of its type in view |
| Hold until a square appears, then drag | Draw a box around several units. The **Box** button does the same without the wait. On a phone it is there while nothing is selected |
| Hold on something | Repair it, follow it, or bring cargo to it |
| Hold on the minimap | Send the selected units there |
| **Army** | Select every soldier. On a phone it is there while nothing is selected |
| **×** (on a tablet: **Deselect**) | Let go |
| **More** | On a phone: every other order, with **Add**, **Group** and **Rally** |
| **Group** | Keep the selected units as a group with a number of its own |
| **Add** | While it is on, taps add to the selection and orders line up |
| **Rally** | With a building selected: where its new units go |
| Drag a new structure, then **Place** | Build it. Drag a Barricade sideways to make a wall |
| Hold a button | Read what it does |

- Sideways shows more of the battlefield. Upright works, too.
- Phones that allow it switch to full screen during a mission. Turn that off under **Settings**. On an iPhone, use **Share > Add to Home Screen** to play without the bars of the browser.
- The game pauses and saves when you switch to another app or lock the phone. The Back button of an Android phone pauses it, too.
- Phones start with **Settings > Graphics** on Low, and the picture gets a little coarser by itself while the phone cannot keep up.
- The sound is in Ogg Vorbis, which iPhones and iPads play from iOS 18.4 on. Older ones run the game without sound.

## Two players

One computer runs the game for both players. On that computer:

```bash
node serve.mjs --lan
```

The window prints the address for the other computer, something like `http://192.168.1.20:4173`. Open it there in a browser; a phone or tablet will do. Then choose **Two players** on both: one opens a battle, the other joins it.

- Both devices must be on the same network, and the firewall has to let Node.js accept connections.
- Without `--lan` nobody but this computer can reach the game. With it, everybody on the network can, so stop the server when you are done.
- Nothing leaves the network, and no account is needed.
- To try it alone, open the game in two browser windows on one computer.

## Build from source

Internet access is needed once, for `npm install`.

```bash
npm install
```

```bash
npm run build
```

The build is written to `release/index.html`, and everything else in `release` is removed. The Android app in the repository is still version 1.2.0, older than the page. To make a new one out of the page you have just built, run `node android/build.mjs` afterwards; the top of that file names the packages it needs. For development with live reload, use `npm run dev`.

## Controls

With mouse and keyboard. For fingers, see [On a phone or tablet](#on-a-phone-or-tablet).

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
| Mines | Z lays one (Sweeper, Lieutenant Mold), V sweeps around a spot (Sweeper) |
| Special vehicles | C clears dirt (Toy Dozer), T lays a sticker pad (Sticker-Layer), R bursts (Pop-Up Bot) |
| Dismantle a structure | Delete, twice |
| Cancel, deselect, pause | Esc |

The full list is in the game under **How to play**. The first missions introduce the controls one at a time.

## Ways to play

- **The Tan Front.** The campaign the game starts with: 12 missions against a rival army of toy soldiers. The ants are part of the garden here. They carry crumbs along their road and bother nobody, except where a mission says so.
- **The Ant War.** The older campaign: 25 missions against an ant colony. Missions 1 to 20 are fought in the garden, 21 to 25 at the back door and inside the house. Pick it with the tab in **Mission select**. Both campaigns are open from the start and keep separate progress; what you had already won is still there.
- **Battle.** You against the Tan army on one of six maps, three in the garden and three in the house. Pick the commander (Easy, Normal, Hard), the plastic to start with, and whether ants join in.
- **Million Battle.** One stage of its own, open from the start: four armies in the four corners of one yard, and you begin with 1,000,000 plastic and 1,000,000 power. See [below](#the-million-battle).
- **Two players.** The same battles against another person, see above.

### The Million Battle

Choose **Million Battle** in the main menu. Every structure, unit, upgrade and support call is unlocked, and there is room for 150 units. Three rival armies come for your million, and they fight each other as gladly as they fight you.

| Army | Where it sits | What it likes | What helps against it |
| --- | --- | --- | --- |
| Tan, Colonel Umber | North-west, in the sandbox | Tanks and half-tracks | Corkers |
| Blue, Brigadier Cobalt | South-east, on the patio | Helicopters, Longshots, Foam Mortar Carts | Spring Half-Tracks, Sky Zappers |
| Red, Major Madder | North-east, between the flower pots | Crowds on foot, Lobbers, Thumpers | Rattlers and Lobbers |

An army is out when its last Command Post falls, whoever brought it down. Knock out all three to win; lose your own last Command Post, and the million is gone. The level follows **Settings > Difficulty**, and the game remembers your best time on each.

## What is in the box

**Structures.** Command Post, Depot, Barracks, Battery Station, Workshop, Barricade, Lookout Tower, Cap Gun Nest, Snap-Lid Bunker, Zapper and Light Post. A Lookout Tower joins a row of Barricades, so one line can see, shoot and block.

**Upgrades, fitted in place with U.**

| Upgrade | Where | Unlocks |
| --- | --- | --- |
| Toolbox Annex | Command Post | Snap-Lid Bunker, Gearworks |
| Signal Mast | Command Post, after the Annex | Arc Coil and Sky Zapper refits, Airmail Crate and Flare Kite |
| Specialist Locker | Barracks | Lobbers, Sprayers, Longshots, Rattlers, Corkers and Thumpers |
| Gearworks | Workshop | Windup Helicopter, Sticker-Layer, Pop-Up Bot, Foam Mortar Cart |
| Arc Coil or Sky Zapper | Zapper | Stronger ground defense, or anti-air. Each Zapper takes only one |

**Ants and their counters.** The full list is under **How to play > Know your enemies**.

| Ant | What to do |
| --- | --- |
| Winged Raider | Spring Half-Track, Sky Zapper |
| Tunneler | Watch for heaving soil, then shoot the Tunnel Exit or fill it with a Toy Dozer |
| Nest Guard | Attack from the side or behind, or lob foam over the head plate |
| Ant Queen | Take the ground at the nest gate |
| Hollow Ant | Beat it in the light, or finish it with water, sparks or foam. In the dark it gets up again |

**Specialists.**

| Soldier | Good for |
| --- | --- |
| Longshot | One target at a time, from far away |
| Rattler | Holding a line against crowds |
| Corker | Tanks, Crushers and helicopters |
| Thumper | Shelling nests and towers from outside their reach |
| Sweeper | Finding, removing and laying snap-cap mines |

**Heroes.** Sergeant Sprue makes every soldier nearby hit harder, Corporal Dash sees far and spots mines, Lieutenant Mold breaks structures. There is one of each. A lost hero can be called back at the Command Post.

**The Tan army** plays by your rules: it gathers, builds, trains, lays mines, takes supply points and answers what you bring. Its structures and vehicles are the same as yours.

**The Tan Front, mission by mission.**

| Mission | What it is about |
| --- | --- |
| 1 Half a Toy Box | First orders: look, move, gather, build, and beat the first Tan squad |
| 2 The Clothesline | A first Tan camp to take |
| 3 Marble Run | Three landings to hold at the same time |
| 4 The Porch Light | A night under one lamp, with Tan squads coming out of the dark |
| 5 The Shoebox | Three heroes, no base, eleven prisoners |
| 6 Driveway | Tank against tank |
| 7 Paddling Pool | Helicopters, two pumps, and an island that is only an island while the water lasts |
| 8 Lights Out | Stealth: steal three tanks from a sleeping camp |
| 9 Ant Road | Two bases, and between them a road of ants that do not like to be crossed |
| 10 Sandcastle | A siege, from the inside |
| 11 Moving Day | An ambush on ten trucks |
| 12 The Other Half | Finale: two outposts, three enemy heroes and a fort on a tree stump |

**The Ant War: where things first matter.**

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
| 20 The Last Light | Walk an old lawn mower across the garden until sunrise |
| 21 Wrong Colour | The Tan army, supply points, Longshots, Rattlers and Corkers |
| 22 Mind Your Step | Mines: Sweepers ahead, three trucks behind |
| 23 Breakfast War | A Tan base that grows, Lieutenant Mold, Thumpers |
| 24 The Late Show | Three heroes, a dark room, and a robot vacuum that is on nobody's side |
| 25 One Toy Box | Finale: three posts, a fort of blocks, and everything you have |

## Good to know

- Winning a mission unlocks the next one of its campaign. Unlocked missions can be replayed at any time.
- Progress, best times, medals and settings are saved automatically after each mission.
- A mission or a battle in progress, the Million Battle included, can be saved from the pause menu (**Save game**) and picked up later under **Load game**. The game also saves on its own every two minutes. Battles between two players cannot be saved.
- If the game runs slowly, set **Settings > Graphics** to Low, and check that hardware acceleration is on in the browser.
- To delete all progress, use **Reset progress** in the main menu.

## For developers

`docs/ARCHITECTURE.md` describes the modules and the contracts between them.

| Command | What it does |
| --- | --- |
| `npm run typecheck` | TypeScript check |
| `npm test` | Unit tests, map validation, and scripted playthroughs of all 37 missions and the Million Battle |
| `node tests/browser/audio.cjs` | Offline Web Audio check for playback, mute, persistence, combat, vehicles and radio warnings |
| `node tests/browser/controls.cjs` | Real mouse and keyboard run in Chromium, offline: missions 1 and 2 of the Ant War, the late-game kit in mission 20, mines, vacuum and specialists in missions 22 to 25, and the start of the Tan Front; also loads all 37 missions |
| `node tests/browser/campaign.cjs` | Wins the Ant War in the production build through the menus, reopening the browser after each mission. `campaign.cjs 31 42` does the same with the Tan Front |
| `node tests/browser/touch.cjs` | Emulated phones and tablets: the first mission of the Ant War won and that of the Tan Front begun with touch input only, building and orders on an upright phone, HUD and menus on nine screen sizes, sound, rotation, Back button |
| `node tests/browser/android.cjs` | The Android app: its icon, permissions and signature, and the page inside it under the address it has in the app. The app may be older than the page next to it |
| `node tests/browser/battle.cjs` | A battle outside the campaign, and saving and loading in the middle of a mission |
| `node tests/browser/million.cjs` | The Million Battle: its briefing, the two purses, three rival armies in three colours, a knock-out, winning, losing, saving and loading |
| `node tests/browser/versus.cjs` | A battle between two browsers through `serve.mjs` |

The browser checks need Playwright (`npm install --no-save playwright` and `npx playwright install chromium`) and a build in `release`. Add `?debug` to the page address to expose the app object as `window.__bf`; the checks rely on it.
