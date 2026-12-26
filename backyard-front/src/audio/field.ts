import { UNIT_DEFS, isAntBuilding, isAntUnit, type Cost } from '../shared/catalog';
import type { Command, FailCode } from '../shared/commands';
import type { GameEvent, ShotKind } from '../shared/events';
import type { GameSession } from '../shared/mission';
import { FOG_VISIBLE, type UnitState, type Vec2 } from '../shared/types';
import { fogAt } from '../present/sightings';
import { mixer, type Cue } from './mixer';

type Sound = [cue: Cue, volume: number, rate?: number, gap?: number];
const shots: Record<ShotKind, Sound> = {
  rifle: ['rifle', 0.39], mg: ['burst', 0.22, 1.32, 0.18], lob: ['lob', 0.38],
  cannon: ['cannon', 0.55, 1, 0.24], spray: ['spray', 0.16, 1.2, 0.25],
  zap: ['zap', 0.24, 1.1], bite: ['bite', 0.21, 0.97, 0.15], acid: ['spit', 0.26],
  foam: ['foam', 0.32], flak: ['pop', 0.31, 0.8], spitUp: ['spit', 0.29, 0.72],
  snipe: ['snipe', 0.5], rocket: ['rocket', 0.44], mine: ['boom', 0.48],
};
const impacts: Partial<Record<ShotKind, Sound>> = {
  lob: ['boom', 0.29, 1.4], cannon: ['crash', 0.46, 0.83], rocket: ['boom', 0.44],
  foam: ['foam', 0.27, 0.81], acid: ['foam', 0.21, 1.15], spitUp: ['foam', 0.2],
  flak: ['snap', 0.25], spray: ['spit', 0.16],
};

function pick(...choices: Cue[]): Cue {
  return choices[Math.floor(Math.random() * choices.length)];
}

function selection(u: UnitState): Cue {
  switch (u.type) {
    case 'helicopter': return 'rotor';
    case 'tank': return 'tank';
    case 'worker': case 'scrapHauler': return 'hauler';
    case 'dozer': return 'builder';
    case 'buggy': case 'sweeper': return 'tools';
    default: return UNIT_DEFS[u.type].vehicle ? 'crew' : pick('squad', 'chief', 'standing');
  }
}

function response(type: Command['type'], u: UnitState): Cue {
  const driver = UNIT_DEFS[u.type].vehicle || u.type === 'worker';
  switch (type) {
    case 'attack': case 'attackMove': return driver ? pick('sight', 'clear') : pick('fire', 'takeDown', 'locked');
    case 'move':
      if (u.type === 'helicopter') return pick('takeOff', 'heading');
      return driver ? pick('roll', 'onMove', 'underway') : pick('moving', 'onMyWay', 'youGotIt');
    case 'returnCargo': return 'returning';
    case 'gather': return pick('hauling', 'boss');
    case 'repair': return 'patch';
    case 'build': return pick('work', 'driverCopy');
    case 'clear': return 'dig';
    case 'patrol': return driver ? 'heading' : 'patrol';
    case 'hold': return driver ? 'driverCopy' : 'hold';
    case 'follow': return driver ? 'onMove' : 'behind';
    default: return driver ? 'boss' : 'copy';
  }
}

type Loop = { volume: number; pan: number; rate: number; bus: 'effects' | 'ambience' };

/** A short-lived listener bound to the camera of one live match. */
export class FieldAudio {
  private combatUntil = 0;
  private nextScan = 0;
  private intro = true;
  private readonly loops = new Map<Cue, Loop>();

  constructor(private readonly session: GameSession, private readonly camera: Vec2 & { span: number }) {}

