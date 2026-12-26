import { hypot } from '../shared/dmath';
import { COMBAT_UNITS, UNIT_DEFS } from '../shared/catalog';
import type { ObjectiveDef, ObjectiveView } from '../shared/mission';
import { FOG_HIDDEN, TICK_SECONDS, type EntityId, type UnitState, type UnitType, type Vec2 } from '../shared/types';
import type { Ledger } from './ledger';

export interface Measure {
  current: number;
  target: number;
  unit: 'count' | 'plastic' | 'power' | 'time' | 'percent';
}

const isCombat = (t: UnitType) => (COMBAT_UNITS as UnitType[]).includes(t);
/** Whoever only flies over a place is not there, unless the order is to fly over it. */
const onGround = (u: UnitState) => !UNIT_DEFS[u.type].air;

/** One live objective: measures progress and decides completed / impossible. */
export class ObjectiveTracker {
  readonly view: ObjectiveView;
  private activatedAt = 0;
  private held = 0;
  /** Tagged units that already made it to a `reach` zone. */
  private readonly delivered = new Set<EntityId>();
  /** Search hints that led somewhere; they do not come back. */
  private readonly spentHints = new Set<Vec2>();
  private scriptDone = false;
  private lastShown = -1;

  constructor(
    readonly def: ObjectiveDef,
    private readonly ledger: Ledger,
  ) {
    this.view = {
      id: def.id,
      text: def.text,
      hint: def.hint ?? null,
      optional: !!def.optional,
      status: def.after?.length ? 'hidden' : 'active',
      progress: null,
      markers: [],
    };
    if (this.view.status === 'active') this.activate();
  }

  activate(): void {
    this.activatedAt = this.ledger.time;
    this.view.status = 'active';
    this.refreshProgress();
    this.refreshMarkers();
  }

  /** Called by a `completeObjective` action; works for every kind. */
  completeByScript(): void {
    this.scriptDone = true;
  }

  readyToReveal(): boolean {
    return this.view.status === 'hidden' && (this.def.after ?? []).every((id) => this.ledger.objectiveDoneAt.has(id));
  }

  /** Accumulates time-based goals. Call once per tick while active. */
  advance(): void {
    if (this.def.kind === 'reach' && this.def.tag) {
      for (const u of this.ledger.state.units.values())
        if (this.matchesReach(u) && this.ledger.inZone(u, this.def.zone)) this.delivered.add(u.id);
    }
    if (this.def.kind !== 'hold') return;
    if (this.def.zones.every((z) => this.zoneHeld(z))) this.held += TICK_SECONDS;
    else if (this.def.strict) this.held = 0;
  }

  /** Returns true when the visible progress changed (whole numbers only). */
  refreshProgress(): boolean {
    const m = this.measure();
    this.view.progress = m ? { ...m, current: Math.min(m.current, m.target) } : null;
    const shown = m ? Math.floor(Math.min(m.current, m.target)) : 0;
    const changed = shown !== this.lastShown && this.lastShown !== -1;
    this.lastShown = shown;
    return changed && m?.unit !== 'time';
  }

  isComplete(): boolean {
    if (this.scriptDone) return true;
    const m = this.measure();
    return !!m && m.current >= m.target - 1e-6;
  }

  /** True when the goal can no longer be reached. */
  isImpossible(): boolean {
    const d = this.def;
    const l = this.ledger;
    if (d.kind === 'quiet') return l.awake.has(d.tag) && !l.objectiveDoneAt.has(d.until);
    if (d.kind === 'protect') return l.seenCount(d.tag) >= d.minAlive && l.living(d.tag).length < d.minAlive;
    if (d.kind === 'escort' || d.kind === 'rescue' || (d.kind === 'reach' && d.tag)) {
      const tag = d.tag!;
      if (l.seenCount(tag) < d.count) return false; // more may still be spawned
      const done = d.kind === 'escort' ? l.arrived.get(tag) : d.kind === 'rescue' ? l.rescued.get(tag) : this.delivered;
      const open = l.living(tag).filter((e) => !done?.has(e.id)).length;
      return (done?.size ?? 0) + open < d.count;
    }
    return false;
  }

  refreshMarkers(): void {
    this.view.markers = this.view.status === 'active' ? this.locate() : [];
  }

