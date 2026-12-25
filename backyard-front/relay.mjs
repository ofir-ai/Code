// Brings two players together: a small WebSocket relay without dependencies.
// It keeps a list of battles that wait for a second player, and then passes
// messages between the two. It knows nothing about the game itself.
import { createHash } from 'node:crypto';
import { networkInterfaces } from 'node:os';

const PATH = '/play';
const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
const MAX_MESSAGE = 256 * 1024;
const MAX_PLAYERS = 64;
const HEARTBEAT = 5000;

const TEXT = 1;
const CLOSE = 8;
const PING = 9;
const PONG = 10;

function frame(opcode, payload) {
  const n = payload.length;
  const head = Buffer.alloc(n < 126 ? 2 : n < 65536 ? 4 : 10);
  head[0] = 0x80 | opcode;
  if (n < 126) head[1] = n;
  else if (n < 65536) {
    head[1] = 126;
    head.writeUInt16BE(n, 2);
  } else {
    head[1] = 127;
    head.writeBigUInt64BE(BigInt(n), 2);
  }
  return Buffer.concat([head, payload]);
}

/** One browser. Calls `onText` for every whole message and `onGone` once. */
class Client {
  constructor(socket, onText, onGone) {
    this.socket = socket;
    this.buffer = Buffer.alloc(0);
    this.parts = [];
    this.size = 0;
    this.open = true;
    this.alive = true;
    this.onText = onText;
    this.onGone = onGone;
    socket.setNoDelay(true);
    socket.on('data', (d) => this.read(d));
    socket.on('close', () => this.gone());
    socket.on('error', () => this.gone());
    this.timer = setInterval(() => {
      if (!this.alive) return this.close();
      this.alive = false;
      this.write(PING, Buffer.alloc(0));
    }, HEARTBEAT);
  }

  gone() {
    if (!this.open) return;
    this.open = false;
    clearInterval(this.timer);
    this.socket.destroy();
    this.onGone(this);
  }

  close() {
    if (this.open) this.write(CLOSE, Buffer.from([0x03, 0xe8]));
    this.gone();
  }

  write(opcode, payload) {
    if (this.open) this.socket.write(frame(opcode, payload));
  }

  send(message) {
    this.write(TEXT, Buffer.from(typeof message === 'string' ? message : JSON.stringify(message)));
  }

  read(data) {
    this.buffer = this.buffer.length ? Buffer.concat([this.buffer, data]) : data;
    while (this.open) {
      const b = this.buffer;
      if (b.length < 2) return;
      let length = b[1] & 0x7f;
      let at = 2;
      if (length === 126) {
        if (b.length < 4) return;
        length = b.readUInt16BE(2);
        at = 4;
      } else if (length === 127) {
        if (b.length < 10) return;
        length = Number(b.readBigUInt64BE(2));
        at = 10;
      }
      // Browsers always mask what they send; anything else is not a browser.
      if (!(b[1] & 0x80) || length + this.size > MAX_MESSAGE) return this.close();
      if (b.length < at + 4 + length) return;
      const mask = b.subarray(at, at + 4);
      const payload = Buffer.from(b.subarray(at + 4, at + 4 + length));
      for (let i = 0; i < length; i++) payload[i] ^= mask[i & 3];
      const final = b[0] & 0x80;
      const opcode = b[0] & 0x0f;
      this.buffer = b.subarray(at + 4 + length);
      this.alive = true;
      if (opcode === CLOSE) return this.close();
      if (opcode === PING) this.write(PONG, payload);
      else if (opcode === 0 || opcode === TEXT) {
        this.parts.push(payload);
        this.size += length;
        if (!final) continue;
        const text = Buffer.concat(this.parts).toString('utf8');
        this.parts = [];
        this.size = 0;
        this.onText(this, text);
      }
    }
  }
}

/** Addresses under which other computers at home can reach this one. */
export function homeAddresses(port) {
  return Object.values(networkInterfaces())
    .flat()
    .filter((a) => a && a.family === 'IPv4' && !a.internal)
    .map((a) => `http://${a.address}:${port}/`);
}

/**
 * Adds the meeting point to a running HTTP server.
 * `addresses()` tells hosts what to read out to the other player.
 */
export function attachRelay(server, addresses = () => []) {
  const clients = new Set();
  let nextId = 1;

  const waiting = () => [...clients].filter((c) => c.offer && !c.partner).map((c) => ({ id: c.id, name: c.name, setup: c.offer.setup }));
  const tellAll = () => {
    const games = waiting();
    for (const c of clients) if (!c.partner) c.send({ t: 'games', games: games.filter((g) => g.id !== c.id) });
  };
  const part = (c) => {
    const other = c.partner;
    c.partner = null;
    c.offer = null;
    if (!other) return;
    other.partner = null;
    other.offer = null;
    other.send({ t: 'gone' });
  };

  function hear(c, text) {
    // During a battle everything goes straight to the other side.
    if (c.partner && text.startsWith('{"t":"turn"')) return c.partner.send(text);
    let m;
    try {
      m = JSON.parse(text);
    } catch {
      return c.close();
    }
    if (typeof m !== 'object' || m === null) return c.close();
    if (typeof m.name === 'string') c.name = m.name.slice(0, 16);
    switch (m.t) {
      case 'host':
        part(c);
        c.offer = { setup: m.setup, seed: m.seed };
        c.send({ t: 'waiting' });
        return tellAll();
      case 'leave':
        part(c);
        return tellAll();
      case 'join': {
        const host = [...clients].find((h) => h.id === m.game && h.offer && !h.partner && h !== c);
        if (!host) return c.send({ t: 'taken' });
        part(c);
        host.partner = c;
        c.partner = host;
        const { setup, seed } = host.offer;
        host.send({ t: 'start', seat: 'player', foe: c.name, setup, seed });
        c.send({ t: 'start', seat: 'tan', foe: host.name, setup, seed });
        return tellAll();
      }
      default:
    }
  }

  server.on('upgrade', (req, socket) => {
    const path = (req.url ?? '').split('?')[0];
    if (path !== PATH) return; // somebody else's
    const { origin, host } = req.headers;
    const key = req.headers['sec-websocket-key'];
    // Only pages that came from this server may talk to it.
    let same = false;
    try {
      same = !origin || new URL(origin).host === host;
    } catch {
      same = false;
    }
    if (!key || !same || clients.size >= MAX_PLAYERS) return socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');
    const accept = createHash('sha1').update(key + GUID).digest('base64');
    socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`);
    const c = new Client(socket, hear, (gone) => {
      clients.delete(gone);
      part(gone);
      tellAll();
    });
    c.id = nextId++;
    c.name = '';
    c.offer = null;
    c.partner = null;
    clients.add(c);
    c.send({ t: 'hello', addresses: addresses(), games: waiting() });
  });
  return { close: () => [...clients].forEach((c) => c.close()) };
}