  select(id: number): void {
    if (!mixer) return;
    const { units, buildings } = this.session.state;
    const u = units.get(id);
    const b = buildings.get(id);
    if (u?.faction === 'player') mixer.say(selection(u), 0, 1.4);
    else if (u && isAntUnit(u.type)) mixer.play(u.type === 'antQueen' ? 'queen' : 'chirp', 0.17);
    else if (b) {
      if (isAntBuilding(b.type)) mixer.play('rattle', 0.18);
      else if (b.type === 'power' || b.type === 'zapper') mixer.play('zap', 0.16);
      else if (b.type === 'workshop' || b.type === 'depot') mixer.play('gear', 0.23);
      else mixer.play('lever', 0.25);
    } else mixer.play('click', 0.16);
  }

  order(type: Command['type'], id?: number): void {
    if (!mixer) return;
    const u = id === undefined ? undefined : this.session.state.units.get(id);
    if (u) mixer.say(response(type, u), 1, 1.3);
    if (type === 'cancelTrain' || type === 'cancelUpgrade' || type === 'demolish') mixer.play('cancel', 0.28);
    else mixer.play('blip', 0.085, 0, 0.73);
  }

  refuse(code?: FailCode, cost?: Cost): void {
    const { plastic, power } = this.session.state.economy;
    mixer?.play('cancel', 0.28, 0, 0.76);
    if (code === 'noPlastic' || (cost && plastic < cost.plastic)) mixer?.say('plastic', 2, 5);
    else if (code === 'noPower' || (cost && power < cost.power)) mixer?.say('power', 2, 5);
  }

  private gain(p: Vec2): number {
    const dx = (p.x - this.camera.x) / this.camera.span;
    const dy = (p.y - this.camera.y) / this.camera.span;
    return Math.max(0, 1 - 1.25 * Math.sqrt(dx * dx + 1.45 * dy * dy));
  }

  private pan(p: Vec2): number {
    return Math.max(-0.85, Math.min(0.85, 1.5 * (p.x - this.camera.x) / this.camera.span));
  }

  private visible(p: Vec2): boolean {
    return fogAt(this.session.state, this.session.terrain.width, p.x, p.y) === FOG_VISIBLE;
  }

  private at(p: Vec2, cue: Cue, volume: number, rate = 1, gap = 0.14): void {
    const level = this.gain(p) * volume;
    if (level > 0.009 && this.visible(p)) mixer?.play(cue, level, this.pan(p), rate * (0.94 + Math.random() * 0.12), gap);
  }