  measure(): Measure | null {
    const d = this.def;
    const l = this.ledger;
    switch (d.kind) {
      case 'collect':
        return { current: l.delivered(d.resource, d.zone), target: d.amount, unit: d.resource };
      case 'build': {
        let n = 0;
        for (const id of l.playerBuilt) {
          const b = l.state.buildings.get(id);
          if (b && b.type === d.building && (!d.zone || l.inZone(b, d.zone))) n++;
        }
        return { current: n, target: d.count, unit: 'count' };
      }
      case 'train': {
        let n = 0;
        for (const [type, count] of l.trained) if (d.unit === 'combat' ? isCombat(type as UnitType) : type === d.unit) n += count;
        return { current: n, target: d.count, unit: 'count' };
      }
      case 'upgrade':
        return { current: l.upgradesFitted(d.upgrade), target: d.count, unit: 'count' };
      case 'protect':
        return { current: l.crumbsBy(d.tag), target: d.food, unit: 'count' };
      case 'destroy':
        return { current: l.deadCount(d.tag), target: d.count, unit: 'count' };
      case 'defeatWaves':
        return { current: d.waves.filter((w) => l.isWaveDefeated(w)).length, target: d.waves.length, unit: 'count' };
      case 'survive':
        return { current: l.time - this.activatedAt, target: d.seconds, unit: 'time' };
      case 'reach': {
        let n = this.delivered.size;
        if (!d.tag) for (const u of l.state.units.values()) if (this.matchesReach(u) && l.inZone(u, d.zone)) n++;
        return { current: n, target: d.count, unit: 'count' };
      }
      case 'escort':
        return { current: l.arrived.get(d.tag)?.size ?? 0, target: d.count, unit: 'count' };
      case 'rescue':
        return { current: l.rescued.get(d.tag)?.size ?? 0, target: d.count, unit: 'count' };
      case 'hold':
        return { current: this.held, target: d.seconds, unit: 'time' };
      case 'capture':
        return { current: d.zones.filter((z) => l.state.zones.get(z)?.owner === 'player').length, target: d.zones.length, unit: 'count' };
      case 'quiet':
        return { current: l.objectiveDoneAt.has(d.until) && !l.awake.has(d.tag) ? 1 : 0, target: 1, unit: 'count' };
      case 'crush':
        return { current: l.antsCrushed, target: d.count, unit: 'count' };
      case 'drive': {
        const h = l.state.hazards.find((x) => x.id === d.hazard);
        return { current: l.hazardsDone.has(d.hazard) ? 100 : Math.min(99, Math.floor((h?.progress ?? 0) * 100)), target: 100, unit: 'percent' };
      }
      case 'conquer':
        return { current: l.rivalHqSeen && l.countHqs('tan', true) === 0 ? 1 : 0, target: 1, unit: 'count' };
      case 'script':
        return null;
    }
  }

  private matchesReach(u: UnitState): boolean {
    const d = this.def;
    if (d.kind !== 'reach' || (!onGround(u) && d.unit !== u.type)) return false;
    if (d.tag !== undefined) {
      if (u.tag !== d.tag || (u.faction !== 'player' && u.faction !== 'ally')) return false;
    } else if (u.faction !== 'player') return false;
    const want = d.unit ?? 'any';
    return want === 'any' || (want === 'combat' ? isCombat(u.type) : u.type === want);
  }

  private zoneHeld(id: string): boolean {
    const z = this.ledger.state.zones.get(id);
    if (!z) return false;
    if (z.capturable) return z.owner === 'player';
    return this.ledger.anyInZone(id, (u) => u.faction === 'player' && onGround(u)) && !this.ledger.anyInZone(id, (u) => (u.faction === 'ants' || u.faction === 'tan') && onGround(u));
  }

  private locate(): Vec2[] {
    const d = this.def;
    const l = this.ledger;
    const out: Vec2[] = (d.markers ?? []).map((p) => ({ ...p }));
    const addZone = (id: string) => {
      const z = l.zone(id);
      if (z) out.push({ x: z.x, y: z.y });
    };
    switch (d.kind) {
      case 'collect':
      case 'build':
        if (d.zone) addZone(d.zone);
        break;
      case 'reach':
        addZone(d.zone);
        break;
      case 'hold':
        d.zones.forEach(addZone);
        break;
      case 'capture':
        d.zones.filter((z) => l.state.zones.get(z)?.owner !== 'player').forEach(addZone);
        break;
      case 'escort': {
        const arrived = l.arrived.get(d.tag);
        out.push(...cluster(l.living(d.tag).filter((e) => !arrived?.has(e.id))));
        break;
      }
      case 'drive': {
        const h = l.state.hazards.find((x) => x.id === d.hazard);
        if (h && h.phase !== 'done') out.push({ x: h.x, y: h.y });
        break;
      }
      case 'conquer':
        for (const b of l.state.buildings.values()) if (b.faction === 'tan' && b.type === 'hq' && this.discovered(b)) out.push({ x: b.x, y: b.y });
        break;
      case 'protect':
        out.push(...cluster(l.living(d.tag).filter((e) => this.discovered(e))));
        break;
      case 'destroy':
        out.push(...cluster(l.living(d.tag).filter((e) => this.discovered(e))));
        break;
      case 'rescue': {
        const saved = l.rescued.get(d.tag);
        const found = l.living(d.tag).filter((e) => saved?.has(e.id) || this.discovered(e));
        // A search hint from the mission gives way to the real position.
        for (const hint of d.markers ?? []) if (found.some((e) => hypot(e.x - hint.x, e.y - hint.y) < 10)) this.spentHints.add(hint);
        const hints = (d.markers ?? []).filter((p) => !this.spentHints.has(p)).map((p) => ({ ...p }));
        return [...hints, ...cluster(found.filter((e) => !saved?.has(e.id)))];
      }
    }
    return out;
  }

  private discovered(e: Vec2): boolean {
    const s = this.ledger.state;
    const { width } = this.ledger.mission.map;
    return s.fog[Math.floor(e.y) * width + Math.floor(e.x)] !== FOG_HIDDEN;
  }
}

/** Merges entities standing together into one marker at their centre. */
function cluster(items: readonly Vec2[]): Vec2[] {
  const groups: { x: number; y: number; n: number }[] = [];
  for (const p of items) {
    const g = groups.find((q) => hypot(q.x / q.n - p.x, q.y / q.n - p.y) < 5);
    if (g) (g.x += p.x), (g.y += p.y), g.n++;
    else groups.push({ x: p.x, y: p.y, n: 1 });
  }
  return groups.map((g) => ({ x: g.x / g.n, y: g.y / g.n }));
}
