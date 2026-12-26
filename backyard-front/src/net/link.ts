import type { BattleSetup, OpenGame } from '../shared/play';
import type { SideId } from '../shared/types';
import type { TurnMessage } from './lockstep';

export interface Match {
  seat: SideId;
  foe: string;
  setup: BattleSetup;
  seed: number;
}

export interface LinkEvents {
  /** Connected. `addresses` is empty when only this computer can get in. */
  hello(addresses: string[]): void;
  games(list: OpenGame[]): void;
  /** Somebody was faster. */
  taken(): void;
  start(match: Match): void;
  turn(message: TurnMessage): void;
  /** The other player has left. */
  gone(): void;
  /** No connection to the server, or it broke. */
  lost(): void;
}

/** Whether this page can find other players at all: a file on disk cannot, and neither can the Android app, whose address leads nowhere. */
export const canMeet = (): boolean => /^https?:$/.test(location.protocol) && location.hostname !== 'appassets.androidplatform.net';

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;

/** The connection to the meeting point in serve.mjs. */
export class Link {
  private readonly socket: WebSocket;
  private closed = false;

  constructor(private readonly name: () => string, private readonly readSetup: (raw: unknown) => BattleSetup, private readonly on: LinkEvents) {
    this.socket = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/play`);
    this.socket.onmessage = (e) => this.hear(String(e.data));
    this.socket.onclose = this.socket.onerror = () => {
      if (this.closed) return;
      this.closed = true;
      this.on.lost();
    };
  }

  host(setup: BattleSetup, seed: number): void {
    this.send({ t: 'host', name: this.name(), setup, seed });
  }

  join(game: number): void {
    this.send({ t: 'join', name: this.name(), game });
  }

  /** Withdraws an offer, or walks out of a battle. */
  leave(): void {
    this.send({ t: 'leave' });
  }

  send(message: object): void {
    if (this.socket.readyState === WebSocket.OPEN) this.socket.send(JSON.stringify(message));
  }

  close(): void {
    this.closed = true;
    this.socket.close();
  }

  private hear(text: string): void {
    let m: unknown;
    try {
      m = JSON.parse(text);
    } catch {
      return;
    }
    if (!isObject(m) || this.closed) return;
    const { on } = this;
    const games = (raw: unknown): OpenGame[] =>
      (Array.isArray(raw) ? raw : []).filter(isObject).map((g) => ({ id: Number(g.id), name: String(g.name ?? '').slice(0, 16), setup: this.readSetup(g.setup) }));
    switch (m.t) {
      case 'hello':
        on.hello(Array.isArray(m.addresses) ? m.addresses.map(String) : []);
        on.games(games(m.games));
        break;
      case 'games':
        on.games(games(m.games));
        break;
      case 'taken':
        on.taken();
        break;
      case 'start':
        on.start({ seat: m.seat === 'tan' ? 'tan' : 'player', foe: String(m.foe ?? '').slice(0, 16) || 'The other player', setup: this.readSetup(m.setup), seed: Number(m.seed) || 1 });
        break;
      case 'turn':
        on.turn(m as unknown as TurnMessage);
        break;
      case 'gone':
        on.gone();
        break;
      default:
    }
  }
}