  private event(e: GameEvent): void {
    if (!mixer) return;
    switch (e.type) {
      case 'shot': {
        const source = this.session.state.units.get(e.source);
        if (source?.concealed && source.faction !== 'player' && source.faction !== 'ally') break;
        if (!this.visible(e.from)) break;
        if (this.gain(e.from) > 0) this.combatUntil = this.session.state.time + 10;
        this.at(e.from, ...shots[e.shot]);
        if (e.shot === 'bite' && (source?.type === 'antMajor' || source?.type === 'antGuard')) this.at(e.from, 'hiss', 0.24, 0.72, 1);
        break;
      }
      case 'impact': {
        const impact = impacts[e.shot];
        if (impact) this.at(e, ...impact);
        break;
      }
      case 'unitDied':
        if (isAntUnit(e.unit)) this.at(e, 'squash', 0.18, e.unit === 'antMajor' ? 0.65 : 1);
        else if (UNIT_DEFS[e.unit].vehicle) this.at(e, 'boom', 0.52, 0.94);
        else this.at(e, 'plasticBits', 0.26);
        break;
      case 'unitRescued': mixer.say('reinforcements', 2, 7); break;
      case 'unitTrained':
        if (e.faction === 'player') {
          this.at(e, 'ready', 0.26);
          mixer.say('trained', 1, 9);
        }
        break;
      case 'unitRetreating': if (e.faction === 'player') mixer.say('retreat', 2, 8); break;
      case 'buildingPlaced': this.at(e, 'knock', 0.28); break;
      case 'buildingRemoved': this.at(e, 'plasticBits', 0.27, 0.81); break;
      case 'buildingCompleted':
        this.at(e, 'ready', 0.32);
        if (e.faction === 'player' && e.building !== 'barricade') mixer.say('built', 1, 5);
        break;
      case 'buildingDestroyed':
        this.at(e, isAntBuilding(e.building) ? 'burrow' : 'crash', 0.58, 0.72);
        if (e.faction === 'player' && e.building !== 'barricade') mixer.say('destroyed', 3, 6);
        break;
      case 'upgradeStarted': this.at(e, 'wind', 0.16, 1.22); break;
      case 'upgradeCompleted':
        this.at(e, 'ready', 0.27);
        if (e.faction === 'player') mixer.say('upgraded', 2);
        break;
      case 'resourceDelivered':
        if (e.resource !== 'food') this.at(e, e.resource === 'power' ? 'zap' : 'dump', 0.14, 1.23, 1);
        break;
      case 'nodeDepleted': this.at(e, 'plasticBits', 0.18, 0.8); break;
      case 'underAttack':
        this.combatUntil = this.session.state.time + 11;
        if (e.what === 'building') mixer.say('baseAttack', 4, 12);
        else mixer.say(pick('cover', 'takingFire'), 2, 12);
        break;
      case 'waveWarning': case 'antScoutReport':
        mixer.play('alarm', 0.16, 0, 0.76, 4);
        mixer.say(e.type === 'waveWarning' && e.major ? 'swarm' : 'incoming', 3, 7);
        break;
      case 'waveLaunched': this.at(e, 'rattle', 0.26); break;
      case 'waveDefeated': mixer.play('ping', 0.16, 0, 0.88, 3); break;
      case 'deflected': case 'capShut': this.at(e, 'ring', 0.19, 1.14, 0.4); break;
      case 'mineFound': if (e.faction !== 'player') mixer.say('detected', 3, 6); break;
      case 'minePlaced': if (e.faction === 'player') this.at(e, 'lever', 0.24); break;
      case 'mineBlown': this.at(e, 'boom', 0.54); break;
      case 'mineCleared': this.at(e, 'ratchet', 0.24); break;
      case 'padPlaced': case 'padSpent': this.at(e, 'foam', 0.19); break;
      case 'soilDisturbed': mixer.say('ground', 3, 8); break;
      case 'tunnelOpened': case 'tunnelClosed': this.at(e, 'burrow', 0.39); break;
      case 'antWoke': this.at(e, 'chirp', 0.24, 0.77, 0.75); break;
      case 'antFell': this.at(e, 'spit', 0.26, 0.67); break;
      case 'antRose': case 'auraEnded': this.at(e, 'queen', 0.29, 0.76, 1.3); break;
      case 'zoneCaptured': if (e.owner === 'player') mixer.say('secured', 2); break;
      case 'zoneSupply': if (e.faction === 'player') this.at(e, 'dump', 0.14); break;
      case 'convoyHalted': mixer.say('convoy', 3, 10); break;
      case 'convoyResumed': case 'convoyArrived': mixer.play('ready', 0.22); break;
      case 'supportCalled': if (e.faction === 'player') mixer.say('support', 2); break;
      case 'supportArrived': this.at(e, e.support === 'flare' ? 'rocket' : 'wind', 0.31); break;
      case 'hazardWarning': case 'hazardHalted': mixer.say('lookAlive', 3, 6); break;
      case 'hazardStarted': case 'hazardDone': this.at(e, 'gear', 0.32); break;
      case 'crushed': this.at(e, 'crash', 0.26, 1.2); break;
      case 'ping': mixer.play('ping', 0.12, 0, 0.95, 1); break;
      case 'message': mixer.play('blip', 0.11, 0, 0.81, 1.8); break;
      case 'objectiveAdded': if (this.session.state.time > 4) mixer.say('newOrders', 1, 10); break;
      case 'objectiveCompleted': mixer.say('objective', 2, 6); break;
      case 'objectiveFailed': mixer.play('alarm', 0.18, 0, 0.59); break;
      case 'orderFailed': this.refuse(e.code); break;
    }
  }

