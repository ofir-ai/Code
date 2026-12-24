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
