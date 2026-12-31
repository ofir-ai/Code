import { hypot, sq } from '../shared/dmath';
import type { SimEvent } from '../shared/events';
import type { MissionDef } from '../shared/mission';
import { isRival, type BuildingState, type EntityId, type RivalId, type SideId, type SimState, type UnitState, type UpgradeId } from '../shared/types';

interface TagRecord {
  /** Every entity that ever carried the tag. */
  seen: Set<EntityId>;
  dead: Set<EntityId>;
}

/**
 * Remembers what happened so far in a mission: who died, which waves broke,
 * which convoy trucks made it. Objectives, triggers and defeat rules all read
 * from here, so an event is interpreted in exactly one place.
 */
export class Ledger {
  readonly objectiveDoneAt = new Map<string, number>();
  readonly arrived = new Map<string, Set<EntityId>>();
  readonly rescued = new Map<string, Set<EntityId>>();
  readonly trained = new Map<string, number>();
  /** Buildings the player finished, i.e. not the ones the mission placed. */
  readonly playerBuilt = new Set<EntityId>();
  readonly objectiveFailed = new Set<string>();
  /** Tags of sleeping ants that did not stay asleep. */
  readonly awake = new Set<string>();
  readonly hazardsDone = new Set<string>();
  antsCrushed = 0;
  hqSeen = false;

  /** Improvements the player paid for, by building. Pre-fitted ones are not in here. */
  private readonly fitted = new Map<EntityId, Set<UpgradeId>>();
  private readonly crumbs = new Map<string, number>();
  private readonly tags = new Map<string, TagRecord>();
  private readonly wavesDefeated = new Set<string>();
  private readonly wavesLaunched = new Set<string>();
  private readonly missionPlaced = new Set<EntityId>();
  /** Armies that had a Command Post at some time. */
  private readonly settled = new Set<RivalId>();
  private readonly zoneCentres: Map<string, { x: number; y: number; radius: number }>;
  private readonly deliveries: { resource: string; amount: number; x: number; y: number; tag: string | null }[] = [];
  private knownUnits = -1;

  constructor(
    readonly mission: MissionDef,
    readonly state: SimState,
  ) {
    this.zoneCentres = new Map(mission.zones.map((z) => [z.id, z]));
    for (const b of state.buildings.values()) this.markPlaced(b.id);
    this.indexTags();
    this.watchPosts();
  }

  get time(): number {
    return this.state.time;
  }

  /** Buildings spawned by the mission script do not count as player work. */
  markPlaced(id: EntityId): void {
    this.missionPlaced.add(id);
  }

  record(events: readonly SimEvent[]): void {
    let spawned = this.state.units.size !== this.knownUnits;
    for (const e of events) {
      switch (e.type) {
        case 'unitSpawned':
        case 'buildingPlaced':
          spawned = true;
          break;
        case 'unitTrained':
          this.trained.set(e.unit, (this.trained.get(e.unit) ?? 0) + 1);
          break;
        case 'unitDied':
          if (e.tag) this.markDead(e.tag, e.id);
          break;
        case 'buildingDestroyed':
          if (e.tag) this.markDead(e.tag, e.id);
          this.playerBuilt.delete(e.id);
          this.fitted.delete(e.id);
          break;
        case 'buildingRemoved':
          this.playerBuilt.delete(e.id);
          this.fitted.delete(e.id);
          break;
        case 'upgradeCompleted': {
          if (e.faction !== 'player') break;
          let set = this.fitted.get(e.id);
          if (!set) this.fitted.set(e.id, (set = new Set()));
          set.add(e.upgrade);
          break;
        }
        case 'buildingCompleted':
          if (e.faction === 'player' && !this.missionPlaced.has(e.id)) this.playerBuilt.add(e.id);
          break;
        case 'unitRescued':
          if (e.tag) push(this.rescued, e.tag, e.id);
          break;
        case 'convoyArrived':
          if (e.tag) push(this.arrived, e.tag, e.id);
          break;
        case 'waveLaunched':
          this.wavesLaunched.add(e.wave);
          break;
        case 'waveDefeated':
          this.wavesDefeated.add(e.wave);
          break;
        case 'antWoke':
          if (e.tag) this.awake.add(e.tag);
          break;
        case 'crushed':
          if (e.unit && e.faction === 'ants') this.antsCrushed++;
          break;
        case 'hazardDone':
          this.hazardsDone.add(e.hazard);
          break;
        case 'resourceDelivered':
          this.recordDelivery(e);
          break;
      }
    }
    if (spawned) this.indexTags();
    this.knownUnits = this.state.units.size;
    this.watchPosts();
  }

  private watchPosts(): void {
    if (!this.hqSeen) this.hqSeen = this.countHqs() > 0;
    for (const { id } of this.state.rivals) if (!this.settled.has(id) && this.countHqs(id)) this.settled.add(id);
  }