  private loop(p: Vec2, cue: Cue, gain: number, rate = 1): void {
    const volume = gain * this.gain(p);
    if (volume > 0.004 && volume > (this.loops.get(cue)?.volume ?? 0)) {
      this.loops.set(cue, { volume, pan: this.pan(p), rate, bus: 'effects' });
    }
  }

  private activity(u: UnitState): void {
    const moving = u.prevX !== u.x || u.prevY !== u.y;
    if (u.type === 'helicopter') this.loop(u, 'flight', 0.23, moving ? 1.12 : 0.95);
    else if (u.type === 'antWinged') this.loop(u, 'wings', 0.1, 1.25);
    else if (isAntUnit(u.type)) {
      if (moving) this.loop(u, 'feet', 0.13, u.type === 'antScout' ? 1.4 : 1);
      if (u.type === 'antQueen') this.at(u, 'queen', 0.18, 0.8, 7);
      if (u.activity === 'digging') this.at(u, 'burrow', 0.21, 1.1, 1.7);
    } else if (moving) {
      if (u.type === 'tank' || u.type === 'halftrack' || u.type === 'dozer') this.loop(u, 'tracks', 0.18, u.type === 'tank' ? 0.81 : 1);
      else if (UNIT_DEFS[u.type].vehicle) this.loop(u, 'wheels', 0.17);
      else this.at(u, pick('step', 'step2'), 0.1, 1.02, 0.38);
    } else {
      switch (u.activity) {
        case 'building': this.at(u, 'knock', 0.2, 1, 1.1); break;
        case 'gathering': this.at(u, 'plasticBits', 0.14, 0.92, 1.3); break;
        case 'repairing': case 'sweeping': this.at(u, 'ratchet', 0.18, 1, 1.35); break;
        case 'clearing': this.at(u, 'burrow', 0.18, 1.2, 1.45); break;
        case 'healing': this.at(u, 'ping', 0.075, 0.69, 1.9); break;
      }
    }
  }

  frame(events: readonly GameEvent[]): void {
    if (!mixer || document.hidden) return;
    const { state } = this.session;
    if (this.intro && state.time < 2) {
      mixer.say(this.session.mission.id % 2 ? 'online' : 'moveOut', 0);
      this.intro = false;
    }
    for (const e of events) this.event(e);
    if (mixer.context.currentTime < this.nextScan) return;
    this.nextScan = mixer.context.currentTime + 0.15;
    const light = state.ambient.lighting;
    const dark = light === 'night' || light === 'burrow' || light === 'mist' || light === 'dusk';
    const indoor = light === 'kitchen' || light === 'lounge' || light === 'tv' || light === 'lamplight' || light === 'shed';
    mixer.music(state.time < this.combatUntil ? 'battle' : dark || light === 'tv' ? 'shadow' : 'march');
    this.loops.clear();
    if (!indoor) {
      const cue = Number.isFinite(state.waterLevel) ? 'water' : dark ? 'dusk' : 'yard';
      this.loops.set(cue, { volume: 0.15, pan: 0, rate: 1, bus: 'ambience' });
    } else this.loops.set('machine', { volume: 0.055, pan: 0, rate: 0.55, bus: 'ambience' });
    for (const u of state.units.values()) {
      if (u.asleep || u.fallen || this.gain(u) === 0) continue;
      if (u.faction !== 'player' && u.faction !== 'ally' && (u.concealed || !this.visible(u))) continue;
      this.activity(u);
    }
    for (const b of state.buildings.values()) {
      if (b.faction !== 'player' || this.gain(b) === 0) continue;
      if (b.upgrading || (b.type === 'workshop' && b.queue.length)) this.loop(b, 'drill', 0.11, 0.84);
      if (b.type === 'power' && b.complete) this.loop(b, 'motor', 0.07, 0.78);
    }
    for (const h of state.hazards) {
      if (h.phase === 'running') this.loop(h, 'motor', 0.39, h.kind === 'vacuum' ? 1.38 : 0.82);
    }
    mixer.updateLoops(this.loops);
  }
}
