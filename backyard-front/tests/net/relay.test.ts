import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
// @ts-expect-error plain JavaScript, shared with serve.mjs
import { attachRelay } from '../../relay.mjs';

type Message = { t: string; [k: string]: unknown };

let server: Server;
let port = 0;
beforeEach(async () => {
  server = createServer((_req, res) => res.end('page'));
  attachRelay(server, () => ['http://192.0.2.7:1/']);
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  port = (server.address() as AddressInfo).port;
});
afterEach(() => {
  server.closeAllConnections();
  server.close();
});

/** A browser without a page: node has the same WebSocket. */
async function visitor(name: string) {
  const ws = new WebSocket(`ws://127.0.0.1:${port}/play`);
  const got: Message[] = [];
  const waiting: { t: string; done(m: Message): void }[] = [];
  let closed = false;
  ws.onclose = () => (closed = true);
  ws.onmessage = (e) => {
    const m = JSON.parse(String(e.data)) as Message;
    const i = waiting.findIndex((w) => w.t === m.t);
    if (i >= 0) waiting.splice(i, 1)[0].done(m);
    else got.push(m);
  };
  const next = (t: string): Promise<Message> => {
    const i = got.findIndex((m) => m.t === t);
    if (i >= 0) return Promise.resolve(got.splice(i, 1)[0]);
    return new Promise((done, fail) => {
      waiting.push({ t, done });
      setTimeout(() => fail(new Error(`${name} never got "${t}"`)), 2000);
    });
  };
  const hello = await next('hello');
  return { ws, hello, next, clear: () => (got.length = 0), say: (m: object) => ws.send(JSON.stringify({ name, ...m })), isClosed: () => closed };
}

describe('the meeting point', () => {
  it('brings two players together and passes their turns on', async () => {
    const a = await visitor('Ada');
    const b = await visitor('Ben');
    const c = await visitor('Cy');
    expect(a.hello.addresses).toEqual(['http://192.0.2.7:1/']);
    b.clear();
    c.clear();
    a.say({ t: 'host', setup: { field: 'kitchen' }, seed: 42 });
    await a.next('waiting');
    const { games } = (await b.next('games')) as unknown as { games: { id: number; name: string }[] };
    expect(games).toHaveLength(1);
    expect(games[0].name).toBe('Ada');
    c.clear();
    b.say({ t: 'join', game: games[0].id });
    const [sa, sb] = [await a.next('start'), await b.next('start')];
    expect(sa).toMatchObject({ seat: 'player', foe: 'Ben', seed: 42, setup: { field: 'kitchen' } });
    expect(sb).toMatchObject({ seat: 'tan', foe: 'Ada', seed: 42, setup: { field: 'kitchen' } });
    // Nobody else can join any more.
    c.say({ t: 'join', game: games[0].id });
    await c.next('taken');
    // Long messages arrive whole, in order.
    const long = Array.from({ length: 9000 }, (_, i) => i);
    a.ws.send(JSON.stringify({ t: 'turn', from: 1, orders: [long] }));
    a.ws.send(JSON.stringify({ t: 'turn', from: 2, orders: [] }));
    expect(await b.next('turn')).toEqual({ t: 'turn', from: 1, orders: [long] });
    expect((await b.next('turn')).from).toBe(2);
    b.ws.close();
    await a.next('gone');
  });

  it('takes an offer back when its host leaves', async () => {
    const a = await visitor('Ada');
    const b = await visitor('Ben');
    b.clear();
    a.say({ t: 'host', setup: {}, seed: 1 });
    expect((await b.next('games')).games).toHaveLength(1);
    a.say({ t: 'leave' });
    expect((await b.next('games')).games).toHaveLength(0);
    a.say({ t: 'host', setup: {}, seed: 1 });
    expect((await b.next('games')).games).toHaveLength(1);
    a.ws.close();
    expect((await b.next('games')).games).toHaveLength(0);
  });

  it('throws out nonsense, and pages from elsewhere', async () => {
    const a = await visitor('Ada');
    a.ws.send('not a message');
    await new Promise((r) => setTimeout(r, 100));
    expect(a.isClosed()).toBe(true);
    const res = await fetch(`http://127.0.0.1:${port}/play`);
    expect(await res.text()).toBe('page');
    const { request } = await import('node:http');
    const status = await new Promise<number>((done) => {
      const req = request({ port, path: '/play', headers: { connection: 'Upgrade', upgrade: 'websocket', 'sec-websocket-key': 'eA==', origin: 'http://elsewhere.example' } });
      req.on('response', (r) => done(r.statusCode ?? 0));
      req.end();
    });
    expect(status).toBe(403);
  });
});
