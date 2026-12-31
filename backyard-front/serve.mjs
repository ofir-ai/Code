// Zero-dependency server for the offline production build.
// Usage: node serve.mjs [port] [--lan] [--no-open]
//   --lan   lets other devices on the same network in: phones and tablets, and battles between two players.
//           Without it only this computer can reach the game.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import { attachRelay, homeAddresses } from './relay.mjs';

const root = join(fileURLToPath(new URL('.', import.meta.url)), 'release');
const args = process.argv.slice(2);
const port = Number(args.find((a) => /^\d+$/.test(a)) ?? 4173);
const lan = args.includes('--lan');
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2' };

const server = createServer(async (req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const file = normalize(join(root, path === '/' ? 'index.html' : path));
  if (!file.startsWith(root + sep)) return res.writeHead(403).end();
  try {
    const body = await readFile(file);
    res.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-cache' }).end(body);
  } catch {
    res.writeHead(404).end('Not found');
  }
});
server.on('error', (e) => {
  console.error(e.code === 'EADDRINUSE' ? `Port ${port} is busy. Try: node serve.mjs ${port + 1}` : e.message);
  process.exit(1);
});
attachRelay(server, () => (lan ? homeAddresses(port) : []));
server.listen(port, lan ? '0.0.0.0' : '127.0.0.1', () => {
  const url = `http://localhost:${port}/`;
  console.log(`Backyard Front is running at ${url}`);
  if (lan) console.log(`On a phone, a tablet or another computer on the same network, open:\n${homeAddresses(port).map((a) => `  ${a}`).join('\n') || '  (no network connection found)'}`);
  console.log('Press Ctrl+C to stop.');
  if (args.includes('--no-open')) return;
  const [cmd, a] = process.platform === 'win32' ? ['cmd', ['/c', 'start', '', url]] : process.platform === 'darwin' ? ['open', [url]] : ['xdg-open', [url]];
  spawn(cmd, a, { stdio: 'ignore', detached: true }).on('error', () => {}).unref();
});