  /** This army had a Command Post, and has no finished one left. */
  beaten(army: RivalId): boolean {
    return this.settled.has(army) && this.countHqs(army, true) === 0;
  }

  private markDead(tag: string, id: EntityId): void {
    const r = this.tag(tag);
    r.seen.add(id);
    r.dead.add(id);
  }

  private recordDelivery(e: Extract<SimEvent, { type: 'resourceDelivered' }>): void {
    const depot = this.state.buildings.get(e.depot);
    if (e.resource === 'food' && depot?.faction === 'neutral') {
      const tag = this.state.units.get(e.worker)?.tag;
      if (tag) this.crumbs.set(tag, (this.crumbs.get(tag) ?? 0) + e.amount);
    }
    if ((depot && (depot.faction === 'ants' || isRival(depot.faction))) || isRival(e.faction) || e.resource === 'food') return;
    this.deliveries.push({ resource: e.resource, amount: e.amount, x: depot?.x ?? e.x, y: depot?.y ?? e.y, tag: depot?.tag ?? null });
  }

  /** `place` is a zone id or the tag of a drop-off building. */
  delivered(resource: 'plastic' | 'power', place?: string): number {
    if (place === undefined) {
      const eco = this.state.economy;
      return resource === 'plastic' ? eco.plasticDelivered : eco.powerDelivered;
    }
    const zone = this.zoneCentres.get(place);
    let sum = 0;
    for (const d of this.deliveries) {
      if (d.resource !== resource) continue;
      if (zone ? hypot(d.x - zone.x, d.y - zone.y) <= zone.radius : d.tag === place) sum += d.amount;
    }
    return sum;
  }

  /** Crumbs that Foragers with this tag brought home. */
  crumbsBy(tag: string): number {
    return this.crumbs.get(tag) ?? 0;
  }

  upgradesFitted(id: UpgradeId): number {
    let n = 0;
    for (const set of this.fitted.values()) if (set.has(id)) n++;
    return n;
  }

  countHqs(of: SideId = 'player', finished = false): number {
    let n = 0;
    for (const b of this.state.buildings.values()) if (b.faction === of && b.type === 'hq' && (b.complete || !finished)) n++;
    return n;
  }

  inZone(p: { x: number; y: number }, zoneId: string): boolean {
    const z = this.zoneCentres.get(zoneId);
    return !!z && sq(p.x - z.x) + sq(p.y - z.y) <= sq(z.radius);
  }

  zone(id: string): { x: number; y: number; radius: number } | undefined {
    return this.zoneCentres.get(id);
  }

  anyInZone(zoneId: string, match: (u: UnitState) => boolean): boolean {
    for (const u of this.state.units.values()) if (match(u) && this.inZone(u, zoneId)) return true;
    return false;
  }

  /** Living units and buildings that carry the tag. */
  living(tag: string): (UnitState | BuildingState)[] {
    const record = this.tags.get(tag);
    if (!record) return [];
    const out: (UnitState | BuildingState)[] = [];
    for (const id of record.seen) {
      if (record.dead.has(id)) continue;
      const e = this.state.units.get(id) ?? this.state.buildings.get(id);
      if (e) out.push(e);
    }
    return out;
  }

  seenCount(tag: string): number {
    return this.tags.get(tag)?.seen.size ?? 0;
  }

  deadCount(tag: string): number {
    return this.tags.get(tag)?.dead.size ?? 0;
  }

  /** Everything that ever carried the tag has been destroyed. */
  tagWipedOut(tag: string): boolean {
    const r = this.tags.get(tag);
    return !!r && r.seen.size > 0 && r.dead.size === r.seen.size;
  }

  isWaveDefeated(id: string): boolean {
    if (this.wavesDefeated.has(id)) return true;
    // A wave that can no longer launch because its entrance is closed is done.
    const def = this.mission.ants.waves.find((w) => w.id === id);
    return !!def?.requiresTag && !this.wavesLaunched.has(id) && this.tagWipedOut(def.requiresTag);
  }

  private tag(name: string): TagRecord {
    let r = this.tags.get(name);
    if (!r) this.tags.set(name, (r = { seen: new Set(), dead: new Set() }));
    return r;
  }

  private indexTags(): void {
    for (const u of this.state.units.values()) if (u.tag) this.tag(u.tag).seen.add(u.id);
    for (const b of this.state.buildings.values()) if (b.tag) this.tag(b.tag).seen.add(b.id);
  }
}

function push(map: Map<string, Set<EntityId>>, key: string, id: EntityId): void {
  let set = map.get(key);
  if (!set) map.set(key, (set = new Set()));
  set.add(id);
}
