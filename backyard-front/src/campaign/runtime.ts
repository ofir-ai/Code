import { SPEAKERS } from '../shared/catalog';
import type { GameEvent, MissionEvent, SimEvent } from '../shared/events';
import type {
  MissionDef,
  MissionRuntime,
  ObjectiveView,
  Outcome,
  Simulation,
  TipView,
  TriggerAction,
  TriggerDef,
  UiEvent,
} from '../shared/mission';
import { compileCondition, type ConditionCheck } from './conditions';
import { compileFail } from './fail';
import { Ledger } from './ledger';
import { ObjectiveTracker } from './objectives';
import { TipQueue } from './tips';

/** Markers follow moving targets, but a few updates per second are plenty. */
const MARKER_INTERVAL_TICKS = 5;

/**
 * Runs one mission: objectives, defeat rules, scripted triggers and tutorial
 * tips. Reads only SimState and SimEvents, and changes the world only through
 * the simulation's ScriptApi, so equal inputs give equal missions.
 */
export function createMissionRuntime(mission: MissionDef, sim: Simulation): MissionRuntime {
  return new Runtime(mission, sim);
}

class Runtime implements MissionRuntime {
  readonly objectives: readonly ObjectiveView[];
  outcome: Outcome = 'playing';
  reason = '';

  private readonly ledger: Ledger;
  private readonly trackers: ObjectiveTracker[];
  private readonly fails: { reason: string; tag: string | null; check: () => boolean }[];
  private readonly triggers: { def: TriggerDef; check: ConditionCheck }[];
  private readonly tips: TipQueue;
  private out: GameEvent[] = [];
  private updates = 0;

  constructor(
    private readonly mission: MissionDef,
    private readonly sim: Simulation,
  ) {
    this.ledger = new Ledger(mission, sim.state);
    this.trackers = mission.objectives.map((o) => new ObjectiveTracker(o, this.ledger));
    this.objectives = this.trackers.map((t) => t.view);
    this.fails = mission.fail.map((f) => ({ reason: f.reason, tag: 'tag' in f ? f.tag : null, check: compileFail(f, this.ledger) }));
    this.triggers = mission.triggers.map((def) => ({ def, check: compileCondition(def.when, this.ledger) }));
    this.tips = new TipQueue(mission.tips ?? [], this.ledger);
  }

  get tip(): TipView | null {
    return this.outcome === 'playing' ? this.tips.view : null;
  }

  update(events: readonly SimEvent[]): GameEvent[] {
    // The world keeps running for a moment after the end; nothing counts then.
    if (this.outcome !== 'playing') return [];
    this.out = [];
    this.ledger.record(events);
    this.updateObjectives();
    this.runTriggers();
    this.decide();
    if (this.outcome === 'playing') this.tips.update();
    if (this.updates++ % MARKER_INTERVAL_TICKS === 0) for (const t of this.trackers) t.refreshMarkers();
    return this.out;
  }

  uiEvent(event: UiEvent): void {
    this.tips.uiEvent(event);
  }

  dismissTip(): void {
    this.tips.dismiss();
  }

  private updateObjectives(): void {
    for (const t of this.trackers) {
      if (t.view.status !== 'active') continue;
      t.advance();
      if (t.refreshProgress()) this.emit({ type: 'objectiveProgress', id: t.def.id });
      if (t.isComplete()) this.complete(t);
      else if (t.isImpossible()) {
        t.view.status = 'failed';
        t.refreshMarkers();
        this.ledger.objectiveFailed.add(t.def.id);
        this.emit({ type: 'objectiveFailed', id: t.def.id });
      }
    }
    for (const t of this.trackers) {
      if (!t.readyToReveal()) continue;
      t.activate();
      this.emit({ type: 'objectiveAdded', id: t.def.id });
    }
  }

  private complete(t: ObjectiveTracker): void {
    t.view.status = 'complete';
    if (t.view.progress) t.view.progress.current = t.view.progress.target;
    t.refreshMarkers();
    this.ledger.objectiveDoneAt.set(t.def.id, this.ledger.time);
    this.emit({ type: 'objectiveCompleted', id: t.def.id });
  }

  private runTriggers(): void {
    for (let i = 0; i < this.triggers.length; i++) {
      const t = this.triggers[i];
      if (!t.check()) continue;
      this.triggers.splice(i--, 1); // every trigger fires once
      for (const action of t.def.do) this.perform(action);
    }
  }

  private perform(a: TriggerAction): void {
    const { script } = this.sim;
    switch (a.kind) {
      case 'message':
        this.emit({ type: 'message', speaker: SPEAKERS[a.speaker], text: a.text, tone: a.tone ?? 'info' });
        break;
      case 'spawnUnits':
        script.spawnUnits(a.units);
        break;
      case 'spawnBuildings':
        for (const id of script.spawnBuildings(a.buildings)) this.ledger.markPlaced(id);
        break;
      case 'startWave':
        script.startWave(a.wave);
        break;
      case 'grant':
        script.grant(a.plastic ?? 0, a.power ?? 0);
        break;
      case 'reveal':
        script.reveal(a.x, a.y, a.radius, a.seconds);
        break;
      case 'ping':
        this.emit({ type: 'ping', x: a.x, y: a.y, tone: a.tone ?? 'info', moveCamera: !!a.moveCamera });
        break;
      case 'water':
        script.setWater(a.level, a.seconds);
        break;
      case 'convertTag':
        script.convertTag(a.tag, a.faction);
        break;
      case 'zoneVisible':
        script.setZoneVisible(a.zone, a.visible);
        break;
      case 'ambient':
        script.setAmbient(a.lighting, a.seconds, a.vision);
        break;
      case 'startHazard':
        script.startHazard(a.hazard);
        break;
      case 'wake':
        script.wakeTag(a.tag, a.hunt);
        break;
      case 'completeObjective': {
        const t = this.trackers.find((x) => x.def.id === a.id);
        if (!t || t.view.status === 'complete') break;
        t.completeByScript();
        this.complete(t);
        break;
      }
    }
  }

  private decide(): void {
    const required = this.trackers.filter((t) => !t.def.optional);
    if (required.every((t) => t.view.status === 'complete')) {
      this.end('victory', 'All objectives complete.');
      return;
    }
    // Every rule is polled each tick because some of them keep time.
    const broken = this.fails.filter((f) => f.check() && !this.settled(f.tag));
    if (broken.length) {
      this.end('defeat', broken[0].reason);
      return;
    }
    const lost = required.find((t) => t.view.status === 'failed');
    if (lost) {
      const tag = 'tag' in lost.def ? lost.def.tag : undefined;
      const rule = this.fails.find((f) => tag !== undefined && f.tag === tag);
      this.end('defeat', rule?.reason ?? `An objective can no longer be completed: ${lost.def.text}.`);
    }
  }

  /**
   * Units that reached safety stay counted: once every objective about a tag is
   * complete, losing some of them later no longer loses the mission.
   */
  private settled(tag: string | null): boolean {
    const about = tag === null ? [] : this.trackers.filter((t) => !t.def.optional && 'tag' in t.def && t.def.tag === tag);
    return about.length > 0 && about.every((t) => t.view.status === 'complete');
  }

  private end(outcome: 'victory' | 'defeat', reason: string): void {
    this.outcome = outcome;
    this.reason = reason;
    this.emit({ type: 'outcome', outcome, reason });
  }

  private emit(e: MissionEvent): void {
    this.out.push(e);
  }
}
